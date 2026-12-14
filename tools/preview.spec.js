// Review sheets, 1280x720 each, into test-results/<name>.jpg. Run in Docker:
//   powershell -ExecutionPolicy Bypass -File tools/test.ps1 -c tools/preview.config.js [-g "screens night"]
//   -g screens: the starting platform at several hours and angles; -g base: every module on a grid at each level;
//   -g row: each module at its three levels side by side (level 1 on the left)
// (SwiftShader on the WebGL 2 backend: the look of a real GPU is close.)
const fs = require('fs');
const { test } = require('../tests/support/harness');

test.setTimeout(5 * 60 * 1000);
const KEYS = [
  'command',
  'rig',
  'refinery',
  'storage',
  'hangar',
  'helipad',
  'quarters',
  'workshop',
  'comms',
  'medbay',
  'defence',
  'dock',
  'beacon',
  'framebay',
  'elevator',
  'subpen',
  'matstore',
  'academy'
];
const SHOTS = {
  'screens day': '?hour=13',
  'screens day-close': '?hour=11&zoom=210&az=120',
  'screens morning': '?hour=7.4&az=200',
  'screens flare': '?hour=12&az=300&zoom=190',
  'screens gates': '?hour=13&base=row:quarters&lvl=2&az=150&zoom=210',
  'build command': '?hour=14&base=build:command&az=125',
  'build refinery': '?hour=11&base=build:refinery&az=125',
  'build quarters works': '?hour=15&base=works:quarters&lvl=2&zoom=150&az=150',
  'build rig night': '?hour=23&base=build:rig&az=125',
  'screens night': '?hour=23.5&zoom=120',
  'screens night-close': '?hour=1&zoom=210&az=300',
  'base 1': '?hour=12&base=demo&lvl=1',
  'base 2': '?hour=15&base=demo&lvl=2&az=45',
  'base 3': '?hour=10&base=demo&lvl=3',
  'weather storm': '?hour=14&weather=storm&zoom=120',
  'weather storm base': '?hour=11&base=demo&lvl=2&weather=storm&az=100',
  'weather storm night': '?hour=23&base=one:dock&lvl=3&weather=storm&az=70',
  'weather rain': '?hour=16&weather=rain&base=row:rig',
  'weather fog': '?hour=9&weather=fog&base=demo&lvl=1',
  'weather overcast': '?hour=13&weather=overcast',
  'ship moored': '?hour=11&base=one:dock&lvl=2&zoom=150&az=60',
  'ship moored 3': '?hour=16&base=one:dock&lvl=3&zoom=140&az=120',
  'ship night': '?hour=23&base=one:dock&lvl=1&zoom=150&az=75',
  'iron bay': '?hour=11&base=one:framebay&lvl=2&zoom=120&az=60',
  'iron bay 3': '?hour=16&base=one:framebay&lvl=3&zoom=120&az=120',
  'iron bay night': '?hour=23&base=one:framebay&lvl=3&zoom=120&az=75',
  'iron bay back': '?hour=14&base=one:framebay&lvl=3&zoom=120&az=300',
  'iron bay side': '?hour=10&base=one:framebay&lvl=1&zoom=120&az=200',
  'base 3 night': '?hour=23&base=demo&lvl=3&az=225',
  'base 3 back': '?hour=14&base=demo&lvl=3&az=315'
};
for (const k of KEYS)
  SHOTS['row ' + k] =
    `?hour=${k === 'dock' ? 11 : 12.5}&base=row:${k}&zoom=118&az=${k === 'dock' || k === 'subpen' ? 100 : 118}`;
for (const [name, query] of Object.entries(SHOTS))
  test(name, async ({ wp }) => {
    await wp.boot({ query });
    await wp.sim(8);
    fs.mkdirSync('test-results', { recursive: true });
    await wp.shot(`test-results/${name.replace(/ /g, '-')}.jpg`);
  });

// Wallpaper Engine's thumbnail (project.json "preview"), animated: a small base close up, its helicopter lifting off and
// climbing away in a wide turn → copy test-results/preview.gif to preview.gif (tools/gif.js writes it; under 1 MB for the Workshop)
test('preview gif', async ({ wp }) => {
  const { gif } = require('./gif.js'),
    W = 360,
    N = 44,
    DT = 0.14;
  await wp.page.setViewportSize({ width: W, height: W });
  await wp.boot({ query: '?hud=0&hour=15.5&az=140&weather=clear', we: false });
  await wp.run(() => {
    const S = GAME.S;
    S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 2, job: null });
    S.ops.auto = false;
    S.res.fuel = 500;
    GAME.sync();
    resize();
    VIEW.k = 118 / 1.5 / viewFit();
    VIEW.px = -42;
    VIEW.pz = 0;
    viewPlace();
    updateCamera(); // close: a frame 118 m high, on the command platform
    HELIS.force = 'spiral';
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
    GAME.cmd('dispatch', S.helis[0].id, S.board[0].id);
  });
  await wp.sim(6.6);
  const frames = [];
  for (let k = 0; k < N; k++) {
    await wp.sim(DT);
    const b64 = await wp.run(W => {
      __t.render();
      const c = document.createElement('canvas');
      c.width = c.height = W;
      const x = c.getContext('2d');
      x.drawImage(renderer.domElement, 0, 0, W, W);
      const d = x.getImageData(0, 0, W, W).data;
      let s = '';
      for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode.apply(null, d.subarray(i, i + 8192));
      return btoa(s);
    }, W);
    frames.push(new Uint8Array(Buffer.from(b64, 'base64')));
    if (k % 14 === 6) await wp.shot(`test-results/preview-${k}.jpg`, 0.9);
  } // three stills to look the frame over
  fs.mkdirSync('test-results', { recursive: true });
  const out = gif(frames, W, W, Math.round(DT * 100));
  fs.writeFileSync('test-results/preview.gif', out);
  console.log('preview.gif', out.length, 'bytes');
});

