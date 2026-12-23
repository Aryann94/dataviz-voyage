// ===== Compteur d'images, pour savoir si une page bloque : ajoute ?fps à la fin de l'adresse. Sans ça, ce fichier n'est jamais chargé =====
// Un écran affiche 60, 120 ou 144 images par seconde. Une image qui reste plus de 50 ms se remarque : c'est un blocage.
const BLOCAGE = 50, VUES = 90, RYTHME = 250;       // ms ; images dans le petit graphique ; ms entre deux mises à jour
const boite = Object.assign(document.createElement('button'), { type: 'button', title: 'Le chargement n’est pas compté. Un clic remet à zéro.' });
boite.innerHTML = '<b style="font-size:18px"></b> images par seconde <canvas width="90" height="22" style="float:right"></canvas><br><span></span>';
boite.style.cssText = 'position:fixed;z-index:99;top:12px;right:12px;width:270px;padding:6px 10px;font:600 12px/1.35 var(--font-text);text-align:left;color:var(--ink);background:var(--cream);border:2px solid var(--ink);border-radius:10px;cursor:pointer';
document.body.append(boite);
const [chiffre, dessin, , bilan] = boite.children, crayon = dessin.getContext('2d'), encre = getComputedStyle(boite).color;
let images = [], avant = 0, ecrit = 0, pire = 0, blocages = 0;
boite.addEventListener('click', () => { pire = blocages = 0; });
document.addEventListener('visibilitychange', () => { avant = 0; });                // un onglet caché ne dessine plus : ce n'est pas un blocage

requestAnimationFrame(function compter(t) {
  requestAnimationFrame(compter);
  if (avant) {
    const duree = t - avant, charge = document.querySelector('.page:not([hidden])[data-attendre], .echauffe');      // la page se prépare : rien ne bouge encore à l'écran
    images.push([t, duree]);
    if (!charge) { pire = Math.max(pire, duree); blocages += duree > BLOCAGE; }
  }
  avant = t;
  if (t - ecrit < RYTHME) return;
  ecrit = t;
  chiffre.textContent = images.filter(i => t - i[0] < 1000).length;
  bilan.textContent = `${blocages ? `${blocages} blocage${blocages > 1 ? 's' : ''}` : 'Aucun blocage'}, pire image : ${Math.round(pire)} ms`;
  images = images.slice(-Math.max(VUES, 200));
  crayon.clearRect(0, 0, VUES, 22);
  images.slice(-VUES).forEach(([, d], i) => { crayon.fillStyle = d > BLOCAGE ? '#C8452B' : encre; const h = Math.min(22, Math.max(2, d * 0.44)); crayon.fillRect(i, 22 - h, 1, h); });
});
