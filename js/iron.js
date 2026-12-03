'use strict';
/* ===== IRON: the Iron Frame at the base (the view of S.frame, js/glory.js; the model and its moves: js/frame.js) =====
   One machine, built when it has been brought home and its bay stands (or, without the game, wherever a ?base= layout
   has a bay). It stands in the sea off the bay's +z edge (IRON_OFF m from the platform's middle), under the gantry.
   Nothing here feeds back into the game: what it adds to the defence is counted in SIM (frameGuard).
   - A walk (`go`): along the row, in the water between it and the next row — the line every gangway of that row
     crosses. The way is cut into cells: where a gangway crosses, the cell is a `vault` or a `duck` (drawn at random),
     elsewhere a plain walk; out as far as IRON_REACH cells or the last cell before a dock (its pier and ship are in
     the way), a turn, and back the same way, the gangways taken again. Strides run on from cell to cell (the phase
     is handed over). It walks now and then by itself (IRON_REST), and in when it first comes home.
   - A raid: it stays at (or comes back to) its stand, turns to the raiders, sends a missile from the pod on a strong
     low beat and swats what comes within reach.
   - Its feet leave foam where they go in, a vault burns on its jets and comes down in a ring of spray.
   - Its skin: S.look.frame (LOOKS.frame) — the model is built again when it changes. */
