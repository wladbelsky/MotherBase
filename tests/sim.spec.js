// The economy and the save, without graphics: js/sim.js and js/save.js run in Node (they touch no DOM, no THREE,
// no clock of their own) on a Map standing in for localStorage.
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { test, expect } = require('@playwright/test');

function load() {
  const src = ['sim', 'ops', 'staff', 'xo', 'threat', 'looks', 'glory', 'save']
    .map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'))
    .join('\n');
  return vm.runInNewContext(
    src +
      '\n;({ SIM, SAVE, SAGA, CHAINS, RUSH_OIL, EASE, HOT, PRIZE_GUARD, SAGA_WAIT, SAGA_RETRY, RANKS, RATING, SHIP_EVERY, SHIP_STAY, SHIP_OIL, SHIP_PREMIUM, DEFS, PROGRESSION, PRICE, BASE, SIM_V, HELI, CONTRACTS, VARIANTS, DEMOLISH_BACK, PIER, SELL_STEPS, MAT_STEPS, MAT_SELL, REFINE, UNLOAD, SERVICE, DEPTS, DEPT_I, GRADES, NAMES, CALLS, WOUND, CREW, PILOTS, DOCTRINES, XO_BEAT, LOOKS, LOOK_SLOTS, HELI_COST, HELI_LVL, RAID_MODES, RAID_DAY, RAID_SHARE, HELI_PRICE, RAID_RUSH, RAID_FLAK, TRAIN, TRAIN_DOCS, GRADES, MEDALS, OPERATIVES })',
    { btoa, atob, escape, unescape }
  );
}
class Store {
  // localStorage's shape
  constructor() {
    this.m = new Map();
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}
const T0 = Date.UTC(2026, 11, 2, 12),
  DAY = 86400000;
const rich = S => {
  S.res.money = 1e9;
  S.res.mat = 1e9;
};
const finish = (SIM, S) => SIM.tick(S, 1e6); // long enough for any job
const jobs = ev => ev.filter(e => e.type === 'built' || e.type === 'upgraded'); // without what the people do meanwhile
/* a new game with the dispatcher off: the tests of the economy and the save count without helicopters flying */
/* the first chain alone: the others never come due (the tests written for one chain) */
const wreckOnly = CHAINS => {
  for (const k in CHAINS) if (k !== 'wreck') CHAINS[k].first = 1e15;
};
const quiet = (SIM, seed) => {
  const S = SIM.create(T0, seed);
  S.ops.auto = false;
  return S;
};

test('a new game earns from its own well and the first rig is affordable in about ten minutes', () => {
  const { SIM } = load(),
    S = SIM.create(T0, 7); // as a player gets it: the helicopter flies charters from the start
  expect(SIM.valid(S)).toBe(true);
  expect(SIM.rates(S).oil).toBe(10);
  const cost = SIM.cost(S, 'rig', 1, true);
  expect(SIM.canBuild(S, 1, 0, 'rig').why).toBe('cost');
  let t = 0;
  while (!SIM.canBuild(S, 1, 0, 'rig').ok && t < 3600) {
    SIM.tick(S, 10);
    t += 10;
  }
  expect(t, 'seconds until the first rig can be paid for').toBeGreaterThan(240);
  expect(t).toBeLessThan(900);
  const r = SIM.build(S, 1, 0, 'rig');
  expect(r.ok).toBe(true);
  expect(S.res.money).toBeGreaterThanOrEqual(0);
  expect(SIM.at(S, 1, 0).lvl, 'a site does nothing yet').toBe(0);
  expect(SIM.rates(S).oil).toBe(10);
  const ev = SIM.tick(S, r.time + 1);
  expect(ev.filter(e => e.type === 'built').length).toBe(1);
  expect(SIM.rates(S).oil).toBe(40);
  expect(cost.money).toBe(500);
  expect(cost.mat).toBe(40);
});

test('storage caps the stock, the refinery turns oil into fuel, the surplus is sold', () => {
  const { SIM, PRICE } = load(),
    S = quiet(SIM, 1);
  S.sell.oil = 1; // sell only what does not fit
  SIM.tick(S, 3600 * 3);
  expect(S.res.oil).toBeCloseTo(SIM.cap(S).oil, 5);
  expect(S.stats.sold.oil).toBeGreaterThan(500);
  expect(S.stats.earned).toBeCloseTo(S.stats.sold.oil * PRICE.oil + S.stats.sold.fuel * PRICE.fuel, 3);
  rich(S);
  expect(SIM.build(S, 1, 0, 'rig').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.build(S, 0, 1, 'refinery').ok).toBe(true);
  finish(SIM, S);
  const f0 = S.stats.sold.fuel,
    o0 = S.stats.sold.oil;
  S.res.fuel = 0;
  SIM.tick(S, 600);
  expect(S.res.fuel, 'fuel is made, up to the stock kept').toBeCloseTo(SIM.cap(S).fuel * S.sell.fuel, 5);
  SIM.tick(S, 3600 * 5);
  expect(S.res.fuel).toBeLessThanOrEqual(SIM.cap(S).fuel * S.sell.fuel + 1e-6);
  expect(S.stats.sold.fuel - f0).toBeGreaterThan(100);
  for (const k of ['money', 'oil', 'fuel', 'mat']) expect(S.res[k], k).toBeGreaterThanOrEqual(0);
  expect(S.stats.sold.oil).toBeGreaterThanOrEqual(o0);
});

test('the supply ship calls at a dock on a grid of game time: materials are landed while it is alongside, it leaves with oil', () => {
  const { SIM, DEFS, PRICE, SHIP_EVERY, SHIP_STAY, SHIP_OIL, SHIP_PREMIUM } = load(),
    S = SIM.create(T0, 7);
  S.ops.auto = false;
  S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 2, job: null }, { i: 0, j: 1, key: 'dock', lvl: 1, job: null });
  const c = SIM.at(S, 0, 1),
    away = SHIP_EVERY - SHIP_STAY;
  expect(SIM.shipAt(S, SIM.at(S, 0, 0))).toBe(null);
  expect(SIM.rates(S).mat, 'the average a minute, for the bar').toBe(4);
  S.t = SHIP_EVERY - SIM.shipOff(c); // a call has just ended
  expect(SIM.shipAt(S, c)).toEqual({ st: 'away', left: away });
  S.res.mat = 0;
  let ev = SIM.tick(S, away - 1);
  expect(S.res.mat, 'nothing while it is away').toBe(0);
  expect(ev.filter(e => e.type.startsWith('ship'))).toEqual([]);
  ev = SIM.tick(S, 2);
  expect(ev.filter(e => e.type.startsWith('ship'))).toEqual([{ type: 'shipin', i: 0, j: 1 }]);
  expect(SIM.shipAt(S, c).st).toBe('moored');
  S.res.oil = 400;
  const m0 = S.res.money,
    e0 = S.stats.earned;
  ev = SIM.tick(S, SHIP_STAY).filter(e => e.type.startsWith('ship'));
  expect(S.res.mat, "a whole cycle's worth in one call").toBeCloseTo((DEFS.dock.mat_in[0] * SHIP_EVERY) / 60, 3);
  expect(ev.length).toBe(1);
  expect(ev[0]).toMatchObject({ type: 'shipout', i: 0, j: 1 });
  expect(ev[0].oil).toBeLessThanOrEqual(DEFS.dock.hold[0]);
  expect(ev[0].oil).toBeGreaterThan(50);
  expect(ev[0].money).toBe(Math.round(ev[0].oil * PRICE.oil * SHIP_PREMIUM));
  expect(S.res.money - m0).toBeGreaterThanOrEqual(ev[0].money);
  expect(S.stats.earned - e0).toBeGreaterThanOrEqual(ev[0].money);
  // the same whatever the step, a full store takes no more, a dock knocked out is not called at
  const A = SIM.create(T0, 7),
    B = SIM.create(T0, 7);
  for (const X of [A, B]) {
    X.ops.auto = false;
    X.cells.push(
      { i: 1, j: 0, key: 'storage', lvl: 2, job: null },
      { i: 0, j: 1, key: 'dock', lvl: 3, job: null },
      { i: 2, j: 0, key: 'dock', lvl: 1, job: null }
    );
  }
  const ea = SIM.tick(A, 7200).filter(e => e.type.startsWith('ship')),
    eb = [];
  for (let k = 0; k < 7200 / 0.7; k++) SIM.tick(B, 0.7, eb);
  SIM.tick(B, 7200 - B.t, eb);
  expect(ea.length).toBe(32);
  expect(eb.filter(e => e.type.startsWith('ship')).map(e => e.type + e.i)).toEqual(ea.map(e => e.type + e.i));
  expect(B.res.mat).toBeCloseTo(A.res.mat, 3);
  expect(B.res.money).toBeCloseTo(A.res.money, 1);
  expect(A.res.mat).toBeLessThanOrEqual(SIM.cap(A).mat);
  const d = SIM.at(A, 0, 1);
  d.down = true;
  expect(SIM.shipAt(A, d)).toBe(null);
  A.res.mat = 0;
  expect(SIM.tick(A, 1800).filter(e => e.type.startsWith('ship') && e.i === 0)).toEqual([]);
});

test('the rating is read off the base; it names the rank and opens looks; the lighthouse is one only and gives rating alone', () => {
  const { SIM, RANKS, RATING, DEFS } = load(),
    S = quiet(SIM, 5);
  const r0 = SIM.rating(S),
    p0 = SIM.ratingParts(S);
  expect(p0).toMatchObject({ built: RATING.lvl[0], fleet: RATING.heli, flown: 0, raids: 0, special: 0, glory: 0 });
  expect(r0).toBe(Object.values(p0).reduce((a, b) => a + b, 0));
  expect(SIM.rank(S)).toMatchObject({
    pts: r0,
    tier: 0,
    name: 'Outpost',
    next: { at: RANKS[1][0], name: RANKS[1][1] }
  });
  rich(S);
  SIM.at(S, 0, 0).lvl = 2;
  expect(SIM.canBuild(S, 1, 0, 'beacon').why, 'a late thing').toBe('need');
  expect(DEFS.beacon.secret && DEFS.framebay.secret, 'both kept out of the build list until they can be built').toBe(
    true
  );
  SIM.at(S, 0, 0).lvl = 3;
  for (let k = 0; k < 15; k++) S.cells.push({ i: -1 - k, j: 5, key: 'rig', lvl: 1, job: null });
  expect(
    SIM.canBuild(S, 1, 0, 'beacon').miss,
    'a full command platform, a grown base — and the chain Roll of Honor completed'
  ).toEqual([{ what: 'chain', id: 'names', need: 3 }]);
  S.chains.names = { step: 3, at: 0 };
  S.saga.step = 3;
  S.cells = S.cells.filter(c => c.j !== 5);
  expect(SIM.canBuild(S, 1, 0, 'beacon').miss).toEqual([{ what: 'platforms', need: 16 }]);
  DEFS.beacon.need[0] = { command: 3, saga: 3 }; // (the rest of this test counts without the crowd)
  const rates = JSON.stringify(SIM.rates(S)),
    cap = JSON.stringify(SIM.cap(S));
  expect(SIM.build(S, 1, 0, 'beacon').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.canBuild(S, -1, 0, 'beacon').why).toBe('unique');
  expect([JSON.stringify(SIM.rates(S)), JSON.stringify(SIM.cap(S))]).toEqual([rates, cap]);
  expect(SIM.ratingParts(S).glory).toBe(DEFS.beacon.glory[0]);
  expect(SIM.rating(S)).toBeGreaterThan(r0 + 120);
  S.ops.flown = 1e6;
  S.raid.repelled = 1e6;
  expect(SIM.ratingParts(S)).toMatchObject({
    flown: RATING.flownMax * RATING.flown,
    raids: RATING.repelledMax * RATING.repelled
  });
  for (let k = 2; k < 22; k++) S.cells.push({ i: k, j: 0, key: 'rig', lvl: 3, job: null });
  expect(SIM.rank(S).tier).toBeGreaterThanOrEqual(4);
  expect(SIM.lookState(S, 'base', 'flagship').open).toBe(true);
  expect(SIM.lookState(SIM.create(T0, 1), 'base', 'flagship')).toMatchObject({
    open: false,
    why: 'need',
    what: 'rating',
    need: 800
  });
  // the XO leaves the lighthouse to the player
  const X = SIM.create(T0, 3);
  rich(X);
  SIM.at(X, 0, 0).lvl = 3;
  SIM.setPilot(X, 'full');
  for (let k = 0; k < 400; k++) SIM.tick(X, 30);
  expect(X.cells.some(c => c.key === 'beacon')).toBe(false);
  expect(X.cells.length).toBeGreaterThan(4);
});

test('special contracts: one at a time when the base is up to it, a particular helicopter, a look nobody can buy; a failed one comes back', () => {
  const L0 = load(),
    { SIM, SAGA, SAGA_WAIT, SAGA_RETRY, DEPTS, LOOKS } = L0,
    S = quiet(SIM, 9);
  wreckOnly(L0.CHAINS);
  expect(S.saga).toEqual({ step: 0, at: SAGA_WAIT });
  expect(SIM.lookState(S, 'camoH', 'ghost')).toEqual({ open: false, why: 'special' });
  expect(SIM.setLook(S, 'camoH', 'ghost').ok).toBe(false);
  expect(SIM.buyLook(S, 'camoH', 'ghost').ok).toBe(false);
  for (const L of SAGA)
    for (const k of !L.look ? [] : Array.isArray(L.look[0]) ? L.look : [L.look])
      expect(LOOKS[k[0]][k[1]].special, L.name).toBe(true);
  SIM.tick(S, SAGA_WAIT + 60);
  expect(
    S.board.some(c => c.kind === 'special'),
    'not before the base is up to it'
  ).toBe(false);
  expect(
    SIM.sagaMissing(S)
      .map(m => m.what)
      .sort()
  ).toEqual(['dept', 'rating']);
  for (let k = 1; k < 8; k++) S.cells.push({ i: k, j: 0, key: 'quarters', lvl: 3, job: null });
  for (let k = 0; k < 6; k++) SIM.enlist(S, 3, 4); // Intel to level 2 and over
  expect(SIM.sagaMissing(S)).toEqual([]);
  const slots = SIM.slots(S);
  SIM.tick(S, 5);
  const c = S.board.find(c => c.kind === 'special');
  expect(c).toMatchObject({ leg: 0, reward: { money: SAGA[0].money, saga: 0 } });
  expect(S.board.length, 'it takes no slot').toBe(slots + 1);
  SIM.tick(S, 7200);
  expect(S.board.filter(c => c.kind === 'special').length, 'it does not expire, there is only one').toBe(1);
  const light = S.helis[0];
  expect(SIM.fits(light, c)).toBe(true);
  expect(SIM.fits({ type: 'heavy' }, c)).toBe(false);
  expect(SIM.fits({ type: 'attack' }, c)).toBe(false);
  expect(SIM.sortie(S, light, c).reward, 'paid as written whatever flies it').toEqual({
    money: SAGA[0].money,
    saga: 0
  });
  // a failed one: nothing, and it is offered again later
  S.res.fuel = 1e4;
  const m0 = S.res.money;
  let r = SIM.dispatch(S, light.id, c.id, []);
  expect(r.ok).toBe(true);
  light.c.ok = false;
  const back = r.sortie.time;
  let ev = SIM.tick(S, back + 30);
  expect(S.saga.step).toBe(0);
  expect(ev.some(e => e.type === 'saga')).toBe(false);
  expect(S.board.some(c => c.kind === 'special')).toBe(false);
  SIM.tick(S, SAGA_RETRY + 600);
  const c2 = S.board.find(c => c.kind === 'special');
  expect(c2 && c2.leg).toBe(0);
  for (const h of S.helis) {
    h.st = 'ready';
    h.t = 0;
    delete h.hit;
  }
  S.res.fuel = 1e4;
  r = SIM.dispatch(S, light.id, c2.id, []);
  expect(r.ok).toBe(true);
  light.c.ok = true;
  const m1 = S.res.money;
  ev = SIM.tick(S, r.sortie.time + 30);
  expect(ev.filter(e => e.type === 'saga')).toEqual([{ type: 'saga', leg: 0, look: SAGA[0].look }]);
  expect(S.saga.step).toBe(1);
  expect(S.res.money - m1).toBeGreaterThanOrEqual(SAGA[0].money);
  expect(S.look.got).toContain('camoH.ghost');
  expect(SIM.setLook(S, 'camoH', 'ghost').ok).toBe(true);
  expect(SIM.ratingParts(S).special).toBe(80);
  expect(S.saga.at).toBeGreaterThan(S.t + SAGA_WAIT - 60);
  SIM.tick(S, SAGA_WAIT + 60);
  expect(
    S.board.some(c => c.kind === 'special'),
    'the next requires more'
  ).toBe(false);
  expect(SIM.sagaMissing(S).length).toBeGreaterThan(0);
  // the last one done: no more offered
  S.saga.step = SAGA.length;
  S.saga.at = 0;
  SIM.tick(S, 60);
  expect(S.board.some(c => c.kind === 'special')).toBe(false);
  expect(SIM.sagaMissing(S)).toEqual([]);
});

test('the Iron Frame: its bay, the three contracts that bring it home, what it adds to the defence, its skins kept out of sight until then', () => {
  const L0 = load(),
    { SIM, SAGA, DEFS, LOOKS, SAVE, SIM_V } = L0,
    S = quiet(SIM, 4);
  wreckOnly(L0.CHAINS);
  expect(S.frame).toEqual({ home: false });
  expect(SIM.frameGuard(S)).toBe(0);
  for (const id in LOOKS.frame) expect(SIM.lookState(S, 'frame', id), id).toEqual({ open: false, why: 'hidden' });
  rich(S);
  SIM.at(S, 0, 0).lvl = 3;
  S.cells.push({ i: 1, j: 0, key: 'workshop', lvl: 2, job: null });
  expect(SIM.canBuild(S, -1, 0, 'framebay').miss, 'not before the first special contract is done').toEqual([
    { what: 'saga', need: 1 }
  ]);
  S.saga.step = 1;
  expect(
    SIM.canBuild(S, 0, -1, 'framebay').r,
    'it keeps a side to the sea, as a dock does: +z is the command platform, so the next one'
  ).toBe(1);
  expect(SIM.build(S, -1, 0, 'framebay').ok).toBe(true);
  expect(SIM.canBuild(S, -1, 1, 'rig').why).toBe('pier');
  expect(SIM.canBuild(S, -2, 0, 'framebay').why).toBe('unique');
  S.saga.step = 4;
  S.saga.at = 0;
  for (let d = 0; d < 6; d++) for (let k = 0; k < 6; k++) SIM.enlist(S, d, 5);
  expect(SIM.sagaMissing(S), 'the bay is still going up').toEqual([
    { what: 'module', key: 'framebay', need: 1, have: 0 }
  ]);
  finish(SIM, S);
  S.saga.at = 0;
  SIM.tick(S, 10);
  expect(S.board.find(c => c.kind === 'special')).toMatchObject({ leg: 4 });
  const d0 = SIM.defence(S),
    r0 = SIM.rating(S),
    chance = SIM.repelChance(S);
  let ev = [];
  SIM.sagaDone(S, 4, ev);
  SIM.sagaDone(S, 5, ev);
  expect(S.frame.home).toBe(false);
  expect(ev.map(e => e.type)).toEqual(['saga', 'saga']);
  expect(ev[0].look).toBe(null);
  ev = [];
  SIM.sagaDone(S, 6, ev);
  expect(ev.map(e => e.type)).toEqual(['saga', 'frame']);
  expect(S.frame.home).toBe(true);
  expect(S.saga.step).toBe(L0.CHAINS.wreck.legs.length);
  expect(SIM.defence(S) - d0).toBeCloseTo(DEFS.framebay.frame[0], 9);
  expect(SIM.repelChance(S)).toBeGreaterThan(chance);
  expect(SIM.rating(S) - r0).toBe(3 * 80 + 300);
  SIM.at(S, -1, 0).down = true;
  expect(SIM.frameGuard(S), 'its bay knocked out: it is not served').toBe(0);
  delete SIM.at(S, -1, 0).down;
  expect(SIM.lookState(S, 'frame', 'stock').open).toBe(true);
  expect(SIM.setLook(S, 'frame', 'stock').ok).toBe(true);
  expect(SIM.lookState(S, 'frame', 'hazard')).toMatchObject({ open: false, why: 'price' });
  expect(SIM.valid(S)).toBe(true);
  // a save from before it
  const old = JSON.parse(JSON.stringify(SIM.create(T0, 2)));
  old.v = 7;
  delete old.frame;
  delete old.look.frame;
  const m = SAVE.migrated(old);
  expect(m.v).toBe(SIM_V);
  expect(m.frame).toEqual({ home: false });
  expect(m.look.frame).toBe('stock');
  expect(SIM.valid(m)).toBe(true);
});

test("where a platform may go: next to one, not on one, not over the limit, not at a dock's pier", () => {
  const { SIM } = load(),
    S = quiet(SIM, 1);
  rich(S);
  expect(SIM.canBuild(S, 0, 0, 'rig').why).toBe('taken');
  expect(SIM.canBuild(S, 2, 0, 'rig').why).toBe('apart');
  expect(SIM.canBuild(S, 1, 0, 'command').why).toBe('unique');
  expect(SIM.canBuild(S, 1, 0, 'nonsense').why).toBe('unknown');
  expect(SIM.canBuild(S, 1, 0, 'refinery').why).toBe('need');
  expect(SIM.canBuild(S, 1, 0, 'workshop').miss).toEqual([{ what: 'command', need: 2 }]);
  expect(SIM.build(S, 1, 0, 'storage').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.build(S, 1, 1, 'dock').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.canBuild(S, 1, 2, 'rig').why, 'the pier side of a dock').toBe('pier');
  expect(SIM.build(S, 0, 2, 'rig').why).toBe('apart');
  expect(SIM.build(S, 0, 1, 'rig').ok).toBe(true);
  expect(SIM.canBuild(S, 0, -1, 'dock').why, 'a dock with its +z side taken turns its pier another way').not.toBe(
    'pier'
  ); // (0, 0) is south of it
  for (const [i, j] of [
    [-1, 0],
    [-1, 1],
    [0, -1],
    [-1, -1]
  ])
    expect(SIM.build(S, i, j, 'rig').ok).toBe(true);
  expect(S.cells.length).toBe(8);
  expect(SIM.canBuild(S, 2, 0, 'rig').why, 'command level 1 holds eight platforms').toBe('limit');
  finish(SIM, S);
  expect(SIM.upgrade(S, 0, 0).ok, 'command to level 2: six platforms stand').toBe(true);
  finish(SIM, S);
  expect(SIM.limit(S)).toBe(24);
  expect(SIM.canBuild(S, 2, 0, 'workshop').ok).toBe(true);
});

