# Database Schema & Migrations

## Purpose and Scope

This document describes StrideGuard's PostgreSQL/Supabase schema, Row Level Security (RLS) boundaries, composite foreign-key isolation guarantees, storage bucket policies, and embedded PGlite verification suite.

## Relevant Implementation Files

- [supabase/migrations/001_core.sql](../supabase/migrations/001_core.sql)
- [supabase/migrations/002_api_writes.sql](../supabase/migrations/002_api_writes.sql)
- [supabase/migrations/003_security_jobs_audit.sql](../supabase/migrations/003_security_jobs_audit.sql)
- [supabase/migrations/004_mobility.sql](../supabase/migrations/004_mobility.sql)
- [supabase/migrations/005_guided.sql](../supabase/migrations/005_guided.sql)
- [supabase/tests/verify.sql](../supabase/tests/verify.sql)
- [supabase/tests/check.mjs](../supabase/tests/check.mjs)
- [backend/store.py](../backend/store.py)

## Schema Overview

See [Diagram 7 — Database Entity-Relationship Diagram](architecture/database-erd.md) for the generated ER model.

### Tables

1. **`public.clinicians`**: Maps `auth.users(id)` to verified clinician provisioning (`user_id` PK, `role`, `verified_at`, `created_at`). Self-registered users without a verified row are denied hosted workspace access when `REQUIRE_CLINICIAN_ROLE` applies.
2. **`public.patients`**: Stores pseudonymous codes/labels (`id` PK, `owner` FK, `label` non-empty check constraint, `history`, `created_at`) plus `unique(owner, id)` for composite foreign-key enforcement.
3. **`public.assessments`**: Tracks formal supervised TUG evaluations (`id` PK, `owner`, `patient`, composite FK `(owner, patient)` referencing `patients(owner, id)`, `consent_at`, `setup` JSONB, `status` check across `'queued' | 'processing' | 'complete' | 'rejected' | 'failed' | 'cancelled'`, `result` JSONB, `notes`, `reviewed`, `reviewed_by`, `reviewed_at`, `cancelled_at`, `retention_until`).
4. **`public.consent_records`**: Records consent grants and withdrawals (`id` PK, `owner`, `patient`, `assessment`, composite FK `(owner, patient)`, `consent_version`, `granted`, `granted_at`, `withdrawn_at`).
5. **`public.audit_logs`**: Stores PHI-scrubbed operational audit trails (`id` PK, `owner`, `action`, `resource_type`, `resource_id`, `detail` JSONB, `created_at`).
6. **`public.assessment_jobs`**: Persistent Postgres job queue for durable background processing (`id` PK, `assessment_id` UK, `owner`, `setup`, `status`, `attempts`, `max_attempts`, `lease_owner`, `lease_expires_at`, `next_run_at`, `idempotency_key`, `last_error`, `created_at`, `updated_at`).

### Storage Isolation

- Private bucket `recordings` (`public = false`, `file_size_limit = 104857600` = `100 MiB`).
- Object paths follow `<owner>/<assessment_id>`; no public signed object URLs are exposed directly to anonymous callers.

## Access & Privilege Model

- `anon`: Zero table or bucket privileges (`REVOKE ALL`).
- `authenticated`: `SELECT`-only access gated by `owner = auth.uid()` (and `user_id = auth.uid()` on `clinicians`). Direct `INSERT`, `UPDATE`, and `DELETE` from browser clients are revoked (`002_api_writes.sql`), routing mutations through FastAPI with explicit `owner_id` filtering and business logic checks.
- `assessment_jobs`: Restricted away from browser clients so job states and worker leases cannot be tampered with client-side.

## Known Limitations

- In local loopback demo mode (`STRIDEGUARD_ENV=development` + `STRIDEGUARD_DEMO_MODE=true`), `backend/store.py` uses a file-locked JSON/directory backend under `DATA_DIR` (`data/open-demo`) rather than live PostgreSQL; relational constraints above are enforced in hosted Postgres and exercised offline in `supabase/tests/check.mjs` via PGlite.
- Direct Supabase Auth user deletion does not automatically clean private storage blobs without running application-level cascade deletion (`DELETE /patients/{id}`) first.

## Verification Instructions

```sh
npm ci --prefix supabase/tests
node supabase/tests/check.mjs
```

The PGlite test harness executes `001`–`005` migrations from scratch and verifies all isolation, constraint, storage-bucket, immutability-trigger, and cascade deletion checks in `supabase/tests/verify.sql`.

## Related Documentation

- [Database ER Diagram](architecture/database-erd.md)
- [Security Architecture](SECURITY.md)
- [Privacy & Retention](PRIVACY.md)
- [API Reference](API.md)
