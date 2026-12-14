'use strict';
/* ===== SIM: the game's economy as a pure, deterministic state machine =====
   No THREE, no DOM, no Date, no Math.random: everything is a function of the state (plain JSON, what the save holds)
   and the time passed in. So the same code runs a frame (SIM.tick(S, 0.05)), an offline catch-up (SIM.resume) and
   the tests in Node. The view reads the state and the events tick returns; it never writes the state itself — the
   player's actions go through SIM.build / upgrade / buy / setProgression / setSell, each returning { ok, why }.
   **Every cost, duration and requirement goes through SIM.cost / SIM.time / SIM.need**, which apply the progression
   difficulty (PROGRESSION) — never a bare number where it is used. */

const SIM_V = 8; // the state's schema version (SAVE migrates older ones, js/save.js)

/* Progression difficulty: multipliers on what is asked for — costs, durations, thresholds. Never on income.
   raids: the losses a raid may cause in a day (js/threat.js) — a longer game is a harder one. */
const PROGRESSION = {
  relaxed: { name: 'Relaxed', cost: 0.6, time: 0.5, need: 0.75, raids: 1 },
  standard: { name: 'Standard', cost: 1.0, time: 1.0, need: 1.0, raids: 2 },
  long: { name: 'Long', cost: 1.6, time: 2.0, need: 1.25, raids: 3 },
  marathon: { name: 'Marathon', cost: 2.5, time: 4.0, need: 1.5, raids: 4 }
};

/* The market: what a unit sells for; materials can be bought dear (the dock and the helicopters bring them cheap) */
const PRICE = { oil: 3, fuel: 9, mat: 12 };
const MAT_SELL = 6; // $ a unit of materials sold from a full store (a Materials store lets them be sold): half of what the market asks
/* The supply ship (the dock): it calls every SHIP_EVERY s of game time and lies alongside for SHIP_STAY; the dock's
   materials (`mat_in`, a minute on average) are landed while it is there; leaving, it takes up to `hold` oil — never
   more than SHIP_OIL of the stock — at SHIP_PREMIUM × the market price */
const SHIP_EVERY = 900,
  SHIP_STAY = 180,
  SHIP_OIL = 0.5,
  SHIP_PREMIUM = 1.3;
const REFINE = 2; // oil per unit of fuel
const MAT_STEPS = [0.25, 0.5, 0.75, 1]; // the same for materials: never none kept — every build takes them
const SELL_STEPS = [0, 0.1, 0.25, 0.5, 0.75, 1]; // the share of the capacity kept in stock the player may pick (what is over it is sold)
/* the side a pier module (the dock, the Iron Frame's bay) keeps to the sea: a cell's `r` (0–3, none: 0) → (di, dj);
   its model is turned r quarter turns, so its own +z comes to lie that way. The player turns it (SIM.rotate). */
const PIER = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0]
];

/* Modules: per level [1, 2, 3] — money, mat (materials), time (s to build / upgrade), and what the level gives:
   oil (per min), refine (oil per min turned into fuel), cap (storage added: oil, fuel, mat), mat (materials per min),
   bays (how many helicopters it can base: they are bought, js/ops.js), staff (people housed), and numbers the later stages read
   (speed / discount, offline hours, tier, heal, guard).
   need: what must stand first — { platforms, <module key>: level }. */
