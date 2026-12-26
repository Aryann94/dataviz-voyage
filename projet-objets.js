// ===== Page Projet : la valise, ses trois objets, la machine et le mur, dessinés avec three.js =====
// Chaque pièce existe en deux versions : en couleur (couche 0) et vue de l'intérieur, en aplats pêche (couche 1). projet-valise.js les anime et choisit laquelle montrer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COTES } from './relief.js';
import { borner, ressort } from './ressort.js';

// ----- Réglages -----
export const VUE = 24;                                  // ouverture de la caméra, en degrés
export const V = { l: 3.1, h: 1.92, p: 1 };              // la valise : largeur, hauteur, profondeur
export const TRACE = 0.065;                             // la trace de la souris : la même largeur que sur l'accueil (REVEAL, scene.js)
export const BIAIS = 0.36;                              // la valise se montre de trois quarts, le côté gauche à l'ombre comme sous les lettres
export const MUR = { z: -2.2, pas: 0.62, haut: 0.22, cols: 48, rangs: 24 };      // le mur de carreaux. haut : de combien un carreau se soulève, en carreaux
export const C = {
  encre: '#0D0D33', creme: '#FFF7E6', touche: '#FFF3DD', sable: '#CFC6B5', sable2: '#A39A8C',
  corail: '#D8694A', cuir: '#8A3B2A', laiton: '#EDA85F', tapis: '#383585', tapis2: '#2B2970', machine: '#AEB8E8', machine2: '#786DC8', papier: '#FFFBF0',
};
const X = { fond: '#FDEBD6', clair: '#FFF6E8', moyen: '#F6C093', fort: '#D8694A', trait: '#EBCDAC' };      // l'intérieur : des aplats pêche et l'encre, rien de transparent. Tout ce qui n'est pas la valise ou un objet reste en dehors

export const entre = (a, b, t) => a + (b - a) * t;
export const part = ([a, b], p) => { const t = borner(0, 1, (p - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
export const rvb = hex => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));

export const U = { uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uTapis: { value: 0 }, uTrait: { value: 1 } };

// ----- Matières -----
export const SOMMETS = `varying vec3 vN, vO, vNo; varying vec2 vUv; varying vec3 vM;
void main() { vUv = uv; vO = position; vNo = normal; vN = mat3(modelMatrix) * normal; vec4 m = modelMatrix * vec4(position, 1.); vM = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }`;
// Toon : la couleur, puis deux ombres à bord net.
//   relief : [centre x, centre y, demi-largeur, demi-hauteur, bande] : les deux bandes d'ombre au bas de la face avant, comme sous les lettres du titre
//   vagues : { images, fronts } : d'autres images, qui remplacent la première derrière un front à bord net (0 : pas encore là, 1 : passé)
//   couture : distance de la couture au bord ; cuirs : ombres des sangles et des coins, liseré clair en haut
const toon = (couleur, { image = null, coupe = false, deux = false, bandes = false, relief = null, couture = 0, cuirs = false, vagues = null } = {}) => new THREE.ShaderMaterial({
  uniforms: { ...U, c: { value: rvb(couleur) }, c2: { value: rvb(C.tapis2) }, image: { value: image }, uR: { value: new THREE.Vector4(...(relief ?? [0, 0, 1, 1])) }, uB: { value: relief?.[4] ?? 0 }, uCouture: { value: couture }, ...(vagues && { im2: { value: vagues.images[0] }, im3: { value: vagues.images[1] ?? vagues.images[0] }, fronts: vagues.fronts }) },
  alphaToCoverage: coupe, side: deux ? THREE.DoubleSide : THREE.FrontSide, defines: { ...(image && { IMAGE: 1 }), ...(coupe && { COUPE: 1 }), ...(bandes && { BANDES: 1 }), ...(relief && { RELIEF: 1 }), ...(couture && { COUTURE: 1 }), ...(cuirs && { CUIRS: 1 }), ...(vagues && { VAGUES: vagues.images.length }) },
  vertexShader: SOMMETS,
  fragmentShader: `uniform sampler2D im2, im3; uniform vec2 fronts; uniform vec3 c, c2; uniform vec4 uR; uniform sampler2D image; uniform float uTapis, uB, uCouture; varying vec3 vN, vO, vNo; varying vec2 vUv; varying vec3 vM;
    float net(float s, float v) { float w = fwidth(v) * .7 + 1e-4; return smoothstep(s - w, s + w, v); }
    float entre(float a, float b, float v) { return net(a, v) * (1. - net(b, v)); }
    float arrondi(vec2 p, vec2 d, float r) { vec2 q = abs(p) - d + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    void main() {
      vec3 b = c;
      #ifdef IMAGE
        vec4 t = texture2D(image, vUv);
        #ifdef COUPE
          float bord = clamp((t.a - .5) / max(fwidth(t.a), 1e-3) + .5, 0., 1.); if (bord <= 0.) discard; t.rgb /= max(t.a, .01);
        #endif
        b = t.rgb;
        #ifdef VAGUES
          float ou = dot(normalize(vN), normalize(vec3(1., .3, .25))); vec2 f = fronts * 2.2 - 1.1;
          #if VAGUES == 1
            f.x = f.y;
          #endif
          b = mix(b, texture2D(im2, vUv).rgb, 1. - net(f.x, ou));
          #if VAGUES == 2
            b = mix(b, texture2D(im3, vUv).rgb, 1. - net(f.y, ou));
          #endif
          b = mix(b, vec3(.051, .051, .2), max(1. - net(.03, abs(ou - f.x)), 1. - net(.03, abs(ou - f.y))));
        #endif
      #endif
      #ifdef BANDES
        float r = abs(fract((vM.x - uTapis) / .8) - .5) * .8; b = mix(c2, c, net(.05, r));
      #endif
      vec3 soleil = normalize(vec3(2.6, 3.4, 4.4)), n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
      float l = dot(n, soleil), o1 = 1. - net(.42, l), o2 = 1. - net(.02, l), clair = 0.;
      #ifdef RELIEF
        vec2 q = vO.xy - uR.xy; float y = q.y + uR.w, face = step(.7, vNo.z);
        #ifdef CUIRS
          for (float i = -1.; i < 2.; i += 2.) { o1 = max(o1, face * entre(i * .82 - .21, i * .82, q.x)); for (float j = -1.; j < 2.; j += 2.) o1 = max(o1, face * (1. - net(0., arrondi(q - vec2(i, j) * (uR.zw - .22) + vec2(.075, .075), vec2(.26), .17)))); }
          clair = face * entre(uR.w - .11, uR.w - .07, q.y) * .32;
        #endif
        o1 = max(o1, face * (1. - net(2. * uB, y))); o2 = max(o2, face * (1. - net(uB, y)));
        #ifdef COUTURE
          vec2 m = abs(abs(q) - uR.zw + uCouture), tiret = step(abs(fract(q.yx / .12) - .5), vec2(.3));
          float fil = max((1. - net(.011, m.x)) * tiret.x, (1. - net(.011, m.y)) * tiret.y) * step(max(abs(q.x) - uR.z, abs(q.y) - uR.w), -uCouture + .012);
          b = mix(b, vec3(1., .9, .76), face * fil * .6);
        #endif
      #endif
      b = mix(b, vec3(1., .95, .88), clair * (1. - o1));
      gl_FragColor = vec4(mix(mix(b, b * vec3(.81, .78, .81), o1), b * vec3(.61, .56, .63), o2), 1.);
      #ifdef COUPE
        gl_FragColor.a = bord;
      #endif
    }`,
});
// Le contour encre : la même forme, un peu plus grande, vue de dos. Toujours la même épaisseur à l'écran
const encres = new Map();
const encre = px => encres.get(px) ?? encres.set(px, new THREE.ShaderMaterial({
  uniforms: { ...U, uPx: { value: px }, c: { value: rvb(C.encre) } }, side: THREE.BackSide,
  vertexShader: `uniform vec2 uRes; uniform float uDpr, uPx, uTrait; void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); vec2 n = (normalMatrix * normal).xy; float l = length(n); p.xy += n / max(l, 1e-4) * smoothstep(0., .25, l) * uPx * uTrait * uDpr * 2. / uRes * p.w; gl_Position = p; }`,
  fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.); }',
})).get(px);
// Une pièce : sa version en couleur, son contour, et sa version vue de l'intérieur
export function piece(parent, geo, couleur, { rx = X.moyen, trait = 3, x = 0, y = 0, z = 0, toonPlus, visible = true } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const pose = (m, couche) => { m.layers.set(couche); g.add(m); return m; };
  g.plein = pose(new THREE.Mesh(geo, typeof couleur === 'string' ? toon(couleur, toonPlus) : couleur), 0);
  if (trait) { const m = pose(new THREE.Mesh(geo, encre(trait)), 0); if (rx) m.layers.enable(1); }
  if (rx) g.rayon = pose(new THREE.Mesh(geo, typeof rx === 'string' ? toon(rx, toonPlus) : rx), 1);
  g.visible = visible;
  return g;
}
// Une couleur à plat, posée dans l'ordre où on la donne. alpha 0 : du décor, que la souris ne montre pas hors de l'écran
const plat = (couleur, alpha = 1) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Vector4(...rvb(couleur), alpha) } }, vertexShader: SOMMETS, fragmentShader: 'uniform vec4 c; void main() { gl_FragColor = c; }' });
const encreCoque = encre(5.5).clone(); encreCoque.depthTest = encreCoque.depthWrite = false; Object.assign(encreCoque.uniforms, U);
const boite = (l, h, p, r = 0.05, n = 4) => new RoundedBoxGeometry(l, h, p, n, Math.min(r, l / 2 - 1e-3, h / 2 - 1e-3, p / 2 - 1e-3));

