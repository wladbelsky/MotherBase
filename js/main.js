'use strict';
/* ===== Scene, camera, time of day, main loop, Wallpaper Engine properties ===== */
let scene, camera, renderer, sunLight, hemi, water, waterUniforms;
let flareLight,
  floods = [];
/* The base: platforms on a grid (cell i, j → x = i·GRID, z = j·GRID), gangways between neighbours */
const PLATFORMS = [],
  BRIDGES = [],
  BOUNDS = { cx: 0, cz: 0, hx: 0, hz: 0, span: 40, viewH: 125 };
const FX = {};
let T = 0,
  paused = false,
  fpsLimit = 0,
  lastMs = 0,
  ready = false,
  shadersReady = false;
const ENV = { elev: 30, lightsOn: 0, night: 0, ppu: 10, viewH: 125, smokeTint: new THREE.Color(0xbbbbbb) };

/* ---- URL test parameters (browser preview) ---- */
const QS = new URLSearchParams(location.search);
if (QS.has('hour')) {
  CFG.timeMode = 'fixed';
  CFG.fixedHour = parseFloat(QS.get('hour'));
}
if (QS.has('zoom')) CFG.zoom = parseFloat(QS.get('zoom'));
if (QS.has('az')) CFG.camAngle = parseFloat(QS.get('az'));
if (QS.has('cam')) CFG.camMode = QS.get('cam');
if (QS.has('camspeed')) CFG.camSpeed = parseFloat(QS.get('camspeed'));
if (QS.has('waves')) CFG.waves = parseFloat(QS.get('waves'));
if (QS.has('weather')) CFG.weather = QS.get('weather');
if (QS.has('prog')) CFG.progression = QS.get('prog');
if (QS.has('auto')) CFG.autopilot = QS.get('auto');
if (QS.has('raids')) CFG.raids = QS.get('raids');
if (QS.has('doctrine')) CFG.doctrine = QS.get('doctrine');
if (QS.has('wint')) CFG.weatherInt = parseFloat(QS.get('wint'));
if (QS.has('bloom')) CFG.bloom = QS.get('bloom') !== '0';
if (QS.has('shadows')) CFG.shadows = QS.get('shadows') !== '0';

/* ---- Wallpaper Engine properties ---- */
window.wallpaperPropertyListener = {
  applyUserProperties(p, web) {
    // web: from the browser's own settings (webSet), not from Wallpaper Engine — true: a click in the SETTINGS card, 'load': put back at a start
    if (!web) CFG.we = true;
    const has = k => p[k] !== undefined && p[k] !== null;
    if (has('zoom')) CFG.zoom = p.zoom.value;
    if (has('cameramode')) CFG.camMode = p.cameramode.value;
    if (has('cameraangle')) {
      CFG.camAngle = p.cameraangle.value;
      camAz = CFG.camAngle * DEG;
      camT = 0;
    }
    if (has('rotationspeed')) CFG.camSpeed = p.rotationspeed.value;
    if (has('rotationdirection')) CFG.camDir = parseInt(p.rotationdirection.value, 10) || 1;
    if (has('timemode')) CFG.timeMode = p.timemode.value;
    if (has('fixedhour')) CFG.fixedHour = p.fixedhour.value;
    if (has('waveheight')) CFG.waves = p.waveheight.value;
    if (has('weather')) {
      CFG.weather = p.weather.value;
      WEATHER.setKind(CFG.weather);
    }
    if (has('weatherintensity')) {
      CFG.weatherInt = p.weatherintensity.value;
      WEATHER.intensity = CFG.weatherInt / 100;
    }
    if (has('shadows')) CFG.shadows = p.shadows.value;
    if (has('bloom')) CFG.bloom = p.bloom.value;
    if (has('hudscale')) {
      CFG.hudScale = p.hudscale.value;
      document.getElementById('hud').style.setProperty('--hs', CFG.hudScale / 100);
    }
    if (has('hudautohide')) CFG.hudHide = p.hudautohide.value ? 15 : 0;
    if (has('progression')) {
      CFG.progression = p.progression.value;
      if (GAME.on) GAME.setProgression(CFG.progression);
    }
    if (has('autopilot')) {
      CFG.autopilot = p.autopilot.value;
      if (GAME.on) GAME.prop('autopilot', CFG.autopilot, 'setPilot');
    }
    if (has('doctrine')) {
      CFG.doctrine = p.doctrine.value;
      if (GAME.on) GAME.prop('doctrine', CFG.doctrine, 'setDoctrine');
    }
    if (has('raids')) {
      CFG.raids = p.raids.value;
      if (GAME.on) GAME.prop('raids', CFG.raids, 'setRaids', web === true);
    } // a click in the SETTINGS card: applied whatever was applied last (the mode may have been changed in the game since); at a start: only if it is news, so what was picked in the game stays
    if (has('audiosensitivity')) CFG.sens = p.audiosensitivity.value;
    if (has('interface')) {
      CFG.hud = p.interface.value;
      applyHud();
    }
    if (has('resetprogress')) resetProp(p.resetprogress.value);
    if (has('savecode') && !web) SAVEIO.prop(p.savecode.value); // a save code pasted into the property: offered on the wallpaper (js/ui.js SAVEIO)
    applySettings();
  },
  applyGeneralProperties(p) {
    if (p.fps !== undefined) fpsLimit = p.fps;
  },
  setPaused(v) {
    paused = v;
    if (v) GAME.save(Date.now());
  }
};
/* Settings in a browser (no Wallpaper Engine to set properties in): the SETTINGS card (js/ui.js) changes one at a time
   through the same listener; they are kept in localStorage (mb.web) and put back at the next start — unless the
   address names that setting itself (?hour=, ?weather=…). 'time' is the clock or a fixed hour, 'demo' the test beat. */
const WEB_KEY = 'mb.web',
  WEB_QS = {
    time: 'hour',
    weather: 'weather',
    cameramode: 'cam',
    cameraangle: 'az',
    waveheight: 'waves',
    progression: 'prog',
    raids: 'raids',
    bloom: 'bloom',
    shadows: 'shadows',
    demo: 'demo'
  };
function webSet(k, v, keep) {
  if (k === 'demo') AUD.demo = v;
  else if (k === 'autoraids') RAID.setSelf(v);
  else
    window.wallpaperPropertyListener.applyUserProperties(
      k === 'time'
        ? {
            timemode: { value: v === 'real' ? 'real' : 'fixed' },
            fixedhour: { value: v === 'real' ? CFG.fixedHour : v }
          }
        : { [k]: { value: v } },
      keep === false ? 'load' : true
    );
  if (keep !== false)
    try {
      const m = JSON.parse(localStorage.getItem(WEB_KEY) || '{}');
      m[k] = v;
      localStorage.setItem(WEB_KEY, JSON.stringify(m));
    } catch (e) {
      /* not kept */
    }
}
function webLoad() {
  if (CFG.we) return;
  try {
    const m = JSON.parse(localStorage.getItem(WEB_KEY) || '{}');
    for (const k in m) if (!QS.has(WEB_QS[k] || k)) webSet(k, m[k], false);
  } catch (e) {
    /* nothing kept */
  }
}
/* Installed as an app, in a browser only (the user, 2026-12-03; never in Wallpaper Engine, never from a file): the
   manifest and the service worker (sw.js: the network first, a copy kept for no connection) are put in from here,
   so the page inside WE carries neither. The browser offers the install itself (its menu, the address bar); where
   it hands the question over (Chromium's beforeinstallprompt), the SETTINGS card has a row for it (APP.ask).
   Not under automation (the tests) unless ?app is given. */