const DEMOLISH_BACK = 0.25; // of a dismantled platform's levels, at today's prices
const DEFS = {
  command: {
    name: 'Command',
    unique: true,
    money: [0, 5000, 90000],
    mat: [0, 200, 1400],
    time: [0, 1500, 14400],
    oil: [10, 14, 20],
    refine: [4, 6, 10],
    staff: [6, 10, 16],
    cap: [
      { oil: 400, fuel: 100, mat: 150 },
      { oil: 900, fuel: 250, mat: 400 },
      { oil: 2000, fuel: 600, mat: 1000 }
    ],
    limit: [8, 24, 80],
    slots: [3, 4, 6],
    bays: [1, 1, 1],
    guard0: [0.6, 0.9, 1.2],
    boats: [1, 1, 1], // its own gun and a patrol boat: a new base is not defenceless (guard0: counted in the defence only, not as a defence platform's `guard` is elsewhere)
    need: [null, { platforms: 6 }, { platforms: 18 }]
  },
  rig: {
    name: 'Drilling rig',
    money: [250, 2400, 16000],
    mat: [20, 100, 380],
    time: [150, 1350, 9000],
    oil: [30, 80, 200]
  },
  refinery: {
    name: 'Refinery',
    money: [900, 7000, 45000],
    mat: [60, 260, 880],
    time: [300, 2200, 13500],
    refine: [20, 60, 160],
    need: [{ rig: 1 }, null, null]
  },
  storage: {
    name: 'Storage',
    money: [400, 3500, 25000],
    mat: [40, 200, 750],
    time: [180, 1800, 10000],
    cap: [
      { oil: 1500, fuel: 400, mat: 300 },
      { oil: 4500, fuel: 1200, mat: 900 },
      { oil: 12000, fuel: 3200, mat: 2400 }
    ]
  },
  /* a store for materials alone (the user, 2026-12-04: one Storage at level 3 holds oil and fuel enough, never the materials): from Command 3, as
     many as wanted; one standing lets materials be sold over the stock kept (S.sell.mat, 100 % unless set: only what the store has no room for) */
  matstore: {
    name: 'Materials store',
    money: [600, 5200, 36000],
    mat: [60, 280, 950],
    time: [240, 2000, 11000],
    cap: [
      { oil: 0, fuel: 0, mat: 1500 },
      { oil: 0, fuel: 0, mat: 4500 },
      { oil: 0, fuel: 0, mat: 12000 }
    ],
    need: [{ command: 3 }, null, null]
  },
  helipad: {
    name: 'Helipad',
    money: [700, 5500, 36000],
    mat: [50, 230, 820],
    time: [240, 1800, 11000],
    bays: [1, 2, 3]
  },
  hangar: {
    name: 'Hangar',
    money: [2500, 16000, 85000],
    mat: [120, 450, 1500],
    time: [420, 2700, 14400],
    bays: [2, 4, 6],
    need: [{ helipad: 1 }, null, null]
  },
  quarters: {
    name: 'Quarters',
    money: [500, 4500, 30000],
    mat: [50, 260, 880],
    time: [240, 2200, 12000],
    staff: [12, 30, 70]
  },
  workshop: {
    name: 'Workshop',
    money: [1200, 9500, 60000],
    mat: [80, 360, 1100],
    time: [360, 2700, 14400],
    speed: [1.15, 1.3, 1.5],
    discount: [0.05, 0.1, 0.15],
    need: [{ command: 2 }, null, null]
  },
  comms: {
    name: 'Comms',
    money: [1000, 8200, 55000],
    mat: [60, 280, 1000],
    time: [300, 2700, 13500],
    offline: [24, 48, 72],
    tier: [1, 2, 3],
    need: [{ command: 2 }, null, null]
  },
  medbay: {
    name: 'Medbay',
    money: [800, 6400, 42000],
    mat: [50, 230, 820],
    time: [300, 2200, 12000],
    heal: [1.5, 2.5, 4],
    need: [{ quarters: 1 }, null, null]
  },
  defence: {
    name: 'Defense',
    money: [1500, 12000, 75000],
    mat: [120, 520, 1600],
    time: [420, 3100, 16000],
    guard: [1, 2.5, 5],
    need: [{ command: 2 }, null, null]
  },
  /* two more platforms of defence (the user, 2026-12-03): patrol boats from Command 2, drones from Command 3 —
     `boats` / `drones`: how many are out round the platform (js/raid.js GUARDS shows them; they count in `guard`) */
  boatyard: {
    name: 'Patrol boats',
    money: [2200, 15000, 90000],
    mat: [140, 560, 1700],
    time: [480, 3300, 17000],
    guard: [1.5, 3, 6],
    boats: [1, 2, 3],
    need: [{ command: 2 }, null, null]
  },
  dronebay: {
    name: 'Drone station',
    money: [9000, 60000, 320000],
    mat: [300, 900, 2400],
    time: [900, 5400, 22000],
    guard: [2.5, 5, 9],
    drones: [2, 3, 4],
    need: [{ command: 3 }, null, null]
  },
  dock: {
    name: 'Dock',
    money: [1100, 8800, 58000],
    mat: [70, 310, 1050],
    time: [360, 2700, 14400],
    pier: true,
    mat_in: [4, 10, 24],
    hold: [150, 400, 1000],
    need: [{ storage: 1 }, null, null]
  },
  /* the memorial (a lighthouse raised to those who worked the field before; the key stays `beacon`, it was the
     Lighthouse until the user renamed it, 2026-12-03): one only, it gives rating (glory, js/glory.js) and `morale` —
     people work better for it: every department's bonus is that much larger (SIM.deptMul). A late thing, kept out of
     sight until then (`secret`: nobody should sink an early game into it): a full command platform, a grown base
     and the chain Roll of Honour flown (`names`: so many of its legs; a need may name any chain, or `saga`: the first) */
  beacon: {
    name: 'Memorial',
    secret: true,
    max: 1,
    money: [40000, 260000, 1400000],
    mat: [600, 2000, 5000],
    time: [7200, 43200, 259200],
    glory: [120, 300, 700],
    morale: [0.1, 0.2, 0.3],
    need: [{ command: 3, platforms: 16, names: 3 }, { platforms: 28 }, { platforms: 40 }]
  },
  /* the space elevator (the chain Space Elevator opens it): one only. `mat_up`: materials a minute, all the time —
     no ship to wait for */
  elevator: {
    name: 'Space elevator',
    secret: true,
    max: 1,
    money: [200000, 1300000, 7000000],
    mat: [3000, 6000, 10000],
    time: [36000, 172800, 864000],
    mat_up: [12, 30, 70],
    need: [{ command: 3, lift: 5 }, null, null]
  },
  /* the submarine's pen (the chain Deep Contact brings her in): one only, a pier — she lies at its sea side, goes under
     when a raid comes and fires from there (js/raid.js) */
  /* the training ground (the chain Proving Ground opens it; the user, 2026-12-04): one only. `seats`: how many of the department picked on
     its card are on a course at a time — each course ends in a grade (js/staff.js: TRAIN, SIM.trainBeat) */
  academy: {
    name: 'Training ground',
    secret: true,
    max: 1,
    money: [180000, 1100000, 6000000],
    mat: [2500, 5000, 9000],
    time: [28800, 151200, 777600],
    seats: [1, 2, 3],
    need: [{ command: 3, prove: 6 }, null, null]
  },
  subpen: {
    name: 'Submarine pen',
    secret: true,
    max: 1,
    pier: true,
    money: [120000, 800000, 4200000],
    mat: [2000, 4500, 8000],
    time: [21600, 129600, 604800],
    guard: [4, 7, 11],
    sub: [1, 1, 1],
    need: [{ command: 2, hunt: 4 }, null, null]
  },
  /* the Iron Frame's bay: one only; it keeps its +z side to the sea as a dock does (the machine stands there). `frame`:
     what the machine adds to the base's defence once it has been brought home (js/glory.js) */
  framebay: {
    name: 'Iron Frame bay',
    secret: true,
    max: 1,
    pier: true,
    money: [150000, 950000, 5000000],
    mat: [2500, 5000, 9000],
    time: [28800, 172800, 864000],
    frame: [6, 9, 13],
    need: [{ command: 3, workshop: 2, saga: 1 }, null, null]
  }
};
/* a platform's base under any module: dearer with every platform standing — steeply for the first EARLY of them,
   then gently, so a base can go on growing for months (the limit is 80: js/main.js lets the camera roam) */
