// ===== Page Projet : la galerie des photos, une bande sans fin d'affiches =====
// Les affiches sont posées sur une grande roue. L'eau (courant.js) les fait onduler, et montre la vraie photo là où passe la souris ou le doigt.
// On tire la bande, on la pousse au pavé tactile, avec les deux boutons ou avec les flèches du clavier. Elle s'arrête toujours sur une image.
// Sans WebGL 2 ou en mouvement réduit, creerGalerie rend null : la page ouvre alors la liste des photos.
import { ressort, avancer, borner, calme } from './ressort.js';
import { creerEau, creerOutils, couleur, ONDE, TRACEE, TETE } from './courant.js';

// ----- Réglages : les tailles sont en parts de la hauteur du dessin -----
const CARTE  = 0.68;                   // hauteur d'une affiche
const FLECHE = 0.1;                    // de combien la bande descend sur les côtés
const ECART  = 0.085;                  // entre deux affiches
const TRACE  = 0.15;                   // largeur de la trace qui montre la photo
const ZOOM   = 1.14;                   // l'image dépasse de sa fenêtre et y glisse quand l'affiche traverse l'écran
const PENCHE = 1 / 9000, PENCHE_MAX = 0.2;      // les affiches penchent avec la vitesse
const POIDS  = { libre: 6.5, main: 22 };        // raideur du ressort : lâchée, puis tenue
const ELAN   = 0.32;                   // secondes d'élan quand on lâche la bande
const PAGE   = 0.22;                   // ce que le défilement de la page donne à la bande
const PAS    = 24;                     // tranches par affiche, pour qu'elle suive la courbe

const SOMMETS = `${TETE}uniform vec2 ecran, centre, demi; uniform float marge, rayonRoue, penche; out vec2 p, uv; out float angle;
void main() {
  p = (vec2(float(gl_VertexID >> 1) / ${PAS}., gl_VertexID & 1) * 2. - 1.) * (demi + marge);
  angle = (centre.x - ecran.x * .5 + p.x - p.y * penche) / rayonRoue;
  float r = rayonRoue - p.y;
  uv = vec2(ecran.x * .5 + sin(angle) * r, centre.y + rayonRoue - cos(angle) * r) / ecran;
  gl_Position = vec4(uv.x * 2. - 1., 1. - 2. * uv.y, 0., 1.);
}`;
const POINTS = `${TETE}${ONDE}${TRACEE}in vec2 p, uv; in float angle; out vec4 s;
uniform sampler2D affiche, photo;
uniform vec2 ecran, demi, ombre;
uniform float rayon, cadre, trait, glisse, prete, vraie;
uniform vec3 encre, creme, sable;
float boite(vec2 q, vec2 b, float r) { vec2 k = abs(q) - b + r; return length(max(k, 0.)) + min(max(k.x, k.y), 0.) - r; }
float dedans(float d) { return clamp(.5 - d / max(length(vec2(dFdx(d), dFdy(d))), 1e-4), 0., 1.); }
void main() {
  vec2 v = onde(uv) * ecran.y; float c = cos(angle), n = sin(angle);
  vec2 q = p - vec2(c * v.x + n * v.y, c * v.y - n * v.x);                          // l'eau emporte l'affiche : on lit un peu en amont
  vec2 f = demi - cadre, lieu = .5 + .5 * q / f / ${ZOOM} + vec2(glisse, 0.);
  vec3 i = mix(sable, texture(affiche, lieu).rgb, prete);
  i = mix(i, texture(photo, lieu).rgb, vraie * dot(tracee(uv), vec2(.55, .45)));   // deux aplats à bord net, comme partout
  float bord = boite(q, demi, rayon), dans = boite(q, f, max(rayon - cadre, 2.));
  vec3 k = mix(encre, creme, dedans(bord + trait));
  k = mix(k, encre, dedans(dans - trait * .75));
  k = mix(k, i, dedans(dans));
  float forme = dedans(bord), dessous = dedans(boite(q - ombre, demi, rayon));
  s = vec4(k * forme, forme) + vec4(encre, 1.) * dessous * (1. - forme);
}`;

