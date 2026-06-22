# Codebase Overview — CODEMAPS Index

**Last Updated:** 2026-05-31
**Root:** `.`
**Total Files Scanned:** 192

## Areas

| Area | Size | Key Directories |
|------|------|-----------------|
| [Frontend](./frontend.md) | 46 files | `src/app`, `src/app/action/[id]`, `src/app/admin` |
| [Backend/API](./backend.md) | 0 files | — |
| [Database](./database.md) | 15 files | `docs/migrations-pending`, `supabase/migrations` |
| [Integrations](./integrations.md) | 0 files | — |
| [Workers](./workers.md) | 0 files | — |

## Repository Structure

```
product-cait/
├── .claude
│   ├── agent-memory
│   │   └── boots-pre-gate-reviewer
│   ├── skills
│   │   ├── cait-patterns
│   │   ├── supabase-postgres-best-practices
│   │   └── .DS_Store
│   ├── .DS_Store
│   └── settings.local.json
├── .gstack
│   ├── browse-audit.jsonl
│   └── claude-available.json
├── .vercel
│   ├── README.txt
│   └── project.json
├── docs
│   ├── CODEMAPS
│   ├── handoffs
│   │   ├── adding_new_tenant.md
│   │   ├── migration-014-grant-is-platform-admin-to-anon.md
│   │   ├── phase-c-shift-loop.md
│   │   ├── superadmin-pr1-platform-admin-and-demo-tenants.md
│   │   ├── superadmin-pr2-resolver-and-create-api.md
│   │   ├── superadmin-pr3-list-and-create-ui.md
│   │   ├── superadmin-pr4-edit-tenant.md
│   │   └── wire-demo-tenants-to-ui.md
│   ├── migrations-pending
│   │   ├── 001_reset_demo_schema.sql
│   │   ├── 002_core_tenancy.sql
│   │   ├── 003_operational_tables.sql
│   │   ├── 004_shift_loop_tables.sql
│   │   ├── 005_rls_helpers_and_policies.sql
│   │   ├── 006_pgvector_rebuild.sql
│   │   ├── 007_match_documents.sql
│   │   ├── 008_security_perf_hardening.sql
│   │   ├── 009_tenant_resolver_columns.sql
│   │   ├── 010_demo_user_auto_org.sql
│   │   └── 011_demo_user_auto_org_revoke_public.sql
│   ├── ops
│   │   └── api-key-ownership-transition.md
│   ├── project-status
│   │   └── latest-project-status.md
│   ├── .DS_Store
│   ├── 051026-prep-for-build-terminal-phase-0.md
│   ├── 051126-claude-terminal-phase-A-preflight.md
│   ├── 051126-phase-a-terminal-fix.txt
│   ├── Amp11_PRD_April2026.pdf
│   ├── Amp11_Pilot_Program_April2026.docx
│   ├── Amp11_Product_Roadmap_April2026.docx
│   ├── CAIT_Technical_Build_Spec_PhaseAF.docx
│   ├── CAIT_Technical_Build_Spec_PhaseAF.md
│   ├── PRD.md
│   ├── USER_GUIDE.md
│   ├── magic-link-demo-handoff.md
│   ├── magic_link.md
│   ├── middleware-demo-edit.md
│   ├── multi-tenant-architecture.md
│   ├── phase-a-handoff.md
│   ├── phase-a-pre-flight.md
│   └── phase-b-kickoff.md
├── public
│   ├── .DS_Store
│   ├── McDonalds.png
│   ├── cait-logo Background Removed.png
│   ├── cait-logo.jpeg
│   ├── cait-logo.png
│   ├── file.svg
│   ├── freddies.png
│   ├── globe.svg
│   ├── next.svg
│   ├── tacodeli-logo.png
│   ├── vercel.svg
│   └── window.svg
├── src
│   ├── app
│   │   ├── action
│   │   ├── admin
│   │   ├── api
│   │   ├── auth
│   │   ├── chat
│   │   ├── demo
│   │   ├── login
│   │   ├── pulse
│   │   ├── shift-hub
│   │   ├── superadmin
│   │   ├── team
│   │   ├── favicon.ico
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components
│   │   ├── AppHeaderActions.tsx
│   │   ├── BottomNav.tsx
│   │   ├── ReadInBriefing.tsx
│   │   ├── TenantSwitcher.tsx
│   │   └── UserMenu.tsx
│   ├── lib
│   │   ├── audit
│   │   ├── platform
│   │   ├── read-in
│   │   ├── supabase
│   │   ├── tenant
│   │   ├── validation
│   │   ├── chunker.ts
│   │   ├── database.types.ts
│   │   └── types.ts
│   ├── types
│   │   └── pdf-parse-lib.d.ts
│   └── .DS_Store
├── supabase
│   ├── migrations
│   │   ├── 001_reset_demo_schema.sql
│   │   ├── 002_core_tenancy.sql
│   │   ├── 003_operational_tables.sql
│   │   ├── 004_shift_loop_tables.sql
│   │   ├── 005_rls_helpers_and_policies.sql
│   │   ├── 006_pgvector_rebuild.sql
│   │   ├── 007_match_documents.sql
│   │   ├── 008_security_perf_hardening.sql
│   │   ├── 009_tenant_resolver_columns.sql
│   │   ├── 010_demo_user_auto_org.sql
│   │   ├── 011_demo_user_auto_org_revoke_public.sql
│   │   ├── 012_new_hire_signals.sql
│   │   ├── 013_platform_admin.sql
│   │   └── 014_grant_execute_on_platform_admin_function.sql
│   └── seed.sql
├── .DS_Store
├── .env.local
├── .env.local.example
├── .gitignore
├── CLAUDE.md
├── eslint.config.mjs
├── middleware.proposed.md
├── middleware.test.proposed.md
├── middleware.ts
├── next-env.d.ts
├── next.config.proposed.md
├── next.config.ts
├── package-lock.json
├── package.json
├── postcss.config.mjs
├── tsconfig.json
└── tsconfig.tsbuildinfo
```

## How to Regenerate

```bash
npx tsx scripts/codemaps/generate.ts        # Regenerate codemaps
npx madge --image graph.svg src/            # Dependency graph (requires graphviz)
npx jsdoc2md src/**/*.ts                    # Extract JSDoc
```

## Related Documentation

- [Frontend](./frontend.md) — UI components, pages, hooks
- [Backend/API](./backend.md) — API routes, controllers, middleware
- [Database](./database.md) — Models, schemas, migrations
- [Integrations](./integrations.md) — External services & adapters
- [Workers](./workers.md) — Background jobs, queues, cron tasks
