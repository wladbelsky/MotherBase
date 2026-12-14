'use strict';
/* ===== RAID: a raid as it is seen — boats, drones and helicopters out of the haze, the base's guns answering =====
   Music arms it (AUD.armed, js/audio.js). A wave: SIM decides it the moment it starts (GAME.cmd('raidWave'): held
   off or not, what is lost — js/threat.js) and this file plays it out over RAID_LEN seconds: the raiders come in
   from beyond the frame and circle the platforms in view; the turrets fire on the low beats (a timer when the
   music has none), launchers on the strong ones, the raiders shoot back on the mid beats (sparks, no harm). Held
   off: they are shot down or turn away. A breach: one of them (it cannot be killed before) puts a missile into what
   SIM says was hit — until that lands the loss is veiled (RAID.veiled: the module does not smoke yet). The sirens
   (S.raid.alert) hold new sorties for the length of the wave. Waves come RAID_NEXT seconds apart at the closest,
   however often the music stops and starts.
   Everything is pooled: the raiders are built once in init, nothing is made per wave.
   With the Iron Frame home, a few raiders are its own (`prey`, spawnPrey; js/iron.js): over the wave's number, each
   circling a stop on the machine's line, slower and nearer than the others (a boat closes in under its feet), and
   left out of inFrame — no turret, guard, helicopter or submarine fires at them, only the machine. */
/* RAID_MANY: raiders on the screen for each the game counts; RAID_SELF: a raid by itself (a browser's AUTO RAIDS): s to the first, between two, the length of one */
const RAID_FIRST = [8, 15],
  RAID_NEXT = [240, 480],
  RAID_LEN = 52,
  RAID_QUIET = 20,
  RAID_MANY = 2,
  RAID_SELF = { first: [8, 25], calm: [150, 420], on: [70, 160] },
  RAID_PAINT = { C: 0x3a3230, C2: 0x2b2524, T: 0xb5412d };
const RAID_PREY = ['drone', 'heli', 'drone', 'boat']; // the Iron Frame's own raiders, in turn (spawnPrey)
const TURN_IN = 3.2; // s over which a raider's run in bends into its ring, and its ring opens into the way out
const TURRET_SLEW = 2.4,
  TURRET_HOLD = 2.5; // rad/s a turret turns after its target; s it keeps following one after it was last given it
const DOOR_REACH = 230; // m a door gunner reaches
const RAIDERS = {
  boat: { speed: 17, y: 0, hp: 5, ring: [66, 96], n: 10 },
  drone: { speed: 30, y: 44, hp: 2, ring: [52, 80], n: 8 },
  heli: { speed: 22, y: 36, hp: 6, ring: [78, 108], n: 4 },
  jet: { speed: 46, y: 62, hp: 4, ring: [115, 150], n: 4 } // a strike aircraft: fast, high, wide round the base (a big base draws them)
};
/* which raider the k-th of a wave is, at threat th: boats always; drones past 3, helicopters past 5, jets past 7 */
const raiderKind = (k, th) =>
  th > 7 && k % 4 === 1 ? 'jet' : th > 5 && k % 4 === 3 ? 'heli' : th > 3 && k % 3 === 2 ? 'drone' : 'boat';
function raidBoat(P) {
  P = P || RAID_PAINT;
  const g = new THREE.Group(),
    b = node(g, 'hull');
  if (P.flag) {
    // the prize taken from the raiders: their flag at the stern — black, two white bars crossed
    strut(b, [-5.0, 1.4, 0], [-5.0, 6.2, 0], 0.07, PAL.steel);
    box(b, 2.6, 1.6, 0.06, PAL.black, -6.35, 5.3, 0);
    for (const s of [-1, 1])
      for (const zz of [-0.045, 0.045]) box(b, 1.7, 0.2, 0.02, PAL.white, -6.35, 5.3, zz).rotation.z = s * 0.6;
    box(b, 0.36, 0.36, 0.11, PAL.white, -6.35, 5.3, 0);
  }
  prism(
    b,
    [
      [-5.5, -1.6],
      [3, -1.6],
      [6.2, 0],
      [3, 1.6],
      [-5.5, 1.6]
    ],
    0.15,
    1.3,
    P.C
  );
  box(b, 8.4, 0.16, 3.3, P.T, -1.2, 1.38, 0);
  box(b, 3.0, 1.5, 2.3, P.C2, -1.4, 2.2, 0);
  box(b, 0.12, 0.6, 2.0, PAL.glass, 0.12, 2.5, 0);
  box(b, 1.6, 0.9, 2.6, PAL.dark, -4.5, 1.9, 0);
  cyl(b, 0.5, 0.6, 0.5, 8, PAL.dark, 3.0, 1.7, 0);
  hcyl(b, 0.07, 2.4, PAL.black, 4.2, 1.95, 0, 0, 6);
  strut(b, [-1.4, 2.95, 0], [-1.8, 4.6, 0], 0.04, PAL.dark);
  return modelDone(g);
}
function raidDrone(P) {
  P = P || RAID_PAINT;
  const g = new THREE.Group(),
    b = node(g, 'body');
  prism(
    b,
    [
      [2.4, 0],
      [-1.7, -2.9],
      [-1.0, 0],
      [-1.7, 2.9]
    ],
    -0.1,
    0.2,
    P.C
  );
  taper(b, 3.4, 0.5, 0.6, P.C2, 0.2, 0.2, 0, 0.8, 0.6);
  hSlab(
    b,
    [
      [-0.9, 0.3],
      [-1.7, 0.3],
      [-1.9, 1.1],
      [-1.5, 1.1]
    ],
    0.08,
    P.T
  );
  cyl(b, 0.22, 0.22, 0.1, 8, PAL.black, -1.75, 0.25, 0).rotation.z = Math.PI / 2;
  return modelDone(g);
}
function raidJet(P) {
  P = P || RAID_PAINT;
  const g = new THREE.Group(),
    b = node(g, 'body');
  taper(b, 11, 1.3, 1.5, P.C, 0, 0.9, 0, 0.55, 0.5, 1.2);
  box(b, 2.2, 0.5, 0.9, PAL.glass, 2.2, 1.75, 0); // the fuselage, the canopy
  prism(
    b,
    [
      [1.5, 0],
      [-3.4, -5.6],
      [-4.6, -5.6],
      [-2.6, 0],
      [-4.6, 5.6],
      [-3.4, 5.6]
    ],
    0.75,
    0.22,
    P.C2
  ); // swept wings
  prism(
    b,
    [
      [-4.2, 0],
      [-6.0, -2.4],
      [-6.6, -2.4],
      [-5.6, 0],
      [-6.6, 2.4],
      [-6.0, 2.4]
    ],
    0.95,
    0.16,
    P.C2
  ); // the tailplane
  hSlab(
    b,
    [
      [-3.9, 1.3],
      [-5.6, 1.3],
      [-6.2, 3.6],
      [-5.4, 3.6]
    ],
    0.14,
    P.T
  );
  cyl(b, 0.5, 0.42, 0.5, 10, PAL.black, -5.7, 0.9, 0).rotation.z = Math.PI / 2; // the fin, the nozzle
  g.rotation.order = 'YXZ'; // its bank (rotation.x) is about its own nose, whatever its heading
  return modelDone(g);
}
const _rp = new V3(),
  _rq = new V3(),
  _rv = new V3();
/* ===== GUARDS: the base's own patrol — boats and quadcopters round the platforms that keep them (DEFS `boats` /
   `drones`: the command platform's one boat, the patrol-boat and the drone platforms) =====
   A view only (what they add to the defence is the module's `guard` in SIM): a unit a boat or a drone, kept by its
   cell and number. On patrol it circles its platform — a boat in the water between the platforms (r 29: clear of
   its own legs and of the neighbours' decks), a drone above. **A platform's units live on it** (a boat on its
   cradle, a quadcopter on its pad): they go out now and then, and at once in a raid, and come back.
   **A boat is handled by its platform's crane** (BOAT_CRANE, js/platform.js): the crane turns to the cradle, lifts
   the boat, swings it out over the sea and lowers it — and the other way round to bring it in; one boat at a time
   (the crane's `user`), the others wait their turn. While it works, `busy` keeps main.js from slewing it. A
   quadcopter goes straight up off its pad. The command platform's boat has no cradle and is always out.
   On patrol they fire with the turrets (RAID.volley). A platform knocked out, still being built or gone has none. */
