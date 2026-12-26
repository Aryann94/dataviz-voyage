// ===== Page Projet : la partie technique, un panneau de départs accroché au même mur que la valise =====
// Le panneau est une grille de volets. Chaque étape est une image dessinée d'avance, et un volet en montre un morceau.
// Pour changer d'étape, un volet bascule sur quelques lettres au hasard avant de tomber sur le bon morceau. S'il ne change pas, il ne bouge pas.
// Les mêmes phrases sont dans projet.html (#technique), pour les lecteurs d'écran et pour la version sans WebGL.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { borner, ressort, avancer } from './ressort.js';
import { C, MUR, rvb, part, piece } from './projet-objets.js';

const JOURS = 14, POSTES = [['hebergement', 'Les nuits', '#9A90E6'], ['repas', 'Les repas', '#EDA85F'], ['activites', 'Les sorties', '#E57352'], ['transport', 'Les trajets', '#AEB8E8']];
const COLLES = ['JPN', 'EGY', 'ISL', 'BRA'], VISAS = { sans_visa: 'sans visa', e_visa: 'visa en ligne', visa_arrivee: 'visa à l\'arrivée', eta: 'autorisation', visa_requis: 'visa à demander' };      // les quatre pays collés sur la valise
const VOLET = '#2E2B78', VOLET2 = '#282569', CREME = '#FFF7E6', OR = '#F6B871';

// Le déroulé, en écrans défilés après la valise : la caméra lève les yeux, puis sept étapes
const MONTE = [0.3, 1.35], PREMIER = 0.68, PAS = 0.8, ETAPES = 7;
export const ECRANS = MONTE[1] + ETAPES * PAS;

const lireDonnees = async lire => {
  const [prix, notes, pays, visas] = await Promise.all([lire.csv('data/budget.csv'), lire.csv('data/scores.csv'), lire.csv('data/pays.csv'), lire.json('data/visas_historique.json')]);
  const rang = k => visas.codes.indexOf(k), visa = k => visas.statuts[visas.photos.at(-1).matrice[rang('FRA') * visas.codes.length + rang(k)]].statut;      // avec un passeport français
  const jp = l => l.filter(a => a.iso3 === 'JPN'), releve = new Map(jp(prix).filter(l => l.niveau === 'moyen').map(l => [l.categorie, l])), nuit = releve.get('hebergement');
  const D = {
    dollars: `${+nuit.montant_usd_jour} $`, euros: `${(+nuit.montant_eur_jour).toFixed(2).replace('.', ',')} €`,
    postes: POSTES.map(([cle, nom, coul]) => ({ nom, coul, total: Math.round(+releve.get(cle).montant_eur_jour * JOURS) })),
    pays: COLLES.map(k => ({ code: k, nom: pays.find(p => p.iso3 === k).nom_fr, nuit: `${Math.round(+prix.find(l => l.iso3 === k && l.niveau === 'moyen' && l.categorie === 'hebergement').montant_eur_jour)} €`, visa: VISAS[visa(k)], sites: +pays.find(p => p.iso3 === k).unesco_total })),
    notes: notes.length,
  };
  D.total = D.postes.reduce((s, p) => s + p.total, 0);
  if (D.dollars !== '57 $' || D.euros !== '50,65 €' || D.total !== 1742 || D.notes !== 41 || D.pays.some(p => !p.visa || !p.sites)) throw new Error(`Le panneau ne correspond plus aux données : ${JSON.stringify(D)}`);
  return D;
};

