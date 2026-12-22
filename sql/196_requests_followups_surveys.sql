-- 196: (1) every request notifies whoever handles it, and the requester
-- hears back; (2) newcomer follow-up gets an owner, a contact log and
-- automatic reminders/escalation; (3) anonymous surveys per department
-- or church-wide. Needs 195 (notifications.link/department_id) and 196a.

-- ===================================================================
-- Shared helpers (not callable from the app)
-- ===================================================================

create or replace function public._notify_many(
  p_recipients uuid[], p_type public.notification_type, p_title text, p_body text,
  p_source uuid, p_dept uuid, p_link text)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_n integer;
begin
  insert into public.notifications (recipient_id, type, title, body, source_user_id, department_id, link)
  select distinct r, p_type, left(p_title, 300), left(p_body, 1000), p_source, p_dept, p_link
  from unnest(coalesce(p_recipients, '{}'::uuid[])) as r
  join public.profiles p on p.id = r and p.removed_at is null
  where r is distinct from p_source and p_title is not null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Approved admins (and optionally secretaries) of one department.
create or replace function public._dept_leader_ids(p_dept uuid, p_with_secretary boolean default true)
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(array_agg(distinct dm.user_id), '{}')
  from public.department_memberships dm
  join public.profiles p on p.id = dm.user_id and p.removed_at is null
  where dm.department_id = p_dept and dm.status = 'approved'
    and (dm.role = 'admin' or (p_with_secretary and dm.role = 'secretary'));
$$;

-- Pastors (+ people allowed to handle pastoral cases); Super Admins if none.
create or replace function public._pastor_ids()
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    (select array_agg(id) from public.profiles
      where removed_at is null and (global_role::text = 'pastor_admin' or coalesce(can_manage_pastoral_cases, false))),
    (select array_agg(id) from public.profiles where removed_at is null and global_role::text = 'super_admin'),
    '{}');
$$;

-- Whole pastoral team (Super Admin, Pastor Admin, Church Secretary, pastoral-case handlers).
create or replace function public._pastoral_team_ids()
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(array_agg(id), '{}') from public.profiles
  where removed_at is null
    and (global_role::text in ('super_admin', 'pastor_admin', 'church_secretary') or coalesce(can_manage_pastoral_cases, false));
$$;

create or replace function public._dept_dashboard_link(p_dept uuid, p_panel text default null, p_focus uuid default null)
returns text
language sql stable
set search_path to 'public'
as $$
  -- Choir's join approvals live on its Members tab.
  select case when d.key = 'choir' and p_panel = 'approvals' then './?open=members&dept=choir'
              when d.key = 'choir' then './?open=dashboard&dept=choir'
              else './?open=dept-dashboard&dept=' || d.key end
         || coalesce('&panel=' || p_panel, '') || coalesce('&focus=' || p_focus::text, '')
  from public.departments d where d.id = p_dept;
$$;

