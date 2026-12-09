-- Messages: emoji reactions (Dec 2026). Applied as "187_chat_reactions".
-- One reaction per person per message (👍 ❤️ 😂 😮 😢 🙏); choosing
-- another replaces it, the same one again removes it (in the app).
-- Visible to whoever can see the message (both people of a private chat,
-- members of a group). Removed with their message. Realtime enabled.

create or replace function public.can_see_chat_message(p_kind text, p_message_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select case p_kind
    when 'dm' then exists (select 1 from public.direct_messages m
                           where m.id = p_message_id and (m.sender_id = auth.uid() or m.recipient_id = auth.uid()))
    when 'group' then exists (select 1 from public.group_messages m
                              where m.id = p_message_id and public.is_group_member(m.group_id))
    else false end;
$$;

create table if not exists public.chat_reactions (
  kind text not null check (kind in ('dm', 'group')),
  message_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at timestamptz not null default now(),
  primary key (kind, message_id, user_id)
);
create index if not exists chat_reactions_message_idx on public.chat_reactions (message_id);

alter table public.chat_reactions enable row level security;
drop policy if exists "see reactions on visible messages" on public.chat_reactions;
create policy "see reactions on visible messages" on public.chat_reactions for select to authenticated
  using (public.can_see_chat_message(kind, message_id));
drop policy if exists "react on visible messages" on public.chat_reactions;
create policy "react on visible messages" on public.chat_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_chat_message(kind, message_id));
drop policy if exists "change own reaction" on public.chat_reactions;
create policy "change own reaction" on public.chat_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_chat_message(kind, message_id));
drop policy if exists "remove own reaction" on public.chat_reactions;
create policy "remove own reaction" on public.chat_reactions for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, update, delete on public.chat_reactions to authenticated;

create or replace function public.chat_reactions_cleanup()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  delete from public.chat_reactions where message_id = old.id;
  return old;
end;
$$;
drop trigger if exists chat_reactions_cleanup_dm on public.direct_messages;
create trigger chat_reactions_cleanup_dm after delete on public.direct_messages for each row execute function public.chat_reactions_cleanup();
drop trigger if exists chat_reactions_cleanup_group on public.group_messages;
create trigger chat_reactions_cleanup_group after delete on public.group_messages for each row execute function public.chat_reactions_cleanup();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_reactions') then
    alter publication supabase_realtime add table public.chat_reactions;
  end if;
end $$;
alter table public.chat_reactions replica identity full;
select pg_notify('pgrst', 'reload schema');
