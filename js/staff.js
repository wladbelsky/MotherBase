'use strict';
/* ===== Personnel: the people of the base and its six departments (part of SIM: pure, deterministic) =====
   State: S.staff [{ id, s (the seed its name is made from), d (department, an index into DEPTS), g (grade 1–5),
   at (the day it arrived: days since 1970), w (seconds left in the medbay, while wounded) }], S.hr { next, rng, lv },
   S.people { n (= S.staff.length), reserve (recruited, waiting on the mainland for room) }, a helicopter's h.crew
   [ids] while it is out.
   Nobody is managed by hand: a newcomer goes where its aptitude and the base's needs put it (assign). A department's
   level = √ of its people's grades summed (the wounded do not count), 10 at most; level 1 is the baseline and each
   level over it adds the department's bonus (deptMul). A module's third level asks for its department at level 3
   (SIM.missing, under the difficulty). Its own random stream (S.hr.rng), so people shift nothing else in a game.
   **The name pools are append-only**: a name is made from the seed and the pools' lengths, never stored. */
const DEPTS = [
  { key: 'ext', name: 'Extraction', gives: 'oil output', k: 0.05 },
  { key: 'avi', name: 'Aviation', gives: 'flight speed', k: 0.04 },
  { key: 'eng', name: 'Engineering', gives: 'building speed', k: 0.04 },
  { key: 'int', name: 'Intel', gives: 'contract success', k: 0.01, add: true },
  { key: 'med', name: 'Medical', gives: 'recovery speed', k: 0.2 },
  { key: 'sec', name: 'Security', gives: 'escort pay', k: 0.06 }
];
const DEPT_I = {};
DEPTS.forEach((d, i) => {
  DEPT_I[d.key] = i;
});
/* the department a module belongs to: its people run it, its level opens the module's third level */
const DEPT_OF = {
  command: 'eng',
  rig: 'ext',
  refinery: 'ext',
  storage: 'ext',
  matstore: 'eng',
  helipad: 'avi',
  hangar: 'avi',
  quarters: 'eng',
  workshop: 'eng',
  comms: 'int',
  medbay: 'med',
  defence: 'sec',
  boatyard: 'sec',
  dronebay: 'sec',
  dock: 'eng',
  beacon: 'eng',
  framebay: 'eng',
  elevator: 'eng',
  subpen: 'sec',
  academy: 'eng'
};
const GRADES = ['Deckhand', 'Operator', 'Specialist', 'Chief', 'Master'];
/* Special operatives (the user, 2026-12-04): people with a name of their own, brought by a special contract (a leg's `agent`: js/glory.js),
   once each. A person carries `u`, the key here; the name, the callsign, the department and the grade are fixed (SIM.person). They come
   aboard whatever the quarters hold and are never let go; `tough`: never laid up — not by a failed sortie, not by a raid. `bio` is read in
   the roster, `hail` on the radio when they come. A new one is a row here and an `agent` on a leg. **Keys are saved: append only.**
   Nods to other games are welcome in names like these — close, never one to one (CLAUDE.md). */
