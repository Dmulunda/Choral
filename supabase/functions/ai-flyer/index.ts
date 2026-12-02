// ai-flyer: takes 2–3 flyer images (JPEG base64, shrunk in the browser)
// and asks Claude for ONE new flyer layout that combines them. The reply
// is a plain layout (fractions of the page, allowed fonts only, photos as
// crops of the source images) that flyerEditor.js builds into ordinary,
// editable objects. Only flyer managers (can_manage_flyers) may call it,
// with a per-person daily limit logged in ai_usage_log (task 'flyer').
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const DAILY_LIMIT = 15;
const MAX_IMAGE_B64 = 2_500_000;
const FONTS = ['Montserrat', 'Poppins', 'Inter', 'Raleway', 'Lato', 'Roboto', 'Bebas Neue', 'Anton', 'Oswald', 'Archivo Black',
  'Playfair Display', 'Fraunces', 'Merriweather', 'Cinzel', 'Great Vibes', 'Dancing Script', 'Pacifico', 'Lobster',
  'Arial', 'Georgia', 'Verdana', 'Courier New'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });
}

const crop = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
  required: ['x', 'y', 'w', 'h'],
};
const TOOL = {
  name: 'make_flyer',
  description: 'Return the new flyer layout.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short name for the flyer (event name).' },
      background: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['solid', 'gradient', 'photo'] },
          color: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
          direction: { type: 'string', enum: ['vertical', 'horizontal', 'diagonal'] },
          source: { type: 'integer', description: '0-based index of the source image for a photo background' },
          crop, dim: { type: 'number', description: '0 to 0.8 dark overlay over a photo background' },
        },
        required: ['type'],
      },
      elements: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['text', 'rect', 'circle', 'photo'] },
            left: { type: 'number' }, top: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
            text: { type: 'string' }, role: { type: 'string' },
            fontFamily: { type: 'string', enum: FONTS },
            fontSize: { type: 'number', description: 'Fraction of page height, e.g. 0.06' },
            fontWeight: { type: 'string', enum: ['normal', 'bold'] }, italic: { type: 'boolean' },
            textAlign: { type: 'string', enum: ['left', 'center', 'right'] },
            fill: { type: 'string' }, opacity: { type: 'number' }, radius: { type: 'number' },
            source: { type: 'integer' }, crop, shape: { type: 'string', enum: ['rect', 'circle'] },
          },
          required: ['type', 'left', 'top', 'width', 'height'],
        },
      },
    },
    required: ['background', 'elements'],
  },
};

function system(width: number, height: number) {
  return `You are a church graphic designer. You receive ${'2 or 3'} existing flyers (images, numbered from 0) and must design ONE new flyer that combines their information.
Page: ${width}×${height} px. All positions and sizes are FRACTIONS of the page (0 to 1): left/top/width/height of each element's box; fontSize is a fraction of the page height.
Rules:
- Copy facts EXACTLY as written on the flyers (event names, dates, times, addresses, speaker names, phone numbers, Bible verses). Never invent or "fix" a fact. If the person's instructions ask for something not on the flyers, use their wording.
- If the flyers disagree, prefer the person's instructions, then the most recent-looking information, and keep it short.
- Photos: reuse people/pictures from the sources with type "photo", "source" = image index and "crop" = the fraction of that source image to cut (x,y,w,h). Crop tightly around the photo itself, never around text. Use shape "circle" for speaker portraits when it suits.
- Background: "solid", "gradient" or "photo" (a crop of one source, with "dim" 0.3–0.6 so text stays readable).
- Text: give every separate fact its own text element with a role (title, subtitle, date, time, place, speaker, details, contact). Use fonts from the allowed list only. Good contrast; keep a margin of about 0.05 from the edges; no overlapping text boxes; text must fit its box.
- Colours as #RRGGBB. Use rect/circle shapes for bands, badges and accents. At most 30 elements.
- Make it look modern, clean and clearly different from each source, unless the instructions say otherwise.
Call make_flyer once with the layout.`;
}

