'use strict';
/* ===== Modules: what stands on a platform's main deck =====
   MODULES[key] = { name, build(g, deck, lvl, o) }: build fills the main deck (x, z in −20..20, the deck at Y) for
   level 1–3 from the kit (platform.js). A new module is an entry here; a level differs in what it puts down, never in
   code of its own elsewhere. buildPlatform(key, lvl, o) → a platform: { group, key, lvl, legs, flares, pads, cranes,
   radars, dishes, turrets, ships, gates, stage, stages, deck }. The pier of the dock goes out over the +z edge.
   **The walkways stay clear**: nothing stands on the deck within AISLE / 2 (2 m) of the x or the z axis — people
   cross a platform from any gate to any other. What has to cross a walkway goes overhead (a pipe rack, a covered
   bridge between two blocks, a raised helideck). tests/modules.spec.js checks it with rays.
   **Building stages**: each thing that goes up as one step is wrapped in stg(() => { … }), in building order — big
   structures first, yard and small things last. A platform under construction is the same build stopped after stage
   k (o.upto), the stage in work wrapped in scaffolding; so what is shared between stages is declared outside them. */
const Y = MAIN_Y,
  H = DECK_HALF;
const MODULES = {
  /* command: accommodation with the helideck over its corner, the mast; with o.well the base's first small well */
  command: {
    name: 'Command',
    build(g, d, lvl, o) {
      const floors = 2 + lvl,
        qx = -11,
        qz = -10.5,
        qw = 16,
        qd = 14,
        qh = floors * 3.5,
        roof = Y + qh + 0.35,
        hy = roof + 2.9;
      stg(() => {
        block(node(g, 'quarters'), qx, Y, qz, qw, qh, qd, floors);
        roofPlant(d, qx + qw / 2 - 2.4, roof, qz + qd / 2 - 2);
        railing(
          d,
          [
            [qx - qw / 2, qz + qd / 2],
            [qx + qw / 2, qz + qd / 2],
            [qx + qw / 2, qz - qd / 2]
          ],
          roof,
          PAL.white
        );
        flood(qx + qw / 2, roof - 1, qz + qd / 2);
        flood(qx - qw / 2, roof - 1, qz + qd / 2);
      });
      stg(() => {
        helideck(node(g, 'helideck'), -19, hy, -19, 10.5, [
          [qx - 6, roof, qz - 5],
          [qx + 2, roof, qz - 5],
          [qx - 6, roof, qz + 3],
          [-H, Y - 1, -H + 6],
          [-H + 6, Y - 1, -H]
        ]);
        stairs(d, qx + 1.5, roof, qz + 2, hy - 0.4, qz - 3, 1.2);
      }, true);
      if (o.well !== false) {
        stg(() => derrick(node(g, 'derrick'), 11, Y, -10, 7 + lvl * 0.5, 22 + lvl * 2));
        stg(() => {
          flareBoom(node(g, 'flare'), H - 1, Y - 1.2, -H + 1, 1, -1, 32, 0.9);
          pipeRun(
            d,
            [
              [11, Y + 4.4, -14.6],
              [11, Y + 4.4, -17.6],
              [17.4, Y + 1.6, -17.6],
              [18.2, Y + 0.6, -18.2]
            ],
            0.2,
            PAL.yellow
          ); // gas to the flare
        }, true);
      } else
        stg(() => {
          vessel(d, 10, Y, -12, 1.6, 8, PAL.white, 0);
          stackYard(d, 11, Y, -6, 2, 1, 2);
        });
      stg(() => {
        mast(g, node(g, 'mast'), qx + 5.5, roof, qz + 4.5, 9 + lvl * 4);
        if (lvl >= 2) radome(d, qx - 4.5, roof, qz + 4.5, 2.1);
        if (lvl >= 3) {
          tower(d, qx + 5.5, roof, qz - 4, 4, 5.5);
          radome(d, qx - 0.5, roof, qz + 5, 1.5);
        }
      });
      stg(() => crane(g, 14.5, Y, 14.5, 22 + lvl), true);
      stg(() => cargoDeck(d, o.well !== false ? 6.5 : 8.5), true); // where a slung load is set down when the base has no store
      stg(() => gunTub(g, d, 10.5), true); // the base's first gun: a new base is not defenceless (its patrol boat: GUARDS)
      stg(() => {
        for (let i = 0; i < 2; i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
        container(d, 6.5, Y, 15, 0, 0x2f5f8a);
        container(d, 6.5, Y + 2.6, 15, 0, 0xa8482e);
        container(d, 6.6, Y, 11.6, 0.04, 0x4c7a4a);
        container(d, -5.5, Y, 16.5, Math.PI / 2, 0xc9c4b4, 3.0);
        container(d, 5, Y, 6.5, Math.PI / 2, 0x8a8f96, 3.0);
        vessel(d, -14, Y, 10, 1.7, 7.5, PAL.white);
        vessel(d, -9.6, Y, 10, 1.7, 7.5, PAL.white);
        tankV(d, -15, Y, 17, 2.1, 5, PAL.pipe);
        box(d, 6, 3.4, 4.5, PAL.green, 13.5, Y + 1.7, 5.5);
        box(d, 2, 1.2, 2, PAL.steel, 12.5, Y + 4.0, 5.5);
        cyl(d, 0.45, 0.45, 5, 8, PAL.dark, 15.5, Y + 5.9, 6.8);
      });
    }
  },

  /* drilling rig: the derrick(s), mud tanks, the shaker house, pipe on the rack, the flare */
  rig: {
    name: 'Drilling rig',
    build(g, d, lvl) {
      const hgt = [0, 30, 38, 40][lvl];
      stg(() => derrick(node(g, 'derrick'), -9.5, Y, -9.5, 8 + lvl * 0.5, hgt));
      if (lvl >= 3) stg(() => derrick(node(g, 'derrick2'), 9.5, Y, -8.5, 8.5, 34, 1));
      stg(() => {
        box(d, 9, 3.6, 5, PAL.green, 9.5, Y + 1.8, 7);
        box(d, 3, 1.4, 3, PAL.steel, 7.5, Y + 4.3, 7);
        stack(d, 13, Y + 3.6, 7, 0.4, 5, 0); // shaker house, engines
        pipeRun(
          d,
          [
            [-9.5, Y + 4.4, -4.6],
            [-9.5, Y + 5.6, 4.5],
            [5.2, Y + 5.6, 4.5],
            [5.2, Y + 3.2, 6.2]
          ],
          0.24,
          PAL.pipe
        );
      }); // the mud return, over the walkways
      stg(() => {
        const tx = [-15.5, -10.3, -5.1, 5.1, 10.3];
        for (let i = 0; i < 2 + lvl; i++) tankV(d, tx[i], Y, 15, 2.2, 4.2 + (i % 2), i % 2 ? PAL.pipe : PAL.white);
      }); // mud tanks
      stg(() => {
        flareBoom(node(g, 'flare'), H - 1, Y - 1.2, H - 1, 1, 1, 30 + lvl * 4, 0.9 + lvl * 0.25);
        pipeRun(
          d,
          [
            [14, Y + 2.4, 9.5],
            [14, Y + 2.4, 12.2],
            [16.5, Y + 2.4, 12.2],
            [17.2, Y + 0.6, 17.2]
          ],
          0.2,
          PAL.yellow
        );
      }, true); // gas to the flare
      if (lvl >= 2) stg(() => crane(g, -15.5, Y, 5.5, 20 + lvl * 2), true);
      stg(() => {
        for (let k = 0; k < lvl; k++)
          for (let i = 0; i < 7; i++)
            hcyl(d, 0.13, 10, PAL.rust, 13, Y + 0.25 + k * 0.34, -18.2 + i * 0.3 + (k % 2) * 0.15, 0, 6); // pipe deck
        if (lvl < 3) stackYard(d, 9.5, Y, -6, 2, 1, lvl);
        else box(d, 6, 3, 5, PAL.white, -8, Y + 1.5, 6.5);
      });
    }
  },

  /* refinery: columns, a heater with its stack, coolers, vessels; every line runs from a column over the rack to
     what it feeds and goes down into it */
  refinery: {
    name: 'Refinery',
    build(g, d, lvl) {
      const cols = [
          [-13, -13, 1.5, 19],
          [-7, -14, 1.2, 23],
          [-13.5, -6, 1.3, 26],
          [-6.5, -6.5, 1.7, 30],
          [-14, 5.2, 1.4, 34],
          [-7, 5.6, 1.1, 27]
        ],
        n = lvl * 2;
      const yR = Y + 5.4,
        zL = i => 11 + i * 0.5; // the rack: its level, a lane per line
      for (let i = 0; i < n; i += 2)
        stg(() => {
          for (const c of [cols[i], cols[i + 1]])
            column(d, c[0], Y, c[1], c[2], c[3], cols.indexOf(c) % 3 === 1 ? PAL.white : PAL.pipe);
        });
      stg(() => {
        box(d, 8, 6, 6, PAL.steel, 8, Y + 3, -11);
        box(d, 8.4, 0.4, 6.4, PAL.dark, 8, Y + 6.2, -11);
        stack(d, 10, Y + 6.4, -11, 0.8, 9 + lvl * 3, 0);
        node(g, 'chimney', 10, Y + 6.9 + 9 + lvl * 3, -11, true);
        flood(8, Y + 7, -7.6);
      }); // the heater; its stack smokes (main.js)
      stg(() => {
        vessel(d, 8, Y, 17, 1.5, 9, PAL.white, 0);
        if (lvl >= 2) {
          vessel(d, -10, Y, 17, 1.4, 8, PAL.pipe, 0);
          vessel(d, 15.8, Y, -11, 1.6, 8, PAL.white);
          box(d, 9, 2.2, 5, PAL.steel, 9, Y + 3.6, 5.5); // fin-fan coolers on legs
          for (const [sx, sz] of LAT_C) box(d, 0.35, 2.6, 0.35, PAL.dark, 9 + sx * 4, Y + 1.3, 5.5 + sz * 2.2);
          for (let i = 0; i < 3; i++) cyl(d, 1.2, 1.2, 0.3, 12, PAL.dark, 6.2 + i * 2.8, Y + 4.85, 5.5);
        }
        if (lvl >= 3) {
          box(d, 5, 4, 5, PAL.green, 16.5, Y + 2, 6);
          sphereTank(d, 4.9, Y, -5.3, 2.6);
        }
      });
      if (lvl >= 3) stg(() => stack(d, -17, Y, 17, 0.5, 30, 0.75), true);
      // the rack and the lines: where each column's line ends — [the point over it, then the way down]
      stg(() => {
        for (const x of [-15, -9, -3, 3, 9, 15]) {
          box(d, 0.4, 5.1, 0.4, PAL.steel, x, Y + 2.55, 10.4);
          box(d, 0.4, 5.1, 0.4, PAL.steel, x, Y + 2.55, 14.1);
          box(d, 0.4, 0.4, 4.1, PAL.steel, x, Y + 5.0, 12.25);
        }
        const ends = [
          [
            [6, yR, 17],
            [6, Y + 3.4, 17]
          ], // 0 → the vessel south of the rack
          [
            [8, yR, -7.9],
            [8, Y + 4.6, -7.9]
          ], // 1 → the heater's wall
          [
            [-12, yR, 17],
            [-12, Y + 3.2, 17]
          ], // 2 → the second vessel
          [
            [7, yR, 7.2],
            [7, Y + 4.9, 7.2]
          ], // 3 → the coolers
          [
            [4.9, yR, -2.6],
            [4.9, Y + 7.4, -5.3]
          ], // 4 → the sphere
          [
            [15.8, yR, -6.5],
            [15.8, Y + 3.8, -8.5]
          ] // 5 → the vessel by the heater
        ];
        for (let i = 0; i < n; i++) {
          const c = cols[i],
            e = ends[i],
            xo = (i % 2 ? -3.6 : -11) + (i >> 1) * 0.6,
            yS = Y + c[3] * 0.5,
            z = zL(i);
          pipeRun(
            d,
            [[c[0] + c[2], yS, c[1]], [xo, yS, c[1]], [xo, yR, c[1]], [xo, yR, z], [e[0][0], yR, z], e[0], e[1]],
            0.2,
            [PAL.pipe, PAL.yellow, PAL.white, PAL.rust, PAL.pipe, PAL.yellow][i]
          );
        }
        // two headers the length of the rack, down through the deck at both ends (to the cellar deck's plant)
        for (const z of [10.4, 14.1])
          pipeRun(
            d,
            [
              [-16.5, Y + 0.1, z],
              [-16.5, yR + 0.5, z],
              [16.5, yR + 0.5, z],
              [16.5, Y + 0.1, z]
            ],
            0.26,
            PAL.pipe
          );
        pipeRun(
          d,
          [
            [11, Y + 4.6, -8],
            [11, yR, -8],
            [11, yR, 3],
            [11, Y + 4.9, 4]
          ],
          0.2,
          PAL.rust
        ); // heater → coolers / the vessel
        flood(0, Y + 6.4, 12.2);
        flood(-10, Y + 6.4, 12.2);
      });
    }
  },

  /* storage: tanks for oil and fuel, a yard of containers for materials */
  storage: {
    name: 'Storage',
    build(g, d, lvl) {
      stg(() => cargoDeck(d, 9), true); // the helicopters' loads come down here
      if (lvl === 1) {
        stg(() => tankV(d, -10, Y, -10, 6.5, 9));
        stg(() => {
          tankV(d, 9, Y, -10, 5.2, 8, PAL.pipe);
          pipeRun(
            d,
            [
              [-3.5, Y + 5.2, -10],
              [3.8, Y + 5.2, -10]
            ],
            0.25,
            PAL.yellow
          );
        }); // tank to tank, overhead
        stg(() => crane(g, 14.5, Y, 14.5, 20), true);
        stg(() => {
          stockYard(g, -9.5, Y, 12, 2, 2, 2);
          box(d, 4, 2.8, 3, PAL.green, 16, Y + 1.4, 5);
          flood(16, Y + 4, 7);
        }); // the yard, the pump house
      } else {
        const small = lvl === 2,
          r = small ? 6.3 : 6.6,
          hh = small ? 11 : 16;
        for (const sz of [-1, 1])
          stg(() => {
            for (const sx of [-1, 1])
              tankV(
                d,
                sx * 10.6,
                Y,
                sz * 10.6 - (sz > 0 && small ? 3 : 0),
                r - (sz > 0 && small ? 1.6 : 0),
                hh - (sx > 0 ? 1.5 : 0),
                sx * sz > 0 ? PAL.white : PAL.pipe
              );
          });
        stg(() => {
          if (small) {
            stockYard(g, -9, Y, 16.6, 2, 1, 2);
            stockYard(g, 9, Y, 16.6, 2, 1, 2);
          } else
            for (const s of [-1, 1]) {
              // catwalks between the tank tops, over the walkways
              box(d, 9, 0.25, 1.4, PAL.steel, 0, Y + hh - 1.6, s * 10.6);
              railing(
                d,
                [
                  [-4.5, s * 10.6 - 0.7],
                  [4.5, s * 10.6 - 0.7]
                ],
                Y + hh - 1.5
              );
              box(d, 1.4, 0.25, 9, PAL.steel, s * 10.6, Y + hh - (s > 0 ? 3.1 : 1.6), 0);
            }
          for (const s of [-1, 1])
            pipeRun(
              d,
              [
                [s * 10.6, Y + 5.6, -4.4],
                [s * 10.6, Y + 5.6, small ? 2.9 : 4.2]
              ],
              0.25,
              PAL.yellow
            ); // tank to tank, overhead
          pipeRun(
            d,
            [
              [-4.4, Y + 6.4, -10.6],
              [4.4, Y + 6.4, -10.6]
            ],
            0.25,
            PAL.yellow
          );
          box(d, 3, 2.6, 2.6, PAL.green, 4, Y + 1.3, small ? 5 : 3.6);
          flood(4, Y + 4, 6); // pump house
        });
      }
    }
  },

  /* materials store: a warehouse, a container yard under a gantry whose stacks follow the stock (stockYard), more stacks, a crane (no tanks:
     they read as oil — the user, 2026-12-04); a cargo deck
     for the helicopters' loads. Bigger with each level: the warehouse longer, the stacks higher, a second warehouse at level 3. */
  matstore: {
    name: 'Materials store',
    build(g, d, lvl) {
      const w = 11 + lvl * 1.5,
        sh = 6 + lvl * 0.6;
      stg(() => cargoDeck(d, 9), true);
      stg(() => {
        shed(d, -3 - w / 2, Y, -11, w, 11 + lvl, sh, PAL.sand);
        box(d, 2.2, 1.1, 1.6, PAL.dark, -3 - w / 2 + 2, Y + sh + sh * 0.32 + 0.3, -11);
      }); // the warehouse, a vent on its ridge
      stg(() => {
        gantry(d, -9.5, Y, 10.5, 14, 13, 8 + lvl);
        deckLine(d, -16.5, 4, -16.5, 17, 0.3, 0xd8b020, Y + 0.02);
        deckLine(d, -2.6, 4, -2.6, 17, 0.3, 0xd8b020, Y + 0.02);
      }, true);
      stg(() => stockYard(g, -9.5, Y, 10.5, 2, 4, lvl + 1)); // the yard under the gantry: as full as the store
      stg(() => crane(g, 15, Y, 15, 18 + lvl * 5, PAL.yellow), true);
      stg(() => {
        if (lvl >= 3)
          shed(d, 11, Y, -12, 13, 11, 6.6, PAL.pipe); // a second warehouse
        else stackYard(d, 11, Y, -11, 2, lvl + 1, lvl + 1); // stacks where the second warehouse will stand
        stockYard(g, 9.5, Y, 6.6, 2, 2, lvl);
        for (let i = 0; i < 3 + lvl; i++)
          box(
            d,
            1.3,
            0.9,
            1.3,
            i % 2 ? PAL.sand : PAL.rust,
            5.2 + (i % 3) * 1.6,
            Y + 0.45 + Math.floor(i / 3) * 0.9,
            12.6
          ); // pallets by the crane
        forklift(d, 6, Y, -4.6, 0.4);
        lampPost(d, 17.6, Y, -4.4, 6.5);
        lampPost(d, -17.6, Y, 3.4, 6.5);
      });
    }
  },

  /* hangar: two storeys — the sheds stand on the deck, a quadrant each (their doors to the walkways), and the
     flight deck lies on their flat roofs, bridged over the walkways: one shed and one roof pad a level, a pad on
     the deck besides. Up to six helicopters (two a level). */
  hangar: {
    name: 'Hangar',
    build(g, d, lvl) {
      const top = Y + 7.5,
        A = 3.2,
        B = 18.6;
      /* a flat-roofed shed from (x0, z0) to (x1, z1), its door on the side `door` ('-z' / '-x'), the flight deck's slab and net over it, a pad on top */
      const shed = (x0, z0, x1, z1, door) => {
        const cx = (x0 + x1) / 2,
          cz = (z0 + z1) / 2,
          w = x1 - x0,
          dd = z1 - z0;
        box(d, w, 7, dd, PAL.white, cx, Y + 3.5, cz);
        box(d, w + 0.3, 0.5, dd + 0.3, PAL.steel, cx, Y + 6.1, cz);
        if (door === '-z') {
          box(d, w * 0.78, 5.6, 0.16, PAL.black, cx, Y + 2.8, z0 - 0.05);
          box(d, w * 0.84, 0.35, 0.3, PAL.yellow, cx, Y + 5.8, z0 - 0.1);
          flood(cx - w * 0.3, Y + 6.6, z0 - 0.5);
          flood(cx + w * 0.3, Y + 6.6, z0 - 0.5);
        } else {
          box(d, 0.16, 5.6, dd * 0.78, PAL.black, x0 - 0.05, Y + 2.8, cz);
          box(d, 0.3, 0.35, dd * 0.84, PAL.yellow, x0 - 0.1, Y + 5.8, cz);
          flood(x0 - 0.5, Y + 6.6, cz - dd * 0.3);
          flood(x0 - 0.5, Y + 6.6, cz + dd * 0.3);
        }
        box(d, w + 1.2, 0.5, dd + 1.2, PAL.deck, cx, top - 0.25, cz);
        box(d, w + 3.4, 0.08, dd + 3.4, PAL.dark, cx, top - 0.6, cz); // the flight deck over it, its safety net
        padMarks(d, cx, top + 0.03, cz, 6.6, false);
        // the flight deck is not bare: its edge line, tie-down points, the shed's number, fire monitors on the net, drain pipes down the walls
        const hw = w / 2 + 0.15,
          hd = dd / 2 + 0.15,
          ty = top + 0.012;
        deckLine(d, cx - 7.1, cz, cx + 7.1, cz, 14.2, 0x666d75, top + 0.005); // the touchdown square, darker, white brackets at its corners
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            deckLine(d, cx + sx * 7.1, cz + sz * 7.1, cx + sx * 4.6, cz + sz * 7.1, 0.3, 0xe8e8e0, ty);
            deckLine(d, cx + sx * 7.1, cz + sz * 7.1, cx + sx * 7.1, cz + sz * 4.6, 0.3, 0xe8e8e0, ty);
          }
        for (let k = -2; k <= 2; k++)
          for (const s of [-1, 1]) {
            strut(
              d,
              [cx + (k * w) / 5, top - 0.5, cz + s * hd],
              [cx + (k * w) / 5, top - 0.62, cz + s * (hd + 1.5)],
              0.07,
              PAL.steel
            );
            strut(
              d,
              [cx + s * hw, top - 0.5, cz + (k * dd) / 5],
              [cx + s * (hw + 1.5), top - 0.62, cz + (k * dd) / 5],
              0.07,
              PAL.steel
            );
          } // the net's outriggers
        {
          const tx = cx - hw + 1.6,
            tz = cz + (door === '-z' ? hd - 1.3 : -hd + 1.3);
          box(d, 1.9, 0.6, 1.0, PAL.yellow, tx, top + 0.5, tz);
          box(d, 0.7, 0.5, 0.9, PAL.dark, tx - 0.4, top + 1.0, tz);
          for (const q of [-0.6, 0.6]) box(d, 0.5, 0.4, 1.1, PAL.black, tx + q, top + 0.2, tz);
          cyl(d, 0.45, 0.45, 1.0, 10, PAL.red, tx + 2.2, top + 0.5, tz);
          cyl(d, 0.45, 0.45, 1.0, 10, PAL.red, tx + 3.3, top + 0.5, tz);
        } // a deck tug, foam bottles
        for (const [ax, az, bx, bz] of [
          [-hw, -hd, hw, -hd],
          [hw, -hd, hw, hd],
          [hw, hd, -hw, hd],
          [-hw, hd, -hw, -hd]
        ])
          deckLine(d, cx + ax, cz + az, cx + bx, cz + bz, 0.28, 0xd8b020, ty);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            for (const k of [0.55, 0.8])
              deckLine(
                d,
                cx + sx * hw * k - 0.25,
                cz + sz * hd * 0.86,
                cx + sx * hw * k + 0.25,
                cz + sz * hd * 0.86,
                0.5,
                0x3b4046,
                ty
              );
            deckLine(
              d,
              cx + sx * hw * 0.86,
              cz + sz * hd * 0.55 - 0.25,
              cx + sx * hw * 0.86,
              cz + sz * hd * 0.55 + 0.25,
              0.5,
              0x3b4046,
              ty
            );
          }
        for (const [sx, sz] of [
          [1, 1],
          [-1, -1]
        ]) {
          box(d, 1.5, 0.14, 1.5, PAL.steel, cx + sx * (hw + 1.2), top - 0.5, cz + sz * (hd + 1.2));
          fireMonitor(d, cx + sx * (hw + 1.2), top - 0.43, cz + sz * (hd + 1.2), sx > 0 ? 2.4 : -0.8);
        }
        const far = door === '-z' ? [cx, z1 + 0.09, 1, 0] : [x1 + 0.09, cz, 0, 1]; // the wall opposite the door: windows, a vent, a drain
        for (let k = -2; k <= 2; k++)
          box(
            d,
            far[2] ? 1.5 : 0.12,
            0.8,
            far[2] ? 0.12 : 1.5,
            k % 2 ? WIN_DARK() : WIN_LIT,
            far[0] + far[2] * k * 2.6,
            Y + 4.6,
            far[1] + far[3] * k * 2.6
          );
        box(
          d,
          far[2] ? 2.2 : 0.5,
          1.4,
          far[2] ? 0.5 : 2.2,
          PAL.steel,
          far[0] + far[2] * 4.5 + far[3] * 0.2,
          Y + 1.5,
          far[1] + far[3] * 4.5 + far[2] * 0.2
        );
        pipeRun(
          d,
          [
            [
              far[0] - far[2] * (w / 2 - 0.6) + far[3] * 0.25,
              top - 0.6,
              far[1] - far[3] * (dd / 2 - 0.6) + far[2] * 0.25
            ],
            [far[0] - far[2] * (w / 2 - 0.6) + far[3] * 0.25, Y + 0.2, far[1] - far[3] * (dd / 2 - 0.6) + far[2] * 0.25]
          ],
          0.14,
          PAL.pipe
        );
        for (let k = 1; k < 5; k++) {
          if (door === '-z') box(d, w * 0.78, 0.07, 0.2, PAL.dark, cx, Y + k * 1.1, z0 - 0.1);
          else box(d, 0.2, 0.07, dd * 0.78, PAL.dark, x0 - 0.1, Y + k * 1.1, cz);
        } // the roller door's slats
      };
      stg(() => {
        shed(A, A, B, B, '-z');
        stairs(d, 19.25, Y, -8, top - 0.2, 3.4, 1.1);
        box(d, 2.6, 2.4, 2.6, PAL.white, B - 1.7, top + 1.2, B - 1.7);
        box(d, 2.7, 0.7, 2.7, WIN_LIT, B - 1.7, top + 2.0, B - 1.7);
        box(d, 3.0, 0.2, 3.0, PAL.dark, B - 1.7, top + 2.5, B - 1.7);
        strut(d, [B - 1.0, top + 2.6, B - 1.0], [B - 1.0, top + 6.2, B - 1.0], 0.06, PAL.white);
        box(d, 1.2, 0.16, 0.3, PAL.dark, B - 1.0, top + 5.2, B - 1.0);
        redLight(B - 1.0, top + 6.4, B - 1.0);
        windsock(d, B - 2.6, top + 2.6, B - 0.8);
      }); // the first shed, the way up, the flight deck's cab with its aerials and a windsock
      if (lvl >= 2)
        stg(() => {
          shed(-B, A, -A, B, '-z');
          box(d, 2 * A + 1.4, 0.5, B - A + 1.2, PAL.deck, 0, top - 0.25, (A + B) / 2);
          box(d, 2 * A, 0.08, B - A + 3.4, PAL.dark, 0, top - 0.6, (A + B) / 2);
          deckLine(d, -5.2, (A + B) / 2, 5.2, (A + B) / 2, 0.3, 0xd8b020, top + 0.012);
          for (const s of [-1, 1])
            deckLine(d, -A - 0.5, (A + B) / 2 + s * 3, A + 0.5, (A + B) / 2 + s * 3, 0.16, 0xe8e8e0, top + 0.012);
        }); // the second, the deck bridged over the walkway, a taxi line across
      if (lvl === 3)
        stg(() => {
          shed(A, -B, B, -A, '-x');
          box(d, B - A + 1.2, 0.5, 2 * A + 1.4, PAL.deck, (A + B) / 2, top - 0.25, 0);
          box(d, B - A + 3.4, 0.08, 2 * A, PAL.dark, (A + B) / 2, top - 0.6, 0);
          deckLine(d, (A + B) / 2, -5.2, (A + B) / 2, 5.2, 0.3, 0xd8b020, top + 0.012);
          for (const s of [-1, 1])
            deckLine(d, (A + B) / 2 + s * 3, -A - 0.5, (A + B) / 2 + s * 3, A + 0.5, 0.16, 0xe8e8e0, top + 0.012);
        });
      stg(() => {
        padMarks(d, -10.8, Y + 0.03, -10.8, 8.2, false);
        if (lvl < 3) {
          tankV(d, 15.5, Y, -15.5, 1.5, 4, PAL.white);
          tankV(d, 11.5, Y, -16.2, 1.5, 4, PAL.white);
          box(d, 3, 2.2, 2.4, PAL.red, 6, Y + 1.1, -16.5); // fuel, the fire station
          pipeRun(
            d,
            [
              [13.5, Y + 0.5, -15.8],
              [13.5, Y + 0.5, -12.6],
              [9, Y + 0.5, -12.6]
            ],
            0.14,
            PAL.yellow
          );
          bowser(d, 12.5, Y, -9.4, 0.12);
          forklift(d, 6.2, Y, -7.2, 2.2);
          drums(d, 16.6, Y, -5.2, 4, PAL.blue);
          box(d, 7.2, 0.3, 0.5, PAL.dark, 9.5, Y + 0.6, -4.2);
          box(d, 7.2, 0.3, 0.5, PAL.dark, 9.5, Y + 1.0, -4.2);
          for (const s of [-1, 1]) box(d, 0.3, 1.2, 0.7, PAL.steel, 9.5 + s * 3.2, Y + 0.6, -4.2);
        } // spare blades on a rack
        else {
          tankV(d, -4.2, Y, -17.6, 1.2, 3.6, PAL.white);
          box(d, 2.4, 2.2, 2.4, PAL.red, -17.6, Y + 1.1, -3.6);
        }
        for (const [fx, fz, a] of [
          [-3.6, -3.6, 0.8],
          [-18.6, -18.6, -2.4]
        ])
          fireMonitor(d, fx, Y, fz, a);
        if (lvl === 1) {
          // where the second shed will stand: a workshop under an awning, stores, an apron marked out
          block(d, -12.6, Y, 13.6, 9, 4.2, 7, 1, PAL.white);
          box(d, 9.6, 0.25, 7.6, PAL.steel, -12.6, Y + 4.3, 13.6);
          box(d, 4.2, 3.2, 0.14, PAL.black, -12.6, Y + 1.6, 10.05);
          stackYard(d, -6.6, Y, 6.4, 1, 2, 2);
          pipeStack(d, -14, Y, 6.2, 6, 3);
          forklift(d, -8.4, Y, 9.6, 2.6);
          drums(d, -17.6, Y, 8.6, 4, PAL.red);
          reel(d, -5.2, Y, 15.6, 1.1, 0.4);
          for (const [ax, az, bx, bz] of [
            [-18.6, 4.2, -3.8, 4.2],
            [-3.8, 4.2, -3.8, 18.6]
          ])
            deckLine(d, ax, az, bx, bz, 0.22, 0xd8b020, Y + 0.012);
        }
        lampPost(d, -3.4, Y, -18.4, 4.6);
        windsock(d, lvl < 3 ? 4 : -3.4, Y, lvl < 3 ? -5 : -3.6);
      });
    }
  },
  /* helipad: a pad on the deck or a raised helideck, the hangar, fuel, a control cab */
  helipad: {
    name: 'Helipad',
    build(g, d, lvl) {
      const hw = 9 + lvl * 2.5,
        hd = 8 + lvl * 2;
      stg(() => {
        if (lvl === 1) padMarks(d, -10.5, Y + 0.03, -10.5, 8.4, false);
        else {
          helideck(node(g, 'helideck'), -9, Y + 7.5, -9, 11, [
            [-16, Y, -16],
            [-3, Y, -16],
            [-16, Y, -3],
            [-3, Y, -3]
          ]);
          stairs(d, -5, Y, 9.5, Y + 7.1, 1.5, 1.3);
        }
      }, true);
      stg(() => {
        hangar(d, H - hw / 2 - 1.5, Y, H - hd / 2 - 1.5, hw, hd, 5 + lvl * 0.6);
        deckLine(d, H - hw / 2 - 1.5, H - hd - 1.5, H - hw / 2 - 1.5, 3, 0.3, 0xd8b020, Y + 0.02);
      });
      if (lvl >= 2) stg(() => tower(d, -9.5, Y, 9, 5 + lvl * 2, 5));
      if (lvl === 3)
        stg(() => {
          const x = H - hw / 2 - 1.5,
            z = H - hd / 2 - 1.5,
            top = Y + 5 + lvl * 0.6;
          helideck(node(g, 'helideck2'), x, top + hw * 0.15 + 2.6, z, 7.6, [
            [x - 5.5, top, z - 5],
            [x + 5.5, top, z - 5],
            [x - 5.5, top, z + 5],
            [x + 5.5, top, z + 5]
          ]);
        }, true); // the third pad: over the hangar
      stg(() => {
        if (lvl >= 2) padMarks(d, 10.8, Y + 0.03, -10.8, 8.4, false); // a pad a level: as many as it bases
        tankV(d, -15.5, Y, 15.5, 2.0, 4.5, PAL.white);
        if (lvl >= 2) tankV(d, -10.5, Y, 16, 2.0, 4.5, PAL.white); // fuel
        box(d, 3, 2.2, 2.4, PAL.red, -16, Y + 1.1, 5); // fire station
        windsock(d, lvl === 1 ? 4.5 : 3.5, Y, lvl === 1 ? -17.5 : 8);
      });
    }
  },

  /* quarters: accommodation blocks a corner each, covered bridges between them over the walkways, lifeboats */
  quarters: {
    name: 'Quarters',
    build(g, d, lvl) {
      const q = node(g, 'quarters'),
        fl = 2 + lvl,
        bh = n => n * 3.4,
        r1 = Y + bh(fl) + 0.35,
        r2 = Y + bh(fl + 1) + 0.35;
      stg(() => {
        block(q, -11, Y, -10.5, 16, bh(fl), 13, fl);
        roofPlant(d, -5.5, r1, -6.5);
        // the roof: a court behind a rail
        const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 5).rotateX(-Math.PI / 2), markMat(PAL.teal));
        m.position.set(-13.5, r1 + 0.02, -10.5);
        m.receiveShadow = true;
        d.add(m);
        for (const s of [-1, 1]) deckLine(d, -17.5, -10.5 + s * 2.5, -9.5, -10.5 + s * 2.5, 0.15, 0xe8e8e0, r1 + 0.04);
        deckLine(d, -13.5, -13, -13.5, -8, 0.15, 0xe8e8e0, r1 + 0.04);
        railing(d, rect(-11, -10.5, 16, 13), r1, PAL.white);
        flood(-11, r1 - 1, -3.6);
      });
      if (lvl >= 2)
        stg(() => {
          block(q, 10.5, Y, 10.5, 15, bh(fl + 1), 13, fl + 1);
          roofPlant(d, 15, r2, 15);
          skyBridge(d, -3, -9, 3, 10.5, Y + 7);
        }); // block 1 ↔ block 2, a dog-leg over both walkways
      if (lvl >= 3)
        stg(() => {
          block(q, -11, Y, 10.5, 14, bh(fl - 1), 13, fl - 1);
          skyBridge(d, -11, -4, -11, 4, Y + 7);
          skyBridge(d, -4, 10.5, 3, 10.5, Y + 3.6);
        });
      stg(() => {
        mast(g, node(g, 'mast'), lvl >= 2 ? 5.5 : -5, lvl >= 2 ? r2 : r1, lvl >= 2 ? 6 : -15, 7);
        for (let i = 0; i < lvl + 1; i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
        if (lvl === 1) {
          stackYard(d, 10.5, Y, 10, 2, 2, 1);
          tankV(d, -14, Y, 12, 2.2, 5, PAL.pipe);
        } else {
          tankV(d, 14, Y, -14, 2.2, 5, PAL.pipe);
          box(d, 5, 2.6, 4, PAL.green, 7, Y + 1.3, -14);
        }
        flood(4, Y + 6, 4);
      });
    }
  },

  /* workshop: sheds, a gantry over the yard, cranes */
  workshop: {
    name: 'Workshop',
    build(g, d, lvl) {
      const w = 12 + lvl * 1.5;
      stg(() => shed(d, -3 - w / 2, Y, -11, w, 11 + lvl, 6.5 + lvl * 0.5, PAL.sand));
      if (lvl >= 3) stg(() => shed(d, 11, Y, -12, 13, 11, 6, PAL.pipe));
      if (lvl >= 2)
        stg(() => {
          gantry(d, -9.5, Y, 10.5, 14, 13, 8 + lvl);
          deckLine(d, -16.5, 4, -16.5, 17, 0.3, 0xd8b020, Y + 0.02);
          deckLine(d, -2.6, 4, -2.6, 17, 0.3, 0xd8b020, Y + 0.02);
        }, true);
      stg(() => crane(g, 15, Y, 15, 18 + lvl * 5, PAL.yellow), true);
      stg(() => {
        for (let i = 0; i < 2 + lvl * 2; i++)
          box(
            d,
            6 + (i % 3),
            0.35,
            1.2,
            i % 2 ? PAL.rust : PAL.steel,
            -9.5 + (i % 2) * 1.2,
            Y + 0.2 + Math.floor(i / 2) * 0.4,
            6.5 + (i % 2) * 4.5
          ); // steel stock
        for (let i = 0; i < 5; i++)
          hcyl(
            d,
            0.3,
            9,
            PAL.rust,
            -10,
            Y + 0.35 + (i > 2 ? 0.55 : 0),
            14.2 + (i % 3) * 0.65 + (i > 2 ? 0.33 : 0),
            0,
            8
          );
        stackYard(d, 9.5, Y, 6, 2, 1, lvl);
        box(d, 3, 2.4, 2.4, PAL.blue, 6, Y + 1.2, -4.2);
        cyl(d, 0.9, 0.9, 2.0, 10, PAL.red, 12, Y + 1.0, 9.5);
        cyl(d, 0.9, 0.9, 2.0, 10, PAL.yellow, 14.3, Y + 1.0, 9.5);
        flood(-9.5, Y + 9, 4);
      });
    }
  },

  /* comms: the tall mast, radomes, a steerable dish */
  comms: {
    name: 'Comms',
    build(g, d, lvl) {
      const w = 11 + lvl * 1.5,
        hx = -3 - w / 2,
        hh = 4 + lvl * 1.2,
        r = Y + hh + 0.35;
      stg(() => {
        block(node(g, 'hut'), hx, Y, -10, w, hh, 10, lvl > 1 ? 2 : 1);
        if (lvl >= 2) radome(d, hx - 1, r, -10, 3.0);
        flood(hx, r - 0.5, -4.6);
      });
      stg(() => {
        mast(g, node(g, 'mast'), 10, Y, -10, 10 + lvl * 12);
        for (const [sx, sz] of LAT_C)
          strut(
            d,
            [10 + sx * 1.2, Y + (10 + lvl * 12) * 0.6, -10 + sz * 1.2],
            [10 + sx * 7.5, Y, -10 + sz * 7.5],
            0.05,
            PAL.black
          ); // guys
        pipeRun(
          d,
          [
            [hx + w / 2, Y + 3.2, -10],
            [3, Y + 5.2, -10],
            [9.4, Y + 5.2, -10]
          ],
          0.14,
          PAL.dark
        ); // the cable way to the mast, overhead
      });
      stg(() => dishBig(g, lvl === 1 ? -9 : 9, Y, 11, 2 + lvl * 1.1), true);
      if (lvl >= 3) stg(() => radome(d, -14.5, Y, 7, 3.6));
      stg(() => {
        for (let i = 0; i < lvl; i++) box(d, 2.6, 2.6, 6, PAL.white, (lvl === 1 ? 6 : -16.5) + i * 3.6, Y + 1.3, 15.5); // equipment shelters
        box(d, 4, 2.2, 3, PAL.green, 15.5, Y + 1.1, 5);
        stack(d, 17, Y + 2.2, 5, 0.3, 3, 0); // generator
      });
    }
  },

  /* medbay: a clinic under a green cross, a medevac pad from level 2 */
  medbay: {
    name: 'Medbay',
    build(g, d, lvl) {
      const w = 12 + lvl * 1.5,
        cx = -3 - w / 2,
        r = Y + 3.6 * (lvl + 1) + 0.35;
      stg(() => {
        block(node(g, 'clinic'), cx, Y, -10, w, 3.6 * (lvl + 1), 12, lvl + 1);
        crossMark(d, cx, r + 0.03, -10, 3.0, 0x39b070);
        roofPlant(d, cx + w / 2 - 2.2, r, -5.8);
        flood(cx, r - 0.6, -3.6);
      });
      if (lvl >= 3)
        stg(() => {
          const r2 = block(node(g, 'ward'), -11, Y, 10, 14, 7.2, 13, 2);
          crossMark(d, -11, r2 + 0.03, 10, 2.6, 0x39b070);
          skyBridge(d, -11, -4, -11, 3.5, Y + 3.7);
        });
      stg(() => {
        if (lvl >= 2) {
          padMarks(d, 10.8, Y + 0.03, 10.8, 8.2, false);
          windsock(d, 17.5, Y, -4);
        } else {
          stackYard(d, 10, Y, 11, 1, 2, 1);
          tankV(d, 14, Y, 5, 1.8, 4, PAL.white);
        }
        box(d, 5.4, 2.4, 2.4, PAL.white, 13, Y + 1.2, -15.5);
        crossMark(d, 13, Y + 2.43, -15.5, 0.9, 0x39b070); // a container clinic
        cyl(d, 1.0, 1.0, 3.2, 10, PAL.white, 16, Y + 1.6, -11);
        cyl(d, 1.0, 1.0, 3.2, 10, 0x39b070, 16, Y + 1.6, -8.4); // oxygen
        for (let i = 0; i < Math.min(2, lvl); i++) lifeboat(node(g, 'boat'), -H - 2.4, Y - 0.6, BOAT_Z[i], -1);
      });
    }
  },

  /* defence: gun mounts on sponsons, launchers, a radar tower, the bunker */
  defence: {
    name: 'Defence',
    build(g, d, lvl) {
      const spots = [
          [-14, -14],
          [14, 14],
          [14, -14]
        ],
        th = 8 + lvl * 5;
      stg(() => {
        box(d, 9, 3.2, 7, PAL.olive, -8.5, Y + 1.6, 8);
        box(d, 9.4, 0.4, 7.4, PAL.dark, -8.5, Y + 3.4, 8);
        box(d, 3, 1.1, 0.14, WIN_LIT, -10, Y + 2.1, 4.44); // the bunker
        if (lvl >= 2) radome(d, -7, Y + 3.6, 8, 1.6);
      });
      for (let i = 0; i < lvl; i++)
        stg(() => {
          const [x, z] = spots[i];
          box(d, 9, 1.6, 9, PAL.steel, x, Y + 0.8, z);
          railing(d, rect(x, z, 9, 9), Y + 1.6);
          turret(g, x, Y + 1.6, z);
        });
      stg(() => {
        lattice(d, [-16, Y, 16], [-16, Y + th, 16], 3.2, 1.6, PAL.steel, Math.round(th / 3.2), 0.12);
        box(d, 3.4, 0.3, 3.4, PAL.dark, -16, Y + th, 16);
        radar(g, -16, Y + th + 0.5, 16, 3 + lvl * 1.2);
        redLight(-16, Y + th + 2.2, 16);
      });
      stg(() => {
        if (lvl >= 2) launcher(d, 13, Y, lvl === 3 ? 6 : -12, -0.8);
        if (lvl >= 3) {
          launcher(d, -6, Y, -15.5, -2.2);
          box(d, 6, 2.6, 4, PAL.olive, 6, Y + 1.3, 15.5);
        }
        for (let i = 0; i < 2 + lvl; i++) box(d, 1.6, 1.2, 1.2, PAL.olive, 3.4 + i * 2, Y + 0.6, -5.5); // ammunition
        for (const [x, z] of [
          [-19, 8],
          [19, 6],
          [-8, 19],
          [6, -19]
        ])
          box(d, Math.abs(x) > 18 ? 0.6 : 7, 1.5, Math.abs(x) > 18 ? 7 : 0.6, PAL.sand, x, Y + 0.75, z); // blast walls, clear of the gates
      });
    }
  },

  /* patrol boats: the boathouse, the boats' crane, boats on their cradles (one a level ashore; as many out on patrol: GUARDS, js/raid.js) */
  boatyard: {
    name: 'Patrol boats',
    build(g, d, lvl) {
      stg(() => {
        shed(d, -10.5, Y, -11, 13, 12, 6.5, PAL.pipe);
        box(d, 0.2, 4.6, 8, PAL.dark, -3.95, Y + 2.3, -11);
      }); // the boathouse, its door to the walkway
      stg(() => crane(g, BOAT_CRANE.x, Y, BOAT_CRANE.z, BOAT_CRANE.len, PAL.orange), true); // the boats' crane: it lifts them off their cradles and sets them on the sea (GUARDS)
      stg(() => {
        for (let i = 0; i < lvl; i++) {
          const q = boatSpot(i);
          boatCradle(d, q[0], Y, q[1], q[2]);
        }
      }); // the cradles (boatSpot): the boats are hoisted off them
      stg(() => {
        block(d, -12, Y, 11.5, 9, 3.4, 7, 1, PAL.white);
        box(d, 9.4, 0.25, 7.4, PAL.dark, -12, Y + 3.5, 11.5);
        lattice(d, [-15, Y + 3.6, 13.5], [-15, Y + 9 + lvl * 2, 13.5], 1.6, 1.0, PAL.steel, 3 + lvl, 0.08);
        radar(g, -15, Y + 9.4 + lvl * 2, 13.5, 2.2 + lvl * 0.4);
        redLight(-15, Y + 10.6 + lvl * 2, 13.5);
      }); // the watch office, its radar
      stg(() => {
        drums(d, 5, Y, 6, 4, PAL.red);
        drums(d, 5, Y, 9, 4);
        reel(d, 8.5, Y, 6.5, 0.9);
        stackYard(d, 13, Y, 14.5, 1, 2, 1);
        box(d, 5, 2.4, 3, PAL.green, 14.5, Y + 1.2, 6);
        lampPost(d, 4.2, Y, 17.5, 4.6);
        lampPost(d, -4.2, Y, -17.5, 4.6);
        if (lvl >= 2) {
          box(d, 6, 2.6, 3.4, PAL.olive, -13, Y + 1.3, 4.6);
          fireMonitor(d, 17.5, Y, -4.5, 0.6);
        }
        if (lvl >= 3) forklift(d, 6.5, Y, 12.5, 0.5);
      });
    }
  },

  /* drone station: the control building under its dishes, pads with quadcopters on them (GUARDS shows those in the air) */
  dronebay: {
    name: 'Drone station',
    build(g, d, lvl) {
      stg(() => {
        block(d, -11, Y, -11, 12, 5.2, 11, 2, PAL.white);
        box(d, 12.4, 0.3, 11.4, PAL.dark, -11, Y + 5.35, -11);
        radome(d, -13.5, Y + 5.5, -13, 1.9);
      });
      stg(() => {
        for (let i = 0; i < lvl + 1; i++) dronePad(d, 11, Y, i < 3 ? -15.5 + i * 5.4 : 15.5);
      }); // the pads (DRONE_HOME, js/raid.js): a quadcopter on each
      stg(() => {
        lattice(d, [-15, Y, 14], [-15, Y + 12 + lvl * 3, 14], 2.6, 1.4, PAL.steel, 4 + lvl, 0.1);
        box(d, 2.8, 0.3, 2.8, PAL.dark, -15, Y + 12 + lvl * 3, 14);
        radar(g, -15, Y + 12.5 + lvl * 3, 14, 3 + lvl * 0.6);
        redLight(-15, Y + 14 + lvl * 3, 14);
      }); // the control mast
      stg(() => {
        shed(d, -9, Y, 8, 8, 6, 4.2, PAL.olive);
        dishBig(g, 9, Y, 9, 2.6 + lvl * 0.3);
      }); // the workshop, the link dish
      stg(() => {
        for (let i = 0; i < 2 + lvl; i++)
          box(d, 1.8, 1.0, 1.2, PAL.sand, 4.5 + (i % 3) * 2.2, Y + 0.5, 15.5 + Math.floor(i / 3) * 1.6);
        lampPost(d, 17.5, Y, 4.2, 4.6);
        lampPost(d, -4.2, Y, 17.5, 4.6);
        if (lvl >= 2) {
          box(d, 4, 2.8, 3, PAL.green, 15.5, Y + 1.4, 15.5);
          cyl(d, 0.3, 0.3, 4, 8, PAL.dark, 16.8, Y + 4.8, 16.4);
        }
      }); // crates, the generator
    }
  },

  /* dock: the boat landing off the +z edge, a crane over it, cargo, boats alongside */
  dock: {
    name: 'Dock',
    build(g, d, lvl) {
      const pw = 16 + lvl * 8,
        dd = 9 + lvl * 2,
        w = 12 + lvl * 1.5;
      stg(() => pier(node(g, 'pier'), pw, dd), true);
      stg(() => shed(d, -3 - w / 2, Y, -11, w, 11, 6, PAL.pipe));
      stg(() => {
        crane(g, 10, Y, 15.5, 20 + lvl * 4, PAL.yellow);
        if (lvl >= 3) crane(g, -13, Y, 15.5, 22, PAL.orange);
      }, true);
      stg(() => {
        // the harbour office, its aerial; the oil line out to a loading arm on the pier
        block(d, 15.6, Y, 15.6, 7, 3.4, 5.5, 1, PAL.white);
        box(d, 7.4, 0.25, 5.9, PAL.dark, 15.6, Y + 3.5, 15.6);
        strut(d, [18, Y + 3.6, 17.2], [18, Y + 8.4, 17.2], 0.07, PAL.white);
        box(d, 1.4, 0.2, 0.3, PAL.dark, 18, Y + 7.2, 17.2);
        redLight(18, Y + 8.6, 17.2);
        const az = H - 3 + dd - 2.4,
          ax = -pw / 2 + 4.5;
        pipeRun(
          d,
          [
            [-4.2, Y + 0.4, 13],
            [-4.2, Y + 0.4, H - 1],
            [-4.2, 6.3, H - 1],
            [ax, 6.3, H - 1],
            [ax, 6.3, az]
          ],
          0.22,
          PAL.yellow
        );
        cyl(d, 0.5, 0.65, 4.4, 10, PAL.white, ax, 7.7, az);
        strut(d, [ax, 9.6, az], [ax + 1.2, 12.4, az + 3.2], 0.2, PAL.white, 6);
        strut(d, [ax + 1.2, 12.4, az + 3.2], [ax + 1.6, 8.2, az + 5.2], 0.16, PAL.black, 6);
        ball(d, 0.3, PAL.white, ax + 1.2, 12.4, az + 3.2);
        cyl(d, 1.1, 1.1, 2.4, 12, PAL.white, -4.2, Y + 1.2, 12.6);
        box(d, 2, 1.2, 1.4, PAL.green, -7.2, Y + 0.6, 11.4); // the pump and its day tank
      }, true);
      stg(() => {
        forklift(d, 4.2, Y, -3.3, 0.2);
        forklift(d, 4.4, Y, 12, -1.2);
        reel(d, 17.3, Y, -3.0, 1.3, 0);
        reel(d, 16.9, Y, 4.6, 1.0, 1.2);
        pipeStack(d, 14.2, Y, 8.6, 7, 3);
        drums(d, 5.2, Y, 5.4, 4, PAL.blue);
        drums(d, 7.2, Y, 5.6, 4, PAL.red);
        for (const s of [-1, 1]) {
          drums(d, s * (pw / 2 - 3.5), 5.5, H - 3 + dd - 3.6, 4, PAL.green);
          box(d, 2.2, 1.0, 1.4, PAL.sand, s * (pw / 2 - 6.5), 6.0, H + 1.2);
        } // on the pier: drums, crates
        for (let k = 0; k < 3; k++)
          cyl(d, 0.5, 0.5, 0.34, 12, PAL.black, pw / 2 - 1.2, 5.67 + k * 0.34, H + 3 + (k % 2) * 0.15); // spare fenders
        lampPost(d, -18.6, Y, -3.6, 4.6);
        lampPost(d, 3.6, Y, 18.6, 4.6);
        stackYard(d, 9.6, Y, -10, 2, 1 + lvl, 1 + lvl);
        stackYard(d, -9, Y, 7, 2, lvl, 2);
        if (lvl >= 2) boat(node(g, 'boats'), pw / 2 + 6.5, H + 4, 16, Math.PI / 2);
      });
    }
  },

  /* the memorial (it was the Lighthouse; the key stays): a banded tower in one quadrant (the walkways stay clear), its lamp turning; the keeper's house,
     then a square with flags, then a taller tower and a gilded monument. It gives rating and morale (js/sim.js DEFS). */
  beacon: {
    name: 'Memorial',
    build(g, d, lvl) {
      const x = 10.5,
        z = 10.5,
        th = 22 + lvl * 9,
        r0 = 4.4,
        r1 = 2.4,
        n = 4 + lvl;
      stg(() => {
        cyl(d, r0 + 0.9, r0 + 1.3, 1.6, 20, PAL.steel, x, Y + 0.8, z); // the plinth
        for (let k = 0; k < n; k++) {
          const a = r0 + ((r1 - r0) * k) / n,
            b = r0 + ((r1 - r0) * (k + 1)) / n;
          cyl(d, b, a, th / n, 20, k % 2 ? PAL.orange : PAL.white, x, Y + 1.6 + (th / n) * (k + 0.5), z);
        }
        for (let k = 1; k < n; k += 2)
          box(d, 0.16, 1.5, 0.9, PAL.glass, x + r0 + ((r1 - r0) * (k + 0.5)) / n, Y + 1.6 + (th / n) * (k + 0.5), z); // windows up the stair
        box(d, 1.3, 2.4, 0.3, PAL.dark, x - 2.2, Y + 2.8, z - r0 + 0.25); // the door, towards the walkway
      });
      stg(() => {
        const ty = Y + 1.6 + th;
        cyl(d, r1 + 1.5, r1 + 1.1, 0.5, 20, PAL.dark, x, ty + 0.25, z);
        railing(d, rect(x, z, (r1 + 1.3) * 2, (r1 + 1.3) * 2), ty + 0.5); // the gallery
        cyl(d, r1 - 0.3, r1 - 0.3, 3.2, 12, WIN_LIT, x, ty + 2.1, z);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU;
          box(d, 0.16, 3.2, 0.16, PAL.dark, x + Math.cos(a) * (r1 - 0.22), ty + 2.1, z + Math.sin(a) * (r1 - 0.22));
        }
        cyl(d, 0.15, r1 + 0.2, 2.2, 12, lvl >= 3 ? PAL.yellow : PAL.dark, x, ty + 4.8, z);
        strut(d, [x, ty + 5.8, z], [x, ty + 8, z], 0.07, PAL.steel);
        redLight(x, ty + 8.2, z);
        const lamp = node(g, 'radar', x, ty + 2.1, z, true);
        lamp.userData.spin = 0.55; // the lamp: two lenses going round
        for (const s of [-1, 1]) {
          box(lamp, 0.5, 1.6, 1.4, PAL.dark, s * 0.5, 0, 0);
          cyl(lamp, 0.7, 0.7, 0.3, 12, PAL.white, s * 0.95, 0, 0).rotation.z = Math.PI / 2;
        }
        navLights(
          lamp,
          [
            [r1 + 0.2, 0, 0, 0xfff4d0],
            [-r1 - 0.2, 0, 0, 0xfff4d0]
          ],
          null,
          5.5
        );
        flood(x, ty + 1.2, z + r1 + 1.2);
      }, true);
      stg(() => {
        block(d, -10.5, Y, 10, 9, 3.4 * Math.min(lvl, 2), 8, Math.min(lvl, 2), PAL.white);
        roofPlant(d, -12, Y + 3.4 * Math.min(lvl, 2), 10); // the keeper's house
        box(d, 3.2, 1.6, 2.2, PAL.green, -5.2, Y + 0.8, 14.5);
        cyl(d, 0.9, 0.9, 2.4, 10, PAL.white, -16, Y + 1.2, 4.5);
      });
      if (lvl >= 2)
        stg(() => {
          // the square: a low terrace, flags
          box(d, 13, 0.3, 13, PAL.sand, -11, Y + 0.15, -11);
          railing(
            d,
            [
              [-17.5, -17.5],
              [-4.5, -17.5]
            ],
            Y + 0.3
          );
          railing(
            d,
            [
              [-17.5, -17.5],
              [-17.5, -4.5]
            ],
            Y + 0.3
          );
          for (let k = 0; k < 3; k++) {
            const fx = -15.5 + k * 4.5;
            strut(d, [fx, Y + 0.3, -15.5], [fx, Y + 11, -15.5], 0.09, PAL.white);
            box(d, 2.6, 1.5, 0.06, [PAL.orange, PAL.white, PAL.blue][k], fx + 1.4, Y + 10.1, -15.5);
          }
          for (const [bx, bz] of [
            [-14, -8],
            [-8, -8],
            [-8, -13.5]
          ])
            box(d, 2.4, 0.5, 0.8, PAL.dark, bx, Y + 0.55, bz); // benches
          lampPost(d, -5.5, Y + 0.3, -5.5, 4.2);
        });
      if (lvl >= 3)
        stg(() => {
          // the monument: an anchor's shank on steps, gilded
          for (let k = 0; k < 3; k++) box(d, 9 - k * 2, 0.5, 9 - k * 2, PAL.sand, 11, Y + 0.25 + k * 0.5, -11);
          taper(d, 1.6, 9, 1.6, PAL.yellow, 11, Y + 6, -11, 0.45, 0.45);
          cyl(d, 0.9, 0.9, 0.35, 16, PAL.yellow, 11, Y + 10.9, -11).rotation.x = Math.PI / 2;
          box(d, 5, 0.5, 0.6, PAL.yellow, 11, Y + 2.6, -11);
          for (const s of [-1, 1]) taper(d, 0.6, 1.8, 0.6, PAL.yellow, 11 + s * 2.4, Y + 3.6, -11, 0.3, 0.3);
          for (const [lx, lz] of [
            [6, -6],
            [16, -16]
          ])
            lampPost(d, lx, Y, lz, 3.6);
        });
    }
  },

  /* the Iron Frame's bay: the machine stands in the sea off the +z edge (js/iron.js: 34 m out, facing +x), so that
     edge is its service front — a portal crane with a boom out over it and lines down to its back, a gallery at
     shoulder height; behind: the works, stores of armour, coolant, the control room. More of each with the level. */
  framebay: {
    name: 'Iron Frame bay',
    build(g, d, lvl) {
      // A platform like the others — the same deck, the base's own paint (the user, 2026-12-03: the machine's look on
      // the whole platform was too much) — with buildings no other has: two claws arching out over the stand, a hall
      // and a tower cut at their corners, a missile store. The machine's own spares (the node 'ironparts', in ITS
      // colours) lie about the deck only once it has been brought home: IRON shows them.
      const top = Y + 26;
      stg(() => {
        // the claws: two blades arching out over the machine, a yoke between them, lines down to its back
        for (const s of [-1, 1]) {
          fPlateX(
            d,
            [
              [8.5, Y],
              [16.5, Y],
              [18.5, Y + 9],
              [31, top + 1.5],
              [36.5, top - 2.5],
              [35, top - 3.5],
              [29.5, top - 1.5],
              [15, Y + 12],
              [10.5, Y + 12]
            ],
            2.2,
            PAL.white,
            s * 6.6,
            0.3
          );
          fPlateX(
            d,
            [
              [10.5, Y + 0.2],
              [15, Y + 0.2],
              [16.4, Y + 8.6],
              [13.6, Y + 10.6],
              [11, Y + 10.6]
            ],
            2.5,
            PAL.dark,
            s * 6.6,
            0
          );
          fPlateX(
            d,
            [
              [18.5, Y + 9],
              [31, top + 1.5],
              [29.8, top + 1.9],
              [17.6, Y + 9.6]
            ],
            0.5,
            PAL.yellow,
            s * 6.6,
            0
          );
          strut(d, [s * 6.6, top - 3, 35.4], [s * 3.2, Y + 12.6, 34.6 + s * 1.2], 0.07, PAL.black);
          box(d, 0.8, 1.0, 0.8, PAL.yellow, s * 3.2, Y + 12.2, 34.6 + s * 1.2);
          flood(s * 6.6, top - 3.6, 35.6);
          redLight(s * 6.6, top + 2, 31);
        }
        box(d, 13.2, 1.6, 2.2, PAL.steel, 0, top - 1.2, 29.6);
        fPlate(
          d,
          [
            [-5.4, top - 2],
            [5.4, top - 2],
            [3.6, top + 0.6],
            [-3.6, top + 0.6]
          ],
          2.4,
          PAL.yellow,
          29.6
        );
        for (let k = -2; k <= 2; k++) box(d, 0.9, 1.0, 2.44, PAL.black, k * 1.8, top - 1.1, 29.6);
        box(d, 13.2, 1.2, 1.6, PAL.steel, 0, Y + 11.2, 12.6);
      }, true);
      stg(() => {
        // the gallery at its shoulders, along the edge
        box(d, 30, 0.3, 2.2, PAL.steel, 0, Y + 8, H + 1.6);
        railing(
          d,
          [
            [-15, H + 2.6],
            [15, H + 2.6]
          ],
          Y + 8.15
        );
        railing(
          d,
          [
            [-15, H + 0.6],
            [15, H + 0.6]
          ],
          Y + 8.15
        );
        for (const x of [-14, -9.6, 9.6, 14])
          fPlateX(
            d,
            [
              [H - 2.4, Y],
              [H - 0.6, Y],
              [H + 2.6, Y + 7.9],
              [H + 0.6, Y + 7.9]
            ],
            0.5,
            PAL.steel,
            x,
            0
          );
        stairs(d, -17.6, Y, 9, Y + 8, H + 1.2, 1.2);
        box(d, 2.4, 0.25, 3.6, PAL.yellow, 0, Y + 8.2, H + 4.3); // the brow out towards it
        for (const x of [-12, 12]) flood(x, Y + 9.6, H + 2.6);
        for (let k = 0; k < 5; k++)
          for (const sx of [-1, 1]) {
            deckLine(d, sx * (4.6 + k * 2.6), 18.4, sx * (5.9 + k * 2.6), 16.6, 0.3, 0xdcae1e, Y + 0.012);
            deckLine(d, sx * (5.9 + k * 2.6), 16.6, sx * (7.2 + k * 2.6), 18.4, 0.3, 0xdcae1e, Y + 0.012);
          } // chevrons at the edge
      }, true);
      stg(() => {
        // the hall: a faceted shell, its door to the walkway
        fPlateX(
          d,
          [
            [-17.6, Y],
            [-4.4, Y],
            [-4.4, Y + 5.2],
            [-6.8, Y + 8.6],
            [-15.2, Y + 8.6],
            [-17.6, Y + 5.2]
          ],
          13.4,
          PAL.white,
          -11.2,
          0.35
        );
        fPlateX(
          d,
          [
            [-16.8, Y + 5.6],
            [-5.2, Y + 5.6],
            [-7.2, Y + 8.9],
            [-14.8, Y + 8.9]
          ],
          6,
          PAL.steel,
          -11.2,
          0.2
        );
        box(d, 0.3, 5.4, 7.2, PAL.black, -4.42, Y + 2.7, -11);
        for (let k = 1; k < 5; k++) box(d, 0.34, 0.08, 7.2, PAL.dark, -4.42, Y + k * 1.08, -11);
        box(d, 0.3, 0.4, 7.8, PAL.yellow, -4.36, Y + 5.75, -11);
        for (let k = 0; k < 3; k++)
          fPlate(
            d,
            [
              [-16, Y + 8.6],
              [-14.6, Y + 10.2],
              [-13.2, Y + 8.6]
            ],
            1.6,
            PAL.dark,
            -14 + k * 3,
            k * 3.2,
            0,
            0
          ); // vents on the roof
        for (let k = 0; k < 4; k++)
          box(d, 1.4, 0.8, 0.12, k % 2 ? WIN_DARK() : WIN_LIT, -15.5 + k * 2.8, Y + 4, -17.66);
        flood(-4, Y + 7, -15.5);
        flood(-4, Y + 7, -6.5);
      });
      stg(() => {
        // the tower: it looks out at the machine
        fPlate(
          d,
          [
            [-16, Y],
            [-9, Y],
            [-9.8, Y + 6.8],
            [-8.2, Y + 8.4],
            [-8.2, Y + 10.6],
            [-9.6, Y + 11.6],
            [-15.4, Y + 11.6],
            [-16.8, Y + 10.6],
            [-16.8, Y + 8.4],
            [-15.2, Y + 6.8]
          ],
          7,
          PAL.white,
          8.6,
          0,
          0,
          0.3
        );
        box(d, 8.9, 1.25, 7.1, WIN_LIT, -12.5, Y + 9.5, 8.6);
        box(d, 7.6, 1.25, 7.3, WIN_LIT, -12.5, Y + 9.5, 8.6);
        fPlate(
          d,
          [
            [-15.6, Y + 11.6],
            [-9.4, Y + 11.6],
            [-10.8, Y + 12.5],
            [-14.2, Y + 12.5]
          ],
          5,
          PAL.dark,
          8.6
        );
        strut(d, [-14.6, Y + 12.5, 7], [-14.6, Y + 17, 7], 0.07, PAL.white);
        box(d, 1.3, 0.18, 0.3, PAL.dark, -14.6, Y + 15.8, 7);
        redLight(-14.6, Y + 17.2, 7);
        if (lvl >= 2) radar(g, -11.6, Y + 13.1, 8.6, 2.8);
      });
      stg(() => {
        // the missile store: a magazine behind blast walls, the rounds on racks by it
        box(d, 6.4, 3.2, 5, PAL.olive, 8, Y + 1.6, -15.2);
        box(d, 6.8, 0.4, 5.4, PAL.dark, 8, Y + 3.4, -15.2);
        box(d, 2.4, 2.4, 0.14, PAL.black, 8, Y + 1.2, -12.66);
        box(d, 2.8, 0.3, 0.2, PAL.yellow, 8, Y + 2.6, -12.6);
        box(d, 0.6, 2.6, 6.4, PAL.sand, 3.9, Y + 1.3, -15);
        box(d, 0.6, 2.6, 6.4, PAL.sand, 12.1, Y + 1.3, -15);
        crossMark(d, 8, Y + 3.63, -15.2, 0.9, 0xb5412d);
        for (let r = 0; r < lvl; r++) {
          // a rack a level: six rounds, their noses red
          const rz = -9.6 + r * 2.6;
          for (const sx of [-1, 1]) {
            box(d, 0.25, 2.3, 0.25, PAL.steel, 8 + sx * 3.6, Y + 1.15, rz);
            box(d, 0.25, 0.2, 1.9, PAL.steel, 8 + sx * 3.6, Y + 0.1, rz);
          }
          for (let k = 0; k < 6; k++) {
            const my = Y + 0.55 + Math.floor(k / 3) * 0.85,
              mz = rz - 0.62 + (k % 3) * 0.62;
            hcyl(d, 0.27, 5.6, PAL.white, 7.7, my, mz, 0, 10);
            const n = cyl(d, 0.03, 0.27, 0.9, 10, PAL.red, 10.95, my, mz);
            n.rotation.z = -Math.PI / 2;
            box(d, 0.5, 0.62, 0.06, PAL.dark, 5.1, my, mz);
          }
        }
        tankV(d, 16.4, Y, -15.5, 1.4, 5, PAL.white);
        tankV(d, 16.4, Y, -11.6, 1.4, 5, PAL.teal);
        pipeRun(
          d,
          [
            [16.4, Y + 0.5, -9.9],
            [16.4, Y + 0.5, -8.4],
            [16.4, Y - 1.2, -8.4]
          ],
          0.18,
          PAL.teal
        ); // coolant: down through the deck
        forklift(d, 15.4, Y, -4.6, 2.8);
        drums(d, 17.6, Y, 4.4, 4, PAL.blue);
        reel(d, 4.6, Y, 8.4, 1.2, 0.2);
        if (lvl >= 2) crane(g, 15.6, Y, 14.6, 20, PAL.orange);
        if (lvl >= 3) {
          lampPost(d, 18.6, Y, -3.6, 5);
          lampPost(d, -18.6, Y, 3.6, 5);
          box(d, 3.2, 2.4, 2.4, PAL.green, 11.4, Y + 1.2, 16.6);
        }
        // the machine's spares, in its own colours: hidden until it is at the base (IRON.update shows the node)
        const C = FRAME_PAL,
          sp = node(g, 'ironparts', 0, 0, 0, true);
        sp.visible = false;
        box(sp, 8.4, 0.3, 3.4, PAL.dark, 11.6, Y + 0.15, 5.6);
        prism(
          sp,
          [
            [7.8, 4.4],
            [15.4, 5.6],
            [8.2, 6.8]
          ],
          Y + 0.3,
          1.0,
          C.hull
        );
        prism(
          sp,
          [
            [8.6, 5.0],
            [11.6, 5.5],
            [8.8, 6.2]
          ],
          Y + 1.3,
          0.25,
          C.shade
        ); // a spare forearm blade on its pallet
        for (let k = 0; k < 3; k++) {
          const m = box(sp, 4.6, 0.4, 2.8, k % 2 ? C.shade : C.hull, 9.6 + k * 0.45, Y + 2.0 + k * 0.55, 10.6);
          m.rotation.z = 0.55;
        }
        for (const s of [-1, 1]) strut(sp, [8.2, Y, 10.6 + s * 1.1], [11.2, Y + 4.2, 10.6 + s * 1.1], 0.14, PAL.steel); // chest plates on a rack
        prism(
          sp,
          [
            [13.2, 8.6],
            [17.4, 9.4],
            [17.0, 11.4],
            [13.6, 11.8]
          ],
          Y + 0.25,
          0.5,
          C.hull
        );
        prism(
          sp,
          [
            [13.8, 9.2],
            [16.2, 9.7],
            [16.0, 10.9],
            [14, 11.2]
          ],
          Y + 0.75,
          0.3,
          C.frame
        );
        box(sp, 4.6, 0.25, 3.6, PAL.dark, 15.3, Y + 0.125, 10.2); // a shin plate lying flat
        fPlate(
          sp,
          [
            [10.4, Y + 0.3],
            [13.2, Y + 0.3],
            [14.4, Y + 1.2],
            [12.2, Y + 2.3],
            [10.2, Y + 1.9]
          ],
          1.9,
          C.hull,
          2.9
        );
        cyl(sp, 0.9, 0.9, 0.6, 12, C.joint, 16.6, Y + 0.3, 7.4);
        cyl(sp, 0.9, 0.9, 0.6, 12, C.joint, 16.9, Y + 0.9, 7.6); // a head's shell, joint rings
      });
    }
  }
};
/* The space elevator: the tether's anchor in one quadrant (a drum, a collar, four buttresses), the tether itself — a
   ribbon going up out of sight, lit at intervals — and two climbers on it (dynamic nodes `climber`: js/main.js
   runs them up and down, userData lo / hi). Round it a cargo terminal, a control tower, a dish. */
