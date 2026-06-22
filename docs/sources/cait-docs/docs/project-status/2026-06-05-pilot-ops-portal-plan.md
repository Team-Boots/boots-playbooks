# CAIT Pilot Operations Portal — Verified Architecture & Phased Plan

**Date:** 2026-06-05 · **Author:** Ace (lead) via multi-agent design+verify workflow
**Pilot launch:** July 14, 2026 (~39 days out) · **Project:** Cait (`jssvwzirnizdzgpkuqjt`)
**Status:** PLAN — awaiting Damara's go + decisions. No code written yet.

> This plan was produced by a 14-agent design workflow whose verifiers ran **real read-only SQL**
> against the live DB. Every load-bearing number below is verified, not assumed.

---

## 0. The headline: a live PII leak (fix first, independent of the portal)

`v_auth_login_report` (anon SELECT, `security_invoker` NOT set) + `get_auth_login_report()` (anon
EXECUTE) + `send_daily_auth_login_report()` (anon EXECUTE) expose **all 13 real signup
emails/phones over `auth.users` to unauthenticated callers**. Supabase advisors return
`auth_users_exposed` **ERROR** + `security_definer_view` **ERROR**. This is a real external data
leak, not just a portal dependency. **PR-1 closes it before any consuming page ships.**

---

## 1. Access model (settled)

**Option C — SECURITY DEFINER reporting RPCs, gated internally by `is_platform_admin()`.**

- Cross-org **reads** → definer RPCs: `IF NOT public.is_platform_admin() THEN RAISE EXCEPTION
  USING ERRCODE='42501'`, `SET search_path = public, pg_catalog`, `REVOKE EXECUTE FROM anon, public`,
  `GRANT EXECUTE TO authenticated`. This matches the live precedent (`provision_real_tenant`,
  `set_active_org_by_slug`). **No service-role client exists in app code and none is introduced for reads.**
- Cross-org **writes** → same definer-RPC pattern, **except** granting/revoking `is_platform_admin`
  (the flag lives in `auth.users.raw_app_meta_data`, writable only by the Auth admin API) — that is
  the **one** sanctioned service-role use, and it is deferred past v1.
- **Rejected:** Option B (additive `OR is_platform_admin()` on the 17 RLS-scoped pilot tables —
  broadens the authenticated blast radius); any service-role **read** path (zero precedent).

## 2. Portal home (settled)

**Extend `/superadmin`. Do not add a new top-level route.** Make `/superadmin` the Command Center
landing; relocate today's `demo_tenants` list to `/superadmin/tenants`. Rationale: the existing
`src/app/superadmin/layout.tsx` Server Component already re-checks `is_platform_admin` and
`notFound()`s non-admins, backed by `middleware.ts` silent-hide — every nested page inherits the
two-layer guard for free. It also uses the FIXED admin palette (`--cait-brown/--cait-cream/--cait-gold`
in `:root`, never overridden by `TenantStyles`), so cross-org chrome stays color-stable regardless
of the active tenant cookie. **The portal header must NOT render `TenantSwitcher`** (switching the
active tenant defeats a cross-org console); reuse `UserMenu` for sign-out.

---

## 3. Sections

| # | Section | Route | Priority | Answers |
|---|---------|-------|----------|---------|
| 1 | **Command Center / Pilot Health** | `/superadmin` | **P0 (v1)** | "How's the pilot going, what needs attention?" One RPC, alert band + KPI tiles. Health/triage signals folded in here. |
| 2 | **Signups & Demo Monitoring** | `/superadmin/signups` | **P0 (v1)** | Real vs demo signups, never-signed-in, roster, trend, invite funnel scaffold. Carries the gated replacement for the leaking view. |
| 3 | **Tenancy (Orgs·Brands·Locations)** read console | `/superadmin/orgs[/[orgId]]` | P1 | Org roster + drill, brand persona/addendum view, "what CAIT is told" preview. |
| 4 | **CAIT Behavior & Knowledge** read console | `/superadmin/behavior[/kb]` | P1 | Grounding/tier mix, KB indexing health, failed-but-quotable docs, brand behavior table. |
| 5 | **Users & Access** read console | `/superadmin/users` | P1 | Cross-org roster, roles, who holds platform-admin, last sign-in. |
| 6 | **Cross-org WRITE surfaces (CRUD)** | per resource | **P2 (deferred)** | Edit persona, set org status, promote demo→real, role changes, invites, admin-grant. |

