// The game in the page: the scene follows the state, the state survives a reload, a broken save is recovered
const { test, expect } = require('./support/harness');
const view = () => PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}`).sort();

test('a platform goes up as a building site, becomes its module, and an upgrade swaps the model', async ({ wp }) => {
  await wp.boot();
  expect(await wp.run(view)).toEqual(['0,0:command1']);
  expect(await wp.run(() => GAME.build(1, 0, 'rig').why)).toBe('cost');
  const r = await wp.run(() => { GAME.S.res.money = 1e6; GAME.S.res.mat = 1e6; return GAME.build(1, 0, 'rig'); });
  expect(r.ok).toBe(true);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:site1']);
  expect(await wp.run(() => BRIDGES.length)).toBe(1);
  await wp.sim(r.time + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig1']);
  expect(await wp.run(() => GAME.events.map(e => e.type))).toEqual(['built']);
  const u = await wp.run(() => GAME.upgrade(1, 0));
  expect(await wp.run(view), 'the old model stands while it is upgraded').toEqual(['0,0:command1', '1,0:rig1']);
  await wp.sim(u.time + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig2']);
  expect(await wp.run(() => { __t.render(); return BOUNDS.viewH; })).toBeGreaterThan(125);
});

test('the base is still there after a reload, with the time away credited', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => { GAME.S.res.money = 1e6; GAME.S.res.mat = 1e6; GAME.build(0, 1, 'storage'); GAME.build(-1, 0, 'helipad'); });
  await wp.sim(1200);
  const before = await wp.run(() => ({ view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}`).sort(), money: GAME.S.res.money, seq: SAVE.seq }));
  expect(before.view).toEqual(['-1,0:helipad1', '0,0:command1', '0,1:storage1']);
  await wp.page.clock.setFixedTime(new Date('2026-06-21T14:00:00Z'));   // two hours later
  await wp.reload();
  const after = await wp.run(() => ({ view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}`).sort(), money: GAME.S.res.money, away: GAME.away, recovered: GAME.recovered }));
  expect(after.view).toEqual(before.view);
  expect(after.away.credited).toBe(7200);
  expect(after.money, 'two hours of the well').toBeGreaterThan(before.money + 3000);
  expect(after.recovered).toBe(false);
});

test('a broken save is set aside and the snapshot comes back; the save code round-trips; a test layout saves nothing', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => { GAME.S.res.money = 4242; GAME.save(Date.now(), true); });
  const code = await wp.run(() => GAME.exportCode());
  await wp.run(() => { localStorage.setItem('mb.a', 'broken'); localStorage.setItem('mb.b', '{"also":"broken"}'); });
  await wp.reload();
  const r = await wp.run(() => ({ recovered: GAME.recovered, n: PLATFORMS.length, corrupt: Object.keys(localStorage).filter(k => k.startsWith('mb.corrupt.')).length, valid: SIM.valid(GAME.S) }));
  expect(r).toEqual({ recovered: true, n: 1, corrupt: 2, valid: true });
  expect(await wp.run(c => GAME.importCode(c).state.res.money, code)).toBe(4242);
  expect(await wp.run(() => GAME.S.res.money)).toBe(4242);
  expect(await wp.run(() => GAME.importCode('MB1.nonsense.00000000').error)).toBeTruthy();
  // ?base= shows models only
  await wp.run(() => { GAME.S.res.money = 777; GAME.save(Date.now(), true); });
  await wp.boot({ query: '?base=demo&lvl=1' });
  expect(await wp.run(() => ({ on: GAME.on, n: PLATFORMS.length }))).toEqual({ on: false, n: 11 });
  await wp.sim(30);
  await wp.boot();
  expect(await wp.run(() => GAME.S.res.money)).toBeGreaterThanOrEqual(777);
});
