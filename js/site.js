// The church's public website (site.html): a faithful copy of the former
// Base44 site www.vpdottawa.com (same markup, Tailwind classes, colours,
// fonts, slideshows, animations, pop-up, FAQ assistant and back-to-top
// button), so the paid website builder is no longer needed.
//
// Content: every text, photo and list comes from site_content (sql/192,
// edited by the super admin in Church logo & info -> Edit website) laid
// over the starting content in js/siteContent.js (the old site's content).
// Only the fixed labels (section kickers, button names) live here.
// From the app:
// - "Programmes à venir": the church calendar's program dates (with their
//   flyers) and public events (public-portal) in the original carousel.
// - "Nos Messages": the latest sermons (the old site's four videos while
//   there are none).
// - Live (live-status, same check as live.html): while the church is live
//   the YouTube button in the header turns red and pulses, and the stream
//   plays in the "En direct" section, as on the old site.
// - Courses: a course card linked to a VPD Academy course opens it in the
//   app (index.html?open=training&course=<id>).
// - Sign-in: "Connexion" opens the app's sign-in; once signed in it reads
//   "Mon espace" and goes straight into the app.
// On/off (church_branding.site_live, sql/191): while off, visitors are sent
// to the guest page (welcome.html); site.html?preview=1 ("View website")
// always shows the site, with a notice saying whether it is online.
// Only the parts that change are redrawn, so a playing video never restarts.
// Super admin: when signed in, a pencil on each section opens the website
// editor (components/siteEditorModal.js) at that section; saving updates
// the page at once.
import { supabase } from './supabaseClient.js';
import { mergeContent, pick, isHttps } from './siteContent.js';
import { fetchLiveStatus, youtubeEmbedUrl } from './liveStatus.js';
import { slotForWeekday } from './liveSchedule.js';

const LANG_KEY = 'choir-hub-lang';
const NAVY = '#0B1F3A';
const GOLD = '#D4AF37';
const CREAM = '#F4E9D8';
// Dark look (as in the church's reference screenshots): the cream sections
// turn dark brown, white cards near-black, navy text near-white.
const DARK_BG = '#30291D';
const CARD = '#121212';
const INK = '#ECFCFF';
const BODY_TXT = '#C4D0E2';
const MUTED = '#8F97A5';
const A = 'https://ezrwmplohjvttwosqvrn.supabase.co/storage/v1/object/public/site-assets/vpd/';
const CROSS = (w, rects) => `url("data:image/svg+xml,%3Csvg width='${w}' height='${w}' viewBox='0 0 ${w} ${w}' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23D4AF37'%3E${rects}%3C/g%3E%3C/svg%3E")`;
const CROSS_BIG = CROSS(120, "%3Crect x='57' y='20' width='6' height='80' rx='3'/%3E%3Crect x='20' y='57' width='80' height='6' rx='3'/%3E");
const CROSS_SMALL = CROSS(120, "%3Crect x='58' y='45' width='4' height='30' rx='2'/%3E%3Crect x='45' y='58' width='30' height='4' rx='2'/%3E");
const PLUS_PATTERN = `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23D4AF37'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6z'/%3E%3C/g%3E%3C/svg%3E")`;

// Lucide icons, as drawn on the old site.
const ICONS = {
  radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
  'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'heart-handshake': '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.82.82 2.13.85 3 .07l2.07-1.9a2.82 2.82 0 0 1 3.79 0l2.96 2.66"/><path d="m18 15-2-2"/><path d="m15 18-2-2"/>',
  'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'map-pin': '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  'image-off': '<line x1="2" x2="22" y1="2" y2="22"/><path d="M10.41 10.41a2 2 0 1 1-2.83-2.83"/><line x1="13.5" x2="6" y1="13.5" y2="21"/><line x1="18" x2="21" y1="12" y2="15"/><path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59"/><path d="M21 15V5a2 2 0 0 0-2-2H9"/>',
  'calendar-days': '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  'circle-play': '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
  youtube: '<path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
  instagram: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
};
const TIKTOK = '<path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.74a4.85 4.85 0 01-1.01-.05z"/>';
const icon = (name, cls, color) => (name === 'tiktok'
  ? `<svg viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"${color ? ` style="color:${color}"` : ''}>${TIKTOK}</svg>`
  : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true"${color ? ` style="color:${color}"` : ''}>${ICONS[name] || ''}</svg>`);
const PILLAR_ICONS = ['music', 'flame', 'book-open', 'users', 'heart'];

const T = {
  fr: {
    nav: [['about', 'Notre Église'], ['events', 'Programmes'], ['messages', 'Messages'], ['membership', 'Cours'], ['leaders', 'Leadership'], ['books', 'Livres'], ['donate', 'Dons'], ['testimonies', 'Témoignages'], ['contact', 'Contact']],
    footNav: [['about', 'Notre Église'], ['events', 'Programmes'], ['annonces', 'Annonces'], ['messages', 'Nos Messages'], ['live', 'Live YouTube'], ['oeuvres', 'Œuvres communautaires'], ['leaders', 'Leadership'], ['books', 'Livres'], ['donate', 'Dons'], ['testimonies', 'Mur des témoignages'], ['contact', 'Contact']],
    book: 'Prendre Rendez-vous', ytChannel: 'Chaîne YouTube', ytShort: 'YouTube', weLive: 'Nous sommes live', liveShort: 'Live', signin: 'Connexion', myApp: 'Mon espace', planVisit: 'Planifier ma Venue',
    heroKicker: 'Ottawa, Canada', heroBook: 'Prendre Rendez-Vous avec le Pasteur', heroPrayer: 'Demande de prière',
    aboutKicker: 'Bienvenue chez vous', memberTitle: 'Devenir membre de la VPD', memberText: 'Enregistrez-vous ici pour devenir membre de la VPD Ottawa.', memberBtn: 'Devenir membre',
    visionKicker: 'Notre Identité', progKicker: 'Rejoignez-nous', directions: "Obtenir l'itinéraire", contactUs: 'Nous contacter',
    upKicker: 'Annonces', upRegister: "S'enregistrer",
    msgKicker: 'Prédications', msgAll: 'Voir tous les messages',
    liveKicker: 'En direct', liveSubOn: 'Rejoignez notre culte en direct et vivez ce moment avec la famille VPD Ottawa.', liveBtn: 'Ouvrir la chaîne YouTube',
    galKicker: 'Galerie', galEmpty: 'Photos à venir bientôt.', comKicker: 'Communauté', leadKicker: 'Nos pasteurs', teamKicker: 'Équipe',
    booksKicker: 'Publications', onAmazon: 'Sur Amazon',
    giveKicker: 'Offrandes et libéralités',
    interac: ['Virement Interac', "Envoyez votre don directement par virement Interac à l'adresse suivante.", "Copier l'email"],
    paypal: ['PayPal', "Donnez en toute sécurité via PayPal. Copiez l'email ou ouvrez votre application PayPal.", "Copier l'email PayPal"],
    tithely: ['Tithe.ly', 'Donnez facilement et en toute sécurité via Tithe.ly, une plateforme de don certifiée.', 'Donner via Tithe.ly'],
    cashapp: ['CashApp', 'Vous pouvez aussi soutenir la VPD Ottawa avec CashApp en utilisant le lien sécurisé ci-dessous.', 'Payer avec CashApp'],
    tax: ["Demande de formulaire d'impôts", "Vous avez besoin d'un formulaire d'impôts lié à vos dons ? Remplissez le formulaire de demande ici.", 'Demander mon formulaire'],
    taxForm: {
      title: "Demande de reçu fiscal", member: 'Vous êtes membre ?', memberText: "Connectez-vous à l'application : vos dons et vos reçus fiscaux sont dans l'onglet Impôts, prêts à télécharger.", signIn: 'Se connecter', openTax: 'Ouvrir Impôts',
      or: 'Ou faites votre demande ici', name: 'Nom complet (tel qu’il doit paraître sur le reçu)', email: 'Courriel', phone: 'Téléphone (facultatif)', address: 'Adresse postale (facultatif)', year: 'Année des dons', message: 'Message (facultatif)',
      send: 'Envoyer la demande', sending: 'Envoi…', close: 'Fermer',
      done: "Merci ! Si votre reçu est déjà prêt, il vient d'être envoyé à votre courriel. Sinon, l'équipe des finances a reçu votre demande et vous l'enverra. Vous recevrez un courriel de confirmation.",
      invalid: 'Vérifiez votre nom et votre courriel.', tooMany: 'Trop de demandes pour aujourd’hui. Réessayez demain ou écrivez-nous.', failed: "La demande n'a pas pu être envoyée. Réessayez ou écrivez à vpdottawa@gmail.com.",
    },
    copied: 'Copié !',
    visitKicker: 'Première visit', memKicker: 'votre Parcours', memBtn: 'Inscrivez-vous à nos cours', taughtBy: 'Dispensé par', enroll: 'Inscrivez-vous maintenant',
    tmKicker: 'Ce que Dieu a fait', tmTitle: 'Mur des témoignages', tmSub: 'Partagez ce que Dieu a fait dans votre vie, avec votre nom ou de façon anonyme. Votre témoignage peut fortifier la foi de quelqu’un.',
    tmShare: 'Partager mon témoignage', tmBody: 'Votre témoignage', tmBodyPh: 'Racontez ce que Dieu a fait…', tmName: 'Votre nom', tmNamePh: 'Prénom ou nom (facultatif)', tmAnon: 'Rester anonyme', tmSend: 'Publier mon témoignage', tmSending: 'Envoi…',
    tmThanks: 'Merci ! Votre témoignage est publié sur le mur.', tmNone: 'Soyez le premier à partager un témoignage.', tmAnonymous: 'Anonyme', tmMore: 'Voir plus de témoignages', tmLess: 'Voir moins', tmCancel: 'Annuler',
    tmHide: 'Masquer', tmShow: 'Afficher', tmHidden: 'Masqué (visible seulement par les responsables)', tmMonth: 'Reçus par mois', tmTooShort: 'Écrivez quelques mots de plus.',
    contactKicker: 'Nous Rejoindre', hoursTitle: 'Horaires de Culte',
    reqTitle: 'Contact et requêtes', reqText: 'Partagez votre demande avec nous. Nous prierons avec vous.', reqPrayer: 'Faire une demande de prière', reqBook: 'Prendre rendez-vous avec le pasteur',
    fNav: 'Navigation', fContact: 'Contact', fHours: 'Horaires', scan: 'Scannez pour visiter le site', qrAlt: 'QR code du site VPD Ottawa',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. Tous droits réservés.',
    popKicker: 'Bienvenue',
    chatTitle: 'Assistant VPD', chatPlaceholder: 'Posez votre question...', chatGreeting: "Bonjour ! Je suis l'assistant virtuel de l'Église VPD. Comment puis-je vous aider ?",
    previewOn: 'Aperçu : ce site est en ligne. Les visiteurs le voient.', previewOff: "Aperçu : ce site est hors ligne. Les visiteurs voient encore la page d'accueil invité. Mettez-le en ligne dans Logo et infos de l'église.",
  },
  en: {
    nav: [['about', 'Our Church'], ['events', 'Programs'], ['messages', 'Messages'], ['membership', 'Courses'], ['leaders', 'Leadership'], ['books', 'Books'], ['donate', 'Give'], ['testimonies', 'Testimonies'], ['contact', 'Contact']],
    footNav: [['about', 'Our Church'], ['events', 'Programs'], ['annonces', 'Announcements'], ['messages', 'Our Messages'], ['live', 'YouTube Live'], ['oeuvres', 'Community Outreach'], ['leaders', 'Leadership'], ['books', 'Books'], ['donate', 'Give'], ['testimonies', 'Testimonies wall'], ['contact', 'Contact']],
    book: 'Book Appointment', ytChannel: 'YouTube Channel', ytShort: 'YouTube', weLive: 'We are live', liveShort: 'Live', signin: 'Sign in', myApp: 'My app', planVisit: 'Plan My Visit',
    heroKicker: 'Ottawa, Canada', heroBook: 'Book an Appointment with the Pastor', heroPrayer: 'Prayer Request',
    aboutKicker: 'Welcome home', memberTitle: 'Become a VPD member', memberText: 'Register here to become a member of VPD Ottawa.', memberBtn: 'Become a member',
    visionKicker: 'Our Identity', progKicker: 'Join us', directions: 'Get directions', contactUs: 'Contact us',
    upKicker: 'Announcements', upRegister: 'Register',
    msgKicker: 'Preaching', msgAll: 'See all messages',
    liveKicker: 'Live', liveSubOn: 'Join our live service and share this moment with the VPD Ottawa family.', liveBtn: 'Open YouTube channel',
    galKicker: 'Gallery', galEmpty: 'Photos coming soon.', comKicker: 'Community', leadKicker: 'Our pastors', teamKicker: 'Team',
    booksKicker: 'Publications', onAmazon: 'On Amazon',
    giveKicker: 'Offerings and giving',
    interac: ['Interac e-Transfer', 'Send your gift directly by Interac e-Transfer to the following address.', 'Copy email'],
    paypal: ['PayPal', 'Give securely through PayPal. Copy the email or open your PayPal app.', 'Copy PayPal email'],
    tithely: ['Tithe.ly', 'Give easily and securely through Tithe.ly, a certified giving platform.', 'Give with Tithe.ly'],
    cashapp: ['CashApp', 'You can also support VPD Ottawa with CashApp using the secure link below.', 'Pay with CashApp'],
    tax: ['Tax receipt request', 'Need a tax receipt for your donations? Fill in the request form here.', 'Request my receipt'],
    taxForm: {
      title: 'Tax receipt request', member: 'Are you a member?', memberText: 'Sign in to the app: your giving and your tax receipts are in the Tax tab, ready to download.', signIn: 'Sign in', openTax: 'Open Tax',
      or: 'Or send your request here', name: 'Full name (as it should appear on the receipt)', email: 'Email', phone: 'Phone (optional)', address: 'Mailing address (optional)', year: 'Year of the donations', message: 'Message (optional)',
      send: 'Send request', sending: 'Sending…', close: 'Close',
      done: 'Thank you! If your receipt is already ready, it has just been sent to your email. Otherwise the finance team has your request and will send it to you. You will receive a confirmation email.',
      invalid: 'Please check your name and email.', tooMany: 'Too many requests today. Try again tomorrow or write to us.', failed: 'The request could not be sent. Try again or write to vpdottawa@gmail.com.',
    },
    copied: 'Copied!',
    visitKicker: 'First visit', memKicker: 'Your Journey', memBtn: 'Sign up for our courses', taughtBy: 'Taught by', enroll: 'Sign up now',
    tmKicker: 'What God has done', tmTitle: 'Testimonies wall', tmSub: 'Share what God has done in your life, with your name or anonymously. Your testimony can strengthen someone’s faith.',
    tmShare: 'Share my testimony', tmBody: 'Your testimony', tmBodyPh: 'Tell what God has done…', tmName: 'Your name', tmNamePh: 'First name or name (optional)', tmAnon: 'Stay anonymous', tmSend: 'Post my testimony', tmSending: 'Sending…',
    tmThanks: 'Thank you! Your testimony is now on the wall.', tmNone: 'Be the first to share a testimony.', tmAnonymous: 'Anonymous', tmMore: 'See more testimonies', tmLess: 'See less', tmCancel: 'Cancel',
    tmHide: 'Hide', tmShow: 'Show', tmHidden: 'Hidden (only leaders see it)', tmMonth: 'Received per month', tmTooShort: 'Please write a few more words.',
    contactKicker: 'Join Us', hoursTitle: 'Service Times',
    reqTitle: 'Contact and requests', reqText: 'Share your request with us. We will pray with you.', reqPrayer: 'Send a prayer request', reqBook: 'Book an appointment with the pastor',
    fNav: 'Navigation', fContact: 'Contact', fHours: 'Hours', scan: 'Scan to visit the site', qrAlt: 'VPD Ottawa website QR code',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. All rights reserved.',
    popKicker: 'Welcome',
    chatTitle: 'VPD Assistant', chatPlaceholder: 'Ask your question...', chatGreeting: "Hello! I'm the virtual assistant of Église VPD. How can I help you?",
    previewOn: 'Preview: this website is online. Visitors see it.', previewOff: 'Preview: this website is offline. Visitors still see the guest page. Turn it on in Church logo & info.',
  },
};

const LINKS = { booking: 'booking.html', prayer: 'prayer.html', register: 'register.html', join: 'index.html?join=1', signin: 'index.html?signin=1', app: 'index.html', live: 'live.html' };
// The old site's messages, shown while the app has no sermons.
const FALLBACK_MESSAGES = [
  ['4D-a8Pz6gL8', 'PR. FRANCIS NGAWALA - LE VOLEUR & LE BERGER'],
  ['OraxMCOeFV4', 'PR. FRANCIS NGAWALA - INTRODUCTION TO THE CONCEPT OF SATANIC COURTS'],
  ['C0x6XLb2_ik', 'PR. FRANCIS NGAWALA - LA PUISSANCE DU JEUNE ET LA FORCE SPIRITUELLE'],
  ['AuA630vT_kM', 'PR. FRANCIS NGAWALA - LA PUISSANCE DU JEUNE ET LA FORCE SPIRITUELLE'],
].map(([id, title]) => ({ title, preacher: 'Prophete Francis Ngawala', video_url: `https://www.youtube.com/watch?v=${id}` }));
const MAP_CENTER = [45.3985, -75.6205];

let lang = (() => {
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'en' || v === 'fr') return v; } catch { /* storage blocked */ }
  return 'fr';
})();
let C = mergeContent(null);
let portal = null;
let liveStatus = null;
let menuOpen = false;
let popupOpen = false;
let chatOpen = false;
let chat = [];
let admin = null; // { id } when the super admin is signed in: pencils on each section
let editor = null;
const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
let siteLive = null; // church_branding.site_live
const signedIn = (() => {
  try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; }
})();

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const L = (v) => pick(v, lang);
const img = (u) => (isHttps(u) ? esc(u) : '');
const ytId = (url) => (String(url || '').match(/(?:youtu\.be\/|v=|embed\/|live\/|shorts\/)([\w-]{11})/) || [])[1] || null;
const tx = () => T[lang];
const ext = 'target="_blank" rel="noopener noreferrer"';
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const photos = (v) => (Array.isArray(v) ? v.filter(isHttps) : []);
const isLive = () => Boolean(liveStatus?.configured && liveStatus.live && liveStatus.video_id);
const courseLink = (id) => (/^[0-9a-f-]{36}$/i.test(id || '') ? `index.html?open=training&course=${id}` : LINKS.join);
const telHref = (p) => `tel:${String(p || '').replace(/[^\d+]/g, '')}`;
const mapsHref = () => `https://maps.google.com/?q=${encodeURIComponent(C.contact.address || '')}`;
const goldBtn = `background: ${GOLD}; color: ${INK};`;
// **word** -> bold gold, as on the old membership text.
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold text-[hsl(var(--secondary))]">$1</strong>');

