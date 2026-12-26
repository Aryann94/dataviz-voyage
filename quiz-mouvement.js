// ===== Mouvement du quiz : textes derrière un masque et scènes au défilement =====
// SplitText coupe un texte en lignes et met chacune derrière un cache : la ligne monte, rien n'apparaît en fondu.
// Aucune scène n'est épinglée par ScrollTrigger : tout tient avec position: sticky, donc la transition entre les pages reste possible.

export const vivant = !!(window.gsap && window.ScrollTrigger && window.SplitText && window.CustomEase)
  && !matchMedia('(prefers-reduced-motion: reduce)').matches;
if (vivant) {
  gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
  CustomEase.create('voile', '.6,.04,.02,1');                // part doucement, file, puis se pose longtemps
  CustomEase.create('pose', '.16,1,.3,1');                   // part tout de suite : pour enchaîner après une sortie
  ScrollTrigger.config({ ignoreMobileResize: true });
}
const LERP = 0.1;                                             // même douceur de défilement que l'accueil
const liste = x => (x instanceof Element ? [x] : [...x]).filter(Boolean);

// ----- Textes -----
// « montres-tu » reste entier : SplitText ne coupe pas au tiret, le navigateur si, et la ligne sauterait à la fin de l'animation
export const insecable = texte => String(texte).replace(/(\p{L})-(?=\p{L})/gu, '$1-\u2060');
// Remet le texte d'origine. À appeler avant de changer un texte qui est peut-être encore en mouvement.
export function rendre(el) {
  el.classList.remove('attend');
  const m = el._masque;
  if (!m) return;
  delete el._masque;
  m.t?.kill();
  m.s.revert();
}
const couper = (el, type = 'lines') => SplitText.create(el, { type, mask: type === 'lines' ? 'lines' : undefined, linesClass: 'ligne', wordsClass: 'mot-seul', aria: 'none' });

export function ouvrirTexte(cibles, { delai = 0, sens = 1, duree = 1.15, ecart = 0.085, ease = 'voile' } = {}) {
  if (!vivant) return;
  liste(cibles).forEach((el, i) => {
    rendre(el);
    const s = couper(el);
    el._masque = { s, t: gsap.from(s.lines, { yPercent: 112 * sens, duration: duree, stagger: ecart, delay: delai + i * ecart, ease, onComplete: () => rendre(el) }) };
  });
}
export function fermerTexte(cibles, { sens = 1, duree = 0.5 } = {}) {
  return liste(cibles).map(el => {
    rendre(el);
    const s = couper(el);
    el._masque = { s, t: null };
    return gsap.to(s.lines, { yPercent: -112 * sens, duration: duree, stagger: 0.04, ease: 'power3.in' });
  });
}
// Titres en relief : chaque mot est un cache, un peu plus grand que lui pour laisser passer le contour et l'ombre
export function ouvrirRelief(titre, { delai = 0, duree = 1.25 } = {}) {
  if (!vivant) return;
  titre.classList.remove('attend');
  titre.classList.add('relief--masque');
  gsap.fromTo(titre.querySelectorAll('.lettre'), { yPercent: 140 }, { yPercent: 0, duration: duree, stagger: 0.035, delay: delai, ease: 'voile', onComplete: () => titre.classList.remove('relief--masque') });
}
export function fermerRelief(titre) {
  titre.classList.add('relief--masque');
  return gsap.to(titre.querySelectorAll('.lettre'), { yPercent: -140, duration: 0.55, stagger: 0.016, ease: 'power3.in', overwrite: true });
}
// Un bouton ou une carte derrière son cache. Le déplacement passe par des variables CSS (.en-vol) :
// GSAP n'écrit pas dans transform, donc l'enfoncement au clic et le zoom au survol restent intacts.
export function ouvrirBloc(cibles, { delai = 0, sens = 1, duree = 1.15, ecart = 0.09, ease = 'voile' } = {}) {
  if (!vivant) return;
  liste(cibles).forEach((el, i) => {
    el.classList.remove('attend');
    el.classList.add('en-vol');
    gsap.fromTo(el, { '--vol': 105 * sens, '--zoom': 1.35 }, { '--vol': 0, '--zoom': 1, duration: duree, delay: delai + i * ecart, ease, overwrite: true,
      onComplete() { el.classList.remove('en-vol'); el.style.removeProperty('--vol'); el.style.removeProperty('--zoom'); } });
  });
}
export function fermerBloc(cibles, { delai = 0, sens = 1, duree = 0.5 } = {}) {
  return liste(cibles).map((el, i) => {
    el.classList.add('en-vol');
    return gsap.fromTo(el, { '--vol': 0, '--zoom': 1 }, { '--vol': -105 * sens, '--zoom': 1.15, duration: duree, delay: delai + i * 0.045, ease: 'power3.in', overwrite: true });
  });
}
// Tout ce que contient un groupe caché : le groupe lui-même ne cache plus rien
const ouvrirGroupe = (el, options) => { el.classList.remove('attend'); ouvrirBloc(el.children, options); };
// Une liste dont les lignes arrivent l'une après l'autre : le CSS fait le mouvement, --i donne le rang
export function ouvrirListe(el, duree = 2600) {
  el.classList.remove('attend');
  el.classList.add('arrive');
  setTimeout(() => el.classList.remove('arrive'), duree);
}

