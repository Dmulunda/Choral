-- Business page (Aliviatech): a contact-form request also opens a
-- conversation in the owner's Chats (Dec 2026).
--
-- submit_business_contact() now creates a business_chats row with the
-- request as its first message (name, email, phone, message), links it
-- from business_contacts.chat_id, sends ONE notification, and returns the
-- chat token so the visitor's page can show the owner's reply in the
-- chat bubble. (Return type changed from boolean to uuid.)

alter table public.business_contacts add column if not exists chat_id uuid references public.business_chats(id) on delete set null;

drop function if exists public.submit_business_contact(text, text, text, text, text, text);

create function public.submit_business_contact(
  p_name text, p_email text, p_phone text, p_message text, p_lang text default null, p_website text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_email text := nullif(left(btrim(coalesce(p_email, '')), 200), '');
  v_phone text := nullif(left(btrim(coalesce(p_phone, '')), 40), '');
  v_msg text := nullif(left(btrim(coalesce(p_message, '')), 2000), '');
  v_fr boolean := coalesce(p_lang, '') like 'fr%';
  v_chat public.business_chats;
  v_body text;
begin
  if coalesce(p_website, '') <> '' then return gen_random_uuid(); end if;
  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if v_email is null and v_phone is null then raise exception 'CONTACT_REQUIRED'; end if;
  if (select count(*) from public.business_contacts where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'TOO_MANY';
  end if;

  v_body := concat_ws(E'\n',
    case when v_fr then '📝 Formulaire de contact' else '📝 Contact form' end,
    (case when v_fr then 'Nom : ' else 'Name: ' end) || v_name,
    case when v_email is not null then (case when v_fr then 'Courriel : ' else 'Email: ' end) || v_email end,
    case when v_phone is not null then (case when v_fr then 'Téléphone : ' else 'Phone: ' end) || v_phone end,
    case when v_msg is not null then E'\n' || v_msg end);
  insert into public.business_chats (name, email, phone, lang, owner_unread, last_notified_at)
  values (v_name, v_email, v_phone, left(p_lang, 5), 1, now())
  returning * into v_chat;
  insert into public.business_chat_messages (chat_id, body) values (v_chat.id, left(v_body, 2000));

  insert into public.business_contacts (name, email, phone, message, lang, chat_id)
  values (v_name, v_email, v_phone, v_msg, left(p_lang, 5), v_chat.id);

  perform public.notify_business_owners(
    '📝 Aliviatech: ' || v_name,
    concat_ws(' · ', v_email, v_phone, left(v_msg, 200)));
  return v_chat.token;
end;
$$;

grant execute on function public.submit_business_contact(text, text, text, text, text, text) to anon, authenticated;
select pg_notify('pgrst', 'reload schema');