const APP = { on: false, ask: null, installed: false };
function appInit() {
  if (CFG.we || !/^https?:$/.test(location.protocol) || (navigator.webdriver && !QS.has('app'))) return;
  const add = (tag, o) => {
    const e = document.createElement(tag);
    for (const k in o) e.setAttribute(k, o[k]);
    document.head.appendChild(e);
  };
  add('link', { rel: 'manifest', href: 'manifest.webmanifest' });
  add('link', { rel: 'apple-touch-icon', href: 'icons/icon-192.png' });
  add('meta', { name: 'theme-color', content: '#0a1220' });
  APP.on = true;
  APP.installed =
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    APP.ask = e;
  });
  addEventListener('appinstalled', () => {
    APP.ask = null;
    APP.installed = true;
  });
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('service worker: not registered', e));
}
function applyHud() {
  document.body.classList.toggle('hud-radio', CFG.hud === 'radio');
  document.body.classList.toggle('hud-none', CFG.hud === 'none');
}
/* "Reset progress" asks only when it goes from off to on while we watch: WE sends every property at each start, and a
   box left ticked must not ask again (nor must the very first value seen) */
let resetAsk = false;
function resetProp(v) {
  let was = null;
  try {
    was = localStorage.getItem('mb.prop.resetprogress');
    localStorage.setItem('mb.prop.resetprogress', String(!!v));
  } catch (e) {
    return;
  }
  if (!v || was !== 'false') return;
  if (UI.on) UI.askReset();
  else resetAsk = true;
}
function applySettings() {
  if (!ready) return;
  sunLight.castShadow = CFG.shadows;
  updatePipeline();
  updateCamera();
  updateEnvironment();
}

/* ---- init ---- */
function init() {
  const canvas = document.getElementById('c');
  // WebGPU where the browser has it, WebGL 2 otherwise (or with ?gl=webgl2): the same node materials either way
  renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL: QS.get('gl') === 'webgl2',
    trackTimestamp: GPU.timing
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // hex colours as they are (see core.js)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9fc0da, 300, 800);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -CAM_D * 4, CAM_D * 8); // near behind the camera (an orthographic one may): zoomed far out on an upright screen the frame reaches 2 km towards the camera, which stands CAM_D from the middle — a helicopter flying out that way was cut off in mid-frame (the user, 2026-12-03)
  initPipeline();

  hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 0.6);
  scene.add(hemi);
  sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.castShadow = CFG.shadows;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: -900, far: 2700 }); // bounds: fitShadow()
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.08;
  scene.add(sunLight);
  scene.add(sunLight.target);

  buildWater();
  /* A fixed set of lights (WebGL 2: a change in the set recompiles every lit material): the glow of the first flare
     and two floodlights over the first platform's deck, dark by day at zero intensity. Lights for every platform
     come with the clustered lighting (later stage). */
  flareLight = new THREE.PointLight(0xff9040, 0, 150, 1);
  scene.add(flareLight);
  for (let i = 0; i < 2; i++) {
    const l = new THREE.SpotLight(0xffe0b0, 0, 90, 0.75, 0.6, 0);
    scene.add(l);
    scene.add(l.target);
    floods.push(l);
  }

  FX.flame = new SpriteFX(scene, TEX.flash, THREE.AdditiveBlending, 500);
  FX.smoke = new SpriteFX(scene, TEX.smoke, THREE.NormalBlending, 900, true);
  FX.foam = new Foam(scene, 9000);
  FX.tracers = new Tracers(scene, 260);
  WEATHER.init(scene);
  WEATHER.setKind(CFG.weather);
  WEATHER.intensity = CFG.weatherInt / 100;
  if (WEATHER.kind !== 'auto') Object.assign(WEATHER.cur, WEATHER.tgt); // a chosen weather is there from the first frame
  // a test layout (?base=) shows models only; otherwise the game: its save decides what stands
  if (QS.has('base')) layoutBase(QS.get('base'), clamp(parseInt(QS.get('lvl') || '1', 10) || 1, 1, 3));
  else {
    GAME.init(Date.now());
    RADIO.init();
    UI.init();
    RAID.init();
    if (resetAsk) {
      resetAsk = false;
      UI.askReset();
    }
  }

  ready = true;
  window.addEventListener('resize', resize);
  applySettings();
  resize();
  updateEnvironment();
  warming = true;
  for (let i = 0; i < 200; i++) step(0.05);
  warming = false; // the sea and the flare already in motion when the splash lifts (no game time passes)
  T = 0;
  // three's own animation loop: it also advances the node frame (shadow maps and other per-frame nodes update once per frame)
  const start = () => {
    shadersReady = true;
    renderer.setAnimationLoop(frame);
  };
  renderer
    .init()
    .then(() => {
      GPU.webgpu = !!renderer.backend.isWebGPUBackend;
      return warmShaders();
    })
    .then(start, e => {
      console.error('renderer could not start', e);
      const s = document.querySelector('#splash .s');
      if (s) s.textContent = 'NO WEBGPU / WEBGL 2 — CANNOT RENDER';
    });
}
// perfReport() state and the flags kept in localStorage (see perfReport, below frame())
const PERF = {
  recs: [],
  flags: (() => {
    try {
      return JSON.parse(localStorage.getItem('mb.perf') || '{}') || {};
    } catch (e) {
      return {};
    }
  })(),
  sample(ms, sim, draw) {
    // into every report running (each perfReport() call has its own record)
    for (const r of this.recs) {
      if (r.last) r.frame.push(ms - r.last);
      r.last = ms;
      r.sim.push(sim);
      r.draw.push(draw);
      r.calls.push(renderer.info.render.drawCalls);
      r.tris.push(renderer.info.render.triangles);
      if (GPU.timing) {
        r.gpu.push(GPU.ms.render);
        r.comp.push(GPU.ms.compute);
      }
    }
  }
};
const GPU = {
  webgpu: false, // the backend WebGPURenderer ended up with (set once renderer.init() is done)
  // ?gputime=1 (debug): GPU time of the last frame's render / compute passes in ms, measured twice a second (GPU.ms)
  timing: QS.get('gputime') === '1' || PERF.flags.gputime === true,
  ms: { render: 0, compute: 0 },
  tsT: 0
};
/* Shader warm-up: compileAsync instead of compiling everything on the first render. compile() only walks visible
   objects: everything hidden is shown during its synchronous part. */
let shadersAll = false;
async function warmShaders() {
  const hidden = [];
  scene.traverse(o => {
    if (!o.visible) hidden.push(o);
  });
  hidden.forEach(o => {
    o.visible = true;
  });
  let p;
  try {
    p = PIPE.on ? PIPE.scene.compileAsync(renderer) : renderer.compileAsync(scene, camera);
  } finally {
    hidden.forEach(o => {
      o.visible = false;
    });
  }
  await p.catch(e => {
    console.warn('shader warm-up failed', e);
  });
  shadersAll = true;
}

