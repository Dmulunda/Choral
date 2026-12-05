# New features on Main (app.eglisevpd.com)

The 15 features built on SaaS, adapted for Main (one church, no tenants).

## Already done (Nov 17, 2026)
- **Database** (`ezrwmplohjvttwosqvrn`): `sql/144` → `sql/156` applied.
  Daily jobs: `send-due-reminders` (8:00 Toronto) and
  `send-pastoral-visit-reminders` (8:05).
- **Server functions deployed:** `broadcast`, `calendar-feed`,
  `online-giving`, `online-giving-webhook`, `event-payment`, `event-emails`.
- **Stripe:** a Connect webhook "VPD Main (app.eglisevpd.com)" points to
  `.../functions/v1/online-giving-webhook` on this project.

## Still needed for card payments (giving + paid events)
In Supabase → this project → Edge Functions → Secrets:
- `STRIPE_SECRET_KEY` — the same Stripe secret key the SaaS project uses.
- `STRIPE_CONNECT_WEBHOOK_SECRET` — the signing secret of the Stripe webhook
  **"VPD Main (app.eglisevpd.com)"** (Stripe → Developers → Webhooks → Reveal).
Optional: `CHURCH_NAME` (default "La Voix de la Puissance Divine").

## Not switched on
- AI writing help (code present, server function not deployed → buttons hidden).
- SMS / WhatsApp (need Twilio secrets).

## Publish
`git push origin main`

## Guest portal and member privacy (November 2026)

Already done on the database:
- sql/157_profile_privacy.sql: guests (no approved department, no global
  role, not marked member) only see their own profile; small groups are
  members-only; get_profiles_private() and get_card_pastor_signature().
- Edge function `public-portal` (public program, public events, sermons,
  social media links).
- sql/159_church_social_links.sql: website, Facebook, YouTube, Instagram,
  TikTok and WhatsApp links on church_branding (edited in Super Admin
  Home -> Change Info).

- Live services: edge function `live-status` + sql/160_live_status_cache.sql.
  It reads the YouTube link from Change Info, checks the channel's /live
  page (cached 60 s) and returns live / upcoming / video id. Pages:
  live.html (dedicated live page), a live banner on welcome.html, and a
  red banner at the top of the member app. (`live-status-debug` was a
  temporary test function; it now returns 410 and can be deleted from
  the Supabase dashboard.)

- AI writing help: sql/161_ai_writer.sql (usage log, 40 requests per
  person per day) and edge function `ai-writer` (Claude Haiku 5.5).
  Needs the ANTHROPIC_API_KEY secret on this project. The "✨ AI help"
  buttons appear by themselves for leaders once the key is set.

- Landing: index.html sends visitors who are not signed in to
  welcome.html (links with ?query or #hash are left alone; the guest
  page's Member sign-in uses index.html?signin=1). Back button on the
  public pages (js/publicBack.js).
- Live countdown: sql/162_live_schedule.sql (Wed 19:00, Fri 18:30,
  Sun 10:30, America/Toronto; edited in Change Info). live-status only
  counts a stream as live when YouTube shows "watching now" (an old
  scheduled waiting room no longer counts).

To finish after `git push origin main` is live:
1. Apply sql/158_profile_private_columns.sql. It hides address, birth
   place, legal name and signature from direct reads. Apply it only
   after the new app code is live (older code reads those columns
   directly and would show "permission denied").
2. Share https://app.eglisevpd.com/welcome.html (QR code at the entrance,
   social media).

## Member app redesign — step 1 (app-wide look)

- New `css/brand.css`, loaded last in index.html: navy/gold/cream palette, Inter + Fraunces, warm card borders, navy primary buttons, gold focus ring.
- Header: navy, logo pill on phones (fixes the header running off the screen); Theme and Help move into the phone menu.
- Sidebar/drawer: navy, gold bar on the active row, coloured initials for ministries, Mode switch reads "Super Admin / Membre".
- Bottom bar: line icons with labels — Home, Schedule, Live (live.html), Directory, Menu. Quick access and Settings moved into the drawer.
- Watermark logo behind the content removed. Brand name unified to "La Voix de la Puissance Divine".
- Saved theme (Change appearance): to match, set it to primary #0B1F3A, text #1B2433, background #F6F4EF, font Inter — the old saved grey background (#8b8b89) overrides the new cream otherwise.

