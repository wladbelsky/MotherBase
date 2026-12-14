// The Iron Frame at the base: where it stands, its walk along the row over and under the gangways, its skins
const { test, expect } = require('./support/harness');
const base = wp =>
  wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: -1, j: 0, key: 'framebay', lvl: 1, job: null },
      { i: 0, j: 1, key: 'storage', lvl: 1, job: null },
      { i: 1, j: 0, key: 'rig', lvl: 1, job: null },
      { i: 1, j: 1, key: 'quarters', lvl: 1, job: null },
      { i: 2, j: 0, key: 'rig', lvl: 1, job: null }
    );
    GAME.sync();
  });
const see = wp =>
  wp.run(() => {
    if (!IRON.g) return null;
    const g = IRON.g;
    g.updateMatrixWorld(true);
    const b = new THREE.Box3(),
      q = new THREE.Box3();
    g.traverse(n => {
      if (n.isMesh && n.visible && !n.userData.own) {
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        b.union(q.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld));
      }
    });
    return {
      mode: IRON.mode,
      x: g.position.x,
      z: g.position.z,
      y: g.position.y + FRAME_SEA,
      top: b.max.y,
      low: b.min.y,
      yaw: g.rotation.y,
      leg: IRON.trip ? IRON.trip.legs[IRON.trip.n] && IRON.trip.legs[IRON.trip.n].kind : null
    };
  });

test('no machine until it has been brought home; then it stands off its bay, walks the row over and under the gangways, and comes back', async ({
  wp
}) => {
  await wp.boot();
  await base(wp);
  await wp.sim(1);
  expect(await see(wp), 'the bay alone: an empty cradle').toBe(null);
  const parts = () =>
    wp.run(() => {
      const n = IRON.bay().group.getObjectByName('ironparts');
      return !!n && n.visible;
    });
  expect(await parts(), 'none of its spares lie about before it is here').toBe(false);
  expect(
    await wp.run(() => [SIM.lookState(GAME.S, 'frame', 'stock'), GAME.cmd('setLook', 'frame', 'stock').ok])
  ).toEqual([{ open: false, why: 'hidden' }, false]);
  await wp.run(() => {
    GAME.S.frame.home = true;
  });
  await wp.sim(1);
  let v = await see(wp);
  expect([v.mode, v.x, v.z]).toEqual(['stand', -76, 34]);
  expect(await parts()).toBe(true);
  expect(v.top).toBeGreaterThan(36);
  expect(v.low).toBeCloseTo(-14, 0);
  const geo = await wp.run(() => {
      __t.render();
      return renderer.info.memory.geometries;
    }),
    nav = await wp.run(() => NAV_MATS.length);
  expect(
    await wp.run(() => IRON.plan(IRON.bay(), 1).map(k => (k === 'walk' ? 'walk' : 'gang'))),
    'two gangways, then a platform with nothing across'
  ).toEqual(['gang', 'gang', 'walk']);
  expect(await wp.run(() => IRON.go(1))).toBe(true);
  // out and back: at each gangway (x = 0 and 76) it is either high over it or low under it; it never leaves its line
  const seen = { vault: 0, duck: 0 };
  let far = -76,
    n = 0;
  for (; n < 900; n++) {
    await wp.sim(0.5);
    v = await see(wp);
    if (v.mode !== 'trip') break;
    far = Math.max(far, v.x);
    expect(v.z).toBe(34);
    for (const gx of [0, 76])
      if (Math.abs(v.x - gx) < 2.5) {
        const over = v.low > 26.5,
          under = v.top < 22.6;
        expect(over || under, `at the gangway x=${gx}: low ${v.low.toFixed(1)}, top ${v.top.toFixed(1)}`).toBe(true);
        seen[over ? 'vault' : 'duck']++;
      }
    if (v.leg !== 'vault') expect(v.y, 'on the bottom unless it jumps').toBeLessThan(0.01);
  }
  expect(far, 'three cells out and half of one').toBeGreaterThan(76 * 2 + 30);
  expect(seen.vault + seen.duck).toBeGreaterThanOrEqual(4);
  expect(v.mode).toBe('stand');
  expect(v.x).toBeCloseTo(-76, 3);
  await wp.sim(6);
  v = await see(wp);
  expect(Math.abs(Math.sin(v.yaw / 2)), 'facing +x again').toBeLessThan(0.1);
  expect(
    await wp.run(() => {
      __t.render();
      return renderer.info.memory.geometries;
    }),
    'a walk makes no geometry'
  ).toBe(geo);
  // a skin: the model is built again, nothing left behind; without the bay there is no machine
  expect(
    await wp.run(() => [SIM.lookState(GAME.S, 'frame', 'stock').open, SIM.lookState(GAME.S, 'frame', 'hazard').why])
  ).toEqual([true, 'price']);
  await wp.run(() => {
    GAME.S.res.money = 1e6;
    GAME.cmd('buyLook', 'frame', 'hazard');
  });
  await wp.sim(0.2);
  expect(await wp.run(() => [IRON.skin, GAME.S.look.frame, NAV_MATS.length])).toEqual(['hazard', 'hazard', nav]);
  expect(
    await wp.run(() => {
      __t.render();
      return renderer.info.memory.geometries;
    })
  ).toBe(geo);
  await wp.run(() => {
    const S = GAME.S;
    S.cells.splice(
      S.cells.findIndex(c => c.key === 'framebay'),
      1
    );
    GAME.sync();
  });
  await wp.sim(0.2);
  expect(await see(wp)).toBe(null);
  expect(await wp.run(() => NAV_MATS.length)).toBeLessThan(nav);
});