/* ---- the base ---- */
function addPlatform(key, lvl, i, j, o) {
  const P = buildPlatform(key, lvl, Object.assign({ seed: (i * 73856093) ^ (j * 19349663) ^ 0x5bd1e995 }, o));
  P.i = i;
  P.j = j;
  // a pier module turned by the player: r quarter turns about its middle (its own +z comes to lie along PIER[r])
  P.r = (o && o.r) || 0;
  const th = (P.r * Math.PI) / 2,
    rc = Math.round(Math.cos(th)),
    rs = Math.round(Math.sin(th)),
    turn = (x, z) => [x * rc + z * rs, -x * rs + z * rc];
  P.turn = turn;
  P.group.position.set(i * GRID, 0, j * GRID);
  P.group.rotation.y = th;
  scene.add(P.group);
  P.group.updateMatrixWorld(true);
  P.flares.forEach(f => {
    const a = turn(f.p.x, f.p.z),
      d = turn(f.dir.x, f.dir.z);
    f.p.set(a[0], f.p.y, a[1]).add(P.group.position);
    f.dir.set(d[0], f.dir.y, d[1]);
  });
  P.legs = P.legs.map(l => {
    const a = turn(l[0], l[1]);
    return [a[0] + i * GRID, a[1] + j * GRID, l[2]];
  });
  // alarm beacons: red, at the deck's corners, lit only while a raid is on (updateLights), day and night
  if (P.deck) {
    const H = DECK_HALF - 1,
      Y = MAIN_Y + 5.6,
      al = navLights(
        P.group,
        [
          [H, Y, H, 0xff2a1a],
          [-H, Y, H, 0xff2a1a],
          [H, Y, -H, 0xff2a1a],
          [-H, Y, -H, 0xff2a1a]
        ],
        { period: 0.9, duty: 0.45, phase: ((i * 7 + j * 3) % 4) / 4 },
        3.6
      );
    al.material.userData.alarm = true;
    P.navMats.push(al.material);
  }
  P.stock = [];
  P.chimneys = [];
  P.group.traverse(n => {
    if (n.name === 'stock') P.stock.push(n);
    else if (n.name === 'chimney') P.chimneys.push(n);
  });
  PLATFORMS.push(P);
  return P;
}
function removePlatform(P) {
  disposePlatform(P);
  PLATFORMS.splice(PLATFORMS.indexOf(P), 1);
}
/* gangways between every two platforms a cell apart; the dock's +z side stays free. One still wanted and in the same
   paint is kept, only the rest are built or taken down: this runs at every building stage of every platform, and the
   110 gangways of a base of 60 built anew froze the picture for a third of a second each time (2026-12-16) */
function linkBase() {
  const old = new Map(BRIDGES.map(b => [b.userData.key, b]));
  BRIDGES.length = 0;
  const at = (i, j) => PLATFORMS.find(p => p.i === i && p.j === j);
  for (const P of PLATFORMS) for (const gt of P.gates) if (gt) gt.visible = true;
  // a platform's gate towards (di, dj): its own side that lies that way once it is turned; a pier's side takes no gangway
  const gate = (P, di, dj) => {
    const r = P.r || 0,
      c = [1, 0, -1, 0][r],
      s = [0, 1, 0, -1][r],
      lx = di * c - dj * s,
      lz = di * s + dj * c;
    return P.gates[SIDES.findIndex(q => q[0] === lx && q[1] === lz)];
  };
  const pier = (P, di, dj) => {
    const p = DEFS[P.key] && DEFS[P.key].pier ? PIER[P.r || 0] : null;
    return !!p && p[0] === di && p[1] === dj;
  };
  for (const P of PLATFORMS)
    for (const [di, dj] of [
      [1, 0],
      [0, 1]
    ]) {
      const Q = at(P.i + di, P.j + dj);
      if (!Q || !P.deck || !Q.deck || pier(P, di, dj) || pier(Q, -di, -dj)) continue; // a gangway needs a deck at both ends
      const ga = gate(P, di, dj),
        gb = gate(Q, -di, -dj);
      if (ga) ga.visible = false;
      if (gb) gb.visible = false; // the rail opens where the gangway lands
      const key = [P.i, P.j, di, PAINT.on.base].join();
      let b = old.get(key);
      if (b) old.delete(key);
      else {
        b = buildBridge();
        b.userData.key = key;
        b.position.copy(P.group.position);
        if (dj) b.rotation.y = -Math.PI / 2;
        scene.add(b);
      }
      BRIDGES.push(b);
    }
  for (const b of old.values()) {
    NAV_MATS.splice(NAV_MATS.indexOf(b.userData.navMat), 1);
    b.removeFromParent();
    disposeTree(b);
  }
  // the extent: what the camera frames and looks at
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const P of PLATFORMS) {
    x0 = Math.min(x0, P.i);
    x1 = Math.max(x1, P.i);
    z0 = Math.min(z0, P.j);
    z1 = Math.max(z1, P.j);
  }
  BOUNDS.cx = ((x0 + x1) / 2) * GRID;
  BOUNDS.cz = ((z0 + z1) / 2) * GRID;
  BOUNDS.hx = ((x1 - x0) / 2) * GRID;
  BOUNDS.hz = ((z1 - z0) / 2) * GRID;
  BOUNDS.span = Math.hypot((x1 - x0) * GRID + 40, (z1 - z0) * GRID + 40) / Math.SQRT2;
  BOUNDS.viewH = Math.max(125, 66 + BOUNDS.span * 0.96);
  viewPlace();
  const cmd = PLATFORMS.find(p => p.key === 'command') || PLATFORMS[0],
    c = cmd.group.position; // the command platform, wherever it is in the list (it is built again when it is raised)
  [
    [-18, 16, 18, 4, 6],
    [20, 20, 6, 4, -6]
  ].forEach(([x, y, z, tx, tz], k) => {
    floods[k].position.set(c.x + x, MAIN_Y + y, c.z + z);
    floods[k].target.position.set(c.x + tx, MAIN_Y, c.z + tz);
  });
  const f = cmd.flares[0] || PLATFORMS.map(p => p.flares[0]).find(Boolean);
  flareLight.visible = true;
  flareLight.userData.on = !!f;
  if (f) flareLight.position.copy(f.p);
  if (ready) updateCamera();
}
/* the base at start-up. 'start': the game's first platform; test layouts (?base=): 'demo' every module on a grid at
   ?lvl, 'row:<key>' one module at its three levels, 'one:<key>' one platform at ?lvl, 'build:<key>' a module at each of its building stages, 'works:<key>' one being upgraded */
function layoutBase(spec, lvl) {
  while (PLATFORMS.length) removePlatform(PLATFORMS[0]);
  const [kind, key] = spec.split(':');
  if (kind === 'row' && MODULES[key]) for (let l = 1; l <= 3; l++) addPlatform(key, l, l - 2, 0, { well: false });
  else if (kind === 'one' && MODULES[key]) addPlatform(key, lvl, 0, 0, {});
  else if (kind === 'build' && MODULES[key]) {
    const n = stageCount(key),
      w = Math.ceil(n / 2);
    for (let k = 0; k < n; k++) addPlatform(key, 1, (k % w) - (w >> 1), Math.floor(k / w) * 2, { upto: k });
  } // every building stage, in two rows
  else if (kind === 'works' && MODULES[key]) addPlatform(key, lvl, 0, 0, { works: true });
  else if (kind === 'demo') {
    const cells = {
      command: [0, 0],
      helipad: [-1, 0],
      quarters: [0, -1],
      rig: [1, 0],
      refinery: [2, 0],
      storage: [1, -1],
      workshop: [-1, -1],
      comms: [-1, 1],
      medbay: [0, 1],
      defence: [2, -1],
      dock: [1, 1],
      hangar: [-2, 0],
      beacon: [-2, -1],
      framebay: [-1, 2],
      boatyard: [2, 1],
      dronebay: [-2, 1],
      elevator: [0, 2],
      subpen: [2, 2],
      matstore: [-2, 2],
      academy: [1, 2]
    };
    for (const k of MODULE_KEYS) addPlatform(k, lvl, cells[k][0], cells[k][1], {});
  } else addPlatform('command', 1, 0, 0, {});
  linkBase();
}

/* ---- render pipeline: the scene pass plus bloom (CFG.bloom: glow around what is brighter than the threshold — the
   flare, lights at night — and a highlight roll-off, so bright things fade to white instead of clipping).
   Off: plain renderer.render. ---- */
