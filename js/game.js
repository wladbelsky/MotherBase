'use strict';
/* ===== GAME: the running game — the state (SIM), its save (SAVE) and the scene that shows it =====
   GAME.S is the state. step() advances it with the frame's time and turns SIM's events into the scene (a platform
   appears as a building site, then as its module; an upgrade swaps the model). Everything the player does goes
   through GAME.cmd(fn, …args) — a SIM action by name — which syncs the scene and saves. Saved every SAVE_EVERY
   seconds when something changed, and on the way out. Off while a test layout is shown (?base=): then nothing is
   loaded or saved.
   One game per storage: nothing is shared between instances. Wallpaper Engine gives every display its own storage
   (the user, 2026-12-03), so a wallpaper set per display is a base per display — one base over several displays is
   the engine's stretch or clone layout. Two browser tabs on one address both write the save: the last one wins. */
const HELLO_KEY = 'mb.hello'; // the game (its `created`) still to be welcomed
const INTRO_KEY = 'mb.intro'; // Wallpaper Engine's question before the welcome (UI.hello) was answered: once for this storage, not once a base
const AWAY_MIN = 600,
  AWAY_SAY = 4; // s away worth a summary (UI.welcome); a shorter gap is told by the radio instead — its last AWAY_SAY events, not a minute of stale lines
const STALL = 1500,
  EV_SAVE = 2; // ms between two frames before the gap counts as time away (a frame itself simulates 0.25 s at most: a window throttled to a frame every few seconds must not lose the rest); s between saves that events ask for
const REPAINT_AT_ONCE = 2; // platforms built again in one frame when the colour scheme changes
const SAVE_EVERY = 15,
  PROP_KEY = 'mb.prop.';
