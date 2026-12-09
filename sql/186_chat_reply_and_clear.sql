-- Messages: reply to a specific message, and delete a whole conversation
-- at once (Dec 2026). Applied as "186_chat_reply_and_clear" and
-- "186b_clear_chat_marks_read".
--
-- reply_to_id: the message being answered (shown as a quote).
-- chat_clears: "delete conversation" per person — messages up to
-- cleared_at are hidden for that person only; a private chat leaves their
-- list until someone writes again. clear_chat() can also delete the
-- caller's own messages in it for everyone, and marks what was unread as
-- read.

alter table public.direct_messages add column if not exists reply_to_id uuid references public.direct_messages(id) on delete set null;
alter table public.group_messages add column if not exists reply_to_id uuid references public.group_messages(id) on delete set null;

create table if not exists public.chat_clears (
  user_id uuid not null references public.profiles(id) on delete cascade,
  conv_key text not null check (conv_key ~ '^(dm|group):[0-9a-f-]{36}$'),
  cleared_at timestamptz not null default now(),
  primary key (user_id, conv_key)
);
alter table public.chat_clears enable row level security;
drop policy if exists "own chat clears" on public.chat_clears;
create policy "own chat clears" on public.chat_clears for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.chat_clears to authenticated;

create or replace function public.clear_chat(p_kind text, p_id uuid, p_delete_mine boolean default false)
returns text[]
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_me uuid := auth.uid();
  v_paths text[] := '{}';
begin
  if v_me is null then raise exception 'NOT_ALLOWED'; end if;
  if p_kind not in ('dm', 'group') then raise exception 'BAD_KIND'; end if;
  if p_kind = 'group' and not public.is_group_member(p_id) then raise exception 'NOT_ALLOWED'; end if;

  insert into public.chat_clears (user_id, conv_key, cleared_at)
  values (v_me, p_kind || ':' || p_id, now())
  on conflict (user_id, conv_key) do update set cleared_at = excluded.cleared_at;

  if p_kind = 'dm' then
    update public.direct_messages set read_at = now()
      where recipient_id = v_me and sender_id = p_id and read_at is null;
  else
    update public.chat_group_members set last_read_at = now() where group_id = p_id and user_id = v_me;
  end if;

  if p_delete_mine then
    if p_kind = 'dm' then
      select coalesce(array_agg(attachment_path) filter (where attachment_path is not null), '{}') into v_paths
        from public.direct_messages where sender_id = v_me and recipient_id = p_id and deleted_at is null;
      update public.direct_messages
        set body = null, attachment_path = null, attachment_name = null, attachment_kind = null, attachment_size = null, deleted_at = now()
        where sender_id = v_me and recipient_id = p_id and deleted_at is null;
    else
      select coalesce(array_agg(attachment_path) filter (where attachment_path is not null), '{}') into v_paths
        from public.group_messages where sender_id = v_me and group_id = p_id and deleted_at is null;
      update public.group_messages
        set body = null, attachment_path = null, attachment_name = null, attachment_kind = null, attachment_size = null, deleted_at = now()
        where sender_id = v_me and group_id = p_id and deleted_at is null;
    end if;
  end if;
  return v_paths;
end;
$$;
grant execute on function public.clear_chat(text, uuid, boolean) to authenticated;
select pg_notify('pgrst', 'reload schema');
