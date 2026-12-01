-- Performers' role preferences (what "My roles" on Find shows): production types, role types, places, paid only.
-- Playing age, gender and height come from the profile itself.
alter table public.profiles add column if not exists role_prefs jsonb;
