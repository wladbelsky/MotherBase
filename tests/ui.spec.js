// The interface, driven with real clicks: the top bar, BUILD and its ghost sites, the cards
const { test, expect } = require('./support/harness');
/* where a cell's deck is on the screen */
const at = (wp, i, j, h = 0) =>
  wp.run(
    ([i, j, h]) => {
      const v = new V3(i * GRID, MAIN_Y + h, j * GRID).project(camera);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    },
    [i, j, h]
  );
const click = async (wp, i, j) => {
  const p = await at(wp, i, j);
  await wp.page.mouse.click(p.x, p.y);
};
const tick = wp => wp.run(() => UI.refresh());

test('a new base is welcomed once: said again after a reload unread, gone for good on a click, back after a reset; a save brought in is not greeted', async ({
  wp,
  page
}) => {
  await wp.boot({ hello: true });
  const box = () =>
    wp.run(() => {
      const a = document.getElementById('away');
      return {
        on: !a.hidden,
        txt: a.hidden ? '' : a.innerText.replace(/\s+/g, ' '),
        w: a.getBoundingClientRect().width,
        right: a.getBoundingClientRect().right,
        left: a.getBoundingClientRect().left
      };
    });
  await page.click('#away [data-hello="mid"]');
  await page.click('#away [data-hello="done"]'); // Wallpaper Engine's question first (its own test below)
  let b = await box();
  expect(b.on).toBe(true);
  expect(b.txt).toMatch(/^WELCOME ABOARD a new base/);
  for (const w of ['BUILD', 'FLIGHTS', 'CREW', 'RAIDS', 'up to 8 hours']) expect(b.txt).toContain(w);
  expect(b.left).toBeGreaterThanOrEqual(0);
  expect(b.right).toBeLessThanOrEqual(1280);
  expect(
    await wp.run(
      () =>
        document.getElementById('away').getBoundingClientRect().top -
        document.getElementById('bar').getBoundingClientRect().bottom
    ),
    'under the bar'
  ).toBeGreaterThanOrEqual(4);
  await wp.run(() => GAME.save(Date.now(), true));
  await wp.reload();
  await wp.sim(0.2);
  expect((await box()).on, 'not read yet: said again').toBe(true);
  await page.mouse.move(300, 500);
  await wp.sim(60);
  expect((await box()).on, 'it stays long enough to be read').toBe(true);
  await page.click('#away');
  expect((await box()).on).toBe(false);
  await wp.run(() => GAME.save(Date.now(), true));
  await wp.reload();
  await wp.sim(0.2);
  expect((await box()).on, 'read: never again for this base').toBe(false);
  await wp.run(() => {
    UI.askReset();
  });
  await page.click('#ask [data-a="y"]');
  b = await box();
  expect(b.on, 'a base begun again').toBe(true);
  expect(b.txt).toContain('WELCOME ABOARD');
  // a save from elsewhere taken over a fresh base: no welcome for it
  await wp.run(() => {
    const S = JSON.parse(JSON.stringify(GAME.S));
    S.created -= 86400000;
    S.res.money = 4242;
    GAME.importCode(SAVE.exportCode(S));
  });
  expect(await wp.run(() => GAME.S.res.money)).toBe(4242);
  expect((await box()).on).toBe(false);
  expect(await wp.run(() => GAME.greeting())).toBe(false);
});

test('the top bar shows the stock, the rates and the platform count', async ({ wp }) => {
  await wp.boot();
  const bar = await wp.run(() => document.getElementById('bar').innerText.replace(/\s+/g, ' '));
  expect(bar).toContain('FUNDS $300');
  expect(bar).toContain('+6/min');
  /* 10 drawn, 4 to the command platform's own refinery */ expect(bar).toContain('MATERIALS 40');
  expect(bar).toContain('PLATFORMS 1 / 8');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
  await wp.sim(420);
  expect(await wp.run(() => document.getElementById('bar').innerText), 'the well earns').not.toContain('$300');
});

test('BUILD shows ghost sites; a site opens the list of modules; a click on one starts the build', async ({ wp }) => {
  await wp.boot();
  await wp.page.click('#buildBtn');
  expect(
    await wp.run(() => ({ mode: UI.mode, ghosts: UI.ghosts.length, hint: document.getElementById('hint').textContent }))
  ).toEqual({ mode: 'build', ghosts: 4, hint: 'Pick a site' });
  await wp.run(() => __t.render());
  await click(wp, 1, 0);
  let card = await wp.run(() => ({
    shown: !document.getElementById('card').hidden,
    rows: [...document.querySelectorAll('#card .row')].map(r => [
      r.querySelector('b').textContent,
      r.disabled,
      r.className.replace('row', '').trim()
    ])
  }));
  expect(card.shown).toBe(true);
  expect(card.rows.length, 'every module but Command and the two kept secret').toBe(14);
  expect(card.rows.some(r => /Iron Frame|Lighthouse/.test(r[0]))).toBe(false);
  expect(card.rows.find(r => r[0] === 'Drilling rig')).toEqual(['Drilling rig', true, 'poor']);
  expect(card.rows.find(r => r[0] === 'Refinery')).toEqual(['Refinery', true, 'locked']);
  expect(await wp.run(() => document.querySelector('#card .row.locked .what').textContent)).toContain('Needs');
  // with the money for it the row comes alive and a click builds
  await wp.run(() => {
    GAME.S.res.money = 5000;
    GAME.S.res.mat = 500;
  });
  await tick(wp);
  expect(await wp.run(() => document.querySelector('#card .row[data-key="rig"]').disabled)).toBe(false);
  await wp.page.click('#card .row[data-key="rig"]');
  expect(
    await wp.run(() => ({
      mode: UI.mode,
      ghosts: UI.ghosts.length,
      card: document.getElementById('card').hidden,
      cell: SIM.at(GAME.S, 1, 0).key,
      n: PLATFORMS.length,
      money: GAME.S.res.money
    }))
  ).toEqual({ mode: null, ghosts: 0, card: true, cell: 'rig', n: 2, money: 4500 });
  // a click on the site under construction: its progress
  await click(wp, 1, 0);
  expect(await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '))).toMatch(
    /DRILLING RIG under construction .*Building — stage 1 of \d+/
  );
  await wp.page.click('#card [data-act="close"]');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
});

test("a platform's card: what it gives, the upgrade with its price or what it still needs; the market", async ({
  wp
}) => {
  await wp.boot();
  await click(wp, 0, 0);
  let txt = await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  expect(txt).toContain('COMMAND level 1');
  expect(txt).toContain('+10 oil / min');
  expect(txt).toContain('up to 8 platforms');
  expect(txt).toContain('LEVEL 2');
  expect(txt).toContain('Needs 6 platforms built');
  expect(await wp.run(() => document.querySelector('#card .act').disabled)).toBe(true);
  // a rig built at once, then upgraded from its card
  await wp.run(() => {
    GAME.S.res.money = 1e5;
    GAME.S.res.mat = 1e4;
    const r = GAME.build(1, 0, 'rig');
    __t.sim(r.time + 2);
    UI.close();
    __t.render();
  });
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
  await wp.run(() => {
    GAME.S.res.mat = 20;
    UI.refresh();
  });
  await wp.page.click('#bar [data-res="mat"]');
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('MATERIALS');
  await wp.page.click('#card [data-act="buy"][data-n="50"]');
  expect(await wp.run(() => GAME.S.res.mat)).toBe(70);
  await wp.page.click('#card [data-act="buy"]:last-child');
  expect(await wp.run(() => GAME.S.res.mat), 'MAX fills the store').toBe(150);
});

