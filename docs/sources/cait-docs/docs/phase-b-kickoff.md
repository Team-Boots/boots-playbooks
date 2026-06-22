# Phase B Kickoff — 2026-05-11

**Branch:** `feature/phase-b-rag-retrieval`
**Predecessor:** Phase A complete and merged in PR #5 (commit `796ee01`).
**Demo status:** Client demo at 5pm 2026-05-11 ran on the merged-main build. Vercel preview verified — sign-in, tenant switching, McDonald's + Taco Deli flows all working against the real `jssvwzirnizdzgpkuqjt` Supabase project.

---

## What landed in Phase A (now on main)

### Database (Supabase project `jssvwzirnizdzgpkuqjt`)

9 migrations, all applied to remote + mirrored to `supabase/migrations/`:

| # | Migration | What it does |
|---|---|---|
| 001 | `reset_demo_schema` | Dropped pre-Phase-A demo tables + the `handle_new_user` auth trigger. Enabled `pg_cron`. |
| 002 | `core_tenancy` | `organizations`, `brands`, `org_members`, `locations`, `pending_invitations`. |
| 003 | `operational_tables` | `team_members`, `action_items`, `pulse_checks`. |
| 004 | `shift_loop_tables` | `read_outs`, `read_ins`, `audit_events`. |
| 005 | `rls_helpers_and_policies` | `active_org_id()`, `has_role()`, `is_admin()`, `is_manager_or_above()`, plus 36 RLS policies. |
| 006 | `pgvector_rebuild` | `documents`, `document_chunks` with ivfflat index. |
| 007 | `match_documents` | `SECURITY INVOKER` RPC for location-scoped vector similarity (used in Phase B). |
| 008 | `security_perf_hardening` | `search_path` on trigger funcs, missing FK index, consolidated `org_members` policies. |
| 009 | `tenant_resolver_columns` | `locations.slug`, `documents.category`, `team_members.avatar_url`. |

Seed (`supabase/seed.sql`) creates: Boots Demo Holdings org, McDonald's + Taco Deli brands, two locations, 12 team members, 10 action items, 6 pulse checks. Damara joined as `owner`.

### Code

- `src/lib/database.types.ts` — generated from live schema.
- `src/lib/tenant/db.ts` — `getTenantConfigFromDB(slug)` returns full `TenantConfig` from Supabase with location/brand/team/action/pulse joins.
- `src/lib/tenant/resolve.ts` — `getActiveTenantServer()` tries DB first, falls back to file fixtures when RLS denies or DB is unreachable.
- `src/components/AppHeaderActions.tsx` — shared `TenantSwitcher` + `UserMenu` cluster mounted on every page header (was dashboard-only before).

---

## Open Phase A leftovers (not blocking Phase B)

1. **Supabase dashboard — leaked password protection.** Deferred (Damara doesn't have time/budget to enable today). Re-visit before any paid pilot.
2. **Supabase dashboard — DB connection allocation switch from absolute (10) to percentage.** Same: deferred.
3. **Middleware mystery.** `middleware.ts` lets users through if they have a stale `sb-*-auth-token` cookie from a *different* Supabase project. Fresh prospects redirect to `/login` cleanly, so demo-safe — but worth tightening before production launch. Likely fix: validate the JWT issuer against the configured `NEXT_PUBLIC_SUPABASE_URL` before treating the user as authenticated.
4. **Fixture cleanup.** `src/lib/tenant/fixtures/` is still imported by `registry.ts` as the fallback path. Once the DB path is fully exercised in production, delete fixtures + clean up `resolve.ts` and `registry.ts`.
5. **SECURITY DEFINER helpers in `public` schema.** Supabase advisors flag `active_org_id`, `has_role`, `is_admin`, `is_manager_or_above` for being in the public schema. SOC-2-cleaner option: move them to a private schema. Defer if pilot timeline is tight.
6. **`getActiveTenantFromRequest`** in `resolve.ts` (used by `/api/chat`) still uses fixtures. Phase B will swap to DB-backed.

---

## Phase B scope — wire pgvector RAG into `/api/chat`

Spec § 4-B1. Three deliverables:

### 1. `retrieveContext(query, locationId, topK=5)` in `src/app/api/chat/route.ts`

- Embed user query with OpenAI `text-embedding-3-small` (1536-dim — matches `document_chunks.embedding`).
- Call `match_documents(query_embedding, 0.75, 5, locationId)` RPC (already shipped in migration 007).
- Inject retrieved chunks into the system prompt with `[KB]` attribution so responses cite their source.
- Source attribution rule: any quoted fact must come from a chunk; otherwise the model speaks generally.

### 2. DB-backed `getActiveTenantFromRequest`

Phase A intentionally left this on fixtures so the chat route stayed untouched. Phase B touches the chat route anyway — swap it to use the DB resolver (same pattern as `getActiveTenantServer`).

### 3. Eval set + script

- `supabase/eval/mcdonalds-qa.json` — 30–50 Q&A pairs grounded in the seeded McDonald's KB (once we add real docs).
- `scripts/eval-kb.ts` — runs the eval set, measures answer/source accuracy. Gate: 85% pass before Phase C work begins.

### Out of scope for Phase B
- Multi-document upload UI (already partially exists; not blocking eval).
- Per-org admin tools for managing KB.
- Bilingual EN/ES retrieval (Phase D).

---

## Decisions locked from prior sessions (do not relitigate)

- **Multi-brand schema** (orgs → brands → locations).
- **SOC 2 in scope for pilot** (`audit_events` shipped in Phase A).
- **Invite-only onboarding** — no `handle_new_user` auth trigger; invites flow uses service_role for the join step.
- **`active_org_id()` reads JWT `app_metadata.active_org_id`** with verification + fallback to first membership.
- **`match_documents` is SECURITY INVOKER**, not DEFINER — RLS on `document_chunks` provides auth.
- **`team_members.tenure_days`** dropped (CURRENT_DATE not IMMUTABLE → STORED generated column rejected). Computed in app code as `CURRENT_DATE - start_date`.
- **Sentry deferred to Phase E.**
- **Shift vibes hardcoded in `db.ts`** for now (demo placeholder). Phase D will compute from `pulse_checks`.
- **Cookie carries `locations.slug`**, not a UUID.

---

## Where the next session should start

1. Read this file.
2. Read `docs/multi-tenant-architecture.md` — the canonical architecture spec.
3. Read `docs/CAIT_Technical_Build_Spec_PhaseAF.docx` — the full Phase A–F spec.
4. Read `src/app/api/chat/route.ts` and `src/lib/tenant/db.ts` — the two files Phase B will primarily touch.
5. Confirm with Damara whether to bundle the eval set into the same PR as the retrieval wiring, or split.

---

*Handoff written 2026-05-11. Branch tip is on this session's wrap-up — only doc updates so far.*
