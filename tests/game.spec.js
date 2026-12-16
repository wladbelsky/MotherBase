// The game in the page: the scene follows the state, a platform goes up stage by stage, the state survives a
// reload, a broken save is recovered
const { test, expect, Wallpaper } = require('./support/harness');
const view = () =>
  PLATFORMS.map(
    p => `${p.i},${p.j}:${p.key}${p.lvl}${p.stage != null ? '@' + p.stage : ''}${p.works ? '+works' : ''}`
  ).sort();

test('a platform goes up stage by stage, becomes its module, and an upgrade puts works on the standing model', async ({
  wp
}) => {
  await wp.boot();
  expect(await wp.run(view)).toEqual(['0,0:command1']);
  expect(await wp.run(() => GAME.build(1, 0, 'rig').why)).toBe('cost');
  const r = await wp.run(() => {
    GAME.S.res.money = 1e6;
    GAME.S.res.mat = 1e6;
    return GAME.build(1, 0, 'rig');
  });
  expect(r.ok).toBe(true);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig1@0']);
  expect(await wp.run(() => BRIDGES.length), 'no gangway to bare legs').toBe(0);
  const n = await wp.run(() => stageCount('rig'));
  expect(n).toBeGreaterThanOrEqual(7);
  const seen = [];
  for (let t = 0; t < r.time - 1; t += r.time / 40) {
    await wp.sim(r.time / 40);
    const s = await wp.run(() => {
      const P = PLATFORMS.find(p => p.i === 1);
      return {
        stage: P.stage,
        deck: P.deck,
        bridges: BRIDGES.length,
        barge: !!P.group.getObjectByName('ship'),
        towers: P.group.children.filter(c => c.name === 'crane' && c.position.y > MAIN_Y + 30).length
      };
    });
    if (s.stage == null) break;
    if (seen[seen.length - 1] !== s.stage) seen.push(s.stage);
    expect(s.bridges, 'a gangway once the deck is on').toBe(s.stage >= 2 ? 1 : 0);
    expect(s.barge, 'the works barge is alongside until the deck is on').toBe(s.stage <= 2);
    expect(s.towers, 'then two tower cranes').toBe(s.stage <= 2 ? 0 : 2);
  }
  expect(seen).toEqual([...Array(n).keys()].slice(seen[0]));
  await wp.sim(r.time / 20 + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig1']);
  expect(
    await wp.run(() => {
      const g = PLATFORMS.find(p => p.i === 1).group;
      return {
        ev: GAME.events.map(e => e.type).filter(t => t === 'built' || t === 'upgraded'),
        ship: !!g.getObjectByName('ship'),
        towers: g.children.filter(c => c.name === 'crane' && c.position.y > MAIN_Y + 30).length
      };
    })
  ).toEqual({ ev: ['built'], ship: false, towers: 0 });
  const u = await wp.run(() => GAME.upgrade(1, 0));
  expect(await wp.run(view), 'the old model stands, with works on it').toEqual(['0,0:command1', '1,0:rig1+works']);
  await wp.sim(u.time + 2);
  expect(await wp.run(view)).toEqual(['0,0:command1', '1,0:rig2']);
  expect(
    await wp.run(() => {
      __t.render();
      return BOUNDS.viewH;
    })
  ).toBeGreaterThan(125);
});

test('a platform looks the same every time it is rebuilt', async ({ wp }) => {
  await wp.boot();
  const sig = () => {
    const P = PLATFORMS[0];
    let n = 0,
      s = 0;
    P.group.traverse(o => {
      if (o.isMesh) {
        const p = o.geometry.attributes.position;
        n += p.count;
        for (let i = 0; i < p.array.length; i += 31) s += p.array[i];
      }
    });
    return [n, Math.round(s)];
  };
  const a = await wp.run(sig);
  await wp.run(() => {
    const P = PLATFORMS[0];
    removePlatform(P);
    addPlatform('command', 1, 0, 0, {});
    linkBase();
  });
  expect(await wp.run(sig)).toEqual(a);
  await wp.reload();
  expect(await wp.run(sig)).toEqual(a);
});

test('the base is still there after a reload, with the time away credited and a build where its time puts it', async ({
  wp
}) => {
  await wp.boot();
  const j = await wp.run(() => {
    GAME.S.res.money = 1e6;
    GAME.S.res.mat = 1e6;
    GAME.build(0, 1, 'storage');
    GAME.build(-1, 0, 'helipad');
    GAME.S.sell.oil = 0;
    return GAME.build(0, -1, 'refinery');
  });
  expect(j.why, 'a refinery needs a rig').toBe('need');
  await wp.sim(60);
  const before = await wp.run(() => ({
    view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}`).sort(),
    stage: PLATFORMS.find(p => p.key === 'storage').stage,
    money: GAME.S.res.money
  }));
  expect(before.view).toEqual(['-1,0:helipad1', '0,0:command1', '0,1:storage1']);
  await wp.reload();
  expect(await wp.run(() => PLATFORMS.find(p => p.key === 'storage').stage), 'the same stage after a reload').toBe(
    before.stage
  );
  await wp.page.clock.setFixedTime(new Date('2026-06-21T14:00:00Z')); // two hours later
  await wp.reload();
  const after = await wp.run(() => ({
    view: PLATFORMS.map(p => `${p.i},${p.j}:${p.key}${p.lvl}${p.stage != null ? '@' : ''}`).sort(),
    money: GAME.S.res.money,
    away: GAME.away,
    recovered: GAME.recovered
  }));
  expect(after.view, 'both were finished while away').toEqual(['-1,0:helipad1', '0,0:command1', '0,1:storage1']);
  expect(after.away.credited).toBe(7200);
  expect(after.away.events.filter(e => e.type === 'built').length).toBe(2);
  expect(after.money, 'two hours of the well').toBeGreaterThan(before.money + 1500);
  expect(after.recovered).toBe(false);
});

test('a broken save is set aside and the snapshot comes back; the save code round-trips; a test layout saves nothing', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    GAME.S.res.money = 4242;
    GAME.save(Date.now(), true);
  });
  const code = await wp.run(() => GAME.exportCode());
  await wp.run(() => {
    localStorage.setItem('mb.a', 'broken');
    localStorage.setItem('mb.b', '{"also":"broken"}');
  });
  await wp.reload();
  const r = await wp.run(() => ({
    recovered: GAME.recovered,
    n: PLATFORMS.length,
    corrupt: Object.keys(localStorage).filter(k => k.startsWith('mb.corrupt.')).length,
    valid: SIM.valid(GAME.S)
  }));
  expect(r).toEqual({ recovered: true, n: 1, corrupt: 2, valid: true });
  expect(await wp.run(c => GAME.importCode(c).state.res.money, code)).toBe(4242);
  expect(await wp.run(() => GAME.S.res.money)).toBe(4242);
  expect(await wp.run(() => GAME.importCode('MB1.nonsense.00000000').error)).toBeTruthy();
  // ?base= shows models only
  await wp.run(() => {
    GAME.S.res.money = 777;
    GAME.save(Date.now(), true);
  });
  await wp.boot({ query: '?base=demo&lvl=1' });
  expect(
    await wp.run(() => ({ on: GAME.on, n: PLATFORMS.length, hud: document.getElementById('hud').hidden }))
  ).toEqual({ on: false, n: 20, hud: true });
  await wp.sim(30);
  await wp.boot();
  expect(await wp.run(() => GAME.S.res.money)).toBeGreaterThanOrEqual(777);
});

test('nothing is shared between instances: no lock, no commands in the storage; a second page over one storage runs its own copy', async ({
  wp,
  page
}) => {
  await wp.boot();
  const p2 = await page.context().newPage(),
    errs = [];
  p2.on('pageerror', e => errs.push(String(e)));
  p2.on('console', m => {
    if (m.type() === 'error') errs.push(m.text());
  });
  const w2 = new Wallpaper(p2, errs);
  await w2.boot({ keep: true });
  expect(await w2.run(() => GAME.S.created), 'loaded from the same save').toBe(await wp.run(() => GAME.S.created));
  expect(
    await w2.run(() => {
      GAME.S.res.money = 5000;
      GAME.S.res.mat = 500;
      const r = GAME.build(1, 0, 'rig');
      return [r.ok, PLATFORMS.length, GAME.save(Date.now(), true)];
    }),
    'it builds and saves by itself'
  ).toEqual([true, 2, true]);
  await wp.sim(3);
  expect(
    await wp.run(() => [
      PLATFORMS.length,
      GAME.save(Date.now(), true),
      localStorage.getItem('mb.lock'),
      localStorage.getItem('mb.cmd')
    ]),
    'the first page is not told, and saves too'
  ).toEqual([1, true, null, null]);
  expect(errs).toEqual([]);
  await p2.close();
});

test('the autopilot from a property is applied when it changes, not at every start; full builds on the screen', async ({
  wp
}) => {
  await wp.boot({ query: '?auto=full&doctrine=economy' });
  expect(await wp.run(() => GAME.S.auto)).toEqual({ mode: 'full', doc: 'economy' });
  await wp.run(() => {
    GAME.S.res.money = 3000;
    GAME.S.res.mat = 300;
  });
  await wp.sim(31);
  expect(
    await wp.run(() => [PLATFORMS.length, GAME.events.some(e => e.type === 'ordered'), GAME.S.cells[1].key])
  ).toEqual([2, true, 'rig']);
  await wp.run(() => GAME.cmd('setPilot', 'assist'));
  await wp.reload();
  expect(await wp.run(() => GAME.S.auto.mode), 'picked in the game: it stays').toBe('assist');
  await wp.boot({ query: '?auto=off&doctrine=economy' });
  expect(await wp.run(() => [GAME.S.auto.mode, GAME.S.ops.auto, GAME.S.auto.doc])).toEqual(['off', false, 'economy']);
  await wp.run(() =>
    window.wallpaperPropertyListener.applyUserProperties({
      autopilot: { value: 'full' },
      doctrine: { value: 'defence' }
    })
  );
  expect(await wp.run(() => GAME.S.auto)).toEqual({ mode: 'full', doc: 'defence' });
});

test('a platform going up leaves the other gangways standing; one no longer wanted goes, a new scheme paints them all', async ({
  wp
}) => {
  await wp.boot();
  const r = await wp.run(() => {
    const S = GAME.S,
      add = (i, j, key, more) => S.cells.push(Object.assign({ i, j, key, lvl: 1, job: null }, more)),
      keys = () => BRIDGES.map(b => b.userData.key.replace(/,\w+$/, '')).sort(),
      build = buildBridge;
    let made = 0;
    buildBridge = () => {
      made++;
      return build();
    };
    /* what the last change built anew, and what stands: every gangway in the scene and lit, the gates open just there */
    const now = () => {
      const o = {
        made,
        keys: keys(),
        sound: BRIDGES.every(b => b.parent === scene && NAV_MATS.includes(b.userData.navMat)),
        inScene: scene.children.filter(c => c.userData.key && c.userData.navMat).length,
        open: PLATFORMS.reduce((n, P) => n + P.gates.filter(g => g && !g.visible).length, 0)
      };
      made = 0;
      return o;
    };
    S.ops.auto = false;
    add(1, 0, 'storage');
    add(0, 1, 'quarters');
    add(1, 1, 'workshop');
    GAME.sync();
    const square = now(),
      was = BRIDGES.slice(),
      lamps = NAV_MATS.length;
    const c = S.cells.find(c => c.i === 1 && c.j === 1);
    c.lvl = 2;
    GAME.sync();
    const raised = Object.assign(now(), {
      same: BRIDGES.every((b, k) => b === was[k]),
      lamps: NAV_MATS.length - lamps
    });
    add(2, 0, 'rig');
    GAME.sync();
    const grown = now();
    S.cells = S.cells.filter(c => c.i !== 2);
    GAME.sync();
    const gone = Object.assign(now(), { lamps: NAV_MATS.length - lamps });
    S.look.base = 'slate';
    for (let k = 0; k < 4; k++) GAME.sync();
    const painted = Object.assign(now(), { same: BRIDGES.some(b => was.includes(b)), lamps: NAV_MATS.length - lamps });
    buildBridge = build;
    __t.sim(0.5);
    __t.render();
    return { square, raised, grown, gone, painted };
  });
  const four = ['0,0,0', '0,0,1', '0,1,1', '1,0,0'];
  const whole = { keys: four, sound: true, inScene: 4, open: 8 };
  expect(r.square).toEqual({ made: 4, ...whole });
  expect(r.raised, 'a platform raised: every gangway kept').toEqual({ made: 0, ...whole, same: true, lamps: 0 });
  expect(r.grown, 'only the new one is built').toEqual({
    made: 1,
    keys: ['0,0,0', '0,0,1', '0,1,1', '1,0,0', '1,0,1'],
    sound: true,
    inScene: 5,
    open: 10
  });
  expect(r.gone, 'only its gangway goes, and its lights with it').toEqual({ made: 0, ...whole, lamps: 0 });
  expect(r.painted, 'all of them in the new paint').toEqual({ made: 4, ...whole, same: false, lamps: 0 });
});

test('the frame limit: 60 in a browser and no frame left out; in Wallpaper Engine its own', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    /* two minutes of a screen at hz, the times as a browser gives them (tenths of a millisecond): frames a second, and the steps between them */
    const run = (hz, we, limit) => {
      CFG.we = we;
      fpsLimit = limit;
      Object.assign(VSYNC, { last: 0, d: [], hz: 60, due: 0 });
      const steps = new Set();
      let last = 0,
        n = 0;
      for (let i = 1; i <= hz * 125; i++) {
        const ms = Math.round(((i * 1000) / hz + (Math.random() - 0.5) * 0.2) * 10) / 10;
        VSYNC.tick(ms);
        if (VSYNC.skip(ms)) continue;
        if (i > hz * 5) {
          n++;
          steps.add(Math.round(((ms - last) * hz) / 1000));
        }
        last = ms;
      }
      return [Math.round(n / 120), [...steps].sort().join()];
    };
    const at = (list, we, limit) => Object.fromEntries(list.map(hz => [hz, run(hz, we, limit)]));
    const o = {
      web: at([60, 120, 144, 164, 165, 240], false, 0),
      we: at([60, 165], true, 30),
      none: run(165, true, 0)
    };
    CFG.we = true;
    fpsLimit = 0;
    return o;
  });
  expect(r.web).toEqual({
    60: [60, '1'],
    120: [60, '2'],
    144: [60, '2,3'],
    164: [55, '3'],
    165: [55, '3'],
    240: [60, '4']
  });
  expect(r.we[60][0]).toBe(30);
  expect(r.we[165][0]).toBe(30);
  expect(r.none, 'no limit set in Wallpaper Engine: every frame').toEqual([165, '1']);
});
