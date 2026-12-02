'use strict';
/* ===== Helicopters: the four models and their flights =====
   The view of S.helis (js/ops.js). SIM says what a helicopter is doing — 'ready' / 'out' (t s left) / 'unload' /
   'service' / 'repair' — and HELIS shows it: parked on its pad, spooling up, lifting, leaving the screen, gone,
   coming back in time to touch down as the sortie ends, unloading. Nothing here feeds back into the game: a flight
   that cannot be shown (no pad yet, the pad taken) simply is not, and the reward arrives all the same.
   A helicopter's pad: its home platform's P.pads[slot % n]; one helicopter per pad at a time (HELIS.busy), an idle
   one gives its pad up to one that needs it (the rest are "in the hangar": hidden). */
const HELI_SHAPE = {   // L, W, H: the cabin; boom: the tail; R: the rotor's radius; gy: the belly's height on the ground
  light:  { L: 4.6,  W: 1.8,  H: 1.9, boom: 5.0, R: 5.2,  blades: 3, gy: 0.75, skids: true, paint: 0xd8dcd6, trim: 0xe2691c },
  medium: { L: 7.6,  W: 2.4,  H: 2.3, boom: 6.6, R: 8.0,  blades: 4, gy: 0.9,  paint: 0x55626e, trim: 0xe2691c },
  heavy:  { L: 11.5, W: 3.0,  H: 2.9, boom: 8.5, R: 11.0, blades: 6, gy: 1.0,  paint: 0x4d5a52, trim: 0xdcae1e, pods: true },
  attack: { L: 7.2,  W: 1.25, H: 2.0, boom: 6.2, R: 7.2,  blades: 4, gy: 0.9,  paint: 0x4a5040, trim: 0x3b4046, wings: true }
};
/* A helicopter facing +x, standing on y = 0. Dynamic nodes: 'rotor' (with the blades and the blurred 'disc'), 'trotor'.
   userData: R, top (the rotor's height), belly */
