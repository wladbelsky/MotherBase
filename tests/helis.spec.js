// Helicopters in the scene: the models, a whole flight from the pad and back, pads never shared
const { test, expect } = require('./support/harness');

test('the four models: sane, bigger by class, with their rotors', async ({ wp }) => {
  await wp.boot();
  const rows = await wp.run(() =>
    ['light', 'medium', 'heavy', 'attack'].map(t => {
      const g = buildHeli(t);
      let tris = 0,
        meshes = 0;
      g.traverse(o => {
        if (o.isMesh) {
          meshes++;
          tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        }
      });
      const b = new THREE.Box3();
      g.updateMatrixWorld(true);
      g.traverse(o => {
        if (o.isMesh && !/^disc/.test(o.name)) b.expandByObject(o);
      });
      const has = n => !!g.getObjectByName(n),
        r = {
          t,
          tris,
          meshes,
          len: b.max.x - b.min.x,
          wide: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z),
          lo: b.min.y,
          R: g.userData.R,
          rotor: has('rotor') && has('blades') && has('disc'),
          rotor2: has('rotor2') && has('blades2') && has('disc2'),
          tail: has('trotor'),
          parts: g.children.filter(c => c.userData.part).length
        };
      disposeTree(g);
      return r;
    })
  );
  for (const r of rows) {
    expect(r.rotor, r.t).toBe(true);
    expect([r.rotor2, r.tail], r.t + ': two main rotors and no tail rotor, or one and a tail rotor').toEqual(
      r.t === 'heavy' ? [true, false] : [false, true]
    );
    expect(r.parts, r.t + ' static nodes folded away').toBe(0);
    expect(r.tris, r.t).toBeGreaterThan(1200);
    expect(r.tris, r.t).toBeLessThan(5000);
    expect(r.meshes, r.t + ' merged').toBeLessThan(14);
    expect(Math.abs(r.lo), r.t + ' stands on the ground').toBeLessThan(0.15);
    expect(r.wide, r.t + ': nose, tail and blades stay over a helideck (r 11)').toBeLessThanOrEqual(11.5);
  }
  const R = Object.fromEntries(rows.map(r => [r.t, r.R]));
  expect(R.light).toBeLessThan(R.medium);
  expect(R.medium).toBeLessThan(R.heavy);
  expect(R.heavy * 2, 'the heavy one fits the smallest pad it may use').toBeLessThanOrEqual(8.4 * 2 + 6);
});

test('a whole flight: parked, spool, lift, off the screen, back in time, down on its pad, unloading', async ({
  wp
}) => {
  await wp.boot();
  await wp.sim(0.2);
  const pad = await wp.run(() => {
    const V = HELIS.list[0],
      p = PLATFORMS[0].pads[0];
    return {
      ph: V.ph,
      vis: V.g.visible,
      d: Math.hypot(V.g.position.x - p.x, V.g.position.z - p.z),
      y: V.g.position.y - p.y,
      n: HELIS.list.length
    };
  });
  expect(pad).toEqual({ ph: 'parked', vis: true, d: 0, y: 0, n: 1 });
  const seen = [];
  let landedEarly = false,
    maxY = 0,
    hiddenWhileGone = true;
  const total = await wp.run(() => {
    __t.sim(5.05);
    return GAME.S.helis[0].c.time;
  });
  for (let t = 0; t < total + 60; t += 1) {
    await wp.sim(1);
    const s = await wp.run(() => {
      const V = HELIS.list[0],
        h = GAME.S.helis[0];
      return { ph: V.ph, vis: V.g.visible, st: h.st, y: V.g.position.y, rot: V.rot, disc: V.disc.visible };
    });
    if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
    if (s.ph === 'away' && s.vis) hiddenWhileGone = false;
    if (s.ph === 'parked' && s.st === 'out' && seen.includes('inbound')) landedEarly = true;
    if (s.ph === 'lift' || s.ph === 'depart') {
      maxY = Math.max(maxY, s.y);
      expect(s.disc, 'the rotor is a blur in flight').toBe(true);
    }
    if (s.st === 'ready' && s.ph === 'parked' && seen.includes('descend')) break;
  }
  expect(
    seen.filter(p => p !== 'lower' && p !== 'hop'),
    'a supply run sets its load down on the way'
  ).toEqual(['spool', 'lift', 'depart', 'away', 'inbound', 'descend', 'parked']);
  expect(hiddenWhileGone).toBe(true);
  expect(maxY).toBeGreaterThan(40);
  expect(landedEarly, 'it touches down as the sortie ends, not before').toBe(false);
  const end = await wp.run(() => {
    const V = HELIS.list[0],
      p = PLATFORMS[0].pads[0];
    return {
      d: Math.hypot(V.g.position.x - p.x, V.g.position.z - p.z),
      y: Math.abs(V.g.position.y - p.y),
      flown: GAME.S.ops.flown,
      ev: GAME.events.map(e => e.type).filter(t => t !== 'launch')
    };
  });
  expect(end.d).toBeLessThan(0.01);
  expect(end.y).toBeLessThan(0.01);
  expect(end.flown).toBe(1);
  expect(
    end.ev.filter(t => t === 'landed' || t === 'unloaded').slice(0, 2),
    'whatever the contract brought in between'
  ).toEqual(['landed', 'unloaded']);
});

