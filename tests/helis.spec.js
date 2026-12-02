// Helicopters in the scene: the models, a whole flight from the pad and back, pads never shared
const { test, expect } = require('./support/harness');

test('the four models: sane, bigger by class, with their rotors', async ({ wp }) => {
  await wp.boot();
  const rows = await wp.run(() => ['light', 'medium', 'heavy', 'attack'].map(t => {
    const g = buildHeli(t); let tris = 0, meshes = 0; g.traverse(o => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    const b = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && !/^disc/.test(o.name)) b.expandByObject(o); });
    const has = n => !!g.getObjectByName(n), r = { t, tris, meshes, len: b.max.x - b.min.x, wide: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), lo: b.min.y, R: g.userData.R, rotor: has('rotor') && has('blades') && has('disc'), rotor2: has('rotor2') && has('blades2') && has('disc2'), tail: has('trotor'), parts: g.children.filter(c => c.userData.part).length };
    disposeTree(g); return r;
  }));
  for (const r of rows) {
    expect(r.rotor, r.t).toBe(true);
    expect([r.rotor2, r.tail], r.t + ': two main rotors and no tail rotor, or one and a tail rotor').toEqual(r.t === 'heavy' ? [true, false] : [false, true]);
    expect(r.parts, r.t + ' static nodes folded away').toBe(0);
    expect(r.tris, r.t).toBeGreaterThan(1200); expect(r.tris, r.t).toBeLessThan(5000);
    expect(r.meshes, r.t + ' merged').toBeLessThan(14);
    expect(Math.abs(r.lo), r.t + ' stands on the ground').toBeLessThan(0.15);
    expect(r.wide, r.t + ': nose, tail and blades stay over a helideck (r 11)').toBeLessThanOrEqual(11.5);
  }
  const R = Object.fromEntries(rows.map(r => [r.t, r.R]));
  expect(R.light).toBeLessThan(R.medium); expect(R.medium).toBeLessThan(R.heavy);
  expect(R.heavy * 2, 'the heavy one fits the smallest pad it may use').toBeLessThanOrEqual(8.4 * 2 + 6);
});

test('a whole flight: parked, spool, lift, off the screen, back in time, down on its pad, unloading', async ({ wp }) => {
  await wp.boot();
  await wp.sim(0.2);
  const pad = await wp.run(() => { const V = HELIS.list[0], p = PLATFORMS[0].pads[0]; return { ph: V.ph, vis: V.g.visible, d: Math.hypot(V.g.position.x - p.x, V.g.position.z - p.z), y: V.g.position.y - p.y, n: HELIS.list.length }; });
  expect(pad).toEqual({ ph: 'parked', vis: true, d: 0, y: 0, n: 1 });
  const seen = []; let landedEarly = false, maxY = 0, hiddenWhileGone = true;
  const total = await wp.run(() => { __t.sim(5.05); return GAME.S.helis[0].c.time; });
  for (let t = 0; t < total + 60; t += 1) {
    await wp.sim(1);
    const s = await wp.run(() => { const V = HELIS.list[0], h = GAME.S.helis[0]; return { ph: V.ph, vis: V.g.visible, st: h.st, y: V.g.position.y, rot: V.rot, disc: V.disc.visible }; });
    if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
    if (s.ph === 'away' && s.vis) hiddenWhileGone = false;
    if (s.ph === 'parked' && s.st === 'out' && seen.includes('inbound')) landedEarly = true;
    if (s.ph === 'lift' || s.ph === 'depart') { maxY = Math.max(maxY, s.y); expect(s.disc, 'the rotor is a blur in flight').toBe(true); }
    if (s.st === 'ready' && s.ph === 'parked' && seen.includes('descend')) break;
  }
  expect(seen).toEqual(['spool', 'lift', 'depart', 'away', 'inbound', 'descend', 'parked']);
  expect(hiddenWhileGone).toBe(true);
  expect(maxY).toBeGreaterThan(40);
  expect(landedEarly, 'it touches down as the sortie ends, not before').toBe(false);
  const end = await wp.run(() => { const V = HELIS.list[0], p = PLATFORMS[0].pads[0]; return { d: Math.hypot(V.g.position.x - p.x, V.g.position.z - p.z), y: Math.abs(V.g.position.y - p.y), flown: GAME.S.ops.flown, ev: GAME.events.map(e => e.type).filter(t => t !== 'launch') }; });
  expect(end.d).toBeLessThan(0.01); expect(end.y).toBeLessThan(0.01); expect(end.flown).toBe(1);
  expect(end.ev.filter(t => t === 'landed' || t === 'unloaded').slice(0, 2), 'whatever the contract brought in between').toEqual(['landed', 'unloaded']);
});

