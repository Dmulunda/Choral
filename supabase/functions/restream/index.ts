// restream: the app's Streaming page talks to the church's Restream
// account through this function (sql/177, js/streamingPage.js). Main only.
//
// Restream OAuth app (developers.restream.io → Applications):
//   redirect URI: https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/restream
//   client id / secret: Vault secrets restream_client_id / restream_client_secret
//   (or function secrets RESTREAM_CLIENT_ID / RESTREAM_CLIENT_SECRET).
//
// GET  ?code=…&state=…  Restream's redirect after the login: exchanges the
//                        code, stores the tokens, sends the browser back to
//                        the app's Streaming page.
// POST { action }        signed-in Media & Tech admin or Super Admin only
//                        (can_manage_streaming):
//   'status'      connected?, account, platforms (channels) with on/off,
//                 live now? (in-progress events)
//   'connect'     returns the Restream login URL
//   'disconnect'  forgets the tokens
//   'toggle'      { channel_id, active }  switch a platform on/off
//   'meta'        { title, description }  set on every active platform
//   'stream_key'  server address + stream key for vMix
//
// Deploy with JWT verification OFF (the GET redirect comes from Restream,
// without a Supabase session); every POST checks the caller's JWT itself.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const API = 'https://api.restream.io/v2';
const TOKEN_URL = 'https://api.restream.io/oauth/token';
const LOGIN_URL = 'https://api.restream.io/login';
const REDIRECT_URI = `${Deno.env.get('SUPABASE_URL')}/functions/v1/restream`;
const APP_URL = 'https://app.eglisevpd.com/';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

// deno-lint-ignore no-explicit-any
type Admin = any;

async function getApp(admin: Admin) {
  let id = Deno.env.get('RESTREAM_CLIENT_ID');
  let secret = Deno.env.get('RESTREAM_CLIENT_SECRET');
  if (!id || !secret) {
    const { data } = await admin.rpc('get_restream_app');
    const row = Array.isArray(data) ? data[0] : data;
    id = id || row?.client_id;
    secret = secret || row?.client_secret;
  }
  return id && secret ? { id, secret } : null;
}

async function tokenRequest(app: { id: string; secret: string }, params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${app.id}:${app.secret}`)}`,
    },
    body: new URLSearchParams({ ...params, client_id: app.id, client_secret: app.secret }).toString(),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`restream_token_${res.status}`);
  return body as { access_token: string; refresh_token?: string; expires_in?: number; accessTokenExpiresIn?: number };
}

function expiry(tok: { expires_in?: number; accessTokenExpiresIn?: number }) {
  const secs = Number(tok.expires_in ?? tok.accessTokenExpiresIn ?? 3600);
  return new Date(Date.now() + Math.max(60, secs - 60) * 1000).toISOString();
}

