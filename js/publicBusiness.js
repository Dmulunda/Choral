// AliviaTech — public business page (aliviatech.html + css/aliviatech.css),
// opened from a QR code without an account. Bilingual (FR/EN, own
// dictionary below). Contact form and a live chat with the owner, through
// the security-definer functions in sql/181–183. The owner answers from
// Site Admin → AliviaTech (js/components/businessInbox.js).
//
// The chat token lives in this browser's localStorage, so a visitor who
// comes back on the same phone sees the same conversation. New replies
// (and the owner's edits/deletions) are fetched every few seconds while
// the chat is open.
import { supabase } from './supabaseClient.js';

const BIZ = {
  name: 'AliviaTech',
  email: 'info@aliviatech.ca',
  phoneDisplay: '613 700-5827',
  phoneTel: '+16137005827',
  church: 'Communauté La Voix de la Puissance Divine',
};

const TXT = {
  fr: {
    title: 'Sites web, applications et soutien informatique',
    slogan: 'La technologie qui travaille pour vous.',
    h1: 'Votre entreprise n’est pas encore en ligne ?',
    lede: 'AliviaTech crée des sites web modernes et faits sur mesure, ainsi que des systèmes informatiques qui simplifient la gestion des entreprises.',
    ledeChat: 'Une question ? Écrivez-nous ici : la réponse arrive ici aussi, sans appel.',
    ctaChat: 'Écrire maintenant', ctaQuote: 'Demander une soumission',
    online: 'Répond par clavardage', demoNote: 'Exemple de discussion',
    demo: [
      ['them', 'Bonjour, mon site ne s’affiche pas bien sur téléphone.'],
      ['us', 'Bonjour ! Envoyez-moi le lien, je regarde ça aujourd’hui.'],
      ['them', 'Merci, voici le lien. Et pour une boutique en ligne ?'],
      ['us', 'Avec plaisir, on peut en parler ici.'],
    ],
    composer: 'Écrivez votre message…',
    servicesTitle: 'Ce que nous faisons',
    servicesIntro: 'Aujourd’hui, être visible sur le web, c’est essentiel. C’est là qu’intervient AliviaTech, pour les entrepreneurs, les travailleurs autonomes et les petites entreprises.',
    services: [
      { key: 'web', t: 'Création de sites web', d: 'Des sites web modernes, rapides et faits sur mesure pour votre entreprise, lisibles sur téléphone et faciles à mettre à jour.', tags: ['Site vitrine', 'Boutique en ligne', 'Refonte', 'Hébergement'] },
      { key: 'app', t: 'Applications et systèmes de gestion', d: 'Des systèmes informatiques personnalisés qui simplifient votre gestion au quotidien. Moins de paperasse, plus de temps pour ce qui compte vraiment.', tags: ['Rendez-vous', 'Clients et membres', 'Paiements', 'Applications mobiles'] },
      { key: 'desk', t: 'Service d’assistance informatique', d: 'Un problème d’ordinateur, de courriel ou de réseau ? On s’en occupe, à distance ou sur place.', tags: ['Dépannage', 'Courriels et comptes', 'Wi-Fi et réseau', 'Sécurité'] },
    ],
    talk: 'Discuter de ce service', prefill: 'Bonjour, j’aimerais parler de : ',
    stepsTitle: 'Comment ça se passe',
    steps: [
      ['Vous écrivez', 'Par clavardage, courriel ou téléphone, comme vous préférez.'],
      ['On fait le point', 'On précise ensemble votre besoin, le délai et le prix.'],
      ['C’est fait', 'Votre site, votre application ou votre ordinateur, prêt à utiliser.'],
    ],
    contactTitle: 'Parlons de votre projet',
    contactLede: 'Laissez vos coordonnées, ou joignez-nous directement.',
    call: 'Appeler', write: 'Écrire un courriel', chatWay: 'Clavarder sur cette page', chatWaySub: 'Réponse ici, sans appel',
    name: 'Nom complet', email: 'Courriel', phone: 'Téléphone', message: 'Votre besoin', optional: 'facultatif',
    messagePh: 'ex. : un site web pour mon entreprise, une application, un problème d’ordinateur…',
    oneOf: 'Un courriel ou un téléphone suffit.',
    send: 'Envoyer ma demande', sending: 'Envoi…',
    sent: 'Merci ! Votre demande est envoyée. Nous vous répondrons très bientôt, aussi dans le clavardage.',
    needName: 'Indiquez votre nom.', needContact: 'Indiquez un courriel ou un numéro de téléphone.',
    tooMany: 'Beaucoup de demandes en ce moment. Réessayez dans quelques minutes ou appelez-nous.',
    failed: 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous à',
    chatTitle: 'AliviaTech', chatIntro: 'Écrivez-nous ici. Nous répondons dans cette fenêtre, sans appel.',
    chatName: 'Votre nom', chatContact: 'Courriel ou téléphone (si vous devez partir)',
    chatFirst: 'Votre message…', chatStart: 'Envoyer', chatPlaceholder: 'Écrivez un message…',
    chatSend: 'Envoyer', chatWaiting: 'Message envoyé. Nous répondrons ici dès que possible.',
    chatClose: 'Fermer', chatNew: 'Nouvelle discussion', chatOpen: 'Clavarder', edited: 'modifié',
    rights: 'Tous droits réservés.', hostedBy: 'Page hébergée par',
  },
  en: {
    title: 'Websites, apps and IT support',
    slogan: 'Technology that works for you.',
    h1: 'Your business isn’t online yet?',
    lede: 'AliviaTech builds modern, made-to-measure websites, and computer systems that make running a business simpler.',
    ledeChat: 'A question? Write to us here: the answer comes back here too, no phone call needed.',
    ctaChat: 'Write now', ctaQuote: 'Request a quote',
    online: 'Answers by chat', demoNote: 'Sample conversation',
    demo: [
      ['them', 'Hi, my website doesn’t look right on phones.'],
      ['us', 'Hi! Send me the link, I’ll look at it today.'],
      ['them', 'Thanks, here it is. What about an online store?'],
      ['us', 'Happy to, we can talk about it right here.'],
    ],
    composer: 'Type your message…',
    servicesTitle: 'What we do',
    servicesIntro: 'Being visible online is essential today. That’s where AliviaTech comes in, for entrepreneurs, self-employed workers and small businesses.',
    services: [
      { key: 'web', t: 'Website creation', d: 'Modern, fast, made-to-measure websites for your business, easy to read on phones and easy to update.', tags: ['Business site', 'Online store', 'Redesign', 'Hosting'] },
      { key: 'app', t: 'Apps and management systems', d: 'Custom computer systems that make day-to-day management simpler. Less paperwork, more time for what really matters.', tags: ['Appointments', 'Clients and members', 'Payments', 'Mobile apps'] },
      { key: 'desk', t: 'IT service desk', d: 'A computer, email or network problem? We take care of it, remotely or on site.', tags: ['Troubleshooting', 'Email and accounts', 'Wi-Fi and network', 'Security'] },
    ],
    talk: 'Talk about this service', prefill: 'Hello, I’d like to talk about: ',
    stepsTitle: 'How it works',
    steps: [
      ['You write', 'By chat, email or phone, whichever you prefer.'],
      ['We talk it through', 'Together we pin down what you need, the timeline and the price.'],
      ['It’s done', 'Your website, app or computer, ready to use.'],
    ],
    contactTitle: 'Let’s talk about your project',
    contactLede: 'Leave your details, or reach us directly.',
    call: 'Call', write: 'Send an email', chatWay: 'Chat on this page', chatWaySub: 'Answers here, no call needed',
    name: 'Full name', email: 'Email', phone: 'Phone', message: 'What you need', optional: 'optional',
    messagePh: 'e.g. a website for my business, an app, a computer problem…',
    oneOf: 'An email or a phone number is enough.',
    send: 'Send my request', sending: 'Sending…',
    sent: 'Thank you! Your request was sent. We will get back to you very soon, also in the chat.',
    needName: 'Please enter your name.', needContact: 'Please enter an email or a phone number.',
    tooMany: 'Many requests right now. Please try again in a few minutes or call us.',
    failed: 'Sending did not work. Please try again or email us at',
    chatTitle: 'AliviaTech', chatIntro: 'Write to us here. We answer in this window, no call needed.',
    chatName: 'Your name', chatContact: 'Email or phone (in case you need to leave)',
    chatFirst: 'Your message…', chatStart: 'Send', chatPlaceholder: 'Type a message…',
    chatSend: 'Send', chatWaiting: 'Message sent. We will reply here as soon as possible.',
    chatClose: 'Close', chatNew: 'New conversation', chatOpen: 'Chat', edited: 'edited',
    rights: 'All rights reserved.', hostedBy: 'Page hosted by',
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
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const MARK = '<svg class="av-mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6C17 6 6 16 6 29c0 7 3 13 9 17l-3 12 13-7c2 .5 4 .7 7 .7 15 0 26-10 26-22.7S47 6 32 6z" fill="#1F8A70"/><text x="32" y="40" font-size="26" font-family="Bricolage Grotesque, Arial" font-weight="800" text-anchor="middle" fill="#C9F27B">a</text></svg>';
const ICONS = {
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M3 8.5h18M7.5 21h9M12 18v3"/></svg>',
  app: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  desk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="14" width="5" height="6.5" rx="1.8"/><rect x="16.5" y="14" width="5" height="6.5" rx="1.8"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
};

let demoTimers = [];

function render() {
  demoTimers.forEach(clearTimeout);
  demoTimers = [];
  document.documentElement.lang = lang;
  document.title = `AliviaTech — ${tx('title')}`;
  const root = document.querySelector('#biz-root');
  root.innerHTML = `
    <div class="av-wrap">
      <header class="av-top">
        <a class="av-brand" href="#top" aria-label="AliviaTech">${MARK}<span class="av-brand-text"><span class="av-word">AliviaTech</span><span class="av-slogan">${esc(tx('slogan'))}</span></span></a>
        <div class="av-lang" role="group" aria-label="Langue / Language">
          <button type="button" data-lang="fr" aria-pressed="${lang === 'fr'}">FR</button>
          <button type="button" data-lang="en" aria-pressed="${lang === 'en'}">EN</button>
        </div>
      </header>

      <section class="av-hero" id="top">
        <div>
          <h1 class="av-h1">${esc(tx('h1'))}</h1>
          <p class="av-lede">${esc(tx('lede'))}</p>
          <p class="av-lede av-lede--small">${esc(tx('ledeChat'))}</p>
          <div class="av-ctas">
            <button type="button" class="av-btn av-btn--go" data-open-chat>${ICONS.chat}${esc(tx('ctaChat'))}</button>
            <a class="av-btn" href="#contact">${esc(tx('ctaQuote'))}</a>
          </div>
          <p class="av-direct">
            <a href="tel:${BIZ.phoneTel}">${BIZ.phoneDisplay}</a>
            <a href="mailto:${BIZ.email}">${BIZ.email}</a>
          </p>
        </div>
        <div class="av-phone" aria-label="${esc(tx('demoNote'))}">
          <div class="av-phone-head">
            ${MARK}
            <div><div class="av-phone-name">AliviaTech</div><div class="av-phone-status">${esc(tx('online'))}</div></div>
          </div>
          <div class="av-demo" data-demo><p class="av-demo-note">${esc(tx('demoNote'))}</p></div>
          <button type="button" class="av-composer" data-open-chat><span>${esc(tx('composer'))}</span><span>${ICONS.send}</span></button>
        </div>
      </section>
    </div>

    <main class="av-band">
      <section class="av-wrap av-services" aria-labelledby="svc-h">
        <h2 class="av-h2" id="svc-h">${esc(tx('servicesTitle'))}</h2>
        <p class="av-intro">${esc(tx('servicesIntro'))}</p>
        <ul class="av-svc-list">
          ${tx('services').map((s) => `
            <li class="av-svc">
              <h3 class="av-svc-title"><span class="av-svc-icon">${ICONS[s.key]}</span>${esc(s.t)}</h3>
              <div>
                <p class="av-svc-text">${esc(s.d)}</p>
                <ul class="av-tags">${s.tags.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
              </div>
              <button type="button" class="av-btn" data-open-chat data-prefill="${esc(tx('prefill') + s.t)}">${ICONS.chat}${esc(tx('talk'))}</button>
            </li>`).join('')}
        </ul>
      </section>

      <section class="av-wrap av-steps-sec" aria-labelledby="steps-h">
        <h2 class="av-h2" id="steps-h">${esc(tx('stepsTitle'))}</h2>
        <ol class="av-steps">
          ${tx('steps').map(([h, p]) => `<li class="av-step"><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}
        </ol>
      </section>
    </main>

    <section class="av-contact" id="contact" aria-labelledby="contact-h">
      <div class="av-wrap av-contact-grid">
        <div>
          <h2 class="av-h2" id="contact-h">${esc(tx('contactTitle'))}</h2>
          <p class="av-contact-lede">${esc(tx('contactLede'))}</p>
          <div class="av-ways">
            <a class="av-way" href="tel:${BIZ.phoneTel}">${ICONS.phone}<span><small>${esc(tx('call'))}</small><strong>${BIZ.phoneDisplay}</strong></span></a>
            <a class="av-way" href="mailto:${BIZ.email}">${ICONS.mail}<span><small>${esc(tx('write'))}</small><strong>${BIZ.email}</strong></span></a>
            <button type="button" class="av-way" data-open-chat>${ICONS.chat}<span><small>${esc(tx('chatWaySub'))}</small><strong>${esc(tx('chatWay'))}</strong></span></button>
          </div>
        </div>
        <form class="av-form" data-contact novalidate>
          <label class="av-field">${esc(tx('name'))}
            <input name="name" autocomplete="name" maxlength="120" required /></label>
          <div class="av-form-row">
            <label class="av-field">${esc(tx('email'))}
              <input name="email" type="email" autocomplete="email" maxlength="200" /></label>
            <label class="av-field">${esc(tx('phone'))}
              <input name="phone" type="tel" autocomplete="tel" maxlength="40" /></label>
          </div>
          <p class="av-note" style="margin-top:-6px;color:var(--slate)">${esc(tx('oneOf'))}</p>
          <label class="av-field"><span>${esc(tx('message'))} <small>(${esc(tx('optional'))})</small></span>
            <textarea name="message" rows="4" maxlength="2000" placeholder="${esc(tx('messagePh'))}"></textarea></label>
          <div class="av-hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" /></div>
          <button type="submit" class="av-btn av-btn--go">${esc(tx('send'))}</button>
          <p class="av-note" data-contact-msg role="status"></p>
        </form>
      </div>
    </section>

    <footer class="av-foot">
      <div class="av-wrap">
        <span>© ${new Date().getFullYear()} AliviaTech${lang === 'fr' ? ' :' : ':'} ${esc(tx('slogan').replace(/^./, (c) => c.toLowerCase()))} ${esc(tx('rights'))}</span>
        <span>${esc(tx('hostedBy'))} ${esc(BIZ.church)}</span>
      </div>
    </footer>

    <button type="button" class="av-fab" data-open-chat data-fab aria-label="${esc(tx('chatOpen'))}">${ICONS.chat}<span>${esc(tx('chatOpen'))}</span><span class="av-fab-dot" data-chat-dot hidden></span></button>
    <div class="av-chat" data-chat-panel role="dialog" aria-label="${esc(tx('chatTitle'))}" hidden></div>
  `;

  root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    storage(false, LANG_KEY, lang);
    render();
  }));
  root.querySelectorAll('[data-open-chat]').forEach((b) => b.addEventListener('click', () => openChat(b.dataset.prefill || '')));
  wireContactForm(root.querySelector('[data-contact]'));
  playDemo(root.querySelector('[data-demo]'));
  if (chatOpen) openChat();
}

// The sample conversation plays once: typing dots, then each bubble.
function playDemo(box) {
  const lines = tx('demo');
  const bubble = ([who, text]) => `<div class="av-bub av-bub--${who === 'us' ? 'us' : 'them'} av-in">${esc(text)}</div>`;
  if (reducedMotion()) { box.insertAdjacentHTML('beforeend', lines.map(bubble).join('')); return; }
  let t = 400;
  lines.forEach((line) => {
    if (line[0] === 'us') {
      demoTimers.push(setTimeout(() => box.insertAdjacentHTML('beforeend', '<div class="av-typing av-in" data-typing><i></i><i></i><i></i></div>'), t));
      t += 1100;
      demoTimers.push(setTimeout(() => { box.querySelector('[data-typing]')?.remove(); box.insertAdjacentHTML('beforeend', bubble(line)); }, t));
    } else {
      demoTimers.push(setTimeout(() => box.insertAdjacentHTML('beforeend', bubble(line)), t));
    }
    t += 900;
  });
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
  const note = (text, ok) => { msg.textContent = text; msg.className = `av-note ${ok ? 'av-note--ok' : 'av-note--err'}`; };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const phone = String(fd.get('phone') || '').trim();
    if (!name) { note(tx('needName')); form.elements.name.focus(); return; }
    if (!email && !phone) { note(tx('needContact')); form.elements.email.focus(); return; }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = tx('sending');
    const { data: token, error } = await supabase.rpc('submit_business_contact', {
      p_name: name, p_email: email || null, p_phone: phone || null,
      p_message: String(fd.get('message') || '').trim() || null, p_lang: lang, p_website: String(fd.get('website') || ''),
    });
    btn.disabled = false;
    btn.textContent = tx('send');
    if (error) { note(errorText(error)); return; }
    // The request is also a conversation on the owner's side: keep it
    // here, so a reply shows up in the chat.
    if (token) {
      chatToken = token;
      storage(false, TOKEN_KEY, chatToken);
      lastId = 0;
      messages = [];
      knownChangedAt = null;
      poll();
    }
    form.reset();
    note(tx('sent'), true);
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

function openChat(prefill = '') {
  chatOpen = true;
  const p = panel();
  p.hidden = false;
  document.querySelector('[data-fab]').hidden = window.innerWidth < 640;
  document.querySelector('[data-chat-dot]')?.setAttribute('hidden', '');
  p.innerHTML = `
    <div class="av-chat-head">
      ${MARK}
      <div><div class="av-phone-name">${esc(tx('chatTitle'))}</div><div class="av-phone-status">${esc(tx('online'))}</div></div>
      <button type="button" class="av-chat-close" data-chat-close aria-label="${esc(tx('chatClose'))}">&times;</button>
    </div>
    <div class="av-chat-body" data-chat-body></div>
    <div class="av-chat-foot" data-chat-foot></div>`;
  p.querySelector('[data-chat-close]').addEventListener('click', closeChat);
  if (chatToken) showConversation(prefill); else showStartForm(prefill);
}

function closeChat() {
  chatOpen = false;
  panel().hidden = true;
  document.querySelector('[data-fab]').hidden = false;
}

function showStartForm(prefill = '') {
  const body = panel().querySelector('[data-chat-body]');
  const foot = panel().querySelector('[data-chat-foot]');
  body.innerHTML = `<div class="av-chat-hint">${esc(tx('chatIntro'))}</div>`;
  foot.innerHTML = `
    <form data-chat-start style="display:grid;gap:8px">
      <input name="name" maxlength="120" autocomplete="name" placeholder="${esc(tx('chatName'))}" aria-label="${esc(tx('chatName'))}" />
      <input name="contact" maxlength="200" autocomplete="email" placeholder="${esc(tx('chatContact'))}" aria-label="${esc(tx('chatContact'))}" />
      <textarea name="body" rows="2" maxlength="2000" placeholder="${esc(tx('chatFirst'))}" aria-label="${esc(tx('chatFirst'))}">${esc(prefill)}</textarea>
      <div class="av-hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off" /></div>
      <button type="submit" class="av-chat-start-btn">${esc(tx('chatStart'))}</button>
      <p class="av-note av-note--err" data-chat-msg style="font-size:13px"></p>
    </form>`;
  const form = foot.querySelector('[data-chat-start]');
  (form.elements.name.value ? form.elements.body : form.elements.name).focus({ preventScroll: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const contact = String(fd.get('contact') || '').trim();
    const text = String(fd.get('body') || '').trim();
    const m = foot.querySelector('[data-chat-msg]');
    if (!name) { m.textContent = tx('needName'); form.elements.name.focus(); return; }
    if (!text) { form.elements.body.focus(); return; }
    const isEmail = contact.includes('@');
    const btn = form.querySelector('button');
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
    knownChangedAt = null;
    showConversation();
  });
}

function showConversation(prefill = '') {
  const foot = panel().querySelector('[data-chat-foot]');
  foot.innerHTML = `
    <form class="av-chat-send" data-chat-send>
      <textarea name="body" rows="1" maxlength="2000" placeholder="${esc(tx('chatPlaceholder'))}" aria-label="${esc(tx('chatPlaceholder'))}">${esc(prefill)}</textarea>
      <button type="submit" aria-label="${esc(tx('chatSend'))}">${ICONS.send}</button>
    </form>
    <div class="av-chat-meta"><span class="av-note av-note--err" data-chat-msg style="font-size:13px"></span><button type="button" data-chat-new>${esc(tx('chatNew'))}</button></div>`;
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
  if (prefill) ta.focus({ preventScroll: true });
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
    <div class="av-bub ${m.from_owner ? 'av-bub--us' : 'av-bub--them'}">
      ${m.from_owner ? '<span class="av-bub-name">AliviaTech</span>' : ''}<p>${esc(m.body)}</p>
      <span class="av-bub-time">${m.edited_at ? `${esc(tx('edited'))}, ` : ''}${fmt(m.created_at)}</span>
    </div>`).join('')
    + (messages.length && !messages.some((m) => m.from_owner) ? `<p class="av-chat-wait">${esc(tx('chatWaiting'))}</p>` : '');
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
  const incoming = data.messages || [];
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
    if (!chatOpen) document.querySelector('[data-chat-dot]')?.removeAttribute('hidden');
  }
  drawMessages();
}

function schedulePolling() {
  clearInterval(pollTimer);
  // Every 4 s while the chat is open, about every 30 s otherwise (to show
  // the dot when a reply arrives); nothing while the tab is hidden.
  pollTimer = setInterval(() => {
    if (document.hidden || !chatToken) return;
    if (chatOpen || Date.now() % 30000 < 4000) poll();
  }, 4000);
}

render();
schedulePolling();
if (chatToken) poll();
