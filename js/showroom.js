'use strict';
/* ===== Showroom (showroom.html): one model on a plain background, to look it over =====
   Buttons: every module and its level, every helicopter, the view (iso / side / front / top), turning, night (lit
   windows and lamps), spin (a helicopter's rotors at speed). ?m=rig&lvl=2&view=iso&az=135&night=1, ?h=heavy&spin=1.
   SHOW.info: triangles, meshes. */
const QS = new URLSearchParams(location.search);
const SHOW = {
  key: MODULES[QS.get('m')] ? QS.get('m') : 'command',
  lvl: clamp(parseInt(QS.get('lvl') || '1', 10) || 1, 1, 3),
  view: QS.get('view') || 'iso',
  frame: FRAME_MOVES.includes(QS.get('f')) ? QS.get('f') : null,
  ft: QS.has('ft') ? parseFloat(QS.get('ft')) : null,
  t: 0,
  F: null,
  gang: null,
  heli: HELI_BUILD[QS.get('h')] ? QS.get('h') : null,
  spin: QS.get('spin') === '1',
  H: null,
  pad: null,
  az: parseFloat(QS.get('az') || '135'),
  night: QS.get('night') === '1',
  P: null,
  info: {},
  ready: false
};
let renderer, scene, camera, sun, hemi;
function showBuild() {
  if (SHOW.P) {
    disposePlatform(SHOW.P);
    SHOW.P = null;
  }
  if (SHOW.H) {
    SHOW.H.traverse(o => {
      const k = NAV_MATS.indexOf(o.material);
      if (k >= 0) NAV_MATS.splice(k, 1);
    });
    SHOW.H.removeFromParent();
    disposeTree(SHOW.H);
    SHOW.H = null;
  }
  if (SHOW.F) {
    SHOW.F.traverse(o => {
      const k = NAV_MATS.indexOf(o.material);
      if (k >= 0) NAV_MATS.splice(k, 1);
    });
    SHOW.F.removeFromParent();
    disposeTree(SHOW.F);
    SHOW.F = null;
  }
  SHOW.gang.visible = SHOW.frame === 'duck' || SHOW.frame === 'vault';
  if (SHOW.frame) {
    // the Iron Frame (concept): wading, the sea at its knees
    const root = (SHOW.F = buildFrame());
    root.position.y = -FRAME_SEA;
    scene.add(root);
    let tris = 0,
      meshes = 0;
    root.traverse(o => {
      if (o.isMesh) {
        meshes++;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      }
    });
    SHOW.info = { frame: SHOW.frame, tris: Math.round(tris), meshes };
    SHOW.pad.visible = false;
    showUI();
    return;
  }
  const root = SHOW.heli ? (SHOW.H = buildHeli(SHOW.heli)) : (SHOW.P = buildPlatform(SHOW.key, SHOW.lvl, {})).group;
  scene.add(root);
  let tris = 0,
    meshes = 0;
  root.traverse(o => {
    if (o.isMesh) {
      meshes++;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    }
  });
  SHOW.info = SHOW.heli
    ? { heli: SHOW.heli, name: HELI[SHOW.heli].name, tris: Math.round(tris), meshes, R: SHOW.H.userData.R }
    : {
        key: SHOW.key,
        lvl: SHOW.lvl,
        tris: Math.round(tris),
        meshes,
        flares: SHOW.P.flares.length,
        pads: SHOW.P.pads.length
      };
  SHOW.pad.visible = !!SHOW.heli;
  showUI();
}
function showCamera() {
  const w = innerWidth,
    h = innerHeight,
    vh = SHOW.frame ? (SHOW.gang.visible ? 150 : 62) : SHOW.heli ? 30 : 120,
    y = SHOW.frame ? 22 : SHOW.heli ? 2.6 : 20,
    a = SHOW.az * DEG,
    el = { iso: 35.264, side: 0, front: 0, top: 89.9 }[SHOW.view] * DEG;
  const az = SHOW.view === 'side' ? 90 * DEG : SHOW.view === 'front' ? 0 : a;
  Object.assign(camera, { left: (-vh * w) / h / 2, right: (vh * w) / h / 2, top: vh / 2, bottom: -vh / 2 });
  camera.updateProjectionMatrix();
  camera.position.set(Math.cos(el) * Math.cos(az) * 400, y + Math.sin(el) * 400, Math.cos(el) * Math.sin(az) * 400);
  camera.lookAt(0, y, 0);
  renderer.setSize(w, h, false);
  const n = SHOW.night ? 1 : 0;
  scene.background.setHex(n ? 0x0b1424 : 0x8fa3b4);
  hemi.intensity = (n ? 0.5 : 0.75) * LIGHT_K;
  sun.intensity = (n ? 0.3 : 1.0) * LIGHT_K;
  WIN_LIT.emissive.setHex(0xffc27a).multiplyScalar(0.75 * n);
  for (const m of NAV_MATS) {
    const a2 = m.userData.day ? Math.max(n, 0.55) : n;
    m.opacity = a2;
    m.size = (m.userData.scale * h) / vh;
    m.userData.obj.visible = a2 > 0.005;
  }
}
function showUI() {
  const ui = document.getElementById('ui');
  ui.textContent = '';
  const btn = (txt, on, fn) => {
    const b = document.createElement('button');
    b.textContent = txt;
    if (on) b.className = 'on';
    b.onclick = () => {
      fn();
      showCamera();
      showUI();
    };
    ui.appendChild(b);
  };
  for (const k of MODULE_KEYS)
    btn(MODULES[k].name, !SHOW.heli && !SHOW.frame && k === SHOW.key, () => {
      SHOW.heli = null;
      SHOW.frame = null;
      SHOW.key = k;
      showBuild();
    });
  ui.appendChild(document.createElement('br'));
  for (const l of [1, 2, 3])
    btn('L' + l, !SHOW.heli && l === SHOW.lvl, () => {
      SHOW.heli = null;
      SHOW.lvl = l;
      showBuild();
    });
  for (const v of ['iso', 'side', 'front', 'top'])
    btn(v, v === SHOW.view, () => {
      SHOW.view = v;
    });
  btn('◀', false, () => {
    SHOW.az -= 45;
  });
  btn('▶', false, () => {
    SHOW.az += 45;
  });
  btn('night', SHOW.night, () => {
    SHOW.night = !SHOW.night;
  });
  ui.appendChild(document.createElement('br'));
  for (const k in HELI_BUILD)
    btn(HELI[k].name, !SHOW.frame && k === SHOW.heli, () => {
      SHOW.frame = null;
      SHOW.heli = k;
      showBuild();
    });
  btn('spin', SHOW.spin, () => {
    SHOW.spin = !SHOW.spin;
  });
  ui.appendChild(document.createElement('br'));
  for (const k of FRAME_MOVES)
    btn('Iron Frame: ' + k, k === SHOW.frame, () => {
      SHOW.frame = k;
      SHOW.t = 0;
      showBuild();
    });
  if (SHOW.frame) {
    document.getElementById('info').textContent =
      `Iron Frame (concept) · ${SHOW.frame} · ${SHOW.info.tris} triangles · ${SHOW.info.meshes} meshes`;
    return;
  }
  const i = SHOW.info;
  document.getElementById('info').textContent = i.heli
    ? `${i.name} (${i.heli}) · ${i.tris} triangles · ${i.meshes} meshes · rotors sweep ${i.R * 2} m`
    : `${MODULES[i.key].name} · level ${i.lvl} · ${i.tris} triangles · ${i.meshes} meshes · ${i.flares} flare(s) · ${i.pads} pad(s)`;
}
function showFrame() {
  if (SHOW.P) for (const r of SHOW.P.radars) r.rotation.y += 0.02;
  if (SHOW.H)
    SHOW.H.traverse(o => {
      if (/^rotor/.test(o.name) && SHOW.spin) o.rotation.y += 0.4 * o.userData.dir;
      else if (o.name === 'trotor' && SHOW.spin) o.rotation.z += 0.6;
      else if (/^disc/.test(o.name)) o.visible = SHOW.spin;
      else if (/^blades/.test(o.name)) o.visible = !SHOW.spin;
    });
  if (SHOW.F) {
    const loop = { duck: FRAME.dur('duck'), vault: FRAME.dur('vault') }[SHOW.frame],
      t = SHOW.ft != null ? SHOW.ft : (SHOW.t += 1 / 60),
      o = FRAME.pose(SHOW.F.userData.F, SHOW.frame, loop ? t % loop : t);
    SHOW.F.position.set(SHOW.frame === 'walk' ? 0 : o.x, -FRAME_SEA + o.y, 0); // the walk is shown on the spot
  }
  renderer.render(scene, camera);
}
(function () {
  renderer = new THREE.WebGPURenderer({
    canvas: document.getElementById('c'),
    antialias: true,
    forceWebGL: QS.get('gl') === 'webgl2'
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fa3b4);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200);
  hemi = new THREE.HemisphereLight(0xc8e0f4, 0x3a3a36, 1);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2dc, 1);
  sun.position.set(-120, 260, 160);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -70, near: 10, far: 700 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.08;
  scene.add(sun);
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(SHOW.frame ? 140 : 60, 48).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x1c5a82 })
  );
  sea.receiveShadow = true;
  scene.add(sea);
  SHOW.pad = new THREE.Mesh(
    new THREE.CircleGeometry(13, 48).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: PAL.deck })
  );
  SHOW.pad.position.y = 0.01;
  SHOW.pad.receiveShadow = true;
  scene.add(SHOW.pad);
  SHOW.gang = new THREE.Group();
  const gm = new THREE.MeshPhongMaterial({ color: PAL.deck }); // a gangway and the two decks it joins, for the Iron Frame to pass (36 m between the decks)
  for (const [w, h, d, y, z] of [
    [2.6, 1.6, 36, 24, 0],
    [40, 2, 40, 23.2, 38],
    [40, 2, 40, 23.2, -38]
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gm);
    m.position.set(0, y, z);
    m.castShadow = m.receiveShadow = true;
    SHOW.gang.add(m);
  }
  for (const z of [-38, 38])
    for (const [lx, lz] of [
      [-16, -16],
      [16, -16],
      [-16, 16],
      [16, 16]
    ]) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 1.6, 24, 12),
        new THREE.MeshPhongMaterial({ color: PAL.leg })
      );
      m.position.set(lx, 11, z + lz);
      SHOW.gang.add(m);
    }
  scene.add(SHOW.gang);
  showBuild();
  showCamera();
  addEventListener('resize', showCamera);
  renderer.init().then(() => {
    SHOW.ready = true;
    renderer.setAnimationLoop(showFrame);
  });
})();