revoke all on function public._notify_many(uuid[], public.notification_type, text, text, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public._dept_leader_ids(uuid, boolean) from public, anon, authenticated;
revoke all on function public._pastor_ids() from public, anon, authenticated;
revoke all on function public._pastoral_team_ids() from public, anon, authenticated;

-- ===================================================================
-- (1) Requests → the person in charge, decisions → the requester
-- ===================================================================

-- Prayer requests: Intercession admins/secretaries; private ones only to
-- the pastors, without the text.
create or replace function public.notify_prayer_request()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_dept uuid;
  v_who text;
  v_leaders uuid[];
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
    v_leaders := case when v_dept is null then '{}'::uuid[] else public._dept_leader_ids(v_dept, true) end;
    v_n := public._notify_many(v_leaders, 'prayer_request',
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

  -- Assigned to someone.
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to then
    perform public._notify_many(array[new.assigned_to], 'prayer_request',
      '🙏 A prayer request was assigned to you / Une demande vous a été confiée',
      case when new.is_private then 'Private request / Demande privée' else left(coalesce(new.request_text, ''), 160) end,
      auth.uid(), case when new.is_private then null else v_dept end,
      case when new.is_private then './?panel=prayer-queue' else './?open=dept-dashboard&dept=intercession&panel=prayer-queue' end);
  end if;

  -- Prayed for: tell the member who asked.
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
$$;

drop trigger if exists notify_prayer_request on public.prayer_requests;
create trigger notify_prayer_request
  after insert or update of assigned_to, status on public.prayer_requests
  for each row execute function public.notify_prayer_request();

-- Asking to join a department: that department's admins (church admins
-- if it has none). Approved / refused: the person who asked.
create or replace function public.notify_join_request()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_dept record;
  v_name text;
  v_n integer;
begin
  select id, key, name into v_dept from public.departments where id = new.department_id;
  if v_dept.id is null then return new; end if;
  select full_name into v_name from public.profiles where id = new.user_id;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' then return new; end if;
    v_n := public._notify_many(public._dept_leader_ids(v_dept.id, false), 'join_request',
      '👋 ' || coalesce(v_name, 'Someone') || ' wants to join ' || v_dept.name || ' / veut rejoindre ' || v_dept.name,
      'Approve or refuse the request on the department dashboard. / Acceptez ou refusez la demande sur le tableau de bord.',
      new.user_id, v_dept.id, public._dept_dashboard_link(v_dept.id, 'approvals'));
    if v_n = 0 then
      perform public._notify_many(
        (select coalesce(array_agg(id), '{}') from public.profiles where removed_at is null and global_role::text in ('super_admin', 'church_secretary')),
        'join_request',
        '👋 ' || coalesce(v_name, 'Someone') || ' wants to join ' || v_dept.name || ' / veut rejoindre ' || v_dept.name,
        v_dept.name || ' has no admin to approve it. / ' || v_dept.name || ' n''a pas d''admin pour l''approuver.',
        new.user_id, v_dept.id, public._dept_dashboard_link(v_dept.id, 'approvals'));
    end if;
    return new;
  end if;

  if old.status = 'pending' and new.status = 'approved' then
    perform public._notify_many(array[new.user_id], 'request_update',
      '✅ Welcome to ' || v_dept.name || ' / Bienvenue dans ' || v_dept.name,
      'Your request to join was accepted. / Votre demande a été acceptée.',
      auth.uid(), v_dept.id, public._dept_dashboard_link(v_dept.id));
  elsif old.status = 'pending' and new.status = 'rejected' then
    perform public._notify_many(array[new.user_id], 'request_update',
      v_dept.name || ': request not accepted / demande non acceptée',
      'Your request to join was not accepted. Speak with the department leader for more details. / Parlez au responsable pour plus de détails.',
      auth.uid(), v_dept.id, null);
  end if;
  return new;
exception when others then
  raise warning 'notify_join_request: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_join_request on public.department_memberships;
create trigger notify_join_request
  after insert or update of status on public.department_memberships
  for each row execute function public.notify_join_request();

-- Budget and reimbursement requests: the finance team; decisions: the requester.
create or replace function public.notify_finance_request()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_is_budget boolean := tg_table_name = 'budget_requests';
  v_dept_id uuid;
  v_dept_name text;
  v_by uuid;
  v_name text;
  v_amount numeric;
  v_what text;
  v_kind_en text;
  v_kind_fr text;
  v_link text;
begin
  if v_is_budget then
    v_dept_id := new.requesting_department_id; v_by := new.requested_by; v_amount := new.amount;
    v_what := coalesce(nullif(new.title, ''), left(coalesce(new.description, ''), 80));
    v_kind_en := 'Budget request'; v_kind_fr := 'Demande de budget';
    v_link := './?open=budget&panel=fund-requests';
  else
    v_dept_id := new.department_id; v_by := new.requested_by; v_amount := new.amount;
    v_what := left(coalesce(new.note, ''), 80);
    v_kind_en := 'Reimbursement'; v_kind_fr := 'Remboursement';
    v_link := './?open=budget&panel=reimbursements';
  end if;
  select name into v_dept_name from public.departments where id = v_dept_id;
  select full_name into v_name from public.profiles where id = v_by;

  if tg_op = 'INSERT' then
    perform public._notify_many(array(select public.finance_team_ids()), 'finance_request',
      '💰 ' || v_kind_en || ' / ' || v_kind_fr || coalesce(' — ' || v_dept_name, ''),
      coalesce(v_name, '?') || ' · ' || to_char(v_amount, 'FM999G999G990D00') || ' $' || coalesce(' · ' || nullif(v_what, ''), ''),
      v_by, v_dept_id, v_link);
    return new;
  end if;

  if new.status::text is distinct from old.status::text and new.status::text in ('approved', 'rejected') then
    perform public._notify_many(array[v_by], 'request_update',
      case when new.status::text = 'approved'
           then '✅ ' || v_kind_en || ' approved / ' || v_kind_fr || ' approuvé(e)'
           else '❌ ' || v_kind_en || ' refused / ' || v_kind_fr || ' refusé(e)' end,
      to_char(v_amount, 'FM999G999G990D00') || ' $' || coalesce(' · ' || nullif(v_what, ''), '')
        || coalesce(E'\n' || nullif(new.review_note, ''), ''),
      new.resolved_by, v_dept_id, './?open=budget');
  end if;
  return new;
exception when others then
  raise warning 'notify_finance_request: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_finance_request on public.budget_requests;
create trigger notify_finance_request
  after insert or update of status on public.budget_requests
  for each row execute function public.notify_finance_request();
drop trigger if exists notify_finance_request on public.reimbursement_requests;
create trigger notify_finance_request
  after insert or update of status on public.reimbursement_requests
  for each row execute function public.notify_finance_request();

-- "I'd like to meet a pastor" (no time slot picked; booked slots already
-- notify through submit_pastor_meeting_booking).
create or replace function public.notify_pastor_meeting_request()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_name text;
begin
  if new.availability_id is not null or new.status <> 'pending' then return new; end if;
  select coalesce(full_name, new.contact_name) into v_name from public.profiles where id = new.user_id;
  perform public._notify_many(
    case when new.pastor_id is not null then array[new.pastor_id] else public._pastor_ids() end,
    'pastor_meeting_booked',
    '🗓 ' || coalesce(v_name, new.contact_name, 'Someone') || ' would like to meet / souhaite une rencontre',
    left(coalesce(new.note, ''), 200), new.user_id, null, './?panel=pastor-meetings');
  return new;
exception when others then
  raise warning 'notify_pastor_meeting_request: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_pastor_meeting_request on public.pastor_meeting_requests;
create trigger notify_pastor_meeting_request
  after insert on public.pastor_meeting_requests
  for each row execute function public.notify_pastor_meeting_request();

-- An urgent prayer case shared with someone.
create or replace function public.notify_urgent_case_viewer()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_case record;
begin
  select person_name, need_description into v_case from public.urgent_prayer_cases where id = new.case_id;
  perform public._notify_many(array[new.user_id], 'prayer_request',
    '🚨 Urgent prayer case shared with you / Cas de prière urgent',
    coalesce(v_case.person_name, '') || coalesce(': ' || left(v_case.need_description, 160), ''),
    new.added_by, null, null);
  return new;
exception when others then
  raise warning 'notify_urgent_case_viewer: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_urgent_case_viewer on public.urgent_prayer_case_viewers;
create trigger notify_urgent_case_viewer
  after insert on public.urgent_prayer_case_viewers
  for each row execute function public.notify_urgent_case_viewer();

-- ===================================================================
-- (2) Newcomer follow-up: owner, contact log, reminders, escalation
-- ===================================================================

alter table public.guest_follow_ups
  add column if not exists assigned_to uuid references public.profiles(id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists last_contact_at timestamptz,
  add column if not exists contact_count integer not null default 0;

alter table public.guest_follow_up_notes
  add column if not exists method text check (method in ('call', 'text', 'whatsapp', 'visit', 'email', 'in_person')),
  add column if not exists outcome text check (outcome in ('reached', 'no_answer', 'left_message', 'wrong_number'));

create index if not exists guest_follow_ups_assigned_to_idx on public.guest_follow_ups (assigned_to) where removed_at is null;

-- The person in charge can see and update the case and its notes, even
-- when they're not a department admin.
drop policy if exists "guest follow-ups are readable by the person in charge" on public.guest_follow_ups;
create policy "guest follow-ups are readable by the person in charge" on public.guest_follow_ups
  for select using (assigned_to = auth.uid());
drop policy if exists "guest follow-ups are updated by the person in charge" on public.guest_follow_ups;
create policy "guest follow-ups are updated by the person in charge" on public.guest_follow_ups
  for update using (assigned_to = auth.uid()) with check (assigned_to = auth.uid() or assigned_to is null);
drop policy if exists "guest follow-up notes are readable by the person in charge" on public.guest_follow_up_notes;
create policy "guest follow-up notes are readable by the person in charge" on public.guest_follow_up_notes
  for select using (exists (select 1 from public.guest_follow_ups g where g.id = guest_follow_up_id and g.assigned_to = auth.uid()));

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
      or (g.assigned_department_id is not null and public.can_write_department(g.assigned_department_id))
      or (g.assigned_department_id is not null and public.can_manage_department(g.assigned_department_id))
      or g.assigned_to = auth.uid()));
