// ===== L'échelle des prix et les ciseaux : ton budget coupe tout ce qui dépasse =====
// Debout à droite du mur sur grand écran, couchée au-dessus de la liste ailleurs. Les ciseaux portent un vrai curseur, invisible,
// pour que le clavier et les lecteurs d'écran s'en servent comme de n'importe quel autre.

// ----- Réglages -----
const PAS     = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];      // euros entre deux repères
const ECART   = [46, 60];              // px : au moins, entre deux repères, debout puis couchée
const CACHE   = [33, 40];              // px : un repère plus proche des ciseaux disparaît derrière eux
const OUVRE   = [9, 13];               // degrés : les lames fermées, et ce qu'elles s'ouvrent en plus
const RETRAIT = [250, 100];            // px : les ciseaux sortent à droite, ou vers le haut, quand on ne compare qu'un poste
const ARRONDI = [[300, 10], [2000, 50], [8000, 100], [Infinity, 500]];                   // euros : plus le budget est gros, plus on l'arrondit

const pasDe = v => ARRONDI.find(([max]) => v < max)[1];

// changer(budget, brut) : le budget arrondi, ou null au bout de l'échelle ; brut : la position exacte sous la main, en euros
export function creerEchelle({ element: e, euros, lire, changer }) {
  const ciseaux = e.querySelector('.ciseaux'), curseur = ciseaux.querySelector('input'), nombre = ciseaux.querySelector('b'), lames = [...ciseaux.querySelectorAll('.lame')];
  const reperes = Array.from({ length: 14 }, () => { const s = document.createElement('span'); s.className = 'echelle-prix'; s.setAttribute('aria-hidden', 'true'); e.prepend(s); return s; });
  const bout = Object.assign(document.createElement('span'), { className: 'echelle-prix echelle-bout', textContent: 'sans limite' });
  bout.setAttribute('aria-hidden', 'true');
  e.prepend(bout);
  let G = { debout: true, zero: 0, long: 1 }, parEuro = 1, place = 0, tenu = null;

  const axe = s => (G.debout ? `translateY(${(G.zero + s).toFixed(1)}px)` : `translateX(${(G.zero + s).toFixed(1)}px)`);
  const arrondir = v => { const p = pasDe(v); return Math.max(0, Math.round(v / p) * p); };
  const max = () => G.long / parEuro;

  // ----- Tirer les ciseaux -----
  const lieu = ev => (G.debout ? ev.clientY : ev.clientX);
  ciseaux.addEventListener('click', ev => ev.preventDefault());
  ciseaux.addEventListener('pointerdown', ev => { ev.preventDefault(); ciseaux.setPointerCapture(ev.pointerId); tenu = lieu(ev) - place; curseur.focus({ preventScroll: true, focusVisible: false }); });
  ciseaux.addEventListener('pointermove', ev => {
    if (tenu === null) return;
    const s = lieu(ev) - tenu, v = Math.max(0, s / parEuro);
    changer(s > G.long + 6 ? null : arrondir(Math.min(v, max())), Math.min(v, max()));
  });
  for (const type of ['pointerup', 'pointercancel']) ciseaux.addEventListener(type, () => { if (tenu !== null) { tenu = null; changer(lire()); } });

  // ----- Au clavier : la touche va où la flèche pointe. Le bas de l'écran est plus cher quand l'échelle est debout -----
  curseur.addEventListener('keydown', ev => {
    const n = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: G.debout ? 1 : -1, ArrowUp: G.debout ? -1 : 1, PageDown: G.debout ? 5 : -5, PageUp: G.debout ? -5 : 5 }[ev.key];
    if (!n && ev.key !== 'Home' && ev.key !== 'End') return;
    ev.preventDefault();
    const v = lire() ?? max(), but = ev.key === 'Home' ? 0 : ev.key === 'End' ? Infinity : v + n * pasDe(v - (n < 0 ? 1 : 0));
    changer(but > max() ? null : arrondir(Math.max(0, but)));
  });
  curseur.addEventListener('input', () => changer(+curseur.value >= +curseur.max ? null : arrondir(+curseur.value)));      // un lecteur d'écran règle le curseur sans le clavier

  return {
    placer(g) {
      G = g;
      e.classList.toggle('debout', g.debout);
      curseur.setAttribute('aria-orientation', g.debout ? 'vertical' : 'horizontal');
      e.style.setProperty('--zero', `${g.zero}px`); e.style.setProperty('--long', `${g.long}px`);
      bout.style.transform = axe(g.long);
    },
    get long() { return G.long; },
    remplir(budget, dit, utile) {                                       // utile : faux quand les ciseaux sont rangés
      ciseaux.inert = !utile;
      const t = budget === null ? 'sans limite' : euros(budget);
      if (nombre.textContent !== t) nombre.textContent = t;
      curseur.max = Math.ceil(max() / 50) * 50; curseur.step = 50; curseur.value = budget ?? curseur.max;
      curseur.setAttribute('aria-valuetext', dit);
    },
    // Rend les repères, en px : le mur trace un filet à chacun
    dessiner(echelle, s, retrait) {
      parEuro = echelle; place = s;
      const pas = PAS.find(p => p * parEuro >= ECART[G.debout ? 0 : 1]) ?? 100000, liste = [];
      for (let v = 0; v * parEuro < G.long - (G.debout ? 28 : 64) && liste.length < reperes.length; v += pas) liste.push(v);
      reperes.forEach((r, i) => {
        const v = liste[i], cache = v === undefined || (retrait < 0.5 && Math.abs(v * parEuro - s) < CACHE[G.debout ? 0 : 1]);
        r.style.visibility = cache ? 'hidden' : '';
        if (v === undefined) return;
        const t = euros(v);
        if (r.textContent !== t) r.textContent = t;
        r.style.transform = axe(v * parEuro);
      });
      bout.style.visibility = retrait > 0.5 || G.long - s < (G.debout ? CACHE[0] : 58) ? 'hidden' : '';
      ciseaux.style.transform = G.debout ? `translate(${(retrait * RETRAIT[0]).toFixed(1)}px, ${(G.zero + s).toFixed(1)}px)` : `translate(${(G.zero + s).toFixed(1)}px, ${(-retrait * RETRAIT[1]).toFixed(1)}px)`;
      const ouvre = OUVRE[0] + OUVRE[1] * Math.abs(Math.sin(s / 13));                         // les lames s'ouvrent et se ferment en avançant
      lames.forEach((l, i) => l.setAttribute('transform', `scale(1 ${i ? -1 : 1}) rotate(${ouvre.toFixed(1)})`));
      return liste.slice(1).map(v => v * parEuro);
    },
  };
}
