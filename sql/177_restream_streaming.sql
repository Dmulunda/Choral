-- Streaming page: control the church's Restream account from the app
-- (Main only, Nov 2026).
--
-- The church streams with vMix to Restream, and Restream sends the stream
-- to YouTube, Facebook and the other connected platforms. The app's
-- Streaming page (js/streamingPage.js, supabase/functions/restream) lets
-- Media & Tech admins and the Super Admin:
--   * connect the church's Restream account once (Restream's own login),
--   * see the connected platforms and switch each one on or off,
--   * set the title and description on every platform at once,
--   * copy the server address and stream key for vMix,
--   * see whether the church is live.
--
--  * restream_connection: the single Restream connection (OAuth tokens).
--    No RLS policies: only the edge function (service role) reads it.
--  * can_manage_streaming(): Super Admin or a Media & Tech admin (the same
--    people who manage Events, Flyers, Projection and Equipment).
--  * get_restream_app(): the Restream app's client id/secret from Vault
--    (restream_client_id / restream_client_secret), service role only.

begin;

create table if not exists public.restream_connection (
  id             boolean primary key default true check (id),
  access_token   text,
  refresh_token  text,
  expires_at     timestamptz,
  account_name   text,
  account_email  text,
  connected_by   uuid references public.profiles (id) on delete set null,
  connected_at   timestamptz,
  oauth_state    text,
  oauth_state_at timestamptz,
  oauth_state_by uuid references public.profiles (id) on delete set null
);
alter table public.restream_connection enable row level security;

create or replace function public.can_manage_streaming()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_super_admin() or exists (
    select 1 from public.department_memberships dm
    join public.departments d on d.id = dm.department_id
    where dm.user_id = auth.uid() and dm.status = 'approved' and dm.role = 'admin' and d.key = 'media_tech');
$$;
grant execute on function public.can_manage_streaming() to authenticated;

create or replace function public.get_restream_app()
returns table (client_id text, client_secret text)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    (select decrypted_secret from vault.decrypted_secrets where name = 'restream_client_id'),
    (select decrypted_secret from vault.decrypted_secrets where name = 'restream_client_secret');
$$;
revoke all on function public.get_restream_app() from public, anon, authenticated;
grant execute on function public.get_restream_app() to service_role;

commit;
