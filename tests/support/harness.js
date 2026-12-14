/* Test harness: a `wp` fixture that boots the wallpaper deterministically and drives it.
   - Math.random is a seeded PRNG (SEED env, default 1), installed before the wallpaper's scripts run;
   - Date is fixed (21 June 2026, 12:00 UTC by default; the browser runs in UTC — see playwright.config.js);
   - requestAnimationFrame never fires: time only advances through wp.sim(sec) (step(0.05) per tick);
   - Wallpaper Engine mode by default (wallpaperRegisterAudioListener is defined); { we: false } boots a plain browser;
   - localStorage is cleared on the first load of a page (a reload keeps it — persistence tests);
   - the WebGL 2 backend of WebGPURenderer (?gl=webgl2): headless Chromium loses the WebGPU device as soon as a WebGPU
     canvas is presented.
   Every test using `wp` fails if the page logged an error or threw. */
const base = require('@playwright/test');
const fs = require('fs');

const SEED = Number(process.env.SEED || 1);
if (!Number.isInteger(SEED)) throw new Error(`SEED must be an integer, got '${process.env.SEED}'`);

function initScript({ seed, we, keep }) {
  let s = seed >>> 0; // mulberry32
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    if (!keep && !sessionStorage.getItem('__t_boot')) {
      localStorage.clear();
      sessionStorage.setItem('__t_boot', '1');
    }
  } catch (e) {
    /* no storage */
  } // keep: a second page over the same storage (another monitor)
  window.requestAnimationFrame = () => 0; // no frame loop: tests step the simulation themselves
  if (we)
    window.wallpaperRegisterAudioListener = cb => {
      window.__audio = cb;
    };
  // in the page: __t.sim(sec) steps the world, __t.render() draws one frame as three's animation loop would
  window.__t = {
    sim(sec) {
      const n = Math.round(sec / 0.05);
      for (let i = 0; i < n; i++) step(0.05);
      return { steps: n, t: T };
    },
    render() {
      if (CFG.shadows) fitShadow();
      renderer.info.reset();
      renderer._nodes.nodeFrame.update();
      renderFrame();
    },
    jpeg(q) {
      this.render();
      return renderer.domElement.toDataURL('image/jpeg', q || 0.92).split(',')[1];
    },
    /* mean colour of the canvas (0–255) and how much it varies: a blank frame has spread 0 */
    stats() {
      this.render();
      const c = renderer.domElement,
        cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 36;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(c, 0, 0, 64, 36);
      const b = g.getImageData(0, 0, 64, 36).data,
        m = [0, 0, 0];
      let lo = 255,
        hi = 0;
      for (let i = 0; i < b.length; i += 4) {
        m[0] += b[i];
        m[1] += b[i + 1];
        m[2] += b[i + 2];
        const l = (b[i] + b[i + 1] + b[i + 2]) / 3;
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      return { mean: m.map(x => x / (b.length / 4)), spread: hi - lo };
    }
  };
}

class Wallpaper {
  constructor(page, errors) {
    this.page = page;
    this.errors = errors;
    this.installed = false;
  }
  /* load the wallpaper; query e.g. '?hour=0' */
  async boot({
    seed = SEED,
    we = true,
    query = '',
    time = '2026-06-21T12:00:00Z',
    splash = false,
    keep = false,
    hello = false
  } = {}) {
    if (!this.installed) {
      await this.page.clock.setFixedTime(new Date(time));
      await this.page.addInitScript(initScript, { seed, we, keep });
      this.installed = true;
    }
    if (!/[?&]gl=/.test(query)) query += (query ? '&' : '?') + 'gl=webgl2';
    if (!/[?&]weather=/.test(query)) query += '&weather=off'; // the stock look unless a test asks for weather
    await this.page.goto('/index.html' + query);
    if (!(await this.page.evaluate(() => typeof ready !== 'undefined' && ready)))
      throw new Error('wallpaper did not initialise');
    await this.page.waitForFunction(() => shadersAll, null, { timeout: 60000, polling: 50 }); // the shader warm-up
    if (!splash)
      await this.page.evaluate(() => {
        document.getElementById('splash').style.display = 'none';
      });
    if (!hello)
      await this.page.evaluate(() => {
        if (typeof UI !== 'undefined' && UI.helloOn) {
          UI.el.away.hidden = true;
          UI.awayT = 0;
          UI.helloRead();
        }
      }); // the welcome to a new base: put away unless the test is about it
    return this;
  }
  /* reload the page: localStorage is kept (what the game saved is loaded again) */
  async reload() {
    await this.page.reload();
    await this.page.waitForFunction(() => typeof shadersAll !== 'undefined' && shadersAll, null, {
      timeout: 60000,
      polling: 50
    });
    await this.page.evaluate(() => {
      document.getElementById('splash').style.display = 'none';
    });
  }
  run(fn, arg) {
    return this.page.evaluate(fn, arg);
  }
  sim(sec) {
    return this.page.evaluate(s => __t.sim(s), sec);
  }
  /* the page as it looks — the scene with the interface over it — into a JPEG file */
  async snap(file) {
    await this.page.evaluate(() => {
      __t.render();
      UI.refresh();
    });
    await this.page.screenshot({ path: file, type: 'jpeg', quality: 92 });
  }
  /* one frame of the canvas into a JPEG file */
  async shot(file, q) {
    fs.writeFileSync(file, Buffer.from(await this.page.evaluate(q => __t.jpeg(q), q), 'base64'));
  }
}

const test = base.test.extend({
  errors: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push('console.error: ' + m.text());
    });
    await use(errors);
  },
  wp: async ({ page, errors }, use) => {
    await use(new Wallpaper(page, errors));
    base.expect(errors, 'the page logged errors').toEqual([]);
  }
});

module.exports = { test, expect: base.expect, SEED, Wallpaper };