test('an upgrade keeps the module working, costs more each level, stops at three; the workshop speeds jobs up', () => {
  const { SIM } = load(),
    S = quiet(SIM, 1);
  rich(S);
  SIM.build(S, 1, 0, 'rig');
  finish(SIM, S);
  const c2 = SIM.cost(S, 'rig', 2),
    c3 = SIM.cost(S, 'rig', 3);
  expect(c3.money).toBeGreaterThan(c2.money);
  const r = SIM.upgrade(S, 1, 0);
  expect(r.ok).toBe(true);
  expect(SIM.upgrade(S, 1, 0).why).toBe('busy');
  expect(SIM.rates(S).oil, 'still drawing at level 1').toBe(40);
  expect(SIM.tick(S, r.time - 5)).toEqual([]);
  expect(jobs(SIM.tick(S, 10))).toEqual([{ type: 'upgraded', i: 1, j: 0, key: 'rig', lvl: 2 }]);
  expect(SIM.rates(S).oil).toBe(90);
  expect(SIM.upgrade(S, 1, 0).why, 'the third level requires Extraction at level 3').toBe('need');
  S.staff.forEach(p => {
    p.d = 0;
    p.g = 3;
  });
  SIM.upgrade(S, 1, 0);
  finish(SIM, S);
  expect(SIM.upgrade(S, 1, 0).why).toBe('max');
  // the workshop: jobs run faster, things cost less
  for (const [i, j, k] of [
    [-1, 0, 'rig'],
    [0, 1, 'rig'],
    [0, -1, 'rig'],
    [-1, 1, 'rig']
  ])
    SIM.build(S, i, j, k);
  finish(SIM, S);
  SIM.upgrade(S, 0, 0);
  finish(SIM, S);
  const before = SIM.cost(S, 'storage', 1, true);
  expect(SIM.build(S, 2, 0, 'workshop').ok).toBe(true);
  finish(SIM, S);
  const after = SIM.cost(S, 'storage', 1, true);
  expect(after.money).toBeLessThan(before.money * 1.8); // one platform more makes the base dearer, the discount takes 5 % off
  const j = SIM.build(S, 1, 1, 'storage');
  let t = 0;
  while (SIM.at(S, 1, 1).job && t < 1e5) {
    SIM.tick(S, 1);
    t++;
  }
  expect(t).toBeLessThan(j.time);
  expect(t).toBeGreaterThan(j.time / 1.2);
});

test('progression difficulty scales costs, times and thresholds — never income, never a job in progress', () => {
  const { SIM, PROGRESSION } = load();
  const at = name => {
    const S = quiet(SIM, 1);
    SIM.setProgression(S, name);
    return S;
  };
  const std = at('standard'),
    rel = at('relaxed'),
    mar = at('marathon');
  for (const [key, lvl, site] of [
    ['rig', 1, true],
    ['refinery', 2, false],
    ['command', 3, false]
  ]) {
    const c = SIM.cost(std, key, lvl, site),
      t = SIM.time(std, key, lvl, site);
    expect(SIM.cost(rel, key, lvl, site).money).toBeLessThan(c.money);
    expect(SIM.cost(mar, key, lvl, site).money).toBeGreaterThan(c.money * 2);
    expect(SIM.cost(mar, key, lvl, site).mat).toBeGreaterThan(c.mat * 2);
    expect(SIM.time(rel, key, lvl, site)).toBeLessThanOrEqual(Math.ceil(t * 0.5));
    expect(SIM.time(mar, key, lvl, site)).toBe(t * 4);
  }
  expect(SIM.missing(mar, 'command', 2)).toEqual([{ what: 'platforms', need: 9 }]);
  expect(SIM.missing(rel, 'command', 2)).toEqual([{ what: 'platforms', need: 5 }]);
  for (const S of [std, rel, mar]) SIM.tick(S, 600);
  expect(rel.res.oil).toBe(std.res.oil);
  expect(mar.res.oil).toBe(std.res.oil); // income is the same
  expect(SIM.setProgression(std, 'nonsense').ok).toBe(false);
  // a job keeps the terms it started with
  rich(std);
  const r = SIM.build(std, 1, 0, 'rig');
  SIM.setProgression(std, 'marathon');
  expect(SIM.at(std, 1, 0).job.left).toBe(r.time);
  expect(jobs(SIM.tick(std, r.time + 1)).length).toBe(1);
  expect(SIM.cost(std, 'rig', 2).money).toBe(Math.ceil((2400 * PROGRESSION.marathon.cost) / 10) * 10);
});

test('time away is credited up to the cap; a clock set back credits nothing and never moves lastSeen back', () => {
  const { SIM } = load(),
    S = quiet(SIM, 1);
  S.sell.oil = 0;
  const a = SIM.resume(S, T0 + 3600e3);
  expect(a.credited).toBe(3600);
  expect(a.capped).toBe(false);
  expect(a.gain.money).toBeGreaterThan(500);
  expect(S.stats.offline).toBe(3600);
  expect(S.stats.played).toBeCloseTo(0, 6);
  const money = S.res.money,
    b = SIM.resume(S, T0 + 3600e3 + 30 * DAY);
  expect(b.capped).toBe(true);
  expect(b.credited).toBe(8 * 3600);
  expect(S.res.money - money).toBeCloseTo(8 * 60 * (6 * 3 + 2 * 9), 0); // eight hours of the well: 6 oil and 2 fuel a minute, all of it sold
  const seen = S.lastSeen,
    m2 = S.res.money,
    c = SIM.resume(S, T0 - 5 * DAY);
  expect(c.credited).toBe(0);
  expect(S.res.money).toBe(m2);
  expect(S.lastSeen).toBe(seen);
  // a job ends while away, and what it adds counts from then on
  const S2 = quiet(SIM, 1);
  rich(S2);
  const r = SIM.build(S2, 1, 0, 'rig');
  const d = SIM.resume(S2, T0 + (r.time + 600) * 1000);
  expect(jobs(d.events).map(e => e.type)).toEqual(['built']);
  expect(SIM.rates(S2).oil).toBe(40);
});

test('the same state and the same time give the same result, whatever the step', () => {
  const { SIM } = load(),
    run = step => {
      const S = quiet(SIM, 3);
      rich(S);
      SIM.build(S, 1, 0, 'rig');
      SIM.build(S, 0, 1, 'storage');
      for (let t = 0; t < 7200; t += step) SIM.tick(S, step);
      return S;
    };
  const a = run(0.05 * 20),
    b = run(60),
    c = run(7200);
  for (const k of ['oil', 'fuel', 'mat']) {
    expect(b.res[k]).toBeCloseTo(a.res[k], 3);
    expect(c.res[k]).toBeCloseTo(a.res[k], 3);
  }
  expect(Math.abs(b.stats.earned - a.stats.earned)).toBeLessThan(a.stats.earned * 0.01);
  expect(Math.abs(c.stats.earned - a.stats.earned)).toBeLessThan(a.stats.earned * 0.01);
  expect(SIM.random(quiet(SIM, 5))).toBe(SIM.random(quiet(SIM, 5)));
});

test('saving: two slots in turn, the newer valid one loads, a torn write costs one save', () => {
  const { SIM, SAVE } = load(),
    st = new Store();
  SAVE.use(st);
  expect(SAVE.load(T0, SIM.valid).state).toBe(null);
  const S = quiet(SIM, 1);
  expect(SAVE.write(S, T0)).toBe(true);
  expect(SAVE.write(S, T0 + 1000), 'nothing changed').toBe(false);
  S.res.money = 111;
  SAVE.write(S, T0 + 2000);
  S.res.money = 222;
  SAVE.write(S, T0 + 3000);
  expect(st.getItem('mb.a')).not.toBe(null);
  expect(st.getItem('mb.b')).not.toBe(null);
  SAVE.use(st);
  let r = SAVE.load(T0 + 4000, SIM.valid);
  expect(r.state.res.money).toBe(222);
  expect(r.from).toBe('slot');
  expect(r.recovered).toBe(false);
  // the newest slot is cut short: the other one loads, the broken one is set aside
  const newest = JSON.parse(st.getItem('mb.a')).seq > JSON.parse(st.getItem('mb.b')).seq ? 'mb.a' : 'mb.b';
  st.setItem(newest, st.getItem(newest).slice(0, 80));
  SAVE.use(st);
  r = SAVE.load(T0 + 5000, SIM.valid);
  expect(r.state.res.money).toBe(111);
  expect(r.from).toBe('slot');
  expect([...st.m.keys()].some(k => k.startsWith('mb.corrupt.'))).toBe(true);
  // writing goes on after the higher seq, so the next save is the newest again
  r.state.res.money = 333;
  SAVE.write(r.state, T0 + 6000);
  SAVE.use(st);
  expect(SAVE.load(T0 + 7000, SIM.valid).state.res.money).toBe(333);
});

test('saving: both slots broken → the newest snapshot; a broken save is never overwritten by a new game', () => {
  const { SIM, SAVE } = load(),
    st = new Store();
  SAVE.use(st);
  const S = quiet(SIM, 1);
  for (let d = 0; d < 10; d++) {
    S.res.money = 1000 + d;
    SAVE.write(S, T0 + d * DAY);
    S.res.money += 0.5;
    SAVE.write(S, T0 + d * DAY + 3600e3);
  }
  const snaps = SAVE.snapshots();
  expect(snaps.filter(s => s.kind === 'd').length, 'seven daily snapshots kept').toBe(7);
  expect(snaps.filter(s => s.kind === 'w').length).toBeGreaterThanOrEqual(2);
  expect(snaps.filter(s => s.kind === 'w').length).toBeLessThanOrEqual(4);
  expect(snaps[0].state.res.money, "the day's snapshot is the state the day began with").toBe(1009);
  st.setItem('mb.a', '{"seq":99,"sum":"00000000","data":"{}"}');
  st.setItem('mb.b', 'garbage');
  SAVE.use(st);
  const r = SAVE.load(T0 + 11 * DAY, SIM.valid);
  expect(r.from).toBe('snapshot');
  expect(r.recovered).toBe(true);
  expect(r.state.res.money).toBe(1009);
  expect([...st.m.keys()].filter(k => k.startsWith('mb.corrupt.')).length).toBe(2);
  // nothing readable at all: no state, and the wreck is kept
  const st2 = new Store();
  st2.setItem('mb.a', 'garbage');
  SAVE.use(st2);
  const r2 = SAVE.load(T0, SIM.valid);
  expect(r2.state).toBe(null);
  expect(r2.recovered).toBe(true);
  expect([...st2.m.values()]).toContain('garbage');
  // a well-formed envelope round a state that cannot run counts as broken too
  const st3 = new Store();
  SAVE.use(st3);
  SAVE.write({ v: 1, res: { money: -5 } }, T0);
  SAVE.use(st3);
  expect(SAVE.load(T0, SIM.valid).state).toBe(null);
});

test('saving: an older schema is migrated, with a snapshot taken first', () => {
  const { SIM, SAVE, SIM_V } = load(),
    st = new Store();
  SAVE.use(st);
  const old = quiet(SIM, 1);
  old.v = 0;
  delete old.sell;
  old.res.money = 77;
  SAVE.write(old, T0);
  SAVE.MIGRATIONS[0] = s => {
    s.v = 1;
    s.sell = { oil: 0.1, fuel: 0.5 };
    return s;
  };
  SAVE.use(st);
  const r = SAVE.load(T0 + 1000, SIM.valid);
  expect(r.migrated).toBe(true);
  expect(r.state.v).toBe(SIM_V);
  expect(r.state.sell.oil).toBe(0.1);
  expect(r.state.res.money).toBe(77);
  const pre = SAVE.snapshots().filter(s => s.kind === 'm');
  expect(pre.length).toBe(1);
  expect(pre[0].state.v).toBe(0);
});