// ----- Les images des étapes -----
// Une ligne de texte tient dans une moitié de volet : la charnière ne la coupe jamais. Les hauteurs se comptent donc en demi-rangs (d).
const LETTRES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', LILAS = '#C3CBF2';
function* peindre(D, cols, rangs, cw, ch, large) {
  const parLigne = Math.floor(4096 / (cols * cw)) || 1, L = parLigne * cols * cw, haut = Math.ceil(ETAPES / parLigne) * rangs * ch, H = haut + Math.ceil((LETTRES.length + 1) / Math.floor(L / cw)) * ch;
  const toile = document.createElement('canvas'); toile.width = L; toile.height = H; const g = toile.getContext('2d');
  g.fillStyle = VOLET; g.fillRect(0, 0, L, H); g.textBaseline = 'alphabetic';
  const T = (corps, gras = 700) => { g.font = `${gras} ${corps}px "Bricolage Grotesque"`; }, demi = ch / 2, l = cols * cw, m = cw * (large ? 0.5 : 0.3);
  const cles = [], faces = [];      // cles : ce que montre chaque volet, pour ne pas bouger s'il ne change pas
  const etape = n => {
    const x0 = (n % parLigne) * l, y0 = Math.floor(n / parLigne) * rangs * ch, cle = Array(cols * rangs).fill('');
    faces.push(Array.from({ length: cols * rangs }, (_, i) => [x0 + (i % cols) * cw, y0 + Math.floor(i / cols) * ch])); cles.push(cle);
    const marquer = (x, larg, d, n2, quoi) => { for (let r = Math.floor(d / 2); r < Math.ceil((d + n2) / 2); r++) for (let c = Math.max(0, Math.floor(x / cw)); c < Math.min(cols, Math.ceil((x + larg) / cw)); c++) cle[r * cols + c] += quoi + x + d; };
    const e = {
      // Une ligne, dans une moitié de volet. x : le bord gauche, ou droit si fin. n2 : 2 pour une ligne deux fois plus haute
      ligne(d, texte, coul = CREME, { x = m, taille = 0.86, gras = 700, fin = false, n2 = 1 } = {}) {
        T(demi * n2 * taille, gras); const w = g.measureText(texte).width, X = fin ? x - w : x; g.fillStyle = coul; g.fillText(texte, x0 + X, y0 + (d + n2 / 2) * demi + demi * n2 * taille * 0.3); marquer(X, w, d, n2, texte + coul); return X + w;
      },
      // Un texte qui passe à la ligne tout seul. Rend le demi-rang suivant
      texte(d, texte, coul, o = {}) {
        const { x = m, taille = 0.86, gras = 700 } = o; T(demi * taille, gras);
        const couper = larg => { const q = []; for (const mot of texte.split(' ')) { if (q.length && g.measureText(`${q.at(-1)} ${mot}`).width <= larg) q[q.length - 1] += ` ${mot}`; else q.push(mot); } return q; };
        let larg = l - m - x; const n = couper(larg).length; while (n > 1 && couper(larg * 0.97).length === n) larg *= 0.97;      // des lignes de même longueur
        for (const a of couper(larg)) e.ligne(d++, a, coul, o); return d;
      },
      gros(d, n2, texte, coul) {
        g.font = '400 100px Evori'; const q = g.measureText(texte), corps = Math.min(100 * n2 * demi * 0.84 / q.actualBoundingBoxAscent, 100 * (l - 2 * m) / q.width);
        g.font = `400 ${corps}px Evori`; g.fillStyle = coul; g.fillText(texte, x0 + (l - q.width * corps / 100) / 2, y0 + (d + n2 / 2) * demi + q.actualBoundingBoxAscent * corps / 200);
        marquer(0, l, d, n2, texte);
      },
      barre(d, longueur, coul) { g.fillStyle = coul; g.fillRect(x0 + m, y0 + d * demi + demi * 0.14, longueur * (l - 2 * m), demi * 0.6); marquer(m, longueur * (l - 2 * m), d, 1, coul); },
    };
    return e;
  };
  const max = Math.max(...D.postes.map(p => p.total)), nb = 2 * rangs, note = large ? { taille: 0.8, gras: 600 } : { taille: 0.78, gras: 600 };
  const titre = (e, texte) => { if (!large) return e.texte(0, texte, CREME, { taille: 0.94 }); let taille = 0.7; T(ch * taille); taille *= Math.min(1, (l - 2 * m) / g.measureText(texte).width); e.ligne(0, texte, CREME, { taille, n2: 2 }); };
  const g0 = large ? 2 : 4, g1 = large ? nb - 4 : nb - 9;
  // 1. Le prix trouvé
  let e = etape(0); titre(e, 'J\'ai cherché le prix d\'une nuit au Japon.'); e.gros(g0, g1, D.dollars, OR);
  e.texte(large ? nb - 1 : nb - 4, 'Trouvé sur Budget Your Trip, à la main et avec une IA.', LILAS, note);
  yield;
  // 2. Le même prix, converti
  e = etape(1); titre(e, 'Un script Python l\'a converti en euros.'); e.gros(g0, g1, D.euros, OR);
  e.texte(large ? nb - 1 : nb - 4, 'Puis il a fait pareil pour 40 pays.', LILAS, note);
  yield;
  // 3. Une ligne par pays, une colonne par fichier
  e = etape(2); titre(e, 'Un code par pays relie tous mes fichiers.');
  if (large) {
    const X = [m, l * 0.155, l * 0.375, l * 0.515, l * 0.835]; ['une nuit', 'passeport français', 'Unesco'].forEach((q, i) => e.ligne(3, q, LILAS, { x: X[i + 2], taille: 0.72, gras: 600 }));
    D.pays.forEach((p, i) => [[p.code, OR], [p.nom], [p.nuit], [p.visa], [`${p.sites} sites`]].forEach(([q, c], k) => e.ligne(4 + i * 2, q, c, { x: X[k], taille: 0.52, n2: 2 })));
  } else D.pays.forEach((p, i) => { const d = 4 + i * 4; e.ligne(d, p.code, OR, { taille: 0.94 }); e.ligne(d, p.nom, CREME, { x: m + 1.8 * cw, taille: 0.94 }); e.ligne(d + 1, `${p.nuit}, ${p.visa}, ${p.sites} sites`, LILAS, note); });
  yield;
  // 4. Les prix deviennent un dessin
  e = etape(3); titre(e, `Le site compte ${JOURS} jours, puis dessine.`);
  D.postes.forEach((p, i) => { const d = (large ? 2 : 4) + i * (large ? 2 : 3); e.ligne(d, p.nom, CREME, note); e.ligne(d, `${p.total} €`, CREME, { x: l - m, fin: true, ...note }); e.barre(d + 1, p.total / max, p.coul); });
  e.ligne(nb - 2, 'Total', OR, { taille: 0.6, n2: 2 }); e.ligne(nb - 2, `${D.total} €`, OR, { x: l - m, fin: true, taille: 0.6, n2: 2 });
  yield;
  // 5. Les notes du quiz (scripts/build_scores.py)
  e = etape(4); titre(e, 'Le quiz donne six notes à chaque pays.');
  [['Culture', 'sites de l\'Unesco'], ['Nature', 'forêts, espaces vides'], ['Villes', 'très grandes villes'], ['Prix', '100 = le moins cher'], ['Distance', 'depuis Paris'], ['Mer', 'côtes et chaleur']].forEach(([a, b], i) => {
    if (large) { const x = m + (i % 3) * l * 0.335, d = 3 + Math.floor(i / 3) * 3; e.ligne(d, a, OR, { x, taille: 0.98 }); e.ligne(d + 1, b, CREME, { x, ...note }); }
    else { const d = 4 + i * 2; e.ligne(d, a, OR, { taille: 0.86 }); e.ligne(d, b, CREME, { x: l - m, fin: true, ...note }); }
  });
  if (large) { e.ligne(nb - 3, `Le premier des ${D.notes} pays a 100, le dernier a 0.`, CREME, note); e.ligne(nb - 2, 'Le pays le plus proche de tes réponses gagne.', LILAS, note); }
  else e.texte(e.texte(nb - 4, `Le premier des ${D.notes} pays a 100, le dernier a 0.`, CREME, note), 'Le pays le plus proche de tes réponses gagne.', LILAS, note);
  yield;
  // 6. La règle de chaque page, et ce qu'elle ne sait pas
  e = etape(5); titre(e, 'Chaque page suit une règle simple.');
  [['Quiz', 'Il compare tes réponses aux notes des pays.', `Il connaît ${D.notes} pays seulement.`], ['Globe', 'Il colore les pays selon ton visa.', 'Visas de février 2026, en partie vérifiés à la main.'], ['Budget', 'Il multiplie les prix par tes jours.', 'L\'avion n\'est pas compté.']].forEach(([a, b, c], i) => {
    if (large) { const d = [2, 6, 10][i]; e.ligne(d, a, OR, { taille: 0.64, n2: 2 }); e.ligne(d, b, CREME, { x: l * 0.235, taille: 0.84 }); e.ligne(d + 1, c, LILAS, { x: l * 0.235, ...note }); }
    else { const d = 3 + i * 6; e.ligne(d, a, OR, { taille: 0.94 }); e.texte(e.texte(d + 1, b, CREME, note), c, LILAS, note); }
  });
  yield;
  // 7. Les outils
  e = etape(6); titre(e, 'Fait en HTML, CSS et JavaScript, avec :');
  [['Python', 'range les données'], ['SPARQL', 'lit Wikidata'], ['mapshaper', 'allège la carte'], ['Three.js', 'dessine la 3D'], ['D3', 'trace les cartes'], ['GSAP', 'anime les pages'], ['Lenis', 'adoucit la molette'], ['Web Audio', 'joue les sons'], ['GitHub', 'met en ligne']].forEach(([a, b], i) => {
    if (large) { const x = m + (i % 3) * l * 0.335, d = 3 + Math.floor(i / 3) * 3; e.ligne(d, a, OR, { x, taille: 0.98 }); e.ligne(d + 1, b, CREME, { x, ...note }); }
    else { const d = 3 + i * 2; e.ligne(d, a, OR, { taille: 0.86 }); e.ligne(d, b, CREME, { x: l - m, fin: true, ...note }); }
  });
  yield;
  // Le tambour : les lettres qui passent entre deux
  T(Math.min(ch * 0.8, cw * 1.2)); const capit = g.measureText('H').actualBoundingBoxAscent, parRang = Math.floor(L / cw), ou = i => [(i % parRang) * cw, haut + Math.floor(i / parRang) * ch]; g.textAlign = 'center';
  const roue = [...LETTRES].map((t, i) => { const [x, y] = ou(i); g.fillStyle = i % 5 ? CREME : OR; g.fillText(t, x + cw / 2, y + (ch + capit) / 2); return [x, y]; }), vierge = ou(LETTRES.length);
  const t = new THREE.CanvasTexture(toile); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return { t, faces, cles, roue, vierge, L, H };
}