## Member app redesign — step 2 (Home page)

- `sql/163_home_my_services.sql` (applied): `get_my_upcoming_services()` returns the signed-in person's own upcoming serving dates from every board (shifts, Choir, Media & Tech, Sunday school, moderating, preaching); `confirm_my_service()` sets the caller's own pending row to approved. Declining still goes through each board's own flow (it asks for a reason): "Indisponible" opens that department's schedule.
- New `js/components/homeFeed.js`; `js/superAdminHome.js` lays out the page: greeting, next service with Je confirme / Indisponible, quick actions, announcements, this week's program (with live times), live countdown card, and for leaders Gestion (counts) + À traiter + membership requests (the black duplicate block is gone).
- Home widgets use the new card style; the emoji in widget titles are removed.

## Member app redesign — step 3 (page polish)

- Documents: card titles take the full width on phones (were one word per line).
- Wide tables (events, registrations, reports…) keep a readable width and scroll sideways on phones.
- Academy tabs scroll instead of wrapping; the "Créer un planning pour" picker no longer pushes the page wider than the screen.
- Calendar day headings: "Mercredi 18 novembre" (was "Mercredi 18 Novembre").
- Card titles use the display font; form fields get the warm border and gold focus ring.
- offline.html: church logo and gold button, no more ChurchOnPoint; the logo is cached for offline use (sw.js). ChurchOnPoint wording removed from the SMS and online-giving help texts.

## Calendar vs Service teams, Planning button, theme label, online-only services

- `sql/164_calendar_program_and_online_only.sql` (applied):
  - `get_church_calendar()` now includes the Church Program (`church_program_dates`) at the weekly service time with the church address or "Online (YouTube)", and no longer lists department duty rosters (`department_shifts`, Choir service plans) except for departments flagged `is_public_calendar`.
  - `live_schedule` slots carry `online_only`; Wednesday 19:00 is online only, Friday and Sunday at the church.
- Calendar: "Programme" kind, sentence-case titles, intro line. Service Program renamed "Équipes de service / Service teams" with an intro line.
- Phone bottom bar "Planning" from Home: opens the schedule of the department you serve in next (else your first department, else the calendar).
- Theme button: shows what it switches to, with "Mode sombre / Mode clair" in the phone menu and as a label on wide screens.
- Place shown on the Home live card and this week, the guest page countdown and the live page; Change Info has an "Online only" box per service time.

## Monthly schedule clean-up

