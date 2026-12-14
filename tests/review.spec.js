// What the first code review found (2026-12-03): each of these failed before its fix
const { test, expect } = require('./support/harness');

test('time the wallpaper stood still (paused, asleep, hidden) is credited like time away', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const S = GAME.S,
      off0 = S.stats.offline,
      earned0 = S.stats.earned;
    GAME.step(0.05, Date.now() + 3 * 3600e3);
    return {
      off: S.stats.offline - off0,
      earned: S.stats.earned - earned0,
      away: GAME.away ? GAME.away.credited : 0,
      panel: !document.getElementById('away').hidden
    };
  });
  expect(r.off, 'three hours stood still').toBeGreaterThan(3 * 3600 - 5);
  expect(r.earned).toBeGreaterThan(100);
  expect(r.away).toBeGreaterThan(3 * 3600 - 5);
  expect(r.panel, 'and the summary says so').toBe(true);
  // an ordinary frame credits nothing extra
  const o = await wp.run(() => {
    const S = GAME.S,
      off0 = S.stats.offline;
    GAME.step(0.05, S.lastSeen + 50);
    GAME.step(0.05, S.lastSeen + 900);
    return S.stats.offline - off0;
  });
  expect(o).toBe(0);
});

test('a reset game takes the Wallpaper Engine properties again', async ({ wp }) => {
  await wp.boot({ query: '?raids=off&auto=full&doctrine=economy&prog=long' });
  expect(await wp.run(() => [GAME.S.raid.mode, GAME.S.auto.mode, GAME.S.auto.doc, GAME.S.prog])).toEqual([
    'off',
    'full',
    'economy',
    'long'
  ]);
  expect(
    await wp.run(() => {
      GAME.reset();
      return [GAME.S.raid.mode, GAME.S.auto.mode, GAME.S.auto.doc, GAME.S.prog, GAME.S.cells.length];
    })
  ).toEqual(['off', 'full', 'economy', 'long', 1]);
});

test('a click lands even when the bar or the card was drawn again between press and release', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    GAME.S.ops.auto = false;
    GAME.S.res.money = 50000;
    UI.refresh();
  });
  const press = async (sel, between) => {
    const b = await wp.page.locator(sel).boundingBox();
    await wp.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await wp.page.mouse.down();
    await wp.run(between);
    await wp.page.mouse.up();
  };
  await press('#bar [data-res="mat"]', () => UI.refresh());
  expect(await wp.run(() => UI.card && UI.card.type), 'the market opened').toBe('market');
  const mat = await wp.run(() => GAME.S.res.mat);
  await press('#card [data-act="buy"][data-n="10"]', () => {
    GAME.S.res.money += 120;
    UI.refresh();
  });
  expect(await wp.run(() => GAME.S.res.mat), 'ten bought').toBe(mat + 10);
  // an ordinary click still works, once
  await wp.page.click('#card [data-act="buy"][data-n="10"]');
  expect(await wp.run(() => GAME.S.res.mat)).toBe(mat + 20);
  // a press that ends on another button does nothing
  const a = await wp.page.locator('#card [data-act="buy"][data-n="10"]').boundingBox(),
    b = await wp.page.locator('#card [data-act="buy"][data-n="50"]').boundingBox();
  await wp.page.mouse.move(a.x + 5, a.y + 5);
  await wp.page.mouse.down();
  await wp.page.mouse.move(b.x + 5, b.y + 5);
  await wp.page.mouse.up();
  expect(await wp.run(() => GAME.S.res.mat)).toBe(mat + 20);
});

test('RESET resets here and says so', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const S = GAME.S;
    S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, job: null });
    GAME.sync();
    const q0 = RADIO.q.length;
    UI.askReset();
    document.querySelector('#ask [data-a=y]').click();
    return { cells: GAME.S.cells.length, said: RADIO.q.slice(q0).join('|') };
  });
  expect(r.cells).toBe(1);
  expect(r.said).toContain('Progress reset');
});

test('two helicopters with loads never hover over the same cargo deck at once', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.fuel = 5000;
    S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 1, job: null }, { i: -1, j: 0, key: 'helipad', lvl: 2, job: null });
    S.helis.push({ id: S.ops.nextId++, type: 'medium', i: -1, j: 0, slot: 0, st: 'ready', t: 0, c: null, crew: [] });
    S.board = [0, 1].map(() => ({
      id: S.ops.nextId++,
      kind: 'supply',
      min: 2,
      fuel: 5,
      chance: 1,
      reward: { mat: 20 },
      exp: 1e15
    }));
    GAME.sync();
  });
  await wp.sim(0.3);
  await wp.run(() => {
    const S = GAME.S;
    S.helis.forEach((h, k) => {
      GAME.cmd('dispatch', h.id, S.board[0].id);
      h.c.ok = true;
      h.c.time = h.t = 100;
    });
  });
  let both = 0,
    same = 0,
    near = 1e9;
  for (let t = 0; t < 300; t++) {
    await wp.sim(0.5);
    const s = await wp.run(() =>
      HELIS.list.map(V => ({
        ph: V.ph,
        d: V.drop ? [Math.round(V.drop.x), Math.round(V.drop.y * 10), Math.round(V.drop.z)] : null,
        p: [V.g.position.x, V.g.position.y, V.g.position.z],
        st: GAME.S.helis.find(h => h.id === V.id).st
      }))
    );
    if (s.every(v => v.d)) {
      both++;
      if (s[0].d.join() === s[1].d.join()) same++;
    }
    if (s.every(v => v.ph === 'lower' || v.ph === 'inbound'))
      near = Math.min(near, Math.hypot(s[0].p[0] - s[1].p[0], s[0].p[2] - s[1].p[2]));
    if (s.every(v => v.st === 'ready' && v.ph === 'parked')) break;
  }
  expect(both, 'both came in with a load at the same time').toBeGreaterThan(5);
  expect(same, 'each to a place of its own').toBe(0);
});

test('the deck floodlights stay with the command platform when it is built again; a sold helicopter leaves no lights behind', async ({
  wp
}) => {
  await wp.boot();
  const f = await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 2, j: 0, key: 'helipad', lvl: 1, job: null }, { i: 1, j: 0, key: 'rig', lvl: 1, job: null });
    GAME.sync();
    SIM.at(S, 0, 0).job = { to: 2, left: 500, total: 500 };
    GAME.sync(); // works on the command platform: its model is made again
    return {
      first: PLATFORMS[0].key,
      x: floods.map(l => Math.round(l.position.x)),
      fl: Math.round(flareLight.position.x)
    };
  });
  expect(f.first, 'the command platform is no longer the first in the list').not.toBe('command');
  expect(
    f.x.every(x => Math.abs(x) < 30),
    'floods at ' + f.x
  ).toBe(true);
  expect(Math.abs(f.fl), "the flare light on the command platform's own flare").toBeLessThan(40);
  await wp.sim(0.3);
  const n0 = await wp.run(() => NAV_MATS.length); // the command platform's own helicopter is on the scene by now
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 1e6;
    S.res.mat = 1e4;
    GAME.cmd('buyHeli', 2, 0, 'light');
  });
  await wp.sim(1);
  const n1 = await wp.run(() => NAV_MATS.length);
  expect(n1 - n0, 'the lights a helicopter carries').toBe(2);
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[S.helis.length - 1];
    h.st = 'ready';
    h.t = 0;
    return GAME.cmd('sellHeli', h.id).ok;
  });
  await wp.sim(1);
  expect(await wp.run(() => [NAV_MATS.length, HELIS.list.length, GAME.S.helis.length])).toEqual([n0, 1, 1]);
});

test('audio sensitivity also sets how loud a sound must be to arm the base', async ({ wp }) => {
  await wp.boot();
  const run = sens =>
    wp.run(sens => {
      CFG.sens = sens;
      AUD.armed = false;
      AUD.since = -1;
      AUD.heard = -99;
      const a = new Array(128).fill(0.02);
      for (let k = 0; k < 240; k++) {
        AUD.feed(a);
        AUD.update(1 / 30);
      }
      return AUD.armed;
    }, sens);
  expect(await run(30), 'a murmur at low sensitivity').toBe(false);
  expect(await run(100)).toBe(true);
});

test('a helicopter out of the hangar shows its take-off on a short sortie too', async ({ wp }) => {
  await wp.boot();
  await wp.sim(0.3);
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0],
      V = HELIS.list[0];
    S.ops.auto = false;
    S.res.fuel = 500;
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 2, fuel: 5, chance: 1, reward: { money: 50 }, exp: 1e15 }];
    HELIS.free(V);
    HELIS.go(V, 'away');
    GAME.cmd('dispatch', h.id, S.board[0].id);
    h.c.time = h.t = 33;
  });
  await wp.sim(0.3);
  expect(await wp.run(() => HELIS.list[0].ph)).toBe('spool');
});

test('events do not each write the save; it is still written soon after', async ({ wp }) => {
  await wp.boot();
  const n = await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.board = [];
    S.helis.forEach(h => {
      h.st = 'ready';
    });
    for (let k = 0; k < 6; k++)
      S.cells.push({ i: 1 + k, j: 0, key: 'rig', lvl: 0, job: { to: 1, left: 1 + k * 0.5, total: 100 } });
    GAME.sync();
    GAME.save(Date.now(), true);
    let n = 0;
    const w = SAVE.write;
    SAVE.write = function () {
      n++;
      return w.apply(this, arguments);
    };
    __t.sim(4.2);
    const mid = n;
    __t.sim(3);
    SAVE.write = w;
    return [mid, n, GAME.S.cells.filter(c => c.lvl > 0).length];
  });
  expect(n[2]).toBe(7);
  expect(n[0], 'six platforms finished within four seconds').toBeLessThanOrEqual(3);
  expect(n[1]).toBeGreaterThanOrEqual(1);
});

test('the oil and the fuel in the bar open a card: where it comes from, what is sold, the stock kept — set with a click', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, job: null }, { i: 0, j: 1, key: 'refinery', lvl: 1, job: null });
    GAME.sync();
    UI.refresh();
  });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.page.click('#bar [data-res="oil"]');
  let t = await txt();
  expect(t).toMatch(
    /^OIL .*PUMPED \+40 \/ min Drilling rig \+30 Command \+10 To the refineries 2 oil makes 1 fuel −24 Left over goes to stock, then sold \+16 SOLD \$3 each/
  );
  expect(t).toContain('KEPT IN STOCK 10 %');
  expect(
    await wp.run(() => document.querySelector('#bar [data-res="oil"]').innerText.replace(/\s+/g, ' ')),
    'the bar: what is left after the refineries'
  ).toContain('+16/min');
  // the well won in Oil Rush is a line of the sum too: every part of PUMPED is on the card
  await wp.run(() => {
    const S = GAME.S;
    SIM.chain(S, 'rush', true).step = CHAINS.rush.legs.length;
    UI.refresh();
    UI.draw();
  });
  t = await txt();
  if (await wp.run(() => SIM.wellOil(GAME.S)))
    expect(t).toMatch(
      /PUMPED \+65 \/ min Drilling rig \+30 Command \+10 Oil Rush well from special contracts \+25 To the refineries/
    );
  else throw new Error('the well is not there: ' + t);
  await wp.run(() => {
    delete GAME.S.chains.rush;
    UI.refresh();
    UI.draw();
  });
  await wp.page.click('#bar [data-res="fuel"]');
  t = await txt();
  expect(t).toMatch(
    /^FUEL .*REFINED \+12 \/ min Refinery uses up to 20 oil \/ min \+10 Command uses up to 4 oil \/ min \+2 SOLD \$9 each/
  );
  expect(t).toContain('KEPT IN STOCK 50 %');
  await wp.page.click('#card [data-act="keepstock"]');
  expect(await wp.run(() => GAME.S.sell.fuel), 'not yet: ten seconds after the last click').toBe(0.5);
  expect(await txt()).toContain('KEPT IN STOCK 75 %');
  expect(await txt()).toContain('Currently 50 %');
  await wp.sim(9);
  expect(await wp.run(() => GAME.S.sell.fuel)).toBe(0.5);
  await wp.sim(1.5);
  expect(await wp.run(() => GAME.S.sell.fuel)).toBe(0.75);
  expect(await txt()).not.toContain('The new mark');
  // through 0 to 10 %: nothing is sold on the way
  const f0 = await wp.run(() => {
    GAME.S.res.fuel = SIM.cap(GAME.S).fuel * 0.7;
    return GAME.S.res.fuel;
  });
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.page.click('#card [data-act="keepstock"]');
  expect(await txt()).toContain('KEPT IN STOCK 0 %');
  await wp.sim(5);
  expect(await wp.run(() => GAME.S.res.fuel), 'still there').toBeGreaterThanOrEqual(f0 - 1);
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.sim(11);
  expect(await wp.run(() => [GAME.S.sell.fuel, GAME.S.res.fuel <= SIM.cap(GAME.S).fuel * 0.1 + 1])).toEqual([
    0.1,
    true
  ]);
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.page.click('#card [data-act="keepstock"]');
  await wp.sim(11);
  expect(await wp.run(() => GAME.S.sell.fuel), 'round to nothing kept').toBe(0);
});

