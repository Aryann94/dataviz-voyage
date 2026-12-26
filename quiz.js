// ===== Quiz « Quel pays pour toi ? » : le départ, les questions, l'arrivée et le résultat =====
import * as d3 from 'd3';
import {
  CRITERES, LIBELLES, SEUIL_EXPRIME, classer, coderParcours, construireFaits, etat, leSaviezVous, lireParcours,
} from './quiz-moteur.js';
import { creerDecor } from './quiz-decor.js';
import {
  defilement, fermerBloc, fermerRelief, fermerTexte, insecable, ouvrirBloc, ouvrirRelief, ouvrirTexte, rendre, scenesResultat, vivant,
} from './quiz-mouvement.js';
import { creerCourant } from './quiz-courant.js';
import { creerEncre } from './quiz-encre.js';
import { creerRoue } from './quiz-roue.js';
import { creerRelief } from './relief.js';
import { creerPied } from './pied.js';
import { creerLien, proposer, versPasseports } from './suite.js';

const racine = document.getElementById('quiz');
const page = racine.closest('.page');
const calme = !vivant;
const survolable = matchMedia('(hover: hover) and (pointer: fine)').matches;
const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const prixFmt = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

// ----- Réglages -----
const CRANS = [['Ignoré', 0], ['Moins', 0.5], ['Normal', 1], ['Plus', 1.5], ['Bien plus', 2]];   // mode « Et si… »
const PREMIERS = 10;              // pays affichés avant « Voir les 41 pays »
const SITES_VUS = 6;              // sites affichés avant « Voir les autres »
const ROULEAU = 3.6;              // secondes : le classement défile jusqu'au premier

const D = {};                     // données chargées
let decor = null, courant = null;  // courant : null sans WebGL 2 ou en mouvement réduit
let ancre = '';                   // partie « #r=… » de l'écran affiché
let occupe = false;               // une question à la fois
let animations = [];
let scenes = null;                // les scènes au défilement de la page de résultat
let pied = null;                  // le pied de page, sous le résultat
// Le dernier quiz terminé dans ce navigateur : en revenant sur la page, on retrouve son résultat. Un lien partagé n'y touche pas
const memoire = {
  lire() { try { return JSON.parse(localStorage.getItem('quiz-fait')); } catch (e) { return null; } },      // navigation privée : rien n'est retenu
  garder(iso3, reponses) { try { localStorage.setItem('quiz-fait', JSON.stringify({ iso3, reponses: coderParcours(reponses) })); } catch (e) {} },
  oublier() { try { localStorage.removeItem('quiz-fait'); } catch (e) {} },
};
let montre = null;                // le pays dont parle la page de résultat : le bouton flottant y mène

// Le quiz reste en mémoire quand on visite une autre page : caché, il ne touche ni à l'adresse ni au défilement
const enRetrait = () => page.hidden || page.inert;
function adresse(fin) {
  ancre = fin;
  const url = new URL(`destinations.html${fin}`, document.baseURI).href;
  if (enRetrait()) page.dataset.adresse = url; else history.replaceState(null, '', url);
}

// Crée un élément. Le texte passe toujours par textContent : aucune donnée n'est lue comme du HTML.
function h(balise, proprietes = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(proprietes)) {
    if (valeur === undefined || valeur === null || valeur === false) continue;
    if (cle === 'class') e.className = valeur;
    else if (cle === 'text') e.textContent = insecable(valeur);
    else if (cle.startsWith('on')) e.addEventListener(cle.slice(2), valeur);
    else e.setAttribute(cle, valeur === true ? '' : valeur);
  }
  e.append(...enfants.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}

const vitre = v => { if (!enRetrait()) window.Sound?.vitre?.(v); };      // la musique s'étouffe derrière une vitre : 0 dehors, 1 tout au fond
// Le premier écran a déjà son bouton : le flottant arrive quand on descend, et laisse la place au pied de page
function suivrePays() {
  if (!enRetrait()) proposer(page, montre && scrollY > innerHeight * 0.6 && !(pied?.decouvert > 0.05) ? versPasseports(montre.iso3, montre.nom) : null);
}
function ecran(nom, ...contenu) {
  if (nom !== 'resultat') { montre = null; suivrePays(); }
  if (nom !== 'depart') { roue?.arreter(); roue = null; }
  animations.forEach(a => a.kill());
  animations = [];
  scenes?.fin();
  scenes = null;
  page.classList.remove('suite-attend', 'pied-attend');
  page.dataset.ecran = nom;
  racine.replaceChildren(...contenu.filter(Boolean));
  if (enRetrait()) page.dataset.y = 0; else scrollTo({ top: 0, behavior: 'instant' });      // un nouvel écran se montre du haut, même préparé pendant qu'on est ailleurs
  vitre(0);
}
const anime = (cible, valeurs) => { if (!calme) animations.push(gsap.from(cible, valeurs)); };

const relief = (balise, texte, options = {}) => creerRelief(balise, texte, { ...options, vivant: survolable && !calme });
// Le nom du pays prend toute la largeur, sur une ou deux lignes
function ajuster(titre) {
  const boite = titre.closest('.pays-fixe');
  if (!boite?.clientWidth) return;
  const place = boite.clientWidth - 2 * parseFloat(getComputedStyle(boite).paddingLeft);
  titre.style.fontSize = '100px';
  const mots = [...titre.children].map(m => m.getBoundingClientRect().width), espace = 26;
  const ligne = mots.reduce((s, m) => s + m + espace, -espace);
  let large = ligne, lignes = 1;
  if (mots.length > 1 && ligne > 900) {
    lignes = 2;
    large = Math.min(...mots.slice(1).map((_, i) => Math.max(
      mots.slice(0, i + 1).reduce((s, m) => s + m + espace, -espace), mots.slice(i + 1).reduce((s, m) => s + m + espace, -espace))));
  }
  const taille = Math.min(100 * place * 0.94 / large, innerHeight * (lignes === 1 ? 0.3 : 0.18), 300);
  titre.style.fontSize = `${taille}px`;
  titre.style.maxWidth = `${(large + espace) * taille / 100}px`;
}
// La photo prend la place laissée par le texte. Sur un écran trop bas, la page reste simple : pas de scène collée.
function cadrerPays() {
  const fixe = racine.querySelector('.pays-fixe');
  if (!fixe) return;
  const tete = fixe.parentElement, titre = fixe.querySelector('.pays-titre'), bas = fixe.querySelector('.pays-bas');
  tete.classList.toggle('anime', !calme);
  ajuster(titre);
  const style = getComputedStyle(titre), dock = parseFloat(style.getPropertyValue('--dock-h')) || 0;
  const pris = bas.offsetHeight + parseFloat(style.fontSize) * (innerWidth > 760 ? 0.55 : 0.3) + (innerWidth > 760 ? 0 : 20);
  tete.classList.toggle('anime', !calme && innerHeight - pris - 32 - dock - (innerWidth > 760 ? 80 : 24) > innerHeight * 0.3);
  fixe.style.setProperty('--pris', `${Math.round(pris)}px`);
}
const fleche = (sens = 'droite') => {
  const e = h('span', { class: `fleche fleche--${sens}`, 'aria-hidden': 'true' });
  e.innerHTML = '<svg viewBox="0 0 16 16"><path d="M2 8h11M8.5 3.5 13 8l-4.5 4.5"/></svg>';
  return e;
};