// Section building blocks of the old site.
const kicker = (text) => `<span class="text-xs sm:text-sm tracking-[0.35em] uppercase font-semibold mb-4 block" style="color: ${GOLD};">${esc(text)}</span>`;
const bar = (cls = 'w-14 h-0.5 mx-auto mb-6') => `<div class="${cls}" style="background: ${GOLD};"></div>`;
const glows = `<div class="absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl pointer-events-none" style="background: ${GOLD}; opacity: 0.05;"></div><div class="absolute bottom-0 left-0 w-56 h-56 rounded-full blur-3xl pointer-events-none" style="background: ${GOLD}; opacity: 0.04;"></div>`;
const bgPhoto = (file, opacity, blend) => `<div class="absolute inset-0" style="background-image: url(&quot;${A}${file}&quot;); background-size: cover; background-position: center center; opacity: ${opacity}; mix-blend-mode: ${blend};"></div>`;
const DARK = 'linear-gradient(135deg, rgb(11, 31, 58) 0%, rgb(19, 41, 75) 100%)';
const DARK_REV = 'linear-gradient(135deg, rgb(19, 41, 75) 0%, rgb(11, 31, 58) 100%)';
const head = ({ k, title, sub, light, mb = 'mb-14', subCls }) => `<div class="text-center ${mb}" data-reveal="translateY(20px)">${kicker(k)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold ${light ? 'text-white ' : ''}mb-5 leading-tight"${light ? '' : ` style="color: ${INK};"`}>${esc(title)}</h2>${bar(sub ? 'w-14 h-0.5 mx-auto mb-6' : 'w-14 h-0.5 mx-auto')}${sub ? `<p class="${subCls || 'text-sm sm:text-base max-w-xl mx-auto'}"${subCls ? '' : ' style="color: ${MUTED};"'}>${esc(sub)}</p>` : ''}</div>`;
const arrowBtn = (dir, size, name) => `<button type="button" data-slide="${name}" data-dir="${dir}" aria-label="${dir < 0 ? 'Précédent' : 'Suivant'}" class="absolute ${dir < 0 ? 'left-3' : 'right-3'} top-1/2 -translate-y-1/2 ${size === 9 ? 'w-9 h-9' : size === 11 ? 'w-11 h-11' : 'w-10 h-10'} rounded-full flex items-center justify-center transition-all hover:scale-110" style="background: rgba(0, 0, 0, 0.45);">${icon(dir < 0 ? 'chevron-left' : 'chevron-right', `${size === 9 ? 'w-4 h-4' : 'w-5 h-5'} text-white`)}</button>`;

// ---- Slideshows (about, gallery, community, upcoming, live photos) ----
const slides = {}; // name -> { i }
function slider(name, n) {
  const s = slides[name] || (slides[name] = { i: 0 });
  if (s.i >= n) s.i = 0;
  return s.i;
}
const dots = (name, n, cur, { h, wOn, wOff, on, off, wrap }) => `<div class="${wrap}">${Array.from({ length: n }, (_, k) => `<button type="button" data-dot="${name}" data-i="${k}" aria-label="Slide ${k + 1}" class="rounded-full transition-all duration-300 flex-shrink-0" style="height: ${h}px; width: ${k === cur ? wOn : wOff}px; background: ${k === cur ? on : off};"></button>`).join('')}</div>`;

