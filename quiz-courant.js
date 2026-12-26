// ===== L'eau de la page Pays : les affiches et la photo du résultat ondulent au passage de la souris =====
// L'eau est calculée par courant.js. Les cartes et la photo sont dessinées ici en entier, contour compris, pour que leurs bords
// ondulent aussi. Les vraies cartes HTML restent à leur place, transparentes : c'est elles qu'on clique, qu'on lit et qu'on atteint au clavier.
// Sans WebGL 2 ou en mouvement réduit, creerCourant rend null et la page garde ses images en CSS, dessinées pareil.
import { ressort, avancer, borner, calme } from './ressort.js';
import { laisserFinir } from './chauffe.js';
import { taches } from './quiz-encre.js';
import { creerEau, creerOutils, couleur, souris, ONDE, TRACEE, TETE, TONS } from './courant.js';

// ----- La photo du résultat devient une affiche là où passe la souris. À l'accueil, c'est l'inverse : les vraies couleurs apparaissent -----
const PEINTE = [0.6, 0.4];             // la part d'affiche dans chaque aplat de la trace
const LARGE  = 0.065;                  // largeur de la trace tant qu'on voit la photo, en hauteurs d'écran

const POSER = `${TETE}uniform vec2 ecran, centre, demi; uniform float angle, marge; out vec2 p, uv;
void main() {
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (demi + marge);
  float c = cos(angle), n = sin(angle);
  uv = (centre + vec2(c * p.x - n * p.y, n * p.x + c * p.y)) / ecran;
  gl_Position = vec4(uv.x * 2. - 1., 1. - 2. * uv.y, 0., 1.);
}`;
const FORME = `${TETE}${ONDE}in vec2 p, uv; out vec4 s;
uniform sampler2D dessin;
uniform vec2 ecran, demi;
uniform vec4 vue, cache;                            // vue : le centre de l'image, puis de quoi passer des pixels au dessin. cache : centre et taille de la partie visible
uniform float rayon, cacheRayon, trait, pret;
uniform vec3 encre, sable;
float boite(vec2 q, vec2 b, float r) { vec2 k = abs(q) - b + r; return length(max(k, 0.)) + min(max(k.x, k.y), 0.) - r; }
float dedans(float d) { return clamp(.5 - d / max(length(vec2(dFdx(d), dFdy(d))), 1e-4), 0., 1.); }
float decoupe(vec2 q) {                             // l'arrivée se fait derrière un cache
  return dedans(boite(q, demi, rayon)) * (cache.z > 0. ? dedans(boite(q - cache.xy, cache.zw, cacheRayon)) : 1.);
}\n`;
const CARTE = `${FORME}uniform sampler2D mot;
uniform vec2 fenetre, fenetreDemi, nom, nomDemi;
uniform vec4 tache;
uniform float angle, fenetreRayon, relief, tacheRayon, nomme;
uniform vec3 creme, tranche, ombre, papier;
void main() {
  vec2 v = onde(uv) * ecran.y; float c = cos(angle), n = sin(angle);
  vec2 q = p - vec2(c * v.x + n * v.y, c * v.y - n * v.x);                          // l'eau emporte la carte : on lit un peu en amont
  vec2 b = demi - trait; float r = max(rayon - trait, 0.);
  vec3 k = mix(sable, creme, dedans(boite(q + vec2(0., 2. * relief), b, r)));      // la même tranche que les touches du site : deux ombres, puis l'encre
  k = mix(ombre, k, dedans(boite(q + vec2(0., 1.5 * relief), b, r)));
  k = mix(tranche, k, dedans(boite(q + vec2(0., relief), b, r)));
  k = mix(encre, k, dedans(boite(q, b, r)));
  vec2 f = q - fenetre; float bord = boite(f, fenetreDemi, fenetreRayon);
  vec3 i = mix(sable, texture(dessin, .5 + (f - vue.xy) * vue.zw).rgb, pret);
  i = mix(mix(encre, papier, dot(i, vec3(.299, .587, .114))), i, max(dedans(boite(q - tache.xy, tache.zw, tacheRayon)), 1. - pret));      // la couleur suit la souris d'une photo à l'autre
  k = mix(k, encre, dedans(bord));
  k = mix(k, i, dedans(bord + trait));
  vec2 t = (q - nom) / (2. * nomDemi) + .5;
  k = mix(k, encre, nomme * texture(mot, t).a * step(abs(t.x - .5), .5) * step(abs(t.y - .5), .5));
  float forme = decoupe(q); s = vec4(k * forme, forme);
}`;
const PHOTO = `${FORME}${TRACEE}uniform sampler2D affiche;
uniform float peinte;
vec3 nette(vec2 lieu) {                             // la photo lue sur seize points (Catmull-Rom, en neuf lectures) : aussi nette que dans une balise img
  vec2 g = vec2(textureSize(dessin, 0)); float n = max(0., floor(log2(max(length(dFdx(lieu) * g), length(dFdy(lieu) * g)))));
  g = vec2(textureSize(dessin, int(n)));
  vec2 l = lieu * g, c = floor(l - .5) + .5, f = l - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w3 = f * f * (.5 * f - .5), w = 1. - w0 - w3, m = c + f * (.5 + f * (2. - 1.5 * f)) / w;
  vec3 x = vec3(c.x - 1., m.x, c.x + 2.) / g.x, y = vec3(c.y - 1., m.y, c.y + 2.) / g.y, X = vec3(w0.x, w.x, w3.x), Y = vec3(w0.y, w.y, w3.y), s = vec3(0.);
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) s += textureLod(dessin, vec2(x[i], y[j]), n).rgb * X[i] * Y[j];
  return clamp(s, 0., 1.);
}
void main() {
  vec2 q = p - onde(uv) * ecran.y, lieu = .5 + (q - vue.xy) * vue.zw;
  vec3 i = nette(lieu);
  i = mix(i, texture(affiche, lieu).rgb, peinte * dot(tracee(uv), vec2(${PEINTE})));   // là où passe la souris, l'affiche apparaît
  vec3 k = mix(encre, mix(sable, i, pret), dedans(boite(q, demi, rayon) + trait));
  float forme = decoupe(q); s = vec4(k * forme, forme);
}`;

