'use strict';
/* ===== The long game: the base's rating, the special contracts (part of SIM: pure) =====
   The rating is read off the state, never stored: what stands (and how high), the departments' levels, the fleet,
   contracts flown, raids held off, special contracts done, the memorial (`glory` in DEFS). It names the base's
   rank (RANKS) and opens looks (`need: { rating }`, js/looks.js). Nothing else depends on it.
   The special contracts (SAGA) come in chains (CHAINS; the user, 2026-12-03: several, for different levels of a
   base, each with a reward of its own). Every chain offers one contract at a time, apart from the board's slots,
   once what its next leg asks for is there (a rating, a department's level, a module, another chain's legs —
   through SIM.need: the difficulty scales them) and the chain's `wait` has passed since its last; a leg wants a
   particular helicopter, may take a team along (`team`, `ground`: not without them), takes long and pays as
   written. What a chain gives is read off its state, never stored apart: a look (SIM.grantLook), a module that can
   then be built (`need: { <chain>: legs }` in DEFS), or a standing gain (RUSH_OIL, the limit, PRIZE_GUARD, EASE).
   A failed leg comes back after SAGA_RETRY. A chain marked `loop` has one leg that comes round again for ever.
   State: S.saga { step, at } — the first chain ('wreck'), as it always was; S.chains { id: { step, at, n } } — the
   others, made when first looked at (a chain added later needs no migration). SAGA is a flat list and a leg is
   its index there (kept in saves: board entries, a helicopter's reward): new legs are only ever added at the end. */
const RATING = { lvl: [8, 20, 45], dept: 6, heli: 6, flown: 0.25, flownMax: 2000, repelled: 3, repelledMax: 100, saga: 80, side: 30, frame: 300 };
const RANKS = [[0, 'Outpost'], [120, 'Station'], [300, 'Field base'], [600, 'Sea fort'], [1000, 'Stronghold'], [1600, 'Citadel'], [2500, 'Motherbase']];
const SAGA_WAIT = 1800, SAGA_RETRY = 900;
/* what the chains give for good: oil a minute from the well of Oil Rush; platforms over the limit from Drifter; what
   the prize boat of Black Flag adds to the defence; Long Haul — every one flown takes EASE.step off what things
   cost and how long they take, down to EASE.min of the progression's own */
const RUSH_OIL = 25, DRIFT_LIMIT = 1, PRIZE_GUARD = 2, EASE = { step: 0.02, min: 0.6 };
/* first: s of game time before a chain's first leg may come; wait: s between two of its legs */
const CHAINS = {
  wreck: { name: 'The Wreck', first: SAGA_WAIT, wait: SAGA_WAIT },
  rush:  { name: 'Oil Rush', first: 600, wait: 600 },
  drift: { name: 'Drifter', first: 1800, wait: 1800 },
  flag:  { name: 'Black Flag', first: 1800, wait: 1800 },
  hunt:  { name: 'Deep Contact', first: 1800, wait: 2700 },
  lift:  { name: 'Space Elevator', first: 1800, wait: 2700 },
  names: { name: 'Roll of Honor', first: 1800, wait: 2700 },
  haul:  { name: 'Long Haul', first: 3600, wait: 86400, loop: true },
  prove: { name: 'Proving Ground', first: 1800, wait: 2700 },
  jungle: { name: 'Cold Jungle', first: 3600, wait: 5400 }
};
/* chain: its key (none: 'wreck'); heli: the types that may fly it; need: { rating, <dept key>: level, <module key>:
   level, <chain key>: legs done }; look: [slot, id] or a list of them; team: how many of the need's department go
   (ground: it does not fly without them) */
