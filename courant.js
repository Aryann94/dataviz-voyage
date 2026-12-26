// ===== L'eau : un petit liquide que la souris remue, le même sur toutes les pages =====
// La carte graphique le calcule (WebGL 2) : la souris pousse l'eau, des tourbillons se forment, puis tout se calme.
// L'eau donne deux images : sa vitesse, qui fait onduler ce qu'on dessine, et la trace de la souris, en deux aplats à bord net.
//   accueil    : la trace montre les vraies couleurs (scene.js)
//   Pays       : les affiches et la photo ondulent (quiz-courant.js)
//   Passeports : la trace glisse sur la mer, les pays ondulent (globe.js)
//   Budget     : la trace passe derrière les tickets (budget.js)
// Deux canvas ne partagent pas leurs images : chaque page calcule donc sa propre eau, et seulement quand on la voit.
// Méthode : Jos Stam, « Stable Fluids » (1999), avec l'ordre des étapes de WebGL-Fluid-Simulation, de Pavel Dobryakov.
import { laisserFinir } from './chauffe.js';
import { borner, calme } from './ressort.js';

// ----- Réglages : les distances sont en hauteurs d'écran -----
const R = {
  suite: 16,                           // la rame suit la souris avec un peu de retard. Plus c'est grand, plus elle colle
  vitesse: 2.4,                        // la plus grande vitesse que la souris donne à l'eau, par seconde
  rayon: 0.085,                        // largeur du coup de rame
  repos: 1.1,                          // plus c'est grand, plus l'eau se calme vite
  tourbillon: 5,
  trace: 0.045,                        // largeur de la trace derrière la souris
  efface: 0.85,                        // plus c'est grand, plus la trace s'efface vite
};
export const PLI = 0.027;              // de combien l'eau décale un dessin, en secondes de courant
export const TONS = { jour: [0.06, 0.06], nuit: [0.1, 0.1] };      // l'opacité des deux aplats de la trace : encre le jour, crème la nuit
const GRILLE = 128, TRACE = 384;       // finesse du calcul, en points de haut
const TOURS  = 14;                     // passages de pression : ils empêchent l'eau de se tasser
const VEILLE = 5;                      // secondes sans mouvement : le calcul s'arrête