const PIPE = { on: false, key: null, rp: null, scene: null, bloom: null };
function initPipeline() {
  PIPE.scene = THREE.TSL.pass(scene, camera); // MSAA like the canvas (renderer.samples)
  PIPE.rp = new THREE.RenderPipeline(renderer);
}
function updatePipeline() {
  // after a property change; a new combination compiles its passes on the next frame
  const key = CFG.bloom ? 'b' : '';
  if (key === PIPE.key) return;
  PIPE.key = key;
  PIPE.on = key !== '';
  if (PIPE.bloom) {
    PIPE.bloom.dispose();
    PIPE.bloom = null;
  }
  if (!PIPE.on) return;
  PIPE.bloom = THREE.bloom(PIPE.scene, 0.55, 0.35, bloomThreshold());
  PIPE.bloom.smoothWidth.value = 0.25;
  PIPE.rp.outputNode = rolloff(PIPE.scene.add(PIPE.bloom));
  PIPE.rp.needsUpdate = true;
}
/* Khronos PBR Neutral tone mapping without its toe: identity while the brightest channel stays under 0.76, then a
   smooth roll-off towards white, desaturating */
function rolloff(c) {
  const { Fn, vec3, vec4, float, max, mix } = THREE.TSL;
  return Fn(() => {
    const col = c.rgb.toVar(),
      peak = max(col.r, max(col.g, col.b)).toVar(),
      s = float(0.76),
      d = float(0.24);
    const np = float(1).sub(d.mul(d).div(peak.add(d).sub(s)));
    const comp = col.mul(np.div(max(peak, 1e-4))),
      g = float(1).sub(float(1).div(peak.sub(np).mul(0.15).add(1)));
    return vec4(peak.lessThan(s).select(col, mix(comp, vec3(np), g)), 1);
  })();
}
const bloomThreshold = () => lerp(1.0, 0.7, ENV.night); // by day only what is brighter than white glows
function renderFrame() {
  if (PIPE.on) PIPE.rp.render();
  else renderer.render(scene, camera);
}

/* Smooth-shaded water (TSL, waveNodes in core.js): the vertex normal comes from the analytic gradient of the wave
   function. CarrierWallpaper's water, the plane sized for this world. */
const WATER_SIZE = 2400,
  WATER_SEG = 300;
function buildWater() {
  const geo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_SEG, WATER_SEG);
  geo.rotateX(-Math.PI / 2);
  const { uniform, positionLocal, normalLocal, vec3, Fn } = THREE.TSL;
  waterUniforms = { uPh: uniform(new THREE.Vector4()), uAmp: uniform(1), uOff: uniform(new THREE.Vector2()) }; // uOff: where the plane is (it follows the view)
  const mat = new THREE.MeshPhongNodeMaterial({ color: 0x1c5a82, specular: 0x506070, shininess: 60 });
  mat.positionNode = Fn(() => {
    const w = waveNodes(positionLocal.xz.add(waterUniforms.uOff), waterUniforms.uPh, waterUniforms.uAmp);
    normalLocal.assign(w.normal);
    return positionLocal.add(vec3(0, w.h, 0));
  })();
  // crests a little lighter, troughs darker (by the height in metres): a swell reads even under a flat storm sky
  const { materialColor, positionWorld, clamp: tclamp } = THREE.TSL;
  mat.colorNode = materialColor.mul(
    tclamp(waveNodes(positionWorld.xz, waterUniforms.uPh, waterUniforms.uAmp).h.mul(0.075), -0.3, 0.55).add(1)
  );
  water = new THREE.Mesh(geo, mat);
  water.receiveShadow = true;
  water.frustumCulled = false;
  scene.add(water);
}

/* ---- camera: orthographic, looking at CAM_TGT from CAM_D away ----
   The frame follows the base while it is small (BOUNDS.viewH); past VIEW_FIT metres of height it stops growing and
   the player moves about: a drag or the arrow buttons pan (VIEW.px / pz: metres from the base's middle, kept
   within its extent) — **only while the base does not fit the frame** (viewRoam) —, the + / − buttons zoom (VIEW.k, from VIEW_MIN m of height out to the whole base or VIEW_FAR), ◎ comes home. The
   view is kept in localStorage (mb.view). The water plane, the sun and its shadows follow the look-at point. */
const CAM_D = 900,
  CAM_TGT = new V3(0, 22, 0),
  SUN_DIR = new V3(0, 1, 0);
const CLIMB = { v: 14, load: 9, away: 16 }; // the elevator's climbers: m/s, s at the anchor, s out of sight at the top
const SUB_DIVE = { t: 7, deep: 9 }; // the submarine: s to go under or come up, m down
const DRILL = { up: 14, top: 0.8, fall: 1.7, floor: 1.5 }; // a derrick's hoist: seconds of the haul up, of the pause at the top, of the drop, of the pause at the floor
const VIEW = { px: 0, pz: 0, k: 1 },
  VIEW_FIT = 400,
  VIEW_MIN = 90,
  VIEW_NEAR_W = 60,
  VIEW_FAR = 760,
  VIEW_EDGE = 50;
try {
  const v = JSON.parse(localStorage.getItem('mb.view'));
  if (v && [v.px, v.pz, v.k].every(Number.isFinite)) Object.assign(VIEW, { px: v.px, pz: v.pz, k: v.k });
} catch (e) {
  /* no storage, or nothing kept */
}
const viewFit = () => Math.min(BOUNDS.viewH, VIEW_FIT);
const viewRoam = () => BOUNDS.viewH > viewFit() * VIEW.k + 1; // the base does not fit the frame: only then is there anywhere to go
function viewPlace() {
  const f = viewFit(),
    asp = innerWidth / Math.max(1, innerHeight),
    tall = Math.max(1, 1.5 / asp); // tall: an upright screen's frame is that much higher (updateCamera), so the base fits its width
  const near = Math.max(VIEW_MIN, VIEW_NEAR_W / asp) / tall; // a phone held upright comes as close as a frame VIEW_NEAR_W m wide (the user, 2026-12-03: it could not come near)
  VIEW.k = clamp(VIEW.k, Math.min(1, near / f), Math.min(Math.max(BOUNDS.viewH, f), VIEW_FAR) / f);
  if (!viewRoam()) VIEW.px = VIEW.pz = 0;
  const m = Math.max(VIEW_EDGE, f * VIEW.k * 0.5); // as far as the base's edge in the middle of the frame
  VIEW.px = clamp(VIEW.px, -BOUNDS.hx - m, BOUNDS.hx + m);
  VIEW.pz = clamp(VIEW.pz, -BOUNDS.hz - m, BOUNDS.hz + m);
  CAM_TGT.set(BOUNDS.cx + VIEW.px, 22, BOUNDS.cz + VIEW.pz);
}
function viewKeep() {
  try {
    localStorage.setItem(
      'mb.view',
      JSON.stringify({ px: Math.round(VIEW.px), pz: Math.round(VIEW.pz), k: +VIEW.k.toFixed(3) })
    );
  } catch (e) {
    /* not kept */
  }
}
/* a drag of (dx, dy) pixels moves the sea under the pointer with it */
const _va = new V3(),
  _vb = new V3();
function viewPan(dx, dy) {
  if (!viewRoam()) return false;
  groundAt(0, 0, 22, _va);
  groundAt((-dx / innerWidth) * 2, (dy / innerHeight) * 2, 22, _vb);
  VIEW.px += _vb.x - _va.x;
  VIEW.pz += _vb.z - _va.z;
  viewPlace();
  updateCameraPose();
  return true;
}
/* a third of the frame towards a side of the screen (sx, sy: −1 / 0 / 1): the arrow buttons, for where a drag is not to be had.
   The view glides there (the user, 2026-12-03): the way to go is kept in VIEW_GO and eased off by viewEase each step. */
