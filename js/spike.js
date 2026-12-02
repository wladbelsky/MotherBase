'use strict';
/* ===== Stage 1 spike (to be removed): can a save code leave and enter the wallpaper inside Wallpaper Engine? =====
   WE has no keyboard, so the plan is: export = a click copies the code to the clipboard, import = the user pastes it
   into a text property. This overlay (property "spike") answers both: COPY tries the clipboard API and the old
   execCommand and shows which worked; the "savecode" text property's length and checksum are shown as received. */
const SPIKE = { el: null, got: '', log: [],
  sum(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); },
  sample(n) { let s = ''; for (let i = 0; s.length < n; i++) s += (i * 2654435761 >>> 0).toString(36); return 'MB1.' + s.slice(0, n - 4); },
  code(v) { this.got = String(v || ''); this.draw(); },
  show(on) {
    if (!on) { if (this.el) this.el.style.display = 'none'; return; }
    if (!this.el) {
      const e = this.el = document.createElement('div'); e.id = 'spike';
      e.innerHTML = '<b>SAVE CODE SPIKE</b><div class="btns"></div><pre></pre>';
      for (const n of [200, 2000, 8000]) { const b = document.createElement('button'); b.textContent = 'COPY ' + n; b.onclick = () => this.copy(n); e.querySelector('.btns').appendChild(b); }
      document.body.appendChild(e);
    }
    this.el.style.display = ''; this.draw();
  },
  async copy(n) {
    const s = this.sample(n), r = [];
    try { await navigator.clipboard.writeText(s); r.push('clipboard API: ok'); } catch (e) { r.push('clipboard API: ' + (e && e.name || e)); }
    try { const t = document.createElement('textarea'); t.value = s; document.body.appendChild(t); t.select(); r.push('execCommand: ' + document.execCommand('copy')); t.remove(); } catch (e) { r.push('execCommand: ' + (e && e.name || e)); }
    this.log.unshift(`copy ${n} (sum ${this.sum(s)}) → ${r.join(', ')}`); this.log.length = Math.min(this.log.length, 4); this.draw();
  },
  draw() {
    if (!this.el) return;
    this.el.querySelector('pre').textContent = `property "savecode": ${this.got.length} chars, sum ${this.sum(this.got)}\n` +
      `starts "${this.got.slice(0, 24)}"\n\n` + (this.log.join('\n') || 'click COPY, paste into the "Save code" property,\nthen compare length and sum');
  }
};
if (new URLSearchParams(location.search).has('spike')) addEventListener('load', () => SPIKE.show(true));