test('the interface fades away while the mouse is still and comes back when it moves; ?hud=0 has none', async ({
  wp
}) => {
  await wp.boot();
  await wp.sim(16);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away'))).toBe(true);
  await wp.page.mouse.move(200, 200);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away'))).toBe(false);
  await wp.page.click('#buildBtn');
  await wp.sim(30);
  expect(await wp.run(() => document.getElementById('hud').classList.contains('away')), 'not while BUILD is on').toBe(
    false
  );
  await wp.boot({ query: '?hud=0' });
  expect(await wp.run(() => ({ hidden: document.getElementById('hud').hidden, on: UI.on, game: GAME.on }))).toEqual({
    hidden: true,
    on: false,
    game: true
  });
});

test('in a browser (not Wallpaper Engine) nothing fades and nothing dims', async ({ wp }) => {
  await wp.boot({ we: false });
  await wp.page.mouse.move(640, 300);
  await wp.sim(40);
  expect(
    await wp.run(() => [
      CFG.we,
      document.getElementById('hud').classList.contains('away'),
      document.getElementById('btns').classList.contains('dim'),
      document.getElementById('view').classList.contains('dim')
    ])
  ).toEqual([false, false, false, false]);
});

test('the bottom buttons go 70 % clear when left alone and come back under the pointer', async ({ wp }) => {
  await wp.boot();
  await wp.page.mouse.move(640, 300);
  await wp.run(() => {
    CFG.hudHide = 0;
  });
  const dim = () => wp.run(() => ['btns', 'view'].map(id => document.getElementById(id).classList.contains('dim')));
  await wp.sim(15);
  expect(await dim()).toEqual([false, false]);
  await wp.sim(6);
  expect(await dim()).toEqual([true, true]);
  expect(
    await wp.run(() => {
      const e = document.getElementById('btns');
      e.style.transition = 'none';
      return getComputedStyle(e).opacity;
    })
  ).toBe('0.3');
  await wp.page.hover('#crewBtn');
  expect(await wp.run(() => getComputedStyle(document.getElementById('btns')).opacity)).toBe('1');
  await wp.sim(0.2);
  expect(await dim()).toEqual([false, true]);
  await wp.page.mouse.move(640, 300);
  await wp.sim(25);
  expect(await dim()).toEqual([true, true]);
  await wp.run(() => UI.open({ type: 'ops' }, 150, 400));
  expect(await dim(), 'at once, before any frame').toEqual([false, false]);
  await wp.sim(30);
  expect(await dim(), 'a card open keeps them').toEqual([false, false]);
});

test('the interface property: full, the radio feed only, none; "Reset progress" asks on the wallpaper and only when it is switched on', async ({
  wp
}) => {
  await wp.boot();
  const prop = p => wp.run(p => wallpaperPropertyListener.applyUserProperties(p), p),
    shown = sel =>
      wp.run(sel => {
        const e = document.querySelector(sel);
        return !!e && getComputedStyle(e).display !== 'none' && !e.hidden;
      }, sel);
  expect([await shown('#bar'), await shown('#btns'), await shown('#radio')]).toEqual([true, true, true]);
  await prop({ interface: { value: 'radio' } });
  expect([await shown('#bar'), await shown('#btns'), await shown('#radio')]).toEqual([false, false, true]);
  await prop({ interface: { value: 'none' } });
  expect([await shown('#bar'), await shown('#radio')]).toEqual([false, false]);
  // a box found ticked at the start asks nothing; neither does switching it off
  await prop({ resetprogress: { value: true } });
  expect(await shown('#ask')).toBe(false);
  await prop({ resetprogress: { value: true } });
  expect(await shown('#ask')).toBe(false);
  await prop({ resetprogress: { value: false } });
  expect(await shown('#ask')).toBe(false);
  await wp.run(() => {
    GAME.S.res.money = 12345;
    GAME.S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, job: null });
    GAME.sync();
  });
  await prop({ resetprogress: { value: true } });
  expect(await shown('#ask'), 'shown even with the interface off').toBe(true);
  await wp.page.click('#ask [data-a="n"]');
  expect(await shown('#ask')).toBe(false);
  expect(await wp.run(() => GAME.S.cells.length)).toBe(2);
  await prop({ resetprogress: { value: false } });
  await prop({ resetprogress: { value: true } });
  await prop({ interface: { value: 'full' } });
  await wp.page.click('#ask [data-a="y"]');
  await wp.sim(0.2);
  expect(
    await wp.run(() => [
      GAME.S.cells.length,
      GAME.S.res.money,
      PLATFORMS.length,
      JSON.stringify(SAVE.snapshots()).includes('reset')
    ])
  ).toEqual([1, 300, 1, true]);
});

