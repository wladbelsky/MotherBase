// Music and raids in the page: arming, a wave from the first contact to the all-clear, the guns, a loss shown when it lands
const { test, expect } = require('./support/harness');
const state = wp => wp.run(() => ({ armed: AUD.armed, phase: RAID.phase, n: RAID.list.length, alive: RAID.alive().length, alert: GAME.S.raid.alert, waves: GAME.S.raid.waves, t: RAID.t }));
const untilWave = async wp => { for (let k = 0; k < 40 && (await state(wp)).phase !== 'wave'; k++) await wp.sim(1); };

test('silence brings nothing; five seconds of music arm the base and a wave comes: alert, raiders in the frame, flights held, the all-clear', async ({ wp }) => {
  await wp.boot({ query: '?raids=cosmetic' });
  await wp.sim(40);
  expect(await state(wp)).toMatchObject({ armed: false, phase: 'calm', n: 0, alert: false, waves: 0 });
  expect(await wp.run(() => RAID.pool.length), 'the raiders are built once').toBe(12);
  await wp.run(() => { AUD.demo = 124; }); await wp.sim(4);
  expect((await state(wp)).armed, 'a short sound does not arm').toBe(false);
  await wp.sim(1.5); expect((await state(wp)).armed).toBe(true);
  expect(await wp.run(() => AUD.pulse >= 0 && BANDS.low.last > 0), 'beats are heard').toBe(true);
  await untilWave(wp);
  let s = await state(wp); expect(s).toMatchObject({ phase: 'wave', alert: true, waves: 1 }); expect(s.n).toBeGreaterThanOrEqual(2); expect(s.t).toBeLessThan(1.1);
  expect(await wp.run(() => { UI.refresh(); return [document.querySelector('#bar .alert').textContent, RADIO.q.concat(RADIO.lines.map(l => l.s)).some(x => /Raid alert/.test(x))]; })).toEqual(['RAID', true]);
  expect(await wp.run(() => { const h = GAME.S.helis.find(h => h.st === 'ready'); return h ? GAME.dispatch(h.id, GAME.S.board.find(c => SIM.fits(h, c)).id).why : 'alert'; })).toBe('alert');
  await wp.sim(22);
  const seen = await wp.run(() => RAID.list.filter(e => e.g.visible).map(e => { const v = e.g.position.clone().project(camera); return Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; }));
  expect(seen.filter(Boolean).length, 'raiders circling in the frame').toBeGreaterThanOrEqual(1);
  expect((await wp.run(() => __t.stats())).spread).toBeGreaterThan(40);
  await wp.sim(75);
  s = await state(wp); expect(s).toMatchObject({ phase: 'calm', alert: false, n: 0, waves: 1 });
  expect(await wp.run(() => [RAID.pool.every(e => e.st === 'off' && !e.g.visible), RAID.cool > 100, GAME.S.cells.some(c => c.down), RAID.missiles.length])).toEqual([true, true, false, 0]);
  await wp.sim(60); expect((await state(wp)).waves, 'the next wave is minutes away').toBe(1);
  expect(await wp.run(() => GAME.S.helis.some(h => h.st === 'out')), 'flights are on again').toBe(true);
  // the music stops: stand-down after the hold
  await wp.run(() => { AUD.demo = 0; }); await wp.sim(3); expect((await state(wp)).armed).toBe(true); await wp.sim(5); expect((await state(wp)).armed).toBe(false);
});

