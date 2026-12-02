// The economy and the save, without graphics: js/sim.js and js/save.js run in Node (they touch no DOM, no THREE,
// no clock of their own) on a Map standing in for localStorage.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { test, expect } = require('@playwright/test');

function load() {
  const src = ['sim', 'ops', 'save'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
  return vm.runInNewContext(src + '\n;({ SIM, SAVE, DEFS, PROGRESSION, PRICE, BASE, SIM_V, HELI, CONTRACTS, UNLOAD, SERVICE })', { btoa, atob, escape, unescape });
}
class Store {   // localStorage's shape
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const T0 = Date.UTC(2026, 11, 2, 12), DAY = 86400000;
const rich = S => { S.res.money = 1e9; S.res.mat = 1e9; };
const finish = (SIM, S) => SIM.tick(S, 1e6);   // long enough for any job
/* a new game with the dispatcher off: the tests of the economy and the save count without helicopters flying */
const quiet = (SIM, seed) => { const S = SIM.create(T0, seed); S.ops.auto = false; return S; };

test('a new game earns from its own well and the first rig is affordable in about ten minutes', () => {
  const { SIM } = load(), S = SIM.create(T0, 7);          // as a player gets it: the helicopter flies charters from the start
  expect(SIM.valid(S)).toBe(true);
  expect(SIM.rates(S).oil).toBe(10);
  const cost = SIM.cost(S, 'rig', 1, true);
  expect(SIM.canBuild(S, 1, 0, 'rig').why).toBe('cost');
  let t = 0; while (!SIM.canBuild(S, 1, 0, 'rig').ok && t < 3600) { SIM.tick(S, 10); t += 10; }
  expect(t, 'seconds until the first rig can be paid for').toBeGreaterThan(240);
  expect(t).toBeLessThan(900);
  const r = SIM.build(S, 1, 0, 'rig');
  expect(r.ok).toBe(true);
  expect(S.res.money).toBeGreaterThanOrEqual(0);
  expect(SIM.at(S, 1, 0).lvl, 'a site does nothing yet').toBe(0);
  expect(SIM.rates(S).oil).toBe(10);
  const ev = SIM.tick(S, r.time + 1);
  expect(ev.filter(e => e.type === 'built').length).toBe(1); expect(SIM.rates(S).oil).toBe(40);
  expect(cost.money).toBe(500); expect(cost.mat).toBe(40);
});

test('storage caps the stock, the refinery turns oil into fuel, the surplus is sold', () => {
  const { SIM, PRICE } = load(), S = quiet(SIM, 1);
  S.sell.oil = 1;                                    // sell only what does not fit
  SIM.tick(S, 3600 * 3);
  expect(S.res.oil).toBeCloseTo(SIM.cap(S).oil, 5);
  expect(S.stats.sold.oil).toBeGreaterThan(500);
  expect(S.stats.earned).toBeCloseTo(S.stats.sold.oil * PRICE.oil + S.stats.sold.fuel * PRICE.fuel, 3);
  rich(S); expect(SIM.build(S, 1, 0, 'rig').ok).toBe(true); finish(SIM, S);
  expect(SIM.build(S, 0, 1, 'refinery').ok).toBe(true); finish(SIM, S);
  const f0 = S.stats.sold.fuel, o0 = S.stats.sold.oil; S.res.fuel = 0;
  SIM.tick(S, 600);
  expect(S.res.fuel, 'fuel is made, up to the stock kept').toBeCloseTo(SIM.cap(S).fuel * S.sell.fuel, 5);
  SIM.tick(S, 3600 * 5);
  expect(S.res.fuel).toBeLessThanOrEqual(SIM.cap(S).fuel * S.sell.fuel + 1e-6);
  expect(S.stats.sold.fuel - f0).toBeGreaterThan(100);
  for (const k of ['money', 'oil', 'fuel', 'mat']) expect(S.res[k], k).toBeGreaterThanOrEqual(0);
  expect(S.stats.sold.oil).toBeGreaterThanOrEqual(o0);
});

test('where a platform may go: next to one, not on one, not over the limit, not at a dock\'s pier', () => {
  const { SIM } = load(), S = quiet(SIM, 1); rich(S);
  expect(SIM.canBuild(S, 0, 0, 'rig').why).toBe('taken');
  expect(SIM.canBuild(S, 2, 0, 'rig').why).toBe('apart');
  expect(SIM.canBuild(S, 1, 0, 'command').why).toBe('unique');
  expect(SIM.canBuild(S, 1, 0, 'nonsense').why).toBe('unknown');
  expect(SIM.canBuild(S, 1, 0, 'refinery').why).toBe('need');
  expect(SIM.canBuild(S, 1, 0, 'workshop').miss).toEqual([{ what: 'command', need: 2 }]);
  expect(SIM.build(S, 1, 0, 'storage').ok).toBe(true); finish(SIM, S);
  expect(SIM.build(S, 1, 1, 'dock').ok).toBe(true); finish(SIM, S);
  expect(SIM.canBuild(S, 1, 2, 'rig').why, 'the pier side of a dock').toBe('pier');
  expect(SIM.build(S, 0, 2, 'rig').why).toBe('apart');
  expect(SIM.build(S, 0, 1, 'rig').ok).toBe(true);
  expect(SIM.canBuild(S, 0, -1, 'dock').why, 'a dock needs its own +z side free').toBe('pier');   // (0, 0) is south of it
  for (const [i, j] of [[-1, 0], [-1, 1]]) expect(SIM.build(S, i, j, 'rig').ok).toBe(true);
  expect(S.cells.length).toBe(6);
  expect(SIM.canBuild(S, 2, 0, 'rig').why, 'command level 1 holds six platforms').toBe('limit');
  finish(SIM, S);
  expect(SIM.upgrade(S, 0, 0).ok, 'command to level 2: four platforms stand').toBe(true); finish(SIM, S);
  expect(SIM.limit(S)).toBe(12);
  expect(SIM.canBuild(S, 2, 0, 'workshop').ok).toBe(true);
});

test('an upgrade keeps the module working, costs more each level, stops at three; the workshop speeds jobs up', () => {
  const { SIM } = load(), S = quiet(SIM, 1); rich(S);
  SIM.build(S, 1, 0, 'rig'); finish(SIM, S);
  const c2 = SIM.cost(S, 'rig', 2), c3 = SIM.cost(S, 'rig', 3);
  expect(c3.money).toBeGreaterThan(c2.money);
  const r = SIM.upgrade(S, 1, 0); expect(r.ok).toBe(true);
  expect(SIM.upgrade(S, 1, 0).why).toBe('busy');
  expect(SIM.rates(S).oil, 'still drawing at level 1').toBe(40);
  expect(SIM.tick(S, r.time - 5)).toEqual([]);
  expect(SIM.tick(S, 10)).toEqual([{ type: 'upgraded', i: 1, j: 0, key: 'rig', lvl: 2 }]);
  expect(SIM.rates(S).oil).toBe(90);
  SIM.upgrade(S, 1, 0); finish(SIM, S);
  expect(SIM.upgrade(S, 1, 0).why).toBe('max');
  // the workshop: jobs run faster, things cost less
  for (const [i, j, k] of [[-1, 0, 'rig'], [0, 1, 'rig'], [0, -1, 'rig']]) SIM.build(S, i, j, k); finish(SIM, S);
  SIM.upgrade(S, 0, 0); finish(SIM, S);
  const before = SIM.cost(S, 'storage', 1, true);
  expect(SIM.build(S, 2, 0, 'workshop').ok).toBe(true); finish(SIM, S);
  const after = SIM.cost(S, 'storage', 1, true);
  expect(after.money).toBeLessThan(before.money * 1.6);          // one platform more makes the base dearer, the discount takes 5 % off
  const j = SIM.build(S, 1, 1, 'storage'); let t = 0; while (SIM.at(S, 1, 1).job && t < 1e5) { SIM.tick(S, 1); t++; }
  expect(t).toBeLessThan(j.time); expect(t).toBeGreaterThan(j.time / 1.2);
});

test('progression difficulty scales costs, times and thresholds — never income, never a job under way', () => {
  const { SIM, PROGRESSION } = load();
  const at = name => { const S = quiet(SIM, 1); SIM.setProgression(S, name); return S; };
  const std = at('standard'), rel = at('relaxed'), mar = at('marathon');
  for (const [key, lvl, site] of [['rig', 1, true], ['refinery', 2, false], ['command', 3, false]]) {
    const c = SIM.cost(std, key, lvl, site), t = SIM.time(std, key, lvl, site);
    expect(SIM.cost(rel, key, lvl, site).money).toBeLessThan(c.money); expect(SIM.cost(mar, key, lvl, site).money).toBeGreaterThan(c.money * 2);
    expect(SIM.cost(mar, key, lvl, site).mat).toBeGreaterThan(c.mat * 2);
    expect(SIM.time(rel, key, lvl, site)).toBeLessThanOrEqual(Math.ceil(t * 0.5)); expect(SIM.time(mar, key, lvl, site)).toBe(t * 4);
  }
  expect(SIM.missing(mar, 'command', 2)).toEqual([{ what: 'platforms', need: 6 }]);
  expect(SIM.missing(rel, 'command', 2)).toEqual([{ what: 'platforms', need: 3 }]);
  for (const S of [std, rel, mar]) SIM.tick(S, 600);
  expect(rel.res.oil).toBe(std.res.oil); expect(mar.res.oil).toBe(std.res.oil);          // income is the same
  expect(SIM.setProgression(std, 'nonsense').ok).toBe(false);
  // a job keeps the terms it started with
  rich(std); const r = SIM.build(std, 1, 0, 'rig'); SIM.setProgression(std, 'marathon');
  expect(SIM.at(std, 1, 0).job.left).toBe(r.time);
  expect(SIM.tick(std, r.time + 1).length).toBe(1);
  expect(SIM.cost(std, 'rig', 2).money).toBe(Math.ceil(1500 * PROGRESSION.marathon.cost / 10) * 10);
});

test('time away is credited up to the cap; a clock set back credits nothing and never moves lastSeen back', () => {
  const { SIM } = load(), S = quiet(SIM, 1); S.sell.oil = 0;
  const a = SIM.resume(S, T0 + 3600e3);
  expect(a.credited).toBe(3600); expect(a.capped).toBe(false); expect(a.gain.money).toBeGreaterThan(500);
  expect(S.stats.offline).toBe(3600); expect(S.stats.played).toBeCloseTo(0, 6);
  const money = S.res.money, b = SIM.resume(S, T0 + 3600e3 + 30 * DAY);
  expect(b.capped).toBe(true); expect(b.credited).toBe(8 * 3600);
  expect(S.res.money - money).toBeCloseTo(8 * 60 * (6 * 3 + 2 * 9), 0);   // eight hours of the well: 6 oil and 2 fuel a minute, all of it sold
  const seen = S.lastSeen, m2 = S.res.money, c = SIM.resume(S, T0 - 5 * DAY);
  expect(c.credited).toBe(0); expect(S.res.money).toBe(m2); expect(S.lastSeen).toBe(seen);
  // a job ends while away, and what it adds counts from then on
  const S2 = quiet(SIM, 1); rich(S2); const r = SIM.build(S2, 1, 0, 'rig');
  const d = SIM.resume(S2, T0 + (r.time + 600) * 1000);
  expect(d.events.map(e => e.type)).toEqual(['built']);
  expect(SIM.rates(S2).oil).toBe(40);
});

test('the same state and the same time give the same result, whatever the step', () => {
  const { SIM } = load(), run = step => { const S = quiet(SIM, 3); rich(S); SIM.build(S, 1, 0, 'rig'); SIM.build(S, 0, 1, 'storage'); for (let t = 0; t < 7200; t += step) SIM.tick(S, step); return S; };
  const a = run(0.05 * 20), b = run(60), c = run(7200);
  for (const k of ['oil', 'fuel', 'mat']) { expect(b.res[k]).toBeCloseTo(a.res[k], 3); expect(c.res[k]).toBeCloseTo(a.res[k], 3); }
  expect(Math.abs(b.stats.earned - a.stats.earned)).toBeLessThan(a.stats.earned * 0.01);
  expect(Math.abs(c.stats.earned - a.stats.earned)).toBeLessThan(a.stats.earned * 0.01);
  expect(SIM.random(quiet(SIM, 5))).toBe(SIM.random(quiet(SIM, 5)));
});

test('saving: two slots in turn, the newer valid one loads, a torn write costs one save', () => {
  const { SIM, SAVE } = load(), st = new Store(); SAVE.use(st);
  expect(SAVE.load(T0, SIM.valid).state).toBe(null);
  const S = quiet(SIM, 1);
  expect(SAVE.write(S, T0)).toBe(true);
  expect(SAVE.write(S, T0 + 1000), 'nothing changed').toBe(false);
  S.res.money = 111; SAVE.write(S, T0 + 2000); S.res.money = 222; SAVE.write(S, T0 + 3000);
  expect(st.getItem('mb.a')).not.toBe(null); expect(st.getItem('mb.b')).not.toBe(null);
  SAVE.use(st); let r = SAVE.load(T0 + 4000, SIM.valid);
  expect(r.state.res.money).toBe(222); expect(r.from).toBe('slot'); expect(r.recovered).toBe(false);
  // the newest slot is cut short: the other one loads, the broken one is set aside
  const newest = JSON.parse(st.getItem('mb.a')).seq > JSON.parse(st.getItem('mb.b')).seq ? 'mb.a' : 'mb.b';
  st.setItem(newest, st.getItem(newest).slice(0, 80));
  SAVE.use(st); r = SAVE.load(T0 + 5000, SIM.valid);
  expect(r.state.res.money).toBe(111); expect(r.from).toBe('slot');
  expect([...st.m.keys()].some(k => k.startsWith('mb.corrupt.'))).toBe(true);
  // writing goes on after the higher seq, so the next save is the newest again
  r.state.res.money = 333; SAVE.write(r.state, T0 + 6000);
  SAVE.use(st); expect(SAVE.load(T0 + 7000, SIM.valid).state.res.money).toBe(333);
});

test('saving: both slots broken → the newest snapshot; a broken save is never overwritten by a new game', () => {
  const { SIM, SAVE } = load(), st = new Store(); SAVE.use(st);
  const S = quiet(SIM, 1);
  for (let d = 0; d < 10; d++) { S.res.money = 1000 + d; SAVE.write(S, T0 + d * DAY); S.res.money += 0.5; SAVE.write(S, T0 + d * DAY + 3600e3); }
  const snaps = SAVE.snapshots();
  expect(snaps.filter(s => s.kind === 'd').length, 'seven daily snapshots kept').toBe(7);
  expect(snaps.filter(s => s.kind === 'w').length).toBeGreaterThanOrEqual(2);
  expect(snaps.filter(s => s.kind === 'w').length).toBeLessThanOrEqual(4);
  expect(snaps[0].state.res.money, 'the day\'s snapshot is the state the day began with').toBe(1009);
  st.setItem('mb.a', '{"seq":99,"sum":"00000000","data":"{}"}'); st.setItem('mb.b', 'garbage');
  SAVE.use(st); const r = SAVE.load(T0 + 11 * DAY, SIM.valid);
  expect(r.from).toBe('snapshot'); expect(r.recovered).toBe(true); expect(r.state.res.money).toBe(1009);
  expect([...st.m.keys()].filter(k => k.startsWith('mb.corrupt.')).length).toBe(2);
  // nothing readable at all: no state, and the wreck is kept
  const st2 = new Store(); st2.setItem('mb.a', 'garbage'); SAVE.use(st2);
  const r2 = SAVE.load(T0, SIM.valid);
  expect(r2.state).toBe(null); expect(r2.recovered).toBe(true);
  expect([...st2.m.values()]).toContain('garbage');
  // a well-formed envelope round a state that cannot run counts as broken too
  const st3 = new Store(); SAVE.use(st3); SAVE.write({ v: 1, res: { money: -5 } }, T0);
  SAVE.use(st3); expect(SAVE.load(T0, SIM.valid).state).toBe(null);
});

test('saving: an older schema is migrated, with a snapshot taken first', () => {
  const { SIM, SAVE, SIM_V } = load(), st = new Store(); SAVE.use(st);
  const old = quiet(SIM, 1); old.v = 0; delete old.sell; old.res.money = 77;
  SAVE.write(old, T0);
  SAVE.MIGRATIONS[0] = s => { s.v = 1; s.sell = { oil: 0.1, fuel: 0.5 }; return s; };
  SAVE.use(st); const r = SAVE.load(T0 + 1000, SIM.valid);
  expect(r.migrated).toBe(true); expect(r.state.v).toBe(SIM_V); expect(r.state.sell.oil).toBe(0.1); expect(r.state.res.money).toBe(77);
  const pre = SAVE.snapshots().filter(s => s.kind === 'm');
  expect(pre.length).toBe(1); expect(pre[0].state.v).toBe(0);
});

test('restore, reset and the save code', () => {
  const { SIM, SAVE } = load(), st = new Store(); SAVE.use(st);
  const S = quiet(SIM, 1); S.res.money = 500; SAVE.write(S, T0);
  S.res.money = 9000; SAVE.write(S, T0 + DAY);
  const first = SAVE.snapshots().filter(s => s.kind === 'd').pop();
  const back = SAVE.restore(first.key, S, T0 + DAY + 1);
  expect(back.res.money).toBe(500);
  SAVE.use(st); expect(SAVE.load(T0 + DAY + 2, SIM.valid).state.res.money).toBe(500);
  expect(SAVE.snapshots().some(s => s.kind === 'm' && s.state.res.money === 9000), 'what was there before the restore is kept').toBe(true);
  SAVE.reset(back, T0 + 2 * DAY);
  SAVE.use(st); expect(SAVE.load(T0 + 2 * DAY, SIM.valid).from, 'after a reset the snapshots are still there').toBe('snapshot');
  // the code
  const G = quiet(SIM, 9); G.res.money = 12345.5; G.ext.note = 'Ортега — ñ';
  const code = SAVE.exportCode(G);
  expect(code).toMatch(/^MB1\.[A-Za-z0-9+/=]+\.[0-9a-f]{8}$/);
  expect(SAVE.importCode(code, SIM.valid).state).toEqual(JSON.parse(JSON.stringify(G)));
  expect(SAVE.importCode('  ' + code.slice(0, 40) + '\n' + code.slice(40) + ' ', SIM.valid).state.res.money).toBe(12345.5);
  expect(SAVE.importCode(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0'), SIM.valid).error).toBe('checksum');
  expect(SAVE.importCode('hello', SIM.valid).error).toBe('format');
  expect(SAVE.importCode(SAVE.exportCode({ v: 1 }), SIM.valid).error).toBe('state');
  expect(code.length, 'a new game fits a text property comfortably').toBeLessThan(1700);
});

// ---- flight operations (js/ops.js) ----
test('a new game has a light helicopter and a board; it flies a contract and is paid when it has unloaded', () => {
  const { SIM, UNLOAD, SERVICE } = load(), S = SIM.create(T0, 11);
  expect(S.helis.map(h => [h.type, h.st, h.i, h.j])).toEqual([['light', 'ready', 0, 0]]);
  expect(S.board.length).toBe(3);
  const ev = SIM.tick(S, 5);
  expect(ev.map(e => e.type)).toEqual(['launch']);
  const h = S.helis[0], c = h.c, money = S.res.money, mat = S.res.mat, people = S.people.n, intel = S.ops.intel;
  expect(h.st).toBe('out'); expect(S.board.length, 'the slot is filled again').toBe(3);
  c.ok = true; S.ops.auto = false;
  const sold = () => S.stats.sold.oil * 3 + S.stats.sold.fuel * 9, s0 = sold();
  let e2 = SIM.tick(S, c.time - 1); expect(e2).toEqual([]);
  e2 = SIM.tick(S, 2); expect(e2.map(e => e.type)).toEqual(['landed']); expect(h.st).toBe('unload');
  expect(S.res.money - money, 'nothing credited on landing').toBeCloseTo(sold() - s0, 6);
  e2 = SIM.tick(S, UNLOAD); expect(e2.map(e => e.type)).toEqual(['unloaded']); expect(h.st).toBe('service');
  const got = (S.res.money - money - (sold() - s0)) + (S.res.mat - mat) + (S.people.n - people) + (S.ops.intel - intel);
  expect(got, 'the reward arrives with the unloading').toBeGreaterThan(0);
  expect(e2[0].reward).toEqual(c.reward);
  SIM.tick(S, SERVICE + 1); expect(h.st).toBe('ready'); expect(S.ops.flown).toBe(1);
});

test('which helicopter flies what, and what a contract comes to for it', () => {
  const { SIM, HELI } = load(), S = quiet(SIM, 3), mk = type => ({ id: 99, type, st: 'ready' });
  const c = { id: 1, kind: 'supply', min: 10, fuel: 16, chance: 0.9, reward: { mat: 30 } }, cash = { id: 2, kind: 'cash', min: 10, fuel: 16, chance: 0.9, reward: { money: 500 } },
    esc = { id: 3, kind: 'combat', min: 10, fuel: 16, chance: 0.8, reward: { money: 1300 } }, crew = { id: 4, kind: 'recruit', min: 10, fuel: 16, chance: 0.9, reward: { people: 2, money: 100 } };
  expect(['light', 'medium', 'heavy', 'attack'].map(t => SIM.fits(mk(t), c))).toEqual([true, true, true, false]);
  expect(['light', 'medium', 'heavy', 'attack'].map(t => SIM.fits(mk(t), esc))).toEqual([false, false, false, true]);
  expect(SIM.fits(mk('attack'), cash)).toBe(true); expect(SIM.fits(mk('attack'), crew)).toBe(false);
  const m = SIM.sortie(S, mk('medium'), c), l = SIM.sortie(S, mk('light'), c), hv = SIM.sortie(S, mk('heavy'), c);
  expect(m).toEqual({ time: 600, fuel: 16, reward: { mat: 30 }, chance: 0.9 });
  expect(l.time).toBeLessThan(m.time); expect(l.fuel).toBeLessThan(m.fuel); expect(l.reward.mat).toBe(18);
  expect(hv.time).toBeGreaterThan(m.time); expect(hv.reward.mat).toBe(66); expect(hv.fuel).toBe(32);
  expect(SIM.sortie(S, mk('heavy'), crew).reward.people).toBe(3);
  // the difficulty stretches the flight and the fuel, never the pay
  SIM.setProgression(S, 'marathon'); const mm = SIM.sortie(S, mk('medium'), c);
  expect(mm.time).toBe(2400); expect(mm.fuel).toBe(40); expect(mm.reward).toEqual(m.reward);
  expect(Object.keys(HELI)).toEqual(['light', 'medium', 'heavy', 'attack']);
});

test('no fuel, no flight; a manual dispatch; a failed sortie brings nothing and ends in repair', () => {
  const { SIM } = load(), S = quiet(SIM, 5), h = S.helis[0], c = S.board.find(c => SIM.fits(h, c));
  S.res.fuel = 0;
  expect(SIM.dispatch(S, h.id, c.id).why).toBe('fuel');
  S.ops.auto = true; expect(SIM.tick(S, 5).filter(e => e.type === 'launch')).toEqual([]); S.ops.auto = false;
  S.res.fuel = 500; const fuel = S.res.fuel, r = SIM.dispatch(S, h.id, c.id);
  expect(r.ok).toBe(true); expect(S.res.fuel).toBe(fuel - r.sortie.fuel);
  expect(SIM.dispatch(S, h.id, S.board[0].id).why).toBe('busy');
  expect(SIM.dispatch(S, 12345, 1).why).toBe('unknown');
  h.c.ok = false; const before = JSON.stringify([S.res.mat, S.people, S.ops.intel]), earned = S.stats.earned;
  const ev = SIM.tick(S, h.c.time + 25);
  expect(ev.map(e => [e.type, e.ok])).toEqual([['landed', false], ['unloaded', false]]);
  expect(JSON.stringify([S.res.mat, S.people, S.ops.intel])).toBe(before);
  expect(S.stats.earned - earned).toBeCloseTo((S.stats.sold.oil * 3 + S.stats.sold.fuel * 9) - 0, -6);   // only what was sold
  expect(h.st).toBe('repair'); expect(S.ops.failed).toBe(1);
  SIM.tick(S, 300); expect(h.st).toBe('ready');
});

test('away: what is in the air comes home and is paid, nothing new takes off', () => {
  const { SIM } = load(), S = SIM.create(T0, 8);
  SIM.tick(S, 5); expect(S.helis[0].st).toBe('out'); S.helis[0].c.ok = true;
  const a = SIM.resume(S, T0 + 6 * 3600e3);
  expect(a.events.filter(e => e.type === 'unloaded').length).toBe(1);
  expect(a.events.filter(e => e.type === 'launch').length).toBe(0);
  expect(S.helis[0].st).toBe('ready'); expect(S.ops.flown).toBe(1);
  expect(S.board.every(c => c.exp > S.t), 'the board is fresh').toBe(true);
  expect(SIM.tick(S, 5).filter(e => e.type === 'launch').length, 'back at the screen it flies again').toBe(1);
});

test('the fleet follows what stands; recruits fill the quarters, the rest wait in reserve', () => {
  const { SIM } = load(), S = quiet(SIM, 2); rich(S);
  SIM.build(S, 1, 0, 'helipad'); expect(S.helis.length, 'a site bases nothing').toBe(1);
  finish(SIM, S); expect(S.helis.map(h => h.type)).toEqual(['light', 'medium']);
  rich(S); SIM.upgrade(S, 1, 0); finish(SIM, S); expect(S.helis.map(h => h.type).sort()).toEqual(['light', 'light', 'medium']);
  rich(S); SIM.upgrade(S, 1, 0); finish(SIM, S); expect(S.helis.filter(h => h.i === 1).map(h => h.type)).toEqual(['heavy', 'medium', 'attack']);
  expect(new Set(S.helis.map(h => h.id)).size).toBe(4);
  // an escort contract can come up once an attack helicopter is based
  let kinds = new Set(); for (let k = 0; k < 200; k++) kinds.add(SIM.offer(S).kind);
  expect([...kinds].sort()).toEqual(['cash', 'combat', 'recon', 'recruit', 'supply']);
  // people
  expect(SIM.staffCap(S)).toBe(6); expect(S.people).toEqual({ n: 4, reserve: 0 });
  SIM.credit(S, { people: 5 }); expect(S.people).toEqual({ n: 6, reserve: 3 });
  rich(S); SIM.build(S, 0, 1, 'quarters'); finish(SIM, S); SIM.tick(S, 5);
  expect(S.people).toEqual({ n: 9, reserve: 0 });
  // materials beyond the store's room stay on the quay
  S.res.mat = SIM.cap(S).mat - 5; SIM.credit(S, { mat: 50 }); expect(S.res.mat).toBe(SIM.cap(S).mat);
});

test('the dispatcher prefers what the priority asks for; the same game whatever the step', () => {
  const { SIM } = load();
  const S = quiet(SIM, 4), h = S.helis[0];
  S.board = [{ id: 901, kind: 'cash', min: 10, fuel: 5, chance: 0.95, reward: { money: 400 }, exp: 1e9 }, { id: 902, kind: 'supply', min: 10, fuel: 5, chance: 0.95, reward: { mat: 40 }, exp: 1e9 },
    { id: 903, kind: 'recruit', min: 10, fuel: 5, chance: 0.95, reward: { people: 2, money: 50 }, exp: 1e9 }];
  const pickFor = p => { const T = JSON.parse(JSON.stringify(S)); SIM.setPrio(T, p); T.ops.auto = true; T.res.fuel = 100; T.res.mat = 60; const ev = SIM.tick(T, 5); return ev.find(e => e.type === 'launch').kind; };
  expect(pickFor('money')).toBe('cash'); expect(pickFor('mat')).toBe('supply'); expect(pickFor('people')).toBe('recruit');
  expect(SIM.setPrio(S, 'nonsense').ok).toBe(false);
  const run = step => { const G = SIM.create(T0, 21); for (let t = 0; t < 5400; t += step) SIM.tick(G, step); return G; };
  const a = run(1), b = run(60), c = run(5400);
  expect(b.ops.flown).toBe(a.ops.flown); expect(c.ops.flown).toBe(a.ops.flown); expect(a.ops.flown).toBeGreaterThan(3);
  expect(b.rng).toBe(a.rng); expect(c.rng).toBe(a.rng);
  expect(b.res.money).toBeCloseTo(a.res.money, 3); expect(c.res.money).toBeCloseTo(a.res.money, 3);
  expect(JSON.stringify(c.helis)).toBe(JSON.stringify(a.helis).replace(/"t":[\d.e-]+/g, m => m));
});

test('a save from before the helicopters is migrated: a fleet, a board, the crew', () => {
  const { SIM, SAVE, SIM_V } = load(), st = new Store(); SAVE.use(st);
  const old = { v: 1, created: T0, lastSeen: T0, t: 5000, rng: 77, prog: 'long', res: { money: 900, oil: 10, fuel: 3, mat: 60 }, sell: { oil: 0.1, fuel: 0.5 },
    cells: [{ i: 0, j: 0, key: 'command', lvl: 2, job: null }, { i: 1, j: 0, key: 'helipad', lvl: 2, job: null }, { i: 0, j: 1, key: 'rig', lvl: 0, job: { to: 1, left: 50, total: 200 } }],
    stats: { earned: 0, spent: 5000, sold: { oil: 0, fuel: 0 }, built: 2, played: 5000, offline: 0 }, ext: {} };
  expect(SIM.valid(old)).toBe(true);
  SAVE.write(old, T0); SAVE.use(st);
  const r = SAVE.load(T0 + 1000, SIM.valid);
  expect(r.migrated).toBe(true); expect(r.state.v).toBe(SIM_V); expect(SIM.valid(r.state)).toBe(true);
  expect(r.state.helis.map(h => h.type)).toEqual(['light', 'medium', 'light']);
  expect(r.state.board.length).toBe(4); expect(r.state.res.money).toBe(900); expect(r.state.prog).toBe('long');
  expect(SAVE.snapshots().filter(s => s.kind === 'm').length, 'the old save is kept as a snapshot').toBe(1);
  expect(SIM.tick(r.state, 100).some(e => e.type === 'built')).toBe(true);
});
