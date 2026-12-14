// The church's public website (site.html), rebuilt in Main from the
// former Base44 site at www.vpdottawa.com so it no longer needs a paid
// website builder. Same sections and look (navy, cream and gold;
// Playfair Display titles), in French and English (the EN/FR switch
// shares the app's language setting).
//
// Content: every text, photo and list comes from site_content (sql/192,
// edited by the super admin in Church logo & info -> Edit website) laid
// over the starting content in js/siteContent.js. Only the fixed labels
// (section kickers, button names) live here.
// From the app (public-portal): "Programmes à venir" lists the church
// calendar's program dates and public events (any change in the calendar
// shows here), "Nos Messages" the latest sermons (the old site's four
// videos while there are none).
// Live (same check as live.html and the members' live banner: live-status,
// the YouTube links and live-service times in Church logo & info): while
// the church is live, the stream plays in the "En direct" section and a
// red LIVE button shows in the header; otherwise the section shows the
// next live service with a countdown. Checked every minute, and every 20 s
// around service time. Only the parts that change are redrawn, so a
// playing video is not restarted.
// Courses: each card can be linked to a VPD Academy course and opens it.
// Sign-in: "Connexion" opens Main's sign-in; once signed in the button
// becomes "Mon espace" and goes straight into the app.
// On/off (church_branding.site_live, sql/191): while off, visitors are sent
// to the guest page (welcome.html); site.html?preview=1 ("View website")
// always shows the site, with a notice saying whether it is online.
import { supabase } from './supabaseClient.js';
import { mergeContent, pick, isHttps } from './siteContent.js';
import { fetchLiveStatus, youtubeEmbedUrl, youtubeWatchUrl } from './liveStatus.js';
import { serviceState, formatCountdown, formatServiceTime, slotFor, placeLabel } from './liveSchedule.js';

const LANG_KEY = 'choir-hub-lang';
const NAVY = '#0B1F3A';
const GOLD = '#D4AF37';
const CREAM = '#F4E9D8';

const T = {
  fr: {
    nav: [['about', 'Notre Église'], ['programmes', 'Programmes'], ['messages', 'Messages'], ['cours', 'Cours'], ['leaders', 'Leadership'], ['books', 'Livres'], ['donate', 'Dons'], ['contact', 'Contact']],
    book: 'Prendre Rendez-vous', youtube: 'YouTube', signin: 'Connexion', myApp: 'Mon espace', menu: 'Menu', planVisit: 'Planifier ma Venue',
    popKicker: 'Bienvenue', memberTitle: 'Devenir membre de la VPD', memberText: 'Enregistrez-vous ici pour devenir membre de la VPD Ottawa.', memberBtn: 'Devenir membre', close: 'Fermer',
    heroKicker: 'Ottawa, Canada', heroBook: 'Prendre Rendez-Vous avec le Pasteur', heroPrayer: 'Demande de prière',
    aboutKicker: 'Bienvenue chez vous', visionKicker: 'Notre Identité', progKicker: 'Rejoignez-nous',
    directions: "Obtenir l'itinéraire", contactUs: 'Nous contacter',
    upKicker: 'Annonces', special: 'Spécial', register: "S'inscrire", free: 'Gratuit',
    msgKicker: 'Prédications', msgAll: 'Voir tous les messages',
    liveKicker: 'En direct', liveBtn: 'Ouvrir la chaîne YouTube', livePage: 'Page du direct',
    liveNow: 'EN DIRECT', liveNowTitle: 'Nous sommes en direct', watchYt: 'Regarder sur YouTube', nextLive: 'Prochain direct', countdown: 'Le direct commence dans',
    starting: 'Le culte commence', startingSub: 'Le direct va apparaître ici dans un instant. Inutile de recharger la page.',
    galKicker: 'Galerie', comKicker: 'Communauté', leadKicker: 'Nos pasteurs', teamKicker: 'Équipe',
    booksKicker: 'Publications', onAmazon: 'Voir le livre',
    giveKicker: 'Offrandes et libéralités',
    interac: ['Virement Interac', "Envoyez votre don directement par virement Interac à l'adresse suivante.", "Copier l'email"],
    paypal: ['PayPal', "Donnez en toute sécurité via PayPal. Copiez l'email ou ouvrez votre application PayPal.", "Copier l'email PayPal"],
    tithely: ['Tithe.ly', 'Donnez facilement et en toute sécurité via Tithe.ly, une plateforme de don certifiée.', 'Donner via Tithe.ly'],
    cashapp: ['CashApp', 'Vous pouvez aussi soutenir la VPD Ottawa avec CashApp en utilisant le lien sécurisé ci-dessous.', 'Payer avec CashApp'],
    tax: ["Demande de formulaire d'impôts", "Vous avez besoin d'un formulaire d'impôts lié à vos dons ? Remplissez le formulaire de demande ici.", 'Demander mon formulaire'],
    copied: 'Copié !',
    visitKicker: 'Première visite', memKicker: 'Votre Parcours', memBtn: 'Inscrivez-vous à nos cours', enroll: 'Inscrivez-vous maintenant',
    contactKicker: 'Nous Rejoindre', hoursTitle: 'Horaires de Culte',
    reqTitle: 'Contact et requêtes', reqText: 'Partagez votre demande avec nous. Nous prierons avec vous.', reqPrayer: 'Faire une demande de prière', reqBook: 'Prendre rendez-vous avec le pasteur',
    footNav: 'Navigation', footContact: 'Contact', footHours: 'Horaires', scan: 'Scannez pour visiter le site',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. Tous droits réservés.',
    previewOn: 'Aperçu : ce site est en ligne. Les visiteurs le voient.', previewOff: "Aperçu : ce site est hors ligne. Les visiteurs voient encore la page d'accueil invité. Mettez-le en ligne dans Logo et infos de l'église.",
  },
  en: {
    nav: [['about', 'Our Church'], ['programmes', 'Services'], ['messages', 'Messages'], ['cours', 'Courses'], ['leaders', 'Leadership'], ['books', 'Books'], ['donate', 'Give'], ['contact', 'Contact']],
    book: 'Book a Meeting', youtube: 'YouTube', signin: 'Sign in', myApp: 'My app', menu: 'Menu', planVisit: 'Plan My Visit',
    popKicker: 'Welcome', memberTitle: 'Become a VPD member', memberText: 'Register here to become a member of VPD Ottawa.', memberBtn: 'Become a member', close: 'Close',
    heroKicker: 'Ottawa, Canada', heroBook: 'Book a Meeting with the Pastor', heroPrayer: 'Prayer Request',
    aboutKicker: 'Welcome home', visionKicker: 'Who We Are', progKicker: 'Join us',
    directions: 'Get directions', contactUs: 'Contact us',
    upKicker: 'Announcements', special: 'Special', register: 'Register', free: 'Free',
    msgKicker: 'Preaching', msgAll: 'See all messages',
    liveKicker: 'Live', liveBtn: 'Open the YouTube channel', livePage: 'Live page',
    liveNow: 'LIVE', liveNowTitle: 'We are live', watchYt: 'Watch on YouTube', nextLive: 'Next live service', countdown: 'The live starts in',
    starting: 'The service is starting', startingSub: 'The live stream will appear here in a moment. No need to reload the page.',
    galKicker: 'Gallery', comKicker: 'Community', leadKicker: 'Our pastors', teamKicker: 'Team',
    booksKicker: 'Publications', onAmazon: 'See the book',
    giveKicker: 'Offerings and giving',
    interac: ['Interac e-Transfer', 'Send your gift directly by Interac e-Transfer to the following address.', 'Copy email'],
    paypal: ['PayPal', 'Give securely through PayPal. Copy the email or open your PayPal app.', 'Copy PayPal email'],
    tithely: ['Tithe.ly', 'Give easily and securely through Tithe.ly, a certified giving platform.', 'Give with Tithe.ly'],
    cashapp: ['CashApp', 'You can also support VPD Ottawa with CashApp using the secure link below.', 'Pay with CashApp'],
    tax: ['Tax receipt request', 'Need a tax receipt for your donations? Fill in the request form here.', 'Request my receipt'],
    copied: 'Copied!',
    visitKicker: 'First visit', memKicker: 'Your Journey', memBtn: 'Sign up for our courses', enroll: 'Sign up now',
    contactKicker: 'Join Us', hoursTitle: 'Service Times',
    reqTitle: 'Contact and requests', reqText: 'Share your request with us. We will pray with you.', reqPrayer: 'Send a prayer request', reqBook: 'Book a meeting with the pastor',
    footNav: 'Navigation', footContact: 'Contact', footHours: 'Hours', scan: 'Scan to visit the site',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. All rights reserved.',
    previewOn: 'Preview: this website is online. Visitors see it.', previewOff: 'Preview: this website is offline. Visitors still see the guest page. Turn it on in Church logo & info.',
  },
};

