-- 191: on/off switch for the church website (site.html, js/site.js).
-- Off (default): visitors who are not signed in keep landing on the guest
-- page (welcome.html), and site.html sends them there too. On: they land
-- on the church website. A super admin can always look at the website
-- with site.html?preview=1 ("View website" in Church logo & info).
-- church_branding is readable by everyone and managed by the super admin.
alter table public.church_branding add column if not exists site_live boolean not null default false;