const SAGA = [
  { name: 'Cold Trail',   text: 'A survey ship went silent up north. Find her.',        heli: ['light', 'medium'], min: 45,  fuel: 70,  chance: 0.9,  money: 15000,  need: { rating: 150, int: 2 }, look: ['camoH', 'ghost'] },
  { name: 'Night Ferry',  text: 'Get her crew and cargo off before the weather turns.', heli: ['heavy'],           min: 60,  fuel: 140, chance: 0.88, money: 40000,  need: { rating: 400, avi: 3 }, look: ['base', 'ember'] },
  { name: 'Broken Tow',   text: 'Someone else wants the wreck. Drive them away.',              heli: ['attack'],          min: 75,  fuel: 160, chance: 0.75, money: 80000,  need: { rating: 700, sec: 3 }, look: ['camo', 'ironwork'] },
  { name: 'Deep Salvage', text: 'Her cargo is on the sea floor. Bring it up.',      heli: ['heavy'],           min: 120, fuel: 260, chance: 0.8,  money: 200000, need: { rating: 1200, eng: 4 }, look: ['heli', 'salvor'] },
  // with the bay standing: what was in her hold, and where its like is kept
  { name: 'Iron Rumor',   text: 'The blueprints point to a shipyard across the water.',           heli: ['light', 'medium'], min: 60,  fuel: 100, chance: 0.9,  money: 60000,  need: { framebay: 1, int: 4 } },
  { name: 'Clear Water',  text: 'Take out their patrol boats before we go in.',        heli: ['attack'],          min: 90,  fuel: 200, chance: 0.75, money: 150000, need: { framebay: 1, sec: 4 } },
  { name: 'Iron Tide',    text: 'Bring the machine home.',                              heli: ['heavy'],           min: 180, fuel: 400, chance: 0.8,  money: 100000, need: { framebay: 1, avi: 4 }, frame: true },
  // Oil Rush (a base just begun): a well of our own — oil a minute for good
  { chain: 'rush', name: 'Wildcat',       text: 'Geologists think there is oil under the shoal. Fly them out there.', heli: ['light', 'medium', 'heavy'], min: 10, fuel: 16, chance: 0.95, money: 500,  need: {} },
  { chain: 'rush', name: 'Heavy Iron',    text: 'They were right. Now their drilling gear has to get there.',            heli: ['light', 'medium', 'heavy'], min: 16, fuel: 26, chance: 0.93, money: 900,  need: { ext: 1 } },
  { chain: 'rush', name: 'Claim Jumpers', text: 'Someone else wants the well. Land a team and hold it.',       heli: ['light', 'medium', 'heavy'], min: 20, fuel: 32, chance: 0.88, money: 1500, need: { sec: 1 }, team: 2, ground: true, gives: 'the well' },
  // Drifter: an abandoned platform adrift — a platform over the limit
  { chain: 'drift', name: 'Adrift',      text: 'A platform with no owner is drifting on the current. Find it.',  heli: ['light', 'medium'], min: 40, fuel: 60,  chance: 0.9,  money: 9000,  need: { rating: 250, int: 2 } },
  { chain: 'drift', name: 'Lines Aboard', text: 'Put riggers on board and secure the tow lines.',                heli: ['medium', 'heavy'], min: 55, fuel: 100, chance: 0.86, money: 18000, need: { eng: 2 }, team: 2, ground: true },
  { chain: 'drift', name: 'Long Tow',    text: 'Tow it home before the weather gets it.',                heli: ['heavy'],           min: 90, fuel: 200, chance: 0.82, money: 30000, need: { eng: 3 }, gives: 'room for one extra platform' },
  // Black Flag: the raiders' mother ship — their colours, then a prize boat under their flag
  { chain: 'flag', name: 'Dark Hull',     text: 'Follow one of the raiders home. Do not get spotted.',         heli: ['light'],                    min: 50,  fuel: 80,  chance: 0.88, money: 14000, need: { rating: 350, sec: 2 } },
  { chain: 'flag', name: 'Shore Party',   text: 'Their fuel is on a sandbar. Land a team and burn it.',    heli: ['light', 'medium', 'heavy'], min: 60,  fuel: 110, chance: 0.82, money: 26000, need: { sec: 2 }, team: 3, ground: true },
  { chain: 'flag', name: 'Cut the Line',  text: 'Stop their supply boats before they reach the ship.',              heli: ['attack', 'light', 'heavy'], min: 70,  fuel: 150, chance: 0.78, money: 45000, need: { sec: 3 }, look: [['base', 'corsair'], ['heli', 'corsair'], ['camo', 'corsair']] },
  { chain: 'flag', name: 'Boarding',      text: 'Their ship is dead in the water. Take it.',                     heli: ['medium', 'heavy'],          min: 100, fuel: 220, chance: 0.74, money: 90000, need: { sec: 4 }, team: 4, ground: true, gives: 'a captured boat' },
  // Deep Contact: a submarine hunted down — and a pen for her
  { chain: 'hunt', name: 'Sound Line',  text: 'Something big passes under the field at night. Drop a line of buoys.', heli: ['medium', 'heavy'],          min: 60,  fuel: 110, chance: 0.88, money: 30000,  need: { rating: 600, int: 3 } },
  { chain: 'hunt', name: 'Datum',       text: 'The buoys picked her up. Pin down where she is.',                                   heli: ['light', 'medium'],          min: 75,  fuel: 130, chance: 0.84, money: 45000,  need: { int: 4 } },
  { chain: 'hunt', name: 'Hold Down',   text: 'Keep her underwater until she runs out of air.',                                  heli: ['attack', 'light', 'heavy'], min: 110, fuel: 240, chance: 0.76, money: 80000,  need: { sec: 3 } },
  { chain: 'hunt', name: 'Surfaced',    text: 'She is up, and there is nobody on the bridge. Board her and bring her in.',     heli: ['medium', 'heavy'],          min: 120, fuel: 260, chance: 0.74, money: 120000, need: { sec: 4 }, team: 4, ground: true, gives: 'the submarine' },
  // Space Elevator: what fell out of the sky, and where it hangs from
  { chain: 'lift', name: 'Falling Star',  text: 'Something burned across the sky and fell into the sea. Find a piece of it.', heli: ['light', 'medium'],          min: 50,  fuel: 80,  chance: 0.9,  money: 20000,  need: { rating: 300, int: 2 } },
  { chain: 'lift', name: 'Loose Thread',  text: 'It is a piece of cable, and it leads to an abandoned station.',   heli: ['heavy'],                    min: 70,  fuel: 150, chance: 0.86, money: 40000,  need: { rating: 600, eng: 3 } },
  { chain: 'lift', name: 'Shepherd',      text: 'Drones still circle the tower. Drive them off.',                 heli: ['attack', 'light', 'heavy'], min: 90,  fuel: 200, chance: 0.76, money: 90000,  need: { rating: 900, sec: 3 } },
  { chain: 'lift', name: 'Needle\'s Eye', text: 'The only way into the anchor room is down the service shaft. Fly it.',      heli: ['light'],                    min: 60,  fuel: 110, chance: 0.66, money: 120000, need: { avi: 4 } },
  { chain: 'lift', name: 'Counterweight', text: 'Bring the climber\'s core home. We can build the rest.',                  heli: ['heavy'],                    min: 150, fuel: 340, chance: 0.8,  money: 150000, need: { eng: 4 }, gives: 'the elevator blueprints' },
  // Roll of Honour: what the memorial is raised to
  { chain: 'names', name: 'Old Hands',  text: 'Other crews worked this field before us. Find the ones who are still alive.', heli: ['light', 'medium'], min: 60,  fuel: 100, chance: 0.92, money: 20000, need: { rating: 700, med: 2 } },
  { chain: 'names', name: 'The Bell',   text: 'The bell of the first rig lies where it sank. Bring it up.', heli: ['heavy'],           min: 100, fuel: 220, chance: 0.82, money: 40000, need: { eng: 3 } },
  { chain: 'names', name: 'Last Watch', text: 'Fly them out to see it hung.',                                 heli: ['medium', 'heavy'], min: 80,  fuel: 160, chance: 0.9,  money: 30000, need: { avi: 3 }, gives: 'the memorial' },
  // Long Haul (a full command platform): the long way round, again and again — everything a little cheaper and quicker
  { chain: 'haul', name: 'Long Haul', text: 'A standing order for the far depot: the long way around, through bad weather.', heli: ['medium', 'heavy'], min: 240, fuel: 520, chance: 0.6, money: 0, need: { command: 3 }, gives: 'costs and times −2 %' },
  // Proving Ground (a full command platform; the user, 2026-12-04): every department sits its trial, one a leg — and the base may train its own
  { chain: 'prove', name: 'Deep Draw',      text: 'A well two miles deep that nobody could finish. Finish it.',                      heli: ['medium', 'heavy'],          min: 90,  fuel: 180, chance: 0.82, money: 60000,  need: { command: 3, rating: 1000, ext: 4 } },
  { chain: 'prove', name: 'Blind Approach', text: 'A deck you cannot see, in weather nobody flies in. Land on it.',          heli: ['light', 'medium'],          min: 70,  fuel: 150, chance: 0.7,   money: 70000,  need: { avi: 4 } },
  { chain: 'prove', name: 'Field Repair',   text: 'A platform is breaking loose in the swell. Hold it together until the tugs arrive.', heli: ['heavy'],                    min: 120, fuel: 260, chance: 0.8,   money: 80000,  need: { eng: 4 }, team: 3, ground: true },
  { chain: 'prove', name: 'Cold Read',      text: 'Three words of a signal and half a bearing. Tell us where they are.',             heli: ['light', 'medium'],          min: 80,  fuel: 160, chance: 0.84, money: 70000,  need: { int: 4 } },
  { chain: 'prove', name: 'All Hands',      text: 'A crew boat flipped over in the dark. We need everyone who can carry a stretcher.',     heli: ['medium', 'heavy'],          min: 100, fuel: 220, chance: 0.85, money: 60000,  need: { med: 3 }, team: 2 },
  { chain: 'prove', name: 'Live Fire',      text: 'The last test is not a drill: their boats are in the lane. Clear it.',              heli: ['attack', 'light', 'heavy'], min: 110, fuel: 240, chance: 0.74, money: 120000, need: { sec: 4 }, gives: 'the training ground' },
  // Cold Jungle (from Command 2; the user, 2026-12-04 — a nod to a jungle infiltration of the sixties in another game, in tone and in names near it):
  // two long, hard legs, one of Security put down alone each time — and a special operative comes home with the second (OPERATIVES)
  { chain: 'jungle', name: 'Righteous Mission',      text: 'Rebels deep in the jungle are building a new kind of nuclear weapon. One of ours goes in alone to get its designer out.', heli: ['light', 'medium'], min: 360, fuel: 300, chance: 0.6, money: 90000,  need: { command: 2, rating: 600, sec: 3 }, team: 1, ground: true },
  { chain: 'jungle', name: 'Operation Snake Catcher', text: 'It went wrong, and the weapon is almost ready. One of ours goes back in to finish the job — and someone in there has been fighting them for years.', heli: ['light', 'medium'], min: 600, fuel: 420, chance: 0.5, money: 160000, need: { sec: 4 }, team: 1, ground: true, agent: 'zmeyev' }
];
/* what a chain is about, and what it gives once flown (the journal: js/ui.js) — the first never tells the second, and never says the first
   leg's own text again (the user, 2026-12-04: the two read the same): it is the whole chain in a line */