test('restore, reset and the save code', () => {
  const { SIM, SAVE } = load(),
    st = new Store();
  SAVE.use(st);
  const S = quiet(SIM, 1);
  S.res.money = 500;
  SAVE.write(S, T0);
  S.res.money = 9000;
  SAVE.write(S, T0 + DAY);
  const first = SAVE.snapshots()
    .filter(s => s.kind === 'd')
    .pop();
  const back = SAVE.restore(first.key, S, T0 + DAY + 1);
  expect(back.res.money).toBe(500);
  SAVE.use(st);
  expect(SAVE.load(T0 + DAY + 2, SIM.valid).state.res.money).toBe(500);
  expect(
    SAVE.snapshots().some(s => s.kind === 'm' && s.state.res.money === 9000),
    'what was there before the restore is kept'
  ).toBe(true);
  SAVE.reset(back, T0 + 2 * DAY);
  SAVE.use(st);
  expect(SAVE.load(T0 + 2 * DAY, SIM.valid).from, 'after a reset the snapshots are still there').toBe('snapshot');
  // the code
  const G = quiet(SIM, 9);
  G.res.money = 12345.5;
  G.ext.note = 'Ортега — ñ';
  const code = SAVE.exportCode(G);
  expect(code).toMatch(/^MB1\.[A-Za-z0-9+/=]+\.[0-9a-f]{8}$/);
  expect(SAVE.importCode(code, SIM.valid).state).toEqual(JSON.parse(JSON.stringify(G)));
  expect(SAVE.importCode('  ' + code.slice(0, 40) + '\n' + code.slice(40) + ' ', SIM.valid).state.res.money).toBe(
    12345.5
  );
  expect(SAVE.importCode(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0'), SIM.valid).error).toBe('checksum');
  expect(SAVE.importCode('hello', SIM.valid).error).toBe('format');
  expect(SAVE.importCode(SAVE.exportCode({ v: 1 }), SIM.valid).error).toBe('state');
  expect(code.length, 'a new game fits a text property comfortably').toBeLessThan(2200);
});

// ---- flight operations (js/ops.js) ----
test('a new game has a light helicopter and a board; it flies a contract and is paid when it has unloaded', () => {
  const { SIM, UNLOAD, SERVICE } = load(),
    S = SIM.create(T0, 11);
  expect(S.helis.map(h => [h.type, h.st, h.i, h.j])).toEqual([['light', 'ready', 0, 0]]);
  expect(S.board.length).toBe(3);
  const ev = SIM.tick(S, 5);
  expect(ev.map(e => e.type)).toEqual(['launch']);
  const h = S.helis[0],
    c = h.c,
    money = S.res.money,
    mat = S.res.mat,
    people = S.people.n,
    intel = S.ops.intel;
  expect(h.st).toBe('out');
  expect(S.board.length, 'the slot is filled again').toBe(3);
  c.ok = true;
  S.ops.auto = false;
  const sold = () => S.stats.sold.oil * 3 + S.stats.sold.fuel * 9,
    s0 = sold();
  let e2 = SIM.tick(S, c.time - 1);
  expect(e2).toEqual([]);
  e2 = SIM.tick(S, 2);
  expect(e2.map(e => e.type)).toEqual(['landed']);
  expect(h.st).toBe('unload');
  expect(S.res.money - money, 'nothing credited on landing').toBeCloseTo(sold() - s0, 6);
  e2 = SIM.tick(S, UNLOAD);
  expect(e2.map(e => e.type)).toEqual(['unloaded']);
  expect(h.st).toBe('service');
  const got = S.res.money - money - (sold() - s0) + (S.res.mat - mat) + (S.people.n - people) + (S.ops.intel - intel);
  expect(got, 'the reward arrives with the unloading').toBeGreaterThan(0);
  expect(e2[0].reward).toEqual(c.reward);
  SIM.tick(S, SERVICE + 1);
  expect(h.st).toBe('ready');
  expect(S.ops.flown).toBe(1);
});

test('which helicopter flies what, and what a contract comes to for it', () => {
  const { SIM, HELI } = load(),
    S = quiet(SIM, 3),
    mk = type => ({ id: 99, type, st: 'ready' });
  const c = { id: 1, kind: 'supply', min: 10, fuel: 16, chance: 0.9, reward: { mat: 30 } },
    cash = { id: 2, kind: 'cash', min: 10, fuel: 16, chance: 0.9, reward: { money: 500 } },
    esc = { id: 3, kind: 'combat', min: 10, fuel: 16, chance: 0.8, reward: { money: 1300 } },
    crew = { id: 4, kind: 'recruit', min: 10, fuel: 16, chance: 0.9, reward: { people: 2, money: 100 } };
  expect(['light', 'medium', 'heavy', 'attack'].map(t => SIM.fits(mk(t), c))).toEqual([true, true, true, false]);
  expect(['light', 'medium', 'heavy', 'attack'].map(t => SIM.fits(mk(t), esc))).toEqual([false, false, false, true]);
  expect(SIM.fits(mk('attack'), cash)).toBe(true);
  expect(SIM.fits(mk('attack'), crew)).toBe(false);
  const vr = v => Object.assign({}, cash, { var: v });
  expect(
    ['courier', 'rush', 'film', 'ferry', 'fuelstop'].map(v => SIM.fits(mk('attack'), vr(v))),
    'charters with nothing to carry'
  ).toEqual([true, true, true, true, true]);
  expect(
    [
      'buoys',
      'lightship',
      'trawlers',
      'geologists',
      'pilot',
      'medevac',
      'rescue',
      'wellwork',
      'spill',
      'blowout',
      'refit',
      'mercy'
    ].filter(v => SIM.fits(mk('attack'), vr(v)) || !SIM.fits(mk('medium'), vr(v))),
    'people or a load go along: no work for the attack helicopter'
  ).toEqual([]);
  const m = SIM.sortie(S, mk('medium'), c),
    l = SIM.sortie(S, mk('light'), c),
    hv = SIM.sortie(S, mk('heavy'), c);
  expect(m).toEqual({ time: 600, fuel: 16, reward: { mat: 30 }, chance: 0.9 });
  expect(l.time).toBeLessThan(m.time);
  expect(l.fuel).toBeLessThan(m.fuel);
  expect(l.reward.mat).toBe(18);
  expect(hv.time).toBeGreaterThan(m.time);
  expect(hv.reward.mat).toBe(66);
  expect(hv.fuel).toBe(32);
  expect(SIM.sortie(S, mk('heavy'), crew).reward.people).toBe(3);
  // the difficulty stretches the flight and the fuel, never the pay
  SIM.setProgression(S, 'marathon');
  const mm = SIM.sortie(S, mk('medium'), c);
  expect(mm.time).toBe(2400);
  expect(mm.fuel).toBe(40);
  expect(mm.reward).toEqual(m.reward);
  expect(Object.keys(HELI)).toEqual(['light', 'medium', 'heavy', 'attack']);
});

test('no fuel, no flight; a manual dispatch; a failed sortie brings nothing and ends in repair', () => {
  const { SIM } = load(),
    S = quiet(SIM, 5),
    h = S.helis[0],
    c = S.board.find(c => SIM.fits(h, c));
  S.res.fuel = 0;
  expect(SIM.dispatch(S, h.id, c.id).why).toBe('fuel');
  S.ops.auto = true;
  expect(SIM.tick(S, 5).filter(e => e.type === 'launch')).toEqual([]);
  S.ops.auto = false;
  S.res.fuel = 500;
  const fuel = S.res.fuel,
    r = SIM.dispatch(S, h.id, c.id);
  expect(r.ok).toBe(true);
  expect(S.res.fuel).toBe(fuel - r.sortie.fuel);
  expect(SIM.dispatch(S, h.id, S.board[0].id).why).toBe('busy');
  expect(SIM.dispatch(S, 12345, 1).why).toBe('unknown');
  h.c.ok = false;
  const before = JSON.stringify([S.res.mat, S.people, S.ops.intel]),
    earned = S.stats.earned;
  const ev = SIM.tick(S, h.c.time + 25);
  expect(ev.map(e => [e.type, e.ok])).toEqual([
    ['landed', false],
    ['unloaded', false],
    ['wounded', undefined]
  ]);
  expect(JSON.stringify([S.res.mat, S.people, S.ops.intel])).toBe(before);
  expect(S.stats.earned - earned).toBeCloseTo(S.stats.sold.oil * 3 + S.stats.sold.fuel * 9 - 0, -6); // only what was sold
  expect(h.st).toBe('repair');
  expect(S.ops.failed).toBe(1);
  SIM.tick(S, 300);
  expect(h.st).toBe('ready');
});

test('away: what is in the air comes home and is paid, nothing new takes off', () => {
  const { SIM } = load(),
    S = SIM.create(T0, 8);
  SIM.tick(S, 5);
  expect(S.helis[0].st).toBe('out');
  S.helis[0].c.ok = true;
  const a = SIM.resume(S, T0 + 6 * 3600e3);
  expect(a.events.filter(e => e.type === 'unloaded').length).toBe(1);
  expect(a.events.filter(e => e.type === 'launch').length).toBe(0);
  expect(S.helis[0].st).toBe('ready');
  expect(S.ops.flown).toBe(1);
  expect(
    S.board.every(c => c.exp > S.t),
    'the board is fresh'
  ).toBe(true);
  expect(SIM.tick(S, 5).filter(e => e.type === 'launch').length, 'back at the screen it flies again').toBe(1);
});

test('the fleet follows what stands; recruits fill the quarters, the rest wait in reserve', () => {
  const { SIM } = load(),
    S = quiet(SIM, 2);
  rich(S);
  SIM.build(S, 1, 0, 'helipad');
  expect(S.helis.length, 'a site holds nothing').toBe(1);
  expect(SIM.canBuyHeli(S, 1, 0, 'medium').why).toBe('unknown');
  finish(SIM, S);
  expect(
    S.helis.map(h => h.type),
    'a helipad comes empty'
  ).toEqual(['light']);
  // helicopters are bought for free bays: a helipad holds as many as it has pads
  expect([SIM.bays(SIM.at(S, 0, 0)), SIM.bays(SIM.at(S, 1, 0)), SIM.allBays(S)]).toEqual([1, 1, 2]);
  expect(SIM.canBuyHeli(S, 0, 0, 'light').why, 'the command platform has its own').toBe('full');
  expect(SIM.canBuyHeli(S, 1, 0, 'heavy')).toMatchObject({ ok: false, why: 'level', need: 2 });
  expect(SIM.canBuyHeli(S, 1, 0, 'attack').need).toBe(3);
  S.res.money = 100;
  expect(SIM.canBuyHeli(S, 1, 0, 'medium').why).toBe('cost');
  S.res.money = 5000;
  S.res.mat = 100;
  const spent0 = S.stats.spent,
    bev = [],
    b = SIM.buyHeli(S, 1, 0, 'medium', bev);
  expect(b.ok).toBe(true);
  expect(b.cost).toEqual({ money: 3000, mat: 60 });
  expect(S.res.money).toBe(2000);
  expect(S.stats.spent - spent0).toBe(3000 + 60 * 12);
  expect(bev).toEqual([{ type: 'bought', id: b.id, heli: 'medium', i: 1, j: 0 }]);
  const nh = S.helis[1];
  expect([nh.type, nh.st, nh.t, nh.slot]).toEqual(['medium', 'service', 60, 0]);
  SIM.tick(S, 61);
  expect(nh.st).toBe('ready');
  rich(S);
  expect(SIM.buyHeli(S, 1, 0, 'light').why).toBe('full');
  rich(S);
  SIM.upgrade(S, 1, 0);
  finish(SIM, S);
  rich(S);
  expect(SIM.bays(SIM.at(S, 1, 0))).toBe(2);
  expect(S.helis.length, 'an upgrade brings a bay, not a helicopter').toBe(2);
  expect(SIM.buyHeli(S, 1, 0, 'light').ok).toBe(true);
  expect(S.helis.map(h => h.type).sort()).toEqual(['light', 'light', 'medium']);
  expect(S.helis[2].slot).toBe(1);
  SIM.setProgression(S, 'marathon');
  expect(SIM.heliCost(S, 'heavy')).toEqual({ money: 30000, mat: 500 });
  SIM.setProgression(S, 'standard');
  rich(S);
  expect(SIM.upgrade(S, 1, 0).miss, 'a third level requires its department').toEqual([{ what: 'dept', d: 1, need: 3 }]);
  S.staff
    .filter(p => p.d !== 1)
    .forEach(p => {
      p.d = 1;
      p.g = 3;
    }); // everybody into Aviation: 2 + 3 × 3 = 11 points, level 3
  expect(SIM.deptLevel(S, 'avi')).toBe(3);
  SIM.upgrade(S, 1, 0);
  finish(SIM, S);
  rich(S);
  expect(SIM.buyHeli(S, 1, 0, 'attack').ok).toBe(true);
  expect(S.helis.filter(h => h.i === 1).map(h => h.type)).toEqual(['medium', 'light', 'attack']);
  expect(new Set(S.helis.map(h => h.id)).size).toBe(4);
  // the hangar: two bays a level, six at the top; it wants a helipad standing
  rich(S);
  const hg = SIM.build(S, 2, 0, 'hangar');
  expect(hg.ok).toBe(true);
  finish(SIM, S);
  rich(S);
  expect(SIM.bays(SIM.at(S, 2, 0))).toBe(2);
  SIM.upgrade(S, 2, 0);
  finish(SIM, S);
  rich(S);
  SIM.upgrade(S, 2, 0);
  finish(SIM, S);
  rich(S);
  expect(SIM.bays(SIM.at(S, 2, 0))).toBe(6);
  for (let k = 0; k < 6; k++) expect(SIM.buyHeli(S, 2, 0, ['heavy', 'medium', 'light'][k % 3]).ok).toBe(true);
  rich(S);
  expect(SIM.buyHeli(S, 2, 0, 'light').why).toBe('full');
  expect(S.helis.length).toBe(10);
  expect(SIM.based(S, SIM.at(S, 2, 0)).map(h => h.slot)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(SIM.canBuild(quiet(SIM, 2), 1, 0, 'hangar').miss).toEqual([{ what: 'helipad', need: 1 }]);
  SIM.at(S, 2, 0).down = true;
  expect(SIM.based(S, SIM.at(S, 2, 0)).length, 'knocked out: its helicopters stay').toBe(6);
  delete SIM.at(S, 2, 0).down;
  // selling: at home and idle only, half of today's price back, the bay is free again; never the command platform's own
  const hv = SIM.based(S, SIM.at(S, 2, 0)).find(h => h.type === 'heavy');
  expect(SIM.canSellHeli(S, hv.id).why).toBe('busy');
  SIM.tick(S, 70);
  S.res.money = 0;
  const sp = S.stats.spent,
    sev = [],
    sold = SIM.sellHeli(S, hv.id, sev);
  expect(sold).toEqual({ ok: true, money: 6000 });
  expect(S.res.money).toBe(6000);
  expect(sp - S.stats.spent).toBe(12000 + 200 * 12);
  expect(sev).toEqual([{ type: 'sold', id: hv.id, heli: 'heavy', money: 6000 }]);
  expect(S.helis.length).toBe(9);
  expect(SIM.sellHeli(S, hv.id).why).toBe('unknown');
  expect(SIM.canSellHeli(S, S.helis.find(h => h.i === 0 && h.j === 0).id).why).toBe('own');
  rich(S);
  const again = SIM.buyHeli(S, 2, 0, 'attack');
  expect(again.ok).toBe(true);
  expect(S.helis[S.helis.length - 1].slot, 'the freed bay is taken').toBe(hv.slot);
  const out = S.helis.find(h => h.i === 1 && h.type === 'medium');
  out.st = 'out';
  expect(SIM.sellHeli(S, out.id).why, 'not while it is out').toBe('busy');
  out.st = 'ready';
  // an escort contract can come up once an attack helicopter is based
  let kinds = new Set();
  for (let k = 0; k < 200; k++) kinds.add(SIM.offer(S).kind);
  expect([...kinds].sort()).toEqual(['cash', 'combat', 'recon', 'recruit', 'supply']);
  // people
  expect(SIM.staffCap(S)).toBe(6);
  expect(S.people).toEqual({ n: 4, reserve: 0 });
  SIM.credit(S, { people: 5 });
  expect(S.people).toEqual({ n: 6, reserve: 3 });
  rich(S);
  SIM.build(S, 0, 1, 'quarters');
  finish(SIM, S);
  SIM.tick(S, 5);
  expect(S.people).toEqual({ n: 9, reserve: 0 });
  // materials beyond the store's room stay on the quay
  S.res.mat = SIM.cap(S).mat - 5;
  SIM.credit(S, { mat: 50 });
  expect(S.res.mat).toBe(SIM.cap(S).mat);
});

test('the dispatcher prefers what the priority asks for; the same game whatever the step', () => {
  const { SIM } = load();
  const S = quiet(SIM, 4),
    h = S.helis[0];
  S.board = [
    { id: 901, kind: 'cash', min: 10, fuel: 5, chance: 0.95, reward: { money: 400 }, exp: 1e9 },
    { id: 902, kind: 'supply', min: 10, fuel: 5, chance: 0.95, reward: { mat: 40 }, exp: 1e9 },
    { id: 903, kind: 'recruit', min: 10, fuel: 5, chance: 0.95, reward: { people: 2, money: 50 }, exp: 1e9 }
  ];
  const pickFor = p => {
    const T = JSON.parse(JSON.stringify(S));
    SIM.setPrio(T, p);
    T.ops.auto = true;
    T.res.fuel = 100;
    T.res.mat = 60;
    const ev = SIM.tick(T, 5);
    return ev.find(e => e.type === 'launch').kind;
  };
  expect(pickFor('money')).toBe('cash');
  expect(pickFor('mat')).toBe('supply');
  expect(pickFor('people')).toBe('recruit');
  expect(SIM.setPrio(S, 'nonsense').ok).toBe(false);
  const run = step => {
    const G = SIM.create(T0, 21);
    for (let t = 0; t < 5400; t += step) SIM.tick(G, step);
    return G;
  };
  const a = run(1),
    b = run(60),
    c = run(5400);
  expect(b.ops.flown).toBe(a.ops.flown);
  expect(c.ops.flown).toBe(a.ops.flown);
  expect(a.ops.flown).toBeGreaterThan(3);
  expect(b.rng).toBe(a.rng);
  expect(c.rng).toBe(a.rng);
  expect(b.res.money).toBeCloseTo(a.res.money, 3);
  expect(c.res.money).toBeCloseTo(a.res.money, 3);
  expect(JSON.stringify(c.helis)).toBe(JSON.stringify(a.helis).replace(/"t":[\d.e-]+/g, m => m));
});

test('a save from before the helicopters is migrated: a fleet, a board, the crew', () => {
  const { SIM, SAVE, SIM_V } = load(),
    st = new Store();
  SAVE.use(st);
  const old = {
    v: 1,
    created: T0,
    lastSeen: T0,
    t: 5000,
    rng: 77,
    prog: 'long',
    res: { money: 900, oil: 10, fuel: 3, mat: 60 },
    sell: { oil: 0.1, fuel: 0.5 },
    cells: [
      { i: 0, j: 0, key: 'command', lvl: 2, job: null },
      { i: 1, j: 0, key: 'helipad', lvl: 2, job: null },
      { i: 0, j: 1, key: 'rig', lvl: 0, job: { to: 1, left: 50, total: 200 } }
    ],
    stats: { earned: 0, spent: 5000, sold: { oil: 0, fuel: 0 }, built: 2, played: 5000, offline: 0 },
    ext: {}
  };
  expect(SIM.valid(old)).toBe(true);
  SAVE.write(old, T0);
  SAVE.use(st);
  const r = SAVE.load(T0 + 1000, SIM.valid);
  expect(r.migrated).toBe(true);
  expect(r.state.v).toBe(SIM_V);
  expect(SIM.valid(r.state)).toBe(true);
  expect(
    r.state.helis.map(h => h.type),
    "the command platform's own; the rest is bought"
  ).toEqual(['light']);
  expect(r.state.board.length).toBe(4);
  expect(r.state.res.money).toBe(900);
  expect(r.state.prog).toBe('long');
  expect(SAVE.snapshots().filter(s => s.kind === 'm').length, 'the old save is kept as a snapshot').toBe(1);
  expect(SIM.tick(r.state, 100).some(e => e.type === 'built')).toBe(true);
});

test('the people: four to start with, names from the seed, a newcomer goes where the base is short', () => {
  const { SIM, DEPTS, GRADES } = load(),
    S = quiet(SIM, 9),
    T = quiet(SIM, 9),
    U = SIM.create(T0 + 5, 9);
  expect(S.staff.map(p => [p.id, p.d, p.g])).toEqual([
    [1, 0, 1],
    [2, 1, 2],
    [3, 2, 1],
    [4, 3, 1]
  ]);
  expect(S.people).toEqual({ n: 4, reserve: 0 });
  const names = S.staff.map(p => SIM.person(p));
  for (const n of names) {
    expect(n.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(n.call).toMatch(/^[A-Z][a-z]+$/);
  }
  expect(
    T.staff.map(p => SIM.person(p).name),
    'the same game, the same people'
  ).toEqual(names.map(n => n.name));
  expect(
    U.staff.map(p => SIM.person(p).name),
    'another game, other people'
  ).not.toEqual(names.map(n => n.name));
  expect(S.staff[0].at).toBe(Math.floor(T0 / 86400000));
  expect(DEPTS.map((d, i) => SIM.deptLevel(S, i))).toEqual([1, 1, 1, 1, 0, 0]);
  expect(SIM.rates(S).oil, 'level 1 is the baseline').toBe(10);
  expect(SIM.speed(S)).toBe(1);
  // hiring: the room, the reserve, the event
  const rng = S.rng,
    ev = [];
  expect(SIM.hire(S, 5, ev).length).toBe(2);
  expect(S.people).toEqual({ n: 6, reserve: 3 });
  expect(ev[0]).toEqual({ type: 'hired', ids: [5, 6] });
  expect(S.rng, 'people draw from their own stream').toBe(rng);
  expect(
    S.staff
      .slice(4)
      .map(p => p.d)
      .every(d => d === 4 || d === 5 || d === S.staff.find(q => q.d === d).d)
  ).toBe(true);
  expect(
    new Set(S.staff.map(p => p.d)).size,
    'the empty departments are filled first, but for an aptitude'
  ).toBeGreaterThanOrEqual(5);
  // a base of rigs draws people to Extraction
  const R = quiet(SIM, 9);
  rich(R);
  SIM.build(R, 1, 0, 'quarters');
  SIM.build(R, -1, 0, 'rig');
  SIM.build(R, 0, 1, 'rig');
  SIM.build(R, 0, -1, 'rig');
  finish(SIM, R);
  SIM.hire(R, 12);
  const n = DEPTS.map((d, i) => R.staff.filter(p => p.d === i).length);
  expect(n[0]).toBeGreaterThan(n[1]);
  expect(n[0]).toBeGreaterThan(n[5]);
  expect(Math.min(...n)).toBeGreaterThanOrEqual(1);
  expect(
    R.staff.every(p => p.g >= 1 && p.g <= 4),
    'nobody is hired a Master'
  ).toBe(true);
  expect(GRADES.length).toBe(5);
});

test('departments: the level is the root of the grades, each level over the first pays, a third module level needs level 3', () => {
  const { SIM, DEPT_I } = load(),
    S = quiet(SIM, 12);
  rich(S);
  const put = (d, g, n) => {
    for (let k = 0; k < n; k++) SIM.enlist(S, DEPT_I[d], g);
  };
  put('ext', 4, 2);
  expect(SIM.deptPts(S, 0)).toBe(9);
  expect(SIM.deptLevel(S, 'ext')).toBe(3);
  expect(SIM.rates(S).oil).toBeCloseTo(10 * 1.1, 9);
  put('eng', 5, 3);
  expect(SIM.deptLevel(S, 'eng')).toBe(4);
  expect(SIM.speed(S)).toBeCloseTo(1.12, 9);
  const h = S.helis[0],
    c = { id: 1, kind: 'supply', min: 10, fuel: 16, chance: 0.9, reward: { mat: 30 } },
    esc = { id: 2, kind: 'combat', min: 10, fuel: 16, chance: 0.8, reward: { money: 1000 } };
  const t0 = SIM.sortie(S, { type: 'medium' }, c);
  put('avi', 5, 3);
  put('int', 5, 3);
  put('sec', 5, 5);
  const t1 = SIM.sortie(S, { type: 'medium' }, c);
  expect(SIM.deptLevel(S, 'avi')).toBe(4);
  expect(t1.time).toBe(Math.ceil(600 / 1.12));
  expect(t1.chance).toBeCloseTo(0.93, 9);
  expect(t1.reward).toEqual(t0.reward);
  expect(t1.fuel).toBe(t0.fuel);
  expect(SIM.sortie(S, { type: 'attack' }, esc).reward.money).toBe(Math.round(1000 * 0.5 * (1 + 0.06 * 4)));
  for (let k = 0; k < 40; k++) SIM.enlist(S, 5, 5);
  {
    const lv = n => {
      const T = quiet(SIM, 5);
      T.staff = [];
      for (let k = 0; k < n; k++) SIM.enlist(T, 5, 5);
      return [SIM.deptLevel(T, 'sec'), SIM.deptMul(T, 'sec')];
    };
    // the root to ten, then a level every ten points, a hundred at most; a level past ten pays a quarter
    expect([lv(19)[0], lv(20)[0], lv(21)[0], lv(22)[0], lv(24)[0], lv(199)[0], lv(200)[0], lv(400)[0]]).toEqual([
      9, 10, 10, 11, 12, 99, 100, 100
    ]);
    expect(lv(20)[1]).toBeCloseTo(1 + 0.06 * 9, 9);
    expect(lv(22)[1]).toBeCloseTo(1 + 0.06 * 9.25, 9);
    expect(lv(200)[1]).toBeCloseTo(1 + 0.06 * 31.5, 9);
    expect([SIM.deptNext(3), SIM.deptNext(9), SIM.deptNext(10), SIM.deptNext(99)]).toEqual([16, 100, 110, 1000]);
  }
  // the gate, under the difficulty
  SIM.build(S, 1, 0, 'medbay');
  expect(SIM.canBuild(S, 1, 0, 'medbay').why).toBe('need');
  SIM.build(S, 1, 0, 'quarters');
  finish(SIM, S);
  rich(S);
  SIM.build(S, 0, 1, 'medbay');
  finish(SIM, S);
  rich(S);
  SIM.upgrade(S, 0, 1);
  finish(SIM, S);
  rich(S);
  expect(SIM.canUpgrade(S, 0, 1).miss).toEqual([{ what: 'dept', d: 4, need: 3 }]);
  SIM.setProgression(S, 'marathon');
  expect(SIM.canUpgrade(S, 0, 1).miss[0].need).toBe(5);
  SIM.setProgression(S, 'relaxed');
  expect(SIM.canUpgrade(S, 0, 1).miss[0].need).toBe(3);
  put('med', 5, 2);
  expect(SIM.canUpgrade(S, 0, 1).ok).toBe(true);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
});

test('a sortie takes a crew from Aviation; a failed one puts them in the medbay until they mend; jobs and flights teach', () => {
  const { SIM, WOUND, CREW } = load(),
    S = quiet(SIM, 5),
    h = S.helis[0],
    pick = () => S.board.find(c => SIM.fits(h, c));
  S.res.fuel = 1e6;
  const ev = [];
  SIM.dispatch(S, h.id, pick().id, ev);
  expect(h.crew).toEqual([2]);
  expect(ev[0].crew).toEqual([2]);
  expect(SIM.status(S, S.staff[1])).toBe('contract');
  expect(SIM.status(S, S.staff[0])).toBe('duty');
  expect(CREW.light).toBe(1);
  h.c.ok = false;
  let e2 = SIM.tick(S, h.c.time + 25);
  expect(e2.map(e => e.type)).toEqual(['landed', 'unloaded', 'wounded']);
  expect(e2[2].ids).toEqual([2]);
  expect(S.staff[1].w).toBe(WOUND - 5);
  expect(SIM.status(S, S.staff[1])).toBe('medbay');
  expect(h.crew).toEqual([]);
  expect(SIM.deptLevel(S, 'avi'), 'the wounded do not count').toBe(0);
  SIM.tick(S, 300);
  S.res.fuel = 1e6;
  SIM.dispatch(S, h.id, pick().id);
  expect(h.crew, 'nobody fit to fly: hired hands take it').toEqual([]);
  h.c.ok = true;
  e2 = SIM.tick(S, WOUND - 300);
  expect(e2.filter(e => e.type === 'recovered').map(e => e.id)).toEqual([2]);
  expect(S.staff[1].w).toBeUndefined();
  expect(SIM.deptLevel(S, 'avi')).toBe(1);
  // a medbay and Medical mend faster; the difficulty stretches it
  const M = quiet(SIM, 5);
  rich(M);
  SIM.build(M, 1, 0, 'quarters');
  finish(SIM, M);
  rich(M);
  SIM.build(M, 0, 1, 'medbay');
  finish(SIM, M);
  M.helis[0].crew = [2];
  SIM.crewBack(M, M.helis[0], false, []);
  expect(M.staff[1].w).toBe(WOUND / 1.5);
  SIM.setProgression(M, 'marathon');
  M.helis[0].crew = [1];
  SIM.crewBack(M, M.helis[0], false, []);
  expect(M.staff[0].w).toBe((WOUND * 4) / 1.5);
  // what is built teaches one of its department; many good flights make a pilot a grade up
  const B = quiet(SIM, 6),
    eb = [];
  for (let k = 0; k < 60; k++) SIM.staffJob(B, 'rig', eb);
  expect(eb.filter(e => e.type === 'promoted').length, 'now and then, up to Master').toBe(4);
  expect(eb[0]).toEqual({ type: 'promoted', id: 1, g: 2 });
  expect(B.staff.map(p => p.g)).toEqual([5, 2, 1, 1]);
  const F = quiet(SIM, 6);
  let up = 0;
  for (let k = 0; k < 200; k++) {
    F.helis[0].crew = [2];
    const e = [];
    SIM.crewBack(F, F.helis[0], true, e);
    up += e.filter(x => x.type === 'promoted').length;
  }
  expect(up, 'up to Master and no further').toBe(3);
  expect(F.staff[1].g).toBe(5);
});

test('with people the game is still the same whatever the step; a save from before them is migrated', () => {
  const { SIM, SAVE, SIM_V } = load();
  const run = step => {
    const G = SIM.create(T0, 33);
    G.ops.prio = 'people';
    for (let t = 0; t < 7200; t += step) SIM.tick(G, step);
    return G;
  };
  const a = run(1),
    b = run(60),
    c = run(7200);
  expect(a.staff.length + a.people.reserve).toBeGreaterThan(4);
  expect(JSON.stringify(b.staff)).toBe(JSON.stringify(a.staff));
  expect(JSON.stringify(c.staff)).toBe(JSON.stringify(a.staff));
  expect(b.hr).toEqual(a.hr);
  expect(c.people).toEqual(a.people);
  expect(c.rng).toBe(a.rng);
  // a version 2 save: a count of people and nothing else
  const st = new Store();
  SAVE.use(st);
  const old = JSON.parse(JSON.stringify(SIM.create(T0, 4)));
  old.v = 2;
  delete old.staff;
  delete old.hr;
  old.helis.forEach(h => delete h.crew);
  old.people = { n: 7, reserve: 2 };
  expect(SIM.valid(old)).toBe(true);
  SAVE.write(old, T0);
  SAVE.use(st);
  const r = SAVE.load(T0 + 1000, SIM.valid);
  expect(r.migrated).toBe(true);
  expect(r.state.v).toBe(SIM_V);
  expect(SIM_V).toBe(8);
  expect(r.state.saga.step).toBe(0);
  expect(r.state.frame).toEqual({ home: false });
  expect(r.state.look).toEqual({ base: 'stock', heli: 'stock', camo: 'none', camoH: 'none', frame: 'stock', got: [] });
  expect(r.state.raid.mode).toBe('losses');
  expect(r.state.auto).toEqual({ mode: 'assist', doc: 'balanced' });
  expect(SIM.valid(r.state)).toBe(true);
  expect(r.state.staff.length).toBe(7);
  expect(r.state.people).toEqual({ n: 7, reserve: 2 });
  expect(r.state.helis[0].crew).toEqual([]);
  expect(new Set(r.state.staff.map(p => p.id)).size).toBe(7);
  const bad = JSON.parse(JSON.stringify(r.state));
  bad.staff[0].d = 9;
  expect(SIM.valid(bad)).toBe(false);
  expect(SIM.tick(r.state, 600).length).toBeGreaterThan(0);
});

test('autopilot: off, assist, full — the XO builds a base by its doctrine, only with what the player could, never while away', () => {
  const { SIM, PILOTS, DOCTRINES, XO_BEAT } = load(),
    S = SIM.create(T0, 17);
  expect(S.auto).toEqual({ mode: 'assist', doc: 'balanced' });
  expect(PILOTS).toEqual(['off', 'assist', 'full']);
  expect(SIM.setPilot(S, 'off').ok).toBe(true);
  expect(S.ops.auto, 'off: no dispatcher either').toBe(false);
  expect(SIM.tick(S, 600).filter(e => e.type === 'launch' || e.type === 'ordered')).toEqual([]);
  expect(SIM.setPilot(S, 'nonsense').ok).toBe(false);
  expect(SIM.setDoctrine(S, 'nonsense').ok).toBe(false);
  SIM.setPilot(S, 'assist');
  expect(S.ops.auto).toBe(true);
  const ev = SIM.tick(S, 3600);
  expect(ev.some(e => e.type === 'launch')).toBe(true);
  expect(
    ev.some(e => e.type === 'ordered'),
    'assist builds nothing'
  ).toBe(false);
  expect(S.cells.length).toBe(1);
  // full: a base grows by itself
  const run = (doc, hours, step) => {
    const G = SIM.create(T0, 17);
    SIM.setPilot(G, 'full');
    SIM.setDoctrine(G, doc);
    let lo = 0,
      jobs = 0;
    const all = [];
    for (let t = 0; t < hours * 3600; t += step) {
      all.push(...SIM.tick(G, step));
      lo = Math.min(lo, G.res.money, G.res.mat);
      jobs = Math.max(jobs, G.cells.filter(c => c.job).length);
    }
    return { G, lo, jobs, all };
  };
  const a = run('balanced', 10, 60);
  expect(a.G.cells.length, 'platforms after ten hours').toBeGreaterThanOrEqual(5);
  expect(a.lo, 'never in debt').toBeGreaterThanOrEqual(0);
  expect(a.jobs).toBeLessThanOrEqual(2);
  const ord = a.all.filter(e => e.type === 'ordered');
  expect(ord.length).toBeGreaterThanOrEqual(a.G.cells.length - 1);
  expect(ord[0]).toEqual({ type: 'ordered', act: 'build', key: 'rig', i: -1, j: 0, lvl: 1 });
  expect(
    a.G.cells.every(c => c.key !== 'refinery' || a.G.cells.some(x => x.key === 'rig')),
    'requirements kept'
  ).toBe(true);
  expect(SIM.valid(JSON.parse(JSON.stringify(a.G)))).toBe(true);
  // the same whatever the step
  const b = run('balanced', 10, 1800);
  expect(b.G.cells.map(c => [c.i, c.j, c.key, c.lvl])).toEqual(a.G.cells.map(c => [c.i, c.j, c.key, c.lvl]));
  expect(b.G.rng).toBe(a.G.rng);
  // doctrines pull different ways
  const n = (R, k) => R.G.cells.filter(c => c.key === k).reduce((s, c) => s + Math.max(c.lvl, 1), 0),
    eco = run('economy', 24, 300),
    avi = run('aviation', 24, 300),
    def = run('defence', 24, 300);
  expect(n(eco, 'rig')).toBeGreaterThanOrEqual(n(avi, 'rig'));
  expect(n(avi, 'helipad')).toBeGreaterThanOrEqual(n(eco, 'helipad'));
  expect(n(def, 'defence')).toBeGreaterThanOrEqual(n(eco, 'defence'));
  expect(n(avi, 'helipad') + n(def, 'defence')).toBeGreaterThan(n(eco, 'helipad') + n(eco, 'defence'));
  expect(Object.keys(DOCTRINES)).toEqual(['balanced', 'economy', 'aviation', 'defence']);
  expect(XO_BEAT % 5).toBe(0);
  // time away: nothing is ordered
  const W = SIM.create(T0, 17);
  SIM.setPilot(W, 'full');
  W.res.money = 1e6;
  W.res.mat = 100;
  const away = SIM.resume(W, T0 + 6 * 3600e3);
  expect(away.events.filter(e => e.type === 'ordered')).toEqual([]);
  expect(W.cells.length).toBe(1);
  expect(SIM.tick(W, 30).filter(e => e.type === 'ordered').length, 'back at the screen it orders at once').toBe(1);
});

test('a base can go on growing: eighty platforms, the first dozen dearer steeply, the rest gently', () => {
  const { SIM, DEFS, BASE } = load(),
    S = quiet(SIM, 1);
  expect(DEFS.command.limit).toEqual([8, 24, 80]);
  const at = n => {
    S.cells.length = 1;
    for (let k = 1; k < n; k++) S.cells.push({ i: k, j: 0, key: 'rig', lvl: 1, job: null });
    return SIM.cost(S, 'rig', 1, true);
  };
  const c = [1, 2, 6, 12, 13, 24, 40, 80].map(n => at(n));
  expect(c[0]).toEqual({ money: 500, mat: 40 });
  expect(c[1].money - 250).toBe(450);
  expect((c[3].money - 250) / (c[2].money - 250)).toBeCloseTo(Math.pow(1.8, 6), -1);
  expect((c[4].money - 250) / (c[3].money - 250), 'past the twelfth: a quarter more each').toBeCloseTo(1.25, 2);
  expect(c[5].money).toBeLessThan(5e6);
  expect(c[6].money).toBeGreaterThan(c[5].money * 10);
  expect(c[7].money).toBeGreaterThan(1e9);
  expect(c[7].mat, 'materials stay within what a few stores hold').toBeLessThan(4 * 2400);
  expect(BASE.early).toBe(12);
  // dearer and slower at levels two and three than at one, by more than the output grows
  for (const k in DEFS) {
    const d = DEFS[k];
    if (d.unique) continue;
    expect(d.money[1] / d.money[0], k).toBeGreaterThan(6);
    expect(d.money[2] / d.money[1], k).toBeGreaterThan(5);
    expect(d.time[2], k).toBeGreaterThan(d.time[1] * 4);
  }
});

test("raids: a wave is held or gets through; losses stay within the day's budget and never touch the command platform", () => {
  const { SIM, RAID_DAY, RAID_SHARE, RAID_MODES, DEFS } = load(),
    S = quiet(SIM, 3);
  expect(S.raid).toMatchObject({ mode: 'losses', log: [], waves: 0, alert: false });
  expect(RAID_MODES).toEqual(['off', 'cosmetic', 'losses']);
  expect(SIM.defence(S), 'a new base has its own gun and a patrol boat').toBeCloseTo(DEFS.command.guard0[0], 9);
  expect(SIM.repelChance(S)).toBeCloseTo(0.25 + (0.72 * 0.6) / 1.6, 9);
  // a base worth hitting
  rich(S);
  for (const [i, j, k] of [
    [1, 0, 'rig'],
    [-1, 0, 'rig'],
    [0, 1, 'storage'],
    [0, -1, 'helipad'],
    [1, 1, 'quarters']
  ])
    SIM.build(S, i, j, k);
  finish(SIM, S);
  rich(S);
  for (const c of S.cells)
    if (c.key !== 'command') {
      SIM.upgrade(S, c.i, c.j);
    }
  finish(SIM, S);
  rich(S);
  const worth = SIM.worth(S),
    now = T0 + 5 * 3600e3;
  // off: nothing comes; cosmetic: waves, nothing lost
  SIM.setRaids(S, 'off');
  expect(SIM.raidWave(S, now).ok).toBe(false);
  expect(SIM.raidAlert(S, true) && S.raid.alert).toBe(false);
  SIM.setRaids(S, 'cosmetic');
  let held = 0;
  for (let k = 0; k < 60; k++) {
    const r = SIM.raidWave(S, now, []);
    expect(r.ok).toBe(true);
    expect(r.loss == null).toBe(true);
    expect(r.n).toBeGreaterThanOrEqual(2);
    expect(r.n).toBeLessThanOrEqual(8);
    if (r.repelled) held++;
  }
  expect(held).toBeGreaterThan(5);
  expect(held).toBeLessThan(35);
  expect(S.cells.some(c => c.down)).toBe(false);
  expect(S.raid.log).toEqual([]);
  // held waves pay salvage, more on a streak
  const m0 = S.res.money;
  S.raid.streak = 0;
  let r;
  do {
    r = SIM.raidWave(S, now, []);
  } while (!r.repelled);
  expect(r.salvage.money).toBeGreaterThan(30);
  expect(S.res.money - m0).toBe(r.salvage.money);
  expect(S.raid.streak).toBe(1);
  // losses: a hundred waves in one day lose two things at most, worth 5 % of the base at most, never the command platform
  SIM.setRaids(S, 'losses');
  const lost = [],
    ev = [];
  for (let k = 0; k < 100; k++) {
    const w = SIM.raidWave(S, now + k * 60e3, ev);
    if (w.loss) lost.push(w.loss);
  }
  expect(lost.length).toBe(2);
  expect(S.raid.log.length).toBe(2);
  expect(S.raid.log.reduce((s, e) => s + e.v, 0)).toBeLessThanOrEqual(worth * RAID_SHARE + 1e-6);
  expect(SIM.at(S, 0, 0).down).toBeUndefined();
  expect(S.res.money).toBeGreaterThanOrEqual(0);
  expect(ev.filter(e => e.type === 'breach' && e.loss).length).toBe(2);
  expect(
    ev.some(e => e.type === 'breach' && !e.loss),
    'past the budget a breach harms nothing'
  ).toBe(true);
  expect(SIM.raidBudget(S, now + 100 * 60e3).left).toBe(0);
  // a day on the budget is back; a clock set back does not bring it sooner
  expect(SIM.raidBudget(S, now - 3 * RAID_DAY).left).toBe(0);
  expect(SIM.raidBudget(S, now + RAID_DAY + 101 * 60e3).left).toBe(2);
  // the limit is the progression's: a relaxed game loses one a day at most
  SIM.setProgression(S, 'relaxed');
  S.raid.log = [{ t: now + 3 * RAID_DAY, v: 0 }];
  expect(SIM.raidBudget(S, now + 3 * RAID_DAY).left).toBe(0);
  for (let k = 0; k < 40; k++) expect(SIM.raidWave(S, now + 3 * RAID_DAY, []).loss == null).toBe(true);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
  // defences and Security hold more
  const D = quiet(SIM, 3);
  rich(D);
  for (const [i, j, k] of [
    [1, 0, 'rig'],
    [-1, 0, 'rig'],
    [0, 1, 'rig'],
    [0, -1, 'rig'],
    [1, 1, 'rig']
  ])
    SIM.build(D, i, j, k);
  finish(SIM, D);
  rich(D);
  SIM.upgrade(D, 0, 0);
  finish(SIM, D);
  rich(D);
  const p0 = SIM.repelChance(D);
  SIM.build(D, -1, 1, 'defence');
  finish(SIM, D);
  const p1 = SIM.repelChance(D);
  for (let k = 0; k < 9; k++) SIM.enlist(D, 5, 4);
  expect(p1).toBeGreaterThan(p0 + 0.05);
  expect(SIM.repelChance(D)).toBeGreaterThan(p1);
  expect(SIM.repelChance(D)).toBeLessThanOrEqual(0.97);
});

test('a module knocked out gives nothing until it is repaired; a hit helicopter mends; the sirens hold new sorties', () => {
  const { SIM, HELI_PRICE } = load(),
    S = quiet(SIM, 6);
  rich(S);
  SIM.build(S, 1, 0, 'rig');
  SIM.build(S, 0, 1, 'storage');
  finish(SIM, S);
  const oil = SIM.rates(S).oil,
    cap = SIM.cap(S).oil,
    rig = SIM.at(S, 1, 0);
  expect(SIM.canRepair(S, 1, 0).ok).toBe(false);
  rig.down = true;
  expect(SIM.rates(S).oil).toBe(oil - 30);
  expect(SIM.canUpgrade(S, 1, 0).why).toBe('down');
  expect(SIM.cap(S).oil).toBe(cap);
  const c = SIM.repairCost(S, rig);
  expect(c).toEqual({ money: 38, mat: 5, time: 60 });
  S.res.money = 10;
  expect(SIM.canRepair(S, 1, 0).why).toBe('cost');
  S.res.money = 100;
  S.res.mat = 50;
  const spent = S.stats.spent;
  expect(SIM.repair(S, 1, 0).ok).toBe(true);
  expect(S.res.money).toBe(62);
  expect(S.stats.spent, "a repair adds nothing to the base's worth").toBe(spent);
  expect(SIM.canRepair(S, 1, 0).why).toBe('busy');
  expect(SIM.rates(S).oil, 'still out while it is mended').toBe(oil - 30);
  const ev = SIM.tick(S, 61);
  expect(ev.map(e => e.type)).toEqual(['repaired']);
  expect(rig.down).toBeUndefined();
  expect(rig.lvl).toBe(1);
  expect(SIM.rates(S).oil).toBe(oil);
  expect(S.stats.built, 'a repair is not a build').toBe(3);
  // damage control: assist repairs by itself when it can pay, off does not; the difficulty scales the repair
  rig.down = true;
  S.res.money = 1000;
  S.res.mat = 100;
  const e2 = SIM.tick(S, 30);
  expect(e2.find(e => e.type === 'ordered')).toMatchObject({ act: 'repair', key: 'rig' });
  SIM.tick(S, 200);
  expect(rig.down).toBeUndefined();
  rig.down = true;
  SIM.setPilot(S, 'off');
  SIM.tick(S, 120);
  expect(rig.down).toBe(true);
  expect(rig.job).toBe(null);
  SIM.setProgression(S, 'marathon');
  expect(SIM.repairCost(S, rig)).toEqual({ money: 94, mat: 13, time: 240 });
  // a helicopter hit on its pad: paid for with what there is, long in repair, then as before
  const H = quiet(SIM, 6);
  rich(H);
  SIM.build(H, 1, 0, 'rig');
  finish(SIM, H);
  H.cells[1].down = true;
  H.res.money = 100;
  H.stats.spent = 1e5; // the only module is down already: the helicopter it is
  const l = SIM.raidLoss(H, T0, []);
  expect(l).toMatchObject({ type: 'heli', heli: 'light', paid: 100 });
  expect(H.res.money).toBe(0);
  const h = H.helis[0];
  expect([h.st, h.hit]).toEqual(['repair', true]);
  expect(h.t).toBe(1440);
  expect(HELI_PRICE.light).toBe(300);
  SIM.tick(H, 1445);
  expect([h.st, h.hit]).toEqual(['ready', undefined]);
  // coming back clears the alert
  const A = SIM.create(T0, 6);
  SIM.raidAlert(A, true);
  SIM.resume(A, T0 + 3600e3);
  expect(A.raid.alert).toBe(false);
});

test('the Materials store: from Command 3, any number, materials only; one standing lets materials be sold over the stock kept (100 % unless set)', () => {
  const L = load(),
    { SIM, DEFS, MAT_SELL, MAT_STEPS, PRICE } = L,
    S = quiet(SIM, 21);
  wreckOnly(L.CHAINS);
  expect(SIM.canBuild(S, 1, 0, 'matstore').miss).toEqual([{ what: 'command', need: 3 }]);
  expect(DEFS.matstore.max).toBe(undefined);
  expect(DEFS.matstore.cap.map(c => [c.oil, c.fuel, c.mat])).toEqual([
    [0, 0, 1500],
    [0, 0, 4500],
    [0, 0, 12000]
  ]);
  expect(DEFS.matstore.cap[2].mat).toBeGreaterThan(DEFS.storage.cap[2].mat * 4);
  // without one: a full store takes no more, nothing is sold, the mark cannot be set
  const c0 = SIM.cap(S).mat;
  S.res.mat = c0;
  const m0 = S.res.money;
  expect(SIM.matSold(S)).toBe(false);
  expect(SIM.matKeep(S)).toBe(1);
  expect(SIM.setSell(S, 'mat', 0.5).ok).toBe(false);
  S.res.oil = 0;
  S.res.fuel = 0;
  SIM.produce(S, 0);
  expect(S.res.mat).toBe(c0);
  expect(S.res.money).toBe(m0);
  // two of them stand: the room of both, oil and fuel as before
  const cap0 = SIM.cap(S);
  S.cells.push({ i: 1, j: 0, key: 'matstore', lvl: 1, job: null }, { i: -1, j: 0, key: 'matstore', lvl: 2, job: null });
  expect(SIM.cap(S)).toEqual({ oil: cap0.oil, fuel: cap0.fuel, mat: cap0.mat + 1500 + 4500 });
  expect(SIM.matSold(S)).toBe(true);
  expect(SIM.flow(S).mat.on).toBe(true);
  // 100 %: only what the store has no room for is sold, at half the market price
  expect(MAT_SELL).toBe(PRICE.mat / 2);
  const cap = SIM.cap(S).mat;
  S.res.mat = cap - 10;
  S.res.oil = 0;
  S.res.fuel = 0;
  let m1 = S.res.money,
    e1 = S.stats.earned;
  S.res.mat += 50;
  SIM.produce(S, 0);
  expect(S.res.mat).toBe(cap);
  expect(S.res.money - m1).toBeCloseTo(40 * MAT_SELL, 6);
  expect(S.stats.sold.mat).toBeCloseTo(40, 6);
  expect(S.stats.earned - e1).toBeCloseTo(40 * MAT_SELL, 6);
  // a mark set: the stock comes down to it, the market sells no more than up to it
  expect(SIM.setSell(S, 'mat', 0.5).ok).toBe(true);
  expect(SIM.matKeep(S)).toBe(0.5);
  m1 = S.res.money;
  SIM.produce(S, 0);
  expect(S.res.mat).toBe(cap / 2);
  expect(S.res.money - m1).toBeCloseTo((cap / 2) * MAT_SELL, 6);
  expect(SIM.buy(S, 10).why).toBe('full');
  S.res.mat -= 100;
  S.res.money = 1e6;
  expect(SIM.buy(S, 500).n).toBe(100);
  expect(MAT_STEPS[0]).toBeGreaterThan(0);
  expect(MAT_STEPS[MAT_STEPS.length - 1]).toBe(1);
  // the stores gone: nothing is sold any more, whatever the mark was
  S.cells = S.cells.filter(c => c.key !== 'matstore');
  expect(SIM.matSold(S)).toBe(false);
  expect(SIM.matKeep(S)).toBe(1);
});

test('under a raid flights flights are 25 % faster and may be hit, within the same daily budget; the attack helicopter stays', () => {
  const L0 = load(),
    { SIM, RAID_RUSH, RAID_FLAK } = L0,
    S = quiet(SIM, 14),
    h = S.helis[0];
  wreckOnly(L0.CHAINS);
  const c = { id: 1, kind: 'supply', min: 10, fuel: 16, chance: 0.9, reward: { mat: 30 } };
  const t0 = SIM.sortie(S, { type: 'medium' }, c);
  SIM.raidAlert(S, true);
  const t1 = SIM.sortie(S, { type: 'medium' }, c);
  expect(RAID_RUSH).toBe(0.75);
  expect(t1.time).toBe(450);
  expect(t0.time).toBe(600);
  expect(t1.reward).toEqual(t0.reward);
  expect(t1.fuel).toBe(t0.fuel);
  expect(SIM.canDispatch(S, 99, 1).why).toBe('unknown');
  S.helis.push({ id: 77, type: 'attack', i: 0, j: 0, slot: 5, st: 'ready', t: 0, c: null });
  S.board.push({ id: 900, kind: 'cash', min: 5, fuel: 1, chance: 0.9, reward: { money: 10 }, exp: 1e12 });
  expect(SIM.canDispatch(S, 77, 900).why, 'it stays to defend').toBe('alert');
  SIM.raidAlert(S, false);
  expect(SIM.canDispatch(S, 77, 900).ok).toBe(true);
  S.helis.pop();
  // many flights through raids on one day: two are hit at most (the budget), each fails, lands damaged and hurts its crew
  S.stats.spent = 2e5;
  S.res.fuel = 1e9;
  let flak = 0,
    flights = 0;
  const all = [];
  for (let k = 0; k < 300; k++) {
    SIM.raidAlert(S, true);
    const b = S.board.find(x => SIM.fits(h, x)),
      ev = [];
    const r = SIM.dispatch(S, h.id, b.id, ev);
    expect(r.ok).toBe(true);
    flights++;
    const fl = ev.some(e => e.type === 'flak');
    expect(h.c.rush).toBe(true);
    if (fl) {
      flak++;
      expect(h.c.ok).toBe(false);
      expect(h.c.flak).toBe(true);
    }
    SIM.raidAlert(S, false);
    all.push(...SIM.tick(S, h.c.time + 21));
    expect(h.hit, 'damaged on its pad only when it was hit').toBe(fl ? true : undefined);
    if (fl) expect(h.st).toBe('repair');
    S.staff.forEach(p => {
      delete p.w;
    });
    h.st = 'ready';
    h.t = 0;
    delete h.hit;
  }
  expect(flak).toBe(2);
  expect(S.raid.log.length).toBe(2);
  expect(all.filter(e => e.type === 'wounded').length).toBeGreaterThanOrEqual(2);
  expect(RAID_FLAK).toBeLessThanOrEqual(0.3);
  // coming home during a raid is a risk too; none of it in the mode for show, none with no budget
  const B = quiet(SIM, 15);
  B.stats.spent = 2e5;
  B.res.fuel = 1e9;
  let hit = 0;
  for (let k = 0; k < 200 && hit === 0; k++) {
    const x = B.helis[0];
    SIM.dispatch(B, x.id, B.board.find(q => SIM.fits(x, q)).id);
    x.c.ok = true;
    SIM.tick(B, x.c.time - 2);
    SIM.raidAlert(B, true);
    const ev = SIM.tick(B, 3);
    SIM.raidAlert(B, false);
    if (ev.some(e => e.type === 'flak')) {
      hit++;
      expect(ev.find(e => e.type === 'landed').ok).toBe(false);
    }
    SIM.tick(B, 30);
    x.st = 'ready';
    x.t = 0;
    delete x.hit;
    B.staff.forEach(p => {
      delete p.w;
    });
  }
  expect(hit).toBe(1);
  for (const mode of ['cosmetic', 'losses']) {
    const C = quiet(SIM, 16);
    C.stats.spent = 2e5;
    C.res.fuel = 1e9;
    SIM.setRaids(C, mode);
    if (mode === 'losses') C.raid.log = [0, 1, 2, 3].map(() => ({ t: C.lastSeen, v: 0 }));
    for (let k = 0; k < 120; k++) {
      const x = C.helis[0];
      SIM.raidAlert(C, true);
      const ev = [];
      SIM.dispatch(C, x.id, C.board.find(q => SIM.fits(x, q)).id, ev);
      expect(ev.some(e => e.type === 'flak')).toBe(false);
      expect(!!x.c.rush, 'quicker only where there is something to lose').toBe(mode === 'losses');
      x.st = 'ready';
      x.c = null;
    }
  }
});

test('the autopilot fills free bays once building is paid for; an old save keeps the helicopters it had', () => {
  const { SIM } = load(),
    G = SIM.create(T0, 17);
  SIM.setPilot(G, 'full');
  SIM.setDoctrine(G, 'aviation');
  for (let t = 0; t < 30 * 3600; t += 300) SIM.tick(G, 300);
  const pads = G.cells.filter(c => (c.key === 'helipad' || c.key === 'hangar') && c.lvl > 0);
  expect(pads.length).toBeGreaterThanOrEqual(1);
  expect(G.helis.length, 'bought by the XO').toBeGreaterThan(1);
  expect(G.helis.length).toBeLessThanOrEqual(SIM.allBays(G));
  expect(G.helis.every(h => SIM.at(G, h.i, h.j) && h.slot < SIM.bays(SIM.at(G, h.i, h.j)))).toBe(true);
  expect(G.res.money).toBeGreaterThanOrEqual(0);
  // a save from before helicopters were bought: a level 3 helipad with its three
  const O = quiet(SIM, 3);
  O.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null });
  delete O.ops.gift;
  O.helis.push(
    { id: 50, type: 'heavy', i: 1, j: 0, slot: 0, st: 'ready', t: 0, c: null },
    { id: 51, type: 'medium', i: 1, j: 0, slot: 1, st: 'ready', t: 0, c: null },
    { id: 52, type: 'attack', i: 1, j: 0, slot: 2, st: 'ready', t: 0, c: null }
  );
  expect(SIM.valid(JSON.parse(JSON.stringify(O)))).toBe(true);
  SIM.fleetSync(O);
  expect(O.helis.length).toBe(4);
  O.res.money = 1e6;
  O.res.mat = 1e5;
  expect(SIM.buyHeli(O, 1, 0, 'light').why).toBe('full');
});

test('looks: free ones at once, the rest at milestones or for money; choosing one that is locked is refused', () => {
  const { SIM, LOOKS, LOOK_SLOTS } = load(),
    S = quiet(SIM, 8);
  expect(S.look).toEqual({ base: 'stock', heli: 'stock', camo: 'none', camoH: 'none', frame: 'stock', got: [] });
  expect(LOOK_SLOTS).toEqual(['base', 'heli', 'camo', 'camoH', 'frame']);
  for (const slot of LOOK_SLOTS) {
    expect(Object.values(LOOKS[slot]).filter(L => L.free).length, slot + ': something free').toBeGreaterThanOrEqual(1);
    for (const id in LOOKS[slot]) {
      const L = LOOKS[slot][id];
      expect(!!L.free + !!L.need + !!L.price + !!L.special, `${slot}.${id}: one way in`).toBe(1);
      expect(L.name.length).toBeGreaterThan(2);
      expect(L.sw.every(Number.isInteger)).toBe(true);
      if (slot.startsWith('camo') && id !== 'none') {
        expect(L.tone.length).toBe(2);
        expect(L.cols, 'a pattern only: no colours of its own').toBeUndefined();
      }
    }
  }
  expect(SIM.lookState(S, 'base', 'slate')).toEqual({ open: true });
  expect(SIM.setLook(S, 'base', 'slate').ok).toBe(true);
  expect(S.look.base).toBe('slate');
  expect(SIM.lookState(S, 'base', 'coral')).toEqual({ open: false, why: 'need', what: 'platforms', need: 12, have: 1 });
  expect(SIM.setLook(S, 'base', 'coral')).toEqual({ ok: false, why: 'locked' });
  expect(SIM.setLook(S, 'base', 'nonsense').why).toBe('unknown');
  expect(SIM.setLook(S, 'nonsense', 'stock').why).toBe('unknown');
  expect(S.look.base).toBe('slate');
  // milestones: platforms, flights, raids, days — under the difficulty
  for (let k = 1; k < 12; k++) S.cells.push({ i: k, j: 0, key: 'rig', lvl: 1, job: null });
  expect(SIM.setLook(S, 'base', 'coral').ok).toBe(true);
  expect(SIM.lookState(S, 'heli', 'sand').open).toBe(true);
  S.cells.push({ i: 0, j: 5, key: 'rig', lvl: 0, job: { to: 1, left: 9, total: 9 } });
  S.cells.length = 9;
  expect(SIM.lookState(S, 'camo', 'sea').open, 'eight standing').toBe(true);
  S.cells.length = 8;
  expect(SIM.lookState(S, 'camo', 'sea').open).toBe(true);
  S.ops.flown = 24;
  expect(SIM.lookState(S, 'heli', 'olive')).toMatchObject({ open: false, need: 25, have: 24 });
  S.ops.flown = 25;
  expect(SIM.lookState(S, 'heli', 'olive').open).toBe(true);
  SIM.setProgression(S, 'marathon');
  expect(SIM.lookState(S, 'heli', 'olive')).toMatchObject({ open: false, need: 38 });
  SIM.setProgression(S, 'standard');
  S.raid.repelled = 10;
  expect(SIM.lookState(S, 'camo', 'dazzle').open).toBe(true);
  expect(SIM.lookState(S, 'camoH', 'dazzle').open).toBe(false);
  S.stats.played = 2 * 86400;
  S.stats.offline = 0.9 * 86400;
  expect(SIM.lookState(S, 'camo', 'weathered')).toMatchObject({ open: false, have: 2 });
  S.stats.offline = 86400;
  expect(SIM.lookState(S, 'camo', 'weathered').open).toBe(true);
  // for money: not into the base's worth, bought once, then free to switch
  S.res.money = 100;
  expect(SIM.lookState(S, 'heli', 'black')).toEqual({ open: false, why: 'price', price: 15000 });
  expect(SIM.buyLook(S, 'heli', 'black')).toEqual({ ok: false, why: 'cost', price: 15000 });
  expect(SIM.buyLook(S, 'base', 'signal').why, 'a milestone cannot be bought').toBe('locked');
  S.res.money = 16000;
  const sp = S.stats.spent;
  expect(SIM.buyLook(S, 'heli', 'black')).toEqual({ ok: true, price: 15000 });
  expect([S.res.money, S.look.heli, S.look.got, S.stats.spent]).toEqual([1000, 'black', ['heli.black'], sp]);
  SIM.setLook(S, 'heli', 'rescue');
  expect(SIM.buyLook(S, 'heli', 'black').ok).toBe(true);
  expect(S.res.money, 'not paid twice').toBe(1000);
  expect(S.look.heli).toBe('black');
  // given outright (a special contract's reward, later)
  expect(SIM.grantLook(S, 'camo', 'tiger').ok).toBe(true);
  SIM.grantLook(S, 'camo', 'tiger');
  expect(S.look.got).toEqual(['heli.black', 'camo.tiger']);
  expect(SIM.setLook(S, 'camo', 'tiger').ok).toBe(true);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
  const bad = JSON.parse(JSON.stringify(S));
  delete bad.look.camo;
  expect(SIM.valid(bad)).toBe(false);
});

test('a platform can be dismantled: a quarter back, never the command platform, one with helicopters, a job, or others hanging on it', () => {
  const { SIM, PRICE, DEMOLISH_BACK } = load(),
    S = quiet(SIM, 3);
  rich(S);
  expect(SIM.canDemolish(S, 0, 0).why).toBe('own');
  expect(SIM.canDemolish(S, 5, 5).why).toBe('empty');
  expect(SIM.build(S, 1, 0, 'rig').ok).toBe(true);
  expect(SIM.canDemolish(S, 1, 0).why, 'still going up').toBe('busy');
  finish(SIM, S);
  expect(SIM.build(S, 2, 0, 'helipad').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.canDemolish(S, 1, 0).why, 'the helipad hangs on it').toBe('cut');
  expect(SIM.buyHeli(S, 2, 0, 'light').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.canDemolish(S, 2, 0).why).toBe('helis');
  expect(SIM.sellHeli(S, S.helis.find(h => h.i === 2).id).ok).toBe(true);
  expect(SIM.upgrade(S, 2, 0).ok).toBe(true);
  finish(SIM, S);
  const cost = [1, 2].map(l => SIM.cost(S, 'helipad', l, false)),
    spent = { money: cost[0].money + cost[1].money, mat: cost[0].mat + cost[1].mat };
  S.res.money = 100;
  S.res.mat = 0;
  const worth = SIM.worth(S),
    n = S.cells.length,
    ev = [];
  const r = SIM.demolish(S, 2, 0, ev);
  expect(r.ok).toBe(true);
  expect(r.back).toEqual({
    money: Math.round(spent.money * DEMOLISH_BACK),
    mat: Math.round(spent.mat * DEMOLISH_BACK)
  });
  expect(S.cells.length).toBe(n - 1);
  expect(SIM.at(S, 2, 0)).toBeFalsy();
  expect(S.res.money).toBe(100 + r.back.money);
  expect(S.res.mat).toBe(Math.min(SIM.cap(S).mat, r.back.mat));
  expect(worth - SIM.worth(S), "all it put into the base's worth, its site too").toBeGreaterThanOrEqual(
    spent.money + spent.mat * PRICE.mat
  );
  expect(ev).toEqual([{ type: 'demolished', i: 2, j: 0, key: 'helipad', money: r.back.money, mat: r.back.mat }]);
  expect(SIM.canDemolish(S, 1, 0).ok, 'nothing hangs on it now').toBe(true);
  expect(SIM.valid(S)).toBe(true);
  // the way out of a base with no room: the site is free again
  rich(S);
  expect(SIM.canBuild(S, 2, 0, 'storage').ok).toBe(true);
});

test('contracts come under many names: each a kind with its own length, pay and terms; some only for a base or a helicopter that is up to them', () => {
  const { SIM, VARIANTS, CONTRACTS, HELI } = load(),
    S = quiet(SIM, 11);
  for (const v in VARIANTS) {
    expect(CONTRACTS[VARIANTS[v].kind], v).toBeTruthy();
    expect(VARIANTS[v].kind, v).not.toBe('special');
    expect(VARIANTS[v].name.length, v).toBeGreaterThan(3);
  }
  expect(new Set(Object.values(VARIANTS).map(v => v.name)).size, 'no two alike').toBe(Object.keys(VARIANTS).length);
  const draw = n => {
    const seen = {};
    for (let k = 0; k < n; k++) {
      const c = SIM.offer(S);
      seen[c.var || c.kind] = c;
      expect(c.min).toBeGreaterThanOrEqual(2);
      expect(c.chance).toBeLessThanOrEqual(0.98);
      expect(
        Object.values(c.reward).every(x => x >= 1),
        JSON.stringify(c)
      ).toBe(true);
      if (c.var) expect(VARIANTS[c.var].kind).toBe(c.kind);
    }
    return seen;
  };
  // a new game: only what requires nothing, and nothing bound to a helicopter it does not have (it has a light one)
  let seen = draw(600);
  const open = Object.keys(VARIANTS).filter(
    v => !VARIANTS[v].need && (!VARIANTS[v].heli || VARIANTS[v].heli.includes('light')) && VARIANTS[v].kind !== 'combat'
  );
  expect(
    Object.keys(seen)
      .filter(k => VARIANTS[k])
      .sort()
  ).toEqual(open.sort());
  for (const k of ['supply', 'cash', 'recruit', 'recon'])
    expect(seen[k], 'the stock contract still comes up: ' + k).toBeTruthy();
  expect(seen.vip.reward.money / seen.vip.min).toBeGreaterThan(seen.courier.reward.money / seen.courier.min);
  // a bound one is flown by its helicopters only
  const light = S.helis[0],
    medium = { type: 'medium' },
    attack = { type: 'attack' };
  expect([
    SIM.fits(light, seen.vip),
    SIM.fits(medium, seen.vip),
    SIM.fits(attack, seen.vip),
    SIM.fits(attack, seen.courier),
    SIM.fits(medium, seen.courier)
  ]).toEqual([true, false, false, true, true]);
  // the base grown: the rest turn up
  S.cells.push(
    { i: 1, j: 0, key: 'comms', lvl: 2, job: null },
    { i: 2, j: 0, key: 'medbay', lvl: 1, job: null },
    { i: 3, j: 0, key: 'dock', lvl: 1, job: null },
    { i: 4, j: 0, key: 'quarters', lvl: 2, job: null },
    { i: 5, j: 0, key: 'refinery', lvl: 1, job: null },
    { i: 6, j: 0, key: 'defence', lvl: 2, job: null },
    { i: 7, j: 0, key: 'workshop', lvl: 1, job: null },
    { i: 8, j: 0, key: 'storage', lvl: 1, job: null },
    { i: 9, j: 0, key: 'rig', lvl: 2, job: null },
    { i: 10, j: 0, key: 'helipad', lvl: 1, job: null }
  );
  for (let d = 0; d < 6; d++) for (let k = 0; k < 8; k++) SIM.enlist(S, d, 5); // every department at level 6
  for (const t of ['medium', 'heavy', 'attack'])
    S.helis.push({ id: S.ops.nextId++, type: t, i: 0, j: 0, slot: 1, st: 'ready', t: 0, c: null, crew: [] });
  seen = draw(3000);
  expect(
    Object.keys(seen)
      .filter(k => VARIANTS[k])
      .sort()
  ).toEqual(Object.keys(VARIANTS).sort());
  // flown like any other: the name goes with it, the reward is its kind's
  rich(S);
  S.res.fuel = 1e6;
  const c = seen.heavylift;
  S.board = [c];
  const heavy = S.helis.find(h => h.type === 'heavy');
  expect(SIM.canDispatch(S, light.id, c.id).why).toBe('type');
  const ev = [];
  expect(SIM.dispatch(S, heavy.id, c.id, ev).ok).toBe(true);
  expect(heavy.c).toMatchObject({ kind: 'supply', var: 'heavylift' });
  expect(heavy.c.reward.mat).toBeGreaterThan(0);
  expect(ev[0]).toMatchObject({ type: 'launch', kind: 'supply', var: 'heavylift' });
});

test("a department's level opens contracts of its own: Extraction field work, Intel surveys, Security patrols and assaults", () => {
  const { SIM, VARIANTS, DEPT_I } = load(),
    S = quiet(SIM, 21);
  S.helis.push(
    { id: S.ops.nextId++, type: 'attack', i: 0, j: 0, slot: 1, st: 'ready', t: 0, c: null, crew: [] },
    { id: S.ops.nextId++, type: 'heavy', i: 0, j: 0, slot: 2, st: 'ready', t: 0, c: null, crew: [] }
  );
  const byDept = k => Object.keys(VARIANTS).filter(v => VARIANTS[v].need && k in VARIANTS[v].need);
  expect(byDept('ext').length).toBeGreaterThanOrEqual(4);
  expect(byDept('int').length).toBeGreaterThanOrEqual(4);
  expect(byDept('sec').length).toBeGreaterThanOrEqual(4);
  for (const k of ['ext', 'int', 'sec', 'avi', 'eng', 'med']) expect(byDept(k).length, k).toBeGreaterThanOrEqual(2);
  for (const v of byDept('sec')) expect(VARIANTS[v].kind, v).toBe('combat');
  for (const v of byDept('int')) expect(VARIANTS[v].kind, v).toBe('recon');
  const draw = () => {
    const seen = new Set();
    for (let k = 0; k < 4000; k++) {
      const c = SIM.offer(S);
      if (c.var) seen.add(c.var);
    }
    return seen;
  };
  const dept = v => Object.keys(VARIANTS[v].need || {}).find(n => n in DEPT_I);
  // a new game: every department at level 1 — none of them
  let seen = draw();
  expect([...seen].filter(v => dept(v))).toEqual([]);
  expect(SIM.deptOpens(S, DEPT_I.sec).map(o => [o.need, o.open])).toEqual(
    byDept('sec')
      .map(v => [VARIANTS[v].need.sec, false])
      .sort((a, b) => a[0] - b[0])
  );
  // Security at level 3: its contracts up to that level, nobody else's
  while (SIM.deptLevel(S, 'sec') < 3) SIM.enlist(S, DEPT_I.sec, 5);
  seen = draw();
  expect([...seen].filter(v => dept(v)).sort()).toEqual(
    byDept('sec')
      .filter(v => VARIANTS[v].need.sec <= 3)
      .sort()
  );
  expect(
    SIM.deptOpens(S, DEPT_I.sec)
      .filter(o => o.open)
      .map(o => o.name)
  ).toEqual([
    'Armed overwatch',
    'Warning shots',
    'Armed supply escort',
    'Sector patrol',
    'Skiff chase',
    'Shore raid',
    'Holding a landing site',
    'Downed crew recovery',
    'Sabotage ashore',
    'Clearing an outpost',
    'Boarding party',
    'Team insertion',
    'Depot seizure'
  ]);
  // the difficulty scales the level asked for
  SIM.setProgression(S, 'marathon');
  expect(SIM.deptOpens(S, DEPT_I.sec).find(o => o.key === 'boarding').need).toBe(SIM.need(S, 3));
  SIM.setProgression(S, 'standard');
  // all of them high: everything, and a deep survey brings more intel than one
  for (let d = 0; d < 6; d++) while (SIM.deptLevel(S, d) < 6) SIM.enlist(S, d, 5);
  seen = draw();
  expect([...seen].filter(v => dept(v)).sort()).toEqual(
    Object.keys(VARIANTS)
      .filter(v => dept(v))
      .sort()
  );
  let deep = null;
  for (let k = 0; k < 4000 && !deep; k++) {
    const c = SIM.offer(S);
    if (c.var === 'deepfield') deep = c;
  }
  expect(deep.reward.intel).toBe(3);
  const light = S.helis[0];
  expect(SIM.sortie(S, light, deep).reward.intel, 'intel is not scaled by the helicopter').toBe(3);
});

test('review: a safety snapshot just taken is never the one pruned; a snapshot that cannot run is not restored', () => {
  const { SIM, SAVE } = load(),
    st = new Store();
  SAVE.use(st);
  const S = quiet(SIM, 31);
  for (const [id, at] of [
    ['restore.1', 1000],
    ['restore.2', 2000],
    ['restore.3', 3000]
  ])
    SAVE.snapshot('m', id, SAVE.envelope(S, at));
  SAVE.snapshot('m', 'import.9000', SAVE.envelope(S, 9000));
  const keys = SAVE.keys('snap.m.');
  expect(
    keys.some(k => k.includes('import.9000')),
    'the newest stays: ' + keys
  ).toBe(true);
  expect(keys.length).toBe(3);
  expect(
    keys.some(k => k.includes('restore.1')),
    'the oldest goes'
  ).toBe(false);
  // restoring: a snapshot whose state is no good changes nothing and does not throw
  SAVE.write(S, 10000, true);
  const slots = () => JSON.stringify([st.getItem('mb.a'), st.getItem('mb.b')]),
    was = slots();
  const bad = JSON.parse(JSON.stringify(S));
  bad.cells = [];
  st.setItem('mb.snap.d.00000001', JSON.stringify(SAVE.envelope(bad, 500)));
  expect(SAVE.restore('mb.snap.d.00000001', S, 11000, s => SIM.valid(s))).toBe(null);
  expect(slots()).toBe(was);
  st.setItem('mb.snap.d.00000002', JSON.stringify(SAVE.envelope({ v: 1 }, 600))); // a migration chokes on it
  let r = 'threw';
  try {
    r = SAVE.restore('mb.snap.d.00000002', S, 12000, s => SIM.valid(s));
  } catch (e) {
    /* r stays */
  }
  expect(r).toBe(null);
  expect(slots()).toBe(was);
  const good = SAVE.keys('snap.m.')[0];
  expect(SIM.valid(SAVE.restore(good, S, 13000, s => SIM.valid(s)))).toBe(true);
  expect(slots()).not.toBe(was);
});

test('review: a state with a helicopter or a contract the game does not know is not valid', () => {
  const { SIM } = load(),
    ok = () => JSON.parse(JSON.stringify(quiet(SIM, 32)));
  expect(SIM.valid(ok())).toBe(true);
  let S = ok();
  S.helis[0].type = 'zeppelin';
  expect(SIM.valid(S)).toBe(false);
  S = ok();
  S.helis[0].st = 'lost';
  expect(SIM.valid(S)).toBe(false);
  S = ok();
  S.board[0].kind = 'heist';
  expect(SIM.valid(S)).toBe(false);
  S = ok();
  S.board.push({ id: 99, kind: 'special', leg: 999, min: 1, fuel: 1, chance: 1, reward: {}, exp: 1 });
  expect(SIM.valid(S)).toBe(false);
  S = ok();
  S.t = null;
  expect(SIM.valid(S)).toBe(false);
  S = ok();
  S.board[0].var = 'gone-in-a-later-version';
  expect(SIM.valid(S), 'an unknown variant is only a name').toBe(true);
});

test("review: what a platform and a helicopter added to the base's worth is what leaves it with them", () => {
  const { SIM } = load(),
    S = quiet(SIM, 33);
  rich(S);
  const w0 = SIM.worth(S);
  SIM.build(S, 1, 0, 'helipad');
  finish(SIM, S);
  SIM.upgrade(S, 1, 0);
  finish(SIM, S);
  const w1 = SIM.worth(S);
  expect(w1).toBeGreaterThan(w0);
  SIM.buyHeli(S, 1, 0, 'medium');
  finish(SIM, S);
  expect(SIM.worth(S)).toBeGreaterThan(w1);
  SIM.setProgression(S, 'marathon'); // prices have moved since
  SIM.sellHeli(S, S.helis[S.helis.length - 1].id);
  expect(SIM.worth(S)).toBe(w1);
  expect(SIM.demolish(S, 1, 0).ok).toBe(true);
  expect(SIM.worth(S)).toBe(w0);
});

test('review: the dispatcher saves fuel up for a special contract instead of flying it away', () => {
  const { SIM, SAGA } = load(),
    S = quiet(SIM, 34);
  S.ops.auto = true;
  S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 1, job: null });
  const sp = {
      id: S.ops.nextId++,
      kind: 'special',
      leg: 0,
      min: SAGA[0].min,
      fuel: SAGA[0].fuel,
      chance: 1,
      reward: { money: 15000, saga: 0 },
      exp: 1e15
    },
    ch = () => ({ id: S.ops.nextId++, kind: 'cash', min: 2, fuel: 6, chance: 1, reward: { money: 50 }, exp: 1e15 });
  const need = SIM.sortie(S, S.helis[0], sp).fuel;
  S.board = [sp, ch()];
  S.res.fuel = need - 5;
  S.sell.fuel = 1;
  SIM.autoDispatch(S, []);
  expect(S.helis[0].st, "short of the special contract's fuel: nothing else is completed").toBe('ready');
  expect(S.res.fuel).toBe(need - 5);
  S.res.fuel = need + 1;
  SIM.autoDispatch(S, []);
  expect(S.helis[0].c.kind).toBe('special');
  // no special contract on the board: flown as before; one no store could ever fuel holds nothing back
  const B = quiet(SIM, 35);
  B.ops.auto = true;
  B.board = [ch()];
  B.res.fuel = 10;
  SIM.autoDispatch(B, []);
  expect(B.helis[0].st).toBe('out');
  const C = quiet(SIM, 36);
  C.ops.auto = true;
  C.board = [Object.assign({}, sp, { id: 900, fuel: 1e6 }), ch()];
  C.board[1].id = 901;
  C.res.fuel = 10;
  SIM.autoDispatch(C, []);
  expect(C.helis[0].c.kind).toBe('cash');
});