const LINKS = { booking: 'booking.html', prayer: 'prayer.html', register: 'register.html', join: 'index.html?join=1', signin: 'index.html?signin=1', app: 'index.html', live: 'live.html' };
// The old site's messages, shown while the app has no sermons.
const FALLBACK_MESSAGES = [
  ['4D-a8Pz6gL8', 'PR. FRANCIS NGAWALA - LE VOLEUR & LE BERGER'],
  ['OraxMCOeFV4', 'PR. FRANCIS NGAWALA - INTRODUCTION A LA NOTION DES TRIBUNAUX SATANIQUES'],
  ['C0x6XLb2_ik', 'PR. FRANCIS NGAWALA - LA PUISSANCE DU JEUNE ET LA FORCE SPIRITUELLE'],
  ['AuA630vT_kM', 'PR. FRANCIS NGAWALA - LA PUISSANCE DU JEUNE ET LA FORCE SPIRITUELLE'],
].map(([id, title]) => ({ title, preacher: 'Prophète Francis Ngawala', video_url: `https://www.youtube.com/watch?v=${id}` }));

let lang = (() => {
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'en' || v === 'fr') return v; } catch { /* storage blocked */ }
  return (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'fr';
})();
let C = mergeContent(null);
let portal = null;
let menuOpen = false;
const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
let siteLive = null; // from church_branding.site_live
let liveStatus = null; // from live-status (null until known or on failure)
const signedIn = (() => {
  try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; }
})();

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const L = (v) => pick(v, lang);
const img = (u) => (isHttps(u) ? esc(u) : '');
const ytId = (url) => (String(url || '').match(/(?:youtu\.be\/|v=|embed\/|live\/|shorts\/)([\w-]{11})/) || [])[1] || null;
const tx = () => T[lang];
const ext = 'target="_blank" rel="noopener"';
const btnGold = `inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full font-semibold text-[15px] text-[${NAVY}] bg-[${GOLD}] hover:brightness-105`;
const btnLine = 'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full font-semibold text-[15px] border border-current';
const pill = `inline-flex h-10 px-4 rounded-full items-center text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]`;

const kicker = (text, light) => `<p class="m-0 text-xs font-semibold tracking-[.3em] uppercase ${light ? 'text-[#E8CF7A]' : 'text-[#B8912A]'}">${esc(text)}</p>`;
const title = (text, light) => `<h2 class="m-0 font-display text-[34px] sm:text-[44px] leading-tight ${light ? 'text-white' : `text-[${NAVY}]`}">${esc(text)}</h2>`;
const cream = (id, inner) => `<section id="${id}" class="scroll-mt-20 bg-[${CREAM}] px-5 py-16 sm:py-24"><div class="max-w-6xl mx-auto">${inner}</div></section>`;
const navy = (id, inner) => `<section id="${id}" class="scroll-mt-20 px-5 py-16 sm:py-24 text-white" style="background:linear-gradient(135deg,#13294B 0%,${NAVY} 100%)"><div class="max-w-6xl mx-auto">${inner}</div></section>`;
const head = (k, ti, sub, light) => `<div class="text-center max-w-3xl mx-auto flex flex-col gap-3 mb-10">${kicker(k, light)}${title(ti, light)}${sub ? `<p class="m-0 text-[16px] leading-relaxed ${light ? 'text-[#C9D2E3]' : 'text-[#4B5563]'}">${esc(sub)}</p>` : ''}</div>`;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const photos = (v) => (Array.isArray(v) ? v.filter(isHttps) : []);

