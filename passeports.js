// ===== Page Passeports : à gauche ton passeport et ce qu'il ouvre, au centre le globe et sa frise, à droite la destination et ses règles =====
import { creerGlobe } from './globe.js';
import { creerFrise } from './frise.js';
import { creerRecherche } from './recherche.js';
import { creerRelief } from './relief.js';
import { creerLien, noterPays, paysDemande, proposer, sansPrix, versBudget } from './suite.js';

// ----- Réglages -----
const DEPART = 'FRA';
// Plus l'entrée est simple, plus la touche est haute. La hauteur répète la couleur, elle n'apporte pas d'autre mesure.
const STATUTS = {
  sans_visa:    { couleur: '--statut-sans-visa', hauteur: 1,    nom: 'Sans visa' },
  visa_arrivee: { couleur: '--statut-arrivee',   hauteur: 0.74, nom: 'Visa à l’arrivée' },
  eta:          { couleur: '--statut-eta',       hauteur: 0.42, nom: 'Autorisation en ligne (eTA)', ligne: 'Autorisation en ligne', court: 'eTA' },
  e_visa:       { couleur: '--statut-e-visa',    hauteur: 0.28, nom: 'Visa en ligne (e-\u2060visa)', court: 'E-\u2060visa' },
  visa_requis:  { couleur: '--statut-visa',      hauteur: 0.12, nom: 'Visa à demander' },
  // Avant 2026, Passport Index range ces trois démarches autrement selon les années : une seule classe, comparable d'un bout à l'autre
  demarche:     { couleur: '--statut-e-visa',    hauteur: 0.28, nom: 'Visa ou autorisation', court: 'Visa ou eTA' },
  interdit:     { couleur: '--statut-interdit',  hauteur: 0,    nom: 'Entrée refusée' },
  chez_soi:     { couleur: '--statut-chez-soi',  hauteur: 1.1,  nom: 'Ton passeport' },
  sans_donnee:  { couleur: '--statut-inconnu',   hauteur: 0.05, nom: 'Pas de données' },
};
const CODES = Object.keys(STATUTS);
const SANS_DEMARCHE = ['sans_visa', 'visa_arrivee'];             // la définition du compteur, la même partout (section technique)
// Chaque groupe commence par son total : 148 = 123 + 25. Le détail et la légende du globe sont la même liste.
const GROUPES = [['Tu pars directement', SANS_DEMARCHE], ['Tu demandes avant', ['eta', 'e_visa', 'visa_requis', 'demarche']]];
const COVID = { nom: 'Entrée refusée (Covid)', court: 'Refus (Covid)' };
// Zoomer, c'est tourner une bague : 10 crans, plus aigus de près. Derrière le hublot du globe, la musique s'étouffe comme dans le casque de l'accueil.
// vitre : au premier cran, puis au plus près. Sous 0,5, le filtre ne s'entend pas : cette musique a peu d'aigus.
const BAGUE = { crans: 10, force: 0.6, vitre: [0.5, 0.95] };
const ENVOL = 1500;                                             // ms : le monde prend ses couleurs, puis l'avion part vers le pays venu du quiz
const etroit = W => W <= 760;                                   // le même seuil que dans passeports.css
// Où sont le globe et sa frise, en px, pour une zone de W par H. ouverture : 0 quand un arceau tient le globe,
// 1 quand le globe a reculé pour laisser la courbe se dérouler dessous. Ce que la page laisse libre : haut, sous les champs ;
// fond, ce que la frise ne doit pas dépasser ; cote, à gauche du centre.
function cadrage(W, H, ouverture, { haut, fond, cote }) {
  const tel = etroit(W), x = W / 2, ecart = tel ? 26 : 30, large = tel ? W * 0.43 : Math.min(W * 0.27, cote), borner = (a, b, v) => Math.min(b, Math.max(a, v));
  const loger = (place, part) => { const r = borner(40, large, place / part), vide = (place - part * r) / 2; return [r, haut + r + vide, vide]; };      // part : hauteur prise par le globe et son épaisseur, en rayons
  const [r0, y0] = loger(fond - haut - ecart - 30, 2.03);
  // De chaque côté : 46° sur téléphone, jusqu'à 72° si le globe est si petit que les années se toucheraient. 62° sur ordinateur, moins si 2019 devait toucher la colonne de gauche.
  const angle = tel ? borner(0.8, 1.25, 125 / (r0 + 46)) : Math.min(1.08, Math.asin(Math.min(1, (cote - 18) / (r0 + ecart + 28))));
  const demi = tel ? W / 2 - 28 : Math.max(165, (r0 + ecart) * Math.sin(angle));
  const etendue = tel ? borner(46, 62, (fond - haut) * 0.2) : borner(60, 130, Math.min(H * 0.123, demi * 0.38));      // jamais trop haute pour sa largeur : la même pente partout
  const bas = tel ? fond - 20 : H - 48;                                         // ordinateur : les années sont à la hauteur de la source et du bouton son
  const [r1, y1, vide] = loger(bas - 52 - etendue - haut, 2.07);               // 52 px : 34 sous la courbe pour la touche, 18 au-dessus pour les valeurs, qui ne touchent le globe pour aucun des 199 passeports
  const axe = bas - Math.max(0, vide - 10), sommet = axe - 34 - etendue;       // s'il reste de la place, la courbe s'écarte un peu du globe
  const r = r0 + (r1 - r0) * ouverture, y = y0 + (y1 - y0) * ouverture;
  return { x, y, r, angle, arc: { x: x - 0.015 * r, y: y + 0.03 * r, r: r + ecart }, gauche: x - demi, droite: x + demi, haut: sommet - 12, milieu: sommet + etendue / 2, hauteur: etendue, axe };
}

