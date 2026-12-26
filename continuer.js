// ===== Continuer de défiler : une touche se remplit, puis la page suivante s'ouvre =====
// Le pied de page (pied.js), le bouton du pays sur le globe (passeports.js) et « Voir le projet » (budget.js) s'en servent.
// L'élan du geste qui a mené en bas la remplit aussi, mais jamais jusqu'au bout : il faut s'arrêter puis repartir, ou tenir la molette
const SUITE = { debut: 0.2, plafond: 0.45, cran: 60, course: 480, doigt: 0.42, silence: 260, pose: 450, reprise: 700, elan: 1.8, tient: 600, retour: 1.2 };      // part de la touche remplie en arrivant en bas, part du reste que l'élan peut remplir, px d'un vrai cran de molette, px de molette, part de l'écran au doigt, ms sans molette pour repartir, ms à rester en bas avant, ms puis force d'une nouvelle poussée au pavé tactile, ms avant que la touche se vide, et à quelle vitesse
const calme = !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches;
const borner = v => Math.min(1, Math.max(0, v));

// Un geste déjà pris par autre chose : le globe qui zoome (il note « zoome » sur le geste. defaultPrevented ne dit rien : le défilement doux de Lenis le pose sur tous), une liste ouverte, un ticket plus long que sa fenêtre
function pris(ev) {
  if (ev.zoome || ev.ctrlKey || ev.target.closest?.('.cherche')) return true;
  for (let e = ev.target; e && e !== document.body && e.nodeType === 1; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && e.scrollTop + e.clientHeight < e.scrollHeight - 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
  return false;
}

// prudent() : la page ne défile pas, donc un premier coup de molette ou de pavé tactile est peut-être un hasard. Il faut un deuxième geste, ou une molette tenue
// lien : la touche, avec un <i> pour la couleur. enBas() : plus rien à défiler. amorce() : de 0 à 1, ce qui est déjà rempli en approchant du bas. doigt : au doigt aussi
export function continuer({ lien, enBas, amorce = () => 0, doigt = true, prudent = () => false }) {
  const e = { amorce: 0, v: 0, but: 0, pret: false, quand: 0, force: 0, crans: 0, arrivee: 0, doigt: null, parti: false };      // v : ce qu'on voit, de 0 à 1. but : ce que le geste demande
  const ici = () => !window.Pages?.occupe && enBas();
  const montrer = () => lien.style.setProperty('--plein', (e.amorce + (1 - e.amorce) * e.v).toFixed(3));
  async function partir() {
    e.parti = true;
    const r = lien.getBoundingClientRect();
    if (window.Pages) await Pages.aller(lien.href, { origine: [r.left + r.width / 2, r.top + r.height / 2] }); else location.href = lien.href;
    Object.assign(e, { amorce: 0, v: 0, but: 0, pret: false, arrivee: 0, doigt: null, parti: false });
    montrer();
  }
  const pousser = (part, max = 1) => { if (!e.parti) { e.but = Math.max(Math.min(e.but, max), Math.min(max, borner(e.but + part))); if (e.but > 0.1) lien.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); } };      // comme un survol du lien : la page suivante se prépare
  if (!calme) {
    addEventListener('wheel', ev => {
      const t = ev.timeStamp, dy = ev.deltaY * (ev.deltaMode ? 30 : 1), pause = t - e.quand > SUITE.silence && t - e.arrivee > SUITE.pose, tenue = dy >= SUITE.cran && dy >= e.force, poussee = (tenue || dy > e.force * SUITE.elan + 3) && t - e.arrivee > SUITE.reprise;      // tenue : des crans qui ne faiblissent pas. L'élan d'un pavé tactile, lui, baisse
      e.crans = tenue && t - e.quand < SUITE.silence ? e.crans + 1 : 0; e.quand = t; e.force = Math.abs(dy);
      if (!e.arrivee || !ici()) return;      // timeStamp : l'heure du geste, pas celle du calcul. Une image en retard ne passe pas pour une pause
      if (pris(ev)) { e.arrivee = t; e.pret = false; e.crans = 0; return; }
      if (prudent() ? (pause && e.but > 0) || (e.crans > 2 && t - e.arrivee > SUITE.reprise) : pause || poussee) e.pret = true;
      pousser(Math.max(-120, Math.min(120, dy)) / SUITE.course, e.pret ? 1 : SUITE.plafond);
    }, { passive: true });
    if (doigt) {
      addEventListener('touchstart', ev => { e.doigt = e.arrivee && ev.touches.length === 1 && ici() ? ev.touches[0].clientY : null; }, { passive: true });
      addEventListener('touchmove', ev => {
        if (e.doigt === null) return;
        const y = ev.touches[0].clientY; pousser((e.doigt - y) / (innerHeight * SUITE.doigt)); e.doigt = y; e.quand = performance.now();
      }, { passive: true });
      for (const fin of ['touchend', 'touchcancel']) addEventListener(fin, () => { e.doigt = null; }, { passive: true });
    }
  }
  return {
    get vif() { return !!(e.v || e.but); },
    // À chaque image, tant que la page est affichée
    avancer(dt) {
      const t = performance.now();
      if (!ici()) { if (!e.parti) { e.arrivee = 0; e.pret = false; e.doigt = null; e.but = 0; } } else e.arrivee ||= t;
      if (!e.parti && e.but < 1 && e.doigt === null && t - e.quand > SUITE.tient && !(e.but = Math.max(0, e.but - SUITE.retour * dt))) e.pret = false;
      const a = calme ? 0 : SUITE.debut * borner(amorce());
      if (e.v === e.but && a === e.amorce) return;
      e.amorce = a;
      e.v += (e.but - e.v) * (1 - Math.exp(-9 * Math.min(dt, 0.05)));
      if (Math.abs(e.but - e.v) < 0.002) e.v = e.but;
      montrer();
      if (e.but === 1 && e.v > 0.97 && !e.parti) partir();
    },
  };
}