function header() {
  const t = tx();
  const account = signedIn ? [LINKS.app, t.myApp] : [LINKS.signin, t.signin];
  return `<header class="fixed top-0 inset-x-0 z-40 backdrop-blur bg-[${NAVY}]/90 border-b border-white/10">
    <div class="max-w-7xl mx-auto px-4 h-16 flex items-center gap-3">
      <a href="#top" class="min-w-0 shrink overflow-hidden"><img src="${img(C.hero.logo)}" alt="VPD Ottawa" class="h-11 w-auto max-w-[130px] sm:max-w-[200px] object-contain object-left"></a>
      <nav class="hidden xl:flex items-center gap-1 mx-auto" aria-label="${esc(t.menu)}">
        ${t.nav.map(([id, label]) => `<a href="#${id}" class="px-2.5 h-10 flex items-center whitespace-nowrap text-[14px] font-medium text-white/85 hover:text-[${GOLD}]">${esc(label)}</a>`).join('')}
      </nav>
      <div class="ml-auto xl:ml-0 flex items-center gap-2 shrink-0">
        ${isLive() ? `<a href="#live" data-close-menu class="shrink-0 h-10 px-3 rounded-full inline-flex items-center gap-2 text-[13px] font-bold text-white bg-[#C81E1E] whitespace-nowrap"><span class="w-2.5 h-2.5 rounded-full bg-white animate-pulse" aria-hidden="true"></span>${esc(t.liveNow)}</a>` : ''}
        <div class="flex rounded-full border border-white/20 p-0.5 text-xs font-bold" role="group" aria-label="Langue / Language">
          ${['en', 'fr'].map((l) => `<button type="button" data-lang="${l}" aria-pressed="${l === lang}" class="h-8 min-w-[36px] px-2 rounded-full ${l === lang ? `bg-[${GOLD}] text-[${NAVY}]` : 'text-white/80'}">${l.toUpperCase()}</button>`).join('')}
        </div>
        <a href="${LINKS.booking}" class="hidden sm:inline-flex h-10 px-4 rounded-full items-center whitespace-nowrap text-[13px] font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(t.book)}</a>
        <a href="${esc(C.footer.youtube)}" ${ext} class="hidden md:inline-flex xl:hidden 2xl:inline-flex h-10 px-4 rounded-full items-center text-[13px] font-semibold text-white border border-white/25">${esc(t.youtube)}</a>
        <a href="${account[0]}" data-el="account" class="hidden md:inline-flex h-10 px-4 whitespace-nowrap rounded-full items-center text-[13px] font-semibold text-white border border-white/25">${esc(account[1])}</a>
        <button type="button" data-action="menu" aria-expanded="${menuOpen}" aria-controls="site-menu" class="xl:hidden h-10 w-10 rounded-full border border-white/25 text-white flex items-center justify-center" aria-label="${esc(t.menu)}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
    </div>
    ${menuOpen ? `<nav id="site-menu" class="xl:hidden border-t border-white/10 bg-[${NAVY}] px-4 pb-4 flex flex-col">
      ${t.nav.map(([id, label]) => `<a href="#${id}" data-close-menu class="h-12 flex items-center text-white border-b border-white/10">${esc(label)}</a>`).join('')}
      <div class="flex flex-wrap gap-2 pt-3">
        <a href="${LINKS.booking}" class="${btnGold}">${esc(t.book)}</a>
        <a href="${esc(C.footer.youtube)}" ${ext} class="${btnLine} text-white">${esc(t.youtube)}</a>
        <a href="${account[0]}" class="${btnLine} text-white">${esc(account[1])}</a>
      </div>
    </nav>` : ''}
  </header>`;
}

