// ===== Le tiroir : au téléphone, un volet posé en bas de l'écran, devant le globe =====
// Fermé, il ne montre que son haut, l'essentiel. On le tire, ou on touche sa poignée, pour lire le reste.
// Ses cases sont côte à côte : passer de l'une à l'autre fait glisser le rail.
import { avancer, borner, poser, ressort } from './ressort.js';

// ----- Réglages -----
const SEUIL   = 7;                     // px : en dessous, le doigt touche ; au-delà, il tire
const LANCE   = 0.35;                  // px par ms : un geste plus vif décide du sens à lui seul
const RETIENT = 0.2;                   // passé ses butées, le tiroir ne suit plus qu'un peu le doigt
const CHEVRON = 18;                    // degrés : la poignée pointe vers le haut quand il est fermé, vers le bas quand il est ouvert

// nombre : combien de cases. La page place element puis socle (la bande qui cache le bas du tiroir, sous le menu), et appelle avancer(dt) à chaque image.
export function creerTiroir(nombre) {
  const creer = (balise, classe) => Object.assign(document.createElement(balise), { className: classe });
  const element = creer('div', 'tiroir ferme'), socle = creer('div', 'tiroir-socle'), poignee = creer('button', 'tiroir-poignee'), rail = creer('div', 'tiroir-rail');
  const cases = Array.from({ length: nombre }, () => creer('div', 'tiroir-case')), traits = [creer('i', ''), creer('i', '')];
  poignee.type = 'button';
  poignee.setAttribute('aria-label', 'Détail');
  poignee.append(...traits); rail.append(...cases); element.append(poignee, rail);

  const haut = ressort(0, 16, 0.9, 0.3), cote = ressort(0, 12, 1, 0.002);      // haut : de combien il est ouvert (px). cote : la case montrée
  let ouvert = false, vue = 0, prise = null, tire = -1e9, apres = null;
  const course = () => Math.max(0, rail.offsetTop + cases[vue].offsetHeight - (socle.offsetTop - element.offsetTop));

  function dessiner() {
    const c = course(), pli = CHEVRON * (c ? borner(-1.4, 1.4, 1 - 2 * haut.v / c) : 1);
    element.style.transform = haut.v ? `translateY(${(-haut.v).toFixed(1)}px)` : '';
    rail.style.transform = cote.v ? `translateX(${(-100 * cote.v).toFixed(2)}%)` : '';
    traits.forEach((t, i) => { t.style.rotate = `${(i ? pli : -pli).toFixed(1)}deg`; });
    element.classList.toggle('ferme', !ouvert && !haut.v && !prise);      // fermé et posé : ce qui est caché ne se lit pas et ne se prend pas au clavier
  }
  function basculer(oui, elan = 0) {
    if (oui !== ouvert) { ouvert = oui; if (elan) window.Sound?.clic?.(); }      // au doigt, le bouton n'a pas fait son bruit
    poignee.setAttribute('aria-expanded', String(ouvert));
    haut.but = ouvert ? course() : 0; haut.vitesse += elan;
    dessiner();
  }
  function montrer(i, fin) {             // fin : appelé quand la case est en place
    vue = i; cote.but = i;
    cases.forEach((c, k) => { c.inert = k !== i; });
    if (cote.v === i) fin?.(); else apres = fin;
  }

  poignee.addEventListener('click', () => basculer(!ouvert));
  element.addEventListener('pointerdown', ev => { if (!ev.button && !prise) prise = { id: ev.pointerId, y: ev.clientY, v: 0, t: ev.timeStamp, bouge: false }; });
  element.addEventListener('pointermove', ev => {
    if (prise?.id !== ev.pointerId) return;
    const monte = prise.y - ev.clientY;
    if (!prise.bouge) {
      if (Math.abs(monte) < SEUIL) return;
      Object.assign(prise, { bouge: true, de: haut.v, depuis: ev.clientY });
      element.setPointerCapture(ev.pointerId);
    }
    const c = course(), y = prise.de + prise.depuis - ev.clientY, dt = Math.max(1, ev.timeStamp - prise.t);
    poser(haut, y < 0 ? y * RETIENT : y > c ? c + (y - c) * RETIENT : y);
    Object.assign(prise, { y: ev.clientY, t: ev.timeStamp, v: 0.5 * prise.v + 0.5 * monte / dt });
    dessiner();
  });
  const lacher = ev => {
    if (prise?.id !== ev.pointerId) return;
    const { bouge, v, t } = prise;
    prise = null;
    if (!bouge) return;
    tire = ev.timeStamp;
    const vif = ev.timeStamp - t > 80 ? 0 : v;
    basculer(Math.abs(vif) > LANCE ? vif > 0 : haut.v > course() / 2, vif * 1000 || 1e-3);
  };
  element.addEventListener('pointerup', lacher);
  element.addEventListener('pointercancel', lacher);
  element.addEventListener('click', ev => { if (ev.timeStamp - tire < 400) { ev.preventDefault(); ev.stopPropagation(); } }, true);      // on a tiré depuis un bouton : ce n'est pas un clic
  montrer(0); basculer(false);

  return {
    element, socle, cases, montrer,
    fermer: () => { if (ouvert) basculer(false); },
    avancer(dt) {
      let bouge = false;
      if (ouvert && !prise?.bouge) haut.but = course();                    // son contenu a pu changer de hauteur
      for (let i = 0; i < 3; i++) { if (!prise?.bouge) bouge = avancer(haut, dt / 3) || bouge; bouge = avancer(cote, dt / 3) || bouge; }
      if (!bouge) return;
      dessiner();
      if (cote.v === cote.but && apres) { const fin = apres; apres = null; fin(); }
    },
    get ouvert() { return ouvert; },
  };
}
