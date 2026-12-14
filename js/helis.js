'use strict';
/* ===== Helicopters: the four models and their flights =====
   The view of S.helis (js/ops.js). SIM says what a helicopter is doing — 'ready' / 'out' (t s left) / 'unload' /
   'service' / 'repair' — and HELIS shows it: parked on its pad, spooling up, lifting, leaving the screen, gone,
   coming back in time to touch down as the sortie ends, unloading. Nothing here feeds back into the game: a flight
   that cannot be shown (no pad yet, the pad taken) simply is not, and the reward arrives all the same.
   A helicopter's pad: its home platform's P.pads[slot % n]; one helicopter per pad at a time (HELIS.busy), an idle
   one gives its pad up to one that needs it (the rest are "in the hangar": hidden).
   The models (Danger Close's way: bodies lofted round through stations, glazing set into them, then the kit of
   parts): metres, the nose to +x, standing on y = 0, the origin under the rotor (the heavy one: between its two). */
const HELI_PAINT = {
  // C the paint, C2 fairings and panels, T the trim (stage 9's schemes take this table over)
  light: { C: 0x4b5560, C2: 0x3e4750, T: 0xe2691c },
  medium: { C: 0xd8dcd6, C2: 0xbfc5c0, T: 0xe2691c },
  heavy: { C: 0x55604a, C2: 0x485240, T: 0xdcae1e },
  attack: { C: 0x626a71, C2: 0x50575e, T: 0x2c3035 }
};
const HELI_GLASS = () => M(PAL.glass, { shininess: 70, specular: 0x7090b0 });
/* ---- the parts ---- */
function hTube(p, x0, x1, r0, r1, c, y, z, seg) {
  const m = cyl(p, r1, r0, x1 - x0, seg || 10, c, (x0 + x1) / 2, y, z);
  m.rotation.z = -Math.PI / 2;
  return m;
}
function hWheel(p, x, z, r, w) {
  const m = cyl(p, r, r, w, 12, PAL.black, x, r, z);
  m.rotation.x = Math.PI / 2;
  cyl(p, r * 0.45, r * 0.45, w + 0.04, 8, PAL.steel, x, r, z).rotation.x = Math.PI / 2;
  return m;
}
/* a plate from an outline in the side view ([[x, y], …]), t thick, at z */
function hSlab(p, pts, t, c, z) {
  const s = new THREE.Shape();
  pts.forEach((q, i) => (i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.translate(0, 0, (z || 0) - t / 2);
  const m = shade(new THREE.Mesh(g, mm(c)));
  p.add(m);
  return m;
}
/* a fin: base front, base rear, tip rear, tip front; its top (from f up) in the trim */
function hFin(p, q, t, C, T, f, z) {
  hSlab(p, q, t, C, z);
  if (T == null) return;
  const L = (a, b) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  hSlab(p, [L(q[0], q[3]), L(q[1], q[2]), q[2], q[3]], t + 0.03, T, z);
}
/* a flat pane of glass: the quad q set a little out along its face's normal N */
function hPane(pos, nor, q, N) {
  q = q.map(p => p.clone().addScaledVector(N, 0.02));
  if (new V3().subVectors(q[1], q[0]).cross(new V3().subVectors(q[2], q[0])).dot(N) < 0) q.reverse();
  for (const p of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
    pos.push(p.x, p.y, p.z);
    nor.push(N.x, N.y, N.z);
  }
}
/* a rounded body lofted along x: stations [x, y, w, hb, ht, k] in rising x (y its centre line, w the half width, hb /
   ht down and up from y; the section a superellipse: k 2 an ellipse, higher a box with round corners, o.k for all),
   o.seg points round (from the +z side over the top), the ends closed, o.z: its centre line off to a side.
   o.glass [[x0, x1, a0, a1, na, nx]]: the cells between stations within x0..x1 whose middle is a0..a1 degrees round
   (0 the +z side, 90 the top, 180 the -z side, -90 the bottom) glazed with o.G, a pane every na cells round and nx
   along (1 by default); o.fr of the body round each pane is its frame */
function hLoft(g, st, C, o) {
  o = o || {};
  const seg = o.seg || 16,
    z0 = o.z || 0,
    pos = [],
    idx = [],
    R = [];
  for (const [x, y, w, hb, ht, k] of st) {
    const e = 2 / (k || o.k || 2.5),
      ring = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU,
        ca = Math.cos(a),
        sa = Math.sin(a),
        cz = Math.sign(ca) * Math.abs(ca) ** e,
        cy = Math.sign(sa) * Math.abs(sa) ** e,
        p = new V3(x, y + cy * (cy > 0 ? ht : hb), z0 + cz * w);
      ring.push(p);
      pos.push(p.x, p.y, p.z);
    }
    R.push(ring);
  }
  const n = st.length,
    I = (s, i) => s * seg + (i % seg);
  for (let s = 0; s < n - 1; s++)
    for (let i = 0; i < seg; i++)
      idx.push(I(s, i), I(s + 1, i), I(s, i + 1), I(s + 1, i), I(s + 1, i + 1), I(s, i + 1));
  for (const [s, f] of [
    [0, false],
    [n - 1, true]
  ]) {
    // the ends: a fan round the middle
    const c = pos.length / 3;
    pos.push(st[s][0], st[s][1], z0);
    for (let i = 0; i < seg; i++) f ? idx.push(c, I(s, i + 1), I(s, i)) : idx.push(c, I(s, i), I(s, i + 1));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = shade(new THREE.Mesh(geo, mm(C)));
  g.add(m);
  if (o.glass) {
    const gp = [],
      gn = [],
      fr = o.fr || 0.07,
      am = i => {
        const a = ((i + 0.5) / seg) * 360;
        return a > 270 ? a - 360 : a;
      };
    const pn = (s, i) => {
      // the pane a cell is part of (its entry, its place round and along), null: not glazed
      if (s < 0 || s >= n - 1) return null;
      i = (i + seg) % seg;
      const e = o.glass.findIndex(
        ([x0, x1, a0, a1]) => st[s][0] >= x0 - 1e-6 && st[s + 1][0] <= x1 + 1e-6 && am(i) >= a0 && am(i) <= a1
      );
      if (e < 0) return null;
      const [x0, , a0, , na, nx] = o.glass[e];
      let j = 0,
        r = 0;
      for (let k = 0; k < seg; k++) if (am(k) >= a0 && am(k) < am(i)) j++;
      for (let t = 0; t < s; t++) if (st[t][0] >= x0 - 1e-6) r++;
      return e + ':' + Math.floor(j / (na || 1)) + ':' + Math.floor(r / (nx || 1));
    };
    for (let s = 0; s < n - 1; s++)
      for (let i = 0; i < seg; i++) {
        const P = pn(s, i);
        if (!P) continue;
        const p = [R[s][i], R[s + 1][i], R[s + 1][(i + 1) % seg], R[s][(i + 1) % seg]];
        const N = new V3().subVectors(p[1], p[0]).cross(new V3().subVectors(p[3], p[0]));
        if (N.lengthSq() < 1e-10) continue;
        N.normalize();
        const eu = (p[0].distanceTo(p[1]) + p[3].distanceTo(p[2])) / 2,
          ev = (p[0].distanceTo(p[3]) + p[1].distanceTo(p[2])) / 2;
        const f = (ds, di, len) => (pn(s + ds, i + di) === P ? 0 : Math.min(0.4, fr / Math.max(len, 1e-6))); // a frame only where the pane ends
        const u0 = f(-1, 0, eu),
          u1 = 1 - f(1, 0, eu),
          v0 = f(0, -1, ev),
          v1 = 1 - f(0, 1, ev);
        const L = (u, v) =>
          new V3()
            .addScaledVector(p[0], (1 - u) * (1 - v))
            .addScaledVector(p[1], u * (1 - v))
            .addScaledVector(p[2], u * v)
            .addScaledVector(p[3], (1 - u) * v);
        hPane(gp, gn, [L(u0, v0), L(u1, v0), L(u1, v1), L(u0, v1)], N);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3));
    g.add(shade(new THREE.Mesh(gg, mm(o.G)), false));
  }
  return m;
}
/* how far out the side of a lofted body is (its half width) at x and height y; 0 above or below it */
function hLoftAt(st, x, y, k0) {
  let i = 0;
  while (i < st.length - 2 && st[i + 1][0] < x) i++;
  const a = st[i],
    b = st[i + 1],
    t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1),
    L = j => a[j] + (b[j] - a[j]) * t;
  const yc = L(1),
    ka = a[5] || k0 || 2.5,
    kb = b[5] || k0 || 2.5,
    k = ka + (kb - ka) * t,
    d = Math.abs(y - yc) / (y < yc ? L(3) : L(4));
  return d >= 1 ? 0 : L(2) * (1 - d ** k) ** (1 / k);
}
/* a panel painted on both sides of a lofted body from x0 to x1, y0 to y1, following its curve (a stripe, a door) */
function hSkin(g, st, x0, x1, y0, y1, c, k0) {
  const nx = Math.max(2, Math.ceil((x1 - x0) / 0.5)),
    ny = 3;
  for (const s of [-1, 1]) {
    const pos = [],
      idx = [],
      I = (i, j) => j * (nx + 1) + i;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = x0 + ((x1 - x0) * i) / nx,
          y = y0 + ((y1 - y0) * j) / ny;
        pos.push(x, y, s * (hLoftAt(st, x, y, k0) + 0.025));
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        s > 0
          ? idx.push(I(i, j), I(i + 1, j), I(i, j + 1), I(i + 1, j), I(i + 1, j + 1), I(i, j + 1))
          : idx.push(I(i, j), I(i, j + 1), I(i + 1, j), I(i + 1, j), I(i, j + 1), I(i + 1, j + 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(shade(new THREE.Mesh(geo, mm(c)), false));
  }
}
/* a main rotor (the dynamic node 'rotor' + sfx): the mast, swashplate, hub and grips; its n blades in 'blades' + sfx,
   the blur of them at speed 'disc' + sfx (the flight shows one or the other). dir: which way it turns */
function hRotor(g, sfx, x, y, n, R, chord, dir, phase) {
  const r = node(g, 'rotor' + sfx, x, y, 0, true),
    H = PAL.dark;
  r.userData.dir = dir || 1;
  r.rotation.y = phase || 0;
  cyl(r, 0.1, 0.13, 0.8, 8, H, 0, -0.5, 0);
  cyl(r, 0.4, 0.4, 0.06, 12, H, 0, -0.3, 0);
  cyl(r, 0.26, 0.32, 0.3, 10, H, 0, 0, 0);
  cyl(r, 0.12, 0.2, 0.2, 8, H, 0, 0.25, 0);
  const bl = node(r, 'blades' + sfx, 0, 0, 0, true);
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      h = new THREE.Group();
    h.rotation.y = a;
    r.add(h);
    box(h, 0.6, 0.14, 0.22, H, 0.5, 0, 0);
    strut(h, [0.36, -0.3, 0.14], [0.52, -0.05, 0.16], 0.03, H); // the grip, its pitch link
    const b = new THREE.Group();
    b.rotation.y = a;
    bl.add(b);
    const k = new THREE.Group();
    k.position.x = 0.75;
    k.rotation.z = -0.022;
    b.add(k); // drooping a little at rest
    const L = R - 0.75;
    prism(
      k,
      [
        [0, -chord * 0.5],
        [L * 0.9, -chord * 0.45],
        [L, -chord * 0.2],
        [L, chord * 0.3],
        [L * 0.9, chord * 0.45],
        [0, chord * 0.5]
      ],
      -0.03,
      0.06,
      PAL.black
    );
    box(k, 0.5, 0.065, chord * 0.9, PAL.yellow, L - 0.45, 0, 0); // the tip's band
  }
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(0.4, R, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.2, depthWrite: false })
  );
  disc.name = 'disc' + sfx;
  disc.position.y = 0.04;
  disc.visible = false;
  r.add(disc);
  return r;
}
/* a tail rotor (the dynamic node 'trotor'): n blades in the side view's plane round a hub, it turns about z */
function hTailRotor(g, x, y, z, R, n) {
  const t = node(g, 'trotor', x, y, z, true);
  cyl(t, 0.1, 0.1, 0.3, 8, PAL.dark, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const h = new THREE.Group();
    h.rotation.z = (i * TAU) / n;
    t.add(h);
    box(h, 0.17, R, 0.04, PAL.black, 0, R / 2 + 0.06, 0);
  }
  return t;
}
const hBoth = fn => {
  fn(-1);
  fn(1);
};

