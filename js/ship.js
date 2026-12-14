'use strict';
/* ===== SHIPS: the supply ship that calls at a dock (the view of SIM.shipAt, js/sim.js) =====
   One ship a dock, built when the dock stands (never per call) and kept hidden while it is away. The state says only
   'away' / 'moored' and how long is left; the view adds the run in (the last SHIP_FLY.in seconds of 'away': from
   beyond the frame down the lane between the rows of platforms, slowing to a stop abreast of the pier, then sideways to it) and the run out
   (the first SHIP_FLY.out seconds after it has left). It never feeds back: a ship that cannot be shown lands its
   materials all the same. Alongside, the stacks on its deck go ashore one by one. Without the game (?base= layouts)
   a dock's ship simply lies alongside. The model: 46 m, the bow to +x, the origin amidships on the waterline. */
/* in / out: s the run in and the run out take; side: the last (first) s of them spent moving sideways between the
   lane and the pier; lane: the lane's z from the dock's row — 49.5 m: clear of every pier and moored ship of that row
   (they reach 43 m) and of the next row's decks (from 56 m) */
const SHIP_FLY = { in: 90, out: 75, side: 22, lane: 49.5, loads: 6 };
function supplyShip() {
  const g = new THREE.Group(),
    b = node(g, 'hull'),
    L = 46,
    B = 4.6;
  prism(
    b,
    [
      [-L / 2, -B + 0.5],
      [-L / 2 + 1, -B],
      [12, -B],
      [19, -B * 0.7],
      [L / 2, 0],
      [19, B * 0.7],
      [12, B],
      [-L / 2 + 1, B],
      [-L / 2, B - 0.5]
    ],
    -1.6,
    4.4,
    PAL.blue
  ); // hull
  prism(
    b,
    [
      [-L / 2 - 0.06, -B + 0.5],
      [-L / 2 + 1, -B - 0.06],
      [12, -B - 0.06],
      [19.05, -B * 0.7 - 0.06],
      [L / 2 + 0.12, 0],
      [19.05, B * 0.7 + 0.06],
      [12, B + 0.06],
      [-L / 2 + 1, B + 0.06],
      [-L / 2 - 0.06, B - 0.5]
    ],
    -0.15,
    0.55,
    PAL.rust
  ); // boot topping
  box(b, 28.5, 0.2, B * 2 - 0.8, PAL.rust, -8.2, 2.9, 0); // the cargo deck
  for (const s of [-1, 1]) {
    box(b, 29, 1.1, 0.25, PAL.blue, -8.4, 3.35, s * (B - 0.15));
    for (let i = 0; i < 4; i++) cyl(b, 0.45, 0.45, 2.6, 8, PAL.black, -18 + i * 9, 1.2, s * (B + 0.4));
  } // bulwarks, fenders
  box(b, 0.25, 1.1, B * 2 - 0.3, PAL.blue, -L / 2 + 0.2, 3.35, 0);
  prism(
    b,
    [
      [6, -B],
      [12, -B],
      [19, -B * 0.7],
      [L / 2, 0],
      [19, B * 0.7],
      [12, B],
      [6, B]
    ],
    2.8,
    2.6,
    PAL.blue
  ); // the forecastle
  prism(
    b,
    [
      [6.2, -B + 0.3],
      [12, -B + 0.3],
      [18.6, -B * 0.7 + 0.2],
      [L / 2 - 0.8, 0],
      [18.6, B * 0.7 - 0.2],
      [12, B - 0.3],
      [6.2, B - 0.3]
    ],
    5.4,
    0.15,
    PAL.rust
  );
  box(b, 8.5, 2.7, B * 2 - 1.4, PAL.white, 11, 6.85, 0);
  box(b, 8.6, 0.8, B * 2 - 1.3, WIN_LIT, 11, 7.2, 0); // the house, two decks
  box(b, 7.2, 2.6, B * 2 - 2.2, PAL.white, 11.4, 9.5, 0);
  box(b, 6.2, 2.4, B * 2 + 0.6, PAL.white, 12.2, 12.0, 0);
  box(b, 6.3, 1.0, B * 2 + 0.7, PAL.glass, 12.2, 12.4, 0); // the bridge, wings over the sides
  box(b, 6.8, 0.25, B * 2 + 1.0, PAL.steel, 12.2, 13.3, 0);
  strut(b, [12.6, 13.4, 0], [12.6, 18.2, 0], 0.14, PAL.white);
  box(b, 0.2, 0.2, 3.4, PAL.white, 12.6, 16.6, 0);
  box(b, 0.3, 0.5, 2.6, PAL.dark, 11.6, 14.0, 0); // mast, yard, the radar's bar
  for (const s of [-1, 1]) {
    cyl(b, 0.75, 0.9, 4.2, 10, PAL.orange, 7.2, 10.4, s * 2.2);
    cyl(b, 0.8, 0.8, 0.5, 10, PAL.black, 7.2, 12.6, s * 2.2);
  } // twin funnels
  cyl(b, 0.9, 1.1, 1.0, 10, PAL.steel, 19.5, 5.9, 0);
  box(b, 1.6, 0.5, 1.6, PAL.dark, 19.5, 6.6, 0); // the windlass
  box(b, 3.2, 1.4, 2.4, PAL.orange, -19.5, 3.7, 0);
  cyl(b, 0.5, 0.5, 2.8, 8, PAL.steel, -19.5, 4.2, 0).rotation.x = Math.PI / 2; // the stern winch
  navLights(
    g,
    [
      [12.6, 18.4, 0, 0xfff0d0],
      [15, 12.6, -B - 0.4, 0x40ff60],
      [15, 12.6, B + 0.4, 0xff3020],
      [-L / 2 + 0.4, 4.4, 0, 0xfff0d0]
    ],
    null,
    1.8
  );
  // the load: stacks of containers that go ashore one by one (dynamic nodes load0…)
  for (let k = 0; k < SHIP_FLY.loads; k++) {
    const n = node(g, 'load' + k, -19 + Math.floor(k / 2) * 9.2 + 3.4, 3.0, (k % 2 ? 1 : -1) * 1.75, true);
    container(n, 0, 0, 0, 0, BOX_COLS[(k * 5 + 1) % 6]);
    if (k % 3 !== 1) container(n, 0, 2.6, 0, 0, BOX_COLS[(k * 3 + 4) % 6]);
  }
  modelDone(g);
  g.userData.loads = [];
  for (let k = 0; k < SHIP_FLY.loads; k++) g.userData.loads.push(g.getObjectByName('load' + k));
  return g;
}
const SHIPS = {
  list: [],
  berth(P, out) {
    return out.set(P.group.position.x, 0, P.group.position.z + DECK_HALF - 3 + 9 + P.lvl * 2 + 6.4);
  },
  drop(V) {
    V.g.traverse(o => {
      const k = NAV_MATS.indexOf(o.material);
      if (k >= 0) NAV_MATS.splice(k, 1);
    });
    V.g.removeFromParent();
    disposeTree(V.g);
    this.list.splice(this.list.indexOf(V), 1);
  },
  /* a view for every dock that stands (its deck on), none for one that is gone or was built again */
  sync() {
    for (const V of this.list.slice()) if (PLATFORMS.indexOf(V.P) < 0) this.drop(V);
    for (const P of PLATFORMS) {
      if (P.key !== 'dock' || !P.lvl || P.stage != null || this.list.some(V => V.P === P)) continue;
      const g = supplyShip();
      g.visible = false;
      scene.add(g);
      this.list.push({ P, g, ph: 'away', D: 600, foamT: 0, x: 0, z: 0, yaw: Math.PI, v: 0 });
    }
  },
  /* how far beyond the berth a run starts or ends: out of the frame wherever the view is */
  far(P) {
    const o = P.group.position;
    return (
      Math.min(BOUNDS.span, VIEW_FIT) * 0.5 +
      ENV.viewH * 1.6 +
      Math.abs((P.r || 0) % 2 ? o.z - CAM_TGT.z : o.x - CAM_TGT.x) +
      60
    );
  }, // along its run: x, or z for a dock turned east / west
  update(dt) {
    this.sync();
    if (!this.list.length) return;
    const S = GAME.on ? GAME.S : null,
      away = SHIP_EVERY - SHIP_STAY;
    for (const V of this.list) {
      const P = V.P,
        g = V.g,
        a = S ? (P.down ? null : SIM.shipAt(S, SIM.at(S, P.i, P.j))) : { st: 'moored', left: SHIP_STAY * 0.6 };
      this.berth(P, _shb);
      let ph = 'away',
        d = 0,
        loads = 0; // d: metres still to run (in) or run already (out), along x
      if (a && a.st === 'moored') {
        ph = 'moored';
        loads = Math.ceil((SHIP_FLY.loads * a.left) / SHIP_STAY);
      } else if (a && a.left <= SHIP_FLY.in) {
        ph = 'in';
        loads = SHIP_FLY.loads;
      } else if (a && away - a.left < SHIP_FLY.out) ph = 'out';
      if (ph !== V.ph) {
        if (ph === 'in' || (ph === 'out' && V.ph !== 'moored')) V.D = this.far(P);
        V.ph = ph;
      }
      if (ph === 'away') {
        g.visible = false;
        continue;
      }
      // it keeps to the lane all the way along the row, stops abreast of its pier and only then comes in sideways (and leaves the same way):
      // whatever else stands in the row — another dock's pier, its ship — is never sailed through
      const S_ = SHIP_FLY.side,
        lane = P.group.position.z + SHIP_FLY.lane;
      let k = 0; // k: 0 at the pier … 1 in the lane
      if (ph === 'in') {
        const u = Math.max(0, (a.left - S_) / (SHIP_FLY.in - S_));
        d = V.D * u * u;
        k = smoothstep(0, 1, Math.min(1, a.left / S_));
      } else if (ph === 'out') {
        const e = away - a.left,
          u = Math.max(0, (e - S_) / (SHIP_FLY.out - S_));
        d = -V.D * u * u;
        k = smoothstep(0, 1, Math.min(1, e / S_));
      }
      let x = _shb.x + d,
        z = _shb.z + (lane - _shb.z) * k;
      const th = ((P.r || 0) * Math.PI) / 2;
      if (th) {
        const o = P.group.position,
          q = P.turn(x - o.x, z - o.z);
        x = o.x + q[0];
        z = o.z + q[1];
      } // a dock turned by the player: its lane and its berth turn with it
      V.v = g.visible && dt > 0 ? Math.hypot(x - V.x, z - V.z) / dt : 0;
      V.yaw = Math.PI + th; // the bow to (its own) −x throughout
      V.x = x;
      V.z = z;
      g.visible = true;
      const h = waveH(x, z),
        c = Math.cos(V.yaw),
        s = Math.sin(V.yaw);
      g.position.set(x, h * 0.55, z);
      g.rotation.set(
        clamp((waveH(x, z + 5) - h) / 5, -0.2, 0.2) * 0.5,
        V.yaw,
        clamp((waveH(x + 12 * c, z - 12 * s) - waveH(x - 12 * c, z + 12 * s)) / 24, -0.2, 0.2) * 0.6
      );
      const L = g.userData.loads;
      for (let k = 0; k < L.length; k++) L[k].visible = k < loads;
      if (V.v > 1 && (V.foamT -= dt) <= 0) {
        // under way: a bow wave and a wake
        V.foamT = 0.05;
        const k = Math.min(1, V.v / 8);
        for (const sd of [-1, 1]) {
          FX.foam.emit(
            x + 20 * c + sd * 2.5 * s + rand(-1, 1),
            z - 20 * s + sd * 2.5 * c + rand(-1, 1),
            sd * s * 2.2 * k,
            sd * c * 2.2 * k,
            rand(2, 4) * k + 1
          );
          FX.foam.emit(
            x - 23 * c + sd * rand(0, 3.5) * s,
            z + 23 * s + sd * rand(0, 3.5) * c,
            rand(-0.4, 0.4),
            rand(-0.4, 0.4),
            rand(3, 7) * k + 1
          );
        }
      }
    }
  }
};
const _shb = new V3();