function hero() {
  const t = tx();
  const h = C.hero;
  return `<section id="top" class="relative min-h-[100svh] flex items-center justify-center text-center overflow-hidden px-5 pt-24 pb-16 bg-[${NAVY}]">
    ${img(h.photo) ? `<img src="${img(h.photo)}" alt="" class="absolute inset-0 w-full h-full object-cover opacity-30">` : ''}
    <span class="absolute inset-0" style="background:linear-gradient(180deg,rgba(11,31,58,.75) 0%,rgba(11,31,58,.92) 100%)"></span>
    <div class="relative max-w-3xl flex flex-col items-center gap-6">
      <p class="m-0 flex items-center gap-3 text-xs font-semibold tracking-[.35em] uppercase text-[#E8CF7A]"><span class="w-10 h-px bg-current"></span>${esc(t.heroKicker)}<span class="w-10 h-px bg-current"></span></p>
      ${img(h.logo) ? `<img src="${img(h.logo)}" alt="Communauté La Voix de la Puissance Divine Ottawa" class="w-[260px] sm:w-[360px] h-auto">` : ''}
      <p class="m-0 text-[18px] sm:text-[22px] leading-relaxed text-white/90">${esc(L(h.text))}</p>
      <p class="m-0 font-script text-[30px] sm:text-[38px] text-[${GOLD}]">${esc(L(h.script))}</p>
      <div class="flex flex-wrap justify-center gap-3">
        <a href="${LINKS.booking}" class="${btnGold}">${esc(t.heroBook)}</a>
        <a href="${LINKS.prayer}" class="${btnLine} text-white">${esc(t.heroPrayer)}</a>
      </div>
      <ul class="list-none m-0 p-0 flex flex-wrap justify-center gap-x-6 gap-y-2 pt-6 text-sm text-white/70">
        ${list(h.pillars).map((p) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-[${GOLD}]"></span>${esc(L(p.name))}</li>`).join('')}
      </ul>
    </div>
  </section>`;
}

function memberCard() {
  const t = tx();
  return `<div class="bg-white rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-5">
    <span class="w-12 h-12 rounded-full bg-[${NAVY}] text-[${GOLD}] flex items-center justify-center shrink-0"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg></span>
    <div class="flex-1"><h3 class="m-0 font-display text-[22px] text-[${NAVY}]">${esc(t.memberTitle)}</h3><p class="m-0 mt-1 text-[#4B5563]">${esc(t.memberText)}</p></div>
    <a href="${LINKS.register}" class="${btnGold}">${esc(t.memberBtn)}</a>
  </div>`;
}

function about() {
  const a = C.about;
  return cream('about', `<div class="grid lg:grid-cols-2 gap-10 items-center">
    <div class="flex flex-col gap-5">${kicker(tx().aboutKicker)}${title(L(a.title))}<p class="m-0 text-[17px] leading-relaxed text-[#374151]">${esc(L(a.text))}</p></div>
    ${img(a.photo) ? `<img src="${img(a.photo)}" alt="VPD Ottawa" loading="lazy" class="w-full aspect-[4/3] object-cover rounded-3xl shadow-lg">` : ''}
  </div><div class="mt-10">${memberCard()}</div>`);
}

function vision() {
  const v = C.vision;
  return navy('vision', `${head(tx().visionKicker, L(v.title), L(v.text), true)}
    ${L(v.verse) ? `<p class="text-center -mt-4 mb-10 font-script text-[26px] text-[${GOLD}]">${esc(L(v.verse))}</p>` : ''}
    <div class="grid md:grid-cols-3 gap-5">${list(v.cards).map((c) => `<div class="rounded-3xl p-7 border border-white/10 bg-white/5 text-center"><h3 class="m-0 font-display text-[24px] text-[${GOLD}]">${esc(L(c.title))}</h3><p class="m-0 mt-3 text-white/80 leading-relaxed">${esc(L(c.text))}</p></div>`).join('')}</div>`);
}

function programmes() {
  const t = tx();
  const s = C.services;
  return cream('programmes', `${head(t.progKicker, L(s.title), L(s.sub))}
    <div class="grid sm:grid-cols-2 gap-6">${list(s.items).map((p) => `<article class="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
      ${img(p.photo) ? `<img src="${img(p.photo)}" alt="${esc(L(p.name))}" loading="lazy" class="w-full aspect-[16/10] object-cover">` : ''}
      <div class="p-6 flex flex-col gap-2"><p class="m-0 text-sm font-semibold text-[#B8912A]">${esc(L(p.when))}</p><h3 class="m-0 font-display text-[24px] text-[${NAVY}]">${esc(L(p.name))}</h3><p class="m-0 text-[18px] font-bold text-[${NAVY}]">${esc(L(p.time))}</p><p class="m-0 text-[#4B5563] leading-relaxed">${esc(L(p.text))}</p></div>
    </article>`).join('')}</div>
    <div class="flex flex-wrap justify-center gap-3 mt-10"><a href="https://maps.google.com/?q=${encodeURIComponent(C.contact.address || '')}" ${ext} class="${btnGold}">${esc(t.directions)}</a><a href="#contact" class="${btnLine} text-[${NAVY}]">${esc(t.contactUs)}</a></div>`);
}

// The church calendar's upcoming program dates and public events (from
// the app, public-portal): change the calendar and this follows.
function upcoming() {
  const t = tx();
  const loc = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const prog = (portal?.program || []).map((p) => ({ when: new Date(`${p.date}T12:00:00`), dateOnly: true, title: p.title, text: p.description, flyer: p.flyer_url, special: p.is_special }));
  const evts = (portal?.events || []).map((e) => ({ when: new Date(e.start_at), title: e.title, text: e.description, place: e.location, price: e.price_cents, eventId: e.id }));
  const items = [...prog, ...evts].filter((i) => i.title && !Number.isNaN(i.when.getTime())).sort((a, b) => a.when - b.when).slice(0, 9);
  if (!items.length) return '';
  const capTitle = (s) => { const v = String(s || ''); return v === v.toUpperCase() ? v.charAt(0) + v.slice(1).toLowerCase() : v; };
  const u = C.upcoming;
  return cream('annonces', `${head(t.upKicker, L(u.title), L(u.sub))}
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">${items.map((i) => {
    const day = i.when.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
    const time = i.dateOnly ? '' : i.when.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
    return `<article data-el="upcoming-item" class="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
      ${i.flyer ? `<a href="${esc(i.flyer)}" ${ext}><img src="${esc(i.flyer)}" alt="${esc(i.title)}" loading="lazy" class="w-full aspect-[4/5] object-cover"></a>`
    : `<div class="aspect-[16/9] flex flex-col items-center justify-center text-white" style="background:linear-gradient(135deg,#13294B 0%,${NAVY} 100%)"><span class="text-sm font-semibold text-[#E8CF7A] uppercase tracking-widest">${esc(i.when.toLocaleDateString(loc, { month: 'short' }))}</span><span class="font-display text-[56px] leading-none">${i.when.getDate()}</span></div>`}
      <div class="p-5 flex flex-col gap-1 flex-1"><p class="m-0 text-sm font-semibold text-[#B8912A] first-letter:uppercase">${esc([day, time].filter(Boolean).join(' · '))}</p>
        <h3 class="m-0 font-display text-[20px] text-[${NAVY}]">${esc(capTitle(i.title))}${i.special ? ` <span class="align-middle text-[11px] font-sans font-semibold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">${esc(t.special)}</span>` : ''}</h3>
        ${i.place ? `<p class="m-0 text-sm text-[#4B5563]">${esc(i.place)}</p>` : ''}
        ${i.text ? `<p class="m-0 mt-1 text-sm text-[#4B5563]">${esc(i.text)}</p>` : ''}
        ${i.eventId ? `<a href="event.html?event=${encodeURIComponent(i.eventId)}" class="self-start mt-3 ${pill}">${esc(t.register)}${i.price ? '' : ` · ${esc(t.free)}`}</a>` : ''}
      </div>
    </article>`;
  }).join('')}</div>`);
}

function messages() {
  const t = tx();
  const m = C.messages;
  const fromApp = (portal?.sermons || []).filter((s) => ytId(s.video_url)).slice(0, 4);
  const items = fromApp.length ? fromApp : FALLBACK_MESSAGES;
  const channel = isHttps(m.channel) ? m.channel : C.footer.youtube;
  return navy('messages', `${head(t.msgKicker, L(m.title), L(m.sub), true)}
    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">${items.map((s) => `<a href="${esc(s.video_url)}" ${ext} class="group rounded-2xl overflow-hidden bg-white/5 border border-white/10 flex flex-col">
      <span class="relative block aspect-video bg-black/40"><img src="https://i.ytimg.com/vi/${ytId(s.video_url)}/hqdefault.jpg" alt="" loading="lazy" class="w-full h-full object-cover group-hover:opacity-90"><span class="absolute inset-0 flex items-center justify-center"><span class="w-14 h-14 rounded-full bg-[${GOLD}] text-[${NAVY}] flex items-center justify-center"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span></span></span>
      <span class="p-4 flex flex-col gap-1"><span class="font-semibold leading-snug">${esc(s.title)}</span><span class="text-sm text-white/60">${esc(s.preacher || '')}</span></span>
    </a>`).join('')}</div>
    <div class="text-center mt-10"><a href="${esc(String(channel || '').replace(/\/$/, ''))}/streams" ${ext} class="${btnGold}">${esc(t.msgAll)}</a></div>`);
}

