// The platform kit: every module builds at every level, levels grow, platforms come and go without leaking
const { test, expect } = require('./support/harness');

test('every module builds at its three levels with a sane model', async ({ wp }) => {
  await wp.boot();
  const rows = await wp.run(() =>
    MODULE_KEYS.flatMap(k =>
      [1, 2, 3].map(l => {
        const P = buildPlatform(k, l, {});
        let tris = 0,
          meshes = 0,
          nan = false;
        P.group.traverse(o => {
          if (!o.isMesh) return;
          meshes++;
          const p = o.geometry.attributes.position;
          tris += (o.geometry.index ? o.geometry.index.count : p.count) / 3;
          for (let i = 0; i < p.array.length; i += 97) if (Number.isNaN(p.array[i])) nan = true;
        });
        const box = new THREE.Box3().setFromObject(P.group),
          r = {
            k,
            l,
            tris,
            meshes,
            nan,
            legs: P.legs.length,
            top: box.max.y,
            lo: box.min.y,
            wide: Math.max(box.max.x, -box.min.x, -box.min.z),
            parts: P.group.children.filter(c => c.userData.part).length,
            lights: P.navMats.length
          };
        disposePlatform(P);
        return r;
      })
    )
  );
  expect(rows.length).toBe(60);
  for (const r of rows) {
    const id = `${r.k} L${r.l}`;
    expect(r.nan, id).toBe(false);
    expect(r.legs, id).toBe(4);
    expect(r.tris, id + ' triangles').toBeGreaterThan(4000);
    expect(r.tris, id + ' triangles').toBeLessThan(60000);
    expect(r.meshes, id + ' merged into a few meshes').toBeLessThan(45);
    expect(r.parts, id + ' static nodes folded away').toBe(0);
    expect(r.top, id + ' stands above its deck').toBeGreaterThan(27);
    expect(r.lo, id + ' legs under the sea').toBeLessThan(-10);
    expect(r.lights, id).toBeGreaterThanOrEqual(2);
  }
  for (const k of new Set(rows.map(r => r.k))) {
    // every level is a model of its own
    const t = rows.filter(r => r.k === k).map(r => r.tris);
    expect(new Set(t).size, k + ' levels differ').toBe(3);
  }
});

test('the walkways from gate to gate are clear on every module at every level', async ({ wp }) => {
  await wp.boot();
  const blocked = await wp.run(() => {
    const out = [],
      rc = new THREE.Raycaster(),
      o = new V3(),
      dir = new V3();
    for (const k of MODULE_KEYS)
      for (const l of [1, 2, 3]) {
        const P = buildPlatform(k, l, {});
        P.group.updateMatrixWorld(true);
        const meshes = [];
        P.group.traverse(n => {
          if (n.isMesh && !/^gate/.test(n.name) && !(n.parent && /^gate/.test(n.parent.name))) meshes.push(n);
        });
        for (const along of ['x', 'z'])
          for (const off of [-1.7, -0.8, 0, 0.8, 1.7])
            for (const h of [0.4, 1.2, 2.1]) {
              if (along === 'x') {
                o.set(-19.6, MAIN_Y + h, off);
                dir.set(1, 0, 0);
              } else {
                o.set(off, MAIN_Y + h, -19.6);
                dir.set(0, 0, 1);
              }
              rc.set(o, dir);
              rc.far = 39.2;
              const hit = rc.intersectObjects(meshes, false)[0];
              if (hit) {
                out.push(
                  `${k} L${l}: the ${along} walkway is blocked at ${hit.point.x.toFixed(1)}, ${(hit.point.y - MAIN_Y).toFixed(1)}, ${hit.point.z.toFixed(1)}`
                );
                break;
              }
            }
        disposePlatform(P);
      }
    return out;
  });
  expect(blocked).toEqual([]);
});

test('a base of every module runs and renders; rebuilding it leaks nothing', async ({ wp }) => {
  await wp.boot({ query: '?base=demo&lvl=3' });
  await wp.sim(10);
  const a = await wp.run(() => {
    __t.render();
    return {
      n: PLATFORMS.length,
      bridges: BRIDGES.length,
      nav: NAV_MATS.length,
      geo: renderer.info.memory.geometries,
      calls: renderer.info.render.drawCalls,
      flares: PLATFORMS.reduce((s, p) => s + p.flares.length, 0),
      pads: PLATFORMS.reduce((s, p) => s + p.pads.length, 0),
      viewH: ENV.viewH
    };
  });
  expect(a.n).toBe(20);
  expect(a.bridges).toBeGreaterThan(8);
  expect(a.flares).toBeGreaterThanOrEqual(3);
  expect(a.pads).toBeGreaterThanOrEqual(4);
  expect(a.viewH, 'the camera frames the whole base').toBeGreaterThan(200);
  expect(a.calls).toBeLessThan(900);
  // every geometry is counted once it has been drawn, and a lamp that blinks is not drawn while it is dark: frames over a whole blink (the slowest is 4 s)
  // before counting, or the count hangs on the moment looked at (a forklift on the Materials store 'leaked' one this way: review 6)
  for (let i = 0; i < 3; i++) {
    await wp.run(() => layoutBase('demo', 3));
    await wp.sim(2);
  }
  const b = await wp.run(() => {
    for (let k = 0; k < 50; k++) {
      __t.sim(0.1);
      __t.render();
    }
    return { nav: NAV_MATS.length, geo: renderer.info.memory.geometries, live: FX.flame.live.length };
  });
  expect(b.nav).toBe(a.nav);
  expect(b.geo, 'no more than at start (the warm-up also uploads the hidden gates)').toBeLessThanOrEqual(a.geo);
  const c = await wp.run(() => {
    layoutBase('demo', 3);
    for (let k = 0; k < 50; k++) {
      __t.sim(0.1);
      __t.render();
    }
    return {
      geo: renderer.info.memory.geometries,
      open: PLATFORMS.reduce((s, p) => s + p.gates.filter(g => !g.visible).length, 0),
      bridges: BRIDGES.length
    };
  });
  expect(c.geo, 'steady from one rebuild to the next').toBe(b.geo);
  expect(c.open, 'two gates open per gangway').toBe(c.bridges * 2);
  expect(b.live).toBeGreaterThan(10);
});

test('the showroom shows every module', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/showroom.html?gl=webgl2&m=refinery&lvl=3');
  await page.waitForFunction(() => SHOW.ready);
  expect(await page.evaluate(() => SHOW.info.tris)).toBeGreaterThan(5000);
  const n = await page.evaluate(() => document.querySelectorAll('#ui button').length);
  expect(n).toBeGreaterThanOrEqual(11 + 3 + 4 + 3);
  await page.click('#ui button:nth-of-type(2)');
  expect(await page.evaluate(() => SHOW.info.key)).toBe('rig');
  expect(errors).toEqual([]);
});