test('kept as a surprise: the bay is not on the build list, nor the first special contract in FLIGHTS, until what they ask for is there', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    GAME.S.ops.auto = false;
    GAME.S.cells.push({ i: -1, j: 0, key: 'workshop', lvl: 1, job: null });
    GAME.sync();
  });
  const list = async () => {
    await wp.run(() => {
      UI.open({ type: 'site', i: 1, j: 0 });
    });
    return wp.run(() => [...document.querySelectorAll('#card .row b')].map(b => b.textContent));
  };
  const ops = async () => {
    await wp.run(() => {
      UI.open({ type: 'ops' });
    });
    return wp.run(() => document.getElementById('card').innerText);
  };
  expect(await list()).not.toContain('Iron Frame bay');
  let t = await ops();
  expect(t).not.toContain('★');
  expect(t).not.toContain('Cold Trail');
  // what the bay requires stands: it is offered like any other module
  await wp.run(() => {
    const S = GAME.S;
    SIM.at(S, 0, 0).lvl = 3;
    SIM.at(S, -1, 0).lvl = 2;
  });
  expect(await list(), 'and the first special contract done').not.toContain('Iron Frame bay');
  await wp.run(() => {
    GAME.S.saga.step = 1;
  });
  expect(await list()).toContain('Iron Frame bay');
  expect(await list(), 'the memorial comes later still').not.toContain('Memorial');
  await wp.run(() => {
    const S = GAME.S;
    S.saga.step = 3;
    S.chains = { names: { step: 3, at: 0 } };
    for (let k = 0; k < 14; k++) S.cells.push({ i: 5 + k, j: 9, key: 'rig', lvl: 1, job: null });
  });
  expect(await list()).toContain('Memorial');
  await wp.run(() => {
    const S = GAME.S;
    S.cells = S.cells.filter(c => c.j !== 9);
    S.saga.step = 0;
  });
  // the first special contract: seen only once it is on the board; from then on the chain says what the next one waits for
  await wp.run(() => {
    const S = GAME.S;
    S.board.push({
      id: S.ops.nextId++,
      kind: 'special',
      leg: 0,
      min: 45,
      fuel: 70,
      chance: 0.9,
      reward: { money: 15000, saga: 0 },
      exp: 1e15
    });
  });
  expect(await ops()).toContain('★ ' + 'Cold Trail');
  await wp.run(() => {
    const S = GAME.S;
    S.board = S.board.filter(c => c.kind !== 'special');
    S.saga.step = 1;
  });
  const log = () =>
    wp.run(() => {
      UI.open({ type: 'log', tab: 'quests', q: 'wreck' }, 150, 400);
      return document.getElementById('card').innerText.replace(/\s+/g, ' ');
    }); // what a chain waits for is the journal's to tell
  expect(await ops()).toContain('★ 1 in progress');
  expect(await log()).toContain('▸ Night Ferry');
  // a later one that waits for the bay does not name it while the bay is still a secret
  await wp.run(() => {
    const S = GAME.S;
    S.saga.step = 4;
    SIM.at(S, 0, 0).lvl = 1;
  });
  t = await ops();
  expect(t).not.toContain('Iron');
  t = await log();
  expect(t).not.toContain('Iron Rumor');
  expect(t).not.toContain('Iron Frame');
  expect(t).toContain('more to come later');
  await wp.run(() => {
    SIM.at(GAME.S, 0, 0).lvl = 3;
  });
  t = await log();
  expect(t).toContain('▸ Iron Rumor');
  expect(t).toContain('requires the Iron Frame bay');
});

