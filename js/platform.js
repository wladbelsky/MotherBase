'use strict';
/* ===== The platform kit: the parts every platform and module is built from =====
   1 unit = 1 m, y = 0 the sea, a platform's centre at its origin, its main deck 2·DECK_HALF square with its top at
   MAIN_Y. Each part builds into the node it is given. While a platform is being built KIT holds its lights (flood /
   red / green lists, made into point sprites by the builder), its flares and its helipads. Module builders: modules.js. */
const PAL = {
  leg: 0xd2a021,
  splash: 0x4a4638,
  steel: 0x6c737b,
  deck: 0x7d838a,
  dark: 0x3b4046,
  white: 0xd6d9d2,
  red: 0xb5412d,
  orange: 0xe2691c,
  green: 0x2c6a52,
  pipe: 0x9ea4aa,
  yellow: 0xdcae1e,
  rust: 0x80503a,
  glass: 0x14202c,
  black: 0x1b1d20,
  olive: 0x59603f,
  sand: 0xb9ae8c,
  blue: 0x2f5f8a,
  teal: 0x2a8f7a
};
const DECK_HALF = 20,
  MAIN_Y = 24,
  CELLAR_Y = 17,
  GRID = 76;
const SIDES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ],
  GATE_W = 3.2,
  AISLE = 4; // a platform's sides (+x, −x, +z, −z); the gangway's gate; the walkways' width
/* lifeboat stations along a side, clear of the gangway that may land in its middle */
const BOAT_Z = [6.8, 15.2, -6.8, -15.2];
const KIT = {
  root: null,
  drop: null,
  flood: [],
  red: [],
  green: [],
  flares: [],
  pads: [],
  seed: 1,
  n: 0,
  upto: Infinity,
  work: null,
  boxes: null,
  deck: false,
  bare: new Set()
};
/* The kit's own random numbers (mulberry32): a platform is seeded by its cell and every building stage by its
   number, so a platform looks the same every time it is rebuilt — at each stage of its building, after a reload. */
let K_RNG = 1;
function kseed(n) {
  K_RNG = n | 0 || 1;
}
function krand(a, b) {
  let s = (K_RNG = (K_RNG + 0x6d2b79f5) | 0);
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a);
}
const krandi = (a, b) => Math.floor(krand(a, b + 1)),
  kpick = arr => arr[Math.floor(krand(0, arr.length))];
/* A building stage: the builders wrap each thing that goes up as one step — the jacket, a deck, a building — in
   stg(() => { … }), in the order they are built. KIT.upto = k builds stages 0..k only (a platform under
   construction; KIT.work is then the box of stage k, for its scaffolding); KIT.boxes collects every stage's box. */
const _stgBox = new THREE.Box3();
function stg(fn, bare) {
  // bare: a part that hangs out over the sea or is a frame itself (a helideck, a crane, a flare boom): no scaffolding
  const k = KIT.n++;
  kseed(KIT.seed + k * 7919);
  if (bare) KIT.bare.add(k);
  if (k > KIT.upto) return;
  const want = k === KIT.upto || KIT.boxes;
  if (want) TRACK = [];
  fn();
  if (!want) return;
  const made = TRACK;
  TRACK = null;
  if (!made.length) return;
  const b = new THREE.Box3();
  KIT.root.updateMatrixWorld(true);
  for (const m of made) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    b.union(_stgBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
  }
  if (k === KIT.upto) KIT.work = b;
  if (KIT.boxes) KIT.boxes.push({ k, box: b });
}
/* a lamp with something to hold it: on a post standing on y0 (h up), or hung h under a deck above */
/* A cargo deck: a ledge off the main deck's -z edge, open to the sky, where a helicopter sets a slung load down
   (KIT.drop → P.drop: HELIS reads it). x its middle along the edge; w wide, dz out. */
function cargoDeck(p, x, w, dz) {
  w = w || 9.5;
  dz = dz || 7.5;
  const Y = MAIN_Y,
    z0 = -DECK_HALF,
    z = z0 - dz / 2,
    a = x - w / 2,
    b = x + w / 2,
    o = z0 - dz;
  deckSlab(p, w, dz, Y, PAL.deck, x, z);
  box(p, w + 0.3, 0.5, 0.3, PAL.yellow, x, Y - 0.25, o - 0.05);
  for (const e of [a, b]) {
    box(p, 0.3, 0.5, dz, PAL.yellow, e, Y - 0.25, z);
    strut(p, [e, Y - 0.4, o + 0.4], [e, CELLAR_Y + 0.5, z0 + 0.3], 0.16, PAL.leg);
    strut(p, [e, Y - 0.4, z], [e, CELLAR_Y + 0.5, z0 + 0.3], 0.1, PAL.leg);
  }
  strut(p, [a, Y - 0.5, o + 0.4], [b, Y - 0.5, o + 0.4], 0.12, PAL.leg);
  railing(
    p,
    [
      [a, z0 - 0.4],
      [a, o],
      [b, o],
      [b, z0 - 0.4]
    ],
    Y
  );
  const m = 1.1,
    y = Y + 0.03; // the landing box: a yellow frame with a cross
  deckLine(p, a + m, z0 - m, b - m, z0 - m, 0.22, PAL.yellow, y);
  deckLine(p, a + m, o + m, b - m, o + m, 0.22, PAL.yellow, y);
  deckLine(p, a + m, z0 - m, a + m, o + m, 0.22, PAL.yellow, y);
  deckLine(p, b - m, z0 - m, b - m, o + m, 0.22, PAL.yellow, y);
  deckLine(p, a + m, z0 - m, b - m, o + m, 0.16, PAL.yellow, y);
  deckLine(p, a + m, o + m, b - m, z0 - m, 0.16, PAL.yellow, y);
  lampPost(p, a + 0.3, Y, o + 0.3, 3.2);
  lampPost(p, b - 0.3, Y, o + 0.3, 3.2);
  KIT.drop = { x, y: Y, z };
}
/* What a platform's lamps light (called just before it is merged): for each, the floor under it — a ray straight down
   to the first thing that faces up — which gives LAMP.list for the vertices' baked light, and a pool of light on that
   floor: a flat additive quad, wider and fainter the higher the lamp hangs. One mesh a platform, one material for all
   (POOL_MAT: its opacity is the night, `updateEnvironment`). */
const POOL_MAT = new THREE.MeshBasicMaterial({
  map: TEX.soft,
  color: 0xffd9a0,
  vertexColors: true,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2
});
POOL_MAT.userData.shared = true;
const _lray = new THREE.Raycaster(),
  _ldn = new V3(0, -1, 0),
  _lo = new V3(),
  _lfn = new V3();
