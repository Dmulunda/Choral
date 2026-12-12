// Reads a service roster from a photo, a PDF or a Word file's text, via
// the Claude API, for js/components/preachingScheduleImport.js. A leader
// uploads a picture of a roster (e.g. a WhatsApp image of the monthly
// "Modérateurs et modératrices" list); this returns dated rows the import
// window shows in its editable preview. Nothing is saved here: the leader
// checks every row, and the browser inserts them with the leader's own
// permissions (RLS on preaching_schedule still applies).
//
// Body: { department_id, today: 'YYYY-MM-DD',
//         file: { kind: 'image' | 'pdf', media_type, data: <base64> }
//         | text: '<plain text from a Word file>' }
// Returns: { title, rows: [{ date, moderator, preacher, theme, bible_verse }] }
//
// Who may call it: a Super Admin, Pastor Admin or Church Secretary, or an
// approved admin/secretary of department_id (the Preaching & Moderation
// board's leaders) -- the same people who can open the import window.
//
// Deploy: `supabase functions deploy read-schedule-file`. Reuses the
// ANTHROPIC_API_KEY / ANTHROPIC_WORKSPACE_ID secrets already set for
// parse-roster-pdf and ai-assistant.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const GLOBAL_ROLES = ['super_admin', 'pastor_admin', 'church_secretary'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BASE64 = 14_000_000; // ~10 MB file

const SYSTEM_PROMPT = `You read a church service roster (a schedule of who serves on which date) from a photo, a PDF or text, and return it as data. Rosters are usually in French, sometimes English. Typical shapes:
- A list of days ("Vendredi 11", "Dimanche 13") each with one person, under a header giving the program name and the period ("PRIÈRE DU MATIN -- Modérateurs -- 1 au 31 janvier 2027"). Here every person is the MODERATOR (modérateur / modératrice).
- Cards or rows per date with "Thème", "Orateur/Oratrice" or "Prédicateur" (the PREACHER), "Modérateur/Modératrice" (the MODERATOR), and sometimes a Bible verse.

Rules:
- Every row needs a full date as YYYY-MM-DD. Take the month and year from the headers (e.g. "Du 4 au 10 janvier", "1 au 31 janvier 2027"). If no year is printed anywhere, use the year of TODAY (given below), or the next year if that month has already passed by more than two months.
- Keep each person's name exactly as written, including a title such as "Fr.", "Sr", "Pst", "Ev." -- do not expand or translate it.
- One row per date and role set. If a date lists only one person and the roster is about moderators, put that person in "moderator" and leave "preacher" null.
- "title" is the program's name as printed (e.g. "Prière du matin"), in normal capitalization (first letter uppercase), or null if none.
- "theme" is the sermon theme for that date if printed, else null. "bible_verse" likewise.
- Skip headers, week labels, logos and anything that is not a dated assignment.

Respond with ONLY a JSON object, no markdown fences and no commentary, exactly:
{"title": "..." or null, "rows": [{"date": "YYYY-MM-DD", "moderator": "..." or null, "preacher": "..." or null, "theme": "..." or null, "bible_verse": "..." or null}]}
Rows in date order.`;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
    const body = await req.json();

    // Server-side checks (the same shared secret send-push accepts) can
    // call it without a user; it saves nothing either way.
    const cronSecret = Deno.env.get('NOTIFICATION_CRON_SECRET');
    const serverCall = Boolean(cronSecret) && req.headers.get('x-cron-secret') === cronSecret;

    let caller = null;
    if (!serverCall) {
      const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      if (!jwt) return json({ error: 'Missing authorization' }, 401);
      ({ data: { user: caller } } = await admin.auth.getUser(jwt));
      if (!caller) return json({ error: 'Invalid session' }, 401);
    }

    let allowed = serverCall;
    if (!allowed) {
      const { data: me } = await admin.from('profiles').select('global_role').eq('id', caller.id).single();
      allowed = GLOBAL_ROLES.includes(me?.global_role);
    }
    if (!allowed && body.department_id) {
      const { data: lead } = await admin.from('department_memberships').select('role')
        .eq('department_id', body.department_id).eq('user_id', caller.id).eq('status', 'approved')
        .in('role', ['admin', 'secretary']).maybeSingle();
      allowed = Boolean(lead);
    }
    if (!allowed) return json({ error: 'Only this department\'s leaders can import a schedule' }, 403);

    const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today || '') ? body.today : new Date().toISOString().slice(0, 10);
    const content = [];
    if (body.file) {
      const { kind, media_type: mediaType, data } = body.file;
      if (typeof data !== 'string' || !data || data.length > MAX_BASE64) return json({ error: 'file_too_large' }, 400);
      if (kind === 'image' && IMAGE_TYPES.includes(mediaType)) {
        content.push({ type: 'image', source: { type: 'base64', media_type: mediaType, data } });
      } else if (kind === 'pdf') {
        content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } });
      } else {
        return json({ error: 'unsupported_file' }, 400);
      }
    } else if (str(body.text)) {
      content.push({ type: 'text', text: `Roster text:\n\n${String(body.text).slice(0, 60000)}` });
    } else {
      return json({ error: 'file or text is required' }, 400);
    }
    content.push({ type: 'text', text: `TODAY is ${today}. Read this roster and return the JSON.` });

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'ANTHROPIC_API_KEY is not configured on this function' }, 500);
    const workspaceId = Deno.env.get('ANTHROPIC_WORKSPACE_ID');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        ...(workspaceId ? { 'anthropic-workspace-id': workspaceId } : {}),
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-5',
        max_tokens: 8192,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content }],
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      console.error(`read-schedule-file: Anthropic HTTP ${res.status}: ${errBody}`);
      return json({ error: 'read_failed' }, 502);
    }
    const out = await res.json();
    const raw = out?.content?.find((b) => b.type === 'text')?.text ?? '';

    let parsed;
    try {
      let cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const a = cleaned.indexOf('{');
      const b = cleaned.lastIndexOf('}');
      if (a !== -1 && b !== -1) cleaned = cleaned.slice(a, b + 1);
      parsed = JSON.parse(cleaned);
    } catch {
      console.error('read-schedule-file: non-JSON reply:', raw.slice(0, 2000));
      return json({ error: 'read_failed' }, 502);
    }

    const rows = (Array.isArray(parsed?.rows) ? parsed.rows : [])
      .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && !Number.isNaN(Date.parse(r.date)))
      .map((r) => ({
        date: r.date,
        moderator: str(r.moderator),
        preacher: str(r.preacher),
        theme: str(r.theme),
        bible_verse: str(r.bible_verse),
      }))
      .filter((r) => r.moderator || r.preacher || r.theme);

    return json({ title: str(parsed?.title), rows });
  } catch (err) {
    console.error('read-schedule-file unexpected error:', err);
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
