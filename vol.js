// ===== L'avion du globe : posé sur le pays du passeport, il file vers la destination en laissant un fil pointillé =====
// Le fil relie toujours les deux pays. Changer de destination déplace son bout, changer de passeport déplace son départ :
// l'avion n'est jamais remis à sa place d'un coup.
import * as THREE from 'three';

// ----- Réglages -----
const LONG    = 46;                    // px : longueur de l'avion à l'écran
const FIL     = [1.5, 13, 0.56];       // px : demi-épaisseur du fil, longueur d'un tiret et de son vide, part pleine
const HAUTEUR = [0.3, 0.27];           // altitude du vol selon la distance, et son maximum (part du rayon de la Terre)
const DUREE   = [0.9, 0.55];           // secondes : base, et par radian parcouru
const VIRAGE  = 9;                     // vitesse à laquelle le nez de l'avion suit sa route
const CONTOUR = 2.2;                   // px : liseré clair, pour voir l'avion sur toutes les couleurs
const TRONCONS = 120;

// ----- L'avion : un fuselage rond, deux ailes, une queue -----
function modele() {
  const fuselage = new THREE.LatheGeometry([[0, -.5], [.045, -.45], [.085, -.3], [.115, -.1], [.115, .22], [.1, .36], [.06, .46], [0, .5]].map(p => new THREE.Vector2(...p)), 16).rotateX(Math.PI / 2);
  const plaque = (points, epais) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), { depth: epais, bevelEnabled: false }).translate(0, 0, -epais / 2);
  const double = p => [...p, ...p.toReversed().filter(([x]) => x > 0).map(([x, z]) => [-x, z])];
  const ailes = plaque(double([[0, .2], [.1, .17], [.52, -.1], [.52, -.21], [.1, -.1], [0, -.1]]), .05).rotateX(Math.PI / 2);
  const arriere = plaque(double([[0, -.28], [.21, -.41], [.21, -.5], [0, -.46]]), .04).rotateX(Math.PI / 2).translate(0, .03, 0);
  const derive = plaque([[-.22, .05], [-.4, .3], [-.51, .3], [-.47, .03]], .045).rotateY(-Math.PI / 2);
  const position = [], normal = [], lisse = [];
  for (const g of [fuselage, ailes, arriere, derive].map(g => (g.index ? g.toNonIndexed() : g))) {
    const p = g.attributes.position, n = g.attributes.normal, somme = new Map(), cle = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
    for (let i = 0; i < p.count; i++) { const v = somme.get(cle(i)) ?? new THREE.Vector3(); somme.set(cle(i), v.add(new THREE.Vector3().fromBufferAttribute(n, i))); }
    position.push(...p.array); normal.push(...n.array);
    for (let i = 0; i < p.count; i++) lisse.push(...somme.get(cle(i)).clone().normalize().toArray());      // le contour suit une direction commune aux faces voisines : pas de trou aux angles
  }
  const g = new THREE.BufferGeometry();
  for (const [nom, v] of Object.entries({ position, normal, lisse })) g.setAttribute(nom, new THREE.Float32BufferAttribute(v, 3));
  return g;
}

const glisse = (a, b, k, sortie = new THREE.Vector3()) => {      // d'un point à l'autre par le plus court chemin sur la Terre
  const w = a.angleTo(b);
  return w < 1e-4 ? sortie.copy(b) : sortie.copy(a).multiplyScalar(Math.sin((1 - k) * w) / Math.sin(w)).addScaledVector(b, Math.sin(k * w) / Math.sin(w)).normalize();
};