const VIEW_GO = { x: 0, z: 0, lk: 0, on: false }; // lk: the zoom still to go, as a logarithm (the + / − buttons glide too: the user, 2026-12-03)
function viewStep(sx, sy) {
  if (!viewRoam()) return;
  groundAt(0, 0, 22, _va);
  groundAt(sx * 0.6, sy * 0.6, 22, _vb);
  VIEW_GO.x += _vb.x - _va.x;
  VIEW_GO.z += _vb.z - _va.z;
  VIEW_GO.on = true;
}
function viewEase(dt) {
  if (!VIEW_GO.on) return;
  const k = 1 - Math.exp(-dt * 6),
    dx = VIEW_GO.x * k,
    dz = VIEW_GO.z * k,
    x0 = VIEW.px,
    z0 = VIEW.pz;
  VIEW.px += dx;
  VIEW.pz += dz;
  viewPlace();
  updateCameraPose();
  VIEW_GO.x = Math.abs(VIEW.px - x0 - dx) > 1e-6 ? 0 : VIEW_GO.x - dx;
  VIEW_GO.z = Math.abs(VIEW.pz - z0 - dz) > 1e-6 ? 0 : VIEW_GO.z - dz; // stopped at the base's edge: no further that way
  if (VIEW_GO.lk) {
    const dl = VIEW_GO.lk * k,
      k0 = VIEW.k;
    VIEW.k *= Math.exp(dl);
    viewPlace();
    updateCamera();
    VIEW_GO.lk =
      Math.abs(Math.log(VIEW.k / k0) - dl) > 1e-6 ? 0 : Math.abs(VIEW_GO.lk - dl) < 0.003 ? 0 : VIEW_GO.lk - dl;
  } // at a limit of the zoom: no further
  if (Math.hypot(VIEW_GO.x, VIEW_GO.z) < 0.05 && !VIEW_GO.lk) {
    VIEW_GO.x = VIEW_GO.z = 0;
    VIEW_GO.on = false;
    viewKeep();
  }
}
function viewZoom(dir) {
  VIEW_GO.lk += Math.log(dir > 0 ? 0.8 : 1.25);
  VIEW_GO.on = true;
} // glides there (viewEase), as the arrows do
function viewHome() {
  VIEW_GO.x = VIEW_GO.z = VIEW_GO.lk = 0;
  VIEW_GO.on = false;
  VIEW.px = VIEW.pz = 0;
  VIEW.k = 1;
  viewPlace();
  updateCamera();
  viewKeep();
}
let camAz = CFG.camAngle * DEG,
  camT = 0;
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  viewPlace();
  updateCamera();
} // viewPlace: the zoom's limits follow the window's shape
/* the frame follows the base's extent (BOUNDS.viewH at zoom 100; narrow windows get more height), the haze the frame */
function updateCamera() {
  const w = window.innerWidth,
    h = window.innerHeight,
    aspect = w / h;
  const viewH = ((viewFit() * VIEW.k * 100) / CFG.zoom) * Math.max(1, 1.5 / aspect);
  camera.left = (-viewH * aspect) / 2;
  camera.right = (viewH * aspect) / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
  ENV.ppu = h / viewH;
  ENV.viewH = viewH;
  applyFogDist();
  updateCameraPose();
}
/* the haze starts just in front of the frame and thickens behind it; weather pulls it in (WEATHER.fogK) */
function applyFogDist() {
  const t = WEATHER.fogK,
    v = ENV.viewH;
  scene.fog.near = CAM_D - (0.6 + 0.9 * t) * v;
  scene.fog.far = CAM_D + (5.2 - 4.6 * t) * v;
}
function updateCameraPose() {
  const el = CFG.camElev * DEG;
  camera.position.set(
    CAM_TGT.x + Math.cos(el) * Math.cos(camAz) * CAM_D,
    CAM_TGT.y + Math.sin(el) * CAM_D,
    CAM_TGT.z + Math.cos(el) * Math.sin(camAz) * CAM_D
  );
  camera.lookAt(CAM_TGT);
  // what goes with the view: the sun (a direction: its shadow camera is fitted to the frame), the water plane on its 8 m grid
  sunLight.target.position.set(CAM_TGT.x, 0, CAM_TGT.z);
  sunLight.position.copy(SUN_DIR).multiplyScalar(900).add(sunLight.target.position);
  if (water) {
    water.position.set(Math.round(CAM_TGT.x / 8) * 8, 0, Math.round(CAM_TGT.z / 8) * 8);
    waterUniforms.uOff.value.set(water.position.x, water.position.z);
  }
}
function moveCamera(dt) {
  if (CFG.camMode === 'orbit') camAz += CFG.camDir * CFG.camSpeed * DEG * dt;
  else if (CFG.camMode === 'drift') {
    camT += dt;
    camAz = (CFG.camAngle + CFG.camSway * Math.sin((camT * CFG.camSpeed * DEG * 90) / CFG.camSway)) * DEG;
  } // the same peak speed as the orbit
  else {
    if (camAz === CFG.camAngle * DEG) return;
    camAz = CFG.camAngle * DEG;
  }
  updateCameraPose();
}
/* the point of the plane y under the screen point (nx, ny in −1..1): an orthographic ray */
const _gd = new V3();
function groundAt(nx, ny, y, out) {
  out.set(nx, ny, -1).unproject(camera);
  camera.getWorldDirection(_gd);
  return out.addScaledVector(_gd, (y - out.y) / _gd.y);
}

/* ---- time of day & lighting ---- */
const _white = new THREE.Color(0xffffff);
function updateEnvironment() {
  const sp = sunPosition(getNow(), CFG.lat, CFG.lon);
  ENV.elev = sp.elev;
  const k = skyAt(sp.elev);
  WEATHER.apply(k, sp.elev); // weather bends the palette before it reaches the lights
  const dirOf = (az, el) =>
    new V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));
  const sunDir = dirOf(sp.az, Math.max(sp.elev, 7)),
    moonDir = dirOf(sp.az + 160, 42);
  const dir = sunDir.lerp(moonDir, smoothstep(-2, -7, sp.elev)).normalize();
  SUN_DIR.copy(dir);
  sunLight.target.position.set(CAM_TGT.x, 0, CAM_TGT.z);
  sunLight.position.copy(dir).multiplyScalar(900).add(sunLight.target.position);
  sunLight.color.copy(k.sun);
  sunLight.intensity = k.si * LIGHT_K;
  hemi.color.copy(k.hs);
  hemi.groundColor.copy(k.hg);
  hemi.intensity = k.hi * LIGHT_K;
  scene.fog.color.copy(k.fog);
  renderer.setClearColor(k.fog);
  water.material.color.copy(k.water);
  water.material.specular.copy(k.spec);
  ENV.smokeTint.copy(k.smoke);
  ENV.lightsOn = 1 - smoothstep(-3, 5, sp.elev);
  ENV.night = 1 - smoothstep(-10, 1, sp.elev);
  if (PIPE.bloom) PIPE.bloom.threshold.value = bloomThreshold();
  // shadows fade with the direct light: under cloud, fog and storm, and towards dusk (the moon's are faint)
  sunLight.shadow.intensity = clamp(
    lerp(0.3, 1, smoothstep(0.2, 0.75, WEATHER.sunMul)) * lerp(0.55, 1, smoothstep(-4, 12, sp.elev)),
    0.15,
    1
  );
  WEATHER.capture(hemi.intensity, sunLight.intensity, scene.fog.color); // lightning flashes on top of these
  FX.foam.bright = lerp(0.13, 0.3, smoothstep(-8, 10, sp.elev));
  WIN_LIT.emissive.setHex(0xffc27a).multiplyScalar(0.75 * ENV.lightsOn);
  for (const l of floods) l.intensity = 0.42 * ENV.lightsOn * LIGHT_K;
  LAMP.k = 0.7 * ENV.lightsOn;
  POOL_MAT.opacity = 0.42 * ENV.lightsOn;
  POOL_MAT.visible = ENV.lightsOn > 0.01; // every platform's own lamps: baked light and pools (LAMP, lampPools)
}
function updateLights() {
  for (const m of NAV_MATS) {
    let a = m.userData.alarm
      ? GAME.on && (GAME.S.raid.alert || RAID.phase === 'wave')
        ? 1
        : 0
      : m.userData.day
        ? Math.max(ENV.lightsOn, 0.55)
        : ENV.lightsOn;
    const b = m.userData.blink;
    if (b) {
      const ph = (T / b.period + (b.phase || 0)) % 1;
      a *= ph < b.duty ? 1 : 0;
    }
    m.opacity = a;
    m.size = m.userData.scale * ENV.ppu;
    m.userData.obj.visible = a > 0.005; // not drawn at all while dark
  }
  FX.foam.mat.size = 1.5 * ENV.ppu;
  flareLight.intensity = flareLight.userData.on ? lerp(0.3, 1.0, ENV.night) * flicker(1.3) * LIGHT_K * 9 : 0;
}

