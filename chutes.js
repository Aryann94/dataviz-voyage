// ===== Les chutes : ce que les ciseaux coupent se décroche et tombe en tournant sur lui-même =====
const PESANTEUR = 1700, AIR = 0.9;     // px/s², et freinage par l'air
const MAX = 90;                        // au-delà, les morceaux suivants disparaissent sans tomber

// g : le dessin où elles tombent. tons : { encre, papier, dos }. couleurs : celles des quatre postes.
export function creerChutes(g, { couleurs, tons }) {
  let liste = [];
  return {
    get nombre() { return liste.length; },
    // x, y : le centre du morceau. parts : [{ k, haut, h }], ses couleurs depuis le haut. angle : 0 pour un ticket suspendu, un quart de tour s'il est couché.
    ajouter({ x, y, large, long, parts, vx = 0, angle = 0 }) {
      if (long < 4 || liste.length >= MAX) return;
      liste.push({ x, y, large, long, parts, angle, vx: vx + (Math.random() - 0.5) * 120, vy: 30, tourne: (Math.random() - 0.5) * 2.4, volte: 0, vVolte: 1 + Math.random() * 3 });
    },
    avancer(dt, bas) {
      for (const c of liste) {
        c.vy = (c.vy + PESANTEUR * dt) * Math.exp(-AIR * dt);
        c.vx += Math.sin(c.y / 70 + c.vVolte) * 260 * dt;                 // il part de côté, comme une feuille
        c.x += c.vx * dt; c.y += c.vy * dt; c.angle += c.tourne * dt; c.volte += c.vVolte * dt;
      }
      if (liste.length) liste = liste.filter(c => c.y - c.long < bas);
      return liste.length > 0;
    },
    dessiner() {
      for (const { x, y, large: l, long: h, parts, angle, volte } of liste) {
        const face = Math.cos(volte);                                     // il montre son dos à chaque demi-tour
        g.save();
        g.translate(x, y); g.rotate(angle); g.scale(face || 0.01, 1);
        g.lineJoin = 'round'; g.strokeStyle = tons.encre;
        g.lineWidth = 3; g.strokeRect(-l / 2, -h / 2, l, h);
        g.fillStyle = face > 0 ? tons.papier : tons.dos; g.fillRect(-l / 2, -h / 2, l, h);
        g.lineWidth = 1.2;
        if (face > 0) for (const p of parts) { g.fillStyle = couleurs[p.k]; g.fillRect(-l / 2, -h / 2 + p.haut, l, p.h); g.strokeRect(-l / 2, -h / 2 + p.haut, l, p.h); }
        g.restore();
      }
    },
  };
}
// Les couleurs d'un morceau : la partie de chaque tranche entre deux longueurs
export const decouper = (tranches, de, jusqua) => tranches
  .map(({ k, haut, h }) => ({ k, haut: Math.max(de, haut) - de, h: Math.min(jusqua, haut + h) - Math.max(de, haut) }))
  .filter(p => p.h > 0.5);
