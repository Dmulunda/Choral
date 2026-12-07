-- Messages (private chats and groups): edit and delete (Dec 2026).
--
-- edit_chat_message: the sender changes their own text (marked "edited").
-- delete_chat_message: "deleted for everyone" — the sender (private or
-- group), a group admin (group) or Super Admin. The row stays, shown as
-- "This message was deleted" (so the other side sees it change live);
-- text and attachment are cleared and the attachment path is returned
-- so the app can remove the file.
-- Applied with apply_migration "184_chat_edit_delete".

alter table public.direct_messages add column if not exists edited_at timestamptz, add column if not exists deleted_at timestamptz;
alter table public.group_messages add column if not exists edited_at timestamptz, add column if not exists deleted_at timestamptz;

alter table public.direct_messages drop constraint if exists direct_messages_has_content;
alter table public.direct_messages add constraint direct_messages_has_content
  check (coalesce(btrim(body), '') <> '' or attachment_path is not null or deleted_at is not null);
alter table public.group_messages drop constraint if exists group_messages_check;
alter table public.group_messages add constraint group_messages_check
  check (coalesce(btrim(body), '') <> '' or attachment_path is not null or deleted_at is not null);

create or replace function public.edit_chat_message(p_kind text, p_id uuid, p_body text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_body text := nullif(left(btrim(coalesce(p_body, '')), 4000), '');
  v_n int;
begin
  if p_kind = 'dm' then
    update public.direct_messages set body = v_body, edited_at = now()
      where id = p_id and sender_id = auth.uid() and deleted_at is null
        and (v_body is not null or attachment_path is not null);
  elsif p_kind = 'group' then
    update public.group_messages set body = v_body, edited_at = now()
      where id = p_id and sender_id = auth.uid() and deleted_at is null
        and (v_body is not null or attachment_path is not null);
  else
    raise exception 'BAD_KIND';
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_ALLOWED'; end if;
end;
$$;

create or replace function public.delete_chat_message(p_kind text, p_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_path text;
begin
  if p_kind = 'dm' then
    select attachment_path into v_path from public.direct_messages
      where id = p_id and deleted_at is null and (sender_id = auth.uid() or public.is_super_admin());
    if not found then raise exception 'NOT_ALLOWED'; end if;
    update public.direct_messages
      set body = null, attachment_path = null, attachment_name = null, attachment_kind = null, attachment_size = null, deleted_at = now()
      where id = p_id;
  elsif p_kind = 'group' then
    select attachment_path into v_path from public.group_messages gm
      where gm.id = p_id and gm.deleted_at is null
        and (gm.sender_id = auth.uid() or public.is_group_admin(gm.group_id) or public.is_super_admin());
    if not found then raise exception 'NOT_ALLOWED'; end if;
    update public.group_messages
      set body = null, attachment_path = null, attachment_name = null, attachment_kind = null, attachment_size = null, deleted_at = now()
      where id = p_id;
  else
    raise exception 'BAD_KIND';
  end if;
  return v_path;
end;
$$;

grant execute on function public.edit_chat_message(text, uuid, text) to authenticated;
grant execute on function public.delete_chat_message(text, uuid) to authenticated;
select pg_notify('pgrst', 'reload schema');
