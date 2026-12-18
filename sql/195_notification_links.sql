-- 195: notifications say WHERE to look and open it when tapped.
-- Each notification can carry the department it is about and a link
-- (./?open=<tab>&dept=<key>&date=<day>&focus=<id>) that the app opens
-- from the Notifications list and from a phone alert (send-push).
-- Needs 195a (schedule_posted / schedule_changed types).

alter table public.notifications
  add column if not exists link text,
  add column if not exists department_id uuid references public.departments(id) on delete set null;

-- Link to a department's schedule, optionally on a day / one item.
create or replace function public.notification_dept_link(p_dept uuid, p_date date default null, p_focus uuid default null)
returns text
language sql stable
set search_path to 'public'
as $$
  select case when d.key = 'choir' then './?open=scheduling&dept=choir'
              else './?open=dept-scheduling&dept=' || d.key end
         || coalesce('&date=' || p_date::text, '')
         || coalesce('&focus=' || p_focus::text, '')
  from public.departments d where d.id = p_dept;
$$;

-- Fills department + link on every new notification that doesn't set
-- them itself, so older functions (absence, conflicts, replacements)
-- get them too without being rewritten.
create or replace function public.fill_notification_context()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_date date;
  v_match text;
begin
  -- An absence / conflict about a member: the department the recipient
  -- leads (or serves in) together with that member.
  if new.department_id is null and new.type = 'absence' and new.source_user_id is not null then
    select dm2.department_id into new.department_id
    from public.department_memberships dm1
    join public.department_memberships dm2 on dm2.department_id = dm1.department_id
    where dm1.user_id = new.source_user_id and dm1.status = 'approved'
      and dm2.user_id = new.recipient_id and dm2.status = 'approved'
    order by (dm2.role in ('admin', 'secretary')) desc
    limit 1;
  end if;

  if new.link is null and new.department_id is not null then
    v_match := substring(coalesce(new.title, '') || ' ' || coalesce(new.body, '') from '\d{4}-\d{2}-\d{2}');
    begin
      v_date := v_match::date;
    exception when others then
      v_date := null;
    end;
    new.link := public.notification_dept_link(new.department_id, v_date, null);
  end if;

  if new.link is null then
    new.link := case new.type
      when 'live_started' then './live.html'
      when 'event_reminder' then './?open=events'
      when 'tax_receipt_request' then './?open=budget'
      when 'course_announcement' then './?open=training'
      when 'pastoral_visit' then './?open=visits'
      when 'message_request' then './?chat=requests'
      when 'meeting_invite' then './?chat=meetings'
      when 'meeting_starting' then './?chat=meetings'
      when 'business_message' then './?open=site-admin'
      else null end;
  end if;
  return new;
end;
$$;

drop trigger if exists fill_notification_context on public.notifications;
create trigger fill_notification_context
  before insert on public.notifications
  for each row execute function public.fill_notification_context();

-- Being put on a department schedule: department + that exact item.
create or replace function public.notify_shift_assignment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_dept_id uuid;
  v_dept_name text;
  v_shift_title text;
  v_shift_date date;
begin
  select d.id, d.name, s.title, s.date into v_dept_id, v_dept_name, v_shift_title, v_shift_date
  from public.department_shifts s
  join public.departments d on d.id = s.department_id
  where s.id = new.shift_id;

  if v_dept_name is null then return new; end if;

  insert into public.notifications (recipient_id, type, title, body, source_user_id, department_id, link)
  values (
    new.user_id, 'shift_assigned',
    v_dept_name || ': ' || v_shift_title,
    to_char(v_shift_date, 'FMDay, FMMonth FMDDth'),
    null, v_dept_id, public.notification_dept_link(v_dept_id, v_shift_date, new.shift_id)
  );
  return new;
end;
$function$;

-- A scheduled program was edited (date, title or notes): tell everyone
-- on it, naming the department and what changed.
create or replace function public.notify_shift_changed()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_dept_name text;
  v_what text;
