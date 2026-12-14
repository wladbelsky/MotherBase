'use strict';
/* ===== Audio: what the music is doing (CarrierWallpaper's analysis; no sound is ever played) =====
   Wallpaper Engine hands over a spectrum some 30 times a second (128 values: 64 left, 64 right; registered at the end
   of this file). From it: AUD.level, beats per band (BANDS low / mid / high → AUD.beat(band, strength), for whoever
   listens: RAID.onBeat), AUD.pulse (a kick's afterglow, 0..1: the flare leaps with it) and the latch AUD.armed:
   ARM s of sound → armed (a notification ping never does it); when it stops, HOLD s more, then stand-down; sound
   coming back within the hold keeps it armed. Everything is timed on the scene's own clock (dt of step), so the
   tests drive it. ?demo=124 plays a synthetic beat of that tempo (a browser has no audio listener). */
const ARM = 5,
  HOLD = 5,
  AUD_ON = 0.012;
const BANDS = {
  low: { from: 0, to: 4, thr: 0.1, ratio: 1.35, gap: 0.2, hist: [], prev: 0, last: -9, fh: [] },
  mid: { from: 6, to: 22, thr: 0.05, ratio: 1.3, gap: 0.12, hist: [], prev: 0, last: -9, fh: [] },
  high: { from: 26, to: 56, thr: 0.03, ratio: 1.3, gap: 0.1, hist: [], prev: 0, last: -9, fh: [] }
};
const AUD = {
  level: 0,
  pulse: 0,
  t: 0,
  heard: -99,
  since: -1,
  armed: false,
  hold: 0,
  raw: new Float32Array(128),
  prev: new Float32Array(128),
  demo: 0,
  listeners: [],
  get active() {
    return this.t - this.heard < 1.6;
  },
  /* one spectrum in */
  feed(arr) {
    const raw = this.raw,
      sens = Math.max(0.1, CFG.sens / 100);
    let tot = 0;
    for (let i = 0; i < 128; i++) raw[i] = Math.min(1, arr[i] || 0);
    for (const key in BANDS) {
      const b = BANDS[key];
      let e = 0,
        n = 0,
        flux = 0;
      for (let i = b.from; i <= b.to; i++) {
        e += raw[i] + raw[64 + i];
        n += 2;
        flux += Math.max(0, raw[i] - this.prev[i]) + Math.max(0, raw[64 + i] - this.prev[64 + i]);
      }
      e /= n;
      flux /= n;
      let avg = e;
      if (b.hist.length) {
        avg = 0;
        for (const h of b.hist) avg += h;
        avg /= b.hist.length;
      }
      b.hist.push(e);
      if (b.hist.length > 40) b.hist.shift();
      let fm = 0,
        fs = 0;
      for (const f of b.fh) fm += f;
      fm /= Math.max(1, b.fh.length);
      for (const f of b.fh) fs += (f - fm) * (f - fm);
      fs = Math.sqrt(fs / Math.max(1, b.fh.length));
      b.fh.push(flux);
      if (b.fh.length > 30) b.fh.shift();
      const thr = b.thr / sens,
        ratio = 1 + (b.ratio - 1) / sens;
      const hit =
        (e > thr && e > avg * ratio && e > b.prev * 1.04) ||
        (e > thr * 0.6 && flux > fm + fs * (1.6 / sens) && flux > 0.02 / sens); // energy over its average, or a jump in the bins (a dense mix)
      if (hit && this.t - b.last > b.gap) {
        b.last = this.t;
        this.beat(key, clamp(Math.max(e / Math.max(avg, 0.01), 1 + (flux / Math.max(fm, 0.005)) * 0.15), 1, 3));
      }
      b.prev = e;
      tot += e;
    }
    this.prev.set(raw);
    this.level = tot / 3;
    // the sensitivity also sets how loud a sound must be to count at all (to arm the base), not only what is a beat
    if (this.level > AUD_ON / sens) {
      if (this.since < 0 || !this.active) this.since = this.t;
      this.heard = this.t;
    } else if (!this.active) this.since = -1;
  },
  beat(band, k) {
    if (band === 'low') this.pulse = Math.min(1, 0.5 + 0.25 * k);
    for (const f of this.listeners) f(band, k);
  },
  update(dt) {
    this.t += dt;
    this.pulse = Math.max(0, this.pulse - dt * 3.5);
    if (this.demo && !MUSIC.playing) this.feed(this.demoFrame(this.t));
    const hot = this.since >= 0 && this.active && this.t - this.since >= ARM;
    if (!this.armed) {
      this.armed = hot;
      this.hold = 0;
    } else if (this.active) this.hold = 0;
    else if ((this.hold += dt) >= HOLD) {
      this.armed = false;
      this.hold = 0;
    }
  },
  /* The wallpaper stood still (paused under a full-screen window, the PC asleep): the scene's clock stopped with
     it, so the last sound still counted as just heard and the latch held for seconds after — the user, 2026-12-03:
     music switched off during the pause, the raid went on. Nothing is known to be playing; music still on is fed
     again within a moment and keeps the latch, otherwise it lets go in a second. */
  stood() {
    this.heard = -99;
    this.since = -1;
    if (this.armed) this.hold = HOLD - 1;
  },
  /* a synthetic beat: kick, snare on the off beats, hats */
  demoFrame(t) {
    const arr = new Array(128).fill(0),
      beat = 60 / this.demo,
      ph = t % beat,
      bi = Math.floor(t / beat);
    const kick = Math.exp(-ph * 14),
      snare = bi % 2 === 1 ? Math.exp(-ph * 12) : 0,
      hat = Math.exp(-(t % (beat / 2)) * 30);
    for (let i = 0; i < 64; i++) {
      let v = 0.02;
      if (i < 6) v += 0.8 * kick;
      if (i >= 6 && i < 24) v += 0.55 * snare + 0.08;
      if (i >= 26) v += 0.35 * hat * (1 - i / 80);
      arr[i] = arr[64 + i] = v;
    }
    return arr;
  }
};
/* Music from a file, in a browser (the siblings' audio-file player; Wallpaper Engine hands over the system's sound
   instead, and there the wallpaper itself never plays any): the file is played aloud and analysed with Web Audio
   into the same 128 values WE gives — 64 log-spaced bands from 40 Hz to 14 kHz, both channels alike, 0..1, some 30
   times a second. Chosen from the SETTINGS card (js/ui.js): pick() opens the file dialog, toggle() plays / pauses. */
