// ===== Navigation : on change de page sans recharger le document =====
// Le document reste ouvert, donc le moteur audio aussi : la musique continue sans reprendre au début.
// Une page déjà visitée est gardée en mémoire, cachée : la scène 3D et le quiz se retrouvent tels quels.
const Pages = (() => {
  // ----- Réglages -----
  const PAGES = ['index.html', 'destinations.html', 'passeports.html', 'budget.html', 'projet.html'];   // dans l'ordre du menu
  const DUREE  = 1.05;                  // secondes : un seul geste, du lien cliqué au plein écran
  const PRESSE = 350, LOGO = 0.7;       // une page pas prête après PRESSE ms laisse la place au logo, qui s'ouvre en LOGO secondes
  const BASCULE = 0.13;                 // radians : le hublot penche à mi-course, comme l'astronaute, puis se redresse
  const RELIEF = [                      // comme les lettres du titre : contour, décalage horizontal et vertical (px)
    ['trans-encre', 10, -12, 26],
    ['trans-sable', 0, -4, 10],
  ];
  const TRAITS = 18;                    // traits de vitesse, comme pendant la chute
  const RECUL  = 0.05;                  // la page quittée avance vers nous de 5 %
  const ELAN   = 0.12;                  // la nouvelle page arrive 12 % trop grande, puis se pose
  const SOUFFLE = 0.15;                 // le fichier whoosh commence par un blanc : on le saute pour que son pic tombe sur le geste
  const ATTENTE_MAX = 4000;             // ms : au-delà, on ouvre même si la page n'a pas fini de se préparer
  // Les autres pages se préparent pendant qu'on regarde celle-ci. En ms : le calme qu'il faut après un geste, après un défilement, après l'ouverture d'une page et devant l'entrée ;
  // ce qu'on accepte d'attendre, en tout, que la souris s'arrête ; le calcul d'affilée, en douce puis quand on attend la page.
  const AVANCE = { geste: 500, defile: 250, page: 2500, entree: 1500, patience: 6000, reprise: 3000, douce: 8, pressee: 12 };
  const AVEC_PAYS = ['passeports.html', 'budget.html'];      // les pages qui savent s'ouvrir sur un pays (?pays=JPN)

  const racine = document.documentElement;
  const calme = !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cle = url => new URL(url, location.href).pathname.split('/').pop() || 'index.html';
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const dossier = new URL('.', location.href).pathname;

  const pages = new Map();              // fichier → élément .page
  const documents = new Map();          // fichier → promesse du document lu
  const scripts = new Set([...document.scripts].filter(s => s.src).map(s => s.src));
  let actuelle = document.querySelector('.page');
  let occupe = false;
  actuelle.dataset.titre = document.title;
  actuelle.dataset.vue = '1';
  pages.set(cle(location.href), actuelle);
  history.scrollRestoration = 'manual';

  // ----- Le pays du quiz : Passeports et Budget s'ouvrent dessus. Ensuite, la page garde ce qu'on y a choisi, jusqu'au prochain résultat -----
  // Gardé le temps de la visite. À la visite suivante, c'est le dernier quiz terminé dans ce navigateur (« quiz-fait », écrit par quiz.js)
  let designe = null;                   // { iso3, reponses, reste : les pages qui ne l'ont pas encore reçu }
  try {
    const fait = JSON.parse(localStorage.getItem('quiz-fait'));
    designe = JSON.parse(sessionStorage.getItem('pays-du-quiz')) ?? (fait && { ...fait, reste: AVEC_PAYS });
  } catch (e) {}
  const retenir = () => { try { sessionStorage.setItem('pays-du-quiz', JSON.stringify(designe)); } catch (e) {} };      // navigation privée : rien n'est retenu
  // Appelé par quiz.js à chaque résultat. Revoir le même ne défait pas ce qu'on a choisi depuis
  function designer(iso3, reponses) {
    if (designe?.reponses === reponses) return;
    designe = { iso3, reponses, reste: AVEC_PAYS };
    retenir();
  }
  // L'adresse demandée, avec le pays du quiz si la page s'ouvre pour la première fois ou ne l'a pas encore reçu. Un lien qui demande déjà un pays l'emporte
  function avecPays(url, clic) {
    const u = new URL(url, location.href), nom = cle(u.href), demande = u.searchParams.has('pays');
    if (!designe || !AVEC_PAYS.includes(nom) || (demande && !clic)) return url;
    const attend = !pages.get(nom)?.dataset.y || designe.reste.includes(nom);      // dataset.y : noté quand on quitte une page
    designe.reste = designe.reste.filter(n => n !== nom);
    retenir();
    if (demande || !attend) return url;
    u.searchParams.set('pays', designe.iso3);
    return u.href;
  }
  const ici = avecPays(location.href, false);
  if (ici !== location.href) history.replaceState(null, '', ici);

  // ----- La hauteur de l'écran, barre du navigateur repliée (--ecran, dans variables.css) -----
  // 100lvh la donne partout, sauf dans Brave sur iPhone, trop court de 43 px : une bande de ciel restait sous l'accueil quand on défilait.
  // Un repère fixe va toujours d'un bord à l'autre de l'écran. Quand il dépasse 100lvh, c'est lui qui a raison.
  if (matchMedia('(pointer: coarse)').matches) {
    const repere = document.createElement('div');
    repere.className = 'repere'; repere.setAttribute('aria-hidden', 'true'); repere.append(document.createElement('i'));
    document.body.append(repere);
    let connue = [0, 0];                // largeur de l'écran, et la plus grande hauteur vue à cette largeur
    try { connue = JSON.parse(sessionStorage.getItem('ecran')) || connue; } catch (e) {}
    new ResizeObserver(() => {
      const l = repere.offsetWidth, h = repere.offsetHeight;
      if (connue[0] !== l || h < connue[1] * 0.8) connue = [l, 0];      // écran tourné, ou partagé avec une autre application
      connue[1] = Math.max(connue[1], h);
      if (connue[1] > repere.firstChild.offsetHeight + 1) racine.style.setProperty('--ecran', `${connue[1]}px`);
      else racine.style.removeProperty('--ecran');
      try { sessionStorage.setItem('ecran', JSON.stringify(connue)); } catch (e) {}
    }).observe(repere);
  }

  // ----- Décor de la transition : voile et traits de vitesse sur la page quittée, relief du hublot -----
  const calque = c => {
    const e = document.createElement('div');
    e.className = `trans ${c}`; e.setAttribute('aria-hidden', 'true');
    document.body.append(e);
    return e;
  };
  const voile = calque('trans-voile');
  const traits = Array.from({ length: TRAITS }, (_, i) => {
    const e = document.createElement('i');
    e.style.left = `${(i * 61.8 + 7) % 100}%`;
    voile.append(e);
    return { e, vitesse: 0.7 + (i * 0.37) % 0.8, depart: (i * 0.29) % 0.7 };
  });
  const relief = RELIEF.map(([c, ...reglage]) => [calque(c), ...reglage]);

  // Le hublot : un ovale arrondi qui part du lien (k = 0) et devient l'écran entier (k = 1).
  // sens : il penche à droite ou à gauche ; zoom : agrandissement de l'élément découpé, à compenser
  const POINTS = 72;
  function forme(k, [ox, oy], sens, { marge = 0, dx = 0, dy = 0 } = {}) {      // centre, demi-côtés, angle, arrondi
    const W = innerWidth, H = innerHeight;
    const n = 2.8 + 24 * k ** 5, plein = 2 ** (1 / n);           // n : arrondi (2 = ellipse, très grand = rectangle)
    const l = W / 2 * k ** 1.2 * plein + marge, h = H / 2 * k ** 0.85 * plein + marge;   // d'abord plus haut que large
    const x = ox + (W / 2 - ox) * k + dx, y = oy + (H / 2 - oy) * k + dy;
    return [x, y, l, h, BASCULE * Math.sin(Math.PI * k) * sens, n];
  }
  function hublot(k, origine, sens, { zoom = 1, haut = 0, ...bord } = {}) {      // haut : ce qui est défilé, quand on découpe la page entière
    const W = innerWidth, H = innerHeight, [x, y, l, h, a, n] = forme(k, origine, sens, bord), ca = Math.cos(a), sa = Math.sin(a), pts = [];
    for (let i = 0; i < POINTS; i++) {
      const o = (i + 0.5) / POINTS * 2 * Math.PI, c = Math.cos(o), s = Math.sin(o);
      const u = Math.sign(c) * Math.abs(c) ** (2 / n) * l, v = Math.sign(s) * Math.abs(s) ** (2 / n) * h;
      const X = x + u * ca - v * sa, Y = y + u * sa + v * ca;
      pts.push(`${(W / 2 + (X - W / 2) / zoom).toFixed(1)}px ${(haut + H / 2 + (Y - H / 2) / zoom).toFixed(1)}px`);
    }
    return `polygon(${pts.join(',')})`;
  }
  // Les bords, le voile et les traits : un seul dessin (hublot.js). Tant qu'il n'est pas là, ou si la carte graphique le perd, les calques font le même travail
  let decor = null;
  const rvb = c => { const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255); };
  // Il arrive quand la première page est ouverte : le créer pendant qu'elle se prépare la retardait de 0,3 s
  const dessinerHublot = () => !calme && import('./hublot.js').then(({ creerHublot }) => {
    const ton = n => rvb(getComputedStyle(racine).getPropertyValue(n));
    decor = creerHublot({ couleurs: [ton('--ink'), ton('--sand')], voile: [...rvb('rgb(143, 134, 118)'), 0.55], trait: ton('--cream'), traits: traits.map(({ e }) => parseFloat(e.style.left) / 100), perdu: () => { decor = null; } });
    if (decor) document.body.append(decor.canvas);
  }).catch(() => {});
  function habiller(k, origine, sens, plein = false) {      // plein : avec le voile et les traits, sur la page quittée
    const epais = Math.min(1, k * 6), bords = relief.map(([, marge, dx, dy]) => ({ marge: marge * epais, dx: dx * epais * sens, dy: dy * epais }));
    const opacite = plein ? Math.min(1, k * 3) : 0, haut = ({ vitesse, depart }) => 115 - 230 * vitesse * k - 60 * depart;      // en centièmes de l'écran
    if (decor) return decor.dessiner(bords.map(b => forme(k, origine, sens, b)), opacite, plein ? traits.map(t => haut(t) * innerHeight / 100) : []);
    relief.forEach(([el], i) => { el.style.clipPath = hublot(k, origine, sens, bords[i]); });
    if (!plein) return;
    voile.style.opacity = opacite;
    traits.forEach(t => { t.e.style.transform = `translateY(${haut(t).toFixed(1)}vh)`; });
  }
  function deshabiller() {
    decor?.cacher();
    voile.style.opacity = 0;
    relief.forEach(([el]) => { el.style.clipPath = ''; });
  }
  // Rythme : départ immédiat, pic de vitesse au premier tiers (avec le souffle), puis longue pose. Courbe de Bézier (0.5, 0, 0.1, 1)
  function rythme(t) {
    const c = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
    let bas = 0, haut = 1;
    for (let i = 0; i < 22; i++) { const m = (bas + haut) / 2; if (c(0.5, 0.1, m) < t) bas = m; else haut = m; }
    return c(0, 1, (bas + haut) / 2);
  }

  // ----- D'avance -----
  // La première ouverture d'une page demande de tout lire, de tout calculer et de tout dessiner une première fois : 1 à 5 secondes.
  // Ce travail est fait avant qu'on la demande, par petits bouts, quand rien ne bouge. Au clic, elle est prête.
  let attendue = null;                  // la page dont le lien est survolé ou cliqué : elle passe devant. Une fois cliquée, sans ménagement
  let libre = 0, seuil = 0, patience = AVANCE.patience;      // libre : l'heure à partir de laquelle on ne gêne plus. seuil : la même, devant l'entrée de l'accueil. patience : la souris bouge sans s'arrêter, un seul morceau passe quand même, puis on attend de nouveau. Avant, tout le reste passait d'un coup sous la souris
  const retarder = ms => { libre = Math.max(libre, performance.now() + ms); };
  let jeu = 0;                          // une animation joue jusqu'à cette heure : on ne prépare rien, même à bout de patience
  const animer = ms => { jeu = Math.max(jeu, performance.now() + ms); };
  const geste = () => { retarder(AVANCE.geste); if (seuil) seuil = 1; };      // devant l'entrée, un geste ne retarde rien : il dit que quelqu'un est là
  for (const t of ['pointermove', 'pointerdown', 'wheel', 'touchmove', 'scroll', 'keydown']) addEventListener(t, geste, { passive: true, capture: true });
  let glisse = 0;                       // la page défile jusque-là : on n'y touche jamais, même à bout de patience. Un calcul de trop s'y voit tout de suite
  for (const t of ['wheel', 'touchmove', 'scroll']) addEventListener(t, () => { glisse = performance.now() + AVANCE.defile; }, { passive: true, capture: true });
  let logeant = false;                  // le logo s'ouvre : la page qui se prépare laisse passer chaque image
  const cliquee = nom => occupe && nom === attendue;
  const entree = () => document.querySelector('.pl-gate.is-open');      // l'accueil attend qu'on entre : seuls les nuages bougent, c'est le meilleur moment, une fois les boutons arrivés
  const enScene = () => occupe || document.hidden || 'attendre' in actuelle.dataset || 'suite' in actuelle.dataset || (racine.classList.contains('is-arriving') && !entree());      // une page s'ouvre, l'astronaute tombe
  async function creux(nom) {
    while (!cliquee(nom) && pages.get(nom) !== actuelle) {
      const t = performance.now();
      if (entree()) { if (t > (seuil ||= t + AVANCE.entree)) return; }
      else if (enScene()) animer(AVANCE.page);
      else if (t > glisse && t > jeu) { if (nom === attendue || t > libre) return; if ((patience -= 50) <= 0) { patience = AVANCE.reprise; return; } }
      await pause(50);
    }
  }
  // Une page qui se prépare appelle souffler() entre deux morceaux de calcul : elle rend la main à celle qu'on regarde.
  // souffler(true) : à coup sûr, même après un calcul court. La carte graphique a parfois plus à faire que le processeur
  function souffleur(page) {
    const nom = [...pages].find(([, p]) => p === page)?.[0];
    let debut = performance.now();
    const attend = () => cliquee(nom) || page === actuelle;      // quelqu'un attend cette page
    return Object.assign(async force => {
      const presse = attend() && !logeant;
      if (performance.now() - debut < (presse ? AVANCE.pressee : force ? 0 : AVANCE.douce)) return;
      if (presse) await (window.scheduler?.yield?.() ?? pause(0));
      else { await creux(nom); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); }      // juste après une image : la suivante a le temps d'arriver
      debut = performance.now();
    }, { presse: attend });
  }
  async function devancer() {
    if (navigator.connection?.saveData) return;        // économiseur de données : rien n'est chargé sans être demandé
    while (enScene()) await pause(50);                 // la page affichée d'abord
    retarder(AVANCE.page);
    await creux();
    const autres = PAGES.filter(n => n !== 'index.html' && !pages.has(n));
    autres.forEach(n => apporter(n).catch(() => {}));
    for (const nom of autres) {
      try { await creux(nom); const page = await prete(await monter(nom)); await (await import('./relief.js')).peindreDAvance(page, souffleur(page)); } catch (e) {}      // réseau coupé : elle se préparera au clic
    }
  }

  // ----- Chargement d'une page -----
  function lire(nom) {
    if (!documents.has(nom)) {
      documents.set(nom, fetch(nom).then(r => { if (!r.ok) throw new Error(`${nom} : ${r.status}`); return r.text(); }).then(texte => {
        const doc = new DOMParser().parseFromString(texte, 'text/html'), base = doc.createElement('base');
        base.href = new URL('.', location.href).href; doc.head.prepend(base);
        return doc;
      }).catch(e => { documents.delete(nom); throw e; }));
    }
    return documents.get(nom);
  }
  // Les fichiers que la page annonce, demandés tous ensemble. Sinon ils se découvrent l'un après l'autre : le script, ceux qu'il appelle, puis les données
  const apportes = new Set();
  async function apporter(nom) {
    for (const l of (await lire(nom)).querySelectorAll('link[rel="modulepreload"], link[as="fetch"], link[as="image"]')) {
      if (apportes.has(l.href)) continue;
      apportes.add(l.href);
      if (l.rel === 'preload') fetch(l.href, { priority: 'low' }).then(r => r.blob()).catch(() => {});
      else document.head.append(document.importNode(l));
    }
  }
  function feuille(lien) {
    if ([...document.styleSheets].some(s => s.href === lien.href)) return null;
    return new Promise(ok => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = lien.href; l.onload = l.onerror = ok;
      document.head.append(l);
    });
  }
  async function preparer(nom) {
    if (pages.has(nom)) return { page: pages.get(nom), aLancer: [] };
    const doc = await lire(nom);
    await Promise.race([Promise.all([...doc.querySelectorAll('link[rel="stylesheet"]')].map(feuille)), pause(ATTENTE_MAX)]);
    const page = document.importNode(doc.querySelector('.page'), true);
    page.hidden = true;
    page.dataset.titre = doc.title;
    actuelle.after(page);
    pages.set(nom, page);
    return { page, aLancer: [...doc.scripts].filter(s => s.src && !scripts.has(s.src)).map(s => ({ src: s.src, module: s.type === 'module' })) };
  }
  // Les scripts de la page partent dans l'ordre du fichier, une seule fois pour toute la visite
  const lancer = liste => Promise.all(liste.map(({ src, module }) => new Promise(ok => {
    scripts.add(src);
    const s = document.createElement('script');
    if (module) s.type = 'module';
    s.async = false; s.src = src; s.onload = ok;
    s.onerror = () => { console.warn('Navigation : script introuvable', src); ok(); };
    document.body.append(s);
  })));

  // Monte une page (contenu et scripts) sans l'afficher. L'accueil fait exception : il a besoin d'être visible pour démarrer.
  const montees = new Map();
  function monter(nom) {
    if (!montees.has(nom)) {
      montees.set(nom, (async () => {
        if (!pages.has(nom)) apporter(nom).catch(() => {});
        const { page, aLancer } = await preparer(nom);
        if ('vue' in page.dataset) return page;
        if (nom === 'index.html') { page.lancer = () => lancer(aLancer); return page; }
        page.dataset.vue = '1';
        window.Boutons?.activer(page);
        await creux(nom);
        await lancer(aLancer);
        return page;
      })().catch(e => { montees.delete(nom); throw e; }));
    }
    return montees.get(nom);
  }
  const prete = async (page, max = Infinity) => { for (const debut = performance.now(); 'attendre' in page.dataset && performance.now() - debut < max;) await pause(20); return page; };
  function marquer(nom) {
    document.querySelectorAll('.menu a').forEach(a => {
      if (cle(a.href) === nom) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    window.Menu?.suivre();
  }

  // ----- Clavier : à chaque arrivée, Tab repart du haut (menu, page, son), comme sur une page rechargée -----
  const debut = document.createElement('span');
  debut.className = 'debut'; debut.tabIndex = -1;
  document.body.prepend(debut);
  function auDebut() {
    debut.textContent = document.title;                // lu par les lecteurs d'écran, invisible sinon
    debut.focus({ preventScroll: true });
  }

  // ----- L'attente -----
  // La page demandée n'est pas prête : l'écran s'ouvre tout de suite sur le logo, comme après un F5. On sait que le clic est parti
  async function loger(avant, origine, sens) {
    const logo = Object.assign(document.createElement('div'), { className: 'chargeur', innerHTML: '<i><img src="img/logo.svg" alt="" width="64" height="64"></i>' }), e = { t: 0 };
    logo.setAttribute('role', 'status'); logo.setAttribute('aria-label', 'Chargement');
    logo.style.zIndex = 990; logo.style.clipPath = 'polygon(0 0,0 0,0 0)';
    document.body.append(logo);
    avant.dataset.y = scrollY;
    avant.dispatchEvent(new Event('page:sortie'));
    if (avant === pages.get('index.html')) window.Scroll?.pause();
    racine.classList.add('en-transition');
    window.Sound?.whoosh(undefined, SOUFFLE); window.Sound?.voile(1);
    logeant = true;
    await new Promise(fin => gsap.to(e, { t: 1, duration: LOGO, ease: 'none', onComplete: fin, onUpdate: () => { const k = rythme(e.t); logo.style.clipPath = hublot(k, origine, sens); habiller(k, origine, sens, true); } }));
    logeant = false;
    logo.style.clipPath = ''; logo.style.zIndex = 975;      // sous le décor et la page qui va s'ouvrir
    deshabiller();
    avant.style.visibility = 'hidden';                 // elle garde sa hauteur : la page qui se prépare mesure un écran normal
    return logo;
  }

  // ----- La transition -----
  // Les deux pages sont affichées en même temps : l'ancienne reste où elle est, la nouvelle s'ouvre par-dessus.
  async function aller(url, { origine = [innerWidth / 2, innerHeight / 2], historique = true, retour = false } = {}) {
    const nom = cle(url);
    if (occupe || pages.get(nom) === actuelle) return;
    occupe = true;
    attendue = nom;
    const avant = actuelle, accueil = nom === 'index.html';
    const sens = PAGES.indexOf(nom) >= PAGES.findIndex(n => pages.get(n) === avant) ? 1 : -1;   // la fenêtre penche du côté où on va dans le menu
    avant.inert = true;                                // la page quittée ne répond plus (et ne touche plus à l'adresse)
    marquer(nom);                                      // réponse immédiate au clic
    window.Menu?.plier(1600);
    url = avecPays(url, historique);
    const { search: demande, hash } = new URL(url, location.href), ancre = !retour && hash;      // ?pays=JPN, du lien ou du quiz. #donnees : une partie de la page Projet
    if (historique) {
      avant.dataset.adresse = location.href;
      if (!demande && !ancre) url = pages.get(nom)?.dataset.adresse || url;    // une page déjà vue retrouve son adresse (le résultat du quiz, par exemple), sauf si on lui demande un pays
      history.pushState(null, '', url);
    } else if (url !== location.href) history.replaceState(null, '', url);
    try {
      const arrive = monter(nom).then(p => prete(p, ATTENTE_MAX * 4));
      let logo = null;
      if (!calme && !await Promise.race([arrive.then(() => true, () => true), pause(PRESSE)])) logo = await loger(avant, origine, sens);
      const page = await arrive;
      if (!calme && !logo && page.lancer) logo = await loger(avant, origine, sens);      // la première visite de l'accueil est toujours longue
      for (let i = 0; i < 200 && 'suite' in page.dataset && (ancre || +(page.dataset.y || 0) > innerHeight / 2); i++) await pause(20);      // on arrive plus bas que le haut : il faut aussi la suite
      // Une page déjà vue se retrouve là où on l'a laissée, comme un onglet. L'accueil repart du haut, et aussi une page à qui le lien demande un pays.
      let y = retour || !(accueil || demande) ? +(page.dataset.y || 0) : 0;
      if (!logo) avant.dataset.y = scrollY;            // relevé au dernier moment : le défilement doux continue pendant le chargement
      if (!logo) avant.dispatchEvent(new Event('page:sortie'));   // la page quittée arrête son défilement doux et ses scènes
      if (!logo && avant === pages.get('index.html')) window.Scroll?.pause();
      racine.classList.add('en-transition');
      racine.classList.remove('menu-replie');
      page.inert = true;
      page.classList.add('page--entre');
      page.style.clipPath = 'polygon(0 0,0 0,0 0)';
      page.hidden = false;
      const partie = ancre && [...page.querySelectorAll('[id]')].find(s => `#${s.id}` === ancre);
      if (partie) y = Math.max(0, partie.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - parseFloat(getComputedStyle(partie).scrollMarginTop));
      page.scrollTop = y;
      racine.classList.toggle('is-loading', accueil && !!document.getElementById('preloader'));
      racine.classList.toggle('is-arriving', accueil && !('arrivee' in page.dataset));
      if (page.lancer) {                               // première visite de l'accueil
        page.dataset.vue = '1';
        window.Boutons?.activer(page);
        await Promise.race([page.lancer(), pause(ATTENTE_MAX)]);
        delete page.lancer;
      } else if (accueil) window.Scroll?.placer(y);
      page.dispatchEvent(new Event('page:entree'));
      for (let i = 0; i < 2 && !calme; i++) await new Promise(requestAnimationFrame);   // premier dessin de la page avant de bouger

      if (!logo) window.Sound?.whoosh(undefined, SOUFFLE);
      window.Sound?.vitre?.(page.vitre ?? 0);          // la page quittée n'étouffe plus la musique ; un globe resté zoomé, si
      if (!accueil) window.Sound?.set(0, 0, 1);        // hors de l'accueil : plus de vent ni de casque, la musique peut jouer
      if (!calme) {
        avant.style.transformOrigin = `50% ${scrollY + innerHeight / 2}px`;
        window.Sound?.voile(1);
        const e = { t: 0 };
        if (logo) origine = [innerWidth / 2, innerHeight / 2];      // elle s'ouvre depuis le logo
        await new Promise(fin => gsap.to(e, { t: 1, duration: DUREE, ease: 'none', onComplete: fin, onUpdate: () => {
          const k = rythme(e.t), zoom = 1 + ELAN * (1 - k);
          page.style.transform = `scale(${zoom})`;
          page.style.clipPath = hublot(k, origine, sens, { zoom });
          habiller(k, origine, sens, !logo);
          if (!logo) avant.style.transform = `scale(${1 + RECUL * k})`;
          if (e.t > 0.45) window.Sound?.voile(0);      // la musique revient pendant que la page se pose
        } }));
      }

      // La nouvelle page prend la place de l'ancienne, dans la même image
      avant.hidden = true;
      avant.style.visibility = '';
      logo?.remove();
      avant.inert = page.inert = false;
      avant.style.transform = avant.style.transformOrigin = page.style.transform = page.style.clipPath = '';
      page.classList.remove('page--entre');
      racine.classList.remove('en-transition');
      actuelle = page;
      document.title = page.dataset.titre;
      scrollTo(0, y);
      hauteur = y;                                     // la page retrouve sa place : le menu ne prend pas ça pour une descente
      if (accueil) window.Scroll?.reprendre(y);
      page.dispatchEvent(new Event('page:prete'));     // elle est seule à l'écran, à sa place et à sa hauteur
      auDebut();
    } catch (e) {
      console.warn('Navigation : chargement classique', e);
      location.reload();                               // l'adresse est déjà la bonne
      return;
    }
    window.Sound?.voile(0);
    deshabiller();
    occupe = false;
    attendue = null;
    if (cle(location.href) !== nom) aller(location.href, { historique: false, retour: true });   // « précédent » pendant la transition
  }

  // ----- Une arrivée directe (F5, lien partagé) : une touche avec le logo attend, puis la page s'ouvre par le même hublot. L'accueil a son propre compteur -----
  async function ouvrir() {
    const chargeur = document.querySelector('.chargeur'), page = actuelle;
    if (!chargeur) return;
    await prete(page, ATTENTE_MAX * 2);
    if (occupe || actuelle !== page || calme) {      // déjà parti ailleurs par le menu
      while (occupe) await pause(50);
      chargeur.remove();
      return;
    }
    occupe = true;
    const centre = [innerWidth / 2, innerHeight / 2], e = { t: 0 };
    Object.assign(page.style, { position: 'relative', zIndex: 990, clipPath: 'polygon(0 0,0 0,0 0)' });
    chargeur.classList.add('pret');
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    await new Promise(fin => gsap.to(e, { t: 1, duration: DUREE, ease: 'none', onComplete: fin, onUpdate: () => {
      const k = rythme(e.t);
      page.style.clipPath = hublot(k, centre, 1, { haut: -page.getBoundingClientRect().top });
      habiller(k, centre, 1);
    } }));
    page.style.position = page.style.zIndex = page.style.clipPath = '';
    deshabiller();
    chargeur.remove();
    occupe = false;
  }

  // ----- Liens, boutons du navigateur et blocage du défilement pendant la transition -----
  const interne = a => a && !a.target && !a.hasAttribute('download') && a.origin === location.origin
    && new URL('.', a.href).pathname === dossier && PAGES.includes(cle(a.href));
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !interne(a)) return;
    if (cle(a.href) === cle(location.href) && a.hash) return;
    e.preventDefault();
    if (pages.get(cle(a.href)) === actuelle) {         // déjà sur la page : on remonte
      if (cle(a.href) === 'index.html' && window.Scroll?.back) Scroll.back();
      else scrollTo({ top: 0, behavior: calme ? 'auto' : 'smooth' });
      return;
    }
    const r = a.getBoundingClientRect();
    aller(a.href, { origine: [r.left + r.width / 2, r.top + r.height / 2] });
  });
  const avance = e => { const a = e.target.closest?.('a[href]'); if (interne(a) && !occupe) monter(attendue = cle(a.href)).catch(() => {}); };   // au survol, la page passe devant les autres
  document.addEventListener('pointerover', avance, { passive: true });
  document.addEventListener('focusin', avance);
  addEventListener('popstate', () => aller(location.href, { historique: false, retour: true }));
  ['wheel', 'touchmove'].forEach(t => addEventListener(t, e => { if (occupe && e.cancelable) e.preventDefault(); }, { passive: false }));
  addEventListener('keydown', e => {
    if (occupe && [' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.key)) e.preventDefault();
  }, true);

  // Le menu se replie quand on descend et revient quand on remonte. L'accueil le garde toujours : on y défile dans une seule scène.
  let hauteur = 0;
  addEventListener('scroll', () => {
    const y = Math.max(0, Math.min(scrollY, racine.scrollHeight - innerHeight));      // sans le rebond d'un iPhone : son retour passait pour une remontée
    if (occupe || Math.abs(y - hauteur) < 8) return;
    racine.classList.toggle('menu-replie', actuelle !== pages.get('index.html') && y > hauteur && y > 120);
    hauteur = y;
  }, { passive: true });

  marquer(cle(location.href));
  if (cle(location.href) !== 'index.html') window.Menu?.plier(1800);
  if (cle(location.href) !== 'index.html') window.Sound?.set(0, 0, 1);
  if (new URLSearchParams(location.search).has('fps')) import('./fps.js');      // le compteur d'images, pour vérifier qu'une page ne bloque pas
  ouvrir();
  devancer();
  (async () => { while (enScene()) await pause(100); await creux(); dessinerHublot(); })();
  return { aller, auDebut, designer, souffleur, animer, get occupe() { return occupe; } };
})();
window.Pages = Pages;
