// ===== Titres en relief : la recette de VOYAGE (TITLE dans scene.js), pour les titres HTML =====
// Chaque lettre est peinte dans son propre dessin : extrusion et contour encre, dégradé clair, deux bandes grises en bas.
// Le texte HTML, transparent, garde la place de la lettre. La première lettre passe devant les suivantes, comme sur l'accueil.
const REPOS   = { fond: ['#FFFFFF', '#FDF1D7'], bandes: [[0.03, '#A39A8C'], [0.06, '#CFC6B5']] };      // le dégradé de haut en bas, puis les bandes : [hauteur, couleur], en parts de la taille du texte
const PRISE   = { fond: ['#FBE1C3', '#F2BB95'], bandes: [[0.03, '#9A6848'], [0.06, '#CB946F']] };      // la même lettre quand on la sélectionne : l'orange du site
const ZONE    = 0.3;                                       // les bandes restent dans le bas des lettres
export const COTES = [-0.6, 0, 0.6];                      // la lettre claire est aussi décalée sur les côtés : sans cela, les bandes remontent le long des bords penchés (A, V)
const ENCRE   = '#0D0D33';
const CONTOUR = 0.03;
const OMBRE   = [-0.035, 0.07];                            // extrusion : vers la gauche et vers le bas
const MARGE   = 0.13;                                      // place autour de la lettre pour le contour et l'extrusion
const DPR_MAX = 2;
// Le P du logo (img/logo.svg), à la place d'une lettre : ses bords dans le dessin d'origine, et la même recette par-dessus.
// Le fichier a un trait de 1 autour de la forme : il referme la pointe de l'entaille, donc on le peint aussi
const LOGO = { trace: new Path2D('M7 11L27.5 7.5C5 13.5289 3 15.5553 3 29L6.60676 28.5492C9.11657 28.2354 11 26.1019 11 23.5726V21C11 19.3431 12.3431 18 14 18H21H23C26.3137 18 29 15.3137 29 12C29 7.58172 25.4183 4 21 4H20H7V11Z'), trait: 1, gauche: 2.5, large: 27, haut: 26, bas: 29.5 };

const police = px => `400 ${px}px Evori`;
const mesure = document.createElement('canvas').getContext('2d');
const calque = document.createElement('canvas');
const PAPIER = { willReadFrequently: true };             // peint par le processeur : à la toute première visite, la carte graphique s'arrêtait 0,5 s pour apprendre à dessiner ces lettres

const largeurLogo = () => { mesure.font = police(1000); return (LOGO.large * (mesure.measureText('E').actualBoundingBoxAscent - 1) / LOGO.haut) / 1000 + CONTOUR; };      // en parts de la taille du texte

