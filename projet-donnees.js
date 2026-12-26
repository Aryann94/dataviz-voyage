// ===== Page Projet : les données. Le mur continue à côté du panneau, avec les 12 fichiers accrochés =====
// Les fiches sont de vrais liens (projet.html) : on les déplace avec la caméra, comme si elles étaient sur le mur.
// Sans ce script, ou sans animation, elles se lisent après la partie technique.
import { ressort, avancer, borner } from './ressort.js';
import { MUR, entre, part } from './projet-objets.js';
import { creerPanneau, ECRANS as PANNEAU } from './projet-panneau.js';

const GLISSE = [0, 1], ECRANS = 1.5;      // en écrans défilés après le panneau : la caméra glisse, puis un temps pour lire. La hauteur de .pj-presentation en dépend (projet.css)
const PENCHES = [-1.3, 0.9, -0.6, 1.4, -1, 0.7];      // en degrés

creerSuite.ecrans = PANNEAU + ECRANS;      // la valise en a besoin avant que tout soit prêt
// La suite de la valise : le panneau, puis les données (projet-valise.js l'appelle à chaque image)
export async function creerSuite(outils) {
  const panneau = await creerPanneau(outils), { camera, zone } = outils, section = zone.querySelector('.pj-donnees'), mur = section.querySelector('.pj-accroche');
  const fiches = [...section.querySelectorAll('.pj-carte')].map((el, i) => ({ el, repos: PENCHES[(i * 5 + (i > 5 ? 2 : 0)) % 6], balance: ressort(0, 7 + (i * 7 % 5) * 0.5, 0.16, 0.01) }));
  const place = { x: 0, y: 0 }, suite = zone.closest('.page').querySelector('.pj-mur'), papier = { cle: '', url: '' };
  let H = 1, but = 0, avant = null, vitesse = 0, arrive = false, etait = false;      // etait : la caméra est déjà sur les données, le panneau n'a plus à retenir le défilement
  const poser = f => { f.el.style.rotate = `${(f.repos + f.balance.v).toFixed(2)}deg`; };
  fiches.forEach(poser);
  // Au clavier, Tab peut entrer ici alors que la caméra est encore ailleurs : on y va
  section.addEventListener('focusin', () => { if (!arrive && zone.closest('.avec-valise')) document.getElementById('donnees').scrollIntoView({ behavior: 'auto' }); });

  return {
    ecrans: creerSuite.ecrans, place, vif: false, clic: panneau.clic, get limite() { return etait ? null : panneau.limite; },
    *mesures(m) {
      yield* panneau.mesures(m); H = m.H; avant = null;
      const large = m.VH0 * m.W / m.H;
      but = panneau.place.x + Math.max(1.35 * large, 0.62 * large + 5.2);      // assez loin pour ne plus voir le panneau
      // Le même mur continue sous la scène (.pj-mur, projet.css) : un carreau a la même taille en pixels et tombe au même endroit
      const px = m.H * m.z0 / (m.VH0 * (m.z0 - MUR.z)), t = MUR.pas * px, y = panneau.place.y * px - m.H / 2, dpr = Math.min(2, devicePixelRatio || 1);
      for (const [nom, v] of [['--carreau', t], ['--mur-x', m.W / 2 - but * px], ['--mur-y', y]]) suite.style.setProperty(nom, `${v.toFixed(3)}px`);
      const premiere = Math.floor(-y / t) + 1, cle = `${Math.round(t * dpr)} ${premiere}`;
      if (cle !== papier.cle) { papier.cle = cle; outils.mur.papier(Math.round(t * dpr), premiere, outils.souffler).then(b => { if (cle !== papier.cle || !b) return; URL.revokeObjectURL(papier.url); suite.style.setProperty('--mur', `url(${papier.url = URL.createObjectURL(b)})`); }); }
      outils.mur.bord.set(Math.floor((panneau.place.y - m.H / 2 / px) / MUR.pas), but - large);
    },
    avancer(dt, s, souris) {
      const e = part(GLISSE, s - panneau.ecrans), chemin = panneau.avancer(dt, s, e > 0.3 ? null : souris), ici = e > 0;
      place.x = entre(panneau.place.x, but, e); place.y = panneau.place.y; arrive = e > 0.95;
      const px = H / (2 * Math.tan(camera.fov * Math.PI / 360) * (camera.position.z - MUR.z)), x = (but - place.x) * px;      // à la distance du mur
      if ((ici || etait) && x !== avant) mur.style.setProperty('--x', `${x.toFixed(1)}px`);
      etait = ici;      // remonter d'un coup : il faut encore ranger les fiches, une fois
      // Quand le mur s'arrête, les fiches se balancent un peu
      vitesse += ((avant === null ? 0 : (x - avant) / Math.max(dt, 1e-3)) - vitesse) * Math.min(1, dt * 12); avant = x;
      let vif = false;
      for (const f of fiches) { f.balance.but = ici ? borner(-7, 7, vitesse / innerWidth * -4) : 0; if (avancer(f.balance, dt)) { vif = true; poser(f); } }
      this.vif = panneau.vif || vif;
      return chemin;
    },
  };
}
