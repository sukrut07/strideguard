-- Apply after 004. API-only access. Clinical visits remain in assessments.
create table public.workspace_roles (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,
 role text not null check(role in ('personal','trainer','guardian','research','clinical')),
 details jsonb not null default '{}',
 created_at timestamptz not null default now(),
 unique(owner,role)
);
create table public.movement_logs (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,
 role text not null check(role in ('personal','guardian','trainer')),
 data jsonb not null,
 created_at timestamptz not null default now(),
 foreign key(owner,role) references public.workspace_roles(owner,role) on delete cascade
);
create index movement_history on public.movement_logs(owner,role,created_at desc);
create table public.camera_links (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,
 invite text unique not null, guest text, approved boolean not null default false,
 offer text, answer text, code text, expires bigint not null,
 created_at timestamptz not null default now()
);
create index camera_expiry on public.camera_links(expires);
alter table public.workspace_roles enable row level security;
alter table public.movement_logs enable row level security;
alter table public.camera_links enable row level security;
revoke all on public.workspace_roles,public.movement_logs,public.camera_links from anon,authenticated;
grant select,insert,update,delete on public.workspace_roles,public.movement_logs,public.camera_links to service_role;
-- Add an approval requirement to existing owner policies for direct reads.
create policy approved_patient_reads on public.patients as restrictive for select to authenticated
 using (exists(select 1 from public.clinicians where user_id=auth.uid()));
create policy approved_visit_reads on public.assessments as restrictive for select to authenticated
 using (exists(select 1 from public.clinicians where user_id=auth.uid()));

alter table public.assessments
 add column diagnosis text not null default '',
 add column follow_up date,
 add column revisions jsonb not null default '[]',
 add column guided_key uuid;
create unique index guided_once on public.assessments(owner,guided_key);
alter table public.movement_logs add unique(owner,id);
alter table public.movement_logs add column guided_key uuid not null, add unique(owner,guided_key);
create table public.report_grants (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,
 report uuid not null, foreign key(owner,report) references public.movement_logs(owner,id) on delete cascade,
 recipient uuid not null references public.clinicians(user_id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(report,recipient)
);
create index report_inbox on public.report_grants(recipient);
alter table public.report_grants enable row level security;
revoke all on public.report_grants from anon,authenticated;
grant select,insert,delete on public.report_grants to service_role;