const CMDS = [
  'build',
  'upgrade',
  'demolish',
  'rotate',
  'buy',
  'dispatch',
  'setAuto',
  'setPrio',
  'setProgression',
  'setSell',
  'setPilot',
  'setDoctrine',
  'repair',
  'buyHeli',
  'sellHeli',
  'moveHeli',
  'setLook',
  'buyLook',
  'setRaids',
  'raidWave',
  'raidAlert',
  'dismiss',
  'setTrain'
];
const GAME = {
  S: null,
  on: false,
  saveT: SAVE_EVERY,
  away: null,
  recovered: false,
  events: [],
  evN: 0,
  store: null,
  /* load the save or start a new game, credit the time away, build the base */
  init(now) {
    let store = null;
    try {
      store = window.localStorage;
      store.getItem('mb.a');
    } catch (e) {
      store = null;
    } // no storage (blocked): the game runs, nothing is kept
    this.store = store;
    SAVE.use(store);
    const r = SAVE.load(now, s => SIM.valid(s));
    this.recovered = !!r.recovered; // a broken save was set aside (and a snapshot loaded, if there was one)
    this.S = r.state || SIM.create(now, (now ^ (Math.random() * 0x7fffffff)) >>> 0);
    if (!r.state) this.greet();
    this.away = r.state ? SIM.resume(this.S, now) : null; // the summary for "while you were away"
    this.applyProps(!r.state); // a new game takes every property, whatever was applied before
    for (const c of this.S.cells) {
      const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
      if (P) P.down = !!c.down;
    }
    this.on = true;
    this.sync();
    this.save(now, true);
  },
  /* a setting that both a WE property and the game's own buttons change: the property is applied when its value
     changes, not at every start (WE sends them all each time), so what was picked in the game stays. */
  /* the properties a game is run by (the progression always wins over the save; the rest when they change — or all
     of them, `force`, for a game that has just been made: a first start, a reset) */
  applyProps(force) {
    if (CFG.progression && PROGRESSION[CFG.progression]) SIM.setProgression(this.S, CFG.progression);
    this.prop('autopilot', CFG.autopilot, 'setPilot', force);
    this.prop('doctrine', CFG.doctrine, 'setDoctrine', force);
    this.prop('raids', CFG.raids, 'setRaids', force);
  },
  prop(name, v, fn, force) {
    if (v == null || !this.S) return;
    if (this.store) {
      let was = null;
      try {
        was = this.store.getItem(PROP_KEY + name);
      } catch (e) {
        /* unreadable: apply */
      }
      if (was === String(v) && !force) return;
      try {
        this.store.setItem(PROP_KEY + name, String(v));
      } catch (e) {
        /* full: applied all the same */
      }
    }
    const r = SIM[fn](this.S, v);
    if (this.on && r.ok) this.save(Date.now());
  },
  step(dt, now) {
    if (!this.on) return;
    if (now - this.S.lastSeen > STALL) this.back(now); // the wallpaper stood still (paused, the PC asleep, the tab hidden): time away
    const ev = SIM.tick(this.S, dt);
    SIM.seen(this.S, now);
    if (ev.length) {
      this.note(ev);
      this.sync();
      this.dirty = true;
    } // written soon, not at every event (a busy base has one every second)
    else if (this.staged()) this.sync();
    if ((this.saveT -= dt) <= 0 || (this.dirty && this.saveT <= SAVE_EVERY - EV_SAVE)) this.save(now);
  },
  /* back after standing still: the gap is credited as time away is at a start, with its summary */
  back(now) {
    const gap = (now - this.S.lastSeen) / 1000,
      a = SIM.resume(this.S, now);
    this.away = a;
    if (typeof AUD !== 'undefined') AUD.stood(); // the scene's clock stood too: what was heard before is not music now
    if (typeof RAID !== 'undefined') RAID.stood(gap);
    const ev = a.events
      .filter(e => e.type === 'frame')
      .concat(a.credited < AWAY_MIN ? a.events.filter(e => e.type !== 'frame').slice(-AWAY_SAY) : []);
    if (ev.length) this.note(ev); // a short gap has no summary: what happened in it goes to the radio as ever; the Iron Frame's coming home is always seen
    if (typeof RAID !== 'undefined' && RAID.phase === 'wave') SIM.raidAlert(this.S, true); // resume drops the alert (no alert outlives its page); a wave still on the screen keeps it
    this.sync();
    this.save(now, true);
    if (typeof UI !== 'undefined' && UI.on) UI.welcome(a);
  },
  /* events for the view and the radio feed: the last 50 kept, evN counts them all */
  note(ev) {
    this.events.push(...ev);
    this.evN += ev.length;
    if (this.events.length > 50) this.events.splice(0, this.events.length - 50);
  },
  save(now, force) {
    this.saveT = SAVE_EVERY;
    this.dirty = false;
    if (!this.on) return false;
    return SAVE.write(this.S, now, force);
  },

  /* the scene follows the state: a platform per cell. A platform being built is its module's model stopped at the
     stage its time has reached (stageOf); one being upgraded is the standing model with works on it. */
  want(c) {
    return c.lvl === 0
      ? { key: c.key, lvl: 1, stage: stageOf(c.key, c.job), works: false, r: c.r || 0 }
      : { key: c.key, lvl: c.lvl, stage: null, works: !!c.job, r: c.r || 0 };
  },
  sync() {
    PAINT.sync(this.S.look); // the colour scheme first: a new one has every platform built again below
    let changed = false,
      painted = 0,
      left = false;
    for (const P of PLATFORMS.slice())
      if (!SIM.at(this.S, P.i, P.j)) {
        removePlatform(P);
        changed = true;
      }
    for (const c of this.S.cells) {
      const w = this.want(c),
        P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
      if (P && P.key === w.key && P.lvl === w.lvl && P.stage === w.stage && P.works === w.works && P.r === w.r) {
        if (!P.stale) continue;
        if (painted >= REPAINT_AT_ONCE) {
          left = true;
          continue;
        } // in the old colours for a frame or two more (staged() brings sync back)
        painted++;
      } else changed = true;
      if (P) removePlatform(P);
      addPlatform(
        w.key,
        w.lvl,
        c.i,
        c.j,
        Object.assign({ r: w.r }, w.stage != null ? { upto: w.stage } : w.works ? { works: true } : {})
      );
    }
    for (const c of this.S.cells) {
      const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
      if (P) P.down = !!c.down && !RAID.veiled(c.i, c.j);
    } // knocked out: it smokes (once the hit has been seen)
    if (changed || (painted && !left)) linkBase(); // the gangways once the last of a repaint stands (they are rebuilt whole)
    return changed || painted > 0;
  },
  /* has a platform under construction reached its next stage? (no event for it: the stage follows the time) */
  staged() {
    if (PLATFORMS.some(P => P.stale)) return true;
    for (const c of this.S.cells)
      if (c.lvl === 0) {
        const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
        if (!P || P.stage !== stageOf(c.key, c.job)) return true;
      }
    return false;
  },
  /* actions: SIM decides, the scene and the save follow. */
  act(r) {
    if (r.ok) {
      this.sync();
      this.save(Date.now());
    }
    return r;
  },
  cmd(fn, ...args) {
    if (!CMDS.includes(fn)) return { ok: false, why: 'unknown' };
    const ev = [],
      r = SIM[fn](this.S, ...args, ev);
    if (ev.length) this.note(ev);
    return this.act(r);
  },
  build(i, j, key) {
    return this.cmd('build', i, j, key);
  },
  upgrade(i, j) {
    return this.cmd('upgrade', i, j);
  },
  buy(n) {
    return this.cmd('buy', n);
  },
  dispatch(hid, cid) {
    return this.cmd('dispatch', hid, cid);
  },
  setProgression(name) {
    return this.cmd('setProgression', name);
  },
  /* a snapshot or an imported code becomes the game */
  adopt(state, now) {
    this.S = state;
    SIM.seen(state, now);
    this.sync();
    this.save(now, true);
    this.greeted();
    if (typeof UI !== 'undefined') UI.helloOff();
  },
  restore(key) {
    const s = SAVE.restore(key, this.S, Date.now(), s => SIM.valid(s));
    if (s) {
      this.adopt(s, Date.now());
      return true;
    }
    return false;
  },
  importCode(code) {
    const r = SAVE.importCode(code, s => SIM.valid(s));
    if (r.state) {
      SAVE.snapshot('m', 'import.' + Date.now(), SAVE.envelope(this.S, Date.now()));
      this.adopt(r.state, Date.now());
    }
    return r;
  },
  exportCode() {
    return SAVE.exportCode(this.S);
  },
  /* start over */
  reset() {
    SAVE.reset(this.S, Date.now());
    this.S = SIM.create(Date.now(), (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.applyProps(true);
    this.sync();
    this.save(Date.now(), true);
    this.greet();
  },
  /* a base just begun is owed a word of welcome (UI.hello): the game it is owed to is noted beside the save, so a page reloaded before anybody read it
     says it again, and a save brought in from elsewhere is never greeted */
  greet() {
    try {
      this.store.setItem(HELLO_KEY, String(this.S.created));
    } catch (e) {
      /* no storage: said this once only */
    }
    this.fresh = true;
  },
  greeting() {
    let k = null;
    try {
      k = this.store.getItem(HELLO_KEY);
    } catch (e) {
      /* as noted in memory */
    }
    return k != null ? k === String(this.S.created) : !!this.fresh;
  },
  greeted() {
    this.fresh = false;
    try {
      this.store.removeItem(HELLO_KEY);
    } catch (e) {
      /* nothing was kept */
    }
  },
  introSeen() {
    try {
      return this.store.getItem(INTRO_KEY) === '1';
    } catch (e) {
      return !!this.introOk;
    }
  },
  introDone() {
    this.introOk = true;
    try {
      this.store.setItem(INTRO_KEY, '1');
    } catch (e) {
      /* asked again at the next start */
    }
  }
};
// save on the way out too (closing / reloading the tab, WE unloading or hiding the wallpaper)
addEventListener('pagehide', () => GAME.save(Date.now()));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) GAME.save(Date.now());
});
