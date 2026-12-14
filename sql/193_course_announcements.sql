-- 193: VPD Academy announcements, per course.
-- A school admin posts an announcement in one course, for everyone who has
-- access to that course (approved enrollment, sql/070) or only for people
-- chosen among them. Students see the announcements meant for them, in the
-- Training page (Announcements) and at the top of the course itself. Each
-- person it is meant for also gets a notification (bell, and push/email
-- per their settings: type 'course_announcement').
-- Posting goes through post_course_announcement() so the announcement,
-- its chosen people and the notifications are written together. Editing
-- the title, message or pin, and deleting, are plain updates/deletes by
-- school admins.

create table if not exists public.course_announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  body text not null default '' check (length(body) <= 10000),
  audience text not null default 'all' check (audience in ('all', 'selected')),
  pinned boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists course_announcements_course_idx on public.course_announcements (course_id, created_at desc);

create table if not exists public.course_announcement_recipients (
  announcement_id uuid not null references public.course_announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (announcement_id, user_id)
);
create index if not exists course_announcement_recipients_user_idx on public.course_announcement_recipients (user_id);

alter table public.course_announcements enable row level security;
alter table public.course_announcement_recipients enable row level security;

-- Recipients: a person sees their own rows; school admins see all.
drop policy if exists "own announcement recipient rows" on public.course_announcement_recipients;
create policy "own announcement recipient rows" on public.course_announcement_recipients for select to authenticated
  using (user_id = auth.uid() or public.is_school_admin());
drop policy if exists "school admins manage announcement recipients" on public.course_announcement_recipients;
create policy "school admins manage announcement recipients" on public.course_announcement_recipients for all to authenticated
  using (public.is_school_admin()) with check (public.is_school_admin());

-- Announcements: school admins see all; a student sees those of a course
-- they have access to, meant for everyone or for them.
drop policy if exists "students read their course announcements" on public.course_announcements;
create policy "students read their course announcements" on public.course_announcements for select to authenticated
  using (
    public.is_school_admin()
    or (
      public.has_approved_enrollment(course_id)
      and (audience = 'all' or exists (
        select 1 from public.course_announcement_recipients r
        where r.announcement_id = course_announcements.id and r.user_id = auth.uid()))
    )
  );
drop policy if exists "school admins edit announcements" on public.course_announcements;
create policy "school admins edit announcements" on public.course_announcements for update to authenticated
  using (public.is_school_admin()) with check (public.is_school_admin());
drop policy if exists "school admins delete announcements" on public.course_announcements;
create policy "school admins delete announcements" on public.course_announcements for delete to authenticated
  using (public.is_school_admin());

grant select, update, delete on public.course_announcements to authenticated;
grant select, insert, delete on public.course_announcement_recipients to authenticated;

-- Post an announcement. p_audience 'all' = everyone with access to the
-- course; 'selected' = only p_recipients (kept only if they have access).
-- Returns the new announcement's id.
create or replace function public.post_course_announcement(
  p_course_id uuid, p_title text, p_body text, p_audience text,
  p_recipients uuid[] default '{}', p_pinned boolean default false)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_course text;
begin
  if not public.is_school_admin() then
    raise exception 'Only school admins can post course announcements';
  end if;
  if p_audience not in ('all', 'selected') then
    raise exception 'Unknown audience';
  end if;
  select title into v_course from public.courses where id = p_course_id;
  if v_course is null then
    raise exception 'Course not found';
  end if;
  if p_audience = 'selected' and not exists (
    select 1 from public.course_enrollments e
    where e.course_id = p_course_id and e.status = 'approved' and e.user_id = any(coalesce(p_recipients, '{}'))) then
    raise exception 'Choose at least one person who has access to this course';
  end if;

  insert into public.course_announcements (course_id, title, body, audience, pinned, created_by)
  values (p_course_id, btrim(p_title), coalesce(p_body, ''), p_audience, coalesce(p_pinned, false), auth.uid())
  returning id into v_id;

  if p_audience = 'selected' then
    insert into public.course_announcement_recipients (announcement_id, user_id)
    select v_id, e.user_id from public.course_enrollments e
    where e.course_id = p_course_id and e.status = 'approved' and e.user_id = any(p_recipients);
  end if;

  insert into public.notifications (recipient_id, type, title, body, source_user_id)
  select e.user_id, 'course_announcement',
         '📣 ' || v_course || ' — ' || btrim(p_title),
         left(coalesce(p_body, ''), 300),
         auth.uid()
  from public.course_enrollments e
  where e.course_id = p_course_id and e.status = 'approved'
    and e.user_id is distinct from auth.uid()
    and (p_audience = 'all' or e.user_id = any(p_recipients));

  return v_id;
end;
$$;
revoke all on function public.post_course_announcement(uuid, text, text, text, uuid[], boolean) from public, anon;
grant execute on function public.post_course_announcement(uuid, text, text, text, uuid[], boolean) to authenticated;

notify pgrst, 'reload schema';