function navTo(id) {
  if (menuOpen) { menuOpen = false; redraw('header'); }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

function header() {
  const t = tx();
  const live = isLive();
  const account = signedIn ? [LINKS.app, t.myApp] : [LINKS.signin, t.signin];
  const langPill = (big) => `<button type="button" data-action="lang" aria-label="Langue / Language" class="flex items-center rounded-full overflow-hidden ${big ? 'text-sm' : 'text-xs'} font-bold transition-all duration-300 flex-shrink-0" style="border: 1px solid rgba(212, 175, 55, 0.5);">${['en', 'fr'].map((l) => `<span class="${big ? 'px-5 py-2' : 'px-2.5 py-1'} transition-all duration-200" style="${l === lang ? 'background: rgb(212, 175, 55); color: rgb(11, 31, 58);' : 'background: transparent; color: rgba(255, 255, 255, 0.6);'}">${l.toUpperCase()}</span>`).join('')}</button>`;
  const ytHref = live ? '#live' : esc(C.footer.youtube);
  const ytAttrs = live ? 'data-nav-link="live"' : ext;
  const ytStyle = live ? 'background: #B91C1C; border-color: rgba(239, 68, 68, 0.65); color: white;' : 'background: rgba(255, 255, 255, 0.08); border-color: rgba(212, 175, 55, 0.28); color: white;';
  return `<nav data-el="nav" class="fixed top-0 left-0 right-0 z-50 transition-all duration-500 text-[#061633]" style="background: linear-gradient(to bottom, rgba(11,31,58,0.7), transparent); backdrop-filter: none;">
    <div class="w-full px-5 sm:px-8 lg:px-8 xl:px-10 2xl:px-14"><div class="flex items-center justify-between gap-4 xl:gap-6 h-[52px] sm:h-[60px] lg:h-[72px]">
      <button type="button" data-nav="top" aria-label="VPD Ottawa" class="flex items-start flex-shrink-0 pt-1"><img src="${img(C.hero.logo)}" alt="Communauté La Voix de la Puissance Divine Ottawa" class="h-[36px] sm:h-[44px] lg:h-[54px] xl:h-[58px] w-auto object-contain"></button>
      <div data-el="nav-links" class="hidden xl:flex flex-1 items-center justify-center gap-1 xl:gap-2 min-w-0">${t.nav.map(([id, label]) => `<button type="button" data-nav="${id}" class="text-white/75 hover:text-white transition-colors px-2.5 xl:px-3 py-2 text-sm xl:text-[15px] font-medium rounded-lg hover:bg-white/8 whitespace-nowrap">${esc(label)}</button>`).join('')}</div>
      <div class="flex items-center gap-2 sm:gap-3 xl:gap-4 flex-shrink-0">
        ${langPill(false)}
        <a href="${LINKS.booking}" class="hidden sm:block flex-shrink-0"><span class="inline-flex items-center justify-center px-4 sm:px-5 xl:px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all duration-300 hover:brightness-110 hover:shadow-[0_0_16px_rgba(212,175,55,0.4)] whitespace-nowrap min-w-[170px]" style="${goldBtn}">${esc(t.book)}</span></a>
        <a href="${ytHref}" ${ytAttrs} class="hidden md:block flex-shrink-0"><span class="inline-flex items-center justify-center gap-2 px-3.5 xl:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold border transition-all duration-300 hover:brightness-110 whitespace-nowrap min-w-[132px] xl:min-w-[158px] ${live ? 'vpd-live-slow-pulse' : ''}" style="${ytStyle}">${icon('radio', 'w-4 h-4', live ? 'white' : GOLD)}<span class="hidden xl:inline">${esc(live ? t.weLive : t.ytChannel)}</span><span class="xl:hidden">${esc(live ? t.liveShort : t.ytShort)}</span></span></a>
        <a href="${account[0]}" data-el="account" class="hidden sm:flex items-center justify-center gap-2 px-4 xl:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold border transition-all duration-300 hover:bg-white/10 whitespace-nowrap min-w-[128px]" style="border-color: rgba(212, 175, 55, 0.45); color: white;">${icon('log-in', 'w-4 h-4', GOLD)}${esc(account[1])}</a>
        <button type="button" data-action="menu" aria-label="Menu" aria-expanded="${menuOpen}" class="xl:hidden text-white p-1.5">${icon(menuOpen ? 'x' : 'menu', 'w-5 h-5')}</button>
      </div>
    </div></div>
    <div data-el="mobile-menu" class="xl:hidden transition-all duration-300 overflow-hidden ${menuOpen ? 'max-h-[760px] opacity-100' : 'max-h-0 opacity-0'}">
      <div class="border-t px-5 py-6 space-y-1" style="background: rgba(11, 31, 58, 0.99); border-color: rgba(212, 175, 55, 0.15);">
        ${t.nav.map(([id, label]) => `<button type="button" data-nav="${id}" class="block w-full text-left text-white/70 hover:text-[#D4AF37] transition-colors px-4 py-3 rounded-xl hover:bg-white/5 text-sm font-medium">${esc(label)}</button>`).join('')}
        <a href="${ytHref}" ${ytAttrs} class="block"><span class="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold border transition-all ${live ? 'vpd-live-slow-pulse' : ''}" style="${live ? ytStyle : 'background: rgba(255, 255, 255, 0.06); border-color: rgba(212, 175, 55, 0.18); color: white;'}">${icon('radio', 'w-4 h-4', live ? 'white' : GOLD)}${esc(live ? t.weLive : t.ytChannel)}</span></a>
        <a href="${account[0]}" class="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold border transition-all" style="background: rgba(255, 255, 255, 0.06); border-color: rgba(212, 175, 55, 0.18); color: white;">${icon('log-in', 'w-4 h-4', GOLD)}${esc(account[1])}</a>
        <div class="pt-3 mt-3 border-t space-y-3" style="border-color: rgba(212, 175, 55, 0.15);">
          <div class="flex justify-center">${langPill(true)}</div>
          <a href="${LINKS.booking}" class="block"><span class="block text-center w-full py-3 rounded-full text-sm font-semibold transition-all" style="${goldBtn}">${esc(t.planVisit)}</span></a>
        </div>
      </div>
    </div>
  </nav>`;
}

function hero() {
  const t = tx();
  const h = C.hero;
  return `<section id="top" class="relative w-full min-h-screen flex flex-col items-center justify-center overflow-hidden">
    <div class="absolute inset-0" style="background: linear-gradient(135deg, rgb(11, 31, 58) 0%, rgb(19, 41, 75) 50%, rgb(11, 31, 58) 100%);"></div>
    ${img(h.photo) ? `<div class="absolute inset-0" style="background-image: url(&quot;${img(h.photo)}&quot;); background-size: cover; background-position: center center; opacity: 0.13; mix-blend-mode: luminosity;"></div>` : ''}
    <div class="absolute inset-0 opacity-30" style="background-image: radial-gradient(at 20% 40%, rgba(212, 175, 55, 0.25) 0%, transparent 55%), radial-gradient(at 80% 60%, rgba(212, 175, 55, 0.12) 0%, transparent 45%);"></div>
    <div class="absolute inset-0 opacity-[0.015]" style="background-image: ${CROSS_BIG};"></div>
    <div class="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-[#30291D]/30 to-transparent"></div>
    <div class="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-8 text-center flex flex-col items-center pt-24 pb-16">
      <div class="flex items-center gap-3 mb-6" data-reveal="translateY(20px)"><div class="h-px w-8 bg-[#D4AF37]"></div><span class="text-[#D4AF37] text-xs sm:text-sm tracking-[0.35em] uppercase font-semibold">${esc(t.heroKicker)}</span><div class="h-px w-8 bg-[#D4AF37]"></div></div>
      ${img(h.logo) ? `<div class="mb-8 flex items-center justify-center" data-reveal="scale(0.95)"><img src="${img(h.logo)}" alt="Communauté La Voix de la Puissance Divine Ottawa" class="w-[min(84vw,520px)] h-auto object-contain"></div>` : ''}
      <p class="text-white/70 text-sm sm:text-lg md:text-xl max-w-2xl leading-relaxed mb-4 font-light" data-reveal="translateY(20px)">${esc(L(h.text))}</p>
      <p class="text-[#D4AF37]/80 text-xs sm:text-sm italic mb-10 font-medium" data-reveal="">${esc(L(h.script))}</p>
      <div class="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 w-full sm:w-auto mb-14" data-reveal="translateY(20px)">
        <a href="${LINKS.booking}" class="w-full sm:w-auto"><span class="block w-full sm:w-auto px-8 py-4 rounded-full font-semibold text-sm sm:text-base transition-all duration-300 hover:brightness-110 hover:shadow-[0_0_20px_rgba(212,175,55,0.4)]" style="${goldBtn}">${esc(t.heroBook)}</span></a>
        <a href="${LINKS.prayer}" class="w-full sm:w-auto"><span class="block w-full sm:w-auto px-8 py-4 rounded-full font-semibold text-sm sm:text-base border-2 text-white hover:bg-white/10 transition-all duration-300" style="border-color: ${GOLD}; color: white;">${esc(t.heroPrayer)}</span></a>
      </div>
      <div class="flex flex-wrap justify-center gap-4 sm:gap-6" data-reveal="">${list(h.pillars).map((p, i) => `<div class="flex items-center gap-2 text-white/60">${icon(PILLAR_ICONS[i % PILLAR_ICONS.length], 'w-4 h-4', GOLD)}<span class="text-xs sm:text-sm font-medium">${esc(L(p.name))}</span></div>`).join('')}</div>
    </div>
    <div class="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 animate-bounce">${icon('chevron-down', 'w-6 h-6 text-white/30')}</div>
  </section>`;
}

function memberCard() {
  const t = tx();
  return `<article class="rounded-2xl p-5 sm:p-6" style="background: rgba(18, 18, 18, 0.74); border: 1px solid rgba(212, 175, 55, 0.25);"><div class="flex items-start gap-4">
    <div class="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0" style="background: ${NAVY};">${icon('heart-handshake', 'w-5 h-5', GOLD)}</div>
    <div><h3 class="font-heading text-lg sm:text-xl font-bold mb-1" style="color: ${INK};">${esc(t.memberTitle)}</h3><p class="text-sm leading-relaxed mb-4" style="color: #9DA8B8;">${esc(t.memberText)}</p>
    <a href="${LINKS.register}"><span class="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-bold transition-all hover:brightness-110" style="${goldBtn}">${esc(t.memberBtn)}${icon('external-link', 'w-3.5 h-3.5')}</span></a></div>
  </div></article>`;
}

function aboutSlides() {
  const ph = photos(C.about.photos);
  if (!ph.length) return '';
  const cur = slider('about', ph.length);
  return `<div class="relative rounded-2xl overflow-hidden shadow-xl" style="aspect-ratio: 4 / 3;">
    ${ph.map((u, k) => `<img src="${esc(u)}" alt="VPD Ottawa" ${k ? 'loading="lazy"' : ''} data-frame="about" data-i="${k}" class="absolute inset-0 w-full h-full fade-swap" style="object-fit: cover; object-position: center center; opacity: ${k === cur ? 1 : 0};">`).join('')}
    <div class="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent pointer-events-none"></div>
    ${ph.length > 1 ? `${arrowBtn(-1, 9, 'about')}${arrowBtn(1, 9, 'about')}${dots('about', ph.length, cur, { h: 4, wOn: 20, wOff: 5, on: GOLD, off: 'rgba(255, 255, 255, 0.4)', wrap: 'absolute bottom-3 right-4 flex gap-1 flex-wrap justify-end max-w-[120px]' })}` : ''}
  </div>`;
}

function about() {
  const a = C.about;
  return `<section id="about" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};"><div class="max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
    <div class="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
      <div data-reveal="translateX(-30px)">${kicker(tx().aboutKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold mb-6 leading-tight" style="color: ${INK};">${esc(L(a.title))}</h2>${bar('w-14 h-0.5 mb-8')}<p class="text-base sm:text-lg leading-relaxed" style="color: ${BODY_TXT}; line-height: 1.85;">${esc(L(a.text))}</p></div>
      <div data-reveal="translateX(30px)" data-slot="about-slides">${aboutSlides()}</div>
    </div>
    <div class="mt-10 sm:mt-12 max-w-5xl mx-auto" data-reveal="translateY(20px)"><div class="grid grid-cols-1 gap-4 sm:gap-5">${memberCard()}</div></div>
  </div></section>`;
}

function vision() {
  const v = C.vision;
  return `<section id="vision" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_REV};">
    ${bgPhoto('vpd-migrated/9d06f2f64_2.jpg', 0.12, 'luminosity')}${glows}
    <div class="absolute inset-0 opacity-[0.012]" style="background-image: ${CROSS_BIG};"></div>
    <div class="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-14" data-reveal="translateY(25px)">${kicker(tx().visionKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-6 leading-tight">${esc(L(v.title))}</h2>${bar('w-14 h-0.5 mx-auto mb-8')}
        <p class="text-white/70 text-base sm:text-xl max-w-3xl mx-auto leading-relaxed">${esc(L(v.text))}</p>
        ${L(v.verse) ? `<div class="mt-8 inline-block border rounded-full px-6 py-2" style="border-color: rgba(212, 175, 55, 0.4);"><p class="text-sm font-semibold" style="color: ${GOLD};">${esc(L(v.verse))}</p></div>` : ''}</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-6">${list(v.cards).map((c, i) => `<div class="group rounded-2xl p-7 sm:p-8 text-center hover:translate-y-[-4px] transition-all duration-300" data-reveal="translateY(30px)" data-delay="${i * 120}" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(212, 175, 55, 0.2); box-shadow: rgba(0, 0, 0, 0.15) 0px 4px 24px;"><h3 class="font-heading font-bold text-lg sm:text-xl mb-3 text-white">${esc(L(c.title))}</h3><div class="w-8 h-0.5 mx-auto mb-4" style="background: rgba(212, 175, 55, 0.4);"></div><p class="text-sm leading-relaxed" style="color: rgba(255, 255, 255, 0.6);">${esc(L(c.text))}</p></div>`).join('')}</div>
    </div></section>`;
}

function events() {
  const t = tx();
  const s = C.services;
  return `<section id="events" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};">
    ${bgPhoto('vpd-migrated/280cee2f2_5.jpg', 0.08, 'multiply')}
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-14" data-reveal="translateY(20px)">${kicker(t.progKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold mb-6 leading-tight" style="color: ${INK};">${esc(L(s.title))}</h2>${bar()}<p class="text-base text-[#ADB8C8] max-w-xl mx-auto">${esc(L(s.sub))}</p></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 sm:gap-6 mb-10">${list(s.items).map((p, i) => {
    const bg = /^#[0-9a-f]{3,8}$/i.test(p.bg || '') ? p.bg : '#FCF0D5';
    return `<div class="bg-[#121212] rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 group border border-transparent hover:border-[#D4AF37]/20" data-reveal="translateY(30px)" data-delay="${i * 100}">
      <div class="h-44 sm:h-48 xl:h-40 flex items-center justify-center overflow-hidden" style="background-color: ${bg};">${img(p.photo) ? `<img src="${img(p.photo)}" alt="${esc(L(p.name))}" class="w-full h-full object-contain" loading="lazy" style="background-color: ${bg};">` : ''}</div>
      <div class="p-6 sm:p-7"><div class="inline-block text-xs font-bold tracking-wider uppercase px-3 py-1 rounded-full mb-4" style="background: #111315; color: ${INK};">${esc(L(p.when))}</div>
      <h3 class="font-heading font-bold text-lg sm:text-xl mb-2" style="color: ${INK};">${esc(L(p.name))}</h3><p class="text-2xl font-heading font-bold mb-4" style="color: ${GOLD};">${esc(L(p.time))}</p><p class="text-sm leading-relaxed" style="color: ${MUTED};">${esc(L(p.text))}</p></div></div>`;
  }).join('')}</div>
      <div class="flex flex-col sm:flex-row gap-3 justify-center items-center" data-reveal="">
        <a href="${mapsHref()}" ${ext} class="flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold transition-all duration-300 hover:shadow-md" style="background: ${NAVY}; color: white;">${icon('map-pin', 'w-4 h-4', GOLD)}${esc(t.directions)}</a>
        <button type="button" data-nav="contact" class="px-6 py-3 rounded-full text-sm font-semibold border-2 transition-all duration-300 hover:bg-[#0B1F3A] hover:text-white" style="border-color: #505657; color: ${INK};">${esc(t.contactUs)}</button>
      </div>
    </div></section>`;
}

// The church calendar's upcoming program dates (with flyers) and public
// events (public-portal), in the old site's announcement carousel.
function upcomingItems() {
  const loc = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const fmtDay = (d) => { const s = d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
  const fmtTime = (h, m) => new Date(2000, 0, 1, h, m).toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
  const cap = (v) => { const s = String(v || ''); return s && s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s; };
  const prog = (portal?.program || []).map((p) => {
    const when = new Date(`${p.date}T12:00:00`);
    const slot = slotForWeekday(liveStatus?.schedule, when.getDay());
    const [h, m] = slot ? slot.time.split(':').map(Number) : [];
    return { when, title: cap(p.title), date: fmtDay(when), time: slot ? fmtTime(h, m) : '', place: C.contact.address, text: p.description, image: p.flyer_url };
  });
  const evts = (portal?.events || []).map((e) => {
    const when = new Date(e.start_at);
    return { when, title: e.title, date: fmtDay(when), time: when.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' }), place: e.location || C.contact.address, text: e.description, image: e.image_url || e.flyer_url || null, cta: `event.html?event=${encodeURIComponent(e.id)}` };
  });
  return [...prog, ...evts].filter((i) => i.title && !Number.isNaN(i.when.getTime())).sort((a, b) => a.when - b.when).slice(0, 12);
}

function upcomingBody() {
  const t = tx();
  const items = upcomingItems();
  const cur = slider('upcoming', Math.max(items.length, 1));
  const P = items[cur];
  const pill = (name, text) => (text ? `<div class="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold" style="background: #111315; color: ${INK};">${icon(name, 'w-4 h-4 flex-shrink-0', GOLD)}<span>${esc(text)}</span></div>` : '');
  return `<div class="relative rounded-2xl overflow-hidden shadow-2xl bg-[#0B1F3A] border" style="aspect-ratio: 16 / 9; border-color: rgba(212, 175, 55, 0.18);">
      ${items.length ? items.map((it, k) => `<button type="button" data-frame="upcoming" data-i="${k}" ${it.image ? `data-zoom="${esc(it.image)}"` : ''} aria-label="${lang === 'fr' ? 'Agrandir l’affiche' : 'Open flyer'}" class="absolute inset-0 block w-full h-full fade-swap" style="opacity: ${k === cur ? 1 : 0}; pointer-events: ${k === cur ? 'auto' : 'none'};">${it.image ? `<img src="${esc(it.image)}" alt="${esc(it.title)}" ${k ? 'loading="lazy"' : ''} class="w-full h-full object-cover">` : `<div class="w-full h-full flex items-center justify-center text-white/70">${icon('image-off', 'w-12 h-12')}</div>`}</button>`).join('')
    : `<div class="absolute inset-0 w-full h-full flex items-center justify-center text-white/70">${icon('image-off', 'w-12 h-12')}</div>`}
      <div class="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B1F3A]/80 to-transparent pointer-events-none"></div>
      ${arrowBtn(-1, 11, 'upcoming')}${arrowBtn(1, 11, 'upcoming')}
    </div>
    ${dots('upcoming', items.length, cur, { h: 5, wOn: 36, wOff: 9, on: GOLD, off: 'rgba(236,252,255,0.22)', wrap: 'flex justify-center gap-2 mt-5' })}
    ${P ? `<article class="relative mt-7 rounded-2xl p-6 sm:p-8 shadow-sm border" style="background: rgba(18, 18, 18, 0.92); border-color: rgba(212, 175, 55, 0.2);">
      <h3 class="font-heading text-2xl sm:text-3xl font-bold mb-4 pr-12" style="color: ${INK};">${esc(P.title)}</h3>
      <div class="grid sm:grid-cols-3 gap-3 mb-5">${pill('calendar-days', P.date)}${pill('clock', P.time)}${pill('map-pin', P.place)}</div>
      ${P.text ? `<p class="text-sm sm:text-base leading-relaxed mb-7" style="color: #9DA8B8;">${esc(P.text)}</p>` : ''}
      ${P.cta ? `<a href="${P.cta}" class="inline-flex"><span class="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm sm:text-base font-bold transition-all hover:brightness-110 hover:scale-[1.02]" style="${goldBtn}">${icon('calendar-days', 'w-4 h-4')}${esc(t.upRegister)}${icon('external-link', 'w-4 h-4')}</span></a>` : ''}
    </article>` : ''}`;
}

function upcoming() {
  const u = C.upcoming;
  return `<section id="annonces" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};">
    <div class="absolute inset-0 opacity-50" style="background-image: linear-gradient(135deg, rgba(11, 31, 58, 0.04) 0%, transparent 45%, rgba(212, 175, 55, 0.08) 100%);"></div>
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-12" data-reveal="translateY(20px)">${kicker(tx().upKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold mb-5 leading-tight" style="color: ${INK};">${esc(L(u.title))}</h2>${bar()}<p class="text-sm sm:text-base max-w-2xl mx-auto" style="color: ${MUTED};">${esc(L(u.sub))}</p></div>
      <div class="max-w-5xl mx-auto" data-reveal="translateY(30px)" data-slot="upcoming">${upcomingBody()}</div>
    </div></section>`;
}

function messagesGrid() {
  const fromApp = (portal?.sermons || []).filter((s) => ytId(s.video_url)).slice(0, 4);
  const items = fromApp.length ? fromApp : FALLBACK_MESSAGES;
  return items.map((s, i) => {
    const id = ytId(s.video_url);
    return `<div class="group cursor-pointer" data-reveal="translateY(30px)" data-delay="${i * 100}"><a href="${esc(s.video_url)}" ${ext}><div class="relative rounded-xl overflow-hidden mb-4 aspect-video">
      <img src="https://i.ytimg.com/vi/${id}/hq720.jpg" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${id}/hqdefault.jpg'" alt="${esc(s.title)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
      <div class="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center"><div class="w-12 h-12 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-110" style="background: rgba(212, 175, 55, 0.9);">${icon('circle-play', 'w-6 h-6', NAVY)}</div></div></div></a>
      <h3 class="font-heading font-bold text-sm sm:text-base text-white mb-1 group-hover:text-[#D4AF37] transition-colors line-clamp-2 leading-snug">${esc(s.title)}</h3><p class="text-xs text-white/50">${esc(s.preacher || '')}</p></div>`;
  }).join('');
}

function messages() {
  const t = tx();
  const m = C.messages;
  const channel = String(isHttps(m.channel) ? m.channel : C.footer.youtube).replace(/\/$/, '');
  return `<section id="messages" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK};">${glows}
    <div class="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
      ${head({ k: t.msgKicker, title: L(m.title), sub: L(m.sub), light: true, subCls: 'text-white/60 text-sm sm:text-base max-w-xl mx-auto' })}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-12" data-slot="messages">${messagesGrid()}</div>
      <div class="flex justify-center" data-reveal=""><a href="${esc(channel)}/streams" ${ext}><span class="flex items-center gap-2 px-8 py-4 rounded-full font-semibold text-sm sm:text-base transition-all duration-300 hover:brightness-110 hover:shadow-[0_0_20px_rgba(212,175,55,0.35)]" style="${goldBtn}">${esc(t.msgAll)}${icon('external-link', 'w-4 h-4')}</span></a></div>
    </div></section>`;
}

function liveBody() {
  const t = tx();
  const l = C.live;
  const live = isLive();
  const ytLive = liveStatus?.channel_url ? `${String(liveStatus.channel_url).replace(/\/$/, '')}/live` : `${String(C.footer.youtube || '').replace(/\/$/, '')}/live`;
  let frame;
  if (live) {
    frame = `<div class="relative rounded-2xl overflow-hidden shadow-2xl bg-[#0B1F3A]" style="aspect-ratio: 16 / 9;"><iframe data-el="live-player" title="${esc(liveStatus.title || 'VPD Ottawa YouTube Live')}" src="${esc(youtubeEmbedUrl(liveStatus.video_id))}" class="absolute inset-0 w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
  } else {
    const ph = photos(l.photos);
    const cur = slider('live', Math.max(ph.length, 1));
    frame = `<a href="${esc(ytLive)}" ${ext} class="group block"><div class="relative rounded-2xl overflow-hidden shadow-2xl bg-[#0B1F3A]" style="aspect-ratio: 16 / 9;">
      ${ph.map((u, k) => `<img src="${esc(u)}" alt="" ${k ? 'loading="lazy"' : ''} data-frame="live" data-i="${k}" class="absolute inset-0 w-full h-full object-cover transition-opacity duration-700" style="filter: brightness(0.62); opacity: ${k === cur ? 1 : 0};">`).join('')}
      <div class="absolute inset-0" style="background: rgba(3, 17, 38, 0.72);"></div>
      <div class="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"><div class="w-16 h-16 rounded-full flex items-center justify-center mb-5" style="background: rgba(212, 175, 55, 0.14);">${icon('radio', 'w-8 h-8', GOLD)}</div><p class="text-white font-heading text-2xl sm:text-3xl font-bold mb-3">${esc(L(l.soon))}</p></div>
    </div></a>`;
  }
  return `${frame}<div class="flex justify-center mt-8"><a href="${esc(ytLive)}" ${ext}><span class="flex items-center gap-2 px-8 py-4 rounded-full font-semibold text-sm sm:text-base transition-all duration-300 hover:brightness-110 ${live ? 'vpd-live-slow-pulse' : ''}" style="background: ${live ? '#B91C1C' : GOLD}; color: ${live ? 'white' : INK};">${esc(live ? t.weLive : t.liveBtn)}${icon('external-link', 'w-4 h-4')}</span></a></div>`;
}

