// The game in the page: the scene follows the state, a platform goes up stage by stage, the state survives a
// reload, a broken save is recovered
const { test, expect, Wallpaper } = require('./support/harness');
const view = () => PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}${p.stage != null ? '@' + p.stage : ''}${p.works ? '+works' : ''}`).sort();

test('a platform goes up stage by stage, becomes its module, and an upgrade puts works on the standing model', async ({ wp }) => {
  await wp.boot();
  expect(await wp.run(view)).toEqual(['0,0:command1']);
  expect(await wp.run(() => GAME.build(1, 0, 'rig').why)).toBe('cost');
  const r = await wp.run(() => { GAME.S.res.money = 1e6; GAME.S.res.mat = 1e6; return GAME.build(1, 0, 'rig'); });
  expect(r.ok).toBe(true);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig1@0']);
  expect(await wp.run(() => BRIDGES.length), 'no gangway to bare legs').toBe(0);
  const n = await wp.run(() => stageCount('rig'));
  expect(n).toBeGreaterThanOrEqual(7);
  const seen = [];
  for (let t = 0; t < r.time - 1; t += r.time / 40) {
    await wp.sim(r.time / 40);
    const s = await wp.run(() => { const P = PLATFORMS.find(p => p.i === 1); return { stage: P.stage, deck: P.deck, bridges: BRIDGES.length, barge: !!P.group.getObjectByName('ship'), towers: P.group.children.filter(c => c.name === 'crane' && c.position.y > MAIN_Y + 30).length }; });
    if (s.stage == null) break;
    if (seen[seen.length - 1] !== s.stage) seen.push(s.stage);
    expect(s.bridges, 'a gangway once the deck is on').toBe(s.stage >= 2 ? 1 : 0);
    expect(s.barge, 'the works barge is alongside until the deck is on').toBe(s.stage <= 2);
    expect(s.towers, 'then two tower cranes').toBe(s.stage <= 2 ? 0 : 2);
  }
  expect(seen).toEqual([...Array(n).keys()].slice(seen[0]));
  await wp.sim(r.time / 20 + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig1']);
  expect(await wp.run(() => { const g = PLATFORMS.find(p => p.i === 1).group; return { ev: GAME.events.map(e => e.type).filter(t => t === 'built' || t === 'upgraded'), ship: !!g.getObjectByName('ship'), towers: g.children.filter(c => c.name === 'crane' && c.position.y > MAIN_Y + 30).length }; })).toEqual({ ev: ['built'], ship: false, towers: 0 });
  const u = await wp.run(() => GAME.upgrade(1, 0));
  expect(await wp.run(view), 'the old model stands, with works on it').toEqual(['0,0:command1', '1,0:rig1+works']);
  await wp.sim(u.time + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig2']);
  expect(await wp.run(() => { __t.render(); return BOUNDS.viewH; })).toBeGreaterThan(125);
});

test('a platform looks the same every time it is rebuilt', async ({ wp }) => {
  await wp.boot();
  const sig = () => { const P = PLATFORMS[0]; let n = 0, s = 0; P.group.traverse(o => { if (o.isMesh) { const p = o.geometry.attributes.position; n += p.count; for (let i = 0; i < p.array.length; i += 31) s += p.array[i]; } }); return [n, Math.round(s)]; };
  const a = await wp.run(sig);
  await wp.run(() => { const P = PLATFORMS[0]; removePlatform(P); addPlatform('command', 1, 0, 0, {}); linkBase(); });
  expect(await wp.run(sig)).toEqual(a);
  await wp.reload();
  expect(await wp.run(sig)).toEqual(a);
});

test('the base is still there after a reload, with the time away credited and a build where its time puts it', async ({ wp }) => {
  await wp.boot();
  const j = await wp.run(() => { GAME.S.res.money = 1e6; GAME.S.res.mat = 1e6; GAME.build(0, 1, 'storage'); GAME.build(-1, 0, 'helipad'); GAME.S.sell.oil = 0; return GAME.build(0, -1, 'refinery'); });
  expect(j.why, 'a refinery needs a rig').toBe('need');
  await wp.sim(60);
  const before = await wp.run(() => ({ view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}`).sort(), stage: PLATFORMS.find(p => p.key === 'storage').stage, money: GAME.S.res.money }));
  expect(before.view).toEqual(['-1,0:helipad1', '0,0:command1', '0,1:storage1']);
  await wp.reload();
  expect(await wp.run(() => PLATFORMS.find(p => p.key === 'storage').stage), 'the same stage after a reload').toBe(before.stage);
  await wp.page.clock.setFixedTime(new Date('2026-06-21T14:00:00Z'));   // two hours later
  await wp.reload();
  const after = await wp.run(() => ({ view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}${p.stage != null ? '@' : ''}`).sort(), money: GAME.S.res.money, away: GAME.away, recovered: GAME.recovered }));
  expect(after.view, 'both were finished while away').toEqual(['-1,0:helipad1', '0,0:command1', '0,1:storage1']);
  expect(after.away.credited).toBe(7200);
  expect(after.away.events.filter(e => e.type === 'built').length).toBe(2);
  expect(after.money, 'two hours of the well').toBeGreaterThan(before.money + 1500);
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
  expect(await wp.run(() => ({ on: GAME.on, n: PLATFORMS.length, hud: document.getElementById('hud').hidden }))).toEqual({ on: false, n: 14, hud: true });
  await wp.sim(30);
  await wp.boot();
  expect(await wp.run(() => GAME.S.res.money)).toBeGreaterThanOrEqual(777);
});

test('two monitors over one storage: one leads and saves, the other follows, sends its clicks, and takes over when the leader is gone', async ({ wp, page }) => {
  await wp.boot();
  const p2 = await page.context().newPage(), errs = []; p2.on('pageerror', e => errs.push(String(e))); p2.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const w2 = new Wallpaper(p2, errs); await w2.boot({ keep: true });
  const slots = () => wp.run(() => [localStorage.getItem('mb.a'), localStorage.getItem('mb.b')].join('|').length + ':' + JSON.parse(localStorage.getItem('mb.a')).seq + ':' + JSON.parse(localStorage.getItem('mb.b') || '{"seq":0}').seq);
  expect(await wp.run(() => [GAME.leader, GAME.id.length > 4])).toEqual([true, true]);
  expect(await w2.run(() => [GAME.leader, PLATFORMS.length, GAME.S.staff.length])).toEqual([false, 1, 4]);
  expect(await w2.run(() => GAME.id)).not.toBe(await wp.run(() => GAME.id));
  expect(await w2.run(() => GAME.S.created), 'the same game').toBe(await wp.run(() => GAME.S.created));
  // the follower plays along and writes no save
  const s0 = await slots();
  await w2.sim(40); expect(await slots(), 'a follower leaves the slots alone').toBe(s0);
  expect(await w2.run(() => [GAME.save(Date.now(), true), HELIS.list.length])).toEqual([false, 1]);
  // the leader's save reaches the follower on its beat
  await wp.run(() => { GAME.S.res.money = 5000; GAME.S.res.mat = 500; GAME.save(Date.now(), true); });
  expect(await w2.run(() => { GAME.beat(Date.now()); return [Math.round(GAME.S.res.money), GAME.leader]; })).toEqual([5000, false]);
  // a click on the follower's monitor: done on its copy at once, carried out by the leader
  const r = await w2.run(() => { const r = GAME.build(1, 0, 'rig'); return [r.ok, PLATFORMS.length, JSON.parse(localStorage.getItem('mb.cmd')).length]; });
  expect(r).toEqual([true, 2, 1]);
  expect(await wp.run(() => { GAME.beat(Date.now()); return [PLATFORMS.length, SIM.at(GAME.S, 1, 0).key, localStorage.getItem('mb.cmd'), Math.round(GAME.S.res.money)]; })).toEqual([2, 'rig', null, 4500]);
  expect(await w2.run(() => { GAME.beat(Date.now()); return [PLATFORMS.length, Math.round(GAME.S.res.money)]; })).toEqual([2, 4500]);
  // a command that is not one is not run
  await w2.run(() => localStorage.setItem('mb.cmd', JSON.stringify([{ fn: 'reset', args: [] }, { fn: 'constructor', args: [] }, 'x'])));
  expect(await wp.run(() => { GAME.beat(Date.now()); return [PLATFORMS.length, localStorage.getItem('mb.cmd')]; })).toEqual([2, null]);
  // the leader's heartbeat stops (its monitor went away): the follower takes the lead from the last save
  await p2.clock.setFixedTime(new Date('2026-06-21T12:00:10Z'));
  expect(await w2.run(() => { GAME.beat(Date.now()); return [GAME.leader, PLATFORMS.length, GAME.save(Date.now(), true)]; })).toEqual([true, 2, true]);
  await wp.page.clock.setFixedTime(new Date('2026-06-21T12:00:11Z'));
  expect(await wp.run(() => { GAME.beat(Date.now()); return [GAME.leader, GAME.save(Date.now(), true)]; }), 'the old leader, back, follows').toEqual([false, false]);
  // on its way out a leader gives the lead up
  await w2.run(() => GAME.leave(Date.now()));
  expect(await wp.run(() => { const free = localStorage.getItem('mb.lock'); GAME.beat(Date.now()); return [free, GAME.leader]; })).toEqual([null, true]);
  expect(errs).toEqual([]);
  await p2.close();
});

test('the autopilot from a property is applied when it changes, not at every start; full builds on the screen', async ({ wp }) => {
  await wp.boot({ query: '?auto=full&doctrine=economy' });
  expect(await wp.run(() => GAME.S.auto)).toEqual({ mode: 'full', doc: 'economy' });
  await wp.run(() => { GAME.S.res.money = 3000; GAME.S.res.mat = 300; });
  await wp.sim(31);
  expect(await wp.run(() => [PLATFORMS.length, GAME.events.some(e => e.type === 'ordered'), GAME.S.cells[1].key])).toEqual([2, true, 'rig']);
  await wp.run(() => GAME.cmd('setPilot', 'assist'));
  await wp.reload();
  expect(await wp.run(() => GAME.S.auto.mode), 'picked in the game: it stays').toBe('assist');
  await wp.boot({ query: '?auto=off&doctrine=economy' });
  expect(await wp.run(() => [GAME.S.auto.mode, GAME.S.ops.auto, GAME.S.auto.doc])).toEqual(['off', false, 'economy']);
  await wp.run(() => window.wallpaperPropertyListener.applyUserProperties({ autopilot: { value: 'full' }, doctrine: { value: 'defence' } }));
  expect(await wp.run(() => GAME.S.auto)).toEqual({ mode: 'full', doc: 'defence' });
});