test("a dock turned by the player: the model, its gangways, its ship and the sites follow; the Iron Frame stands off the bay's new side", async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.frame.home = true;
    S.cells.push(
      { i: 1, j: 0, key: 'dock', lvl: 1, job: null },
      { i: 2, j: 0, key: 'rig', lvl: 1, job: null },
      { i: -1, j: 0, key: 'framebay', lvl: 1, job: null }
    );
    GAME.sync();
  });
  await wp.sim(0.5);
  const look = () =>
    wp.run(() => {
      const P = PLATFORMS.find(p => p.key === 'dock'),
        V = SHIPS.list.find(v => v.P === P),
        b = new THREE.Box3().setFromObject(P.group),
        o = P.group.position;
      const S = GAME.S,
        a = SIM.shipAt(S, SIM.at(S, 1, 0));
      S.t += a.st === 'moored' ? 0 : a.left + 20;
      __t.sim(0.2);
      return {
        r: P.r,
        rot: +(P.group.rotation.y / (Math.PI / 2)).toFixed(3),
        far: {
          x: +Math.max(b.max.x - o.x, o.x - b.min.x).toFixed(0) > 30 ? Math.sign(b.max.x - o.x + b.min.x - o.x) : 0,
          z: Math.max(b.max.z - o.z, o.z - b.min.z) > 30 ? Math.sign(b.max.z - o.z + b.min.z - o.z) : 0
        },
        ship:
          V && V.g.visible
            ? [Math.sign(Math.round(V.g.position.x - o.x)), Math.sign(Math.round(V.g.position.z - o.z))]
            : null,
        bridges: BRIDGES.length,
        gatesOpen: P.gates.filter(g => g && !g.visible).length,
        sites: UI.sites().map(s => s.i + ',' + s.j),
        iron: IRON.g ? [Math.round(IRON.g.position.x), Math.round(IRON.g.position.z)] : null
      };
    });
  let v = await look();
  expect(v).toMatchObject({ r: 0, rot: 0, far: { x: 0, z: 1 }, ship: [0, 1], gatesOpen: 2, iron: [-76, 34] });
  expect(v.sites).not.toContain('1,1');
  expect(v.sites).not.toContain('-1,1');
  // the dock: +x is the rig, so its next side is north (−z); the pier, the ship and the forbidden site go there
  await wp.run(() => UI.open({ type: 'platform', i: 1, j: 0 }));
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('PIER TO THE SOUTH');
  await wp.page.click('#card [data-act="turn"]');
  await wp.sim(0.3);
  v = await look();
  expect(v).toMatchObject({ r: 2, rot: 2, far: { x: 0, z: -1 }, ship: [0, -1], gatesOpen: 2 });
  expect(v.sites).toContain('1,1');
  expect(v.sites).not.toContain('1,-1');
  expect(
    await wp.run(() => [
      GAME.S.cells.find(c => c.key === 'dock').r,
      document.getElementById('card').innerText.includes('PIER TO THE NORTH')
    ])
  ).toEqual([2, true]);
  // the bay turned east is not possible (the command platform), so north: the machine stands off that side, facing along the new row
  await wp.run(() => {
    GAME.cmd('rotate', -1, 0);
  });
  await wp.sim(8);
  v = await look();
  expect(await wp.run(() => GAME.S.cells.find(c => c.key === 'framebay').r)).toBe(2);
  expect(v.iron).toEqual([-76, -34]);
  expect(v.sites).not.toContain('-1,-1');
});

test('the summary of the time away does not stay for ever with nobody there', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    UI.awaySeen = false;
    GAME.step(0.05, Date.now() + 2 * 3600e3);
  });
  expect(await wp.run(() => !document.getElementById('away').hidden)).toBe(true);
  await wp.sim(200);
  expect(await wp.run(() => !document.getElementById('away').hidden), 'still up after a few minutes').toBe(true);
  await wp.sim(120);
  expect(await wp.run(() => !document.getElementById('away').hidden), 'gone after five').toBe(false);
});

test('in a browser a SETTINGS button opens a card that steps each setting and keeps it; in Wallpaper Engine there is none', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  expect(
    await wp.run(() => {
      UI.refresh();
      const b = document.querySelector('#view [data-v="set"]'),
        r = b.getBoundingClientRect();
      return [
        getComputedStyle(b).display !== 'none',
        r.bottom < innerHeight && r.top > innerHeight / 2 && r.right <= innerWidth
      ];
    }),
    'shown, at the bottom of the screen'
  ).toEqual([true, true]);
  await page.click('#view [data-v="set"]');
  const val = k => wp.run(k => document.querySelector(`#card [data-act="set"][data-k="${k}"] .cost`).textContent, k);
  expect(await wp.run(() => document.querySelectorAll('#card [data-act="set"]').length)).toBeGreaterThanOrEqual(10);
  expect([await val('weather'), await val('time'), await val('cameramode')]).toEqual(['OFF', 'PC CLOCK', 'STATIC']);
  await page.click('#card [data-k="time"]');
  await page.click('#card [data-k="cameramode"]');
  await page.click('#card [data-k="weather"]');
  await page.click('#card [data-k="raids"]');
  await page.click('#card [data-k="demo"]');
  expect([await val('time'), await val('cameramode'), await val('weather'), await val('demo')]).toEqual([
    '06:00',
    'ORBIT',
    'CLEAR',
    'ON'
  ]);
  expect(
    await wp.run(() => [CFG.timeMode, CFG.fixedHour, CFG.camMode, CFG.weather, GAME.S.raid.mode, AUD.demo, CFG.we])
  ).toEqual(['fixed', 6, 'orbit', 'clear', 'off', 124, false]);
  // kept: a reload has them again (but for what the address itself names: the harness requires weather=off)
  await wp.reload();
  expect(await wp.run(() => [CFG.timeMode, CFG.fixedHour, CFG.camMode, CFG.weather, AUD.demo])).toEqual([
    'fixed',
    6,
    'orbit',
    'off',
    124
  ]);
});
test('no settings button inside Wallpaper Engine', async ({ wp }) => {
  await wp.boot();
  expect(
    await wp.run(() => {
      UI.refresh();
      return getComputedStyle(document.querySelector('#view [data-v="set"]')).display;
    })
  ).toBe('none');
});

test("music from a file in a browser: the settings row opens the file dialog, the file is taken and its spectrum is Wallpaper Engine's", async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await page.click('#view [data-v="set"]');
  expect(await wp.run(() => document.querySelector('#card [data-act="music"] .cost').textContent)).toBe('CHOOSE…');
  // a second of a 60 Hz tone as a WAV file
  const rate = 8000,
    n = rate,
    buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 60) * 20000), 44 + i * 2);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#card [data-act="music"]')]);
  await chooser.setFiles({ name: 'a very long name of a track indeed.wav', mimeType: 'audio/wav', buffer: buf });
  await page.waitForFunction(() => MUSIC.name !== '');
  expect(
    await wp.run(() => {
      UI.refresh();
      return [
        MUSIC.name,
        !!MUSIC.el,
        !!MUSIC.an,
        document.querySelector('#card [data-act="music"] .cost').textContent.length < 28,
        !!document.querySelector('#card [data-act="musicpick"]')
      ];
    })
  ).toEqual(['a very long name of a track indeed.wav', true, true, true, true]);
  // the spectrum: 128 values, both channels alike, a low tone in the low bands only
  const sp = await wp.run(() => {
    const bins = new Uint8Array(1024);
    bins[3] = 255;
    return MUSIC.spectrum(bins, 44100, 2048);
  });
  expect(sp.length).toBe(128);
  expect(sp.slice(0, 64)).toEqual(sp.slice(64));
  expect(Math.max(...sp.slice(0, 8))).toBeCloseTo(1, 5);
  expect(Math.max(...sp.slice(12, 64))).toBe(0);
  expect(
    await wp.run(() => {
      MUSIC.toggle();
      MUSIC.toggle();
      return true;
    }),
    'play and pause do not throw'
  ).toBe(true);
});

test("the base's own patrol: a boat for the command platform, boats and drones for their platforms; a gun on the command platform; they fire in a raid", async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  await wp.run(() => {
    AUD.demo = 0;
  }); // no raid yet: in one the boats leave their rounds
  await wp.sim(1);
  expect(await wp.run(() => [GUARDS.list.map(u => u.kind), PLATFORMS[0].turrets.length])).toEqual([['boat'], 1]);
  const g0 = await wp.run(() => {
    __t.render();
    return renderer.info.memory.geometries;
  });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: 1, j: 0, key: 'boatyard', lvl: 2, job: null },
      { i: -1, j: 0, key: 'dronebay', lvl: 1, job: null }
    );
    GAME.sync();
  });
  await wp.sim(1);
  const units = () =>
    wp.run(() =>
      GUARDS.list.map(u => ({
        k: u.kind,
        st: u.st,
        home: !!u.home,
        y: u.g.position.y,
        r: Math.round(Math.hypot(u.g.position.x - u.x, u.g.position.z - u.z)),
        vis: u.g.visible,
        line: !!(u.line && u.line.visible)
      }))
    );
  let u = await units();
  expect(u.map(x => x.k).sort()).toEqual(['boat', 'boat', 'boat', 'drone', 'drone']);
  expect(u.every(x => x.vis)).toBe(true);
  // a platform's own start on it: a boat on its cradle, a quadcopter on its pad; the command platform's boat is always out
  for (const x of u) {
    if (x.home) {
      expect(x.st).toBe('home');
      expect(x.y).toBeGreaterThan(23.9);
      expect(x.y).toBeLessThan(26);
      expect(x.r).toBeLessThan(26);
    } else expect([x.k, x.st, x.r]).toEqual(['boat', 'patrol', 29]);
  }
  // out they go: a boat hangs on its fall on the way down, a drone climbs; then all are on their rounds
  let hung = 0,
    mid = 0;
  let turned = 0;
  for (let k = 0; k < 90; k++) {
    await wp.sim(1);
    await wp.run(() => {
      for (const u of GUARDS.list) if (u.st === 'patrol') u.out = Math.max(u.out, 200);
    });
    u = await units();
    if (
      await wp.run(() => {
        const C = PLATFORMS.find(p => p.key === 'boatyard').cranes[0];
        return C.busy && !!C.user;
      })
    )
      turned++;
    if (u.some(x => x.line && x.y > 5 && x.y < 31)) hung++;
    if (u.some(x => x.k === 'drone' && x.st === 'up' && x.y > 27 && x.y < 43)) mid++;
  }
  expect(hung, "a boat seen on the crane's hook").toBeGreaterThan(2);
  expect(turned, 'the crane worked').toBeGreaterThan(10);
  expect(
    await wp.run(() => {
      const C = PLATFORMS.find(p => p.key === 'boatyard').cranes[0];
      return [C.busy, C.user];
    }),
    'and is free again'
  ).toEqual([false, null]);
  expect(mid, 'a drone seen climbing').toBeGreaterThan(0);
  expect(
    u.every(x => x.st === 'patrol'),
    JSON.stringify(u.map(x => x.st))
  ).toBe(true);
  for (const x of u) {
    if (x.k === 'boat') {
      expect(Math.abs(x.y)).toBeLessThan(4);
      expect(Math.abs(x.r - 29)).toBeLessThan(4);
    } else {
      expect(x.y).toBeGreaterThan(38);
      expect(x.r).toBeGreaterThanOrEqual(35);
    }
  }
  // they move, and in a raid they fire
  const pos = () => wp.run(() => GUARDS.list.map(u => [u.g.position.x, u.g.position.z]));
  const p0 = await pos();
  await wp.sim(3);
  const p1 = await pos();
  expect(p1.every((q, k) => Math.hypot(q[0] - p0[k][0], q[1] - p0[k][1]) > 5)).toBe(true);
  await wp.run(() => {
    AUD.demo = 124;
  });
  await wp.sim(8);
  await wp.run(() => {
    if (RAID.phase !== 'wave') {
      RAID.cool = 0;
      RAID.wait = 0.1;
    }
  }); // music, and a wave now
  await wp.run(() => {
    window.__gf = 0;
    const f = GUARDS.fire;
    GUARDS.fire = function (live) {
      if (live.length) window.__gf++;
      return f.call(this, live);
    };
  });
  for (let k = 0; k < 40 && !(await wp.run(() => window.__gf)); k++) await wp.sim(2);
  expect(await wp.run(() => window.__gf), 'fired with the turrets').toBeGreaterThan(0);
  // and home again when their round is over (not while a raid is on)
  await wp.run(() => {
    AUD.demo = 0;
    RAID.end();
    window.__home = new Set();
    for (const u of GUARDS.list) u.out = 0;
  }); // the music off: with it on the raid would be taken up again
  for (let k = 0; k < 240; k++) {
    await wp.sim(1);
    await wp.run(() => {
      for (const u of GUARDS.list) if (u.st === 'home') window.__home.add(u.id);
    });
  }
  expect(
    await wp.run(() => [window.__home.size, GUARDS.list.filter(u => u.home).length, GUARDS.list.find(u => !u.home).st]),
    'each was back on its cradle or pad; the boat of the command platform stays out'
  ).toEqual([4, 4, 'patrol']);
  // a platform knocked out or gone takes its patrol with it; nothing is left behind
  await wp.run(() => {
    const S = GAME.S;
    S.cells = S.cells.filter(c => c.key !== 'boatyard' && c.key !== 'dronebay');
    GAME.sync();
  });
  await wp.sim(1);
  expect(await wp.run(() => GUARDS.list.map(u => u.kind))).toEqual(['boat']);
  await wp.run(() => {
    RAID.end();
  });
  await wp.sim(1);
  expect(
    await wp.run(() => {
      __t.render();
      return renderer.info.memory.geometries;
    })
  ).toBeLessThanOrEqual(g0 + 2);
});