/* ---- the platform's life: the flare, the crane, the radar, foam round the legs ---- */
const _fp = new V3(),
  _fq = new V3(),
  _fv = new V3(),
  WIND = new V3(-2.2, 0, 0.9);
let flameAcc = 0,
  smokeAcc = 0,
  legAcc = 0,
  capAcc = 0;
/* a slewing part turns to a new heading now and then: s = { node, yaw, tgt, wait } */
function slew(s, dt, rate, lo, hi, w0, w1) {
  if (Math.abs(s.tgt - s.yaw) < 0.002) {
    if ((s.wait -= dt) <= 0) {
      s.tgt = s.yaw + rand(lo, hi) * (Math.random() < 0.5 ? -1 : 1);
      s.wait = rand(w0, w1);
    }
  } else {
    s.yaw += clamp(s.tgt - s.yaw, -rate * dt, rate * dt);
    s.node.rotation.y = s.yaw;
  }
}
function updatePlatform(dt) {
  let nFl = 0;
  const matK = GAME.on ? clamp(GAME.S.res.mat / Math.max(1, SIM.cap(GAME.S).mat), 0, 1) : 1; // how full the store is: the stacks on the storage decks follow it
  for (const P of PLATFORMS) {
    if (P.stock.length) {
      const k = Math.ceil(P.stock.length * matK - 1e-6);
      for (let i = 0; i < P.stock.length; i++) P.stock[i].visible = i < k;
    }
    if (P.chimneys.length && !P.down && P.stage == null && (P.chT = (P.chT || 0) - dt) <= 0) {
      // a working refinery: smoke off its stack, downwind
      P.chT = 0.2;
      const w = WEATHER.windK;
      _fp
        .copy(P.group.position)
        .setY(MAIN_Y + 20)
        .project(camera);
      const seen = Math.abs(_fp.x) < 1.3 && Math.abs(_fp.y) < 1.3; // only where it is seen: the smoke pool is shared with the flares, the damage and the raids
      if (seen)
        for (const c of P.chimneys) {
          const q = P.turn(c.position.x, c.position.z);
          _fp.set(P.group.position.x + q[0], c.position.y, P.group.position.z + q[1]);
          FX.smoke.spawn(_fp, {
            s0: 1.8,
            s1: rand(8, 13),
            life: rand(4.5, 7),
            a0: 0.26,
            v: _fv
              .copy(WIND)
              .multiplyScalar(rand(0.9, 1.5) * w * w)
              .setY(rand(2.5, 4)),
            drag: 0.12,
            smoke: true
          });
        }
    }
    for (const r of P.radars) r.rotation.y += dt * (r.userData.spin || 1.6);
    if (P.hoists.length && !P.down && P.stage == null)
      for (const H of P.hoists) {
        // hauled up slowly, a pause at the top, let go: it comes down as if falling (the user, 2026-12-03), a pause at the floor
        const C = DRILL.up + DRILL.fall + DRILL.top + DRILL.floor,
          u = ((T / C + H.ph) % 1) * C;
        const k =
            u < DRILL.up
              ? 1 - u / DRILL.up
              : u < DRILL.up + DRILL.top
                ? 0
                : u < DRILL.up + DRILL.top + DRILL.fall
                  ? ((u - DRILL.up - DRILL.top) / DRILL.fall) ** 2
                  : 1,
          d = H.hi + (H.lo - H.hi) * k; // k: 0 at the top of the stroke, 1 at the drill floor; the fall gathers speed
        H.block.position.y = -d;
        H.line.scale.y = d;
      }
    for (const c of P.cranes) if (!c.busy) slew(c, dt, 0.09, 0.3, 1.4, 6, 22); // busy: GUARDS is working it (a boat on its hook)
    for (const d of P.dishes) slew(d, dt, 0.05, 0.2, 1.0, 20, 60);
    for (const t of P.turrets) {
      // following the raider RAID.volley gave it, at TURRET_SLEW — never a jump; with none, the slow idle sweep
      let el = 0.2 + 0.15 * Math.sin(T * 0.21 + (t.ph != null ? t.ph : (t.ph = t.yaw)));
      if (t.hold > 0 && t.track && (t.track.st === 'in' || t.track.st === 'orbit')) {
        t.hold -= dt;
        const p = t.track.g.position,
          dx = p.x - (P.group.position.x + t.node.position.x),
          dz = p.z - (P.group.position.z + t.node.position.z);
        t.yaw += clamp(angleWrap(Math.atan2(-dz, dx) - t.yaw), -TURRET_SLEW * dt, TURRET_SLEW * dt);
        t.node.rotation.y = t.yaw;
        t.tgt = t.yaw;
        t.wait = 4;
        el = clamp(Math.atan2(p.y - t.node.position.y - 1.4, Math.hypot(dx, dz)), 0.03, 1.1);
      } else {
        t.track = null;
        slew(t, dt, 0.35, 0.4, 2.2, 5, 18);
      }
      t.el = t.el == null ? el : t.el + (el - t.el) * Math.min(1, dt * 3);
      t.gun.rotation.z = t.el;
    }
    if (P.climbers.length && !P.down && P.stage == null)
      for (const c of P.climbers) {
        // the elevator's climbers: loaded at the anchor, up the tether out of sight, back down
        const run = (c.hi - c.lo) / CLIMB.v,
          C = CLIMB.load + run * 2 + CLIMB.away,
          u = ((T / C + c.ph) % 1) * C;
        const k =
          u < CLIMB.load
            ? 0
            : u < CLIMB.load + run
              ? smoothstep(0, 1, (u - CLIMB.load) / run)
              : u < CLIMB.load + run + CLIMB.away
                ? 1
                : 1 - smoothstep(0, 1, (u - CLIMB.load - run - CLIMB.away) / run);
        c.node.position.y = c.lo + (c.hi - c.lo) * k;
      }
    for (const s of P.ships) {
      // moored boats ride the sea: heave, a little pitch and roll from the slope under them
      const n = s.node,
        q = P.turn(n.position.x, n.position.z),
        x = P.group.position.x + q[0],
        z = P.group.position.z + q[1],
        h = waveH(x, z);
      if (s.sub) {
        // the submarine goes under for a raid and comes up after it; water closing over her and breaking as she surfaces
        const want = RAID.phase === 'wave' && !P.down && P.stage == null ? 1 : 0,
          was = s.dive;
        s.dive = clamp(s.dive + (Math.sign(want - s.dive) * dt) / SUB_DIVE.t, 0, 1);
        if (s.dive !== was && s.dive < 0.5 && (s.foamT = (s.foamT || 0) - dt) <= 0) {
          s.foamT = 0.05;
          for (let k = 0; k < 3; k++) {
            const a = rand(-20, 20),
              c = Math.cos(s.yaw + P.group.rotation.y),
              sn = -Math.sin(s.yaw + P.group.rotation.y);
            FX.foam.emit(
              x + c * a + rand(-2, 2),
              z + sn * a + rand(-2, 2),
              rand(-0.6, 0.6),
              rand(-0.6, 0.6),
              rand(3, 6)
            );
          }
        }
        n.position.y = h * 0.6 * (1 - s.dive) - SUB_DIVE.deep * smoothstep(0, 1, s.dive);
        n.rotation.set(0, s.yaw, -0.09 * Math.sin(Math.PI * s.dive) * Math.sign(want - 0.5));
        continue;
      }
      n.position.y = h * 0.85;
      n.rotation.set(
        clamp((waveH(x, z + 4) - h) / 4, -0.3, 0.3) * 0.7,
        s.yaw,
        clamp((h - waveH(x + 4, z)) / 4, -0.3, 0.3) * 0.7
      );
    }
    nFl += P.flares.length;
    if (P.down && (P.smokeT = (P.smokeT || 0) - dt) <= 0) {
      // knocked out by a raid: it burns and smokes until it is repaired
      P.smokeT = 0.16;
      _fp.set(P.group.position.x + rand(-9, 9), MAIN_Y + rand(4, 9), P.group.position.z + rand(-9, 9));
      FX.smoke.spawn(_fp, {
        s0: 4,
        s1: rand(16, 26),
        life: rand(5, 8),
        a0: 0.5,
        color: 0x24211f,
        v: _fv.copy(WIND).multiplyScalar(rand(0.8, 1.4)).setY(rand(3, 5)),
        drag: 0.12
      });
      if (Math.random() < 0.6)
        FX.flame.spawn(_fp, {
          s0: rand(2, 4),
          s1: 0.8,
          life: rand(0.4, 0.8),
          a0: 0.8,
          v: _fv.set(0, rand(2, 5), 0),
          color: 0xff9040
        });
    }
  }
  const wk = WEATHER.windK,
    fk = WEATHER.foamK;
  // the flares: a tongue of flame blown downwind, thin smoke above it
  flameAcc += dt * 34 * nFl;
  smokeAcc += dt * 5 * nFl;
  for (const P of PLATFORMS)
    for (const f of P.flares) {
      for (let n = Math.floor(flameAcc / nFl); n > 0; n--) {
        _fp.copy(f.p).addScaledVector(f.dir, rand(0, 0.8));
        _fp.x += rand(-0.3, 0.3);
        _fp.z += rand(-0.3, 0.3);
        _fv
          .copy(f.dir)
          .multiplyScalar(rand(5, 9) * f.k * (1 + 0.8 * AUD.pulse))
          .addScaledVector(WIND, rand(0.5, 1.1) * wk * wk);
        _fv.y += rand(1, 3);
        FX.flame.spawn(_fp, {
          s0: rand(2.2, 3.4) * f.k,
          s1: rand(0.6, 1.4) * f.k,
          life: rand(0.35, 0.75),
          a0: 0.85,
          v: _fv,
          drag: 1.2,
          rise: 5,
          color: 0xffb060
        });
      }
      for (let n = Math.floor(smokeAcc / nFl); n > 0; n--) {
        _fp.copy(f.p).addScaledVector(f.dir, 3.5 * f.k);
        _fp.y += 2.5;
        _fv.copy(WIND).multiplyScalar(rand(1.2, 1.8) * wk * wk);
        _fv.y = rand(2.5, 4);
        FX.smoke.spawn(_fp, {
          s0: 3 * f.k,
          s1: rand(14, 22) * f.k,
          life: rand(5, 8),
          a0: 0.2,
          v: _fv,
          drag: 0.12,
          smoke: true
        });
      }
    }
  if (nFl) {
    flameAcc -= Math.floor(flameAcc / nFl) * nFl;
    smokeAcc -= Math.floor(smokeAcc / nFl) * nFl;
  } else flameAcc = smokeAcc = 0;
  // the sea round the legs: flecks washing off downstream; whitecaps over the visible sea
  // (a heavy sea breaks on them: more of it, thrown wider)
  legAcc += dt * Math.min(26 * PLATFORMS.length * fk, 600);
  while (legAcc > 1) {
    legAcc--;
    const l = pick(pick(PLATFORMS).legs),
      a = rand(0, TAU),
      r = l[2] + rand(0, 0.8),
      v = rand(0.2, 1.1) * Math.sqrt(fk);
    FX.foam.emit(l[0] + Math.cos(a) * r, l[1] + Math.sin(a) * r, Math.cos(a) * v, Math.sin(a) * v, rand(2.5, 6));
  }
  capAcc += dt * Math.min(22 * (ENV.viewH / 125) ** 2 * fk, 900);
  while (capAcc > 1) {
    // a short streak of flecks along a crest
    capAcc--;
    groundAt(rand(-1.1, 1.1), rand(-1.1, 1.1), 0, _fp);
    if (fk > 1.4) {
      // a rough sea breaks at its crests: the highest of a few tries
      let best = waveH(_fp.x, _fp.z);
      for (let i = 0; i < 4; i++) {
        groundAt(rand(-1.1, 1.1), rand(-1.1, 1.1), 0, _fq);
        const h = waveH(_fq.x, _fq.z);
        if (h > best) {
          best = h;
          _fp.copy(_fq);
        }
      }
    }
    const a = rand(-0.5, 0.5) + 2.0,
      cx = Math.cos(a),
      cz = Math.sin(a);
    for (let i = 0, n = randi(3, 7), w = 4 * Math.sqrt(fk); i < n; i++) {
      const s = rand(-w, w);
      FX.foam.emit(
        _fp.x + cx * s + rand(-0.5, 0.5),
        _fp.z + cz * s + rand(-0.5, 0.5),
        rand(-0.3, 0.3),
        rand(-0.3, 0.3),
        rand(2, 5)
      );
    }
  }
}

