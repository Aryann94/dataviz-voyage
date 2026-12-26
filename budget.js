// ===== Page Budget : combien coûte ton voyage, ici et dans 39 autres pays =====
// La machine règle le voyage, ton ticket donne le détail, le mur compare. Ce fichier tient l'état et les textes ;
// ticket.js, mur.js, liste.js et echelle.js dessinent.
import { creerRecherche } from './recherche.js';
import { creerRelief } from './relief.js';
import { noterPays, paysDemande } from './suite.js';
import { calme, borner, freiner, ressort, avancer, poser } from './ressort.js';
import { creerImprimante } from './ticket.js';
import { creerMur } from './mur.js';
import { creerListe } from './liste.js';
import { creerEchelle } from './echelle.js';
import { creerTrace, couleur } from './courant.js';
import { continuer } from './continuer.js';

// ----- Réglages -----
// L'ordre est celui des couleurs sur chaque ticket. de : pour écrire « 14 jours de repas ». par : ce que paie un prix.
const POSTES = [
  { cle: 'hebergement', nom: 'Logement',  couleur: '--statut-e-visa',    de: 'de logement', par: 'la nuit' },
  { cle: 'repas',       nom: 'Repas',     couleur: '--statut-arrivee',   de: 'de repas', par: 'par jour' },
  { cle: 'activites',   nom: 'Activités', couleur: '--statut-sans-visa', de: 'd’activités', par: 'par jour' },
  { cle: 'transport',   nom: 'Transport', couleur: '--statut-eta',       de: 'de transport', par: 'par jour' },
];
const NIVEAUX = [['petit', 'Économique'], ['moyen', 'Standard'], ['confort', 'Luxe']];      // Budget, Mid-Range et Luxury dans la source
const COURTS  = { ARE: 'Émirats' };              // sur les petits tickets. Le nom entier est dans la bulle et sur le grand
const JOURS = 30, GENS = 6;
const BUDGET = 2000;                             // euros : ce que montrent les ciseaux quand on arrive
const IMPRESSION = [0.1, 2.3];                   // secondes : l'attente, puis les jours qui s'impriment
const BRUIT = [600, 9];                          // l'imprimante est à pleine force quand le papier sort à 600 px par seconde, ou les jours à 9 par seconde
const RECUL = 420;                               // ms : après un réglage, le mur se remet à l'échelle
const DETAILS = [215, 250];                      // px : les quatre lignes du ticket, sur téléphone puis sur tablette
const etat = { pays: 'JPN', jours: 14, gens: 1, niveaux: [1, 1, 1, 1], budget: null, poste: null };      // poste : ce que le mur compare, null pour le total

const racine = document.getElementById('budget'), page = racine.closest('.page');
const $ = (s, r = racine) => r.querySelector(s);
const mural = matchMedia('(min-width: 1240px) and (hover: hover)'), etroit = matchMedia('(max-width: 760px)');      // les mêmes seuils que dans budget.css

// ----- Continuer de défiler mène à la page Projet : tout de suite quand la page tient dans l'écran, une fois en bas sinon -----
let fond = 0;      // la hauteur à défiler, relue seulement quand la page change de taille
new ResizeObserver(() => { if (!page.hidden && !page.inert) fond = document.documentElement.scrollHeight; }).observe(page);
page.addEventListener('page:prete', () => { fond = document.documentElement.scrollHeight; });
const reste = () => Math.max(0, fond - innerHeight - scrollY), versProjet = continuer({ lien: $('.budget-suite'), prudent: () => fond - innerHeight <= 2, enBas: () => !page.hidden && !page.inert && reste() <= 2, amorce: () => (fond - innerHeight > 2 ? 1 - reste() / 200 : 0) });
window.gsap?.ticker.add((_, ms) => { if (!page.hidden && !page.inert) versProjet.avancer(ms / 1000); });

// ----- Textes -----
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const euros = v => `${nombre.format(Math.round(v))}\u00A0€`;
const jours = n => `${n}\u00A0jour${n > 1 ? 's' : ''}`;
const voyage = (de = '') => jours(etat.jours) + de + (etat.gens > 1 ? ` à\u00A0${etat.gens}` : '');
const ecrire = (e, t) => { if (e.textContent !== t) e.textContent = t; };

