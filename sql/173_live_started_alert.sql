-- "We're live" alert (Nov 2026).
--
-- When the church's YouTube channel (either of the two, sql/170) goes
-- live, every active member gets one notification: in the bell, as a
-- pop-up in the open app, and on their phone (the notifications trigger,
-- sql/171, pushes it). One alert per stream (YouTube video id), however
-- many times live-status sees it. Each person can turn the type
-- 'live_started' off in the bell's settings.
--
--  * live_announcements: one row per stream already announced.
--  * announce_live_stream(video_id, title, channel_index): called by the
--    live-status edge function (service role) whenever it sees a stream
--    live. Inserts the stream once; on the first time only, creates the
--    notifications. Returns true when it announced.
--  * pg_cron job 'check-live-status' calls live-status every 2 minutes,
--    so the alert goes out even when nobody has the app open.

begin;

create table if not exists public.live_announcements (
  video_id      text primary key,
  channel_index int,
  title         text,
  announced_at  timestamptz not null default now()
);
alter table public.live_announcements enable row level security;
-- No policies: only the service role (edge functions) reads or writes it.

create or replace function public.announce_live_stream(p_video_id text, p_title text, p_channel_index int default 1)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  if p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$' then
    return false;
  end if;

  insert into public.live_announcements (video_id, channel_index, title)
  values (p_video_id, p_channel_index, v_title)
  on conflict (video_id) do nothing;
  if not found then
    return false; -- already announced
  end if;

  insert into public.notifications (recipient_id, type, title, body)
  select p.id,
         'live_started',
         '🔴 En direct maintenant / Live now',
         coalesce(left(v_title, 140) || ' — ', '') || 'Rejoignez-nous / Join us'
  from public.profiles p
  where p.removed_at is null
    and not exists (
      select 1 from public.notification_preferences np
      where np.user_id = p.id and np.notification_type = 'live_started' and np.in_app = false
    );
  return true;
end;
$$;
revoke all on function public.announce_live_stream(text, text, int) from public, anon, authenticated;
grant execute on function public.announce_live_stream(text, text, int) to service_role;

-- Check every 2 minutes. The function keeps its own 60-second cache, so
-- this costs at most one YouTube check per run.
do $$ begin perform cron.unschedule('check-live-status'); exception when others then null; end $$;
select cron.schedule(
  'check-live-status',
  '*/2 * * * *',
  $cron$
  select net.http_post(
    url := 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/live-status',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV6cndtcGxvaGp2dHR3b3NxdnJuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MzkxMjksImV4cCI6MjEwMjQxNTEyOX0.YzGP5gfb0GhGNGRylK4g_lBH4-mERiOmClqCQ_UrO_M'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cron$
);

commit;
