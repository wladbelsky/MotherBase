'use strict';
/* ===== Flight operations: helicopters, the contract board, the dispatcher (part of SIM: pure, deterministic) =====
   State: S.helis [{ id, type, i, j (its home platform's cell), slot, st, t, c }], S.board (the contracts on offer),
   S.ops { auto, prio, intel, flown, failed, nextId }; the people: js/staff.js.
   A helicopter: 'ready' → dispatch → 'out' (t = the sortie's time) → 'unload' (UNLOAD s on its pad: **the reward is
   credited when unloading ends**, not when it lands) → 'service' (refuel) → 'ready'. A failed sortie brings nothing
   and ends in 'repair'. The view (js/helis.js) only shows what these states say.
   Everything here that is asked for — a sortie's time, its fuel — goes through SIM.sortie, which applies the
   progression difficulty; rewards are never scaled by it. */
/* the keys are the classes (light / medium / heavy / attack: what the code and the save use); name is what the player
   reads (the user's choice, 2026-12-02: Blackhawk, Puma, Chinook, Viper) */
const INTEL_PAY = 0.02; // each intel a survey brings: so much more on every charter from then on
const HELI = {
  light: { name: 'Blackhawk', cls: 'light', speed: 1.35, load: 0.6, fuel: 0.55, people: 1.3, guns: true },
  medium: { name: 'Puma', cls: 'medium', speed: 1.0, load: 1.0, fuel: 1.0, people: 1.0 },
  heavy: { name: 'Chinook', cls: 'heavy', speed: 0.85, load: 2.2, fuel: 2.0, people: 1.6, guns: true },
  attack: { name: 'Viper', cls: 'attack', speed: 1.2, load: 0.5, fuel: 1.2, people: 0, combat: true }
};
/* w: how often the kind comes up; attack: only an attack helicopter flies it (and flies nothing else but charters) */
const CONTRACTS = {
  supply: { name: 'Supply run', w: 3 },
  cash: { name: 'Charter', w: 3 },
  recruit: { name: 'Crew pickup', w: 2 },
  recon: { name: 'Survey flight', w: 1 },
  combat: { name: 'Escort', w: 1, attack: true },
  special: { name: 'Special contract', w: 0 } // never drawn: the chain in js/glory.js puts one on the board
};
/* More kinds by name (the user, 2026-12-03): the same five mechanically, each variant with its own length (`len`),
   `cabin`: people or a load go along, so the attack helicopter, which has room for neither, does not fly it (the user,
   2026-12-04: a Viper went out on Buoy maintenance);
   pay (`mul`; `ppl` for the people it brings), risk, the helicopters that may fly it (`heli`) and what the base
   must have for it to be offered (`need`: tier = the Comms tier, a department's key = its level — through SIM.need,
   so the difficulty scales it —, else a module's level; `intel`: the intel a survey brings instead of 1). A contract on the board
   carries its variant's key in `var` (none: the kind's stock contract, weight VAR_STOCK). Keys are saved: append,
   never rename. */
