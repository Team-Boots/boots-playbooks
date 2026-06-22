# CAIT Multi-Tenant Architecture — Technical Spec & Future-Claude Guide

**Status:** Phase A shipped (DB-backed tenants, RLS, pgvector schema). Last updated 2026-05-11.
**Latest merge:** [PR #5](https://github.com/BootsAgentAI/cait/pull/5) — Phase A foundation (commit `796ee01`).
**Active branch:** `feature/phase-b-rag-retrieval` (Phase B = wire RAG into `/api/chat`).
**Predecessor phase:** [PR #4](https://github.com/BootsAgentAI/cait/pull/4) — file-based multi-tenant branding.
**Audience:** Damara (operator), future Claude sessions, future engineering hires.
**Maintenance rule:** This is the canonical CAIT architecture doc. Update after every merged PR (status, file layout, gaps, decisions).

---

# Next up:   https://github.com/BootsAgentAI/cait/security/dependabot

## 1. Why this exists

CAIT is being pitched to multiple QSR prospects (McDonald's via Christina, Taco Deli, potentially Burger King and others). Before this work, branding, restaurant context, and team roster were hardcoded in ~40 touchpoints across 14 files — re-branding for a new prospect meant hand-editing strings everywhere.

The original phase introduced a **tenant abstraction** modeled after the McHire pattern (one account = one prospect, fully configurable). It shipped file-based for demo speed. Phase A then promoted that abstraction onto a real Supabase schema: `organizations` → `brands` → `locations` with RLS-scoped tables for `team_members`, `action_items`, `pulse_checks`, `read_outs`, `read_ins`, `audit_events`, and pgvector `documents` / `document_chunks`. The file-based fixtures remain as a fallback for unauthenticated / DB-unreachable cases (and for demo grace).

**Where we are now:** The DB-backed path is live in production. Phase B wires pgvector retrieval into `/api/chat`. Phases C–F (Read-Out persistence, Read-In generator, Tier 2 integrations, bilingual, observability) are scoped but not started.

---

## 2. Architecture at a glance

```
┌─────────────────────────────────────────────────────────────────┐
│ User request → middleware.ts                                    │
│   1. Reads ?tenant=<slug> from URL                              │
│   2. Validates slug against tenantRegistry                      │
│   3. Sets cait_tenant_id cookie (30 days, sameSite=lax)         │
│   4. Supabase auth check → refresh session if needed            │
│   5. Redirect to /login if unauthenticated (except /auth/*)     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ src/app/layout.tsx (server component)                           │
│   getActiveTenantServer():                                      │
│     1. Reads cait_tenant_id cookie via next/headers             │
│     2. Tries getTenantConfigFromDB(slug)  ← Phase A             │
│         · queries locations + brand + team + actions + pulses   │
│         · RLS-scoped to the user's active_org_id                │
│     3. Falls back to file fixtures when:                        │
│         · RLS denies (caller is anon / not a member)            │
│         · DB unreachable                                        │
│         · slug not in DB yet                                    │
│   <TenantStyles /> injects per-tenant CSS variables             │
│   <TenantProvider> wraps the app with React context             │
│   generateMetadata() sets title + favicon from tenant.brand     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ All client pages call useTenant() — single source of truth      │
│ All existing CSS utilities (--cait-gold etc.) re-theme via the  │
│ injected variables; no rewrites needed at the styling layer.    │
│ Every page header mounts <AppHeaderActions /> for logout +      │
│ tenant switching.                                               │
└─────────────────────────────────────────────────────────────────┘

Chat route (separate path — still on fixtures, Phase B will swap):
  /api/chat reads tenant cookie via getActiveTenantFromRequest(req),
  builds system prompt + mock responses dynamically from active tenant.
```

### Why CSS variable injection (not Tailwind theme rewrite)

Tailwind v4's `@theme inline` already pulls from `:root` CSS variables. By re-declaring those variables in a `<style>` tag rendered server-side per request, every existing `var(--cait-gold)` utility automatically re-themes. **No page-level color rewrites were needed.** This is the load-bearing trick that kept the page migrations to imports + data-binding only.

---

## 3. File layout

```
src/lib/tenant/
  types.ts                 # TenantConfig, TenantBrand, TenantRestaurant, KnowledgeDoc
  registry.ts              # tenantRegistry map + DEFAULT_TENANT_ID + getTenantById/listTenants
  resolve.ts               # SERVER-ONLY (imports next/headers): getActiveTenantServer (DB-first), getActiveTenantFromRequest (fixture-only)
  cookie.ts                # CLIENT-SAFE: TENANT_COOKIE constant + writeTenantCookie helper
  context.tsx              # "use client" — TenantProvider + useTenant hook
  styles.tsx               # <TenantStyles tenant={...} /> — server component, dangerously-set CSS vars
  db.ts                    # Phase A — getTenantConfigFromDB(slug): hydrates TenantConfig from Supabase
  fixtures/
    mcdonalds-austin.ts    # McDonald's #12847, Austin TX — gold palette (fallback only)
    taco-deli-circle-c.ts  # Taco Deli Circle C, Slaughter Ln — green palette (fallback only)

src/lib/
  database.types.ts        # Generated Supabase types — regen on every schema change
  supabase/
    server.ts              # createClient() — cookie-backed SSR client (used by db.ts)
    client.ts              # createClient() — browser-side client (localStorage + cookies)

src/components/
  TenantSwitcher.tsx       # Header dropdown with logo + active checkmark
  UserMenu.tsx             # Supabase signOut + email display (avatar uses tenant primary)
  AppHeaderActions.tsx     # Phase A — shared TenantSwitcher + UserMenu cluster (mounted on every page)
  BottomNav.tsx            # Reads productName from useTenant()

supabase/
  migrations/              # 9 Phase A migrations (001..009) — source of truth for the live schema
  seed.sql                 # Seeds Boots Demo Holdings org + McDonald's & Taco Deli brands + 2 locations

docs/
  multi-tenant-architecture.md   # this file — internal source of truth
  phase-a-handoff.md             # Phase A wrap-up (COMPLETED)
  phase-b-kickoff.md             # Phase B starting state + scope
  phase-a-pre-flight.md          # Schema audit pre-tear-down
  CAIT_Technical_Build_Spec_PhaseAF.docx  # Canonical Phase A–F spec
  migrations-pending/            # Mirror of supabase/migrations/ for review

public/
  McDonalds.png            # Tenant logo (referenced by mcdonalds-austin.ts + DB brand row)
  tacodeli-logo.png        # Tenant logo (referenced by taco-deli-circle-c.ts + DB brand row)

middleware.ts              # Auth + tenant cookie writer (PROTECTED — diff-only edits)
src/app/layout.tsx         # Server-side tenant resolve + provider + CSS injection + metadata
src/app/api/chat/route.ts  # Tenant-aware system prompt + mock responses (still fixture-based; Phase B target)
```

### Critical client/server boundary

`resolve.ts` imports `next/headers` (server-only). `cookie.ts` is the client-safe split. **Do not import `writeTenantCookie` from `resolve.ts`** even though it'd be tempting — it will pull `next/headers` into the client bundle and break the build. (This bit us once during Phase 1; the fix was the cookie.ts split.)

---

## 4. TenantConfig shape (the contract)

```ts
interface TenantConfig {
  id: string;                    // URL slug, e.g. "mcdonalds-austin"
  brand: {
    productName: string;         // Always "CAIT" today — kept as field for future white-label
    productTagline: string;
    logoText?: string;
    logoUrl?: string;            // /tenants/{id}/logo.png or any /public path
    faviconUrl?: string;
    colors: {                    // Injected as CSS variables; replaces --cait-gold etc.
      primary: string;
      primaryLight: string;
      primaryDark: string;
      cream: string;
      brown: string;
      brownLight: string;
    };
  };
  restaurant: {
    name: string;                // "McDonald's #12847"
    location: string;
    gmName: string;
    timezone: string;
    brandFamily: string;         // "McDonald's" — used in chat system prompt + switcher label
    currentlyOnboarding: number;
    pendingActions: number;
    pulseResponses: number;
  };
  team: TeamMember[];            // existing type from src/lib/types.ts
  actions: ActionItem[];
  pulseChecks: PulseCheck[];
  shiftVibes: { am: ShiftVibes; pm: ShiftVibes; late: ShiftVibes };
  knowledgeDocs: KnowledgeDoc[]; // demo doc list shown in settings page
  chatPromptAddendum?: string;   // optional tenant-specific instructions appended to base CAIT prompt
}
```

This shape was deliberately designed to map 1:1 onto a future Supabase `tenants` table. Phase 2 can either store the whole thing as one JSON column or normalize into rows — consumer code (`useTenant()`) doesn't change either way.

---

## 5. How a tenant gets resolved (request-by-request)

1. **Middleware** sees `?tenant=taco-deli-circle-c` → validates against `tenantRegistry` → if valid, writes `cait_tenant_id` cookie. Then runs Supabase auth via `@supabase/ssr` `createServerClient`. Refreshes the session if needed and forwards updated cookies via `NextResponse.next({ request })`. Redirects to `/login` for unauthenticated non-auth routes.
2. **Layout** server component calls `getActiveTenantServer()`:
   - Reads `cait_tenant_id` cookie via `next/headers`
   - Falls back to `NEXT_PUBLIC_DEFAULT_TENANT` env var, then `DEFAULT_TENANT_ID` constant (`mcdonalds-austin`)
   - **Tries `getTenantConfigFromDB(slug)` first** (Phase A): joins `locations` → `brands` → `team_members` / `action_items` / `pulse_checks`. RLS scopes the result to the user's `active_org_id`.
   - **Falls back to `tenantRegistry`** when DB returns no rows, RLS denies, or the Supabase client can't be created. This keeps demo pages working when signed out.
3. **TenantStyles** writes `:root { --cait-gold: ...; ... }` for this tenant.
4. **TenantProvider** puts the tenant on React context.
5. Every client page calls `useTenant()` and reads `team`, `actions`, `brand`, etc.
6. Every page header mounts `<AppHeaderActions />` (TenantSwitcher + UserMenu). Sign-out is reachable from every screen.
7. **Chat API** independently calls `getActiveTenantFromRequest(req)` on its own request lifecycle. **Still fixture-based — Phase B will swap to DB-backed.**

### Switching tenants in the UI

`TenantSwitcher` (top-right of dashboard) renders `listTenants()` as a dropdown. Selecting a tenant:
1. Calls `writeTenantCookie(id)` (sets `cait_tenant_id` cookie via `document.cookie`)
2. Calls `router.refresh()` — which re-runs the server components, picking up the new cookie

This is why the cookie is **not** `httpOnly`: the client needs to write it.

---

## 6. What's done — feature checklist

### Original phase (file-based, PR #4)
- [x] `TenantConfig` shape + types
- [x] File-based registry with helper functions (`getTenantById`, `listTenants`)
- [x] Server-side tenant resolver (`next/headers` cookie read)
- [x] Client-side tenant cookie writer (split for build safety)
- [x] React context provider + `useTenant()` hook
- [x] CSS variable injection in root layout (server-rendered `<style>` tag)
- [x] Dynamic `<title>` and favicon via `generateMetadata`
- [x] Middleware reads `?tenant=` and persists in cookie (additive to existing auth flow)
- [x] All consumer pages migrated off `src/lib/demo-data.ts` (deleted)
- [x] Chat API builds system prompt dynamically from active tenant
- [x] Chat API mock fallback is roster-driven (no hardcoded name branches)
- [x] McDonald's fixture (`mcdonalds-austin`) with golden arches logo
- [x] Taco Deli fixture (`taco-deli-circle-c`) with green palette + Circle C address + bilingual roster + catering context
- [x] `TenantSwitcher` component — logo-aware dropdown, active checkmark
- [x] Logout exists via `UserMenu` (avatar in dashboard header)
- [x] Build green, lint clean, typecheck clean

### Phase A (DB-backed foundation, PR #5)
- [x] 9 Supabase migrations: organizations, brands, org_members, locations, team_members, action_items, pulse_checks, read_outs, read_ins, audit_events, documents, document_chunks, pending_invitations
- [x] RLS helpers — `active_org_id()` (reads JWT `app_metadata.active_org_id` with fallback), `has_role()`, `is_admin()`, `is_manager_or_above()`. EXECUTE granted to `authenticated` only
- [x] 36 RLS policies — every tenant-scoped table is `org_id = active_org_id()`; write policies role-gated
- [x] `match_documents` RPC — `SECURITY INVOKER`, location-scoped, ready for chat retrieval
- [x] `audit_events` table — SOC 2 prep, scoped by `org_id`
- [x] `documents` + `document_chunks` with pgvector ivfflat index, FK trigger to keep `chunk.location_id` in sync with `document.location_id`
- [x] Seed (Boots Demo Holdings org, McDonald's + Taco Deli brands, 2 locations, 12 team members, 10 actions, 6 pulses, Damara as owner)
- [x] `getTenantConfigFromDB(slug)` returns full `TenantConfig` from Supabase
- [x] `getActiveTenantServer()` DB-first with fixture fallback
- [x] `AppHeaderActions` — TenantSwitcher + UserMenu on every page (logout reachable everywhere)
- [x] Generated `database.types.ts` synced with live schema
- [x] Production verified — Vercel preview signed in via real Supabase auth, real DB data, RLS policies enforcing isolation

---

## 7. Known gaps & roadmap to production

### Tier 1 — required before any paying customer

| Gap | Status | What's needed |
|---|---|---|
| **No persistence** | ✅ **DONE** (Phase A) | Schema + RLS shipped in PR #5. Reads flow through DB; writes to come per feature. |
| **No tenant-scoped auth** | ✅ **DONE** (Phase A) | `org_members` + `active_org_id()` RLS helper. Every tenant-scoped table policies on `org_id = active_org_id()`. |
| **No per-tenant users/roles** | ✅ **DONE** (Phase A) | `org_members.role` (owner/admin/manager/viewer) + `has_role()` + `is_admin()` + `is_manager_or_above()` policies. |
| **Cookie can be set to any tenant id** | ⚠️ Partial | RLS prevents data leakage — switching to a tenant you don't belong to returns null rows, app falls back to fixtures. But middleware still allows the cookie write. Tighten before paid launch: middleware should reject slugs the user has no `org_members` row for. |
| **Knowledge base demo-only / not wired into chat** | ⚠️ Pipeline done, retrieval pending | pgvector pipeline + `match_documents` RPC shipped. **Phase B** wires `retrieveContext()` into `/api/chat`. |
| **Settings form doesn't save** | ❌ Still local-only | API route + Supabase write + cache invalidation. Not yet scheduled. |
| **Auth hardening** | ❌ Open | Supabase dashboard items: enable leaked password protection, switch DB connection allocation to percentage. |

### Tier 2 — required before scaling to multiple paying customers

| Gap | Why | What's needed |
|---|---|---|
| **No operator UI to create tenants** | Adding a tenant requires editing a `.ts` file (fixture) or running SQL (DB) | `/operator/tenants` page (Damara-only) — paste a roster, upload a logo, save. Translates to `organizations` + `brands` + `locations` inserts. |
| **No tenant lifecycle** | Trial → paid → suspended → churned not modeled | Status column on `organizations`; middleware respects suspended state |
| **No per-tenant billing** | All prospects today are free demos | Stripe customer per organization, Stripe webhook → update org status |
| **Audit log not wired** | Table exists, no inserts | ✅ `audit_events` table shipped (Phase A). Need: helper to write events from API routes + worker handlers. |
| **No tenant-specific integrations** | Slack, Resend, SMS providers, etc. should be per-tenant | Encrypted `tenant_integrations` table |
| **Invite-only onboarding flow** | Schema supports it (`pending_invitations`); app code doesn't yet | Email-send + accept-invite route handlers (use service_role for the join step per Phase A decision). |
| **`SECURITY DEFINER` helpers in `public` schema** | Supabase advisors flag these for SOC-2 | Move `active_org_id`, `has_role`, `is_admin`, `is_manager_or_above` to a private schema |

### Tier 3 — nice-to-haves

- Per-tenant favicon / OG image / open-graph metadata for shared links
- Tenant-specific email senders (Resend domains)
- White-label CAIT product name (currently architected for it via `brand.productName`, just locked to "CAIT" everywhere)
- Right-to-left / locale support for international brands
- Logo upload with image processing (resize, convert to WebP)
- Real `shift-hub/page.tsx` integration — its local `managers` array + `initialMessages` are still hardcoded and not pulled from tenant
- Delete `src/lib/tenant/fixtures/` once DB path is fully exercised in prod (fixture fallback then becomes dead code in `resolve.ts` + `registry.ts`)

---

## 7.5 Phase A summary (PR #5, 2026-05-11)

The single biggest change since the original write-up of this doc: tenant data is now in Supabase, not just `.ts` fixtures.

### Schema highlights

- **Hierarchy:** `organizations` (tenant root) → `brands` (e.g. McDonald's, Taco Deli) → `locations` (a specific store; what the cookie points at). Per-location children: `team_members`, `action_items`, `pulse_checks`, `read_outs`, `read_ins`. Org-level children: `audit_events`, `documents`, `pending_invitations`.
- **Cookie carries `locations.slug`** (e.g. `mcdonalds-austin`), not a UUID. The slug is unique and human-readable for shareable demo URLs.
- **`active_org_id()` reads JWT `app_metadata.active_org_id`** — set on the user's claims via the join step. Verifies the user is actually a member; falls back to first membership if the JWT claim is stale.
- **RLS pattern:** every tenant-scoped table policy is `org_id = active_org_id()` for SELECT; writes are role-gated via `has_role('admin' | 'owner')` or `is_manager_or_above()`. 36 policies total.
- **`team_members.tenure_days` is NOT a generated column** — `CURRENT_DATE` isn't IMMUTABLE so Postgres rejects a STORED generated column. Computed in app code as `CURRENT_DATE - start_date`.
- **`match_documents` is SECURITY INVOKER** (not DEFINER per spec). RLS on `document_chunks` provides the auth boundary.

### Code highlights

- `src/lib/tenant/db.ts` — single function `getTenantConfigFromDB(slug)` that hydrates a full `TenantConfig` with one location query plus three parallel queries for team / actions / pulses. Brand colors are JSONB and matched 1:1 to the `TenantColors` shape.
- `src/lib/tenant/resolve.ts` — `getActiveTenantServer()` is DB-first with fixture fallback. `getActiveTenantFromRequest()` is still fixture-only (Phase B target).
- `src/components/AppHeaderActions.tsx` — wraps `TenantSwitcher` + `UserMenu` for use in every page header. Calls `listTenants()` internally so callers don't need to thread the tenants array.

### Demo-grace fallback

When `getTenantConfigFromDB` returns null (unauthenticated, RLS-denied, slug unknown), `resolve.ts` falls through to `tenantRegistry`. This keeps the public marketing-style demo experience working without an account, *and* protects against DB outages in prod. Fixture deletion is a Tier 3 cleanup, not urgent.

### Known fragility carried over from Phase A

- **Middleware mystery:** if a browser carries a stale `sb-<other-project>-auth-token` cookie from a different Supabase project, supabase-js may return a truthy user from `getUser()` even though there's no valid session for *this* project. Middleware then lets the request through; the layout's server client subsequently runs as `anon` and RLS denies everything. Demo-safe for fresh browsers; bites devs who hop between Supabase projects. Likely fix: validate the JWT issuer against `NEXT_PUBLIC_SUPABASE_URL` in middleware before `isAuthenticated = true`.
- **Vercel env-var scoping:** Supabase env vars must be set on the **Preview** scope in addition to Production. Phase A burned an hour on this — Production-only scope causes `MIDDLEWARE_INVOCATION_FAILED` on preview deploys.

---

## 8. Adding a new prospect tenant — runbook

> **Phase A note:** there are now **two ways** to add a tenant — file-based (fast, no auth required, falls back path) and DB-backed (real, RLS-scoped, requires a member user). Pick based on what the prospect needs to see.

### Option A — file-based (fastest, public demo link, no login required)

```bash
# 1. Copy an existing fixture
cp src/lib/tenant/fixtures/mcdonalds-austin.ts \
   src/lib/tenant/fixtures/burger-king-anywhere.ts

# 2. Edit values in the new file:
#    - id (must match filename slug)
#    - brand.colors (use the prospect's brand palette)
#    - brand.logoUrl (point to a file you drop in public/)
#    - restaurant.{name, location, brandFamily}
#    - team (5–7 plausible members with realistic tenure/status mix)
#    - actions, pulseChecks, shiftVibes
#    - chatPromptAddendum (1–2 sentences of brand-specific context)

# 3. Drop a logo in public/
mv ~/Downloads/burger-king-logo.png public/burger-king.png

# 4. Register in src/lib/tenant/registry.ts
#    import { burgerKingAnywhere } from "@/lib/tenant/fixtures/burger-king-anywhere";
#    tenantRegistry: { ..., [burgerKingAnywhere.id]: burgerKingAnywhere }

# 5. Verify locally
npm run dev
# Visit http://localhost:3000/?tenant=burger-king-anywhere

# 6. Share the link
# https://<your-deployed-url>/?tenant=burger-king-anywhere
```

### Option B — DB-backed (real data, requires prospect login)

Either via SQL (current, manual) or via the future operator UI (Tier 2 gap):

1. Insert into `organizations` (one tenant root per buyer org).
2. Insert into `brands` (one per chain — McDonald's, Burger King, etc.). `colors` is JSONB matching the `TenantColors` shape exactly.
3. Insert into `locations` (one per restaurant — must have a unique `slug`).
4. Insert seed rows into `team_members`, `action_items`, `pulse_checks` scoped to that `location_id` (org_id auto-trigger or manual fill).
5. Create the prospect's user in Supabase Auth (email/password or invite).
6. Insert into `org_members` linking the user to the org with a role.
7. Set the user's JWT `app_metadata.active_org_id` (so `active_org_id()` returns it immediately on next sign-in).

Once the DB path is exercised, `getTenantConfigFromDB(slug)` will hydrate the new tenant; the fixture is not needed.

**Demo craft tips (learned the hard way during Taco Deli scaffolding):**
- Pick **one at-risk** member with a believable, brand-appropriate stressor (McDonald's James = drive-thru burnout; Taco Deli Brandon = second-job conflict). The prospect needs to feel "yes, this could be one of mine."
- Pick **one rising star** asking about growth — gives the chat something positive to recommend.
- Tune `shiftVibes` so PM and AM differ — the radar chart in `/pulse` is much more compelling when not flat.
- Write `chatPromptAddendum` in 1–2 sentences that name the brand's actual revenue dynamic (catering, drive-thru, breakfast tacos). The system prompt will use this to sound specific.

---

## 9. Critical things future Claude needs to know

### Operational gotchas

1. **`middleware.ts` is protected by a CLAUDE.md hook.** PreToolUse blocks edits regardless of chat approval. If a feature requires middleware changes, prepare the diff as text and have Damara paste it. Do not try to circumvent the hook.

2. **`next.config.ts`, `package.json`, `.env*`, `vercel.json`, `supabase/migrations/*`, `.github/workflows/*` are also on the same protected list.** Same workflow: prep the diff, have Damara apply.

3. **`resolve.ts` is server-only.** Anything imported from a client component must come from `cookie.ts` or `context.tsx`. The build will fail loudly if you cross this boundary — read the error trace, it's clear about which file pulled `next/headers` into the client bundle.

4. **Tenant cookie is NOT httpOnly.** The TenantSwitcher needs to write it from the client. If you ever change this to httpOnly, the switcher dropdown breaks and you'll need a route handler to mutate it server-side.

5. **CSS variable injection happens in `<head>` via `<style dangerouslySetInnerHTML>`.** This is intentional — it must beat the body render so there's no flash of wrong colors. Do not move it.

6. **The `--cait-gold` variable name is load-bearing.** It's referenced by ~30+ Tailwind utilities throughout the app. Even though it now holds the *tenant's* primary color (not always gold), do not rename it. The CSS variable name decoupled from semantics is the whole reason the per-tenant theming works without rewriting pages.

7. **Vercel env-var scoping** (added Phase A, 2026-05-11): Vercel scopes env vars by **Production / Preview / Development**. They don't inherit. Setting Supabase URLs on Production only causes `MIDDLEWARE_INVOCATION_FAILED` on preview deploys — middleware crashes because `process.env.NEXT_PUBLIC_SUPABASE_URL` is undefined. Always tick all three scopes when editing a Supabase or AI-provider variable.

8. **`active_org_id()` permission denied (42501) means anon, not bug** (added Phase A, 2026-05-11): if you see `permission denied for function active_org_id` in logs, the calling user is `anon`, not `authenticated`. The function has EXECUTE for `authenticated` only by design. Causes: server-side Supabase client created without a valid session cookie — usually a stale `sb-*` cookie from a different Supabase project (see middleware fragility note above), or a missing `sb-<projectref>-auth-token` cookie entirely. Fix: have the user sign out, clear all `sb-*` cookies, sign back in.

### Project context

- This is a **paid-pilot-trajectory product** (target launch: 2026-07-14). Phase A is live in production but no operator-managed customer is on it yet. Don't over-engineer for hypothetical multi-org scale; do build for the upcoming Amp11/Christina pilot.
- The target buyer is **Christina** — Damara's collaborator from McHire. The McHire pattern (operator provisions account per prospect, brands it, loads roster, demos it) is the explicit reference model.
- Damara works **one task at a time**. Never batch multiple feature requests into a single change.
- Always run `npm run lint` and `npx tsc --noEmit` before declaring work done. Both must be clean.
- Damara uses `npm`, not pnpm. Exact-pinned versions, no `^` or `~`.
- Damara is a solo builder. This architecture doc is her source-of-truth across sessions; keep it current after every PR.

### Future Claude's first move on this codebase

If a session opens with a request to extend tenant capability:
1. Read this doc.
2. Read `docs/phase-b-kickoff.md` (or whichever phase doc is active) to understand current scope.
3. Read `src/lib/tenant/types.ts` for the `TenantConfig` contract.
4. Read `src/lib/tenant/db.ts` for how DB data hydrates into `TenantConfig`.
5. Read `src/app/layout.tsx` for the request → context flow.
6. Ask Damara which path the work targets: DB-backed (real users, real data) or fixture (public demo link). The two coexist by design.

---

## 10. References

- Active phase: `docs/phase-b-kickoff.md`
- Wrap-up of previous phase: `docs/phase-a-handoff.md` (marked COMPLETED)
- Pre-Phase-A schema audit: `docs/phase-a-pre-flight.md`
- Full Phase A–F spec: `docs/CAIT_Technical_Build_Spec_PhaseAF.docx`
- Original implementation plan (file-based phase): `~/.claude/plans/hey-claude-this-steady-squid.md` (not in repo)
- Phase A plan: `/Users/agentboots/.claude/plans/read-in-docs-folder-wobbly-pelican.md` (not in repo)
- PRs:
  - [PR #3](https://github.com/BootsAgentAI/cait/pull/3) — pgvector RAG pipeline (merged)
  - [PR #4](https://github.com/BootsAgentAI/cait/pull/4) — file-based multi-tenant branding (merged)
  - [PR #5](https://github.com/BootsAgentAI/cait/pull/5) — Phase A: DB-backed schema + tenant resolver (merged 2026-05-11)
- CAIT product CLAUDE.md: `CLAUDE.md` (project root)
- Supabase project: `jssvwzirnizdzgpkuqjt`
