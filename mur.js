// ===== Le mur : 40 tickets suspendus, du moins cher au plus cher. Plus le papier est long, plus le voyage coûte cher =====
// Dessiné sur grand écran, par la carte graphique (mur-gl.js), ou dans un canvas ordinaire quand elle ne sait pas faire. Sur téléphone et au clavier, la même chose est dans liste.js.
import { ressort, avancer, poser, borner, calme, finesse } from './ressort.js';
import { creerChutes, decouper } from './chutes.js';
import { creerPeintre, FAITS, NOEUDS } from './mur-gl.js';

// ----- Réglages -----
const TETE   = 112;                    // px : le haut du ticket, avec le nom du pays. Le prix 0 est juste dessous
const QUEUE  = 52;                     // px : le bas blanc, avec le total
const BORDS  = [10, 18];               // px : marge à gauche, et à droite entre le dernier ticket et l'échelle
const PIED   = 34;                     // px : sous le ticket le plus long
const TEXTE  = [13, 15];               // px : la taille des noms, puis celle du ticket survolé
const PESANTEUR = 1500, AIR = 3.6;     // px/s², et freinage par l'air : assez fort pour qu'on relise vite les noms après un tri
const MORCEAU = 20;                    // px : les ciseaux qui remontent font tomber un morceau tous les 20 px