function liveHead() {
  const l = C.live;
  const live = isLive();
  return `<span class="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.3em] uppercase font-semibold mb-4" style="color: ${live ? '#B91C1C' : GOLD};">${icon('radio', 'w-4 h-4')}${esc(tx().liveKicker)}</span><h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold mb-5 leading-tight" style="color: ${INK};">${esc(L(l.title))}</h2>${bar()}<p class="text-sm sm:text-base max-w-xl mx-auto" style="color: ${MUTED};">${esc(live ? tx().liveSubOn : L(l.sub))}</p>`;
}

function live() {
  return `<section id="live" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};">
    <div class="absolute inset-0" style="background-image: linear-gradient(135deg, rgba(212, 175, 55, 0.13), transparent 45%, rgba(11, 31, 58, 0.08));"></div>
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-12" data-reveal="translateY(20px)" data-slot="live-head">${liveHead()}</div>
      <div class="max-w-4xl mx-auto" data-reveal="translateY(30px)" data-slot="live">${liveBody()}</div>
    </div></section>`;
}

function galleryBody() {
  const ph = photos(C.gallery.photos);
  if (!ph.length) return `<div class="text-center py-16"><p class="text-sm" style="color: rgba(255,255,255,0.35);">${esc(tx().galEmpty)}</p></div>`;
  const cur = slider('gallery', ph.length);
  return `<div class="relative overflow-hidden rounded-2xl shadow-2xl" style="aspect-ratio: 4 / 3;">
      ${ph.map((u, k) => `<div class="absolute inset-0 fade-swap" data-frame="gallery" data-i="${k}" style="opacity: ${k === cur ? 1 : 0};"><img src="${esc(u)}" alt="VPD Ottawa" ${k ? 'loading="lazy"' : ''} class="w-full h-full object-cover" style="object-position: center center;"><div class="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent"></div></div>`).join('')}
      <button type="button" data-zoom-gallery="1" aria-label="${lang === 'fr' ? 'Agrandir' : 'Full screen'}" class="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center transition-all hover:scale-110" style="background: rgba(0, 0, 0, 0.45);">${icon('expand', 'w-4 h-4 text-white')}</button>
      ${ph.length > 1 ? `${arrowBtn(-1, 10, 'gallery')}${arrowBtn(1, 10, 'gallery')}` : ''}
    </div>
    ${ph.length > 1 ? dots('gallery', ph.length, cur, { h: 4, wOn: 28, wOff: 6, on: GOLD, off: 'rgba(255, 255, 255, 0.2)', wrap: 'flex justify-center gap-1.5 mt-5 flex-wrap max-w-xs mx-auto' }) : ''}`;
}

function gallery() {
  const g = C.gallery;
  return `<section id="gallery" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK};">${glows}
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      ${head({ k: tx().galKicker, title: L(g.title), sub: L(g.sub), light: true, mb: 'mb-12', subCls: 'text-white/55 text-sm sm:text-base max-w-xl mx-auto' })}
      <div class="relative w-full max-w-4xl mx-auto" data-reveal="scale(0.98)" data-slot="gallery">${galleryBody()}</div>
    </div></section>`;
}

function communityBody() {
  const c = C.community;
  const ph = photos(c.photos);
  if (!ph.length) return '';
  const cur = slider('community', ph.length);
  return `<div class="relative rounded-2xl overflow-hidden shadow-2xl border" style="aspect-ratio: 16 / 10; border-color: rgba(212, 175, 55, 0.18);">
      ${ph.map((u, k) => `<img src="${esc(u)}" alt="VPD Ottawa" ${k ? 'loading="lazy"' : ''} data-frame="community" data-i="${k}" class="absolute inset-0 w-full h-full object-cover fade-swap" style="opacity: ${k === cur ? 1 : 0};">`).join('')}
      <div class="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/70 via-transparent to-transparent"></div>
      ${L(c.tag) ? `<div class="absolute left-5 bottom-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.22em]" style="background: rgba(11, 31, 58, 0.72); color: ${CREAM};">${icon('heart-handshake', 'w-4 h-4', GOLD)}${esc(L(c.tag))}</div>` : ''}
      ${ph.length > 1 ? `${arrowBtn(-1, 10, 'community')}${arrowBtn(1, 10, 'community')}` : ''}
    </div>
    ${ph.length > 1 ? dots('community', ph.length, cur, { h: 4, wOn: 28, wOff: 6, on: GOLD, off: 'rgba(255, 255, 255, 0.22)', wrap: 'flex justify-center gap-1.5 mt-5 flex-wrap max-w-xs mx-auto' }) : ''}`;
}

function community() {
  const c = C.community;
  return `<section id="oeuvres" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK};">
    <div class="absolute inset-0 opacity-[0.02]" style="background-image: ${PLUS_PATTERN};"></div>
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-14" data-reveal="translateY(20px)">${kicker(tx().comKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-5 leading-tight">${esc(L(c.title))}</h2>${bar()}</div>
      <div class="relative max-w-4xl mx-auto" data-reveal="scale(0.98)" data-slot="community">${communityBody()}</div>
      <p class="text-center text-sm sm:text-base leading-relaxed max-w-3xl mx-auto mt-9" style="color: rgba(255, 255, 255, 0.68);" data-reveal="translateY(18px)">${esc(L(c.text))}</p>
    </div></section>`;
}

function leaders() {
  const l = C.leaders;
  return `<section id="leaders" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};"><div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
    ${head({ k: tx().leadKicker, title: L(l.title), mb: 'mb-16' })}
    <div class="space-y-20 sm:space-y-24">${list(l.items).map((p, i) => `<div class="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16 items-center" data-reveal="translateY(35px)">
      <div class="flex justify-center ${i % 2 ? 'md:order-2' : 'md:order-1'}"><div class="relative group"><div class="absolute -inset-3 rounded-full opacity-20 blur-xl" style="background: ${GOLD};"></div><div class="relative w-60 h-60 sm:w-80 sm:h-80 rounded-full overflow-hidden" style="border: 3px solid rgba(212, 175, 55, 0.5);">${img(p.photo) ? `<img src="${img(p.photo)}" alt="${esc(L(p.name))}" loading="lazy" class="w-full h-full object-cover">` : ''}</div></div></div>
      <div class="relative ${i % 2 ? 'md:order-1' : 'md:order-2'}"><span class="text-xs tracking-[0.3em] uppercase font-semibold mb-3 block pr-12" style="color: ${GOLD};">${esc(L(p.role))}</span><h3 class="font-heading text-2xl sm:text-3xl md:text-4xl font-bold mb-6 leading-tight pr-12" style="color: ${INK};">${esc(L(p.name))}</h3>${bar('w-10 h-0.5 mb-6')}<p class="text-sm sm:text-base leading-relaxed" style="color: ${BODY_TXT}; line-height: 1.9;">${esc(L(p.bio))}</p></div>
    </div>`).join('')}</div>
  </div></section>`;
}

