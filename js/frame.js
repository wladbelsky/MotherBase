'use strict';
/* ===== The Iron Frame — CONCEPT (stage 11): the model and its moves, shown in the showroom only (?f=walk) =====
   Our own machine. The second design (the user, 2026-12-03: nothing of an oil platform on it — more triangular,
   futuristic, lean): a slim frame under faceted armour, every plate a wedge or a blade — a flat chest, wide at the
   shoulders, over a narrow waist (the third pass, 2026-12-03: the chest no longer juts, edges eased with a bevel,
   a launcher behind the left shoulder, more small parts), a wedge of a head with a lit visor, swept fins on its back, blade forearms, long thin legs
   with knee spikes and feet like spearheads. Pale armour over a dark frame, a few lit cyan lines. No part, name or
   marking of any existing game's machine.
   Model space: metres, facing +x, the origin under it ON THE SEABED — it wades: the sea is at FRAME_SEA (its knees),
   a gangway's underside at FRAME_SEA + 23.2. 55 m to the tips of its antennae.
   A tree of dynamic nodes (each one merged mesh or two): pelvis → torso → head, pod (the launcher), armL / armR → foreL / foreR;
   pelvis → legL / legR → shinL / shinR → footL / footR; jetL / jetR on the back (lit in a vault).
   FRAME.pose(F, kind, t) sets every joint for the move `kind` at time t and returns where the root is:
   { x (m along its path), y (m up: a vault), jets }. Pure: the same t gives the same pose. Moves: idle, walk,
   duck (wades under a gangway at x = 0), vault (jumps one on its jets), strike (a swat with the right arm).
   duck and vault each take up FRAME.LEN 76 m — one cell of the grid, the gangway in its middle — so a walk along a
   row is a chain of them (js/iron.js). buildFrame(pal): a skin's colours over FRAME_PAL. */
const FRAME_SEA = 14,
  FRAME_DIM = { thigh: 14.5, shin: 13.5, foot: 2, hipY: 30 };
const FRAME_PAL = { hull: 0xe4e8ec, shade: 0xaeb6bf, frame: 0x23272c, joint: 0x4a5159, glow: 0x45e6ff };
/* a plate: the outline `pts` [[x, y], …] in the side view, `depth` thick across (z), centred on z. Its edges are
   eased (a bevel inside the outline: the size stays) unless it is thin or `bev` is 0 */
