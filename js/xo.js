'use strict';
/* ===== Autopilot: how much the base does by itself (part of SIM: pure, deterministic) =====
   State: S.auto { mode, doc }. mode 'off': nothing is done for the player; 'assist' (the default): the dispatcher
   flies the contracts, the player chooses what to build; 'full': the executive officer (XO) also orders platforms
   and upgrades by a doctrine, so a base grows with no clicks at all. Selling is automatic in every mode.
   The XO thinks every XO_BEAT s of game time, never while away (time away is passive extraction only), keeps at
   most XO_JOBS jobs going, and only ever does what the player could: SIM.build / upgrade / buy at their prices. */
const PILOTS = ['off', 'assist', 'full'],
  XO_BEAT = 30,
  XO_JOBS = 2;
/* what a doctrine wants more of: a module's weight, shared out over the levels of it already standing */
const DOCTRINES = {
  balanced: {
    name: 'Balanced',
    w: {
      rig: 2.0,
      refinery: 1.6,
      storage: 1.4,
      matstore: 0.7,
      helipad: 1.6,
      hangar: 0.8,
      quarters: 1.5,
      workshop: 1.2,
      comms: 1.2,
      medbay: 0.8,
      defence: 0.8,
      dock: 1.2,
      boatyard: 0.5,
      dronebay: 0.4
    }
  },
  economy: {
    name: 'Economy',
    w: {
      rig: 3.0,
      refinery: 2.2,
      storage: 1.8,
      matstore: 0.9,
      helipad: 1.0,
      hangar: 0.5,
      quarters: 1.2,
      workshop: 1.4,
      comms: 0.8,
      medbay: 0.5,
      defence: 0.4,
      dock: 1.6,
      boatyard: 0.3,
      dronebay: 0.2
    }
  },
  aviation: {
    name: 'Aviation',
    w: {
      rig: 1.6,
      refinery: 2.0,
      storage: 1.2,
      matstore: 0.5,
      helipad: 3.0,
      hangar: 2.0,
      quarters: 1.8,
      workshop: 1.0,
      comms: 1.6,
      medbay: 1.2,
      defence: 0.6,
      dock: 1.0,
      boatyard: 0.4,
      dronebay: 0.4
    }
  },
  defence: {
    name: 'Defense',
    w: {
      rig: 1.8,
      refinery: 1.4,
      storage: 1.2,
      matstore: 0.5,
      helipad: 1.6,
      hangar: 0.8,
      quarters: 1.6,
      workshop: 1.0,
      comms: 1.0,
      medbay: 1.4,
      defence: 3.0,
      dock: 1.0,
      boatyard: 2.0,
      dronebay: 2.0
    }
  }
};

