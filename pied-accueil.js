// ===== Le pied de page de l'accueil : l'écran du casque se soulève et le découvre (pied.js) =====
import { creerPied } from './pied.js';

const page = document.querySelector('.page-accueil'), hero = page.querySelector('.hero');
const pied = creerPied({
  page, piste: page.querySelector('.hero-track'), leve: hero, hauteur: () => hero.offsetHeight,
  suivante: ['destinations.html', 'Pays'],
  remonter: () => window.Scroll?.remonter?.() ?? scrollTo(0, 0),
  bas: () => window.Scroll?.bas?.(),
  auTrajet: p => { if (window.Scroll) Scroll.leve = p; },      // le casque se retire : la scène rend ses aigus à la musique
});
// Au clavier, revenir dans la scène la remet en place
hero.addEventListener('focusin', e => { if (pied.decouvert > 0.02 && e.target.matches(':focus-visible')) window.Scroll?.dive?.(); });
