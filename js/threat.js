'use strict';
/* ===== Raids, as the game counts them (part of SIM: pure, deterministic) =====
   Music brings raids (js/audio.js arms, js/raid.js shows them); what a wave does to the base is decided here.
   State: S.raid { mode, max, rng, log [{ t (ms), v }], waves, repelled, streak, alert }, a cell's `down` (knocked
   out: it gives nothing until repaired), a helicopter's `hit` (damaged on its pad: in 'repair').
   A wave (raidWave, once per wave, when it starts): held off with the chance repelChance — the defences against the
   threat, which grows with the base's worth — and then it pays salvage, more on a streak; or it gets through, and
   in the mode 'losses' something is lost **if the day's budget allows**: at most so many losses (the progression's `raids`: 1–4) in any 24 h of
   real time, worth at most RAID_SHARE of the base together. Past the budget, and in the mode 'cosmetic', a breach
   harms nothing. The command platform is never hit; levels and platforms are never lost; nothing here can make
   money negative. Its own random stream (S.raid.rng). */
const RAID_MODES = ['off', 'cosmetic', 'losses'],
  RAID_DAY = 86400000,
  RAID_SHARE = 0.05;
const REPAIR_K = { money: 0.15, mat: 0.1, time: 0.25 }; // a repair against what the module's levels cost
const RAID_RUSH = 0.75,
  RAID_FLAK = 0.3; // a sortie sent out under a raid takes this share of its time; the chance a helicopter crossing a raid is hit, with no defences at all
const HELI_PRICE = { light: 300, medium: 600, heavy: 1500, attack: 1200 },
  HELI_DOWN = 6; // a hit helicopter: this to mend, HELI_DOWN × the usual repair time

