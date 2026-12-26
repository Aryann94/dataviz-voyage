// ===== Le ciel et la Terre du quiz, dessinés par la carte graphique =====
// quiz-decor.js décide de tout (où est la Terre, quelle heure il est au ciel) et donne ses nombres ici. Le dessin au crayon (canvas 2D) reste en secours.
// Au crayon, il fallait reprojeter puis colorier 4 800 points à chaque image : jusqu'à 18 ms sur un portable sans carte graphique.
import earcut from 'https://cdn.jsdelivr.net/npm/earcut@3.0.2/+esm';
import { creerOutils } from './courant.js';

const RAD = Math.PI / 180;
const PAS = 3 * RAD, COS_PAS = Math.cos(PAS), COS_TRIANGLE = Math.cos(7 * RAD);      // un bord avance de 3 degrés au plus, un triangle de 7 : la sphère reste ronde
const SOMBRE = 0.26;                   // les deux croissants d'ombre

const surSphere = (lon, lat) => { const c = Math.cos(lat * RAD); return [Math.cos(lon * RAD) * c, Math.sin(lon * RAD) * c, Math.sin(lat * RAD)]; };
const vues = new Map(), rgb = c => { if (!vues.has(c)) { const n = parseInt(c.slice(1), 16); vues.set(c, [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255)); } return vues.get(c); };      // '#FFF7E6' en trois nombres de 0 à 1
const produit = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Les pays en triangles, et leurs bords en segments. rang : -1 pour les terres hors du quiz, sinon la place du pays dans la liste
function mailler(formes) {
  const plein = [], bords = [];
  // Un bord long suit le plus court chemin sur la sphère, comme le fait d3
  function detailler(anneau) {
    const sortie = [];
    anneau.forEach((a, i) => {
      const b = anneau[(i + 1) % anneau.length], A = surSphere(...a), B = surSphere(...b), d = produit(A, B), coupe = coupure(a, b);
      sortie.push(a);
      if (d >= COS_PAS || coupe) return;
      const angle = Math.acos(d), n = Math.ceil(angle / PAS);
      for (let k = 1; k < n; k++) {
        const u = Math.sin(angle * (1 - k / n)) / Math.sin(angle), v = Math.sin(angle * k / n) / Math.sin(angle), p = A.map((x, j) => x * u + B[j] * v);
        sortie.push([Math.atan2(p[1], p[0]) / RAD, Math.asin(p[2]) / RAD]);
      }
    });
    return sortie;
  }
  // La carte est coupée au 180e méridien et au pôle Sud : ce ne sont pas de vrais bords
  const coupure = (a, b) => (Math.abs(a[0]) > 179.9 && Math.abs(b[0]) > 179.9) || (a[1] < -89.9 && b[1] < -89.9);
  function triangle(a, b, c, rang, fond = 0) {
    const A = surSphere(...a), B = surSphere(...b), C = surSphere(...c), cotes = [produit(A, B), produit(B, C), produit(C, A)], pire = cotes.indexOf(Math.min(...cotes));
    if (cotes[pire] < COS_TRIANGLE && fond < 14) {      // le côté le plus long est coupé en deux
      const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][pire], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      triangle(p, m, r, rang, fond + 1); triangle(m, q, r, rang, fond + 1);
      return;
    }
    for (const P of [A, B, C]) plein.push(...P, rang);
  }
  for (const { morceaux, rang } of formes) for (const m of morceaux) {
    const anneaux = m.map(r => detailler(r.slice(0, -1))), points = anneaux.flat(), trous = [];
    anneaux.slice(0, -1).reduce((n, r) => { trous.push(n + r.length); return n + r.length; }, 0);
    const t = earcut(points.flat(), trous);
    for (let i = 0; i < t.length; i += 3) triangle(points[t[i]], points[t[i + 1]], points[t[i + 2]], rang);
    for (const r of anneaux) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (!coupure(a, b)) bords.push(...surSphere(...a), ...surSphere(...b), rang); });
  }
  return { plein: new Float32Array(plein), bords: new Float32Array(bords) };
}