const POOLS = new Map(); // what lampPools found, by model (key, level, seed, stage): a scheme changes colours only, so a repaint casts no ray again
function poolMesh(c) {
  if (!c.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(c.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(c.col, 3));
  const mesh = new THREE.Mesh(geo, POOL_MAT);
  mesh.name = 'pools';
  mesh.renderOrder = 2;
  return mesh;
}
function lampPools(g, lamps, id) {
  const hit = id && POOLS.get(id);
  if (hit) return { list: hit.list, mesh: poolMesh(hit) };
  g.updateMatrixWorld(true);
  const list = [],
    pools = [],
    pos = [],
    uv = [],
    col = [],
    solid = [];
  g.traverse(o => {
    if (o.isMesh && !o.isSprite && o.material && !o.material.transparent) solid.push(o);
  }); // meshes only: a sprite cannot be asked without a camera
  for (const [x, y, z] of lamps) {
    _lray.set(_lo.set(x, y - 0.25, z), _ldn);
    _lray.far = 16;
    let fy = null;
    for (const h of _lray.intersectObjects(solid, false)) {
      if (!h.face) continue;
      if (_lfn.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.5) {
        fy = h.point.y;
        break;
      }
    }
    list.push([x, y, z, fy == null ? y - 14 : fy]);
    if (fy == null || pools.some(q => Math.abs(q[1] - fy) < 0.6 && Math.hypot(q[0] - x, q[2] - z) < 2.5)) continue; // nothing under it (the sea), or a pool is there already (lamps one over another up a tower)
    const up = y - fy,
      r = clamp(3 + up * 1.1, 4, 12),
      a = clamp(1.05 - up / 20, 0.4, 1),
      Y = fy + 0.07;
    pools.push([x, fy, z]);
    const quad = (x0, z0, x1, z1) => {
      if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
      for (const [px, pz] of [
        [x0, z0],
        [x0, z1],
        [x1, z1],
        [x0, z0],
        [x1, z1],
        [x1, z0]
      ]) {
        pos.push(px, Y, pz);
        uv.push((px - x + r) / (2 * r), (pz - z + r) / (2 * r));
        col.push(a, a, a);
      }
    };
    // a pool ends where its floor does (it hung in the air past a deck's edge): the two decks are squares, cut to exactly; any other floor
    // (a roof, a helideck, a pier) is asked cell by cell with rays
    if (Math.abs(fy - MAIN_Y) < 0.3 || Math.abs(fy - CELLAR_Y) < 0.3) {
      const H = DECK_HALF;
      if (Math.abs(x) <= H && Math.abs(z) <= H) {
        quad(Math.max(x - r, -H), Math.max(z - r, -H), Math.min(x + r, H), Math.min(z + r, H));
        continue;
      }
    }
    const G = 5,
      on = [];
    for (let k = 0; k <= G; k++)
      for (let q = 0; q <= G; q++) {
        _lray.set(_lo.set(x - r + (2 * r * q) / G, fy + 0.6, z - r + (2 * r * k) / G), _ldn);
        _lray.far = 1.2;
        on.push(_lray.intersectObjects(solid, false).some(h => Math.abs(h.point.y - fy) < 0.25));
      }
    for (let k = 0; k < G; k++)
      for (let q = 0; q < G; q++)
        if (
          on[k * (G + 1) + q] &&
          on[k * (G + 1) + q + 1] &&
          on[(k + 1) * (G + 1) + q] &&
          on[(k + 1) * (G + 1) + q + 1]
        )
          quad(
            x - r + (2 * r * q) / G,
            z - r + (2 * r * k) / G,
            x - r + (2 * r * (q + 1)) / G,
            z - r + (2 * r * (k + 1)) / G
          );
  }
  const c = { list, pos: new Float32Array(pos), uv: new Float32Array(uv), col: new Float32Array(col) }; // the arrays are shared by every mesh made of them: never written again
  if (id) {
    if (POOLS.size > 400) POOLS.clear();
    POOLS.set(id, c);
  }
  return { list, mesh: poolMesh(c) };
}
function lampPost(p, x, y0, z, h) {
  cyl(p, 0.09, 0.12, h, 6, PAL.steel, x, y0 + h / 2, z);
  box(p, 0.55, 0.22, 0.55, PAL.dark, x, y0 + h + 0.05, z);
  flood(x, y0 + h - 0.2, z);
}
function lampHung(p, x, y, z, h) {
  cyl(p, 0.06, 0.06, h, 6, PAL.steel, x, y + h / 2, z);
  box(p, 0.5, 0.2, 0.5, PAL.dark, x, y + 0.05, z);
  flood(x, y - 0.2, z);
}
const flood = (x, y, z) => KIT.flood.push([x, y, z, 0xffdfae]),
  redLight = (x, y, z) => KIT.red.push([x, y, z, 0xff3020]);

/* Lit windows: one material for every building (its emissive follows the dusk, updateEnvironment). Shared, but never
   baked into vertex colours (userData.own). */
const WIN_LIT = new THREE.MeshPhongMaterial({
  color: 0x14202c,
  emissive: 0x000000,
  shininess: 70,
  specular: 0x7090b0,
  flatShading: true
});
WIN_LIT.userData = { shared: true, own: true };
const WIN_DARK = () => M(PAL.glass, { shininess: 70, specular: 0x7090b0 });

/* a horizontal cylinder along x (ax 0) or z (ax 2) */
function hcyl(p, r, L, c, x, y, z, ax, seg) {
  const m = cyl(p, r, r, L, seg || 10, c, x, y, z);
  if (ax === 2) m.rotation.x = Math.PI / 2;
  else m.rotation.z = Math.PI / 2;
  return m;
}
function ball(p, r, c, x, y, z) {
  const m = shade(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mm(c)));
  m.position.set(x, y, z);
  p.add(m);
  return m;
}

/* A pipe along a polyline [[x, y, z], …] with a joint at every bend: it starts and ends at something */
function pipeRun(p, pts, r, c) {
  for (let i = 0; i + 1 < pts.length; i++) {
    strut(p, pts[i], pts[i + 1], r, c, 6);
    if (i) ball(p, r * 1.25, c, pts[i][0], pts[i][1], pts[i][2]);
  }
}
/* A square truss from a to b ([x, y, z]), w0 wide at a and w1 at b, n bays; chords of radius r */
const _lx = new V3(1, 0, 0),
  LAT_C = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1]
  ];
function lattice(p, a, b, w0, w1, c, n, r) {
  const d = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    L = d.length();
  const g = node(p, 'truss', a[0], a[1], a[2]);
  g.quaternion.setFromUnitVectors(_lx, d.normalize());
  const at = (t, k) => {
    const w = lerp(w0, w1, t) / 2;
    return [t * L, LAT_C[k][0] * w, LAT_C[k][1] * w];
  };
  for (let k = 0; k < 4; k++) strut(g, at(0, k), at(1, k), r, c);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++) {
      const t0 = i / n,
        t1 = (i + 1) / n,
        k1 = (k + 1) % 4;
      strut(g, (i + k) % 2 ? at(t0, k) : at(t0, k1), (i + k) % 2 ? at(t1, k1) : at(t1, k), r * 0.6, c);
      strut(g, at(t1, k), at(t1, k1), r * 0.6, c);
    }
  return g;
}

/* The jacket: four legs with their bracing, from under the sea to yTop. Leaves root.userData.legs for the foam. */
function jacket(root, p, half, yTop) {
  const legs = [];
  for (const [sx, sz] of LAT_C) {
    const x = sx * half,
      z = sz * half;
    cyl(p, 1.5, 1.7, yTop + 16, 12, PAL.leg, x, (yTop - 16) / 2, z);
    cyl(p, 1.78, 1.86, 20, 12, PAL.splash, x, -7, z); // the splash zone, dark with growth
    cyl(p, 1.95, 1.95, 0.5, 12, PAL.dark, x, yTop - 0.6, z); // the collar under the deck
    legs.push([x, z, 1.9]);
  }
  const y0 = 6,
    y1 = yTop - 3.5;
  for (let k = 0; k < 4; k++) {
    const a = LAT_C[k],
      b = LAT_C[(k + 1) % 4],
      ax = a[0] * half,
      az = a[1] * half,
      bx = b[0] * half,
      bz = b[1] * half;
    for (const y of [y0, y1]) strut(p, [ax, y, az], [bx, y, bz], 0.5, PAL.leg, 8);
    strut(p, [ax, y0, az], [bx, y1, bz], 0.36, PAL.leg, 8);
    strut(p, [bx, y0, bz], [ax, y1, az], 0.36, PAL.leg, 8);
    strut(p, [ax, -14, az], [bx, y0, bz], 0.36, PAL.splash, 8);
    strut(p, [bx, -14, bz], [ax, y0, az], 0.36, PAL.splash, 8);
  }
  root.userData.legs = legs;
}

/* A deck: the plate with its top at y, an edge beam and the girders under it */
function deckSlab(p, w, d, y, c, x, z) {
  x = x || 0;
  z = z || 0;
  box(p, w, 0.4, d, c || PAL.deck, x, y - 0.2, z);
  box(p, w + 0.3, 1.3, 0.5, PAL.dark, x, y - 0.85, z + d / 2);
  box(p, w + 0.3, 1.3, 0.5, PAL.dark, x, y - 0.85, z - d / 2);
  box(p, 0.5, 1.3, d + 0.3, PAL.dark, x + w / 2, y - 0.85, z);
  box(p, 0.5, 1.3, d + 0.3, PAL.dark, x - w / 2, y - 0.85, z);
  for (let i = 1; i < 5; i++) box(p, w, 1.0, 0.4, PAL.steel, x, y - 0.9, z - d / 2 + (i * d) / 5);
  for (let i = 1; i < 3; i++) box(p, 0.4, 0.8, d, PAL.steel, x - w / 2 + (i * w) / 3, y - 0.8, z);
}
/* A handrail along a polyline [[x, z], …] at deck level y */
function railing(p, pts, y, c) {
  c = c || PAL.yellow;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, z1] = pts[i],
      [x2, z2] = pts[i + 1],
      L = Math.hypot(x2 - x1, z2 - z1),
      n = Math.max(1, Math.round(L / 2.5));
    for (let k = 0; k <= n; k++) {
      const x = lerp(x1, x2, k / n),
        z = lerp(z1, z2, k / n);
      strut(p, [x, y, z], [x, y + 1.15, z], 0.07, c);
    }
    strut(p, [x1, y + 1.15, z1], [x2, y + 1.15, z2], 0.075, c);
    strut(p, [x1, y + 0.6, z1], [x2, y + 0.6, z2], 0.055, c);
  }
}
const rect = (x, z, w, d) => [
  [x - w / 2, z - d / 2],
  [x + w / 2, z - d / 2],
  [x + w / 2, z + d / 2],
  [x - w / 2, z + d / 2],
  [x - w / 2, z - d / 2]
];
/* A stair flight from (x, y0, z0) up to (x, y1, z1), w wide */
function stairs(p, x, y0, z0, y1, z1, w) {
  const dz = z1 - z0,
    dy = y1 - y0,
    L = Math.hypot(dz, dy),
    m = box(p, w, 0.18, L, PAL.steel, x, (y0 + y1) / 2, (z0 + z1) / 2);
  m.rotation.x = -Math.atan2(dy, dz);
  for (const s of [-1, 1]) strut(p, [x + (s * w) / 2, y0 + 1, z0], [x + (s * w) / 2, y1 + 1, z1], 0.06, PAL.yellow);
}

