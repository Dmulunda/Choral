// Aliviatech — public business page (aliviatech.html), opened from a QR
// code without an account. Bilingual (FR/EN, own dictionary below, so it
// doesn't depend on the church app's labels). Contact form and a live
// chat with the owner, through the security-definer functions in
// sql/181_business_page.sql. The owner answers from Site Admin →
// Aliviatech (js/components/businessInbox.js).
//
// The chat token lives in this browser's localStorage, so a visitor who
// comes back on the same phone sees the same conversation. New replies
// are fetched every few seconds while the chat is open.
import { supabase } from './supabaseClient.js';

const BIZ = {
  name: 'Aliviatech',
  email: 'info@alivatech.ca',
  phoneDisplay: '613 700-5827',
  phoneTel: '+16137005827',
  church: 'Communauté La Voix de la Puissance Divine',
};

const TXT = {
  fr: {
    tagline: 'Sites web, applications et soutien informatique',
    heroTitle: 'Votre projet numérique, du début à la fin.',
    heroText: 'Aliviatech aide les entreprises, les organismes et les particuliers à être présents en ligne et à garder leurs outils informatiques en bon état.',
    ctaChat: 'Discuter maintenant', ctaQuote: 'Demander une soumission',
    servicesTitle: 'Nos services',
    s1t: 'Création de sites web', s1d: 'Sites vitrines, sites d’organisme ou d’église, boutiques en ligne. Modernes, rapides, adaptés au téléphone et faciles à mettre à jour.',
    s2t: 'Création d’applications', s2d: 'Applications web et mobiles sur mesure : réservations, gestion de membres, paiements, notifications, tableaux de bord.',
    s3t: 'Service d’assistance informatique', s3d: 'Soutien technique pour vos ordinateurs, comptes, courriels, réseaux et logiciels, à distance ou sur place.',
    whyTitle: 'Pourquoi Aliviatech',
    w1: 'Bilingue, français et anglais', w2: 'Un seul interlocuteur, du début à la fin', w3: 'Réponse rapide, par clavardage, courriel ou téléphone',
    contactTitle: 'Parlons de votre projet',
    contactText: 'Laissez vos coordonnées et nous vous répondrons rapidement.',
    name: 'Nom complet', email: 'Courriel', phone: 'Téléphone', message: 'Votre besoin (facultatif)',
    messagePh: 'ex. : un site web pour mon entreprise, une application, un problème d’ordinateur…',
    send: 'Envoyer', sending: 'Envoi…',
    sent: 'Merci ! Votre demande a bien été envoyée. Nous vous répondrons très bientôt, aussi dans le clavardage (bouton 💬).',
    needName: 'Indiquez votre nom.', needContact: 'Indiquez un courriel ou un numéro de téléphone.',
    tooMany: 'Beaucoup de demandes en ce moment. Réessayez dans quelques minutes ou appelez-nous.',
    failed: 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous à',
    or: 'ou', callUs: 'Appeler', emailUs: 'Écrire un courriel',
    chatTitle: 'Clavardez avec Aliviatech', chatIntro: 'Écrivez-nous ici. Nous répondons directement dans cette fenêtre, sans appel.',
    chatName: 'Votre nom', chatContact: 'Courriel ou téléphone (pour vous répondre si vous partez)',
    chatFirst: 'Votre message…', chatStart: 'Commencer la discussion', chatPlaceholder: 'Écrivez un message…',
    chatSend: 'Envoyer', chatYou: 'Vous', chatWaiting: 'Message envoyé. Nous répondrons ici dès que possible.',
    chatClose: 'Fermer', chatNew: 'Nouvelle discussion', chatOpen: 'Clavarder', edited: 'modifié',
    footer: 'Tous droits réservés.', hostedBy: 'Page hébergée par',
  },
  en: {
    tagline: 'Websites, apps and IT support',
    heroTitle: 'Your digital project, from start to finish.',
    heroText: 'Aliviatech helps businesses, organizations and individuals get online and keep their IT running smoothly.',
    ctaChat: 'Chat now', ctaQuote: 'Request a quote',
    servicesTitle: 'Our services',
    s1t: 'Website creation', s1d: 'Business sites, organization or church sites, online stores. Modern, fast, mobile-friendly and easy to update.',
    s2t: 'App creation', s2d: 'Custom web and mobile apps: bookings, member management, payments, notifications, dashboards.',
    s3t: 'IT service desk', s3d: 'Technical support for your computers, accounts, email, networks and software, remotely or on site.',
    whyTitle: 'Why Aliviatech',
    w1: 'Bilingual, English and French', w2: 'One contact, from start to finish', w3: 'Quick answers, by chat, email or phone',
    contactTitle: 'Let’s talk about your project',
    contactText: 'Leave your details and we will get back to you quickly.',
    name: 'Full name', email: 'Email', phone: 'Phone', message: 'What do you need? (optional)',
    messagePh: 'e.g. a website for my business, an app, a computer problem…',
    send: 'Send', sending: 'Sending…',
    sent: 'Thank you! Your request was sent. We will get back to you very soon, also in the chat (💬 button).',
    needName: 'Please enter your name.', needContact: 'Please enter an email or a phone number.',
    tooMany: 'Many requests right now. Please try again in a few minutes or call us.',
    failed: 'Sending did not work. Please try again or email us at',
    or: 'or', callUs: 'Call', emailUs: 'Send an email',
    chatTitle: 'Chat with Aliviatech', chatIntro: 'Write to us here. We answer right in this window, no call needed.',
    chatName: 'Your name', chatContact: 'Email or phone (so we can reply if you leave)',
    chatFirst: 'Your message…', chatStart: 'Start chatting', chatPlaceholder: 'Type a message…',
    chatSend: 'Send', chatYou: 'You', chatWaiting: 'Message sent. We will reply here as soon as possible.',
    chatClose: 'Close', chatNew: 'New conversation', chatOpen: 'Chat', edited: 'edited',
    footer: 'All rights reserved.', hostedBy: 'Page hosted by',
  },
};