const TETE = `#version 300 es
precision highp float; precision highp int;
uniform vec2 ecran; uniform float dpr, haut;
`;
const POSER = `vec4 poser(vec2 p) { return vec4(p.x / ecran.x * 2. - 1., 1. - (p.y - haut) / ecran.y * 2., 0., 1.); }\n`;      // haut : de combien le dessin est remonté, pour une copie
const BORD = `float dedans(float d) { return clamp(.5 - d * dpr, 0., 1.); }\n`;      // d : distance au bord, en px. Le bord s'adoucit sur un point de l'écran
const TOURNER = `uniform mat3 tour; uniform vec3 globe;
vec3 lieu(vec3 p) { vec3 q = tour * p; return vec3(globe.xy + vec2(q.x, -q.y) * globe.z, q.z); }\n`;      // z : devant ou derrière

const RECTANGLE = `${TETE}${POSER}uniform vec4 cadre; out vec2 p;
void main() { p = mix(cadre.xy, cadre.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1)); gl_Position = poser(p); }`;
// La nuit qui tombe : des bandes de ciel à bord net, courbées comme la Terre
const NUIT = `${TETE}${BORD}in vec2 p; out vec4 s; uniform vec3 bandes[7]; uniform float bord, pas, courbe;
void main() { float t = p.x / ecran.x, c = courbe * (4. * t * (1. - t) - 1.); vec4 k = vec4(0.);
  for (int i = 0; i < 7; i++) k = mix(k, vec4(bandes[i], 1.), dedans(p.y - (bord - float(i) * pas + c)));
  s = k; }`;
const MER = `${TETE}${BORD}in vec2 p; out vec4 s; uniform vec3 globe, encre, mer; uniform float trait, ombre;
void main() { vec2 q = p - globe.xy, v = vec2(-.5, 1.) * ombre; float r = globe.z;
  float relief = dedans(length(q - v * clamp(dot(q, v) / max(dot(v, v), 1e-3), 0., 1.)) - r - trait);
  s = vec4(mix(encre, mer, dedans(length(q) - r)) * relief, relief); }`;
const PAYS = `${TETE}${POSER}${TOURNER}in vec4 sommet; flat out float rang; out float devant;
void main() { vec3 q = lieu(sommet.xyz); rang = sommet.w; devant = q.z; gl_Position = poser(q.xy); }`;
const TEINTE = `uniform vec3 terre, pays, clair, choisi; uniform float survol, actif;
vec3 teinte(float r) { return r < -.5 ? terre : abs(r - actif) < .5 ? choisi : abs(r - survol) < .5 ? clair : pays; }\n`;
const COLORIER = `${TETE}${TEINTE}flat in float rang; in float devant; out vec4 s;
void main() { if (devant < 0.) discard; s = vec4(teinte(rang), 1.); }`;
// Un segment de bord : une petite capsule, arrondie aux deux bouts
const SEGMENT = `${TETE}${POSER}${TOURNER}in vec3 a, b; in float qui; uniform float epais, actif; out vec2 p; flat out vec4 bouts; flat out float demi, rang; out float devant;
void main() { vec3 A = lieu(a), B = lieu(b); vec2 d = B.xy - A.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.);
  demi = (qui < -.5 ? 1. : epais * (abs(qui - actif) < .5 ? 1.6 : 1.)) * .5; rang = qui;
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); float m = demi + 1.;
  p = mix(A.xy - d * m, B.xy + d * m, c.x) + vec2(-d.y, d.x) * (c.y * 2. - 1.) * m;
  devant = mix(A.z, B.z, c.x); bouts = vec4(A.xy, B.xy);
  gl_Position = max(A.z, B.z) < 0. ? vec4(2., 2., 0., 1.) : poser(p); }`;
const TRACER = `${TETE}${BORD}in vec2 p; flat in vec4 bouts; flat in float demi, rang; in float devant; uniform vec3 encre, terre; out vec4 s;
void main() { if (devant < 0.) discard; vec2 q = p - bouts.xy, v = bouts.zw - bouts.xy;
  float f = dedans(length(q - v * clamp(dot(q, v) / max(dot(v, v), 1e-4), 0., 1.)) - demi); s = vec4((rang < -.5 ? terre : encre) * f, f); }`;
