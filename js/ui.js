'use strict';
/* ===== UI: the top bar, BUILD mode with its ghost sites, the cards =====
   Wallpaper Engine passes clicks and mouse movement only: no wheel, no keyboard — so everything is a click target and
   a card holds what fits without scrolling. English only. The UI reads GAME.S through SIM and acts through GAME; it
   keeps no game state of its own. Off with a test layout (?base=) and with ?hud=0. */
const fmt = v => {
  v = Math.floor(v);
  const a = Math.abs(v);
  return a >= 1e9
    ? (v / 1e9).toFixed(2) + 'B'
    : a >= 1e6
      ? (v / 1e6).toFixed(2) + 'M'
      : a >= 1e4
        ? (v / 1e3).toFixed(1) + 'k'
        : String(v);
};
const fmtTime = s => {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
};
/* what a module's level gives, as short lines */
const GIVES = {
  oil: v => `+${v} oil / min`,
  refine: v => `refines ${v} oil / min`,
  cap: v => `stores ${fmt(v.oil)} oil · ${fmt(v.fuel)} fuel · ${fmt(v.mat)} materials`,
  limit: v => `up to ${v} platforms`,
  bays: v => `holds ${v} ${v === 1 ? 'helicopter' : 'helicopters'}`,
  staff: v => `room for ${v} people`,
  speed: v => `builds ×${v} faster`,
  discount: v => `costs −${Math.round(v * 100)} %`,
  offline: v => `offline progress up to ${v} h`,
  tier: v => `contract tier ${v}`,
  heal: v => `recovery ×${v}`,
  guard: v => `defense ${v}`,
  guard0: v => `defense ${v}: a gun and a patrol boat`,
  boats: v => `${v} patrol ${v === 1 ? 'boat' : 'boats'}`,
  drones: v => `${v} drones`,
  sub: () => 'a submarine: dives and fires in a raid',
  frame: v => `the Iron Frame: defense +${v}`,
  glory: v => `+${v} base rating`,
  morale: v => `every department's bonus +${Math.round(v * 100)} %`,
  mat_in: v => `+${v} materials / min by ship`,
  mat_up: v => `+${v} materials / min, no ship needed`,
  seats: v => `trains ${v} at a time, one grade per course`,
  hold: v => `sells up to ${fmt(v)} oil to the ship at +${Math.round((SHIP_PREMIUM - 1) * 100)} %`
};
/* Wallpaper Engine's question before the welcome (UI.helloShow): an answer, and the properties that give it — named as project.json names them */
const HELLO_WANT = {
  play: {
    name: 'I WANT TO PLAY',
    set: [
      ['Autopilot', 'Off, or Assist: flights (the default) — you decide what to build'],
      ['Hide the interface when the mouse is idle', 'off, to keep the numbers on screen'],
      ['Music brings raids', 'With losses (the default) — raids can damage the base, so defense matters'],
      ['Progression', 'Standard, or Long for a slower game']
    ]
  },
  mid: {
    name: 'SOMEWHERE IN BETWEEN',
    set: [
      ['Autopilot', 'Full: + building — the base grows by itself, and you can still build and pick contracts'],
      ['Autopilot doctrine', 'what the autopilot spends money on first'],
      ['Music brings raids', 'For show, if you do not want to lose anything while music plays']
    ]
  },
  watch: {
    name: 'I WANT TO WATCH',
    set: [
      ['Autopilot', 'Full: + building — the base builds and flies on its own'],
      ['Interface', 'None, or Radio feed only to keep the radio messages'],
      ['Music brings raids', 'For show — you still see the fights, but nothing is lost'],
      ['Camera', 'Orbit or Drift, for a view that slowly moves']
    ]
  }
};
const WHY = {
  taken: 'Occupied',
  apart: 'Not next to a platform',
  pier: 'A pier is in the way',
  limit: 'Platform limit reached — upgrade Command',
  unique: 'Only one allowed',
  busy: 'Work in progress',
  max: 'Top level',
  down: 'Damaged',
  alert: 'On standby for the raid',
  empty: '',
  unknown: ''
};
function gives(key, lvl) {
  const d = DEFS[key],
    out = [];
  for (const f in GIVES) if (d[f] && f !== 'slots') out.push(GIVES[f](d[f][lvl - 1]));
  return out;
}
/* a surprise kept back: a module marked secret is not on the list of things to build until what it asks for stands */
function secretKey(S, k) {
  return !!DEFS[k].secret && !SIM.count(S, k) && SIM.missing(S, k, 1).length > 0;
}
/* what a special contract's leg brings beside its pay */
function sagaGives(L) {
  const k = L.look && (Array.isArray(L.look[0]) ? L.look[0] : L.look);
  return L.frame ? 'the Iron Frame' : k ? LOOKS[k[0]][k[1]].name + ' paint' : L.gives || 'a clue';
}
/* an attack helicopter ready but kept for a raid (it cannot be sent out: SIM.canDispatch 'alert'; the user, 2026-12-03: nothing said why): what the cards say of it */
function heliBusy(S, x) {
  if (x.st !== 'ready' || !HELI[x.type].combat) return '';
  const V = typeof HELIS !== 'undefined' && HELIS.list.find(v => v.id === x.id);
  return V && (V.ph === 'cap' || V.cap) ? 'fighting the raid' : S.raid && S.raid.alert ? 'on standby for the raid' : '';
}
function needText(miss) {
  return (
    'Needs ' +
    miss
      .map(m =>
        m.what === 'platforms'
          ? `${m.need} platforms built`
          : m.what === 'dept'
            ? `${DEPTS[m.d].name} at level ${m.need}`
            : m.what === 'saga'
              ? `the special contract ${SAGA[m.need - 1].name}`
              : m.what === 'chain'
                ? `the special contract ${SAGA[CHAINS[m.id].legs[m.need - 1]].name}`
                : `${DEFS[m.what].name} level ${m.need}`
      )
      .join(', ')
  );
}
function costHtml(S, c) {
  const r = S.res,
    cls = (have, need) => (have >= need ? '' : ' class="short"');
  return `<span${cls(r.money, c.money)}>$${fmt(c.money)}</span> · <span${cls(r.mat, c.mat)}>${fmt(c.mat)} mat</span>`;
}

/* the browser's SETTINGS card (a wallpaper in Wallpaper Engine has its properties there instead): a row a setting,
   a click steps it through its values — [key for webSet, label, values, what it is now, how a value reads] */
const onOff = v => (v ? 'ON' : 'OFF'),
  pct = v => v + ' %';
const WEB_SET = [
  ['cameramode', 'CAMERA', ['static', 'orbit', 'drift'], () => CFG.camMode],
  ['cameraangle', 'CAMERA ANGLE', [0, 45, 90, 135, 180, 225, 270, 315], () => CFG.camAngle, v => v + '°'],
  [
    'time',
    'TIME OF DAY',
    ['real', 6, 9, 12, 15, 18, 21, 0],
    () => (CFG.timeMode === 'real' ? 'real' : CFG.fixedHour),
    v => (v === 'real' ? 'PC CLOCK' : String(v).padStart(2, '0') + ':00')
  ],
  ['weather', 'WEATHER', ['auto', 'off', 'clear', 'overcast', 'rain', 'fog', 'storm'], () => CFG.weather],
  ['waveheight', 'WAVES', [50, 100, 150, 200], () => CFG.waves, pct],
  ['shadows', 'SHADOWS', [true, false], () => !!CFG.shadows, onOff],
  ['bloom', 'BLOOM', [true, false], () => !!CFG.bloom, onOff],
  ['hudscale', 'INTERFACE SIZE', [80, 100, 120, 150], () => CFG.hudScale, pct],
  ['progression', 'PROGRESSION', Object.keys(PROGRESSION), () => GAME.S.prog],
  ['raids', 'RAIDS', RAID_MODES, () => GAME.S.raid.mode],
  ['demo', 'TEST MUSIC (A BEAT)', [0, 124], () => (AUD.demo ? 124 : 0), onOff]
];
/* A save out of the wallpaper and into it (the user, 2026-12-03): the code GAME.exportCode makes (MB1.<base64>.<sum>).
   In a browser: a file down and a file up, or the clipboard both ways. In Wallpaper Engine (no file dialog, no
   keyboard): COPY tries the clipboard, and a code pasted into the wallpaper's "Save code" property is taken in — once
   a code, remembered in mb.prop.savecode, since WE sends every property at each start. A code is always looked at
   first and asked about on the wallpaper (UI.ask) before it replaces the game; GAME.importCode keeps a snapshot. */
