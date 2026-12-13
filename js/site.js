// The church's public website (site.html), rebuilt in Main from the
// former Base44 site at www.vpdottawa.com so it no longer needs a paid
// website builder. Same content, sections and look (navy, cream and
// gold; Playfair Display titles), in French and English (the EN/FR
// switch shares the app's language setting).
//
// Photos were copied from the old site into the public "site-assets"
// storage bucket (vpd/...). Two sections update themselves from the app
// through the public-portal function: "Programmes à venir" (upcoming
// program dates that have a flyer) and "Nos Messages" (latest sermons;
// the old site's four videos are shown when the app has none). Booking,
// prayer, membership, courses and sign-in go to the app's own pages.
//
// On/off (church_branding.site_live, sql/191, switched in Church logo &
// info): while off, visitors are sent to the guest page (welcome.html);
// site.html?preview=1 ("View website") always shows the site, with a
// notice saying whether it is online.
import { supabase } from './supabaseClient.js';

const A = 'https://ezrwmplohjvttwosqvrn.supabase.co/storage/v1/object/public/site-assets/vpd/';
const LANG_KEY = 'choir-hub-lang';
const NAVY = '#0B1F3A';
const GOLD = '#D4AF37';
const CREAM = '#F4E9D8';

const T = {
  fr: {
    previewOn: 'Aperçu : ce site est en ligne. Les visiteurs le voient.', previewOff: "Aperçu : ce site est hors ligne. Les visiteurs voient encore la page d'accueil invité. Mettez-le en ligne dans Logo et infos de l'église.",
    nav: [['about', 'Notre Église'], ['programmes', 'Programmes'], ['messages', 'Messages'], ['cours', 'Cours'], ['leaders', 'Leadership'], ['books', 'Livres'], ['donate', 'Dons'], ['contact', 'Contact']],
    book: 'Prendre Rendez-vous', youtube: 'YouTube', signin: 'Connexion', menu: 'Menu', planVisit: 'Planifier ma Venue',
    popKicker: 'Bienvenue', popTitle: 'BIENVENUE À LA VPD', popText: 'Nous sommes heureux de vous accueillir. Que vous soyez nouveau venu ou que vous souhaitiez devenir membre, nous serions honorés de rester en contact avec vous.',
    memberTitle: 'Devenir membre de la VPD', memberText: 'Enregistrez-vous ici pour devenir membre de la VPD Ottawa.', memberBtn: 'Devenir membre', close: 'Fermer',
    heroKicker: 'Ottawa, Canada', heroText: "Un lieu de culte, de prière, de transformation et de puissance divine au cœur d'Ottawa.", heroScript: 'La Voix de la Puissance Divine',
    heroBook: 'Prendre Rendez-Vous avec le Pasteur', heroPrayer: 'Demande de prière',
    pillars: ['Louange', 'Prière', 'Enseignement', 'Communauté', 'Transformation'],
    aboutKicker: 'Bienvenue chez vous', aboutTitle: 'Vous êtes les bienvenus ici.',
    aboutText: "Que vous découvriez la foi, cherchiez une famille spirituelle, ou souhaitiez rencontrer Dieu, la Communauté La Voix de la Puissance Divine Ottawa vous accueille avec amour. Vous n'avez pas besoin d'être parfait — venez tel que vous êtes.",
    visionKicker: 'Notre Identité', visionTitle: 'Notre Vision',
    visionText: 'La Voix de la Puissance Divine est une communauté chrétienne prophétique, évangélique et apostolique. Nous croyons en la puissance transformatrice du Saint-Esprit et nous nous engageons à servir Ottawa et le monde entier avec amour, intégrité et la Parole vivante de Notre Seigneur Jésus-Christ.',
    visionRef: 'Psaumes 29:3-9',
    vision: [['Prophétique', 'Une maison où la voix de Dieu est enseignée, discernée et proclamée avec foi.'], ['Puissance', "Un lieu où la prière, l'adoration et la foi manifestent la puissance de Dieu."], ['Transformation', 'Une communauté où les vies sont restaurées, fortifiées et transformées par Jésus-Christ.']],
    progKicker: 'Rejoignez-nous', progTitle: 'Programmes de culte', progSub: 'Tous les services ont lieu au 2244 Russell Rd, Ottawa, ON.',
    programs: [
      ['action-de-grace.png', 'Chaque dimanche', "Culte d'action de grâce", '10h30 AM', 'Venez rencontrer Dieu dans un culte de louange et d\'adoration intense.'],
      ['enseignement-2.png', 'Chaque mercredi', "Culte d'enseignement en ligne", '19h00', 'Un temps d\'enseignement approfondi de la Parole de Dieu.'],
      ['maternite-de-solutions.png', 'Chaque vendredi', 'Maternité de solutions', '18h30', 'Un culte d\'intercession où nous cherchons Dieu dans la prière, recevons des réponses et enfantons des solutions.'],
      ['devotioonn.jpeg', 'Lundi, mercredi et vendredi', 'Dévotions matinales sur Zoom', '6h00 à 6h30 AM', 'Un temps de prière et de méditation matinale pour commencer la journée dans la présence de Dieu.'],
    ],
    directions: "Obtenir l'itinéraire", contactUs: 'Nous contacter',
    upKicker: 'Annonces', upTitle: 'Programmes à venir', upSub: 'Découvrez les prochains rendez-vous de la VPD Ottawa avec leurs affiches officielles, leurs dates et les informations importantes.',
    msgKicker: 'Prédications', msgTitle: 'Nos Messages', msgSub: 'Découvrez nos prédications', msgAll: 'Voir tous les messages',
    liveKicker: 'En direct', liveTitle: 'Nous Sommes Live sur YouTube', liveSub: 'Retrouvez ici nos diffusions en direct, nos temps de louange et nos moments forts sur YouTube.', liveSoon: 'À très bientôt pour notre prochain Live…', liveBtn: 'Ouvrir la chaîne YouTube', livePage: 'Page du direct',
    galKicker: 'Galerie', galTitle: 'Revivez nos cultes en images', galSub: "Vivez l'atmosphère de louange, de prière et de fraternité à la VPD Ottawa.",
    comKicker: 'Communauté', comTitle: 'Œuvres communautaires', comTag: 'Service', comText: "L'église est appelée à être une lumière dans la communauté. À travers ses œuvres communautaires, la VPD Ottawa manifeste l'amour, le service et la compassion auprès des familles, des personnes dans le besoin et de la ville.",
    leadKicker: 'Nos pasteurs', leadTitle: 'Leadership',
    leaders: [
      ['vpd-migrated/7ca287d45_image0.jpeg', 'Pasteure Principal', 'Dr. Nana-Espérance Ngawala', "Le Dr Nana-Espérance Ngawala est la pasteure principale de la communauté La Voix de la Puissance Divine Ottawa. Femme de foi, de sagesse et de compassion, elle accompagne avec amour ceux que Dieu place sur son chemin. À travers ses enseignements et son cœur de mère, elle inspire chacun à grandir dans son intimité avec Dieu et à marcher dans une vie transformée par la présence du Saint-Esprit."],
      ['vpd-migrated/6e0273f08_image3.jpeg', 'Visionnaire', 'Pr. Francis Ngawala', "Le Prophète Francis Ngawala est le visionnaire et fondateur de la Communauté La Voix de la Puissance Divine. Passionné par Dieu et par les âmes, il enseigne la Parole avec puissance et révélation afin de conduire cette génération à une relation profonde avec Christ. À travers son ministère, des vies sont restaurées, des destinées sont réalignées et des cœurs sont transformés par la présence de Dieu."],
    ],
    teamKicker: 'Équipe', teamTitle: 'Notre Équipe', teamText: "Notre équipe se consacre activement à l'avancement du Royaume de Dieu. Elle rassemble des serviteurs et servantes dédiés qui travaillent avec passion pour servir le peuple de Dieu.", teamCaption: "Ensemble, nous œuvrons avec passion pour servir notre communauté et soutenir la vision de l'Église.",
    booksKicker: 'Publications', booksTitle: 'Nos Livres', booksSub: "Publications du Prophète Francis Ngawala — disponibles sur Amazon et à l'Église.", booksMore: "Plus de livres sont également disponibles à l'église et sur Amazon.", onAmazon: 'Sur Amazon',
    giveKicker: 'Offrandes et libéralités', giveTitle: 'Soutenir la VPD', giveSub: 'Votre générosité permet à la VPD Ottawa de continuer sa mission : prêcher l\'Évangile, soutenir les familles et impacter notre communauté.',
    interac: ['Virement Interac', "Envoyez votre don directement par virement Interac à l'adresse suivante.", "Copier l'email"],
    paypal: ['PayPal', "Donnez en toute sécurité via PayPal. Copiez l'email ou ouvrez votre application PayPal.", "Copier l'email PayPal"],
    tithely: ['Tithe.ly', 'Donnez facilement et en toute sécurité via Tithe.ly, une plateforme de don certifiée.', 'Donner via Tithe.ly'],
    cashapp: ['CashApp', 'Vous pouvez aussi soutenir la VPD Ottawa avec CashApp en utilisant le lien sécurisé ci-dessous.', 'Payer avec CashApp'],
    tax: ["Demande de formulaire d'impôts", "Vous avez besoin d'un formulaire d'impôts lié à vos dons ? Remplissez le formulaire de demande ici.", 'Demander mon formulaire'],
    copied: 'Copié !',
    visitKicker: 'Première visite', visitTitle: 'Planifiez votre Venue', visitSub: 'Nous voulons que votre première venue soit mémorable.',
    visit: [['Choisissez un culte', 'Dimanche à 10h30, Mercredi à 19h00 ou Vendredi à 18h30. Choisissez ce qui vous convient.'], ['Trouvez-nous', 'Nous sommes situés au 2244 Russell Rd, Ottawa, ON. Stationnement gratuit disponible.'], ['Venez tel que vous êtes', "Pas besoin d'être parfait. Venez simplement avec un cœur ouvert — vous serez accueilli."]],
    memKicker: 'Votre Parcours', memTitle: 'Membres & Croissance Spirituelle', memSub: "Rejoindre la VPD, c'est s'engager dans un parcours de transformation profonde.",
    memText: "Le parcours de membre vous invite à <b>Découvrir</b> l'histoire, la vision et les valeurs de notre église, à <b>Vous connecter</b> à une famille spirituelle dans l'unité et l'amour, à <b>Vous former</b> par les enseignements afin d'approfondir votre connaissance, et à <b>Servir</b> avec vos dons pour contribuer à l'œuvre de Dieu. Si vous souhaitez grandir spirituellement et vous engager pleinement dans la vie de la VPD Ottawa, alors inscrivez-vous dès maintenant.",
    memBtn: 'Inscrivez-vous à nos cours', by: 'Dispensé par Pr Francis Ngawala', enroll: 'Inscrivez-vous maintenant',
    courses: [
      ['mariage-couple.jpg', 'Préparation au mariage et à la vie de couple', 'Un parcours biblique et pratique pour accompagner les fiancés et les couples dans la communication, la vision commune, la gestion des responsabilités et la construction d’un foyer solide devant Dieu.'],
      ['combat-spirituel.jpg', 'Académie du combat spirituel', 'Une formation destinée à équiper les croyants dans la prière, le discernement, l’autorité spirituelle, la délivrance et la discipline nécessaire pour marcher victorieusement avec Dieu.'],
      ['ecole-membres.jpg', 'École de membres', 'Un parcours pour découvrir l’histoire, la vision, les valeurs, la famille spirituelle et le service à la VPD Ottawa afin de s’engager pleinement dans la vie de l’église.'],
    ],
    contactKicker: 'Nous Rejoindre', contactTitle: 'Contact & Demande de Prière', hoursTitle: 'Horaires de Culte',
    hours: [['Dimanche', '10:30 AM'], ['Mercredi', '7:00 PM'], ['Vendredi', '6:30 PM']],
    reqTitle: 'Contact et requêtes', reqText: 'Partagez votre demande avec nous. Nous prierons avec vous.', reqPrayer: 'Faire une demande de prière', reqBook: 'Prendre rendez-vous avec le pasteur',
    footText: 'La Voix de la Puissance Divine — Une communauté chrétienne prophétique, évangélique et apostolique à Ottawa.',
    footNav: 'Navigation', footContact: 'Contact', footHours: 'Horaires', scan: 'Scannez pour visiter le site',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. Tous droits réservés.',
  },
  en: {
    previewOn: 'Preview: this website is online. Visitors see it.', previewOff: 'Preview: this website is offline. Visitors still see the guest page. Turn it on in Church logo & info.',
    nav: [['about', 'Our Church'], ['programmes', 'Services'], ['messages', 'Messages'], ['cours', 'Courses'], ['leaders', 'Leadership'], ['books', 'Books'], ['donate', 'Give'], ['contact', 'Contact']],
    book: 'Book a Meeting', youtube: 'YouTube', signin: 'Sign in', menu: 'Menu', planVisit: 'Plan My Visit',
    popKicker: 'Welcome', popTitle: 'WELCOME TO VPD', popText: 'We are glad to welcome you. Whether you are new or would like to become a member, we would be honoured to stay in touch with you.',
    memberTitle: 'Become a VPD member', memberText: 'Register here to become a member of VPD Ottawa.', memberBtn: 'Become a member', close: 'Close',
    heroKicker: 'Ottawa, Canada', heroText: 'A place of worship, prayer, transformation and divine power in the heart of Ottawa.', heroScript: 'The Voice of Divine Power',
    heroBook: 'Book a Meeting with the Pastor', heroPrayer: 'Prayer Request',
    pillars: ['Worship', 'Prayer', 'Teaching', 'Community', 'Transformation'],
    aboutKicker: 'Welcome home', aboutTitle: 'You are welcome here.',
    aboutText: 'Whether you are discovering faith, looking for a spiritual family, or longing to meet God, the Communauté La Voix de la Puissance Divine Ottawa welcomes you with love. You do not need to be perfect — come as you are.',
    visionKicker: 'Who We Are', visionTitle: 'Our Vision',
    visionText: 'La Voix de la Puissance Divine (The Voice of Divine Power) is a prophetic, evangelical and apostolic Christian community. We believe in the transforming power of the Holy Spirit, and we are committed to serving Ottawa and the whole world with love, integrity and the living Word of our Lord Jesus Christ.',
    visionRef: 'Psalm 29:3-9',
    vision: [['Prophetic', "A house where God's voice is taught, discerned and proclaimed with faith."], ['Power', "A place where prayer, worship and faith reveal God's power."], ['Transformation', 'A community where lives are restored, strengthened and transformed by Jesus Christ.']],
    progKicker: 'Join us', progTitle: 'Worship Services', progSub: 'All services take place at 2244 Russell Rd, Ottawa, ON.',
    programs: [
      ['action-de-grace.png', 'Every Sunday', 'Thanksgiving Service', '10:30 AM', 'Come and meet God in a service of intense praise and worship.'],
      ['enseignement-2.png', 'Every Wednesday', 'Online Teaching Service', '7:00 PM', 'A time of in-depth teaching of the Word of God.'],
      ['maternite-de-solutions.png', 'Every Friday', 'Maternité de solutions (Birthing Solutions)', '6:30 PM', 'An intercession service where we seek God in prayer, receive answers and give birth to solutions.'],
      ['devotioonn.jpeg', 'Monday, Wednesday and Friday', 'Morning Devotions on Zoom', '6:00 to 6:30 AM', 'A time of morning prayer and meditation to start the day in the presence of God.'],
    ],
    directions: 'Get directions', contactUs: 'Contact us',
    upKicker: 'Announcements', upTitle: 'Upcoming Programs', upSub: 'Discover the next VPD Ottawa gatherings with their official posters, dates and important information.',
    msgKicker: 'Preaching', msgTitle: 'Our Messages', msgSub: 'Discover our sermons', msgAll: 'See all messages',
    liveKicker: 'Live', liveTitle: 'We Are Live on YouTube', liveSub: 'Find our live broadcasts, times of worship and highlights on YouTube.', liveSoon: 'See you soon for our next Live…', liveBtn: 'Open the YouTube channel', livePage: 'Live page',
    galKicker: 'Gallery', galTitle: 'Relive our services in pictures', galSub: 'Experience the atmosphere of worship, prayer and fellowship at VPD Ottawa.',
    comKicker: 'Community', comTitle: 'Community Outreach', comTag: 'Service', comText: 'The church is called to be a light in the community. Through its community outreach, VPD Ottawa shows love, service and compassion to families, to people in need and to the city.',
    leadKicker: 'Our pastors', leadTitle: 'Leadership',
    leaders: [
      ['vpd-migrated/7ca287d45_image0.jpeg', 'Senior Pastor', 'Dr. Nana-Espérance Ngawala', 'Dr. Nana-Espérance Ngawala is the senior pastor of the community La Voix de la Puissance Divine Ottawa. A woman of faith, wisdom and compassion, she lovingly walks alongside those God places on her path. Through her teaching and her mother\'s heart, she inspires everyone to grow in intimacy with God and to walk in a life transformed by the presence of the Holy Spirit.'],
      ['vpd-migrated/6e0273f08_image3.jpeg', 'Visionary', 'Pr. Francis Ngawala', 'Prophet Francis Ngawala is the visionary and founder of the Communauté La Voix de la Puissance Divine. Passionate about God and about souls, he teaches the Word with power and revelation to lead this generation into a deep relationship with Christ. Through his ministry, lives are restored, destinies are realigned and hearts are transformed by the presence of God.'],
    ],
    teamKicker: 'Team', teamTitle: 'Our Team', teamText: "Our team is actively dedicated to advancing God's Kingdom. It brings together devoted servants who work with passion to serve God's people.", teamCaption: "Together, we work with passion to serve our community and support the Church's vision.",
    booksKicker: 'Publications', booksTitle: 'Our Books', booksSub: 'Books by Prophet Francis Ngawala — available on Amazon and at the church.', booksMore: 'More books are also available at the church and on Amazon.', onAmazon: 'On Amazon',
    giveKicker: 'Offerings and giving', giveTitle: 'Support VPD', giveSub: 'Your generosity allows VPD Ottawa to continue its mission: preaching the Gospel, supporting families and making an impact in our community.',
    interac: ['Interac e-Transfer', 'Send your gift directly by Interac e-Transfer to the following address.', 'Copy email'],
    paypal: ['PayPal', 'Give securely through PayPal. Copy the email or open your PayPal app.', 'Copy PayPal email'],
    tithely: ['Tithe.ly', 'Give easily and securely through Tithe.ly, a certified giving platform.', 'Give with Tithe.ly'],
    cashapp: ['CashApp', 'You can also support VPD Ottawa with CashApp using the secure link below.', 'Pay with CashApp'],
    tax: ['Tax receipt request', 'Need a tax receipt for your donations? Fill in the request form here.', 'Request my receipt'],
    copied: 'Copied!',
    visitKicker: 'First visit', visitTitle: 'Plan Your Visit', visitSub: 'We want your first visit to be memorable.',
    visit: [['Choose a service', 'Sunday at 10:30 AM, Wednesday at 7:00 PM or Friday at 6:30 PM. Choose what suits you.'], ['Find us', 'We are located at 2244 Russell Rd, Ottawa, ON. Free parking available.'], ['Come as you are', 'No need to be perfect. Just come with an open heart — you will be welcomed.']],
    memKicker: 'Your Journey', memTitle: 'Membership & Spiritual Growth', memSub: 'Joining VPD means committing to a journey of deep transformation.',
    memText: 'The membership journey invites you to <b>Discover</b> the history, vision and values of our church, to <b>Connect</b> with a spiritual family in unity and love, to <b>Grow</b> through teaching that deepens your knowledge, and to <b>Serve</b> with your gifts to contribute to God\'s work. If you want to grow spiritually and commit fully to the life of VPD Ottawa, sign up now.',
    memBtn: 'Sign up for our courses', by: 'Taught by Pr Francis Ngawala', enroll: 'Sign up now',
    courses: [
      ['mariage-couple.jpg', 'Marriage and Couple Life Preparation', 'A biblical and practical course for engaged and married couples on communication, a shared vision, managing responsibilities and building a strong home before God.'],
      ['combat-spirituel.jpg', 'Spiritual Warfare Academy', 'Training to equip believers in prayer, discernment, spiritual authority, deliverance and the discipline needed to walk victoriously with God.'],
      ['ecole-membres.jpg', 'Membership School', 'A course to discover the history, vision, values, spiritual family and service at VPD Ottawa, so you can commit fully to the life of the church.'],
    ],
    contactKicker: 'Join Us', contactTitle: 'Contact & Prayer Requests', hoursTitle: 'Service Times',
    hours: [['Sunday', '10:30 AM'], ['Wednesday', '7:00 PM'], ['Friday', '6:30 PM']],
    reqTitle: 'Contact and requests', reqText: 'Share your request with us. We will pray with you.', reqPrayer: 'Send a prayer request', reqBook: 'Book a meeting with the pastor',
    footText: 'La Voix de la Puissance Divine — A prophetic, evangelical and apostolic Christian community in Ottawa.',
    footNav: 'Navigation', footContact: 'Contact', footHours: 'Hours', scan: 'Scan to visit the site',
    rights: '© {year} Église VPD — La Voix de la Puissance Divine. All rights reserved.',
  },
};