// the supply ship running in to a dock, with its card
test('ship in', async ({ wp }) => {
  await wp.boot({ query: '?hour=14&az=70' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: 1, j: 0, key: 'storage', lvl: 2, job: null },
      { i: 0, j: 1, key: 'dock', lvl: 2, job: null },
      { i: -1, j: 0, key: 'rig', lvl: 2, job: null }
    );
    const c = SIM.at(S, 0, 1);
    S.t += SIM.shipAt(S, c).left + (SIM.shipAt(S, c).st === 'moored' ? SHIP_EVERY - SHIP_STAY : 0) - 26;
    GAME.sync();
  });
  await wp.sim(8);
  const p = await wp.run(() => {
    const v = new V3(0, MAIN_Y, GRID).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  });
  await wp.page.mouse.click(p.x, p.y);
  await wp.sim(6);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ship-in.jpg');
  await wp.sim(60);
  await wp.run(() => UI.refresh());
  await wp.snap('test-results/ship-alongside.jpg');
});

// the interface over the scene: BUILD mode with a site's card, a platform's card, a base mid-build
test('ui build', async ({ wp }) => {
  await wp.boot({ query: '?hour=13' });
  await wp.run(() => {
    GAME.S.res.money = 2600;
    GAME.S.res.mat = 140;
    GAME.build(0, 1, 'storage');
    __t.sim(400);
    GAME.S.res.money = 1450;
  });
  await wp.page.click('#buildBtn');
  await wp.run(() => __t.render());
  const p = await wp.run(() => {
    const v = new V3(GRID, MAIN_Y, 0).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  });
  await wp.page.mouse.click(p.x, p.y);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ui-build.jpg');
});
test('ui card', async ({ wp }) => {
  await wp.boot({ query: '?hour=16&az=120' });
  await wp.run(() => {
    GAME.S.res.money = 9000;
    GAME.S.res.mat = 400;
    let r = GAME.build(1, 0, 'rig');
    __t.sim(r.time + 2);
    GAME.build(0, 1, 'helipad');
    GAME.build(-1, 0, 'quarters');
    __t.sim(170);
    GAME.upgrade(1, 0);
    __t.sim(200);
    __t.render();
  });
  const p = await wp.run(() => {
    const v = new V3(0, MAIN_Y, GRID).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  });
  await wp.page.mouse.click(p.x, p.y);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ui-card.jpg');
});

// helicopters: the four types side by side on pads, one lifting off, one coming in with a slung load, the flights card
test('ui helis', async ({ wp }) => {
  await wp.boot({ query: '?hour=14&az=140' });
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 1e7;
    S.res.mat = 1e6;
    S.sell.fuel = 1e9;
    S.res.fuel = 1e5;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null }, { i: 0, j: 1, key: 'hangar', lvl: 2, job: null });
    GAME.sync();
    for (const t of ['heavy', 'medium', 'attack']) GAME.cmd('buyHeli', 1, 0, t);
    for (const t of ['medium', 'light', 'medium']) GAME.cmd('buyHeli', 0, 1, t);
    __t.sim(70);
    S.res.money = 18400;
    S.res.mat = 310;
    S.res.fuel = 240;
    __t.sim(3);
  });
  fs.mkdirSync('test-results', { recursive: true });
  await wp.run(() => {
    const S = GAME.S,
      sup = { id: 9001, kind: 'supply', min: 1.2, fuel: 4, chance: 1, reward: { mat: 40 }, exp: 1e12 };
    S.board.unshift(sup);
    const h = S.helis.find(h => h.type === 'medium' && h.i === 0);
    GAME.dispatch(h.id, 9001);
    h.c.ok = true;
    const l = S.helis.find(h => h.type === 'light');
    __t.sim(h.t - 9);
    const c = S.board.find(c => SIM.fits(l, c));
    GAME.dispatch(l.id, c.id);
    __t.sim(6.5);
  });
  await wp.page.click('#opsBtn');
  await wp.snap('test-results/ui-helis.jpg');
  await wp.page.click('#opsBtn');
  await wp.run(() => {
    CFG.zoom = 260;
    CAM_TGT.set(GRID, 26, 0);
    updateCamera();
    __t.sim(0.1);
  });
  await wp.snap('test-results/ui-helis-close.jpg');
});

// the helicopters in the showroom: each from the front quarter, the rear quarter, the side and above
for (const h of ['light', 'medium', 'heavy', 'attack'])
  test('model ' + h, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    fs.mkdirSync('test-results', { recursive: true });
    for (const [name, q] of [
      ['front', 'view=iso&az=50'],
      ['rear', 'view=iso&az=215'],
      ['side', 'view=side'],
      ['top', 'view=top&az=90'],
      ['spin', 'view=iso&az=120&spin=1']
    ]) {
      await page.goto(`/showroom.html?gl=webgl2&h=${h}&${q}`);
      await page.waitForFunction(() => SHOW.ready);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `test-results/model-${h}-${name}.jpg`, type: 'jpeg', quality: 90 });
    }
    if (errors.length) throw new Error(errors.join('\n'));
  });

