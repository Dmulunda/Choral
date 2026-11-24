-- 170: a second YouTube channel for the live page (Main). The live
-- check looks at youtube_url first, then youtube2_url; when both are
-- live at the same time, the first channel is shown. The second channel
-- is also listed with the social links on the welcome page.
alter table public.church_branding add column if not exists youtube2_url text;
alter table public.church_branding drop constraint if exists church_branding_youtube2_https;
alter table public.church_branding add constraint church_branding_youtube2_https
  check (youtube2_url is null or youtube2_url ~ '^https://[^\s]+$');