const CHAIN_TEXT = {
  wreck: ['A lost ship, her cargo, and the people who want it. A long hunt with a big prize at the end.', 'the Iron Frame guards the base'],
  rush:  ['A chance to own an oil well outside the base.', `the well: +${RUSH_OIL} oil per minute, permanently`],
  drift: ['An abandoned platform could become part of the base.', 'room for one platform over the limit'],
  flag:  ['Track the raiders back to where they come from and hit them there.', 'the Corsair paint, and a captured boat on patrol'],
  hunt:  ['Find out what is moving under the base, and catch it.', 'you can now build the Submarine pen'],
  lift:  ['Wreckage from the sky leads to something much bigger.', 'you can now build the Space elevator'],
  names: ['Honor the crews who worked this field before you.', 'you can now build the Memorial'],
  haul:  ['A long, hard supply run you can fly again and again.', `each run cuts costs and build times by ${Math.round(EASE.step * 100)} %, up to −${Math.round((1 - EASE.min) * 100)} %`],
  prove: ['Six hard tests, one for each department.', 'you can now build the Training ground'],
  jungle: ['A one-person mission deep in hostile jungle: long, risky, and not over after the first try.', `special operative ${OPERATIVES.zmeyev.first} ${OPERATIVES.zmeyev.last} on your crew`]
};
for (const k in CHAINS) { CHAINS[k].legs = []; CHAINS[k].about = CHAIN_TEXT[k][0]; CHAINS[k].gives = CHAIN_TEXT[k][1]; }
/* Medals (the user, 2026-12-04): records, a row of marks each. A mark is a look's milestone (js/looks.js `need`: the look is its reward)
   or one of `more`, which give nothing but the mark. Nothing of it is stored: SIM.medals reads the counters. */