function buildHeli(type) {
  const g = new THREE.Group(), s = HELI_SHAPE[type], y0 = s.gy, yc = y0 + s.H / 2, top = y0 + s.H;
  const body = node(g, 'body');
  taper(body, s.L, s.H, s.W, s.paint, 0, yc, 0, 0.82, 0.78);                                              // the cabin
  taper(body, s.L * 0.34, s.H * 0.86, s.W * 0.96, PAL.glass, s.L * 0.56, yc - s.H * 0.05, 0, 0.35, 0.6, -s.L * 0.1);   // the nose, glazed
  box(body, s.L * 0.55, 0.26, s.W + 0.06, s.trim, -s.L * 0.05, y0 + s.H * 0.42, 0);                       // the stripe
  for (const z of [-1, 1]) for (let i = 0; i < (s.wings ? 0 : Math.max(1, Math.round(s.L / 3))); i++) box(body, 0.9, 0.6, 0.06, PAL.glass, s.L * 0.18 - i * 1.5, y0 + s.H * 0.68, z * (s.W / 2 - 0.02));
  taper(body, s.L * 0.5, 0.75, s.W * 0.7, PAL.dark, -s.L * 0.08, top + 0.3, 0, 0.7, 0.7);                 // engines under the rotor
  if (s.pods) for (const z of [-1, 1]) { hcyl(body, 0.62, s.L * 0.34, PAL.dark, -s.L * 0.1, top + 0.15, z * s.W * 0.42, 0, 8); box(body, s.L * 0.3, 0.9, 0.9, s.paint, -s.L * 0.02, y0 + 0.5, z * (s.W / 2 + 0.35)); }
  const bx = -s.L / 2 - s.boom / 2 + 0.4, by = y0 + s.H * 0.72;
  taper(body, s.boom, 0.62, 0.55, s.paint, bx, by, 0, 1, 0.6).rotation.z = -0.04;                          // the tail boom
  const fin = taper(body, 1.5, 2.4, 0.22, s.paint, bx - s.boom / 2 + 0.3, by + 1.25, 0, 0.55, 1, -0.5); fin.rotation.z = 0;
  box(body, 1.0, 0.1, 2.2, s.trim, bx - s.boom / 2 + 1.0, by + 0.35, 0);                                  // tailplane
  if (s.wings) { for (const z of [-1, 1]) { box(body, 1.6, 0.16, 2.0, s.paint, -0.3, y0 + s.H * 0.45, z * (s.W / 2 + 1.0)); hcyl(body, 0.28, 2.0, PAL.dark, -0.2, y0 + s.H * 0.3, z * (s.W / 2 + 1.5), 0, 8); }
    hcyl(body, 0.09, 1.6, PAL.black, s.L * 0.62, y0 + 0.15, 0, 0, 6); }                                   // the chin gun
  if (s.skids) for (const z of [-1, 1]) { hcyl(body, 0.07, s.L * 0.9, PAL.dark, 0.1, 0.07, z * s.W * 0.62, 0, 6); for (const x of [-1, 1]) strut(body, [x * s.L * 0.25, 0.1, z * s.W * 0.62], [x * s.L * 0.22, y0 + 0.1, z * s.W * 0.4], 0.05, PAL.dark); }
  else for (const [x, z] of [[s.L * 0.38, 0], [-s.L * 0.22, -s.W * 0.55], [-s.L * 0.22, s.W * 0.55]]) { const w = cyl(body, 0.36, 0.36, 0.3, 10, PAL.black, x, 0.36, z); w.rotation.x = Math.PI / 2; strut(body, [x, 0.4, z], [x, y0 + 0.2, z * 0.7], 0.07, PAL.dark); }
  cyl(body, 0.16, 0.2, 0.9, 8, PAL.dark, -s.L * 0.08, top + 0.95, 0);                                     // the mast
  const r = node(g, 'rotor', -s.L * 0.08, top + 1.4, 0, true);
  cyl(r, 0.36, 0.36, 0.22, 10, PAL.dark, 0, 0, 0);
  const bl = node(r, 'blades', 0, 0, 0, true);
  for (let i = 0; i < s.blades; i++) { const b = box(bl, s.R, 0.07, 0.36, PAL.black, 0, 0, 0); b.geometry.translate(s.R / 2, 0, 0); b.rotation.y = i / s.blades * TAU; }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(s.R, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.22, depthWrite: false })); disc.name = 'disc'; disc.visible = false; r.add(disc);
  const tr = node(g, 'trotor', bx - s.boom / 2 + 0.25, by + 1.7, 0.3, true);
  for (let i = 0; i < 2; i++) { const b = box(tr, 0.12, 2.3, 0.06, PAL.black, 0, 0, 0); b.rotation.z = i * Math.PI / 2; }
  navLights(g, [[0, top + 0.2, -s.W / 2 - 0.1, 0xff3020], [0, top + 0.2, s.W / 2 + 0.1, 0x40ff60]], null, 1.3);
  navLights(g, [[bx - s.boom / 2, by + 2.6, 0, 0xffffff]], { period: 1.1, duty: 0.12 }, 1.8);
  modelDone(g);
  Object.assign(g.userData, { R: s.R, top: top + 1.4, belly: y0, half: s.W / 2 });
  g.rotation.order = 'YZX';
  return g;
}

