// ===== Décor du quiz : l'espace, et la Terre qui se rapproche à chaque réponse =====
// Un seul dessin (canvas) : étoiles, traits de chute et globe, avec les 41 pays du quiz allumés.
import * as d3 from 'd3';
import { creerTerre, tourner as rotation } from './quiz-terre.js';

// ----- Réglages -----
const CIELS   = 13;                    // --alt-0 à --alt-12 dans variables.css : un ciel par question, plus le départ
const JOUR    = 8;                     // à partir de ce ciel, le texte passe de crème à encre
const ETOILES = 170;
const BRILLANTES = 9;                  // grandes étoiles à quatre branches
const TOUR    = 3.2;                   // la Terre tourne de 3,2 degrés par seconde
const PENCHE  = -8;
const TOMBEE  = 1.25;                  // secondes : la nuit descend sur le départ, une bande de ciel après l'autre
const BANDES  = [11, 9, 8, 7, 5, 3];   // les ciels qui passent entre le jour du départ et la première nuit
const OMBRES  = [[0.2, -0.16], [0.4, -0.32]];   // deux croissants d'ombre à bord net, comme les deux bandes grises des lettres
const HAUTEUR_PAYS = 48;               // à la fin, le pays gagnant est à 48 degrés au-dessus du centre du globe
// Place du globe (centre et rayon) pour un écran de W par H. n : numéro de la question
const PLACES = {
  depart:   (W, H) => { const r = 0.46 * Math.max(W, 1.1 * H); return { x: W / 2, y: 1.12 * H + r, r }; },      // sous l'écran : elle se lève avec la première question
  question: (W, H, n) => {             // un dôme sous les cartes : plus haut et plus grand à chaque réponse
    const k = (n - 1) / 11, r = entre(0.46, 0.62, k) * Math.max(W, 1.1 * H);
    return { x: W / 2, y: entre(0.6, 0.42, k) * H + r, r };
  },
  arrivee:  (W, H) => (W < 760 ? { x: 0.5 * W, y: 0.8 * H, r: 0.42 * W } : { x: 0.74 * W, y: 0.52 * H, r: Math.min(0.24 * W, 0.4 * H) }),
  fin:      (W, H) => { const r = Math.max(0.36 * W, 0.44 * H); return { x: W / 2, y: 0.56 * H + r, r }; },
};

const borne = v => Math.min(1, Math.max(0, v));
const entre = (a, b, k) => a + (b - a) * k;
const hasard = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };   // toujours le même ciel, sans motif visible

