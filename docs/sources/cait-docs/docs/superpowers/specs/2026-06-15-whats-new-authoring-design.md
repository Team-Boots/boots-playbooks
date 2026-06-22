044_# What's New — manual authoring + editable categories

**Date:** 2026-06-15
**Status:** Approved (design) — pending spec review
**Branch:** `feature/whats-new-authoring`
**Surface:** `/superadmin/whats-new` (platform-admin only)

---

## Problem

The `/superadmin/whats-new` feed (shipped in #114) is 100% static: 32 curated
entries hand-written in `src/app/superadmin/whats-new/_data/releases.ts`, and a
fixed 6-category union with a hardcoded `CATEGORY_COLORS` hex map. Adding an
entry or a category today means editing TypeScript and opening a PR.

Damara wants to **add entries from the UI** (Title, Description, Why it matters,
Tips, PR #, plus a category + color), and to **add new category types** from
that same flow — without a code change each time.

## Decision

**Hybrid storage.** The 32 curated entries stay in code (the "updated by PR"
model is preserved). Two new DB tables hold UI-authored entries and the editable
category list (seeded with the current 6). The page merges static + DB into one
feed. Full management (add / edit / delete / reorder) applies to **DB entries
only**; static historical entries remain code-managed.

This was chosen over Full-DB to avoid an irreversible 32-entry seed migration
and to keep the curated feed git-tracked. The accepted trade-off is documented
under [Ordering](#ordering--the-one-hybrid-trade-off).

### Non-goals (v1)

- Editing or deleting the 32 **static** entries from the UI (code-managed).
- Editing/deleting **categories** from the UI. v1 ships category **add** only;
  the seeded 6 are read-only. Category edit / delete-when-unused is a noted
  fast-follow, not v1.
- Operator-facing surface. This stays internal to `/superadmin`.
- Drag-and-drop reorder (uses up/down buttons — see
  [No new dependencies](#no-new-dependencies)).

---

## Data model

Two new tables. No org scoping — this is global internal content gated to
platform admins. Migration `044_whats_new_authoring.sql` (next free number;
latest on disk is `043_nudge_signal_jobs.sql`).

### `whats_new_categories`

| column | type | notes |
|---|---|---|
| `id` | `uuid` PK | `gen_random_uuid()` |
| `slug` | `text` unique | e.g. `operator-console` |
| `name` | `text` | e.g. `Operator Console` |
| `color` | `text` | hex, `CHECK (color ~* '^#[0-9a-f]{6}$')` |
| `sort_order` | `integer` | filter-chip order |
| `is_seed` | `boolean` | marks the original 6 → UI makes them read-only |
| `created_at` | `timestamptz` | |

Seeded with the existing 6 categories, colors mirroring `CATEGORY_COLORS` in
`releases.ts`. Seed uses `ON CONFLICT (slug) DO UPDATE` (business-key conflict,
authoritative on re-apply — per the seed-migration convention).

### `whats_new_entries`

| column | type | maps to |
|---|---|---|
| `id` | `uuid` PK | React key |
| `title` | `text` | **Title** |
| `summary` | `text` | **Description** |
| `value` | `text` | **Why it matters** |
| `tips` | `text[]` default `'{}'` | **Tips** |
| `prs` | `integer[]` default `'{}'` | **PR #** |
| `month` | `text` | `YYYY-MM`, `CHECK (month ~ '^[0-9]{4}-[0-9]{2}$')` |
| `category_id` | `uuid` FK → categories `ON DELETE RESTRICT` | color/name resolve from one place |
| `sort_order` | `integer` default `0` | position within its month |
| `created_by` | `uuid` FK → `auth.users` `ON DELETE SET NULL` | audit |
| `created_at` / `updated_at` | `timestamptz` | audit |

Index: `(month DESC, sort_order)` for the feed query.

### Draft DDL (final SQL ships in the migration file, surfaced for manual apply)

```sql
-- 044_whats_new_authoring.sql
create table if not exists public.whats_new_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  color       text not null check (color ~* '^#[0-9a-f]{6}$'),
  sort_order  integer not null default 0,
  is_seed     boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.whats_new_categories enable row level security;

create policy "whats_new_categories_admin_read"
  on public.whats_new_categories for select using (is_platform_admin());
create policy "whats_new_categories_admin_write"
  on public.whats_new_categories for all
  using (is_platform_admin()) with check (is_platform_admin());

insert into public.whats_new_categories (slug, name, color, sort_order, is_seed) values
  ('chat-voice',       'Chat & Voice',     '#d97706', 1, true),
  ('knowledge-base',   'Knowledge Base',   '#0891b2', 2, true),
  ('shift-loop',       'Shift Loop',       '#7c3aed', 3, true),
  ('team-pulse',       'Team & Pulse',     '#059669', 4, true),
  ('operator-console', 'Operator Console', '#4f46e5', 5, true),
  ('platform',         'Platform',         '#e11d48', 6, true)
on conflict (slug) do update
  set name = excluded.name, color = excluded.color,
      sort_order = excluded.sort_order, is_seed = true;

create table if not exists public.whats_new_entries (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  summary     text not null,
  value       text not null,
  tips        text[] not null default '{}',
  prs         integer[] not null default '{}',
  month       text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  category_id uuid not null references public.whats_new_categories(id) on delete restrict,
  sort_order  integer not null default 0,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists whats_new_entries_month_idx
  on public.whats_new_entries (month desc, sort_order);

alter table public.whats_new_entries enable row level security;

create policy "whats_new_entries_admin_read"
  on public.whats_new_entries for select using (is_platform_admin());
create policy "whats_new_entries_admin_write"
  on public.whats_new_entries for all
  using (is_platform_admin()) with check (is_platform_admin());
```

---

## Color resolution (decoupled, robust pre-migration)

- **Static entry** card/dot color → `CATEGORY_COLORS[entry.category]` (unchanged,
  in `releases.ts`). Static rendering never touches the DB, so the feed renders
  exactly as today even before the migration is applied or if the DB read fails.
- **DB entry** color → joined `category.color`.
- **Filter chips** → union of the 6 static category names ∪ DB categories,
  deduped by name. Shared names already match colors (seeds mirror
  `CATEGORY_COLORS`). New categories appear as additional chips.
- **Counts** → `All (static + DB)`; per-category counts computed across the
  merged feed.

`is_seed` categories are **read-only in the UI** (the canonical 6), which avoids
any static-vs-DB color drift from a recolor. Only user-created categories would
ever be editable/deletable (out of v1 scope).

---

## Ordering — the one hybrid trade-off

The page (server component) fetches DB entries + categories, merges them with the
static entries into a uniform runtime shape, and passes that to the existing
card/list component (visuals unchanged).

**Rule:** months sorted newest-first (unchanged). **Within a month, DB entries
render on top (reorderable among themselves via `sort_order`), then static
entries below in their code order.**

**Trade-off (accepted):** you can reorder DB entries relative to each other, but
not slot one *between* two static historical entries — static order lives in
code. New features land at the top of their month, which is the desired default.
Full interleaving would require Full-DB; revisit then if ever needed.

A DB entry in a new month (e.g. a future `2026-07`) creates a new month section
at the top automatically.

### Uniform runtime shape (server → client)

```ts
interface FeedEntry {
  id: string;                 // static id, or DB uuid
  source: "static" | "db";    // gates the edit/delete/reorder controls
  title: string;
  month: string;              // YYYY-MM
  categoryName: string;
  categoryColor: string;
  summary: string;
  value: string;
  tips: string[];
  prs: number[];
  sortOrder: number;          // DB only; static uses array index
}
```

`WhatsNewList` is refactored to take `entries: FeedEntry[]` and
`categories: Category[]` as props instead of importing the static array
directly. The card/row/badge components are unchanged apart from reading
`categoryColor` from the entry rather than the static map.

---

## API + validation

Writes go through API routes under `src/app/api/platform/whats-new/…`, following
the exact house pattern from `src/app/api/platform/members/route.ts`:
`requirePlatformAdmin()` guard → inline Zod (`safeParse` → 422 on fail) →
`createClient()` → DB op → typed error shaping → `try/catch` 500.

**Divergence from console habit (intentional):** these routes do **direct
RLS-gated table writes** (`.from().insert()/.update()/.delete()`), not new
`SECURITY DEFINER` RPCs. No privilege elevation is needed (the admin has RLS
access), it keeps the migration to two tables, and it avoids growing the
`SECURITY DEFINER` surface the advisors already flag. Error shaping still reuses
`isSchemaMissing()` so a pre-apply call returns a 503 naming `044` (a new
`WHATS_NEW_MIGRATION` constant in `src/lib/platform/schema.ts`), exactly like the
037/038/039 routes.

| Route | Verb | Body | Effect |
|---|---|---|---|
| `whats-new/entries/route.ts` | `POST` | entry fields | insert with `sort_order = 0` (surfaces at top of its month) |
| | `PATCH` | `{ id, …fields }` | update; bump `updated_at` |
| | `DELETE` | `{ id }` | delete |
| `whats-new/entries/reorder/route.ts` | `POST` | `{ month, ordered_ids: string[] }` | set `sort_order = index` for each id in the month |
| `whats-new/categories/route.ts` | `POST` | `{ name, color }` | insert category (slug derived from name) |

**DB-entry ordering:** within a month, DB entries sort by `sort_order ASC,
created_at DESC`. New inserts default `sort_order = 0`, so they appear at the top
among unsorted entries; a manual reorder assigns explicit `0..n` indices to every
entry in that month. **Category slug:** derived from `name` (lowercased,
non-alphanumerics collapsed to single hyphens, trimmed); a collision trips the
`unique (slug)` constraint and the route returns a friendly "category already
exists" 409.

Reads happen in `page.tsx` directly via the server client (RLS-gated selects);
if they fail with a schema-missing error, the page degrades to **static-only**
so What's New keeps working during the apply window.

### Zod schemas (inline per route, mirroring members/route.ts)

- Entry create/update: `title` (1–200), `summary` (1–2000), `value` (1–2000),
  `tips` (`string[]`, each 1–300, max ~6), `prs` (`number[]` of positive ints —
  parsed client-side from a `"112, 113"` text input), `month`
  (`/^\d{4}-\d{2}$/`), `category_id` (uuid). PATCH/DELETE add `id` (uuid).
- Reorder: `month` (regex), `ordered_ids` (`string().uuid()` array, non-empty).
- Category create: `name` (1–40), `color` (`/^#[0-9a-f]{6}$/i`).

---

## UI

All on `/superadmin/whats-new` (page already admin-gated).

- **“＋ Add feature”** button next to the Cards/List toggle → opens an add/edit
  form (one component, `WhatsNewEntryModal`, reused for both modes; modeled on
  the existing `PulseCheckModal` — no generic modal primitive exists yet).
- **Form fields:** Title · Category (dropdown of categories + a **“＋ New
  category…”** option that reveals inline Name + Color) · Month (defaults to the
  current month) · Description · Why it matters · Tips (add/remove rows) · PRs
  (`112, 113` text → parsed to `number[]`).
- **New category inline:** picking “＋ New category…” reveals a Name field and a
  **color picker** = preset swatches (the existing palette) + a native
  `<input type="color">` for a custom hex. Saving `POST`s the category, then
  selects it for the entry.
- **DB entries** render with small inline **edit / delete / move-up / move-down**
  controls; **static entries show none**. Delete and reorder use optimistic
  updates with rollback on error (matches the KB section's pattern).
- After any successful write, `router.refresh()` re-runs the server fetch so the
  merged feed reflects the change.

## No new dependencies

- **Reorder = up/down buttons**, not drag-and-drop — zero deps, accessible, and
  sidesteps the dnd-kit history. (If true drag is wanted later, the browser's
  native HTML5 drag is still dependency-free.)
- **Color = native `<input type="color">`** + preset swatches. No picker library.

No package additions; nothing to install.

---

## Migration workflow (Tier 1 — hard stop)

Per CLAUDE.md, `supabase/migrations/*` is a Tier-1 hard-stop file. Flow:

1. I write `044_whats_new_authoring.sql` to disk (so it's tracked in the PR).
2. I surface the file path + exact SQL block; **stop**.
3. Damara pastes it into the Supabase SQL editor (remote dev DB) and confirms.
4. I regenerate/extend `src/lib/database.types.ts` for the two new tables, then
   build the dependent app code.

Because `NEXT_PUBLIC_SUPABASE_URL` points at the remote dev project, the tables
are invisible to the running app until that SQL is applied. The routes' 503
"migration pending" notice covers the gap gracefully if code is exercised early.

---

## Testing

- Unit tests (vitest) for the **pure merge/sort** util (`buildFeed(static, db,
  categories)` → ordered `FeedEntry[]`, asserting month-desc + DB-before-static
  within a month) and the **PR/tips parsing** helpers.
- Route-handler tests for the entries route following the existing
  `kpi-export` `vi.mock` pattern (guard pass/fail, Zod 422, schema-missing 503,
  happy-path 201/200).

---

## Files touched

| File | Change |
|---|---|
| `supabase/migrations/044_whats_new_authoring.sql` | **new** (Tier 1, manual apply) |
| `src/lib/database.types.ts` | add the 2 tables (after apply) |
| `src/lib/platform/schema.ts` | add `WHATS_NEW_MIGRATION` constant |
| `src/lib/whats-new/feed.ts` | **new** — `FeedEntry`, `buildFeed()` merge/sort, parsing helpers |
| `src/app/superadmin/whats-new/page.tsx` | fetch DB entries+categories, merge, pass props (static-only fallback) |
| `src/app/superadmin/whats-new/WhatsNewList.tsx` | take `entries`+`categories` props; render management controls for `source: "db"` |
| `src/app/superadmin/whats-new/WhatsNewEntryModal.tsx` | **new** — add/edit form + inline new-category |
| `src/app/api/platform/whats-new/entries/route.ts` | **new** — POST/PATCH/DELETE |
| `src/app/api/platform/whats-new/entries/reorder/route.ts` | **new** — POST |
| `src/app/api/platform/whats-new/categories/route.ts` | **new** — POST |
| tests | merge/parse unit tests + entries route tests |

Built in small batches with `npm run lint && npx tsc --noEmit` after each 1–3
file group, per the batch-ceiling norm.

---

## Open / noted follow-ups (not v1)

- Category **edit / delete-when-unused** from the UI (typo recovery). FK
  `ON DELETE RESTRICT` already protects in-use categories.
- Full static↔DB interleaving (would require Full-DB migration).
- Per-category counts on the filter chips (currently only `All` shows a count).