// ----- Les volets : une seule forme répétée. Trois morceaux par volet : le haut du suivant, le bas de l'actuel, et la moitié qui tombe -----
const matiereVolets = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { image: { value: null }, uTaille: { value: new THREE.Vector2() }, uFace: { value: new THREE.Vector2() }, uToile: { value: new THREE.Vector2() }, encre: { value: rvb(C.encre) } },
  vertexShader: `attribute float sorte; attribute vec2 aOu, aDe, aVers; attribute float aT; uniform vec2 uTaille; varying vec2 vP, vFace; varying float vS, vA, vBas;
    void main() {
      float y = position.y, h = uTaille.y * .5; vec3 p = vec3(position.x * uTaille.x, 0., 0.); vS = sorte; vA = aT;
      bool tombe = sorte > 1.5; float bas = sorte > .5 && !tombe || tombe && aT > 1.5708 ? 1. : 0.;
      if (tombe) { p.y = cos(aT) * y * h; p.z = sin(aT) * y * h + .012; } else p.y = (bas > .5 ? -y : y) * h;
      vFace = sorte < .5 || tombe && bas > .5 ? aVers : aDe; vBas = bas; vP = vec2(position.x + .5, y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p + vec3(aOu, 0.), 1.);
    }`,
  fragmentShader: `uniform sampler2D image; uniform vec2 uFace, uToile, uTaille; uniform vec3 encre; varying vec2 vP, vFace; varying float vS, vA, vBas;
    float net(float s, float v) { float w = fwidth(v) * .7 + 1e-4; return smoothstep(s - w, s + w, v); }
    void main() {
      float v = vBas > .5 ? .5 + vP.y * .5 : .5 - vP.y * .5;      // de haut en bas du volet
      vec3 b = texture2D(image, vec2(vFace.x + vP.x * uFace.x, uToile.y - vFace.y - v * uFace.y) / uToile).rgb;
      // Le bord de la demi-carte, arrondi du côté libre
      vec2 t = vec2(uTaille.x, uTaille.y * .5), q = abs(vec2(vP.x - .5, vP.y - .46)) * t - vec2(.484, .485) * t + .1 * uTaille.x; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .1 * uTaille.x;
      float dans = 1. - net(0., d); if (vP.y < .5 && abs(vP.x - .5) < .484) dans = net(.02, vP.y);
      vec3 repos = mix(encre, b, .62);      // au repos, le trait entre deux volets s'efface pour laisser lire
      // Une tranche au bas de chaque volet, puis l'ombre de la moitié qui tombe : des aplats à bord net
      if (vBas > .5) b *= mix(vec3(1.), vec3(.74, .72, .82), net(.91, vP.y));
      else b = mix(b, b * 1.07 + .012, vS < 1.5 || vA < .02 ? 1. : 0.);
      if (vS > 1.5) { float o = vA < 1.5708 ? step(.3, vA) + step(.9, vA) : step(vA, 2.5); b *= 1. - .17 * o; }
      else if (vS > .5) { float o = sin(vA) * (vA < 1.5708 ? .75 : 1.); b *= 1. - .34 * step(.03, vA) * (1. - net(o, vP.y)); }
      else b *= 1. - .3 * step(.03, vA) * step(vA, .8);
      if (dans < .5 && vS > 1.5) discard;
      gl_FragColor = vec4(mix(vA > .001 ? encre : repos, b, dans), 1.);
    }`,
});
function creerVolets() {
  const geo = new THREE.InstancedBufferGeometry(), p = [], s = [];
  for (const k of [0, 1, 2]) for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]]) { p.push(x, y, 0); s.push(k); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('sorte', new THREE.Float32BufferAttribute(s, 1));
  const m = new THREE.Mesh(geo, matiereVolets); m.frustumCulled = false; return m;
}

