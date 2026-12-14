// The supply ship on the screen: it follows SIM.shipAt and never feeds back
const { test, expect } = require('./support/harness');
const view = wp =>
  wp.run(() => {
    const V = SHIPS.list[0];
    if (!V) return null;
    SHIPS.berth(V.P, _fp);
    return {
      ph: V.ph,
      vis: V.g.visible,
      dx: V.g.position.x - _fp.x,
      dz: V.g.position.z - _fp.z,
      loads: V.g.userData.loads.filter(n => n.visible).length,
      yaw: V.g.rotation.y
    };
  });

test("a dock's ship runs in from beyond the frame, lies alongside while its load goes ashore, and leaves the other way", async ({
  wp
}) => {
  await wp.boot();
  expect(await wp.run(() => SHIPS.list.length)).toBe(0);
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 2, job: null }, { i: 0, j: 1, key: 'dock', lvl: 2, job: null });
    const c = SIM.at(S, 0, 1),
      a = SIM.shipAt(S, c);
    S.t += a.left + (a.st === 'moored' ? SHIP_EVERY - SHIP_STAY : 0) - (SHIP_FLY.in + 20);
    GAME.sync();
  });
  await wp.sim(1);
  let v = await view(wp);
  expect([v.ph, v.vis]).toEqual(['away', false]);
  const geo = await wp.run(() => renderer.info.memory.geometries);
  await wp.sim(30);
  v = await view(wp);
  expect([v.ph, v.vis, v.loads]).toEqual(['in', true, 6]);
  expect(v.dx, 'still far off, in the lane').toBeGreaterThan(200);
  expect(v.dz, 'the lane: 49.5 m from the row, the berth 36.4').toBeCloseTo(13.1, 1);
  const far = v.dx;
  for (let k = 0; k < 8; k++) {
    await wp.sim(5);
    v = await view(wp);
    if (Math.abs(v.dx) > 1) expect(v.dz, 'it leaves the lane only abreast of its pier').toBeCloseTo(13.1, 1);
  }
  expect(v.dx).toBeLessThan(far * 0.4);
  expect(v.dx).toBeGreaterThanOrEqual(0);
  expect(Math.abs(Math.abs(v.yaw) - Math.PI), 'bow first').toBeLessThan(0.5);
  await wp.sim(45);
  v = await view(wp);
  expect([v.ph, v.vis]).toEqual(['moored', true]);
  expect(Math.abs(v.dx) + Math.abs(v.dz)).toBeLessThan(0.01);
  expect(v.loads).toBeGreaterThanOrEqual(5);
  const mat = await wp.run(() => GAME.S.res.mat);
  await wp.sim(150);
  v = await view(wp);
  expect(v.ph).toBe('moored');
  expect(v.loads).toBeLessThanOrEqual(1);
  expect(await wp.run(() => GAME.S.res.mat)).toBeGreaterThan(mat + 50);
  await wp.sim(60);
  v = await view(wp);
  expect([v.ph, v.vis, v.loads]).toEqual(['out', true, 0]);
  expect(v.dx).toBeLessThan(-5);
  expect(v.dz).toBeCloseTo(13.1, 1);
  expect(await wp.run(() => GAME.events.some(e => e.type === 'shipout'))).toBe(true);
  await wp.sim(80);
  v = await view(wp);
  expect([v.ph, v.vis]).toEqual(['away', false]);
  expect(await wp.run(() => renderer.info.memory.geometries), 'a call makes no geometry').toBe(geo);
  // the dock gone: its ship too, with its lights
  const nav = await wp.run(() => NAV_MATS.length);
  await wp.run(() => {
    const S = GAME.S;
    S.cells.splice(
      S.cells.findIndex(c => c.key === 'dock'),
      1
    );
    GAME.sync();
  });
  await wp.sim(0.2);
  expect(await wp.run(() => SHIPS.list.length)).toBe(0);
  expect(await wp.run(() => NAV_MATS.length)).toBeLessThan(nav);
});

test("without the game a dock's ship lies alongside", async ({ wp }) => {
  await wp.boot({ query: '?base=one:dock&lvl=3' });
  await wp.sim(2);
  const v = await view(wp);
  expect([v.ph, v.vis]).toEqual(['moored', true]);
  expect(Math.abs(v.dx)).toBeLessThan(0.01);
  expect(v.loads).toBeGreaterThan(0);
});
