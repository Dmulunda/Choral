-- Chats: message requests, attachments/voice notes, private groups (Nov 2026).
--
-- 1. Who can start a private conversation (can_message_user):
--    * leaders (pastoral team, department admins/secretaries) and anyone
--      with "can message any member": anyone, no request needed;
--    * everyone else: only people they already have a conversation with,
--      or after the other person accepted their message request.
--    A request is a short note; the other person gets a notification and
--    can Accept or Decline. (Replacement-request messages and other
--    server-side messages are unaffected.)
-- 2. Messages (private and group) can carry one attachment: a photo, a
--    file or a voice note, stored in the private bucket chat-attachments
--    under <sender id>/... and readable only by the people in that chat.
-- 3. Private groups, separate from departments: anyone can create one
--    and becomes its admin; group admins add/remove members, rename it,
--    make others admin or delete it. Only members read and write in it.
--    Each member can mute a group (no phone notifications).
-- 4. Phone notifications for new private and group messages
--    (send-push, kinds 'direct_message' and 'group_message'), unless
--    the person turned that type off; message requests appear in the
--    bell (type 'message_request').
-- 5. Realtime on direct_messages, group_messages and message_requests,
--    for live chats in the app.

alter type public.notification_type add value if not exists 'message_request';
alter type public.notification_type add value if not exists 'direct_message';
alter type public.notification_type add value if not exists 'group_message';

begin;

-- ---------- attachments on private messages ----------
alter table public.direct_messages alter column body drop not null;
alter table public.direct_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_kind text check (attachment_kind in ('image', 'file', 'audio')),
  add column if not exists attachment_size int;
do $$ begin
  alter table public.direct_messages add constraint direct_messages_has_content
    check (coalesce(btrim(body), '') <> '' or attachment_path is not null);
exception when duplicate_object then null; end $$;

-- ---------- message requests ----------
create table if not exists public.message_requests (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  note         text check (char_length(note) <= 300),
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  unique (requester_id, recipient_id),
  check (requester_id <> recipient_id)
);
alter table public.message_requests enable row level security;

drop policy if exists "people see their own requests" on public.message_requests;
create policy "people see their own requests" on public.message_requests
  for select using (requester_id = auth.uid() or recipient_id = auth.uid());
-- Writes go through request_to_message() / respond_message_request().