// tickets : [{ iso3, nom, vus: [ressort du prix de chaque poste] }] ; prix(ticket) : le texte de son total ; decrire(ticket) : les lignes de sa bulle
export function creerMur({ canvas, bulle, tickets, couleurs, tons, nomCourt, prix, decrire, choisir, reveiller, montre = true }) {
  // Seul, le canvas ordinaire a un fond opaque : c'est la condition pour que le navigateur lisse le texte aussi finement que celui de la page
  // Avec la carte graphique : un calque pour le mur, un autre pour les chutes, montré seulement quand il en tombe. L'eau de la souris passe derrière sans rien redessiner.
  // Le canvas ordinaire reste en dessous, invisible : il reçoit la souris, et il prend le relais si la carte graphique lâche.
  const calque = () => Object.assign(document.createElement('canvas'), { className: 'mur-calque' });
  const carte = calque(), avant = calque();
  let peintre = montre ? creerPeintre(carte, { couleurs, tons, perdu: renoncer }) : null;      // montre : faux au téléphone, où la liste remplace le mur
  if (peintre) { canvas.after(carte, avant); canvas.style.opacity = 0; avant.hidden = true; }
  const calques = () => (peintre ? [canvas, carte, avant] : [canvas]);
  const g = canvas.getContext('2d', { alpha: false }), ga = peintre ? avant.getContext('2d') : g, chutes = creerChutes(ga, { couleurs, tons });
  function renoncer() {                                                // la carte graphique ne suit plus : on reprend le canvas ordinaire
    if (!peintre) return;
    peintre = null; carte.remove(); canvas.style.opacity = '';
    creerPlanche();
    if (G) affiner(1);
    reveiller();
  }
  const papiers = tickets.map((t, i) => ({
    t, i, rang: i,
    x: ressort(0, 8, 0.72, 0.05),            // sa place sur le mur
    large: ressort(1, 17, 0.55, 0.003),      // le ticket choisi et celui qu'on survole s'élargissent
    sortie: ressort(calme ? 1 : 0, 8, 0.9),  // 0 : encore dans la machine. 1 : sorti
    manque: ressort(0, 6, 1, 0.3),           // px à réimprimer quand les ciseaux s'écartent
    queue: ressort(1, 12, 0.6),              // le bas blanc : 1 entier, 0 coupé
    droit: true, coupe: false, rogne: 0, entier: 0, visible: 0, tete: 0, long: 0, pas: 1,
    X: new Float32Array(NOEUDS + 1), VX: new Float32Array(NOEUDS + 1), Z: new Float32Array(NOEUDS + 1), VZ: new Float32Array(NOEUDS + 1),
    Y: new Float32Array(NOEUDS + 1), bord: new Float32Array(4 * NOEUDS + 4), textes: [{}, {}],
  }));
  const de = t => papiers.find(p => p.t === t);
  const trait = ressort(0, 14, 0.9, 0.3);                               // où commence la ligne du budget
  let G = null, F = { facteur: 0, parts: [1, 1, 1, 1], limite: Infinity, ecrit: false, filets: [] }, ordre = papiers, choisi = null, vise = null, auClavier = false, zoom = 0;

  // ----- Les places -----
  function placer(sec) {                                               // le ticket survolé pousse ses voisins
    for (const p of papiers) {
      const d = vise ? p.rang - vise.rang : 0;
      p.x.but = Math.round((G.gauche + (p.rang + 0.5) * G.pas + (d ? Math.sign(d) * G.large * 0.36 * Math.exp((1 - Math.abs(d)) / 2.5) : 0)) * G.ecran) / G.ecran;
      p.large.but = p === vise ? 1.6 : p === choisi ? 1.3 : 1;
      if (sec) { poser(p.x, p.x.but); p.X.fill(p.x.v); p.VX.fill(0); }
    }
  }

  // ----- Un papier suspendu est une corde tendue par son propre poids : X, de côté, et Z, vers nous -----
  // Chaque noeud est rappelé par ses deux voisins, d'autant plus fort qu'il porte de papier en dessous.
  const AX = new Float32Array(NOEUDS + 1), AZ = new Float32Array(NOEUDS + 1);
  function balancer(p, dt) {
    const { X, VX, Z, VZ, long } = p;
    X[0] = p.x.v; Z[0] = 0;
    if (long < 46 || calme) { X.fill(X[0]); VX.fill(0); Z.fill(0); VZ.fill(0); return false; }
    const h = long / NOEUDS, q = PESANTEUR / (h * h), frein = Math.exp(-AIR * dt);
    let ecart = 0;
    for (let j = 1; j <= NOEUDS; j++) {
      const haut = (long - (j - 0.5) * h + 14) * q, bas = j < NOEUDS ? (long - (j + 0.5) * h + 14) * q : 0, masse = j < NOEUDS ? 1 : 0.5;
      AX[j] = (haut * (X[j - 1] - X[j]) + (bas ? bas * (X[j + 1] - X[j]) : 0)) / masse;
      AZ[j] = (haut * (Z[j - 1] - Z[j]) + (bas ? bas * (Z[j + 1] - Z[j]) : 0)) / masse;
    }
    for (let j = 1; j <= NOEUDS; j++) { VX[j] = (VX[j] + AX[j] * dt) * frein; VZ[j] = (VZ[j] + AZ[j] * dt) * frein; }
    for (let j = 1; j < NOEUDS; j++) { VX[j] += 0.14 * (VX[j - 1] - 2 * VX[j] + VX[j + 1]); VZ[j] += 0.1 * (VZ[j - 1] - 2 * VZ[j] + VZ[j + 1]); }      // le papier est raide : il ne se plie pas en accordéon
    for (let j = 1; j <= NOEUDS; j++) {
      X[j] += VX[j] * dt; Z[j] += VZ[j] * dt;
      ecart = Math.max(ecart, Math.abs(VX[j]), Math.abs(VZ[j]), Math.abs(X[j] - X[0]) * 2, Math.abs(Z[j]));
    }
    if (ecart > 0.6) return true;
    X.fill(X[0]); VX.fill(0); Z.fill(0); VZ.fill(0);                    // presque immobile : on le remet bien droit, pour que son texte soit net
    return false;
  }

  // Le contour : les points de gauche et de droite, à chaque noeud. Vu de face, un papier penché paraît plus court.
  function border(p) {
    const { X, Z, Y, bord } = p, h = p.pas = p.long / NOEUDS, demi = G.large * p.large.v / 2;
    Y[0] = 0;
    if (p.droit) { for (let j = 1; j <= NOEUDS; j++) Y[j] = j * h; return; }      // un papier droit est un rectangle : pas besoin de son contour
    for (let j = 1; j <= NOEUDS; j++) { const dx = X[j] - X[j - 1], dz = Z[j] - Z[j - 1]; Y[j] = Y[j - 1] + Math.sqrt(Math.max(h * h * 0.2, h * h - dx * dx - dz * dz)); }
    for (let j = 0; j <= NOEUDS; j++) {
      const a = Math.max(0, j - 1), b = Math.min(NOEUDS, j + 1), tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1;
      const o = demi * (1 + Z[j] / 1300), nx = ty / l * o, ny = -tx / l * o;
      bord[4 * j] = X[j] - nx; bord[4 * j + 1] = Y[j] - ny; bord[4 * j + 2] = X[j] + nx; bord[4 * j + 3] = Y[j] + ny;
    }
  }
  function point(p, s, u) {                                            // à s px du haut, de u = 0 (bord gauche) à 1 (bord droit)
    if (p.droit) return [p.x.v + G.large * p.large.v * (u - 0.5), borner(0, p.long, s)];
    const i = borner(0, NOEUDS - 1e-4, s / p.pas), j = i | 0, f = i - j, B = p.bord, m = c => B[4 * j + c] + (B[4 * j + 4 + c] - B[4 * j + c]) * f;
    const x = m(0), y = m(1);
    return [x + (m(2) - x) * u, y + (m(3) - y) * u];
  }
  function tracer(p, s0, s1, dents = 0, deborde = 0) {                 // le morceau de papier entre s0 et s1
    const arrets = [s0];
    if (!p.droit) for (let j = Math.floor(s0 / p.pas) + 1; j * p.pas < s1 - 0.01; j++) arrets.push(j * p.pas);
    arrets.push(s1);
    g.beginPath();
    for (const s of arrets) g.lineTo(...point(p, s, -deborde));
    for (let i = 1; i < dents * 2; i++) { const [x, y] = point(p, s1, i / dents / 2); g.lineTo(x, y + (i % 2 ? 3 : 0)); }
    for (let i = arrets.length - 1; i >= 0; i--) g.lineTo(...point(p, arrets[i], 1 + deborde));
    g.closePath();
  }
  const remplir = c => { g.fillStyle = c; g.fill(); };

  // ----- Les textes : peints une fois sur une planche, puis collés sur les papiers -----
  // Écrire 80 textes penchés à chaque image prenait les deux tiers du temps. Une case par texte : le nom en haut, le total en bas.
  // Pour la carte graphique, chaque case est noire sur blanc, ou blanche sur noir : elle y met la couleur, et le texte garde son lissage fin.
  const CASE = [28, 128, 72];
  let planche, pl;
  function creerPlanche() {
    planche?.remove();
    planche = Object.assign(document.createElement('canvas'), { hidden: true, className: 'mur-calque' }); canvas.after(planche);      // dans la page, pour suivre son réglage des chiffres : tous de la même largeur
    pl = planche.getContext('2d', { alpha: !peintre });
  }
  creerPlanche();
  let aEnvoyer = false;
  function preparer(p, sorte, texte, couleur, taille) {
    const t = p.textes[sorte], cle = texte + couleur + taille;
    if (t.cle === cle) return;
    const d = G.dpr, [l, hNom, hPrix] = G.cases, x = p.i * l, y = sorte ? hNom : 0, h = sorte ? hPrix : hNom, place = sorte ? 999 : TETE - 20;      // en pixels de l'écran, toujours entiers
    const clair = couleur === tons.creme;
    pl.setTransform(1, 0, 0, 1, 0, 0);
    if (peintre) { pl.fillStyle = clair ? '#000' : '#fff'; pl.fillRect(x, y, l, h); aEnvoyer = true; } else pl.clearRect(x, y, l, h);
    const police = px => { pl.font = `700 ${px}px "Bricolage Grotesque", sans-serif`; };
    police(taille * d);
    const capitale = pl.measureText('H').actualBoundingBoxAscent / (taille * d);
    let haut = Math.round(taille * d * capitale - 0.15);                // les majuscules font un nombre entier de pixels, et le pied des lettres tombe pile sur un pixel : les bords sont nets
    do police(haut / capitale); while (pl.measureText(texte).width > place * d && --haut > 6);      // un nom trop long rétrécit
    pl.fillStyle = !peintre ? couleur : clair ? '#fff' : '#000'; pl.textBaseline = 'alphabetic'; pl.textAlign = sorte ? 'right' : 'left';
    pl.setTransform(0, -1, 1, 0, x + Math.round((l + haut) / 2), sorte ? y + G.creux : y + h - G.creux);      // un quart de tour, écrit en nombres entiers : les lettres se placent comme dans poserTexte
    pl.fillText(texte, 0, 0);
    Object.assign(t, { cle, x, y, h, taille, texte, couleur, haut, police: pl.font });
  }
  // Un papier droit : son texte est écrit directement, le pied des lettres pile sur un pixel de l'écran. À cheval sur deux, il serait flou.
  function poserTexte(t, sorte, x, y) {
    const d = G.dpr;
    g.save();
    g.setTransform(0, -1, 1, 0, Math.round(x * d + t.haut / 2), Math.round(y * d));                      // un quart de tour
    g.font = t.police; g.fillStyle = t.couleur; g.textAlign = sorte ? 'right' : 'left'; g.fillText(t.texte, 0, 0);
    g.restore();
  }
  function coller(p, sorte, s, taille) {
    const t = p.textes[sorte], [x, y] = point(p, s, 0.5), [xh, yh] = point(p, s - 24, 0.5), [xb, yb] = point(p, s + 24, 0.5), l = G.cases[0], k = taille / t.taille, d = G.dpr;
    const a = Math.atan2(xh - xb, yb - yh);
    if (Math.abs(a) < 0.002 && Math.abs(k - 1) < 0.01) return poserTexte(t, sorte, x, y);
    g.save();
    g.translate(x, y); g.rotate(a); g.scale(k / d, k / d);              // un papier qui se balance : le texte penche avec lui
    g.drawImage(planche, t.x, t.y, l, t.h, -l / 2, sorte ? -G.creux : G.creux - t.h, l, t.h);
    g.restore();
  }

  const tranches = p => { let haut = 0; return p.t.vus.map((r, k) => { const h = r.v * F.parts[k] * F.facteur, s = { k, haut, h }; haut += h; return s; }); };
  const tailles = p => (p === vise ? TEXTE[1] : Math.min(TEXTE[0], G.lettre * 0.88));

  // ----- Un ticket -----
  function dessinerTicket(p) {
    if (p.long < 3) return;
    border(p);
    const { long, tete } = p, fin = tete + p.visible, dents = p.coupe ? 0 : 3;
    tracer(p, 0, long, dents);
    g.fillStyle = g.strokeStyle = tons.encre; g.lineWidth = 3; g.lineJoin = 'round';
    g.fill(); g.stroke();
    remplir(tons.papier);
    if (p === choisi) { tracer(p, 0, tete); remplir(tons.encre); }
    g.lineWidth = 1.4;
    for (const { k, haut, h } of tranches(p)) {
      const s0 = tete + haut, s1 = Math.min(fin, s0 + h);
      if (s1 - s0 > 0.4) { tracer(p, s0, s1); remplir(couleurs[k]); g.stroke(); }
    }
    if (!p.coupe && p.queue.v > 0.3) {                                  // le bas blanc, ses deux bandes grises et le total
      tracer(p, long - 7, long, dents); remplir(tons.bandes[0]);
      tracer(p, long - 3, long, dents); remplir(tons.bandes[1]);
      if (p.queue.v > 0.9 && F.ecrit) coller(p, 1, fin + 5, p.textes[1].taille);
    }
    // Les plis : une bande sombre à bord net là où le papier se tourne vers le bas
    const pente = j => (p.Z[Math.min(NOEUDS, j + 1)] - p.Z[Math.max(0, j - 1)]) / p.pas / 2 + 0.07;
    let debut = null;
    const ombrer = (s0, s1, d = 0) => { tracer(p, s0, s1, d); remplir(tons.pli); };
    if (!p.droit) for (let j = 0; j < NOEUDS; j++) {
      const a = pente(j), b = pente(j + 1);
      if (a < 0 && debut === null) debut = j * p.pas;
      if (a * b < 0) { const s = (j + a / (a - b)) * p.pas; if (b < 0) debut = s; else { ombrer(debut, s); debut = null; } }
    }
    if (debut !== null) ombrer(debut, long, dents);
    if (p !== choisi) [13, 9.5].forEach((bas, i) => { tracer(p, 0, Math.min(long, bas)); remplir(tons.bandes[i]); });      // l'ombre de la machine, en deux tons. Sur le papier choisi, déjà couleur encre, elle ne se verrait pas
    coller(p, 0, tete - 7, p === vise || p === choisi ? Math.min(p.textes[0].taille, G.lettre * p.large.v * 0.88) : p.textes[0].taille);
    if (p === vise && auClavier) { tracer(p, 0, long + 3, 0, 0.3); g.lineWidth = 2; g.stroke(); }
  }

  // La trace qu'un papier coupé laisse sur le mur : on lit encore son vrai prix, et la longueur reste comparable
  function dessinerTrace(p) {
    const x = p.x.v, l = G.large * p.large.v / 2, y0 = p.tete + p.visible - 2, y1 = p.tete + p.entier + QUEUE;
    g.beginPath(); g.moveTo(x - l, y0); g.lineTo(x - l, y1);
    for (let i = 1; i <= 6; i++) g.lineTo(x - l + i * l / 3, y1 + (i % 2 ? 3 : 0));
    g.lineTo(x + l, y0); g.closePath(); remplir(tons.trace);
  }
  const ecrireTrace = p => poserTexte(p.textes[1], 1, p.x.v, p.tete + p.entier + 5);

  // ----- Ce que la carte graphique doit savoir de chaque ticket, quatre nombres à la fois. Même ordre dans mur-gl.js -----
  function decrireLigne(ligne, p, reste) {
    const f = peintre.faits, d = G.dpr, l = G.cases[0], [nom, total] = p.textes, demi = G.large * p.large.v / 2;
    const y0 = reste ? p.tete + p.visible - 2 : 0, long = reste ? p.tete + p.entier + QUEUE - y0 : p.long, fin = p.tete + p.visible, pas = long / NOEUDS;
    let o = 4 * FAITS * ligne;
    const poser4 = (a, b, c, e) => { f[o++] = a; f[o++] = b; f[o++] = c; f[o++] = e; };
    if (!reste) border(p);
    for (let j = 0; j <= NOEUDS; j++) if (reste) poser4(p.x.v, y0 + j * pas, 0, 0); else poser4(p.X[j], p.Y[j], p.Z[j], 0);
    poser4(long, demi, p.tete, fin);
    const [a, b, c, e] = p.t.vus;
    poser4(a.v * F.parts[0] * F.facteur, b.v * F.parts[1] * F.facteur, c.v * F.parts[2] * F.facteur, e.v * F.parts[3] * F.facteur);
    poser4(reste ? 2 : p === choisi ? 1 : 0, reste || !p.coupe ? 1 : 0, !reste && p === vise && auClavier ? 1 : 0, reste || p.coupe ? 0 : p.queue.v);
    // Où lire le texte sur la planche. Le pied des lettres tombe pile sur un pixel de l'écran, comme dans poserTexte
    const colonne = t => p.i * l + Math.round((l + t.haut) / 2) - Math.round(t.haut / 2);
    const taille = p === vise || p === choisi ? Math.min(nom.taille, G.lettre * p.large.v * 0.88) : nom.taille, k = Math.abs(taille / nom.taille - 1) < 0.01 ? 1 : taille / nom.taille;
    poser4(k === 1 ? colonne(nom) : (p.i + 0.5) * l, G.cases[1] - G.creux - Math.round((p.tete - 7) * d) / k, k, reste ? 0 : p.i + 1);
    const montre = F.ecrit && total.cle && (reste || (!p.coupe && p.queue.v > 0.9));
    poser4(montre ? colonne(total) : 0, montre ? G.cases[1] + G.creux + y0 * d - Math.round(((reste ? p.tete + p.entier : fin) + 5) * d) : 0, 0, montre ? p.i + 1 : 0);
  }

  // Un filet ou la ligne du budget : un trait droit de x0 à x1. sorte : 3 ou 4, voir mur-gl.js
  function decrireTrait(ligne, sorte, x0, x1, y, epais) {
    const f = peintre.faits;
    let o = 4 * FAITS * ligne;
    f.fill(0, o, o + 4 * FAITS);
    for (let j = 0; j <= NOEUDS; j++, o += 4) { f[o] = (x0 + x1) / 2; f[o + 1] = y - epais / 2 + epais * j / NOEUDS; }
    f[o] = epais; f[o + 1] = (x1 - x0) / 2; f[o + 8] = sorte;
  }

  function couper(p, de, jusqua, queue) {
    const long = jusqua - de + queue;
    window.Sound?.ciseaux?.();
    if (!calme) chutes.ajouter({ x: p.X[NOEUDS] || p.x.v, y: p.tete + de + long / 2, large: G.large * p.large.v, long, parts: decouper(tranches(p), de, jusqua), vx: p.VX[NOEUDS] * 0.4 });
  }

  // ----- La souris : survoler, frôler, choisir. La bulle donne le détail à l'horizontale -----
  let souris = null;
  const lieu = ev => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const sous = (x, y) => { const p = ordre[Math.floor((x - G.gauche) / G.pas)]; return p && y < p.tete + Math.max(p.visible, p.entier) + QUEUE + 14 ? p : null; };
  function viser(p, clavier = false) {
    if (p === vise && clavier === auClavier) return;
    vise = p; auClavier = clavier;
    if (p) window.Sound?.tic?.(1 - p.rang / (ordre.length - 1), 0.5);      // comme un xylophone : plus le papier est long, plus la note est grave
    canvas.classList.toggle('vise', !!p);
    if (G) { placer(); decrireVise(); }
    reveiller();
  }
  function decrireVise() {
    bulle.classList.toggle('vue', !!vise);
    if (!vise) return;
    const [titre, ...lignes] = decrire(vise.t);
    bulle.replaceChildren(titre, ...lignes.map(t => Object.assign(document.createElement('small'), { textContent: t })));
    const x = G.gauche + (vise.rang + 0.5) * G.pas, l = bulle.offsetWidth, droite = x + 24 + l < G.bout + 12;
    bulle.style.transform = `translate(${(droite ? x + 24 : x - 24 - l).toFixed(0)}px, ${borner(8, G.H - bulle.offsetHeight - 8, Math.min(vise.long, TETE + 90) - 64).toFixed(0)}px)`;
    bulle.style.transformOrigin = droite ? '0 80%' : '100% 80%';
  }
  canvas.addEventListener('pointermove', ev => {
    const [x, y] = lieu(ev), t = performance.now();
    if (ev.pointerType === 'mouse') viser(sous(x, y));
    if (souris && !calme && t - souris.t < 80) {                        // les papiers frôlés se balancent, à la hauteur de la souris
      const v = borner(-1400, 1400, (x - souris.x) / Math.max(4, t - souris.t) * 1000), x0 = Math.min(x, souris.x) - 9, x1 = Math.max(x, souris.x) + 9;
      if (Math.abs(v) > 40) for (const p of papiers) if (p.x.v > x0 && p.x.v < x1 && y < p.long + 10) {
        for (let j = 1; j <= NOEUDS; j++) { const k = Math.exp(-(((p.Y[j] - y) / 46) ** 2)) * j / NOEUDS; p.VX[j] += v * 0.3 * k; p.VZ[j] -= Math.abs(v) * 0.34 * k; }
      }
      reveiller();
    }
    souris = { x, y, t };
  });
  canvas.addEventListener('pointerleave', () => { souris = null; viser(null); });
  canvas.addEventListener('click', ev => { const p = sous(...lieu(ev)); if (p) { if (ev.pointerType !== 'mouse') viser(p); choisir(p.t); } });

  const departFilet = s => papiers.reduce((m, p) => (p.entier >= s - 1 ? Math.min(m, p.x.v) : m), G.bout - 10) - G.pas / 2;      // un filet part du premier ticket assez long pour l'atteindre
  const tracerLimite = () => {
    if (F.limite === Infinity) return;
    ga.strokeStyle = tons.encre; ga.lineWidth = 2; ga.setLineDash([9, 7]);
    ga.beginPath(); ga.moveTo(trait.v, TETE + F.limite); ga.lineTo(G.bout - 8, TETE + F.limite); ga.stroke();
    ga.setLineDash([]);
  };
  function affiner(loupe) {
    if (!G) return;
    const d = G.dpr = finesse(G.ecran, loupe, G.W, G.H);
    for (const c of calques()) { c.width = Math.round(G.W * d); c.height = Math.round(G.H * d); }
    G.cases = CASE.map(v => Math.ceil(v * d)); G.creux = Math.round(2 * d);
    planche.width = papiers.length * G.cases[0]; planche.height = G.cases[1] + G.cases[2];
    papiers.forEach(p => { p.textes = [{}, {}]; });                   // les textes sont à repeindre à la nouvelle taille
  }
  // L'ordre du dessin : de droite à gauche, chaque papier passe devant l'épaisseur du suivant, comme les lettres du titre. Puis le ticket choisi et celui qu'on survole
  const enOrdre = () => {
    const plans = papiers.filter(p => p !== vise && p !== choisi).sort((a, b) => b.x.v - a.x.v);
    if (choisi && choisi !== vise) plans.push(choisi);
    if (vise) plans.push(vise);
    return plans;
  };
  function dessinerCarte(coupes) {
    if (aEnvoyer) { peintre.ecrire(planche); aEnvoyer = false; }
    let n = 0;
    for (const s of F.filets) decrireTrait(n++, 3, departFilet(s), G.bout, Math.round(TETE + s) + 0.5, 1);
    for (const p of coupes) decrireLigne(n++, p, true);
    for (const p of enOrdre()) if (p.long >= 3) decrireLigne(n++, p, false);
    if (F.limite < Infinity) decrireTrait(n++, 4, trait.v, Math.max(trait.v, G.bout - 8), TETE + F.limite, 2);
    peintre.dessiner(n, { taille: [G.W, G.H], dpr: G.dpr, cases: [G.cases[1], G.cases[1] + G.cases[2], G.cases[0]] });
    if (chutes.nombre || !avant.hidden) {
      avant.hidden = !chutes.nombre;
      ga.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); ga.clearRect(0, 0, G.W, G.H);
      chutes.dessiner();
    }
  }

  return {
    TETE,
    pret: () => peintre?.pret().catch(e => { console.warn('Mur : dessin ordinaire', e); renoncer(); }),
    get recopie() { return !peintre; },                                  // vrai quand le mur est opaque : il recopie l'eau, donc il se redessine avec elle
    get hauteur() { return G ? G.H - QUEUE - PIED - TETE : 0; },        // px : la place du ticket le plus cher
    mesurer(bout) {                                                     // bout : où commence l'échelle des prix, en px
      const cadre = canvas.parentElement, dpr = Math.min(devicePixelRatio || 1, 3), mesures = getComputedStyle(cadre);
      if (!cadre.clientWidth || !cadre.clientHeight) return;
      // Le canvas commence sur un pixel entier de l'écran et en couvre un nombre entier : sinon le navigateur l'étire un peu, et tout devient flou
      // La place se lit dans le style, pas à l'écran : pendant une transition, la page est agrandie.
      let x = 0, y = 0;
      for (let e = cadre; e; e = e.offsetParent) { const c = getComputedStyle(e); x += parseFloat(c.left) || 0; y += parseFloat(c.top) || 0; }
      const reste = v => Math.ceil(v * dpr - 0.01) - v * dpr, dx = reste(x), dy = reste(y);
      const W = Math.floor(parseFloat(mesures.width) * dpr - dx + 0.01) / dpr, H = Math.floor(parseFloat(mesures.height) * dpr - dy + 0.01) / dpr;
      for (const c of calques()) Object.assign(c.style, { left: `${dx / dpr}px`, top: `${dy / dpr}px`, width: `${W}px`, height: `${H}px` });
      const pas = (bout - BORDS[0] - BORDS[1]) / papiers.length;
      const large = Math.min(26, pas * (pas < 18 ? 0.8 : 0.75));
      G = { W, H, ecran: dpr, gauche: BORDS[0], pas, large: Math.round(large * dpr / 2) * 2 / dpr, lettre: large, bout };
      affiner(1);
      placer(true);
      poser(trait, bout - 40);
    },
    // loupe : le zoom fait avec les doigts. Rien ne bouge, on dessine seulement plus de pixels
    affiner,
    ranger(liste) { liste.forEach((t, i) => { de(t).rang = i; }); ordre = liste.map(de); if (G) placer(); decrireVise(); },
    choisir(t) { choisi = de(t); if (G) placer(); },
    viser: (t, clavier) => viser(t ? de(t) : null, clavier),
    decrire: decrireVise,
    sortir(jusqua = Infinity) { papiers.forEach(p => { if (p.rang <= jusqua) p.sortie.but = 1; }); },
    rentrer() { papiers.forEach(p => poser(p.sortie, 0)); },            // tous dans la machine, tout de suite

    // image : { echelle : px pour 1 euro ; facteur : px pour 1 euro par jour ; parts : [part visible de chaque poste] ; limite : px, où passent les ciseaux ; ecrit : les totaux sont affichés ; filets : [px] ; trace : le canvas de l'eau, ou null }
    avancer(dt, image) {
      if (!G) return false;
      const recul = zoom ? image.echelle / zoom : 1;                   // l'échelle change : tout rétrécit ensemble, les ciseaux n'ont rien coupé de plus
      zoom = image.echelle; F = image;
      let vif = false, gauche = G.bout - 40;
      const bouge = r => { vif = avancer(r, dt) || vif; }, C = F.limite;
      for (const p of papiers) {
        [p.x, p.large, p.sortie, p.manque, p.queue].forEach(bouge);
        const entier = p.entier = p.t.vus.reduce((s, r, k) => s + r.v * F.parts[k], 0) * F.facteur;
        if (entier > C + 0.5) {
          if (!p.coupe) {
            couper(p, C, entier - p.manque.v, QUEUE);
            p.coupe = true; p.rogne = C; poser(p.queue, 0); poser(p.manque, 0);
            if (!calme) { p.VZ[NOEUDS] -= 260; p.VX[NOEUDS] += (Math.random() - 0.5) * 160; }
          }
          p.rogne *= recul;
          if (p.rogne - C > MORCEAU) { couper(p, C, p.rogne, 0); p.rogne = C; } else if (C > p.rogne) p.rogne = C;
          p.visible = C;
          gauche = Math.min(gauche, p.x.v - G.pas / 2);
        } else {
          if (p.coupe) { p.coupe = false; p.manque.v = entier - p.visible; p.manque.but = 0; p.queue.but = 1; }      // les ciseaux s'écartent : la suite s'imprime
          p.visible = Math.max(0, entier - p.manque.v);
        }
        p.tete = TETE * p.sortie.v;
        p.long = Math.max(0, p.tete + p.visible + QUEUE * p.queue.v * p.sortie.v);
        p.droit = !balancer(p, dt);
        vif = !p.droit || vif;
      }
      trait.but = gauche; bouge(trait);
      return chutes.avancer(dt, G.H + 20) || vif;
    },

    dessiner() {
      if (!G) return;
      for (const p of papiers) {                                        // d'abord toute la planche, ensuite tous les collages
        preparer(p, 0, nomCourt(p.t), p === choisi ? tons.creme : tons.encre, tailles(p));
        if (F.ecrit) preparer(p, 1, prix(p.t), p.coupe ? tons.coupe : tons.encre, Math.min(12.5, G.lettre * 0.86));
      }
      const coupes = papiers.filter(p => p.coupe || p.queue.v < 0.98);
      if (peintre) return dessinerCarte(coupes);
      g.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
      g.fillStyle = tons.creme; g.fillRect(0, 0, G.W, G.H);
      if (F.trace) { const r = canvas.getBoundingClientRect(); g.drawImage(F.trace, -r.left, -r.top, F.trace.clientWidth, F.trace.clientHeight); }      // le mur est opaque : il recopie la trace de la souris, qui passe derrière lui
      g.strokeStyle = tons.filet; g.lineWidth = 1;
      for (const s of F.filets) { const y = Math.round(TETE + s) + 0.5; g.beginPath(); g.moveTo(departFilet(s), y); g.lineTo(G.bout, y); g.stroke(); }
      coupes.forEach(dessinerTrace);
      if (F.ecrit) coupes.forEach(ecrireTrace);
      enOrdre().forEach(dessinerTicket);
      if (ga !== g) { ga.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); ga.clearRect(0, 0, G.W, G.H); }
      tracerLimite();
      chutes.dessiner();
    },
  };
}
