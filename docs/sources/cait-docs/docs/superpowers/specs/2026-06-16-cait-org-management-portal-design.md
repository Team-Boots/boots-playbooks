# CAIT Org-Level Management Portal — Design

- **Date:** 2026-06-16
- **Author:** Damara Carlentine + Claude (brainstorm session)
- **Status:** Draft for review
- **Branch:** `feature/org-portal-spine`
- **Related:**
  - `docs/superpowers/specs/2026-06-08-cait-kpi-pilot-impact-dashboard-design.md` (Manager Portal Epic 1 — KPI dashboard, shipped)
  - `docs/handoffs/2026-06-08-manager-portal-epic1-kickoff.md` (program framing)
  - Existing platform-owner console: `src/app/superadmin/*` (NOT this; that is for the platform owner)

---

## 1. Context & Goal

CAIT today is a **single-location, single-persona** app. Everything (`My Day`, `CAIT`, `Hub`, `Team`, `Pulse`, and the `/admin` settings) resolves exactly one location from a cookie and is built for the **shift manager / GM** running one restaurant. That layer is good and stays unchanged.

What's missing is the tier **above** the shift manager — the **owner / regional manager** who oversees multiple locations and needs to manage the account itself: the upper-level team, branding, the knowledge base, integrations, billing, and cross-location analytics.

This is the lever for the **next investment round**. Investors need CAIT to read as a fundable multi-location platform with a real org-management tier, not a one-store demo.

### What does NOT change

- The per-location shift-manager app and its `/admin/settings` page (Restaurant Information, Notifications, Pulse Check Settings, Meet CAIT, Knowledge Base). Confirmed by Damara: "I'm ok with how the shift manager admin settings are in the app."
- The `/superadmin` platform-owner console (fleet, KPIs, impersonation, chat oversight). That is Boots/Damara's control plane, gated on `is_platform_admin`. The org portal is a separate, operator-facing surface.

### Relationship to the Manager Portal program

This is the operator-facing portal the program always intended (explicitly *not* `/superadmin`). Epic 1 (the KPI dashboard) shipped *inside* `/superadmin/kpis` for the platform owner. This portal is the **operator's** equivalent and successor — reframed around the navigation pattern Damara validated from Boots Portal.

---

