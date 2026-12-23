-- 201: anyone in the church can be put in charge of a newcomer, not only
-- department admins and the pastoral team. Only the pastoral team and
-- department admins can see this list (unchanged). Whoever is chosen
-- sees just their own cases (policies from 196/197).
create or replace function public.follow_up_assignees()
returns table (id uuid, full_name text, departments text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id, p.full_name,
         coalesce(string_agg(distinct d.name, ', '),
                  case p.global_role::text when 'super_admin' then 'Super Admin' when 'pastor_admin' then 'Pastor'
                       when 'church_secretary' then 'Secretary' else '' end) as departments
  from public.profiles p
  left join public.department_memberships dm on dm.user_id = p.id and dm.status = 'approved'
  left join public.departments d on d.id = dm.department_id
  where p.removed_at is null
    and (public.is_pastoral_team() or public.is_any_department_admin())
  group by p.id, p.full_name, p.global_role
  order by p.full_name;
$$;