/* A building: floors of windows (some dark), a door on +z, a roof edge. Its roof is at y + h. c: the wall colour. */
function block(p, x, y, z, w, h, d, floors, c) {
  box(p, w, h, d, c || PAL.white, x, y + h / 2, z);
  box(p, w + 0.5, 0.35, d + 0.5, PAL.steel, x, y + h + 0.17, z);
  const fh = h / floors,
    dark = WIN_DARK();
  for (let f = 0; f < floors; f++) {
    const wy = y + f * fh + fh * 0.58;
    for (const s of [-1, 1]) {
      for (let i = 0, n = Math.floor(w / 2.2); i < n; i++)
        box(
          p,
          1.3,
          1.0,
          0.12,
          krand(0, 1) < 0.72 ? WIN_LIT : dark,
          x - w / 2 + ((i + 0.5) * w) / n,
          wy,
          z + s * (d / 2 + 0.03)
        );
      for (let i = 0, n = Math.floor(d / 2.2); i < n; i++)
        box(
          p,
          0.12,
          1.0,
          1.3,
          krand(0, 1) < 0.72 ? WIN_LIT : dark,
          x + s * (w / 2 + 0.03),
          wy,
          z - d / 2 + ((i + 0.5) * d) / n
        );
    }
    box(p, w + 0.16, 0.14, d + 0.16, PAL.steel, x, y + f * fh, z); // the floor's belt
  }
  box(p, 1.1, 2.1, 0.14, PAL.red, x + w / 4, y + 1.05, z + d / 2 + 0.03); // door
  return y + h + 0.35;
}
/* plant on a roof at (x, y, z): air handling, a vent, an exhaust */
function roofPlant(p, x, y, z) {
  box(p, 2.6, 1.3, 2.0, PAL.steel, x, y + 0.65, z);
  box(p, 1.6, 1.0, 1.6, PAL.steel, x - 0.2, y + 0.5, z - 3);
  cyl(p, 0.5, 0.5, 2.6, 8, PAL.dark, x + 1.2, y + 1.3, z - 5.5);
}
/* a control cab on a column: glass all round */
function tower(p, x, y, z, h, w) {
  w = w || 5;
  box(p, w * 0.6, h, w * 0.6, PAL.white, x, y + h / 2, z);
  box(p, w + 0.6, 0.3, w + 0.6, PAL.steel, x, y + h + 0.15, z);
  box(p, w, 2.2, w, WIN_LIT, x, y + h + 1.4, z);
  box(p, w + 0.8, 0.35, w + 0.8, PAL.steel, x, y + h + 2.7, z);
  strut(p, [x, y + h + 2.8, z], [x, y + h + 6, z], 0.06, PAL.dark);
  redLight(x, y + h + 6.2, z);
}

/* A raised helideck: an octagon r wide with its top at y, markings, a safety net, trusses down to the feet in sup */
function helideck(p, x, y, z, r, sup) {
  const d = cyl(p, r, r, 0.45, 8, PAL.green, x, y - 0.22, z);
  d.rotation.y = Math.PI / 8;
  const net = cyl(p, r + 1.5, r + 1.5, 0.08, 8, PAL.dark, x, y - 0.55, z);
  net.rotation.y = Math.PI / 8;
  padMarks(p, x, y + 0.02, z, r, true);
  for (const s of sup) {
    // each: [x, y, z] of a foot on the structure
    strut(p, [x + (s[0] - x) * 0.25, y - 0.5, z + (s[2] - z) * 0.25], s, 0.3, PAL.steel, 6);
    strut(p, [x, y - 0.5, z], s, 0.24, PAL.steel, 6);
  }
}
/* a helipad's paint and perimeter lights at deck level y (a raised deck: oct; on a deck: a green disc under it) */
function padMarks(p, x, y, z, r, oct) {
  const g = node(p, 'marks', x, y, z);
  if (!oct) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), markMat(PAL.green));
    m.receiveShadow = true;
    g.add(m);
  }
  deckRing(g, 0, 0, r * 0.62, r * 0.7, 0xe8e8e0, 0.01, 40);
  if (oct) deckRing(g, 0, 0, r * 0.9, r * 0.94, 0xe8e8e0, 0.01, 8).rotation.y = Math.PI / 8;
  else deckRing(g, 0, 0, r * 0.95, r, 0xe8e8e0, 0.01, 40);
  const hw = r * 0.2,
    hh = r * 0.3;
  deckLine(g, -hw, -hh, -hw, hh, 0.7, 0xe2b024, 0.02);
  deckLine(g, hw, -hh, hw, hh, 0.7, 0xe2b024, 0.02);
  deckLine(g, -hw, 0, hw, 0, 0.7, 0xe2b024, 0.02);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    KIT.green.push([x + Math.cos(a) * r * 0.96, y + 0.25, z + Math.sin(a) * r * 0.96, 0x60ff90]);
  }
  KIT.pads.push({ x, y, z, r });
}
/* a cross painted flat at height y (medical: green) */
function crossMark(p, x, y, z, s, c) {
  deckLine(p, x - s, z, x + s, z, s * 0.62, c, y);
  deckLine(p, x, z - s, x, z + s, s * 0.62, c, y);
}

/* A pedestal crane. The pedestal is static; the node 'crane' (dynamic) slews: cab, A-frame, boom, hook. */
function crane(root, x, y, z, len, c) {
  c = c || PAL.orange;
  const ph = 5 + len * 0.08;
  cyl(node(root, 'pedestal', x, y, z), 1.3, 1.6, ph, 10, PAL.white, 0, ph / 2, 0);
  const g = node(root, 'crane', x, y + ph, z, true),
    el = 38 * DEG,
    tx = Math.cos(el) * len,
    ty = 2.2 + Math.sin(el) * len;
  cyl(g, 1.9, 1.9, 0.6, 12, PAL.dark, 0, 0.3, 0);
  box(g, 4.2, 2.8, 3.2, c, -0.6, 2.0, 0);
  box(g, 1.6, 1.5, 1.4, PAL.glass, 1.9, 2.2, 1.0);
  box(g, 2.2, 2.2, 2.6, PAL.dark, -3.4, 1.8, 0); // counterweight
  strut(g, [-1.6, 3.4, 1.0], [-0.4, 9.5, 0], 0.16, c);
  strut(g, [-1.6, 3.4, -1.0], [-0.4, 9.5, 0], 0.16, c);
  strut(g, [1.2, 3.4, 0], [-0.4, 9.5, 0], 0.16, c);
  lattice(g, [1.4, 2.2, 0], [tx, ty, 0], 1.7, 0.7, c, 9, 0.11);
  strut(g, [-0.4, 9.5, 0], [tx - 1, ty + 0.3, 0], 0.05, PAL.black); // pendant
  const drop = Math.min(ty - 3, 14);
  strut(g, [tx, ty, 0], [tx, ty - drop, 0], 0.045, PAL.black); // hoist line
  box(g, 0.7, 1.1, 0.5, PAL.yellow, tx, ty - drop - 0.5, 0);
  navLights(g, [[tx, ty + 0.6, 0, 0xff3020]], null, 2.2, { day: true });
  g.rotation.y = krand(-0.5, 1.9);
  return g;
}
/* A gantry crane spanning `span` along x, running `len` along z, h high */
function gantry(p, x, y, z, span, len, h) {
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      strut(
        p,
        [x + (s * span) / 2, y, z + (e * len) / 2],
        [x + (s * span) / 2, y + h, z + (e * len) / 2],
        0.25,
        PAL.yellow
      );
    }
    box(p, 0.5, 0.6, len + 1, PAL.yellow, x + (s * span) / 2, y + h, z);
    strut(p, [x + (s * span) / 2, y, z - len / 2], [x + (s * span) / 2, y + h, z], 0.14, PAL.yellow);
    strut(p, [x + (s * span) / 2, y, z + len / 2], [x + (s * span) / 2, y + h, z], 0.14, PAL.yellow);
  }
  const bz = z + len * 0.18;
  box(p, span + 1.4, 1.2, 1.4, PAL.orange, x, y + h + 0.9, bz);
  box(p, 1.6, 1.0, 1.6, PAL.dark, x - span * 0.15, y + h + 0.3, bz);
  strut(p, [x - span * 0.15, y + h, bz], [x - span * 0.15, y + h * 0.45, bz], 0.05, PAL.black);
  box(p, 0.6, 0.8, 0.5, PAL.yellow, x - span * 0.15, y + h * 0.42, bz);
}