const LANG_KEY = 'aliviatech-lang';
const TOKEN_KEY = 'aliviatech-chat-token';
const LAST_KEY = 'aliviatech-chat-last-id';

function storage(get, key, value) {
  try {
    if (get) return localStorage.getItem(key);
    if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  } catch { /* private mode */ }
  return null;
}

let lang = storage(true, LANG_KEY) || ((navigator.language || 'fr').toLowerCase().startsWith('en') ? 'en' : 'fr');
const tx = (k) => TXT[lang][k] ?? TXT.fr[k] ?? k;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-7 h-7"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 8h18M7 21h10M12 18v3"/></svg>',
  app: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-7 h-7"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  desk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-7 h-7"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2" y="14" width="5" height="6" rx="1.5"/><rect x="17" y="14" width="5" height="6" rx="1.5"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-6 h-6"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="w-5 h-5"><path d="M5 12l5 5L20 7"/></svg>',
};

function render() {
  document.documentElement.lang = lang;
  document.title = `Aliviatech — ${tx('tagline')}`;
  const root = document.querySelector('#biz-root');
  root.innerHTML = `
    <header class="hero-bg text-white">
      <div class="max-w-5xl mx-auto px-5 pt-5 pb-14 sm:pb-20">
        <nav class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-10 h-10 rounded-xl bg-cyan-400/90 text-[#06243A] font-black text-xl grid place-items-center">A</span>
            <div>
              <p class="font-extrabold text-lg leading-tight tracking-tight">${BIZ.name}</p>
              <p class="text-[11px] text-cyan-100/80 leading-tight">${esc(tx('tagline'))}</p>
            </div>
          </div>
          <div class="flex rounded-full bg-white/10 p-0.5 text-xs font-semibold" role="group" aria-label="Langue / Language">
            <button type="button" data-lang="fr" class="px-3 py-1.5 rounded-full ${lang === 'fr' ? 'bg-white text-[#06243A]' : 'text-white/80'}">FR</button>
            <button type="button" data-lang="en" class="px-3 py-1.5 rounded-full ${lang === 'en' ? 'bg-white text-[#06243A]' : 'text-white/80'}">EN</button>
          </div>
        </nav>
        <div class="mt-12 sm:mt-16 max-w-2xl">
          <h1 class="text-3xl sm:text-5xl font-extrabold leading-tight tracking-tight">${esc(tx('heroTitle'))}</h1>
          <p class="mt-4 text-base sm:text-lg text-cyan-50/90">${esc(tx('heroText'))}</p>
          <div class="mt-7 flex flex-wrap gap-3">
            <button type="button" data-open-chat class="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-cyan-400 text-[#06243A] font-bold shadow-lg shadow-cyan-900/30">${ICONS.chat}${esc(tx('ctaChat'))}</button>
            <a href="#contact" class="inline-flex items-center px-5 py-3 rounded-xl bg-white/10 border border-white/25 font-semibold">${esc(tx('ctaQuote'))}</a>
          </div>
          <div class="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-cyan-50/90">
            <a href="tel:${BIZ.phoneTel}" class="underline-offset-4 hover:underline">📞 ${BIZ.phoneDisplay}</a>
            <a href="mailto:${BIZ.email}" class="underline-offset-4 hover:underline">✉️ ${BIZ.email}</a>
          </div>
        </div>
      </div>
    </header>

    <main class="max-w-5xl mx-auto px-5">
      <section class="-mt-8 sm:-mt-10 grid gap-4 sm:grid-cols-3">
        ${[['web', 's1t', 's1d'], ['app', 's2t', 's2d'], ['desk', 's3t', 's3d']].map(([ic, ti, de]) => `
          <article class="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
            <div class="w-12 h-12 rounded-xl bg-cyan-50 text-cyan-700 grid place-items-center">${ICONS[ic]}</div>
            <h3 class="mt-4 font-bold text-lg text-slate-900">${esc(tx(ti))}</h3>
            <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">${esc(tx(de))}</p>
          </article>`).join('')}
      </section>
      <h2 class="sr-only">${esc(tx('servicesTitle'))}</h2>

      <section class="mt-12">
        <h2 class="text-xl font-bold text-slate-900">${esc(tx('whyTitle'))}</h2>
        <ul class="mt-4 grid gap-3 sm:grid-cols-3">
          ${['w1', 'w2', 'w3'].map((k) => `<li class="flex items-start gap-2.5 text-sm text-slate-700"><span class="text-cyan-600 mt-0.5">${ICONS.check}</span>${esc(tx(k))}</li>`).join('')}
        </ul>
      </section>

      <section id="contact" class="mt-12 mb-16 grid gap-6 lg:grid-cols-5">
        <div class="lg:col-span-2">
          <h2 class="text-2xl font-extrabold text-slate-900">${esc(tx('contactTitle'))}</h2>
          <p class="mt-2 text-slate-600">${esc(tx('contactText'))}</p>
          <div class="mt-5 space-y-2">
            <a href="tel:${BIZ.phoneTel}" class="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200"><span class="text-xl">📞</span><span><span class="block text-xs text-slate-500">${esc(tx('callUs'))}</span><span class="font-semibold">${BIZ.phoneDisplay}</span></span></a>
            <a href="mailto:${BIZ.email}" class="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200"><span class="text-xl">✉️</span><span><span class="block text-xs text-slate-500">${esc(tx('emailUs'))}</span><span class="font-semibold">${BIZ.email}</span></span></a>
            <button type="button" data-open-chat class="w-full flex items-center gap-3 p-3 rounded-xl bg-[#0B3B5C] text-white text-left"><span class="text-xl">💬</span><span><span class="block text-xs text-cyan-100">${esc(tx('chatOpen'))}</span><span class="font-semibold">${esc(tx('chatTitle'))}</span></span></button>
          </div>
        </div>
        <form data-contact class="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-3" novalidate>
          <label class="block text-sm font-medium text-slate-700">${esc(tx('name'))} *
            <input name="name" autocomplete="name" maxlength="120" class="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2.5" /></label>
          <div class="grid sm:grid-cols-2 gap-3">
            <label class="block text-sm font-medium text-slate-700">${esc(tx('email'))}
              <input name="email" type="email" autocomplete="email" maxlength="200" class="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2.5" /></label>
            <label class="block text-sm font-medium text-slate-700">${esc(tx('phone'))}
              <input name="phone" type="tel" autocomplete="tel" maxlength="40" class="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2.5" /></label>
          </div>
          <label class="block text-sm font-medium text-slate-700">${esc(tx('message'))}
            <textarea name="message" rows="4" maxlength="2000" placeholder="${esc(tx('messagePh'))}" class="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2.5"></textarea></label>
          <div class="absolute -left-[9999px]" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" /></div>
          <button type="submit" class="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold disabled:opacity-60">${esc(tx('send'))}</button>
          <p data-contact-msg class="text-sm" role="status"></p>
        </form>
      </section>
    </main>

    <footer class="border-t border-slate-200 bg-white">
      <div class="max-w-5xl mx-auto px-5 py-6 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1 justify-between">
        <span>© ${new Date().getFullYear()} ${BIZ.name}. ${esc(tx('footer'))}</span>
        <span>${esc(tx('hostedBy'))} ${esc(BIZ.church)}</span>
      </div>
    </footer>

    <button type="button" data-open-chat class="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-cyan-500 text-[#06243A] shadow-xl grid place-items-center" aria-label="${esc(tx('chatTitle'))}">${ICONS.chat}<span data-chat-dot class="hidden absolute top-2 right-2 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-white"></span></button>
    <div data-chat-panel class="hidden fixed z-50 inset-0 sm:inset-auto sm:bottom-24 sm:right-5 sm:w-[380px] sm:h-[560px] bg-white sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"></div>
  `;

  root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    storage(false, LANG_KEY, lang);
    render();
  }));
  root.querySelectorAll('[data-open-chat]').forEach((b) => b.addEventListener('click', openChat));
  wireContactForm(root.querySelector('[data-contact]'));
  if (chatOpen) openChat();
}

