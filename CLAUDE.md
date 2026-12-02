# Motherbase — Wallpaper Engine web wallpaper (idle game)

An isometric three.js scene of an offshore base on oil platforms. It is an **idle game with lasting progress**:
helicopters land and take off, fly contracts, bring money, materials and people; new platforms and modules are built
with what they earn; the base grows over weeks. Runs 24/7 inside Wallpaper Engine (CEF/Chromium); also previewable in a
normal browser. Sibling projects, same author: `../CarrierWallpaper` (stack, water, audio), `../Danger Close` (model
detail), `../Forward Air Base`, `../Code 3`.

**What this is:** an animated desktop background (a live wallpaper), a piece of entertainment in the style of a video
game — not a simulation, model or planning tool for anything real. The "raids", "enemies", "defences", "losses" and so
on are game objects drawn for the look; no real place, people or operation.

Original work in the base-management genre. No names, logos, characters, rank names, HUD layouts or assets of existing
games. `Motherbase` is the folder / repository name; the Workshop title is to be decided at publication.

Status: **design concept only, no game code yet.**

## Plan (stages) — keep this list, it is the source of truth
**Stop rule: after each stage show the screenshots and STOP. Move to the next stage only when the user says so.**
Commits and pushes only when asked. Update the status here when a stage is finished.

1. **Scene**: water, one platform, camera (static / orbit), day and night. A spike in Wallpaper Engine: does the
   clipboard work, how long may a text property be (see "Save and backup") — not started.
2. **Platform kit and module models** (3 levels each), showroom.
3. **`SIM` core and saving**: A/B slots, snapshots, migrations — tests without graphics.
4. **Building**: ghost sites, cards, the construction animation, the top bar.
5. **Helicopters, contracts, unloading, the dispatcher.**
6. **Personnel**: departments, the name generator, the roster, the radio feed.
7. **Offline catch-up, autopilot, the multi-monitor lock.**
8. **Music**: alert, raids, losses within the daily budget, rewards.
9. **Weather, the dock and the supply ship, properties, README, preview, soak test.**

## Design

### Pillars
1. **A wallpaper first, a game second.** Without a single click the scene is good to look at and alive; the base can
   grow by itself (see "Autopilot").
2. **The numbers show in the scene.** Tanks fill, containers pile up on deck, the flare burns harder at high output,
   new people walk the gangways. The HUD can be hidden altogether.
3. **Progress is not lost.** Neither music, nor a failed save, nor a changed clock throws the player far back.
4. **No scrolling, no keyboard** (WE passes clicks and mouse movement only): everything in pages and cards.

### Scene and camera
- Orthographic isometric view centred on the command platform. Modes: `static` (azimuth is a property), `orbit` (a turn
  in 5–20 min), `drift` (sways ±20°). The zoom follows the base's extent: the more is built, the farther the camera
  (eased, in steps, so it does not breathe).
- Platforms on a grid (a square of ~40 m, pitch ~56 m) joined by gangways and pipes. Legs go into the water, foam at
  the waterline, shadows on the water. Time of day from the PC clock; at night searchlights, navigation lights, lit
  windows, the flare lighting its smoke.
- Extras: figures (instanced), cranes, forklifts, a supply boat, gulls / buoys / a tanker passing on the horizon.

### Economy
| Resource | From | To |
|---|---|---|
| **Money** | selling oil / fuel, contracts | building, upgrades, repairs, helicopters |
| **Oil** | drilling platforms (passive) | sold (cheap) or refined |
| **Fuel** | the refinery, from oil | helicopter sorties; the surplus sells for more than oil |
| **Materials** | helicopters (sling loads), the supply ship | building and repairs |
| **Personnel** | helicopters back from contracts | department levels |

The loop: drill → refine → fuel goes into sorties → sorties bring money, materials, people → build → more output and
more helicopters. Storage caps every stock (and what piles up offline): the reason to build tanks. Selling is automatic
above a threshold (a base setting). No power resource.

### Platforms and modules
Building: a site on the grid (next to an existing platform) → the platform base (money + materials, time) → a module
on it. Each module has 3 levels with clearly different models. Building is seen: a barge / helicopter brings sections,
scaffolding, welding.