// Par-dessus les pays : les deux croissants d'ombre, puis le contour, qui cache le bord de la sphère
const OMBRES = `${TETE}${BORD}in vec2 p; out vec4 s; uniform vec3 globe, encre; uniform float trait; uniform vec4 lunes;
void main() { vec2 q = p - globe.xy; float r = globe.z, d = length(q), dans = dedans(d - r);
  float a = 1. - (1. - ${SOMBRE} * (1. - dedans(length(q - lunes.xy * r) - 1.12 * r))) * (1. - ${SOMBRE} * (1. - dedans(length(q - lunes.zw * r) - 1.12 * r)));
  a = max(a * dans, (1. - dans) * dedans(d - r - trait)); s = vec4(encre * a, a); }`;
// Les étoiles : rondes, étirées par la vitesse, ou à quatre branches
const ETOILE = `${TETE}${POSER}in vec4 astre; in vec2 plus; out vec2 p, ici; flat out vec4 e; flat out float branche;
void main() { float m = max(astre.z, plus.y) + 1.; vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  ici = mix(astre.xy - m, astre.xy + vec2(m, m + plus.x), c); p = ici - astre.xy; e = vec4(astre.z, astre.w, plus.x, 0.); branche = plus.y; gl_Position = poser(ici); }`;
const BRILLER = `${TETE}${BORD}in vec2 p, ici; flat in vec4 e; flat in float branche; out vec4 s; uniform vec3 lueur; uniform float bord, pas, courbe, tombe;
void main() { float f;
  if (branche > 0.) { vec2 q = max(abs(p), 1e-3), k = sqrt(q); float d = k.x + k.y - sqrt(branche); f = dedans(d / length(.5 / k)); }
  else f = dedans(length(p - vec2(0., clamp(p.y, 0., e.z))) - e.x);
  if (tombe > 0.) { float t = ici.x / ecran.x; f *= dedans(ici.y - (bord - 6. * pas + courbe * (4. * t * (1. - t) - 1.))); }
  f *= e.y; s = vec4(lueur * f, f); }`;
const EPINGLE = `${TETE}${BORD}in vec2 p; out vec4 s; uniform vec3 encre, lueur; uniform vec2 point;
void main() { float d = length(p - point), f = dedans(d - 6.25); s = vec4(mix(encre, lueur, dedans(d - 3.75)) * f, f); }`;