const OPERATIVES = {
  zmeyev: {
    first: 'John',
    last: 'Zmeyev',
    call: 'Jack',
    d: 'sec',
    g: 5,
    tough: true,
    bio: 'went into the jungle alone and got the job done; never gets wounded',
    hail: 'A stranger steps off the helicopter, straight from the jungle: John Zmeyev reports to Security.'
  },
  // eight more (the user, 2026-12-05): one a department's chain — Extraction, four for Aviation, Engineering, Intel, Medical; no powers of their own
  starling: {
    first: 'Owen',
    last: 'Starling',
    call: 'First Mate',
    d: 'ext',
    g: 5,
    bio: 'first mate on the hunt for the white whale; brought the whole crew home',
    hail: 'The first mate of the whale hunt comes aboard: Owen Starling reports to Extraction.'
  },
  faulk: {
    first: 'Lenny',
    last: 'Faulk',
    call: 'Solo',
    d: 'avi',
    g: 5,
    bio: 'mercenary pilot who once flew home on one wing; changed sides and came back',
    hail: 'An old mercenary climbs out of the cockpit: Lenny Faulk reports to Aviation.'
  },
  varga: {
    first: 'Ilse',
    last: 'Varga',
    call: 'Amber Four',
    d: 'avi',
    g: 5,
    bio: 'wingman of an enemy ace squadron; came over to us after her leader fell',
    hail: 'A pilot in an enemy flight suit steps down from the helicopter: Ilse Varga reports to Aviation.'
  },
  nakase: {
    first: 'Kay',
    last: 'Nakase',
    call: 'Blade',
    d: 'avi',
    g: 5,
    bio: 'flew with a squadron the records say never existed; always brings her flight home',
    hail: 'The last of the ghost squadron lands with us: Kay Nakase reports to Aviation.'
  },
  byers: {
    first: 'Morgan',
    last: 'Byers',
    call: 'Infinity',
    d: 'avi',
    g: 5,
    bio: 'nobody knows his face, only the emblem on his helmet: a loop with no end',
    hail: 'A pilot with a loop on his helmet comes aboard without a word: Morgan Byers reports to Aviation.'
  },
  braun: {
    first: 'Emmet',
    last: 'Braun',
    call: 'Doc',
    d: 'eng',
    g: 5,
    bio: 'wild-haired inventor who got the power for his machine out of a lightning bolt',
    hail: 'An inventor with wild white hair unloads his crates: Emmet Braun reports to Engineering.'
  },
  ingram: {
    first: 'Sig',
    last: 'Ingram',
    call: 'Sigint',
    d: 'int',
    g: 5,
    bio: 'ran the radio for a team that no longer exists; knows every frequency by heart',
    hail: 'The voice from the old frequency is here in person: Sig Ingram reports to Intel.'
  },
  paramore: {
    first: 'Clara',
    last: 'Paramore',
    call: 'Medic',
    d: 'med',
    g: 5,
    bio: 'field doctor of the same old team; tells you the plot of a film on every call',
    hail: 'The doctor from the coast hospital comes aboard with a box of films: Clara Paramore reports to Medical.'
  },
  // Shell Game (the user, 2026-12-08, who named him): the rookie of the cleanup-plant rescue; no powers of his own
  raikovich: {
    first: 'Jack',
    last: 'Raikovich',
    call: 'Reaper',
    d: 'sec',
    g: 5,
    bio: 'a rookie trained on simulators who went in alone and got the President out; as a boy soldier they called him the Reaper',
    hail: 'A silver-haired rookie in a diving suit steps off the helicopter: Jack Raikovich reports to Security.'
  }
};
/* the training ground: s a course takes by the grade held (1 → 2 … 4 → 5; the difficulty scales it), and the order people are taken in —
   the highest grades first, the lowest first, or one and the other in turn */
const TRAIN = [3600, 10800, 28800, 72000],
  TRAIN_DOCS = ['top', 'low', 'even'];
/* a department's level: the root of its points up to DEPT_ROOT, then a level every DEPT_STEP points, DEPT_MAX at most (the user, 2026-12-04:
   ten was reached at 19 platforms of 80) — 1000 points for the hundredth; a level past DEPT_ROOT pays DEPT_LATE of an early one (deptEff) */
const DEPT_MAX = 100,
  DEPT_ROOT = 10,
  DEPT_STEP = 10,
  DEPT_LATE = 0.25,
  DEPT_GATE = 3,
  WOUND = 900,
  PROMOTE = 0.08,
  PROMOTE_JOB = 0.35,
  CREW = { light: 1, medium: 2, heavy: 3, attack: 2 };