const LINKS = {
  booking: 'booking.html', prayer: 'prayer.html', register: 'register.html', join: 'index.html?join=1', signin: 'index.html?signin=1', live: 'live.html',
  youtube: 'https://www.youtube.com/@VpdOttawa', streams: 'https://www.youtube.com/@VpdOttawa/streams', ytLive: 'https://www.youtube.com/@VpdOttawa/live',
  maps: 'https://maps.google.com/?q=2244+Russell+Rd+Ottawa', tel: 'tel:6133029093', email: 'mailto:vpdottawa@gmail.com',
  tithely: 'https://tithe.ly/give_new/www/#/tithely/give-one-time/6994380', cashapp: 'https://cash.app/$ngawalafrancis',
  tax: 'https://forms.office.com/pages/responsepage.aspx?id=ixzG9n4XpEG7yRg5sTh4FxS9UOb6HbFGsWGPXrC8Dg1UNjM5TFBWWThMVFRSVUQ4Rks4TkQ5MkhJUS4u&origin=lprLink&route=shorturl',
  facebook: 'https://facebook.com/VPDottawa', instagram: 'https://www.instagram.com/vpdottawa/', tiktok: 'https://www.tiktok.com/@vpdottawa',
};
const BOOKS = [
  ['vpd-migrated/466345a30_identifiervaincre.jpg', 'Identifier et vaincre les autels sataniques de nos familles', 'https://www.amazon.ca/Identifier-vaincre-autels-sataniques-familles/dp/2955810355'],
  ['vpd-migrated/e1004c38b_22enemisdevotregrandeur.jpg', '22 Ennemis de votre grandeur', 'https://www.amazon.ca/-/fr/Ennemis-votre-grandeur-Francis-Ngawala/dp/2955810339'],
  ['vpd-migrated/74e13ec41_clespourreussirsonmariage.jpg', 'Clés pour réussir son mariage', 'https://www.amazon.ca/Cl%C3%A9s-pour-r%C3%A9ussir-son-mariage/dp/B0GLYJG9GL'],
  ['vpd-migrated/91871386b_vaincrenlesattaques.jpg', 'Vaincre les attaques sataniques dans les rêves', 'https://www.amazon.ca/Vaincre-attaques-sataniques-dans-r%C3%AAves/dp/B08L8ZB6P3'],
];
const GALLERY = ['vpd-migrated/b9eba442f_WhatsAppImage2026-05-14at0842181.jpeg', 'vpd-migrated/966063a77_acc.jpg', 'vpd-migrated/9d06f2f64_2.jpg', 'vpd-migrated/4991ab62c_4.jpg', 'vpd-migrated/280cee2f2_5.jpg', 'vpd-migrated/ac777917e_6.jpg', 'vpd-migrated/5abcc47f6_7.jpg'];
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
let portal = null;
let menuOpen = false;
const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
let siteLive = null; // from church_branding.site_live

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ytId = (url) => (String(url || '').match(/(?:youtu\.be\/|v=|embed\/|live\/|shorts\/)([\w-]{11})/) || [])[1] || null;
const tx = () => T[lang];
const ext = 'target="_blank" rel="noopener"';
const btnGold = `inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full font-semibold text-[15px] text-[${NAVY}] bg-[${GOLD}] hover:brightness-105`;
const btnLine = 'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full font-semibold text-[15px] border border-current';

