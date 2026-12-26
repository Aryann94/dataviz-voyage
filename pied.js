// ===== Le pied de page : ce qui bouge pendant que la page se soulève et le découvre =====
// L'accueil l'appelle dans pied-accueil.js, la page Projet dans projet.js, le résultat du quiz dans quiz.js. Son texte est ici, pour les trois.
// Tout suit le défilement, dans les deux sens : rien ne se joue tout seul. En mouvement réduit, tout est déjà en place.
import { creerRelief } from './relief.js';
import { creerTrace, couleur } from './courant.js';

// ----- Réglages -----
const RETARD  = 0.3;                   // les textes partent 30 % d'écran plus bas, et rattrapent leur place
const LETTRES = { debut: 0, ecart: 0.055, duree: 0.5, bas: 1.35, penche: 9 };      // en parts du trajet, puis en hauteurs de lettre et en degrés
const VOL     = { debut: 0.3, fin: 1 };
const VAGUE   = 0.3;                   // hauteur de la route, de part et d'autre du milieu des lettres
const TIRET   = [11, 12];              // px : un trait, un vide
const BOUCLE  = 180;                   // px : place à droite du mot à partir de laquelle la route fait une boucle
const AVION   = [44, 84];              // px : longueur, sur téléphone et sur grand écran
// Continuer de défiler : la touche commence à se remplir pendant que le pied finit de se découvrir, continue une fois en bas, puis la page suivante s'ouvre.
// L'élan du geste qui a mené en bas la remplit aussi, mais jamais jusqu'au bout : il faut s'arrêter puis repartir, ou tenir la molette
const SUITE   = { debut: 0.2, des: 0.6, plafond: 0.45, cran: 60, course: 480, doigt: 0.42, silence: 260, pose: 450, reprise: 700, elan: 1.8, tient: 600, retour: 1.2 };      // part de la touche remplie en arrivant en bas, à partir de quelle part du trajet, part du reste que l'élan peut remplir, px d'un vrai cran de molette, px de molette, part de l'écran au doigt, ms sans molette pour repartir, ms à rester en bas avant, ms puis force d'une nouvelle poussée au pavé tactile, ms avant que la touche se vide, et à quelle vitesse
const calme   = !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches;

const borner = v => Math.min(1, Math.max(0, v)), poser = t => 1 - (1 - t) ** 3;
const NS = 'http://www.w3.org/2000/svg';
const svg = (balise, attributs, parent) => { const e = document.createElementNS(NS, balise); for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v); parent?.append(e); return e; };

// n : plusieurs pieds de page peuvent être chargés ensemble, et leurs id doivent rester différents
let n = 0;
const texte = n => `
  <div class="pied-corps">
    <div class="pied-haut">
      <p class="pied-phrase">Periple est un projet de dataviz sur le voyage, fait par Aryan Inc pour le cours Web Graphique.</p>
      <nav aria-labelledby="pied-site-${n}">
        <h2 id="pied-site-${n}">Le site</h2>
        <ul>
          <li><a class="pied-lien" href="destinations.html">Trouver mon pays</a></li>
          <li><a class="pied-lien" href="passeports.html">Voir mon passeport</a></li>
          <li><a class="pied-lien" href="budget.html">Calculer mon budget</a></li>
        </ul>
      </nav>
      <nav aria-labelledby="pied-projet-${n}">
        <h2 id="pied-projet-${n}">Le projet</h2>
        <ul>
          <li><a class="pied-lien" href="projet.html#presentation">Présentation</a></li>
          <li><a class="pied-lien" href="projet.html#technique">Explication technique</a></li>
          <li><a class="pied-lien" href="projet.html#credits">Sources et crédits</a></li>
        </ul>
      </nav>
      <section class="pied-donnees" aria-labelledby="pied-donnees-${n}">
        <h2 id="pied-donnees-${n}">Les données</h2>
        <p>12 CSV et un Excel. <a class="pied-lien" href="projet.html#donnees">Voir le détail</a></p>
        <a class="btn btn--primary" href="data/telechargement/periple_donnees.zip" download>Tout télécharger</a>
      </section>
    </div>
    <div class="pied-mot"></div>
    <div class="pied-bas">
      <span>Aryan Inc, 2026-2027</span>
      <a class="pied-lien" href="https://github.com/Aryann94/Periple" target="_blank" rel="noopener">Code sur GitHub</a>
      <a class="btn pied-suite"><i></i><span>${calme ? 'Page suivante' : 'Continue de défiler'}\u00A0: <b></b></span><span class="fleche fleche--bas" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M2 8h11M8.5 3.5 13 8l-4.5 4.5"/></svg></span></a>
      <button class="pied-lien pied-remonter" type="button">Remonter <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 14V3M3.500 7.500 8 3l4.500 4.500"/></svg></button>
    </div>
  </div>
`;