// canvas : celui du décor, vide. formes : [{ morceaux, rang }]. teintes : les couleurs du CSS. Rend null si la carte graphique ne sait pas faire
export function creerTerre(canvas, { formes, teintes, lunes, etoiles: combien, perdu }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const { programme, verifier, regler, patienter } = creerOutils(gl), T = Object.fromEntries(Object.entries(teintes).map(([k, v]) => [k, rgb(v)]));
  const P = { nuit: programme(RECTANGLE, NUIT), mer: programme(RECTANGLE, MER), pays: programme(PAYS, COLORIER), bords: programme(SEGMENT, TRACER), ombres: programme(RECTANGLE, OMBRES), etoiles: programme(ETOILE, BRILLER), epingle: programme(RECTANGLE, EPINGLE) };
  let pret = false, casse = false;
  canvas.addEventListener('webglcontextlost', () => { casse = true; perdu(); });
  const M = mailler(formes), vao = {}, astres = new Float32Array(combien * 6);
  const ranger = (nom, donnees, champs, large, pasAPas) => {
    vao[nom] = gl.createVertexArray(); gl.bindVertexArray(vao[nom]);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, donnees, pasAPas === 2 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    let ou = 0;
    for (const [champ, n] of champs) { const i = gl.getAttribLocation(P[nom].p, champ); if (i >= 0) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, large * 4, ou * 4); if (pasAPas) gl.vertexAttribDivisor(i, 1); } ou += n; }
    gl.bindVertexArray(null);
    return b;
  };
  let tampon = null;
  function preparer() {                  // demander le résultat des programmes plus tôt arrêterait la page
    for (const p of Object.values(P)) verifier(p);
    ranger('pays', M.plein, [['sommet', 4]], 4, 0); ranger('bords', M.bords, [['a', 3], ['b', 3], ['qui', 1]], 7, 1);
    tampon = ranger('etoiles', astres, [['astre', 4], ['plus', 2]], 6, 2);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pret = true;
  }
  const rectangle = (p, cadre, valeurs) => { regler(p, { ...commun, ...valeurs, cadre }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  let commun = {};
  // v : { W, H, dpr, haut, nuit: { bandes, bord, pas, courbe } | null, astres: [x, y, taille, force, long, branche, …] | null, lueur, terre: { x, y, r, trait, ombre, tour, survol, actif, epais, point } | null }
  function dessiner(v) {
    if (casse || !pret) return false;
    commun = { ecran: [v.W, v.H], dpr: v.dpr, haut: v.haut || 0 };
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindVertexArray(null);
    const n = v.nuit, chute = n ? { bord: n.bord, pas: n.pas, courbe: n.courbe, tombe: 1 } : { tombe: 0 };
    if (n) { gl.useProgram(P.nuit.p); gl.uniform3fv(P.nuit.u['bandes[0]'], n.bandes.flatMap(rgb)); rectangle(P.nuit, [0, 0, v.W, v.H], chute); }
    if (v.astres) {
      astres.set(v.astres); gl.bindBuffer(gl.ARRAY_BUFFER, tampon); gl.bufferSubData(gl.ARRAY_BUFFER, 0, astres);
      regler(P.etoiles, { ...commun, ...chute, lueur: rgb(v.lueur) }); gl.bindVertexArray(vao.etoiles); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, combien); gl.bindVertexArray(null);
    }
    const t = v.terre;
    if (!t) return true;
    const globe = [t.x, t.y, t.r], m = t.r + t.trait + 2, cadre = [Math.max(0, t.x - m - t.ombre * 0.5), Math.max(0, t.y - m), Math.min(v.W, t.x + m), Math.min(v.H + (v.haut || 0), t.y + m + t.ombre)];
    rectangle(P.mer, cadre, { globe, encre: T.encre, mer: T.mer, trait: t.trait, ombre: t.ombre });
    const sphere = { ...commun, globe, terre: T.terre, pays: T.pays, clair: T.survol, choisi: T.choisi, encre: T.encre, survol: t.survol, actif: t.actif, epais: t.epais };
    for (const [nom, tracer] of [['pays', () => gl.drawArrays(gl.TRIANGLES, 0, M.plein.length / 4)], ['bords', () => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, M.bords.length / 7)]]) {
      regler(P[nom], sphere); gl.uniformMatrix3fv(P[nom].u.tour, false, t.tour); gl.bindVertexArray(vao[nom]); tracer(); gl.bindVertexArray(null);
    }
    rectangle(P.ombres, cadre, { globe, encre: T.encre, trait: t.trait, lunes });
    if (t.point) rectangle(P.epingle, [t.point[0] - 8, t.point[1] - 8, t.point[0] + 8, t.point[1] + 8], { encre: T.encre, lueur: T.creme, point: t.point });
    return true;
  }
  // À blanc, une fois les programmes prêts : la première vraie image n'attend rien
  const chauffer = async () => { await patienter(Object.values(P)); if (casse) return; preparer();
    const terre = { x: 9, y: 9, r: 8, trait: 1, ombre: 1, tour: tourner(0, 0, 0), survol: -1, actif: -2, epais: 1, point: [9, 9] };
    dessiner({ W: 20, H: 20, dpr: 1, lueur: teintes.creme, nuit: { bandes: Array(7).fill(teintes.encre), bord: 0, pas: 1, courbe: 1 }, astres: new Float32Array(combien * 6), terre });
    gl.clear(gl.COLOR_BUFFER_BIT); };
  return { dessiner, chauffer };
}
// La rotation de d3 (geoRotation), pour tourner les pays exactement comme lui : la droite, le haut, puis vers nous
export function tourner(lon, phi, gamma, sortie = new Float32Array(9)) {
  const [cl, sl, cp, sp, cg, sg] = [lon, phi, gamma].flatMap(a => [Math.cos(a * RAD), Math.sin(a * RAD)]);
  // après la longitude : x = cl X - sl Y, y = sl X + cl Y, z = Z. Puis k = z cp + x sp
  const droite = [sl * cg - cl * sp * sg, cl * cg + sl * sp * sg, -cp * sg], haut = [cl * sp * cg + sl * sg, -sl * sp * cg + cl * sg, cp * cg], face = [cl * cp, -sl * cp, -sp];
  for (let i = 0; i < 3; i++) { sortie[3 * i] = droite[i]; sortie[3 * i + 1] = haut[i]; sortie[3 * i + 2] = face[i]; }
  return sortie;
}