function kicker(text, light) {
  return `<p class="m-0 text-xs font-semibold tracking-[.3em] uppercase ${light ? 'text-[#E8CF7A]' : 'text-[#B8912A]'}">${esc(text)}</p>`;
}
function title(text, light, extra = '') {
  return `<h2 class="m-0 font-display text-[34px] sm:text-[44px] leading-tight ${light ? 'text-white' : `text-[${NAVY}]`} ${extra}">${esc(text)}</h2>`;
}
const cream = (id, inner) => `<section id="${id}" class="scroll-mt-20 bg-[${CREAM}] px-5 py-16 sm:py-24"><div class="max-w-6xl mx-auto">${inner}</div></section>`;
const navy = (id, inner) => `<section id="${id}" class="scroll-mt-20 px-5 py-16 sm:py-24 text-white" style="background:linear-gradient(135deg,#13294B 0%,${NAVY} 100%)"><div class="max-w-6xl mx-auto">${inner}</div></section>`;
const head = (k, ti, sub, light) => `<div class="text-center max-w-3xl mx-auto flex flex-col gap-3 mb-10">${kicker(k, light)}${title(ti, light)}${sub ? `<p class="m-0 text-[16px] leading-relaxed ${light ? 'text-[#C9D2E3]' : 'text-[#4B5563]'}">${esc(sub)}</p>` : ''}</div>`;