$$;

-- Notes: the person in charge can add them too.
create or replace function public.add_guest_follow_up_note(p_guest_follow_up_id uuid, p_note text)
returns public.guest_follow_up_notes
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row public.guest_follow_up_notes;
begin
  if not exists (select 1 from public.guest_follow_ups where id = p_guest_follow_up_id) then
    raise exception 'Case not found';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Note cannot be empty';
  end if;
  if not public._can_handle_guest(p_guest_follow_up_id) then
    raise exception 'You do not currently hold this case';
  end if;

  insert into public.guest_follow_up_notes (guest_follow_up_id, author_id, note)
  values (p_guest_follow_up_id, auth.uid(), trim(p_note))
  returning * into v_row;
  return v_row;
end;
$function$;

-- "I called / texted / visited them": one tap logs the contact, moves a
-- reached newcomer to Contacted, and makes the caller the person in
-- charge if nobody was.
create or replace function public.log_guest_contact(p_id uuid, p_method text, p_outcome text, p_note text default null)
returns public.guest_follow_up_notes
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.guest_follow_up_notes;
  v_label text;
begin
  if not public._can_handle_guest(p_id) then
    raise exception 'You do not currently hold this case';
  end if;
  if p_method not in ('call', 'text', 'whatsapp', 'visit', 'email', 'in_person') then raise exception 'Unknown contact method'; end if;
  if p_outcome not in ('reached', 'no_answer', 'left_message', 'wrong_number') then raise exception 'Unknown outcome'; end if;

  v_label := case p_method when 'call' then '📞' when 'text' then '💬' when 'whatsapp' then '🟢' when 'visit' then '🏠'
                           when 'email' then '✉️' else '🤝' end;
  insert into public.guest_follow_up_notes (guest_follow_up_id, author_id, note, method, outcome)
  values (p_id, auth.uid(), coalesce(nullif(trim(p_note), ''), v_label), p_method, p_outcome)
  returning * into v_row;

  update public.guest_follow_ups
  set last_contact_at = now(),
      contact_count = contact_count + 1,
      status = case when p_outcome = 'reached' and status = 'new_guest' then 'contacted'::public.guest_follow_up_status else status end,
      assigned_to = coalesce(assigned_to, auth.uid()),
      assigned_at = coalesce(assigned_at, case when assigned_to is null then now() end),
      updated_at = now()
  where id = p_id;
  return v_row;