// ----- Défilement -----
let lenis = null, bornes = null, trajet = false;             // bornes : entre quelles hauteurs la molette peut aller pour l'instant. trajet : un lien fait défiler la page, rien ne l'arrête
function brider(d) {
  if (d.event.type.includes('wheel')) trajet = false;
  if (!bornes || !d.event.type.includes('wheel') || d.event.ctrlKey || !d.deltaY) return true;
  const cible = lenis.targetScroll, voulu = d.deltaY;
  d.deltaY = Math.max(Math.min(0, bornes[0] - cible), Math.min(Math.max(0, bornes[1] - cible), voulu));
  if (Math.abs(d.deltaY) > 0.5) return true;
  if (d.event.cancelable) d.event.preventDefault();
  return false;
}
export const defilement = {
  ouvrir() {
    if (!vivant || !window.Lenis || lenis) return;
    lenis = new Lenis({ lerp: LERP, virtualScroll: brider });
    lenis.on('scroll', ScrollTrigger.update);
  },
  mesurer() { lenis?.resize(); },                             // la page a changé de hauteur : Lenis ne le voit sinon qu'un peu plus tard
  placer(y) { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); },      // tout de suite, pour suivre un élément qui change de hauteur
  fermer() { lenis?.destroy(); lenis = bornes = null; trajet = false; },
  // Tant que b = [haut, bas] est donné, la molette ne sort pas de là. Rend false pendant le trajet d'un lien, qui passe quand même
  retenir(b) {
    bornes = trajet ? null : b;
    if (!bornes) return !trajet;
    const cible = lenis?.targetScroll, bord = Math.max(b[0], Math.min(b[1], cible));
    if (lenis && Math.abs(bord - cible) > 1 && Math.abs(bord - cible) < innerHeight * 2) lenis.scrollTo(bord, { lerp: LERP, programmatic: false });      // l'élan déjà pris s'arrête au bord
    return true;
  },
  vers(cible) {                                               // un élément (avec sa marge scroll-margin-top) ou une hauteur
    const y = typeof cible === 'number' ? cible : cible.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(cible).scrollMarginTop) || 0);
    if (lenis) { trajet = true; lenis.scrollTo(y, { duration: 1.3, easing: t => 1 - Math.pow(1 - t, 4), onComplete: () => { trajet = false; } }); }
    else scrollTo({ top: y, behavior: vivant ? 'smooth' : 'auto' });
  },
};
if (vivant) gsap.ticker.add(t => lenis?.raf(t * 1000));