test('review: raids — flights go out quicker only when there is something to lose; the losses a day follow the progression', () => {
  const { SIM, PROGRESSION, RAID_RUSH } = load();
  for (const mode of ['cosmetic', 'losses']) {
    const S = quiet(SIM, 37);
    S.res.fuel = 1e6;
    SIM.setRaids(S, mode);
    const h = S.helis[0],
      c = S.board.find(q => SIM.fits(h, q)),
      t0 = SIM.sortie(S, h, c).time;
    SIM.raidAlert(S, true);
    const t1 = SIM.sortie(S, h, c).time;
    expect(t1 < t0, mode).toBe(mode === 'losses');
    if (mode === 'losses')
      expect(
        Math.abs(t1 - t0 * RAID_RUSH),
        'three quarters of the time, to the second it is rounded to'
      ).toBeLessThanOrEqual(1);
  }
  expect(Object.values(PROGRESSION).map(p => p.raids)).toEqual([1, 2, 3, 4]);
  const S = quiet(SIM, 38),
    now = 1e12;
  expect(SIM.setRaidMax).toBeUndefined();
  for (const p in PROGRESSION) {
    SIM.setProgression(S, p);
    expect(SIM.raidBudget(S, now).left, p).toBe(PROGRESSION[p].raids);
  }
});