end;
$$;

grant execute on function public.log_guest_contact(uuid, text, text, text) to authenticated;
grant execute on function public.add_guest_follow_up_note(uuid, text) to authenticated;

-- New newcomer: department admins (church admins if none), with a link
-- to the case. Their prayer request goes to Intercession, a wish to meet
-- a pastor to the pastors.
create or replace function public.notify_guest_follow_up_needed()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_title text;
  v_n int := 0;
  v_intercession uuid;
begin
  if new.full_name is null then
    return new;
  end if;

  v_title := '🤝 ' || new.full_name || ' needs a follow-up / à suivre';

  if new.assigned_department_id is not null then
    v_n := public._notify_many(public._dept_leader_ids(new.assigned_department_id, false), 'guest_follow_up_reminder', v_title,
      'New newcomer in your department. Choose who calls them and log the first contact within 2 days. / Choisissez qui l''appelle, premier contact sous 2 jours.',
      new.created_by, new.assigned_department_id,
      public._dept_dashboard_link(new.assigned_department_id, 'guest-cases', new.id));
  end if;

  if v_n = 0 then
    perform public._notify_many(
      (select coalesce(array_agg(p.id), '{}') from public.profiles p
        where p.removed_at is null and (p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary')
          or exists (select 1 from public.church_admins ca where ca.user_id = p.id))),
      'guest_follow_up_reminder', v_title,
      'A new newcomer was checked in. Send them to a department and log the first contact within 2 days. / Premier contact sous 2 jours.',
      new.created_by, null, './?panel=guest-cases&focus=' || new.id);
  end if;

  if coalesce(trim(new.prayer_request), '') <> '' then
    select id into v_intercession from public.departments where key = 'intercession';
    if v_intercession is not null then
      perform public._notify_many(public._dept_leader_ids(v_intercession, true), 'prayer_request',
        '🙏 Prayer request from a newcomer / Demande de prière d''un nouveau',
        new.full_name || ': ' || left(new.prayer_request, 160), new.created_by, v_intercession,
        './?open=dept-dashboard&dept=intercession');
    end if;
  end if;

  if coalesce(new.wants_pastor_meeting, false) then
    perform public._notify_many(public._pastor_ids(), 'pastor_meeting_booked',
      '🗓 ' || new.full_name || ' would like to meet a pastor / souhaite rencontrer un pasteur',
      coalesce(new.phone, new.email, ''), new.created_by, null, './?panel=guest-cases&focus=' || new.id);
  end if;

  return new;
exception when others then
  raise warning 'notify_guest_follow_up_needed: %', sqlerrm;
  return new;
end;
$function$;

-- Someone was made the person in charge of a newcomer.
create or replace function public.notify_guest_assignee()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if new.assigned_to is null or new.assigned_to is not distinct from old.assigned_to then return new; end if;
  if new.assigned_at is null or new.assigned_at = old.assigned_at then new.assigned_at := now(); end if;
  perform public._notify_many(array[new.assigned_to], 'guest_follow_up_reminder',
    '🤝 You are following up ' || coalesce(new.full_name, '') || ' / Vous suivez ' || coalesce(new.full_name, ''),
    coalesce(new.phone, new.email, '') || ' — please contact them within 2 days and log it. / Contactez-le sous 2 jours.',
    auth.uid(), new.assigned_department_id,
    case when new.assigned_department_id is not null
         then public._dept_dashboard_link(new.assigned_department_id, 'guest-cases', new.id)
         else './?panel=guest-cases&focus=' || new.id end);
  return new;