## 2. Locked Decisions (from the brainstorm)

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | **Access model: regional manager = org owner/admin; sees ALL locations in their org.** No per-location subset. | The `org → brand → location` hierarchy already exists and RLS already lets any org member reach every location in their org. Zero schema change. Right for a 1–3 store pilot. Subset/area-coach scoping is deferred until an operator outgrows one overseer. |
| 2 | **Home: a new org-level layer in the operator app**, reached via a **role-gated dropdown under the user's initials** (top-right). Not `/superadmin`. | Matches the Boots Portal pattern Damara loves. Stays tenant-themed; keeps operators out of the platform console. |
| 3 | **Build order:** (1) Spine → (2) Analytics → (3) Team → (4) Billing + Integrations. | Spine is the container everything hangs off and the strongest "this is a platform" signal. (Flipped from the earlier "analytics first" once the investor/management framing emerged.) |
| 4 | **Billing is "demo-real" now; real Stripe deferred.** | Investors need to see the surface and the model (plan, seats, next invoice, "Manage subscription"), not a live charge. Avoids a multi-week payments detour before the July 14 pilot. Spec is written so this is easy to flip later. |
| 5 | **Brain nav item → lucide `Bot` icon; label stays "Brain."** | Damara's pick. Verified `Bot` exists in `lucide-react`. |
| 6 | **Chat instructions move from General → Branding (brand-scoped).** | In CAIT the AI voice is brand-specific (`brands.chat_prompt_addendum`), so it belongs with the brand it controls. (Boots keeps it in General because Boots is single-brand.) |
| 7 | **Branding is per-brand**, with a brand picker that appears only when an org has 2+ brands. | An org can hold multiple brands (the CAIT org holds McDonald's + Taco Deli). A normal single-brand franchisee never sees the picker. |

---

## 3. Program Floor Plan (umbrella)

### 3.1 The dropdown (under the user's initials)

Items render **by role**. Role gating is the "controls what you have access to" behavior.

| Item | Routes to | Visible to |
|------|-----------|------------|
| Settings | `/settings/general` | org **owner / admin** |
| Analytics | `/analytics` | org **owner / admin** — *added in Phase 2 when the dashboard is real; no dead link appears in Phase 1* |
| Admin Dashboard | `/admin` (the existing store-level app) | **manager and above** |
| Pilot Control | `/superadmin` | **platform admin only** (`is_platform_admin`) |
| Log out | — | everyone (existing behavior) |

In Phase 1 the dropdown shows **Settings · Admin Dashboard · Pilot Control · Log out**. Analytics joins in Phase 2.

### 3.2 Settings hub (left sub-nav)

Org-scoped. Separate from, and unchanged relative to, the per-location `/admin/settings`.

| Sub-nav | Scope | Phase | Backing today |
|---------|-------|-------|---------------|
| **General** | org-wide | **1 (spine)** | `organizations` + auth user — exists |
| **Branding** | per-brand | **1 (spine)** | `brands` table + RLS — exists |
| **Brain** (Bot icon) | org KB | later | location-level KB exists; org rollup later |
| **Team** | org members | 3 | `org_members` / `pending_invitations` + platform RPCs exist; accept-link route does not |
| **Integrations** | org | later (Phase D) | `org_integrations` registry exists (superadmin) |
| **Billing** | org | 4 | net-new; demo-real first |

In Phase 1, the Brain / Team / Integrations / Billing nav items are present but render a small **"Coming soon"** placeholder panel, so the shell reads as complete in a demo. They are replaced by real screens in later phases.

---

## 4. Phase 1 — "The Spine" (detailed design)

### 4.1 Scope

1. Role-gated dropdown (enhance `UserMenu`). Phase 1 items: Settings · Admin Dashboard · Pilot Control · Log out.
2. `/settings` shell + access guard + responsive sub-nav.
3. **General** screen (Profile + Organization).
4. **Branding** screen (per-brand, incl. the chat instructions that move here).
5. Placeholder "Coming soon" panels for Brain / Team / Integrations / Billing.

**Phase 1 requires no database migration.** All writes target tables whose RLS already permits them (`brands_update_admin`, `organizations_update_owner`) or go through Supabase Auth (profile, password).

### 4.2 Routing & file structure

```
src/app/settings/
  layout.tsx              ← SERVER. Access guard + shell (sub-nav + responsive frame)
  general/page.tsx        ← SERVER. Loads org + profile, renders GeneralForm
  branding/page.tsx       ← SERVER. Loads brands, renders BrandingForm (+ brand picker)
  team/page.tsx           ← SERVER. "Coming soon" placeholder (real in Phase 3)
  integrations/page.tsx   ← SERVER. "Coming soon" placeholder (Phase D)
  billing/page.tsx        ← SERVER. "Coming soon" placeholder (Phase 4)
  brain/page.tsx          ← SERVER. "Coming soon" placeholder (later)

src/app/settings/_components/
  SettingsNav.tsx         ← CLIENT. Sub-nav (active state via usePathname); responsive
  GeneralForm.tsx         ← CLIENT. Profile + Organization forms (interactive island)
  BrandingForm.tsx        ← CLIENT. Per-brand branding form
  BrandPicker.tsx         ← CLIENT. Shown only when org has 2+ brands

src/lib/org/
  membership.ts           ← SERVER. getActiveMembership(): { orgId, role } | null

src/app/api/org/route.ts       ← PATCH org name (owner-gated by RLS)
src/app/api/branding/route.ts  ← PATCH a brand's branding fields (admin-gated by RLS)
```

Server/client split follows the repo rule: the shell and pages are **Server Components**; only the interactive forms, the sub-nav (needs `usePathname`), and the dropdown are `"use client"` islands. No page is marked `"use client"` wholesale.

### 4.3 The dropdown (`UserMenu` enhancement)

`UserMenu` is already a client component (initials button + framer-motion dropdown showing email + Sign out). It gains the nav items from §3.1 above the Sign-out row.

**Data flow for gating (no client fetch):** a Server Component resolves the viewer's org role and platform-admin flag and passes them as props. The role is *not* in the JWT (it lives in `org_members`), so it must be resolved server-side and handed down — never fetched in the client component.

```
src/app/layout.tsx (server)  ──► resolve via getActiveMembership() + user.app_metadata.is_platform_admin
        │  props: { role, isPlatformAdmin }
        ▼
AppHeaderActions ──► UserMenu (client) renders items by role
```

`is_platform_admin` is readable from `user.app_metadata` client-side too (consistent with middleware), but we pass everything from the server for one source of truth. The exact injection point (`layout.tsx` vs `AppHeaderActions`) is finalized in the implementation plan.

### 4.4 Access gating

- `/settings/*` is gated by a **server-component guard** in `settings/layout.tsx`: resolve `getActiveMembership()`; if the role is not `owner` or `admin`, `redirect('/')`.
- We do **not** gate `/settings` in `middleware.ts`. The platform console gates on a JWT claim (`is_platform_admin`) which the edge middleware can read; org role is not in the JWT, so a server-component guard (which can hit the DB under RLS) is the correct mechanism. This keeps Phase 1 off the Tier-2 protected `middleware.ts`.
- `getActiveMembership()` performs an RLS-safe read: `select org_id, role from org_members where user_id = auth.uid() and org_id = active_org_id()`. RLS already restricts `org_members` to the caller's org.
- **Platform admins / impersonation:** a platform owner who is not an `owner`/`admin` member of the active org is redirected from `/settings` — they manage via `/superadmin`. Wiring the platform console into operator settings is out of Phase 1 scope.

### 4.5 General screen

**Profile card**
- Full name — editable; persists to Supabase Auth `user_metadata.full_name` (`supabase.auth.updateUser`). This is what drives the initials in `UserMenu`.
- Email — read-only ("Email can't be changed").
- Change password — reuses the password-reset flow shipped in #116 (link / trigger). Exact entry point confirmed in the plan.

**Organization card**
- Organization name — editable. RLS `organizations_update_owner` means **only the owner** can save. For an admin, the field renders read-only with a short note ("Only the org owner can rename the organization"). No silent failure: if a non-owner somehow submits, the API returns a friendly 403 message, not a raw RLS error.
- Slug — read-only (drives URL/tenant resolution; renaming it is a separate, deliberate operation).
- Plan / status — read-only display, from `organizations.status`.

**API — `PATCH /api/org`**: Zod-validated `{ name }`, `auth.getUser()` check, update `organizations` (RLS does the owner gate), structured error responses per the repo's API pattern.

### 4.6 Branding screen

- **Brand picker** (`BrandPicker`): shown only when the org has 2+ brands. Selecting a brand loads its fields. Single-brand orgs go straight to the one brand.
- **Editable fields per brand** (all on the existing `brands` row):
  - Colors (`brands.colors` jsonb — primary/accent etc.)
  - Logo URL, favicon URL, product tagline
  - Persona / tone (`brands.persona_tone`)
  - **Chat instructions** (`brands.chat_prompt_addendum`) — moved here from General
- **Theming relationship:** saving colors updates `brands.colors`; the existing `TenantStyles` server injection re-reads them on the next request, so the per-tenant CSS variables re-theme automatically. **Do not rename `--cait-gold`** (referenced in 30+ places).
- **Logo/favicon upload:** Phase 1 supports the text/jsonb fields (colors, tagline, persona, chat instructions) for sure. Image upload reuses the existing storage-upload pattern (same approach as team-avatar / the superadmin tenant editor); if the bucket/path needs setup it becomes a small fast-follow rather than blocking the Phase 1 text edits. Flagged in the plan.
- **API — `PATCH /api/branding`**: Zod-validated `{ brandId, colors?, logoUrl?, faviconUrl?, productTagline?, personaTone?, chatPromptAddendum? }`, `auth.getUser()` check, update `brands` (RLS `brands_update_admin` gates to owner/admin), structured errors.

### 4.7 Responsive

- **Desktop:** left vertical sub-nav (as in the mockup / Boots layout).
- **Mobile:** the sub-nav collapses to a horizontal tab strip (or a `select`) above the content. The shift app is mobile; this org layer will also be used on a laptop, so it must work at both widths.

### 4.8 Data flow (Phase 1)

```
Owner/admin clicks initials ▸ dropdown (role-gated) ▸ Settings
  └─ /settings/layout.tsx (server): getActiveMembership() ▸ guard ▸ render shell
       └─ /settings/general (server): load organizations row + auth user ▸ GeneralForm (client)
            └─ save ▸ PATCH /api/org (RLS owner gate) ▸ router.refresh()
       └─ /settings/branding (server): load brands for org ▸ BrandingForm + BrandPicker (client)
            └─ save ▸ PATCH /api/branding (RLS admin gate) ▸ router.refresh() ▸ TenantStyles re-themes
```

### 4.9 Error handling

- Every API route uses the repo pattern: `try/catch`, Zod `safeParse`, `auth.getUser()`, `401 / 400 / 403 / 500` with user-friendly messages (no raw Supabase/RLS strings in the UI).
- RLS rejection (e.g., admin trying to rename the org) → translated to a clear "Only the org owner can change this" message. **No silent fallback** to a placeholder value.

### 4.10 Testing

- **Unit (vitest):** `getActiveMembership()` role resolution; the dropdown's role→items mapping; `BrandPicker` visibility rule (hidden at 1 brand, shown at 2+).
- **API route tests (vitest):** `/api/org` PATCH (owner succeeds, admin gets friendly 403, unauthenticated 401, bad body 400); `/api/branding` PATCH (admin succeeds, viewer/manager 403). Follows the `/api/platform/kpi-export` route-test precedent.
- **Manual QA checklist:** owner sees Settings + Analytics + Admin Dashboard; admin sees the same minus org-name edit; manager sees only Admin Dashboard; platform admin additionally sees Pilot Control; branding save re-themes the per-location app; mobile sub-nav works.

---

## 5. Out of Scope (Phase 1)

- Real Stripe billing (Phase 4 starts demo-real).
- Team invite **acceptance** flow / magic-link route (Phase 3).
- Org-level Brain / KB management screen (later).
- Integrations connectors (Phase D).
- The Analytics portfolio dashboard (Phase 2 — already designed in the brainstorm; its own spec).

---

## 6. Dependencies, Risks, Guardrails

- **No migration in Phase 1.** If we later decide admins (not just owners) should rename the org, that is a one-line `organizations_update_admin` policy — a Tier-1 protected migration; surface the SQL for Damara to apply, don't auto-run.
- **Role-vocabulary wrinkle.** `org_members.role` is `owner/admin/manager/viewer` in code, but live pilot data has shown a `gm` anomaly. Phase 1 gating depends only on owner/admin vs. the rest. **Verify the role values on the live pilot org before relying on the gate.**
- **Protected files untouched in Phase 1:** `middleware.ts`, `next.config.ts`, `package.json`, `vercel.json` are all unchanged (gating via server guard; no new deps — `Bot` is already in lucide-react). Spec stays clear of the Tier-1/Tier-2 dance.
- **Repo norms:** small PRs (≤3 modified code files per gate), exact dep pins (none needed), one push per branch, handoff bundled with code.

---

## 7. Suggested PR breakdown (for the implementation plan)

1. **PR 1 — Role plumbing + dropdown.** `getActiveMembership()` helper + `UserMenu` role-gated items + server props wiring + unit tests. (No new screens; verifiable in isolation.)
2. **PR 2 — Settings shell + General.** `/settings/layout.tsx` guard + `SettingsNav` + `general/page.tsx` + `GeneralForm` + `/api/org` + placeholders for the other tabs + tests.
3. **PR 3 — Branding.** `branding/page.tsx` + `BrandingForm` + `BrandPicker` + `/api/branding` + tests; chat instructions land here.

Each PR is independently shippable and demoable. The plan (writing-plans) will turn these into bite-sized, TDD-friendly tasks.