test('a pier is turned by the player: the first free side when built, the next free one at a turn; nothing is built on its sea side', () => {
  const { SIM, PIER } = load(),
    S = quiet(SIM, 41);
  rich(S);
  S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 1, job: null });
  expect(SIM.build(S, 0, 1, 'dock')).toMatchObject({ ok: true, r: 0 });
  finish(SIM, S);
  const d = SIM.at(S, 0, 1);
  expect(d.r, 'the usual side needs no word in the save').toBeUndefined();
  expect(SIM.pierOf(d)).toEqual(PIER[0]);
  expect(SIM.canBuild(S, 0, 2, 'rig').why).toBe('pier');
  // turned: +x is free → east; the old sea side can be built on, the new one cannot
  let ev = [];
  expect(SIM.rotate(S, 0, 1, ev)).toMatchObject({ ok: true, r: 1 });
  expect(ev[0]).toMatchObject({ type: 'turned', key: 'dock', r: 1 });
  expect(SIM.canBuild(S, 1, 1, 'rig').why).toBe('pier');
  expect(SIM.build(S, 0, 2, 'rig').ok).toBe(true);
  finish(SIM, S);
  // the next: north is the command platform, so on to the west; then east again (south is taken now)
  expect(SIM.rotate(S, 0, 1).r).toBe(3);
  expect(SIM.rotate(S, 0, 1).r).toBe(1);
  expect(SIM.build(S, -1, 1, 'rig').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.canRotate(S, 0, 1), 'east is the only side left').toMatchObject({ ok: false, why: 'pier' });
  // a pier with its +z side taken is built turned; one hemmed in on all four cannot be built
  expect(SIM.build(S, 0, -1, 'dock')).toMatchObject({ ok: true, r: 1 });
  finish(SIM, S);
  expect(SIM.at(S, 0, -1).r).toBe(1);
  expect(SIM.canRotate(S, 0, 0).ok, 'only a pier turns').toBe(false);
  SIM.at(S, 0, 1).job = { to: 2, left: 5, total: 5 };
  expect(SIM.canRotate(S, 0, 1).why).toBe('busy');
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
  const bad = JSON.parse(JSON.stringify(S));
  bad.cells[1].r = 7;
  expect(SIM.valid(bad)).toBe(false);
});

