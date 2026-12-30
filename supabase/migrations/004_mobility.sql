-- Existing owner policies and write privileges apply to the new column.
alter table public.patients add column if not exists profile jsonb
 check (jsonb_typeof(profile) = 'object');
-- Keep assessment context and reference version in the existing setup JSON.
create function public.freeze_visit_setup() returns trigger language plpgsql
set search_path = '' as $$
begin
 if new.setup is distinct from old.setup then
   raise exception 'Assessment setup is immutable';
 end if;
 return new;
end $$;
create trigger freeze_visit_setup before update of setup on public.assessments
for each row execute function public.freeze_visit_setup();
