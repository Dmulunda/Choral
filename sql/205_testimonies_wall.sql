-- 205: Testimonies wall on the church website (site.html). Anyone can
-- share a testimony, with their name or anonymously; it appears on the
-- wall at once and stays (no automatic removal: the church will decide a
-- rule once it sees how many arrive each month, see testimony_monthly_counts).
-- The pastoral team / super admins are alerted and can hide one.
-- Needs 205a (alert type 'testimony').

create table if not exists public.testimonies (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 10 and 3000),
  name text check (char_length(name) <= 80),
  is_anonymous boolean not null default false,
  lang text check (lang in ('fr', 'en')),
  status text not null default 'published' check (status in ('published', 'hidden')),
  hidden_by uuid references public.profiles(id) on delete set null,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists testimonies_created_idx on public.testimonies (created_at desc);
alter table public.testimonies enable row level security;

create or replace function public.can_moderate_testimonies()
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select public.is_super_admin() or public.is_pastoral_team();
$$;
grant execute on function public.can_moderate_testimonies() to anon, authenticated;

-- Everyone (visitors included) reads the published ones; moderators also
-- see hidden ones. Writes go through the functions below only.
create policy "published testimonies are public" on public.testimonies
  for select using (status = 'published' or public.can_moderate_testimonies());
grant select on public.testimonies to anon, authenticated;

create or replace function public.submit_testimony(p_body text, p_is_anonymous boolean default false, p_name text default null, p_lang text default null, p_honeypot text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_id uuid;
  v_recent integer;
  v_name text := case when coalesce(p_is_anonymous, false) then null else nullif(trim(p_name), '') end;
begin
  -- Hidden field a real visitor never fills: pretend it worked.
  if coalesce(trim(p_honeypot), '') <> '' then return jsonb_build_object('ok', true); end if;
  if char_length(coalesce(trim(p_body), '')) < 10 then raise exception 'Please write a few more words'; end if;
  if char_length(p_body) > 3000 then raise exception 'This testimony is too long (3000 characters at most)'; end if;
  select count(*) into v_recent from public.testimonies where created_at > now() - interval '10 minutes';
  if v_recent >= 15 then raise exception 'Too many testimonies right now, please try again in a few minutes'; end if;

  insert into public.testimonies (body, name, is_anonymous, lang)
  values (trim(p_body), left(v_name, 80), coalesce(p_is_anonymous, false) or v_name is null,
          case when p_lang in ('fr', 'en') then p_lang end)
  returning id into v_id;

  perform public._notify_many(
    (select coalesce(array_agg(id), '{}') from public.profiles
      where removed_at is null and (global_role::text in ('super_admin', 'pastor_admin', 'church_secretary') or coalesce(can_manage_pastoral_cases, false))),
    'testimony',
    '🙌 New testimony / Nouveau témoignage' || coalesce(' — ' || left(v_name, 40), ' — Anonymous / Anonyme'),
    left(trim(p_body), 200), auth.uid(), null, './site.html?preview=1#testimonies');
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
grant execute on function public.submit_testimony(text, boolean, text, text, text) to anon, authenticated;

create or replace function public.set_testimony_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.can_moderate_testimonies() then raise exception 'Not allowed'; end if;
  if p_status not in ('published', 'hidden') then raise exception 'Unknown status'; end if;
  update public.testimonies
  set status = p_status,
      hidden_by = case when p_status = 'hidden' then auth.uid() end,
      hidden_at = case when p_status = 'hidden' then now() end
  where id = p_id;
end;
$$;
grant execute on function public.set_testimony_status(uuid, text) to authenticated;

-- How many arrive each month (to decide later what to keep).
create or replace function public.testimony_monthly_counts()
returns table (month date, received integer, hidden integer)
language sql stable
security definer
set search_path to 'public'
as $$
  select date_trunc('month', created_at at time zone 'America/Toronto')::date, count(*)::int, count(*) filter (where status = 'hidden')::int
  from public.testimonies
  where public.can_moderate_testimonies()
  group by 1 order by 1 desc limit 24;
$$;
grant execute on function public.testimony_monthly_counts() to authenticated;