// La suite de la valise (projet-valise.js) : même mur, même caméra
export async function creerPanneau({ scene, camera, canvas, zone, lire, mur, souffler }) {
  const D = await lireDonnees(lire), N = ETAPES;
  const pendu = new THREE.Group(), volets = creerVolets(); pendu.add(volets); scene.add(pendu);
  let W = 0, H = 0, cols, rangs, cellules = [], dessin, decor = null, lampes = [], G, ombre, etape = -1, montre = -1, loin = true;

  const carre = (f, x0, y0, x1, y1, r) => { f.moveTo(x0 + r, y0); f.lineTo(x1 - r, y0); f.quadraticCurveTo(x1, y0, x1, y0 + r); f.lineTo(x1, y1 - r); f.quadraticCurveTo(x1, y1, x1 - r, y1); f.lineTo(x0 + r, y1); f.quadraticCurveTo(x0, y1, x0, y1 - r); f.lineTo(x0, y0 + r); f.quadraticCurveTo(x0, y0, x0 + r, y0); return f; };
  const noir = new THREE.MeshBasicMaterial({ color: new THREE.Color(...rvb(C.encre).toArray()) });
  function monter(l, h, etroit) {      // l, h : la grille
    if (decor) { pendu.remove(decor); decor.traverse(m => m.geometry?.dispose()); }
    decor = new THREE.Group(); pendu.add(decor); lampes = [];
    const e = 0.13, L = l / 2 + e, HH = h / 2 + e, enc = 0.028, ens = etroit ? 0.44 : 0.46;
    piece(decor, new RoundedBoxGeometry(2 * L, 2 * HH, 0.62, 4, 0.12), '#8C97D6', { z: -0.33, rx: null, trait: 3.4 });
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(l + 0.12, h + 0.12), noir); m.position.z = 0.002; decor.add(m); }
    const bord = (a, b) => { const s = carre(new THREE.Shape(), -L - a, -HH - a, L + a, HH + a, 0.15); s.holes.push(carre(new THREE.Path(), -l / 2 - 0.03 + b, -h / 2 - 0.03 + b, l / 2 + 0.03 - b, h / 2 + 0.03 - b, 0.07)); return s; };
    piece(decor, new THREE.ExtrudeGeometry(bord(0, 0), { depth: 0.13, bevelEnabled: false, curveSegments: 8 }), C.machine, { rx: null, trait: 0, toonPlus: { relief: [0, 0, L, HH, 0.028] } });
    decor.add(new THREE.Mesh(new THREE.ExtrudeGeometry(bord(enc, enc), { depth: 0.12, bevelEnabled: false, curveSegments: 8 }), noir));
    // L'enseigne : le titre de la partie, et une lampe par étape
    const le = etroit ? 2 * L - 0.3 : 4.5, ye = HH + ens / 2 - 0.05, px = 260;
    piece(decor, new RoundedBoxGeometry(le, ens, 0.4, 4, 0.1), C.laiton, { y: ye, z: -0.12, rx: null, trait: 3.2, toonPlus: { relief: [0, 0, le / 2, ens / 2, 0.032] } });
    const c = document.createElement('canvas'); c.width = Math.round(le * px); c.height = Math.round(ens * px); const g = c.getContext('2d');
    g.fillStyle = C.encre; g.font = `700 ${(etroit ? 0.215 : 0.25) * px}px "Bricolage Grotesque"`; g.textBaseline = 'middle'; g.fillText('Explication technique', 0.2 * px, c.height / 2 - 0.012 * px);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(le, ens), new THREE.MeshBasicMaterial({ map: t, transparent: true, premultipliedAlpha: true, depthWrite: false })); m.position.set(0, ye, 0.085); m.renderOrder = 12; decor.add(m);
    for (let i = 0; i < N; i++) { const q = piece(decor, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 24).rotateX(Math.PI / 2), C.encre, { x: le / 2 - (etroit ? 0.795 : 1.36) + i * (etroit ? 0.115 : 0.19), y: ye + 0.012, z: 0.1, rx: null, trait: 2.4 }); if (etroit) q.scale.setScalar(0.75); lampes.push(q.plein.material.uniforms.c); }
    // Les deux câbles
    for (const s of [-1, 1]) { piece(decor, new THREE.CylinderGeometry(0.028, 0.028, 6, 10), C.encre, { x: s * L * 0.78, y: HH + 3, z: -0.33, rx: null, trait: 1.5 }); piece(decor, new RoundedBoxGeometry(0.26, 0.14, 0.24, 3, 0.05), C.cuir, { x: s * L * 0.78, y: HH + 0.05, z: -0.33, rx: null, trait: 2.6 }); }
    // Son ombre sur le mur
    if (ombre) { scene.remove(ombre); ombre.geometry.dispose(); }
    ombre = new THREE.Mesh(new THREE.ShapeGeometry(carre(new THREE.Shape(), -L, -HH, L, HH + ens - 0.05, 0.16)), new THREE.MeshBasicMaterial({ color: new THREE.Color(...rvb('#3A2F55').toArray()), transparent: true, opacity: 0.2, depthWrite: false })); ombre.renderOrder = 11; scene.add(ombre);
  }
  const allumer = () => lampes.forEach((c, i) => { c.value = rvb(i <= etape ? '#FFF7E6' : '#7A4A2A'); });

  const place = { x: 0, y: 0 };
  function* mesures({ W: l, H: h, dpr, VH0: VH, cy0, z0, XF, etroit }) {
    W = l; H = h; const ratio = W / H, u = H / VH;
    const bas = etroit ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-h')) || 96) + 22 : 0.05 * H + 8, sommet = etroit ? 24 : 74;
    cols = etroit ? 8 : 16; rangs = etroit ? 10 : 6;
    const dispoH = (H - bas - sommet) / u - 0.46 - 0.26, dispoL = (etroit ? 0.93 : 0.8) * VH * ratio - 0.3, ch = Math.min(dispoH / rangs, dispoL / cols / 0.62), cw = Math.min(ch * (etroit ? 0.9 : 0.8), dispoL / cols);
    G = { l: cw * cols, h: ch * rangs, cw, ch };
    place.x = XF + 0.5 * VH * ratio; place.y = cy0 + 0.9 * VH;
    G.x = place.x; G.y = place.y + VH / 2 - (sommet / u + 0.41 + 0.13 + G.h / 2 + (dispoH - G.h) / 2);
    const px = borner(60, 128, Math.round(cw * u * dpr)), py = 2 * Math.round(px * ch / cw / 2);
    dessin?.t.dispose(); dessin = yield* peindre(D, cols, rangs, px, py, !etroit); yield;
    const m = matiereVolets.uniforms; m.image.value = dessin.t; m.uTaille.value.set(cw, ch); m.uFace.value.set(px, py); m.uToile.value.set(dessin.L, dessin.H);
    const n = cols * rangs, geo = volets.geometry; geo.instanceCount = n;
    const at = (nom, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nom, a); return a.array; };
    const ou = at('aOu', 2), de = at('aDe', 2), vers = at('aVers', 2), T = at('aT', 1); volets.position.z = 0.02;
    cellules = Array.from({ length: n }, (_, i) => { const c = i % cols, r = Math.floor(i / cols); ou[i * 2] = (c + 0.5) * cw - G.l / 2; ou[i * 2 + 1] = G.h / 2 - (r + 0.5) * ch; return { i, c, r, x: ou[i * 2], y: ou[i * 2 + 1], cle: null, but: dessin.vierge, face: dessin.vierge, reste: 0, attend: 0, t: 0, tombe: false }; });
    Object.assign(dessin, { de, vers, T }); monter(G.l, G.h, etroit); allumer();
    montre = -1; if (etape >= 0) afficher(etape, true);
    tourner(0); poserPanneau();
  }

  // ----- Faire tourner les volets -----
  const hasard = () => dessin.roue[Math.floor(Math.random() * dessin.roue.length)], DUREE = 0.095;
  function afficher(n, direct = false) {
    if (n === montre) return;
    const avant = montre; montre = n;
    for (const q of cellules) {
      const f = dessin.faces[n][q.i], k = dessin.cles[n][q.i], pareil = avant >= 0 && k === q.cle; q.cle = k; q.but = f;
      if (direct) { Object.assign(q, { face: f, tombe: false, t: 0, reste: 0, attend: 0, etape: false }); continue; }
      if (pareil && !q.tombe && !q.reste) { q.face = f; continue; }      // même lettre : le volet ne bouge pas
      q.etape = true; q.muet = false; q.reste = (k ? 3 : 2) + Math.floor(Math.random() * 4); if (!q.tombe) q.attend = q.c * 0.016 + q.r * 0.045 + Math.random() * 0.05;
    }
  }
  let enCours = false;      // les lettres d'une nouvelle étape tournent encore
  let entendu = false;      // les volets ne claquent que si on voit le panneau
  function tourner(dt) {
    let vif = false, tombes = 0; enCours = false;
    for (const q of cellules) {
      if (q.reste > 0 || q.tombe) {
        vif = true;
        if (q.attend > 0) q.attend -= dt;
        else {
          if (!q.tombe) { q.tombe = true; q.t = 0; q.suite = q.reste > 1 ? hasard() : q.but; q.fin = q.reste <= 1; q.duree = q.fin ? DUREE * 1.5 : DUREE * (0.85 + Math.random() * 0.3); }
          q.t += dt / q.duree;
          if (q.t >= 1) {
            if (!q.muet) tombes++;
            q.face = q.suite; q.reste = Math.max(0, q.reste - 1);
            if (q.reste) { q.t -= 1; q.suite = q.reste > 1 ? hasard() : q.but; q.fin = q.reste <= 1; if (q.fin) q.duree = DUREE * 1.5; } else { q.tombe = false; q.t = 0; if (q.face !== q.but) q.reste = 1; }
          }
        }
      }
      if (q.etape) { if (q.reste > 0 || q.tombe) enCours = true; else q.etape = false; }
      // Le volet part doucement, tape en bas et rebondit un peu au dernier tour
      let a = 0; if (q.tombe) { const t = q.t; a = q.fin ? (t < 0.68 ? (t / 0.68) ** 2 * Math.PI : Math.PI - Math.sin((t - 0.68) / 0.32 * Math.PI) * 0.34) : t ** 1.7 * Math.PI; }
      const i = q.i, s = q.tombe ? q.suite : q.face; dessin.de[2 * i] = q.face[0]; dessin.de[2 * i + 1] = q.face[1]; dessin.vers[2 * i] = s[0]; dessin.vers[2 * i + 1] = s[1]; dessin.T[i] = a;
    }
    for (const n of ['aDe', 'aVers', 'aT']) volets.geometry.attributes[n].needsUpdate = true;
    if (tombes && entendu) window.Sound?.volets?.(tombes);
    return vif;
  }

  // ----- La souris fait tourner les volets qu'elle touche. Un clic lance une vague -----
  const tourX = ressort(0, 5, 0.9, 1e-4), tourY = ressort(0, 5, 0.9, 1e-4), balance = ressort(0, 5, 0.14, 1e-4), rayon = new THREE.Raycaster(), plan = new THREE.Plane(), pt = new THREE.Vector3(), avant = { x: 0, y: 0, la: false };
  const local = (x, y) => { rayon.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, camera); plan.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).transformDirection(pendu.matrixWorld), pendu.position); return rayon.ray.intersectPlane(plan, pt) ? pendu.worldToLocal(pt.clone()) : null; };
  const frole = (x, y) => { const p = local(x, y); if (!p) return; const c = Math.floor((p.x + G.l / 2) / G.cw), r = Math.floor((G.h / 2 - p.y) / G.ch); if (c < 0 || r < 0 || c >= cols || r >= rangs) return; const q = cellules[r * cols + c]; if (!q.reste && !q.tombe) { q.reste = 3; q.attend = 0; q.muet = true; } };      // muet : au passage de la souris, le bruit fatiguait vite
  function clic(x, y) {
    if (loin) return false;
    camera.updateMatrixWorld(); const p = local(x, y); if (!p || Math.abs(p.x) > G.l / 2 + 0.2 || Math.abs(p.y) > G.h / 2 + 0.2) return false;
    for (const q of cellules) if (!q.reste && !q.tombe) { q.reste = 3; q.muet = false; q.attend = Math.hypot(q.x - p.x, q.y - p.y) * 0.16; }
    balance.vitesse += borner(-1, 1, p.x) * 0.12; tourX.vitesse -= 0.5; return true;
  }

  const poserPanneau = () => { pendu.position.set(G.x, G.y, 0); pendu.rotation.set(tourX.v - 0.03, tourY.v, balance.v * 0.2); ombre.position.set(G.x - 0.5 + tourY.v * 0.6, G.y - 0.62, MUR.z + 0.02); ombre.rotation.z = pendu.rotation.z; pendu.updateMatrixWorld(); };
  const suite = {
    ecrans: ECRANS, place, mesures, clic, vif: false,
    // Tant que les lettres tournent, on ne quitte pas l'étape : entre quels écrans défilés on peut aller. Dedans, on défile librement
    get limite() { return enCours && !loin && etape >= 0 ? [etape ? MONTE[1] + etape * PAS + 0.005 : -1e3, MONTE[1] + (etape + 1) * PAS - 0.01] : null; },
    // s : les écrans défilés depuis la fin de la valise. Rend le chemin fait par la caméra, de 0 à 1
    avancer(dt, s, souris) {
      const chemin = part(MONTE, s); loin = s < MONTE[0];
      pendu.visible = ombre.visible = !loin; if (loin) { suite.vif = false; return 0; }
      const n = s < PREMIER ? -1 : borner(0, N - 1, Math.floor((s - MONTE[1]) / PAS));
      if (n >= 0 && n !== etape) { etape = n; afficher(n); allumer(); balance.vitesse += 0.03; }
      const la = !!souris?.ici && chemin > 0.6; tourX.but = la ? (souris.y / H - 0.5) * 0.09 : 0; tourY.but = la ? (souris.x / W - 0.5) * 0.16 : 0;
      if (la && avant.la && (souris.x !== avant.x || souris.y !== avant.y)) { const d = Math.ceil(Math.hypot(souris.x - avant.x, souris.y - avant.y) / 14), m = Math.min(d, 30); for (let i = 1; i <= m; i++) frole(avant.x + (souris.x - avant.x) * i / m, avant.y + (souris.y - avant.y) * i / m); }
      avant.la = la; if (la) { avant.x = souris.x; avant.y = souris.y; }
      let vif = false; for (const r of [tourX, tourY, balance]) vif = avancer(r, dt) || vif;
      entendu = chemin > 0.4 && s < ECRANS + 0.5;
      suite.vif = tourner(dt) || vif || chemin < 1; poserPanneau(); return chemin;
    },
  };
  return suite;
}