const PRIZE_PAINT = { C: 0x1b1c1e, C2: 0x2b2524, T: 0xa3241f, flag: true },
  PRIZE_OUT = 11; // the prize boat of Black Flag; how far outside the other boats' round it keeps
const GUARD_PAINT = { C: 0x8a9399, C2: 0xd6d9d2, T: 0xe2691c },
  GUARD_R = { boat: 29, drone: 35 },
  GUARD_OUT = [70, 140],
  GUARD_REST = [30, 70],
  BOAT_K = 0.7; // BOAT_K: a guard boat's size against a raider's
/* a boat or a quadcopter in a raid leaves its round for the raiders (the user, 2026-12-04: they only circled their platform): v / back
   m/s out and home, turn rad/s, ring m off its mark (the next ones a little wider), ease m over which the run in bends into that ring,
   reach m from its platform's middle a mark may be, apart m it keeps from the others of its kind. A boat: hull m from a platform's
   middle it never comes nearer (decks are 20 m, their corners 28), clear m more it starts to steer off; pier: a platform with one has a second
   such circle on its sea side — [m out, m round] (GUARDS.rocks: review 7 — boats ran through piers and what lies at them). A mark more than
   1.2 × reach from a unit's platform is let go, and a boat takes no jet: it could only trail one out of the frame. A quadcopter: alt m up at the least while it is
   away — it flies at its mark's height or a little over it, as the raiders' own drones do, with no platform to steer round. */
const GUARD_RUN = {
  boat: { v: 14, back: 11, turn: 1.1, ring: 22, ease: 30, reach: 520, clear: 17, hull: 29, pier: [36, 15], apart: 14 },
  drone: { v: 26, back: 20, turn: 1.7, ring: 28, ease: 36, reach: 520, apart: 10, alt: 56 }
};
const DRONE_HOME = k => [11, MAIN_Y + 0.15, k < 3 ? -15.5 + k * 5.4 : 15.5];
const HOIST = { turn: 4, lift: 3, swing: 6, lower: 5, carry: 5.5 },
  DRONE_UP = [4, 4]; // s: the crane turning to its load / lifting it off the cradle / swinging it out / lowering it to the sea; m over the cradle it is carried; a drone's climb / run to its circle
