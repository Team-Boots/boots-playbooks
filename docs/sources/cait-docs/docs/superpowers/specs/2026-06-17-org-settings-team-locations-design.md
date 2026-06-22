# Org Settings: Team + Locations — Design

**Date:** 2026-06-17
**Branch:** `feature/org-settings-team-locations`
**Author:** Boots (with Damara)
**Status:** Approved design — ready for implementation planning

---

## Problem

The `/settings/team` page shows "Coming soon", and there is no `/settings/locations`
page. Operators (owner/admin) need to manage their organization from inside the app:

1. Manage the **restaurant roster** (`team_members`) at a location, including
   offboarding (`departed_at`, `is_voluntary`) which exists in the DB but is not
   surfaced anywhere in the UI.
2. Manage **app access** — who can log into CAIT and at what access level — so an
   above-shift-manager person can be made an **Admin** and reach the settings area.
3. **Switch between locations** when an org owns more than one (this is a
   multi-tenant app), and see the org's locations.

This is operator-facing (NOT `/superadmin`, which is Damara + internal pilot team).

## Goals

- Real `/settings/team` page with two sections: **Roster** and **App Access**.
- New `/settings/locations` page: list the org's locations, show the active one,
  switch between them.
- Add "Locations" to the settings sidebar nav.
- Surface roster offboarding fields (`departed_at`, `is_voluntary`).
- Let an owner promote a member to `admin` so they gain settings access.

## Non-Goals (explicitly deferred)

- **Invitation accept flow + email send.** No accept-invitation / signup-linkage /
  email-send path exists anywhere in the app today (even `/superadmin` only records
  invite rows). Building create → email → accept → signup → `org_member` is a
  separate epic. v1 **records** invitation rows only; the working access lever is
  changing an existing member's role.
- **New roles.** None needed (see Key Findings). No role-constraint migration.
- **Location CRUD** (create/edit/deactivate locations). v1 is switch + view only.
- **Admin-level app-access writes.** v1 is owner-only (see Decisions).
- **Per-location access control / linking a `team_members` row to an auth login.**
  The roster and the app-access layer remain separate tables; the page shows both
  but does not hard-link individual rows.

## Key Findings (ground truth from codebase exploration)

- **Two distinct concepts the request blends:**
  - `team_members` — restaurant **roster**, location-scoped, no login. Roles:
    `crew`, `shift_lead`, `assistant_manager`, `general_manager`. Has
    `departed_at` (date, nullable) + `is_voluntary` (bool, nullable) from
    migration 033. Source of truth in screenshots.
  - `org_members` — app **users** with a login (`auth.users` FK), org-scoped.
    Roles: `owner`, `admin`, `manager`, `viewer`.
- **`org_members.admin` already exists and already unlocks `/settings`** (the
  `/settings/layout.tsx` gate is `role === 'owner' || role === 'admin'`). "Add an
  Admin role" = set a member's `org_members` role to `admin`. **No new DB role.**
- **`departed_at` + `is_voluntary` already exist** on `team_members` (migration
  033). Only the UI is missing. **No migration to add them.**
- **No org-scoped member-management RPCs exist.** Only `platform_*` RPCs
  (migration 037/039) exist and they are gated to `is_platform_admin()`. We need
  org-scoped twins gated to the caller's own org.
- **`org_members` RLS:** only **owners** can INSERT/UPDATE/DELETE in their active
  org; admins can SELECT only. This aligns with the owners-only decision.
- **Location switching today** is what `TenantSwitcher` does: call
  `set_active_org_by_slug(location_slug)` RPC (verifies membership, upserts
  `user_active_org`) + `writeTenantCookie(slug)` + `router.refresh()`. The active
  location is resolved from the tenant cookie slug → `locations.slug`. We reuse
  this exactly — no new switching mechanism.
- **Listing an org's locations:** plain RLS-scoped select on `locations`
  (`org_id = active_org_id()`), no RPC required.

## Decisions

1. **App-access writes are owner-only** (admins see App Access read-only). Matches
   existing RLS; avoids privilege escalation (admin minting admins/owners).
2. **Invitations are record-only in v1** (accept/email deferred to its own epic).
3. **Page gating unchanged** — `/settings/*` stays owner+admin.
4. **Three PRs, built in order: Locations → Roster → App Access.** No-migration
   pages first; the single migration is isolated to the last PR.

## Architecture

Each settings page follows the existing pattern: a **server component** page that
auth-checks + loads data, rendering a **client island** for interactivity. The
settings layout (`src/app/settings/layout.tsx`) already enforces the owner+admin
gate, so individual pages inherit it.

### PR 1 — `/settings/locations` (switch + view) — no migration

- **New route:** `src/app/settings/locations/page.tsx` (server component).
  - Loads `locations` for the active org via RLS:
    `supabase.from('locations').select('id,name,slug,address').order('name')`.
  - Reads the active location slug from the tenant cookie to mark the active row.
- **New client island:** `src/app/settings/locations/_components/LocationsManager.tsx`.
  - Renders the list; each non-active row has a "Switch" action that calls
    `set_active_org_by_slug(slug)` (RPC), `writeTenantCookie(slug)`, then
    `router.refresh()` — the same sequence `TenantSwitcher` uses. Extract the
    switch logic into a shared helper if it reduces duplication, otherwise mirror.
  - Empty/single-location state: show the one location, no switch affordance.