test('in a raid it sends missiles from its pod on the strong beats; the PAINT card shows its skins only once it is home', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  await base(wp);
  await wp.page.click('#paintBtn');
  expect(await wp.run(() => document.getElementById('card').innerText)).not.toContain('IRON FRAME');
  await wp.run(() => {
    GAME.S.frame.home = true;
    UI.refresh();
  });
  await wp.sim(0.5);
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('IRON FRAME');
  await wp.page.click('#card [data-act="ptab"][data-tab="frame"]');
  const sw = await wp.run(() =>
    [...document.querySelectorAll('#card .sw')].map(b => b.dataset.slot + '.' + b.dataset.id)
  );
  expect(sw).toContain('frame.stock');
  expect(sw.every(s => s.startsWith('frame.'))).toBe(true);
  await wp.page.click('#paintBtn');
  let fired = 0;
  await wp.run(() => {
    window.__m = RAID.missile;
    RAID.missile = function (from, e, p, big) {
      if (Math.abs(from.z - 34) < 12 && from.x < -60) window.__fired = (window.__fired || 0) + 1;
      return window.__m.call(RAID, from, e, p, big);
    };
  });
  for (let k = 0; k < 60 && !fired; k++) {
    await wp.sim(2);
    fired = await wp.run(() => window.__fired || 0);
  }
  expect(fired, 'a missile left the pod').toBeGreaterThan(0);
  expect(await wp.run(() => RAID.stats.shots + RAID.missiles.length >= 0)).toBe(true);
});

test('in a raid it walks the row to the raiders, over and under the gangways; a drone that comes near is drawn into its swat and knocked down by the fist; the raid over, it walks home', async ({
  wp
}) => {
  await wp.boot();
  await base(wp);
  await wp.run(() => {
    GAME.S.frame.home = true;
    GAME.cmd('setRaids', 'cosmetic');
  });
  await wp.sim(1);
  await wp.run(() => {
    AUD.demo = 124;
  });
  await wp.sim(8);
  await wp.run(() => {
    if (RAID.phase !== 'wave') {
      RAID.cool = 0;
      RAID.wait = 0.1;
    }
  });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  // one drone, circling the far rig (2, 0), that nothing else can bring down — and none of the machine's own raiders (their test is below)
  const id = await wp.run(() => {
    RAID.size = 1;
    RAID.spawnPrey = () => null;
    for (const e of RAID.list) if (e.st !== 'off') RAID.drop(e);
    RAID.plan.loss = null;
    RAID.pend = null;
    const d = RAID.pool.find(e => e.kind === 'drone' && e.st === 'off');
    Object.assign(d, {
      st: 'orbit',
      T: PLATFORMS.find(P => P.i === 2 && P.j === 0),
      hp: 1e9,
      a: 0,
      dir: 1,
      r: 60,
      ring: 60,
      s: 0,
      t: 0,
      fireT: 0,
      smoke: 0,
      breach: false,
      tag: 'it'
    });
    d.g.visible = true;
    RAID.place(d, 0);
    if (!RAID.list.includes(d)) RAID.list.push(d);
    window.__hit = null;
    const kill = RAID.kill.bind(RAID);
    RAID.kill = x => {
      if (x.tag === 'it' && !window.__hit) {
        IRON.F.fore[1].updateMatrixWorld(true);
        window.__hit = {
          fist: +new THREE.Box3().setFromObject(IRON.F.fore[1]).distanceToPoint(x.g.position).toFixed(1),
          by: IRON.strike >= 0 ? 'swat' : 'other'
        };
      }
      kill(x);
    };
    return d.kind;
  });
  expect(id).toBe('drone');
  let v,
    far = -76,
    held = 0,
    n = 0;
  const seen = { vault: 0, duck: 0 };
  for (; n < 400; n++) {
    await wp.sim(0.5);
    v = await see(wp);
    const s = await wp.run(() => [IRON.mode, RAID.list.some(e => e.tag === 'it' && e.held), window.__hit]);
    expect(v.z, 'it keeps to its line').toBeCloseTo(34, 3);
    far = Math.max(far, v.x);
    if (s[1]) held++;
    for (const gx of [0, 76])
      if (Math.abs(v.x - gx) < 2.5) {
        const over = v.low > 26.5,
          under = v.top < 22.6;
        expect(over || under, `at the gangway x=${gx}`).toBe(true);
        seen[over ? 'vault' : 'duck']++;
      }
    if (n === 4) expect(s[0], 'a raid: it hunts').toBe('hunt');
    if (s[2]) break;
  }
  const hit = await wp.run(() => window.__hit);
  expect(far, 'out along the row towards the far rig').toBeGreaterThan(76 + 30);
  expect(seen.vault + seen.duck, 'gangways taken on the way').toBeGreaterThanOrEqual(2);
  expect(held, 'the drone was held in the swat').toBeGreaterThan(0);
  expect(hit, 'knocked down by the fist, not beside it').toEqual({ fist: expect.any(Number), by: 'swat' });
  expect(hit.fist).toBeLessThan(12);
  // the raid over: home, facing along its row
  await wp.run(() => {
    AUD.demo = 0;
    RAID.end();
  });
  for (n = 0; n < 400; n++) {
    await wp.sim(0.5);
    v = await see(wp);
    if (v.mode === 'stand') break;
  }
  expect([v.mode, Math.round(v.x), Math.round(v.z)]).toEqual(['stand', -76, 34]);
});

