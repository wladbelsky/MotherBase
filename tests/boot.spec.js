// Start-up: the page boots cleanly, draws the scene by day and by night, and stays clean while it runs
const { test, expect } = require('./support/harness');

test('boots with a renderer backend and the starting platform', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const P = PLATFORMS[0];
    return {
      gl: !!(renderer.backend.gl || renderer.backend.device),
      n: PLATFORMS.length,
      key: P.key,
      lvl: P.lvl,
      legs: P.legs.length,
      cranes: P.cranes.length,
      radars: P.radars.length,
      flare: P.flares[0].p.y > MAIN_Y,
      pads: P.pads.length
    };
  });
  expect(r).toEqual({ gl: true, n: 1, key: 'command', lvl: 1, legs: 4, cranes: 1, radars: 1, flare: true, pads: 1 });
});

test('draws the platform on the sea by day and by night', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.sim(2);
  const day = await wp.run(() => __t.stats());
  expect(day.spread, 'a day frame is not blank').toBeGreaterThan(60);
  expect(day.mean[2], 'the sea is blue').toBeGreaterThan(day.mean[0]);
  await wp.run(() => {
    CFG.fixedHour = 0;
    updateEnvironment();
  });
  await wp.sim(1);
  const night = await wp.run(() => __t.stats());
  expect(night.spread, 'lights in the night frame').toBeGreaterThan(60);
  expect(night.mean[1], 'the night is darker than the day').toBeLessThan(day.mean[1] * 0.7);
});

test('the splash hides once the scene runs', async ({ wp }) => {
  await wp.boot({ splash: true });
  await wp.run(() => {
    shadersReady = true;
  }); // set by the animation loop's start, which the harness leaves out
  await wp.sim(2);
  expect(
    await wp.run(() => {
      const s = document.getElementById('splash');
      return !s || s.classList.contains('off');
    })
  ).toBe(true);
});

test('five minutes with an orbiting camera: nothing piles up, the draw calls stay low', async ({ wp }) => {
  await wp.boot({ query: '?cam=orbit&camspeed=6' });
  await wp.sim(5);
  const a = await wp.run(() => {
    __t.render();
    return { geo: renderer.info.memory.geometries, calls: renderer.info.render.drawCalls };
  });
  await wp.sim(300);
  const b = await wp.run(() => {
    __t.render();
    return {
      geo: renderer.info.memory.geometries,
      calls: renderer.info.render.drawCalls,
      az: camAz,
      flame: FX.flame.live.length,
      nan: [camera.position.x, WAVE.phase[0]].some(Number.isNaN)
    };
  });
  expect(b.nan).toBe(false);
  expect(b.geo).toBe(a.geo);
  expect(b.calls).toBeLessThan(80);
  expect(b.az, 'the camera turned').toBeGreaterThan(20);
  expect(b.flame, 'the flare burns').toBeGreaterThan(5);
});
