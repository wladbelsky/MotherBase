'use strict';
/* ===== Looks: colour schemes and camouflage, what is unlocked and what is chosen (part of SIM: pure) =====
   State: S.look { base, heli (colour schemes), camo, camoH (camouflage: the platforms', the helicopters'), got
   ['slot.id', …] (bought, or given by a special contract) }. Four slots, each a list in LOOKS; an entry is free, or
   opens at a milestone (`need`: platforms standing, contracts flown, raids held, days the game has run, the base's
   rating — scaled by the difficulty like every threshold), is the reward of a special contract (`special`), or is bought (`price`, money only, not counted into the base's worth).
   Looks only: nothing here changes a number of the game. The view is js/paint.js.
   A scheme: `pal` — values for the paint roles of the kit's PAL (leg, white, sand, olive, orange, green…); a
   helicopter scheme: C / C2 / T for every type ('stock' keeps each type's own). A camouflage: a `style` (blotch,
   splinter, stripes, dazzle, digital, weather, wave, spots, mist, bands, leopard), two tones, a scale — no colours
   of its own; `sw` are a scheme's swatch colours in the card (a camouflage's are worked out: camoTones). */
const LOOK_SLOTS = ['base', 'heli', 'camo', 'camoH', 'frame'];
const LOOKS = {
  /* the buildings (`white`) are white in about a quarter of the schemes only — the yard's own, Arctic, Flagship (Desert's pale sand is left as it is); a grey counts as a white
     (the user, 2026-12-04: nearly every scheme had the same pale buildings) */
  base: {
    stock: { name: 'Yard yellow', free: true, pal: {}, sw: [0xd2a021, 0xd6d9d2, 0xe2691c] },
    slate: {
      name: 'Slate',
      free: true,
      pal: { leg: 0x5d6670, white: 0x6b88a0, sand: 0x566f85, orange: 0xd9a441 },
      sw: [0x5d6670, 0x6b88a0, 0xd9a441]
    },
    arctic: {
      name: 'Arctic',
      free: true,
      pal: { leg: 0xe4e7ea, white: 0xf0f2f3, sand: 0xcfd8de, orange: 0xc23b2e, green: 0x2a6f8f },
      sw: [0xe4e7ea, 0xcfd8de, 0xc23b2e]
    },
    coral: {
      name: 'Coral',
      need: { platforms: 12 },
      pal: { leg: 0xb5412d, white: 0x4fb3a3, sand: 0x3b9486, orange: 0xf2d9b0 },
      sw: [0xb5412d, 0x4fb3a3, 0xf2d9b0]
    },
    navy: {
      name: 'Navy',
      need: { flown: 50 },
      pal: { leg: 0x1c2a3c, white: 0x3d5a80, sand: 0x314a6b, orange: 0xdcae1e, olive: 0x3d4a5c },
      sw: [0x1c2a3c, 0x3d5a80, 0xdcae1e]
    },
    desert: {
      name: 'Desert',
      price: 20000,
      pal: { leg: 0xb9a171, white: 0xd9cba6, sand: 0xc4a878, orange: 0x8a5a2c, olive: 0x8c7d52 },
      sw: [0xb9a171, 0xd9cba6, 0x8a5a2c]
    },
    signal: {
      name: 'Signal',
      need: { repelled: 20 },
      pal: { leg: 0xe2691c, white: 0xf0c818, sand: 0xd9ae12, orange: 0x1b1d20 },
      sw: [0xe2691c, 0xf0c818, 0x1b1d20]
    },
    flagship: {
      name: 'Flagship',
      need: { rating: 800 },
      pal: { leg: 0x1f3a5c, white: 0xf2f2ee, sand: 0xd6d9d2, orange: 0xc9a23a, olive: 0x2b4a6e },
      sw: [0x1f3a5c, 0xf2f2ee, 0xc9a23a]
    },
    ember: {
      name: 'Ember',
      special: true,
      pal: { leg: 0x2a2624, white: 0x4a4440, sand: 0x5a524c, orange: 0xff5a1f, olive: 0x3a3430, green: 0xff5a1f },
      sw: [0x2a2624, 0x4a4440, 0xff5a1f]
    },
    corsair: {
      name: 'Corsair',
      special: true,
      pal: { leg: 0x17181a, white: 0x8a211d, sand: 0x6e1a17, orange: 0xe6dfcf, olive: 0x26272a, green: 0xe6dfcf },
      sw: [0x17181a, 0x8a211d, 0xe6dfcf]
    },
    pink: {
      name: 'Flamingo',
      price: 50000,
      pal: { leg: 0xd9689a, white: 0xf5b3cf, sand: 0xe88fb6, orange: 0xf7f2ee, olive: 0xb8517f },
      sw: [0xd9689a, 0xf5b3cf, 0xf7f2ee]
    },
    midnight: {
      name: 'Midnight',
      need: { days: 7 },
      pal: { leg: 0x23272c, white: 0x3b4046, sand: 0x4b5158, orange: 0xdcae1e },
      sw: [0x23272c, 0x3b4046, 0xdcae1e]
    }
  },
  heli: {
    stock: { name: 'Fleet colors', free: true, sw: [0x4b5560, 0xd8dcd6, 0x55604a] },
    rescue: { name: 'Rescue', free: true, C: 0xd8dcd6, C2: 0xc2c7c2, T: 0xc23b2e, sw: [0xd8dcd6, 0xc2c7c2, 0xc23b2e] },
    olive: {
      name: 'Olive',
      need: { flown: 25 },
      C: 0x55604a,
      C2: 0x485240,
      T: 0x1b1d20,
      sw: [0x55604a, 0x485240, 0x1b1d20]
    },
    sea: {
      name: 'Sea gray',
      need: { repelled: 5 },
      C: 0x5f6b78,
      C2: 0x4f5a66,
      T: 0xd6d9d2,
      sw: [0x5f6b78, 0x4f5a66, 0xd6d9d2]
    },
    sand: {
      name: 'Sand',
      need: { platforms: 10 },
      C: 0xb9a171,
      C2: 0xa08a5c,
      T: 0x5a4a2c,
      sw: [0xb9a171, 0xa08a5c, 0x5a4a2c]
    },
    black: { name: 'Night', price: 15000, C: 0x26292d, C2: 0x1e2023, T: 0xdcae1e, sw: [0x26292d, 0x1e2023, 0xdcae1e] },
    yard: {
      name: 'Yard yellow',
      need: { platforms: 6 },
      C: 0xd2a021,
      C2: 0xb98a18,
      T: 0x1b1d20,
      sw: [0xd2a021, 0xb98a18, 0x1b1d20]
    },
    polar: {
      name: 'Polar',
      need: { days: 2 },
      C: 0xeef0f1,
      C2: 0xcfd8de,
      T: 0x2a6f8f,
      sw: [0xeef0f1, 0xcfd8de, 0x2a6f8f]
    },
    navy: {
      name: 'Navy blue',
      need: { flown: 40 },
      C: 0x25374d,
      C2: 0x1c2a3c,
      T: 0xdcae1e,
      sw: [0x25374d, 0x1c2a3c, 0xdcae1e]
    },
    coast: {
      name: 'Coast patrol',
      need: { repelled: 8 },
      C: 0xe8e9e4,
      C2: 0xe2691c,
      T: 0x25374d,
      sw: [0xe8e9e4, 0xe2691c, 0x25374d]
    },
    signal: {
      name: 'Signal orange',
      need: { flown: 80 },
      C: 0xe2691c,
      C2: 0xc4551a,
      T: 0xf2f2ee,
      sw: [0xe2691c, 0xc4551a, 0xf2f2ee]
    },
    medic: {
      name: 'Medevac',
      need: { days: 5 },
      C: 0xb32a24,
      C2: 0x8f211c,
      T: 0xf2f2ee,
      sw: [0xb32a24, 0x8f211c, 0xf2f2ee]
    },
    sky: { name: 'Sky blue', price: 8000, C: 0x7fa6c4, C2: 0x6890ae, T: 0xf2f2ee, sw: [0x7fa6c4, 0x6890ae, 0xf2f2ee] },
    parade: {
      name: 'Parade',
      need: { rating: 500 },
      C: 0x1f3a5c,
      C2: 0xf2f2ee,
      T: 0xc9a23a,
      sw: [0x1f3a5c, 0xf2f2ee, 0xc9a23a]
    },
    corsair: {
      name: 'Corsair',
      special: true,
      C: 0x17181a,
      C2: 0x26272a,
      T: 0xe6dfcf,
      sw: [0x17181a, 0x26272a, 0xe6dfcf]
    },
    salvor: {
      name: 'Salvor',
      special: true,
      C: 0x2a8f7a,
      C2: 0xe8dccb,
      T: 0xff5a1f,
      sw: [0x2a8f7a, 0xe8dccb, 0xff5a1f]
    },
    pink: {
      name: 'Flamingo',
      price: 25000,
      C: 0xf08db8,
      C2: 0xd9689a,
      T: 0xf7f2ee,
      sw: [0xf08db8, 0xd9689a, 0xf7f2ee]
    },
    ivory: { name: 'Ivory', price: 40000, C: 0xe8dccb, C2: 0x6b2a2a, T: 0xc9a23a, sw: [0xe8dccb, 0x6b2a2a, 0xc9a23a] }
  },
  /* a camouflage is a pattern only (the user, 2026-12-03): its colours are the paint's own under it — `tone` [how
     dark the second tone is against the paint (a factor), how far the third goes towards white]. So every scheme has
     every camouflage in its own colours. Keys are kept in saves: never renamed, only restyled. */
  camo: {
    none: { name: 'Plain', free: true, sw: [] },
    sea: { name: 'Blotch', need: { platforms: 8 }, style: 'blotch', tone: [0.62, 0.3], scale: 0.11, sw: [] },
    weathered: { name: 'Weathered', need: { days: 3 }, style: 'weather', tone: [0.7, 0], scale: 0.2, sw: [] },
    splinter: { name: 'Splinter', need: { flown: 100 }, style: 'splinter', tone: [0.6, 0.4], scale: 0.1, sw: [] },
    dazzle: { name: 'Dazzle', need: { repelled: 10 }, style: 'dazzle', tone: [0.22, 0.75], scale: 0.09, sw: [] },
    corsair: { name: 'Boarding stripes', special: true, style: 'bands', tone: [0.3, 0.8], scale: 0.16, sw: [] },
    ironwork: { name: 'Ironwork', special: true, style: 'digital', tone: [0.5, 0.25], scale: 0.42, sw: [] },
    tiger: { name: 'Tiger', price: 30000, style: 'stripes', tone: [0.4, 0.2], scale: 0.14, sw: [] }
  },
  /* the Iron Frame's skins (hull, shade, frame, glow over FRAME_PAL). They are not shown, and cannot be chosen, until
     the machine is at the base (the user, 2026-12-03: no spoilers in the menu) */
  frame: {
    stock: { name: 'Factory white', free: true, sw: [0xe4e8ec, 0x23272c, 0x45e6ff] },
    graphite: {
      name: 'Graphite',
      need: { repelled: 30 },
      hull: 0x4a5058,
      shade: 0x343a41,
      frame: 0x16181b,
      glow: 0xff7a2a,
      sw: [0x4a5058, 0x16181b, 0xff7a2a]
    },
    abyss: {
      name: 'Abyss',
      need: { rating: 2000 },
      hull: 0x1f3a5c,
      shade: 0x162b45,
      frame: 0x0e1218,
      glow: 0x7dffb0,
      sw: [0x1f3a5c, 0x0e1218, 0x7dffb0]
    },
    hazard: {
      name: 'Hazard',
      price: 60000,
      hull: 0xdcae1e,
      shade: 0xb98a18,
      frame: 0x1b1d20,
      glow: 0xff5a1f,
      sw: [0xdcae1e, 0x1b1d20, 0xff5a1f]
    },
    crimson: {
      name: 'Crimson',
      need: { days: 30 },
      hull: 0xa3241f,
      shade: 0x7a1b18,
      frame: 0x1b1d20,
      glow: 0xffe08a,
      sw: [0xa3241f, 0x1b1d20, 0xffe08a]
    },
    bone: {
      name: 'Bone',
      price: 120000,
      hull: 0xe8dccb,
      shade: 0xc9b99a,
      frame: 0x3a2f28,
      glow: 0xff4fd0,
      sw: [0xe8dccb, 0x3a2f28, 0xff4fd0]
    }
  },
  camoH: {
    none: { name: 'Plain', free: true, sw: [] },
    blotch: { name: 'Blotch', need: { flown: 20 }, style: 'blotch', tone: [0.62, 0.3], scale: 0.55, sw: [] },
    splinter: { name: 'Splinter', price: 12000, style: 'splinter', tone: [0.6, 0.4], scale: 0.5, sw: [] },
    dazzle: { name: 'Dazzle', need: { repelled: 15 }, style: 'dazzle', tone: [0.22, 0.75], scale: 0.45, sw: [] },
    tiger: { name: 'Tiger', need: { flown: 60 }, style: 'stripes', tone: [0.35, 0.2], scale: 0.7, sw: [] },
    weathered: { name: 'Weathered', need: { flown: 40 }, style: 'weather', tone: [0.7, 0], scale: 1.1, sw: [] },
    sea: { name: 'Waves', need: { repelled: 8 }, style: 'wave', tone: [0.65, 0.4], scale: 0.6, sw: [] }, // was a second blotch in sea colours
    desert: { name: 'Pebble', need: { platforms: 14 }, style: 'spots', tone: [0.55, 0.35], scale: 1.5, sw: [] }, // was a third blotch
    digital: { name: 'Digital', need: { days: 4 }, style: 'digital', tone: [0.55, 0.3], scale: 2.2, sw: [] },
    ghost: { name: 'Ghost', special: true, style: 'mist', tone: [0.8, 0.6], scale: 0.5, sw: [] }, // was a pale blotch: now a soft mist over any paint
    zebra: { name: 'Bands', price: 18000, style: 'bands', tone: [0.3, 0.7], scale: 0.42, sw: [] }, // was Tiger's stripes in black and white
    leopard: { name: 'Leopard', price: 25000, style: 'leopard', tone: [0.3, 0.45], scale: 0.9, sw: [] }
  }
};
/* a camouflage's three tones over a paint colour (hex): what the card's swatch shows, as the shader mixes them */
function camoTones(L, hex) {
  const t = L.tone || [0.6, 0.35],
    ch = k => (hex >> k) & 255,
    mk = f => (f(ch(16)) << 16) | (f(ch(8)) << 8) | f(ch(0));
  return [
    hex,
    L.style === 'weather' ? 0x80503a : mk(v => Math.round(v * t[0])),
    L.style === 'weather' ? mk(v => Math.round(v * t[0])) : mk(v => Math.round(v + (255 - v) * t[1]))
  ];
}
const LOOK_NEED = {
  platforms: n => `${n} platforms built`,
  flown: n => `${n} contracts completed`,
  repelled: n => `${n} raids stopped`,
  days: n => `${n} ${n === 1 ? 'day' : 'days'} played`,
  rating: n => `base rating ${n}`
};

