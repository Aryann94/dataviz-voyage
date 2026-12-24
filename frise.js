// ===== La frise 2019-2026 : l'arceau du globe, qui devient la courbe =====
// Aujourd'hui, c'est un rail gradué qui tient le globe, avec une touche posée sur 2026. Quand on tire la touche vers le passé,
// le globe recule et le rail se déroule : il prend la forme de « Tu pars directement », pour le passeport choisi. C'est le même tracé
// du début à la fin. La touche descend avec les années sur l'axe du temps, et une tige la relie à son point sur la courbe.

// ----- Réglages -----
const ECHELLE = 75;                    // pays : ce que couvre la hauteur de la courbe. La même pour les 199 passeports, donc deux pentes se comparent (le plus grand écart est de 72)
const RAIL    = [14, 4];               // px : épaisseur du rail, puis de la courbe
const CREUX   = [10, 0];               // px : l'intérieur clair du rail, qui se referme
const CRAN    = [2.2, 4.4];            // px : rayon des huit années sur le rail, puis sur la courbe
const POINT   = 7.5;                   // px : rayon du point de l'année choisie
const TIRET   = [7, 6];                // px : pointillés là où il n'y a pas de relevé, et leur vide
const MARGE   = 6;                     // px : entre le rail et ses années
const NOMBRE  = [15, 19];              // px : entre un point et sa valeur, puis celle de l'année choisie, dont le point est plus gros
const DECALE  = 18;                    // px : une valeur se pousse de côté, du moins possible et de ça au plus, quand la courbe passerait dessus
const POUSSE  = 8;                     // px : la touche pousse l'année voisine de ça au plus, puis elle passe par-dessus
const PENCHE  = 4;                     // degrés : la touche penche quand elle file, comme l'astronaute
const GLISSE  = { raideur: 13, frein: 1 };      // la touche va à son année
const DEROULE = { raideur: 8.5, frein: 1 };     // le rail se déroule et le globe recule
const CORDE   = { raideur: 15, frein: 0.4 };    // autre passeport : la courbe vibre comme une corde pincée au-dessus de la touche
const ONDE    = 0.45;                  // secondes : la vibration met ce temps à traverser la courbe
const PAS     = 90;                    // points du tracé, en plus des 57 dates

const NS = 'http://www.w3.org/2000/svg';
const borner = (a, b, v) => Math.min(b, Math.max(a, v));
const doux = (a, b, v) => { const k = borner(0, 1, (v - a) / (b - a)); return k * k * (3 - 2 * k); };
const mele = (a, b, k) => a + (b - a) * k;

