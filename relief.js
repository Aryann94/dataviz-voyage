// ===== Titres en relief : la recette de VOYAGE (TITLE dans scene.js), pour les titres HTML =====
// Chaque lettre est peinte dans son propre dessin : extrusion et contour encre, dégradé clair, deux bandes grises en bas.
// Le texte HTML, transparent, garde la place de la lettre. La première lettre passe devant les suivantes, comme sur l'accueil.
const REPOS   = { fond: ['#FFFFFF', '#FDF1D7'], bandes: [[0.03, '#A39A8C'], [0.06, '#CFC6B5']] };      // le dégradé de haut en bas, puis les bandes : [hauteur, couleur], en parts de la taille du texte
const PRISE   = { fond: ['#FBE1C3', '#F2BB95'], bandes: [[0.03, '#9A6848'], [0.06, '#CB946F']] };      // la même lettre quand on la sélectionne : l'orange du site
const ZONE    = 0.3;                                       // les bandes restent dans le bas des lettres
const ENCRE   = '#0D0D33';
const CONTOUR = 0.03;
const OMBRE   = [-0.035, 0.07];                            // extrusion : vers la gauche et vers le bas
const MARGE   = 0.13;                                      // place autour de la lettre pour le contour et l'extrusion
const DPR_MAX = 2;

const police = px => `400 ${px}px Evori`;
const mesure = document.createElement('canvas').getContext('2d');
const calque = document.createElement('canvas');

function peindre(lettre, px) {
  const dpr = Math.min(devicePixelRatio || 1, DPR_MAX), p = px * dpr, l = lettre.dataset.l, { fond, bandes } = lettre.prise ? PRISE : REPOS;
  mesure.font = police(p);
  const m = mesure.measureText(l), corps = mesure.measureText('E').actualBoundingBoxAscent;
  const marge = Math.ceil(p * MARGE), y = Math.ceil(m.actualBoundingBoxAscent) + marge;
  const cv = lettre.querySelector('canvas'), g = cv.getContext('2d');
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
    g.strokeText(l, x, yy); g.fillText(l, x, yy);
  }
  const o = calque.getContext('2d'), clair = o.createLinearGradient(0, y - corps, 0, y);
  clair.addColorStop(0, fond[0]); clair.addColorStop(1, fond[1]);
  o.font = police(p); o.fillStyle = clair; o.fillText(l, marge, y);
  o.save();
  o.globalCompositeOperation = 'source-atop';
  o.beginPath(); o.rect(0, Math.round(y - corps * (l === '?' ? 0.24 : ZONE)), L, H); o.clip();
  o.fillStyle = bandes[0][1]; o.fillText(l, marge, y);
  bandes.forEach(([haut], i) => { o.fillStyle = bandes[i + 1]?.[1] ?? clair; o.fillText(l, marge, y - p * haut); });
  o.restore();
  g.drawImage(calque, 0, 0);
}

function peindreTitre(titre) {
  const px = parseFloat(getComputedStyle(titre).fontSize);
  if (!prete || !titre.offsetWidth) return;
  if (Math.abs(px - (titre._px || 0)) < 0.5) return;       // déjà peint à cette taille
  titre._px = px;
  titre.querySelectorAll('.lettre').forEach(l => peindre(l, px));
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

// Les lecteurs d'écran lisent le texte entier, pas les lettres. vivant : une lettre survolée rebondit.
export function creerRelief(balise, texte, { classe = '', vivant = false, ...attributs } = {}) {
  const e = document.createElement(balise);
  e.className = `relief ${classe}`;
  e.setAttribute('aria-label', texte);
  for (const [cle, valeur] of Object.entries(attributs)) e.setAttribute(cle, valeur);
  let rang = [...texte].length;
  for (const mot of texte.toLocaleUpperCase('fr').split(' ')) {
    if (e.firstChild) e.append(' ');                         // un vrai espace : la sélection et la copie gardent les mots séparés
    const m = document.createElement('span');
    m.className = 'mot'; m.setAttribute('aria-hidden', 'true');
    for (const l of mot) {
      const s = document.createElement('span');
      s.className = 'lettre'; s.dataset.l = l; s.textContent = l; s.style.zIndex = rang--;
      s.append(document.createElement('canvas'));
      if (vivant) s.addEventListener('pointerenter', () => {
        gsap.timeline({ overwrite: true }).to(s, { yPercent: -9, duration: 0.16, ease: 'power2.out' }).to(s, { yPercent: 0, duration: 0.9, ease: 'elastic.out(1, .35)' });
      });
      m.append(s);
    }
    e.append(m);
  }
  suivi.observe(e);
  pret.then(() => peindreTitre(e));
  return e;
}
