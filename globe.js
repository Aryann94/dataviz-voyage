// ===== Le globe des passeports : chaque pays est une touche, plus haute quand on y entre facilement =====
// Three.js, sans bibliothèque de globe. Les pays sont découpés en triangles une seule fois. Ensuite, changer de passeport
// revient à écrire 249 couleurs et hauteurs dans une petite texture : la carte graphique déplace tout le relief.
import * as THREE from 'three';
import { creerVol } from './vol.js';
import { premierDessin } from './chauffe.js';
import { creerEau, ONDE, TRACEE, TONS as APLATS } from './courant.js';

// ----- Réglages -----
const RELIEF   = 0.034;                // hauteur d'une touche levée, en part du rayon de la Terre
const PASTILLE = 0.75;                 // rayon des petits pays, en degrés (le même que dans build_globe.py)
const ILE      = [9000, 0.4];          // km² : une île plus petite que ça se lève moins haut (0,4), sinon on n'en voit que la tranche
const DESSUS   = 0.16;                 // une pastille dépasse de ses voisins, sinon le Vatican serait sous l'Italie
const PAS      = 4;                    // degrés : un triangle plus grand serait plat au lieu de suivre la Terre
const VUE      = 24;                   // ouverture de la caméra, en degrés
const DPR_MAX  = 2;
const VAGUE    = { vitesse: 2.3, duree: 2.7 };   // le changement de passeport : radians par seconde, et secondes jusqu'au repos
const ZOOM     = { max: 5, maxTel: 8, cran: 1.6, douceur: 9, loin: 5.5, doigts: 24, seul: 3.4 };   // un cran : une touche ou un bouton. loin : plusieurs crans d'un coup, moins vite. doigts : la Terre colle aux deux doigts. seul : quand le globe s'approche de lui-même, au rythme de sa rotation
const HUBLOT   = 1.045;                // en gros plan, la Terre est vue dans un hublot à peine plus grand qu'elle au repos
const OUVERT   = [1.02, 1.3];          // téléphone : le hublot s'ouvre jusqu'aux bords de l'écran entre ces deux zooms, comptés depuis celui que la page a choisi
const LEVEE    = { survol: 0.3, choix: 0.45, vitesse: 13 };   // la touche survolée ou choisie dépasse des autres
const ETEINT   = { part: 0.92, vitesse: 9, onde: 4 };   // un pays mis de côté : part de papier dans sa couleur, et l'extinction part du passeport (radians par seconde)
const FROTTE   = 2.4;                  // freinage quand on lâche le globe
const LAT_MAX  = 80;
const HOULE    = 0.6;                  // part de l'ondulation de la page Pays : un pays doit rester sous la souris qui le vise
// Le toon de l'astronaute (scene.js) : même soleil, même frontière entre les deux tons. Changer les deux ensemble.
const SOLEIL   = [2, 3, 6];            // droite, haut, vers nous
const FRONTIERE = 0.12;                // SHADE_AT de scene.js (0,56), ramené entre -1 et 1
const TONS     = [0.78, 0.58];         // part de couleur qui reste à une tranche : au soleil, à l'ombre
// Les deux ombres du globe, à bord net comme sur le globe du quiz : où chacune commence (1 face au soleil, -1 à l'opposé), et la part de couleur qui reste à un pays.
// La mer s'assombrit franchement (--sand et --sand-2, les bandes des lettres). Un pays, à peine : sa couleur est la donnée, et sous 0,8 un « visa en ligne » se lirait « visa à demander ».
const OMBRES   = [[0.2, 0.92], [-0.06, 0.84]];
const TRAIT    = [1.7, 2, 2.2];        // px : contour des pays en haut de la touche, à son pied, et bord du globe
const RAD = Math.PI / 180;

const surSphere = (lon, lat) => { const a = lon * RAD, b = lat * RAD; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; };
const ecart = (a, b) => { const p = surSphere(...a), q = surSphere(...b); return Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) / RAD; };
const milieu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const rvb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

// ----- Lecture du TopoJSON : chaque frontière n'y est écrite qu'une fois, en petits écarts -----
function lireMonde(topo) {
  const { scale: [ex, ey], translate: [tx, ty] } = topo.transform;
  const arcs = topo.arcs.map(arc => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * ex + tx, y * ey + ty]; }); });
  const formes = topo.objects.pays.geometries, usage = arcs.map(() => []), rang = i => (i < 0 ? ~i : i);      // usage : les pays de part et d'autre de chaque frontière
  formes.forEach((g, n) => (g.arcs || []).flat(Infinity).forEach(i => usage[rang(i)].push(n)));
  const anneau = (ids, n) => {
    const r = ids.flatMap(i => (i < 0 ? arcs[~i].toReversed() : arcs[i]).slice(0, -1));
    r.voisins = ids.flatMap(i => Array(arcs[rang(i)].length - 1).fill(usage[rang(i)].find(v => v !== n) ?? -1));      // un voisin par côté, -1 pour une côte
    return r;
  };
  return formes.map((g, n) => ({
    ...g.properties,
    morceaux: (!g.type ? [] : g.type === 'Polygon' ? [g.arcs] : g.arcs).map(m => m.map(ids => anneau(ids, n))),
  }));
}

