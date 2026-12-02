// The Iron Frame at the base: where it stands, its walk along the row over and under the gangways, its skins
const { test, expect } = require('./support/harness');
const base = wp => wp.run(() => { const S = GAME.S; S.ops.auto = false;
  S.cells.push({ i: -1, j: 0, key: 'framebay', lvl: 1, job: null }, { i: 0, j: 1, key: 'storage', lvl: 1, job: null }, { i: 1, j: 0, key: 'rig', lvl: 1, job: null }, { i: 1, j: 1, key: 'quarters', lvl: 1, job: null }, { i: 2, j: 0, key: 'rig', lvl: 1, job: null });
  GAME.sync(); });
const see = wp => wp.run(() => { if (!IRON.g) return null; const g = IRON.g; g.updateMatrixWorld(true);
  const b = new THREE.Box3(), q = new THREE.Box3(); g.traverse(n => { if (n.isMesh && n.visible && !n.userData.own) { if (!n.geometry.boundingBox) n.geometry.computeBoundingBox(); b.union(q.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld)); } });
  return { mode: IRON.mode, x: g.position.x, z: g.position.z, y: g.position.y + FRAME_SEA, top: b.max.y, low: b.min.y, yaw: g.rotation.y, leg: IRON.trip ? IRON.trip.legs[IRON.trip.n] && IRON.trip.legs[IRON.trip.n].kind : null }; });

test('no machine until it has been brought home; then it stands off its bay, walks the row over and under the gangways, and comes back', async ({ wp }) => {
  await wp.boot(); await base(wp); await wp.sim(1);
  expect(await see(wp), 'the bay alone: an empty cradle').toBe(null);
  const parts = () => wp.run(() => { const n = IRON.bay().group.getObjectByName('ironparts'); return !!n && n.visible; });
  expect(await parts(), 'none of its spares lie about before it is here').toBe(false);
  expect(await wp.run(() => [SIM.lookState(GAME.S, 'frame', 'stock'), GAME.cmd('setLook', 'frame', 'stock').ok])).toEqual([{ open: false, why: 'hidden' }, false]);
  await wp.run(() => { GAME.S.frame.home = true; }); await wp.sim(1);
  let v = await see(wp); expect([v.mode, v.x, v.z]).toEqual(['stand', -76, 34]); expect(await parts()).toBe(true); expect(v.top).toBeGreaterThan(36); expect(v.low).toBeCloseTo(-14, 0);
  const geo = await wp.run(() => { __t.render(); return renderer.info.memory.geometries; }), nav = await wp.run(() => NAV_MATS.length);
  expect(await wp.run(() => IRON.plan(IRON.bay(), 1).map(k => k === 'walk' ? 'walk' : 'gang')), 'two gangways, then a platform with nothing across').toEqual(['gang', 'gang', 'walk']);
  expect(await wp.run(() => IRON.go(1))).toBe(true);
  // out and back: at each gangway (x = 0 and 76) it is either high over it or low under it; it never leaves its line
  const seen = { vault: 0, duck: 0 }; let far = -76, n = 0;
  for (; n < 900; n++) {
    await wp.sim(0.5); v = await see(wp); if (v.mode !== 'trip') break; far = Math.max(far, v.x); expect(v.z).toBe(34);
    for (const gx of [0, 76]) if (Math.abs(v.x - gx) < 2.5) { const over = v.low > 26.5, under = v.top < 22.6; expect(over || under, `at the gangway x=${gx}: low ${v.low.toFixed(1)}, top ${v.top.toFixed(1)}`).toBe(true); seen[over ? 'vault' : 'duck']++; }
    if (v.leg !== 'vault') expect(v.y, 'on the bottom unless it jumps').toBeLessThan(0.01);
  }
  expect(far, 'three cells out and half of one').toBeGreaterThan(76 * 2 + 30); expect(seen.vault + seen.duck).toBeGreaterThanOrEqual(4);
  expect(v.mode).toBe('stand'); expect(v.x).toBeCloseTo(-76, 3); await wp.sim(6); v = await see(wp); expect(Math.abs(Math.sin(v.yaw / 2)), 'facing +x again').toBeLessThan(0.1);
  expect(await wp.run(() => { __t.render(); return renderer.info.memory.geometries; }), 'a walk makes no geometry').toBe(geo);
  // a skin: the model is built again, nothing left behind; without the bay there is no machine
  expect(await wp.run(() => [SIM.lookState(GAME.S, 'frame', 'stock').open, SIM.lookState(GAME.S, 'frame', 'hazard').why])).toEqual([true, 'price']);
  await wp.run(() => { GAME.S.res.money = 1e6; GAME.cmd('buyLook', 'frame', 'hazard'); }); await wp.sim(0.2);
  expect(await wp.run(() => [IRON.skin, GAME.S.look.frame, NAV_MATS.length])).toEqual(['hazard', 'hazard', nav]);
  expect(await wp.run(() => { __t.render(); return renderer.info.memory.geometries; })).toBe(geo);
  await wp.run(() => { const S = GAME.S; S.cells.splice(S.cells.findIndex(c => c.key === 'framebay'), 1); GAME.sync(); }); await wp.sim(0.2);
  expect(await see(wp)).toBe(null); expect(await wp.run(() => NAV_MATS.length)).toBeLessThan(nav);
});

test('in a raid it sends missiles from its pod on the strong beats; the PAINT card shows its skins only once it is home', async ({ wp }) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' }); await base(wp);
  await wp.page.click('#paintBtn'); expect(await wp.run(() => document.getElementById('card').innerText)).not.toContain('IRON FRAME');
  await wp.run(() => { GAME.S.frame.home = true; UI.refresh(); }); await wp.sim(0.5);
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('IRON FRAME');
  await wp.page.click('#card [data-act="ptab"][data-tab="frame"]'); const sw = await wp.run(() => [...document.querySelectorAll('#card .sw')].map(b => b.dataset.slot + '.' + b.dataset.id));
  expect(sw).toContain('frame.stock'); expect(sw.every(s => s.startsWith('frame.'))).toBe(true); await wp.page.click('#paintBtn');
  let fired = 0; await wp.run(() => { window.__m = RAID.missile; RAID.missile = function (from, e, p, big) { if (Math.abs(from.z - 34) < 12 && from.x < -60) window.__fired = (window.__fired || 0) + 1; return window.__m.call(RAID, from, e, p, big); }; });
  for (let k = 0; k < 60 && !fired; k++) { await wp.sim(2); fired = await wp.run(() => window.__fired || 0); }
  expect(fired, 'a missile left the pod').toBeGreaterThan(0); expect(await wp.run(() => RAID.stats.shots + RAID.missiles.length >= 0)).toBe(true);
});
