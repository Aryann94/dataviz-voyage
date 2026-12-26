// ===== Page Projet : un seul fond derrière toute la page =====
// Le crème du mur, pour que la page continue sans coupure après la scène, et l'eau sous la souris.
import { creerTrace, couleur } from './courant.js';

export async function creerCiel(page) {
  const fond = Object.assign(document.createElement('div'), { className: 'pj-fond' }), valise = page.querySelector('.pj-presentation');
  fond.setAttribute('aria-hidden', 'true');
  page.querySelector('.projet').prepend(fond);      // dans ce qui se soulève au-dessus du pied de page
  // L'eau ne sert qu'après la scène : la créer pendant que la page s'ouvre la retardait de 0,3 s
  while (page.hidden || page.matches('[data-attendre], [data-suite]') || window.Pages?.occupe) await new Promise(r => setTimeout(r, 200));
  const trace = creerTrace({ classe: 'pj-trace', teinte: couleur('--ink') });
  if (!trace || !window.gsap) return;
  fond.append(trace.canvas);
  let avant = 0;
  gsap.ticker.add(t => {
    // La valise a son propre mur, et sa propre eau : tant qu'elle remplit l'écran, celle d'ici ne calcule rien
    const couvert = page.hidden || page.matches('.avec-valise, [data-attendre]') && valise.getBoundingClientRect().bottom >= innerHeight;
    if (!couvert) trace.avancer(Math.min(0.05, t - avant), page.matches('.avec-valise') && valise.getBoundingClientRect().bottom > 0 ? 0.065 : undefined);      // tant qu'on voit la scène, la même largeur de trace qu'elle (TRACE, projet-objets.js) : la tache passe d'un mur à l'autre sans se couper
    avant = t;
  });
}