// the people: a base with its quarters full, the CREW card with a department picked and a person opened, the radio feed
test('ui crew', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&az=130' });
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 1e7;
    S.res.mat = 1e6;
    S.res.fuel = 400;
    GAME.build(1, 0, 'quarters');
    GAME.build(0, 1, 'helipad');
    GAME.build(-1, 0, 'rig');
    __t.sim(700);
    S.res.mat = 1e6;
    GAME.upgrade(1, 0);
    __t.sim(2500);
    SIM.hire(S, 31, GAME.events);
    S.staff[1].w = 600;
    S.res.money = 26300;
    S.res.mat = 420;
    __t.sim(12);
  });
  fs.mkdirSync('test-results', { recursive: true });
  await wp.page.click('#crewBtn');
  await wp.page.click('#card .row[data-d="1"]');
  await wp.page.click('#card .row.man:nth-child(2)');
  await wp.run(() => {
    RADIO.lines = [];
    RADIO.q = [
      'Kestrel is off in the Blackhawk — supply run.',
      'Welcome aboard: Astrid Holm “Tern” — Engineering.',
      'Aviation is now level 3.'
    ];
    RADIO.gap = 0;
    for (let k = 0; k < 3; k++) {
      RADIO.update(0.05);
      RADIO.gap = 0;
    }
  });
  await wp.snap('test-results/ui-crew.jpg');
  await wp.page.click('#card .row[data-d="1"]');
  await wp.page.click('#card [data-act="page"][data-p="1"]');
  await wp.page.click('#card .row.man:nth-of-type(3)');
  await wp.snap('test-results/ui-crew-roster.jpg');
});

// a helicopter hit on its sortie on the medbay's pad, the wounded going off
test('medstop', async ({ wp }) => {
  await wp.boot({ query: '?hour=14&az=140' });
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = false;
    S.res.fuel = 500;
    S.cells.push({ i: 1, j: 0, key: 'medbay', lvl: 2, job: null });
    GAME.sync();
    S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 2, fuel: 5, chance: 0, reward: { money: 50 }, exp: 1e15 }];
    GAME.cmd('dispatch', h.id, S.board[0].id);
  });
  for (let k = 0; k < 800; k++) {
    await wp.sim(0.5);
    if (await wp.run(() => HELIS.list[0].ph === 'medstay' && HELIS.list[0].t > 2.5)) break;
  }
  await wp.run(() => {
    CFG.zoom = 150;
    VIEW.px = GRID;
    VIEW.pz = 0;
    viewPlace();
    updateCamera();
    __t.sim(0.05);
  });
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/medstop.jpg');
});

// a new base: the welcome, on a wide screen and on a phone
test('ui hello', async ({ wp, page }) => {
  await wp.boot({ query: '?hour=13&az=130', hello: true });
  await wp.sim(2);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ui-hello.jpg');
  await page.setViewportSize({ width: 390, height: 844 });
  await wp.sim(1);
  await wp.snap('test-results/ui-hello-phone.jpg');
});

// back after a night: the summary; a base the XO built by itself in a day
test('ui away', async ({ wp }) => {
  await wp.boot({ query: '?hour=8&az=130' });
  await wp.run(() => {
    const S = GAME.S;
    S.res.money = 1e5;
    S.res.mat = 1e4;
    GAME.build(1, 0, 'rig');
    GAME.build(0, 1, 'quarters');
    GAME.build(-1, 0, 'helipad');
    __t.sim(8);
    S.res.money = 2100;
    S.res.mat = 60;
    GAME.save(Date.now(), true);
  });
  await wp.page.clock.setFixedTime(new Date('2026-06-21T19:40:00Z'));
  await wp.reload();
  await wp.sim(3);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ui-away.jpg');
});
test('ui xo', async ({ wp }) => {
  await wp.boot({ query: '?hour=17&az=140&auto=full' });
  await wp.run(() => {
    for (let k = 0; k < 24 * 12; k++) SIM.tick(GAME.S, 300);
    GAME.sync();
    __t.sim(40);
  }); // a day, in the state alone: the scene follows at the end
  const p = await wp.run(() => {
    __t.render();
    const v = new V3(0, MAIN_Y, 0).project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  });
  await wp.page.mouse.click(p.x, p.y);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/ui-xo.jpg');
});

// a raid: the guns of a defence platform answering, raiders round the base; a module knocked out and burning
test('ui raid', async ({ wp }) => {
  await wp.boot({ query: '?hour=19.3&az=150&raids=losses&demo=128' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.money = 48200;
    S.res.mat = 900;
    S.cells.push(
      { i: 1, j: 0, key: 'defence', lvl: 3, job: null },
      { i: 0, j: 1, key: 'rig', lvl: 2, job: null },
      { i: -1, j: 0, key: 'refinery', lvl: 1, job: null },
      { i: 0, j: -1, key: 'storage', lvl: 2, job: null },
      { i: 1, j: 1, key: 'helipad', lvl: 3, job: null }
    );
    S.stats.spent = 400000;
    S.res.money = 1e6;
    GAME.cmd('buyHeli', 1, 1, 'attack');
    S.res.money = 48200;
    S.auto.mode = 'off';
    S.ops.auto = false;
    SIM.at(S, -1, 0).down = true;
    GAME.sync();
    SIM.repelChance = () => 1;
    __t.sim(12);
  });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase !== 'wave')); k++) await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  let best = -1e9;
  for (let k = 0; k < 90; k++) {
    await wp.sim(0.25);
    const n = await wp.run(
      () =>
        FX.tracers.live +
        RAID.missiles.length * 4 +
        RAID.alive().length * 3 +
        (HELIS.list.some(V => V.ph === 'cap') ? 30 : 0)
    );
    if (k > 20 && n > best) {
      best = n;
      await wp.snap('test-results/ui-raid.jpg');
    }
  }
});

