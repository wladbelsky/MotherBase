'use strict';
/* ===== Mesh helpers (CarrierWallpaper's models.js) and the model tree (Danger Close's node / mark / modelDone) ===== */
const MAT_CACHE = {};
function M(color, o) {
  const k = color + '|' + (o ? JSON.stringify(o) : '');
  if (!MAT_CACHE[k]) {
    MAT_CACHE[k] = new THREE.MeshPhongMaterial(
      Object.assign({ color: color, flatShading: true, shininess: 8, specular: 0x151515 }, o || {})
    );
    MAT_CACHE[k].userData.shared = true; // cached: never disposed with a model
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
const _mInv = new THREE.Matrix4(),
  _mRel = new THREE.Matrix4();
const VC_MATS = {},
  VC_KEYS = ['shininess', 'flatShading', 'side', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'];
const vcKind = mt =>
  mt.userData.shared &&
  !mt.userData.own &&
  mt.isMeshPhongMaterial &&
  !mt.vertexColors &&
  mt.emissive.getHex() === 0 &&
  mt.opacity === 1
    ? 'vc|' + VC_KEYS.map(k => mt[k]).join('|') + '|' + mt.specular.getHex()
    : null;
function vcMaterial(kind, mt) {
  if (!VC_MATS[kind]) {
    const o = { color: 0xffffff, specular: mt.specular.getHex() };
    for (const k of VC_KEYS) o[k] = mt[k];
    VC_MATS[kind] = new THREE.MeshPhongNodeMaterial(o);
    VC_MATS[kind].userData.shared = true; // a node material: its colour is the vertex colour, or camouflage over it (CAMO)
    VC_MATS[kind].colorNode = CAMO.node();
    {
      const { attribute, vec3 } = THREE.TSL;
      VC_MATS[kind].emissiveNode = attribute('color', 'vec3')
        .mul(vec3(1, 0.8, 0.55))
        .mul(attribute('aLamp', 'float'))
        .mul(LAMP.on());
    } // the lamps' light, baked per vertex (LAMP)
  }
  return VC_MATS[kind];
}
/* Paint and camouflage. PAINT_OF: colour (hex) → 1 platform paint, 2 helicopter paint (js/paint.js fills it); a
   merged vertex-colour mesh carries it per vertex as `aPaint`. CAMO: the colour node every vertex-colour material
   shares — the vertex colour, with a pattern in model space over the vertices flagged as paint when a camouflage is
   set ({ style, tone: [dark, pale], scale }; one for the platforms, one for the helicopters). Setting one rebuilds that
   node: a handful of materials compile again, once. */
/* The lamps' light. Real lights are a fixed handful (js/main.js); what every platform's own lamps do to it is baked
   when it is built, Danger Close's way in small: mergeStatic writes `aLamp` per vertex — how much of the lamps in
   LAMP.list ([x, y, z, floor] in the space of LAMP.root: set while a platform is merged, null otherwise) reaches it,
   by distance and the way it faces, nothing below the floor a lamp stands over — and every vertex-colour material
   glows by it in its own colour, times LAMP.k (0 by day: `updateEnvironment`). The pools of light on the decks
   are flat additive quads (`lampPools`, js/platform.js). No light is added, so it costs nothing a frame. */
const LAMP = {
  list: null,
  root: null,
  R: 17,
  u: null,
  on() {
    return this.u || (this.u = THREE.TSL.uniform(0));
  },
  set k(v) {
    this.on().value = v;
  },
  at(x, y, z, nx, ny, nz) {
    let s = 0;
    for (const L of this.list) {
      if (y < L[3] - 0.4 || y > L[1] + 1.5) continue;
      const dx = L[0] - x,
        dy = L[1] - y,
        dz = L[2] - z,
        d = Math.hypot(dx, dy, dz);
      if (d >= this.R) continue;
      const w = 1 - d / this.R,
        f = d > 0.01 ? (dx * nx + dy * ny + dz * nz) / d : 1;
      s += w * w * Math.max(0, 0.3 + 0.7 * f);
    }
    return Math.min(1, s);
  }
};
const _mLamp = new THREE.Matrix4(),
  _lp = new THREE.Vector3(),
  _ln = new THREE.Vector3();
const PAINT_OF = new Map();
/* what is being built: 1 a platform (anything of the base), 2 a helicopter (buildHeli sets it). PAINT_OF holds bits —
   a colour may be paint for both (the helicopters' Yard yellow is the legs' own yellow: the user, 2026-12-03, saw the
   legs wear the helicopters' camouflage) — and a model takes only its own kind's. */
let PAINT_KIND = 1;
const CAMO = {
  base: null,
  heli: null,
  set(base, heli) {
    this.base = base || null;
    this.heli = heli || null;
    for (const k in VC_MATS) {
      VC_MATS[k].colorNode = this.node();
      VC_MATS[k].needsUpdate = true;
    }
  },
  node() {
    const { attribute, vec3, mix, step, fract, sin, dot, floor, smoothstep } = THREE.TSL;
    const vc = attribute('color', 'vec3');
    if (!this.base && !this.heli) return vc;
    const ap = attribute('aPaint', 'float'),
      pos = attribute('position', 'vec3');
    const c3 = h => {
      const c = new THREE.Color(h);
      return vec3(c.r, c.g, c.b);
    };
    const hash = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
    const noise = p => {
      const i = floor(p),
        f = fract(p),
        u = f.mul(f).mul(f.mul(-2).add(3)),
        h = (x, y, z) => hash(i.add(vec3(x, y, z)));
      return mix(
        mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y),
        mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y),
        u.z
      );
    };
    const pick3 = (t, a, b, c, e1, e2) => mix(mix(a, b, step(e1, t)), c, step(e2, t));
    const pattern = K => {
      const q = pos.mul(K.scale),
        t = K.tone || [0.6, 0.35],
        a = vc,
        b = vc.mul(t[0]),
        c = mix(vc, vec3(1, 1, 1), t[1]); // the paint itself, a darker and a paler tone of it: the camouflage brings no colour of its own
      const n1 = () => noise(q);
      if (K.style === 'wave')
        return pick3(fract(q.y.add(sin(q.x.mul(1.7).add(q.z.mul(1.1))).mul(0.3))), a, b, c, 0.5, 0.8);
      if (K.style === 'spots') return pick3(n1(), c, a, b, 0.3, 0.66); // pale patches, dark pebbles
      if (K.style === 'leopard') return pick3(n1(), a, b, c, 0.6, 0.69); // rosettes: a dark ring round a pale heart
      if (K.style === 'bands') return pick3(fract(dot(q, vec3(1, 0.2, 0.1))), a, b, c, 0.5, 0.9); // regular hard bands across the body
      if (K.style === 'mist')
        return mix(
          mix(a, c, smoothstep(0.3, 0.7, n1())),
          b,
          smoothstep(0.55, 0.85, noise(q.mul(2.1).add(3.3))).mul(0.6)
        ); // soft, no edges
      if (K.style === 'blotch')
        return pick3(
          noise(q)
            .add(noise(q.mul(2.3).add(7.1)).mul(0.5))
            .div(1.5),
          a,
          b,
          c,
          0.45,
          0.6
        );
      if (K.style === 'splinter')
        return pick3(
          step(0.5, fract(dot(q, vec3(0.9, 0.35, 0.5)))).add(
            step(0.5, fract(dot(q, vec3(-0.4, 0.6, 0.85)).add(hash(floor(q.mul(0.6))).mul(0.5))))
          ),
          a,
          b,
          c,
          0.5,
          1.5
        );
      if (K.style === 'stripes')
        return pick3(fract(dot(q, vec3(0.75, 0.45, 0.6)).add(noise(q.mul(0.7)).mul(0.9))), a, b, c, 0.42, 0.72);
      if (K.style === 'digital')
        return pick3(
          hash(floor(q))
            .mul(0.45)
            .add(hash(floor(q.mul(0.34))).mul(0.55)),
          a,
          b,
          c,
          0.42,
          0.7
        ); // square patches, small over large
      if (K.style === 'dazzle') {
        const h = hash(floor(q.mul(0.45))),
          d = mix(vec3(1, 0.3, 0.2), vec3(0.2, 0.4, 1), step(0.5, h));
        return mix(mix(a, b, step(0.5, fract(dot(q, d).mul(h.add(0.8))))), c, step(0.82, h));
      }
      return mix(
        vc.mul(noise(q.mul(0.8)).mul(0.3).add(0.72)),
        c3(0x80503a),
        smoothstep(0.62, 0.8, noise(vec3(q.x.mul(2), q.y.mul(0.35), q.z.mul(2)))).mul(0.75)
      ); // weather: faded, streaked with rust
    };
    let col = vc;
    if (this.base) col = mix(col, pattern(this.base), step(0.5, ap).mul(step(ap, 1.5)));
    if (this.heli) col = mix(col, pattern(this.heli), step(1.5, ap));
    return col;
  }
};
function concatF32(arrs) {
  let n = 0;
  for (const a of arrs) n += a.length;
  const out = new Float32Array(n);
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}
function mergeStatic(root, dynamic) {
  const skip = new Set(dynamic.filter(Boolean)),
    nested = [],
    groups = new Map();
  root.updateMatrixWorld(true);
  _mInv.copy(root.matrixWorld).invert();
  if (LAMP.list) _mLamp.copy(LAMP.root.matrixWorld).invert().multiply(root.matrixWorld); // this root's space → the model's, where the lamps are
  (function walk(o) {
    for (const c of o.children) {
      if (skip.has(c)) {
        nested.push(c);
        continue;
      }
      const mt = c.material;
      if (
        c.isMesh &&
        !c.children.length &&
        mt &&
        !Array.isArray(mt) &&
        !mt.transparent &&
        !mt.map &&
        c.geometry.attributes.normal
      ) {
        const key = (vcKind(mt) || mt.uuid) + '|' + c.castShadow + '|' + c.receiveShadow;
        (groups.get(key) || groups.set(key, []).get(key)).push(c);
      }
      walk(c);
    }
  })(root);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const kind = vcKind(list[0].material),
      pos = [],
      nor = [],
      col = [],
      pnt = [],
      lmp = [];
    for (const m of list) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(_mRel.multiplyMatrices(_mInv, m.matrixWorld));
      pos.push(g.attributes.position.array);
      nor.push(g.attributes.normal.array);
      if (kind) {
        const c = m.material.color,
          n = g.attributes.position.count,
          a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          a[i * 3] = c.r;
          a[i * 3 + 1] = c.g;
          a[i * 3 + 2] = c.b;
        }
        col.push(a);
        pnt.push(new Float32Array(n).fill((PAINT_OF.get(c.getHex()) || 0) & PAINT_KIND ? PAINT_KIND : 0));
        const l = new Float32Array(n);
        if (LAMP.list && LAMP.list.length) {
          const P = g.attributes.position.array,
            N = g.attributes.normal.array;
          for (let i = 0; i < n; i++) {
            _lp.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(_mLamp);
            _ln.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).transformDirection(_mLamp);
            l[i] = LAMP.at(_lp.x, _lp.y, _lp.z, _ln.x, _ln.y, _ln.z);
          }
        }
        lmp.push(l);
      }
      g.dispose();
      m.geometry.dispose();
      m.removeFromParent();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(concatF32(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(concatF32(nor), 3));
    if (kind) {
      geo.setAttribute('color', new THREE.BufferAttribute(concatF32(col), 3));
      geo.setAttribute('aPaint', new THREE.BufferAttribute(concatF32(pnt), 1));
      geo.setAttribute('aLamp', new THREE.BufferAttribute(concatF32(lmp), 1));
    }
    const mesh = new THREE.Mesh(geo, kind ? vcMaterial(kind, list[0].material) : list[0].material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    root.add(mesh);
  }
  for (const d of nested) mergeStatic(d, dynamic);
}
/* A model is a tree of named nodes. node(): static (a place to build in: its meshes are merged and the node folded
   away by modelDone) or dynamic (dyn: kept, because it moves or the code looks it up by name: 'crane', 'radar'…; a
   dynamic node sits on the root or on another dynamic node). mark() keeps a point of the model by name in
   root.userData. */