/* ---- main loop ---- */
/* The frame limit. In Wallpaper Engine its own (fpsLimit), due times advancing in whole intervals, so it holds on any
   refresh rate. In a browser WEB_FPS (?fps=N, 0: none): every frame of a 165 Hz screen is more than twice the work for
   nothing. There a step of whole screen frames is taken when it comes within 5 % over the limit and 25 % under it (even:
   60 of 120 and 240 Hz, 55 of 165), else the limit's own step. Such a step is counted from the frame just shown, and the
   screen's rate is the mean of the intervals near their median: a browser gives the time in tenths of a millisecond, and
   added up that left a frame out every few seconds (Pit Wall's VSYNC, 2026-12-16). */
const WEB_FPS = QS.has('fps') ? parseFloat(QS.get('fps')) || 0 : 60;
const VSYNC = {
  last: 0,
  d: [],
  hz: 60,
  due: 0,
  limit: () => (CFG.we ? fpsLimit : WEB_FPS),
  tick(ms) {
    const d = ms - this.last;
    this.last = ms;
    if (!(d > 2 && d < 50)) return;
    this.d.push(d);
    if (this.d.length < 90) return;
    const s = this.d.sort((a, b) => a - b),
      m = s[s.length >> 1],
      near = s.filter(x => Math.abs(x - m) < m * 0.25);
    this.hz = (1000 * near.length) / near.reduce((a, b) => a + b, 0);
    this.d = [];
  },
  /* is this frame of the screen to be left out? */
  skip(ms) {
    const lim = this.limit();
    if (!(lim > 0)) return false;
    const want = 1000 / lim,
      vs = 1000 / this.hz,
      snap = Math.max(1, Math.round(want / vs)) * vs;
    if (ms < this.due - (CFG.we ? 2 : vs * 0.5)) return true;
    if (!CFG.we && snap >= want * 0.95 && snap <= want * 1.25) {
      this.due = ms + snap;
      return false;
    }
    this.due += want;
    if (this.due <= ms) this.due = ms + want;
    return false;
  }
};
function frame(ms) {
  VSYNC.tick(ms);
  if (paused) {
    lastMs = ms;
    return;
  }
  if (VSYNC.skip(ms)) return;
  // simulate the real elapsed time in sub-steps of at most 50 ms: low FPS limits don't slow the world down
  const el = clamp((ms - lastMs) / 1000, 0, 0.25);
  lastMs = ms;
  const n = Math.max(1, Math.ceil(el / 0.05)),
    dt = el / n;
  const t0 = PERF.recs.length ? performance.now() : 0;
  for (let i = 0; i < n * TIME_SCALE; i++) step(dt);
  const t1 = t0 && performance.now();
  if (CFG.shadows) fitShadow();
  renderFrame();
  if (t0) PERF.sample(ms, t1 - t0, performance.now() - t1);
  if (GPU.timing && ms - GPU.tsT > 500) {
    GPU.tsT = ms;
    renderer.resolveTimestampsAsync(THREE.TimestampQuery.RENDER).then(v => {
      GPU.ms.render = v;
    });
    renderer.resolveTimestampsAsync(THREE.TimestampQuery.COMPUTE).then(v => {
      GPU.ms.compute = v;
    });
  }
}
/* ---- performance report on a real GPU (as in the sibling wallpapers). In Wallpaper Engine: Settings → General →
   "CEF devtools port" (e.g. 8080), open http://localhost:8080 in Chrome, pick the wallpaper, then in its console:
     perfFlags({ gputime: true })   — once: GPU timing (WebGPU timestamp queries), needs a reload (F5 in the devtools)
     perfReport(60)                 — measures 60 s and logs a summary (frame times; CPU: the simulation's steps and the
                                      frame's drawing; GPU; draw calls, triangles; what stands and flies)
     perfFlags({})                  — back to normal
   The flags live in localStorage (WE passes no URL parameters); ?gputime=1 does the same in a browser. ---- */