// the Iron Frame (concept) in the showroom: the model, and each move at a few moments
for (const [name, q] of [
  ['model-front', 'f=idle&ft=0&az=40'],
  ['model-back', 'f=idle&ft=0&az=215'],
  ['model-side', 'f=idle&ft=0&view=side'],
  ['model-night', 'f=idle&ft=2&az=40&night=1'],
  ['walk-1', 'f=walk&ft=0.6&view=side'],
  ['walk-2', 'f=walk&ft=2.4&view=side'],
  ['walk-3', 'f=walk&ft=4.6&az=60'],
  ['strike-1', 'f=strike&ft=1.5&az=60'],
  ['strike-2', 'f=strike&ft=2.2&az=60'],
  ['duck-1', 'f=duck&ft=3&az=70'],
  ['duck-2', 'f=duck&ft=6&az=70'],
  ['duck-3', 'f=duck&ft=8.4&az=70'],
  ['duck-4', 'f=duck&ft=8.4&view=side'],
  ['duck-5', 'f=duck&ft=13&az=70'],
  ['vault-1', 'f=vault&ft=3&az=70'],
  ['vault-2', 'f=vault&ft=4.2&az=70'],
  ['vault-3', 'f=vault&ft=5&az=70'],
  ['vault-4', 'f=vault&ft=5&view=side'],
  ['vault-5', 'f=vault&ft=6.4&az=70'],
  ['vault-6', 'f=vault&ft=7.2&az=70']
])
  test('frame ' + name, async ({ page }) => {
    await page.goto(`/showroom.html?gl=webgl2&${q}`);
    await page.waitForFunction(() => typeof SHOW !== 'undefined' && SHOW.ready, null, { timeout: 60000 });
    await page.evaluate(() => {
      document.getElementById('ui').style.display = 'none';
      showFrame();
    });
    fs.mkdirSync('test-results', { recursive: true });
    fs.writeFileSync(
      `test-results/frame-${name}.jpg`,
      Buffer.from(
        await page.evaluate(() => {
          showFrame();
          return renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
        }),
        'base64'
      )
    );
  });

// the cards: DISMANTLE asked once more; the contract board under its many names
test('cards scrap', async ({ wp }) => {
  await wp.boot({ query: '?hour=15' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: 1, j: 0, key: 'comms', lvl: 2, job: null },
      { i: 0, j: 1, key: 'quarters', lvl: 2, job: null },
      { i: -1, j: 0, key: 'medbay', lvl: 1, job: null }
    );
    S.board = [];
    for (let k = 0; k < 40 && S.board.length < 6; k++) {
      const c = SIM.offer(S);
      if (c.var && !S.board.some(x => x.var === c.var)) S.board.push(c);
    }
    GAME.sync();
    CFG.hudHide = 0;
  });
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.run(() => UI.open({ type: 'ops' }, 0, 0));
  await wp.snap('test-results/card-contracts.jpg');
  await wp.run(() => UI.open({ type: 'platform', i: 0, j: 1 }, 500, 200));
  await wp.page.click('#card [data-act="scrap"]');
  await wp.snap('test-results/card-dismantle.jpg');
  await wp.run(() => UI.open({ type: 'platform', i: 0, j: 0 }, 500, 120));
  await wp.snap('test-results/card-command.jpg');
});

// the base's own defence: the command platform's gun and boat, the patrol-boat and drone platforms
test('guards', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&zoom=120&az=120' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push(
      { i: 1, j: 0, key: 'boatyard', lvl: 2, job: null },
      { i: 0, j: 1, key: 'dronebay', lvl: 2, job: null }
    );
    GAME.sync();
    CFG.hudHide = 0;
  });
  fs.mkdirSync('test-results', { recursive: true });
  await wp.run(() => {
    GAME.S.cells.push(
      { i: -1, j: 0, key: 'refinery', lvl: 2, job: null },
      { i: 0, j: -1, key: 'storage', lvl: 1, job: null }
    );
    GAME.S.res.mat = 60;
    GAME.sync();
    GUARDS.sync();
    for (const u of GUARDS.list) u.rest = 0;
  });
  await wp.sim(10.5);
  await wp.snap('test-results/guards-launch.jpg');
  await wp.sim(5);
  await wp.snap('test-results/guards-lower.jpg');
  await wp.sim(40);
  await wp.snap('test-results/guards.jpg');
});
for (const key of ['boatyard', 'dronebay'])
  test('guardrow ' + key, async ({ wp }) => {
    await wp.boot({ query: '?hour=15&base=row:' + key + '&zoom=110' });
    await wp.sim(3);
    fs.mkdirSync('test-results', { recursive: true });
    await wp.shot('test-results/row-' + key + '.jpg');
  });

// a phone's browser: the settings button and its card
test('phone settings', async ({ wp, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await wp.boot({ we: false, query: '?hour=15' });
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/phone.jpg');
  await page.click('#view [data-v="set"]');
  await wp.snap('test-results/phone-settings.jpg');
  await page.click('#opsBtn');
  await wp.snap('test-results/phone-flights.jpg');
});

// a dock and the Iron Frame's bay turned by the player; the fuel card
test('turned piers', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&zoom=75' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.frame.home = true;
    S.cells.push(
      { i: 1, j: 0, key: 'dock', lvl: 2, job: null, r: 1 },
      { i: 0, j: 1, key: 'refinery', lvl: 1, job: null },
      { i: -1, j: 0, key: 'framebay', lvl: 2, job: null, r: 3 },
      { i: 0, j: -1, key: 'rig', lvl: 2, job: null },
      { i: 1, j: 1, key: 'storage', lvl: 1, job: null }
    );
    const a = SIM.shipAt(S, S.cells[1]);
    S.t += a.st === 'moored' ? 0 : a.left + 30;
    GAME.sync();
    CFG.hudHide = 0;
  });
  await wp.sim(3);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.run(() => UI.open({ type: 'platform', i: 1, j: 0 }, 900, 150));
  await wp.snap('test-results/pier-turned.jpg');
  await wp.page.click('#bar [data-res="fuel"]');
  await wp.snap('test-results/card-fuel.jpg');
  await wp.page.click('#bar [data-res="oil"]');
  await wp.snap('test-results/card-oil.jpg');
});