/* A drilling derrick on its drill floor: base w wide at (x, y, z), h tall. Conductors run down into the sea. */
function derrick(p, x, y, z, w, h, side) {
  // side: where the driller's cabin stands (−1: −x, the default), the pipe rack opposite
  side = side || -1;
  box(p, w + 2, 3.2, w + 2, PAL.steel, x, y + 1.6, z);
  box(p, w + 2.6, 0.3, w + 2.6, PAL.dark, x, y + 3.35, z);
  railing(p, rect(x, z, w + 2.4, w + 2.4), y + 3.5);
  lattice(p, [x, y + 3.5, z], [x, y + 3.5 + h, z], w, 2.2, PAL.red, Math.round(h / 4), 0.17);
  box(p, 3.4, 0.3, 3.4, PAL.dark, x, y + 3.5 + h, z);
  box(p, 2.0, 1.6, 2.0, PAL.steel, x, y + 4.4 + h, z); // crown block
  box(p, 3.0, 0.25, 3.0, PAL.dark, x + 0.4, y + 3.5 + h * 0.62, z); // monkey board
  /* the hoist (the user, 2026-12-03: the gear in the derrick that rides up and down): the travelling block and top drive on
     their line from the crown, the pipe they turn going down through the drill floor. Dynamic: `hoist` at the crown, its
     `hline` stretched and its `hblock` moved by updatePlatform between `lo` and `hi` under the crown. */
  {
    const top = y + 3.5 + h,
      hn = node(p, 'hoist', x, top, z, true),
      lo = top - (y + 6.6),
      hi = top - (y + 3.5 + h * 0.56);
    hn.userData.lo = lo;
    hn.userData.hi = hi;
    const ln = node(hn, 'hline', 0, 0, 0, true);
    cyl(ln, 0.07, 0.07, 1, 6, PAL.black, -0.28, -0.5, 0);
    cyl(ln, 0.07, 0.07, 1, 6, PAL.black, 0.28, -0.5, 0);
    ln.scale.y = lo;
    const bn = node(hn, 'hblock', 0, -lo, 0, true);
    box(bn, 1.3, 1.5, 1.0, PAL.yellow, 0, 0.75, 0);
    box(bn, 0.9, 0.5, 0.8, PAL.dark, 0, -0.25, 0);
    box(bn, 1.1, 1.9, 1.1, PAL.orange, 0, -1.45, 0); // the block, its hook, the top drive
    box(bn, 2.6, 0.18, 0.3, PAL.dark, 0, -1.2, 0.5);
    cyl(bn, 0.17, 0.17, lo - hi + 4, 8, PAL.rust, 0, -2.4 - (lo - hi + 4) / 2, 0);
  } // its guide beam; the pipe (long enough to stay in the floor at the top of the stroke)
  box(p, 4.0, 2.6, 3.0, PAL.white, x + side * (w / 2 + 2.6), y + 1.3, z + 1.5); // driller's cabin
  for (let i = 0; i < 6; i++)
    cyl(p, 0.34, 0.34, y + 14, 8, PAL.rust, x - 1.2 + (i % 3) * 1.2, (y - 14) / 2, z - 0.6 + Math.floor(i / 3) * 1.2);
  for (let i = 0; i < 7; i++)
    hcyl(p, 0.11, w + 1.2, PAL.rust, x - side * (w / 2 + 2.2), y + 0.3 + (i % 2) * 0.22, z - 2.4 + i * 0.3, 2, 6); // pipe on the rack
  redLight(x, y + 5.7 + h, z);
  flood(x, y + 3.5 + h * 0.4, z);
  flood(x, y + 3.5 + h * 0.75, z);
  flood(x - w / 2, y + 4.2, z + w / 2);
}

/* The flare: a truss leaning out from (x, y, z) along (dx, dz) — from a corner along the diagonal, so it never
   reaches over a neighbouring platform or a gangway, len long, a gas line on it; k: the flame's size */
function flareBoom(p, x, y, z, dx, dz, len, k) {
  const el = 34 * DEG,
    q = (Math.cos(el) * len) / Math.hypot(dx, dz),
    tip = [x + dx * q, y + Math.sin(el) * len, z + dz * q];
  // its footing: a plinth on the deck's corner, a knee brace from under the deck, two stays back to the deck edges
  const h = Math.hypot(dx, dz),
    ux = dx / h,
    uz = dz / h,
    at = t => [x + (tip[0] - x) * t, y + (tip[1] - y) * t, z + (tip[2] - z) * t];
  box(p, 4.2, 3.4, 4.2, PAL.steel, x - ux * 1.2, y + 0.2, z - uz * 1.2).rotation.y = -Math.atan2(uz, ux);
  box(p, 4.8, 0.3, 4.8, PAL.dark, x - ux * 1.2, y + 2.0, z - uz * 1.2).rotation.y = -Math.atan2(uz, ux);
  strut(p, [x - ux * 2.5, y - 6.2, z - uz * 2.5], at(0.3), 0.3, PAL.red, 6);
  for (const s of [-1, 1])
    strut(p, [x - ux * 3 - uz * s * 4.6, y + 1.2, z - uz * 3 + ux * s * 4.6], at(0.45), 0.16, PAL.red, 6);
  const g = lattice(p, [x, y, z], tip, 2.6, 1.0, PAL.red, Math.round(len / 3.6), 0.13);
  hcyl(g, 0.2, len + 1.5, PAL.pipe, len / 2 + 0.75, 0, 0, 0, 6);
  cyl(g, 0.34, 0.26, 1.2, 8, PAL.dark, len + 1.4, 0, 0).rotation.z = Math.PI / 2;
  const dir = new V3(tip[0] - x, tip[1] - y, tip[2] - z).normalize();
  KIT.flares.push({ p: new V3(x, y, z).addScaledVector(dir, len + 2.2), dir, k: k || 1 });
}
/* a vertical stack r wide, h tall, banded; flame: its size (a small flare) or 0 */
function stack(p, x, y, z, r, h, flame) {
  cyl(p, r, r * 1.25, h, 10, PAL.dark, x, y + h / 2, z);
  for (let i = 0; i < 2; i++)
    cyl(p, r * 1.04, r * 1.07, h * 0.1, 10, i ? PAL.white : PAL.red, x, y + h * (0.78 + i * 0.12), z);
  redLight(x + r, y + h, z);
  if (flame) KIT.flares.push({ p: new V3(x, y + h + 0.4, z), dir: new V3(0, 1, 0), k: flame });
}

/* The comms mast: a truss with dishes; the node 'radar' (dynamic) turns */
function mast(root, p, x, y, z, h) {
  lattice(
    p,
    [x, y, z],
    [x, y + h, z],
    1.2 + h * 0.035,
    0.6,
    PAL.white,
    Math.max(4, Math.round(h / 3)),
    0.07 + h * 0.001
  );
  for (const [a, yy, r] of [
    [0.6, 0.45, 0.9],
    [2.6, 0.62, 0.7],
    [4.4, 0.78, 0.55]
  ]) {
    const d = cyl(p, r, r * 0.3, 0.3, 10, PAL.white, x + Math.cos(a) * 0.9, y + h * yy, z + Math.sin(a) * 0.9);
    d.rotation.z = Math.PI / 2;
    d.rotation.y = -a;
  }
  strut(p, [x, y + h, z], [x, y + h + 3, z], 0.05, PAL.dark);
  radar(root, x, y + h + 0.5, z, 3.0);
  redLight(x, y + h + 3.2, z);
  if (h > 24) redLight(x, y + h * 0.5, z);
}
function radar(root, x, y, z, w) {
  const r = node(root, 'radar', x, y, z, true);
  cyl(r, 0.25, 0.25, 0.5, 6, PAL.dark, 0, 0, 0);
  box(r, w, w * 0.17, w * 0.1, PAL.white, 0, 0.5, 0);
  r.rotation.y = krand(0, TAU);
}
function radome(p, x, y, z, r) {
  cyl(p, r * 0.7, r * 0.8, r * 0.5, 12, PAL.steel, x, y + r * 0.25, z);
  ball(p, r, PAL.white, x, y + r * 1.15, z);
}
/* a steerable dish r wide on a pedestal; the node 'dish' (dynamic) pans */
function dishBig(root, x, y, z, r) {
  const s = node(root, 'dishbase', x, y, z);
  cyl(s, r * 0.3, r * 0.42, r * 0.9, 10, PAL.white, 0, r * 0.45, 0);
  const d = node(root, 'dish', x, y + r * 0.9, z, true);
  box(d, r * 0.5, r * 0.5, r * 0.5, PAL.steel, 0, r * 0.25, 0);
  const t = node(d, 'bowl', 0, r * 0.75, 0);
  t.rotation.z = -0.9;
  cyl(t, r, r * 0.22, r * 0.36, 16, PAL.white, 0, r * 0.18, 0);
  strut(t, [0, 0.1, 0], [0, r * 0.9, 0], 0.07, PAL.dark);
  box(t, 0.5, 0.5, 0.5, PAL.dark, 0, r * 0.9, 0);
  d.rotation.y = krand(0, TAU);
}