exception when others then
  raise warning 'notify_guest_assignee: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists notify_guest_assignee on public.guest_follow_ups;
create trigger notify_guest_assignee
  before update of assigned_to on public.guest_follow_ups
  for each row execute function public.notify_guest_assignee();

-- Reminder log accepts the follow-up reminder kinds.
alter table public.reminder_log drop constraint if exists reminder_log_kind_check;
alter table public.reminder_log add constraint reminder_log_kind_check check (
  kind = any (array['shift', 'shift_today', 'choir', 'choir_today', 'media', 'media_today', 'ecodem', 'ecodem_today',
                    'preach', 'preach_today', 'moderate', 'moderate_today', 'meeting', 'event'])
  or kind like 'guest\_%');

-- Daily: no contact after 2 days → person in charge (or department
-- admins); no contact after 7 days → pastoral team too; 10 days since the
-- last contact and still open → nudge again; Mondays → a summary for
-- each department's admins.
create or replace function public.send_guest_follow_up_reminders()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_count integer := 0;
  v_n integer;
  g record;
  v_owners uuid[];
  v_link text;
  v_age integer;
  v_kind text;
  v_rec uuid;
  d record;
begin
  for g in
    select f.*, dep.key as dept_key
    from public.guest_follow_ups f
    left join public.departments dep on dep.id = f.assigned_department_id
    where f.removed_at is null and f.graduated_at is null and f.follow_up_completed_at is null
      and f.full_name is not null
  loop
    v_age := v_today - (g.created_at at time zone 'America/Toronto')::date;
    v_owners := case
      when g.assigned_to is not null then array[g.assigned_to]
      when g.assigned_department_id is not null then public._dept_leader_ids(g.assigned_department_id, false)
      else '{}'::uuid[] end;
    if coalesce(array_length(v_owners, 1), 0) = 0 then v_owners := public._pastoral_team_ids(); end if;
    v_link := case when g.assigned_department_id is not null
                   then public._dept_dashboard_link(g.assigned_department_id, 'guest-cases', g.id)
                   else './?panel=guest-cases&focus=' || g.id end;

    -- Not contacted after 2 days.
    if g.last_contact_at is null and v_age >= 2 then
      foreach v_rec in array v_owners loop
        insert into public.reminder_log (kind, ref_id, user_id) values ('guest_first_contact', g.id, v_rec) on conflict do nothing;
        get diagnostics v_n = row_count;
        if v_n > 0 then
          v_count := v_count + public._notify_many(array[v_rec], 'guest_follow_up_reminder',
            '⏰ ' || g.full_name || ' is waiting for a call / attend un appel',
            'Arrived ' || v_age || ' days ago. Contact them and tap "Log contact". / Arrivé(e) il y a ' || v_age || ' jours.',
            null, g.assigned_department_id, v_link);
        end if;
      end loop;
    end if;

    -- Not contacted after 7 days: the pastoral team is told too.
    if g.last_contact_at is null and v_age >= 7 then
      foreach v_rec in array (public._pastoral_team_ids() || v_owners) loop
        insert into public.reminder_log (kind, ref_id, user_id) values ('guest_escalate', g.id, v_rec) on conflict do nothing;
        get diagnostics v_n = row_count;
        if v_n > 0 then
          v_count := v_count + public._notify_many(array[v_rec], 'guest_follow_up_reminder',
            '⚠️ Nobody has contacted ' || g.full_name || ' after ' || v_age || ' days / personne ne l''a contacté(e)',
            coalesce(case when g.dept_key is not null then 'Department / Département: ' || g.dept_key || '. ' end, '')
              || 'Please make sure someone calls this week. / Assurez-vous que quelqu''un appelle cette semaine.',
            null, g.assigned_department_id,
            case when v_rec = any (public._pastoral_team_ids()) then './?panel=guest-cases&focus=' || g.id else v_link end);
        end if;
      end loop;
    end if;

    -- Contacted, still open, 10 days since the last contact.
    if g.last_contact_at is not null and (g.last_contact_at at time zone 'America/Toronto')::date <= v_today - 10 then
      v_kind := 'guest_again_' || to_char(g.last_contact_at at time zone 'America/Toronto', 'YYYYMMDD');
      foreach v_rec in array v_owners loop
        insert into public.reminder_log (kind, ref_id, user_id) values (v_kind, g.id, v_rec) on conflict do nothing;
        get diagnostics v_n = row_count;
        if v_n > 0 then
          v_count := v_count + public._notify_many(array[v_rec], 'guest_follow_up_reminder',
            '🔁 Time to check on ' || g.full_name || ' again / Reprendre contact',
            'Last contact ' || ((v_today - (g.last_contact_at at time zone 'America/Toronto')::date)) || ' days ago. Call again, or mark the follow-up complete. / Rappelez ou marquez le suivi terminé.',
            null, g.assigned_department_id, v_link);
        end if;
      end loop;
    end if;
  end loop;

  -- Monday summary for the admins of each department holding open cases.
  if extract(isodow from v_today) = 1 then
    for d in
      select f.assigned_department_id as dept_id, dep.key,
             count(*) as open_n,
             count(*) filter (where f.last_contact_at is null and v_today - (f.created_at at time zone 'America/Toronto')::date >= 2) as late_n
      from public.guest_follow_ups f
      join public.departments dep on dep.id = f.assigned_department_id
      where f.removed_at is null and f.graduated_at is null and f.follow_up_completed_at is null
      group by 1, 2
    loop
      v_kind := 'guest_digest_' || to_char(v_today, 'IYYYIW');
      foreach v_rec in array public._dept_leader_ids(d.dept_id, false) loop
        insert into public.reminder_log (kind, ref_id, user_id) values (v_kind, d.dept_id, v_rec) on conflict do nothing;
        get diagnostics v_n = row_count;
        if v_n > 0 then
          v_count := v_count + public._notify_many(array[v_rec], 'guest_follow_up_reminder',
            '📋 Follow-ups this week / Suivis cette semaine: ' || d.open_n || ' open / ouverts, ' || d.late_n || ' late / en retard',
            'Open the list to assign people and log contacts. / Ouvrez la liste pour assigner et noter les contacts.',
            null, d.dept_id, public._dept_dashboard_link(d.dept_id, 'guest-cases'));
        end if;
      end loop;
    end loop;
  end if;

  return v_count;
