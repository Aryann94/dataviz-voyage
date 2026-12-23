// ===== Entrée : avec ou sans le son. Le chargement attend ce choix, et ce clic débloque l'audio. =====
// Le choix « avec le son » n'est demandé qu'une fois. Aux visites suivantes, il ne manque que le clic exigé par les navigateurs : un seul bouton, « Entrer ».
const Gate = {
  async ask() {
    const el = document.querySelector('.pl-gate');
    if (!el) return false;                                            // pas d'écran de choix : on entre sans le son
    if (await window.Sound?.autorise?.()) { await Sound.start(); return true; }      // déjà choisi, et ce navigateur laisse le son repartir seul : on entre directement
    window.Sound?.prepare();                                          // le moteur audio se prépare pendant qu'on choisit
    return new Promise(resolve => {
      const yes = el.querySelector('[data-sound="on"]'), no = el.querySelector('[data-sound="off"]');
      if (window.Sound?.voulu) { no.remove(); yes.textContent = 'Entrer'; }
      el.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-open')));   // apparition en douceur
      let done = false;
      const pick = async withSound => {
        if (done) return;
        done = true;
        el.inert = true;                                              // plus cliquable
        if (withSound && window.Sound) await Sound.start();           // au plus 0,4 s : son et nuages partent ensemble
        el.classList.remove('is-open');
        setTimeout(() => el.remove(), 700);                           // disparu : on le retire de la page
        resolve(withSound);
      };
      yes.addEventListener('click', () => pick(true));
      no.addEventListener('click', () => pick(false));
    });
  },
};
window.Gate = Gate;