/* ---- the four ---- (each returns what the flight needs to know: R the circle it takes up, half its half width,
   nav [x, y, z] the starboard light, tail [x, y] the strobe) */
/* Blackhawk (light): low and wide, a long flat cabin, two engines by the rotor, a tail wheel, the stabilator */
/* a door gun (the user, 2026-12-03: the Blackhawk and the Chinook shoot back when a raid catches them in the air):
   a pintle in the door at (x, y, z), the barrel out to the side s, its ammunition box. RAID.gunships fires them. */
function hDoorGun(p, x, y, z, s) {
  box(p, 0.26, 0.34, 0.3, PAL.dark, x, y - 0.05, z);
  box(p, 0.5, 0.2, 0.24, PAL.black, x, y + 0.12, z + s * 0.2);
  const b = cyl(p, 0.05, 0.045, 1.25, 6, PAL.black, x, y + 0.12, z + s * 0.85);
  b.rotation.x = Math.PI / 2;
  box(p, 0.24, 0.28, 0.3, PAL.steel, x - 0.36, y - 0.08, z + s * 0.08);
}
function heliLight(g, P) {
  const G = HELI_GLASS(),
    D = PAL.dark,
    K = PAL.black,
    bo = node(g, 'body'),
    en = node(g, 'engines'),
    ta = node(g, 'tail'),
    ge = node(g, 'gear'),
    k = 3.4;
  const st = [
    [-7.3, 2.05, 0.14, 0.18, 0.2, 2.2],
    [-3.0, 1.75, 0.5, 0.55, 0.6, 2.4],
    [-2.2, 1.55, 0.95, 0.85, 0.85],
    [-1.2, 1.45, 1.1, 0.95, 0.95],
    [0.3, 1.45, 1.1, 0.95, 0.95],
    [1.8, 1.45, 1.1, 0.95, 0.95],
    [2.6, 1.42, 1.06, 0.92, 0.92],
    [3.3, 1.32, 0.96, 0.82, 0.72],
    [3.9, 1.15, 0.72, 0.62, 0.4],
    [4.3, 1.0, 0.36, 0.34, 0.16]
  ];
  hLoft(bo, st, P.C, {
    k,
    G,
    glass: [
      [3.3, 3.9, 45, 135, 2],
      [2.6, 3.9, 0, 45, 2],
      [2.6, 3.9, 135, 180, 2],
      [-1.2, 1.8, 0, 45, 2],
      [-1.2, 1.8, 135, 180, 2]
    ]
  });
  hSkin(bo, st, -2.4, 2.9, 0.98, 1.2, P.T, k);
  hSkin(bo, st, -6.6, -6.0, 1.75, 2.25, P.T, k); // the stripe, the boom's band
  hLoft(
    en,
    [
      [-2.7, 2.5, 0.25, 0.12, 0.15],
      [-1.8, 2.5, 0.78, 0.2, 0.42],
      [0.9, 2.5, 0.82, 0.2, 0.5],
      [1.7, 2.42, 0.5, 0.12, 0.22]
    ],
    P.C2,
    { k: 3 }
  );
  hBoth(s => {
    hTube(en, -1.9, 0.5, 0.33, 0.33, P.C2, 2.52, s * 0.74);
    hTube(en, 0.5, 0.64, 0.33, 0.27, D, 2.52, s * 0.74);
    hTube(en, 0.62, 0.66, 0.2, 0.2, K, 2.52, s * 0.74, 8); // engine, lip, intake
    box(en, 0.75, 0.32, 0.4, D, -2.2, 2.5, s * 0.84).rotation.y = s * 0.4;
    box(en, 0.1, 0.24, 0.3, K, -2.56, 2.5, s * 1.0).rotation.y = s * 0.4; // the exhaust and its mouth
    box(bo, 3.2, 0.05, 0.05, D, 0.1, 2.3, s * (hLoftAt(st, 0, 2.3, k) + 0.03));
    box(bo, 0.06, 1.5, 0.04, P.C2, -1.2, 1.5, s * 1.12); // the door's rail, its edge
    hWheel(ge, 1.9, s * 1.42, 0.32, 0.24);
    strut(ge, [1.9, 0.34, s * 1.3], [1.9, 1.2, s * 1.0], 0.07, D);
    strut(ge, [1.9, 0.42, s * 1.3], [0.6, 0.85, s * 0.95], 0.05, D);
    strut(bo, [4.1, 1.25, s * 0.35], [4.75, 1.25, s * 0.38], 0.025, D); // pitots
    hDoorGun(bo, 2.15, 1.55, s * 1.1, s); // the door guns, in the gunners' windows
  });
  box(bo, 0.5, 0.18, 0.22, D, 1.5, 2.36, 0.9);
  strut(bo, [1.5, 2.3, 0.9], [1.5, 2.3, 1.3], 0.035, D); // the hoist
  strut(bo, [3.0, 2.3, 0], [2.6, 2.8, 0], 0.035, D);
  strut(bo, [-1.0, 0.5, 0], [-1.0, 0.25, 0], 0.05, D); // wire cutter, cargo hook
  hFin(
    ta,
    [
      [-6.3, 2.15],
      [-7.3, 2.0],
      [-8.2, 4.2],
      [-7.5, 4.2]
    ],
    0.2,
    P.C,
    P.T,
    0.72
  );
  prism(
    ta,
    [
      [-7.6, -1.55],
      [-6.7, -1.55],
      [-6.7, 1.55],
      [-7.6, 1.55]
    ],
    2.2,
    0.08,
    P.C
  ); // the stabilator
  box(ta, 3.6, 0.08, 0.12, P.C2, -4.9, 2.2, 0).rotation.z = -0.07;
  strut(ta, [-4.0, 2.2, 0], [-4.3, 2.75, 0], 0.03, D);
  strut(ta, [-5.4, 2.25, 0], [-5.6, 2.65, 0], 0.03, D); // the shaft's cover, antennas
  hWheel(ge, -5.3, 0, 0.2, 0.16);
  strut(ge, [-5.3, 0.22, 0], [-5.0, 1.56, 0], 0.06, D);
  hRotor(g, '', 0, 3.5, 4, 5.9, 0.42, 1);
  hTailRotor(g, -7.85, 3.95, 0.24, 1.05, 4);
  return { R: 5.9, half: 1.1, belly: 0.5, nav: [0.4, 1.5, 1.14], tail: [-8.0, 4.3], guns: [2.15, 1.67, 2.5] }; // guns: a muzzle (x, y, |z|): one each side
}
/* Puma (medium): a tall cabin with a row of windows, a glazed nose, the engines over its front, gear fairings on the
   sides, the boom set high */
