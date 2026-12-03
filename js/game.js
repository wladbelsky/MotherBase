'use strict';
/* ===== GAME: the running game — the state (SIM), its save (SAVE) and the scene that shows it =====
   GAME.S is the state. step() advances it with the frame's time and turns SIM's events into the scene (a platform
   appears as a building site, then as its module; an upgrade swaps the model). Everything the player does goes
   through GAME.cmd(fn, …args) — a SIM action by name — which syncs the scene and saves. Saved every SAVE_EVERY
   seconds when something changed, and on the way out. Off while a test layout is shown (?base=): then nothing is
   loaded or saved.
   **Several instances over one storage** (Wallpaper Engine runs one per monitor): one is the leader — it holds
   mb.lock (a heartbeat every LOCK_BEAT ms), owns the state and writes the save. The others follow: they load the
   leader's save whenever its seq moves, run the same SIM on their copy in between (so their picture keeps moving)
   and write nothing but the commands of their own clicks into mb.cmd, which the leader carries out. A follower
   takes the lead when the heartbeat is LOCK_STALE ms old (the leader's monitor went away). No storage events are
   relied on: both sides poll on the beat. */
const AWAY_MIN = 600, AWAY_SAY = 4;   // s away worth a summary (UI.welcome); a shorter gap is told by the radio instead — its last AWAY_SAY events, not a minute of stale lines
const STALL = 1500, EV_SAVE = 2;   // ms between two frames before the gap counts as time away (a frame itself simulates 0.25 s at most: a window throttled to a frame every few seconds must not lose the rest); s between saves that events ask for
const SAVE_EVERY = 15, LOCK_BEAT = 1000, LOCK_STALE = 6000, LOCK_KEY = 'mb.lock', CMD_KEY = 'mb.cmd', PROP_KEY = 'mb.prop.';
const CMDS = ['build', 'upgrade', 'demolish', 'rotate', 'buy', 'dispatch', 'setAuto', 'setPrio', 'setProgression', 'setSell', 'setPilot', 'setDoctrine', 'repair', 'buyHeli', 'sellHeli', 'moveHeli', 'setLook', 'buyLook', 'setRaids', 'raidWave', 'raidAlert'];
const GAME = {
  S: null, on: false, saveT: SAVE_EVERY, away: null, recovered: false, events: [], evN: 0,
  store: null, id: '', leader: true, beatAt: 0, seq: 0,
  /* load the save or start a new game, credit the time away, build the base */
  init(now) {
    let store = null; try { store = window.localStorage; store.getItem('mb.a'); } catch (e) { store = null; }   // no storage (blocked): the game runs, nothing is kept
    this.store = store; SAVE.use(store);
    const b = new Uint32Array(2); try { crypto.getRandomValues(b); } catch (e) { b[0] = Math.random() * 4294967296; b[1] = now; }   // not Math.random alone: two monitors may start on the same seed
    this.id = b[0].toString(36) + b[1].toString(36);
    this.leader = this.claim(now); this.beatAt = now;
    const r = SAVE.load(now, s => SIM.valid(s));
    this.recovered = !!r.recovered;                       // a broken save was set aside (and a snapshot loaded, if there was one)
    this.S = r.state || SIM.create(now, (now ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.seq = SAVE.seq;
    if (this.leader) {
      this.away = r.state ? SIM.resume(this.S, now) : null; // the summary for "while you were away"
      this.applyProps(!r.state);                            // a new game takes every property, whatever was applied before
    }
    for (const c of this.S.cells) { const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j); if (P) P.down = !!c.down; }
    this.on = true; this.sync(); this.save(now, true);
  },
  /* a setting that both a WE property and the game's own buttons change: the property is applied when its value
     changes, not at every start (WE sends them all each time), so what was picked in the game stays. The leader's
     business: a follower leaves the key alone. */
  /* the properties a game is run by (the progression always wins over the save; the rest when they change — or all
     of them, `force`, for a game that has just been made: a first start, a reset) */
  applyProps(force) {
    if (CFG.progression && PROGRESSION[CFG.progression]) SIM.setProgression(this.S, CFG.progression);
    this.prop('autopilot', CFG.autopilot, 'setPilot', force); this.prop('doctrine', CFG.doctrine, 'setDoctrine', force); this.prop('raids', CFG.raids, 'setRaids', force);
  },
  prop(name, v, fn, force) {
    if (v == null || !this.S || !this.leader) return;
    if (this.store) {
      let was = null; try { was = this.store.getItem(PROP_KEY + name); } catch (e) { /* unreadable: apply */ }
      if (was === String(v) && !force) return;
      try { this.store.setItem(PROP_KEY + name, String(v)); } catch (e) { /* full: applied all the same */ }
    }
    const r = SIM[fn](this.S, v); if (this.on && r.ok) this.save(Date.now());
  },
  step(dt, now) {
    if (!this.on) return;
    if (now - this.beatAt >= LOCK_BEAT || now < this.beatAt) this.beat(now);
    if (this.leader && now - this.S.lastSeen > STALL) this.back(now);   // the wallpaper stood still (paused, the PC asleep, the tab hidden): time away
    const ev = SIM.tick(this.S, dt); if (this.leader) SIM.seen(this.S, now);
    if (ev.length) { this.note(ev); this.sync(); this.dirty = true; }   // written soon, not at every event (a busy base has one every second)
    else if (this.staged()) this.sync();
    if ((this.saveT -= dt) <= 0 || (this.dirty && this.saveT <= SAVE_EVERY - EV_SAVE)) this.save(now);
  },
  /* back after standing still: the gap is credited as time away is at a start, with its summary */
  back(now) {
    const a = SIM.resume(this.S, now); this.away = a;
    const ev = a.events.filter(e => e.type === 'frame').concat(a.credited < AWAY_MIN ? a.events.filter(e => e.type !== 'frame').slice(-AWAY_SAY) : []); if (ev.length) this.note(ev);   // a short gap has no summary: what happened in it goes to the radio as ever; the Iron Frame's coming home is always seen
    if (typeof RAID !== 'undefined' && RAID.phase === 'wave') SIM.raidAlert(this.S, true);   // resume drops the alert (no alert outlives its page); a wave still on the screen keeps it
    this.sync(); this.save(now, true);
    if (typeof UI !== 'undefined' && UI.on) UI.welcome(a);
  },
  /* events for the view and the radio feed: the last 50 kept, evN counts them all */
  note(ev) { this.events.push(...ev); this.evN += ev.length; if (this.events.length > 50) this.events.splice(0, this.events.length - 50); },
  save(now, force) { this.saveT = SAVE_EVERY; this.dirty = false; if (!this.on || !this.leader) return false; const ok = SAVE.write(this.S, now, force); this.seq = SAVE.seq; return ok; },

  /* ---- several instances: the leader's lock, the followers' commands ---- */
  lockRead() { try { return JSON.parse(this.store.getItem(LOCK_KEY)); } catch (e) { return null; } },
  /* take or keep the lead: true unless another instance's heartbeat is fresh */
  claim(now) {
    if (!this.store) return true;
    const l = this.lockRead(); if (l && l.id !== this.id && Math.abs(now - l.t) < LOCK_STALE) return false;
    try { this.store.setItem(LOCK_KEY, JSON.stringify({ id: this.id, t: now })); } catch (e) { /* full: still the only one that tried */ }
    return true;
  },
  beat(now) {
    this.beatAt = now; if (!this.store) return;
    const was = this.leader; this.leader = this.claim(now);
    if (this.leader) {
      if (!was) { this.follow(true); SIM.resume(this.S, now); this.sync(); this.save(now, true); }   // took the lead: from the last save, the gap credited
      let q = null; try { q = JSON.parse(this.store.getItem(CMD_KEY)); this.store.removeItem(CMD_KEY); } catch (e) { q = null; }
      if (Array.isArray(q)) for (const c of q) if (c && Array.isArray(c.args)) { if (c.fn === '@reset') this.reset(); else this.cmd(c.fn, ...c.args); }
    } else this.follow();
  },
  /* a follower takes the leader's save when it has moved, and plays the seconds since it was written */
  follow(force) {
    const e = SAVE.peek(s => SIM.valid(s)); if (!e || (e.seq === this.seq && !force)) return false;
    this.seq = e.seq; this.S = e.state;
    if (!force) { const gap = clamp((Date.now() - e.at) / 1000, 0, SAVE_EVERY); if (gap > 0) SIM.tick(this.S, gap); }
    this.sync(); return true;
  },
  post(fn, args) { try { let q = JSON.parse(this.store.getItem(CMD_KEY) || '[]'); if (!Array.isArray(q)) q = []; q.push({ fn, args }); this.store.setItem(CMD_KEY, JSON.stringify(q.slice(-20))); } catch (e) { /* lost: the leader's state comes back */ } },
  /* give the lead up on the way out, so another instance takes it at its next beat */
  leave(now) { this.save(now); if (this.leader && this.store) { const l = this.lockRead(); if (l && l.id === this.id) try { this.store.removeItem(LOCK_KEY); } catch (e) { /* stays until stale */ } } },

  /* the scene follows the state: a platform per cell. A platform being built is its module's model stopped at the
     stage its time has reached (stageOf); one being upgraded is the standing model with works on it. */
  want(c) { return c.lvl === 0 ? { key: c.key, lvl: 1, stage: stageOf(c.key, c.job), works: false, r: c.r || 0 } : { key: c.key, lvl: c.lvl, stage: null, works: !!c.job, r: c.r || 0 }; },
  sync() {
    PAINT.sync(this.S.look);                               // the colour scheme first: a new one has every platform built again below
    let changed = false;
    for (const P of PLATFORMS.slice()) if (!SIM.at(this.S, P.i, P.j)) { removePlatform(P); changed = true; }
    for (const c of this.S.cells) {
      const w = this.want(c), P = PLATFORMS.find(p => p.i === c.i && p.j === c.j);
      if (P && P.key === w.key && P.lvl === w.lvl && P.stage === w.stage && P.works === w.works && P.r === w.r) continue;
      if (P) removePlatform(P);
      addPlatform(w.key, w.lvl, c.i, c.j, Object.assign({ r: w.r }, w.stage != null ? { upto: w.stage } : w.works ? { works: true } : {})); changed = true;
    }
    for (const c of this.S.cells) { const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j); if (P) P.down = !!c.down && !RAID.veiled(c.i, c.j); }   // knocked out: it smokes (once the hit has been seen)
    if (changed) linkBase();
    return changed;
  },
  /* has a platform under construction reached its next stage? (no event for it: the stage follows the time) */
  staged() { for (const c of this.S.cells) if (c.lvl === 0) { const P = PLATFORMS.find(p => p.i === c.i && p.j === c.j); if (!P || P.stage !== stageOf(c.key, c.job)) return true; } return false; },
  /* actions: SIM decides, the scene and the save follow. A follower does it on its own copy at once and sends it
     to the leader, whose save then replaces the copy. */
  act(r) { if (r.ok) { this.sync(); this.save(Date.now()); } return r; },
  cmd(fn, ...args) {
    if (!CMDS.includes(fn)) return { ok: false, why: 'unknown' };
    const ev = [], r = SIM[fn](this.S, ...args, ev); if (ev.length) this.note(ev);
    if (r.ok && !this.leader) this.post(fn, args);
    return this.act(r);
  },
  build(i, j, key) { return this.cmd('build', i, j, key); },
  upgrade(i, j) { return this.cmd('upgrade', i, j); },
  buy(n) { return this.cmd('buy', n); },
  dispatch(hid, cid) { return this.cmd('dispatch', hid, cid); },
  setProgression(name) { return this.cmd('setProgression', name); },
  /* a snapshot or an imported code becomes the game (the leader's business) */
  adopt(state, now) { this.S = state; SIM.seen(state, now); this.sync(); this.save(now, true); },
  restore(key) { if (!this.leader) return false; const s = SAVE.restore(key, this.S, Date.now(), s => SIM.valid(s)); if (s) { this.adopt(s, Date.now()); return true; } return false; },
  importCode(code) { if (!this.leader) return { error: 'follower' }; const r = SAVE.importCode(code, s => SIM.valid(s)); if (r.state) { SAVE.snapshot('m', 'import.' + Date.now(), SAVE.envelope(this.S, Date.now())); this.adopt(r.state, Date.now()); } return r; },
  exportCode() { return SAVE.exportCode(this.S); },
  /* start over: 'done' here, or 'sent' to the instance that leads (a follower owns no game to reset) */
  reset() {
    if (!this.leader) { this.post('@reset', []); return 'sent'; }
    SAVE.reset(this.S, Date.now()); this.S = SIM.create(Date.now(), (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.applyProps(true); this.sync(); this.save(Date.now(), true); return 'done';
  }
};
// save on the way out too (closing / reloading the tab, WE unloading or hiding the wallpaper)
addEventListener('pagehide', () => GAME.leave(Date.now()));
document.addEventListener('visibilitychange', () => { if (document.hidden) GAME.save(Date.now()); });