// page : la page Pays. roue : rend la roue du départ, ou null. Les cartes des duels et la photo sont lues dans la page.
export async function creerCourant(page, roue) {
  if (calme || !window.gsap) return null;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'courant' });
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false }), eau = creerEau(gl);
  if (!eau) return null;
  const { programme, verifier, regler, envoyer, patienter } = creerOutils(gl), carte = programme(POSER, CARTE), photo = programme(POSER, PHOTO);
  await patienter([carte, photo]); await eau.chauffer();
  if (!eau.prete(true)) return null;
  try { verifier(carte); verifier(photo); } catch (erreur) { console.warn('Le courant reste coupé :', erreur.message); return null; }
  for (const { p } of [carte, photo]) { gl.useProgram(p); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); await laisserFinir(gl); }      // à blanc : ce premier dessin tomberait pendant l'arrivée du titre

  // ----- Couleurs et dessins -----
  const T = { creme: couleur('--key'), encre: couleur('--ink'), tranche: couleur('--key-edge'), ombre: couleur('--key-shade'), papier: couleur('--cream'), sable: couleur('--sand') };
  const dessins = new Map(), aPoser = [], ABSENTE = { texture: null, ratio: 1 };      // le navigateur n'a pas encore choisi son fichier : le cadre attend, couleur sable
  const vide = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, vide);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  // Une image est décodée hors de la page, puis envoyée à la carte graphique, une seule à la fois : rien ne s'arrête.
  // sorte : 'roue' ou 'photo' rendent leur place dès qu'on quitte leur écran
  function dessin(adresse, sorte = '') {
    let d = dessins.get(adresse);
    if (!d) {
      dessins.set(adresse, d = { texture: null, ratio: 1, sorte });
      fetch(adresse).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => createImageBitmap(b)).then(i => {
        d.ratio = i.width / i.height;
        aPoser.push(() => { if (dessins.get(adresse) === d) d.texture = envoyer(i); i.close(); });
      }).catch(erreur => console.warn('Image absente :', adresse, erreur));
    }
    return d;
  }
  function oublier(sorte) { for (const [cle, d] of dessins) if (d.sorte === sorte) { gl.deleteTexture(d.texture); dessins.delete(cle); } }
  // Le nom d'un pays, écrit une fois à la taille de l'écran
  function ecrire(texte, l, h) {
    const cle = `${texte}|${l}|${h}`;
    let d = dessins.get(cle);
    if (!d) {
      dessins.set(cle, d = { texture: null, sorte: 'roue' });
      aPoser.push(() => {
        if (dessins.get(cle) !== d) return;
        const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(l * finesse), height: Math.ceil(h * finesse) }), g = c.getContext('2d');
        let taille = c.height * 0.94;
        g.font = `${taille}px Evori`;
        taille *= Math.min(1, c.width * 0.98 / g.measureText(texte).width);
        g.font = `${taille}px Evori`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(texte, c.width / 2, c.height * 0.53);
        d.texture = envoyer(c);
      });
    }
    return d;
  }

  // ----- Les cartes des duels, lues dans la page à chaque image : elles s'élargissent et arrivent comme le dit le CSS -----
  const suivis = new WeakMap(), CHOISIE = '.choix:not(.souris-immobile) > .photo-choix:hover, .photo-choix:is(:focus-visible, .choisi)';
  const survolable = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Le cercle de couleur du groupe (quiz-encre.js), dans le repère de cette carte : centre, demi-tailles, arrondi. Sans lui, la photo est toute en couleurs
  function tacheDe(e) {
    const t = taches.get(e.parentElement);
    if (!t) return null;
    const r = t.rayons.get(e) || 0;
    return [t.x - e.offsetLeft - e.offsetWidth / 2, t.y - e.offsetTop - e.offsetHeight / 2, r - 1, r - 1, Math.max(0, r - 1)];
  }
  function lireDuel(e, dt) {
    let m = suivis.get(e);
    if (!m) suivis.set(e, m = { fenetre: e.querySelector('.fenetre'), image: e.querySelector('img'), couleur: ressort(survolable ? 0 : 1, 7, 1), tranche: parseFloat(getComputedStyle(e).getPropertyValue('--tranche')), rayon: parseFloat(getComputedStyle(e).borderTopLeftRadius), dedans: parseFloat(getComputedStyle(e.querySelector('.fenetre')).borderTopLeftRadius) });
    const r = e.getBoundingClientRect(), { fenetre: f } = m, vol = parseFloat(e.style.getPropertyValue('--vol')) || 0, zoom = parseFloat(e.style.getPropertyValue('--zoom')) || 1;
    if (survolable) {
      m.couleur.but = e.matches(CHOISIE) ? 1 : 0;
      avancer(m.couleur, dt);
    }
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.width, h: r.height, angle: 0, trait: e.clientLeft, rayon: m.rayon,
      cache: vol ? [0, -vol * r.height / 100, r.width / 2, r.height / 2] : null, cacheRayon: m.rayon,
      fenetre: [e.clientLeft + f.offsetLeft, e.clientTop + f.offsetTop, f.offsetWidth, f.offsetHeight, m.dedans],
      image: m.image.currentSrc || m.image.src, zoom: zoom * (1 + 0.05 * m.couleur.v), tache: survolable ? tacheDe(e) : null, relief: m.tranche * (e.matches(':active, .choisi') ? 0.5 : 1) };
  }
  // ----- La photo du résultat : une fenêtre sur une image plus grande, qui s'ouvre puis glisse selon le CSS -----
  function lirePhoto(cadre) {
    const photo = cadre.querySelector('img'), r = cadre.getBoundingClientRect(), i = photo.getBoundingClientRect(), rayon = parseFloat(getComputedStyle(cadre).borderTopLeftRadius);
    const x = r.left + r.width / 2, y = r.top + r.height / 2, coupe = /inset\((.+?) round (.+?)px/.exec(cadre.style.clipPath);      // l'ouverture : 1 à 4 marges en %, puis l'arrondi
    const [haut = 0, droite = haut, bas = haut, gauche = droite] = coupe ? coupe[1].split(' ').map(v => parseFloat(v) / 100) : [];
    return { x, y, l: r.width, h: r.height, trait: parseFloat(getComputedStyle(cadre, '::after').borderTopWidth), rayon,
      cache: coupe && [(gauche - droite) / 2 * r.width, (haut - bas) / 2 * r.height, (1 - gauche - droite) / 2 * r.width, (1 - haut - bas) / 2 * r.height], cacheRayon: coupe ? parseFloat(coupe[2]) : 0,
      image: photo.currentSrc, dans: [i.left + i.width / 2 - x, i.top + i.height / 2 - y, i.width, i.height] };
  }

  // Ce qu'une carte et la photo ont en commun. place : où est l'image, comme object-fit: cover
  function cadrer(c, d, boite, [ix, iy, il, ih], zoom = 1) {
    const cadre = il / ih > d.ratio ? [1, d.ratio * ih / il] : [il / ih / d.ratio, 1];
    return { eauVitesse: eau.vitesse, dessin: d.texture ?? vide, pret: d.texture ? borner(0, 1, (avant - (d.pose ??= avant)) / 300) : 0,
      ecran: [boite.width, boite.height], centre: [c.x - boite.left, c.y - boite.top], demi: [c.l / 2, c.h / 2], angle: c.angle ?? 0, marge: boite.height * 0.07,
      rayon: c.rayon, trait: c.trait, cache: c.cache ?? [0, 0, 0, 0], cacheRayon: c.cacheRayon ?? 0, vue: [ix, iy, cadre[0] / zoom / il, cadre[1] / zoom / ih] };
  }
  function dessinerCarte(c, boite) {
    const d = dessin(c.image, c.nom ? 'roue' : ''), n = c.nom && ecrire(c.nom.texte, c.nom.l, c.nom.h), [fx, fy, fl, fh, fr] = c.fenetre;
    regler(carte, { ...cadrer(c, d, boite, [0, 0, fl, fh], c.zoom), mot: n?.texture ?? vide, relief: c.relief,
      fenetre: [fx + fl / 2 - c.l / 2, fy + fh / 2 - c.h / 2], fenetreDemi: [fl / 2, fh / 2], fenetreRayon: fr,
      tache: c.tache ? c.tache.slice(0, 4) : [0, 0, 1e5, 1e5], tacheRayon: c.tache?.[4] ?? 0,
      nomme: n?.texture ? 1 : 0, nom: c.nom ? [c.nom.x + c.nom.l / 2 - c.l / 2, c.nom.y + c.nom.h / 2 - c.h / 2] : [0, 0], nomDemi: c.nom ? [c.nom.l / 2, c.nom.h / 2] : [1, 1], ...T });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const enAffiche = adresse => adresse.replace(/-\d+\.avif$/, '-affiche-large.avif');
  function dessinerPhoto(c, boite) {
    const d = c.image ? dessin(c.image, 'photo') : ABSENTE, a = c.image ? dessin(enAffiche(c.image), 'photo') : ABSENTE;
    regler(photo, { ...cadrer(c, d, boite, c.dans), eauTrace: eau.trace, affiche: a.texture ?? vide, peinte: a.texture ? 1 : 0, encre: T.encre, sable: T.sable });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ----- La page du résultat : la trace passe entre le fond de chaque partie et son texte -----
  // Chaque partie a son canvas, calé sur la fenêtre, qui recopie la trace. Hors de l'écran ou sans mouvement, il rend sa place.
  let fonds = [];
  function poserFonds() {
    fonds = [...page.querySelectorAll('.pays-fixe, .face, .saviez, .visiere, .etsi, .fin')].map(partie => {
      const boite = Object.assign(document.createElement('div'), { className: 'eau' }), toile = document.createElement('canvas'), ciel = partie.querySelector(':scope > .decor:not(.decor--double)');
      boite.setAttribute('aria-hidden', 'true');
      toile.width = toile.height = 1;
      boite.append(toile);
      if (ciel) ciel.after(boite); else partie.prepend(boite);
      return { boite, toile, g: toile.getContext('2d'), nuit: partie.matches('.visiere, .fin'), r: null };
    });
  }
  function recopier(vif, W, H) {
    const k = Math.min(canvas.width / W, Math.max(1, Math.sqrt(1e6 / (W * H)))), l = Math.round(W * k), h = Math.round(H * k), vus = [];      // un aplat pâle se passe de toute la finesse d'un grand écran
    for (const f of fonds) {
      f.r = f.boite.getBoundingClientRect();
      if (vif && f.r.bottom > 0 && f.r.top < H) vus.push(f); else if (f.toile.width > 1) f.toile.width = f.toile.height = 1;
    }
    gl.viewport(0, 0, l, h);
    for (const nuit of [false, true]) {
      const ici = vus.filter(f => f.nuit === nuit);
      if (!ici.length) continue;
      gl.clear(gl.COLOR_BUFFER_BIT);
      eau.teindre(nuit ? T.papier : T.encre, nuit ? TONS.nuit : TONS.jour);
      for (const { toile, g, r } of ici) {
        if (toile.width !== l || toile.height !== h) { toile.width = l; toile.height = h; Object.assign(toile.style, { width: `${W}px`, height: `${H}px` }); }
        toile.style.transform = `translate(${-r.left}px, ${-r.top}px)`;
        g.globalCompositeOperation = 'copy';
        g.drawImage(canvas, 0, canvas.height - h, l, h, 0, 0, l, h);
      }
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  let finesse = 1, avant = 0, coupe = false, ecran = '';
  function image() {
    const ms = performance.now(), dt = borner(1 / 240, 1 / 30, (ms - avant) / 1000);
    avant = ms;
    if (page.hidden || coupe) return;
    const fini = page.dataset.ecran === 'resultat', cadre = fini ? page.querySelector('.pays.anime .pays-photo') : null;
    // Le canvas est derrière les cartes. Au résultat, il prend la place de la photo, sous le nom du pays
    const lieu = fini ? cadre?.closest('.pays-fixe') : page;
    if (lieu && canvas.parentElement !== lieu) { if (fini) lieu.prepend(canvas); else page.querySelector('.decor').after(canvas); }
    if (page.dataset.ecran !== ecran || (fonds.length && !fonds[0].boite.isConnected)) {      // un autre écran, ou un autre résultat à la place du premier
      oublier({ depart: 'roue', resultat: 'photo' }[ecran]);
      ecran = page.dataset.ecran;
      fonds = [];
      if (fini) poserFonds();
    }
    canvas.hidden = fini && !cadre;
    if (ecran === 'arrivee') { const p = page.querySelector('.chauffe .pays-photo img')?.currentSrc; if (p) { dessin(p, 'photo'); dessin(enAffiche(p), 'photo'); } }      // elles sont déjà sur la carte graphique quand la photo s'ouvre
    aPoser.shift()?.();

    // Un nombre entier de points, et la taille qui va avec : étiré d'un demi-point par le navigateur, le dessin serait un peu flou
    const f = Math.min(devicePixelRatio || 1, 2), [large, haut] = canvas.hidden ? [innerWidth, innerHeight] : [canvas.parentElement.clientWidth, canvas.parentElement.clientHeight];
    const l = Math.floor(large * f), h = Math.floor(haut * f), W = l / f, H = h / f;
    if (l !== canvas.width || h !== canvas.height) { canvas.width = l; canvas.height = h; finesse = f; Object.assign(canvas.style, { width: `${W}px`, height: `${H}px` }); }
    const boite = fini ? { left: 0, top: 0, width: W, height: H } : canvas.getBoundingClientRect();
    const vue = cadre && !(cadre.closest('.pays').nextElementSibling?.getBoundingClientRect().top < -W * 0.1);      // faux dès que la suite de la page est passée devant la photo
    const vif = eau.avancer(dt, boite, vue ? LARGE : undefined);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, l, h);
    gl.clearColor(0, 0, 0, 0);
    if (fini) {
      recopier(vif, W, H);
      if (vue) dessinerPhoto(lirePhoto(cadre), boite);
      return;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    const nuit = page.classList.contains('est-nuit');
    eau.teindre(nuit ? T.papier : T.encre, nuit ? TONS.nuit : TONS.jour);
    for (const c of roue()?.vues() ?? []) dessinerCarte(c, boite);
    for (const e of page.querySelectorAll('.choix > .photo-choix')) dessinerCarte(lireDuel(e, dt), boite);
  }
  // La carte graphique a lâché : on revient aux images en CSS
  canvas.addEventListener('webglcontextlost', () => { coupe = true; page.classList.remove('avec-courant'); gsap.ticker.remove(image); canvas.remove(); fonds.forEach(f => f.boite.remove()); });

  page.classList.add('avec-courant');
  document.fonts.load('20px Evori').then(() => gsap.ticker.add(image));
  return { canvas, preparer: (adresse, deLaRoue) => dessin(adresse, deLaRoue ? 'roue' : '') };
}