function team() {
  const m = C.team;
  return `<section id="team" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_REV};">${glows}
    <div class="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-12" data-reveal="translateY(20px)">${kicker(tx().teamKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-5 leading-tight">${esc(L(m.title))}</h2>${bar('w-14 h-0.5 mx-auto mb-8')}<p class="text-white/60 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">${esc(L(m.text))}</p></div>
      ${img(m.photo) ? `<div class="relative rounded-2xl overflow-hidden shadow-2xl" style="border: 1px solid rgba(212, 175, 55, 0.2);" data-reveal="scale(0.97)"><img src="${img(m.photo)}" alt="${esc(L(m.title))}" loading="lazy" class="w-full object-cover aspect-video"><div class="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/70 via-transparent to-transparent flex items-end p-8"><div></div></div></div>` : ''}
      ${L(m.caption) ? `<p class="text-center text-sm sm:text-base leading-relaxed mt-8 italic" style="color: rgba(255, 255, 255, 0.4);" data-reveal="">${esc(L(m.caption))}</p>` : ''}
    </div></section>`;
}

function books() {
  const b = C.books;
  if (!list(b.items).length) return '';
  return `<section id="books" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};"><div class="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
    ${head({ k: tx().booksKicker, title: L(b.title), sub: L(b.sub) })}
    ${L(b.more) ? `<div class="flex items-center justify-center gap-2 mb-10 px-5 py-3 rounded-full mx-auto w-fit text-sm" style="background: rgba(212, 175, 55, 0.1); border: 1px solid rgba(212, 175, 55, 0.25); color: #C9A44B;" data-reveal="translateY(10px)"><span style="color: ${GOLD};">✦</span><span>${esc(L(b.more))}</span></div>` : ''}
    <div class="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">${list(b.items).map((k, i) => `<div class="group bg-[#121212] rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col" style="border: 1px solid rgba(255, 255, 255, 0.06);" data-reveal="translateY(30px)" data-delay="${i * 100}">
      <div class="aspect-[3/4] overflow-hidden bg-[#1A1A1A]">${img(k.photo) ? `<img src="${img(k.photo)}" alt="${esc(L(k.name))}" loading="lazy" class="w-full h-full object-contain group-hover:scale-105 transition-transform duration-400">` : ''}</div>
      <div class="p-4 sm:p-5 mt-auto">${isHttps(k.link) ? `<a href="${esc(k.link)}" ${ext}><span class="w-full py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 border-2 transition-all duration-300 hover:brightness-110" style="border-color: ${GOLD}; color: ${GOLD}; background: transparent;"><span>${esc(tx().onAmazon)}</span>${icon('external-link', 'w-3 sm:w-4 h-3 sm:h-4')}</span></a>` : ''}</div>
    </div>`).join('')}</div>
  </div></section>`;
}

function donate() {
  const t = tx();
  const g = C.give;
  const card = ([h, p], body, i) => `<div class="rounded-2xl p-7 sm:p-8 flex flex-col hover:translate-y-[-3px] transition-all duration-300" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(212, 175, 55, 0.18);" data-reveal="translateY(30px)" data-delay="${i * 100}"><h3 class="font-heading font-bold text-lg sm:text-xl text-white mb-3">${esc(h)}</h3><p class="text-sm text-white/55 leading-relaxed mb-5 flex-1">${esc(p)}</p>${body}</div>`;
  const copy = (email, label) => `<div class="rounded-lg px-4 py-3 mb-4 text-center" style="background: rgba(212, 175, 55, 0.07);"><p class="font-mono text-sm font-semibold break-all" style="color: ${GOLD};">${esc(email)}</p></div><button type="button" data-copy="${esc(email)}" class="w-full py-3 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300" style="${goldBtn}">${icon('copy', 'w-4 h-4')}<span>${esc(label)}</span></button>`;
  const link = (url, label) => `<a href="${esc(url)}" ${ext}><span class="w-full py-3 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300 hover:brightness-110" style="${goldBtn}">${icon('external-link', 'w-4 h-4')}${esc(label)}</span></a>`;
  const cards = [
    g.interac && [t.interac, copy(g.interac, t.interac[2])],
    g.paypal && [t.paypal, copy(g.paypal, t.paypal[2])],
    isHttps(g.tithely) && [t.tithely, link(g.tithely, t.tithely[2])],
    isHttps(g.cashapp) && [t.cashapp, link(g.cashapp, t.cashapp[2])],
    [t.tax, `<button type="button" data-action="tax-form" class="w-full py-3 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300 hover:brightness-110" style="${goldBtn}">${icon('file-text', 'w-4 h-4')}${esc(t.tax[2])}</button>`],
  ].filter(Boolean);
  return `<section id="donate" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK};">
    ${bgPhoto('vpd-migrated/ac777917e_6.jpg', 0.12, 'luminosity')}${glows}
    <div class="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
      ${head({ k: t.giveKicker, title: L(g.title), sub: L(g.sub), light: true, subCls: 'text-white/55 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed' })}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5 sm:gap-6">${cards.map(([txts, body], i) => card(txts, body, i)).join('')}</div>
    </div></section>`;
}

function visit() {
  const v = C.visit;
  return `<section id="visit" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};">
    ${bgPhoto('vpd-migrated/4991ab62c_4.jpg', 0.08, 'multiply')}
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      <div class="text-center mb-14" data-reveal="translateY(20px)">${kicker(tx().visitKicker)}<h2 class="font-heading text-3xl sm:text-4xl md:text-5xl font-bold mb-5 leading-tight" style="color: ${INK};">${esc(L(v.title))}</h2>${bar()}<p class="text-base text-[#ADB8C8] max-w-xl mx-auto">${esc(L(v.sub))}</p></div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 mb-12">${list(v.items).map((s, i) => `<div class="bg-[#121212] rounded-2xl p-7 sm:p-8 shadow-sm hover:shadow-lg transition-all duration-300 group text-center" data-reveal="translateY(30px)" data-delay="${i * 100}"><h3 class="font-heading font-bold text-lg sm:text-xl mb-3" style="color: ${INK};">${esc(L(s.title))}</h3><p class="text-sm leading-relaxed" style="color: ${MUTED};">${esc(L(s.text))}</p></div>`).join('')}</div>
    </div></section>`;
}

function membership() {
  const t = tx();
  const c = C.courses;
  return `<section id="membership" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_REV};">
    ${bgPhoto('vpd-migrated/5abcc47f6_7.jpg', 0.12, 'luminosity')}${glows}
    <div class="absolute inset-0 opacity-[0.015]" style="background-image: ${CROSS_SMALL};"></div>
    <div class="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 lg:px-12">
      ${head({ k: t.memKicker, title: L(c.title), sub: L(c.sub), light: true, mb: 'mb-16', subCls: 'text-white/60 text-sm sm:text-base max-w-xl mx-auto' })}
      <div class="max-w-3xl mx-auto rounded-2xl px-8 sm:px-12 py-10 sm:py-12" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(212, 175, 55, 0.3);" data-reveal="translateY(24px)">
        ${bar('w-10 h-0.5 mb-8')}<p class="text-white/80 text-base sm:text-lg leading-relaxed mb-10">${rich(L(c.text))}</p>
        <div class="flex justify-center"><a href="${LINKS.join}"><span class="block px-10 py-4 rounded-full font-semibold text-base transition-all duration-300 hover:brightness-110 hover:shadow-[0_0_20px_rgba(212,175,55,0.35)]" style="${goldBtn}">${esc(t.memBtn)}</span></a></div>
      </div>
      ${list(c.items).length ? `<div id="membership-courses" class="mt-10 sm:mt-12" data-reveal="translateY(24px)"><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">${list(c.items).map((k) => `<article class="rounded-2xl overflow-hidden" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(212, 175, 55, 0.22);">
        <div class="h-64 sm:h-72 xl:h-80 overflow-hidden flex items-center justify-center" style="background: linear-gradient(135deg, rgba(180, 133, 95, 0.95), rgba(11, 31, 58, 0.72));">${img(k.photo) ? `<img src="${img(k.photo)}" alt="${esc(L(k.name))}" loading="lazy" class="w-full h-full object-contain" style="clip-path: inset(1px 0px 0px); transform: scale(1.003);">` : ''}</div>
        <div class="p-6">${k.tag ? `<div class="flex items-center gap-2 mb-3" style="color: ${GOLD};">${icon('book-open', 'w-4 h-4')}<span class="text-xs uppercase tracking-[0.25em] font-bold">${esc(k.tag)}</span></div>` : ''}
        <h4 class="font-heading text-xl font-bold text-white mb-2">${esc(L(k.name))}</h4>
        ${k.teacher ? `<p class="text-xs font-bold uppercase tracking-[0.18em] mb-3" style="color: ${GOLD};">${esc(t.taughtBy)} <span class="text-white/90 normal-case tracking-normal">${esc(k.teacher)}</span></p>` : ''}
        <p class="text-sm leading-relaxed mb-5" style="color: rgba(255, 255, 255, 0.78);">${esc(L(k.text))}</p>
        <a href="${courseLink(k.course)}" class="block"><span class="block text-center w-full rounded-full px-5 py-3 text-sm font-bold" style="${goldBtn}">${esc(t.enroll)}</span></a></div>
      </article>`).join('')}</div></div>` : ''}
    </div></section>`;
}

const socials = () => [['facebook', C.footer.facebook], ['youtube', C.footer.youtube], ['instagram', C.footer.instagram], ['tiktok', C.footer.tiktok]].filter(([, u]) => isHttps(u));

function contact() {
  const t = tx();
  const c = C.contact;
  const row = (name, href, text, blank) => `<a href="${esc(href)}" ${blank ? ext : ''} class="flex items-center gap-4 bg-[#121212] rounded-xl p-4 shadow-sm hover:shadow-md transition-all group"><div class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform" style="background: rgba(212, 175, 55, 0.1);">${icon(name, 'w-5 h-5', GOLD)}</div><span class="text-sm sm:text-base font-medium" style="color: ${INK};">${esc(text)}</span></a>`;
  return `<section id="contact" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK_BG};"><div class="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
    ${head({ k: t.contactKicker, title: L(c.title) })}
    <div class="grid lg:grid-cols-2 gap-8 sm:gap-12">
      <div class="space-y-5" data-reveal="translateX(-25px)">
        <div class="space-y-3">${c.address ? row('map-pin', mapsHref(), c.address, true) : ''}${c.phone ? row('phone', telHref(c.phone), c.phone) : ''}${c.email ? row('mail', `mailto:${c.email}`, c.email) : ''}</div>
        <div class="flex gap-3">${socials().map(([n, u]) => `<a href="${esc(u)}" ${ext} aria-label="${n}" class="w-11 h-11 rounded-xl bg-[#121212] border flex items-center justify-center transition-all hover:border-[#D4AF37] hover:shadow-md" style="border-color: rgba(255, 255, 255, 0.12);">${icon(n, 'w-5 h-5', INK)}</a>`).join('')}</div>
        <div class="bg-[#121212] rounded-2xl p-5 shadow-sm"><h4 class="font-heading font-bold text-sm mb-4" style="color: ${INK};">${esc(t.hoursTitle)}</h4><div class="space-y-2">${list(c.hours).map((h) => `<div class="flex justify-between items-center text-sm"><span style="color: ${MUTED};">${esc(L(h.day))}</span><span class="font-semibold" style="color: ${GOLD};">${esc(L(h.time))}</span></div>`).join('')}</div></div>
        <div class="rounded-2xl overflow-hidden shadow-sm" style="height: 220px; isolation: isolate;"><div data-el="map" class="w-full h-full" style="position: relative;"></div></div>
      </div>
      <div data-reveal="translateX(25px)"><div class="bg-[#121212] rounded-2xl p-7 sm:p-10 shadow-sm h-full">
        <h3 class="font-heading font-bold text-xl sm:text-2xl mb-2" style="color: ${INK};">${esc(t.reqTitle)}</h3><p class="text-sm mb-8" style="color: ${MUTED};">${esc(t.reqText)}</p>
        <div class="space-y-4">
          <a href="${LINKS.prayer}" class="block"><span class="w-full py-4 rounded-full font-semibold text-sm transition-all duration-300 hover:brightness-110 flex items-center justify-center gap-2" style="background: ${NAVY}; color: white;">${icon('send', 'w-4 h-4', GOLD)}${esc(t.reqPrayer)}</span></a>
          <a href="${LINKS.booking}" class="block"><span class="block text-center w-full py-4 rounded-full font-semibold text-sm border-2 transition-all duration-300 hover:bg-[#0B1F3A] hover:text-white" style="border-color: #505657; color: ${INK};">${esc(t.reqBook)}</span></a>
        </div>
      </div></div>
    </div>
  </div></section>`;
}

