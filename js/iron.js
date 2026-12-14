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
   - A raid (`mode: 'hunt'`; the user, 2026-12-06: it only turned on the spot and its swats hit the air): it goes along
     the same line, a move at a time, to the stop nearest the raider it is after (`stops`: its stand, the cells' ends),
     **its own raiders first** (`e.prey`, RAID.spawnPrey; the user, 2026-12-07: a hundred metres out it turned on the
     spot again — the others circle their platforms out of its reach, and the base's guns took what came near): IRON_PREY
     of them at a time, each circling a stop on its line, near and slow enough for the fist, and nobody else fires at
     them (RAID.inFrame leaves them out). Another raider only if it comes within reach of the line; one it stood facing
     IRON_STALL s without a swat it lets be for a while.
     turning to where it goes first, and fights from there — a missile from the pod on a strong low beat (boats first:
     the fist is for what flies), a swat at a drone or a helicopter that comes within IRON_GRAB: the raider is held
     (`e.held`: RAID leaves it alone) and drawn in over the wind-up to where the fist comes down (IRON_FIST), knocked
     out of the air at the blow. A boat within IRON_STOMP of it is trodden under. The raid over, it walks home.
   - Its feet leave foam where they go in, a vault burns on its jets and comes down in a ring of spray.
   - Its skin: S.look.frame (LOOKS.frame) — the model is built again when it changes. */
const IRON_OFF = 34,
  IRON_REACH = 4,
  IRON_REST = [300, 600],
  IRON_TURN = 3.5,
  IRON_GRAB = 70,
  IRON_STOMP = 20,
  IRON_NEAR = 45,
  IRON_YAW = 0.9,
  IRON_PREY = 2,
  IRON_STALL = 6;
/* the swat (FRAME.pose 'strike', measured): the fist comes down through its arc at `hit` s; at h m over the sea it is
   lerp(fwd[0], fwd[1]) m ahead of the hips as h goes from low[0] to low[1], `side` m to the right; what it can reach: y[0]–y[1] */
const IRON_FIST = { hit: 1.88, fwd: [26, 8], low: [25, 60], side: -2.5, y: [30, 58] };
const _ip = new V3(),
  _iq = new V3(),
  _ir = new V3(),
  _ih = new V3();
const IRON = {
  g: null,
  F: null,
  skin: null,
  mode: 'none',
  t: 0,
  rest: 90,
  trip: null,
  hunt: null,
  hold: null,
  yaw: 0,
  s: 0,
  y: 0,
  air: false,
  strike: -1,
  podUp: 0,
  foamT: 0,
  seed: 1,
  bay() {
    return PLATFORMS.find(P => P.key === 'framebay' && P.lvl > 0 && P.stage == null) || null;
  },
  here() {
    return GAME.on ? !!(GAME.S.frame && GAME.S.frame.home) : true;
  },
  drop() {
    this.letGo();
    if (!this.g) return;
    this.g.traverse(o => {
      const k = NAV_MATS.indexOf(o.material);
      if (k >= 0) NAV_MATS.splice(k, 1);
    });
    this.g.removeFromParent();
    disposeTree(this.g);
    this.g = this.F = null;
    this.mode = 'none';
    this.trip = this.hunt = null;
  },
  make(skin) {
    const L = LOOKS.frame[skin] || {};
    this.g = buildFrame(L.hull != null ? L : null);
    this.F = this.g.userData.F;
    this.skin = skin;
    this.g.rotation.order = 'YXZ';
    scene.add(this.g);
  },
  /* the bay's own axes on the grid once it is turned: along its row (ux, uz), out to its sea side (wx, wz) */
  axes(B) {
    const r = B.r || 0,
      c = [1, 0, -1, 0][r],
      s = [0, 1, 0, -1][r];
    return [c, -s, s, c];
  },
  rnd() {
    let s = (this.seed = (this.seed + 0x6d2b79f5) | 0);
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  },
  /* the cells of a walk towards dir (±1) from the bay B: ['walk' | 'vault' | 'duck', …], [] if the way is shut */
  plan(B, dir) {
    const at = (i, j) => PLATFORMS.find(P => P.i === i && P.j === j),
      out = [],
      [ux, uz, wx, wz] = this.axes(B);
    for (let k = 1; k <= IRON_REACH; k++) {
      const a = at(B.i + dir * k * ux, B.j + dir * k * uz),
        b = at(B.i + dir * k * ux + wx, B.j + dir * k * uz + wz);
      if (!a && !b) break;
      if (a && DEFS[a.key] && DEFS[a.key].pier) break; // a dock: its pier and its ship
      if (b && DEFS[b.key] && DEFS[b.key].pier && PIER[b.r || 0][0] === -wx && PIER[b.r || 0][1] === -wz) break; // one in the next row turned this way: its pier lies in the lane
      out.push(a && b && a.deck && b.deck ? (this.rnd() < 0.5 ? 'vault' : 'duck') : 'walk');
    }
    return out;
  },
  /* set out: dir ±1 (0: the longer way), from: 'far' — it starts at the far end and walks home (its arrival) */
  go(dir, from) {
    const B = this.bay();
    if (!B || !this.g) return false;
    let cells = dir ? this.plan(B, dir) : null;
    if (!dir) {
      const p = this.plan(B, 1),
        m = this.plan(B, -1);
      dir = m.length > p.length ? -1 : 1;
      cells = dir > 0 ? p : m;
    }
    const v = FRAME.stride(FRAME.A) / FRAME.WALK,
      half = FRAME.LEN / 2,
      legs = [];
    // legs: { kind, a (m from home where it starts), sgn (+1 outbound), dur }: half a cell out, the cells, a turn, the cells again, half a cell home, a turn
    if (from !== 'far') {
      legs.push({ kind: 'walk', a: 0, sgn: 1, len: half });
      cells.forEach((k, n) => legs.push({ kind: k, a: half + n * FRAME.LEN, sgn: 1, len: FRAME.LEN }));
      legs.push({ kind: 'turn', a: half + cells.length * FRAME.LEN, to: -1 });
    }
    for (let n = cells.length - 1; n >= 0; n--)
      legs.push({ kind: cells[n], a: half + (n + 1) * FRAME.LEN, sgn: -1, len: FRAME.LEN });
    legs.push({ kind: 'walk', a: half, sgn: -1, len: half }, { kind: 'turn', a: 0, to: 1 });
    for (const L of legs) L.dur = L.kind === 'turn' ? IRON_TURN : L.kind === 'walk' ? L.len / v : FRAME.dur(L.kind);
    this.trip = { dir, legs, n: 0, t: 0, ph: 0, face: from === 'far' ? -1 : 1 };
    this.mode = 'trip';
    this.s = from === 'far' ? half + cells.length * FRAME.LEN : 0;
    return true;
  },
  /* ---- a raid: out along the line to where the raiders are ---- */
  /* the stops on the line, signed (+: the row's +u way): its stand, then the end of each cell either way (s = ±(LEN/2 + n·LEN)) */
  stopAt(i) {
    return i === 0 ? 0 : Math.sign(i) * (FRAME.LEN / 2 + (Math.abs(i) - 1) * FRAME.LEN);
  },
  stopOf(s) {
    const a = Math.abs(s);
    return a < FRAME.LEN / 4 ? 0 : Math.sign(s) * (1 + Math.round((a - FRAME.LEN / 2) / FRAME.LEN));
  },
  /* set out on a raid from where it is (s signed); ph: the stride's phase it is in */
  huntOn(B, s, ph) {
    this.hunt = {
      p: this.plan(B, 1),
      m: this.plan(B, -1),
      leg: null,
      ph: ph || 0,
      e: null,
      look: 0,
      stall: 0,
      ban: new Map()
    };
    this.mode = 'hunt';
    this.trip = null;
    this.s = s;
  },
  /* the move from stop i one stop towards sgn: { kind, from, sgn, len, dur } */
  huntLeg(i, sgn) {
    const j = i + sgn,
      outer = Math.abs(j) > Math.abs(i) ? j : i,
      k = Math.abs(outer); // the outer of the two stops: the cell between them is that side's cells[k - 2] (k 1: the half walk off the stand)
    let kind = k === 1 ? 'walk' : (outer > 0 ? this.hunt.p : this.hunt.m)[k - 2];
    if (kind !== 'walk') kind = this.rnd() < 0.5 ? 'vault' : 'duck'; // a gangway: over or under, drawn each time
    const v = FRAME.stride(FRAME.A) / FRAME.WALK,
      len = k === 1 ? FRAME.LEN / 2 : FRAME.LEN;
    return { kind, from: this.stopAt(i), sgn, len, t: 0, dur: kind === 'walk' ? len / v : FRAME.dur(kind) };
  },
  /* the farthest stop either way: [lowest, highest] */
  huntSpan() {
    const H = this.hunt;
    return [-(H.m.length + 1), H.p.length + 1];
  },
  /* a point on its line, s m from its stand (+: the row's +u way) */
  lineAt(B, s, out) {
    const [ux, uz, wx, wz] = this.axes(B);
    return out.set(B.group.position.x + wx * IRON_OFF + ux * s, 0, B.group.position.z + wz * IRON_OFF + uz * s);
  },
  /* where one of its own raiders is to circle (RAID.spawnPrey): a stop on its line one or two from the one it is at — it walks out to it, not the whole row; null with no machine */
  preyAt() {
    const B = this.bay();
    if (!B || !this.g) return null;
    const [lo, hi] = this.hunt ? this.huntSpan() : [-(this.plan(B, -1).length + 1), this.plan(B, 1).length + 1],
      here = this.stopOf(this.s);
    let i = here;
    for (let n = 0; n < 6 && i === here; n++) i = clamp(here + pick([-2, -1, 1, 2]), lo, hi);
    const p = this.lineAt(B, this.stopAt(i), _ih);
    return { i, x: p.x, z: p.z, B };
  },
  /* the raider to go after, kept a while: the nearest of its own (RAID.prey) first; else the nearest in the frame that comes within
     reach of its line — not a jet (they are the missiles' and the guns'), not one it gave up on */
  huntPick(B, px, pz) {
    const H = this.hunt,
      ok = x => (x.st === 'in' || x.st === 'orbit') && !((H.ban.get(x) || 0) > this.t);
    if (H.e && !ok(H.e)) H.e = null;
    if (H.e && this.t < H.look) return H.e; // kept a while: by the clock (it is asked only between two moves)
    const [ux, uz, wx, wz] = this.axes(B),
      o = this.lineAt(B, 0, _ih),
      [lo, hi] = this.huntSpan(),
      a = this.stopAt(lo) - IRON_NEAR,
      b = this.stopAt(hi) + IRON_NEAR;
    const near = L => {
      let e = null,
        bd = 1e18;
      for (const x of L) {
        const d = (x.g.position.x - px) ** 2 + (x.g.position.z - pz) ** 2;
        if (d < bd) {
          bd = d;
          e = x;
        }
      }
      return e;
    };
    const e =
      near(RAID.prey().filter(ok)) ||
      near(
        RAID.inFrame().filter(x => {
          if (x.kind === 'jet' || !ok(x)) return false;
          const dx = x.g.position.x - o.x,
            dz = x.g.position.z - o.z,
            se = dx * ux + dz * uz;
          return Math.abs(dx * wx + dz * wz) < IRON_GRAB * 0.8 && se > a && se < b;
        })
      );
    if (e !== H.e) H.stall = 0;
    H.e = e;
    H.look = this.t + 2.5;
    return e;
  },
  /* a swat begun at e: it is held, and drawn in to where the fist comes down */
  grab(e) {
    this.letGo();
    e.held = true;
    this.hold = { e, x: e.g.position.x, y: e.g.position.y, z: e.g.position.z };
    this.strike = 0;
  },
  letGo() {
    if (this.hold) {
      this.hold.e.held = false;
      this.hold = null;
    }
  },
  /* where the fist meets something h m over the sea, the machine at (px, pz) facing yaw */
  fist(px, pz, yaw, h, out) {
    const K = IRON_FIST,
      f = lerp(K.fwd[0], K.fwd[1], clamp((h - K.low[0]) / (K.low[1] - K.low[0]), 0, 1)),
      c = Math.cos(yaw),
      sn = Math.sin(yaw);
    return out.set(px + c * f + sn * K.side, h, pz - sn * f + c * K.side);
  },
  /* a strong low beat in a raid: a missile from the pod at a raider (RAID calls this) — one of its own boats if there is one, else a boat if there is one: the fist is for what flies */
  onBeat(k) {
    if (!this.g || !this.g.visible || k < 1.5 || this.air) return;
    const own = RAID.prey().filter(e => e.kind === 'boat'),
      live = own.length ? own : RAID.inFrame();
    if (!live.length || RAID.missiles.length > 6) return; // its own boats first; its own that fly are the fist's
    const boats = live.filter(e => e.kind === 'boat');
    this.F.pod.getWorldPosition(_ip);
    RAID.missile(_ip, pick(boats.length ? boats : live), null, false);
    this.podUp = 1.2;
    FX.flame.spawn(_ip, { s0: 3, s1: 0.6, life: 0.22, a0: 0.9, color: 0xffd9a0 });
    FX.smoke.spawn(_ip, { s0: 2, s1: 9, life: 2.2, a0: 0.45, color: 0xd8dde0, v: _iq.set(0, 2, 0), drag: 0.3 });
  },
  splash(x, z, n, r) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU,
        v = rand(0.5, 1) * r;
      FX.foam.emit(
        x + Math.cos(a) * rand(0, 2.5),
        z + Math.sin(a) * rand(0, 2.5),
        Math.cos(a) * v,
        Math.sin(a) * v,
        rand(2.5, 6)
      );
    }
  },
  update(dt) {
    if (GAME.on) {
      const n = this.seen == null ? 0 : GAME.evN - this.seen;
      this.seen = GAME.evN;
      if (n > 0 && GAME.events.slice(-Math.min(n, GAME.events.length)).some(e => e.type === 'frame'))
        this.arrive = true;
    } // it has just been brought home: it will walk in
    const B = this.bay();
    if (B) {
      if (B.parts === undefined) B.parts = B.group.getObjectByName('ironparts') || null;
      if (B.parts) B.parts.visible = this.here();
    } // its spares lie about the bay once it is home
    const want = B && this.here() ? (GAME.on ? GAME.S.look.frame : 'stock') : null;
    if (!want) {
      this.drop();
      return;
    }
    if (this.g && this.skin !== want) {
      const keep = { mode: this.mode, trip: this.trip, hunt: this.hunt, s: this.s };
      this.drop();
      this.make(want);
      Object.assign(this, keep);
    }
    if (!this.g) {
      this.make(want);
      this.mode = 'stand';
      this.rest = rand(40, 90);
      this.s = 0;
      this.seed = (B.i * 7919) ^ (B.j * 104729) ^ 0x51ed27;
    }
    if (this.br !== (B.r || 0)) {
      if (this.br != null && (this.trip || this.hunt)) {
        this.letGo();
        this.strike = -1;
        this.mode = 'stand';
        this.trip = this.hunt = null;
        this.s = 0;
        this.rest = rand(IRON_REST[0], IRON_REST[1]);
      }
      this.br = B.r || 0;
    } // the bay turned under a walk: that walk was planned for the other row — it is back at its stand
    if (this.arrive) {
      this.arrive = false;
      this.go(0, 'far');
    }
    if (!GAME.on && !this.did && typeof QS !== 'undefined' && QS.get('iron') === 'go') {
      this.did = true;
      this.go(0);
    } // a layout's walk, for the sheets
    const F = this.F,
      [ux, uz, wx, wz] = this.axes(B),
      th = ((B.r || 0) * Math.PI) / 2,
      hx = B.group.position.x + wx * IRON_OFF,
      hz = B.group.position.z + wz * IRON_OFF;
    const raid = (GAME.on || this.drill) && RAID.phase === 'wave'; // the whole raid on the screen, not only while the sirens sound (S.raid.alert: a wave's first RAID_LEN s)
    let o = { x: 0, y: 0, jets: false },
      dirx = this.trip ? this.trip.dir : 1,
      moving = 0;
    this.t += dt;
    if (raid && this.mode === 'stand') this.huntOn(B, 0, 0);
    if (this.mode === 'trip') {
      const T = this.trip;
      let L = T.legs[T.n];
      T.t += dt;
      while (L && T.t >= L.dur) {
        if (L.kind !== 'turn') T.ph = FRAME.pose(F, L.kind, L.dur, T.ph).ph;
        else T.face = L.to;
        T.t -= L.dur;
        L = T.legs[++T.n];
        if (L && raid) {
          this.huntOn(B, T.dir * L.a, T.ph);
          L = null;
          break;
        }
      } // a raid begun while it walked: from the end of this move on it goes where the raiders are
      if (this.mode === 'trip') {
        if (!L) {
          this.mode = 'stand';
          this.trip = null;
          this.s = 0;
          this.rest = rand(IRON_REST[0], IRON_REST[1]);
        } else if (L.kind === 'turn') {
          o = FRAME.pose(F, 'idle', this.t);
          this.s = L.a;
          const u = smoothstep(0, 1, T.t / L.dur),
            from = T.face > 0 ? 0 : Math.PI,
            to = L.to > 0 ? 0 : Math.PI;
          this.yaw = th + (dirx > 0 ? 0 : Math.PI) + from + (to - from) * u;
        } else {
          o = FRAME.pose(F, L.kind, T.t, T.ph);
          const x = L.kind === 'walk' ? o.x : o.x + FRAME.LEN / 2;
          this.s = L.a + L.sgn * x;
          this.yaw = th + (dirx > 0 ? 0 : Math.PI) + (L.sgn > 0 ? 0 : Math.PI);
          moving = 1;
        }
      }
      dirx = this.trip ? this.trip.dir : 1;
    }
    if (this.mode === 'hunt') {
      const H = this.hunt,
        px0 = hx + ux * this.s,
        pz0 = hz + uz * this.s;
      if (H.leg) {
        // a move under way is finished, whatever the raiders do meanwhile
        const L = H.leg;
        L.t += dt;
        if (L.t >= L.dur) {
          H.ph = FRAME.pose(F, L.kind, L.dur, H.ph).ph;
          this.s = L.from + L.sgn * L.len;
          H.leg = null;
          o = FRAME.pose(F, 'idle', this.t);
        } else {
          o = FRAME.pose(F, L.kind, L.t, H.ph);
          this.s = L.from + L.sgn * (L.kind === 'walk' ? o.x : o.x + FRAME.LEN / 2);
          this.yaw = th + (L.sgn > 0 ? 0 : Math.PI);
          moving = 1;
        }
      } else {
        const e = raid ? this.huntPick(B, px0, pz0) : null,
          [lo, hi] = this.huntSpan(),
          here = this.stopOf(this.s);
        let go = raid ? here : 0;
        if (e && !this.hold) {
          if (e.prey) go = clamp(e.stop, lo, hi);
          else {
            const se = (e.g.position.x - hx) * ux + (e.g.position.z - hz) * uz;
            if (Math.abs(se - this.s) > IRON_NEAR) go = clamp(this.stopOf(se), lo, hi);
          }
        } // its own: the stop it circles
        if (this.strike >= 0) {
          // a swat: the raider held is drawn in to where the fist comes down, and knocked out of the air at the blow
          const was = this.strike,
            h = this.hold;
          this.strike += dt;
          o = FRAME.pose(F, 'strike', this.strike);
          if (h && (h.e.st === 'in' || h.e.st === 'orbit')) {
            const yy = clamp(h.y, IRON_FIST.y[0], IRON_FIST.y[1]),
              P = this.fist(px0, pz0, this.yaw, yy, _iq),
              u = smoothstep(0.15, IRON_FIST.hit, this.strike);
            this.yaw +=
              clamp(angleWrap(Math.atan2(-(P.z - pz0), P.x - px0) - this.yaw), -IRON_YAW * 2 * dt, IRON_YAW * 2 * dt) *
              (1 - u);
            const g = h.e.g,
              ox = g.position.x,
              oz = g.position.z;
            g.position.set(lerp(h.x, P.x, u), lerp(h.y, P.y, u), lerp(h.z, P.z, u));
            if (dt > 0) {
              h.e.wx = (g.position.x - ox) / dt;
              h.e.wz = (g.position.z - oz) / dt;
              g.rotation.y += angleWrap(Math.atan2(-(P.z - h.z), P.x - h.x) - g.rotation.y) * Math.min(1, dt * 3);
            }
            if (was < IRON_FIST.hit && this.strike >= IRON_FIST.hit) {
              const c = Math.cos(this.yaw),
                sn = Math.sin(this.yaw),
                x = h.e;
              this.letGo();
              x.wx = c * 34;
              x.wz = -sn * 34;
              RAID.kill(x);
              x.vy = -10; // flung ahead and down, into the sea
              FX.flame.spawn(_ir.copy(g.position), { s0: 6, s1: 1, life: 0.35, a0: 1, color: 0xffd9a0 });
              for (let k = 0; k < 10; k++)
                FX.smoke.spawn(_ir, {
                  s0: 2,
                  s1: 8,
                  life: 1.2,
                  a0: 0.5,
                  color: 0xd8dde0,
                  v: _ip.set(rand(-8, 8), rand(-2, 6), rand(-8, 8)),
                  drag: 0.6
                });
            }
          } else this.letGo(); // shot down by somebody else, or gone, before the blow
          if (this.strike >= 5) {
            this.strike = -1;
            this.letGo();
          }
        } else if (go !== here) {
          // to the next stop that way: turn to it first, then the move
          const sgn = go > here ? 1 : -1,
            head = th + (sgn > 0 ? 0 : Math.PI),
            d = angleWrap(head - this.yaw);
          if (Math.abs(d) > 0.06) {
            this.yaw += clamp(d, -IRON_YAW * dt, IRON_YAW * dt);
            o = FRAME.pose(F, 'idle', this.t);
          } else {
            this.yaw = head;
            this.s = this.stopAt(here);
            H.leg = this.huntLeg(here, sgn);
            o = FRAME.pose(F, 'idle', this.t);
          }
        } else {
          // where it wants to be: face the raider, swat one that comes within reach
          o = FRAME.pose(F, 'idle', this.t);
          const aim = e ? Math.atan2(-(e.g.position.z - pz0), e.g.position.x - px0) : th;
          this.yaw += clamp(angleWrap(aim - this.yaw), -IRON_YAW * dt, IRON_YAW * dt);
          if (
            e &&
            e.kind !== 'boat' &&
            !e.breach &&
            (e.g.position.x - px0) ** 2 + (e.g.position.z - pz0) ** 2 < IRON_GRAB * IRON_GRAB &&
            Math.abs(angleWrap(aim - this.yaw)) < 0.6
          )
            this.grab(e);
          else if (e && !e.prey && (H.stall += dt) > IRON_STALL) {
            H.ban.set(e, this.t + 10);
            H.e = null;
          } // one that keeps out of reach: let be a while, not followed round and round
          if (!raid && here === 0) {
            this.mode = 'stand';
            this.hunt = null;
            this.s = 0;
            this.rest = rand(IRON_REST[0], IRON_REST[1]);
          } // home after the raid
        }
      }
      // a boat under its feet is trodden under
      if (raid && !this.air) {
        const px = hx + ux * this.s,
          pz = hz + uz * this.s;
        for (const b of RAID.alive())
          if (
            b.kind === 'boat' &&
            !b.held &&
            (b.g.position.x - px) ** 2 + (b.g.position.z - pz) ** 2 < IRON_STOMP * IRON_STOMP
          ) {
            RAID.kill(b);
            this.splash(b.g.position.x, b.g.position.z, 90, 8);
          }
      }
    }
    if (this.mode === 'stand') {
      this.yaw += angleWrap(th - this.yaw) * Math.min(1, dt * 0.8);
      o = FRAME.pose(F, 'idle', this.t);
      if (!raid && GAME.on && (this.rest -= dt) <= 0) {
        if (!this.go(0)) this.rest = 120;
        else if (!this.trip.legs.some(L => L.kind !== 'turn' && L.len > FRAME.LEN / 2)) {
          this.mode = 'stand';
          this.trip = null;
          this.rest = 600;
        }
      } // nowhere to walk: it stays
    }
    const g = this.g,
      c = Math.cos(this.yaw),
      sn = Math.sin(this.yaw),
      px = hx + ux * dirx * this.s,
      pz = hz + uz * dirx * this.s,
      was = this.y;
    g.position.set(px, -FRAME_SEA + o.y, pz);
    g.rotation.y = this.yaw;
    this.y = o.y;
    g.visible = true;
    this.podUp = Math.max(0, this.podUp - dt);
    F.pod.rotation.z = 0.2 + 0.45 * Math.min(1, this.podUp * 2);
    // the sea: foam round the legs as it wades, flame under it in a vault, a ring of spray where it comes down
    if (o.jets)
      for (const j of F.jet) {
        j.getWorldPosition(_ip);
        FX.flame.spawn(_ip, { s0: 3.5, s1: 0.8, life: 0.3, a0: 0.8, v: _iq.set(-c * 6, -22, sn * 6), color: 0x9fe8ff });
        if (Math.random() < 0.4) {
          _iq.set(_ip.x, 1, _ip.z);
          FX.smoke.spawn(_iq, {
            s0: 5,
            s1: 16,
            life: 2.5,
            a0: 0.35,
            color: 0xe6eef2,
            v: _ir.set(rand(-3, 3), 3, rand(-3, 3)),
            drag: 0.4
          });
        }
      }
    this.air = o.y > 6;
    if (was > 6 && o.y <= 6) this.splash(px, pz, 160, 9);
    if (was <= 1 && o.y > 1) this.splash(px, pz, 70, 5);
    if (moving && o.y < 1 && (this.foamT -= dt) <= 0) {
      this.foamT = 0.06;
      for (const sh of F.shin) {
        sh.getWorldPosition(_ip);
        if (_ip.y > -6) this.splash(_ip.x + c * 2, _ip.z - sn * 2, 3, 1.6);
      }
      F.torso.getWorldPosition(_ip);
      if (_ip.y < 8) this.splash(_ip.x, _ip.z, 4, 2.5);
    }
  }
};