function peindre(lettre, px) {
  const dpr = Math.min(devicePixelRatio || 1, DPR_MAX), p = px * dpr, l = lettre.dataset.l, { fond, bandes } = lettre.prise ? PRISE : REPOS;
  mesure.font = police(p);
  const corps = mesure.measureText('E').actualBoundingBoxAscent, ech = (corps - 1) / LOGO.haut, logo = !!lettre.dataset.logo, t = mesure.measureText(l);
  const m = logo ? { width: LOGO.large * ech + p * CONTOUR, actualBoundingBoxAscent: corps, actualBoundingBoxDescent: 0, fontBoundingBoxAscent: t.fontBoundingBoxAscent, fontBoundingBoxDescent: t.fontBoundingBoxDescent } : t;
  if (logo) Object.assign(lettre.style, { width: `${m.width / p}em` });
  const marge = Math.ceil(p * MARGE), y = Math.ceil(m.actualBoundingBoxAscent) + marge;
  const cv = lettre.querySelector('canvas'), g = cv.getContext('2d', PAPIER);
  // Écrire la lettre, ou poser le logo à sa place. Le tracé est mis à sa taille d'abord : agrandir le canvas agrandirait aussi le dégradé
  const pose = (x, yy) => { const t = new Path2D(); t.addPath(LOGO.trace, new DOMMatrix([ech, 0, 0, ech, x - LOGO.gauche * ech, yy - LOGO.bas * ech])); return t; };
  const plein = (c, x, yy) => {
    if (!logo) return c.fillText(l, x, yy);
    const t = pose(x, yy);
    c.save(); c.strokeStyle = c.fillStyle; c.lineWidth = LOGO.trait * ech; c.lineJoin = 'miter'; c.miterLimit = 4; c.fill(t); c.stroke(t); c.restore();
  };
  const contour = (c, x, yy) => {
    if (!logo) return c.strokeText(l, x, yy);
    c.save(); c.lineWidth += LOGO.trait * ech; c.stroke(pose(x, yy)); c.restore();
  };
  const L = Math.ceil(m.width) + 2 * marge, H = y + Math.ceil(m.actualBoundingBoxDescent) + marge;
  cv.width = calque.width = L; cv.height = calque.height = H;
  // Où tombe la ligne de base dans la case de la lettre (hauteur de ligne : voir .relief)
  const base = (px * parseFloat(getComputedStyle(lettre).lineHeight) / px - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / dpr) / 2 + m.fontBoundingBoxAscent / dpr;
  Object.assign(cv.style, { left: `${-marge / dpr / px}em`, top: `${(base - y / dpr) / px}em`, width: `${L / dpr / px}em`, height: `${H / dpr / px}em` });

  g.font = police(p); g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = ENCRE; g.lineWidth = 2 * p * CONTOUR;
  const pas = Math.max(8, Math.ceil(p * OMBRE[1]));        // un pas par pixel : bord lisse
  for (let k = pas; k >= 0; k--) {
    const x = marge + p * OMBRE[0] * k / pas, yy = y + p * OMBRE[1] * k / pas;
    contour(g, x, yy); plein(g, x, yy);
  }
  const o = calque.getContext('2d', PAPIER), clair = o.createLinearGradient(0, y - corps, 0, y);
  clair.addColorStop(0, fond[0]); clair.addColorStop(1, fond[1]);
  o.font = police(p); o.fillStyle = clair; plein(o, marge, y);
  o.save();
  o.globalCompositeOperation = 'source-atop';
  o.beginPath(); o.rect(0, Math.round(y - corps * (l === '?' ? 0.24 : ZONE)), L, H); o.clip();
  o.fillStyle = bandes[0][1]; plein(o, marge, y);
  bandes.forEach(([haut], i) => { o.fillStyle = bandes[i + 1]?.[1] ?? clair; for (const c of COTES) plein(o, marge + p * haut * c * (l === 'Q' ? 0.3 : 1), y - p * haut); });
  o.restore();
  g.drawImage(calque, 0, 0);
}

function peindreTitre(titre) {
  const px = parseFloat(getComputedStyle(titre).fontSize);
  if (!prete || !titre.offsetWidth) return;
  if (Math.abs(px - (titre._px || 0)) < 0.5) return;       // déjà peint à cette taille
  if (titre._tard && !titre._px) { attendre(titre); return; }
  titre._px = px;
  titre.querySelectorAll('.lettre').forEach(l => peindre(l, px));
}
// Les titres qu'on ne voit pas en arrivant : une lettre par image, une fois la page ouverte. Tous d'un coup, ils la retardaient
const file = [];
async function attendre(titre) {
  if (file.includes(titre)) return;
  if (file.push(titre) > 1) return;
  for (; file.length; file.shift()) {
    const t = file[0], page = t.closest('.page');
    while (page?.matches('[data-attendre], [data-suite]') && !page.hidden || window.Pages?.occupe) await new Promise(r => setTimeout(r, 60));
    if (page?.hidden || t._px || !t.isConnected) continue;      // cachée : ResizeObserver la redemandera quand elle s'ouvrira
    const taille = () => parseFloat(getComputedStyle(t).fontSize);
    for (let px = 0; !t._px && Math.abs(taille() - px) >= 0.5;) {      // la taille a changé pendant qu'on peignait : on reprend. Sinon les lettres restaient trop bas
      px = taille();
      for (const l of t.querySelectorAll('.lettre')) { await new Promise(r => requestAnimationFrame(() => setTimeout(r))); if (t._px || Math.abs(taille() - px) >= 0.5) break; peindre(l, px); }
      if (Math.abs(taille() - px) < 0.5) t._px ||= px;
    }
  }
}
// Les titres d'une page encore cachée, une lettre à la fois. Un titre dont la taille dépend de sa boîte sera repeint à l'ouverture
export async function peindreDAvance(page, souffler) {
  await pret;
  for (const titre of page.querySelectorAll('.relief')) {
    const px = parseFloat(getComputedStyle(titre).fontSize);
    if (!prete || titre._px || !(px > 0)) continue;
    for (const l of titre.querySelectorAll('.lettre')) { await souffler(); if (titre._px) break; peindre(l, px); }
    titre._px ||= px;
  }
}
const suivi = new ResizeObserver(liste => liste.forEach(({ target }) => peindreTitre(target)));
// La feuille de style qui déclare la police peut arriver après ce script : on attend que la police soit vraiment là
let prete = false;
const pret = (async () => {
  for (let i = 0; i < 200; i++) {
    try { if ((await document.fonts.load('100px Evori')).length) { prete = true; return; } } catch { return; }
    await new Promise(r => setTimeout(r, 30));
  }
})();

