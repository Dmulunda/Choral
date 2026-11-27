-- "Seen by" read receipts (Nov 2026).
--
-- Records who has seen an announcement, a shared document or a church
-- program, and when. The author and leaders can then see who has seen it
-- and who hasn't yet.
--
--  * content_views: one row per (content, person), the first time they saw it.
--  * mark_content_seen(type, ids[]): called by the app when it shows
--    content to the signed-in person. Only records content that person
--    can actually read (same checks as the content's read policy).
--    Repeats are ignored.
--  * content_seen_counts(type, ids[]): seen / audience numbers for the
--    items the caller may report on (others are left out).
--  * content_seen_report(type, id): the full list for one item: every
--    person in its audience, with viewed_at or null (not seen yet).
--
-- Who may see the report:
--   announcement -> its author, the pastoral team, the department's
--                   admins/secretaries
--   document     -> its author, the pastoral team, anyone who can manage it
--   program      -> its author, the pastoral team, Church Program admins
-- Audience (who "should" see it; silent and removed profiles are left out):
--   announcement -> approved members of the department
--   document     -> everyone / the department's members / the leaders,
--                   following its visibility
--   program      -> every member

begin;

create table if not exists public.content_views (
  content_type text not null check (content_type in ('announcement', 'document', 'program')),
  content_id   uuid not null,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  viewed_at    timestamptz not null default now(),
  primary key (content_type, content_id, user_id)
);
create index if not exists content_views_content_idx on public.content_views (content_type, content_id);
alter table public.content_views enable row level security;

drop policy if exists "people see their own views" on public.content_views;
create policy "people see their own views" on public.content_views
  for select using (user_id = auth.uid());
-- Inserts go through mark_content_seen() only.

create or replace function public.mark_content_seen(p_type text, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or p_ids is null or array_length(p_ids, 1) is null then return; end if;
  -- Only content this person can actually read is recorded (same checks
  -- as the content tables' own read policies).
  if p_type = 'announcement' then
    insert into public.content_views (content_type, content_id, user_id)
    select 'announcement', a.id, auth.uid() from public.department_announcements a
    where a.id = any (p_ids) and public.can_read_department(a.department_id)
    on conflict do nothing;
  elsif p_type = 'document' then
    insert into public.content_views (content_type, content_id, user_id)
    select 'document', d.id, auth.uid() from public.church_documents d
    where d.id = any (p_ids) and public.can_read_church_document(d)
    on conflict do nothing;
  elsif p_type = 'program' then
    insert into public.content_views (content_type, content_id, user_id)
    select 'program', c.id, auth.uid() from public.church_programs c
    where c.id = any (p_ids)
    on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.mark_content_seen(text, uuid[]) from public, anon;
grant execute on function public.mark_content_seen(text, uuid[]) to authenticated;

-- May the caller see the report for this item?
create or replace function public.can_report_content(p_type text, p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_creator uuid;
  v_dept uuid;
begin
  if auth.uid() is null then return false; end if;
  if public.is_pastoral_team() then return true; end if;
  if p_type = 'announcement' then
    select created_by, department_id into v_creator, v_dept from public.department_announcements where id = p_id;
    return v_creator = auth.uid() or exists (
      select 1 from public.department_memberships dm
      where dm.user_id = auth.uid() and dm.department_id = v_dept and dm.status = 'approved' and dm.role in ('admin', 'secretary'));
  elsif p_type = 'document' then
    select created_by, department_id into v_creator, v_dept from public.church_documents where id = p_id;
    return v_creator = auth.uid() or public.can_manage_church_document(v_dept);
  elsif p_type = 'program' then
    select created_by into v_creator from public.church_programs where id = p_id;
    return v_creator = auth.uid() or public.can_write_department((select id from public.departments where key = 'church_program'));
  end if;
  return false;
end;
$$;

-- Who is expected to see the item.
create or replace function public._content_audience(p_type text, p_id uuid)
returns table (user_id uuid)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_dept uuid;
  v_vis text;
begin
  if p_type = 'announcement' then
    select department_id into v_dept from public.department_announcements where id = p_id;
    return query
      select distinct dm.user_id from public.department_memberships dm
      join public.profiles p on p.id = dm.user_id
      where dm.department_id = v_dept and dm.status = 'approved'
        and p.removed_at is null and not coalesce(p.is_silent, false);
  elsif p_type = 'document' then
    select department_id, visibility into v_dept, v_vis from public.church_documents where id = p_id;
    if v_vis = 'department' then
      return query
        select distinct dm.user_id from public.department_memberships dm
        join public.profiles p on p.id = dm.user_id
        where dm.department_id = v_dept and dm.status = 'approved'
          and p.removed_at is null and not coalesce(p.is_silent, false);
    elsif v_vis = 'leaders' then
      return query
        select p.id from public.profiles p
        where p.removed_at is null and not coalesce(p.is_silent, false)
          and (p.global_role in ('super_admin', 'pastor_admin', 'church_secretary')
               or coalesce(p.can_manage_pastoral_cases, false)
               or exists (select 1 from public.department_memberships dm
                          where dm.user_id = p.id and dm.status = 'approved' and dm.role in ('admin', 'secretary')));
    else
      return query
        select p.id from public.profiles p
        where p.removed_at is null and not coalesce(p.is_silent, false);
    end if;
  elsif p_type = 'program' then
    return query
      select p.id from public.profiles p
      where p.removed_at is null and not coalesce(p.is_silent, false);
  end if;
end;
$$;
revoke all on function public._content_audience(text, uuid) from public, anon, authenticated;

create or replace function public.content_seen_counts(p_type text, p_ids uuid[])
returns table (content_id uuid, seen int, audience int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select x.id,
         (select count(*)::int from public._content_audience(p_type, x.id) a
            join public.content_views v on v.content_type = p_type and v.content_id = x.id and v.user_id = a.user_id),
         (select count(*)::int from public._content_audience(p_type, x.id))
  from unnest(p_ids) as x(id)
  where public.can_report_content(p_type, x.id);
$$;
grant execute on function public.content_seen_counts(text, uuid[]) to authenticated;

create or replace function public.content_seen_report(p_type text, p_id uuid)
returns table (user_id uuid, full_name text, viewed_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.user_id, p.full_name, v.viewed_at
  from public._content_audience(p_type, p_id) a
  join public.profiles p on p.id = a.user_id
  left join public.content_views v on v.content_type = p_type and v.content_id = p_id and v.user_id = a.user_id
  where public.can_report_content(p_type, p_id)
  order by v.viewed_at desc nulls last, p.full_name;
$$;
grant execute on function public.content_seen_report(text, uuid) to authenticated;

-- "We're live" alert (sql/173): skip silent profiles (they can't sign in).
create or replace function public.announce_live_stream(p_video_id text, p_title text, p_channel_index int default 1)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  if p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$' then
    return false;
  end if;

  insert into public.live_announcements (video_id, channel_index, title)
  values (p_video_id, p_channel_index, v_title)
  on conflict (video_id) do nothing;
  if not found then
    return false;
  end if;

  insert into public.notifications (recipient_id, type, title, body)
  select p.id,
         'live_started',
         '🔴 En direct maintenant / Live now',
         coalesce(left(v_title, 140) || ' — ', '') || 'Rejoignez-nous / Join us'
  from public.profiles p
  where p.removed_at is null
    and not coalesce(p.is_silent, false)
    and not exists (
      select 1 from public.notification_preferences np
      where np.user_id = p.id and np.notification_type = 'live_started' and np.in_app = false
    );
  return true;
end;
$$;
revoke all on function public.announce_live_stream(text, text, int) from public, anon, authenticated;
grant execute on function public.announce_live_stream(text, text, int) to service_role;

commit;
