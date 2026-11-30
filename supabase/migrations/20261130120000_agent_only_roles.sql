-- Casting can post a role as "Open to all" or "Agents only".
-- Agents-only roles are seen by (and open to applications from) represented performers only.
alter table public.jobs add column if not exists visibility text not null default 'open';
alter table public.jobs drop constraint if exists jobs_visibility_check;
alter table public.jobs add constraint jobs_visibility_check check (visibility in ('open', 'agents'));

-- A performer is represented if their profile names an agent / agency, or they've added one under "Agents"
create or replace function public.is_represented(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select uid is not null and (
    exists (select 1 from profiles p where p.id = uid and (
      nullif(trim(coalesce(p.agency_name, '')), '') is not null or nullif(trim(coalesce(p.agent_name, '')), '') is not null
      or nullif(trim(coalesce(p.agent_email, '')), '') is not null))
    or exists (select 1 from profile_agents a where a.profile_id = uid)
  )
$$;

-- Someone who already applied keeps seeing the role (even if they later remove their agent)
create or replace function public.has_applied(jid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications a where a.job_id = jid and a.profile_id = auth.uid())
$$;

drop policy if exists "Jobs viewable by everyone" on public.jobs;
drop policy if exists "Anyone can view published jobs" on public.jobs;
drop policy if exists jobs_select_published_or_own on public.jobs;
create policy jobs_select_visible on public.jobs for select using (
  created_by = auth.uid()
  or (is_published = true and (visibility = 'open' or (select public.is_represented(auth.uid())) or public.has_applied(id)))
);

-- Applying to an agents-only role needs representation (casting can still invite anyone)
-- Security definer so the check can't be dodged by a job the applicant can't see
create or replace function public.job_agents_only(jid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jobs j where j.id = jid and j.visibility = 'agents')
$$;

drop policy if exists applications_agents_only on public.applications;
create policy applications_agents_only on public.applications as restrictive for insert with check (
  coalesce(invited, false) or public.is_represented(profile_id)
  or not public.job_agents_only(job_id)
);

-- Match alerts for an agents-only role only go to represented performers
CREATE OR REPLACE FUNCTION public.notify_job_matches()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare job_min_age int; job_max_age int; has_criteria boolean;
begin
  if NEW.is_published is not true or NEW.is_demo then return NEW; end if;
  if TG_OP = 'UPDATE' and OLD.is_published is true then return NEW; end if;
  begin
    job_min_age := nullif(regexp_replace(split_part(coalesce(NEW.age_range,''), '-', 1), '\D', '', 'g'), '')::int;
    job_max_age := nullif(regexp_replace(split_part(coalesce(NEW.age_range,''), '-', 2), '\D', '', 'g'), '')::int;
  exception when others then job_min_age := null; job_max_age := null;
  end;
  has_criteria := (NEW.gender_ids is not null and array_length(NEW.gender_ids,1) is not null)
    or (NEW.ethnicity_ids is not null and array_length(NEW.ethnicity_ids,1) is not null)
    or (NEW.hair_colour_ids is not null and array_length(NEW.hair_colour_ids,1) is not null)
    or (NEW.eye_colour_ids is not null and array_length(NEW.eye_colour_ids,1) is not null)
    or (job_min_age is not null)
    or exists (select 1 from job_skills js where js.job_id = NEW.id);
  if not has_criteria then return NEW; end if;
  insert into notifications (profile_id, type, title, body, data, read)
  select p.id, 'job_match', 'New role for you',
    coalesce(nullif(NEW.job_title,''), nullif(NEW.project_role,''), 'New role') || coalesce(' · ' || nullif(NEW.location,''), ''),
    jsonb_build_object('url', '/find/' || NEW.id::text, 'job_id', NEW.id::text), false
  from profiles p
  where p.id <> NEW.created_by
    and coalesce(p.show_talent, true) = true
    and coalesce((p.notification_prefs ->> 'matches')::boolean, true)
    and coalesce(p.account_role, 'performer') <> 'caster'
    and (NEW.visibility is distinct from 'agents' or public.is_represented(p.id))
    and (NEW.gender_ids is null or array_length(NEW.gender_ids,1) is null or p.gender_id = any(NEW.gender_ids))
    and (NEW.ethnicity_ids is null or array_length(NEW.ethnicity_ids,1) is null or p.ethnicity_id = any(NEW.ethnicity_ids))
    and (NEW.hair_colour_ids is null or array_length(NEW.hair_colour_ids,1) is null or p.hair_colour_id = any(NEW.hair_colour_ids))
    and (NEW.eye_colour_ids is null or array_length(NEW.eye_colour_ids,1) is null or p.eye_colour_id = any(NEW.eye_colour_ids))
    and (job_min_age is null or job_max_age is null or (coalesce(p.maximum_age, 200) >= job_min_age and coalesce(p.minimum_age, 0) <= job_max_age))
    and (not exists (select 1 from job_skills js where js.job_id = NEW.id)
         or exists (select 1 from profile_skills ps join job_skills js2 on js2.skill_id = ps.skill_id where ps.profile_id = p.id and js2.job_id = NEW.id));
  return NEW;
end $function$;
