// ===== Champ de recherche d'un pays : on tape, on descend avec les flèches, on valide avec Entrée =====
// Motif « combobox » : le champ garde le focus, la liste suit. Il sert pour le passeport et pour la destination.
const simple = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-’']/g, ' ');
let numero = 0;

// options : [{ iso3, nom }] ; detail(iso3) : petit élément à droite du nom ; choisir(iso3) : au choix ; entete : ce que montre la colonne de droite ; effacer() : si présent, une croix remplace la loupe quand un pays est choisi
export function creerRecherche({ titre, vide = '', options, detail, choisir, effacer, entete = '' }) {
  const id = `cherche-${++numero}`, e = document.createElement('div');
  e.className = 'cherche';
  e.innerHTML = `<label for="${id}"></label>
    <div class="cherche-champ">
      <input id="${id}" type="text" role="combobox" aria-expanded="false" aria-controls="${id}-liste" aria-autocomplete="list" autocomplete="off" spellcheck="false">
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/></svg>
      <button class="cherche-croix" type="button" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>
    </div>
    <div class="cherche-tiroir"><div class="cherche-panneau"><p class="cherche-entete" aria-hidden="true"></p><ul id="${id}-liste" role="listbox" tabindex="-1"></ul></div></div>`;
  const champ = e.querySelector('input'), liste = e.querySelector('ul');
  e.querySelector('label').textContent = titre;
  liste.setAttribute('aria-label', titre);
  e.querySelector('.cherche-entete').textContent = entete;
  champ.placeholder = vide;
  const lignes = options.map(({ iso3, nom }, i) => {
    const li = document.createElement('li');
    li.id = `${id}-${i}`; li.setAttribute('role', 'option'); li.dataset.iso3 = iso3;
    const n = document.createElement('span'); n.textContent = nom;
    li.append(n);
    return { li, iso3, nom, cle: simple(nom) };
  });
  liste.append(...lignes.map(l => l.li));
  const rien = Object.assign(document.createElement('li'), { className: 'cherche-rien', textContent: 'Aucun pays à ce nom', hidden: true });
  liste.append(rien);

  let vues = lignes, actif = -1, valeur = null, libre = '';      // libre : un nom hors de la liste (territoire sans passeport)
  const croix = e.querySelector('.cherche-croix'), loupe = e.querySelector('svg');
  croix.setAttribute('aria-label', `${titre} : effacer`);
  croix.addEventListener('click', () => effacer());
  const ecrire = () => { champ.value = libre || nomDe(valeur); croix.hidden = !effacer || !champ.value; loupe.style.display = croix.hidden ? '' : 'none'; };
  const ouvert = () => champ.getAttribute('aria-expanded') === 'true';
  const nomDe = iso3 => lignes.find(l => l.iso3 === iso3)?.nom ?? '';
  function viser(i) {
    vues[actif]?.li.classList.remove('vise');
    actif = i;
    const l = vues[actif];
    if (!l) { champ.removeAttribute('aria-activedescendant'); return; }
    l.li.classList.add('vise');
    champ.setAttribute('aria-activedescendant', l.li.id);
    const haut = l.li.offsetTop, bas = haut + l.li.offsetHeight;          // pas scrollIntoView : il ferait aussi défiler la page
    if (haut < liste.scrollTop) liste.scrollTop = haut;
    else if (bas > liste.scrollTop + liste.clientHeight) liste.scrollTop = bas - liste.clientHeight;
  }
  function filtrer(texte) {
    const q = simple(texte.trim());
    const rang = l => (!q ? 0 : l.cle.startsWith(q) ? 0 : l.cle.includes(` ${q}`) ? 1 : l.cle.includes(q) ? 2 : l.iso3.toLowerCase() === q ? 2 : 9);
    vues[actif]?.li.classList.remove('vise');
    vues = lignes.map(l => ({ ...l, r: rang(l) })).filter(l => l.r < 9).sort((a, b) => a.r - b.r);
    lignes.forEach(l => { l.li.hidden = true; });
    vues.forEach(l => { l.li.hidden = false; liste.append(l.li); });
    rien.hidden = !!vues.length;
    actif = -1;
    viser(q ? 0 : Math.max(0, vues.findIndex(l => l.iso3 === valeur)));
  }
  function ouvrir() {
    if (ouvert()) return;
    window.Sound?.clic?.();
    lignes.forEach(l => { l.li.querySelector('.cherche-detail')?.remove(); const d = detail?.(l.iso3); if (d) { d.classList.add('cherche-detail'); l.li.append(d); } l.li.setAttribute('aria-selected', String(l.iso3 === valeur)); });
    champ.setAttribute('aria-expanded', 'true');
    e.classList.add('ouverte');
    filtrer('');
  }
  function fermer() {
    if (!ouvert()) return;
    champ.setAttribute('aria-expanded', 'false');
    champ.removeAttribute('aria-activedescendant');
    e.classList.remove('ouverte');
    ecrire();
  }
  function prendre(l) {
    if (!l) return;
    valeur = l.iso3; libre = '';
    fermer();
    choisir(l.iso3);
  }
  champ.addEventListener('focus', () => { ouvrir(); champ.select(); });
  champ.addEventListener('pointerdown', () => { if (document.activeElement === champ) ouvrir(); });
  champ.addEventListener('blur', fermer);
  champ.addEventListener('input', () => { window.Sound?.touche?.(); ouvrir(); filtrer(champ.value); });
  champ.addEventListener('keydown', ev => {
    const pas = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }[ev.key];
    if (pas) { if (ouvert()) { viser(Math.max(0, Math.min(vues.length - 1, actif + pas))); window.Sound?.tic?.(undefined, 0.3); } else ouvrir(); }
    else if (ev.key === 'Enter' && ouvert()) prendre(vues[actif]);
    else if (ev.key === 'Escape' && ouvert()) { fermer(); ev.stopPropagation(); }
    else return;
    ev.preventDefault();
  });
  let passee = 0;                                                          // la ligne en haut de la liste : un cran à chacune qui passe, au défilement
  liste.addEventListener('scroll', () => { const i = Math.round(liste.scrollTop / (vues[0]?.li.offsetHeight || 40)); if (i !== passee && ouvert()) window.Sound?.cran?.(1 - i / vues.length, 0.45); passee = i; }, { passive: true });
  liste.addEventListener('pointerdown', ev => ev.preventDefault());         // le champ garde le focus pendant le clic
  liste.addEventListener('click', ev => { const li = ev.target.closest('[role="option"]'); if (li) { prendre(vues.find(l => l.li === li)); champ.blur(); } });
  liste.addEventListener('pointermove', ev => { const li = ev.target.closest('[role="option"]'), i = vues.findIndex(l => l.li === li); if (i >= 0 && i !== actif) { vues[actif]?.li.classList.remove('vise'); actif = i; li.classList.add('vise'); champ.setAttribute('aria-activedescendant', li.id); } });
  return {
    element: e,
    poser(iso3, nom = '') { valeur = iso3; libre = nom; if (!ouvert()) ecrire(); },
  };
}
