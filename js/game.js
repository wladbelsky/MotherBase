'use strict';
/* ===== GAME: the running game — the state (SIM), its save (SAVE) and the scene that shows it =====
   GAME.S is the state. step() advances it with the frame's time and turns SIM's events into the scene (a platform
   appears as a building site, then as its module; an upgrade swaps the model). The player's actions go through
   GAME.build / upgrade / buy, which call SIM and sync the scene. Saved every SAVE_EVERY seconds when something
   changed, and on the way out. Off while a test layout is shown (?base=): then nothing is loaded or saved. */
const SAVE_EVERY = 15;
const GAME = {
  S: null, on: false, saveT: SAVE_EVERY, away: null, recovered: false, events: [], evN: 0,
  /* load the save or start a new game, credit the time away, build the base */
  init(now) {
    let store = null; try { store = window.localStorage; store.getItem('mb.a'); } catch (e) { store = null; }   // no storage (blocked): the game runs, nothing is kept
    SAVE.use(store);
    const r = SAVE.load(now, s => SIM.valid(s));
    this.recovered = !!r.recovered;                       // a broken save was set aside (and a snapshot loaded, if there was one)
    this.S = r.state || SIM.create(now, (now ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.away = r.state ? SIM.resume(this.S, now) : null; // the summary for "while you were away"
    if (CFG.progression && PROGRESSION[CFG.progression]) SIM.setProgression(this.S, CFG.progression);
    this.on = true; this.sync(); this.save(now, true);
  },
  step(dt, now) {
    if (!this.on) return;
    const ev = SIM.tick(this.S, dt); SIM.seen(this.S, now);
    if (ev.length) { this.note(ev); if (this.events.length > 50) this.events.splice(0, this.events.length - 50); this.sync(); this.save(now); }
    else if (this.staged()) this.sync();
    if ((this.saveT -= dt) <= 0) this.save(now);
  },
  /* events for the view and the radio feed: the last 50 kept, evN counts them all */
  note(ev) { this.events.push(...ev); this.evN += ev.length; },
  save(now, force) { this.saveT = SAVE_EVERY; return this.on && SAVE.write(this.S, now, force); },
  /* the scene follows the state: a platform per cell. A platform being built is its module's model stopped at the
     stage its time has reached (stageOf); one being upgraded is the standing model with works on it. */
  want(c) { return c.lvl === 0 ? { key: c.key, lvl: 1, stage: stageOf(c.key, c.job), works: false } : { key: c.key, lvl: c.lvl, stage: null, works: !!c.job }; },
  sync() {
    let changed = false;
    for (const P of PLATFORMS.slice()) if (!SIM.at(this.S, P.i, P.j)) { removePlatform(P); changed = true; }
    for (const c of this.S.cells) {
      const w = this.want(c), P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
      if (P && P.key === w.key && P.lvl === w.lvl && P.stage === w.stage && P.works === w.works) continue;
      if (P) removePlatform(P);
      addPlatform(w.key, w.lvl, c.i, c.j, w.stage != null ? { upto: w.stage } : w.works ? { works: true } : {}); changed = true;
    }
    if (changed) linkBase();
    return changed;
  },
  /* has a platform under construction reached its next stage? (no event for it: the stage follows the time) */
  staged() { for (const c of this.S.cells) if (c.lvl === 0) { const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j); if (!P || P.stage !== stageOf(c.key, c.job)) return true; } return false; },
  /* actions: SIM decides, the scene and the save follow */
  act(r) { if (r.ok) { this.sync(); this.save(Date.now()); } return r; },
  build(i, j, key) { return this.act(SIM.build(this.S, i, j, key)); },
  upgrade(i, j) { return this.act(SIM.upgrade(this.S, i, j)); },
  buy(n) { return this.act(SIM.buy(this.S, n)); },
  dispatch(hid, cid) { const ev = [], r = SIM.dispatch(this.S, hid, cid, ev); this.note(ev); return this.act(r); },
  setProgression(name) { return this.act(SIM.setProgression(this.S, name)); },
  /* a snapshot or an imported code becomes the game */
  adopt(state, now) { this.S = state; SIM.seen(state, now); this.sync(); this.save(now, true); },
  restore(key) { const s = SAVE.restore(key, this.S, Date.now()); if (s && SIM.valid(s)) { this.adopt(s, Date.now()); return true; } return false; },
  importCode(code) { const r = SAVE.importCode(code, s => SIM.valid(s)); if (r.state) { SAVE.snapshot('m', 'import.' + Date.now(), SAVE.envelope(this.S, Date.now())); this.adopt(r.state, Date.now()); } return r; },
  exportCode() { return SAVE.exportCode(this.S); },
  reset() { SAVE.reset(this.S, Date.now()); this.S = SIM.create(Date.now(), (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0); this.sync(); this.save(Date.now(), true); }
};
// save on the way out too (closing / reloading the tab, WE unloading or hiding the wallpaper)
addEventListener('pagehide', () => GAME.save(Date.now()));
document.addEventListener('visibilitychange', () => { if (document.hidden) GAME.save(Date.now()); });
