-- Phone notifications for every in-app notification (not only reminders).
--
-- Before: the notifications trigger (sql/144) asked send-push for a Web
-- Push only for the three reminder types, so an absence, a new
-- assignment, a pastor meeting, a letter, a replacement request, etc.
-- showed up in the bell but never on the phone.
--
-- Now: every new notification row is also pushed to the recipient's
-- phone(s), unless the person turned that type off in-app
-- (notification_preferences.in_app = false). Exception: 'broadcast' rows,
-- because the Communication Hub (supabase/functions/broadcast) already
-- sends its own push when the sender ticks "Push".
--
-- Email rules are unchanged (reminders default ON, other types OFF).
--
-- Also adds notifications to the supabase_realtime publication so the
-- app can pop up a new notification the moment it arrives (RLS still
-- applies: a person only receives their own rows).

begin;

create or replace function public.notify_email_on_notification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pref_email boolean;
  v_pref_in_app boolean;
  v_is_reminder boolean := new.type in ('serve_reminder', 'meeting_reminder', 'event_reminder');
  v_secret text;
begin
  select np.email, np.in_app into v_pref_email, v_pref_in_app
  from public.notification_preferences np
  where np.user_id = new.recipient_id and np.notification_type = new.type;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_cron_secret';
  if v_secret is null then return new; end if;

  if coalesce(v_pref_email, v_is_reminder) then
    perform net.http_post(
      url := 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/send-notification-email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('notification_id', new.id)
    );
  end if;

  if new.type <> 'broadcast' and coalesce(v_pref_in_app, true) then
    perform net.http_post(
      url := 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('kind', 'notification', 'notification_id', new.id)
    );
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

commit;