// onduler : ajoute à un programme l'ondulation de l'eau, la même que pour les pays
export function creerVol({ terre, U, onduler, soleil, frontiere, calme, encre, clair, lisere }) {
  const v = { a: new THREE.Vector3(0, 0, 1), b: new THREE.Vector3(0, 0, 1), debut: 0, fin: 0, saut: 0, taille: 0, serre: 1 };      // debut, fin : la part du fil déjà mangée, et déjà tracée
  const EAU = { eauVitesse: U.eauVitesse, uForme: U.uForme };
  const F = { ...EAU, uPixel: U.uPixel, uEncre: { value: encre }, uA: { value: v.a }, uB: { value: v.b }, uFil: { value: new THREE.Vector4() }, uSaut: { value: 0 } };      // uFil : début, fin, altitude, sol
  const CHEMIN = `
    uniform vec3 uA, uB; uniform vec4 uFil; uniform float uSaut, uPixel;
    vec3 chemin(float t) {
      float w = acos(clamp(dot(uA, uB), -1., 1.));
      vec3 p = w < 1e-3 ? uA : (sin((1. - t) * w) * uA + sin(t * w) * uB) / sin(w);
      return normalize(p) * (uFil.w + uFil.z * sin(3.14159 * t) + uSaut * t * t * t);
    }`;
  const tube = new THREE.CylinderGeometry(1, 1, 1, 6, TRONCONS, true);
  const fil = new THREE.Mesh(tube, new THREE.ShaderMaterial({ uniforms: F, side: THREE.DoubleSide, vertexShader: onduler(CHEMIN + `
    varying float vT;
    void main() {
      float t = mix(uFil.x, uFil.y, position.y + .5); vT = t;
      vec3 c = chemin(t), sens = normalize(chemin(t + .004) - chemin(t - .004) + 1e-6), cote = normalize(cross(sens, normalize(c))), haut = cross(cote, sens);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(c + (cote * position.x + haut * position.z) * uPixel * ${FIL[0].toFixed(2)}, 1.);
    }`), fragmentShader: `
    uniform vec3 uEncre, uA, uB; uniform float uPixel; varying float vT;
    void main() {
      float w = acos(clamp(dot(uA, uB), -1., 1.));
      if (fract(vT * w / (uPixel * ${FIL[1].toFixed(1)})) > ${FIL[2].toFixed(2)}) discard;
      gl_FragColor = vec4(uEncre, 1.);
    }` }));

  // L'avion et la boule du départ : deux tons comme l'astronaute, mais encre sur liseré clair. Blancs, ils se perdaient sur le pays du passeport.
  const P = { ...EAU, uLisere: { value: lisere }, uClair: { value: clair }, uOmbre: { value: encre }, uContour: { value: 0 } };
  const jouet = geometrie => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geometrie, new THREE.ShaderMaterial({ uniforms: P, vertexShader: onduler(`attribute vec3 lisse; uniform float uContour; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + lisse * uContour, 1.); }`), fragmentShader: `uniform vec3 uLisere; void main() { gl_FragColor = vec4(uLisere, 1.); }`, side: THREE.BackSide })));
    g.add(new THREE.Mesh(geometrie, new THREE.ShaderMaterial({ uniforms: P, vertexShader: onduler(`varying vec3 vN; void main() { vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`), fragmentShader: `
      uniform vec3 uClair, uOmbre; varying vec3 vN;
      void main() { float d = dot(normalize(vN), vec3(${soleil.map(x => (x / Math.hypot(...soleil)).toFixed(4)).join(', ')})); gl_FragColor = vec4(mix(uOmbre, uClair, smoothstep(-.03, .03, d - ${frontiere.toFixed(2)})), 1.); }` })));
    return g;
  };
  const avion = jouet(modele());
  const rond = new THREE.SphereGeometry(.5, 18, 12); rond.setAttribute('lisse', rond.attributes.normal);
  const depart = jouet(rond);
  for (const o of [fil, avion, depart]) { o.traverse(m => { m.frustumCulled = false; }); terre.add(o); }

  // ----- Où est l'avion : même courbe que dans le programme du fil -----
  const chemin = (t, s = new THREE.Vector3()) => glisse(v.a, v.b, t, s).multiplyScalar(F.uFil.value.w + F.uFil.value.z * Math.sin(Math.PI * t) + v.saut * t ** 3);
  const repere = new THREE.Matrix4(), nez = new THREE.Vector3(), haut = new THREE.Vector3(), cote = new THREE.Vector3(), route = new THREE.Quaternion(), avant = new THREE.Vector3(), auSol = new THREE.Vector3(), repli = new THREE.Vector3();
  let pose = false, chaud = true, tl = null, suite = null, chezSoi = null, but = null;

  function avancer(dt, rayon) {            // rayon : celui de la Terre à l'écran, en px. Rend vrai s'il faut redessiner.
    // Plus petit sur un petit écran et entre deux pays voisins, sinon il les cacherait
    const w = v.a.angleTo(v.b), serre = Math.max(.55, Math.min(1, w > 1e-3 ? w * rayon / (LONG * 3) : 1)) * Math.max(.72, Math.min(1, rayon / 260));
    const ajuste = Math.abs(serre - v.serre) > .004;
    v.serre = ajuste && !chaud && !calme ? v.serre + (serre - v.serre) * (1 - Math.exp(-dt * 8)) : serre;
    const taille = LONG / rayon * v.taille * v.serre;
    // L'avion s'arrête le nez sur le pays, pas dessus. Une fois chez lui, il est au centre.
    const recul = w > 1e-3 ? Math.min(taille * .62, w * .35) / w * (1 - v.debut) : 0;
    const fin = v.fin * (1 - recul);
    F.uFil.value.set(Math.min(v.debut, fin), fin, Math.min(HAUTEUR[1], w * HAUTEUR[0]), 1 + U.uRelief.value * 1.3 + taille * .13);
    F.uSaut.value = v.saut;
    P.uContour.value = CONTOUR / LONG / v.serre;
    fil.visible = w > 1e-3 && fin > v.debut + 1e-3;
    avion.visible = v.taille > .01;
    const ici = chemin(fin);
    haut.copy(ici).normalize();
    // Le nez suit le déplacement au sol. L'altitude et le recul changent avec le zoom : ils ne comptent pas, sinon l'avion se cabre ou se retourne.
    const sol = glisse(v.a, v.b, v.fin, auSol);
    nez.copy(sol).sub(avant);
    const bouge = !chaud && nez.length() > 1e-5;
    if (!bouge && w > 1e-3 && v.fin > .02) glisse(v.a, v.b, Math.min(1, v.fin + .01), nez).sub(glisse(v.a, v.b, v.fin - .01, cote));
    else if (chaud) nez.set(haut.z, .45, -haut.x);         // première pose, sans route à suivre : le nez vers l'est
    if (bouge || chaud || (w > 1e-3 && v.fin > .02)) {
      nez.addScaledVector(haut, -nez.dot(haut)).normalize();
      if (w > 1e-3) {                                      // il monte puis redescend avec la courbe
        const sens = glisse(v.a, v.b, Math.min(1, fin + .01), cote).sub(glisse(v.a, v.b, Math.max(0, fin - .01), repli)).dot(nez) < 0 ? -1 : 1;
        nez.addScaledVector(haut, sens * .5 * F.uFil.value.z * Math.PI * Math.cos(Math.PI * fin) / w).normalize();
      }
      cote.crossVectors(haut, nez).normalize(); haut.crossVectors(nez, cote);
      route.setFromRotationMatrix(repere.makeBasis(cote, haut, nez));
    }
    avion.position.copy(ici); avion.scale.setScalar(Math.max(1e-4, taille));
    const reste = avion.quaternion.angleTo(route);
    if (reste > .002) { if (chaud || calme) avion.quaternion.copy(route); else avion.quaternion.slerp(route, 1 - Math.exp(-dt * VIRAGE)); }
    if (pose) chaud = false;
    avant.copy(sol);
    depart.position.copy(chemin(0));
    const boule = Math.min(1, Math.max(0, v.fin * w / .12)) * (1 - Math.min(1, v.debut * 4));      // elle sort quand l'avion est parti, et rentre quand le fil se fait manger
    depart.visible = boule > .01; depart.scale.setScalar(Math.max(1e-4, 11 / rayon * boule));
    return !!tl || reste > .002 || bouge || ajuste;
  }

  function finir() { tl = null; if (suite) { const s = suite; suite = null; relier(...s); } }
  // a : le pays du passeport, b : la destination ou null. Chacun est un point de la Terre (vecteur de longueur 1).
  function relier(a, b) {
    const memeA = chezSoi?.equals(a), memeB = b ? but?.equals(b) : !but;
    if (memeA && memeB) { suite = null; return 0; }
    if (tl?.demenage) { suite = [a, b]; tl.timeScale(3); return 0; }
    tl?.kill(); tl = null;
    const va = a.clone(), vb = b?.clone() ?? null;
    if (!pose || calme) {
      pose = true; chezSoi = va; but = vb;
      v.a.copy(va); v.b.copy(vb ?? va); Object.assign(v, { debut: 0, fin: vb ? 1 : 0, saut: 0 });
      if (vb) v.taille = 1; else if (calme) v.taille = 1; else if (!v.taille) tl = gsap.timeline({ onComplete: finir }).to(v, { taille: 1, duration: .7, ease: 'back.out(2)' }, .15);
      return 0;
    }
    const bouger = (point, vers, duree, ease, quand = 0) => { const de = point.clone(), k = { k: 0 }; if (de.angleTo(vers) > 1e-4) tl.to(k, { k: 1, duration: duree, ease, onUpdate: () => glisse(de, vers, k.k, point) }, quand); };
    const temps = w => DUREE[0] + DUREE[1] * w;
    v.taille = 1;
    tl = gsap.timeline({ onComplete: finir });
    let duree;
    if (vb) {
      duree = temps(v.fin < .02 ? va.angleTo(vb) : v.b.angleTo(vb));
      if (v.fin < .02) v.b.copy(vb);
      else { bouger(v.b, vb, duree, 'power2.inOut'); tl.to(v, { saut: Math.min(.09, v.b.angleTo(vb) * .2), duration: duree / 2, ease: 'sine.out' }, 0).to(v, { saut: 0, duration: duree / 2, ease: 'sine.in' }, duree / 2); }
      bouger(v.a, va, duree, 'power2.inOut');
      tl.to(v, { fin: 1, duration: duree, ease: 'power2.inOut' }, 0);
    } else if (memeA) {                    // retour : l'avion rembobine son fil
      duree = .5 + .25 * v.a.angleTo(v.b);
      bouger(v.a, va, duree, 'power2.inOut');
      tl.to(v, { fin: 0, saut: 0, duration: duree, ease: 'power2.inOut' }, 0);
    } else {                               // nouveau passeport : l'avion y va s'il n'y est pas déjà, et le fil le rejoint
      if (v.fin < .02) v.b.copy(va);
      const w = v.fin < .02 ? v.a.angleTo(va) : v.b.angleTo(va);
      duree = w < 1e-3 ? .7 : temps(w);
      bouger(v.b, va, duree, 'power2.inOut');
      tl.to(v, { fin: 1, saut: 0, duration: duree, ease: 'power2.inOut' }, 0)
        .to(v, { debut: 1, duration: duree * .8, ease: 'power2.inOut' }, w < 1e-3 ? 0 : duree * .35)
        .add(() => { v.a.copy(va); v.b.copy(va); v.debut = v.fin = 0; });
      tl.demenage = true;
    }
    chezSoi = va; but = vb;
    return duree;
  }
  return { relier, avancer, ancres: () => ({ depart: depart.position, arrivee: but }), get relie() { return !!but; } };
}
