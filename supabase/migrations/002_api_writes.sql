-- Keep all writes, including cascading patient deletion, behind the storage-aware API.
revoke all on public.patients from anon,authenticated;
grant select on public.patients to authenticated;
grant select,insert,update,delete on public.patients,public.assessments to service_role;
