// Everything on the church website (site.html) that the church can change
// from the app (sql/192, site_content.content): text in French and
// English, photos, lists (worship services, gallery, community work,
// pastors, books, courses...), contact and giving details.
//
// DEFAULT_CONTENT is what the website shows until something is changed
// (the content of the former Base44 site www.vpdottawa.com). The saved
// content only holds what was edited and is laid over the defaults
// (mergeContent), so a new field added here later just works.
// SCHEMA drives the editor (components/siteEditorModal.js): each section,
// its fields and their kind:
//   text / long  -> { fr, en } (one line / several lines)
//   plain        -> one value for both languages (phone, email, link, title)
//   image        -> a photo URL (uploaded to the site-assets bucket)
//   images       -> a list of photo URLs (gallery, community work)
//   list         -> a list of items, each with its own fields
//   course       -> a VPD Academy course (courses.id): the website's course
//                   card then opens that course in the app (Request Access)

export const ASSETS = 'https://ezrwmplohjvttwosqvrn.supabase.co/storage/v1/object/public/site-assets/vpd/';
const A = ASSETS;
const bi = (fr, en) => ({ fr, en });

export const DEFAULT_CONTENT = {
  hero: {
    photo: `${A}vpd-migrated/966063a77_acc.jpg`,
    logo: `${A}vpd-logo-new.png`,
    text: bi("Un lieu de culte, de prière, de transformation et de puissance divine au cœur d'Ottawa.", 'A place of worship, prayer, transformation and divine power in the heart of Ottawa.'),
    script: bi('La Voix de la Puissance Divine', 'The Voice of Divine Power'),
    pillars: [bi('Louange', 'Worship'), bi('Prière', 'Prayer'), bi('Enseignement', 'Teaching'), bi('Communauté', 'Community'), bi('Transformation', 'Transformation')].map((p) => ({ name: p })),
  },
  popup: {
    show: 'yes',
    title: bi('BIENVENUE À LA VPD', 'WELCOME TO VPD'),
    text: bi('Nous sommes heureux de vous accueillir. Que vous soyez nouveau venu ou que vous souhaitiez devenir membre, nous serions honorés de rester en contact avec vous.', 'We are glad to welcome you. Whether you are new or would like to become a member, we would be honoured to stay in touch with you.'),
  },
  about: {
    title: bi('Vous êtes les bienvenus ici.', 'You are welcome here.'),
    text: bi("Que vous découvriez la foi, cherchiez une famille spirituelle, ou souhaitiez rencontrer Dieu, la Communauté La Voix de la Puissance Divine Ottawa vous accueille avec amour. Vous n'avez pas besoin d'être parfait — venez tel que vous êtes.", 'Whether you are discovering faith, looking for a spiritual family, or longing to meet God, the Communauté La Voix de la Puissance Divine Ottawa welcomes you with love. You do not need to be perfect — come as you are.'),
    photos: ['vpd-migrated/4e07195b6_WhatsAppImage2026-05-14at0842234.jpeg', 'vpd-migrated/6c7a52842_WhatsAppImage2026-05-14at084225.jpeg', 'vpd-migrated/b94b31692_WhatsAppImage2026-05-14at084227.jpeg', 'vpd-migrated/526a30ec7_WhatsAppImage2026-05-14at084228.jpeg', 'vpd-migrated/5ae83c10c_WhatsAppImage2026-05-14at0842281.jpeg', 'vpd-migrated/20463eef0_WhatsAppImage2026-05-14at0842282.jpeg', 'vpd-migrated/9030f221b_WhatsAppImage2026-05-14at0842271.jpeg', 'vpd-migrated/bb3e237ed_WhatsAppImage2026-05-14at0842272.jpeg', 'vpd-migrated/55c45e9a0_WhatsAppImage2026-05-14at084217.jpeg', 'vpd-migrated/9b49273f2_WhatsAppImage2026-05-14at084128.jpeg'].map((p) => A + p),
  },
  vision: {
    title: bi('Notre Vision', 'Our Vision'),
    text: bi('La Voix de la Puissance Divine est une communauté chrétienne prophétique, évangélique et apostolique. Nous croyons en la puissance transformatrice du Saint-Esprit et nous nous engageons à servir Ottawa et le monde entier avec amour, intégrité et la Parole vivante de Notre Seigneur Jésus-Christ.', 'La Voix de la Puissance Divine (The Voice of Divine Power) is a prophetic, evangelical and apostolic Christian community. We believe in the transforming power of the Holy Spirit, and we are committed to serving Ottawa and the whole world with love, integrity and the living Word of our Lord Jesus Christ.'),
    verse: bi('Psaumes 29:3-9', 'Psalm 29:3-9'),
    cards: [
      { title: bi('Prophétique', 'Prophetic'), text: bi('Une maison où la voix de Dieu est enseignée, discernée et proclamée avec foi.', "A house where God's voice is taught, discerned and proclaimed with faith.") },
      { title: bi('Puissance', 'Power'), text: bi("Un lieu où la prière, l'adoration et la foi manifestent la puissance de Dieu.", "A place where prayer, worship and faith reveal God's power.") },
      { title: bi('Transformation', 'Transformation'), text: bi('Une communauté où les vies sont restaurées, fortifiées et transformées par Jésus-Christ.', 'A community where lives are restored, strengthened and transformed by Jesus Christ.') },
    ],
  },
  services: {
    title: bi('Programmes de culte', 'Worship Services'),
    sub: bi('Tous les services ont lieu au 2244 Russell Rd, Ottawa, ON.', 'All services take place at 2244 Russell Rd, Ottawa, ON.'),
    items: [
      { photo: `${A}vpd-new/action-de-grace.png`, bg: '#FCF0D5', when: bi('Chaque dimanche', 'Every Sunday'), name: bi("Culte d'action de grâce", 'Thanksgiving Service'), time: bi('10h30 AM', '10:30 AM'), text: bi("Venez rencontrer Dieu dans un culte de louange et d'adoration intense.", 'Come and meet God in a service of intense praise and worship.') },
      { photo: `${A}vpd-new/enseignement-2.png`, bg: '#2A2630', when: bi('Chaque mercredi', 'Every Wednesday'), name: bi("Culte d'enseignement en ligne", 'Online Teaching Service'), time: bi('19h00', '7:00 PM'), text: bi("Un temps d'enseignement approfondi de la Parole de Dieu.", 'A time of in-depth teaching of the Word of God.') },
      { photo: `${A}vpd-new/maternite-de-solutions.png`, bg: '#0F304A', when: bi('Chaque vendredi', 'Every Friday'), name: bi('Maternité de solutions', 'Maternité de solutions (Birthing Solutions)'), time: bi('18h30', '6:30 PM'), text: bi("Un culte d'intercession où nous cherchons Dieu dans la prière, recevons des réponses et enfantons des solutions.", 'An intercession service where we seek God in prayer, receive answers and give birth to solutions.') },
      { photo: `${A}vpd-new/devotioonn.jpeg`, bg: '#FBF0D5', when: bi('Lundi, mercredi et vendredi', 'Monday, Wednesday and Friday'), name: bi('Dévotions matinales sur Zoom', 'Morning Devotions on Zoom'), time: bi('6h00 à 6h30 AM', '6:00 to 6:30 AM'), text: bi('Un temps de prière et de méditation matinale pour commencer la journée dans la présence de Dieu.', 'A time of morning prayer and meditation to start the day in the presence of God.') },
    ],
  },
  upcoming: {
    title: bi('Programmes à venir', 'Upcoming Programs'),
    sub: bi('Découvrez les prochains rendez-vous de la VPD Ottawa avec leurs affiches officielles, leurs dates et les informations importantes.', 'Discover the next VPD Ottawa gatherings with their official posters, dates and important information.'),
  },
  messages: {
    title: bi('Nos Messages', 'Our Messages'),
    sub: bi('Découvrez nos prédictions', 'Discover our sermons'),
    channel: 'https://www.youtube.com/@VpdOttawa',
  },
  live: {
    title: bi('Nous Sommes Live sur YouTube', 'We Are Live on YouTube'),
    sub: bi('Retrouvez ici nos diffusions en direct, nos temps de louange et nos moments forts sur YouTube.', 'Find our live broadcasts, times of worship and highlights on YouTube.'),
    photos: [1, 2, 3, 4].map((n) => `${A}vpd-live-slideshow/live-slide-0${n}.jpeg`),
    soon: bi('À très bientôt pour notre prochain Live…', 'See you very soon for our next live service...'),
  },
  gallery: {
    title: bi('Revivez nos cultes en images', 'Relive our services in pictures'),
    sub: bi("Vivez l'atmosphère de louange, de prière et de fraternité à la VPD Ottawa.", 'Experience the atmosphere of worship, prayer and fellowship at VPD Ottawa.'),
    photos: ['vpd-migrated/b858a40dd_WhatsAppImage2026-05-14at084218.jpeg', 'vpd-migrated/b9eba442f_WhatsAppImage2026-05-14at0842181.jpeg', 'vpd-migrated/7baa4edbd_WhatsAppImage2026-05-14at084219.jpeg', 'vpd-migrated/556a555f8_WhatsAppImage2026-05-14at084223.jpeg', 'vpd-migrated/4c97591aa_WhatsAppImage2026-05-14at0842231.jpeg', 'vpd-migrated/a199f0c82_WhatsAppImage2026-05-14at0842232.jpeg', 'vpd-migrated/95a9b5440_WhatsAppImage2026-05-14at0842233.jpeg', 'vpd-migrated/18a16377a_WhatsAppImage2026-05-14at084224.jpeg', 'vpd-migrated/250f4b138_WhatsAppImage2026-05-14at0842241.jpeg', 'vpd-migrated/8d8756915_WhatsAppImage2026-05-14at0842242.jpeg', 'vpd-migrated/10aa23e16_WhatsAppImage2026-05-14at0842251.jpeg', 'vpd-migrated/497ce88ba_1.jpeg', 'vpd-migrated/d91304f5d_WhatsAppImage2026-05-14at084226.jpeg', 'vpd-migrated/901e33f00_WhatsAppImage2026-05-14at0842253.jpeg', 'vpd-migrated/6b2d272b6_WhatsAppImage2026-05-14at084225.jpeg', 'vpd-migrated/c38c31dc8_WhatsAppImage2026-05-14at0842191.jpeg', 'vpd-migrated/b90d3bc15_WhatsAppImage2026-05-14at0842182.jpeg'].map((p) => A + p),
  },
  community: {
    title: bi('Œuvres communautaires', 'Community Outreach'),
    tag: bi('Service', 'Service'),
    text: bi("L'église est appelée à être une lumière dans la communauté. À travers ses œuvres communautaires, la VPD Ottawa manifeste l'amour, le service et la compassion auprès des familles, des personnes dans le besoin et de la ville.", 'The church is called to be a light in the community. Through its community outreach, VPD Ottawa shows love, service and compassion to families, to people in need and to the city.'),
    photos: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${A}vpd-community/community-0${n}.jpeg`),
  },
  leaders: {
    title: bi('Leadership', 'Leadership'),
    items: [
      { photo: `${A}vpd-migrated/7ca287d45_image0.jpeg`, role: bi('Pasteure Principal', 'Senior Pastor'), name: 'Dr. Nana-Espérance Ngawala', bio: bi("Le Dr Nana-Espérance Ngawala est la pasteure principale de la communauté La Voix de la Puissance Divine Ottawa. Femme de foi, de sagesse et de compassion, elle accompagne avec amour ceux que Dieu place sur son chemin. À travers ses enseignements et son cœur de mère, elle inspire chacun à grandir dans son intimité avec Dieu et à marcher dans une vie transformée par la présence du Saint-Esprit.", "Dr. Nana-Espérance Ngawala is the senior pastor of the community La Voix de la Puissance Divine Ottawa. A woman of faith, wisdom and compassion, she lovingly walks alongside those God places on her path. Through her teaching and her mother's heart, she inspires everyone to grow in intimacy with God and to walk in a life transformed by the presence of the Holy Spirit.") },
      { photo: `${A}vpd-migrated/6e0273f08_image3.jpeg`, role: bi('Visionnaire', 'Visionary'), name: 'Pr. Francis Ngawala', bio: bi('Le Prophète Francis Ngawala est le visionnaire et fondateur de la Communauté La Voix de la Puissance Divine. Passionné par Dieu et par les âmes, il enseigne la Parole avec puissance et révélation afin de conduire cette génération à une relation profonde avec Christ. À travers son ministère, des vies sont restaurées, des destinées sont réalignées et des cœurs sont transformés par la présence de Dieu.', 'Prophet Francis Ngawala is the visionary and founder of the Communauté La Voix de la Puissance Divine. Passionate about God and about souls, he teaches the Word with power and revelation to lead this generation into a deep relationship with Christ. Through his ministry, lives are restored, destinies are realigned and hearts are transformed by the presence of God.') },
    ],
  },
  team: {
    title: bi('Notre Équipe', 'Our Team'),
    text: bi("Notre équipe se consacre activement à l'avancement du Royaume de Dieu. Elle rassemble des serviteurs et servantes dédiés qui travaillent avec passion pour servir le peuple de Dieu.", "Our team is actively dedicated to advancing God's Kingdom. It brings together devoted servants who work with passion to serve God's people."),
    caption: bi("Ensemble, nous œuvrons avec passion pour servir notre communauté et soutenir la vision de l'Église.", "Together, we work with passion to serve our community and support the Church's vision."),
    photo: `${A}vpd-migrated/e5e99c92f_55.jpeg`,
  },
  books: {
    title: bi('Nos Livres', 'Our Books'),
    sub: bi("Publications du Prophète Francis Ngawala — disponibles sur Amazon et à l'Église.", 'Books by Prophet Francis Ngawala — available on Amazon and at the church.'),
    more: bi("Plus de livres sont également disponibles à l'église et sur Amazon.", 'More books are also available at the church and on Amazon.'),
    items: [
      { photo: `${A}vpd-migrated/466345a30_identifiervaincre.jpg`, name: 'Identifier et vaincre les autels sataniques de nos familles', link: 'https://www.amazon.ca/Identifier-vaincre-autels-sataniques-familles/dp/2955810355' },
      { photo: `${A}vpd-migrated/e1004c38b_22enemisdevotregrandeur.jpg`, name: '22 Ennemis de votre grandeur', link: 'https://www.amazon.ca/-/fr/Ennemis-votre-grandeur-Francis-Ngawala/dp/2955810339' },
      { photo: `${A}vpd-migrated/74e13ec41_clespourreussirsonmariage.jpg`, name: 'Clés pour réussir son mariage', link: 'https://www.amazon.ca/Cl%C3%A9s-pour-r%C3%A9ussir-son-mariage/dp/B0GLYJG9GL' },
      { photo: `${A}vpd-migrated/91871386b_vaincrenlesattaques.jpg`, name: 'Vaincre les attaques sataniques dans les rêves', link: 'https://www.amazon.ca/Vaincre-attaques-sataniques-dans-r%C3%AAves/dp/B08L8ZB6P3' },
    ],
  },
  give: {
    title: bi('Soutenir la VPD', 'Support VPD'),
    sub: bi("Votre générosité permet à la VPD Ottawa de continuer sa mission : prêcher l'Évangile, soutenir les familles et impacter notre communauté.", 'Your generosity allows VPD Ottawa to continue its mission: preaching the Gospel, supporting families and making an impact in our community.'),
    interac: 'vpdottawa@outlook.com',
    paypal: 'vpdottawa@gmail.com',
    tithely: 'https://tithe.ly/give_new/www/#/tithely/give-one-time/6994380',
    cashapp: 'https://cash.app/$ngawalafrancis',
    taxForm: 'https://forms.office.com/pages/responsepage.aspx?id=ixzG9n4XpEG7yRg5sTh4FxS9UOb6HbFGsWGPXrC8Dg1UNjM5TFBWWThMVFRSVUQ4Rks4TkQ5MkhJUS4u&origin=lprLink&route=shorturl',
  },
  visit: {
    title: bi('Planifiez votre Venue', 'Plan Your Visit'),
    sub: bi('Nous voulons que votre première venue soit mémorable.', 'We want your first visit to be memorable.'),
    items: [
      { title: bi('Choisissez un culte', 'Choose a service'), text: bi('Dimanche à 10h30, Mercredi à 19h00 ou Vendredi à 18h30. Choisissez ce qui vous convient.', 'Sunday at 10:30 AM, Wednesday at 7:00 PM or Friday at 6:30 PM. Choose what suits you.') },
      { title: bi('Trouvez-nous', 'Find us'), text: bi('Nous sommes situés au 2244 Russell Rd, Ottawa, ON. Stationnement gratuit disponible.', 'We are located at 2244 Russell Rd, Ottawa, ON. Free parking available.') },
      { title: bi('Venez tel que vous êtes', 'Come as you are'), text: bi("Pas besoin d'être parfait. Venez simplement avec un cœur ouvert — vous serez accueilli.", 'No need to be perfect. Just come with an open heart — you will be welcomed.') },
    ],
  },
  courses: {
    title: bi('Membres & Croissance Spirituelle', 'Membership & Spiritual Growth'),
    sub: bi("Rejoindre la VPD, c'est s'engager dans un parcours de transformation profonde.", 'Joining VPD means committing to a journey of deep transformation.'),
    text: bi("Le parcours de membre vous invite à **Découvrir** l'histoire, la vision et les valeurs de notre église, à **Vous connecter** à une famille spirituelle dans l'unité et l'amour, à **Vous former** par les enseignements afin d'approfondir votre connaissance, et à **Servir** avec vos dons pour contribuer à l'œuvre de Dieu. Si vous souhaitez grandir spirituellement et vous engager pleinement dans la vie de la VPD Ottawa, alors inscrivez-vous dès maintenant.", "The membership journey invites you to **Discover** the history, vision and values of our church, to **Connect** with a spiritual family in unity and love, to **Grow** through teaching that deepens your knowledge, and to **Serve** with your gifts to contribute to God's work. If you want to grow spiritually and commit fully to the life of VPD Ottawa, sign up now."),
    items: [
      { course: '20df0c02-7919-4070-977e-e09860dbb82e', photo: `${A}vpd-courses/mariage-couple.jpg`, name: bi('Préparation au mariage et à la vie de couple', 'Marriage and Couple Life Preparation'), tag: 'mariage', teacher: 'Pr Francis Ngawala', text: bi('Un parcours biblique et pratique pour accompagner les fiancés et les couples dans la communication, la vision commune, la gestion des responsabilités et la construction d’un foyer solide devant Dieu.', 'A biblical and practical course for engaged and married couples on communication, a shared vision, managing responsibilities and building a strong home before God.') },
      { course: '', photo: `${A}vpd-courses/combat-spirituel.jpg`, name: bi('Académie du combat spirituel', 'Spiritual Warfare Academy'), tag: 'combat-spirituel', teacher: 'Pr Francis Ngawala', text: bi('Une formation destinée à équiper les croyants dans la prière, le discernement, l’autorité spirituelle, la délivrance et la discipline nécessaire pour marcher victorieusement avec Dieu.', 'Training to equip believers in prayer, discernment, spiritual authority, deliverance and the discipline needed to walk victoriously with God.') },
      { course: '4f7ba773-a09b-4164-9357-5cd3252fa2d6', photo: `${A}vpd-courses/ecole-membres.jpg`, name: bi('École de membres', 'Membership School'), tag: 'membership', teacher: 'Pr Francis Ngawala', text: bi('Un parcours pour découvrir l’histoire, la vision, les valeurs, la famille spirituelle et le service à la VPD Ottawa afin de s’engager pleinement dans la vie de l’église.', 'A course to discover the history, vision, values, spiritual family and service at VPD Ottawa, so you can commit fully to the life of the church.') },
    ],
  },
  contact: {
    title: bi('Contact & Demande de Prière', 'Contact & Prayer Requests'),
    address: '2244 Russell Rd, Ottawa, ON',
    phone: '613-302-9093',
    email: 'vpdottawa@gmail.com',
    hours: [
      { day: bi('Dimanche', 'Sunday'), time: '10:30 AM' },
      { day: bi('Mercredi', 'Wednesday'), time: '7:00 PM' },
      { day: bi('Vendredi', 'Friday'), time: '6:30 PM' },
    ],
  },
  footer: {
    text: bi('La Voix de la Puissance Divine — Une communauté chrétienne prophétique, évangélique et apostolique à Ottawa.', 'La Voix de la Puissance Divine — A prophetic, evangelical and apostolic Christian community in Ottawa.'),
    facebook: 'https://facebook.com/VPDottawa',
    youtube: 'https://www.youtube.com/@VpdOttawa',
    instagram: 'https://www.instagram.com/vpdottawa/',
    tiktok: 'https://www.tiktok.com/@vpdottawa',
    qr: `${A}vpd-qr-code.png`,
  },
};

// Editor layout: [section key, { fr, en } name, fields]. A field is
// [key, kind, { fr, en } label, extra]; a list field's extra is
// { item: [fields], max }.
const f = (key, kind, fr, en, extra = {}) => ({ key, kind, label: { fr, en }, ...extra });
export const SCHEMA = [
  ['hero', bi('Haut de page', 'Top of page'), [f('photo', 'image', 'Photo de fond', 'Background photo'), f('logo', 'image', 'Logo', 'Logo'), f('text', 'long', 'Phrase d\'accueil', 'Welcome line'), f('script', 'text', 'Ligne en italique', 'Italic line'), f('pillars', 'list', 'Mots-clés', 'Key words', { item: [f('name', 'text', 'Mot', 'Word')], max: 8 })]],
  ['popup', bi('Fenêtre de bienvenue', 'Welcome pop-up'), [f('show', 'choice', 'Afficher', 'Show', { options: ['yes', 'no'] }), f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text')]],
  ['about', bi('Bienvenue', 'Welcome'), [f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text'), f('photos', 'images', 'Photos (diaporama)', 'Photos (slideshow)', { max: 30 })]],
  ['vision', bi('Vision', 'Vision'), [f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text'), f('verse', 'text', 'Verset', 'Verse'), f('cards', 'list', 'Cartes', 'Cards', { item: [f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text')], max: 6 })]],
  ['services', bi('Programmes de culte', 'Worship services'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Sous-titre', 'Subtitle'), f('items', 'list', 'Cultes', 'Services', { item: [f('photo', 'image', 'Affiche', 'Poster'), f('bg', 'plain', "Couleur du fond de l'affiche (ex. #FCF0D5)", 'Poster background colour (e.g. #FCF0D5)'), f('when', 'text', 'Quand', 'When'), f('name', 'text', 'Nom', 'Name'), f('time', 'text', 'Heure', 'Time'), f('text', 'long', 'Description', 'Description')], max: 12 })]],
  ['upcoming', bi('Programmes à venir', 'Upcoming programs'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Sous-titre', 'Subtitle')]],
  ['messages', bi('Messages', 'Messages'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'text', 'Sous-titre', 'Subtitle'), f('channel', 'plain', 'Chaîne YouTube', 'YouTube channel')]],
  ['live', bi('Direct YouTube', 'YouTube live'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Sous-titre', 'Subtitle'), f('photos', 'images', 'Photos (diaporama)', 'Photos (slideshow)', { max: 12 }), f('soon', 'text', 'Message sur les photos', 'Text on the photos')]],
  ['gallery', bi('Galerie', 'Gallery'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Sous-titre', 'Subtitle'), f('photos', 'images', 'Photos', 'Photos', { max: 40 })]],
  ['community', bi('Œuvres communautaires', 'Community outreach'), [f('title', 'text', 'Titre', 'Title'), f('tag', 'text', 'Étiquette sur les photos', 'Label on the photos'), f('text', 'long', 'Texte', 'Text'), f('photos', 'images', 'Photos', 'Photos', { max: 20 })]],
  ['leaders', bi('Leadership', 'Leadership'), [f('title', 'text', 'Titre', 'Title'), f('items', 'list', 'Pasteurs', 'Pastors', { item: [f('photo', 'image', 'Photo', 'Photo'), f('role', 'text', 'Rôle', 'Role'), f('name', 'plain', 'Nom', 'Name'), f('bio', 'long', 'Biographie', 'Biography')], max: 12 })]],
  ['team', bi('Équipe', 'Team'), [f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text'), f('photo', 'image', 'Photo', 'Photo'), f('caption', 'long', 'Légende', 'Caption')]],
  ['books', bi('Livres', 'Books'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Sous-titre', 'Subtitle'), f('more', 'text', 'Note en bas', 'Note below'), f('items', 'list', 'Livres', 'Books', { item: [f('photo', 'image', 'Couverture', 'Cover'), f('name', 'plain', 'Titre', 'Title'), f('link', 'plain', 'Lien (Amazon…)', 'Link (Amazon…)')], max: 24 })]],
  ['give', bi('Dons', 'Giving'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'long', 'Texte', 'Text'), f('interac', 'plain', 'Courriel Interac', 'Interac email'), f('paypal', 'plain', 'Courriel PayPal', 'PayPal email'), f('tithely', 'plain', 'Lien Tithe.ly', 'Tithe.ly link'), f('cashapp', 'plain', 'Lien CashApp', 'CashApp link'), f('taxForm', 'plain', 'Formulaire reçu d\'impôt', 'Tax receipt form link')]],
  ['visit', bi('Planifier sa venue', 'Plan your visit'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'text', 'Sous-titre', 'Subtitle'), f('items', 'list', 'Étapes', 'Steps', { item: [f('title', 'text', 'Titre', 'Title'), f('text', 'long', 'Texte', 'Text')], max: 6 })]],
  ['courses', bi('Membres et cours', 'Membership and courses'), [f('title', 'text', 'Titre', 'Title'), f('sub', 'text', 'Sous-titre', 'Subtitle'), f('text', 'long', 'Texte (**mot** = en gras doré)', 'Text (**word** = bold gold)'), f('items', 'list', 'Cours', 'Courses', { item: [f('course', 'course', 'Cours dans VPD Academy', 'Course in VPD Academy'), f('photo', 'image', 'Photo', 'Photo'), f('tag', 'plain', 'Étiquette', 'Label'), f('name', 'text', 'Nom', 'Name'), f('teacher', 'plain', 'Dispensé par', 'Taught by'), f('text', 'long', 'Description', 'Description')], max: 12 })]],
  ['contact', bi('Contact', 'Contact'), [f('title', 'text', 'Titre', 'Title'), f('address', 'plain', 'Adresse', 'Address'), f('phone', 'plain', 'Téléphone', 'Phone'), f('email', 'plain', 'Courriel', 'Email'), f('hours', 'list', 'Horaires', 'Hours', { item: [f('day', 'text', 'Jour', 'Day'), f('time', 'plain', 'Heure', 'Time')], max: 10 })]],
  ['footer', bi('Bas de page', 'Footer'), [f('text', 'long', 'Texte', 'Text'), f('facebook', 'plain', 'Facebook', 'Facebook'), f('youtube', 'plain', 'YouTube', 'YouTube'), f('instagram', 'plain', 'Instagram', 'Instagram'), f('tiktok', 'plain', 'TikTok', 'TikTok'), f('qr', 'image', 'Code QR', 'QR code')]],
];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Saved content over the defaults, section by section and field by field
// (a saved list replaces the default list whole).
export function mergeContent(saved) {
  const out = JSON.parse(JSON.stringify(DEFAULT_CONTENT));
  if (!isObj(saved)) return out;
  for (const [section, fields] of Object.entries(saved)) {
    if (!isObj(fields) || !isObj(out[section])) continue;
    for (const [k, v] of Object.entries(fields)) {
      if (isObj(v) && isObj(out[section][k])) out[section][k] = { ...out[section][k], ...v };
      else if (v !== undefined && v !== null) out[section][k] = v;
    }
  }
  return out;
}

// A text value in the current language (falls back to the other one).
export function pick(v, lang) {
  if (isObj(v)) return v[lang] || v.fr || v.en || '';
  return v == null ? '' : String(v);
}

export const isHttps = (u) => typeof u === 'string' && /^https:\/\/\S+$/.test(u);
