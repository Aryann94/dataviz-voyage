// ===== La suite : le pays choisi t'accompagne du quiz au globe, puis au budget =====
// Un seul bouton pour tout le site, à côté du bouton son. Chaque page dit où il mène ; il se range quand on la quitte.
// Le pays est écrit dans l'adresse (passeports.html?pays=JPN) : il reste après un F5, et le bouton Précédent le retrouve.
// Par le menu aussi, ces pages s'ouvrent sur le pays du quiz : voir designer() dans navigation.js.
import { continuer } from './continuer.js';

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROULE = { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' };      // autre pays : le bouton reste là, ses textes montent et sa largeur suit

const VERS = {
  passeports: { page: 'passeports.html', texte: 'Faut-il un visa\u00A0?' },
  budget:     { page: 'budget.html',     texte: 'Combien ça\u00A0coûte\u00A0?' },
};
const PASSEPORT = 'FRA';                                          // le passeport de départ : pour la France, pas de visa à regarder, on va droit au budget

// Où mène un pays : { href, texte, nom }
export const versPasseports = (iso3, nom) => (iso3 === PASSEPORT ? versBudget(iso3, nom) : lien('passeports', iso3, nom));
export const versBudget = (iso3, nom) => lien('budget', iso3, nom);
// Un pays sans prix : le bouton reste, et mène aux n pays qui en ont
export const sansPrix = n => ({ href: VERS.budget.page, texte: `Voir les ${n}\u00A0budgets`, nom: 'Pas de prix pour ce pays' });
const lien = (cle, iso3, nom) => ({ href: `${VERS[cle].page}?pays=${iso3}`, texte: VERS[cle].texte, nom });

const FLECHE = '<span class="fleche fleche--droite" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M2 8h11M8.5 3.5 13 8l-4.5 4.5"/></svg></span>';
// Le même lien, posé dans la page
export function creerLien({ href, texte, nom }, classe = '') {
  const a = Object.assign(document.createElement('a'), { className: `btn ${classe}`, href });
  a.setAttribute('aria-label', `${texte} ${nom}`); a.title = nom;
  a.append(texte); a.insertAdjacentHTML('beforeend', FLECHE);
  return a;
}

// ----- Le bouton flottant : une touche de la taille du bouton son, avec le nom du pays sur une étiquette au-dessus -----
const boite = Object.assign(document.createElement('div'), { className: 'suite' });
boite.innerHTML = `<a class="btn btn--suite"><span class="suite-pays"><span></span></span><span class="suite-texte"><span></span></span>${FLECHE}<i></i></a>`;
document.body.append(boite);
const bouton = boite.firstChild, etiquette = bouton.firstChild, nomPays = etiquette.firstChild, question = etiquette.nextSibling.firstChild;
const offres = new Map();                                         // page → son lien, ou null

function montrer() {
  const offre = [...offres].find(([page]) => !page.hidden && !page.inert)?.[1] ?? null;
  if (offre && bouton.getAttribute('href') + nomPays.textContent !== offre.href + offre.nom) {
    const cases = [etiquette, bouton], avant = cases.map(e => e.offsetWidth), change = [offre.nom !== nomPays.textContent && nomPays, offre.texte !== question.textContent && question].filter(Boolean);
    bouton.href = offre.href; nomPays.textContent = offre.nom; question.textContent = offre.texte;
    if (!calme && boite.classList.contains('vue')) {
      for (const e of change) e.animate([{ transform: 'translateY(34px)' }, { transform: 'none' }], ROULE);
      cases.forEach((e, i) => { if (e.offsetWidth !== avant[i]) e.animate([{ width: `${avant[i]}px` }, { width: `${e.offsetWidth}px` }], ROULE); });
    }
  }
  boite.classList.toggle('vue', !!offre);
}
// offre : versPasseports(…), versBudget(…) ou null pour ranger le bouton
export function proposer(page, offre) {
  if (!offres.has(page)) for (const moment of ['page:sortie', 'page:prete']) page.addEventListener(moment, montrer);
  else if (offres.get(page)?.href === offre?.href) return;
  offres.set(page, offre);
  montrer();
}

// Sur une page qui tient dans l'écran, défiler vers le bas remplit le bouton puis y mène. Au doigt, le même geste tourne déjà le globe
export function mener(page) {
  const suite = continuer({ lien: bouton, doigt: false, prudent: () => true, enBas: () => !page.hidden && !page.inert && boite.classList.contains('vue') && boite.offsetWidth > 0 });
  window.gsap?.ticker.add((_, ms) => { if (!page.hidden) suite.avancer(ms / 1000); });
}

// ----- Le pays dans l'adresse -----
export const paysDemande = () => new URLSearchParams(location.search).get('pays');
export function noterPays(page, iso3) {
  if (page.hidden || page.inert) return;                          // une page cachée ne touche pas à l'adresse
  const url = new URL(location.href);
  if (iso3) url.searchParams.set('pays', iso3); else url.searchParams.delete('pays');
  if (url.href !== location.href) history.replaceState(null, '', url);
}