- **Nav:** add `{ href: '/settings/locations', label: 'Locations', icon: MapPin }`
  to `src/app/settings/_components/SettingsNav.tsx` (place after Team).

### PR 2 — `/settings/team` › Roster (`team_members`) — no migration

- **Route:** replace `src/app/settings/team/page.tsx` "Coming soon" with a server
  component that loads roster + (in PR 3) app-access data.
  - Roster load: `team_members` for the active location via `getActiveLocationId()`
    + RLS, including `departed_at`, `is_voluntary`, `role`, `status`.
- **Client island:** `src/app/settings/team/_components/RosterSection.tsx`.
  - Lists members; add / edit / **offboard** (set `departed_at` + `is_voluntary`
    toggle) / reactivate (clear `departed_at`/`is_voluntary`).
  - Roster roles: the existing four only.
- **API:** extend `src/app/api/team/route.ts`.
  - `POST` already exists (add member). Add `PATCH` (edit fields + offboard) and
    confirm/add `DELETE` if needed. Follow auth → Zod → `getActiveLocationId()` →
    RLS-scoped write → `42501` → 403 mapping → response.
  - Zod schemas extended for `departed_at` (nullable ISO date) and `is_voluntary`
    (nullable bool).
- **Types:** keep `database.types.ts` in sync if any column typing is touched.

### PR 3 — `/settings/team` › App Access (`org_members` + invitations) — migration

- **Migration** `045_org_member_management.sql` (latest on disk is `044`; confirm
  the next free number at build time in case of uncommitted migrations):
  org-scoped `SECURITY DEFINER` RPCs, each verifying the caller is an **owner** of
  `active_org_id()`, bound to `active_org_id()` (no `p_org_id` parameter), each
  writing an `audit_events` row, mirroring the migration 037 patterns:
  - `org_set_member_role(p_user_id uuid, p_role text)` — with **last-owner guard**.
  - `org_remove_member(p_user_id uuid)` — with **last-owner guard**.
  - `org_create_invitation(p_email text, p_role text, p_expires_days int default 14)`
    — validates role/email, dedupes pending invites, generates token + expiry.
  - `org_revoke_invitation(p_id uuid)` — blocks revoking accepted invites.
  - `EXECUTE` granted to `authenticated`; the owner check is inside each function.
- **API routes:** `src/app/api/org/members/route.ts` (PATCH role, DELETE member)
  and `src/app/api/org/invitations/route.ts` (POST create, DELETE revoke) —
  org-scoped twins of `/api/platform/*`, following the standard route pattern.
- **Client island:** `src/app/settings/team/_components/AppAccessSection.tsx`.
  - Lists `org_members` (name/email + role) + pending invitations.
  - Owner: change role (incl. → `admin`), remove member, create/revoke invite.
  - Non-owner (admin): read-only view of the section.
  - Surface a small note that invitations are recorded but the accept/email flow
    is forthcoming (honesty rule).

## Data Flow

```
/settings/locations (server)  → RLS select locations (active org)
                              → LocationsManager (client)
                              → switch: set_active_org_by_slug + cookie + refresh

/settings/team (server)       → RLS select team_members (active location)
                              → RLS select org_members + pending_invitations (active org)
                              → RosterSection (client)    → /api/team (POST/PATCH/DELETE)
                              → AppAccessSection (client)  → /api/org/members,
                                                            /api/org/invitations
                                                            → org_* RPCs (owner-gated)
```

## Error Handling

- All API routes: `try/catch`, auth check first, Zod validation, RLS `42501` → 403
  friendly message, other errors → 500 with `console.error`, never leak raw
  Supabase strings to the UI.
- RPCs raise `42501` for non-owner callers and a clear message for last-owner
  violations; API routes map these to 403 / 409 with user-friendly copy.
- Location switch failure (non-member / unknown slug) → inline error, no redirect.

## Testing

- API route tests (vitest, following the `/api/platform/*` and kpi-export test
  patterns already in the repo): auth required, Zod rejection, owner-gating,
  last-owner guard, RLS 42501 → 403 mapping.
- Manual QA per PR: lint + `npx tsc --noEmit` + `npm run build` clean; dogfood the
  page against the dev DB (cait-org has multiple locations: `cait`,
  `mcdonalds-austin`, `taco-deli-circle-c`).
- PR 3 migration is surfaced to Damara to apply in the Supabase SQL editor
  **before** dependent code QA (migration discipline).

## Migration Discipline

Only PR 3 has a migration. Per repo rules: the SQL is written to
`supabase/migrations/045_org_member_management.sql`, surfaced in chat with the file
path, and Damara applies it in the Supabase SQL editor against the remote dev DB.
Implementation of the PR-3 RPC-dependent API/UI resumes only after she confirms the
migration is applied.

## Rollout / PR Sequence

1. **PR 1** `feat: /settings/locations switch + view` (no migration)
2. **PR 2** `feat: /settings/team roster management + offboarding` (no migration)
3. **PR 3** `feat: /settings/team app-access (org member roles + invites)` (migration)

Each PR: one logical change, verified green, handoff doc bundled in the same commit.
