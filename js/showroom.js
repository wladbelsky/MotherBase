'use strict';
/* ===== Showroom (showroom.html): one model on a plain background, to look it over =====
   Buttons: every module and its level, every helicopter, the view (iso / side / front / top), turning, night (lit
   windows and lamps), spin (a helicopter's rotors at speed). ?m=rig&lvl=2&view=iso&az=135&night=1, ?h=heavy&spin=1.
   SHOW.info: triangles, meshes. */
const QS = new URLSearchParams(location.search);
const SHOW = { key: MODULES[QS.get('m')] ? QS.get('m') : 'command', lvl: clamp(parseInt(QS.get('lvl') || '1', 10) || 1, 1, 3), view: QS.get('view') || 'iso',
  heli: HELI_BUILD[QS.get('h')] ? QS.get('h') : null, spin: QS.get('spin') === '1', H: null, pad: null,
  az: parseFloat(QS.get('az') || '135'), night: QS.get('night') === '1', P: null, info: {}, ready: false };
let renderer, scene, camera, sun, hemi;
function showBuild() {
  if (SHOW.P) { disposePlatform(SHOW.P); SHOW.P = null; }
  if (SHOW.H) { SHOW.H.traverse(o => { const k = NAV_MATS.indexOf(o.material); if (k >= 0) NAV_MATS.splice(k, 1); }); SHOW.H.removeFromParent(); disposeTree(SHOW.H); SHOW.H = null; }
  const root = SHOW.heli ? (SHOW.H = buildHeli(SHOW.heli)) : (SHOW.P = buildPlatform(SHOW.key, SHOW.lvl, {})).group; scene.add(root);
  let tris = 0, meshes = 0; root.traverse(o => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  SHOW.info = SHOW.heli ? { heli: SHOW.heli, name: HELI[SHOW.heli].name, tris: Math.round(tris), meshes, R: SHOW.H.userData.R }
    : { key: SHOW.key, lvl: SHOW.lvl, tris: Math.round(tris), meshes, flares: SHOW.P.flares.length, pads: SHOW.P.pads.length };
  SHOW.pad.visible = !!SHOW.heli;
  showUI();
}
function showCamera() {
  const w = innerWidth, h = innerHeight, vh = SHOW.heli ? 30 : 120, y = SHOW.heli ? 2.6 : 20, a = SHOW.az * DEG, el = { iso: 35.264, side: 0, front: 0, top: 89.9 }[SHOW.view] * DEG;
  const az = SHOW.view === 'side' ? 90 * DEG : SHOW.view === 'front' ? 0 : a;
  Object.assign(camera, { left: -vh * w / h / 2, right: vh * w / h / 2, top: vh / 2, bottom: -vh / 2 }); camera.updateProjectionMatrix();
  camera.position.set(Math.cos(el) * Math.cos(az) * 400, y + Math.sin(el) * 400, Math.cos(el) * Math.sin(az) * 400); camera.lookAt(0, y, 0);
  renderer.setSize(w, h, false);
  const n = SHOW.night ? 1 : 0;
  scene.background.setHex(n ? 0x0b1424 : 0x8fa3b4); hemi.intensity = (n ? 0.5 : 0.75) * LIGHT_K; sun.intensity = (n ? 0.3 : 1.0) * LIGHT_K;
  WIN_LIT.emissive.setHex(0xffc27a).multiplyScalar(0.75 * n);
  for (const m of NAV_MATS) { const a2 = m.userData.day ? Math.max(n, 0.55) : n; m.opacity = a2; m.size = m.userData.scale * h / vh; m.userData.obj.visible = a2 > 0.005; }
}
function showUI() {
  const ui = document.getElementById('ui'); ui.textContent = '';
  const btn = (txt, on, fn) => { const b = document.createElement('button'); b.textContent = txt; if (on) b.className = 'on'; b.onclick = () => { fn(); showCamera(); showUI(); }; ui.appendChild(b); };
  for (const k of MODULE_KEYS) btn(MODULES[k].name, !SHOW.heli && k === SHOW.key, () => { SHOW.heli = null; SHOW.key = k; showBuild(); });
  ui.appendChild(document.createElement('br'));
  for (const l of [1, 2, 3]) btn('L' + l, !SHOW.heli && l === SHOW.lvl, () => { SHOW.heli = null; SHOW.lvl = l; showBuild(); });
  for (const v of ['iso', 'side', 'front', 'top']) btn(v, v === SHOW.view, () => { SHOW.view = v; });
  btn('◀', false, () => { SHOW.az -= 45; }); btn('▶', false, () => { SHOW.az += 45; }); btn('night', SHOW.night, () => { SHOW.night = !SHOW.night; });
  ui.appendChild(document.createElement('br'));
  for (const k in HELI_BUILD) btn(HELI[k].name, k === SHOW.heli, () => { SHOW.heli = k; showBuild(); });
  btn('spin', SHOW.spin, () => { SHOW.spin = !SHOW.spin; });
  const i = SHOW.info; document.getElementById('info').textContent = i.heli ? `${i.name} (${i.heli}) · ${i.tris} triangles · ${i.meshes} meshes · rotors sweep ${i.R * 2} m`
    : `${MODULES[i.key].name} · level ${i.lvl} · ${i.tris} triangles · ${i.meshes} meshes · ${i.flares} flare(s) · ${i.pads} pad(s)`;
}
function showFrame() {
  if (SHOW.P) for (const r of SHOW.P.radars) r.rotation.y += 0.02;
  if (SHOW.H) SHOW.H.traverse(o => {
    if (/^rotor/.test(o.name) && SHOW.spin) o.rotation.y += 0.4 * o.userData.dir; else if (o.name === 'trotor' && SHOW.spin) o.rotation.z += 0.6;
    else if (/^disc/.test(o.name)) o.visible = SHOW.spin; else if (/^blades/.test(o.name)) o.visible = !SHOW.spin;
  });
  renderer.render(scene, camera);
}
(function () {
  renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('c'), antialias: true, forceWebGL: QS.get('gl') === 'webgl2' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa3b4);
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200);
  hemi = new THREE.HemisphereLight(0xc8e0f4, 0x3a3a36, 1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2dc, 1); sun.position.set(-120, 260, 160); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 90, bottom: -50, near: 10, far: 700 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.08; scene.add(sun);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x1c5a82 })); sea.receiveShadow = true; scene.add(sea);
  SHOW.pad = new THREE.Mesh(new THREE.CircleGeometry(13, 48).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: PAL.deck })); SHOW.pad.position.y = 0.01; SHOW.pad.receiveShadow = true; scene.add(SHOW.pad);
  showBuild(); showCamera(); addEventListener('resize', showCamera);
  renderer.init().then(() => { SHOW.ready = true; renderer.setAnimationLoop(showFrame); });
})();