for (const store of [true, false])
  test(
    'a supply run sets its container down on a deck before it lands: ' +
      (store ? 'on the storage platform nearest its pad' : 'on the command platform when there is no store'),
    async ({ wp }) => {
      {
        await wp.boot();
        await wp.run(store => {
          const S = GAME.S;
          S.ops.auto = false;
          S.res.fuel = 500;
          if (store)
            S.cells.push(
              { i: 1, j: 0, key: 'storage', lvl: 1, job: null },
              { i: 0, j: 1, key: 'storage', lvl: 2, job: null }
            );
          S.cells.push({ i: -1, j: 0, key: 'rig', lvl: 1, job: null });
          S.board = [
            { id: S.ops.nextId++, kind: 'supply', min: 2, fuel: 5, chance: 1, reward: { mat: 50 }, exp: 1e15 }
          ];
          GAME.sync();
        }, store);
        await wp.sim(0.3);
        expect(
          await wp.run(() => {
            const S = GAME.S,
              r = GAME.cmd('dispatch', S.helis[0].id, S.board[0].id);
            S.helis[0].c.ok = true;
            return r.ok;
          })
        ).toBe(true);
        const seen = [];
        let sunk = 0,
          down = null,
          early = false,
          hopFar = 0,
          swing = 0,
          lineLeft = 0;
        for (let t = 0; t < 400; t++) {
          await wp.sim(0.5);
          const s = await wp.run(() => {
            const V = HELIS.list[0],
              h = GAME.S.helis[0],
              c = V.cargo,
              p = V.pad;
            // the container against what stands under it: any platform's deck it is over
            let over = null;
            if (c && c.visible)
              for (const P of PLATFORMS)
                if (
                  Math.abs(c.position.x - P.group.position.x) < DECK_HALF &&
                  Math.abs(c.position.z - P.group.position.z) < DECK_HALF
                )
                  over = P.key;
            if (c && c.visible)
              for (const P of PLATFORMS)
                if (
                  P.drop &&
                  Math.hypot(
                    c.position.x - P.group.position.x - P.drop.x,
                    c.position.z - P.group.position.z - P.drop.z
                  ) < 6
                )
                  over = P.key;
            return {
              ph: V.ph,
              st: h.st,
              cargo:
                c && c.visible
                  ? {
                      x: c.position.x,
                      y: c.position.y,
                      z: c.position.z,
                      slung: c.userData.slung,
                      over,
                      line: c.userData.line.visible,
                      tilt: Math.abs(c.rotation.x) + Math.abs(c.rotation.z)
                    }
                  : null,
              gy: V.g.position.y,
              pad: p && { x: p.x, y: p.y, z: p.z },
              hx: V.g.position.x,
              hz: V.g.position.z
            };
          });
          if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
          if (s.cargo && s.cargo.over && s.cargo.y < 24 - 0.05) sunk++;
          if (s.cargo && !s.cargo.slung && !down) down = s.cargo;
          if (s.cargo) {
            swing = Math.max(swing, s.cargo.tilt);
            if (!s.cargo.slung) {
              if (s.cargo.line) lineLeft++;
              if (s.cargo.tilt > 1e-9) lineLeft++;
            } else if (!s.cargo.line) lineLeft++;
          }
          if (s.ph === 'hop') hopFar = Math.max(hopFar, s.gy);
          if (s.ph === 'parked' && s.st === 'out' && seen.includes('inbound')) early = true;
          if (s.st === 'ready' && s.ph === 'parked' && seen.includes('descend')) break;
        }
        expect(seen, store ? 'with a store' : 'without').toEqual([
          'spool',
          'lift',
          'depart',
          'away',
          'inbound',
          'lower',
          'hop',
          'descend',
          'parked'
        ]);
        expect(sunk, 'the container never goes through a deck').toBe(0);
        expect(early).toBe(false);
        expect(swing, 'it swings a little under the helicopter').toBeGreaterThan(0.03);
        expect(swing).toBeLessThan(0.2);
        expect(lineLeft, 'set down it stands level and the sling is gone; slung it has its sling').toBe(0);
        expect(down, 'it was set down').not.toBe(null);
        expect(down.y, 'on the cargo deck').toBeCloseTo(24, 1);
        expect(Math.abs(down.z - Math.round(down.z / 76) * 76), 'the ledge off the deck').toBeGreaterThan(20);
        expect(down.over).toBe(store ? 'storage' : 'command');
        if (store)
          expect(
            await wp.run(d => {
              const p = HELIS.list[0].pad,
                far = P => {
                  const q = P.drop;
                  return !q ? 1e9 : Math.hypot(P.group.position.x + q.x - p.x, P.group.position.z + q.z - p.z);
                };
              return PLATFORMS.filter(P => P.key === 'storage').every(
                P => far(P) >= Math.hypot(d.x - p.x, d.z - p.z) - 0.01
              );
            }, down),
            'the store nearest its pad'
          ).toBe(true);
        // where it stands is flat and bare: nothing of the platform (a turning crane aside) over the container's footprint
        expect(
          await wp.run(d => {
            const rc = new THREE.Raycaster(),
              ms = [];
            for (const P of PLATFORMS) {
              P.group.updateMatrixWorld(true);
              P.group.traverse(n => {
                let c = n,
                  crane = false;
                for (; c; c = c.parent) if (c.name === 'crane') crane = true;
                if (n.isMesh && !crane) ms.push(n);
              });
            }
            return [
              [0, 0],
              [3, 1.2],
              [-3, -1.2],
              [3, -1.2],
              [-3, 1.2],
              [1.5, 0.6],
              [-1.5, 0.6],
              [1.5, -0.6],
              [-1.5, -0.6],
              [2.2, 0],
              [-2.2, 0],
              [0.7, 1.1],
              [-0.7, -1.1]
            ]
              .map(([a, b]) => {
                rc.set(new THREE.Vector3(d.x + a, 400, d.z + b), new THREE.Vector3(0, -1, 0));
                const h = rc.intersectObjects(ms, false)[0];
                let n = h && h.object,
                  nm = '';
                while (n && !nm) {
                  nm = n.name;
                  n = n.parent;
                }
                return h ? (Math.abs(h.point.y - d.y) < 0.7 ? '' : nm + ' ' + h.point.y.toFixed(1)) : 'none';
              })
              .join('');
          }, down),
          JSON.stringify(down)
        ).toBe('');
        expect(await wp.run(() => [GAME.S.ops.flown, HELIS.list[0].cargo.visible])).toEqual([1, false]);
      }
    }
  );

