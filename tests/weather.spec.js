// Weather: off is the stock look, the storm is a heavy sea with rain, moored boats ride it, auto moves on
const { test, expect } = require('./support/harness');

test('off changes nothing; a storm darkens the day, raises the sea threefold and rains', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.sim(3);
  const off = await wp.run(() => ({
    amp: WAVE.amp,
    rain: WEATHER.rain.mesh.visible,
    wave: WEATHER.waveMul,
    sun: sunLight.intensity,
    s: __t.stats()
  }));
  expect(off.amp).toBeCloseTo(1, 5);
  expect(off.wave).toBe(1);
  expect(off.rain).toBe(false);
  await wp.run(() => {
    WEATHER.setKind('storm');
  });
  await wp.sim(90);
  const st = await wp.run(() => {
    let hi = 0;
    for (let i = 0; i < 4000; i++) hi = Math.max(hi, waveH(Math.random() * 600 - 300, Math.random() * 600 - 300));
    return {
      amp: WAVE.amp,
      rain: WEATHER.rain.mesh.count,
      sun: WEATHER.baseSun,
      hi,
      foam: FX.foam.life.filter(l => l > 0).length,
      s: __t.stats()
    };
  });
  expect(st.amp).toBeGreaterThan(2.9);
  expect(st.amp).toBeLessThanOrEqual(3.2);
  expect(st.hi, 'crests over 3.5 m').toBeGreaterThan(3.5);
  expect(st.hi, 'the pier stays above the crests').toBeLessThan(5.9);
  expect(st.rain).toBeGreaterThan(1000);
  expect(st.sun).toBeLessThan(off.sun * 0.4);
  expect(st.foam, 'spray and whitecaps').toBeGreaterThan(1500);
  expect(st.s.mean[1], 'a storm is darker than a clear day').toBeLessThan(off.s.mean[1] * 0.8);
  await wp.run(() => {
    WEATHER.setKind('off');
  });
  await wp.sim(120);
  expect(await wp.run(() => WAVE.amp)).toBeLessThan(1.02);
});

test('moored boats ride the storm; the wave height property cannot push the sea over the cap', async ({ wp }) => {
  await wp.boot({ query: '?base=one:dock&lvl=3&weather=storm&waves=250' });
  const ys = [];
  for (let i = 0; i < 40; i++) {
    await wp.sim(0.5);
    ys.push(await wp.run(() => PLATFORMS[0].ships.map(s => s.node.position.y)));
  }
  expect(ys[0].length).toBe(1);
  const y0 = ys.map(y => y[0]);
  expect(Math.max(...y0) - Math.min(...y0), 'it heaves').toBeGreaterThan(1.5);
  expect(await wp.run(() => WAVE.amp)).toBeLessThanOrEqual(3.2);
});

test('auto starts clear and moves on to another kind', async ({ wp }) => {
  await wp.boot({ query: '?weather=auto' });
  expect(await wp.run(() => WEATHER.tgtName)).toBe('clear');
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    await wp.sim(600);
    seen.add(await wp.run(() => WEATHER.tgtName));
  }
  expect(seen.size).toBeGreaterThan(2);
});
