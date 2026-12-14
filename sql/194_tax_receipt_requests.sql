-- 194: tax receipt requests from the church website.
-- The website's "Demande de formulaire d'impôts" form (site.js) calls the
-- tax-receipt-request edge function, which stores the request here and
-- either emails the receipt (when the email belongs to a member account
-- whose receipt for that year is issued, sql/saas tax_receipts) or tells
-- the finance team (notification type 'tax_receipt_request'). Finance
-- (can_manage_finance()) sees the requests in Tax / Impôts and marks
-- them handled.

create table if not exists public.tax_receipt_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null check (length(btrim(full_name)) between 2 and 200),
  email text not null check (length(email) between 5 and 254 and position('@' in email) > 1),
  phone text check (phone is null or length(phone) <= 40),
  address text check (address is null or length(address) <= 400),
  fiscal_year int not null check (fiscal_year between 2000 and 2100),
  message text check (message is null or length(message) <= 2000),
  lang text not null default 'fr' check (lang in ('fr', 'en')),
  member_id uuid references public.profiles(id) on delete set null,
  status text not null default 'forwarded' check (status in ('sent', 'forwarded', 'handled')),
  ip_hash text,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz
);
create index if not exists tax_receipt_requests_created_idx on public.tax_receipt_requests (created_at desc);
create index if not exists tax_receipt_requests_email_idx on public.tax_receipt_requests (lower(email), created_at desc);

alter table public.tax_receipt_requests enable row level security;
drop policy if exists "finance reads tax receipt requests" on public.tax_receipt_requests;
create policy "finance reads tax receipt requests" on public.tax_receipt_requests for select to authenticated
  using (public.can_manage_finance());
drop policy if exists "finance updates tax receipt requests" on public.tax_receipt_requests;
create policy "finance updates tax receipt requests" on public.tax_receipt_requests for update to authenticated
  using (public.can_manage_finance()) with check (public.can_manage_finance());
grant select, update on public.tax_receipt_requests to authenticated;

-- The member account whose sign-in email is p_email (edge function only).
create or replace function public.tax_request_find_member(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select p.id
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(btrim(p_email)) and p.removed_at is null
  limit 1;
$$;
revoke all on function public.tax_request_find_member(text) from public, anon, authenticated;
grant execute on function public.tax_request_find_member(text) to service_role;

-- Everyone who can manage finance (same people as can_manage_finance()):
-- super admins, pastor admins, the church secretary, and the Finance
-- department's admins and secretaries (edge function only).
create or replace function public.finance_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id from public.profiles p
  where p.removed_at is null and p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary')
  union
  select dm.user_id from public.department_memberships dm
  join public.departments d on d.id = dm.department_id and d.key = 'finance'
  join public.profiles p on p.id = dm.user_id and p.removed_at is null
  where dm.status = 'approved' and dm.role in ('admin', 'secretary');
$$;
revoke all on function public.finance_team_ids() from public, anon, authenticated;
grant execute on function public.finance_team_ids() to service_role;

notify pgrst, 'reload schema';