// ----- Dessins faits dans un canvas -----
function dessin(l, h, peindre) {
  const c = document.createElement('canvas'); c.width = l; c.height = h;
  peindre(c.getContext('2d'), l, h);
  const t = new THREE.CanvasTexture(c);
  t.premultiplyAlpha = true; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  return t;
}
const EVORI = px => `400 ${px}px Evori`, TEXTE = (px, gras = 700) => `${gras} ${px}px "Bricolage Grotesque"`, MONO = px => `600 ${px}px ui-monospace, Consolas, monospace`;
export const image = src => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = src; });

// Le titre, avec la recette de relief.js. Il n'a pas d'intérieur
export function peindreTitre(lignes, corps) {
  const e = corps * 0.03, dx = -0.035 * corps, dy = 0.07 * corps, m = Math.ceil(corps * 0.14), mes = document.createElement('canvas').getContext('2d');
  mes.font = EVORI(corps);
  const haut = mes.measureText('E').actualBoundingBoxAscent, pas = haut * 1.2, larg = Math.max(...lignes.map(l => mes.measureText(l).width)), L = Math.ceil(larg + 2 * m), H = Math.ceil(haut + pas * (lignes.length - 1) + 2 * m);
  const lettres = lignes.flatMap((l, i) => [...l].map((t, k) => ({ t, x: m + (larg - mes.measureText(l).width) / 2 + mes.measureText(l.slice(0, k)).width, y: m + haut + i * pas }))).filter(a => a.t !== ' ').reverse();
  const plein = dessin(L, H, g => {
    const c = document.createElement('canvas'); c.width = L; c.height = H; const o = c.getContext('2d');
    g.font = o.font = EVORI(corps); g.lineJoin = 'round'; g.lineWidth = 2 * e;
    for (const { t, x, y } of lettres) {
      g.fillStyle = g.strokeStyle = C.encre;
      for (let k = Math.ceil(dy); k >= 0; k--) { const u = k / Math.ceil(dy); g.strokeText(t, x + dx * u, y + dy * u); g.fillText(t, x + dx * u, y + dy * u); }
      o.clearRect(0, 0, L, H);
      const clair = o.createLinearGradient(0, y - haut, 0, y); clair.addColorStop(0, '#FFFFFF'); clair.addColorStop(1, '#FDF1D7');
      o.fillStyle = clair; o.fillText(t, x, y);
      o.save(); o.globalCompositeOperation = 'source-atop'; o.beginPath(); o.rect(0, Math.round(y - haut * 0.3), L, H); o.clip();
      for (const [h, coul] of [[0, C.sable2], [0.03, C.sable], [0.06, clair]]) { o.fillStyle = coul; for (const c of h ? COTES : [0]) o.fillText(t, x + corps * h * c, y - corps * h); }
      o.restore();
      g.drawImage(c, 0, 0);
    }
  });
  return { plein, ratio: L / H };
}

// La phrase du mur. Un morceau entre crochets est surligné
export function peindrePhrase(lignes, suite, corps) {
  const mes = document.createElement('canvas').getContext('2d'), petit = corps * 0.5, pas = corps * 1.22, pas2 = petit * 1.32, m = corps * 0.2, nue = l => l.replace(/[[\]]/g, '');
  const large = (l, f) => { mes.font = f; return mes.measureText(l).width; }, L = Math.ceil(2 * m + Math.max(...lignes.map(l => large(nue(l), TEXTE(corps, 800))), ...suite.map(l => large(l, TEXTE(petit, 500))))), H = Math.ceil(2 * m + pas * lignes.length + corps * 0.3 + pas2 * suite.length);
  return { ratio: L / H, image: dessin(L, H, c => {
    c.textBaseline = 'middle';
    lignes.forEach((l, i) => { c.font = TEXTE(corps, 800); const y = m + pas * (i + 0.5); let x = (L - c.measureText(nue(l)).width) / 2;
      for (const mot of l.split(/(\[[^\]]*\])/)) { const t = nue(mot), w = c.measureText(t).width; if (mot[0] === '[') { c.fillStyle = X.moyen; c.beginPath(); c.roundRect(x - corps * 0.1, y - corps * 0.5, w + corps * 0.2, corps * 1.04, corps * 0.16); c.fill(); } c.fillStyle = C.encre; c.fillText(t, x, y + corps * 0.02); x += w; } });
    c.font = TEXTE(petit, 500); c.textAlign = 'center'; suite.forEach((l, i) => c.fillText(l, L / 2, m + pas * lignes.length + corps * 0.3 + pas2 * (i + 0.5)));
  }) };
}

