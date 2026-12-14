-- 192: everything on the church website (site.html) can be changed from
-- the app. site_content (one row) holds the text in French and English,
-- the photos (gallery, community work, pastors, team, worship-service
-- posters, books, courses...) and the contact and giving details, as JSON
-- (js/siteContent.js has the shape and the starting content). Anyone can
-- read it (it is the public website); only the super admin edits it, in
-- Church logo & info -> Edit website (components/siteEditorModal.js), and
-- uploads photos to the site-assets bucket (sql/190).
create table if not exists public.site_content (
  id boolean primary key default true check (id),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object' and length(content::text) <= 200000),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
drop policy if exists "site content is public" on public.site_content;
create policy "site content is public" on public.site_content for select using (true);
drop policy if exists "super admin edits site content" on public.site_content;
create policy "super admin edits site content" on public.site_content for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;

drop policy if exists "super admin uploads site assets" on storage.objects;
create policy "super admin uploads site assets" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-assets' and public.is_super_admin());
drop policy if exists "super admin updates site assets" on storage.objects;
create policy "super admin updates site assets" on storage.objects for update to authenticated
  using (bucket_id = 'site-assets' and public.is_super_admin());
drop policy if exists "super admin deletes site assets" on storage.objects;
create policy "super admin deletes site assets" on storage.objects for delete to authenticated
  using (bucket_id = 'site-assets' and public.is_super_admin());