test("where the oil and the fuel come from and go; the stock kept is the player's to set, the rest is sold", () => {
  const { SIM, PRICE, SELL_STEPS, REFINE } = load(),
    S = quiet(SIM, 42);
  S.cells.push(
    { i: 1, j: 0, key: 'rig', lvl: 2, job: null },
    { i: 2, j: 0, key: 'rig', lvl: 1, job: null },
    { i: 0, j: 1, key: 'refinery', lvl: 1, job: null },
    { i: 0, j: -1, key: 'storage', lvl: 1, job: null }
  );
  let F = SIM.flow(S);
  expect(F.oil.by).toEqual([
    { key: 'rig', n: 2, v: 110 },
    { key: 'command', n: 1, v: 10 }
  ]);
  expect(F.oil.drawn).toBeCloseTo(120 * F.oil.mul, 9);
  expect(F.fuel.by).toEqual([
    { key: 'refinery', n: 1, v: 20 },
    { key: 'command', n: 1, v: 4 }
  ]);
  expect(F.oil.feed).toBe(24);
  expect(F.fuel.made).toBe(24 / REFINE);
  expect(F.oil.sell).toBeCloseTo(F.oil.drawn - 24, 9);
  expect(F.oil.price).toBe(PRICE.oil);
  expect(F.fuel.price).toBe(PRICE.fuel);
  // it is what happens: an hour on, the oil sold is the surplus, the fuel stands at its mark and the rest is sold
  const cap = SIM.cap(S);
  SIM.tick(S, 3600);
  F = SIM.flow(S);
  expect(S.res.oil).toBeCloseTo(cap.oil * 0.1, 6);
  expect(F.oil.full).toBe(true);
  expect(S.res.fuel).toBeCloseTo(cap.fuel * 0.5, 6);
  expect(F.fuel.full).toBe(true);
  expect(F.fuel.sold).toBeGreaterThan(100);
  const sold = S.stats.sold.fuel;
  SIM.tick(S, 600);
  expect(S.stats.sold.fuel - sold, 'ten minutes of what it says it sells').toBeCloseTo(F.fuel.sell * 10, 6);
  // keep all of it: nothing more is sold until the store is full
  expect(SELL_STEPS).toContain(1);
  expect(SIM.setSell(S, 'fuel', 1).ok).toBe(true);
  const s2 = S.stats.sold.fuel;
  SIM.tick(S, 600);
  expect(S.stats.sold.fuel).toBe(s2);
  expect(SIM.flow(S).fuel.full).toBe(false);
  expect(SIM.setSell(S, 'gold', 1).ok).toBe(false);
});

test('a new base defends itself a little; patrol boats come with Command 2, drones with Command 3', () => {
  const { SIM, DEFS } = load(),
    S = quiet(SIM, 51);
  rich(S);
  expect(SIM.defence(S)).toBeCloseTo(0.6, 9);
  expect(DEFS.command.boats).toEqual([1, 1, 1]);
  expect(SIM.canBuild(S, 1, 0, 'boatyard').miss).toEqual([{ what: 'command', need: 2 }]);
  expect(SIM.canBuild(S, 1, 0, 'dronebay').miss).toEqual([{ what: 'command', need: 3 }]);
  SIM.at(S, 0, 0).lvl = 2;
  expect(SIM.build(S, 1, 0, 'boatyard').ok).toBe(true);
  expect(SIM.canBuild(S, -1, 0, 'dronebay').why).toBe('need');
  finish(SIM, S);
  expect(SIM.defence(S)).toBeCloseTo(0.9 + DEFS.boatyard.guard[0], 9);
  SIM.at(S, 0, 0).lvl = 3;
  rich(S);
  expect(SIM.build(S, -1, 0, 'dronebay').ok).toBe(true);
  finish(SIM, S);
  expect(SIM.defence(S)).toBeCloseTo(1.2 + DEFS.boatyard.guard[0] + DEFS.dronebay.guard[0], 9);
  expect(DEFS.boatyard.boats).toEqual([1, 2, 3]);
  expect(DEFS.dronebay.drones).toEqual([2, 3, 4]);
  const c = { id: 1, kind: 'cash', min: 10, fuel: 16, chance: 0.9, reward: { money: 100 } };
  SIM.at(S, 1, 0).down = true;
  expect(SIM.defence(S), 'a platform knocked out guards nothing').toBeCloseTo(1.2 + DEFS.dronebay.guard[0], 9);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
});

test("a department's contract takes its people along: one, more for a hard one; they are out with it, hurt if it fails, never doubled", () => {
  const { SIM, VARIANTS, DEPT_I } = load(),
    S = quiet(SIM, 61);
  S.res.fuel = 1e6;
  for (let k = 0; k < 6; k++) SIM.enlist(S, DEPT_I.ext, 3);
  for (let k = 0; k < 3; k++) SIM.enlist(S, DEPT_I.avi, 2);
  const mk = v => ({
    id: S.ops.nextId++,
    kind: VARIANTS[v].kind,
    var: v,
    min: 4,
    fuel: 5,
    chance: 1,
    reward: { money: 100 },
    exp: 1e15
  });
  expect(SIM.teamNeed(mk('wellwork'))).toEqual({ d: DEPT_I.ext, n: 1 });
  expect(SIM.teamNeed(mk('drillcrew')).n).toBe(2);
  expect(SIM.teamNeed(mk('blowout')).n).toBe(3);
  expect(SIM.teamNeed(mk('courier')), 'an ordinary one takes nobody').toBe(null);
  expect(SIM.teamNeed({ kind: 'cash' })).toBe(null);
  expect(SIM.teamNeed({ kind: 'special', leg: 0 })).toEqual({ d: DEPT_I.int, n: 1 });
  expect(SIM.teamNeed({ kind: 'special', leg: 3 })).toEqual({ d: DEPT_I.eng, n: 2 });
  // the hardest: three of Extraction go, marked as out on the contract
  S.helis.push({ id: S.ops.nextId++, type: 'light', i: 0, j: 0, slot: 1, st: 'ready', t: 0, c: null, crew: [] });
  const [h1, h2] = S.helis,
    c1 = mk('blowout'),
    c2 = mk('wellwork');
  S.board = [c1, c2];
  const ev = [];
  expect(SIM.dispatch(S, h1.id, c1.id, ev).ok).toBe(true);
  expect(h1.team.length).toBe(3);
  expect(ev[0].team).toEqual(h1.team);
  for (const id of h1.team) {
    const p = SIM.who(S, id);
    expect(p.d).toBe(DEPT_I.ext);
    expect(SIM.status(S, p)).toBe('contract');
  }
  // a second flight takes others, not the same people
  expect(SIM.dispatch(S, h2.id, c2.id).ok).toBe(true);
  expect(h2.team.length).toBe(1);
  expect(h1.team).not.toContain(h2.team[0]);
  expect(h1.crew.concat(h2.crew).some(id => h1.team.includes(id))).toBe(false);
  // one fails: its crew and its specialists are in the medbay; the other's are back on duty
  h1.c.ok = false;
  h2.c.ok = true;
  const team1 = h1.team.slice(),
    team2 = h2.team.slice();
  SIM.tick(S, Math.max(h1.t, h2.t) + 25);
  for (const id of team1) expect(SIM.status(S, SIM.who(S, id))).toBe('medbay');
  expect(SIM.status(S, SIM.who(S, team2[0]))).toBe('duty');
  expect(h1.team).toEqual([]);
  expect(h2.team).toEqual([]);
  // nobody left of that department: the flight still goes
  for (const p of S.staff) if (p.d === DEPT_I.ext) p.w = 999;
  h2.st = 'ready';
  const c3 = mk('spill');
  S.board = [c3];
  expect(SIM.dispatch(S, h2.id, c3.id).ok).toBe(true);
  expect(h2.team).toEqual([]);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
});

test('AUTO in FLIGHTS and the autopilot on the command platform are one setting', () => {
  const { SIM } = load(),
    S = SIM.create(T0, 71);
  expect([S.auto.mode, S.ops.auto]).toEqual(['assist', true]);
  SIM.setAuto(S, false);
  expect([S.auto.mode, S.ops.auto]).toEqual(['off', false]);
  SIM.setAuto(S, true);
  expect([S.auto.mode, S.ops.auto]).toEqual(['assist', true]);
  SIM.setPilot(S, 'full');
  SIM.setAuto(S, true);
  expect(S.auto.mode, 'on leaves full as it is').toBe('full');
  SIM.setAuto(S, false);
  expect([S.auto.mode, S.ops.auto]).toEqual(['off', false]);
  SIM.setPilot(S, 'assist');
  expect(S.ops.auto).toBe(true);
  SIM.setPilot(S, 'off');
  expect(S.ops.auto).toBe(false);
  // a save where they disagree: the dispatcher's switch wins
  S.auto.mode = 'assist';
  S.ops.auto = false;
  SIM.resume(S, S.lastSeen + 1000);
  expect(S.auto.mode).toBe('off');
  S.auto.mode = 'off';
  S.ops.auto = true;
  SIM.resume(S, S.lastSeen + 1000);
  expect(S.auto.mode).toBe('assist');
});

test('a helicopter at home and idle can be based elsewhere: a free bay that takes its type; it flies over and is ready there', () => {
  const { SIM } = load(),
    S = SIM.create(T0, 7);
  SIM.setPilot(S, 'off');
  S.cells.push(
    { i: 1, j: 0, key: 'helipad', lvl: 1 },
    { i: 2, j: 0, key: 'hangar', lvl: 1 },
    { i: 0, j: 1, key: 'rig', lvl: 1 }
  );
  SIM.fleetSync(S);
  const h = S.helis[0];
  expect([h.i, h.j, h.st]).toEqual([0, 0, 'ready']);
  expect(SIM.canMoveHeli(S, h.id, 0, 0).why).toBe('here');
  expect(SIM.canMoveHeli(S, h.id, 0, 1).why, 'a rig has no bay').toBe('unknown');
  expect(SIM.canMoveHeli(S, 99, 1, 0).why).toBe('unknown');
  expect(SIM.moveSites(S, h.id).map(c => c.key)).toEqual(['helipad', 'hangar']);
  const ev = [],
    r = SIM.moveHeli(S, h.id, 1, 0, ev);
  expect(r.ok).toBe(true);
  expect(r.time).toBeGreaterThanOrEqual(20);
  expect([h.i, h.j, h.slot, h.st]).toEqual([1, 0, 0, 'move']);
  expect(ev[0]).toMatchObject({ type: 'moved', i: 1, j: 0, from: { i: 0, j: 0 } });
  expect(SIM.canMoveHeli(S, h.id, 2, 0).why, 'not while it is on its way').toBe('busy');
  expect(SIM.canSellHeli(S, h.id).ok).toBe(false);
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
  SIM.tick(S, r.time + 1);
  expect(h.st).toBe('ready');
  expect(S.helis.length, 'the command platform is not given another').toBe(1);
  // a full platform, one too low for the type, one knocked out
  S.helis.push(
    { id: 50, type: 'light', i: 2, j: 0, slot: 0, st: 'ready', t: 0, c: null, crew: [] },
    { id: 51, type: 'attack', i: 2, j: 0, slot: 1, st: 'ready', t: 0, c: null, crew: [] }
  );
  expect(SIM.canMoveHeli(S, 50, 1, 0).why, 'its one bay is taken').toBe('full');
  expect(SIM.canMoveHeli(S, 51, 0, 0).why, 'an attack helicopter needs level 3').toBe('level');
  expect(SIM.moveHeli(S, 50, 0, 0).ok, 'back to the command platform').toBe(true);
  S.cells[2].down = true;
  expect(SIM.canMoveHeli(S, h.id, 2, 0).why).toBe('down');
  // review 4: a save with a dispatcher priority the game does not know is not valid
  const bad = JSON.parse(JSON.stringify(S));
  bad.ops.prio = '<b>x</b>';
  expect(SIM.valid(bad)).toBe(false);
});

test('QR: the library makes the code; our layout agrees with it module for module, our reader reads back bytes and digits at any size; bytes go as digits and back', () => {
  const rd = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'),
    QR = vm.runInNewContext(rd('qrcode.js') + '\n' + rd('qr.js') + '\n;QR', {
      unescape,
      encodeURIComponent,
      decodeURIComponent,
      escape
    });
  // the alignment patterns' places (the standard's table E.1): our own maker had them wrong from version 7 up, and only a phone noticed
  expect(
    Object.fromEntries([1, 2, 6, 7, 10, 14, 16, 20, 23, 24, 32, 36, 40].map(v => [v, Array.from(QR.align(v))]))
  ).toEqual({
    1: [],
    2: [6, 18],
    6: [6, 34],
    7: [6, 22, 38],
    10: [6, 28, 50],
    14: [6, 26, 46, 66],
    16: [6, 26, 50, 74],
    20: [6, 34, 62, 90],
    23: [6, 30, 54, 78, 102],
    24: [6, 28, 54, 80, 106],
    32: [6, 34, 60, 86, 112, 138],
    36: [6, 24, 50, 76, 102, 128, 154],
    40: [6, 30, 58, 86, 114, 142, 170]
  });
  {
    const L = QR.layout(7),
      n = L.n;
    let bits = 0;
    for (let i = 0; i < 18; i++) bits |= L.m[Math.floor(i / 3) * n + n - 11 + (i % 3)] << i;
    expect(bits.toString(16), 'the version word of version 7').toBe('7c94');
  }
  expect([0, 1, 2, 3, 4, 5, 6, 7].map(k => QR.format(k).toString(2).padStart(15, '0'))).toEqual([
    '111011111000100',
    '111001011110011',
    '111110110101010',
    '111100010011101',
    '110011000101111',
    '110001100011000',
    '110110001000001',
    '110100101110110'
  ]);
  const q1 = QR.make('MOTHERBASE');
  expect([q1.v, q1.n, q1.m.length]).toEqual([1, 21, 441]);
  const img = (q, px, pad) => {
    const w = (q.n + pad * 2) * px,
      a = new Uint8Array(w * w * 4).fill(255);
    for (let y = 0; y < q.n; y++)
      for (let x = 0; x < q.n; x++)
        if (q.m[y * q.n + x])
          for (let dy = 0; dy < px; dy++)
            for (let dx = 0; dx < px; dx++) {
              const i = (((y + pad) * px + dy) * w + (x + pad) * px + dx) * 4;
              a[i] = a[i + 1] = a[i + 2] = 0;
            }
    return [a, w];
  };
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296,
    text = n => {
      let s = 'https://wladbelsky.github.io/MotherBase/#save=MB2.';
      while (s.length < n)
        s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[Math.floor(rnd() * 64)];
      return s.slice(0, n);
    };
  // the fixed patterns of every version met: the library's and our reader's layout, module for module (two makers that share no code)
  const same = q => {
    const L = QR.layout(q.v),
      fmt = new Set();
    for (let i = 0; i < 15; i++) for (const [x, y] of QR.formatAt(q.n, i)) fmt.add(y * q.n + x);
    let bad = 0,
      fixed = 0;
    for (let i = 0; i < q.m.length; i++)
      if (L.fn[i] && !fmt.has(i)) {
        fixed++;
        if (L.m[i] !== q.m[i]) bad++;
      }
    return [bad, fixed > 200];
  };
  const seen = new Set();
  for (const n of [51, 60, 120, 300, 700, 1200, 1900, 2500, 2953]) {
    const t = text(n),
      q = QR.make(t);
    expect(q, 'fits: ' + n).toBeTruthy();
    seen.add(q.v);
    expect(same(q), 'the fixed patterns, version ' + q.v).toEqual([0, true]);
    for (const px of n > 1500 ? [3] : [2, 5]) {
      const [a, w] = img(q, px, 4);
      expect(QR.read(a, w, w), `read back: ${n} bytes, version ${q.v}, ${px} px`).toBe(t);
    }
  }
  expect(seen.size).toBeGreaterThanOrEqual(8);
  expect(Math.max(...seen)).toBe(40);
  expect(QR.make(text(2954)), 'one byte too many').toBe(null);
  {
    const q = QR.make('Привет, 基地'),
      [a, w] = img(q, 4, 4);
    expect(QR.read(a, w, w)).toBe('Привет, 基地');
  }
  expect(QR.read(new Uint8Array(40 * 40 * 4).fill(255), 40, 40), 'a blank picture').toBe(null);
  // bytes as digits: every length there and back, seventeen digits to seven bytes; what is not digits of ours is refused
  for (let n = 0; n <= 40; n++) {
    const b = Array.from({ length: n }, (_, i) => (n === 7 ? 255 : Math.floor(rnd() * 256))),
      d = QR.digits(b);
    expect(d).toMatch(/^\d*$/);
    expect(d.length).toBe(Math.floor(n / 7) * 17 + QR.DIG[n % 7]);
    expect(Array.from(QR.bytes(d)), 'length ' + n).toEqual(b);
  }
  expect(QR.digits([0, 0, 1])).toBe('00000001');
  expect(QR.bytes('12a')).toBe(null);
  expect(QR.bytes('1234'), 'no tail is four digits long').toBe(null);
  expect(QR.bytes('999'), 'more than a byte holds').toBe(null);
  // a save's way: the address in byte mode, the digits in numeric mode — a smaller code than the same bytes as base64, and read back whole
  for (const n of [40, 700, 2000]) {
    const b = Array.from({ length: n }, () => Math.floor(rnd() * 256)),
      d = QR.digits(b),
      head = 'https://wladbelsky.github.io/MotherBase/#save=MB3.',
      q = QR.make([
        [head, 'Byte'],
        [d, 'Numeric']
      ]),
      q64 = QR.make(head + Buffer.from(b).toString('base64url'));
    expect(q, n + ' bytes fit').toBeTruthy();
    expect(same(q)[0]).toBe(0);
    if (n > 100)
      expect(q.v, `${n} bytes: version ${q.v} against ${q64 && q64.v} as base64`).toBeLessThan(q64 ? q64.v : 41);
    const [a, w] = img(q, 3, 4),
      back = QR.read(a, w, w);
    expect(back, n + ' bytes read back').toBe(head + d);
    expect(Array.from(QR.bytes(back.slice(head.length)))).toEqual(b);
  }
});