test('a raid outlives a pause: the wallpaper standing still keeps the alert, a short silence does not send them away', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.alert])).toEqual(['wave', true]);
  await wp.run(() => {
    RAID.hurt = () => {};
  }); // (nobody is shot down in this test: a wave with no raiders left ends by itself)
  // the wallpaper paused for an hour and back
  await wp.run(() => GAME.step(0.05, Date.now() + 3600e3));
  await wp.sim(0.5);
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.alert]), 'still on, the sirens too').toEqual(['wave', true]);
  // the music stops for a while (its hold is 5 s; they stay 20 s more) and comes back: the same wave goes on
  await wp.run(() => {
    window.__d = AUD.demo;
    AUD.demo = 0;
  });
  await wp.sim(15);
  expect(await wp.run(() => [RAID.phase, RAID.list.some(e => e.st === 'out')])).toEqual(['wave', false]);
  await wp.run(() => {
    AUD.demo = window.__d;
  });
  await wp.sim(8);
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.waves, RAID.quiet])).toEqual(['wave', 1, 0]);
  // a long silence does end it
  await wp.run(() => {
    AUD.demo = 0;
  });
  await wp.sim(40);
  expect(await wp.run(() => RAID.list.filter(e => e.st === 'in' || e.st === 'orbit').length)).toBe(0);
});

test('the stacks on a storage deck follow the store; a working refinery smokes', async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 1, job: null }, { i: 0, j: 1, key: 'refinery', lvl: 1, job: null });
    GAME.sync();
  });
  const shown = async mat => {
    await wp.run(m => {
      GAME.S.res.mat = m;
    }, mat);
    await wp.sim(0.2);
    return wp.run(() => {
      const P = PLATFORMS.find(p => p.key === 'storage');
      return [P.stock.filter(n => n.visible).length, P.stock.length];
    });
  };
  const cap = await wp.run(() => SIM.cap(GAME.S).mat);
  expect(await shown(0), 'an empty store: a bare yard').toEqual([0, 4]);
  expect(await shown(1)).toEqual([1, 4]);
  expect(await shown(cap / 2)).toEqual([2, 4]);
  expect(await shown(cap)).toEqual([4, 4]);
  // the refinery's stack: smoke leaves its top; none while it is knocked out
  const smoke = () =>
    wp.run(() => {
      const P = PLATFORMS.find(p => p.key === 'refinery'),
        c = P.chimneys[0],
        o = P.group.position;
      return FX.smoke.items.filter(
        it =>
          it.on &&
          Math.hypot(it.p.x - o.x - c.position.x, it.p.z - o.z - c.position.z) < 12 &&
          it.p.y > c.position.y - 1
      ).length;
    });
  await wp.sim(3);
  expect(await wp.run(() => PLATFORMS.find(p => p.key === 'refinery').chimneys.length)).toBe(1);
  expect(await smoke()).toBeGreaterThan(3);
  await wp.run(() => {
    PLATFORMS.find(p => p.key === 'refinery').down = true;
    SIM.at(GAME.S, 0, 1).down = true;
    FX.smoke.items.forEach(it => {
      it.on = false;
    });
  });
  await wp.sim(1);
  expect(
    await wp.run(() => {
      const P = PLATFORMS.find(p => p.key === 'refinery'),
        c = P.chimneys[0];
      return FX.smoke.items.filter(it => it.on && it.s0 === 1.8).length;
    }),
    'no stack smoke from one knocked out'
  ).toBe(0);
});

test('a big base draws aircraft: helicopters past threat 5, jets past 7; a small one sees boats only', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  expect(await wp.run(() => [0, 1, 2, 3, 4, 5, 6, 7].map(k => raiderKind(k, 2)))).toEqual(Array(8).fill('boat'));
  expect(await wp.run(() => [...new Set([0, 1, 2, 3, 4, 5, 6, 7].map(k => raiderKind(k, 4)))].sort())).toEqual([
    'boat',
    'drone'
  ]);
  expect(await wp.run(() => [...new Set([0, 1, 2, 3, 4, 5, 6, 7].map(k => raiderKind(k, 8)))].sort())).toEqual([
    'boat',
    'drone',
    'heli',
    'jet'
  ]);
  await wp.run(() => {
    GAME.S.stats.spent = 2e6;
    RAID.hurt = () => {};
    RAID.cool = 0;
    RAID.wait = 0.1;
  });
  for (let k = 0; k < 30 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  expect(await wp.run(() => SIM.threat(GAME.S))).toBeGreaterThan(7);
  await wp.sim(25);
  const v = await wp.run(() =>
    RAID.list.map(e => ({ k: e.kind, st: e.st, y: e.g.position.y, vis: e.g.visible, r: Math.round(e.r) }))
  );
  expect(v.some(e => e.k === 'jet') && v.some(e => e.k === 'heli'), JSON.stringify(v.map(e => e.k))).toBe(true);
  for (const e of v) {
    if (e.k === 'jet') {
      expect(e.y).toBeGreaterThan(55);
      expect(e.r).toBeGreaterThanOrEqual(115);
    }
    if (e.k === 'heli') expect(e.y).toBeGreaterThan(30);
    expect(e.vis).toBe(true);
  }
});

test('a helicopter sent out before a twenty-minute absence is home and paid on return; nothing new took off meanwhile; slow frames lose no time', async ({
  wp
}) => {
  await wp.boot();
  await wp.sim(0.3);
  const r = await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = true;
    S.res.fuel = 500;
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
    GAME.cmd('dispatch', h.id, S.board[0].id);
    h.c.ok = true;
    const money = S.res.money,
      flown = S.ops.flown,
      t0 = S.t;
    const ev0 = GAME.evN;
    GAME.step(0.05, Date.now() + 20 * 60e3);
    return {
      st: h.st,
      flown: S.ops.flown - flown,
      paid: S.res.money - money,
      dt: S.t - t0,
      launched: GAME.S.helis.filter(x => x.st === 'out').length
    };
  });
  expect(r.dt).toBeGreaterThan(20 * 60 - 2);
  expect(r.flown, 'it returned').toBe(1);
  expect(r.paid).toBeGreaterThanOrEqual(300);
  expect(['ready', 'out']).toContain(r.st);
  // frames a few seconds apart (a throttled window): the time between them is not lost either
  const d = await wp.run(() => {
    const S = GAME.S,
      t0 = S.t,
      now0 = S.lastSeen;
    for (let k = 1; k <= 20; k++) GAME.step(0.25, now0 + k * 5000);
    return S.t - t0;
  });
  expect(d, 'a hundred seconds of real time').toBeGreaterThan(95);
});

/* ---- the second review (2026-12-03) ---- */
test('review 2: the SETTINGS card sets the raids whatever was applied last', async ({ wp }) => {
  await wp.boot({ we: false });
  expect(
    await wp.run(() => {
      webSet('raids', 'cosmetic');
      GAME.cmd('setRaids', 'off');
      webSet('raids', 'cosmetic');
      return GAME.S.raid.mode;
    })
  ).toBe('cosmetic');
  // review 3: what is put back at a start is not forced — the mode picked in the game since stays
  await wp.run(() => GAME.cmd('setRaids', 'losses'));
  await wp.sim(0.1);
  await wp.reload();
  expect(await wp.run(() => [GAME.S.raid.mode, JSON.parse(localStorage.getItem('mb.web')).raids])).toEqual([
    'losses',
    'cosmetic'
  ]);
});
test('review 2: a jet banks about its own nose; a turned dock in the next row stops the Iron Frame; its ship runs in from beyond the frame along its own axis', async ({
  wp
}) => {
  await wp.boot();
  expect(await wp.run(() => raidJet().rotation.order)).toBe('YXZ');
  const n = await wp.run(() => {
    const keep = PLATFORMS.splice(0, PLATFORMS.length),
      f = (i, j, key, r) => ({ i, j, key, r, deck: true }),
      go = r => {
        PLATFORMS.length = 0;
        PLATFORMS.push(f(1, 0, 'rig', 0), f(1, 1, 'rig', 0), f(2, 1, 'dock', r), f(3, 1, 'rig', 0));
        return IRON.plan({ i: 0, j: 0, r: 0 }, 1).length;
      };
    const out = [go(0), go(2)];
    PLATFORMS.length = 0;
    PLATFORMS.push(...keep);
    return out;
  });
  expect(n[0], 'its pier away from the lane: the walk goes on').toBe(3);
  expect(n[1], 'its pier in the lane: no further').toBe(1);
  const d = await wp.run(() => {
    const P = r => ({ r, group: { position: { x: CAM_TGT.x, z: CAM_TGT.z + 500 } } });
    return SHIPS.far(P(1)) - SHIPS.far(P(0));
  });
  expect(d).toBeCloseTo(500, 3);
});
test('review 2: what happens in a gap too short for a summary is told by the radio; every summary waits for a mouse movement of its own', async ({
  wp
}) => {
  await wp.boot();
  await wp.sim(0.3);
  const r = await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.res.fuel = 500;
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
    GAME.cmd('dispatch', h.id, S.board[0].id);
    h.c.ok = true;
    const t = h.t,
      n0 = GAME.evN;
    GAME.step(0.05, Date.now() + Math.min(590, t + 60) * 1000);
    return {
      t,
      types: GAME.events.slice(-(GAME.evN - n0)).map(e => e.type),
      shown: !document.getElementById('away').hidden
    };
  });
  expect(r.t).toBeLessThan(520);
  expect(r.types, JSON.stringify(r)).toContain('landed');
  expect(r.shown).toBe(false);
  expect(
    await wp.run(() => {
      UI.awaySeen = true;
      UI.welcome({ away: 700, credited: 700, capped: false, events: [], gain: { money: 0, oil: 0, fuel: 0, mat: 0 } });
      return [UI.awaySeen, document.getElementById('away').hidden];
    })
  ).toEqual([false, false]);
});

test('in a browser the page is installable as an app: a manifest, icons, a service worker; inside Wallpaper Engine none of it', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false, query: '?app=1' });
  const m = await wp.run(async () => {
    const l = document.querySelector('link[rel="manifest"]');
    if (!l) return null;
    const j = await (await fetch(l.href)).json();
    const icons = await Promise.all(
      j.icons.map(async i => {
        const r = await fetch(new URL(i.src, l.href));
        const b = new Uint8Array(await r.arrayBuffer());
        return [r.ok, b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47, i.sizes];
      })
    );
    const sw = await fetch('sw.js');
    return {
      name: j.name,
      start: j.start_url,
      scope: j.scope,
      display: j.display,
      icons,
      sw: sw.ok && /addEventListener\('fetch'/.test(await sw.text()),
      on: APP.on,
      vp: !!document.querySelector('meta[name="viewport"]')
    };
  });
  expect(m).toEqual({
    name: 'Motherbase',
    start: './',
    scope: './',
    display: 'standalone',
    icons: [
      [true, true, '192x192'],
      [true, true, '512x512']
    ],
    sw: true,
    on: true,
    vp: true
  });
  await page.click('#view [data-v="set"]');
  expect(
    await wp.run(() => {
      const b = document.querySelector('#card [data-act="install"]');
      return b ? b.disabled : null;
    }),
    'the row is there; the browser has not handed the question over'
  ).toBe(true);
  expect(
    await wp.run(() => {
      let asked = 0;
      APP.ask = {
        prompt() {
          asked++;
        }
      };
      UI.draw();
      const was = document.querySelector('#card [data-act="install"]').disabled;
      UI.act({ act: 'install' });
      return [was, asked, APP.ask];
    })
  ).toEqual([false, 1, null]);
});
test('no manifest and no service worker inside Wallpaper Engine', async ({ wp }) => {
  await wp.boot({ query: '?app=1' });
  expect(await wp.run(() => [APP.on, !!document.querySelector('link[rel="manifest"]')])).toEqual([false, false]);
});

test('fingers: a pinch is the game zoom, one finger drags nothing on a small base and opens no card; in a browser the buttons sit at the bottom edge with the radio over them', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  const r = await wp.run(() => {
    const cv = document.getElementById('c'),
      T = (id, x, y) => new Touch({ identifier: id, target: cv, clientX: x, clientY: y }),
      ev = (type, ts) =>
        cv.dispatchEvent(new TouchEvent(type, { touches: ts, changedTouches: ts, bubbles: true, cancelable: true }));
    const k0 = VIEW.k,
      card0 = !!UI.card;
    ev('touchstart', [T(1, 300, 300), T(2, 400, 300)]);
    ev('touchmove', [T(1, 250, 300), T(2, 450, 300)]);
    const k1 = VIEW.k;
    ev('touchmove', [T(1, 320, 300), T(2, 380, 300)]);
    const k2 = VIEW.k;
    ev('touchend', []);
    return {
      k0,
      k1,
      k2,
      dragged: UI.dragged,
      card: !!UI.card || card0,
      ta: getComputedStyle(document.body).touchAction,
      vp: document.querySelector('meta[name="viewport"]').content
    };
  });
  expect(r.k1, 'fingers apart: closer').toBeLessThan(r.k0);
  expect(r.k2, 'fingers together: farther').toBeGreaterThan(r.k1);
  expect([r.dragged, r.card, r.ta]).toEqual([false, false, 'none']);
  expect(r.vp).toContain('user-scalable=no');
  await wp.run(() => {
    UI.refresh();
    RADIO.say('Test line.');
  });
  await wp.sim(2);
  const b = await wp.run(() => {
    const q = id => document.getElementById(id).getBoundingClientRect();
    return { h: innerHeight, btns: q('btns'), view: q('view'), radio: q('radio') };
  });
  expect(b.h - b.btns.bottom).toBeLessThan(14);
  expect(b.h - b.view.bottom).toBeLessThan(14);
  expect(b.radio.height).toBeGreaterThan(5);
  expect(b.radio.bottom, 'the radio clears the buttons').toBeLessThanOrEqual(b.btns.top);
});

