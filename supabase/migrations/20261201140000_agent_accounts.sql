-- Agent accounts: an agent links to their clients (the client accepts), sees agents-only roles,
-- submits clients for roles, and sees their clients' castings and diary in one calendar.

alter table public.profiles drop constraint if exists profiles_account_role_check;
alter table public.profiles add constraint profiles_account_role_check check (account_role = any (array['performer', 'caster', 'agent']));

create table if not exists public.agent_clients (
  agent_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  invited_by text not null default 'agent' check (invited_by in ('agent', 'client')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (agent_id, client_id),
  check (agent_id <> client_id)
);
create index if not exists agent_clients_client_idx on public.agent_clients (client_id);

create or replace function public.is_agent(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = uid and account_role = 'agent')
$$;

-- Is the signed-in user an active agent for this performer?
create or replace function public.is_agent_of(client uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from agent_clients where agent_id = auth.uid() and client_id = client and status = 'active')
$$;

alter table public.agent_clients enable row level security;
drop policy if exists agent_clients_read on public.agent_clients;
create policy agent_clients_read on public.agent_clients for select using (agent_id = (select auth.uid()) or client_id = (select auth.uid()));
drop policy if exists agent_clients_request on public.agent_clients;
create policy agent_clients_request on public.agent_clients for insert with check (
  status = 'pending' and (
    (invited_by = 'agent' and agent_id = (select auth.uid()) and public.is_agent())
    or (invited_by = 'client' and client_id = (select auth.uid()) and public.is_agent(agent_id))
  )
);
-- Only the other side accepts
drop policy if exists agent_clients_accept on public.agent_clients;
create policy agent_clients_accept on public.agent_clients for update
  using ((invited_by = 'agent' and client_id = (select auth.uid())) or (invited_by = 'client' and agent_id = (select auth.uid())))
  with check (status in ('pending', 'active'));
drop policy if exists agent_clients_leave on public.agent_clients;
create policy agent_clients_leave on public.agent_clients for delete using (agent_id = (select auth.uid()) or client_id = (select auth.uid()));
grant select, insert, update, delete on public.agent_clients to authenticated;

-- Agents' private notes on a client
create table if not exists public.agent_notes (
  agent_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  updated_at timestamptz not null default now(),
  primary key (agent_id, client_id)
);
alter table public.agent_notes enable row level security;
drop policy if exists agent_notes_own on public.agent_notes;
create policy agent_notes_own on public.agent_notes for all using (agent_id = (select auth.uid())) with check (agent_id = (select auth.uid()));
grant select, insert, update, delete on public.agent_notes to authenticated;

-- Agents, and performers with an agent on The Ident, count as represented (agents-only roles)
create or replace function public.is_represented(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select uid is not null and (
    exists (select 1 from profiles p where p.id = uid and (
      p.account_role = 'agent'
      or nullif(trim(coalesce(p.agency_name, '')), '') is not null or nullif(trim(coalesce(p.agent_name, '')), '') is not null
      or nullif(trim(coalesce(p.agent_email, '')), '') is not null))
    or exists (select 1 from profile_agents a where a.profile_id = uid)
    or exists (select 1 from agent_clients c where c.client_id = uid and c.status = 'active')
  )
$$;

-- Submissions made by an agent on a client's behalf
alter table public.applications add column if not exists submitted_by uuid references public.profiles(id) on delete set null;
drop policy if exists applications_agent_submit on public.applications;
create policy applications_agent_submit on public.applications for insert with check (
  submitted_by = (select auth.uid()) and public.is_agent_of(profile_id) and public.is_email_verified()
);
drop policy if exists applications_agent_read on public.applications;
create policy applications_agent_read on public.applications for select using (public.is_agent_of(profile_id));

-- The agency calendar: clients' diary entries
drop policy if exists calendar_events_agent_read on public.calendar_events;
create policy calendar_events_agent_read on public.calendar_events for select using (public.is_agent_of(profile_id));

grant execute on function public.is_agent(uuid) to authenticated;
grant execute on function public.is_agent_of(uuid) to authenticated;