test('CREW: the departments, the roster a page at a time, a department picked, a person opened; the radio reads events out', async ({
  wp
}) => {
  await wp.boot();
  await wp.page.click('#crewBtn');
  let c = await wp.run(() => ({
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' '),
    depts: document.querySelectorAll('#card .row[data-act="dept"]').length,
    men: document.querySelectorAll('#card .row.man').length,
    on: document.getElementById('crewBtn').classList.contains('on')
  }));
  expect(c.txt).toContain('PERSONNEL 4 / 6');
  expect(c.txt).toContain('Aviation');
  expect(c.txt).toContain('ROSTER — ALL');
  expect(c.txt).toContain('1 / 1');
  expect([c.depts, c.men, c.on]).toEqual([6, 4, true]);
  const names = await wp.run(() => GAME.S.staff.map(p => SIM.person(p).name));
  for (const n of names) expect(c.txt).toContain(n);
  // a department filters the roster; a click on a person opens a line about them
  await wp.page.click('#card .row[data-d="1"]');
  c = await wp.run(() => ({
    men: document.querySelectorAll('#card .row.man').length,
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' ')
  }));
  expect(c.men).toBe(1);
  expect(c.txt).toContain('ROSTER — AVIATION');
  expect(c.txt).toContain(names[1]);
  await wp.page.click('#card .row.man');
  expect(await wp.run(() => document.querySelector('#card .more').textContent)).toMatch(
    /^Operator · Aviation · on (duty|a contract) · joined 21 Jun 2026$/
  );
  // DISMISS beside the record: asked once more, then the person is gone and the department has one fewer; not somebody out on a contract
  const gone = await wp.run(() => {
      const p = SIM.enlist(GAME.S, 1, 1);
      UI.draw();
      return p.id;
    }),
    n0 = await wp.run(() => GAME.S.staff.length); // somebody new, on duty for certain
  await wp.page.click(`#card .row.man[data-id="${gone}"]`);
  expect(
    await wp.run(() => [
      +document.querySelector('#card .who .mini').dataset.id,
      document.querySelector('#card .who .mini').disabled
    ])
  ).toEqual([gone, false]);
  await wp.page.click('#card .who .mini');
  expect(await wp.run(() => document.getElementById('ask').innerText)).toMatch(/^DISMISS /);
  expect(await wp.run(() => GAME.S.staff.length), 'not before the yes').toBe(n0);
  await wp.page.click('#ask [data-a="y"]');
  expect(
    await wp.run(
      id => [
        GAME.S.staff.length,
        GAME.S.people.n,
        GAME.S.staff.some(p => p.id === id),
        !!document.querySelector('#card .who .more')
      ],
      gone
    )
  ).toEqual([n0 - 1, n0 - 1, false, false]);
  expect(
    await wp.run(() => {
      const S = GAME.S,
        h = S.helis[0],
        p = S.staff[0];
      const was = [h.st, h.crew];
      h.st = 'out';
      h.crew = [p.id];
      const r = SIM.dismiss(S, p.id);
      h.st = was[0];
      h.crew = was[1];
      return [r.ok, r.why, SIM.dismiss(S, 1e9).why];
    })
  ).toEqual([false, 'busy', 'unknown']);
  await wp.page.click('#card .row[data-d="1"]');
  // forty people: pages, and the card stays above its button
  await wp.run(() => {
    for (let k = 0; k < 40; k++) SIM.enlist(GAME.S);
    UI.refresh();
  });
  c = await wp.run(() => {
    const r = document.getElementById('card').getBoundingClientRect(),
      b = document.getElementById('crewBtn').getBoundingClientRect();
    return {
      pg: document.querySelector('#card .pg').textContent,
      men: document.querySelectorAll('#card .row.man').length,
      top: r.top,
      gap: b.top - r.bottom
    };
  });
  expect(c.men).toBeGreaterThanOrEqual(5);
  expect(c.pg).toBe('1 / ' + Math.ceil(44 / c.men));
  expect(c.top).toBeGreaterThanOrEqual(40);
  expect(c.gap).toBeGreaterThan(0);
  await wp.page.click('#card [data-act="page"][data-p="1"]');
  expect(await wp.run(() => document.querySelector('#card .pg').textContent)).toMatch(/^2 \//);
  // a person opened: the record comes up under the list; the page, its rows and the card's height stay as they were
  const look = () =>
    wp.run(() => ({
      pg: document.querySelector('#card .pg').textContent,
      ids: [...document.querySelectorAll('#card .row.man')].map(b => b.dataset.id).join(),
      h: Math.round(document.getElementById('card').getBoundingClientRect().height),
      sel: (document.querySelector('#card .row.man.sel') || { dataset: {} }).dataset.id || null,
      more: !!document.querySelector('#card .who .more')
    }));
  const b0 = await look();
  expect(b0.more, 'another page: nobody picked').toBe(false);
  await wp.page.click('#card .row.man:nth-of-type(3)');
  const b1 = await look();
  expect(b1.more).toBe(true);
  expect(b1.sel).toBe(b0.ids.split(',')[2]);
  expect([b1.pg, b1.ids, b1.h]).toEqual([b0.pg, b0.ids, b0.h]);
  await wp.page.click('#bar [data-res="crew"]');
  await wp.page.click('#crewBtn');
  expect(await wp.run(() => document.getElementById('card').hidden)).toBe(true);
  // the radio: the first flight is read out with its pilot's callsign, and stays while the rest fades
  await wp.sim(8);
  const call = await wp.run(() => SIM.person(SIM.who(GAME.S, GAME.events.find(e => e.type === 'launch').crew[0])).call);
  const radio = await wp.run(() => document.getElementById('radio').innerText);
  expect(radio).toContain(call + ' takes off in the Blackhawk');
  await wp.sim(20);
  expect(
    await wp.run(() => [
      document.getElementById('hud').classList.contains('away'),
      getComputedStyle(document.getElementById('radio')).opacity,
      document.querySelectorAll('#radio div').length
    ])
  ).toEqual([true, '1', 0]);
  await wp.run(() => {
    GAME.note([
      { type: 'dept', d: 2, lvl: 4 },
      { type: 'hired', ids: [1] },
      { type: 'built', key: 'rig' }
    ]);
  });
  await wp.sim(6);
  const lines = await wp.run(() =>
    [...document.querySelectorAll('#radio div')].map(d => d.textContent.replace(/^\d\d:\d\d/, ''))
  );
  expect(lines[0], 'a level gained names the contracts it opens').toBe(
    'Engineering is now level 4. New contracts: Tower section lift.'
  );
  expect(lines[1]).toMatch(/^Welcome aboard: .+ “.+” — Extraction\.$/);
  expect(lines[2]).toBe('Drilling rig is built.');
});

test('back after hours: "while you were away" sums it up and the radio says welcome; the command card holds the autopilot', async ({
  wp
}) => {
  await wp.boot();
  await wp.page.setViewportSize({ width: 1280, height: 1100 });
  await wp.run(() => resize()); // tall enough for the command platform's whole card on one page
  expect(await wp.run(() => document.getElementById('away').hidden), 'nothing to say on a first start').toBe(true);
  await wp.run(() => {
    GAME.S.res.money = 1e5;
    GAME.S.res.mat = 1e4;
    GAME.build(1, 0, 'rig');
    GAME.build(0, 1, 'quarters');
  });
  await wp.sim(8);
  await wp.page.clock.setFixedTime(new Date('2026-06-21T22:30:00Z')); // ten and a half hours later
  await wp.reload();
  const a = await wp.run(() => ({
    hidden: document.getElementById('away').hidden,
    txt: document.getElementById('away').innerText.replace(/\s+/g, ' '),
    credited: GAME.away.credited
  }));
  expect(a.hidden).toBe(false);
  expect(a.credited).toBe(8 * 3600);
  expect(a.txt).toContain('WHILE YOU WERE AWAY 10h 30m');
  expect(a.txt).toMatch(/\+\$[\d.]+k earned/);
  expect(a.txt).toContain('2 jobs finished — 2 new platforms');
  expect(a.txt).toContain('1 helicopter returned');
  expect(a.txt).toContain('Only the first 8h 00m counted — a Comms platform raises this limit.');
  await wp.sim(60);
  expect(
    await wp.run(() => [
      document.getElementById('away').hidden,
      document.getElementById('hud').classList.contains('away'),
      getComputedStyle(document.getElementById('away')).opacity
    ]),
    'it waits for somebody to be there'
  ).toEqual([false, true, '1']);
  expect(await wp.run(() => RADIO.lines.concat(RADIO.q.map(s => ({ s }))).length), 'said once on the radio').toBe(0);
  await wp.page.mouse.move(300, 300);
  await wp.sim(41);
  expect(await wp.run(() => document.getElementById('away').hidden)).toBe(true);
  // a short absence is not worth a summary
  await wp.page.clock.setFixedTime(new Date('2026-06-21T22:30:40Z'));
  await wp.reload();
  expect(await wp.run(() => document.getElementById('away').hidden)).toBe(true);
  // the autopilot on the command platform's card
  const p = await at(wp, 0, 0);
  await wp.page.mouse.click(p.x, p.y);
  let txt = await wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  expect(txt).toContain('AUTOPILOT ASSIST BALANCED');
  expect(txt).toContain('you choose what to build');
  expect(await wp.run(() => document.querySelector('#card [data-act="doc"]').disabled)).toBe(true);
  await wp.page.click('#card [data-act="pilot"]');
  expect(await wp.run(() => [GAME.S.auto.mode, document.querySelector('#card [data-act="doc"]').disabled])).toEqual([
    'full',
    false
  ]);
  await wp.page.click('#card [data-act="doc"]');
  expect(await wp.run(() => GAME.S.auto.doc)).toBe('economy');
  await wp.page.click('#card [data-act="pilot"]');
  expect(await wp.run(() => [GAME.S.auto.mode, GAME.S.ops.auto])).toEqual(['off', false]);
});

