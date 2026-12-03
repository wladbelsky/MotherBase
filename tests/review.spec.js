// What the first code review found (2026-12-03): each of these failed before its fix
const { test, expect } = require('./support/harness');

test('time the wallpaper stood still (paused, asleep, hidden) is credited like time away', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => { const S = GAME.S, off0 = S.stats.offline, earned0 = S.stats.earned; GAME.step(0.05, Date.now() + 3 * 3600e3);
    return { off: S.stats.offline - off0, earned: S.stats.earned - earned0, away: GAME.away ? GAME.away.credited : 0, panel: !document.getElementById('away').hidden }; });
  expect(r.off, 'three hours stood still').toBeGreaterThan(3 * 3600 - 5); expect(r.earned).toBeGreaterThan(100); expect(r.away).toBeGreaterThan(3 * 3600 - 5); expect(r.panel, 'and the summary says so').toBe(true);
  // an ordinary frame credits nothing extra
  const o = await wp.run(() => { const S = GAME.S, off0 = S.stats.offline; GAME.step(0.05, S.lastSeen + 50); GAME.step(0.05, S.lastSeen + 4000); return S.stats.offline - off0; }); expect(o).toBe(0);
});

test('a reset game takes the Wallpaper Engine properties again', async ({ wp }) => {
  await wp.boot({ query: '?raids=off&auto=full&doctrine=economy&prog=long' });
  expect(await wp.run(() => [GAME.S.raid.mode, GAME.S.auto.mode, GAME.S.auto.doc, GAME.S.prog])).toEqual(['off', 'full', 'economy', 'long']);
  expect(await wp.run(() => { GAME.reset(); return [GAME.S.raid.mode, GAME.S.auto.mode, GAME.S.auto.doc, GAME.S.prog, GAME.S.cells.length]; })).toEqual(['off', 'full', 'economy', 'long', 1]);
});

test('a click lands even when the bar or the card was drawn again between press and release', async ({ wp }) => {
  await wp.boot(); await wp.run(() => { GAME.S.ops.auto = false; GAME.S.res.money = 50000; UI.refresh(); });
  const press = async (sel, between) => { const b = await wp.page.locator(sel).boundingBox(); await wp.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await wp.page.mouse.down(); await wp.run(between); await wp.page.mouse.up(); };
  await press('#bar [data-res="mat"]', () => UI.refresh());
  expect(await wp.run(() => UI.card && UI.card.type), 'the market opened').toBe('market');
  const mat = await wp.run(() => GAME.S.res.mat);
  await press('#card [data-act="buy"][data-n="10"]', () => { GAME.S.res.money += 120; UI.refresh(); });
  expect(await wp.run(() => GAME.S.res.mat), 'ten bought').toBe(mat + 10);
  // an ordinary click still works, once
  await wp.page.click('#card [data-act="buy"][data-n="10"]'); expect(await wp.run(() => GAME.S.res.mat)).toBe(mat + 20);
  // a press that ends on another button does nothing
  const a = await wp.page.locator('#card [data-act="buy"][data-n="10"]').boundingBox(), b = await wp.page.locator('#card [data-act="buy"][data-n="50"]').boundingBox();
  await wp.page.mouse.move(a.x + 5, a.y + 5); await wp.page.mouse.down(); await wp.page.mouse.move(b.x + 5, b.y + 5); await wp.page.mouse.up();
  expect(await wp.run(() => GAME.S.res.mat)).toBe(mat + 20);
});

test('RESET asked on a monitor that only follows reaches the one that leads; nothing is claimed that did not happen', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => { const S = GAME.S; S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, job: null }); GAME.sync(); GAME.leader = false; const q0 = RADIO.q.length;
    UI.askReset(); document.querySelector('#ask [data-a=y]').click();
    return { cells: GAME.S.cells.length, said: RADIO.q.slice(q0).join('|'), cmd: localStorage.getItem('mb.cmd') }; });
  expect(r.cells, 'not reset here').toBe(2); expect(r.said).not.toContain('Progress reset'); expect(r.cmd).toContain('reset');
  expect(await wp.run(() => { GAME.leader = true; GAME.beat(Date.now() + 2000); return GAME.S.cells.length; }), 'the leader carries it out').toBe(1);
});