// ----- La valise -----
export function creerValise(affiches) {
  const g = new THREE.Group(), corps = new THREE.Group(), porte = new THREE.Group(); g.add(corps);
  const demi = boite(V.l, V.h, V.p / 2, 0.2, 6);
  const coque = { relief: [0, 0, V.l / 2, V.h / 2, 0.085], cuirs: true, couture: 0.15 };
  piece(corps, demi, C.corail, { y: V.h / 2, z: -V.p / 4, rx: null, trait: 5.5 });
  // Vue de l'intérieur : la coque et ses coins forment une seule silhouette, d'abord les contours, puis les aplats par-dessus
  const aplat = plat(X.moyen), coque1 = (ou, geo, x, y, z) => [encreCoque, aplat].forEach((m, i) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.layers.set(1); o.renderOrder = 1 + i; ou.add(o); });
  coque1(corps, demi, 0, V.h / 2, -V.p / 4); coque1(porte, demi, 0, V.h / 2 - 0.06, V.p / 4);
  porte.position.y = 0.06; corps.add(porte);                     // le couvercle tourne autour de son bas
  const dy = V.h / 2 - 0.06;
  piece(porte, demi, C.corail, { y: dy, z: V.p / 4, rx: null, trait: 5.5, toonPlus: coque });
  const coin = boite(0.52, 0.52, V.p / 2 + 0.05, 0.17, 5);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const [ou, y0, z] of [[corps, V.h / 2, -V.p / 4], [porte, dy, V.p / 4]])
    piece(ou, coin, C.cuir, { x: sx * (V.l / 2 - 0.22), y: y0 + sy * (V.h / 2 - 0.22), z, rx: null, trait: 3.4, toonPlus: { relief: [0, 0, 0.26, 0.26, 0.05] } }), coque1(ou, coin, sx * (V.l / 2 - 0.22), y0 + sy * (V.h / 2 - 0.22), z);
  const sangle = boite(0.24, V.h + 0.05, V.p / 2 + 0.07, 0.06), boucle = boite(0.4, 0.3, 0.1, 0.07), trou = boite(0.2, 0.12, 0.12, 0.04);
  for (const x of [-0.82, 0.82]) {
    piece(corps, sangle, C.cuir, { x, y: V.h / 2, z: -V.p / 4, rx: null });
    piece(porte, sangle, C.cuir, { x, y: dy, z: V.p / 4, rx: null, toonPlus: { relief: [0, 0, 0.12, V.h / 2 + 0.025, 0.06] } });
    piece(porte, boucle, C.laiton, { x, y: dy + 0.5, z: V.p / 2 + 0.07, rx: null, toonPlus: { relief: [0, 0, 0.2, 0.15, 0.036] } });
    piece(porte, trou, C.cuir, { x, y: dy + 0.5, z: V.p / 2 + 0.09, rx: null, trait: 1.6 });
  }
  // La poignée
  const arc = new THREE.CatmullRomCurve3([[-0.42, 0], [-0.4, 0.2], [-0.24, 0.33], [0, 0.36], [0.24, 0.33], [0.4, 0.2], [0.42, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const tube = new THREE.TubeGeometry(arc, 40, 0.075, 12), pied = boite(0.24, 0.12, 0.3, 0.05); coque1(corps, tube, 0, V.h, 0);
  piece(corps, tube, C.cuir, { y: V.h, rx: null, trait: 4.2 });
  for (const x of [-0.42, 0.42]) { coque1(corps, pied, x, V.h + 0.03, 0); piece(corps, pied, C.laiton, { x, y: V.h + 0.03, rx: null, toonPlus: { relief: [0, 0, 0.12, 0.06, 0.02] } }); }
  // Les autocollants : les affiches du site
  affiches.forEach(([im, nom, x, y, l, h, a]) => {
    const e = 220, W = Math.round(l * e * 1.5), H = Math.round(h * e * 1.5), t = dessin(W, H, c => {
      const m = 5, d = 13, r = 28, b = 15, x0 = m + d * 0.6, w = W - x0 - m, h1 = H - 2 * m - d; c.lineWidth = 8; c.strokeStyle = c.fillStyle = C.encre;      // la tranche part à gauche et en bas, comme sous les lettres
      for (let i = d; i >= 0; i--) { c.beginPath(); c.roundRect(x0 - i * 0.6, m + i, w, h1, r); c.fill(); c.stroke(); }
      c.beginPath(); c.roundRect(x0, m, w, h1, r); c.save(); c.clip(); for (const [i, coul] of [[0, C.sable2], [6, C.sable], [12, C.touche]]) { c.fillStyle = coul; c.beginPath(); c.roundRect(x0, m - i, w, h1, r); c.fill(); } c.restore(); c.stroke();
      const bas = H * 0.2, ih = h1 - bas - 2 * b, iw = w - 2 * b, k = Math.max(iw / im.width, ih / im.height);
      c.save(); c.beginPath(); c.roundRect(x0 + b, m + b, iw, ih, r - 12); c.clip(); c.drawImage(im, x0 + b + (iw - im.width * k) / 2, m + b + (ih - im.height * k) / 2, im.width * k, im.height * k); c.restore();
      c.fillStyle = C.encre; c.textAlign = 'center'; let px = bas * 0.72; c.font = EVORI(px); while (c.measureText(nom).width > iw * 0.92) c.font = EVORI(px -= 1); c.fillText(nom, x0 + w / 2, m + h1 - bas * 0.36);
    });
    const p = piece(porte, new THREE.PlaneGeometry(l, h), toon(C.creme, { image: t, coupe: true }), { x, y: dy + y, z: V.p / 2 + 0.012, rx: null, trait: 0 });
    p.rotation.z = a;
  });
  // La doublure, au fond de la valise
  const fond = d => { const f = new THREE.Shape(), a = V.l / 2 - 0.17 + d, b = V.h / 2 - 0.17 + d, k = 0.14 + d; f.moveTo(-a + k, -b); f.lineTo(a - k, -b); f.quadraticCurveTo(a, -b, a, -b + k); f.lineTo(a, b - k); f.quadraticCurveTo(a, b, a - k, b); f.lineTo(-a + k, b); f.quadraticCurveTo(-a, b, -a, b - k); f.lineTo(-a, -b + k); f.quadraticCurveTo(-a, -b, -a + k, -b); return new THREE.ShapeGeometry(f, 8); };
  const tissu = toon(X.clair, { relief: [0, 0, V.l / 2 - 0.17, V.h / 2 - 0.17, 0.05] }); tissu.depthTest = tissu.depthWrite = false;
  [[0.022, plat(C.encre)], [0, tissu]].forEach(([d, m], i) => { const o = new THREE.Mesh(fond(d), m); o.position.y = V.h / 2; o.layers.set(1); o.renderOrder = 3 + i; corps.add(o); });
  // L'étiquette pend à la poignée
  const fil = new THREE.Group(); fil.position.set(0.41, V.h + 0.12, V.p / 2 + 0.16); corps.add(fil);
  const mot = dessin(300, 460, (c, L, H) => { c.beginPath(); c.moveTo(80, 8); c.lineTo(L - 80, 8); c.lineTo(L - 8, 90); c.lineTo(L - 8, H - 8); c.lineTo(8, H - 8); c.lineTo(8, 90); c.closePath(); c.fillStyle = C.touche; c.fill(); c.lineWidth = 12; c.strokeStyle = C.encre; c.stroke(); c.beginPath(); c.arc(L / 2, 62, 18, 0, 7); c.fillStyle = C.encre; c.fill(); c.textAlign = 'center'; c.font = EVORI(150); c.fillText('PER', L / 2, 280, 250); c.fillStyle = C.corail; c.fillRect(34, 320, L - 68, 26); c.fillStyle = C.machine2; c.fillRect(34, 362, (L - 68) * 0.6, 26); });
  piece(fil, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), C.encre, { y: -0.08, trait: 0, rx: null });
  piece(fil, new THREE.PlaneGeometry(0.36, 0.55), toon(C.creme, { image: mot, coupe: true, deux: true }), { y: -0.4, trait: 0, rx: null });
  return { g, corps, porte, fil };
}

// ----- Les trois objets, centrés sur leur milieu, hauts d'environ 1,5 -----
export const AXES = [['culture', 'Culture'], ['nature', 'Nature'], ['villes', 'Villes'], ['prix', 'Prix'], ['distance', 'Distance'], ['mer', 'Mer']];
export function creerBoussole(notes) {
  const g = new THREE.Group(), R = 0.68, profil = [[0, -0.13], [R - 0.08, -0.13], [R - 0.02, -0.1], [R, -0.03], [R, 0.05], [R - 0.03, 0.12], [R - 0.08, 0.14], [R - 0.12, 0.12], [R - 0.13, 0.07], [0, 0.07]].map(p => new THREE.Vector2(...p));
  const corps = piece(g, new THREE.LatheGeometry(profil, 64), C.laiton, { rx: X.moyen, trait: 5 }); corps.rotation.x = Math.PI / 2;
  const cadran = rx => dessin(1024, 1024, (c, L) => {
    const m = L / 2, ang = i => -Math.PI / 2 + i * Math.PI / 3, r = L * 0.31, forme = f => { c.beginPath(); AXES.forEach((_, i) => c.lineTo(m + Math.cos(ang(i)) * r * f(i), m + Math.sin(ang(i)) * r * f(i))); c.closePath(); };
    c.lineJoin = 'round';
    { c.beginPath(); c.arc(m, m, m - 2, 0, 7); c.fillStyle = rx ? X.clair : C.papier; c.fill(); }
    if (!rx) { c.save(); c.clip(); c.lineWidth = 60; c.strokeStyle = C.sable; c.beginPath(); c.arc(m + 26, m - 26, m + 6, 0, 7); c.stroke(); c.restore(); }
    c.strokeStyle = rx ? X.trait : C.sable; c.lineWidth = 6;
    for (const k of rx ? [0.25, 0.5, 0.75, 1] : [0.5, 1]) { forme(() => k); c.stroke(); }
    AXES.forEach((_, i) => { c.beginPath(); c.moveTo(m, m); c.lineTo(m + Math.cos(ang(i)) * r, m + Math.sin(ang(i)) * r); c.stroke(); });
    forme(i => notes[i] / 100); c.fillStyle = rx ? X.moyen : C.corail; c.fill(); c.strokeStyle = C.encre; c.lineWidth = 14; c.stroke();
    c.beginPath(); c.arc(m, m, m - 9, 0, 7); c.lineWidth = 14; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = C.encre;
    AXES.forEach(([, nom], i) => { const d = r * (i % 3 ? 1.27 : 1.24), x = m + Math.cos(ang(i)) * d, y = m + Math.sin(ang(i)) * d; c.font = rx ? TEXTE(84, 800) : TEXTE(48); c.fillText(rx ? notes[i] : nom, x, y); });
  });
  const disque = new THREE.CircleGeometry(R - 0.13, 64);
  piece(g, disque, toon(C.papier, { image: cadran(false), coupe: true }), { z: 0.076, trait: 0, rx: toon(X.clair, { image: cadran(true), coupe: true }) });
  const pointe = pts => { const f = new THREE.Shape(); pts.forEach(([x, y], k) => f[k ? 'lineTo' : 'moveTo'](x, y)); return new THREE.ShapeGeometry(f); };
  const aiguille = new THREE.Group(); aiguille.position.z = 0.1; g.add(aiguille);
  piece(aiguille, pointe([[0, 0.43], [-0.075, 0], [0, -0.43], [0.075, 0]]), C.encre, { rx: C.encre, trait: 0 });
  piece(aiguille, pointe([[-0.052, -0.008], [0, -0.345], [0.052, -0.008]]), C.papier, { z: 0.006, rx: X.clair, trait: 0 });
  piece(g, new THREE.SphereGeometry(0.05, 16, 12), C.laiton, { z: 0.13, trait: 1.8, rx: X.moyen });
  piece(g, boite(0.2, 0.14, 0.16, 0.05), C.laiton, { y: R + 0.04, rx: X.moyen });
  piece(g, new THREE.TorusGeometry(0.13, 0.032, 10, 32), C.laiton, { y: R + 0.2, rx: X.moyen });
  return { g, bas: -R, aiguille };
}

export function creerGlobe(topo, francais, afghan) {
  const g = new THREE.Group(), R = 0.6, { scale: [ex, ey], translate: [tx, ty] } = topo.transform;
  const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * ex + tx, y * ey + ty]; }); });
  const TEINTES = { sans_visa: '#BF5630', visa_arrivee: '#EDA85F', eta: '#AEB8E8', e_visa: '#786DC8', visa_requis: '#383585', interdit: '#0D0D33' };
  const carte = passeport => dessin(2048, 1024, (c, L, H) => {      // sans passeport : la carte avant les couleurs des visas
    const rx = !passeport; c.fillStyle = rx ? X.clair : C.papier; c.fillRect(0, 0, L, H); c.lineJoin = 'round'; c.lineWidth = 2.6; c.strokeStyle = C.encre;
    for (const p of topo.objects.pays.geometries) {
      if (!p.type) continue;
      c.beginPath();
      for (const poly of p.type === 'Polygon' ? [p.arcs] : p.arcs) for (const ids of poly) { ids.flatMap(i => (i < 0 ? arcs[~i].toReversed() : arcs[i])).forEach(([lon, lat], n) => c[n ? 'lineTo' : 'moveTo']((lon + 180) / 360 * L, (90 - lat) / 180 * H)); c.closePath(); }
      c.fillStyle = rx ? X.moyen : p.properties.iso3 === passeport.iso3 ? '#FFFFFF' : TEINTES[passeport.statuts.get(p.properties.iso3)] ?? '#ECE6DC'; c.fill('evenodd'); c.stroke();
    }
  });
  const fronts = { value: new THREE.Vector2(0, 0) }, deux = [carte(francais), carte(afghan)];
  const pivot = new THREE.Group(), tourne = new THREE.Group(); pivot.rotation.z = -0.36; pivot.position.y = 0.12; g.add(pivot); pivot.add(tourne);
  piece(tourne, new THREE.SphereGeometry(R, 64, 40), toon(C.papier, { image: deux[0], vagues: { images: [deux[1]], fronts } }), { rx: toon(X.clair, { image: carte(null), vagues: { images: deux, fronts } }), trait: 5 });
  const axe = piece(pivot, new THREE.TorusGeometry(R + 0.09, 0.035, 10, 48, Math.PI), C.laiton, { rx: X.moyen, trait: 3.4 }); axe.rotation.z = -Math.PI / 2;
  for (const s of [-1, 1]) piece(pivot, new THREE.SphereGeometry(0.06, 16, 12), C.laiton, { y: s * (R + 0.07), rx: X.moyen });
  piece(g, new THREE.CylinderGeometry(0.045, 0.06, 0.16, 16), C.laiton, { x: 0, y: -0.62, rx: X.moyen });
  piece(g, new THREE.LatheGeometry([[0, 0.1], [0.12, 0.1], [0.3, 0.05], [0.36, 0.01], [0.37, -0.04], [0.34, -0.07], [0, -0.07]].reverse().map(p => new THREE.Vector2(...p)), 40), C.cuir, { y: -0.74, rx: X.moyen, trait: 4 });
  return { g, bas: -0.81, tourne, fronts: fronts.value };
}