test('camouflage is a pattern in the paint own colours: every style compiles over any scheme; pink and a paid camouflage for the helicopters; the cards fit a phone', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  expect(
    await wp.run(() => {
      const S = GAME.S;
      S.res.money = 1e6;
      const a = GAME.cmd('buyLook', 'heli', 'pink'),
        b = GAME.cmd('buyLook', 'camoH', 'leopard');
      __t.sim(0.3);
      __t.render();
      return [a.ok, b.ok, S.look.heli, S.look.camoH, CAMO.heli.style, PAINT.heliPaint('medium').C, 1e6 - S.res.money];
    })
  ).toEqual([true, true, 'pink', 'leopard', 'leopard', 0xf08db8, 50000]);
  const styles = await wp.run(() => {
    const out = [];
    for (const id in LOOKS.camoH) {
      if (id === 'none') continue;
      GAME.S.look.got.push('camoH.' + id);
      GAME.cmd('setLook', 'camoH', id);
      __t.sim(0.2);
      __t.render();
      out.push(CAMO.heli.style);
    }
    return out;
  });
  expect(new Set(styles).size, 'no two alike: ' + styles).toBe(styles.length);
  expect(await wp.run(() => camoTones(LOOKS.camoH.leopard, 0xf08db8).map(x => x.toString(16)))).toEqual([
    'f08db8',
    '482a37',
    'f7c0d8'
  ]);
  await page.setViewportSize({ width: 390, height: 800 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  for (const b of ['#paintBtn', '#crewBtn']) {
    await page.click(b);
    const r = await wp.run(() => {
      const q = e => e.getBoundingClientRect(),
        c = q(document.getElementById('card')),
        v = q(document.getElementById('view')),
        bar = q(document.getElementById('bar'));
      return {
        l: c.left,
        r: c.right,
        top: c.top,
        bot: c.bottom,
        w: innerWidth,
        view: v.top,
        bar: bar.bottom,
        sw: [...document.querySelectorAll('#card .sw')].every(s => q(s).right <= innerWidth + 1)
      };
    });
    expect(r.l, b).toBeGreaterThanOrEqual(0);
    expect(r.r, b).toBeLessThanOrEqual(r.w);
    expect(r.top, b + ' under the bar').toBeGreaterThanOrEqual(r.bar);
    expect(r.bot, b + ' over the view buttons').toBeLessThanOrEqual(r.view + 1);
    expect(r.sw).toBe(true);
    if (b === '#paintBtn') {
      expect(
        await wp.run(() => [...new Set([...document.querySelectorAll('#card .sw')].map(s => s.dataset.slot))])
      ).toEqual(['base']);
      await page.click('#card [data-act="ppart"]');
      expect(
        await wp.run(() => [...new Set([...document.querySelectorAll('#card .sw')].map(s => s.dataset.slot))])
      ).toEqual(['camo']);
    } else
      expect(await wp.run(() => document.querySelectorAll('#card [data-act="man"]').length)).toBeGreaterThanOrEqual(3);
    await page.click(b);
  }
});

test('review 3: a short phone pages the PAINT list; a cut roster comes back; cards keep inside the interface own box; a short gap tells its last events only', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await page.setViewportSize({ width: 390, height: 600 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  const fit = () =>
    wp.run(() => {
      const q = e => e.getBoundingClientRect(),
        c = q(document.getElementById('card'));
      return {
        bot: c.bottom,
        view: q(document.getElementById('view')).top,
        top: c.top,
        bar: q(document.getElementById('bar')).bottom,
        n: document.querySelectorAll('#card .sw').length,
        pg: (document.querySelector('#card .pg') || {}).textContent || '',
        men: document.querySelectorAll('#card [data-act="man"]').length
      };
    });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.flown = 500;
    S.raid.repelled = 100;
    S.stats.played = 40 * 86400;
    UI.open({ type: 'paint', tab: 'heli' }, 0, 0);
  }); // the medals' looks Unlocked: the whole list (not won, they are not listed)
  let r = await fit();
  expect(r.bot, JSON.stringify(r)).toBeLessThanOrEqual(r.view + 1);
  expect(r.top).toBeGreaterThanOrEqual(r.bar);
  expect(r.n).toBeLessThan(17);
  expect(r.n).toBeGreaterThanOrEqual(4);
  expect(r.pg).toMatch(/^1 \/ [2-5]$/);
  const first = await wp.run(() => document.querySelector('#card .sw').dataset.id);
  await page.click('#card [data-act="ppage"][data-p="1"]');
  expect(await wp.run(() => document.querySelector('#card .sw').dataset.id)).not.toBe(first);
  // the roster: cut for a short window, back when the window is tall again
  await wp.run(() => {
    for (let k = 0; k < 14; k++) SIM.enlist(GAME.S, 1);
    UI.close();
    UI.open({ type: 'crew', dept: null, page: 0, sel: 0 }, 0, 0);
  });
  r = await fit();
  const short = r.men;
  expect(r.bot).toBeLessThanOrEqual(r.view + 1);
  await page.setViewportSize({ width: 390, height: 900 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  r = await fit();
  expect(r.men, 'more room, more rows').toBeGreaterThan(short);
  expect(r.bot).toBeLessThanOrEqual(r.view + 1);
  // the interface inside a safe area: the card is placed in the hud's box, not the window's
  await wp.run(() => {
    const h = document.getElementById('hud');
    h.style.top = '40px';
    h.style.bottom = '24px';
    UI.close();
    UI.open({ type: 'crew', dept: null, page: 0, sel: 0 }, 0, 0);
  });
  r = await fit();
  expect(r.bot, 'still over the view buttons').toBeLessThanOrEqual(r.view + 1);
  expect(r.top).toBeGreaterThanOrEqual(r.bar);
  // a gap under the summary's threshold: the last few events to the radio, not all of them
  const n = await wp.run(() => {
    const keep = SIM.resume;
    SIM.resume = () => ({
      away: 500,
      credited: 500,
      capped: false,
      gain: { money: 0, oil: 0, fuel: 0, mat: 0 },
      events: Array.from({ length: 30 }, (_, k) => ({ type: k === 3 ? 'frame' : 'shipin', i: 0, j: 0 }))
    });
    const n0 = GAME.evN;
    GAME.back(Date.now());
    SIM.resume = keep;
    return [GAME.evN - n0, GAME.events.slice(-(GAME.evN - n0)).filter(e => e.type === 'frame').length];
  });
  expect(n).toEqual([4 + 1, 1]);
});

test('the legs wear the base camouflage, not the helicopters, when both are Yard yellow; an upright screen zooms in close', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  const r = await wp.run(() => {
    const S = GAME.S;
    S.look.got.push('heli.yard', 'camoH.leopard');
    GAME.cmd('setLook', 'heli', 'yard');
    GAME.cmd('setLook', 'camoH', 'leopard');
    __t.sim(0.3);
    const flags = g => {
      const s = new Set();
      g.traverse(o => {
        const a = o.geometry && o.geometry.attributes.aPaint;
        if (a) for (let i = 0; i < a.count; i += 3) s.add(a.getX(i));
      });
      return [...s].sort();
    };
    return {
      leg: PAL.leg,
      heli: PAINT.heliPaint('medium').C,
      base: flags(PLATFORMS[0].group),
      h: flags(HELIS.list[0].g),
      kind: PAINT_KIND
    };
  });
  expect(r.leg).toBe(r.heli);
  expect(r.base, 'a platform: its own paint only').toEqual([0, 1]);
  expect(r.h, 'a helicopter: its own').toEqual([0, 2]);
  expect(r.kind).toBe(1);
  const wide = await wp.run(() => {
    VIEW.k = 0.01;
    viewPlace();
    updateCamera();
    return (camera.right - camera.left) / camera.zoom;
  });
  await page.setViewportSize({ width: 390, height: 800 });
  const tall = await wp.run(() => {
    resize();
    VIEW.k = 0.01;
    viewPlace();
    updateCamera();
    return (camera.right - camera.left) / camera.zoom;
  });
  expect(tall, 'upright: a frame about 60 m wide').toBeLessThan(75);
  expect(tall).toBeGreaterThan(50);
  expect(wide, 'a wide screen as before: 90 m high').toBeGreaterThan(120);
});

test('routes: every way out and home keeps over the sea and its speed, lands on time; under a gangway on `bridges`; the Chinook and a damaged one keep to the easy ones', async ({
  wp
}) => {
  await wp.boot({ query: '?base=demo&lvl=1' });
  const r = await wp.run(() => {
    const out = {},
      H = new V3(-GRID + 6, MAIN_Y + 14, 4),
      V = { id: 3, type: 'medium', g: new THREE.Group(), pad: null },
      p = new V3(),
      q = new V3(); // the hover over a pad on the main deck: the lowest there is
    for (const kind in ROUTES) {
      V.td = 0;
      HELIS.path(V, kind, H);
      const Tc = FLY.depart,
        T = V.Tm + Tc;
      let minY = 1e9,
        maxV = 0,
        under = false,
        hit = 0;
      for (let t = 0; t <= T; t += 0.1) {
        HELIS.at(V, HELIS.dOut(V, t, Tc), p);
        if (t > 0) maxV = Math.max(maxV, p.distanceTo(q) / 0.1);
        q.copy(p);
        minY = Math.min(minY, p.y);
        for (const P of PLATFORMS) {
          const o = P.group.position;
          if (Math.abs(p.x - o.x) < DECK_HALF + 6 && Math.abs(p.z - o.z) < DECK_HALF + 6 && p.y < MAIN_Y + 12) hit++;
        }
        for (const b of BRIDGES) {
          const z = Math.abs(b.rotation.y) > 0.1,
            mx = b.position.x + (z ? 0 : GRID / 2),
            mz = b.position.z + (z ? GRID / 2 : 0);
          if (Math.hypot(p.x - mx, p.z - mz) < 5 && p.y < MAIN_Y - 6) under = true;
        }
      }
      let near = 0,
        wide = 0;
      for (let d = 0; d < V.Lm; d += 1) {
        HELIS.at(V, d, p);
        wide = Math.max(wide, Math.hypot(p.x - H.x, p.z - H.z));
        for (const P of PLATFORMS) {
          const o = P.group.position;
          if (Math.abs(o.x + GRID) < 1 && Math.abs(o.z) < 1) continue;
          if (Math.abs(p.x - o.x) < DECK_HALF + 4 && Math.abs(p.z - o.z) < DECK_HALF + 4 && p.y < MAIN_Y + ORBIT_Y)
            near++;
        }
      } // near: metres of the manoeuvre low over another platform's deck (its cranes, its derrick)
      let turn = 0,
        a0 = null;
      for (let d = 1; d < V.L; d += 1) {
        HELIS.at(V, d - 1, q);
        HELIS.at(V, d, p);
        const dx = p.x - q.x,
          dz = p.z - q.z;
        if (Math.hypot(dx, dz) < 0.3) continue;
        const a = Math.atan2(dz, dx);
        if (a0 != null && Math.abs(angleWrap(a - a0)) > turn) {
          turn = Math.abs(angleWrap(a - a0));
          V.td = d;
        }
        a0 = a;
      }
      HELIS.at(V, HELIS.dOut(V, T, Tc), p);
      out[kind] = {
        near,
        wide: Math.round(wide),
        turnAt: V.td + ' of ' + Math.round(V.Lm) + ' / ' + Math.round(V.L),
        turn: +turn.toFixed(3),
        route: V.route,
        Tm: +V.Tm.toFixed(1),
        minY: +minY.toFixed(1),
        maxV: Math.round(maxV),
        under,
        hit,
        end: +p.distanceTo(V.pts[V.np - 1]).toFixed(2),
        start: +V.pts[0].distanceTo(H).toFixed(2)
      };
    }
    HELIS.force = 'bridges';
    const picks = {
      heavy: HELIS.pickRoute({ type: 'heavy' }, false),
      light: HELIS.pickRoute({ type: 'light' }, false),
      hurt: HELIS.pickRoute({ type: 'light' }, true)
    };
    HELIS.force = 'orbit';
    picks.heavyOrbit = HELIS.pickRoute({ type: 'heavy' }, false);
    HELIS.force = null;
    const seen = new Set(),
      heavy = new Set();
    for (let k = 0; k < 300; k++) {
      seen.add(HELIS.pickRoute({ type: 'light' }, false));
      heavy.add(HELIS.pickRoute({ type: 'heavy' }, false));
    }
    return {
      out,
      picks,
      seen: [...seen].sort(),
      heavy: [...heavy].sort(),
      T: Object.fromEntries(Object.keys(ROUTES).map(k => [k, HELIS.routeT(k)]))
    };
  });
  const ROUTE_T = r.T;
  for (const k in r.out) {
    const o = r.out[k];
    expect(o.minY, k + ' over the sea: ' + JSON.stringify(o)).toBeGreaterThan(9);
    expect(o.end, k + ' ends beyond the frame').toBeLessThan(0.5);
    expect(o.start).toBeLessThan(0.01);
    expect(o.hit, k + ' through no platform').toBe(0);
    expect(o.maxV, k).toBeLessThan(160);
    expect(o.turn, k + ' turns smoothly, no corners (rad a metre): ' + JSON.stringify(o)).toBeLessThan(0.15);
  }
  expect(r.out.bridges.near, 'the turn into the lane keeps over open water: ' + JSON.stringify(r.out.bridges)).toBe(0);
  expect(r.out.spiral.near).toBe(0);
  expect(r.out.spiral.wide, 'the spiral keeps by its pad, but is no turn on the spot').toBeLessThan(30);
  expect(r.out.spiral.wide).toBeGreaterThan(24);
  expect(r.out.spiral.turn, 'a sweep: under 1.1 rad a second at its 15 m/s').toBeLessThan(0.075);
  for (const k in r.out) expect(r.out[k].Tm, k + ': a homecoming has the time for it').toBeLessThan(ROUTE_T[k] + 8);
  expect(r.out.direct.Tm).toBe(0);
  expect(r.out.orbit.Tm).toBeGreaterThan(8);
  expect(r.out.bridges.route).toBe('bridges');
  expect(r.out.bridges.under, 'under a gangway').toBe(true);
  expect(r.out.skim.minY).toBeLessThan(14);
  expect(r.out.orbit.under).toBe(false);
  expect(r.picks).toEqual({ heavy: 'direct', light: 'bridges', hurt: 'direct', heavyOrbit: 'orbit' });
  expect(r.seen).toEqual(['bridges', 'direct', 'orbit', 'skim', 'slalom', 'spiral']);
  expect(r.heavy).toEqual(['direct', 'orbit', 'skim']);
});
for (const kind of ['orbit', 'bridges', 'spiral'])
  test('a sortie flown out and home by the route ' + kind + ' touches down as it ends', async ({ wp }) => {
    await wp.boot();
    await wp.sim(0.3);
    await wp.run(kind => {
      const S = GAME.S,
        h = S.helis[0];
      HELIS.force = kind;
      S.ops.auto = false;
      S.res.fuel = 500;
      S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
      GAME.cmd('dispatch', h.id, S.board[0].id);
      h.c.ok = true;
    }, kind);
    const seen = [],
      routes = new Set();
    let early = false,
      minY = 1e9,
      far = 0,
      T = 0;
    for (let k = 0; k < 900; k++) {
      await wp.sim(0.5);
      const s = await wp.run(() => {
        const V = HELIS.list[0],
          h = GAME.S.helis[0];
        return {
          ph: V.ph,
          st: h.st,
          y: V.g.position.y,
          vis: V.g.visible,
          route: V.route,
          roll: V.g.rotation.x,
          d: Math.hypot(V.g.position.x, V.g.position.z),
          T: h.c ? h.c.time : 0
        };
      });
      if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
      if (s.ph === 'depart' || s.ph === 'inbound') {
        routes.add(s.route);
        minY = Math.min(minY, s.y);
        far = Math.max(far, Math.abs(s.roll));
      }
      if (s.ph === 'parked' && s.st === 'out' && seen.includes('inbound')) early = true;
      if (s.ph === 'parked' && s.st !== 'out' && seen.includes('inbound')) break;
    }
    expect(seen.filter((p, i) => i || p !== 'parked')).toEqual([
      'spool',
      'lift',
      'depart',
      'away',
      'inbound',
      'descend',
      'parked'
    ]);
    expect(early, 'never down before the sortie ends').toBe(false);
    expect([...routes]).toEqual([kind === 'bridges' ? expect.stringMatching(/bridges|skim/) : kind]);
    expect(minY).toBeGreaterThan(9);
    if (kind !== 'bridges') expect(far, 'banked in its turns').toBeGreaterThan(0.1);
  });

test('a save goes out and comes in: a file and the clipboard in a browser, asked about first, a bad code refused', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await page.click('#view [data-v="set"]');
  await page.click('#card [data-act="savecard"]');
  expect(
    await wp.run(() =>
      [...document.querySelectorAll('#card [data-act]')].map(b => b.dataset.act).filter(a => a !== 'close')
    )
  ).toEqual(['savefile', 'loadfile', 'savecopy', 'loadpaste', 'saveqr', 'loadqr']);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#card [data-act="savefile"]')]);
  expect(dl.suggestedFilename()).toMatch(/^motherbase-save-\d{8}-\d{4}\.txt$/);
  const code = require('fs').readFileSync(await dl.path(), 'utf8');
  expect(code).toMatch(/^MB1\./);
  expect(await wp.run(() => GAME.exportCode())).toBe(code);
  // the game moves on; the file brings the old one back, after a question
  await wp.run(() => {
    GAME.S.res.money += 77777;
    GAME.S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, w: 0 });
    GAME.sync();
  });
  const before = await wp.run(() => [GAME.S.res.money, GAME.S.cells.length, SAVE.snapshots().length]);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#card [data-act="loadfile"]')]);
  await fc.setFiles({ name: 'save.txt', mimeType: 'text/plain', buffer: Buffer.from(code) });
  await page.waitForFunction(() => !document.getElementById('ask').hidden);
  expect(
    await wp.run(() => [document.getElementById('ask').innerText.includes('IMPORT THIS SAVE'), GAME.S.cells.length])
  ).toEqual([true, before[1]]);
  await page.click('#ask [data-a="y"]');
  const after = await wp.run(() => [GAME.S.res.money, GAME.S.cells.length, SAVE.snapshots().length, PLATFORMS.length]);
  expect(after[0]).toBeLessThan(before[0] - 70000);
  expect(after[1]).toBe(before[1] - 1);
  expect(after[2], 'the game replaced is kept').toBe(before[2] + 1);
  expect(after[3]).toBe(after[1]);
  // a code that is not one, and one that is damaged: refused, nothing asked
  const bad = await wp.run(code => {
    const a = SAVEIO.offer('hello'),
      b = SAVEIO.offer(code.slice(0, -1) + (code.slice(-1) === '0' ? '1' : '0'));
    return [a.error, b.error, document.getElementById('ask').hidden];
  }, code);
  expect(bad).toEqual(['format', 'checksum', true]);
});
test('in Wallpaper Engine a code pasted into the "Save code" property is offered on the wallpaper, once; the SAVE card has COPY only', async ({
  wp,
  page
}) => {
  await wp.boot();
  const code = await wp.run(() => {
    const c = GAME.exportCode();
    GAME.S.res.money += 5000;
    return c;
  });
  await wp.run(code => window.wallpaperPropertyListener.applyUserProperties({ savecode: { value: code } }), code);
  await wp.sim(0.2);
  expect(await wp.run(() => document.getElementById('ask').hidden)).toBe(false);
  const m0 = await wp.run(() => GAME.S.res.money);
  await page.click('#ask [data-a="y"]');
  expect(await wp.run(() => GAME.S.res.money)).toBeLessThan(m0 - 4000);
  await wp.run(code => window.wallpaperPropertyListener.applyUserProperties({ savecode: { value: code } }), code);
  await wp.sim(0.2);
  expect(
    await wp.run(() => document.getElementById('ask').hidden),
    'the same code at the next start: not asked again'
  ).toBe(true);
  expect(
    await wp.run(() => {
      UI.open({ type: 'save' }, 0, 0);
      return [...document.querySelectorAll('#card [data-act]')].map(b => b.dataset.act).filter(a => a !== 'close');
    })
  ).toEqual(['savecopy', 'saveqr']);
  expect(
    await wp.run(() => {
      UI.close();
      UI.open({ type: 'platform', i: 0, j: 0 }, 300, 300);
      return !!document.querySelector('#card [data-act="savecard"]');
    })
  ).toBe(true);
});

