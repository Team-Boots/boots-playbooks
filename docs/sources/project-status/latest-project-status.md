# CAIT — Conversational AI for Restaurant Operators

CAIT is a multi-tenant AI platform built for frontline restaurant management. It gives operators — GMs, shift leads, area coaches — instant access to their knowledge base, team pulse, action items, and shift intelligence through a conversational interface.

## The product serves a multi-brand, multi-location enterprise model. One platform. Multiple brand flags.
- Location-scoped data with full role-based access control from day one. This is not a demo app with a coat of paint — it's enterprise-grade SaaS infrastructure built to pilot specifications.

### BOOTS SAYS: 

Think of CAIT like a GM who never sleeps, never forgets the SOP, and can instantly pull last Tuesday's pulse check for every location — and talk to you about it. That's what we're putting in an operator's pocket.

### The Problem It Solves
✗ Restaurant operators drown in information spread across binders, Slack, and tribal
knowledge
✗ GMs answer the same questions repeatedly instead of leading their teams
✗ Knowledge walks out the door every time a manager turns over
✗ Multi-location brands have no consistent intelligence layer across sites

### What CAIT Delivers
+ A location-scoped AI chat interface trained on your actual SOPs and knowledge base
+ Real-time team pulse, action item tracking, and shift readiness in one screen
+ Role-aware access: owners see everything, managers see their location, team members see
their lane
+ Multi-brand architecture ready for enterprise rollout from day one
+ RAG retrieval live: chat cites real KB chunks with [KB] attribution — no hallucinated sourcing


## THE ARCHITECTURE
Enterprise Multi-Tenant from the Ground Up:  The CAIT data model is a three-tier hierarchy: Organizations → Brands → Locations. A single org (e.g., a franchise group) can operate multiple brand flags. Each brand has multiple locations. Every piece of data — team members, documents, action items, pulse checks — is scoped to a location and protected by Row Level Security.