function header() {
  const t = tx();
  return `<header class="fixed top-0 inset-x-0 z-40 backdrop-blur bg-[${NAVY}]/90 border-b border-white/10">
    <div class="max-w-7xl mx-auto px-4 h-16 flex items-center gap-3">
      <a href="#top" class="shrink-0"><img src="${A}vpd-logo-new.png" alt="Communauté La Voix de la Puissance Divine Ottawa" class="h-11 w-auto"></a>
      <nav class="hidden xl:flex items-center gap-1 mx-auto" aria-label="${esc(t.menu)}">
        ${t.nav.map(([id, label]) => `<a href="#${id}" class="px-2.5 h-10 flex items-center whitespace-nowrap text-[14px] font-medium text-white/85 hover:text-[${GOLD}]">${esc(label)}</a>`).join('')}
      </nav>
      <div class="ml-auto xl:ml-0 flex items-center gap-2">
        <div class="flex rounded-full border border-white/20 p-0.5 text-xs font-bold" role="group" aria-label="Langue / Language">
          ${['en', 'fr'].map((l) => `<button type="button" data-lang="${l}" aria-pressed="${l === lang}" class="h-8 min-w-[36px] px-2 rounded-full ${l === lang ? `bg-[${GOLD}] text-[${NAVY}]` : 'text-white/80'}">${l.toUpperCase()}</button>`).join('')}
        </div>
        <a href="${LINKS.booking}" class="hidden sm:inline-flex h-10 px-4 rounded-full items-center whitespace-nowrap text-[13px] font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(t.book)}</a>
        <a href="${LINKS.youtube}" ${ext} class="hidden md:inline-flex xl:hidden 2xl:inline-flex h-10 px-4 rounded-full items-center text-[13px] font-semibold text-white border border-white/25">${esc(t.youtube)}</a>
        <a href="${LINKS.signin}" class="hidden md:inline-flex h-10 px-4 whitespace-nowrap rounded-full items-center text-[13px] font-semibold text-white border border-white/25">${esc(t.signin)}</a>
        <button type="button" data-action="menu" aria-expanded="${menuOpen}" aria-controls="site-menu" class="xl:hidden h-10 w-10 rounded-full border border-white/25 text-white flex items-center justify-center" aria-label="${esc(t.menu)}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
    </div>
    ${menuOpen ? `<nav id="site-menu" class="xl:hidden border-t border-white/10 bg-[${NAVY}] px-4 pb-4 flex flex-col">
      ${t.nav.map(([id, label]) => `<a href="#${id}" data-close-menu class="h-12 flex items-center text-white border-b border-white/10">${esc(label)}</a>`).join('')}
      <div class="flex flex-wrap gap-2 pt-3">
        <a href="${LINKS.booking}" class="${btnGold}">${esc(t.book)}</a>
        <a href="${LINKS.youtube}" ${ext} class="${btnLine} text-white">${esc(t.youtube)}</a>
        <a href="${LINKS.signin}" class="${btnLine} text-white">${esc(t.signin)}</a>
      </div>
    </nav>` : ''}
  </header>`;
}

