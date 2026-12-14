// "Edit website" (super admin): change everything on the church website
// (site.html) — every text in French and English, every photo, and the
// lists (worship services, gallery, community work, pastors, books,
// courses, visit steps, service hours), with add / remove / move up-down.
// The layout of the form comes from SCHEMA in siteContent.js; the result is
// saved as one row in site_content (sql/192), which the website lays over
// its starting content. Photos are shrunk in the browser (max 1600 px,
// JPEG) and uploaded to the public site-assets bucket under vpd/uploads/.
// "Upcoming programs" is not edited here: it follows the church calendar.
// AI translation (Main only, ai-writer's translate_batch): each French /
// English pair has "FR → EN" and "EN → FR" buttons, and each section has
// buttons that translate the whole section one way in a single request.
// Shown only when ai-writer says this person may use it.
// Also opened from the website itself: the super admin sees a pencil on
// each section of site.html, which opens this editor at that section.
// Each course card can be linked to a VPD Academy course (Membership and
// courses): the website's button then opens that course in the app.
import { t, getLang } from '../i18n.js';
import { SCHEMA, mergeContent } from '../siteContent.js';

const BUCKET = 'site-assets';
const MAX_SIDE = 1600;
const MAX_UPLOAD = 15 * 1024 * 1024;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lbl = (v) => (v ? v[getLang() === 'fr' ? 'fr' : 'en'] || v.en : '');
const blankFor = (kind) => (kind === 'text' || kind === 'long' ? { fr: '', en: '' } : kind === 'images' || kind === 'list' ? [] : '');

