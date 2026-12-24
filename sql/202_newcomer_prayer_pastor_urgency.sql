-- 202: newcomers.
--  * A newcomer's prayer request becomes a real prayer request (prayer
--    queue, source 'newcomer') so it can be dispatched like any other.
--  * "Wants to meet a pastor" alerts the pastors + office (unchanged
--    recipients, now with the phone and urgency).
--  * Urgency, worked out from the form:
--      urgent      = lives in Ottawa or Gatineau AND has no church
--      very_urgent = urgent AND has a prayer request AND wants a pastor
--    -> immediate alert to the pastoral team / office / church admins,
--       then reminders until someone logs a first contact:
--       urgent every morning, very urgent morning and afternoon.

-- ---------------------------------------------------------------- columns
alter table public.guest_follow_ups
  add column if not exists urgency text check (urgency in ('urgent', 'very_urgent'));

alter table public.prayer_requests drop constraint if exists prayer_requests_source_check;
alter table public.prayer_requests add constraint prayer_requests_source_check
  check (source = any (array['member', 'public_link', 'newcomer']));
alter table public.prayer_requests
  add column if not exists guest_follow_up_id uuid references public.guest_follow_ups(id) on delete set null;

-- ---------------------------------------------------------------- urgency
create or replace function public._guest_urgency(p_city text, p_home_church text, p_prayer text, p_wants_pastor boolean)
returns text
language sql immutable
set search_path to 'public'
as $$
  select case
    when not (
      -- Ottawa or Gatineau, including their sectors/neighbourhoods.
      coalesce(p_city, '') ~* '(ottawa|gatineau|hull|aylmer|buckingham|masson|orl[ée]ans|kanata|nepean|barrhaven|vanier|gloucester|stittsville|cumberland)'
      -- No church yet (the form leaves it empty when "has a home church" is not ticked).
      and (coalesce(trim(p_home_church), '') = ''
           or trim(p_home_church) ~* '^(non|no|none|aucune?|pas encore|pas d.?[ée]glise|n/?a|-+)\.?$'))
      then null
    when coalesce(trim(p_prayer), '') <> '' and coalesce(p_wants_pastor, false) then 'very_urgent'
    else 'urgent' end;
$$;

create or replace function public.set_guest_urgency()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.urgency := public._guest_urgency(new.city, new.home_church, new.prayer_request, new.wants_pastor_meeting);
  return new;
end;
$$;

drop trigger if exists set_guest_urgency on public.guest_follow_ups;
create trigger set_guest_urgency
  before insert or update of city, home_church, prayer_request, wants_pastor_meeting on public.guest_follow_ups
  for each row execute function public.set_guest_urgency();

-- Who "us" is for newcomer alerts: pastoral team, secretary, super
-- admins and church admins.
create or replace function public._newcomer_office_ids()
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(array_agg(distinct x), '{}') from unnest(
    public._pastoral_team_ids() || public._meeting_office_ids()
    || (select coalesce(array_agg(ca.user_id), '{}') from public.church_admins ca
         join public.profiles p on p.id = ca.user_id and p.removed_at is null)) x;
$$;
revoke all on function public._newcomer_office_ids() from public, anon, authenticated;

-- ---------------------------------------------------------------- new newcomer
create or replace function public.notify_guest_follow_up_needed()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_title text;
  v_n int := 0;
  v_tag text;
  v_contact text;