function heliMedium(g, P) {
  const G = HELI_GLASS(),
    D = PAL.dark,
    K = PAL.black,
    bo = node(g, 'body'),
    en = node(g, 'engines'),
    ta = node(g, 'tail'),
    ge = node(g, 'gear'),
    k = 3;
  const st = [
    [-8.8, 2.75, 0.15, 0.2, 0.22, 2.2],
    [-4.6, 2.5, 0.5, 0.5, 0.55, 2.4],
    [-3.4, 2.1, 1.0, 1.1, 0.95],
    [-2.4, 1.9, 1.25, 1.2, 1.2],
    [-1.25, 1.9, 1.25, 1.2, 1.2],
    [-0.1, 1.9, 1.25, 1.2, 1.2],
    [1.05, 1.9, 1.25, 1.2, 1.2],
    [2.6, 1.9, 1.25, 1.2, 1.2],
    [3.6, 1.8, 1.2, 1.1, 1.05],
    [4.4, 1.6, 1.0, 0.9, 0.7],
    [5.0, 1.4, 0.7, 0.65, 0.35],
    [5.4, 1.2, 0.35, 0.35, 0.15]
  ];
  hLoft(bo, st, P.C, {
    k,
    G,
    glass: [
      [3.6, 5.0, 45, 135, 2, 2],
      [2.6, 5.0, 0, 45, 2],
      [2.6, 5.0, 135, 180, 2],
      [4.4, 5.0, -45, 0, 2],
      [4.4, 5.0, 180, 225, 2],
      [-2.4, 1.05, 0, 45, 2],
      [-2.4, 1.05, 135, 180, 2]
    ]
  });
  hSkin(bo, st, -3.0, 3.4, 1.0, 1.5, P.T, k);
  hSkin(bo, st, -7.6, -6.8, 2.4, 3.0, P.T, k);
  hLoft(
    en,
    [
      [-2.9, 3.2, 0.3, 0.1, 0.2],
      [-1.8, 3.25, 0.85, 0.2, 0.6],
      [1.4, 3.25, 0.9, 0.2, 0.65],
      [2.4, 3.2, 0.72, 0.15, 0.42],
      [2.9, 3.15, 0.4, 0.1, 0.15]
    ],
    P.C2,
    { k: 3 }
  );
  hBoth(s => {
    hTube(en, 2.35, 2.75, 0.3, 0.26, D, 3.42, s * 0.36);
    hTube(en, 2.74, 2.78, 0.19, 0.19, K, 3.42, s * 0.36, 8); // the intakes
    box(en, 0.8, 0.34, 0.36, D, -1.7, 3.5, s * 0.8).rotation.y = s * 0.35;
    box(en, 0.1, 0.26, 0.28, K, -2.1, 3.5, s * 0.95).rotation.y = s * 0.35; // the exhausts
    hLoft(
      ge,
      [
        [-3.0, 1.0, 0.12, 0.2, 0.2],
        [-2.1, 1.0, 0.42, 0.42, 0.4],
        [-0.5, 1.0, 0.42, 0.42, 0.4],
        [0.3, 1.0, 0.12, 0.2, 0.2]
      ],
      P.C2,
      { k: 2.6, z: s * 1.45, seg: 10 }
    ); // the gear's fairing
    hWheel(ge, -1.3, s * 1.5, 0.38, 0.3);
    strut(ge, [-1.3, 0.4, s * 1.5], [-1.3, 0.9, s * 1.5], 0.08, D);
    hWheel(ge, 3.6, s * 0.17, 0.28, 0.16);
    box(bo, 3.4, 0.05, 0.05, D, -0.4, 2.98, s * (hLoftAt(st, 0, 2.98, k) + 0.03));
    box(bo, 0.06, 2.0, 0.04, P.C2, -0.1, 1.95, s * 1.27);
    box(bo, 0.06, 2.0, 0.04, P.C2, 2.5, 1.95, s * 1.27); // the door: its rail and edges
    strut(bo, [5.2, 1.3, s * 0.3], [5.85, 1.3, s * 0.33], 0.025, D);
  });
  strut(ge, [3.6, 0.3, 0], [3.6, 0.85, 0], 0.08, D);
  box(bo, 0.55, 0.2, 0.24, D, 1.6, 3.12, 1.05);
  strut(bo, [1.6, 3.05, 1.0], [1.6, 3.05, 1.5], 0.04, D); // the hoist
  ball(bo, 0.26, P.C2, 5.5, 1.05, 0);
  strut(bo, [0, 0.72, 0], [0, 0.45, 0], 0.05, D); // the radar's nose, the cargo hook
  hFin(
    ta,
    [
      [-7.7, 2.9],
      [-8.8, 2.6],
      [-10.0, 5.1],
      [-9.2, 5.1]
    ],
    0.24,
    P.C,
    P.T,
    0.7
  );
  prism(
    ta,
    [
      [-9.6, -2.0],
      [-8.7, -2.0],
      [-8.6, 0],
      [-9.6, 0]
    ],
    4.3,
    0.09,
    P.C
  ); // the tailplane, to port only
  hSlab(
    ta,
    [
      [-7.4, 2.5],
      [-8.6, 2.5],
      [-8.9, 1.9],
      [-8.4, 1.9]
    ],
    0.12,
    P.C2
  );
  strut(ta, [-8.6, 1.9, 0], [-8.9, 1.55, 0], 0.04, D); // the ventral fin, the tail skid
  box(ta, 3.6, 0.09, 0.14, P.C2, -6.4, 2.98, 0).rotation.z = -0.06;
  strut(ta, [-5.2, 3.0, 0], [-5.5, 3.6, 0], 0.03, D);
  strut(ta, [3.0, 3.0, 0], [2.8, 3.5, 0], 0.03, D);
  hRotor(g, '', 0, 4.35, 4, 7.1, 0.5, 1);
  hTailRotor(g, -9.6, 4.75, 0.3, 1.3, 5);
  return { R: 7.1, half: 1.6, belly: 0.7, nav: [0.4, 1.9, 1.3], tail: [-9.7, 5.2] };
}
/* Chinook (heavy): a long box of a body, a rotor on a pylon at each end turning against each other, the engines on the
   rear pylon's sides, fuel pods along the sides, four gear legs, the ramp under the tail */
function heliHeavy(g, P) {
  const G = HELI_GLASS(),
    D = PAL.dark,
    K = PAL.black,
    bo = node(g, 'body'),
    en = node(g, 'engines'),
    ge = node(g, 'gear'),
    k = 4;
  const st = [
    [-5.95, 2.65, 0.95, 0.45, 0.7],
    [-5.0, 2.25, 1.35, 1.0, 1.05],
    [-3.6, 2.05, 1.45, 1.3, 1.3],
    [0, 2.05, 1.45, 1.3, 1.3],
    [3.2, 2.05, 1.45, 1.3, 1.3],
    [4.2, 2.0, 1.4, 1.25, 1.2],
    [5.0, 1.8, 1.2, 1.05, 0.85],
    [5.6, 1.55, 0.85, 0.75, 0.45],
    [5.95, 1.35, 0.4, 0.4, 0.2]
  ];
  hLoft(bo, st, P.C, {
    k,
    G,
    glass: [
      [4.2, 5.6, 45, 135, 2, 2],
      [4.2, 5.6, 0, 45, 2],
      [4.2, 5.6, 135, 180, 2],
      [5.0, 5.6, -45, 0, 2],
      [5.0, 5.6, 180, 225, 2]
    ]
  });
  hSkin(bo, st, -4.6, 4.0, 2.85, 3.05, P.T, k);
  hLoft(
    bo,
    [
      [2.5, 3.35, 0.3, 0.1, 0.2],
      [3.3, 3.4, 0.62, 0.2, 0.8],
      [4.7, 3.4, 0.62, 0.2, 1.0],
      [5.3, 3.3, 0.35, 0.15, 0.4]
    ],
    P.C,
    { k: 2.6 }
  ); // the front pylon
  hLoft(
    bo,
    [
      [-6.2, 3.6, 0.22, 0.5, 1.5],
      [-5.3, 3.4, 0.55, 0.4, 2.4],
      [-3.9, 3.4, 0.6, 0.3, 2.45],
      [-2.9, 3.4, 0.42, 0.2, 1.2],
      [-2.2, 3.35, 0.2, 0.1, 0.3]
    ],
    P.C,
    { k: 2.6 }
  ); // the rear one
  box(bo, 5.6, 0.3, 0.55, P.C2, -0.1, 3.42, 0); // the shaft's tunnel
  box(bo, 2.5, 0.07, 2.3, P.C2, -4.85, 1.4, 0).rotation.z = -0.555; // the ramp
  hBoth(s => {
    hLoft(
      bo,
      [
        [-4.7, 1.15, 0.1, 0.3, 0.3],
        [-3.9, 1.15, 0.42, 0.5, 0.5],
        [2.5, 1.15, 0.42, 0.5, 0.5],
        [3.3, 1.15, 0.1, 0.3, 0.3]
      ],
      P.C2,
      { k: 3, z: s * 1.55, seg: 10 }
    ); // the fuel pod
    for (const x of [-3.0, -1.5, 0, 1.5, 3.0])
      cyl(bo, 0.24, 0.24, 0.05, 10, G, x, 2.5, s * 1.46).rotation.x = Math.PI / 2; // portholes
    hTube(en, -5.5, -3.6, 0.4, 0.42, P.C2, 3.85, s * 1.18);
    hTube(en, -3.6, -3.42, 0.42, 0.34, D, 3.85, s * 1.18);
    hTube(en, -3.44, -3.4, 0.25, 0.25, K, 3.85, s * 1.18, 8);
    hTube(en, -5.9, -5.5, 0.3, 0.38, D, 3.85, s * 1.18);
    strut(en, [-4.5, 3.85, s * 0.8], [-4.5, 3.9, s * 0.4], 0.12, P.C2); // its exhaust, its pylon
    for (const x of [3.0, -3.4]) {
      hWheel(ge, x, s * 1.6, 0.4, 0.3);
      strut(ge, [x, 0.4, s * 1.55], [x, 0.8, s * 1.55], 0.09, D);
    }
    strut(bo, [5.75, 1.45, s * 0.3], [6.3, 1.45, s * 0.33], 0.025, D);
    hDoorGun(bo, 3.75, 2.15, s * 1.45, s); // the door guns, forward
  });
  strut(bo, [0, 0.76, 0], [0, 0.48, 0], 0.06, D);
  strut(bo, [1.2, 3.55, 0], [1.0, 4.1, 0], 0.03, D);
  strut(bo, [-1.2, 3.55, 0], [-1.4, 4.1, 0], 0.03, D);
  hRotor(g, '', 4.4, 4.8, 3, 6.85, 0.55, 1);
  hRotor(g, '2', -4.5, 6.15, 3, 6.85, 0.55, -1, Math.PI / 3);
  return { R: 11.3, half: 2.0, belly: 0.75, nav: [0, 2.1, 1.5], tail: [-5.2, 6.0], guns: [3.75, 2.27, 2.85] };
}
/* Viper (attack): narrow, two seats one behind the other under a stepped canopy, stub wings with their load, a gun
   under the chin, on skids */
