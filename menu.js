// ===== Le menu : une goutte par page au repos, qui gonflent, se touchent et fusionnent en une barre =====
// Le contour est un seul tracé, recalculé à chaque image : la distance à chaque goutte, puis une union douce entre voisines
// (« smooth minimum »), qui crée le pont liquide. Aucun fondu : la même matière change de forme.
// Sur un écran tactile ou étroit, rien de tout ça : le menu de style.css reste ouvert.
const Menu = (() => {
  const POINT = 10, POINT_ACTIF = 32;             // largeur d'une goutte, et de celle de la page en cours
  const OUVRE = { raideur: 11.5, frein: 0.74 };   // ressort : dépasse un peu, puis se pose
  const FERME = { raideur: 10, frein: 1 };        // ressort : revient sans rebond
  const GRACE = 120, NOMS = 150;                   // ms : la souris peut sortir un instant ; les noms rentrent avant que la barre se retire
  const LIEN = 5;                                 // force du pont entre deux gouttes (px de matière ajoutée au plus)
  const PAS = 0.75;                               // finesse du tracé, en px

  const menu = document.querySelector('.menu');
  if (!menu) return { plier() {}, suivre() {}, rendre() {} };
  const liens = [...menu.querySelectorAll('a')];
  const large = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)');
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'menu-forme'); svg.setAttribute('aria-hidden', 'true');
  const cree = (balise, classe) => { const e = document.createElementNS(NS, balise); e.setAttribute('class', classe); svg.append(e); return e; };
  const bord = cree('path', 'menu-bord'), tranche = cree('path', 'menu-tranche'), claire = cree('path', 'menu-tranche-1'), dessus = cree('path', 'menu-dessus'), actif = cree('rect', 'menu-actif');

  const m = { v: 1, vitesse: 0, but: 1 };         // 0 = gouttes, 1 = barre
  const part = liens.map(() => ({ v: 0, vitesse: 0, but: 0 }));   // 1 = page en cours : la forme orange passe d'un lien à l'autre
  let largeurs = liens.map(() => 80), court = false, vivant = false, ouvert = true, minuteur = 0, depart = 0, retrait = 0, boucle = 0, dernier = 0;

  const entre = (a, b, k) => a + (b - a) * k;
  const marche = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

  // Moitié de la hauteur de la forme à l'abscisse x (0 : pas de matière)
  function profil(gouttes, h, r, colle) {
    const distance = (x, y) => {
      let d = Infinity;
      for (const g of gouttes) {
        const qx = Math.abs(x - g.x) - g.l / 2 + r, qy = y - h + r;
        const ux = Math.max(qx, 0), uy = Math.max(qy, 0), e = Math.sqrt(ux * ux + uy * uy) + Math.min(Math.max(qx, qy), 0) - r;
        const pont = colle > 0.01 ? Math.max(colle - Math.abs(d - e), 0) : 0;
        d = Math.min(d, e) - (pont && pont * pont / (4 * colle));
      }
      return d;
    };
    return x => {
      if (distance(x, 0) >= 0) return 0;
      if (distance(x, h - 0.002) < 0) return h;    // le plat de la barre : presque tous les points, sans rien chercher
      let a = 0, b = h;                            // jamais plus haut que les gouttes : le pont creuse, il ne bombe pas
      for (let i = 0; i < 12; i++) { const y = (a + b) / 2; if (distance(x, y) < 0) a = y; else b = y; }
      return a;
    };
  }
  // Les points du contour, morceau par morceau. Les bouts sont arrondis : il y faut des points plus serrés.
  function morceaux(hauteur, debut, fin) {
    const bout = (dehors, dedans) => { for (let i = 0; i < 12; i++) { const x = (dehors + dedans) / 2; if (hauteur(x) > 0) dedans = x; else dehors = x; } return dedans; };
    const liste = [];
    let cours = null, avant = debut - PAS;
    for (let x = debut; x <= fin + PAS; x += PAS) {
      const h = x > fin ? 0 : hauteur(x);
      if (h > 0) {
        if (!cours) { const a = bout(avant, x); cours = [0, .03, .1, .22, .4].map(d => a + d).filter(v => v < x).map(v => [v, hauteur(v)]); }
        cours.push([x, h]);
      } else if (cours) {
        const b = bout(x, avant), n = cours.at(-1)[0];
        cours.push(...[.4, .22, .1, .03, 0].map(d => b - d).filter(v => v > n).map(v => [v, hauteur(v)]));
        liste.push(cours); cours = null;
      }
      avant = x;
    }
    return liste;
  }
  const trace = (liste, bas) => liste.map(p => `M${p.map(([x, h]) => `${x.toFixed(2)} ${(-h).toFixed(2)}`).join('L')}L${[...p].reverse().map(([x, h]) => `${x.toFixed(2)} ${(h + bas).toFixed(2)}`).join('L')}Z`).join('');
  const alleger = p => p.filter(([, h], i) => !i || i === p.length - 1 || p[i - 1][1] !== h || p[i + 1][1] !== h);      // sur un plat, les deux bouts suffisent
  let forme = '';                                  // la forme déjà tracée : quand seule la page en cours change, la barre ne bouge pas

  function dessiner() {
    const v = m.v, repos = part.map(p => entre(POINT, POINT_ACTIF, p.v)), l = repos.map((r, i) => entre(r, largeurs[i], v));
    const espace = entre(12, 2, v), total = l.reduce((s, x) => s + x, espace * (l.length - 1));
    liens.forEach((a, i) => { a.style.width = `${l[i].toFixed(2)}px`; });
    menu.style.setProperty('--m', v.toFixed(4));
    let x = -total / 2;
    const centres = l.map(w => { const c = x + w / 2; x += w + espace; return c; });
    const h = entre(5, 23, v), r = entre(h, 7, marche(0.55, 1, v)), dehors = 5 * v, dedans = 9 * marche(0.3, 1, v);   // dedans : chaque goutte finit sous sa voisine
    const gouttes = centres.map((c, i) => {
      const g = c - l[i] / 2 - (i ? dedans : dehors), d = c + l[i] / 2 + (i < l.length - 1 ? dedans : dehors);
      return { x: (g + d) / 2, l: d - g };
    });
    const colle = 4 * LIEN * marche(0.05, 0.4, v) * (1 - marche(0.72, 1, v));
    const cle = `${v.toFixed(4)} ${l.map(w => w.toFixed(2)).join(' ')}`;
    if (cle !== forme) {
      forme = cle;
      const liste = morceaux(profil(gouttes, h, r, colle), -total / 2 - dehors - 1, total / 2 + dehors + 1).map(alleger);
      bord.setAttribute('d', trace(liste, 8 * v)); tranche.setAttribute('d', trace(liste, 4 * v)); claire.setAttribute('d', trace(liste, 2 * v)); dessus.setAttribute('d', trace(liste, 0));
    }
    const somme = part.reduce((s, p) => s + p.v, 0) || 1, moyenne = t => t.reduce((s, y, i) => s + y * part[i].v, 0) / somme;
    const w = moyenne(l), ha = entre(5, 18, v);
    for (const [k, y] of Object.entries({ x: moyenne(centres) - w / 2, y: -ha, width: w, height: 2 * ha, rx: Math.min(ha, entre(ha, 5, marche(0.55, 1, v))) })) actif.setAttribute(k, Math.max(k === 'x' || k === 'y' ? -1e4 : 0, y).toFixed(2));
  }

  function avancer(s, { raideur, frein }, dt) {
    s.vitesse += (raideur * raideur * (s.but - s.v) - 2 * frein * raideur * s.vitesse) * dt;
    s.v += s.vitesse * dt;
    if (Math.abs(s.but - s.v) < 0.0008 && Math.abs(s.vitesse) < 0.01) { s.v = s.but; s.vitesse = 0; return false; }
    return true;
  }
  function image(ms) {
    let bouge = false;
    const dt = Math.min(0.034, dernier ? (ms - dernier) / 1000 : 0.016);
    dernier = ms;
    for (let i = 0; i < 4; i++) {                 // petits pas : le ressort reste juste même quand une image tarde
      bouge = avancer(m, m.but ? OUVRE : FERME, dt / 4);
      for (const p of part) bouge = avancer(p, FERME, dt / 4) || bouge;
    }
    dessiner();
    boucle = bouge ? requestAnimationFrame(image) : 0;
  }
  function lancer() {
    if (!vivant) return;
    if (calme.matches) { for (const s of [m, ...part]) { s.v = s.but; s.vitesse = 0; } dessiner(); return; }
    if (!boucle) { dernier = 0; boucle = requestAnimationFrame(image); }
  }

  const voulu = () => !court || menu.matches(':hover') || !!menu.querySelector(':focus-visible');
  function decider() {                            // ouvre tout de suite, ferme après un court délai
    clearTimeout(depart);
    const appliquer = () => {
      const o = voulu();
      if (o === ouvert) return;
      ouvert = o;
      menu.classList.toggle('menu-ouvert', o);
      clearTimeout(retrait);
      if (o) { m.but = 1; lancer(); } else retrait = setTimeout(() => { m.but = 0; lancer(); }, calme.matches ? 0 : NOMS);
    };
    if (voulu()) appliquer(); else depart = setTimeout(appliquer, court ? GRACE : 0);
  }
  for (const t of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) menu.addEventListener(t, decider);

  // La largeur des liens ouverts est mesurée : le tracé a besoin de nombres
  function mesurer() {
    largeurs = liens.map(a => [...a.children].reduce((s, x) => s + parseFloat(getComputedStyle(x).width), 24 + 6 * (a.children.length - 1)));   // 24 et 6 : marges et écart de .menu a
  }
  function suivre() {                             // la page en cours a changé
    liens.forEach((a, i) => { part[i].but = a.hasAttribute('aria-current') ? 1 : 0; });
    if (!vivant) part.forEach(p => { p.v = p.but; });
    lancer();
  }
  function rendre() {                             // rend le menu simple de style.css (hero.js l'anime à sa façon, et l'écran étroit le garde)
    vivant = false;
    cancelAnimationFrame(boucle); boucle = 0;
    menu.classList.remove('menu--liquide', 'menu-ouvert');
    menu.style.removeProperty('--m');
    liens.forEach(a => { a.style.width = ''; });
    svg.remove();
  }
  function prendre() {
    if (!large.matches || vivant) return;
    suivre();
    vivant = true; ouvert = true;
    Object.assign(m, { v: 1, vitesse: 0, but: 1 });
    menu.prepend(svg);
    menu.classList.add('menu--liquide', 'menu-ouvert');
  }
  // Le menu se montre ouvert, puis se retire en gouttes une fois qu'on l'a vu
  function plier(attente) {
    const racine = document.documentElement;
    clearTimeout(minuteur);
    court = false;
    if (!racine.classList.contains('is-arriving')) { prendre(); mesurer(); if (vivant) dessiner(); }
    decider();
    minuteur = setTimeout(() => {
      if (racine.classList.contains('is-loading') || racine.classList.contains('is-arriving')) return;
      court = true;
      decider();
    }, attente);
  }
  document.fonts.ready.then(() => { mesurer(); if (vivant) dessiner(); });
  large.addEventListener('change', () => { if (large.matches) plier(1600); else rendre(); });
  return { plier, suivre, rendre };
})();
window.Menu = Menu;