export function creerTicket(prix, csv) {
  const g = new THREE.Group(), L = 1, r = 0.17, HAUT = 2.1, N = 64, px = 460;
  const POSTES = [['hebergement', C.machine2], ['repas', C.laiton], ['activites', C.corail], ['transport', C.machine]].map(([k, c]) => [c, Math.round(prix.get(k) * 14)]), total = POSTES.reduce((s, [, v]) => s + v, 0);
  const papier = rx => dessin(L * px, Math.round(HAUT * px), (c, l, h) => {
    const dents = 11, d = l / dents, creux = 20; c.beginPath(); c.moveTo(4, 0); c.lineTo(l - 4, 0); c.lineTo(l - 4, h - creux - 6);
    for (let i = dents; i > 0; i--) { c.lineTo((i - 0.5) * d, h - 6); c.lineTo(Math.max(4, (i - 1) * d), h - creux - 6); }
    c.closePath(); c.fillStyle = rx ? X.clair : '#FFFFFF'; c.fill(); if (!rx) { c.save(); c.clip(); c.fillStyle = C.sable; c.fillRect(0, 0, 26, h); c.fillStyle = C.sable2; c.fillRect(0, 0, 13, h); c.restore(); } c.lineWidth = 16; c.strokeStyle = C.encre; c.stroke();
    if (rx) { c.fillStyle = C.encre; c.font = MONO(27); csv.forEach((t, i) => c.fillText(t, 28, h - 74 - (csv.length - 1 - i) * 44)); return; }
    c.fillStyle = C.encre; c.textAlign = 'center'; { const n = `${total}`; c.font = EVORI(80); const a = c.measureText(n).width; c.font = TEXTE(72, 800); const b = c.measureText(' €').width, x0 = l / 2 - (a + b) / 2; c.textAlign = 'left'; c.fillText(' €', x0 + a, h - 70); c.font = EVORI(80); c.fillText(n, x0, h - 70); c.textAlign = 'center'; }
    let y = h - 160; for (const [coul, v] of POSTES.toReversed()) { const k = v / total * 330; c.fillStyle = coul; c.fillRect(50, y - k, l - 100, k); c.strokeStyle = C.encre; c.lineWidth = 5; c.strokeRect(50, y - k, l - 100, k); y -= k; }
    c.fillStyle = C.encre; c.font = EVORI(66); c.fillText('14 JOURS', l / 2, y - 34);
  });
  const geo = new THREE.PlaneGeometry(L, 1, 1, N), pos = geo.attributes.position, uv = geo.attributes.uv;
  piece(g, geo, toon(C.papier, { image: papier(false), coupe: true, deux: true }), { trait: 0, rx: toon(X.clair, { image: papier(true), coupe: true, deux: true }) });
  const rouleau = new THREE.Group(); rouleau.position.y = 0.62; g.add(rouleau);
  const tube = piece(rouleau, new THREE.CylinderGeometry(r, r, L * 0.98, 40), C.papier, { rx: X.moyen, trait: 5 }); tube.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const b = piece(rouleau, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 20), C.cuir, { x: s * L / 2, rx: X.moyen, trait: 1.8 }); b.rotation.z = Math.PI / 2; }
  // Le papier quitte le rouleau par devant et descend. Sa longueur change, les lignes restent à la même distance du bas
  let vue = -1;
  function derouler(l, vent = 0) {
    const cle = l + vent * 7; if (Math.abs(cle - vue) < 1e-4) return; vue = cle;
    const autour = r * Math.PI * 0.9, tout = l + autour;
    for (let i = 0; i <= N; i++) {
      const s = i / N * tout, dessous = tout - s; let y, z;
      if (s < autour) { const a = Math.PI * 0.9 - s / r; y = 0.62 + (r + 0.012) * Math.sin(a); z = (r + 0.012) * Math.cos(a); }
      else { const d = s - autour; y = 0.62 - d; z = r + 0.012 - 0.1 * Math.sin(Math.min(d * 1.7, 3)) + (0.05 + vent) * d * d; }
      for (const k of [0, 1]) { pos.setY(i * 2 + k, y); pos.setZ(i * 2 + k, z); uv.setY(i * 2 + k, dessous / HAUT); }
    }
    pos.needsUpdate = uv.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  derouler(0.3);
  return { g, get bas() { return 0.62 - 1.45; }, rouleau, derouler };
}