async function charger() {
  const [scores, pays, sites, banque, photos, vues, terre] = await Promise.all([
    d3.csv('data/scores.csv'), d3.csv('data/pays.csv'), d3.csv('data/unesco_sites.csv'),
    d3.json('data/quiz_questions.json'), d3.csv('data/quiz_photos.csv'), d3.csv('data/photos_pays.csv'),
    d3.json('img/quiz/terre.json'),
  ]);
  D.questions = banque.questions;
  D.nombre = banque.nombre_questions;
  D.brut = new Map(pays.map(p => [p.iso3, p]));
  D.pays = scores.map(s => ({
    iso3: s.iso3, nom: D.brut.get(s.iso3).nom_fr, distance: +s.distance_paris_km,
    scores: CRITERES.map(c => +s[`score_${c}`]),
  }));
  D.faits = construireFaits(pays, scores, sites);
  D.sites = d3.group(sites, s => s.iso3);
  D.terre = terre;
  D.vues = new Map(vues.map(v => [v.iso3, v]));
  D.photos = new Map(photos.map(p => [`${p.question}:${p.option}`, p]));
}

// ----- L'avancée : une touche glisse le long d'un rail, comme les curseurs de la console -----
// L'élément reste en place d'une question à l'autre, sinon le navigateur coupe son mouvement.
const avancee = (() => {
  const chiffre = h('b'), touche = h('span', { class: 'avancee-touche' }, chiffre);
  const element = h('div', { class: 'avancee', role: 'progressbar', 'aria-label': 'Avancée du quiz', 'aria-valuemin': 1 },
    h('div', { class: 'avancee-rail', 'aria-hidden': 'true' }, h('i', { class: 'avancee-fait' }), touche));
  const retour = h('button', { class: 'btn recul', type: 'button', 'aria-label': 'Question précédente' }, fleche('gauche'));
  let vu = 0;
  return {
    element: h('div', { class: 'fil' }, element, retour),
    retour,
    aller(n) {
      retour.setAttribute('aria-label', n > 1 ? 'Question précédente' : 'Revenir au départ');
      element.setAttribute('aria-valuemax', D.nombre);
      element.setAttribute('aria-valuenow', n);
      element.setAttribute('aria-valuetext', `Question ${n} sur ${D.nombre}`);
      element.style.setProperty('--avance', (n - 1) / (D.nombre - 1));
      if (vu && vu !== n && !calme) gsap.fromTo(chiffre, { yPercent: 110 * Math.sign(n - vu) }, { yPercent: 0, duration: 0.5, ease: 'back.out(1.6)', delay: 0.25, onStart: () => { chiffre.textContent = n; } });
      else chiffre.textContent = n;
      vu = n;
    },
  };
})();

// ----- Le départ : en plein jour, avec une roue de 41 cartes. « Commencer » fait tomber la nuit -----
let roue = null;
function accueil(duree = 0) {
  adresse('');
  occupe = false;
  decor.depart(duree);
  const titre = relief('h1', 'Quel pays pour toi ?', { tabindex: '-1' });
  const phrase = h('p', { text: 'Douze questions, un pays parmi 41.' }), bas = h('div', { class: 'depart-bas' },
    h('button', { class: 'btn btn--primary btn--grand', type: 'button', onclick: () => partir() }, 'Commencer', fleche('bas')));
  roue = creerRoue(D.pays, courant?.preparer);
  if (page.hidden) roue.arreter();      // préparée d'avance : elle ne tourne pas derrière une autre page
  ecran('depart', h('section', { class: 'depart' }, h('div', { class: 'depart-titre' }, titre, phrase), bas, roue.element));
  if (page.hidden) return;
  arriver();
}
function arriver() {
  if (calme || page.dataset.ecran !== 'depart') return;
  const q1 = D.questions[etat(D.questions, D.pays, [], D.nombre).suivante];
  preparerQuestion(q1);
  animations.push(gsap.delayedCall(1.6, () => {                      // une fois l'arrivée jouée
    if (q1.type === 'duel' && !courant) racine.append(chauffer('choix', q1.options.map((_, i) => preparerAffiche(D.photos.get(`${q1.id}:${i}`)))));
  }));
  ouvrirRelief(racine.querySelector('.relief'), { delai: 0.1 });
  ouvrirTexte(racine.querySelector('.depart-titre p'), { delai: 0.55 });
  ouvrirBloc(racine.querySelector('.depart-bas .btn'), { delai: 0.8 });
  animations.push(gsap.delayedCall(0.45, () => roue?.sortir()));
}
async function partir() {
  if (occupe) return;
  occupe = true;
  window.Sound?.whoosh(undefined, 0.15);
  avancee.aller(1);
  decor.question(1);
  if (!calme) {
    await Promise.all([
      fermerRelief(racine.querySelector('.relief')),
      ...fermerTexte(racine.querySelector('.depart-titre p')), ...fermerBloc(racine.querySelector('.depart-bas .btn'), { delai: 0.1 }), roue.coucher(),
    ].map(t => t.then()));
  }
  poser([]);
}

// ----- Les questions -----
// Une photo est téléchargée et décodée avant d'être montrée, sinon la chute s'arrête 0,15 s le temps de la lire
// Chaque photo existe en deux largeurs ; le navigateur prend celle qui convient à l'écran
const prets = new Map();
function preparerPhoto(p) {
  if (!prets.has(p.image)) {
    const image = Object.assign(new Image(+p.largeur, +p.hauteur), { decoding: 'sync', draggable: false, sizes: 'max(100vw, 170vh)',
      srcset: `img/photos/${p.image}-1280.avif 1280w, img/photos/${p.image}-2560.avif ${p.largeur}w`, src: `img/photos/${p.image}-2560.avif` });
    image.decode?.().catch(() => {});
    if (p.cadrage) image.style.objectPosition = `${p.cadrage}% 50%`;
    prets.set(p.image, image);
  }
  return prets.get(p.image);
}
// Les duels montrent une affiche dessinée d'après la photo (scripts/build_affiches.py). La vraie photo est gardée pour le pays trouvé
function preparerAffiche(p) {
  const cle = `${p.image}-affiche`, adresse = `img/photos/${cle}.avif`;
  if (!prets.has(cle)) {
    const image = Object.assign(new Image(1600, 1067), { decoding: 'sync', draggable: false, src: adresse });
    if (courant) courant.preparer(adresse); else image.decode?.().catch(() => {});
    prets.set(cle, image);
  }
  return prets.get(cle);
}
function preparerQuestion(q) {
  if (q.type === 'duel') q.options.forEach((_, i) => preparerAffiche(D.photos.get(`${q.id}:${i}`)));
}
// Affichées une première fois presque transparentes : la carte graphique fait son travail ici, pas en pleine chute
function chauffer(classe, images) {
  if (calme || !images.length) return null;
  return h('div', { class: `chauffe ${classe}`, 'aria-hidden': 'true' }, images.map(i => (classe === 'choix' ? h('div', { class: 'photo-choix' }, h('span', { class: 'fenetre' }, i)) : h('div', { class: 'pays-photo' }, i))));
}
function prechargerSuite(reponses, q, indice) {   // les questions possibles après celle-ci
  if (reponses.length + 1 >= D.nombre) return;
  q.options.forEach((_, o) => {
    const { suivante } = etat(D.questions, D.pays, [...reponses, { q: indice, o }], D.nombre);
    preparerQuestion(D.questions[suivante]);
  });
}