const VAR_STOCK = 2,
  VARIANTS = {
    parts: { kind: 'supply', name: 'Spare parts drop', w: 1.5, len: 0.55, mul: 0.9 },
    salvage: { kind: 'supply', name: 'Salvage lift', w: 1, len: 1.3, mul: 1.5, risk: -0.04, need: { tier: 1 } },
    heavylift: { kind: 'supply', name: 'Heavy lift', w: 1, len: 1.2, mul: 1.9, heli: ['heavy'] },
    steel: { kind: 'supply', name: 'Steel from the yard', w: 1, len: 1.6, mul: 1.25, need: { dock: 1 } },
    courier: { kind: 'cash', name: 'Courier run', w: 1.5, len: 0.5, mul: 0.8 },
    rotation: { kind: 'cash', name: 'Rig crew rotation', w: 1.5, len: 1.1, mul: 1.15, heli: ['medium', 'heavy'] },
    vip: { kind: 'cash', name: 'VIP shuttle', w: 1, len: 0.7, mul: 1.7, heli: ['light'] },
    medevac: { kind: 'cash', name: 'Medevac', w: 1, len: 0.6, mul: 1.5, need: { medbay: 1 }, cabin: true },
    rescue: { kind: 'cash', name: 'Sea rescue', w: 1, len: 0.9, mul: 1.8, risk: -0.07, need: { tier: 1 }, cabin: true },
    castaways: { kind: 'recruit', name: 'Castaways', w: 1, len: 0.7, mul: 0.5 },
    specialist: { kind: 'recruit', name: 'Specialist transfer', w: 1, len: 1.2, mul: 2.5, ppl: 0.5, need: { tier: 1 } },
    evac: {
      kind: 'recruit',
      name: 'Evacuation',
      w: 1,
      len: 1.3,
      mul: 0.8,
      ppl: 1.8,
      risk: -0.05,
      need: { quarters: 2 }
    },
    weather: { kind: 'recon', name: 'Weather flight', w: 1, len: 0.6, mul: 0.9 },
    pipeline: { kind: 'recon', name: 'Pipeline inspection', w: 1, len: 0.9, mul: 1.3, need: { refinery: 1 } },
    seabed: { kind: 'recon', name: 'Seabed mapping', w: 1, len: 1.7, mul: 1.6, need: { tier: 1 } },
    picket: { kind: 'combat', name: 'Picket patrol', w: 1.5, len: 0.6, mul: 1.0, risk: 0.05 },
    convoy: { kind: 'combat', name: 'Convoy cover', w: 1, len: 1.5, mul: 1.3, risk: -0.04, need: { defence: 2 } },
    intercept: { kind: 'combat', name: 'Intercept', w: 1, len: 0.9, mul: 1.5, risk: -0.08, need: { tier: 2 } },
    /* opened by a department's level (the user, 2026-12-03): Extraction — work on other people's fields; Intel — more
     to find out; Security — patrols, boardings, assaults; the other three a couple each */
    wellwork: { kind: 'cash', name: 'Well workover', w: 1.5, len: 0.9, mul: 1.35, need: { ext: 2 }, cabin: true },
    spill: { kind: 'cash', name: 'Spill cleanup', w: 1.5, len: 1.2, mul: 1.7, need: { ext: 3 }, cabin: true },
    drillcrew: {
      kind: 'cash',
      name: 'Drilling crew loan',
      w: 1,
      len: 1.5,
      mul: 1.9,
      heli: ['medium', 'heavy'],
      need: { ext: 4 }
    },
    blowout: {
      kind: 'cash',
      name: 'Blowout control',
      w: 1,
      len: 1.1,
      mul: 2.6,
      risk: -0.09,
      need: { ext: 5 },
      cabin: true
    },
    crude: { kind: 'supply', name: 'Wellhead spares', w: 1, len: 1.0, mul: 1.6, need: { ext: 3 } },
    sweep: { kind: 'recon', name: 'Signal sweep', w: 1.5, len: 0.8, mul: 1.5, need: { int: 2 } },
    shadow: { kind: 'recon', name: 'Shadowing a freighter', w: 1.5, len: 1.3, mul: 2.0, risk: -0.04, need: { int: 3 } },
    wreck: { kind: 'recon', name: 'Wreck search', w: 1, len: 1.6, mul: 2.2, intel: 2, need: { int: 4 } },
    deepfield: {
      kind: 'recon',
      name: 'Deep-field survey',
      w: 1,
      len: 2.0,
      mul: 2.8,
      intel: 3,
      risk: -0.05,
      need: { int: 5 }
    },
    patrol: { kind: 'combat', name: 'Sector patrol', w: 1.5, len: 0.8, mul: 1.2, risk: 0.03, need: { sec: 2 } },
    boarding: { kind: 'combat', name: 'Boarding party', w: 1.5, len: 1.0, mul: 1.7, risk: -0.06, need: { sec: 3 } },
    seizure: { kind: 'combat', name: 'Seizing a rig', w: 1, len: 1.3, mul: 2.3, risk: -0.1, need: { sec: 4 } },
    storm: { kind: 'combat', name: 'Night assault', w: 1, len: 1.2, mul: 2.8, risk: -0.13, need: { sec: 5 } },
    hostage: { kind: 'combat', name: 'Hostage rescue', w: 0.8, len: 1.8, mul: 3.6, risk: -0.15, need: { sec: 6 } },
    ferry: { kind: 'cash', name: 'Ferry flight', w: 1, len: 1.4, mul: 1.5, need: { avi: 3 } },
    longhaul: { kind: 'supply', name: 'Long-range haul', w: 1, len: 1.9, mul: 1.8, need: { avi: 4 } },
    refit: { kind: 'cash', name: 'Platform refit', w: 1, len: 1.3, mul: 1.6, need: { eng: 3 }, cabin: true },
    section: {
      kind: 'supply',
      name: 'Tower section lift',
      w: 1,
      len: 1.1,
      mul: 2.4,
      heli: ['heavy'],
      need: { eng: 4 }
    },
    mercy: { kind: 'cash', name: 'Hospital ship run', w: 1, len: 0.8, mul: 1.6, need: { med: 2 }, cabin: true },
    relief: { kind: 'recruit', name: 'Relief mission', w: 1, len: 1.4, mul: 1.5, ppl: 1.5, need: { med: 4 } },
    /* more of them, most for a base just begun (the user, 2026-12-03: the early board repeated itself): nothing asked
     for, or only a module an early base has */
    rations: { kind: 'supply', name: 'Provisions run', w: 1, len: 0.6, mul: 0.8 },
    tools: { kind: 'supply', name: 'Tool crib restock', w: 1, len: 0.45, mul: 0.7 },
    pipes: { kind: 'supply', name: 'Pipe delivery', w: 1, len: 0.9, mul: 1.1 },
    flotsam: { kind: 'supply', name: 'Flotsam recovery', w: 1, len: 0.8, mul: 1.05, risk: -0.02 },
    genset: { kind: 'supply', name: 'Generator swap', w: 1, len: 1.1, mul: 1.3, need: { workshop: 1 } },
    bulk: { kind: 'supply', name: 'Bulk materials lift', w: 1, len: 1.3, mul: 1.4, need: { storage: 1 } },
    sister: { kind: 'supply', name: 'Sister rig handover', w: 1, len: 1.0, mul: 1.3, need: { rig: 2 } },
    rush: { kind: 'cash', name: 'Rush delivery', w: 1, len: 0.35, mul: 0.95, risk: -0.03 },
    pilot: { kind: 'cash', name: 'Harbor pilot transfer', w: 1, len: 0.6, mul: 1.0, cabin: true },
    geologists: { kind: 'cash', name: 'Survey team taxi', w: 1, len: 0.8, mul: 1.05, cabin: true },
    buoys: { kind: 'cash', name: 'Buoy maintenance', w: 1, len: 0.9, mul: 1.15, cabin: true },
    trawlers: { kind: 'cash', name: 'Fishing fleet resupply', w: 1, len: 0.9, mul: 1.1, cabin: true },
    film: { kind: 'cash', name: 'Film crew', w: 1, len: 1.0, mul: 1.3 },
    lightship: { kind: 'cash', name: 'Lightship relief', w: 1, len: 1.2, mul: 1.3, cabin: true },
    fuelstop: { kind: 'cash', name: 'Fuel stop for a guest', w: 1, len: 0.5, mul: 1.1, need: { helipad: 1 } },
    hands: { kind: 'recruit', name: 'Deckhands from port', w: 1, len: 0.8, mul: 0.8 },
    trainees: { kind: 'recruit', name: 'Trainee intake', w: 1, len: 1.0, mul: 0.6, ppl: 1.4 },
    stranded: { kind: 'recruit', name: 'Stranded survey team', w: 1, len: 1.1, mul: 1.2 },
    lanes: { kind: 'recon', name: 'Shipping lane watch', w: 1, len: 0.7, mul: 1.0 },
    sheen: { kind: 'recon', name: 'Oil sheen check', w: 1, len: 0.5, mul: 0.8 },
    driftbuoy: { kind: 'recon', name: 'Drift buoy hunt', w: 1, len: 1.1, mul: 1.3 },
    showforce: { kind: 'combat', name: 'Show of force', w: 1, len: 0.5, mul: 0.9, risk: 0.06 },
    tanker: { kind: 'combat', name: 'Tanker escort', w: 1, len: 1.2, mul: 1.2 },
    /* armed work for the door guns (the user, 2026-12-03: combat missions as soon as Security is at level 1, before any
     attack helicopter): a Blackhawk or a Chinook flies these too (`guns` in HELI) — lighter and worse paid than a Viper's */
    overwatch: {
      kind: 'combat',
      name: 'Armed overwatch',
      w: 1.5,
      len: 0.6,
      mul: 0.5,
      risk: 0.05,
      heli: ['light', 'heavy', 'attack'],
      need: { sec: 1 }
    },
    warning: {
      kind: 'combat',
      name: 'Warning shots',
      w: 1.5,
      len: 0.5,
      mul: 0.45,
      risk: 0.07,
      heli: ['light', 'heavy', 'attack'],
      need: { sec: 1 }
    },
    guardrun: {
      kind: 'combat',
      name: 'Armed supply escort',
      w: 1.5,
      len: 0.9,
      mul: 0.6,
      risk: 0.03,
      heli: ['light', 'heavy', 'attack'],
      need: { sec: 1 }
    },
    skiffs: {
      kind: 'combat',
      name: 'Skiff chase',
      w: 1,
      len: 0.8,
      mul: 0.7,
      risk: -0.03,
      heli: ['light', 'heavy', 'attack'],
      need: { sec: 2 }
    },
    insertion: {
      kind: 'combat',
      name: 'Team insertion',
      w: 1,
      len: 1.0,
      mul: 0.85,
      risk: -0.05,
      heli: ['light', 'heavy'],
      need: { sec: 3 }
    },
    /* work on the ground (the user, 2026-12-03): the helicopter sets Security's people down ashore and brings them back.
     `team`: how many go; `ground`: they must — with fewer free the contract waits (any other contract goes short-handed).
     Any helicopter that carries people flies them. */
    shoreraid: {
      kind: 'combat',
      name: 'Shore raid',
      w: 1.5,
      len: 1.0,
      mul: 0.9,
      risk: -0.05,
      heli: ['light', 'medium', 'heavy'],
      need: { sec: 2 },
      team: 2,
      ground: true
    },
    landing: {
      kind: 'combat',
      name: 'Holding a landing site',
      w: 1.5,
      len: 0.9,
      mul: 0.75,
      risk: 0.02,
      heli: ['light', 'medium', 'heavy'],
      need: { sec: 2 },
      team: 2,
      ground: true
    },
    downed: {
      kind: 'combat',
      name: 'Downed crew recovery',
      w: 1.5,
      len: 0.8,
      mul: 0.85,
      risk: -0.03,
      heli: ['light', 'medium', 'heavy'],
      need: { sec: 2 },
      team: 2,
      ground: true
    },
    sabotage: {
      kind: 'combat',
      name: 'Sabotage ashore',
      w: 1,
      len: 1.1,
      mul: 1.0,
      risk: -0.06,
      heli: ['light', 'medium', 'heavy'],
      need: { sec: 2 },
      team: 2,
      ground: true
    },
    outpost: {
      kind: 'combat',
      name: 'Clearing an outpost',
      w: 1,
      len: 1.2,
      mul: 1.15,
      risk: -0.07,
      heli: ['light', 'medium', 'heavy'],
      need: { sec: 2 },
      team: 3,
      ground: true
    },
    depot: {
      kind: 'combat',
      name: 'Depot seizure',
      w: 1,
      len: 1.3,
      mul: 1.4,
      risk: -0.08,
      heli: ['medium', 'heavy'],
      need: { sec: 3 },
      team: 3,
      ground: true
    },
    beachhead: {
      kind: 'combat',
      name: 'Beachhead',
      w: 1,
      len: 1.5,
      mul: 1.8,
      risk: -0.1,
      heli: ['heavy'],
      need: { sec: 4 },
      team: 4,
      ground: true
    }
  };
