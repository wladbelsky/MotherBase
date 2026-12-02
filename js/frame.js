'use strict';
/* ===== The Iron Frame — CONCEPT (stage 11): the model and its moves, shown in the showroom only (?f=walk) =====
   Our own machine, built out of the base's own kit so that it belongs to it: caisson legs like a platform's, a
   hull for a chest, a wheelhouse for a head, a lattice mast and two stacks on its back, crane-jaw hands. No part,
   name or marking of any existing game's machine.
   Model space: metres, facing +x, the origin under it ON THE SEABED — it wades: the sea is at FRAME_SEA (its knees),
   a gangway's underside at FRAME_SEA + 23.2. 58 m to the top of the stacks.
   A tree of dynamic nodes (each one merged mesh or two): pelvis → torso → head, armL / armR → foreL / foreR;
   pelvis → legL / legR → shinL / shinR → footL / footR; jetL / jetR on the back (lit in a vault).
   FRAME.pose(F, kind, t) sets every joint for the move `kind` at time t and returns where the root is:
   { x (m along its path), y (m up: a vault), jets }. Pure: the same t gives the same pose. Moves: idle, walk,
   duck (wades under a gangway at x = 0), vault (jumps one on its jets), strike (a swat with the right arm). */
const FRAME_SEA = 14, FRAME_DIM = { thigh: 14.5, shin: 13.5, foot: 2, hipY: 30 };
function buildFrame() {
  const g = new THREE.Group(), D = FRAME_DIM;
  const pelvis = node(g, 'pelvis', 0, D.hipY, 0, true);
  box(pelvis, 8, 4.2, 12.5, PAL.dark, 0, 0.4, 0); cyl(pelvis, 4.6, 4.9, 1.4, 20, PAL.steel, 0, 3.2, 0); box(pelvis, 3, 2.4, 5, PAL.leg, 4.2, -0.2, 0); box(pelvis, 3.4, 3, 6, PAL.steel, -4.4, 0.6, 0);
  const torso = node(pelvis, 'torso', 0, 3.9, 0, true);
  box(torso, 8.5, 5.5, 9, PAL.leg, 0, 2.75, 0);                                                                     // the waist
  taper(torso, 13, 9, 15, PAL.white, 0.6, 10, 0, 0.82, 0.86);                                                       // the hull of a chest
  box(torso, 13.2, 0.7, 15.2, PAL.dark, 0.6, 5.9, 0); box(torso, 0.3, 3.2, 9, PAL.dark, 7.05, 9.2, 0); for (let k = 0; k < 5; k++) box(torso, 0.32, 0.5, 1.1, PAL.yellow, 7.08, 9.2, -3.6 + k * 1.8);   // the belt, a hazard panel on the prow
  box(torso, 5.5, 7, 12, PAL.steel, -6.2, 11, 0); for (let k = 0; k < 6; k++) box(torso, 0.25, 5.4, 1.1, PAL.dark, -9.0, 11, -4.4 + k * 1.76);   // the engine house, its louvres
  for (const s of [-1, 1]) { cyl(torso, 0.85, 1.05, 9, 12, PAL.dark, -6.4, 19, s * 3.6); cyl(torso, 1.0, 1.0, 0.7, 12, PAL.orange, -6.4, 22.2, s * 3.6); }   // two stacks
  navLights(torso, [[-6.4, 23, -3.6, 0xff3020], [-6.4, 23, 3.6, 0xff3020], [-2.4, 26, 0, 0xff3020]], { period: 1.6, duty: 0.5 }, 2.6, { day: true });
  lattice(torso, [-2.4, 14.5, 0], [-2.4, 25.5, 0], 3.0, 1.0, PAL.red, 4, 0.14); box(torso, 1.6, 0.25, 4.6, PAL.steel, -2.4, 22.5, 0);   // the mast and its yard
  for (const s of [-1, 1]) { box(torso, 5.2, 3.2, 3.6, PAL.olive, 0.4, 16.2, s * 5.6); for (let k = 0; k < 6; k++) box(torso, 0.12, 0.9, 0.9, PAL.black, 3.05, 15.5 + (k % 2) * 1.3, s * 5.6 - 1.1 + Math.floor(k / 2) * 1.1); }   // launchers on the shoulders
  railing(torso, rect(0.6, 0, 9, 10.5), 14.5);
  const head = node(torso, 'head', 4.4, 14.5, 0, true);
  box(head, 4.6, 3.2, 5.6, PAL.white, 0, 1.6, 0); box(head, 4.7, 1.0, 5.7, WIN_LIT, 0.1, 2.1, 0); box(head, 5.2, 0.35, 6.2, PAL.dark, 0, 3.4, 0);   // a wheelhouse
  cyl(head, 0.7, 0.7, 0.9, 12, PAL.dark, 2.5, 0.8, 1.9).rotation.z = Math.PI / 2; cyl(head, 0.55, 0.55, 0.2, 12, PAL.white, 3.0, 0.8, 1.9).rotation.z = Math.PI / 2;   // the searchlight
  strut(head, [-1, 3.5, -1.8], [-1.4, 7.5, -1.8], 0.06, PAL.white); box(head, 0.3, 0.4, 2.4, PAL.dark, 0.6, 3.9, 0);
  navLights(head, [[3.2, 0.8, 1.9, 0xfff4d0]], null, 4.5);
  head.scale.setScalar(1.35);
  const F = { g, pelvis, torso, head, arm: [], fore: [], leg: [], shin: [], foot: [], jet: [] };
  for (const s of [-1, 1]) {
    const sfx = s < 0 ? 'L' : 'R';
    const arm = node(torso, 'arm' + sfx, 0.4, 12.4, s * 9.4, true);
    cyl(arm, 2.5, 2.5, 3.4, 16, PAL.steel, 0, 0, 0).rotation.x = Math.PI / 2; box(arm, 3.4, 12, 3.2, PAL.leg, 0, -6.5, 0); box(arm, 3.6, 1.2, 3.4, PAL.dark, 0, -3.2, 0);
    for (const q of [-1, 1]) strut(arm, [q * 1.9, -1.5, 0], [q * 1.9, -11.5, 0], 0.22, PAL.pipe);                 // rams
    const fore = node(arm, 'fore' + sfx, 0, -12.6, 0, true);
    cyl(fore, 2.0, 2.0, 3.6, 14, PAL.steel, 0, 0, 0).rotation.x = Math.PI / 2; taper(fore, 3.8, 10, 3.8, PAL.white, 0, -5.6, 0, 0.8, 0.8).rotation.z = Math.PI; box(fore, 4.0, 1.0, 4.0, PAL.dark, 0, -9.6, 0);
    box(fore, 4.6, 3.4, 4.6, PAL.dark, 0, -12.2, 0);                                                              // the hand: a block and three jaws
    for (const [jx, jz] of [[1.7, 1.3], [1.7, -1.3], [-1.9, 0]]) taper(fore, 1.3, 4.2, 1.5, PAL.steel, jx, -15.6, jz, 0.5, 0.7).rotation.z = Math.PI;
    const leg = node(pelvis, 'leg' + sfx, 0, -0.6, s * 4.9, true);
    cyl(leg, 2.7, 2.7, 4.2, 16, PAL.steel, 0, 0, 0).rotation.x = Math.PI / 2; cyl(leg, 2.0, 2.3, D.thigh - 1, 14, PAL.leg, 0, -D.thigh / 2, 0);
    box(leg, 3.0, 5.5, 3.6, PAL.white, 0.9, -5.5, 0); for (const q of [-1, 1]) strut(leg, [-1.6, -2, q * 1.5], [-1.6, -12.5, q * 1.5], 0.2, PAL.pipe);
    const shin = node(leg, 'shin' + sfx, 0, -D.thigh, 0, true);
    cyl(shin, 2.4, 2.4, 4.6, 16, PAL.steel, 0, 0, 0).rotation.x = Math.PI / 2; box(shin, 2.2, 3.6, 3.4, PAL.dark, 2.0, 0.2, 0);                                     // the knee and its guard
    cyl(shin, 2.5, 1.9, D.shin - 1.5, 14, PAL.leg, 0, -D.shin / 2 + 0.4, 0); cyl(shin, 2.62, 2.5, 5, 14, PAL.splash, 0, -D.shin + 3.6, 0);                               // the caisson, its splash zone
    const foot = node(shin, 'foot' + sfx, 0, -D.shin, 0, true);
    prism(foot, [[-4, -3.4], [3.5, -3.4], [6.5, -1.8], [6.5, 1.8], [3.5, 3.4], [-4, 3.4]], -D.foot, D.foot, PAL.dark); cyl(foot, 2.3, 2.9, 1.6, 14, PAL.steel, 0, 0.3, 0);   // a pontoon of a foot
    const jet = node(torso, 'jet' + sfx, -9.4, 7.5, s * 3.4, true);
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9, 10).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.85, fog: false })); m.position.y = -6; m.userData.own = true; jet.add(m); jet.visible = false;
    cyl(torso, 1.7, 1.2, 2.2, 12, PAL.dark, -9.4, 7.2, s * 3.4);                                                 // the nozzles
    F.arm.push(arm); F.fore.push(fore); F.leg.push(leg); F.shin.push(shin); F.foot.push(foot); F.jet.push(jet);
  }
  modelDone(g); g.userData.F = F;
  return g;
}
const FRAME = {
  WALK: 7,                 // s a stride cycle
  A: 0.36,                 // rad the hips swing
  /* one leg at phase p of the stride (0–0.6 on the ground, the rest swinging): [hip, knee] */
  step(p, amp) { p -= Math.floor(p); if (p < 0.6) return [amp * (1 - 2 * p / 0.6), 0.1]; const u = (p - 0.6) / 0.4, s = u * u * (3 - 2 * u); return [amp * (2 * s - 1), 0.1 + 1.0 * Math.sin(u * Math.PI) * amp / this.A]; },
  /* metres a stride cycle covers */
  stride(amp) { const D = FRAME_DIM; return 4 * (D.thigh + D.shin) * Math.sin(amp); },
  /* the joints: hips [L, R], knees [L, R], lean (torso forward), twist, arms [L, R] (forward swing), elbows [L, R], head yaw, drop (pelvis lowered by hand, m) */
  set(F, q) {
    const D = FRAME_DIM; let reach = 0;
    for (let k = 0; k < 2; k++) {
      const a = q.hip[k], kn = q.knee[k];
      F.leg[k].rotation.z = a; F.shin[k].rotation.z = -kn; F.foot[k].rotation.z = kn - a;
      reach = Math.max(reach, D.thigh * Math.cos(a) + D.shin * Math.cos(a - kn));
      F.arm[k].rotation.z = q.arm[k]; F.arm[k].rotation.x = (k ? -1 : 1) * (q.out ? q.out[k] : 0.06); F.fore[k].rotation.z = q.elbow[k];
    }
    F.pelvis.position.y = reach + D.foot + 0.6 - (q.drop || 0);   // the lower foot stands on the bottom
    F.torso.rotation.set(0, q.twist || 0, -(q.lean || 0)); F.head.rotation.y = q.head || 0;
  },
  pose(F, kind, t) {
    const A = this.A, T = this.WALK, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const walk = (ph, amp, c) => {                          // c: how far crouched (0–1): thighs forward, knees deep
      const L = this.step(ph, amp), R = this.step(ph + 0.5, amp), h = 1.27 * c, sw = Math.sin(ph * 2 * Math.PI);
      return { hip: [L[0] + h, R[0] + h], knee: [L[1] + 2 * h, R[1] + 2 * h], lean: 0.06 + 1.25 * c, twist: 0.09 * sw * (1 - c), arm: [-0.3 * sw * (1 - c) + 2.2 * c, 0.3 * sw * (1 - c) + 2.2 * c], elbow: [0.35 + 0.45 * c, 0.35 + 0.45 * c], head: 0.1 * Math.sin(t * 0.7) };
    };
    const out = { x: 0, y: 0, jets: false }, v = this.stride(A) / T;
    if (kind === 'idle') this.set(F, { hip: [0.05, -0.05], knee: [0.12, 0.12], lean: 0.03 + 0.02 * Math.sin(t * 0.9), twist: 0.12 * Math.sin(t * 0.35), arm: [0.08 * Math.sin(t * 0.6), -0.08 * Math.sin(t * 0.6)], elbow: [0.25, 0.25], head: 0.6 * Math.sin(t * 0.45) });
    else if (kind === 'walk') { this.set(F, walk(t / T, A, 0)); out.x = v * t; }
    else if (kind === 'duck') {                             // 20 s: wade up, go down to the chest, shuffle under, come up
      const x = -52 + v * 0.8 * t, c = sm(-34, -16, x) * (1 - sm(14, 32, x));
      this.set(F, walk(t / T * (1 + 0.6 * c), A * (1 - 0.55 * c), c)); out.x = x;
    } else if (kind === 'vault') {                          // walk up, crouch, 3.6 s in the air on the jets, land deep, walk on
      const t0 = 5, t1 = 6.2, t2 = 9.8, t3 = 11.2, x0 = -26, x1 = 26;
      if (t < t0) { this.set(F, walk(t / T, A, 0)); out.x = x0 - v * (t0 - t); }
      else if (t < t1) { const c = 0.55 * sm(t0, t1, t), q = walk(t0 / T, A * (1 - c / 0.55), c); q.arm = [-0.7 * c / 0.55, -0.7 * c / 0.55]; this.set(F, q); out.x = x0; }
      else if (t < t2) {
        const u = (t - t1) / (t2 - t1), tuck = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - sm(0.8, 1, u) * 0.5);
        this.set(F, { hip: [0.5 + 0.6 * tuck, 0.35 + 0.6 * tuck], knee: [1.0 + 1.0 * tuck, 0.9 + 1.0 * tuck], lean: 0.35, twist: 0, arm: [1.5 * tuck, 1.5 * tuck], elbow: [0.5, 0.5], head: 0 });
        out.x = x0 + (x1 - x0) * u; out.y = 4 * 44 * u * (1 - u); out.jets = u < 0.6;
      } else if (t < t3) { const c = 0.7 * (1 - sm(t2, t3, t)) * Math.min(1, (t - t2) * 4 + 0.4), q = walk(0.25, 0, c); q.arm = [0.4 * c, 0.4 * c]; this.set(F, q); out.x = x1; }
      else { this.set(F, walk((t - t3) / T + 0.25, A * sm(t3, t3 + 1.5, t), 0)); out.x = x1 + v * Math.max(0, t - t3 - 0.7); }
    } else if (kind === 'strike') {                         // a 5 s loop: wind up over the shoulder, swat down across, recover
      const p = t % 5, up = sm(0.3, 1.5, p) * (1 - sm(1.7, 2.0, p)), hit = sm(1.7, 2.0, p) * (1 - sm(2.6, 4.2, p));
      this.set(F, { hip: [0.12 + 0.1 * hit, -0.12], knee: [0.2 + 0.25 * hit, 0.15], lean: -0.08 * up + 0.3 * hit, twist: -0.5 * up + 0.6 * hit, arm: [0.3 * hit, 2.7 * up + 0.9 * hit], elbow: [0.4, 1.1 * up + 0.2], out: [0.06, 0.1 + 0.5 * up], head: -0.2 * up + 0.2 * hit });
    }
    for (const j of F.jet) { j.visible = out.jets; if (out.jets) j.scale.set(1, 0.8 + 0.35 * Math.sin(t * 47 + j.position.z), 1); }
    return out;
  }
};
const FRAME_MOVES = ['idle', 'walk', 'duck', 'vault', 'strike'];
