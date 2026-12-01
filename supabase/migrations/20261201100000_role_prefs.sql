-- Performers' role preferences (what "My roles" on Find shows): production types, role types, places, paid only.
-- Playing age, gender and height come from the profile itself.
alter table public.profiles add column if not exists role_prefs jsonb;

-- profiles uses column-level SELECT grants: signed-in users need this one to read it
grant select (role_prefs) on public.profiles to authenticated;
