// ===== Ton ticket : le pays choisi, en grand. Il sort de la machine, et l'ancien se décroche =====
// Le texte et les touches sont du HTML, posés sur un papier dessiné en SVG. La barre montre la part de chaque dépense, avec les couleurs des petits tickets.
import { ressort, avancer, poser, borner, freiner, calme } from './ressort.js';

// ----- Réglages -----
const TETE   = 94;                     // px : le nom du pays, le prix d'une journée et celui de la chambre
const LIGNE  = [40, 48];               // px : une ligne, à la souris puis au doigt
const BAS    = 620;                    // px : sous cette hauteur, le papier garde sa taille et son contenu défile, avec une barre dans sa marge
const AISE   = 47;                     // px : une ligne, quand il défile
const LARGE  = 84;                     // px : une ligne au plus. Sur un grand écran, le ticket s'arrête au lieu d'étirer du vide
const PIED   = 30;                     // px : le bas dentelé, qui ne défile pas
const BORD   = 18;                     // px : la marge gauche du papier
const BARRE  = [2, 22, 36];            // px : la barre de couleur couchée au-dessus des lignes : son haut, sa hauteur, la place qu'elle prend
const MARGE  = 30;                     // px : la marge droite quand il défile, pour la barre. La même que --droite dans budget.css
const DENT   = [13, 7];                // px : largeur et hauteur d'une dent, en bas du papier
const EPAIS  = 5;                      // px : épaisseur du papier, vers la gauche et vers le bas comme les lettres du titre
const COTES  = [20, 50000];            // euros : le papier est au plus court à 20 €, au plus long à 50 000 €
const PAR_JOUR = 17;                   // px : en tirant le bas du ticket, un jour de plus tous les 17 px
const TIRAGE = [1.5, 0.95];            // secondes : la première impression, puis les suivantes

const NS = 'http://www.w3.org/2000/svg';
const ecrire = (e, t) => { if (e.textContent !== t) e.textContent = t; };

// Une ligne de dents, de gauche à droite, à la hauteur y
function dents(large, y, dx = 0) {
  const n = Math.round(large / DENT[0]), l = large / n;
  let d = '';
  for (let i = 0; i < n; i++) d += `L${((i + 0.5) * l + dx).toFixed(1)} ${(y + DENT[1]).toFixed(1)}L${((i + 1) * l + dx).toFixed(1)} ${y.toFixed(1)}`;
  return d;
}
const papier = (large, H, dx = 0) => `M${dx} -12L${dx} ${H.toFixed(1)}${dents(large, H, dx)}L${large + dx} -12Z`;

