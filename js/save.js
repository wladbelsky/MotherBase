'use strict';
/* ===== SAVE: the state in localStorage, so that nothing short of clearing the browser's data loses the game =====
   - Two slots, written in turn (mb.a / mb.b): each an envelope { seq, at, v, sum, data } with a checksum over data.
     Loading takes the valid one with the higher seq, so a write cut short costs at most the last 15 seconds.
   - Snapshots: one a day (the last 7 kept), one a week (4 kept), one before every schema migration (3 kept).
   - A save that cannot be read is never overwritten by a new game: it is set aside (mb.corrupt.<time>) and the
     newest snapshot is loaded.
   - Export / import as a code ("MB1.<base64>.<checksum>") for moving a game between a local project and its Workshop
     copy, or another PC.
   No Date and no localStorage of its own: the time (ms) is passed in and the storage is SAVE.store (anything with
   getItem / setItem / removeItem / key / length — the tests run it in Node on a Map). */
const SAVE = {
  store: null,
  P: 'mb.',
  seq: 0,
  last: null, // last: the data string last written (skip unchanged writes)
  KEEP: { d: 7, w: 4, m: 3, corrupt: 3 },
  /* schema migrations: MIGRATIONS[v] takes a state of version v to v + 1 */
  MIGRATIONS: {},

  use(store) {
    this.store = store;
    this.seq = 0;
    this.last = null;
    return this;
  },
  sum(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  },
  keys(prefix) {
    const out = [];
    for (let i = 0; i < this.store.length; i++) {
      const k = this.store.key(i);
      if (k && k.startsWith(this.P + prefix)) out.push(k);
    }
    return out.sort();
  },
  put(key, env) {
    try {
      this.store.setItem(key, JSON.stringify(env));
      return this.read(key) !== null;
    } catch (e) {
      return false;
    }
  }, // read back: a full or broken storage shows at once
  /* an envelope from a key, or null when it is missing or does not check out */
  read(key) {
    try {
      const raw = this.store.getItem(key);
      if (!raw) return null;
      const e = JSON.parse(raw);
      if (!e || typeof e.data !== 'string' || e.sum !== this.sum(e.data) || !Number.isFinite(e.seq)) return null;
      const state = JSON.parse(e.data);
      return { seq: e.seq, at: e.at, v: e.v, state, key };
    } catch (e) {
      return null;
    }
  },
  envelope(S, now) {
    const data = JSON.stringify(S);
    return { seq: this.seq, at: now, v: S.v, sum: this.sum(data), data };
  },

  /* write the state (to the slot not written last); a snapshot when the day's / the week's is missing.
     Returns false when nothing changed or the storage refused. */
  write(S, now, force) {
    if (!this.store) return false;
    const data = JSON.stringify(S);
    if (!force && data === this.last) return false;
    this.seq++;
    const env = { seq: this.seq, at: now, v: S.v, sum: this.sum(data), data };
    if (!this.put(this.P + (this.seq % 2 ? 'a' : 'b'), env)) {
      this.seq--;
      return false;
    }
    this.last = data;
    const day = Math.floor(now / 86400000),
      week = Math.floor((day + 3) / 7);
    this.snapshot('d', String(day), env);
    this.snapshot('w', String(week), env);
    return true;
  },
  /* keep one snapshot per id of a kind (the first of the day stays: the state the day began with), prune the oldest */
  snapshot(kind, id, env, replace) {
    const key = this.P + 'snap.' + kind + '.' + id.padStart(8, '0');
    if (!replace && this.store.getItem(key)) return;
    this.put(key, env);
    // the oldest go, by the time they were taken (not by name: 'import.…' sorts before 'reset.…'); never the one just written
    const all = this.keys('snap.' + kind + '.')
      .map(k => {
        let at = 0;
        try {
          at = JSON.parse(this.store.getItem(k)).at || 0;
        } catch (e) {
          /* unreadable: the first to go */
        }
        return { k, at };
      })
      .sort((a, b) => a.at - b.at || (a.k < b.k ? -1 : 1));
    while (all.length > this.KEEP[kind]) this.store.removeItem(all.splice(all[0].k === key ? 1 : 0, 1)[0].k);
  },
  /* every snapshot, newest first: { key, kind, at, state } (for the Save tab) */
  snapshots() {
    return this.keys('snap.')
      .map(k => {
        const e = this.read(k);
        return e && { key: k, kind: k.split('.')[2], at: e.at, seq: e.seq, state: e.state };
      })
      .filter(Boolean)
      .sort((a, b) => b.at - a.at);
  },

  /* load the newest state that checks out: { state, from: 'slot' | 'snapshot' | null, recovered, migrated }.
     state is null when there is nothing to load (a first start). `valid` (SIM.valid) guards against a well-formed
     envelope around a state that cannot run. */
  load(now, valid) {
    if (!this.store) return { state: null, from: null };
    const ok = e => e && (!valid || valid(this.migrated(e.state)));
    const slots = [this.read(this.P + 'a'), this.read(this.P + 'b')];
    const had = [this.P + 'a', this.P + 'b'].some(k => {
      try {
        return !!this.store.getItem(k);
      } catch (e) {
        return false;
      }
    });
    let best = slots.filter(ok).sort((a, b) => b.seq - a.seq)[0],
      from = 'slot',
      recovered = false;
    // a slot that is there but unreadable is set aside, never thrown away; then the newest snapshot
    if (had && slots.some((e, i) => !ok(e) && this.store.getItem(this.P + 'ab'[i]))) this.setAside(now);
    if (!best) {
      best = this.keys('snap.')
        .map(k => this.read(k))
        .filter(ok)
        .sort((a, b) => b.at - a.at)[0];
      if (best) {
        from = 'snapshot';
        recovered = true;
      } else return { state: null, from: null, recovered: had };
    }
    this.seq = Math.max(this.seq, ...slots.filter(Boolean).map(e => e.seq), best.seq);
    const v0 = best.state.v;
    if (this.needsMigration(best.state))
      this.snapshot('m', v0 + '.' + now, {
        seq: best.seq,
        at: now,
        v: v0,
        sum: this.sum(JSON.stringify(best.state)),
        data: JSON.stringify(best.state)
      });
    const state = this.migrated(best.state);
    return { state, from, recovered, migrated: state.v !== v0 };
  },
  needsMigration(S) {
    return !!this.MIGRATIONS[S.v];
  },
  migrated(S) {
    let s = S;
    try {
      while (s && this.MIGRATIONS[s.v]) {
        const v = s.v;
        s = this.MIGRATIONS[v](JSON.parse(JSON.stringify(s)));
        if (!s || s.v === v) break;
      }
    } catch (e) {
      return null;
    }
    return s;
  }, // a state a migration chokes on is a broken one
  /* keep the unreadable slots as they are under another name */
  setAside(now) {
    for (const s of 'ab') {
      try {
        const raw = this.store.getItem(this.P + s);
        if (raw) this.store.setItem(this.P + 'corrupt.' + now + '.' + s, raw);
      } catch (e) {
        /* storage full: they stay where they are */
      }
    }
    const all = this.keys('corrupt.');
    while (all.length > this.KEEP.corrupt * 2) this.store.removeItem(all.shift());
  },
  /* bring a snapshot back: the present state is snapshotted first, then the snapshot becomes the save (null, and
     nothing touched, when the snapshot is missing, will not migrate or is not `valid`) */
  restore(key, current, now, valid) {
    const e = this.read(key);
    if (!e) return null;
    const state = this.migrated(e.state);
    if (!state || (valid && !valid(state))) return null; // one that cannot run changes nothing
    if (current) this.snapshot('m', 'restore.' + now, this.envelope(current, now));
    this.write(state, now, true);
    return state;
  },
  /* start over: the present state is kept as a snapshot, the slots go */
  reset(current, now) {
    if (current) this.snapshot('m', 'reset.' + now, this.envelope(current, now));
    for (const s of 'ab') this.store.removeItem(this.P + s);
    this.last = null;
  },

  /* ---- the save as a code ---- */
  b64(s) {
    return btoa(unescape(encodeURIComponent(s)));
  },
  unb64(s) {
    return decodeURIComponent(escape(atob(s)));
  },
  exportCode(S) {
    const data = JSON.stringify(S);
    return 'MB1.' + this.b64(data) + '.' + this.sum(data);
  },
  /* { state } or { error: 'format' | 'checksum' | 'state' }; whitespace a paste may bring is ignored */
  importCode(code, valid) {
    const m = /^MB1\.([A-Za-z0-9+/=]+)\.([0-9a-f]{8})$/.exec(String(code || '').replace(/\s+/g, ''));
    if (!m) return { error: 'format' };
    let data;
    try {
      data = this.unb64(m[1]);
    } catch (e) {
      return { error: 'format' };
    }
    if (this.sum(data) !== m[2]) return { error: 'checksum' };
    let state;
    try {
      state = this.migrated(JSON.parse(data));
    } catch (e) {
      return { error: 'state' };
    }
    return valid && !valid(state) ? { error: 'state' } : { state };
  }
};
/* the state's own migrations (js/sim.js, js/ops.js) */
if (typeof SIM !== 'undefined' && SIM.MIGRATE) Object.assign(SAVE.MIGRATIONS, SIM.MIGRATE);
