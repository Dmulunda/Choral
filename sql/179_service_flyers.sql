-- Service flyers (Dec 2026).
--
-- Media admins choose the flyers to show at a church service: a service
-- date, a title, a note and the image (uploaded, or saved from a flyer
-- made in Flyers). The Projection tool lists them for that day.
-- Images live in the public 'flyers' bucket under service-flyers/
-- (already writable by flyer managers, sql/099).

begin;

create or replace function public.is_media_admin()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select
    public.is_super_admin()
    or exists (
      select 1
      from public.department_memberships m
      join public.departments d on d.id = m.department_id
      where m.user_id = auth.uid() and m.status = 'approved'
        and m.role = 'admin' and d.key = 'media_tech'
    );
$$;

create table if not exists public.service_flyers (
  id uuid primary key default gen_random_uuid(),
  service_date date not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  notes text check (notes is null or length(notes) <= 500),
  image_path text not null,
  source_flyer_id uuid references public.flyers(id) on delete set null,
  sort_order int not null default 0,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists service_flyers_date_idx on public.service_flyers (service_date, sort_order);

alter table public.service_flyers enable row level security;

drop policy if exists "service flyers readable" on public.service_flyers;
create policy "service flyers readable" on public.service_flyers
  for select to authenticated using (true);

drop policy if exists "media admins manage service flyers" on public.service_flyers;
create policy "media admins manage service flyers" on public.service_flyers
  for all to authenticated
  using (public.is_media_admin())
  with check (public.is_media_admin());

grant select, insert, update, delete on public.service_flyers to authenticated;

commit;

select pg_notify('pgrst', 'reload schema');
