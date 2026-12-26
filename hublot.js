// ===== Le décor de la transition, en un seul dessin : le voile, les traits de vitesse et les deux bords du hublot =====
// Trois calques HTML découpés le faisaient avant (navigation.js les garde en secours), et Chrome recalculait chaque découpe à chaque image.
const DPR_MAX = 1.5;

const SOMMETS = `#version 300 es
uniform vec4 uCadre; out vec2 vP; uniform vec2 uEcran;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = mix(uCadre.xy, uCadre.zw, q); vec2 c = vP / uEcran * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
// La forme : un ovale de plus en plus carré, penché. Le même calcul que hublot() dans navigation.js
const POINTS = `#version 300 es
precision highp float;
in vec2 vP; out vec4 sortie;
uniform vec4 uA[2]; uniform vec3 uB; uniform vec3 uCouleurs[2];      // uA : centre et demi-côtés de chaque bord. uB : cosinus, sinus, arrondi
float dedans(vec4 f) {
  vec2 d = vP - f.xy, p = abs(vec2(d.x * uB.x + d.y * uB.y, d.y * uB.x - d.x * uB.y)) / f.zw;
  float g = max(max(p.x, p.y), 1e-5), r = g * pow(1. + pow(min(p.x, p.y) / g, uB.z), 1. / uB.z);
  return clamp(.5 - (r - 1.) / max(fwidth(r), 1e-6), 0., 1.);
}
void main() {
  float encre = dedans(uA[0]), sable = dedans(uA[1]), a = max(encre, sable);
  if (a <= 0.) discard;
  sortie = vec4(mix(uCouleurs[0], uCouleurs[1], sable) * a, a);
}`;

export function creerHublot({ couleurs, voile, trait, traits, perdu }) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'trans trans-dessin', hidden: true });
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const morceau = (type, texte) => { const s = gl.createShader(type); gl.shaderSource(s, texte); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, morceau(gl.VERTEX_SHADER, SOMMETS)); gl.attachShader(p, morceau(gl.FRAGMENT_SHADER, POINTS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  const u = n => gl.getUniformLocation(p, n), U = { cadre: u('uCadre'), ecran: u('uEcran'), a: u('uA'), b: u('uB') };
  gl.useProgram(p); gl.uniform3fv(u('uCouleurs'), couleurs.flat());
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  canvas.addEventListener('webglcontextlost', () => { canvas.remove(); perdu(); });
  let W = 0, H = 0, f = 1;
  function taille() {
    if (W === innerWidth && H === innerHeight && f === Math.min(devicePixelRatio || 1, DPR_MAX)) return;
    W = innerWidth; H = innerHeight; f = Math.min(devicePixelRatio || 1, DPR_MAX);
    canvas.width = Math.round(W * f); canvas.height = Math.round(H * f);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.ecran, W, H);
  }
  const teindre = ([r, v, b, a = 1], o) => gl.clearColor(r * a * o, v * a * o, b * a * o, a * o);
  // formes : le bord encre puis le bord sable, [x, y, demi-largeur, demi-hauteur, angle, arrondi]. opacite : celle du voile. hauts : le haut de chaque trait, en px
  function dessiner(formes, opacite = 0, hauts = []) {
    taille();
    canvas.hidden = false;
    teindre(voile, opacite); gl.clear(gl.COLOR_BUFFER_BIT);
    if (opacite) {
      gl.enable(gl.SCISSOR_TEST); teindre(trait, opacite);
      const large = Math.max(1, Math.round(2 * f)), long = Math.round(H * 0.22 * f);
      hauts.forEach((y, i) => { gl.scissor(Math.round(traits[i] * W * f), Math.round(canvas.height - y * f) - long, large, long); gl.clear(gl.COLOR_BUFFER_BIT); });
      gl.disable(gl.SCISSOR_TEST);
    }
    const [, , , , a, n] = formes[0], bord = Math.max(...formes.map(([, , l, h]) => Math.hypot(l, h)));
    gl.uniform4fv(U.a, formes.flatMap(q => q.slice(0, 4))); gl.uniform3f(U.b, Math.cos(a), Math.sin(a), n);
    const [x, y] = formes[0];
    gl.uniform4f(U.cadre, Math.max(0, x - bord - 40), Math.max(0, y - bord - 40), Math.min(W, x + bord + 40), Math.min(H, y + bord + 40));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  dessiner([[0, 0, 1, 1, 0, 3], [0, 0, 1, 1, 0, 3]], 0.5, [0]);      // un premier dessin, pour que la carte graphique ait tout appris avant
  canvas.hidden = true;
  return { canvas, dessiner, cacher: () => { canvas.hidden = true; } };
}