test('MOVE on a platform card lists where the helicopter can go; it lifts, flies over to its new pad and is parked there', async ({
  wp,
  page
}) => {
  await wp.boot();
  await wp.sim(0.3);
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 1, w: 0 }, { i: 0, j: 1, key: 'quarters', lvl: 1, w: 0 });
    GAME.sync();
    UI.open({ type: 'platform', i: 0, j: 0 }, 300, 300);
  });
  await wp.sim(0.3);
  await page.click('#card [data-act="move"]');
  expect(
    await wp.run(() =>
      [...document.querySelectorAll('#card [data-act="moveto"]')].map(
        b => b.dataset.i + ',' + b.dataset.j + ' ' + b.innerText.replace(/\s+/g, ' ')
      )
    )
  ).toEqual([expect.stringMatching(/^1,0 Helipad site 1, 0 · 1 free \d+s$/)]);
  await page.click('#card [data-act="moveto"]');
  expect(
    await wp.run(() => {
      const h = GAME.S.helis[0];
      return [h.i, h.j, h.st, !!document.querySelector('#card [data-act="moveto"]')];
    })
  ).toEqual([1, 0, 'move', false]);
  const seen = [];
  let maxY = 0,
    x0 = null,
    end = null;
  for (let k = 0; k < 140; k++) {
    await wp.sim(0.5);
    const s = await wp.run(() => {
      const V = HELIS.list[0],
        h = GAME.S.helis[0];
      return { ph: V.ph, st: h.st, x: V.g.position.x, y: V.g.position.y, vis: V.g.visible, pad: V.pad && V.pad.key };
    });
    if (x0 == null) x0 = s.x;
    if (seen[seen.length - 1] !== s.ph) seen.push(s.ph);
    maxY = Math.max(maxY, s.y);
    expect(s.vis, 'on the screen all the way: ' + s.ph).toBe(true);
    end = s;
    if (s.ph === 'parked' && seen.includes('hop')) break;
  }
  expect(seen.filter((p, i) => i || p !== 'parked')).toEqual(['spool', 'lift', 'hop', 'descend', 'parked']);
  expect(end.pad).toBe('1,0:0');
  expect(end.x - x0, 'a platform over').toBeGreaterThan(50);
  expect(maxY).toBeGreaterThan(40);
  await wp.sim(30);
  expect(await wp.run(() => GAME.S.helis[0].st)).toBe('ready');
});
test("review 4: a way home picked for a sortie never shown is not the next sortie's; a stock mark is its own game's", async ({
  wp
}) => {
  await wp.boot();
  await wp.sim(0.3);
  expect(
    await wp.run(() => {
      const V = HELIS.list[0];
      V.rin = 'bridges';
      __t.sim(0.2);
      return V.rin;
    }),
    'at home: forgotten'
  ).toBe(null);
  expect(
    await wp.run(() => {
      UI.sellPend.fuel = { v: 0, t: 5, game: GAME.S.created - 1 };
      __t.sim(6);
      return [GAME.S.sell.fuel, Object.keys(UI.sellPend).length];
    })
  ).toEqual([0.5, 0]);
  expect(
    await wp.run(() => {
      UI.sellPend.fuel = { v: 0.25, t: 9, game: GAME.S.created };
      dispatchEvent(new Event('pagehide'));
      return [GAME.S.sell.fuel, Object.keys(UI.sellPend).length];
    }),
    'the page going: put to the game now'
  ).toEqual([0.25, 0]);
});

test('a raid lasts as long as the music: raiders shot down are replaced, the game decides the next wave only when it is due; AUTO RAIDS in a browser bring one with no music', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false, query: '?raids=cosmetic' });
  await wp.sim(1);
  expect(
    await wp.run(() => {
      UI.open({ type: 'platform', i: 0, j: 0 }, 300, 300);
      return [RAID.self, !!document.querySelector('#card [data-act="autoraid"]')];
    })
  ).toEqual([false, true]);
  await page.click('#card [data-act="autoraid"]');
  expect(
    await wp.run(() => [
      RAID.self,
      JSON.parse(localStorage.getItem('mb.web')).autoraids,
      document.querySelector('#card [data-act="autoraid"]').textContent,
      AUD.armed
    ])
  ).toEqual([true, true, 'ON', false]);
  let t = 0;
  while (t < 60 && (await wp.run(() => RAID.phase)) !== 'wave') {
    await wp.sim(1);
    t++;
  }
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.waves, GAME.S.raid.alert, AUD.armed])).toEqual([
    'wave',
    1,
    true,
    false
  ]);
  const size = await wp.run(() => RAID.size);
  expect(size).toBeGreaterThanOrEqual(4);
  // every raider shot down: they are replaced while the raid is on, and no new wave is decided before it is due
  await wp.run(() => {
    RAID.selfT = 1e6;
    for (const e of RAID.alive()) RAID.kill(e);
  });
  await wp.sim(40);
  expect(await wp.run(() => RAID.alive().length), 'reinforced').toBeGreaterThanOrEqual(2);
  await wp.sim(40);
  expect(
    await wp.run(() => [RAID.phase, GAME.S.raid.waves, GAME.S.raid.alert]),
    'past the first wave: still fighting, the sirens off'
  ).toEqual(['wave', 1, false]);
  await wp.run(() => {
    RAID.next = 0.5;
  });
  await wp.sim(2);
  expect(
    await wp.run(() => [GAME.S.raid.waves, GAME.S.raid.alert, RAID.t < 3]),
    'the next wave, decided in the same raid'
  ).toEqual([2, true, true]);
  // it stops by itself: they turn away
  await wp.run(() => {
    RAID.selfT = 0.1;
  });
  await wp.sim(90);
  expect(await wp.run(() => [RAID.phase, RAID.selfOn, RAID.pool.every(e => e.st === 'off')])).toEqual([
    'calm',
    false,
    true
  ]);
  expect(
    await wp.run(() => {
      webSet('autoraids', false);
      return [RAID.self, RAID.selfArmed(1)];
    })
  ).toEqual([false, false]);
});
test('a helicopter under repair has its repair equipment round it, gone when it is mended', async ({ wp }) => {
  await wp.boot();
  await wp.sim(0.5);
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = false;
    h.st = 'repair';
    h.t = 30;
  });
  await wp.sim(1);
  const a = await wp.run(() => {
    const V = HELIS.list[0];
    return {
      fix: !!V.fix && V.fix.visible,
      at: V.fix ? V.fix.position.distanceTo(V.g.position) : -1,
      n: V.fix ? V.fix.children.length : 0
    };
  });
  expect(a.fix).toBe(true);
  expect(a.at).toBeLessThan(0.01);
  expect(a.n).toBeGreaterThan(0);
  await wp.sim(35);
  expect(await wp.run(() => [GAME.S.helis[0].st, HELIS.list[0].fix.visible])).toEqual(['ready', false]);
});