/* what a contract is called: a board entry, a helicopter's `c`, or an event with kind / var */
function contractName(c) {
  const v = c.var && VARIANTS[c.var];
  return v ? v.name : CONTRACTS[c.kind].name;
}
/* a special contract by its own name (the user, 2026-12-04: FLIGHTS said only "special contract"); `c`: a contract, or an event that carries its leg */
function sagaName(c) {
  const L = typeof SAGA !== 'undefined' && SAGA[c.leg != null ? c.leg : c.reward && c.reward.saga];
  return L ? L.name : null;
}
/* a helicopter is bought for a free bay of a helipad or a hangar (the command platform's own comes with the game):
   what it costs, the level its platform must have, how long it is made ready */
const HELI_COST = {
  light: { money: 1200, mat: 30 },
  medium: { money: 3000, mat: 60 },
  heavy: { money: 12000, mat: 200 },
  attack: { money: 16000, mat: 250 }
};
const HELI_LVL = { light: 1, medium: 1, heavy: 2, attack: 3 },
  HELI_PREP = 60,
  SELL_BACK = 0.5;
/* SPECIAL_WORTH: what a special contract counts for to the dispatcher beside its pay. HOT: a rare contract of the
   board that pays several times over (the user, 2026-12-03) — the chance an offer is one, never two at once; its
   pay, its length, what it takes off the chance, how long it stays (of BOARD_LIFE's shortest) */