for (const lvl of [2, 1])
  test(`a helicopter hit on its sortie ${lvl > 1 ? 'sets its wounded down on the medbay pad, then flies home' : 'flies straight home: the medbay has no pad yet'}; it is down as the sortie ends`, async ({
    wp
  }) => {
    await wp.boot();
    await wp.run(lvl => {
      const S = GAME.S,
        h = S.helis[0];
      S.ops.auto = false;
      S.res.fuel = 500;
      S.cells.push({ i: 1, j: 0, key: 'medbay', lvl, job: null });
      GAME.sync();
      S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 2, fuel: 5, chance: 0, reward: { money: 50 }, exp: 1e15 }];
      GAME.cmd('dispatch', h.id, S.board[0].id);
    }, lvl);
    expect(
      await wp.run(() => [
        GAME.S.helis[0].st,
        GAME.S.helis[0].c.ok,
        PLATFORMS.find(P => P.key === 'medbay').pads.length
      ])
    ).toEqual(['out', false, lvl > 1 ? 1 : 0]);
    const seen = [];
    let stay = null,
      party = 0,
      early = false,
      late = 0;
    for (let k = 0; k < 800; k++) {
      await wp.sim(0.5);
      const s = await wp.run(() => {
        const V = HELIS.list[0],
          h = GAME.S.helis[0],
          P = PLATFORMS.find(P => P.key === 'medbay'),
          p = P.pads[0];
        return {
          ph: V.ph,
          st: h.st,
          x: V.g.position.x,
          y: V.g.position.y,
          z: V.g.position.z,
          rot: V.rot,
          figs: (V.medFigs || []).filter(m => m.visible).length,
          med: p && { x: P.group.position.x + p.x, y: p.y, z: P.group.position.z + p.z },
          pad: V.pad && { x: V.pad.x, y: V.pad.y, z: V.pad.z }
        };
      });
      if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
      if (s.ph === 'medstay') {
        stay = s;
        party = Math.max(party, s.figs);
      }
      if (s.ph === 'parked' && s.st === 'out' && seen.includes('inbound')) early = true;
      if (s.st !== 'out' && s.ph !== 'parked' && seen.includes('inbound')) late++;
      if (s.st !== 'out' && s.ph === 'parked' && seen.includes('descend')) {
        expect(Math.hypot(s.x - s.pad.x, s.z - s.pad.z), 'home on its own pad').toBeLessThan(0.1);
        expect(s.figs).toBe(0);
        break;
      }
    }
    expect(seen).toEqual(
      lvl > 1
        ? ['spool', 'lift', 'depart', 'away', 'inbound', 'meddown', 'medstay', 'medup', 'hop', 'descend', 'parked']
        : ['spool', 'lift', 'depart', 'away', 'inbound', 'descend', 'parked']
    );
    expect(early, 'not down before the sortie ends').toBe(false);
    expect(late, 'nor long after it (half-second looks)').toBeLessThanOrEqual(8);
    if (lvl > 1) {
      expect(Math.hypot(stay.x - stay.med.x, stay.z - stay.med.z), 'on the medbay pad').toBeLessThan(0.1);
      expect(stay.y).toBeCloseTo(stay.med.y, 1);
      expect(stay.rot, 'rotors turning').toBe(1);
      expect(party, 'the wounded are carried off').toBeGreaterThanOrEqual(1);
    }
  });

