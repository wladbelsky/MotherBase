// The paint shop in the page: a colour scheme rebuilds the platforms in other colours, camouflage is a pattern over
// the paint, helicopters are repainted, the PAINT card with its locks; nothing piles up
const { test, expect } = require('./support/harness');
/* the colours a platform's merged meshes carry, and how much of it is flagged as paint */
const paintOf = () => {
  const P = PLATFORMS[0],
    cols = new Set();
  let paint = 0,
    n = 0,
    missing = 0;
  P.group.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.color || o.name === 'pools') return;
    /* the lamps' pools of light carry a brightness, not paint */ const c = o.geometry.attributes.color,
      a = o.geometry.attributes.aPaint;
    if (!a) {
      missing++;
      return;
    }
    for (let i = 0; i < c.count; i += 3) {
      cols.add(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHex());
      n++;
      if (a.getX(i) === 1) paint++;
    }
  });
  return { cols: [...cols], share: paint / n, missing };
};

test('a colour scheme: the platforms are built again in its colours, the same platforms otherwise; back again leaves nothing behind', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    GAME.S.cells.push(
      { i: 1, j: 0, key: 'quarters', lvl: 2, job: null },
      { i: 0, j: 1, key: 'hangar', lvl: 2, job: null }
    );
    GAME.sync();
    __t.sim(1);
    __t.render();
  });
  const a = await wp.run(paintOf),
    s0 = await wp.run(() => __t.stats()),
    geo0 = await wp.run(() => renderer.info.memory.geometries);
  const shape = () =>
    PLATFORMS.map(p => {
      let n = 0;
      p.group.traverse(o => {
        if (o.isMesh) n += o.geometry.attributes.position.count;
      });
      return `${p.i},${p.j}:${p.key}${p.lvl}:${n}`;
    }).sort();
  const sh0 = await wp.run(shape);
  expect(a.missing, 'every vertex-colour mesh says what is paint').toBe(0);
  expect(a.share).toBeGreaterThan(0.1);
  expect(a.share).toBeLessThan(0.9);
  expect(a.cols).toContain(0xd2a021);
  expect(a.cols).toContain(0xd6d9d2);
  expect(await wp.run(() => GAME.cmd('setLook', 'base', 'coral').why)).toBe('locked');
  // a repaint is spread over frames (two platforms at once), and casts no ray for the lamps' pools again: what they light is kept by model
  const rp = await wp.run(() => {
    const pools = POOLS.size,
      real = _lray.intersectObjects;
    let rays = 0;
    _lray.intersectObjects = function () {
      rays++;
      return real.apply(this, arguments);
    };
    const ok = GAME.cmd('setLook', 'base', 'slate').ok,
      stale = [PLATFORMS.filter(P => P.stale).length];
    for (let k = 0; k < 4 && PLATFORMS.some(P => P.stale); k++) {
      __t.sim(0.05);
      stale.push(PLATFORMS.filter(P => P.stale).length);
    }
    _lray.intersectObjects = real;
    return {
      ok,
      stale,
      rays,
      pools,
      after: POOLS.size,
      n: PLATFORMS.length,
      lit: PLATFORMS.filter(P => P.group.getObjectByName('pools')).length
    };
  });
  expect(rp.ok).toBe(true);
  expect(rp.n).toBe(3);
  expect(rp.stale, 'two at the click, the last the frame after').toEqual([1, 0]);
  expect(rp.rays, 'no ray cast').toBe(0);
  expect(rp.after).toBe(rp.pools);
  expect(rp.lit, 'the pools are there all the same').toBe(3);
  const b =
    (await wp.run(() => {
      __t.sim(0.5);
      __t.render();
      return null;
    })) || (await wp.run(paintOf));
  expect(b.cols).toContain(0x5d6670);
  expect(b.cols).not.toContain(0xd2a021);
  expect(b.cols).toContain(0x6b88a0);
  expect(await wp.run(shape), 'the same platforms, vertex for vertex').toEqual(sh0);
  expect(await wp.run(() => [PAL.leg, PAINT.on.base, BRIDGES.length, PLATFORMS.length])).toEqual([
    0x5d6670,
    'slate',
    2,
    3
  ]);
  const s1 = await wp.run(() => __t.stats());
  expect(Math.abs(s1.mean[0] - s0.mean[0]) + Math.abs(s1.mean[2] - s0.mean[2]), 'it looks different').toBeGreaterThan(
    0.3
  );
  // the scheme is in the save
  await wp.reload();
  expect(await wp.run(() => [GAME.S.look.base, PAL.leg, PLATFORMS.length])).toEqual(['slate', 0x5d6670, 3]);
  await wp.run(() => {
    GAME.cmd('setLook', 'base', 'stock');
    __t.sim(0.5);
    __t.render();
  });
  expect((await wp.run(paintOf)).cols).toContain(0xd2a021);
  expect(await wp.run(() => PAL.leg)).toBe(0xd2a021);
  const geo1 = await wp.run(() => renderer.info.memory.geometries);
  await wp.run(() => {
    for (const id of ['arctic', 'slate', 'stock']) {
      GAME.cmd('setLook', 'base', id);
      __t.sim(0.3);
      __t.render();
    }
  });
  expect(await wp.run(() => renderer.info.memory.geometries), 'schemes back and forth: no geometry left behind').toBe(
    geo1
  );
});