/* A free-fall lifeboat in its cradle, outboard of a deck edge (side: -1 / 1 along x) */
function lifeboat(p, x, y, z, side) {
  hcyl(p, 1.25, 6.2, PAL.orange, x, y, z, 2, 10);
  const n = cyl(p, 0.2, 1.25, 1.5, 10, PAL.orange, x, y, z + 3.85);
  n.rotation.x = Math.PI / 2;
  const s = cyl(p, 0.7, 1.25, 0.9, 10, PAL.orange, x, y, z - 3.55);
  s.rotation.x = -Math.PI / 2;
  box(p, 1.5, 0.7, 1.9, PAL.orange, x, y + 1.3, z - 1.6);
  box(p, 1.52, 0.3, 1.2, PAL.glass, x, y + 1.42, z - 1.4);
  for (const dz of [-2.2, 2.2]) {
    strut(p, [x - side * 2.2, y + 2.8, z + dz], [x, y + 2.8, z + dz], 0.14, PAL.steel);
    strut(p, [x, y + 2.8, z + dz], [x, y + 1.2, z + dz], 0.05, PAL.black);
    strut(p, [x - side * 2.2, y - 1.4, z + dz], [x - side * 2.2, y + 2.8, z + dz], 0.14, PAL.steel);
  }
}
function container(p, x, y, z, rot, c, len) {
  const g = node(p, 'box', x, y, z);
  g.rotation.y = rot || 0;
  len = len || 6.1;
  box(g, len, 2.6, 2.44, c, 0, 1.3, 0);
  box(g, 0.08, 2.4, 2.2, PAL.dark, len / 2 + 0.02, 1.3, 0);
  for (let i = 1; i < 6; i++) box(g, 0.1, 2.5, 2.5, c, -len / 2 + (i * len) / 6, 1.3, 0);
}
const BOX_COLS = [0x2f5f8a, 0xa8482e, 0x4c7a4a, 0xc9c4b4, 0x8a8f96, 0xb98a2c];
/* a stack of containers: nx along x, nz rows, up to nh high (ragged) */
function stackYard(p, x, y, z, nx, nz, nh) {
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++)
      for (let h = 0, n = krandi(Math.max(1, nh - 1), nh); h < n; h++)
        container(
          p,
          x + (i - (nx - 1) / 2) * 6.5,
          y + h * 2.6,
          z + (k - (nz - 1) / 2) * 2.8,
          krand(-0.02, 0.02),
          kpick(BOX_COLS)
        );
}
/* a yard whose stacks come and go with the stock (the user, 2026-12-03: a full deck over an empty store looked odd):
   each stack is a dynamic node 'stock' on the root; main.js shows as many as the store is full */
function stockYard(root, x, y, z, nx, nz, nh) {
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      const n = node(root, 'stock', x + (i - (nx - 1) / 2) * 6.5, y, z + (k - (nz - 1) / 2) * 2.8, true);
      for (let h = 0, m = krandi(Math.max(1, nh - 1), nh); h < m; h++)
        container(n, 0, h * 2.6, 0, krand(-0.02, 0.02), kpick(BOX_COLS));
    }
}
/* A vessel lying on saddles along z (ax 2) or x */
function vessel(p, x, y, z, r, L, c, ax) {
  const g = node(p, 'vessel', x, y, z);
  if (ax === 0) g.rotation.y = Math.PI / 2;
  hcyl(g, r, L, c, 0, r + 0.5, 0, 2, 12);
  for (const s of [-1, 1]) {
    const e = cyl(g, r * 0.55, r, r * 0.5, 12, c, 0, r + 0.5, s * (L / 2 + r * 0.25));
    e.rotation.x = (s * Math.PI) / 2;
    box(g, r * 1.7, 0.6, 0.5, PAL.dark, 0, 0.3, s * L * 0.3);
  }
}
/* a storage tank standing on the deck */
function tankV(p, x, y, z, r, h, c) {
  cyl(p, r, r, h, 18, c || PAL.white, x, y + h / 2, z);
  cyl(p, r * 0.12, r, r * 0.2, 18, c || PAL.white, x, y + h + r * 0.1, z);
  cyl(p, r + 0.12, r + 0.12, 0.3, 18, PAL.dark, x, y + h - 0.5, z);
  cyl(p, r + 0.12, r + 0.12, 0.3, 18, PAL.dark, x, y + 0.3, z);
  box(p, 0.7, h, 0.18, PAL.yellow, x, y + h / 2, z + r + 0.1);
  railing(
    p,
    [
      [x - r * 0.5, z + r * 0.8],
      [x + r * 0.5, z + r * 0.8]
    ],
    y + h,
    PAL.yellow
  );
}
function sphereTank(p, x, y, z, r) {
  ball(p, r, PAL.white, x, y + r + 2.2, z);
  cyl(p, r * 1.02, r * 1.02, 0.25, 14, PAL.steel, x, y + r + 2.2, z);
  for (const [sx, sz] of LAT_C)
    strut(
      p,
      [x + sx * r * 0.75, y, z + sz * r * 0.75],
      [x + sx * r * 0.62, y + r + 2.2, z + sz * r * 0.62],
      0.22,
      PAL.steel,
      6
    );
  strut(p, [x, y + 2 * r + 2.2, z], [x, y + 2 * r + 3.4, z], 0.12, PAL.yellow);
}
/* a process column r wide, h tall: platforms round it, a line down its side */
function column(p, x, y, z, r, h, c) {
  cyl(p, r, r, h, 12, c || PAL.pipe, x, y + h / 2, z);
  cyl(p, r * 0.3, r, r * 0.6, 12, c || PAL.pipe, x, y + h + r * 0.3, z);
  cyl(p, r * 1.15, r * 1.25, 1.2, 12, PAL.dark, x, y + 0.6, z);
  for (const t of [0.34, 0.6, 0.86]) cyl(p, r + 1.0, r + 1.0, 0.14, 12, PAL.steel, x, y + h * t, z);
  strut(p, [x + r + 0.3, y, z], [x + r + 0.3, y + h, z], 0.16, PAL.yellow, 6);
  strut(p, [x, y + h + r * 0.6, z], [x + r + 0.3, y + h, z], 0.14, PAL.yellow, 6);
  box(p, 0.45, h * 0.86, 0.14, PAL.dark, x - r - 0.1, y + h * 0.43, z); // ladder
  flood(x, y + h * 0.62, z + r + 1);
}
/* a shed with a pitched roof (ridge along x), a big door on +z */
function shed(p, x, y, z, w, d, h, c) {
  box(p, w, h, d, c || PAL.sand, x, y + h / 2, z);
  taper(p, w + 0.8, h * 0.32, d + 0.8, PAL.steel, x, y + h + h * 0.16, z, 1, 0.06);
  box(p, w * 0.42, h * 0.78, 0.14, PAL.dark, x - w * 0.18, y + h * 0.39, z + d / 2 + 0.04);
  for (let i = 0, n = Math.floor(w / 3); i < n; i++)
    box(
      p,
      1.4,
      0.7,
      0.12,
      i % 3 ? WIN_LIT : WIN_DARK(),
      x - w / 2 + ((i + 0.5) * w) / n,
      y + h * 0.82,
      z - d / 2 - 0.03
    );
  flood(x - w * 0.18, y + h * 0.9, z + d / 2 + 0.6);
}
/* a hangar: a low arched roof, its door open on +z */
function hangar(p, x, y, z, w, d, h) {
  box(p, w, h, d, PAL.white, x, y + h / 2, z);
  const r = hcyl(p, w / 2, d + 0.6, PAL.steel, x, y + h, z, 2, 16);
  r.scale.set(1, 1, 0.3);
  box(p, w * 0.82, h * 0.9, 0.14, PAL.black, x, y + h * 0.45, z + d / 2 + 0.04);
  flood(x - w * 0.3, y + h + 0.4, z + d / 2 + 0.5);
  flood(x + w * 0.3, y + h + 0.4, z + d / 2 + 0.5);
}
/* small things for a working deck (all static): a forklift, a cable reel, a rack of pipes, drums on a pallet, a
   fuel bowser, a fire monitor on a post */
