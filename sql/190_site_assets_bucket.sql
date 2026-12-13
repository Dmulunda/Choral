-- 190: public "site-assets" storage bucket for the church website
-- (site.html, js/site.js). Holds the photos copied from the former Base44
-- site www.vpdottawa.com under vpd/... (logo, worship-time posters,
-- pastors, team, gallery, books, courses), so the page keeps working after
-- that site is cancelled. Public read (images only, 5 MB max); only the
-- service role writes. Applied 2026-12-13.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
