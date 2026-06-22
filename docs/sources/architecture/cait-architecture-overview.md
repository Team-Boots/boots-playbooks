# CAIT Multi-Tenant Architecture

## Overview

CAIT is a QSR (Quick Service Restaurant) operations assistant being pitched to prospects including McDonald's, Taco Deli, and Burger King. Before the multi-tenant refactor, branding, restaurant context, and team rosters were hardcoded across ~40 touchpoints in 14 files. The current architecture replaces that with a fully configurable tenant abstraction backed by Supabase, with file-based fixtures retained as a graceful fallback for demos and DB-unreachable scenarios.

**Current status:** Phases A and B are live in production. The three-tier Knowledge Base (KB) is end-to-end: documents upload → chunk → embed → store → retrieve → cite in chat. Phase C (Read-Out persistence, Read-In generator, new-hire milestone automation) is the active development target.

---

## Components

### Tenant Resolution Layer
- **`middleware.ts`** — Intercepts every request, validates the Supabase session, and establishes the `cait_tenant_id` cookie from either the URL `?tenant=` parameter or an existing cookie. Validates slugs against the tenant registry.
- **`resolve.ts`** (server-only) — Implements DB-first tenant resolution with file-based fixture fallback. Exposes `getActiveTenantServer()` and `getActiveLocationId()`.
- **`registry.ts`** — Fixture registry mapping slugs to static configs; serves as the fallback layer when Supabase is unreachable.
- **`db.ts`** — Supabase queries for live tenant data, guarded by auth checks.
- **`context.tsx`** — React `TenantProvider` and `useTenant()` hook for client-side consumption.
- **`styles.tsx`** — Server-rendered `<style>` tag injecting CSS variables derived from tenant brand colors.

### Chat & RAG Pipeline
- **`/api/chat`** — POST endpoint that resolves the active tenant, optionally embeds the user query via OpenAI, runs vector similarity search via the `match_documents` RPC, injects KB chunks into the system prompt, and calls Anthropic Claude. All grounded KB responses are tagged `[KB]`.
- **`match_documents` RPC** — Supabase Postgres function with `SECURITY INVOKER` and RLS on `document_chunks`. Cosine similarity search scoped to the active location.

### Document Management
- **`/api/documents`** — GET (list) and DELETE for location-scoped documents.
- **`/api/documents/upload`** — Multi-file upload with text extraction, 500-word chunking (50-word overlap), OpenAI `text-embedding-3-small` embedding generation, and storage in `document_chunks`.
- **Admin UI (`/admin/settings`)** — Real KB management interface (replaced mock in Phase B).

### Shift Loop (Phase C target)
- **`/shift-hub` page** — Currently wired to local state only; Phase C will connect it to real persistence.
- **`/api/read-outs`** — POST endpoint (planned) to persist daily/weekly shift reports; requires manager-or-above role.
- **`/api/read-ins/today`** — GET endpoint (planned) to synthesize next-shift briefings from prior read-outs, team milestones, action items, and pulse checks.

### Infrastructure
- **Supabase** — Auth, Postgres with RLS, pgvector with ivfflat index, 9 applied migrations.
- **OpenAI** (`text-embedding-3-small`) — Query and document embedding.
- **Anthropic Claude** — LLM responses, with and without KB context.
- **Next.js** — App Router with server-side tenant resolution in `layout.tsx`.

---


### Resolution Priority (Tenant Config)
1. `cait_tenant_id` cookie → slug validation against registry
2. DB-first query via `getTenantConfigFromDB` with RLS enforcement
3. File-based fixture fallback for demos or DB failure

### RAG Retrieval Flow
User query → OpenAI embedding → `match_documents(embedding, 0.75, 5, locationId)` → top-5 chunks injected into system prompt → Anthropic call → `[KB]`-attributed response. Silent failure on missing API key, RPC error, or absent `locationId` — degrades to tenant-only prompt without surfacing errors to the user.

---

## Key Decisions

| Decision | Rationale |
|---|---|
| **DB-first with fixture fallback** | Enables live multi-tenant data while preserving demo reliability when Supabase is unreachable |
| **`organizations → brands → locations` hierarchy** | Matches QSR ownership structure; a franchise group owns multiple brands, each operating multiple stores |
| **RLS via `active_org_id()` JWT claim** | Enforces tenant isolation at the database layer; application-level enforcement is a secondary defense |
| **`SECURITY INVOKER` on `match_documents`** | Ensures RLS applies to the calling user's context rather than the function definer's, closing a vector-search data-leak vector |
| **`text-embedding-3-small` at 1536 dimensions** | Cost-effective for QSR document volumes; retrieval quality acceptable for SOP/HR policy content |
| **500-word chunks with 50-word overlap** | Balances context completeness against prompt token budget; overlap prevents boundary truncation of key facts |
| **`[KB]` attribution tagging** | Makes grounded vs. hallucinated responses distinguishable to operators without engineering instrumentation |
| **Cookie-based tenant identity** | Survives page navigation without URL pollution; falls back to `?tenant=` for deep-link sharing |
| **File-based fixtures for unauthenticated demos** | Allows prospect-facing demos without requiring a live DB session or seeded Supabase data |

---

## Trade-offs

**DB-first resolution adds latency on every page load.** Each server render calls Supabase to hydrate the `TenantConfig`. This is acceptable at current scale but will require caching (e.g., short-lived Redis or edge-cached config) as tenant count grows.

**Fixture fallback masks DB failures silently.** An operator may see stale fixture data instead of an error if Supabase connectivity degrades. This was an explicit product choice for demo resilience, but it creates a potential source of confusion in production incidents.

**RLS as sole isolation guarantee requires correct JWT plumbing.** If `app_metadata.active_org_id` is spoofed or the JWT issuer validation gap (currently deferred to Phase D) is exploited, cross-tenant data leakage is possible. The 36 RLS policies are comprehensive but only as strong as JWT integrity.

**pgvector ivfflat index trades recall for speed.** At small document volumes (current: ~25 documents per location), the index provides minimal benefit and could miss relevant chunks that an exact search would surface. As document counts grow, the 0.75 similarity threshold may need tuning per tenant.

**Phase C Shift Loop tables exist but are not wired.** `read_outs` and `read_ins` are in the schema and migrated to production, but the `/shift-hub` UI writes only to local state. Until Phase C lands, operators lose shift report data on page reload.

**No operator self-service tenant creation.** Adding a new prospect requires manual SQL or file edits. This gates sales velocity and is an acknowledged pre-production gap.

---

## Risks & Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| **JWT issuer not validated in middleware** | High | Deferred to Phase D; currently mitigated by Supabase's own token verification. Must ship before any paid pilot. |
| **`SECURITY DEFINER` helpers not yet migrated** | High | Required for SOC-2 readiness. Tracked as pre-paid-pilot blocker. |
| **23 Dependabot vulnerabilities outstanding** | Medium | Dedicated cleanup PR scoped separately from feature work. |
| **No tenant lifecycle states** | Medium | No trial/paid/suspended enforcement. Operators could retain access after churn. Tracked as open production gap. |
| **Settings form changes not persisted** | Medium | Restaurant info edits in admin UI are lost on reload. Deferred to Phase D; operators must use SQL for now. |
| **Eval set not implemented** | Low-Medium | No automated KB quality gates before Phase D. Retrieval regressions from schema or chunking changes are caught only manually. |
| **Silent RAG failure hides embedding errors** | Low | Intentional design for demo resilience. Consider operator-visible degradation flag in Phase D observability work. |
| **Leaked password protection absent** | Medium | Auth hardening listed as open production gap; must be addressed before public launch. |