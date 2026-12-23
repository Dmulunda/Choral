-- 199: (1) photos + condition for inventory and supplies; (2) documents
-- attached to announcements; (3) department settings for department
-- admins; (4) "Leader" = admin powers without prayer requests;
-- (5) "My tasks": anything assigned to someone, transferable to any
-- member. Needs 195-198 and 199a (task_assigned type).

-- ---------------------------------------------------------------- (1)
alter table public.equipment_items add column if not exists photo_path text;
alter table public.department_supplies
  add column if not exists photo_path text,
  add column if not exists condition text not null default 'good'
    check (condition in ('new', 'good', 'worn', 'damaged', 'expired'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inventory-photos', 'inventory-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create policy "members upload inventory photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'inventory-photos');
create policy "uploaders change inventory photos" on storage.objects
  for update to authenticated using (bucket_id = 'inventory-photos' and owner = auth.uid());
create policy "uploaders or leaders remove inventory photos" on storage.objects
  for delete to authenticated using (bucket_id = 'inventory-photos'
    and (owner = auth.uid() or public.is_pastoral_team() or public.is_any_department_admin()));

-- ---------------------------------------------------------------- (2)
alter table public.department_announcements
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;
alter table public.course_announcements
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;

insert into storage.buckets (id, name, public, file_size_limit)
values ('announcement-files', 'announcement-files', false, 26214400)
on conflict (id) do nothing;

create policy "posters upload announcement files" on storage.objects
  for insert to authenticated with check (bucket_id = 'announcement-files');
-- A file opens for whoever can read an announcement that carries it
-- (the announcements' own read rules apply inside these sub-queries).
create policy "readers open announcement files" on storage.objects
  for select to authenticated using (bucket_id = 'announcement-files' and (
    owner = auth.uid()
    or exists (select 1 from public.department_announcements a where a.attachment_path = storage.objects.name)
    or exists (select 1 from public.course_announcements c where c.attachment_path = storage.objects.name)));
create policy "uploaders remove announcement files" on storage.objects
  for delete to authenticated using (bucket_id = 'announcement-files'
    and (owner = auth.uid() or public.is_super_admin() or public.is_school_admin()));

-- ---------------------------------------------------------------- (3)
-- Department admins change their own department's name (as shown in the
-- app, EN/FR), online meeting link and public-calendar switch.
create or replace function public.set_department_settings(
  p_department_id uuid, p_name_en text, p_name_fr text, p_meeting_link text, p_is_public_calendar boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_key text;
begin
  if not (public.is_super_admin() or public.can_write_department(p_department_id)) then
    raise exception 'Only this department''s admins can change its settings';
  end if;
  select key into v_key from public.departments where id = p_department_id;
  if v_key is null then raise exception 'Department not found'; end if;
  if p_meeting_link is not null and p_meeting_link <> '' and p_meeting_link !~* '^https?://' then
    raise exception 'The meeting link must start with https://';
  end if;

  update public.departments
  set meeting_link = nullif(trim(p_meeting_link), ''),
      is_public_calendar = coalesce(p_is_public_calendar, is_public_calendar)
  where id = p_department_id;

  if coalesce(trim(p_name_en), '') <> '' or coalesce(trim(p_name_fr), '') <> '' then
    insert into public.menu_labels (key, label_en, label_fr, updated_by, updated_at)
    values ('department.' || v_key, left(trim(coalesce(nullif(trim(p_name_en), ''), p_name_fr)), 80),
            left(trim(coalesce(nullif(trim(p_name_fr), ''), p_name_en)), 80), auth.uid(), now())
    on conflict (key) do update set label_en = excluded.label_en, label_fr = excluded.label_fr,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
end;
$$;
grant execute on function public.set_department_settings(uuid, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------- (4)
-- "Leader": stored as role admin + hide_sensitive, so every admin right
-- in the department comes with it; prayer requests are taken away below.
alter table public.department_memberships
  add column if not exists hide_sensitive boolean not null default false;

-- True for someone whose only way to prayer requests would be a
-- Leader membership of Intercession.
create or replace function public.is_restricted_prayer_leader()
returns boolean
language sql stable
security definer
set search_path to 'public'
as $$
  select exists (
      select 1 from public.department_memberships dm
      join public.departments d on d.id = dm.department_id and d.key = 'intercession'
      where dm.user_id = auth.uid() and dm.status = 'approved' and dm.hide_sensitive)
    and not (public.is_pastoral_team() or public.is_church_admin());
$$;
grant execute on function public.is_restricted_prayer_leader() to authenticated;

create policy "leaders do not see prayer requests" on public.prayer_requests
  as restrictive for select
  using (user_id = auth.uid() or assigned_to = auth.uid() or not public.is_restricted_prayer_leader());
create policy "leaders do not handle prayer requests" on public.prayer_requests
  as restrictive for update
  using (assigned_to = auth.uid() or not public.is_restricted_prayer_leader());
create policy "leaders do not see urgent prayer cases" on public.urgent_prayer_cases
  as restrictive for select
  using (created_by = auth.uid() or public.is_urgent_prayer_case_viewer(id) or not public.is_restricted_prayer_leader());

-- Prayer alerts skip Leaders.
create or replace function public._dept_prayer_handler_ids(p_dept uuid)
returns uuid[]
language sql stable
security definer
set search_path to 'public'
as $$
  select coalesce(array_agg(distinct dm.user_id), '{}')
  from public.department_memberships dm
  join public.profiles p on p.id = dm.user_id and p.removed_at is null
  where dm.department_id = p_dept and dm.status = 'approved'
    and dm.role in ('admin', 'secretary') and not dm.hide_sensitive;
$$;
revoke all on function public._dept_prayer_handler_ids(uuid) from public, anon, authenticated;

create or replace function public.notify_prayer_request()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_dept uuid;
  v_who text;
  v_n integer;
begin
  select id into v_dept from public.departments where key = 'intercession';

  if tg_op = 'INSERT' then
    if new.is_private then
      perform public._notify_many(public._pastor_ids(), 'prayer_request',
        '🙏 Private prayer request / Demande de prière privée',
        'A private prayer request was received. Open the prayer queue to read it. / Une demande privée a été reçue.',
        new.user_id, null, './?panel=prayer-queue');
      return new;
    end if;

    v_who := case when coalesce(new.is_anonymous, false) then 'Anonymous / Anonyme'
                  else coalesce(nullif(trim(new.name), ''), (select full_name from public.profiles where id = new.user_id), 'Someone / Quelqu''un') end;
    v_n := public._notify_many(case when v_dept is null then '{}'::uuid[] else public._dept_prayer_handler_ids(v_dept) end, 'prayer_request',
      '🙏 New prayer request / Nouvelle demande de prière',
      v_who || ': ' || left(coalesce(new.request_text, ''), 160),
      new.user_id, v_dept, './?open=dept-dashboard&dept=intercession&panel=prayer-queue');
    if v_n = 0 then
      perform public._notify_many(public._pastor_ids(), 'prayer_request',
        '🙏 New prayer request / Nouvelle demande de prière',
        v_who || ': ' || left(coalesce(new.request_text, ''), 160),
        new.user_id, null, './?panel=prayer-queue');
    end if;
    return new;
  end if;

  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to then
    perform public._notify_many(array[new.assigned_to], 'task_assigned',
      '🙏 A prayer request was given to you / Une demande de prière vous a été confiée',
      case when new.is_private then 'Private request / Demande privée' else left(coalesce(new.request_text, ''), 160) end,
      auth.uid(), null, './?open=my-tasks');
  end if;

  if new.status = 'prayed' and old.status is distinct from 'prayed' and new.user_id is not null then
    perform public._notify_many(array[new.user_id], 'request_update',
      '🙏 We prayed for your request / Nous avons prié pour votre demande',
      left(coalesce(new.request_text, ''), 160), new.handled_by, null, null);
  end if;
  return new;
exception when others then
  raise warning 'notify_prayer_request: %', sqlerrm;
  return new;
end;
$$;

-- ---------------------------------------------------------------- (5)
-- Things given to someone that have no "assigned to" of their own
-- (a document to read, any other case): one row per hand-over.
create table if not exists public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('document', 'other')),
  ref_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  note text check (char_length(note) <= 1000),
  assigned_to uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null default auth.uid(),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists task_assignments_to_idx on public.task_assignments (assigned_to, status);
alter table public.task_assignments enable row level security;

create policy "own task assignments" on public.task_assignments
  for select using (assigned_to = auth.uid() or assigned_by = auth.uid() or public.is_pastoral_team());
create policy "task assignments are given by the sender" on public.task_assignments
  for insert with check (assigned_by = auth.uid());
create policy "task assignments are updated by either side" on public.task_assignments
  for update using (assigned_to = auth.uid() or assigned_by = auth.uid())
  with check (assigned_to is not null);
grant select, insert, update on public.task_assignments to authenticated;

-- A document given to someone can be opened by them.
create policy "documents given to me are readable" on public.church_documents
  for select using (exists (select 1 from public.task_assignments a
    where a.kind = 'document' and a.ref_id = church_documents.id and a.assigned_to = auth.uid()));
create policy "files of documents given to me are readable" on storage.objects
  for select to authenticated using (bucket_id = 'church-documents' and exists (
    select 1 from public.church_documents d join public.task_assignments a on a.kind = 'document' and a.ref_id = d.id
    where d.file_path = storage.objects.name and a.assigned_to = auth.uid()));

-- The person a prayer request is given to can read it and mark it prayed.
create policy "prayer requests are readable by the person given them" on public.prayer_requests
  for select using (assigned_to = auth.uid());
create policy "prayer requests are updated by the person given them" on public.prayer_requests
  for update using (assigned_to = auth.uid()) with check (true);

create or replace function public.task_assigned_notify()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if tg_op = 'UPDATE' and new.assigned_to is not distinct from old.assigned_to then return new; end if;
  perform public._notify_many(array[new.assigned_to], 'task_assigned',
    '📌 ' || new.title, coalesce(new.note, 'Given to you / Confié à vous'),
    auth.uid(), null, './?open=my-tasks');
  return new;
exception when others then
  raise warning 'task_assigned_notify: %', sqlerrm;
  return new;
end;
$$;
create trigger task_assigned_notify
  after insert or update of assigned_to on public.task_assignments
  for each row execute function public.task_assigned_notify();

-- Hand something to another member: a prayer request, a visitor to
-- follow up, a pastoral visit, an urgent prayer case or an assignment.
create or replace function public.transfer_task(p_kind text, p_id uuid, p_to uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_me uuid := auth.uid();
  r record;
  v_name text;
begin
  if p_to is null or not exists (select 1 from public.profiles where id = p_to and removed_at is null) then
    raise exception 'Choose an active member';
  end if;
  select full_name into v_name from public.profiles where id = v_me;

  if p_kind = 'prayer' then
    select * into r from public.prayer_requests where id = p_id;
    if r.id is null then raise exception 'Not found'; end if;
    if not (r.assigned_to = v_me or public.is_pastoral_team()
            or (not r.is_private and not public.is_restricted_prayer_leader()
                and public.can_manage_department((select id from public.departments where key = 'intercession')))) then
      raise exception 'You cannot transfer this prayer request';
    end if;
    -- A private request only goes to the pastoral team.
    if r.is_private and not exists (select 1 from public.profiles p where p.id = p_to and
        (p.global_role::text in ('super_admin', 'pastor_admin', 'church_secretary') or coalesce(p.can_manage_pastoral_cases, false))) then
      raise exception 'A private prayer request can only be given to the pastoral team';
    end if;
    update public.prayer_requests set assigned_to = p_to,
      admin_note = case when coalesce(trim(p_note), '') = '' then admin_note
                        else concat_ws(E'\n', admin_note, coalesce(v_name, '') || ': ' || trim(p_note)) end
    where id = p_id;

  elsif p_kind = 'guest' then
    if not public._can_handle_guest(p_id) then raise exception 'You cannot transfer this visitor'; end if;
    update public.guest_follow_ups set assigned_to = p_to, assigned_at = now(), updated_at = now() where id = p_id;
    if coalesce(trim(p_note), '') <> '' then
      insert into public.guest_follow_up_notes (guest_follow_up_id, author_id, note) values (p_id, v_me, '➡️ ' || trim(p_note));
    end if;

  elsif p_kind = 'visit' then
    select * into r from public.pastoral_visits where id = p_id;
    if r.id is null then raise exception 'Not found'; end if;
    if not (r.assigned_to = v_me or public.is_pastoral_team()) then raise exception 'You cannot transfer this visit'; end if;
    update public.pastoral_visits set assigned_to = p_to, updated_at = now(),
      notes = case when coalesce(trim(p_note), '') = '' then notes else concat_ws(E'\n', notes, coalesce(v_name, '') || ': ' || trim(p_note)) end
    where id = p_id;

  elsif p_kind = 'urgent' then
    if not (public.can_manage_urgent_prayer_case(p_id) or public.is_urgent_prayer_case_viewer(p_id)) then
      raise exception 'You cannot share this case';
    end if;
    insert into public.urgent_prayer_case_viewers (case_id, user_id, added_by) values (p_id, p_to, v_me)
    on conflict do nothing;

  elsif p_kind = 'assignment' then
    select * into r from public.task_assignments where id = p_id;
    if r.id is null or not (r.assigned_to = v_me or r.assigned_by = v_me) then raise exception 'You cannot transfer this'; end if;
    update public.task_assignments set assigned_to = p_to, assigned_by = v_me, status = 'open', done_at = null,
      note = coalesce(nullif(trim(p_note), ''), note) where id = p_id;

  else
    raise exception 'Unknown kind %', p_kind;
  end if;
end;
$$;
grant execute on function public.transfer_task(text, uuid, uuid, text) to authenticated;

-- Mark something done from My tasks.
create or replace function public.complete_task(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if p_kind = 'prayer' then
    update public.prayer_requests set status = 'prayed', handled_by = auth.uid(), handled_at = now()
    where id = p_id and (assigned_to = auth.uid() or public.is_pastoral_team());
  elsif p_kind = 'visit' then
    update public.pastoral_visits set status = 'done', visited_on = coalesce(visited_on, current_date), updated_at = now()
    where id = p_id and (assigned_to = auth.uid() or public.is_pastoral_team());
  elsif p_kind = 'guest' then
    if not public._can_handle_guest(p_id) then raise exception 'Not allowed'; end if;
    update public.guest_follow_ups set follow_up_completed_at = now(), follow_up_completed_by = auth.uid(), updated_at = now() where id = p_id;
  elsif p_kind = 'assignment' then
    update public.task_assignments set status = 'done', done_at = now() where id = p_id and assigned_to = auth.uid();
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  if not found then raise exception 'Not allowed'; end if;
end;
$$;
grant execute on function public.complete_task(text, uuid) to authenticated;
