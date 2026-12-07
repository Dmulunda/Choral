-- Business page (Aliviatech): edit and delete chat messages (Dec 2026).
--
-- The owner can edit their own replies (shown as "edited") and delete
-- any message; the visitor's page reloads the conversation when
-- business_chats.changed_at moves (get_business_chat_state). Deleting a
-- whole conversation was already possible (RLS delete on business_chats).
-- Applied with apply_migration "183_business_chat_edit_delete".

alter table public.business_chat_messages add column if not exists edited_at timestamptz;
alter table public.business_chats add column if not exists changed_at timestamptz;

create or replace function public.edit_business_chat_message(p_message_id bigint, p_body text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_body text := left(btrim(coalesce(p_body, '')), 2000);
  v_chat uuid;
begin
  if not public.is_business_owner() then raise exception 'NOT_ALLOWED'; end if;
  if v_body = '' then raise exception 'MESSAGE_REQUIRED'; end if;
  update public.business_chat_messages set body = v_body, edited_at = now()
    where id = p_message_id and from_owner returning chat_id into v_chat;
  if v_chat is null then raise exception 'ONLY_OWN_MESSAGES'; end if;
  update public.business_chats set changed_at = now() where id = v_chat;
end;
$$;

create or replace function public.delete_business_chat_message(p_message_id bigint)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_chat uuid;
begin
  if not public.is_business_owner() then raise exception 'NOT_ALLOWED'; end if;
  delete from public.business_chat_messages where id = p_message_id returning chat_id into v_chat;
  if v_chat is not null then update public.business_chats set changed_at = now() where id = v_chat; end if;
end;
$$;

create or replace function public.get_business_chat_state(p_token uuid, p_after_id bigint default 0)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'found', c.id is not null,
    'changed_at', c.changed_at,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'from_owner', m.from_owner, 'body', m.body,
                                          'created_at', m.created_at, 'edited_at', m.edited_at) order by m.id)
      from (select * from public.business_chat_messages
            where chat_id = c.id and id > coalesce(p_after_id, 0) order by id limit 200) m), '[]'::jsonb))
  from (select 1) x
  left join public.business_chats c on c.token = p_token;
$$;

grant execute on function public.edit_business_chat_message(bigint, text) to authenticated;
grant execute on function public.delete_business_chat_message(bigint) to authenticated;
grant execute on function public.get_business_chat_state(uuid, bigint) to anon, authenticated;
select pg_notify('pgrst', 'reload schema');