// piste : ce qu'on fait défiler avant le pied. leve : ce qui se soulève (reçoit --leve). hauteur() : celle de l'écran.
// suivante : [adresse, nom] de la page qui vient après. remonter, bas : les trajets de la page, vers le haut et jusqu'au pied. auTrajet(p) : appelé pendant qu'il se découvre, de 0 à 1
export function creerPied({ page, piste, leve, hauteur, suivante, remonter, bas, auTrajet = () => {} }) {
  const pied = Object.assign(document.createElement('footer'), { className: 'pied', innerHTML: texte(++n) });
  page.append(pied);
  const corps = pied.querySelector('.pied-corps'), mot = pied.querySelector('.pied-mot'), lien = pied.querySelector('.pied-suite');
  const mener = (href, nom) => { lien.href = href; lien.querySelector('b').textContent = nom; lien.setAttribute('aria-label', `Page suivante : ${nom}`); };
  mener(...suivante);

  // ----- Le mot, et la route -----
  const masque = `pied-devant-${n}`;
  const titre = creerRelief('p', 'Periple', { vivant: !calme, logo: [0] }), lettres = [...titre.querySelectorAll('.lettre')];
  const dessous = svg('svg', { class: 'pied-route', 'aria-hidden': 'true' }), dessus = svg('svg', { class: 'pied-route', 'aria-hidden': 'true' });
  mot.replaceChildren(dessous, titre, dessus);
  const coupe = svg('clipPath', { id: masque }, svg('defs', {}, dessus));
  const derriere = svg('path', {}, dessous), devant = svg('path', { 'clip-path': `url(#${masque})` }, dessus);
  // L'avion du globe (vol.js), vu de dessus, le nez vers la droite. Une unité = sa longueur
  const avion = svg('g', { class: 'pied-avion' }, dessus);
  svg('path', { d: 'M.5 0C.5.05.4.1.3.11L.17.115-.1.52H-.21L-.1.115-.3.09-.41.21H-.5L-.46 0-.5-.21H-.41L-.3-.09-.1-.115-.21-.52H-.1L.17-.115.3-.11C.4-.1.5-.05.5 0Z' }, avion);

  let vu = false;                        // le pied a une place dans la page. Dans le quiz, seul le résultat en a un
  const suite = { amorce: 0, v: 0, but: 0, pret: false, quand: 0, force: 0, arrivee: 0, doigt: null, parti: false };      // v : ce qu'on voit, de 0 à 1. but : ce que le geste demande
  let M = { course: 0, ecran: 1, corps: 1, mot: 1, long: 0, route: [[0, 0, 0], [0, 0, 0]], avion: 60 }, dernier = -1;

  // Les points de la route, calculés une fois : [x, y, distance depuis le départ]. Les demander au SVG à chaque image coûtait plusieurs millisecondes
  function semer(d) {
    const n = d.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), route = [[n[0], n[1], 0]];
    for (let i = 2, [x, y] = n; i < n.length; i += 6) {
      const [a, b, e, f, g, h] = n.slice(i, i + 6);
      for (let j = 1; j <= 60; j++) {
        const t = j / 60, u = 1 - t, px = u ** 3 * x + 3 * u * u * t * a + 3 * u * t * t * e + t ** 3 * g, py = u ** 3 * y + 3 * u * u * t * b + 3 * u * t * t * f + t ** 3 * h, q = route.at(-1);
        route.push([px, py, q[2] + Math.hypot(px - q[0], py - q[1])]);
      }
      x = g; y = h;
    }
    return route;
  }
  function point(distance) {
    let a = 0, b = M.route.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (M.route[m][2] <= distance) a = m; else b = m; }
    const [p, q] = [M.route[a], M.route[b]], t = borner((distance - p[2]) / (q[2] - p[2] || 1));
    return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t };
  }

  function mesurer() {
    if (page.hidden) return;
    vu = !!mot.clientWidth;
    if (!vu) return;
    const l = mot.clientWidth, H = hauteur();
    M.course = piste.offsetHeight - H; M.ecran = Math.min(H, pied.offsetHeight);      // un pied plus bas que l'écran se découvre en moins de chemin
    // Le mot prend toute la largeur, sauf sur un écran large et bas, où les textes gardent leur place
    const px = parseFloat(getComputedStyle(titre).fontSize) || 100, mots = titre.querySelector('.mot'), rapport = mots.offsetWidth / px;
    const libre = H - corps.querySelector('.pied-haut').offsetHeight - corps.querySelector('.pied-bas').offsetHeight - parseFloat(getComputedStyle(corps).paddingTop) - parseFloat(getComputedStyle(corps).paddingBottom) - 40;
    const taille = l < 700 ? l / rapport : Math.min(l / rapport, Math.max(80, libre / 0.92));
    if (Math.abs(taille - px) > 0.5) mot.style.setProperty('--mot', `${taille.toFixed(1)}px`);
    // Plus haut que la fenêtre (petit téléphone) : on le découvre par le haut, puis il défile
    pied.style.setProperty('--pied-cale', `${Math.min(0, innerHeight - pied.offsetHeight)}px`);

    const cases = lettres.map(e => [e.offsetLeft + (e.offsetParent === mot ? 0 : e.offsetParent.offsetLeft), e.offsetWidth]);
    const h = M.mot = titre.offsetHeight, milieu = h * 0.5, bords = [cases[0][0], ...cases.map(([x, w]) => x + w)];
    // La route : elle arrive de gauche, monte et descend d'une lettre à l'autre. S'il reste de la place à droite du mot, elle y fait une boucle
    const points = [[-l * 0.12, milieu + h * VAGUE * 0.4], ...bords.map((x, i) => [x, milieu + (i % 2 ? -1 : 1) * h * VAGUE])];
    let d = `M${points[0].join(' ')}`;
    for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], t = (b[0] - a[0]) * 0.5; d += `C${a[0] + t} ${a[1]} ${b[0] - t} ${b[1]} ${b.join(' ')}`; }
    const [x0, y0] = points.at(-1), place = l - x0;
    if (place > BOUCLE) {
      const r = Math.min(place * 0.2, h * 0.24), x = x0 + place * 0.46, y = milieu + r * 1.15, c = r * 0.5523, xf = l - place * 0.06, yf = milieu - h * 0.34;
      d += `C${x0 + place * 0.2} ${y0} ${x - place * 0.24} ${y} ${x} ${y}C${x + c} ${y} ${x + r} ${y - r + c} ${x + r} ${y - r}C${x + r} ${y - r - c} ${x + c} ${y - 2 * r} ${x} ${y - 2 * r}`
        + `C${x - c} ${y - 2 * r} ${x - r} ${y - r - c} ${x - r} ${y - r}C${x - r} ${y - r + c} ${x - c} ${y} ${x} ${y}C${x + place * 0.24} ${y} ${xf - place * 0.08} ${yf + h * 0.3} ${xf} ${yf}`;
    }
    M.avion = AVION[0] + (AVION[1] - AVION[0]) * borner((l - 360) / 1000);
    derriere.setAttribute('d', d); devant.setAttribute('d', d);
    M.route = semer(d); M.long = M.route.at(-1)[2];
    coupe.replaceChildren(...cases.flatMap(([x, w], i) => (i % 2 ? [] : [svg('rect', { x, y: -h, width: w, height: h * 3 })])));
    dernier = -1;
  }

  function dessiner(p) {
    leve.style.setProperty('--leve', borner(p * 12).toFixed(3));
    auTrajet(p);
    const k = calme ? 1 : p;
    corps.style.transform = k < 1 ? `translateY(${(M.ecran * RETARD * (1 - k)).toFixed(1)}px)` : '';
    lettres.forEach((e, i) => {
      const r = 1 - poser(borner((k - LETTRES.debut - i * LETTRES.ecart) / LETTRES.duree));
      e.style.transform = r ? `translateY(${(M.mot * LETTRES.bas * r).toFixed(1)}px) rotate(${(LETTRES.penche * r * (i % 2 ? -1 : 1)).toFixed(2)}deg)` : '';
    });
    const fait = M.long * borner((k - VOL.debut) / (VOL.fin - VOL.debut)), [plein, vide] = TIRET;
    let tirets = '';
    for (let x = 0; x < fait; x += plein + vide) tirets += `${Math.min(plein, fait - x).toFixed(1)} ${x + plein + vide < fait ? vide : 1e5} `;
    for (const e of [derriere, devant]) { e.style.display = fait > 1 ? '' : 'none'; e.setAttribute('stroke-dasharray', tirets.trim() || '0 1'); }
    const a = point(fait), b = point(Math.max(0, fait - 6)), c = point(Math.min(M.long, fait + 6));
    avion.style.display = fait > 1 ? '' : 'none';
    avion.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${(Math.atan2(c.y - b.y, c.x - b.x) * 180 / Math.PI).toFixed(1)}) scale(${M.avion.toFixed(1)})`);
  }

  // ----- La page suivante -----
  const enBas = () => !page.hidden && !page.inert && vu && !window.Pages?.occupe && scrollY >= document.documentElement.scrollHeight - innerHeight - 2;
  function remplir(dt) {
    const e = suite, t = performance.now();
    if (!enBas()) { if (!e.parti) { e.arrivee = 0; e.pret = false; e.doigt = null; e.but = 0; } } else e.arrivee ||= t;
    if (!e.parti && e.but < 1 && e.doigt === null && t - e.quand > SUITE.tient) e.but = Math.max(0, e.but - SUITE.retour * dt);
    const amorce = calme ? 0 : SUITE.debut * borner((dernier - SUITE.des) / (1 - SUITE.des));
    if (e.v === e.but && amorce === e.amorce) return;
    e.amorce = amorce;
    e.v += (e.but - e.v) * (1 - Math.exp(-9 * Math.min(dt, 0.05)));
    if (Math.abs(e.but - e.v) < 0.002) e.v = e.but;
    lien.style.setProperty('--plein', (amorce + (1 - amorce) * e.v).toFixed(3));
    if (e.but === 1 && e.v > 0.97 && !e.parti) partir();
  }
  async function partir() {
    suite.parti = true;
    const r = lien.getBoundingClientRect();
    if (window.Pages) await Pages.aller(lien.href, { origine: [r.left + r.width / 2, r.top + r.height / 2] }); else location.href = lien.href;
    Object.assign(suite, { v: 0, but: 0, pret: false, arrivee: 0, doigt: null, parti: false });
    dernier = -1; suite.amorce = -1;
  }
  const pousser = (part, max = 1) => { const e = suite; if (!e.parti) { e.but = Math.max(Math.min(e.but, max), Math.min(max, borner(e.but + part))); if (e.but > 0.1) lien.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); } };      // comme un survol du lien : la page suivante se prépare
  if (!calme) {
    addEventListener('wheel', ev => {
      const e = suite, t = ev.timeStamp, dy = ev.deltaY * (ev.deltaMode ? 30 : 1), pause = t - e.quand > SUITE.silence && t - e.arrivee > SUITE.pose, tenue = dy >= SUITE.cran && dy >= e.force, poussee = (tenue || dy > e.force * SUITE.elan + 3) && t - e.arrivee > SUITE.reprise;      // tenue : des crans qui ne faiblissent pas. L'élan d'un pavé tactile, lui, baisse
      e.quand = t; e.force = Math.abs(dy);
      if (ev.ctrlKey || !enBas() || !e.arrivee) return;      // timeStamp : l'heure du geste, pas celle du calcul. Une image en retard ne passe pas pour une pause
      if (pause || poussee) e.pret = true;
      pousser(Math.max(-120, Math.min(120, dy)) / SUITE.course, e.pret ? 1 : SUITE.plafond);
    }, { passive: true });
    addEventListener('touchstart', ev => { suite.doigt = enBas() && suite.arrivee && ev.touches.length === 1 ? ev.touches[0].clientY : null; }, { passive: true });
    addEventListener('touchmove', ev => {
      const e = suite; if (e.doigt === null) return;
      const y = ev.touches[0].clientY; pousser((e.doigt - y) / (innerHeight * SUITE.doigt)); e.doigt = y; e.quand = performance.now();
    }, { passive: true });
    for (const fin of ['touchend', 'touchcancel']) addEventListener(fin, () => { suite.doigt = null; }, { passive: true });
  }

  // ----- À chaque image, seulement quand la hauteur a changé. Pendant une transition, la page défile dans son propre cadre -----
  let eau = null;
  function image(_, ms = 16) {
    if (page.hidden) return;
    if (!vu) { if (!page.inert) document.documentElement.classList.remove('au-pied'); return; }
    const y = page.classList.contains('page--entre') ? page.scrollTop : page.inert ? null : scrollY;
    if (y === null) return;
    const p = borner((y - M.course) / M.ecran);
    document.documentElement.classList.toggle('au-pied', p > 0.35 && !page.inert);      // au téléphone, le menu du bas se range (style.css)
    const bouge = Math.abs(p - dernier) > 1e-4;
    if (bouge) dessiner(dernier = p);
    if (p > 0 || bouge || suite.v || suite.but) remplir(ms / 1000);      // loin du pied, rien à mesurer
    if (p > 0) eau?.avancer(ms / 1000);
  }
  const taille = new ResizeObserver(() => { mesurer(); image(); });
  for (const e of [pied, titre, piste]) taille.observe(e);      // la page Projet grandit quand ses photos arrivent
  addEventListener('resize', () => { mesurer(); image(); });
  page.addEventListener('page:entree', () => { mesurer(); image(); });
  page.addEventListener('page:sortie', () => document.documentElement.classList.remove('au-pied'));
  mesurer(); image();
  if (window.gsap) gsap.ticker.add(image); else addEventListener('scroll', () => image(), { passive: true });

  // L'eau que la souris remue, comme partout sur le site. La préparer bloque l'écran 0,1 s : on attend que l'astronaute soit posé et que rien ne bouge depuis une seconde
  (async () => {
    let geste = performance.now();
    for (const t of ['scroll', 'wheel', 'pointermove', 'touchmove']) addEventListener(t, () => { geste = performance.now(); }, { passive: true });
    while (document.documentElement.classList.contains('is-arriving') || page.hidden || !vu || window.Pages?.occupe || performance.now() - geste < 1000) await new Promise(r => setTimeout(r, 200));
    eau = creerTrace({ classe: 'pied-eau', teinte: couleur('--ink') });
    if (eau) pied.prepend(eau.canvas);
  })();

  // ----- Boutons et clavier : le pied de page est sous l'écran, donc une touche Tab doit aussi le découvrir -----
  pied.querySelector('.pied-remonter').addEventListener('click', remonter);
  pied.addEventListener('focusin', e => { if (dernier < 0.98 && e.target.matches(':focus-visible')) bas(); });
  return { mener, get decouvert() { return dernier; } };
}
