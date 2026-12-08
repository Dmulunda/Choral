-- Business page: the company name is spelled "AliviaTech" (Dec 2026).
-- Rewrites the owner-notification titles in the three visitor functions.
-- Applied with apply_migration "185_aliviatech_spelling".
do $$
declare r record;
begin
  for r in select p.oid from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('submit_business_contact', 'start_business_chat', 'send_business_chat_message')
  loop
    execute replace(pg_get_functiondef(r.oid), 'Aliviatech', 'AliviaTech');
  end loop;
end $$;
