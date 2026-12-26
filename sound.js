// ===== Son : musique (intro + boucle), vent généré, souffles et bruitages (Web Audio API) =====
// Rien ne joue avant un clic de l'utilisateur : les navigateurs l'interdisent.

// ----- Réglages -----
const SOUND = {
  files:  { music: 'sounds/musique.mp3', whoosh: 'sounds/whoosh.mp3' },   // pour changer un son : remplace le fichier en gardant le nom
  // La musique démarre à la fin de l'atterrissage, joue son intro une seule fois,
  // puis boucle entre start et end (en secondes), avec un fondu enchaîné à chaque raccord
  music:  {
    at:    0.9,     // quand elle démarre : 0 = début du freinage, 1 = astronaute posé
    start: 10,      // début du passage qui boucle (juste après l'intro)
    end:   42,     // fin du passage qui boucle (avant que le morceau ne se termine)
    rate:  0,   // décodage à 24 kHz : moitié moins de mémoire, aigus coupés au-dessus de 12 kHz (0 = qualité d'origine)
  },
  depart: 70,                                    // le curseur de volume à la première visite, sur 100
  volume: { master: 1.3, music: 0.28, wind: 0.45, whoosh: 0.7, ui: 0.25,
            cran: 0.18, tampon: 0.5, avion: 0.14, papier: 0.3, ciseaux: 0.3,
            volet: 0.24, valise: 0.4, rouleau: 0.16, bip: 0.2 },      // la page Projet
  survol: { force: 0.3, arret: 80 },             // un pays, une ligne : 30 % du tic d'un bouton, et seulement si la souris y reste 80 ms
  notes:  [587, 659, 784, 880, 988, 1175, 1319, 1568, 1760, 1976],   // ré mi sol la si, deux fois : des notes de la musique, pour ne jamais sonner faux avec elle
  wind:   { low: 250, high: 1400, rest: 0.1 },   // bande du vent (Hz) : au repos, à pleine vitesse ; part du vent au repos
  duck:   0.4,                                   // la musique baisse de 40 % si le vent souffle fort
  muffle: [16000, 450],                          // étouffement derrière une vitre (Hz) : dehors, puis au fond du casque, de la visière ou du hublot
  veil:   0.55,                                  // étouffement pendant une transition (part de celui du casque)
  xfade:  0,                                   // fondu enchaîné à chaque raccord de la boucle (secondes)
  fade:   0.6,                                   // fondu quand on active ou coupe le son (secondes)
  whooshAt: 0,                                   // début du souffle dans son fichier (secondes), si le fichier commence par un blanc
  startWait: 400,                                // au clic, on attend au plus 0,4 s que le son soit prêt avant de lancer l'image
};

