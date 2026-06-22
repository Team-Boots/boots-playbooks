# Phase A Pre-Flight Audit — Supabase State Inventory

**Date:** 2026-05-11
**Auditor:** Claude Code (Damara's session)
**Project:** Cait (`jssvwzirnizdzgpkuqjt`, us-west-2, Postgres 17.6.1.113)
**Purpose:** Document the current Supabase state before Phase A migrations land. This file is the source of truth for what's being torn down and rebuilt.

---

## TL;DR

The Cait Supabase project has **3 public tables** (all demo-grade), **3 user-defined functions**, **1 event trigger** that auto-enables RLS on new tables, and **1 auth.user-creation trigger** that auto-inserts a "My Restaurant" location row on every signup. No formal migrations are tracked. pgvector 0.8.0 is installed and working. pg_cron is **not** installed (needed for Phase C).

Damara confirmed all of this is demo work that needs to be wiped and rebuilt. Nothing in the existing data needs to be preserved.

---

## 1. Current public schema — tables

| Table | Rows | RLS | Notable columns |
|---|---|---|---|
| `public.locations` | 1 | ✅ | `id`, `name`, `address`, `owner_id` → `auth.users.id`, `created_at`. **No `org_id`. No `brand_id`.** |
| `public.documents` | 0 | ✅ | `id`, `location_id` → `locations.id`, `uploaded_by` → `auth.users.id`, `name`, `size_bytes`, `mime_type`, `created_at` |
| `public.document_chunks` | 0 | ✅ | `id`, `document_id` → `documents.id`, `location_id` → `locations.id`, `chunk_index`, `content`, `embedding` (vector), `created_at` |

### Existing row in `public.locations`

```
id:         0a6915f9-6e8f-479d-bb9f-564e29448d39
name:       "My Restaurant"
address:    NULL
owner_id:   ab8bcf7e-faeb-466a-b105-8e46ca580f52  (auth.users row)
created_at: 2026-05-10 10:30:51 UTC
```

This is demo cruft from the `handle_new_user` trigger firing on a test signup. **Safe to drop.**

---

## 2. Current public schema — functions

| Function | Returns | Security | Status in Phase A |
|---|---|---|---|
| `handle_new_user()` | trigger | DEFINER (search_path=public) | **DROP** — auto-inserts a "My Restaurant" location on signup. Phase A switches to org-membership onboarding. See §6 for the replacement flow. |
| `match_chunks(query_embedding vector, match_threshold double precision, match_count integer, p_location_id uuid)` | TABLE(id uuid, content text, similarity double precision) | INVOKER | **REPLACE** with `match_documents` per spec §4-B1 (adds `document_id` to the return shape so chat can do source attribution). |
| `rls_auto_enable()` | event_trigger | DEFINER (search_path=pg_catalog) | **KEEP** — auto-enables RLS on any new public table. Defensive measure. Lock down EXECUTE permission per security advisor. |

### `match_chunks` body (existing — to be replaced by `match_documents`)

```sql
CREATE OR REPLACE FUNCTION public.match_chunks(
  query_embedding vector,
  match_threshold double precision,
  match_count integer,
  p_location_id uuid
)
RETURNS TABLE(id uuid, content text, similarity double precision)
LANGUAGE sql STABLE
AS $$
  SELECT dc.id, dc.content, 1 - (dc.embedding <=> query_embedding) AS similarity
  FROM public.document_chunks dc
  WHERE dc.location_id = p_location_id
    AND 1 - (dc.embedding <=> query_embedding) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
$$;
```

The spec's `match_documents` adds `document_id` to the return shape (for `[Source: doc-...]` attribution in chat).

---

## 3. Current RLS policies — owner-based (to be replaced with org-based)

All three tables use a simple `owner_id = auth.uid()` ownership model — there's no concept of org membership or roles.

```sql
-- public.locations
POLICY "owner can manage their location" FOR ALL
USING  (owner_id = auth.uid())
CHECK  (owner_id = auth.uid());

-- public.documents
POLICY "location owner can manage documents" FOR ALL
USING  (location_id IN (SELECT id FROM locations WHERE owner_id = auth.uid()))
CHECK  (location_id IN (SELECT id FROM locations WHERE owner_id = auth.uid()));

-- public.document_chunks
POLICY "location owner can manage chunks" FOR ALL
USING  (location_id IN (SELECT id FROM locations WHERE owner_id = auth.uid()))
CHECK  (location_id IN (SELECT id FROM locations WHERE owner_id = auth.uid()));
```

All three will be replaced in `005_rls_helpers_and_policies.sql` with the spec's `active_org_id()` + `has_role()` pattern.

**Performance note from advisor (0003_auth_rls_initplan):** all three policies call `auth.uid()` per row instead of `(SELECT auth.uid())`. The replacement policies will use the `(SELECT ...)` form to evaluate once per query.

---

## 4. Current indexes

| Table | Index | Definition |
|---|---|---|
| `document_chunks` | `document_chunks_pkey` | btree on `id` (auto) |
| `document_chunks` | `document_chunks_embedding_idx` | **ivfflat on `embedding` with `vector_cosine_ops`, lists=100** |
| `documents` | `documents_pkey` | btree on `id` (auto) |
| `locations` | `locations_pkey` | btree on `id` (auto) |

Missing covering indexes flagged by advisor (will add in rebuild):
- `document_chunks.document_id`
- `document_chunks.location_id`
- `documents.location_id`
- `documents.uploaded_by`
- `locations.owner_id` (won't apply — `owner_id` is being dropped in rebuild)

The ivfflat index with `lists=100` is currently **unused** (no queries have run against it) per advisor `0005_unused_index`. That's expected; it'll be used once RAG is wired into `/api/chat` in Phase B.

---

## 5. Extensions

| Extension | Schema | Version | Status |
|---|---|---|---|
| `vector` (pgvector) | `extensions` | 0.8.0 | ✅ installed |
| `pgcrypto` | `extensions` | 1.3 | ✅ installed |
| `uuid-ossp` | `extensions` | 1.1 | ✅ installed |
| `pg_stat_statements` | `extensions` | 1.11 | ✅ installed |
| `supabase_vault` | `vault` | 0.3.1 | ✅ installed (Phase D credential storage) |
| `pg_cron` | — | 1.6.4 available | ❌ **not installed** — enable for Phase C (`006_new_hire_signals.sql`) |
| `pg_jsonschema` | — | 0.3.3 available | ❌ not installed (optional) |

**Action needed before Phase C:** enable `pg_cron` via dashboard or CREATE EXTENSION in a migration. Damara confirmation required before flipping it on.

---

## 6. Migrations tracking — none yet

`supabase_migrations.schema_migrations` is empty. The 3 tables were created ad-hoc (probably via the Supabase SQL editor while building `feature/pgvector-rag`). This means Phase A `001_` onwards starts the migration history with a clean slate.

---

## 7. Auth trigger — the signup hook

The `handle_new_user()` function is wired to an `on_auth_user_created` trigger on `auth.users`. Every successful signup currently does:

```sql
INSERT INTO public.locations (name, owner_id)
VALUES (
  COALESCE(NEW.raw_user_meta_data->>'restaurant_name', 'My Restaurant'),
  NEW.id
);
```

**Phase A implication:** dropping `public.locations` requires either dropping or rewriting this trigger first. The new onboarding flow needs to instead:

1. Insert a row into `organizations` (or use a pre-existing invite-based join).
2. Insert a row into `org_members` (user_id = NEW.id, role = `'owner'` if first user, or read from invite metadata).
3. Optionally create a default `brand` + `location` if the user is the org's first member.

This is a design decision worth pulling out: **for the pilot, are operators self-signing up or are they invited?** If invited (likely — Damara provisions pilot accounts), the simpler approach is:
- Drop `handle_new_user` and the trigger entirely.
- Build a dedicated invite-acceptance flow (`/auth/accept-invite/[token]`) that consumes a pre-created `pending_invitations` row and writes the `org_members` join.

I'll flag this in the Phase A migration plan before authoring 002.

---

## 8. Security advisors — issues to address in Phase A

From the Supabase MCP `get_advisors` (security category):

1. **`match_chunks` has mutable search_path** (WARN) — fixed by replacement: `match_documents` will use `SET search_path = public, extensions` per Supabase's hardening guidance.
2. **`handle_new_user` is publicly executable** (WARN, two lints: anon + authenticated) — will be moot once we drop the function. If we keep an equivalent for the invite flow, it goes into a private schema (`app_private`) or has EXECUTE revoked from anon.
3. **`rls_auto_enable` is publicly executable** (WARN) — defensive event trigger that shouldn't be RPC-callable. Migration 005 will `REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated`.
4. **Auth leaked-password protection is disabled** — non-migration fix: enable in Supabase dashboard → Auth → Password Settings. (Damara needs to flip this manually.)

---

## 9. Performance advisors — addressed in rebuild

From the MCP performance category:

| Advisor | Will be fixed by |
|---|---|
| Unindexed FK on `document_chunks.document_id` | Migration `006_pgvector_rebuild.sql` adds index |
| Unindexed FK on `document_chunks.location_id` | Migration `006_pgvector_rebuild.sql` adds index |
| Unindexed FK on `documents.location_id` | Migration `006_pgvector_rebuild.sql` adds index |
| Unindexed FK on `documents.uploaded_by` | Migration `006_pgvector_rebuild.sql` adds index |
| Unindexed FK on `locations.owner_id` | N/A — `owner_id` is being dropped (new shape has `org_id` + `brand_id`, both indexed) |
| RLS `auth.uid()` per-row eval on 3 tables | Migration `005_rls_helpers_and_policies.sql` writes policies with `(SELECT auth.uid())` form |
| Unused `document_chunks_embedding_idx` | Expected — Phase B retrieval will start using it |
| Auth DB connections absolute (10) | Non-migration fix: Damara switches Supabase auth pool to percentage in dashboard |

---

## 10. Open decisions surfaced by this audit

1. **Onboarding model for pilot:** self-signup vs. invite-only. Drives whether we keep an `auth.users` insert trigger or build a dedicated invite-acceptance route. **Recommendation:** invite-only for pilot (operators don't sign themselves up — Damara provisions). Defer self-signup to post-pilot.

2. **`pg_cron` enable timing:** install it in Phase A `001` (alongside other extensions) or wait until Phase C when we need it? **Recommendation:** install in Phase A `001` so the extension is ready when the new-hire signal job lands.

3. **Migration approach for the destructive drop:** one combined `001_reset_demo_schema.sql` that drops the trigger + 3 tables + 3 functions in dependency order, or split into multiple files? **Recommendation:** single combined `001_reset_demo_schema.sql` — it's atomic and the intent is clearly "wipe the demo."

4. **Backup before drop:** I recommend Damara takes a Supabase point-in-time snapshot of the project right before running `001`. This is one click in the dashboard and gives a clean rollback path if anything in the rebuild surfaces problems.

---

## 11. Phase A migration filenames — finalized order

Based on this audit, here's the proposed migration sequence:

```
001_reset_demo_schema.sql       -- drop trigger, drop handle_new_user/match_chunks, drop 3 public tables CASCADE
                                -- enable pg_cron extension
002_core_tenancy.sql            -- organizations, brands (new), org_members, locations (rebuilt with org_id + brand_id)
003_operational_tables.sql      -- team_members, action_items, pulse_checks
004_shift_loop_tables.sql       -- read_outs, read_ins, audit_events
005_rls_helpers_and_policies.sql -- active_org_id(), has_role(), RLS on every table, revoke rls_auto_enable EXECUTE
006_pgvector_rebuild.sql        -- recreate documents + document_chunks with new locations FK, covering indexes, ivfflat
007_match_documents.sql         -- new location-scoped RPC per spec §4-B1 (includes document_id in return shape)
```

Total: 7 migrations. Each one will be written as text, shown to Damara for review, and applied via `apply_migration` only after explicit approval.

---

## 12. Next step

Damara needs to confirm three things before I author migration 001:

1. **Onboarding model:** invite-only for pilot? (Strong recommendation.)
2. **`pg_cron` enable in 001:** OK?
3. **Backup snapshot:** taken before I `apply_migration` on 001? (I'll wait for confirmation.)

Once those land, I'll author the SQL for `001_reset_demo_schema.sql` and paste it in chat for review before any apply.