function hero() {
  const t = tx();
  return `<section id="top" class="relative min-h-[100svh] flex items-center justify-center text-center overflow-hidden px-5 pt-24 pb-16 bg-[${NAVY}]">
    <img src="${A}vpd-migrated/966063a77_acc.jpg" alt="" class="absolute inset-0 w-full h-full object-cover opacity-30">
    <span class="absolute inset-0" style="background:linear-gradient(180deg,rgba(11,31,58,.75) 0%,rgba(11,31,58,.92) 100%)"></span>
    <div class="relative max-w-3xl flex flex-col items-center gap-6">
      <p class="m-0 flex items-center gap-3 text-xs font-semibold tracking-[.35em] uppercase text-[#E8CF7A]"><span class="w-10 h-px bg-current"></span>${esc(t.heroKicker)}<span class="w-10 h-px bg-current"></span></p>
      <img src="${A}vpd-logo-new.png" alt="Communauté La Voix de la Puissance Divine Ottawa" class="w-[260px] sm:w-[360px] h-auto">
      <p class="m-0 text-[18px] sm:text-[22px] leading-relaxed text-white/90">${esc(t.heroText)}</p>
      <p class="m-0 font-script text-[30px] sm:text-[38px] text-[${GOLD}]">${esc(t.heroScript)}</p>
      <div class="flex flex-wrap justify-center gap-3">
        <a href="${LINKS.booking}" class="${btnGold}">${esc(t.heroBook)}</a>
        <a href="${LINKS.prayer}" class="${btnLine} text-white">${esc(t.heroPrayer)}</a>
      </div>
      <ul class="list-none m-0 p-0 flex flex-wrap justify-center gap-x-6 gap-y-2 pt-6 text-sm text-white/70">
        ${t.pillars.map((p) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-[${GOLD}]"></span>${esc(p)}</li>`).join('')}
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
  const t = tx();
  return cream('about', `<div class="grid lg:grid-cols-2 gap-10 items-center">
    <div class="flex flex-col gap-5">${kicker(t.aboutKicker)}${title(t.aboutTitle)}<p class="m-0 text-[17px] leading-relaxed text-[#374151]">${esc(t.aboutText)}</p></div>
    <img src="${A}vpd-migrated/6c7a52842_WhatsAppImage2026-05-14at084225.jpeg" alt="VPD Ottawa" loading="lazy" class="w-full aspect-[4/3] object-cover rounded-3xl shadow-lg">
  </div><div class="mt-10">${memberCard()}</div>`);
}

