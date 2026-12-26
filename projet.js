// ===== Page Projet : les titres en relief, le chargement de la scène et les photos =====
// Tout le texte est dans projet.html : sans ce script, la page se lit quand même.
import { creerRelief } from './relief.js';
import { animer } from './projet-mouvement.js';
import { creerCiel } from './projet-ciel.js';
import { creerPied } from './pied.js';
import { defilement } from './quiz-mouvement.js';

const page = document.querySelector('.page-projet'), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const enRelief = e => { const { id } = e, r = creerRelief(e.localName, e.textContent, { vivant: !calme && !!window.gsap, tard: true, ...(id && { id }) }); e.replaceWith(r); };
page.querySelectorAll('.projet :is(h1, h2:not(.pj-dit))').forEach(enRelief);

// ----- Ce qui se lit dans les fichiers du site. D3 arrive après, la page ne l'attend pas -----
const lire = import('d3');
const lus = new Map(), csv = f => lus.get(f) ?? lus.set(f, lire.then(d3 => d3.csv(f))).get(f);      // chaque fichier n'est lu qu'une fois

// ----- Les photos : une galerie, et la liste complète avec chaque auteur, sa licence et un lien vers l'original -----
async function photos(section) {
  const [pays, quiz, liste, questions] = await Promise.all([csv('data/photos_pays.csv'), csv('data/quiz_photos.csv'), csv('data/pays_liste.csv'), fetch('data/quiz_questions.json').then(r => r.json())]);
  const noms = new Map(liste.map(p => [p.iso3, p.nom_fr])), licence = p => p.licence.replace('Public domain', 'domaine public');
  const titre = p => (questions.questions ?? questions).find(q => q.id === p.question)?.options[p.option]?.titre ?? 'Question du quiz';
  const duPays = pays.map(p => ({ image: p.image, nom: noms.get(p.iso3), lieu: p.lieu, auteur: p.auteur, licence: licence(p), page: p.page, cadrage: (+p.cadrage || 50) / 100 }));
  const duQuiz = quiz.map(p => ({ image: p.image, nom: titre(p), lieu: 'Une réponse du quiz', auteur: p.auteur, licence: licence(p), page: p.page, cadrage: 0.5, large: true }));
  section.querySelector('.pj-photos').replaceChildren(...[...duPays, ...duQuiz].map(p => {
    const li = document.createElement('li'), a = Object.assign(document.createElement('a'), { href: p.page, target: '_blank', rel: 'noopener' });
    const img = Object.assign(new Image(), { loading: 'lazy', decoding: 'async', alt: '', width: 480, height: 640, src: `img/photos/${p.image}-affiche.avif` });
    const nom = document.createElement('b'), qui = document.createElement('span');
    nom.textContent = p.nom; qui.textContent = `${p.auteur}, ${p.licence}`;
    a.append(img, nom, qui); li.append(a);
    return li;
  }));
  if (calme) return;
  // Une photo large toutes les quatre photos de pays, à peu près
  const melange = duPays.flatMap((p, i) => { const k = Math.floor((i + 1) * duQuiz.length / duPays.length); return k > Math.floor(i * duQuiz.length / duPays.length) ? [p, duQuiz[k - 1]] : [p]; });
  const zone = section.querySelector('.pj-galerie'), liste52 = section.querySelector('.pj-liste'), montrer = oui => { zone.hidden = !oui; liste52.hidden = oui; };      // la galerie donne déjà chaque auteur : la liste ne sert que sans elle
  zone.addEventListener('galerie:coupee', () => montrer(false));
  montrer(true);
  const { creerGalerie } = await import('./projet-galerie.js').catch(e => { sinon(e); return {}; });
  if (!await creerGalerie?.(zone, melange)) montrer(false);
}
const sinon = e => console.warn('Page Projet :', e);                // réseau coupé : le texte et les liens vers les CSV restent

// La valise de la présentation, puis le panneau de la partie technique et les données, sur le même mur. Tant qu'elle se prépare, la page garde sa place, et la transition l'attend (data-attendre). Si elle échoue, ses textes se lisent sans elle
async function presenter() {
  try {
    const [{ creerPresentation }, { creerSuite }] = await Promise.all([import('./projet-valise.js'), import('./projet-donnees.js')]), json = f => lus.get(f) ?? lus.set(f, fetch(f).then(r => { if (!r.ok) throw new Error(`${f} : ${r.status}`); return r.json(); })).get(f);
    await creerPresentation(page, { lire: { csv, json }, souffler: window.Pages?.souffleur(page), suite: creerSuite });
  } catch (e) { sinon(e); }
  delete page.dataset.attendre;
}

// Une adresse avec #donnees : la page grandit pendant qu'elle se remplit, donc on s'y replace à la fin, sauf si la personne a déjà bougé
let bouge = false;
for (const geste of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(geste, () => { bouge = true; }, { once: true, passive: true });
const ancre = [...page.querySelectorAll('[id]')].find(p => `#${p.id}` === location.hash);
Promise.all([
  presenter(),
  document.fonts.ready,
]).then(() => { if (ancre && !bouge && !page.hidden && !page.inert) ancre.scrollIntoView({ behavior: 'auto' }); });

{ const main = page.querySelector('.projet'); creerPied({ page, piste: main, leve: main, hauteur: () => innerHeight, suivante: ['index.html', 'Accueil'], remonter: () => defilement.vers(0), bas: () => scrollTo(0, document.documentElement.scrollHeight) }); }

// Les photos sont en bas : elles attendent qu'on s'en approche
creerCiel(page);
animer(page);
const guetteur = new IntersectionObserver(([e]) => { if (e.isIntersecting) { guetteur.disconnect(); photos(e.target).catch(sinon); } }, { rootMargin: '150% 0px' });
guetteur.observe(page.querySelector('#photos'));