---

## 4. Migrations (each = a Tier-1 manual apply step — Damara runs the SQL in Supabase, then reports success)

1. **`0XX_lockdown_auth_login_report.sql`** — SHIP FIRST. Revoke anon/authenticated on the three
   leaking objects; recreate `v_auth_login_report` `WITH (security_invoker=on)` (or DROP it);
   gate + `search_path` `get_auth_login_report`; re-point the cron at the gated query; back-fill all
   three currently-UNTRACKED objects into `supabase/migrations`. **Acceptance:** re-run
   `get_advisors(security)`, confirm `auth_users_exposed` + `security_definer_view` ERRORs clear.
2. **`0XX_platform_dashboard_overview.sql`** — `platform_dashboard_overview() RETURNS jsonb`, gated.
   All computable-today aggregates + an `alerts[]` array. Demo classifier = ONLY-demo-org membership.
   No per-org usage column. Telemetry alerts coded but dormant.
3. **`0XX_platform_signups_rpcs.sql`** — `platform_signups`, `platform_signup_summary`,
   `platform_signups_by_day`, `platform_invite_funnel` — gated replacements the lockdown cleared.
4. *(post-v1)* `0XX_platform_org_overview.sql` — `platform_org_overview()` + `platform_org_detail()`.
5. *(post-v1)* `0XX_platform_behavior_kb_rpcs.sql` — `platform_kb_health()` + `platform_brand_behavior()`.
6. *(post-v1)* `0XX_match_documents_status_guard.sql` — JOIN `documents.status='ready'` so non-ready
   docs are never retrieved/quoted. Behavior-preserving today; behavior-changing on live chat → re-test.
7. *(post-v1)* `0XX_platform_user_roster.sql` — `platform_user_roster()` reading `auth.users` + memberships.
8. *(deferred P2)* `0XX_platform_write_rpcs.sql` — split per surface when built.

---

## 5. PR sequence (one logical change per branch; migrations surfaced as text, applied before the consuming page)

**v1 — pre-pilot (PR-1 … PR-7):**

1. `security/lockdown-auth-login-report` — migration only. Close the PII leak. Re-run advisors.
2. `fix/chat-route-telemetry-writes` — app code, **no migration**. In `src/app/api/chat/route.ts`:
   timer → `latency_ms`; `knowledge_tier='tier1_kb'` when KB chunks else `'tier3_llm'`; persist
   `kb_citation_ids`; copy `locationId` into BOTH message inserts AND the conversation insert;
   best-effort `detected_language`. All best-effort inside existing try/catch (locked silent-skip RAG policy).
3. `feat/superadmin-shell-primitives` — no migration. Additive nav on `layout.tsx` (Overview | Tenants
   | Signups), relocate demo list to `/superadmin/tenants`, extract `StatTile`, `AdminTable`,
   `statusBadge` once in the fixed palette.
4. `feat/platform-dashboard-rpc` — migration #2.
5. `feat/command-center-page` — no migration. `superadmin/page.tsx` → Command Center: one
   `rpc('platform_dashboard_overview')`, Zod-parse, `StatTile`s + `AlertBand` + inline sparkline.
   Telemetry cards show explicit "awaiting telemetry".
6. `feat/signups-rpcs` — migration #3.
7. `feat/signups-page` — no migration. **End of v1.**

**post-v1 (P1, read consoles):** PR-8 org RPCs → PR-9 tenancy console → PR-10 behavior/KB RPCs →
PR-11 behavior console → PR-12 `match_documents` status guard → PR-13 user roster RPC → PR-14 users console.

**post-pilot (P2, writes):** PR-15 write surfaces (split per resource) → PR-16 platform-admin grant
(first-ever service-role client `src/lib/supabase/admin.ts`, owner-only, **requires explicit approval**).

---

## 6. v1 definition (smallest genuinely-useful pre-July-14 slice)

Read-only, answers "how's the pilot performing / who signed up / what's broken", closes the live leak.
Exactly **PR-1 … PR-7**. Everything cross-org reads through gated SECURITY DEFINER RPCs; no
service-role client. Lets Damara show Christina a credible health screen and chase onboarding stalls,
with zero CRUD risk.

---

## 7. Top risks (with mitigations)

1. **Live PII leak** → ship PR-1 before any consuming page; re-run advisors before PR-6/7; new RPCs
   inline the demo classification and never call the leaking view.
