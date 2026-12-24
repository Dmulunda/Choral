-- 204: a prayer request can be given to several people at once.
-- prayer_request_assignees holds everyone a request is given to; each
-- of them sees it (and its "My tasks" entry), gets the alert, and can
-- mark it prayed. prayer_requests.assigned_to stays as the first of
-- them, for older screens.

create table if not exists public.prayer_request_assignees (
  prayer_request_id uuid not null references public.prayer_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null default auth.uid(),
  assigned_at timestamptz not null default now(),
  primary key (prayer_request_id, user_id)
);
create index if not exists prayer_request_assignees_user_idx on public.prayer_request_assignees (user_id);
alter table public.prayer_request_assignees enable row level security;

create or replace function public.is_prayer_assignee(p_id uuid)
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (select 1 from public.prayer_request_assignees a where a.prayer_request_id = p_id and a.user_id = auth.uid());
$$;
grant execute on function public.is_prayer_assignee(uuid) to authenticated;

create or replace function public._can_dispatch_prayer(p_id uuid)
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (select 1 from public.prayer_requests r where r.id = p_id and (
    public.is_pastoral_team()
    or (not r.is_private and (public.is_church_admin()
        or public.can_manage_department((select id from public.departments where key = 'intercession'))))));
$$;

create policy "prayer assignees are visible with their request" on public.prayer_request_assignees
  for select using (user_id = auth.uid() or exists (select 1 from public.prayer_requests r where r.id = prayer_request_id));
grant select on public.prayer_request_assignees to authenticated;

create policy "prayer requests are readable by everyone given them" on public.prayer_requests
  for select using (public.is_prayer_assignee(id));
create policy "prayer requests are updated by everyone given them" on public.prayer_requests
  for update using (public.is_prayer_assignee(id)) with check (true);

create or replace function public._sync_prayer_assigned_to(p_id uuid)
returns void
language sql
security definer
set search_path to 'public'
as $$
  update public.prayer_requests set assigned_to = (
    select a.user_id from public.prayer_request_assignees a where a.prayer_request_id = p_id order by a.assigned_at, a.user_id limit 1)
  where id = p_id;
$$;
revoke all on function public._sync_prayer_assigned_to(uuid) from public, anon, authenticated;

create or replace function public.notify_prayer_assignee()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare r record;
begin
  select is_private, request_text into r from public.prayer_requests where id = new.prayer_request_id;
  perform public._notify_many(array[new.user_id], 'task_assigned',
    '🙏 A prayer request was given to you / Une demande de prière vous a été confiée',
    case when r.is_private then 'Private request / Demande privée' else left(coalesce(r.request_text, ''), 160) end,
    new.assigned_by, null, './?open=my-tasks');
  return new;
exception when others then
  raise warning 'notify_prayer_assignee: %', sqlerrm;
  return new;
end;
$$;
drop trigger if exists notify_prayer_assignee on public.prayer_request_assignees;
create trigger notify_prayer_assignee
  after insert on public.prayer_request_assignees
  for each row execute function public.notify_prayer_assignee();

create or replace function public.set_prayer_assignees(p_request_id uuid, p_user_ids uuid[])
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r record;
  v_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_user_ids) x where x is not null), '{}');