const SAVEIO = {
  pend: null,
  input: null,
  why(e) {
    return (
      {
        format: 'That is not a save code.',
        checksum: 'The save code is damaged: its checksum does not match.',
        state: 'The save code holds a game this version cannot run.'
      }[e] || 'The save could not be imported.'
    );
  },
  name() {
    const d = new Date(),
      p = n => String(n).padStart(2, '0');
    return `motherbase-save-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
  },
  download() {
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([GAME.exportCode()], { type: 'text/plain' }));
    a.href = url;
    a.download = this.name();
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    RADIO.say(`Save exported to ${a.download}.`);
    return a.download;
  },
  async copy() {
    const s = GAME.exportCode();
    let ok = false;
    try {
      await navigator.clipboard.writeText(s);
      ok = true;
    } catch (e) {
      try {
        const t = document.createElement('textarea');
        t.value = s;
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.appendChild(t);
        t.select();
        ok = document.execCommand('copy');
        t.remove();
      } catch (e2) {
        ok = false;
      }
    }
    RADIO.say(ok ? `Save code copied: ${fmt(s.length)} characters.` : 'The save code could not be copied here.');
    return ok;
  },
  pick() {
    if (!this.input) {
      const i = (this.input = document.createElement('input'));
      i.type = 'file';
      i.accept = '.txt,text/plain';
      i.id = 'saveFile';
      i.style.display = 'none';
      i.onchange = () => {
        const f = i.files && i.files[0];
        if (f)
          f.text().then(
            t => this.offerAny(t),
            () => RADIO.say('That file could not be read.')
          );
      };
      document.body.appendChild(i);
    }
    this.input.value = '';
    this.input.click();
  },
  async paste() {
    let t = null;
    try {
      t = await navigator.clipboard.readText();
    } catch (e) {
      RADIO.say('The clipboard cannot be read here: import a file instead.');
      return null;
    }
    return this.offerAny(t);
  },
  /* a code looked at; a good one is asked about before it replaces the game */
  offer(code) {
    const r = SAVE.importCode(code, s => SIM.valid(s));
    if (!r.state) {
      RADIO.say(this.why(r.error));
      return r;
    }
    const S = r.state,
      days = Math.floor((S.stats.played + S.stats.offline) / 86400);
    UI.ask(
      `<b>IMPORT THIS SAVE?</b><span>${S.cells.length} ${S.cells.length === 1 ? 'platform' : 'platforms'}, $${fmt(S.res.money)}, ${S.staff ? S.staff.length : 0} aboard, ${days} ${days === 1 ? 'day' : 'days'} played. Your current game is saved as a backup.</span>`,
      'IMPORT',
      () => {
        const q = GAME.importCode(code);
        RADIO.say(q.state ? 'Save imported.' : this.why(q.error));
        UI.close();
        UI.setMode(null);
      }
    );
    return r;
  },
  /* the "Save code" property of Wallpaper Engine: a code not seen before is offered (UI.update calls take once the interface is up) */
  prop(v) {
    this.pend = String(v == null ? '' : v);
  },
  take() {
    const code = (this.pend || '').replace(/\s+/g, '');
    this.pend = null;
    if (!code) return;
    const key = code.length + ':' + code.slice(-8);
    let was = null;
    try {
      was = localStorage.getItem('mb.prop.savecode');
    } catch (e) {
      /* asked again */
    }
    if (was === key) return;
    try {
      localStorage.setItem('mb.prop.savecode', key);
    } catch (e) {
      /* asked again next time */
    }
    this.offerAny(code);
  },
  /* ---- by QR code (the user, 2026-12-03: handy for a phone; in Wallpaper Engine a picture can be handed in) ----
     The code in a QR is the short one (short(): MB3.<digits>) behind the game's address, so a phone's camera opens the page with the save in its #fragment
     (never sent to a server) and the page offers it (fromLink). Read back from a picture of our own code (QR.read:
     a saved image or a screenshot, square-on) — or by the browser's BarcodeDetector where it has one. */
  URL: 'https://wladbelsky.github.io/MotherBase/',
  link: null,
  box: null,
  async pipe(data, cs) {
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(cs)).arrayBuffer());
  },
  hex(sum) {
    return Uint8Array.from(sum.match(/../g), h => parseInt(h, 16));
  },
  /* MB3.<digits>: the deflated JSON and the four bytes of its checksum, as decimal digits (QR.digits) — a QR code's numeric mode holds them at hardly a loss */
  async short() {
    const json = JSON.stringify(GAME.S),
      z = await this.pipe(json, new CompressionStream('deflate-raw')),
      b = new Uint8Array(z.length + 4);
    b.set(z);
    b.set(this.hex(SAVE.sum(json)), z.length);
    return 'MB3.' + QR.digits(b);
  },
  /* a short code as the long one (MB1): null — not a short code, '' — damaged. MB2 (base64url, the first QR codes) is still taken. */
  async expand(code) {
    let z, sum;
    const m3 = /^MB3\.(\d+)$/.exec(code),
      m2 = /^MB2\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/.exec(code);
    try {
      if (m3) {
        const b = QR.bytes(m3[1]);
        if (!b || b.length < 5) return '';
        z = b.slice(0, -4);
        sum = Array.from(b.slice(-4), x => x.toString(16).padStart(2, '0')).join('');
      } else if (m2) {
        z = Uint8Array.from(atob(m2[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        sum = m2[2];
      } else return null;
      const json = new TextDecoder().decode(await this.pipe(z, new DecompressionStream('deflate-raw')));
      return SAVE.sum(json) === sum ? 'MB1.' + SAVE.b64(json) + '.' + sum : '';
    } catch (e) {
      return '';
    }
  },
  /* any text a save may come as: a long code, a short one, a link with one in it */
  async offerAny(text) {
    let t = String(text == null ? '' : text);
    const i = t.indexOf('#save=');
    if (i >= 0) t = t.slice(i + 6);
    t = t.replace(/\s+/g, '');
    if (/^MB[23]\./.test(t)) {
      const c = await this.expand(t);
      if (!c) {
        RADIO.say(this.why(c === null ? 'format' : 'checksum'));
        return { error: c === null ? 'format' : 'checksum' };
      }
      t = c;
    }
    return this.offer(t);
  },
  /* the page opened by a scanned code: the save is in the address, taken out of it at once */
  fromLink() {
    const m = /#save=([^&]+)/.exec(location.hash || '');
    if (!m) return;
    this.link = m[1];
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) {
      /* stays in the address */
    }
  },
  paint(q, cv) {
    const px = clamp(Math.floor(1000 / (q.n + 8)), 3, 12),
      c = cv.getContext('2d');
    cv.width = cv.height = (q.n + 8) * px;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#000';
    for (let y = 0; y < q.n; y++)
      for (let x = 0; x < q.n; x++) if (q.m[y * q.n + x]) c.fillRect((x + 4) * px, (y + 4) * px, px, px);
  },
  async qr() {
    let code;
    try {
      code = await this.short();
    } catch (e) {
      RADIO.say('A save cannot be packed for a QR code here.');
      return null;
    }
    const q = QR.make([
      [this.URL + '#save=MB3.', 'Byte'],
      [code.slice(4), 'Numeric']
    ]);
    if (!q) {
      RADIO.say('This base is too big for one QR code: export a file instead.');
      return null;
    } // the address in byte mode, the save's digits in numeric mode
    if (!this.box) {
      const b = (this.box = document.createElement('div'));
      b.id = 'qrbox';
      b.innerHTML =
        '<canvas></canvas><div class="t"></div><div><button data-a="img">SAVE THE IMAGE</button><button data-a="x">CLOSE</button></div>';
      document.body.appendChild(b);
      b.querySelector('[data-a=x]').onclick = () => {
        b.hidden = true;
      };
      b.querySelector('[data-a=img]').onclick = () => {
        const a = document.createElement('a');
        a.href = b.querySelector('canvas').toDataURL('image/png');
        a.download = this.name().replace('.txt', '.png');
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
    }
    this.paint(q, this.box.querySelector('canvas'));
    this.box.querySelector('[data-a=img]').hidden = !!CFG.we;
    this.box.querySelector('.t').textContent =
      'Point your phone\u2019s camera at it. The game opens there with this save and asks before loading it.';
    this.box.hidden = false;
    return q;
  },
  /* a picture of a code → the save in it, offered */
  async fromImage(src) {
    let text = null;
    try {
      const cv = document.createElement('canvas'),
        w = src.naturalWidth || src.width,
        h = src.naturalHeight || src.height;
      cv.width = w;
      cv.height = h;
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(src, 0, 0);
      if (typeof BarcodeDetector !== 'undefined')
        try {
          const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(cv);
          if (r && r[0]) text = r[0].rawValue;
        } catch (e) {
          /* our own reader then */
        }
      if (!text) text = QR.read(c.getImageData(0, 0, w, h).data, w, h);
    } catch (e) {
      text = null;
    }
    if (!text) {
      RADIO.say('No save found in that picture. Use the saved QR image or a screenshot of it.');
      return { error: 'format' };
    }
    return this.offerAny(text);
  },
  pickImage() {
    if (!this.imgIn) {
      const i = (this.imgIn = document.createElement('input'));
      i.type = 'file';
      i.accept = 'image/*';
      i.id = 'saveQr';
      i.style.display = 'none';
      i.onchange = () => {
        const f = i.files && i.files[0];
        if (f)
          createImageBitmap(f).then(
            b => this.fromImage(b),
            () => RADIO.say('That picture could not be opened.')
          );
      };
      document.body.appendChild(i);
    }
    this.imgIn.value = '';
    this.imgIn.click();
  }
};
const SELL_WAIT = 10; // s after the last click before a new "kept in stock" is put to the game (stepping 50 → 25 goes through 0: nothing is sold on the way — the user, 2026-12-03)
const TOUCH_SLOP = 12; // px a finger may wander and still be a tap
const BTN_DIM = 20; // s the bottom buttons are left alone before they go 70 % clear (the pointer over them brings them back)
const HELLO_SHOW = 180; // s the welcome to a new base stays once somebody is there
const AWAY_SHOW = 40,
  AWAY_IDLE = 300; // (AWAY_MIN, js/game.js: time away worth a summary;) how long it stays up once somebody is there (the mouse has moved); and with nobody there at all
const PILOT_NOTE = {
  off: 'Nothing is automatic.',
  assist: 'Flights are sent out automatically; you choose what to build.',
  full: 'The XO builds, upgrades and flies contracts, following the doctrine.'
};
/* the raids' line on the command platform's card: the mode, the day's limit, how the base stands */
const RAID_NOTE = {
  off: 'Music does not bring raids; it only makes the flare flicker.',
  cosmetic: 'Raids are just for show: you never lose anything.',
  losses: 'Raids can damage a module or a helicopter. During a raid, flights are 25 % faster.'
};
function raidHtml(S) {
  const R = S.raid;
  return (
    `<div class="sub">RAIDS<button class="mini${R.mode !== 'off' ? ' on' : ''}" data-act="raids">${R.mode.toUpperCase()}</button></div>` +
    (CFG.we || R.mode === 'off'
      ? ''
      : `<div class="sub">AUTO RAIDS<button class="mini${RAID.self ? ' on' : ''}" data-act="autoraid">${RAID.self ? 'ON' : 'OFF'}</button></div>`) + // a browser has no music of its own to bring them: they may come by themselves
    `<div class="note">${RAID_NOTE[R.mode]}` +
    (!CFG.we && R.mode !== 'off' && RAID.self
      ? ' Raids also start on their own from time to time, with or without music.'
      : '') +
    (R.mode !== 'off'
      ? `<br>Stops a wave ${Math.round(SIM.repelChance(S) * 100)} % of the time · ${R.repelled} of ${R.waves} stopped`
      : '') +
    '</div>'
  );
}
const HELI_ST = {
  ready: 'ready',
  out: 'on a mission',
  unload: 'unloading',
  service: 'being prepared',
  repair: 'under repair',
  move: 'moving here'
};
const HELI_NOTE = {
  light: 'fast, light loads, crew pickups',
  medium: 'good at everything',
  heavy: 'big loads, uses a lot of fuel',
  attack: 'escorts; defends the base in raids'
};
/* ---- the journal (the user, 2026-12-04): the chains of special contracts begun and flown, and the medals ---- */
const LOOK_SLOT = {
  base: 'base color scheme',
  heli: 'helicopter color scheme',
  camo: 'base camouflage',
  camoH: 'helicopter camouflage',
  frame: 'Iron Frame armor'
};
const lookSay = ([slot, id]) => `${LOOKS[slot][id].name} (${LOOK_SLOT[slot]})`;
const needSay = q =>
  q.what === 'rating'
    ? `rating ${q.need} (${q.have})`
    : q.what === 'module'
      ? `the ${DEFS[q.key].name}`
      : q.what === 'chain'
        ? `${CHAINS[q.id].name}`
        : `${DEPTS[q.d].name} at level ${q.need}`;
/* what a leg paid: its money, its looks, what else it brought */
function legGives(L) {
  const out = [];
  if (L.money) out.push('$' + fmt(L.money));
  if (L.look) for (const k of Array.isArray(L.look[0]) ? L.look : [L.look]) out.push(lookSay(k));
  if (L.frame) out.push('the Iron Frame');
  if (L.agent) {
    const O = OPERATIVES[L.agent];
    out.push(`${O.first} ${O.last} joins ${DEPTS[DEPT_I[O.d]].name}`);
  }
  if (L.gives) out.push(L.gives);
  return out.join(' · ');
}
/* a chain the player has had word of: a leg flown, or one on the board or in the air now */
function questSeen(S, id) {
  const st = SIM.chain(S, id);
  return !!st && (st.step > 0 || st.n > 0 || SIM.sagaBusy(S, id));
}
/* what a chain's next leg waits for — never a word of a module still kept secret */
function questWait(S, id) {
  const st = SIM.chain(S, id),
    m = SIM.sagaMissing(S, id);
  if (SIM.sagaBusy(S, id))
    return S.board.some(c => c.kind === 'special' && SAGA[c.leg].chain === id)
      ? 'available now in FLIGHTS'
      : 'in progress';
  if (m.some(q => q.what === 'module' && secretKey(S, q.key))) return 'more to come later';
  return m.length
    ? 'requires ' + m.map(needSay).join(', ')
    : S.t < st.at
      ? 'next mission in ' + fmtTime(st.at - S.t)
      : 'coming soon';
}
/* the chains: a row each; one picked (c.q): what it is about, every leg flown with what it paid, and the next leg only — the rest is not told.
   A chain flown to its end shows all of it and what it gave. */
function questsHtml(S, c) {
  const ids = Object.keys(CHAINS).filter(id => questSeen(S, id));
  if (c.q && !ids.includes(c.q)) c.q = null;
  if (!c.q) {
    if (!ids.length)
      return '<div class="note">No special contracts yet. They show up in FLIGHTS, marked with a star.</div>';
    let h = '<div class="list">';
    for (const id of ids) {
      const C = CHAINS[id],
        st = SIM.chain(S, id),
        done = SIM.chainDone(S, id);
      h += `<button class="row" data-act="quest" data-id="${id}"><b>★ ${C.name}</b><span class="what">${C.about}</span><span class="cost${done ? ' gold' : ''}">${C.loop ? '× ' + (st.n || 0) : done ? 'DONE' : st.step + ' / ' + C.legs.length}</span></button>`;
    }
    return h + '</div>';
  }
  const C = CHAINS[c.q],
    st = SIM.chain(S, c.q),
    done = SIM.chainDone(S, c.q),
    n = C.loop ? 0 : st.step;
  let h = `<div class="sub">★ ${C.name.toUpperCase()}<span class="pg">${C.loop ? '× ' + (st.n || 0) : done ? 'DONE' : n + ' / ' + C.legs.length}</span><button class="mini" data-act="quest" data-id="">◀ ALL</button></div><div class="note">${C.about}</div>`;
  for (let k = 0; k < n; k++) {
    const L = SAGA[C.legs[k]];
    h += `<div class="leg done"><b>✔ ${L.name}</b><span>${L.text}</span><i>${legGives(L)}</i></div>`;
  }
  const dark = !done && SIM.sagaMissing(S, c.q).some(q => q.what === 'module' && secretKey(S, q.key)); // the next leg waits for a module still kept secret: not even its name is told
  if (dark) h += '<div class="leg next"><b>▸ …</b><span>No news yet.</span><i>more to come later</i></div>';
  else if (!done) {
    const L = SAGA[C.legs[n]];
    h += `<div class="leg next"><b>▸ ${L.name}</b><span>${L.text}</span><i>${C.loop && st.n ? `completed ${st.n} ${st.n === 1 ? 'time' : 'times'} · ` : ''}${questWait(S, c.q)}</i></div>`;
  }
  if (done || (C.loop && st.n)) h += `<div class="note"><b class="gold">Reward: ${C.gives}.</b></div>`;
  else if (C.legs.length - n > 1)
    h += `<div class="note">${C.legs.length - n - 1} more ${C.legs.length - n - 1 === 1 ? 'mission' : 'missions'} after this one.</div>`;
  return h;
}
/* the medals: a record each — its marks won out of all, how far the next is. Short, so that all six fit a phone (the user, 2026-12-04: the
   smallest screen is the one to mind); the looks its marks have brought open under the one clicked (c.m). A mark not won names no look. */
function medalsHtml(S, c) {
  let h = '';
  const fr = !!(S.frame && S.frame.home);
  for (const M of SIM.medals(S)) {
    const got = M.tiers.filter(t => t.got),
      next = M.tiers.find(t => !t.got),
      prev = got.length ? got[got.length - 1].need : 0,
      say = v => (M.k === 'earned' ? '$' : '') + fmt(v);
    const won = got.flatMap(t => t.looks).filter(k => fr || k[0] !== 'frame'),
      open = c.m === M.k;
    h +=
      `<button class="leg${next ? '' : ' done'}${open ? ' open' : ''}" data-act="medal" data-k="${M.k}"><b>${M.name}<em>${got.length} / ${M.tiers.length} ★</em></b><span>${say(M.have)} ${M.what}${next ? ' · next at ' + say(next.need) : ' · all stars earned'}${won.length ? ` · ${won.length} ${won.length === 1 ? 'skin' : 'skins'} ${open ? '▴' : '▾'}` : ''}</span>` +
      (next
        ? `<span class="prog"><i style="width:${(clamp((M.have - prev) / Math.max(1, next.need - prev), 0, 1) * 100).toFixed(1)}%"></i></span>`
        : '') +
      (open
        ? `<i>${won.length ? 'Unlocked: ' + won.map(lookSay).join(' · ') : 'No skins unlocked yet'}${next && next.looks.some(k => fr || k[0] !== 'frame') ? ' — the next star unlocks another' : ''}</i>`
        : '') +
      '</button>';
  }
  return h;
}
/* the training ground's part of its card (the user, 2026-12-04): the department on its courses and the order they are taken in — a button
   each, a click steps it —, who is on a course and for how long yet, the seats still free */
const TRAIN_DOC = {
  top: ['BEST FIRST', 'The highest grades train first: you get a Master sooner.'],
  low: ['JUNIORS FIRST', 'The lowest grades train first: the shortest courses.'],
  even: ['BALANCED', 'One from the highest grades, then one from the lowest, taking turns.']
};
function trainHtml(S, cell) {
  const T = cell.tr || { d: null, doc: 'even' },
    seats = DEFS.academy.seats[cell.lvl - 1],
    on = S.staff.filter(p => p.tr),
    more = T.d !== null && SIM.trainPool(S, T.d).length > 0;
  let h = `<div class="sub">TRAINING<button class="mini${T.d !== null ? ' on' : ''}" data-act="trdept">${T.d === null ? 'NOBODY' : DEPTS[T.d].name.toUpperCase()}</button><button class="mini" data-act="trdoc">${TRAIN_DOC[T.doc][0]}</button></div><div class="list">`;
  for (const p of on)
    h += `<div class="row heli"><b>${SIM.person(p).name}</b><span class="what">${DEPTS[p.d].key.toUpperCase()} · ${GRADES[p.g - 1]} → ${GRADES[p.g]}${p.w ? ' · in the medbay' : ''}</span><span class="cost">${cell.down || p.w ? 'waiting' : fmtTime(p.tr)}</span></div>`;
  for (let k = on.length; k < seats; k++)
    h += `<div class="row heli"><b>Free seat</b><span class="what">${T.d === null ? 'pick a department' : more ? 'next course starts soon' : 'nobody left to train in ' + DEPTS[T.d].name}</span><span class="cost"></span></div>`;
  return (
    h +
    `</div><div class="note">${TRAIN_DOC[T.doc][1]} Each course gives one grade (${TRAIN.map((t, g) => fmtTime(SIM.trainTime(S, g + 1))).join(' · ')}). People in training do not fly contracts.</div>`
  );
}
/* a platform's helicopters on its card: who is based there, and what can be bought for a free bay */
function fleetHtml(S, cell, sure, moving) {
  const nb = SIM.bays(cell);
  if (!nb) return '';
  const hs = SIM.based(S, cell);
  let h = `<div class="sub">HELICOPTERS<span class="pg">${hs.length} / ${nb}</span></div><div class="list">`;
  if (moving && hs.some(x => x.id === moving && x.st === 'ready')) {
    const x = hs.find(x => x.id === moving),
      sites = SIM.moveSites(S, moving); // MOVE: where to — the platforms with a free bay for it, the nearest first (eight at most: no scrolling)
    h = `<div class="sub">MOVE THE ${HELI[x.type].name.toUpperCase()} TO<button class="mini" data-act="moveoff">CANCEL</button></div><div class="list">`;
    for (const c of sites.slice(0, 8))
      h += `<button class="row" data-act="moveto" data-i="${c.i}" data-j="${c.j}"><b>${DEFS[c.key].name}</b><span class="what">site ${c.i}, ${c.j} · ${SIM.bays(c) - SIM.based(S, c).length} free</span><span class="cost">${fmtTime(SIM.canMoveHeli(S, moving, c.i, c.j).time)}</span></button>`;
    return (
      h +
      (sites.length
        ? ''
        : '<div class="row heli"><b>No platform has a free bay for it</b><span class="what"></span><span class="cost"></span></div>') +
      (sites.length > 8 ? `<div class="note">${sites.length - 8} more farther away are not shown.</div>` : '') +
      '</div>'
    );
  }
  for (const x of hs) {
    const s = SIM.canSellHeli(S, x.id); // SELL asks once more: the second click sells
    h += `<div class="row heli"><b>${HELI[x.type].name}</b><span class="what">${HELI[x.type].cls} · ${x.hit ? 'hit, ' : ''}${HELI_ST[x.st]}</span><span class="cost">${x.st === 'ready' ? `<button class="mini" data-act="move" data-id="${x.id}">MOVE</button>` + (s.ok ? `<button class="mini${sure === x.id ? ' on' : ''}" data-act="sell" data-id="${x.id}">${sure === x.id ? 'SURE? ' : 'SELL '}$${fmt(s.money)}</button>` : '') : fmtTime(x.t)}</span></div>`;
  }
  const full = hs.length >= nb && cell.lvl >= DEFS[cell.key].bays.length; // every bay taken and no level left to bring more: nothing to offer (the user, 2026-12-04)
  if (cell.key !== 'command' && !full)
    for (const t in HELI) {
      const r = SIM.canBuyHeli(S, cell.i, cell.j, t),
        cost = SIM.heliCost(S, t),
        locked = !r.ok && r.why !== 'cost';
      h +=
        `<button class="row${r.ok ? '' : locked ? ' locked' : ' poor'}" data-act="heli" data-type="${t}"${r.ok ? '' : ' disabled'}><b>+ ${HELI[t].name}</b>` +
        `<span class="what">${r.why === 'level' ? 'needs this platform at level ' + r.need : r.why === 'full' ? 'no free bay — upgrade' : r.why === 'down' ? 'damaged' : HELI_NOTE[t]}</span><span class="cost">${costHtml(S, cost)}</span></button>`;
    }
  return h + '</div>';
}
const UI = {
  sellPend: {},
  on: false,
  drag: null,
  dragged: false,
  awayT: 0,
  awaySeen: false,
  mode: null,
  card: null,
  sel: null,
  ghosts: [],
  ghostMat: null,
  t: 0,
  idle: 0,
  hidden: false,
  el: {},
  init() {
    if (!GAME.on || QS.get('hud') === '0') return;
    const $ = id => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      away: $('away'),
      bar: $('bar'),
      build: $('buildBtn'),
      ops: $('opsBtn'),
      crew: $('crewBtn'),
      paint: $('paintBtn'),
      card: $('card'),
      hint: $('hint'),
      ask: $('ask')
    };
    this.el.crew.onclick = e => {
      e.stopPropagation();
      if (this.card && this.card.type === 'crew') this.close();
      else {
        this.setMode(null);
        this.open({ type: 'crew', dept: null, page: 0, sel: 0 }, 0, 0);
      }
    };
    this.el.ops.onclick = e => {
      e.stopPropagation();
      if (this.card && this.card.type === 'ops') this.close();
      else {
        this.setMode(null);
        this.open({ type: 'ops' }, 150, innerHeight - 120);
      }
    };
    this.el.hud.hidden = false;
    this.on = true;
    this.el.build.onclick = e => {
      e.stopPropagation();
      this.setMode(this.mode === 'build' ? null : 'build');
    };
    this.press(this.el.card, '[data-act]', d => this.act(d));
    this.press(this.el.bar, '[data-res]', (d, e) => {
      if (d.res === 'oil' || d.res === 'fuel') this.open({ type: 'res', res: d.res }, e.clientX - 150, e.clientY + 30);
      else if (d.res === 'mat') this.open({ type: 'market' }, e.clientX, e.clientY + 30);
      else if (d.res === 'fleet') this.open({ type: 'ops' }, e.clientX - 380, e.clientY + 30);
      else if (d.res === 'crew') this.open({ type: 'crew', dept: null, page: 0, sel: 0 }, 0, 0);
    });
    const cv = document.getElementById('c');
    cv.addEventListener('click', e => {
      if (this.dragged) {
        this.dragged = false;
        return;
      }
      this.click(e.clientX, e.clientY);
    });
    // a drag on the scene moves the view (a press that does not travel is a click)
    cv.addEventListener('mousedown', e => {
      if (e.button === 0) {
        this.drag = { x: e.clientX, y: e.clientY, far: 0 };
        this.dragged = false;
      }
    });
    addEventListener('mousemove', e => {
      const d = this.drag;
      if (!d) return;
      if (!(e.buttons & 1)) {
        this.drag = null;
        return;
      }
      d.far += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y);
      if (d.far > 6) {
        if (!this.dragged) {
          this.dragged = true;
          this.close();
        }
        viewPan(e.clientX - d.x, e.clientY - d.y);
      }
      d.x = e.clientX;
      d.y = e.clientY;
    });
    addEventListener('mouseup', () => {
      if (this.drag && this.dragged) viewKeep();
      this.drag = null;
    });
    // fingers (a phone's browser; the user, 2026-12-03: the page's own zoom blurred everything): one drags the view, two pinch
    // the game's zoom (VIEW.k). The page itself never zooms (touch-action, the viewport meta). A tap still comes as a click.
    const span = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY),
      grab = t => {
        this.touch =
          t.length >= 2
            ? { d: Math.max(1, span(t)), k: VIEW.k }
            : t.length
              ? { x: t[0].clientX, y: t[0].clientY, x0: t[0].clientX, y0: t[0].clientY }
              : null;
      };
    cv.addEventListener(
      'touchstart',
      e => {
        this.idle = 0;
        this.awaySeen = true;
        this.dragged = false;
        grab(e.touches);
      },
      { passive: true }
    );
    cv.addEventListener(
      'touchmove',
      e => {
        const T = this.touch,
          t = e.touches;
        if (!T || !t.length) return;
        if (T.d && t.length >= 2) {
          e.preventDefault();
          if (!this.dragged) {
            this.dragged = true;
            this.close();
          }
          VIEW.k = (T.k * T.d) / Math.max(1, span(t));
          viewPlace();
          updateCamera();
          this.roam();
        } else if (!T.d) {
          const dx = t[0].clientX - T.x,
            dy = t[0].clientY - T.y; // a drag once the finger is TOUCH_SLOP from where it came down (not the path it wandered), and only when the view has anywhere to go: a shaky tap stays a tap and closes nothing
          if (!this.dragged && viewRoam() && Math.hypot(t[0].clientX - T.x0, t[0].clientY - T.y0) > TOUCH_SLOP) {
            this.dragged = true;
            this.close();
          }
          if (this.dragged) {
            e.preventDefault();
            viewPan(dx, dy);
          }
          T.x = t[0].clientX;
          T.y = t[0].clientY;
        }
      },
      { passive: false }
    );
    const lift = e => {
      if (this.dragged) viewKeep();
      grab(e.touches);
      if (!e.touches.length) this.dragged = false;
    }; // a finger left of a pinch goes on as a drag; no click follows a touch that moved
    cv.addEventListener('touchend', lift);
    cv.addEventListener('touchcancel', lift);
    for (const b of document.querySelectorAll('#view button'))
      b.onclick = e => {
        e.stopPropagation();
        const v = b.dataset.v,
          P = { l: [-1, 0], r: [1, 0], u: [0, 1], d: [0, -1] }[v];
        if (P) viewStep(P[0], P[1]);
        else if (v === 'set') {
          if (this.card && this.card.type === 'settings') this.close();
          else {
            this.setMode(null);
            this.open({ type: 'settings' }, innerWidth, 0);
          }
        } else if (v === 'home') viewHome();
        else viewZoom(v === 'in' ? 1 : -1);
        this.roam();
      };
    addEventListener('mousemove', () => {
      this.idle = 0;
      this.awaySeen = true;
      if (this.hidden) {
        this.hidden = false;
        this.el.hud.classList.remove('away');
      }
    });
    this.el.paint.onclick = e => {
      e.stopPropagation();
      if (this.card && this.card.type === 'paint') this.close();
      else {
        this.setMode(null);
        this.open({ type: 'paint', tab: 'base' }, 0, 0);
      }
    };
    this.el.away.onclick = e => {
      e.stopPropagation();
      if (this.helloOn && this.helloStep !== 'hello') {
        // Wallpaper Engine's question (UI.hello): only its buttons do anything; × skips it
        const b = e.target.closest('[data-hello]'),
          k = b ? b.dataset.hello : e.target.closest('.hd button') ? 'done' : null;
        if (!k) return;
        if (k === 'done') GAME.introDone();
        this.helloShow(k === 'done' ? 'hello' : k === 'back' ? 'ask' : k);
        return;
      }
      this.awayT = 0;
      this.el.away.hidden = true;
      this.helloRead();
    };
    const flush = () => {
      for (const k in this.sellPend) {
        if (this.sellPend[k].game === GAME.S.created) GAME.cmd('setSell', k, this.sellPend[k].v);
        delete this.sellPend[k];
      }
    }; // the page going away: a mark still waiting is put to the game now, not lost
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
    this.dims = [
      { el: $('btns'), t: 0 },
      { el: $('view'), t: 0 }
    ];
    this.welcome(GAME.away);
    this.hello();
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xe0b45a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      fog: false
    });
    this.refresh();
    this.awayPlace();
  },
  /* Clicks on what is drawn again and again (the bar four times a second, a card whenever its text changes): the
     element pressed may be gone by the time the button comes up, and then no click ever reaches it. So a press is
     taken on the container: the same thing (by its data-*) under the pointer at mouse down and at mouse up. A
     click that comes without them (a scripted one) is taken as it is. */
  press(box, sel, fn) {
    const sig = t => JSON.stringify(t.dataset);
    let down = null,
      done = false;
    box.addEventListener('mousedown', e => {
      const t = e.button === 0 && e.target.closest(sel);
      down = t && !t.disabled ? sig(t) : null;
      done = false;
    });
    box.addEventListener('mouseup', e => {
      const t = e.target.closest(sel),
        ok = !!t && !t.disabled && down !== null && sig(t) === down;
      down = null;
      if (ok) {
        done = true;
        fn(Object.assign({}, t.dataset), e);
      }
    });
    box.addEventListener('click', e => {
      e.stopPropagation();
      if (done) {
        done = false;
        return;
      }
      const t = e.target.closest(sel);
      if (t && !t.disabled) fn(Object.assign({}, t.dataset), e);
    });
  },
  /* a question in the middle of the screen, two buttons (it shows whatever the interface is set to) */
  ask(html, yes, fn) {
    const e = this.el.ask;
    if (!e) return;
    e.innerHTML = `${html}<button data-a="y">${yes}</button><button data-a="n">CANCEL</button>`;
    e.hidden = false;
    e.onclick = ev => ev.stopPropagation();
    e.querySelector('[data-a=y]').onclick = () => {
      e.hidden = true;
      fn();
    };
    e.querySelector('[data-a=n]').onclick = () => {
      e.hidden = true;
    };
  },
  /* the WE property "Reset progress" switched on: nothing is reset without this click */
  askReset() {
    this.ask(
      '<b>RESET ALL PROGRESS?</b><span>The base starts over from one platform. A backup of this game is kept.</span>',
      'RESET',
      () => {
        this.close();
        this.setMode(null);
        GAME.reset();
        this.el.away.hidden = true;
        this.helloOn = false;
        this.hello();
        RADIO.say('Progress reset — a new base.');
      }
    );
  },
  /* a base just begun (GAME.greeting): what this is and what there is to do, in the box of "while you were away". It stays for HELLO_SHOW s from the
     first mouse movement, or until a click; left unread by nobody at all, it is said again at the next start. */
  hello() {
    if (GAME.greeting() && this.el.away.hidden) this.helloShow(CFG.we && !GAME.introSeen() ? 'ask' : 'hello');
  },
  /* In Wallpaper Engine only, once for this storage (the user, 2026-12-06): first a question — what is this wallpaper for? — and for each answer the
     properties to set (HELLO_WANT); DONE goes on to the welcome. A browser has none of those properties: the welcome only. */
  helloShow(step) {
    const e = this.el.away,
      was = this.helloOn && !e.hidden;
    this.helloStep = step;
    e.classList.add('hello');
    if (step !== 'hello') {
      const W = HELLO_WANT[step],
        btn = (k, t) => `<button data-hello="${k}">${t}</button>`;
      e.innerHTML = W
        ? `<div class="hd"><b>${W.name}</b><span>Wallpaper Engine properties</span><button>×</button></div><div>Open this wallpaper's properties in Wallpaper Engine and set:</div>` +
          W.set.map(([p, v]) => `<div class="set"><b>${p}</b> → ${v}</div>`).join('') +
          '<div>You can change any of these later.</div><div class="picks">' +
          btn('back', '◀ BACK') +
          btn('done', 'DONE') +
          '</div>'
        : '<div class="hd"><b>WELCOME ABOARD</b><span>one question first</span><button>×</button></div><div>What do you expect from this wallpaper?</div><div class="picks">' +
          Object.keys(HELLO_WANT)
            .map(k => btn(k, HELLO_WANT[k].name))
            .join('') +
          '</div>';
      this.awayPlace();
      e.hidden = false;
      this.awayT = Infinity;
      if (!was) {
        this.awayIdle = 0;
        this.awaySeen = false;
      }
      this.helloOn = true;
      return; // no time limit while it waits for an answer (nobody there at all: AWAY_IDLE still puts it away, unanswered)
    }
    const we = CFG.we,
      L = [
        'This is your base: one platform out at sea. It runs on its own — it pumps oil, turns it into fuel and sells it.',
        '<b>BUILD</b> — add platforms: rigs for oil, storage, a helipad, quarters for the crew. Click a platform to upgrade it.',
        '<b>FLIGHTS</b> — helicopters fly contracts for money, materials and people. They are sent out automatically, but you can pick a contract yourself at any time.',
        '<b>CREW</b> — new people join six departments. Higher department levels speed up work and unlock new contracts.',
        'Tap a number in the top bar to see the details — oil, fuel, the materials market.'
      ].concat(
        we
          ? [
              '<b>RAIDS</b> — music playing on this computer brings raiders. The wallpaper’s properties set whether they can do damage.'
            ]
          : [],
        [
          `<b>AWAY</b> — the base keeps working without you, up to ${OFFLINE_H} hours at a time. A Comms platform extends that.`
        ]
      );
    e.innerHTML =
      '<div class="hd"><b>WELCOME ABOARD</b><span>a new base</span><button>×</button></div>' +
      L.map(s => `<div>${s}</div>`).join('');
    this.awayPlace();
    e.hidden = false;
    this.awayT = HELLO_SHOW;
    if (!was) {
      this.awayIdle = 0;
      this.awaySeen = false;
    }
    this.helloOn = true;
  },
  awayPlace() {
    const b = this.el.bar.getBoundingClientRect(),
      h = this.el.hud.getBoundingClientRect();
    if (b.height) this.el.away.style.top = Math.round(b.bottom - h.top + 8) + 'px';
  }, // under the bar, however many rows a narrow screen folds it into
  helloOff() {
    if (this.helloOn) {
      this.el.away.hidden = true;
      this.awayT = 0;
      this.helloRead();
    }
  }, // another game is taken over (an import): this welcome was not for it
  helloRead() {
    if (!this.helloOn) return;
    this.helloOn = false;
    this.helloStep = null;
    this.el.away.classList.remove('hello');
    GAME.greeted();
  },
  /* "while you were away": what the time away brought, shown once on return (a click or AWAY_SHOW s put it away) */
  welcome(a) {
    if (!a || a.credited < AWAY_MIN || this.helloOn) return; // a welcome still up stays: a new base has little to sum up, and the welcome was not read yet
    const n = t => a.events.filter(e => e.type === t).length,
      sum = (t, f) => a.events.filter(e => e.type === t).reduce((s, e) => s + f(e), 0),
      L = [],
      g = a.gain;
    L.push(`<b>+$${fmt(Math.max(0, g.money))}</b> earned`);
    const st = ['oil', 'fuel', 'mat']
      .filter(k => Math.abs(g[k]) >= 1)
      .map(k => `${g[k] > 0 ? '+' : '−'}${fmt(Math.abs(g[k]))} ${k === 'mat' ? 'materials' : k}`);
    if (st.length) L.push(st.join(' · '));
    const jobs = n('built') + n('upgraded');
    if (jobs)
      L.push(
        `${jobs} ${jobs === 1 ? 'job' : 'jobs'} finished` +
          (n('built') ? ` — ${n('built')} new ${n('built') === 1 ? 'platform' : 'platforms'}` : '')
      );
    const back = n('unloaded'),
      lost = a.events.filter(e => e.type === 'unloaded' && !e.ok).length;
    if (back)
      L.push(`${back} ${back === 1 ? 'helicopter' : 'helicopters'} returned` + (lost ? ` (${lost} damaged)` : ''));
    const sg = n('saga');
    if (sg) L.push(`<b>${sg}</b> special ${sg === 1 ? 'contract' : 'contracts'} done`);
    const ships = n('shipout');
    if (ships)
      L.push(
        `${ships} supply ${ships === 1 ? 'ship' : 'ships'} visited` +
          (sum('shipout', e => e.money) ? ` — $${fmt(sum('shipout', e => e.money))} for oil` : '')
      );
    const crew = sum('hired', e => e.ids.length);
    if (crew) L.push(`${crew} new ${crew === 1 ? 'recruit' : 'recruits'} joined`);
    if (a.capped) L.push(`Only the first ${fmtTime(a.credited)} counted — a Comms platform raises this limit.`); // ("Nothing new took off while you were away" stood here otherwise: taken out, the user, 2026-12-04 — it read as news, every time)
    this.el.away.innerHTML =
      `<div class="hd"><b>WHILE YOU WERE AWAY</b><span>${fmtTime(a.away)}</span><button>×</button></div>` +
      L.map(s => `<div>${s}</div>`).join('');
    this.awayPlace();
    this.el.away.hidden = false;
    this.awayT = AWAY_SHOW;
    this.awayIdle = 0;
    this.awaySeen = false; // somebody there is known by a mouse movement from now on
    RADIO.say(`Welcome back — ${fmtTime(a.away)} away, $${fmt(Math.max(0, g.money))} earned.`);
  },
  /* ---- frame ---- */
  update(dt) {
    if (!this.on) return;
    if (SAVEIO.pend != null) SAVEIO.take();
    if (SAVEIO.link) {
      const t = SAVEIO.link;
      SAVEIO.link = null;
      SAVEIO.offerAny(t);
    }
    for (const k in this.sellPend) {
      const p = this.sellPend[k];
      if (p.game !== GAME.S.created)
        delete this.sellPend[k]; // another game since (an import, a reset): not its mark
      else if ((p.t -= dt) <= 0) {
        GAME.cmd('setSell', k, p.v);
        delete this.sellPend[k];
        if (this.card && (this.card.type === 'res' || this.card.type === 'market')) this.draw();
      }
    }
    if (this.helloOn && this.helloStep === 'hello' && !this.awaySeen && CFG.we && !GAME.introSeen())
      this.helloShow('ask'); // Wallpaper Engine known only now (its properties came after the start): the question first
    if (this.awayT > 0 && this.awaySeen && (this.awayT -= dt) <= 0) {
      this.el.away.hidden = true;
      this.helloRead();
    } // counted from the first mouse movement: somebody is there to read it
    else if (this.awayT > 0 && !this.awaySeen && (this.awayIdle = (this.awayIdle || 0) + dt) > AWAY_IDLE) {
      this.awayT = 0;
      this.el.away.hidden = true;
    } // nobody came: it does not stay on the wallpaper for ever
    this.idle += dt;
    if (!this.hidden && CFG.we && CFG.hudHide > 0 && this.idle > CFG.hudHide && !this.mode && !this.card) {
      this.hidden = true;
      this.el.hud.classList.add('away');
    }
    for (const d of this.dims) {
      d.t = !CFG.we || d.el.matches(':hover') || this.mode || this.card ? 0 : d.t + dt;
      d.el.classList.toggle('dim', d.t > BTN_DIM);
    }
    if (this.mode === 'build') for (const g of this.ghosts) g.material.opacity = 0.4 + 0.2 * Math.sin(T * 3);
    if ((this.t -= dt) <= 0) {
      this.t = 0.25;
      this.refresh();
      if (!this.el.away.hidden) this.awayPlace();
    }
  },
  /* Markup put into an element by changing what differs, node by node, instead of writing it all anew (the user,
     2026-12-03: buttons and list rows blinked under the pointer — a card with a running number in it was written
     again several times a second, and a new element is not hovered until the pointer moves). An element that stays
     the same kind in the same place is kept: its hover, its scroll. */
  morph(root, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    this.alike(root, t.content);
  },
  alike(a, b) {
    let end = null;
    const live = n => {
      if (n && n.nodeType === 1 && n.hasAttribute('data-keep')) {
        end = n;
        return null;
      }
      return n;
    }; // an element marked data-keep (a card's pager) is not the markup's: left as it is, at the end
    let x = live(a.firstChild),
      y = b.firstChild;
    while (y) {
      const next = y.nextSibling;
      if (x && x.nodeType === y.nodeType && x.nodeName === y.nodeName) {
        if (x.nodeType === 1) {
          for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
          for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
          this.alike(x, y);
        } else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
        x = live(x.nextSibling);
      } else a.insertBefore(y, x || end);
      y = next;
    }
    while (x) {
      const n = live(x.nextSibling);
      a.removeChild(x);
      x = n;
    }
  },
  refresh() {
    const S = GAME.S,
      r = S.res,
      cap = SIM.cap(S),
      rt = SIM.rates(S),
      jobs = S.cells.filter(c => c.job).length,
      net = SIM.flow(S).oil.net; // oil: what is left after the refineries, as its card sums it
    const cell = (k, label, val, sub) =>
      `<div class="res" data-res="${k}"><span class="lbl">${label}</span><b>${val}</b><i>${sub}</i></div>`;
    this.morph(
      this.el.bar,
      cell('money', 'FUNDS', '$' + fmt(r.money), '') +
        cell(
          'oil',
          'OIL',
          fmt(r.oil),
          `/ ${fmt(cap.oil)} · ${net < 0 ? '−' : '+'}${Math.abs(net) >= 100 ? fmt(Math.abs(net)) : +Math.abs(net).toFixed(1)}/min`
        ) +
        cell(
          'fuel',
          'FUEL',
          fmt(r.fuel),
          `/ ${fmt(cap.fuel)}` + (rt.refine ? ` · +${fmt(rt.refine / REFINE)}/min` : '')
        ) +
        cell('mat', 'MATERIALS', fmt(r.mat), `/ ${fmt(cap.mat)}` + (rt.mat ? ` · +${rt.mat}/min` : ' · buy')) +
        cell('base', 'PLATFORMS', `${S.cells.length}`, `/ ${SIM.limit(S)}` + (jobs ? ` · ${jobs} building` : '')) +
        cell(
          'crew',
          'CREW',
          `${S.people.n}`,
          `/ ${SIM.staffCap(S)}` + (S.people.reserve ? ` · ${S.people.reserve} waiting` : '')
        ) +
        cell(
          'fleet',
          'FLEET',
          `${S.helis.filter(h => h.st === 'ready').length}`,
          `/ ${S.helis.length} ready` +
            (SIM.allBays(S) > S.helis.length ? ` · ${SIM.allBays(S) - S.helis.length} free` : '')
        ) +
        (S.raid.alert || RAID.phase === 'wave' ? '<div class="res alert"><b>RAID</b></div>' : '')
    ); // for as long as the raid is on the screen, not only while the sirens sound
    this.el.ops.classList.toggle('on', !!this.card && this.card.type === 'ops');
    this.el.crew.classList.toggle('on', !!this.card && this.card.type === 'crew');
    this.el.paint.classList.toggle('on', !!this.card && this.card.type === 'paint');
    this.el.build.classList.toggle('on', this.mode === 'build');
    this.roam();
    document.body.classList.toggle('web', !CFG.we); // the settings button: in a browser only
    // something affordable to build: a mark on the button
    this.el.build.classList.toggle(
      'can',
      this.mode !== 'build' &&
        this.sites().length > 0 &&
        MODULE_KEYS.some(k => {
          const c = SIM.cost(S, k, 1, true);
          return (
            !DEFS[k].unique &&
            !(DEFS[k].max && SIM.count(S, k) >= DEFS[k].max) &&
            !SIM.missing(S, k, 1).length &&
            SIM.afford(S, c)
          );
        })
    );
    if (this.card) this.draw();
  },
  /* ---- BUILD mode: ghost outlines where a platform may go ---- */
  sites() {
    const S = GAME.S,
      out = [],
      seen = new Set();
    if (S.cells.length >= SIM.limit(S)) return out;
    for (const c of S.cells)
      for (const [a, b] of SIDES) {
        const i = c.i + a,
          j = c.j + b,
          k = i + ',' + j;
        if (seen.has(k) || SIM.at(S, i, j)) continue;
        seen.add(k);
        if (SIM.pierBlocks(S, i, j)) continue; // the sea side of a pier
        out.push({ i, j });
      }
    return out;
  },
  setMode(m) {
    if (m) this.wake();
    this.mode = m;
    this.close();
    for (const g of this.ghosts) {
      g.removeFromParent();
      g.geometry.dispose();
    }
    this.ghosts.length = 0;
    if (m === 'build') {
      const sites = this.sites();
      for (const s of sites) {
        const g = this.ghost();
        g.position.set(s.i * GRID, 0, s.j * GRID);
        g.userData.site = s;
        scene.add(g);
        this.ghosts.push(g);
      }
      this.hint(sites.length ? 'Pick a site' : GAME.S.cells.length >= SIM.limit(GAME.S) ? WHY.limit : 'No free site');
    } else this.hint('');
    this.refresh();
  },
  /* a ghost site: the deck's outline with corner posts down to the sea (one small mesh) */
  ghost() {
    const H = DECK_HALF,
      parts = [],
      add = (w, h, d, x, y, z) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, z);
        parts.push(g);
      };
    for (const s of [-1, 1]) {
      add(H * 2, 0.6, 0.8, 0, MAIN_Y, s * H);
      add(0.8, 0.6, H * 2, s * H, MAIN_Y, 0);
      add(8, 0.4, 0.5, 0, MAIN_Y, s * 2);
      add(0.5, 0.4, 8, s * 2, MAIN_Y, 0);
    }
    for (const [sx, sz] of LAT_C) add(0.8, MAIN_Y, 0.8, sx * (H - 3.5), MAIN_Y / 2, sz * (H - 3.5));
    const pos = [],
      nor = [];
    for (const g of parts) {
      const n = g.toNonIndexed();
      pos.push(n.attributes.position.array);
      nor.push(n.attributes.normal.array);
      n.dispose();
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(concatF32(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(concatF32(nor), 3));
    const m = new THREE.Mesh(geo, this.ghostMat);
    m.renderOrder = 6;
    return m;
  },
  /* the arrows and the grabbing hand are there only while the base does not fit the frame */
  roam() {
    document.body.classList.toggle('roam', viewRoam());
  },
  hint(s) {
    this.el.hint.textContent = s;
    this.el.hint.hidden = !s;
  },
  /* ---- clicks on the scene ---- */
  /* the cell under a screen point: the deck plane first, then the sea (a click on a tall building lands a little off
     its deck; the nearest platform within reach wins) */
  cellAt(x, y) {
    const nx = (x / innerWidth) * 2 - 1,
      ny = -((y / innerHeight) * 2 - 1),
      p = new V3();
    let best = null,
      bd = 1e9;
    for (const h of [MAIN_Y, MAIN_Y + 12, 0]) {
      groundAt(nx, ny, h, p);
      const i = Math.round(p.x / GRID),
        j = Math.round(p.z / GRID),
        d = Math.max(Math.abs(p.x - i * GRID), Math.abs(p.z - j * GRID));
      if (
        d < DECK_HALF + 2 &&
        d < bd &&
        (SIM.at(GAME.S, i, j) || this.ghosts.some(g => g.userData.site.i === i && g.userData.site.j === j))
      ) {
        bd = d;
        best = { i, j };
      }
      if (best && h === MAIN_Y) break;
    }
    return best;
  },
  click(x, y) {
    if (!this.on) return;
    const c = this.cellAt(x, y);
    if (!c) {
      if (this.card) this.close();
      else if (this.mode) this.setMode(null);
      return;
    }
    const cell = SIM.at(GAME.S, c.i, c.j);
    if (cell) {
      if (this.mode) this.setMode(null);
      this.open({ type: 'platform', i: c.i, j: c.j }, x, y);
    } else if (this.mode === 'build') this.open({ type: 'site', i: c.i, j: c.j }, x, y);
  },
  /* ---- cards ---- */
  /* the buttons back to full at once (a card or a mode has just been opened: not a frame later) */
  wake() {
    for (const d of this.dims || []) {
      d.t = 0;
      d.el.classList.remove('dim');
    }
  },
  open(card, x, y) {
    this.wake();
    this.card = card;
    card.px = x;
    card.py = y;
    this.el.card.scrollTop = 0;
    this.el.card.hidden = false;
    this.refresh();
    this.place(x, y);
  },
  close() {
    this.card = null;
    this.cardHtml = null;
    this.el.card.hidden = true;
  },
  /* the room a docked card has: under the bar (three or four rows of it on a phone), over the buttons (two rows of them there); low: the taskbar's room, Wallpaper Engine only */
  room() {
    const narrow = innerWidth <= 760,
      low = CFG.we ? CFG.hudBottom : 0,
      b = this.el.bar,
      r = this.el.hud.getBoundingClientRect(); // w, h, x, y: the interface's own box — the window less a phone's safe area (cards are placed in it)
    return {
      top: narrow ? Math.max(100, b.offsetTop + b.offsetHeight + 4) : 44,
      up: (narrow ? 118 : 64) + low,
      w: r.width || innerWidth,
      h: r.height || innerHeight,
      x: r.left,
      y: r.top
    };
  },
  /* how tall a card may be: between the bar and the buttons; in Wallpaper Engine one opened on the scene may go down to the taskbar's strip */
  tall(c) {
    const R = this.room(),
      docked = ['settings', 'save', 'ops', 'log', 'crew', 'paint'].includes(c.type);
    return Math.max(100, R.h - R.top - (docked || !CFG.we ? R.up : CFG.hudBottom + 8));
  }, // in a browser every card keeps over the buttons (the user, 2026-12-03: a platform's card lay on them on a phone, and the build list, reaching the foot, had nothing to scroll)
  /* A card taller than its room (the user, 2026-12-03: the build list and the command platform's card ran off a
     phone's screen). In a browser it scrolls (a finger, a wheel: `body.web #card`, its height capped here). Wallpaper
     Engine passes neither, so there it is cut into pages: its rows (the children of its lists, and what stands between
     them) are dealt out by height, those of other pages hidden, a ◀ n / m ▶ row put under them (`c.cp`). */
  fit() {
    const e = this.el.card,
      c = this.card,
      max = this.tall(c);
    e.style.maxHeight = CFG.we ? '' : max + 'px';
    e.classList.remove('paged');
    let pg = e.querySelector(':scope > .pager');
    const ph = pg ? pg.offsetHeight : 0; // the pager of the last drawing: kept (UI.alike), so its buttons stay hovered — it was made anew each time and blinked under the pointer (review 6)
    if (!CFG.we || e.scrollHeight - ph <= max + 1) {
      if (pg) pg.remove();
      return;
    }
    const items = [];
    for (const k of e.children) {
      if (k.classList.contains('hd') || k === pg) continue;
      if (k.classList.contains('list') || k.classList.contains('sws')) items.push(...k.children);
      else items.push(k);
    }
    const head = e.querySelector('.hd'),
      room = max - (head ? head.offsetHeight : 0) - 34,
      pages = [[]];
    let sum = 0;
    for (const k of items) {
      const hh = k.offsetHeight;
      if (sum + hh > room && pages[pages.length - 1].length) {
        pages.push([]);
        sum = 0;
      }
      pages[pages.length - 1].push(k);
      sum += hh;
    }
    c.cp = clamp(c.cp || 0, 0, pages.length - 1);
    pages.forEach((p, i) => {
      if (i !== c.cp) for (const k of p) k.style.display = 'none';
    });
    for (const k of e.children)
      if (
        (k.classList.contains('list') || k.classList.contains('sws')) &&
        ![...k.children].some(x => x.style.display !== 'none')
      )
        k.style.display = 'none';
    if (!pg) {
      pg = document.createElement('div');
      pg.className = 'sub pager';
      pg.setAttribute('data-keep', '');
    }
    this.morph(
      pg,
      `PAGE<button class="mini" data-act="cpage" data-p="-1">◀</button><span class="pg">${c.cp + 1} / ${pages.length}</span><button class="mini" data-act="cpage" data-p="1">▶</button>`
    );
    if (e.lastElementChild !== pg) e.appendChild(pg);
    e.classList.add('paged');
  },
  place(x, y) {
    // beside the click, inside the window, above the taskbar strip
    const e = this.el.card,
      w = e.offsetWidth,
      h = e.offsetHeight;
    const narrow = innerWidth <= 760,
      low = CFG.we ? CFG.hudBottom : 0,
      { top, up, w: W, h: H, x: ox, y: oy } = this.room();
    x -= ox;
    y -= oy;
    if (this.card.type === 'settings' || this.card.type === 'save') {
      e.style.left = Math.max(6, W - w - (narrow ? 6 : 18)) + 'px';
      e.style.top = Math.max(top, H - h - up) + 'px';
      return;
    } // over its button, at the right
    if (
      this.card.type === 'ops' ||
      this.card.type === 'log' ||
      this.card.type === 'crew' ||
      this.card.type === 'paint'
    ) {
      e.style.left = (narrow ? 6 : 18) + 'px';
      e.style.top = Math.max(top, H - h - up) + 'px';
      return;
    } // docked over its button, never on top of it
    e.style.left = clamp(x + 18, 6, Math.max(6, W - w - 8)) + 'px';
    e.style.top = clamp(y - h / 2, top, Math.max(top, H - h - (CFG.we ? low + 8 : up))) + 'px';
  },
  draw() {
    const S = GAME.S,
      c = this.card,
      e = this.el.card;
    let h = '',
      shrink = null; // shrink: how this card can be made a step shorter when it does not fit its room (true: done)
    const fitKey = [innerWidth, innerHeight, c.tab, c.part, c.dept, c.sel].join();
    if (c.fitKey !== fitKey) {
      if (c.fitKey) {
        this.cardHtml = null;
        c.again = true;
      }
      c.fitKey = fitKey;
      c.cut = 0;
      c.pp = 0;
    } // what was cut for another window, list or opened line is given back
    const head = (t, sub) =>
      `<div class="hd"><b>${t}</b><span>${sub || ''}</span><button data-act="close">×</button></div>`;
    if (c.type === 'site') {
      h = head('NEW PLATFORM', `site ${c.i}, ${c.j}`) + '<div class="list">';
      for (const k of MODULE_KEYS) {
        if (DEFS[k].unique || secretKey(S, k) || (DEFS[k].max && SIM.count(S, k) >= DEFS[k].max)) continue; // one only, and it stands: no longer on the list (the user, 2026-12-03)
        const r = SIM.canBuild(S, c.i, c.j, k),
          cost = SIM.cost(S, k, 1, true),
          locked = r.why === 'need' || r.why === 'pier' || r.why === 'limit';
        h +=
          `<button class="row${r.ok ? '' : locked ? ' locked' : ' poor'}" data-act="build" data-key="${k}"${r.ok ? '' : ' disabled'}><b>${DEFS[k].name}</b>` +
          `<span class="what">${locked ? (r.why === 'need' ? needText(r.miss) : WHY[r.why]) : gives(k, 1)[0] || ''}</span>` +
          `<span class="cost">${costHtml(S, cost)} · ${fmtTime(SIM.time(S, k, 1, true))}</span></button>`;
      }
      h += '</div>';
    } else if (c.type === 'platform') {
      const cell = SIM.at(S, c.i, c.j);
      if (!cell) {
        this.close();
        return;
      }
      const d = DEFS[cell.key];
      h = head(d.name.toUpperCase(), cell.lvl ? 'level ' + cell.lvl : 'under construction');
      if (cell.lvl)
        h +=
          '<div class="lines">' +
          gives(cell.key, cell.lvl)
            .map(s => `<div>${s}</div>`)
            .join('') +
          '</div>';
      if (cell.key === 'framebay' && cell.lvl)
        h += `<div class="note">${S.frame.home ? 'The Iron Frame is home. It fights for the base in every raid.' : 'The cradle is empty. Special contracts will lead to the machine.'}</div>`;
      if (cell.key === 'dock') {
        const a = SIM.shipAt(S, cell);
        if (a)
          h += `<div class="note">Supply ship: ${a.st === 'moored' ? 'docked — leaves in ' : 'arrives in '}${fmtTime(a.left)}</div>`;
      }
      if (cell.down && !cell.job) {
        const r = SIM.canRepair(S, c.i, c.j),
          cost = SIM.repairCost(S, cell);
        h += `<div class="note hit">DAMAGED in a raid. It does nothing until it is repaired.</div><button class="act${r.ok ? '' : ' poor'}" data-act="repair"${r.ok ? '' : ' disabled'}>REPAIR <span class="cost">${costHtml(S, cost)} · ${fmtTime(cost.time)}</span></button>`;
      } else if (cell.job && cell.job.fix) {
        h += `<div class="job"><span>Under repair</span><span>${fmtTime(cell.job.left / SIM.speed(S))}</span></div><div class="prog"><i style="width:${((1 - cell.job.left / cell.job.total) * 100).toFixed(1)}%"></i></div>`;
      } else if (cell.job) {
        const p = 1 - cell.job.left / cell.job.total;
        h += `<div class="job"><span>${cell.lvl ? 'Upgrading to level ' + cell.job.to : `Building — stage ${stageOf(cell.key, cell.job) + 1} of ${stageCount(cell.key)}`}</span><span>${fmtTime(cell.job.left / SIM.speed(S))}</span></div><div class="prog"><i style="width:${(p * 100).toFixed(1)}%"></i></div>`;
      } else if (cell.lvl < 3) {
        const r = SIM.canUpgrade(S, c.i, c.j),
          cost = SIM.cost(S, cell.key, cell.lvl + 1, false),
          next = gives(cell.key, cell.lvl + 1);
        h +=
          `<div class="next"><span class="lbl">LEVEL ${cell.lvl + 1}</span>${next.map(s => `<div>${s}</div>`).join('')}</div>` +
          `<button class="act${r.ok ? '' : ' poor'}" data-act="upgrade"${r.ok ? '' : ' disabled'}>UPGRADE <span class="cost">${costHtml(S, cost)} · ${fmtTime(SIM.time(S, cell.key, cell.lvl + 1, false))}</span></button>` +
          (r.why === 'need' ? `<div class="note">${needText(r.miss)}</div>` : '');
      } else h += '<div class="note">Top level</div>';
      h += fleetHtml(S, cell, c.sure, c.moving);
      if (cell.key === 'academy' && cell.lvl > 0) h += trainHtml(S, cell);
      if (d.pier && !cell.job) {
        const r = SIM.canRotate(S, c.i, c.j); // the pier's side is the player's to choose
        h +=
          `<div class="sub">PIER TO THE ${['SOUTH', 'EAST', 'NORTH', 'WEST'][cell.r || 0]}<button class="mini" data-act="turn"${r.ok ? '' : ' disabled'}>TURN ↻</button></div>` +
          (r.ok ? '' : '<div class="note">No other side is free.</div>');
      }
      if (!d.unique && !cell.job) {
        const r = SIM.canDemolish(S, c.i, c.j); // taking a platform down: asked once more
        h += r.ok
          ? `<div class="sub">${c.scrap ? 'DISMANTLE IT?' : 'PLATFORM'}<button class="mini${c.scrap ? ' on' : ''}" data-act="scrap">${c.scrap ? `YES · +$${fmt(r.back.money)} · ${r.back.mat} mat` : 'DISMANTLE'}</button>${c.scrap ? '<button class="mini" data-act="keep">NO</button>' : ''}</div>`
          : `<div class="note">Cannot be dismantled: ${r.why === 'helis' ? 'helicopters are based here — sell them first' : r.why === 'cut' ? 'other platforms connect through it' : WHY[r.why] || 'not now'}.</div>`;
      }
      if (cell.key === 'command') {
        const R = SIM.rank(S);
        h +=
          `<div class="sub">BASE RATING <b class="gold">${fmt(R.pts)}</b> — ${R.name.toUpperCase()}</div>` +
          (R.next ? `<div class="note">${R.next.name} at ${fmt(R.next.at)}</div>` : '');
      }
      if (cell.key === 'command')
        h +=
          `<div class="sub">AUTOPILOT<button class="mini${S.auto.mode !== 'off' ? ' on' : ''}" data-act="pilot">${S.auto.mode.toUpperCase()}</button><button class="mini" data-act="doc"${S.auto.mode === 'full' ? '' : ' disabled'}>${DOCTRINES[S.auto.doc].name.toUpperCase()}</button></div><div class="note">${PILOT_NOTE[S.auto.mode]}</div>` +
          raidHtml(S) +
          '<div class="sub">SAVE<button class="mini" data-act="savecard">EXPORT / IMPORT</button></div>';
    } else if (c.type === 'settings') {
      h = head('SETTINGS', 'this browser') + '<div class="list">';
      for (const [k, label, vals, now, say] of WEB_SET) {
        const v = now();
        h += `<button class="row" data-act="set" data-k="${k}"><b>${label}</b><span class="cost">${String(say ? say(v) : v).toUpperCase()}</span></button>`;
      }
      const nm = MUSIC.name.length > 22 ? MUSIC.name.slice(0, 21) + '…' : MUSIC.name; // music from a file: what Wallpaper Engine hears from the system, a browser must be given
      h +=
        `<button class="row" data-act="music"><b>MUSIC FROM A FILE</b><span class="cost">${MUSIC.name ? (MUSIC.playing ? '❚❚ ' : '▶ ') + nm.replace(/[<>&]/g, '') : 'CHOOSE…'}</span></button>` +
        (MUSIC.name
          ? '<button class="row" data-act="musicpick"><b>ANOTHER FILE</b><span class="cost">CHOOSE…</span></button>'
          : '');
      h += '<button class="row" data-act="savecard"><b>SAVE</b><span class="cost">EXPORT / IMPORT ▶</span></button>';
      if (APP.on && !APP.installed)
        h += `<button class="row${APP.ask ? '' : ' locked'}" data-act="install"${APP.ask ? '' : ' disabled'}><b>INSTALL AS AN APP</b><span class="cost">${APP.ask ? 'INSTALL' : "IN THE BROWSER'S MENU"}</span></button>`; // a browser that hands the question over: here; another: its own menu (Add to Home Screen, Install)
      h +=
        '</div><div class="note">Click a setting to change it. In Wallpaper Engine these are the wallpaper\'s properties; music there is whatever the PC plays.</div>';
    } else if (c.type === 'save') {
      // the save out and in: files and the clipboard in a browser, the clipboard and a property in Wallpaper Engine
      const row = (act, a, b) =>
        `<button class="row" data-act="${act}"><b>${a}</b><span class="cost">${b}</span></button>`;
      h =
        head('SAVE', 'export / import') +
        '<div class="list">' +
        (CFG.we
          ? ''
          : row('savefile', 'EXPORT TO A FILE', 'DOWNLOAD') + row('loadfile', 'IMPORT FROM A FILE', 'CHOOSE…')) +
        row('savecopy', 'COPY THE SAVE CODE', 'COPY') +
        (CFG.we ? '' : row('loadpaste', 'IMPORT A COPIED CODE', 'PASTE')) +
        row('saveqr', 'SHOW AS A QR CODE', 'SHOW') +
        (CFG.we ? '' : row('loadqr', 'IMPORT FROM A QR IMAGE', 'CHOOSE…')) +
        '</div>' +
        `<div class="note">${CFG.we ? "To import here: paste a save code into the wallpaper's “Save code” property, then confirm on the wallpaper." : 'A save moves between browsers, the installed app and Wallpaper Engine as a file or as a code.'} Importing saves your current game as a backup first.</div>`;
    } else if (c.type === 'res') {
      // oil / fuel: where it comes from, what is sold and for how much, the stock kept
      const F = SIM.flow(S),
        oil = c.res === 'oil',
        f = F[c.res],
        cap = SIM.cap(S)[c.res],
        n1 = v => (v >= 100 ? fmt(v) : String(+v.toFixed(1))),
        row = (a, b, k) =>
          `<div class="row heli"><b>${a}</b><span class="what">${b || ''}</span><span class="cost">${k}</span></div>`;
      h =
        head(oil ? 'OIL' : 'FUEL', `${fmt(S.res[c.res])} / ${fmt(cap)}`) +
        `<div class="sub">${oil ? 'PUMPED' : 'REFINED'}<span class="pg">+${n1(oil ? f.drawn : f.made)} / min</span></div><div class="list">`;
      for (const o of f.by)
        h += row(
          DEFS[o.key].name + (o.n > 1 ? ' ×' + o.n : ''),
          oil ? '' : `uses up to ${n1(o.v)} oil / min`,
          oil ? `+${n1(o.v)}` : `+${n1(o.v / REFINE)}`
        );
      if (!f.by.length) h += row(oil ? 'No rig is working' : 'No refinery is working', '', '');
      if (oil && f.well) h += row('Oil Rush well', 'from special contracts', `+${n1(f.well)}`); // every part of the sum is on the card (the user, 2026-12-04: +298 could not be added up from it)
      if (oil && f.mul > 1) h += row('Extraction', 'department bonus', `+${Math.round((f.mul - 1) * 100)} %`);
      if (oil)
        h +=
          row('To the refineries', `${REFINE} oil makes 1 fuel`, `−${n1(f.feed)}`) +
          row('Left over', 'goes to stock, then sold', `${f.net < 0 ? '−' : '+'}${n1(Math.abs(f.net))}`);
      if (!oil && F.oil.drawn < F.fuel.by.reduce((s, o) => s + o.v, 0) && S.res.oil <= 1)
        h += '</div><div class="note">The refineries could use more oil than you pump.</div><div class="list">';
      h +=
        `</div><div class="sub">SOLD<span class="pg">$${PRICE[c.res]} each</span></div><div class="list">` +
        row(
          'Now',
          f.full ? 'stock is at its limit' : 'filling the stock first',
          f.full ? `${n1(f.sell)} / min · $${fmt(f.sell * f.price)}` : '—'
        ) +
        row('Total', '', fmt(f.sold)) +
        `</div><div class="sub">KEPT IN STOCK<button class="mini on" data-act="keepstock">${Math.round((this.sellPend[c.res] ? this.sellPend[c.res].v : S.sell[c.res]) * 100)} %</button></div>` +
        `<div class="note">` +
        (this.sellPend[c.res]
          ? `Currently ${Math.round(S.sell[c.res] * 100)} %. The new limit applies ${SELL_WAIT} s after your last click — nothing is sold until then. `
          : '') +
        `${fmt(f.keep)} of ${fmt(cap)} is kept; anything above that is sold right away.` +
        (oil ? ' The supply ship pays more for what it takes.' : ' Helicopters use the fuel you keep.') +
        '</div>';
    } else if (c.type === 'market') {
      const f = SIM.flow(S).mat,
        capM = SIM.cap(S).mat,
        room = Math.max(0, Math.floor(f.keep - S.res.mat)),
        max = Math.min(room, Math.floor(S.res.money / PRICE.mat)),
        pend = this.sellPend.mat;
      h =
        head('MATERIALS', `$${PRICE.mat} each`) +
        `<div class="note">The dock and helicopters bring them much cheaper.</div><div class="btns">` +
        [10, 50, 250]
          .map(
            n =>
              `<button class="act${max >= n ? '' : ' poor'}" data-act="buy" data-n="${n}"${max >= n ? '' : ' disabled'}>+${n}<span class="cost">$${fmt(n * PRICE.mat)}</span></button>`
          )
          .join('') +
        `<button class="act${max > 0 ? '' : ' poor'}" data-act="buy" data-n="${max}"${max > 0 ? '' : ' disabled'}>MAX<span class="cost">${max}</span></button></div>` +
        (room <= 0
          ? `<div class="note">${f.on && f.share < 1 ? 'Stock is at its limit: anything more would be sold right away.' : 'The store is full — build Storage' + (SIM.level(S, 'command') >= 3 ? ' or a Materials store.' : '.')}</div>`
          : '');
      if (f.on)
        h +=
          `<div class="sub">SOLD<span class="pg">$${f.price} each</span></div><div class="list"><div class="row heli"><b>Total</b><span class="what"></span><span class="cost">${fmt(f.sold)}</span></div></div>` + // a Materials store stands: what the store has no room for is sold
          `<div class="sub">KEPT IN STOCK<button class="mini on" data-act="keepstock">${Math.round((pend ? pend.v : f.share) * 100)} %</button></div>` +
          `<div class="note">` +
          (pend
            ? `Currently ${Math.round(f.share * 100)} %. The new limit applies ${SELL_WAIT} s after your last click — nothing is sold until then. `
            : '') +
          `${fmt(f.keep)} of ${fmt(capM)} is kept; anything above that is sold right away, at half the market price.</div>`;
      else if (SIM.level(S, 'command') >= 3)
        h += '<div class="note">A Materials store holds much more and lets you sell the extra.</div>';
    } else if (c.type === 'ops') {
      const O = S.ops,
        ST = Object.assign({}, HELI_ST, { service: 'refueling' });
      h =
        head('FLIGHT OPERATIONS', `${O.flown} completed` + (O.failed ? ` · ${O.failed} failed` : '')) +
        '<div class="list">';
      // a helicopter picked for the next contract (the user, 2026-12-04): a click on a ready one marks it (c.heli; again: nobody) — the board then shows
      // what each contract comes to for it, the ones it cannot fly locked; with nobody picked a contract takes the first that fits, as before
      const pk = S.helis.find(x => x.id === c.heli && x.st === 'ready' && !heliBusy(S, x)) || null;
      if (!pk) c.heli = 0;
      for (const x of S.helis)
        h += `<button class="row pick${pk === x ? ' sel' : ''}" data-act="pick" data-id="${x.id}"${x.st === 'ready' && !heliBusy(S, x) ? '' : ' disabled'}><b>${pk === x ? '▸ ' : ''}${HELI[x.type].name}</b><span class="what">${HELI[x.type].cls} · ${heliBusy(S, x) || ST[x.st]}${x.c ? ' — ' + (x.c.kind === 'special' ? '★ ' + (sagaName(x.c) || 'special contract') : contractName(x.c).toLowerCase()) : ''}</span><span class="cost">${x.st === 'ready' ? (pk === x ? 'SELECTED' : '') : fmtTime(x.t)}</span></button>`;
      if (O.intel > 0)
        h += `</div><div class="note">Intel bonus: charters pay +${Math.round(O.intel * INTEL_PAY * 100)} % (${O.intel} intel from surveys).</div><div class="list">`; // what +intel has added up to (the user, 2026-12-04)
      h +=
        `</div><div class="sub">CONTRACTS<button class="mini${O.auto ? ' on' : ''}" data-act="auto">AUTO ${O.auto ? 'ON' : 'OFF'}</button><button class="mini" data-act="prio">${O.prio.toUpperCase()}</button></div>` +
        (pk ? `<div class="note">Pick a contract for the ${HELI[pk.type].name}. Click it again to cancel.</div>` : '') +
        `<div class="list">`;
      for (const k of S.board) {
        const hs = pk
            ? [pk].filter(x => SIM.fits(x, k))
            : S.helis
                .filter(x => x.st === 'ready' && SIM.fits(x, k))
                .sort((a, b) => (heliBusy(S, a) ? 1 : 0) - (heliBusy(S, b) ? 1 : 0)),
          x = hs[0],
          held = !!x && !!heliBusy(S, x),
          s = x && SIM.sortie(S, x, k),
          tn = SIM.teamNeed(k),
          short = SIM.teamShort(S, k),
          ok = x && S.res.fuel >= s.fuel && !short && !held,
          can = pk ? !!x : S.helis.some(x => SIM.fits(x, k)); // short: work on the ground, and its people are not free
        const rw = r =>
          Object.keys(r)
            .map(q =>
              q === 'saga'
                ? sagaGives(SAGA[r[q]])
                : q === 'money'
                  ? '$' + fmt(r[q])
                  : q === 'mat'
                    ? r[q] + ' mat'
                    : q === 'people'
                      ? r[q] + ' crew'
                      : '+intel'
            )
            .join(' · ');
        h +=
          `<button class="row${ok ? '' : can ? ' poor' : ' locked'}" data-act="fly" data-cid="${k.id}"${ok ? ` data-hid="${x.id}"` : ' disabled'}${k.kind === 'special' ? ` title="${CHAINS[SAGA[k.leg].chain].name}: ${SAGA[k.leg].text.replace(/"/g, '&quot;')}"` : ''}><b${k.kind === 'special' ? ' class="gold"' : k.hot ? ' class="hot"' : ''}>${k.kind === 'special' ? '★ ' + SAGA[k.leg].name : (k.hot ? '<i class="warn"></i>' : '') + contractName(k)}</b>` +
          `<span class="what">${x ? `${HELI[x.type].name} · ${held ? '<span class="short">on standby for the raid</span>' : fmtTime(s.time) + ' · ' + Math.round(s.chance * 100) + ' %'}` + (tn ? (short ? ` · <span class="short">needs ${tn.n} ${DEPTS[tn.d].key.toUpperCase()} free</span>` : ` · +${tn.n} ${DEPTS[tn.d].key.toUpperCase()}`) : '') : can ? 'no helicopter ready' : (pk ? `not for the ${HELI[pk.type].name}: ` : '') + 'needs a ' + (k.kind === 'special' ? SAGA[k.leg].heli : (k.var && VARIANTS[k.var] && VARIANTS[k.var].heli) || ['attack']).map(t => HELI[t].name).join(' or ')}</span>` +
          `<span class="cost">${rw(s ? s.reward : k.reward)}<br><span${x && !ok ? ' class="short"' : ''}>${s ? s.fuel : k.fuel} fuel</span></span></button>`;
      }
      h += '</div>';
      const going = Object.keys(CHAINS).filter(
        id => !CHAINS[id].loop && questSeen(S, id) && !SIM.chainDone(S, id)
      ).length; // what each chain waits for is the journal's to tell (it stood here, a line a chain: too long on a phone)
      h += `<div class="sub">JOURNAL${going ? `<span class="pg">★ ${going} in progress</span>` : ''}<button class="mini" data-act="log" data-tab="quests">QUESTS</button><button class="mini" data-act="log" data-tab="medals">MEDALS</button></div>`; // the chains begun and flown, the medals (the user, 2026-12-04)
    } else if (c.type === 'log') {
      const med = c.tab === 'medals';
      h =
        head('JOURNAL', med ? 'achievements' : 'special contracts') +
        `<div class="sub tabs"><button class="mini${med ? '' : ' on'}" data-act="log" data-tab="quests">QUESTS</button><button class="mini${med ? ' on' : ''}" data-act="log" data-tab="medals">MEDALS</button><button class="mini" data-act="logops">◀ FLIGHTS</button></div>` +
        (med ? medalsHtml(S, c) : questsHtml(S, c));
    } else if (c.type === 'crew') {
      const P = S.people,
        ST = { duty: 'on duty', contract: 'on a contract', medbay: 'in the medbay', training: 'in training' };
      h =
        head('PERSONNEL', `${P.n} / ${SIM.staffCap(S)}` + (P.reserve ? ` · ${P.reserve} waiting ashore` : '')) +
        '<div class="list">';
      DEPTS.forEach((d, i) => {
        const n = S.staff.filter(p => p.d === i).length,
          l = SIM.deptLevel(S, i),
          pts = SIM.deptPts(S, i),
          b = d.k * Math.max(0, SIM.deptEff(l) - 1) * 100;
        h +=
          `<button class="row${c.dept === i ? ' sel' : ''}" data-act="dept" data-d="${i}"><b>${d.name}</b><span class="what">${n} ${n === 1 ? 'person' : 'people'} · ${d.gives} +${Math.round(b)} %</span>` +
          `<span class="cost">level ${l}${l < DEPT_MAX ? `<br>${pts} / ${SIM.deptNext(l)}` : ''}</span></button>`;
      });
      const all = S.staff
          .filter(p => c.dept == null || p.d === c.dept)
          .sort((a, b) => a.d - b.d || b.g - a.g || a.id - b.id),
        per = Math.max(3, clamp(Math.floor((innerHeight - 500) / 24), 5, 14) - (c.cut || 0)),
        pages = Math.max(1, Math.ceil(all.length / per));
      c.page = clamp(c.page, 0, pages - 1);
      shrink = () => per > 3 && ((c.cut = (c.cut || 0) + 1), true);
      h += `</div><div class="sub">ROSTER — ${c.dept == null ? 'ALL' : DEPTS[c.dept].name.toUpperCase()}<button class="mini" data-act="page" data-p="-1">◀</button><span class="pg">${c.page + 1} / ${pages}</span><button class="mini" data-act="page" data-p="1">▶</button></div><div class="list">`;
      for (const p of all.slice(c.page * per, (c.page + 1) * per)) {
        const n = SIM.person(p),
          st = SIM.status(S, p);
        h += `<button class="row man${c.sel === p.id ? ' sel' : ''}" data-act="man" data-id="${p.id}"><b${p.u ? ' class="gold"' : ''}>${p.u ? '★ ' : ''}${n.name} <i>“${n.call}”</i></b><span class="cost"><span class="gr">${'›'.repeat(p.g)}</span>${DEPTS[p.d].key.toUpperCase()}<span class="dot ${st}"></span></span></button>`;
      }
      // the record of the one picked: in a place of its own that is always there, so the list keeps its length and nobody moves (the user, 2026-12-04:
      // opened in its row, it made the card taller, the pages shorter, and the one clicked went elsewhere, to another page even)
      const who = S.staff.find(p => p.id === c.sel);
      h += `</div><div class="who">${who ? `<span class="more">${GRADES[who.g - 1]} · ${DEPTS[who.d].name} · ${ST[SIM.status(S, who)]} · ${who.u ? '★ ' + OPERATIVES[who.u].bio : 'joined ' + new Date(who.at * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>${who.u ? '' : `<button class="mini" data-act="fire" data-id="${who.id}"${SIM.status(S, who) === 'duty' ? '' : ' disabled'}>DISMISS</button>`}` : 'Click a name to see details.'}</div><div class="legend"><span class="dot"></span>on duty<span class="dot contract"></span>on a contract<span class="dot medbay"></span>in the medbay${S.staff.some(p => p.tr) ? '<span class="dot training"></span>in training' : ''}</div>`;
    } else if (c.type === 'paint') {
      const home = !!(S.frame && S.frame.home);
      if (c.tab === 'frame' && !home) c.tab = 'base'; // the Iron Frame's tab: only once it is here
      const base = c.tab === 'base',
        fr = c.tab === 'frame',
        slots = base
          ? [
              ['base', 'COLOR SCHEME'],
              ['camo', 'CAMOUFLAGE']
            ]
          : fr
            ? [['frame', 'ARMOR']]
            : [
                ['heli', 'COLOR SCHEME'],
                ['camoH', 'CAMOUFLAGE']
              ];
      const narrowP = innerWidth <= 760 && slots.length > 1;
      if (narrowP) slots.splice(c.part ? 0 : 1, 1); // a phone: the schemes or the camouflage, one list at a time (no scrolling)
      const mainHex = slot => {
        const L = LOOKS[slot === 'camo' ? 'base' : 'heli'][S.look[slot === 'camo' ? 'base' : 'heli']];
        return (L && L.sw[0]) || 0x8a9399;
      }; // a camouflage's swatch: its tones over the scheme in use
      h =
        head('PAINT SHOP', 'cosmetic only') +
        `<div class="sub">${base ? 'THE BASE' : fr ? 'THE IRON FRAME' : 'THE HELICOPTERS'}<button class="mini${base ? ' on' : ''}" data-act="ptab" data-tab="base">BASE</button><button class="mini${base || fr ? '' : ' on'}" data-act="ptab" data-tab="heli">HELICOPTERS</button>${home ? `<button class="mini${fr ? ' on' : ''}" data-act="ptab" data-tab="frame">IRON FRAME</button>` : ''}</div>`;
      for (const [slot, title] of slots) {
        const sts = {};
        for (const id in LOOKS[slot]) sts[id] = SIM.lookState(S, slot, id); // asked once a drawing: each asks for the base's rating
        let ids = Object.keys(LOOKS[slot]).filter(id => S.look[slot] === id || sts[id].why !== 'need'),
          pg = ''; // a medal's look is not listed until it is won (the user, 2026-12-04): the JOURNAL's medals tell how far it is
        if (narrowP) {
          const per = c.pp || ids.length,
            pages = Math.ceil(ids.length / per);
          c.pg = clamp(c.pg || 0, 0, pages - 1); // a phone too short for the whole list: pages of it (no scrolling), two swatches fewer until it fits
          if (pages > 1)
            pg = `<button class="mini" data-act="ppage" data-p="-1">◀</button><span class="pg">${c.pg + 1} / ${pages}</span><button class="mini" data-act="ppage" data-p="1">▶</button>`;
          const n = ids.length;
          ids = ids.slice(c.pg * per, c.pg * per + per);
          shrink = () => per > 4 && ((c.pp = Math.max(4, (per - 1) & ~1)), n > 4);
        }
        h += `<div class="sub">${title}${pg}${narrowP ? `<button class="mini" data-act="ppart">${c.part ? '◀ SCHEMES' : 'CAMOUFLAGE ▶'}</button>` : ''}</div><div class="sws">`;
        for (const id of ids) {
          const L = LOOKS[slot][id],
            st = sts[id],
            on = S.look[slot] === id,
            buy = !st.open && st.why === 'price',
            can = buy && S.res.money >= st.price;
          h +=
            `<button class="sw${on ? ' on' : ''}${st.open ? '' : buy ? (can ? ' buy' : ' poor locked') : ' locked'}" data-act="look" data-slot="${slot}" data-id="${id}"${st.open || can ? '' : ' disabled'}>` +
            `<span class="chips">${(L.tone ? camoTones(L, mainHex(slot)) : L.sw).map(x => `<i style="background:#${x.toString(16).padStart(6, '0')}"></i>`).join('')}</span><b>${L.name}</b>` +
            `<span class="what">${on ? 'in use' : st.open ? '' : buy ? '$' + fmt(st.price) : st.why === 'special' ? 'a special contract' : `${LOOK_NEED[st.what](st.need)} (${st.have})`}</span></button>`;
        }
        h += '</div>';
      }
    }
    e.classList.toggle('wide', c.type === 'paint');
    if (this.cardHtml !== h) {
      const was = e.offsetHeight;
      this.cardHtml = h;
      this.morph(e, h); // compared with what was last put in, not with the DOM's own spelling of it (disabled → disabled="": a card with a greyed button was written again four times a second and blinked under the pointer)
      if (shrink) {
        const R = this.room();
        e.style.maxHeight = '';
        if (e.offsetHeight > R.h - R.top - R.up && (c.fits = (c.fits || 0) + 1) < 14 && shrink()) return this.draw();
        c.fits = 0;
      } // as long as the card has room for, between the bar and the buttons: a step shorter until it fits
      this.fit();
      if (c.again || e.offsetHeight !== was) {
        c.again = false;
        this.place(c.px || 0, c.py || 0);
      }
    } // c.again: the window changed (a phone turned) — its height's cap and its place are taken again   // its buttons are pressed through the card itself (UI.press)
  },
  act(d) {
    const c = this.card;
    if (d.act === 'close') this.close();
    else if (d.act === 'build') {
      if (GAME.build(c.i, c.j, d.key).ok) this.setMode(null);
    } else if (d.act === 'upgrade') {
      GAME.upgrade(c.i, c.j);
      this.draw();
    } else if (d.act === 'buy') {
      GAME.buy(+d.n);
      this.draw();
    } else if (d.act === 'fly') {
      GAME.dispatch(+d.hid, +d.cid);
      c.heli = 0;
      this.draw();
    } else if (d.act === 'pick') {
      c.heli = c.heli === +d.id ? 0 : +d.id;
      this.draw();
    } else if (d.act === 'auto') {
      GAME.cmd('setAuto', !GAME.S.ops.auto);
      this.draw();
    } else if (d.act === 'dept') {
      c.dept = c.dept === +d.d ? null : +d.d;
      c.page = 0;
      c.sel = 0;
      this.draw();
    } else if (d.act === 'page') {
      c.page += +d.p;
      c.sel = 0;
      this.draw();
    } // the record is of somebody on the page shown
    else if (d.act === 'cpage') {
      c.cp = (c.cp || 0) + +d.p;
      this.cardHtml = null;
      this.draw();
    } else if (d.act === 'ppart') {
      c.part = !c.part;
      c.pg = 0;
      this.draw();
    } else if (d.act === 'ppage') {
      c.pg = (c.pg || 0) + +d.p;
      this.draw();
    } else if (d.act === 'man') {
      c.sel = c.sel === +d.id ? 0 : +d.id;
      this.draw();
    } else if (d.act === 'fire') {
      const p = SIM.who(GAME.S, +d.id);
      if (p && SIM.status(GAME.S, p) === 'duty') {
        const n = SIM.person(p),
          w = GAME.S.people.reserve; // asked once more: nobody comes back
        this.ask(
          `<b>DISMISS ${n.name.toUpperCase()}?</b><span>${GRADES[p.g - 1]}, ${DEPTS[p.d].name}. This cannot be undone${w ? '; the free bunk goes to someone waiting ashore' : ''}.</span>`,
          'DISMISS',
          () => {
            if (GAME.cmd('dismiss', p.id).ok && this.card && this.card.type === 'crew') {
              this.card.sel = 0;
              this.draw();
            }
          }
        );
      }
    } else if (d.act === 'prio') {
      GAME.cmd('setPrio', PRIOS[(PRIOS.indexOf(GAME.S.ops.prio) + 1) % PRIOS.length]);
      this.draw();
    } else if (d.act === 'ptab') {
      c.tab = d.tab;
      c.pg = 0;
      this.draw();
    } else if (d.act === 'look') {
      GAME.cmd(SIM.lookState(GAME.S, d.slot, d.id).open ? 'setLook' : 'buyLook', d.slot, d.id);
      this.draw();
    } else if (d.act === 'move') {
      c.moving = +d.id;
      c.sure = 0;
      this.draw();
    } else if (d.act === 'moveoff') {
      c.moving = 0;
      this.draw();
    } else if (d.act === 'moveto') {
      GAME.cmd('moveHeli', c.moving, +d.i, +d.j);
      c.moving = 0;
      this.draw();
    } else if (d.act === 'sell') {
      if (c.sure === +d.id) {
        GAME.cmd('sellHeli', +d.id);
        c.sure = 0;
      } else c.sure = +d.id;
      this.draw();
    } else if (d.act === 'heli') {
      GAME.cmd('buyHeli', c.i, c.j, d.type);
      this.draw();
    } else if (d.act === 'scrap') {
      if (c.scrap) {
        GAME.cmd('demolish', c.i, c.j);
        this.close();
      } else {
        c.scrap = true;
        this.draw();
      }
    } else if (d.act === 'keep') {
      c.scrap = false;
      this.draw();
    } else if (d.act === 'set') {
      const r = WEB_SET.find(x => x[0] === d.k),
        i = r[2].indexOf(r[3]());
      webSet(d.k, r[2][(i + 1) % r[2].length]);
      this.draw();
    } else if (d.act === 'music') {
      MUSIC.toggle();
      this.draw();
    } else if (d.act === 'musicpick') {
      MUSIC.pick();
    } else if (d.act === 'savecard') {
      this.open({ type: 'save' }, innerWidth, 0);
    } else if (d.act === 'log') {
      if (c.type === 'log') {
        c.tab = d.tab;
        c.q = null;
        c.cp = 0;
        this.draw();
      } else this.open({ type: 'log', tab: d.tab }, 150, innerHeight - 120);
    } else if (d.act === 'logops') {
      this.open({ type: 'ops' }, 150, innerHeight - 120);
    } else if (d.act === 'quest') {
      c.q = d.id || null;
      c.cp = 0;
      this.draw();
    } else if (d.act === 'medal') {
      c.m = c.m === d.k ? null : d.k;
      this.draw();
    } else if (d.act === 'savefile') SAVEIO.download();
    else if (d.act === 'loadfile') SAVEIO.pick();
    else if (d.act === 'savecopy') SAVEIO.copy();
    else if (d.act === 'loadpaste') SAVEIO.paste();
    else if (d.act === 'saveqr') SAVEIO.qr();
    else if (d.act === 'loadqr') SAVEIO.pickImage();
    else if (d.act === 'install') {
      const a = APP.ask;
      if (a) {
        APP.ask = null;
        a.prompt();
        if (a.userChoice)
          a.userChoice.then(
            () => this.draw(),
            () => {}
          );
      }
    } else if (d.act === 'turn') {
      GAME.cmd('rotate', c.i, c.j);
      this.draw();
    } else if (d.act === 'trdept') {
      const T = SIM.academy(GAME.S).tr || { d: null };
      GAME.cmd('setTrain', T.d === null ? 0 : T.d + 1 < DEPTS.length ? T.d + 1 : null, undefined);
      this.draw();
    } // nobody → each department in turn → nobody
    else if (d.act === 'trdoc') {
      const T = SIM.academy(GAME.S).tr || { doc: 'even' };
      GAME.cmd('setTrain', undefined, TRAIN_DOCS[(TRAIN_DOCS.indexOf(T.doc) + 1) % TRAIN_DOCS.length]);
      this.draw();
    } else if (d.act === 'keepstock') {
      const res = c.type === 'market' ? 'mat' : c.res,
        now = res === 'mat' ? SIM.matKeep(GAME.S) : GAME.S.sell[res],
        steps = res === 'mat' ? MAT_STEPS : SELL_STEPS;
      const p = this.sellPend[res],
        cur = p ? p.v : now,
        k = steps.findIndex(v => v > cur + 1e-9),
        v = steps[k < 0 ? 0 : k]; // stepped here, put to the game SELL_WAIT s after the last click (UI.update)
      if (Math.abs(v - now) < 1e-9) delete this.sellPend[res];
      else this.sellPend[res] = { v, t: SELL_WAIT, game: GAME.S.created };
      this.draw();
    } else if (d.act === 'repair') {
      GAME.cmd('repair', c.i, c.j);
      this.draw();
    } else if (d.act === 'raids') {
      GAME.cmd('setRaids', RAID_MODES[(RAID_MODES.indexOf(GAME.S.raid.mode) + 1) % RAID_MODES.length]);
      this.draw();
    } else if (d.act === 'autoraid') {
      webSet('autoraids', !RAID.self);
      this.draw();
    } else if (d.act === 'pilot') {
      GAME.cmd('setPilot', PILOTS[(PILOTS.indexOf(GAME.S.auto.mode) + 1) % PILOTS.length]);
      this.draw();
    } else if (d.act === 'doc') {
      const k = Object.keys(DOCTRINES);
      GAME.cmd('setDoctrine', k[(k.indexOf(GAME.S.auto.doc) + 1) % k.length]);
      this.draw();
    }
    this.refresh();
  }
};