function perfFlags(f) {
  try {
    localStorage.setItem('mb.perf', JSON.stringify(f || {}));
  } catch (e) {
    return 'localStorage unavailable';
  }
  return 'saved — reload to apply: ' + JSON.stringify(f || {});
}
function perfReport(sec = 30) {
  const r = {
    frame: [],
    sim: [],
    draw: [],
    gpu: [],
    comp: [],
    calls: [],
    tris: [],
    last: 0,
    T0: T,
    t0: performance.now()
  };
  PERF.recs.push(r);
  console.log(`perfReport: measuring ${sec} s…`);
  return new Promise(res =>
    setTimeout(() => {
      PERF.recs.splice(PERF.recs.indexOf(r), 1);
      const avg = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null);
      const p95 = a => (a.length ? +[...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)].toFixed(2) : null);
      const top = a => (a.length ? +a.reduce((x, y) => Math.max(x, y), 0).toFixed(1) : null);
      const out = {
        backend: GPU.webgpu ? 'WebGPU' : 'WebGL 2',
        bloom: CFG.bloom,
        shadows: CFG.shadows,
        fpsLimit: VSYNC.limit(),
        size: `${renderer.domElement.width}x${renderer.domElement.height}`,
        night: +ENV.night.toFixed(2),
        weather: WEATHER.kind,
        raid: RAID.phase,
        platforms: PLATFORMS.length,
        helis: HELIS.list.length,
        zoom: +VIEW.k.toFixed(2),
        frames: r.sim.length,
        // simulated seconds per real second: 1 at any frame rate (below 1 only when frames take over 0.25 s, or paused)
        simRate: +((T - r.T0) / Math.max(1e-3, (performance.now() - r.t0) / 1000)).toFixed(3),
        fps: r.frame.length ? +(1000 / avg(r.frame)).toFixed(1) : 0,
        frameMs: avg(r.frame),
        frameMsP95: p95(r.frame),
        frameMsMax: top(r.frame),
        hitches: r.frame.filter(t => t > 33.4).length, // frames longer than two vsyncs: visible stutter
        simMs: avg(r.sim),
        simMsP95: p95(r.sim),
        simMsMax: top(r.sim),
        drawMs: avg(r.draw),
        drawMsP95: p95(r.draw),
        drawMsMax: top(r.draw),
        gpuMs: GPU.timing ? avg(r.gpu) : 'perfFlags({ gputime: true }) + reload',
        gpuComputeMs: GPU.timing ? avg(r.comp) : null,
        drawCalls: avg(r.calls),
        triangles: avg(r.tris),
        programs: renderer.info.memory.programs,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures
      };
      console.log('perfReport ' + JSON.stringify(out));
      res(out);
    }, sec * 1000)
  );
}
/* The sun's shadow camera covers just the visible sea: the light-space bounds of the screen corners at sea level and
   at the height of the tallest structure. Follows zoom, window size and the turning camera. */
const _shc = new V3(),
  _shi = new THREE.Matrix4(),
  SCREEN_CORNERS = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ],
  SHADOW_TOP = 80;
function fitShadow() {
  const sc = sunLight.shadow.camera;
  camera.updateMatrixWorld();
  _shi.lookAt(sunLight.position, sunLight.target.position, sc.up).setPosition(sunLight.position).invert(); // = the shadow camera's view
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const c of SCREEN_CORNERS)
    for (const y of [0, SHADOW_TOP]) {
      groundAt(c[0], c[1], y, _shc).applyMatrix4(_shi);
      x0 = Math.min(x0, _shc.x);
      x1 = Math.max(x1, _shc.x);
      y0 = Math.min(y0, _shc.y);
      y1 = Math.max(y1, _shc.y);
    }
  const m = 6;
  if (
    Math.abs(sc.left - (x0 - m)) +
      Math.abs(sc.right - (x1 + m)) +
      Math.abs(sc.bottom - (y0 - m)) +
      Math.abs(sc.top - (y1 + m)) <
    1
  )
    return;
  sc.left = x0 - m;
  sc.right = x1 + m;
  sc.bottom = y0 - m;
  sc.top = y1 + m;
  sc.updateProjectionMatrix();
}
const TIME_SCALE = Math.max(1, Math.round(parseFloat(QS.get('ts') || '1')));
let envTimer = 0,
  warming = false;
let splash = document.getElementById('splash');
function step(dt) {
  T += dt;
  if (splash && shadersReady && T > 1.6) {
    const s = splash;
    splash = null;
    s.classList.add('off');
    setTimeout(() => s.remove(), 700);
  }
  WAVE.amp = Math.min((CFG.waves / 100) * WEATHER.waveMul, WAVE_MAX);
  waveAdvance(dt);
  waterUniforms.uPh.value.set(WAVE.phase[0], WAVE.phase[1], WAVE.phase[2], WAVE.phase[3]);
  waterUniforms.uAmp.value = WAVE.amp;
  if (!warming) {
    AUD.update(dt);
    GAME.step(dt, Date.now());
    HELIS.update(dt);
    SHIPS.update(dt);
    IRON.update(dt);
    RAID.update(dt);
    GUARDS.update(dt);
    UI.update(dt);
    RADIO.update(dt);
  }
  moveCamera(dt);
  viewEase(dt);
  updatePlatform(dt);
  FX.flame.update(dt);
  FX.smoke.update(dt, ENV.smokeTint, camera);
  FX.foam.update(dt, WAVE.flow);
  FX.tracers.update(dt);
  updateLights();
  envTimer -= dt;
  if (envTimer <= 0) {
    envTimer = WEATHER.settling ? 0.25 : 2;
    updateEnvironment();
  }
  WEATHER.update(dt);
}

init();
webLoad();
appInit();
SAVEIO.fromLink();