test("a save by QR code: shown as the game's address with the short code, read back from its picture and from the address, asked about first", async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await wp.sim(0.3);
  const made = await wp.run(async () => {
    UI.open({ type: 'save' }, 0, 0);
    const acts = [...document.querySelectorAll('#card [data-act]')].map(b => b.dataset.act);
    const short = await SAVEIO.short(),
      long = await SAVEIO.expand(short),
      q = await SAVEIO.qr(),
      b = document.getElementById('qrbox');
    return {
      acts,
      short: short.length,
      long: long === GAME.exportCode(),
      n: q && q.n,
      shown: b && !b.hidden,
      cv: b.querySelector('canvas').width,
      url: b.querySelector('canvas').toDataURL('image/png')
    };
  });
  expect(made.acts).toEqual(expect.arrayContaining(['saveqr', 'loadqr']));
  expect(made.long, 'the short code is the same save').toBe(true);
  expect(made.short).toBeLessThan(2900);
  expect(made.n).toBeGreaterThan(40);
  expect(made.shown).toBe(true);
  // the game moves on; the picture brings the old one back
  const before = await wp.run(() => {
    document.querySelector('#qrbox [data-a=x]').click();
    GAME.S.res.money += 31000;
    return [GAME.S.res.money, document.getElementById('qrbox').hidden];
  });
  expect(before[1]).toBe(true);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#card [data-act="loadqr"]')]);
  await fc.setFiles({ name: 'save.png', mimeType: 'image/png', buffer: Buffer.from(made.url.split(',')[1], 'base64') });
  await page.waitForFunction(() => !document.getElementById('ask').hidden);
  await page.click('#ask [data-a="y"]');
  expect(await wp.run(() => GAME.S.res.money)).toBeLessThan(before[0] - 30000);
  // the same picture scaled down and through JPEG: still read
  const jpg = await wp.run(async url => {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(im.width * 0.62);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const j = new Image();
    j.src = c.toDataURL('image/jpeg', 0.8);
    await j.decode();
    const r = await SAVEIO.fromImage(j);
    document.getElementById('ask').hidden = true;
    return !!(r && r.state);
  }, made.url);
  expect(jpg).toBe(true);
  // a damaged short code and a picture with no code in it
  expect(
    await wp.run(async () => {
      const s = await SAVEIO.short(),
        a = await SAVEIO.offerAny(s.slice(0, 20) + (s[20] === '1' ? '2' : '1') + s.slice(21)),
        c = document.createElement('canvas');
      c.width = c.height = 64;
      const b = await SAVEIO.fromImage(c);
      return [a.error, b.error, document.getElementById('ask').hidden];
    })
  ).toEqual(['checksum', 'format', true]);
});
test('the page opened by a scanned code takes the save out of its address and offers it', async ({ wp, page }) => {
  await wp.boot({ we: false });
  await wp.sim(0.3);
  const short = await wp.run(async () => {
    GAME.S.res.money = 4242;
    const s = await SAVEIO.short();
    GAME.S.res.money = 99;
    GAME.save(Date.now(), true);
    return s;
  });
  await wp.run(s => {
    location.hash = '#save=' + s;
    SAVEIO.fromLink();
    return location.hash;
  }, short);
  await wp.sim(0.2);
  await page.waitForFunction(() => !document.getElementById('ask').hidden);
  expect(
    await wp.run(() => [location.hash, document.getElementById('ask').innerText.includes('IMPORT THIS SAVE')])
  ).toEqual(['', true]);
  await page.click('#ask [data-a="y"]');
  expect(await wp.run(() => GAME.S.res.money)).toBe(4242);
});

test('door guns: the Blackhawk and the Chinook carry them, and fire on a raider while flying out; a parked one and the Puma do not', async ({
  wp
}) => {
  await wp.boot({ query: '?raids=cosmetic' });
  await wp.sim(0.5);
  expect(
    await wp.run(() =>
      ['light', 'medium', 'heavy', 'attack'].map(t => {
        const g = buildHeli(t),
          has = !!g.userData.guns;
        disposeTree(g);
        return has;
      })
    )
  ).toEqual([true, false, true, false]);
  const r = await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0],
      V = HELIS.list[0],
      e = RAID.pool[0];
    HELIS.force = 'direct';
    S.ops.auto = false;
    RAID.stats.door = 0;
    RAID.gunships([e]);
    const parked = RAID.stats.door; // on its pad: nothing
    S.res.fuel = 500;
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
    GAME.cmd('dispatch', h.id, S.board[0].id);
    for (let k = 0; k < 60 && V.ph !== 'depart'; k++) __t.sim(0.25);
    __t.sim(1);
    Object.assign(e, { st: 'orbit', hp: 99 });
    e.g.visible = true;
    e.g.position.copy(V.g.position).add(new V3(60, -20, 80));
    const t0 = FX.tracers.live ? FX.tracers.live.length : 0;
    RAID.gunships([e]);
    RAID.gunships([e]);
    const near = RAID.stats.door;
    e.g.position.x += 900;
    RAID.gunships([e]);
    const far = RAID.stats.door;
    RAID.drop(e);
    return { type: V.type, ph: V.ph, parked, near, far };
  });
  expect(r).toEqual({ type: 'light', ph: 'depart', parked: 0, near: 2, far: 2 });
});

test('a turret turns after its raider at a steady rate, never in a jump, and fires once it bears', async ({ wp }) => {
  await wp.boot({ query: '?raids=cosmetic' });
  await wp.sim(0.5);
  const r = await wp.run(() => {
    const P = PLATFORMS[0],
      t = P.turrets[0],
      e = RAID.pool[0],
      tx = P.group.position.x + t.node.position.x,
      tz = P.group.position.z + t.node.position.z;
    RAID.phase = 'wave';
    RAID.inFrame = () => [e];
    RAID.gunships = () => {};
    GUARDS.fire = () => {};
    Object.assign(e, { st: 'orbit', hp: 99 });
    e.g.visible = true;
    const a = t.yaw + 2.6;
    e.g.position.set(tx + Math.cos(a) * 120, 120, tz - Math.sin(a) * 120);
    const s0 = RAID.stats.shots;
    let maxStep = 0,
      first = -1,
      prev = t.yaw,
      el0 = t.gun.rotation.z;
    for (let k = 0; k < 40; k++) {
      RAID.volley(1);
      __t.sim(0.05);
      maxStep = Math.max(maxStep, Math.abs(angleWrap(t.yaw - prev)));
      prev = t.yaw;
      if (first < 0 && RAID.stats.shots > s0) first = k;
    }
    return {
      maxStep,
      first,
      off: Math.abs(angleWrap(a - t.yaw)),
      el: t.gun.rotation.z > el0,
      shots: RAID.stats.shots - s0
    };
  });
  expect(r.maxStep, 'no more than its rate in a step').toBeLessThan(0.13);
  expect(r.first, 'not before it has come round').toBeGreaterThan(10);
  expect(r.off).toBeLessThan(0.05);
  expect(r.shots).toBeGreaterThan(3);
  expect(r.el, 'the barrel up to it').toBe(true);
});

test('a card taller than its room: it scrolls in a browser, it is paged in Wallpaper Engine; nothing is lost either way', async ({
  wp,
  page
}) => {
  // a browser, a phone's size: the build list
  await wp.boot({ we: false });
  await page.setViewportSize({ width: 390, height: 640 });
  await wp.run(() => {
    resize();
    GAME.S.res.money = 1e7;
    GAME.S.res.mat = 1e5;
    UI.refresh();
    UI.open({ type: 'site', i: 1, j: 0 }, 200, 300);
  });
  const a = await wp.run(() => {
    const e = document.getElementById('card'),
      r = e.getBoundingClientRect(),
      s = getComputedStyle(e);
    return {
      fits: r.bottom <= innerHeight && r.top >= 0,
      scrolls: e.scrollHeight > e.clientHeight + 20,
      oy: s.overflowY,
      ta: s.touchAction,
      rows: e.querySelectorAll('[data-act="build"]').length,
      paged: !!e.querySelector('.pager')
    };
  });
  expect(a).toMatchObject({ fits: true, scrolls: true, oy: 'auto', ta: 'pan-y', paged: false });
  expect(a.rows).toBeGreaterThan(8);
  expect(
    await wp.run(() => {
      const e = document.getElementById('card');
      e.scrollTop = 200;
      UI.refresh();
      return e.scrollTop;
    }),
    'a redraw keeps the place'
  ).toBeGreaterThan(20);
  // the last row, scrolled to, can be pressed
  await wp.run(() => {
    const b = [...document.querySelectorAll('#card [data-act="build"]:not([disabled])')].pop();
    b.scrollIntoView();
    window.__k = b.dataset.key;
  });
  await page.click(`#card [data-act="build"][data-key="${await wp.run(() => window.__k)}"]`);
  expect(await wp.run(() => !!SIM.at(GAME.S, 1, 0))).toBe(true);
});
test('in Wallpaper Engine a card too tall is paged: every row is on some page, the pager turns them', async ({
  wp,
  page
}) => {
  await wp.boot();
  await page.setViewportSize({ width: 900, height: 420 });
  await wp.run(() => {
    resize();
    GAME.S.res.money = 1e7;
    GAME.S.res.mat = 1e5;
    UI.refresh();
    UI.open({ type: 'site', i: 1, j: 0 }, 200, 200);
  });
  const seen = new Set();
  let pages = 0,
    fits = true;
  for (let k = 0; k < 8; k++) {
    const s = await wp.run(() => {
      const e = document.getElementById('card'),
        r = e.getBoundingClientRect();
      return {
        vis: [...e.querySelectorAll('[data-act="build"]')].filter(b => b.offsetHeight > 0).map(b => b.dataset.key),
        all: e.querySelectorAll('[data-act="build"]').length,
        pg: (e.querySelector('.pager .pg') || {}).textContent,
        fits: r.bottom <= innerHeight - 40 && r.top >= 0,
        oy: getComputedStyle(e).overflowY
      };
    });
    expect(s.oy).not.toBe('auto');
    fits = fits && s.fits;
    s.vis.forEach(x => seen.add(x));
    pages = +s.pg.split('/')[1];
    expect(s.pg.startsWith(k + 1 + ' ')).toBe(true);
    if (k + 1 >= pages) {
      expect(seen.size, 'every module on some page').toBe(s.all);
      break;
    }
    await page.click('#card [data-act="cpage"][data-p="1"]');
  }
  expect(pages).toBeGreaterThan(1);
  expect(fits).toBe(true);
  await page.click('#card [data-act="cpage"][data-p="-1"]');
  expect(await wp.run(() => document.querySelector('#card .pager .pg').textContent)).toBe(`${pages - 1} / ${pages}`);
  // a card that fits has no pager
  await page.setViewportSize({ width: 1280, height: 1100 });
  await wp.run(() => {
    resize();
    UI.close();
    UI.open({ type: 'platform', i: 0, j: 0 }, 300, 300);
  });
  expect(await wp.run(() => !!document.querySelector('#card .pager'))).toBe(false);
});

test("in a browser a card never lies on the bottom buttons: the build list and the command platform's card on a tall phone end over them; the one that does not fit scrolls", async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const card of [
    { type: 'site', i: 1, j: 0 },
    { type: 'platform', i: 0, j: 0 }
  ]) {
    const a = await wp.run(card => {
      resize();
      UI.refresh();
      UI.open(card, 200, 700);
      const e = document.getElementById('card'),
        r = e.getBoundingClientRect(),
        tops = ['btns', 'view'].map(id => document.getElementById(id).getBoundingClientRect().top);
      return {
        type: UI.card && UI.card.type,
        bottom: Math.round(r.bottom),
        over: Math.round(Math.min(...tops)),
        top: Math.round(r.top),
        bar: Math.round(document.getElementById('bar').getBoundingClientRect().bottom),
        scrolls: e.scrollHeight > e.clientHeight + 20
      };
    }, card);
    expect(a.bottom, JSON.stringify(a)).toBeLessThanOrEqual(a.over);
    expect(a.top, JSON.stringify(a)).toBeGreaterThanOrEqual(a.bar);
    if (card.type === 'platform') expect(a.scrolls, JSON.stringify(a)).toBe(true);
  }
});