- `sql/165_cleanup_old_schedules.sql` (applied): `cleanup_old_schedules()` + pg_cron job `cleanup-old-schedules` (1st of each month, 04:15 UTC). Deletes schedules dated more than one month ago: department shifts/assignments, Media & Tech, Ecodem worker assignments (sessions and children's check-ins kept), preaching schedule, Choir service plans, availability. Program, events, attendance, offerings and sermons are kept.
- To stop it: `select cron.unschedule('cleanup-old-schedules');`

## Sermons: show only the sermon part of a livestream

- `sql/166_sermon_video_clip.sql` (applied): `sermons.video_start_seconds` / `video_end_seconds` (optional, end after start).
- `js/utils/videoClip.js`: YouTube id from any link (watch, youtu.be, /live/, /embed/, /shorts/), time parsing (1:05:30, 65:30, 3930, 1h05m30s), embed URL with start/end.
- Sermons form: "Partie à montrer" with Début / Fin, Aperçu player with "Début ici / Fin ici" (YouTube IFrame API), start filled from a pasted `&t=` link. "Regarder" plays inside the app limited to that part; "Ouvrir sur YouTube" starts at the sermon.
- Guest page: sermon links open the YouTube player limited to that part. `public-portal` (deployed, v4) returns the two fields.

## Projection redesign (Media & Tech)

- Console layout: navy toolbar (Open screen, Black screen, Themes, local folder) with a "Screen connected / not open" pill; sources on the left (pill tabs); sticky right column with 16:9 Preview and On-screen monitors that use the real background/theme, a big "Send to screen" button and Previous/Next.
- Shortcuts (ignored while typing): → / Space / PageDown next, ← / PageUp previous, Enter send preview, B or "." black screen, Esc clear preview — works with presentation clickers.
- Projector window (projector.html): pings the console every 3 s and says bye on close; fade-in on new content (not on text-size changes); church logo when idle; bolder text and reference.
- Performance: object URLs cached per file instead of created on every render (was leaking memory with PDF/image slides); text-size slider sends at most once per frame.

## Verse listening (projection) made reliable

`js/utils/voiceVerseDetector.js` rewritten:
- Keeps the last ~40 words across Chrome's sentence breaks, and also checks interim results, so a reference split over two results or still being spoken is caught.
- Whole-word book matching (no more "luc" inside "lucide"), scans every mention and keeps the most recent one, longest name first ("1 Jean" before "Jean").
- Extra spoken forms: Psaume/Psalm, Isaïe, Actes des apôtres, Cantique, Révélation/Revelations, Matthieu/Mathieu, "première épître de…", "évangile selon…", "1er/2e/3e", "chapitre premier", "verset 1er", "3.16 / 3,16".
- The same reference within a minute is suggested once.
- Restarts with back-off when Chrome ends the session; precise errors (mic refused, no mic, no internet, stopped) instead of always "mic refused".
Console: French (Canada) recognition by default, a live "Entendu : « … »" line, corrected hint (Chrome sends audio to Google; needs internet).

## Projection: songs for the Media team, big countdown text

- `sql/167_media_team_songs.sql` (applied): approved Media & Tech members can read the song library and add/edit songs (not delete). Before, only Choir members could read and Choir admins write, so the Media team saw an empty list.
- With a local media folder connected, the whole song library (with lyrics) is copied to `projection-songs-cache.json` in that folder; without internet the song list is read from that copy.
- Countdown on the projector: the written line starts large (7vw) and wraps, the clock 16vw; both follow the Media theme size and the console's text-size slider; shrinks only if it would not fit.

## Menu, access by role, to-do card, scrolling update notes

- Access (decided by the church): Events, Flyers, Projection and Equipment only for Media & Tech admins (and Super Admin) — menu, quick access and direct links. Supplies for every department admin (and Cleaning members); `sql/168` (applied) makes `department_supplies` per-department. Inventory page for every department admin (RLS shows their departments' items). Pastoral visits unchanged (pastoral team only).
- Menu: the active ministry's pages are nested right under its row; clicking a ministry always opens its home page (Dashboard).
- "À faire / To do" card on Home and on each ministry's home page: services waiting for an answer (or "check your schedule"), and "add your availability" when nothing is entered for the rest of the month or, from a week before a new month, for next month. Each line can be hidden for the day.
- Update dialog: notes scroll inside the dialog, buttons always visible; version.txt keeps the 12 latest notes.

## Flyers: Canva-style editor

- No SQL. Everything runs in the browser; heavy tools load only when used (pdf.js for PDF flyers, Tesseract.js for reading text, @imgly/background-removal for the AI cut-out, about 40 MB the first time).
- "Edit an old flyer": opens a JPG/PNG/PDF (first page), resizes the page to its shape and puts it as a locked background. "Make the words editable" (beta) reads each line of text (French + English) and places an editable text box over a patch in the surrounding colour.
- Format menu in the toolbar (new sizes: Instagram portrait, Facebook/WhatsApp post, Facebook cover, 16:9 screen, half-letter, or custom); content is rescaled and kept centred.
- Text: grouped Google Fonts, bold/italic/underline, upper/lower case, alignment, letter and line spacing, outline, shadow, highlight, transparency. Photos: replace, fill the page, flip, crop to circle/rounded, brightness/contrast/saturation/blur/black and white, remove a colour, remove background (beta). Shapes: rectangle, rounded, circle, triangle, line with fill/outline/corners. Position: layers, align to page, lock, duplicate. Undo/redo (50 steps), keyboard shortcuts, drag-and-drop photos, colour picker from the screen (Chrome/Edge).
- Fix: saved flyers now keep their custom properties (Fabric 6 `toJSON()` ignored the property list; now `toObject()`), and downloads are at the real page size instead of the on-screen zoom.

## Flyers: big pictures no longer fail

- Cause: the `flyers` storage bucket accepted 10 MB max (PNG/JPEG/WebP only), and big PNGs, PDF pages or phone photos went over it.
- Every picture is now re-encoded in the browser before upload (max 2400 px, about 6 MB max, steps down if needed): JPEG for photos, PNG only when the picture has transparency. iPhone HEIC opens where the browser supports it; otherwise a clear message asks for JPG.
- `sql/169_flyers_bucket_25mb.sql` (applied): bucket limit 25 MB and GIF accepted, as a safety margin.

## Uploads: safe file names

- Supabase Storage refuses keys with spaces, accents or curly apostrophes ("Invalid key"). New `js/utils/safeFileName.js` cleans the name used in the storage path (extension kept); the original name is still saved where a feature shows it (`file_name`, `pdf_file_name`). Used in rules documents, lesson PDFs, reimbursement receipts, budget files, profile photos and uniform photos. The flyer editor already cleans names since the previous update; lesson videos are cleaned by the course-video-r2 function.

## Calendar: daily repeat

- Calendar "+ Add" form: new "Repeat" (does not repeat / every day / every week / every month) with "Repeat until"; one `calendar_items` row per date (daily up to 92, weekly/monthly up to 52), inserted together. No SQL.
- Service program board: Recurring now offers Daily (up to 92 dates) besides Weekly and Monthly.

## Update bar instead of pop-up

- `js/versionCheck.js`: a non-critical new version now shows a thin bar at the bottom ("New version available · Update now · ✕") instead of the modal with the notes list. Critical versions still reload after a short notice. version.txt keeps its notes (no longer displayed).

## Second YouTube channel for the live page

- `sql/170_second_youtube_channel.sql` (applied): `church_branding.youtube2_url`.
- Change Info: new "YouTube (2nd channel)" field under the first YouTube link.
- `live-status` (deployed): checks the first channel, then the second; the first live one is returned (`channel_index` 1 or 2), so when both are live the first channel wins. Cache key covers both links.
- `public-portal` (deployed) and the welcome page: the second channel is listed with the social links.

## Phone notifications (November 26, 2026)
- `send-push` deployed (JWT check OFF: the notifications trigger calls it
  with the cron secret). New VAPID key pair: the public key is in
  `js/pushNotifications.js`; both keys are stored in the database Vault
  (`vapid_public_key`, `vapid_private_key`, `sql/172`), which `send-push`
  and `broadcast` read. (Function secrets `VAPID_PUBLIC_KEY` /
  `VAPID_PRIVATE_KEY` would take priority if ever set; leave them unset.)
  Phones that had turned notifications on with the old key move to the new
  one automatically the next time they open the app.
- `sql/171` applied: every new notification (absence, assignment, pastor
  meeting, letter, replacement, reminders...) is pushed to the person's
  phone, unless they turned that type off. Communication Hub broadcasts keep
  their own "Push" option. Notifications are on Realtime, so the app pops
  them up the moment they arrive.
- Check the setup any time (SQL editor):
  `select net.http_post(url := 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/send-push', headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='notification_cron_secret')), body := '{"kind":"health"}'::jsonb);`
  then read `net._http_response`: `{"vapid":true,"devices":N}`.

## "We're live" alert and AI writing (November 26, 2026)
- `sql/173` applied: notification type `live_started`, table
  `live_announcements`, `announce_live_stream()`, and the pg_cron job
  `check-live-status` (every 2 minutes). `live-status` announces each new
  stream once to every member (bell, pop-up, phone; tapping opens the Live
  page). Members can turn it off: bell → settings → "The church is live".
- `ai-writer` redeployed with two new tasks, `correct` (spelling/grammar
  only) and `formal`; the ✨ bar now also appears in department
  announcements and in private messages (leaders only, 40 a day each).

## "Seen by", messaging and private groups (November 26, 2026)
- `sql/174` applied: `content_views`, `mark_content_seen`, `content_seen_counts`,
  `content_seen_report` ("👁 Seen x/y" on announcements, documents, programs).
- `sql/175` applied: message requests (`can_message_user`, `request_to_message`,
  `respond_message_request`), attachments on `direct_messages`, private groups
  (`chat_groups`, `chat_group_members`, `group_messages`), bucket
  `chat-attachments` (25 MB, private), push triggers for new messages,
  Realtime on the chat tables. `send-push` redeployed (kinds `direct_message`,
  `group_message`; message requests open Messages → Requests).
- Rule change: members who are not leaders now send a request before writing
  to someone new (existing conversations keep working). Leaders (pastoral
  team, department admins/secretaries) write to anyone.
- `sql/176` applied: scheduled meetings (`meetings`, `meeting_invitees`,
  `create_meeting`, `add_meeting_invitees`, `respond_meeting`,
  `set_meeting_role`, `cancel_meeting`), reminders the day before and 15
  minutes before (pg_cron `send-meeting-reminders`, every 5 minutes).
  Video meetings use a private Jitsi room opened in its own tab (meet.jit.si
  limits embedding inside other apps); Zoom/Meet links and in-person
  meetings are also supported. `send-push` redeployed (meeting
  notifications open Messages → Meetings).

## Streaming page with Restream (Main only, November 26, 2026)
- `sql/177` applied (`restream_connection`, `can_manage_streaming`,
  `get_restream_app`). Edge function `restream` deployed (JWT check OFF;
  it checks the caller itself). New page "Streaming" for Media & Tech
  admins and Super Admin (js/streamingPage.js).
- One-time setup:
  1. https://developers.restream.io → sign in with the church's Restream
     account → create an application. Redirect URI:
     `https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/restream`
  2. Store its Client ID and Client Secret in Vault (SQL editor):
     `select vault.create_secret('<client id>', 'restream_client_id', 'Restream app id');`
     `select vault.create_secret('<client secret>', 'restream_client_secret', 'Restream app secret');`
  3. In the app: Streaming → Connect Restream → sign in → Allow.

## Flyers: download for everyone + Create with AI (Dec 1, 2026)
- **Download** button on every flyer card and in the editor, for Media & Tech admins and Super Admin only: pick a size
  (Instagram, Facebook, YouTube thumbnail, 16:9, original), whole-with-blurred-edges
  or fill-and-crop, and PNG/JPG/PDF.
- **✨ Create with AI** (flyer managers): 2–3 flyers in, one editable flyer out.
  Server function `ai-flyer` (deployed, uses `ANTHROPIC_API_KEY`; model
  `AI_FLYER_MODEL`, default `claude-sonnet-5-5`; 15 per person per day,
  logged in `ai_usage_log` as task `flyer`). Nothing else to set up.

## Service flyers (Dec 4, 2026)
- `sql/179_service_flyers.sql` (applied): table `service_flyers`, function
  `is_media_admin()` (Media & Tech admins + Super Admin manage; everyone reads).
- Media & Tech → **Service flyers** tab, and a button on the Flyers page.
  In a flyer's Download dialog: **Add to a service**.
- Projection → Media → Image lists today's and the next 14 days' service
  flyers, then the calendar (Church Program) flyers, converted to 16:9.