2. **Fabricated per-org usage** — membership proxy shows 17/16/16/16 convos (sum 65) vs 19 real,
   because the admin is in all 4 orgs → **omit the per-org usage column from v1**; restore only after
   `conversations.location_id` is backfilled by PR-2.
3. **Telemetry write-gap** (0/52 populated) → sequence PR-2 early; telemetry cards render explicit
   "awaiting telemetry", never fake-empty.
4. **Demo-vs-real misclassification** — "any demo membership" flags the admin as demo → classify as
   "member of ONLY demo org(s), no real org"; keep byte-identical with the daily email.
5. **Stale windowed cards** — newest pulse 2026-05-08 → default low-frequency windows to 30 days +
   a "last activity N days ago" freshness line.
6. **Tier-1 migration sequencing trap (PR #286 pattern)** → one migration per PR, surfaced as text;
   STOP and wait for Damara's apply-success before shipping the consuming page.

---

## 8. Verified KPIs (real numbers the SQL verifier returned, 2026-06-05)

- Signups (corrected classifier): real-with-real-membership **1**, demo-only **8**, no-org **4**,
  total **13**. Platform admins **1**. (Prior "real=4" wrongly counted the 4 no-org users as real.)
- Never-signed-in **1**. Messages **52** across **19** conversations, **4** authors.
- Active orgs **4**, locations **5**, brands **5**; `organizations.status` ∈ {trial, active}.
- Open action items **12**, overdue **4**.
- KB: **29** docs all `status='ready'`, **61** chunks, **0** failed → status-guard JOIN is
  behavior-preserving today.
- Staffing-risk proxy: staff **17**, at-risk **2**, new-in-30d **4**, avg tenure ~192d. (True turnover
  unmeasurable — no `end_date`/`separated_at`.)
- Pulse freshness: 7d **0**, 14d **0**, 30d **3**, total **6**, newest **2026-05-08**.
- Telemetry gap: `latency_ms`/`knowledge_tier`/`rating`/`detected_language`/`location_id`/
  `kb_citation_ids` all **0/52**; `conversations.location_id` **0/19**.
- PII leak confirmed: `v_auth_login_report` anon SELECT + `reloptions=null`; `get_auth_login_report`
  + `send_daily_auth_login_report` anon EXECUTE; advisors `auth_users_exposed` + `security_definer_view` ERROR.

---

## 9. Decisions for Damara (genuine business choices; recommendations in **bold**)

1. **v1 scope before July 14** → **Read-only v1 (PR-1…7), defer all CRUD.** (Add demo→real promote
   only if a specific operator must onboard pre-launch.)
2. **Lock down the leaking view — DROP vs gate** → **DROP `v_auth_login_report` + replace with gated
   `platform_signups()`**, re-point cron — *iff nothing external (Zapier/bookmark/dashboard) reads it.*
3. **Demo-vs-real monitoring** → **Split toggle, default to real-pilot counts** (matches the daily
   email). Decide treatment of the 4 no-org users (likely abandoned signups, not pilot users).
4. **Portal route home** → **Extend `/superadmin`.**
5. *(P2-only, not v1-blocking)* **`org_members` role vocabulary** — live data is `owner`/`viewer`,
   not the documented `owner/admin/manager/member`; resolve before any role editor. Reconcile the
   known `gm` bug.
6. *(acknowledge)* **Platform admins see cross-org PII-adjacent data** (employee names, pulse
   responses, transcripts). Accept for the pilot (single operator); revisit a viewer tier if a 2nd
   admin is added.

---

## 10. Unresolved / watch-items

- Confirm pg_cron is the SOLE invoker of `send_daily_auth_login_report` before revoking its EXECUTE
  (else the daily email silently stops — zero src references supports cron-only, but verify the schedule).
- Treatment of the 4 no-org auth users (counted "real" today by fall-through).
- `writeAuditEvent` resolves `org_id` from the user's FIRST membership → mis-scopes cross-org platform
  writes; must take an explicit target `orgId` (or audit inside the RPC) before ANY P2 write surface.
- `provision_real_tenant` always makes the CALLER owner, not the operator → demo→real promote must not
  imply the operator becomes owner.
- Invitation email delivery (link-copy fallback for pilot) + accept-flow (needs service-role) unbuilt.
- Real turnover needs a `team_members.separated_at`/`'separated'` status migration (out of v1).
- Answer-quality ratings have no write path (no chat thumbs control, no PATCH route) → ratings card
  stays "not yet collected" until a small separate feature ships.
