-- Business page: Aliviatech (Dec 2026).
--
-- A public, bilingual page (aliviatech.html) that anyone can open from
-- a QR code, without an account: what the business does, a contact
-- form (name, email, phone, message) and a live chat with the owner.
-- The owner answers from Site Admin → Aliviatech, and gets an app/phone
-- notification for each new contact or chat message.
--
-- Visitors never read the tables directly: everything goes through the
-- security-definer functions below. A chat is identified by a random
-- token kept in the visitor's browser. Basic limits stop flooding.
-- Owners: business_page_settings.owner_ids (set to Didier Mulunda).

-- Run first (separate step, a new enum value can't be used in the same
-- transaction): alter type public.notification_type add value if not exists 'business_message';

begin;

create table if not exists public.business_page_settings (
  id boolean primary key default true check (id),
  owner_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.business_page_settings (id, owner_ids)
values (true, array['a77386ef-91a7-4cda-bfc4-ff14dbdffa36']::uuid[])
on conflict (id) do nothing;

create or replace function public.is_business_owner()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select coalesce(auth.uid() = any (select unnest(owner_ids) from public.business_page_settings where id), false);
$$;

create table if not exists public.business_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  email text check (email is null or length(email) <= 200),
  phone text check (phone is null or length(phone) <= 40),
  message text check (message is null or length(message) <= 2000),
  lang text,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.business_chats (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  email text check (email is null or length(email) <= 200),
  phone text check (phone is null or length(phone) <= 40),
  lang text,
  owner_unread int not null default 0,
  last_message_at timestamptz not null default now(),
  last_notified_at timestamptz,
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists business_chats_last_idx on public.business_chats (last_message_at desc);

create table if not exists public.business_chat_messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.business_chats(id) on delete cascade,
  from_owner boolean not null default false,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists business_chat_messages_chat_idx on public.business_chat_messages (chat_id, id);

alter table public.business_page_settings enable row level security;
alter table public.business_contacts enable row level security;
alter table public.business_chats enable row level security;
alter table public.business_chat_messages enable row level security;

drop policy if exists "owners read settings" on public.business_page_settings;
create policy "owners read settings" on public.business_page_settings for select to authenticated using (public.is_business_owner());
drop policy if exists "owners manage contacts" on public.business_contacts;
create policy "owners manage contacts" on public.business_contacts for all to authenticated
  using (public.is_business_owner()) with check (public.is_business_owner());
drop policy if exists "owners manage chats" on public.business_chats;
create policy "owners manage chats" on public.business_chats for all to authenticated
  using (public.is_business_owner()) with check (public.is_business_owner());
drop policy if exists "owners read chat messages" on public.business_chat_messages;
create policy "owners read chat messages" on public.business_chat_messages for select to authenticated
  using (public.is_business_owner());

grant select on public.business_page_settings to authenticated;
grant select, update, delete on public.business_contacts to authenticated;
grant select, update, delete on public.business_chats to authenticated;
grant select on public.business_chat_messages to authenticated;

-- Notify every owner (app bell + phone push; email if they turned it on).
create or replace function public.notify_business_owners(p_title text, p_body text)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.notifications (recipient_id, type, title, body)
  select o, 'business_message', p_title, left(p_body, 300)
  from public.business_page_settings s, unnest(s.owner_ids) o
  where s.id;
$$;
revoke all on function public.notify_business_owners(text, text) from public, anon, authenticated;

-- Contact form.
create or replace function public.submit_business_contact(
  p_name text, p_email text, p_phone text, p_message text, p_lang text default null, p_website text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_email text := nullif(left(btrim(coalesce(p_email, '')), 200), '');
  v_phone text := nullif(left(btrim(coalesce(p_phone, '')), 40), '');
begin
  if coalesce(p_website, '') <> '' then return true; end if; -- honeypot: pretend it worked
  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if v_email is null and v_phone is null then raise exception 'CONTACT_REQUIRED'; end if;
  if (select count(*) from public.business_contacts where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'TOO_MANY';
  end if;
  insert into public.business_contacts (name, email, phone, message, lang)
  values (v_name, v_email, v_phone, nullif(left(btrim(coalesce(p_message, '')), 2000), ''), left(p_lang, 5));
  perform public.notify_business_owners(
    'Aliviatech: ' || v_name,
    concat_ws(' · ', v_email, v_phone, nullif(left(btrim(coalesce(p_message, '')), 200), '')));
  return true;
end;
$$;

-- Start a chat (first message included). Returns the chat token.
create or replace function public.start_business_chat(
  p_name text, p_email text, p_phone text, p_body text, p_lang text default null, p_website text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_chat public.business_chats;
begin
  if coalesce(p_website, '') <> '' then return gen_random_uuid(); end if;
  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if v_body = '' then raise exception 'MESSAGE_REQUIRED'; end if;
  if (select count(*) from public.business_chats where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'TOO_MANY';
  end if;
  insert into public.business_chats (name, email, phone, lang, owner_unread, last_notified_at)
  values (v_name, nullif(left(btrim(coalesce(p_email, '')), 200), ''), nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          left(p_lang, 5), 1, now())
  returning * into v_chat;
  insert into public.business_chat_messages (chat_id, body) values (v_chat.id, v_body);
  perform public.notify_business_owners('💬 Aliviatech: ' || v_name, v_body);
  return v_chat.token;
end;
$$;

-- Visitor sends a message in their chat.
create or replace function public.send_business_chat_message(p_token uuid, p_body text)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_chat public.business_chats;
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_id bigint;
begin
  select * into v_chat from public.business_chats where token = p_token;
  if v_chat.id is null then raise exception 'CHAT_NOT_FOUND'; end if;
  if v_body = '' then raise exception 'MESSAGE_REQUIRED'; end if;
  if (select count(*) from public.business_chat_messages
      where chat_id = v_chat.id and not from_owner and created_at > now() - interval '5 minutes') >= 20 then
    raise exception 'TOO_MANY';
  end if;
  insert into public.business_chat_messages (chat_id, body) values (v_chat.id, v_body) returning id into v_id;
  update public.business_chats
    set owner_unread = owner_unread + 1, last_message_at = now(), closed = false,
        last_notified_at = case when last_notified_at is null or last_notified_at < now() - interval '2 minutes' then now() else last_notified_at end
    where id = v_chat.id;
  -- At most one notification every 2 minutes per chat.
  if v_chat.last_notified_at is null or v_chat.last_notified_at < now() - interval '2 minutes' then
    perform public.notify_business_owners('💬 Aliviatech: ' || v_chat.name, v_body);
  end if;
  return v_id;
end;
$$;

-- Visitor reads their chat (messages after p_after_id).
create or replace function public.get_business_chat(p_token uuid, p_after_id bigint default 0)
returns table (id bigint, from_owner boolean, body text, created_at timestamptz, chat_name text)
language sql
stable security definer
set search_path to 'public'
as $$
  select m.id, m.from_owner, m.body, m.created_at, c.name
  from public.business_chats c
  join public.business_chat_messages m on m.chat_id = c.id
  where c.token = p_token and m.id > coalesce(p_after_id, 0)
  order by m.id
  limit 200;
$$;

-- Owner replies.
create or replace function public.reply_business_chat(p_chat_id uuid, p_body text)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_id bigint;
begin
  if not public.is_business_owner() then raise exception 'NOT_ALLOWED'; end if;
  if v_body = '' then raise exception 'MESSAGE_REQUIRED'; end if;
  insert into public.business_chat_messages (chat_id, from_owner, body) values (p_chat_id, true, v_body) returning id into v_id;
  update public.business_chats set last_message_at = now(), owner_unread = 0 where id = p_chat_id;
  return v_id;
end;
$$;

grant execute on function public.submit_business_contact(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.start_business_chat(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.send_business_chat_message(uuid, text) to anon, authenticated;
grant execute on function public.get_business_chat(uuid, bigint) to anon, authenticated;
grant execute on function public.reply_business_chat(uuid, text) to authenticated;
grant execute on function public.is_business_owner() to authenticated;

-- Owner's inbox updates live.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'business_chat_messages') then
    alter publication supabase_realtime add table public.business_chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'business_contacts') then
    alter publication supabase_realtime add table public.business_contacts;
  end if;
end $$;

commit;

select pg_notify('pgrst', 'reload schema');
