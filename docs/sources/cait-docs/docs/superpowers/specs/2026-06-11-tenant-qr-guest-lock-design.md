# Tenant QR Generator + Single-Brand Guest Lock — Design

**Date:** 2026-06-11
**Author:** CAIT eng (with Damara)
**Status:** Approved design → ready for implementation plan
**Surface:** `/superadmin` (platform operator console)

---

## 1. Problem

Damara invites QSR prospects to test CAIT by sharing a per-brand demo link. Today
those links are pasted/QR'd by hand in a Slack canvas (McDonald's + Taco Deli already
done). Two gaps:

1. **No in-product QR generator.** Each new prospect brand (Wendy's, Burger King,
   Chick-fil-A, Another Broken Egg, Taco Mama, Freddie's, …) needs a branded QR made
   manually outside the app.
2. **No single-brand experience.** After a prospect signs in, the header
   `TenantSwitcher` is shown unconditionally (`AppHeaderActions.tsx:32`) and lets them
   hop to **every** active demo tenant — so a Wendy's prospect sees a dropdown full of
   competitor brands. The invite should pin them to **their** brand only.

## 2. Decisions already made (with Damara, 2026-06-11)

- **Lock strength: single-brand *guest* lock, not server-side data isolation.**
  Demo-tenant data is **anon-readable by design** — the Tenants screen states
  *"Anon-readable when active. URL-shareable as `/?tenant=<slug>`"* and the existing
  "Open demo" column links straight to `/?tenant=<slug>` with no auth. Building RLS
  isolation around data that is already one URL away would be effort without security
  gain, and would touch the highest-blast-radius part of the repo (the tenancy core).
  Real isolation already exists for **real pilot tenants** via existing RLS
  (`active_org_id()` / `org_members`); when a prospect converts to a paying pilot with
  real rosters, they get the real vault for free. The guest lock is a UX/trust
  guarantee for an honest prospect on public seed data — the correct strength here.
- **Dependency approved:** `qrcode.react@4.2.0` (exact pin, no caret). Peer dep
  React `^19.0.0` — repo is on 19.2.3. MIT. Client-only usage.
- **Placement:** full QR panel in the tenant **Edit page**, plus a one-click **QR
  button** on each **Tenants list** row (opens the same panel in a modal).
- **No migration, no RLS change, no `middleware.ts` change.**

## 3. Two links, two purposes (the core separation)

| Link | URL | Audience | Switcher | Auth |
|---|---|---|---|---|
| Existing "Open demo" | `/?tenant=<slug>` | Internal (Damara browsing all demos) | Visible | Anon view |
| **New QR** | `/demo?tenant=<slug>&lock=1` | **Prospect** | **Hidden (guest lock)** | Magic link → real signed-in, trackable user |

The QR deliberately routes through `/demo` (the magic-link sign-in page) so the
prospect becomes a real signed-in user who can actually use chat/voice and shows up in
the Signups/KPI console. The `lock=1` flag starts the guest session. The plain
`/?tenant=` links are left exactly as they are.

## 4. Architecture

### Part A — QR generator (the visible feature)

**Component:** `src/components/superadmin/TenantQRCode.tsx` (`"use client"` — justified
by canvas/SVG rendering + download click handlers).

Props (all already available where the panel mounts — no extra fetch):

```ts
interface TenantQRCodeProps {
  slug: string;          // demo_tenants.slug
  brandName: string;     // for labels / filenames
  logoUrl?: string;      // public URL resolved from demo_tenants.logo_path
}
```

Behavior:

- **Encoded payload:** `${origin}/demo?tenant=${slug}&lock=1`. `origin` =
  `window.location.origin` (superadmin is reached at the prod host). If a canonical
  URL env (e.g. `NEXT_PUBLIC_APP_URL`) exists, prefer it; otherwise `window.location.origin`.
  No hardcoded host.
- **Error correction `level="H"` (30%)** — mandatory so a center logo does not break
  scanning. (This is what the existing McD/Taco Deli codes use.)
- **Logo overlay:** `imageSettings={{ src: logoUrl, height, width, excavate: true }}`
  sized to ~18% of the QR so it stays scannable. A **toggle** turns the logo off
  (plain code). When `logoUrl` is absent (e.g. new Wendy's/BK rows with no upload yet),
  default to a clean no-logo code — never a broken image.
- **Colors:** near-black modules on white (max contrast). Brand identity is carried by
  the center logo — matches the existing look and is the most reliably scannable.
- **Downloads:** PNG (from `<QRCodeCanvas>` via `canvas.toDataURL`) for screens/Slack,
  and SVG (serialized from `<QRCodeSVG>`) for print. Filenames `cait-qr-<slug>.png` /
  `.svg`. Plus **copy demo link**. The encoded URL is shown as text under the QR.
- **CORS note:** logo images are served from the public `demo-logos` Supabase bucket
  which sends `access-control-allow-origin: *`; `qrcode.react` sets
  `crossOrigin="anonymous"`. If a PNG export ever taints the canvas, fall back to
  exporting the no-logo code and surface a friendly inline note (no crash).

**List-row entry:** `src/components/superadmin/TenantQRButton.tsx` — a small client
button rendered per row in `superadmin/tenants/page.tsx` (a server component, so this
is a client island). Opens a modal containing `TenantQRCode`.

**Edit-page entry:** a new "Share / QR" panel section in
`superadmin/[slug]/edit/EditForm.tsx`, next to the existing Brand/Logo sections.

Works for **every** tenant; McDonald's/Taco Deli are simply not used (no exclusion
logic needed).

### Part B — Single-brand guest lock (no migration)

**Cookie:** add `GUEST_LOCK_COOKIE = "cait_guest_lock"` to `src/lib/tenant/cookie.ts`
with `writeGuestLockCookie(slug)` / `clearGuestLockCookie()` (client-safe, `lax`,
not `httpOnly` — same pattern as the tenant cookie, since the demo page and switcher
write it from the client).

**1. Set the lock at scan time — `src/app/demo/page.tsx`:**
- Read both `tenant` and `lock` params.
- **Fix the existing gap:** write the tenant cookie for *any* valid slug
  (`/^[a-z0-9-]+$/`), not only file-fixture slugs. The resolver chain already degrades
  gracefully for unknown slugs, so this is safe and is required for DB-backed demo
  tenants (wendys, chickfila, …) to pin at all.
- If `lock=1` (or `lock` truthy), also `writeGuestLockCookie(slug)`.

**2. Pin on the server — `src/lib/tenant/resolve.ts`:**
- In `resolveSlug` (and any shared resolver path), give `cait_guest_lock` **precedence**
  over `cait_tenant_id`. A guest is pinned to the locked slug regardless of
  `?tenant=` URL edits or a flipped tenant cookie. This is why `middleware.ts` does
  **not** need to change — even if middleware sets `cait_tenant_id` from `?tenant=`,
  the resolver prefers the lock.
- Audit for any other server-side resolver that reads `TENANT_COOKIE` (e.g. a request
  resolver used by `/api/chat`) and route it through the same precedence helper so chat
  context respects the lock too. Centralize the precedence in one helper (DRY).

**3. Hide the switcher — `src/components/AppHeaderActions.tsx`:**
- Detect the guest lock (read `cait_guest_lock` client-side).
- When locked **and the user is not a platform admin**, render a **static brand badge**
  (logo/name) instead of `<TenantSwitcher>`. The prospect only ever sees their brand.
- **Platform-admin bypass:** if the user is `is_platform_admin`, keep the switcher
  visible even under a lock (so Damara never traps herself by testing a QR).

**4. Admin escape + sign-out — `TenantSwitcher.tsx` / `UserMenu.tsx`:**
- When a platform admin uses the (visible) switcher to change tenant, `clearGuestLockCookie()`
  first — an explicit switch means "leave guest mode" — so the resolver stops pinning.
- On sign-out (`UserMenu.tsx`), `clearGuestLockCookie()` alongside the existing cleanup.

## 5. Data flow (prospect happy path)

```
Prospect scans Wendy's QR
  → GET /demo?tenant=wendys&lock=1
      writes cait_tenant_id=wendys
      writes cait_guest_lock=wendys
  → enters email → signInWithOtp (existing flow, unchanged)
  → clicks magic link → /auth/confirm → verifyOtp → redirect /
  → resolve.ts sees cait_guest_lock=wendys → pins tenant=wendys
  → AppHeaderActions: locked + not admin → static "Wendy's" badge, no switcher
  → prospect explores CAIT as Wendy's only; chat context = wendys
```

## 6. Scope — ~10 files

**New (2):**
- `src/components/superadmin/TenantQRCode.tsx`
- `src/components/superadmin/TenantQRButton.tsx`

**Edited (7):**
- `src/app/superadmin/[slug]/edit/EditForm.tsx` — QR panel section
- `src/app/superadmin/tenants/page.tsx` — per-row QR button island
- `src/app/demo/page.tsx` — write cookie for any valid slug + set guest-lock on `lock=1`
- `src/lib/tenant/cookie.ts` — `GUEST_LOCK_COOKIE` + writer/clearer
- `src/lib/tenant/resolve.ts` — guest-lock precedence in `resolveSlug` (+ shared helper)
- `src/components/AppHeaderActions.tsx` — hide switcher / brand badge / admin bypass
- `src/components/UserMenu.tsx` — clear guest-lock on sign-out
  *(and `TenantSwitcher.tsx` — clear guest-lock on admin-initiated switch)*

**Tier-2 protected (1, approval already given):**
- `package.json` — add `qrcode.react@4.2.0` (exact pin)

**Not touched:** `middleware.ts`, any migration, any RLS policy, the existing
`/?tenant=` "Open demo" links.

## 7. Testing / verification

- **QR scans:** generate for ≥2 tenants (one with a logo, one without), scan with a
  phone camera → lands on `/demo?tenant=<slug>&lock=1`, logo variant still scans.
- **Guest lock:** complete a magic-link sign-in from a `lock=1` link in a clean browser
  → switcher hidden, brand badge shown; hand-edit `?tenant=other` → still pinned.
- **Admin bypass:** as a platform admin with a guest-lock cookie set, switcher remains
  visible; switching clears the lock.
- **Sign-out:** clears `cait_guest_lock` (next demo sign-in can re-pin a different brand).
- **No-logo fallback:** a tenant without `logo_path` renders a clean code and PNG/SVG
  export succeeds.
- **Gates:** `npm run lint` + `npx tsc --noEmit` clean after each ≤3-file batch.

## 8. Out of scope (explicit)

- Server-side cross-demo data isolation (intentionally — see §2).
- Changing the public `/?tenant=` anon-view behavior.
- Per-prospect analytics beyond the existing signed-in-user capture.
- Any change to real pilot-tenant RLS.

## 9. Risks

- **Canvas taint on PNG export** if a logo's CORS headers regress → mitigated by
  `crossOrigin` + no-logo export fallback.
- **Guest-lock cookie is client-clearable** → acceptable and by design; the lock is a
  trust guarantee for honest prospects on public data, not a security boundary.
- **Other server resolvers reading the tenant cookie** must be found and routed through
  the precedence helper, or chat context could ignore the lock → addressed by the §4.2
  audit step.
