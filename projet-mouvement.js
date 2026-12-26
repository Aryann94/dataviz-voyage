// ===== Page Projet : tout ce qui bouge avec la lecture =====
// Les textes montent derrière un cache avec les outils du quiz (quiz-mouvement.js), une seule fois, quand ils arrivent à l'écran.
import { vivant, ouvrirRelief, defilement } from './quiz-mouvement.js';

export function animer(page) {
  if (!vivant) return;
  const tous = s => [...page.querySelectorAll(s)];

  const aOuvrir = new Map(), oeil = new IntersectionObserver(vus => { for (const { isIntersecting, target } of vus) if (isIntersecting) { oeil.unobserve(target); aOuvrir.get(target)(); } }, { rootMargin: '0px 0px -14% 0px' });
  const quand = (e, fait) => { aOuvrir.set(e, fait); oeil.observe(e); };
  tous('h2.relief:not(.pj-donnees *)').forEach(e => { e.classList.add('attend'); quand(e, () => ouvrirRelief(e)); });
  tous('.pj-plis summary, .pj-generique > div').forEach(e => { e.classList.add('pj-monte'); quand(e, () => e.classList.add('est-monte')); });

  // ----- Avec la navigation du site -----
  page.addEventListener('page:prete', () => defilement.ouvrir());
  page.addEventListener('page:sortie', () => defilement.fermer());
  if (!page.hidden && !page.inert) defilement.ouvrir();
}