MODULES.elevator = {
  name: 'Space elevator',
  build(g, d, lvl) {
    const ax = -8.5,
      az = -8.5,
      ch = 5 + lvl,
      cy = Y + 3.7 + ch,
      top = cy + 7 + lvl * 2,
      TH = 1500;
    stg(() => {
      cyl(d, 6.0, 6.6, 3.2, 16, PAL.white, ax, Y + 1.6, az);
      cyl(d, 6.3, 6.3, 0.5, 16, PAL.dark, ax, Y + 3.45, az);
      cyl(d, 3.0, 5.2, ch, 12, PAL.steel, ax, Y + 3.7 + ch / 2, az);
      cyl(d, 3.4, 3.4, 0.6, 12, PAL.orange, ax, cy + 0.3, az);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        box(d, 0.5, 1.6, 0.9, PAL.dark, ax + Math.cos(a) * 6.15, Y + 1.5, az + Math.sin(a) * 6.15).rotation.y = -a;
      } // hatches round the drum
    });
    stg(() => {
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1]
      ])
        lattice(
          d,
          [ax + sx * 5.3, Y + 3.5, az + sz * 5.3],
          [ax + sx * 1.9, top, az + sz * 1.9],
          1.4,
          0.7,
          PAL.white,
          5,
          0.09
        ); // off the drum's rim: the walkways stay clear
      cyl(d, 3.1, 3.1, 0.7, 12, PAL.dark, ax, top, az);
      cyl(d, 1.2, 2.4, 2.2, 10, PAL.steel, ax, top + 1.4, az);
    }, true);
    stg(() => {
      // the tether and what rides it
      const t = node(g, 'tether');
      box(t, 1.2, TH, 0.14, PAL.dark, ax, top + TH / 2, az);
      box(t, 0.26, TH, 0.3, PAL.steel, ax, top + TH / 2, az);
      for (const y of [70, 130, 200, 290, 400, 540]) {
        box(t, 1.9, 0.5, 0.7, PAL.orange, ax, y, az);
        redLight(ax, y + 0.45, az + 0.5);
      }
      [1, -1].forEach((s, k) => {
        const c = node(g, 'climber', ax, top + 4, az + s * 1.0, true);
        c.userData.lo = top + 4;
        c.userData.hi = 620;
        c.userData.ph = k * 0.5;
        box(c, 2.6, 3.2, 1.5, PAL.white, 0, 0, 0);
        box(c, 2.7, 0.8, 1.6, WIN_LIT, 0, 0.7, 0);
        box(c, 2.8, 0.3, 1.7, PAL.orange, 0, -1.6, 0);
        box(c, 2.4, 2.3, 1.4, kpick(BOX_COLS), 0, -2.9, 0); // the load slung under it
        for (const y of [-1.1, 1.1]) hcyl(c, 0.34, 2.9, PAL.black, 0, y, -s * 0.72, 0, 8); // the rollers that grip the ribbon
      });
    }, true);
    stg(() => {
      shed(d, 9.5, Y, -10.5, 13, 10, 6 + lvl, PAL.pipe);
      box(d, 9.5, 0.5, 2.2, PAL.steel, -0.2, Y + 3.2, -10.5);
      for (const x of [2.5, -2.5]) strut(d, [x, Y, -10.5], [x, Y + 3, -10.5], 0.14, PAL.steel);
    }); // the cargo terminal, its conveyor to the anchor
    stg(() => {
      tower(d, 12, Y, 10.5, 9 + lvl * 2, 5);
      dishBig(g, -11.5, Y, 11, 2.2 + lvl * 0.4);
    });
    if (lvl >= 2)
      stg(() => {
        mast(g, d, 16.5, Y, -4.2, 20 + lvl * 3);
        tankV(d, -15.5, Y, 5, 1.8, 4.2, PAL.white);
        tankV(d, -15.5, Y, 9.1, 1.8, 3.6, PAL.pipe);
      });
    if (lvl >= 3) stg(() => crane(g, 15.5, Y, 16, 22, PAL.yellow), true);
    stg(() => {
      stackYard(d, 10.5, Y, 4.8, 2, 2, lvl);
      forklift(d, 3.6, Y, -4, 0.6);
      forklift(d, 5.2, Y, 11, -1.1);
      drums(d, -4, Y, 13.5, 4, PAL.blue);
      reel(d, -6.5, Y, 16.5, 1.1, 0.4);
      lampPost(d, 3.8, Y, 3.4, 5);
      lampPost(d, 17.5, Y, -17.5, 4.6);
      lampPost(d, -17.5, Y, 17.5, 4.6);
      lampPost(d, 4, Y, 17.5, 4.6);
    });
  }
};
/* The submarine's pen: a long pier on the sea side with the boat alongside it (the dynamic node `sub`: she rides the
   sea and goes under in a raid — js/main.js, js/raid.js), a workshop hall, a weapons store behind blast walls, a
   crane; from level 2 portal frames over the berth with lamps hung from them. */