function heliAttack(g, P) {
  const G = HELI_GLASS(),
    D = PAL.dark,
    K = PAL.black,
    bo = node(g, 'body'),
    en = node(g, 'engines'),
    wi = node(g, 'wings'),
    ta = node(g, 'tail'),
    ge = node(g, 'gear'),
    k = 2.6;
  const st = [
    [-7.6, 2.0, 0.12, 0.16, 0.18],
    [-3.2, 1.75, 0.38, 0.5, 0.5],
    [-2.2, 1.6, 0.52, 0.7, 0.7],
    [-0.8, 1.55, 0.56, 0.75, 0.9],
    [0.6, 1.55, 0.56, 0.75, 1.42],
    [1.6, 1.5, 0.56, 0.7, 1.36],
    [2.6, 1.45, 0.53, 0.65, 1.0],
    [3.4, 1.4, 0.48, 0.6, 0.74],
    [4.2, 1.3, 0.38, 0.45, 0.3],
    [4.9, 1.2, 0.2, 0.25, 0.15],
    [5.3, 1.15, 0.08, 0.1, 0.08]
  ];
  hLoft(bo, st, P.C, { k, G, fr: 0.06, glass: [[0.6, 4.2, 22, 158, 3]] });
  hSkin(bo, st, -6.9, -6.4, 1.75, 2.2, P.T, k);
  hSkin(bo, st, -2.0, 3.6, 1.0, 1.14, P.T, k);
  hLoft(
    en,
    [
      [-2.7, 2.45, 0.2, 0.1, 0.15],
      [-1.7, 2.45, 0.5, 0.25, 0.42],
      [0.1, 2.5, 0.5, 0.25, 0.5],
      [0.7, 2.55, 0.3, 0.1, 0.2]
    ],
    P.C2,
    { k: 2.6 }
  );
  hBoth(s => {
    hTube(en, -2.3, -0.3, 0.34, 0.36, P.C2, 2.2, s * 0.62);
    hTube(en, -0.3, -0.16, 0.36, 0.28, D, 2.2, s * 0.62);
    hTube(en, -0.18, -0.14, 0.2, 0.2, K, 2.2, s * 0.62, 8);
    box(en, 0.6, 0.3, 0.34, D, -2.5, 2.3, s * 0.66).rotation.z = -0.35; // the exhaust, turned up
    prism(
      wi,
      [
        [-0.7, s * 0.45],
        [0.5, s * 0.45],
        [0.25, s * 2.25],
        [-0.55, s * 2.25]
      ],
      1.45,
      0.12,
      P.C
    ); // the stub wing
    hTube(wi, -1.0, 0.6, 0.25, 0.25, D, 1.15, s * 1.45, 8);
    hTube(wi, 0.6, 0.64, 0.2, 0.2, K, 1.15, s * 1.45, 8);
    box(wi, 0.5, 0.2, 0.06, P.C2, -0.2, 1.38, s * 1.45); // the rocket pod on its pylon
    for (const z of [-0.14, 0.14]) hTube(wi, -0.9, 0.5, 0.075, 0.075, P.C2, 1.18, s * 2.0 + z, 6);
    box(wi, 0.9, 0.08, 0.4, D, -0.2, 1.3, s * 2.0); // two missiles on their rack
    hTube(wi, -0.9, 0.6, 0.06, 0.06, P.C2, 1.6, s * 2.27, 6); // the tip's rail
    hTube(ge, -1.7, 2.7, 0.07, 0.07, D, 0.07, s * 1.0, 6);
    strut(ge, [2.7, 0.07, s * 1.0], [3.1, 0.3, s * 1.0], 0.07, D); // the skid, its toe
    for (const x of [1.9, -0.9]) strut(ge, [x, 0.1, s * 1.0], [x, 1.0, s * 0.42], 0.06, D);
    prism(
      ta,
      [
        [-6.5, s * 0.1],
        [-5.8, s * 0.1],
        [-6.0, s * 1.25],
        [-6.5, s * 1.25]
      ],
      2.0,
      0.07,
      P.C
    );
    box(ta, 0.6, 0.5, 0.05, P.C, -6.25, 2.05, s * 1.25); // the tailplane and its end plate
  });
  cyl(bo, 0.24, 0.2, 0.3, 10, D, 3.7, 0.72, 0);
  hTube(bo, 3.75, 5.0, 0.055, 0.055, K, 0.62, 0, 6); // the turret and its gun
  ball(bo, 0.24, D, 5.35, 1.1, 0);
  box(bo, 0.3, 0.2, 0.34, D, 0.75, 3.0, 0); // the nose sight, a sensor on the roof
  hFin(
    ta,
    [
      [-6.4, 2.1],
      [-7.6, 1.95],
      [-8.5, 4.2],
      [-7.8, 4.2]
    ],
    0.18,
    P.C,
    P.T,
    0.74
  );
  strut(ta, [-7.1, 1.85, 0], [-7.6, 1.1, 0], 0.045, D);
  box(ta, 3.4, 0.07, 0.1, P.C2, -4.9, 2.15, 0).rotation.z = -0.055;
  strut(ta, [-4.6, 2.15, 0], [-4.9, 2.7, 0], 0.03, D);
  hRotor(g, '', 0, 3.55, 4, 6.2, 0.46, 1);
  hTailRotor(g, -8.1, 3.95, 0.22, 1.05, 4);
  return { R: 6.2, half: 1.0, belly: 0.8, nav: [-0.1, 1.55, 2.3], tail: [-8.3, 4.3] };
}
const HELI_BUILD = { light: heliLight, medium: heliMedium, heavy: heliHeavy, attack: heliAttack };
/* A helicopter facing +x, standing on y = 0. Dynamic nodes: 'rotor' (→ 'blades', 'disc'; the heavy one a second set
   with the suffix 2), 'trotor' (not the heavy one). userData: R (the circle it takes up), half, belly */
function buildHeli(type, paint) {
  PAINT_KIND = 2; // its paint is the helicopters' (js/models.js): back to 1 once it is merged
  const g = new THREE.Group(),
    u = HELI_BUILD[type](g, paint || HELI_PAINT[type]);
  navLights(
    g,
    [
      [u.nav[0], u.nav[1], -u.nav[2], 0xff3020],
      [u.nav[0], u.nav[1], u.nav[2], 0x40ff60]
    ],
    null,
    1.3
  );
  navLights(g, [[u.tail[0], u.tail[1], 0, 0xffffff]], { period: 1.1, duty: 0.12 }, 1.8);
  modelDone(g);
  PAINT_KIND = 1;
  Object.assign(g.userData, u);
  g.rotation.order = 'YZX';
  return g;
}

/* what stands round a helicopter under repair (the user, 2026-12-03): a work stand with steps by the engine, a tool
   cart, a generator with its lamp, a panel taken off, cones. Built once a helicopter, in its own frame (nose +x,
   `half` its half-length); shown while it is parked and being repaired. */
function repairKit(half) {
  const g = new THREE.Group(),
    s = node(g, 'kit'),
    z = 3.3;
  box(s, 2.4, 0.12, 1.3, PAL.yellow, 0.4, 2.2, z);
  for (const [x, zz] of [
    [-0.7, z - 0.55],
    [1.5, z - 0.55],
    [-0.7, z + 0.55],
    [1.5, z + 0.55]
  ])
    box(s, 0.1, 2.2, 0.1, PAL.steel, x, 1.1, zz); // the work stand
  for (const x of [-0.75, 1.55]) box(s, 0.06, 0.9, 1.3, PAL.steel, x, 2.7, z);
  box(s, 2.4, 0.06, 0.06, PAL.steel, 0.4, 3.15, z + 0.62);
  for (let k = 0; k < 5; k++) box(s, 0.9, 0.07, 0.3, PAL.steel, 2.0 + k * 0.32, 1.95 - k * 0.42, z); // its steps
  box(s, 1.3, 0.8, 0.7, PAL.red, 1.6, 0.75, -z - 0.3);
  box(s, 1.4, 0.06, 0.8, PAL.dark, 1.6, 1.18, -z - 0.3);
  for (const x of [1.1, 2.1]) cyl(s, 0.16, 0.16, 0.12, 8, PAL.black, x, 0.16, -z - 0.3).rotation.x = Math.PI / 2; // the tool cart
  box(s, 1.5, 0.9, 0.9, PAL.green, -half * 0.45, 0.5, -z - 0.6);
  cyl(s, 0.05, 0.05, 2.6, 6, PAL.steel, -half * 0.45 + 0.5, 2.2, -z - 0.6);
  box(s, 0.7, 0.4, 0.14, PAL.white, -half * 0.45 + 0.5, 3.4, -z - 0.5); // the generator and its lamp
  const p = box(s, 1.6, 0.06, 1.0, PAL.white, -1.2, 0.08, z + 1.4);
  p.rotation.y = 0.5; // a panel taken off
  for (const [x, zz] of [
    [half * 0.75, z + 1.2],
    [half * 0.75, -z - 1.2],
    [-half * 0.7, z + 1.2]
  ]) {
    taper(s, 0.5, 0.75, 0.5, PAL.orange, x, 0.4, zz, 0.2, 0.2);
    box(s, 0.6, 0.06, 0.6, PAL.orange, x, 0.03, zz);
  } // cones
  return modelDone(g);
}
/* an attack helicopter in a raid (HELIS.capStep): m/s fast / round the base / sliding; rad/s its nose turns fast and
   onto a target, its course comes round; m off the raider it slides round, and how far out it starts to slow; s on
   one raider; rad off the nose its gun bears; m it looks for one; × the base's round it may stray; s of quiet / of an
   empty sky before it lands */
const CAP = {
  fast: 30,
  round: 22,
  slow: [9, 13],
  turn: 1.1,
  yawRate: 1.5,
  course: 1.2,
  ring: [50, 80],
  brake: 55,
  hold: [8, 14],
  cone: 0.5,
  reach: 420,
  leash: 2.6,
  quiet: 8,
  idle: 6
};
const FLY = { spool: 4, lift: 4, rise: 14, depart: 13, arrive: 15, descend: 5, cruise: 75 };
FLY.lead = FLY.arrive + FLY.descend; // an inbound flight starts this long before its sortie ends
FLY.lower = 4;
FLY.hang = 6.5;
FLY.over = 9;
FLY.hop = [6, 14];
FLY.sling = FLY.lower + FLY.hop[1]; // a slung load: set down on a deck first (so much earlier in), then the hop home
const MED = { down: 5, stay: 6, up: 3.5 }; // s: down on the medbay's pad, the wounded taken off, up again
FLY.med = MED.down + MED.stay + MED.up + FLY.hop[1]; // a sortie that failed comes in so much earlier when there is a medbay pad (the longest hop home counted)
const _hp = new V3(),
  _hq = new V3(),
  _hv = new V3(),
  _hf = new V3();
/* The ways out and home (the user, 2026-12-03: flights worth watching). A route is a manoeuvre near the pad — flown at
   ROUTE_V m/s — and then the run to (or from) beyond the frame as before:
     direct   straight, as it always was
     orbit    once round its own platform, over the water between it and its neighbours
     spiral   a corkscrew climb by the pad: a circle through it, out over the sea (coming home: down it)
     slalom   S-turns on the way
     skim     over the base, then down to the wave tops and away low, spray under it
     bridges  down into the lane between two platforms and under their gangway (and whatever gangways lie on along it)
   No way has a corner in it (the nose would turn in jerks): the spiral, the slalom and the bridges are drawn point by point; the
   others are a curve through a few points (Catmull-Rom, ROUTE_STEPS steps a span), laid out again in even steps of
   2.5 m and eased (ROUTE_EASE passes: some 6 m either way, so a way passes near its points, not through them).
   ROUTE_PTS is the room for a way's points (the longest: a skim out of a big base).
   `t` is what a manoeuvre adds to a homecoming (it comes into the frame that much earlier and still touches down as
   its sortie ends). The Chinook is too heavy for the tight ones (ROUTE_HEAVY). A helicopter coming home damaged, with
   a load slung under it, or back from a short hop flies direct. A view only: nothing here reaches the game. */
const ROUTES = {
    direct: { t: 0 },
    orbit: { t: 13 },
    spiral: { t: 9 },
    slalom: { t: 10 },
    skim: { t: 8 },
    bridges: { t: 11 }
  },
  ROUTE_V = 24,
  ROUTE_STEPS = 16,
  ROUTE_EASE = 12,
  ROUTE_PTS = 400,
  ROUTE_HEAVY = ['direct', 'orbit', 'skim'],
  ROUTE_PLAIN = 0.28,
  BRIDGE_RUN = 460,
  ORBIT_Y = 36; // BRIDGE_RUN: m of lane either way of a gangway that must be clear to fly under it; ORBIT_Y: m over the main deck an orbit keeps at least (over crane booms and flare booms)   // ROUTE_PLAIN: how often it just flies straight
