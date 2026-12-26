// ===== Page Projet : la présentation, une valise qui passe au scanner =====
// La même scène est dessinée deux fois : en couleur (couche 0), puis vue de l'intérieur (couche 1), en aplats pêche : la valise ouverte et ses trois objets, rien d'autre.
// Une dernière passe choisit laquelle montrer en chaque point : là où l'eau de la souris est passée, et dans l'écran de contrôle de la machine.
// Dans la machine, la souris fait l'inverse : elle montre l'objet fini.
// Tous les textes sont dans projet.html. Sans WebGL ou sans les données, la page les affiche les uns sous les autres (projet.js, projet.css).
import * as THREE from 'three';
import { creerEau, souris, TRACEE, TONS } from './courant.js';
import { defilement } from './quiz-mouvement.js';
import { calme, borner, ressort, avancer } from './ressort.js';
import { laisserFinir, premierDessin, preparerAPart } from './chauffe.js';
import { VUE, V, TRACE, BIAIS, MUR, C, AXES, U, SOMMETS, entre, part, rvb, piece, image, peindreTitre, peindrePhrase, creerValise, creerBoussole, creerGlobe, creerTicket, creerTapis, creerMachine, creerMur } from './projet-objets.js';

// ----- Le déroulé, en écrans défilés. La présentation en fait un de plus (.pj-presentation, projet.css) -----
const ECRANS = 7, ec = (...l) => l.map(v => v / ECRANS);
const T = {
  phrase: ec(0.15, 1.1), tapis: ec(1.5, 2.45), droite: ec(1.55, 2.2),      // le tapis s'arrête devant la phrase du mur, puis repart vers la machine
  entre: ec(2.35, 3.05), ouvre: ec(2.9, 3.3), sort: ec(3.05, 3.65), part: ec(3.25, 4), descend: ec(3.25, 3.85), monte: ec(5.75, 6.2),
  tours: [ec(4.1, 4.4), ec(5.2, 5.5)], francais: ec(4.3, 4.6), afghan: ec(4.72, 4.98), eteint: ec(5.85, 6.25), deroule: ec(5.2, 5.6),
  range: ec(5.9, 6.35), recule: ec(5.9, 6.45), repart: ec(5.98, 6.92),
};
const FINESSE = 1.75;                       // points dessinés par pixel, au plus
const DIRECTS = { FRA: 148, AFG: 20 };      // les nombres écrits sous le globe (projet.html)
const LAITON = rvb(C.laiton), CLAIR = rvb('#FFFFFF');

