# CAIT Operator Console — Design Spec

**Date:** 2026-06-05 · **Status:** DESIGN (awaiting Damara's spec review)
**Operator:** Damara Carlentine · **Pilot:** July 14, 2026 (~39 days out)
**Supersedes:** the read-only sequencing in `docs/project-status/2026-06-05-pilot-ops-portal-plan.md`
(that plan's §3 P1/P2 "defer all CRUD" ordering is retired; its security work — PR-1 leak lockdown,
the gated-RPC access model, the verified KPIs — still stands and this design builds on it).

---

## 1. Problem & goal

Damara runs the CAIT pilot while being pulled in a hundred directions. She needs a single
**operator console** that gives her *full visibility and full control* over every tenant org — the
same operator-grade control she has shipped in five prior multi-tenant systems (Boots Portal,
McHire-scale). The read-only Command Center we shipped (PR #53) is a good health view but, next to
what she has built before, it feels backwards: aggregates only, no fleet management, no drill-in, no
ability to act.

**Goal:** turn `/superadmin` into a full operator console — see every org, manage it, drill into its
real data, and act as it — built on CAIT's existing gated-RPC + RLS foundation, with **minimal
deploy/CI churn**, delivered agent-driven, in time to run the July 14 pilot.

**Non-goal:** rebuilding the tenant-facing app. The tenant UI is reused as-is (that's the point of
view-as). We add operator surfaces on top.

## 2. What's reused (nothing is thrown away)

- **PR #53 Command Center** → becomes the **Health tab** of the new console. `StatTile`, `AlertBand`,
  `Sparkline`, `platform_dashboard_overview()` + its Zod schema all carry forward unchanged.
- **Access foundation:** `active_org_id()`, `is_platform_admin()`, `set_active_org_by_slug`,
  `provision_real_tenant` (proves cross-org writes via gated definer RPCs — no service-role client),
  `audit_events`, the `/superadmin/layout.tsx` two-layer admin guard, the fixed admin palette.
- **Existing primitives:** `AdminTable`, `StatusBadge`, `StatTile`. The existing demo-tenant CRUD at
  `/superadmin/tenants` + `/api/platform/*` stays.

## 3. Architecture spine

### 3.1 View-as / act-as = "active-org takeover" (the load-bearing decision)

A platform admin can set their **active org to any org**, after which the **entire existing tenant UI
renders that org's real data through normal RLS** — Damara literally uses the tenant's pages.

- **Mechanism:** extend `set_active_org_by_slug` (or a sibling `platform_impersonate_org(org_id)`) so
  a platform admin may target *any* org, not only orgs they are a member of. The RLS layer gets a
  platform-admin path: either `active_org_id()` resolves the impersonated org for platform admins, or
  policies admit `is_platform_admin()`. (Exact RLS approach is decided in the E2 plan after auditing
  every policy; see §6 Open Decisions.)
- **Act-as writes** go through the **normal tenant routes** — now permitted in the impersonated org —
  and every write is logged to `audit_events` tagged `actor = platform admin, acting_as = org`.
- **Safety:** a persistent **"Viewing as «Org»" banner** with one-click exit, rendered whenever the
  active org ≠ the admin's home org. Exit restores the admin's own active org.
- **No new service-role client.** The only sanctioned service-role use remains the platform-admin
  grant (E5, explicit approval).

**Honest tradeoff:** the RLS layer now treats platform-admin specially, so a compromised platform-admin
session can reach any org's data. Accepted for the pilot because (a) Damara is the single operator,
(b) the flag lives in `auth.users.raw_app_meta_data.is_platform_admin`, settable only via the Auth
admin API, and (c) every impersonated write is audited. **Rejected alternatives:** a service-role admin
client (larger blast radius, no precedent in app code) and per-page definer reads (doesn't give the
"use their actual pages" experience).

### 3.2 Fleet/admin reads & writes

- **Cross-org reads** (fleet roster, org detail, analytics) → gated `SECURITY DEFINER` reporting RPCs,
  exactly the `platform_dashboard_overview` pattern: `IF NOT is_platform_admin() THEN RAISE 42501`,
  `search_path` pinned, `REVOKE anon/public`, `GRANT authenticated`.
- **Cross-org writes** (toggle test flag, set status, set launch limit, etc.) → gated definer write
  RPCs that also `INSERT INTO audit_events`. Called from `/api/platform/*` routes (Zod-validated,
  `auth.getUser()` checked) following the existing API-route pattern.

## 4. Build & deploy discipline (explicit requirement)

The console is built to **minimize Vercel deploys, CI runs, and security re-scans** — Damara's stated
pain. The contract:

1. **One epic branch (`feat/operator-console`) in a git worktree**, agent-driven. Small, focused
   commits; **gates (`npm run lint && npx tsc --noEmit && npm run build`) run locally** after each
   chunk — not a CI run per push.
2. **No push per commit.** No push ⇒ no preview deploy, no CI, no security re-scan. Spec/plan/doc/
   handoff commits never leave the machine until they ride with code.
3. **Push + one PR per finished epic** ⇒ exactly one preview deploy, one CI run, one security scan,
   one production deploy on merge. Target: **~5 milestone deploys** for the whole console (one per
   epic), versus ~14 for a one-PR-per-feature approach.
4. **Migrations** stay on the manual-apply ritual (surface ASCII SQL → Damara applies in Supabase →
   reports success → dependent code proceeds). DB changes never touch Vercel.
5. Within an epic, commits remain small and reviewable for *quality*; pushes are batched for *fewer
   deploys*. This reconciles the small-chunks discipline with the no-churn requirement.

**Execution model:** `writing-plans` produces a per-epic implementation plan; the epic is built
agent-driven (subagent-driven-development / executing-plans) with review checkpoints. The lead runs
gates locally; Damara dogfoods each epic milestone before its single push.

## 5. Decomposition — five epics (= ~5 milestone PRs)

| # | Epic | Branch milestone | Delivers |
|---|------|------------------|----------|
| **E1** | **Fleet console** | one PR | `/superadmin` = org table (every org, owner email, status, is_test toggle, counts) + header stats + launch-limit control. Tabs: **Fleet · Health · Signups**. |
| **E2** | **View-as / act-as** | one PR | Active-org takeover + "Viewing as" banner + exit + audited writes. Drill from any org row into their real pages and operate as them. |
| **E3** | **Org detail console** | one PR | Per-org drill-in page: their roster, KB health, usage, read-outs, with write controls that don't require full impersonation. |
| **E4** | **Cross-org analytics** | one PR | Real usage/engagement over time, per-org and fleet-wide (the Analytics screen, grounded in CAIT data — depends on telemetry accumulating). |
| **E5** | **Settings & access** | one PR | Operator settings, tenant-facing admin richness where act-as needs it (Team/Branding/Integrations), role vocabulary fix, platform-admin grant (first service-role use — explicit approval). |

**Spine = E1 + E2** (see-and-control every org). E3–E5 deepen it. Each epic is independently useful and
shippable; each gets its own plan → build → dogfood → single push.

---

## 6. E1 — Fleet console (detailed design)

### 6.1 Verified data facts (live DB, 2026-06-05)
- `organizations`: `id, name, slug, status('trial'|'active', default trial), created_at, updated_at`.
  **No `is_test`, no `plan`, no `launch_limit`** — E1 adds the first two concepts.
- Owner email: not on `organizations`; resolve via `org_members WHERE role='owner'` → `auth.users.email`
  (definer-only; `auth.users` is not directly readable). Role vocab is live `owner`/`viewer` (+ a known
  `gm` bug) — E1 only reads `role='owner'`, full role work is E5.
- `pending_invitations`: `org_id, email, role, token, expires_at, accepted_at, created_by` → the
  invite/waitlist funnel for the Signups tab.

### 6.2 Migrations (surfaced as ASCII SQL, Damara applies, then code proceeds)
1. **`02N_org_test_flag.sql`** — `ALTER TABLE organizations ADD COLUMN is_test boolean NOT NULL DEFAULT
   false;` Explicit, replaces the brittle `slug ILIKE '%demo%'` heuristic. (022's demo classifier can
   later read this column — not changed in E1.)
2. **`02N_platform_settings.sql`** — a singleton `platform_settings` table holding `launch_limit int`
   (max orgs allowed to onboard) + RLS (platform-admin only), seeded with a sensible default.
3. **`02N_platform_org_roster.sql`** — `platform_org_roster()` SECURITY DEFINER, gated. Returns one row
   per org: `id, name, slug, status, is_test, created_at, owner_email, locations, members, brands,
   conversations, messages, docs_ready, open_actions, at_risk, last_activity_at`. Aggregate counts only
   (no row PII beyond owner_email, which a platform admin is entitled to).
4. **`02N_platform_org_writes.sql`** — `platform_set_org_test_flag(p_org_id, p_is_test)`,
   `platform_set_org_status(p_org_id, p_status)`, `platform_set_launch_limit(p_limit)`. Each: gate +
   `search_path` + perform write + `INSERT INTO audit_events`. `REVOKE anon/public`, `GRANT authenticated`.

> Exact column list re-verified against `information_schema` immediately before each migration is
> written (CAIT migration ritual). Migrations may be consolidated where cohesive.

### 6.3 App surface
- **`/superadmin/page.tsx`** → Fleet console. A tab strip **Fleet · Health · Signups** (URL: `/superadmin`,
  `/superadmin/health`, `/superadmin/signups`, or query-tab — decided in the E1 plan).
  - **Header stats** (reuse `StatTile`): Total orgs · Real vs Test · Active · Launch limit (editable).
  - **Org table** (reuse `AdminTable` + `StatusBadge`): columns name, owner email, status badge,
    is_test toggle, key counts, and row actions **Open** (→ E3 detail) / **View as** (→ E2). Server
    component fetches `platform_org_roster()`, Zod-parsed (same pattern as the dashboard schema).
  - **Write controls:** is_test toggle (optimistic + rollback on error), launch-limit input + Save.
    Calls new `/api/platform/orgs/*` routes (Zod, `auth.getUser()`, gated write RPC).
- **Health tab** = the existing Command Center (PR #53 components, unchanged).
- **Signups tab** = real vs demo signups, never-signed-in, invite funnel from `pending_invitations`
  (folds in the retired PR-6/PR-7 intent). May reuse `platform_dashboard_overview.signups` for headline
  counts; a dedicated roster read is deferred to whichever epic needs the full table.

### 6.4 Error handling, security, testing
- Server-component reads: RPC error / Zod mismatch → explicit "unavailable" state, never fabricated
  zeros (the PR #53 failure-policy invariant carries forward). `console.error` logs cause (pre-Sentry).
- Every write route: `try/catch`, `auth.getUser()`, Zod `safeParse`, user-friendly errors, gated RPC.
- RLS: new table + columns get RLS; new RPCs gated by `is_platform_admin()`; advisors re-run after apply.
- Testing: unit-test the Zod roster schema + the toggle/optimistic-rollback logic; lint+tsc+build green
  locally before the single push; Damara dogfoods the live fleet table against the verified §8 numbers
  from the umbrella plan before push.

---

## 7. E2–E5 — architectural sketch (detailed in their own spec/plan cycle)

- **E2 view-as/act-as:** audit every RLS policy; choose the platform-admin RLS path; impersonation
  state (cookie or `user_active_org` row reused) + banner + exit; audit tagging of impersonated writes.
- **E3 org detail:** `platform_org_detail(org_id)` definer read (roster, KB health, usage, read-outs);
  scoped write controls that don't require full impersonation.
- **E4 analytics:** time-series reads over `messages`/`conversations` telemetry (depends on telemetry
  accumulating; until then, honest "awaiting" like the Health tab). Per-org + fleet-wide.
- **E5 settings & access:** operator settings; tenant-facing Settings/Branding/Team/Integrations
  richness where act-as needs it; `org_members` role vocabulary fix (`owner`/`viewer` + `gm` bug);
  platform-admin grant (introduces `src/lib/supabase/admin.ts`, first service-role client — **explicit
  Damara approval required**).

## 8. Open decisions / risks (resolved in the relevant epic's plan)

1. **E2 RLS approach** — `active_org_id()` returns impersonated org for platform admins, vs policies
   admit `is_platform_admin()`. Needs a full policy audit. (E2)
2. **Plan concept** — CAIT has only `status` (trial/active), not Boots Portal's plan tiers. E1 maps
   "plan" to `status`; a real plan column is added only if Damara wants tiers. (flag)
3. **Per-org usage honesty** — never use the org-membership proxy (it over-counts the admin who is in
   every org). Use real per-org counts (locations/members/brands/conversations joined by org). (E1)
4. **Telemetry dependency** — E4 depth and some Health/usage signals depend on per-message telemetry
   accumulating; render "awaiting" until real data exists. (E4)
5. **Role vocabulary + `gm` bug** — blocks any role editor; fix in E5 before write-to-role surfaces.
6. **Epic base** — rebase `feat/operator-console` onto `origin/main` (which now has #53 via squash)
   before E1's first push.

## 9. Next steps

1. Damara reviews this spec.
2. `writing-plans` → E1 implementation plan.
3. Set up `feat/operator-console` worktree (rebased on `origin/main`), build E1 agent-driven with local
   gates, surface E1 migration SQL for manual apply, Damara dogfoods, **then** the single E1 push.
4. Repeat per epic (E2…E5), each its own plan → build → dogfood → one push.