// photos : [{ image, nom, lieu, auteur, licence, page, cadrage, large }], large vrai pour une photo de question
export async function creerGalerie(zone, photos) {
  if (calme) return null;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false }), eau = creerEau(gl, { trace: TRACE });
  if (!eau) return null;
  const { programme, verifier, regler, envoyer, patienter } = creerOutils(gl), carte = programme(SOMMETS, POINTS);
  await patienter([carte]); await eau.chauffer();
  if (!eau.prete(true)) return null;
  try { verifier(carte); } catch (erreur) { console.warn('La galerie reste une liste :', erreur.message); return null; }
  const bande = zone.querySelector('.pj-bande'), legende = zone.querySelector('.pj-legende'), dit = zone.querySelector('.pj-dit'), lien = zone.querySelector('.pj-original');
  bande.append(canvas);
  const T = { encre: couleur('--ink'), creme: couleur('--key'), sable: couleur('--sand') };
  const vide = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, vide);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  // ----- Les images : seulement celles qui approchent, décodées hors de la page et envoyées une par une. Les lointaines rendent leur place -----
  let visible = false;
  const aPoser = [], cartes = photos.map(p => ({ ...p, affiche: null, vraie: null }));
  function charger(c, sorte) {
    if (c[sorte]) return;
    const d = c[sorte] = { texture: null, pose: 0 }, ratio = c.large ? 3 / 2 : 3 / 4;
    const adresse = `img/photos/${c.image}-${sorte === 'vraie' ? '1280' : c.large ? 'affiche' : 'affiche-large'}.avif`;
    fetch(adresse).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(async b => {
      const i = await createImageBitmap(b), l = Math.min(i.width, i.height * ratio), h = l / ratio;      // l'affiche et la photo sont découpées au même endroit
      const j = await createImageBitmap(i, Math.round((i.width - l) * c.cadrage), Math.round((i.height - h) / 2), Math.round(l), Math.round(h), { resizeWidth: Math.round(Math.min(h, 853) * ratio), resizeHeight: Math.round(Math.min(h, 853)), resizeQuality: 'high' });
      i.close();
      aPoser.push(() => { if (c[sorte] === d) { d.texture = envoyer(j); d.pose = performance.now(); } j.close(); });
      if (!visible) requestAnimationFrame(() => aPoser.shift()?.());      // pas encore à l'écran : la boucle ne tourne pas
    }).catch(erreur => console.warn('Image absente :', adresse, erreur));
  }
  function rendre(c, sorte) { if (c[sorte]) { gl.deleteTexture(c[sorte].texture); c[sorte] = null; } }

  // ----- Les places : chaque affiche a son centre sur une bande qui se referme sur elle-même -----
  let W = 0, H = 0, tour = 1, choisie = 0, neuve = true, aLaMain = false;
  const x = ressort(0, POIDS.libre, 1, 0.05);
  const autour = d => d - Math.round(d / tour) * tour;                     // l'écart le plus court sur la boucle
  const proche = v => cartes.reduce((m, c, i) => (Math.abs(autour(c.x - v)) < Math.abs(autour(cartes[m].x - v)) ? i : m), 0);
  const viser = i => { x.but += autour(cartes[i].x - x.but); };
  const suivante = (i, sens) => (i + sens + cartes.length) % cartes.length;
  function mesurer() {
    const l = bande.clientWidth, h = bande.clientHeight, f = Math.min(devicePixelRatio || 1, 2);
    if (!l || !h) return;
    W = l; H = h; canvas.width = Math.round(l * f); canvas.height = Math.round(h * f);
    let fin = 0;
    for (const c of cartes) {
      c.h = c.large ? Math.min(H * CARTE, W * 0.86 / 1.5) : H * CARTE; c.l = c.h * (c.large ? 1.5 : 0.75);
      c.x = fin + c.l / 2; fin += c.l + H * ECART;
    }
    tour = fin;
    x.but = cartes[choisie].x; x.v = x.but - (neuve ? W * 0.9 : 0); x.vitesse = 0;      // la première fois, la bande arrive en tournant
    vieux = '';
  }

  // ----- La légende : deux noms qui glissent avec la bande, jamais plus d'un en place -----
  const noms = [0, 1].map(() => { const e = document.createElement('div'); e.append(document.createElement('b'), document.createElement('span'), document.createElement('i')); e.children[1].after(' '); legende.append(e); return Object.assign(e, { rang: -1 }); });
  const credit = c => `${c.lieu}\nPhoto : ${c.auteur},`;
  function ecrire(e, i) { if (e.rang !== i) { e.rang = i; e.firstChild.textContent = cartes[i].nom; e.children[1].textContent = credit(cartes[i]); e.lastChild.textContent = cartes[i].licence; } }
  function legender() {
    const i = proche(x.v), d = autour(x.v - cartes[i].x), j = suivante(i, d < 0 ? -1 : 1), part = borner(-0.5, 0.5, d / Math.abs(autour(cartes[j].x - cartes[i].x)));
    const e = noms.find(n => n.rang === i) ?? noms.find(n => n.rang !== j) ?? noms[0], autre = noms.find(n => n !== e);
    ecrire(e, i); ecrire(autre, j);
    const u = Math.abs(part) * 2, decale = Math.sign(part) * u * u * (3 - 2 * u) / 2;      // le nom attend un peu au centre, pour qu'on ait le temps de le lire
    e.style.transform = `translateX(${(-decale * 104).toFixed(2)}%)`;
    autre.style.transform = `translateX(${((part < 0 ? -1 : 1) * 104 - decale * 104).toFixed(2)}%)`;
    if (i !== choisie && aLaMain) window.Sound?.cran?.(0.5, 0.8);      // une affiche passe au centre. Rien quand c'est la page qui défile
    choisie = i;
  }
  // Presque arrêtée : le lien change, et le lecteur d'écran lit le nom
  let annonce = -1;
  function annoncer(parler) {
    if (annonce === choisie) return;
    annonce = choisie;
    lien.href = cartes[choisie].page;
    if (parler) dit.textContent = `${cartes[choisie].nom}. ${credit(cartes[choisie]).replace('\n', '. ')} ${cartes[choisie].licence}`;
  }

  // ----- Le dessin -----
  let avant = 0, tourne = false, coupe = false, vieux = '', demande = false;
  function dessiner(ms, vif) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const rayonRoue = Math.max(W * W / (8 * FLECHE * H), W * 2.6), penche = borner(-PENCHE_MAX, PENCHE_MAX, x.vitesse * PENCHE * (681 / Math.max(H, 1)) ** 0.5);
    for (const c of cartes) {
      const d = autour(c.x - x.v);
      if (Math.abs(d) > W / 2 + c.l * 0.6 + H * 0.12) continue;
      const pret = i => (i?.texture ? borner(0, 1, (ms - i.pose) / 300) : 0), a = pret(c.affiche);
      if (a < 1) vieux = '';
      regler(carte, { eauVitesse: eau.vitesse, eauTrace: eau.trace, affiche: c.affiche?.texture ?? vide, photo: c.vraie?.texture ?? vide,
        ecran: [W, H], centre: [W / 2 + d, H * 0.45], demi: [c.l / 2, c.h / 2], marge: H * 0.05, rayonRoue, penche, ombre: [-5, 7],
        rayon: c.h * 0.05, cadre: c.h * 0.032, trait: 2, glisse: borner(-1, 1, d / W * 1.6) * 0.5 * (1 - 1 / ZOOM), prete: a, vraie: vif && c.vraie?.texture ? 1 : 0, ...T });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (PAS + 1) * 2);
    }
  }
  function image(ms) {
    if (!visible || coupe) { tourne = false; return; }
    requestAnimationFrame(image);
    const dt = borner(1 / 240, 1 / 30, (ms - avant) / 1000); avant = ms;
    if (!W || !canvas.clientWidth) return;
    if (tenue && performance.now() > tenue && !main) { tenue = 0; viser(proche(x.but)); }      // plus rien ne la pousse : elle se cale sur une image
    x.raideur = main ? POIDS.main : POIDS.libre;
    const bouge = avancer(x, dt), vif = eau.avancer(dt, () => canvas.getBoundingClientRect());
    if (aPoser.length) { aPoser.shift()(); vieux = ''; }
    for (const c of cartes) {
      const loin = Math.abs(autour(c.x - x.v)) - W / 2 - c.l / 2;
      if (loin < W * 0.6) charger(c, 'affiche'); else if (loin > W * 2 + H * 2) rendre(c, 'affiche');
      if (loin < H * 0.3 && Math.abs(x.vitesse) < 1500) charger(c, 'vraie'); else if (loin > H * 2) rendre(c, 'vraie');
    }
    if (bouge) legender();
    if (!main && !tenue && Math.abs(x.but - x.v) < 30) annoncer(demande);
    const etat = `${bouge}${vif}`;
    if (!bouge && !vif && etat === vieux) return;                          // rien n'a changé : le dessin reste tel quel
    vieux = etat;
    dessiner(ms, vif);
  }

  // ----- Les gestes -----
  let main = null, tenue = 0;                                              // main : le doigt ou la souris qui tient la bande. tenue : quand la caler
  const pousser = d => { x.but += d; tenue = performance.now() + 140; };
  const aller = sens => { aLaMain = true; tenue = 0; demande = true; viser(suivante(proche(x.but), sens)); };
  bande.addEventListener('pointerdown', ev => {
    if (ev.button || main) return;
    aLaMain = true;
    main = { id: ev.pointerId, x: ev.clientX, depart: ev.clientX, quand: ev.timeStamp, vitesse: 0 };
    x.but = x.v;                                                           // on la rattrape là où elle est
    bande.setPointerCapture(ev.pointerId); bande.classList.add('est-tenue');
  });
  bande.addEventListener('pointermove', ev => {
    if (main?.id !== ev.pointerId) return;
    const d = main.x - ev.clientX, t = Math.max(1, ev.timeStamp - main.quand) / 1000;
    main.vitesse += (d / t - main.vitesse) * 0.4; main.x = ev.clientX; main.quand = ev.timeStamp;
    x.but += d;
  });
  const lacher = ev => {
    if (main?.id !== ev.pointerId) return;
    const { depart, vitesse, quand } = main; main = null; bande.classList.remove('est-tenue'); tenue = 0;
    if (ev.type === 'pointerup' && Math.abs(ev.clientX - depart) < 6) {      // un clic : l'affiche touchée vient au centre
      const but = x.v + ev.clientX - bande.getBoundingClientRect().left - W / 2; viser(proche(but)); return;
    }
    if (ev.timeStamp - quand < 80) x.but += borner(-W * 1.6, W * 1.6, vitesse * ELAN);
    viser(proche(x.but));
  };
  bande.addEventListener('pointerup', lacher); bande.addEventListener('pointercancel', lacher);
  bande.addEventListener('wheel', ev => {                                  // de côté seulement : vers le bas, c'est la page qui défile
    if (ev.ctrlKey || Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return;
    ev.preventDefault(); aLaMain = true; pousser(ev.deltaX * (ev.deltaMode ? 30 : 1));
  }, { passive: false });
  zone.querySelectorAll('[data-sens]').forEach(b => b.addEventListener('click', () => aller(+b.dataset.sens)));
  addEventListener('keydown', ev => {
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key], ici = document.activeElement;
    if (!sens || !visible || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ici?.closest?.('input, select, textarea') || (ici !== document.body && !zone.contains(ici) && !zone.closest('section').contains(ici))) return;
    const r = bande.getBoundingClientRect(); if (r.top > innerHeight * 0.75 || r.bottom < innerHeight * 0.2) return;
    ev.preventDefault(); aller(sens);
  });
  let y = scrollY;
  addEventListener('scroll', () => { const d = scrollY - y; y = scrollY; if (visible && !main && Math.abs(d) < innerHeight) { aLaMain = false; pousser(d * PAGE); } }, { passive: true });

  canvas.addEventListener('webglcontextlost', () => { coupe = true; zone.dispatchEvent(new Event('galerie:coupee')); });
  mesurer();
  new ResizeObserver(() => { if (bande.clientWidth !== W || bande.clientHeight !== H) { mesurer(); legender(); if (visible) dessiner(performance.now(), false); } }).observe(bande);
  legender(); annoncer(false);
  for (const c of cartes) if (Math.min(Math.abs(autour(c.x - x.v)), Math.abs(autour(c.x - x.but))) < W / 2 + c.l) charger(c, 'affiche');      // prêtes avant que la bande entre à l'écran
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting; y = scrollY;
    if (!visible) return;
    neuve = false;
    if (!tourne) { tourne = true; avant = performance.now(); vieux = ''; requestAnimationFrame(image); }
  }, { threshold: 0.12 }).observe(bande);
  return { canvas };
}
