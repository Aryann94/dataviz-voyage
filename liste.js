// ===== La liste : les 40 mêmes tickets, couchés, un pays par ligne =====
// Sur téléphone et tablette, elle remplace le mur. Sur grand écran elle est cachée : le clavier et les lecteurs d'écran s'en servent pour parcourir le mur.
import { ressort, avancer, poser, borner, calme, finesse } from './ressort.js';
import { creerChutes, decouper } from './chutes.js';

// ----- Réglages -----
const RANG   = 44;                     // px : une ligne, la hauteur d'un doigt
const PAPIER = 30;                     // px : la hauteur d'un ticket couché
const NOM    = [124, 158];             // px : la place du nom, liste étroite puis large. Le prix 0 est au bout
const QUEUE  = 66;                     // px : le bout blanc, avec le total
const DETAIL = 116;                    // px : le détail qui s'ouvre sous une ligne, sur téléphone
const DENTS  = 4;                      // au bout du papier
const MORCEAU = 20;                    // px : les ciseaux qui avancent font tomber un morceau tous les 20 px

// prix(ticket), decrire(ticket) : son total, et la phrase lue par un lecteur d'écran. detailler(ticket) : [{ nom, couleur, montant }]
// choisir(ticket) ; viser(ticket ou null) : la ligne qui a le focus du clavier ; voirTicket() : remonter au grand ticket
export function creerListe({ element, tickets, couleurs, tons, nomCourt, prix, decrire, detailler, choisir, viser, voirTicket, reveiller }) {
  const canvas = element.querySelector('canvas'), ol = element.querySelector('ol'), g = canvas.getContext('2d'), chutes = creerChutes(g, { couleurs, tons });
  const lignes = tickets.map((t, i) => {
    const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1 });
    li.append(b);
    return {
      t, li, b, rang: i, detail: null,
      y: ressort(i * RANG, 9, 0.8, 0.1), epais: ressort(1, 17, 0.6), ouvre: ressort(0, 11, 1, 0.002),
      sortie: ressort(calme ? 1 : 0, 8, 0.9), manque: ressort(0, 6, 1, 0.3), queue: ressort(1, 12, 0.6),
      coupe: false, rogne: 0, entier: 0, visible: 0, tete: 0,
    };
  });
  ol.append(...lignes.map(l => l.li));
  const de = x => lignes.find(l => l.t === x || l.b === x), trait = ressort(0, 14, 0.9, 0.3);      // trait : où commence la ligne du budget
  let G = null, F = { facteur: 0, parts: [1, 1, 1, 1], limite: Infinity, ecrit: false, filets: [] }, ordre = lignes, choisie = null, survolee = null, range = false, zoom = 0;

  // ----- Une seule ligne reçoit Tab, les flèches font le reste -----
  function pointer(l, focus = false) {
    lignes.forEach(x => { x.b.tabIndex = x === l ? 0 : -1; });
    if (focus) l.b.focus({ preventScroll: !G });
  }
  ol.addEventListener('keydown', ev => {
    const l = de(ev.target), n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 5, PageUp: -5, Home: -99, End: 99 }[ev.key];
    if (!l || !n) return;
    ev.preventDefault();
    pointer(ordre[borner(0, ordre.length - 1, l.rang + n)], true);
  });
  ol.addEventListener('focusin', ev => { const l = de(ev.target); if (l && !range) { pointer(l); if (!G && l.b.matches(':focus-visible')) viser(l.t); } });
  ol.addEventListener('focusout', () => { if (!range && !G) viser(null); });
  ol.addEventListener('click', ev => {
    const l = de(ev.target.closest('button'));
    if (!l) return;
    const ouvert = l.ouvre.but > 0;
    choisir(l.t);
    if (G?.deplie) deplier(ouvert ? null : l);
  });
  ol.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') { survolee = de(ev.target.closest('button')); epaissir(); } });
  ol.addEventListener('pointerleave', () => { survolee = null; epaissir(); });
  function epaissir() { for (const l of lignes) l.epais.but = l === survolee || l === choisie ? 1.16 : 1; reveiller(); }

  // ----- Le détail d'une ligne : les lignes du dessous descendent, et le découvrent -----
  function deplier(ligne) {
    for (const l of lignes) {
      l.ouvre.but = l === ligne ? 1 : 0;
      l.b.setAttribute('aria-expanded', String(l === ligne));
    }
    if (ligne && !ligne.detail) {
      const e = ligne.detail = document.createElement('div');
      e.className = 'pays-detail';
      e.innerHTML = `<dl>${'<div><dt><i></i><span></span></dt><dd></dd></div>'.repeat(4)}</dl><button class="btn btn--petit" type="button">Voir le ticket</button>`;
      e.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); voirTicket(); });
      ligne.li.append(e);
    }
    detail();
    reveiller();
  }
  function detail() {
    for (const { t, detail: e } of lignes) if (e) detailler(t).forEach(({ nom, couleur, montant }, k) => {
      const [dt, dd] = e.querySelectorAll('dl > div')[k].children;
      dt.firstChild.style.setProperty('--c', couleur); dt.lastChild.textContent = nom; dd.textContent = montant;
    });
  }
  function placer(sec) {
    let y = 0;
    for (const l of ordre) { l.y.but = y; if (sec) poser(l.y, y); y += RANG + l.ouvre.but * DETAIL; }
  }

  // ----- Le dessin : la recette des tickets du mur, à l'horizontale -----
  const remplir = c => { g.fillStyle = c; g.fill(); };
  function papier(x0, x1, y0, y1, dents) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0);
    for (let i = 1; i < dents * 2; i++) g.lineTo(x1 + (i % 2 ? 4 : 0), y0 + (y1 - y0) * i / dents / 2);
    g.lineTo(x1, y1); g.lineTo(x0, y1); g.closePath();
  }
  const tranches = l => { let haut = 0; return l.t.vus.map((r, k) => { const h = r.v * F.parts[k] * F.facteur, s = { k, haut, h }; haut += h; return s; }); };
  function ecrire(texte, x, y, couleur, place) {
    const large = g.measureText(texte).width, k = Math.min(1, place / large);      // un texte trop long rétrécit
    g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = couleur; g.fillText(texte, 0, 0.8); g.restore();
  }
  function dessinerTicket(l) {
    const m = l.y.v + RANG / 2, demi = PAPIER / 2 * l.epais.v, y0 = m - demi, y1 = m + demi, fin = l.tete + l.visible, bout = fin + QUEUE * l.queue.v * l.sortie.v;
    if (bout < 2) return;
    const police = `700 ${G.taille}px "Bricolage Grotesque", sans-serif`;
    g.font = police; g.textBaseline = 'middle'; g.textAlign = 'left';
    if (l.coupe || l.queue.v < 0.98) {                                  // la trace d'un papier coupé, avec son vrai prix
      papier(fin - 2, l.tete + l.entier + QUEUE, m - PAPIER / 2, m + PAPIER / 2, DENTS); remplir(tons.trace);
      if (F.ecrit) ecrire(prix(l.t), l.tete + l.entier + 7, m, tons.doux, QUEUE - 12);
    }
    papier(-12, bout, y0, y1, l.coupe ? 0 : DENTS);
    g.fillStyle = g.strokeStyle = tons.encre; g.lineWidth = 3; g.lineJoin = 'round';
    for (const i of [2.8, 0]) { g.save(); g.translate(-i, 1.7 * i); g.fill(); g.stroke(); g.restore(); }
    remplir(tons.papier);
    if (l === choisie) { g.fillStyle = tons.encre; g.fillRect(-12, y0, l.tete + 12, y1 - y0); }
    g.lineWidth = 1.4;
    for (const { k, haut, h } of tranches(l)) {
      const x0 = l.tete + haut, x1 = Math.min(fin, x0 + h);
      if (x1 - x0 > 0.4) { g.fillStyle = couleurs[k]; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0); }
    }
    if (!l.coupe && l.queue.v > 0.3) {
      papier(bout - 7, bout, y0, y1, DENTS); remplir(tons.bandes[0]);    // les deux bandes grises, comme en bas des lettres du titre
      papier(bout - 3, bout, y0, y1, DENTS); remplir(tons.bandes[1]);
      if (l.queue.v > 0.9 && F.ecrit) ecrire(prix(l.t), fin + 7, m, tons.encre, QUEUE - 16);
    }
    if (l !== choisie) [9, 5].forEach((large, i) => { g.fillStyle = tons.bandes[i]; g.fillRect(G.bord, y0, large, y1 - y0); });      // l'ombre de la fente d'où il sort, en deux tons
    ecrire(nomCourt(l.t), l.tete - G.nom + G.marge, m, l === choisie ? tons.creme : tons.encre, G.nom - G.marge - 7);
  }
  function couper(l, de, jusqua, queue) {
    const long = jusqua - de + queue;
    if (visibles(l)) window.Sound?.ciseaux?.();
    if (!calme && visibles(l)) chutes.ajouter({ x: l.tete + de + long / 2, y: l.y.v + RANG / 2, large: PAPIER * l.epais.v, long, parts: decouper(tranches(l), de, jusqua), angle: -Math.PI / 2 });
  }
  // Ce qu'on voit de la liste : pendant un mouvement, le reste n'est pas redessiné
  let vue = [0, 0];
  const visibles = l => l.y.v > vue[0] - RANG && l.y.v < vue[1];

  return {
    get TETE() { return G.nom; },
    get hauteur() { return G ? G.W - G.nom - QUEUE - 10 : 0; },         // px : la place du ticket le plus cher
    // affichee : faux quand le mur prend sa place. deplie : une ligne touchée ouvre son détail. bord : largeur de la fente ; marge : px à gauche du nom
    mesurer({ affichee, deplie, bord, marge }) {
      if (!affichee) { G = null; element.style.height = ''; lignes.forEach(l => { l.li.style.transform = ''; }); return; }
      const W = element.clientWidth, H = lignes.length * RANG + DETAIL * 2, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!W) return;
      G = { W, H, ecran: dpr, nom: NOM[+(W > 420)], bord, marge, deplie, taille: parseFloat(getComputedStyle(lignes[0].b).fontSize) };
      canvas.style.height = `${H}px`;
      this.affiner(1);
      if (!deplie) { lignes.forEach(l => { poser(l.ouvre, 0); l.detail?.remove(); l.detail = null; l.b.removeAttribute('aria-expanded'); }); }
      else lignes.forEach(l => l.b.setAttribute('aria-expanded', String(l.ouvre.but > 0)));
      placer(true);
    },
    affiner(loupe) {                                                    // comme sur le mur : plus de pixels quand on zoome avec les doigts
      if (!G) return;
      G.dpr = finesse(G.ecran, loupe, G.W, G.H);
      canvas.width = Math.round(G.W * G.dpr); canvas.height = Math.round(G.H * G.dpr);
    },
    // Du moins cher au plus cher. L'ordre du HTML suit, pour le clavier et les lecteurs d'écran, sans perdre le focus.
    ranger(liste) {
      const avant = ordre;
      liste.forEach((t, i) => { de(t).rang = i; de(t).b.dataset.note = 1 - i / (liste.length - 1); });      // le tic du survol : plus grave quand c'est plus cher
      ordre = liste.map(de);
      placer();
      if (ordre.every((l, i) => l === avant[i]) && ol.children[0] === ordre[0].li) return;
      const actif = document.activeElement;
      range = true;
      ol.append(...ordre.map(l => l.li));
      if (ol.contains(actif)) actif.focus({ preventScroll: true });
      range = false;
    },
    choisir(t) { choisie = de(t); lignes.forEach(l => { if (l === choisie) l.b.setAttribute('aria-current', 'true'); else l.b.removeAttribute('aria-current'); }); if (!ol.contains(document.activeElement)) pointer(choisie); if (choisie.ouvre.but === 0) deplier(null); epaissir(); },
    decrire() { lignes.forEach(l => { const d = decrire(l.t); if (l.b.textContent !== d) l.b.textContent = d; }); detail(); },
    sortir(jusqua = Infinity) { lignes.forEach(l => { if (l.rang <= jusqua) l.sortie.but = 1; }); },
    rentrer() { lignes.forEach(l => poser(l.sortie, 0)); },

    // image : la même que pour le mur, voir mur.js
    avancer(dt, image) {
      if (!G) return false;
      const recul = zoom ? image.echelle / zoom : 1;
      zoom = image.echelle; F = image;
      let vif = false;
      const bouge = r => { vif = avancer(r, dt) || vif; }, C = F.limite;
      placer();
      for (const l of lignes) {
        [l.y, l.epais, l.ouvre, l.sortie, l.manque, l.queue].forEach(bouge);
        l.tete = G.nom * l.sortie.v;
        const entier = l.entier = l.t.vus.reduce((s, r, k) => s + r.v * F.parts[k], 0) * F.facteur;
        if (entier > C + 0.5) {
          if (!l.coupe) { couper(l, C, entier - l.manque.v, QUEUE); l.coupe = true; l.rogne = C; poser(l.queue, 0); poser(l.manque, 0); }
          l.rogne *= recul;
          if (l.rogne - C > MORCEAU) { couper(l, C, l.rogne, 0); l.rogne = C; } else if (C > l.rogne) l.rogne = C;
          l.visible = C;
        } else {
          if (l.coupe) { l.coupe = false; l.manque.v = entier - l.visible; l.manque.but = 0; l.queue.but = 1; }
          l.visible = Math.max(0, entier - l.manque.v);
        }
      }
      trait.but = Math.min(G.H, ...lignes.map(l => (l.coupe ? l.y.but : G.H))); bouge(trait);       // elle part du premier ticket coupé : elle ne barre aucun total
      return chutes.avancer(dt, vue[1] + 40) || vif;
    },

    // vif : ça bouge encore, on ne redessine que la partie visible. À la dernière image, toute la liste.
    dessiner(vif) {
      if (!G) return;
      const r = element.getBoundingClientRect(), marge = vif ? 160 : G.H;
      vue = [-r.top - 60, innerHeight - r.top + 60];
      const haut = borner(0, G.H, vue[0] - marge), bas = borner(0, G.H, vue[1] + marge);
      g.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
      g.clearRect(0, haut, G.W, bas - haut);
      g.save(); g.beginPath(); g.rect(0, haut, G.W, bas - haut); g.clip();
      let fin = 0;
      for (const l of lignes) {
        fin += RANG + l.ouvre.v * DETAIL;
        l.li.style.transform = `translateY(${l.y.v.toFixed(1)}px)`;
        if (l.detail) { l.detail.style.clipPath = `inset(0 0 ${((1 - l.ouvre.v) * 100).toFixed(1)}% 0)`; if (!l.ouvre.v && !l.ouvre.but) { l.detail.remove(); l.detail = null; } }
      }
      element.style.height = `${fin.toFixed(1)}px`;
      g.strokeStyle = tons.filet; g.lineWidth = 1;
      for (const s of F.filets) { const x = Math.round(G.nom + s) + 0.5; g.beginPath(); g.moveTo(x, haut); g.lineTo(x, Math.min(bas, fin)); g.stroke(); }
      const plans = lignes.filter(l => l.y.v > haut - RANG && l.y.v < bas).sort((a, b) => (a === choisie) - (b === choisie) || b.y.v - a.y.v);
      plans.forEach(dessinerTicket);
      if (F.limite < Infinity && trait.v < fin) {
        const x = G.nom + F.limite;
        g.strokeStyle = tons.encre; g.lineWidth = 2; g.setLineDash([9, 7]);
        g.beginPath(); g.moveTo(x, trait.v); g.lineTo(x, fin); g.stroke();
        g.setLineDash([]);
      }
      chutes.dessiner();
      g.restore();
    },
  };
}