test('review 6: with little of its sortie left a hit helicopter skips the medbay and is down on time; a Viper comes home from a fight no faster than it flies', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = false;
    S.res.fuel = 500;
    S.cells.push({ i: 1, j: 0, key: 'medbay', lvl: 2, job: null });
    GAME.sync();
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 6, fuel: 5, chance: 0, reward: { money: 50 }, exp: 1e15 }];
    GAME.cmd('dispatch', h.id, S.board[0].id);
  });
  await wp.sim(0.5);
  for (let k = 0; k < 200 && (await wp.run(() => HELIS.list[0].ph !== 'away')); k++) await wp.sim(0.5);
  await wp.run(() => {
    GAME.S.helis[0].t = 26;
  }); // as if the page came back with 26 s of the sortie left: less than a stop at the medbay takes
  const seen = [];
  let late = 0;
  for (let k = 0; k < 200; k++) {
    await wp.sim(0.5);
    const s = await wp.run(() => ({ ph: HELIS.list[0].ph, st: GAME.S.helis[0].st }));
    if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
    if (s.st !== 'out' && s.ph !== 'parked') late++;
    if (s.st !== 'out' && s.ph === 'parked') break;
  }
  expect(seen.filter(p => p.startsWith('med'))).toEqual([]);
  expect(seen).toContain('descend');
  expect(late, 'half-second looks after the sortie ended').toBeLessThanOrEqual(8);
  expect(await wp.run(() => [FLY.med, MED.down + MED.stay + MED.up + FLY.hop[1]])).toEqual([28.5, 28.5]);
});

test('a reload in mid-flight: gone from the screen, then home on time', async ({ wp }) => {
  await wp.boot();
  await wp.sim(40);
  expect(await wp.run(() => [GAME.S.helis[0].st, HELIS.list[0].ph])).toEqual(['out', 'away']);
  await wp.reload();
  await wp.sim(0.2);
  const s = await wp.run(() => ({
    st: GAME.S.helis[0].st,
    ph: HELIS.list[0].ph,
    vis: HELIS.list[0].g.visible,
    left: GAME.S.helis[0].t
  }));
  expect([s.st, s.ph, s.vis]).toEqual(['out', 'away', false]);
  await wp.sim(s.left + 30);
  expect(await wp.run(() => [HELIS.list[0].ph, HELIS.list[0].g.visible, GAME.S.ops.flown])).toEqual([
    'parked',
    true,
    1
  ]);
});