function node(p, name, x, y, z, dyn) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x || 0, y || 0, z || 0);
  if (!dyn) g.userData.part = true;
  p.add(g);
  return g;
}
function mark(root, name, x, y, z) {
  root.userData[name] = new V3(x, y, z);
}
function modelDone(g) {
  const dyn = [];
  g.traverse(o => {
    if (o !== g && o.name && !o.userData.part) dyn.push(o);
  });
  mergeStatic(g, dyn);
  (function fold(o) {
    // a static node's leftovers (an unmerged mesh, a dynamic node) go up to its parent where they stood
    for (const c of o.children.slice()) {
      fold(c);
      if (!c.userData.part) continue;
      c.updateMatrix();
      for (const k of c.children.slice()) {
        k.applyMatrix4(c.matrix);
        o.add(k);
      }
      o.remove(c);
    }
  })(g);
  return g;
}

const mm = c => (c && c.isMaterial ? c : M(c));
let TRACK = null; // while set, every solid mesh made is noted here (the kit measures a building stage with it, platform.js stg)
function shade(m, cast) {
  m.castShadow = cast !== false;
  m.receiveShadow = true;
  if (TRACK) TRACK.push(m);
  return m;
}
function box(p, w, h, d, c, x, y, z) {
  const m = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm(c)));
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
function cyl(p, rt, rb, h, seg, c, x, y, z) {
  const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mm(c)));
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
/* Box whose top face is scaled (tx, tz) and shifted (sx) — sloped walls */
function taper(p, w, h, d, c, x, y, z, tx, tz, sx) {
  const g = new THREE.BoxGeometry(w, h, d),
    pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++)
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * tx + (sx || 0));
      pos.setZ(i, pos.getZ(i) * tz);
    }
  g.computeVertexNormals();
  const m = shade(new THREE.Mesh(g, mm(c)));
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
/* Prism from an XZ outline ([[x,z],...]) from y0 with height h */
function prism(p, pts, y0, h, c) {
  const s = new THREE.Shape();
  pts.forEach((q, i) => (i ? s.lineTo(q[0], -q[1]) : s.moveTo(q[0], -q[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  const m = shade(new THREE.Mesh(g, mm(c)));
  p.add(m);
  return m;
}
/* Pole between two points (seg sides; a pipe when seg is 6 or more) */
const _sa = new V3(),
  _sb = new V3(),
  _sd = new V3(),
  _up = new V3(0, 1, 0);
function strut(p, a, b, r, c, seg) {
  if (Array.isArray(a)) {
    a = _sa.set(a[0], a[1], a[2]);
    b = _sb.set(b[0], b[1], b[2]);
  }
  const d = _sd.subVectors(b, a),
    L = d.length();
  const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, seg || 4), mm(c)));
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(_up, d.normalize());
  p.add(m);
  return m;
}
/* Flat marking on a deck (drawn over it: polygon offset) */
const DECK_MARK_MATS = {};
function markMat(color) {
  if (!DECK_MARK_MATS[color]) {
    DECK_MARK_MATS[color] = new THREE.MeshPhongMaterial({
      color,
      flatShading: true,
      shininess: 4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    DECK_MARK_MATS[color].userData.shared = true;
  }
  return DECK_MARK_MATS[color];
}
function deckLine(p, x1, z1, x2, z2, w, color, y) {
  const dx = x2 - x1,
    dz = z2 - z1,
    L = Math.hypot(dx, dz);
  const g = new THREE.PlaneGeometry(L, w);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, markMat(color));
  m.receiveShadow = true;
  m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  m.rotation.y = Math.atan2(-dz, dx);
  p.add(m);
  return m;
}
function deckRing(p, x, z, r0, r1, color, y, seg) {
  const g = new THREE.RingGeometry(r0, r1, seg || 32);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, markMat(color));
  m.receiveShadow = true;
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
/* windows: one material per model, its emissive raised at night (updateEnvironment) */
function windowMat() {
  return new THREE.MeshPhongMaterial({
    color: 0x14202c,
    emissive: 0x000000,
    shininess: 70,
    specular: 0x7090b0,
    flatShading: true
  });
}

/* ===== Lights as point sprites =====
   WebGPU draws point primitives 1 px wide only, so sized points are instanced sprites: one Sprite per set, `count`
   instances, a PointsNodeMaterial placing each at its own position (size in pixels). */
const NAV_MATS = [];
function pointSprites(pos, col, opts) {
  // pos / col: InstancedBufferAttribute (xyz / rgb); opts: PointsNodeMaterial params
  const { instancedBufferAttribute, texture, vec4 } = THREE.TSL;
  const m = new THREE.PointsNodeMaterial(
    Object.assign(
      { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, fog: false },
      opts
    )
  );
  m.positionNode = instancedBufferAttribute(pos);
  m.colorNode = texture(opts.map).mul(vec4(instancedBufferAttribute(col), 1));
  const sp = new THREE.Sprite(m);
  sp.count = pos.count;
  sp.frustumCulled = false;
  return sp;
}
/* list: [[x, y, z, colour], …] in the parent's frame; blink: { period, duty, phase }; scale: the glow's size in metres;
   o.day: lit by day too (obstruction beacons). Driven by updateLights (main.js): hidden while dark. */
function navLights(parent, list, blink, scale, o) {
  const pos = [],
    col = [],
    c = new THREE.Color();
  list.forEach(l => {
    pos.push(l[0], l[1], l[2]);
    c.setHex(l[3]);
    col.push(c.r, c.g, c.b);
  });
  const pts = pointSprites(
    new THREE.InstancedBufferAttribute(new Float32Array(pos), 3),
    new THREE.InstancedBufferAttribute(new Float32Array(col), 3),
    { size: 8, map: TEX.glow, opacity: 0 }
  );
  pts.material.userData = { obj: pts, scale: scale || 2.4, blink: blink || null, day: !!(o && o.day) };
  NAV_MATS.push(pts.material);
  pts.name = 'lights';
  pts.renderOrder = 5; // named: a dynamic node, kept by modelDone
  parent.add(pts);
  return pts;
}
