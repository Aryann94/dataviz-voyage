// ===== Défilement : Lenis (défilement doux) + ScrollTrigger (avance de la plongée) =====
const Scroll = (() => {
  const LENIS_LERP = 0.1;                                     // douceur : plus petit = plus doux, plus long
  const DIVE_TIME  = 2.8;                                     // durée du défilement automatique (aller ou retour), en secondes
  const CRAN = { silence: 180, loin: 24, reprise: 700, elan: 1.8 };   // l'arrêt devant le casque : ms sans molette pour repartir, px d'écart accepté, puis ms et force d'une nouvelle poussée au pavé tactile
  const state = { zoom: 0, leve: 0, smooth: undefined, unlock() {}, dive() {}, back() {}, bas() {}, remonter() {} };   // zoom : 0 = hero, 1 = casque plein écran. leve : 1 = le pied de page est découvert (pied.js)

  history.scrollRestoration = 'manual';                       // un rechargement repart toujours du haut
  if (!document.documentElement.classList.contains('en-transition')) scrollTo(0, 0);   // sinon l'autre page, encore visible, sauterait en haut

  if (!window.gsap || !window.ScrollTrigger) {
    console.warn('Défilement : GSAP ou ScrollTrigger introuvable');
    return state;
  }
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });         // la barre d'adresse mobile ne recalcule rien

  let lenis = null, unlocked = false, active = true;          // active : l'accueil est la page affichée
  let going = false;                                          // trajet au clavier en cours : appuyer encore sur Tab ne le relance pas
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ----- L'arrêt devant le casque : un même geste ne va pas de la chute au pied de page. On s'arrête, puis le geste suivant soulève l'écran -----
  // Molette, pavé tactile et touches (sauf Fin, qui demande le bas) ici. Au doigt, c'est le CSS (.cran, dans pied.css).
  let quand = 0, force = 0, arrivee = 0;
  function arreter(d) {
    const e = d.event, touche = e.type === 'keydown';
    if (!(touche ? e.key !== 'End' : e.type.includes('wheel')) || e.ctrlKey || !lenis || lenis.isStopped) return true;
    const t = performance.now(), pause = touche ? !e.repeat : t - quand > CRAN.silence, poussee = !touche && d.deltaY < 60 && d.deltaY > force * CRAN.elan + 3, fin = track.end, cible = lenis.targetScroll;
    quand = t; force = Math.abs(d.deltaY);
    if (d.deltaY <= 0 || cible > fin + 1) return true;
    if (cible < fin - 1) { arrivee = t; d.deltaY = Math.min(d.deltaY, fin - cible); return true; }
    if (lenis.animatedScroll > fin - CRAN.loin && (pause || (poussee && t - arrivee > CRAN.reprise))) return true;
    if (e.cancelable) e.preventDefault();
    return false;
  }
  function smoothScroll() {
    if (!window.Lenis || reduce || lenis) return;
    lenis = new Lenis({ lerp: LENIS_LERP, smoothKeyboard: true, virtualScroll: arreter });
    lenis.on('scroll', ScrollTrigger.update);                 // ScrollTrigger suit la position lissée
    lenis.on('virtual-scroll', ({ deltaY }) => { if (deltaY) going = false; });   // un geste interrompt le trajet, et Lenis ne prévient alors pas qu'il est fini
    if (!unlocked) lenis.stop();                              // bloqué jusqu'au freinage de l'astronaute
  }
  gsap.ticker.add(time => lenis?.raf(time * 1000));           // une seule horloge pour tout
  gsap.ticker.lagSmoothing(0);
  smoothScroll();

  // La plongée dure ce que la scène, collée à l'écran, laisse défiler. La hauteur de la fenêtre n'y entre pas : sur téléphone, elle change avec la barre du navigateur.
  const piste = document.querySelector('.hero-track'), course = () => piste.offsetHeight - piste.querySelector('.hero').offsetHeight;
  const track = ScrollTrigger.create({
    trigger: piste, start: 'top top', end: () => `+=${course()}`,
    onUpdate: self => { state.zoom = self.progress; },
  });

  state.unlock = () => {
    if (unlocked) return;
    unlocked = true;
    if (!active) return;                                      // une autre page est affichée : reprendre() s'en chargera
    ScrollTrigger.refresh();                                  // positions recalculées une fois tout en place
    lenis?.start();
  };

  // ----- Changement de page : l'accueil est mis en pause, puis retrouvé à la hauteur demandée -----
  state.pause = () => {
    active = going = false;
    lenis?.destroy(); lenis = null;
    track.disable(false);
  };
  state.placer = y => { state.zoom = Math.min(1, y / Math.max(1, course())); };   // avant d'être affiché
  state.reprendre = y => {
    active = true;
    track.enable(false);
    ScrollTrigger.refresh();
    scrollTo(0, y);
    smoothScroll();
    ScrollTrigger.update();
    state.zoom = track.progress;
  };

  // ----- Défilement automatique : la scène suit, l'animation se rejoue (aller) ou se rembobine (retour) -----
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);   // départ et arrivée en douceur
  function glide(to, onDone) {
    if (!unlocked) return;                                    // pas avant l'atterrissage
    if (lenis) lenis.scrollTo(to, { duration: DIVE_TIME, easing: easeInOut, onComplete: onDone });
    else { scrollTo({ top: to, behavior: reduce ? 'auto' : 'smooth' }); setTimeout(onDone, reduce ? 0 : 1200); }
  }
  state.dive = (onDone = () => {}) => glide(track.end, onDone);    // jusqu'à la visière
  state.back = (onDone = () => {}) => glide(track.start, onDone);  // retour au hero

  state.bas  = (onDone = () => {}) => glide(document.documentElement.scrollHeight - innerHeight, onDone);   // jusqu'au pied de page

  // ----- Clavier : menu → Explorer → boutons du casque → son. C'est l'ordre du HTML ; on aide seulement à passer du hero au casque -----
  const cta   = document.querySelector('.scroll-cta');
  const board = document.querySelector('.visor-btn');
  const shown = el => !!el && getComputedStyle(el).visibility === 'visible';
  // Un élément caché ne peut pas recevoir le focus : on attend qu'il apparaisse (vérifié toutes les 50 ms, 2 s au plus)
  const focusWhen = (el, tries = 40) => {
    if (!el) return;
    if (shown(el)) el.focus({ preventScroll: true });
    else if (tries > 0) setTimeout(() => focusWhen(el, tries - 1), 50);
  };
  function travel(move, el) {
    if (going || !unlocked) return;
    going = true;
    const from = document.activeElement;
    move(() => {
      going = false;
      const now = document.activeElement;
      if (active && (now === from || now === document.body)) focusWhen(el);   // parti ailleurs entre-temps : on ne reprend pas le focus
    });
  }
  const toExplorer = () => (shown(cta) && state.zoom < 0.01 ? cta.focus() : travel(state.back, cta));
  const toBoard    = () => (shown(board) && state.zoom > 0.99 ? board.focus() : travel(state.dive, board));

  state.remonter = toExplorer;                                // bouton « Remonter » du pied de page
  cta?.addEventListener('click', toBoard);                    // clic ou Entrée : on plonge, puis focus sur le premier bouton

  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !unlocked || !active) return;
    const a = document.activeElement;
    if (a === cta && !e.shiftKey)       { e.preventDefault(); toBoard(); }
    else if (a === board && e.shiftKey) { e.preventDefault(); toExplorer(); }
  });

  return state;
})();
window.Scroll = Scroll;   // rend l'objet accessible partout, y compris depuis scene.js (module)