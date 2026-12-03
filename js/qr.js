'use strict';
/* ===== QR: a QR code made from a text, and one read back from a clean picture of it (pure: no DOM) =====
   For a save moved by a phone's camera (js/ui.js SAVEIO). Our own code after the standard (ISO 18004), nothing
   borrowed: byte mode, error correction level L, versions 1–40, the mask picked by penalty.
     QR.make(text)  → { n, m } — n modules a side, m[y * n + x] 1 for a dark one — or null when the text is too long
                      (QR.MAX bytes at most)
     QR.read(px, w, h) → the text, or null. px: RGBA bytes of a picture of ONE code drawn square-on (ours: a
                      screenshot or a saved image, scaled or recompressed as it may be) — not a photograph at an
                      angle: it finds the code by its outline and samples the middles of its modules; no error
                      correction is done (a damaged picture gives null, or a text whose own checksum fails). */
const QR = {
  ECC: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],   // error correction codewords a block, level L, by version
  BLK: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],                         // blocks, level L, by version
  MAX: 2953,
  /* data modules of a version, in bits */
  raw(v) { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; },
  dataLen(v) { return Math.floor(this.raw(v) / 8) - this.ECC[v] * this.BLK[v]; },   // data codewords
  /* GF(256), the code's field (x^8 + x^4 + x^3 + x^2 + 1) */
  mul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 255; },
  /* the error correction codewords of a block */
  ecc(data, n) {
    const g = new Array(n).fill(0); g[n - 1] = 1; let root = 1;
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = this.mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = this.mul(root, 2); }
    const r = new Array(n).fill(0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); for (let i = 0; i < n; i++) r[i] ^= this.mul(g[i], f); }
    return r;
  },
  /* where the codewords of the blocks go in the stream: [[block, index], …] in the order they are laid down */
  order(v) {
    const nb = this.BLK[v], ec = this.ECC[v], rawC = Math.floor(this.raw(v) / 8), nShort = nb - rawC % nb, shortLen = Math.floor(rawC / nb), out = [];
    for (let i = 0; i <= shortLen; i++) for (let j = 0; j < nb; j++) if (i !== shortLen - ec || j >= nShort) out.push([j, i]);
    return { out, nb, ec, nShort, shortLen };
  },
  /* where the alignment patterns' middles lie, along either axis: 6, …, n − 7, evenly but for the first gap (the standard's table E.1,
     as a formula). It was wrong from version 7 up — (4v + 2a + 1) for (4v + 4) — and no phone read a code our own reader, sharing
     the layout, read happily (the user, 2026-12-03); the tests hold it to the table now. */
  align(v) { if (v < 2) return []; const n = v * 4 + 17, na = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6]; for (let p = n - 7; pos.length < na; p -= step) pos.splice(1, 0, p); return pos; },
  /* the patterns every code of a version has: fn[i] 1 where a module is not data, m with them drawn (the format bits left for later) */
  layout(v) {
    const n = v * 4 + 17, m = new Uint8Array(n * n), fn = new Uint8Array(n * n), set = (x, y, d) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y * n + x] = d ? 1 : 0; fn[y * n + x] = 1; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }                                              // timing
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }   // finders and their margins
    if (v >= 2) { const pos = this.align(v), na = pos.length;   // alignment
      for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) { if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); } }
    for (let i = 0; i < 9; i++) { if (i !== 6) { set(8, i, 0); set(i, 8, 0); } } for (let i = 0; i < 8; i++) { set(n - 1 - i, 8, 0); set(8, n - 1 - i, 0); } set(8, n - 8, 1);   // the format bits' places, the dark module
    if (v >= 7) { let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25); const bits = (v << 12) | rem;                         // the version, twice
      for (let i = 0; i < 18; i++) { const b = (bits >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b); set(c, a, b); } }
    return { n, m, fn };
  },
  /* the fifteen format bits (level L, a mask) and the modules they go to: [[x, y], [x, y]] for bit i */
  format(mask) { const data = (1 << 3) | mask; let rem = data; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537); return ((data << 10) | rem) ^ 0x5412; },
  formatAt(n, i) { return [i < 6 ? [8, i] : i === 6 ? [8, 7] : i === 7 ? [8, 8] : i === 8 ? [7, 8] : [14 - i, 8], i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]]; },
  masked(k, x, y) { return k === 0 ? (x + y) % 2 === 0 : k === 1 ? y % 2 === 0 : k === 2 ? x % 3 === 0 : k === 3 ? (x + y) % 3 === 0 : k === 4 ? (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0 : k === 5 ? x * y % 2 + x * y % 3 === 0 : k === 6 ? (x * y % 2 + x * y % 3) % 2 === 0 : ((x + y) % 2 + x * y % 3) % 2 === 0; },
  /* the data modules in the order the stream fills them: up and down in columns two wide, from the right */
  path(n, fn) { const out = []; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert; if (!fn[y * n + x]) out.push(y * n + x); } } return out; },
  /* how bad a pattern is for a reader: runs of one colour, 2 × 2 blocks, the balance of dark and light */
  penalty(n, m) {
    let p = 0, dark = 0;
    for (let a = 0; a < n; a++) for (const row of [1, 0]) { let run = 0, col = -1; for (let b = 0; b < n; b++) { const c = row ? m[a * n + b] : m[b * n + a]; if (c === col) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { col = c; run = 1; } } }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y * n + x]; if (c === m[y * n + x + 1] && c === m[(y + 1) * n + x] && c === m[(y + 1) * n + x + 1]) p += 3; }
    for (let i = 0; i < n * n; i++) dark += m[i];
    return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  },
  make(text) {
    const bytes = typeof text === 'string' ? Array.from(unescape(encodeURIComponent(text)), c => c.charCodeAt(0)) : Array.from(text);
    let v = 1; for (; v <= 40; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= this.dataLen(v) * 8) break; if (v > 40) return null;
    const cap = this.dataLen(v), bits = [], push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4); push(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) push(b, 8);                                         // byte mode, the count, the bytes
    push(0, Math.min(4, cap * 8 - bits.length)); push(0, (8 - bits.length % 8) % 8);                                            // the terminator, to a whole byte
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);
    // into blocks, each with its error correction; then woven together
    const o = this.order(v), blocks = []; let k = 0;
    for (let j = 0; j < o.nb; j++) { const len = o.shortLen - o.ec + (j < o.nShort ? 0 : 1), d = data.slice(k, k + len); k += len; const e = this.ecc(d, o.ec); if (j < o.nShort) d.push(0); blocks.push(d.concat(e)); }
    const stream = o.out.map(([j, i]) => blocks[j][i]);
    const L = this.layout(v), n = L.n, path = this.path(n, L.fn);
    for (let i = 0; i < path.length; i++) L.m[path[i]] = i < stream.length * 8 ? (stream[i >>> 3] >>> (7 - (i & 7))) & 1 : 0;
    // the mask that reads best
    let best = null, bp = Infinity;
    for (let mask = 0; mask < 8; mask++) { const m = L.m.slice(); for (const i of path) if (this.masked(mask, i % n, Math.floor(i / n))) m[i] ^= 1;
      const f = this.format(mask); for (let i = 0; i < 15; i++) for (const [x, y] of this.formatAt(n, i)) m[y * n + x] = (f >>> i) & 1;
      const p = this.penalty(n, m); if (p < bp) { bp = p; best = m; } }
    return { n, m: best, v };
  },
  read(px, w, h) {
    const dark = (x, y) => { const i = (y * w + x) * 4; return px[i + 3] > 127 && px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 128; };
    let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dark(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const side = x1 - x0 + 1; if (Math.abs(side - (y1 - y0 + 1)) > side * 0.03 || side < 21) return null;
    let run = 0; const yy = y0 + Math.max(1, Math.floor(side / 400)); while (x0 + run < w && dark(x0 + run, yy)) run++;   // the top bar of the corner finder: seven modules
    const v = Math.round((side / (run / 7) - 17) / 4); if (!(v >= 1 && v <= 40)) return null;
    const n = v * 4 + 17, mod = side / n, at = (x, y) => dark(Math.min(w - 1, Math.floor(x0 + (x + 0.5) * mod)), Math.min(h - 1, Math.floor(y0 + (y + 0.5) * mod))) ? 1 : 0;
    const L = this.layout(v); let fbits = 0; for (let i = 0; i < 15; i++) { const [x, y] = this.formatAt(n, i)[0]; fbits |= at(x, y) << i; }
    let mask = -1, bd = 4; for (let k = 0; k < 8; k++) { let d = 0, x = this.format(k) ^ fbits; while (x) { d += x & 1; x >>>= 1; } if (d < bd) { bd = d; mask = k; } } if (mask < 0) return null;   // level L only (ours)
    const path = this.path(n, L.fn), o = this.order(v), stream = new Array(o.out.length).fill(0);
    for (let i = 0; i < stream.length * 8; i++) { const p = path[i], x = p % n, y = Math.floor(p / n); if (at(x, y) ^ (this.masked(mask, x, y) ? 1 : 0)) stream[i >>> 3] |= 1 << (7 - (i & 7)); }
    const blocks = []; for (let j = 0; j < o.nb; j++) blocks.push([]); o.out.forEach(([j, i], k) => { blocks[j][i] = stream[k]; });
    const data = []; for (let j = 0; j < o.nb; j++) { const len = o.shortLen - o.ec + (j < o.nShort ? 0 : 1); for (let i = 0; i < len; i++) data.push(blocks[j][i]); }
    let bi = 0; const take = len => { let r = 0; for (let i = 0; i < len; i++, bi++) r = (r << 1) | ((data[bi >>> 3] >>> (7 - (bi & 7))) & 1); return r; };
    if (take(4) !== 4) return null; const cnt = take(v < 10 ? 8 : 16); if (cnt > data.length) return null;
    let s = ''; for (let i = 0; i < cnt; i++) s += String.fromCharCode(take(8));
    try { return decodeURIComponent(escape(s)); } catch (e) { return null; }
  }
};
