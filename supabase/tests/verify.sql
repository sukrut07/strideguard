-- Disposable PostgreSQL harness only. Requires mock auth.uid() backed by app.uid.
begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.patients(owner,label) select id,'Synthetic' from auth.users;
insert into public.assessments(owner,patient,setup) select owner,id,'{}' from public.patients;
set local role authenticated;
set local app.uid = '00000000-0000-0000-0000-000000000001';
do $$
begin
 if (select count(*) from public.patients) <> 1 or (select count(*) from public.assessments) <> 1 then
  raise exception 'Expected exactly one visible patient and assessment';
 end if;
 if has_table_privilege('authenticated','public.assessments','update') or has_table_privilege('authenticated','public.patients','delete') then
  raise exception 'Direct client writes allowed';
 end if;
end $$;
rollback;