// ----- Le tapis -----
export function creerTapis(rail) {
  const g = new THREE.Group(), LONG = 90, x = 18;
  piece(g, boite(LONG, 0.16, 2.2, 0.07), toon(C.tapis, { bandes: true }), { x, y: -0.085, rx: null, trait: 4 });
  piece(g, new THREE.BoxGeometry(LONG, rail, 0.3), C.touche, { x, y: -0.17 - rail / 2, z: 1.08, rx: null, trait: 4 });
  for (const [y, h, c] of [[0.1, 0.05, C.sable], [0.05, 0.05, '#807A6F'], [0, 0.06, C.encre], ...(rail < 1 ? [[-0.5, 0.5, C.encre]] : [])]) piece(g, new THREE.BoxGeometry(LONG, h, 0.31), C.sable, { x, y: -0.17 - rail + y + h / 2, z: 1.085, rx: null, trait: 0 }).plein.material = new THREE.ShaderMaterial({ uniforms: { c: { value: rvb(c) } }, vertexShader: SOMMETS, fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.); }' });
  // Dans l'écran de contrôle, une simple bande sous la valise
  for (const [h, y, coul] of [[0.6, 0.03, C.encre], [0.6, 0, X.moyen]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(LONG, h), plat(coul, 0)); m.position.set(x, y - h / 2, 0.3); m.layers.set(1); m.renderOrder = -5; g.add(m); }
  return { g };
}