const isLive = () => Boolean(liveStatus?.configured && liveStatus.live && liveStatus.video_id);
const liveTz = () => liveStatus?.timezone || 'America/Toronto';

function liveBody() {
  const t = tx();
  const l = C.live;
  if (isLive()) {
    const id = liveStatus.video_id;
    return `<div class="max-w-4xl mx-auto">
      <p class="m-0 mb-3 flex flex-wrap items-center gap-3"><span class="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold tracking-wider text-white bg-[#C81E1E]"><span class="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>${esc(t.liveNow)}</span>
        <span class="font-display text-[22px] text-[${NAVY}]">${esc(liveStatus.title || t.liveNowTitle)}</span></p>
      <div class="relative w-full overflow-hidden rounded-3xl bg-black shadow-lg" style="padding-top:56.25%">
        <iframe data-el="live-player" class="absolute inset-0 w-full h-full" src="${esc(youtubeEmbedUrl(id))}" title="${esc(liveStatus.title || 'YouTube')}" frameborder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
      </div>
      <div class="flex flex-wrap justify-center gap-3 mt-6"><a href="${esc(youtubeWatchUrl(id))}" ${ext} class="${btnGold}">${esc(t.watchYt)}</a><a href="${LINKS.live}" class="${btnLine} text-[${NAVY}]">${esc(t.livePage)}</a></div>
    </div>`;
  }
  const ytLive = `${String(C.footer.youtube || '').replace(/\/$/, '')}/live`;
  let overlay = `<span class="text-lg font-semibold">${esc(L(l.soon))}</span>`;
  if (liveStatus?.configured) {
    const st = serviceState(liveStatus.schedule, liveTz());
    if (st.state === 'starting') {
      overlay = `<span class="block text-2xl font-display">⏳ ${esc(t.starting)}</span><span class="block text-sm text-white/80 mt-1">${esc(t.startingSub)}</span>`;
    } else if (st.next) {
      const place = placeLabel(slotFor(liveStatus.schedule, st.next, liveTz()), C.contact.address, lang);
      overlay = `<span class="block text-xs font-semibold tracking-[.25em] uppercase text-[#E8CF7A]">${esc(t.nextLive)}</span>
        <span class="block font-display text-[26px] sm:text-[30px] first-letter:uppercase">${esc(formatServiceTime(st.next, liveTz(), lang))}</span>
        ${place ? `<span class="block text-sm text-[#E8CF7A]">${esc(place)}</span>` : ''}
        <span class="block text-sm text-white/80 mt-3">${esc(t.countdown)}</span>
        <span data-el="live-countdown" class="block text-3xl sm:text-4xl font-bold tabular-nums">${esc(formatCountdown(st.next - Date.now(), lang))}</span>`;
    }
  }
  return `<a href="${esc(liveStatus?.channel_url || ytLive)}" ${ext} class="relative block max-w-4xl mx-auto rounded-3xl overflow-hidden shadow-lg bg-[${NAVY}]">
      ${img(l.photo) ? `<img src="${img(l.photo)}" alt="" loading="lazy" class="w-full aspect-video object-cover">` : '<span class="block aspect-video"></span>'}
      <span class="absolute inset-x-0 bottom-0 p-5 sm:p-7 text-white" style="background:linear-gradient(transparent,rgba(11,31,58,.92) 45%)">${overlay}</span>
    </a>
    <div class="flex flex-wrap justify-center gap-3 mt-8"><a href="${esc(liveStatus?.channel_url || ytLive)}" ${ext} class="${btnGold}">${esc(t.liveBtn)}</a><a href="${LINKS.live}" class="${btnLine} text-[${NAVY}]">${esc(t.livePage)}</a></div>`;
}

function live() {
  const t = tx();
  const l = C.live;
  return cream('live', `${head(t.liveKicker, L(l.title), L(l.sub))}<div data-slot="live">${liveBody()}</div>`);
}

function gallery() {
  const g = C.gallery;
  const ph = photos(g.photos);
  if (!ph.length) return '';
  return navy('gallery', `${head(tx().galKicker, L(g.title), L(g.sub), true)}
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">${ph.map((u, i) => `<a href="${esc(u)}" ${ext} class="${i === 0 ? 'col-span-2 row-span-2' : ''}"><img src="${esc(u)}" alt="VPD Ottawa" loading="lazy" class="w-full h-full aspect-square object-cover rounded-2xl"></a>`).join('')}</div>`);
}