// postes : [{ nom, couleur }] ; niveaux : [nom] ; tons : { encre, papier, bandes }
// changerNiveau(poste, niveau) ; jours : { lire(), changer(n), max } ; reveiller() relance le dessin
export function creerImprimante({ zone, postes, niveaux, tons, euros, changerNiveau, jours, reveiller }) {
  const balance = ressort(0, 5.5, 0.16, 0.01), tire = ressort(0, 13, 0.7, 0.1);      // degrés, puis px de papier tiré en trop
  const sortie = { t: calme ? 1 : 0, duree: TIRAGE[0] };
  let bout = calme ? 0 : -40;                                     // px de papier déjà sortis de la machine : budget.js en tire le bruit de l'imprimante
  let numero = 0, vu = '', somme = 0, fixe = null, libre = 34, rang = LIGNE[0], tenu = null, T = creer();      // tenu : la hauteur voulue pendant qu'on tire

  const bas = () => fixe === null && zone.clientHeight < BAS;      // écran bas : l'intérieur du ticket défile

  function creer() {
    const e = document.createElement('div');
    e.className = 'ticket';
    numero++;
    e.innerHTML = `<svg class="ticket-papier" aria-hidden="true"></svg>
      <div class="ticket-tete"><h2></h2><p></p><p></p></div>
      <div class="ticket-vue"><svg class="ticket-dessin" aria-hidden="true"></svg>
      <div class="ticket-postes">${postes.map(({ nom, couleur }) => `<div class="ticket-ligne"><p><span><i style="--c:${couleur}"></i>${nom}</span><small></small></p>
        <span class="euros" role="group" aria-label="${nom} : niveau">${niveaux.map(n => `<button type="button" title="${nom} : ${n.toLowerCase()}" aria-label="${n}">€</button>`).join('')}</span><b></b></div>`).join('')}</div>
      <div class="ticket-pied">
        <p class="ticket-total"><span>Sur place<small class="ticket-duree"></small></span><b></b></p>
        <p class="ticket-vol"><span>Billet d’avion</span><b>non compris</b></p>
        <div class="ticket-budget"><div><p><span></span><b></b></p><p></p></div></div>
      </div></div>
      <button class="tirette" type="button">+ 1 jour</button>`;
    const $ = s => e.querySelector(s), svg = $('.ticket-papier'), dessin = $('.ticket-dessin');
    const tracer = (balise, attributs, ou = svg) => { const x = document.createElementNS(NS, balise); for (const [c, v] of Object.entries(attributs)) x.setAttribute(c, v); ou.append(x); return x; };
    const t = {
      e, svg, vue: $('.ticket-vue'), nom: $('h2'), parJour: $('.ticket-tete p'), chambre: $('.ticket-tete p:last-child'), postes: $('.ticket-postes'), pied: $('.ticket-pied'), budget: $('.ticket-budget'), tirette: $('.tirette'),
      total: $('.ticket-total b'), duree: $('.ticket-duree'), hauteur: 0,
      lignes: [...e.querySelectorAll('.ticket-ligne')].map(l => ({ l, detail: l.querySelector('small'), somme: l.querySelector(':scope > b'), niveaux: [...l.querySelectorAll('.euros button')] })),
      bloc: tracer('path', { fill: tons.encre, stroke: tons.encre, 'stroke-width': 5, 'stroke-linejoin': 'round' }),
      blanc: tracer('path', { fill: tons.papier }),
      bandes: tons.bandes.map(c => tracer('path', { fill: c })),
      ombres: [26, 21].map((height, i) => tracer('rect', { y: -10, height, fill: tons.bandes[i] })),               // l'ombre de la machine sur le papier, en deux tons : la foncée contre la machine
      parts: postes.map(({ couleur }) => tracer('rect', { y: BARRE[0], height: BARRE[1], fill: couleur, stroke: tons.encre, 'stroke-width': 2 }, dessin)),
      pli: tracer('path', { fill: 'none', stroke: tons.encre, 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, dessin),
    };
    t.lignes.forEach(({ niveaux: n }, k) => n.forEach((b, i) => b.addEventListener('click', () => changerNiveau(k, i))));
    tirer(t.tirette);
    zone.append(e);
    new ResizeObserver(() => { vu = ''; reveiller(); }).observe(t.pied);              // le bas s'ouvre pour montrer ton budget : le papier s'allonge avec lui
    return t;
  }

  // Le bas du ticket : un clic ajoute un jour. Tiré, il déroule du papier, un jour tous les 17 px, puis se remet en place.
  function tirer(e) {
    let depart = null, bouge = false;
    e.addEventListener('pointerdown', ev => { depart = { y: ev.clientY, jours: jours.lire(), hauteur: T.hauteur }; bouge = false; e.setPointerCapture(ev.pointerId); });
    e.addEventListener('pointermove', ev => {
      if (!depart) return;
      const d = ev.clientY - depart.y;
      bouge ||= Math.abs(d) > 5;
      if (!bouge) return;
      jours.changer(borner(1, jours.max, depart.jours + Math.round(d / PAR_JOUR)), true);
      tenu = depart.hauteur + d;
      balance.vitesse += ev.movementX * 0.05;
      reveiller();
    });
    const lacher = () => { depart = tenu = null; tire.but = 0; reveiller(); };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(type, lacher);
    e.addEventListener('click', () => { if (!bouge) jours.changer(Math.min(jours.max, jours.lire() + 1)); bouge = false; });
  }

  // La hauteur suit le prix, sans jamais sortir de la page. Pendant qu'on tire, le bas du papier reste sous la main.
  function mesurer() {
    const pied = T.pied.offsetHeight, serre = bas(), mini = BARRE[2] + postes.length * (serre ? AISE : rang), place = fixe ?? Math.min(BARRE[2] + postes.length * LARGE, zone.clientHeight - TETE - pied - libre);
    const part = borner(0, 1, Math.log(Math.max(1, somme) / COTES[0]) / Math.log(COTES[1] / COTES[0]));
    const lignes = serre ? mini : mini + Math.max(0, place - mini) * part;
    const vue = serre ? Math.min(lignes + pied, zone.clientHeight - TETE - PIED - libre) : lignes + pied, fin = serre ? PIED : 0;      // la hauteur montrée entre l'en-tête et le bas dentelé
    if (tenu !== null) poser(tire, borner(-90, 190, tenu - TETE - vue - fin));
    T.hauteur = TETE + vue + fin + tire.v;
    T.e.classList.toggle('defile', serre);
    T.vue.style.height = serre ? `${(vue + tire.v).toFixed(1)}px` : '';
    return serre ? lignes : lignes + tire.v;
  }

  return {
    // dessous : la hauteur prise par la source, en bas de la page. Le ticket s'arrête au-dessus.
    // place : la hauteur donnée aux quatre lignes quand la page défile. null : le ticket remplit la hauteur de sa zone. doigt : des lignes plus hautes.
    cadrer(place, doigt, dessous = 0) { fixe = place; libre = dessous + 26; rang = LIGNE[+doigt]; if (place === null) zone.style.height = ''; vu = ''; },

    // Les textes. voyage : { nom, parJour, duree, details: [prix d'une journée], choix: [niveau], budget: null ou [ligne, phrase] }
    // note : ce qu'il faut dire en premier, à la place de la chambre
    remplir({ nom, parJour, chambre, note, duree, details, choix, budget }) {
      ecrire(T.nom, nom); ecrire(T.chambre, note || chambre); ecrire(T.parJour, parJour); ecrire(T.duree, duree);
      T.chambre.classList.toggle('note', !!note);
      T.lignes.forEach(({ detail, niveaux: n }, k) => {
        ecrire(detail, details[k]);
        n.forEach((b, i) => { b.classList.toggle('plein', i <= choix[k]); b.setAttribute('aria-pressed', String(i === choix[k])); });
      });
      T.budget.classList.toggle('ouvert', !!budget);
      if (budget) [...T.budget.firstChild.children].forEach((p, i) => { if (!i) { ecrire(p.firstChild, budget[i][0]); ecrire(p.lastChild, budget[i][1]); } else ecrire(p, budget[i]); });
      T.tirette.disabled = jours.lire() >= jours.max;
      vu = '';
    },

    // L'ancien ticket se décroche et tombe, le nouveau sort de la machine
    imprimer() {
      if (calme) return;
      const vieux = T.e, tour = (numero % 2 ? -1 : 1) * (7 + (numero * 5) % 7);
      vieux.inert = true; vieux.setAttribute('aria-hidden', 'true'); vieux.style.zIndex = 2;
      vieux.animate([{ transform: `translateY(0) rotate(${balance.v}deg)` }, { transform: `translateY(${zone.clientHeight + 160}px) rotate(${tour}deg)` }],
        { duration: 620, easing: 'cubic-bezier(.45, 0, .9, .5)' }).onfinish = () => vieux.remove();
      T = creer();
      sortie.t = 0; sortie.duree = TIRAGE[1]; bout = -40;
      poser(tire, 0); poser(balance, 0); balance.vitesse = 5;
    },
    rejouer() { if (!calme) { sortie.t = 0; sortie.duree = TIRAGE[0]; bout = -40; } },
    get bout() { return bout; },

    avancer(dt) {
      let vif = false;
      if (sortie.t < 1) { sortie.t = Math.min(1, sortie.t + dt / sortie.duree); vif = true; }
      vif = avancer(balance, dt) || vif;
      return avancer(tire, dt) || vif;
    },

    // valeurs : le prix de chaque poste à cet instant, en euros. Rien n'est redessiné si rien n'a changé.
    dessiner(valeurs) {
      const large = zone.clientWidth, etat = `${large} ${zone.clientHeight} ${sortie.t} ${balance.v} ${tire.v} ${tenu} ${valeurs}`;
      if (etat === vu || !large) return;
      somme = valeurs.reduce((s, v) => s + v, 0);
      const long = mesurer(), H = T.hauteur;
      T.postes.style.height = `${long.toFixed(1)}px`;
      if (fixe !== null) zone.style.height = `${H.toFixed(0)}px`;

      const droite = large - (bas() ? MARGE : BORD), ecart = (long - BARRE[2]) / valeurs.length;
      let x = BORD;
      valeurs.forEach((v, k) => {
        const { l, somme: s } = T.lignes[k], w = (droite - BORD) * (somme > 0.01 ? v / somme : 1 / valeurs.length);
        l.style.transform = `translateY(${(BARRE[2] + (k + 0.5) * ecart).toFixed(1)}px)`;      // les lignes se partagent la hauteur
        ecrire(s, euros(v));
        T.parts[k].setAttribute('x', x.toFixed(1)); T.parts[k].setAttribute('width', Math.max(0, w).toFixed(1));
        x += w;
      });
      ecrire(T.total, euros(valeurs.reduce((s, v) => s + Math.round(v), 0)));       // la somme des lignes affichées

      T.blanc.setAttribute('d', papier(large, H));
      T.bloc.setAttribute('d', Array.from({ length: EPAIS + 1 }, (_, i) => papier(large, H + 2 * i, -1.2 * i)).join(''));
      T.bandes.forEach((p, i) => {                                                  // deux bandes grises, comme en bas des lettres
        const haut = H - 17 + 8 * i, retour = dents(large, H).split('L').slice(1, -1).reverse().map(q => `L${q}`).join('');
        p.setAttribute('d', `M0 ${haut.toFixed(1)}${dents(large, haut)}L${large} ${H.toFixed(1)}${retour}L0 ${H.toFixed(1)}Z`);
      });
      T.ombres.forEach(o => o.setAttribute('width', large));
      T.pli.setAttribute('d', `M${BORD} ${(long + 9).toFixed(1)}H${droite}`);
      T.svg.setAttribute('width', large); T.svg.setAttribute('height', H);
      T.e.style.height = `${H.toFixed(1)}px`;

      const cache = (H + 40) * (1 - freiner(sortie.t));
      bout = H - cache;
      T.e.style.transform = `translateY(${(-cache).toFixed(1)}px) rotate(${balance.v.toFixed(3)}deg)`;
      vu = etat;
    },
  };
}
