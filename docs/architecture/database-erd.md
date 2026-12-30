# Diagram 7 — Database Entity-Relationship Diagram

**Scope:** Derived directly from [001_core.sql](../../supabase/migrations/001_core.sql), [002_api_writes.sql](../../supabase/migrations/002_api_writes.sql), [003_security_jobs_audit.sql](../../supabase/migrations/003_security_jobs_audit.sql), [004_mobility.sql](../../supabase/migrations/004_mobility.sql), and [005_guided.sql](../../supabase/migrations/005_guided.sql).

```mermaid
erDiagram
  AUTH_USERS ||--o| CLINICIANS : "provisioned as"
  AUTH_USERS ||--o{ PATIENTS : "owns"
  AUTH_USERS ||--o{ AUDIT_LOGS : "generates"
  AUTH_USERS ||--o{ ASSESSMENT_JOBS : "owns"
  AUTH_USERS ||--o{ WORKSPACE_ROLES : "configures"
  AUTH_USERS ||--o{ CAMERA_LINKS : "creates pairing"
  WORKSPACE_ROLES ||--o{ MOVEMENT_LOGS : "tracks (owner, role)"
  MOVEMENT_LOGS ||--o{ REPORT_GRANTS : "shared via (owner, report)"
  CLINICIANS ||--o{ REPORT_GRANTS : "receives (recipient)"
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
    jsonb profile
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
    text diagnosis
    date follow_up
    jsonb revisions
    uuid guided_key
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
  WORKSPACE_ROLES {
    uuid id PK
    uuid owner FK
    text role
    jsonb details
    timestamptz created_at
  }
  MOVEMENT_LOGS {
    uuid id PK
    uuid owner FK
    text role FK
    uuid guided_key UK
    jsonb data
    timestamptz created_at
  }
  CAMERA_LINKS {
    uuid id PK
    uuid owner FK
    text invite UK
    text guest
    boolean approved
    text offer
    text answer
    text code
    bigint expires
    timestamptz created_at
  }
  REPORT_GRANTS {
    uuid id PK
    uuid owner FK
    uuid report FK
    uuid recipient FK
    timestamptz created_at
  }
```

*PostgreSQL entity-relationship schema spanning core clinician patient/assessment tables (`001`–`004`) and multi-role guided/pairing tables (`005_guided.sql`).*

## Notes
- `public.patients` defines `unique(owner, id)` so `public.assessments` and `public.consent_records` enforce composite foreign keys `(owner, patient)` at the PostgreSQL layer, blocking cross-owner linkage even under `service_role`.
- `004_mobility.sql` adds immutable `setup` enforcement via trigger `freeze_visit_setup` before update on `public.assessments`.
- `005_guided.sql` restricts `authenticated` direct table reads on `patients` and `assessments` via restrictive policies (`exists(select 1 from public.clinicians where user_id = auth.uid())`) and adds multi-role `workspace_roles`, `movement_logs`, WebRTC `camera_links`, and clinician-shared `report_grants`.
- Private media objects live in `storage.buckets` (`id = 'recordings'`, `public = false`, `file_size_limit = 104857600`) keyed as `<owner>/<assessment_id>` (plus transient `<owner>/pending/<upload_id>` objects promoted on finalization).