export function createSiteEditorModal({ supabase, currentUserId, onSaved }) {
  const root = document.createElement('div');
  root.dataset.el = 'site-editor';
  root.className = 'fixed inset-0 z-50 hidden items-stretch justify-center bg-black/50 sm:p-4';
  root.innerHTML = `
    <div class="bg-white text-slate-900 sm:rounded-xl shadow-xl w-full max-w-5xl flex flex-col max-h-full">
      <div class="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
        <h2 class="text-lg font-bold flex-1">${t('siteEdit.title')}</h2>
        <a href="site.html?preview=1" target="_blank" rel="noopener" class="h-10 px-3 rounded-lg border border-slate-300 text-sm font-semibold inline-flex items-center">${t('site.view')}</a>
        <button type="button" data-action="save" class="h-10 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50">${t('siteEdit.save')}</button>
        <button type="button" data-action="close" aria-label="${t('siteEdit.close')}" class="w-10 h-10 text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
      </div>
      <p data-el="status" class="px-5 text-sm empty:hidden pt-2"></p>
      <div class="flex-1 min-h-0 flex flex-col md:flex-row">
        <nav data-el="sections" class="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 p-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto" aria-label="${t('siteEdit.sections')}"></nav>
        <div data-el="body" class="flex-1 overflow-y-auto p-5"></div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const navEl = root.querySelector('[data-el="sections"]');
  const bodyEl = root.querySelector('[data-el="body"]');
  const statusEl = root.querySelector('[data-el="status"]');
  const saveBtn = root.querySelector('[data-action="save"]');
  let content = null;
  let current = SCHEMA[0][0];
  let dirty = false;
  let aiAllowed = false;
  let aiBusy = false;
  let coursesPromise = null;
  // VPD Academy courses, for linking the website's course cards.
  const loadCourses = () => (coursesPromise ||= supabase.from('courses').select('id, title, published').order('title').then(({ data }) => data || [], () => []));

  root.querySelector('[data-action="close"]').addEventListener('click', close);
  saveBtn.addEventListener('click', save);

  function status(text, tone = 'slate') {
    statusEl.className = `px-5 pt-2 text-sm empty:hidden text-${tone}-600`;
    statusEl.textContent = text;
  }
  const touch = () => { dirty = true; status(t('siteEdit.unsaved'), 'amber'); };

  async function load() {
    bodyEl.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;
    const { data, error } = await supabase.from('site_content').select('content').eq('id', true).maybeSingle();
    if (error) {
      bodyEl.innerHTML = `<p class="text-sm text-rose-600">${esc(t('siteEdit.loadFailed', { message: error.message }))}</p>`;
      return;
    }
    content = mergeContent(data?.content);
    aiAllowed = await supabase.functions.invoke('ai-writer', { body: { task: 'ping' } })
      .then(({ data: d }) => Boolean(d?.allowed), () => false);
    dirty = false;
    status('');
    drawNav();
    drawSection();
  }

  function drawNav() {
    navEl.innerHTML = SCHEMA.map(([key, name]) => `<button type="button" data-section="${key}" aria-current="${key === current}" class="shrink-0 text-left h-10 px-3 rounded-lg text-sm whitespace-nowrap ${key === current ? 'bg-indigo-50 text-indigo-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'}">${esc(lbl(name))}</button>`).join('');
    navEl.querySelectorAll('[data-section]').forEach((b) => b.addEventListener('click', () => { current = b.dataset.section; drawNav(); drawSection(); bodyEl.scrollTop = 0; }));
  }

  function drawSection() {
    const [key, name, fields] = SCHEMA.find(([k]) => k === current);
    bodyEl.innerHTML = `<h3 class="text-lg font-bold mb-4">${esc(lbl(name))}</h3>`;
    if (key === 'upcoming') {
      bodyEl.insertAdjacentHTML('beforeend', `<p class="mb-4 text-sm rounded-lg bg-sky-50 text-sky-900 p-3">${t('siteEdit.upcomingHint')}</p>`);
    }
    const obj = content[key];
    const pairs = collectPairs(fields, obj);
    if (aiAllowed && pairs.length) {
      const bar = document.createElement('div');
      bar.className = 'mb-5 flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 p-3';
      bar.innerHTML = `<span class="text-sm text-violet-900 flex-1 min-w-[12rem]">${t('siteEdit.aiSection')}</span>
        <button type="button" data-ai-all="en" class="h-10 px-3 rounded-lg bg-violet-600 text-white text-sm font-semibold disabled:opacity-50">✨ Français → English</button>
        <button type="button" data-ai-all="fr" class="h-10 px-3 rounded-lg bg-violet-600 text-white text-sm font-semibold disabled:opacity-50">✨ English → Français</button>`;
      bar.querySelectorAll('[data-ai-all]').forEach((b) => b.addEventListener('click', () => {
        const target = b.dataset.aiAll;
        const from = target === 'en' ? 'fr' : 'en';
        const todo = collectPairs(fields, obj).filter((v) => v[from].trim());
        if (!todo.length) return;
        if (todo.some((v) => v[target].trim()) && !window.confirm(t('siteEdit.aiReplace', { lang: target === 'en' ? 'English' : 'Français' }))) return;
        translate(todo, target);
      }));
      bodyEl.appendChild(bar);
    }
    fields.forEach((f) => bodyEl.appendChild(fieldEl(f, obj, f.key)));
  }

  // Every { fr, en } text of a section, list items included.
  function collectPairs(fields, obj, out = []) {
    for (const f of fields) {
      const v = obj?.[f.key];
      if ((f.kind === 'text' || f.kind === 'long') && v && typeof v === 'object') out.push(v);
      else if (f.kind === 'list' && Array.isArray(v)) v.forEach((item) => collectPairs(f.item, item, out));
    }
    return out;
  }

  // Translate the `from` side of each pair into `target`, in one request.
  async function translate(pairs, target) {
    if (aiBusy) return;
    const from = target === 'en' ? 'fr' : 'en';
    aiBusy = true;
    root.querySelectorAll('[data-ai-all],[data-ai-one]').forEach((b) => { b.disabled = true; });
    status(t('siteEdit.aiWorking'), 'violet');
    const { data, error } = await supabase.functions.invoke('ai-writer', { body: { task: 'translate_batch', target, items: pairs.map((p) => p[from]) } })
      .then((r) => r, (e) => ({ error: e }));
    aiBusy = false;
    let code = data?.error;
    if (error && !code) code = await error.context?.json?.().then((j) => j?.error, () => null);
    if (error || !Array.isArray(data?.items)) {
      root.querySelectorAll('[data-ai-all],[data-ai-one]').forEach((b) => { b.disabled = false; });
      status(t(code === 'DAILY_LIMIT' ? 'siteEdit.aiLimit' : 'siteEdit.aiFailed'), 'rose');
      return;
    }
    pairs.forEach((p, i) => { p[target] = data.items[i]; });
    dirty = true;
    const y = bodyEl.scrollTop;
    drawSection();
    bodyEl.scrollTop = y;
    status(t('siteEdit.aiDone', { n: pairs.length }), 'emerald');
  }

  // One field of `obj` (obj[k]), drawn by its kind.
  function fieldEl(f, obj, k) {
    const wrap = document.createElement('div');
    wrap.className = 'mb-5';
    const label = `<span class="block text-sm font-semibold text-slate-700 mb-1">${esc(lbl(f.label))}</span>`;
    if (obj[k] === undefined) obj[k] = blankFor(f.kind);

    if (f.kind === 'text' || f.kind === 'long') {
      if (typeof obj[k] !== 'object' || obj[k] === null) obj[k] = { fr: String(obj[k] || ''), en: String(obj[k] || '') };
      const tag = f.kind === 'long' ? 'textarea rows="4"' : 'input type="text"';
      const close = f.kind === 'long' ? '</textarea>' : '';
      wrap.innerHTML = `${label}<div class="grid sm:grid-cols-2 gap-2">${['fr', 'en'].map((l) => `<label class="block"><span class="text-xs text-slate-500">${l === 'fr' ? 'Français' : 'English'}</span>
        ${f.kind === 'long' ? `<${tag} data-l="${l}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">${esc(obj[k][l])}${close}` : `<${tag} data-l="${l}" value="${esc(obj[k][l])}" class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm">`}</label>`).join('')}</div>`;
      wrap.querySelectorAll('[data-l]').forEach((i) => i.addEventListener('input', () => { obj[k][i.dataset.l] = i.value; touch(); }));
      if (aiAllowed) {
        const row = document.createElement('div');
        row.className = 'grid sm:grid-cols-2 gap-2 mt-1';
        row.innerHTML = ['en', 'fr'].map((target) => `<button type="button" data-ai-one="${target}" class="justify-self-start h-9 px-2 rounded-md text-xs font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50">✨ ${target === 'en' ? 'FR → EN' : 'EN → FR'}</button>`).join('');
        row.querySelectorAll('[data-ai-one]').forEach((b) => b.addEventListener('click', () => {
          const target = b.dataset.aiOne;
          if (!obj[k][target === 'en' ? 'fr' : 'en'].trim()) return;
          translate([obj[k]], target);
        }));
        wrap.appendChild(row);
      }
    } else if (f.kind === 'plain') {
      wrap.innerHTML = `<label class="block">${label}<input type="text" value="${esc(typeof obj[k] === 'object' ? (obj[k]?.fr || '') : obj[k])}" class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm"></label>`;
      wrap.querySelector('input').addEventListener('input', (e) => { obj[k] = e.target.value.trim(); touch(); });
    } else if (f.kind === 'course') {
      wrap.innerHTML = `<label class="block">${label}<select class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm bg-white"><option value="">${t('siteEdit.noCourse')}</option></select></label>
        <p class="text-xs text-slate-500 mt-1">${t('siteEdit.courseHint')}</p>`;
      const sel = wrap.querySelector('select');
      loadCourses().then((list) => {
        sel.insertAdjacentHTML('beforeend', list.map((c) => `<option value="${c.id}" ${c.id === obj[k] ? 'selected' : ''}>${esc(c.title)}${c.published ? '' : ` (${t('courses.draft')})`}</option>`).join(''));
      });
      sel.addEventListener('change', () => { obj[k] = sel.value; touch(); });
    } else if (f.kind === 'choice') {
      wrap.innerHTML = `<label class="block">${label}<select class="h-10 border border-slate-300 rounded-lg px-3 text-sm">${f.options.map((o) => `<option value="${o}" ${obj[k] === o ? 'selected' : ''}>${t(`siteEdit.opt.${o}`)}</option>`).join('')}</select></label>`;
      wrap.querySelector('select').addEventListener('change', (e) => { obj[k] = e.target.value; touch(); });
    } else if (f.kind === 'image') {
      const draw = () => {
        wrap.innerHTML = `${label}<div class="flex items-center gap-3 flex-wrap">
          ${obj[k] ? `<img src="${esc(obj[k])}" alt="" class="w-28 h-20 object-cover rounded-lg border border-slate-200 bg-slate-100">` : `<span class="w-28 h-20 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">${t('siteEdit.noPhoto')}</span>`}
          <label class="h-10 px-3 rounded-lg bg-slate-700 text-white text-sm font-semibold inline-flex items-center cursor-pointer hover:bg-slate-800">${t(obj[k] ? 'siteEdit.changePhoto' : 'siteEdit.addPhoto')}<input type="file" accept="image/*" class="sr-only"></label>
          ${obj[k] ? `<button type="button" data-action="rm" class="h-10 px-3 rounded-lg border border-slate-300 text-sm text-rose-700">${t('siteEdit.remove')}</button>` : ''}
          <span data-el="up" class="text-sm text-slate-500"></span></div>`;
        wrap.querySelector('input[type=file]').addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const up = wrap.querySelector('[data-el="up"]');
          up.textContent = t('siteEdit.uploading');
          try { obj[k] = await upload(file); touch(); draw(); } catch (err) { up.className = 'text-sm text-rose-600'; up.textContent = err.message; }
        });
        wrap.querySelector('[data-action="rm"]')?.addEventListener('click', () => { obj[k] = ''; touch(); draw(); });
      };
      draw();
    } else if (f.kind === 'images') {
      if (!Array.isArray(obj[k])) obj[k] = [];
      const arr = obj[k];
      const draw = () => {
        wrap.innerHTML = `${label}<p class="text-xs text-slate-500 mb-2">${t('siteEdit.photoCount', { n: arr.length, max: f.max })}</p>
          <ul class="list-none m-0 p-0 grid grid-cols-2 sm:grid-cols-4 gap-3">${arr.map((u, i) => `<li class="rounded-lg border border-slate-200 overflow-hidden">
            <img src="${esc(u)}" alt="" class="w-full aspect-square object-cover bg-slate-100">
            <div class="flex">${btn('up', i, '↑', t('siteEdit.moveUp'), i === 0)}${btn('down', i, '↓', t('siteEdit.moveDown'), i === arr.length - 1)}${btn('del', i, '✕', t('siteEdit.remove'), false, 'text-rose-700')}</div></li>`).join('')}</ul>
          ${arr.length < f.max ? `<label class="mt-3 h-10 px-3 rounded-lg bg-slate-700 text-white text-sm font-semibold inline-flex items-center cursor-pointer hover:bg-slate-800">${t('siteEdit.addPhotos')}<input type="file" accept="image/*" multiple class="sr-only"></label>` : ''}
          <span data-el="up" class="ml-2 text-sm text-slate-500"></span>`;
        bindMoves(wrap, arr, draw);
        wrap.querySelector('input[type=file]')?.addEventListener('change', async (e) => {
          const files = [...(e.target.files || [])].slice(0, f.max - arr.length);
          const up = wrap.querySelector('[data-el="up"]');
          for (const [n, file] of files.entries()) {
            up.textContent = t('siteEdit.uploadingN', { n: n + 1, total: files.length });
            try { arr.push(await upload(file)); touch(); } catch (err) { up.className = 'ml-2 text-sm text-rose-600'; up.textContent = err.message; return; }
          }
          draw();
        });
      };
      draw();
    } else if (f.kind === 'list') {
      if (!Array.isArray(obj[k])) obj[k] = [];
      const arr = obj[k];
      const draw = () => {
        wrap.innerHTML = `${label}<div data-el="items" class="flex flex-col gap-3"></div>`;
        const itemsEl = wrap.querySelector('[data-el="items"]');
        arr.forEach((item, i) => {
          const card = document.createElement('div');
          card.className = 'rounded-xl border border-slate-200 p-4 bg-slate-50';
          card.innerHTML = `<div class="flex items-center gap-1 mb-3"><span class="flex-1 text-sm font-semibold text-slate-600">#${i + 1}</span>
            ${btn('up', i, '↑', t('siteEdit.moveUp'), i === 0)}${btn('down', i, '↓', t('siteEdit.moveDown'), i === arr.length - 1)}${btn('del', i, t('siteEdit.remove'), t('siteEdit.remove'), false, 'text-rose-700')}</div>`;
          f.item.forEach((sub) => card.appendChild(fieldEl(sub, item, sub.key)));
          itemsEl.appendChild(card);
        });
        bindMoves(wrap, arr, draw, ':scope > div > div > div > [data-move]');
        if (arr.length < f.max) {
          const add = document.createElement('button');
          add.type = 'button';
          add.className = 'mt-3 h-10 px-3 rounded-lg border border-indigo-300 text-indigo-700 text-sm font-semibold';
          add.textContent = t('siteEdit.add');
          add.addEventListener('click', () => {
            arr.push(Object.fromEntries(f.item.map((s) => [s.key, blankFor(s.kind)])));
            touch();
            draw();
          });
          wrap.appendChild(add);
        }
      };
      draw();
    }
    return wrap;
  }

  function btn(action, i, text, aria, disabled, cls = '') {
    return `<button type="button" data-move="${action}" data-i="${i}" aria-label="${esc(aria)}" ${disabled ? 'disabled' : ''} class="flex-1 min-w-[40px] h-10 px-2 text-sm hover:bg-slate-100 disabled:opacity-30 ${cls}">${esc(text)}</button>`;
  }

  // Up / down / remove buttons that belong to this list (not to a nested
  // one). A removal is undone by closing without saving.
  function bindMoves(wrap, arr, draw, selector = '[data-move]') {
    wrap.querySelectorAll(selector).forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      if (b.dataset.move === 'del') {
        arr.splice(i, 1);
      } else {
        const j = b.dataset.move === 'up' ? i - 1 : i + 1;
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      touch();
      draw();
    }));
  }

  // Shrink to MAX_SIDE as a JPEG (PNG kept for small logos / QR codes with
  // transparency), upload, return the public URL.
  async function upload(file) {
    if (!file.type.startsWith('image/')) throw new Error(t('siteEdit.notImage'));
    if (file.size > MAX_UPLOAD) throw new Error(t('siteEdit.tooBig'));
    let blob = file;
    let ext = 'jpg';
    if (file.type === 'image/png' && file.size < 1024 * 1024) ext = 'png';
    else if (file.type === 'image/svg+xml') ext = 'svg';
    else blob = await shrink(file);
    const path = `vpd/uploads/${crypto.randomUUID()}.${ext}`;
    const type = ext === 'png' ? 'image/png' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg';
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: '31536000', upsert: false });
    if (error) throw new Error(t('siteEdit.uploadFailed', { message: error.message }));
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function shrink(file) {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) throw new Error(t('siteEdit.notImage'));
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error(t('siteEdit.notImage')))), 'image/jpeg', 0.85));
  }

  async function save() {
    if (!content) return;
    saveBtn.disabled = true;
    status(t('common.saving'));
    const { error } = await supabase.from('site_content').upsert(
      { id: true, content, updated_by: currentUserId, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
    saveBtn.disabled = false;
    if (error) { status(t('site.saveFailed', { message: error.message }), 'rose'); return; }
    dirty = false;
    status(t('siteEdit.saved'), 'emerald');
    onSaved?.(content);
  }

  // section: open at that part of the website (the pencils on site.html).
  function open(section) {
    if (section && SCHEMA.some(([k]) => k === section)) current = section;
    root.classList.remove('hidden');
    root.classList.add('flex');
    load();
  }

  function close() {
    if (dirty && !window.confirm(t('siteEdit.discard'))) return;
    root.classList.add('hidden');
    root.classList.remove('flex');
  }

  return { open, root };
}