// a supply run's container: over the deck that takes it, set down, the hop home, landed
for (const store of [true, false])
  test('sling ' + (store ? 'store' : 'command'), async ({ wp }) => {
    await wp.boot({ query: '?hour=15&az=205&zoom=230' });
    await wp.run(store => {
      const S = GAME.S;
      S.ops.auto = false;
      S.res.fuel = 500;
      if (store) S.cells.push({ i: 1, j: 0, key: 'storage', lvl: 2, job: null });
      S.cells.push({ i: -1, j: 0, key: 'rig', lvl: 1, job: null });
      S.board = [{ id: S.ops.nextId++, kind: 'supply', min: 2, fuel: 5, chance: 1, reward: { mat: 50 }, exp: 1e15 }];
      GAME.sync();
      CFG.hudHide = 0;
    }, store);
    await wp.sim(0.3);
    await wp.run(() => {
      const S = GAME.S;
      GAME.cmd('dispatch', S.helis[0].id, S.board[0].id);
      S.helis[0].c.ok = true;
    });
    fs.mkdirSync('test-results', { recursive: true });
    const shot = {};
    let was = '';
    for (let k = 0; k < 1200; k++) {
      await wp.sim(0.25);
      const v = await wp.run(() => {
        const V = HELIS.list[0];
        return { ph: V.ph, t: V.t, st: GAME.S.helis[0].st };
      });
      const tag =
        v.ph === 'lower' && v.t > 1.5
          ? 'lower'
          : v.ph === 'hop' && v.t > 0.6 && v.t < 1.2
            ? 'down'
            : v.ph === 'hop' && v.t > 4
              ? 'hop'
              : v.ph === 'parked' && was === 'descend'
                ? 'landed'
                : '';
      if (tag && !shot[tag]) {
        shot[tag] = 1;
        await wp.snap(`test-results/sling-${store ? 'store' : 'command'}-${tag}.jpg`);
      }
      if (v.ph === 'parked' && was === 'descend') break;
      was = v.ph;
    }
  });

// the Iron Frame in the scene: at its bay, taking a gangway each way, in a raid
test('iron walk', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&az=60&zoom=150' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.frame.home = true;
    S.cells.push(
      { i: -1, j: 0, key: 'framebay', lvl: 2, job: null },
      { i: 0, j: 1, key: 'storage', lvl: 2, job: null },
      { i: 1, j: 0, key: 'rig', lvl: 2, job: null },
      { i: 1, j: 1, key: 'quarters', lvl: 2, job: null },
      { i: 2, j: 0, key: 'refinery', lvl: 2, job: null }
    );
    GAME.sync();
    CFG.hudHide = 0;
  });
  await wp.sim(2);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.run(() => {
    VIEW.px = -40;
    VIEW.pz = 30;
    viewPlace();
    updateCamera();
  });
  await wp.snap('test-results/iron-stand.jpg');
  await wp.run(() => {
    IRON.go(1);
    VIEW.px = 30;
    VIEW.pz = 30;
    viewPlace();
    updateCamera();
  });
  const shot = { vault: 0, duck: 0 };
  for (let k = 0; k < 400 && (shot.vault < 1 || shot.duck < 1); k++) {
    await wp.sim(0.25);
    const v = await wp.run(() => {
      const T = IRON.trip,
        L = T && T.legs[T.n];
      return L ? { kind: L.kind, x: IRON.g.position.x, y: IRON.g.position.y + FRAME_SEA } : null;
    });
    if (!v) break;
    const gx = Math.round(v.x / 76) * 76;
    if (Math.abs(v.x - gx) > 4 || !(v.kind in shot) || shot[v.kind]) continue;
    shot[v.kind]++;
    await wp.run(x => {
      VIEW.px = x;
      VIEW.pz = 30;
      viewPlace();
      updateCamera();
    }, gx);
    await wp.snap(`test-results/iron-${v.kind}.jpg`);
  }
  await wp.sim(4);
  await wp.snap('test-results/iron-wade.jpg');
});

// the paint shop: a base in a scheme with a camouflage, the helicopters in theirs, the PAINT card
for (const [name, base, camo, heli, camoH, q] of [
  ['pink-leopard', 'slate', 'sea', 'pink', 'leopard', '?hour=13&az=140'],
  ['medic-bands', 'coral', 'tiger', 'medic', 'zebra', '?hour=13&az=140'],
  ['sky-waves', 'navy', 'dazzle', 'sky', 'sea', '?hour=13&az=140'],
  ['coral', 'coral', 'none', 'rescue', 'none', '?hour=13&az=140'],
  ['navy-splinter', 'navy', 'splinter', 'sea', 'splinter', '?hour=10&az=130'],
  ['dazzle', 'arctic', 'dazzle', 'black', 'dazzle', '?hour=16&az=150'],
  ['desert-tiger', 'desert', 'tiger', 'sand', 'tiger', '?hour=9&az=120'],
  ['weathered', 'stock', 'weathered', 'olive', 'blotch', '?hour=14&az=135'],
  ['sea-midnight', 'midnight', 'sea', 'stock', 'none', '?hour=12&az=145'],
  ['heli-coast', 'stock', 'none', 'coast', 'none', '?hour=13&az=140'],
  ['heli-navy-digital', 'slate', 'none', 'navy', 'digital', '?hour=11&az=130'],
  ['heli-ivory-zebra', 'stock', 'none', 'ivory', 'zebra', '?hour=15&az=150'],
  ['heli-medic-weathered', 'arctic', 'none', 'medic', 'weathered', '?hour=10&az=135'],
  ['heli-signal-desert', 'stock', 'none', 'signal', 'desert', '?hour=14&az=140'],
  ['heli-sky-sea', 'stock', 'none', 'sky', 'sea', '?hour=12&az=145'],
  ['heli-yard', 'slate', 'none', 'yard', 'none', '?hour=12&az=130'],
  ['heli-polar', 'stock', 'none', 'polar', 'none', '?hour=16&az=140']
])
  test('paint ' + name, async ({ wp }) => {
    await wp.boot({ query: q });
    await wp.run(
      ([base, camo, heli, camoH]) => {
        const S = GAME.S;
        S.ops.auto = false;
        S.res.money = 1e6;
        S.res.mat = 1e5;
        S.cells.push(
          { i: 1, j: 0, key: 'quarters', lvl: 3, job: null },
          { i: 0, j: 1, key: 'helipad', lvl: 3, job: null },
          { i: -1, j: 0, key: 'storage', lvl: 2, job: null },
          { i: 0, j: -1, key: 'defence', lvl: 2, job: null },
          { i: 1, j: 1, key: 'hangar', lvl: 2, job: null },
          { i: -1, j: 1, key: 'rig', lvl: 2, job: null }
        );
        for (const s of LOOK_SLOTS) for (const id in LOOKS[s]) S.look.got.push(s + '.' + id);
        GAME.sync();
        for (const t of ['heavy', 'medium', 'attack']) GAME.cmd('buyHeli', 0, 1, t);
        GAME.cmd('buyHeli', 1, 1, 'light');
        GAME.cmd('buyHeli', 1, 1, 'medium');
        GAME.cmd('setLook', 'base', base);
        GAME.cmd('setLook', 'camo', camo);
        GAME.cmd('setLook', 'heli', heli);
        GAME.cmd('setLook', 'camoH', camoH);
        S.res.money = 61400;
        __t.sim(64);
      },
      [base, camo, heli, camoH]
    );
    fs.mkdirSync('test-results', { recursive: true });
    if (name === 'navy-splinter') await wp.page.click('#paintBtn');
    if (name === 'heli-coast') {
      await wp.page.click('#paintBtn');
      await wp.page.click('#card [data-act="ptab"][data-tab="heli"]');
    }
    if (name.startsWith('heli-') && name !== 'heli-coast')
      await wp.run(() => {
        CFG.zoom = 240;
        VIEW.px = 0;
        VIEW.pz = GRID;
        viewPlace();
        updateCamera();
        __t.sim(0.1);
      });
    await wp.snap(`test-results/paint-${name}.jpg`);
    if (name === 'dazzle') {
      await wp.run(() => {
        CFG.zoom = 240;
        VIEW.px = 0;
        VIEW.pz = GRID;
        viewPlace();
        updateCamera();
        __t.sim(0.1);
      });
      await wp.snap('test-results/paint-dazzle-close.jpg');
    }
  });

