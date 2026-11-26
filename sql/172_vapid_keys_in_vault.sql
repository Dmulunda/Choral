-- Web Push (VAPID) keys kept in Vault (applied Nov 26, 2026).
--
-- send-push and broadcast read the keys from the function secrets
-- VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY when those are set, otherwise from
-- these two Vault secrets through get_vapid_keys(), which only the service
-- role (the edge functions) can call.
--
-- The key VALUES are not in this file. They were stored once with:
--   select vault.create_secret('<public key>',  'vapid_public_key',  'Web Push public key (js/pushNotifications.js)');
--   select vault.create_secret('<private key>', 'vapid_private_key', 'Web Push private key (send-push, broadcast)');
-- The public key must match VAPID_PUBLIC_KEY in js/pushNotifications.js.
-- To replace a key later: select vault.update_secret(id, '<new value>')
-- with the id from vault.secrets where name = 'vapid_private_key'.

create or replace function public.get_vapid_keys()
returns table (public_key text, private_key text)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key'),
    (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private_key');
$$;
revoke all on function public.get_vapid_keys() from public, anon, authenticated;
grant execute on function public.get_vapid_keys() to service_role;