/* a spinning rotor: a faint disc, not a solid plate (one shared material; transparent, so it is never merged) */
const QUAD_DISC = new THREE.MeshBasicMaterial({ color: 0x1c2228, transparent: true, opacity: 0.2, depthWrite: false });
QUAD_DISC.userData.shared = true;
function guardQuad(P) {
  const g = new THREE.Group(),
    b = node(g, 'body');
  box(b, 1.5, 0.45, 1.0, P.C, 0, 0.6, 0);
  box(b, 0.7, 0.26, 0.8, P.T, 0.4, 0.94, 0);
  box(b, 0.45, 0.4, 0.45, PAL.black, 0.55, 0.28, 0);
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ]) {
    strut(b, [0, 0.65, 0], [sx * 1.45, 0.78, sz * 1.45], 0.07, P.C2);
    cyl(b, 0.14, 0.14, 0.22, 8, PAL.dark, sx * 1.45, 0.86, sz * 1.45);
    cyl(b, 0.95, 0.95, 0.03, 16, QUAD_DISC, sx * 1.45, 0.98, sz * 1.45).castShadow = false;
    cyl(b, 0.05, 0.05, 0.6, 6, PAL.dark, sx * 0.6, 0.3, sz * 0.45);
  }
  modelDone(g);
  g.scale.setScalar(1.7);
  return g;
}
const GUARDS = {
  list: [],
  crane(u) {
    return (u.P && u.P.cranes[0]) || null;
  },
  release(u) {
    const C = this.crane(u);
    if (C && C.user === u.id) {
      C.user = null;
      C.busy = false;
      C.tgt = C.yaw;
      C.wait = rand(4, 10);
    }
  },
  drop(u) {
    this.release(u);
    u.g.removeFromParent();
    disposeTree(u.g);
    this.list.splice(this.list.indexOf(u), 1);
  },
  /* what a boat steers round: every platform's circle, and a pier's with what lies at it — [x, z, r, platform]; made anew with sync */
  rocks: [],
  chart() {
    const K = GUARD_RUN.boat,
      R = this.rocks;
    R.length = 0;
    for (const P of PLATFORMS) {
      const o = P.group.position;
      R.push([o.x, o.z, K.hull, P]);
      if (typeof DEFS !== 'undefined' && DEFS[P.key] && DEFS[P.key].pier) {
        const q = P.turn(0, K.pier[0]);
        R.push([o.x + q[0], o.z + q[1], K.pier[1], null]);
      }
    }
  },
  sync() {
    this.chart();
    const want = new Map();
    for (const P of PLATFORMS) {
      if (P.stage != null || P.down || !P.lvl) continue;
      const d = (typeof DEFS !== 'undefined' && DEFS[P.key]) || {};
      for (const kind of ['boat', 'drone']) {
        const n = d[kind + 's'] ? d[kind + 's'][P.lvl - 1] : 0;
        for (let k = 0; k < n; k++) want.set(P.i + ',' + P.j + ':' + kind + k, { P, kind, k, n });
      }
    }
    if (GAME.on && SIM.prizeGuard(GAME.S) > 0) {
      const P = PLATFORMS.find(P => P.key === 'command' && P.stage == null);
      if (P) want.set('prize', { P, kind: 'boat', k: 0, n: 1, prize: true });
    } // the boat taken from the raiders: always out, round the command platform
    for (const u of this.list.slice()) if (!want.has(u.id)) this.drop(u);
    for (const [id, w] of want) {
      let u = this.list.find(u => u.id === id);
      const boat = w.kind === 'boat',
        o = w.P.group.position,
        q = boat && w.P.key === 'boatyard' ? boatSpot(w.k) : null,
        h = q ? [q[0], MAIN_Y + 0.95, q[1]] : !boat && w.P.key === 'dronebay' ? DRONE_HOME(w.k) : null;
      if (!u) {
        const g = boat ? raidBoat(w.prize ? PRIZE_PAINT : GUARD_PAINT) : guardQuad(GUARD_PAINT);
        if (boat) g.scale.setScalar(w.prize ? 0.9 : BOAT_K);
        scene.add(g);
        u = {
          id,
          kind: w.kind,
          g,
          a: (w.P.i * 2.1 + w.P.j * 1.3 + (w.k * TAU) / w.n) % TAU,
          dir: (w.P.i + w.P.j + w.k) % 2 ? 1 : -1,
          foamT: 0,
          t: 0,
          bob: w.k * 1.7,
          st: h ? 'home' : 'patrol',
          prize: !!w.prize,
          rest: rand(4, 25),
          out: rand(GUARD_OUT[0], GUARD_OUT[1]),
          line: null,
          from: new V3(),
          r: GUARD_R[w.kind] + (boat ? (w.prize ? PRIZE_OUT : 0) : w.k * 2)
        };
        if (boat && h) {
          u.line = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 5).translate(0, 0.5, 0), M(PAL.black));
          u.line.position.y = 2.6;
          u.line.visible = false;
          g.add(u.line);
        } // the crane's fall: from the boat up to the boom's tip, as long as that is
        this.list.push(u);
      }
      if (u.P !== w.P && (u.st === 'up' || u.st === 'down')) {
        const C = w.P.cranes[0];
        if (C) {
          C.user = u.id;
          C.busy = true;
        }
      } // its platform was built again under it (an upgrade, new paint): the new crane is still its own
      u.P = w.P;
      u.x = o.x;
      u.z = o.z;
      u.k = w.k;
      u.home = h ? new V3(o.x + h[0], h[1], o.z + h[2]) : null;
      u.th = q ? q[2] : 0;
      if (q) {
        const K = BOAT_CRANE;
        u.sea = u.sea || new V3();
        u.sea.set(o.x + K.x + K.R, 0, o.z + K.z);
        u.a0 = Math.atan2(K.z, K.x + K.R);
        u.r0 = Math.hypot(K.z, K.x + K.R);
      } // under the hook at yaw 0; a0 / r0: that point on its round
    }
  },
  /* a boat on the crane's hook: the crane at `yaw`, the boat `up` metres over its cradle's height (a negative `sea`: k of the way down to the water) */
  hang(u, C, yaw, y) {
    const K = BOAT_CRANE,
      o = u.P.group.position,
      g = u.g;
    C.yaw = yaw;
    C.node.rotation.y = yaw;
    C.user = u.id;
    C.busy = true;
    g.position.set(o.x + K.x + Math.cos(yaw) * K.R, y, o.z + K.z - Math.sin(yaw) * K.R);
    g.rotation.set(0, yaw, 0);
    u.line.visible = true;
    u.line.scale.y = Math.max(0.1, (K.tipY - g.position.y) / BOAT_K - 2.6);
  },
  /* the crane's work on a boat at s seconds: out (cradle → sea) or in (sea → cradle); true when it is done */
  hoist(u, C, out) {
    const H = HOIST,
      s = u.t,
      ss = (a, b) => smoothstep(0, 1, clamp((s - a) / b, 0, 1)),
      turn = (a, b, k) => a + angleWrap(b - a) * k,
      top = u.home.y + H.carry,
      sea = waveH(u.sea.x, u.sea.z) * 0.8;
    if (out) {
      if (s < H.turn) {
        C.yaw = turn(u.y0, u.th, ss(0, H.turn));
        C.node.rotation.y = C.yaw;
        C.user = u.id;
        C.busy = true;
        u.g.position.copy(u.home);
        u.g.rotation.set(0, u.th, 0);
        u.line.visible = false;
      } // the crane comes round to it
      else if (s < H.turn + H.lift) this.hang(u, C, u.th, lerp(u.home.y, top, ss(H.turn, H.lift)));
      else if (s < H.turn + H.lift + H.swing) this.hang(u, C, turn(u.th, 0, ss(H.turn + H.lift, H.swing)), top);
      else this.hang(u, C, 0, lerp(top, sea, ss(H.turn + H.lift + H.swing, H.lower)));
    } else {
      if (s < H.turn) {
        C.yaw = turn(u.y0, 0, ss(0, H.turn));
        C.node.rotation.y = C.yaw;
        C.user = u.id;
        C.busy = true;
        u.g.position.set(u.sea.x, sea, u.sea.z);
        u.g.rotation.y += angleWrap(0 - u.g.rotation.y) * 0.1;
        u.line.visible = false;
      } // the boat lies under where the hook will be
      else if (s < H.turn + H.lower) this.hang(u, C, 0, lerp(sea, top, ss(H.turn, H.lower)));
      else if (s < H.turn + H.lower + H.swing) this.hang(u, C, turn(0, u.th, ss(H.turn + H.lower, H.swing)), top);
      else this.hang(u, C, u.th, lerp(top, u.home.y, ss(H.turn + H.lower + H.swing, H.lift)));
    }
    return s >= H.turn + H.lift + H.swing + H.lower;
  },
  update(dt) {
    if ((this.syncT = (this.syncT || 0) - dt) <= 0) {
      this.syncT = 0.5;
      this.sync();
    }
    const alert = RAID.phase === 'wave';
    for (const u of this.list) {
      const boat = u.kind === 'boat',
        C = boat && u.home ? this.crane(u) : null,
        free = !C || !C.user || C.user === u.id;
      const rT =
          boat && u.home && u.out <= 0 && !alert
            ? u.r0
            : GUARD_R[u.kind] + (boat ? (u.prize ? PRIZE_OUT : 0) : u.k * 2),
        v = boat ? 7 : 16,
        g = u.g,
        alt = 44 + u.k * 3;
      u.t += dt;
      u.bob += dt;
      if (u.st === 'patrol') u.r += clamp(rT - u.r, -dt * 1.2, dt * 1.2); // a boat eases onto the point under the hook before it comes in, and off it after it went out
      const r = u.r;
      if (u.st === 'home') {
        g.position.copy(u.home);
        g.rotation.set(0, u.th, 0);
        if (u.line) u.line.visible = false;
        if ((alert || (u.rest -= dt) <= 0) && free && (!boat || C)) {
          u.st = 'up';
          u.t = 0;
          if (C) {
            u.y0 = C.yaw;
            C.user = u.id;
            C.busy = true;
          }
        } // a boat waits for the crane
        continue;
      }
      if (u.st === 'up' || u.st === 'down') {
        let done;
        if (boat) {
          if (!C) {
            u.st = 'patrol';
            continue;
          }
          done = this.hoist(u, C, u.st === 'up');
        } else if (u.st === 'up') {
          // straight up off the pad, then over to its circle
          const a = Math.atan2(u.home.z - u.z, u.home.x - u.x),
            s = u.t;
          u.a = a;
          if (s < DRONE_UP[0])
            g.position.set(u.home.x, lerp(u.home.y, alt, smoothstep(0, 1, s / DRONE_UP[0])), u.home.z);
          else {
            const k = smoothstep(0, 1, (s - DRONE_UP[0]) / DRONE_UP[1]);
            g.position.set(lerp(u.home.x, u.x + Math.cos(a) * r, k), alt, lerp(u.home.z, u.z + Math.sin(a) * r, k));
          }
          done = s >= DRONE_UP[0] + DRONE_UP[1];
        } else {
          // back over the pad from wherever it was, then straight down
          if (u.t < DRONE_UP[1]) {
            const k = smoothstep(0, 1, u.t / DRONE_UP[1]);
            g.position.set(lerp(u.from.x, u.home.x, k), lerp(u.from.y, alt, k), lerp(u.from.z, u.home.z, k));
          } else
            g.position.set(
              u.home.x,
              lerp(alt, u.home.y, smoothstep(0, 1, (u.t - DRONE_UP[1]) / DRONE_UP[0])),
              u.home.z
            );
          g.rotation.z = 0;
          done = u.t >= DRONE_UP[0] + DRONE_UP[1];
        }
        if (done) {
          if (u.st === 'up') {
            u.st = 'patrol';
            u.out = rand(GUARD_OUT[0], GUARD_OUT[1]);
            if (boat) {
              u.a = u.a0;
              u.r = u.r0;
            }
          } else {
            u.st = 'home';
            u.rest = rand(GUARD_REST[0], GUARD_REST[1]);
          }
          if (u.line) u.line.visible = false;
          if (boat) this.release(u);
        }
        continue;
      }
      if (this.run(u, dt, alert, rT, alt)) continue; // off its round: after a raider, or on its way back
      // on patrol: round its platform
      u.a += ((u.dir * v) / r) * dt;
      u.out -= dt;
      const x = u.x + Math.cos(u.a) * r,
        z = u.z + Math.sin(u.a) * r;
      g.position.set(x, boat ? waveH(x, z) * 0.8 : alt + 2 * Math.sin(u.bob * 0.7), z);
      g.rotation.y += angleWrap(-u.a - (u.dir * Math.PI) / 2 - g.rotation.y) * Math.min(1, dt * 3);
      g.rotation.z = boat ? 0 : -u.dir * 0.18;
      if (boat && (u.foamT -= dt) <= 0) {
        u.foamT = 0.09;
        FX.foam.emit(x + rand(-1, 1), z + rand(-1, 1), rand(-0.3, 0.3), rand(-0.3, 0.3), rand(2, 4));
      }
      if (u.home && !alert && u.out <= 0) {
        // time to come in: a boat when it is under the hook's place and the crane is free, a drone from where it is
        if (!boat) {
          u.from.copy(g.position);
          u.st = 'down';
          u.t = 0;
        } else if (C && free && Math.abs(angleWrap(u.a - u.a0)) < 0.05 && Math.abs(u.r - u.r0) < 0.3) {
          u.st = 'down';
          u.t = 0;
          u.y0 = C.yaw;
          C.user = u.id;
          C.busy = true;
        }
      }
    }
  },
  /* the raider a unit goes for: the nearest in the frame within reach of its platform — a boat takes a boat before anything in the air,
     a quadcopter the other way round */
  mark(u) {
    let e = null,
      bd = Infinity;
    const R = GUARD_RUN[u.kind].reach ** 2,
      boat = u.kind === 'boat';
    for (const x of RAID.inFrame()) {
      const p = x.g.position,
        dx = p.x - u.x,
        dz = p.z - u.z;
      if (dx * dx + dz * dz > R || (boat && x.kind === 'jet')) continue;
      const d = ((p.x - u.g.position.x) ** 2 + (p.z - u.g.position.z) ** 2) * ((x.kind === 'boat') === boat ? 1 : 4);
      if (d < bd) {
        bd = d;
        e = x;
      }
    }
    return e;
  },
  /* A unit off its round (`u.free`): it steers — a heading turned at `turn`, a speed — to a ring round its mark and keeps to it, apart
     from the others of its kind; a boat slides round the platforms in its way, a quadcopter climbs over them. With no mark left it steers
     back onto its own round the same way and takes it up again where it meets it. True while the unit is placed here. A view only, as
     all of GUARDS. */
  run(u, dt, alert, rT, alt) {
    const boat = u.kind === 'boat',
      K = GUARD_RUN[u.kind],
      g = u.g,
      v0 = boat ? 7 : 16,
      ok = e => !!e && alert && (e.st === 'in' || e.st === 'orbit');
    if (!ok(u.tgt) || (u.tgt.g.position.x - u.x) ** 2 + (u.tgt.g.position.z - u.z) ** 2 > (K.reach * 1.2) ** 2)
      u.tgt = null; // gone, or led too far from its platform
    if (!u.tgt && alert && (u.pickT = (u.pickT || 0) - dt) <= 0) {
      u.pickT = 1.5;
      u.tgt = this.mark(u);
    }
    if (!u.free) {
      if (!u.tgt) return false;
      u.free = true;
      u.px = g.position.x;
      u.pz = g.position.z;
      u.h = g.rotation.y;
      u.v = v0;
      u.alt = alt;
    }
    const e = u.tgt,
      cx = e ? e.g.position.x : u.x,
      cz = e ? e.g.position.z : u.z,
      ring = e ? K.ring + (u.k % 3) * 6 : rT;
    let dx = cx - u.px,
      dz = cz - u.pz;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const k = clamp((d - ring) / K.ease, -1, 1),
      t = Math.sqrt(1 - k * k);
    let wx = dx * k + u.dir * dz * t,
      wz = dz * k - u.dir * dx * t; // in to the ring, then along it
    if (
      !e &&
      Math.abs(d - ring) < 1.5 &&
      Math.abs(angleWrap(Math.atan2(-wz, wx) - u.h)) < 0.3 &&
      (boat || Math.abs(u.alt - alt) < 0.5)
    ) {
      u.free = false;
      u.a = Math.atan2(u.pz - u.z, u.px - u.x);
      u.r = d;
      return false;
    } // on its round again
    if (boat)
      for (const [rx, rz, rr, P] of this.rocks) {
        if (!e && P === u.P) continue;
        let ox = u.px - rx,
          oz = u.pz - rz;
        const q = Math.hypot(ox, oz) || 1;
        if (q > rr + K.clear) continue;
        ox /= q;
        oz /= q;
        const w = Math.min(8, 4 * ((rr + K.clear - q) / K.clear) ** 2),
          s = -oz * wx + ox * wz,
          side = Math.abs(s) > 0.05 ? Math.sign(s) : u.dir;
        wx += (ox - oz * side) * w;
        wz += (oz + ox * side) * w;
      } // out of a platform's way, and round it
    for (const b of this.list) {
      if (b === u || !b.free || b.kind !== u.kind) continue;
      const ox = u.px - b.px,
        oz = u.pz - b.pz,
        q = Math.hypot(ox, oz) || 1;
      if (q < K.apart) {
        const w = 1.5 * (1 - q / K.apart);
        wx += (ox / q) * w;
        wz += (oz / q) * w;
      }
    }
    const dh = clamp(angleWrap(Math.atan2(-wz, wx) - u.h), -K.turn * dt, K.turn * dt);
    u.h += dh;
    const vT = e ? (d < ring + K.ease ? K.back : K.v) : d < rT + 20 ? v0 : K.back;
    u.v += clamp(vT - u.v, -4 * dt, 4 * dt);
    u.px += Math.cos(u.h) * u.v * dt;
    u.pz -= Math.sin(u.h) * u.v * dt;
    if (boat) {
      for (const [rx, rz, rr] of this.rocks) {
        const ox = u.px - rx,
          oz = u.pz - rz,
          q = Math.hypot(ox, oz);
        if (q < rr && q > 0.01) {
          u.px = rx + (ox / q) * rr;
          u.pz = rz + (oz / q) * rr;
        }
      } // whatever it steers for (a mark in the air over a deck), never in under one
      g.position.set(u.px, waveH(u.px, u.pz) * 0.8, u.pz);
      g.rotation.set(0, u.h, 0);
      if ((u.foamT -= dt) <= 0) {
        u.foamT = 0.06;
        FX.foam.emit(u.px + rand(-1, 1), u.pz + rand(-1, 1), rand(-0.4, 0.4), rand(-0.4, 0.4), rand(2.5, 5));
      }
    } else {
      // a little over its mark while it is after one, down to its own height on the way back
      const aT = e ? Math.max(K.alt, e.g.position.y + 8) + u.k * 3 : d > rT + 60 ? K.alt + u.k * 3 : alt;
      u.alt += clamp(aT - u.alt, -9 * dt, 9 * dt);
      g.position.set(u.px, u.alt + 2 * Math.sin(u.bob * 0.7), u.pz);
      g.rotation.y = u.h;
      g.rotation.z += (0.22 * clamp(dh / (K.turn * dt || 1), -1, 1) - g.rotation.z) * Math.min(1, dt * 3);
    }
    return true;
  },
  /* with the turrets, on a low beat: those on patrol fire a burst at the raider they are after, or the nearest within reach */
  fire(live) {
    for (const u of this.list) {
      if (u.st !== 'patrol') continue;
      let e =
          u.tgt && live.includes(u.tgt) && u.tgt.g.position.distanceToSquared(u.g.position) < 240 * 240 ? u.tgt : null,
        bd = 240 * 240;
      if (!e)
        for (const x of live) {
          const d = x.g.position.distanceToSquared(u.g.position);
          if (d < bd) {
            bd = d;
            e = x;
          }
        }
      if (!e) continue;
      _rp.copy(u.g.position).setY(u.g.position.y + 1.8);
      _rv
        .copy(e.g.position)
        .setY(e.g.position.y + 1)
        .sub(_rp);
      const d = _rv.length();
      _rv.multiplyScalar(1 / d);
      _rp.addScaledVector(_rv, 4);
      for (let n = 0; n < 2; n++) {
        _rq.copy(_rv).multiplyScalar(280);
        _rq.x += rand(-5, 5);
        _rq.y += rand(-3, 3);
        _rq.z += rand(-5, 5);
        FX.tracers.spawn(_rp, _rq, { life: d / 280, len: 6, w: 0.26, color: 0xffd070 });
      }
      RAID.stats.shots++;
      if (Math.random() < 0.4) {
        RAID.hurt(e, 1);
        FX.flame.spawn(e.g.position, { s0: 1.4, s1: 0.4, life: 0.16, a0: 0.9, color: 0xffc070 });
      }
    }
  }
};
const RAID = {
  on: false,
  phase: 'calm',
  t: 0,
  wait: -1,
  cool: 0,
  plan: null,
  pend: null,
  list: [],
  pool: [],
  missiles: [],
  lastLow: -9,
  auto: 0,
  tB: 0,
  fired: false,
  stats: { waves: 0, shots: 0, kills: 0 },
  init() {
    if (!GAME.on) return;
    for (const kind in RAIDERS)
      for (let k = 0; k < RAIDERS[kind].n; k++) {
        const g =
          kind === 'boat'
            ? raidBoat()
            : kind === 'drone'
              ? raidDrone()
              : kind === 'jet'
                ? raidJet()
                : buildHeli('attack', RAID_PAINT);
        g.visible = false;
        scene.add(g);
        const e = { kind, g, st: 'off', rot: [], disc: [], prey: false, O: new V3() };
        if (kind === 'heli')
          g.traverse(o => {
            if (/^rotor/.test(o.name)) e.rot.push(o);
            else if (/^disc/.test(o.name)) o.visible = true;
            else if (/^blades/.test(o.name)) o.visible = false;
          });
        this.pool.push(e);
      }
    this.on = true;
    AUD.listeners.push((b, k) => this.onBeat(b, k));
  },
  ready() {
    return this.on && GAME.S.raid.mode !== 'off';
  },
  /* raids by themselves (a browser's AUTO RAIDS switch: no music needed): armed for a while, calm for a while, at random */
  self: false,
  selfT: -1,
  selfOn: false,
  setSelf(on) {
    this.self = !!on;
    this.selfOn = false;
    this.selfT = on ? rand(RAID_SELF.first[0], RAID_SELF.first[1]) : -1;
  },
  selfArmed(dt) {
    if (!this.self) return false;
    if ((this.selfT -= dt) <= 0) {
      this.selfOn = !this.selfOn;
      const R = this.selfOn ? RAID_SELF.on : RAID_SELF.calm;
      this.selfT = rand(R[0], R[1]);
    }
    return this.selfOn;
  },
  /* a loss the wave has not shown yet */
  veiled(i, j) {
    const p = this.pend;
    return !!p && p.type === 'module' && p.i === i && p.j === j;
  },
  veiledHeli(id) {
    const p = this.pend;
    return !!p && p.type === 'heli' && p.id === id;
  },
  reveal() {
    if (!this.pend) return;
    this.pend = null;
    GAME.sync();
  },
  alive() {
    return this.list.filter(e => e.st === 'in' || e.st === 'orbit');
  },
  /* those the base fires at: the ones in the frame (shot down beyond it, a raid would never be seen) */
  inFrame() {
    return this.alive().filter(e => {
      if (e.prey || e.held) return false;
      _rq.copy(e.g.position).project(camera);
      return Math.abs(_rq.x) < 1.02 && Math.abs(_rq.y) < 1.02;
    });
  }, // not the Iron Frame's own, nor one in its swat
  /* the Iron Frame's own (spawnPrey) */
  prey() {
    return this.alive().filter(e => e.prey);
  },
  /* ---- a wave ---- */
  /* A raid lasts as long as the music (the user, 2026-12-03: it ended after one wave with the music still on).
     The game still decides a wave only every RAID_NEXT (start, then rewave: raidWave — held or through, salvage, a
     loss), and the sirens (S.raid.alert) sound for RAID_LEN after each decision; between decisions the fight goes on
     on the screen: raiders shot down are replaced (reinforce), the guns keep firing. `t` is the time since the last
     decision, `size` how many raiders the screen keeps up. */
  start() {
    const r = GAME.cmd('raidWave', Date.now());
    if (!r.ok) return;
    this.phase = 'wave';
    this.quiet = 0;
    this.list.length = 0;
    this.base = rand(0, TAU);
    this.k = 0;
    this.reT = 4;
    this.decide(r);
    RADIO.say(
      `Raid alert — ${this.size} contacts inbound.` + (GAME.S.raid.mode === 'losses' ? ' Flights go out hot.' : '')
    );
    for (let k = 0; k < this.size; k++) this.spawn(k === 0 && !r.repelled);
  },
  /* the music back after a quiet passage, the next wave not yet due (the user, 2026-12-03: half a song in, the raid
     was over and nobody came): the fight is taken up again at once, with nothing decided and no sirens */
  resume() {
    this.phase = 'wave';
    this.quiet = 0;
    this.list.length = 0;
    this.base = rand(0, TAU);
    this.k = 0;
    this.reT = 4;
    this.plan = { ok: true, repelled: true, n: this.lastN, told: true };
    this.pend = null;
    this.t = RAID_LEN;
    this.fired = false;
    this.calmed = true;
    this.next = this.cool;
    this.size = Math.min(this.pool.length - (IRON.g ? IRON_PREY : 0), this.lastN * RAID_MANY);
    for (let k = 0; k < this.size; k++) this.spawn(false);
  },
  /* a wave decided by the game: its plan, the loss it may bring (veiled until it is seen to land), the clock from here */
  decide(r) {
    GAME.cmd('raidAlert', true);
    this.plan = r;
    this.pend = r.loss || null;
    if (this.pend) GAME.sync();
    this.t = 0;
    this.fired = false;
    this.calmed = false;
    this.tB = rand(16, 26);
    this.next = rand(RAID_NEXT[0], RAID_NEXT[1]);
    this.stats.waves++;
    this.size = Math.min(this.pool.length - (IRON.g ? IRON_PREY : 0), r.n * RAID_MANY);
    this.lastN = r.n;
  },
  /* the next wave of a raid still going on: decided like the first; the one that gets through is a raider just come */
  rewave() {
    const r = GAME.cmd('raidWave', Date.now());
    if (!r.ok) return;
    for (const e of this.list) e.breach = false;
    this.decide(r);
    RADIO.say('Another wave is coming in.');
    if (!r.repelled && !this.spawn(true)) {
      const e = this.alive().find(e => !e.prey);
      if (e) {
        e.breach = true;
        e.t = 0;
      }
    }
  },
  /* a raider out of the pool, in from beyond the frame; breach: the one whose missile gets through. → it, or null */
  spawn(breach) {
    const r = this.plan,
      k = this.k++,
      th = SIM.threat(GAME.S),
      kind = raiderKind(k, th);
    const e = this.pool.find(e => e.st === 'off' && e.kind === kind) || this.pool.find(e => e.st === 'off');
    if (!e) return null;
    const near = PLATFORMS.filter(P => P.stage == null)
      .sort((a, b) => a.group.position.distanceToSquared(CAM_TGT) - b.group.position.distanceToSquared(CAM_TGT))
      .slice(0, 4);
    const S = RAIDERS[e.kind];
    let T = pick(near);
    e.breach = !!breach;
    if (e.breach && r.loss) {
      const c = r.loss.type === 'module' ? r.loss : GAME.S.helis.find(h => h.id === r.loss.id) || {};
      T = PLATFORMS.find(P => P.i === c.i && P.j === c.j) || T;
    }
    Object.assign(e, {
      st: 'in',
      T,
      prey: false,
      hp: S.hp,
      a: this.base + k * 2.399,
      dir: Math.random() < 0.5 ? 1 : -1,
      r: ENV.viewH * 1.15 + 160 + (k % 16) * 12,
      ring: rand(S.ring[0], S.ring[1]),
      s: 1,
      t: 0,
      fireT: rand(0, 1),
      smoke: 0
    });
    e.g.visible = true;
    e.g.rotation.set(0, 0, 0);
    this.place(e, 0);
    if (!this.list.includes(e)) this.list.push(e);
    return e;
  },
  /* one of the Iron Frame's own (js/iron.js): in from beyond the frame to a stop on its line (IRON.preyAt), round it near
     enough for the fist; drones and helicopters most, a boat now and then. Over the wave's number. → it, or null */
  spawnPrey() {
    const P = IRON.preyAt();
    if (!P) return null;
    const want = RAID_PREY[(this.preyK = (this.preyK || 0) + 1) % RAID_PREY.length],
      e =
        this.pool.find(e => e.st === 'off' && e.kind === want) ||
        this.pool.find(e => e.st === 'off' && e.kind !== 'jet');
    if (!e) return null;
    const S = RAIDERS[e.kind],
      k = this.k++;
    e.O.set(P.x, 0, P.z);
    Object.assign(e, {
      st: 'in',
      T: P.B,
      prey: true,
      stop: P.i,
      breach: false,
      hp: S.hp,
      a: this.base + k * 2.399,
      dir: Math.random() < 0.5 ? 1 : -1,
      r: ENV.viewH * 1.15 + 160,
      ring: e.kind === 'boat' ? rand(36, 44) : rand(28, 42),
      s: 1,
      t: 0,
      fireT: rand(0, 1),
      smoke: 0
    });
    e.g.visible = true;
    e.g.rotation.set(0, 0, 0);
    this.place(e, 0);
    if (!this.list.includes(e)) this.list.push(e);
    return e;
  },
  /* a raider's place: on a spiral in to its ring round its platform (the Iron Frame's own: round its stop, e.O), then round it; out the same way */
  place(e, dt) {
    const S = RAIDERS[e.kind],
      c = e.prey ? e.O : e.T.group.position,
      g = e.g;
    /* e.s: how much of its way is straight in or out (1) rather than round the ring (0). It eases — the run in
       flattens into the ring over the last TURN_IN seconds of it, the way out opens from the ring — so a raider
       curves onto its circle and off it (the user, 2026-12-03: an aircraft changed course by some 90° at once,
       where the spiral met the ring) */
    if (e.st === 'in') {
      e.s = clamp((e.r - e.ring) / (S.speed * 1.6 * TURN_IN), 0, 1);
      e.r = Math.max(e.ring, e.r - S.speed * 1.6 * Math.max(Math.sqrt(e.s), 0.02) * dt);
      if (e.r - e.ring < 0.1) {
        e.st = 'orbit';
        e.s = 0;
      }
    } // the way in slows as the root of e.s: it is on its ring in twice TURN_IN, its speed in gone by then (in proportion to e.s itself the last metres took 12 s more, and the breach's missile came late or not at all: review 6)
    else if (e.st === 'out') {
      e.s = Math.min(1, (e.s || 0) + dt / TURN_IN);
      e.r += S.speed * 1.8 * smoothstep(0, 1, e.s) * dt;
    } else {
      e.s = 0;
      if (e.prey && e.kind === 'boat') e.r = e.ring = Math.max(6, e.ring - dt * 1.2);
    } // the Iron Frame's boat closes in on its stop: under its feet in the end
    e.a += ((e.dir * S.speed) / Math.max(e.r, 40)) * dt * lerp(1, 0.35, smoothstep(0, 1, e.s)) * (e.prey ? 0.45 : 1); // its own go round slower than it turns (IRON_YAW): it keeps its face to them
    _rq.copy(g.position);
    const x = c.x + Math.cos(e.a) * e.r,
      z = c.z + Math.sin(e.a) * e.r,
      y = S.y ? S.y + 3 * Math.sin(e.t * 0.9 + e.a) : waveH(x, z) * 0.8;
    g.position.set(x, y, z);
    if (dt > 0) {
      const dx = x - _rq.x,
        dz = z - _rq.z;
      e.wx = dx / dt;
      e.wz = dz / dt;
      if (dx * dx + dz * dz > 1e-6) g.rotation.y += angleWrap(Math.atan2(-dz, dx) - g.rotation.y) * Math.min(1, dt * 5);
    }
    if (e.kind === 'jet') {
      const bank = e.dir * lerp(0.55, 0.15, e.s);
      g.rotation.x = dt > 0 ? g.rotation.x + (bank - g.rotation.x) * Math.min(1, dt * 2) : bank;
    } // banked into its turn, rolling in and out of it
  },
  update(dt) {
    if (!this.on) return;
    const armed = (AUD.armed || this.selfArmed(dt)) && this.ready();
    this.cool = Math.max(0, this.cool - dt);
    if (this.phase === 'calm') {
      if (!armed) this.wait = -1;
      else {
        if (this.wait < 0) this.wait = this.cool > 0 && this.lastN ? rand(2, 5) : rand(RAID_FIRST[0], RAID_FIRST[1]);
        if ((this.wait -= dt) <= 0) {
          if (this.cool <= 0) this.start();
          else if (this.lastN) this.resume();
        }
      }
    } else this.wave(dt, armed);
    this.fly(dt);
  },
  /* the wallpaper stood still for gap s of real time (GAME.back): if the music is found gone on coming back, that
     time counts as quiet — the raiders turn away at once, or are simply gone after a long while */
  stood(gap) {
    if (this.phase === 'wave' && gap > 0) this.lull = { gap, t: 3 };
  },
  wave(dt, armed) {
    if (this.lull) {
      if (!armed) {
        this.quiet = (this.quiet || 0) + this.lull.gap;
        this.lull = null;
      } else if ((this.lull.t -= dt) <= 0) this.lull = null;
    }
    this.quiet = armed ? 0 : (this.quiet || 0) + dt; // the music paused: they do not turn away at once — only after RAID_QUIET s of it (the user, 2026-12-03: a pause ended the raid)
    this.t += dt;
    const over = this.quiet > RAID_QUIET,
      hot = this.t < RAID_LEN,
      guns =
        this.guns().length > 0 ||
        GUARDS.list.length > 0 ||
        HELIS.list.some(V => V.ph === 'cap' || V.cap) ||
        this.subs().length > 0;
    for (const e of this.list) {
      e.t += dt;
      if (e.held && (e.st === 'in' || e.st === 'orbit')) {
        for (const r of e.rot) r.rotation.y += dt * 26 * r.userData.dir;
        continue;
      } // in the Iron Frame's swat (js/iron.js): it moves it
      if (e.st === 'in' || e.st === 'orbit' || e.st === 'out') {
        if (
          e.st !== 'out' &&
          (over || (this.plan.repelled && !guns && this.t > 30) || (e.breach && this.fired && e.t > this.tB + 8))
        )
          e.st = 'out';
        this.place(e, dt);
        if (e.kind === 'boat' && (e.fireT -= dt) <= 0) {
          e.fireT = 0.07;
          FX.foam.emit(
            e.g.position.x + rand(-1, 1),
            e.g.position.z + rand(-1, 1),
            rand(-0.4, 0.4),
            rand(-0.4, 0.4),
            rand(2, 4)
          );
        }
        for (const r of e.rot) r.rotation.y += dt * 26 * r.userData.dir;
        if (e.st === 'out' && e.r > ENV.viewH * 1.15 + 170) this.drop(e);
      } else if (e.st === 'dead') {
        const g = e.g;
        e.dead += dt;
        if ((e.smoke -= dt) <= 0) {
          e.smoke = 0.09;
          FX.smoke.spawn(_rp.copy(g.position).setY(g.position.y + 1.5), {
            s0: 2,
            s1: rand(7, 11),
            life: rand(2.5, 4),
            a0: 0.5,
            color: 0x24211f,
            v: _rv.set(rand(-1, 1), 2.5, rand(-1, 1)),
            drag: 0.25
          });
          if (e.dead < 3) FX.flame.spawn(_rp, { s0: rand(2, 3.5), s1: 0.6, life: 0.5, a0: 0.8, color: 0xff9040 });
        }
        if (e.kind === 'boat') {
          g.position.y -= dt * 0.45;
          g.rotation.z += dt * 0.07;
          if (e.dead > 7) this.drop(e);
        } else {
          const dr = 1 - Math.min(1, dt * 0.22);
          e.vy -= 11 * dt;
          e.vx *= dr;
          e.vz *= dr;
          g.position.y += e.vy * dt;
          g.position.x += e.vx * dt;
          g.position.z += e.vz * dt;
          g.rotation.z += (clamp(-e.vy * 0.03, 0, 1.1) * -1 - g.rotation.z) * Math.min(1, dt * 1.2);
          g.rotation.x += dt * (e.kind === 'jet' ? 2.2 : 1.1); // its nose goes down as it falls faster, and it rolls
          if (g.position.y < 0) {
            for (let k = 0; k < 14; k++)
              FX.foam.emit(
                g.position.x + rand(-3, 3),
                g.position.z + rand(-3, 3),
                rand(-2, 2),
                rand(-2, 2),
                rand(3, 6)
              );
            this.drop(e);
          }
        }
      }
    }
    // the breach: its missile goes in once the raider is on its ring
    const b = this.list.find(e => e.breach);
    if (b && !this.fired && this.t >= this.tB && b.st === 'orbit') {
      this.fired = true;
      this.missile(b.g.position, null, this.aimPoint(b.T), true);
    }
    if ((over || !hot) && this.pend && !this.missiles.some(m => m.big)) this.reveal();
    if (!hot && !this.calmed) {
      this.calmed = true;
      if (this.plan.repelled || !this.fired) this.tell();
      GAME.cmd('raidAlert', false);
    } // that wave is settled: the sirens stop, the fight goes on while the music does
    if (!over && (this.subT = (this.subT || 0) - dt) <= 0) {
      this.subT = rand(3.5, 7);
      this.subFire();
    }
    if (!over && guns && (this.reT -= dt) <= 0) {
      this.reT = rand(2.5, 6);
      if (this.alive().filter(e => !e.prey).length < this.size) this.spawn(false);
    } // those shot down are replaced
    if (!over && IRON.g && IRON.mode === 'hunt' && (this.preyT = (this.preyT || 0) - dt) <= 0) {
      this.preyT = rand(2, 5);
      if (this.prey().length < IRON_PREY) this.spawnPrey();
    } // the Iron Frame's own, kept up while it hunts
    if (!over && !hot && !this.pend && (this.next -= dt) <= 0) this.rewave();
    // no beat to fire on: a steady rate instead
    if (!over && AUD.t - this.lastLow > 1.2 && (this.auto -= dt) <= 0) {
      this.auto = 0.55;
      this.volley(1.2);
    }
    if ((!this.list.some(e => e.st !== 'off') && (over || !guns)) || this.quiet > RAID_QUIET + 45) this.end();
  },
  /* where a breach lands: the lost helicopter's pad, or the platform's deck */
  aimPoint(P) {
    const l = this.plan.loss;
    if (l && l.type === 'module') P = PLATFORMS.find(Q => Q.i === l.i && Q.j === l.j) || P;
    const o = new V3(P.group.position.x + rand(-6, 6), MAIN_Y + 3, P.group.position.z + rand(-6, 6));
    if (l && l.type === 'heli') {
      const V = HELIS.list.find(v => v.id === l.id);
      if (V && V.g.visible) o.copy(V.g.position).setY(V.g.position.y + 2);
    } else if (!l) o.set(P.group.position.x + rand(-1, 1) * 30, 0.5, P.group.position.z + rand(-1, 1) * 30); // nothing lost: into the sea beside it
    return o;
  },
  end() {
    for (const e of this.list) if (e.st !== 'off') this.drop(e);
    if (this.plan && (this.plan.repelled || !this.fired)) this.tell();
    this.list.length = 0;
    this.reveal();
    this.plan = null;
    this.phase = 'calm';
    this.wait = -1;
    this.cool = Math.max(0, this.next || 0); // the next decided wave no sooner than it was due, however the music stops and starts
    GAME.cmd('raidAlert', false);
  },
  /* how the wave went, once that has been seen */
  tell() {
    const r = this.plan;
    if (!r || r.told) return;
    r.told = true;
    RADIO.say(
      RADIO.raidLine(
        r.repelled
          ? { type: 'repelled', salvage: r.salvage, streak: GAME.S.raid.streak }
          : { type: 'breach', loss: r.loss }
      )
    );
  },
  drop(e) {
    e.st = 'off';
    e.held = e.prey = false;
    e.g.visible = false;
  },
  kill(e) {
    if (e.st === 'dead' || e.st === 'off') return;
    e.held = false;
    this.stats.kills++;
    this.blast(e.g.position, e.kind === 'drone' ? 5 : 9);
    Object.assign(e, {
      st: 'dead',
      dead: 0,
      vy: rand(0, 3),
      vx: (e.wx || 0) * 0.9 + rand(-3, 3),
      vz: (e.wz || 0) * 0.9 + rand(-3, 3)
    }); // it keeps the way it had on: it falls ahead of where it was hit, not straight down (the user, 2026-12-03)
  },
  hurt(e, n) {
    if ((e.st !== 'in' && e.st !== 'orbit') || e.held) return; // one in the Iron Frame's swat is the fist's (a missile already on its way does nothing)
    e.hp -= n;
    if (e.breach && !this.fired) e.hp = Math.max(e.hp, 1);
    if (e.hp <= 0) this.kill(e);
  },
  /* ---- fire ---- */
  onBeat(band, k) {
    if (this.phase !== 'wave' || this.quiet > 0.5) return;
    if (band === 'low') {
      this.lastLow = AUD.t;
      this.volley(k);
      if (k > 1.9) this.salvo();
      IRON.onBeat(k);
    } else if (band === 'mid') this.incoming();
  },
  /* the attack helicopters up over the base fire with the turrets: a burst from the nose at the nearest raider */
  gunships(live) {
    for (const V of HELIS.list) {
      const gn = V.g.userData.guns; // a Blackhawk or a Chinook caught in the air on its way out or home: its door gunner on the raider's side fires (a damaged one does not)
      if (gn && V.g.visible && (V.ph === 'depart' || (V.ph === 'inbound' && V.ok))) {
        let e = null,
          bd = DOOR_REACH * DOOR_REACH;
        for (const x of live) {
          const d = x.g.position.distanceToSquared(V.g.position);
          if (d < bd) {
            bd = d;
            e = x;
          }
        }
        if (!e) continue;
        V.g.updateMatrixWorld();
        const side = V.g.worldToLocal(_rq.copy(e.g.position)).z >= 0 ? 1 : -1;
        V.g.localToWorld(_rp.set(gn[0], gn[1], side * gn[2]));
        _rv
          .copy(e.g.position)
          .setY(e.g.position.y + 1)
          .sub(_rp);
        const d = _rv.length();
        _rv.multiplyScalar(1 / d);
        for (let n = 0; n < 2; n++) {
          _rq.copy(_rv).multiplyScalar(290);
          _rq.x += rand(-6, 6);
          _rq.y += rand(-4, 4);
          _rq.z += rand(-6, 6);
          FX.tracers.spawn(_rp, _rq, { life: d / 290, len: 6, w: 0.26, color: 0xffd070 });
        }
        FX.flame.spawn(_rp, { s0: 0.9, s1: 0.3, life: 0.08, a0: 0.9, color: 0xffe0a0 });
        this.stats.shots++;
        this.stats.door = (this.stats.door || 0) + 1;
        if (Math.random() < 0.3) {
          this.hurt(e, 1);
          FX.flame.spawn(e.g.position, { s0: 1.4, s1: 0.4, life: 0.16, a0: 0.9, color: 0xffc070 });
        }
        continue;
      }
      if (V.ph !== 'cap') continue;
      const e = V.atk && live.includes(V.atk.e) ? V.atk.e : null;
      if (!e || e.g.position.distanceToSquared(V.g.position) > 260 * 260) continue; // the raider it is flying at, and only once its nose bears (HELIS.capStep)
      if (
        Math.abs(
          angleWrap(Math.atan2(e.g.position.z - V.g.position.z, e.g.position.x - V.g.position.x) + V.g.rotation.y)
        ) > CAP.cone
      )
        continue;
      _rp.copy(V.g.position).setY(V.g.position.y + 0.8);
      _rv.copy(e.g.position).sub(_rp);
      const d = _rv.length();
      _rv.multiplyScalar(1 / d);
      _rp.addScaledVector(_rv, 5);
      for (let n = 0; n < 3; n++) {
        _rq.copy(_rv).multiplyScalar(300);
        _rq.x += rand(-5, 5);
        _rq.y += rand(-3, 3);
        _rq.z += rand(-5, 5);
        FX.tracers.spawn(_rp, _rq, { life: d / 300, len: 7, w: 0.3, color: 0xffd070 });
      }
      this.stats.shots++;
      if (Math.random() < 0.6) {
        this.hurt(e, 1);
        FX.flame.spawn(e.g.position, { s0: 1.6, s1: 0.4, life: 0.18, a0: 0.9, color: 0xffc070 });
      }
    }
  },
  guns() {
    const out = [];
    for (const P of PLATFORMS) if (!P.down && P.stage == null) for (const t of P.turrets) out.push({ P, t });
    return out;
  },
  /* every turret that has a raider within reach lays on the nearest and fires a burst */
  volley(k) {
    const live = this.inFrame();
    if (!live.length) return;
    this.gunships(live);
    GUARDS.fire(live);
    for (const { P, t } of this.guns()) {
      _rp.set(P.group.position.x + t.node.position.x, t.node.position.y + 1.4, P.group.position.z + t.node.position.z);
      let e = null,
        bd = 320 * 320;
      for (const x of live) {
        const d = x.g.position.distanceToSquared(_rp);
        if (d < bd) {
          bd = d;
          e = x;
        }
      }
      if (!e) continue;
      const yaw = Math.atan2(-(e.g.position.z - _rp.z), e.g.position.x - _rp.x);
      t.track = e;
      t.hold = TURRET_HOLD; // it is laid on by turning (updatePlatform), not by a jump (the user, 2026-12-03)
      if (Math.abs(angleWrap(yaw - t.yaw)) > 0.35) continue; // not round yet: it fires once it bears
      _rv
        .copy(e.g.position)
        .setY(e.g.position.y + 1.5)
        .sub(_rp);
      const d = _rv.length();
      _rv.multiplyScalar(1 / d);
      _rp.addScaledVector(_rv, 5);
      for (let n = 0; n < 2 + (k > 1.6 ? 1 : 0); n++) {
        _rq.copy(_rv).multiplyScalar(300);
        _rq.x += rand(-6, 6);
        _rq.y += rand(-4, 4);
        _rq.z += rand(-6, 6);
        FX.tracers.spawn(_rp, _rq, { life: d / 300, len: 7, w: 0.3, color: 0xffd070 });
      }
      FX.flame.spawn(_rp, { s0: 2.2, s1: 0.5, life: 0.09, a0: 0.9, color: 0xffd9a0 });
      this.stats.shots++;
      if (Math.random() < 0.55) {
        this.hurt(e, 1);
        FX.flame.spawn(e.g.position, { s0: 1.6, s1: 0.4, life: 0.18, a0: 0.9, color: 0xffc070 });
      }
    }
  },
  /* a missile from a defence platform with launchers (level 2 and up) */
  salvo() {
    const P = PLATFORMS.find(P => P.key === 'defence' && P.lvl >= 2 && !P.down && P.stage == null),
      live = this.inFrame();
    if (!P || !live.length || this.missiles.length > 5) return;
    this.missile(_rp.set(P.group.position.x + 12, MAIN_Y + 5, P.group.position.z - 10), pick(live), null, false);
  },
  /* the submarine, under the water by her pen, puts a missile up through it now and then */
  subs() {
    const out = [];
    for (const P of PLATFORMS)
      if (P.key === 'subpen' && !P.down && P.stage == null) for (const s of P.ships) if (s.sub) out.push({ P, s });
    return out;
  },
  subFire() {
    const live = this.inFrame();
    if (!live.length || this.missiles.length > 6) return;
    for (const { P, s } of this.subs()) {
      if (s.dive < 0.95) continue;
      const n = s.node,
        hx = (n.userData.hatch || [8])[0] + rand(-2, 4),
        q = P.turn(n.position.x + hx, n.position.z);
      _rp.set(P.group.position.x + q[0], -1.5, P.group.position.z + q[1]);
      for (let k = 0; k < 16; k++)
        FX.foam.emit(_rp.x + rand(-2.5, 2.5), _rp.z + rand(-2.5, 2.5), rand(-2.5, 2.5), rand(-2.5, 2.5), rand(3, 7));
      FX.smoke.spawn(_rq.copy(_rp).setY(1), {
        s0: 3,
        s1: rand(9, 13),
        life: rand(2, 3),
        a0: 0.45,
        color: 0xe8eef2,
        v: _rv.set(rand(-1, 1), 5, rand(-1, 1)),
        drag: 0.3
      });
      this.missile(_rp, pick(live), null, false);
      this.stats.shots++;
    }
  },
  /* the raiders' fire at the decks: sparks, no harm */
  incoming() {
    const live = this.list.filter(e => e.st === 'orbit');
    if (!live.length) return;
    const e = pick(live),
      c = e.T.group.position;
    _rp.copy(e.g.position).setY(e.g.position.y + 1.8);
    _rq.set(c.x + rand(-14, 14), MAIN_Y + rand(0, 6), c.z + rand(-14, 14));
    _rv.copy(_rq).sub(_rp);
    const d = _rv.length();
    _rv.multiplyScalar(260 / d);
    for (let n = 0; n < 3; n++) {
      _rq.copy(_rv);
      _rq.x += rand(-8, 8);
      _rq.y += rand(-5, 5);
      _rq.z += rand(-8, 8);
      FX.tracers.spawn(_rp, _rq, { life: d / 260, len: 6, w: 0.28, color: 0xff5a40 });
    }
  },
  missile(from, enemy, point, big) {
    this.missiles.push({
      p: from.clone().setY(from.y + 2),
      e: enemy,
      to: point,
      big,
      t: 0,
      acc: 0,
      v: new V3(0, big ? 12 : 30, 0)
    });
  },
  fly(dt) {
    for (let k = this.missiles.length - 1; k >= 0; k--) {
      const m = this.missiles[k];
      m.t += dt;
      const to = m.e ? m.e.g.position : m.to,
        sp = m.big ? 70 : 120;
      _rv.copy(to).sub(m.p);
      const d = _rv.length();
      _rv.multiplyScalar(sp / Math.max(d, 1e-3));
      m.v.lerp(_rv, Math.min(1, dt * 4));
      m.p.addScaledVector(m.v, dt);
      FX.flame.spawn(m.p, { s0: m.big ? 2.6 : 1.8, s1: 0.5, life: 0.12, a0: 1, color: 0xffe0a0 });
      for (m.acc += dt; m.acc > 0.035; m.acc -= 0.035)
        FX.smoke.spawn(m.p, { s0: 1.2, s1: rand(3, 5), life: rand(1.2, 2), a0: 0.4, color: 0xd8d8d8, drag: 0.4 });
      if (d < sp * dt + 3 || m.t > 9 || (m.e && m.e.st !== 'in' && m.e.st !== 'orbit')) {
        this.blast(m.p, m.big ? 16 : 7);
        if (m.e) this.hurt(m.e, 4);
        this.missiles.splice(k, 1);
        if (m.big) {
          this.reveal();
          this.tell();
        }
      }
    }
  },
  blast(p, s) {
    for (let k = 0; k < 6; k++)
      FX.flame.spawn(_rq.set(p.x + rand(-1, 1) * s * 0.2, p.y + rand(0, 1) * s * 0.2, p.z + rand(-1, 1) * s * 0.2), {
        s0: s * rand(0.4, 0.8),
        s1: s * 0.2,
        life: rand(0.25, 0.55),
        a0: 0.95,
        color: 0xffb060
      });
    for (let k = 0; k < 4; k++)
      FX.smoke.spawn(p, {
        s0: s * 0.4,
        s1: s * rand(1.1, 1.7),
        life: rand(2.5, 4.5),
        a0: 0.5,
        color: 0x2a2725,
        v: _rv.set(rand(-2, 2), rand(2, 5), rand(-2, 2)),
        drag: 0.3
      });
    AUD.pulse = Math.max(AUD.pulse, 0.6);
  }
};