// every colour scheme of the base on the same small base: test-results/scheme-<id>.jpg
test('schemes', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&az=140' });
  const ids = await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.money = 1e6;
    S.res.mat = 1e5;
    S.cells.push(
      { i: 1, j: 0, key: 'quarters', lvl: 3, job: null },
      { i: 0, j: 1, key: 'helipad', lvl: 3, job: null },
      { i: -1, j: 0, key: 'storage', lvl: 2, job: null },
      { i: 0, j: -1, key: 'defence', lvl: 2, job: null },
      { i: 1, j: 1, key: 'hangar', lvl: 2, job: null },
      { i: -1, j: 1, key: 'rig', lvl: 2, job: null }
    );
    for (const id in LOOKS.base) S.look.got.push('base.' + id);
    GAME.sync();
    __t.sim(5);
    return Object.keys(LOOKS.base);
  });
  fs.mkdirSync('test-results', { recursive: true });
  for (const id of ids) {
    await wp.run(id => {
      GAME.cmd('setLook', 'base', id);
      __t.sim(2);
    }, id);
    await wp.snap(`test-results/scheme-${id}.jpg`);
  }
});

// the flight routes: a helicopter under a gangway, and banked round its platform
for (const kind of ['bridges', 'orbit', 'skim'])
  test('route ' + kind, async ({ wp }) => {
    await wp.boot({ query: '?hour=13&az=140' });
    await wp.sim(0.3);
    await wp.run(kind => {
      const S = GAME.S,
        h = S.helis[0];
      for (const [i, j, key] of [
        [1, 0, 'quarters'],
        [0, 1, 'storage'],
        [1, 1, 'rig'],
        [-1, 0, 'workshop']
      ])
        S.cells.push({ i, j, key, lvl: 1, w: 0 });
      GAME.sync();
      HELIS.force = kind;
      S.ops.auto = false;
      S.res.fuel = 500;
      S.board = [{ id: S.ops.nextId++, kind: 'cash', min: 5, fuel: 5, chance: 1, reward: { money: 500 }, exp: 1e15 }];
      GAME.cmd('dispatch', h.id, S.board[0].id);
      CFG.zoom = 210;
      updateCamera();
    }, kind);
    let best = null;
    for (let k = 0; k < 160; k++) {
      await wp.sim(0.25);
      const s = await wp.run(() => {
        const V = HELIS.list[0];
        return { ph: V.ph, y: V.g.position.y, roll: Math.abs(V.g.rotation.x), t: V.t, Tm: V.Tm };
      });
      if (s.ph === 'depart' && (kind === 'bridges' ? s.y < 14.2 : kind === 'orbit' ? s.t > s.Tm * 0.55 : s.y < 14)) {
        best = s;
        break;
      }
      if (s.ph === 'away') break;
    }
    console.log('route', kind, JSON.stringify(best));
    await wp.snap(`test-results/route-${kind}.jpg`);
  });

// a helicopter under repair with its equipment round it
test('repair kit', async ({ wp }) => {
  await wp.boot({ query: '?hour=13&az=140' });
  await wp.sim(0.5);
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = false;
    h.st = 'repair';
    h.t = 300;
    CFG.zoom = 420;
    updateCamera();
  });
  await wp.sim(1);
  await wp.snap('test-results/repair-kit.jpg');
});

