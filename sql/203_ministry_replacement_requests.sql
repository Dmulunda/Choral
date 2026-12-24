-- 203: "Request a replacement" for every ministry, not only the Choir.
-- Works for department shifts (Ushers, Welcoming, Cleaning, Security...),
-- Media & Tech, Ecodim and Preaching (preacher or moderator). The person
-- scheduled asks the whole ministry or one person; whoever accepts takes
-- the place automatically. Leaders are kept informed. Needs 203a.

create table if not exists public.ministry_replacement_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('shift', 'media', 'ecodem', 'preach', 'moderate')),
  assignment_id uuid not null,
  department_id uuid not null references public.departments(id) on delete cascade,
  service_date date not null,
  label text not null,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  target_id uuid references public.profiles(id) on delete set null,
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'claimed', 'refused', 'cancelled')),
  claimed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists ministry_replacement_one_open
  on public.ministry_replacement_requests (kind, assignment_id) where status = 'open';
create index if not exists ministry_replacement_dept_idx
  on public.ministry_replacement_requests (department_id, status, service_date);

alter table public.ministry_replacement_requests enable row level security;

-- Readable by: the person asking, the person asked, any member of the
-- ministry for an open request to everyone, and the ministry's leaders.
-- All writes go through the functions below.
create policy "replacement requests are readable by those concerned" on public.ministry_replacement_requests
  for select using (
    requested_by = auth.uid() or target_id = auth.uid() or claimed_by = auth.uid()
    or public.can_write_department(department_id)
    or (target_id is null and status = 'open' and exists (
          select 1 from public.department_memberships dm
          where dm.user_id = auth.uid() and dm.department_id = ministry_replacement_requests.department_id and dm.status = 'approved')));
grant select on public.ministry_replacement_requests to authenticated;

-- One assignment, whatever its ministry: who, which ministry, when, what.
create or replace function public._ministry_assignment(p_kind text, p_id uuid)
returns table (user_id uuid, department_id uuid, service_date date, label text, status text)
language sql stable
security definer
set search_path to 'public'
as $$
  select a.user_id, s.department_id, s.date, d.name || ' — ' || coalesce(nullif(s.title, ''), 'Service'), a.status
  from public.department_shift_assignments a
  join public.department_shifts s on s.id = a.shift_id
  join public.departments d on d.id = s.department_id
  where p_kind = 'shift' and a.id = p_id
  union all
  select m.user_id, (select id from public.departments where key = 'media_tech'), m.date,
         'Media & Tech — ' || initcap(replace(m.role::text, '_', ' ')), m.status
  from public.media_tech_assignments m where p_kind = 'media' and m.id = p_id
  union all
  select w.user_id, (select id from public.departments where key = 'ecodem'), es.date,
         'Ecodim — ' || coalesce(nullif(es.topic, ''), es.age_group::text), w.status
  from public.ecodem_session_workers w join public.ecodem_sessions es on es.id = w.session_id
  where p_kind = 'ecodem' and w.id = p_id
  union all
  select ps.preacher_id, (select id from public.departments where key = 'preaching'), ps.date,
         'Preaching / Prédication — ' || coalesce(nullif(ps.sermon_theme, ''), 'Service'), 'approved'
  from public.preaching_schedule ps where p_kind = 'preach' and ps.id = p_id
  union all
  select ps.moderator_id, (select id from public.departments where key = 'preaching'), ps.date,
         'Moderator / Modérateur — ' || coalesce(nullif(ps.sermon_theme, ''), 'Service'), coalesce(ps.moderator_status, 'approved')
  from public.preaching_schedule ps where p_kind = 'moderate' and ps.id = p_id;
$$;
revoke all on function public._ministry_assignment(text, uuid) from public, anon, authenticated;

-- My upcoming assignments in one ministry, with any open request.
create or replace function public.my_ministry_assignments(p_department_id uuid)
returns table (kind text, assignment_id uuid, service_date date, label text, status text, open_request_id uuid, open_target_id uuid)
language sql stable
security definer
set search_path to 'public'
as $$
  with mine as (
    select 'shift'::text k, a.id from public.department_shift_assignments a
      join public.department_shifts s on s.id = a.shift_id
      where a.user_id = auth.uid() and s.department_id = p_department_id
    union all
    select 'media', m.id from public.media_tech_assignments m
      where m.user_id = auth.uid() and p_department_id = (select id from public.departments where key = 'media_tech')
    union all
    select 'ecodem', w.id from public.ecodem_session_workers w
      where w.user_id = auth.uid() and p_department_id = (select id from public.departments where key = 'ecodem')
    union all
    select 'preach', ps.id from public.preaching_schedule ps
      where ps.preacher_id = auth.uid() and p_department_id = (select id from public.departments where key = 'preaching')
    union all
    select 'moderate', ps.id from public.preaching_schedule ps
      where ps.moderator_id = auth.uid() and p_department_id = (select id from public.departments where key = 'preaching')
  )
  select mine.k, mine.id, i.service_date, i.label, i.status, r.id, r.target_id
  from mine
  cross join lateral public._ministry_assignment(mine.k, mine.id) i
  left join public.ministry_replacement_requests r on r.kind = mine.k and r.assignment_id = mine.id and r.status = 'open'
  where i.service_date >= (now() at time zone 'America/Toronto')::date and i.status in ('approved', 'pending')
  order by i.service_date;
