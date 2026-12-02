'use strict';
/* ===== Modules: what stands on a platform's main deck =====
   MODULES[key] = { name, build(g, deck, lvl, o) }: build fills the main deck (x, z in −20..20, the deck at Y) for
   level 1–3 from the kit (platform.js). A new module is an entry here; a level differs in what it puts down, never in
   code of its own elsewhere. buildPlatform(key, lvl) → a platform: { group, key, lvl, legs, flares, pads, cranes,
   radars, dishes, turrets }. The pier of the dock goes out over the +z edge. */
const Y = MAIN_Y, H = DECK_HALF;
const MODULES = {
  /* command: accommodation with the helideck over its corner, the mast; with o.well the base's first small well */
  command: { name: 'Command', build(g, d, lvl, o) {
    const floors = 2 + lvl, qx = -10.5, qz = -10, qw = 17, qd = 15, qh = floors * 3.5;
    const roof = block(node(g, 'quarters'), qx, Y, qz, qw, qh, qd, floors);
    roofPlant(d, qx + qw / 2 - 2.4, roof, qz + qd / 2 - 2);
    railing(d, [[qx - qw / 2, qz + qd / 2], [qx + qw / 2, qz + qd / 2], [qx + qw / 2, qz - qd / 2]], roof, PAL.white);
    const hx = -19, hz = -19, hy = roof + 2.9;
    helideck(node(g, 'helideck'), hx, hy, hz, 10.5, [[qx - 6, roof, qz - 5], [qx + 2, roof, qz - 5], [qx - 6, roof, qz + 3], [-H, Y - 1, -H + 6], [-H + 6, Y - 1, -H]]);
    stairs(d, qx + 1.5, roof, qz + 2, hy - 0.4, qz - 3, 1.2);
    mast(g, node(g, 'mast'), qx + 5.5, roof, qz + 4.5, 9 + lvl * 4);
    if (lvl >= 2) radome(d, qx - 4.5, roof, qz + 4.5, 2.1);
    if (lvl >= 3) { tower(d, qx + 5.5, roof, qz - 4, 4, 5.5); radome(d, qx - 0.5, roof, qz + 5, 1.5); }
    flood(qx + qw / 2, roof - 1, qz + qd / 2); flood(qx - qw / 2, roof - 1, qz + qd / 2);
    for (let i = 0; i < 2; i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
    if (o.well !== false) {
      derrick(node(g, 'derrick'), 9.5, Y, -9, 7 + lvl * 0.5, 22 + lvl * 2);
      flareBoom(node(g, 'flare'), H - 1, Y - 1.2, -H + 1, 1, -1, 32, 0.9);
      for (let i = 0; i < 3; i++) hcyl(d, 0.2, 13, i === 1 ? PAL.yellow : PAL.pipe, 16.8 + i * 0.55, Y + 0.5, -10, 2, 6);
    } else { vessel(d, 9, Y, -11, 1.6, 8, PAL.white, 0); stackYard(d, 11, Y, -5, 2, 1, 2); }
    crane(g, 14.5, Y, 14.5, 22 + lvl);
    container(d, 2.5, Y, 15, 0, 0x2f5f8a); container(d, 2.5, Y + 2.6, 15, 0, 0xa8482e); container(d, 2.6, Y, 11.6, 0.04, 0x4c7a4a);
    container(d, -5.5, Y, 16.5, Math.PI / 2, 0xc9c4b4, 3.0); container(d, 7.5, Y, 7.2, Math.PI / 2, 0x8a8f96, 3.0);
    vessel(d, -14, Y, 9.5, 1.7, 7.5, PAL.white); vessel(d, -9.6, Y, 9.5, 1.7, 7.5, PAL.white);
    tankV(d, -15, Y, 16, 2.1, 5, PAL.pipe);
    box(d, 6, 3.4, 4.5, PAL.green, 13, Y + 1.7, 3.5); box(d, 2, 1.2, 2, PAL.steel, 12, Y + 4.0, 3.5); cyl(d, 0.45, 0.45, 5, 8, PAL.dark, 15, Y + 5.9, 4.8);
    for (const [x1, z1, x2, z2] of [[-1, 3, 19, 3], [-1, 3, -1, 19], [4, -19, 4, 2]]) deckLine(d, x1, z1, x2, z2, 0.25, 0xd8b020, Y + 0.02);
  } },

  /* drilling rig: the derrick(s), mud tanks, pipe deck, the flare */
  rig: { name: 'Drilling rig', build(g, d, lvl) {
    const hgt = [0, 30, 38, 40][lvl];
    if (lvl < 3) derrick(node(g, 'derrick'), -3, Y, -5, 8 + lvl * 0.5, hgt);
    else { derrick(node(g, 'derrick'), -10, Y, -7, 9, hgt); derrick(node(g, 'derrick2'), 6, Y, -7, 8.5, 34); }
    flareBoom(node(g, 'flare'), H - 1, Y - 1.2, H - 1, 1, 1, 30 + lvl * 4, 0.9 + lvl * 0.25);
    for (let i = 0; i < 2 + lvl; i++) tankV(d, -15.5 + i * 5.2, Y, 14.5, 2.2, 4.2 + (i % 2), i % 2 ? PAL.pipe : PAL.white);   // mud tanks
    box(d, 9, 3.6, 5, PAL.green, 9, Y + 1.8, 9); box(d, 3, 1.4, 3, PAL.steel, 7, Y + 4.3, 9); stack(d, 12.5, Y + 3.6, 9, 0.4, 5, 0);   // shaker house, engines
    for (let k = 0; k < lvl; k++) for (let i = 0; i < 9; i++) hcyl(d, 0.13, 12, PAL.rust, 12 + k * 0.1, Y + 0.25 + k * 0.5 + (i % 2) * 0.1, -16.5 + i * 0.33 + k * 3.6, 0, 6);   // pipe deck
    if (lvl >= 2) { crane(g, -15.5, Y, 4, 20 + lvl * 2); vessel(d, 3.5, Y, 15.5, 1.4, 7, PAL.pipe, 0); }
    if (lvl >= 3) { box(d, 6, 3, 5, PAL.white, 15, Y + 1.5, -1); stackYard(d, 14, Y, 3.6, 1, 1, 2); }
    for (let i = 0; i < 3; i++) hcyl(d, 0.2, 9, i === 1 ? PAL.yellow : PAL.pipe, 14.5 + i * 0.5, Y + 0.5, 15, 2, 6);
    deckLine(d, -19, 10.5, 19, 10.5, 0.25, 0xd8b020, Y + 0.02);
  } },

  /* refinery: columns, a heater with its stack, coolers, pipe racks */
  refinery: { name: 'Refinery', build(g, d, lvl) {
    const cols = [[-13, -12, 1.5, 19], [-7, -13, 1.2, 23], [-13, -4, 1.3, 26], [-6.5, -5.5, 1.7, 30], [-13.5, 4, 1.4, 34], [-6.5, 3, 1.1, 27]];
    for (let i = 0; i < lvl * 2; i++) { const c = cols[i]; column(d, c[0], Y, c[1], c[2], c[3], i % 3 === 1 ? PAL.white : PAL.pipe); }
    for (let i = 0; i < 5; i++) hcyl(d, 0.24, 34, [PAL.pipe, PAL.yellow, PAL.pipe, PAL.rust, PAL.white][i], 0, Y + 5.2 + (i % 2) * 0.6, 9.4 + i * 0.6, 0, 6);   // the rack
    for (let x = -15; x <= 15; x += 7.5) { box(d, 0.4, 5.2, 0.4, PAL.steel, x, Y + 2.6, 9); box(d, 0.4, 5.2, 0.4, PAL.steel, x, Y + 2.6, 12.4); box(d, 0.4, 0.4, 3.8, PAL.steel, x, Y + 5.0, 10.7); }
    box(d, 8, 6, 6, PAL.steel, 8, Y + 3, -11); box(d, 8.4, 0.4, 6.4, PAL.dark, 8, Y + 6.2, -11); stack(d, 10, Y + 6.4, -11, 0.8, 9 + lvl * 3, 0);   // the heater
    vessel(d, 2, Y, 16.5, 1.5, 9, PAL.white, 0); vessel(d, 13, Y, 16.5, 1.3, 7, PAL.pipe, 0);
    if (lvl >= 2) { vessel(d, 14, Y, -2, 1.8, 9, PAL.white); box(d, 9, 2.2, 5, PAL.steel, 4.5, Y + 3.6, 1);   // fin-fan coolers on legs
      for (const [sx, sz] of LAT_C) box(d, 0.35, 2.6, 0.35, PAL.dark, 4.5 + sx * 4, Y + 1.3, 1 + sz * 2.2);
      for (let i = 0; i < 3; i++) cyl(d, 1.2, 1.2, 0.3, 12, PAL.dark, 1.7 + i * 2.8, Y + 4.85, 1); }
    if (lvl >= 3) { stack(d, 16.5, Y, -16.5, 0.5, 30, 0.75); box(d, 6, 4, 5, PAL.green, 15.5, Y + 2, 5.5); sphereTank(d, 2.5, Y, -14.5, 2.6); }
    flood(8, Y + 7, -7.6); flood(0, Y + 6.4, 13);
  } },

  /* storage: tanks for oil and fuel, a yard of containers for materials */
  storage: { name: 'Storage', build(g, d, lvl) {
    if (lvl === 1) { tankV(d, -9.5, Y, -8, 6.5, 9); tankV(d, 6, Y, -9.5, 5.2, 8, PAL.pipe); stackYard(d, -9, Y, 12, 2, 2, 2); }
    else {
      const r = lvl === 2 ? 6.3 : 6.6, hh = lvl === 2 ? 11 : 16;
      for (const [sx, sz] of LAT_C) tankV(d, sx * 10.4, Y, sz * 10.4 - (sz > 0 ? 3 : 0) * (lvl === 2), r - (sz > 0 && lvl === 2 ? 1.6 : 0), hh - (sx > 0 ? 1.5 : 0), sx * sz > 0 ? PAL.white : PAL.pipe);
      if (lvl === 2) stackYard(d, 0, Y, 16.4, 4, 1, 2); else sphereTank(d, 0, Y, 0, 3.4);
      for (const s of [-1, 1]) hcyl(d, 0.25, 20, PAL.yellow, s * 0.5, Y + 0.5, 0, s > 0 ? 0 : 2, 6);
    }
    box(d, 4, 2.8, 3, PAL.green, 16, Y + 1.4, lvl === 1 ? 4 : 0); flood(16, Y + 4, lvl === 1 ? 6 : 2);   // pump house
    if (lvl === 1) { crane(g, 14.5, Y, 14.5, 20); for (let i = 0; i < 3; i++) hcyl(d, 0.2, 16, i === 1 ? PAL.yellow : PAL.pipe, 3, Y + 0.5, 1.5 + i * 0.55, 0, 6); }
  } },

  /* helipad: a pad on the deck or a raised helideck, the hangar, fuel, a control cab */
  helipad: { name: 'Helipad', build(g, d, lvl) {
    if (lvl === 1) padMarks(d, -7.5, Y + 0.03, -7.5, 10.5, false);
    else helideck(node(g, 'helideck'), -9, Y + 7.5, -9, 11, [[-16, Y, -16], [-2, Y, -16], [-16, Y, -2], [-2, Y, -2]]);
    if (lvl >= 2) stairs(d, -4, Y, 6.5, Y + 7.1, 0.5, 1.3);
    if (lvl === 3) padMarks(d, 9.5, Y + 0.03, -10, 8.6, false);
    const hw = 9 + lvl * 3, hd = 8 + lvl * 2;
    hangar(d, H - hw / 2 - 1.5, Y, H - hd / 2 - 1.5 - (lvl === 3 ? 0 : 0), hw, hd, 5 + lvl * 0.6);
    deckLine(d, H - hw / 2 - 1.5, H - hd - 1.5, H - hw / 2 - 1.5, lvl === 1 ? -2 : 4, 0.3, 0xd8b020, Y + 0.02);
    tankV(d, -15.5, Y, 15, 2.0, 4.5, PAL.white); if (lvl >= 2) tankV(d, -10.5, Y, 15.5, 2.0, 4.5, PAL.white);   // fuel
    box(d, 3, 2.2, 2.4, PAL.red, -15.5, Y + 1.1, 9.5);                                                            // fire station
    windsock(d, lvl === 1 ? 4.5 : 3.5, lvl === 1 ? Y : Y + 0, lvl === 1 ? -17.5 : 7.5);
    if (lvl >= 2) tower(d, -4, Y, 15, 5 + lvl * 2, 5);
  } },

  /* quarters: accommodation blocks, lifeboats, a recreation deck on the roof */
  quarters: { name: 'Quarters', build(g, d, lvl) {
    const q = node(g, 'quarters'), fl = 2 + lvl;
    const r1 = block(q, -7, Y, -9.5, 23, fl * 3.4, 13, fl); roofPlant(d, 1.5, r1, -6);
    let top = r1;
    if (lvl >= 2) { const r2 = block(q, 11, Y, 6, 13, (fl + 1) * 3.4, 22, fl + 1); roofPlant(d, 13.5, r2, 14); top = r2; }
    if (lvl >= 3) { block(q, -12.5, Y, 9, 12, (fl - 1) * 3.4, 15, fl - 1); crossWalk(d, -6.5, 4.5, 6.5, Y + 7); }
    // the roof: a court behind a windbreak
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 5).rotateX(-Math.PI / 2), markMat(PAL.teal)); m.position.set(-11, r1 + 0.02, -9.5); m.receiveShadow = true; d.add(m);
    for (const s of [-1, 1]) deckLine(d, -15, -9.5 + s * 2.5, -7, -9.5 + s * 2.5, 0.15, 0xe8e8e0, r1 + 0.04); deckLine(d, -11, -12, -11, -7, 0.15, 0xe8e8e0, r1 + 0.04);
    railing(d, rect(-7, -9.5, 23, 13), r1, PAL.white);
    for (let i = 0; i < lvl + 1; i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
    mast(g, node(g, 'mast'), lvl >= 2 ? 15 : 0, top, lvl >= 2 ? 0 : -13, 7);
    if (lvl === 1) { stackYard(d, 10, Y, 10, 2, 2, 1); tankV(d, -14, Y, 12, 2.2, 5, PAL.pipe); }
    flood(-7, r1 - 1, -2.6); flood(4, Y + 6, 6);
  } },

  /* workshop: sheds, a gantry over the yard, cranes */
  workshop: { name: 'Workshop', build(g, d, lvl) {
    shed(d, -8, Y, -11, 13 + lvl * 3, 11 + lvl, 6.5 + lvl * 0.5, PAL.sand);
    if (lvl >= 3) shed(d, 11, Y, -12, 13, 11, 6, PAL.pipe);
    crane(g, 15, Y, 15, 18 + lvl * 5, PAL.yellow);
    if (lvl >= 2) { gantry(d, -7, Y, 9.5, 17, 15, 8 + lvl); deckLine(d, -15.5, 2, -15.5, 17, 0.3, 0xd8b020, Y + 0.02); deckLine(d, 1.5, 2, 1.5, 17, 0.3, 0xd8b020, Y + 0.02); }
    for (let i = 0; i < 2 + lvl * 2; i++) box(d, 6 + (i % 3), 0.35, 1.2, i % 2 ? PAL.rust : PAL.steel, -8 + (i % 2) * 1.2, Y + 0.2 + Math.floor(i / 2) * 0.4, 6 + (i % 2) * 5.5);   // steel stock
    for (let i = 0; i < 5; i++) hcyl(d, 0.3, 9, PAL.rust, -10, Y + 0.35 + (i > 2 ? 0.55 : 0), 13.5 + (i % 3) * 0.65 + (i > 2 ? 0.33 : 0), 0, 8);
    stackYard(d, 8, Y, lvl >= 3 ? 3 : -1, 2, 1, lvl);
    box(d, 3, 2.4, 2.4, PAL.blue, 15, Y + 1.2, lvl >= 3 ? -2 : -14); cyl(d, 0.9, 0.9, 2.0, 10, PAL.red, 12, Y + 1.0, 8.5); cyl(d, 0.9, 0.9, 2.0, 10, PAL.yellow, 14.3, Y + 1.0, 8.5);
    flood(-8, Y + 9, 3);
  } },

  /* comms: the tall mast, radomes, a steerable dish */
  comms: { name: 'Comms', build(g, d, lvl) {
    const r = block(node(g, 'hut'), -8, Y, -10, 12 + lvl * 2, 4 + lvl * 1.2, 10, lvl > 1 ? 2 : 1);
    mast(g, node(g, 'mast'), 9, Y, -9, 10 + lvl * 12);
    for (const [sx, sz] of LAT_C) strut(d, [9 + sx * 1.2, Y + (10 + lvl * 12) * 0.6, -9 + sz * 1.2], [9 + sx * 9, Y, -9 + sz * 9], 0.05, PAL.black);   // guys
    if (lvl >= 2) radome(d, -9.5, r, -10, 3.0);
    if (lvl >= 3) radome(d, -15, Y, 4, 3.6);
    dishBig(g, lvl === 1 ? -8 : 8, Y, 11, 2 + lvl * 1.1);
    for (let i = 0; i < lvl; i++) { box(d, 2.6, 2.6, 6, PAL.white, -3 + i * 3.6 - (lvl === 3 ? 4 : 0), Y + 1.3, 15); }   // equipment shelters
    box(d, 4, 2.2, 3, PAL.green, 15.5, Y + 1.1, 2); stack(d, 17, Y + 2.2, 2, 0.3, 3, 0);                                 // generator
    for (let i = 0; i < 2; i++) hcyl(d, 0.15, 17, PAL.dark, 0.5, Y + 0.3, -9.4 + i * 0.5, 0, 6);                          // cable tray
    flood(-8, r - 0.5, -4.6);
  } },

  /* medbay: a clinic under a green cross, a medevac pad from level 2 */
  medbay: { name: 'Medbay', build(g, d, lvl) {
    const w = 15 + lvl * 3, r = block(node(g, 'clinic'), -H + w / 2 + 2, Y, -9.5, w, 3.6 * (lvl + 1), 12, lvl + 1);
    crossMark(d, -H + w / 2 + 2, r + 0.03, -9.5, 3.2, 0x39b070);
    roofPlant(d, -H + w - 0.5, r, -5.6);
    if (lvl >= 3) { const r2 = block(node(g, 'ward'), -12, Y, 9, 13, 7.2, 13, 2); crossMark(d, -12, r2 + 0.03, 9, 2.6, 0x39b070); box(d, 4, 3, 3, PAL.white, -12, Y + 5.6, 0.9); }
    if (lvl >= 2) { padMarks(d, 9.5, Y + 0.03, 8.5, 8.4, false); windsock(d, 17.5, Y, -3); }
    else { stackYard(d, 9, Y, 11, 1, 2, 1); tankV(d, 14, Y, 2, 1.8, 4, PAL.white); }
    box(d, 5.4, 2.4, 2.4, PAL.white, 13, Y + 1.2, -15.5); crossMark(d, 13, Y + 2.43, -15.5, 0.9, 0x39b070);   // a container clinic
    cyl(d, 1.0, 1.0, 3.2, 10, PAL.white, 16, Y + 1.6, -11); cyl(d, 1.0, 1.0, 3.2, 10, 0x39b070, 16, Y + 1.6, -8.4);   // oxygen
    for (let i = 0; i < Math.min(2, lvl); i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
    flood(-H + w / 2 + 2, r - 0.6, -3.2);
  } },

  /* defence: gun mounts on sponsons, launchers, a radar tower */
  defence: { name: 'Defence', build(g, d, lvl) {
    const spots = [[-14, -14], [14, 14], [14, -14]];
    for (let i = 0; i < lvl; i++) { const [x, z] = spots[i]; box(d, 9, 1.6, 9, PAL.steel, x, Y + 0.8, z); railing(d, rect(x, z, 9, 9), Y + 1.6); turret(g, x, Y + 1.6, z); }
    const th = 8 + lvl * 5; lattice(d, [-13, Y, 13], [-13, Y + th, 13], 3.2, 1.6, PAL.steel, Math.round(th / 3.2), 0.12);
    box(d, 3.4, 0.3, 3.4, PAL.dark, -13, Y + th, 13); radar(g, -13, Y + th + 0.5, 13, 3 + lvl * 1.2); redLight(-13, Y + th + 2.2, 13);
    box(d, 9, 3.2, 7, PAL.olive, 0, Y + 1.6, 0); box(d, 9.4, 0.4, 7.4, PAL.dark, 0, Y + 3.4, 0); box(d, 3, 1.1, 0.14, WIN_LIT, -1.5, Y + 2.1, 3.56);   // the bunker
    if (lvl >= 2) { launcher(d, 13, Y, -3 - (lvl === 3 ? -6 : 9), -0.8); radome(d, 1.5, Y + 3.6, 0, 1.6); }
    if (lvl >= 3) { launcher(d, -3, Y, -15, -2.2); box(d, 6, 2.6, 4, PAL.olive, 3, Y + 1.3, 15); }
    for (let i = 0; i < 2 + lvl; i++) box(d, 1.6, 1.2, 1.2, PAL.olive, -5.5 + i * 2, Y + 0.6, 6.5);              // ammunition
    for (const [x, z] of [[-19, 0], [0, 19], [19, 0], [0, -19]]) box(d, x ? 0.6 : 7, 1.5, x ? 7 : 0.6, PAL.sand, x, Y + 0.75, z);   // blast walls
  } },

  /* dock: the boat landing off the +z edge, a crane over it, cargo, boats alongside */
  dock: { name: 'Dock', build(g, d, lvl) {
    const w = 16 + lvl * 8, dd = 9 + lvl * 2;
    pier(node(g, 'pier'), w, dd);
    crane(g, 10, Y, 15.5, 20 + lvl * 4, PAL.yellow);
    if (lvl >= 3) crane(g, -13, Y, 15.5, 22, PAL.orange);
    shed(d, -9, Y, -11, 14 + lvl * 2, 11, 6, PAL.pipe);
    stackYard(d, 9.5, Y, -10, 2, 1 + lvl, 1 + lvl);
    stackYard(d, -5, Y, 5.5, 2, lvl, 2);
    boat(node(g, 'boats'), -w / 2 + 12, H - 3 + dd + 5.5, 22, 0);
    if (lvl >= 2) boat(node(g, 'boats'), w / 2 + 6.5, H + 4, 16, Math.PI / 2);
    deckLine(d, -19, 12, 19, 12, 0.25, 0xd8b020, Y + 0.02);
  } }
};
const MODULE_KEYS = Object.keys(MODULES);
/* a covered walkway between two blocks at height y */
function crossWalk(p, x, z0, z1, y) { box(p, 2.4, 2.6, Math.abs(z1 - z0), PAL.white, x, y + 1.3, (z0 + z1) / 2); box(p, 2.5, 1.0, Math.abs(z1 - z0) - 0.6, WIN_LIT, x, y + 1.5, (z0 + z1) / 2); }

/* A platform with a module of a level on it. Its dynamic nodes are found by name; its lights are its own
   (disposePlatform takes them out of NAV_MATS again). */
function buildPlatform(key, lvl, o) {
  const g = new THREE.Group(), nav0 = NAV_MATS.length;
  KIT.root = g; KIT.flood = []; KIT.red = []; KIT.green = []; KIT.flares = []; KIT.pads = [];
  const deck = platformBase(g);
  MODULES[key].build(g, deck, lvl, o || {});
  navLights(g, KIT.flood, null, 3.0);
  if (KIT.green.length) navLights(g, KIT.green, null, 1.3);
  if (KIT.red.length) navLights(g, KIT.red, { period: 1.6, duty: 0.5, phase: Math.random() }, 2.6, { day: true });
  navLights(g, g.userData.legs.map(l => [l[0], 9, l[1], 0xfff0d0]), { period: 4, duty: 0.12, phase: Math.random() }, 2.0);
  modelDone(g);
  const P = { group: g, key, lvl, legs: g.userData.legs, flares: KIT.flares, pads: KIT.pads, cranes: [], radars: [], dishes: [], turrets: [], ships: [], gates: [0, 1, 2, 3].map(k => g.getObjectByName('gate' + k)), navMats: NAV_MATS.slice(nav0) };
  g.traverse(n => {
    if (n.name === 'crane') P.cranes.push({ node: n, yaw: n.rotation.y, tgt: n.rotation.y, wait: rand(2, 15) });
    else if (n.name === 'radar') P.radars.push(n);
    else if (n.name === 'ship') P.ships.push({ node: n, yaw: n.rotation.y });
    else if (n.name === 'dish') P.dishes.push({ node: n, yaw: n.rotation.y, tgt: n.rotation.y, wait: rand(5, 30) });
    else if (n.name === 'turret') P.turrets.push({ node: n, gun: n.getObjectByName('gun'), yaw: n.rotation.y, tgt: n.rotation.y, wait: rand(3, 12) });
  });
  return P;
}
function disposePlatform(P) {
  for (const m of P.navMats) { const i = NAV_MATS.indexOf(m); if (i >= 0) NAV_MATS.splice(i, 1); m.dispose(); }
  P.group.removeFromParent(); disposeTree(P.group);
}