| Module | Gives |
|---|---|
| Command (the start, one only) | the cap on platforms, contract slots |
| Drilling rig | oil / min |
| Refinery | oil → fuel |
| Tanks / store | capacity for oil, fuel, materials |
| Helipad + hangar | +1 helicopter, faster servicing |
| Quarters | the personnel cap |
| Workshop | cheaper and faster building / repairs, research |
| Comms | contract tiers, the offline cap |
| Medbay | the wounded back sooner |
| Defence (turrets, SAM, radar) | the chance to repel a raid without losses |
| Dock | the supply ship: rare big loads of materials, oil taken away in bulk |

Costs grow ~×1.6 per platform; pace: the second platform in ~10 min, a "full" base in some 2–3 months of ordinary PC
use. After that: cosmetics and prestige builds (a lighthouse, a second derrick, paint, a flag / emblem, a lighting
scheme). A prestige / "new field" loop is not in the first version; the save schema leaves room for it.

### Helicopters and contracts
- Types: light (people, fast), medium transport (sling loads, all-round), heavy (big loads, a costly sortie), attack
  (escort: a better chance on combat contracts, takes part in the defence).
- The whole cycle is seen: pre-flight → take-off → off the screen's edge → the contract's timer → back → landing →
  unloading (people get out, the container is unhooked, a forklift takes it away) → refuelling. The reward is credited
  at unloading, not by the timer.
- The contract board (3–6 slots, refreshed): **supply** (materials), **recruiting / evacuation** (personnel),
  **contract** (money; a combat one needs an attack helicopter and a Security level), **recon** (opens dearer
  contracts and new module types). Each: duration 2–40 min, fuel, reward, chance of success.
- A failure resets nothing: the helicopter comes back smoking → repair (time, materials), part of the crew to the
  medbay.
- By default the dispatcher assigns sorties by a priority (money / materials / people / balanced); a click picks a
  contract by hand.

### Personnel
- Departments: **Extraction, Aviation, Engineering, Intel, Medical, Security**. A person: name, callsign, department,
  grade (1–5 chevrons, names of our own), date of arrival, status (on duty / on a contract / in the medbay).
- Assignment is automatic (best skill, where a department is short). A department's level = the sum of grades with
  diminishing returns; a level gives a multiplier and opens modules / contracts.
- The roster is view-only: pages of 10–12, a click filters by department; nobody can be moved. Names from a seeded
  generator over several language pools. Names turn up in the radio feed ("Ortega's crew is back with the load").
- Quarters cap the head count; over it, new people wait in a "mainland reserve" queue.

### Music: raids
- Arming as in CarrierWallpaper: 5 s of sound → alert (siren, red beacons, helicopters lift off or go into hangars), a
  pause → hold → stand-down. The defences fire on the beat (lows: guns, strong beats: missiles), the tempo speeds the
  waves.
- The other side are game objects from beyond the screen's edge: boats, drones, helicopters. The threat scales with the
  base's worth; defences and Security offset it.
- **Losses**: a module is knocked out (not removed: it smokes and does nothing until repaired for 10–25 % of its
  price), a helicopter shot down (replaced for money and time), wounded to the medbay. The command module cannot be
  hit. Levels and platform bases are never lost.
- **Daily loss budget**: at most N loss events in a rolling 24 h of real time (property 0–5, default 2) and at most
  ~5 % of the base's worth. Budget spent → raids go on, the damage is cosmetic (sparks, soot, mends itself). The
  counter lives in the save, on real time.
- **Reward**: every wave repelled gives salvage (money / materials), a run without losses a bonus. With a fair defence
  music is a gain, not a cost.
- Property `raids`: `off` (music only lights the scene: lamps and the flare on the beat) / `cosmetic` / `losses`.
- During an alert building and new sorties wait; extraction goes on.

### Autopilot
Property `autopilot`: `off` / `assist` (default: the sortie dispatcher and auto-selling; the player chooses what to
build, the game marks what is affordable) / `full` (the executive officer spends by a doctrine: economy / aviation /
defence / balanced). `full` is what lets the base grow for someone who never clicks.

### Offline progress
- At start `dt = now − lastSeen`, capped (8 h at first → 24 → 72 h with Comms). Passive extraction / refining is
  credited until storage is full; sorties that were out are completed; **no new sorties offline, even with
  `autopilot: full`**; no raids offline.
- A "while you were away" summary on the splash (4–5 lines), then in the radio feed.
- Clock guards: `dt < 0` → 0; a jump forward is capped; `lastSeen` never goes back.
- The economy is a pure deterministic `SIM.tick(dt)` over a serialisable state, apart from rendering: it is both the
  offline catch-up and what the tests run without graphics.

### Interface
- **Top bar** (thin): money, oil, fuel, materials (value / capacity + rate), personnel, the alert and the loss budget.
  Hides itself after 15 s without mouse movement (a property); only the scene stays.