function footer() {
  const t = tx();
  const F = C.footer;
  const c = C.contact;
  return `<footer class="relative overflow-hidden" style="background: rgb(8, 15, 30);">
    <div class="h-0.5 w-full" style="background: linear-gradient(90deg, transparent, ${GOLD}, transparent);"></div>
    <div class="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 sm:gap-12 mb-12 sm:mb-16">
        <div class="sm:col-span-2 lg:col-span-1">
          ${img(C.hero.logo) ? `<div class="flex items-center mb-5"><img src="${img(C.hero.logo)}" alt="Communauté La Voix de la Puissance Divine Ottawa" class="h-14 w-auto object-contain"></div>` : ''}
          <p class="text-sm leading-relaxed mb-6" style="color: rgba(255, 255, 255, 0.5);">${esc(L(F.text))}</p>
          <div class="flex gap-3">${socials().map(([n, u]) => `<a href="${esc(u)}" ${ext} aria-label="${n}" class="w-10 h-10 rounded-full flex items-center justify-center border transition-all duration-300 hover:border-[#D4AF37] hover:text-[#D4AF37]" style="border-color: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.4);">${icon(n, 'w-4 h-4')}</a>`).join('')}</div>
        </div>
        <div><h4 class="font-heading font-bold text-base mb-6" style="color: ${GOLD};">${esc(t.fNav)}</h4><div class="space-y-3">${t.footNav.map(([id, label]) => `<button type="button" data-nav="${id}" class="block text-sm transition-colors duration-200 hover:text-[#D4AF37] text-left" style="color: rgba(255, 255, 255, 0.5);">${esc(label)}</button>`).join('')}</div></div>
        <div><h4 class="font-heading font-bold text-base mb-6" style="color: ${GOLD};">${esc(t.fContact)}</h4><div class="space-y-4">
          ${c.address ? `<a href="${mapsHref()}" ${ext} class="flex items-start gap-3 text-sm transition-colors hover:text-[#D4AF37]" style="color: rgba(255, 255, 255, 0.5);">${icon('map-pin', 'w-4 h-4 mt-0.5 flex-shrink-0', GOLD)}${esc(c.address)}</a>` : ''}
          ${c.phone ? `<a href="${telHref(c.phone)}" class="flex items-center gap-3 text-sm transition-colors hover:text-[#D4AF37]" style="color: rgba(255, 255, 255, 0.5);">${icon('phone', 'w-4 h-4 flex-shrink-0', GOLD)}${esc(c.phone)}</a>` : ''}
          ${c.email ? `<a href="mailto:${esc(c.email)}" class="flex items-center gap-3 text-sm transition-colors hover:text-[#D4AF37]" style="color: rgba(255, 255, 255, 0.5);">${icon('mail', 'w-4 h-4 flex-shrink-0', GOLD)}${esc(c.email)}</a>` : ''}
        </div></div>
        <div><h4 class="font-heading font-bold text-base mb-6" style="color: ${GOLD};">${esc(t.fHours)}</h4><div class="space-y-4">${list(c.hours).map((h) => `<div class="flex items-center justify-between"><span class="text-sm" style="color: rgba(255, 255, 255, 0.5);">${esc(L(h.day))}</span><span class="text-sm font-semibold" style="color: ${GOLD};">${esc(L(h.time))}</span></div>`).join('')}</div>
          ${img(F.qr) ? `<div class="mt-8 inline-flex flex-col items-center sm:items-start"><div class="rounded-xl p-2 shadow-sm" style="background: rgba(255, 255, 255, 0.96); border: 1px solid rgba(212, 175, 55, 0.28);"><img src="${img(F.qr)}" alt="${esc(t.qrAlt)}" class="w-24 h-24 sm:w-28 sm:h-28 object-contain"></div><p class="mt-3 text-xs text-center sm:text-left max-w-[160px]" style="color: rgba(255, 255, 255, 0.45);">${esc(t.scan)}</p></div>` : ''}
        </div>
      </div>
      <div class="pt-8 border-t flex flex-col sm:flex-row items-center justify-between gap-3" style="border-color: rgba(255, 255, 255, 0.08);"><p class="text-xs" style="color: rgba(255, 255, 255, 0.3);">${esc(t.rights.replace('{year}', String(new Date().getFullYear())))}</p><p class="text-xs" style="color: rgba(255, 255, 255, 0.2);">Ottawa, Canada</p></div>
    </div>
  </footer>`;
}

function popup() {
  if (!popupOpen) return '';
  const t = tx();
  return `<div data-el="popup" class="fixed inset-0 z-[90] flex items-center justify-center px-4 py-8" style="background: rgba(2, 8, 23, 0.72);" role="dialog" aria-modal="true" aria-labelledby="pop-title">
    <div class="relative w-full max-w-3xl max-h-[92vh] rounded-2xl overflow-y-auto shadow-2xl" style="background: ${DARK_BG}; border: 1px solid rgba(212, 175, 55, 0.35);">
      <button type="button" data-action="close-popup" aria-label="${lang === 'fr' ? 'Fermer' : 'Close'}" class="absolute right-4 top-4 z-10 w-10 h-10 rounded-full flex items-center justify-center" style="background: rgba(11, 31, 58, 0.9); color: white;">${icon('x', 'w-4 h-4')}</button>
      <div class="px-6 sm:px-10 py-9 sm:py-11 text-center">
        <span class="text-xs sm:text-sm tracking-[0.3em] uppercase font-semibold block mb-4" style="color: ${GOLD};">${esc(t.popKicker)}</span>
        <h2 id="pop-title" class="font-heading text-3xl sm:text-5xl font-bold mb-4 leading-tight" style="color: ${INK};">${esc(L(C.popup.title))}</h2>
        <p class="max-w-2xl mx-auto text-sm sm:text-base leading-relaxed mb-7" style="color: #B3BECD;">${esc(L(C.popup.text))}</p>
        <div class="grid grid-cols-1 gap-3">${memberCard()}</div>
      </div>
    </div></div>`;
}

// The old site's FAQ assistant (keyword answers, no AI), with the answers
// drawn from the website's own content.
function chatAnswer(q) {
  const n = q.toLowerCase();
  const has = (ws) => ws.some((w) => n.includes(w));
  const fr = lang === 'fr';
  const link = (id) => `<a href="#${id}" data-nav-link="${id}" style="color:#D4AF37;text-decoration:underline;cursor:pointer;">${fr ? 'Voir la section' : 'View section'}</a>`;
  const c = C.contact;
  const g = C.give;
  const hours = list(c.hours).map((h) => `${L(h.day).toLowerCase()} ${L(h.time)}`).join(', ');
  if (has(['horaire', 'culte', 'service', 'dimanche', 'mercredi', 'vendredi', 'time', 'schedule'])) return `${fr ? `Nos cultes ont lieu : ${esc(hours)}.` : `Our services: ${esc(hours)}.`} ${link('events')}`;
  if (has(['adresse', 'lieu', 'venir', 'direction', 'location', 'address', 'visit'])) return `${fr ? `Nous sommes au ${esc(c.address)}.` : `We are located at ${esc(c.address)}.`} ${link('visit')}`;
  if (has(['impôt', 'impot', 'reçu', 'recu', 'fiscal', 'tax', 'receipt'])) return `${fr ? "Pour votre reçu fiscal : si vous êtes membre, connectez-vous à l'application (onglet Impôts). Sinon, faites la demande dans la section Dons, « Demande de formulaire d'impôts »." : 'For your tax receipt: members can sign in to the app (Tax tab). Otherwise, send the request in the Giving section, “Tax receipt request”.'} ${link('donate')}`;
  if (has(['don', 'offrande', 'donner', 'interac', 'paypal', 'tithe', 'give', 'donation'])) return `${fr ? `Vous pouvez donner par Interac à ${esc(g.interac)}, PayPal à ${esc(g.paypal)}, via Tithe.ly ou CashApp.` : `You can give by Interac at ${esc(g.interac)}, PayPal at ${esc(g.paypal)}, or through Tithe.ly.`} ${link('donate')}`;
  if (has(['contact', 'telephone', 'téléphone', 'appel', 'email', 'priere', 'prière', 'prayer', 'phone'])) return `${fr ? `Vous pouvez nous contacter au ${esc(c.phone)} ou par email à ${esc(c.email)}.` : `You can contact us at ${esc(c.phone)} or by email at ${esc(c.email)}.`} ${link('contact')}`;
  if (has(['youtube', 'live', 'direct'])) return `${fr ? "La section Live YouTube affiche le direct lorsqu'il est disponible." : 'The YouTube Live section shows the live stream when available.'} ${link('live')}`;
  if (has(['annonce', 'programme', 'event', 'evenement', 'événement', 'avenir', 'upcoming'])) return `${fr ? 'Les programmes à venir sont publiés dans la section Annonces.' : 'Upcoming programs are posted in the Announcements section.'} ${link('annonces')}`;
  if (has(['photo', 'galerie', 'image', 'gallery'])) return `${fr ? "Vous pouvez voir les photos de la vie de l'église dans la galerie." : 'You can view photos from church life in the gallery.'} ${link('gallery')}`;
  if (has(['pasteur', 'leader', 'leadership', 'prophete', 'prophète', 'pastor'])) return `${fr ? 'La section Leadership présente les pasteurs et responsables de la VPD Ottawa.' : 'The Leadership section introduces the pastors and leaders of VPD Ottawa.'} ${link('leaders')}`;
  if (has(['membre', 'membership', 'cours', 'inscription', 'register'])) return `${fr ? 'Le parcours de membre vous aide à découvrir, vous connecter, vous former et servir.' : 'The membership path helps you discover, connect, grow, and serve.'} ${link('membership')}`;
  return `${fr ? "Avec joie. Je peux vous aider avec les horaires, l'adresse, les dons, la prière, les annonces, le live YouTube, la galerie ou les contacts de la VPD Ottawa." : 'Gladly. I can help with service times, address, giving, prayer, announcements, YouTube live, gallery, or VPD Ottawa contact details.'} ${link('contact')}`;
}

function chatWidget() {
  const t = tx();
  if (!chatOpen) return `<button type="button" data-action="chat-open" aria-label="${esc(t.chatTitle)}" class="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-gold hover:bg-gold-light shadow-xl flex items-center justify-center transition-colors">${icon('message-circle', 'w-6 h-6 text-royal-900')}</button>`;
  return `<div class="fixed bottom-6 right-6 z-50 w-[360px] max-w-[calc(100vw-48px)] bg-card rounded-2xl shadow-2xl border border-border overflow-hidden flex flex-col" style="height: 500px; max-height: calc(100vh - 100px);" role="dialog" aria-label="${esc(t.chatTitle)}">
    <div class="bg-royal-900 px-5 py-4 flex items-center justify-between flex-shrink-0"><div class="flex items-center gap-3"><div class="w-8 h-8 rounded-full bg-gold flex items-center justify-center">${icon('bot', 'w-4 h-4 text-royal-900')}</div><div><p class="text-white font-semibold text-sm">${esc(t.chatTitle)}</p><p class="text-white/50 text-xs">Église VPD</p></div></div>
      <button type="button" data-action="chat-close" aria-label="${lang === 'fr' ? 'Fermer' : 'Close'}" class="text-white/60 hover:text-white transition-colors">${icon('x', 'w-5 h-5')}</button></div>
    <div data-el="chat-log" class="flex-1 overflow-y-auto p-4 space-y-4">${chat.map((m) => `<div class="flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}"><div class="flex items-start gap-2 max-w-[85%] ${m.role === 'user' ? 'flex-row-reverse' : ''}"><div class="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center ${m.role === 'user' ? 'bg-royal-100' : 'bg-gold/10'}">${m.role === 'user' ? icon('user', 'w-3.5 h-3.5 text-royal-900') : icon('bot', 'w-3.5 h-3.5 text-gold')}</div><div class="rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-royal-900 text-white rounded-br-md' : 'bg-muted text-foreground rounded-bl-md'}">${m.html}</div></div></div>`).join('')}</div>
    <div class="p-4 border-t border-border flex-shrink-0"><form data-el="chat-form" class="flex gap-2"><input type="text" name="q" autocomplete="off" placeholder="${esc(t.chatPlaceholder)}" class="flex h-10 w-full border border-input bg-transparent px-3 py-1 shadow-sm rounded-full flex-1 text-sm focus:outline-none focus:ring-1 focus:ring-[hsl(var(--ring))]"><button type="submit" aria-label="${lang === 'fr' ? 'Envoyer' : 'Send'}" class="w-10 h-10 rounded-full bg-gold hover:bg-gold-light text-royal-900 p-0 flex-shrink-0 inline-flex items-center justify-center">${icon('send', 'w-4 h-4')}</button></form></div>
  </div>`;
}

// Tax receipt request (Dons -> Demande de formulaire d'impôts): members
// are pointed to the app's Tax tab; anyone can send the form, handled by
// the tax-receipt-request function (emails the receipt when it is ready,
// otherwise tells the finance team).
// Testimonies wall (sql/205): public list, the share form and, for the
// pastoral team / super admin, hide/show and the monthly count.
let testimonies = [];
let tmFormOpen = false;
let tmShowAll = false;
let tmState = { status: '', msg: '' };
let tmCounts = [];
let tmModerator = false;