function poser(reponses, sens = 1) {
  const { suivante } = etat(D.questions, D.pays, reponses, D.nombre);
  const q = D.questions[suivante], numero = reponses.length + 1, duel = q.type === 'duel';
  const photos = q.options.map((_, i) => (duel ? D.photos.get(`${q.id}:${i}`) : null));
  const titre = h('h1', { id: 'titre-question', tabindex: '-1', text: q.question });
  const choisir = (i, bouton) => {
    if (occupe) return;
    occupe = true;
    bouton.classList.add('choisi');
    encre?.choisir(bouton);
    const suite = [...reponses, { q: suivante, o: i }];
    if (suite.length === D.nombre) { quitter(bouton, 1).then(() => revelation(suite)); window.Sound?.whoosh(undefined, 0.15); return; }
    window.Sound?.whoosh(0.3, 0.15);
    decor.question(numero + 1);
    avancee.aller(numero + 1);
    quitter(bouton, 1).then(() => poser(suite));
  };
  const cartes = q.options.map((o, i) => {
    const encre = !duel && h('span', { class: 'touche-encre', 'aria-hidden': 'true' }, h('span', { class: 'choix-texte' }, h('strong', { text: o.titre })));
    const bouton = h('button', { class: duel ? 'photo-choix' : 'touche-choix', type: 'button', onclick: () => choisir(i, bouton) },
      duel ? h('span', { class: 'fenetre' }, Object.assign(preparerAffiche(photos[i]), { alt: photos[i].description })) : encre,
      h('span', { class: 'choix-texte' }, h('strong', { text: o.titre })));
    return bouton;
  });
  const choix = h('div', { class: `choix ${duel ? 'choix--photos' : 'choix--touches'} souris-immobile`, style: `--n:${q.options.length}` }, cartes);
  const encre = survolable || !duel ? creerEncre(choix, cartes, { calme }) : null;
  choix.addEventListener('pointermove', ev => { choix.classList.remove('souris-immobile'); encre?.reveiller(ev); }, { once: true });   // la carte restée sous la souris n'a pas l'air déjà choisie
  const retour = () => {
    if (occupe) return;
    occupe = true;
    if (!reponses.length) { quitter(null, -1).then(() => accueil(1.15)); return; }
    decor.question(numero - 1, -1);
    avancee.aller(numero - 1);
    quitter(null, -1).then(() => poser(reponses.slice(0, -1), -1));
  };
  ecran('question', h('section', { class: 'question', 'aria-labelledby': 'titre-question' },
    titre,
    choix));
  avancee.retour.onclick = retour;
  ouvrirTexte(titre, { sens, duree: 0.95, ease: 'pose' });
  ouvrirBloc(cartes, { sens, delai: 0.06, duree: 1, ecart: 0.07, ease: 'pose' });
  occupe = false;
  titre.focus({ preventScroll: true });
  prechargerSuite(reponses, q, suivante);
}
// On tombe : la question passe au-dessus de nous. La carte choisie part en dernier.
function quitter(choisie, sens) {
  if (calme) return Promise.resolve();
  const autres = [...racine.querySelectorAll('.choix > *')].filter(e => e !== choisie);
  return Promise.all([
    ...fermerTexte(racine.querySelector('.question > h1'), { sens, duree: 0.36 }),
    ...fermerBloc(autres, { sens, duree: 0.38 }),
    ...(choisie ? fermerBloc(choisie, { sens, duree: 0.38, delai: 0.12 }) : []),
  ].map(t => t.then()));
}
document.addEventListener('keydown', ev => {                       // 1 à 4 : répondre au clavier. Une touche gardée enfoncée ne répond qu'une fois
  if (ev.repeat || enRetrait() || page.dataset.ecran !== 'question' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  racine.querySelectorAll('.choix > button')[+(/^(?:Digit|Numpad)([1-4])$/.exec(ev.code)?.[1] ?? 0) - 1]?.click();
});

// ----- L'arrivée : le classement défile du dernier au premier -----
function revelation(reponses) {
  const { classement } = etat(D.questions, D.pays, reponses, D.nombre), gagnant = classement[0].pays.iso3;
  memoire.garder(gagnant, reponses);
  if (calme) return resultat(reponses);
  const ordre = [...classement].reverse();
  const lignes = ordre.map((l, i) => h('li', {}, h('b', { text: classement.length - i }), h('span', { text: l.pays.nom })));
  const liste = h('ol', { 'aria-hidden': 'true' }, lignes);
  ecran('arrivee', h('section', { class: 'rouleau', 'aria-label': 'Classement en cours' }, h('div', { class: 'rouleau-fenetre' }, liste),
    h('button', { class: 'btn btn--petit', type: 'button', text: 'Passer', onclick: () => resultat(reponses) })), chauffer('pays', [preparerPhoto(D.vues.get(gagnant))]));
  decor.arrivee(gagnant, ROULEAU);
  const pas = lignes[0].offsetHeight;
  let vu = -1;
  animations.push(gsap.timeline({ onComplete: () => resultat(reponses, true) })
    .fromTo(liste, { y: pas }, { y: -pas * (lignes.length - 1), duration: ROULEAU, ease: 'power2.inOut', onUpdate() {
      const rang = -gsap.getProperty(liste, 'y') / pas, i = Math.round(rang);
      vitre(rang / (lignes.length - 1));                                // la musique s'étouffe à mesure que le premier approche
      if (i === vu || !lignes[i]) return;
      lignes[vu]?.classList.remove('au-centre');
      lignes[i].classList.add('au-centre');
      decor.allumer(ordre[i].pays.iso3);                              // le pays nommé s'allume sur le globe
      window.Sound?.cran?.(i / (lignes.length - 1));                    // de plus en plus aigu en montant vers le premier
      vu = i;
    } })
    .to(lignes.slice(0, -1), { opacity: 0, duration: 0.25 }, '-=.2'));                  // le premier est posé : sa page s'ouvre tout de suite, par-dessus la Terre
}

// ----- Radar : créé une fois, puis il se déforme d'un pays à l'autre -----
function creerRadar(prof, surAxe) {
  const W = 560, H = 500, cx = W / 2, cy = H / 2, R = 176;
  const angle = i => -Math.PI / 2 + i * Math.PI / 3;
  const point = (i, v) => [cx + R * v / 100 * Math.cos(angle(i)), cy + R * v / 100 * Math.sin(angle(i))];
  const chemin = v => v.map((x, i) => point(i, x).map(n => n.toFixed(2)).join(',')).join(' ');
  const exprime = prof.map(p => p.importance >= SEUIL_EXPRIME);
  const toi = prof.map((p, i) => (exprime[i] ? p.valeur : 50));
  const zone = h('div', { class: 'radar' });
  const svg = d3.select(zone).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'group');
  for (const n of [100, 75, 50, 25]) svg.append('polygon').attr('class', `radar-grille${n === 100 ? ' radar-fond' : ''}`).attr('points', chemin(CRITERES.map(() => n)));
  CRITERES.forEach((_, i) => {
    const [x, y] = point(i, 100);
    svg.append('line').attr('class', `radar-rayon${exprime[i] ? '' : ' sans-avis'}`).attr('x1', cx).attr('y1', cy).attr('x2', x).attr('y2', y);
  });
  const formePays = svg.append('polygon').attr('class', 'serie-pays'), formeToi = svg.append('polygon').attr('class', 'serie-toi');
  const losange = d3.symbol().type(d3.symbolDiamond).size(130)();
  const pointsPays = CRITERES.map(() => svg.append('path').attr('class', 'point-pays').attr('d', losange));
  const pointsToi = CRITERES.map((_, i) => svg.append('circle').attr('class', `point-toi${exprime[i] ? '' : ' sans-avis'}`).attr('r', 6));
  const axes = CRITERES.map((c, i) => {
    const x = cx + (R + 46) * Math.cos(angle(i)), y = cy + (R + 34) * Math.sin(angle(i));
    const axe = svg.append('g').attr('class', `radar-axe${exprime[i] ? '' : ' sans-avis'}`).attr('role', 'button').attr('tabindex', 0)
      .on('click', () => surAxe(i))
      .on('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); surAxe(i); } });
    axe.append('rect').attr('x', x - 50).attr('y', y - 20).attr('width', 100).attr('height', 40).attr('rx', 8);
    axe.append('text').attr('x', x).attr('y', y + 1).text(LIBELLES[c]);
    return axe;
  });
  const vu = { toi: toi.map(() => 0), pays: toi.map(() => 0) };
  const dessiner = () => {
    formeToi.attr('points', chemin(vu.toi)); formePays.attr('points', chemin(vu.pays));
    vu.toi.forEach((v, i) => { const [x, y] = point(i, v); pointsToi[i].attr('cx', x).attr('cy', y); });
    vu.pays.forEach((v, i) => pointsPays[i].attr('transform', `translate(${point(i, v)})`));
  };
  let but = { toi, pays: toi.map(() => 0) }, ouvert = false;
  const aller = duree => {
    if (!ouvert) return;
    if (calme) { vu.toi = [...but.toi]; vu.pays = [...but.pays]; dessiner(); return; }
    ['toi', 'pays'].forEach(k => gsap.to(vu[k], { ...but[k], duration: duree, ease: k === 'toi' ? 'back.out(1.4)' : 'expo.out', overwrite: true, onUpdate: dessiner }));
  };
  dessiner();
  new IntersectionObserver((liste, o) => { if (liste.at(-1).isIntersecting) { ouvert = true; aller(1.1); o.disconnect(); } }, { threshold: 0.4 }).observe(zone);
  return {
    zone,
    montrer(ligne, axe) {
      but = { toi, pays: ligne.pays.scores };
      svg.attr('aria-label', `Radar : ton profil comparé à ${ligne.pays.nom}. Choisis un critère pour voir le détail.`);
      axes.forEach((a, i) => a.classed('actif', i === axe).attr('aria-pressed', i === axe)
        .attr('aria-label', `${LIBELLES[CRITERES[i]]} : toi ${exprime[i] ? entier.format(toi[i]) : 'sans avis'}, ${ligne.pays.nom} ${entier.format(ligne.pays.scores[i])}`));
      aller(0.7);
    },
  };
}
const marque = qui => {
  const e = h('span', { class: `marque marque--${qui}`, 'aria-hidden': 'true' });
  e.innerHTML = `<svg viewBox="-8 -8 16 16">${qui === 'toi' ? '<circle r="6"/>' : '<path d="M0-7.5 7.5 0 0 7.5-7.5 0Z"/>'}</svg>`;
  return e;
};

// ----- « Pourquoi ce pays ? » : les faits derrière chaque note -----
function listeSites(iso3, categories) {
  const sites = (D.sites.get(iso3) || []).filter(s => categories.includes(s.categorie))
    .sort((a, b) => +a.annee_inscription - +b.annee_inscription || a.nom_fr.localeCompare(b.nom_fr, 'fr'));
  if (!sites.length) return h('p', { class: 'discret', text: 'Aucun site de cette catégorie dans nos données.' });
  const lignes = sites.map((s, i) => h('li', { hidden: i >= SITES_VUS }, h('a', { href: s.lien_unesco, target: '_blank', rel: 'noopener', text: s.nom_fr }), ` ${s.annee_inscription}`));
  const suite = sites.length > SITES_VUS && h('button', { class: 'lien', type: 'button', text: sites.length === SITES_VUS + 1 ? 'Voir le dernier' : `Voir les ${sites.length - SITES_VUS} autres` });
  if (suite) suite.addEventListener('click', () => { lignes.forEach(l => { l.hidden = false; }); lignes[SITES_VUS].querySelector('a').focus(); suite.remove(); });
  return h('div', { class: 'sites' }, h('ul', {}, lignes), suite,
    h('p', { class: 'discret', text: 'Les noms viennent de Wikidata et de Wikipédia. Les intitulés officiels peuvent être différents.' }));
}

function detailsCritere(a, ligne) {
  const p = D.brut.get(ligne.pays.iso3);
  const n = c => +p[c];
  const puces = textes => h('ul', {}, textes.map(t => h('li', { text: t })));
  switch (CRITERES[a]) {
    case 'culture':
      return [puces([`${n('unesco_culturel') + n('unesco_mixte')} sites culturels ou mixtes au patrimoine mondial.`]), listeSites(p.iso3, ['culturel', 'mixte'])];
    case 'nature':
      return [puces([
        `${decimal.format(n('foret_pct'))} % des terres couvertes de forêt (${p.annee_foret}).`,
        `${decimal.format(n('densite_hab_km2'))} habitants par km² (${p.annee_densite}).`,
        `${decimal.format(n('zones_protegees_pct'))} % des terres protégées (${p.annee_zones_protegees}).`,
        `${n('unesco_naturel') + n('unesco_mixte')} sites naturels ou mixtes au patrimoine mondial.`,
      ]), listeSites(p.iso3, ['naturel', 'mixte'])];
    case 'villes':
      return [puces([p.annee_pop_villes_1m
        ? `${decimal.format(n('pop_villes_1m_pct'))} % de la population vit dans une agglomération de plus d'un million d'habitants (${p.annee_pop_villes_1m}).`
        : 'Le pays n\'apparaît pas dans la série des agglomérations de plus d\'un million d\'habitants : la valeur retenue est 0 %.'])];
    case 'prix': {
      const i = n('niveau_prix'), diff = Math.round(Math.abs(1 - i) * 100);
      return [puces([`Indice du niveau des prix : ${prixFmt.format(i)} (États-Unis = 1, ${p.annee_niveau_prix}).`,
        diff ? `Les prix y sont environ ${diff} % plus ${i < 1 ? 'bas' : 'hauts'} qu'aux États-Unis.` : 'Les prix y sont proches de ceux des États-Unis.'])];
    }
    case 'distance':
      return [puces([ligne.pays.distance ? `${entier.format(ligne.pays.distance)} km à vol d'oiseau entre Paris et ${p.capitale}.` : 'C\'est le point de départ de la mesure : Paris.'])];
    default:
      return [puces(p.sans_littoral === 'true'
        ? ['Pas d\'accès à la mer.']
        : [`${entier.format(n('cotes_km'))} km de côtes.`, `Latitude du centre du pays : ${decimal.format(Math.abs(n('lat_centre')))}° ${n('lat_centre') >= 0 ? 'nord' : 'sud'}.`]),
      h('p', { class: 'discret', text: 'Cette note combine la longueur des côtes et la chaleur selon la latitude. Elle ne dit rien des plages.' })];
  }
}

// ----- Un curseur de la console « Et si… » : souris, doigt et flèches du clavier -----
function creerCurseur(nom, inactif, surChange) {
  let cran = 2;
  const sortie = h('span', { class: 'curseur-valeur', 'aria-hidden': 'true' });
  const piste = h('div', { class: 'curseur-piste', role: 'slider', tabindex: inactif ? null : 0, 'aria-label': `Importance : ${nom}`,
    'aria-orientation': 'vertical', 'aria-valuemin': 0, 'aria-valuemax': CRANS.length - 1, 'aria-disabled': inactif ? 'true' : null },
  CRANS.map(() => h('i', { 'aria-hidden': 'true' })), h('b', { 'aria-hidden': 'true' }));
  const bloc = h('div', { class: `curseur${inactif ? ' inactif' : ''}` }, h('span', { class: 'curseur-nom', 'aria-hidden': 'true', text: nom }), piste, sortie);
  const montrer = () => {
    bloc.style.setProperty('--cran', cran / (CRANS.length - 1));
    sortie.textContent = inactif ? 'Sans avis' : CRANS[cran][0];
    piste.setAttribute('aria-valuenow', cran);
    piste.setAttribute('aria-valuetext', sortie.textContent);
  };
  const regler = n => {
    n = Math.max(0, Math.min(CRANS.length - 1, n));
    if (n === cran || inactif) return;
    cran = n; montrer(); window.Sound?.tic?.(); surChange(CRANS[cran][1]);
  };
  const suivre = ev => {                                              // la touche suit le doigt, le réglage saute de cran en cran
    const r = piste.getBoundingClientRect(), bord = 24;
    const libre = Math.max(0, Math.min(CRANS.length - 1, (1 - (ev.clientY - r.top - bord) / (r.height - 2 * bord)) * (CRANS.length - 1)));
    regler(Math.round(libre));
    bloc.style.setProperty('--cran', libre / (CRANS.length - 1));
  };
  const lacher = () => { piste.classList.remove('tenu'); montrer(); };  // et se range sur son cran
  piste.addEventListener('pointerdown', ev => {
    if (inactif || ev.button) return;
    ev.preventDefault();                                              // sinon le navigateur croit déplacer du texte et coupe le geste suivant
    piste.focus({ preventScroll: true });
    piste.setPointerCapture(ev.pointerId);
    piste.classList.add('tenu');
    suivre(ev);
  });
  piste.addEventListener('pointermove', ev => { if (piste.classList.contains('tenu')) suivre(ev); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => piste.addEventListener(t, lacher));
  piste.addEventListener('keydown', ev => {
    const n = { ArrowUp: cran + 1, ArrowRight: cran + 1, ArrowDown: cran - 1, ArrowLeft: cran - 1, Home: 0, End: CRANS.length - 1 }[ev.key];
    if (n === undefined) return;
    ev.preventDefault(); regler(n);
  });
  montrer();
  return { bloc, piste, inactif, remettre() { cran = 2; montrer(); } };
}

// ----- L'écran de résultat -----
function resultat(reponses, enchaine = false) {
  const { profil: prof, classement: initial } = etat(D.questions, D.pays, reponses, D.nombre);
  adresse(`#r=${coderParcours(reponses)}`);
  occupe = false;
  const retrouve = !['question', 'arrivee'].includes(page.dataset.ecran) && memoire.lire()?.reponses === coderParcours(reponses);      // son résultat d'une visite précédente : de quoi le refaire tout de suite
  const gagnant = initial[0], dernier = initial[initial.length - 1];
  window.Pages?.designer(gagnant.pays.iso3, coderParcours(reponses));      // Passeports et Budget s'ouvriront dessus
  const importances = prof.map(p => p.importance);
  const e = { actif: gagnant.pays.iso3, axe: importances.indexOf(Math.max(...importances)), tri: null, facteurs: CRITERES.map(() => 1), courant: initial, tout: false };
  const nomDe = iso3 => D.brut.get(iso3).nom_fr;

  // 1) L'arrivée : la photo, le nom, le tampon
  const brut = D.brut.get(gagnant.pays.iso3);
  const titre = relief('h1', gagnant.pays.nom, { tabindex: '-1', classe: 'pays-titre' });
  const vue = D.vues.get(gagnant.pays.iso3);
  const photo = Object.assign(preparerPhoto(vue), { alt: vue.description });
  const cadre = h('div', { class: 'pays-photo' }, photo);
  const tampon = h('p', { class: 'tampon' }, h('b', { text: `${entier.format(gagnant.ressemblance)} %` }), 'de ressemblance');
  const texte = h('p', { class: 'pays-texte', text: brut.description });
  const suitePays = h('div', { class: 'pays-suite' },
    h('div', { class: 'pays-actions' },
      h('button', { class: 'btn btn--primary', type: 'button', onclick: () => comparer(gagnant.pays.iso3) }, 'Pourquoi ce pays ?', fleche('bas')),
      creerLien(versPasseports(gagnant.pays.iso3, gagnant.pays.nom))),
    h('button', { class: 'lien', type: 'button', text: `À l'opposé de toi : ${dernier.pays.nom} (${entier.format(dernier.ressemblance)} %)`, onclick: () => comparer(dernier.pays.iso3) }),
    retrouve && h('button', { class: 'lien', type: 'button', text: 'Refaire le quiz', onclick: refaire }));
  const bas = h('div', { class: 'pays-bas' }, texte, suitePays);
  const fixe = h('div', { class: 'pays-fixe' }, h('div', { class: 'pays-scene' }, cadre, tampon, titre), bas);
  const tete = h('section', { class: 'pays' }, fixe);
  bas.addEventListener('focusin', () => { if (scrollY > innerHeight * 0.2) defilement.vers(0); });   // au clavier, le bouton caché par la photo revient

  // 2) Face à face : le radar et les six critères, reliés
  const titreFace = h('h2', { tabindex: '-1' }), sousFace = h('p', { class: 'chapo' });
  const revenir = h('button', { class: 'btn btn--petit', type: 'button', onclick: () => comparer(gagnant.pays.iso3) }, fleche('gauche'), `Revenir : ${gagnant.pays.nom}`);
  const radar = creerRadar(prof, a => ouvrir(a));
  const nomLegende = h('span');
  const criteres = CRITERES.map((c, a) => {
    const exprime = prof[a].importance >= SEUIL_EXPRIME;
    const lien = h('i', { class: 'piste-lien' }), pToi = h('i', { class: 'piste-toi' }, marque('toi')), pPays = h('i', { class: 'piste-pays' }, marque('pays'));
    const valeurs = h('span', { class: 'critere-valeurs' });
    const corps = h('div', { class: 'depliant-corps' });
    const bouton = h('button', { type: 'button', onclick: () => ouvrir(e.axe === a ? -1 : a) },
      h('span', { class: 'critere-nom', text: LIBELLES[c] }), h('span', { class: 'piste', 'aria-hidden': 'true' }, lien, exprime && pToi, pPays), valeurs, h('span', { class: 'plus', 'aria-hidden': 'true' }));
    return { exprime, lien, pToi, pPays, valeurs, corps, bouton, li: h('li', { class: 'critere', style: `--i:${a}` }, bouton, corps) };
  });
  function majFace() {
    const l = e.courant.find(x => x.pays.iso3 === e.actif), rang = e.courant.indexOf(l) + 1;
    rendre(titreFace); rendre(sousFace);                            // au cas où leurs lignes sont encore en mouvement
    titreFace.textContent = insecable(`${l.pays.nom}, face à toi`);
    sousFace.textContent = `${rang === 1 ? '1er' : `${rang}e`} sur ${e.courant.length}, avec ${entier.format(l.ressemblance)} % de ressemblance.`;
    nomLegende.textContent = l.pays.nom;
    montre = l.pays; suivrePays();
    revenir.hidden = e.actif === gagnant.pays.iso3;
    radar.montrer(l, e.axe);
    criteres.forEach((c, a) => {
      const lui = l.pays.scores[a], toi = prof[a].valeur, ouvert = a === e.axe;
      c.pPays.style.left = `${lui}%`;
      c.pToi.style.left = `${toi}%`;
      c.lien.style.left = `${c.exprime ? Math.min(toi, lui) : lui}%`;
      c.lien.style.width = `${c.exprime ? Math.abs(toi - lui) : 0}%`;
      c.valeurs.replaceChildren(h('span', { class: 'v-toi', text: c.exprime ? entier.format(toi) : '–' }), h('span', { class: 'v-pays', text: entier.format(lui) }));
      c.bouton.setAttribute('aria-expanded', ouvert);
      c.bouton.setAttribute('aria-label', `${LIBELLES[CRITERES[a]]} : toi ${c.exprime ? entier.format(toi) : 'sans avis'}, ${l.pays.nom} ${entier.format(lui)}, sur 100`);
      c.corps.inert = !ouvert;
      if (ouvert) c.corps.replaceChildren(h('div', {}, detailsCritere(a, l), !c.exprime && h('p', { class: 'discret', text: 'Tes réponses ne disent rien de net sur ce critère : il ne compte presque pas.' })));
    });
  }
  function ouvrir(a) { e.axe = a; majFace(); }

  // 3) Le savais-tu : une phrase en grand
  const phrase = h('p', { class: 'fait', 'aria-live': 'polite' });
  const autre = h('button', { class: 'btn btn--primary', type: 'button', onclick: () => montrerFait(rangFait + 1) }, 'Un autre fait', fleche());
  const titreSaviez = h('h2', { text: 'Le savais-tu ?' }), visiere = h('div', { class: 'visiere' }, titreSaviez, phrase, autre);
  const saviez = h('section', { class: 'saviez' }, visiere);
  let rangFait = 0, faits = [];
  function montrerFait(i) {
    rangFait = i % faits.length;
    const poserFait = () => {
      rendre(phrase);
      phrase.textContent = insecable(faits[rangFait].texte);
      phrase.style.fontSize = '';
      for (let t = 1; t > 0.45 && phrase.scrollHeight > innerHeight * 0.52; t -= 0.06) phrase.style.fontSize = `calc(var(--t-fait) * ${t.toFixed(2)})`;   // un fait long reste dans l'écran
      scenes?.phrase(phrase, !i);
    };
    if (i && scenes) Promise.all(fermerTexte(phrase, { duree: 0.4 }).map(t => t.then())).then(poserFait); else poserFait();
  }
  function majFaits() {
    faits = leSaviezVous(D.faits, e.actif);
    saviez.hidden = !faits.length;
    autre.hidden = faits.length < 2;
    if (faits.length) montrerFait(0);
  }

  // 4) Et si… : la console et le classement
  const lignes = new Map();
  const liste = h('ol', { class: 'rangs', 'aria-label': 'Classement des 41 pays' });
  for (const l of initial) {
    const barre = h('i'), rang = h('span', { class: 'rang-n' }), valeur = h('span', { class: 'rang-v' });
    const bouton = h('button', { type: 'button', onclick: () => comparer(l.pays.iso3) }, rang, h('span', { class: 'rang-nom', text: l.pays.nom }), h('span', { class: 'rang-barre' }, barre), valeur);
    lignes.set(l.pays.iso3, { li: h('li', {}, bouton), bouton, barre, rang, valeur });
    liste.append(lignes.get(l.pays.iso3).li);
  }
  const plusDePays = h('button', { class: 'btn btn--petit', type: 'button', onclick: () => deplier() });
  // La liste s'ouvre et se replie en grandissant : la console, collée à l'écran, glisse avec elle. Repliée, elle descend derrière le bouton, qui reste sous la souris
  let pli = null;
  function deplier() {
    pli?.progress(1);
    const ouvre = !e.tout, avant = liste.offsetHeight, moi = lignes.get(e.actif).li, place = moi.offsetTop, haut = scrollY;      // lu maintenant : mesurer la liste repliée raccourcit la page un instant, et le navigateur remonte
    e.tout = ouvre;
    majClassement(false);
    if (calme) { if (!ouvre) liste.scrollIntoView({ block: 'nearest' }); return; }
    const apres = liste.offsetHeight, ecart = moi.offsetTop - place;      // la ligne du pays comparé, hors des dix premiers, rejoint son rang
    if (!ouvre) for (const d of lignes.values()) d.li.hidden = false;
    const v = { t: 0 };
    const poser = () => {
      liste.style.height = `${avant + (apres - avant) * v.t}px`;
      if (ecart) moi.style.transform = `translateY(${ecart * (ouvre ? v.t - 1 : v.t)}px)`;
      if (!ouvre && !page.hidden && !page.inert) defilement.placer(haut + (apres - avant) * v.t);
    };
    liste.classList.add('se-plie');
    document.documentElement.classList.add('liste-bouge');
    scenes?.tenir(true);
    moi.classList.toggle('voyage', !!ecart);
    poser();
    pli = gsap.to(v, { t: 1, duration: 0.85, ease: 'power3.inOut', onUpdate: poser,
      onComplete() {
        pli = null;
        liste.style.height = moi.style.transform = '';
        liste.classList.remove('se-plie');
        document.documentElement.classList.remove('liste-bouge');
        moi.classList.remove('voyage');
        if (!ouvre) majClassement(false);
        scenes?.tenir(false);
      } });
  }
  function majClassement(animer) {
    pli?.progress(1);
    const avant = animer && !calme ? new Map([...lignes].map(([k, d]) => [k, d.li.hidden ? null : d.li.offsetTop])) : null;
    e.courant = classer(D.pays, prof, e.facteurs);
    const note = e.tri === null ? l => l.ressemblance : l => l.pays.scores[e.tri];
    const unite = e.tri === null ? ' %' : '';
    const ordre = e.tri === null ? e.courant : [...e.courant].sort((x, y) => note(y) - note(x) || e.courant.indexOf(x) - e.courant.indexOf(y));
    ordre.forEach((l, i) => {
      const d = lignes.get(l.pays.iso3), v = Math.max(0, note(l)), actif = l.pays.iso3 === e.actif;
      d.rang.textContent = i + 1;
      d.barre.style.width = `${v}%`;
      d.valeur.textContent = `${entier.format(v)}${unite}`;
      d.bouton.setAttribute('aria-current', actif);
      d.bouton.setAttribute('aria-label', `${i + 1}. ${l.pays.nom}, ${entier.format(v)}${unite}. Comparer`);
      d.li.hidden = !e.tout && i >= PREMIERS && !actif;
      d.li.style.setProperty('--i', Math.min(i, PREMIERS));
      liste.append(d.li);
    });
    plusDePays.textContent = e.tout ? `Voir les ${PREMIERS} premiers` : `Voir les ${ordre.length} pays`;
    if (avant) {
      for (const [k, d] of lignes) {
        if (d.li.hidden) continue;
        const delta = avant.get(k) === null ? 80 : avant.get(k) - d.li.offsetTop;
        if (delta) d.li.animate([{ transform: `translateY(${delta}px)`, opacity: avant.get(k) === null ? 0 : 1 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      }
    }
  }
  const bilan = h('p', { class: 'etsi-bilan', 'aria-live': 'polite' });
  const reinit = h('button', { class: 'lien', type: 'button', text: 'Revenir à mes réponses', onclick: () => {
    e.facteurs = CRITERES.map(() => 1);
    curseurs.forEach(c => c.remettre());
    majEtSi(true);
    curseurs.find(c => !c.inactif)?.piste.focus();
  } });
  const curseurs = CRITERES.map((c, a) => creerCurseur(LIBELLES[c], prof[a].importance < SEUIL_EXPRIME, v => { e.facteurs[a] = v; majEtSi(true); }));
  function majEtSi(animer) {
    majClassement(animer);
    majFace();
    const modifie = e.facteurs.some(f => f !== 1), tete1 = e.courant[0].pays;
    bilan.textContent = !modifie ? `En tête avec tes réponses : ${tete1.nom}.`
      : tete1.iso3 === gagnant.pays.iso3 ? `Toujours en tête : ${tete1.nom}.` : `Nouveau pays en tête : ${tete1.nom}.`;
    reinit.hidden = !modifie;
  }
  const tris = [['Ressemblance', null], ...CRITERES.map((c, a) => [LIBELLES[c], a])].map(([nom, tri]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(tri === null), text: nom, onclick: () => {
      e.tri = tri;
      tris.forEach(x => x.setAttribute('aria-pressed', x === b));
      majClassement(true);
    } });
    return b;
  });
  function comparer(iso3) {
    e.actif = iso3;
    majClassement(false); majFace(); majFaits();
    titreFace.focus({ preventScroll: true });
    defilement.vers(face);
  }
  const listeCriteres = h('ul', { class: 'criteres' }, criteres.map(c => c.li));
  const face = h('section', { class: 'face' },
    h('div', { class: 'face-tete' }, titreFace, sousFace, revenir),
    h('div', { class: 'face-radar' }, radar.zone, h('p', { class: 'legende' }, h('span', {}, marque('toi'), 'Toi'), h('span', {}, marque('pays'), nomLegende))),
    listeCriteres);
  criteres.forEach((c, a) => {                                      // survoler un critère l'éclaire aussi sur le radar
    const axe = radar.zone.querySelectorAll('.radar-axe')[a];
    for (const [x, y] of [[c.li, axe], [axe, c.li]]) {
      x.addEventListener('pointerenter', () => y.classList.add('survol'));
      x.addEventListener('pointerleave', () => y.classList.remove('survol'));
    }
  });
  const titreEtsi = h('h2', { text: 'Et si…' }), sousEtsi = h('p', { class: 'chapo', text: 'Monte ou baisse un critère : le classement suit.' });
  const consoleEtsi = h('div', { class: 'console' }, h('div', { class: 'console-pistes', role: 'group', 'aria-label': 'Importance des critères' }, curseurs.map((c, i) => { c.bloc.style.setProperty('--i', i); return c.bloc; })), h('div', { class: 'console-bas' }, bilan, reinit));
  const barreTris = h('div', { class: 'tris', role: 'group', 'aria-label': 'Trier le classement' }, tris);
  const etsi = h('section', { class: 'etsi' }, h('div', { class: 'etsi-tete' }, titreEtsi, sousEtsi), consoleEtsi, h('div', { class: 'classement' }, barreTris, liste, plusDePays));

  // 5) La fin : retour dans l'espace, le pays gagnant épinglé sur le globe
  const finTitre = relief('p', 'Bon voyage');
  const finActions = h('div', { class: 'fin-actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: refaire }, 'Refaire le quiz'));
  const fin = h('section', { class: 'fin' }, finTitre, finActions);

  const ancienne = racine.querySelector('.rouleau li:last-child span')?.getBoundingClientRect();
  const terre = !calme && page.dataset.ecran === 'arrivee' ? decor.double() : null;
  ecran('resultat', tete, face, saviez, etsi, fin);
  // À la fin du quiz, le nom du pays est en plein mouvement : la suite de la page, qu'on ne voit pas encore, arrive après lui. Au premier geste, elle arrive tout de suite
  const enSuite = enchaine && !calme && !enRetrait();
  if (enSuite) page.classList.add('suite-attend', 'pied-attend');
  { const { href } = versPasseports(gagnant.pays.iso3, gagnant.pays.nom); pied.mener(href, href.startsWith('budget') ? 'Budget' : 'Passeports'); }      // le pied de page mène au même endroit que le bouton flottant
  if (terre) fixe.prepend(terre.boite);
  decor.fin(fin, gagnant.pays.iso3);
  if (!calme) {                                                     // ce qui attend le défilement, caché par le CSS
    decor.approcher(0);
    [titreFace, sousFace, radar.zone, listeCriteres, titreSaviez, titreEtsi, sousEtsi, consoleEtsi, barreTris, liste, finTitre, finActions].forEach(x => x.classList.add('attend'));
  } else decor.approcher(1);
  cadrerPays();
  majEtSi(false);
  if (!enSuite) majFaits();
  titre.focus({ preventScroll: true });
  page.installer = () => {
    if (scenes || calme || enRetrait()) return;
    page.classList.remove('suite-attend');
    if (enSuite && !faits.length) majFaits();
    scenes = scenesResultat({ racine, tete, fixe, face, titreFace, sousFace, radar: radar.zone, criteres: listeCriteres, saviez, visiere, titreSaviez, titreEtsi, sousEtsi,
      console: consoleEtsi, tris: barreTris, rangs: liste, fin, finTitre, finActions, approcher: decor.approcher });
    if (faits.length) montrerFait(0);
    scenes.reprendre();
  };
  if (!enSuite) page.installer();
  else {
    const GESTES = ['wheel', 'touchstart', 'keydown', 'pointerdown'], installer = () => { GESTES.forEach(g => removeEventListener(g, installer, true)); if (tete.isConnected) page.installer(); };
    GESTES.forEach(g => addEventListener(g, installer, { capture: true, passive: true }));
    animations.push(gsap.delayedCall(1.5, installer), gsap.delayedCall(2.4, () => page.classList.remove('pied-attend')));
    addEventListener('scroll', () => page.classList.remove('pied-attend'), { once: true, passive: true });
  }

  if (calme || page.hidden) return;
  if (ancienne) window.Sound?.whoosh();                             // au plus fort quand le titre et la photo vont le plus vite. Rien quand on ouvre un lien partagé
  if (enchaine && ancienne) {                                       // le nom arrêté au centre glisse à sa place, la photo s'ouvre derrière
    vitre(1);
    animations.push(gsap.delayedCall(0.5, () => vitre(0)));         // la musique revient d'un coup, quand il file
    const r = titre.getBoundingClientRect();
    anime(titre, { x: ancienne.left + ancienne.width / 2 - r.left - r.width / 2, y: ancienne.top + ancienne.height / 2 - r.top - r.height / 2, scale: ancienne.height / r.height * 0.8, duration: 1.2, ease: 'expo.inOut', clearProps: 'transform' });
  }
  const suite = enchaine ? 0.1 : 0;
  if (terre) {                                                      // la Terre rentre derrière la photo, sans fondu
    const r = cadre.getBoundingClientRect();
    gsap.set(terre.globe, { transformOrigin: `${terre.x}px ${terre.y - terre.haut}px` });
    animations.push(gsap.timeline({ delay: suite, onComplete: () => terre.boite.remove() })
      .to(terre.globe, { scale: 0.2, y: r.top + r.height / 2 - terre.y, duration: 1.3, ease: 'voile' }, 0)
      .to(terre.etoiles, { opacity: 0, duration: 0.4, ease: 'none' }, 0));
  }
  if (!enchaine) ouvrirRelief(titre, { delai: 0.45 });
  animations.push(gsap.fromTo(cadre, { clipPath: 'inset(50% 0% 50% 0% round 32px)' }, { clipPath: 'inset(0% 0% 0% 0% round 32px)', duration: 1.3, delay: suite, ease: 'voile', clearProps: 'clipPath,transform' }));
  animations.push(gsap.fromTo(photo, { '--zoom': 1.5 }, { '--zoom': 1, duration: 2, delay: suite, ease: 'voile' }));
  anime(tampon, { scale: 2.4, opacity: 0, rotate: 18, duration: 0.42, delay: suite + 1.2, ease: 'power4.in', clearProps: 'transform,opacity', onComplete: () => window.Sound?.cran?.(1) });
  ouvrirTexte(texte, { delai: suite + 0.75 });
  ouvrirBloc(suitePays.children, { delai: suite + 1 });
}

function refaire() { memoire.oublier(); accueil(); }

// ----- Démarrage -----
function ouvrirDepuisAdresse() {
  const t = /^#r=(.+)$/.exec(location.hash);
  const texte = t ? decodeURIComponent(t[1]) : memoire.lire()?.reponses, parcours = texte && lireParcours(texte, D.questions, D.pays, D.nombre);
  if (parcours) resultat(parcours); else accueil();
}

try {
  const enChemin = creerCourant(page, () => roue);      // la carte graphique prépare son dessin pendant que les données arrivent
  await charger();
  decor = creerDecor(page, D.terre);
  courant = await enChemin;
  if (courant) page.querySelector('.decor').after(courant.canvas);
  page.append(avancee.element);
  pied = creerPied({ page, piste: racine, leve: racine, hauteur: () => innerHeight, suivante: ['passeports.html', 'Passeports'], remonter: () => defilement.vers(0), bas: () => scrollTo(0, document.documentElement.scrollHeight), auTrajet: suivrePays });
  decor.nommer(new Map(D.pays.map(p => [p.iso3, p.nom])));
  ouvrirDepuisAdresse();
  const suivre = () => { if (!page.hidden && location.hash !== ancre) ouvrirDepuisAdresse(); };
  const recadrer = () => { if (!page.hidden) cadrerPays(); };
  addEventListener('hashchange', suivre);
  addEventListener('resize', recadrer);
  addEventListener('scroll', suivrePays, { passive: true });
  document.fonts.load('100px Evori').then(recadrer);
  page.addEventListener('page:entree', () => {
    suivre();
    recadrer();
    if (!page.dataset.vu) { page.dataset.vu = '1'; arriver(); }     // première visite : l'arrivée se joue pendant que le hublot s'ouvre
  });
  page.addEventListener('page:sortie', () => { scenes?.pause(); });
  new MutationObserver(() => { if (page.hidden) roue?.arreter(); else roue?.lancer(); }).observe(page, { attributeFilter: ['hidden'] });      // cachée, la roue ne calcule plus rien
  page.addEventListener('page:prete', () => {
    suivrePays();
    if (page.dataset.ecran !== 'resultat') return;
    if (scenes) scenes.reprendre(); else page.installer();
  });
  if (!page.hidden) page.dataset.vu = '1';
} catch (erreur) {
  console.error(erreur);
  racine.replaceChildren(h('p', { class: 'quiz-attente', text: 'Impossible de charger les données du quiz. Vérifie ta connexion, puis recharge la page.' }));
}
delete page.dataset.attendre;      // prêt : la transition peut s'ouvrir