end;
$$;

revoke all on function public.send_guest_follow_up_reminders() from public, anon, authenticated;

select cron.unschedule('send-guest-follow-up-reminders')
where exists (select 1 from cron.job where jobname = 'send-guest-follow-up-reminders');
select cron.schedule('send-guest-follow-up-reminders', '10 13 * * *', 'select public.send_guest_follow_up_reminders();');

-- ===================================================================
-- (3) Anonymous surveys
-- ===================================================================
-- Answers are stored WITHOUT any link to who gave them:
--   survey_responses / survey_answers have no user column, and only the
--   submission DATE is kept (no time);
--   survey_participants only records THAT someone answered (to stop
--   double answers), with no time and no link to their response.
-- Nobody can read responses directly; results come only from
-- survey_results(), as totals, once at least 3 people answered, with
-- written answers shuffled.

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 2000),
  department_id uuid references public.departments(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  closes_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  opened_at timestamptz
);

create table if not exists public.survey_questions (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  position integer not null default 0,
  kind text not null check (kind in ('rating', 'choice', 'multi', 'yesno', 'text')),
  label text not null check (char_length(label) between 1 and 500),
  options text[] not null default '{}',
  required boolean not null default true
);
create index if not exists survey_questions_survey_idx on public.survey_questions (survey_id, position);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  submitted_on date not null default current_date
);
create index if not exists survey_responses_survey_idx on public.survey_responses (survey_id);

create table if not exists public.survey_answers (
  response_id uuid not null references public.survey_responses(id) on delete cascade,
  question_id uuid not null references public.survey_questions(id) on delete cascade,
  num integer,
  txt text check (char_length(txt) <= 2000),
  choices text[],
  primary key (response_id, question_id)
);

create table if not exists public.survey_participants (
  survey_id uuid not null references public.surveys(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (survey_id, user_id)
);

alter table public.surveys enable row level security;
alter table public.survey_questions enable row level security;
alter table public.survey_responses enable row level security;
alter table public.survey_answers enable row level security;
alter table public.survey_participants enable row level security;

-- Who runs a survey: church-wide → pastoral team; a department's →
-- its admins/secretaries (and the pastoral team, for oversight).
create or replace function public.can_manage_survey_scope(p_department_id uuid)
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select public.is_pastoral_team() or public.is_super_admin()
         or (p_department_id is not null and public.can_manage_department(p_department_id));
$$;

create or replace function public.in_survey_audience(p_survey uuid)
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.surveys s
    join public.profiles p on p.id = auth.uid() and p.removed_at is null
    where s.id = p_survey
      and (s.department_id is null
           or exists (select 1 from public.department_memberships dm
                      where dm.user_id = auth.uid() and dm.department_id = s.department_id and dm.status = 'approved')));
$$;

grant execute on function public.can_manage_survey_scope(uuid) to authenticated;
grant execute on function public.in_survey_audience(uuid) to authenticated;