function testimoniesBody() {
  const t = tx();
  const loc = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const list = tmShowAll ? testimonies : testimonies.slice(0, 9);
  const card = (m) => `<article class="break-inside-avoid mb-5 rounded-2xl p-6 sm:p-7 ${m.status === 'hidden' ? 'opacity-50' : ''}" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(212, 175, 55, 0.18);">
      <div class="font-heading text-5xl leading-none mb-2" style="color: ${GOLD};" aria-hidden="true">“</div>
      <p class="text-white/85 text-[15px] leading-relaxed whitespace-pre-line">${esc(m.body)}</p>
      <div class="mt-5 flex items-center justify-between gap-3 flex-wrap">
        <div><div class="text-sm font-semibold" style="color: ${GOLD};">${esc(m.is_anonymous || !m.name ? t.tmAnonymous : m.name)}</div>
        <div class="text-xs text-white/40">${esc(new Date(m.created_at).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }))}</div></div>
        ${tmModerator ? `<button type="button" data-action="tm-toggle" data-id="${esc(m.id)}" data-to="${m.status === 'hidden' ? 'published' : 'hidden'}" class="text-xs font-semibold px-3 py-1.5 rounded-full border" style="border-color: rgba(212, 175, 55, 0.4); color: white;">${esc(m.status === 'hidden' ? t.tmShow : t.tmHide)}</button>` : ''}
      </div>
      ${m.status === 'hidden' ? `<div class="mt-2 text-xs text-rose-300">${esc(t.tmHidden)}</div>` : ''}
    </article>`;
  const form = tmFormOpen ? `<form data-el="testimony-form" class="max-w-2xl mx-auto mb-12 rounded-2xl p-6 sm:p-8 space-y-4" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(212, 175, 55, 0.3);">
      <label class="block"><span class="block text-sm font-semibold text-white mb-1.5">${esc(t.tmBody)}</span>
        <textarea name="body" required minlength="10" maxlength="3000" rows="6" placeholder="${esc(t.tmBodyPh)}" class="w-full rounded-xl px-4 py-3 text-[15px] text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#D4AF37]"></textarea></label>
      <label class="block"><span class="block text-sm font-semibold text-white mb-1.5">${esc(t.tmName)}</span>
        <input name="name" maxlength="80" placeholder="${esc(t.tmNamePh)}" class="w-full rounded-xl px-4 py-3 text-[15px] text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#D4AF37]"></label>
      <label class="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" name="anonymous" class="w-4 h-4"> ${esc(t.tmAnon)}</label>
      <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hidden">
      ${tmState.msg ? `<p class="text-sm ${tmState.status === 'error' ? 'text-rose-300' : 'text-emerald-300'}">${esc(tmState.msg)}</p>` : ''}
      <div class="flex gap-3 flex-wrap">
        <button type="submit" ${tmState.status === 'sending' ? 'disabled' : ''} class="px-7 py-3 rounded-full font-semibold text-sm" style="${goldBtn}">${esc(tmState.status === 'sending' ? t.tmSending : t.tmSend)}</button>
        <button type="button" data-action="tm-close" class="px-6 py-3 rounded-full font-semibold text-sm border border-white/25 text-white">${esc(t.tmCancel)}</button>
      </div>
    </form>` : `<div class="flex flex-col sm:flex-row items-center justify-center gap-3 mb-12">${tmState.status === 'done' ? `<p class="text-emerald-300 text-sm font-semibold">${esc(tmState.msg)}</p>` : ''}<button type="button" data-action="tm-open" class="px-8 py-3.5 rounded-full font-semibold text-sm sm:text-base transition-all duration-300 hover:brightness-110" style="${goldBtn}">${esc(t.tmShare)}</button></div>`;
  const counts = tmModerator && tmCounts.length ? `<p class="text-center text-xs text-white/50 mb-8">${esc(t.tmMonth)} : ${tmCounts.slice(0, 6).map((c) => `${esc(new Date(`${c.month}T12:00:00`).toLocaleDateString(loc, { month: 'short', year: 'numeric' }))} ${c.received}`).join(' · ')}</p>` : '';
  return `${form}${counts}${list.length ? `<div class="columns-1 md:columns-2 lg:columns-3 gap-5">${list.map(card).join('')}</div>` : `<p class="text-center text-white/60">${esc(t.tmNone)}</p>`}
    ${testimonies.length > 9 ? `<div class="flex justify-center mt-6"><button type="button" data-action="tm-more" class="px-6 py-3 rounded-full font-semibold text-sm border border-white/25 text-white">${esc(tmShowAll ? t.tmLess : t.tmMore)}</button></div>` : ''}`;
}

function testimoniesSection() {
  const t = tx();
  return `<section id="testimonies" class="relative py-20 sm:py-28 overflow-hidden" style="background: ${DARK};">${glows}
    <div class="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
      ${head({ k: t.tmKicker, title: t.tmTitle, sub: t.tmSub, light: true, subCls: 'text-white/60 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed' })}
      <div data-slot="testimonies">${testimoniesBody()}</div>
    </div></section>`;
}

async function loadTestimonies() {
  const { data, error } = await supabase.from('testimonies').select('id, body, name, is_anonymous, status, created_at')
    .order('created_at', { ascending: false }).limit(500).then((r) => r, () => ({ error: true }));
  if (error) return;
  testimonies = data || [];
  if (tmModerator) {
    const { data: counts } = await supabase.rpc('testimony_monthly_counts').then((r) => r, () => ({ data: [] }));
    tmCounts = counts || [];
  }
  redraw('testimonies');
}

async function sendTestimony(form) {
  const t = tx();
  const body = form.body.value.trim();
  if (body.length < 10) { tmState = { status: 'error', msg: t.tmTooShort }; redraw('testimonies'); return; }
  const values = { body, name: form.name.value, anonymous: form.anonymous.checked };
  tmState = { status: 'sending', msg: '' };
  redraw('testimonies');
  const { error } = await supabase.rpc('submit_testimony', {
    p_body: values.body, p_is_anonymous: values.anonymous, p_name: values.anonymous ? null : values.name.trim() || null,
    p_lang: lang, p_honeypot: form.website?.value || null,
  }).then((r) => r, (e) => ({ error: e }));
  if (error) {
    tmState = { status: 'error', msg: error.message || String(error) };
    redraw('testimonies');
    const f = document.querySelector('[data-el="testimony-form"]');
    if (f) { f.body.value = values.body; f.name.value = values.name; f.anonymous.checked = values.anonymous; }
    return;
  }
  tmFormOpen = false;
  tmState = { status: 'done', msg: t.tmThanks };
  await loadTestimonies();
}

let taxFormOpen = false;
let taxFormState = { status: '', msg: '' };
function taxForm() {
  if (!taxFormOpen) return '';
  const t = tx().taxForm;
  const y = new Date().getFullYear();
  const field = (name, label, type = 'text', extra = '') => `<label class="block"><span class="block text-sm font-semibold mb-1.5" style="color: ${INK};">${esc(label)}</span><input name="${name}" type="${type}" ${extra} class="w-full h-11 rounded-xl px-4 text-sm border focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60" style="background: ${CARD}; border-color: rgba(212, 175, 55, 0.25); color: ${INK};"></label>`;
  const done = taxFormState.status === 'done';
  return `<div data-el="tax-form" class="fixed inset-0 z-[90] flex items-center justify-center px-4 py-8" style="background: rgba(2, 8, 23, 0.72);" role="dialog" aria-modal="true" aria-labelledby="tax-title">
    <div class="relative w-full max-w-2xl max-h-[92vh] rounded-2xl overflow-y-auto shadow-2xl" style="background: ${DARK_BG}; border: 1px solid rgba(212, 175, 55, 0.35);">
      <button type="button" data-action="close-tax" aria-label="${esc(t.close)}" class="absolute right-4 top-4 z-10 w-10 h-10 rounded-full flex items-center justify-center" style="background: rgba(11, 31, 58, 0.9); color: white;">${icon('x', 'w-4 h-4')}</button>
      <div class="px-6 sm:px-10 py-9 sm:py-10">
        <span class="text-xs sm:text-sm tracking-[0.3em] uppercase font-semibold block mb-3" style="color: ${GOLD};">${esc(tx().giveKicker)}</span>
        <h2 id="tax-title" class="font-heading text-2xl sm:text-4xl font-bold mb-6 leading-tight" style="color: ${INK};">${esc(t.title)}</h2>
        <article class="rounded-2xl p-5 sm:p-6 mb-6" style="background: rgba(18, 18, 18, 0.74); border: 1px solid rgba(212, 175, 55, 0.25);"><div class="flex items-start gap-4">
          <div class="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0" style="background: ${NAVY};">${icon('log-in', 'w-5 h-5', GOLD)}</div>
          <div><h3 class="font-heading text-lg sm:text-xl font-bold mb-1" style="color: ${INK};">${esc(t.member)}</h3><p class="text-sm leading-relaxed mb-4" style="color: #9DA8B8;">${esc(t.memberText)}</p>
          <a href="index.html?open=tax"><span class="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-bold transition-all hover:brightness-110" style="${goldBtn}">${esc(signedIn ? t.openTax : t.signIn)}${icon('external-link', 'w-3.5 h-3.5')}</span></a></div>
        </div></article>
        ${done ? `<p class="rounded-xl p-4 text-sm leading-relaxed" style="background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35); color: #A7F3D0;" role="status">${esc(t.done)}</p>` : `
        <p class="text-sm font-semibold mb-4" style="color: ${GOLD};">${esc(t.or)}</p>
        <form data-el="tax-request" class="space-y-4" novalidate>
          ${field('full_name', t.name, 'text', 'required maxlength="200" autocomplete="name"')}
          <div class="grid sm:grid-cols-2 gap-4">${field('email', t.email, 'email', 'required maxlength="254" autocomplete="email"')}${field('phone', t.phone, 'tel', 'maxlength="40" autocomplete="tel"')}</div>
          ${field('address', t.address, 'text', 'maxlength="400" autocomplete="street-address"')}
          <label class="block"><span class="block text-sm font-semibold mb-1.5" style="color: ${INK};">${esc(t.year)}</span><select name="fiscal_year" class="w-full h-11 rounded-xl px-4 text-sm border" style="background: ${CARD}; border-color: rgba(212, 175, 55, 0.25); color: ${INK};">${[y - 1, y, y - 2, y - 3].map((v) => `<option value="${v}">${v}</option>`).join('')}</select></label>
          <label class="block"><span class="block text-sm font-semibold mb-1.5" style="color: ${INK};">${esc(t.message)}</span><textarea name="message" rows="3" maxlength="2000" class="w-full rounded-xl px-4 py-3 text-sm border focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60" style="background: ${CARD}; border-color: rgba(212, 175, 55, 0.25); color: ${INK};"></textarea></label>
          <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hidden">
          ${taxFormState.msg ? `<p class="text-sm" style="color: #FCA5A5;" role="alert">${esc(taxFormState.msg)}</p>` : ''}
          <button type="submit" ${taxFormState.status === 'sending' ? 'disabled' : ''} class="w-full py-3.5 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300 hover:brightness-110 disabled:opacity-60" style="${goldBtn}">${icon('send', 'w-4 h-4')}${esc(taxFormState.status === 'sending' ? t.sending : t.send)}</button>
        </form>`}
      </div>
    </div></div>`;
}

async function sendTaxRequest(form) {
  const t = tx().taxForm;
  const v = (n) => (form.elements[n]?.value || '').trim();
  const data = { full_name: v('full_name'), email: v('email'), phone: v('phone'), address: v('address'), fiscal_year: Number(v('fiscal_year')), message: v('message'), website: v('website'), lang };
  if (data.full_name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) { taxFormState = { status: '', msg: t.invalid }; redraw('tax-form'); restore(document.querySelector('[data-el="tax-request"]'), data); return; }
  taxFormState = { status: 'sending', msg: '' };
  redraw('tax-form');
  restore(document.querySelector('[data-el="tax-request"]'), data);
  const { data: res, error } = await supabase.functions.invoke('tax-receipt-request', { body: data }).then((r) => r, (e) => ({ error: e }));
  let code = res?.error;
  if (error && !code) code = await error.context?.json?.().then((j) => j?.error, () => null);
  if (!error && res?.ok) { taxFormState = { status: 'done', msg: '' }; redraw('tax-form'); return; }
  taxFormState = { status: '', msg: code === 'TOO_MANY' ? t.tooMany : code === 'INVALID' ? t.invalid : t.failed };
  redraw('tax-form');
  restore(document.querySelector('[data-el="tax-request"]'), data);
}
function restore(form, data) {
  if (!form) return;
  Object.entries(data).forEach(([k, val]) => { if (form.elements[k] && k !== 'website') form.elements[k].value = String(val ?? ''); });
}

function previewNotice() {
  if (!PREVIEW || siteLive === null) return '';
  return `<div class="fixed bottom-0 inset-x-0 z-40 px-4 py-2.5 text-center text-sm font-semibold ${siteLive ? 'bg-emerald-600' : 'bg-amber-500'} text-white">${esc(siteLive ? tx().previewOn : tx().previewOff)}</div>`;
}

function lightbox(src) {
  if (!src) return;
  document.querySelector('[data-el="lightbox"]')?.remove();
  const el = document.createElement('div');
  el.dataset.el = 'lightbox';
  el.className = 'fixed inset-0 z-[90] flex items-center justify-center p-4';
  el.style.background = 'rgba(0,0,0,0.88)';
  el.innerHTML = `<div class="relative w-full max-w-6xl max-h-[92vh]"><img src="${esc(src)}" alt="" class="w-full max-h-[92vh] object-contain rounded-2xl shadow-2xl"><button type="button" aria-label="${lang === 'fr' ? 'Fermer' : 'Close'}" class="absolute -top-3 -right-3 w-10 h-10 rounded-full flex items-center justify-center" style="background: ${NAVY}; color: white;">${icon('x', 'w-5 h-5')}</button></div>`;
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('button')) el.remove(); });
  document.body.appendChild(el);
}