begin
  if new.full_name is null then
    return new;
  end if;

  v_tag := case new.urgency when 'very_urgent' then '🚨 VERY URGENT / TRÈS URGENT · '
                            when 'urgent' then '🔴 URGENT · ' else '' end;
  v_contact := coalesce(nullif(concat_ws(' · ', nullif(new.phone, ''), nullif(new.email, ''), nullif(new.city, '')), ''), '');
  v_title := v_tag || '🤝 ' || new.full_name || ' needs a follow-up / à suivre';

  if new.assigned_department_id is not null then
    v_n := public._notify_many(public._dept_leader_ids(new.assigned_department_id, false), 'guest_follow_up_reminder', v_title,
      'New newcomer in your department. Choose who calls them and log the first contact within 2 days. / Choisissez qui l''appelle, premier contact sous 2 jours.',
      new.created_by, new.assigned_department_id,
      public._dept_dashboard_link(new.assigned_department_id, 'guest-cases', new.id));
  end if;

  if v_n = 0 and new.urgency is null then
    perform public._notify_many(public._newcomer_office_ids(), 'guest_follow_up_reminder', v_title,
      'A new newcomer was checked in. Send them to a department and log the first contact within 2 days. / Premier contact sous 2 jours.',
      new.created_by, null, './?panel=guest-cases&focus=' || new.id);
  end if;

  -- Urgent / very urgent: the pastoral office is told right away.
  if new.urgency is not null then
    perform public._notify_many(public._newcomer_office_ids(), 'guest_follow_up_reminder',
      v_tag || new.full_name,
      case new.urgency
        when 'very_urgent' then 'Lives in Ottawa/Gatineau, no church yet, has a prayer request and wants to meet a pastor. Please call today. / Habite Ottawa/Gatineau, sans église, demande de prière et veut voir un pasteur. Appelez aujourd''hui.'
        else 'Lives in Ottawa/Gatineau and has no church yet. Please make sure someone calls soon. / Habite Ottawa/Gatineau et n''a pas encore d''église. Assurez-vous qu''on l''appelle bientôt.' end
        || case when v_contact <> '' then E'\n' || v_contact else '' end,
      new.created_by, null, './?panel=guest-cases&focus=' || new.id);
  end if;

  -- Prayer request -> the prayer queue, where it is dispatched. Its own
  -- trigger (notify_prayer_request) alerts Intercession.
  if coalesce(trim(new.prayer_request), '') <> '' then
    insert into public.prayer_requests (request_text, name, phone, email, wants_contact, is_private, source, guest_follow_up_id, admin_note)
    values (trim(new.prayer_request), new.full_name, new.phone, new.email, true, false, 'newcomer', new.id,
            case when new.urgency is not null then v_tag || 'Newcomer / Nouveau' else 'Newcomer / Nouveau' end);
  end if;

  -- Wants to meet a pastor -> pastors + secretary + super admin.
  if coalesce(new.wants_pastor_meeting, false) then
    perform public._notify_many(public._pastor_ids() || public._meeting_office_ids(), 'pastor_meeting_booked',
      v_tag || '🗓 ' || new.full_name || ' would like to meet a pastor / souhaite rencontrer un pasteur',
      coalesce(nullif(v_contact, ''), 'Newcomer / Nouveau'), new.created_by, null, './?panel=guest-cases&focus=' || new.id);
  end if;

  return new;
exception when others then
  raise warning 'notify_guest_follow_up_needed: %', sqlerrm;
  return new;
end;
$function$;

-- ---------------------------------------------------------------- reminders
-- Until a first contact is logged (or the follow-up is closed):
-- urgent -> every morning; very urgent -> morning and afternoon.
create or replace function public.send_urgent_guest_reminders(p_slot text default 'am')
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  g record;
  v_count integer := 0;
  v_n integer;
  v_rec uuid;
  v_kind text;
  v_days integer;
  v_today date := (now() at time zone 'America/Toronto')::date;
begin
  for g in
    select f.* from public.guest_follow_ups f
    where f.urgency is not null and f.last_contact_at is null
      and f.follow_up_completed_at is null and f.removed_at is null and f.graduated_at is null
      and f.created_at > now() - interval '60 days'
      and (p_slot = 'am' or f.urgency = 'very_urgent')
  loop
    v_days := v_today - (g.created_at at time zone 'America/Toronto')::date;
    v_kind := 'guest_urgent_' || to_char(v_today, 'YYYYMMDD') || '_' || p_slot;
    foreach v_rec in array (public._newcomer_office_ids() || case when g.assigned_to is not null then array[g.assigned_to] else '{}'::uuid[] end) loop
      insert into public.reminder_log (kind, ref_id, user_id) values (v_kind, g.id, v_rec) on conflict do nothing;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_count := v_count + public._notify_many(array[v_rec], 'guest_follow_up_reminder',
          case g.urgency when 'very_urgent' then '🚨 VERY URGENT / TRÈS URGENT · ' else '🔴 URGENT · ' end
            || g.full_name || ' still not contacted / toujours pas contacté(e)',
          case when v_days = 0 then 'Arrived today. / Arrivé(e) aujourd''hui.'
               else 'Arrived ' || v_days || ' day(s) ago. / Arrivé(e) il y a ' || v_days || ' jour(s).' end
            || ' Call them and tap "Log contact" to stop these reminders. / Appelez et notez le contact pour arrêter ces rappels.'
            || coalesce(E'\n' || nullif(concat_ws(' · ', nullif(g.phone, ''), nullif(g.city, '')), ''), ''),
          null, null, './?panel=guest-cases&focus=' || g.id);
      end if;
    end loop;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.send_urgent_guest_reminders(text) from public, anon, authenticated;

select cron.unschedule('send-urgent-guest-reminders-am') where exists (select 1 from cron.job where jobname = 'send-urgent-guest-reminders-am');
select cron.unschedule('send-urgent-guest-reminders-pm') where exists (select 1 from cron.job where jobname = 'send-urgent-guest-reminders-pm');
-- 8:15 and 16:15 Ottawa time (EST, UTC-5).
select cron.schedule('send-urgent-guest-reminders-am', '15 13 * * *', $$select public.send_urgent_guest_reminders('am');$$);
select cron.schedule('send-urgent-guest-reminders-pm', '15 21 * * *', $$select public.send_urgent_guest_reminders('pm');$$);

-- Mark the newcomers already in the list (no alerts are sent for them now).
update public.guest_follow_ups
set urgency = public._guest_urgency(city, home_church, prayer_request, wants_pastor_meeting)
where removed_at is null;