test('the view: a drag pans within the base, + and − zoom, ◎ comes home; a big base no longer shrinks to a dot; a drag is not a click', async ({
  wp
}) => {
  await wp.boot();
  const tgt = () =>
    wp.run(() => [Math.round(CAM_TGT.x), Math.round(CAM_TGT.z), Math.round(ENV.viewH), +VIEW.k.toFixed(2)]);
  expect(await tgt()).toEqual([0, 0, 125, 1]);
  const drag = async (x0, y0, x1, y1) => {
    await wp.page.mouse.move(x0, y0);
    await wp.page.mouse.down();
    await wp.page.mouse.move(x1, y1, { steps: 6 });
    await wp.page.mouse.up();
  };
  const shown = () =>
    wp.run(() => [
      getComputedStyle(document.querySelector('#view .pan')).display,
      document.body.classList.contains('roam')
    ]);
  // a base that fits the frame stays put: no drag, no arrows
  await drag(640, 300, 340, 420);
  expect(await tgt()).toEqual([0, 0, 125, 1]);
  expect(await shown()).toEqual(['none', false]);
  expect(await wp.run(() => [document.getElementById('card').hidden, UI.drag]), 'the drag opened no card').toEqual([
    true,
    null
  ]);
  // a click still opens the platform's card
  const p = await at(wp, 0, 0);
  await wp.page.mouse.click(p.x, p.y);
  expect(await wp.run(() => document.getElementById('card').innerText)).toContain('COMMAND');
  await wp.page.click('#card [data-act="close"]');
  // zoomed in, the platform is wider than the frame: now it pans, within its extent and a margin
  await wp.page.click('#view [data-v="in"]');
  let t = await tgt();
  expect(t[2], 'the zoom glides: nothing at the click itself').toBe(125);
  await wp.sim(0.2);
  const zmid = (await tgt())[2];
  expect(zmid).toBeLessThan(120);
  expect(zmid, 'on its way').toBeGreaterThan(102);
  await wp.sim(2);
  t = await tgt();
  expect(t[2]).toBe(100);
  expect(await shown()).toEqual(['block', true]);
  await drag(640, 300, 340, 420);
  t = await tgt();
  expect(Math.hypot(t[0], t[1])).toBeGreaterThan(30);
  expect(Math.abs(t[0])).toBeLessThanOrEqual(50);
  expect(Math.abs(t[1])).toBeLessThanOrEqual(50);
  expect(JSON.parse(await wp.run(() => localStorage.getItem('mb.view'))).px).toBe(t[0]);
  // the sun, its shadows and the water come along
  expect(
    await wp.run(() => [
      Math.round(sunLight.target.position.x - CAM_TGT.x),
      Math.abs(water.position.x - CAM_TGT.x) <= 4,
      waterUniforms.uOff.value.x === water.position.x
    ])
  ).toEqual([0, true, true]);
  await wp.page.click('#view [data-v="in"]');
  await wp.page.click('#view [data-v="in"]');
  await wp.sim(2.5);
  expect((await tgt())[2], 'no closer than this').toBe(90);
  await wp.page.click('#view [data-v="home"]');
  expect(await tgt()).toEqual([0, 0, 125, 1]);
  expect(await shown()).toEqual(['none', false]);
  await wp.page.click('#view [data-v="out"]');
  await wp.sim(2);
  expect((await tgt())[2], 'a small base: nothing wider than itself').toBe(125);
  // a wide base: the frame stops at VIEW_FIT, the rest is reached by panning or zooming out
  await wp.run(() => {
    for (let i = 1; i <= 9; i++)
      GAME.S.cells.push({ i, j: 0, key: 'rig', lvl: 1, job: null }, { i: -i, j: 0, key: 'storage', lvl: 1, job: null });
    GAME.sync();
    __t.render();
  });
  t = await tgt();
  expect(t[2]).toBe(400);
  expect(await wp.run(() => Math.round(BOUNDS.viewH))).toBeGreaterThan(900);
  await wp.run(() => UI.refresh());
  expect(await shown()).toEqual(['block', true]);
  // the arrows: a third of the frame a click, the way they point on the screen
  const scr = () =>
    wp.run(() => {
      const v = new V3(0, 22, 0).project(camera);
      return [Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)];
    });
  const s0 = await scr();
  await wp.page.click('#view [data-v="r"]');
  const mid = await scr();
  await wp.sim(0.15);
  const part = await scr();
  await wp.sim(2);
  const s1 = await scr();
  await wp.page.click('#view [data-v="u"]');
  await wp.sim(2);
  const s2 = await scr();
  expect(mid[0], 'it glides: nothing at the click itself').toBe(s0[0]);
  expect(s0[0] - part[0], 'part of the way a moment later').toBeGreaterThan(20);
  expect(part[0] - s1[0]).toBeGreaterThan(20);
  expect(s0[0] - s1[0], 'the view went right: the base slid left').toBeGreaterThan(200);
  expect(s2[1] - s1[1], 'the view went up').toBeGreaterThan(40);
  const s3 = await scr();
  await wp.page.click('#view [data-v="l"]');
  await wp.sim(2);
  expect((await scr())[0] - s3[0], 'and back left').toBeGreaterThan(200);
  for (let k = 0; k < 6; k++) await wp.page.click('#view [data-v="out"]');
  await wp.sim(3);
  expect((await tgt())[2]).toBe(760);
  await wp.page.click('#view [data-v="home"]');
  for (let k = 0; k < 8; k++) {
    await wp.page.mouse.move(900, 360);
    await wp.page.mouse.down();
    await wp.page.mouse.move(200, 360, { steps: 4 });
    await wp.page.mouse.up();
  }
  t = await tgt();
  expect(Math.hypot(t[0], t[1]), 'out to the far end of the base').toBeGreaterThan(500);
  expect(Math.abs(t[0])).toBeLessThanOrEqual(9 * 76 + 200);
  const s = await wp.run(() => __t.stats());
  expect(s.spread, 'water and platforms out there too').toBeGreaterThan(40);
  await wp.reload();
  expect((await tgt()).slice(0, 2), 'the view is kept').toEqual(t.slice(0, 2));
});