MODULES.subpen = {
  name: 'Submarine pen',
  build(g, d, lvl) {
    const pw = 36 + lvl * 3,
      dd = 8,
      zb = H - 3 + dd + 5.4,
      hw = 14 + lvl,
      hx = -2.3 - hw / 2;
    stg(() => pier(node(g, 'pier'), pw, dd), true);
    stg(() => hangar(d, hx, Y, -9.7, hw, 14, 7));
    stg(() => {
      // the weapons store: a bunker, blast walls, spare rounds on a cradle
      block(d, 11, Y, -12, 11, 3.4, 7, 1, PAL.sand);
      box(d, 11.6, 0.3, 7.6, PAL.dark, 11, Y + 3.5, -12);
      box(d, 0.6, 2.8, 9, PAL.dark, 4.2, Y + 1.4, -11.5);
      box(d, 13, 2.8, 0.6, PAL.dark, 10.8, Y + 1.4, -6.8);
      box(d, 5.4, 0.3, 3, PAL.steel, 11.5, Y + 0.5, -4.2);
      for (let k = 0; k < 4; k++) hcyl(d, 0.32, 5, k % 2 ? PAL.white : PAL.olive, 11.5, Y + 1.0, -5.25 + k * 0.7, 0, 8);
    });
    stg(() => {
      crane(g, 14, Y, 15.5, 22 + lvl * 2, PAL.yellow);
      if (lvl >= 3) crane(g, -15, Y, 15.5, 22, PAL.orange);
    }, true);
    if (lvl >= 2)
      stg(() => {
        // portal frames over the berth: piles out in the sea, a beam, lamps under it
        const n = lvl,
          z0 = H - 3 + dd - 1.2,
          z1 = zb + 6.5,
          yb = 15;
        for (let k = 0; k < n; k++) {
          const x = (k - (n - 1) / 2) * 13;
          cyl(d, 0.5, 0.5, yb - 5.5, 8, PAL.yellow, x, 5.5 + (yb - 5.5) / 2, z0);
          cyl(d, 0.6, 0.6, yb + 11, 8, PAL.splash, x, (yb - 11) / 2, z1);
          cyl(d, 0.7, 0.7, 3, 8, PAL.yellow, x, yb - 1.5, z1);
          box(d, 0.9, 1.0, z1 - z0 + 1.4, PAL.yellow, x, yb + 0.5, (z0 + z1) / 2);
          lampHung(d, x, yb - 0.1, zb - 2.5, 0.9);
          lampHung(d, x, yb - 0.1, zb + 2.5, 0.9);
        }
      }, true);
    stg(() => {
      submarine(g, -1, zb, 44);
      tankV(d, 16, Y, 5, 1.9, 4.4, PAL.white);
      tankV(d, 16, Y, 9.4, 1.9, 3.8, PAL.pipe);
      pipeRun(
        d,
        [
          [16, Y + 0.4, 11.6],
          [16, Y + 0.4, H - 1],
          [16, 6.3, H - 1],
          [pw / 2 - 5, 6.3, H - 3 + dd - 2.4]
        ],
        0.2,
        PAL.yellow
      ); // fuel, its line out to the pier
      forklift(d, 3.5, Y, 4, 0.3);
      drums(d, -15.5, Y, 5, 4, PAL.red);
      drums(d, -13.2, Y, 5.2, 4, PAL.blue);
      for (let k = 0; k < lvl; k++) container(d, -4.6, Y + k * 2.6, 12.5, Math.PI / 2, kpick(BOX_COLS));
      for (const s of [-1, 1]) box(d, 2.4, 1.0, 1.4, PAL.sand, s * (pw / 2 - 6), 6.0, H + 1.2);
      for (const x of [hx - 0.8, hx + 0.8]) deckLine(d, x, -2.6, x, 17.5, 0.22, PAL.dark, Y + 0.03); // the rails from the hall to the pier's edge, a trolley on them with a round
      box(d, 2.6, 0.5, 6.4, PAL.yellow, hx, Y + 0.45, 7);
      hcyl(d, 0.42, 5.6, PAL.white, hx, Y + 1.15, 7, 2, 10);
      cyl(d, 0.44, 0.44, 0.5, 10, PAL.orange, hx, Y + 1.15, 9.6).rotation.x = Math.PI / 2;
      box(d, 4.4, 2.2, 2.6, PAL.green, 4.5, Y + 1.1, 12.5);
      box(d, 1.2, 1.0, 1.0, PAL.steel, 4.5, Y + 2.7, 12.5);
      reel(d, 8.6, Y, 10.5, 1.2, 0.3);
      reel(d, 9.2, Y, 14.2, 0.9, 1.1); // the shore power set, cable reels
      box(d, 3.2, 0.14, 3.2, PAL.dark, -15, Y + 0.07, 12.5);
      for (let k = 0; k < 4; k++)
        cyl(
          d,
          0.32,
          0.32,
          1.5,
          8,
          k % 2 ? PAL.yellow : PAL.white,
          -15.9 + (k % 2) * 1.8,
          Y + 0.9,
          11.6 + (k >> 1) * 1.8
        ); // air bottles
      lampPost(d, -18.6, Y, -2.8, 4.6);
      lampPost(d, 3.8, Y, 3.4, 4.6);
      lampPost(d, 18.6, Y, -18.6, 4.6);
    });
  }
};
/* The training ground (the chain Proving Ground opens it; the user, 2026-12-04). The levels differ plainly (the user: too alike at first):
   1 — a one-storey schoolhouse, a low drill tower with its climbing wall, an obstacle course;
   2 — a school of three floors, the tower twice as high with a wall blackened by fires and a fire pan at its foot, a range behind the
       course, a helicopter's hull on a frame to practise getting out of;
   3 — a floor more and a watch cab on the school's roof, flags before it, the tower higher still, a hoist portal over the hull, a pool
       to practise ditching in, moving targets and a range hut, a simulator hall with its dome.
   A quadrant each: the walkways stay clear. */