const racine = document.getElementById('passeports');
const page = racine.closest('.page');
const calme = !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches;
const style = getComputedStyle(document.documentElement);
const rvb = nom => { const h = style.getPropertyValue(nom).trim(); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
const dater = d => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
const moisDe = (d, annee = true) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { month: 'long', year: annee ? 'numeric' : undefined });
const lire = async (url, type = 'json') => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} : ${r.status}`); return r[type](); };

// Crée un élément. Le texte passe toujours par textContent : aucune donnée n'est lue comme du HTML.
function h(balise, proprietes = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(proprietes)) {
    if (valeur === undefined || valeur === null || valeur === false) continue;
    if (cle === 'class') e.className = valeur;
    else if (cle === 'text') e.textContent = valeur;
    else if (cle === 'codes') e.codes = valeur;
    else if (cle.startsWith('on')) e.addEventListener(cle.slice(2), valeur);
    else e.setAttribute(cle, valeur === true ? '' : valeur);
  }
  e.append(...enfants.flat().filter(x => x || x === 0));
  return e;
}
// La petite touche d'un statut : même couleur et même hauteur que sur le globe
const touche = statut => h('i', { class: 'touche', 'aria-hidden': 'true', style: `--c: var(${STATUTS[statut].couleur}); --h: ${STATUTS[statut].hauteur}` });

// ----- Un total : trois chiffres qui tournent pendant que la vague passe -----
function creerTotal() {
  const e = h('span', { class: 'total', 'aria-hidden': 'true' });
  const crans = [0, 1, 2].map(() => {
    const bande = h('span', { class: 'total-bande' }, Array.from({ length: 10 }, (_, n) => h('span', { text: n })));
    const cran = h('span', { class: 'total-cran' }, bande);
    e.append(cran);
    return { cran, bande };
  });
  let dernier = null;
  return { element: e, poser(n) {
    if (n === dernier) return;
    dernier = n;
    const s = String(n).padStart(3, ' ');
    crans.forEach(({ cran, bande }, i) => {
      cran.classList.toggle('vide', s[i] === ' ');
      bande.style.translate = `0 ${-(+s[i] || 0) * 10}%`;
    });
  } };
}

async function demarrer() {
  const titre = racine.querySelector('h1');
  titre.replaceWith(creerRelief('h1', titre.textContent));
  const canvas = racine.querySelector('.globe'), gauche = racine.querySelector('.pass-choix'), droite = racine.querySelector('.pass-infos');
  const etiquette = racine.querySelector('.decor-nom'), dit = racine.querySelector('.pass-dit'), tel = () => etroit(racine.clientWidth);
  let durees = null, chiffres = null, verifies = new Map();                       // chargés après le globe : ils ne servent qu'à la fiche
  try {
    const [monde, visas, courbe] = await Promise.all([lire('img/globe/monde.json'), lire('data/visas_historique.json'), lire('data/visas_courbe.json')]);
    const aspects = Object.fromEntries(CODES.map((s, rang) => [s, { couleur: rvb(STATUTS[s].couleur), hauteur: STATUTS[s].hauteur, rang }]));
    const rang = new Map(visas.codes.map((c, i) => [c, i])), total = visas.codes.length, derniere = visas.photos.length - 1;
    let passeport = null, choisi = null, isole = null, survole = null, annee = derniere;      // isole, survole : listes de statuts ; annee : rang de la photo que montre le globe
    const releve = (de, vers, a) => visas.statuts[visas.photos[a].matrice[rang.get(de) * total + rang.get(vers)]];
    const statut = (de, vers, a = annee) => {
      if (!rang.has(vers)) return 'sans_donnee';
      if (de === vers) return 'chez_soi';
      const s = releve(de, vers, a);
      if (visas.photos[a].detail_fiable) return s.statut;
      return s.classe_historique === 'entree_interdite' ? 'interdit' : s.classe_historique;
    };
    const covid = (de, vers, a = annee) => releve(de, vers, a).statut === 'covid_ban';
    const nommer = (de, vers) => { const s = statut(de, vers); return s === 'interdit' && covid(de, vers) ? COVID.nom : STATUTS[s].nom; };
    const compter = (de, a = annee) => { const n = Object.fromEntries(CODES.map(s => [s, 0])); visas.codes.forEach(c => { n[statut(de, c, a)]++; }); return n; };
    const somme = (n, codes) => codes.reduce((t, s) => t + n[s], 0), libre = n => somme(n, SANS_DEMARCHE);

    const duree = (de, vers) => (annee === derniere ? durees?.get(de + vers) : undefined);      // Passport Index ne garde que les durées d'aujourd'hui
    const phrase = (de, vers) => { const j = duree(de, vers); return nommer(de, vers) + (j ? `, ${j} jours maximum` : ''); };

    let frise = null;
    let cote = Infinity, tete = 148;                               // ordinateur : du centre à la colonne de gauche. Téléphone : le bas des deux champs
    const sol = { v: 0 };                                          // téléphone : le haut de ce qu'il y a sous la frise, le bilan ou la fiche
    const cadre = (ouverture, W = racine.clientWidth, H = racine.clientHeight) => cadrage(W, H, ouverture, etroit(W) ? { haut: tete, fond: sol.v || H - 290 } : { haut: H * 0.11, fond: H - 14, cote });
    let entendu = null;                                           // le dernier pays survolé : un seul tic par pays
    let cran = 0, aLaMain = false;
    function ecouterZoom(part) {                                  // part : le chemin du zoom, 0 de loin, 1 au plus près
      const [debut, fin] = BAGUE.vitre;
      page.vitre = part && debut + (fin - debut) * part;          // navigation.js la reprend quand on revient sur la page
      if (page.hidden || page.inert) return;
      window.Sound?.vitre?.(page.vitre);
      const n = Math.round(part * BAGUE.crans);
      if (n !== cran && aLaMain) window.Sound?.cran?.(part, BAGUE.force);      // pendant un vol le globe s'approche seul, et l'avion suffit
      cran = n;
    }
    const globe = await creerGlobe(canvas, {
      monde, calme,
      place: (W, H) => cadre(frise?.ouverture ?? 0, W, H),
      avantImage(dt) { if (frise?.avancer(dt)) { globe.replacer(); caler(); } },
      auSurvol(p, x, y, clavier) {
        etiquette.classList.toggle('vu', !!p);
        if (p !== entendu) window.Sound?.survol?.(!!p);
        entendu = p;
        if (!p) return;
        etiquette.replaceChildren(p.nom, h('small', { text: p.iso3 === passeport ? 'Ton passeport' : phrase(passeport, p.iso3) }));
        if (clavier) dit.textContent = `${p.nom} : ${p.iso3 === passeport ? 'ton passeport' : phrase(passeport, p.iso3)}`;
        const l = etiquette.offsetWidth, limite = (tel() ? canvas.clientWidth : droite.offsetLeft) - 12;      // jamais sur la colonne de droite
        const gx = x + 16 + l < limite ? x + 16 : x - 16 - l;
        etiquette.style.transform = `translate(${gx}px, ${Math.max(8, y - 24 - etiquette.offsetHeight)}px)`;
      },
      auChoix: p => ouvrirFiche(p),
      auDessin: part => { placerNoms(); ecouterZoom(part); },
      auZoom: (z, main = false) => { aLaMain = main; plus.disabled = z >= 5; moins.disabled = z <= 1; },
    });
    const noms = globe.noms().sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), nom = iso3 => globe.pays(iso3).nom;

    // ----- Colonne de gauche : ton passeport, puis ce qu'il ouvre. Chaque ligne sert aussi de légende au globe -----
    const champ = creerRecherche({
      titre: 'Passeport', options: noms, choisir: prendre, entete: 'Départs directs',
      detail: iso3 => h('span', { text: libre(compter(iso3)) }),
    });
    const lignes = new Map();
    // Un total ou une ligne : la souris montre ces pays seuls, un clic garde ce filtre
    const filtre = codes => ({ codes, 'data-doux': true, onclick: () => { isoler(isole === codes ? null : codes); }, onpointerenter: ev => { if (ev.pointerType === 'mouse') { survole = codes; eclairer(); } }, onpointerleave: () => { if (survole === codes) { survole = null; eclairer(); } } });
    // Chaque ligne est dans un pli. Dans le passé, trois démarches n'en font qu'une : deux lignes se referment sur celle du milieu, qui change de nom.
    const intitule = ({ nom, ligne = nom, court }) => [h('span', { text: ligne, class: court && 'long' }), court && h('span', { text: court, class: 'court' })].filter(Boolean);
    const ligne = (s, codes = [s], passe) => {
      const nombre = h('b'), filtrer = filtre(codes), b = h('button', { type: 'button', class: 'bilan-ligne', 'aria-pressed': 'false', ...filtrer },
        touche(s), passe ? h('span', { class: 'volte' }, h('span', {}, intitule(STATUTS[s])), h('span', {}, intitule(STATUTS[passe]))) : h('span', {}, intitule(STATUTS[s])), nombre), pli = h('div', { class: 'pli' }, h('div', {}, b));
      lignes.set(s, { b, nombre, codes, pli, part: h('span', { class: 'part vide', style: `--c: var(${STATUTS[s].couleur})`, ...filtrer }) });
      return pli;
    };
    const plier = (s, plie) => { const { pli } = lignes.get(s); pli.classList.toggle('plie', plie); pli.inert = plie; };
    const totaux = GROUPES.map(([texte, codes]) => ({ texte, codes, compteur: creerTotal(), lu: h('span', { class: 'lu' }) }));
    const details = [SANS_DEMARCHE.map(s => ligne(s)), [ligne('eta'), ligne('e_visa', ['e_visa', 'demarche'], 'demarche'), ligne('visa_requis')]];
    const refus = h('div', { class: 'bilan-groupe' }, ligne('interdit')), nomRefus = lignes.get('interdit').b.children[1], deuxNoms = [...lignes.get('e_visa').b.querySelector('.volte').children];
    plier('interdit', true);
    const bilan = h('div', { class: 'bilan' },
      h('div', { class: 'parts', 'aria-hidden': 'true' }, [...lignes.values()].map(l => l.part)),      // la même liste en une barre : la part de chaque statut, dans le même ordre et les mêmes couleurs
      totaux.map(({ texte, codes, compteur, lu }, i) => h('div', { class: 'bilan-groupe' },
        h('h2', {}, h('button', { type: 'button', class: 'bilan-total', 'aria-pressed': 'false', ...filtre(codes) }, h('span', { text: texte }), lu, compteur.element, h('span', { class: 'unite', text: 'pays' }))),
        details[i])),
      refus);
    gauche.append(champ.element, bilan);
    const source = h('p', { class: 'source' }), mois = () => moisDe(visas.photos[annee].date);
    racine.append(source);
    // Au bord de l'écran, jamais dans la fiche : la date et la source, puis la vérification à la main quand il y en a une
    function sourcer() {
      const v = choisi && annee === derniere && verifies.get(passeport + choisi.iso3);
      source.replaceChildren(...[v && h('span', {}, `${nom(passeport)} → ${choisi.nom} : vérifié le ${dater(v.date_verification)} sur `, h('a', { href: v.source_url, target: '_blank', rel: 'noopener', text: v.source_url.includes('diplomatie.gouv') ? 'France Diplomatie' : v.source_url.includes('europa.eu') ? 'europa.eu' : 'Passport Index' }), '.'),
        h('span', { text: `Passport Index, ${mois()}. ${annee === derniere ? 'À vérifier avant de partir.' : 'En pointillé, aucun relevé.'}` })].filter(Boolean));
    }

    // ----- Colonne de droite : où tu vas, puis la fiche du pays -----
    const cherche = creerRecherche({
      titre: 'Destination', vide: 'Cherche un pays', options: noms, detail: iso3 => touche(statut(passeport, iso3)),
      choisir: iso3 => ouvrirFiche(globe.pays(iso3), true),
      effacer: () => { ouvrirFiche(null); canvas.focus({ preventScroll: true, focusVisible: false }); },
    });
    const fiche = h('section', { class: 'fiche volet', 'aria-live': 'polite', hidden: true }), volets = h('div', { class: 'volets' }, fiche);
    droite.append(cherche.element, volets);

    // Qui garde sa couleur : les pays du filtre, sinon le passeport et la destination, sinon tout le monde. Les autres s'aplatissent et passent en papier.
    function eclairer() {
      const codes = survole ?? isole;
      globe.eclairer(codes ? p => p.iso3 === passeport || codes.includes(statut(passeport, p.iso3)) : choisi ? p => p === choisi || p.iso3 === passeport : null);
    }
    function isoler(codes) {
      isole = codes;
      bilan.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(!!codes && b.codes === codes)));
      eclairer();
    }
    // Le nom des deux pays reliés, écrit à côté d'eux sur le globe
    const noms2 = ['depart', 'arrivee'].map(c => { const e = h('span', { class: `globe-nom globe-nom--${c}`, 'aria-hidden': 'true' }, h('span')); canvas.after(e); return e; });
    function placerNoms() {
      const ou = choisi && choisi.iso3 !== passeport ? globe.ancres() : null;
      noms2.forEach((e, i) => {
        const p = ou && (i ? ou.arrivee : ou.depart);
        e.classList.toggle('vu', !!p);
        if (!p) return;
        const texte = i ? choisi.nom : nom(passeport);
        if (e.firstChild.textContent !== texte) {                 // autre pays : l'étiquette se range, puis ressort au bon endroit
          if (e.firstChild.textContent && e.pays) { e.pays = null; clearTimeout(e.attente); e.attente = setTimeout(() => { e.firstChild.textContent = ''; placerNoms(); }, calme ? 0 : 180); }
          if (e.firstChild.textContent) { e.classList.remove('vu'); return; }
          e.firstChild.textContent = texte; e.pays = texte;
        }
        // Les deux noms s'écartent du fil : au-dessus pour le pays du haut, en dessous pour l'autre
        const autre = i ? ou.depart : ou.arrivee, d = autre ? p[1] - autre[1] : i ? 1 : -1;
        if (Math.abs(d) > 24 || e.dataset.cote === undefined) e.dataset.cote = d > 0 ? 'bas' : 'haut';
        e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
      });
    }

    // ----- La fiche : les règles dans les deux sens -----
    // Même grille que le bilan : la couleur, le nom, puis la valeur au bord droit
    const regle = (de, vers) => h('div', { class: 'regle' },
      h('h2', {}, h('span', { text: nom(de) }), h('span', { class: 'regle-fleche', 'aria-label': 'vers' }), h('span', { text: nom(vers) })),
      h('p', { class: 'regle-statut' }, touche(statut(de, vers)), h('strong', { text: nommer(de, vers) }), annee !== derniere ? h('span', { text: `en ${mois()}` }) : duree(de, vers) && h('span', { text: `${duree(de, vers)} jours maximum` })));
    // Le lien vers le budget reste là pour tous les pays. 40 ont un prix ; pour les autres, il le dit et mène à la liste.
    const offreBudget = () => (!choisi || !chiffres ? null : chiffres.has(choisi.iso3) ? versBudget(choisi.iso3, choisi.nom) : sansPrix(chiffres.size));
    const lienBudget = () => { const o = offreBudget(); return o && creerLien(o, 'btn--petit fiche-budget'); };      // téléphone : le bouton flottant couvrirait la fiche, il est dedans
    function remplir() {
      const p = choisi;
      fiche.setAttribute('aria-label', p.nom);
      fiche.replaceChildren(...(!p.iso3
        ? [h('p', { text: 'Ce territoire n’a pas son propre passeport, et Passport Index ne donne pas ses règles d’entrée.' }), h('div', { class: 'fiche-actions' }, lienBudget())]
        : p.iso3 === passeport ? [h('p', { text: 'C’est le passeport que tu as choisi. Choisis un autre pays pour voir ses règles.' }), h('div', { class: 'fiche-actions' }, lienBudget())]
          : [regle(passeport, p.iso3), regle(p.iso3, passeport),
            h('div', { class: 'fiche-actions' },
              h('button', { class: 'btn btn--petit', type: 'button', 'data-magnetic': 0.06, onclick: () => { prendre(p.iso3); canvas.focus({ preventScroll: true, focusVisible: false }); } }, 'Prendre ce passeport'),
              lienBudget())]));
    }
    // La fiche glisse derrière un bord, à l'arrivée comme au départ
    let bascule = null;
    const suivre = () => proposer(page, offreBudget());
    function ouvrirFiche(p, approcher = false) {
      if (p === choisi) return;
      const avant = choisi;
      choisi = p;
      etiquette.classList.remove('vu');
      globe.choisir(p);
      const vol = globe.relier(passeport, p && p.iso3 !== passeport ? p : null, { approcher });
      if (p && p.iso3 !== passeport) window.Sound?.avion?.(vol, Math.sign((p.centre[0] - globe.pays(passeport).centre[0] + 540) % 360 - 180));
      else window.Sound?.avion?.(0);                               // le retour est silencieux
      cherche.poser(p?.iso3 ?? null, p && !p.iso3 ? p.nom : '');
      survole = null;
      isoler(null);
      if (p) remplir();
      sourcer();
      noterPays(page, p?.iso3);
      suivre();
      page.classList.toggle('a-fiche', !!p);
      bascule?.progress(1); bascule = null;
      const [duration, ease] = p ? [0.75, 'expo.out'] : [0.55, 'power3.inOut'];
      fiche.hidden = calme && !p;
      asseoir({ duration, ease });                                  // téléphone : la fiche pousse la frise et le globe
      if (calme) return;
      if (avant && p) { gsap.fromTo([...fiche.children], { '--vol': 105 }, { '--vol': 0, duration: 0.7, stagger: 0.05, ease: 'expo.out', clearProps: '--vol' }); return; }
      bascule = gsap.fromTo(fiche, { '--glisse': p ? 100 : 0 }, { '--glisse': p ? 0 : 100, duration, ease, onComplete: () => { fiche.hidden = !p; } });
    }
    addEventListener('keydown', ev => { if (ev.key === 'Escape' && choisi && !page.hidden && !page.inert) ouvrirFiche(null); });

    // ----- Changer de passeport ou d'année : la vague part, et chaque chiffre change quand elle atteint le pays -----
    let montree = null;                                           // ce que montre le globe : [passeport, année]
    function repeindre() {
      const cible = [passeport, annee], [iso3, a] = cible, n = compter(iso3), fin = libre(n), passe = a !== derniere;
      let depuis, notes = 0;
      const leve = !montree || montree[0] !== iso3;                // l'arrivée ou un nouveau passeport : les pays sortent du globe, et leurs tics montent avec la vague
      globe.montrer(iso3, vers => aspects[statut(iso3, vers, a)], {
        avance(passee) {
          if (depuis === undefined) { depuis = montree; montree = cible; }
          const part = leve ? visas.codes.filter(passee).length / total : 0;
          if (Math.floor(part * 18) > notes) { notes = Math.floor(part * 18); window.Sound?.tic?.(part, 0.45); }
          const etat = Object.fromEntries(CODES.map(s => [s, 0]));
          for (const c of visas.codes) { const v = passee(c) ? cible : depuis; if (v) etat[statut(v[0], c, v[1])]++; }
          totaux.forEach(({ codes, compteur }) => compteur.poser(somme(etat, codes)));
          lignes.forEach(({ nombre, codes, part }) => { const v = String(somme(etat, codes)); if (nombre.textContent !== v) { nombre.textContent = v; part.style.flexGrow = v; part.classList.toggle('vide', v === '0'); } });
        },
      });
      totaux.forEach(({ codes, lu }) => { lu.textContent = `${somme(n, codes)} `; });
      racine.classList.toggle('passe', passe);
      for (const s of ['eta', 'visa_requis']) plier(s, passe);
      deuxNoms.forEach((e, i) => e.setAttribute('aria-hidden', String(passe !== !!i)));      // un seul des deux noms est lu
      if (n.interdit) nomRefus.replaceChildren(...intitule(visas.codes.every(c => statut(iso3, c) !== 'interdit' || covid(iso3, c)) ? COVID : STATUTS.interdit));
      plier('interdit', !n.interdit);
      const quand = passe ? `, ${mois()}` : '';
      dit.textContent = `${nom(iso3)}${quand} : ${fin} pays où tu pars directement, dont ${n.sans_visa} sans visa.`;
      frise.dire(`${mois()}, ${fin} pays où tu pars directement`);
      sourcer();
    }
    function prendre(iso3) {
      if (iso3 === passeport) return;
      if (passeport) window.Sound?.tampon?.();                       // pas pour le passeport déjà là à l'arrivée
      passeport = iso3;
      etiquette.classList.remove('vu');
      champ.poser(iso3);
      const reste = choisi && choisi.iso3 !== iso3;                // la destination ne change pas : seul le départ du fil se déplace
      globe.relier(iso3, reste ? choisi : null);
      if (!reste) globe.viser(iso3);
      repeindre();
      frise.poser(courbe.comptes[iso3]);
      if (choisi) { if (choisi.iso3 === iso3) ouvrirFiche(null); else remplir(); }
      isoler(null);
    }
    function changerAnnee(a) {
      annee = a;
      window.Sound?.cran?.(a / derniere);
      etiquette.classList.remove('vu');
      repeindre();
      if (choisi) remplir();
      if (isole && a !== derniere && [lignes.get('eta').codes, lignes.get('visa_requis').codes].includes(isole)) isoler(null); else eclairer();      // un filtre dont la ligne se replie n'a plus de sens
    }

    // ----- La frise, sous le globe. Survolée, la courbe donne chacun de ses 57 relevés -----
    const trou = ([a, b]) => { const debut = moisDe(a, a.slice(0, 4) !== b.slice(0, 4)); return `${/^[aeiou]/.test(debut) ? 'd’' : 'de '}${debut} à ${moisDe(b)}`; };
    frise = creerFrise(courbe, {
      nom: ['Tu pars', 'directement'], cadre, calme, choisir: changerAnnee,
      survoler(p, x, y) {
        etiquette.classList.toggle('vu', !!p);
        if (!p) return;
        etiquette.replaceChildren(...(p.trou ? ['Aucun relevé', h('small', { text: trou(p.trou) })] : [`${p.valeur} pays`, h('small', { text: moisDe(p.date) })]));
        etiquette.style.transform = `translate(${Math.max(8, Math.min(racine.clientWidth - etiquette.offsetWidth - 8, x - etiquette.offsetWidth / 2))}px, ${y - 18 - etiquette.offsetHeight}px)`;
      },
    });
    racine.querySelector('.zoom').after(frise.element);

    // ----- Zoom : deux touches posées au coin du globe -----
    const [plus, moins] = racine.querySelectorAll('.zoom button');
    plus.addEventListener('click', () => globe.zoomer(1));
    moins.addEventListener('click', () => globe.zoomer(-1));
    moins.disabled = true;
    const suivent = racine.querySelectorAll('.zoom, .globe-viseur');
    function caler() { const { x, y, r } = cadre(frise.ouverture); suivent.forEach(e => { for (const [c, v] of [['x', x], ['y', y], ['r', r]]) e.style.setProperty(`--globe-${c}`, `${v.toFixed(1)}px`); }); }
    // La frise s'appuie sur ce qu'elle a dessous. Sur téléphone, c'est le bilan, puis la fiche quand elle s'ouvre : il n'y a plus la place de dérouler la courbe.
    function asseoir(mouvement) {
      if (!racine.clientWidth) return;
      if (mouvement && !tel()) return;
      const v = tel() ? (choisi ? volets.offsetTop : gauche.offsetTop + bilan.offsetTop) - 10 : 0, suivre = () => { frise.placer(!mouvement); globe.replacer(); caler(); };
      cote = racine.clientWidth / 2 - gauche.offsetLeft - Math.max(gauche.offsetWidth, bilan.scrollWidth) - 14;
      tete = gauche.offsetTop + champ.element.offsetTop + champ.element.offsetHeight + 12;
      frise.replier(tel() && !!choisi);
      window.gsap?.killTweensOf(sol);
      if (mouvement && !calme) gsap.to(sol, { v, ...mouvement, onUpdate: suivre }); else { sol.v = v; suivre(); }
    }
    new ResizeObserver(() => asseoir()).observe(racine);
    document.fonts.ready.then(() => asseoir());
    asseoir();

    // Au départ, le monde est une feuille blanche et plate. La première vague lui donne ses couleurs.
    globe.montrer(DEPART, () => aspects.sans_donnee, { anime: false });
    globe.viser(DEPART, 0);
    totaux.forEach(({ compteur }) => compteur.poser(0));
    champ.poser(DEPART);
    await globe.preparer();
    // Le pays demandé par l'adresse : l'avion part quand le monde a pris ses couleurs. Déjà venu, il part tout de suite.
    const partir = () => {
      const p = globe.pays(paysDemande());
      if (!p || p === choisi || page.hidden || page.inert) return;
      if (p.iso3 === passeport) prendre(DEPART);
      if (p.iso3 !== passeport) ouvrirFiche(p); else noterPays(page, choisi?.iso3);      // la France avec un passeport français : rien à ouvrir
    };
    const ouvrir = () => {
      if (page.hidden) return;
      if (passeport) return partir();
      prendre(DEPART);
      setTimeout(() => { if (!choisi) partir(); }, calme ? 0 : ENVOL);
    };
    page.addEventListener('page:prete', ouvrir);
    if (!page.hidden && !page.inert) setTimeout(ouvrir, calme ? 0 : 400);
    window.Globe = Object.assign(globe, { frise });

    // Les durées et les vérifications arrivent ensuite, sans retarder la page
    Promise.all([import('d3'), lire('data/visas.csv', 'text'), lire('data/corrections_visas.csv', 'text'), lire('data/budget.csv', 'text')]).then(([d3, csv, notes, prix]) => {
      durees = new Map(d3.csvParseRows(csv).filter(l => l[3]).map(l => [l[0] + l[1], l[3]]));
      durees.delete('passeport_iso3destination_iso3');
      verifies = new Map(d3.csvParse(notes).map(l => [l.passeport_iso3 + l.destination_iso3, l]));
      chiffres = new Set(d3.csvParse(prix).map(l => l.iso3));
      if (choisi) remplir();
      sourcer();
      suivre();
    }).catch(e => console.warn('Durées indisponibles', e));
  } catch (e) {
    console.warn('Globe indisponible', e);
    racine.classList.add('en-panne');
    racine.querySelector('.globe-panne').hidden = false;
  }
  delete page.dataset.attendre;
}
demarrer();