test('camouflage is a pattern over the paint only; helicopters take a scheme and a camouflage of their own', async ({
  wp
}) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.money = 1e6;
    S.res.mat = 1e4;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 1, job: null });
    for (let k = 2; k < 9; k++)
      S.cells.push({ i: (k % 3) - 1, j: -1 - ((k / 3) | 0), key: 'storage', lvl: 1, job: null });
    GAME.sync();
    GAME.cmd('buyHeli', 1, 0, 'medium');
    __t.sim(62);
    __t.render();
  });
  const plain = await wp.run(() => __t.stats()),
    n0 = await wp.run(() => Object.keys(VC_MATS).length);
  expect(await wp.run(() => [CAMO.base, CAMO.heli])).toEqual([null, null]);
  for (const id of ['sea', 'dazzle', 'tiger', 'splinter', 'weathered']) {
    await wp.run(id => {
      GAME.S.look.got.push('camo.' + id);
      return GAME.cmd('setLook', 'camo', id);
    }, id);
    const s = await wp.run(() => {
      __t.sim(0.2);
      return __t.stats();
    });
    expect(
      Math.abs(s.mean[0] - plain.mean[0]) + Math.abs(s.mean[1] - plain.mean[1]) + Math.abs(s.mean[2] - plain.mean[2]),
      id + ' shows'
    ).toBeGreaterThan(0.15);
    expect(await wp.run(() => [CAMO.base.style, PAINT.on.camo])).toEqual([
      { sea: 'blotch', dazzle: 'dazzle', tiger: 'stripes', splinter: 'splinter', weathered: 'weather' }[id],
      id
    ]);
  }
  expect(await wp.run(() => Object.keys(VC_MATS).length), 'the same handful of materials').toBe(n0);
  await wp.run(() => {
    GAME.cmd('setLook', 'camo', 'none');
    __t.sim(0.2);
  });
  const back = await wp.run(() => __t.stats());
  expect(Math.abs(back.mean[0] - plain.mean[0])).toBeLessThan(0.6);
  // helicopters: the scheme rebuilds their models, the camouflage flags their paint as 2
  const heli = () => {
    const V = HELIS.list.find(v => v.type === 'medium'),
      cols = new Set();
    let two = 0,
      n = 0;
    V.g.traverse(o => {
      const c = o.geometry && o.geometry.attributes.color,
        a = o.geometry && o.geometry.attributes.aPaint;
      if (!c || !a) return;
      for (let i = 0; i < c.count; i += 3) {
        cols.add(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHex());
        n++;
        if (a.getX(i) === 2) two++;
      }
    });
    return { cols: [...cols], share: two / n, vis: V.g.visible, ph: V.ph };
  };
  const h0 = await wp.run(heli);
  expect(h0.cols).toContain(0xd8dcd6);
  expect(h0.share).toBeGreaterThan(0.3);
  await wp.run(() => {
    GAME.cmd('setLook', 'heli', 'rescue');
    __t.sim(0.3);
  });
  let h1 = await wp.run(heli);
  expect(h1.cols).toContain(0xc23b2e);
  expect([h1.vis, h1.ph]).toEqual([true, 'parked']);
  await wp.run(() => {
    GAME.S.look.got.push('heli.black', 'camoH.dazzle');
    GAME.cmd('setLook', 'heli', 'black');
    GAME.cmd('setLook', 'camoH', 'dazzle');
    __t.sim(0.3);
    __t.render();
  });
  h1 = await wp.run(heli);
  expect(h1.cols).toContain(0x26292d);
  expect(h1.cols).not.toContain(0xd8dcd6);
  expect(h1.share).toBeGreaterThan(0.3);
  expect(await wp.run(() => [CAMO.base, CAMO.heli.style, HELIS.list.length, GAME.S.helis.length])).toEqual([
    null,
    'dazzle',
    2,
    2
  ]);
  // a helicopter's slung container goes with its model: repainting a fleet that has carried loads leaves nothing behind
  const lugged = () =>
    wp.run(() => {
      for (const V of HELIS.list) {
        V.kind = 'supply';
        V.ok = true;
        HELIS.cargoOn(V);
      }
      __t.render();
      return [renderer.info.memory.geometries, HELIS.list.filter(V => V.cargo).length];
    });
  const g0 = await lugged();
  expect(g0[1]).toBe(2);
  for (const id of ['rescue', 'black', 'rescue', 'black']) {
    await wp.run(id => {
      GAME.cmd('setLook', 'heli', id);
      __t.sim(0.3);
    }, id);
    const g1 = await lugged();
    expect(g1, 'after ' + id).toEqual(g0);
  }
  expect(
    await wp.run(() => {
      const e = RAID.pool.find(e => e.kind === 'heli');
      let two = 0;
      e.g.traverse(o => {
        const a = o.geometry && o.geometry.attributes.aPaint;
        if (a) for (let i = 0; i < a.count; i++) if (a.getX(i)) two++;
      });
      return two;
    }),
    'the raiders wear none of it'
  ).toBe(0);
});