MODULES.academy = {
  name: 'Training ground',
  build(g, d, lvl) {
    const L1 = lvl === 1,
      fl = L1 ? 1 : 1 + lvl,
      sw = L1 ? 10 : 15,
      sd = L1 ? 8 : 12,
      sx = L1 ? -12 : -11,
      sz = L1 ? -12 : -11,
      bh = fl * 3.4,
      zf = sz + sd / 2;
    const th = L1 ? 9 : 13 + lvl * 4,
      tx = 11,
      tz = -11,
      nf = Math.floor(th / 4.25),
      fx = 11,
      fz = 8.6;
    stg(() => {
      const r = block(d, sx, Y, sz, sw, bh, sd, fl);
      if (!L1) roofPlant(d, sx + 4.5, r, sz + 4);
      flood(sx, Y + Math.min(bh, 6) - 0.8, zf + 0.3);
      box(d, 5, 0.12, 2.2, PAL.steel, sx, Y + 3.1, zf + 1.2);
      for (const x of [sx - 2.2, sx + 2.2]) strut(d, [x, Y, zf + 2.1], [x, Y + 3.05, zf + 2.1], 0.09, PAL.steel); // the school, a porch over its door
      if (lvl >= 3) {
        tower(d, -15.5, r, -14, 3.2, 3.6);
        for (let k = 0; k < 3; k++) {
          const x = -17.4 + k * 1.3;
          strut(d, [x, Y, -3.3], [x, Y + 7, -3.3], 0.06, PAL.white);
          box(d, 1.1, 0.7, 0.05, [PAL.orange, PAL.white, PAL.teal][k], x + 0.6, Y + 6.5, -3.3);
        }
      }
    }); // a watch cab on the roof, flags before the door
    stg(() => {
      // the drill tower
      for (const [ax, az] of [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1]
      ])
        strut(d, [tx + ax * 3, Y, tz + az * 3], [tx + ax * 3, Y + th, tz + az * 3], 0.22, PAL.steel);
      for (let k = 1; k <= nf; k++) {
        const y = Y + (k * th) / nf;
        box(d, 6.7, 0.22, 6.7, k === nf ? PAL.steel : PAL.dark, tx, y, tz);
        if (k < nf) railing(d, rect(tx, tz, 6.5, 6.5), y + 0.11, PAL.yellow);
      }
      for (let k = 0; k < nf; k++) {
        const y0 = Y + (k * th) / nf,
          y1 = Y + ((k + 1) * th) / nf;
        strut(d, [tx - 3, y0, tz + (k % 2 ? 3 : -3)], [tx - 3, y1, tz + (k % 2 ? -3 : 3)], 0.09, PAL.steel);
      } // braces up its west face
      box(d, 0.25, th, 6.4, PAL.orange, tx + 3.1, Y + th / 2, tz); // the wall they climb
      for (let k = 0; k < th / 1.6 - 1; k++)
        box(d, 0.3, 0.16, 0.3, PAL.dark, tx + 3.3, Y + 1.2 + k * 1.6, tz - 2 + ((k * 1.7) % 4.4));
      box(d, 0.3, 0.3, 3.4, PAL.steel, tx - 1.5, Y + th - 0.4, tz + 4.4);
      strut(d, [tx - 1.5, Y + th - 0.5, tz + 5.9], [tx - 1.5, Y + 0.1, tz + 5.9], 0.035, PAL.black); // the rope down from the top
      redLight(tx, Y + th + 0.5, tz);
      if (!L1) {
        box(d, 6.4, th * 0.55, 0.25, PAL.dark, tx, Y + th * 0.275, tz - 3.1); // a wall blackened by the fires, the fire pan
        cyl(d, 1.9, 2.1, 0.32, 16, PAL.dark, 5.2, Y + 0.16, -14.8);
        cyl(d, 1.6, 1.6, 0.06, 16, PAL.black, 5.2, Y + 0.34, -14.8);
        fireMonitor(d, 4.6, Y, -8.6, -1.2);
      }
    }, true);
    stg(() => {
      // the course; from level 2 the range behind it
      box(d, 3.4, 2.1, 0.3, PAL.olive, -15, Y + 1.05, 5.2); // a wall to get over
      for (const x of [-11.6, -9.2]) for (const z of [3.6, 6.8]) strut(d, [x, Y, z], [x, Y + 0.7, z], 0.07, PAL.steel);
      box(d, 2.8, 0.08, 3.6, PAL.sand, -10.4, Y + 0.72, 5.2); // a net to crawl under
      for (const x of [-7.4, -4.2]) strut(d, [x, Y, 5.2], [x, Y + 1.0, 5.2], 0.09, PAL.steel);
      box(d, 3.6, 0.22, 0.28, PAL.sand, -5.8, Y + 1.05, 5.2); // a beam to walk
      if (L1) return;
      box(d, 11, 3.2, 0.5, PAL.steel, -10, Y + 1.6, 18.3);
      for (let k = 0; k < 5; k++) {
        const x = -14 + k * 2;
        strut(d, [x, Y, 17.5], [x, Y + 0.9, 17.5], 0.05, PAL.dark);
        box(d, 0.9, 1.3, 0.08, PAL.white, x, Y + 1.5, 17.5);
        box(d, 0.42, 0.42, 0.1, PAL.red, x, Y + 1.55, 17.47);
      }
      deckLine(d, -15.5, 10, -4.5, 10, 0.25, PAL.yellow, Y + 0.03); // the firing line
      drums(d, -4.4, Y, 14, 4, PAL.blue);
      if (lvl >= 3) {
        box(d, 10.5, 0.16, 0.3, PAL.dark, -10, Y + 0.08, 14.6);
        for (const x of [-13.2, -8.6, -6.1]) {
          box(d, 0.5, 0.3, 0.5, PAL.steel, x, Y + 0.3, 14.6);
          box(d, 0.8, 1.2, 0.08, PAL.orange, x, Y + 1.05, 14.6);
        } // targets that run on a rail
        box(d, 2.6, 2.4, 2.2, PAL.white, -17.6, Y + 1.2, 12);
        box(d, 2.0, 0.8, 0.1, WIN_LIT, -17.6, Y + 1.6, 13.13);
        box(d, 3.0, 0.16, 2.6, PAL.steel, -17.6, Y + 2.48, 12);
      } // the range hut
    });
    if (lvl >= 2)
      stg(() => {
        // a hull to get out of: no rotor, no gear — it never flew
        deckRing(d, fx, fz, 4.6, 4.95, PAL.yellow, Y + 0.03);
        for (const ax of [-2.4, 2.4])
          for (const az of [-1.0, 1.0]) strut(d, [fx + ax, Y, fz + az], [fx + ax, Y + 1.5, fz + az], 0.14, PAL.steel);
        box(d, 6.4, 0.18, 2.8, PAL.steel, fx, Y + 1.5, fz);
        box(d, 7.4, 2.3, 2.5, PAL.orange, fx, Y + 2.75, fz);
        box(d, 1.5, 1.1, 2.56, WIN_DARK(), fx + 2.6, Y + 3.1, fz);
        box(d, 1.7, 1.6, 2.6, PAL.dark, fx - 0.6, Y + 2.6, fz);
        box(d, 4.2, 0.8, 0.8, PAL.orange, fx - 5.7, Y + 3.3, fz);
        box(d, 0.9, 1.9, 0.22, PAL.orange, fx - 7.4, Y + 4.2, fz);
      }, true);
    if (lvl >= 3)
      stg(() => {
        // a hoist over the hull: the winch drill
        for (const az of [-3.6, 3.6]) strut(d, [fx + 1, Y, fz + az], [fx + 1, Y + 8.5, fz + az], 0.2, PAL.yellow);
        box(d, 0.5, 0.5, 8, PAL.yellow, fx + 1, Y + 8.6, fz);
        box(d, 0.9, 0.6, 0.9, PAL.dark, fx + 1, Y + 8.1, fz);
        strut(d, [fx + 1, Y + 7.8, fz], [fx + 1, Y + 4, fz], 0.04, PAL.black);
      }, true);
    if (lvl >= 3)
      stg(() => {
        shed(d, 9.6, Y, 16.6, 11, 5, 5.2, PAL.sand);
        radome(d, 16.2, Y + 0.1, 14.2, 1.7);
      }); // the simulators
    if (lvl >= 3)
      stg(() => {
        // the pool to ditch in, a hull's cabin on a davit over it
        box(d, 5.6, 1.5, 4.0, PAL.steel, 15.6, Y + 0.75, -4.9);
        box(d, 5.0, 0.1, 3.4, PAL.teal, 15.6, Y + 1.52, -4.9);
        strut(d, [18.9, Y, -4.9], [18.9, Y + 5, -4.9], 0.16, PAL.yellow);
        box(d, 3.6, 0.3, 0.3, PAL.yellow, 17.3, Y + 5, -4.9);
        strut(d, [15.8, Y + 4.9, -4.9], [15.8, Y + 3.6, -4.9], 0.04, PAL.black);
        box(d, 2.0, 1.4, 1.7, PAL.orange, 15.8, Y + 2.9, -4.9);
      });
    stg(() => {
      windsock(d, 3.2, Y, 17.6);
      lampPost(d, 17.5, Y, -17.5, 4.6);
      lampPost(d, -17.5, Y, 17.5, 4.6);
      lampPost(d, 3.6, Y, 3.6, 5);
      if (!L1) {
        forklift(d, 4.2, Y, -3.8, 0.5);
        pipeStack(d, -3.6, Y, -17.6, 3, 3);
        lampPost(d, 17.5, Y, 17.5, 4.6);
        lampPost(d, -3.6, Y, -3.4, 5);
      }
    });
  }
};
const MODULE_KEYS = Object.keys(MODULES);
/* a covered bridge between two blocks at height y, from (x0, z0) to (x1, z1): straight, or a dog-leg (x first) */
function skyBridge(p, x0, z0, x1, z1, y) {
  const seg = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az),
      alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    box(p, alongX ? L + 2.4 : 2.4, 2.6, alongX ? 2.4 : L + 2.4, PAL.white, (ax + bx) / 2, y + 1.3, (az + bz) / 2);
    box(p, alongX ? L : 2.5, 1.0, alongX ? 2.5 : L, WIN_LIT, (ax + bx) / 2, y + 1.5, (az + bz) / 2);
  };
  if (x0 === x1 || z0 === z1) seg(x0, z0, x1, z1);
  else {
    seg(x0, z0, x1, z0);
    seg(x1, z0, x1, z1);
  }
}

