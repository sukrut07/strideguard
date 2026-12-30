-- Clinician provisioning, consent provenance, immutable audit logging, retention metadata, and durable job queue.

alter table public.assessments
  add column if not exists reviewed_by uuid references auth.users on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists retention_until timestamptz;

alter table public.assessments drop constraint if exists assessments_status_check;
alter table public.assessments
  add constraint assessments_status_check
  check (status in ('queued', 'processing', 'complete', 'rejected', 'failed', 'cancelled'));

create table if not exists public.clinicians (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null default 'clinician' check (role in ('clinician', 'supervisor', 'admin')),
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.clinicians enable row level security;
create policy own_clinician on public.clinicians
  for select to authenticated
  using (user_id = auth.uid());
revoke all on public.clinicians from anon, authenticated;
grant select on public.clinicians to authenticated;
grant select, insert, update, delete on public.clinicians to service_role;

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  patient uuid not null,
  assessment uuid not null,
  consent_version text not null default 'tug-v1',
  granted boolean not null default true,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  foreign key (owner, patient) references public.patients(owner, id) on delete cascade,
  foreign key (assessment) references public.assessments(id) on delete cascade
);

create index if not exists consent_records_owner_patient
  on public.consent_records(owner, patient, granted_at desc);

alter table public.consent_records enable row level security;
create policy own_consent on public.consent_records
  for select to authenticated
  using (owner = auth.uid());
revoke all on public.consent_records from anon, authenticated;
grant select on public.consent_records to authenticated;
grant select, insert, update, delete on public.consent_records to service_role;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  action text not null check (length(action) between 1 and 64),
  resource_type text not null check (resource_type in ('patient', 'assessment', 'video', 'consent', 'auth')),
  resource_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_owner_created
  on public.audit_logs(owner, created_at desc);

alter table public.audit_logs enable row level security;
create policy own_audit on public.audit_logs
  for select to authenticated
  using (owner = auth.uid());
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert on public.audit_logs to service_role;

create table if not exists public.assessment_jobs (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null unique references public.assessments(id) on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  setup jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'complete', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts >= 1),
  lease_owner text,
  lease_expires_at timestamptz,
  next_run_at timestamptz not null default now(),
  idempotency_key text,
  last_error text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists assessment_jobs_idempotency
  on public.assessment_jobs(owner, idempotency_key)
  where idempotency_key is not null;

create index if not exists assessment_jobs_claim
  on public.assessment_jobs(status, next_run_at)
  where status in ('queued', 'processing');

alter table public.assessment_jobs enable row level security;
revoke all on public.assessment_jobs from anon, authenticated;
grant select, insert, update, delete on public.assessment_jobs to service_role;