test('two idle helicopters of one pad: one stands on it, the other stays in the hangar, they do not take turns', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    GAME.cmd('setPilot', 'off');
    S.res.money = 1e7;
    S.res.fuel = 0;
    S.sell.fuel = 1e9;
    S.helis.push(Object.assign({}, S.helis[0], { id: 99, type: 'medium', st: 'ready', c: null, t: 0 }));
    S.helis[0].st = 'ready';
    S.helis[0].c = null;
  });
  let swaps = 0,
    two = 0,
    last = null;
  for (let k = 0; k < 120; k++) {
    const v = await wp.run(() => {
      GAME.S.res.fuel = 0;
      __t.sim(0.05);
      return HELIS.list.filter(V => V.g.visible).map(V => V.id);
    });
    if (v.length > 1) two++;
    if (last != null && v.length && v[0] !== last) swaps++;
    if (v.length) last = v[0];
  }
  expect(await wp.run(() => GAME.S.helis.map(h => h.st))).toEqual(['ready', 'ready']);
  expect(two).toBe(0);
  expect(swaps).toBe(0);
  expect(last).not.toBe(null);
});

test('three helicopters on two pads: never two on one, all of them fly, nothing leaks', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 1e7;
    S.res.mat = 1e6;
    S.res.fuel = 1e6;
    S.sell.fuel = 1e9;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null });
    GAME.sync();
    for (const t of ['heavy', 'medium', 'attack']) GAME.cmd('buyHeli', 1, 0, t);
    __t.sim(70);
    S.res.fuel = 1e6;
  }); // a level 3 helipad with its three bought
  expect(await wp.run(() => GAME.S.helis.map(h => h.type))).toEqual(['light', 'heavy', 'medium', 'attack']);
  const geo0 = await wp.run(() => {
    __t.sim(30);
    __t.render();
    return renderer.info.memory.geometries;
  });
  let clash = 0,
    flew = new Set(),
    most = 0;
  for (let k = 0; k < 240; k++) {
    await wp.run(() => {
      GAME.S.res.fuel = 1e6;
      __t.sim(10);
    });
    const v = await wp.run(() =>
      HELIS.list
        .filter(V => V.g.visible)
        .map(V => ({
          id: V.id,
          ph: V.ph,
          x: V.g.position.x,
          y: V.g.position.y,
          z: V.g.position.z,
          pad: V.pad && V.pad.key
        }))
    );
    most = Math.max(most, v.length);
    for (const a of v) {
      if (a.ph !== 'parked') flew.add(a.id);
      for (const b of v) if (a.id < b.id && a.pad && a.pad === b.pad) clash++;
    }
  }
  expect(clash).toBe(0);
  expect(flew.size, 'every helicopter was seen flying').toBe(4);
  expect(most).toBeGreaterThanOrEqual(2);
  const end = await wp.run(() => {
    __t.render();
    return { geo: renderer.info.memory.geometries, flown: GAME.S.ops.flown, busy: HELIS.busy.size };
  });
  expect(end.flown).toBeGreaterThan(8);
  expect(
    end.geo - geo0,
    'cargo and figures are made once and reused (a container a helicopter, a few figures; pools of light, first drawn when dusk comes)'
  ).toBeLessThan(26);
  expect(end.busy).toBeLessThanOrEqual(4);
  expect(await wp.run(() => PLATFORMS.map(p => p.pads.length)), 'a pad for every bay of the helipad').toEqual([1, 3]);
  expect(
    await wp.run(() =>
      [1, 2, 3].map(l => {
        const P = buildPlatform('hangar', l, {}),
          n = P.pads.length,
          hi = P.pads.filter(p => p.y > MAIN_Y + 5).length;
        disposePlatform(P);
        return [n, hi];
      })
    ),
    "the hangar: a pad on the deck and one on each shed's roof"
  ).toEqual([
    [2, 1],
    [3, 2],
    [4, 3]
  ]);
});