// ----- Les scènes de la page de résultat -----
// p : les éléments de la page. Rend de quoi mettre en pause quand on change de page.
export function scenesResultat(p) {
  const tous = new Set(), frotte = (declencheur, debut, fin, valeurs) => {
    const t = gsap.fromTo(valeurs.cible, valeurs.de, { ...valeurs.vers, ease: valeurs.ease || 'none', immediateRender: valeurs.immediat ?? true,
      scrollTrigger: { trigger: declencheur, start: debut, end: fin, scrub: true, invalidateOnRefresh: true } });
    tous.add(t.scrollTrigger);
    return t;
  };
  const quand = (declencheur, fait, debut = 'top 78%') => {      // une seule fois, puis le déclencheur disparaît
    let joue = false, fini = false;
    const t = ScrollTrigger.create({ trigger: declencheur, start: debut, once: true, onKill(moi) { fini = true; tous.delete(moi); }, onEnter() { if (!joue) { joue = true; fait(); } } });
    if (!fini) tous.add(t);                                   // déjà passé : il a pu se jouer dès sa création
  };

  // 1) La photo s'ouvre jusqu'aux bords de l'écran, puis la page crème monte par-dessus
  if (p.tete.classList.contains('anime')) {
    frotte(p.tete, 'top top', () => `+=${innerHeight * 0.9}`, { cible: p.fixe, de: { '--ouvert': 0 }, vers: { '--ouvert': 1 }, ease: 'power1.inOut' });
    frotte(p.face, 'top bottom', 'top top', { cible: p.fixe, de: { '--passe': 0 }, vers: { '--passe': 1 } });
  }

  // 2) Face à face
  quand(p.titreFace, () => { ouvrirTexte([p.titreFace, p.sousFace]); });
  quand(p.radar, () => ouvrirListe(p.radar), 'top 72%');
  quand(p.criteres, () => { ouvrirListe(p.criteres); window.Sound?.rangee?.(6, 0.35, 0.07); });                // les mêmes départs que dans quiz.css

  // 3) La visière s'agrandit, la phrase s'allume mot à mot, puis la visière se referme
  const entree = frotte(p.saviez, 'top 90%', 'top top', { cible: p.visiere, de: { '--ouvert': 0 }, vers: { '--ouvert': 1 } });
  const sortie = frotte(p.saviez, 'bottom 85%', 'bottom 20%', { cible: p.visiere, de: { '--ferme': 0 }, vers: { '--ferme': 1 } });
  let vitre = 0;                                              // derrière la visière, la musique s'étouffe comme dans le casque de l'accueil
  const ecouter = () => { const v = entree.progress() * (1 - sortie.progress()); if (v !== vitre) window.Sound?.vitre?.(vitre = v); };
  tous.add(ScrollTrigger.create({ trigger: p.saviez, start: 'top 90%', end: 'bottom 20%', onUpdate: ecouter, onRefresh: ecouter }));
  quand(p.saviez, () => ouvrirTexte(p.titreSaviez), 'top 45%');
  const lumiere = { mots: [], vu: 0 };
  tous.add(ScrollTrigger.create({ trigger: p.saviez, start: 'top 25%', end: () => `top+=${innerHeight * 0.75} top`, scrub: true,
    onUpdate: s => { lumiere.vu = s.progress; eclairer(); }, onRefresh: s => { lumiere.vu = s.progress; eclairer(); } }));
  function eclairer() {
    const n = lumiere.mots.length, k = lumiere.vu * (n + 3);
    lumiere.mots.forEach((m, i) => { m.style.opacity = Math.min(1, Math.max(0.16, (k - i) / 3)); });
  }

  // 4) Et si : la console se pose, ses touches montent, les barres poussent
  quand(p.titreEtsi, () => ouvrirTexte([p.titreEtsi, p.sousEtsi]));
  quand(p.console, () => { ouvrirBloc(p.console, { duree: 1.4 }); ouvrirListe(p.console, 3000); }, 'top 85%');
  quand(p.tris, () => ouvrirGroupe(p.tris, { duree: 0.9, ecart: 0.05 }), 'top 85%');
  quand(p.rangs, () => { ouvrirListe(p.rangs); window.Sound?.rangee?.(10, 0.15, 0.07); });

  // 5) La page se lève sur la nuit : la Terre tourne jusqu'au pays
  frotte(p.fin, 'top bottom', 'top top', { cible: p.finTitre, de: { y: () => -innerHeight * 0.3 }, vers: { y: 0 } });
  tous.add(ScrollTrigger.create({ trigger: p.fin, start: 'top bottom', end: 'top top', scrub: true, onUpdate: s => p.approcher(s.progress), onRefresh: s => p.approcher(s.progress) }));
  quand(p.fin, () => { ouvrirRelief(p.finTitre); ouvrirGroupe(p.finActions, { delai: 0.15, duree: 0.9 }); }, 'top 45%');

  // La page change de hauteur (détail d'un critère, 41 pays) : les repères sont recalculés
  let attente = 0;
  const taille = new ResizeObserver(() => { clearTimeout(attente); attente = setTimeout(() => { if (actif && !tenu) ScrollTrigger.refresh(); }, 180); });
  let actif = true, tenu = false;
  taille.observe(p.racine);

  return {
    // La phrase du moment. Mot à mot au défilement pour la première, derrière un masque pour les suivantes.
    phrase(el, premiere) {
      lumiere.mots = [];
      if (premiere) { const s = couper(el, 'words'); el._masque = { s, t: null }; lumiere.mots = s.words; eclairer(); }
      else ouvrirTexte(el);
    },
    // Pendant que le classement change de hauteur, les repères de la fin sont faux : son décor ne bouge plus jusqu'à ce qu'ils soient recalculés
    tenir(oui) {
      tenu = oui;
      if (!actif) return;
      for (const t of tous) if (t.trigger === p.fin) { if (oui) t.disable(false); else t.enable(false, false); }
      if (!oui) { defilement.mesurer(); ScrollTrigger.refresh(); }
    },
    pause() { actif = false; vitre = 0; tous.forEach(t => t.disable(false)); defilement.fermer(); },
    reprendre() { actif = true; tous.forEach(t => t.enable(false, false)); defilement.ouvrir(); ScrollTrigger.refresh(); },
    fin() { actif = false; clearTimeout(attente); taille.disconnect(); tous.forEach(t => { t.animation?.kill(); t.kill(); }); defilement.fermer(); },
  };
}