test("a helipad's card: its helicopters and what can be bought for a free bay; a click buys one", async ({ wp }) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.money = 4000;
    S.res.mat = 500;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 1, job: null });
    GAME.sync();
    UI.refresh();
    __t.render();
  });
  expect(await wp.run(() => document.getElementById('bar').innerText.replace(/\s+/g, ' '))).toContain(
    'FLEET 1 / 1 ready · 1 free'
  );
  await click(wp, 1, 0);
  let c = await wp.run(() => ({
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' '),
    rows: [...document.querySelectorAll('#card [data-act="heli"]')].map(b => [
      b.dataset.type,
      b.disabled,
      b.className.replace('row', '').trim()
    ])
  }));
  expect(c.txt).toContain('holds 1 helicopter');
  expect(c.txt).toContain('HELICOPTERS 0 / 1');
  expect(c.txt).toContain('needs this platform at level 2');
  expect(c.rows).toEqual([
    ['light', false, ''],
    ['medium', false, ''],
    ['heavy', true, 'locked'],
    ['attack', true, 'locked']
  ]);
  await wp.page.click('#card [data-act="heli"][data-type="medium"]');
  c = await wp.run(() => ({
    helis: GAME.S.helis.map(h => [h.type, h.st, h.i]),
    money: GAME.S.res.money,
    txt: document.getElementById('card').innerText.replace(/\s+/g, ' '),
    rows: [...document.querySelectorAll('#card [data-act="heli"]')].every(b => b.disabled)
  }));
  expect(c.helis).toEqual([
    ['light', 'ready', 0],
    ['medium', 'service', 1]
  ]);
  expect(c.money).toBe(1000);
  expect(c.txt).toContain('HELICOPTERS 1 / 1');
  expect(c.txt).toContain('Puma medium · being prepared');
  expect(c.txt).toContain('no free bay — upgrade');
  expect(c.rows).toBe(true);
  await wp.sim(62);
  expect(
    await wp.run(() => [
      GAME.S.helis[1].st,
      HELIS.list.length,
      HELIS.list[1].g.visible,
      RADIO.q.concat(RADIO.lines.map(l => l.s)).some(s => /A new Puma joins the fleet/.test(s)) ||
        GAME.events.some(e => e.type === 'bought')
    ])
  ).toEqual(['ready', 2, true, true]);
  // selling asks once more
  await click(wp, 1, 0);
  expect(await wp.run(() => document.querySelector('#card [data-act="sell"]').textContent)).toBe('SELL $1500');
  await wp.page.click('#card [data-act="sell"]');
  expect(
    await wp.run(() => [document.querySelector('#card [data-act="sell"]').textContent, GAME.S.helis.length])
  ).toEqual(['SURE? $1500', 2]);
  await wp.page.click('#card [data-act="sell"]');
  expect(
    await wp.run(() => [
      GAME.S.helis.length,
      GAME.S.res.money,
      document.getElementById('card').innerText.replace(/\s+/g, ' ').includes('HELICOPTERS 0 / 1'),
      HELIS.list.length
    ])
  ).toEqual([1, 2500, true, 2]);
  await wp.sim(0.2);
  expect(await wp.run(() => HELIS.list.length), 'its model is gone').toBe(1);
  // the command platform's own is listed, nothing to buy there
  await click(wp, 0, 0);
  expect(
    await wp.run(() => [
      document.getElementById('card').innerText.replace(/\s+/g, ' ').includes('HELICOPTERS 1 / 1 Blackhawk light'),
      document.querySelectorAll('#card [data-act="heli"]').length,
      document.querySelectorAll('#card [data-act="sell"]').length
    ])
  ).toEqual([true, 0, 0]);
});

test('DISMANTLE on a platform card asks once more, then the platform is gone and part of its price is back', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.cells.push({ i: 1, j: 0, key: 'rig', lvl: 1, job: null }, { i: 2, j: 0, key: 'quarters', lvl: 1, job: null });
    GAME.sync();
  });
  await wp.sim(0.3);
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.run(() => UI.open({ type: 'platform', i: 0, j: 0 }));
  expect(await txt(), 'not the command platform').not.toContain('DISMANTLE');
  await wp.run(() => UI.open({ type: 'platform', i: 1, j: 0 }));
  expect(await txt()).toContain('other platforms connect through it');
  await wp.run(() => UI.open({ type: 'platform', i: 2, j: 0 }));
  expect(await txt()).toContain('DISMANTLE');
  const before = await wp.run(() => ({ n: PLATFORMS.length, money: GAME.S.res.money }));
  await wp.page.click('#card [data-act="scrap"]');
  expect(await txt()).toContain('DISMANTLE IT?');
  expect(await wp.run(() => GAME.S.cells.length)).toBe(3);
  await wp.page.click('#card [data-act="keep"]');
  expect(await txt()).not.toContain('DISMANTLE IT?');
  await wp.page.click('#card [data-act="scrap"]');
  await wp.page.click('#card [data-act="scrap"]');
  await wp.sim(0.3);
  const after = await wp.run(() => ({
    n: PLATFORMS.length,
    money: GAME.S.res.money,
    cells: GAME.S.cells.map(c => c.key),
    card: !document.getElementById('card').hidden,
    radio: document.getElementById('radio').innerText
  }));
  expect(after.n).toBe(before.n - 1);
  expect(after.cells).toEqual(['command', 'rig']);
  expect(after.money).toBeGreaterThan(before.money);
  expect(after.card).toBe(false);
});

test('a card with running numbers is changed in place: the row under the pointer stays the same element, and stays hovered', async ({
  wp
}) => {
  await wp.boot();
  await wp.run(() => {
    GAME.S.res.fuel = 500;
    UI.open({ type: 'ops' }, 150, 400);
  });
  const box = await wp.page.locator('#card .row[data-act="fly"]').first().boundingBox();
  await wp.page.mouse.move(box.x + 20, box.y + box.height / 2);
  const r = await wp.run(() => {
    const row = document.querySelector('#card .row[data-act="fly"]'),
      bar = document.querySelector('#bar .res'),
      h0 = UI.cardHtml;
    row.dataset.hid && GAME.dispatch(+row.dataset.hid, +row.dataset.cid);
    __t.sim(3); /* a flight out: its time runs in the card */
    const h1 = UI.cardHtml;
    __t.sim(2);
    return {
      changed: h0 !== h1 && h1 !== UI.cardHtml,
      same: document.querySelector('#card .row') === row || row.isConnected,
      hover: document.querySelector('#card .hd').isConnected,
      bar: document.querySelector('#bar .res') === bar,
      html: document.getElementById('card').innerHTML.replace(/=""/g, '') === UI.cardHtml.replace(/=""/g, '')
    };
  });
  expect(r.changed, 'the card was written more than once').toBe(true);
  expect(r.same, 'the row is the element it was').toBe(true);
  expect(r.bar, 'so is the bar').toBe(true);
  expect(r.html, 'and the card reads as what was put in').toBe(true);
});