function vision() {
  const t = tx();
  return navy('vision', `${head(t.visionKicker, t.visionTitle, t.visionText, true)}
    <p class="text-center -mt-4 mb-10 font-script text-[26px] text-[${GOLD}]">${esc(t.visionRef)}</p>
    <div class="grid md:grid-cols-3 gap-5">${t.vision.map(([h, p]) => `<div class="rounded-3xl p-7 border border-white/10 bg-white/5 text-center"><h3 class="m-0 font-display text-[24px] text-[${GOLD}]">${esc(h)}</h3><p class="m-0 mt-3 text-white/80 leading-relaxed">${esc(p)}</p></div>`).join('')}</div>`);
}

function programmes() {
  const t = tx();
  return cream('programmes', `${head(t.progKicker, t.progTitle, t.progSub)}
    <div class="grid sm:grid-cols-2 gap-6">${t.programs.map(([img, when, name, time, desc]) => `<article class="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
      <img src="${A}vpd-new/${img}" alt="${esc(name)}" loading="lazy" class="w-full aspect-[16/10] object-cover">
      <div class="p-6 flex flex-col gap-2"><p class="m-0 text-sm font-semibold text-[#B8912A]">${esc(when)}</p><h3 class="m-0 font-display text-[24px] text-[${NAVY}]">${esc(name)}</h3><p class="m-0 text-[18px] font-bold text-[${NAVY}]">${esc(time)}</p><p class="m-0 text-[#4B5563] leading-relaxed">${esc(desc)}</p></div>
    </article>`).join('')}</div>
    <div class="flex flex-wrap justify-center gap-3 mt-10"><a href="${LINKS.maps}" ${ext} class="${btnGold}">${esc(t.directions)}</a><a href="#contact" class="${btnLine} text-[${NAVY}]">${esc(t.contactUs)}</a></div>`);
}

// Upcoming program dates with a flyer, from the app (public-portal).
function upcoming() {
  const t = tx();
  const list = (portal?.program || []).filter((p) => p.flyer_url).slice(0, 6);
  if (!list.length) return '';
  const fmt = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { weekday: 'long', day: 'numeric', month: 'long' });
  return cream('annonces', `${head(t.upKicker, t.upTitle, t.upSub)}
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">${list.map((p) => `<article class="bg-white rounded-3xl overflow-hidden shadow-sm">
      <a href="${esc(p.flyer_url)}" ${ext}><img src="${esc(p.flyer_url)}" alt="${esc(p.title)}" loading="lazy" class="w-full aspect-[4/5] object-cover"></a>
      <div class="p-5"><p class="m-0 text-sm font-semibold text-[#B8912A] first-letter:uppercase">${esc(fmt(p.date))}</p><h3 class="m-0 mt-1 font-display text-[20px] text-[${NAVY}]">${esc(p.title)}</h3>${p.description ? `<p class="m-0 mt-2 text-sm text-[#4B5563]">${esc(p.description)}</p>` : ''}</div>
    </article>`).join('')}</div>`);
}

function messages() {
  const t = tx();
  const fromApp = (portal?.sermons || []).filter((s) => ytId(s.video_url)).slice(0, 4);
  const list = fromApp.length ? fromApp : FALLBACK_MESSAGES;
  return navy('messages', `${head(t.msgKicker, t.msgTitle, t.msgSub, true)}
    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">${list.map((s) => `<a href="${esc(s.video_url)}" ${ext} class="group rounded-2xl overflow-hidden bg-white/5 border border-white/10 flex flex-col">
      <span class="relative block aspect-video bg-black/40"><img src="https://i.ytimg.com/vi/${ytId(s.video_url)}/hqdefault.jpg" alt="" loading="lazy" class="w-full h-full object-cover group-hover:opacity-90"><span class="absolute inset-0 flex items-center justify-center"><span class="w-14 h-14 rounded-full bg-[${GOLD}] text-[${NAVY}] flex items-center justify-center"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span></span></span>
      <span class="p-4 flex flex-col gap-1"><span class="font-semibold leading-snug">${esc(s.title)}</span><span class="text-sm text-white/60">${esc(s.preacher || '')}</span></span>
    </a>`).join('')}</div>
    <div class="text-center mt-10"><a href="${LINKS.streams}" ${ext} class="${btnGold}">${esc(t.msgAll)}</a></div>`);
}

function live() {
  const t = tx();
  return cream('live', `${head(t.liveKicker, t.liveTitle, t.liveSub)}
    <a href="${LINKS.ytLive}" ${ext} class="relative block max-w-4xl mx-auto rounded-3xl overflow-hidden shadow-lg">
      <img src="${A}vpd-live-slideshow/live-slide-02.jpeg" alt="" loading="lazy" class="w-full aspect-video object-cover">
      <span class="absolute inset-x-0 bottom-0 p-5 text-white text-lg font-semibold" style="background:linear-gradient(transparent,rgba(11,31,58,.9))">${esc(t.liveSoon)}</span>
    </a>
    <div class="flex flex-wrap justify-center gap-3 mt-8"><a href="${LINKS.ytLive}" ${ext} class="${btnGold}">${esc(t.liveBtn)}</a><a href="${LINKS.live}" class="${btnLine} text-[${NAVY}]">${esc(t.livePage)}</a></div>`);
}

function gallery() {
  const t = tx();
  return navy('gallery', `${head(t.galKicker, t.galTitle, t.galSub, true)}
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">${GALLERY.map((g, i) => `<img src="${A}${g}" alt="VPD Ottawa" loading="lazy" class="w-full h-full object-cover rounded-2xl ${i === 0 ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'}">`).join('')}</div>`);
}

function community() {
  const t = tx();
  return navy('oeuvres', `<div class="grid lg:grid-cols-2 gap-10 items-center">
    <img src="${A}vpd-community/community-02.jpeg" alt="VPD Ottawa" loading="lazy" class="w-full aspect-[4/3] object-cover rounded-3xl">
    <div class="flex flex-col gap-4">${kicker(t.comKicker, true)}${title(t.comTitle, true)}<p class="m-0 font-script text-[28px] text-[${GOLD}]">${esc(t.comTag)}</p><p class="m-0 text-[17px] leading-relaxed text-white/85">${esc(t.comText)}</p></div>
  </div>`);
}