// A valid access token, refreshed when needed.
async function accessToken(admin: Admin) {
  const { data: conn } = await admin.from('restream_connection').select('*').eq('id', true).maybeSingle();
  if (!conn?.access_token) return null;
  if (conn.expires_at && new Date(conn.expires_at).getTime() > Date.now() + 30000) return conn.access_token as string;
  const app = await getApp(admin);
  if (!app || !conn.refresh_token) return null;
  const tok = await tokenRequest(app, { grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  await admin.from('restream_connection').update({
    access_token: tok.access_token,
    refresh_token: tok.refresh_token || conn.refresh_token,
    expires_at: expiry(tok),
  }).eq('id', true);
  return tok.access_token;
}

async function api(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) throw new Error(`restream_api_${res.status}`);
  return body;
}

function page(message: string, ok: boolean) {
  const target = `${APP_URL}?open=streaming`;
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="2;url=${target}"><title>Restream</title></head>
<body style="font-family:system-ui;padding:32px;text-align:center"><p style="font-size:18px">${ok ? '✅' : '⚠️'} ${message}</p>
<p><a href="${target}">Retour à l’application / Back to the app</a></p></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // ---- Restream's redirect after the login ----
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return page('Connexion annulée / Connection cancelled', false);
    const { data: conn } = await admin.from('restream_connection').select('oauth_state, oauth_state_at, oauth_state_by').eq('id', true).maybeSingle();
    const fresh = conn?.oauth_state_at && Date.now() - new Date(conn.oauth_state_at).getTime() < 15 * 60 * 1000;
    if (!conn?.oauth_state || conn.oauth_state !== state || !fresh) return page('Lien expiré, réessayez / Link expired, please try again', false);
    const app = await getApp(admin);
    if (!app) return page('Application Restream non configurée / Restream app not set up', false);
    try {
      const tok = await tokenRequest(app, { grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
      let profile: { username?: string; email?: string } = {};
      try { profile = (await api(tok.access_token, '/user/profile')) as typeof profile; } catch { /* optional */ }
      await admin.from('restream_connection').update({
        access_token: tok.access_token,
        refresh_token: tok.refresh_token ?? null,
        expires_at: expiry(tok),
        account_name: profile.username ?? null,
        account_email: profile.email ?? null,
        connected_by: conn.oauth_state_by,
        connected_at: new Date().toISOString(),
        oauth_state: null,
        oauth_state_at: null,
      }).eq('id', true);
      return page('Restream est connecté / Restream is connected', true);
    } catch (e) {
      console.error('restream callback', e);
      return page('La connexion a échoué / Connection failed', false);
    }
  }

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ---- app actions: Media & Tech admins and Super Admin ----
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  if (!jwt) return json({ error: 'Missing authorization' }, 401);
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: 'Invalid session' }, 401);
  const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: allowed } = await caller.rpc('can_manage_streaming');
  if (allowed !== true) return json({ error: 'not_allowed' }, 403);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');

  try {
    if (action === 'connect') {
      const app = await getApp(admin);
      if (!app) return json({ error: 'app_not_configured' }, 400);
      const state = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
      await admin.from('restream_connection').upsert({ id: true, oauth_state: state, oauth_state_at: new Date().toISOString(), oauth_state_by: user.id });
      const url = `${LOGIN_URL}?response_type=code&client_id=${encodeURIComponent(app.id)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${state}`;
      return json({ url });
    }

    if (action === 'disconnect') {
      await admin.from('restream_connection').update({
        access_token: null, refresh_token: null, expires_at: null, account_name: null, account_email: null,
        connected_by: null, connected_at: null,
      }).eq('id', true);
      return json({ ok: true });
    }

    const app = await getApp(admin);
    const token = await accessToken(admin);
    if (action === 'status') {
      const { data: conn } = await admin.from('restream_connection').select('account_name, account_email, connected_at, connected_by').eq('id', true).maybeSingle();
      if (!token) return json({ configured: !!app, connected: false });
      const [channels, platforms] = await Promise.all([
        api(token, '/user/channel/all') as Promise<Array<Record<string, unknown>>>,
        fetch(`${API}/platform/all`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]);
      const platformById = new Map((platforms as Array<{ id: number; name: string; image?: { png?: string } }>).map((p) => [p.id, p]));
      let live: unknown[] = [];
      try { live = (await api(token, '/user/events/in-progress')) as unknown[]; } catch { live = []; }
      let connectedByName: string | null = null;
      if (conn?.connected_by) {
        const { data: p } = await admin.from('profiles').select('full_name').eq('id', conn.connected_by).maybeSingle();
        connectedByName = p?.full_name ?? null;
      }
      return json({
        configured: true,
        connected: true,
        account: { name: conn?.account_name, email: conn?.account_email, connected_at: conn?.connected_at, connected_by: connectedByName },
        channels: (channels || []).map((c) => ({
          id: c.id,
          name: c.displayName,
          active: !!c.active,
          url: c.url || null,
          platform: platformById.get(Number(c.streamingPlatformId))?.name || null,
          platform_image: platformById.get(Number(c.streamingPlatformId))?.image?.png || null,
        })),
        live: Array.isArray(live) && live.length > 0,
        live_events: Array.isArray(live) ? live.length : 0,
      });
    }

    if (!token) return json({ error: 'not_connected' }, 400);

    if (action === 'toggle') {
      const id = Number(body.channel_id);
      if (!Number.isInteger(id)) return json({ error: 'channel_id is required' }, 400);
      const updated = await api(token, `/user/channel/${id}`, { method: 'PATCH', body: JSON.stringify({ active: !!body.active }) });
      return json({ ok: true, channel: updated });
    }

    if (action === 'meta') {
      const title = String(body.title || '').trim().slice(0, 140);
      const description = String(body.description || '').trim().slice(0, 4000);
      if (!title) return json({ error: 'title is required' }, 400);
      const channels = (await api(token, '/user/channel/all')) as Array<{ id: number; active: boolean; displayName: string }>;
      const results: Array<{ id: number; name: string; ok: boolean }> = [];
      for (const c of channels.filter((x) => x.active)) {
        try {
          await api(token, `/user/channel/${c.id}/meta`, { method: 'PATCH', body: JSON.stringify({ title, description }) });
          results.push({ id: c.id, name: c.displayName, ok: true });
        } catch {
          results.push({ id: c.id, name: c.displayName, ok: false });
        }
      }
      return json({ ok: true, results });
    }

    if (action === 'stream_key') {
      const key = (await api(token, '/user/streamKey')) as { streamKey?: string; srtUrl?: string | null };
      let server = 'rtmp://live.restream.io/live';
      try {
        const ingest = (await api(token, '/user/ingest')) as { ingestId?: number };
        const servers = await fetch(`${API}/server/all`).then((r) => (r.ok ? r.json() : [])) as Array<{ id: number; rtmpUrl?: string; name?: string }>;
        const chosen = servers.find((s) => s.id === ingest?.ingestId);
        if (chosen?.rtmpUrl) server = chosen.rtmpUrl;
      } catch { /* keep the default server */ }
      return json({ server, stream_key: key.streamKey || null, srt_url: key.srtUrl || null });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('restream action', action, msg);
    if (msg.includes('restream_token_') || msg.includes('restream_api_401')) return json({ error: 'reconnect_needed' }, 400);
    return json({ error: msg }, 502);
  }
});
