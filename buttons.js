// ===== Boutons : effet magnétique, et texte qui roule au survol =====
const Boutons = (() => {
  // ----- Réglages -----
  const FORCE  = 0.2;                                                // le bouton suit la souris de 20 % de sa distance au centre ; data-magnetic donne une autre valeur
  const SEULS  = '.btn', COURSE = 14;                                // sans dépasser 14 px,
  const SERRES = '.pastille, .tris button, .machine-gens button, .tirette', COURSE_SERRES = 4;      // ni 4 px quand un autre bouton est collé à côté
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const calm     = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Aimant : le bouton suit la souris, puis revient avec un rebond élastique. Un seul écouteur pour tout le site : les boutons
  // créés plus tard (une question, une fiche) l'ont aussi. Le décalage passe par « translate », que les autres animations n'utilisent pas.
  if (canHover && !calm && window.gsap) {
    const decalages = new WeakMap();                                 // bouton → son décalage en cours, en px
    let tenu = null;
    const tirer = (b, vers) => { const d = decalages.get(b); gsap.to(d, { ...vers, overwrite: true, onUpdate: () => { b.style.translate = `${d.x.toFixed(2)}px ${d.y.toFixed(2)}px`; } }); };
    const lacher = () => { if (tenu) tirer(tenu, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.3)' }); tenu = null; };
    document.addEventListener('pointermove', e => {
      const b = e.target.closest?.(`[data-magnetic], ${SEULS}, ${SERRES}`);
      if (b !== tenu || b?.disabled) lacher();
      if (!b || b.disabled || e.buttons) return;                     // bouton enfoncé ou tiré : il garde sa place
      tenu = b;
      if (!decalages.has(b)) decalages.set(b, { x: 0, y: 0 });
      const d = decalages.get(b), r = b.getBoundingClientRect();
      const k = parseFloat(b.dataset.magnetic) || Math.min(FORCE, (b.matches(SERRES) ? COURSE_SERRES : COURSE) / (r.width / 2));
      tirer(b, { x: (e.clientX - (r.left - d.x + r.width / 2)) * k, y: (e.clientY - (r.top - d.y + r.height / 2)) * k, duration: 0.3, ease: 'power3.out' });      // la distance se mesure depuis sa place au repos
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', lacher);
  }

  function activer(racine) {
  // Texte qui roule : chaque lettre monte au survol, et une copie revient par le bas
  // (prêt pour le bouton « Scroll pour explorer » ; le texte complet reste lu par les lecteurs d'écran)
  racine.querySelectorAll('[data-roll]').forEach(el => {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.innerHTML = '<span class="roll" aria-hidden="true">' + [...text].map((ch, i) => {
      const c = ch === ' ' ? '&nbsp;' : ch;
      return `<span class="roll-ch" style="--i:${i}"><span>${c}</span><span>${c}</span></span>`;
    }).join('') + '</span>';
  });
  }

  activer(document);
  return { activer };                                                // navigation.js : textes d'une page ajoutée après coup
})();
window.Boutons = Boutons;
