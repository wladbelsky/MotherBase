'use strict';
/* ===== The long game: the base's rating, the special contracts (part of SIM: pure) =====
   The rating is read off the state, never stored: what stands (and how high), the departments' levels, the fleet,
   contracts flown, raids held off, special contracts done, the lighthouse (`glory` in DEFS). It names the base's
   rank (RANKS) and opens looks (`need: { rating }`, js/looks.js). Nothing else depends on it.
   The special contracts (SAGA) are a chain: one is on offer at a time, apart from the board's slots, once what it
   asks for is there (a rating, a department's level — through SIM.need: the difficulty scales them) and SAGA_WAIT
   has passed since the last one; it wants a particular helicopter, takes long, pays well and gives a look that can
   be had no other way (SIM.grantLook). A failed one comes back after SAGA_RETRY. State: S.saga { step, at }. */
const RATING = { lvl: [8, 20, 45], dept: 6, heli: 6, flown: 0.25, flownMax: 2000, repelled: 3, repelledMax: 100, saga: 80, frame: 300 };
const RANKS = [[0, 'Outpost'], [120, 'Station'], [300, 'Field base'], [600, 'Sea fort'], [1000, 'Stronghold'], [1600, 'Citadel'], [2500, 'Motherbase']];
const SAGA_WAIT = 1800, SAGA_RETRY = 900;
/* heli: the types that may fly it; need: { rating, <dept key>: level }; look: [slot, id] */
const SAGA = [
  { name: 'Cold Trail',   text: 'A survey ship went quiet up north. Find her.',        heli: ['light', 'medium'], min: 45,  fuel: 70,  chance: 0.9,  money: 15000,  need: { rating: 150, int: 2 }, look: ['camoH', 'ghost'] },
  { name: 'Night Ferry',  text: 'Her crew and her cargo, off before the weather turns.', heli: ['heavy'],           min: 60,  fuel: 140, chance: 0.88, money: 40000,  need: { rating: 400, avi: 3 }, look: ['base', 'ember'] },
  { name: 'Broken Tow',   text: 'Somebody wants the wreck. See them off.',              heli: ['attack'],          min: 75,  fuel: 160, chance: 0.75, money: 80000,  need: { rating: 700, sec: 3 }, look: ['camo', 'ironwork'] },
  { name: 'Deep Salvage', text: 'What she carried is on the bottom. Bring it up.',      heli: ['heavy'],           min: 120, fuel: 260, chance: 0.8,  money: 200000, need: { rating: 1200, eng: 4 }, look: ['heli', 'salvor'] },
  // with the bay standing: what was in her hold, and where its like is kept
  { name: 'Iron Rumour',  text: 'The drawings name a yard across the water.',           heli: ['light', 'medium'], min: 60,  fuel: 100, chance: 0.9,  money: 60000,  need: { framebay: 1, int: 4 } },
  { name: 'Clear Water',  text: 'Their pickets, off the board before we go in.',        heli: ['attack'],          min: 90,  fuel: 200, chance: 0.75, money: 150000, need: { framebay: 1, sec: 4 } },
  { name: 'Iron Tide',    text: 'Bring the machine home.',                              heli: ['heavy'],           min: 180, fuel: 400, chance: 0.8,  money: 100000, need: { framebay: 1, avi: 4 }, frame: true }
];

Object.assign(SIM, {
  /* ---- the rating ---- */
  ratingParts(S) {
    const K = RATING, p = { built: 0, depts: 0, fleet: S.helis.length * K.heli, flown: Math.floor(Math.min(S.ops.flown, K.flownMax) * K.flown), raids: Math.min(S.raid ? S.raid.repelled : 0, K.repelledMax) * K.repelled, special: (S.saga ? S.saga.step : 0) * K.saga + (S.frame && S.frame.home ? K.frame : 0), glory: 0 };
    for (const c of S.cells) if (c.lvl > 0) { p.built += K.lvl[c.lvl - 1]; const g = DEFS[c.key].glory; if (g) p.glory += g[c.lvl - 1]; }
    if (S.staff) for (let d = 0; d < DEPTS.length; d++) p.depts += this.deptLevel(S, d) * K.dept;
    return p;
  },
  rating(S) { const p = this.ratingParts(S); let n = 0; for (const k in p) n += p[k]; return n; },
  /* { pts, tier, name, next: { at, name } | null } */
  rank(S) { const pts = this.rating(S); let t = 0; while (t + 1 < RANKS.length && pts >= RANKS[t + 1][0]) t++; return { pts, tier: t, name: RANKS[t][1], next: t + 1 < RANKS.length ? { at: RANKS[t + 1][0], name: RANKS[t + 1][1] } : null }; },

  /* ---- the Iron Frame: S.frame { home } — brought home by the last special contract; from then on it adds the bay's
     `frame` to the base's defence (a bay knocked out: nothing until it is mended) and its skins show (js/looks.js) ---- */
  frameInit(S) { S.frame = { home: false }; },
  frameGuard(S) { return S.frame && S.frame.home ? this.best(S, 'frame', 0) : 0; },

  /* ---- the special contracts ---- */
  sagaInit(S) { S.saga = { step: 0, at: SAGA_WAIT }; },
  /* what the next one still asks for: [{ what: 'rating' | 'dept', d, need, have }] ([]: it can be offered) */
  sagaMissing(S) {
    const L = SAGA[S.saga.step], out = []; if (!L) return out;
    for (const k in L.need) {
      const v = this.need(S, L.need[k]);
      if (k === 'rating') { const have = this.rating(S); if (have < v) out.push({ what: 'rating', need: v, have }); }
      else if (DEFS[k]) { const have = this.level(S, k); if (have < L.need[k]) out.push({ what: 'module', key: k, need: L.need[k], have }); }
      else { const d = DEPT_I[k], have = this.deptLevel(S, d); if (have < v) out.push({ what: 'dept', d, need: v, have }); }
    }
    return out;
  },
  /* put the next one on the board when it is due (called by fillBoard) */
  sagaOffer(S) {
    if (!S.saga || S.saga.step >= SAGA.length || S.t < S.saga.at) return;
    if (S.board.some(c => c.kind === 'special') || S.helis.some(h => h.c && h.c.kind === 'special')) return;
    if (this.sagaMissing(S).length) return;
    const L = SAGA[S.saga.step];
    S.board.push({ id: S.ops.nextId++, kind: 'special', leg: S.saga.step, min: L.min, fuel: L.fuel, chance: L.chance, reward: { money: L.money, saga: S.saga.step }, exp: 1e15 });
  },
  /* it has been sent out: should it fail, it is offered again after it would have been back and SAGA_RETRY more */
  sagaOut(S, time) { S.saga.at = S.t + time + SAGA_RETRY; },
  /* flown and unloaded: the look, the next one in a while */
  sagaDone(S, leg, ev) {
    if (!S.saga || leg !== S.saga.step) return;
    const L = SAGA[leg]; if (L.look) this.grantLook(S, L.look[0], L.look[1]);
    S.saga.step++; S.saga.at = S.t + SAGA_WAIT;
    if (ev) ev.push({ type: 'saga', leg, look: L.look || null });
    if (L.frame) { S.frame.home = true; if (ev) ev.push({ type: 'frame' }); }   // the Iron Frame is ours: it cannot be lost again
  }
});
SIM.MIGRATE[7] = s => { s.v = 8; SIM.frameInit(s); s.look.frame = 'stock'; return s; };   // a save from before the Iron Frame
SIM.MIGRATE[6] = s => { s.v = 7; SIM.sagaInit(s); s.saga.at = s.t + SAGA_WAIT; return s; };   // a save from before the long game