const NAMES = [
  // English, Slavic, Japanese, Scandinavian (the user's choice, 2026-12-02)
  {
    f: [
      'Jack',
      'Emma',
      'Owen',
      'Grace',
      'Liam',
      'Nora',
      'Miles',
      'Ruth',
      'Cole',
      'Tessa',
      'Dean',
      'Hazel',
      'Wade',
      'Ivy',
      'Reid',
      'June',
      'Henry',
      'Alice',
      'Scott',
      'Clara',
      'Blake',
      'Molly',
      'Grant',
      'Daisy',
      'Ellis',
      'Fiona',
      'Marcus',
      'Ada',
      'Nolan',
      'Paige',
      'Trent',
      'Wren'
    ],
    l: [
      'Harlow',
      'Pryce',
      'Whitlock',
      'Mercer',
      'Dunmore',
      'Ashby',
      'Calder',
      'Thorne',
      'Radley',
      'Fenwick',
      'Hale',
      'Brandt',
      'Corwin',
      'Sayer',
      'Locke',
      'Marsh',
      'Aldridge',
      'Barlow',
      'Crane',
      'Dawson',
      'Everett',
      'Foster',
      'Garrick',
      'Hollis',
      'Keane',
      'Langley',
      'Morrow',
      'Norwood',
      'Oakes',
      'Presley',
      'Rowe',
      'Stanton'
    ]
  },
  {
    f: [
      'Anton',
      'Vera',
      'Mirek',
      'Dasha',
      'Pavel',
      'Lena',
      'Yuri',
      'Zoya',
      'Bogdan',
      'Mila',
      'Radek',
      'Olga',
      'Stefan',
      'Irina',
      'Luka',
      'Nadia',
      'Viktor',
      'Katya',
      'Dmitri',
      'Anya',
      'Milan',
      'Sonya',
      'Igor',
      'Tanya',
      'Oleg',
      'Yana',
      'Marek',
      'Zlata',
      'Roman',
      'Lada',
      'Boris',
      'Ksenia'
    ],
    l: [
      'Volkov',
      'Marek',
      'Dragan',
      'Sokol',
      'Petrov',
      'Novak',
      'Baran',
      'Kovac',
      'Zorin',
      'Hrabal',
      'Orlov',
      'Vasko',
      'Lisko',
      'Demko',
      'Tamas',
      'Ruzek',
      'Belov',
      'Chernov',
      'Dobrev',
      'Gromov',
      'Havel',
      'Ilic',
      'Jovanov',
      'Kozak',
      'Lebedev',
      'Mazur',
      'Nemec',
      'Pavlov',
      'Rybak',
      'Sidorov',
      'Tkachenko',
      'Zima'
    ]
  },
  {
    f: [
      'Kenji',
      'Aiko',
      'Ren',
      'Yuna',
      'Daichi',
      'Mio',
      'Haru',
      'Sora',
      'Takumi',
      'Emi',
      'Shin',
      'Nao',
      'Riku',
      'Kaede',
      'Jiro',
      'Hana',
      'Akira',
      'Yuki',
      'Kaito',
      'Misaki',
      'Sho',
      'Rin',
      'Hiro',
      'Mei',
      'Taro',
      'Saki',
      'Ryo',
      'Kana',
      'Goro',
      'Ayame',
      'Isamu',
      'Chika'
    ],
    l: [
      'Arai',
      'Mori',
      'Tanabe',
      'Okada',
      'Ishii',
      'Nomura',
      'Kondo',
      'Sakai',
      'Ueda',
      'Hirano',
      'Maeda',
      'Kubo',
      'Sugi',
      'Oshiro',
      'Hayami',
      'Tsuda',
      'Fujita',
      'Endo',
      'Matsui',
      'Nakano',
      'Ogawa',
      'Shimada',
      'Takeda',
      'Uchida',
      'Wada',
      'Yamane',
      'Iwata',
      'Kimura',
      'Noguchi',
      'Onishi',
      'Sato',
      'Hoshino'
    ]
  },
  {
    f: [
      'Erik',
      'Astrid',
      'Lars',
      'Freya',
      'Nils',
      'Ingrid',
      'Sven',
      'Saga',
      'Mikkel',
      'Liv',
      'Jonas',
      'Maja',
      'Tor',
      'Elin',
      'Aksel',
      'Runa',
      'Bjorn',
      'Sigrid',
      'Leif',
      'Tuva',
      'Gustav',
      'Helga',
      'Odd',
      'Kari',
      'Magnus',
      'Ylva',
      'Rasmus',
      'Tove',
      'Einar',
      'Solveig',
      'Stig',
      'Hedda'
    ],
    l: [
      'Lindqvist',
      'Holm',
      'Dahl',
      'Berg',
      'Strand',
      'Nygard',
      'Falk',
      'Sund',
      'Hagen',
      'Vik',
      'Lund',
      'Ekberg',
      'Storm',
      'Aas',
      'Brekke',
      'Moen',
      'Almqvist',
      'Bakke',
      'Carlsen',
      'Engstrom',
      'Fjeld',
      'Granlund',
      'Haugen',
      'Isaksen',
      'Jensen',
      'Kjellberg',
      'Lien',
      'Nordin',
      'Solberg',
      'Thorsen',
      'Wikstrom',
      'Oberg'
    ]
  }
];
const CALLS = [
  'Kestrel',
  'Anvil',
  'Rook',
  'Sable',
  'Tern',
  'Gannet',
  'Mako',
  'Drift',
  'Ember',
  'Flint',
  'Harbor',
  'Jackal',
  'Lynx',
  'Marlin',
  'Nomad',
  'Onyx',
  'Petrel',
  'Quill',
  'Raven',
  'Shoal',
  'Tundra',
  'Umber',
  'Vesper',
  'Wren',
  'Yarrow',
  'Zephyr',
  'Basalt',
  'Cinder',
  'Dune',
  'Fathom',
  'Gale',
  'Heron',
  'Ibis',
  'Juniper',
  'Kelp',
  'Lark',
  'Moss',
  'Nettle',
  'Osprey',
  'Pike',
  'Reef',
  'Squall',
  'Thistle',
  'Vole',
  'Wake',
  'Bramble',
  'Cobalt',
  'Dagger',
  'Echo',
  'Fox',
  'Garnet',
  'Hawk',
  'Iron',
  'Jade',
  'Kite',
  'Lumen',
  'Mica',
  'North',
  'Otter',
  'Pilot',
  'Rust',
  'Skua',
  'Talon',
  'Wolf',
  'Atlas',
  'Brine',
  'Comet',
  'Delta',
  'Glacier',
  'Lantern',
  'Mast',
  'Oar',
  // the nicknames real crews give each other (the user, 2026-12-04: the first lot was dull) — earned by a mishap, a habit, a build, a home town, the radio alphabet
  'Snort',
  'Smoke',
  'Pickle',
  'Road',
  'Sniper',
  'Bambi',
  'Gonzo',
  'Hoser',
  'Mumbles',
  'Dozer',
  'Cricket',
  'Taco',
  'Noodle',
  'Waldo',
  'Speedy',
  'Stretch',
  'Biscuit',
  'Tinker',
  'Sparky',
  'Chips',
  'Boomer',
  'Shaky',
  'Lefty',
  'Lucky',
  'Dusty',
  'Rusty',
  'Bones',
  'Doc',
  'Preacher',
  'Cowboy',
  'Gramps',
  'Junior',
  'Bingo',
  'Splash',
  'Tally',
  'Bogey',
  'Winchester',
  'Buster',
  'Crash',
  'Skid',
  'Wobble',
  'Bounce',
  'Ditch',
  'Puddle',
  'Soggy',
  'Tumble',
  'Stumbles',
  'Fumbles',
  'Doorstop',
  'Ballast',
  'Dipstick',
  'Gasket',
  'Sprocket',
  'Rivet',
  'Wingnut',
  'Grommet',
  'Lugnut',
  'Bolts',
  'Torque',
  'Static',
  'Squelch',
  'Feedback',
  'Dial',
  'Fuse',
  'Shorty',
  'Tiny',
  'Moose',
  'Bear',
  'Badger',
  'Ferret',
  'Possum',
  'Gopher',
  'Gecko',
  'Magpie',
  'Pelican',
  'Puffin',
  'Walrus',
  'Squid',
  'Shrimp',
  'Barnacle',
  'Pops',
  'Padre',
  'Deacon',
  'Professor',
  'Sheriff',
  'Judge',
  'Duke',
  'Baron',
  'Chief',
  'Skipper',
  'Bosun',
  'Cookie',
  'Smokey',
  'Toast',
  'Crispy',
  'Waffle',
  'Pancake',
  'Muffin',
  'Pretzel',
  'Peanut',
  'Pepper',
  'Ginger',
  'Nutmeg',
  'Cheddar',
  'Gravy',
  'Chowder',
  'Nacho',
  'Hotdog',
  'Hollywood',
  'Vegas',
  'Tex',
  'Dakota',
  'Yukon',
  'Reno',
  'Sunshine',
  'Thunder',
  'Lightning',
  'Hammer',
  'Nails',
  'Chisel',
  'Wrench',
  'Crowbar',
  'Shovel',
  'Bucket',
  'Mop',
  'Ladder',
  'Anchor',
  'Buoy',
  'Compass',
  'Sextant',
  'Bilge',
  'Rudder',
  'Keel',
  'Capstan',
  'Halyard',
  'Whiskey',
  'Tango',
  'Foxtrot',
  'Zulu',
  'Oscar',
  'Kilo',
  'Romeo',
  'Sierra',
  'Victor',
  'Bravo',
  'Lima',
  'Papa',
  'Yankee',
  'Ghost',
  'Shadow',
  'Phantom',
  'Banshee',
  'Gremlin',
  'Goblin',
  'Wizard',
  'Merlin',
  'Jester',
  'Joker',
  'Ace',
  'Deuce',
  'Trey',
  'Domino',
  'Checkers',
  'Poker',
  'Dice',
  'Snake-eyes'
];