function errorText(err) {
  const m = String(err?.message || err || '');
  if (m.includes('NAME_REQUIRED')) return tx('needName');
  if (m.includes('CONTACT_REQUIRED')) return tx('needContact');
  if (m.includes('TOO_MANY')) return tx('tooMany');
  return `${tx('failed')} ${BIZ.email}.`;
}

function wireContactForm(form) {
  const msg = form.querySelector('[data-contact-msg]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const phone = String(fd.get('phone') || '').trim();
    msg.className = 'text-sm text-rose-600';
    if (!name) { msg.textContent = tx('needName'); return; }
    if (!email && !phone) { msg.textContent = tx('needContact'); return; }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = tx('sending');
    const { data: token, error } = await supabase.rpc('submit_business_contact', {
      p_name: name, p_email: email || null, p_phone: phone || null,
      p_message: String(fd.get('message') || '').trim() || null, p_lang: lang, p_website: String(fd.get('website') || ''),
    });
    btn.disabled = false;
    btn.textContent = tx('send');
    if (error) { msg.textContent = errorText(error); return; }
    // The request is also a conversation on the owner's side: keep it
    // here, so a reply shows up in the chat bubble.
    if (token) {
      chatToken = token;
      storage(false, TOKEN_KEY, chatToken);
      lastId = 0;
      messages = [];
      poll();
    }
    form.reset();
    msg.className = 'text-sm text-emerald-700 font-medium';
    msg.textContent = tx('sent');
  });
}

