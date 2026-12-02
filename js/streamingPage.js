// Streaming page (Main only): control the church's Restream account.
// vMix → Restream → YouTube, Facebook, … (sql/177, supabase/functions/restream).
// For Media & Tech admins and the Super Admin (same as Events/Flyers).
//
//  * Connect Restream once (Restream's own login page).
//  * Platforms: each connected platform with an on/off switch. Restream
//    applies it right away, even during a broadcast.
//  * Title & description: set on every platform that is on.
//  * vMix settings: server address and stream key (hidden until shown).
//  * Live status. Members get the "We're live" alert automatically
//    (sql/173) when the church is live on YouTube.
import { getEffectiveSupabase } from './departments.js';
import { t } from './i18n.js';

function esc(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}

const ERRORS = {
  not_allowed: 'stream.errNotAllowed',
  not_connected: 'stream.errNotConnected',
  reconnect_needed: 'stream.errReconnect',
  app_not_configured: 'stream.errNotConfigured',
};

async function call(supabase, action, extra = {}) {
  const { data, error } = await supabase.functions.invoke('restream', { body: { action, ...extra } });
  if (error) {
    let code = '';
    try { code = (await error.context?.json?.())?.error || ''; } catch { /* no body */ }
    const key = ERRORS[code];
    throw new Error(key ? t(key) : (code || error.message));
  }
  if (data?.error) throw new Error(ERRORS[data.error] ? t(ERRORS[data.error]) : data.error);
  return data;
}

const CARD = 'bg-white rounded-xl shadow p-4 sm:p-5';
const REDIRECT_URI = 'https://ezrwmplohjvttwosqvrn.supabase.co/functions/v1/restream';

