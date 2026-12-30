# Diagram 7 — Database Entity-Relationship Diagram

**Scope:** Derived directly from [001_core.sql](../../supabase/migrations/001_core.sql), [002_api_writes.sql](../../supabase/migrations/002_api_writes.sql), and [003_security_jobs_audit.sql](../../supabase/migrations/003_security_jobs_audit.sql).

```mermaid
erDiagram
  AUTH_USERS ||--o| CLINICIANS : "provisioned as"
  AUTH_USERS ||--o{ PATIENTS : "owns"
  AUTH_USERS ||--o{ AUDIT_LOGS : "generates"
  AUTH_USERS ||--o{ ASSESSMENT_JOBS : "owns"
  PATIENTS ||--o{ ASSESSMENTS : "has (owner, patient)"
  PATIENTS ||--o{ CONSENT_RECORDS : "scoped to (owner, patient)"
  ASSESSMENTS ||--o{ CONSENT_RECORDS : "attested by"
  ASSESSMENTS ||--|| ASSESSMENT_JOBS : "processed by"

  AUTH_USERS {
    uuid id PK
  }
  CLINICIANS {
    uuid user_id PK
    text role
    timestamptz verified_at
    timestamptz created_at
  }
  PATIENTS {
    uuid id PK
    uuid owner FK
    text label
    text history
    timestamptz created_at
  }
  ASSESSMENTS {
    uuid id PK
    uuid owner FK
    uuid patient FK
    timestamptz created_at
    timestamptz consent_at
    jsonb setup
    text status
    jsonb result
    text notes
    boolean reviewed
    uuid reviewed_by FK
    timestamptz reviewed_at
    timestamptz cancelled_at
    timestamptz retention_until
  }
  CONSENT_RECORDS {
    uuid id PK
    uuid owner
    uuid patient FK
    uuid assessment FK
    text consent_version
    boolean granted
    timestamptz granted_at
    timestamptz withdrawn_at
  }
  AUDIT_LOGS {
    uuid id PK
    uuid owner FK
    text action
    text resource_type
    uuid resource_id
    jsonb detail
    timestamptz created_at
  }
  ASSESSMENT_JOBS {
    uuid id PK
    uuid assessment_id UK
    uuid owner FK
    jsonb setup
    text status
    integer attempts
    integer max_attempts
    text lease_owner
    timestamptz lease_expires_at
    timestamptz next_run_at
    text idempotency_key
    text last_error
    timestamptz created_at
    timestamptz updated_at
  }
```

## Notes
- `public.patients` defines `unique(owner, id)` so `public.assessments` and `public.consent_records` enforce composite foreign keys `(owner, patient)` at the PostgreSQL layer, blocking cross-owner linkage even under `service_role`.
- `anon` has zero table privileges; `authenticated` has `SELECT`-only privileges filtered by `owner = auth.uid()` (or `user_id = auth.uid()` on `clinicians`) and zero access to `assessment_jobs`.
- Private media objects live in `storage.buckets` (`id = 'recordings'`, `public = false`, `file_size_limit = 104857600`) keyed as `<owner>/<assessment_id>`.