Object.assign(SIM, {
  lookInit(S) {
    S.look = { base: 'stock', heli: 'stock', camo: 'none', camoH: 'none', frame: 'stock', got: [] };
  },
  /* what the milestones are counted from */
  lookStat(S) {
    return {
      platforms: S.cells.filter(c => c.lvl > 0).length,
      flown: S.ops.flown,
      repelled: S.raid ? S.raid.repelled : 0,
      days: (S.stats.played + S.stats.offline) / 86400,
      rating: this.rating(S)
    };
  },
  lookPrice(S, slot, id) {
    const L = LOOKS[slot] && LOOKS[slot][id];
    return L && L.price ? this.round(L.price * this.prog(S).cost) : 0;
  },
  /* an entry's state: { open } or { open: false, why: 'need' (what, need, have) | 'price' (price) } */
  lookState(S, slot, id) {
    const L = LOOKS[slot] && LOOKS[slot][id];
    if (!L) return { open: false, why: 'unknown' };
    if (slot === 'frame' && !(S.frame && S.frame.home)) return { open: false, why: 'hidden' }; // no Iron Frame yet: nothing of it in the menu
    if (L.free || S.look.got.includes(slot + '.' + id)) return { open: true };
    if (L.special) return { open: false, why: 'special' }; // a special contract's reward (js/glory.js)
    if (L.price) return { open: false, why: 'price', price: this.lookPrice(S, slot, id) };
    const st = this.lookStat(S);
    for (const k in L.need) {
      const v = this.need(S, L.need[k]);
      if (st[k] < v) return { open: false, why: 'need', what: k, need: v, have: Math.floor(st[k]) };
    }
    return { open: true };
  },
  setLook(S, slot, id) {
    if (!LOOK_SLOTS.includes(slot)) return { ok: false, why: 'unknown' };
    const st = this.lookState(S, slot, id);
    if (!st.open) return { ok: false, why: st.why === 'unknown' ? 'unknown' : 'locked' };
    S.look[slot] = id;
    return { ok: true };
  },
  /* buy an entry that has a price (and put it on) */
  buyLook(S, slot, id) {
    const st = this.lookState(S, slot, id);
    if (st.open) return this.setLook(S, slot, id);
    if (st.why !== 'price') return { ok: false, why: st.why === 'unknown' ? 'unknown' : 'locked' };
    if (S.res.money < st.price) return { ok: false, why: 'cost', price: st.price };
    S.res.money -= st.price;
    S.look.got.push(slot + '.' + id);
    S.look[slot] = id;
    return { ok: true, price: st.price };
  },
  /* a look given outright (a special contract's reward: stage 11) */
  /* on the beat: a look whose milestone is reached is given for good (review 7: platforms standing and the rating can fall again — a platform
     dismantled, a department's level down with its wounded — and the look went with them, out of the paint shop's list even) */
  lookBeat(S) {
    if (!S.look) return;
    const st = this.lookStat(S);
    for (const slot in LOOKS)
      for (const id in LOOKS[slot]) {
        const L = LOOKS[slot][id];
        if (!L.need || L.free || L.special || L.price) continue;
        const k = slot + '.' + id;
        if (S.look.got.includes(k)) continue;
        let ok = true;
        for (const n in L.need) if (!(st[n] >= this.need(S, L.need[n]))) ok = false;
        if (ok) S.look.got.push(k);
      }
  },
  grantLook(S, slot, id) {
    if (!LOOKS[slot] || !LOOKS[slot][id]) return { ok: false, why: 'unknown' };
    const k = slot + '.' + id;
    if (!S.look.got.includes(k)) S.look.got.push(k);
    return { ok: true };
  }
});
SIM.MIGRATE[5] = s => {
  s.v = 6;
  SIM.lookInit(s);
  return s;
}; // a save from before the paint shop