async function lire(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  const [titres, ...lignes] = (await r.text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => l.split(','));
  return lignes.map(l => Object.fromEntries(titres.map((t, i) => [t, l[i]])));
}

async function demarrer() {
  $('h1').replaceWith(creerRelief('h1', $('h1').textContent));

  // ----- Les données : le prix d'une journée par personne, en euros, pour chaque niveau et chaque poste -----
  const [releve, liste] = await Promise.all([lire('data/budget.csv'), lire('data/pays_liste.csv')]);
  const noms = new Map(liste.map(p => [p.iso3, p.nom_fr])), prix = new Map(releve.map(r => [`${r.iso3} ${r.niveau} ${r.categorie}`, +r.montant_eur_jour]));
  const tickets = [...new Set(releve.map(r => r.iso3))].map(iso3 => ({ iso3, nom: noms.get(iso3), prix: NIVEAUX.map(([n]) => POSTES.map(p => prix.get(`${iso3} ${n} ${p.cle}`))) }));
  if (tickets.length !== 40 || tickets.some(t => !t.nom || t.prix.flat().some(v => !(v >= 0)))) throw new Error('Budget : données incomplètes');
  for (const t of tickets) t.vus = t.prix[1].map(v => ressort(v, 9, 0.75, 0.01));      // ce qui est à l'écran, en route vers le prix choisi

  const somme = f => POSTES.reduce((s, _, k) => s + f(k), 0);
  const parJour = (t, k) => t.prix[etat.niveaux[k]][k];
  const ligne = (t, k, n = etat.jours) => Math.round(parJour(t, k) * n * etat.gens);       // arrondie comme sur le ticket : le total est la somme des lignes affichées
  const total = (t, n) => somme(k => ligne(t, k, n));
  const auNiveau = (t, i) => somme(k => Math.round(t.prix[i][k]));                          // une journée quand tout est au même niveau
  const jour = t => somme(k => Math.round(parJour(t, k)));                                 // même règle pour le prix d'une journée
  const exact = t => (etat.poste === null ? somme(k => parJour(t, k)) : parJour(t, etat.poste));      // sans arrondi, pour l'ordre et l'échelle
  const compare = t => (etat.poste === null ? total(t) : ligne(t, etat.poste));
  const tient = t => { let n = Math.floor(etat.budget / (somme(k => parJour(t, k)) * etat.gens)) + 1; while (n > 0 && total(t, n) > etat.budget) n--; return n; };      // le nombre de jours que le budget permet
  const choisi = () => tickets.find(t => t.iso3 === etat.pays);
  const assez = () => tickets.filter(t => total(t) <= etat.budget).length;

  // ----- Ce qui bouge -----
  const vus = {
    jours: ressort(calme ? etat.jours : 0, 9, 1, 0.01), gens: ressort(1, 13, 0.8), echelle: ressort(0.05, 6.5, 1, 1e-6),
    budget: ressort(0, 22, 1, 0.5), ciseaux: ressort(0, 14, 1, 0.2), retrait: ressort(0, 10, 0.9), parts: POSTES.map(() => ressort(1, 10, 1)),
  };
  let debut = null, prete = false, chauffe = false, recul = 0, montre = false;             // debut : secondes depuis l'arrivée, tant que les jours s'impriment. chauffe : voir arriver(). montre : les ciseaux ont déjà servi
  const facteur = () => vus.jours.v * vus.gens.v * vus.echelle.v;                          // px pour un euro par jour

  // ----- Les vues -----
  const style = getComputedStyle(document.documentElement), teinte = n => style.getPropertyValue(n).trim();
  const couleurs = POSTES.map(p => teinte(p.couleur));
  const tons = {
    encre: teinte('--ink'), creme: teinte('--cream'), papier: teinte('--key-white'), dos: '#EFE5D2', bandes: [teinte('--sand'), teinte('--sand-2')],
    doux: teinte('--soft'), coupe: '#3D3D5F', filet: teinte('--line'), trace: '#F6EAD2', pli: 'rgba(13, 13, 51, .2)',
  };
  const imprimante = creerImprimante({
    zone: $('.ticket-zone'), postes: POSTES.map(({ nom }, k) => ({ nom, couleur: couleurs[k] })), niveaux: NIVEAUX.map(n => n[1]), tons, euros, reveiller,
    changerNiveau(k, i) { etat.niveaux[k] = i; changer({ ordre: true }); },
    jours: { max: JOURS, lire: () => etat.jours, changer(n, direct) { if (n === etat.jours) return; etat.jours = n; if (direct) poser(vus.jours, n); changer(); } },
  });
  const commun = { tickets, couleurs, tons, reveiller, nomCourt: t => COURTS[t.iso3] ?? t.nom, prix: t => euros(compare(t)), choisir: t => imprimer(t.iso3) };
  const mur = creerMur({
    ...commun, canvas: $('.mur canvas'), bulle: $('.bulle'), montre: mural.matches,
    decrire(t) {
      if (etat.poste !== null) return [t.nom, `${POSTES[etat.poste].nom} : ${euros(ligne(t, etat.poste))}, ${euros(parJour(t, etat.poste))} ${POSTES[etat.poste].par}`];
      const ecart = total(t) - total(choisi()), trop = etat.budget !== null && total(t) > etat.budget;
      return [t.nom, `${euros(total(t))}, ${euros(jour(t))} par jour`, ecart && `${euros(Math.abs(ecart))} de ${ecart < 0 ? 'moins' : 'plus'} que ton ticket`, trop && `${jours(tient(t))} avec ton budget`].filter(Boolean);
    },
  });
  const pile = creerListe({
    ...commun, element: $('.liste'), viser: t => mur.viser(t, true),
    decrire: t => `${t.nom}, ${euros(compare(t))}${etat.poste === null && etat.budget !== null && total(t) > etat.budget ? ', au-dessus de ton budget' : ''}`,
    detailler: t => POSTES.map(({ nom }, k) => ({ nom, couleur: couleurs[k], montant: euros(ligne(t, k)) })),
    voirTicket: () => $('.ticket-zone').scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'center' }),
  });
  const echelle = creerEchelle({ element: $('.echelle'), euros, lire: () => etat.budget, changer: budgeter });
  let vue = mur;
  const trace = creerTrace({ teinte: couleur('--ink') });                                    // la trace de la souris dans l'eau, derrière tout le reste. null en mouvement réduit
  if (trace) { racine.before(trace.canvas); for (const e of ['pointermove', 'touchmove']) addEventListener(e, () => lancer(), { passive: true }); }

  // ----- La machine -----
  const champ = creerRecherche({
    titre: 'Pays', options: tickets.map(({ iso3, nom }) => ({ iso3, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), choisir: imprimer,
    detail: iso3 => Object.assign(document.createElement('span'), { textContent: euros(total(tickets.find(t => t.iso3 === iso3))) }),
  });
  $('.machine-pays').append(champ.element);
  // De vraies touches, pas des boutons radio : Tab ne s'arrête que sur le radio choisi, et les autres avaient l'air sautées
  function choix(parent, options, choisir) {
    parent.innerHTML = options.map(o => `<button class="pastille" type="button"><span>${o}</span></button>`).join('');
    [...parent.children].forEach((b, i) => b.addEventListener('click', () => choisir(i)));
    return [...parent.children];
  }
  const enfoncer = (b, oui) => b.setAttribute('aria-pressed', String(oui));
  const niveaux = choix($('.machine-niveaux'), NIVEAUX.map(([, nom], i) => `<strong>${'€'.repeat(i + 1)} ${nom}</strong><small></small>`), i => { etat.niveaux.fill(i); changer({ ordre: true }); });
  const postes = choix($('.comparer-postes'), ['Total', ...POSTES.map(p => `<i style="--c: var(${p.couleur})"></i>${p.nom}`)], i => { etat.poste = i ? i - 1 : null; changer({ ordre: true }); });
  const rail = $('.machine-jours input'), nbJours = $('.machine-jours output'), [nbGens, motGens] = $('.machine-gens output').children, [moins, plus] = racine.querySelectorAll('.machine-gens button');
  rail.addEventListener('input', () => { etat.jours = +rail.value; changer(); });
  [moins, plus].forEach((b, i) => b.addEventListener('click', () => { etat.gens = borner(1, GENS, etat.gens + (i ? 1 : -1)); changer(); }));
  $('.machine').addEventListener('submit', ev => ev.preventDefault());

  // ----- Changer quelque chose -----
  // Une demande change les buts, et tout y va ensemble. L'échelle attend la fin du geste : le papier s'allonge vraiment, puis on prend du recul.
  function changer({ ordre = false } = {}) {
    for (const t of tickets) t.vus.forEach((r, k) => { r.but = parJour(t, k); });
    if (debut === null && prete) vus.jours.but = etat.jours;
    vus.gens.but = etat.gens;
    vus.parts.forEach((r, k) => { r.but = etat.poste === null || etat.poste === k ? 1 : 0; });
    vus.retrait.but = etat.poste === null ? 0 : 1;
    if (ordre) ranger();
    clearTimeout(recul);
    recul = setTimeout(() => { vus.echelle.but = cadrer(); reveiller(); }, calme ? 0 : RECUL);
    texter();
    reveiller();
  }
  function ranger() {
    const file = [...tickets].sort((a, b) => exact(a) - exact(b) || total(a) - total(b) || a.nom.localeCompare(b.nom, 'fr'));
    mur.ranger(file); pile.ranger(file);
  }
  // La longueur du ticket le plus cher : un peu plus grande quand tout est plus cher, sans jamais sortir de l'écran
  function cadrer() {
    const max = Math.max(...tickets.map(exact)) * etat.jours * etat.gens;
    return vue.hauteur * (1 - 0.4 * Math.exp(-(Math.log10(max) - 2.16) / 1.47)) / max;
  }
  function imprimer(iso3) {
    if (absent) { absent = null; texter(); }                                                  // un pays est choisi : le mot sur celui qui manque s'en va
    if (iso3 === etat.pays) return;
    etat.pays = iso3;
    noterPays(page, iso3);
    champ.poser(iso3);
    if (prete) imprimante.imprimer();                                                         // avant l'arrivée, le ticket est encore dans la machine : il suffit d'écrire dessus
    mur.choisir(choisi()); pile.choisir(choisi());
    texter();
    reveiller();
  }
  // Les ciseaux : ton budget. brut : la position exacte sous la main, en euros
  function budgeter(budget, brut) {
    if (!montre) { montre = true; vus.budget.raideur = 22; }
    if (etat.budget === null) poser(vus.budget, vus.ciseaux.v / vus.echelle.v);               // ils partent d'où ils sont
    etat.budget = budget;
    if (budget !== null) { if (brut === undefined) vus.budget.but = budget; else poser(vus.budget, brut); } else if (brut !== undefined) poser(vus.ciseaux, brut * vus.echelle.v);
    texter();
    reveiller();
  }

  // ----- Les textes -----
  let annonce = 0, absent = null;                                                             // absent : le pays demandé, quand il n'a pas de prix
  function texter() {
    const t = choisi(), B = etat.budget, n = B === null ? 40 : assez(), reste = B - total(t), k = etat.poste;
    imprimante.remplir({
      nom: t.nom, parJour: `${euros(jour(t))} par jour par personne, moyenne du pays`, duree: voyage(), chambre: `Chambre double à ${euros(2 * parJour(t, 0))} la nuit, payée à deux`,
      note: absent && `${absent} : pas de prix. Choisis un autre pays.`,
      details: POSTES.map((_, i) => `${euros(parJour(t, i))} ${POSTES[i].par}`), choix: etat.niveaux,
      budget: B === null ? null : [[reste < 0 ? 'Il manque' : 'Reste pour l’avion', euros(Math.abs(reste))], tient(t) ? `Assez pour ${jours(tient(t))} avec ${euros(B)}.` : 'Pas assez pour une seule journée.'],
    });
    ecrire(nbGens, String(etat.gens)); ecrire(motGens, etat.gens > 1 ? 'personnes' : 'personne');
    moins.disabled = etat.gens === 1; plus.disabled = etat.gens === GENS;
    rail.value = etat.jours; rail.setAttribute('aria-valuetext', jours(etat.jours));
    niveaux.forEach((b, i) => { enfoncer(b, etat.niveaux.every(v => v === i)); ecrire(b.firstChild.lastChild, `${euros(auNiveau(t, i))} par jour`); });      // ce que chaque style coûte dans le pays choisi
    postes.forEach((b, i) => enfoncer(b, i === (k ?? -1) + 1));

    const file = [...tickets].sort((a, b) => exact(a) - exact(b)), prixDe = x => `${x.nom}, ${euros(compare(x))}`;
    ecrire($('.comparer h2'), k !== null ? `${voyage(` ${POSTES[k].de}`)} dans 40\u00A0pays` : B === null ? 'Le même voyage dans 40\u00A0pays, sans le billet d’avion'
      : n ? `Sans l’avion, ${euros(B)} suffisent pour ${voyage()} dans ${n === 40 ? 'ces 40\u00A0pays' : `${n}\u00A0pays sur\u00A040`}` : `Aucun de ces pays à ${euros(B)} pour ${voyage()}, même sans le billet d’avion`);
    const [aide, suite] = $('.comparer-aide').children;
    ecrire(aide, k !== null ? `Le moins cher : ${prixDe(file[0])}.` : 'Plus le ticket est long, plus le voyage coûte cher.');
    ecrire(suite, k !== null ? `Le plus cher : ${prixDe(file[39])}.` : 'Choisis un pays, ou tire les ciseaux pour changer ton budget.');
    $('.liste ol').setAttribute('aria-label', `Les 40 pays, du moins cher au plus cher${k === null ? '' : `, ${POSTES[k].nom.toLowerCase()} seulement`}. Flèches pour changer de pays, Entrée pour voir son ticket.`);
    echelle.remplir(B, B === null ? 'Sans limite' : `${euros(B)}, assez pour ${n} pays sur 40`, k === null);
    mur.decrire(); pile.decrire();

    clearTimeout(annonce);                                                                    // lu une fois le geste fini
    if (prete) annonce = setTimeout(() => ecrire($('.budget-dit'), `${absent ? `Pas de prix pour ce pays : ${absent}. ` : ''}${t.nom}, ${voyage()} : ${euros(total(t))} sans le billet d’avion.${B === null ? '' : ` ${reste < 0 ? 'Il manque' : 'Il reste'} ${euros(Math.abs(reste))}.`}`), 700);
  }
  function sourcer() {
    const { date_releve: date, usd_pour_un_eur: taux } = releve[0], lien = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
    $('.budget-source').innerHTML = `Dépenses moyennes des voyageurs, tout le pays confondu. ${lien('https://www.budgetyourtrip.com/', 'Budget Your Trip')}, ${date.split('-').reverse().join('/')}. 1\u00A0€\u00A0=\u00A0${taux.replace('.', ',')}\u00A0$ (${lien('https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A', 'BCE')}).`;
  }

  // ----- À chaque image -----
  function avancerTout(dt) {
    let vif = false;
    const bouge = r => { vif = avancer(r, dt) || vif; };
    if (debut !== null) {                                                                     // les jours s'impriment partout à la fois : chaque papier descend à la vitesse de son prix
      debut += dt; vif = true; window.Pages?.animer(1500);                                    // jusqu'aux ciseaux, qui se posent juste après
      const part = (debut - IMPRESSION[0]) / IMPRESSION[1];
      poser(vus.jours, etat.jours * freiner(part));
      vue.sortir(debut / 0.008);
      if (part >= 1) { debut = null; presenter(); }
    }
    [vus.jours, vus.gens, vus.echelle, vus.budget, vus.retrait, ...vus.parts].forEach(bouge);
    for (const t of tickets) t.vus.forEach(bouge);
    if (etat.budget === null) { vus.ciseaux.but = echelle.long; bouge(vus.ciseaux); } else poser(vus.ciseaux, borner(0, echelle.long, vus.budget.v * vus.echelle.v));
    image.echelle = vus.echelle.v;
    image.facteur = facteur();
    image.parts = vus.parts.map(r => r.v);
    image.limite = etat.budget === null || etat.poste !== null ? Infinity : vus.budget.v * vus.echelle.v;
    image.ecrit = debut === null && prete;
    vif = vue.avancer(dt, image) || vif;
    return (prete && imprimante.avancer(dt)) || vif;                                          // avant l'arrivée, le papier attend dans la machine
  }
  const image = { echelle: 0, facteur: 0, parts: [1, 1, 1, 1], limite: Infinity, ecrit: false, filets: [], trace: null };
  let eveille = false, avant = 0, imprimes = 0;                                              // imprimes : les jours déjà sur le papier, à l'image d'avant
  let aDessiner = false, remue = false;                                                      // remue : les papiers bougent. L'eau peut couler toute seule, on ne redessine alors que le mur, qui la montre entre ses tickets
  const cadence = [];
  function dessiner(temps) {
    if (page.hidden) { eveille = false; window.Sound?.papier?.(0); return; }
    const dt = chauffe ? 0.15 : borner(0.001, 0.05, (temps - avant) / 1000), n = Math.max(1, Math.ceil(dt * 120));
    const coulait = !!image.trace, coule = trace?.avancer((temps - avant) / 1000) ?? false;
    image.trace = coule ? trace.canvas : null;
    cadence.push(temps - avant); if (cadence.length > 240) cadence.shift();
    avant = temps;
    let vif = false;
    for (let i = 0; i < n; i++) vif = avancerTout(dt / n) || vif;                              // des pas courts : les papiers restent stables même si l'écran saute une image
    remue = vif || aDessiner; aDessiner = vif;                                                 // une image de plus après l'arrêt : les textes s'y posent bien droits
    if (!remue) {
      if (vue === mur && mur.recopie && (coule || coulait)) mur.dessiner();
      if (coule) requestAnimationFrame(dessiner); else eveille = false;
      return;
    }
    image.filets = echelle.dessiner(vus.echelle.v, vus.ciseaux.v, vus.retrait.v);
    vue.dessiner(vif);
    const bout = imprimante.bout, parts = vus.jours.v * vus.gens.v;
    imprimante.dessiner(choisi().vus.map(r => r.v * parts));
    if (!chauffe) {                                                                           // le bruit de l'imprimante suit le papier
      window.Sound?.papier?.(vif ? Math.max(Math.abs(imprimante.bout - bout) / BRUIT[0], Math.abs(parts - imprimes) / BRUIT[1]) / dt : 0);
      imprimes = parts;
    }
    ecrire(nbJours, jours(Math.round(debut === null || chauffe ? etat.jours : vus.jours.v)));
    if (vif || coule) requestAnimationFrame(dessiner); else eveille = false;
  }
  function demander() {                                                                       // le pays choisi sur une autre page. Sans prix (l'Argentine), le ticket en place reste, et une note dessus dit pourquoi
    const iso3 = paysDemande();
    if (!iso3 || iso3 === etat.pays) return;
    if (tickets.some(t => t.iso3 === iso3)) imprimer(iso3); else { absent = noms.get(iso3) ?? null; noterPays(page, etat.pays); texter(); }
  }
  function lancer() { if (!eveille && !page.hidden) { eveille = true; avant = performance.now(); requestAnimationFrame(dessiner); } }
  function reveiller() { aDessiner = true; lancer(); }

  // ----- La taille : le mur sur grand écran, la liste ailleurs -----
  let taille = '', loupe = 1, attente;
  function agrandir() {                                                // zoom avec les doigts ou le pavé tactile : le navigateur étire les canvas, on les redessine à la bonne finesse
    const l = Math.ceil(visualViewport.scale * 2 - 0.1) / 2;
    if (l === loupe || page.hidden) return;
    loupe = l; vue.affiner(l); reveiller();
  }
  function tailler() {
    const cle = `${racine.clientWidth} ${innerHeight} ${mural.matches} ${devicePixelRatio}`;
    if (!racine.clientWidth || cle === taille) return;
    taille = cle;
    const grand = mural.matches, tel = etroit.matches, e = $('.echelle');
    vue = grand ? mur : pile;
    imprimante.cadrer(grand ? null : DETAILS[+!tel], !grand, grand ? racine.clientHeight - $('.budget-source').offsetTop : 0);
    pile.mesurer({ affichee: !grand, deplie: tel, bord: tel ? 0 : 8, marge: tel ? 16 : 22 });
    if (grand) mur.mesurer(e.offsetLeft - $('.mur').offsetLeft);
    if (loupe > 1) vue.affiner(loupe);
    vue.sortir(debut === null && prete ? Infinity : -1);
    echelle.placer({ debout: grand, zero: vue.TETE, long: vue.hauteur + (grand ? 26 : 0) });
    poser(vus.echelle, cadrer());
    if (etat.budget === null) { poser(vus.ciseaux, echelle.long); }
    reveiller();
  }

  // ----- L'arrivée : les tickets sortent, les jours s'impriment, puis les ciseaux se posent sur un premier budget -----
  let enVue = false;
  function presenter() {
    if (montre || !enVue || debut !== null || chauffe || !prete) return;
    setTimeout(() => {
      if (montre) return;
      montre = true;
      vus.budget.raideur = 5;
      if (etat.budget === null) { poser(vus.budget, vus.ciseaux.v / vus.echelle.v); etat.budget = BUDGET; texter(); }
      vus.budget.but = BUDGET;
      reveiller();
      setTimeout(() => { vus.budget.raideur = 22; }, 1800);
    }, calme ? 0 : 500);
  }
  new IntersectionObserver(liste => { enVue = liste.at(-1).isIntersecting; presenter(); }, { threshold: 0.5 }).observe($('.echelle'));
  // À la toute première visite, la carte graphique prépare ses programmes de dessin : jusqu'à 0,2 s chacun, écran figé. Au milieu de l'arrivée, ça se voyait.
  // L'arrivée est donc jouée une fois en accéléré, cachée. Quand les images s'enchaînent, elle est jouée pour de vrai.
  const prochaine = () => new Promise(requestAnimationFrame), partir = () => { debut = 0; vue.rentrer(); imprimante.rejouer(); reveiller(); };
  async function arriver() {
    const zone = $('.ticket-zone'), cache = Object.assign(document.createElement('div'), { className: 'cache' });
    Object.assign(cache.style, { left: `${zone.offsetLeft - 16}px`, top: `${zone.offsetTop}px`, width: `${zone.offsetWidth + 32}px`, height: `${zone.offsetHeight}px` });
    racine.append(cache); racine.classList.add('echauffe');
    chauffe = true;
    partir();
    let vu = await prochaine(), suite = 0;
    for (const fin = vu + 2500; suite < 6 && vu < fin;) { const t = await prochaine(); suite = debut === null && t - vu < 40 ? suite + 1 : 0; vu = t; }
    chauffe = false;
    partir();
    await prochaine();
    cache.remove(); racine.classList.remove('echauffe');
  }
  async function ouvrir() {
    if (prete || page.hidden) return;
    prete = true;
    if (calme) { poser(vus.jours, etat.jours); vue.sortir(); } else await arriver();
    if (vue === pile && etat.budget === null) { etat.budget = BUDGET; poser(vus.budget, echelle.long / vus.echelle.v); texter(); }      // la page défile : le texte dit déjà le budget, les ciseaux attendent d'être à l'écran
    presenter();
    reveiller();
  }

  sourcer();
  champ.poser(etat.pays);
  ranger();
  mur.choisir(choisi()); pile.choisir(choisi());
  changer();
  await mur.pret();
  await document.fonts.load('700 14px "Bricolage Grotesque"').catch(() => {});                 // les noms sont peints dans le dessin : il leur faut la police
  new ResizeObserver(tailler).observe(racine);
  mural.addEventListener('change', tailler);
  window.visualViewport?.addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(agrandir, 120); });
  page.addEventListener('page:entree', () => { if (!prete) demander(); tailler(); if (window.visualViewport) agrandir(); reveiller(); });
  page.addEventListener('page:prete', () => { demander(); ouvrir(); });
  if (!page.hidden) demander();
  tailler();
  if (!page.hidden && !page.inert) setTimeout(ouvrir, calme ? 0 : 300);
  window.Budget = { etat, vus, changer, imprimer, budgeter, total, tickets, mur, pile, cadence, viser: iso3 => mur.viser(tickets.find(t => t.iso3 === iso3) ?? null), repos: () => prete && debut === null && !(eveille && (remue || aDessiner)), get debut() { return debut; } };
}

demarrer().catch(e => {
  console.warn('Budget indisponible', e);
  racine.classList.add('en-panne-budget');
  $('.budget-panne').hidden = false;
}).finally(() => { delete page.dataset.attendre; });
