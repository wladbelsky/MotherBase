// The interface, driven with real clicks: the top bar, BUILD and its ghost sites, the cards
const { test, expect } = require('./support/harness');
/* where a cell's deck is on the screen */
const at = (wp, i, j, h = 0) => wp.run(([i, j, h]) => { const v = new V3(i * GRID, MAIN_Y + h, j * GRID).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, [i, j, h]);
const click = async (wp, i, j) => { const p = await at(wp, i, j); await wp.page.mouse.click(p.x, p.y); };
const tick = wp => wp.run(() => UI.refresh());

test('the top bar shows the stock, the rates and the platform count', async ({ wp }) => {
  await wp.boot();
  const bar = await wp.run(() => document.getElementById('bar').innerText.replace(/\s+/g, ' '));
  expect(bar).toContain('FUNDS $300'); expect(bar).toContain('+10/min'); expect(bar).toContain('MATERIALS 40'); expect(bar).toContain('PLATFORMS 1 / 6');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
  await wp.sim(420);
  expect(await wp.run(() => document.getElementById('bar').innerText), 'the well earns').not.toContain('$300');
});

test('BUILD shows ghost sites; a site opens the list of modules; a click on one starts the build', async ({ wp }) => {
  await wp.boot();
  await wp.page.click('#buildBtn');
  expect(await wp.run(() => ({ mode: UI.mode, ghosts: UI.ghosts.length, hint: document.getElementById('hint').textContent }))).toEqual({ mode: 'build', ghosts: 4, hint: 'Pick a site' });
  await wp.run(() => __t.render());
  await click(wp, 1, 0);
  let card = await wp.run(() => ({ shown: !document.getElementById('card').hidden, rows: [...document.querySelectorAll('#card .row')].map(r => [r.querySelector('b').textContent, r.disabled, r.className.replace('row', '').trim()]) }));
  expect(card.shown).toBe(true);
  expect(card.rows.length, 'every module but Command').toBe(10);
  expect(card.rows.find(r => r[0] === 'Drilling rig')).toEqual(['Drilling rig', true, 'poor']);
  expect(card.rows.find(r => r[0] === 'Refinery')).toEqual(['Refinery', true, 'locked']);
  expect(await wp.run(() => document.querySelector('#card .row.locked .what').textContent)).toContain('Needs');
  // with the money for it the row comes alive and a click builds
  await wp.run(() => { GAME.S.res.money = 5000; GAME.S.res.mat = 500; }); await tick(wp);
  expect(await wp.run(() => document.querySelector('#card .row[data-key="rig"]').disabled)).toBe(false);
  await wp.page.click('#card .row[data-key="rig"]');
  expect(await wp.run(() => ({ mode: UI.mode, ghosts: UI.ghosts.length, card: document.getElementById('card').hidden, cell: SIM.at(GAME.S, 1, 0).key, n: PLATFORMS.length, money: GAME.S.res.money })))
    .toEqual({ mode: null, ghosts: 0, card: true, cell: 'rig', n: 2, money: 4500 });
  // a click on the site under construction: its progress
  await click(wp, 1, 0);
  expect(await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '))).toMatch(/DRILLING RIG under construction .*Building — stage 1 of \d+/);
  await wp.page.click('#card [data-act="close"]');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
});

test('a platform\'s card: what it gives, the upgrade with its price or what it still needs; the market', async ({ wp }) => {
  await wp.boot();
  await click(wp, 0, 0);
  let txt = await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  expect(txt).toContain('COMMAND level 1'); expect(txt).toContain('+10 oil / min'); expect(txt).toContain('up to 6 platforms'); expect(txt).toContain('LEVEL 2'); expect(txt).toContain('Needs 4 platforms standing');
  expect(await wp.run(() => document.querySelector('#card .act').disabled)).toBe(true);
  // a rig built at once, then upgraded from its card
  await wp.run(() => { GAME.S.res.money = 1e5; GAME.S.res.mat = 1e4; const r = GAME.build(1, 0, 'rig'); __t.sim(r.time + 2); UI.close(); __t.render(); });
  await click(wp, 1, 0);
  expect(await wp.run(() => document.querySelector('#card .act').disabled)).toBe(false);
  await wp.page.click('#card .act');
  txt = await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  expect(txt).toContain('Upgrading to level 2');
  expect(await wp.run(() => SIM.at(GAME.S, 1, 0).job.to)).toBe(2);
  // a click on the open sea closes the card
  await wp.page.mouse.click(30, 300);
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
  // the market: materials for money, as far as the store has room
  await wp.run(() => { GAME.S.res.mat = 20; UI.refresh(); });
  await wp.page.click('#bar [data-res="mat"]');
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('MATERIALS');
  await wp.page.click('#card [data-act="buy"][data-n="50"]');
  expect(await wp.run(() => GAME.S.res.mat)).toBe(70);
  await wp.page.click('#card [data-act="buy"]:last-child');
  expect(await wp.run(() => GAME.S.res.mat), 'MAX fills the store').toBe(150);
});

test('the interface fades away while the mouse is still and comes back when it moves; ?hud=0 has none', async ({ wp }) => {
  await wp.boot();
  await wp.sim(16);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away'))).toBe(true);
  await wp.page.mouse.move(200, 200);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away'))).toBe(false);
  await wp.page.click('#buildBtn'); await wp.sim(30);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away')), 'not while BUILD is on').toBe(false);
  await wp.boot({ query: '?hud=0' });
  expect(await wp.run(() => ({ hidden: document.getElementById('hud').hidden, on: UI.on, game: GAME.on }))).toEqual({ hidden: true, on: false, game: true });
});
