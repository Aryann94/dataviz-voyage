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

// La même chose pendant que la page vit : des objets pas encore dans sa scène, préparés dans une autre (labo) et dessinés dans une petite image que personne ne voit (essai).
// Chaque passage range ce qu'il a changé avant de rendre la main : la page se dessine entre deux. Après, leur première apparition ne coûte plus rien
export async function preparerAPart(rendu, labo, camera, essai, souffler) {
  const formes = [], choisis = new Map(), matieres = new Set(), images = new Set(), gl = rendu.getContext();
  labo.traverse(o => { if (o.isMesh) formes.push(o); });
  for (const o of formes) for (const m of [o.material].flat()) if (!matieres.has(m)) {
    matieres.add(m); rendu.compile(o, camera, labo); await souffler();
    if (m.map) images.add(m.map); for (const { value } of Object.values(m.uniforms ?? {})) if (value?.isTexture) images.add(value);
  }
  const programme = o => rendu.properties.get([o.material].flat()[0]).currentProgram;
  for (const o of formes) if (!choisis.has(programme(o))) choisis.set(programme(o), o);
  for (const p of choisis.keys()) for (let i = 0; p && i < 200 && !p.isReady(); i++) await new Promise(r => setTimeout(r, 10));
  await laisserFinir(gl);
  for (const p of choisis.keys()) { p?.getUniforms(); p?.getAttributes(); await souffler(); }
  for (const t of images) { rendu.initTexture(t); await laisserFinir(gl); await souffler(true); }
  const dessiner = liste => {
    const garde = [], vus = new Set(liste), couches = camera.layers.mask;
    labo.traverse(o => { garde.push([o, o.visible, o.layers.mask, o.frustumCulled]); o.visible = true; o.frustumCulled = false; o.layers.set(vus.has(o) ? 0 : 1); });
    camera.layers.set(0); rendu.setRenderTarget(essai); rendu.clear(); rendu.render(labo, camera);
    for (const [o, v, l, f] of garde) { o.visible = v; o.layers.mask = l; o.frustumCulled = f; }
    camera.layers.mask = couches;
  };
  for (const o of choisis.values()) { dessiner([o]); await laisserFinir(gl); await souffler(); }
  const premiers = new Set(choisis.values()), reste = formes.filter(o => !premiers.has(o));
  for (let i = 0; i < reste.length; i += 6) { dessiner(reste.slice(i, i + 6)); await souffler(); }
}