test('review 5: a card open when the window changes (a phone turned) takes its height and place again, though its text is the same', async ({
  wp,
  page
}) => {
  await wp.boot({ we: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await wp.run(() => {
    resize();
    UI.refresh();
    UI.open({ type: 'site', i: 1, j: 0 }, 200, 400);
  });
  await page.setViewportSize({ width: 844, height: 390 });
  const a = await wp.run(() => {
    resize();
    UI.refresh();
    const e = document.getElementById('card'),
      r = e.getBoundingClientRect();
    return {
      bottom: Math.round(r.bottom),
      top: Math.round(r.top),
      over: Math.round(
        Math.min(...['btns', 'view'].map(id => document.getElementById(id).getBoundingClientRect().top))
      ),
      scrolls: e.scrollHeight > e.clientHeight + 20
    };
  });
  expect(a.bottom, JSON.stringify(a)).toBeLessThanOrEqual(a.over);
  expect(a.top).toBeGreaterThanOrEqual(0);
  expect(a.scrolls).toBe(true);
});

test('zoomed all the way out on an upright screen nothing in the frame is cut off by the camera: a helicopter anywhere in it, at cruise height, lies between its near and far planes', async ({
  wp,
  page
}) => {
  await wp.boot({ query: '?base=demo&lvl=1', we: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await wp.run(() => {
    resize();
    VIEW.k = 99;
    viewPlace();
    updateCamera();
    camera.updateMatrixWorld();
    const inv = camera.matrixWorldInverse,
      p = new V3(),
      q = new V3();
    let cut = 0,
      seen = 0,
      far = 0,
      old = 0;
    for (let x = -4000; x <= 4000; x += 100)
      for (let z = -4000; z <= 4000; z += 100) {
        p.set(CAM_TGT.x + x, FLY.cruise, CAM_TGT.z + z);
        q.copy(p).project(camera);
        if (Math.abs(q.x) > 1.25 || Math.abs(q.y) > 1.3) continue;
        seen++;
        far = Math.max(far, Math.hypot(x, z));
        const d = -p.applyMatrix4(inv).z;
        if (d < camera.near || d > camera.far) cut++;
        if (d < 1) old++;
      }
    return { cut, old, seen, far: Math.round(far), viewH: Math.round(ENV.viewH) };
  });
  expect(r.seen).toBeGreaterThan(100);
  expect(r.old, 'what a near plane at the camera cut off').toBeGreaterThan(5);
  expect(r.far, "the frame reaches well past the camera's own distance: " + JSON.stringify(r)).toBeGreaterThan(1100);
  expect(r.cut, JSON.stringify(r)).toBe(0);
});

test('every platform is lit by its own lamps at night with no light added: baked into its vertices, pools on its decks, nothing by day', async ({
  wp
}) => {
  await wp.boot({ query: '?base=demo&lvl=2&hour=23' });
  const r = await wp.run(() => {
    __t.render();
    const lights = [];
    scene.traverse(o => {
      if (o.isLight) lights.push(o.type);
    });
    const per = PLATFORMS.map(P => {
      let lit = 0,
        n = 0,
        pools = 0,
        over = 0;
      P.group.traverse(o => {
        if (!o.isMesh) return;
        const a = o.geometry.attributes.aLamp;
        if (a)
          for (let i = 0; i < a.count; i += 7) {
            n++;
            if (a.getX(i) > 0.05) lit++;
          }
        if (o.name === 'pools') {
          const p = o.geometry.attributes.position;
          pools += p.count / 6;
          if (o.material !== POOL_MAT) over++;
          for (let i = 0; i < p.count; i++)
            if (Math.abs(p.getX(i)) > DECK_HALF + 14 || Math.abs(p.getZ(i)) > DECK_HALF + 14) over++;
        }
      });
      return { key: P.key, share: lit / n, pools, over };
    });
    return { lights: lights.length, per, k: LAMP.on().value, op: POOL_MAT.opacity };
  });
  for (const p of r.per) {
    expect(p.share, p.key + ": some of it is in its lamps' light, not all").toBeGreaterThan(0.03);
    expect(p.share, p.key).toBeLessThan(0.97);
    expect(p.pools, p.key + ' has pools of light').toBeGreaterThan(1);
    expect(p.over, p.key + ": no pool past the deck's edge, one material").toBe(0);
  }
  expect(r.k).toBeGreaterThan(0.5);
  expect(r.op).toBeGreaterThan(0.3);
  await wp.boot({ query: '?base=demo&lvl=2&hour=13' });
  const d = await wp.run(() => {
    __t.render();
    const lights = [];
    scene.traverse(o => {
      if (o.isLight) lights.push(o.type);
    });
    return { lights: lights.length, k: LAMP.on().value, vis: POOL_MAT.visible };
  });
  expect(d).toEqual({ lights: r.lights, k: 0, vis: false });
});

test("a derrick's hoist works: the block rides down and up under the crown on the rigs and on the command platform, its line reaching it; still on a platform knocked out", async ({
  wp
}) => {
  await wp.boot({ query: '?base=demo&lvl=2' });
  const r = await wp.run(() => {
    const withH = PLATFORMS.filter(P => P.hoists.length),
      H = withH[0].hoists[0],
      ys = [],
      gaps = [];
    for (let k = 0; k < 360; k++) {
      __t.sim(0.1);
      ys.push(H.block.position.y);
      gaps.push(Math.abs(H.line.scale.y + H.block.position.y));
    }
    const rig = PLATFORMS.find(P => P.key === 'rig');
    rig.down = true;
    const y0 = rig.hoists[0].block.position.y;
    __t.sim(5);
    const still = rig.hoists[0].block.position.y === y0;
    rig.down = false;
    let up = 0,
      dn = 0;
    for (let k = 1; k < ys.length; k++) {
      const v = (ys[k] - ys[k - 1]) / 0.1;
      if (v > up) up = v;
      if (-v > dn) dn = -v;
    }
    return {
      up,
      dn,
      keys: withH.map(P => P.key).sort(),
      lo: H.lo,
      hi: H.hi,
      min: Math.min(...ys),
      max: Math.max(...ys),
      gap: Math.max(...gaps),
      still
    };
  });
  expect(r.keys).toEqual(['command', 'rig']);
  expect(r.hi).toBeGreaterThan(5);
  expect(r.lo - r.hi, 'a stroke of some metres').toBeGreaterThan(6);
  expect(r.max, 'up to the top of its stroke').toBeGreaterThan(-r.hi - 0.6);
  expect(r.min, 'down to the drill floor').toBeLessThan(-r.lo + 0.6);
  expect(r.min).toBeGreaterThanOrEqual(-r.lo - 0.01);
  expect(r.gap, 'the line ends at the block').toBeLessThan(0.01);
  expect(r.still).toBe(true);
  expect(r.up, 'hauled up slowly').toBeLessThan(1.5);
  expect(r.dn, 'it drops: far faster down than up').toBeGreaterThan(r.up * 6);
});

test('the materials card: with a Materials store it tells what is sold and holds the stock kept, 100 % at first; FLIGHTS tells the intel bonus', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.page.click('#bar [data-res="mat"]');
  let t = await txt();
  expect(t).toMatch(/^MATERIALS \$12 each/);
  expect(t).not.toContain('KEPT IN STOCK');
  expect(t).not.toContain('Materials store');
  await wp.run(() => {
    const S = GAME.S;
    SIM.at(S, 0, 0).lvl = 3;
    UI.draw();
  });
  expect(await txt()).toContain('A Materials store holds much more');
  await wp.run(() => {
    const S = GAME.S;
    S.cells.push({ i: 1, j: 0, key: 'matstore', lvl: 1, job: null });
    GAME.sync();
    UI.draw();
  });
  t = await txt();
  expect(t).toContain('SOLD $6 each');
  expect(t).toContain('KEPT IN STOCK 100 %');
  expect(t).toMatch(/is kept; anything above that is sold right away, at half the market price\./);
  await wp.page.click('#card [data-act="keepstock"]');
  t = await txt();
  expect(t).toContain('KEPT IN STOCK 25 %');
  expect(t).toContain('Currently 100 %');
  expect(await wp.run(() => SIM.matKeep(GAME.S))).toBe(1);
  await wp.sim(11);
  expect(await wp.run(() => [SIM.matKeep(GAME.S), GAME.S.sell.mat])).toEqual([0.25, 0.25]);
  expect(await txt()).not.toContain('The new mark');
  for (let k = 0; k < 3; k++) await wp.page.click('#card [data-act="keepstock"]');
  expect(await txt()).toContain('KEPT IN STOCK 100 %');
  // FLIGHTS: what the surveys' intel has added up to
  await wp.page.click('#opsBtn');
  expect(await txt()).not.toContain('Intel bonus');
  await wp.run(() => {
    GAME.S.ops.intel = 14;
    UI.draw();
  });
  expect(await txt()).toContain('Intel bonus: charters pay +28 % (14 intel from surveys).');
});

test('perfReport measures the running wallpaper: frames, their times, what was drawn', async ({ wp }) => {
  await wp.boot();
  const r = await wp.page.evaluate(async () => {
    const p = perfReport(4);
    let done = false;
    p.then(() => {
      done = true;
    });
    while (!done) {
      frame(performance.now());
      await new Promise(f => setTimeout(f, 40));
    }
    return p;
  }); // frames for as long as it measures: a slow machine draws few a second
  expect(r.frames).toBeGreaterThan(2);
  expect(r.frameMs).toBeGreaterThan(0);
  expect(r.simMs).not.toBeNull();
  expect(r.drawCalls).toBeGreaterThan(0);
  expect(r.platforms).toBe(1);
  expect(await wp.run(() => [PERF.recs.length, typeof perfFlags({})]), 'the record is dropped when done').toEqual([
    0,
    'string'
  ]);
});

test('music switched off while the wallpaper stood still: back from the pause the raid is not carried on', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  await wp.run(() => {
    RAID.hurt = () => {};
  });
  await wp.sim(6);
  expect(await wp.run(() => [RAID.phase, RAID.list.some(e => e.st === 'in' || e.st === 'orbit')])).toEqual([
    'wave',
    true
  ]);
  /* half a minute under a full-screen window, the music stopped meanwhile: they turn away at once, not 25 s later */
  await wp.run(() => {
    AUD.demo = 0;
    GAME.step(0.05, Date.now() + 30e3);
  });
  await wp.sim(2.5);
  expect(
    await wp.run(() => [AUD.armed, RAID.list.filter(e => e.st === 'in' || e.st === 'orbit').length]),
    'no music known, nobody coming in'
  ).toEqual([false, 0]);
  await wp.sim(40);
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.alert])).toEqual(['calm', false]);
});
test('a long pause with the music gone: the raid is simply over on coming back', async ({ wp }) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  await wp.run(() => {
    AUD.demo = 0;
    GAME.step(0.05, Date.now() + 3600e3 * 2);
  });
  await wp.sim(2.5);
  expect(await wp.run(() => [RAID.phase, GAME.S.raid.alert, RAID.list.length])).toEqual(['calm', false, 0]);
});

test('one-only platforms leave the build list once they stand; an attack helicopter kept for a raid says so in FLIGHTS', async ({
  wp
}) => {
  await wp.boot();
  const list = () =>
    wp.run(() => {
      UI.open({ type: 'site', i: 0, j: -3 });
      return [...document.querySelectorAll('#card .row b')].map(b => b.textContent);
    });
  await wp.run(() => {
    const S = GAME.S;
    SIM.at(S, 0, 0).lvl = 3;
    S.saga.step = 1;
    S.res.money = 1e9;
    S.res.mat = 1e9;
    for (const k of ['hunt', 'lift', 'names']) SIM.chain(S, k, true).step = 9;
    for (let d = 0; d < 6; d++) for (let k = 0; k < 6; k++) SIM.enlist(S, d, 5);
    for (let k = 0; k < 18; k++) S.cells.push({ i: 4 + k, j: 9, key: k === 0 ? 'workshop' : 'rig', lvl: 2, job: null });
    S.cells.push({ i: 0, j: -2, key: 'rig', lvl: 1, job: null });
    GAME.sync();
  });
  const a = await list();
  for (const n of ['Memorial', 'Space elevator', 'Submarine pen', 'Iron Frame bay']) expect(a, n).toContain(n);
  await wp.run(() => {
    const S = GAME.S;
    S.cells.push(
      { i: 30, j: 0, key: 'elevator', lvl: 1, job: null },
      { i: 32, j: 0, key: 'framebay', lvl: 1, job: null }
    );
  });
  const b = await list();
  expect(b).not.toContain('Space elevator');
  expect(b).not.toContain('Iron Frame bay');
  expect(b).toContain('Memorial');
  expect(b).toContain('Submarine pen');
  // the Viper under an alert
  const t = await wp.run(() => {
    const S = GAME.S;
    S.helis.push({ id: 99, type: 'attack', st: 'ready', t: 0, i: 0, j: 0 });
    S.board.push({ id: 9999, kind: 'combat', min: 10, fuel: 10, chance: 0.9, reward: { money: 500 }, exp: 1e15 });
    SIM.raidAlert(S, true);
    UI.open({ type: 'ops' }, 150, 400);
    return {
      txt: document.getElementById('card').textContent,
      off: document.querySelector('#card [data-cid="9999"]').disabled
    };
  });
  expect(t.txt).toContain('on standby for the raid');
  expect(t.txt).toContain('on standby for the raid');
  expect(t.off).toBe(true);
});