// ----- La machine : un tunnel avec un écran de contrôle, et des lanières à chaque bout -----
export function creerMachine({ l, h, bas, rail }) {
  const g = new THREE.Group(), E = 0.85, FRONT = 1.3, y0 = -0.17 - rail - 0.02, y1 = bas + h + 0.62, L = l / 2 + E;
  const cadre = (d, rExt, rInt, a = -L, b = L, c = y0, e = y1, tl = l / 2, tb = bas, th = bas + h) => {
    const s = new THREE.Shape(), rect = (f, x0, yb, x1, yh, r) => { f.moveTo(x0 + r, yb); f.lineTo(x1 - r, yb); f.quadraticCurveTo(x1, yb, x1, yb + r); f.lineTo(x1, yh - r); f.quadraticCurveTo(x1, yh, x1 - r, yh); f.lineTo(x0 + r, yh); f.quadraticCurveTo(x0, yh, x0, yh - r); f.lineTo(x0, yb + r); f.quadraticCurveTo(x0, yb, x0 + r, yb); };
    rect(s, a - d, c - d, b + d, e + d, rExt); const t = new THREE.Path(); rect(t, -tl + d, tb + d, tl - d, th - d, rInt); s.holes.push(t); return s;
  };
  const plaque = (forme, ep, coul, z, relief) => piece(g, new THREE.ExtrudeGeometry(forme, { depth: ep, bevelEnabled: false, curveSegments: 10 }), coul, { z, rx: null, trait: 0, toonPlus: relief && { relief } });
  const e = 0.036, noir = new THREE.ShaderMaterial({ uniforms: { c: { value: rvb(C.encre) } }, vertexShader: SOMMETS, fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.); }', side: THREE.DoubleSide });
  plaque(cadre(0, 0.32, 0.26), 0.3, C.machine, FRONT, [0, (y0 + y1) / 2, L, (y1 - y0) / 2, 0.06]); plaque(cadre(e, 0.34, 0.26), 0.004, noir, FRONT + 0.294);
  // Le tour de l'écran, comme une grosse touche
  const t = 0.17, tour = d => cadre(d, 0.36, 0.26, -l / 2 - t, l / 2 + t, bas - t, bas + h + t);
  plaque(tour(0), 0.1, C.touche, FRONT + 0.3, [0, bas + h / 2, l / 2 + t, h / 2 + t, 0.045]); plaque(tour(e), 0.004, noir, FRONT + 0.394);
  // Le tunnel : le toit, le fond, un linteau à chaque bout
  piece(g, boite(2 * L - 0.1, 0.34, 2.7, 0.1), C.machine, { y: y1 - 0.2, z: -0.05, rx: null, trait: 4.5 });
  piece(g, boite(2 * L - 0.2, y1 - y0, 0.1, 0.04), C.touche, { y: (y0 + y1) / 2, z: -1.38, rx: null, trait: 4 });
  const lanieres = [];
  for (const s of [-1, 1]) {
    piece(g, boite(0.2, y1 - bas - V.h - 0.62, 2.7, 0.06), C.machine, { x: s * (L - 0.12), y: (y1 + bas + V.h + 0.62) / 2, z: -0.05, rx: null, trait: 4 });
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Group(); p.position.set(s * (L - 0.12), V.h + 0.72 + bas, -1.08 + i * 0.35); g.add(p);
      piece(p, boite(0.05, V.h + 0.68 + bas, 0.33, 0.02, 2), i % 2 ? C.tapis : C.machine2, { y: -(V.h + 0.68 + bas) / 2, rx: null, trait: 2 });
      lanieres.push({ p, bord: s * (L - 0.12), r: ressort(0, 9, 0.32), retard: i, touche: Math.abs(-1.08 + i * 0.35) < 0.6 ? 1 : 0.1 });
    }
  }
  // Le nom de la machine, ses touches et sa lampe
  const mot = dessin(1024, 200, (c, L2, H) => { c.fillStyle = C.encre; c.textBaseline = 'middle'; c.font = EVORI(170); c.fillText('RAYONS X', 8, H / 2 + 8); }), hy = (y0 + bas - 0.17) / 2, ech = Math.min(1, l / 4.4);
  const nom = piece(g, new THREE.PlaneGeometry(2.6 * ech, 2.6 * 200 / 1024 * ech), toon(C.encre, { image: mot, coupe: true }), { x: -l / 2 + 1.3 * ech, y: hy, z: FRONT + 0.31, rx: null, trait: 0 });
  nom.renderOrder = 2;
  const bouton = new THREE.CylinderGeometry(0.13, 0.13, 0.12, 28), touches = [C.laiton, C.touche, C.touche].map((c, i) => { const b = piece(g, bouton, c, { x: l / 2 - 0.15 - i * 0.4 * ech, y: hy, z: FRONT + 0.34, rx: null }); b.rotation.x = Math.PI / 2; b.scale.setScalar(ech); return b; });
  const lampe = piece(g, new THREE.SphereGeometry(0.2, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), C.laiton, { y: y1 - 0.02, z: 0.4, rx: null, trait: 4 });
  piece(g, new THREE.CylinderGeometry(0.26, 0.28, 0.1, 28), C.touche, { y: y1 + 0.01, z: 0.4, rx: null });
  lampe.position.y += 0.05;
  return { g, lanieres, touches, lampe, L, plan: FRONT + 0.4 };
}

