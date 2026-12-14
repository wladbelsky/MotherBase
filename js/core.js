'use strict';
/* ===== Shared utils, settings, waves, sun position, textures (from CarrierWallpaper's core.js; 1 unit = 1 m here) ===== */
/* three.js r187, WebGPURenderer (see CLAUDE.md, "three.js"): hex colours are used as they are (no sRGB → linear
   conversion; must be set before any THREE.Color exists), and every light intensity is × LIGHT_K where it is set. */
THREE.ColorManagement.enabled = false;
const LIGHT_K = Math.PI;
const V3 = THREE.Vector3;
const DEG = Math.PI / 180,
  TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function angleWrap(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function approachAngle(a, b, m) {
  return a + clamp(angleWrap(b - a), -m, m);
} // a turned towards b by at most m
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* Settings (overridden by Wallpaper Engine user properties) */
const CFG = {
  zoom: 100, // %
  camMode: 'static', // 'static' | 'orbit' (a full turn) | 'drift' (sways ± camSway round camAngle)
  camAngle: 135, // camera azimuth, degrees
  camSpeed: 1, // degrees per second (orbit; drift scales its period from it)
  camDir: 1, // 1 = clockwise, -1 = counter-clockwise
  camSway: 20, // drift half-angle, degrees
  camElev: 35.264, // isometric
  timeMode: 'real',
  fixedHour: 12,
  lat: 43.2, // sun latitude (fixed, not a user setting)
  lon: -new Date().getTimezoneOffset() / 4, // longitude estimated from the PC time zone (15° per hour)
  shadows: true,
  bloom: true, // glow around bright things + highlight roll-off (render pipeline)
  waves: 100, // wave height, %
  weather: 'auto', // 'off' | 'auto' | 'clear' | 'overcast' | 'rain' | 'fog' | 'storm' (js/weather.js)
  weatherInt: 100, // weather strength, % — scales every weather parameter away from the stock look
  raids: null, // 'off' | 'cosmetic' | 'losses' from a WE property / ?raids=
  sens: 100, // audio sensitivity, %
  autopilot: null, // 'off' | 'assist' | 'full' from a WE property / ?auto= (null: what the save holds); doctrine likewise
  doctrine: null,
  progression: null, // 'relaxed' | 'standard' | 'long' | 'marathon' from a WE property / ?prog= (null: what the save holds)
  we: typeof window.wallpaperRegisterAudioListener === 'function', // inside Wallpaper Engine (or its properties have arrived): only there the interface fades and the buttons dim
  hud: 'full', // 'full' | 'radio' (the feed only) | 'none' — the WE property `interface`
  hudScale: 100, // %
  hudHide: 15, // s without mouse movement before the HUD fades away (0 = never)
  hudBottom: 48 // px kept free above the bottom edge (Windows taskbar)
};

/* ===== Waves (same formula in JS and TSL, waveNodes) =====
   component: [kx, kz, omega, amplitude] ; phase = kx*x + kz*z + (kx*flow + omega)*t
   CarrierWallpaper's table stretched by WAVE_S (its world is ~2.5× smaller): k / S, amplitude × S — the same slopes,
   so the same shading. flow: a slow surface drift (foam), the platform stands still. */
const WAVE_S = 2.5;
const WAVE = {
  amp: 1,
  flow: 0.8,
  comps: [
    [0.16, 0.07, 0.9, 0.34],
    [-0.05, 0.12, 0.7, 0.24],
    [0.41, 0.29, 1.7, 0.11],
    [0.73, -0.52, 2.4, 0.05]
  ].map(c => [c[0] / WAVE_S, c[1] / WAVE_S, c[2], c[3] * WAVE_S]),
  phase: [0, 0, 0, 0]
};
function waveAdvance(dt) {
  for (let i = 0; i < 4; i++) {
    const c = WAVE.comps[i];
    WAVE.phase[i] = (WAVE.phase[i] + (c[0] * WAVE.flow + c[2]) * dt) % TAU;
  }
}
function waveH(x, z) {
  let h = 0;
  for (let i = 0; i < 4; i++) {
    const c = WAVE.comps[i];
    h += c[3] * Math.sin(c[0] * x + c[1] * z + WAVE.phase[i]);
  }
  return h * WAVE.amp;
}
/* The same waves as TSL nodes for the water shader, from the same table: height and its analytic gradient (smooth
   normal). p = vec2 (x, z); ph = vec4 uniform (WAVE.phase); amp = float uniform (WAVE.amp). */
function waveNodes(p, ph, amp) {
  const { float, vec3, sin, cos } = THREE.TSL,
    PH = [ph.x, ph.y, ph.z, ph.w];
  let h = float(0),
    dx = float(0),
    dz = float(0);
  WAVE.comps.forEach((c, i) => {
    const a = p.x.mul(c[0]).add(p.y.mul(c[1])).add(PH[i]),
      s = sin(a),
      k = cos(a);
    h = h.add(s.mul(c[3]));
    dx = dx.add(k.mul(c[3] * c[0]));
    dz = dz.add(k.mul(c[3] * c[1]));
  });
  return { h: h.mul(amp), normal: vec3(dx.mul(amp).negate(), 1, dz.mul(amp).negate()).normalize() };
}

/* ===== Sun position (simplified algorithm, ~0.5 deg accuracy) ===== */
function sunPosition(date, lat, lon) {
  const rad = DEG;
  const d = date.getTime() / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  let gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  if (gmst < 0) gmst += 24;
  const H = (gmst * 15 + lon) * rad - ra;
  const la = lat * rad;
  const elev = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { elev: elev / rad, az: az / rad };
}
function getNow() {
  const d = new Date();
  if (CFG.timeMode === 'fixed') {
    const h = CFG.fixedHour % 24;
    d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  }
  return d;
}

/* ===== Time-of-day palette keyed by sun elevation ===== */
const SKY_KEYS = [
  {
    e: -90,
    sun: 0x7a90c0,
    si: 0.45,
    hs: 0x44557e,
    hg: 0x141a26,
    hi: 0.85,
    fog: 0x0b1424,
    water: 0x0f2a44,
    spec: 0x283143,
    smoke: 0x3a4250
  },
  {
    e: -10,
    sun: 0x7a90c0,
    si: 0.45,
    hs: 0x44557e,
    hg: 0x141a26,
    hi: 0.85,
    fog: 0x0b1424,
    water: 0x0f2a44,
    spec: 0x283143,
    smoke: 0x3a4250
  },
  {
    e: -4,
    sun: 0x7080a8,
    si: 0.45,
    hs: 0x4a5078,
    hg: 0x161820,
    hi: 0.8,
    fog: 0x1c2240,
    water: 0x13284a,
    spec: 0x242739,
    smoke: 0x4a4e5c
  },
  {
    e: 0,
    sun: 0xff7a40,
    si: 0.8,
    hs: 0x9a7a96,
    hg: 0x2a2024,
    hi: 0.85,
    fog: 0xb86a54,
    water: 0x2a4a66,
    spec: 0x3e2415,
    smoke: 0x6e6262
  },
  {
    e: 6,
    sun: 0xffa860,
    si: 0.95,
    hs: 0xaeb2c8,
    hg: 0x2c2622,
    hi: 0.72,
    fog: 0xcf9a7c,
    water: 0x285676,
    spec: 0x392b1c,
    smoke: 0x9a9090
  },
  {
    e: 20,
    sun: 0xfff2dc,
    si: 1.05,
    hs: 0xc4dcf0,
    hg: 0x3a3a36,
    hi: 0.62,
    fog: 0x9fc0da,
    water: 0x1c5a82,
    spec: 0x242b32,
    smoke: 0xb8b8b8
  },
  {
    e: 90,
    sun: 0xfff6e8,
    si: 1.1,
    hs: 0xc8e0f4,
    hg: 0x3a3a36,
    hi: 0.62,
    fog: 0x9fc0da,
    water: 0x1c5e88,
    spec: 0x242b32,
    smoke: 0xbcbcbc
  }
];
const _ca = new THREE.Color(),
  _cb = new THREE.Color();
function skyAt(elev) {
  let i = 0;
  while (i < SKY_KEYS.length - 2 && elev > SKY_KEYS[i + 1].e) i++;
  const a = SKY_KEYS[i],
    b = SKY_KEYS[i + 1];
  const t = clamp((elev - a.e) / (b.e - a.e), 0, 1);
  const out = {};
  for (const k of ['sun', 'hs', 'hg', 'fog', 'water', 'spec', 'smoke']) {
    _ca.setHex(a[k]);
    _cb.setHex(b[k]);
    out[k] = _ca.clone().lerp(_cb, t);
  }
  out.si = lerp(a.si, b.si, t);
  out.hi = lerp(a.hi, b.hi, t);
  return out;
}

/* ===== Canvas-generated textures ===== */
function radialTex(stops, size) {
  size = size || 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(s => gr.addColorStop(s[0], s[1]));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
function smokeTex() {
  const s = 64,
    c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  for (let i = 0; i < 7; i++) {
    const x = s / 2 + rand(-10, 10),
      y = s / 2 + rand(-10, 10),
      r = rand(12, 22);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  }
  return new THREE.CanvasTexture(c);
}
const TEX = {
  glow: radialTex([
    [0, 'rgba(255,255,255,1)'],
    [0.15, 'rgba(255,255,255,0.9)'],
    [0.4, 'rgba(255,255,255,0.25)'],
    [1, 'rgba(255,255,255,0)']
  ]),
  flash: radialTex([
    [0, 'rgba(255,255,240,1)'],
    [0.25, 'rgba(255,220,120,0.9)'],
    [0.6, 'rgba(255,120,30,0.3)'],
    [1, 'rgba(255,80,0,0)']
  ]),
  soft: radialTex([
    [0, 'rgba(255,255,255,1)'],
    [0.5, 'rgba(255,255,255,0.5)'],
    [1, 'rgba(255,255,255,0)']
  ]),
  smoke: smokeTex()
};
