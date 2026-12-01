-- Connections shown beside a public profile: accepted connections who are public performers or casting/agency accounts
create or replace function public.profile_connections(p uuid)
returns table (id uuid, first_name text, last_name text, slug text, picture_url text, what_i_do text, account_role text, company_name text)
language sql stable security definer set search_path = public as $$
  select o.id, o.first_name, o.last_name, o.slug, o.picture_url, o.what_i_do, o.account_role, o.company_name
  from connections c
  join profiles o on o.id = case when c.requester_id = p then c.receiver_id else c.requester_id end
  where c.status = 'accepted' and (c.requester_id = p or c.receiver_id = p)
    and o.slug is not null and coalesce(o.show_talent, true) and not coalesce(o.is_demo, false)
  order by c.created_at desc
  limit 24
$$;
grant execute on function public.profile_connections(uuid) to anon, authenticated;