test('the PAINT card: swatches, what a locked one asks for, buying one, the base and the helicopters apart', async ({
  wp
}) => {
  await wp.boot();
  await wp.page.click('#paintBtn');
  let c = await wp.run(() => ({
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' '),
    sw: [...document.querySelectorAll('#card .sw')].map(b => [
      b.dataset.slot + '.' + b.dataset.id,
      b.disabled,
      b.className.replace('sw', '').trim()
    ]),
    on: document.getElementById('paintBtn').classList.contains('on')
  }));
  expect(c.on).toBe(true);
  expect(c.txt).toContain('PAINT SHOP');
  expect(c.txt).toContain('COLOR SCHEME');
  expect(c.txt).toContain('CAMOUFLAGE');
  expect(c.sw.find(s => s[0] === 'base.stock')).toEqual(['base.stock', false, 'on']);
  expect(c.sw.find(s => s[0] === 'base.slate')).toEqual(['base.slate', false, '']);
  expect(
    c.sw.find(s => s[0] === 'base.coral'),
    "a medal's look is not listed until it is won"
  ).toBe(undefined);
  expect(c.sw.find(s => s[0] === 'base.desert')).toEqual(['base.desert', true, 'poor locked']);
  expect(c.txt).not.toContain('platforms built');
  expect(c.txt).toContain('$20.0k');
  const open = await wp.run(() =>
    ['base', 'camo'].map(s => Object.keys(LOOKS[s]).filter(id => !LOOKS[s][id].need).length)
  );
  expect(open[0]).toBeLessThan(12);
  expect(open[0]).toBeGreaterThan(4);
  expect([
    c.sw.filter(s => s[0].startsWith('base.')).length,
    c.sw.filter(s => s[0].startsWith('camo.')).length
  ]).toEqual(open);
  await wp.run(() => {
    GAME.S.ops.flown = 50;
    UI.draw();
  }); // Navy: 50 contracts completed
  expect(
    await wp.run(() => {
      const b = document.querySelector('#card .sw[data-slot="base"][data-id="navy"]');
      return b ? [b.disabled, b.className] : null;
    })
  ).toEqual([false, 'sw']);
  await wp.run(() => {
    GAME.S.ops.flown = 0;
    UI.draw();
  });
  await wp.page.click('#card .sw[data-id="arctic"]');
  expect(
    await wp.run(() => [GAME.S.look.base, PAL.leg, document.querySelector('#card .sw.on[data-slot="base"]').dataset.id])
  ).toEqual(['arctic', 0xe4e7ea, 'arctic']);
  await wp.run(() => {
    GAME.S.res.money = 25000;
    UI.refresh();
  });
  expect(await wp.run(() => document.querySelector('#card .sw[data-id="desert"]').className)).toBe('sw buy');
  await wp.page.click('#card .sw[data-id="desert"]');
  expect(await wp.run(() => [GAME.S.look.base, GAME.S.res.money, GAME.S.look.got])).toEqual([
    'desert',
    5000,
    ['base.desert']
  ]);
  await wp.page.click('#card [data-act="ptab"][data-tab="heli"]');
  c = await wp.run(() => ({
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' '),
    sw: [...document.querySelectorAll('#card .sw')].map(b => b.dataset.slot + '.' + b.dataset.id)
  }));
  expect(c.txt).toContain('THE HELICOPTERS');
  expect(c.sw).toContain('heli.rescue');
  expect(c.sw).toContain('camoH.splinter');
  expect(c.sw, 'a medal look not won').not.toContain('camoH.tiger');
  expect(c.sw.some(s => s.startsWith('base.'))).toBe(false);
  await wp.page.click('#card .sw[data-id="rescue"]');
  expect(await wp.run(() => [GAME.S.look.heli, PAINT.on.heli])).toEqual(['rescue', 'rescue']);
  const r = await wp.run(() => {
    const e = document.getElementById('card').getBoundingClientRect(),
      b = document.getElementById('paintBtn').getBoundingClientRect();
    return [e.top >= 40, b.top - e.bottom > 0];
  });
  expect(r).toEqual([true, true]);
  await wp.page.click('#paintBtn');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
});
