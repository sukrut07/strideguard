-- Disposable PostgreSQL harness only. Requires mock auth.uid() backed by app.uid.
begin;

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');

insert into public.clinicians(user_id, role)
values ('00000000-0000-0000-0000-000000000001', 'clinician');

insert into public.patients(id, owner, label)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Synthetic-A'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'Synthetic-B');

insert into public.assessments(id, owner, patient, setup, status)
values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '{}', 'queued'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '{}', 'cancelled');

insert into public.consent_records(owner, patient, assessment, consent_version)
values
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'tug-v1'),
  ('00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'tug-v1');

insert into public.audit_logs(owner, action, resource_type, resource_id)
values
  ('00000000-0000-0000-0000-000000000001', 'patient.create', 'patient', '10000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002', 'patient.create', 'patient', '10000000-0000-0000-0000-000000000002');

insert into public.assessment_jobs(assessment_id, owner, setup, status)
values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '{}', 'queued');

-- 1. Cross-owner composite FK must reject linking User 1's assessment to User 2's patient.
do $$
begin
  insert into public.assessments(owner, patient, setup)
  values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '{}');
  raise exception 'Cross-owner patient-assessment FK unexpectedly succeeded';
exception when foreign_key_violation then
  null;
end $$;

-- 2. Check constraints on patient label and assessment status must hold.
do $$
begin
  insert into public.patients(owner, label) values ('00000000-0000-0000-0000-000000000001', '');
  raise exception 'Empty patient label unexpectedly succeeded';
exception when check_violation then
  null;
end $$;

do $$
begin
  insert into public.assessments(owner, patient, setup, status)
  values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '{}', 'invalid');
  raise exception 'Invalid assessment status unexpectedly succeeded';
exception when check_violation then
  null;
end $$;

-- 3. Storage bucket must remain private and capped at 100 MiB.
do $$
begin
  if (select public from storage.buckets where id = 'recordings') is distinct from false
     or (select file_size_limit from storage.buckets where id = 'recordings') <> 104857600 then
    raise exception 'Recordings storage bucket policy mismatch';
  end if;
end $$;

-- 4. Anonymous role must have zero privileges across all clinical and operational tables.
do $$
declare tbl text;
begin
  foreach tbl in array array['public.patients', 'public.assessments', 'public.clinicians', 'public.consent_records', 'public.audit_logs', 'public.assessment_jobs'] loop
    if has_table_privilege('anon', tbl, 'select')
       or has_table_privilege('anon', tbl, 'insert')
       or has_table_privilege('anon', tbl, 'update')
       or has_table_privilege('anon', tbl, 'delete') then
      raise exception 'Anonymous access granted on %', tbl;
    end if;
  end loop;
end $$;

-- 5. Authenticated role sees only its own rows and cannot mutate tables directly.
set local role authenticated;
set local app.uid = '00000000-0000-0000-0000-000000000001';

do $$
begin
  if (select count(*) from public.patients) <> 1
     or (select count(*) from public.assessments) <> 1
     or (select count(*) from public.clinicians) <> 1
     or (select count(*) from public.consent_records) <> 1
     or (select count(*) from public.audit_logs) <> 1 then
    raise exception 'Row-level isolation failed for user 1';
  end if;

  if (select label from public.patients) <> 'Synthetic-A' then
    raise exception 'Unexpected patient returned to user 1';
  end if;

  if has_table_privilege('authenticated', 'public.patients', 'insert')
     or has_table_privilege('authenticated', 'public.patients', 'update')
     or has_table_privilege('authenticated', 'public.patients', 'delete')
     or has_table_privilege('authenticated', 'public.assessments', 'insert')
     or has_table_privilege('authenticated', 'public.assessments', 'update')
     or has_table_privilege('authenticated', 'public.assessments', 'delete')
     or has_table_privilege('authenticated', 'public.consent_records', 'insert')
     or has_table_privilege('authenticated', 'public.audit_logs', 'insert')
     or has_table_privilege('authenticated', 'public.audit_logs', 'update')
     or has_table_privilege('authenticated', 'public.assessment_jobs', 'select') then
    raise exception 'Direct client write or job table privilege allowed';
  end if;
end $$;

-- 6. User 2 must never see User 1 records or clinician record.
set local app.uid = '00000000-0000-0000-0000-000000000002';

do $$
begin
  if (select count(*) from public.patients) <> 0
     or (select count(*) from public.assessments) <> 0
     or (select count(*) from public.clinicians) <> 0
     or (select count(*) from public.consent_records) <> 1
     or (select count(*) from public.audit_logs) <> 1 then
    raise exception 'Row-level isolation failed for user 2';
  end if;
end $$;

-- An unapproved owner has no direct clinical access. New data is API-only.
do $$
declare t text;
begin
 foreach t in array array['camera_links','report_grants','movement_logs','workspace_roles'] loop
   if has_table_privilege('authenticated',t,'select,insert,update,delete')
      or has_table_privilege('anon',t,'select,insert,update,delete')
      or not (select relrowsecurity from pg_class where oid=t::regclass) then
      raise exception 'Unexpected privileges for %',t;
   end if;
 end loop;
end $$;
reset role;
insert into public.clinicians(user_id) values ('00000000-0000-0000-0000-000000000002');
set local role authenticated;
do $$ begin
 if (select count(*) from public.patients) <> 1 or (select label from public.patients) <> 'Synthetic-B' then
   raise exception 'Approved user 2 isolation failed';
 end if;
end $$;

-- 7. Cascade deletion from patient removes dependent assessments and consent records.
reset role;
delete from public.patients where id = '10000000-0000-0000-0000-000000000001';

do $$
begin
  if exists (select 1 from public.assessments where patient = '10000000-0000-0000-0000-000000000001')
     or exists (select 1 from public.consent_records where patient = '10000000-0000-0000-0000-000000000001')
     or exists (select 1 from public.assessment_jobs where assessment_id = '20000000-0000-0000-0000-000000000001') then
    raise exception 'Cascade cleanup incomplete';
  end if;
end $$;

rollback;
