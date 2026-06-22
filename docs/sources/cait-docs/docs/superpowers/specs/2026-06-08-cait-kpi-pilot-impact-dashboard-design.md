# CAIT — Pilot Impact Dashboard (Manager Portal, Epic 1) — Design Spec

**Date:** 2026-06-08
**Author:** brainstorming session with Damara
**Program:** Manager Portal (4 epics; see `memory/cait-manager-portal-program`). This is **Epic 1**.
**Status:** design — awaiting Damara review before writing-plans.

---

## 1. Why this exists

The "real manager portal" was never specced (the old pilot-ops-portal plan pivoted into `/superadmin`, which is Damara's owner/fleet tool). Epic 1 builds the **Pilot Impact Dashboard** — and this is **not a new invention**: the Amp11 April roadmap lists it as a named **Phase 1 Infra deliverable**:

> *"Pilot Impact Dashboard — Internal-facing summary for Amp11 and operator partners: usage metrics, signal accuracy, retention lift indicators, Read-Out completion rate."*

It is built **first** (before the invite flow / role-aware shell) because it runs on **demo-tenant data that already exists**, so it is unblocked by login. It is the **funding lever** (investor/advisor evidence) and a **contractual pilot deliverable** (the "Pilot Impact Summary," delivered to each partner within 30 days of pilot close).

### Audience (decided)
- **Internal team + partners:** Christina, Scott, Mason, Gina — see the rollup.
- **Investors/advisors:** **export/snapshot only, no login, aggregate/no-PII** (pilot agreement allows only *"anonymized, aggregate usage data"*; PRD commits to *"SOC 2 Type II roadmap; PII handling per CCPA"*).
- **Shift managers:** **not** a dashboard audience — PRD interaction model is *"voice-first, conversational, no dashboard required."* Their KPIs surface conversationally (deferred, not in Epic 1). A GM/district view is **deferred to Phase 2** (secondary-user "portfolio intelligence").

---

## 2. Scope

### In scope
1. **Data model** for retention truth: per-team-member **exit capture** + per-location **pre-pilot baseline**.
2. **Gated cross-tenant RPCs** (SECURITY DEFINER) computing the metric set, segmented demo vs. live.
3. **`platform_viewer`** read-only access tier (Christina/Scott/Gina) alongside existing `platform_admin`.
4. **`lib/kpi/`** TS layer: pure metric shaping (unit-testable) + typed RPC client.
5. **`/superadmin` → `KPIs` tab**: the rollup UI (metric cards, period filter, demo/live segment toggle).
6. **Export** = the Pilot Impact Summary: aggregate, no-PII, reusing the existing chat-audit CSV/JSON export pattern + a print-friendly HTML view.

### Out of scope (explicitly)
- Manager-facing dashboard page (conflicts with "no dashboard required" — KPIs to managers are conversational, later).
- GM/District portfolio view (Phase 2 secondary-user feature).
- Predictive / ML retention risk scoring (Phase 2).
- Tier 2 scheduling/HRIS integration (Phase D) — see the **shift-instability** note in §4.
- A true PDF-generation library (no new npm dep without approval — see §9 open decision).

---

## 3. Architecture

Cross-tenant aggregation **cannot** use normal RLS (RLS scopes every read to one org). We reuse the **locked, twice-shipped pattern** from Operator Console E1/E2 (migrations 023/024/027): **`SECURITY DEFINER` platform RPCs gated by a platform-role check**. This does **not** widen RLS.

```
src/lib/kpi/
  metrics.ts     pure functions + types: shape RPC rows → KpiOverview, compute
                 derived ratios, label per PRD, no DB access  → unit-testable
  client.ts      calls the gated RPCs via the server Supabase client, returns typed objects

DB (migrations, Tier-1 — Damara applies):
  is_platform_viewer()            helper: reads app_metadata.platform_viewer from verified JWT
  platform_kpi_overview(...)      SECURITY DEFINER, gated is_platform_admin() OR is_platform_viewer()
                                  cross-org aggregate, params: segment, period_start, period_end
                                  returns AGGREGATE JSON only (no org names) → safe for export
  platform_kpi_by_org(...)        SECURITY DEFINER, gated is_platform_admin() ONLY (has org labels;
                                  admin drill-down, never in the anonymized export)

Surface:
  src/app/superadmin/kpis/page.tsx    server component, superadmin layout gate + viewer tier
  export action                       reuses chat-audit CSV/JSON pattern; aggregate-only
```

- **Demo→live is a filter param**, not a separate build: `segment IN ('demo','live','all')` keyed on `organizations.is_test`. Same dashboard today (demo) and during the pilot (live), clearly labeled.
- **Performance:** pilot scale is tiny (1–3 live + demo). Live queries are fine. No materialized views now; caching noted as a future lever, not built.
- **Security boundary:** the **anonymized export** uses `platform_kpi_overview` (aggregate, no org names, no PII) so it satisfies the pilot agreement's "anonymized, aggregate" clause. Per-org drill-down (`platform_kpi_by_org`) is admin-only and never exported.

---

## 4. Metric catalog (labels match the PRD verbatim)

Each metric: PRD target · source columns · **availability** in Epic 1.

| # | Metric (PRD label) | Target | Source | Availability |
|---|---|---|---|---|
| 1 | Daily active manager usage | >80% | `conversations.user_id` ⋈ `org_members.role` (manager+); active = ≥1 interaction on a shift-day | **Live now** |
| 2 | Weekly interaction volume | 10+/mgr/wk | `messages` (role='user') per manager per ISO week | **Live now** |
| 3 | Signal accuracy (manager-rated) | 85%+ | `messages.rating` (positive ÷ rated) | **Live now** (depends on rating volume) |
| 4 | Read-Out completion rate | >75% | `read_outs` ÷ expected shift-days (locations × days × shift_types) | **Live now** (denominator assumption documented in code) |
| 5 | New hire flag response rate | >50% | `action_items` (type='check_in') completed ÷ total | **Live now** |
| 6 | Early retention lift (90-day) | Positive vs. baseline | `team_members.start_date` + `departed_at` (new) vs. `pilot_baselines` (new) | **Needs §5 data model + elapsed pilot time** |
| 7 | Shift instability reduction | Reduction vs. baseline | last-minute staffing/callout data | **BLOCKED — Tier 2 scheduling (Phase D).** Shown as "pending integration" placeholder, like Phase C's read-in staffing line. Do **not** fake it. |

**Supporting metrics (live now), engineering-value + investor color:**
- **KB grounding rate** — % assistant messages citing operator SOPs: `messages.kb_citation_ids` non-empty / `knowledge_tier`. (Proves Tier-1 RAG is doing the work — strong investor story.)
- **Bilingual usage** — EN/ES split: `messages.detected_language`, `conversations.language`.
- **Avg response latency** — `messages.latency_ms` (PRD NFR: <5s Tier 1/2).
- **Pulse sentiment trend & flagged %** — `pulse_checks.sentiment`, `flags`, `check_date`.

> **Honesty rule:** every metric card declares its state — `live`, `accruing` (needs more data/time), or `pending integration`. No metric is faked to look populated. This is what makes the dashboard investor-grade rather than a demo veneer.

---

## 5. Data model changes (migrations — Tier 1, Damara applies)

All migrations follow the repo conventions: RLS enabled, policies use `active_org_id()`/`has_role()`, admin/management policies scoped to `authenticated` (not PUBLIC — see the Epic 0 42501 lesson). `database.types.ts` regenerated after each (or `db.ts` typechecks fail — see `cait-settings-persistence`).

### 5a. Exit capture (for retention survival / turnover)
```sql
ALTER TABLE public.team_members
  ADD COLUMN departed_at date,
  ADD COLUMN is_voluntary boolean;   -- null = unknown; true = voluntary (the turnover that matters)
COMMENT ON COLUMN public.team_members.departed_at IS
  'Date the team member left. NULL = still active. Source of truth for retention/survival; status stays a display label.';
```
- Survival = of members with `start_date <= today - N days`, % with `departed_at IS NULL OR departed_at > start_date + N` (N = 30/60/90).
- Voluntary turnover = `is_voluntary = true` departures ÷ active headcount over period.
- A small **"mark as departed"** affordance is added to team CRUD (date + voluntary toggle) — a tiny edit to the existing edit page, not a new surface.

### 5b. Pre-pilot baseline (the denominator for "lift vs.")
```sql
CREATE TABLE public.pilot_baselines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  baseline_turnover_rate numeric,        -- pre-pilot voluntary turnover %, captured at onboarding
  baseline_new_hire_volume integer,      -- pre-pilot new hires / period
  baseline_period_start date,
  baseline_period_end date,
  pilot_start_date date,
  captured_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (location_id)
);
ALTER TABLE public.pilot_baselines ENABLE ROW LEVEL SECURITY;
-- read: org isolation; write: admin/owner (authenticated-scoped). Platform RPCs read via DEFINER.
```
Captured during Phase 1 onboarding (June 2026) — matches the pilot doc's *"Baseline data captured: pre-pilot turnover rate, new hire volume."*

### 5c. `platform_viewer` access tier
```sql
CREATE OR REPLACE FUNCTION public.is_platform_viewer() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT coalesce((auth.jwt() -> 'app_metadata' ->> 'platform_viewer')::boolean, false);
$$;
-- EXECUTE grants mirror is_platform_admin (authenticated, service_role). Not PUBLIC. (Epic 0 lesson.)
```
Set on Christina/Scott/Gina via `app_metadata.platform_viewer = true` (provisioning task; documented, done from /superadmin or Supabase by Damara). Mason = `platform_admin` (support, needs Epic-2 provisioning power).

### 5d. The KPI RPCs
- `platform_kpi_overview(segment text, period_start date, period_end date) RETURNS jsonb` — SECURITY DEFINER; first line: `IF NOT (is_platform_admin() OR is_platform_viewer()) THEN RAISE EXCEPTION ... END IF;`. Returns aggregate-only JSON (counts/ratios, no org names). Segments on `organizations.is_test`.
- `platform_kpi_by_org(...)` — SECURITY DEFINER; `is_platform_admin()` only; includes org/location labels for admin drill-down. Never exported.

---

## 6. Surfaces / UX

- **`/superadmin/kpis`** — new tab in the existing superadmin nav (Fleet / Health / Tenants / Signups / Conversations / **KPIs**). Server component; reuses `superadmin/layout.tsx` gate, extended to allow `platform_viewer`.
- **Metric cards** grouped: *Adoption & Engagement* · *Shift Loop* · *Retention*. Each card shows value, PRD target, and state badge (`live` / `accruing` / `pending integration`).
- **Controls:** period picker (default last 30 days) + segment toggle (Demo / Live / All).
- **Export** ("Pilot Impact Summary"): aggregate CSV/JSON (reuse chat-audit export route pattern) + a print-friendly HTML view for "Save as PDF." Aggregate-only, no PII.

---

## 7. Error handling
- API/RPC calls follow the repo route pattern: `try/catch`, `getUser()` auth (never `getSession()`), user-friendly errors (no raw Supabase strings).
- RPC permission failure for a non-viewer → 403, not a 500.
- A metric that can't compute (no data) renders its **state badge** (`accruing`), never a fake number or a crash.
- No silent env fallbacks; gated RPC is the auth boundary, not app code.

## 8. Testing
- **`lib/kpi/metrics.ts`** — pure unit tests (vitest): each metric's math, edge cases (zero denominator, no rated messages, no departures), survival/lift computation against fixture rows.
- **RPC gate tests** — `anon` and `authenticated`-non-viewer cannot call `platform_kpi_overview`; `platform_viewer` can call overview but **not** `platform_kpi_by_org`; `platform_admin` can call both.
- **Segment tests** — demo vs. live partition correctly on `is_test`.
- **Export** — aggregate output contains no org names / PII.

---

## 9. Open decisions (resolve in plan or with Damara)
1. **PDF export library** — default recommendation: **no new dep**; ship CSV/JSON + print-friendly HTML now. Revisit a PDF lib only if Christina needs pixel-perfect branded PDFs (then approve a pinned package per CLAUDE.md).
2. **"Active" / "interaction" exact definitions** — proposed in §4; confirm thresholds match how Amp11 will report (e.g., is a Read-In view an "interaction"? proposed: yes).
3. **Read-Out completion denominator** — proposed "locations × days × shift_types"; confirm against how partners count "shifts."

## 10. Agent-driven implementation shape (for writing-plans)
Small-chunks, each its own branch/PR; migrations surfaced to Damara before dependent code (per `feedback_apply_migration_before_qa`):
1. **PR A** — migrations 5a/5b/5c (exit capture, baseline table, `is_platform_viewer`) + `database.types.ts` regen. Damara applies SQL first.
2. **PR B** — `platform_kpi_overview` + `platform_kpi_by_org` RPCs (migration) + `lib/kpi/` (metrics.ts + client.ts) + unit tests. (No UI yet → typecheck/test gate before UI.)
3. **PR C** — `/superadmin/kpis` tab UI + layout gate extension for `platform_viewer`.
4. **PR D** — export (Pilot Impact Summary) + "mark as departed" affordance in team CRUD.

Each PR: `npm run lint` + `npx tsc --noEmit` clean, try/catch on routes, no `any`, bundled handoff in the same commit.