function leaders() {
  const t = tx();
  return cream('leaders', `${head(t.leadKicker, t.leadTitle, '')}
    <div class="grid md:grid-cols-2 gap-8">${t.leaders.map(([img, role, name, bio]) => `<article class="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
      <img src="${A}${img}" alt="${esc(name)}" loading="lazy" class="w-full aspect-[4/5] object-cover object-top">
      <div class="p-7 flex flex-col gap-2"><p class="m-0 text-sm font-semibold text-[#B8912A]">${esc(role)}</p><h3 class="m-0 font-display text-[26px] text-[${NAVY}]">${esc(name)}</h3><p class="m-0 text-[#4B5563] leading-relaxed">${esc(bio)}</p></div>
    </article>`).join('')}</div>`);
}

function team() {
  const t = tx();
  return navy('team', `${head(t.teamKicker, t.teamTitle, t.teamText, true)}
    <figure class="m-0 max-w-5xl mx-auto"><img src="${A}vpd-migrated/e5e99c92f_55.jpeg" alt="${esc(t.teamTitle)}" loading="lazy" class="w-full rounded-3xl object-cover"><figcaption class="text-center mt-4 text-white/75">${esc(t.teamCaption)}</figcaption></figure>`);
}

function books() {
  const t = tx();
  return cream('books', `${head(t.booksKicker, t.booksTitle, t.booksSub)}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-6">${BOOKS.map(([img, name, url]) => `<article class="flex flex-col gap-3 items-center text-center">
      <img src="${A}${img}" alt="${esc(name)}" loading="lazy" class="w-full max-w-[220px] aspect-[2/3] object-cover rounded-xl shadow-lg">
      <p class="m-0 font-semibold text-[${NAVY}] text-sm">${esc(name)}</p>
      <a href="${url}" ${ext} class="inline-flex h-10 px-4 rounded-full items-center text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(t.onAmazon)}</a>
    </article>`).join('')}</div>
    <p class="text-center mt-8 text-[#4B5563]">✦ ${esc(t.booksMore)}</p>`);
}

function donate() {
  const t = tx();
  const card = ([h, p, b], action) => `<div class="rounded-3xl p-6 border border-white/10 bg-white/5 flex flex-col gap-3"><h3 class="m-0 font-display text-[22px] text-[${GOLD}]">${esc(h)}</h3><p class="m-0 text-white/80 text-[15px] leading-relaxed flex-1">${esc(p)}</p>${action(b)}</div>`;
  const copy = (email) => (b) => `<p class="m-0 font-semibold break-all">${esc(email)}</p><button type="button" data-copy="${esc(email)}" class="self-start h-10 px-4 rounded-full text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(b)}</button>`;
  const link = (url) => (b) => `<a href="${url}" ${ext} class="self-start h-10 px-4 rounded-full inline-flex items-center text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(b)}</a>`;
  return navy('donate', `${head(t.giveKicker, t.giveTitle, t.giveSub, true)}
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      ${card(t.interac, copy('vpdottawa@outlook.com'))}
      ${card(t.paypal, copy('vpdottawa@gmail.com'))}
      ${card(t.tithely, link(LINKS.tithely))}
      ${card(t.cashapp, link(LINKS.cashapp))}
      ${card(t.tax, link(LINKS.tax))}
    </div>`);
}

function visit() {
  const t = tx();
  return cream('visit', `${head(t.visitKicker, t.visitTitle, t.visitSub)}
    <div class="grid md:grid-cols-3 gap-6">${t.visit.map(([h, p], i) => `<div class="bg-white rounded-3xl p-7 shadow-sm flex flex-col gap-3"><span class="w-10 h-10 rounded-full bg-[${NAVY}] text-[${GOLD}] font-bold flex items-center justify-center">${i + 1}</span><h3 class="m-0 font-display text-[22px] text-[${NAVY}]">${esc(h)}</h3><p class="m-0 text-[#4B5563] leading-relaxed">${esc(p)}</p></div>`).join('')}</div>
    <div class="text-center mt-10"><a href="${LINKS.booking}" class="${btnGold}">${esc(t.planVisit)}</a></div>`);
}

function courses() {
  const t = tx();
  return navy('cours', `${head(t.memKicker, t.memTitle, t.memSub, true)}
    <p class="max-w-3xl mx-auto -mt-4 mb-8 text-center text-white/85 leading-relaxed">${t.memText}</p>
    <div class="text-center mb-10"><a href="${LINKS.join}" class="${btnGold}">${esc(t.memBtn)}</a></div>
    <div class="grid md:grid-cols-3 gap-6">${t.courses.map(([img, h, p]) => `<article class="rounded-3xl overflow-hidden bg-white/5 border border-white/10 flex flex-col">
      <img src="${A}vpd-courses/${img}" alt="${esc(h)}" loading="lazy" class="w-full aspect-[16/10] object-cover">
      <div class="p-6 flex flex-col gap-2 flex-1"><h3 class="m-0 font-display text-[21px] text-white">${esc(h)}</h3><p class="m-0 text-sm text-[#E8CF7A]">${esc(t.by)}</p><p class="m-0 text-white/80 text-[15px] leading-relaxed flex-1">${esc(p)}</p>
      <a href="${LINKS.join}" class="self-start mt-2 h-10 px-4 rounded-full inline-flex items-center text-sm font-semibold text-[${NAVY}] bg-[${GOLD}]">${esc(t.enroll)}</a></div>
    </article>`).join('')}</div>`);
}

function contact() {
  const t = tx();
  const row = (href, label, out) => `<a href="${href}" ${out ? ext : ''} class="flex items-center gap-3 text-[${NAVY}] font-semibold hover:underline">${label}</a>`;
  return cream('contact', `${head(t.contactKicker, t.contactTitle, '')}
    <div class="grid lg:grid-cols-2 gap-8">
      <div class="bg-white rounded-3xl p-7 shadow-sm flex flex-col gap-4">
        ${row(LINKS.maps, '📍 2244 Russell Rd, Ottawa, ON', true)}${row(LINKS.tel, '📞 613-302-9093')}${row(LINKS.email, '✉️ vpdottawa@gmail.com')}
        <h3 class="m-0 mt-2 font-display text-[22px] text-[${NAVY}]">${esc(t.hoursTitle)}</h3>
        <dl class="m-0 grid grid-cols-2 gap-y-2">${t.hours.map(([d, h]) => `<dt class="text-[#4B5563]">${esc(d)}</dt><dd class="m-0 font-semibold text-[${NAVY}] text-right">${esc(h)}</dd>`).join('')}</dl>
        <iframe title="Carte / Map" src="https://maps.google.com/maps?q=2244+Russell+Rd,+Ottawa,+ON&amp;output=embed" class="w-full h-64 rounded-2xl border-0 mt-2" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
      <div class="rounded-3xl p-7 text-white flex flex-col gap-4 justify-center" style="background:linear-gradient(135deg,#13294B 0%,${NAVY} 100%)">
        <h3 class="m-0 font-display text-[28px]">${esc(t.reqTitle)}</h3><p class="m-0 text-white/80">${esc(t.reqText)}</p>
        <div class="flex flex-wrap gap-3"><a href="${LINKS.prayer}" class="${btnGold}">${esc(t.reqPrayer)}</a><a href="${LINKS.booking}" class="${btnLine} text-white">${esc(t.reqBook)}</a></div>
      </div>
    </div>`);
}

