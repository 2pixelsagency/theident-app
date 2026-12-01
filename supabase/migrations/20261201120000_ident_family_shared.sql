-- The Ident: a performer's short intro video to camera. One clip per profile is marked as their Ident.
alter table public.reels add column if not exists kind text;
alter table public.reels drop constraint if exists reels_kind_check;
alter table public.reels add constraint reels_kind_check check (kind is null or kind = 'ident');

-- Family on The Ident: people a performer chooses to show on their public profile
create table if not exists public.profile_links (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  other_id uuid not null references public.profiles(id) on delete cascade,
  relation text not null default 'family' check (relation in ('family')),
  created_at timestamptz not null default now(),
  primary key (profile_id, other_id),
  check (profile_id <> other_id)
);
alter table public.profile_links enable row level security;
drop policy if exists profile_links_read on public.profile_links;
create policy profile_links_read on public.profile_links for select using (true);
drop policy if exists profile_links_insert_own on public.profile_links;
create policy profile_links_insert_own on public.profile_links for insert with check (profile_id = (select auth.uid()));
drop policy if exists profile_links_delete_own on public.profile_links;
create policy profile_links_delete_own on public.profile_links for delete using (profile_id = (select auth.uid()));
grant select on public.profile_links to anon, authenticated;
grant insert, delete on public.profile_links to authenticated;

-- "Shared the stage with": other public performers with a credit for the same production
create or replace function public.shared_stage(p uuid)
returns table (id uuid, first_name text, last_name text, slug text, picture_url text, what_i_do text, production text)
language sql stable security definer set search_path = public as $$
  select * from (
    select distinct on (o.id) o.id, o.first_name, o.last_name, o.slug, o.picture_url, o.what_i_do, c2.title as production
    from credits c1
    join credits c2 on c2.profile_id <> c1.profile_id
      and lower(regexp_replace(trim(c2.title), '\s+', ' ', 'g')) = lower(regexp_replace(trim(c1.title), '\s+', ' ', 'g'))
    join profiles o on o.id = c2.profile_id
    where c1.profile_id = p and length(trim(c1.title)) > 3
      and coalesce(o.show_talent, true) and o.slug is not null and not coalesce(o.is_demo, false)
      and coalesce(o.account_role, 'performer') = 'performer'
    order by o.id, c2.year desc nulls last
  ) s limit 12
$$;
grant execute on function public.shared_stage(uuid) to anon, authenticated;