test('a reload in mid-flight: gone from the screen, then home on time', async ({ wp }) => {
  await wp.boot();
  await wp.sim(40);
  expect(await wp.run(() => [GAME.S.helis[0].st, HELIS.list[0].ph])).toEqual(['out', 'away']);
  await wp.reload();
  await wp.sim(0.2);
  const s = await wp.run(() => ({ st: GAME.S.helis[0].st, ph: HELIS.list[0].ph, vis: HELIS.list[0].g.visible, left: GAME.S.helis[0].t }));
  expect([s.st, s.ph, s.vis]).toEqual(['out', 'away', false]);
  await wp.sim(s.left + 30);
  expect(await wp.run(() => [HELIS.list[0].ph, HELIS.list[0].g.visible, GAME.S.ops.flown])).toEqual(['parked', true, 1]);
});

test('three helicopters on two pads: never two on one, all of them fly, nothing leaks', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => { const S = GAME.S; S.res.money = 1e7; S.res.mat = 1e6; S.res.fuel = 1e6; S.sell.fuel = 1e9; S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null }); GAME.sync(); for (const t of ['heavy', 'medium', 'attack']) GAME.cmd('buyHeli', 1, 0, t); __t.sim(70); S.res.fuel = 1e6; });   // a level 3 helipad with its three bought
  expect(await wp.run(() => GAME.S.helis.map(h => h.type))).toEqual(['light', 'heavy', 'medium', 'attack']);
  const geo0 = await wp.run(() => { __t.sim(30); __t.render(); return renderer.info.memory.geometries; });
  let clash = 0, flew = new Set(), most = 0;
  for (let k = 0; k < 240; k++) {
    await wp.run(() => { GAME.S.res.fuel = 1e6; __t.sim(10); });
    const v = await wp.run(() => HELIS.list.filter(V => V.g.visible).map(V => ({ id: V.id, ph: V.ph, x: V.g.position.x, y: V.g.position.y, z: V.g.position.z, pad: V.pad && V.pad.key })));
    most = Math.max(most, v.length);
    for (const a of v) { if (a.ph !== 'parked') flew.add(a.id); for (const b of v) if (a.id < b.id && a.pad && a.pad === b.pad) clash++; }
  }
  expect(clash).toBe(0);
  expect(flew.size, 'every helicopter was seen flying').toBe(4);
  expect(most).toBeGreaterThanOrEqual(2);
  const end = await wp.run(() => { __t.render(); return { geo: renderer.info.memory.geometries, flown: GAME.S.ops.flown, busy: HELIS.busy.size }; });
  expect(end.flown).toBeGreaterThan(8);
  expect(end.geo - geo0, 'cargo and figures are made once and reused').toBeLessThan(12);
  expect(end.busy).toBeLessThanOrEqual(4);
  expect(await wp.run(() => PLATFORMS.map(p => p.pads.length)), 'a pad for every bay of the helipad').toEqual([1, 3]);
  expect(await wp.run(() => [1, 2, 3].map(l => { const P = buildPlatform('hangar', l, {}), n = P.pads.length, hi = P.pads.filter(p => p.y > MAIN_Y + 5).length; disposePlatform(P); return [n, hi]; })), 'the hangar: a pad on the deck and one on each shed\'s roof').toEqual([[2, 1], [3, 2], [4, 3]]);
});