test('a base just begun is offered many different contracts: a board of a new game seldom repeats itself', () => {
  const { SIM, VARIANTS } = load(),
    names = new Set(),
    per = {};
  let n = 0,
    stock = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const S = SIM.create(T0, seed);
    for (let k = 0; k < 30; k++) {
      const c = SIM.offer(S);
      n++;
      if (!c.var) stock++;
      names.add(c.kind + ':' + (c.var || ''));
      (per[c.kind] = per[c.kind] || new Set()).add(c.var || '');
      expect(c.var ? !VARIANTS[c.var].need : true, 'nothing a new base has not got: ' + c.var).toBe(true);
    }
  }
  expect(names.size, [...names].join(' ')).toBeGreaterThanOrEqual(23);
  expect(stock / n, 'the plain contract of a kind is the lesser part').toBeLessThan(0.35);
  expect(per.supply.size).toBeGreaterThanOrEqual(5);
  expect(per.cash.size).toBeGreaterThanOrEqual(8);
  expect(per.recruit.size).toBeGreaterThanOrEqual(4);
  expect(per.recon.size).toBeGreaterThanOrEqual(4);
});

test('combat work for the door guns: with Security at level 1 a Blackhawk is offered armed contracts and may fly them; never the plain Escort, and none without Security', () => {
  const { SIM, VARIANTS } = load();
  const run = sec => {
    const S = SIM.create(T0, 11);
    if (sec) SIM.enlist(S, 5, 1);
    const seen = {};
    for (let k = 0; k < 600; k++) {
      const c = SIM.offer(S);
      if (c.kind === 'combat') seen[c.var || 'plain'] = c;
    }
    return { S, seen };
  };
  const none = run(false);
  expect(Object.keys(none.seen), 'no Security department, no combat work').toEqual([]);
  const { S, seen } = run(true);
  expect(SIM.deptLevel(S, 'sec')).toBe(1);
  expect(Object.keys(seen).sort()).toEqual(['guardrun', 'overwatch', 'warning']);
  const light = S.helis[0];
  expect(light.type).toBe('light');
  for (const k in seen) {
    expect(SIM.fits(light, seen[k]), k).toBe(true);
    expect(SIM.fits({ type: 'medium' }, seen[k]), 'no guns on a Puma').toBe(false);
    expect(SIM.fits({ type: 'attack' }, seen[k])).toBe(true);
    expect(seen[k].reward.money).toBeGreaterThan(0);
  }
  expect(SIM.fits(light, { kind: 'combat' }), "the plain Escort is the attack helicopter's").toBe(false);
  expect(SIM.fits(light, { kind: 'combat', var: 'picket' })).toBe(false);
  for (const k of ['mail', 'oldhand', 'wildlife', 'cement'])
    expect(VARIANTS[k], 'taken out again: ' + k).toBeUndefined();
});

test('work on the ground: from Security 2 a helicopter that carries people sets a team down ashore; the contract waits while its people are not free', () => {
  const { SIM, VARIANTS, DEPT_I } = load(),
    S = quiet(SIM, 5);
  S.res.fuel = 1e6;
  while (SIM.deptLevel(S, 'sec') < 2) SIM.enlist(S, DEPT_I.sec, 2);
  const sec = () => S.staff.filter(p => p.d === DEPT_I.sec),
    seen = {};
  for (let k = 0; k < 900; k++) {
    const c = SIM.offer(S);
    if (c.var && VARIANTS[c.var].ground) seen[c.var] = c;
  }
  expect(Object.keys(seen).sort()).toEqual(['downed', 'landing', 'outpost', 'sabotage', 'shoreraid']);
  const h = S.helis[0],
    c = seen.outpost;
  expect(SIM.fits(h, c)).toBe(true);
  expect(SIM.fits({ type: 'attack' }, c), 'an attack helicopter carries nobody').toBe(false);
  expect(SIM.teamNeed(c)).toMatchObject({ d: DEPT_I.sec, n: 3, must: true });
  S.board = [c];
  const n0 = sec().length;
  for (const p of sec().slice(0, Math.max(0, n0 - 2))) p.w = 500; // all but two of them in the medbay
  expect(SIM.teamShort(S, c)).toBe(true);
  expect(SIM.canDispatch(S, h.id, c.id)).toMatchObject({ ok: false, why: 'team' });
  for (const p of sec()) p.w = 0;
  while (sec().length < 3) SIM.enlist(S, DEPT_I.sec, 2);
  expect(SIM.canDispatch(S, h.id, c.id).ok).toBe(true);
  SIM.dispatch(S, h.id, c.id);
  expect(h.team.length).toBe(3);
  expect(h.team.every(id => S.staff.find(p => p.id === id).d === DEPT_I.sec)).toBe(true);
  // another contract of the department still goes short-handed
  expect(SIM.teamShort(S, { kind: 'combat', var: 'patrol' })).toBe(false);
});

test('review 6: the dispatcher passes over work whose team is not free; a store knocked out sells nothing; the XO counts on the stock kept; a save is checked', () => {
  const L = load(),
    { SIM, SAGA, CHAINS, DEFS, DEPT_I, MAT_SELL } = L;
  // Oil Rush's last leg wants two of Security and there is one: the helicopter flies the charter, and no fuel is held back for the leg
  {
    const S = quiet(SIM, 31),
      leg = CHAINS.rush.legs[2];
    S.staff = S.staff.filter(p => p.d !== DEPT_I.sec);
    SIM.enlist(S, DEPT_I.sec, 1);
    S.ops.auto = true;
    S.res.fuel = 40;
    S.board = [
      {
        id: 900,
        kind: 'special',
        leg,
        min: SAGA[leg].min,
        fuel: SAGA[leg].fuel,
        chance: 1,
        reward: { money: SAGA[leg].money, saga: leg },
        exp: 1e15
      },
      { id: 901, kind: 'cash', min: 10, fuel: 16, chance: 0.95, reward: { money: 500 }, exp: 1e15 }
    ];
    expect(SIM.teamShort(S, S.board[0])).toBe(true);
    expect(SIM.score(S, S.helis[0], S.board[0]), 'it would be the best by far').toBeGreaterThan(
      SIM.score(S, S.helis[0], S.board[1]) * 5
    );
    SIM.autoDispatch(S, []);
    expect([S.helis[0].st, S.helis[0].c.kind]).toEqual(['out', 'cash']);
    expect(
      S.board.some(c => c.id === 900),
      'the leg waits on the board'
    ).toBe(true);
    const T = quiet(SIM, 31);
    T.staff = T.staff.filter(p => p.d !== DEPT_I.sec);
    SIM.enlist(T, DEPT_I.sec, 1);
    SIM.enlist(T, DEPT_I.sec, 1);
    T.ops.auto = true;
    T.res.fuel = 1e4;
    T.board = JSON.parse(
      JSON.stringify(
        S.board
          .filter(c => c.id === 900)
          .concat([{ id: 901, kind: 'cash', min: 10, fuel: 16, chance: 0.95, reward: { money: 500 }, exp: 1e15 }])
      )
    );
    SIM.autoDispatch(T, []);
    expect(T.helis[0].c.kind, 'with its two free it goes first').toBe('special');
  }
  // a raid takes a Materials store out: what was in it is not sold; the mark still sells, and a load over it too
  {
    const S = quiet(SIM, 32);
    S.cells.push(
      { i: 1, j: 0, key: 'matstore', lvl: 3, job: null },
      { i: -1, j: 0, key: 'matstore', lvl: 1, job: null }
    );
    S.res.oil = 0;
    S.res.fuel = 0;
    const cap = SIM.cap(S).mat;
    S.res.mat = cap;
    const m0 = S.res.money;
    SIM.at(S, 1, 0).down = true;
    expect(SIM.cap(S).mat).toBe(cap - 12000);
    expect(SIM.matRoom(S)).toBe(cap);
    SIM.produce(S, 60);
    expect(S.res.mat, 'left as it is').toBe(cap);
    expect(S.res.money).toBe(m0);
    S.res.mat += 30;
    SIM.produce(S, 0);
    expect(S.res.mat).toBe(cap);
    expect(S.res.money - m0).toBeCloseTo(30 * MAT_SELL, 6);
    // what a load is worth to the dispatcher: materials up to the mark, the selling price over it
    delete SIM.at(S, 1, 0).down;
    SIM.setSell(S, 'mat', 0.25);
    SIM.produce(S, 0);
    const h = S.helis[0],
      c = { id: 1, kind: 'supply', min: 10, fuel: 16, chance: 0.9, reward: { mat: 100 } },
      full = SIM.score(S, h, c);
    S.res.mat -= 1000;
    expect(SIM.score(S, h, c), 'room under the mark: worth more than a load that is only sold').toBeGreaterThan(
      full * 1.5
    );
    expect(full).toBeGreaterThan(0);
  }
  // the XO does not plan what the stock kept can never pay for
  {
    const S = quiet(SIM, 33);
    SIM.setPilot(S, 'full');
    SIM.at(S, 0, 0).lvl = 3;
    S.cells.push({ i: 1, j: 0, key: 'matstore', lvl: 1, job: null });
    S.res.money = 1e9;
    const cap = SIM.cap(S).mat;
    let o = SIM.xoPlan(S);
    expect(o).not.toBe(null);
    const worst = Math.max(...['build'].map(() => o.r.cost.mat));
    SIM.setSell(S, 'mat', 0.25);
    for (let k = 0; k < 40; k++) {
      o = SIM.xoPlan(S);
      if (!o) break;
      expect(o.r.cost.mat, o.key + ': within the stock kept').toBeLessThanOrEqual(cap * 0.25);
      break;
    }
    expect(worst).toBeGreaterThanOrEqual(0);
  }
  // a save's new fields are checked
  {
    const S = quiet(SIM, 34);
    expect(SIM.valid(S)).toBe(true);
    const bad = f => {
      const T = JSON.parse(JSON.stringify(S));
      f(T);
      return SIM.valid(T);
    };
    expect(
      bad(T => {
        T.chains = 5;
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.chains = { rush: 7 };
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.chains = { rush: { step: 'x', at: 0 } };
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.sell.mat = 'x';
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.chains = { rush: { step: 1, at: 50 }, haul: { step: 0, at: 9, n: 3 } };
        T.sell.mat = 0.5;
      })
    ).toBe(true);
    expect(
      bad(T => {
        delete T.chains;
      })
    ).toBe(true);
  }
});

/* ---- several chains of special contracts (the user, 2026-12-03) ---- */
const strong = (SIM, S) => {
  for (let k = 1; k < 9; k++) S.cells.push({ i: k, j: 9, key: 'quarters', lvl: 3, job: null });
  for (let d = 0; d < 6; d++) for (let k = 0; k < 6; k++) SIM.enlist(S, d, 5);
};
/* fly a chain to its end by hand: each leg put on the board, flown, landed */
const flyChain = (SIM, S, CHAINS, id) => {
  for (const leg of CHAINS[id].legs) {
    const ev = [];
    SIM.chain(S, id, true);
    SIM.sagaDone(S, leg, ev);
  }
};

test('Oil Rush: a base just begun is offered it, three legs, the last requires a team on the ground; the well then gives oil for good', () => {
  const { SIM, SAGA, CHAINS, RUSH_OIL } = load(),
    S = quiet(SIM, 21);
  expect(CHAINS.rush.legs.map(l => SAGA[l].name)).toEqual(['Wildcat', 'Heavy Iron', 'Claim Jumpers']);
  SIM.tick(S, 300);
  expect(
    S.board.some(c => c.kind === 'special'),
    'not in the first minutes'
  ).toBe(false);
  SIM.tick(S, 400);
  const c = S.board.find(c => c.kind === 'special');
  expect(c && SAGA[c.leg].name).toBe('Wildcat');
  expect(SIM.fits(S.helis[0], c)).toBe(true);
  const oil0 = SIM.rates(S).oil;
  S.res.fuel = 1e4;
  for (let n = 0; n < 3; n++) {
    for (let d = 0; d < 6; d++) SIM.enlist(S, d, 2);
    S.chains.rush.at = 0;
    SIM.tick(S, 5);
    const k = S.board.find(c => c.kind === 'special' && SAGA[c.leg].chain === 'rush');
    expect(k, 'leg ' + n).toBeTruthy();
    if (n === 2) {
      expect(SIM.teamNeed(k)).toMatchObject({ n: 2, must: true });
    }
    for (const h of S.helis) {
      h.st = 'ready';
      h.t = 0;
    }
    const r = SIM.dispatch(S, S.helis[0].id, k.id, []);
    expect(r.ok, 'leg ' + n + ' ' + r.why).toBe(true);
    S.helis[0].c.ok = true;
    SIM.tick(S, r.sortie.time + 60);
  }
  expect(SIM.chainDone(S, 'rush')).toBe(true);
  expect(SIM.wellOil(S)).toBe(RUSH_OIL);
  expect(SIM.rates(S).oil).toBeGreaterThan(oil0 + RUSH_OIL - 1);
  SIM.tick(S, 4000);
  expect(
    S.board.some(c => c.kind === 'special' && SAGA[c.leg].chain === 'rush'),
    'done: no more of it'
  ).toBe(false);
  expect(SIM.ratingParts(S).special, 'side legs count for less than the first chain').toBe(90);
});

test('the chains run side by side, each one contract at a time; what each gives: a platform over the limit, a captured boat and its colours, the modules it opens', () => {
  const { SIM, SAGA, CHAINS, DEFS, LOOKS, PRIZE_GUARD } = load(),
    S = quiet(SIM, 22);
  strong(SIM, S);
  SIM.at(S, 0, 0).lvl = 3;
  S.stats.spent = 5e6;
  for (const id in CHAINS) SIM.chain(S, id, true).at = 0;
  SIM.tick(S, 5);
  const on = S.board
    .filter(c => c.kind === 'special')
    .map(c => SAGA[c.leg].chain)
    .sort();
  expect(on.length, on.join()).toBeGreaterThanOrEqual(6);
  expect(new Set(on).size, 'one of a chain at a time').toBe(on.length);
  // Drifter
  const lim = SIM.limit(S);
  flyChain(SIM, S, CHAINS, 'drift');
  expect(SIM.limit(S)).toBe(lim + 1);
  // Black Flag: the colours with the last but one, the boat with the last
  const d0 = SIM.defence(S),
    F = CHAINS.flag.legs;
  for (const leg of F.slice(0, 3)) SIM.sagaDone(S, leg, []);
  expect(S.look.got).toEqual(expect.arrayContaining(['base.corsair', 'heli.corsair', 'camo.corsair']));
  expect(LOOKS.base.corsair.special).toBe(true);
  expect(SIM.prizeGuard(S)).toBe(0);
  SIM.sagaDone(S, F[3], []);
  expect(SIM.prizeGuard(S)).toBe(PRIZE_GUARD);
  expect(SIM.defence(S)).toBeCloseTo(d0 + PRIZE_GUARD, 5);
  // the modules: hidden needs until their chain is flown; one of each only
  rich(S);
  for (let k = 0; k < 16; k++) S.cells.push({ i: -1 - k, j: 5, key: 'rig', lvl: 1, job: null });
  [
    ['subpen', 'hunt'],
    ['elevator', 'lift'],
    ['beacon', 'names'],
    ['academy', 'prove']
  ].forEach(([key, id], n) => {
    expect(SIM.missing(S, key, 1), key).toEqual([{ what: 'chain', id, need: CHAINS[id].legs.length }]);
    flyChain(SIM, S, CHAINS, id);
    expect(SIM.missing(S, key, 1), key).toEqual([]);
    expect(SIM.build(S, 0, -1 - n, key).ok, key).toBe(true);
    expect(SIM.canBuild(S, 5, 5, key).why, 'one only').toBe('unique');
    expect(DEFS[key].max).toBe(1);
  });
});

test('the space elevator lands materials all the time; the memorial lifts every department; Long Haul comes round again and eases costs and times', () => {
  const { SIM, SAGA, CHAINS, DEFS, EASE } = load(),
    S = quiet(SIM, 23);
  strong(SIM, S);
  SIM.at(S, 0, 0).lvl = 3;
  S.cells.push({ i: 0, j: 1, key: 'storage', lvl: 3, job: null });
  const m0 = SIM.rates(S).mat;
  S.cells.push({ i: 0, j: 2, key: 'elevator', lvl: 2, job: null });
  expect(SIM.rates(S).mat).toBe(m0 + DEFS.elevator.mat_up[1]);
  S.res.mat = 0;
  SIM.produce(S, 600);
  expect(S.res.mat).toBeCloseTo(DEFS.elevator.mat_up[1] * 10, 3);
  const ext0 = SIM.deptMul(S, 'ext');
  S.cells.push({ i: 0, j: 3, key: 'beacon', lvl: 3, job: null });
  expect(SIM.deptMul(S, 'ext') - 1).toBeCloseTo((ext0 - 1) * (1 + DEFS.beacon.morale[2]), 6);
  expect(DEFS.beacon.name).toBe('Memorial');
  // Long Haul
  const c0 = SIM.cost(S, 'rig', 1, true).money,
    t0 = SIM.time(S, 'rig', 1, true);
  SIM.chain(S, 'haul', true).at = 0;
  S.board = S.board.filter(c => c.kind !== 'special');
  for (const k in CHAINS) if (k !== 'haul') SIM.chain(S, k, true).at = 1e15;
  SIM.tick(S, 5);
  const c = S.board.find(c => c.kind === 'special');
  expect(c && SAGA[c.leg].name).toBe('Long Haul');
  expect(c.min).toBeGreaterThanOrEqual(240);
  expect(c.chance).toBeLessThan(0.7);
  SIM.sagaDone(S, c.leg, []);
  S.board = S.board.filter(x => x !== c);
  expect(S.chains.haul).toMatchObject({ step: 0, n: 1 });
  expect(S.chains.haul.at).toBeGreaterThan(S.t + 80000);
  expect(SIM.ease(S)).toBeCloseTo(1 - EASE.step, 6);
  expect(SIM.cost(S, 'rig', 1, true).money).toBeLessThan(c0);
  expect(SIM.time(S, 'rig', 1, true)).toBeLessThan(t0);
  SIM.tick(S, 3600);
  expect(
    S.board.some(c => c.kind === 'special'),
    'not again within the day'
  ).toBe(false);
  S.chains.haul.n = 40;
  expect(SIM.ease(S), 'no floor: 2 % of what is left, each run').toBeCloseTo(Math.pow(0.98, 40), 9);
  expect(SIM.ease(S)).toBeLessThan(0.6);
  S.chains.haul.n = 500;
  expect(SIM.ease(S), 'never nothing').toBeGreaterThan(0);
  expect(SIM.cost(S, 'rig', 1, true).money).toBeGreaterThan(0);
  expect(SIM.time(S, 'rig', 1, true)).toBeGreaterThan(0);
  expect(SIM.chainDone(S, 'haul')).toBe(false);
  // an old save has no chains: they are made when first looked at
  delete S.chains;
  expect(SIM.chainStep(S, 'rush')).toBe(0);
  expect(SIM.limit(S)).toBeGreaterThan(0);
  SIM.tick(S, 5);
  expect(S.chains.rush).toBeTruthy();
  expect(SIM.valid(JSON.parse(JSON.stringify(S)))).toBe(true);
});

test('a rare contract pays several times over: seldom, never two at once, longer and riskier, gone sooner', () => {
  const { SIM, HOT } = load();
  let hot = 0,
    all = 0,
    two = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const S = quiet(SIM, seed * 7);
    for (let n = 0; n < 60; n++) {
      S.board = S.board.filter(c => c.kind === 'special');
      SIM.fillBoard(S);
      all += S.board.length;
      const h = S.board.filter(c => c.hot);
      hot += h.length;
      if (h.length > 1) two++;
      for (const c of h) {
        expect(c.exp - S.t).toBeLessThan(600);
        expect(c.chance).toBeLessThan(0.92);
      }
      S.t += 30;
    }
  }
  expect(two).toBe(0);
  expect(hot / all).toBeGreaterThan(0.01);
  expect(hot / all).toBeLessThan(HOT.p * 1.6);
  const S = quiet(SIM, 5);
  let c = null;
  for (let n = 0; n < 4000 && !c; n++) {
    const o = SIM.offer(S);
    if (o.hot && o.kind === 'cash' && !o.var) c = o;
    else if (o.hot) S.board = [];
  }
  expect(c).toBeTruthy();
  expect(c.reward.money).toBeGreaterThan(c.min * 55 * 2);
});