const SPECIAL_WORTH = 20000,
  HOT = { p: 0.05, mul: 3, len: 1.4, risk: 0.07, life: 0.7 };
const UNLOAD = 20,
  SERVICE = 30,
  REPAIR = 240,
  OPS_BEAT = 5,
  BOARD_LIFE = [600, 1500];
const PRIOS = ['balanced', 'money', 'mat', 'people'],
  HELI_STATES = ['ready', 'out', 'unload', 'service', 'repair', 'move'],
  MOVE_T = [14, 6, 30, 22]; // move: flying over to another platform (the user, 2026-12-03) — MOVE_T: s to lift and land, the hop's least and most, its m/s

Object.assign(SIM, {
  opsInit(S) {
    S.helis = [];
    S.board = [];
    S.ops = { auto: true, prio: 'balanced', intel: 0, flown: 0, failed: 0, nextId: 1 };
    S.people = { n: 4, reserve: 0 }; // the crew the base starts with; reserve: recruited, waiting for room
    this.fleetSync(S);
    this.fillBoard(S);
  },
  /* the fleet is bought (buyHeli); this only makes sure the command platform has the helicopter a game starts with */
  fleetSync(S) {
    if (!S.ops.gift) {
      S.ops.gift = true;
      if (!S.helis.some(h => h.i === 0 && h.j === 0))
        S.helis.push({ id: S.ops.nextId++, type: 'light', i: 0, j: 0, slot: 0, st: 'ready', t: 0, c: null, crew: [] });
    }
  },
  /* how many helicopters a platform can base, and which are based there */
  bays(c) {
    const b = DEFS[c.key].bays;
    return b && c.lvl > 0 ? b[c.lvl - 1] : 0;
  },
  based(S, c) {
    return S.helis.filter(h => h.i === c.i && h.j === c.j);
  },
  allBays(S) {
    let n = 0;
    for (const c of S.cells) n += this.bays(c);
    return n;
  },
  heliCost(S, type) {
    const k = HELI_COST[type],
      p = this.prog(S);
    return { money: this.round(k.money * p.cost), mat: this.round(k.mat * p.cost) };
  },
  canBuyHeli(S, i, j, type) {
    const c = this.at(S, i, j);
    if (!c || !HELI[type] || !this.bays(c)) return { ok: false, why: 'unknown' };
    if (c.down) return { ok: false, why: 'down' };
    if (c.lvl < HELI_LVL[type]) return { ok: false, why: 'level', need: HELI_LVL[type] };
    if (this.based(S, c).length >= this.bays(c)) return { ok: false, why: 'full' };
    const cost = this.heliCost(S, type);
    if (!this.afford(S, cost)) return { ok: false, why: 'cost', cost };
    return { ok: true, cost };
  },
  /* a helicopter that is at home and idle can be based elsewhere: a platform with a free bay that takes its type —
     it flies over (MOVE_T) and is ready there. Free of charge; its place in the base's worth goes with it. */
  canMoveHeli(S, id, i, j) {
    const h = S.helis.find(h => h.id === id),
      c = this.at(S, i, j);
    if (!h || !c || !this.bays(c)) return { ok: false, why: 'unknown' };
    if (h.st !== 'ready') return { ok: false, why: 'busy' };
    if (h.i === i && h.j === j) return { ok: false, why: 'here' };
    if (c.down) return { ok: false, why: 'down' };
    if (c.lvl < HELI_LVL[h.type]) return { ok: false, why: 'level', need: HELI_LVL[h.type] };
    if (this.based(S, c).length >= this.bays(c)) return { ok: false, why: 'full' };
    return {
      ok: true,
      heli: h,
      time: Math.ceil(
        MOVE_T[0] + Math.min(MOVE_T[2], Math.max(MOVE_T[1], (76 * Math.hypot(i - h.i, j - h.j)) / MOVE_T[3]))
      )
    };
  },
  moveHeli(S, id, i, j, ev) {
    const r = this.canMoveHeli(S, id, i, j);
    if (!r.ok) return r;
    const h = r.heli,
      from = { i: h.i, j: h.j };
    const used = this.based(S, this.at(S, i, j)).map(x => x.slot);
    let slot = 0;
    while (used.includes(slot)) slot++;
    h.i = i;
    h.j = j;
    h.slot = slot;
    h.st = 'move';
    h.t = r.time;
    if (ev) ev.push({ type: 'moved', id, heli: h.type, i, j, from });
    return { ok: true, time: r.time };
  },
  /* where a helicopter could go: the platforms with a free bay for it, the nearest first */
  moveSites(S, id) {
    const h = S.helis.find(h => h.id === id);
    if (!h) return [];
    return S.cells
      .filter(c => this.canMoveHeli(S, id, c.i, c.j).ok)
      .sort((a, b) => Math.hypot(a.i - h.i, a.j - h.j) - Math.hypot(b.i - h.i, b.j - h.j) || a.i - b.i || a.j - b.j);
  },
  /* a helicopter that is at home and idle can be sold for SELL_BACK of today's price (not the command platform's own) */
  canSellHeli(S, id) {
    const h = S.helis.find(h => h.id === id);
    if (!h) return { ok: false, why: 'unknown' };
    const c = this.at(S, h.i, h.j);
    if (c && c.key === 'command') return { ok: false, why: 'own' };
    if (h.st !== 'ready') return { ok: false, why: 'busy' };
    return { ok: true, heli: h, money: Math.round(this.heliCost(S, h.type).money * SELL_BACK) };
  },
  sellHeli(S, id, ev) {
    const r = this.canSellHeli(S, id);
    if (!r.ok) return r;
    const cost = this.heliCost(S, r.heli.type);
    S.helis.splice(S.helis.indexOf(r.heli), 1);
    S.res.money += r.money;
    S.stats.spent = Math.max(0, S.stats.spent - (r.heli.w != null ? r.heli.w : this.worthOf(cost))); // out of the base's worth goes what it put in
    if (ev) ev.push({ type: 'sold', id, heli: r.heli.type, money: r.money });
    return { ok: true, money: r.money };
  },
  /* a new helicopter for a free bay: paid at once, ready once it has been prepared */
  buyHeli(S, i, j, type, ev) {
    const r = this.canBuyHeli(S, i, j, type);
    if (!r.ok) return r;
    this.pay(S, r.cost);
    const used = this.based(S, this.at(S, i, j)).map(h => h.slot);
    let slot = 0;
    while (used.includes(slot)) slot++;
    const h = {
      id: S.ops.nextId++,
      type,
      i,
      j,
      slot,
      st: 'service',
      t: Math.ceil(HELI_PREP * this.prog(S).time),
      c: null,
      crew: [],
      w: this.worthOf(r.cost)
    };
    S.helis.push(h);
    if (ev) ev.push({ type: 'bought', id: h.id, heli: type, i, j });
    return Object.assign(r, { id: h.id });
  },
  staffCap(S) {
    return this.sum(S, 'staff');
  },
  tier(S) {
    return this.best(S, 'tier', 0);
  },
  slots(S) {
    return this.best(S, 'slots', 3);
  },

  /* ---- the board ---- */
  /* a contract as offered: raw numbers for a medium helicopter at standard difficulty */
  offer(S) {
    const kinds = Object.keys(CONTRACTS)
      .filter(k => CONTRACTS[k].w > 0)
      .filter(k => !CONTRACTS[k].attack || S.helis.some(h => HELI[h.type].combat) || this.variant(S, k, 0.5) != null); // combat work: an attack helicopter, or door guns and a Security department (the variants that ask for it)
    let r = this.random(S) * kinds.reduce((s, k) => s + CONTRACTS[k].w, 0),
      kind = kinds[0];
    for (const k of kinds) {
      if ((r -= CONTRACTS[k].w) <= 0) {
        kind = k;
        break;
      }
    }
    const tier = this.tier(S),
      q = this.random(S),
      V = this.variant(S, kind, (q * 7919) % 1),
      vk = V ? VARIANTS[V] : null, // the variant off the same draw: the stream is as it was
      min = Math.max(2, Math.round((2 + q * q * 23) * (1 + tier * 0.3) * (vk ? vk.len : 1))),
      k = (1 + tier * 0.45) * (vk ? vk.mul : 1),
      c = {
        id: S.ops.nextId++,
        kind,
        min,
        fuel: Math.round(min * 1.6),
        chance: 0.97 - q * 0.08,
        reward: {},
        exp: S.t + BOARD_LIFE[0] + this.random(S) * (BOARD_LIFE[1] - BOARD_LIFE[0])
      };
    if (kind === 'cash') c.reward.money = Math.round(min * 55 * k * (1 + S.ops.intel * INTEL_PAY));
    else if (kind === 'supply') c.reward.mat = Math.round(min * 3.2 * k);
    else if (kind === 'recruit') {
      c.reward.people = 1 + Math.floor(q * (2 + tier));
      c.reward.money = Math.round(min * 12 * k);
    } else if (kind === 'recon') {
      c.reward.intel = 1;
      c.reward.money = Math.round(min * 18 * k);
    } else {
      c.reward.money = Math.round(min * 135 * k);
      c.chance = 0.86 - q * 0.14;
    }
    if (kind !== 'recon' && (q * 104729) % 1 < HOT.p && !S.board.some(b => b.hot)) {
      // off the same draw: the stream is as it was
      c.hot = true;
      c.min = Math.round(c.min * HOT.len);
      c.fuel = Math.round(c.min * 1.6);
      c.chance -= HOT.risk;
      c.exp = S.t + BOARD_LIFE[0] * HOT.life;
      for (const r in c.reward)
        c.reward[r] = r === 'people' ? c.reward[r] + 2 : Math.round(c.reward[r] * HOT.mul * HOT.len);
    }
    if (vk) {
      c.var = V;
      if (vk.intel && c.reward.intel) c.reward.intel = vk.intel;
      c.chance = Math.min(0.98, c.chance + (vk.risk || 0));
      if (c.reward.people && vk.ppl) c.reward.people = Math.max(1, Math.round(c.reward.people * vk.ppl));
    }
    return c;
  },
  /* the contracts a department's level opens: [{ key, name, need (under the difficulty), open }], lowest first */
  deptOpens(S, d) {
    const k = DEPTS[d].key,
      l = this.deptLevel(S, d);
    return Object.keys(VARIANTS)
      .filter(v => VARIANTS[v].need && k in VARIANTS[v].need)
      .map(v => {
        const need = this.need(S, VARIANTS[v].need[k]);
        return { key: v, name: VARIANTS[v].name, need, open: l >= need };
      })
      .sort((a, b) => a.need - b.need);
  },
  /* which variant of a kind comes up at u (0–1): null = the stock contract; only those the base is up to, and a
     helicopter-bound one only when such a helicopter is owned */
  variant(S, kind, u) {
    const own = !CONTRACTS[kind].attack || S.helis.some(h => HELI[h.type].combat),
      stock = own ? VAR_STOCK : 0; // own: the kind's own helicopter is there (an attack one for combat work); without it only the variants that name theirs, and no plain contract
    const ks = Object.keys(VARIANTS).filter(v => {
      const V = VARIANTS[v];
      if (V.kind !== kind) return false;
      if (V.heli ? !S.helis.some(h => V.heli.includes(h.type)) : !own) return false;
      for (const n in V.need || {})
        if (
          n in DEPT_I
            ? this.deptLevel(S, n) < this.need(S, V.need[n])
            : (n === 'tier' ? this.tier(S) : this.level(S, n)) < V.need[n]
        )
          return false;
      return true;
    });
    let r = u * (stock + ks.reduce((s, v) => s + VARIANTS[v].w, 0)) - stock;
    if (r < 0) return null;
    for (const v of ks) if ((r -= VARIANTS[v].w) < 0) return v;
    return null;
  },
  fillBoard(S) {
    for (let k = S.board.length - 1; k >= 0; k--) if (S.board[k].exp <= S.t) S.board.splice(k, 1);
    const n = this.slots(S);
    let have = S.board.filter(c => c.kind !== 'special').length;
    while (have++ < n) S.board.push(this.offer(S)); // a special contract takes no slot
    this.sagaOffer(S);
  },
  /* may this helicopter fly this contract? */
  fits(h, c) {
    const T = HELI[h.type],
      V = c.var && VARIANTS[c.var];
    if (V && V.heli && !V.heli.includes(h.type)) return false;
    if (V && V.cabin && T.combat) return false;
    if (c.kind === 'special') return SAGA[c.leg].heli.includes(h.type);
    return CONTRACTS[c.kind].attack
      ? !!T.combat || !!(V && V.heli)
      : T.combat
        ? c.kind === 'cash'
        : c.kind !== 'recruit' || T.people > 0;
  },
  /* what a contract comes to for a helicopter: { time (s), fuel, reward, chance } — the difficulty scales the time
     and the fuel, the helicopter's type the rest */
  sortie(S, h, c) {
    const T = HELI[h.type],
      p = this.prog(S),
      reward = {};
    for (const k in c.reward)
      reward[k] =
        k === 'intel' || c.kind === 'special'
          ? c.reward[k]
          : Math.max(
              1,
              Math.round(
                c.reward[k] * (k === 'people' ? T.people : T.load) * (c.kind === 'combat' ? this.deptMul(S, 'sec') : 1)
              )
            );
    return {
      time: Math.ceil(
        ((((c.min * 60) / T.speed) * p.time) / this.deptMul(S, 'avi')) * (this.raidRush(S) ? RAID_RUSH : 1)
      ),
      fuel: Math.ceil(c.fuel * T.fuel * p.cost),
      reward,
      chance: Math.min(0.99, c.chance + this.best(S, 'guard', 0) * 0.01 + (this.deptMul(S, 'int') - 1))
    };
  },
  canDispatch(S, hid, cid) {
    const h = S.helis.find(h => h.id === hid),
      c = S.board.find(c => c.id === cid);
    if (!h || !c) return { ok: false, why: 'unknown' };
    if (h.st !== 'ready') return { ok: false, why: 'busy' };
    if (S.raid && S.raid.alert && HELI[h.type].combat) return { ok: false, why: 'alert' }; // under a raid the attack helicopter stays to defend
    if (!this.fits(h, c)) return { ok: false, why: 'type' };
    const s = this.sortie(S, h, c);
    if (S.res.fuel < s.fuel) return { ok: false, why: 'fuel', sortie: s };
    if (S.staff && this.teamShort(S, c)) return { ok: false, why: 'team', sortie: s }; // work on the ground: not without its people
    return { ok: true, sortie: s, heli: h, contract: c };
  },
  /* send a helicopter out. Whether it succeeds is drawn now (kept in the state: the same after a reload). */
  dispatch(S, hid, cid, ev) {
    const r = this.canDispatch(S, hid, cid);
    if (!r.ok) return r;
    const h = r.heli,
      s = r.sortie;
    S.res.fuel -= s.fuel;
    S.board.splice(S.board.indexOf(r.contract), 1);
    h.crew = S.staff ? this.crewFor(S, h) : [];
    h.team = S.staff ? this.teamFor(S, h, r.contract) : [];
    h.st = 'out';
    h.t = s.time;
    h.c = { kind: r.contract.kind, time: s.time, reward: s.reward, ok: this.random(S) < s.chance };
    if (r.contract.var) h.c.var = r.contract.var;
    if (h.c.kind === 'special') this.sagaOut(S, s.time, r.contract.leg);
    if (this.raidRush(S)) {
      h.c.rush = true;
      this.raidFlak(S, h, ev);
    } // out through the raid: quicker, and it may be hit (js/threat.js)
    this.fillBoard(S);
    if (ev)
      ev.push({
        type: 'launch',
        id: h.id,
        heli: h.type,
        kind: h.c.kind,
        var: h.c.var,
        leg: h.c.leg,
        crew: h.crew,
        team: h.team
      });
    return r;
  },
  /* the dispatcher's switch (FLIGHTS: AUTO) is the autopilot's (the command platform's card) — one setting, two
     places to change it (the user, 2026-12-03: they said different things): off ↔ the autopilot off, on ↔ assist
     (or full, if that is what it was) */
  setAuto(S, on) {
    if (!S.auto) {
      S.ops.auto = !!on;
      return { ok: true };
    }
    return this.setPilot(S, on ? (S.auto.mode === 'off' ? 'assist' : S.auto.mode) : 'off');
  },
  setPrio(S, p) {
    if (!PRIOS.includes(p)) return { ok: false, why: 'unknown' };
    S.ops.prio = p;
    return { ok: true };
  },

  /* ---- time ---- */
  /* seconds to the next thing that changes here: a helicopter's timer, the dispatcher's beat (a grid in S.t, so any
     step size meets the same moments) */
  opsNext(S) {
    let h = (Math.floor(S.t / OPS_BEAT + 1e-9) + 1) * OPS_BEAT - S.t;
    for (const x of S.helis) if (x.st !== 'ready' && x.t < h) h = Math.max(x.t, 1e-6);
    return h;
  },
  opsStep(S, h, ev, offline) {
    for (const x of S.helis) {
      if (x.st === 'ready') continue;
      x.t -= h;
      if (x.t > 1e-6) continue;
      if (x.st === 'out') {
        if (S.raid && S.raid.alert && x.c.ok) this.raidFlak(S, x, ev);
        x.st = 'unload';
        x.t = UNLOAD;
        ev.push({
          type: 'landed',
          id: x.id,
          heli: x.type,
          kind: x.c.kind,
          var: x.c.var,
          leg: x.c.leg,
          ok: x.c.ok,
          crew: x.crew || []
        });
      } else if (x.st === 'unload') {
        if (x.c.ok) this.credit(S, x.c.reward, ev);
        else S.ops.failed++;
        S.ops.flown++;
        ev.push({
          type: 'unloaded',
          id: x.id,
          heli: x.type,
          kind: x.c.kind,
          var: x.c.var,
          ok: x.c.ok,
          reward: x.c.ok ? x.c.reward : {}
        });
        x.st = x.c.ok ? 'service' : 'repair';
        x.t = x.c.ok ? SERVICE : Math.ceil((REPAIR * this.prog(S).time) / this.best(S, 'heal', 1));
        if (S.staff) this.crewBack(S, x, x.c.ok, ev);
        if (x.c.flak) x.hit = true;
        x.c = null;
      } else {
        x.st = 'ready';
        x.t = 0;
        delete x.hit;
        this.fleetSync(S);
      }
    }
    if (Math.abs(S.t / OPS_BEAT - Math.round(S.t / OPS_BEAT)) > 1e-6) return; // the rest on the beat only
    this.fillBoard(S);
    this.staffBeat(S, ev); // the wounded mend, the reserve comes aboard (js/staff.js)
    if (S.ops.auto && !offline) this.autoDispatch(S, ev);
    if (!offline) this.xoStep(S, ev); // the autopilot's orders (js/xo.js)
  },
  credit(S, r, ev) {
    if (r.money) {
      S.res.money += r.money;
      S.stats.earned += r.money;
    }
    if (r.mat)
      S.res.mat = this.matSold(S)
        ? S.res.mat + r.mat
        : Math.max(S.res.mat, Math.min(this.cap(S).mat, S.res.mat + r.mat)); // with a Materials store the overflow is sold (SIM.produce); without one, what the store has no room for is left on the quay
    if (r.intel) S.ops.intel += r.intel;
    if (r.people) this.hire(S, r.people, ev);
    if (r.saga != null) this.sagaDone(S, r.saga, ev);
  },
  /* how much a contract is worth to the base right now, per minute of flight, under the priority */
  score(S, h, c) {
    const s = this.sortie(S, h, c),
      r = s.reward,
      P = S.ops.prio,
      cap = this.cap(S);
    const keep = cap.mat * this.matKeep(S),
      matRoom = Math.max(0, keep - S.res.mat),
      mat = Math.min(r.mat || 0, matRoom),
      over = this.matSold(S) ? (r.mat || 0) - mat : 0; // up to the stock kept it is materials; over it, with a Materials store, it is sold at MAT_SELL
    let v =
      (r.money || 0) * (P === 'money' ? 2 : 1) +
      mat * PRICE.mat * (P === 'mat' ? 2.5 : 1) * (S.res.mat < keep * 0.3 ? 1.5 : 1) +
      over * MAT_SELL +
      (r.people || 0) * 90 * (P === 'people' ? 3 : 1) +
      (r.intel || 0) * 150;
    if (c.kind === 'special') v += SPECIAL_WORTH; // a special contract is flown for what it leads to, whatever it pays
    return (v * s.chance) / (s.time / 60 + 1);
  },
  /* every ready helicopter takes the best contract it can fly and fuel. A special contract on the board is saved
     up for: nothing else is flown on the fuel it needs (unless the stock could never hold that much) */
  autoDispatch(S, ev) {
    let hold = 0; // the dearest of the special contracts the base could fly
    for (const sp of S.board)
      if (sp.kind === 'special' && !(S.staff && this.teamShort(S, sp))) {
        let f = Infinity;
        for (const h of S.helis) if (this.fits(h, sp)) f = Math.min(f, this.sortie(S, h, sp).fuel);
        if (f < Infinity && f <= this.cap(S).fuel * Math.min(1, S.sell.fuel)) hold = Math.max(hold, f);
      }
    for (const h of S.helis) {
      if (h.st !== 'ready') continue;
      let best = null,
        bs = 0;
      for (const c of S.board) {
        if (!this.fits(h, c) || (S.staff && this.teamShort(S, c))) continue;
        const s = this.sortie(S, h, c);
        if (s.fuel > S.res.fuel || (c.kind !== 'special' && S.res.fuel - s.fuel < hold)) continue;
        const v = this.score(S, h, c);
        if (v > bs) {
          bs = v;
          best = c;
        }
      } // work on the ground whose people are not free is passed over, not waited for (review 6: the whole fleet stood by one such contract)
      if (best) this.dispatch(S, h.id, best.id, ev);
    }
  },
  /* an older state into this version: what the helicopters need (SAVE.MIGRATIONS) */
  MIGRATE: {
    1(s) {
      s.v = 2;
      SIM.opsInit(s);
      return s;
    }
  }
});
