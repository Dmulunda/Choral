-- 197: every department admin works on every visitor (Guest Onboarding
-- Hub): they could already see them all; now they can also put any admin
-- in charge of a visitor, log contacts and add notes. Needs 196.

create or replace function public.is_any_department_admin()
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (select 1 from public.department_memberships dm
                 where dm.user_id = auth.uid() and dm.status = 'approved' and dm.role = 'admin');
$$;
grant execute on function public.is_any_department_admin() to authenticated;

create policy "guest follow-ups are updated by any department admin" on public.guest_follow_ups
  for update using (public.is_any_department_admin()) with check (public.is_any_department_admin());

create policy "guest follow-up notes are readable by any department admin" on public.guest_follow_up_notes
  for select using (public.is_any_department_admin());

create or replace function public._can_handle_guest(p_id uuid)
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.guest_follow_ups g
    where g.id = p_id and (
      public.is_pastoral_team()
      or public.is_any_department_admin()
      or (g.assigned_department_id is not null and public.can_write_department(g.assigned_department_id))
      or (g.assigned_department_id is not null and public.can_manage_department(g.assigned_department_id))
      or g.assigned_to = auth.uid()));
$$;

-- Who a visitor can be given to: the pastoral team and every department
-- admin, with the departments they lead. Only for people who can assign.
create or replace function public.follow_up_assignees()
returns table (id uuid, full_name text, departments text)
language sql stable
security definer
set search_path to 'public'
as $$
  select p.id, p.full_name,
         coalesce(string_agg(distinct d.name, ', '),
                  case p.global_role::text when 'super_admin' then 'Super Admin' when 'pastor_admin' then 'Pastor'
                       when 'church_secretary' then 'Secretary' else '' end) as departments
  from public.profiles p
  left join public.department_memberships dm on dm.user_id = p.id and dm.status = 'approved' and dm.role = 'admin'
  left join public.departments d on d.id = dm.department_id
  where p.removed_at is null
    and (public.is_pastoral_team() or public.is_any_department_admin())
    and (dm.user_id is not null
         or p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary')
         or coalesce(p.can_manage_pastoral_cases, false))
  group by p.id, p.full_name, p.global_role
  order by p.full_name;
$$;
grant execute on function public.follow_up_assignees() to authenticated;
