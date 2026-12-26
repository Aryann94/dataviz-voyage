// ===== Les tickets du mur, dessinés par la carte graphique en une seule fois =====
// Un canvas ordinaire trace 800 petits contours par image : une puce graphique d'ordinateur portable tombait à 28 images par seconde.
// Ici chaque ticket est un ruban de 14 morceaux, et chaque point de l'écran cherche lui-même ce qu'il montre : papier, couleur, trait, pli ou lettre.
// Le mouvement et les mesures restent dans mur.js. Sans WebGL 2, mur.js dessine comme avant.
import { TETE, creerOutils } from './courant.js';

export const NOEUDS = 14, LIGNES = 128;                      // 40 tickets, la trace de chacun quand il est coupé, les filets et la ligne du budget
export const FAITS = NOEUDS + 1 + 5;                         // ce qu'on dit d'un ticket : ses noeuds, puis cinq groupes de quatre nombres (voir ranger)

const COMMUN = `${TETE}uniform sampler2D faits;
const int NOEUDS = ${NOEUDS};
vec4 fait(int i, int ligne) { return texelFetch(faits, ivec2(i, ligne), 0); }\n`;
const SOMMETS = `${COMMUN}uniform vec2 taille; flat out int ligne; out vec2 lieu; out float pente;
void main() {
  ligne = gl_InstanceID;
  vec4 a = fait(NOEUDS + 1, ligne), c = fait(NOEUDS + 3, ligne);
  float marge = c.z > .5 ? a.y * .6 + 3. : 4., cote = float(gl_VertexID & 1) * 2. - 1., pas = a.x / float(NOEUDS);
  int r = gl_VertexID >> 1, j = clamp(r - 1, 0, NOEUDS), j0 = max(j - 1, 0), j1 = min(j + 1, NOEUDS);
  vec4 p = fait(j, ligne), avant = fait(j0, ligne), apres = fait(j1, ligne);
  vec2 t = apres.xy - avant.xy; t = length(t) > 0. ? normalize(t) : vec2(0., 1.);
  float bout = r == 0 ? -marge : r == NOEUDS + 2 ? marge : 0.;
  vec2 ou = p.xy + vec2(t.y, -t.x) * cote * (a.y * (1. + p.z / 1300.) + marge) + t * bout;
  lieu = vec2(cote * (a.y + marge), float(j) * pas + bout);
  pente = (apres.z - avant.z) / pas / 2. + .07;
  gl_Position = vec4((ou / taille * 2. - 1.) * vec2(1., -1.), 0., 1.);
}`;
const POINTS = `${COMMUN}uniform sampler2D planche; uniform float dpr; uniform vec3 cases; uniform vec3 couleurs[4], encre, papier, creme, coupe, trace, filet, bandes[2];
flat in int ligne; in vec2 lieu; in float pente; out vec4 s;
float plein(float d) { return clamp(.5 - d * dpr, 0., 1.); }                 // d : px jusqu'au bord, négatif dedans. Le bord est lissé sur un point de l'écran
vec3 lettres(vec3 fond, vec2 ou, vec3 teinte, bool clair) {                  // rouge, vert et bleu ont chacun leur part : le texte reste aussi fin que celui de la page
  vec3 t = textureLod(planche, ou / vec2(textureSize(planche, 0)), 0.).rgb;
  return mix(fond, teinte, clair ? t : 1. - t);
}
bool dansCase(vec2 ou, float n, float haut, float bas) { return n > .5 && abs(ou.x - (n - .5) * cases.z) < cases.z / 2. - 1. && ou.y > haut + 1. && ou.y < bas - 1.; }      // un point de marge : la case voisine ne déborde pas
void main() {
  vec4 a = fait(NOEUDS + 1, ligne), h = fait(NOEUDS + 2, ligne), c = fait(NOEUDS + 3, ligne), n = fait(NOEUDS + 4, ligne), m = fait(NOEUDS + 5, ligne);
  float lng = a.x, demi = a.y, tete = a.z, fin = a.w, x = lieu.x, y = lieu.y;
  bool choisi = c.x > .5 && c.x < 1.5, reste = c.x > 1.5;
  if (c.x > 2.5) {                                   // un filet, ou la ligne du budget et ses tirets
    float net = plein(max(abs(x) - demi, max(-y, y - lng))), tiret = mod(x + demi, 16.);
    s = vec4(c.x > 3.5 ? encre : filet, 1.) * net * (c.x > 3.5 ? plein(max(-tiret, tiret - 9.)) : 1.);
    return;
  }
  float dent = c.y > .5 ? 3. * (1. - abs(mod((x + demi) / (2. * demi) * 6., 2.) - 1.)) : 0., bas = (y - lng - dent) * (c.y > .5 ? .82 : 1.);
  vec2 d = vec2(abs(x) - demi, max(-y, bas));
  float bord = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  float dehors = plein(reste ? bord : bord - 1.5), dedans = plein(bord);
  if (!reste) dehors = 1. - (1. - dehors) * (1. - dehors);      // un trait d'encre franc
  vec3 i = papier;
  if (reste) i = trace;
  else {
    if (choisi) i = mix(i, encre, plein(y - tete));
    float haut = tete;
    for (int k = 0; k < 4; k++) {
      float bout = min(fin, haut + h[k]);
      if (bout - haut > .4) {
        float hors = max(haut - y, y - bout);
        i = mix(i, couleurs[k], plein(hors));
        i = mix(i, encre, plein(max(abs(max(hors, abs(x) - demi)), 0.) - .7));
      }
      haut += h[k];
    }
    if (c.w > .3) { i = mix(i, bandes[0], plein(lng - 7. - y)); i = mix(i, bandes[1], plein(lng - 3. - y)); }
    i = mix(i, vec3(.051, .051, .2), .2 * clamp(.5 - pente / max(fwidth(pente), 1e-6), 0., 1.));      // les plis : une bande sombre à bord net là où le papier se tourne vers le bas
    if (!choisi) { i = mix(i, bandes[0], plein(y - 13.)); i = mix(i, bandes[1], plein(y - 9.5)); }      // l'ombre de la machine
    vec2 ou = n.xy + lieu * dpr / n.z;
    if (dansCase(ou, n.w, 0., cases.x)) i = lettres(i, ou, choisi ? creme : encre, choisi);
  }
  vec2 ou = m.xy + lieu * dpr;
  if (dansCase(ou, m.w, cases.x, cases.y)) i = lettres(i, ou, reste ? coupe : encre, false);
  vec4 f = vec4(reste ? i : mix(encre, i, dedans), 1.) * dehors;
  if (c.z > .5) { float o = plein(abs(max(abs(x) - demi * 1.6, max(-y, y - lng))) - 1.); f = f * (1. - o) + vec4(encre, 1.) * o; }      // choisi au clavier
  s = f;
}`;

