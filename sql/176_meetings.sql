-- Scheduled meetings with invitations and reminders (Nov 2026).
--
-- A meeting has a title, a start time, a duration and a place:
--   * 'online'    -> a private Jitsi video room (unguessable name), opened
--                    from the app's Join button; screen sharing is in Jitsi;
--   * 'link'      -> an outside link (Zoom, Google Meet, Teams...);
--   * 'in_person' -> a place.
-- Invitations: people, whole departments and private groups (expanded into
-- one row per person when sent). Each person answers Yes / Maybe / No.
-- The organizer is host; hosts can make others co-host, add people,
-- change the meeting (invitees are told when the time changes) or cancel it.
--
-- Who may invite whom:
--   * departments: the pastoral team, or that department's admins/secretaries;
--   * groups: their members;
--   * people: leaders invite anyone; other members invite people they can
--     already message (can_message_user, sql/175).
--
-- Notifications (bell, pop-up, phone): the invitation, a change of time,
-- a cancellation, and reminders the day before and 15 minutes before
-- (pg_cron 'send-meeting-reminders', every 5 minutes). Not sent to people
-- who answered No.

alter type public.notification_type add value if not exists 'meeting_invite';
alter type public.notification_type add value if not exists 'meeting_starting';

begin;

create table if not exists public.meetings (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null check (char_length(btrim(title)) between 1 and 120),
  description           text check (char_length(description) <= 2000),
  starts_at             timestamptz not null,
  duration_minutes      int not null default 60 check (duration_minutes between 5 and 720),
  location_kind         text not null default 'online' check (location_kind in ('online', 'link', 'in_person')),
  external_link         text check (external_link is null or external_link ~* '^https://'),
  place                 text check (char_length(place) <= 200),
  room_name             text not null default ('cop-' || encode(extensions.gen_random_bytes(9), 'hex')),
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  cancelled_at          timestamptz,
  reminder_day_sent_at  timestamptz,
  reminder_soon_sent_at timestamptz
);
create index if not exists meetings_starts_idx on public.meetings (starts_at);