// a save as a QR code: the picture itself, for a real scanner to try
test('qr sample', async ({ wp }) => {
  await wp.boot({ we: false, query: '?hour=13' });
  await wp.sim(0.3);
  const r = await wp.run(async () => {
    const q = await SAVEIO.qr(),
      b = document.getElementById('qrbox');
    return {
      n: q.n,
      v: q.v,
      len: (await SAVEIO.short()).length,
      url: b.querySelector('canvas').toDataURL('image/png')
    };
  });
  console.log('qr', r.n, r.v, r.len);
  require('fs').writeFileSync('test-results/qr-sample.png', Buffer.from(r.url.split(',')[1], 'base64'));
  await wp.snap('test-results/qr-shown.jpg');
});

// the FLIGHTS card with several chains on offer and a rare contract
test('chains card', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&zoom=120&az=120' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    SIM.at(S, 0, 0).lvl = 3;
    S.stats.spent = 5e6;
    S.res.fuel = 900;
    for (let d = 0; d < 6; d++) for (let k = 0; k < 6; k++) SIM.enlist(S, d, 5);
    for (const id of ['rush', 'drift', 'flag', 'lift']) SIM.chain(S, id, true).at = 0;
    S.chains.flag.step = 2;
    S.chains.lift.step = 1;
    for (const id of ['hunt', 'names', 'haul']) SIM.chain(S, id, true).at = 1e15;
    S.saga.at = 1e15;
    let c = null;
    for (let n = 0; n < 4000 && !c; n++) {
      const o = SIM.offer(S);
      if (o.hot) c = o;
    }
    S.board = S.board.slice(0, 2);
    S.board.push(c);
    SIM.sagaOffer(S);
    GAME.sync();
    CFG.hudHide = 0;
    UI.open({ type: 'ops' }, 150, 400);
  });
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/chains-card.jpg');
});
// the submarine under for a raid, a prize boat on its round, the Viper up
test('chains raid', async ({ wp }) => {
  await wp.boot({ query: '?hour=16&zoom=95&az=100&raids=cosmetic' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.stats.spent = 4e6;
    SIM.at(S, 0, 0).lvl = 3;
    S.cells.push(
      { i: 1, j: 0, key: 'subpen', lvl: 3, job: null },
      { i: -1, j: 0, key: 'elevator', lvl: 2, job: null },
      { i: 0, j: -1, key: 'helipad', lvl: 3, job: null }
    );
    S.res.money = 1e6;
    S.res.mat = 1e4;
    SIM.chain(S, 'flag', true).step = 4;
    GAME.sync();
    GAME.cmd('buyHeli', 0, -1, 'attack');
    SIM.repelChance = () => 1;
    CFG.hudHide = 0;
    CFG.hud = 'none';
    applyHud();
    __t.sim(62);
    AUD.demo = 124;
  });
  await wp.sim(3);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/chains-calm.jpg');
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  await wp.sim(22);
  await wp.snap('test-results/chains-raid.jpg');
});

// in a raid the patrol boats leave their rounds for the raiders: four moments of one raid
test('guard chase', async ({ wp }) => {
  await wp.boot({ query: '?hour=14&az=140&demo=124&raids=cosmetic&hud=0' });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'boatyard', lvl: 3, job: null }, { i: 0, j: 1, key: 'storage', lvl: 1, job: null });
    GAME.sync();
  });
  fs.mkdirSync('test-results', { recursive: true });
  for (let k = 0; k < 400 && !(await wp.run(() => GUARDS.list.filter(u => u.free && u.tgt).length >= 2)); k++)
    await wp.sim(0.5);
  for (let n = 0; n < 4; n++) {
    await wp.sim(n ? 9 : 6);
    await wp.shot(`test-results/guard-chase-${n}.jpg`);
  }
});

// the journal: a chain under way, one flown out, the medals — on a wide screen and on a phone
test('ui journal', async ({ wp, page }) => {
  await wp.boot({ query: '?hour=13&az=130', we: false });
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    SIM.chain(S, 'rush', true).step = 3;
    S.saga.step = 3;
    SIM.chain(S, 'drift', true).step = 3;
    SIM.chain(S, 'flag', true).step = 2;
    SIM.chain(S, 'lift', true).step = 1;
    SIM.chain(S, 'haul', true).n = 4;
    SIM.chain(S, 'whale', true).step = 2;
    SIM.sagaDone(S, CHAINS.whale.legs[2], []);
    SIM.chain(S, 'unsung', true).step = 1;
    S.ops.flown = 130;
    S.stats.earned = 2.4e6;
    S.stats.played = 9 * 86400;
    S.raid.repelled = 12;
    for (let k = 0; k < 9; k++) S.cells.push({ i: 1 + k, j: 0, key: 'rig', lvl: 1, job: null });
    GAME.sync();
  });
  fs.mkdirSync('test-results', { recursive: true });
  const shots = async tag => {
    await wp.run(() => UI.open({ type: 'ops' }, 150, innerHeight - 120));
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-flights${tag}.jpg`);
    await wp.run(() => UI.open({ type: 'log', tab: 'quests' }, 150, innerHeight - 120));
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-list${tag}.jpg`);
    await wp.run(() => {
      UI.card.q = 'wreck';
      UI.draw();
    });
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-chain${tag}.jpg`);
    await wp.run(() => {
      UI.card.q = 'drift';
      UI.draw();
    });
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-done${tag}.jpg`);
    await wp.run(() => {
      UI.card.q = 'whale';
      UI.draw();
    });
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-whale${tag}.jpg`);
    await wp.run(() => {
      UI.card.q = 'unsung';
      UI.draw();
    });
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-unsung${tag}.jpg`);
    await wp.run(() => {
      UI.card.tab = 'medals';
      UI.card.q = null;
      UI.draw();
    });
    await wp.sim(0.3);
    await wp.snap(`test-results/ui-journal-medals${tag}.jpg`);
  };
  await shots('');
  await page.setViewportSize({ width: 390, height: 780 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  await wp.sim(0.5);
  await shots('-phone');
});