drop policy if exists "surveys visible to their audience and managers" on public.surveys;
create policy "surveys visible to their audience and managers" on public.surveys
  for select using (public.can_manage_survey_scope(department_id)
                    or (status in ('open', 'closed') and public.in_survey_audience(id)));
drop policy if exists "surveys created by managers" on public.surveys;
create policy "surveys created by managers" on public.surveys
  for insert with check (public.can_manage_survey_scope(department_id) and status = 'draft');
drop policy if exists "surveys edited by managers" on public.surveys;
create policy "surveys edited by managers" on public.surveys
  for update using (public.can_manage_survey_scope(department_id))
  with check (public.can_manage_survey_scope(department_id));
drop policy if exists "surveys deleted by managers" on public.surveys;
create policy "surveys deleted by managers" on public.surveys
  for delete using (public.can_manage_survey_scope(department_id));

drop policy if exists "survey questions visible with their survey" on public.survey_questions;
create policy "survey questions visible with their survey" on public.survey_questions
  for select using (exists (select 1 from public.surveys s where s.id = survey_id));
-- Questions can only change while the survey is a draft.
drop policy if exists "survey questions edited while draft" on public.survey_questions;
create policy "survey questions edited while draft" on public.survey_questions
  for all using (exists (select 1 from public.surveys s where s.id = survey_id and s.status = 'draft'
                         and public.can_manage_survey_scope(s.department_id)))
  with check (exists (select 1 from public.surveys s where s.id = survey_id and s.status = 'draft'
                      and public.can_manage_survey_scope(s.department_id)));

-- You can see only your own "I answered" marks. Responses and answers
-- have no policies: they are never readable directly.
drop policy if exists "own survey participation" on public.survey_participants;
create policy "own survey participation" on public.survey_participants
  for select using (user_id = auth.uid());