begin
  if new.date is not distinct from old.date and new.title is not distinct from old.title
     and new.notes is not distinct from old.notes then
    return new;
  end if;
  if new.date < (now() at time zone 'America/Toronto')::date then return new; end if;

  select name into v_dept_name from public.departments where id = new.department_id;

  v_what := case
    when new.date is distinct from old.date
      then 'Date: ' || old.date::text || ' → ' || new.date::text
    when new.title is distinct from old.title
      then coalesce(old.title, '') || ' → ' || coalesce(new.title, '')
    else 'Details updated / Détails mis à jour' end;

  insert into public.notifications (recipient_id, type, title, body, source_user_id, department_id, link)
  select distinct dsa.user_id, 'schedule_changed'::public.notification_type,
         coalesce(v_dept_name, '') || ' · Program changed / Programme modifié',
         coalesce(nullif(new.title, ''), 'Service') || ' — ' || new.date::text || E'\n' || v_what,
         auth.uid(), new.department_id,
         public.notification_dept_link(new.department_id, new.date, new.id)
  from public.department_shift_assignments dsa
  join public.profiles p on p.id = dsa.user_id and p.removed_at is null
  where dsa.shift_id = new.id and dsa.status in ('approved', 'pending')
    and dsa.user_id is distinct from auth.uid();
  return new;
exception when others then
  -- An alert must never block saving the program itself.
  raise warning 'notify_shift_changed: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_shift_changed on public.department_shifts;
create trigger notify_shift_changed
  after update of date, title, notes on public.department_shifts
  for each row execute function public.notify_shift_changed();

-- Reminders (2 days before + same day) now carry the department and
-- open the exact item.
create or replace function public.send_due_reminders()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_count integer := 0;
  v_n integer;