/* how many building stages a module's first level has (its platform's three included): counted once, by running the
   builders with every stage skipped */
const STAGE_N = {};
function stageCount(key) {
  if (STAGE_N[key]) return STAGE_N[key];
  const g = new THREE.Group();
  Object.assign(KIT, {
    root: g,
    drop: null,
    flood: [],
    red: [],
    green: [],
    flares: [],
    pads: [],
    seed: 1,
    n: 0,
    upto: -1,
    work: null,
    boxes: null,
    deck: false,
    bare: new Set()
  });
  MODULES[key].build(g, platformBase(g), 1, {});
  return (STAGE_N[key] = KIT.n);
}
/* the building stage of a job: 0 … stages − 1 as its time runs down */
function stageOf(key, job) {
  const n = stageCount(key);
  return Math.min(n - 1, Math.max(0, Math.floor((1 - job.left / job.total) * n)));
}

/* A platform with a module of a level on it. Its dynamic nodes are found by name; its lights are its own
   (disposePlatform takes them out of NAV_MATS again). o: { seed (its cell's: the same look every time), upto (a
   platform under construction: stages 0..upto, the last in scaffolding; a works barge alongside until the deck is on, then two tower cranes), works (an upgrade
   under way: the standing model with its two biggest structures in scaffolding and the tower cranes), well } */
