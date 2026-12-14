// A long run: a base that has everything, music on, weather turning, the paint changed and cards opened now and
// then. What is counted after the first ten minutes must be the same half an hour later: nothing piles up.
const { test, expect } = require('./support/harness');
test.setTimeout(15 * 60 * 1000);

test('forty minutes of everything at once leave no more geometry, textures, objects, lights or DOM than ten', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&weather=auto&raids=losses&auto=assist' });
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 4e5;
    S.res.mat = 900;
    S.res.fuel = 600;
    S.cells.push(
      { i: 1, j: 0, key: 'storage', lvl: 2, job: null },
      { i: 0, j: 1, key: 'dock', lvl: 2, job: null },
      { i: -1, j: 0, key: 'helipad', lvl: 3, job: null },
      { i: 0, j: -1, key: 'defence', lvl: 2, job: null },
      { i: 1, j: -1, key: 'rig', lvl: 2, job: null },
      { i: -1, j: -1, key: 'hangar', lvl: 2, job: null },
      { i: 2, j: 0, key: 'refinery', lvl: 2, job: null },
      { i: -2, j: 0, key: 'quarters', lvl: 2, job: null },
      { i: 1, j: 1, key: 'medbay', lvl: 1, job: null },
      { i: -1, j: 1, key: 'framebay', lvl: 2, job: null },
      { i: 0, j: 2, key: 'rig', lvl: 1, job: null }
    );
    S.frame.home = true; // the Iron Frame walks its row now and then (gangways at (0,1)–(0,2) and (1,1)–… to take)
    for (const s of LOOK_SLOTS) for (const id in LOOKS[s]) S.look.got.push(s + '.' + id);
    GAME.sync();
    for (const t of ['medium', 'heavy', 'attack']) GAME.cmd('buyHeli', -1, 0, t);
    for (const t of ['light', 'medium', 'medium', 'heavy']) GAME.cmd('buyHeli', -1, -1, t);
    S.res.money = 3e4; // enough for repairs and fuel, the player builds nothing
  });
  const count = () =>
    wp.run(() => {
      let objs = 0;
      const by = {};
      scene.traverse(o => {
        objs++;
        const k = (o.name || o.type) + (o.visible ? '' : '-');
        by[k] = (by[k] || 0) + 1;
      });
      window.__by = by;
      __t.render();
      return {
        geo: renderer.info.memory.geometries,
        tex: renderer.info.memory.textures,
        objs,
        nav: NAV_MATS.length,
        dom: document.querySelectorAll('*').length,
        helis: HELIS.list.length,
        ships: SHIPS.list.length,
        mats: Object.keys(VC_MATS).length,
        ev: GAME.events.length
      };
    });
  /* a minute of the scene, with something done by hand in it */
  const minute = async k => {
    await wp.sim(30);
    await wp.run(k => {
      const S = GAME.S,
        base = Object.keys(LOOKS.base),
        heli = Object.keys(LOOKS.heli),
        camo = Object.keys(LOOKS.camo),
        camoH = Object.keys(LOOKS.camoH);
      if (k % 7 === 3) GAME.cmd('setLook', 'base', base[((k / 7) | 0) % base.length]);
      if (k % 5 === 1) {
        GAME.cmd('setLook', 'heli', heli[((k / 5) | 0) % heli.length]);
        GAME.cmd('setLook', 'camoH', camoH[((k / 5) | 0) % camoH.length]);
      }
      if (k % 9 === 4) GAME.cmd('setLook', 'camo', camo[((k / 9) | 0) % camo.length]);
      if (k % 4 === 0)
        UI.open(
          { type: ['ops', 'crew', 'paint'][((k / 4) % 3) | 0], dept: null, page: 0, sel: 0, tab: 'heli' },
          100,
          300
        );
      else UI.close();
      if (k % 6 === 2) {
        VIEW.k = 1 + (k % 12) / 12;
        viewPlace();
        updateCamera();
      }
      if (S.res.money < 1e4) S.res.money = 3e4;
      if (S.res.fuel < 100) S.res.fuel = 600;
      __t.render();
    }, k);
    await wp.sim(30);
  };
  const settle = async () => {
    await wp.run(() => {
      for (const c of GAME.S.cells) if (c.job) c.job.left = 0.01;
    });
    await wp.sim(1);
  }; // works on a platform (a repair after a raid) carry cranes with lights of their own: counted without them
  for (let k = 0; k < 10; k++) await minute(k);
  await settle();
  const a = await count();
  const seen = await wp.run(() => ({ waves: GAME.S.raid.waves, flown: GAME.S.ops.flown, t: GAME.S.t }));
  for (let k = 10; k < 40; k++) await minute(k);
  await settle();
  const b = await count(),
    done = await wp.run(() => ({
      waves: GAME.S.raid.waves,
      flown: GAME.S.ops.flown,
      t: GAME.S.t,
      weather: WEATHER.tgtName
    }));
  console.log('soak', JSON.stringify({ a, b, seen, done }));
  expect(done.waves, 'raids came').toBeGreaterThan(seen.waves);
  expect(done.flown, 'flights went').toBeGreaterThan(seen.flown + 10);
  const slack = a.helis * 5; // a helicopter's slung container and the figures that get off it are made the first time it needs them (and again after a repaint): bounded by the fleet, and the count at ten minutes may be taken just after a repaint. The repaint itself is checked in paint.spec.js
  expect(b.geo, 'geometries').toBeLessThanOrEqual(a.geo + slack);
  expect(b.tex, 'textures').toBeLessThanOrEqual(a.tex);
  expect(b.objs, 'scene objects').toBeLessThanOrEqual(a.objs + slack);
  expect(b.nav, 'light materials').toBe(a.nav);
  expect(b.mats, 'vertex-colour materials').toBe(a.mats);
  expect(b.dom, 'DOM nodes').toBeLessThanOrEqual(a.dom + 60);
  expect([b.helis, b.ships]).toEqual([a.helis, a.ships]);
  expect(b.ev, 'the event list is capped').toBeLessThanOrEqual(50);
});