function community() {
  const c = C.community;
  const ph = photos(c.photos);
  return navy('oeuvres', `<div class="grid lg:grid-cols-2 gap-10 items-center">
    <div class="grid ${ph.length > 1 ? 'grid-cols-2' : ''} gap-3">${ph.map((u, i) => `<img src="${esc(u)}" alt="VPD Ottawa" loading="lazy" class="w-full object-cover rounded-3xl ${ph.length > 1 && i === 0 ? 'col-span-2 aspect-[16/9]' : ph.length > 1 ? 'aspect-square' : 'aspect-[4/3]'}">`).join('')}</div>
    <div class="flex flex-col gap-4">${kicker(tx().comKicker, true)}${title(L(c.title), true)}<p class="m-0 font-script text-[28px] text-[${GOLD}]">${esc(L(c.tag))}</p><p class="m-0 text-[17px] leading-relaxed text-white/85">${esc(L(c.text))}</p></div>
  </div>`);
}

function leaders() {
  const l = C.leaders;
  return cream('leaders', `${head(tx().leadKicker, L(l.title), '')}
    <div class="grid md:grid-cols-2 gap-8">${list(l.items).map((p) => `<article class="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
      ${img(p.photo) ? `<img src="${img(p.photo)}" alt="${esc(L(p.name))}" loading="lazy" class="w-full aspect-[4/5] object-cover object-top">` : ''}
      <div class="p-7 flex flex-col gap-2"><p class="m-0 text-sm font-semibold text-[#B8912A]">${esc(L(p.role))}</p><h3 class="m-0 font-display text-[26px] text-[${NAVY}]">${esc(L(p.name))}</h3><p class="m-0 text-[#4B5563] leading-relaxed">${esc(L(p.bio))}</p></div>
    </article>`).join('')}</div>`);
}

function team() {
  const m = C.team;
  return navy('team', `${head(tx().teamKicker, L(m.title), L(m.text), true)}
    <figure class="m-0 max-w-5xl mx-auto">${img(m.photo) ? `<img src="${img(m.photo)}" alt="${esc(L(m.title))}" loading="lazy" class="w-full rounded-3xl object-cover">` : ''}<figcaption class="text-center mt-4 text-white/75">${esc(L(m.caption))}</figcaption></figure>`);
}

function books() {
  const b = C.books;
  if (!list(b.items).length) return '';
  return cream('books', `${head(tx().booksKicker, L(b.title), L(b.sub))}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-6">${list(b.items).map((k) => `<article class="flex flex-col gap-3 items-center text-center">
      ${img(k.photo) ? `<img src="${img(k.photo)}" alt="${esc(L(k.name))}" loading="lazy" class="w-full max-w-[220px] aspect-[2/3] object-cover rounded-xl shadow-lg">` : ''}
      <p class="m-0 font-semibold text-[${NAVY}] text-sm">${esc(L(k.name))}</p>
      ${isHttps(k.link) ? `<a href="${esc(k.link)}" ${ext} class="${pill}">${esc(tx().onAmazon)}</a>` : ''}
    </article>`).join('')}</div>
    ${L(b.more) ? `<p class="text-center mt-8 text-[#4B5563]">✦ ${esc(L(b.more))}</p>` : ''}`);
}

function donate() {
  const t = tx();
  const g = C.give;
  const card = ([h, p, b], action) => `<div class="rounded-3xl p-6 border border-white/10 bg-white/5 flex flex-col gap-3"><h3 class="m-0 font-display text-[22px] text-[${GOLD}]">${esc(h)}</h3><p class="m-0 text-white/80 text-[15px] leading-relaxed flex-1">${esc(p)}</p>${action(b)}</div>`;
  const copy = (email) => (b) => `<p class="m-0 font-semibold break-all">${esc(email)}</p><button type="button" data-copy="${esc(email)}" class="self-start h-10 px-4 rounded-full text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(b)}</button>`;
  const link = (url) => (b) => `<a href="${esc(url)}" ${ext} class="self-start ${pill}">${esc(b)}</a>`;
  return navy('donate', `${head(t.giveKicker, L(g.title), L(g.sub), true)}
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      ${g.interac ? card(t.interac, copy(g.interac)) : ''}
      ${g.paypal ? card(t.paypal, copy(g.paypal)) : ''}
      ${isHttps(g.tithely) ? card(t.tithely, link(g.tithely)) : ''}
      ${isHttps(g.cashapp) ? card(t.cashapp, link(g.cashapp)) : ''}
      ${isHttps(g.taxForm) ? card(t.tax, link(g.taxForm)) : ''}
    </div>`);
}

function visit() {
  const t = tx();
  const v = C.visit;
  return cream('visit', `${head(t.visitKicker, L(v.title), L(v.sub))}
    <div class="grid md:grid-cols-3 gap-6">${list(v.items).map((s, i) => `<div class="bg-white rounded-3xl p-7 shadow-sm flex flex-col gap-3"><span class="w-10 h-10 rounded-full bg-[${NAVY}] text-[${GOLD}] font-bold flex items-center justify-center">${i + 1}</span><h3 class="m-0 font-display text-[22px] text-[${NAVY}]">${esc(L(s.title))}</h3><p class="m-0 text-[#4B5563] leading-relaxed">${esc(L(s.text))}</p></div>`).join('')}</div>
    <div class="text-center mt-10"><a href="${LINKS.booking}" class="${btnGold}">${esc(t.planVisit)}</a></div>`);
}

// A course card linked to a VPD Academy course (Edit website) opens that
// course in the app, after signing in (app.js / training.js); otherwise
// the general sign-up.
const courseLink = (id) => (/^[0-9a-f-]{36}$/i.test(id || '') ? `index.html?open=training&course=${id}` : LINKS.join);

