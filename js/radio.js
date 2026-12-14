'use strict';
/* ===== RADIO: the feed at the bottom of the screen — what the base is doing, in a line each, with names =====
   Made from the events SIM returns (GAME.events; GAME.evN counts them all), a few seconds a line, three lines at
   most, the older ones dimmer. It stays when the rest of the interface fades away. English only. Looks only: it
   reads the state and writes nothing. Events from the time away are not read out (stage 7 sums them up). */
/* what the radio adds when a chain's last leg is flown */
const SAGA_SAID = {
  rush: 'The well is ours: its oil flows in from now on.',
  drift: 'It is moored next to the base: room for one more platform.',
  flag: 'The captured boat joins the patrol, still flying her old flag.',
  hunt: 'She needs a pen: you can build one now.',
  lift: 'You can build the elevator now.',
  prove: 'Every department passed its test: you can build a training ground now.',
  names: 'You can build the memorial now.'
};
const RADIO = {
  on: false,
  el: null,
  cur: 0,
  q: [],
  lines: [],
  gap: 0,
  html: '',
  HOLD: 9,
  GAP: 1.4,
  MAX: 3,
  init() {
    if (!GAME.on || QS.get('hud') === '0') return;
    this.el = document.getElementById('radio');
    this.cur = GAME.evN;
    this.on = true;
  },
  nm(S, id) {
    const p = SIM.who(S, id);
    return p ? SIM.person(p) : null;
  },
  list(S, ids, f) {
    const a = ids
      .map(id => this.nm(S, id))
      .filter(Boolean)
      .map(f);
    return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  },
  /* an event as a line (null: not worth one) */
  text(S, e) {
    const H = e.heli && HELI[e.heli].name,
      sn = e.kind === 'special' && sagaName(e),
      K = e.kind && (e.kind === 'special' ? 'special contract' + (sn ? ' ' + sn : '') : contractName(e).toLowerCase()),
      lead = e.crew && e.crew.length ? this.nm(S, e.crew[0]) : null;
    const more = this.rest(S, e);
    if (more) return more;
    switch (e.type) {
      case 'launch': {
        const tm =
          e.team && e.team.length
            ? ` ${this.list(S, e.team, n => n.last)} from ${DEPTS[(SIM.who(S, e.team[0]) || { d: 0 }).d].name} on board.`
            : '';
        return (lead ? `${lead.call} takes off in the ${H} — ${K}.` : `The ${H} takes off — ${K}.`) + tm;
      }
      case 'landed':
        return e.ok
          ? lead
            ? `${lead.call} is back on deck.`
            : `The ${H} is back on deck.`
          : `The ${H} is back damaged — the ${K} failed.`;
      case 'unloaded': {
        const r = e.reward || {};
        return !e.ok
          ? null
          : r.mat
            ? `Unloaded: ${r.mat} materials.`
            : r.intel
              ? `Survey done: new intel${r.money ? `, $${fmt(r.money)} paid` : ''}.`
              : r.money && !r.people
                ? `Contract paid: $${fmt(r.money)}.`
                : null;
      }
      case 'built':
        return `${DEFS[e.key].name} is built.`;
      case 'upgraded':
        return `${DEFS[e.key].name} upgraded to level ${e.lvl}.`;
      case 'hired': {
        if (e.ids.length === 1) {
          const p = SIM.who(S, e.ids[0]),
            n = p && SIM.person(p);
          return n ? `Welcome aboard: ${n.name} “${n.call}” — ${DEPTS[p.d].name}.` : null;
        }
        return `${e.ids.length} new recruits aboard: ${this.list(S, e.ids.slice(0, 4), n => n.last)}${e.ids.length > 4 ? ' and others' : ''}.`;
      }
      case 'wounded':
        return e.raid ? null : `${this.list(S, e.ids, n => n.name)} taken to the medbay.`;
      case 'recovered': {
        const n = this.nm(S, e.id);
        return n ? `${n.name} is back on duty.` : null;
      }
      case 'dismissed':
        return `${SIM.person(e).name} has left the base.`;
      case 'promoted': {
        const n = this.nm(S, e.id);
        return n ? `${n.name} promoted to ${GRADES[e.g - 1]}.` : null;
      }
      case 'saga': {
        const L = SAGA[e.leg];
        return (
          `Special contract done — ${L.name}.` +
          (e.look
            ? ` ${LOOKS[e.look[0]][e.look[1]].name} paint unlocked.`
            : SAGA_SAID[L.chain] && SIM.chainDone(S, L.chain)
              ? ' ' + SAGA_SAID[L.chain]
              : L.chain === 'haul'
                ? ' Everything costs a little less from now on.'
                : '')
        );
      }
      case 'frame':
        return 'All hands: the Iron Frame is coming home.';
      case 'operative':
        return OPERATIVES[e.key] ? OPERATIVES[e.key].hail : null;
      case 'shipin':
        return 'Supply ship has docked.';
      case 'shipout':
        return e.oil ? `Supply ship left with ${fmt(e.oil)} oil — $${fmt(e.money)}.` : 'Supply ship has left.';
      case 'dept': {
        const nw = SIM.deptOpens(S, e.d)
          .filter(o => o.need === e.lvl)
          .map(o => o.name);
        return `${DEPTS[e.d].name} is now level ${e.lvl}.` + (nw.length ? ` New contracts: ${nw.join(', ')}.` : '');
      }
      case 'repelled':
      case 'breach':
        return e.said ? this.raidLine(e) : null; // a wave is decided when it starts: RAID says how it went when that has been seen
    }
    return null;
  },
  raidLine(e) {
    switch (e.type) {
      case 'repelled':
        return `Raid stopped${e.streak > 1 ? ` — ${e.streak} in a row` : ''}. Salvage: $${fmt(e.salvage.money)}, ${e.salvage.mat} materials.`;
      case 'breach':
        return !e.loss
          ? 'They got through — a few burn marks, nothing serious.'
          : e.loss.type === 'module'
            ? `${DEFS[e.loss.key].name} is hit and damaged.`
            : `The ${HELI[e.loss.heli].name} is hit on its pad.`;
    }
    return null;
  },
  rest(S, e) {
    switch (e.type) {
      case 'demolished':
        return (
          `${DEFS[e.key].name} dismantled` +
          (e.money || e.mat ? `: $${fmt(e.money)} and ${e.mat} materials back.` : '.')
        );
      case 'turned':
        return `${DEFS[e.key].name} turned: its pier now faces ${['south', 'east', 'north', 'west'][e.r]}.`;
      case 'moved':
        return `The ${HELI[e.heli].name} is moving to ${DEFS[SIM.at(S, e.i, e.j) ? SIM.at(S, e.i, e.j).key : 'helipad'].name.toLowerCase()} ${e.i}, ${e.j}.`;
      case 'sold':
        return `The ${HELI[e.heli].name} is sold: $${fmt(e.money)}.`;
      case 'bought':
        return `A new ${HELI[e.heli].name} joins the fleet.`;
      case 'flak':
        return `The ${HELI[e.heli].name} was hit flying through the raid — coming back damaged.`;
      case 'repaired':
        return `${DEFS[e.key].name} is repaired.`;
      case 'ordered':
        return e.act === 'repair'
          ? `Damage control: repairing the ${DEFS[e.key].name.toLowerCase()}.`
          : e.act === 'build'
            ? `XO: a ${DEFS[e.key].name.toLowerCase()} platform ordered.`
            : `XO: ${DEFS[e.key].name} going up to level ${e.lvl}.`;
    }
    return null;
  },
  say(s) {
    if (s) this.q.push(s);
  },
  update(dt) {
    if (!this.on) return;
    while (this.cur < GAME.evN) {
      const k = GAME.events.length - (GAME.evN - this.cur);
      this.cur++;
      if (k >= 0) this.say(this.text(GAME.S, GAME.events[k]));
    }
    if (this.q.length > 6) this.q.splice(0, this.q.length - 6); // a burst: the newest are kept
    for (const l of this.lines) l.t += dt;
    while (this.lines.length && this.lines[0].t > this.HOLD) this.lines.shift();
    if ((this.gap -= dt) <= 0 && this.q.length) {
      const d = new Date();
      this.lines.push({
        s: this.q.shift(),
        t: 0,
        at: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
      });
      if (this.lines.length > this.MAX) this.lines.shift();
      this.gap = this.GAP;
    }
    const h = this.lines
      .map(
        (l, i) =>
          `<div class="${i === this.lines.length - 1 ? 'new' : ''}${l.t > this.HOLD - 1 ? ' out' : ''}"><i>${l.at}</i>${l.s}</div>`
      )
      .join('');
    if (h !== this.html) {
      this.html = h;
      this.el.innerHTML = h;
    }
    const bot = CFG.we ? CFG.hudBottom + 14 : innerWidth <= 760 ? 98 : 56;
    if (bot !== this.bot) {
      this.bot = bot;
      this.el.style.bottom = bot + 'px';
    } // in a browser: just over the buttons (two rows of them on a phone); followed as the window turns
  }
};
