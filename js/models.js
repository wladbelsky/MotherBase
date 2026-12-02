'use strict';
/* ===== Mesh helpers (CarrierWallpaper's models.js) and the model tree (Danger Close's node / mark / modelDone) ===== */
const MAT_CACHE = {};
function M(color, o) {
  const k = color + '|' + (o ? JSON.stringify(o) : '');
  if (!MAT_CACHE[k]) {
    MAT_CACHE[k] = new THREE.MeshPhongMaterial(Object.assign({ color: color, flatShading: true, shininess: 8, specular: 0x151515 }, o || {}));
    MAT_CACHE[k].userData.shared = true;   // cached: never disposed with a model
  }
  return MAT_CACHE[k];
}
/* Free a removed model's GPU resources (cached materials and the sprite geometry all sprites share are kept) */
function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material && !o.material.userData.shared) o.material.dispose();
  });
}
/* Static meshes are merged: far fewer draw calls in both the shadow and the main pass. Meshes with a cached Phong
   material (M(), deck marks: userData.shared, colour fixed for good) merge by the material's kind — everything but the
   colour (vcKind) — with the colour baked into a vertex colour attribute and drawn with one cached vertex-colour
   material (VC_MATS); any other material merges per material. `dynamic` nodes (moving or toggled parts) stay
   separate; the static meshes inside each of them are merged the same way. So never change the colour of an M()
   material at runtime: it is baked into vertices. */
const _mInv = new THREE.Matrix4(), _mRel = new THREE.Matrix4();
const VC_MATS = {}, VC_KEYS = ['shininess', 'flatShading', 'side', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'];
const vcKind = mt => (mt.userData.shared && !mt.userData.own && mt.isMeshPhongMaterial && !mt.vertexColors && mt.emissive.getHex() === 0 && mt.opacity === 1)
  ? 'vc|' + VC_KEYS.map(k => mt[k]).join('|') + '|' + mt.specular.getHex() : null;
function vcMaterial(kind, mt) {
  if (!VC_MATS[kind]) {
    const o = { vertexColors: true, color: 0xffffff, specular: mt.specular.getHex() };
    for (const k of VC_KEYS) o[k] = mt[k];
    VC_MATS[kind] = new THREE.MeshPhongMaterial(o); VC_MATS[kind].userData.shared = true;
  }
  return VC_MATS[kind];
}
function concatF32(arrs) { let n = 0; for (const a of arrs) n += a.length; const out = new Float32Array(n); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; }
function mergeStatic(root, dynamic) {
  const skip = new Set(dynamic.filter(Boolean)), nested = [], groups = new Map();
  root.updateMatrixWorld(true); _mInv.copy(root.matrixWorld).invert();
  (function walk(o) {
    for (const c of o.children) {
      if (skip.has(c)) { nested.push(c); continue; }
      const mt = c.material;
      if (c.isMesh && !c.children.length && mt && !Array.isArray(mt) && !mt.transparent && !mt.map && c.geometry.attributes.normal) {
        const key = (vcKind(mt) || mt.uuid) + '|' + c.castShadow + '|' + c.receiveShadow;
        (groups.get(key) || groups.set(key, []).get(key)).push(c);
      }
      walk(c);
    }
  })(root);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const kind = vcKind(list[0].material), pos = [], nor = [], col = [];
    for (const m of list) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(_mRel.multiplyMatrices(_mInv, m.matrixWorld));
      pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
      if (kind) { const c = m.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } col.push(a); }
      g.dispose(); m.geometry.dispose(); m.removeFromParent();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(concatF32(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(concatF32(nor), 3));
    if (kind) geo.setAttribute('color', new THREE.BufferAttribute(concatF32(col), 3));
    const mesh = new THREE.Mesh(geo, kind ? vcMaterial(kind, list[0].material) : list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    root.add(mesh);
  }
  for (const d of nested) mergeStatic(d, dynamic);
}
/* A model is a tree of named nodes. node(): static (a place to build in: its meshes are merged and the node folded
   away by modelDone) or dynamic (dyn: kept, because it moves or the code looks it up by name: 'crane', 'radar'…; a
   dynamic node sits on the root or on another dynamic node). mark() keeps a point of the model by name in
   root.userData. */
function node(p, name, x, y, z, dyn) { const g = new THREE.Group(); g.name = name; g.position.set(x || 0, y || 0, z || 0); if (!dyn) g.userData.part = true; p.add(g); return g; }
function mark(root, name, x, y, z) { root.userData[name] = new V3(x, y, z); }
function modelDone(g) {
  const dyn = []; g.traverse(o => { if (o !== g && o.name && !o.userData.part) dyn.push(o); });
  mergeStatic(g, dyn);
  (function fold(o) {   // a static node's leftovers (an unmerged mesh, a dynamic node) go up to its parent where they stood
    for (const c of o.children.slice()) {
      fold(c);
      if (!c.userData.part) continue;
      c.updateMatrix(); for (const k of c.children.slice()) { k.applyMatrix4(c.matrix); o.add(k); }
      o.remove(c);
    }
  })(g);
  return g;
}

const mm = c => (c && c.isMaterial) ? c : M(c);
let TRACK = null;   // while set, every solid mesh made is noted here (the kit measures a building stage with it, platform.js stg)
function shade(m, cast) { m.castShadow = cast !== false; m.receiveShadow = true; if (TRACK) TRACK.push(m); return m; }
function box(p, w, h, d, c, x, y, z) { const m = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm(c))); m.position.set(x, y, z); p.add(m); return m; }
function cyl(p, rt, rb, h, seg, c, x, y, z) { const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mm(c))); m.position.set(x, y, z); p.add(m); return m; }
/* Box whose top face is scaled (tx, tz) and shifted (sx) — sloped walls */
function taper(p, w, h, d, c, x, y, z, tx, tz, sx) {
  const g = new THREE.BoxGeometry(w, h, d), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * tx + (sx || 0)); pos.setZ(i, pos.getZ(i) * tz); }
  g.computeVertexNormals();
  const m = shade(new THREE.Mesh(g, mm(c))); m.position.set(x, y, z); p.add(m); return m;
}
/* Prism from an XZ outline ([[x,z],...]) from y0 with height h */
function prism(p, pts, y0, h, c) {
  const s = new THREE.Shape();
  pts.forEach((q, i) => i ? s.lineTo(q[0], -q[1]) : s.moveTo(q[0], -q[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  const m = shade(new THREE.Mesh(g, mm(c))); p.add(m); return m;
}
/* Pole between two points (seg sides; a pipe when seg is 6 or more) */
const _sa = new V3(), _sb = new V3(), _sd = new V3(), _up = new V3(0, 1, 0);
function strut(p, a, b, r, c, seg) {
  if (Array.isArray(a)) { a = _sa.set(a[0], a[1], a[2]); b = _sb.set(b[0], b[1], b[2]); }
  const d = _sd.subVectors(b, a), L = d.length();
  const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, seg || 4), mm(c)));
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(_up, d.normalize()); p.add(m); return m;
}
/* Flat marking on a deck (drawn over it: polygon offset) */
const DECK_MARK_MATS = {};
function markMat(color) {
  if (!DECK_MARK_MATS[color]) {
    DECK_MARK_MATS[color] = new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: 4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    DECK_MARK_MATS[color].userData.shared = true;
  }
  return DECK_MARK_MATS[color];
}
function deckLine(p, x1, z1, x2, z2, w, color, y) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  const g = new THREE.PlaneGeometry(L, w); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, markMat(color)); m.receiveShadow = true;
  m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.rotation.y = Math.atan2(-dz, dx);
  p.add(m); return m;
}
function deckRing(p, x, z, r0, r1, color, y, seg) {
  const g = new THREE.RingGeometry(r0, r1, seg || 32); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, markMat(color)); m.receiveShadow = true; m.position.set(x, y, z); p.add(m); return m;
}
/* windows: one material per model, its emissive raised at night (updateEnvironment) */
function windowMat() { return new THREE.MeshPhongMaterial({ color: 0x14202c, emissive: 0x000000, shininess: 70, specular: 0x7090b0, flatShading: true }); }