export function creerDecor(page, terre) {
  const calme = !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cree = (balise, classe, parent) => {
    const e = Object.assign(document.createElement(balise), { className: classe });
    parent.append(e);
    return e;
  };
  const racine = document.createElement('div');
  racine.className = 'decor';
  racine.setAttribute('aria-hidden', 'true');
  page.prepend(racine);
  let canvas = cree('canvas', 'decor-ciel', racine), g = null, peintre = null;      // peintre : la carte graphique (quiz-terre.js). g : le dessin au crayon, en secours
  const etiquette = cree('span', 'decor-nom', racine);          // le pays sous la souris
  const epingle = cree('span', 'decor-nom decor-nom--fin', racine);   // le pays gagnant, à la fin

  const style = getComputedStyle(document.documentElement);
  const teinte = nom => style.getPropertyValue(nom).trim();
  const ciels = Array.from({ length: CIELS }, (_, i) => teinte(`--alt-${i}`));
  const T = { mer: teinte('--globe-sea'), terre: teinte('--globe-land'), pays: teinte('--globe-lit'), survol: teinte('--key-white'), choisi: teinte('--data-country'), encre: teinte('--ink'), creme: teinte('--cream') };

  // ----- La Terre -----
  const quiz = terre.features.filter(f => f.properties.iso3);
  const reste = { type: 'FeatureCollection', features: terre.features.filter(f => !f.properties.iso3) };
  const allumes = { type: 'FeatureCollection', features: quiz };
  const projection = d3.geoOrthographic().clipAngle(90).precision(0.6);
  let trace = null;
  function auCrayon() {                  // sans WebGL 2, ou si la carte graphique lâche
    if (peintre) { peintre = null; const neuf = canvas.cloneNode(); canvas.replaceWith(neuf); canvas = neuf; }
    g = canvas.getContext('2d'); trace = d3.geoPath(projection, g); W = H = 0;
  }
  const pays = iso3 => quiz.find(f => f.properties.iso3 === iso3);
  // Centre du plus grand morceau : la France sans la Guyane, les États-Unis sans l'Alaska
  function centre(iso3) {
    const { type, coordinates } = pays(iso3).geometry;
    const morceaux = (type === 'Polygon' ? [coordinates] : coordinates).map(c => ({ type: 'Polygon', coordinates: c }));
    return d3.geoCentroid(morceaux.reduce((a, b) => (d3.geoArea(b) > d3.geoArea(a) ? b : a)));
  }

  // Où est chaque pays, en gros : son centre et sa portée. Le survol ne regarde de près que ceux qui sont sous la souris
  const zones = quiz.map(f => { const c = d3.geoCentroid(f), points = f.geometry.coordinates.flat(f.geometry.type === 'Polygon' ? 1 : 2); return [c, Math.max(...points.map(p => ecart(c, p))) + 0.02]; });
  function ecart([a, b], [c, d]) { const R = Math.PI / 180; return Math.acos(borne(0.5 + 0.5 * (Math.sin(b * R) * Math.sin(d * R) + Math.cos(b * R) * Math.cos(d * R) * Math.cos((a - c) * R))) * 2 - 1); }

  // ----- État -----
  const etat = { x: 0, y: 0, r: 0, trajet: 1, lon: -10, phi: -18, vitesse: 0 };
  let cible = ['depart', 0], origine = { x: 0, y: 0, r: 0 }, W = 0, H = 0, animation = null;
  let derive = 0, elan = 0, trajet = 0, temps = 0, dernier = 0;
  let tombee = null;                     // pendant le passage du jour à la nuit : 0 = plein jour, 1 = nuit partout
  let approche = 1;                      // fin de la page : 0 = la Terre est encore basse et tournée, 1 = le pays est devant nous
  let fixe = false, nuit = true, visible = true, survol = -1, actif = null, lieu = null;
  let mx = 0, my = 0, sx = 0, sy = 0, prise = null;

  const etoiles = Array.from({ length: ETOILES }, (_, i) => ({ x: hasard(i), y: hasard(i + 500), z: 0.25 + 0.75 * hasard(i + 900), phase: i * 2.4 }));
  etoiles.slice(0, BRILLANTES).forEach((e, i) => { e.branche = 7 + (i * 5) % 9; });

  const morceaux = f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
  peintre = creerTerre(canvas, { formes: [...reste.features.map(f => ({ morceaux: morceaux(f), rang: -1 })), ...quiz.map((f, i) => ({ morceaux: morceaux(f), rang: i }))],
    teintes: T, lunes: OMBRES.flat(), etoiles: ETOILES, perdu: auCrayon });
  if (peintre) peintre.chauffer().catch(e => { console.warn('La Terre du quiz est dessinée au crayon :', e.message); auCrayon(); }); else auCrayon();

  const place = () => PLACES[cible[0]](W, H, cible[1]);
  // Le dessin suit toujours la taille de sa boîte. Vérifié à chaque image : un globe étiré est impossible.
  function mesurer() {
    const w = racine.clientWidth, h = racine.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h;
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // La place est recalculée à chaque image : si la fenêtre change pendant un trajet, le globe continue vers le bon endroit
  function placer() {
    const but = place(), k = etat.trajet;
    for (const c of ['x', 'y', 'r']) etat[c] = entre(origine[c], but[c], k);
  }

  // Où est la Terre et comment elle est tournée, pour cette image. null : sous l'écran
  function poserTerre() {
    const { r } = etat, loin = cible[0] === 'fin' ? 1 - approche : 0, x = etat.x + sx * 10, y = etat.y + sy * 10 + loin * H * 0.22;
    if (!r || y - r > H) return null;
    const angles = [etat.lon + derive - 150 * loin + (fixe && !calme ? 4 * Math.sin(temps * 0.4) : 0), etat.phi, PENCHE];
    projection.translate([x, y]).scale(r).rotate(angles);
    return { x, y, r, angles, trait: Math.min(6, Math.max(2.5, r * 0.009)), ombre: Math.min(r * 0.05, 34) };
  }
  function epingler() {                                          // l'étiquette reste posée sur le pays
    const p = projection(lieu);
    epingle.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, calc(-100% - 20px))`;
    return p;
  }
  const rond = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); };
  function dessinerTerre() {
    const pose = poserTerre();
    if (!pose) return;
    const { x, y, r, trait } = pose;
    g.fillStyle = T.encre;                                       // relief : la même extrusion que les lettres
    const { ombre } = pose;
    for (let k = 0; k <= 6; k++) { rond(x - ombre * 0.5 * k / 6, y + ombre * k / 6, r + trait); g.fill(); }
    g.save();
    rond(x, y, r); g.fillStyle = T.mer; g.fill(); g.clip();
    g.beginPath(); trace(reste); g.fillStyle = T.terre; g.fill();
    g.beginPath(); trace(allumes); g.fillStyle = T.pays; g.fill();
    g.strokeStyle = T.encre; g.lineWidth = Math.min(2, Math.max(1, r / 420)); g.lineJoin = 'round'; g.stroke();
    if (survol >= 0) { g.beginPath(); trace(quiz[survol]); g.fillStyle = T.survol; g.fill(); g.stroke(); }
    if (actif) { g.beginPath(); trace(actif); g.fillStyle = T.choisi; g.fill(); g.lineWidth *= 1.6; g.stroke(); }
    g.fillStyle = 'rgba(13, 13, 51, .26)';
    for (const [dx, dy] of OMBRES) {
      g.beginPath(); g.rect(x - r, y - r, 2 * r, 2 * r); g.arc(x + r * dx, y + r * dy, r * 1.12, 0, 2 * Math.PI, true); g.fill('evenodd');
    }
    g.restore();
    if (lieu && cible[0] === 'fin') {
      const p = epingler();
      rond(p[0], p[1], 5); g.fillStyle = T.creme; g.fill(); g.strokeStyle = T.encre; g.lineWidth = 2.5; g.stroke();
    }
  }

  // Une étoile, pour cette image : sa place, sa taille, sa force, sa longueur quand elle file, ses branches
  function briller(e) {
    const long = Math.abs(etat.vitesse) * e.z * H * 0.26, file = long > 2;
    return [e.x * W + sx * 14 * e.z, ((((e.y - trajet * e.z) % 1.3) + 1.3) % 1.3 - 0.15) * H, 0.7 + 1.1 * e.z,
      (nuit ? 1 : 0.4) * (0.35 + 0.65 * e.z) * (file || calme ? 1 : 0.8 + 0.2 * Math.sin(temps * 1.3 + e.phase)),
      file ? long : 0, file || !e.branche ? 0 : e.branche * (calme ? 1 : 0.88 + 0.12 * Math.sin(temps + e.phase))];
  }
  // Étoiles rondes, qui scintillent sur place. Avec la vitesse elles s'étirent et deviennent les traits de la chute.
  function dessinerEtoiles() {
    g.strokeStyle = g.fillStyle = nuit ? T.creme : T.encre;
    g.lineCap = 'round';
    for (const [x, y, taille, force, long, a] of etoiles.map(briller)) {
      g.globalAlpha = force;
      if (long) { g.lineWidth = 2 * taille; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + long); g.stroke(); }
      else if (a) {
        g.beginPath(); g.moveTo(x, y - a);
        for (const [px, py] of [[a, 0], [0, a], [-a, 0], [0, -a]]) g.quadraticCurveTo(x, y, x + px, y + py);
        g.fill();
      } else { rond(x, y, taille); g.fill(); }
    }
    g.globalAlpha = 1;
  }

  // La nuit descend par bandes à bord net, courbées comme la Terre. Les étoiles ne se voient que dans le ciel déjà sombre.
  function dessinerNuit() {
    const n = BANDES.length, courbe = W * 0.12, haut = H + courbe * 2;
    const bord = i => entre(-courbe, haut + 0.5 * H, tombee) - i * 0.5 * H / n;                       // la première bande est la plus basse
    const couvrir = y => { g.beginPath(); g.moveTo(0, -2); g.lineTo(W, -2); g.lineTo(W, y - courbe); g.quadraticCurveTo(W / 2, y + courbe, 0, y - courbe); g.closePath(); };
    BANDES.forEach((c, i) => { couvrir(bord(i)); g.fillStyle = ciels[c]; g.fill(); });
    couvrir(bord(n)); g.fillStyle = ciels[1]; g.fill();
    g.save(); g.clip(); dessinerEtoiles(); g.restore();
  }

  // La même image, par la carte graphique. haut : le dessin est remonté d'autant, pour une copie
  const tour = new Float32Array(9);
  function peindre({ ciel = true, terre = true, haut = 0 } = {}) {
    const pose = terre && poserTerre(), n = BANDES.length, courbe = W * 0.12, pas = 0.5 * H / n;
    return peintre.dessiner({ W, H, haut, dpr: canvas.width / W, lueur: nuit ? T.creme : T.encre,
      nuit: ciel && tombee !== null ? { bandes: [...BANDES.map(c => ciels[c]), ciels[1]], bord: entre(-courbe, H + courbe * 2 + 0.5 * H, tombee), pas, courbe } : null,
      astres: ciel && (tombee !== null || cible[0] !== 'depart') ? etoiles.flatMap(briller) : null,
      terre: pose ? { ...pose, tour: rotation(...pose.angles, tour), survol, actif: actif ? quiz.indexOf(actif) : -2, epais: Math.min(2, Math.max(1, pose.r / 420)), point: lieu && cible[0] === 'fin' ? epingler() : null } : null });
  }

  function image(ms) {
    const dt = Math.min(0.05, (ms - dernier) / 1000 || 0);
    dernier = ms;
    if (page.hidden) return;
    mesurer();
    if (!W) return;
    placer();
    temps += dt;
    sx += (mx - sx) * (1 - Math.exp(-dt * 5)); sy += (my - sy) * (1 - Math.exp(-dt * 5));
    trajet += etat.vitesse * dt * 2.1;
    if (!calme && !prise) { derive += (fixe ? 0 : dt * TOUR) + elan * dt; elan *= Math.exp(-dt * 2.2); }
    if (peintre) { peindre(); return; }
    g.clearRect(0, 0, W, H);
    if (tombee !== null) dessinerNuit(); else if (cible[0] !== 'depart') dessinerEtoiles();      // le départ est en plein jour
    dessinerTerre();
  }
  let boucle = 0;
  const tourner = ms => { image(ms); boucle = requestAnimationFrame(tourner); };
  new IntersectionObserver(liste => {      // hors de l'écran ou page cachée : plus aucun calcul
    visible = liste.at(-1).isIntersecting;
    if (visible && !boucle) boucle = requestAnimationFrame(tourner);
    else if (!visible) { cancelAnimationFrame(boucle); boucle = 0; }
  }).observe(racine);

  // ----- Souris : parallaxe, nom des pays, et la Terre que l'on fait tourner -----
  const sousSouris = ev => {
    const r = racine.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  const surTerre = (ev, x, y) => !['arrivee', 'depart'].includes(cible[0]) && y >= 0 && y <= H && Math.hypot(x - etat.x, y - etat.y) < etat.r && !ev.target.closest('a, button, [role="slider"]');
  const oublier = () => { survol = -1; etiquette.classList.remove('vu'); page.classList.remove('sur-terre'); };
  page.addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch' && !prise) return;
    mx = ev.clientX / innerWidth * 2 - 1; my = ev.clientY / innerHeight * 2 - 1;
    if (prise) {
      derive = prise.derive + (ev.clientX - prise.x) * 57.3 / etat.r;
      elan = 0.7 * elan + 0.3 * (ev.clientX - prise.dernier) * 57.3 / etat.r * 60;
      prise.dernier = ev.clientX;
      return;
    }
    if (!visible) return;
    const [x, y] = sousSouris(ev);
    if (!surTerre(ev, x, y)) { oublier(); return; }
    page.classList.add('sur-terre');
    const point = projection.invert([x, y]);
    survol = point ? quiz.findIndex((f, i) => ecart(zones[i][0], point) < zones[i][1] && d3.geoContains(f, point)) : -1;
    etiquette.classList.toggle('vu', survol >= 0);
    if (survol >= 0) {
      etiquette.textContent = quiz[survol].properties.nom;
      etiquette.style.transform = `translate(${x + 16}px, ${y - 48}px)`;
    }
  }, { passive: true });
  page.addEventListener('pointerdown', ev => {
    const [x, y] = sousSouris(ev);
    if (ev.button || !visible || !surTerre(ev, x, y)) return;
    if (ev.pointerType === 'mouse') ev.preventDefault();      // sinon le navigateur sélectionne du texte pendant le geste
    prise = { x: ev.clientX, dernier: ev.clientX, derive };
    elan = 0;
    oublier();
    page.classList.add('tient-terre');
  });
  const lacher = () => { prise = null; page.classList.remove('tient-terre'); };
  addEventListener('pointerup', lacher);
  addEventListener('pointercancel', lacher);

  // ----- Commandes -----
  function ciel(n, duree) {
    nuit = n < JOUR;
    page.classList.toggle('est-nuit', nuit);
    window.gsap?.killTweensOf(page, 'backgroundColor');
    if (calme || !duree) page.style.backgroundColor = ciels[n];
    else gsap.to(page, { backgroundColor: ciels[n], duration: duree, ease: 'power2.inOut' });
  }
  // Du départ à la première question, et retour
  function tomber(sens) {
    window.gsap?.killTweensOf(page, 'backgroundColor');
    const poserCiel = () => { tombee = null; ciel(sens > 0 ? 1 : CIELS - 1, 0); };
    if (calme) { poserCiel(); return; }
    const t = { v: sens > 0 ? 0 : 1 };
    tombee = t.v;
    if (sens < 0) page.style.backgroundColor = ciels[CIELS - 1];
    gsap.to(t, { v: sens > 0 ? 1 : 0, duration: TOMBEE, ease: 'power2.inOut', onUpdate() { tombee = t.v; }, onComplete: poserCiel });
    gsap.delayedCall(TOMBEE * 0.42, () => { nuit = sens > 0; page.classList.toggle('est-nuit', nuit); });      // le texte change de couleur une fois le ciel passé derrière lui
    nuit = true;                                                       // les étoiles sont claires pendant tout le passage
  }
  function aller(nom, n, { duree = 1.15, vitesse = 0, tour = 0, lon, phi = 30, pose = duree } = {}) {
    animation?.kill();
    mesurer();
    oublier();
    cible = [nom, n];
    etat.lon += derive; derive = 0;
    origine = { x: etat.x, y: etat.y, r: etat.r };
    etat.trajet = 1;
    const but = { phi, lon: lon === undefined ? etat.lon + tour : lon };
    if (calme || !duree) { Object.assign(etat, but, { vitesse: 0 }); return; }
    if (origine.r) etat.trajet = 0;
    animation = gsap.timeline()
      .to(etat, { lon: but.lon, phi, duration: duree, ease: 'power3.inOut' }, 0)
      .to(etat, { trajet: 1, duration: pose, ease: 'power3.inOut' }, 0)
      .to(etat, { vitesse, duration: duree * 0.4, ease: 'power2.in' }, 0)
      .to(etat, { vitesse: 0, duration: duree * 0.6, ease: 'power2.out' }, duree * 0.4);
  }
  function pleinEcran() {                 // le décor derrière tout l'écran (départ, questions, arrivée)
    racine.classList.remove('decor--fin');
    if (racine.parentElement !== page) page.prepend(racine);
    fixe = false; actif = lieu = null; approche = 1;
    epingle.classList.remove('posee');
  }
  return {
    depart(duree = 0) {
      pleinEcran();
      if (duree) tomber(-1); else { tombee = null; ciel(CIELS - 1, 0); }
      aller('depart', 0, { duree, phi: 30, vitesse: duree ? -1 : 0 });
    },
    question(n, sens = 1) {               // chaque réponse fait tourner la Terre et la rapproche
      if (cible[0] === 'depart') tomber(1); else ciel(n, 0.9);
      aller('question', n, { vitesse: sens, tour: 55 * sens });
    },
    arrivee(iso3, duree) {                // la Terre tourne deux fois et s'arrête sur le pays gagnant
      ciel(CIELS - 1, 0.9);
      fixe = true;
      const [lo, la] = centre(iso3), ici = etat.lon + derive;
      let lon = -lo;
      while (lon < ici + 540) lon += 360;
      aller('arrivee', 0, { duree, phi: -la, lon, pose: 1 });
    },
    allumer(iso3) { actif = pays(iso3); },
    fin(parent, iso3) {                   // le bas de la page de résultat a son propre ciel
      ciel(CIELS - 1, 0);
      racine.classList.add('decor--fin');
      parent.prepend(racine);
      nuit = true; fixe = true; actif = pays(iso3); lieu = centre(iso3);
      epingle.textContent = actif.properties.nom;
      aller('fin', 0, { duree: 0, lon: -lieu[0], phi: HAUTEUR_PAYS - lieu[1] });
    },
    approcher(k) {                        // suit le défilement ; l'étiquette se pose quand le pays est là
      approche = k;
      epingle.classList.toggle('posee', k > 0.93);
    },
    double() {                            // une copie du ciel et de la Terre, tels qu'ils sont à l'écran : elle reste en place quand ce décor part en bas de la page de résultat
      const boite = Object.assign(document.createElement('div'), { className: 'decor decor--double' });
      const monte = borne((etat.y + etat.r * 1.06 + 16 - H) / H) * H, haut = Math.min(monte, Math.max(0, etat.y - etat.r - 16));   // Terre coupée par le bas de l'écran : copiée plus haut, puis reposée à sa place
      const copier = (dessin, haut = 0) => {
        if (peintre) peindre({ ciel: dessin === dessinerEtoiles, terre: dessin === dessinerTerre, haut });
        else { g.clearRect(0, 0, W, H); g.save(); g.translate(0, -haut); dessin(); g.restore(); }
        const c = cree('canvas', 'decor-ciel', boite);
        c.width = canvas.width; c.height = canvas.height;
        c.style.width = `${W}px`; c.style.height = `${H}px`; c.style.top = `${haut}px`;
        c.getContext('2d').drawImage(canvas, 0, 0);
        return c;
      };
      return { boite, etoiles: copier(dessinerEtoiles), globe: copier(dessinerTerre, haut), x: etat.x, y: etat.y, haut };
    },
    nommer(noms) { quiz.forEach(f => { f.properties.nom = noms.get(f.properties.iso3); }); },
  };
}