function footer() {
  const t = tx();
  const social = [['Facebook', LINKS.facebook], ['YouTube', LINKS.youtube], ['Instagram', LINKS.instagram], ['TikTok', LINKS.tiktok]];
  return `<footer class="bg-[#071428] text-white/80 px-5 pt-14 pb-8">
    <div class="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
      <div class="flex flex-col gap-4"><img src="${A}vpd-logo-new.png" alt="Communauté La Voix de la Puissance Divine Ottawa" class="w-48 h-auto"><p class="m-0 text-sm leading-relaxed">${esc(t.footText)}</p>
        <div class="flex flex-wrap gap-2">${social.map(([n, u]) => `<a href="${u}" ${ext} class="h-9 px-3 rounded-full border border-white/20 inline-flex items-center text-xs font-semibold hover:text-[${GOLD}]">${n}</a>`).join('')}</div></div>
      <div><h4 class="m-0 mb-3 text-white font-semibold">${esc(t.footNav)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm">${t.nav.map(([id, l]) => `<li><a href="#${id}" class="hover:text-[${GOLD}]">${esc(l)}</a></li>`).join('')}</ul></div>
      <div><h4 class="m-0 mb-3 text-white font-semibold">${esc(t.footContact)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm"><li><a href="${LINKS.maps}" ${ext}>2244 Russell Rd, Ottawa, ON</a></li><li><a href="${LINKS.tel}">613-302-9093</a></li><li><a href="${LINKS.email}">vpdottawa@gmail.com</a></li></ul>
        <h4 class="m-0 mt-5 mb-3 text-white font-semibold">${esc(t.footHours)}</h4><ul class="list-none m-0 p-0 grid gap-1.5 text-sm">${t.hours.map(([d, h]) => `<li>${esc(d)} · ${esc(h)}</li>`).join('')}</ul></div>
      <div class="flex flex-col items-start gap-2"><img src="${A}vpd-qr-code.png" alt="QR code" class="w-28 h-28 bg-white p-2 rounded-xl"><p class="m-0 text-xs">${esc(t.scan)}</p></div>
    </div>
    <p class="max-w-6xl mx-auto mt-10 pt-6 border-t border-white/10 text-xs text-white/50 flex flex-wrap justify-between gap-2"><span>${esc(t.rights.replace('{year}', String(new Date().getFullYear())))}</span><span>Ottawa, Canada</span></p>
  </footer>`;
}

// The old site greeted first-time visitors with a "Become a member" box.
function welcomePopup() {
  const t = tx();
  let seen = false;
  try { seen = sessionStorage.getItem('vpd-site-welcome') === '1'; } catch { /* storage blocked */ }
  if (seen) return '';
  return `<div data-el="popup" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pop-title">
    <div class="relative max-w-lg w-full bg-[${CREAM}] rounded-3xl p-7 sm:p-9 text-center flex flex-col gap-4 shadow-2xl">
      <button type="button" data-action="close-popup" aria-label="${esc(t.close)}" class="absolute top-3 right-3 w-11 h-11 rounded-full bg-[${NAVY}] text-white text-xl">×</button>
      ${kicker(t.popKicker)}<h2 id="pop-title" class="m-0 font-display text-[32px] text-[${NAVY}]">${esc(t.popTitle)}</h2><p class="m-0 text-[#374151]">${esc(t.popText)}</p>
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
  root.innerHTML = header() + '<main>' + hero() + about() + vision() + programmes() + upcoming() + messages() + live() + gallery() + community() + leaders() + team() + books() + donate() + visit() + courses() + contact() + '</main>' + footer() + (PREVIEW ? '' : welcomePopup()) + previewNotice();
  root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* storage blocked */ }
    render();
  }));
  root.querySelector('[data-action="menu"]')?.addEventListener('click', () => { menuOpen = !menuOpen; render(); });
  root.querySelectorAll('[data-close-menu]').forEach((a) => a.addEventListener('click', () => { menuOpen = false; setTimeout(render, 0); }));
  root.querySelector('[data-action="close-popup"]')?.addEventListener('click', closePopup);
  root.querySelector('[data-el="popup"]')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePopup(); });
  root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = tx().copied; } catch { /* clipboard blocked */ }
  }));
}

function closePopup() {
  try { sessionStorage.setItem('vpd-site-welcome', '1'); } catch { /* storage blocked */ }
  document.querySelector('[data-el="popup"]')?.remove();
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopup(); });
// Show the site at once when it is known to be online (or previewed);
// otherwise wait for the switch so visitors aren't shown it by mistake.
let cachedLive = null;
try { cachedLive = localStorage.getItem('vpd-site-live'); } catch { /* storage blocked */ }
if (PREVIEW || cachedLive === '1') render();
supabase.from('church_branding').select('site_live').eq('id', true).maybeSingle()
  .then(({ data, error }) => {
    if (error) { if (!PREVIEW && cachedLive !== '1') render(); return; }
    siteLive = Boolean(data?.site_live);
    try { localStorage.setItem('vpd-site-live', siteLive ? '1' : '0'); } catch { /* storage blocked */ }
    if (!siteLive && !PREVIEW) { location.replace('welcome.html'); return; }
    render();
  }, () => { if (!PREVIEW && cachedLive !== '1') render(); });
supabase.functions.invoke('public-portal', { body: {} })
  .then(({ data }) => { if (data) { portal = data; if (PREVIEW || siteLive === true || (siteLive === null && cachedLive === '1')) render(); } })
  .catch(() => { /* the page still shows everything that doesn't come from the app */ });