test('ui hello question', async ({ wp, page }) => {
  await wp.boot({ query: '?hour=13&az=130', hello: true });
  fs.mkdirSync('test-results', { recursive: true });
  const shots = async tag => {
    for (const k of ['ask', 'play', 'mid', 'watch']) {
      await wp.run(k => UI.helloShow(k), k);
      await wp.sim(0.3);
      await wp.snap(`test-results/ui-hello-${k}${tag}.jpg`);
    }
  };
  await shots('');
  await page.setViewportSize({ width: 390, height: 780 });
  await wp.run(() => {
    resize();
    UI.refresh();
    UI.awayPlace();
  });
  await wp.sim(0.5);
  await shots('-phone');
});

test('iron raid', async ({ wp }) => {
  await wp.boot({ query: '?hour=15&az=150&zoom=130' });
  await wp.run(() => {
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
    S.frame.home = true;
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
    RAID.plan.loss = null;
    RAID.pend = null;
  }); // the raid as it comes, and the machine's own raiders (RAID.spawnPrey)
  fs.mkdirSync('test-results', { recursive: true });
  let shot = 0,
    walked = false,
    wide = false;
  const close = () =>
    wp.run(() => {
      VIEW.k = 0.01;
      viewPlace();
      const p = IRON.g.position;
      CAM_TGT.set(p.x + 6, 24, p.z);
      updateCamera();
    });
  for (let n = 0; n < 2400 && shot < 4; n++) {
    if (shot > 0 || walked) await close();
    await wp.sim(0.1);
    const s = await wp.run(() => [IRON.mode, !!(IRON.hunt && IRON.hunt.leg), IRON.strike]);
    if (!wide && (await wp.run(() => RAID.prey().filter(e => e.st === 'orbit').length === 2))) {
      await wp.run(() => {
        VIEW.k = 0.4;
        viewPlace();
        const p = IRON.g.position;
        CAM_TGT.set(p.x, 20, p.z);
        updateCamera();
      });
      await wp.sim(0.05);
      await wp.snap('test-results/iron-prey-wide.jpg');
      wide = true;
    }
    if (!walked && s[1]) {
      await wp.sim(3);
      await wp.snap('test-results/iron-raid-walk.jpg');
      walked = true;
    }
    if (shot === 0 && s[2] >= 1.2) {
      await close();
      await wp.snap('test-results/iron-raid-windup.jpg');
      shot = 1;
    }
    if (shot === 1 && s[2] >= 1.85) {
      await wp.snap('test-results/iron-raid-blow.jpg');
      shot = 2;
    }
    if (shot === 2 && s[2] >= 2.6) {
      await wp.snap('test-results/iron-raid-after.jpg');
      shot = 4;
    }
  }
});

// Steam Workshop screenshots (the user, 2026-12-08): 1920×1080, with the interface — a small base grown for ten hours by the autopilot, then
// FLIGHTS over it by day, a raid at dusk, the journal at night. → test-results/workshop-*.jpg (copy the good ones to screenshots/)
const growBase = (hours, query) => async wp => {
  await wp.page.setViewportSize({ width: 1920, height: 1080 });
  await wp.boot({ query: query + '&auto=full&weather=clear' });
  await wp.run(hours => {
    const S = GAME.S;
    for (let k = 0; k < hours * 12; k++) SIM.tick(S, 300);
    GAME.sync();
    CFG.hudHide = 0;
    __t.sim(40);
  }, hours); // hours in the state alone: the scene follows at the end
};
test('workshop flights', async ({ wp }) => {
  await growBase(72, '?hour=15.5&az=140')(wp); // the one big base (the user: one may stay big, the rest small)
  await wp.run(() => {
    let k = 0;
    for (const h of GAME.S.helis) if (h.st === 'out' && k < 5) h.t = Math.min(h.t, 30 + 9 * k++);
  }); // a few on their way home, so some are in the air
  await wp.sim(52);
  await wp.page.click('#opsBtn');
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/workshop-flights.jpg');
});
test('workshop crew', async ({ wp }) => {
  await growBase(10, '?hour=11&az=210&zoom=150')(wp);
  await wp.sim(20);
  await wp.page.click('#crewBtn');
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/workshop-crew.jpg');
});
test('workshop raid', async ({ wp }) => {
  await growBase(10, '?hour=18.2&az=150&zoom=150&raids=cosmetic')(wp);
  await wp.run(() => {
    AUD.demo = 128;
    CFG.hudHide = 0;
  });
  await wp.sim(8);
  await wp.run(() => {
    if (RAID.phase !== 'wave') {
      RAID.cool = 0;
      RAID.wait = 0.1;
    }
  });
  for (let k = 0; k < 40 && (await wp.run(() => RAID.phase)) !== 'wave'; k++) await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  let best = -1e9;
  for (let k = 0; k < 90; k++) {
    await wp.sim(0.25);
    const n = await wp.run(
      () =>
        FX.tracers.live +
        RAID.missiles.length * 4 +
        RAID.alive().length * 3 +
        (HELIS.list.some(V => V.ph === 'cap') ? 30 : 0)
    );
    if (k > 20 && n > best) {
      best = n;
      await wp.run(() => UI.wake());
      await wp.snap('test-results/workshop-raid.jpg');
    }
  }
});
test('workshop journal', async ({ wp }) => {
  await growBase(10, '?hour=21.5&az=120&zoom=150')(wp);
  await wp.run(() => {
    const S = GAME.S;
    SIM.chain(S, 'jungle', true).step = 2;
    SIM.recruit(S, 'zmeyev', []);
    SIM.chain(S, 'rush', true).step = 3;
    SIM.chain(S, 'drift', true).step = 3;
    SIM.chain(S, 'shell', true).step = 2;
    SIM.chain(S, 'flag', true).step = 1;
    UI.open({ type: 'log', tab: 'quests' }, 150, innerHeight - 120);
    UI.card.q = 'shell';
    UI.draw();
  });
  await wp.sim(1);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.snap('test-results/workshop-journal.jpg');
});