begin
  -- 1) Everything people are scheduled on: 2 days before and the same day.
  with depts as (
    select key, id from public.departments
  ), base as (
    select 'shift'::text as k, dsa.id as ref_id, dsa.user_id, ds.date,
           d.name || ' — ' || coalesce(nullif(ds.title, ''), 'Service') as label,
           'You serve'::text as en, 'Vous servez'::text as fr, dsa.status = 'pending' as pending,
           d.id as dept_id, ds.id as focus_id
    from public.department_shift_assignments dsa
    join public.department_shifts ds on ds.id = dsa.shift_id
    join public.departments d on d.id = ds.department_id
    where dsa.status in ('approved', 'pending')
    union all
    select 'choir', r.id, r.singer_id, sp.date,
           'Choir / Chorale — ' || coalesce(nullif(sp.title, ''), 'Service'),
           'You sing', 'Vous chantez', r.status::text = 'pending',
           (select id from depts where key = 'choir'), sp.id
    from public.service_rsvps r
    join public.service_plans sp on sp.id = r.service_plan_id
    where r.status::text in ('approved', 'pending')
    union all
    select 'media', m.id, m.user_id, m.date,
           'Media & Tech — ' || initcap(replace(m.role::text, '_', ' ')),
           'You serve', 'Vous servez', m.status = 'pending',
           (select id from depts where key = 'media_tech'), null::uuid
    from public.media_tech_assignments m
    where m.status in ('approved', 'pending')
    union all
    select 'ecodem', w.id, w.user_id, s.date,
           'Ecodim — ' || coalesce(nullif(s.topic, ''), s.age_group::text),
           'You teach', 'Vous enseignez', w.status = 'pending',
           (select id from depts where key = 'ecodem'), s.id
    from public.ecodem_session_workers w
    join public.ecodem_sessions s on s.id = w.session_id
    where w.status in ('approved', 'pending')
    union all
    select 'preach', ps.id, ps.preacher_id, ps.date,
           'Preaching / Prédication — ' || coalesce(nullif(ps.sermon_theme, ''), 'Service'),
           'You preach', 'Vous prêchez', false,
           (select id from depts where key = 'preaching'), ps.id
    from public.preaching_schedule ps
    where ps.preacher_id is not null
    union all
    select 'moderate', ps.id, ps.moderator_id, ps.date,
           'Moderator / Modérateur — ' || coalesce(nullif(ps.sermon_theme, ''), 'Service'),
           'You lead the service', 'Vous modérez le culte', ps.moderator_status = 'pending',
           (select id from depts where key = 'preaching'), ps.id
    from public.preaching_schedule ps
    where ps.moderator_id is not null and coalesce(ps.moderator_status, 'approved') in ('approved', 'pending')
  ), due as (
    select b.*, (b.date = v_today) as is_today,
           case when b.date = v_today then b.k || '_today' else b.k end as log_kind
    from base b
    join public.profiles p on p.id = b.user_id and p.removed_at is null
    where b.date in (v_today, v_today + 2)
  ), logged as (
    insert into public.reminder_log (kind, ref_id, user_id)
    select log_kind, ref_id, user_id from due
    on conflict do nothing
    returning kind, ref_id, user_id
  )
  insert into public.notifications (recipient_id, type, title, body, source_user_id, department_id, link)
  select due.user_id, 'serve_reminder',
         '⏰ ' || case when due.is_today then 'Today / Aujourd''hui — ' else '' end || due.label,
         case when due.is_today
              then due.en || ' today / ' || due.fr || ' aujourd''hui'
              else due.en || ' on ' || to_char(due.date, 'FMDay, FMMonth FMDD')
                   || ' / ' || due.fr || ' le ' || to_char(due.date, 'DD/MM/YYYY')
         end
         || case when due.pending then ' — Please confirm in the app / Veuillez confirmer dans l''application' else '' end,
         null, due.dept_id,
         case when due.dept_id is not null then public.notification_dept_link(due.dept_id, due.date, due.focus_id) end
  from due join logged on logged.kind = due.log_kind and logged.ref_id = due.ref_id and logged.user_id = due.user_id;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 2) Confirmed pastor meetings tomorrow (unchanged).
  with meetings as (
    select m.id, m.meeting_date, m.meeting_start_time, m.meeting_type, m.meeting_link,
           m.user_id, m.pastor_id,
           coalesce(member.full_name, m.contact_name, 'a member') as member_name,
           coalesce(pastor.full_name, 'the pastor') as pastor_name
    from public.pastor_meeting_requests m
    left join public.profiles member on member.id = m.user_id
    left join public.profiles pastor on pastor.id = m.pastor_id
    where m.status = 'confirmed' and m.meeting_date = v_today + 1
  ), due as (
    select id as ref_id, user_id, meeting_date, meeting_start_time, meeting_type, meeting_link, pastor_name as other_name from meetings where user_id is not null
    union all
    select id, pastor_id, meeting_date, meeting_start_time, meeting_type, meeting_link, member_name from meetings where pastor_id is not null
  ), logged as (
    insert into public.reminder_log (kind, ref_id, user_id)
    select 'meeting', ref_id, user_id from due
    on conflict do nothing
    returning ref_id, user_id
  )
  insert into public.notifications (recipient_id, type, title, body, source_user_id)
  select due.user_id, 'meeting_reminder',
         '⏰ Meeting with ' || due.other_name || ' / Rencontre avec ' || due.other_name,
         'Tomorrow / Demain ' || coalesce(to_char(due.meeting_start_time, 'HH24:MI'), '')
           || case when due.meeting_type = 'online' and due.meeting_link is not null then ' — ' || due.meeting_link else '' end,
         null
  from due join logged on logged.ref_id = due.ref_id and logged.user_id = due.user_id;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- 3) Events tomorrow, for registered members with an account (unchanged).
  with due as (
    select er.id as ref_id, er.user_id, e.title, e.start_at, e.location
    from public.event_registrations er
    join public.events e on e.id = er.event_id
    where er.user_id is not null and er.status = 'confirmed'
      and e.status = 'active' and (e.start_at at time zone 'America/Toronto')::date = v_today + 1
  ), logged as (
    insert into public.reminder_log (kind, ref_id, user_id)
    select 'event', ref_id, user_id from due
    on conflict do nothing
    returning ref_id, user_id
  )
  insert into public.notifications (recipient_id, type, title, body, source_user_id)
  select due.user_id, 'event_reminder', '⏰ ' || due.title,
         'Tomorrow / Demain ' || to_char(due.start_at at time zone 'America/Toronto', 'HH24:MI')
           || coalesce(' — ' || nullif(due.location, ''), ''),
         null
  from due join logged on logged.ref_id = due.ref_id and logged.user_id = due.user_id;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  return v_count;
end;
$function$;