// courbe : data/visas_courbe.json. nom : ce qu'elle mesure, en un ou deux morceaux.
// cadre(ouverture) : où sont le globe, l'arceau et la courbe (px), de 0 (l'arceau) à 1 (la courbe).
// choisir(rang de l'année), survoler({ date, valeur } ou { trou } ou null, x, y)
export function creerFrise({ dates, trous, photos }, { nom, cadre, calme, choisir, survoler }) {
  const jours = dates.map(d => Date.parse(d)), temps = jours.map(j => (j - jours[0]) / (jours.at(-1) - jours[0]));      // de 0 à 1 : l'axe suit les vraies dates
  const arrets = photos.map(i => temps[i]), dernier = arrets.length - 1, veille = arrets[dernier - 1];
  const annees = photos.map(i => dates[i].slice(0, 4));

  // ----- Ce qui bouge : chaque valeur rejoint son but comme un ressort -----
  const ressort = (v, fin) => ({ v, but: v, vitesse: 0, fin, attente: 0 });
  const touche = ressort(1, 4e-4), ouverture = ressort(0, 8e-4), milieu = ressort(0, .02), decales = annees.map(() => ressort(0, .02));
  const corde = temps.map(() => ressort(0, .02));        // écart au milieu de la courbe, en pays
  let liste = null, choix = dernier, tenu = null, aTracer = true, G = null, vise = null, tailles = null;
  function avancerUn(s, { raideur, frein }, dt) {
    if (s.v === s.but && !s.vitesse) return false;
    if (s.attente > 0) { s.attente -= dt; return true; }
    s.vitesse += (raideur * raideur * (s.but - s.v) - 2 * frein * raideur * s.vitesse) * dt;
    s.v += s.vitesse * dt;
    if (Math.abs(s.but - s.v) < s.fin && Math.abs(s.vitesse) < s.fin * 12) { s.v = s.but; s.vitesse = 0; }
    return true;
  }

  // ----- Dessin -----
  const e = document.createElement('div'), svg = document.createElementNS(NS, 'svg');
  e.className = 'frise'; svg.setAttribute('aria-hidden', 'true');
  const tracer = (balise, classe) => { const x = document.createElementNS(NS, balise); x.setAttribute('class', classe); svg.append(x); return x; };
  const ecrire = (x, o) => { for (const [k, v] of Object.entries(o)) x.setAttribute(k, typeof v === 'number' ? v.toFixed(2) : v); };
  const montrerSi = (x, oui) => { x.style.display = oui ? '' : 'none'; };
  const zone = tracer('rect', 'frise-prise frise-zone'), prise = tracer('path', 'frise-prise'), niveau = tracer('line', 'frise-fil');      // niveau : la valeur d'aujourd'hui, ramenée sur toute la largeur
  const fils = arrets.map(() => tracer('line', 'frise-fil')), tige = tracer('line', 'frise-tige');
  // Le tracé est coupé là où il manque des relevés. Un pas régulier garde l'arceau bien rond, les 57 dates gardent les angles de la courbe.
  const pas = [...new Set([...temps, ...Array.from({ length: PAS + 1 }, (_, i) => i / PAS)])].sort((a, b) => a - b);
  const bouts = [0, ...trous.flatMap(i => [temps[i - 1], temps[i]]), 1], morceaux = [];
  for (let i = 0; i < bouts.length - 1; i++) if (bouts[i + 1] > bouts[i]) morceaux.push({ trou: i % 2 === 1, points: pas.filter(u => u >= bouts[i] && u <= bouts[i + 1]) });
  for (const c of ['encre', 'creux']) for (const m of [...morceaux].sort((a, b) => b.trou - a.trou)) m[c] = tracer('path', `frise-${c}${m.trou ? ' frise-trou' : ''}`);
  const crans = arrets.map(() => tracer('circle', 'frise-cran')), point = tracer('circle', 'frise-cran'), repere = tracer('circle', 'frise-repere');
  const texte = (classe, ...contenu) => { const x = document.createElement('span'); x.className = classe; x.append(...contenu); x.setAttribute('aria-hidden', 'true'); e.append(x); return x; };
  const bout = t => Object.assign(document.createElement('span'), { textContent: t });
  e.append(svg);
  const noms = annees.map(a => texte('frise-an', a)), nombres = annees.map(() => texte('frise-nombre')), titre = texte('frise-titre', bout(''));
  titre.firstChild.append(...nom.flatMap((t, i) => (i ? [' ', bout(t)] : [bout(t)])));
  // La touche porte un vrai curseur, invisible : le clavier et les lecteurs d'écran s'en servent comme de n'importe quel autre
  const bouton = document.createElement('label'), saisie = document.createElement('input'), fenetre = document.createElement('span'), bande = document.createElement('span');
  bouton.className = 'frise-touche'; fenetre.className = 'frise-fenetre'; bande.className = 'frise-bande'; fenetre.setAttribute('aria-hidden', 'true');
  ecrire(saisie, { type: 'range', min: '0', max: String(dernier), step: '1', value: String(dernier), 'aria-label': 'Année' });
  bande.append(...annees.map(bout));
  fenetre.append(bande); bouton.append(saisie, fenetre); e.append(bouton);

  function valeur(u) {                   // écart au milieu à cette date, entre deux relevés
    let i = 1; while (i < temps.length - 1 && temps[i] < u) i++;
    return mele(corde[i - 1].v, corde[i].v, (u - temps[i - 1]) / (temps[i] - temps[i - 1]));
  }
  const surArc = (u, marge = false, g = G) => {   // marge : l'année, écartée du rail selon la place que prend le mot dans cette direction
    const a = (u * 2 - 1) * g.angle, s = Math.sin(a), c = Math.cos(a);
    const r = g.arc.r + (marge ? RAIL[0] / 2 + MARGE + tailles.an[0] * Math.abs(s) + tailles.an[1] * c : 0);
    return [g.arc.x + r * s, g.arc.y + r * c];
  };
  const surAxe = u => mele(G.gauche, G.droite, u);
  const hauteur = v => G.milieu - v * G.hauteur / ECHELLE;
  const entre = (p, x, y) => [mele(p[0], x, ouverture.v), mele(p[1], y, ouverture.v)];
  const ou = u => entre(surArc(u), surAxe(u), hauteur(valeur(u)));
  const chemin = points => `M${points.map(u => { const [x, y] = ou(u); return `${x.toFixed(1)} ${y.toFixed(1)}`; }).join('L')}`;
  const mettre = (x, a, b, suite = '') => { x.style.transform = `translate(${a.toFixed(1)}px, ${b.toFixed(1)}px) ${suite}`; };

  function dessiner() {
    const k = ouverture.v, montee = doux(.35, 1, k), sortie = doux(.6, 1, k);
    for (const m of morceaux) {
      const d = chemin(m.points);
      ecrire(m.encre, { d, 'stroke-width': mele(...RAIL, k) }); ecrire(m.creux, { d, 'stroke-width': mele(...CREUX, k) });
      if (m.trou) for (const c of [m.encre, m.creux]) c.setAttribute('stroke-dasharray', `${TIRET[0]} ${(TIRET[1] * k).toFixed(2)}`);
    }
    prise.setAttribute('d', chemin(pas));
    ecrire(zone, { x: G.gauche - 24, y: G.haut, width: G.droite - G.gauche + 48, height: G.axe + 20 - G.haut });
    e.classList.toggle('ouverte', k > .6);
    const [, sol] = ou(1);
    ecrire(niveau, { x1: mele(G.droite, G.gauche, montee), x2: G.droite, y1: sol, y2: sol }); montrerSi(niveau, montee);

    // La touche et sa tige. Ses chiffres tournent au moment où l'on change d'année.
    const [x, y] = ou(touche.v), [, ty] = entre(surArc(touche.v), 0, G.axe);
    let n = 0; while (n < dernier - 1 && touche.v > arrets[n + 1]) n++;
    bande.style.translate = `0 ${(-(n + doux(.3, .7, (touche.v - arrets[n]) / (arrets[n + 1] - arrets[n]))) / annees.length * 100).toFixed(2)}%`;
    mettre(bouton, x, ty, `translate(-50%, -50%) rotate(${borner(-9, 9, -touche.vitesse * PENCHE).toFixed(2)}deg)`);
    ecrire(tige, { x1: x, x2: x, y1: y, y2: ty }); ecrire(point, { cx: x, cy: y, r: POINT * doux(.1, .6, k) });

    const droiteTitre = G.gauche - 12 + tailles.titre;
    let toit = Math.min(...pas.filter(u => surAxe(u) < droiteTitre + 4).map(u => hauteur(valeur(u)))) - 4;      // ce que le nom de la courbe a sous lui
    arrets.forEach((u, i) => {
      const [cx, cy] = ou(u), [lx, ly] = entre(surArc(u, true), surAxe(u), G.axe), ny = hauteur(valeur(u)) - mele(...NOMBRE, 1 - doux(0, .06, Math.abs(u - touche.v)));
      const place = tailles.touche[0] + tailles.an[0] + 2, pousse = borner(0, POUSSE, place - Math.abs(lx - x)) * k;
      const libre = Math.max((Math.abs(lx - x) + pousse) / place, Math.abs(ly - ty) / (tailles.touche[1] + tailles.an[1]));      // 1 : la touche frôle l'année
      ecrire(crans[i], { cx, cy, r: mele(...CRAN, k) });
      ecrire(fils[i], { x1: cx, x2: cx, y1: cy, y2: mele(cy, G.axe - 13, montee) }); montrerSi(fils[i], montee);
      mettre(noms[i], lx + Math.sign(lx - x) * pousse, ly, `translate(-50%, -50%) scale(${doux(.84, .98, libre).toFixed(3)})`);
      mettre(nombres[i], surAxe(u) + decales[i].v, ny, `translate(-50%, -50%) scale(${sortie.toFixed(3)})`);
      const v = String(Math.round(corde[photos[i]].v + milieu.v));
      if (nombres[i].textContent !== v) nombres[i].textContent = v;
      if (surAxe(u) + decales[i].v - 14 < droiteTitre + 4) toit = Math.min(toit, ny - 7);
    });
    mettre(titre, G.gauche - 12, toit - 5, 'translateY(-100%)');
    titre.firstChild.style.translate = `0 ${((1 - doux(.75, 1, k)) * 110).toFixed(1)}%`;
    if (vise !== null) { const [cx, cy] = ou(temps[vise]); ecrire(repere, { cx, cy, r: 6 }); }
    montrerSi(repere, vise !== null);
  }

  // Une valeur s'écrit au-dessus de son point, là où la courbe ne passe pas
  function ranger() {
    if (!liste || !G) return;
    const points = temps.map((u, k) => [surAxe(u), hauteur(corde[k].but)]);
    const demi = i => 4.5 * String(liste[photos[i]]).length + 2.5;      // la moitié des chiffres, et celle du trait
    const coupe = (i, dx) => {             // la courbe, une fois posée, traverse-t-elle la place de cette valeur ?
      const [x, y] = points[photos[i]], gauche = x + dx - demi(i), droite = x + dx + demi(i);
      return points.some(([x1, y1], k) => {
        if (!k) return false;
        const [x0, y0] = points[k - 1], a = Math.max(x0, gauche), b = Math.min(x1, droite), ya = mele(y0, y1, (a - x0) / (x1 - x0)), yb = mele(y0, y1, (b - x0) / (x1 - x0));
        return a < b && Math.min(ya, yb) < y - 8 && Math.max(ya, yb) > y - 27;
      });
    };
    const heurte = (i, dx) => {            // et touche-t-elle la valeur d'avant, déjà placée ?
      if (!i) return false;
      const [x, y] = points[photos[i]], [xa, ya] = points[photos[i - 1]];
      return Math.abs(y - ya) < 16 && x + dx - demi(i) < xa + decales[i - 1].but + demi(i - 1) - 5;      // 5 : sans les deux moitiés de trait
    };
    decales.forEach((d, i) => {
      const libre = dx => !coupe(i, dx) && !heurte(i, dx);
      let ecart = 0; while (ecart <= DECALE && !libre(ecart) && !libre(-ecart)) ecart++;
      d.but = ecart > DECALE ? 0 : libre(ecart) ? ecart : -ecart;      // aucune place : le creux est trop étroit, elle reste sur son point
    });
  }

  // ----- À chaque image. Rend vrai quand le globe doit suivre -----
  function avancer(dt) {
    if (!G) return false;
    const avant = ouverture.v, vifs = [touche, ...decales];
    let bouge = aTracer;
    if (tenu?.bouge) touche.but = instant(tenu.x + tenu.ecart);
    if (calme) for (const s of [...vifs, milieu, ...corde]) { if (s.v !== s.but) bouge = true; s.v = s.but; s.vitesse = 0; }
    else for (let i = 0; i < 4; i++) {                    // petits pas : le ressort reste juste même quand une image tarde
      for (const s of vifs) bouge = avancerUn(s, GLISSE, dt / 4) || bouge;
      bouge = avancerUn(milieu, DEROULE, dt / 4) || bouge;
      for (const p of corde) bouge = avancerUn(p, CORDE, dt / 4) || bouge;
    }
    ouverture.but = 1 - doux(veille, 1, touche.v);           // tout le chemin se fait entre 2026 et 2025, au rythme de la main
    if (calme) { bouge ||= ouverture.v !== ouverture.but; ouverture.v = ouverture.but; } else for (let i = 0; i < 4; i++) bouge = avancerUn(ouverture, DEROULE, dt / 4) || bouge;
    if (!bouge) return false;
    aTracer = false;
    if (ouverture.v !== avant) G = cadre(ouverture.v);
    dessiner();
    return ouverture.v !== avant;
  }

  // ----- Choisir une année : au clavier, d'un clic, ou en tirant la touche -----
  function prendre(i) {
    if (i === choix) return;
    choix = i; saisie.value = i;
    nombres.forEach((x, k) => x.classList.toggle('actuel', k === i));
    choisir(i);
  }
  const proche = u => arrets.reduce((m, a, i) => (Math.abs(a - u) < Math.abs(arrets[m] - u) ? i : m), 0);
  function instant(x) { let a = 0, b = 1; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (ou(m)[0] < x) a = m; else b = m; } return (a + b) / 2; }      // px → date : le tracé va toujours de gauche à droite
  const lieu = ev => ev.clientX - e.getBoundingClientRect().left;
  saisie.addEventListener('input', () => { touche.but = arrets[+saisie.value]; prendre(+saisie.value); });
  const saisir = (surTouche, annee) => ev => {
    if (ev.button || tenu) return;
    ev.preventDefault();
    const x = lieu(ev);
    tenu = { x, ecart: surTouche ? ou(touche.v)[0] - x : 0, debut: x, bouge: false, id: ev.pointerId };
    ev.currentTarget.setPointerCapture(ev.pointerId);
    saisie.focus({ preventScroll: true, focusVisible: false });
    e.classList.add('tenue');
    montrer(null);
    if (!surTouche) { prendre(annee ?? proche(instant(x))); touche.but = arrets[choix]; }      // sans bouger la main, c'est un simple clic : la touche va à l'année
  };
  function tirer(ev) {
    const x = lieu(ev);
    if (!tenu) { if (ev.pointerType !== 'touch' && ouverture.v > .9) montrer(x); return; }
    if (ev.pointerId !== tenu.id) return;
    tenu.x = x;
    tenu.bouge ||= Math.abs(x - tenu.debut) > 3;
    if (tenu.bouge) prendre(proche(instant(x + tenu.ecart)));
  }
  function lacher(ev) {
    if (!tenu || ev.pointerId !== tenu.id) return;
    tenu = null;
    e.classList.remove('tenue');
    touche.but = arrets[choix];                            // la touche finit toujours sur une année
  }
  for (const [x, surTouche, annee] of [[bouton, true], [prise, false], [zone, false], ...noms.map((x, i) => [x, false, i])]) {
    x.addEventListener('pointerdown', saisir(surTouche, annee));
    x.addEventListener('pointermove', tirer);
    for (const t of ['pointerup', 'pointercancel']) x.addEventListener(t, lacher);
    x.addEventListener('pointerleave', () => montrer(null));
  }
  bouton.addEventListener('click', ev => ev.preventDefault());

  // Survol de la courbe : le relevé le plus proche, ou le trou s'il n'y en a pas
  function montrer(x) {
    const u = x === null ? 0 : instant(x), i = x === null ? null : temps.reduce((m, t, k) => (Math.abs(t - u) < Math.abs(temps[m] - u) ? k : m), 0);
    const t = x === null ? undefined : trous.find(k => u > temps[k - 1] + .012 && u < temps[k] - .012);
    if (vise !== (t ? null : i)) { vise = t ? null : i; aTracer = true; }
    if (x === null) { survoler(null); return; }
    const [px, py] = ou(t ? u : temps[i]);
    survoler(t ? { trou: [dates[t - 1], dates[t]] } : { date: dates[i], valeur: liste[i] }, px, py);
  }

  nombres[dernier].classList.add('actuel');
  return {
    element: e,
    avancer,
    placer(mesurer = true) {               // la frise change de place. mesurer : les mots aussi ont pu changer de taille
      const moitie = x => [x.offsetWidth / 2, x.offsetHeight / 2];
      G = cadre(ouverture.v); aTracer = true;
      if (mesurer) { tailles = { an: moitie(noms[0]), touche: moitie(bouton), titre: titre.offsetWidth }; ranger(); }
    },
    // La courbe d'un autre passeport : pincée au-dessus de la touche, elle vibre jusqu'à ses bouts
    poser(comptes) {
      const m = (Math.min(...comptes) + Math.max(...comptes)) / 2, sec = calme || !liste || ouverture.v < .02;
      liste = comptes; milieu.but = m; aTracer = true;
      corde.forEach((p, i) => { p.but = comptes[i] - m; p.attente = sec ? 0 : Math.abs(temps[i] - touche.v) * ONDE; if (sec) { p.v = p.but; p.vitesse = 0; } });
      if (sec) { milieu.v = m; milieu.vitesse = 0; }
      ranger();
    },
    // Où commence, à gauche, la première année de l'arceau écrite entre ces deux hauteurs : ce qu'on écrit à côté s'arrête avant
    bord(haut, bas) {
      const arceau = cadre(0), [l, h] = tailles.an;
      return Math.min(...arrets.map(u => surArc(u, true, arceau)).filter(([, y]) => y + h > haut && y - h < bas).map(([x]) => x - l));
    },
    dire(texte) { saisie.setAttribute('aria-valuetext', texte); },
    get ouverture() { return ouverture.v; },
    get etat() { return { annee: annees[choix], ouverture: ouverture.v, touche: entre(surArc(touche.v), surAxe(touche.v), G.axe), point: ou(touche.v), arrets: arrets.map(u => ou(u)), repos: !tenu && touche.v === touche.but && ouverture.v === ouverture.but }; },
  };
}