const BASE = {
  money: 250,
  mat: 20,
  time: 120,
  growth: 1.8,
  matGrowth: 1.35,
  late: 1.25,
  matLate: 1.03,
  early: 12,
  timeGrowth: 1.2,
  timeMax: 3600
};
const OFFLINE_H = 8; // hours credited at most without Comms
const SIM_STEP = 30; // a long stretch is simulated in steps of at most this (s)

const SIM = {
  /* ---- a new game ---- */
  create(now, seed) {
    const S = {
      v: SIM_V,
      created: now,
      lastSeen: now,
      t: 0,
      rng: seed >>> 0 || 1,
      prog: 'standard',
      res: { money: 300, oil: 0, fuel: 20, mat: 40 },
      sell: { oil: 0.1, fuel: 0.5 }, // the share of the capacity kept in stock; what is over it is sold as it comes
      cells: [{ i: 0, j: 0, key: 'command', lvl: 1, job: null }], // job: { to (level), left, total } while it is built / upgraded
      stats: { earned: 0, spent: 0, sold: { oil: 0, fuel: 0 }, built: 1, played: 0, offline: 0 },
      ext: {}
    }; // room for what later stages add (cosmetics, prestige)
    this.opsInit(S);
    this.staffInit(S);
    this.pilotInit(S);
    this.raidInit(S);
    this.lookInit(S);
    this.sagaInit(S);
    this.frameInit(S);
    return S; // the autopilot (js/xo.js);        // helicopters, contracts (js/ops.js), the people (js/staff.js)
  },
  /* deterministic random numbers kept in the state (mulberry32) */
  random(S) {
    let s = (S.rng = (S.rng + 0x6d2b79f5) | 0);
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },

  /* ---- reading the state ---- */
  at(S, i, j) {
    return S.cells.find(c => c.i === i && c.j === j) || null;
  },
  working(c) {
    return c.lvl > 0;
  },
  on(c) {
    return c.lvl > 0 && !c.down;
  }, // standing and not knocked out by a raid (js/threat.js): it gives what its level gives                        // a platform still being built does nothing yet (lvl 0)
  level(S, key) {
    let l = 0;
    for (const c of S.cells) if (c.key === key && c.lvl > l) l = c.lvl;
    return l;
  }, // the highest standing
  count(S, key) {
    let n = 0;
    for (const c of S.cells) if (!key || c.key === key) n++;
    return n;
  },
  /* the sum of a per-level number over every working module */
  sum(S, field) {
    let v = 0;
    for (const c of S.cells) {
      const d = DEFS[c.key][field];
      if (d && this.on(c)) v += d[c.lvl - 1];
    }
    return v;
  },
  best(S, field, none) {
    let v = none;
    for (const c of S.cells) {
      const d = DEFS[c.key][field];
      if (d && this.on(c) && (v === none || d[c.lvl - 1] > v)) v = d[c.lvl - 1];
    }
    return v;
  },
  cap(S) {
    const cap = { oil: 0, fuel: 0, mat: 0 };
    for (const c of S.cells) {
      const d = DEFS[c.key].cap;
      if (d && this.on(c)) for (const k in cap) cap[k] += d[c.lvl - 1][k];
    }
    return cap;
  },
  /* per minute: what is drawn, refined, delivered */
  rates(S) {
    return {
      oil: (this.sum(S, 'oil') + this.wellOil(S)) * this.deptMul(S, 'ext'),
      refine: this.sum(S, 'refine'),
      mat: this.sum(S, 'mat_in') + this.sum(S, 'mat_up')
    };
  },
  wellOil(S) {
    return this.chainDone(S, 'rush') ? RUSH_OIL : 0;
  }, // the well of Oil Rush: no platform, it only gives
  /* ---- the supply ship: where a dock's ship is at game time t (now: S.t). Nothing of it is stored: the calls are a
     grid in S.t shifted per dock, so a reload or time away lands in the right place.
     → { st: 'away' | 'moored', left (s to the next change) }, null: no dock working there ---- */
  shipOff(c) {
    return (((c.i * 211 + c.j * 367) % SHIP_EVERY) + SHIP_EVERY) % SHIP_EVERY;
  },
  shipAt(S, c, t) {
    if (!c || c.key !== 'dock' || !this.on(c)) return null;
    const ph = ((((t === undefined ? S.t : t) + this.shipOff(c)) % SHIP_EVERY) + SHIP_EVERY) % SHIP_EVERY,
      a = SHIP_EVERY - SHIP_STAY;
    return ph >= a ? { st: 'moored', left: SHIP_EVERY - ph } : { st: 'away', left: a - ph };
  },
  shipNext(S) {
    let h = Infinity;
    for (const c of S.cells) {
      const a = this.shipAt(S, c);
      if (a) h = Math.min(h, Math.max(a.left, 1e-6));
    }
    return h;
  },
  /* materials a minute being landed just now */
  shipMat(S) {
    let n = 0;
    for (const c of S.cells) {
      const a = this.shipAt(S, c);
      if (a && a.st === 'moored') n += (DEFS.dock.mat_in[c.lvl - 1] * SHIP_EVERY) / SHIP_STAY;
    }
    return n;
  },
  /* the last h seconds: a ship that came alongside, a ship that left (with oil, paid for) */
  shipStep(S, h, ev) {
    for (const c of S.cells) {
      const b = this.shipAt(S, c, S.t - h),
        a = b && this.shipAt(S, c);
      if (!a || a.st === b.st) continue;
      if (a.st === 'moored') {
        ev.push({ type: 'shipin', i: c.i, j: c.j });
        continue;
      }
      const oil = Math.floor(Math.min(DEFS.dock.hold[c.lvl - 1], S.res.oil * SHIP_OIL)),
        money = Math.round(oil * PRICE.oil * SHIP_PREMIUM);
      S.res.oil -= oil;
      S.res.money += money;
      S.stats.earned += money;
      S.stats.sold.oil += oil;
      ev.push({ type: 'shipout', i: c.i, j: c.j, oil, money });
    }
  },
  /* ---- where the oil and the fuel come from and go, a minute: for the cards of the two (the view only reads it).
     by: [{ key, n (modules), v }] — oil drawn (before Extraction's bonus `mul`), oil a refinery can take; feed: oil
     going into fuel just now; sell: what is sold a minute while the stock stands at `keep` (full) ---- */
  flow(S) {
    const by = f => {
      const m = {};
      for (const c of S.cells) {
        const d = DEFS[c.key][f];
        if (d && this.on(c)) {
          const o = m[c.key] || (m[c.key] = { key: c.key, n: 0, v: 0 });
          o.n++;
          o.v += d[c.lvl - 1];
        }
      }
      return Object.values(m).sort((a, b) => b.v - a.v);
    };
    const r = this.rates(S),
      cap = this.cap(S),
      feed = S.res.oil > 1 ? r.refine : Math.min(r.refine, r.oil),
      keep = k => cap[k] * Math.min(1, S.sell[k]);
    return {
      oil: {
        by: by('oil'),
        well: this.wellOil(S),
        mul: this.deptMul(S, 'ext'),
        drawn: r.oil,
        feed,
        net: r.oil - feed,
        keep: keep('oil'),
        full: S.res.oil >= keep('oil') - 1e-6,
        sell: Math.max(0, r.oil - feed),
        price: PRICE.oil,
        sold: S.stats.sold.oil
      },
      mat: {
        on: this.matSold(S),
        keep: cap.mat * this.matKeep(S),
        share: this.matKeep(S),
        full: S.res.mat >= cap.mat * this.matKeep(S) - 1e-6,
        sell: r.mat,
        price: MAT_SELL,
        sold: S.stats.sold.mat || 0
      },
      fuel: {
        by: by('refine'),
        made: feed / REFINE,
        keep: keep('fuel'),
        full: S.res.fuel >= keep('fuel') - 1e-6,
        sell: feed / REFINE,
        price: PRICE.fuel,
        sold: S.stats.sold.fuel
      }
    };
  },
  /* ---- pier modules: the side kept to the sea ---- */
  pierOf(c) {
    return DEFS[c.key].pier ? PIER[c.r || 0] : null;
  },
  /* is (i, j) the sea side of somebody's pier? (nothing is built there) */
  pierBlocks(S, i, j) {
    return S.cells.some(c => {
      const p = this.pierOf(c);
      return !!p && c.i + p[0] === i && c.j + p[1] === j;
    });
  },
  /* the first free side for a pier at (i, j), from side `from` on: 0–3, or -1 */
  pierSide(S, i, j, from) {
    for (let n = 0; n < 4; n++) {
      const k = (from + n) % 4;
      if (!this.at(S, i + PIER[k][0], j + PIER[k][1])) return k;
    }
    return -1;
  },
  limit(S) {
    return this.best(S, 'limit', 1) + (this.chainDone(S, 'drift') ? DRIFT_LIMIT : 0);
  }, // the platform towed home (Drifter) is one over the command platform's count
  offlineCap(S) {
    return this.best(S, 'offline', OFFLINE_H) * 3600;
  },
  worth(S) {
    return S.stats.spent;
  },
  speed(S) {
    return this.best(S, 'speed', 1) * this.deptMul(S, 'eng');
  }, // how fast jobs go: the workshop, Engineering

  /* ---- the progression difficulty: the only place costs, durations and thresholds are scaled ---- */
  /* Long Haul (js/glory.js) takes a little off costs and times, each one flown: the progression's own row with those two scaled */
  prog(S) {
    const p = PROGRESSION[S.prog] || PROGRESSION.standard,
      e = this.ease(S);
    if (e >= 1) return p;
    const k = p.name + e;
    if (!this._eased || this._eased.k !== k)
      this._eased = { k, p: Object.assign({}, p, { cost: p.cost * e, time: p.time * e }) };
    return this._eased.p;
  },
  round(v) {
    return v < 100 ? Math.ceil(v) : Math.ceil(v / 10) * 10;
  },
  /* what a module's level costs: { money, mat }. lvl 1 on a new site includes the platform's base. */
  cost(S, key, lvl, newSite) {
    const d = DEFS[key],
      p = this.prog(S),
      disc = 1 - this.best(S, 'discount', 0),
      n = S.cells.length;
    let money = d.money[lvl - 1],
      mat = d.mat[lvl - 1];
    if (newSite) {
      const a = Math.min(n - 1, BASE.early - 1),
        b = Math.max(0, n - BASE.early);
      money += BASE.money * Math.pow(BASE.growth, a) * Math.pow(BASE.late, b);
      mat += BASE.mat * Math.pow(BASE.matGrowth, a) * Math.pow(BASE.matLate, b);
    }
    return { money: this.round(money * p.cost * disc), mat: this.round(mat * p.cost * disc) };
  },
  time(S, key, lvl, newSite) {
    const d = DEFS[key],
      n = S.cells.length;
    let t = d.time[lvl - 1];
    if (newSite) t += Math.min(BASE.time * Math.pow(BASE.timeGrowth, n - 1), BASE.timeMax);
    return Math.ceil(t * this.prog(S).time);
  },
  /* a threshold (platforms standing, later: department levels) under the difficulty */
  need(S, v) {
    return Math.max(1, Math.ceil(v * this.prog(S).need));
  },
  /* what a level still asks for, as text keys: [] when its requirements are met */
  missing(S, key, lvl) {
    const need = DEFS[key].need && DEFS[key].need[lvl - 1],
      out = [];
    if (need)
      for (const k in need) {
        if (k === 'platforms') {
          const v = this.need(S, need[k]);
          if (S.cells.filter(c => c.lvl > 0).length < v) out.push({ what: 'platforms', need: v });
        } else if (k === 'saga') {
          if (!S.saga || S.saga.step < need[k]) out.push({ what: 'saga', need: need[k] });
        } // so many special contracts done
        else if (CHAINS[k]) {
          if (this.chainStep(S, k) < need[k]) out.push({ what: 'chain', id: k, need: need[k] });
        } // so many legs of that chain
        else if (this.level(S, k) < need[k]) out.push({ what: k, need: need[k] });
      }
    if (lvl === 3 && S.staff) {
      const d = DEPT_I[DEPT_OF[key]],
        v = this.need(S, DEPT_GATE);
      if (this.deptLevel(S, d) < v) out.push({ what: 'dept', d, need: v });
    } // a third level: its department
    return out;
  },
  afford(S, c) {
    return S.res.money >= c.money && S.res.mat >= c.mat;
  },

  /* ---- actions ---- */
  /* may a platform with this module go up at (i, j)? Next to one that stands; the dock keeps its +z side (j + 1) free */
  canBuild(S, i, j, key) {
    const d = DEFS[key];
    if (!d) return { ok: false, why: 'unknown' };
    if (d.unique || (d.max && this.count(S, key) >= d.max)) return { ok: false, why: 'unique' };
    if (this.at(S, i, j)) return { ok: false, why: 'taken' };
    if (
      ![
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ].some(([a, b]) => this.at(S, i + a, j + b))
    )
      return { ok: false, why: 'apart' };
    if (this.pierBlocks(S, i, j)) return { ok: false, why: 'pier' };
    const side = d.pier ? this.pierSide(S, i, j, 0) : 0;
    if (side < 0) return { ok: false, why: 'pier' }; // a pier takes the first free side (+z if it can); the player may turn it later
    if (S.cells.length >= this.limit(S)) return { ok: false, why: 'limit' };
    const miss = this.missing(S, key, 1);
    if (miss.length) return { ok: false, why: 'need', miss };
    const cost = this.cost(S, key, 1, true);
    if (!this.afford(S, cost)) return { ok: false, why: 'cost', cost };
    return { ok: true, cost, time: this.time(S, key, 1, true), r: side };
  },
  build(S, i, j, key) {
    const r = this.canBuild(S, i, j, key);
    if (!r.ok) return r;
    this.pay(S, r.cost);
    const c = { i, j, key, lvl: 0, job: { to: 1, left: r.time, total: r.time }, w: this.worthOf(r.cost) };
    if (r.r) c.r = r.r; // w: what it has added to the base's worth; r: a pier's side
    S.cells.push(c);
    return r;
  },
  /* a pier module turned to its next free side (the user, 2026-12-03: the player chooses where the pier goes) */
  canRotate(S, i, j) {
    const c = this.at(S, i, j);
    if (!c || !DEFS[c.key].pier) return { ok: false, why: 'empty' };
    if (c.job) return { ok: false, why: 'busy' };
    const cur = c.r || 0,
      k = this.pierSide(S, i, j, (cur + 1) % 4);
    return k < 0 || k === cur ? { ok: false, why: 'pier' } : { ok: true, r: k };
  },
  rotate(S, i, j, ev) {
    const r = this.canRotate(S, i, j);
    if (!r.ok) return r;
    this.at(S, i, j).r = r.r;
    if (ev) ev.push({ type: 'turned', i, j, key: this.at(S, i, j).key, r: r.r });
    return r;
  },
  /* a platform taken down (the user, 2026-12-03: a base built into a corner — eight platforms and no store — must
     have a way out): any but the command platform, with no job under way and no helicopter based on it, and never
     one whose going would cut others off from the rest. DEMOLISH_BACK of what its levels cost today comes back. */
  canDemolish(S, i, j) {
    const c = this.at(S, i, j);
    if (!c) return { ok: false, why: 'empty' };
    if (DEFS[c.key].unique) return { ok: false, why: 'own' };
    if (c.job) return { ok: false, why: 'busy' };
    if (S.helis && S.helis.some(h => h.i === i && h.j === j)) return { ok: false, why: 'helis' };
    const rest = S.cells.filter(x => x !== c),
      root = rest.find(x => DEFS[x.key].unique) || rest[0],
      seen = new Set(),
      q = root ? [root] : [];
    if (root) seen.add(root);
    while (q.length) {
      const a = q.pop();
      for (const x of rest)
        if (!seen.has(x) && Math.abs(x.i - a.i) + Math.abs(x.j - a.j) === 1) {
          seen.add(x);
          q.push(x);
        }
    }
    if (seen.size < rest.length) return { ok: false, why: 'cut' };
    let money = 0,
      mat = 0;
    for (let l = 1; l <= c.lvl; l++) {
      const k = this.cost(S, c.key, l, false);
      money += k.money;
      mat += k.mat;
    }
    return {
      ok: true,
      cell: c,
      spent: { money, mat },
      back: { money: Math.round(money * DEMOLISH_BACK), mat: Math.round(mat * DEMOLISH_BACK) }
    };
  },
  demolish(S, i, j, ev) {
    const r = this.canDemolish(S, i, j);
    if (!r.ok) return r;
    S.cells.splice(S.cells.indexOf(r.cell), 1);
    S.res.money += r.back.money;
    S.res.mat = Math.max(S.res.mat, Math.min(this.cap(S).mat, S.res.mat + r.back.mat));
    S.stats.spent = Math.max(0, S.stats.spent - (r.cell.w != null ? r.cell.w : this.worthOf(r.spent))); // out of the base's worth goes what it put in (a platform from before `w`: today's price of its levels)
    if (ev) ev.push({ type: 'demolished', i, j, key: r.cell.key, money: r.back.money, mat: r.back.mat });
    return { ok: true, back: r.back };
  },
  canUpgrade(S, i, j) {
    const c = this.at(S, i, j);
    if (!c) return { ok: false, why: 'empty' };
    if (c.job) return { ok: false, why: 'busy' };
    if (c.down) return { ok: false, why: 'down' };
    if (c.lvl >= 3) return { ok: false, why: 'max' };
    const miss = this.missing(S, c.key, c.lvl + 1);
    if (miss.length) return { ok: false, why: 'need', miss };
    const cost = this.cost(S, c.key, c.lvl + 1, false);
    if (!this.afford(S, cost)) return { ok: false, why: 'cost', cost };
    return { ok: true, cost, time: this.time(S, c.key, c.lvl + 1, false) };
  },
  /* an upgrade keeps the module working at its old level until it is done */
  upgrade(S, i, j) {
    const r = this.canUpgrade(S, i, j);
    if (!r.ok) return r;
    const c = this.at(S, i, j);
    this.pay(S, r.cost);
    c.job = { to: c.lvl + 1, left: r.time, total: r.time };
    if (c.w != null) c.w += this.worthOf(r.cost);
    return r;
  },
  worthOf(c) {
    return c.money + c.mat * PRICE.mat;
  },
  pay(S, c) {
    S.res.money -= c.money;
    S.res.mat -= c.mat;
    S.stats.spent += c.money + c.mat * PRICE.mat;
  },
  /* buy materials at the market price, as many as there is room and money for; returns how many */
  buy(S, n) {
    const room = Math.max(0, this.cap(S).mat * this.matKeep(S) - S.res.mat);
    n = Math.floor(Math.min(n, room, S.res.money / PRICE.mat)); // up to the stock kept: more would be sold again at once, at half the price
    if (n <= 0) return { ok: false, why: room <= 0 ? 'full' : 'cost' };
    S.res.mat += n;
    S.res.money -= n * PRICE.mat;
    return { ok: true, n };
  },
  /* the difficulty may change at any time: prices and times of what is not started yet follow, a job under way keeps
     the terms it started with (its `left` is not touched) */
  setProgression(S, name) {
    if (!PROGRESSION[name]) return { ok: false, why: 'unknown' };
    S.prog = name;
    return { ok: true };
  },
  /* materials are sold once a Materials store stands (knocked out or not); the share of the store kept: 1 unless set */
  matSold(S) {
    return S.cells.some(c => c.key === 'matstore' && c.lvl > 0);
  },
  matRoom(S) {
    let v = 0;
    for (const c of S.cells) {
      const d = DEFS[c.key].cap;
      if (d && c.lvl > 0) v += d[c.lvl - 1].mat;
    }
    return v;
  },
  matKeep(S) {
    return this.matSold(S) && S.sell.mat != null ? Math.min(1, Math.max(0, S.sell.mat)) : 1;
  },
  setSell(S, res, share) {
    if (!(res in S.sell) && !(res === 'mat' && this.matSold(S))) return { ok: false, why: 'unknown' };
    S.sell[res] = Math.min(1, Math.max(0, share));
    return { ok: true };
  },

  /* ---- time ---- */
  /* advance by dt seconds; events (what the view and the radio feed show) are appended to `ev` and returned:
     { type: 'built' | 'upgraded', i, j, key, lvl }, and the helicopters' (js/ops.js) */
  tick(S, dt, ev, offline) {
    ev = ev || [];
    while (dt > 1e-9) {
      let h = Math.min(dt, SIM_STEP);
      const speed = this.speed(S);
      for (const c of S.cells) if (c.job && c.job.left / speed < h) h = Math.max(c.job.left / speed, 1e-6); // stop at the next job's end: rates change there
      h = Math.min(h, this.shipNext(S)); // a supply ship coming alongside or leaving
      h = Math.min(h, this.opsNext(S)); // and at the next helicopter's timer / the dispatcher's beat
      this.produce(S, h);
      for (const c of S.cells) {
        if (!c.job) continue;
        c.job.left -= h * speed;
        if (c.job.left <= 1e-6 && c.job.fix) {
          c.job = null;
          delete c.down;
          ev.push({ type: 'repaired', i: c.i, j: c.j, key: c.key, lvl: c.lvl });
        } else if (c.job.left <= 1e-6) {
          const was = c.lvl;
          c.lvl = c.job.to;
          c.job = null;
          if (!was) S.stats.built++;
          this.fleetSync(S);
          ev.push({ type: was ? 'upgraded' : 'built', i: c.i, j: c.j, key: c.key, lvl: c.lvl });
          if (S.staff) this.staffJob(S, c.key, ev);
        }
      }
      S.t += h;
      S.stats.played += h;
      dt -= h;
      this.shipStep(S, h, ev);
      this.opsStep(S, h, ev, !!offline);
    }
    return ev;
  },
  /* h seconds of production at the rates as they stand: draw oil, refine, take deliveries, sell what overflows */
  produce(S, h) {
    const r = this.rates(S),
      cap = this.cap(S),
      R = S.res,
      m = h / 60;
    R.oil += r.oil * m; // nothing drawn is lost: what does not fit is sold below
    const feed = Math.min(r.refine * m, R.oil);
    R.oil -= feed;
    R.fuel += feed / REFINE;
    const land = (this.shipMat(S) + this.sum(S, 'mat_up')) * m;
    if (this.matSold(S)) {
      // all of it lands; what is over the stock kept is sold (a contract's load too: SIM.unload leaves it here)
      R.mat += land;
      const keep = this.matRoom(S) * this.matKeep(S); // of the room that stands, knocked out or not: a raid that takes a store out must not sell what was in it (review 6)
      if (R.mat > keep) {
        const n = R.mat - keep;
        R.mat = keep;
        R.money += n * MAT_SELL;
        S.stats.earned += n * MAT_SELL;
        S.stats.sold.mat = (S.stats.sold.mat || 0) + n;
      }
    } else if (R.mat < cap.mat) R.mat = Math.min(cap.mat, R.mat + land); // landed while a supply ship is alongside, until the store is full (a stock over it is left alone)
    for (const k of ['oil', 'fuel']) {
      const keep = cap[k] * Math.min(1, S.sell[k]);
      if (R[k] <= keep) continue;
      const n = R[k] - keep;
      R[k] = keep;
      R.money += n * PRICE[k];
      S.stats.earned += n * PRICE[k];
      S.stats.sold[k] += n;
    }
  },
  /* the game comes back at `now` (ms): credit the time away, capped; clock guards — a clock set back credits nothing
     and never moves lastSeen back. Returns the summary for "while you were away". */
  resume(S, now) {
    if (S.raid) S.raid.alert = false; // no alert outlives the page that raised it
    this.pilotSync(S);
    const away = Math.max(0, (now - S.lastSeen) / 1000),
      dt = Math.min(away, this.offlineCap(S));
    const before = { money: S.res.money, oil: S.res.oil, fuel: S.res.fuel, mat: S.res.mat };
    const ev = dt > 0 ? this.tick(S, dt, [], true) : []; // offline: what is in the air comes home, nothing new takes off
    S.stats.played -= dt;
    S.stats.offline += dt; // time away is counted apart
    S.lastSeen = Math.max(S.lastSeen, now);
    const gain = {};
    for (const k in before) gain[k] = S.res[k] - before[k];
    return { away, credited: dt, capped: away > dt, gain, events: ev };
  },
  /* called while the game runs: keeps lastSeen at the present (never back) */
  seen(S, now) {
    if (now > S.lastSeen) S.lastSeen = now;
  },

  /* a state that came from outside (a save, an import) is sane enough to run */
  valid(S) {
    return (
      !!S &&
      typeof S === 'object' &&
      Number.isInteger(S.v) &&
      S.res &&
      ['money', 'oil', 'fuel', 'mat'].every(k => Number.isFinite(S.res[k]) && S.res[k] >= 0) &&
      Array.isArray(S.cells) &&
      S.cells.length > 0 &&
      S.cells.every(
        c =>
          DEFS[c.key] &&
          Number.isInteger(c.i) &&
          Number.isInteger(c.j) &&
          c.lvl >= 0 &&
          c.lvl <= 3 &&
          (c.r === undefined || !!PIER[c.r])
      ) &&
      S.cells.some(c => c.key === 'command') &&
      Number.isFinite(S.lastSeen) &&
      Number.isFinite(S.t) &&
      Number.isFinite(S.rng) &&
      !!PROGRESSION[S.prog] &&
      !!S.stats &&
      !!S.sell &&
      (S.v < 2 ||
        (Array.isArray(S.helis) &&
          Array.isArray(S.board) &&
          !!S.ops &&
          !!S.people &&
          PRIOS.includes(S.ops.prio) && // prio is written into the FLIGHTS card: a save from outside must not bring markup in it
          S.helis.every(
            h =>
              h &&
              HELI[h.type] &&
              HELI_STATES.includes(h.st) &&
              Number.isFinite(h.t) &&
              ((h.st !== 'out' && h.st !== 'unload') || (!!h.c && !!CONTRACTS[h.c.kind] && !!h.c.reward))
          ) && // what every frame reads
          S.board.every(c => c && CONTRACTS[c.kind] && !!c.reward && (c.kind !== 'special' || !!SAGA[c.leg])))) &&
      (S.v < 3 ||
        (Array.isArray(S.staff) &&
          !!S.hr &&
          S.staff.every(
            p =>
              Number.isInteger(p.d) &&
              !!DEPTS[p.d] &&
              p.g >= 1 &&
              p.g <= 5 &&
              (p.tr === undefined || Number.isFinite(p.tr)) &&
              (p.u === undefined || (typeof p.u === 'string' && Object.prototype.hasOwnProperty.call(OPERATIVES, p.u)))
          ))) && // own keys and whole numbers only: `DEPTS['length']` and `OPERATIVES['constructor']` are truthy too (review 7)
      S.cells.every(
        c =>
          c.tr === undefined ||
          (!!c.tr &&
            typeof c.tr === 'object' &&
            (c.tr.d === null || (Number.isInteger(c.tr.d) && !!DEPTS[c.tr.d])) &&
            TRAIN_DOCS.includes(c.tr.doc) &&
            (c.tr.n === undefined || Number.isInteger(c.tr.n)))
      ) && // the training ground's order: written into its card
      (S.v < 4 || (!!S.auto && PILOTS.includes(S.auto.mode) && !!DOCTRINES[S.auto.doc])) &&
      (S.v < 5 || (!!S.raid && RAID_MODES.includes(S.raid.mode) && Array.isArray(S.raid.log))) &&
      (S.v < 6 || (!!S.look && Array.isArray(S.look.got) && LOOK_SLOTS.every(k => typeof S.look[k] === 'string'))) &&
      (S.v < 7 || (!!S.saga && Number.isInteger(S.saga.step) && Number.isFinite(S.saga.at))) &&
      (S.sell.mat === undefined || Number.isFinite(S.sell.mat)) &&
      (S.chains === undefined ||
        (!!S.chains &&
          typeof S.chains === 'object' &&
          !Array.isArray(S.chains) &&
          Object.keys(S.chains).every(k => {
            const c = S.chains[k];
            return (
              !!c &&
              typeof c === 'object' &&
              Number.isInteger(c.step) &&
              c.step >= 0 &&
              Number.isFinite(c.at) &&
              (c.n === undefined || (Number.isInteger(c.n) && c.n >= 0))
            );
          }))) &&
      (S.v < 8 || (!!S.frame && typeof S.frame.home === 'boolean'))
    );
  }
};