const MEDALS = {
  flown:     { name: 'Aviator',    what: 'contracts completed', one: 'contract completed', more: [250, 500, 1000, 2000] },
  platforms: { name: 'Builder',    what: 'platforms built', one: 'platform built', more: [20, 40, 80] },
  repelled:  { name: 'Defender',   what: 'raids stopped',  one: 'raid stopped', more: [50, 100] },
  days:      { name: 'Veteran',    what: 'days played',      one: 'day played', more: [14, 60, 100] },
  rating:    { name: 'Reputation', what: 'base rating',       more: [1200, 1600, 2500] },
  earned:    { name: 'Fortune',    what: 'earned in total',     more: [100000, 1000000, 10000000, 100000000] }
};
for (const k in MEDALS) { const at = new Map(MEDALS[k].more.map(v => [v, []]));
  for (const slot in LOOKS) for (const id in LOOKS[slot]) { const n = LOOKS[slot][id].need; if (n && n[k] != null) { if (!at.has(n[k])) at.set(n[k], []); at.get(n[k]).push([slot, id]); } }
  MEDALS[k].tiers = [...at.keys()].sort((a, b) => a - b).map(v => ({ at: v, looks: at.get(v) })); }
SAGA.forEach((L, i) => { if (!L.chain) L.chain = 'wreck'; CHAINS[L.chain].legs.push(i); });