test('the guns answer on the beat; a breach is seen before the module smokes; repair from its card; nothing piles up over waves', async ({ wp }) => {
  await wp.boot({ query: '?raids=losses&demo=124' });
  await wp.run(() => { const S = GAME.S; S.ops.auto = false; S.res.money = 1e6; S.res.mat = 1e5; S.cells.push({ i: 1, j: 0, key: 'defence', lvl: 2, job: null }, { i: 0, j: 1, key: 'rig', lvl: 1, job: null }); S.stats.spent = 60000; GAME.sync(); __t.sim(1); __t.render(); });
  const geo0 = await wp.run(() => renderer.info.memory.geometries);
  // a wave that is held: every turret fires, raiders go down
  await wp.run(() => { window._rc = SIM.repelChance; SIM.repelChance = () => 1; });
  await untilWave(wp);
  const yaw0 = await wp.run(() => PLATFORMS.find(p => p.key === 'defence').turrets.map(t => t.node.rotation.y));
  let live = 0; for (let k = 0; k < 30; k++) { await wp.sim(1); live = Math.max(live, await wp.run(() => FX.tracers.live)); }
  const a = await wp.run(() => ({ shots: RAID.stats.shots, kills: RAID.stats.kills, yaw: PLATFORMS.find(p => p.key === 'defence').turrets.map(t => t.node.rotation.y), money: GAME.S.res.money, ev: GAME.events.map(e => e.type) }));
  expect(live, 'tracers in the air').toBeGreaterThan(0); expect(a.shots).toBeGreaterThan(10); expect(a.kills).toBeGreaterThanOrEqual(1); expect(a.yaw).not.toEqual(yaw0);
  expect(a.ev).toContain('repelled'); expect(a.money).toBeGreaterThan(1e6);
  await wp.sim(60); expect((await state(wp)).phase).toBe('calm');
  // a wave that gets through: the loss is in the state at once, on the screen when the missile lands
  await wp.run(() => { SIM.repelChance = () => 0; GAME.S.raid.rng = 12345; RAID.cool = 0; RAID.wait = 0.1; });
  await untilWave(wp);
  const b = await wp.run(() => ({ loss: RAID.plan.loss, down: GAME.S.cells.filter(c => c.down).map(c => c.key), shown: PLATFORMS.filter(p => p.down).length, veiled: !!RAID.pend }));
  expect(b.loss).toBeTruthy(); expect(b.veiled).toBe(true); expect(b.shown, 'not yet shown').toBe(0);
  if (b.loss.type === 'module') expect(b.down).toEqual([b.loss.key]);
  let big = false; for (let k = 0; k < 45; k++) { await wp.sim(1); big = big || await wp.run(() => RAID.missiles.some(m => m.big)); if (!(await wp.run(() => !!RAID.pend))) break; }
  expect(big, 'the breach was a missile on the screen').toBe(true); expect(await wp.run(() => !!RAID.pend)).toBe(false);
  await wp.sim(90); expect((await state(wp)).phase).toBe('calm');
  const g1 = await wp.run(() => { __t.render(); return renderer.info.memory.geometries; }); expect(g1 - geo0, 'two waves: no geometry made').toBeLessThanOrEqual(2);
  // whatever was hit: a module is repaired from its card
  await wp.run(() => { const c = SIM.at(GAME.S, 0, 1); c.down = true; if (c.job) c.job = null; GAME.S.auto.mode = 'off'; GAME.sync(); __t.sim(2); __t.render(); });
  expect(await wp.run(() => [PLATFORMS.find(p => p.key === 'rig').down, FX.smoke.live.length > 0])).toEqual([true, true]);
  const p = await wp.run(() => { const v = new V3(0, MAIN_Y, GRID).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  await wp.page.mouse.click(p.x, p.y);
  expect(await wp.run(() => document.getElementById('card').innerText)).toMatch(/OUT OF ACTION[\s\S]*REPAIR/);
  await wp.page.click('#card [data-act="repair"]');
  expect(await wp.run(() => [SIM.at(GAME.S, 0, 1).job.fix, document.getElementById('card').innerText.includes('Under repair')])).toEqual([true, true]);
  await wp.sim(70);
  expect(await wp.run(() => [SIM.at(GAME.S, 0, 1).down, PLATFORMS.find(p => p.key === 'rig').down, GAME.events.some(e => e.type === 'repaired')])).toEqual([undefined, false, true]);
  // the settings on the command platform's card
  await wp.page.mouse.click(30, 300); const c0 = await wp.run(() => { const v = new V3(0, MAIN_Y, 0).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }); await wp.page.mouse.click(c0.x, c0.y);
  expect(await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '))).toMatch(/RAIDS LOSSES 2 A DAY .*Holds a wave \d+ % of the time · 1 of 2 held · \d of 2 losses today/);
  await wp.page.click('#card [data-act="raidmax"]'); await wp.page.click('#card [data-act="raids"]');
  expect(await wp.run(() => [GAME.S.raid.max, GAME.S.raid.mode])).toEqual([3, 'off']);
  await wp.run(() => { RAID.cool = 0; RAID.wait = 0.1; }); await wp.sim(20);
  expect((await state(wp)).phase, 'off: music brings nothing').toBe('calm');
});
