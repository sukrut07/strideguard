create table public.patients (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users on delete cascade,
 label text not null check (length(label) between 1 and 80),
 history text not null default '',
 created_at timestamptz not null default now(),
 unique(owner,id)
);
create table public.assessments (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid(),
 patient uuid not null,
 foreign key(owner,patient) references public.patients(owner,id) on delete cascade,
 created_at timestamptz not null default now(),
 consent_at timestamptz not null default now(),
 setup jsonb not null,
 status text not null default 'queued' check(status in ('queued','processing','complete','rejected','failed')),
 result jsonb, notes text default '', reviewed boolean default false
);
create index visits on public.assessments(owner,patient,created_at desc);
alter table public.patients enable row level security;
alter table public.assessments enable row level security;
create policy own_patients on public.patients for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy own_visits on public.assessments for select to authenticated using(owner=auth.uid());
revoke all on public.assessments from anon,authenticated;
grant select on public.assessments to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values ('recordings','recordings',false,104857600);
-- Only the API service role accesses recordings after checking ownership.