// ----- La souris ou le doigt, pour toutes les pages -----
const souris = { x: 0, y: 0, ici: false, quand: -1e9, pose: 0 };      // pose : change quand un doigt se pose ailleurs, l'eau ne le suit pas jusque-là
const viser = ({ clientX, clientY }) => { Object.assign(souris, { x: clientX, y: clientY, ici: true, quand: performance.now() }); };
if (!calme) {
  addEventListener('pointermove', viser, { passive: true });
  addEventListener('touchmove', ev => viser(ev.touches[0]), { passive: true });          // le navigateur coupe « pointermove » dès que le doigt monte ou descend
  addEventListener('pointerdown', ev => { Object.assign(souris, { x: ev.clientX, y: ev.clientY, ici: true }); if (ev.pointerType !== 'mouse') souris.pose++; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { souris.ici = false; });
}
export { souris };

// ----- À écrire dans les programmes des pages. Partout, uv.y descend, comme dans la page -----
// Quatre lectures : un contour ne casse pas d'une case du calcul à l'autre
export const ONDE = `uniform sampler2D eauVitesse;
vec2 onde(vec2 uv) {                                // de combien l'eau décale ce point, en hauteurs d'écran
  vec2 o = 1.4 / vec2(textureSize(eauVitesse, 0)), w = vec2(o.x, -o.y);
  vec2 v = .25 * (texture(eauVitesse, uv + o).xy + texture(eauVitesse, uv - o).xy + texture(eauVitesse, uv + w).xy + texture(eauVitesse, uv - w).xy);
  return v * ${PLI} / (1. + length(v) * .12);
}\n`;
export const TRACEE = `uniform sampler2D eauTrace;
vec2 tracee(vec2 uv) {                              // les deux aplats de la trace : le large, puis l'étroit
  float e = texture(eauTrace, uv).r, w = length(vec2(dFdx(e), dFdy(e))) * .7 + 1e-4;
  return vec2(smoothstep(.2 - w, .2 + w, e), smoothstep(.56 - w, .56 + w, e));
}\n`;
export const TETE = '#version 300 es\nprecision highp float; precision highp sampler2D;\n';

// ----- Les programmes de l'eau -----
const PARTOUT = `${TETE}uniform float miroir; out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = vec2(p.x, mix(p.y, 1. - p.y, miroir)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const CASE = `${TETE}in vec2 uv; out vec4 s; uniform vec2 pas; uniform float ratio;\n`;
const POUSSER = `${CASE}uniform sampler2D vitesse, quoi; uniform float dt, perte, force, rayon, trace; uniform vec2 a, b, elan;
void main() {                                       // chaque case va chercher ce que le courant lui apporte, puis la rame passe
  vec4 v = texture(quoi, uv - dt * texture(vitesse, uv).xy / vec2(ratio, 1.)) * perte;
  vec2 p = (uv - a) * vec2(ratio, 1.), c = (b - a) * vec2(ratio, 1.);
  float d = length(p - c * clamp(dot(p, c) / max(dot(c, c), 1e-9), 0., 1.)), g = exp(-d * d / (rayon * rayon)) * force;
  s = trace > .5 ? vec4(max(v.r, g)) : vec4(mix(v.xy, elan, g), 0., 0.);
}`;
const TOURNER = `${CASE}uniform sampler2D vitesse; uniform float dt, force;
vec2 V(vec2 p) { return texture(vitesse, p).xy; }
float tour(vec2 p) { return .5 * (V(p + vec2(pas.x, 0.)).y - V(p - vec2(pas.x, 0.)).y - V(p + vec2(0., pas.y)).x + V(p - vec2(0., pas.y)).x); }
void main() {                                       // redonne aux tourbillons l'élan que le calcul leur mange
  float ici = tour(uv), g = abs(tour(uv - vec2(pas.x, 0.))), d = abs(tour(uv + vec2(pas.x, 0.))), h = abs(tour(uv - vec2(0., pas.y))), b = abs(tour(uv + vec2(0., pas.y)));
  vec2 f = .5 * vec2(b - h, g - d); f /= length(f) + 1e-4;
  s = vec4(V(uv) + f * ici * force * dt, 0., 0.);
}`;
const TASSER = `${CASE}uniform sampler2D vitesse;
void main() { s = vec4(.5 * (texture(vitesse, uv + vec2(pas.x, 0.)).x - texture(vitesse, uv - vec2(pas.x, 0.)).x + texture(vitesse, uv + vec2(0., pas.y)).y - texture(vitesse, uv - vec2(0., pas.y)).y)); }`;
const PRESSER = `${CASE}uniform sampler2D pression, tasse; uniform float garde;
void main() { s = vec4(.25 * ((texture(pression, uv + vec2(pas.x, 0.)).r + texture(pression, uv - vec2(pas.x, 0.)).r + texture(pression, uv + vec2(0., pas.y)).r + texture(pression, uv - vec2(0., pas.y)).r) * garde - texture(tasse, uv).r)); }`;
const REDRESSER = `${CASE}uniform sampler2D vitesse, pression;
void main() { s = vec4(texture(vitesse, uv).xy - .5 * vec2(texture(pression, uv + vec2(pas.x, 0.)).r - texture(pression, uv - vec2(pas.x, 0.)).r, texture(pression, uv + vec2(0., pas.y)).r - texture(pression, uv - vec2(0., pas.y)).r), 0., 0.); }`;
const TEINDRE = `${CASE}${TRACEE}uniform vec3 teinte; uniform vec2 tons;
void main() { float a = dot(tracee(uv), tons); s = vec4(teinte * a, a); }`;

const lisser = (gl, mip) => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };

// ----- Les outils : un programme, ses réglages, une image envoyée à la carte graphique -----
export function creerOutils(gl) {
  const compile = gl.getExtension('KHR_parallel_shader_compile');
  return {
    // Les programmes sont-ils prêts ? Demander leur résultat plus tôt arrêterait la page jusque-là
    patienter: async liste => { for (let i = 0; compile && i < 200 && !liste.every(({ p }) => gl.getProgramParameter(p, compile.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 15)); },
    programme(sommets, points) {
      const p = gl.createProgram();
      for (const [type, texte] of [[gl.VERTEX_SHADER, sommets], [gl.FRAGMENT_SHADER, points]]) { const s = gl.createShader(type); gl.shaderSource(s, texte); gl.compileShader(s); gl.attachShader(p, s); }
      gl.linkProgram(p);
      return { p, u: {} };
    },
    // Les programmes se préparent tous en même temps : on ne demande le résultat qu'après les avoir tous lancés
    verifier({ p, u }) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n'));
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    },
    // Une valeur seule, un couple, une couleur ou une texture : chaque réglage va à sa place
    regler({ p, u }, valeurs) {
      gl.useProgram(p);
      let unite = 0;
      for (const [nom, v] of Object.entries(valeurs)) {
        if (!(nom in u)) continue;
        if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u[nom], unite++); }
        else if (typeof v === 'number') gl.uniform1f(u[nom], v);
        else gl[`uniform${v.length}fv`](u[nom], v);
      }
    },
    envoyer(source) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      lisser(gl, true);
      return t;
    },
  };
}

// gl : le dessin de la page (WebGL 2). trace : largeur de la trace, si la page en veut une autre.
// Rend null quand la carte graphique ne sait pas faire. Après avancer(), une page dessinée par three.js appelle resetState().
export function creerEau(gl, { trace: largeur = R.trace } = {}) {
  if (calme || !gl?.texStorage2D || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const { programme, verifier, regler, patienter } = creerOutils(gl), compile = gl.getExtension('KHR_parallel_shader_compile');
  const P = { pousser: programme(PARTOUT, POUSSER), tourner: programme(PARTOUT, TOURNER), tasser: programme(PARTOUT, TASSER), presser: programme(PARTOUT, PRESSER), redresser: programme(PARTOUT, REDRESSER), teindre: programme(PARTOUT, TEINDRE) };
  let T = null, etat = 'attend', rame = null, pose = 0, dernier = 0;
  const permis = new Set();              // les nombres que la carte graphique accepte. Le lui demander arrête la page : une fois par sorte suffit

  function toile(l, h, type) {
    const texture = gl.createTexture(), cadre = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, type, l, h);
    lisser(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cadre);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (!permis.has(type) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('la carte graphique refuse ces nombres');
    permis.add(type);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, cadre, l, h };
  }
  const paire = (...a) => ({ ici: toile(...a), autre: toile(...a), tourner() { [this.ici, this.autre] = [this.autre, this.ici]; } });
  const toiles = () => [T.vitesse.ici, T.vitesse.autre, T.pression.ici, T.pression.autre, T.tasse, T.trace.ici, T.trace.autre];
  function remplir(ratio) {
    if (T) for (const t of toiles()) { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.cadre); }
    const l = Math.round(GRILLE * ratio);
    T = { ratio, forme: ratio, vitesse: paire(l, GRILLE, gl.RG16F), pression: paire(l, GRILLE, gl.R16F), tasse: toile(l, GRILLE, gl.R16F), trace: paire(Math.round(TRACE * ratio), TRACE, gl.R16F) };
  }
  function passer(prog, vers, valeurs) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, vers.cadre);
    gl.viewport(0, 0, vers.l, vers.h);
    regler(prog, { miroir: 0, pas: [1 / vers.l, 1 / vers.h], ratio: T.ratio, ...valeurs });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Prête quand la carte graphique a fini de préparer les programmes. attendre : on bloque la page jusque-là
  function prete(attendre = false) {
    if (etat !== 'attend') return etat === 'prete';
    if (!attendre && compile && !Object.values(P).every(({ p }) => gl.getProgramParameter(p, compile.COMPLETION_STATUS_KHR))) return false;
    try { Object.values(P).forEach(verifier); remplir(innerWidth / innerHeight); etat = 'prete'; } catch (erreur) { console.warn('Le courant reste coupé :', erreur.message); etat = 'coupee'; }
    return etat === 'prete';
  }

  // boite : où est le dessin dans la fenêtre. Un pas de calcul : la rame suit la souris, l'eau suit la rame
  function couler(dt, boite, largeur) {
    const ratio = boite.width / boite.height;
    if (Math.abs(ratio / T.forme - 1) > 0.06) remplir(ratio); else T.ratio = ratio;      // une barre de défilement en plus ne vaut pas de tout refaire
    if (pose !== souris.pose) { pose = souris.pose; rame = null; }
    let a = [-9, -9], b = a, elan = [0, 0], vif = 0;
    if (!souris.ici) rame = null;
    else {
      const p = { x: (souris.x - boite.left) / boite.width, y: (souris.y - boite.top) / boite.height };
      rame ??= { ...p };
      a = [rame.x, rame.y];
      const k = 1 - Math.exp(-R.suite * dt);
      rame.x += (p.x - rame.x) * k; rame.y += (p.y - rame.y) * k;
      b = [rame.x, rame.y];
      const vx = (b[0] - a[0]) * T.ratio / dt, vy = (b[1] - a[1]) / dt, v = Math.hypot(vx, vy);
      vif = 1 - Math.exp(-v / R.vitesse);
      if (v > 1e-4) elan = [vx / v * vif * R.vitesse, vy / v * vif * R.vitesse];
    }
    gl.bindVertexArray(null);
    for (const e of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(e);
    gl.colorMask(true, true, true, true);
    const { vitesse, pression, tasse, trace } = T, force = 1 - Math.exp(-55 * dt);
    passer(P.pousser, vitesse.autre, { vitesse: vitesse.ici.texture, quoi: vitesse.ici.texture, dt, perte: Math.exp(-R.repos * dt), a, b, elan, force: vif > 0.004 ? force : 0, rayon: R.rayon * (0.7 + 0.5 * vif), trace: 0 });
    vitesse.tourner();
    passer(P.tourner, vitesse.autre, { vitesse: vitesse.ici.texture, dt, force: R.tourbillon });
    vitesse.tourner();
    passer(P.tasser, tasse, { vitesse: vitesse.ici.texture });
    for (let i = 0; i < TOURS; i++) { passer(P.presser, pression.autre, { pression: pression.ici.texture, tasse: tasse.texture, garde: i ? 1 : 0.8 }); pression.tourner(); }
    passer(P.redresser, vitesse.autre, { vitesse: vitesse.ici.texture, pression: pression.ici.texture });
    vitesse.tourner();
    passer(P.pousser, trace.autre, { vitesse: vitesse.ici.texture, quoi: trace.ici.texture, dt, perte: Math.exp(-R.efface * dt), a, b, elan, force: borner(0, 1, vif * 2.6), rayon: largeur * (0.5 + 1.1 * vif), trace: 1 });
    trace.tourner();
  }

  return {
    prete,
    // Tout ce qui est long la première fois, fait avant qu'on regarde : les programmes, puis un passage à blanc. Sinon la page s'arrête au premier mouvement de la souris
    // apres : appelé dès que l'eau a rendu la carte graphique (three.js y reprend ses réglages à zéro)
    async chauffer(apres) {
      await patienter(Object.values(P));
      await laisserFinir(gl);                                           // elle a peut-être encore le travail de la page à finir : les questions qui suivent l'attendraient
      if (dernier || !prete()) return;                                  // déjà en route
      couler(1 / 60, { left: 0, top: 0, width: innerWidth, height: innerHeight }, largeur);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.teindre([0, 0, 0], [0, 0]);
      this.vider();
      apres?.();
      await laisserFinir(gl);
    },
    // Rend true tant que l'eau bouge : la page n'a rien à redessiner le reste du temps. large : la largeur de la trace, si elle change en route
    avancer(dt, boite, large = largeur) {
      const ms = performance.now();
      if (ms - souris.quand > VEILLE * 1000) return false;
      if (typeof boite === 'function') boite = boite();                 // mesurée seulement si l'eau bouge
      if (!boite.width || !boite.height || !prete()) return false;
      if (ms - dernier > 250) rame = null;                              // l'eau dormait, ou la page était cachée : on repart de la souris, sans grand trait
      dernier = ms;
      couler(borner(1 / 240, 1 / 30, dt), boite, large);
      return true;
    },
    // La trace seule, en couleur, sur le dessin en cours
    teindre(teinte, tons) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      regler(P.teindre, { miroir: 1, eauTrace: T.trace.ici.texture, teinte, tons });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    vider() {
      if (T) for (const t of toiles()) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.cadre); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      rame = null;
    },
    get dort() { return performance.now() - souris.quand > VEILLE * 1000; },
    get vitesse() { return T?.vitesse.ici.texture ?? null; },
    get trace() { return T?.trace.ici.texture ?? null; },
  };
}

// ----- La trace seule, pour une page qui n'a pas de dessin WebGL à elle : un canvas posé sur toute la fenêtre -----
// La page l'insère où elle veut, derrière ou devant son contenu, et appelle avancer(dt) à chaque image
export function creerTrace({ classe = 'trace', teinte, tons = TONS.jour } = {}) {
  if (calme) return null;
  const canvas = Object.assign(document.createElement('canvas'), { className: classe });
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false }), eau = creerEau(gl);
  if (!eau) return null;
  let vide = true, coupe = false;
  eau.chauffer();
  canvas.addEventListener('webglcontextlost', () => { coupe = true; canvas.remove(); });
  return {
    canvas,
    avancer(dt, large) {
      if (coupe || (vide && eau.dort)) return false;
      const l = canvas.clientWidth, h = canvas.clientHeight;
      if (!l || !h) return false;
      const vif = eau.avancer(dt, canvas.getBoundingClientRect(), large);
      if (!vif && vide) return false;
      const f = Math.min(devicePixelRatio || 1, 2), L = Math.round(l * f), H = Math.round(h * f);
      if (L !== canvas.width || H !== canvas.height) { canvas.width = L; canvas.height = H; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, L, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (vif) eau.teindre(teinte, tons);
      vide = !vif;
      return vif;
    },
  };
}

// Une couleur de variables.css, en trois nombres de 0 à 1
export const couleur = nom => { const n = parseInt(getComputedStyle(document.documentElement).getPropertyValue(nom).trim().slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255); };