const glsl = hex => `vec3(${rvb(hex).toArray().map(v => v.toFixed(4))})`;

// ----- Le mur en image : 0,15 s de calcul d'un seul bloc, qui figeait la page. Il se fait à côté, dans un « worker », donc cette fonction n'utilise rien d'autre que ce qu'on lui donne -----
function peindrePapier({ t, premiere, creme, signes }) {
  const toile = (l, h) => (self.OffscreenCanvas ? new OffscreenCanvas(l, h) : Object.assign(document.createElement('canvas'), { width: l, height: h }));
  const [l, h] = [12, 8], c = toile(l * t, h * t), x = c.getContext('2d'), encre = toile(signes.width, signes.height), e = encre.getContext('2d');
  e.drawImage(signes, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#EADFC8'; e.fillRect(0, 0, encre.width, encre.height);
  x.fillStyle = '#ECE1CB'; x.fillRect(0, 0, c.width, c.height);
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) { x.fillStyle = (i + j) % 2 ? creme : '#FFF4E0'; x.beginPath(); x.roundRect((i + 0.025) * t, (j + 0.025) * t, t * 0.95, t * 0.95, t * 0.085); x.fill(); }
  const s = t / 1.12, m = (t - s) / 2;
  [[1, 2], [6, 1], [3, 4], [9, 3], [7, 6], [0, 6], [4, 0], [10, 5]].forEach(([i, j], k) => x.drawImage(encre, (k % 4) * 256, (k >> 2) * 256, 256, 256, i * t + m, ((((j + premiere) % h) + h) % h) * t + m, s, s));
  return c.convertToBlob ? c.convertToBlob() : new Promise(ok => c.toBlob(ok));
}
// Fait le travail d'une fonction hors de la page, et rend son résultat
const aCote = (faire, donnees) => new Promise((ok, non) => {
  const url = URL.createObjectURL(new Blob([`const faire = ${faire}; onmessage = async m => postMessage(await faire(m.data));`], { type: 'text/javascript' })), w = new Worker(url);
  const finir = suite => v => { w.terminate(); URL.revokeObjectURL(url); suite(v); };
  w.onmessage = m => finir(ok)(m.data); w.onerror = finir(non);
  w.postMessage(donnees);
});