// Rend null sans WebGL 2. perdu : appelé si la carte graphique reprend le dessin en cours de route
export function creerPeintre(canvas, { couleurs, tons, perdu }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const { programme, verifier, regler, patienter } = creerOutils(gl), dessin = programme(SOMMETS, POINTS), faits = new Float32Array(4 * FAITS * LIGNES);
  const image = (lisse, ...t) => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, lisse ? gl.LINEAR : gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    if (t.length) gl.texStorage2D(gl.TEXTURE_2D, 1, ...t);
    return x;
  };
  const tableau = image(false, gl.RGBA32F, FAITS, LIGNES), lettres = image(true);
  const lire = document.createElement('canvas').getContext('2d'), rvb = c => { lire.fillStyle = c; return [1, 3, 5].map(i => parseInt(lire.fillStyle.slice(i, i + 2), 16) / 255); };
  const teintes = { encre: rvb(tons.encre), papier: rvb(tons.papier), creme: rvb(tons.creme), coupe: rvb(tons.coupe), trace: rvb(tons.trace), filet: rvb(tons.filet) };
  let fixes = null;
  canvas.addEventListener('webglcontextlost', () => perdu());
  return {
    faits,
    // Les programmes se préparent pendant que la page lit ses données
    async pret() {
      await patienter([dessin]);
      verifier(dessin);
      gl.useProgram(dessin.p);
      gl.uniform3fv(dessin.u['couleurs[0]'], couleurs.flatMap(rvb)); gl.uniform3fv(dessin.u['bandes[0]'], tons.bandes.flatMap(rvb));
      fixes = teintes;
    },
    ecrire(planche) { gl.bindTexture(gl.TEXTURE_2D, lettres); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, planche); },
    // lignes : combien de tickets sont décrits dans faits, dans l'ordre où ils se recouvrent
    dessiner(lignes, reglages) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!lignes || !fixes) return;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindTexture(gl.TEXTURE_2D, tableau); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, FAITS, lignes, gl.RGBA, gl.FLOAT, faits);
      regler(dessin, { faits: tableau, planche: lettres, ...fixes, ...reglages });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (NOEUDS + 3), lignes);
    },
  };
}