Object.assign(SIM, {
  /* ---- the rating ---- */
  ratingParts(S) {
    const K = RATING, p = { built: 0, depts: 0, fleet: S.helis.length * K.heli, flown: Math.floor(Math.min(S.ops.flown, K.flownMax) * K.flown), raids: Math.min(S.raid ? S.raid.repelled : 0, K.repelledMax) * K.repelled, special: (S.saga ? S.saga.step : 0) * K.saga + this.sideLegs(S) * K.side + (S.frame && S.frame.home ? K.frame : 0), glory: 0 };
    for (const c of S.cells) if (c.lvl > 0) { p.built += K.lvl[c.lvl - 1]; const g = DEFS[c.key].glory; if (g) p.glory += g[c.lvl - 1]; }
    if (S.staff) for (let d = 0; d < DEPTS.length; d++) p.depts += this.deptEff(this.deptLevel(S, d)) * K.dept;
    return p;
  },
  sideLegs(S) { let n = 0; if (S.chains) for (const k in S.chains) if (CHAINS[k] && !CHAINS[k].loop) n += S.chains[k].step; return n; },
  rating(S) { const p = this.ratingParts(S); let n = 0; for (const k in p) n += p[k]; return n; },
  /* { pts, tier, name, next: { at, name } | null } */
  rank(S) { const pts = this.rating(S); let t = 0; while (t + 1 < RANKS.length && pts >= RANKS[t + 1][0]) t++; return { pts, tier: t, name: RANKS[t][1], next: t + 1 < RANKS.length ? { at: RANKS[t + 1][0], name: RANKS[t + 1][1] } : null }; },

  /* the medals as they stand: [{ k, name, what, have, tiers: [{ need (the difficulty scales it, as it does the looks'), got, looks }] }] */
  medals(S) {
    const st = this.lookStat(S); st.earned = S.stats.earned;
    return Object.keys(MEDALS).map(k => ({ k, name: MEDALS[k].name, what: Math.floor(st[k]) === 1 && MEDALS[k].one || MEDALS[k].what, have: Math.floor(st[k]), tiers: MEDALS[k].tiers.map(t => { const need = this.need(S, t.at); return { need, got: st[k] >= need || (t.looks.length > 0 && t.looks.every(([s, id]) => S.look.got.includes(s + '.' + id))), looks: t.looks }; }) }));   // a mark whose looks were given stays won (lookBeat)
  },
  /* ---- the Iron Frame: S.frame { home } — brought home by the last special contract; from then on it adds the bay's
     `frame` to the base's defence (a bay knocked out: nothing until it is mended) and its skins show (js/looks.js) ---- */
  frameInit(S) { S.frame = { home: false }; },
  frameGuard(S) { return S.frame && S.frame.home ? this.best(S, 'frame', 0) : 0; },
  /* the boat taken from the raiders (Black Flag): it patrols the base under their flag (js/raid.js GUARDS) */
  prizeGuard(S) { return this.chainDone(S, 'flag') ? PRIZE_GUARD : 0; },

  /* ---- the special contracts ---- */
  sagaInit(S) { S.saga = { step: 0, at: SAGA_WAIT }; S.chains = {}; },
  /* a chain's state, null before it was first looked at; `make`: made then (the first leg due `first` from now) */
  chain(S, id, make) {
    if (id === 'wreck') return S.saga || null;
    if (!S.chains) { if (!make) return null; S.chains = {}; }
    return S.chains[id] || (make ? (S.chains[id] = { step: 0, at: S.t + CHAINS[id].first }) : null);
  },
  chainStep(S, id) { const c = this.chain(S, id); return c ? c.step : 0; },
  chainDone(S, id) { return !CHAINS[id].loop && this.chainStep(S, id) >= CHAINS[id].legs.length; },
  /* the leg (an index into SAGA) a chain offers next, -1: none left */
  chainLeg(S, id) { const C = CHAINS[id]; return C.loop ? C.legs[0] : C.legs[this.chainStep(S, id)] === undefined ? -1 : C.legs[this.chainStep(S, id)]; },
  /* Long Haul: what is left of costs and times (1: nothing flown yet) */
  ease(S) { const c = this.chain(S, 'haul'); return Math.max(EASE.min, 1 - EASE.step * (c && c.n || 0)); },
  /* is a chain's contract on the board or in the air? */
  sagaBusy(S, id) { return S.board.some(c => c.kind === 'special' && SAGA[c.leg].chain === id) || S.helis.some(h => h.c && h.c.kind === 'special' && h.c.reward && SAGA[h.c.reward.saga] && SAGA[h.c.reward.saga].chain === id); },
  /* what a chain's next leg still asks for: [{ what: 'rating' | 'dept' | 'module' | 'chain', … }] ([]: it can be offered) */
  sagaMissing(S, id) {
    const L = SAGA[this.chainLeg(S, id || 'wreck')], out = []; if (!L) return out;
    for (const k in L.need) {
      const v = this.need(S, L.need[k]);
      if (k === 'rating') { const have = this.rating(S); if (have < v) out.push({ what: 'rating', need: v, have }); }
      else if (DEFS[k]) { const have = this.level(S, k); if (have < L.need[k]) out.push({ what: 'module', key: k, need: L.need[k], have }); }
      else if (CHAINS[k]) { const have = this.chainStep(S, k); if (have < L.need[k]) out.push({ what: 'chain', id: k, need: L.need[k], have }); }
      else { const d = DEPT_I[k], have = this.deptLevel(S, d); if (have < v) out.push({ what: 'dept', d, need: v, have }); }
    }
    return out;
  },
  /* put each chain's next one on the board when it is due (called by fillBoard) */
  sagaOffer(S) {
    if (!S.saga) return;
    for (const id in CHAINS) {
      const c = this.chain(S, id, true), leg = this.chainLeg(S, id); if (leg < 0 || S.t < c.at || this.sagaBusy(S, id) || this.sagaMissing(S, id).length) continue;
      const L = SAGA[leg], reward = { saga: leg }; if (L.money) reward.money = L.money;
      S.board.push({ id: S.ops.nextId++, kind: 'special', leg, min: L.min, fuel: L.fuel, chance: L.chance, reward, exp: 1e15 });
    }
  },
  /* it has been sent out: should it fail, it is offered again after it would have been back and SAGA_RETRY more */
  sagaOut(S, time, leg) { const c = this.chain(S, SAGA[leg] ? SAGA[leg].chain : 'wreck', true); c.at = S.t + time + SAGA_RETRY; },
  /* flown and unloaded: the look, the next one in a while */
  sagaDone(S, leg, ev) {
    const L = SAGA[leg]; if (!L || leg !== this.chainLeg(S, L.chain)) return;
    const C = CHAINS[L.chain], c = this.chain(S, L.chain, true), looks = !L.look ? [] : Array.isArray(L.look[0]) ? L.look : [L.look];
    for (const k of looks) this.grantLook(S, k[0], k[1]);
    if (C.loop) c.n = (c.n || 0) + 1; else c.step++;
    c.at = S.t + C.wait;
    if (ev) ev.push({ type: 'saga', leg, look: looks[0] || null });
    if (L.agent) this.recruit(S, L.agent, ev);                                  // a special operative comes home with it (js/staff.js OPERATIVES)
    if (L.frame) { S.frame.home = true; if (ev) ev.push({ type: 'frame' }); }   // the Iron Frame is ours: it cannot be lost again
  }
});
SIM.MIGRATE[7] = s => { s.v = 8; SIM.frameInit(s); s.look.frame = 'stock'; return s; };   // a save from before the Iron Frame
SIM.MIGRATE[6] = s => { s.v = 7; SIM.sagaInit(s); s.saga.at = s.t + SAGA_WAIT; return s; };   // a save from before the long game
