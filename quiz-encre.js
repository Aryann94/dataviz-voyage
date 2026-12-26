// ===== L'encre des réponses : une seule tache pour toutes les cartes =====
// C'est un cercle. Il naît sous la souris et s'ouvre jusqu'à remplir la carte. Pour changer de carte, il se resserre, passe de l'une à l'autre sans cesser d'être rond, puis s'ouvre dans la nouvelle.
// Sur les photos, le même cercle rend les couleurs : quiz-courant.js le lit dans « taches » et le dessine.
// Chaque carte montre la part qui passe chez elle, découpée par ses bords. Le texte clair est dans l'encre, donc il change de couleur là où elle arrive.
const MARCHE = 11, SERRE = 15, OUVRE = 9;                     // vitesses : le centre, le cercle qui se resserre, le cercle qui s'ouvre
const VOYAGE = 0.4;                                           // rayon du cercle en route, en part du petit côté de la carte
const GRACE = 90;                                             // ms : le temps de passer d'une carte à l'autre par le vide qui les sépare

export const taches = new WeakMap();                         // groupe de cartes → { x, y, rayons (un par carte) }, dans le repère du groupe

export function creerEncre(choix, cartes, { calme = false } = {}) {
  const encres = cartes.map(c => c.querySelector('.touche-encre'));
  const vu = { x: 0, y: 0, rayons: new Map() };               // le centre est commun, le rayon dépend de la carte : grand dans celle qu'il remplit, petit ailleurs
  taches.set(choix, vu);
  let but = null, plein = false, survolee = null, boucle = 0, avant = 0, attente = 0, souris = null, choisie = null;

  // Dans le repère du groupe. Les cartes bougent par transform à l'arrivée, et offset* n'en tient pas compte
  const place = c => { const g = c.offsetLeft + c.clientLeft, h = c.offsetTop + c.clientTop; return { g, h, d: g + c.clientWidth, b: h + c.clientHeight }; };
  const carteDe = ev => cartes.find(c => c.contains(ev.target));
  const point = ev => { const c = carteDe(ev); if (!c) return null; const r = c.getBoundingClientRect(), p = place(c), x = p.g + ev.clientX - r.left - c.clientLeft, y = p.h + ev.clientY - r.top - c.clientTop; return { x, y }; };

  const petitRayon = p => Math.min(p.d - p.g, p.b - p.h) * VOYAGE, borne = (a, v, b) => Math.max(a, Math.min(b, v));
  const couvre = p => Math.hypot(Math.max(vu.x - p.g, p.d - vu.x), Math.max(vu.y - p.h, p.b - vu.y)) + 2;      // jusqu'au coin le plus loin
  const dansCarte = p => vu.x > p.g && vu.x < p.d && vu.y > p.h && vu.y < p.b;

  function dessiner() {
    if (encres[0]) cartes.forEach((c, i) => {
      const p = place(c), r = vu.rayons.get(c) || 0;
      encres[i].style.clipPath = r < 0.5 ? 'circle(0)' : `circle(${r.toFixed(1)}px at ${(vu.x - p.g).toFixed(1)}px ${(vu.y - p.h).toFixed(1)}px)`;
    });
  }
  function image(t) {
    const dt = Math.min(0.05, (t - avant) / 1000), pas = v => 1 - Math.exp(-dt * v), cible = but.carte;
    avant = t;
    let bouge = false;
    const p = cible && place(cible), e = p && petitRayon(p);      // relue à chaque image : une photo s'élargit sous la souris
    // En route, le cercle tient tout entier dans la carte où il va : il quitte vraiment l'autre
    const x = p ? borne(p.g + e, souris?.x ?? vu.x, p.d - e) : but.x, y = p ? borne(p.h + e, souris?.y ?? vu.y, p.b - e) : but.y, m = pas(MARCHE);
    vu.x += (x - vu.x) * m; vu.y += (y - vu.y) * m;
    if (Math.hypot(x - vu.x, y - vu.y) > 0.4) bouge = true;
    for (const [c, r] of vu.rayons) {
      const fin = !p ? 0 : c !== cible ? e : dansCarte(p) ? couvre(p) : e, n = r + (fin - r) * pas(fin > r ? OUVRE : SERRE);
      const pret = Math.abs(fin - n) < 0.5;
      vu.rayons.set(c, pret ? fin : n);
      if (!pret) bouge = true;
    }
    dessiner();
    boucle = bouge && choix.isConnected ? requestAnimationFrame(image) : 0;
    if (!boucle && !cible) { plein = false; vu.rayons.clear(); }
  }
  function aller(cible) {
    but = cible;
    if (calme) { vu.rayons.clear(); if (but.carte) { const p = place(but.carte); Object.assign(vu, milieu(p)); vu.rayons.set(but.carte, couvre(p)); } dessiner(); return; }
    if (!boucle) { avant = performance.now(); boucle = requestAnimationFrame(image); }
  }
  // Ce que l'encre doit couvrir maintenant : la carte choisie, sinon celle sous la souris, sinon celle du clavier
  function viser() {
    clearTimeout(attente);
    const c = choisie || survolee || cartes.find(x => x.matches(':focus-visible'));
    if (c) {
      const p = place(c);
      if (c !== survolee && c !== choisie) souris = null;      // au clavier, elle vise le milieu
      souris ??= milieu(p);
      if (!plein) { Object.assign(vu, { x: souris.x, y: souris.y }); plein = true; vu.rayons.clear(); vu.rayons.set(c, 0); }
      else if (!vu.rayons.has(c)) vu.rayons.set(c, petitRayon(p));      // le cercle n'y est pas encore : il y entrera petit
      aller({ carte: c });
    } else if (plein) attente = setTimeout(() => aller({ ...(souris ?? { x: vu.x, y: vu.y }) }), GRACE);
  }
  const milieu = p => ({ x: (p.g + p.d) / 2, y: (p.h + p.b) / 2 });

  for (const c of cartes) {
    c.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'mouse' || choix.classList.contains('souris-immobile')) return; souris = point(ev); survolee = c; viser(); });
    c.addEventListener('pointerleave', ev => { if (ev.pointerType !== 'mouse') return; souris = point(ev); if (survolee === c) survolee = null; viser(); });
    c.addEventListener('pointerdown', ev => { souris = point(ev); });
    c.addEventListener('focus', viser);
    c.addEventListener('blur', viser);
  }
  return {
    reveiller(ev) { const c = carteDe(ev); if (c && ev.pointerType === 'mouse') { souris = point(ev); survolee = c; viser(); } },      // premier mouvement de la souris
    choisir(c) { choisie = c; viser(); },
  };
}