/* ---- the training ground (the user, 2026-12-04) ---- */
test('the training ground: Proving Ground tries every department; its seats take the department picked in the order set; a course ends in a grade; those on one fly nothing', () => {
  const L = load(),
    { SIM, DEFS, DEPT_I, DEPTS, TRAIN, TRAIN_DOCS, GRADES, CHAINS, SAGA } = L;
  wreckOnly(CHAINS);
  expect(CHAINS.prove.legs.length).toBe(6);
  expect(CHAINS.prove.legs[0], 'new legs after those that were there').toBe(CHAINS.haul.legs[0] + 1);
  expect(CHAINS.prove.legs.map(i => Object.keys(SAGA[i].need).find(k => k in DEPT_I)).sort()).toEqual(
    DEPTS.map(d => d.key).sort()
  );
  expect([DEFS.academy.max, DEFS.academy.secret, DEFS.academy.seats]).toEqual([1, true, [1, 2, 3]]);
  expect(TRAIN.length).toBe(GRADES.length - 1);
  // a base with five of Extraction, a grade each, and three of Aviation
  const base = (lvl, doc) => {
    const S = quiet(SIM, 41);
    S.staff = [];
    for (let g = 1; g <= 5; g++) SIM.enlist(S, DEPT_I.ext, g);
    for (let g = 1; g <= 3; g++) SIM.enlist(S, DEPT_I.avi, g);
    S.cells.push({ i: 1, j: 0, key: 'academy', lvl, job: null });
    if (doc) expect(SIM.setTrain(S, DEPT_I.ext, doc).ok).toBe(true);
    return S;
  };
  const on = S =>
      S.staff
        .filter(p => p.tr)
        .map(p => p.g)
        .sort(),
    ext = S =>
      S.staff
        .filter(p => p.d === DEPT_I.ext)
        .map(p => p.g)
        .sort()
        .join('');
  {
    const S = quiet(SIM, 40);
    expect(SIM.setTrain(S, 0, 'top').why, 'no ground, no order').toBe('empty');
  }
  {
    const S = base(2);
    SIM.tick(S, 60);
    expect(on(S), 'nobody picked: nobody goes').toEqual([]);
    expect(SIM.setTrain(S, 9, 'top').ok).toBe(false);
    expect(SIM.setTrain(S, 0, 'fast').ok).toBe(false);
  }
  // the order: the best first (never a Master), the juniors first, one and the other in turn; as many as the level seats
  {
    const S = base(2, 'top');
    SIM.tick(S, 10);
    expect(on(S)).toEqual([3, 4]);
  }
  {
    const S = base(2, 'low');
    SIM.tick(S, 10);
    expect(on(S)).toEqual([1, 2]);
  }
  {
    const S = base(2, 'even');
    SIM.tick(S, 10);
    expect(on(S)).toEqual([1, 4]);
  }
  {
    const S = base(1, 'low');
    SIM.tick(S, 10);
    expect(on(S)).toEqual([1]);
  }
  {
    const S = base(3, 'low');
    SIM.tick(S, 10);
    expect(on(S)).toEqual([1, 2, 3]);
  }
  // a course: as long as its grade asks, then the grade — and the next goes; the same whatever the step
  {
    const S = base(1, 'low'),
      p = S.staff[0];
    SIM.tick(S, 10);
    expect(p.tr).toBeLessThanOrEqual(SIM.trainTime(S, 1));
    expect(p.tr).toBeGreaterThan(SIM.trainTime(S, 1) - 20);
    expect(SIM.status(S, p)).toBe('training');
    expect(SIM.dismiss(S, p.id).ok, 'not let go off a course').toBe(false);
    const l0 = SIM.deptPts(S, DEPT_I.ext);
    expect(l0, 'still counted in the department').toBe(15);
    SIM.tick(S, SIM.trainTime(S, 1) - 30);
    expect(p.g).toBe(1);
    const ev = SIM.tick(S, 60);
    expect(p.g).toBe(2);
    expect(ev.some(e => e.type === 'promoted' && e.id === p.id)).toBe(true);
    expect(ext(S)).toBe('22345');
    expect(on(S), 'the next junior, at once or on the next beat').toEqual([2]);
    const A = base(1, 'low'),
      B = base(1, 'low');
    SIM.tick(A, 40000);
    for (let k = 0; k < 4000; k++) SIM.tick(B, 10);
    expect(ext(B)).toBe(ext(A));
    expect(B.staff.map(p => p.tr || 0)).toEqual(A.staff.map(p => p.tr || 0));
  }
  // those in training fly nothing and are taken along on nothing
  {
    const S = base(3, 'top'),
      avi = S.staff.filter(p => p.d === DEPT_I.avi);
    SIM.setTrain(S, DEPT_I.avi, 'top');
    SIM.tick(S, 10);
    expect(avi.every(p => p.tr > 0)).toBe(true);
    expect(SIM.crewFor(S, { type: 'heavy' }), 'hired hands fly it').toEqual([]);
  }
  // the order changed: those in training finish it, the free seats go to the new department; nobody: no new course
  {
    const S = base(2, 'low');
    SIM.tick(S, 10);
    SIM.setTrain(S, null, undefined);
    SIM.tick(S, SIM.trainTime(S, 2) + 20);
    expect(on(S)).toEqual([]);
    expect(ext(S)).toBe('23345');
    expect(SIM.academy(S).tr.doc).toBe('low');
  }
  // knocked out: the courses wait; dismantled: they are gone, with no grade
  {
    const S = base(1, 'low'),
      p = S.staff[0];
    SIM.tick(S, 10);
    const t = p.tr;
    SIM.at(S, 1, 0).down = true;
    SIM.tick(S, 5000);
    expect(p.tr).toBe(t);
    delete SIM.at(S, 1, 0).down;
    SIM.tick(S, 10);
    expect(p.tr).toBeLessThan(t);
    S.cells = S.cells.filter(c => c.key !== 'academy');
    SIM.tick(S, 10);
    expect([p.tr, p.g]).toEqual([undefined, 1]);
  }
  // time away teaches like time at the screen, within the cap on time away
  {
    const S = base(1, 'low'),
      p = S.staff[0];
    SIM.tick(S, 10);
    SIM.seen(S, S.lastSeen);
    const cap = SIM.offlineCap(S),
      a = SIM.resume(S, S.lastSeen + 30 * 86400e3);
    expect(a.credited).toBe(cap);
    expect(S.t).toBeLessThanOrEqual(10 + cap + 1);
    expect(ext(S), 'eight hours: 1 h, 3 h, and half of the next').toBe('33345');
  }
  // a save: the order and a course are checked
  {
    const S = base(1, 'low');
    SIM.tick(S, 10);
    expect(SIM.valid(S)).toBe(true);
    const bad = f => {
      const T = JSON.parse(JSON.stringify(S));
      f(T);
      return SIM.valid(T);
    };
    expect(
      bad(T => {
        T.cells[1].tr.doc = '<b>';
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.cells[1].tr.d = 7;
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.staff[0].tr = 'x';
      })
    ).toBe(false);
    expect(
      bad(T => {
        T.cells[1].tr.d = null;
      })
    ).toBe(true);
    expect(TRAIN_DOCS).toEqual(['top', 'low', 'even']);
  }
});

/* ---- the journal's medals (the user, 2026-12-04) ---- */
test("medals: every look with a milestone is some medal's reward; marks are won as the counters pass them; every chain says what it is about and what it gives", () => {
  const L = load(),
    { SIM, LOOKS, MEDALS, CHAINS, SAGA } = L,
    S = quiet(SIM, 51);
  let looks = 0;
  for (const s in LOOKS)
    for (const id in LOOKS[s])
      if (LOOKS[s][id].need) {
        looks++;
        const k = Object.keys(LOOKS[s][id].need);
        expect(k.length, s + '.' + id).toBe(1);
        expect(MEDALS[k[0]], k[0]).toBeTruthy();
      }
  const M = SIM.medals(S),
    all = M.flatMap(m => m.tiers.flatMap(t => t.looks));
  expect(all.length).toBe(looks);
  expect(new Set(all.map(k => k.join('.'))).size).toBe(looks);
  expect(M.map(m => m.k)).toEqual(['flown', 'platforms', 'repelled', 'days', 'rating', 'earned']);
  for (const m of M) {
    expect(m.tiers.length, m.k).toBeGreaterThan(3);
    expect(m.tiers.map(t => t.need)).toEqual(
      m.tiers
        .map(t => t.need)
        .slice()
        .sort((a, b) => a - b)
    );
    expect(new Set(m.tiers.map(t => t.need)).size).toBe(m.tiers.length);
  }
  const fl = () => SIM.medals(S).find(m => m.k === 'flown');
  expect(fl().tiers.filter(t => t.got).length).toBe(0);
  expect(fl().have).toBe(0);
  S.ops.flown = 50;
  const f = fl();
  expect(f.have).toBe(50);
  expect(f.tiers.filter(t => t.got).map(t => t.need)).toEqual(f.tiers.map(t => t.need).filter(v => v <= 50));
  expect(f.tiers.filter(t => t.got).length).toBeGreaterThan(2);
  for (const t of f.tiers)
    for (const [s, id] of t.looks)
      expect(SIM.lookState(S, s, id).open || s === 'frame', s + '.' + id + ' opens with its mark').toBe(t.got);
  S.stats.earned = 1e6;
  expect(
    SIM.medals(S)
      .find(m => m.k === 'earned')
      .tiers.filter(t => t.got).length
  ).toBe(2);
  SIM.setProgression(S, 'marathon');
  expect(fl().tiers[0].need, 'the difficulty scales a mark as it does its look').toBe(
    SIM.need(S, MEDALS.flown.tiers[0].at)
  );
  for (const k in CHAINS) {
    expect(CHAINS[k].about.length, k).toBeGreaterThan(20);
    expect(CHAINS[k].gives.length, k).toBeGreaterThan(10);
  }
  for (const L of SAGA) expect(L.text.length, L.name).toBeGreaterThan(15);
});

/* ---- special operatives, and the chain that brings the first (the user, 2026-12-04) ---- */
test('special operatives: one comes with his leg, once, under his own name, whatever the quarters hold; never let go, never laid up; Cold Jungle is two long hard legs for one of Security', () => {
  const L = load(),
    { SIM, OPERATIVES, CHAINS, SAGA, DEPT_I, DEPTS, GRADES } = L,
    S = quiet(SIM, 61);
  wreckOnly(CHAINS);
  for (const k in OPERATIVES) {
    const O = OPERATIVES[k];
    expect(DEPT_I[O.d], k).toBeGreaterThanOrEqual(0);
    expect(O.g >= 1 && O.g <= GRADES.length).toBe(true);
    for (const t of [O.first, O.last, O.call, O.bio, O.hail])
      expect(typeof t === 'string' && t.length > 2 && !/[<>]/.test(t), k).toBe(true);
  }
  for (const Lg of SAGA) if (Lg.agent) expect(OPERATIVES[Lg.agent], Lg.name).toBeTruthy();
  // the chain: the last legs of the list, from Command 2, one of Security put down each time, long and likely to fail
  const legs = CHAINS.jungle.legs.map(i => SAGA[i]);
  expect(CHAINS.jungle.legs).toEqual([CHAINS.prove.legs[5] + 1, CHAINS.prove.legs[5] + 2]);
  expect(legs.map(l => l.name)).toEqual(['Righteous Mission', 'Operation Snake Catcher']);
  expect(legs.map(l => [l.team, l.ground, 'sec' in l.need])).toEqual([
    [1, true, true],
    [1, true, true]
  ]);
  expect(legs[0].need.command).toBe(2);
  for (const l of legs) {
    expect(l.min).toBeGreaterThanOrEqual(360);
    expect(l.chance).toBeLessThanOrEqual(0.6);
    expect(l.chance).toBeGreaterThanOrEqual(0.5);
  }
  expect(SIM.teamNeed({ kind: 'special', leg: CHAINS.jungle.legs[0] })).toEqual({ d: DEPT_I.sec, n: 1, must: true });
  // flown: the first leg brings nobody, the second brings him — and only once
  const n0 = S.staff.length,
    c = SIM.chain(S, 'jungle', true);
  let ev = [];
  SIM.sagaDone(S, CHAINS.jungle.legs[0], ev);
  expect([c.step, S.staff.length, ev.some(e => e.type === 'operative')]).toEqual([1, n0, false]);
  S.cells.find(x => x.key === 'command').lvl = 1;
  const cap = SIM.staffCap(S);
  while (S.staff.length < cap) SIM.enlist(S, 0, 1);
  const full = S.staff.length;
  ev = [];
  SIM.sagaDone(S, CHAINS.jungle.legs[1], ev);
  const z = S.staff.find(p => p.u === 'zmeyev');
  expect(SIM.chainDone(S, 'jungle')).toBe(true);
  expect([S.staff.length, S.people.n, z.d, z.g], 'aboard over a full house').toEqual([
    full + 1,
    full + 1,
    DEPT_I.sec,
    5
  ]);
  expect(ev.find(e => e.type === 'operative')).toEqual({ type: 'operative', id: z.id, key: 'zmeyev' });
  expect(SIM.person(z)).toEqual({ first: 'John', last: 'Zmeyev', name: 'John Zmeyev', call: 'Jack' });
  expect(SIM.recruit(S, 'zmeyev', []), 'once').toBe(null);
  expect(SIM.recruit(S, 'nobody', [])).toBe(null);
  expect(S.staff.length).toBe(full + 1);
  // he stays, and nothing lays him up
  expect(SIM.dismiss(S, z.id)).toEqual({ ok: false, why: 'unique' });
  expect(SIM.tough(z)).toBe(true);
  expect(SIM.tough(S.staff[0])).toBe(false);
  const mate = SIM.enlist(S, DEPT_I.sec, 2),
    h = { crew: [], team: [z.id, mate.id] };
  ev = [];
  SIM.crewBack(S, h, false, ev);
  expect([z.w, mate.w > 0]).toEqual([undefined, true]);
  expect(ev.find(e => e.type === 'wounded').ids).toEqual([mate.id]);
  expect(SIM.status(S, z)).toBe('duty');
  expect(
    SIM.teamFor(S, {}, { kind: 'special', leg: CHAINS.jungle.legs[0] }),
    'the best of Security free: he goes'
  ).toEqual([z.id]);
  // a save: an operative nobody knows is refused
  expect(SIM.valid(S)).toBe(true);
  const T = JSON.parse(JSON.stringify(S));
  T.staff.find(p => p.u).u = 'ghost';
  expect(SIM.valid(T)).toBe(false);
});

test('review 7: a save is checked by own keys and whole numbers; a look won at a milestone is kept when its counter falls; a job teaches nobody in training', () => {
  const L = load(),
    { SIM, DEPT_I, LOOKS, CHAINS } = L;
  wreckOnly(CHAINS);
  // names every object inherits pass a truthy lookup: not here
  {
    const S = quiet(SIM, 71);
    S.cells.push({ i: 1, j: 0, key: 'academy', lvl: 1, job: null });
    SIM.setTrain(S, 0, 'low');
    SIM.recruit(S, 'zmeyev', []);
    expect(SIM.valid(S)).toBe(true);
    const bad = f => {
      const T = JSON.parse(JSON.stringify(S));
      f(T);
      return SIM.valid(T);
    };
    for (const d of ['length', 'map', '1', 1.5, -1, 6])
      expect(
        bad(T => {
          T.cells[1].tr.d = d;
        }),
        'tr.d ' + d
      ).toBe(false);
    for (const u of ['constructor', 'toString', '__proto__', 5])
      expect(
        bad(T => {
          T.staff[0].u = u;
        }),
        'u ' + u
      ).toBe(false);
    for (const d of ['length', '0', 2.5])
      expect(
        bad(T => {
          T.staff[0].d = d;
        }),
        'p.d ' + d
      ).toBe(false);
    expect(
      bad(T => {
        T.cells[1].tr.n = 'x';
      })
    ).toBe(false);
  }
  // Yard yellow is won at 6 platforms built: one dismantled later, it is still ours — and its mark stays won
  {
    const S = quiet(SIM, 72),
      need = LOOKS.heli.yard.need.platforms;
    for (let k = 1; k < need; k++) S.cells.push({ i: k, j: 0, key: 'rig', lvl: 1, job: null });
    expect(SIM.lookState(S, 'heli', 'yard').open).toBe(true);
    expect(S.look.got).toEqual([]);
    SIM.tick(S, 10);
    expect(S.look.got).toContain('heli.yard');
    S.cells.pop();
    expect(SIM.lookStat(S).platforms).toBe(need - 1);
    expect(SIM.lookState(S, 'heli', 'yard').open, 'kept').toBe(true);
    const m = SIM.medals(S).find(m => m.k === 'platforms');
    expect(m.tiers.find(t => t.looks.some(k => k.join('.') === 'heli.yard')).got).toBe(true);
    expect(m.have).toBe(need - 1);
    expect(
      S.look.got.some(
        k => LOOKS[k.split('.')[0]][k.split('.')[1]].price || LOOKS[k.split('.')[0]][k.split('.')[1]].special
      ),
      'only milestones are given so'
    ).toBe(false);
  }
  // the one in training is passed over by a job's lesson
  {
    const S = quiet(SIM, 73);
    S.staff = [];
    const a = SIM.enlist(S, DEPT_I.eng, 1);
    a.tr = 3000;
    for (let k = 0; k < 200; k++) SIM.staffJob(S, 'workshop', []);
    expect(a.g).toBe(1);
    const b = SIM.enlist(S, DEPT_I.eng, 1);
    for (let k = 0; k < 200 && b.g === 1; k++) SIM.staffJob(S, 'workshop', []);
    expect(b.g).toBeGreaterThan(1);
    expect(a.g).toBe(1);
  }
});

test('a special operative for every department but Security: each chain brings its own on its last leg, once; Old Frequency waits for Cold Jungle, House Call for Old Frequency', () => {
  const L = load(),
    { SIM, OPERATIVES, CHAINS, SAGA, DEPT_I } = L;
  wreckOnly(CHAINS);
  const want = {
    whale: ['starling', 'ext'],
    wing: ['faulk', 'avi'],
    amber: ['varga', 'avi'],
    unsung: ['nakase', 'avi'],
    ace: ['byers', 'avi'],
    scott: ['braun', 'eng'],
    radio: ['ingram', 'int'],
    house: ['paramore', 'med']
  };
  expect(CHAINS.whale.legs[0], 'new legs after those that were there').toBe(CHAINS.jungle.legs[1] + 1);
  const depts = new Set(Object.values(OPERATIVES).map(O => O.d));
  expect([...depts].sort()).toEqual(['avi', 'eng', 'ext', 'int', 'med', 'sec']);
  const texts = new Set(SAGA.map(l => l.text));
  expect(texts.size, 'no two legs read the same').toBe(SAGA.length);
  for (const id in want) {
    const [key, d] = want[id],
      legs = CHAINS[id].legs.map(i => SAGA[i]);
    expect(legs.length, id).toBeGreaterThanOrEqual(2);
    expect(
      legs.map(l => l.agent || null),
      id
    ).toEqual([...legs.slice(1).map(() => null), key]);
    expect(OPERATIVES[key].d).toBe(d);
    expect(OPERATIVES[key].tough, 'no powers of their own').toBeFalsy();
    expect(Object.keys(legs[0].need)[0], id + ': its department first, so a team is of it').toBe(d);
    expect(CHAINS[id].about).not.toBe(legs[0].text);
    expect(CHAINS[id].gives).toContain(OPERATIVES[key].last);
    const S = quiet(SIM, 80),
      c = SIM.chain(S, id, true);
    let ev = [];
    for (let k = 0; k < legs.length - 1; k++) SIM.sagaDone(S, CHAINS[id].legs[k], ev);
    expect(
      S.staff.some(p => p.u === key),
      id + ': not before the last leg'
    ).toBe(false);
    SIM.sagaDone(S, CHAINS[id].legs[legs.length - 1], (ev = []));
    const p = S.staff.find(p => p.u === key);
    expect([c.step, SIM.chainDone(S, id), p && p.d, p && p.g], id).toEqual([legs.length, true, DEPT_I[d], 5]);
    expect(ev.find(e => e.type === 'operative').key).toBe(key);
    expect(SIM.valid(S)).toBe(true);
  }
  // the radio team comes after Zmeyev, and the doctor after the radio man
  const S = quiet(SIM, 81);
  for (const d of ['int', 'med']) while (SIM.deptLevel(S, DEPT_I[d]) < 3) SIM.enlist(S, DEPT_I[d], 5);

  const ratingOk = m => m.filter(x => x.what !== 'rating');
  expect(ratingOk(SIM.sagaMissing(S, 'radio'))).toEqual([{ what: 'chain', id: 'jungle', need: 2, have: 0 }]);
  SIM.chain(S, 'jungle', true).step = 2;
  expect(ratingOk(SIM.sagaMissing(S, 'radio'))).toEqual([]);
  expect(ratingOk(SIM.sagaMissing(S, 'house'))).toEqual([{ what: 'chain', id: 'radio', need: 2, have: 0 }]);
});

test('Shell Game: a landing party, the jump jet, the oil fence, the rooftop — and Jack "Reaper" Raikovich joins Security', () => {
  const L = load(),
    { SIM, OPERATIVES, CHAINS, SAGA, DEPT_I } = L;
  wreckOnly(CHAINS);
  expect(CHAINS.shell.legs[0], 'new legs after those that were there').toBe(CHAINS.house.legs[1] + 1);
  const legs = CHAINS.shell.legs.map(i => SAGA[i]);
  expect(legs.map(l => l.name)).toEqual(['Deep Dock', 'Jump Jet', 'Oil Fence', 'Rooftop Exfil']);
  expect(SIM.teamNeed({ kind: 'special', leg: CHAINS.shell.legs[0] }), 'the landing party is of Security').toEqual({
    d: DEPT_I.sec,
    n: 3,
    must: true
  });
  expect(legs[1].heli, 'the jet is a job for a gunship').toEqual(['attack']);
  expect(legs.map(l => l.agent || null)).toEqual([null, null, null, 'raikovich']);
  const O = OPERATIVES.raikovich;
  expect([O.first, O.call, O.last, O.d, O.g, !!O.tough]).toEqual(['Jack', 'Reaper', 'Raikovich', 'sec', 5, false]);
  expect(CHAINS.shell.gives).toContain('Raikovich');
  const S = quiet(SIM, 82),
    c = SIM.chain(S, 'shell', true);
  let ev = [];
  for (let k = 0; k < 3; k++) SIM.sagaDone(S, CHAINS.shell.legs[k], ev);
  expect(S.staff.some(p => p.u === 'raikovich')).toBe(false);
  SIM.sagaDone(S, CHAINS.shell.legs[3], (ev = []));
  const p = S.staff.find(p => p.u === 'raikovich');
  expect([c.step, SIM.chainDone(S, 'shell'), p.d, p.g]).toEqual([4, true, DEPT_I.sec, 5]);
  expect(ev.find(e => e.type === 'operative').key).toBe('raikovich');
  expect(SIM.person(p)).toEqual({ first: 'Jack', last: 'Raikovich', name: 'Jack Raikovich', call: 'Reaper' });
  expect(SIM.valid(S)).toBe(true);
});
