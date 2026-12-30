# StrideGuard Database (`supabase/`)

Ordered PostgreSQL schema migrations and embedded `PGlite` RLS/isolation verification suite for StrideGuard's clinical, consent, job-queue, and multi-role guided workspaces.

> **Migration Discipline:** Never edit or rewrite previously applied historical migrations (`001`–`005`). Always append additive migrations cleanly and verify target deployment metadata without querying patient rows ([RELEASE.md](../docs/RELEASE.md)).

## Migration Sequence

| File | Scope |
|---|---|
| [001_core.sql](migrations/001_core.sql) | Base `patients` (`unique(owner, id)`), `assessments` composite FK `(owner, patient)`, RLS policies, private `recordings` storage bucket (`<= 100 MiB`) |
| [002_api_writes.sql](migrations/002_api_writes.sql) | Grants `service_role` write access needed by server APIs while preserving `anon`/`authenticated` restrictions |
| [003_security_jobs_audit.sql](migrations/003_security_jobs_audit.sql) | `clinicians` approval registry, `consent_records`, `audit_logs`, durable `assessment_jobs` leases & idempotency index |
| [004_mobility.sql](migrations/004_mobility.sql) | Structured patient `profile` JSON column and `freeze_visit_setup` immutability trigger on `assessments.setup` |
| [005_guided.sql](migrations/005_guided.sql) | Restrictive `clinicians` read policies, `diagnosis`/`follow_up`/`revisions`/`guided_key` columns, `workspace_roles`, `movement_logs`, WebRTC `camera_links`, and `report_grants` |

## Verification (`PGlite`)

Runs all migrations `001`–`005` cleanly offline against embedded PostgreSQL and validates owner isolation, trigger immutability, and privilege boundaries via [verify.sql](tests/verify.sql):

```sh
npm ci --prefix supabase/tests
node supabase/tests/check.mjs
```

See [docs/DATABASE.md](../docs/DATABASE.md).
