// Church logo + contact info (address/email/phone) — Super Admin
// only. Displayed as "Change Info" (logo.title) since it's no longer
// just the logo. The contact email/phone feed send-booking-email's
// reply-to and footer text. Mirrors sandbox2's
// tenantLogoModal.js, but this app has only one church, not many
// tenants: writes to church_branding (a singleton row, id = true) with
// upsert instead of a tenant-scoped update, and the storage path has no
// per-tenant subfolder (church-logo bucket, fixed logo.<ext> at root).
// Returned shape includes `root` (not just `open`) because
// superAdminHome.js tears down every modal on each re-render via
// `currentXModal?.root.remove()` — matches menuCustomizer.js's contract.
import { t } from '../i18n.js';
import { loadChurchBranding } from '../churchBranding.js';
import { createSiteEditorModal } from './siteEditorModal.js';

const BUCKET = 'church-logo';
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];

// Social links shown on the public welcome page (sql/159).
const SOCIAL_FIELDS = ['website_url', 'facebook_url', 'youtube_url', 'youtube2_url', 'instagram_url', 'tiktok_url', 'whatsapp_url'];
const SOCIAL_PLACEHOLDERS = {
  website_url: 'https://www.eglisevpd.com',
  facebook_url: 'https://www.facebook.com/…',
  youtube_url: 'https://www.youtube.com/@…',
  youtube2_url: 'https://www.youtube.com/@…',
  instagram_url: 'https://www.instagram.com/…',
  tiktok_url: 'https://www.tiktok.com/@…',
  whatsapp_url: 'https://whatsapp.com/channel/…',
};