const IRON_OFF = 34, IRON_REACH = 4, IRON_REST = [300, 600], IRON_TURN = 3.5, IRON_ARM = 62;
const _ip = new V3(), _iq = new V3(), _ir = new V3();
const IRON = {
  g: null, F: null, skin: null, mode: 'none', t: 0, rest: 90, trip: null, yaw: 0, s: 0, y: 0, air: false, strike: -1, podUp: 0, foamT: 0, seed: 1,
  bay() { return PLATFORMS.find(P => P.key === 'framebay' && P.lvl > 0 && P.stage == null) || null; },
  here() { return GAME.on ? !!(GAME.S.frame && GAME.S.frame.home) : true; },
  drop() { if (!this.g) return; this.g.traverse(o => { const k = NAV_MATS.indexOf(o.material); if (k >= 0) NAV_MATS.splice(k, 1); }); this.g.removeFromParent(); disposeTree(this.g); this.g = this.F = null; this.mode = 'none'; this.trip = null; },
  make(skin) { const L = LOOKS.frame[skin] || {}; this.g = buildFrame(L.hull != null ? L : null); this.F = this.g.userData.F; this.skin = skin; this.g.rotation.order = 'YXZ'; scene.add(this.g); },
  /* the bay's own axes on the grid once it is turned: along its row (ux, uz), out to its sea side (wx, wz) */
  axes(B) { const r = B.r || 0, c = [1, 0, -1, 0][r], s = [0, 1, 0, -1][r]; return [c, -s, s, c]; },
  rnd() { let s = this.seed = (this.seed + 0x6D2B79F5) | 0; s = Math.imul(s ^ (s >>> 15), 1 | s); s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s; return ((s ^ (s >>> 14)) >>> 0) / 4294967296; },
  /* the cells of a walk towards dir (±1) from the bay B: ['walk' | 'vault' | 'duck', …], [] if the way is shut */
  plan(B, dir) {
    const at = (i, j) => PLATFORMS.find(P => P.i === i && P.j === j), out = [], [ux, uz, wx, wz] = this.axes(B);
    for (let k = 1; k <= IRON_REACH; k++) {
      const a = at(B.i + dir * k * ux, B.j + dir * k * uz), b = at(B.i + dir * k * ux + wx, B.j + dir * k * uz + wz); if (!a && !b) break;
      if (a && DEFS[a.key] && DEFS[a.key].pier) break;       // a dock: its pier and its ship
      if (b && DEFS[b.key] && DEFS[b.key].pier && PIER[b.r || 0][0] === -wx && PIER[b.r || 0][1] === -wz) break;   // one in the next row turned this way: its pier lies in the lane
      out.push(a && b && a.deck && b.deck ? (this.rnd() < 0.5 ? 'vault' : 'duck') : 'walk');
    }
    return out;
  },
  /* set out: dir ±1 (0: the longer way), from: 'far' — it starts at the far end and walks home (its arrival) */
  go(dir, from) {
    const B = this.bay(); if (!B || !this.g) return false;
    let cells = dir ? this.plan(B, dir) : null;
    if (!dir) { const p = this.plan(B, 1), m = this.plan(B, -1); dir = m.length > p.length ? -1 : 1; cells = dir > 0 ? p : m; }
    const v = FRAME.stride(FRAME.A) / FRAME.WALK, half = FRAME.LEN / 2, legs = [];
    // legs: { kind, a (m from home where it starts), sgn (+1 outbound), dur }: half a cell out, the cells, a turn, the cells again, half a cell home, a turn
    if (from !== 'far') { legs.push({ kind: 'walk', a: 0, sgn: 1, len: half }); cells.forEach((k, n) => legs.push({ kind: k, a: half + n * FRAME.LEN, sgn: 1, len: FRAME.LEN })); legs.push({ kind: 'turn', a: half + cells.length * FRAME.LEN, to: -1 }); }
    for (let n = cells.length - 1; n >= 0; n--) legs.push({ kind: cells[n], a: half + (n + 1) * FRAME.LEN, sgn: -1, len: FRAME.LEN });
    legs.push({ kind: 'walk', a: half, sgn: -1, len: half }, { kind: 'turn', a: 0, to: 1 });
    for (const L of legs) L.dur = L.kind === 'turn' ? IRON_TURN : L.kind === 'walk' ? L.len / v : FRAME.dur(L.kind);
    this.trip = { dir, legs, n: 0, t: 0, ph: 0, face: from === 'far' ? -1 : 1 }; this.mode = 'trip'; this.s = from === 'far' ? half + cells.length * FRAME.LEN : 0;
    return true;
  },
  /* a strong low beat in a raid: a missile from the pod at a raider (RAID calls this) */
  onBeat(k) {
    if (!this.g || !this.g.visible || k < 1.5 || this.air) return; const live = RAID.inFrame(); if (!live.length || RAID.missiles.length > 6) return;
    this.F.pod.getWorldPosition(_ip); RAID.missile(_ip, pick(live), null, false); this.podUp = 1.2;
    FX.flame.spawn(_ip, { s0: 3, s1: 0.6, life: 0.22, a0: 0.9, color: 0xffd9a0 }); FX.smoke.spawn(_ip, { s0: 2, s1: 9, life: 2.2, a0: 0.45, color: 0xd8dde0, v: _iq.set(0, 2, 0), drag: 0.3 });
  },
  splash(x, z, n, r) { for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = rand(0.5, 1) * r; FX.foam.emit(x + Math.cos(a) * rand(0, 2.5), z + Math.sin(a) * rand(0, 2.5), Math.cos(a) * v, Math.sin(a) * v, rand(2.5, 6)); } },
  update(dt) {
    if (GAME.on) { const n = this.seen == null ? 0 : GAME.evN - this.seen; this.seen = GAME.evN; if (n > 0 && GAME.events.slice(-Math.min(n, GAME.events.length)).some(e => e.type === 'frame')) this.arrive = true; }   // it has just been brought home: it will walk in
    const B = this.bay(); if (B) { if (B.parts === undefined) B.parts = B.group.getObjectByName('ironparts') || null; if (B.parts) B.parts.visible = this.here(); }   // its spares lie about the bay once it is home
    const want = B && this.here() ? (GAME.on ? GAME.S.look.frame : 'stock') : null;
    if (!want) { this.drop(); return; }
    if (this.g && this.skin !== want) { const keep = { mode: this.mode, trip: this.trip, s: this.s }; this.drop(); this.make(want); Object.assign(this, keep); }
    if (!this.g) { this.make(want); this.mode = 'stand'; this.rest = rand(40, 90); this.s = 0; this.seed = (B.i * 7919) ^ (B.j * 104729) ^ 0x51ed27; }
    if (this.br !== (B.r || 0)) { if (this.br != null && this.trip) { this.mode = 'stand'; this.trip = null; this.s = 0; this.rest = rand(IRON_REST[0], IRON_REST[1]); } this.br = B.r || 0; }   // the bay turned under a walk: that walk was planned for the other row — it is back at its stand
    if (this.arrive) { this.arrive = false; this.go(0, 'far'); }
    if (!GAME.on && !this.did && typeof QS !== 'undefined' && QS.get('iron') === 'go') { this.did = true; this.go(0); }   // a layout's walk, for the sheets
    const F = this.F, [ux, uz, wx, wz] = this.axes(B), th = (B.r || 0) * Math.PI / 2, hx = B.group.position.x + wx * IRON_OFF, hz = B.group.position.z + wz * IRON_OFF, raid = GAME.on && GAME.S.raid.alert;
    let o = { x: 0, y: 0, jets: false }, face = 1, dirx = this.trip ? this.trip.dir : 1, moving = 0;
    this.t += dt;
    if (this.mode === 'trip') {
      const T = this.trip; let L = T.legs[T.n]; T.t += dt;
      while (L && T.t >= L.dur) { if (L.kind !== 'turn') T.ph = FRAME.pose(F, L.kind, L.dur, T.ph).ph; else T.face = L.to; T.t -= L.dur; L = T.legs[++T.n]; }
      if (!L) { this.mode = 'stand'; this.trip = null; this.s = 0; this.rest = rand(IRON_REST[0], IRON_REST[1]); }
      else if (L.kind === 'turn') { o = FRAME.pose(F, 'idle', this.t); this.s = L.a; const u = smoothstep(0, 1, T.t / L.dur), from = T.face > 0 ? 0 : Math.PI, to = L.to > 0 ? 0 : Math.PI; this.yaw = th + (dirx > 0 ? 0 : Math.PI) + from + (to - from) * u; face = 0; }
      else { o = FRAME.pose(F, L.kind, T.t, T.ph); const x = L.kind === 'walk' ? o.x : o.x + FRAME.LEN / 2; this.s = L.a + L.sgn * x; this.yaw = th + (dirx > 0 ? 0 : Math.PI) + (L.sgn > 0 ? 0 : Math.PI); moving = 1; }
    }
    if (this.mode === 'stand') {
      // in a raid: face the nearest raider, swat it if it is within reach; otherwise wait for the next walk
      let e = null, bd = 1e9; if (raid) for (const x of RAID.alive()) { const d = (x.g.position.x - hx) ** 2 + (x.g.position.z - hz) ** 2; if (d < bd) { bd = d; e = x; } }
      if (e) { const a = Math.atan2(-(e.g.position.z - hz), e.g.position.x - hx); this.yaw += angleWrap(a - this.yaw) * Math.min(1, dt * 1.2); if (bd < IRON_ARM * IRON_ARM && this.strike < 0) this.strike = 0; }
      else this.yaw += angleWrap(th - this.yaw) * Math.min(1, dt * 0.8);
      if (this.strike >= 0) { const was = this.strike; this.strike += dt; o = FRAME.pose(F, 'strike', this.strike); if (was < 2 && this.strike >= 2 && e && bd < IRON_ARM * IRON_ARM) RAID.hurt(e, 99); if (this.strike >= 5) this.strike = -1; }
      else o = FRAME.pose(F, 'idle', this.t);
      if (!raid && GAME.on && (this.rest -= dt) <= 0) { if (!this.go(0)) this.rest = 120; else if (!this.trip.legs.some(L => L.kind !== 'turn' && L.len > FRAME.LEN / 2)) { this.mode = 'stand'; this.trip = null; this.rest = 600; } }   // nowhere to walk: it stays
    }
    const g = this.g, c = Math.cos(this.yaw), sn = Math.sin(this.yaw), px = hx + ux * dirx * this.s, pz = hz + uz * dirx * this.s, was = this.y;
    g.position.set(px, -FRAME_SEA + o.y, pz); g.rotation.y = this.yaw; this.y = o.y; g.visible = true;
    this.podUp = Math.max(0, this.podUp - dt); F.pod.rotation.z = 0.2 + 0.45 * Math.min(1, this.podUp * 2);
    // the sea: foam round the legs as it wades, flame under it in a vault, a ring of spray where it comes down
    if (o.jets) for (const j of F.jet) { j.getWorldPosition(_ip); FX.flame.spawn(_ip, { s0: 3.5, s1: 0.8, life: 0.3, a0: 0.8, v: _iq.set(-c * 6, -22, sn * 6), color: 0x9fe8ff }); if (Math.random() < 0.4) { _iq.set(_ip.x, 1, _ip.z); FX.smoke.spawn(_iq, { s0: 5, s1: 16, life: 2.5, a0: 0.35, color: 0xe6eef2, v: _ir.set(rand(-3, 3), 3, rand(-3, 3)), drag: 0.4 }); } }
    this.air = o.y > 6;
    if (was > 6 && o.y <= 6) this.splash(px, pz, 160, 9); if (was <= 1 && o.y > 1) this.splash(px, pz, 70, 5);
    if (moving && o.y < 1 && (this.foamT -= dt) <= 0) { this.foamT = 0.06; for (const sh of F.shin) { sh.getWorldPosition(_ip); if (_ip.y > -6) this.splash(_ip.x + c * 2, _ip.z - sn * 2, 3, 1.6); } F.torso.getWorldPosition(_ip); if (_ip.y < 8) this.splash(_ip.x, _ip.z, 4, 2.5); }
  }
};