const Sound = (() => {
  let ac = null, out, muffle, windBand, windGain, musicBus, white, soft, hall, printer;
  let on = false, timer = 0, musicStarted = false;
  let speed = 0, dive = 0, arrive = 0;           // reçus de la scène 3D à chaque image
  let glace = 0;                                 // comme dive, pour les autres pages : 0 dehors, 1 tout au fond, derrière la vitre
  let veil = 0;                                  // 1 pendant une transition : la musique s'étouffe et baisse, sans s'arrêter
  const loops = [], bufs = {}, raw = {};

  // 1) Un fichier n'est téléchargé que si le son va servir : à l'entrée du site, quand il était mis la dernière fois, ou quand on approche du bouton.
  //    Il passe après tout ce que la page affiche. Le décodage viendra avec le moteur audio
  const chargee = new Promise(ok => { if (document.readyState === 'complete') ok(); else addEventListener('load', ok, { once: true }); });
  const telecharger = k => (raw[k] ??= chargee.then(() => fetch(SOUND.files[k], { priority: 'low' }))
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .catch(() => { console.warn('Son : fichier introuvable', SOUND.files[k]); return null; }));
  if (document.querySelector('.pl-gate')) telecharger('whoosh');      // sur l'accueil, il doit être prêt pour le clic d'entrée

  // Décodage ; avec rate, on décode à une fréquence plus basse pour économiser la mémoire
  async function decode(k, rate = 0) {
    const data = await telecharger(k);
    if (!data) return null;
    try {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const ctx = rate && OAC ? new OAC(2, 1, rate) : ac;
      return (bufs[k] = await ctx.decodeAudioData(data));
    } catch (e) {
      console.warn('Son : fichier illisible', SOUND.files[k]);
      return null;
    }
  }

  // Bruit : du hasard (blanc), ou du hasard lissé, plus grave et plus doux (brun : le vent)
  function noise(seconds, brown) {
    const n = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
    }
    const drift = d[n - 1] - d[0];               // la fin rejoint le début : pas de clic quand la boucle repart
    for (let i = 0; i < n; i++) d[i] -= drift * i / (n - 1);
    return b;
  }

  // Boucle à intro : le premier tour joue depuis le tout début jusqu'à « end »,
  // les suivants rejouent « start → end », chacun commençant un peu avant la fin du précédent (fondu enchaîné)
  function loop(buf, bus, xf, from = 0, to = 0) {
    const end = to > from ? Math.min(to, buf.duration) : buf.duration;
    if (from >= end) from = 0;                   // réglages incohérents : on boucle le morceau entier
    loops.push({ buf, bus, from, end, xf: Math.min(xf, (end - from) / 3), next: 0, first: true });
    if (on) schedule();
  }
  function turn(l) {
    const t = l.next, off = l.first ? 0 : l.from, dur = l.end - off;
    const fadeIn = l.first ? 0.02 : l.xf;        // l'intro démarre nette, les raccords en fondu
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = l.buf;
    src.connect(g).connect(l.bus);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + fadeIn);
    g.gain.setValueAtTime(1, t + dur - l.xf);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.start(t, off, dur);
    l.next = t + dur - l.xf;
    l.first = false;
  }
  function schedule() {
    for (const l of loops) {
      if (l.next < ac.currentTime) l.next = ac.currentTime + 0.05;   // premier tour, ou retour après une pause
      while (l.next < ac.currentTime + 1) turn(l);                  // on programme toujours une seconde d'avance
    }
  }

  // 2) Le moteur audio, créé en pause quand les boutons apparaissent (la console peut le signaler : c'est normal)
  //    Circuit : musique et vent → étouffement (dans le casque) → volume général → haut-parleurs
  function prepare() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    ac.onstatechange = montrer;
    if ('audioSession' in navigator) { try { navigator.audioSession.type = 'playback'; } catch (e) {} }   // iPhone en mode silencieux
    out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
    muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = SOUND.muffle[0]; muffle.Q.value = 0.3;
    muffle.connect(out);

    // Le vent : du bruit brun, filtré sur une bande qui suit la vitesse de chute
    windBand = ac.createBiquadFilter(); windBand.type = 'bandpass'; windBand.Q.value = 0.8;
    windGain = ac.createGain(); windGain.gain.value = 0;
    const wind = ac.createBufferSource(); wind.buffer = soft = noise(4, true); wind.loop = true;
    wind.connect(windBand).connect(windGain).connect(muffle);
    wind.start();

    white = noise(1, false);                     // réserve de bruit blanc pour le souffle de secours
    setTimeout(() => { hall = echo(); });        // long à calculer, et il ne sert qu'à l'avion : dans un second temps
    musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(muffle);
    decode('whoosh');
    decode('music', SOUND.music.rate);           // prête à l'avance, elle ne démarre qu'à l'atterrissage (voir tick)
  }

  // L'écho d'un hall : du bruit qui s'éteint en 1,6 s
  function echo() {
    const n = Math.floor(ac.sampleRate * 1.6), b = ac.createBuffer(2, n, ac.sampleRate), c = ac.createConvolver(), f = ac.createBiquadFilter();
    for (const k of [0, 1]) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-5.5 * i / n); }
    c.buffer = b; f.type = 'lowpass'; f.frequency.value = 3200;
    f.connect(c).connect(out);
    return f;
  }

  // Toutes les 50 ms : la musique démarre au bon moment, les volumes et les filtres suivent la scène
  function tick() {
    if (!musicStarted && bufs.music && arrive >= SOUND.music.at) {   // fin de l'atterrissage : la musique commence
      musicStarted = true;
      loop(bufs.music, musicBus, SOUND.xfade, SOUND.music.start, SOUND.music.end);
    }
    schedule();
    const t = ac.currentTime, s = Math.min(Math.max(speed, 0), 1);
    const gust = 0.8 + 0.2 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);   // rafales lentes
    windGain.gain.setTargetAtTime(SOUND.volume.wind * (SOUND.wind.rest + (1 - SOUND.wind.rest) * s * s) * gust, t, 0.15);
    windBand.frequency.setTargetAtTime(SOUND.wind.low + (SOUND.wind.high - SOUND.wind.low) * s, t, 0.15);
    musicBus.gain.setTargetAtTime(SOUND.volume.music * (1 - SOUND.duck * Math.max(s, veil)), t, veil ? 0.12 : 0.3);
    muffle.frequency.setTargetAtTime(SOUND.muffle[0] * Math.pow(SOUND.muffle[1] / SOUND.muffle[0], Math.max(dive, glace, veil * SOUND.veil)), t, 0.15);
  }

  // Souffle : le fichier s'il est là, sinon un souffle généré (bruit dont le filtre monte vite)
  function whoosh(vol = SOUND.volume.whoosh, debut = SOUND.whooshAt) {
    if (!joue()) return;
    const t = ac.currentTime;
    if (bufs.whoosh) {
      const s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = bufs.whoosh; g.gain.value = vol;
      s.connect(g).connect(out);
      s.start(t, debut);
      return;
    }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = white; s.loop = true;
    f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(180, t);
    f.frequency.exponentialRampToValueAtTime(2800, t + 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    s.connect(f).connect(g).connect(out);
    s.start(t); s.stop(t + 1.25);
  }

  // ----- Bruitages : fabriqués par le code, comme le vent, donc calés sur ce qu'on voit -----
  // Chacun est fait de notes (un ton qui glisse) et de frottements (du bruit dans un filtre qui glisse).
  // de, vers : hertz. quand, attaque, duree : secondes
  // echo : la part envoyée dans le hall. glisse : quand le ton arrive avant la fin du son. voie : par où le son sort
  function jouer(source, sortie, vol, { quand = 0, attaque = 0.003, duree, echo = 0, voie = out }) {
    const t = ac.currentTime + quand, g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attaque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    sortie.connect(g).connect(voie);
    if (echo && hall) { const e = ac.createGain(); e.gain.value = echo; g.connect(e).connect(hall); }
    source.start(t, source.buffer ? Math.random() : undefined); source.stop(t + duree + 0.02);
  }
  function glisser(p, de, vers, { quand = 0, duree, glisse = duree }) {
    p.setValueAtTime(de, ac.currentTime + quand); p.exponentialRampToValueAtTime(vers, ac.currentTime + quand + glisse);
  }
  function note(de, vers, vol, temps) {
    const o = ac.createOscillator();
    o.type = temps.forme ?? 'sine';
    glisser(o.frequency, de, vers, temps);
    jouer(o, o, vol, temps);
  }
  function frotter(de, vers, vol, temps) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = white; s.loop = true; s.connect(f);
    f.type = 'bandpass'; f.Q.value = temps.pince ?? 1;
    glisser(f.frequency, de, vers, temps);
    jouer(s, f, vol, temps);
  }
  // L'imprimante à tickets : 52 lignes par seconde, plus ou moins chargées d'encre. Elle tourne tout le temps, muette quand le papier est arrêté
  function imprimante() {
    const n = Math.floor(ac.sampleRate / 52), b = ac.createBuffer(1, n * 40, ac.sampleRate), d = b.getChannelData(0);
    for (let l = 0; l < 40; l++) {
      const encre = l % 9 === 8 ? 0.1 : 0.4 + 0.6 * Math.random();
      for (let i = 0; i < n; i++) {
        const force = Math.min(1, i / 60) * Math.max(0, 1 - (i / n / 0.8) ** 6), moteur = Math.sign(Math.sin(i / ac.sampleRate * 2 * Math.PI * 1150));
        d[l * n + i] = force * encre * (0.7 * (Math.random() * 2 - 1) + 0.2 * moteur);
      }
    }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6; g.gain.value = 0;
    s.connect(f).connect(g).connect(out); s.start();
    return { g: g.gain, r: s.playbackRate };
  }
  const dernier = {};
  const tropTot = (nom, ecart) => { const t = ac.currentTime, non = t - (dernier[nom] ?? -1) < ecart; if (!non) dernier[nom] = t; return non; };      // des sons trop serrés ne font plus qu'un bruit
  const V = SOUND.volume;
  let arret = 0, trajet = null;                      // trajet : la voie du vol en cours
  const bruitages = {
    // Le tic de tout ce qui se clique. haut : de 0, grave, à 1, aigu ; sans lui, c'est celui des boutons de l'accueil
    tic(haut, force = 1, quand = 0) {
      if (!quand && tropTot('tic', 0.045)) return;
      const n = SOUND.notes, f = haut === undefined ? 1400 : n[Math.round(Math.min(1, Math.max(0, +haut)) * (n.length - 1))];
      note(f, f * 0.643, V.ui * force, { quand, duree: 0.08, attaque: 0.005, glisse: 0.05 });
    },
    // Ce que la souris balaye souvent (un pays, une ligne) : le même tic pour tous, très doux, et rien quand elle ne fait que passer. sur : faux quand elle s'en va
    survol(sur) {
      clearTimeout(arret);
      if (sur) arret = setTimeout(() => permis.tic(undefined, SOUND.survol.force), SOUND.survol.arret);
    },
    clic() {                                     // une touche s'enfonce
      note(640, 300, V.ui * 1.2, { duree: 0.06, forme: 'triangle' });
      frotter(2400, 1500, V.ui, { duree: 0.018 });
    },
    touche() {                                   // une lettre tapée dans un champ
      note(330, 220, V.ui * 0.7, { duree: 0.03, forme: 'triangle' });
      frotter(2600, 1800, V.ui * 0.8, { duree: 0.014 });
    },
    rangee(n, quand, ecart) {                    // des lignes se rangent l'une après l'autre : leurs tics montent
      for (let i = 0; i < n; i++) bruitages.tic(0.2 + 0.8 * i / Math.max(1, n - 1), 0.5, quand + i * ecart);
    },
    cran(haut = 0.5, force = 1) {                // un cran passe : un pays du classement, une année, une ligne d'une liste
      if (tropTot('cran', 0.03)) return;
      note(1100 + 1000 * haut, 700, V.cran * force, { duree: 0.04, forme: 'triangle' });
      frotter(4200, 3000, V.cran * 1.5 * force, { duree: 0.02 });
    },
    tampon() {                                   // le manche claque, le caoutchouc s'écrase, puis il se décolle
      frotter(1800, 900, V.tampon * 0.6, { duree: 0.03 });
      note(250, 70, V.tampon, { quand: 0.05, duree: 0.2, forme: 'triangle' });      // pas plus grave : un ordinateur portable ne le rendrait pas
      frotter(1100, 320, V.tampon * 1.8, { quand: 0.05, duree: 0.1, pince: 0.6 });
      frotter(2600, 1700, V.tampon * 0.25, { quand: 0.24, duree: 0.05 });
    },
    // L'avion pose les points de son fil : un petit « pop » par point, plus aigu quand il est haut, plus serré quand il va vite. sens : il passe de gauche à droite (1) ou l'inverse (-1). duree 0 : il rentre, tout se tait
    avion(duree, sens = 0) {
      const t = ac.currentTime, n = SOUND.notes;
      trajet?.gain.setTargetAtTime(0, t, 0.02);
      if (!duree) return;
      const cote = ac.createStereoPanner(), points = Math.round(5 + 4 * duree);
      trajet = ac.createGain(); trajet.connect(cote).connect(out);
      cote.pan.setValueAtTime(-0.6 * sens, t); cote.pan.linearRampToValueAtTime(0.6 * sens, t + duree);
      for (let i = 1; i <= points; i++) {
        const part = i / points, quand = duree * (part < 0.5 ? (part / 4) ** (1 / 3) : 1 - ((1 - part) / 4) ** (1 / 3));      // l'instant où il passe là : le départ et l'arrivée en douceur de vol.js (power2.inOut)
        const f = n[Math.round(Math.sin(Math.PI * part) * 6)];
        note(f * 0.55, f, V.avion, { quand, duree: 0.09, attaque: 0.004, glisse: 0.035, echo: 0.3, voie: trajet });
      }
    },
    papier(force) {                              // force : la vitesse du papier, de 0 à 1
      if (!force && !printer) return;
      printer ??= imprimante();
      const t = ac.currentTime;
      printer.g.setTargetAtTime(V.papier * Math.min(1, force) ** 0.5, t, 0.03);
      printer.r.setTargetAtTime(0.75 + 0.5 * Math.min(1, force), t, 0.05);
    },
    ciseaux() {                                  // les lames glissent, puis se ferment
      if (tropTot('ciseaux', 0.16)) return;
      frotter(2400, 7000, V.ciseaux, { duree: 0.09, attaque: 0.075, pince: 1.6 });
      frotter(6000, 4500, V.ciseaux * 1.6, { quand: 0.085, duree: 0.03, pince: 2 });
      note(3150, 3100, V.ciseaux * 0.16, { quand: 0.085, duree: 0.09 });
      note(5230, 5180, V.ciseaux * 0.1, { quand: 0.085, duree: 0.07 });
    },
    // ----- La page Projet -----
    volets(n) {                                  // le panneau de départs : n volets viennent de tomber. Beaucoup à la fois font un crépitement, un seul fait un petit clac
      if (tropTot('volets', 0.013)) return;
      const h = Math.random(), force = V.volet * (0.4 + 0.6 * Math.min(1, n / 6)) * (0.6 + 0.4 * Math.random()), quand = 0.008 * Math.random();
      frotter(2100 + 1300 * h, 1300 + 500 * h, force * 1.6, { quand, duree: 0.024, attaque: 0.002, pince: 1.2 });
      note(430 + 170 * h, 280, force * 0.7, { quand, duree: 0.026, attaque: 0.002, forme: 'triangle' });
    },
    rouleau() {                                  // un rouleau du tapis passe sous la valise
      if (tropTot('rouleau', 0.05)) return;
      note(230 + 40 * Math.random(), 160, V.rouleau, { duree: 0.05, forme: 'triangle' });
      frotter(950, 600, V.rouleau * 1.5, { duree: 0.035 });
    },
    bip() { note(1175, 1174, V.bip, { duree: 0.16, attaque: 0.01, echo: 0.25 }); },      // la machine a vu la valise
    loquets(ouvre = true) {                      // les deux loquets sautent, puis le cuir s'écarte. À la fermeture, le cuir d'abord
      const clac = quand => { frotter(3400, 2000, V.valise * 0.7, { quand, duree: 0.024 }); note(860, 430, V.valise * 0.4, { quand, duree: 0.045, forme: 'triangle' }); };
      frotter(ouvre ? 420 : 800, ouvre ? 800 : 420, V.valise * 0.5, { quand: ouvre ? 0.13 : 0, duree: 0.24, attaque: 0.09, pince: 0.7 });
      clac(ouvre ? 0 : 0.2); clac(ouvre ? 0.085 : 0.27);
    },
    pose(force = 1) {                            // la valise retombe
      note(210, 85, V.valise * 1.5 * force, { duree: 0.17, forme: 'triangle' });
      frotter(900, 320, V.valise * 1.3 * force, { duree: 0.09, pince: 0.6 });
    },
  };
  // Tout est muet tant que le son est coupé, et un bruitage raté n'arrête jamais la page qui l'a demandé
  const permis = Object.fromEntries(Object.entries(bruitages).map(([nom, f]) => [nom, (...r) => { try { if (joue()) f(...r); } catch (e) { console.warn('Son :', nom, e); } }]));

  // ----- Activer ou couper -----
  // Le choix et le volume sont retenus dans le navigateur du visiteur : le son revient à chaque visite, jusqu'à ce qu'on le coupe.
  // Un navigateur ne joue rien avant un premier geste sur la page (un clic, une touche) : le son attend ce geste, et les barres du bouton respirent.
  const btn = document.querySelector('.sound-toggle');
  const lire = (cle, sinon) => { try { return Number(localStorage.getItem(cle) ?? sinon); } catch (e) { return sinon; } };      // navigation privée : rien n'est retenu
  const retenir = (cle, v) => { try { localStorage.setItem(cle, v); } catch (e) {} };
  let voulu = lire('son', 0) === 1, niveau = lire('volume', SOUND.depart), retrait = 0;
  const joue = () => on && ac.state === 'running';                                       // activé, et vraiment entendu
  const reprendre = () => (document.hidden ? Promise.resolve() : ac.resume().catch(() => {}));
  function montrer() {
    btn?.setAttribute('aria-pressed', String(joue()));
    btn?.classList.toggle('attend', on && !joue() && !document.hidden);
  }

  // Le curseur règle tout ensemble. Il est debout au-dessus du bouton
  const panneau = document.createElement('div'), curseur = document.createElement('input');
  const general = () => SOUND.volume.master * (niveau / 100) ** 1.5;                     // l'oreille entend un volume comme une courbe, pas comme une droite
  Object.assign(curseur, { type: 'range', min: 0, max: 100, step: 5, value: niveau });
  curseur.setAttribute('aria-label', 'Volume du son');
  panneau.className = 'sound-volume';
  panneau.append(curseur);
  btn?.after(panneau);
  function montrerVolume() {                       // au doigt, il n'y a pas de survol : le curseur sort quand on met le son, puis se range
    panneau.classList.add('ouvert');
    clearTimeout(retrait);
    retrait = setTimeout(() => panneau.classList.remove('ouvert'), 3500);
  }
  function setOn(v, instant = false) {             // instant : sans fondu, au clic d'entrée, pour ne pas étouffer le souffle
    on = voulu = v;
    retenir('son', +v);
    if (on && !niveau) curseur.value = niveau = SOUND.depart;
    if (on) {
      prepare();
      reprendre();
      out.gain.cancelScheduledValues(ac.currentTime);
      if (instant) out.gain.setValueAtTime(general(), ac.currentTime);
      else out.gain.setTargetAtTime(general(), ac.currentTime, SOUND.fade / 3);
      if (!timer) timer = setInterval(tick, 50);
    } else if (ac) {
      out.gain.cancelScheduledValues(ac.currentTime);
      out.gain.setTargetAtTime(0, ac.currentTime, SOUND.fade / 3);
      clearInterval(timer); timer = 0;
      setTimeout(() => { if (!on) ac.suspend(); }, SOUND.fade * 1000 + 100);   // fondu terminé : moteur en pause
    }
    montrer();
  }
  btn?.addEventListener('click', () => {
    if (on && !joue()) reprendre(); else setOn(!on);                 // le son attendait un geste : ce clic le lance au lieu de le couper
    if (on && matchMedia('(hover: none)').matches) montrerVolume();
  });
  for (const geste of ['pointerenter', 'focus']) btn?.addEventListener(geste, () => Object.keys(SOUND.files).forEach(telecharger), { once: true });      // la musique part un peu avant le clic
  const relancer = e => { if (on && !joue() && !e.target.closest?.('.sound-toggle')) reprendre(); };
  for (const geste of ['pointerdown', 'pointerup', 'click', 'keydown']) document.addEventListener(geste, relancer, { capture: true, passive: true });
  curseur.addEventListener('input', () => {
    niveau = +curseur.value;
    retenir('volume', niveau);
    if (on !== niveau > 0) setOn(niveau > 0);
    else if (on) out.gain.setTargetAtTime(general(), ac.currentTime, 0.03);
    permis.cran(niveau / 100);
    if (panneau.classList.contains('ouvert')) montrerVolume();
  });

  // 3) Au clic « avec le son » : on attend que le moteur tourne vraiment (au plus startWait), puis le souffle part
  const pause = ms => new Promise(r => setTimeout(r, ms));
  async function start() {
    setOn(true, true);
    await Promise.race([reprendre().then(() => whoosh()), pause(SOUND.startWait)]);
  }
  // Le visiteur avait mis le son la dernière fois : le navigateur le laisse-t-il repartir sans clic ?
  async function autorise() {
    if (!voulu) return false;
    prepare();
    await Promise.race([reprendre(), pause(150)]);
    return ac.state === 'running';
  }

  // Onglet en arrière-plan : silence
  document.addEventListener('visibilitychange', () => {
    if (!ac || !on) return;
    if (document.hidden) ac.suspend(); else reprendre();
  });

  // Tout ce qui se clique fait le même tic au survol, et un bruit de touche quand on appuie. data-doux : une ligne qu'on balaye. data-note : sa hauteur, de 0 à 1.
  // Un lien vers une autre page n'a que le tic : le souffle part avec la transition (navigation.js)
  // Ce qui arrive sous une souris immobile (la question suivante, une liste qui défile) attend qu'elle bouge pour faire son tic.
  let souris = [], attend = null;
  const survoler = a => (a.matches('[data-doux], [role="option"]') ? permis.survol(true) : permis.tic(a.dataset.note));
  document.addEventListener('pointermove', e => { souris = [e.clientX, e.clientY]; if (attend?.matches(':hover')) survoler(attend); attend = null; }, { passive: true });
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || document.documentElement.classList.contains('en-transition')) return;
    const a = e.target.closest?.('label') ?? e.target.closest?.('button, a[href], input, [role="option"], [role="slider"], [data-note], [data-doux]');
    if (a?.contains(e.relatedTarget)) return;
    permis.survol(false);
    if (!a || a.disabled) return;
    if (e.clientX === souris[0] && e.clientY === souris[1]) attend = a; else survoler(a);
  });
  let tenue = false;                                 // une touche du clavier gardée enfoncée se répète : un seul bruit, au début
  document.addEventListener('keydown', e => { tenue = e.repeat; }, true);
  document.addEventListener('keyup', () => { tenue = false; }, true);
  document.addEventListener('click', e => { if (!tenue && e.target.closest?.('button, a[download]')) permis.clic(); });

  // Le son de la dernière visite revient. Sur l'accueil, il attend que les nuages s'ouvrent (gate.js)
  if (voulu) { if (document.querySelector('.pl-gate')) autorise(); else setOn(true); }

  return {
    set(s, d, a) { speed = s; dive = d; arrive = a; },   // appelé par la scène 3D à chaque image
    prepare, start, autorise, setOn, whoosh, ...permis,
    voile(v) { veil = v; },
    vitre(v) { glace = v; },                             // la visière du quiz, le hublot du globe, la roulette : la musique s'étouffe comme dans le casque
    get etat() { return ac && { on, temps: ac.currentTime, moteur: ac.state, volume: niveau, musique: musicStarted, tours: loops.length, coupe: Math.round(muffle.frequency.value) }; },
    get on() { return joue(); },
    get voulu() { return voulu; },
  };
})();
window.Sound = Sound;   // visible depuis scene.js et gate.js