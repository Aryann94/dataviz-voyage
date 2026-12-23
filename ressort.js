// ===== Ressort : une valeur qui rejoint son but avec de l'élan. Tout ce qui bouge sur la page Budget passe par ici =====
// On change le but, jamais la valeur : une nouvelle demande au milieu d'un mouvement le prolonge, sans saut.
export const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const borner = (min, max, v) => Math.min(max, Math.max(min, v));

export const freiner = u => 1 - (1 - borner(0, 1, u)) ** 2;      // part vite puis ralentit jusqu'au bout, sans arrêt en route

// raideur : la vitesse du mouvement. frein : à 1 il se pose sans dépasser, en dessous il dépasse un peu puis revient. fin : à cet écart, il est arrivé.
export const ressort = (v, raideur = 13, frein = 0.85, fin = 0.004) => ({ v, but: v, vitesse: 0, raideur, frein, fin });

// Tout de suite, sans mouvement
export function poser(r, v) { r.v = r.but = v; r.vitesse = 0; }

// Un pas de dt secondes. Rend vrai tant que ça bouge.
export function avancer(r, dt) {
  if (r.v === r.but && !r.vitesse) return false;
  if (calme) { poser(r, r.but); return true; }
  r.vitesse += (r.raideur ** 2 * (r.but - r.v) - 2 * r.frein * r.raideur * r.vitesse) * dt;
  r.v += r.vitesse * dt;
  if (Math.abs(r.but - r.v) < r.fin && Math.abs(r.vitesse) < r.fin * 20) poser(r, r.but);
  return true;
}

// Combien de pixels dessiner pour 1 px de page. Quand on zoome avec les doigts (loupe), un canvas serait étiré et flou : on le redessine plus fin.
// Un navigateur refuse un canvas trop grand, d'où les deux plafonds.
export const finesse = (dpr, loupe, W, H) => (loupe <= 1 ? dpr : Math.max(dpr, Math.min(dpr * loupe, Math.sqrt(16e6 / (W * H)), 8000 / Math.max(W, H))));