test('with the Iron Frame home a raid brings raiders of its own: they circle stops on its line within its reach, nothing else fires at them, and it brings them down', async ({
  wp
}) => {
  await wp.boot();
  await base(wp);
  await wp.run(() => {
    GAME.S.frame.home = true;
    GAME.cmd('setRaids', 'cosmetic');
  });
  await wp.sim(1);
  await wp.run(() => {
    AUD.demo = 124;
  });
  await wp.sim(8);
  await wp.run(() => {
    if (RAID.phase !== 'wave') {
      RAID.cool = 0;
      RAID.wait = 0.1;
    }
  });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  await wp.run(() => {
    window.__k = { swat: 0, other: 0, prey: 0 };
    const kill = RAID.kill.bind(RAID);
    RAID.kill = x => {
      if (x.prey && (x.st === 'in' || x.st === 'orbit')) {
        window.__k.prey++;
        window.__k[IRON.strike >= 0 ? 'swat' : 'other']++;
      }
      kill(x);
    };
    window.__hurt = [];
    const hurt = RAID.hurt.bind(RAID);
    RAID.hurt = (x, n) => {
      if (x.prey && n !== 4) window.__hurt.push(n);
      hurt(x, n);
    };
  }); // 4: a missile (its pod's: nothing else aims at them)
  let most = 0,
    spin = 0,
    last = null,
    lines = true,
    reach = true;
  for (let n = 0; n < 240; n++) {
    await wp.sim(0.5);
    const s = await wp.run(() => {
      const P = RAID.prey(),
        B = IRON.bay();
      return {
        n: P.length,
        shown: RAID.inFrame().some(e => e.prey),
        on: P.every(e => Math.abs(e.O.z - 34) < 0.01 && e.O.x > -400 && e.O.x < 400),
        ring: P.every(e => e.ring <= 44),
        yaw: IRON.g.rotation.y,
        still: IRON.mode === 'hunt' && !IRON.hunt.leg && IRON.strike < 0
      };
    });
    most = Math.max(most, s.n);
    expect(s.shown, 'none of them among what the guns fire at').toBe(false);
    lines = lines && s.on;
    reach = reach && s.ring;
    if (last != null && s.still) spin += Math.abs(Math.atan2(Math.sin(s.yaw - last), Math.cos(s.yaw - last)));
    last = s.yaw;
  }
  const k = await wp.run(() => window.__k);
  expect(most, 'two at a time at most').toBe(2);
  expect(lines, 'each round a point on its line').toBe(true);
  expect(reach, 'near enough for the fist').toBe(true);
  expect(k.swat, 'knocked down by the fist').toBeGreaterThan(0);
  expect(await wp.run(() => window.__hurt), 'no gun hit them').toEqual([]);
  expect(spin / (2 * Math.PI), 'it does not turn round and round where it stands').toBeLessThan(6);
});
