-- Private calendar links (iCal): subscribe from a phone calendar, Google, Outlook or agency software.
-- The token is the secret; the feed is served by /api/calendar/<token>.ics with the service role.
create table if not exists public.calendar_feeds (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
drop policy if exists calendar_feeds_own on public.calendar_feeds;
create policy calendar_feeds_own on public.calendar_feeds for all using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
grant select, insert, delete on public.calendar_feeds to authenticated;