## The Tenancy Stack
- The top-level entity (franchise group, operator)
- The brand flag (e.g., McDonald's, Taco Deli)
- Individual restaurants / sites

User → org membership with role
(owner/admin/manager/member)
- pending_invitations Invite-only onboarding — operators don't self-sign-up

Layer Tier 1 Tier 2 Tier 3 Members Invites SECURITY NOTE:
- Row Level Security is enforced at the database layer via active_org_id() and has_role() helper functions. The application cannot accidentally serve cross-tenant data — the database blocks it regardless of application code. This is the correct way to build multi-tenant SaaS.

## Auth & Access Model
• Invite-only onboarding: no public self-signup. Damara provisions pilot accounts directly.
• JWT carries active_org_id in app_metadata — evaluated on every RLS check, not per query.
• Role hierarchy: owner > admin > manager > member — has_role() enforces it across all 36
policies.
• Cookie carries locations.slug (e.g., mcdonalds-austin) — tenant context is always explicit.
------------------------------------------------

# WHAT HAS ALREADY SHIPPED:  PHASE A & B: SHIPPED
Merged to Main — PR #5 — Verified on Vercel Preview

- Phase A is complete. Nine database migrations applied, seed data loaded, DB-backed tenant resolver live, and a client demo ran successfully on the production build on May 11, 2026. 

## Migration What It Established
001 reset_demo_schema Wiped pre-Phase-A demo tables + auth trigger. Enabled pg_cron.
002 core_tenancy organizations, brands, org_members, locations, pending_invitations
003 operational_tables team_members, action_items, pulse_checks
004 shift_loop_tables read_outs, read_ins, audit_events
005 rls_helpers_and_policies 4 helper functions + 36 RLS policies across all tables
006 pgvector_rebuild documents + document_chunks with ivfflat cosine index
007 match_documents Location-scoped vector RPC (SECURITY INVOKER + RLS)
008 security_perf_hardening search_path hardening, missing FK indexes, consolidated policies
009 tenant_resolver_columns locations.slug, documents.category, team_members.avatar_url

## SOC 2 NOTE:
audit_events shipped in Phase A — not Phase E. Every destructive operation writes an audit record. This is deliberate: retro-fitting audit trails after a pilot is a losing battle. Boots builds it in from the start.

## PHASE B: SHIPPED
Merged to Main — PR #7 — RAG Retrieval Live

- Phase B is complete. pgvector RAG retrieval is wired into the chat interface. Twenty-five Taco Deli operator docs ingested via the new multi-file upload UI, 54 chunks in document_chunks, retrieval citing [KB] content in live chat answers. Production smoke test passed on Vercel preview before merge.

## DEMO STATUS:
Phase B production smoke test passed — 25 Taco Deli operator docs ingested via the new multi-file UI on Vercel preview, 54 chunks total in document_chunks, retrieval cites [KB] content in chat answers. Branch merged — PR #7.

### Retrieval Pipeline
• retrieveContext(query, locationId) in /api/chat/route.ts — embeds user query with OpenAI
text-embedding-3-small (1536-dim)
• Calls match_documents() RPC at threshold 0.75 / top 5 — already shipped in migration 007
• System prompt ## Knowledge Base section with [KB]-prefixed excerpts — model quotes only
from retrieval, never invents sourced facts
• Silent-skip policy on all failure paths: no OPENAI_API_KEY, RPC error, empty embedding,
no locationId — logs console.warn, chat continues
• Chat route swapped from deleted fixture-only resolver to getActiveTenantServer() (DB-first
with fixture fallback)
KB Management UI (Uncovered & Fixed in Phase B)
• All three doc endpoints (GET, DELETE, POST /api/documents) were querying
locations.owner_id — a column that does not exist. All three now resolve location via
getActiveLocationId()
• /admin/settings KB section was a setTimeout mock with local React state — now fully live:
real fetch on mount, real POST to upload, real DELETE with optimistic UI + rollback on error
• Multi-file selection with drag-and-drop upload area. Per-file queue with pending → uploading
→ success/error states. Continue-on-partial-failure
• knowledgeDocs removed from TenantConfig, both file fixtures, and db.ts — admin page
reads from API
Supabase SSR Hardening
• server.ts wraps cookieStore.set() in try/catch — Server Components can't write cookies in
Next.js 16; middleware handles refresh on next request
• getTenantConfigFromDB and getActiveLocationId short-circuit when auth.getUser() returns no user — prevents 42501 on active_org_id() from anon role

### PHASE B: CODE

Phase B touched six production files and four supporting files. All code is strict-mode TypeScript, no
any, no @ts-ignore, no empty catches. Every API route has try/catch with proper error responses.

### File + - What Changed
src/app/admin/settings/page.tsx +389 -76 KB section rewrite — live API, drag-drop upload, per-file queue
src/app/api/chat/route.ts +87 -10 RAG retrieval wired + resolver swap
src/app/api/documents/route.ts +14 -16 Cookie-slug resolver replaces owner_id query
src/app/api/documents/upload/route.ts +9 -11 Cookie-slug resolver
src/lib/supabase/server.ts +13 -3 Cookie write try/catch for SSR
src/lib/tenant/db.ts +6 -2 Auth guard + locationId
src/lib/tenant/fixtures/*.ts +0 -10 knowledgeDocs removed from both fixtures
src/lib/tenant/resolve.ts +27 -10 getActiveLocationId added, fixture-only resolver dropped
src/lib/tenant/types.ts +3 -9 locationId added, KnowledgeDoc type removed

### BOOTS SAYS:
When you wire a retrieval pipeline, you find what the API layer assumed was real. Phase B fixed three endpoints that were quietly lying about how they found the active location. Every bug like that is a data leak waiting to happen in a multi-tenant app. We found them on day one.

### Phase B Deferred Items (Not Blocking Phase C)
• Eval set + script — supabase/eval/<brand>-qa.json (30–50 Q&A pairs) + scripts/eval-kb.ts. Gate: 85% pass before Phase D starts. Taco Deli is the better target since it has real seeded docs now.
• Save Settings button still mocked — restaurant info, notification toggles, and pulse settings don't persist. Maps to organizations + locations + notification_preferences table (Phase C or
standalone).
• Middleware JWT-issuer tightening — stale sb-* cookies from other Supabase projects still 
• Mitigated by auth-guard short-circuits; real fix: validate JWT issuer against NEXT_PUBLIC_SUPABASE_URL.
• 23 Dependabot vulnerabilities on main (11 high, 11 moderate, 1 low) — unrelated to Phase B but needs a dedicated PR pass before pilot.
• Supabase dashboard: leaked password protection + DB connection allocation (absolute → percentage) — deferred, revisit before paid pilot.
• src/lib/tenant/fixtures/ still in fallback path — delete once DB path fully exercised in
production.

# PHASE C: SHIPPED — SHIFT LOOP NOW PERSISTS
Branch `feature/phase-c-shift-loop` · committed 2026-05-20 · migration applied, `zod` declared, pending Vercel preview QA before merge.

The Shift Loop is the product. Read-Out and Read-In are not features — they are the reason operators open the app every single day. Phase C shipped them persisted, validated, and role-gated.

## Deliverable 1: Read-Out Persistence ✓ done
• `POST /api/read-outs` — Zod-validated payload, inserts into `read_outs`, writes `read_out.submitted` to `audit_events`
• `/shift-hub` modal rewired: `handleHandoffSubmit` is async, hits the real endpoint, optimistic submit state, inline red error banner on failure
• RLS `read_outs_insert_manager` enforces manager+ role and `submitted_by = auth.uid()` — route does not duplicate the check
• Server-derives `shift_date` and `shift_type` from the location's IANA timezone (no UI changes; modal stays 4-question)
• Q-to-column mapping locked in `src/app/api/read-outs/route.ts` with inline doc explaining the rationale

## Deliverable 2: Read-In Generator ✓ done
• `GET /api/read-ins/today` — generate-on-first-fetch caching keyed by `(location_id, shift_date, shift_type, generated_for)`
• `src/lib/read-in/generate.ts` assembles: prior `read_outs`, Day 2/30/90 milestone team members, open `action_items` joined with `team_members(name)`, last-7-days `pulse_checks` summary
• Persists payload into `read_ins`, writes `read_in.generated` to `audit_events`, silent-degrades to in-memory payload with `console.error` on insert failure (so Vercel logs surface it)
• `src/components/ReadInBriefing.tsx` — client card with loading/error/ready states, mounted on the dashboard above Action Items
• Staffing summary literal: `"Scheduling integration pending (Phase D)"` — placeholder leaves JSONB room for Phase D RAG snippets without a migration

## Deliverable 3: New-Hire Milestone Job (pg_cron) ✓ applied
• `generate_new_hire_action_items()` SECURITY DEFINER function flags Day 2 / Day 30 / Day 90 of tenure based on `CURRENT_DATE - start_date`
• Auto-creates `action_items` (type `check_in`, Day 2/30 = high priority, Day 90 = medium), location-scoped, dedup-protected by title LIKE
• `status='new'` filter dropped intentionally — milestones are tenure-based, not status-based (Day 30 fires for manager-promoted-to-`active` hires too)
• Scheduled daily at 06:00 UTC via `cron.schedule('new-hire-signals', ...)`. Per-location TZ adjustment deferred to Phase D
• Migration `012_new_hire_signals.sql` applied via Supabase SQL editor against dev DB; `cron.job` row confirmed

## Phase C Supporting Infrastructure (built fresh)
• `src/lib/validation/read-out.ts` — first Zod schema in the codebase. `zod@3.25.76` declared in `package.json` (was transitive only)
• `src/lib/audit/write.ts` — `writeAuditEvent` helper. Audit failures log `console.warn` and never block the underlying op (a missed audit row is a compliance gap; a blocked user write is a user-facing incident — caller chooses, and Phase C chose never-block)
• `docs/handoffs/phase-c-shift-loop.md` — bundled handoff with verification SQL for all three paths

## Phase C Risks Carried Forward (called out in handoff, not deferred silently)
- Cron at 06:00 UTC = 01:00 Central. Acceptable for both pilot locations; revisit in Phase D with per-location TZ
- `shift_type` auto-detection is a heuristic (hour-of-day in location TZ). Manual selector deferred — revisit if pilot operators flip labels
- Read-In stickiness: one briefing per `(location, date, shift_type, manager)`. Refresh-to-regenerate is intentional; `?regenerate=true` is the future escape hatch
- No shared toast library yet — inline error sufficient for v1
- Eval set (Phase B leftover) still deferred — hard gate before **Phase D**, not Phase C

## Phase C Out of Scope
✗ Tier 2 integrations — 7shifts, HotSchedules, Paylocity, ADP, Paychex (Phase D)
✗ Bilingual EN/ES retrieval (Phase E / spec §4-E)
✗ Voice provider lock-in — kitchen-noise testing required first
✗ Eval set wiring — schedule as standalone PR before Phase D starts (hard gate on 85%)


# THE ROADMAP
Phase A Through F — Boots Dev Shop Delivery Plan
Phase Focus Status
Phase A Multi-tenant schema, RLS, DB-backed resolver, demo seed ✓ COMPLETE — Merged PR#5
Phase B pgvector RAG retrieval, chat wiring, KB management UI ✓ COMPLETE — Merged PR#7
Phase C Read-Out/Read-In persistence, pg_cron new-hire signals ✓ CODE SHIPPED — branch `feature/phase-c-shift-loop`, pending preview QA + merge
Phase D Bilingual EN/ES retrieval, pulse_checks → shift vibe compute ■ ON DECK

## QUEUED
Phase E Sentry error monitoring, production observability ■ QUEUED
Phase F Hardening, SOC 2 audit prep, enterprise launch readiness ■ QUEUED

## LOCKED DECISIONS
These Are Not Up for Debate

- These architectural decisions were made deliberately, debated, and locked. Relitigating them mid-build is how you end up with a Frankenstein schema three phases in. They stand.

-1 Multi-Brand Schema In Scope
Organizations → Brands → Locations is the data model. Built for enterprise franchise
groups from day one. This is not over-engineering — it's the correct shape for the target
market.

-2 SOC 2 In Scope for Pilot
audit_events shipped in Phase A. Compliance is not a Phase F bolt-on. Every destructive
operation is logged. This is a selling point in enterprise sales.

-3 Invite-Only Onboarding
No handle_new_user auth trigger. No public self-signup. Damara provisions pilot accounts.
Invites flow uses service_role for the join step. Self-signup is post-pilot.

-4 active_org_id() Reads JWT
The JWT app_metadata.active_org_id claim is evaluated with verification + fallback to first
membership. Evaluated once per query via (SELECT ...) form — not per row. Performance
and correctness both require this.

-5 match_documents Is SECURITY INVOKER
Not DEFINER per spec. RLS on document_chunks provides the auth layer. DEFINER
would bypass RLS — that is not acceptable for a multi-tenant product.

-6 Slug-Based Tenant Context
Cookie carries locations.slug (e.g., mcdonalds-austin), not a UUID. Human-readable, debuggable, and resistant to UUID enumeration attacks.

-7 RAG Fails Silently
Never surface OpenAI or RPC errors to chat users. Degrade to tenant-only prompt. [KB] prefix is the only attribution convention. Locked in Phase B.

-8 Sentry Deferred to Phase E
Phase A–D observability is console logging + structured error objects. Sentry wires in
Phase E when there is production traffic to observe. Premature monitoring is noise.

-9 Tenure Days Computed in App
team_members.tenure_days was dropped — CURRENT_DATE is not IMMUTABLE, so
Postgres rejected it as STORED. Computed as CURRENT_DATE - start_date in application
code.

-10 Cookie Writes Swallowed in Server Components server.ts wraps cookieStore.set() in try/catch. Middleware handles token refresh on next request. Do not undo this — it prevents crashes in Next.js 16 Server Components.


## PHASE C CHECKLIST
Before the First Line of Phase C Code Ships AND before beginning Phase C implementation. Phase B is the retrieval layer. Phase C only starts when retrieval is verified and the loop targets are clear.

### PHASE B VERIFICATION
-retrieveContext() returning chunks with [KB] attribution in live chat — verified in browser
-25+ Taco Deli docs ingested, 54+ chunks in document_chunks — confirmed in Supabase
-No 42501 anon-role errors in Vercel logs for unauthenticated sessions
-KB management UI at /admin/settings: upload, list, and delete all functional against real API
-PR #7 merged to main — feature/phase-b-rag-retrieval branch deleted
-Vercel preview build passing on main

### PHASE C PREREQUISITES
-src/app/shift-hub/page.tsx reviewed — understand current UI state vs. target
-migrations/004_shift_loop_tables.sql reviewed — understand read_outs + read_ins schema
-RLS policies for read_outs and read_ins confirmed in Supabase (from migration 005)
-Confirm with Damara: bundle pg_cron job in same PR or split to separate migration PR?
-Confirm with Damara: does Read-In generator hit RAG retrieval for policy framing, or Phase D?
-Feature branch created: feature/phase-c-readout-persistence (or shift-loop if full scope)

### READ-OUT IMPLEMENTATION GATES
-Zod schema defined for POST /api/read-outs payload before any route code written
-POST /api/read-outs inserts into read_outs with correct location_id under RLS
-audit_events row written on every read_out insert
-/shift-hub Submit Read-Out wired to real endpoint — optimistic UI + error toast
-No empty catch blocks anywhere in the new route

## READ-IN GENERATOR GATES
-GET /api/read-ins/today assembles briefing from read_outs, team_members, action_items, pulse_checks
-Result persisted to read_ins with generated_for = auth.uid()
-Dashboard / shift-hub morning briefing card renders live data — not a mock tenure_days computed as CURRENT_DATE - start_date (not a DB column — see locked decisions)
-PG_CRON JOB GATES
-Migration SQL drafted and shown to Damara for review before apply_migration is called
-Job identifies Day 2 / Day 30 / Day 90 milestone team members by tenure action_items auto-created with correct type, priority, and location_id scoping
-Job tested in Supabase SQL editor with manual trigger before scheduling pg_cron job visible in cron.job table post-apply

## DEPLOYMENT CHECKLIST
-No new npm packages added without Damara explicit approval
-TypeScript strict mode — no any, no ts-ignore anywhere in Phase C code
-All new API routes have try/catch with proper error responses
-No secrets or API keys in any committed file
-Linter and type check pass before PR opens
-PR reviewed against this checklist before merge
-Eval set PR (30+ Q&A pairs + eval-kb.ts) shipped before Phase D begins — hard gate