const clamp = (n: unknown, lo: number, hi: number, d: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
};
const hex = (c: unknown, d: string) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : d);
function cleanCrop(c: any) {
  const x = clamp(c?.x, 0, 0.98, 0), y = clamp(c?.y, 0, 0.98, 0);
  return { x, y, w: clamp(c?.w, 0.02, 1 - x, 1 - x), h: clamp(c?.h, 0.02, 1 - y, 1 - y) };
}
function sanitize(d: any, nSources: number) {
  const src = (s: unknown) => clamp(Math.round(Number(s)), 0, nSources - 1, 0);
  const bg = d?.background || {};
  const type = ['solid', 'gradient', 'photo'].includes(bg.type) ? bg.type : 'solid';
  const background: any = { type, color: hex(bg.color, '#0B1F3A'), from: hex(bg.from, hex(bg.color, '#0B1F3A')), to: hex(bg.to, '#1E3A8A'),
    direction: ['vertical', 'horizontal', 'diagonal'].includes(bg.direction) ? bg.direction : 'vertical' };
  if (type === 'photo') Object.assign(background, { source: src(bg.source), crop: cleanCrop(bg.crop), dim: clamp(bg.dim, 0, 0.8, 0.4) });
  const elements = (Array.isArray(d?.elements) ? d.elements : []).slice(0, 40).flatMap((e: any) => {
    if (!['text', 'rect', 'circle', 'photo'].includes(e?.type)) return [];
    const left = clamp(e.left, -0.2, 1, 0), top = clamp(e.top, -0.2, 1, 0);
    const base: any = { type: e.type, left, top, width: clamp(e.width, 0.01, 1.2, 0.3), height: clamp(e.height, 0.01, 1.2, 0.1) };
    if (e.type === 'text') {
      const text = String(e.text || '').slice(0, 600).trim();
      if (!text) return [];
      return [{ ...base, text, role: String(e.role || '').slice(0, 20), fontFamily: FONTS.includes(e.fontFamily) ? e.fontFamily : 'Montserrat',
        fontSize: clamp(e.fontSize, 0.012, 0.25, 0.04), fontWeight: e.fontWeight === 'bold' ? 'bold' : 'normal', italic: !!e.italic,
        textAlign: ['left', 'center', 'right'].includes(e.textAlign) ? e.textAlign : 'left', fill: hex(e.fill, '#FFFFFF') }];
    }
    if (e.type === 'photo') return [{ ...base, source: src(e.source), crop: cleanCrop(e.crop), shape: e.shape === 'circle' ? 'circle' : 'rect' }];
    return [{ ...base, fill: hex(e.fill, '#FFFFFF'), opacity: clamp(e.opacity, 0.05, 1, 1), radius: clamp(e.radius, 0, 0.5, 0) }];
  });
  return { title: String(d?.title || '').slice(0, 120), background, elements };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    if (!jwt) return json({ error: 'Missing authorization' }, 401);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: { user }, error: userError } = await admin.auth.getUser(jwt);
    if (userError || !user) return json({ error: 'Invalid session' }, 401);

    const caller = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: canManage, error: permError } = await caller.rpc('can_manage_flyers');
    if (permError || canManage !== true) return json({ error: 'NOT_ALLOWED' }, 403);

    const body = await req.json().catch(() => ({}));
    const images: string[] = (Array.isArray(body.images) ? body.images : []).filter((s: unknown) => typeof s === 'string' && s.length > 100);
    if (images.length < 2 || images.length > 3) return json({ error: 'Send 2 or 3 images' }, 400);
    if (images.some((s) => s.length > MAX_IMAGE_B64)) return json({ error: 'Image too large' }, 413);
    const width = clamp(body.width, 200, 4000, 1080);
    const height = clamp(body.height, 200, 4000, 1080);
    const instructions = String(body.instructions || '').slice(0, 800).trim();

    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from('ai_usage_log').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).eq('task', 'flyer').gte('created_at', since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: 'DAILY_LIMIT' }, 429);

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'ANTHROPIC_API_KEY is not configured' }, 500);
    const workspaceId = Deno.env.get('ANTHROPIC_WORKSPACE_ID');

    const content: unknown[] = [];
    images.forEach((data, i) => {
      content.push({ type: 'text', text: `Source image ${i}:` });
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });
    });
    content.push({ type: 'text', text: instructions ? `Instructions from the person: ${instructions}` : 'No extra instructions.' });

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
        ...(workspaceId ? { 'anthropic-workspace-id': workspaceId } : {}),
      },
      body: JSON.stringify({
        model: Deno.env.get('AI_FLYER_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 6000,
        system: system(width, height),
        tools: [TOOL],
        tool_choice: { type: 'tool', name: 'make_flyer' },
        messages: [{ role: 'user', content }],
      }),
    });
    if (!res.ok) {
      console.error(`ai-flyer Anthropic error ${res.status}: ${await res.text()}`);
      return json({ error: 'AI_FAILED' }, 502);
    }
    const out = await res.json();
    const call = (out.content || []).find((c: { type: string }) => c.type === 'tool_use');
    await admin.from('ai_usage_log').insert({
      user_id: user.id, task: 'flyer',
      input_tokens: out.usage?.input_tokens ?? null, output_tokens: out.usage?.output_tokens ?? null,
    });
    if (!call?.input) return json({ error: 'AI_FAILED' }, 502);
    const design = sanitize(call.input, images.length);
    if (!design.elements.length) return json({ error: 'AI_FAILED' }, 502);
    return json({ design });
  } catch (err) {
    console.error('ai-flyer unexpected error:', err);
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
