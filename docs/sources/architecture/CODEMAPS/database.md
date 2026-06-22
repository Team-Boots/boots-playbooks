# Database Codemap

**Last Updated:** 2026-05-31
**Total Files:** 15
**Total Lines:** 1070

## Entry Points

- *(no index/main entry points detected)*

## Architecture

```
Database Directory Structure
docs/migrations-pending/`
supabase/migrations/`
```

## Key Modules

| File | Lines |
|------|-------|
| `docs/migrations-pending/001_reset_demo_schema.sql` | 32 |
| `supabase/migrations/001_reset_demo_schema.sql` | 32 |
| `supabase/migrations/002_core_tenancy.sql` | 139 |
| `supabase/migrations/003_operational_tables.sql` | 89 |
| `supabase/migrations/004_shift_loop_tables.sql` | 75 |
| `supabase/migrations/005_rls_helpers_and_policies.sql` | 259 |
| `supabase/migrations/006_pgvector_rebuild.sql` | 92 |
| `supabase/migrations/007_match_documents.sql` | 44 |
| `supabase/migrations/008_security_perf_hardening.sql` | 43 |
| `supabase/migrations/009_tenant_resolver_columns.sql` | 35 |
| `supabase/migrations/010_demo_user_auto_org.sql` | 35 |
| `supabase/migrations/011_demo_user_auto_org_revoke_public.sql` | 10 |
| `supabase/migrations/012_new_hire_signals.sql` | 53 |
| `supabase/migrations/013_platform_admin.sql` | 131 |
| `supabase/migrations/014_grant_execute_on_platform_admin_function.sql` | 1 |

## Data Flow

> Detected from file patterns. Review individual files for detailed data flow.

## External Dependencies

> Run `npx jsdoc2md src/**/*.ts` to extract JSDoc and identify external dependencies.

## Related Areas

- [INDEX](./INDEX.md) — Full overview
- [Frontend](./frontend.md)
- [Backend/API](./backend.md)
- [Database](./database.md)
- [Integrations](./integrations.md)
- [Workers](./workers.md)
