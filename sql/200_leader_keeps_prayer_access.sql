-- 200: a Leader of Intercession has full access to prayer requests,
-- urgent prayer cases and prayer notifications (the 199 restriction no
-- longer applies to anyone).
create or replace function public.is_restricted_prayer_leader()
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select false;
$$;

create or replace function public._dept_prayer_handler_ids(p_dept uuid)
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(array_agg(distinct dm.user_id), '{}')
  from public.department_memberships dm
  join public.profiles p on p.id = dm.user_id and p.removed_at is null
  where dm.department_id = p_dept and dm.status = 'approved'
    and dm.role in ('admin', 'secretary');
$$;