function fPlate(p, pts, depth, c, z, x, y, bev) {
  const s = new THREE.Shape();
  pts.forEach((q, i) => (i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])));
  const b = bev != null ? bev : depth >= 1.4 ? 0.22 : depth >= 0.9 ? 0.12 : 0,
    d = depth - 2 * b;
  const g = new THREE.ExtrudeGeometry(
    s,
    b > 0
      ? { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 }
      : { depth, bevelEnabled: false }
  );
  g.translate(0, 0, -d / 2);
  const m = shade(new THREE.Mesh(g, mm(c)));
  m.position.set(x || 0, y || 0, z || 0);
  p.add(m);
  return m;
}
/* the same seen from the front: the outline [[z, y], …], `depth` thick fore and aft, centred on x */
function fPlateX(p, pts, depth, c, x, bev) {
  const m = fPlate(p, pts, depth, c, 0, 0, 0, bev);
  m.geometry.rotateY(-Math.PI / 2);
  m.position.x = x || 0;
  return m;
} // the outline's first number runs along +z
/* a lit line: not merged, not shaded (its own material: the few of them are a draw call each) */
function fGlow(p, w, h, d, x, y, z) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color: FRAME_PAL.glow, fog: false })
  );
  m.position.set(x, y, z);
  m.userData.own = true;
  p.add(m);
  return m;
}
function buildFrame(pal) {
  const g = new THREE.Group(),
    D = FRAME_DIM,
    C = Object.assign({}, FRAME_PAL, pal),
    glowOf = FRAME_PAL.glow;
  FRAME_PAL.glow = C.glow;
  const zc = m => {
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const pelvis = node(g, 'pelvis', 0, D.hipY, 0, true);
  fPlate(
    pelvis,
    [
      [-2.4, 1.4],
      [2.2, 1.8],
      [3.2, -0.2],
      [0.6, -2.6],
      [-1.8, -1.6]
    ],
    5.2,
    C.frame
  ); // a keel of a hip
  fPlate(
    pelvis,
    [
      [1.4, 1.7],
      [3.6, 0.6],
      [1.8, -3.0]
    ],
    2.0,
    C.hull
  );
  zc(cyl(pelvis, 1.3, 1.3, 9.2, 16, C.joint, 0, -0.6, 0));
  for (const s of [-1, 1]) {
    fPlate(
      pelvis,
      [
        [0.2, 1.6],
        [2.6, 1.0],
        [2.9, -3.4],
        [1.3, -5.2],
        [0.2, -3.6]
      ],
      1.6,
      C.hull,
      s * 3.9
    );
    fPlate(
      pelvis,
      [
        [-2.0, 1.4],
        [0.8, 1.5],
        [0.6, -3.8],
        [-1.6, -2.6]
      ],
      0.5,
      C.shade,
      s * 5.5
    );
  } // skirts over the hips
  const torso = node(pelvis, 'torso', 0, 1.6, 0, true);
  taper(torso, 2.4, 6, 3.2, C.frame, 0, 3, 0, 0.8, 0.8);
  for (const s of [-1, 1]) {
    strut(torso, [0.6, 0.4, s * 1.5], [1.4, 6.4, s * 2.4], 0.22, C.joint);
    strut(torso, [-0.9, 0.4, s * 1.3], [-1.6, 6.4, s * 2.0], 0.16, C.joint);
  } // the waist: a spine and its rams
  for (let k = 0; k < 3; k++) box(torso, 2.7, 0.5, 3.5, C.joint, 0, 1.6 + k * 1.5, 0); // the spine's rings
  fPlateX(
    torso,
    [
      [-2.0, 6.2],
      [2.0, 6.2],
      [5.4, 12.2],
      [5.9, 14.8],
      [4.8, 16.3],
      [-4.8, 16.3],
      [-5.9, 14.8],
      [-5.4, 12.2]
    ],
    4.4,
    C.hull,
    0.1,
    0.5
  ); // the chest: flat, wide at the shoulders, its corners cut
  fPlate(
    torso,
    [
      [2.2, 7.6],
      [3.3, 11.4],
      [3.1, 15.0],
      [2.2, 15.9]
    ],
    3.0,
    C.shade
  );
  fPlate(
    torso,
    [
      [2.25, 12.2],
      [3.5, 12.9],
      [3.3, 14.6],
      [2.25, 15.2]
    ],
    7.6,
    C.hull
  ); // the breastbone, a band across it
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) box(torso, 0.2, 0.26, 1.5, C.frame, 2.36, 9.2 + k * 0.7, s * (1.7 + k * 0.45)); // intakes under it
  fPlate(
    torso,
    [
      [-2.6, 14.6],
      [2.6, 15.6],
      [1.9, 16.9],
      [-3.0, 16.5]
    ],
    8.4,
    C.shade
  ); // the collar
  fPlate(
    torso,
    [
      [-2.1, 6.6],
      [-4.2, 9.4],
      [-4.0, 15],
      [-2.2, 16.2]
    ],
    6.6,
    C.frame
  );
  for (let k = 0; k < 4; k++) box(torso, 0.25, 0.3, 4.4, C.joint, -4.2, 10.4 + k * 1.1, 0); // the back, its louvres
  for (let k = 0; k < 3; k++)
    fPlate(
      torso,
      [
        [-4.0, 9.6 + k * 2],
        [-5.4, 10.8 + k * 2],
        [-4.0, 11.4 + k * 2]
      ],
      0.6,
      C.shade,
      0,
      0,
      0,
      0
    ); // a ridge down the spine
  for (const s of [-1, 1]) {
    const f = fPlate(
      torso,
      [
        [0, 0],
        [-5.4, 8],
        [-4.2, 8.4],
        [-1, 4.6],
        [-0.2, 4.6]
      ],
      0.5,
      C.hull,
      s * 2.6,
      -3.4,
      9.4
    );
    f.rotation.x = -s * 0.3;
    const f2 = fPlate(
      torso,
      [
        [0, 0],
        [-3.8, 1.4],
        [-0.6, 3.4]
      ],
      0.4,
      C.shade,
      s * 3.4,
      -3.6,
      8.2
    );
    f2.rotation.x = -s * 0.5;
  } // swept fins
  fGlow(torso, 0.16, 3.4, 0.4, 3.36, 9.6, 0).rotation.z = -0.28;
  for (const s of [-1, 1]) fGlow(torso, 0.2, 0.3, 2.6, 2.5, 15.75, s * 2.6);
  navLights(
    torso,
    [
      [-8.2, 17.4, -5.0, 0xff3020],
      [-8.2, 17.4, 5.0, 0xff3020]
    ],
    { period: 1.6, duty: 0.5 },
    2.2,
    { day: true }
  );
  // the launcher behind the left shoulder: a pod of six tubes on an arm from the back (the node 'pod': it will elevate)
  strut(torso, [-3.6, 13.2, -3.4], [-4.6, 17.6, -5.6], 0.4, C.joint);
  zc(cyl(torso, 0.8, 0.8, 1.6, 14, C.joint, -4.6, 17.8, -5.6));
  const pod = node(torso, 'pod', -4.6, 18.4, -5.6, true);
  pod.rotation.z = 0.2;
  fPlate(
    pod,
    [
      [-3.4, -0.2],
      [3.2, -0.2],
      [3.6, 0.4],
      [3.6, 2.6],
      [3.0, 3.2],
      [-2.8, 3.2],
      [-3.6, 2.2]
    ],
    4.4,
    C.hull
  );
  fPlate(
    pod,
    [
      [-3.0, 3.1],
      [2.6, 3.1],
      [1.6, 3.7],
      [-2.4, 3.7]
    ],
    2.2,
    C.shade
  );
  box(pod, 0.3, 3.0, 4.0, C.frame, 3.55, 1.5, 0);
  for (let k = 0; k < 6; k++) {
    const m = cyl(pod, 0.5, 0.5, 0.3, 12, C.joint, 3.66, 0.75 + Math.floor(k / 3) * 1.45, ((k % 3) - 1) * 1.25);
    m.rotation.z = Math.PI / 2;
    const c2 = cyl(pod, 0.34, 0.34, 0.34, 10, 0x8c2a22, 3.7, 0.75 + Math.floor(k / 3) * 1.45, ((k % 3) - 1) * 1.25);
    c2.rotation.z = Math.PI / 2;
  }
  for (let k = 0; k < 3; k++) box(pod, 0.2, 0.3, 3.4, C.frame, -3.5, 0.7 + k * 0.8, 0);
  for (const s of [-1, 1]) box(pod, 4.6, 0.14, 0.1, C.frame, 0.2, 1.5, s * 2.22);
  const head = node(torso, 'head', 1.4, 16.6, 0, true);
  fPlate(
    head,
    [
      [-1.8, 0],
      [2.4, 0.2],
      [3.8, 1.3],
      [3.6, 1.9],
      [0.8, 3.1],
      [-2.2, 2.6]
    ],
    2.8,
    C.hull
  );
  fPlate(
    head,
    [
      [-2.4, 0.4],
      [-0.6, 0.2],
      [-0.2, 2.9],
      [-2.6, 2.4]
    ],
    3.4,
    C.frame
  ); // a wedge, a dark cowl
  for (const s of [-1, 1]) {
    fPlate(
      head,
      [
        [-1.2, 2.4],
        [-5.4, 6.6],
        [-1.9, 3.2]
      ],
      0.18,
      C.shade,
      s * 1.25
    );
    fPlate(
      head,
      [
        [-0.8, 0.1],
        [2.0, 0.3],
        [1.2, 1.5],
        [-0.6, 1.6]
      ],
      0.4,
      C.shade,
      s * 1.6
    );
  } // antennae swept back, cheeks
  fPlate(
    head,
    [
      [0.4, -0.5],
      [2.6, 0.1],
      [0.6, 0.4]
    ],
    1.6,
    C.frame
  );
  fGlow(head, 0.5, 0.42, 2.5, 3.0, 1.5, 0).rotation.z = 0.68;
  head.scale.setScalar(1.5);
  navLights(head, [[4.0, 1.5, 0, 0xbff6ff]], null, 4.2);
  const F = { g, pelvis, torso, head, pod, arm: [], fore: [], leg: [], shin: [], foot: [], jet: [] };
  for (const s of [-1, 1]) {
    const sfx = s < 0 ? 'L' : 'R';
    const arm = node(torso, 'arm' + sfx, 0.2, 14.2, s * 7.2, true);
    zc(cyl(arm, 1.3, 1.3, 2.6, 16, C.joint, 0, 0, 0));
    zc(cyl(arm, 1.6, 1.6, 0.5, 16, C.frame, 0, 0, s * 1.2));
    taper(arm, 1.5, 11.6, 1.5, C.frame, 0, -6.2, 0, 1.3, 1.3);
    fPlate(
      arm,
      [
        [-3.0, -0.4],
        [3.2, 0.2],
        [2.6, 1.6],
        [0.6, 3.8],
        [-1.4, 2.6]
      ],
      3.0,
      C.hull,
      s * 0.5
    );
    fPlate(
      arm,
      [
        [-1.4, -1.4],
        [1.7, -1.0],
        [1.1, -9.6],
        [-0.6, -11]
      ],
      0.5,
      C.hull,
      s * 1.0
    ); // a pauldron, a plate down the arm
    strut(arm, [-0.9, -1.6, 0], [-0.5, -11, 0], 0.2, C.joint);
    box(arm, 2.0, 0.14, 0.1, C.frame, 0.3, -4.4, s * 1.27);
    box(arm, 1.6, 0.14, 0.1, C.frame, 0.3, -7.4, s * 1.27);
    const fore = node(arm, 'fore' + sfx, 0, -12.6, 0, true);
    zc(cyl(fore, 1.05, 1.05, 2.3, 16, C.joint, 0, 0, 0));
    fPlate(
      fore,
      [
        [-1.2, 0.8],
        [1.5, 0.4],
        [2.2, -8.4],
        [1.2, -14.6],
        [0.4, -16.2],
        [-1.3, -9.6]
      ],
      1.9,
      C.hull
    );
    fPlate(
      fore,
      [
        [-1.3, -1],
        [-2.9, -3.2],
        [-1.6, -9]
      ],
      0.4,
      C.shade
    ); // the forearm: a blade to its point, a fin behind
    for (const q of [-1, 1])
      fPlate(
        fore,
        [
          [0.9, -9.4],
          [2.6, -10.4],
          [1.5, -15.2]
        ],
        0.3,
        C.frame,
        q * 1.15
      ); // two claws beside it
    box(fore, 2.3, 0.14, 0.1, C.frame, 0.6, -3.0, s * 0.97);
    box(fore, 2.0, 0.14, 0.1, C.frame, 0.7, -7.6, s * 0.97);
    fGlow(fore, 0.18, 3.6, 0.3, 1.86, -5.4, s * 0.98).rotation.z = 0.08;
    const leg = node(pelvis, 'leg' + sfx, 0, -0.6, s * 3.9, true);
    zc(cyl(leg, 1.5, 1.5, 2.6, 16, C.joint, 0, 0, 0));
    cyl(leg, 0.75, 0.85, D.thigh - 2, 10, C.frame, 0, -D.thigh / 2, 0);
    fPlate(
      leg,
      [
        [-1.4, 1.2],
        [2.1, 0.7],
        [2.6, -5.6],
        [1.6, -11.6],
        [0.8, -13.2],
        [-0.5, -13.2],
        [-1.9, -4.6]
      ],
      2.4,
      C.hull
    );
    fPlate(
      leg,
      [
        [-1.7, -1.4],
        [-3.6, -4],
        [-1.5, -9.4]
      ],
      0.4,
      C.shade
    ); // the thigh: a long shard, a fin behind
    box(leg, 3.4, 0.14, 0.1, C.frame, 0.4, -3.2, s * 1.22);
    box(leg, 2.8, 0.14, 0.1, C.frame, 0.5, -8.4, s * 1.22);
    strut(leg, [-1.2, -8.6, 0], [-0.9, -13.6, 0], 0.22, C.joint);
    const shin = node(leg, 'shin' + sfx, 0, -D.thigh, 0, true);
    zc(cyl(shin, 1.3, 1.3, 2.8, 16, C.joint, 0, 0, 0));
    fPlate(
      shin,
      [
        [0.8, 1.7],
        [3.4, 1.0],
        [4.0, 0.3],
        [1.0, -2.4]
      ],
      1.5,
      C.hull
    ); // the knee, its guard
    cyl(shin, 0.9, 0.6, D.shin - 1.6, 10, C.frame, 0, -D.shin / 2, 0);
    fPlate(
      shin,
      [
        [-1.2, -1.2],
        [1.8, -2.2],
        [1.6, -9.0],
        [0.9, -11.6],
        [0.3, -12.2],
        [-0.9, -12.2],
        [-2.5, -6.4]
      ],
      2.0,
      C.hull
    );
    strut(shin, [-1.5, -1.6, 0], [-1.1, -10.4, 0], 0.2, C.joint);
    box(shin, 3.0, 0.14, 0.1, C.frame, 0.0, -4.6, s * 1.02);
    box(shin, 2.4, 0.14, 0.1, C.frame, 0.2, -8.2, s * 1.02);
    fGlow(shin, 0.16, 2.6, 0.3, 1.74, -6.2, s * 1.04);
    const foot = node(shin, 'foot' + sfx, 0, -D.shin, 0, true);
    prism(
      foot,
      [
        [-3.2, -1.7],
        [-3.6, 0],
        [-3.2, 1.7],
        [5.6, 0.9],
        [7.0, 0],
        [5.6, -0.9]
      ],
      -D.foot,
      1.0,
      C.frame
    );
    fPlate(
      foot,
      [
        [-2.6, -1.0],
        [5.0, -1.0],
        [3.8, -0.2],
        [0.4, 0.9],
        [-2.2, 0.6]
      ],
      2.0,
      C.hull
    );
    zc(cyl(foot, 0.9, 0.9, 1.6, 14, C.joint, 0, 0.2, 0)); // a spearhead of a foot
    fPlate(
      foot,
      [
        [-2.2, 0.6],
        [-3.6, 0.2],
        [-3.2, -1.0],
        [-2.4, -1.0]
      ],
      1.2,
      C.shade
    ); // the heel
    const jet = node(torso, 'jet' + sfx, -5.0, 8.4, s * 2.3, true);
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 9, 10).rotateX(Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x9fefff, transparent: true, opacity: 0.85, fog: false })
    );
    m.position.y = -5.4;
    m.userData.own = true;
    jet.add(m);
    jet.visible = false;
    jet.rotation.z = -0.25;
    taper(torso, 1.6, 2.6, 1.8, C.joint, -4.9, 8.6, s * 2.3, 1.5, 1.4).rotation.z = Math.PI - 0.25; // the nozzles
    F.arm.push(arm);
    F.fore.push(fore);
    F.leg.push(leg);
    F.shin.push(shin);
    F.foot.push(foot);
    F.jet.push(jet);
  }
  FRAME_PAL.glow = glowOf;
  modelDone(g);
  g.userData.F = F;
  return g;
}
const FRAME = {
  WALK: 7, // s a stride cycle
  A: 0.36, // rad the hips swing
  /* one leg at phase p of the stride (0–0.6 on the ground, the rest swinging): [hip, knee] */
  step(p, amp) {
    p -= Math.floor(p);
    if (p < 0.6) return [amp * (1 - (2 * p) / 0.6), 0.1];
    const u = (p - 0.6) / 0.4,
      s = u * u * (3 - 2 * u);
    return [amp * (2 * s - 1), 0.1 + (1.0 * Math.sin(u * Math.PI) * amp) / this.A];
  },
  /* metres a stride cycle covers */
  stride(amp) {
    const D = FRAME_DIM;
    return 4 * (D.thigh + D.shin) * Math.sin(amp);
  },
  /* the joints: hips [L, R], knees [L, R], lean (torso forward), twist, arms [L, R] (forward swing), elbows [L, R], head yaw, drop (pelvis lowered by hand, m) */
  set(F, q) {
    const D = FRAME_DIM;
    let reach = 0;
    for (let k = 0; k < 2; k++) {
      const a = q.hip[k],
        kn = q.knee[k];
      F.leg[k].rotation.z = a;
      F.shin[k].rotation.z = -kn;
      F.foot[k].rotation.z = kn - a;
      reach = Math.max(reach, D.thigh * Math.cos(a) + D.shin * Math.cos(a - kn));
      F.arm[k].rotation.z = q.arm[k];
      F.arm[k].rotation.x = (k ? -1 : 1) * (q.out ? q.out[k] : 0.06);
      F.fore[k].rotation.z = q.elbow[k];
    }
    F.pelvis.position.y = reach + D.foot + 0.6 - (q.drop || 0); // the lower foot stands on the bottom
    F.torso.rotation.set(0, q.twist || 0, -(q.lean || 0));
    F.head.rotation.y = q.head || 0;
  },
  LEN: 76, // m a move at a gangway takes up: a cell of the grid, the gangway in its middle
  /* how long a move lasts (s); a plain walk: the time over LEN */
  dur(kind) {
    const v = this.stride(this.A) / this.WALK;
    return kind === 'duck' ? this.LEN / (0.8 * v) : kind === 'vault' ? 2 + 1.2 + 3.6 + 1.4 + 0.7 + 2 : this.LEN / v;
  },
  /* ph0: the walk's phase the move starts at (so strides run on from one move into the next); the result's `ph` is the phase now */
  pose(F, kind, t, ph0) {
    ph0 = ph0 || 0;
    const A = this.A,
      T = this.WALK,
      sm = (a, b, x) => {
        x = Math.min(1, Math.max(0, (x - a) / (b - a)));
        return x * x * (3 - 2 * x);
      };
    const walk = (ph, amp, c) => {
      // c: how far crouched (0–1): thighs forward, knees deep
      const L = this.step(ph, amp),
        R = this.step(ph + 0.5, amp),
        h = 1.27 * c,
        sw = Math.sin(ph * 2 * Math.PI);
      return {
        hip: [L[0] + h, R[0] + h],
        knee: [L[1] + 2 * h, R[1] + 2 * h],
        lean: 0.06 + 1.25 * c,
        twist: 0.09 * sw * (1 - c),
        arm: [-0.3 * sw * (1 - c) + 2.2 * c, 0.3 * sw * (1 - c) + 2.2 * c],
        elbow: [0.35 + 0.45 * c, 0.35 + 0.45 * c],
        head: 0.1 * Math.sin(t * 0.7)
      };
    };
    const out = { x: 0, y: 0, jets: false, ph: ph0 },
      v = this.stride(A) / T;
    if (kind === 'idle')
      this.set(F, {
        hip: [0.05, -0.05],
        knee: [0.12, 0.12],
        lean: 0.03 + 0.02 * Math.sin(t * 0.9),
        twist: 0.12 * Math.sin(t * 0.35),
        arm: [0.08 * Math.sin(t * 0.6), -0.08 * Math.sin(t * 0.6)],
        elbow: [0.25, 0.25],
        head: 0.6 * Math.sin(t * 0.45)
      });
    else if (kind === 'walk') {
      out.ph = ph0 + t / T;
      this.set(F, walk(out.ph, A, 0));
      out.x = v * t;
    } else if (kind === 'duck') {
      // 17 s over a cell: wade up, go down to the chest, shuffle under, come up
      const x = -this.LEN / 2 + v * 0.8 * t,
        c = sm(-31, -15, x) * (1 - sm(14, 30, x));
      out.ph = ph0 + (t / T) * (1 + 0.6 * c);
      this.set(F, walk(out.ph, A * (1 - 0.55 * c), c));
      out.x = x;
    } else if (kind === 'vault') {
      // walk up, crouch, 3.6 s in the air on the jets, land deep, walk on
      const t0 = 2,
        t1 = 3.2,
        t2 = 6.8,
        t3 = 8.2,
        x0 = -this.LEN / 2 + v * t0,
        x1 = -x0;
      if (t < t0) {
        out.ph = ph0 + t / T;
        this.set(F, walk(out.ph, A, 0));
        out.x = x0 - v * (t0 - t);
      } else if (t < t1) {
        const c = 0.55 * sm(t0, t1, t),
          q = walk(ph0 + t0 / T, A * (1 - c / 0.55), c);
        q.arm = [(-0.7 * c) / 0.55, (-0.7 * c) / 0.55];
        this.set(F, q);
        out.x = x0;
      } else if (t < t2) {
        const u = (t - t1) / (t2 - t1),
          tuck = Math.sin((Math.min(1, u * 1.6) * Math.PI) / 2) * (1 - sm(0.8, 1, u) * 0.5);
        this.set(F, {
          hip: [0.5 + 0.6 * tuck, 0.35 + 0.6 * tuck],
          knee: [1.0 + 1.0 * tuck, 0.9 + 1.0 * tuck],
          lean: 0.35,
          twist: 0,
          arm: [1.5 * tuck, 1.5 * tuck],
          elbow: [0.5, 0.5],
          head: 0
        });
        out.x = x0 + (x1 - x0) * u;
        out.y = 4 * 44 * u * (1 - u);
        out.jets = u < 0.6;
      } else if (t < t3) {
        const c = 0.7 * (1 - sm(t2, t3, t)) * Math.min(1, (t - t2) * 4 + 0.4),
          q = walk(0.25, 0, c);
        q.arm = [0.4 * c, 0.4 * c];
        this.set(F, q);
        out.x = x1;
      } else {
        out.ph = (t - t3) / T + 0.25;
        this.set(F, walk(out.ph, A * sm(t3, t3 + 1.5, t), 0));
        out.x = x1 + v * Math.max(0, t - t3 - 0.7);
      }
    } else if (kind === 'strike') {
      // a 5 s loop: wind up over the shoulder, swat down across, recover
      const p = t % 5,
        up = sm(0.3, 1.5, p) * (1 - sm(1.7, 2.0, p)),
        hit = sm(1.7, 2.0, p) * (1 - sm(2.6, 4.2, p));
      this.set(F, {
        hip: [0.12 + 0.1 * hit, -0.12],
        knee: [0.2 + 0.25 * hit, 0.15],
        lean: -0.08 * up + 0.3 * hit,
        twist: -0.5 * up + 0.6 * hit,
        arm: [0.3 * hit, 2.7 * up + 0.9 * hit],
        elbow: [0.4, 1.1 * up + 0.2],
        out: [0.06, 0.1 + 0.5 * up],
        head: -0.2 * up + 0.2 * hit
      });
    }
    for (const j of F.jet) {
      j.visible = out.jets;
      if (out.jets) j.scale.set(1, 0.8 + 0.35 * Math.sin(t * 47 + j.position.z), 1);
    }
    return out;
  }
};
const FRAME_MOVES = ['idle', 'walk', 'duck', 'vault', 'strike'];