export function createChurchLogoModal({ supabase, currentUserId, onSaved }) {
  const root = document.createElement('div');
  root.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-black/50 p-4';
  root.innerHTML = `
    <div class="bg-white rounded-xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-xl font-bold">${t('logo.title')}</h2>
        <button type="button" data-action="close" class="text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
      </div>
      <div data-el="body"></div>
    </div>
  `;
  document.body.appendChild(root);

  const bodyEl = root.querySelector('[data-el="body"]');
  let siteEditor = null;
  root.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', close));
  root.addEventListener('click', (e) => { if (e.target === root) close(); });

  async function load() {
    bodyEl.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;
    const { data, error } = await supabase.from('church_branding').select('logo_url, address, email, phone, website_url, facebook_url, youtube_url, youtube2_url, instagram_url, tiktok_url, whatsapp_url, live_schedule, site_live').eq('id', true).maybeSingle();
    if (error) {
      bodyEl.innerHTML = `<p class="text-sm text-rose-600">${t('logo.failedToLoad', { message: error.message })}</p>`;
      return;
    }
    render(data?.logo_url || null, data?.address || '', data?.email || '', data?.phone || '', data || {});
  }

  function render(logoUrl, address, email, phone, links = {}) {
    bodyEl.innerHTML = '';

    // Church website on/off (sql/191): while off, visitors keep landing on
    // the guest page; "View website" always opens it (site.html?preview=1).
    const siteSection = document.createElement('div');
    siteSection.className = 'mb-6 pb-6 border-b border-slate-200';
    const drawSite = (live) => {
      siteSection.innerHTML = `
        <h3 class="text-sm font-semibold text-slate-700 mb-1">${t('site.title')}</h3>
        <p class="text-xs text-slate-500 mb-3">${t(live ? 'site.onHint' : 'site.offHint')}</p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" role="switch" aria-checked="${live}" data-action="site-live" class="inline-flex items-center gap-3 h-11 px-3 rounded-lg border ${live ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300 bg-white'}">
            <span class="relative inline-block w-11 h-6 rounded-full transition-colors ${live ? 'bg-emerald-500' : 'bg-slate-300'}"><span class="absolute top-0.5 ${live ? 'left-[22px]' : 'left-0.5'} w-5 h-5 rounded-full bg-white shadow transition-all"></span></span>
            <span class="text-sm font-semibold ${live ? 'text-emerald-800' : 'text-slate-700'}">${t(live ? 'site.on' : 'site.off')}</span>
          </button>
          <a href="site.html?preview=1" target="_blank" rel="noopener" class="h-11 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold inline-flex items-center hover:bg-indigo-700">${t('site.view')}</a>
          <button type="button" data-action="site-edit" class="h-11 px-4 rounded-lg border border-indigo-300 text-indigo-700 text-sm font-semibold hover:bg-indigo-50">✏️ ${t('siteEdit.open')}</button>
        </div>
        <p data-el="site-status" class="text-sm mt-2"></p>`;
      // Text, photos and lists of the website (sql/192): opens on top.
      siteSection.querySelector('[data-action="site-edit"]').addEventListener('click', () => {
        siteEditor ||= createSiteEditorModal({ supabase, currentUserId });
        siteEditor.open();
      });
      siteSection.querySelector('[data-action="site-live"]').addEventListener('click', async () => {
        const next = !live;
        const statusEl = siteSection.querySelector('[data-el="site-status"]');
        statusEl.className = 'text-sm mt-2 text-slate-500';
        statusEl.textContent = t('common.saving');
        const { error } = await supabase.from('church_branding').upsert(
          { id: true, site_live: next, updated_by: currentUserId, updated_at: new Date().toISOString() },
          { onConflict: 'id' },
        );
        if (error) {
          statusEl.className = 'text-sm mt-2 text-rose-600';
          statusEl.textContent = t('site.saveFailed', { message: error.message });
          return;
        }
        try { localStorage.setItem('vpd-site-live', next ? '1' : '0'); } catch { /* storage blocked */ }
        drawSite(next);
        const done = siteSection.querySelector('[data-el="site-status"]');
        done.className = 'text-sm mt-2 text-emerald-600';
        done.textContent = t(next ? 'site.nowOn' : 'site.nowOff');
      });
    };
    drawSite(Boolean(links.site_live));
    bodyEl.appendChild(siteSection);

    if (logoUrl) {
      const preview = document.createElement('img');
      preview.src = logoUrl;
      preview.alt = '';
      preview.className = 'w-20 h-20 rounded-lg object-cover mb-4 border border-slate-200';
      bodyEl.appendChild(preview);
    } else {
      const empty = document.createElement('p');
      empty.className = 'text-sm text-slate-500 mb-4';
      empty.textContent = t('logo.noLogo');
      bodyEl.appendChild(empty);
    }

    const section = document.createElement('div');
    section.innerHTML = `
      <label class="block text-sm font-medium text-slate-600 mb-1">${t(logoUrl ? 'logo.replaceLabel' : 'logo.uploadLabel')}</label>
      <input type="file" data-el="file-input" accept="image/png,image/jpeg,image/svg+xml,image/webp" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" />
      <p class="text-xs text-slate-400 mb-2">${t('logo.hint')}</p>
      <p data-el="upload-status" class="text-sm mb-2"></p>
      <button type="button" data-action="upload" class="w-full px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50">
        ${t(logoUrl ? 'logo.replaceButton' : 'logo.uploadButton')}
      </button>
    `;
    bodyEl.appendChild(section);

    const fileInput = section.querySelector('[data-el="file-input"]');
    const statusEl = section.querySelector('[data-el="upload-status"]');
    const uploadBtn = section.querySelector('[data-action="upload"]');
    uploadBtn.addEventListener('click', () => uploadFile(fileInput, statusEl, uploadBtn));

    const contactSection = document.createElement('div');
    contactSection.className = 'mt-6 pt-6 border-t border-slate-200';
    contactSection.innerHTML = `
      <h3 class="text-sm font-semibold text-slate-700 mb-2">${t('logo.contactInfoTitle')}</h3>
      <label class="block text-sm font-medium text-slate-600 mb-1">${t('logo.addressLabel')}</label>
      <textarea data-el="address-input" rows="2" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" placeholder="${t('logo.addressPlaceholder')}">${escapeHtml(address)}</textarea>
      <label class="block text-sm font-medium text-slate-600 mb-1">${t('logo.emailLabel')}</label>
      <input type="email" data-el="email-input" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" placeholder="${t('logo.emailPlaceholder')}" value="${escapeAttr(email)}" />
      <label class="block text-sm font-medium text-slate-600 mb-1">${t('logo.phoneLabel')}</label>
      <input type="tel" data-el="phone-input" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" placeholder="${t('logo.phonePlaceholder')}" value="${escapeAttr(phone)}" />
      <h3 class="text-sm font-semibold text-slate-700 mt-4 mb-1">${t('logo.socialTitle')}</h3>
      <p class="text-xs text-slate-400 mb-2">${t('logo.socialHint')}</p>
      ${SOCIAL_FIELDS.map((f) => `
        <label class="block text-sm font-medium text-slate-600 mb-1">${t(`logo.social.${f}`)}</label>
        <input type="url" data-social="${f}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mb-2" placeholder="${SOCIAL_PLACEHOLDERS[f]}" value="${escapeAttr(links[f] || '')}" />
        ${f === 'youtube_url' ? `<p class="text-xs text-slate-400 -mt-1 mb-2">${t('logo.youtubeLiveHint')}</p>` : ''}
        ${f === 'youtube2_url' ? `<p class="text-xs text-slate-400 -mt-1 mb-2">${t('logo.youtube2Hint')}</p>` : ''}`).join('')}
      <h3 class="text-sm font-semibold text-slate-700 mt-4 mb-1">${t('logo.liveTimesTitle')}</h3>
      <p class="text-xs text-slate-400 mb-2">${t('logo.liveTimesHint')}</p>
      <div data-el="live-times" class="space-y-2 mb-2"></div>
      <button type="button" data-action="add-live-time" class="text-sm text-indigo-700 mb-3">${t('logo.liveTimesAdd')}</button>
      <p data-el="address-status" class="text-sm mb-2"></p>
      <button type="button" data-action="save-address" class="w-full px-4 py-2 rounded-lg bg-slate-700 text-white font-medium hover:bg-slate-800 disabled:opacity-50">
        ${t('logo.saveAddressButton')}
      </button>
    `;
    bodyEl.appendChild(contactSection);

    const addressInput = contactSection.querySelector('[data-el="address-input"]');
    const emailInput = contactSection.querySelector('[data-el="email-input"]');
    const phoneInput = contactSection.querySelector('[data-el="phone-input"]');
    const addressStatusEl = contactSection.querySelector('[data-el="address-status"]');
    const saveAddressBtn = contactSection.querySelector('[data-action="save-address"]');
    const liveTimesEl = contactSection.querySelector('[data-el="live-times"]');
    const addLiveTimeRow = (slot = { day: 0, time: '10:30' }) => {
      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-center gap-2';
      row.dataset.liveTime = '1';
      row.innerHTML = `
        <select data-el="day" class="flex-1 border border-slate-300 rounded-lg px-2 py-2 text-sm">
          ${[0, 1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}" ${Number(slot.day) === d ? 'selected' : ''}>${t(`logo.weekday.${d}`)}</option>`).join('')}
        </select>
        <input type="time" data-el="time" value="${escapeAttr(slot.time || '')}" class="border border-slate-300 rounded-lg px-2 py-2 text-sm" />
        <label class="flex items-center gap-1.5 text-sm text-slate-600 whitespace-nowrap">
          <input type="checkbox" data-el="online-only" ${slot.online_only ? 'checked' : ''} class="rounded border-slate-300" />
          ${t('logo.onlineOnly')}
        </label>
        <button type="button" class="px-2 text-rose-600 text-lg" aria-label="${t('logo.liveTimesRemove')}">&times;</button>`;
      row.querySelector('button').addEventListener('click', () => row.remove());
      liveTimesEl.appendChild(row);
    };
    (Array.isArray(links.live_schedule) ? links.live_schedule : []).forEach((slot) => addLiveTimeRow(slot));
    contactSection.querySelector('[data-action="add-live-time"]').addEventListener('click', () => addLiveTimeRow());
    saveAddressBtn.addEventListener('click', () => saveContactInfo(addressInput, emailInput, phoneInput, addressStatusEl, saveAddressBtn, contactSection));
  }

  async function saveContactInfo(addressInput, emailInput, phoneInput, statusEl, button, contactSection) {
    const address = addressInput.value.trim() || null;
    const email = emailInput.value.trim() || null;
    const phone = phoneInput.value.trim() || null;
    const links = {};
    for (const input of contactSection.querySelectorAll('[data-social]')) {
      let v = input.value.trim().replace(/^http:\/\//i, 'https://');
      if (v && !/^https:\/\//i.test(v)) v = `https://${v}`;
      if (v && !/^https:\/\/\S+\.\S+$/i.test(v)) {
        statusEl.className = 'text-sm text-rose-600 mb-2';
        statusEl.textContent = t('logo.socialInvalid', { field: t(`logo.social.${input.dataset.social}`) });
        input.focus();
        return;
      }
      input.value = v;
      links[input.dataset.social] = v || null;
    }
    links.live_schedule = [...contactSection.querySelectorAll('[data-live-time]')]
      .map((row) => ({
        day: Number(row.querySelector('[data-el="day"]').value),
        time: row.querySelector('[data-el="time"]').value,
        online_only: row.querySelector('[data-el="online-only"]').checked,
      }))
      .filter((slot) => /^\d{2}:\d{2}$/.test(slot.time))
      .slice(0, 14);

    button.disabled = true;
    statusEl.className = 'text-sm text-slate-500 mb-2';
    statusEl.textContent = t('common.saving');

    const { error } = await supabase.from('church_branding').upsert(
      { id: true, address, email, phone, ...links, updated_by: currentUserId, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
    button.disabled = false;
    if (error) {
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.addressSaveFailed', { message: error.message });
      return;
    }

    statusEl.className = 'text-sm text-emerald-600 mb-2';
    statusEl.textContent = t('logo.addressSaved');
    await loadChurchBranding();
    onSaved?.();
  }

  async function uploadFile(fileInput, statusEl, button) {
    const file = fileInput.files?.[0];
    if (!file) {
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.noFileSelected');
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.invalidType');
      return;
    }
    if (file.size > MAX_BYTES) {
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.tooLarge');
      return;
    }

    button.disabled = true;
    statusEl.className = 'text-sm text-slate-500 mb-2';
    statusEl.textContent = t('logo.uploading');

    const ext = file.name.split('.').pop() || 'png';
    // Fixed filename, no subfolder (single church, unlike sandbox2's
    // {tenant_id}/logo.<ext>) — upsert just replaces the object in place.
    const path = `logo.${ext}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: true,
    });
    if (uploadError) {
      button.disabled = false;
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.uploadFailed', { message: uploadError.message });
      return;
    }

    const { data: publicUrlData } = supabase.storage.from(BUCKET).getPublicUrl(path);
    // Cache-bust: the bucket is public and the filename is stable
    // (logo.png stays logo.png on replace), so without this every
    // browser that already cached the old image keeps showing it.
    const cacheBustedUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;

    const { error: updateError } = await supabase.from('church_branding').upsert(
      { id: true, logo_url: cacheBustedUrl, updated_by: currentUserId, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
    button.disabled = false;
    if (updateError) {
      statusEl.className = 'text-sm text-rose-600 mb-2';
      statusEl.textContent = t('logo.uploadFailed', { message: updateError.message });
      return;
    }

    await loadChurchBranding();
    onSaved?.(cacheBustedUrl);
    load();
  }

  function open() {
    root.classList.remove('hidden');
    root.classList.add('flex');
    load();
  }

  function close() {
    root.classList.add('hidden');
    root.classList.remove('flex');
  }

  // superAdminHome removes `root` on re-render; take the editor with it.
  const watch = new MutationObserver(() => {
    if (root.isConnected) return;
    siteEditor?.root.remove();
    watch.disconnect();
  });
  watch.observe(document.body, { childList: true });

  return { open, root };
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll('"', '&quot;');
}
