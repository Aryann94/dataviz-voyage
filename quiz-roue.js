// ===== La roue du départ : une carte par pays, 41 sur le tour complet. On la fait tourner à la souris ou au doigt =====
// Elle est bien plus grande que l'écran : on n'en voit que le haut. Seules les cartes visibles sont affichées.
import { ressort, avancer, poser, borner, calme } from './ressort.js';

// ----- Réglages -----
const ALLURE  = 1.6;                   // degrés par seconde, quand on n'y touche pas
const ECART   = 1.14;                  // d'une carte à la suivante, en largeurs de carte
const LEVEE   = 0.13;                  // la carte survolée sort de la roue, en hauteurs de carte
const ELAN    = 34;                    // degrés par seconde à l'arrivée : la roue est lancée, puis se calme
const FREIN   = 1.5;                   // plus c'est grand, plus la roue s'arrête vite
const COUCHER = 0.75;                  // secondes : la roue passe sous l'horizon

// pays : [{ iso3, nom }]. preparer : charge une affiche pour le courant, quand c'est lui qui dessine les cartes
export function creerRoue(pays, preparer) {
  const element = document.createElement('div');
  element.className = 'roue';
  element.setAttribute('aria-hidden', 'true');                         // un décor : la phrase du départ dit déjà qu'il y a 41 pays
  const pas = 360 / pays.length;
  const cartes = pays.map(({ iso3, nom }, i) => {
    const e = document.createElement('div'), image = Object.assign(new Image(480, 640), { alt: '', draggable: false, decoding: 'async' }), mot = document.createElement('span');
    e.className = 'carte'; e.style.visibility = 'hidden'; mot.textContent = nom;
    e.append(image, mot);
    element.append(e);
    return { e, i, image, mot, source: `img/photos/${iso3}-affiche.avif`, nom, levee: ressort(0, 14, 0.55), monte: ressort(calme ? 0 : 1, 6.5, 0.72), vue: false };
  });

  let L = 0, H = 0, large = 0, R = 0, portee = 0, dedans = null;        // largeur de la zone, carte, rayon de la roue, moitié de l'angle visible, et ce qu'il y a dans une carte
  let chute = 0, angle = -pas / 2, vitesse = calme ? 0 : ELAN, prise = null, survolee = null, parti = calme ? 9 : -1, coucher = null, avant = 0, boucle = 0, commence = false;

  function mesurer() {
    const l = element.clientWidth, h = cartes[0].e.offsetHeight, w = cartes[0].e.offsetWidth;
    if (!l || !h || (l === L && h === H)) return;
    L = l; H = h; large = w;
    R = pays.length * large * ECART / (2 * Math.PI);
    portee = Math.asin(Math.min(1, (L / 2 + large) / R)) * 180 / Math.PI + pas;
    element.style.setProperty('--rayon-roue', `${R.toFixed(1)}px`);
    const { e, image, mot } = cartes[0], coin = x => parseFloat(getComputedStyle(x).borderTopLeftRadius);
    dedans = { haut: e.offsetTop, trait: e.clientLeft, rayon: coin(e), fenetre: [e.clientLeft + image.offsetLeft, e.clientTop + image.offsetTop, image.offsetWidth, image.offsetHeight, coin(image)],
      nom: { x: e.clientLeft + mot.offsetLeft, y: e.clientTop + mot.offsetTop, l: mot.offsetWidth, h: mot.offsetHeight } };
  }
  const charger = c => { if (preparer && element.closest('.avec-courant')) preparer(c.source, true); else if (!c.image.src) c.image.src = c.source; };
  const ici = c => { const a = ((angle + c.i * pas) % 360 + 540) % 360 - 180; return a; };      // de -180 à 180, 0 en haut
  function image(ms) {
    const dt = borner(0.001, 0.04, (ms - avant) / 1000);
    avant = ms;
    mesurer();
    boucle = requestAnimationFrame(image);
    if (!L) return;
    if (!commence) { commence = true; for (const c of [...cartes].sort((a, b) => Math.abs(ici(a)) - Math.abs(ici(b)))) if (Math.abs(ici(c)) < portee) charger(c); }      // le milieu de la roue d'abord
    if (parti >= 0) parti += dt;
    if (!prise) {
      if (coucher) vitesse += 260 * dt;
      else vitesse += ((calme || survolee ? 0 : ALLURE) - vitesse) * (1 - Math.exp(-FREIN * dt * (survolee ? 3 : 1)));      // sous la souris, elle s'arrête pour qu'on lise
      angle += vitesse * dt;
    }
    if (coucher) { coucher.t = Math.min(1, coucher.t + dt / COUCHER); chute = coucher.t ** 2 * (H * 1.6 + 40); }
    for (const c of cartes) {
      const a = ici(c), vue = Math.abs(a) < portee;
      if (vue !== c.vue) { c.vue = vue; c.e.style.visibility = vue ? '' : 'hidden'; }
      if (Math.abs(a) < portee + 2 * pas) charger(c);                                             // les affiches arrivent un peu avant leur carte
      if (parti > Math.abs(a) * 0.012) c.monte.but = 0;                                          // à l'arrivée, les cartes sortent du milieu vers les bords
      avancer(c.monte, dt);
      c.levee.but = c === survolee && !prise ? 1 : 0;
      avancer(c.levee, dt);
      if (!vue) continue;
      c.a = a; c.dy = c.monte.v * H * 1.5 - c.levee.v * H * LEVEE;
      c.e.style.transform = `translateX(-50%) translateY(${chute.toFixed(1)}px) rotate(${a.toFixed(3)}deg) translateY(${c.dy.toFixed(1)}px)`;
    }
    if (coucher?.t === 1) { arreter(); coucher.fini(); }
  }
  const arreter = () => { cancelAnimationFrame(boucle); boucle = 0; };
  const lancer = () => { if (!boucle) { avant = performance.now(); boucle = requestAnimationFrame(image); } };

  // ----- La souris et le doigt -----
  const viser = e => {
    const c = cartes.find(x => x.e === e) ?? null;
    if (c === survolee) return;
    survolee = c;
    if (c) window.Sound?.tic?.(0.5 + 0.5 * Math.cos(ici(c) * Math.PI / 60), 0.5);
  };
  element.addEventListener('pointermove', ev => {
    if (!prise) { if (ev.pointerType === 'mouse') viser(ev.target.closest('.carte')); return; }
    const d = (ev.clientX - prise.x) / R * 180 / Math.PI, t = performance.now();
    angle += d;
    vitesse = 0.6 * vitesse + 0.4 * d / Math.max(0.004, (t - prise.t) / 1000);
    prise = { x: ev.clientX, t };
  });
  element.addEventListener('pointerleave', () => viser(null));
  element.addEventListener('pointerdown', ev => { if (ev.button || coucher || !ev.target.closest('.carte')) return; prise = { x: ev.clientX, t: performance.now() }; vitesse = 0; element.setPointerCapture(ev.pointerId); element.classList.add('tenue'); });
  const lacher = () => { if (!prise) return; if (performance.now() - prise.t > 90) vitesse = 0; vitesse = borner(-160, 160, vitesse); prise = null; element.classList.remove('tenue'); };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, lacher);

  lancer();
  return {
    element, lancer, arreter,
    // Où sont les cartes visibles, pour le courant qui les dessine (quiz-courant.js)
    vues() {
      if (!dedans || !element.isConnected) return [];
      const r = element.getBoundingClientRect(), pied = r.top + dedans.haut + R + chute;
      return cartes.filter(c => c.vue && c.dy < H * 1.4).map(c => {
        const a = c.a * Math.PI / 180, bras = R - H / 2 - c.dy;
        return { x: r.left + L / 2 + Math.sin(a) * bras, y: pied - Math.cos(a) * bras, l: large, h: H, angle: a, trait: dedans.trait, rayon: dedans.rayon, fenetre: dedans.fenetre, image: c.source, zoom: 1, couleur: 1, relief: 4,
          nom: { ...dedans.nom, texte: c.nom.toLocaleUpperCase('fr') } };
      });
    },
    sortir() { parti = Math.max(parti, 0); },                             // les cartes montent
    coucher() { if (calme) return Promise.resolve(); survolee = null; return new Promise(fini => { coucher = { t: 0, fini }; lancer(); }); },
  };
}
