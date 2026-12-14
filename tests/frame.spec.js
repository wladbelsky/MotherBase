// The Iron Frame (concept, showroom only): the model's size and cost, and that its moves do what they are for
const { test, expect } = require('@playwright/test');

test('the Iron Frame: a few thousand triangles; it walks on the bottom, wades under a gangway and jumps one', async ({
  page
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/showroom.html?gl=webgl2&f=walk&ft=0');
  await page.waitForFunction(() => typeof SHOW !== 'undefined' && SHOW.ready, null, { timeout: 60000 });
  const info = await page.evaluate(() => SHOW.info);
  console.log('frame', JSON.stringify(info));
  expect(info.tris).toBeGreaterThan(800);
  expect(info.tris, 'triangles').toBeLessThan(9000);
  expect(info.meshes, 'draw calls').toBeLessThanOrEqual(45);
  /* the model's box in the world at a move's moment (the lights left out): the root placed as the scene will place it */
  const at = (kind, t) =>
    page.evaluate(
      ([kind, t]) => {
        const g = SHOW.F,
          F = g.userData.F,
          o = FRAME.pose(F, kind, t);
        g.position.set(o.x, -FRAME_SEA + o.y, 0);
        g.updateMatrixWorld(true);
        const b = new THREE.Box3(),
          q = new THREE.Box3();
        g.traverse(n => {
          if (n.isMesh && n.visible && !n.userData.own) {
            n.geometry.computeBoundingBox();
            b.union(q.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld));
          }
        });
        const feet = F.foot.map(f => {
          q.makeEmpty();
          f.traverse(n => {
            if (n.isMesh) q.union(new THREE.Box3().copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld));
          });
          return q.min.y;
        });
        return { x: o.x, y: o.y, jets: o.jets, top: b.max.y, low: b.min.y, feet, hip: F.leg[0].rotation.z };
      },
      [kind, t]
    );
  const idle = await at('idle', 0);
  expect(idle.top, 'some 44 m over the sea').toBeGreaterThan(38);
  expect(idle.top).toBeLessThan(48);
  expect(idle.low).toBeCloseTo(-14, 0);
  // walking: a foot is always on the bottom, never through it; it moves on at a few metres a second; the same t, the same pose
  for (let t = 0; t < 14; t += 0.35) {
    const w = await at('walk', t);
    expect(Math.min(...w.feet), 't=' + t).toBeGreaterThan(-14.9);
    expect(Math.min(...w.feet), 't=' + t).toBeLessThan(-13.2);
  }
  const a = await at('walk', 3),
    b = await at('walk', 10),
    a2 = await at('walk', 3);
  expect((b.x - a.x) / 7).toBeGreaterThan(3);
  expect((b.x - a.x) / 7).toBeLessThan(9);
  expect(a2).toEqual(a);
  // under: everything below a gangway's underside (23.2 m over the sea) while it is beneath it; standing again on the far side
  let under = 0;
  for (let t = 0; t < 16.8; t += 0.25) {
    const d = await at('duck', t);
    if (Math.abs(d.x) < 9) {
      under++;
      expect(d.top, 'x=' + d.x.toFixed(1)).toBeLessThan(22.6);
    }
    expect(Math.min(...d.feet)).toBeGreaterThan(-14.9);
  }
  expect(under).toBeGreaterThan(8);
  expect((await at('duck', 0.5)).top).toBeGreaterThan(36);
  expect((await at('duck', 16.6)).top).toBeGreaterThan(36);
  expect((await at('duck', 0)).x).toBeCloseTo(-38, 3);
  expect((await at('duck', 16.875)).x).toBeGreaterThan(37.5);
  // over: its feet clear a gangway's rail (26.5 m over the sea) while it is above it, on the jets; it lands on the bottom
  let over = 0,
    jets = 0;
  for (let t = 2; t < 9; t += 0.1) {
    const v = await at('vault', t);
    if (Math.abs(v.x) < 4) {
      over++;
      expect(v.low, 'x=' + v.x.toFixed(1)).toBeGreaterThan(26.5);
    }
    if (v.jets) jets++;
  }
  expect(over).toBeGreaterThan(3);
  expect(jets).toBeGreaterThan(10);
  const land = await at('vault', 10);
  expect(Math.min(...land.feet)).toBeLessThan(-13.2);
  expect(land.x).toBeGreaterThan(26);
  expect(land.jets).toBe(false);
  expect((await at('vault', 0)).x).toBeCloseTo(-38, 3);
  expect((await at('vault', 10.9)).x).toBeCloseTo(38, 1);
  expect(errors).toEqual([]);
});