Object.assign(SIM, {
  pilotInit(S) {
    S.auto = { mode: 'assist', doc: 'balanced' };
  },
  /* the mode also sets the dispatcher (which the FLIGHTS card can still switch by itself) */
  setPilot(S, mode) {
    if (!PILOTS.includes(mode)) return { ok: false, why: 'unknown' };
    S.auto.mode = mode;
    S.ops.auto = mode !== 'off';
    return { ok: true };
  },
  /* a state where the two disagree (a save from before they were one): the dispatcher's switch is what the player last touched */
  pilotSync(S) {
    if (S.auto && S.ops && (S.auto.mode !== 'off') !== !!S.ops.auto) S.auto.mode = S.ops.auto ? 'assist' : 'off';
  },
  setDoctrine(S, doc) {
    if (!DOCTRINES[doc]) return { ok: false, why: 'unknown' };
    S.auto.doc = doc;
    return { ok: true };
  },
  /* the free sites next to the base, the nearest to the command platform first */
  xoSites(S) {
    const out = [],
      seen = new Set();
    for (const c of S.cells)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        const i = c.i + a,
          j = c.j + b,
          k = i + ',' + j;
        if (seen.has(k) || this.at(S, i, j)) continue;
        seen.add(k);
        out.push({ i, j });
      }
    return out.sort((p, q) => p.i * p.i + p.j * p.j - (q.i * q.i + q.j * q.j) || p.i - q.i || p.j - q.j);
  },
  /* what the XO would do next: { act: 'build' | 'upgrade', key, i, j, r (canBuild / canUpgrade's answer), score } or
     null. Everything that could be done — its requirements met, its materials within what the store can hold — is
     scored: the doctrine's weight over the levels of that module standing, cheaper things a little ahead. The best
     is saved up for, unless something nearly as good can be paid for now. */
  xoPlan(S) {
    const W = DOCTRINES[S.auto.doc].w,
      L = {},
      cap = this.cap(S),
      sites = this.xoSites(S),
      all = [];
    for (const c of S.cells) L[c.key] = (L[c.key] || 0) + (c.job ? c.job.to : c.lvl);
    const can = r => r.ok || (r.why === 'cost' && r.cost.mat <= cap.mat * this.matKeep(S)); // no more than the stock kept can ever be bought (SIM.buy)
    const put = (act, key, i, j, r, w) => {
      if (w > 0 && can(r))
        all.push({
          act,
          key,
          i,
          j,
          r,
          score: w / (1 + (L[key] || 0)) / Math.pow(r.cost.money + r.cost.mat * PRICE.mat + 100, 0.3)
        });
    };
    for (const key in W)
      for (const s of sites) {
        const r = this.canBuild(S, s.i, s.j, key);
        if (r.why === 'pier') continue;
        put('build', key, s.i, s.j, r, W[key]);
        break;
      }
    for (const c of S.cells)
      if (c.lvl > 0 && c.lvl < 3 && !c.job)
        put(
          'upgrade',
          c.key,
          c.i,
          c.j,
          this.canUpgrade(S, c.i, c.j),
          c.key === 'command' ? (S.cells.length >= this.limit(S) - 1 ? 4 : 0.5) : (W[c.key] || 0) * 0.8
        ); // what a doctrine does not name (the lighthouse) is the player's to build
    if (!all.length) return null;
    all.sort((a, b) => b.score - a.score || a.i - b.i || a.j - b.j);
    const pays = o => o.r.ok || S.res.money >= o.r.cost.money + Math.max(0, o.r.cost.mat - S.res.mat) * PRICE.mat; // short of materials only: they can be bought
    return pays(all[0])
      ? all[0]
      : all.find(o => o.score >= all[0].score * 0.6 && pays(o)) || Object.assign(all[0], { wait: true });
  },
  /* a free bay is filled when the money for it is twice there (building comes first): a transport first, then by
     what the platform's level allows and what the fleet is short of */
  xoHeli(S, ev) {
    for (const c of S.cells) {
      if (c.down || this.based(S, c).length >= this.bays(c) || c.key === 'command') continue;
      const n = t => S.helis.filter(h => h.type === t).length,
        ok = t => c.lvl >= HELI_LVL[t];
      const type =
        ok('attack') && !n('attack') && (S.auto.doc === 'defence' || n('medium') > 1)
          ? 'attack'
          : ok('heavy') && n('heavy') * 2 < n('medium')
            ? 'heavy'
            : n('medium') <= n('light')
              ? 'medium'
              : 'light';
      const cost = this.heliCost(S, type);
      if (S.res.money < cost.money * 2 || S.res.mat < cost.mat) return;
      this.buyHeli(S, c.i, c.j, type, ev);
      return;
    }
  },
  /* on the XO's beat: one order at most */
  xoStep(S, ev) {
    if (S.auto && S.auto.mode !== 'off' && S.raid && Math.abs(S.t / XO_BEAT - Math.round(S.t / XO_BEAT)) < 1e-6)
      this.fixStep(S, ev); // damage control: assist too
    if (!S.auto || S.auto.mode !== 'full' || Math.abs(S.t / XO_BEAT - Math.round(S.t / XO_BEAT)) > 1e-6) return;
    this.xoHeli(S, ev);
    if (S.cells.filter(c => c.job).length >= XO_JOBS) return;
    const o = this.xoPlan(S);
    if (!o || o.wait) return;
    const short = Math.ceil(o.r.cost.mat - S.res.mat);
    if (short > 0) this.buy(S, short);
    const r = o.act === 'build' ? this.build(S, o.i, o.j, o.key) : this.upgrade(S, o.i, o.j);
    if (r.ok)
      ev.push({
        type: 'ordered',
        act: o.act,
        key: o.key,
        i: o.i,
        j: o.j,
        lvl: o.act === 'build' ? 1 : this.at(S, o.i, o.j).job.to
      });
  }
});
SIM.MIGRATE[3] = s => {
  s.v = 4;
  SIM.pilotInit(s);
  return s;
}; // a save from before the autopilot: assist, as it played