// ---------- Chat ----------
let chatOpen = false;
let chatToken = storage(true, TOKEN_KEY);
let lastId = Number(storage(true, LAST_KEY) || 0);
let messages = [];
let pollTimer = null;
let knownChangedAt = null; // last edit/deletion on the owner's side

function panel() { return document.querySelector('[data-chat-panel]'); }

function openChat() {
  chatOpen = true;
  const p = panel();
  p.classList.remove('hidden');
  document.querySelector('[data-chat-dot]')?.classList.add('hidden');
  p.innerHTML = `
    <div class="hero-bg text-white px-4 py-3 flex items-center gap-3">
      <span class="w-9 h-9 rounded-lg bg-cyan-400 text-[#06243A] font-black grid place-items-center">A</span>
      <div class="flex-1 min-w-0"><p class="font-bold leading-tight">${esc(tx('chatTitle'))}</p><p class="text-[11px] text-cyan-100/90 truncate">${esc(tx('chatIntro'))}</p></div>
      <button type="button" data-chat-close class="text-white/80 hover:text-white text-2xl leading-none" aria-label="${esc(tx('chatClose'))}">&times;</button>
    </div>
    <div data-chat-body class="flex-1 overflow-y-auto bg-slate-50 p-3 space-y-2"></div>
    <div data-chat-foot class="border-t border-slate-200 p-3 bg-white"></div>`;
  p.querySelector('[data-chat-close]').addEventListener('click', closeChat);
  if (chatToken) showConversation(); else showStartForm();
}