create or replace function public.can_message_user(p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and p_target is not null
    and p_target <> auth.uid()
    and exists (select 1 from public.profiles t where t.id = p_target and t.removed_at is null and not coalesce(t.is_silent, false))
    and (
      public.is_church_leader()
      or coalesce((select can_message_any_member from public.profiles where id = auth.uid()), false)
      or exists (select 1 from public.direct_messages dm
                 where (dm.sender_id = auth.uid() and dm.recipient_id = p_target)
                    or (dm.sender_id = p_target and dm.recipient_id = auth.uid()))
      or exists (select 1 from public.message_requests r
                 where r.status = 'accepted'
                   and ((r.requester_id = auth.uid() and r.recipient_id = p_target)
                     or (r.requester_id = p_target and r.recipient_id = auth.uid())))
    );
$$;
grant execute on function public.can_message_user(uuid) to authenticated;

drop policy if exists "members can message department-mates" on public.direct_messages;
drop policy if exists "people can message who they are allowed to" on public.direct_messages;
create policy "people can message who they are allowed to" on public.direct_messages
  for insert with check (sender_id = auth.uid() and public.can_message_user(recipient_id));

-- Send (or re-send after a decline) a message request. Returns the status:
-- 'allowed' (no request needed), 'pending', or 'accepted'.
create or replace function public.request_to_message(p_target uuid, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_name text;
begin
  if auth.uid() is null or p_target is null or p_target = auth.uid() then raise exception 'invalid'; end if;
  if not exists (select 1 from public.profiles t where t.id = p_target and t.removed_at is null and not coalesce(t.is_silent, false)) then
    raise exception 'invalid';
  end if;
  if public.can_message_user(p_target) then return 'allowed'; end if;

  -- They already asked me: accept it.
  update public.message_requests set status = 'accepted', responded_at = now()
  where requester_id = p_target and recipient_id = auth.uid() and status = 'pending';
  if found then return 'accepted'; end if;

  select status into v_status from public.message_requests where requester_id = auth.uid() and recipient_id = p_target;
  if v_status = 'pending' then return 'pending'; end if;

  insert into public.message_requests (requester_id, recipient_id, note, status, created_at, responded_at)
  values (auth.uid(), p_target, nullif(left(btrim(coalesce(p_note, '')), 300), ''), 'pending', now(), null)
  on conflict (requester_id, recipient_id) do update
    set note = excluded.note, status = 'pending', created_at = now(), responded_at = null;

  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (recipient_id, type, title, body, source_user_id)
  values (p_target, 'message_request',
          '💬 ' || coalesce(v_name, '?') || ' — demande de message / message request',
          coalesce(nullif(left(btrim(coalesce(p_note, '')), 200), ''), 'Ouvrez Messages → Demandes / Open Messages → Requests'),
          auth.uid());
  return 'pending';
end;
$$;
grant execute on function public.request_to_message(uuid, text) to authenticated;

create or replace function public.respond_message_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.message_requests;
  v_name text;
begin
  select * into v_req from public.message_requests where id = p_request_id and recipient_id = auth.uid();
  if v_req.id is null then raise exception 'not found'; end if;
  update public.message_requests
  set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
  where id = p_request_id;
  if p_accept then
    select full_name into v_name from public.profiles where id = auth.uid();
    insert into public.notifications (recipient_id, type, title, body, source_user_id)
    values (v_req.requester_id, 'message_request',
            '✅ ' || coalesce(v_name, '?') || ' a accepté / accepted',
            'Vous pouvez maintenant écrire / You can now send messages', auth.uid());
  end if;
end;
$$;
grant execute on function public.respond_message_request(uuid, boolean) to authenticated;

-- ---------- private groups ----------
create table if not exists public.chat_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.chat_group_members (
  group_id     uuid not null references public.chat_groups (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'member')),
  muted        boolean not null default false,
  last_read_at timestamptz not null default now(),
  added_by     uuid references public.profiles (id) on delete set null,
  joined_at    timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists chat_group_members_user_idx on public.chat_group_members (user_id);
create table if not exists public.group_messages (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.chat_groups (id) on delete cascade,
  sender_id       uuid references public.profiles (id) on delete set null,
  body            text,
  attachment_path text,
  attachment_name text,
  attachment_kind text check (attachment_kind in ('image', 'file', 'audio')),
  attachment_size int,
  created_at      timestamptz not null default now(),
  check (coalesce(btrim(body), '') <> '' or attachment_path is not null)
);
create index if not exists group_messages_group_idx on public.group_messages (group_id, created_at desc);

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.group_messages enable row level security;

create or replace function public.is_group_member(p_group uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.chat_group_members where group_id = p_group and user_id = auth.uid());
$$;
create or replace function public.is_group_admin(p_group uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.chat_group_members where group_id = p_group and user_id = auth.uid() and role = 'admin');
$$;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_admin(uuid) to authenticated;

drop policy if exists "members see their groups" on public.chat_groups;
create policy "members see their groups" on public.chat_groups
  for select using (public.is_group_member(id) or public.is_super_admin());
drop policy if exists "admins edit their groups" on public.chat_groups;
create policy "admins edit their groups" on public.chat_groups
  for update using (public.is_group_admin(id)) with check (public.is_group_admin(id));
drop policy if exists "admins delete their groups" on public.chat_groups;
create policy "admins delete their groups" on public.chat_groups
  for delete using (public.is_group_admin(id) or public.is_super_admin());
-- Creating a group goes through create_chat_group().

drop policy if exists "members see fellow members" on public.chat_group_members;
create policy "members see fellow members" on public.chat_group_members
  for select using (public.is_group_member(group_id) or public.is_super_admin());
drop policy if exists "admins add members" on public.chat_group_members;
create policy "admins add members" on public.chat_group_members
  for insert with check (public.is_group_admin(group_id));
drop policy if exists "admins and self update membership" on public.chat_group_members;
drop policy if exists "admins update membership" on public.chat_group_members;
create policy "admins update membership" on public.chat_group_members
  for update using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
-- Each person's own read position and mute go through mark_group_read()
-- and set_group_muted().
drop policy if exists "admins remove members, anyone leaves" on public.chat_group_members;
create policy "admins remove members, anyone leaves" on public.chat_group_members
  for delete using (public.is_group_admin(group_id) or user_id = auth.uid());

drop policy if exists "members read group messages" on public.group_messages;
create policy "members read group messages" on public.group_messages
  for select using (public.is_group_member(group_id) or public.is_super_admin());
drop policy if exists "members write group messages" on public.group_messages;
create policy "members write group messages" on public.group_messages
  for insert with check (sender_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists "senders and admins delete group messages" on public.group_messages;
create policy "senders and admins delete group messages" on public.group_messages
  for delete using (sender_id = auth.uid() or public.is_group_admin(group_id) or public.is_super_admin());

create or replace function public.create_chat_group(p_name text, p_description text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and removed_at is null and not coalesce(is_silent, false)) then
    raise exception 'not allowed';
  end if;
  insert into public.chat_groups (name, description, created_by)
  values (left(btrim(p_name), 80), nullif(left(btrim(coalesce(p_description, '')), 300), ''), auth.uid())
  returning id into v_id;
  insert into public.chat_group_members (group_id, user_id, role, added_by)
  values (v_id, auth.uid(), 'admin', auth.uid());
  insert into public.chat_group_members (group_id, user_id, role, added_by)
  select v_id, p.id, 'member', auth.uid()
  from public.profiles p
  where p.id = any (coalesce(p_member_ids, '{}')) and p.id <> auth.uid()
    and p.removed_at is null and not coalesce(p.is_silent, false)
  on conflict do nothing;
  return v_id;
end;
$$;
grant execute on function public.create_chat_group(text, text, uuid[]) to authenticated;

create or replace function public.mark_group_read(p_group uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.chat_group_members set last_read_at = now() where group_id = p_group and user_id = auth.uid();
$$;
create or replace function public.set_group_muted(p_group uuid, p_muted boolean)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.chat_group_members set muted = coalesce(p_muted, false) where group_id = p_group and user_id = auth.uid();
$$;
grant execute on function public.mark_group_read(uuid) to authenticated;
grant execute on function public.set_group_muted(uuid, boolean) to authenticated;

-- A group always keeps at least one admin: when the last admin leaves,
-- the longest-standing member becomes admin; an empty group is deleted.
create or replace function public.chat_group_keep_admin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.chat_group_members where group_id = old.group_id) then
    delete from public.chat_groups where id = old.group_id;
  elsif not exists (select 1 from public.chat_group_members where group_id = old.group_id and role = 'admin') then
    update public.chat_group_members set role = 'admin'
    where group_id = old.group_id
      and user_id = (select user_id from public.chat_group_members where group_id = old.group_id order by joined_at limit 1);
  end if;
  return null;
end;
$$;
drop trigger if exists chat_group_keep_admin on public.chat_group_members;
create trigger chat_group_keep_admin after delete or update of role on public.chat_group_members
  for each row execute function public.chat_group_keep_admin();

-- ---------- unread counts (Messages badge) ----------
create or replace function public.my_unread_chat_count()
returns int
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    (select count(*) from public.direct_messages where recipient_id = auth.uid() and read_at is null)
    + (select count(*) from public.group_messages gm
         join public.chat_group_members m on m.group_id = gm.group_id and m.user_id = auth.uid()
        where gm.created_at > m.last_read_at and gm.sender_id is distinct from auth.uid())
    + (select count(*) from public.message_requests where recipient_id = auth.uid() and status = 'pending')
  )::int;
$$;
grant execute on function public.my_unread_chat_count() to authenticated;

-- ---------- attachments bucket ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 26214400)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "chat attachments upload own folder" on storage.objects;
create policy "chat attachments upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "chat attachments read by chat members" on storage.objects;
create policy "chat attachments read by chat members" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-attachments' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_super_admin()
    or exists (select 1 from public.direct_messages dm
               where dm.attachment_path = storage.objects.name
                 and (dm.sender_id = auth.uid() or dm.recipient_id = auth.uid()))
    or exists (select 1 from public.group_messages gm
               where gm.attachment_path = storage.objects.name and public.is_group_member(gm.group_id))
  ));
drop policy if exists "chat attachments delete own" on storage.objects;
create policy "chat attachments delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- phone notifications for new messages ----------
create or replace function public.push_on_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_cron_secret';
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('kind', case when tg_table_name = 'group_messages' then 'group_message' else 'direct_message' end,
                               'message_id', new.id)
  );
  return new;
end;
$$;
drop trigger if exists push_on_direct_message on public.direct_messages;
create trigger push_on_direct_message after insert on public.direct_messages
  for each row execute function public.push_on_chat_message();
drop trigger if exists push_on_group_message on public.group_messages;
create trigger push_on_group_message after insert on public.group_messages
  for each row execute function public.push_on_chat_message();

-- ---------- realtime ----------
do $$
declare t text;
begin
  foreach t in array array['direct_messages', 'group_messages', 'message_requests', 'chat_group_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;