-- Answer a survey. p_answers: { "<question id>": 4 | "text" | ["a","b"] | "yes" }
create or replace function public.submit_survey(p_survey uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  s public.surveys;
  q record;
  v jsonb;
  v_response uuid;
  v_txt text;
  v_num integer;
  v_choices text[];
begin
  select * into s from public.surveys where id = p_survey;
  if s.id is null or s.status <> 'open' then raise exception 'This survey is not open'; end if;
  if s.closes_at is not null and now() > s.closes_at then raise exception 'This survey is closed'; end if;
  if not public.in_survey_audience(p_survey) then raise exception 'This survey is not for you'; end if;
  if exists (select 1 from public.survey_participants where survey_id = p_survey and user_id = auth.uid()) then
    raise exception 'You already answered this survey';
  end if;

  insert into public.survey_participants (survey_id, user_id) values (p_survey, auth.uid());
  insert into public.survey_responses (survey_id, submitted_on)
  values (p_survey, (now() at time zone 'America/Toronto')::date)
  returning id into v_response;

  for q in select * from public.survey_questions where survey_id = p_survey order by position loop
    v := p_answers -> q.id::text;
    v_txt := null; v_num := null; v_choices := null;
    if v is null or v = 'null'::jsonb or (jsonb_typeof(v) = 'string' and trim(v #>> '{}') = '')
       or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0) then
      if q.required then raise exception 'Please answer: %', q.label; end if;
      continue;
    end if;
    if q.kind = 'rating' then
      v_num := (v #>> '{}')::integer;
      if v_num < 1 or v_num > 5 then raise exception 'Rating must be 1 to 5'; end if;
    elsif q.kind = 'yesno' then
      v_txt := v #>> '{}';
      if v_txt not in ('yes', 'no') then raise exception 'Answer yes or no'; end if;
    elsif q.kind = 'choice' then
      v_txt := v #>> '{}';
      if not (v_txt = any (q.options)) then raise exception 'Unknown choice'; end if;
    elsif q.kind = 'multi' then
      select array_agg(x) into v_choices from jsonb_array_elements_text(v) x;
      if not (v_choices <@ q.options) then raise exception 'Unknown choice'; end if;
    else
      v_txt := left(trim(v #>> '{}'), 2000);
    end if;
    insert into public.survey_answers (response_id, question_id, num, txt, choices)
    values (v_response, q.id, v_num, v_txt, v_choices);
  end loop;
end;
$$;

-- Results, as totals only, for whoever runs the survey.
create or replace function public.survey_results(p_survey uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  s public.surveys;
  v_n integer;
  v_audience integer;
  v_questions jsonb;
begin
  select * into s from public.surveys where id = p_survey;
  if s.id is null or not public.can_manage_survey_scope(s.department_id) then
    raise exception 'You cannot see these results';
  end if;
  select count(*) into v_n from public.survey_responses where survey_id = p_survey;
  select count(*) into v_audience from public.profiles p
  where p.removed_at is null
    and (s.department_id is null or exists (select 1 from public.department_memberships dm
         where dm.user_id = p.id and dm.department_id = s.department_id and dm.status = 'approved'));

  if v_n < 3 then
    return jsonb_build_object('responses', v_n, 'audience', v_audience, 'hidden', true);
  end if;

  select jsonb_agg(jsonb_build_object(
           'id', q.id, 'kind', q.kind, 'label', q.label, 'options', to_jsonb(q.options),
           'answered', (select count(*) from public.survey_answers a where a.question_id = q.id),
           'average', (select round(avg(a.num)::numeric, 2) from public.survey_answers a where a.question_id = q.id and a.num is not null),
           'counts', case
             when q.kind = 'rating' then (select jsonb_object_agg(k::text, (select count(*) from public.survey_answers a where a.question_id = q.id and a.num = k)) from generate_series(1, 5) k)
             when q.kind = 'yesno' then jsonb_build_object(
               'yes', (select count(*) from public.survey_answers a where a.question_id = q.id and a.txt = 'yes'),
               'no', (select count(*) from public.survey_answers a where a.question_id = q.id and a.txt = 'no'))
             when q.kind = 'choice' then (select jsonb_object_agg(o, (select count(*) from public.survey_answers a where a.question_id = q.id and a.txt = o)) from unnest(q.options) o)
             when q.kind = 'multi' then (select jsonb_object_agg(o, (select count(*) from public.survey_answers a where a.question_id = q.id and o = any (a.choices))) from unnest(q.options) o)
             end,
           'texts', case when q.kind = 'text' then
             (select coalesce(jsonb_agg(x.txt), '[]'::jsonb) from (select a.txt from public.survey_answers a where a.question_id = q.id and a.txt is not null order by random()) x) end
         ) order by q.position)
  into v_questions
  from public.survey_questions q where q.survey_id = p_survey;

  return jsonb_build_object('responses', v_n, 'audience', v_audience, 'hidden', false, 'questions', coalesce(v_questions, '[]'::jsonb));
end;
$$;

-- How many answered (for the manager's list), without results.
create or replace function public.survey_participation(p_survey uuid)
returns jsonb
language sql stable
security definer
set search_path to 'public'
as $$
  select case when public.can_manage_survey_scope(s.department_id) then
    jsonb_build_object(
      'responses', (select count(*) from public.survey_participants sp where sp.survey_id = s.id),
      'audience', (select count(*) from public.profiles p where p.removed_at is null
                   and (s.department_id is null or exists (select 1 from public.department_memberships dm
                        where dm.user_id = p.id and dm.department_id = s.department_id and dm.status = 'approved'))))
  end
  from public.surveys s where s.id = p_survey;
$$;

-- Open a draft: lock its questions and tell everyone it's for.
create or replace function public.open_survey(p_survey uuid)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  s public.surveys;
  v_dept_name text;
  v_ids uuid[];
begin
  select * into s from public.surveys where id = p_survey;
  if s.id is null or not public.can_manage_survey_scope(s.department_id) then raise exception 'Not allowed'; end if;
  if s.status <> 'draft' then raise exception 'Only a draft can be opened'; end if;
  if not exists (select 1 from public.survey_questions where survey_id = p_survey) then raise exception 'Add at least one question'; end if;

  update public.surveys set status = 'open', opened_at = now() where id = p_survey;

  select name into v_dept_name from public.departments where id = s.department_id;
  select coalesce(array_agg(p.id), '{}') into v_ids from public.profiles p
  where p.removed_at is null
    and (s.department_id is null or exists (select 1 from public.department_memberships dm
         where dm.user_id = p.id and dm.department_id = s.department_id and dm.status = 'approved'));

  return public._notify_many(v_ids, 'survey',
    '📝 ' || coalesce(v_dept_name || ' · ', '') || 'Anonymous survey / Sondage anonyme: ' || s.title,
    'Your answers are anonymous: nobody can see who answered what. / Vos réponses sont anonymes : personne ne peut voir qui a répondu quoi.'
      || coalesce(E'\nUntil / Jusqu''au ' || to_char(s.closes_at at time zone 'America/Toronto', 'DD/MM/YYYY'), ''),
    null, s.department_id, './?open=surveys&focus=' || s.id);
end;
$$;

grant execute on function public.submit_survey(uuid, jsonb) to authenticated;
grant execute on function public.survey_results(uuid) to authenticated;
grant execute on function public.survey_participation(uuid) to authenticated;
grant execute on function public.open_survey(uuid) to authenticated;

grant select, insert, update, delete on public.surveys to authenticated;
grant select, insert, update, delete on public.survey_questions to authenticated;
grant select on public.survey_participants to authenticated;
revoke all on public.survey_responses from anon, authenticated;
revoke all on public.survey_answers from anon, authenticated;
