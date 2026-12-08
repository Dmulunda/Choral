// Site Admin → Aliviatech: the owner's side of the public business page,
// which now lives on the Aliviatech website (aliviatech.ca/sites-web.html;
// its form and chat call the same functions, sql/181–183). The old
// aliviatech.html here only redirects there. Three parts: the page link and
// its QR code, live chats with visitors (reply here, they see it on the
// page), and contact-form requests. Only business owners see it
// (is_business_owner(), sql/181).
import { t } from '../i18n.js';
import { confirmDialog } from './confirmDialog.js';

const PAGE_URL = 'https://aliviatech.ca/sites-web.html';

export async function isBusinessOwner(supabase) {
  const { data } = await supabase.rpc('is_business_owner');
  return data === true;
}

export function renderBusinessInbox(el, { supabase }) {
  const pageUrl = PAGE_URL;
  let sub = 'chats';
  let chats = [];
  let currentChatId = null;
  let channel = null;

  el.innerHTML = `
    <div class="rounded-xl border border-cyan-200 bg-cyan-50/60 p-4 mb-4 flex flex-col sm:flex-row gap-4 sm:items-center">
      <img data-qr alt="QR" class="w-28 h-28 bg-white rounded-lg border border-slate-200 self-start" />
      <div class="flex-1 min-w-0">
        <p class="font-semibold text-slate-800">${t('biz.pageTitle')}</p>
        <p class="text-xs text-slate-500 mb-2">${t('biz.pageHint')}</p>
        <a href="${pageUrl}" target="_blank" rel="noopener" class="block text-sm text-indigo-700 font-medium break-all">${pageUrl}</a>
        <div class="flex flex-wrap gap-2 mt-2">
          <button type="button" data-copy class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-sm">${t('biz.copyLink')}</button>
          <button type="button" data-dl-qr class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-sm">⬇ ${t('biz.downloadQr')}</button>
          <a href="${pageUrl}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm">${t('biz.openPage')}</a>
        </div>
        <p data-copy-msg class="text-xs text-emerald-700 mt-1"></p>
      </div>
    </div>
    <div class="flex gap-2 mb-3 border-b border-slate-200">
      <button type="button" data-sub="chats" class="px-3 py-2 text-sm font-medium border-b-2">💬 ${t('biz.chats')} <span data-unread class="hidden ml-1 px-1.5 rounded-full bg-rose-500 text-white text-[11px]"></span></button>
      <button type="button" data-sub="contacts" class="px-3 py-2 text-sm font-medium border-b-2">📝 ${t('biz.contacts')} <span data-new-contacts class="hidden ml-1 px-1.5 rounded-full bg-rose-500 text-white text-[11px]"></span></button>
    </div>
    <div data-panel="chats" class="grid md:grid-cols-[280px_1fr] gap-3 min-h-[420px]">
      <div data-chat-list class="border border-slate-200 rounded-xl bg-white overflow-y-auto max-h-[560px]"></div>
      <div data-thread class="border border-slate-200 rounded-xl bg-white flex flex-col min-h-[420px] max-h-[560px]"></div>
    </div>
    <div data-panel="contacts" class="hidden"></div>`;

  // ---- link + QR ----
  let qrDataUrl = null;
  import('https://cdn.jsdelivr.net/npm/qrcode@1.5.3/+esm').then(async ({ toDataURL }) => {
    qrDataUrl = await toDataURL(pageUrl, { width: 1024, margin: 2, color: { dark: '#06243A', light: '#FFFFFF' } });
    el.querySelector('[data-qr]').src = qrDataUrl;
  }).catch(() => {});
  el.querySelector('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(pageUrl); el.querySelector('[data-copy-msg]').textContent = t('biz.copied'); } catch { /* ignore */ }
  });
  el.querySelector('[data-dl-qr]').addEventListener('click', () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'aliviatech-qr.png';
    a.click();
  });

  // ---- sub tabs ----
  function paintSub() {
    el.querySelectorAll('[data-sub]').forEach((b) => {
      const on = b.dataset.sub === sub;
      b.className = `px-3 py-2 text-sm font-medium border-b-2 ${on ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'}`;
    });
    el.querySelector('[data-panel="chats"]').classList.toggle('hidden', sub !== 'chats');
    el.querySelector('[data-panel="contacts"]').classList.toggle('hidden', sub !== 'contacts');
    if (sub === 'contacts') loadContacts();
  }
  el.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => { sub = b.dataset.sub; paintSub(); }));
  paintSub();

  const fmt = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  // ---- chats ----
  async function loadChats() {
    const { data, error } = await supabase.from('business_chats')
      .select('id, name, email, phone, lang, owner_unread, last_message_at, created_at')
      .order('last_message_at', { ascending: false }).limit(100);
    const listEl = el.querySelector('[data-chat-list]');
    if (error) { listEl.innerHTML = `<p class="p-3 text-sm text-rose-600">${esc(error.message)}</p>`; return; }
    chats = data || [];
    const unread = chats.reduce((n, c) => n + (c.owner_unread || 0), 0);
    const badge = el.querySelector('[data-unread]');
    badge.textContent = String(unread);
    badge.classList.toggle('hidden', !unread);
    if (!chats.length) {
      listEl.innerHTML = `<p class="p-4 text-sm text-slate-400">${t('biz.noChats')}</p>`;
      if (!currentChatId) renderThreadEmpty();
      return;
    }
    listEl.innerHTML = chats.map((c) => `
      <button type="button" data-chat="${c.id}" class="w-full text-left px-3 py-2.5 border-b border-slate-100 hover:bg-slate-50 ${c.id === currentChatId ? 'bg-indigo-50' : ''}">
        <div class="flex items-center gap-2">
          <span class="flex-1 min-w-0 font-medium text-sm text-slate-800 truncate">${esc(c.name)}</span>
          ${c.owner_unread ? `<span class="px-1.5 rounded-full bg-rose-500 text-white text-[11px]">${c.owner_unread}</span>` : ''}
        </div>
        <p class="text-[11px] text-slate-400">${fmt(c.last_message_at)}${c.lang ? ` · ${esc(c.lang.toUpperCase())}` : ''}</p>
      </button>`).join('');
    listEl.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', () => openThread(b.dataset.chat)));
    if (!currentChatId) renderThreadEmpty();
  }

  function renderThreadEmpty() {
    el.querySelector('[data-thread]').innerHTML = `<p class="m-auto p-6 text-sm text-slate-400 text-center">${t('biz.pickChat')}</p>`;
  }

  async function openThread(chatId) {
    currentChatId = chatId;
    const chat = chats.find((c) => c.id === chatId);
    const thread = el.querySelector('[data-thread]');
    thread.innerHTML = `
      <div class="px-4 py-3 border-b border-slate-200 flex items-start gap-2">
        <div class="flex-1 min-w-0">
          <p class="font-semibold text-slate-800">${esc(chat?.name || '')}</p>
          <p class="text-xs text-slate-500 break-all">
            ${chat?.email ? `<a class="text-indigo-700" href="mailto:${esc(chat.email)}">${esc(chat.email)}</a>` : ''}
            ${chat?.phone ? ` · <a class="text-indigo-700" href="tel:${esc(chat.phone)}">${esc(chat.phone)}</a>` : ''}
            ${!chat?.email && !chat?.phone ? t('biz.noContactLeft') : ''}
          </p>
        </div>
        <button type="button" data-edit-details class="text-xs text-indigo-700">✏️ ${t('biz.editDetails')}</button>
        <button type="button" data-del-chat class="text-xs text-rose-600">🗑 ${t('biz.deleteChat')}</button>
      </div>
      <form data-details class="hidden px-4 py-3 border-b border-slate-200 bg-slate-50 grid sm:grid-cols-3 gap-2">
        <input name="name" maxlength="120" required value="${esc(chat?.name || '')}" placeholder="${t('biz.name')}" class="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" />
        <input name="email" maxlength="200" value="${esc(chat?.email || '')}" placeholder="${t('biz.email')}" class="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" />
        <input name="phone" maxlength="40" value="${esc(chat?.phone || '')}" placeholder="${t('biz.phone')}" class="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" />
        <div class="sm:col-span-3 flex gap-2">
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold">${t('biz.save')}</button>
          <button type="button" data-details-cancel class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs">${t('biz.cancel')}</button>
        </div>
      </form>
      <div data-msgs class="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50"></div>
      <form data-reply class="border-t border-slate-200 p-3 flex items-end gap-2">
        <textarea rows="2" maxlength="2000" placeholder="${t('biz.replyPh')}" class="flex-1 resize-none border border-slate-300 rounded-xl px-3 py-2 text-sm"></textarea>
        <button type="submit" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60">${t('biz.send')}</button>
      </form>`;
    const form = thread.querySelector('[data-reply]');
    const ta = form.querySelector('textarea');
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (!text) return;
      const btn = form.querySelector('button');
      btn.disabled = true;
      const { error } = await supabase.rpc('reply_business_chat', { p_chat_id: chatId, p_body: text });
      btn.disabled = false;
      if (error) { ta.placeholder = error.message; return; }
      ta.value = '';
      await drawThreadMessages();
    });
    const detailsForm = thread.querySelector('[data-details]');
    thread.querySelector('[data-edit-details]').addEventListener('click', () => detailsForm.classList.toggle('hidden'));
    thread.querySelector('[data-details-cancel]').addEventListener('click', () => detailsForm.classList.add('hidden'));
    detailsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(detailsForm);
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const { error } = await supabase.from('business_chats').update({
        name, email: String(fd.get('email') || '').trim() || null, phone: String(fd.get('phone') || '').trim() || null,
      }).eq('id', chatId);
      if (error) { window.alert(error.message); return; }
      await loadChats();
      openThread(chatId);
    });
    thread.querySelector('[data-del-chat]').addEventListener('click', async () => {
      if (!(await confirmDialog({ message: t('biz.confirmDeleteChat', { name: chat?.name || '' }), danger: true }))) return;
      await supabase.from('business_chats').delete().eq('id', chatId);
      currentChatId = null;
      loadChats();
    });
    await drawThreadMessages();
    if (chat?.owner_unread) {
      await supabase.from('business_chats').update({ owner_unread: 0 }).eq('id', chatId);
    }
    loadChats();
  }

  async function drawThreadMessages() {
    if (!currentChatId) return;
    const box = el.querySelector('[data-msgs]');
    if (!box) return;
    const { data } = await supabase.from('business_chat_messages')
      .select('id, from_owner, body, created_at, edited_at').eq('chat_id', currentChatId).order('id').limit(500);
    const rows = data || [];
    box.innerHTML = rows.map((m) => `
      <div class="group flex items-end gap-1 ${m.from_owner ? 'justify-end' : 'justify-start'}" data-msg="${m.id}">
        ${m.from_owner ? msgActions(m) : ''}
        <div data-bubble class="max-w-[78%] rounded-2xl px-3 py-2 text-sm break-words ${m.from_owner ? 'bg-indigo-600 text-white rounded-br-md' : 'bg-white border border-slate-200 rounded-bl-md'}">
          <p class="whitespace-pre-wrap">${esc(m.body)}</p><p class="text-[10px] mt-1 ${m.from_owner ? 'text-indigo-100' : 'text-slate-400'} text-right">${m.edited_at ? `${t('biz.edited')} · ` : ''}${fmt(m.created_at)}</p>
        </div>
        ${m.from_owner ? '' : msgActions(m)}
      </div>`).join('');
    box.querySelectorAll('[data-msg]').forEach((row) => {
      const m = rows.find((r) => String(r.id) === row.dataset.msg);
      row.querySelector('[data-msg-del]')?.addEventListener('click', async () => {
        if (!(await confirmDialog({ message: t('biz.confirmDeleteMessage'), danger: true }))) return;
        const { error } = await supabase.rpc('delete_business_chat_message', { p_message_id: m.id });
        if (error) { window.alert(error.message); return; }
        drawThreadMessages();
      });
      row.querySelector('[data-msg-edit]')?.addEventListener('click', () => {
        const bubble = row.querySelector('[data-bubble]');
        bubble.innerHTML = `
          <textarea rows="3" maxlength="2000" class="w-64 max-w-full rounded-lg px-2 py-1 text-sm text-slate-800">${esc(m.body)}</textarea>
          <div class="flex gap-2 justify-end mt-1">
            <button type="button" data-cancel class="text-xs text-indigo-100">${t('biz.cancel')}</button>
            <button type="button" data-save class="px-2 py-0.5 rounded bg-white text-indigo-700 text-xs font-semibold">${t('biz.save')}</button>
          </div>`;
        const ta = bubble.querySelector('textarea');
        ta.focus();
        bubble.querySelector('[data-cancel]').addEventListener('click', () => drawThreadMessages());
        bubble.querySelector('[data-save]').addEventListener('click', async () => {
          const text = ta.value.trim();
          if (!text) return;
          const { error } = await supabase.rpc('edit_business_chat_message', { p_message_id: m.id, p_body: text });
          if (error) { window.alert(error.message); return; }
          drawThreadMessages();
        });
      });
    });
    box.scrollTop = box.scrollHeight;
  }

  // ---- contacts ----
  async function loadContacts() {
    const box = el.querySelector('[data-panel="contacts"]');
    box.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;
    const { data, error } = await supabase.from('business_contacts').select('*').order('created_at', { ascending: false }).limit(300);
    if (error) { box.innerHTML = `<p class="text-sm text-rose-600">${esc(error.message)}</p>`; return; }
    if (!data?.length) { box.innerHTML = `<p class="text-sm text-slate-400">${t('biz.noContacts')}</p>`; return; }
    box.innerHTML = `<div class="space-y-2">${data.map((c) => `
      <div class="rounded-xl border ${c.status === 'new' ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'} p-3" data-contact="${c.id}">
        <div class="flex flex-wrap items-center gap-2">
          <p class="font-semibold text-slate-800 flex-1 min-w-0">${esc(c.name)}</p>
          <span class="text-[11px] text-slate-400">${fmt(c.created_at)}${c.lang ? ` · ${esc(c.lang.toUpperCase())}` : ''}</span>
        </div>
        <p class="text-sm mt-0.5">
          ${c.email ? `<a class="text-indigo-700" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}
          ${c.phone ? `${c.email ? ' · ' : ''}<a class="text-indigo-700" href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ''}
        </p>
        ${c.message ? `<p class="text-sm text-slate-600 mt-1 whitespace-pre-wrap">${esc(c.message)}</p>` : ''}
        <div class="flex items-center gap-2 mt-2">
          <select data-status class="border border-slate-300 rounded-lg px-2 py-1 text-xs">
            ${['new', 'contacted', 'closed'].map((s) => `<option value="${s}" ${c.status === s ? 'selected' : ''}>${t(`biz.status.${s}`)}</option>`).join('')}
          </select>
          ${c.chat_id ? `<button type="button" data-open-chat="${c.chat_id}" class="text-xs text-indigo-700 font-medium">💬 ${t('biz.openChat')}</button>` : ''}
          <button type="button" data-del class="text-xs text-rose-600">${t('biz.delete')}</button>
        </div>
      </div>`).join('')}</div>`;
    box.querySelectorAll('[data-contact]').forEach((card) => {
      const id = card.dataset.contact;
      card.querySelector('[data-status]').addEventListener('change', async (e) => {
        await supabase.from('business_contacts').update({ status: e.target.value }).eq('id', id);
        loadContacts();
        countNewContacts();
      });
      card.querySelector('[data-open-chat]')?.addEventListener('click', async (e) => {
        const chatId = e.currentTarget.dataset.openChat;
        sub = 'chats';
        paintSub();
        await loadChats();
        if (chats.some((c) => c.id === chatId)) openThread(chatId);
      });
      card.querySelector('[data-del]').addEventListener('click', async () => {
        if (!(await confirmDialog({ message: t('biz.confirmDeleteContact'), danger: true }))) return;
        await supabase.from('business_contacts').delete().eq('id', id);
        loadContacts();
        countNewContacts();
      });
    });
  }

  async function countNewContacts() {
    const { count } = await supabase.from('business_contacts').select('id', { count: 'exact', head: true }).eq('status', 'new');
    const b = el.querySelector('[data-new-contacts]');
    b.textContent = String(count || 0);
    b.classList.toggle('hidden', !count);
  }

  // ---- live updates ----
  channel = supabase.channel(`biz-inbox-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'business_chat_messages' }, async (payload) => {
      if (payload.new?.chat_id === currentChatId) {
        await drawThreadMessages();
        if (!payload.new.from_owner) await supabase.from('business_chats').update({ owner_unread: 0 }).eq('id', currentChatId);
      }
      loadChats();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'business_contacts' }, () => {
      countNewContacts();
      if (sub === 'contacts') loadContacts();
    })
    .subscribe();

  loadChats();
  countNewContacts();

  return {
    destroy() { if (channel) supabase.removeChannel(channel); channel = null; },
  };
}

// Small buttons next to a message: edit (own replies only) and delete.
function msgActions(m) {
  return `<div class="flex flex-col gap-0.5 opacity-60 group-hover:opacity-100">
    ${m.from_owner ? `<button type="button" data-msg-edit title="${t('biz.edit')}" class="text-xs leading-none p-1 rounded hover:bg-slate-200">✏️</button>` : ''}
    <button type="button" data-msg-del title="${t('biz.delete')}" class="text-xs leading-none p-1 rounded hover:bg-slate-200">🗑</button>
  </div>`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