function courses() {
  const t = tx();
  const c = C.courses;
  return navy('cours', `${head(t.memKicker, L(c.title), L(c.sub), true)}
    <p class="max-w-3xl mx-auto -mt-4 mb-8 text-center text-white/85 leading-relaxed">${esc(L(c.text))}</p>
    <div class="text-center mb-10"><a href="${LINKS.join}" class="${btnGold}">${esc(t.memBtn)}</a></div>
    <div class="grid md:grid-cols-3 gap-6">${list(c.items).map((k) => `<article class="rounded-3xl overflow-hidden bg-white/5 border border-white/10 flex flex-col">
      ${img(k.photo) ? `<img src="${img(k.photo)}" alt="${esc(L(k.name))}" loading="lazy" class="w-full aspect-[16/10] object-cover">` : ''}
      <div class="p-6 flex flex-col gap-2 flex-1"><h3 class="m-0 font-display text-[21px] text-white">${esc(L(k.name))}</h3><p class="m-0 text-sm text-[#E8CF7A]">${esc(L(k.by))}</p><p class="m-0 text-white/80 text-[15px] leading-relaxed flex-1">${esc(L(k.text))}</p>
      <a href="${courseLink(k.course)}" class="self-start mt-2 ${pill}">${esc(t.enroll)}</a></div>
    </article>`).join('')}</div>`);
}

function contact() {
  const t = tx();
  const c = C.contact;
  const tel = String(c.phone || '').replace(/[^\d+]/g, '');
  const maps = `https://maps.google.com/?q=${encodeURIComponent(c.address || '')}`;
  return cream('contact', `${head(t.contactKicker, L(c.title), '')}
    <div class="grid lg:grid-cols-2 gap-8">
      <div class="bg-white rounded-3xl p-7 shadow-sm flex flex-col gap-4">
        ${c.address ? `<a href="${maps}" ${ext} class="text-[${NAVY}] font-semibold hover:underline">📍 ${esc(c.address)}</a>` : ''}
        ${tel ? `<a href="tel:${esc(tel)}" class="text-[${NAVY}] font-semibold hover:underline">📞 ${esc(c.phone)}</a>` : ''}
        ${c.email ? `<a href="mailto:${esc(c.email)}" class="text-[${NAVY}] font-semibold hover:underline">✉️ ${esc(c.email)}</a>` : ''}
        <h3 class="m-0 mt-2 font-display text-[22px] text-[${NAVY}]">${esc(t.hoursTitle)}</h3>
        <dl class="m-0 grid grid-cols-2 gap-y-2">${list(c.hours).map((h) => `<dt class="text-[#4B5563]">${esc(L(h.day))}</dt><dd class="m-0 font-semibold text-[${NAVY}] text-right">${esc(L(h.time))}</dd>`).join('')}</dl>
        ${c.address ? `<iframe title="Carte / Map" src="https://maps.google.com/maps?q=${encodeURIComponent(c.address)}&amp;output=embed" class="w-full h-64 rounded-2xl border-0 mt-2" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>` : ''}
      </div>
      <div class="rounded-3xl p-7 text-white flex flex-col gap-4 justify-center" style="background:linear-gradient(135deg,#13294B 0%,${NAVY} 100%)">
        <h3 class="m-0 font-display text-[28px]">${esc(t.reqTitle)}</h3><p class="m-0 text-white/80">${esc(t.reqText)}</p>
        <div class="flex flex-wrap gap-3"><a href="${LINKS.prayer}" class="${btnGold}">${esc(t.reqPrayer)}</a><a href="${LINKS.booking}" class="${btnLine} text-white">${esc(t.reqBook)}</a></div>
      </div>
    </div>`);
}

function footer() {
  const t = tx();
  const F = C.footer;
  const c = C.contact;
  const social = [['Facebook', F.facebook], ['YouTube', F.youtube], ['Instagram', F.instagram], ['TikTok', F.tiktok]].filter(([, u]) => isHttps(u));
  return `<footer class="bg-[#071428] text-white/80 px-5 pt-14 pb-8">
    <div class="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
      <div class="flex flex-col gap-4">${img(C.hero.logo) ? `<img src="${img(C.hero.logo)}" alt="Communauté La Voix de la Puissance Divine Ottawa" class="w-48 h-auto">` : ''}<p class="m-0 text-sm leading-relaxed">${esc(L(F.text))}</p>
        <div class="flex flex-wrap gap-2">${social.map(([n, u]) => `<a href="${esc(u)}" ${ext} class="h-9 px-3 rounded-full border border-white/20 inline-flex items-center text-xs font-semibold hover:text-[${GOLD}]">${n}</a>`).join('')}</div></div>
      <div><h4 class="m-0 mb-3 text-white font-semibold">${esc(t.footNav)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm">${t.nav.map(([id, l]) => `<li><a href="#${id}" class="hover:text-[${GOLD}]">${esc(l)}</a></li>`).join('')}</ul></div>
      <div><h4 class="m-0 mb-3 text-white font-semibold">${esc(t.footContact)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm">${c.address ? `<li>${esc(c.address)}</li>` : ''}${c.phone ? `<li>${esc(c.phone)}</li>` : ''}${c.email ? `<li>${esc(c.email)}</li>` : ''}</ul>
        <h4 class="m-0 mt-5 mb-3 text-white font-semibold">${esc(t.footHours)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm">${list(c.hours).map((h) => `<li>${esc(L(h.day))} · ${esc(L(h.time))}</li>`).join('')}</ul></div>
      <div class="flex flex-col items-start gap-2">${img(F.qr) ? `<img src="${img(F.qr)}" alt="QR code" class="w-28 h-28 bg-white p-2 rounded-xl"><p class="m-0 text-xs">${esc(t.scan)}</p>` : ''}</div>
    </div>
    <p class="max-w-6xl mx-auto mt-10 pt-6 border-t border-white/10 text-xs text-white/50 flex flex-wrap justify-between gap-2"><span>${esc(t.rights.replace('{year}', String(new Date().getFullYear())))}</span><span>Ottawa, Canada</span></p>
  </footer>`;
}

