// ===== Hero : les textes HTML, à l'arrivée et pendant la plongée =====
const Hero = (() => {
  const INTRO = { delay: 0.7, duration: 1.4, stagger: 0.1 };          // arrivée, en secondes après le début du freinage
  const MENU  = { delay: 1.3, chute: 0.75, deroule: 0.9, stagger: 0.07 };   // la barre arrive quand le titre est presque posé
  const animated = !!window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Enveloppe le contenu d'un élément : un masque (qui coupe) et une ligne (qui bouge)
  function wrap(el) {
    const line = document.createElement('span');
    line.className = 'line';
    line.append(...el.childNodes);
    const mask = document.createElement('span');
    mask.className = 'line-mask';
    mask.append(line);
    el.append(mask);
    return line;
  }

  const tags = [...document.querySelectorAll('.hero-tag')];
  const tagLines = tags.map(wrap);
  const visor = document.querySelector('.visor-content');
  const visorLines = visor ? [...visor.querySelectorAll('.visor-line')].map(wrap) : [];

  // 1) Arrivée : les petits textes montent de sous leur masque
  if (animated) gsap.set(tagLines, { yPercent: 120, rotate: 6, transformOrigin: '0% 100%' });
  let done = false;
  function reveal() {
    if (done || !animated) return;
    done = true;
    gsap.to(tagLines, { yPercent: 0, rotate: 0, duration: INTRO.duration, ease: 'expo.out', stagger: INTRO.stagger, delay: INTRO.delay });
    revealMenu();
  }

  // La barre : une touche avec le logo tombe et se pose, se déroule, puis les liens montent de sous leur masque
  function revealMenu() {
    const menu = document.querySelector('.menu');
    if (!menu) return;
    window.Menu?.rendre();
    const first = menu.querySelector('a');
    const box = menu.getBoundingClientRect(), wide = first.getBoundingClientRect().width;
    const pad = parseFloat(getComputedStyle(first).paddingLeft), key = first.querySelector('img').getBoundingClientRect().width + 2 * pad;
    const low = box.top > innerHeight / 2;                            // téléphone : la barre est en bas, elle monte
    const away = low ? innerHeight - box.top + 20 : -box.bottom - 20;
    const labels = [...menu.querySelectorAll('a > span')], texts = labels.map(a => a.textContent), lines = labels.map(wrap);
    gsap.set(menu, { width: key + box.width - menu.clientWidth + 2 * parseFloat(getComputedStyle(menu).paddingLeft), clipPath: 'inset(0px round 8px)', xPercent: low ? 0 : -50, x: 0, y: away, rotate: low ? 0 : -10 });   // xPercent écrit en clair : GSAP le devine à un pixel près, et se trompe parfois
    gsap.set(first, { width: key, overflow: 'hidden' });
    gsap.set(lines, { yPercent: 130, rotate: 6, transformOrigin: '0% 100%' });
    const open = MENU.chute * 0.5;                                    // elle se déroule dès qu'elle touche sa place
    gsap.timeline({ delay: MENU.delay, onComplete: () => {            // on rend la barre telle qu'elle était dans la page
      labels.forEach((a, i) => { a.textContent = texts[i]; });
      gsap.set([menu, first], { clearProps: 'all' });
      window.Menu?.plier(2500);
    } })
      .to(menu, { y: 0, rotate: 0, duration: MENU.chute, ease: 'back.out(1.5)' }, 0)
      .to(menu, { width: box.width, duration: MENU.deroule, ease: 'power3.inOut' }, open)
      .to(first, { width: wide, duration: MENU.deroule, ease: 'power3.inOut' }, open)
      .to(lines, { yPercent: 0, rotate: 0, duration: 0.9, ease: 'expo.out', stagger: MENU.stagger }, open + MENU.deroule * 0.4);
  }

  // 2) Plongée : une timeline en pause, pilotée par l'avance lissée du défilement (0 → 1)
  if (window.gsap) {
    const zoom = gsap.timeline({ paused: true });
    zoom.fromTo(tags, { yPercent: 0, autoAlpha: 1 }, { yPercent: -80, autoAlpha: 0, duration: 0.12, ease: 'power2.in' }, 0);
    if (visor) zoom
      .fromTo(visor, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03, ease: 'none' }, 0.8)
      .fromTo(visorLines, { yPercent: 120, rotate: 6, transformOrigin: '0% 100%' },
                          { yPercent: 0, rotate: 0, duration: 0.12, stagger: 0.03, ease: 'power3.out' }, 0.8);
    zoom.set({}, {}, 1);                                              // durée totale = 1 (comme l'avance)

    let last = -1;
    gsap.ticker.add(() => {
      const z = window.Scroll ? (Scroll.smooth ?? Scroll.zoom) : 0;   // même valeur que la scène 3D : tout reste synchronisé
      if (Math.abs(z - last) < 1e-4) return;
      last = z;
      zoom.progress(z);
    });
  }

  return { reveal };
})();