const HELIS = {
  list: [],
  busy: new Map(),
  want: new Set(),
  cargoGeo: null,
  /* a view object per helicopter in the state */
  sync() {
    const S = GAME.S;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const V = this.list[k];
      if (!S.helis.some(h => h.id === V.id && h.type === V.type)) {
        this.free(V);
        this.unview(V);
        this.list.splice(k, 1);
      }
    }
    for (const h of S.helis)
      if (!this.list.some(V => V.id === h.id)) {
        const g = buildHeli(h.type, PAINT.heliPaint(h.type));
        g.visible = false;
        scene.add(g);
        const V = {
          id: h.id,
          type: h.type,
          g,
          ph: 'away',
          t: 0,
          rot: 0,
          pad: null,
          from: new V3(),
          to: new V3(),
          rotors: ['', '2']
            .map(x => ({
              r: g.getObjectByName('rotor' + x),
              blades: g.getObjectByName('blades' + x),
              disc: g.getObjectByName('disc' + x)
            }))
            .filter(o => o.r),
          disc: g.getObjectByName('disc'),
          tr: g.getObjectByName('trotor'),
          cargo: null,
          figs: [],
          extra: [],
          smoke: 0,
          unloaded: true,
          kind: null,
          ok: true,
          navs: []
        };
        g.traverse(o => {
          if (o.name === 'lights') V.navs.push(o);
        });
        this.list.push(V);
      }
  },
  /* every model made again (a new colour scheme): the views are dropped, sync makes them anew where the state says */
  repaint() {
    for (const V of this.list) this.unview(V);
    this.list.length = 0;
    this.busy.clear();
    this.want.clear();
  },
  /* a view taken off the scene: its model, its lights (out of NAV_MATS), its container and figures */
  unview(V) {
    V.g.traverse(o => {
      const k = NAV_MATS.indexOf(o.material);
      if (k >= 0) NAV_MATS.splice(k, 1);
    });
    V.g.removeFromParent();
    disposeTree(V.g);
    V.extra.forEach(m => {
      m.removeFromParent();
      if (m.isGroup) disposeTree(m);
    });
  },
  /* the pad a helicopter calls home: { key, x, y, z, r } or null (its platform is not built, or has no pad) */
  padOf(h) {
    const P = PLATFORMS.find(p => p.i === h.i && p.j === h.j && p.stage == null);
    if (!P || !P.pads.length) return null;
    const k = h.slot % P.pads.length,
      p = P.pads[k];
    return { key: h.i + ',' + h.j + ':' + k, x: P.group.position.x + p.x, y: p.y, z: P.group.position.z + p.z, r: p.r };
  },
  /* `need` false: it has nothing to do there (ready, in the hangar), so it takes a free pad and asks nobody off a taken one —
     two idle ones on one pad used to turn each other out every other frame (the user, 2026-12-03) */
  claim(V, pad, need = true) {
    if (!pad) return false;
    const o = this.busy.get(pad.key);
    if (o != null && o !== V.id) {
      if (need) this.want.add(pad.key);
      return false;
    }
    this.busy.set(pad.key, V.id);
    V.pad = pad;
    return true;
  },
  free(V) {
    if (V.pad && this.busy.get(V.pad.key) === V.id) this.busy.delete(V.pad.key);
    V.pad = null;
  },
  /* where it leaves the screen / comes from: its own bearing, well beyond the frame */
  far(V, out) {
    const a = V.id * 2.399 + 0.7,
      D = Math.min(BOUNDS.span, VIEW_FIT) * 0.5 + ENV.viewH * 1.5;
    return out.set(CAM_TGT.x + Math.cos(a) * D, FLY.cruise, CAM_TGT.z + Math.sin(a) * D);
  }, // from where the view is: the base may be far wider than the frame
  face(V, dx, dz, k) {
    if (dx * dx + dz * dz > 1e-6) V.g.rotation.y += angleWrap(Math.atan2(-dz, dx) - V.g.rotation.y) * Math.min(1, k);
  },
  update(dt) {
    if (!GAME.on) return;
    if (
      this.list.length !== GAME.S.helis.length ||
      this.list.some((V, k) => {
        const h = GAME.S.helis.find(h => h.id === V.id);
        return !h || h.type !== V.type;
      })
    )
      this.sync();
    const wanted = this.want;
    this.want = new Set();
    for (const V of this.list) {
      const h = GAME.S.helis.find(x => x.id === V.id),
        g = V.g;
      if (!h) continue;
      const pad = this.padOf(h),
        out = h.st === 'out';
      V.t += dt;
      if (!out) V.rin = null; // a way home picked for a sortie whose landing was never shown is not the next sortie's
      if (V.pad && pad && V.pad.key === pad.key) Object.assign(V.pad, pad); // the platform may have been rebuilt (another key: it has been based elsewhere and has yet to fly there)
      switch (V.ph) {
        case 'away': // not on screen: flying its sortie, or in the hangar
          g.visible = false;
          const sling = out && !!pad && h.c.kind === 'supply' && h.c.ok && V.type !== 'attack'; // a load to set down first: it comes in earlier
          if (out && !V.rin) V.rin = this.pickRoute(V, !h.c.ok || sling || !pad || h.c.time < 120); // how it will come home: known ahead, a manoeuvre takes time
          const more = out ? this.routeT(V.rin) : 0,
            med = out && !!pad && !h.c.ok && h.t > FLY.med + FLY.descend + 4 ? this.medOf(pad, V) : null; // hit: its wounded go off at the medbay first
          if (out && h.t > FLY.lead + more + (sling ? FLY.sling : med ? FLY.med : 0) + 1) {
            if (h.c.time - h.t < 1.5 && this.claim(V, pad)) this.place(V, 'spool');
          } else if (out) {
            const drop = sling ? this.dropOf(pad, V) : null;
            if (!drop && !med && h.t > FLY.lead + more + 1) break;
            if (this.claim(V, pad)) {
              V.kind = h.c.kind;
              V.ok = h.c.ok;
              V.drop = drop;
              V.med = drop ? null : med;
              this.far(V, V.from);
              this.cargoOn(V);
              if (drop) {
                V.hopT = clamp(Math.hypot(drop.x - pad.x, drop.z - pad.z) / 22, FLY.hop[0], FLY.hop[1]);
                V.to.set(drop.x, drop.y + FLY.hang + FLY.over, drop.z);
                V.T = Math.max(4, h.t - FLY.descend - FLY.lower - V.hopT);
              } else if (V.med) {
                V.hopT = clamp(Math.hypot(med.x - pad.x, med.z - pad.z) / 22, FLY.hop[0], FLY.hop[1]);
                V.to.set(med.x, med.y + FLY.rise, med.z);
                V.T = Math.max(4, h.t - FLY.descend - MED.down - MED.stay - MED.up - V.hopT);
              } else {
                V.to.set(pad.x, pad.y + FLY.rise, pad.z);
                V.T = Math.max(4, h.t - FLY.descend);
              }
              this.path(V, V.rin, V.to);
              if (V.T - V.Tm < 6) this.path(V, 'direct', V.to); // no time left for it (the page came back late): straight in
              V.rin = null;
              V.snap = true;
              this.go(V, 'inbound');
            }
          } else if (this.claim(V, pad, h.st !== 'ready')) {
            this.place(V, 'parked');
            V.rot = h.st === 'unload' ? 0.5 : 0;
          }
          break;
        case 'parked':
          if (!pad) {
            this.free(V);
            this.go(V, 'away');
            break;
          }
          if (h.st === 'move' && V.pad.key !== pad.key) {
            V.ferry = true;
            V.kind = null;
            V.ok = true;
            V.unloaded = true;
            this.go(V, 'spool');
            break;
          } // based elsewhere: up, over to its new pad, down
          if (V.pad.key !== pad.key) {
            this.free(V);
            this.go(V, 'away');
            break;
          } // (it got there unseen)
          g.position.set(pad.x, pad.y, pad.z);
          g.rotation.z = 0;
          V.rot = Math.max(0, V.rot - dt / 9);
          if (h.hit && !RAID.veiledHeli(h.id) && (V.smoke -= dt) <= 0) {
            V.smoke = 0.2;
            FX.smoke.spawn(_hp.copy(g.position).setY(g.position.y + 2.5), {
              s0: 1.5,
              s1: 8,
              life: 4,
              a0: 0.45,
              color: 0x2a2a2a,
              v: _hv.set(rand(-1, 1), 2, rand(-1, 1)),
              drag: 0.3
            });
          } // hit in a raid
          this.unload(V, h, dt);
          if (out && h.c.time - h.t < h.c.time * 0.5)
            this.go(V, 'spool'); // just sent out (not: touched down a moment early)
          else if (
            h.st === 'ready' &&
            !h.hit &&
            HELI[V.type].combat &&
            RAID.phase === 'wave' &&
            RAID.quiet < 1 &&
            RAID.alive().length
          ) {
            V.cap = true;
            V.idle = 0;
            this.go(V, 'spool');
          } // a raid: up to meet it, for as long as it is fought (the user, 2026-12-03: it landed after the first wave's 52 s and sat through the rest)
          else if (h.st === 'ready' && V.rot === 0 && wanted.has(V.pad.key)) {
            this.free(V);
            this.go(V, 'away');
          } // another needs the pad: into the hangar
          break;
        case 'spool':
          V.rot = Math.min(1, V.rot + dt / FLY.spool);
          if (V.t >= FLY.spool) {
            V.from.copy(g.position);
            this.go(V, 'lift');
          }
          break;
        case 'lift': {
          const k = smoothstep(0, 1, V.t / FLY.lift);
          g.position.y = V.from.y + FLY.rise * k;
          if (V.t >= FLY.lift && V.cap) {
            V.capA = Math.atan2(g.position.z - CAM_TGT.z, g.position.x - CAM_TGT.x);
            V.capR = Math.hypot(g.position.x - CAM_TGT.x, g.position.z - CAM_TGT.z);
            V.capC = CAM_TGT.clone();
            V.cv = null;
            this.go(V, 'cap');
          } else if (V.t >= FLY.lift && V.ferry) {
            V.ferry = false;
            this.free(V);
            if (!pad || !this.claim(V, pad)) {
              this.go(V, 'away');
              break;
            } // its new pad is taken just now: it turns up there once it is free
            V.from.copy(g.position);
            V.to.set(pad.x, pad.y + FLY.rise, pad.z);
            V.hopT = clamp(Math.hypot(pad.x - g.position.x, pad.z - g.position.z) / MOVE_T[3], MOVE_T[1], MOVE_T[2]);
            V.drop = null;
            this.go(V, 'hop');
          } else if (V.t >= FLY.lift) {
            V.from.copy(g.position);
            this.path(V, this.pickRoute(V, false), V.from);
            V.T = V.Tm + FLY.depart;
            this.go(V, 'depart');
          }
          break;
        }
        case 'cap': {
          // an attack helicopter up for as long as a raid is fought (CAP, capStep): it goes for a raider, slides round it with its nose on it, then for the next
          const over =
            RAID.phase !== 'wave' ||
            RAID.quiet > CAP.quiet ||
            h.st !== 'ready' ||
            !pad ||
            (V.idle = RAID.alive().length ? 0 : (V.idle || 0) + dt) > CAP.idle;
          V.rot = 1;
          this.capStep(V, dt, (pad ? pad.y : MAIN_Y) + FLY.rise + 8);
          if (over) {
            V.cap = false;
            V.atk = null;
            V.cv = null;
            if (!pad) {
              this.free(V);
              this.go(V, 'away');
              break;
            }
            V.ok = true;
            V.kind = null;
            V.from.copy(g.position);
            V.to.set(pad.x, pad.y + FLY.rise, pad.z);
            V.T = Math.max(7, Math.hypot(pad.x - g.position.x, pad.z - g.position.z) / CAP.fast);
            this.path(V, 'direct', V.to, V.from);
            this.go(V, 'inbound');
          } // no faster home than it flew out
          break;
        }
        case 'depart': {
          const k = Math.min(1, V.t / V.T),
            px = g.position.x,
            pz = g.position.z;
          this.at(V, this.dOut(V, V.t, FLY.depart), g.position);
          this.steer(V, px, pz, dt, 2.2 + (V.Tm ? 2.5 : 0));
          g.rotation.z = -0.2 * Math.min(1, V.t / 3.2);
          this.spray(V, dt);
          if (V.pad && V.t > 3 && Math.hypot(g.position.x - V.pad.x, g.position.z - V.pad.z) > 28) this.free(V); // clear of its pad: another may come down on it while this one is still manoeuvring
          if (k >= 1 || (V.t > V.Tm && this.offScreen(g.position))) {
            this.free(V);
            this.go(V, 'away');
          }
          break;
        }
        case 'inbound': {
          const k = Math.min(1, V.t / V.T),
            px = g.position.x,
            pz = g.position.z;
          g.visible = true;
          V.rot = 1;
          this.at(V, this.dOut(V, V.T - V.t, V.T - V.Tm), g.position); // the way out, flown backwards
          if (V.snap) {
            V.snap = false;
            this.at(V, this.dOut(V, V.T - V.t - 0.3, V.T - V.Tm), _hp);
            g.rotation.y = Math.atan2(-(_hp.z - g.position.z), _hp.x - g.position.x);
          } else this.steer(V, px, pz, dt, 6);
          g.rotation.z = -0.16 * (1 - k) + 0.1 * smoothstep(0.75, 1, k);
          this.spray(V, dt); // nose down in cruise, flaring at the end
          if (!V.ok && (V.smoke -= dt) <= 0) {
            V.smoke = 0.12;
            FX.smoke.spawn(_hp.copy(g.position).setY(g.position.y + 2), {
              s0: 1.5,
              s1: 7,
              life: 3.5,
              a0: 0.45,
              color: 0x2a2a2a,
              v: _hv.set(rand(-1, 1), 1.5, rand(-1, 1)),
              drag: 0.3
            });
          }
          if (k >= 1) {
            g.position.copy(V.to);
            V.from.copy(g.position);
            this.go(V, V.drop && V.cargo && V.cargo.userData.slung ? 'lower' : V.med ? 'meddown' : 'descend');
          }
          break;
        }
        case 'lower': {
          // over the deck that takes the load: down until the container stands on it, and let go
          if (!PLATFORMS.some(P => P.i === V.drop.i && P.j === V.drop.j && P.drop && P.stage == null)) {
            V.drop = null;
            V.from.copy(g.position);
            V.to.set(V.pad.x, V.pad.y + FLY.rise, V.pad.z);
            this.go(V, 'hop');
            break;
          } // the deck is gone (dismantled meanwhile): home with the load
          const k = smoothstep(0, 1, V.t / FLY.lower);
          g.position.y = V.from.y - FLY.over * k;
          g.rotation.z = 0.1 * (1 - k);
          if (V.t >= FLY.lower) {
            this.unsling(V);
            V.restAt = V.drop.i + ',' + V.drop.j;
            V.cargo.position.set(V.drop.x, V.drop.y, V.drop.z);
            V.from.copy(g.position);
            V.to.set(V.pad.x, V.pad.y + FLY.rise, V.pad.z);
            this.go(V, 'hop');
          }
          break;
        }
        case 'meddown': {
          // hit on its sortie: down on the medbay's pad first (the user, 2026-12-04)
          const k = smoothstep(0, 1, V.t / MED.down);
          g.position.y = V.from.y - FLY.rise * k;
          g.rotation.z = 0.06 * (1 - k);
          if (V.t >= MED.down) {
            g.position.y = V.med.y;
            this.go(V, 'medstay');
          }
          break;
        }
        case 'medstay': {
          // rotors turning, the wounded carried off towards the clinic
          this.medParty(V, V.t / MED.stay);
          if (V.t >= MED.stay) {
            this.medParty(V, -1);
            V.from.copy(g.position);
            this.go(V, 'medup');
          }
          break;
        }
        case 'medup': {
          // up again, and over to its own pad
          const k = smoothstep(0, 1, V.t / MED.up);
          g.position.y = V.from.y + FLY.rise * k;
          if (V.t >= MED.up) {
            V.med = null;
            V.from.copy(g.position);
            V.to.set(V.pad.x, V.pad.y + FLY.rise, V.pad.z);
            this.go(V, 'hop');
          }
          break;
        }
        case 'hop': {
          // light again: a moment's hover, then over to its own pad
          const e = smoothstep(0, 1, clamp((V.t - 1.2) / (V.hopT - 1.2), 0, 1));
          g.position.lerpVectors(V.from, V.to, e);
          g.position.y += Math.sin(Math.PI * e) * 5;
          if (e > 0) this.face(V, V.to.x - V.from.x, V.to.z - V.from.z, dt * 3);
          g.rotation.z = -0.12 * Math.sin(Math.PI * e);
          if (V.t >= V.hopT) {
            V.from.copy(g.position);
            this.go(V, 'descend');
          }
          break;
        }
        case 'descend': {
          const k = smoothstep(0, 1, V.t / FLY.descend);
          g.position.y = V.from.y - FLY.rise * k;
          g.rotation.z = 0.06 * (1 - k);
          if (V.t >= FLY.descend) {
            g.position.y = V.pad.y;
            this.cargoDown(V);
            V.drop = null;
            V.unloaded = false;
            this.go(V, 'parked');
          }
          break;
        }
      }
      if (h.st === 'repair' && V.ph === 'parked' && g.visible) {
        if (!V.fix) {
          V.fix = repairKit(V.g.userData.half || 6);
          scene.add(V.fix);
          V.extra.push(V.fix);
        }
        V.fix.visible = true;
        V.fix.position.copy(g.position);
        V.fix.rotation.y = g.rotation.y;
      } else if (V.fix) V.fix.visible = false;
      if (V.ph !== 'depart' && V.ph !== 'inbound' && V.ph !== 'cap')
        g.rotation.x += (0 - g.rotation.x) * Math.min(1, dt * 4); // level again out of a turn
      // rotors, the lights
      for (const o of V.rotors) {
        o.r.rotation.y += o.r.userData.dir * V.rot * dt * 26;
        o.disc.visible = V.rot > 0.55;
        o.blades.visible = V.rot < 0.85;
      }
      if (V.tr) V.tr.rotation.z += V.rot * dt * 40;
      if (V.cargo && V.cargo.userData.slung) {
        // the load swings a little under its hook (more at speed), and steadies as it is lowered onto a deck
        V.swing = (V.swing || 0) + dt;
        const L = FLY.hang,
          still =
            V.ph === 'lower'
              ? 1 - smoothstep(0, 0.8, V.t / FLY.lower)
              : V.ph === 'descend'
                ? 1 - smoothstep(0, 0.7, V.t / FLY.descend)
                : 1;
        const amp = (V.ph === 'inbound' ? 0.085 : 0.05) * still,
          ax = amp * Math.sin(V.swing * 1.9 + V.id),
          az = amp * 0.7 * Math.sin(V.swing * 1.3 + V.id * 2.1);
        V.cargo.rotation.set(ax, 0, az);
        V.cargo.position.set(
          g.position.x + L * Math.sin(az),
          g.position.y - L * Math.cos(az) * Math.cos(ax),
          g.position.z - L * Math.sin(ax)
        );
      }
    }
  },
  /* ---- routes ---- */
  force: null, // a route for every flight (the tests, the sheets; ?route=)
  /* what a route adds to a homecoming: the skim's low run starts beyond the base, so it grows with the base */
  routeT(kind) {
    return kind === 'skim'
      ? Math.max(ROUTES.skim.t, (Math.max(BOUNDS.hx, BOUNDS.hz) * 1.5 + 62 + 190) / 40 - 6)
      : ROUTES[kind].t;
  },
  pickRoute(V, easy) {
    const heavy = V.type === 'heavy',
      f = this.force || (typeof QS !== 'undefined' && QS.get('route')) || null;
    if (f) return !easy && ROUTES[f] && (!heavy || ROUTE_HEAVY.includes(f)) ? f : 'direct';
    if (easy || Math.random() < ROUTE_PLAIN) return 'direct';
    return pick(heavy ? ROUTE_HEAVY.slice(1) : ['orbit', 'spiral', 'slalom', 'skim', 'bridges']);
  },
  /* a gangway to fly under, by H: { x, z (its middle), nx, nz (along the lane under it) } or null. Not where a pier,
     a ship, the Iron Frame or a works barge may lie in the lane (a pier module or a building site close by). */
  bridge(H) {
    let best = null,
      bd = 80 * 80;
    for (const b of BRIDGES) {
      const z = Math.abs(b.rotation.y) > 0.1,
        x = b.position.x + (z ? 0 : GRID / 2),
        zz = b.position.z + (z ? GRID / 2 : 0),
        d = (x - H.x) * (x - H.x) + (zz - H.z) * (zz - H.z);
      if (d >= bd) continue;
      if (
        PLATFORMS.some(P => {
          if (P.stage == null && !P.works && !(DEFS[P.key] && DEFS[P.key].pier)) return false;
          const dx = P.group.position.x - x,
            dz = P.group.position.z - zz; // all the way the low run goes along the lane (BRIDGE_RUN), not just by the gangway
          return Math.abs(z ? dz : dx) < 60 && Math.abs(z ? dx : dz) < BRIDGE_RUN;
        })
      )
        continue; // 60: a platform bordering the lane (its pier, its ship, the Iron Frame's stand reach into it)
      bd = d;
      best = { x, z: zz, nx: z ? 1 : 0, nz: z ? 0 : 1 };
    }
    return best;
  },
  /* the way from H (the hover over the pad) out to beyond the frame, by route `kind`: V.pts[0 … V.np-1] with their
     running lengths V.cum; the manoeuvre is the first V.Lm metres (V.Tm seconds at V.v0), the rest the run out.
     F0: where it ends instead of beyond the frame (an attack helicopter coming down from over the base). */
  path(V, kind, H, F0) {
    const P = V.pts || (V.pts = Array.from({ length: ROUTE_PTS }, () => new V3())),
      C = this.ctl || (this.ctl = Array.from({ length: 16 }, () => new V3())),
      F = _hf;
    let m = 0,
      n = 0,
      v = ROUTE_V,
      tan = false;
    const add = (x, y, z) => C[m++].set(x, y, z),
      dir = Math.random() < 0.5 ? 1 : -1;
    if (F0) F.copy(F0);
    else this.far(V, F);
    let ux = F.x - H.x,
      uz = F.z - H.z;
    const D = Math.hypot(ux, uz) || 1;
    ux /= D;
    uz /= D;
    add(H.x, H.y, H.z);
    if (kind === 'bridges') {
      const b = this.bridge(H);
      if (!b) kind = 'skim';
      else {
        const s = (b.x - H.x) * b.nx + (b.z - H.z) * b.nz > 0 ? 1 : -1,
          wx = -b.nz,
          wz = b.nx,
          hl = (H.x - b.x) * wx + (H.z - b.z) * wz,
          w = hl < 0 ? -1 : 1,
          hA = s * ((H.x - b.x) * b.nx + (H.z - b.z) * b.nz); // w: the side of the lane its platform is on; hA, hl: the hover along and across the lane
        const put = (d, y, l) => P[n++].set(b.x + s * b.nx * d + wx * l * w, y, b.z + s * b.nz * d + wz * l * w),
          R = 13,
          cA = -36,
          dx = hA - cA,
          dy = Math.abs(hl) - R,
          L = Math.hypot(dx, dy);
        v = 22;
        /* Point by point. Straight to a circle in the water between its row and the next (R 13 m, by the lane: the next row's decks begin
           56 m from the gangway, the circle reaches 49), meeting it at a tangent; round it into the lane, coming down; under the gangway;
           on along the lane climbing slowly. No corner anywhere: a curve through a few points made a hairpin of the turn. */
        if (L > R + 2) {
          const a0 = Math.atan2(dy, dx) + Math.acos(R / L),
            tA = cA + Math.cos(a0) * R,
            tL = R + Math.sin(a0) * R,
            leg = Math.hypot(tA - hA, tL - Math.abs(hl)),
            n1 = Math.max(2, Math.ceil(leg / 3)),
            n2 = Math.max(2, Math.ceil((1.5 * Math.PI - a0) * R)),
            LANE = [
              [-36, 20],
              [-18, 14.5],
              [0, 13],
              [26, 13],
              [76, 14],
              [140, 19]
            ];
          for (let q = 0; q < n1; q++)
            put(hA + ((tA - hA) * q) / n1, H.y - q / n1, Math.abs(hl) + ((tL - Math.abs(hl)) * q) / n1);
          for (let q = 0; q < n2; q++) {
            const a = a0 + ((1.5 * Math.PI - a0) * q) / n2;
            put(cA + Math.cos(a) * R, H.y - 1 + ((21 - H.y) * q) / n2, R + Math.sin(a) * R);
          }
          for (let k = 0; k < LANE.length - 1; k++) {
            const A = LANE[k],
              B = LANE[k + 1],
              nk = Math.ceil((B[0] - A[0]) / 4);
            for (let q = 0; q < nk; q++) put(A[0] + ((B[0] - A[0]) * q) / nk, A[1] + ((B[1] - A[1]) * q) / nk, 0);
          }
          put(140, 19, 0);
          F.set(b.x + s * b.nx * D, 46, b.z + s * b.nz * D);
        } else kind = 'skim';
      }
    } // a pad right by that circle: no room to turn in
    if (kind === 'orbit') {
      const cx = Math.round(H.x / GRID) * GRID,
        cz = Math.round(H.z / GRID) * GRID,
        a0 = Math.atan2(H.z - cz, H.x - cx),
        r0 = Math.hypot(H.x - cx, H.z - cz);
      tan = true;
      for (let q = 1; q <= 8; q++) {
        const f = Math.min(1, q / 2.5),
          a = a0 + dir * q * 0.66,
          r = r0 + (46 - r0) * f;
        add(cx + Math.cos(a) * r, H.y + (Math.max(H.y + 6, MAIN_Y + ORBIT_Y) - H.y) * f, cz + Math.sin(a) * r);
      }
    } else if (kind === 'spiral') {
      const cx = Math.round(H.x / GRID) * GRID,
        cz = Math.round(H.z / GRID) * GRID,
        off = Math.hypot(H.x - cx, H.z - cz),
        a0 = off > 2 ? Math.atan2(H.z - cz, H.x - cx) : Math.random() * TAU,
        N = 180,
        A = 12.6,
        R = 14;
      tan = true;
      v = 15;
      P[n++].copy(H);
      /* Point by point: a climbing circle that passes over the pad, so it sets off along it — one even turn, no hook at the start. Wide
         enough to be a sweep, not a turn on the spot (the user, 2026-12-03: at 8 m it looked about to fall), and it lies out from the pad
         towards the sea — its far side 28 m off, away from what stands on its own platform. */
      for (let q = 1; q <= N; q++) {
        const a = a0 + (dir * A * q) / N;
        P[n++].set(H.x + (Math.cos(a0) - Math.cos(a)) * R, H.y + (34 * q) / N, H.z + (Math.sin(a0) - Math.sin(a)) * R);
      }
    } else if (kind === 'slalom') {
      const N = 110,
        L = 220,
        W = 55;
      P[n++].copy(H); // point by point: a sine across the way out (a curve through a few points turned sharply at each), fading out over its last swing so it ends heading out
      for (let q = 1; q <= N; q++) {
        const d = (L * q) / N,
          l = dir * 15 * Math.sin((Math.PI * d) / W) * Math.min(1, (L - d) / W);
        P[n++].set(H.x + ux * d - uz * l, H.y + 5 * Math.min(1, d / 44), H.z + uz * d + ux * l);
      }
    } else if (kind === 'skim') {
      let e = 40;
      while (
        e < 700 &&
        Math.abs(H.x + ux * e - BOUNDS.cx) < BOUNDS.hx + 62 &&
        Math.abs(H.z + uz * e - BOUNDS.cz) < BOUNDS.hz + 62
      )
        e += 20; // e: where it is clear of the base
      add(H.x + ux * e * 0.6, H.y + 1, H.z + uz * e * 0.6);
      add(H.x + ux * e, H.y - 6, H.z + uz * e);
      add(H.x + ux * (e + 75), 13, H.z + uz * (e + 75));
      add(H.x + ux * (e + 190), 12.5, H.z + uz * (e + 190));
      F.y = 13;
      v = 40;
    }
    if (!n && m > 1) {
      const E = C[m];
      if (tan) E.copy(C[m - 1]);
      else {
        const a = C[m - 2],
          b = C[m - 1],
          l = b.distanceTo(a),
          dx = F.x - b.x,
          dz = F.z - b.z,
          h = Math.hypot(dx, dz) || 1;
        E.set(b.x + (dx / h) * l, b.y, b.z + (dz / h) * l);
      } // E: a point past the last one towards the run out, so the curve ends heading the way it goes on (no corner there)
      const B = C[m + 1].set(2 * C[0].x - C[1].x, C[0].y, 2 * C[0].z - C[1].z); // B: the first point mirrored in the start, so it sets off straight for it (a start doubled made a hook there)
      for (let i = 0; i < m - 1; i++) {
        const p0 = i ? C[i - 1] : B,
          p1 = C[i],
          p2 = C[i + 1],
          p3 = i + 2 < m ? C[i + 2] : E; // a curve through the points (Catmull-Rom), ROUTE_STEPS steps a span: fine enough that the nose never turns in jerks
        for (let k = 0; k < ROUTE_STEPS; k++) {
          const t = k / ROUTE_STEPS,
            t2 = t * t,
            t3 = t2 * t,
            f = (a, b, c, d) =>
              0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
          P[n++].set(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
        }
      }
      P[n++].copy(C[m - 1]);
      const Q = this.tmp || (this.tmp = Array.from({ length: ROUTE_PTS }, () => new V3()));
      let len = 0;
      for (let i = 1; i < n; i++) len += P[i].distanceTo(P[i - 1]); // laid out again in even steps and eased: such a curve does its turning right at its points (a corner where it swings into the lane under a gangway)
      const nn = Math.min(ROUTE_PTS - 2, Math.ceil(len / 2.5) + 1);
      let si = 1,
        s0 = 0,
        sl = P[1].distanceTo(P[0]);
      Q[0].copy(P[0]);
      for (let q = 1; q < nn; q++) {
        const d = (len * q) / (nn - 1);
        while (si < n - 1 && s0 + sl < d) {
          s0 += sl;
          si++;
          sl = P[si].distanceTo(P[si - 1]);
        }
        Q[q].lerpVectors(P[si - 1], P[si], sl > 0 ? clamp((d - s0) / sl, 0, 1) : 1);
      }
      n = nn;
      for (let i = 0; i < n; i++) P[i].copy(Q[i]);
      for (let k = 0; k < ROUTE_EASE; k++) {
        let ax = P[0].x,
          ay = P[0].y,
          az = P[0].z;
        for (let i = 1; i < n - 1; i++) {
          const p = P[i],
            q = P[i + 1],
            x = p.x,
            y = p.y,
            z = p.z;
          p.set((ax + 2 * x + q.x) / 4, (ay + 2 * y + q.y) / 4, (az + 2 * z + q.z) / 4);
          ax = x;
          ay = y;
          az = z;
        }
      }
    }
    if (!n) P[n++].copy(H);
    if (tan) {
      const a = P[n - 2],
        b = P[n - 1],
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      F.set(b.x + ((b.x - a.x) / l) * D, FLY.cruise, b.z + ((b.z - a.z) / l) * D);
    } // out the way the manoeuvre ends
    const nm = n - 1;
    P[n++].copy(F);
    const cum = V.cum || (V.cum = new Float32Array(ROUTE_PTS));
    cum[0] = 0;
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + P[i].distanceTo(P[i - 1]);
    V.np = n;
    V.Lm = cum[nm];
    V.L = cum[n - 1];
    V.v0 = nm ? v : 0;
    V.Tm = nm ? V.Lm / v + 0.75 : 0;
    V.route = kind;
    return kind;
  },
  /* metres along the way out at t seconds: the manoeuvre at V.v0 (eased in), then the run out over Tc, gathering speed */
  dOut(V, t, Tc) {
    const v = V.v0,
      Tm = V.Tm;
    if (t <= 0) return 0;
    if (t < Tm) return t < 1.5 ? (v * t * t) / 3 : v * (t - 0.75);
    const k = Math.min(1, (t - Tm) / Math.max(Tc, 0.01)),
      Lc = V.L - V.Lm,
      lin = Math.min(v * Tc, Lc);
    return V.Lm + lin * k + (Lc - lin) * k * k;
  },
  at(V, d, out) {
    const c = V.cum,
      P = V.pts;
    let i = 1;
    while (i < V.np - 1 && c[i] < d) i++;
    const a = c[i - 1],
      b = c[i];
    return out.lerpVectors(P[i - 1], P[i], b > a ? clamp((d - a) / (b - a), 0, 1) : 1);
  },
  /* the nose along the way it moves, banked into its turns */
  /* An attack helicopter in a fight, flown as the helicopters of Danger Close are (the user, 2026-12-03: its nose on
     the enemy). Two ways of flying, a course `cv` and a nose `yaw` apart from each other (angles in the xz plane):
     fast, its nose where it goes — in to the raider it has picked (the nearest in the frame), or round the base
     when there is none; slow, once within `brake` of the raider's ring: round it `ring` m off, sliding sideways, the
     nose turned onto it at `yawRate`, pitched at it, for `hold` s — then the next one. It keeps within `leash` of
     the round it would fly. RAID.gunships fires its gun only at what is within `cone` of the nose. */
  capStep(V, dt, base) {
    const A = CAP,
      g = V.g,
      p = g.position,
      c = V.capC,
      want = clamp(BOUNDS.span * 0.5 + 45, 70, 150);
    if (V.cv == null) {
      V.yaw = -g.rotation.y;
      V.cv = V.yaw;
      V.v = 0;
      V.atk = null;
      V.atkNext = 0;
    }
    let a = V.atk;
    const off = Math.hypot(p.x - c.x, p.z - c.z);
    if (a && ((a.e.st !== 'in' && a.e.st !== 'orbit') || V.t > a.until || off > want * A.leash)) {
      a = V.atk = null;
      V.atkNext = V.t + (off > want * A.leash ? 4 : 0.5);
    }
    if (!a && V.t >= V.atkNext) {
      let e = null,
        bd = A.reach * A.reach;
      for (const x of RAID.inFrame()) {
        const d = x.g.position.distanceToSquared(p);
        if (d < bd) {
          bd = d;
          e = x;
        }
      }
      if (e)
        a = V.atk = {
          e,
          r: rand(A.ring[0], A.ring[1]),
          dir: Math.random() < 0.5 ? 1 : -1,
          v: rand(A.slow[0], A.slow[1]),
          until: V.t + rand(A.hold[0], A.hold[1]),
          slow: false
        };
      else V.atkNext = V.t + 1;
    }
    let to,
      vt,
      ty = base + 2 * Math.sin(V.t * 0.8),
      pitch = -0.12,
      slow = false;
    if (a) {
      const q = a.e.g.position,
        dx = q.x - p.x,
        dz = q.z - p.z,
        d = Math.hypot(dx, dz) || 1;
      to = Math.atan2(dz, dx);
      if (!a.slow && d < a.r + A.brake) a.slow = true;
      if (a.slow) {
        slow = true;
        vt = a.v;
        V.cv = approachAngle(
          V.cv,
          to + ((a.dir * Math.PI) / 2) * (1 - clamp(((d - a.r) / a.r) * 1.5, -0.8, 0.8)),
          A.course * dt
        );
        pitch = clamp(Math.atan2(q.y - p.y, d), -0.38, 0.28);
      } // too far: in towards it; too near: out
      else vt = A.fast;
      ty = clamp(q.y + 10, base - 6, base + 26);
    } else {
      const an = Math.atan2(p.z - c.z, p.x - c.x) + 0.5;
      to = Math.atan2(c.z + Math.sin(an) * want - p.z, c.x + Math.cos(an) * want - p.x);
      vt = A.round;
    } // no raider: round the base, a point ahead on its circle
    const turn = clamp(angleWrap(to - V.yaw), -(slow ? A.yawRate : A.turn) * dt, (slow ? A.yawRate : A.turn) * dt);
    V.yaw += turn;
    if (!slow) V.cv = approachAngle(V.cv, V.yaw, A.course * dt); // fast: it flies where its nose is; out of a slide, eased onto it
    V.v += clamp(vt * (slow ? 1 : clamp(1.2 - Math.abs(angleWrap(to - V.yaw)), 0.35, 1)) - V.v, -9 * dt, 6 * dt);
    p.x += Math.cos(V.cv) * V.v * dt;
    p.z += Math.sin(V.cv) * V.v * dt;
    p.y += clamp(ty - p.y, -6 * dt, 5 * dt);
    g.rotation.y = -V.yaw;
    g.rotation.z += (pitch * (slow ? 1 : clamp(V.v / A.fast, 0.3, 1)) - g.rotation.z) * Math.min(1, dt * 2.5);
    g.rotation.x +=
      (clamp((dt > 0 ? turn / dt : 0) * 0.4 + Math.sin(V.cv - V.yaw) * V.v * 0.035, -0.45, 0.45) - g.rotation.x) *
      Math.min(1, dt * 2); // banked into its turn and into its slide
    this.spray(V, dt);
  },
  steer(V, px, pz, dt, k) {
    if (!(dt > 0)) return;
    const g = V.g,
      y0 = g.rotation.y;
    this.face(V, g.position.x - px, g.position.z - pz, dt * k);
    g.rotation.x +=
      (clamp((-angleWrap(g.rotation.y - y0) / dt) * 0.45, -0.5, 0.5) - g.rotation.x) * Math.min(1, dt * 3);
  },
  /* low over the sea: the downwash on the water */
  spray(V, dt) {
    const p = V.g.position;
    if (p.y > 19 || (V.sprayT = (V.sprayT || 0) - dt) > 0) return;
    V.sprayT = 0.07;
    for (let k = 0; k < 2; k++) {
      const a = rand(0, TAU),
        r = rand(3, 8);
      FX.foam.emit(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, Math.cos(a) * 3, Math.sin(a) * 3, rand(2, 4));
    }
  },
  go(V, ph) {
    V.ph = ph;
    V.t = 0;
    if (ph === 'away') {
      V.g.visible = false;
      V.rot = 0;
    }
  },
  place(V, ph) {
    const p = V.pad,
      g = V.g;
    g.visible = true;
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(0, V.id * 1.3, 0);
    this.go(V, ph);
  },
  offScreen(p) {
    _hq.copy(p).project(camera);
    return Math.abs(_hq.x) > 1.25 || Math.abs(_hq.y) > 1.3;
  },
  /* a supply run comes home with a container slung under it: set down on the cargo deck (`cargoDeck`: P.drop) of the
     storage platform nearest its pad, or the command platform's without one, before it lands; taken away as it
     unloads. One helicopter over a deck at a time (the next takes another deck, or the command platform's). No
     cargo deck free: beside the helicopter, as it touches down. */
  dropOf(pad, V) {
    for (const key of ['storage', 'matstore', 'command']) {
      let best = null,
        bd = 1e9;
      for (const P of PLATFORMS)
        if (P.key === key && P.stage == null) {
          const s = P.drop;
          if (!s) continue;
          // one helicopter over a deck at a time; a container still standing there is stacked on (two at most)
          if (
            this.list.some(
              W => W !== V && W.drop && W.drop.i === P.i && W.drop.j === P.j && W.cargo && W.cargo.userData.slung
            )
          )
            continue;
          const n = this.list.filter(
            W => W !== V && W.cargo && W.cargo.visible && !W.cargo.userData.slung && W.restAt === P.i + ',' + P.j
          ).length;
          if (n > 1) continue;
          const x = P.group.position.x + s.x,
            z = P.group.position.z + s.z,
            d = Math.hypot(x - pad.x, z - pad.z);
          if (d < bd) {
            bd = d;
            best = { i: P.i, j: P.j, x, y: s.y + n * 2.6, z };
          }
        }
      if (best) return best;
    }
    return null;
  },
  /* the medbay pad a helicopter hit on its sortie sets its wounded down on: the nearest medbay that has one (level 2 up) and is not taken by
     another just now; none — straight home, as before */
  medOf(pad, V) {
    let best = null,
      bd = 1e9;
    for (const P of PLATFORMS)
      if (P.key === 'medbay' && P.stage == null && P.pads.length) {
        if (this.list.some(W => W !== V && W.med && W.med.i === P.i && W.med.j === P.j)) continue;
        const p = P.pads[0],
          x = P.group.position.x + p.x,
          z = P.group.position.z + p.z,
          d = Math.hypot(x - pad.x, z - pad.z);
        if (d < bd) {
          bd = d;
          best = { i: P.i, j: P.j, x, y: p.y, z, r: p.r };
        }
      }
    return best;
  },
  /* a figure of a helicopter's: one shared geometry, kept with the view (hidden until placed) */
  figure(V, col) {
    const m = new THREE.Mesh(
      HELIS.figGeo || (HELIS.figGeo = new THREE.BoxGeometry(0.5, 1.75, 0.4).translate(0, 0.875, 0)),
      M(col)
    );
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    V.extra.push(m);
    return m;
  },
  /* two figures in white walk off from the helicopter to the pad's edge (u 0–1; below 0: put away) */
  medParty(V, u) {
    if (!V.medFigs) V.medFigs = [0, 1].map(() => this.figure(V, 0xe8e8e0));
    const p = V.med,
      a = V.g.rotation.y + Math.PI / 2;
    V.medFigs.forEach((m, i) => {
      const w = clamp(u * 1.4 - i * 0.15, 0, 1),
        d = (V.g.userData.half || 6) + 0.6 + w * (p ? p.r * 0.75 : 0);
      m.visible = u >= 0 && w > 0 && w < 1 && !!p;
      if (p) m.position.set(p.x + Math.sin(a) * d, p.y, p.z + Math.cos(a) * d + i * 0.7);
    });
  },
  cargoOn(V) {
    if (V.kind !== 'supply' || !V.ok || V.type === 'attack') return;
    if (!V.cargo) {
      const c = new THREE.Group();
      container(c, 0, 0, 0, 0, kpick(BOX_COLS), V.type === 'light' ? 3.0 : 6.1);
      modelDone(c);
      const l = strut(c, [0, 2.6, 0], [0, FLY.hang, 0], 0.04, PAL.black);
      c.userData.line = l;
      scene.add(c);
      V.cargo = c;
      V.extra.push(c);
    } // the sling: a mesh of its own — it goes when the load is let go
    V.cargo.visible = true;
    V.cargo.userData.slung = true;
    V.cargo.userData.line.visible = true;
    V.cargo.scale.setScalar(1);
    V.cargo.rotation.set(0, 0, 0);
    V.swing = 0;
  },
  /* let go: the load stands, level, and the sling is gone with the helicopter */
  unsling(V) {
    const c = V.cargo;
    c.userData.slung = false;
    c.userData.line.visible = false;
    c.rotation.set(0, 0, 0);
  },
  cargoDown(V) {
    if (!V.cargo || !V.cargo.visible || !V.cargo.userData.slung) return;
    this.unsling(V);
    V.cargo.position.set(V.pad.x + V.pad.r * 0.5, V.pad.y, V.pad.z + V.pad.r * 0.45);
  },
  /* on the pad after a sortie: people walk off towards the pad's edge, the container is taken away */
  unload(V, h, dt) {
    if (V.unloaded || h.st === 'out') return;
    const on = h.st === 'unload',
      k = on ? clamp(1 - h.t / UNLOAD, 0, 1) : 1;
    if (V.cargo && V.cargo.visible) {
      V.cargo.scale.setScalar(1 - smoothstep(0.6, 1, k));
      if (k >= 1) V.cargo.visible = false;
    }
    const n = V.ok && (V.kind === 'recruit' || V.kind === 'cash') ? 3 : V.ok && V.kind !== 'supply' ? 1 : 0;
    while (V.figs.length < n) V.figs.push(this.figure(V, [0xe2691c, 0x2f5f8a, 0xdcae1e][V.figs.length % 3]));
    V.figs.forEach((m, i) => {
      const u = clamp(k * 1.5 - i * 0.18, 0, 1),
        a = V.g.rotation.y + Math.PI / 2,
        d = V.g.userData.half + 0.6 + u * (V.pad.r * 0.75);
      m.visible = i < n && u > 0 && u < 1;
      m.position.set(V.pad.x + Math.sin(a) * d + i * 0.5, V.pad.y, V.pad.z + Math.cos(a) * d);
    });
    if (!on) {
      V.unloaded = true;
      V.figs.forEach(m => {
        m.visible = false;
      });
      if (V.cargo) V.cargo.visible = false;
    }
  }
};
