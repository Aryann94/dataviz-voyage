// ===== Ce que la carte graphique met du temps à faire la première fois, fait avant qu'on regarde =====
// Elle travaille à côté de la page. Le premier dessin de chaque programme lui demande beaucoup, jusqu'à 0,2 s, et la page s'arrête dès qu'elle lui pose une question entre-temps.

// Attend qu'elle ait tout fini, sans arrêter la page
export async function laisserFinir(gl) {
  const borne = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  for (let i = 0; borne && i < 250 && gl.getSyncParameter(borne, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise(r => setTimeout(r, 5));
  gl.deleteSync(borne);
}

// Le premier dessin d'une scène three.js déjà compilée : un objet par programme, l'un après l'autre. dessiner() : le dessin habituel de la page, à refaire après
export async function premierDessin(rendu, scene, dessiner, souffler) {
  const objets = [], choisis = new Map(), programme = o => rendu.properties.get([o.material].flat()[0]).currentProgram;
  scene.traverse(o => { if (o.isMesh) { objets.push(o); if (!choisis.has(programme(o))) choisis.set(programme(o), o); } });
  await laisserFinir(rendu.getContext());      // les questions de three.js, posées quand elle n'a plus rien à faire : la réponse est immédiate
  for (const p of choisis.keys()) { p?.getUniforms(); p?.getAttributes(); await souffler?.(); }
  const etats = objets.map(o => [o.visible, o.layers.mask]);
  objets.forEach(o => o.layers.set(1));                    // la caméra ne voit que la couche 0
  for (const o of choisis.values()) {
    o.visible = true; o.layers.set(0);
    dessiner();
    o.layers.set(1);
    await laisserFinir(rendu.getContext());
    await souffler?.();
  }
  objets.forEach((o, i) => { [o.visible, o.layers.mask] = etats[i]; });
}