test('a question asked from a card lies over it, a phone-sized window too: DISMISS can be answered (the user, 2026-12-04: it came up under the card)', async ({
  wp
}) => {
  await wp.boot({ we: false });
  await wp.page.setViewportSize({ width: 390, height: 780 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  await wp.page.click('#crewBtn');
  const id = await wp.run(() => {
      const p = SIM.enlist(GAME.S, 1, 1);
      UI.draw();
      return p.id;
    }),
    n0 = await wp.run(() => GAME.S.staff.length);
  await wp.run(i => document.querySelector(`#card .row.man[data-id="${i}"]`).scrollIntoView({ block: 'center' }), id);
  await wp.page.click(`#card .row.man[data-id="${id}"]`);
  await wp.run(() => document.querySelector('#card .who .mini').scrollIntoView({ block: 'center' }));
  await wp.page.click('#card .who .mini');
  const top = await wp.run(() => {
    const a = document.getElementById('ask'),
      c = document.getElementById('card').getBoundingClientRect(),
      out = [];
    for (const b of a.querySelectorAll('button')) {
      const r = b.getBoundingClientRect(),
        x = r.left + r.width / 2,
        y = r.top + r.height / 2,
        e = document.elementFromPoint(x, y);
      out.push([!!e && !!e.closest('#ask'), x > c.left && x < c.right && y > c.top && y < c.bottom]);
    }
    return out;
  });
  expect(top.length).toBe(2);
  expect(
    top.some(t => t[1]),
    'the card is under the question here'
  ).toBe(true);
  expect(
    top.every(t => t[0]),
    'both answers are on top'
  ).toBe(true);
  await wp.page.click('#ask [data-a="y"]');
  expect(await wp.run(i => [GAME.S.staff.length, GAME.S.staff.some(p => p.id === i)], id)).toEqual([n0 - 1, false]);
});

test('a helipad or a hangar at its last level with every bay taken offers no helicopter to buy; with a bay free, or a level to go, it does', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const rows = async (key, lvl, n) => {
    await wp.run(
      ([key, lvl, n]) => {
        const S = GAME.S;
        UI.close();
        S.cells = S.cells.filter(c => c.key === 'command');
        S.helis = S.helis.filter(h => h.i === 0 && h.j === 0);
        S.cells.push({ i: 1, j: 0, key, lvl, job: null });
        for (let k = 0; k < n; k++)
          S.helis.push({ id: 900 + k, type: 'light', i: 1, j: 0, slot: k, st: 'ready', t: 0, c: null });
        GAME.sync();
        UI.open({ type: 'platform', i: 1, j: 0 });
      },
      [key, lvl, n]
    );
    return wp.run(() => [
      document.querySelectorAll('#card [data-act="heli"]').length,
      document.querySelectorAll('#card .row.heli').length,
      document.querySelector('#card .sub .pg').textContent
    ]);
  };
  expect(await rows('helipad', 3, 3)).toEqual([0, 3, '3 / 3']);
  expect(await rows('hangar', 3, 6)).toEqual([0, 6, '6 / 6']);
  expect((await rows('helipad', 3, 2))[0]).toBe(4);
  expect((await rows('helipad', 2, 2))[0], 'full, but a level to go: the rows say so').toBe(4);
  expect((await rows('hangar', 3, 5))[0]).toBe(4);
});

test("the training ground's card: a department and an order, each stepped by its button; who is in training and the seats free; CREW says who is on one", async ({
  wp
}) => {
  await wp.boot({ we: false });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.staff = [];
    for (let g = 1; g <= 3; g++) SIM.enlist(S, 0, g);
    S.cells.push({ i: 1, j: 0, key: 'academy', lvl: 2, job: null });
    GAME.sync();
    UI.open({ type: 'platform', i: 1, j: 0 });
  });
  let t = await txt();
  expect(t).toContain('TRAINING NOBODY BALANCED');
  expect(t).toContain('trains 3 at a time');
  expect((t.match(/Free seat/g) || []).length).toBe(2);
  expect(t).toContain('pick a department');
  await wp.page.click('#card [data-act="trdept"]');
  expect(await wp.run(() => SIM.academy(GAME.S).tr)).toEqual({ d: 0, doc: 'even', n: 0 });
  expect(await txt()).toContain('TRAINING EXTRACTION BALANCED');
  await wp.page.click('#card [data-act="trdoc"]');
  expect(await wp.run(() => SIM.academy(GAME.S).tr.doc)).toBe('top');
  expect(await txt()).toContain('BEST FIRST');
  await wp.sim(6);
  await wp.run(() => UI.draw());
  t = await txt();
  expect(t).toMatch(/EXT · Specialist → Chief/);
  expect(t).toMatch(/EXT · Operator → Specialist/);
  expect(t).not.toContain('Free seat');
  for (let k = 0; k < 6; k++) await wp.page.click('#card [data-act="trdept"]');
  expect(await wp.run(() => SIM.academy(GAME.S).tr.d), 'round the departments and back to nobody').toBe(null);
  await wp.page.click('#crewBtn');
  const id = await wp.run(() => GAME.S.staff.find(p => p.tr).id);
  await wp.page.click(`#card .row.man[data-id="${id}"]`);
  expect(await txt()).toContain('in training');
  expect(
    await wp.run(() => [
      document.querySelector('#card .who .mini').disabled,
      !!document.querySelector('#card .dot.training')
    ])
  ).toEqual([true, true]);
});