export async function renderStreamingTab() {
  const supabase = getEffectiveSupabase();
  const container = document.querySelector('#streaming-content');
  container.innerHTML = `<p class="text-slate-500">${esc(t('common.loading'))}</p>`;

  let status;
  try {
    status = await call(supabase, 'status');
  } catch (e) {
    container.innerHTML = `<div class="${CARD}"><p class="text-rose-600 text-sm">${esc(e.message)}</p></div>`;
    return;
  }

  // Live now? Our own YouTube check (live-status) plus Restream's events.
  let ytLive = false;
  try {
    const { data } = await supabase.functions.invoke('live-status', { body: {} });
    ytLive = !!data?.live;
  } catch { /* ignore */ }
  const isLive = ytLive || !!status.live;

  const liveCard = `<div class="${CARD} flex items-center gap-3">
    <span class="w-3 h-3 rounded-full ${isLive ? 'bg-rose-500 animate-pulse' : 'bg-slate-300'}"></span>
    <div class="flex-1">
      <p class="font-semibold text-slate-900">${esc(isLive ? t('stream.liveNow') : t('stream.notLive'))}</p>
      <p class="text-xs text-slate-500">${esc(t('stream.alertNote'))}</p>
    </div>
    <button type="button" data-refresh class="px-3 py-1.5 rounded-lg border border-slate-200 text-sm">↻ ${esc(t('stream.refresh'))}</button>
  </div>`;

  if (!status.configured) {
    container.innerHTML = `<div class="space-y-4">${liveCard}
      <div class="${CARD}">
        <h2 class="font-semibold text-slate-900 mb-1">Restream</h2>
        <p class="text-sm text-slate-600 mb-3">${esc(t('stream.notConfigured'))}</p>
        <ol class="text-sm text-slate-700 list-decimal pl-5 space-y-1.5">
          <li>${esc(t('stream.setup1'))} <a href="https://developers.restream.io/" target="_blank" rel="noopener" class="text-indigo-600 underline">developers.restream.io</a></li>
          <li>${esc(t('stream.setup2'))}
            <div class="flex items-center gap-2 mt-1"><code class="flex-1 min-w-0 truncate bg-slate-100 rounded px-2 py-1.5 text-xs">${esc(REDIRECT_URI)}</code>
            <button type="button" data-copy-redirect class="px-2 py-1 rounded border border-slate-300 text-xs">${esc(t('stream.copy'))}</button></div></li>
          <li>${esc(t('stream.setup3'))}</li>
          <li>${esc(t('stream.setup4'))}</li>
        </ol>
      </div></div>`;
    container.querySelector('[data-refresh]').addEventListener('click', renderStreamingTab);
    container.querySelector('[data-copy-redirect]').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(REDIRECT_URI); e.target.textContent = '✓'; } catch { /* not allowed */ }
    });
    return;
  }

  if (!status.connected) {
    container.innerHTML = `<div class="space-y-4">${liveCard}
      <div class="${CARD}">
        <h2 class="font-semibold text-slate-900 mb-1">Restream</h2>
        <p class="text-sm text-slate-600 mb-3">${esc(t('stream.connectIntro'))}</p>
        <button type="button" data-connect class="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold">${esc(t('stream.connect'))}</button>
        <p data-status class="text-sm text-rose-600 mt-2"></p>
      </div></div>`;
    container.querySelector('[data-refresh]').addEventListener('click', renderStreamingTab);
    container.querySelector('[data-connect]').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const { url } = await call(supabase, 'connect');
        window.location.href = url;
      } catch (err) {
        container.querySelector('[data-status]').textContent = err.message;
        e.target.disabled = false;
      }
    });
    return;
  }

  const channels = status.channels || [];
  const activeCount = channels.filter((c) => c.active).length;
  container.innerHTML = `<div class="space-y-4">
    ${liveCard}

    <div class="${CARD}">
      <div class="flex items-center justify-between gap-2 mb-1">
        <h2 class="font-semibold text-slate-900">${esc(t('stream.platforms'))}</h2>
        <span data-active-count class="text-xs text-slate-500">${esc(t('stream.activeCount', { n: activeCount, total: channels.length }))}</span>
      </div>
      <p class="text-xs text-slate-500 mb-3">${esc(t('stream.platformsHint'))}</p>
      ${channels.length ? `<ul class="divide-y divide-slate-100">${channels.map((c) => `
        <li class="flex items-center gap-3 py-2.5" data-channel="${c.id}">
          ${c.platform_image ? `<img src="${esc(c.platform_image)}" alt="" class="w-8 h-8 rounded" />` : '<span class="w-8 h-8 rounded bg-slate-100 flex items-center justify-center">📡</span>'}
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-slate-900 truncate">${esc(c.name || '—')}</p>
            <p class="text-xs text-slate-500">${esc(c.platform || '')}${c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener" class="text-indigo-600 underline">${esc(t('stream.open'))}</a>` : ''}</p>
          </div>
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" data-toggle class="sr-only peer" ${c.active ? 'checked' : ''} />
            <span class="w-11 h-6 rounded-full bg-slate-300 peer-checked:bg-emerald-500 transition-colors"></span>
            <span class="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"></span>
          </label>
        </li>`).join('')}</ul>` : `<p class="text-sm text-slate-500">${esc(t('stream.noPlatforms'))}</p>`}
      <a href="https://app.restream.io/" target="_blank" rel="noopener" class="inline-block mt-3 text-sm font-medium text-indigo-600">+ ${esc(t('stream.addPlatform'))}</a>
      <p data-toggle-status class="text-xs text-rose-600 mt-1"></p>
    </div>

    <div class="${CARD}">
      <h2 class="font-semibold text-slate-900 mb-1">${esc(t('stream.titleHeading'))}</h2>
      <p class="text-xs text-slate-500 mb-3">${esc(t('stream.titleHint'))}</p>
      <input type="text" data-title maxlength="140" placeholder="${esc(t('stream.titlePlaceholder'))}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
      <textarea data-desc rows="3" maxlength="4000" placeholder="${esc(t('stream.descPlaceholder'))}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></textarea>
      <button type="button" data-apply class="mt-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">${esc(t('stream.apply'))}</button>
      <p data-meta-status class="text-sm mt-2"></p>
    </div>

    <div class="${CARD}">
      <h2 class="font-semibold text-slate-900 mb-1">${esc(t('stream.vmixHeading'))}</h2>
      <p class="text-xs text-slate-500 mb-3">${esc(t('stream.vmixHint'))}</p>
      <button type="button" data-show-key class="px-3 py-1.5 rounded-lg border border-slate-300 text-sm">🔑 ${esc(t('stream.showKey'))}</button>
      <div data-key-box></div>
    </div>

    <div class="${CARD} text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
      <span>${esc(t('stream.connectedAs', { account: status.account?.name || status.account?.email || 'Restream' }))}${status.account?.connected_by ? ` · ${esc(t('stream.connectedBy', { name: status.account.connected_by }))}` : ''}</span>
      <button type="button" data-disconnect class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold">${esc(t('stream.disconnect'))}</button>
    </div>
  </div>`;

  container.querySelector('[data-refresh]').addEventListener('click', renderStreamingTab);

  container.querySelectorAll('[data-channel]').forEach((li) => {
    const box = li.querySelector('[data-toggle]');
    box.addEventListener('change', async () => {
      box.disabled = true;
      const msg = container.querySelector('[data-toggle-status]');
      msg.textContent = '';
      try {
        await call(supabase, 'toggle', { channel_id: Number(li.dataset.channel), active: box.checked });
        const n = container.querySelectorAll('[data-toggle]:checked').length;
        const counter = container.querySelector('[data-active-count]');
        if (counter) counter.textContent = t('stream.activeCount', { n, total: channels.length });
      } catch (e) {
        box.checked = !box.checked;
        msg.textContent = e.message;
      } finally {
        box.disabled = false;
      }
    });
  });

  container.querySelector('[data-apply]').addEventListener('click', async (e) => {
    const out = container.querySelector('[data-meta-status]');
    const title = container.querySelector('[data-title]').value.trim();
    if (!title) { out.className = 'text-sm mt-2 text-rose-600'; out.textContent = t('stream.needTitle'); return; }
    e.target.disabled = true;
    out.className = 'text-sm mt-2 text-slate-500';
    out.textContent = t('common.loading');
    try {
      const { results } = await call(supabase, 'meta', { title, description: container.querySelector('[data-desc]').value });
      const ok = results.filter((r) => r.ok).map((r) => r.name);
      const bad = results.filter((r) => !r.ok).map((r) => r.name);
      out.className = `text-sm mt-2 ${bad.length ? 'text-amber-700' : 'text-emerald-700'}`;
      out.textContent = results.length
        ? `${ok.length ? `✅ ${t('stream.appliedTo', { list: ok.join(', ') })}` : ''}${bad.length ? ` ⚠️ ${t('stream.notAppliedTo', { list: bad.join(', ') })}` : ''}`
        : t('stream.noActive');
    } catch (err) {
      out.className = 'text-sm mt-2 text-rose-600';
      out.textContent = err.message;
    } finally {
      e.target.disabled = false;
    }
  });

  container.querySelector('[data-show-key]').addEventListener('click', async (e) => {
    const box = container.querySelector('[data-key-box]');
    if (box.innerHTML) { box.innerHTML = ''; return; }
    e.target.disabled = true;
    try {
      const k = await call(supabase, 'stream_key');
      const row = (label, value) => `<div class="mt-3">
        <p class="text-xs font-semibold text-slate-500">${esc(label)}</p>
        <div class="flex items-center gap-2"><code class="flex-1 min-w-0 truncate bg-slate-100 rounded px-2 py-1.5 text-xs">${esc(value)}</code>
        <button type="button" data-copy="${esc(value)}" class="px-2 py-1 rounded border border-slate-300 text-xs">${esc(t('stream.copy'))}</button></div></div>`;
      box.innerHTML = `${row(t('stream.server'), k.server)}${k.stream_key ? row(t('stream.key'), k.stream_key) : ''}
        <ol class="mt-3 text-xs text-slate-600 list-decimal pl-5 space-y-0.5">
          <li>${esc(t('stream.vmixStep1'))}</li><li>${esc(t('stream.vmixStep2'))}</li><li>${esc(t('stream.vmixStep3'))}</li>
        </ol>
        <p class="text-[11px] text-amber-700 mt-2">${esc(t('stream.keySecret'))}</p>`;
      box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = '✓'; } catch { /* not allowed */ }
      }));
    } catch (err) {
      box.innerHTML = `<p class="text-sm text-rose-600 mt-2">${esc(err.message)}</p>`;
    } finally {
      e.target.disabled = false;
    }
  });

  container.querySelector('[data-disconnect]').addEventListener('click', async () => {
    if (!window.confirm(t('stream.confirmDisconnect'))) return;
    try { await call(supabase, 'disconnect'); } catch (err) { alert(err.message); }
    renderStreamingTab();
  });
}