begin
  select * into r from public.prayer_requests where id = p_request_id;
  if r.id is null then raise exception 'Not found'; end if;
  if not public._can_dispatch_prayer(p_request_id) then raise exception 'You cannot assign this prayer request'; end if;
  if exists (select 1 from unnest(v_ids) x where not exists (select 1 from public.profiles p where p.id = x and p.removed_at is null)) then
    raise exception 'Choose active members';
  end if;
  if r.is_private and exists (select 1 from unnest(v_ids) x where not exists (select 1 from public.profiles p where p.id = x and
       (p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary') or coalesce(p.can_manage_pastoral_cases, false)))) then
    raise exception 'A private prayer request can only be given to the pastoral team';
  end if;

  delete from public.prayer_request_assignees where prayer_request_id = p_request_id and not (user_id = any (v_ids));
  insert into public.prayer_request_assignees (prayer_request_id, user_id, assigned_by)
  select p_request_id, x, auth.uid() from unnest(v_ids) x
  on conflict do nothing;
  perform public._sync_prayer_assigned_to(p_request_id);
end;
$$;
grant execute on function public.set_prayer_assignees(uuid, uuid[]) to authenticated;

-- Requests already given to one person keep that person (no new alert:
-- the trigger is created above, so disable it for the copy).
alter table public.prayer_request_assignees disable trigger notify_prayer_assignee;
insert into public.prayer_request_assignees (prayer_request_id, user_id, assigned_by, assigned_at)
select id, assigned_to, null, coalesce(updated_at, created_at) from public.prayer_requests where assigned_to is not null
on conflict do nothing;
alter table public.prayer_request_assignees enable trigger notify_prayer_assignee;

CREATE OR REPLACE FUNCTION public.notify_prayer_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_dept uuid;
  v_who text;
  v_n integer;
begin
  select id into v_dept from public.departments where key = 'intercession';

  if tg_op = 'INSERT' then
    if new.is_private then
      perform public._notify_many(public._pastor_ids(), 'prayer_request',
        '🙏 Private prayer request / Demande de prière privée',
        'A private prayer request was received. Open the prayer queue to read it. / Une demande privée a été reçue.',
        new.user_id, null, './?panel=prayer-queue');
      return new;
    end if;

    v_who := case when coalesce(new.is_anonymous, false) then 'Anonymous / Anonyme'
                  else coalesce(nullif(trim(new.name), ''), (select full_name from public.profiles where id = new.user_id), 'Someone / Quelqu''un') end;
    v_n := public._notify_many(case when v_dept is null then '{}'::uuid[] else public._dept_prayer_handler_ids(v_dept) end, 'prayer_request',
      '🙏 New prayer request / Nouvelle demande de prière',
      v_who || ': ' || left(coalesce(new.request_text, ''), 160),
      new.user_id, v_dept, './?open=dept-dashboard&dept=intercession&panel=prayer-queue');
    if v_n = 0 then
      perform public._notify_many(public._pastor_ids(), 'prayer_request',
        '🙏 New prayer request / Nouvelle demande de prière',
        v_who || ': ' || left(coalesce(new.request_text, ''), 160),
        new.user_id, null, './?panel=prayer-queue');
    end if;
    return new;
  end if;

  -- "Given to you" alerts now come from prayer_request_assignees (sql/204).
  -- A screen that still sets assigned_to directly: add that person to
  -- the list too (their alert comes from the list's own trigger).
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to then
    insert into public.prayer_request_assignees (prayer_request_id, user_id, assigned_by)
    values (new.id, new.assigned_to, auth.uid()) on conflict do nothing;
  end if;

  if new.status = 'prayed' and old.status is distinct from 'prayed' and new.user_id is not null then
    perform public._notify_many(array[new.user_id], 'request_update',
      '🙏 We prayed for your request / Nous avons prié pour votre demande',
      left(coalesce(new.request_text, ''), 160), new.handled_by, null, null);
  end if;
  return new;
exception when others then
  raise warning 'notify_prayer_request: %', sqlerrm;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.transfer_task(p_kind text, p_id uuid, p_to uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_me uuid := auth.uid();
  r record;
  v_name text;
begin
  if p_to is null or not exists (select 1 from public.profiles where id = p_to and removed_at is null) then
    raise exception 'Choose an active member';
  end if;
  select full_name into v_name from public.profiles where id = v_me;

  if p_kind = 'prayer' then
    select * into r from public.prayer_requests where id = p_id;
    if r.id is null then raise exception 'Not found'; end if;
    if not (r.assigned_to = v_me or public.is_prayer_assignee(p_id) or public.is_pastoral_team()
            or (not r.is_private and not public.is_restricted_prayer_leader()
                and public.can_manage_department((select id from public.departments where key = 'intercession')))) then
      raise exception 'You cannot transfer this prayer request';
    end if;
    if r.is_private and not exists (select 1 from public.profiles p where p.id = p_to and
        (p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary') or coalesce(p.can_manage_pastoral_cases, false))) then
      raise exception 'A private prayer request can only be given to the pastoral team';
    end if;
    -- Several people can hold one request (sql/204): the one passing it
    -- on is replaced by p_to; a handler passing it on just adds p_to.
    delete from public.prayer_request_assignees where prayer_request_id = p_id and user_id = v_me;
    insert into public.prayer_request_assignees (prayer_request_id, user_id, assigned_by) values (p_id, p_to, v_me)
    on conflict do nothing;
    perform public._sync_prayer_assigned_to(p_id);
    if coalesce(trim(p_note), '') <> '' then
      update public.prayer_requests
      set admin_note = concat_ws(E'\n', admin_note, coalesce(v_name, '') || ': ' || trim(p_note))
      where id = p_id;
    end if;

  elsif p_kind = 'guest' then
    if not public._can_handle_guest(p_id) then raise exception 'You cannot transfer this visitor'; end if;
    update public.guest_follow_ups set assigned_to = p_to, assigned_at = now(), updated_at = now() where id = p_id;
    if coalesce(trim(p_note), '') <> '' then
      insert into public.guest_follow_up_notes (guest_follow_up_id, author_id, note) values (p_id, v_me, '➡️ ' || trim(p_note));
    end if;

  elsif p_kind = 'visit' then
    select * into r from public.pastoral_visits where id = p_id;
    if r.id is null then raise exception 'Not found'; end if;
    if not (r.assigned_to = v_me or public.is_pastoral_team()) then raise exception 'You cannot transfer this visit'; end if;
    update public.pastoral_visits set assigned_to = p_to, updated_at = now(),
      notes = case when coalesce(trim(p_note), '') = '' then notes else concat_ws(E'\n', notes, coalesce(v_name, '') || ': ' || trim(p_note)) end
    where id = p_id;

  elsif p_kind = 'urgent' then
    if not (public.can_manage_urgent_prayer_case(p_id) or public.is_urgent_prayer_case_viewer(p_id)) then
      raise exception 'You cannot share this case';
    end if;
    insert into public.urgent_prayer_case_viewers (case_id, user_id, added_by) values (p_id, p_to, v_me)
    on conflict do nothing;

  elsif p_kind = 'assignment' then
    select * into r from public.task_assignments where id = p_id;
    if r.id is null or not (r.assigned_to = v_me or r.assigned_by = v_me) then raise exception 'You cannot transfer this'; end if;
    update public.task_assignments set assigned_to = p_to, assigned_by = v_me, status = 'open', done_at = null,
      note = coalesce(nullif(trim(p_note), ''), note) where id = p_id;

  else
    raise exception 'Unknown kind %', p_kind;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.complete_task(p_kind text, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_kind = 'prayer' then
    update public.prayer_requests set status = 'prayed', handled_by = auth.uid(), handled_at = now()
    where id = p_id and (assigned_to = auth.uid() or public.is_prayer_assignee(p_id) or public.is_pastoral_team());
  elsif p_kind = 'visit' then
    update public.pastoral_visits set status = 'done', visited_on = coalesce(visited_on, current_date), updated_at = now()
    where id = p_id and (assigned_to = auth.uid() or public.is_pastoral_team());
  elsif p_kind = 'guest' then
    if not public._can_handle_guest(p_id) then raise exception 'Not allowed'; end if;
    update public.guest_follow_ups set follow_up_completed_at = now(), follow_up_completed_by = auth.uid(), updated_at = now() where id = p_id;
  elsif p_kind = 'assignment' then
    update public.task_assignments set status = 'done', done_at = now() where id = p_id and assigned_to = auth.uid();
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  if not found then raise exception 'Not allowed'; end if;
end;
$function$
;