/* ===== Lights as point sprites =====
   WebGPU draws point primitives 1 px wide only, so sized points are instanced sprites: one Sprite per set, `count`
   instances, a PointsNodeMaterial placing each at its own position (size in pixels). */
const NAV_MATS = [];
function pointSprites(pos, col, opts) {   // pos / col: InstancedBufferAttribute (xyz / rgb); opts: PointsNodeMaterial params
  const { instancedBufferAttribute, texture, vec4 } = THREE.TSL;
  const m = new THREE.PointsNodeMaterial(Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, fog: false }, opts));
  m.positionNode = instancedBufferAttribute(pos);
  m.colorNode = texture(opts.map).mul(vec4(instancedBufferAttribute(col), 1));
  const sp = new THREE.Sprite(m); sp.count = pos.count; sp.frustumCulled = false;
  return sp;
}
/* list: [[x, y, z, colour], …] in the parent's frame; blink: { period, duty, phase }; scale: the glow's size in metres;
   o.day: lit by day too (obstruction beacons). Driven by updateLights (main.js): hidden while dark. */
function navLights(parent, list, blink, scale, o) {
  const pos = [], col = [], c = new THREE.Color();
  list.forEach(l => { pos.push(l[0], l[1], l[2]); c.setHex(l[3]); col.push(c.r, c.g, c.b); });
  const pts = pointSprites(new THREE.InstancedBufferAttribute(new Float32Array(pos), 3), new THREE.InstancedBufferAttribute(new Float32Array(col), 3), { size: 8, map: TEX.glow, opacity: 0 });
  pts.material.userData = { obj: pts, scale: scale || 2.4, blink: blink || null, day: !!(o && o.day) };
  NAV_MATS.push(pts.material);
  pts.name = 'lights'; pts.renderOrder = 5;   // named: a dynamic node, kept by modelDone
  parent.add(pts); return pts;
}