function closeChat() {
  chatOpen = false;
  panel().classList.add('hidden');
}

function showStartForm() {
  const body = panel().querySelector('[data-chat-body]');
  const foot = panel().querySelector('[data-chat-foot]');
  body.innerHTML = `<div class="bg-white rounded-xl border border-slate-200 p-3 text-sm text-slate-600">👋 ${esc(tx('chatIntro'))}</div>`;
  foot.innerHTML = `
    <form data-chat-start class="space-y-2">
      <input name="name" maxlength="120" autocomplete="name" placeholder="${esc(tx('chatName'))} *" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <input name="contact" maxlength="200" autocomplete="email" placeholder="${esc(tx('chatContact'))}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
      <textarea name="body" rows="2" maxlength="2000" placeholder="${esc(tx('chatFirst'))}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></textarea>
      <div class="absolute -left-[9999px]" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" /></div>
      <button type="submit" class="w-full py-2.5 rounded-lg bg-cyan-600 text-white font-semibold disabled:opacity-60">${esc(tx('chatStart'))}</button>
      <p data-chat-msg class="text-xs text-rose-600"></p>
    </form>`;
  foot.querySelector('[data-chat-start]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const contact = String(fd.get('contact') || '').trim();
    const text = String(fd.get('body') || '').trim();
    const m = foot.querySelector('[data-chat-msg]');
    if (!name) { m.textContent = tx('needName'); return; }
    if (!text) return;
    const isEmail = contact.includes('@');
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    const { data, error } = await supabase.rpc('start_business_chat', {
      p_name: name, p_email: isEmail ? contact : null, p_phone: !isEmail && contact ? contact : null,
      p_body: text, p_lang: lang, p_website: String(fd.get('website') || ''),
    });
    btn.disabled = false;
    if (error || !data) { m.textContent = errorText(error); return; }
    chatToken = data;
    storage(false, TOKEN_KEY, chatToken);
    lastId = 0;
    messages = [];
    showConversation();
  });
}

function showConversation() {
  const foot = panel().querySelector('[data-chat-foot]');
  foot.innerHTML = `
    <form data-chat-send class="flex items-end gap-2">
      <textarea name="body" rows="1" maxlength="2000" placeholder="${esc(tx('chatPlaceholder'))}" class="flex-1 resize-none border border-slate-300 rounded-xl px-3 py-2 text-sm max-h-28"></textarea>
      <button type="submit" class="px-4 py-2 rounded-xl bg-cyan-600 text-white text-sm font-semibold disabled:opacity-60">${esc(tx('chatSend'))}</button>
    </form>
    <div class="flex justify-between mt-1.5"><p data-chat-msg class="text-xs text-rose-600"></p><button type="button" data-chat-new class="text-[11px] text-slate-400 hover:text-slate-600">${esc(tx('chatNew'))}</button></div>`;
  const form = foot.querySelector('[data-chat-send]');
  const ta = form.querySelector('textarea');
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = ta.value.trim();
    if (!text) return;
    const btn = form.querySelector('button');
    btn.disabled = true;
    const { error } = await supabase.rpc('send_business_chat_message', { p_token: chatToken, p_body: text });
    btn.disabled = false;
    const m = foot.querySelector('[data-chat-msg]');
    if (error) {
      if (String(error.message).includes('CHAT_NOT_FOUND')) { resetChat(); return; }
      m.textContent = errorText(error);
      return;
    }
    m.textContent = '';
    ta.value = '';
    await poll();
  });
  foot.querySelector('[data-chat-new]').addEventListener('click', resetChat);
  drawMessages();
  poll();
}