test('two helicopters with loads never hover over the same cargo deck at once', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => { const S = GAME.S; S.ops.auto = false; S.res.fuel = 5000;
    S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 1, job: null }, { i: -1, j: 0, key: 'helipad', lvl: 2, job: null });
    S.helis.push({ id: S.ops.nextId++, type: 'medium', i: -1, j: 0, slot: 0, st: 'ready', t: 0, c: null, crew: [] });
    S.board = [0, 1].map(() => ({ id: S.ops.nextId++, kind: 'supply', min: 2, fuel: 5, chance: 1, reward: { mat: 20 }, exp: 1e15 })); GAME.sync(); });
  await wp.sim(0.3);
  await wp.run(() => { const S = GAME.S; S.helis.forEach((h, k) => { GAME.cmd('dispatch', h.id, S.board[0].id); h.c.ok = true; h.c.time = h.t = 100; }); });
  let both = 0, same = 0, near = 1e9;
  for (let t = 0; t < 300; t++) {
    await wp.sim(0.5);
    const s = await wp.run(() => HELIS.list.map(V => ({ ph: V.ph, d: V.drop ? [Math.round(V.drop.x), Math.round(V.drop.y * 10), Math.round(V.drop.z)] : null, p: [V.g.position.x, V.g.position.y, V.g.position.z], st: GAME.S.helis.find(h => h.id === V.id).st })));
    if (s.every(v => v.d)) { both++; if (s[0].d.join() === s[1].d.join()) same++; }
    if (s.every(v => v.ph === 'lower' || v.ph === 'inbound')) near = Math.min(near, Math.hypot(s[0].p[0] - s[1].p[0], s[0].p[2] - s[1].p[2]));
    if (s.every(v => v.st === 'ready' && v.ph === 'parked')) break;
  }
  expect(both, 'both came in with a load at the same time').toBeGreaterThan(5); expect(same, 'each to a place of its own').toBe(0);
});

test('the deck floodlights stay with the command platform when it is built again; a sold helicopter leaves no lights behind', async ({ wp }) => {
  await wp.boot();
  const f = await wp.run(() => { const S = GAME.S; S.ops.auto = false; S.cells.push({ i: 2, j: 0, key: 'helipad', lvl: 1, job: null }, { i: 1, j: 0, key: 'rig', lvl: 1, job: null }); GAME.sync();
    SIM.at(S, 0, 0).job = { to: 2, left: 500, total: 500 }; GAME.sync();   // works on the command platform: its model is made again
    return { first: PLATFORMS[0].key, x: floods.map(l => Math.round(l.position.x)), fl: Math.round(flareLight.position.x) }; });
  expect(f.first, 'the command platform is no longer the first in the list').not.toBe('command');
  expect(f.x.every(x => Math.abs(x) < 30), 'floods at ' + f.x).toBe(true); expect(Math.abs(f.fl), 'the flare light on the command platform\'s own flare').toBeLessThan(40);
  await wp.sim(0.3); const n0 = await wp.run(() => NAV_MATS.length);   // the command platform's own helicopter is on the scene by now
  await wp.run(() => { const S = GAME.S; S.res.money = 1e6; S.res.mat = 1e4; GAME.cmd('buyHeli', 2, 0, 'light'); }); await wp.sim(1);
  const n1 = await wp.run(() => NAV_MATS.length); expect(n1 - n0, 'the lights a helicopter carries').toBe(2);
  await wp.run(() => { const S = GAME.S, h = S.helis[S.helis.length - 1]; h.st = 'ready'; h.t = 0; return GAME.cmd('sellHeli', h.id).ok; }); await wp.sim(1);
  expect(await wp.run(() => [NAV_MATS.length, HELIS.list.length, GAME.S.helis.length])).toEqual([n0, 1, 1]);
});

test('audio sensitivity also sets how loud a sound must be to arm the base', async ({ wp }) => {
  await wp.boot();
  const run = sens => wp.run(sens => { CFG.sens = sens; AUD.armed = false; AUD.since = -1; AUD.heard = -99; const a = new Array(128).fill(0.02); for (let k = 0; k < 240; k++) { AUD.feed(a); AUD.update(1 / 30); } return AUD.armed; }, sens);
  expect(await run(30), 'a murmur at low sensitivity').toBe(false);
  expect(await run(100)).toBe(true);
});

test('a helicopter out of the hangar shows its take-off on a short sortie too', async ({ wp }) => {
  await wp.boot(); await wp.sim(0.3);
  await wp.run(() => { const S = GAME.S, h = S.helis[0], V = HELIS.list[0]; S.ops.auto = false; S.res.fuel = 500;
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 2, fuel: 5, chance: 1, reward: { money: 50 }, exp: 1e15 }];
    HELIS.free(V); HELIS.go(V, 'away'); GAME.cmd('dispatch', h.id, S.board[0].id); h.c.time = h.t = 33; });
  await wp.sim(0.3);
  expect(await wp.run(() => HELIS.list[0].ph)).toBe('spool');
});

test('events do not each write the save; it is still written soon after', async ({ wp }) => {
  await wp.boot();
  const n = await wp.run(() => { const S = GAME.S; S.ops.auto = false; S.board = []; S.helis.forEach(h => { h.st = 'ready'; });
    for (let k = 0; k < 6; k++) S.cells.push({ i: 1 + k, j: 0, key: 'rig', lvl: 0, job: { to: 1, left: 1 + k * 0.5, total: 100 } }); GAME.sync(); GAME.save(Date.now(), true);
    let n = 0; const w = SAVE.write; SAVE.write = function () { n++; return w.apply(this, arguments); };
    __t.sim(4.2); const mid = n; __t.sim(3); SAVE.write = w; return [mid, n, GAME.S.cells.filter(c => c.lvl > 0).length]; });
  expect(n[2]).toBe(7); expect(n[0], 'six platforms finished within four seconds').toBeLessThanOrEqual(3); expect(n[1]).toBeGreaterThanOrEqual(1);
});