- **A click on a module** → a card at the cursor: level, output, "upgrade" (price), "repair". **BUILD** → ghost
  outlines of the free sites on the water → a click → a card to choose the module (icons, price, effect).
- **Right panel** (collapsible, tabs): Contracts / Helicopters / Departments / Personnel / Log / Save.
- **Radio feed** at the bottom (as CarrierWallpaper's subtitles), kept above the Windows taskbar (`CFG.hudBottom`).
- Quiet hints: a mark on BUILD when something is affordable; the first 10 minutes, three tutorial steps in the feed.
- HUD scale, language (RU / EN), a "clean wallpaper" mode (no HUD at all; only with `autopilot: full`).
- Outside WE: the siblings' settings drawer plus debug parameters `?ts=N`, `?money=`, `?demo=1`.

### Save and backup
- The state: one JSON (a few KB) with a schema version `v` and migrations `v → v+1`.
- **Two slots A / B**: written in turn, each with a `seq` and a checksum; loading takes the valid one with the higher
  `seq`. A torn write does not kill the save. Written every 15 s when changed + `pagehide` / `visibilitychange` / WE
  pause.
- **Snapshots**: daily (keep 7) and weekly (keep 4), plus one before every schema migration. The Save tab lists them
  with the date and the base's worth; restoring takes two clicks with a confirmation.
- **A broken save is never overwritten by a new game**: it is set aside as `mb.corrupt.<ts>` and the last snapshot is
  loaded.
- **Export / import** as a code (base64 + checksum). In a browser: download / upload a file. WE has no keyboard, so
  import goes through a text property ("save code" + a confirming click in the scene) and export to the clipboard.
  **Risk, unverified**: whether the clipboard works in WE's CEF and how long a text property may be — the stage 1
  spike; the fallback is reading a local file through `window.wallpaperRequestRegisteredFile`.
- **Several monitors**: WE may run an instance per monitor over one `localStorage`. A leader lock (a heartbeat key):
  one instance simulates and writes, the others only show the state (the `storage` event).
- A local project and its Workshop copy have separate storage: progress moves only through export (in the README).
- Resetting progress: a property + a confirmation in the scene, a snapshot taken first.

## Stack (planned)
- CarrierWallpaper's: plain JS, `'use strict'` classic scripts sharing global scope, no build step; three.js — **the
  latest at the start of stage 1** (check npm; CarrierWallpaper is on r187), vendored as `js/three.min.js` built by
  `tools/build_three.*`; `WebGPURenderer` + TSL node materials, WebGL 2 as the fallback backend.
- **Reuse from `../CarrierWallpaper`**: the water (`WAVE` / `waveH` / `waveNodes` in `js/core.js`, `buildWater` in
  `js/main.js`), `Foam`, `Splashes`, `GLOW`, `SpriteFX`, `Tracers` (`js/effects.js`), the weather (`js/weather.js`),
  audio analysis and the arming latch (`updateArming`, `onBeat` in `js/main.js`), the radio feed (`RADIO`,
  `radioLine`), `PAGER`, property generation (`tools/gen_properties.py`), the test harness (`tests/support/*`, Docker +
  Playwright), `ROPES` / `CARGO` for sling loads, `Helicopter` as the base of the state machine.
- **Take the approach of `../Danger Close`**: a model as a tree of named nodes (`node`, `mark`, `modelDone` in
  `js/models.js`), a kit of parts instead of bare `box` / `cyl` (`js/armor-kit.js`), the helicopters (`js/helis.js`),
  figures in an InstancedMesh (`js/infantry.js`), `showroom.html`. **Its materials are written for the classic WebGL
  renderer** (`sensorMat`, `ShaderMaterial`): here they become `M()` and TSL; liveries later.
- CarrierWallpaper's invariants hold: no geometry per spawn, pools, `mergeStatic` with an explicit list of dynamic
  nodes, a fixed set of lights on WebGL 2, shaders warmed up under the splash, the cache-buster `?v=N`.
- New against the siblings: the scene changes for good (building) → re-merge only the platform that changed; a turning
  camera → check `fitShadow` and the clustered lights at any azimuth.

## Rules / conventions
- Personal git identity in this repo (`wladbelsky`, set locally). No remote yet. Commits and pushes only when asked.
- Match the sibling projects' style: dense one-liners, short comments, `const` scratch vectors at module level.
- No scrolling UI and no keyboard input (WE passes neither).