function buildPlatform(key, lvl, o) {
  o = o || {};
  const g = new THREE.Group(),
    nav0 = NAV_MATS.length,
    site = o.upto != null;
  Object.assign(KIT, {
    root: g,
    drop: null,
    flood: [],
    red: [],
    green: [],
    flares: [],
    pads: [],
    seed: o.seed | 0 || 1,
    n: 0,
    upto: site ? o.upto : Infinity,
    work: null,
    boxes: o.works ? [] : null,
    deck: false,
    bare: new Set()
  });
  const deck = platformBase(g);
  MODULES[key].build(g, deck, lvl, o);
  const stages = KIT.n;
  kseed(KIT.seed + 99991);
  if (site || o.works) {
    const sc = node(g, 'works');
    // scaffolding goes round one structure, not round a stage that is spread over the deck (a yard, a pipe rack)
    const one = (b, k) => {
      b.getSize(_vs);
      return !KIT.bare.has(k) && (k <= 2 || (_vs.x < 24 && _vs.z < 24 && _vs.x * _vs.z < 420));
    };
    if (site && KIT.work && o.upto > 0 && one(KIT.work, o.upto)) scaffold(sc, KIT.work);
    if (o.works)
      for (const b of KIT.boxes
        .filter(b => b.k > 2 && one(b.box, b.k) && b.box.max.y - Math.max(b.box.min.y, MAIN_Y) > 4)
        .sort((a, b) => vol(b.box) - vol(a.box))
        .slice(0, 2))
        scaffold(sc, b.box);
    // the works: a barge with its crane until the main deck is on, then tower cranes standing off two of its edges
    if (site && o.upto <= 2) barge(g, -36, 34, 0.5);
    else {
      const top = Y + (o.works ? 54 : 44);
      towerCrane(g, H + 1.7, 12, top);
      towerCrane(g, 12, -H - 1.7, top - 6);
    }
  }
  const lit = lampPools(g, KIT.flood, [key, lvl, KIT.seed, site ? o.upto : '', o.works ? 1 : 0].join('|'));
  navLights(g, KIT.flood, null, 3.0);
  if (KIT.green.length) navLights(g, KIT.green, null, 1.3);
  if (KIT.red.length) navLights(g, KIT.red, { period: 1.6, duty: 0.5, phase: krand(0, 1) }, 2.6, { day: true });
  navLights(
    g,
    g.userData.legs.map(l => [l[0], 9, l[1], 0xfff0d0]),
    { period: 4, duty: 0.12, phase: krand(0, 1) },
    2.0
  );
  LAMP.list = lit.list;
  LAMP.root = g;
  modelDone(g);
  LAMP.list = LAMP.root = null;
  if (lit.mesh) g.add(lit.mesh); // the lamps' light baked into the vertices; their pools on the decks
  const P = {
    group: g,
    key,
    lvl,
    legs: g.userData.legs,
    flares: KIT.flares,
    pads: KIT.pads,
    drop: KIT.drop,
    cranes: [],
    radars: [],
    hoists: [],
    climbers: [],
    dishes: [],
    turrets: [],
    ships: [],
    stage: site ? o.upto : null,
    stages,
    works: !!o.works,
    deck: KIT.deck,
    gates: [0, 1, 2, 3].map(k => g.getObjectByName('gate' + k) || null),
    navMats: NAV_MATS.slice(nav0)
  };
  g.traverse(n => {
    if (n.name === 'crane') P.cranes.push({ node: n, yaw: n.rotation.y, tgt: n.rotation.y, wait: krand(2, 15) });
    else if (n.name === 'radar') P.radars.push(n);
    else if (n.name === 'hoist')
      P.hoists.push({
        node: n,
        line: n.getObjectByName('hline'),
        block: n.getObjectByName('hblock'),
        lo: n.userData.lo,
        hi: n.userData.hi,
        ph: krand(0, 1)
      });
    else if (n.name === 'ship') P.ships.push({ node: n, yaw: n.rotation.y });
    else if (n.name === 'sub') P.ships.push({ node: n, yaw: n.rotation.y, sub: true, dive: 0 });
    else if (n.name === 'climber')
      P.climbers.push({ node: n, lo: n.userData.lo, hi: n.userData.hi, ph: n.userData.ph });
    else if (n.name === 'dish') P.dishes.push({ node: n, yaw: n.rotation.y, tgt: n.rotation.y, wait: krand(5, 30) });
    else if (n.name === 'turret')
      P.turrets.push({
        node: n,
        gun: n.getObjectByName('gun'),
        yaw: n.rotation.y,
        tgt: n.rotation.y,
        wait: krand(3, 12)
      });
  });
  return P;
}
const _vs = new V3(),
  vol = b => {
    b.getSize(_vs);
    return _vs.x * _vs.y * _vs.z;
  };
function disposePlatform(P) {
  for (const m of P.navMats) {
    const i = NAV_MATS.indexOf(m);
    if (i >= 0) NAV_MATS.splice(i, 1);
    m.dispose();
  }
  P.group.removeFromParent();
  disposeTree(P.group);
}