test('the journal: from FLIGHTS; a chain shows what was flown and only the next leg, a finished one all of it and what it gave; the medals', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.page.click('#opsBtn');
  expect(await txt()).toContain('JOURNAL QUESTS MEDALS');
  await wp.page.click('#card [data-act="log"][data-tab="quests"]');
  let t = await txt();
  expect(t).toMatch(/^JOURNAL special contracts/);
  expect(t).toContain('No special contracts yet');
  // Oil Rush two legs in, The Wreck one, Drifter flown out; Black Flag never heard of
  await wp.run(() => {
    const S = GAME.S;
    SIM.chain(S, 'rush', true).step = 2;
    S.saga.step = 1;
    SIM.chain(S, 'drift', true).step = 3;
    SIM.chain(S, 'flag', true);
    UI.draw();
  });
  expect(
    await wp.run(() =>
      [...document.querySelectorAll('#card [data-act="quest"]')].map(b => [
        b.dataset.id,
        b.querySelector('.cost').textContent
      ])
    )
  ).toEqual([
    ['wreck', '1 / 7'],
    ['rush', '2 / 3'],
    ['drift', 'DONE']
  ]);
  await wp.page.click('#card [data-act="quest"][data-id="rush"]');
  t = await txt();
  expect(t).toContain('★ OIL RUSH 2 / 3');
  expect(t).toContain('A chance to own an oil well outside the base.');
  expect(
    await wp.run(() =>
      [...document.querySelectorAll('#card .leg')].map(e => [e.className, e.querySelector('b').textContent])
    )
  ).toEqual([
    ['leg done', '✔ Wildcat'],
    ['leg done', '✔ Heavy Iron'],
    ['leg next', '▸ Claim Jumpers']
  ]);
  expect(t).toContain('$500');
  expect(t).toContain('Someone else wants the well.');
  expect(t, 'what it gives is not told before it is completed').not.toContain('oil per minute');
  await wp.page.click('#card [data-act="quest"][data-id=""]');
  await wp.page.click('#card [data-act="quest"][data-id="wreck"]');
  t = await txt();
  expect(t).toContain('✔ Cold Trail');
  expect(t).toContain('Ghost (helicopter camouflage)');
  expect(t).toContain('▸ Night Ferry');
  expect(t).not.toContain('Broken Tow');
  expect(t).toContain('5 more missions after this one.');
  expect(t).not.toContain('Iron Frame');
  await wp.page.click('#card [data-act="quest"][data-id=""]');
  await wp.page.click('#card [data-act="quest"][data-id="drift"]');
  t = await txt();
  expect(await wp.run(() => document.querySelectorAll('#card .leg.done').length)).toBe(3);
  expect(t).toContain('Reward: room for one platform over the limit.');
  expect(await wp.run(() => document.querySelectorAll('#card .leg.next').length)).toBe(0);
  // the medals: marks won, the next one, the looks they brought — one not won names none
  await wp.run(() => {
    GAME.S.ops.flown = 30;
  });
  await wp.page.click('#card [data-act="log"][data-tab="medals"]');
  t = await txt();
  expect(
    await wp.run(() => [...document.querySelectorAll('#card .leg > b')].map(b => b.firstChild.textContent))
  ).toEqual(['Aviator', 'Builder', 'Defender', 'Veteran', 'Reputation', 'Fortune']);
  expect(t).toMatch(/Aviator 2 \/ 11 ★ 30 contracts completed · next at 40 · 2 skins ▾/);
  expect(t, 'short until one is opened').not.toContain('Unlocked:');
  expect(await wp.run(() => document.querySelectorAll('#card .leg .prog').length)).toBe(6);
  await wp.page.click('#card [data-act="medal"][data-k="flown"]');
  t = await txt();
  expect(t).toContain(
    'Unlocked: Blotch (helicopter camouflage) · Olive (helicopter color scheme) — the next star unlocks another'
  );
  expect(t).not.toContain('Navy');
  await wp.page.click('#card [data-act="medal"][data-k="flown"]');
  expect(await txt()).not.toContain('Unlocked:');
  await wp.page.click('#card [data-act="logops"]');
  expect(await txt()).toMatch(/^FLIGHT/);
  // a phone: the journal keeps inside the screen
  await wp.page.setViewportSize({ width: 390, height: 780 });
  await wp.run(() => {
    resize();
    UI.refresh();
  });
  await wp.page.click('#card [data-act="log"][data-tab="medals"]');
  const r = await wp.run(() => {
    const b = document.getElementById('card').getBoundingClientRect();
    return [b.left >= 0, b.right <= innerWidth + 0.5, b.top >= 0, b.bottom <= innerHeight + 0.5];
  });
  expect(r).toEqual([true, true, true, true]);
});

test('FLIGHTS names the special contract a helicopter is out on (the user, 2026-12-04: it said only "special contract")', async ({
  wp
}) => {
  await wp.boot({ we: false });
  await wp.run(() => {
    const S = GAME.S,
      h = S.helis[0];
    S.ops.auto = false;
    S.res.fuel = 500;
    S.board = [
      {
        id: S.ops.nextId++,
        kind: 'special',
        leg: 0,
        min: 45,
        fuel: 70,
        chance: 1,
        reward: { money: 15000, saga: 0 },
        exp: 1e15
      }
    ];
    window.__r = GAME.cmd('dispatch', h.id, S.board[0].id).ok;
  });
  expect(await wp.run(() => [window.__r, GAME.S.helis[0].st])).toEqual([true, 'out']);
  await wp.page.click('#opsBtn');
  const t = await wp.run(() => document.querySelector('#card .row.pick .what').textContent);
  expect(t).toContain('— ★ Cold Trail');
  expect(t).not.toContain('special contract');
  expect(await wp.run(() => [sagaName({ leg: 1 }), sagaName({ reward: { saga: 2 } }), sagaName({})])).toEqual([
    'Night Ferry',
    'Broken Tow',
    null
  ]);
});

test('a special operative in the roster: marked, his record tells who he is, no DISMISS; the journal says what the leg brought', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  const id = await wp.run(() => {
    const S = GAME.S;
    SIM.chain(S, 'jungle', true).step = 1;
    const ev = [];
    SIM.sagaDone(S, CHAINS.jungle.legs[1], ev);
    GAME.note(ev);
    return S.staff.find(p => p.u === 'zmeyev').id;
  });
  await wp.page.click('#crewBtn');
  await wp.run(() => {
    UI.card.dept = DEPT_I.sec;
    UI.draw();
  });
  expect(
    await wp.run(i => {
      const b = document.querySelector(`#card .row.man[data-id="${i}"] b`);
      return [b.textContent, b.classList.contains('gold')];
    }, id)
  ).toEqual(['★ John Zmeyev “Jack”', true]);
  await wp.page.click(`#card .row.man[data-id="${id}"]`);
  const t = await txt();
  expect(t).toContain('Master · Security · on duty · ★ went into the jungle alone');
  expect(await wp.run(() => !!document.querySelector('#card .who .mini'))).toBe(false);
  await wp.run(() => UI.open({ type: 'log', tab: 'quests', q: 'jungle' }, 150, 400));
  const j = await txt();
  expect(j).toContain('✔ Operation Snake Catcher');
  expect(j).toContain('John Zmeyev joins Security');
  expect(j).toContain('Reward: special operative John Zmeyev on your crew.');
  await wp.sim(4);
  expect(await wp.run(() => document.getElementById('radio').innerText)).toContain('John Zmeyev reports to Security');
});

