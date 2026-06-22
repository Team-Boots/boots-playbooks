# CAIT — Supabase Migrations & Dev Workflow

A practical, repeat-use reference for shipping schema changes and everyday development on CAIT.
_Last updated: 2026-06-21 · Cait project ref: `jssvwzirnizdzgpkuqjt`_

---

## 0. The one rule that prevents drift

**Never change the remote database schema directly** — not in the Supabase SQL editor, not in the Table Editor, not via an MCP `apply_migration` / `execute_sql` DDL call. Every schema change goes into a **migration file**, committed to git, and applied with `supabase db push`.

Anything else bypasses the `supabase_migrations.schema_migrations` ledger and recreates exactly the drift we reconciled on 2026-06-21 (35+ files applied out-of-band, untracked remotely).

> Reads are fine anywhere. **Schema writes** (CREATE / ALTER / DROP, policies, functions, grants) go through migration files only.

---

## 1. Naming — keep the `NNN_` scheme

- This repo numbers migrations sequentially: `supabase/migrations/NNN_short_name.sql` (e.g. `049_add_loyalty_table.sql`).
- **Create the next file by hand** with the next number. Do **not** run `supabase migration new` — it generates a 14-digit timestamp filename and would re-introduce the two-scheme drift we just fixed.
- Numbers stay unique and strictly increasing. Next number = highest existing + 1.

```bash
ls supabase/migrations | sort | tail -1        # what's the latest number?
$EDITOR supabase/migrations/049_add_loyalty_table.sql   # create the next one
```

---

## 2. First-time setup (once per machine)

```bash
supabase login                                       # browser auth
supabase link --project-ref jssvwzirnizdzgpkuqjt     # link to the Cait project
```

Make sure `supabase/config.toml` exists and is committed — that's the project config. `supabase/.temp/` is local CLI state and is gitignored.

---

## 3. Daily flow — add a migration and ship it to remote

Two paths. Use **Path A** when Docker Desktop is running and you want to test locally first (do this for anything non-trivial). Use **Path B** for small, low-risk changes when Docker isn't running.

### Path A — test locally, then push (needs Docker Desktop)

```bash
supabase start                 # boot local Postgres + Studio (first run pulls images)

# author supabase/migrations/049_xxx.sql  (your CREATE/ALTER + RLS, etc.)

supabase db reset              # rebuild the LOCAL db from all migrations + seed.sql
#   alternative: supabase migration up   (apply only new migrations, no wipe)

# test in local Studio (http://localhost:54323) and run the app against local

supabase db push               # apply un-applied migrations to the REMOTE Cait db
supabase migration list        # Local & Remote columns should match
supabase stop                  # (optional) shut the local stack down
```

### Path B — no Docker, straight to remote (small, confident changes)

```bash
# author supabase/migrations/049_xxx.sql
supabase db push               # db push talks to remote directly; Docker not required
supabase migration list        # confirm it recorded
```

Without the local stack you can't `db reset` / seed-test / `db diff --local`, so reserve Path B for changes you're sure about.

### Always commit through a branch + PR

```bash
git checkout -b feat/049-loyalty-table
git add supabase/migrations/049_add_loyalty_table.sql
git commit -m "feat(db): add 049 loyalty table + RLS"
# open a PR — never push schema changes straight to main
```

---

## 4. Which commands need Docker?

| Needs Docker (local stack)      | No Docker (talks to remote directly) |
| ------------------------------- | ------------------------------------ |
| `supabase start` / `stop`       | `supabase link`                      |
| `supabase db reset`             | `supabase db push`                   |
| `supabase db diff` (local)      | `supabase migration list`            |
| `supabase db dump` (local)      | `supabase migration repair`          |
| local Studio + seeding          | `supabase migration new` (writes a file only) |

This is why `supabase db dump` failed earlier — it needs Docker. `db push` / `list` / `repair` do not.

---

## 5. If history drifts again — the repair recipe

_(what we ran on 2026-06-21 to record all 48 files)_

```bash
supabase migration list                 # see local vs remote

# 1. back up the ledger first (no Docker) — run in Studio SQL editor:
#    create table supabase_migrations.schema_migrations_backup_<date> as
#      table supabase_migrations.schema_migrations;

# 2. mark already-applied files as recorded (edits the ledger only — runs NO SQL):
for n in $(seq 1 48); do supabase migration repair --status applied "$(printf '%03d' "$n")"; done

# 3. delete any orphan/timestamp rows that don't match a file:
supabase migration repair --status reverted <version> <version> ...

supabase migration list                 # clean = matching Local/Remote, no orphans
```

`migration repair` only edits the tracking table — it never applies or reverts SQL.

---

## 6. Everyday dev commands

```bash
npm run dev          # local app at http://localhost:3000
npm run lint         # ESLint — must be clean before a PR
npx tsc --noEmit     # TypeScript — must be clean before a PR
npm run build        # production build — run before any PR
```

---

## 7. Guardrails worth keeping in muscle memory

- **Migrations are a hard-stop protected area** — read the SQL before applying; a bad migration on the live DB is a production incident.
- **RLS on every table** — new tables get `ENABLE ROW LEVEL SECURITY` + a policy using `active_org_id()` / `has_role()`.
- **Secrets** — never commit `.env*`; never hardcode keys/URLs; partner credentials go in Supabase Vault, never app tables.
- **Git** — branch per task, one logical change per commit, PR everything, never force-push `main`.
- **Packages** — don't add npm deps without pinning exact versions (no `^` / `~`).
- **pdf-parse gotcha** — import as `pdf-parse/lib/pdf-parse.js` (never the root) or `next build` breaks.
- **Server auth** — always `supabase.auth.getUser()`, never `getSession()` for auth checks.

---

## 8. The migration knowledge center

`cait-migration-knowledge-center.html` is **generated** (not hand-edited) and is gitignored. Regenerate it — or ask Claude — whenever you add a migration. Its **Sync status** banner turns amber when a migration is live in the database but not yet documented, so the doc tells you when it's stale.