// ----- Les touches : un dessus découpé en triangles, et une tranche le long du bord -----
// place : rang du pays dans la texture. haut : 1 sur le dessus, 0 au pied de la tranche.
// Un point garde sa longitude, sa latitude et sa place sur la sphère : [lon, lat, x, y, z]. La calculer à chaque usage prenait les deux tiers du temps.
const jalon = (lon, lat) => { const [x, y, z] = surSphere(lon, lat); return [lon, lat, x, y, z]; };
const aMiChemin = (a, b) => jalon((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
const COS_PAS = Math.cos(PAS * RAD), long = (a, b) => a[2] * b[2] + a[3] * b[3] + a[4] * b[4] < COS_PAS;
// Une liste de nombres au format de la carte graphique : rien à convertir à la fin. Pleine, elle double.
function creerSuite() {
  let v = new Float32Array(1 << 15), n = 0;
  return {
    ajouter(x) { if (n === v.length) { const w = new Float32Array(2 * n); w.set(v); v = w; } v[n++] = x; },
    ranger() { return v.slice(0, n); },
  };
}
// souffler() : appelée entre deux morceaux, elle rend la main à l'écran quand il le faut (navigation.js)
async function mailler(pays, souffler) {
  const suites = (...noms) => Object.fromEntries(noms.map(n => [n, creerSuite()]));
  const dessus = suites('position', 'place', 'ampleur'), tranche = suites('position', 'place', 'ampleur', 'haut'), bord = suites('bout', 'place', 'ampleur', 'voisin');
  const poser = (suite, p) => { suite.ajouter(p[2]); suite.ajouter(p[3]); suite.ajouter(p[4]); };
  let ampleur = 1;                       // part de la hauteur que prend le morceau en cours
  const km2 = r => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + (x * v - u * y) * Math.cos(y * RAD); }, 0)) / 2 * 12364;
  const rond = ([lon, lat]) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * Math.PI; return [lon + PASTILLE * Math.cos(a) / Math.cos(lat * RAD), lat + PASTILLE * Math.sin(a)]; });

  // Un côté trop long est coupé en deux. La règle ne dépend que du côté : deux triangles voisins restent jointifs.
  function triangle(a, b, c, n) {
    const m = long(a, b) && aMiChemin(a, b), o = long(b, c) && aMiChemin(b, c), p = long(c, a) && aMiChemin(c, a);
    if (m && o && p) { triangle(a, m, p, n); triangle(m, b, o, n); triangle(p, o, c, n); triangle(m, o, p, n); }
    else if (m && o) { triangle(m, b, o, n); triangle(a, m, o, n); triangle(a, o, c, n); }
    else if (o && p) { triangle(o, c, p, n); triangle(b, o, p, n); triangle(a, b, p, n); }
    else if (p && m) { triangle(a, m, p, n); triangle(m, b, c, n); triangle(m, c, p, n); }
    else if (m) { triangle(a, m, c, n); triangle(m, b, c, n); }
    else if (o) { triangle(a, b, o, n); triangle(a, o, c, n); }
    else if (p) { triangle(a, b, p, n); triangle(p, b, c, n); }
    else for (const s of [a, b, c]) { poser(dessus.position, s); dessus.place.ajouter(n); dessus.ampleur.ajouter(ampleur); }
  }
  // La carte est coupée au 180e méridien et au pôle Sud : ce ne sont pas de vrais bords
  const coupure = (a, b) => (Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99) || (a[1] < -89.9 && b[1] < -89.9);
  function cote(a, b, n, voisin) {
    if (coupure(a, b)) return;
    if (long(a, b)) { const m = aMiChemin(a, b); cote(a, m, n, voisin); cote(m, b, n, voisin); return; }
    for (const [s, h] of [[a, 1], [a, 0], [b, 0], [a, 1], [b, 0], [b, 1]]) { poser(tranche.position, s); tranche.place.ajouter(n); tranche.ampleur.ajouter(ampleur); tranche.haut.ajouter(h); }
    poser(bord.bout, a); poser(bord.bout, b); bord.place.ajouter(n); bord.ampleur.ajouter(ampleur); bord.voisin.ajouter(voisin);
  }
  async function forme(anneaux, n) {
    const bouts = anneaux.map(r => r.map(p => jalon(...p))), contours = anneaux.map(r => r.map(p => new THREE.Vector2(...p))), points = bouts.flat();
    let fait = 0;
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contours[0], contours.slice(1))) {
      const [a, b, c] = [points[i], points[j], points[k]];
      const sens = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (sens > 0) triangle(a, b, c, n); else if (sens < 0) triangle(a, c, b, n);
      if (++fait % 256 === 0) await souffler();
    }
    for (const [g, r] of bouts.entries()) r.forEach((p, i) => cote(p, r[(i + 1) % r.length], n, anneaux[g].voisins?.[i] ?? -1));
    await souffler();
  }
  for (const [i, p] of pays.entries()) {
    const aires = p.morceaux.map(m => km2(m[0])), grand = Math.max(...aires);
    for (const [k, m] of p.morceaux.entries()) {
      ampleur = aires[k] < ILE[0] && aires[k] < grand ? ILE[1] : 1;
      await forme(m, i);
    }
    ampleur = p.pastille && !p.voisins.length ? 0.55 : 1;       // seule en mer, une pastille n'a personne à dépasser
    if (p.pastille) await forme([rond(p.centre)], pays.length + p.rang);
  }
  const geometrie = o => {
    const g = new THREE.BufferGeometry();
    for (const [nom, suite] of Object.entries(o)) g.setAttribute(nom, new THREE.BufferAttribute(suite.ranger(), nom === 'position' ? 3 : 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
    return g;
  };
  // Les traits : le même petit rectangle répété pour chaque côté. Une ligne simple ne peut pas dépasser 1 px d'épaisseur.
  const traits = new THREE.InstancedBufferGeometry(), bouts = new THREE.InstancedInterleavedBuffer(bord.bout.ranger(), 6);
  traits.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  traits.setIndex([0, 1, 2, 0, 2, 3]);
  traits.setAttribute('boutA', new THREE.InterleavedBufferAttribute(bouts, 3, 0));
  traits.setAttribute('boutB', new THREE.InterleavedBufferAttribute(bouts, 3, 3));
  for (const nom of ['place', 'ampleur', 'voisin']) traits.setAttribute(nom, new THREE.InstancedBufferAttribute(bord[nom].ranger(), 1));
  traits.instanceCount = traits.attributes.place.count;
  return { dessus: geometrie(dessus), tranche: geometrie(tranche), traits };
}

// ----- Programmes de la carte graphique -----
// La vague part du pays choisi (uSource). Un point garde l'ancien passeport tant qu'elle ne l'a pas atteint (age < 0),
// puis rejoint sa nouvelle hauteur comme un ressort. La couleur change au passage du front, d'un trait net.
const COMMUN = `
  precision highp int; uniform highp sampler2D uPays; uniform vec3 uSource; uniform float uTemps, uRelief;
  vec4 fiche(float place, int ligne) { return texelFetch(uPays, ivec2(int(place + .5), ligne), 0); }      // ligne 0 : ancien passeport, 1 : nouveau, 2 : statut, pastille, éteint
  const vec3 SOLEIL = vec3(${SOLEIL.map(v => (v / Math.hypot(...SOLEIL)).toFixed(4)).join(', ')});
  float jour(float d) { return smoothstep(-.02, .02, d - ${FRONTIERE.toFixed(2)}); }        // 1 au soleil, 0 à l'ombre
  float age(vec3 p) { return uTemps - acos(clamp(dot(p, uSource), -1., 1.)) / ${VAGUE.vitesse.toFixed(2)}; }
`;
const HAUTEUR = `
  attribute float place, ampleur; uniform vec2 uSurvol[2], uChoisi[2]; uniform float uPastille;
  float qui() { return fiche(place, 3).w; }                                  // une pastille répond avec son pays
  vec3 lieu(vec3 p) {                                                        // en gros plan, une pastille rétrécit autour de son centre
    if (fiche(place, 2).y < .5) return p;
    vec3 c = fiche(place, 3).xyz; return normalize(c + (p - c) * uPastille);
  }
  float levee(vec2 v[2]) { return (abs(qui() - v[0].x) < .5 ? v[0].y : 0.) + (abs(qui() - v[1].x) < .5 ? v[1].y : 0.); }
  float niveau(vec3 p) {
    float t = max(age(p), 0.), avant = fiche(place, 0).a, apres = fiche(place, 1).a;
    float ressort = 1. - exp(-5.5 * t) * cos(8.5 * t), houle = .55 * exp(-5. * t) * sin(9. * t);
    float h = (mix(avant, apres, ressort) + houle) * (1. - fiche(place, 2).z);
    h += levee(uSurvol) + levee(uChoisi);
    return max(h, .06) * ampleur;           // jamais sous la mer, même au creux de la vague
  }
`;
// Couleur du pays à cet endroit : l'ancien passeport devant la vague, le nouveau derrière. Un pays éteint prend la couleur du papier.
const TEINTE = `
  uniform vec3 uMer;
  vec3 teinte(float place, float a) {
    vec3 c = fiche(place, a < 0. ? 0 : 1).rgb;
    return mix(c, uMer * .97, fiche(place, 2).z * ${ETEINT.part});
  }
`;
// Les deux ombres, posées l'une sur l'autre. Leur bord ne s'adoucit que sur un pixel.
const OMBRER = `
  float cache(float d, float seuil) { float w = fwidth(d) * .6; return 1. - smoothstep(-w, w, d - seuil); }
  vec3 ombrer(vec3 n, vec3 clair, vec3 une, vec3 deux) { float d = dot(normalize(n), SOLEIL); return mix(mix(clair, une, cache(d, ${OMBRES[0][0].toFixed(3)})), deux, cache(d, ${OMBRES[1][0].toFixed(3)})); }
`;
// L'eau remuée par la souris (courant.js) : elle fait onduler tout ce qui est posé sur la Terre, et laisse sa trace sur la mer et autour, jamais sur un pays
export const onduler = sommet => `${ONDE} uniform float uForme;      // uForme : largeur de l'écran sur sa hauteur
  ${sommet.replace('void main()', 'void placer()')}
  void main() { placer(); vec2 q = gl_Position.xy / gl_Position.w; gl_Position.xy += onde(vec2(.5 + .5 * q.x, .5 - .5 * q.y)) * vec2(2. / uForme, -2.) * ${HOULE.toFixed(2)} * gl_Position.w; }`;
const EAU = `
  ${TRACEE}
  uniform vec2 uEcran; uniform float uDpr;
  vec2 surEau() { vec2 p = gl_FragCoord.xy / uDpr / uEcran; return vec2(p.x, 1. - p.y); }
  float trace() { return dot(tracee(surEau()), vec2(${APLATS.jour.map(v => v.toFixed(2)).join(', ')})); }
`;
const programme = (uniforms, sommet, pixel, options = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: COMMUN + (sommet.includes('modelViewMatrix') ? onduler(sommet) : sommet), fragmentShader: COMMUN + (pixel.includes('teinte(') ? TEINTE : '') + (pixel.includes('ombrer(') ? OMBRER : '') + (pixel.includes('surEau(') || pixel.includes('trace()') ? EAU : '') + pixel, ...options });