// ----- Le mur : des carreaux qui se soulèvent comme des touches quand la souris passe -----
// La hauteur de chaque carreau est calculée ici, puis le programme dessine le carreau avec la recette du titre : la face, ses deux bandes, et l'encre à gauche et en bas
export function creerMur() {
  const { cols, rangs, pas } = MUR, haut = new Float32Array(cols * rangs), elan = new Float32Array(cols * rangs), but = new Float32Array(cols * rangs);
  const tex = new THREE.DataTexture(haut, cols, rangs, THREE.RedFormat, THREE.FloatType); tex.needsUpdate = true;
  // Huit dessins de voyage, au trait
  const signes = dessin(1024, 512, c => {
    c.lineWidth = 13; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = c.fillStyle = '#fff';
    const trace = (i, f) => { c.save(); c.translate(128 + (i % 4) * 256, 128 + (i >> 2) * 256); f(new Path2D()); c.restore(); }, tour = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }, boite2 = (x, y, l, h, r) => { c.beginPath(); c.roundRect(x, y, l, h, r); c.stroke(); }, ligne = (...p) => { c.beginPath(); for (let k = 0; k < p.length; k += 2) c.lineTo(p[k], p[k + 1]); c.stroke(); };
    trace(0, () => { c.rotate(Math.PI / 4); c.stroke(new Path2D('M0-74C12-74 14-56 14-42V-22L70 18V36L14 18V48L32 62V76L0 68L-32 76V62L-14 48V18L-70 36V18L-14-22V-42C-14-56-12-74 0-74Z')); });
    trace(1, () => { c.stroke(new Path2D('M0 74C-30 34-50 8-50-22A50 50 0 0 1 50-22C50 8 30 34 0 74Z')); tour(0, -22, 18); });
    trace(2, () => { tour(0, 0, 64); c.beginPath(); c.ellipse(0, 0, 27, 64, 0, 0, 7); c.stroke(); ligne(-64, 0, 64, 0); });
    trace(3, () => { boite2(-48, -68, 96, 136, 14); tour(0, -14, 26); ligne(-24, 42, 24, 42); });
    trace(4, () => { c.rotate(-0.3); c.stroke(new Path2D('M-72-38H72V-14A14 14 0 0 0 72 14V38H-72V14A14 14 0 0 0-72-14Z')); c.setLineDash([12, 20]); ligne(26, -28, 26, 30); });
    trace(5, () => { tour(0, 0, 64); c.stroke(new Path2D('M26-32L10 12L-26 32L-10-12Z')); });
    trace(6, () => { boite2(-68, -38, 136, 92, 16); tour(0, 8, 26); ligne(-26, -40, -14, -60, 14, -60, 26, -40); });
    trace(7, () => { boite2(-66, -32, 132, 92, 16); ligne(-26, -34, -26, -60, 26, -60, 26, -34); ligne(-30, -30, -30, 58); ligne(30, -30, 30, 58); });
  });
  signes.generateMipmaps = false; signes.minFilter = THREE.LinearFilter;
  const vide = { value: new THREE.Vector4(0, 0, 0, 0) };      // le rectangle de la phrase : pas de dessin derrière, et les carreaux restent à plat. Leur contour foncé passait entre les lettres
  const bord = { value: new THREE.Vector2(1e6, 1e6) };        // la rangée coupée par le bas de l'écran devant les données, à partir de quel x : le mur continue dans la page, à plat. Elle n'a donc pas de dessin et ne se lève pas
  const matiere = rx => new THREE.ShaderMaterial({
    depthTest: !rx, depthWrite: false, uniforms: { vide, bord, hauts: { value: tex }, signes: { value: signes } }, defines: rx ? { RX: 1, CALME: '0.' } : { CALME: '1.' },      // dans l'écran de contrôle, les carreaux ne bougent pas : on regarde les objets
    vertexShader: 'varying vec2 vW; void main() { vec4 m = modelMatrix * vec4(position, 1.); vW = m.xy; gl_Position = projectionMatrix * viewMatrix * m; }',
    fragmentShader: `precision highp float; varying vec2 vW; uniform vec4 vide; uniform vec2 bord; uniform highp sampler2D hauts; uniform sampler2D signes;
      float hasard(vec2 c, float n) { return fract(sin(dot(c, vec2(127.1, 311.7)) + n * 74.7) * 43758.5453); }
      float carre(vec2 p) { vec2 q = abs(p) - .39; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .085; }
      void main() {
        const vec2 D = vec2(.5, 1.); const ivec2 N = ivec2(${cols}, ${rangs});
        #ifdef RX
          const vec3 JOINT = ${glsl('#F5D9BC')}, ENCRE = ${glsl(C.encre)}, A1 = ${glsl(X.fond)}, A2 = ${glsl('#FCE6CE')}, O1 = vec3(.88, .82, .8), O2 = vec3(.82, .78, .8);
        #else
          const vec3 JOINT = ${glsl('#ECE1CB')}, ENCRE = ${glsl(C.encre)}, A1 = ${glsl(C.creme)}, A2 = ${glsl('#FFF4E0')}, SIGNE = ${glsl('#EADFC8')}, FORT = ${glsl(C.encre)}, O1 = vec3(.81, .81, .82), O2 = vec3(.78, .77, .77);
        #endif
        vec2 g = vW / ${pas.toFixed(3)}, c0 = floor(g); float w = fwidth(g.y) * .7, reste = 1.; vec3 s = vec3(0.);
        for (int k = 0; k < 4; k++) {                    // un carreau levé dépasse sur ses voisins de droite et du dessus
          vec2 c = c0 - vec2(k == 0 || k == 1 ? 1. : 0., k == 0 || k == 2 ? 1. : 0.);
          float v = CALME * clamp(texelFetch(hauts, ivec2(mod(c, vec2(N))), 0).r, 0., 1.4) * (c.y < bord.x + .5 && vW.x > bord.y || all(lessThan(abs((c + .5) * ${pas.toFixed(3)} - vide.xy), vide.zw)) ? 0. : 1.), h = v * ${MUR.haut.toFixed(2)};
          if (k < 3 && h < .004) continue;
          vec2 q = g - c - .5; float d = carre(q), e = min(h * .3, .045);
          if (h > .004) for (float i = 1.; i < 6.; i++) d = min(d, carre(q - D * h * i / 5.));
          float dans = 1. - smoothstep(-w, w, d - e), f = 1. - smoothstep(-w, w, carre(q - D * h)), leve = smoothstep(.14, .46, v), t = hasard(c, 1.);
          vec2 u = q - D * h; float b = min(h * .38, .075), bas = u.y + .475;
          vec3 face = mod(c.x + c.y, 2.) < .5 ? A1 : A2;
          #ifdef RX
            face = mix(face, ${glsl(X.clair)}, leve);
          #else
            face = mix(face, t < .42 ? ${glsl('#F4B68E')} : t < .7 ? ${glsl(C.machine)} : ${glsl('#FFFFFF')}, leve);
            float n = hasard(c, 2.); vec2 loin = abs((c + .5) * ${pas.toFixed(3)} - vide.xy) - vide.zw; if (n < .15 && max(loin.x, loin.y) > 0. && (abs(c.y - bord.x) > .5 || vW.x < bord.y) && max(abs(u.x), abs(u.y)) < .42) { float i = floor(hasard(c, 3.) * 8.); vec2 a = (vec2(mod(i, 4.), 1. - floor(i / 4.)) + .5 + u * 1.12) / vec2(4., 2.); face = mix(face, mix(SIGNE, FORT, leve), textureLod(signes, a, 0.).a); }
          #endif
          face *= mix(vec3(1.), O1, 1. - smoothstep(-w, w, bas - 2. * b)); face *= mix(vec3(1.), O2, 1. - smoothstep(-w, w, bas - b));
          s += reste * dans * mix(mix(JOINT, ENCRE, smoothstep(0., .03, h)), face, f); reste *= 1. - dans;
        }
        #ifdef RX
          gl_FragColor = vec4(s + reste * JOINT, 0.);
        #else
          gl_FragColor = vec4(s + reste * JOINT, 1.);
        #endif
      }`,
  });
  const g = new THREE.Group(), plan = new THREE.PlaneGeometry(60, 30);
  for (const rx of [0, 1]) { const m = new THREE.Mesh(plan, matiere(rx)); m.layers.set(rx); m.renderOrder = rx ? -10 : 10;      // en couleur, après les objets : rien à calculer derrière eux
    m.frustumCulled = false; g.add(m); }
  g.position.z = MUR.z;
  const mod = (a, n) => ((a % n) + n) % n;
  // Pour chaque carreau à moins de r unités d'un point du mur
  const autour = (x, y, r, f) => { const n = Math.ceil(r / pas), cx = Math.floor(x / pas), cy = Math.floor(y / pas); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot((cx + i + 0.5) * pas - x, (cy + j + 0.5) * pas - y) / r; if (d < 1) f(mod(cy + j, rangs) * cols + mod(cx + i, cols), d); } };
  let reste = 0;
  return {
    g, vide: vide.value, bord: bord.value, vif: false,
    // Le même mur en image, pour la page sous la scène : 12 carreaux sur 8, de t points de côté, avec peu de dessins. premiere : la première rangée entière. Celle d'avant est coupée par la scène, donc sans dessin
    async papier(t, premiere, souffler = async () => {}) {
      await souffler(true);
      const travail = { t, premiere, creme: C.creme, signes: await createImageBitmap(signes.image) };
      try { return await aCote(peindrePapier, travail); } catch { await souffler(true); return peindrePapier(travail); }      // navigateur sans travail à côté : ici même
    },
    lever(x, y, r, force) { autour(x, y, r, (i, d) => { but[i] = Math.max(but[i], force * (1 - d * d) ** 2); }); },
    choc(x, y, r, force) { autour(x, y, r, (i, d) => { elan[i] += force * (1 - d * d); }); },
    // Chaque carreau est un ressort, tiré aussi par ses voisins : un choc se propage en rond
    avancer(dt) {
      for (reste += dt; reste >= 1 / 120; reste -= 1 / 120) { for (let j = 0; j < rangs; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i, tour = haut[j * cols + (i + 1) % cols] + haut[j * cols + (i + cols - 1) % cols] + haut[((j + 1) % rangs) * cols + i] + haut[((j + rangs - 1) % rangs) * cols + i] - 4 * haut[k];
        elan[k] += (70 * (but[k] - haut[k]) + 42 * tour - 7.5 * elan[k]) / 120;
      } for (let k = 0; k < haut.length; k++) haut[k] += elan[k] / 120; }
      this.vif = false; for (let k = 0; k < haut.length; k++) if (Math.abs(elan[k]) > 0.004) { this.vif = true; break; }
      but.fill(0); if (this.vif) tex.needsUpdate = true;
    },
  };
}
