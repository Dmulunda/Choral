-- Fix the "already scheduled" warning on Main (Dec 2026).
--
-- get_user_schedule_conflicts() and get_all_schedule_conflicts_for_date()
-- had been copied from the SaaS version and call current_tenant_id(),
-- which does not exist on Main (one church, no tenants). Every call
-- failed, the app treated the failure as "no conflict", so nobody was
-- warned when they scheduled someone who was already busy, and the
-- "busy in …" labels in the member pickers never showed.
-- Same checks, without tenants. Choir draft plans are ignored, as on SaaS.

begin;

create or replace function public.get_user_schedule_conflicts(p_user_id uuid, p_date date, p_exclude_department_id uuid)
returns table(department_name text, context text)
language plpgsql
stable security definer
set search_path to 'public'
as $$
begin
  if not (
    public.is_super_admin()
    or exists (
      select 1 from public.department_memberships
      where user_id = auth.uid() and department_id = p_exclude_department_id
        and role in ('admin', 'secretary') and status = 'approved'
    )
  ) then
    return;
  end if;

  return query
  select d.name, 'Choir (' || sps.voice_part::text || ')'
  from public.service_plan_singers sps
  join public.service_plans sp on sp.id = sps.service_plan_id
  join public.departments d on d.key = 'choir'
  where sps.singer_id = p_user_id and sp.date = p_date and sp.status::text <> 'draft'
    and d.id is distinct from p_exclude_department_id

  union all

  select d.name, 'Preaching (moderator)'
  from public.preaching_schedule ps
  join public.departments d on d.key = 'preaching'
  where ps.moderator_id = p_user_id and ps.date = p_date
    and d.id is distinct from p_exclude_department_id

  union all

  select d.name, 'Preaching (preacher)'
  from public.preaching_schedule ps
  join public.departments d on d.key = 'preaching'
  where ps.preacher_id = p_user_id and ps.date = p_date
    and d.id is distinct from p_exclude_department_id

  union all

  select d.name, 'Media & Tech (' || mta.role::text || ')'
  from public.media_tech_assignments mta
  join public.departments d on d.key = 'media_tech'
  where mta.user_id = p_user_id and mta.date = p_date
    and d.id is distinct from p_exclude_department_id

  union all

  select d.name, 'Ecodem (' || es.age_group::text || ')'
  from public.ecodem_session_workers esw
  join public.ecodem_sessions es on es.id = esw.session_id
  join public.departments d on d.key = 'ecodem'
  where esw.user_id = p_user_id and es.date = p_date
    and d.id is distinct from p_exclude_department_id

  union all

  select d.name, ds.title
  from public.department_shift_assignments dsa
  join public.department_shifts ds on ds.id = dsa.shift_id
  join public.departments d on d.id = ds.department_id
  where dsa.user_id = p_user_id and ds.date = p_date
    and d.id is distinct from p_exclude_department_id

  union all

  select null::text, 'reported absent'
  where exists (
    select 1 from public.absence_reports
    where user_id = p_user_id and absence_date = p_date
  );
end;
$$;

create or replace function public.get_all_schedule_conflicts_for_date(p_date date, p_exclude_department_id uuid)
returns table(user_id uuid, department_name text)
language plpgsql
stable security definer
set search_path to 'public'
as $$
begin
  if not (
    public.is_super_admin()
    or exists (
      select 1 from public.department_memberships dm
      where dm.user_id = auth.uid() and dm.department_id = p_exclude_department_id
        and dm.role in ('admin', 'secretary') and dm.status = 'approved'
    )
  ) then
    return;
  end if;

  return query
  select sps.singer_id, d.name
  from public.service_plan_singers sps
  join public.service_plans sp on sp.id = sps.service_plan_id
  join public.departments d on d.key = 'choir'
  where sp.date = p_date and sp.status::text <> 'draft' and d.id is distinct from p_exclude_department_id

  union all

  select ps.moderator_id, d.name
  from public.preaching_schedule ps
  join public.departments d on d.key = 'preaching'
  where ps.date = p_date and ps.moderator_id is not null and d.id is distinct from p_exclude_department_id

  union all

  select ps.preacher_id, d.name
  from public.preaching_schedule ps
  join public.departments d on d.key = 'preaching'
  where ps.date = p_date and ps.preacher_id is not null and d.id is distinct from p_exclude_department_id

  union all

  select mta.user_id, d.name
  from public.media_tech_assignments mta
  join public.departments d on d.key = 'media_tech'
  where mta.date = p_date and d.id is distinct from p_exclude_department_id

  union all

  select esw.user_id, d.name
  from public.ecodem_session_workers esw
  join public.ecodem_sessions es on es.id = esw.session_id
  join public.departments d on d.key = 'ecodem'
  where es.date = p_date and d.id is distinct from p_exclude_department_id

  union all

  select dsa.user_id, d.name
  from public.department_shift_assignments dsa
  join public.department_shifts ds on ds.id = dsa.shift_id
  join public.departments d on d.id = ds.department_id
  where ds.date = p_date and d.id is distinct from p_exclude_department_id;
end;
$$;

commit;