function forklift(p, x, y, z, rot) {
  const g = node(p, 'lift', x, y, z);
  g.rotation.y = rot || 0;
  box(g, 2.4, 0.9, 1.3, PAL.yellow, 0, 0.75, 0);
  box(g, 1.0, 1.1, 1.2, PAL.dark, -0.5, 1.7, 0);
  box(g, 1.2, 0.08, 1.3, PAL.dark, -0.4, 2.5, 0);
  for (const s of [-1, 1]) {
    box(g, 0.1, 2.6, 0.1, PAL.steel, 1.25, 1.5, s * 0.4);
    box(g, 1.3, 0.08, 0.16, PAL.steel, 1.9, 0.35, s * 0.4);
    for (const q of [-0.7, 0.7]) cyl(g, 0.34, 0.34, 0.28, 10, PAL.black, q, 0.34, s * 0.62).rotation.x = Math.PI / 2;
  }
}
function reel(p, x, y, z, r, rot) {
  const g = node(p, 'reel', x, y, z);
  g.rotation.y = rot || 0;
  for (const s of [-1, 1]) cyl(g, r, r, 0.14, 14, PAL.sand, 0, r, s * r * 0.55).rotation.x = Math.PI / 2;
  cyl(g, r * 0.62, r * 0.62, r * 1.05, 12, PAL.black, 0, r, 0).rotation.x = Math.PI / 2;
}
function pipeStack(p, x, y, z, L, n, c) {
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n - k; i++)
      hcyl(p, 0.32, L, c || PAL.pipe, x, y + 0.45 + k * 0.56, z + (i - (n - k - 1) / 2) * 0.66, 0, 8);
  for (const s of [-1, 1]) box(p, 0.3, 0.14, n * 0.7 + 0.3, PAL.dark, x + s * L * 0.32, y + 0.07, z);
}
function drums(p, x, y, z, n, c) {
  box(p, 1.5, 0.14, 1.5, PAL.sand, x, y + 0.07, z);
  for (let k = 0; k < n; k++)
    cyl(p, 0.3, 0.3, 0.9, 8, c || PAL.blue, x - 0.36 + (k % 2) * 0.72, y + 0.6, z - 0.36 + Math.floor(k / 2) * 0.72);
}
function bowser(p, x, y, z, rot) {
  const g = node(p, 'bowser', x, y, z);
  g.rotation.y = rot || 0;
  hcyl(g, 0.85, 3.4, PAL.white, -0.5, 1.5, 0, 0, 12);
  box(g, 1.3, 1.5, 1.7, PAL.yellow, 2.1, 1.15, 0);
  box(g, 0.6, 0.6, 1.72, PAL.glass, 2.5, 1.55, 0);
  box(g, 5.2, 0.3, 1.6, PAL.dark, 0.3, 0.55, 0);
  for (const s of [-1, 1])
    for (const q of [-1.5, 0.2, 2.1])
      cyl(g, 0.36, 0.36, 0.26, 10, PAL.black, q, 0.36, s * 0.8).rotation.x = Math.PI / 2;
}
function fireMonitor(p, x, y, z, rot) {
  cyl(p, 0.16, 0.2, 1.1, 8, PAL.red, x, y + 0.55, z);
  const m = hcyl(p, 0.11, 1.1, PAL.red, x, y + 1.15, z, 0, 8);
  m.rotation.y = rot || 0;
  m.rotation.z = Math.PI / 2 - 0.35;
}
function windsock(p, x, y, z) {
  strut(p, [x, y, z], [x, y + 5, z], 0.07, PAL.white);
  const m = cyl(p, 0.42, 0.18, 1.8, 8, PAL.orange, x + 0.9, y + 4.9, z);
  m.rotation.z = -Math.PI / 2 + 0.25;
}

/* A gun mount: a barbette (static), the node 'turret' (dynamic, yaw) with the node 'gun' (dynamic, pitch) */
function turret(root, x, y, z) {
  cyl(node(root, 'barbette', x, y, z), 2.3, 2.6, 2.2, 12, PAL.steel, 0, 1.1, 0);
  const t = node(root, 'turret', x, y + 2.2, z, true);
  taper(t, 3.6, 2.0, 3.0, PAL.olive, 0, 1.0, 0, 0.7, 0.75);
  box(t, 0.8, 0.6, 0.8, PAL.dark, -0.8, 2.3, 0.6);
  const g = node(t, 'gun', 1.3, 1.1, 0, true);
  hcyl(g, 0.16, 5.2, PAL.dark, 2.6, 0, 0, 0, 8);
  hcyl(g, 0.3, 1.2, PAL.olive, 0.5, 0, 0, 0, 8);
  g.rotation.z = 0.2;
  t.rotation.y = krand(0, TAU);
}
/* a gun tub: a small ledge off the deck's +x edge (zc its middle along the edge) with a turret on it — the command
   platform's own gun, clear of everything on its crowded deck */
function gunTub(root, p, zc) {
  const x0 = DECK_HALF,
    w = 6.4,
    x = x0 + w / 2,
    Y = MAIN_Y;
  deckSlab(p, w, 6.4, Y, PAL.deck, x, zc);
  railing(
    p,
    [
      [x0 + 0.3, zc - 3.2],
      [x0 + w, zc - 3.2],
      [x0 + w, zc + 3.2],
      [x0 + 0.3, zc + 3.2]
    ],
    Y
  );
  for (const s of [-1, 1])
    strut(p, [x0 + w - 0.4, Y - 0.4, zc + s * 2.8], [x0 - 0.3, CELLAR_Y + 0.5, zc + s * 2.8], 0.16, PAL.leg);
  turret(root, x + 0.2, Y, zc);
}
/* a cradle on deck for a patrol boat (the boat itself is GUARDS': it is hoisted off it and set back) */
function boatCradle(p, x, y, z, rot) {
  const g = node(p, 'cradle', x, y, z);
  g.rotation.y = rot || 0;
  for (const s of [-2.2, 0, 2.2]) {
    box(g, 0.35, 0.75, 2.5, PAL.steel, s, 0.38, 0);
    box(g, 0.45, 0.2, 0.6, PAL.yellow, s, 0.85, 1.15);
    box(g, 0.45, 0.2, 0.6, PAL.yellow, s, 0.85, -1.15);
  }
  box(g, 5.2, 0.16, 0.3, PAL.dark, 0, 0.2, 0);
}
/* The patrol boats' crane (the user, 2026-12-03: the platform's own crane lifts them, no davits): its pedestal at
   (x, z) by the +x edge, its hook R out — the cradles lie on that circle at the yaws `th` (bow along the boom), the
   sea under the hook at yaw 0. A crane's hook is at pedestal + R·(cos yaw, −sin yaw). GUARDS (js/raid.js) drives it. */
const BOAT_CRANE = { x: 17, z: -11, R: 9, th: [Math.PI, (Math.PI * 5) / 6, (Math.PI * 7) / 6] };
BOAT_CRANE.len = BOAT_CRANE.R / Math.cos(38 * DEG);
BOAT_CRANE.tipY = MAIN_Y + 5 + BOAT_CRANE.len * 0.08 + 2.2 + Math.sin(38 * DEG) * BOAT_CRANE.len; // as crane() builds it
const boatSpot = k => {
  const K = BOAT_CRANE,
    a = K.th[k];
  return [K.x + Math.cos(a) * K.R, K.z - Math.sin(a) * K.R, a];
};
/* a landing pad for a quadcopter (the drone is GUARDS': it lifts off it and comes back down) */
function dronePad(p, x, y, z) {
  box(p, 4.2, 0.14, 4.2, PAL.dark, x, y + 0.07, z);
  deckRing(p, x, z, 1.25, 1.5, PAL.yellow, y + 0.16, 20);
  crossMark(p, x, y + 0.16, z, 0.5, PAL.yellow);
}
/* a box launcher on a pedestal, canted up (static) */
function launcher(p, x, y, z, rot) {
  cyl(p, 0.9, 1.1, 1.8, 10, PAL.steel, x, y + 0.9, z);
  const g = node(p, 'cells', x, y + 2.6, z);
  g.rotation.y = rot || 0;
  g.rotation.z = 0.5;
  box(g, 4.6, 1.8, 3.0, PAL.olive, 0, 0, 0);
  for (let i = 0; i < 8; i++)
    box(g, 0.1, 0.62, 0.62, PAL.dark, 2.32, -0.42 + Math.floor(i / 4) * 0.84, -1.05 + (i % 4) * 0.7);
}

/* a supply boat moored alongside, L long, its bow towards +x (sits on the mean sea level) */
function boat(p, x, z, L, rot) {
  const g = node(p, 'ship', x, 0, z, true);
  g.rotation.y = rot || 0;
  const b = L * 0.16; // dynamic: rides the waves
  prism(
    g,
    [
      [-L / 2, -b],
      [L * 0.28, -b],
      [L / 2, 0],
      [L * 0.28, b],
      [-L / 2, b]
    ],
    -1.2,
    3.0,
    PAL.blue
  );
  prism(
    g,
    [
      [-L / 2 + 0.4, -b + 0.4],
      [L * 0.26, -b + 0.4],
      [L / 2 - 1.4, 0],
      [L * 0.26, b - 0.4],
      [-L / 2 + 0.4, b - 0.4]
    ],
    1.8,
    0.2,
    PAL.rust
  );
  box(g, L * 0.2, 4.6, b * 1.5, PAL.white, L * 0.18, 4.2, 0);
  box(g, L * 0.2 + 0.1, 0.9, b * 1.5 + 0.1, WIN_LIT, L * 0.18, 5.6, 0);
  box(g, L * 0.16, 0.3, b * 1.3, PAL.steel, L * 0.18, 6.6, 0);
  strut(g, [L * 0.18, 6.7, 0], [L * 0.18, 10, 0], 0.08, PAL.white);
  container(g, -L * 0.2, 2.0, 0, 0, kpick(BOX_COLS));
  container(g, -L * 0.2 - 1.2, 4.6, 0, 0, kpick(BOX_COLS), 3.0); // the short one on top of the long one: side by side they ran into each other and their roofs flickered (the user, 2026-12-03)
  navLights(
    g,
    [
      [L * 0.18, 10.2, 0, 0xfff0d0],
      [L * 0.3, 3.2, b * 0.8, 0x40ff60],
      [L * 0.3, 3.2, -b * 0.8, 0xff3020]
    ],
    null,
    1.8
  );
}
/* The submarine: L long along x, awash (its node `sub` is dynamic — it rides the sea, and dives). A round hull with a
   blunt bow and a tapered stern, a casing deck, a sail with its planes and masts, a cross of fins, launch hatches
   forward of the sail. Our own boat: no class, no pennant. */