// ----- Sélectionner un titre : son texte est transparent sous le dessin, alors c'est le dessin des lettres prises qui change de couleur -----
document.addEventListener('selectionchange', () => {
  const s = getSelection(), plage = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  for (const l of document.querySelectorAll('.lettre')) {
    const t = l.firstChild, prise = !!plage && plage.comparePoint(t, 0) === 0 && plage.comparePoint(t, 1) === 0, px = l.closest('.relief')._px;
    if (prise === !!l.prise || !px) continue;
    l.prise = prise;
    peindre(l, px);
  }
});
// Copié, un titre donne son texte seul : avec sa mise en forme, il arriverait transparent dans un document
document.addEventListener('copy', ev => {
  const s = getSelection();
  if (s.isCollapsed || ![...document.querySelectorAll('.lettre')].some(l => l.prise)) return;
  ev.clipboardData.setData('text/plain', s.toString());
  ev.preventDefault();
});

// Les lecteurs d'écran lisent le texte entier, pas les lettres. vivant : une lettre survolée rebondit. tard : ce titre est loin du haut de la page, il se peint après son ouverture. logo : les rangs des lettres remplacées par le P du logo.
export function creerRelief(balise, texte, { classe = '', vivant = false, tard = false, logo = [], ...attributs } = {}) {
  const e = document.createElement(balise);
  e.className = `relief ${classe}`;
  e.setAttribute('aria-label', texte);
  e._tard = tard;
  for (const [cle, valeur] of Object.entries(attributs)) e.setAttribute(cle, valeur);
  let rang = [...texte].length;
  for (const mot of texte.toLocaleUpperCase('fr').split(' ')) {
    if (e.firstChild) e.append(' ');                         // un vrai espace : la sélection et la copie gardent les mots séparés
    const m = document.createElement('span');
    m.className = 'mot'; m.setAttribute('aria-hidden', 'true');
    for (const l of mot) {
      const s = document.createElement('span');
      s.className = 'lettre'; s.dataset.l = l; s.textContent = l; s.style.zIndex = rang--;
      if (logo.includes(e.querySelectorAll('.lettre').length + m.childElementCount)) s.dataset.logo = 1;
      const dessin = document.createElement('canvas');
      s.append(dessin);
      // C'est le dessin qui rebondit, pas la lettre : la page peut la déplacer au même moment (pied de page, arrivée d'un titre) sans que l'un efface l'autre
      if (vivant) s.addEventListener('pointerenter', () => {
        gsap.killTweensOf(dessin);
        gsap.timeline().to(dessin, { yPercent: -7, duration: 0.16, ease: 'power2.out' }).to(dessin, { yPercent: 0, duration: 0.9, ease: 'elastic.out(1, .35)' });
      });
      m.append(s);
    }
    e.append(m);
  }
  suivi.observe(e);
  pret.then(() => { for (const l of e.querySelectorAll('[data-logo]')) l.style.width ||= `${largeurLogo()}em`; peindreTitre(e); });      // le P du logo a sa largeur avant d'être peint : le pied de page mesure le mot entre les deux
  return e;
}