Object.assign(SIM, {
  /* the people a state starts with: S.people.n of them, the first four one each to Extraction, Aviation, Engineering, Intel */
  staffInit(S) {
    const n = S.people.n;
    S.staff = [];
    S.people.n = 0;
    S.hr = { next: 1, rng: (S.created ^ 0x5bd1e995) >>> 0 || 1, lv: [] };
    for (let k = 0; k < n; k++) this.enlist(S, k < 4 ? k : undefined, k < 4 ? 1 + (k === 1) : undefined); // the first pilot is an Operator
    for (const h of S.helis) h.crew = [];
    S.hr.lv = DEPTS.map((d, i) => this.deptLevel(S, i));
  },
  prand(S) {
    let s = (S.hr.rng = (S.hr.rng + 0x6d2b79f5) | 0);
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
  /* one more person aboard, whatever the room (hire asks about the room): its department and grade given or drawn */
  enlist(S, d, g) {
    const s = Math.floor(this.prand(S) * 4294967296) >>> 0,
      r = this.prand(S),
      t = this.tier(S);
    const p = {
      id: S.hr.next++,
      s,
      d: d != null ? d : this.assign(S, s % DEPTS.length),
      g: g || 1 + (r > 0.55) + (r > 0.86 - t * 0.04) + (r > 0.97 - t * 0.02),
      at: Math.floor(S.lastSeen / 86400000)
    };
    S.staff.push(p);
    S.people.n = S.staff.length;
    return p;
  },
  /* where a newcomer goes: the department shortest of people for what it runs (a module's levels weigh), its own
     aptitude counting for most of a head */
  assign(S, apt) {
    const n = DEPTS.map(() => 0),
      w = DEPTS.map(() => 1);
    for (const p of S.staff) n[p.d]++;
    for (const c of S.cells) if (c.lvl > 0) w[DEPT_I[DEPT_OF[c.key]]] += c.lvl;
    let best = 0,
      bs = Infinity;
    for (let i = 0; i < DEPTS.length; i++) {
      const v = (n[i] - (i === apt ? 0.75 : 0)) / w[i];
      if (v < bs - 1e-9) {
        bs = v;
        best = i;
      }
    }
    return best;
  },
  /* n recruits arrive: as many as there is room for come aboard, the rest wait in the reserve */
  hire(S, n, ev) {
    const take = Math.max(0, Math.min(n, this.staffCap(S) - S.staff.length)),
      ids = [];
    for (let k = 0; k < take; k++) ids.push(this.enlist(S).id);
    S.people.reserve += n - take;
    if (ids.length) {
      if (ev) ev.push({ type: 'hired', ids });
      this.deptCheck(S, ev);
    }
    return ids;
  },
  /* out of the reserve as room appears (on the beat) */
  intake(S, ev) {
    const n = Math.min(S.people.reserve, this.staffCap(S) - S.staff.length);
    if (n <= 0) return;
    S.people.reserve -= n;
    const ids = [];
    for (let k = 0; k < n; k++) ids.push(this.enlist(S).id);
    if (ev) ev.push({ type: 'hired', ids });
    this.deptCheck(S, ev);
  },
  /* ---- departments ---- */
  deptPts(S, d) {
    let v = 0;
    for (const p of S.staff) if (p.d === d && !p.w) v += p.g;
    return v;
  },
  deptLevel(S, d) {
    if (typeof d === 'string') d = DEPT_I[d];
    if (!S.staff) return 1;
    const p = this.deptPts(S, d),
      l = Math.floor(Math.sqrt(p) + 1e-9);
    return l < DEPT_ROOT ? l : Math.min(DEPT_MAX, DEPT_ROOT + Math.floor((p - DEPT_ROOT * DEPT_ROOT) / DEPT_STEP));
  },
  deptNext(l) {
    return l < DEPT_ROOT ? (l + 1) * (l + 1) : DEPT_ROOT * DEPT_ROOT + (l + 1 - DEPT_ROOT) * DEPT_STEP;
  }, // the points level l + 1 asks for
  deptEff(l) {
    return l <= DEPT_ROOT ? l : DEPT_ROOT + (l - DEPT_ROOT) * DEPT_LATE;
  }, // what a level counts for in bonuses, the defence and the rating
  /* a department's bonus: ×(1 + k per level over the first); for an additive one (Intel) the 1 is taken off by the user */
  deptMul(S, key) {
    return (
      1 + DEPTS[DEPT_I[key]].k * Math.max(0, this.deptEff(this.deptLevel(S, key)) - 1) * (1 + this.best(S, 'morale', 0))
    );
  }, // morale: the memorial (js/sim.js DEFS)
  /* a department that rose a level is news (an event); one that fell is only noted */
  deptCheck(S, ev) {
    DEPTS.forEach((d, i) => {
      const l = this.deptLevel(S, i);
      if (l > (S.hr.lv[i] || 0) && ev) ev.push({ type: 'dept', d: i, lvl: l });
      S.hr.lv[i] = l;
    });
  },
  /* ---- a person ---- */
  person(p) {
    const O = p.u && OPERATIVES[p.u];
    if (O) return { first: O.first, last: O.last, name: O.first + ' ' + O.last, call: O.call };
    const P = NAMES[p.s % NAMES.length],
      a = Math.floor(p.s / 8),
      b = Math.floor(p.s / 256),
      c = Math.floor(p.s / 8192);
    return {
      first: P.f[a % P.f.length],
      last: P.l[b % P.l.length],
      name: P.f[a % P.f.length] + ' ' + P.l[b % P.l.length],
      call: CALLS[c % CALLS.length]
    };
  },
  who(S, id) {
    return S.staff.find(p => p.id === id) || null;
  },
  /* a special operative comes aboard: once, whatever room there is; null when unknown or here already */
  recruit(S, key, ev) {
    const O = OPERATIVES[key];
    if (!O || S.staff.some(p => p.u === key)) return null;
    const p = { id: S.hr.next++, s: 0, u: key, d: DEPT_I[O.d], g: O.g, at: Math.floor(S.lastSeen / 86400000) };
    S.staff.push(p);
    S.people.n = S.staff.length;
    if (ev) ev.push({ type: 'operative', id: p.id, key });
    this.deptCheck(S, ev);
    return p;
  },
  tough(p) {
    return !!(p.u && OPERATIVES[p.u] && OPERATIVES[p.u].tough);
  },
  flying(S, id) {
    return S.helis.some(h => h.st === 'out' && ((h.crew && h.crew.includes(id)) || (h.team && h.team.includes(id))));
  },
  status(S, p) {
    return p.w ? 'medbay' : p.tr ? 'training' : this.flying(S, p.id) ? 'contract' : 'duty';
  },
  /* let go for good (the user, 2026-12-04): only somebody on duty — not out on a contract, not in the medbay. The bunk is free for the next one
     waiting ashore (staffBeat); the department loses the grade. */
  dismiss(S, id, ev) {
    const p = this.who(S, id);
    if (!p) return { ok: false, why: 'unknown' };
    if (p.u) return { ok: false, why: 'unique' }; // a special operative stays
    if (
      this.status(S, p) !== 'duty' ||
      S.helis.some(h => (h.crew && h.crew.includes(id)) || (h.team && h.team.includes(id)))
    )
      return { ok: false, why: 'busy' };
    S.staff.splice(S.staff.indexOf(p), 1);
    S.people.n = S.staff.length;
    if (ev) ev.push({ type: 'dismissed', id, s: p.s, d: p.d });
    this.deptCheck(S, null);
    return { ok: true };
  },
  promote(S, p, ev) {
    if (!p || p.g >= GRADES.length) return;
    p.g++;
    if (ev) ev.push({ type: 'promoted', id: p.id, g: p.g });
    this.deptCheck(S, ev);
  },
  /* ---- what flying does to them ---- */
  /* the crew of a sortie: Aviation's best who are on duty and not in the air (a short crew is made up by hired hands) */
  crewFor(S, h) {
    const busy = this.aboard(S);
    return S.staff
      .filter(p => p.d === DEPT_I.avi && !p.w && !p.tr && !busy.has(p.id))
      .sort((a, b) => b.g - a.g || a.id - b.id)
      .slice(0, CREW[h.type])
      .map(p => p.id);
  },
  /* everybody out with a helicopter just now: crews and the specialists taken along */
  aboard(S) {
    const busy = new Set();
    for (const x of S.helis) {
      for (const id of x.crew || []) busy.add(id);
      for (const id of x.team || []) busy.add(id);
    }
    return busy;
  },
  /* the specialists a contract takes along (the user, 2026-12-03): one that a department's level opens — a variant
     or a special contract — is that department's work, so its people go: one, two for a hard one (level 4 asked),
     three for the hardest (5 and up). { d, n } or null */
  teamNeed(c) {
    const need =
      c.kind === 'special' ? (SAGA[c.leg] || {}).need : c.var && VARIANTS[c.var] ? VARIANTS[c.var].need : null;
    if (!need) return null;
    const V = c.kind === 'special' ? SAGA[c.leg] : c.var && VARIANTS[c.var]; // a variant or a special contract's leg may say how many (team), and that they must go (ground: work ashore)
    for (const k in need)
      if (k in DEPT_I) {
        const t = { d: DEPT_I[k], n: (V && V.team) || (need[k] >= 5 ? 3 : need[k] >= 4 ? 2 : 1) };
        if (V && V.ground) t.must = true;
        return t;
      } // a variant may say how many (team), and that they must go (ground: work ashore)
    return null;
  },
  /* a contract that cannot go for want of its people: one on the ground with fewer of its department free than it takes */
  teamShort(S, c) {
    const t = this.teamNeed(c);
    if (!t || !t.must) return false;
    const busy = this.aboard(S);
    return S.staff.filter(p => p.d === t.d && !p.w && !p.tr && !busy.has(p.id)).length < t.n;
  },
  /* who goes: that department's best who are on duty and not out already (fewer if there are not enough: the
     flight is never held) — called once the crew is aboard */
  teamFor(S, h, c) {
    const t = this.teamNeed(c);
    if (!t) return [];
    const busy = this.aboard(S);
    return S.staff
      .filter(p => p.d === t.d && !p.w && !p.tr && !busy.has(p.id))
      .sort((a, b) => b.g - a.g || a.id - b.id)
      .slice(0, t.n)
      .map(p => p.id);
  },
  /* the sortie is over: a failed one puts its crew and its specialists in the medbay, a good one may make somebody a grade up */
  crewBack(S, h, ok, ev) {
    const crew = (h.crew || [])
      .concat(h.team || [])
      .map(id => this.who(S, id))
      .filter(Boolean);
    h.crew = [];
    h.team = [];
    if (!ok) {
      const t = Math.ceil((WOUND * this.prog(S).time) / (this.best(S, 'heal', 1) * this.deptMul(S, 'med')));
      const hurt = crew.filter(p => !this.tough(p));
      for (const p of hurt) p.w = t;
      if (hurt.length) {
        if (ev) ev.push({ type: 'wounded', ids: hurt.map(p => p.id) });
        this.deptCheck(S, ev);
      }
    } else for (const p of crew) if (this.prand(S) < PROMOTE) this.promote(S, p, ev);
  },
  /* a module built or raised may teach one of its department a grade */
  staffJob(S, key, ev) {
    if (this.prand(S) >= PROMOTE_JOB) return;
    const d = DEPT_I[DEPT_OF[key]],
      c = S.staff.filter(p => p.d === d && !p.w && !p.tr && p.g < GRADES.length);
    if (!c.length) return; // not one on a course: its end would be a second grade for the one course (review 7)
    this.promote(S, c[Math.floor(this.prand(S) * c.length)], ev);
  },
  /* on the beat: the wounded mend, the reserve comes aboard */
  staffBeat(S, ev) {
    let back = false;
    for (const p of S.staff)
      if (p.w && (p.w -= OPS_BEAT) <= 0) {
        delete p.w;
        back = true;
        ev.push({ type: 'recovered', id: p.id });
      }
    if (back) this.deptCheck(S, ev);
    this.intake(S, ev);
    this.trainBeat(S, ev);
    this.lookBeat(S); // (the looks' milestones: js/looks.js)
  },
  /* ---- the training ground (the user, 2026-12-04) ----
     Its cell carries the order `tr { d, doc, n }`: the department on its courses (null: nobody), the order they are taken in, courses begun.
     A person on a course carries `tr`, the seconds left of it: not flown, not taken along, not dismissed meanwhile — and still counted in
     the department. The course over: a grade. It runs on the beat, so time away teaches like time at the screen, within the same cap. */
  academy(S) {
    return S.cells.find(c => c.key === 'academy' && c.lvl > 0) || null;
  },
  trainTime(S, g) {
    return Math.ceil(TRAIN[g - 1] * this.prog(S).time);
  },
  trainSeats(S) {
    const c = this.academy(S);
    return c ? DEFS.academy.seats[c.lvl - 1] : 0;
  },
  /* who could go on a course now: of that department, fit, on the base, with a grade still to gain — the lowest grades first */
  trainPool(S, d) {
    const busy = this.aboard(S);
    return S.staff
      .filter(p => p.d === d && !p.w && !p.tr && p.g < GRADES.length && !busy.has(p.id))
      .sort((a, b) => a.g - b.g || a.id - b.id);
  },
  /* the order: a department (an index; null: nobody new is taken) and / or the order they go in; those on a course finish it */
  setTrain(S, d, doc) {
    const c = this.academy(S);
    if (!c) return { ok: false, why: 'empty' };
    if ((d !== null && d !== undefined && !DEPTS[d]) || (doc !== undefined && !TRAIN_DOCS.includes(doc)))
      return { ok: false, why: 'unknown' };
    const T = c.tr || { d: null, doc: 'even', n: 0 };
    c.tr = { d: d === undefined ? T.d : d, doc: doc === undefined ? T.doc : doc, n: T.n || 0 };
    return { ok: true };
  },
  trainBeat(S, ev) {
    const c = this.academy(S);
    if (!c) {
      for (const p of S.staff) if (p.tr) delete p.tr;
      return;
    } // the ground is gone: the courses with it
    if (!this.on(c)) return; // knocked out: they wait
    for (const p of S.staff)
      if (p.tr && !p.w && (p.tr -= OPS_BEAT) <= 0) {
        delete p.tr;
        this.promote(S, p, ev);
      }
    const T = c.tr;
    if (!T || T.d === null) return;
    let n = this.trainSeats(S) - S.staff.filter(p => p.tr).length;
    if (n <= 0) return;
    const pool = this.trainPool(S, T.d);
    while (n-- > 0 && pool.length) {
      const p = T.doc === 'top' || (T.doc === 'even' && T.n % 2 === 0) ? pool.pop() : pool.shift();
      p.tr = this.trainTime(S, p.g);
      T.n++;
    }
  }
});
SIM.MIGRATE[2] = s => {
  s.v = 3;
  SIM.staffInit(s);
  return s;
}; // a save from before the people had names