// ---- Rendering and partial redraws ----
function render() {
  document.documentElement.lang = lang;
  document.title = 'VPD Ottawa';
  const root = document.getElementById('site-root');
  const y = window.scrollY;
  root.innerHTML = `<div class="min-h-screen"><div data-slot="header">${header()}</div><main>${hero()}${about()}${vision()}${events()}${upcoming()}${messages()}${live()}${gallery()}${community()}${leaders()}${team()}${books()}${donate()}${visit()}${membership()}${testimoniesSection()}${contact()}</main>${footer()}</div><div data-slot="popup">${popup()}</div><div data-slot="tax-form">${taxForm()}</div><div data-slot="chat">${chatWidget()}</div><button type="button" data-action="top" aria-label="${lang === 'fr' ? 'Haut de page' : 'Back to top'}" class="fixed bottom-8 right-8 w-12 h-12 bg-gold rounded-full flex items-center justify-center shadow-lg hover:shadow-xl hover:bg-gold-light transition-all z-40 opacity-0 scale-0">${icon('arrow-up', 'w-6 h-6 text-royal-900')}</button>${previewNotice()}`;
  if (y) window.scrollTo(0, y);
  onScroll();
  fitNav();
  wire(root);
  addPencils(root);
  initMap();
}

// Section of the page -> section of the editor (siteContent.js SCHEMA).
const EDIT_KEYS = { top: 'hero', about: 'about', vision: 'vision', events: 'services', annonces: 'upcoming', messages: 'messages', live: 'live', gallery: 'gallery', oeuvres: 'community', leaders: 'leaders', team: 'team', books: 'books', donate: 'give', visit: 'visit', membership: 'courses', contact: 'contact', footer: 'footer' };
function addPencils(root) {
  if (!admin) return;
  root.querySelectorAll('main > section, footer').forEach((sec) => {
    const key = EDIT_KEYS[sec.id || sec.tagName.toLowerCase()];
    if (!key || sec.querySelector(':scope > [data-edit]')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.edit = key;
    b.title = lang === 'fr' ? 'Modifier cette section' : 'Edit this section';
    b.setAttribute('aria-label', b.title);
    b.className = `absolute right-5 top-24 z-30 w-10 h-10 rounded-full flex items-center justify-center shadow-xl`;
    b.style.cssText = `background: ${NAVY}; color: ${GOLD};`;
    b.innerHTML = icon('pencil', 'w-4 h-4');
    sec.appendChild(b);
  });
}

async function openEditor(section) {
  if (!admin) return;
  if (!editor) {
    const { createSiteEditorModal } = await import('./components/siteEditorModal.js');
    editor = createSiteEditorModal({
      supabase,
      currentUserId: admin.id,
      onSaved: (content) => { C = mergeContent(JSON.parse(JSON.stringify(content))); render(); },
    });
  }
  editor.open(section);
}

async function checkAdmin() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { data, error } = await supabase.rpc('is_super_admin');
    if (error || data !== true) return;
    admin = { id: session.user.id };
    addPencils(document.getElementById('site-root'));
  } catch { /* not signed in */ }
}

const SLOTS = { testimonies: testimoniesBody, header, popup, 'tax-form': taxForm, chat: chatWidget, 'about-slides': aboutSlides, upcoming: upcomingBody, messages: messagesGrid, live: liveBody, 'live-head': liveHead, gallery: galleryBody, community: communityBody };
function redraw(slot) {
  const el = document.querySelector(`[data-slot="${slot}"]`);
  if (!el) return;
  el.innerHTML = SLOTS[slot]();
  if (slot === 'header') { onScroll(); fitNav(); }
  wire(el);
}

// One delegated click handler (installed once) covers every part.
function onClick(e) {
  const tg = e.target;
  const nav = tg.closest('[data-nav]');
  if (nav) { e.preventDefault(); if (nav.dataset.nav === 'top') window.scrollTo({ top: 0, behavior: 'smooth' }); else navTo(nav.dataset.nav); return; }
  const navLink = tg.closest('[data-nav-link]');
  if (navLink) { e.preventDefault(); navTo(navLink.dataset.navLink); return; }
  const arrow = tg.closest('[data-slide]');
  if (arrow) { e.preventDefault(); step(arrow.dataset.slide, Number(arrow.dataset.dir)); return; }
  const dot = tg.closest('[data-dot]');
  if (dot) { show(dot.dataset.dot, Number(dot.dataset.i)); restartTimer(dot.dataset.dot); return; }
  const zoom = tg.closest('[data-zoom]');
  if (zoom) { lightbox(zoom.dataset.zoom); return; }
  if (tg.closest('[data-zoom-gallery]')) { lightbox(photos(C.gallery.photos)[slides.gallery?.i || 0]); return; }
  const copy = tg.closest('[data-copy]');
  if (copy) {
    navigator.clipboard?.writeText(copy.dataset.copy).then(() => {
      const label = copy.querySelector('span');
      const before = label.textContent;
      label.textContent = tx().copied;
      setTimeout(() => { label.textContent = before; }, 2000);
    }).catch(() => {});
    return;
  }
  const edit = tg.closest('[data-edit]');
  if (edit) { openEditor(edit.dataset.edit); return; }
  const action = tg.closest('[data-action]')?.dataset.action;
  if (action === 'lang') {
    lang = lang === 'fr' ? 'en' : 'fr';
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* storage blocked */ }
    render();
  } else if (action === 'menu') {
    menuOpen = !menuOpen;
    redraw('header');
  } else if (action === 'close-popup') {
    popupOpen = false;
    redraw('popup');
  } else if (action === 'tax-form') {
    taxFormOpen = true;
    taxFormState = { status: '', msg: '' };
    redraw('tax-form');
    document.querySelector('[data-el="tax-request"] input[name="full_name"]')?.focus();
  } else if (action === 'close-tax') {
    taxFormOpen = false;
    redraw('tax-form');
  } else if (action === 'chat-open') {
    chatOpen = true;
    if (!chat.length) chat = [{ role: 'assistant', html: esc(tx().chatGreeting) }];
    redraw('chat');
    document.querySelector('[data-el="chat-form"] input')?.focus();
  } else if (action === 'chat-close') {
    chatOpen = false;
    redraw('chat');
  } else if (action === 'tm-open') {
    tmFormOpen = true; tmState = { status: '', msg: '' }; redraw('testimonies');
    document.querySelector('[data-el="testimony-form"] textarea')?.focus();
  } else if (action === 'tm-close') {
    tmFormOpen = false; tmState = { status: '', msg: '' }; redraw('testimonies');
  } else if (action === 'tm-more') {
    tmShowAll = !tmShowAll; redraw('testimonies');
  } else if (action === 'tm-toggle') {
    const b = tg.closest('[data-action]');
    supabase.rpc('set_testimony_status', { p_id: b.dataset.id, p_status: b.dataset.to }).then(() => loadTestimonies(), () => {});
  } else if (action === 'top') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function onSubmit(e) {
  const tm = e.target.closest('[data-el="testimony-form"]');
  if (tm) { e.preventDefault(); sendTestimony(tm); return; }
  const tax = e.target.closest('[data-el="tax-request"]');
  if (tax) { e.preventDefault(); sendTaxRequest(tax); return; }
  const form = e.target.closest('[data-el="chat-form"]');
  if (!form) return;
  e.preventDefault();
  const q = form.q.value.trim();
  if (!q) return;
  chat.push({ role: 'user', html: esc(q) });
  redraw('chat');
  setTimeout(() => {
    chat.push({ role: 'assistant', html: chatAnswer(q) });
    redraw('chat');
    const log = document.querySelector('[data-el="chat-log"]');
    if (log) log.scrollTop = log.scrollHeight;
    document.querySelector('[data-el="chat-form"] input')?.focus();
  }, 350);
}

// Slideshows: crossfade the frames and move the dots without redrawing.
const SLIDE_SETS = {
  about: { n: () => photos(C.about.photos).length, dot: { wOn: 20, wOff: 5, on: GOLD, off: 'rgba(255, 255, 255, 0.4)' }, every: 5000 },
  gallery: { n: () => photos(C.gallery.photos).length, dot: { wOn: 28, wOff: 6, on: GOLD, off: 'rgba(255, 255, 255, 0.2)' }, every: 5000 },
  community: { n: () => photos(C.community.photos).length, dot: { wOn: 28, wOff: 6, on: GOLD, off: 'rgba(255, 255, 255, 0.22)' }, every: 5000 },
  upcoming: { n: () => upcomingItems().length, dot: null, every: 7000, redrawSlot: 'upcoming' },
  live: { n: () => (isLive() ? 0 : photos(C.live.photos).length), dot: null, every: 4500 },
};
function show(name, i) {
  const set = SLIDE_SETS[name];
  const n = set.n();
  if (n < 1) return;
  const s = slides[name] || (slides[name] = { i: 0 });
  s.i = ((i % n) + n) % n;
  if (set.redrawSlot) { redraw(set.redrawSlot); return; }
  document.querySelectorAll(`[data-frame="${name}"]`).forEach((f) => { f.style.opacity = Number(f.dataset.i) === s.i ? '1' : '0'; });
  if (set.dot) document.querySelectorAll(`[data-dot="${name}"]`).forEach((d) => { const on = Number(d.dataset.i) === s.i; d.style.width = `${on ? set.dot.wOn : set.dot.wOff}px`; d.style.background = on ? set.dot.on : set.dot.off; });
}
function step(name, dir) { show(name, (slides[name]?.i || 0) + dir); restartTimer(name); }
function restartTimer(name) {
  const set = SLIDE_SETS[name];
  clearInterval(set.timer);
  set.timer = setInterval(() => { if (!document.hidden && set.n() > 1) show(name, (slides[name]?.i || 0) + 1); }, set.every);
}

// Fade-and-slide-in of blocks entering the screen, once (as on the old site).
const revealer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add('is-in');
    revealer.unobserve(en.target);
  });
}, { threshold: 0.12 }) : null;
function wire(scope) {
  scope.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => {
    // A block redrawn inside one already shown appears at once.
    if (!revealer || el.parentElement?.closest('.is-in')) { el.classList.add('is-in'); return; }
    if (el.dataset.reveal) el.style.transform = el.dataset.reveal;
    if (el.dataset.delay) el.style.transitionDelay = `${el.dataset.delay}ms`;
    revealer.observe(el);
  });
}

// The menu links sit on one line only when they all fit between the
// logo and the buttons; otherwise the menu button (☰) is used, as on a
// phone, so the links never cover the logo or the FR/EN switch.
function fitNav() {
  const nav = document.querySelector('[data-el="nav"]');
  const links = nav?.querySelector('[data-el="nav-links"]');
  if (!links) return;
  nav.classList.remove('nav-compact');
  if (getComputedStyle(links).display === 'none') return; // phone/tablet: already the menu button
  const gap = parseFloat(getComputedStyle(links).columnGap) || 0;
  const items = [...links.children];
  const need = items.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0) + gap * Math.max(0, items.length - 1);
  nav.classList.toggle('nav-compact', need > links.clientWidth - 8);
}

// Header turns solid navy after 60 px; back-to-top shows after 300 px.
function onScroll() {
  const nav = document.querySelector('[data-el="nav"]');
  const solid = window.scrollY > 60 || menuOpen;
  if (nav) {
    nav.style.background = solid ? 'rgba(11, 31, 58, 0.97)' : 'linear-gradient(to bottom, rgba(11,31,58,0.7), transparent)';
    nav.style.backdropFilter = solid ? 'blur(16px)' : 'none';
    nav.classList.toggle('py-2', window.scrollY > 60);
    nav.classList.toggle('shadow-2xl', window.scrollY > 60);
  }
  const top = document.querySelector('[data-action="top"]');
  if (top) {
    const on = window.scrollY > 300;
    top.classList.toggle('opacity-0', !on); top.classList.toggle('scale-0', !on);
    top.classList.toggle('opacity-100', on); top.classList.toggle('scale-100', on);
  }
}

// OpenStreetMap map of the church (Leaflet), as on the old site.
let map = null;
function initMap() {
  const el = document.querySelector('[data-el="map"]');
  if (!el) return;
  const go = () => {
    if (!window.L) return false;
    try { map?.remove(); } catch { /* old map gone */ }
    map = window.L.map(el, { scrollWheelZoom: false }).setView(MAP_CENTER, 15);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(map);
    window.L.marker(MAP_CENTER).addTo(map).bindPopup(esc(C.contact.address || 'VPD Ottawa'));
    return true;
  };
  if (!go()) window.addEventListener('load', go, { once: true });
}

// Live status: redraw the live parts and the header only when it changes.
let liveKey = '';
function applyLive() {
  const key = isLive() ? `live:${liveStatus.video_id}` : 'off';
  if (key === liveKey) return;
  liveKey = key;
  redraw('live');
  redraw('live-head');
  redraw('header');
}
async function refreshLive() {
  const next = await fetchLiveStatus();
  if (!next) return;
  const scheduleBefore = JSON.stringify(liveStatus?.schedule || null);
  liveStatus = next;
  applyLive();
  if (portal && JSON.stringify(next.schedule || null) !== scheduleBefore) redraw('upcoming');
}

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
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelector('[data-el="lightbox"]')?.remove();
    if (popupOpen) { popupOpen = false; redraw('popup'); }
    if (taxFormOpen) { taxFormOpen = false; redraw('tax-form'); }
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', fitNav);
  document.fonts?.ready?.then(fitNav);
  render();
  Object.keys(SLIDE_SETS).forEach(restartTimer);
  // The welcome box opens shortly after the page, as on the old site.
  if (!PREVIEW && C.popup.show !== 'no') setTimeout(() => { popupOpen = true; redraw('popup'); }, 650);
  refreshLive();
  loadTestimonies();
  if (signedIn) {
    checkAdmin();
    supabase.rpc('can_moderate_testimonies').then(({ data }) => { if (data === true) { tmModerator = true; loadTestimonies(); } }, () => {});
  }
  setInterval(() => { if (!document.hidden) refreshLive(); }, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLive(); });
  supabase.functions.invoke('public-portal', { body: {} })
    .then(({ data }) => { if (data) { portal = data; redraw('upcoming'); redraw('messages'); } })
    .catch(() => { /* everything that doesn't come from the app still shows */ });
}
main();