function resetChat() {
  chatToken = null;
  lastId = 0;
  messages = [];
  knownChangedAt = null;
  storage(false, TOKEN_KEY, null);
  storage(false, LAST_KEY, null);
  if (chatOpen) showStartForm();
}

function drawMessages() {
  const body = panel()?.querySelector('[data-chat-body]');
  if (!body || !chatToken) return;
  const fmt = (iso) => new Date(iso).toLocaleTimeString(lang === 'fr' ? 'fr-CA' : 'en-CA', { hour: '2-digit', minute: '2-digit' });
  body.innerHTML = messages.map((m) => `
    <div class="flex ${m.from_owner ? 'justify-start' : 'justify-end'}">
      <div class="max-w-[80%] rounded-2xl px-3 py-2 text-sm break-words ${m.from_owner ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-md' : 'bg-cyan-600 text-white rounded-br-md'}">
        ${m.from_owner ? `<p class="text-[11px] font-semibold text-cyan-700 mb-0.5">${BIZ.name}</p>` : ''}<p class="whitespace-pre-wrap">${esc(m.body)}</p>
        <p class="text-[10px] mt-1 ${m.from_owner ? 'text-slate-400' : 'text-cyan-100'} text-right">${m.edited_at ? `${esc(tx('edited'))} · ` : ''}${fmt(m.created_at)}</p>
      </div>
    </div>`).join('')
    + (messages.length && !messages.some((m) => m.from_owner) ? `<p class="text-center text-xs text-slate-400 pt-1">${esc(tx('chatWaiting'))}</p>` : '');
  body.scrollTop = body.scrollHeight;
}

async function poll() {
  if (!chatToken) return;
  // Only new messages, unless the owner edited or deleted something
  // (changed_at moved): then the whole conversation is reloaded.
  const after = messages.length ? messages[messages.length - 1].id : 0;
  const { data, error } = await supabase.rpc('get_business_chat_state', { p_token: chatToken, p_after_id: after });
  if (error || !data) return;
  if (!data.found) { resetChat(); return; } // conversation deleted by the owner
  let incoming = data.messages || [];
  if ((data.changed_at || null) !== knownChangedAt) {
    const firstLoad = knownChangedAt === null && !messages.length;
    knownChangedAt = data.changed_at || null;
    if (!firstLoad && after) {
      const full = await supabase.rpc('get_business_chat_state', { p_token: chatToken, p_after_id: 0 });
      messages = full.data?.messages || [];
      drawMessages();
      return;
    }
  }
  if (!incoming.length) return;
  messages.push(...incoming);
  const newestOwner = incoming.filter((m) => m.from_owner).pop();
  if (newestOwner && newestOwner.id > lastId) {
    lastId = newestOwner.id;
    storage(false, LAST_KEY, String(lastId));
    if (!chatOpen) document.querySelector('[data-chat-dot]')?.classList.remove('hidden');
  }
  drawMessages();
}

function schedulePolling() {
  clearInterval(pollTimer);
  // Every 4 s while the chat is open, every 30 s otherwise (to light the
  // red dot when a reply arrives); nothing while the tab is hidden.
  pollTimer = setInterval(() => {
    if (document.hidden || !chatToken) return;
    if (chatOpen || Date.now() % 30000 < 4000) poll();
  }, 4000);
}

render();
schedulePolling();
if (chatToken) poll();
