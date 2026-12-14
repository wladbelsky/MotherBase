'use strict';
/* ===== PAINT: the look the game's state asks for, put on the scene (the view of S.look, js/looks.js) =====
   - A base colour scheme is a set of values for the kit's PAL roles: PAL is rewritten (PAL0 + the scheme) and every
     platform is built again — static meshes bake their colours into vertices, so a new colour is a new build (a few
     milliseconds each; the kit is seeded, so nothing else about a platform changes).
   - A helicopter scheme replaces HELI_PAINT for every type; the helicopters' models are made again.
   - Camouflage is a pattern in the shared vertex-colour materials (CAMO, js/models.js) over the vertices flagged as
     paint when a model is merged (PAINT_OF: colour → 1 platform paint, 2 helicopter paint): one recompile of a
     handful of materials, no geometry touched.
   PAINT.sync(look) is called at the start of GAME.sync and does only what has changed. */
const PAL0 = Object.assign({}, PAL),
  PAINT_ROLES = ['leg', 'white', 'sand', 'olive'];
const PAINT = {
  on: { base: 'stock', heli: 'stock', camo: 'none', camoH: 'none' },
  heliPaint(type) {
    const L = LOOKS.heli[this.on.heli];
    return L && L.C != null ? L : HELI_PAINT[type];
  },
  /* which colours are paint just now (read by mergeStatic as models are built) */
  roles() {
    PAINT_OF.clear();
    const add = (c, bit) => PAINT_OF.set(c, (PAINT_OF.get(c) || 0) | bit); // bits: a colour may be both the base's paint and the helicopters'
    for (const r of PAINT_ROLES) add(PAL[r], 1);
    for (const t in HELI_PAINT) {
      const P = this.heliPaint(t);
      add(P.C, 2);
      add(P.C2, 2);
    }
  },
  sync(look) {
    look = look || {};
    const pick = (slot, d) => (LOOKS[slot][look[slot]] ? look[slot] : d),
      on = this.on;
    const base = pick('base', 'stock'),
      heli = pick('heli', 'stock'),
      camo = pick('camo', 'none'),
      camoH = pick('camoH', 'none');
    if (base !== on.base) {
      on.base = base;
      for (const k in PAL) delete PAL[k];
      Object.assign(PAL, PAL0, LOOKS.base[base].pal);
      this.roles();
      for (const P of PLATFORMS) P.stale = true; // GAME.sync, which called this, builds them again — a few a frame (REPAINT_AT_ONCE), not the whole base in one: that froze the picture (the user, 2026-12-04)
    }
    if (heli !== on.heli) {
      on.heli = heli;
      this.roles();
      HELIS.repaint();
    }
    if (camo !== on.camo || camoH !== on.camoH) {
      on.camo = camo;
      on.camoH = camoH;
      const C = LOOKS.camo[camo],
        H = LOOKS.camoH[camoH];
      CAMO.set(C.style ? C : null, H.style ? H : null);
    }
  }
};
PAINT.roles();