const FLY = { spool: 4, lift: 4, rise: 14, depart: 13, arrive: 15, descend: 5, cruise: 75 };
FLY.lead = FLY.arrive + FLY.descend;      // an inbound flight starts this long before its sortie ends
const _hp = new V3(), _hq = new V3(), _hv = new V3();
const HELIS = {
  list: [], busy: new Map(), want: new Set(), cargoGeo: null,
  /* a view object per helicopter in the state */
  sync() {
    const S = GAME.S;
    for (let k = this.list.length - 1; k >= 0; k--) { const V = this.list[k]; if (!S.helis.some(h => h.id === V.id && h.type === V.type)) { this.free(V); V.g.removeFromParent(); disposeTree(V.g); V.extra.forEach(m => { m.removeFromParent(); }); this.list.splice(k, 1); } }
    for (const h of S.helis) if (!this.list.some(V => V.id === h.id)) {
      const g = buildHeli(h.type); g.visible = false; scene.add(g);
      const V = { id: h.id, type: h.type, g, ph: 'away', t: 0, rot: 0, pad: null, from: new V3(), to: new V3(), rotor: g.getObjectByName('rotor'), blades: g.getObjectByName('blades'), disc: g.getObjectByName('disc'), tr: g.getObjectByName('trotor'),
        cargo: null, figs: [], extra: [], smoke: 0, unloaded: true, kind: null, ok: true, navs: [] };
      g.traverse(o => { if (o.name === 'lights') V.navs.push(o); });
      this.list.push(V);
    }
  },
  /* the pad a helicopter calls home: { key, x, y, z, r } or null (its platform is not built, or has no pad) */
  padOf(h) {
    const P = PLATFORMS.find(p => p.i === h.i && p.j === h.j && p.stage == null); if (!P || !P.pads.length) return null;
    const k = h.slot % P.pads.length, p = P.pads[k];
    return { key: h.i + ',' + h.j + ':' + k, x: P.group.position.x + p.x, y: p.y, z: P.group.position.z + p.z, r: p.r };
  },
  claim(V, pad) { if (!pad) return false; const o = this.busy.get(pad.key); if (o != null && o !== V.id) { this.want.add(pad.key); return false; } this.busy.set(pad.key, V.id); V.pad = pad; return true; },
  free(V) { if (V.pad && this.busy.get(V.pad.key) === V.id) this.busy.delete(V.pad.key); V.pad = null; },
  /* where it leaves the screen / comes from: its own bearing, well beyond the frame */
  far(V, out) { const a = V.id * 2.399 + 0.7, D = BOUNDS.span * 0.5 + ENV.viewH * 1.35; return out.set(BOUNDS.cx + Math.cos(a) * D, FLY.cruise, BOUNDS.cz + Math.sin(a) * D); },
  face(V, dx, dz, k) { if (dx * dx + dz * dz > 1e-6) V.g.rotation.y += angleWrap(Math.atan2(-dz, dx) - V.g.rotation.y) * Math.min(1, k); },
  update(dt) {
    if (!GAME.on) return;
    if (this.list.length !== GAME.S.helis.length || this.list.some((V, k) => { const h = GAME.S.helis.find(h => h.id === V.id); return !h || h.type !== V.type; })) this.sync();
    const wanted = this.want; this.want = new Set();
    for (const V of this.list) {
      const h = GAME.S.helis.find(x => x.id === V.id), g = V.g; if (!h) continue;
      const pad = this.padOf(h), out = h.st === 'out'; V.t += dt;
      if (V.pad && pad) Object.assign(V.pad, pad);                        // the platform may have been rebuilt
      switch (V.ph) {
        case 'away':                                                      // not on screen: flying its sortie, or in the hangar
          g.visible = false;
          if (out && h.t > FLY.lead + 1) { if (h.c.time - h.t < 1.5 && this.claim(V, pad)) this.place(V, 'spool'); }
          else if (out) { if (this.claim(V, pad)) { V.kind = h.c.kind; V.ok = h.c.ok; this.far(V, V.from); V.to.set(pad.x, pad.y + FLY.rise, pad.z); V.T = Math.max(4, h.t - FLY.descend); this.cargoOn(V); this.go(V, 'inbound'); } }
          else if (this.claim(V, pad)) { this.place(V, 'parked'); V.rot = h.st === 'unload' ? 0.5 : 0; }
          break;
        case 'parked':
          if (!pad) { this.free(V); this.go(V, 'away'); break; }
          g.position.set(pad.x, pad.y, pad.z); g.rotation.z = 0;
          V.rot = Math.max(0, V.rot - dt / 9);
          this.unload(V, h, dt);
          if (out && h.c.time - h.t < h.c.time * 0.5) this.go(V, 'spool');   // just sent out (not: touched down a moment early)
          else if (h.st === 'ready' && V.rot === 0 && wanted.has(V.pad.key)) { this.free(V); this.go(V, 'away'); }   // another needs the pad: into the hangar
          break;
        case 'spool': V.rot = Math.min(1, V.rot + dt / FLY.spool); if (V.t >= FLY.spool) { V.from.copy(g.position); this.go(V, 'lift'); } break;
        case 'lift': {
          const k = smoothstep(0, 1, V.t / FLY.lift); g.position.y = V.from.y + FLY.rise * k;
          if (V.t >= FLY.lift) { V.from.copy(g.position); this.far(V, V.to); V.T = FLY.depart; this.go(V, 'depart'); }
          break; }
        case 'depart': {
          const k = Math.min(1, V.t / V.T), e = k * k; g.position.lerpVectors(V.from, V.to, e);
          this.face(V, V.to.x - V.from.x, V.to.z - V.from.z, dt * 2.2); g.rotation.z = -0.2 * Math.min(1, k * 4);
          if (k >= 1 || this.offScreen(g.position)) { this.free(V); this.go(V, 'away'); }
          break; }
        case 'inbound': {
          const k = Math.min(1, V.t / V.T), e = 1 - (1 - k) * (1 - k); g.visible = true; V.rot = 1; g.position.lerpVectors(V.from, V.to, e);
          this.face(V, V.to.x - V.from.x, V.to.z - V.from.z, dt * 6); g.rotation.z = -0.16 * (1 - k) + 0.1 * smoothstep(0.75, 1, k);   // nose down in cruise, flaring at the end
          if (!V.ok && (V.smoke -= dt) <= 0) { V.smoke = 0.12; FX.smoke.spawn(_hp.copy(g.position).setY(g.position.y + 2), { s0: 1.5, s1: 7, life: 3.5, a0: 0.45, color: 0x2a2a2a, v: _hv.set(rand(-1, 1), 1.5, rand(-1, 1)), drag: 0.3 }); }
          if (k >= 1) { V.from.copy(g.position); this.go(V, 'descend'); }
          break; }
        case 'descend': {
          const k = smoothstep(0, 1, V.t / FLY.descend); g.position.y = V.from.y - FLY.rise * k; g.rotation.z = 0.06 * (1 - k);
          if (V.t >= FLY.descend) { g.position.y = V.pad.y; this.cargoDown(V); V.unloaded = false; this.go(V, 'parked'); }
          break; }
      }
      // rotors, the lights
      V.rotor.rotation.y += V.rot * dt * 26; V.tr.rotation.x += V.rot * dt * 40;
      V.disc.visible = V.rot > 0.55; V.blades.visible = V.rot < 0.85;
      if (V.cargo && V.cargo.userData.slung) V.cargo.position.set(g.position.x, g.position.y - 6.5, g.position.z);
    }
  },
  go(V, ph) { V.ph = ph; V.t = 0; if (ph === 'away') { V.g.visible = false; V.rot = 0; } },
  place(V, ph) { const p = V.pad, g = V.g; g.visible = true; g.position.set(p.x, p.y, p.z); g.rotation.set(0, V.id * 1.3, 0); this.go(V, ph); },
  offScreen(p) { _hq.copy(p).project(camera); return Math.abs(_hq.x) > 1.25 || Math.abs(_hq.y) > 1.3; },
  /* a supply run comes home with a container slung under it; set down beside the helicopter, taken away as it unloads */
  cargoOn(V) {
    if (V.kind !== 'supply' || !V.ok || V.type === 'attack') return;
    if (!V.cargo) { const c = new THREE.Group(); container(c, 0, 0, 0, 0, kpick(BOX_COLS), V.type === 'light' ? 3.0 : 6.1); strut(c, [0, 2.6, 0], [0, 6.5, 0], 0.04, PAL.black); modelDone(c); scene.add(c); V.cargo = c; V.extra.push(c); }
    V.cargo.visible = true; V.cargo.userData.slung = true; V.cargo.scale.setScalar(1);
  },
  cargoDown(V) { if (!V.cargo || !V.cargo.visible) return; V.cargo.userData.slung = false; V.cargo.position.set(V.pad.x + V.pad.r * 0.5, V.pad.y, V.pad.z + V.pad.r * 0.45); },
  /* on the pad after a sortie: people walk off towards the pad's edge, the container is taken away */
  unload(V, h, dt) {
    if (V.unloaded || h.st === 'out') return;
    const on = h.st === 'unload', k = on ? clamp(1 - h.t / UNLOAD, 0, 1) : 1;
    if (V.cargo && V.cargo.visible) { V.cargo.scale.setScalar(1 - smoothstep(0.6, 1, k)); if (k >= 1) V.cargo.visible = false; }
    const n = V.ok && (V.kind === 'recruit' || V.kind === 'cash') ? 3 : V.ok && V.kind !== 'supply' ? 1 : 0;
    while (V.figs.length < n) { const m = new THREE.Mesh(HELIS.figGeo || (HELIS.figGeo = new THREE.BoxGeometry(0.5, 1.75, 0.4).translate(0, 0.875, 0)), M([0xe2691c, 0x2f5f8a, 0xdcae1e][V.figs.length % 3])); m.castShadow = true; scene.add(m); V.figs.push(m); V.extra.push(m); }
    V.figs.forEach((m, i) => { const u = clamp(k * 1.5 - i * 0.18, 0, 1), a = V.g.rotation.y + Math.PI / 2, d = V.g.userData.half + 0.6 + u * (V.pad.r * 0.75);
      m.visible = i < n && u > 0 && u < 1; m.position.set(V.pad.x + Math.sin(a) * d + i * 0.5, V.pad.y, V.pad.z + Math.cos(a) * d); });
    if (!on) { V.unloaded = true; V.figs.forEach(m => { m.visible = false; }); if (V.cargo) V.cargo.visible = false; }
  }
};