// The old site greeted first-time visitors with a "Become a member" box.
function welcomePopup() {
  const t = tx();
  if (PREVIEW || C.popup.show === 'no') return '';
  let seen = false;
  try { seen = sessionStorage.getItem('vpd-site-welcome') === '1'; } catch { /* storage blocked */ }
  if (seen) return '';
  return `<div data-el="popup" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pop-title">
    <div class="relative max-w-lg w-full bg-[${CREAM}] rounded-3xl p-7 sm:p-9 text-center flex flex-col gap-4 shadow-2xl">
      <button type="button" data-action="close-popup" aria-label="${esc(t.close)}" class="absolute top-3 right-3 w-11 h-11 rounded-full bg-[${NAVY}] text-white text-xl">×</button>
      ${kicker(t.popKicker)}<h2 id="pop-title" class="m-0 font-display text-[32px] text-[${NAVY}]">${esc(L(C.popup.title))}</h2><p class="m-0 text-[#374151]">${esc(L(C.popup.text))}</p>
      ${memberCard()}
    </div>
  </div>`;
}

function previewNotice() {
  if (!PREVIEW || siteLive === null) return '';
  return `<div class="fixed bottom-0 inset-x-0 z-40 px-4 py-2.5 text-center text-sm font-semibold ${siteLive ? 'bg-emerald-600' : 'bg-amber-500'} text-white">${esc(siteLive ? tx().previewOn : tx().previewOff)}</div>`;
}

function render() {
  document.documentElement.lang = lang;
  document.title = lang === 'fr' ? 'VPD Ottawa — La Voix de la Puissance Divine' : 'VPD Ottawa — The Voice of Divine Power';
  const root = document.getElementById('site-root');
  const y = window.scrollY;
  root.innerHTML = `<div data-slot="header">${header()}</div><main>${hero()}${about()}${vision()}${programmes()}<div data-slot="upcoming">${upcoming()}</div><div data-slot="messages">${messages()}</div>${live()}${gallery()}${community()}${leaders()}${team()}${books()}${donate()}${visit()}${courses()}${contact()}</main>${footer()}${welcomePopup()}${previewNotice()}`;
  if (y) window.scrollTo(0, y);
  bindHeader();
  root.querySelector('[data-action="close-popup"]')?.addEventListener('click', closePopup);
  root.querySelector('[data-el="popup"]')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePopup(); });
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = tx().copied; } catch { /* clipboard blocked */ }
  }));
}

// Redraw one part only (the rest of the page, and a playing video, stay).
function redraw(slot) {
  const el = document.querySelector(`[data-slot="${slot}"]`);
  if (!el) return;
  el.innerHTML = slot === 'header' ? header() : slot === 'upcoming' ? upcoming() : slot === 'messages' ? messages() : liveBody();
  if (slot === 'header') bindHeader();
}

function bindHeader() {
  const el = document.querySelector('[data-slot="header"]');
  el.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* storage blocked */ }
    render();
  }));
  el.querySelector('[data-action="menu"]')?.addEventListener('click', () => { menuOpen = !menuOpen; redraw('header'); });
  el.querySelectorAll('[data-close-menu]').forEach((a) => a.addEventListener('click', () => { if (menuOpen) { menuOpen = false; setTimeout(() => redraw('header'), 0); } }));
}

// Live status: redraw the live section and header only when the state
// changes (live / not live / another video / the next service).
let liveKey = '';
function liveStateKey() {
  if (!liveStatus?.configured) return 'none';
  if (isLive()) return `live:${liveStatus.video_id}`;
  const st = serviceState(liveStatus.schedule, liveTz());
  return `${st.state}:${st.next ? st.next.getTime() : ''}`;
}
function applyLive() {
  const key = liveStateKey();
  if (key === liveKey) return;
  const wasLive = liveKey.startsWith('live:');
  liveKey = key;
  redraw('live');
  if (wasLive !== isLive()) redraw('header');
}
async function refreshLive() {
  const next = await fetchLiveStatus();
  if (!next) return;
  liveStatus = next;
  applyLive();
}
function startLive() {
  refreshLive();
  setInterval(() => { if (document.visibilityState === 'visible') refreshLive(); }, 60000);
  setInterval(() => {
    if (document.visibilityState !== 'visible' || !liveStatus?.configured || isLive()) return;
    if (serviceState(liveStatus.schedule, liveTz()).state === 'starting') refreshLive();
  }, 20000);
  setInterval(() => {
    if (!liveStatus?.configured || isLive()) return;
    const before = liveKey;
    applyLive();
    if (before !== liveKey && liveKey.startsWith('starting')) refreshLive();
    const st = serviceState(liveStatus.schedule, liveTz());
    const el = document.querySelector('[data-el="live-countdown"]');
    if (el && st.next) el.textContent = formatCountdown(st.next - Date.now(), lang);
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshLive(); });
}

function closePopup() {
  try { sessionStorage.setItem('vpd-site-welcome', '1'); } catch { /* storage blocked */ }
  document.querySelector('[data-el="popup"]')?.remove();
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopup(); });

// Show the site once its content and the on/off switch are known (a
// visitor is sent to the guest page when it is off).
async function main() {
  const safe = (q) => q.then((r) => r, () => ({ error: true }));
  const [branding, content] = await Promise.all([
    safe(supabase.from('church_branding').select('site_live').eq('id', true).maybeSingle()),
    safe(supabase.from('site_content').select('content').eq('id', true).maybeSingle()),
  ]);
  if (!branding.error) {
    siteLive = Boolean(branding.data?.site_live);
    try { localStorage.setItem('vpd-site-live', siteLive ? '1' : '0'); } catch { /* storage blocked */ }
    if (!siteLive && !PREVIEW) { location.replace('welcome.html'); return; }
  }
  if (!content.error) C = mergeContent(content.data?.content);
  render();
  startLive();
  supabase.functions.invoke('public-portal', { body: {} })
    .then(({ data }) => { if (data) { portal = data; redraw('upcoming'); redraw('messages'); } })
    .catch(() => { /* everything that doesn't come from the app still shows */ });
}
main();