const MUSIC = {
  el: null,
  ctx: null,
  an: null,
  bins: null,
  playing: false,
  name: '',
  input: null,
  pick() {
    if (!this.input) {
      const i = (this.input = document.createElement('input'));
      i.type = 'file';
      i.accept = 'audio/*';
      i.id = 'musicFile';
      i.style.display = 'none';
      i.onchange = () => {
        const f = i.files && i.files[0];
        if (f) this.load(f);
      };
      document.body.appendChild(i);
    }
    this.input.value = '';
    this.input.click();
  },
  load(f) {
    if (this.el) {
      this.el.pause();
      URL.revokeObjectURL(this.el.src);
      this.playing = false;
      try {
        this.src.disconnect();
        this.an.disconnect();
      } catch (e) {
        /* gone already */
      }
    }
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const a = new Audio(URL.createObjectURL(f));
      a.loop = true;
      this.an = this.ctx.createAnalyser();
      Object.assign(this.an, { fftSize: 2048, smoothingTimeConstant: 0.3, minDecibels: -90, maxDecibels: -10 });
      this.src = this.ctx.createMediaElementSource(a);
      this.src.connect(this.an);
      this.an.connect(this.ctx.destination);
      this.bins = new Uint8Array(this.an.frequencyBinCount);
      this.el = a;
      this.name = f.name || 'audio';
      a.onplay = () => {
        this.playing = true;
      };
      a.onpause = a.onended = () => {
        this.playing = false;
      };
      this.ctx.resume();
      const p = a.play();
      if (p && p.catch)
        p.catch(() => {
          /* not allowed to start by itself: the row plays it on a click */
        });
    } catch (e) {
      this.name = '';
      this.el = null;
      console.warn('audio file: cannot play', e);
    }
  },
  toggle() {
    if (!this.el) return this.pick();
    this.ctx.resume();
    if (this.el.paused) {
      const p = this.el.play();
      if (p && p.catch) p.catch(() => {});
    } else this.el.pause();
  },
  /* the analyser's bins as Wallpaper Engine's spectrum */
  spectrum(bins, rate, fft) {
    const bw = rate / fft,
      arr = new Array(128);
    for (let i = 0; i < 64; i++) {
      const b0 = Math.floor((40 * Math.pow(350, i / 64)) / bw),
        b1 = Math.max(b0 + 1, Math.ceil((40 * Math.pow(350, (i + 1) / 64)) / bw));
      let m = 0;
      for (let b = b0; b < b1 && b < bins.length; b++) m = Math.max(m, bins[b]);
      arr[i] = arr[64 + i] = Math.pow(m / 255, 2.2);
    }
    return arr;
  }
};
setInterval(() => {
  if (!MUSIC.playing || !MUSIC.an || typeof ready === 'undefined' || !ready) return;
  MUSIC.an.getByteFrequencyData(MUSIC.bins);
  AUD.feed(MUSIC.spectrum(MUSIC.bins, MUSIC.ctx.sampleRate, MUSIC.an.fftSize));
}, 33);
{
  const q = new URLSearchParams(location.search);
  if (q.has('demo')) AUD.demo = clamp(parseFloat(q.get('demo')) || 124, 60, 200);
}
if (window.wallpaperRegisterAudioListener)
  window.wallpaperRegisterAudioListener(arr => {
    if (typeof ready !== 'undefined' && ready && !AUD.demo) AUD.feed(arr);
  });