test('FLIGHTS: a helicopter clicked is the one that flies the next contract — what it cannot fly is locked, the pay and the time are its own; nobody picked: the first that fits', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const txt = () => wp.run(() => document.getElementById('card').innerText.replace(/\s+/g, ' '));
  await wp.run(() => {
    const S = GAME.S;
    S.ops.auto = false;
    S.res.fuel = 5000;
    S.cells.push({ i: 1, j: 0, key: 'helipad', lvl: 3, job: null });
    GAME.sync();
    S.helis.push(
      { id: 91, type: 'heavy', i: 1, j: 0, slot: 0, st: 'ready', t: 0, c: null, crew: [] },
      { id: 92, type: 'attack', i: 1, j: 0, slot: 1, st: 'out', t: 500, c: null, crew: [] }
    );
    S.board = [
      { id: 501, kind: 'supply', min: 10, fuel: 10, chance: 0.9, reward: { mat: 40 } },
      { id: 502, kind: 'combat', min: 10, fuel: 10, chance: 0.9, reward: { money: 900 } }
    ];
  });
  await wp.page.click('#opsBtn');
  const rows = () =>
    wp.run(() =>
      [...document.querySelectorAll('#card [data-act="fly"]')].map(b => [
        b.dataset.hid || null,
        b.disabled,
        b.querySelector('.what').textContent,
        b.querySelector('.cost').textContent
      ])
    );
  const light = await wp.run(() => GAME.S.helis[0].id),
    r0 = await rows();
  expect(r0[0][0], 'nobody picked: the first that fits').toBe(String(light));
  expect(await wp.run(() => [...document.querySelectorAll('#card [data-act="pick"]')].map(b => b.disabled))).toEqual([
    false,
    false,
    true
  ]);
  // the Chinook picked: the supply run is its own, with its own load; the escort is not for it
  await wp.page.click('#card [data-act="pick"][data-id="91"]');
  const r1 = await rows(),
    t = await txt();
  expect(t).toContain('Pick a contract for the Chinook.');
  expect(await wp.run(() => document.querySelector('#card .row.pick.sel b').textContent)).toBe('▸ Chinook');
  expect(r1[0].slice(0, 2)).toEqual(['91', false]);
  expect(r1[0][2]).toMatch(/^Chinook · /);
  expect(r1[0][3], 'its own load').not.toBe(r0[0][3]);
  expect(r1[1].slice(0, 2)).toEqual([null, true]);
  expect(r1[1][2]).toBe('not for the Chinook: needs a Viper');
  // a second click: nobody again; picked and sent: it is the one out, and the pick is over
  await wp.page.click('#card [data-act="pick"][data-id="91"]');
  expect((await rows())[0][0]).toBe(String(light));
  expect(await txt()).not.toContain('Pick a contract');
  await wp.page.click('#card [data-act="pick"][data-id="91"]');
  await wp.page.click('#card [data-act="fly"][data-cid="501"]');
  expect(await wp.run(() => [GAME.S.helis.find(h => h.id === 91).st, GAME.S.helis[0].st, UI.card.heli])).toEqual([
    'out',
    'ready',
    0
  ]);
  expect(await txt()).not.toContain('Pick a contract');
});

test('every effect a module has is a line on its card (the space elevator had none: the user, 2026-12-05)', async ({
  wp
}) => {
  await wp.boot({ we: false });
  const r = await wp.run(() => {
    const skip = ['money', 'mat', 'time', 'need', 'slots'],
      out = [];
    for (const k in DEFS)
      for (const f in DEFS[k]) if (Array.isArray(DEFS[k][f]) && !skip.includes(f) && !GIVES[f]) out.push(k + '.' + f);
    return { out, lift: gives('elevator', 2), mem: gives('beacon', 3), sub: gives('subpen', 1) };
  });
  expect(r.out).toEqual([]);
  expect(r.lift).toEqual(['+30 materials / min, no ship needed']);
  expect(r.mem).toEqual(['+700 base rating', "every department's bonus +30 %"]);
  expect(r.sub).toContain('a submarine: dives and fires in a raid');
});

test('Wallpaper Engine asks first what the wallpaper is for: each answer names the properties to set, DONE goes on to the welcome; asked once; a browser gets the welcome only', async ({
  wp,
  page
}) => {
  await wp.boot({ hello: true });
  const box = () =>
    wp.run(() => {
      const a = document.getElementById('away'),
        r = a.getBoundingClientRect();
      return {
        on: !a.hidden,
        txt: a.hidden ? '' : a.innerText.replace(/\s+/g, ' '),
        left: r.left,
        right: r.right,
        bottom: r.bottom
      };
    });
  let b = await box();
  expect(b.txt).toMatch(/^WELCOME ABOARD one question first/);
  expect(b.txt).toContain('What do you expect from this wallpaper?');
  expect(await wp.run(() => [...document.querySelectorAll('#away [data-hello]')].map(x => x.textContent))).toEqual([
    'I WANT TO PLAY',
    'SOMEWHERE IN BETWEEN',
    'I WANT TO WATCH'
  ]);
  await page.click('#away > div:nth-child(2)');
  expect((await box()).txt, 'a click beside the buttons does nothing').toContain('What do you expect');
  await page.mouse.move(300, 500);
  await wp.sim(400);
  expect((await box()).on, 'no time limit while somebody is there').toBe(true);
  // every property named is one the wallpaper has, under its own name
  const names = await wp.run(() => Object.values(HELLO_WANT).flatMap(w => w.set.map(s => s[0]))),
    props = Object.values(require('../project.json').general.properties).map(p => p.text);
  for (const n of names)
    expect(
      props.some(t => t === n || t.startsWith(n + ' (')),
      n
    ).toBe(true);
  await page.click('#away [data-hello="play"]');
  b = await box();
  expect(b.txt).toMatch(/^I WANT TO PLAY/);
  for (const w of ['Autopilot → Off', 'Progression', 'DONE']) expect(b.txt).toContain(w);
  await page.click('#away [data-hello="back"]');
  await page.click('#away [data-hello="watch"]');
  b = await box();
  for (const w of ['I WANT TO WATCH', 'Interface → None', 'For show', 'Camera → Orbit']) expect(b.txt).toContain(w);
  await page.click('#away [data-hello="back"]');
  await page.click('#away [data-hello="mid"]');
  expect((await box()).txt).toContain('Autopilot → Full: + building');
  await page.click('#away [data-hello="done"]');
  b = await box();
  expect(b.txt).toMatch(/^WELCOME ABOARD a new base/);
  expect(b.txt).toContain('BUILD');
  // the welcome unread over a reload: said again, without the question
  await wp.run(() => GAME.save(Date.now(), true));
  await wp.reload();
  await wp.sim(0.2);
  b = await box();
  expect(b.txt).toMatch(/^WELCOME ABOARD a new base/);
  await page.click('#away');
  await wp.run(() => {
    UI.askReset();
  });
  await page.click('#ask [data-a="y"]');
  expect((await box()).txt, 'a base begun again: asked once was enough').toMatch(/^WELCOME ABOARD a new base/);
  // × on the question skips it
  await wp.run(() => {
    localStorage.removeItem('mb.intro');
    UI.helloOff();
    GAME.greet();
    UI.hello();
  });
  expect((await box()).txt).toContain('one question first');
  await page.click('#away .hd button');
  expect((await box()).txt).toMatch(/^WELCOME ABOARD a new base/);
  // a phone-sized window: the buttons stay inside it
  await page.setViewportSize({ width: 375, height: 812 });
  await wp.run(() => {
    localStorage.removeItem('mb.intro');
    UI.helloOff();
    GAME.greet();
    UI.hello();
    UI.helloShow('watch');
  });
  b = await box();
  expect(b.left).toBeGreaterThanOrEqual(0);
  expect(b.right).toBeLessThanOrEqual(375);
  expect(b.bottom).toBeLessThanOrEqual(812);
});

test('a browser gets the welcome only: no question, nothing about Wallpaper Engine properties or raids', async ({
  wp
}) => {
  await wp.boot({ hello: true, we: false });
  const t = await wp.run(() => document.getElementById('away').innerText.replace(/\s+/g, ' '));
  expect(t).toMatch(/^WELCOME ABOARD a new base/);
  expect(t).not.toContain('RAIDS');
  expect(t).not.toContain('question');
});