create table if not exists public.meeting_invitees (
  meeting_id   uuid not null references public.meetings (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         text not null default 'participant' check (role in ('host', 'participant')),
  response     text not null default 'pending' check (response in ('pending', 'yes', 'maybe', 'no')),
  responded_at timestamptz,
  invited_via  text,
  primary key (meeting_id, user_id)
);
create index if not exists meeting_invitees_user_idx on public.meeting_invitees (user_id);

alter table public.meetings enable row level security;
alter table public.meeting_invitees enable row level security;

create or replace function public.is_meeting_invitee(p_meeting uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.meeting_invitees where meeting_id = p_meeting and user_id = auth.uid());
$$;
create or replace function public.is_meeting_host(p_meeting uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.meeting_invitees where meeting_id = p_meeting and user_id = auth.uid() and role = 'host');
$$;
grant execute on function public.is_meeting_invitee(uuid) to authenticated;
grant execute on function public.is_meeting_host(uuid) to authenticated;

drop policy if exists "invitees see meetings" on public.meetings;
create policy "invitees see meetings" on public.meetings
  for select using (public.is_meeting_invitee(id) or public.is_super_admin());
drop policy if exists "hosts change meetings" on public.meetings;
create policy "hosts change meetings" on public.meetings
  for update using (public.is_meeting_host(id)) with check (public.is_meeting_host(id));

drop policy if exists "invitees see the invitation list" on public.meeting_invitees;
create policy "invitees see the invitation list" on public.meeting_invitees
  for select using (public.is_meeting_invitee(meeting_id) or public.is_super_admin());
-- Other writes go through the functions below.

-- Bilingual date for notification texts (Toronto time).
create or replace function public._meeting_when(p_ts timestamptz)
returns text language sql immutable as $$
  select to_char(p_ts at time zone 'America/Toronto', 'DD/MM/YYYY HH24:MI');
$$;

create or replace function public._notify_meeting(p_meeting uuid, p_type text, p_title text, p_body text, p_only uuid[] default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications (recipient_id, type, title, body, source_user_id)
  select i.user_id, p_type::public.notification_type, p_title, p_body, auth.uid()
  from public.meeting_invitees i
  where i.meeting_id = p_meeting
    and i.response <> 'no'
    and i.user_id is distinct from auth.uid()
    and (p_only is null or i.user_id = any (p_only));
end;
$$;
revoke all on function public._notify_meeting(uuid, text, text, text, uuid[]) from public, anon, authenticated;

-- Adds invitees from people / departments / groups, checking the
-- caller may invite them. Returns the ids that were newly added.
create or replace function public._add_meeting_invitees(p_meeting uuid, p_people uuid[], p_departments uuid[], p_groups uuid[])
returns uuid[] language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_leader boolean := public.is_church_leader();
  v_bad uuid;
  v_added uuid[];
begin
  select d into v_bad from unnest(coalesce(p_departments, '{}')) d
  where not (public.is_pastoral_team() or exists (
    select 1 from public.department_memberships dm
    where dm.user_id = auth.uid() and dm.department_id = d and dm.status = 'approved' and dm.role in ('admin', 'secretary')))
  limit 1;
  if v_bad is not null then raise exception 'not_allowed_department'; end if;

  select g into v_bad from unnest(coalesce(p_groups, '{}')) g where not public.is_group_member(g) limit 1;
  if v_bad is not null then raise exception 'not_allowed_group'; end if;

  if not v_leader then
    select p into v_bad from unnest(coalesce(p_people, '{}')) p where p <> auth.uid() and not public.can_message_user(p) limit 1;
    if v_bad is not null then raise exception 'not_allowed_person'; end if;
  end if;

  with wanted as (
    select unnest(coalesce(p_people, '{}')) as user_id, 'person'::text as via
    union all
    select dm.user_id, 'department' from public.department_memberships dm
      where dm.department_id = any (coalesce(p_departments, '{}')) and dm.status = 'approved'
    union all
    select gm.user_id, 'group' from public.chat_group_members gm
      where gm.group_id = any (coalesce(p_groups, '{}'))
  ), ins as (
    insert into public.meeting_invitees (meeting_id, user_id, role, invited_via)
    select distinct on (w.user_id) p_meeting, w.user_id, 'participant', w.via
    from wanted w
    join public.profiles p on p.id = w.user_id
    where p.removed_at is null and not coalesce(p.is_silent, false)
    on conflict do nothing
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into v_added from ins;
  return v_added;
end;
$$;
revoke all on function public._add_meeting_invitees(uuid, uuid[], uuid[], uuid[]) from public, anon, authenticated;

create or replace function public.create_meeting(
  p_title text, p_description text, p_starts_at timestamptz, p_duration int,
  p_kind text, p_link text, p_place text,
  p_people uuid[], p_departments uuid[], p_groups uuid[])
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_name text;
  v_added uuid[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and removed_at is null and not coalesce(is_silent, false)) then
    raise exception 'not allowed';
  end if;
  if p_starts_at < now() - interval '1 hour' then raise exception 'starts_in_past'; end if;

  insert into public.meetings (title, description, starts_at, duration_minutes, location_kind, external_link, place, created_by)
  values (left(btrim(p_title), 120), nullif(left(btrim(coalesce(p_description, '')), 2000), ''), p_starts_at,
          coalesce(p_duration, 60), coalesce(p_kind, 'online'),
          case when p_kind = 'link' then nullif(btrim(coalesce(p_link, '')), '') end,
          case when p_kind = 'in_person' then nullif(left(btrim(coalesce(p_place, '')), 200), '') end,
          auth.uid())
  returning id into v_id;

  insert into public.meeting_invitees (meeting_id, user_id, role, response, responded_at, invited_via)
  values (v_id, auth.uid(), 'host', 'yes', now(), 'organizer');

  v_added := public._add_meeting_invitees(v_id, p_people, p_departments, p_groups);

  select full_name into v_name from public.profiles where id = auth.uid();
  perform public._notify_meeting(v_id, 'meeting_invite',
    '📅 ' || left(btrim(p_title), 100),
    public._meeting_when(p_starts_at) || ' — invitation de / from ' || coalesce(v_name, '?') || '. Répondez / Reply: Messages → Réunions / Meetings',
    v_added);
  return v_id;
end;
$$;
grant execute on function public.create_meeting(text, text, timestamptz, int, text, text, text, uuid[], uuid[], uuid[]) to authenticated;

create or replace function public.add_meeting_invitees(p_meeting uuid, p_people uuid[], p_departments uuid[], p_groups uuid[])
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m public.meetings;
  v_added uuid[];
begin
  if not public.is_meeting_host(p_meeting) then raise exception 'not_host'; end if;
  select * into v_m from public.meetings where id = p_meeting;
  if v_m.cancelled_at is not null then raise exception 'cancelled'; end if;
  v_added := public._add_meeting_invitees(p_meeting, p_people, p_departments, p_groups);
  perform public._notify_meeting(p_meeting, 'meeting_invite', '📅 ' || v_m.title,
    public._meeting_when(v_m.starts_at) || ' — vous êtes invité(e) / you are invited. Messages → Réunions / Meetings', v_added);
  return coalesce(array_length(v_added, 1), 0);
end;
$$;
grant execute on function public.add_meeting_invitees(uuid, uuid[], uuid[], uuid[]) to authenticated;

create or replace function public.respond_meeting(p_meeting uuid, p_response text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_response not in ('yes', 'maybe', 'no') then raise exception 'invalid'; end if;
  update public.meeting_invitees set response = p_response, responded_at = now()
  where meeting_id = p_meeting and user_id = auth.uid();
  if not found then raise exception 'not invited'; end if;
end;
$$;
grant execute on function public.respond_meeting(uuid, text) to authenticated;

create or replace function public.set_meeting_role(p_meeting uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_meeting_host(p_meeting) then raise exception 'not_host'; end if;
  if p_role not in ('host', 'participant') then raise exception 'invalid'; end if;
  if p_user = (select created_by from public.meetings where id = p_meeting) then raise exception 'organizer_stays_host'; end if;
  update public.meeting_invitees set role = p_role where meeting_id = p_meeting and user_id = p_user;
end;
$$;
grant execute on function public.set_meeting_role(uuid, uuid, text) to authenticated;

create or replace function public.cancel_meeting(p_meeting uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m public.meetings;
begin
  if not public.is_meeting_host(p_meeting) then raise exception 'not_host'; end if;
  update public.meetings set cancelled_at = now() where id = p_meeting and cancelled_at is null returning * into v_m;
  if v_m.id is null then return; end if;
  perform public._notify_meeting(p_meeting, 'meeting_invite', '❌ Annulée / Cancelled: ' || v_m.title,
    public._meeting_when(v_m.starts_at));
end;
$$;
grant execute on function public.cancel_meeting(uuid) to authenticated;

-- Hosts may edit the details; the organizer, room and reminder flags
-- are kept; invitees are told when the time changes.
-- Runs as the caller (not security definer) so current_user tells a
-- host's direct edit apart from the server's own functions.
create or replace function public.meetings_before_update()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.created_by := old.created_by;
  new.room_name := old.room_name;
  new.created_at := old.created_at;
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.cancelled_at := old.cancelled_at;
    if new.starts_at is distinct from old.starts_at then
      new.reminder_day_sent_at := null;
      new.reminder_soon_sent_at := null;
    else
      new.reminder_day_sent_at := old.reminder_day_sent_at;
      new.reminder_soon_sent_at := old.reminder_soon_sent_at;
    end if;
  end if;
  if new.location_kind <> 'link' then new.external_link := null; end if;
  if new.location_kind <> 'in_person' then new.place := null; end if;
  return new;
end;
$$;
drop trigger if exists meetings_before_update on public.meetings;
create trigger meetings_before_update before update on public.meetings
  for each row execute function public.meetings_before_update();

create or replace function public.meetings_after_update()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.cancelled_at is null and new.starts_at is distinct from old.starts_at then
    perform public._notify_meeting(new.id, 'meeting_invite', '🕒 Nouvel horaire / New time: ' || new.title,
      public._meeting_when(new.starts_at));
  end if;
  return null;
end;
$$;
drop trigger if exists meetings_after_update on public.meetings;
create trigger meetings_after_update after update of starts_at on public.meetings
  for each row execute function public.meetings_after_update();

-- Reminders: the day before (when created more than 2 hours ahead) and
-- 15 minutes before.
create or replace function public.send_meeting_reminders()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  v_n int := 0;
begin
  for r in
    select * from public.meetings
    where cancelled_at is null and reminder_day_sent_at is null
      and starts_at > now() + interval '2 hours' and starts_at <= now() + interval '24 hours'
  loop
    insert into public.notifications (recipient_id, type, title, body)
    select i.user_id, 'meeting_starting', '📅 Demain / Tomorrow: ' || r.title, public._meeting_when(r.starts_at)
    from public.meeting_invitees i where i.meeting_id = r.id and i.response <> 'no';
    update public.meetings set reminder_day_sent_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  for r in
    select * from public.meetings
    where cancelled_at is null and reminder_soon_sent_at is null
      and starts_at > now() - interval '5 minutes' and starts_at <= now() + interval '15 minutes'
  loop
    insert into public.notifications (recipient_id, type, title, body)
    select i.user_id, 'meeting_starting', '⏰ Bientôt / Starting soon: ' || r.title,
           public._meeting_when(r.starts_at) || ' — Messages → Réunions / Meetings → Rejoindre / Join'
    from public.meeting_invitees i where i.meeting_id = r.id and i.response <> 'no';
    update public.meetings set reminder_soon_sent_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.send_meeting_reminders() from public, anon, authenticated;

do $$ begin perform cron.unschedule('send-meeting-reminders'); exception when others then null; end $$;
select cron.schedule('send-meeting-reminders', '*/5 * * * *', 'select public.send_meeting_reminders();');

commit;
