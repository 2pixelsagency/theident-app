-- Admin CRM: agents in the stats, a richer member list (plan, company, agent links) and private admin notes.

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $function$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'members', (select count(*) from profiles where not is_demo),
    'performers', (select count(*) from profiles where not is_demo and coalesce(account_role, 'performer') = 'performer'),
    'casting', (select count(*) from profiles where not is_demo and account_role = 'caster'),
    'agents', (select count(*) from profiles where not is_demo and account_role = 'agent'),
    'agent_links', (select count(*) from agent_clients where status = 'active'),
    'paying', (select count(*) from profiles where not is_demo and plan_status = 'active'),
    'trialing', (select count(*) from profiles where not is_demo and plan_status = 'trialing'),
    'new_7d', (select count(*) from profiles where not is_demo and created_at > now() - interval '7 days'),
    'live_jobs', (select count(*) from jobs where is_published and not is_demo and (application_deadline is null or application_deadline >= current_date)),
    'agents_only_jobs', (select count(*) from jobs where is_published and not is_demo and visibility = 'agents' and (application_deadline is null or application_deadline >= current_date)),
    'applications_7d', (select count(*) from applications a join jobs j on j.id = a.job_id where not j.is_demo and a.created_at > now() - interval '7 days'),
    'messages_7d', (select count(*) from messages where created_at > now() - interval '7 days') + (select count(*) from cast_chat_messages where created_at > now() - interval '7 days'),
    'open_flags', (select count(*) from moderation_flags where status = 'open'),
    'high_flags', (select count(*) from moderation_flags where status = 'open' and severity = 'high'),
    'open_reports', (select count(*) from reports where status = 'open'),
    'suspended', (select count(*) from suspensions where until is null or until > now()),
    'demo_accounts', (select count(*) from profiles where is_demo),
    'digs_pending', (select count(*) from digs where review_status = 'pending'),
    'claims_pending', (select count(*) from job_claims where status = 'pending'),
    'boosted', (select count(*) from profiles where boosted_until > now()),
    'shared_jobs', (select count(*) from jobs where shared_by_ident and is_published)
  );
end $function$;

-- Private notes the team keeps on a member (only admins can read or write them)
create table if not exists public.admin_notes (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  body text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.admin_notes enable row level security;
drop policy if exists admin_notes_admin on public.admin_notes;
create policy admin_notes_admin on public.admin_notes for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.admin_notes to authenticated;

-- The CRM list: filter by role and plan, with company, plan, agent links, activity and a note preview
create or replace function public.admin_crm(q text default '', role text default '', plan text default '', lim int default 200)
returns table (id uuid, email text, first_name text, last_name text, company_name text, account_role text, slug text, location text,
  created_at timestamptz, last_active timestamptz, last_sign_in timestamptz, plan_status text, plan_kind text, plan_period_end timestamptz,
  email_verified boolean, is_demo boolean, suspended boolean, clients int, agents int, applications int, postings int, note text)
language plpgsql stable security definer set search_path = public as $function$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
  select p.id, u.email::text, p.first_name, p.last_name, p.company_name, coalesce(p.account_role, 'performer'), p.slug, p.location,
    p.created_at, p.last_active, u.last_sign_in_at, p.plan_status, p.plan_kind, p.plan_period_end,
    p.email_verified, p.is_demo, public.is_suspended(p.id),
    (select count(*)::int from agent_clients c where c.agent_id = p.id and c.status = 'active'),
    (select count(*)::int from agent_clients c where c.client_id = p.id and c.status = 'active'),
    (select count(*)::int from applications a where a.profile_id = p.id),
    (select count(*)::int from jobs j where j.created_by = p.id),
    (select n.body from admin_notes n where n.profile_id = p.id)
  from profiles p left join auth.users u on u.id = p.id
  where (q = '' or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '') || ' ' || coalesce(u.email, '') || ' ' || coalesce(p.company_name, '')) ilike '%' || q || '%')
    and (role = '' or coalesce(p.account_role, 'performer') = role)
    and (plan = '' or (plan = 'paying' and p.plan_status = 'active') or (plan = 'trial' and p.plan_status = 'trialing')
      or (plan = 'none' and p.plan_status is null and not p.is_demo) or (plan = 'demo' and p.is_demo) or (plan = 'past_due' and p.plan_status = 'past_due'))
  order by p.created_at desc limit lim;
end $function$;
grant execute on function public.admin_crm(text, text, text, int) to authenticated;

-- An admin can see who an agent represents (and a performer's agents)
create or replace function public.admin_agent_links(p uuid)
returns table (agent_id uuid, client_id uuid, status text, name text, company_name text)
language plpgsql stable security definer set search_path = public as $function$
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  return query
  select c.agent_id, c.client_id, c.status,
    trim(coalesce(o.first_name, '') || ' ' || coalesce(o.last_name, '')), o.company_name
  from agent_clients c join profiles o on o.id = case when c.agent_id = p then c.client_id else c.agent_id end
  where c.agent_id = p or c.client_id = p
  order by c.created_at desc;
end $function$;
grant execute on function public.admin_agent_links(uuid) to authenticated;