// La dernière passe : la couleur ou l'intérieur
const creerPasse = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { ...U, A: { value: null }, B: { value: null }, eauTrace: { value: new THREE.ExternalTexture() }, aEau: { value: 0 }, encre: { value: rvb(C.encre) }, uEcran: { value: new THREE.Vector4(-9, -9, -8, -8) }, uArrondi: { value: 0 } },
  vertexShader: 'varying vec2 uvE; void main() { uvE = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `precision highp float; varying vec2 uvE; uniform sampler2D A, B; uniform vec4 uEcran; uniform vec3 encre; uniform vec2 uRes; uniform float aEau, uArrondi; ${TRACEE}
    void main() {
      vec2 p = vec2(uvE.x, 1. - uvE.y);
      vec2 t = aEau * tracee(p);
      // L'écran de contrôle, un rectangle arrondi
      vec2 q = abs(p - (uEcran.xy + uEcran.zw) * .5) * uRes - (uEcran.zw - uEcran.xy) * .5 * uRes + uArrondi; float s = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uArrondi, k = 1. - smoothstep(-.7, .7, s);
      vec4 a = texture2D(A, uvE), b = texture2D(B, uvE);
      // Partout, la trace du site : deux aplats d'encre. Sur la valise et les objets, elle montre l'intérieur, un peu plus foncé dans l'aplat du bord. On ne mélange jamais les deux images
      vec3 ton = mix(vec3(.94, .89, .86), vec3(1.), t.y);
      float o = dot(t, vec2(${TONS.jour})), v = t.x * b.a;
      vec3 dehors = mix(mix(a.rgb, encre, o), b.rgb * ton, v), dans = mix(mix(b.rgb, encre, o * (1. - b.a)), a.rgb * ton, v);
      gl_FragColor = vec4(mix(dehors, dans, k), 1.);
    }`,
}));

// lire : { csv(fichier), json(fichier) }. souffler : rend la main à la page affichée entre deux calculs (navigation.js)
// suite : ce qui est accroché plus loin sur le même mur. La caméra y va après le dernier écran de la valise
export async function creerPresentation(page, { lire, souffler = async () => {}, suite: creerSuite = null }) {
  const zone = page.querySelector('.pj-presentation'), canvas = zone.querySelector('.pj-dessin'), un = s => zone.querySelector(s), tous = s => [...zone.querySelectorAll(s)];
  const doigt = matchMedia('(pointer: coarse)').matches, suivi = window.gsap && window.Lenis && !doigt ? 30 : 9;      // avec Lenis, le défilement est déjà adouci

  // ----- Les données. Des nombres qui ne sont plus ceux du texte : on n'affiche pas la scène -----
  const [notes, prix, visas, topo, ...photos] = await Promise.all([lire.csv('data/scores.csv'), lire.csv('data/budget.csv'), lire.json('data/visas_historique.json'), lire.json('img/globe/monde.json'),
    ...['JPN', 'EGY', 'ISL', 'BRA'].map(p => image(`img/photos/${p}-affiche.avif`)), document.fonts.load('100px Evori'), document.fonts.load('700 40px "Bricolage Grotesque"')]);
  const japon = notes.find(n => n.iso3 === 'JPN'), prixJapon = prix.filter(l => l.iso3 === 'JPN'), derniere = visas.photos.at(-1);
  const passeport = iso3 => { const i = visas.codes.indexOf(iso3); return { iso3, statuts: new Map(visas.codes.filter(c => c !== iso3).map(c => [c, visas.statuts[derniere.matrice[i * visas.codes.length + visas.codes.indexOf(c)]].statut])) }; };
  const francais = passeport('FRA'), afghan = passeport('AFG');
  for (const { iso3, statuts } of [francais, afghan]) if ([...statuts.values()].filter(s => visas.sans_demarche.includes(s)).length !== DIRECTS[iso3]) throw new Error(`Le nombre de pays écrit sous le globe n'est plus celui des données (${iso3})`);
  if (!japon || prixJapon.length !== 12) throw new Error('Il manque des notes ou des prix pour le Japon');
  await souffler();

  // ----- Le rendu -----
  const taille = () => (canvas.clientWidth ? [canvas.clientWidth, canvas.clientHeight] : [document.documentElement.clientWidth, document.querySelector('.repere')?.offsetHeight || innerHeight]);      // pas encore affiché : la taille de l'écran
  { const f = Math.min(devicePixelRatio || 1, FINESSE), [l, h] = taille(); canvas.width = Math.floor(l * f); canvas.height = Math.floor(h * f); }      // tout de suite à sa taille : l'agrandir ensuite arrêtait la page jusqu'à 0,4 s
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  rendu.outputColorSpace = THREE.LinearSRGBColorSpace;      // les couleurs passent telles quelles, comme dans le CSS
  rendu.autoClear = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VUE, 1, 0.5, 80), finale = new THREE.Scene(), oeil = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), passe = creerPasse(), F = passe.material.uniforms;
  finale.add(passe);

  // ----- Le montage -----
  const valise = creerValise([[photos[0], 'JAPON', -0.2, 0.06, 0.84, 1.12, -0.09], [photos[1], 'ÉGYPTE', 1.21, 0, 0.56, 0.74, 0.09], [photos[2], 'ISLANDE', -1.21, -0.02, 0.56, 0.74, 0.1], [photos[3], 'BRÉSIL', 0.41, -0.46, 0.5, 0.66, 0.13]]);
  await souffler();
  const mur = creerMur(); scene.add(mur.g, valise.g);
  rendu.compile(scene, camera); rendu.compile(finale, oeil);      // la carte graphique fabrique ces programmes de son côté pendant qu'on monte le reste
  await souffler();
  const boussole = creerBoussole(AXES.map(([k]) => +japon[`score_${k}`]));
  await souffler();
  const globe = creerGlobe(topo, francais, afghan);
  await souffler();
  const ticket = creerTicket(new Map(prixJapon.filter(l => l.niveau === 'moyen').map(l => [l.categorie, +l.montant_eur_jour])), prixJapon.map(l => `${l.niveau},${l.categorie},${l.montant_eur_jour}`));
  const ombre = (l, p) => piece(scene, new THREE.CircleGeometry(0.5, 40).scale(l, p, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rvb('#1B1950').toArray()) }), { rx: null, trait: 0 });
  const ombres = [ombre(3.9, 1.5), ombre(1.3, 0.55), ombre(1, 0.6), ombre(1.25, 0.6)];      // celles de la valise et des objets, sur le tapis
  for (const o of [boussole, globe, ticket]) o.g.traverse(m => { m.renderOrder = 5; });      // dans la valise, ils passent devant la doublure
  // La page s'ouvre avec le mur, le tapis et la valise. Le reste se prépare à part pendant que la valise arrive (« après l'ouverture », plus bas)
  const plusTard = new THREE.Object3D(), labo = new THREE.Scene(); let essai = null;
  scene.add(ombres[0]); plusTard.add(boussole.g, globe.g, ticket.g, ...ombres.slice(1)); labo.add(plusTard);
  // Leur place dans la valise fermée, de gauche à droite comme à la sortie : ils ne se croisent jamais. Puis leur élan : ils sont secoués quand la valise bouge
  const objets = [
    { o: boussole, dans: [-0.88, 0.66, 0.26], tour: 0.16, ech: 0.66 },
    { o: globe, dans: [0.1, 0.89, -0.1], tour: -0.05, ech: 0.84 },
    { o: ticket, dans: [1.03, 0.72, 0.28], tour: -0.12, ech: 0.56 },
  ].map(a => ({ ...a, x: ressort(0, 14, 0.22), y: ressort(0, 16, 0.22), a: ressort(0, 12, 0.2) }));
  await souffler();
  if (calme) creerSuite = null;
  let suite = null, pretes = false, rattrape = false, donnees = null;      // pretes : les objets sont là. donnees : les mesures dont la suite a besoin
  const PLUS = creerSuite ? creerSuite.ecrans / ECRANS : 0;

  // ----- La taille de l'écran décide des distances -----
  let M, tapis, machine, titre, phrase, VH0, VH1, cy0, rail, XM = 10, XP = 5, XF, ECART, portrait = null, W = 0, H = 0, cibleA, cibleB, aDessiner = true, tour = 0, faite = null;
  const jeter = o => { o.removeFromParent(); o.traverse(m => { m.geometry?.dispose(); }); };
  // Pendant l'ouverture d'une page, elle est agrandie et défile dans son propre cadre : on lit donc sa taille d'origine, et jamais sa place à l'écran
  const defile = () => (page.hidden ? 0 : page.classList.contains('page--entre') ? page.scrollTop : scrollY);
  // En morceaux : la première fois, la page affichée reprend la main entre deux. Ensuite, tout d'un coup
  function* mesures() {
    const [l, h] = taille(), dpr = Math.min(devicePixelRatio || 1, FINESSE);
    if (!l || !h || (l === W && h === H && U.uDpr.value === dpr)) return;
    aDessiner = true; W = l; H = h; U.uDpr.value = dpr;
    rendu.setDrawingBufferSize(W, H, dpr);
    const w = canvas.width, h1 = canvas.height; U.uRes.value.set(w, h1);
    cibleA?.dispose(); cibleB?.dispose(); essai?.dispose();
    const opt = { samples: w * h1 > 2.4e6 ? 2 : 4,      // le lissage des bords prend la moitié du temps de dessin : moins de points quand l'écran est grand
      resolveDepthBuffer: false, resolveStencilBuffer: false,      // la profondeur ne sert plus après le dessin : la recopier prenait la moitié du temps de la carte graphique
      type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace };
    cibleA = new THREE.WebGLRenderTarget(w, h1, opt); cibleB = new THREE.WebGLRenderTarget(w, h1, opt);
    essai = new THREE.WebGLRenderTarget(64, 64, opt);
    F.A.value = cibleA.texture; F.B.value = cibleB.texture;
    yield;
    const ratio = W / H, etroit = ratio < 0.9;
    camera.aspect = ratio; camera.updateProjectionMatrix();
    VH0 = Math.max(5.4, 4 / ratio);
    // Le bord du tapis est plus près de nous que la valise, donc plus grand : on en tient compte pour le poser au bas de l'écran
    const z0 = VH0 / (2 * Math.tan(VUE * Math.PI / 360)), dessous = VH0 / 2 - (VH0 / 2 - (etroit ? 92 / H * VH0 : 0.02)) * (z0 - 1.24) / z0;
    if (etroit !== portrait) {
      portrait = etroit; rail = etroit ? 1.02 : 0.68;
      if (tapis) { jeter(tapis.g); jeter(machine.g); jeter(titre.plein); jeter(phrase.plein); }
      tapis = creerTapis(rail); scene.add(tapis.g);
      M = etroit ? { l: 3.5, h: 3.1, bas: 0.1, rail } : { l: 5.6, h: 2.85, bas: 0.06, rail };
      yield;
      machine = creerMachine(M); plusTard.add(machine.g);
      yield;
      const t = peindreTitre(etroit ? ['LE', 'PROJET'] : ['LE PROJET'], etroit ? 380 : 420), large = etroit ? 3.5 : 7.3, geo = new THREE.PlaneGeometry(large, large / t.ratio);
      const collage = im => new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { image: { value: im } }, vertexShader: SOMMETS, fragmentShader: 'uniform sampler2D image; varying vec2 vUv; void main() { gl_FragColor = texture2D(image, vUv); }' });
      titre = { plein: new THREE.Mesh(geo, collage(t.plein)), l: large, h: large / t.ratio };
      yield;
      const q = peindrePhrase(etroit ? ['Avant de partir,', 'on cherche [un pays],', '[les papiers] qu\'il', 'demande et [le prix]', 'sur place.'] : ['Avant de partir, on cherche [un pays],', '[les papiers] qu\'il demande et [le prix] sur place.'],
        etroit ? ['Les réponses se trouvent d\'habitude', 'sur des sites différents.', 'Periple les met au même endroit.'] : ['Les réponses se trouvent d\'habitude sur des sites différents. Periple les met au même endroit.'], etroit ? 120 : 104);
      phrase = { plein: new THREE.Mesh(new THREE.PlaneGeometry(q.ratio, 1), collage(q.image)), ratio: q.ratio };
      titre.plein.renderOrder = phrase.plein.renderOrder = -1; scene.add(titre.plein); plusTard.add(phrase.plein);
    }
    cy0 = VH0 / 2 - (0.17 + rail + dessous);
    // Le mur est plus loin que la valise : on y voit plus large. La phrase tient entre le menu et la poignée, le titre est sorti de l'écran quand elle arrive, et la machine n'y est pas encore
    const demi = VH0 * ratio / 2, recul = (z0 + 1.5) / z0, sommet = cy0 + (VH0 / 2 - (etroit ? 0.45 : 100 / H * VH0)) * recul, pied = cy0 + (V.h + (etroit ? 0.62 : 0.46) - cy0) * recul;
    phrase.h = Math.min(sommet - pied, 1.86 * demi * recul / phrase.ratio); phrase.plein.scale.setScalar(phrase.h); XP = demi * recul + Math.max(titre.l / 2 + 0.35, phrase.h * phrase.ratio / 2 + 0.2); phrase.plein.position.set(XP, (pied + sommet) / 2, -1.5);
    { const k = (z0 - MUR.z) / (z0 + 1.5), y = cy0 + (phrase.plein.position.y - cy0) * k; mur.vide.set(XP, y, (phrase.h * phrase.ratio * k) / 2 + 0.4, phrase.h * k / 2 + 0.3); }
    XM = XP + demi * recul + machine.L + 0.2; XF = XM + machine.L + VH0 * ratio / 2 + 0.7;
    machine.g.position.x = XM;
    // De près, l'écran de contrôle doit couvrir toute la fenêtre
    const f = 2 * Math.tan(VUE * Math.PI / 360), dist = machine.plan + Math.min((M.l - 0.3) / (f * ratio), (M.h - 0.2) / f);
    VH1 = dist * f;
    ECART = etroit ? VH0 * ratio * 0.315 : 3.15;
    const haut = cy0 + VH0 / 2 - (etroit ? 0.5 : 0.66);
    titre.y = etroit ? Math.min(haut - titre.h / 2, V.h + 0.45 + titre.h / 2) : haut - titre.h / 2;
    titre.plein.position.set(0, titre.y, -1.5);
    yield;
    donnees = { W, H, dpr, VH0, cy0, z0, XF, etroit };
    if (suite) yield* suite.mesures(donnees);
  }
  const mesurer = () => { for (const _ of mesures()); };

  // ----- La souris : l'eau la suit (courant.js), les carreaux se lèvent dessous, et un clic fait sauter la valise -----
  let eau = null, decale = 0;                                    // decale : de combien la scène est remontée, une fois son défilement fini
  const saut = { y: 0, v: 0, e: ressort(1, 17, 0.3) }, regard = { x: 0, y: 0 }, etiquette = ressort(0, 6, 0.12, 1e-5), aiguille = ressort(0, 7, 0.35, 0.001), penche = ressort(0, 9, 0.5, 1e-5);
  // Sans souris, un coup de main passe tout seul sur la valise, pour montrer qu'on peut voir à travers. L'eau suit « souris » : c'est lui qu'on déplace
  let vraie = false, passage = 0, enPassage = false, passes = 0, touche = -1e9;
  const hauteurVue = z => 2 * Math.tan(VUE * Math.PI / 360) * (camera.position.z - z);
  const ecranDe = (x, y, z = 0) => { const u = H / hauteurVue(z); return { x: W / 2 + (x - camera.position.x) * u, y: H / 2 - (y - camera.position.y) * u, u }; };
  const surMur = (x, y) => { const u = H / hauteurVue(MUR.z); return { x: camera.position.x + (x - W / 2) / u, y: camera.position.y - (y - decale - H / 2) / u }; };
  if (!calme) {
    addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') { if (!vraie) souris.pose++; vraie = true; } }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { vraie = false; passage = -1.5; });
    addEventListener('pointerdown', ev => { if (ev.pointerType !== 'mouse') touche = performance.now(); }, { passive: true });
    addEventListener('touchmove', () => { touche = performance.now(); }, { passive: true });
    canvas.addEventListener('click', ev => {
      const b = ecranDe(valise.g.position.x, V.h / 2, V.p / 2), u = H / hauteurVue(V.p / 2);
      if (Math.abs(ev.clientX - b.x) < V.l / 2 * u && Math.abs(ev.clientY - decale - b.y) < (V.h / 2 + 0.2) * u && saut.y < 0.02) { saut.v = 3.4; etiquette.vitesse += 5; }
      else if (!suite?.clic(ev.clientX, ev.clientY - decale)) { const m = surMur(ev.clientX, ev.clientY); mur.choc(m.x, m.y, 1.1, 9); window.Sound?.clic?.(); }
    });
  }
  // Où est la trace : les places de la souris depuis qu'une goutte met à disparaître, et de la marge pour le courant qui l'emporte
  const places = [], cadre = [0, 0, 0, 0];
  function suivreTrace(ms) {
    if (calme) return false;
    const d = places.at(-1);
    if (souris.ici && ms - souris.quand < 400 && (!d || d.x !== souris.x || d.y !== souris.y - decale)) places.push({ x: souris.x, y: souris.y - decale, ms });
    while (places.length && ms - places[0].ms > 2600) places.shift();
    const m = 0.24 * H; cadre[0] = cadre[1] = 1e9; cadre[2] = cadre[3] = -1e9;
    for (const q of places) { cadre[0] = Math.min(cadre[0], q.x - m); cadre[1] = Math.min(cadre[1], q.y - m); cadre[2] = Math.max(cadre[2], q.x + m); cadre[3] = Math.max(cadre[3], q.y + m); }
    return places.length > 0;
  }

  // ----- Les sons (sound.js) : chacun part quand le défilement passe son moment, dans un sens ou dans l'autre. Un saut dans la page n'en joue aucun -----
  const ROULEAU = 0.34, son = (nom, ...r) => window.Sound?.[nom]?.(...r);      // distance entre deux rouleaux du tapis
  const MOMENTS = [
    [T.entre[0], () => son('bip'), null],
    [T.ouvre[0] + 0.004, () => son('loquets', true), () => son('loquets', false)],
    ...[2, 1, 0].map((i, k) => { const f = () => son('tic', 0.35 + 0.25 * k, 0.45); return [T.sort[0] + (2 - i) * 0.011 + 0.012, f, f]; }),      // les trois objets sortent
    // Les pays se colorent sur le globe : des notes douces qui montent, comme sur Passeports. Beaucoup pour le passeport français, deux pour l'afghan
    ...[[T.francais, 7], [T.afghan, 2]].flatMap(([[a, b], n]) => Array.from({ length: n }, (_, i) => [a + (b - a) * (i + 1) / (n + 1), () => son('tic', 0.1 + 0.8 * i / 6, 0.3), null])),
  ];
  let pSon = null, tapisSon = 0, imprime = false, marque = 0, vue = false;      // marque : la graduation de la boussole sous l'aiguille
  function sonner(p, tapis, dt) {
    const d = pSon === null ? 1 : p - pSon, deroule = Math.abs(part(T.deroule, p) - part(T.deroule, pSon ?? p)), cran = Math.floor(tapis / ROULEAU);
    if (d && Math.abs(d) < 0.06) for (const [m, aller, retour] of MOMENTS) if (pSon < m && p >= m) aller(); else if (pSon >= m && p < m) retour?.();
    if (cran !== tapisSon && Math.abs(d) < 0.06) son('rouleau');
    const force = Math.abs(d) < 0.06 && dt ? Math.min(1, deroule / dt / 2.2) : 0, sort = force > 0.02;      // le ticket se déroule : le bruit de l'imprimante suit le papier
    if (sort || imprime) son('papier', sort ? force : 0);
    imprime = sort; pSon = p; tapisSon = cran;
  }
  // La boussole (le quiz) : l'aiguille tourne en arrivant, et fait un petit cran à chaque graduation. Elle suit aussi la souris
  function graduer(montree, a) {
    if (montree && !vue) a.vitesse += 26;
    const n = Math.round(a.v / (Math.PI / 6));
    if (montree && n !== marque) son('cran', 0.35, 0.45);
    marque = n; vue = montree;
  }
  const taire = () => { if (imprime) { imprime = false; son('papier', 0); } pSon = null; };

  // ----- Une image -----
  const fiche = un('.pj-fiche'), boiteNoms = un('.pj-noms'), noms = tous('.pj-noms a'), textes = tous('.pj-textes article'), cas = tous('.pj-cas > *');
  const vueAvant = new THREE.Vector3(), murAvant = { x: 0, y: 0, v: 0 };
  let tout = null, p = 0, xAvant = 0, vAvant = 0, lancee = calme, arrivee = calme ? 1 : 0, traceAvant = false;      // arrivee : la valise entre une seule fois, quand la page s'ouvre
  function dessiner(t, dt) {
    mesurer();
    const course = Math.max(1, zone.offsetHeight - H); let but = calme ? 0 : borner(0, 1, defile() / course) * (1 + PLUS);      // de 0 à 1 : la valise. Au-delà : la suite
    // Le panneau n'a pas fini d'écrire : la molette attend. Au doigt, la page file toute seule, alors c'est le dessin qui attend, puis rattrape
    if (suite && !calme) { const l = suite.limite?.map(s => 1 + s / ECRANS) ?? null; if (defilement.retenir(l?.map(v => v / (1 + PLUS) * course) ?? null) && l && tout !== null && Math.abs(but - tout) < 0.25) but = borner(l[0], l[1], but); }
    decale = -Math.max(0, defile() - course);
    // On défile avant que tout soit prêt : la scène attend au dernier endroit complet, puis rattrape
    if (!calme) { const fin = !pretes ? T.phrase[0] * 0.7 : !suite && creerSuite ? 1 : 9; if (but > fin) { but = fin; rattrape = true; } else if (rattrape && Math.abs(but - tout) < 0.01) rattrape = false; }
    tout = tout === null || calme || (Math.abs(but - tout) > 0.25 && !rattrape) ? but : tout + (but - tout) * (1 - Math.exp(-(rattrape ? 6 : suivi) * dt)); p = Math.min(1, tout);      // un saut dans la page ne rejoue pas toute la scène
    if (lancee && arrivee < 1) arrivee = p > 0.05 ? 1 : Math.min(1, arrivee + dt / 1.5);

    // ----- La caméra -----
    const route = XP * part(T.phrase, p) + (XM - XP) * part(T.tapis, p), zoom = part(T.entre, p) - part(T.recule, p), fin = part(T.repart, p);
    const rx = regard.x, ry = regard.y; regard.x += ((vraie ? souris.x / W - 0.5 : 0) - regard.x) * (1 - Math.exp(-5 * dt)); regard.y += ((vraie ? souris.y / H - 0.5 : 0) - regard.y) * (1 - Math.exp(-5 * dt));
    const vh = entre(VH0, VH1, zoom), dist = vh / (2 * Math.tan(VUE * Math.PI / 360)), libre = 1 - zoom;
    U.uTrait.value = borner(0.7, 2.4, (H / vh / 126) ** 0.7);      // le contour suit la taille des objets
    camera.position.set(entre(route, XF, fin), entre(cy0, M.bas + M.h / 2, zoom), dist);      // la caméra ne suit pas la souris : seuls la valise et les objets se tournent vers elle

    const ailleurs = suite ? suite.avancer(dt, (tout - 1) * ECRANS, vraie ? souris : null) : 0;      // de 0 à 1 : le chemin fait vers la suite
    if (ailleurs) { camera.position.x += (suite.place.x - XF) * ailleurs; camera.position.y += (suite.place.y - cy0) * ailleurs; }

    // ----- La valise : le tapis la porte, un clic la fait sauter -----
    const entree = -((1 - borner(0, 1, arrivee)) ** 3) * (VH0 * camera.aspect / 2 + V.l), sortie = part(T.part, p) * (M.l + 3);
    const x = route + entree + sortie, vx = dt ? vAvant + ((x - xAvant) / dt - vAvant) * (1 - Math.exp(-12 * dt)) : 0, ax = dt ? borner(-40, 40, (vx - vAvant) / dt) : 0; xAvant = x; vAvant = vx;      // la vitesse est adoucie : la molette avance par à-coups, et l'élan de chaque image ferait trembler la valise
    let ay = 0;
    if (saut.v || saut.y > 0) { saut.v -= 15 * dt; saut.y += saut.v * dt; ay = -15; if (saut.y <= 0) { const choc = -saut.v; saut.y = 0; saut.v = choc > 1.6 ? choc * 0.32 : 0; saut.e.vitesse -= choc * 0.55; if (choc > 1) mur.choc(x, 0.6, 2.2, choc * 3.6); if (choc > 0.5) son('pose', Math.min(1, choc / 3.4)); ay = choc * 14; } }
    avancer(saut.e, dt);
    const creux = 1.1 * (part(T.descend, p) - part(T.monte, p)); tapis.g.position.y = -creux;
    valise.g.position.set(x, saut.y - creux, 0);
    valise.corps.scale.set(1 + (1 - saut.e.v) * 0.5, saut.e.v, 1);
    const biais = BIAIS * (1 - part(T.droite, p)) + regard.x * 0.3 * libre;
    penche.but = borner(-0.045, 0.045, -ax * 0.0022); avancer(penche, dt);
    valise.corps.rotation.set(0, biais, penche.v);
    { const o = ombres[0], k = 1 - Math.min(0.5, saut.y * 0.7); o.visible = p < (T.ouvre[0] + T.ouvre[1]) / 2; o.position.set(x - 0.2, 0.004 - creux, 0); o.rotation.y = biais; o.scale.set(k, 1, k); }
    valise.porte.rotation.x = part(T.ouvre, p) * 1.75;
    etiquette.vitesse -= ax * 0.09 * dt * 6; avancer(etiquette, dt); valise.fil.rotation.z = borner(-1.2, 1.2, etiquette.v); valise.g.visible = p < T.part[1] + 0.005;
    U.uTapis.value = route + entree + fin * (XF - XM);
    if (lancee && !calme) sonner(p, U.uTapis.value, dt);

    // ----- Les trois objets : rangés, puis montrés un par un, puis posés sur le tapis -----
    const c = part(T.tours[0], p) + part(T.tours[1], p), range = part(T.range, p), D = portrait ? VH1 * camera.aspect * 0.86 : 1.85, yM = M.bas + M.h / 2 + (portrait ? 0.5 : 0.15), grand = portrait ? Math.min(0.9, VH1 * camera.aspect / 1.95) : 0.92;
    const petit = Math.min(1.5, ECART / 1.75);
    objets.forEach((a, i) => {
      a.x.vitesse -= ax * 0.05 * dt * 10; a.y.vitesse += borner(-60, 60, -ay) * 0.03 * dt * 10; a.a.vitesse -= ax * 0.05 * dt * 10 * (i % 2 ? 1 : -1);
      [a.x, a.y, a.a].forEach(q => avancer(q, dt));
      const s = part([T.sort[0] + (2 - i) * 0.011, T.sort[1] + (2 - i) * 0.011], p), loin = Math.min(1, Math.abs(i - c)), g = a.o.g, dehors = 1 - s;      // celui de droite sort en premier
      const dx = a.dans[0] + borner(-0.18, 0.18, a.x.v), px = x - sortie + dx * Math.cos(biais) + a.dans[2] * Math.sin(biais), pz = a.dans[2] * Math.cos(biais) - dx * Math.sin(biais), py = saut.y + a.dans[1] + borner(-0.12, 0.16, a.y.v);
      const cx = XM + (i - c) * D, ech = entre(grand, grand * 0.6, loin), lx = XF + (i - 1) * ECART - (XF - XM) * (1 - fin), ly = -a.o.bas * petit;
      const X1 = entre(cx, lx, range), Y1 = entre(yM + loin * 0.06, ly, range), E1 = entre(ech, petit, range);
      g.position.set(entre(px, X1, s), entre(py, Y1, s) + Math.sin(s * Math.PI) * 0.35, entre(pz, entre(0.35, 0.1, range), s));
      { const e = entre(a.ech, E1, s); g.scale.set(e, e, e * entre(0.62, 1, s)); }
      const o = ombres[i + 1]; o.visible = range > 0.5; o.position.set(X1 - 0.12 * petit, 0.004 - creux, 0.1); o.scale.setScalar(petit);
      g.rotation.set(regard.y * 0.25 * s * (1 - range), regard.x * 0.5 * s + biais * dehors, (a.tour + borner(-0.3, 0.3, a.a.v)) * dehors - Math.sin(s * Math.PI) * 0.16);
    });
    globe.tourne.rotation.y = -Math.PI / 2 - 0.25 + Math.sin(t * 0.35) * 0.3 + 2 * Math.PI * (part([T.phrase[0], T.entre[1]], p) + part([T.monte[0], 1], p));
    { const eteint = part(T.eteint, p); globe.fronts.set(part(T.francais, p) - eteint, part(T.afghan, p) - eteint); }
    { const b = ecranDe(boussole.g.position.x, boussole.g.position.y), vise = vraie ? Math.atan2(-(souris.x - b.x), -(souris.y - decale - b.y)) : Math.sin(t * 0.8) * 0.5; aiguille.but += Math.atan2(Math.sin(vise - aiguille.but), Math.cos(vise - aiguille.but)); avancer(aiguille, dt); boussole.aiguille.rotation.z = aiguille.v - boussole.g.rotation.z; }      // l'aiguille cherche la souris
    { const l = entre(0.35, 1.45, part(T.deroule, p)); ticket.derouler(l, Math.sin(t * 1.4) * 0.012); ticket.rouleau.rotation.x = l / 0.17; }

    // ----- La machine : les lanières s'écartent, la lampe s'allume -----
    const passants = [[x, V.l / 2], ...(range > 0.5 ? objets.map(a => [a.o.g.position.x, 0.6 * petit]) : [])];
    for (const q of machine.lanieres) {
      const lx = XM + q.bord; let pousse = 0;
      for (const [ox, demi] of passants) { const d = ox + demi - lx; if (d > -0.1 && d < 2 * demi + 0.5) pousse = Math.max(pousse, borner(0, 1, (d + 0.1) / 0.5) * borner(0, 1, (2 * demi + 0.5 - d) / 0.3)); }
      q.r.but = pousse * q.touche * (0.95 + 0.08 * Math.sin(q.retard * 2.1)); avancer(q.r, dt); q.p.rotation.z = q.r.v;
    }
    const scanne = x > XM - machine.L - 1.4 && p < 0.97; machine.lampe.plein.material.uniforms.c.value.copy(scanne && Math.sin(t * 9) > 0 ? CLAIR : LAITON);

    // ----- Les textes suivent la scène -----
    const a0 = ecranDe(0, -0.17 - rail / 2 + 0.05, 1.23); fiche.style.transform = `translate(${(a0.x - W / 2).toFixed(1)}px, ${a0.y.toFixed(1)}px) translateY(-50%)`; fiche.style.visibility = a0.x < -W / 2 ? 'hidden' : '';
    const montre = p > T.sort[1] + 0.012 && p < T.range[0] ? Math.round(c) : -1;
    if (lancee && !calme) graduer(montre === 0, aiguille);
    if (!calme) {
      noms.forEach((e, i) => { const b = ecranDe(objets[i].o.g.position.x, -0.17 - rail / 2 + 0.05, 1.23); e.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) translateY(-50%)`; e.style.visibility = fin > 0.02 && zoom < 0.2 ? '' : 'hidden'; });
      boiteNoms.style.clipPath = `inset(-3000px -9000px -3000px ${ecranDe(XM + machine.L, 0, machine.plan).x.toFixed(1)}px)`;      // la machine passe devant les noms
      textes.forEach((e, i) => { e.classList.toggle('vu', i === montre); e.classList.toggle('passe', p >= T.range[0] || (montre >= 0 && i < montre)); });
      const second = p > (T.afghan[0] + T.afghan[1]) / 2; cas.forEach((e, i) => { e.classList.toggle('la', montre === 1 && second === !!i); e.classList.toggle('parti', second && !i); });
    }

    // ----- Le coup de main, quand personne ne tient la souris -----
    const seul = !vraie && !calme && (doigt || passes < 2) && arrivee >= 1 && performance.now() - touche > 2500, cible = p < T.phrase[0] * 1.6 ? ecranDe(x, V.h / 2) : doigt && montre >= 0 ? ecranDe(XM, yM) : null;
    passage = seul && cible ? passage + dt : 0;
    const u = (passage % 3.6) / 1.15, agit = passage > 0 && u < 1;
    if (enPassage && !agit) passes++;
    if (agit) {
      const e = u * u * (3 - 2 * u), dans = p > T.entre[1], l = (dans ? 1.1 : V.l * 1.05) * cible.u, h = (dans ? 0.8 : V.h * 0.6) * cible.u, sens = Math.floor(passage / 3.6) % 2 ? -1 : 1;
      if (!enPassage) souris.pose++;
      Object.assign(souris, { x: cible.x + (e - 0.5) * l * sens, y: decale + cible.y - Math.sin((e - 0.5) * Math.PI * 1.7) * h * 0.5, ici: true, quand: performance.now() });
    } else if (enPassage && !vraie) souris.ici = false;
    enPassage = agit;

    // ----- Le mur : la souris lève les carreaux -----
    if (!calme) {
      if (souris.ici) { const m = surMur(souris.x, souris.y), v = Math.hypot(m.x - murAvant.x, m.y - murAvant.y) / Math.max(dt, 1e-3); murAvant.v += (Math.min(1, v / 7) - murAvant.v) * (1 - Math.exp(-6 * dt)); Object.assign(murAvant, m); mur.lever(m.x, m.y, 0.9 + 0.3 * murAvant.v, (0.8 + 0.4 * murAvant.v) * (1 - zoom)); }
      mur.avancer(dt);
    }
    mur.g.position.x = camera.position.x; if (suite) mur.g.position.y = camera.position.y;
    // L'écran de contrôle, tel qu'on le voit
    const h0 = ecranDe(XM - M.l / 2 + 0.012, M.bas + M.h - 0.012, machine.plan), h1 = ecranDe(XM + M.l / 2 - 0.012, M.bas + 0.012, machine.plan);
    F.uEcran.value.set(h0.x / W, h0.y / H, h1.x / W, h1.y / H); F.uArrondi.value = 0.23 * h0.u * U.uDpr.value;

    // ----- Dessiner -----
    const vif = eau?.avancer(dt, { left: 0, top: decale, width: W, height: H }); if (vif) rendu.resetState();
    F.aEau.value = vif && places.length ? 1 : 0; F.eauTrace.value.sourceTexture = eau?.trace ?? null;
    // En haut de page, si rien ne bouge, l'image d'avant reste bonne : la carte graphique se repose
    const trace = suivreTrace(performance.now()), bouge = aDessiner || trace || traceAvant || mur.vif || arrivee < 1 || p > T.phrase[0] * 0.8 || Math.abs(but - tout) > 1e-5 || suite?.vif || saut.y > 0 || Math.abs(saut.v) + Math.abs(saut.e.vitesse) + Math.abs(etiquette.vitesse) + Math.abs(penche.vitesse) > 0.012 || Math.hypot(regard.x - rx, regard.y - ry) > 2e-5 || camera.position.x !== vueAvant.x;
    // La vue ne défile pas : l'image normale et celle qu'on voit sous l'eau sont refaites à tour de rôle. L'autre a une image de retard, et le travail tombe de moitié
    const posee = trace && traceAvant && !aDessiner && arrivee >= 1 && Math.abs(but - tout) < 1e-4 && camera.position.distanceToSquared(vueAvant) < 1e-8 && saut.y <= 0;
    vueAvant.copy(camera.position); traceAvant = trace;
    if (!bouge) return;
    // Chaque version n'est dessinée que si on en voit un morceau : l'intérieur sous la trace ou dans l'écran, la couleur partout ailleurs
    const m = 0.3 * h0.u, plein = h0.x < -m && h0.y < -m && h1.x > W + m && h1.y > H + m, ecran = h0.x < W && h1.x > 0, aTout = aDessiner;
    aDessiner = false; tour = posee ? 1 - tour : 0;
    if (tour === 0 && (aTout || trace || !plein)) { camera.layers.set(0); rendu.setRenderTarget(cibleA); rendu.setClearColor(0x000000, 0); rendu.clear(); rendu.render(scene, camera); }
    if (aTout || trace || ecran) {
      camera.layers.set(1);
      // Le rectangle utile : autour de la trace, et l'écran de la machine
      const r = aTout ? [0, 0, W, H] : [ecran ? h0.x : W, ecran ? h0.y : H, ecran ? h1.x : 0, ecran ? h1.y : 0]; if (trace && !aTout) { r[0] = Math.min(r[0], cadre[0]); r[1] = Math.min(r[1], cadre[1]); r[2] = Math.max(r[2], cadre[2]); r[3] = Math.max(r[3], cadre[3]); }
      const marge = posee ? W * 0.12 : 0, d = U.uDpr.value, x0 = borner(0, cibleB.width, Math.floor((r[0] - marge) * d) - 2), x1 = borner(0, cibleB.width, Math.ceil((r[2] + marge) * d) + 2), y0 = borner(0, cibleB.height, Math.floor((H - r[3] - marge) * d) - 2), y1 = borner(0, cibleB.height, Math.ceil((H - r[1] + marge) * d) + 2), c = faite, dehors = !c || r[0] < c[0] || r[1] < c[1] || r[2] > c[2] || r[3] > c[3];      // dehors : la trace est sortie de ce qui avait été dessiné, on n'attend pas son tour
      if (!posee || tour === 1 || dehors) {
        faite = [r[0] - marge, r[1] - marge, r[2] + marge, r[3] + marge];
        cibleB.scissorTest = true; cibleB.scissor.set(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); rendu.setRenderTarget(cibleB); rendu.setClearColor(0x000000, 0); rendu.clear(); rendu.render(scene, camera);
      }
    }
    rendu.setRenderTarget(null); rendu.render(finale, oeil);
  }

  // ----- Ce qui est long la première fois, fait avant l'ouverture : seulement ce qu'on voit en arrivant -----
  for (const _ of mesures()) await souffler();
  if (!souffler.presse?.()) await laisserFinir(rendu.getContext());
  await souffler(true);
  await Promise.all([rendu.compileAsync(scene, camera), rendu.compileAsync(finale, oeil)]);
  if (!souffler.presse?.()) {      // personne n'attend : la carte graphique apprend les programmes un par un, sans gêner la page affichée
    const images = new Set(); scene.traverse(o => { for (const { value } of Object.values(o.material?.uniforms ?? {})) if (value?.isTexture) images.add(value); });
    for (const t of images) { rendu.initTexture(t); await souffler(true); }
    await premierDessin(rendu, scene, () => { camera.layers.set(0); rendu.setRenderTarget(cibleA); rendu.clear(); rendu.render(scene, camera); }, souffler);
  }
  const gardes = []; scene.traverse(o => { if (o.isMesh && o.frustumCulled) { gardes.push(o); o.frustumCulled = false; } });      // toutes les formes partent sur la carte graphique, même hors de l'écran
  dessiner(0, 0);
  gardes.forEach(o => { o.frustumCulled = true; });
  aDessiner = true; dessiner(0, 0);
  await laisserFinir(rendu.getContext());

  // ----- Après l'ouverture : l'eau, les objets et la machine, puis le panneau et les données. Par petits morceaux, entre deux images -----
  let morceau = performance.now();
  const doucement = async force => {
    if (page.hidden || 'attendre' in page.dataset) return souffler(force);
    while (window.Pages?.occupe) await new Promise(r => setTimeout(r, 40));      // la page s'ouvre encore
    if (!force && performance.now() - morceau < 4) return;
    await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
    morceau = performance.now();
  };
  async function finir() {
    await doucement(true);
    await preparerAPart(rendu, labo, camera, essai, doucement);
    scene.add(plusTard); aDessiner = true;
    const e = creerEau(rendu.getContext(), { trace: TRACE }); rendu.resetState();
    await e?.chauffer(() => rendu.resetState());
    eau = e; pretes = true;
    if (!creerSuite) return;
    await doucement(true);
    const g = new THREE.Object3D(), s = await creerSuite({ scene: g, camera, canvas, zone, lire, mur, souffler: doucement, decalage: () => decale });
    labo.add(g);
    for (let m = null; m !== donnees;) {      // la fenêtre a changé de taille entre-temps : on recommence
      m = donnees; for (const _ of s.mesures(m)) await doucement();
      await preparerAPart(rendu, labo, camera, essai, doucement);
    }
    scene.add(g); suite = s; aDessiner = true;
  }

  // ----- La vie de la page -----
  let coupe = false, endormie = false, avant = 0;
  page.classList.add('avec-valise');
  canvas.addEventListener('webglcontextlost', () => {              // la carte graphique lâche : les textes prennent la place de la scène
    coupe = true; page.classList.remove('avec-valise');
    for (const e of [fiche, boiteNoms, ...noms]) e.removeAttribute('style');
  });
  if (calme) { new ResizeObserver(() => { if (!coupe && !page.hidden) dessiner(0, 0); }).observe(canvas); return; }
  const lancer = delai => { if (!lancee) { lancee = true; arrivee = -delai / 1.5; } };
  page.addEventListener('page:entree', () => { endormie = false; aDessiner = true; lancer(0.35); });
  page.addEventListener('page:sortie', () => { endormie = true; taire(); if (enPassage) { enPassage = false; souris.ici = false; } });
  const boucle = t => {
    if (coupe || endormie || page.hidden || defile() >= zone.offsetHeight - 1) { avant = 0; if (!page.hidden) taire(); return; }
    dessiner(t, avant ? Math.min(0.05, t - avant) : 0.016); avant = t;
  };
  if (window.gsap) gsap.ticker.add(boucle); else rendu.setAnimationLoop(ms => boucle(ms / 1000));
  page.dataset.suite = '';      // navigation.js : les autres pages attendent, et un lien vers une partie plus bas aussi
  const reste = finir().catch(e => { console.warn('Page Projet :', e); coupe = true; page.classList.remove('avec-valise'); }).finally(() => { delete page.dataset.suite; });
  if (page.hidden) return;
  if (location.hash || scrollY > innerHeight / 2) await reste;      // un F5 au milieu, ou un lien vers une partie : il faut tout
  lancer(0.35);
}