function submarine(root, x, z, L) {
  const s = node(root, 'sub', x, 0, z, true),
    r = L * 0.062,
    hy = -r * 0.35,
    dk = hy + r * 0.94;
  hcyl(s, r, L * 0.7, PAL.black, 0, hy, 0, 0, 14);
  ball(s, r, PAL.black, L * 0.35, hy, 0);
  cyl(s, r * 0.14, r, L * 0.26, 14, PAL.black, -L * 0.48, hy, 0).rotation.z = Math.PI / 2; // the stern cone: its point aft
  box(s, L * 0.62, 0.3, r * 0.95, PAL.dark, L * 0.01, dk, 0); // the casing
  prism(
    s,
    [
      [-L * 0.03, 0],
      [L * 0.0, -0.95],
      [L * 0.1, -0.95],
      [L * 0.135, 0],
      [L * 0.1, 0.95],
      [L * 0.0, 0.95]
    ],
    dk,
    4.4,
    PAL.black
  );
  box(s, 1.5, 0.18, 6.6, PAL.black, L * 0.07, dk + 2.9, 0);
  box(s, L * 0.1, 0.5, 1.5, WIN_LIT, L * 0.06, dk + 3.9, 0);
  strut(s, [L * 0.05, dk + 4.4, 0.2], [L * 0.05, dk + 7.2, 0.2], 0.08, PAL.steel);
  strut(s, [L * 0.08, dk + 4.4, -0.25], [L * 0.08, dk + 6.2, -0.25], 0.11, PAL.steel);
  box(s, 2.4, 3.6, 0.22, PAL.black, -L * 0.5, hy + 1.6, 0);
  box(s, 2.4, 2.6, 0.22, PAL.black, -L * 0.5, hy - 1.4, 0);
  box(s, 2.0, 0.2, 6.0, PAL.black, -L * 0.5, hy, 0); // rudders, stern planes
  for (let i = 0; i < 6; i++)
    for (const zz of [-0.62, 0.62]) box(s, 0.95, 0.1, 0.95, PAL.steel, L * 0.17 + i * 1.3, dk + 0.2, zz); // launch hatches, two rows
  box(s, 0.5, 0.06, r * 0.95, PAL.orange, -L * 0.18, dk + 0.18, 0);
  cyl(s, 0.5, 0.5, 0.12, 10, PAL.white, -L * 0.24, dk + 0.2, 0);
  for (const xx of [-L * 0.2, L * 0.22]) cyl(s, 0.16, 0.2, 0.5, 6, PAL.steel, xx, dk + 0.4, r * 0.4); // bollards for her lines
  navLights(s, [[L * 0.05, dk + 7.3, 0.2, 0xfff0d0]], null, 1.6);
  s.userData.hatch = [L * 0.2, dk + 0.4]; // where her missiles come out: x along her, y
}
/* A boat landing: a low deck w along x, d out from the platform's +z edge, on piles, with fenders and stairs up */
function pier(p, w, d) {
  const y = 5.5,
    z0 = DECK_HALF - 3,
    zc = z0 + d / 2;
  box(p, w, 0.5, d, PAL.steel, 0, y - 0.25, zc);
  box(p, w + 0.4, 1.0, 0.5, PAL.dark, 0, y - 0.7, z0 + d);
  for (let i = 0, n = Math.max(2, Math.round(w / 8)); i < n; i++) {
    const x = -w / 2 + 1 + (i * (w - 2)) / (n - 1);
    cyl(p, 0.6, 0.6, 22, 8, PAL.splash, x, y - 11, z0 + d - 1);
    cyl(p, 0.55, 0.55, 3.4, 8, PAL.black, x, y - 1.6, z0 + d + 0.5); // pile, fender
    cyl(p, 0.3, 0.38, 0.8, 8, PAL.yellow, x, y + 0.4, z0 + d - 1.2); // bollard
  }
  railing(
    p,
    [
      [-w / 2, z0 + 1],
      [-w / 2, z0 + d - 2.2]
    ],
    y
  );
  railing(
    p,
    [
      [w / 2, z0 + 1],
      [w / 2, z0 + d - 2.2]
    ],
    y
  );
  stairs(p, w / 2 - 2, y, z0 + d * 0.7, CELLAR_Y, z0 + 1.2, 1.4);
  lampPost(p, -w / 2 + 1, y, z0 + d - 1, 4.2);
  lampPost(p, w / 2 - 1, y, z0 + d - 1, 4.2);
}

/* A gangway between two platforms a grid step apart: built along +x from this platform's edge, GRID − 2·DECK_HALF long */
function buildBridge() {
  const g = new THREE.Group(),
    L = GRID - DECK_HALF * 2,
    x0 = DECK_HALF,
    y = MAIN_Y - 0.6;
  KIT.flood = [];
  box(g, L + 0.6, 0.25, 2.6, PAL.steel, x0 + L / 2, y, 0);
  lattice(g, [x0 - 0.3, y - 1.5, 0], [x0 + L + 0.3, y - 1.5, 0], 2.6, 2.6, PAL.leg, Math.round(L / 3.4), 0.14);
  for (let i = 1; i < 3; i++) flood(x0 + (L * i) / 3, y + 1.6, 0);
  railing(
    g,
    [
      [x0, -1.25],
      [x0 + L, -1.25]
    ],
    y + 0.12
  );
  railing(
    g,
    [
      [x0, 1.25],
      [x0 + L, 1.25]
    ],
    y + 0.12
  );
  for (let i = 0; i < 3; i++)
    hcyl(g, 0.2, L + 1, i === 1 ? PAL.yellow : PAL.pipe, x0 + L / 2, y - 3.1, -0.55 + i * 0.55, 0, 6);
  navLights(g, KIT.flood, null, 2.2);
  g.userData.navMat = NAV_MATS[NAV_MATS.length - 1];
  return modelDone(g);
}

/* What every platform stands on: the jacket, the cellar deck with its plant, the main deck with its rail */
function platformBase(g) {
  const H = DECK_HALF,
    cellar = node(g, 'cellar'),
    main = node(g, 'main');
  stg(() => jacket(g, node(g, 'jacket'), H - 3.5, CELLAR_Y - 1.3));
  stg(() => {
    deckSlab(cellar, H * 2 - 4, H * 2 - 4, CELLAR_Y, PAL.steel);
    railing(cellar, rect(0, 0, H * 2 - 4, H * 2 - 4), CELLAR_Y);
    for (const x of [-12, 0, 12])
      for (const z of [-12, 0, 12])
        if (x || z) box(cellar, 0.7, MAIN_Y - CELLAR_Y - 0.4, 0.7, PAL.dark, x, (MAIN_Y + CELLAR_Y - 0.4) / 2, z);
    vessel(cellar, -8, CELLAR_Y, 9, 1.5, 8, PAL.white);
    vessel(cellar, -3.5, CELLAR_Y, 9, 1.2, 7, PAL.pipe);
    box(cellar, 7, 3.2, 5, PAL.green, 7, CELLAR_Y + 1.6, 10);
    box(cellar, 5, 2.6, 4, PAL.steel, -9, CELLAR_Y + 1.3, -8);
    for (let i = 0; i < 4; i++)
      hcyl(cellar, 0.22, 30, i % 2 ? PAL.yellow : PAL.pipe, 0, CELLAR_Y + 4.6 + (i % 2) * 0.5, 3.2 + i * 0.6, 0, 6);
    for (let i = 0; i < 3; i++) hcyl(cellar, 0.2, 26, PAL.pipe, 14 + i * 0.6, CELLAR_Y + 4.4, 1, 2, 6);
    for (const [x, z] of [
      [0, H - 2.5],
      [-H + 2.5, 0],
      [H - 2.5, 0],
      [0, -H + 2.5]
    ])
      lampHung(cellar, x, CELLAR_Y + 4.2, z, MAIN_Y - CELLAR_Y - 4.6); // hung from the main deck's underside
  });
  stg(() => {
    KIT.deck = true;
    stairs(cellar, H - 1.2, CELLAR_Y, -4, MAIN_Y, 5, 1.4);
    deckSlab(main, H * 2, H * 2, MAIN_Y);
    // the walkways: from every gate to the middle, AISLE wide — **a module keeps them clear** (nothing standing on the
    // deck within AISLE / 2 of either axis; what crosses them goes overhead)
    for (const [a, b] of [
      [1, 0],
      [0, 1]
    ]) {
      deckLine(main, -a * H, -b * H, a * H, b * H, AISLE - 0.6, 0x6f767d, MAIN_Y + 0.008);
      for (const s of [-1, 1])
        deckLine(
          main,
          -a * H + b * s * (AISLE / 2 - 0.3),
          -b * H + a * s * (AISLE / 2 - 0.3),
          a * H + b * s * (AISLE / 2 - 0.3),
          b * H + a * s * (AISLE / 2 - 0.3),
          0.16,
          0xd8b020,
          MAIN_Y + 0.012
        );
    }
    // the rail leaves a gate in the middle of each side; the nodes 'gate0'…'gate3' (dynamic, in the order of SIDES)
    // close it and are hidden where a gangway lands (linkBase)
    SIDES.forEach(([sx, sz], k) => {
      const px = -sz,
        pz = sx,
        ex = sx * H,
        ez = sz * H,
        w = GATE_W / 2; // (px, pz): along the edge
      railing(
        main,
        [
          [ex + px * H, ez + pz * H],
          [ex + px * w, ez + pz * w]
        ],
        MAIN_Y
      );
      railing(
        main,
        [
          [ex - px * w, ez - pz * w],
          [ex - px * H, ez - pz * H]
        ],
        MAIN_Y
      );
      railing(
        node(g, 'gate' + k, 0, 0, 0, true),
        [
          [ex + px * w, ez + pz * w],
          [ex - px * w, ez - pz * w]
        ],
        MAIN_Y
      );
    });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lampPost(main, sx * (H - 1), MAIN_Y, sz * (H - 1), 5.2); // corner posts: a floodlight each, and the alarm beacon (main.js)
  });
  return main;
}