test('in a raid the patrol boats and the quadcopters leave their rounds for the raiders; a boat keeps clear of the platforms; neither turns faster than it can; after it they are back on their rounds', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: 1, j: 0, key: 'boatyard', lvl: 2, job: null },
      { i: 0, j: 1, key: 'storage', lvl: 1, job: null },
      { i: 1, j: 1, key: 'rig', lvl: 1, job: null },
      { i: -1, j: 0, key: 'dronebay', lvl: 1, job: null }
    );
    GAME.sync();
    window.__g = { near: 1e9, plat: 1e9, turn: 0, turnD: 0, low: 1e9, free: 0, ids: {}, last: {} };
  });
  const look = () =>
    wp.run(() => {
      const G = window.__g;
      for (const u of GUARDS.list) {
        if (u.st !== 'patrol' || !u.free) {
          delete G.last[u.id];
          continue;
        }
        const p = u.g.position,
          boat = u.kind === 'boat';
        G.free++;
        G.ids[u.id] = 1;
        if (!boat) G.low = Math.min(G.low, p.y);
        if (boat)
          for (const P of PLATFORMS)
            G.plat = Math.min(G.plat, Math.hypot(p.x - P.group.position.x, p.z - P.group.position.z));
        if (u.tgt) G.near = Math.min(G.near, Math.hypot(p.x - u.tgt.g.position.x, p.z - u.tgt.g.position.z));
        const h0 = G.last[u.id];
        if (h0 != null) {
          const k = boat ? 'turn' : 'turnD';
          G[k] = Math.max(G[k], Math.abs(angleWrap(u.h - h0)));
        }
        G.last[u.id] = u.h;
      }
    });
  for (let k = 0; k < 480; k++) {
    await wp.sim(0.25);
    await look();
  }
  const G = await wp.run(() => window.__g);
  expect(
    Object.keys(G.ids).length,
    'every one went: the boat of the command platform, the two of the yard, the two quadcopters'
  ).toBe(5);
  expect(G.free).toBeGreaterThan(200);
  expect(G.near, 'up to the ring of its mark').toBeLessThan(40);
  expect(G.plat, 'never under a deck').toBeGreaterThan(24);
  expect(G.turn, 'rad in a quarter of a second').toBeLessThanOrEqual(1.1 * 0.25 + 0.02);
  expect(G.turnD).toBeLessThanOrEqual(1.7 * 0.25 + 0.02);
  expect(G.turnD).toBeGreaterThan(0);
  expect(G.low, 'a quadcopter stays up').toBeGreaterThan(40);
  // the raid over: back onto their rounds, and from there home as ever
  await wp.run(() => {
    AUD.demo = 0;
    RAID.end();
  });
  let back = -1;
  for (let k = 0; k < 150 && back < 0; k++) {
    await wp.sim(1);
    if (await wp.run(() => GUARDS.list.every(u => !u.free))) back = k;
  }
  expect(back, 'seconds until the last was on its round').toBeGreaterThan(-1);
  expect(
    await wp.run(() =>
      GUARDS.list
        .filter(u => u.st === 'patrol')
        .every(
          u =>
            Math.abs(Math.hypot(u.g.position.x - u.x, u.g.position.z - u.z) - (u.kind === 'boat' ? 29 : 35 + u.k * 2)) <
              6 &&
            (u.kind === 'boat' || Math.abs(u.g.position.y - 44 - u.k * 3) < 3)
        )
    )
  ).toBe(true);
});

test('review 7: a boat keeps off a pier, takes no jet and lets go of a mark led too far; fire only within reach; one record reads in the singular; Long Haul is not counted as in progress', async ({
  wp
}) => {
  await wp.boot({ query: '?raids=cosmetic', we: false });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'dock', lvl: 1, job: null });
    GAME.sync();
    GUARDS.sync();
  });
  const r = await wp.run(() => {
    const P = PLATFORMS.find(p => p.key === 'dock'),
      o = P.group.position,
      K = GUARD_RUN.boat,
      q = P.turn(0, K.pier[0]),
      u = GUARDS.list[0];
    const rock = GUARDS.rocks.find(x => x[3] === null),
      out = { rocks: GUARDS.rocks.length, at: rock && [rock[0] - o.x - q[0], rock[1] - o.z - q[1], rock[2]] };
    // a mark beyond the pier: the boat is put down in the pier's circle and steered for it — it comes out and never back in
    const e = RAID.pool.find(x => x.kind === 'boat'),
      far = RAID.pool.find(x => x.kind === 'jet');
    RAID.phase = 'wave';
    e.st = 'orbit';
    e.g.position.set(rock[0] + q[0], 0, rock[1] + q[1]);
    u.st = 'patrol';
    u.free = true;
    u.tgt = e;
    u.px = rock[0] - q[0] * 0.2;
    u.pz = rock[1] - q[1] * 0.2;
    u.h = 0;
    u.v = 10;
    u.alt = 0;
    let min = 1e9;
    for (let k = 0; k < 400; k++) {
      GUARDS.run(u, 0.05, true, 29, 44);
      if (k > 2) min = Math.min(min, Math.hypot(u.px - rock[0], u.pz - rock[1]));
    }
    out.min = min;
    // marks: a jet is not a boat's; one led beyond 1.2 × the reach is let go
    const cam = RAID.inFrame;
    RAID.inFrame = () => [far];
    far.st = 'orbit';
    far.g.position.set(u.x + 60, 62, u.z);
    out.jet = GUARDS.mark(u);
    RAID.inFrame = () => [far, e];
    e.g.position.set(u.x + 80, 0, u.z);
    out.boat = GUARDS.mark(u) === e;
    u.tgt = e;
    e.g.position.set(u.x + K.reach * 1.25, 0, u.z);
    GUARDS.run(u, 0.05, true, 29, 44);
    out.let = u.tgt === null;
    RAID.inFrame = cam;
    // fire: its own mark only within 240 m
    let hurt = 0;
    const h = RAID.hurt,
      rnd = Math.random;
    RAID.hurt = () => {
      hurt++;
    };
    Math.random = () => 0;
    u.tgt = e;
    e.g.position.set(u.g.position.x + 400, 0, u.g.position.z);
    GUARDS.fire([e]);
    out.farShot = hurt;
    e.g.position.set(u.g.position.x + 100, 0, u.g.position.z);
    GUARDS.fire([e]);
    out.nearShot = hurt;
    RAID.hurt = h;
    Math.random = rnd;
    e.st = 'off';
    far.st = 'off';
    RAID.phase = 'calm';
    return out;
  });
  expect(r.rocks).toBe(3);
  expect(r.at[0]).toBeCloseTo(0, 6);
  expect(r.at[1]).toBeCloseTo(0, 6);
  expect(r.min, 'never inside the pier circle again').toBeGreaterThanOrEqual(r.at[2] - 0.01);
  expect([r.jet, r.boat, r.let, r.farShot, r.nearShot]).toEqual([null, true, true, 0, 1]);
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.run(() => {
    const S = GAME.S;
    S.ops.flown = 1;
    SIM.chain(S, 'haul', true).n = 2;
    UI.open({ type: 'log', tab: 'medals' }, 150, 400);
  });
  let t = await txt();
  expect(t).toContain('1 contract completed');
  expect(t).toContain('2 platforms built');
  await wp.page.click('#opsBtn');
  t = await txt();
  expect(t).toContain('JOURNAL QUESTS MEDALS');
  expect(t).not.toContain('in progress');
});

test('raiders curve onto their ring and off it, never a turn on the spot; one shot down keeps its way on; the submarine goes under and fires; the prize boat patrols', async ({
  wp
}) => {
  await wp.boot({ query: '?demo=124&raids=cosmetic&zoom=60' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.stats.spent = 4e6;
    SIM.at(S, 0, 0).lvl = 3;
    S.cells.push({ i: 1, j: 0, key: 'subpen', lvl: 2, job: null }, { i: -1, j: 0, key: 'defence', lvl: 3, job: null });
    SIM.chain(S, 'flag', true).step = 4;
    GAME.sync();
    SIM.repelChance = () => 1;
    window.__hurt = RAID.hurt;
    RAID.hurt = () => {};
  });
  await wp.sim(2);
  expect(
    await wp.run(() => [
      GUARDS.list.some(u => u.prize),
      PLATFORMS.find(P => P.key === 'subpen').ships.filter(s => s.sub).length
    ])
  ).toEqual([true, 1]);
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  const r = await wp.run(() => {
    let worst = 0,
      name = '';
    const last = new Map();
    for (let n = 0; n < 900; n++) {
      __t.sim(0.05);
      for (const e of RAID.list) {
        if (e.st !== 'in' && e.st !== 'orbit' && e.st !== 'out') {
          last.delete(e);
          continue;
        }
        if (e.kind === 'boat') continue;
        const h = Math.atan2(e.wz || 0, e.wx || 0),
          p = last.get(e);
        if (p != null) {
          const d = Math.abs(angleWrap(h - p)) / 0.05;
          if (d > worst) {
            worst = d;
            name = e.kind + ' ' + e.st;
          }
        }
        last.set(e, h);
      }
    }
    const sub = PLATFORMS.find(P => P.key === 'subpen').ships.find(s => s.sub);
    return { worst, name, dive: sub.dive, y: sub.node.position.y, shots: RAID.stats.shots, n: RAID.list.length };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.worst, 'rad/s of its course at the worst: ' + r.name).toBeLessThan(1.6);
  expect(r.dive, 'under for the raid').toBe(1);
  expect(r.y).toBeLessThan(-6);
  const f = await wp.run(() => {
    const m0 = RAID.missiles.length;
    RAID.missiles.length = 0;
    RAID.subFire();
    return RAID.missiles.length;
  });
  expect(f, 'a missile up out of the water').toBe(1);
  // shot down: it goes on the way it was going
  const k = await wp.run(() => {
    const e = RAID.alive().find(e => e.kind !== 'boat') || RAID.alive()[0];
    __t.sim(0.1);
    const w = Math.hypot(e.wx, e.wz);
    RAID.hurt = window.__hurt;
    RAID.kill(e);
    return {
      w,
      v: Math.hypot(e.vx, e.vz),
      cos: (e.wx * e.vx + e.wz * e.vz) / (Math.hypot(e.wx, e.wz) * Math.hypot(e.vx, e.vz) || 1),
      kind: e.kind
    };
  });
  if (k.kind !== 'boat') {
    expect(k.v).toBeGreaterThan(k.w * 0.6);
    expect(k.cos).toBeGreaterThan(0.8);
  }
  await wp.run(() => {
    AUD.demo = 0;
  });
  await wp.sim(60);
  expect(
    await wp.run(() => {
      const sub = PLATFORMS.find(P => P.key === 'subpen').ships.find(s => s.sub);
      return [RAID.phase, sub.dive];
    }),
    'up again when it is over'
  ).toEqual(['calm', 0]);
});

test('the attack helicopter in a raid flies at a raider and keeps its nose on it while it slides round; it stays up for as long as the raid is fought', async ({
  wp
}) => {
  await wp.boot({ query: '?raids=cosmetic' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null });
    S.stats.spent = 2e6;
    S.res.money = 1e6;
    S.res.mat = 1e4;
    GAME.sync();
    GAME.cmd('buyHeli', 1, 0, 'attack');
    SIM.repelChance = () => 1;
    RAID.hurt = () => {};
    __t.sim(62);
    AUD.demo = 124;
  });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  const r = await wp.run(() => {
    const V = HELIS.list.find(v => v.type === 'attack');
    let slow = 0,
      on = 0,
      cap = 0,
      maxTurn = 0,
      y0 = null;
    for (let n = 0; n < 1800; n++) {
      __t.sim(0.05);
      if (V.ph !== 'cap') continue;
      cap++;
      if (y0 != null) maxTurn = Math.max(maxTurn, Math.abs(angleWrap(V.g.rotation.y - y0)) / 0.05);
      y0 = V.g.rotation.y;
      if (V.atk && V.atk.slow) {
        slow++;
        const q = V.atk.e.g.position,
          p = V.g.position;
        if (Math.abs(angleWrap(Math.atan2(q.z - p.z, q.x - p.x) + V.g.rotation.y)) < 0.35) on++;
      }
    }
    return { slow, on, cap, maxTurn, ph: V.ph, t: RAID.t };
  });
  expect(r.t, 'past the first wave').toBeGreaterThan(52);
  expect(r.ph, 'still up').toBe('cap');
  expect(r.cap).toBeGreaterThan(1200);
  expect(r.slow, 'it slid round a raider').toBeGreaterThan(200);
  expect(r.on / r.slow, 'its nose on it most of that time').toBeGreaterThan(0.75);
  expect(r.maxTurn, 'its nose never jumps').toBeLessThan(1.7);
});