// place(W, H) : centre et rayon du globe ; ouvre : au téléphone, le gros plan prend tout l'écran au lieu de rester dans le hublot.
// avantImage(dt) : appelé à chaque image, avant le dessin ; la page y déplace ce qui bouge avec le globe.
// auDessin(part, plein) : après chaque dessin. part : le chemin du zoom, 0 de loin, 1 au plus près. plein : 1 quand le hublot est ouvert en entier.
// gene() : rend (depart, arrivee) => px, de combien les noms des deux pays toucheraient autre chose s'ils étaient écrits à ces deux points [x, y].
export async function creerGlobe(canvas, { monde, place, gene, souffler, calme = false, auSurvol, auChoix, auZoom, auDessin, avantImage }) {
  const pays = lireMonde(monde);
  let pastilles = 0;
  pays.forEach(p => { if (p.pastille) p.rang = pastilles++; });
  const parCode = new Map(pays.map((p, i) => [p.code, i]));
  const parIso3 = new Map(pays.filter(p => p.iso3).map(p => [p.iso3, p]));

  { const f = Math.min(devicePixelRatio || 1, DPR_MAX), [l, h] = canvas.clientWidth ? [canvas.clientWidth, canvas.clientHeight] : [innerWidth, Math.max(innerHeight, 520)]; canvas.width = Math.floor(l * f); canvas.height = Math.floor(h * f); }      // tout de suite à sa taille : l'agrandir ensuite arrêtait la page 0,1 s
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let eau = creerEau(rendu.getContext());              // null en mouvement réduit, ou si la carte graphique ne sait pas faire
  const style = getComputedStyle(document.documentElement);
  const teinte = nom => rvb(style.getPropertyValue(nom).trim());
  const encre = new THREE.Vector3(...teinte('--ink'));

  // ----- La texture : une colonne par pays, puis par pastille. Lignes : ancien passeport, nouveau, statut, centre et pays -----
  const LARGE = pays.length + pastilles, valeurs = new Float32Array(LARGE * 4 * 4);
  const texture = new THREE.DataTexture(valeurs, LARGE, 4, THREE.RGBAFormat, THREE.FloatType);
  const U = {
    uPays: { value: texture }, uSource: { value: new THREE.Vector3(0, 0, 1) }, uTemps: { value: 99 }, uRelief: { value: RELIEF },
    uEncre: { value: encre }, uCreme: { value: new THREE.Vector3(...teinte('--cream')) },
    uSurvol: { value: [new THREE.Vector2(-9, 0), new THREE.Vector2(-9, 0)] }, uChoisi: { value: [new THREE.Vector2(-9, 0), new THREE.Vector2(-9, 0)] }, uPastille: { value: 1 },
    uCentre: { value: new THREE.Vector2() }, uRayons: { value: new THREE.Vector4() }, uDpr: { value: 1 }, uMer: { value: new THREE.Vector3(...teinte('--globe-papier')) }, uOmbre: { value: new THREE.Vector3(...teinte('--sand')) }, uOmbre2: { value: new THREE.Vector3(...teinte('--sand-2')) },
    uLigne: { value: new THREE.Vector3(...teinte('--globe-ligne')) }, uEcran: { value: new THREE.Vector2(1, 1) }, uForme: { value: 1 }, eauVitesse: { value: new THREE.ExternalTexture() }, eauTrace: { value: new THREE.ExternalTexture() }, uBord: { value: 0.1 }, uPixel: { value: 0.004 },
  };
  const eteints = new Float32Array(pays.length), parRang = pays.flatMap((p, i) => (p.pastille ? [i] : []));
  let hauteurs = [];                     // hauteur de chaque pays, pour savoir ce qu'on touche
  pays.forEach((p, i) => {
    const c = surSphere(...(p.centre || [0, 0]));
    p.versCentre = c;
    valeurs.set([...c, i], (3 * LARGE + i) * 4);
    if (p.pastille) valeurs.set([...c, i], (3 * LARGE + pays.length + p.rang) * 4);
  });
  function ecrire(aspect) {              // aspect(iso3) → { couleur: [r, v, b], hauteur: 0 à 1, rang: numéro du statut }
    valeurs.copyWithin(0, LARGE * 4, LARGE * 8);
    const vus = pays.map(p => aspect(p.iso3));
    const poser = (n, { couleur, rang }, hauteur, pastille) => { valeurs.set([...couleur, hauteur], (LARGE + n) * 4); valeurs.set([rang, pastille, eteints[pastille ? parRang[n - pays.length] : n], 0], (2 * LARGE + n) * 4); };
    pays.forEach((p, i) => {
      poser(i, vus[i], vus[i].hauteur, 0);
      if (p.pastille) poser(pays.length + p.rang, vus[i], Math.max(vus[i].hauteur, ...p.voisins.map(c => vus[parCode.get(c)].hauteur)) + DESSUS, 1);
    });
    hauteurs = vus.map(v => v.hauteur);
    texture.needsUpdate = true;
  }

  // ----- La scène -----
  const scene = new THREE.Scene(), terre = new THREE.Group(), camera = new THREE.PerspectiveCamera(VUE, 1, 0.1, 50);
  scene.add(terre);
  const { dessus, tranche, traits } = await mailler(pays, souffler);
  await souffler();
  const poser = (Type, geometrie, matiere) => { const m = new Type(geometrie, matiere); m.frustumCulled = false; terre.add(m); return m; };

  poser(THREE.Mesh, dessus, programme(U, HAUTEUR + `
    varying vec3 vP, vN, vVue; varying float vX;
    void main() { vec3 p = lieu(position); vP = p; vN = normalMatrix * p; vX = place; vec4 v = modelViewMatrix * vec4(p * (1. + uRelief * niveau(p)), 1.); vVue = v.xyz; gl_Position = projectionMatrix * v; }`, `
    uniform vec3 uEncre, uOmbre, uOmbre2; uniform float uBord; varying vec3 vP, vN, vVue; varying float vX;
    void main() {
      float a = age(normalize(vP)), w = fwidth(a), eteint = fiche(vX, 2).z;      // un pays éteint n'a plus de couleur à lire : il prend l'ombre de la mer
      vec3 c = teinte(vX, a) * ombrer(vN, vec3(1.), mix(vec3(${OMBRES[0][1]}), uOmbre / uMer, eteint), mix(vec3(${OMBRES[1][1]}), uOmbre2 / uMer, eteint));
      float front = 1. - smoothstep(.007, .007 + w, abs(a));
      float face = dot(normalize(vN), normalize(-vVue)), lisse = fwidth(face);      // proche de 0 : la surface se dérobe, c'est le bord du globe
      gl_FragColor = vec4(mix(c, uEncre, max(front, 1. - smoothstep(uBord - lisse, uBord, face))), 1.);
    }`, { side: THREE.DoubleSide }));
  const aplat = `uniform vec3 uEncre; void main() { gl_FragColor = vec4(uEncre, 1.); }`;
  // La tranche garde la couleur du pays, assombrie. Son orientation se lit sur l'écran : on ne voit que des tranches tournées vers nous.
  poser(THREE.Mesh, tranche, programme(U, HAUTEUR + `
    attribute float haut; varying vec3 vP, vVue; varying float vX;
    void main() { vec3 p = lieu(position); vP = p; vX = place; vec4 v = modelViewMatrix * vec4(p * (1. + uRelief * niveau(p) * haut), 1.); vVue = v.xyz; gl_Position = projectionMatrix * v; }`, `
    varying vec3 vP, vVue; varying float vX;
    void main() {
      float a = age(normalize(vP)), l = jour(dot(normalize(cross(dFdx(vVue), dFdy(vVue))), SOLEIL));
      gl_FragColor = vec4(teinte(vX, a) * mix(${TONS[1]}, ${TONS[0]}, l), 1.);
    }`, { side: THREE.DoubleSide }));
  const contour = (epais, haut) => poser(THREE.Mesh, traits, programme(U, HAUTEUR + `
    attribute vec3 boutA, boutB; attribute float voisin; uniform vec2 uEcran; uniform float uPixel; varying float vEteint, vSombre;
    float ferme(float n, int ligne) { vec3 c = fiche(n, ligne).rgb; return 1. - step(.3, max(c.r, max(c.g, c.b))); }      // 1 : pays couleur encre
    vec4 pose(vec3 p) {                                                      // vu en biais, un trait s'enfoncerait dans la surface d'à côté : on le rapproche de l'œil
      vec4 v = modelViewMatrix * vec4(p * (1.0008 + uRelief * niveau(p) * ${haut.toFixed(1)}), 1.); vec3 oeil = normalize(-v.xyz);
      float f = dot(normalize(normalMatrix * p), oeil);
      v.xyz += oeil * min(.012, .0012 + uPixel * 1.6 * sqrt(1. - f * f) / max(f, .1));
      return projectionMatrix * v;
    }
    void main() {
      vec4 a = pose(lieu(boutA)), b = pose(lieu(boutB)); vEteint = fiche(place, 2).z;
      int ligne = age(normalize(boutA)) < 0. ? 0 : 1; vSombre = voisin < -.5 ? 0. : ferme(place, ligne) * ferme(voisin, ligne);      // entre deux pays fermés, la frontière s'éclaircit : sinon ils feraient une seule tache
      vec2 sens = (b.xy / b.w - a.xy / a.w) * uEcran; float l = length(sens); sens = l > 1e-4 ? sens / l : vec2(1., 0.);
      vec4 c = mix(a, b, position.x);                                        // chaque bout dépasse un peu : les traits se rejoignent dans les angles
      c.xy += (vec2(-sens.y, sens.x) * position.y + sens * (position.x * 2. - 1.) * .6) * ${epais.toFixed(1)} * (ampleur < .5 ? .45 : 1.) * (1. + levee(uChoisi) * 2.) * (1. - .4 * vEteint) / uEcran * c.w;      // trait plus fin sur les petites îles
      gl_Position = c;
    }`, `uniform vec3 uEncre, uCreme, uLigne; varying float vEteint, vSombre; void main() { gl_FragColor = vec4(mix(mix(uEncre, uCreme, vSombre * .5), uLigne * .92, vEteint), 1.); }`, { side: THREE.DoubleSide }));
  contour(TRAIT[0], 1);
  contour(TRAIT[1], 0);

  // La mer : le papier d'un passeport. Deux familles de lignes ondulées qui se croisent, d'épaisseur constante à l'écran.
  const boule = new THREE.SphereGeometry(1, 160, 100);
  poser(THREE.Mesh, boule, programme(U, `
    varying vec3 vP, vN;
    void main() { vP = position; vN = normalize(normalMatrix * position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position * .9985, 1.); }`, `
    uniform vec3 uMer, uOmbre, uOmbre2, uLigne, uEncre; varying vec3 vP, vN;
    float trait(float f) { float w = length(vec2(dFdx(f), dFdy(f))); return (1. - smoothstep(w * .45, w * 1.25, abs(fract(f) - .5))) * (1. - smoothstep(.22, .4, w)); }
    void main() {
      vec3 p = normalize(vP); float la = asin(p.y), lo = atan(p.x, p.z), t = age(p);
      float onde = t > 0. ? 1.3 * exp(-4.5 * t) * sin(9. * t) : 0.;
      float a = la * 27. + 1.15 * sin(lo * 9.) + .7 * sin(lo * 4. + la * 6.) + onde;
      float b = la * 27. - 1.15 * sin(lo * 9.) + .7 * sin(lo * 4. - la * 6. + 2.) + onde;
      vec3 mer = mix(ombrer(vN, uMer, uOmbre, uOmbre2), uLigne * ombrer(vN, vec3(1.), vec3(.84), vec3(.66)), max(trait(a), trait(b)) * (1. - smoothstep(1.2, 1.4, abs(la))));
      gl_FragColor = vec4(mix(mer, uEncre, trace()), 1.);
    }`));
  poser(THREE.Mesh, boule, programme(U, `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 1.007, 1.); }`, aplat, { side: THREE.BackSide }));

  // L'épaisseur du globe : la même extrusion encre que les lettres des titres, vers la gauche et vers le bas.
  // Dessinée deux fois : derrière la Terre, et devant autour du hublot, qui cache ce qui dépasse en gros plan.
  // uRayons : extrusion, hublot, épaisseur du bord, décalage (px)
  const plan = new THREE.PlaneGeometry(2, 2), cadre = devant => {
    const m = new THREE.Mesh(plan, programme(U, `void main() { gl_Position = vec4(position.xy, 0., 1.); }`, `
      ${ONDE} uniform vec3 uEncre, uCreme; uniform vec2 uCentre; uniform vec4 uRayons;
      void main() {
        vec2 p = gl_FragCoord.xy / uDpr - uCentre - onde(surEau()) * vec2(uEcran.y, -uEcran.y) * ${HOULE.toFixed(2)}, o = vec2(-.03, -.06) * uRayons.w;
        float px = .5 / uDpr, bloc = length(p - o * clamp(dot(p, o) / dot(o, o), 0., 1.)) - uRayons.x;
        float encre = 1. - smoothstep(-px, px, bloc);
        ${devant ? `float d = length(p) - uRayons.y;
        encre = max(encre, (1. - smoothstep(-px, px, d - uRayons.z)) * min(1., uRayons.z / (2. * px)));      // le bord n'est tracé que s'il a une épaisseur, sinon il laisse un cercle pâle
        gl_FragColor = vec4(mix(uCreme, uEncre, max(encre, trace())), smoothstep(-px, px, d + uRayons.z * .5));` : `encre = max(encre, trace()); gl_FragColor = vec4(uEncre * encre, encre);`}
      }`, { depthTest: false, depthWrite: false, transparent: devant, blending: devant ? THREE.NormalBlending : THREE.NoBlending }));
    m.renderOrder = devant ? 10 : -10; m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  cadre(false);
  const hublot = cadre(true);
  await souffler();

  // L'avion est encre, jamais de la couleur d'un statut : elle se lirait comme une donnée
  const vol = creerVol({ terre, U, onduler, soleil: SOLEIL, frontiere: FRONTIERE, calme, encre, clair: encre.clone().lerp(new THREE.Vector3(1, 1, 1), .16), lisere: new THREE.Vector3(...teinte('--cream')) });

  // ----- Cadre : la page dit où est le globe (centre et rayon en px), la caméra s'y place -----
  const etat = { lon: 0, lat: 20, zoom: 1, base: 1 };      // base : le zoom choisi par la page. Au téléphone, s'approcher davantage à la main ouvre le hublot
  let aDessiner = true;
  let W = 0, H = 0, X = 0, Y = 0, R = 1, D = 5, ouvre = false, trou = 1, plein = 0;      // trou : rayon du hublot (px)
  const doux = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  function mesurer(w = canvas.clientWidth, h = canvas.clientHeight) {
    if (!w || !h) return false;
    if (w === W && h === H) return true;
    W = w; H = h;
    const dpr = Math.min(devicePixelRatio || 1, DPR_MAX);
    rendu.setDrawingBufferSize(W, H, dpr);
    U.uEcran.value.set(W, H); U.uForme.value = W / H; U.uDpr.value = dpr;
    situer();
    return true;
  }
  function situer() {                    // le globe change de place ou de taille dans la page
    ({ x: X, y: Y, r: R, ouvre = false } = place(W, H));
    U.uCentre.value.set(X, H - Y);
    cadrer();
  }
  function cadrer() {
    const z = etat.zoom, r = R * z;
    D = 1 / Math.sin(Math.atan(2 * r * Math.tan(VUE / 2 * RAD) / H));          // distance d'où la Terre a ce rayon à l'écran
    U.uPixel.value = 1 / r;                              // taille d'un pixel sur la Terre
    U.uBord.value = Math.sqrt(2 * TRAIT[2] / r);        // orientation de la surface à cette distance du bord
    U.uRelief.value = RELIEF / z ** 0.62;                // de près, une touche aussi haute cacherait ses voisines
    U.uPastille.value = z ** -0.8;
    const pose = R * (1.14 + (HUBLOT - 1.14) * doux(1, 1.12, z)), bords = 1.1 * Math.hypot(Math.max(X, W - X), Math.max(Y, H - Y));
    plein = ouvre ? doux(...OUVERT, z / etat.base) : 0;
    trou = pose + (bords - pose) * plein;
    U.uRayons.value.set(Math.min(r * 1.007, trou), trou, TRAIT[2] * doux(0, 0.05, r / trou - 1), R);      // le bord s'épaissit quand la Terre dépasse
    hublot.visible = z > 1.001;
    camera.aspect = W / H; camera.near = Math.max(0.03, D - 1.45); camera.far = D + 1.2; camera.position.z = D;      // 1.45 : au-dessus du point le plus haut du vol, sinon le fil est coupé au milieu
    camera.setViewOffset(W, H, W / 2 - X, H / 2 - Y, W, H);
    aDessiner = true;
  }

  // ----- Ce qu'il y a sous un point de l'écran : le rayon coupe la Terre, à la hauteur de chaque touche en partant de la plus haute -----
  const retour = new THREE.Matrix4(), point = new THREE.Vector3();
  function surface(x, y, rayon = 1) {      // px → [lon, lat], ou null à côté de la Terre
    const k = 2 * Math.tan(VUE / 2 * RAD) / H, dx = (x - X) * k, dy = (Y - y) * k;
    const a = dx * dx + dy * dy + 1, q = D * D - a * (D * D - rayon * rayon);
    if (q < 0) return null;
    const t = (D - Math.sqrt(q)) / a;
    terre.rotation.set(etat.lat * RAD, -etat.lon * RAD, 0); terre.updateMatrix();
    point.set(dx * t, dy * t, D - t).applyMatrix4(retour.copy(terre.matrix).invert()).normalize();
    return [Math.atan2(point.x, point.z) / RAD, Math.asin(point.y) / RAD];
  }
  for (const p of pays) for (const m of p.morceaux) m.boite = [0, 1].flatMap(c => { const v = m[0].map(q => q[c]); return [Math.min(...v), Math.max(...v)]; });
  const dansAnneau = (r, x, y) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
  const contient = (p, x, y) => p.morceaux.some(m => { const [a, b, c, d] = m.boite; return x >= a && x <= b && y >= c && y <= d && m.reduce((v, r) => v !== dansAnneau(r, x, y), false); });
  function sous(x, y, marge = 2) {         // marge : px ajoutés autour des pastilles, plus pour un doigt
    if (Math.hypot(x - X, y - Y) > Math.min(R * etat.zoom * 1.05, trou)) return null;
    const haut = 1 + U.uRelief.value, ici = surface(x, y, haut) || surface(x, y);
    if (!ici) return null;
    let proche = null, min = PASTILLE * U.uPastille.value + marge / (R * etat.zoom) / RAD;
    for (const p of pays) if (p.pastille) { const e = ecart(p.centre, ici); if (e < min) { min = e; proche = p; } }
    if (proche) return proche;
    for (const niveau of [...new Set(hauteurs)].sort((a, b) => b - a)) {
      const l = surface(x, y, 1 + U.uRelief.value * niveau), p = l && pays.find((q, i) => hauteurs[i] >= niveau - 1e-6 && contient(q, ...l));
      if (p) return p;
    }
    return null;
  }

  // ----- Image : dessinée seulement quand quelque chose a changé -----
  let elan = [0, 0], prise = null, dernier = 0, vague = null, suite = null, tour = null, cap = null, boucle = 0;      // cap : la vue où mène le tour en cours
  let clavier = false, butZoom = 1, butBase = 1, ancre = null, garde = null, extinction = 0, reveil = false, approche = 0, recule = 0, douceur = ZOOM.douceur;      // recule : le zoom à retrouver après une approche automatique
  const zoomMax = () => (ouvre ? ZOOM.maxTel : ZOOM.max);
  let pince = null;                      // deux doigts sur la Terre : leur écart et le zoom au départ, et le lieu qu'ils tiennent
  const butSurvol = [0, 0], butChoix = [0, 0];       // la touche visée monte pendant que la précédente redescend
  function dessiner() {
    terre.rotation.set(etat.lat * RAD, -etat.lon * RAD, 0);
    rendu.render(scene, camera);
  }
  function image(ms) {
    boucle = requestAnimationFrame(image);
    const dt = Math.min(0.05, (ms - dernier) / 1000 || 0);
    dernier = ms;
    if (!mesurer()) return;
    avantImage?.(dt);
    if (!prise && Math.hypot(...elan) > 0.5) {
      tourner(elan[0] * dt, elan[1] * dt);
      elan = elan.map(v => v * Math.exp(-dt * FROTTE));
    }
    approcher(dt);
    if (vol.avancer(dt, R * etat.zoom)) aDessiner = true;
    if (eau?.avancer(dt, () => canvas.getBoundingClientRect())) {      // elle dessine avec le même contexte que three.js, qui doit ensuite tout reprendre à zéro
      rendu.resetState();
      U.eauVitesse.value.sourceTexture = eau.vitesse; U.eauTrace.value.sourceTexture = eau.trace;
      aDessiner = true;
    }
    if (vague || tour) window.Pages?.animer(700);      // les autres pages attendent la fin du mouvement pour se préparer
    if (!aDessiner && !vague && !tour) return;
    aDessiner = false;
    dessiner();
    auDessin?.(Math.log(etat.zoom) / Math.log(zoomMax()), plein);
    if (clavier) { const p = sous(X, Y, 8); survoler(p); auSurvol?.(p, X, Y, true); }      // aux flèches, le pays au centre est annoncé comme sous la souris
  }
  // Tout ce qui rejoint doucement sa valeur : zoom, touches levées, statut mis à part
  function approcher(dt) {
    const vers = (v, but, vitesse, fin = 0.002) => { if (v === but) return but; aDessiner = true; const n = calme ? but : v + (but - v) * (1 - Math.exp(-dt * vitesse)); return Math.abs(n - but) < fin ? but : n; };
    if (etat.zoom !== butZoom || etat.base !== butBase) {
      // Pendant un vol, la Terre tourne d'abord et le zoom suit : sinon les deux pays sortent du hublot et y reviennent
      const suivi = tour && douceur === ZOOM.seul ? Math.max(1, 0.3 / Math.sin(Math.min(90, ecart([etat.lon, etat.lat], cap)) * RAD)) : Infinity;
      etat.base = vers(etat.base, Math.min(butBase, suivi), douceur, 0.001 * butBase);
      etat.zoom = vers(etat.zoom, Math.min(butZoom, suivi), douceur, 0.001 * butZoom);
      cadrer();
      tenir();
    } else if (pince) tenir();
    U.uSurvol.value.forEach((v, i) => { v.y = vers(v.y, butSurvol[i], LEVEE.vitesse); });
    U.uChoisi.value.forEach((v, i) => { v.y = vers(v.y, butChoix[i], LEVEE.vitesse * 0.7); });
    eteindre(dt);
  }
  function tenir() {                     // le point visé reste sous la souris ou entre les doigts
    for (let i = 0; ancre && i < 3; i++) { const l = surface(ancre.x, ancre.y); if (l) tourner((ancre.lon - l[0] + 540) % 360 - 180, ancre.lat - l[1]); }
  }
  // garde(pays) dit qui reste allumé. Le pays survolé se rallume toujours : on voit sa couleur en passant dessus.
  function eteindre(dt) {
    if (!reveil) return;
    extinction += dt; reveil = false;
    const survole = U.uSurvol.value[0].x, o = U.uSource.value;
    pays.forEach((p, i) => {
      const but = !garde || garde(p) || i === survole ? 0 : 1;
      if (eteints[i] === but) return;
      reveil = aDessiner = texture.needsUpdate = true;
      const c = p.versCentre, loin = Math.acos(Math.max(-1, Math.min(1, c[0] * o.x + c[1] * o.y + c[2] * o.z)));
      if (calme) eteints[i] = but;
      else if (extinction * ETEINT.onde > loin) { const n = eteints[i] + (but - eteints[i]) * (1 - Math.exp(-dt * ETEINT.vitesse)); eteints[i] = Math.abs(n - but) < .004 ? but : n; }
      valeurs[(2 * LARGE + i) * 4 + 2] = eteints[i];
      if (p.pastille) valeurs[(2 * LARGE + pays.length + p.rang) * 4 + 2] = eteints[i];
    });
  }
  function zoomer(facteur, x = X, y = Y, lieu) {      // lieu : ce que tiennent deux doigts, [lon, lat]. Il les suit même quand leur écart ne change pas
    const z = Math.max(1, Math.min(zoomMax(), butZoom * facteur));
    clearTimeout(approche); recule = 0; douceur = pince ? ZOOM.doigts : facteur > ZOOM.cran * 1.01 ? ZOOM.loin : ZOOM.douceur;
    if (z === butZoom && !pince) return;
    butZoom = z; butBase = Math.min(butBase, z);
    const l = pince ? lieu : surface(x, y);
    ancre = l && { x, y, lon: l[0], lat: l[1] };
    if (tour) { tour.kill(); tour = null; }
    elan = [0, 0]; aDessiner = true;
    auZoom?.(z, true);                 // true : à la main, pas pendant un vol
  }
  function lever(paire, but, p, hauteur) {
    const n = p ? pays.indexOf(p) : -9, [a, b] = paire.value;
    if (a.x === n) return;
    b.copy(a); a.set(n, 0); but[0] = p ? hauteur : 0; aDessiner = true;
  }
  const survoler = p => { lever(U.uSurvol, butSurvol, p, LEVEE.survol); if (garde) reveil = true; };
  function tourner(lon, lat) {
    etat.lon += lon; etat.lat = Math.max(-LAT_MAX, Math.min(LAT_MAX, etat.lat + lat));
    aDessiner = true;
  }
  const veille = new IntersectionObserver(liste => {      // page cachée : plus aucun calcul
    cancelAnimationFrame(boucle); boucle = 0;
    if (liste.at(-1).isIntersecting) { aDessiner = true; boucle = requestAnimationFrame(image); }
  });

  // La carte graphique a lâché : three.js refait ses images tout seul, l'eau repart de zéro
  canvas.addEventListener('webglcontextlost', () => { eau = U.eauVitesse.value.sourceTexture = U.eauTrace.value.sourceTexture = null; });
  canvas.addEventListener('webglcontextrestored', () => { eau = creerEau(rendu.getContext()); aDessiner = true; });

  // ----- Souris et doigts : on attrape la Terre, on l'approche, on choisit un pays -----
  const degres = px => px / (R * etat.zoom) / RAD * 0.9;
  const ou = ev => { const b = canvas.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  const surTerre = (x, y, marge = 0) => Math.hypot(x - X, y - Y) < Math.min(R * etat.zoom * 1.02, trou) + marge;
  const doigts = new Map();
  const ecartDoigts = () => { const [a, b] = [...doigts.values()]; return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  function saisir(ev) {
    const [x, y] = ou(ev), doigt = ev.pointerType === 'touch';
    if (ev.button || doigts.size > 1 || (!doigts.size && !surTerre(x, y, doigt ? 20 : 0))) return;
    if (!doigt) ev.preventDefault();
    canvas.focus({ preventScroll: true, focusVisible: false });
    tour?.kill(); tour = null; elan = [0, 0]; ancre = null; clearTimeout(approche);
    canvas.setPointerCapture(ev.pointerId);
    doigts.set(ev.pointerId, [x, y]);
    if (doigts.size === 2) { const e = ecartDoigts(); pince = { d: e.d, zoom: butZoom, lieu: surface(e.x, e.y) }; prise = null; return; }
    prise = { x, y, t: ev.timeStamp, debut: [x, y, ev.timeStamp], bouge: false };
  }
  canvas.addEventListener('pointerdown', saisir);
  // Le deuxième doigt compte où qu'il se pose. Sur la frise, il aurait changé d'année
  canvas.parentElement.addEventListener('pointerdown', ev => { if (doigts.size && ev.pointerType === 'touch' && ev.target !== canvas) { ev.stopPropagation(); saisir(ev); } }, true);
  canvas.addEventListener('pointermove', ev => {
    const [x, y] = ou(ev);
    if (doigts.has(ev.pointerId)) doigts.set(ev.pointerId, [x, y]);
    if (pince) { const e = ecartDoigts(); zoomer(pince.zoom * e.d / pince.d / butZoom, e.x, e.y, pince.lieu); return; }
    if (!prise) {
      if (ev.pointerType === 'touch') return;
      clavier = false;
      const p = sous(x, y);
      canvas.classList.toggle('sur', surTerre(x, y)); canvas.classList.toggle('vise', !!p);
      survoler(p); auSurvol?.(p, x, y);
      return;
    }
    if (!prise.bouge) {
      if (Math.hypot(x - prise.debut[0], y - prise.debut[1]) < (ev.pointerType === 'touch' ? 9 : 4)) return;
      prise.bouge = true; canvas.classList.add('tient'); survoler(null); auSurvol?.(null);
    }
    ancre = null;
    const dx = -degres(x - prise.x), dy = degres(y - prise.y), dt = Math.max(1, ev.timeStamp - prise.t) / 1000;
    tourner(dx, dy);
    elan = [0.6 * elan[0] + 0.4 * dx / dt, 0.6 * elan[1] + 0.4 * dy / dt];
    Object.assign(prise, { x, y, t: ev.timeStamp });
  });
  const lacher = ev => {
    if (!doigts.delete(ev.pointerId)) return;
    if (pince) {                         // un des deux doigts se lève : l'autre garde la Terre
      const [x, y] = [...doigts.values()][0];
      pince = null; prise = { x, y, t: ev.timeStamp, debut: [x, y, -1e9], bouge: true };
      const k = butZoom / butBase;       // le hublot ne reste pas à moitié ouvert : il finit son geste, ou revient
      if (ouvre && k > 1 && k < OUVERT[1]) { const point = ancre; zoomer((k < 1.12 ? 1 : OUVERT[1]) / k); ancre = point; }
      return;
    }
    const { bouge, debut } = prise;
    if (calme || ev.timeStamp - prise.t > 80) elan = [0, 0];      // la main s'est arrêtée avant de lâcher : le globe aussi
    prise = null;
    canvas.classList.remove('tient');
    if (!bouge && ev.type === 'pointerup' && ev.timeStamp - debut[2] < 600) auChoix?.(sous(debut[0], debut[1], ev.pointerType === 'touch' ? 10 : 2));
  };
  canvas.addEventListener('pointerup', lacher);
  canvas.addEventListener('pointercancel', lacher);
  canvas.addEventListener('blur', () => { if (clavier) { clavier = false; survoler(null); auSurvol?.(null); } });
  canvas.addEventListener('pointerleave', () => { survoler(null); auSurvol?.(null); });
  canvas.addEventListener('wheel', ev => {
    const [x, y] = ou(ev);
    if (!surTerre(x, y) || (ev.deltaY > 0 && butZoom === 1 && !ev.ctrlKey)) return;      // déjà au plus loin : le geste mène à la page suivante (suite.js)
    ev.preventDefault(); ev.zoome = true;
    zoomer(Math.exp(-Math.max(-60, Math.min(60, ev.deltaY * (ev.deltaMode ? 30 : 1))) * (ev.ctrlKey ? 0.01 : 0.0042)), x, y);
    survoler(null); auSurvol?.(null);
  }, { passive: false });
  canvas.addEventListener('keydown', ev => {
    const pas = 14 / etat.zoom, fleches = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, pas], ArrowDown: [0, -pas] }[ev.key];
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (fleches) { tour?.kill(); tour = null; ancre = null; if (calme) tourner(...fleches); else elan = elan.map((v, i) => Math.max(-3 * pas, Math.min(3 * pas, v / FROTTE + fleches[i])) * FROTTE); clavier = true; aDessiner = true; }
    else if (ev.key === '+' || ev.key === '=') zoomer(ZOOM.cran);
    else if (ev.key === '-') zoomer(1 / ZOOM.cran);
    else if (ev.key === 'Enter' || ev.key === ' ') auChoix?.(sous(X, Y, 8));
    else return;
    ev.preventDefault();
  });

  // ----- Commandes -----
  function viser(iso3, duree = 1.5, { precis = false } = {}) {      // precis : le pays au centre, plutôt qu'une belle vue de sa région
    const [lon, lat] = parIso3.get(iso3).centre;
    regarder(lon, precis ? lat : Math.max(-35, Math.min(35, lat * 0.75)), duree);
  }
  function regarder(lon, lat, duree) {
    ancre = null;
    const but = { lat: Math.max(-LAT_MAX, Math.min(LAT_MAX, lat)), lon: etat.lon + ((lon - etat.lon) % 360 + 540) % 360 - 180 };   // par le chemin le plus court
    tour?.kill(); tour = null; elan = [0, 0];
    if (calme || !duree) { Object.assign(etat, but); aDessiner = true; return; }
    cap = [but.lon, but.lat];
    tour = gsap.to(etat, { ...but, duration: duree, ease: 'power3.inOut', onComplete: () => { tour = null; aDessiner = true; } });
  }
  // Les deux pays que relie l'avion, et comment les montrer ensemble
  let relies = null;
  function approcherSeul(z) {              // sans la main : le hublot reste, ou revient, à sa place
    if (z === butZoom && z === butBase) return;
    ancre = null; douceur = ZOOM.seul; butZoom = butBase = z; aDessiner = true;
    auZoom?.(z);
  }
  // Où tomberait un point de la Terre si la vue était tournée vers [lon, lat] et grossie z fois : [x, y] en px, ou null derrière la Terre ou hors du hublot
  const penche = new THREE.Euler(), essai = new THREE.Vector3();
  function tombe(v, lon, lat, z) {
    const k = H / 2 / Math.tan(VUE / 2 * RAD), d = 1 / Math.sin(Math.atan(R * z / k));      // les mêmes comptes que cadrer()
    essai.copy(v).applyEuler(penche.set(lat * RAD, -lon * RAD, 0));
    const x = k * essai.x / (d - essai.z), y = -k * essai.y / (d - essai.z);
    return essai.z < 1.02 / d || (z > 1.05 && Math.hypot(x, y) > R) ? null : [X + x, Y + y];
  }
  const auCentre = ([x, y]) => Math.hypot(x - X, y - Y) - .86 * R;      // px : négatif quand un pays est bien dans le hublot, pas sur son bord
  // La vue la plus proche de celle-là où les deux noms ont leur place. On cherche autour, par pas de 4 degrés, plus fins en gros plan
  function degager(lon, lat, points, juge) {
    const pas = 4 / butZoom, vus = points(lon, lat, butZoom).map(Boolean);
    let vue = [lon, lat], moins = Infinity;
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
      const [x, y] = [lon + i * pas, lat + j * pas], deux = points(x, y, butZoom);
      if (Math.abs(y) > LAT_MAX || deux.some((p, n) => !p === vus[n])) continue;      // un pays qu'on voyait ne disparaît pas
      const bord = butZoom > 1.05 ? deux.reduce((s, p) => s + (p ? Math.max(0, auCentre(p)) : 0), 0) : 0;
      const note = 10 * (juge(...deux) + bord) + pas * Math.hypot(i, j);
      if (note < moins) { moins = note; vue = [x, y]; }
    }
    return vue;
  }
  function cadrerDeux({ a, b, vers }, { approcher: pres = false, precis = false, entier = false, duree = 0 } = {}) {      // entier : on revient du gros plan
    const w = a.angleTo(b), petit = pres && vers.pastille && w > .25;
    const voisins = Math.min(4, 110 / (w * R));                    // deux pays trop proches à l'écran : on s'approche pour les écarter
    const large = 52 * RAD / etat.zoom, avant = ouvre ? butBase : butZoom;
    const boule = a.clone().multiplyScalar(Math.max(1, vol.ancres().depart.length())), juge = gene?.(), points = (...vue) => [tombe(boule, ...vue), tombe(b, ...vue)];      // boule : le départ, posé un peu au-dessus du sol
    const ici = points(etat.lon, etat.lat, etat.zoom);
    if (!entier && voisins <= etat.zoom && !petit && !precis && ici.every(p => p && auCentre(p) < 0) && !juge?.(...ici)) return;
    if (voisins > 1.05) { recule = entier ? 1 : recule || avant; approcherSeul(Math.max(voisins, recule)); } else if (entier || (etat.zoom > 1.001 && w > large)) { approcherSeul(1); recule = 0; }
    // Au milieu des deux, mais jamais à plus de 50 degrés de la destination
    const k = precis || petit ? 1 : w < 1e-4 ? 1 : 1 - Math.min(w / 2, 50 * RAD) / w, m = a.clone().multiplyScalar(Math.sin((1 - k) * w)).addScaledVector(b, Math.sin(k * w));
    if (m.lengthSq() < 1e-9) m.copy(b);
    m.normalize();
    let vue = [Math.atan2(m.x, m.z) / RAD, Math.asin(m.y) / RAD];
    if (!precis && !petit) {
      vue[1] = Math.max(-40, vue[1] - (16 + .15 * vue[1]) * Math.min(1, w) / butZoom);      // vu d'un peu plus au sud : le vol se dessine en courbe
      if (juge) vue = degager(...vue, points, juge);
    }
    regarder(...vue, Math.max(1.1, duree));
    if (petit) approche = setTimeout(() => { recule ||= butZoom; approcherSeul(Math.max(butZoom, 3.2)); }, calme ? 0 : duree * 600);
  }
  function montrer(iso3, aspect, { anime = true, avance } = {}) {      // avance(iso3 => la vague est-elle passée ?) : appelé à chaque image
    if (vague) {                         // une vague est en route : elle finit plus vite, puis la suivante part
      suite = [iso3, aspect, { avance }];
      vague.timeScale(4);
      return;
    }
    ecrire(aspect);
    U.uSource.value.set(...surSphere(...parIso3.get(iso3).centre));
    if (calme || !anime) { U.uTemps.value = 99; aDessiner = true; avance?.(() => true); return; }
    const o = U.uSource.value, delais = new Map([...parIso3].map(([c, p]) => [c, Math.acos(Math.max(-1, Math.min(1, p.versCentre[0] * o.x + p.versCentre[1] * o.y + p.versCentre[2] * o.z))) / VAGUE.vitesse]));
    U.uTemps.value = 0;
    vague = gsap.to(U.uTemps, { value: VAGUE.duree, duration: VAGUE.duree, ease: 'none', onUpdate: () => avance?.(c => U.uTemps.value >= delais.get(c)), onComplete: () => {
      avance?.(() => true);
      U.uTemps.value = 99; vague = null; aDessiner = true;
      if (suite) { const s = suite; suite = null; montrer(...s); }
    } });
  }
  return {
    montrer, viser,
    replacer() { if (W) situer(); },       // place() répond autre chose qu'avant
    zoomer: sens => zoomer(ZOOM.cran ** sens),
    // Du gros plan au globe entier. Si l'avion relie deux pays, on les retrouve tous les deux
    reculer() { if (relies) cadrerDeux(relies, { entier: true }); else approcherSeul(1); },
    // L'avion va du passeport à la destination (ou rentre, sans destination). La Terre tourne pour montrer les deux pays,
    // sauf si on les voit déjà bien. approcher : depuis la recherche, un pays minuscule est montré de plus près à l'arrivée.
    // garder : au téléphone, le pays touché en gros plan ne fait pas perdre l'endroit où on est. Rend la durée du vol, en secondes.
    relier(de, vers, { approcher = false, precis = false, garder = false } = {}) {
      clearTimeout(approche);
      const a = new THREE.Vector3(...parIso3.get(de).versCentre), b = vers && new THREE.Vector3(...vers.versCentre);
      const duree = vol.relier(a, b);
      aDessiner = true;
      relies = b && { a, b, vers };
      if (!b) { if (recule) { approcherSeul(recule); recule = 0; } } else if (!garder) cadrerDeux(relies, { approcher, precis, duree });
      return duree;
    },
    // Où écrire les noms du départ et de l'arrivée : [x, y] en px, ou null quand le point est derrière la Terre
    ancres() {
      if (!vol.relie) return null;
      const { depart, arrivee } = vol.ancres(), ecran = p => {
        const m = p.clone().applyMatrix4(terre.matrixWorld);
        if (m.z < 1.02 / D) return null;
        m.project(camera);
        const x = (m.x + 1) / 2 * W, y = (1 - m.y) / 2 * H;
        return etat.zoom > 1.05 && Math.hypot(x - X, y - Y) > trou / HUBLOT ? null : [x, y];
      };
      return { depart: ecran(depart), arrivee: ecran(arrivee) };
    },
    choisir: p => lever(U.uChoisi, butChoix, p, LEVEE.choix),
    eclairer(qui) { garde = qui; extinction = 0; reveil = true; },      // qui(pays) : les pays qui gardent leur couleur, ou null pour tous
    pays: iso3 => parIso3.get(iso3),
    ou: iso3 => { const p = parIso3.get(iso3); terre.updateMatrixWorld(); const v = new THREE.Vector3(...p.versCentre).applyMatrix4(terre.matrixWorld).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; },
    noms: () => [...parIso3.values()].map(p => ({ iso3: p.iso3, nom: p.nom })),
    async preparer() {                   // premier dessin hors de l'écran : tout est compilé avant que la page s'ouvre
      const objets = [], cachee = !mesurer();
      scene.traverse(o => { if (o.isMesh) objets.push(o); });
      for (const o of objets) { rendu.compile(o, camera, scene); await souffler(true); }
      await rendu.compileAsync(scene, camera);
      if (cachee) mesurer(innerWidth, Math.max(innerHeight, 520));      // la taille qu'aura la page
      await premierDessin(rendu, scene, dessiner, souffler);
      await eau?.chauffer(() => rendu.resetState());
      dessiner();
      veille.observe(canvas);
    },
    get plein() { return plein; },
    get etat() { return { lon: etat.lon, lat: etat.lat, zoom: etat.zoom, base: etat.base, plein, X, Y, R, vague: !!vague, triangles: rendu.info.render.triangles, W, H }; },
  };
}