$$;
grant execute on function public.my_ministry_assignments(uuid) to authenticated;

-- People who can be asked: approved members of the ministry, minus me.
create or replace function public.ministry_replacement_candidates(p_department_id uuid)
returns table (id uuid, full_name text)
language sql stable
security definer
set search_path to 'public'
as $$
  select p.id, p.full_name from public.department_memberships dm
  join public.profiles p on p.id = dm.user_id and p.removed_at is null
  where dm.department_id = p_department_id and dm.status = 'approved' and dm.user_id <> auth.uid()
    and exists (select 1 from public.department_memberships me
                where me.user_id = auth.uid() and me.department_id = p_department_id and me.status = 'approved')
  order by p.full_name;
$$;
grant execute on function public.ministry_replacement_candidates(uuid) to authenticated;

create or replace function public.request_ministry_replacement(p_kind text, p_assignment_id uuid, p_target uuid default null, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  a record;
  v_id uuid;
  v_name text;
  v_recipients uuid[];
  v_link text;
  v_when text;
begin
  select * into a from public._ministry_assignment(p_kind, p_assignment_id);
  if a.user_id is null or a.user_id <> auth.uid() then raise exception 'This is not your assignment'; end if;
  if a.service_date < (now() at time zone 'America/Toronto')::date then raise exception 'This service has already passed'; end if;
  if a.status = 'declined' then raise exception 'You already declined this assignment'; end if;
  if p_target is not null and not exists (
       select 1 from public.department_memberships dm join public.profiles p on p.id = dm.user_id and p.removed_at is null
       where dm.user_id = p_target and dm.department_id = a.department_id and dm.status = 'approved') then
    raise exception 'Choose someone from this ministry';
  end if;
  if p_target = auth.uid() then raise exception 'Choose someone else'; end if;

  insert into public.ministry_replacement_requests (kind, assignment_id, department_id, service_date, label, requested_by, target_id, note)
  values (p_kind, p_assignment_id, a.department_id, a.service_date, a.label, auth.uid(), p_target, nullif(trim(p_note), ''))
  returning id into v_id;

  select full_name into v_name from public.profiles where id = auth.uid();
  v_link := public.notification_dept_link(a.department_id, a.service_date, null);
  v_when := to_char(a.service_date, 'DD/MM/YYYY');

  v_recipients := case when p_target is not null then array[p_target]
    else (select coalesce(array_agg(dm.user_id), '{}') from public.department_memberships dm
          where dm.department_id = a.department_id and dm.status = 'approved' and dm.user_id <> auth.uid()) end;

  perform public._notify_many(v_recipients, 'replacement_request',
    '🔁 ' || coalesce(v_name, 'Someone') || ' needs a replacement / cherche un remplaçant',
    a.label || ' — ' || v_when || coalesce(E'\n' || nullif(trim(p_note), ''), '')
      || E'\nOpen the schedule and tap "I''ll replace" / Ouvrez le programme et touchez « Je remplace ».',
    auth.uid(), a.department_id, v_link);

  -- Leaders are kept informed (when they were not already told above).
  perform public._notify_many(
    (select coalesce(array_agg(x), '{}') from unnest(public._dept_leader_ids(a.department_id, true)) x where not (x = any (v_recipients))),
    'replacement_request',
    '🔁 ' || coalesce(v_name, 'Someone') || ' asked for a replacement / a demandé un remplaçant',
    a.label || ' — ' || v_when || case when p_target is not null
      then E'\nAsked / Demandé à : ' || coalesce((select full_name from public.profiles where id = p_target), '?') else '' end,
    auth.uid(), a.department_id, v_link);

  return v_id;
end;
$$;
grant execute on function public.request_ministry_replacement(text, uuid, uuid, text) to authenticated;

create or replace function public.claim_ministry_replacement(p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r public.ministry_replacement_requests;
  v_me uuid := auth.uid();
  v_name text;
  v_n integer;
begin
  select * into r from public.ministry_replacement_requests where id = p_id for update;
  if r.id is null or r.status <> 'open' then raise exception 'This request is no longer open'; end if;
  if r.requested_by = v_me then raise exception 'This is your own request'; end if;
  if r.target_id is not null and r.target_id <> v_me then raise exception 'This request was sent to someone else'; end if;
  if not exists (select 1 from public.department_memberships dm
                 where dm.user_id = v_me and dm.department_id = r.department_id and dm.status = 'approved') then
    raise exception 'Only members of this ministry can replace';
  end if;

  if r.kind = 'shift' then
    if exists (select 1 from public.department_shift_assignments x
               where x.shift_id = (select shift_id from public.department_shift_assignments where id = r.assignment_id) and x.user_id = v_me) then
      raise exception 'You are already on this service';
    end if;
    update public.department_shift_assignments set user_id = v_me, status = 'approved', reason = null, working_department_id = null
    where id = r.assignment_id and user_id = r.requested_by;
  elsif r.kind = 'media' then
    if exists (select 1 from public.media_tech_assignments x join public.media_tech_assignments m on m.id = r.assignment_id
               where x.date = m.date and x.role = m.role and x.user_id = v_me) then
      raise exception 'You are already on this service';
    end if;
    update public.media_tech_assignments set user_id = v_me, status = 'approved', reason = null, working_department_id = null
    where id = r.assignment_id and user_id = r.requested_by;
  elsif r.kind = 'ecodem' then
    if exists (select 1 from public.ecodem_session_workers x
               where x.session_id = (select session_id from public.ecodem_session_workers where id = r.assignment_id) and x.user_id = v_me) then
      raise exception 'You are already on this service';
    end if;
    update public.ecodem_session_workers set user_id = v_me, status = 'approved', reason = null, working_department_id = null
    where id = r.assignment_id and user_id = r.requested_by;
  elsif r.kind = 'preach' then
    update public.preaching_schedule set preacher_id = v_me where id = r.assignment_id and preacher_id = r.requested_by;
  elsif r.kind = 'moderate' then
    update public.preaching_schedule set moderator_id = v_me, moderator_status = 'approved', moderator_reason = null, moderator_working_department_id = null
    where id = r.assignment_id and moderator_id = r.requested_by;
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    update public.ministry_replacement_requests set status = 'cancelled', resolved_at = now() where id = p_id;
    raise exception 'This assignment has changed in the meantime';
  end if;

  update public.ministry_replacement_requests set status = 'claimed', claimed_by = v_me, resolved_at = now() where id = p_id;
  select full_name into v_name from public.profiles where id = v_me;

  perform public._notify_many(array[r.requested_by], 'replacement_response',
    '✅ ' || coalesce(v_name, 'Someone') || ' will replace you / vous remplace',
    r.label || ' — ' || to_char(r.service_date, 'DD/MM/YYYY'),
    v_me, r.department_id, public.notification_dept_link(r.department_id, r.service_date, null));
  perform public._notify_many(public._dept_leader_ids(r.department_id, true), 'replacement_response',
    '🔁 ' || coalesce(v_name, 'Someone') || ' replaces ' || coalesce((select full_name from public.profiles where id = r.requested_by), '?')
      || ' / remplace',
    r.label || ' — ' || to_char(r.service_date, 'DD/MM/YYYY'),
    v_me, r.department_id, public.notification_dept_link(r.department_id, r.service_date, null));
end;
$$;
grant execute on function public.claim_ministry_replacement(uuid) to authenticated;

create or replace function public.answer_ministry_replacement(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  r public.ministry_replacement_requests;
  v_name text;
begin
  select * into r from public.ministry_replacement_requests where id = p_id for update;
  if r.id is null or r.status <> 'open' then raise exception 'This request is no longer open'; end if;

  if p_action = 'cancel' then
    if r.requested_by <> auth.uid() and not public.can_write_department(r.department_id) then raise exception 'Not allowed'; end if;
    update public.ministry_replacement_requests set status = 'cancelled', resolved_at = now() where id = p_id;
  elsif p_action = 'refuse' then
    if r.target_id is distinct from auth.uid() then raise exception 'Not allowed'; end if;
    update public.ministry_replacement_requests set status = 'refused', resolved_at = now() where id = p_id;
    select full_name into v_name from public.profiles where id = auth.uid();
    perform public._notify_many(array[r.requested_by], 'replacement_response',
      '❌ ' || coalesce(v_name, 'Someone') || ' can''t replace you / ne peut pas vous remplacer',
      r.label || ' — ' || to_char(r.service_date, 'DD/MM/YYYY') || E'\nAsk someone else or the whole ministry. / Demandez à quelqu''un d''autre.',
      auth.uid(), r.department_id, public.notification_dept_link(r.department_id, r.service_date, null));
  else
    raise exception 'Unknown action';
  end if;
end;
$$;
grant execute on function public.answer_ministry_replacement(uuid, text) to authenticated;