/* ===== Building works ===== */
const SCAF = { pole: 0xb4bac0, plank: 0x9a7b4f, net: 0x3f7d5c };
/* Scaffolding round a box (THREE.Box3, the platform's frame): poles, ledgers, plank decks, here and there a net.
   From the main deck up when the box stands on it; nothing for a box too low to need it. */
function scaffold(p, b) {
  const y0 = b.max.y > MAIN_Y + 1 ? Math.max(b.min.y, MAIN_Y) : Math.max(b.min.y, CELLAR_Y),
    y1 = b.max.y + 1.0;
  if (y1 - y0 < 3.2) return;
  const x0 = b.min.x - 0.8,
    x1 = b.max.x + 0.8,
    z0 = b.min.z - 0.8,
    z1 = b.max.z + 0.8,
    lv = Math.max(1, Math.round((y1 - y0) / 2.4)),
    dy = (y1 - y0) / lv;
  const side = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.round(L / 3)),
      alongX = Math.abs(bx - ax) > 0.1;
    for (let i = 0; i <= n; i++) {
      const x = lerp(ax, bx, i / n),
        z = lerp(az, bz, i / n);
      strut(p, [x, y0, z], [x, y1, z], 0.07, SCAF.pole);
    }
    for (let l = 1; l <= lv; l++) {
      const y = y0 + l * dy;
      strut(p, [ax, y, az], [bx, y, bz], 0.06, SCAF.pole);
      box(p, alongX ? L : 0.9, 0.08, alongX ? 0.9 : L, SCAF.plank, (ax + bx) / 2, y - 0.9, (az + bz) / 2);
      for (let i = 0; i < n; i++)
        if (krand(0, 1) < 0.4)
          box(
            p,
            alongX ? L / n - 0.2 : 0.05,
            dy - 0.3,
            alongX ? 0.05 : L / n - 0.2,
            SCAF.net,
            lerp(ax, bx, (i + 0.5) / n),
            y - dy / 2,
            lerp(az, bz, (i + 0.5) / n)
          );
    }
    strut(p, [ax, y0, az], [bx, Math.min(y1, y0 + L), bz], 0.05, SCAF.pole);
  };
  side(x0, z0, x1, z0);
  side(x1, z0, x1, z1);
  side(x1, z1, x0, z1);
  side(x0, z1, x0, z0);
}
/* The works barge moored off a platform's corner while it is built or upgraded: a flat hull, a crawler crane, steel
   and boxes. A dynamic node 'ship' (it rides the waves) with a 'crane' on it. */
function barge(root, x, z, rot) {
  const g = node(root, 'ship', x, 0, z, true);
  g.rotation.y = rot || 0;
  prism(
    g,
    [
      [-14, -5.5],
      [12, -5.5],
      [14, -3.5],
      [14, 3.5],
      [12, 5.5],
      [-14, 5.5]
    ],
    -1.4,
    3.2,
    PAL.dark
  );
  box(g, 26.5, 0.25, 10.6, PAL.rust, -0.5, 1.9, 0);
  box(g, 4, 3, 4, PAL.white, -11, 3.5, -2.6);
  box(g, 4.1, 0.9, 4.1, WIN_LIT, -11, 4.2, -2.6);
  for (let i = 0; i < 5; i++)
    box(g, 8, 0.35, 1.2, i % 2 ? PAL.rust : PAL.steel, 5 + (i % 2), 2.2 + Math.floor(i / 2) * 0.4, 3 - (i % 2) * 1.4);
  container(g, 6, 2.0, -2.6, 0, kpick(BOX_COLS));
  container(g, -3.5, 2.0, 3.2, 0, kpick(BOX_COLS), 3.0);
  for (const s of [-1, 1]) cyl(g, 0.6, 0.6, 3.0, 8, PAL.black, s * 9, 0.4, 5.9); // fenders
  crane(g, -2, 2.0, -1.5, 34, PAL.yellow);
  navLights(
    g,
    [
      [-11, 6.4, -2.6, 0xfff0d0],
      [13.5, 2.6, 4, 0x40ff60],
      [13.5, 2.6, -4, 0xff3020]
    ],
    null,
    1.8
  );
}
/* A tower crane standing outboard of a deck edge at (x, z), its jib at height top: the mast is static (braced to
   both decks), the node 'crane' (dynamic) slews — jib, counter-jib, trolley and hook. Building works on a platform
   that has its deck. */
function towerCrane(root, x, z, top) {
  const y0 = CELLAR_Y - 3,
    s = node(root, 'tower'),
    ix = Math.abs(x) > Math.abs(z) ? -Math.sign(x) : 0,
    iz = ix ? 0 : -Math.sign(z);
  lattice(s, [x, y0, z], [x, top, z], 2.0, 2.0, PAL.yellow, Math.round((top - y0) / 3.2), 0.1);
  for (const y of [CELLAR_Y - 1, MAIN_Y - 1, MAIN_Y + 9])
    for (const e of [-1, 1])
      strut(
        s,
        [x, y, z],
        [x + ix * 3.4 + iz * e * 2.5, Math.min(y, MAIN_Y - 0.6), z + iz * 3.4 + ix * e * 2.5],
        0.14,
        PAL.yellow
      );
  const c = node(root, 'crane', x, top, z, true);
  cyl(c, 1.3, 1.3, 0.7, 10, PAL.dark, 0, 0.35, 0);
  box(c, 2.0, 2.0, 1.6, PAL.white, 1.0, 1.7, 1.3);
  box(c, 1.0, 1.0, 1.62, PAL.glass, 1.6, 1.9, 1.3);
  lattice(c, [0, 0.7, 0], [0, 7.5, 0], 1.6, 0.4, PAL.yellow, 3, 0.09); // the top
  lattice(c, [1.2, 1.6, 0], [30, 1.6, 0], 1.3, 1.0, PAL.yellow, 12, 0.08);
  lattice(c, [-1.2, 1.6, 0], [-10, 1.6, 0], 1.3, 1.3, PAL.yellow, 4, 0.08);
  box(c, 3, 1.6, 1.8, PAL.dark, -8.5, 0.9, 0); // counterweight
  strut(c, [0, 7.5, 0], [20, 2.2, 0], 0.05, PAL.black);
  strut(c, [0, 7.5, 0], [-9, 2.2, 0], 0.05, PAL.black);
  const tr = 12 + krand(0, 14),
    drop = 10 + krand(0, 8);
  box(c, 1.4, 0.5, 1.2, PAL.dark, tr, 0.8, 0);
  strut(c, [tr, 0.6, 0], [tr, -drop, 0], 0.045, PAL.black);
  box(c, 0.7, 1.0, 0.5, PAL.yellow, tr, -drop - 0.5, 0);
  navLights(
    c,
    [
      [30, 2.6, 0, 0xff3020],
      [0, 8, 0, 0xff3020]
    ],
    null,
    2.2,
    { day: true }
  );
  c.rotation.y = krand(0, TAU);
}