Object.assign(SIM, {
  raidInit(S) {
    S.raid = {
      mode: 'losses',
      rng: (S.created ^ 0x27d4eb2f) >>> 0 || 1,
      log: [],
      waves: 0,
      repelled: 0,
      streak: 0,
      alert: false
    };
  },
  rrand(S) {
    let s = (S.raid.rng = (S.raid.rng + 0x6d2b79f5) | 0);
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  setRaids(S, mode) {
    if (!RAID_MODES.includes(mode)) return { ok: false, why: 'unknown' };
    S.raid.mode = mode;
    if (mode === 'off') S.raid.alert = false;
    return { ok: true };
  },
  /* the losses a day: the progression's (the user, 2026-12-03: no setting of its own) */
  raidMax(S) {
    return this.prog(S).raids;
  },
  /* flights go out quicker under a raid — where there is something to lose (the mode 'losses'), and the risk with it */
  raidRush(S) {
    return !!S.raid && S.raid.alert && S.raid.mode === 'losses';
  },
  /* the sirens: while they sound nothing new takes off (set by the view for the length of a wave; never kept over a restart) */
  raidAlert(S, on) {
    S.raid.alert = !!on && S.raid.mode !== 'off';
    return { ok: true };
  },
  /* how strong they come, and what stands against them */
  threat(S) {
    return 1 + Math.log2(1 + this.worth(S) / 4000);
  },
  defence(S) {
    return (
      this.sum(S, 'guard') +
      this.sum(S, 'guard0') +
      0.5 * this.deptEff(this.deptLevel(S, 'sec')) +
      S.helis.filter(h => HELI[h.type].combat && h.st === 'ready').length +
      this.frameGuard(S) +
      this.prizeGuard(S)
    );
  },
  repelChance(S) {
    const d = this.defence(S);
    return Math.min(0.97, 0.25 + (0.72 * d) / (d + this.threat(S)));
  },
  /* what a knocked-out module costs to put right: a share of what its levels cost (the platform's base not counted) */
  repairCost(S, c) {
    const d = DEFS[c.key],
      p = this.prog(S);
    let money = 0,
      mat = 0;
    for (let l = 0; l < c.lvl; l++) {
      money += d.money[l];
      mat += d.mat[l];
    }
    return {
      money: this.round(Math.max(20, money * REPAIR_K.money) * p.cost),
      mat: this.round(Math.max(5, mat * REPAIR_K.mat) * p.cost),
      time: Math.ceil(Math.max(60, d.time[c.lvl - 1] * REPAIR_K.time) * p.time)
    };
  },
  /* the day's budget at `now`: { left (losses), value (what they may still be worth) } — entries a day old drop out
     (a clock set back leaves them in: fewer losses, never more) */
  raidBudget(S, now) {
    const R = S.raid;
    R.log = R.log.filter(e => now - e.t < RAID_DAY);
    return {
      left: Math.max(0, this.raidMax(S) - R.log.length),
      value: Math.max(0, this.worth(S) * RAID_SHARE - R.log.reduce((s, e) => s + e.v, 0))
    };
  },
  /* a wave begins: decide it. { ok, repelled, n (how many come), salvage | loss } — loss: { type: 'module', i, j,
     key } | { type: 'heli', id, heli } | null (a breach that harmed nothing) */
  raidWave(S, now, ev) {
    const R = S.raid;
    if (R.mode === 'off') return { ok: false, why: 'off' };
    const th = this.threat(S),
      n = 2 + Math.min(6, Math.floor(th * 0.7 + this.rrand(S) * 2)),
      repelled = this.rrand(S) < this.repelChance(S);
    R.waves++;
    if (repelled) {
      R.repelled++;
      R.streak++;
      const k = 1 + Math.min(R.streak - 1, 10) * 0.1,
        salvage = { money: Math.round((30 + this.worth(S) * 0.003) * k), mat: Math.round((2 + th * 2) * k) };
      this.credit(S, salvage);
      if (ev) ev.push({ type: 'repelled', n, salvage, streak: R.streak });
      return { ok: true, repelled, n, salvage };
    }
    R.streak = 0;
    const loss = R.mode === 'losses' ? this.raidLoss(S, now, ev) : null;
    if (ev) ev.push({ type: 'breach', n, loss });
    return { ok: true, repelled, n, loss };
  },
  /* something is lost, if the budget has room for it: a module out of action (some of its people hurt) or a
     helicopter hit on its pad */
  raidLoss(S, now, ev) {
    const b = this.raidBudget(S, now);
    if (b.left <= 0) return null;
    const mods = S.cells
      .filter(c => c.key !== 'command' && c.lvl > 0 && !c.down && !c.job)
      .map(c => ({ c, v: this.repairCost(S, c) }))
      .map(o => ({ c: o.c, v: o.v.money + o.v.mat * PRICE.mat }))
      .filter(o => o.v <= b.value);
    const helis = S.helis.filter(h => h.st === 'ready' && HELI_PRICE[h.type] * this.prog(S).cost <= b.value);
    if (!mods.length && !helis.length) return null;
    if (helis.length && (!mods.length || this.rrand(S) < 0.3)) {
      const h = helis[Math.floor(this.rrand(S) * helis.length)],
        v = HELI_PRICE[h.type] * this.prog(S).cost,
        pay = Math.min(S.res.money, v);
      S.res.money -= pay;
      h.st = 'repair';
      h.hit = true;
      h.c = null;
      h.t = Math.ceil((REPAIR * HELI_DOWN * this.prog(S).time) / this.best(S, 'heal', 1));
      S.raid.log.push({ t: now, v });
      return { type: 'heli', id: h.id, heli: h.type, paid: pay };
    }
    const o = mods[Math.floor(this.rrand(S) * mods.length)],
      c = o.c;
    c.down = true;
    S.raid.log.push({ t: now, v: o.v });
    const d = DEPT_I[DEPT_OF[c.key]],
      crew = S.staff.filter(p => p.d === d && !p.w && !this.flying(S, p.id) && !this.tough(p)),
      hurt = [];
    for (let k = Math.min(crew.length, 1 + Math.floor(this.rrand(S) * 2)); k > 0; k--) {
      const p = crew.splice(Math.floor(this.rrand(S) * crew.length), 1)[0];
      p.w = Math.ceil((WOUND * this.prog(S).time) / (this.best(S, 'heal', 1) * this.deptMul(S, 'med')));
      hurt.push(p.id);
    }
    if (hurt.length && ev) ev.push({ type: 'wounded', ids: hurt, raid: true }); // raid: not read out before the hit is seen
    this.deptCheck(S, ev);
    return { type: 'module', i: c.i, j: c.j, key: c.key };
  },
  /* a helicopter leaving or coming home through a raid may be hit: the sortie fails, it lands damaged, its crew is
     hurt. Only in the mode 'losses', and only while the day's budget has room — the same budget as every loss. */
  raidFlak(S, h, ev) {
    if (S.raid.mode !== 'losses' || !h.c || !h.c.ok) return false;
    if (this.rrand(S) >= (RAID_FLAK * (1 - this.repelChance(S))) / 0.75) return false;
    const now = S.lastSeen,
      b = this.raidBudget(S, now),
      v = HELI_PRICE[h.type] * this.prog(S).cost;
    if (b.left <= 0 || v > b.value) return false;
    h.c.ok = false;
    h.c.flak = true;
    S.raid.log.push({ t: now, v });
    if (ev) ev.push({ type: 'flak', id: h.id, heli: h.type });
    return true;
  },
  /* put a knocked-out module right: paid at once, back in action when the job is done */
  canRepair(S, i, j) {
    const c = this.at(S, i, j);
    if (!c || !c.down) return { ok: false, why: 'empty' };
    if (c.job) return { ok: false, why: 'busy' };
    const cost = this.repairCost(S, c);
    if (!this.afford(S, cost)) return { ok: false, why: 'cost', cost };
    return { ok: true, cost, time: cost.time };
  },
  repair(S, i, j) {
    const r = this.canRepair(S, i, j);
    if (!r.ok) return r;
    S.res.money -= r.cost.money;
    S.res.mat -= r.cost.mat; // not counted into the base's worth
    this.at(S, i, j).job = { to: this.at(S, i, j).lvl, left: r.time, total: r.time, fix: true };
    return r;
  },
  /* damage control (autopilot assist and full): the first knocked-out module that can be paid for is repaired */
  fixStep(S, ev) {
    for (const c of S.cells)
      if (c.down && !c.job) {
        const r = this.repair(S, c.i, c.j);
        if (r.ok) {
          if (ev) ev.push({ type: 'ordered', act: 'repair', key: c.key, i: c.i, j: c.j, lvl: c.lvl });
          return;
        }
      }
  }
});
SIM.MIGRATE[4] = s => {
  s.v = 5;
  SIM.raidInit(s);
  return s;
}; // a save from before the raids
