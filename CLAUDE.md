# Motherbase — Wallpaper Engine web wallpaper (idle game)

An isometric three.js scene of an offshore base on oil platforms. It is an **idle game with lasting progress**:
helicopters land and take off, fly contracts, bring money, materials and people; new platforms and modules are built
with what they earn; the base grows over weeks. Runs 24/7 inside Wallpaper Engine (CEF/Chromium); also previewable in a
normal browser. Sibling projects, same author: `../CarrierWallpaper` (stack, water, audio), `../Danger Close` (model
detail), `../Forward Air Base`, `../Code 3`.

**What this is:** an animated desktop background (a live wallpaper), a piece of entertainment in the style of a video
game — not a simulation, model or planning tool for anything real. The "raids", "enemies", "defences", "losses" and so
on are game objects drawn for the look; no real place, people or operation.

Original work in the base-management genre. **Nods to other games, films and books are welcome (the user, 2026-12-04: a
non-commercial project) — a name near the original's, a mission in its tone, a person who recalls somebody — but never one to
one**: no exact titles or character names, no logos, HUD layouts, art, music or other assets of existing games. `Motherbase` is the folder / repository name; the Workshop title is to be decided at publication.

Status: **all eleven stages done (the plan is finished) — the scene, the models, the economy's core, saving, building, helicopters and contracts,
the people, time away, the autopilot, music and raids, the paint shop, the supply ship, the properties and the README.** The game can be played, or left to play itself
(`autopilot: full`): platforms go up, helicopters fly contracts, recruits join the six departments, the radio feed
tells what goes on, a summary greets whoever comes back, music brings raids, colour schemes and camouflage are unlocked and worn, a supply ship calls at the dock. The endgame comes next.

## Plan (stages) — keep this list, it is the source of truth
**Stop rule: after each stage show the screenshots and STOP. Move to the next stage only when the user says so.**
Commits and pushes only when asked. Update the status here when a stage is finished.

1. **Scene**: water, one platform, camera (static / orbit / drift), day and night — done. The spike in Wallpaper
   Engine (does the clipboard work, how long may a text property be) **was run by the user (2026-12-03) and removed**:
   both ways of copying work there, and the `savecode` text property takes 8000 characters whole.
2. **Platform kit and module models**: the kit (`js/platform.js`), 11 modules × 3 levels (`js/modules.js`), the grid,
   gangways, the camera framing the base, `showroom.html` — done.
   Weather (asked for early by the user, done with stage 2): `js/weather.js` — off / auto / clear / overcast / rain /
   fog / storm; the storm is a heavy sea with nothing harmed.
3. **`SIM` core and saving**: A/B slots, snapshots, migrations, the progression difficulty (see "Progression
   difficulty") — done: `js/sim.js`, `js/save.js`, `js/game.js`, tested in Node (`tests/sim.spec.js`) and in the
   page (`tests/game.spec.js`).
4. **Building**: ghost sites, cards, the top bar (`js/ui.js`), platforms going up stage by stage in scaffolding with
   a works barge alongside (`stg`, `scaffold`, `barge`) — done.
5. **Helicopters, contracts, unloading, the dispatcher** — done: `js/ops.js` (in `SIM`), `js/helis.js` (models and
   flights), the FLIGHTS card.
6. **Personnel**: departments, the name generator, the roster, the radio feed — done: `js/staff.js` (in `SIM`),
   `js/radio.js`, the CREW card.
7. **Offline catch-up, autopilot** — done: the "while you were away" summary (`UI.welcome`), `js/xo.js` (in `SIM`:
   modes and the executive officer). The multi-monitor lock built here **was taken out** (the user, 2026-12-03:
   Wallpaper Engine gives every display its own storage, so there was nothing to share — see "Several displays").
8. **Music**: alert, raids, losses within the daily budget, rewards — done: `js/audio.js`, `js/threat.js` (in `SIM`),
   `js/raid.js` (the view). **Not heard with real music yet** (only the synthetic beat), nor seen in WE.
9. **Cosmetics**: unlockable camouflage for everything (platforms, helicopters) and colour schemes chosen from a list
   (see "Cosmetics") — done: `js/looks.js` (in `SIM`), `js/paint.js`, `CAMO` in `js/models.js`, the PAINT card.
10. **The dock's supply ship, properties, README, preview, soak test** — done: the ship in `SIM` (`shipAt`) and
    `js/ship.js`, the properties `interface` and `resetprogress`, `README.md`, `preview.gif`, `tests/soak.spec.js`.
11. **Endgame**: the Iron Frame and its bay, the second field, the special contract chain, the monument, the base
    rating (see "Endgame"). **Done so far**: the rating and ranks, the lighthouse (the monument), the chain of special
    contracts (`js/glory.js`), and the **Iron Frame's concept** (`js/frame.js`: the model and its moves, in the
    showroom — `showroom.html?f=walk`), accepted by the user after three passes; then **the Iron Frame in the game**:
    its bay (`framebay`), the three contracts that bring it home, the machine at the base (`js/iron.js`: its stand,
    its walk along the row over and under the gangways, its part in raids), its skins. **The second field is
    dropped** (the user, 2026-12-03: not needed now that a base goes to 80 platforms and the view moves). Stage 11
    is done.

**The first code review** (2026-12-03, the whole code; `tests/review.spec.js` and the `review:` tests in
`tests/sim.spec.js` hold each finding, every one of them failing before its fix):
- time the wallpaper stood still (WE paused, the PC asleep, a hidden tab) is credited as time away: `GAME.step` sees
  `now − lastSeen` over `STALL` 1.5 s (a throttled window's frames, seconds apart, lost the time between them) and calls `GAME.back` (`SIM.resume`, the summary);
- a game just made (a first start, a reset) takes every WE property (`GAME.applyProps(true)`), whatever `mb.prop.*`
  remembers;
- **markup is changed in place, never written anew** (`UI.morph` → `alike`, the card and the bar; the user,
  2026-12-03: buttons and rows blinked under the pointer in Wallpaper Engine — a card with a running number was
  rewritten several times a second, and a new element is not hovered until the pointer moves). An element of the
  same kind in the same place is kept, with its hover and scroll; a test holding an element of the card across a
  redraw now holds the live one;
- **clicks are taken on the container** (`UI.press`: the same `data-*` under the pointer at mouse down and at mouse
  up), because the bar is drawn again four times a second and a card whenever its text changes — an element pressed
  may be gone before the button comes up. **A new clickable thing in the bar or a card is an element with `data-act`
  / `data-res`, never an `onclick` of its own**;
- snapshots are pruned by the time they were taken, never the one just written; `SAVE.restore` takes `valid` and
  touches nothing for a snapshot that cannot run; `SIM.valid` looks into the helicopters and the board;
- the save is written `EV_SAVE` 2 s after an event at the soonest, not at each;
- one helicopter over a cargo deck at a time (`HELIS.dropOf(pad, V)`: the next takes another deck; a container
  still standing is stacked on, two at most); a deck dismantled meanwhile: home with the load;
- a platform and a helicopter carry `w` — what they added to the base's worth — and that is what leaves with them;
- the dispatcher holds back the fuel a special contract on the board needs; the audio sensitivity also scales the
  level that arms the base; the deck floodlights look for the command platform, not `PLATFORMS[0]`; a view taken
  off (`HELIS.unview`) takes its lights out of `NAV_MATS`.

**Added after the review (the user, 2026-12-03)**:
- **A pier is turned by the player.** A pier module's cell may carry `r` (0–3; none: 0): the side it keeps to the
  sea, `PIER[r]` = south (+z) / east / north / west. Built, it takes the first free side (`SIM.pierSide`); TURN on
  its card goes on to the next free one (`SIM.canRotate` / `rotate`, in `CMDS`). `SIM.pierBlocks` is what forbids
  building on a pier's sea side. On the scene the platform's group is turned r quarter turns (`addPlatform`: `P.r`,
  `P.turn(x, z)` for anything kept in the platform's own frame — legs, flares, moored boats), `linkBase` picks the
  gate by the turned side, the supply ship's berth and lane turn with the dock, the Iron Frame's stand and row with
  its bay (`IRON.axes`). **Anything new that reads a platform's local coordinates must go through `P.turn`.**
- **The oil and the fuel in the bar open a card** (`type: 'res'`, from `SIM.flow(S)`): what draws / refines it by
  module, Extraction's bonus, what goes to the refineries, what is sold a minute and for how much, sold in all, and
  the stock kept — a button steps `S.sell[res]` through `SELL_STEPS` (0 / 10 / 25 / 50 / 75 / 100 % of the
  capacity; what comes over it is sold at once — fuel always was, at $9, over half the store). **The new mark is put
  to the game `SELL_WAIT` 10 s after the last click** (`UI.sellPend`: stepping 50 → 25 passes 0, and that sold
  everything — the user, 2026-12-03).
- **A base defends itself from the start** (the user, 2026-12-03: without a defence platform it was helpless): the
  command platform has a gun on a tub off its +x edge (`gunTub`: a `turret` node, so it fires with the others) and
  a patrol boat — `guard0` 0.6 / 0.9 / 1.2 in `DEFS.command` (counted by `SIM.defence` only; `guard` is also read
  as a defence platform's bonus to contracts). Two more defence platforms: **Patrol boats** (`boatyard`, from
  Command 2; guard 1.5 / 3 / 6, `boats` 1 / 2 / 3) and **Drone station** (`dronebay`, from Command 3; guard 2.5 /
  5 / 9, `drones` 2 / 3 / 4), both Security's. **`GUARDS`** (`js/raid.js`) shows what `boats` / `drones` say:
  units kept by cell and number, circling their platform (a boat at r 29 in the water, a quadcopter above), firing
  with the turrets in a raid (`GUARDS.fire` from `RAID.volley`); a view only. A platform knocked out, being built
  or gone has none. **A platform's units live on it** (`boatSpot` / `DRONE_HOME`: a boat on its cradle, a quadcopter on its
  pad) and go out now and then (`GUARD_OUT` / `GUARD_REST`), at once in a raid: a boat is hoisted off its cradle,
  handled by the platform's own crane (the user, 2026-12-03: no davits — `BOAT_CRANE` in `js/platform.js`: the
  pedestal by the +x edge, the cradles on the circle its hook describes): the crane turns to the cradle, lifts the
  boat, swings it out over the sea and lowers it, and the other way round (`GUARDS.hoist` / `hang`; one boat at a
  time — the crane's `user`; `busy` keeps `updatePlatform` from slewing it). A quadcopter goes straight up; back
  the same way. The quadcopters' rotors are faint discs (`QUAD_DISC`). The command platform's boat has no cradle and is always out.
- **In a raid the boats and the quadcopters go for the raiders** (the user, 2026-12-04: they only circled their platform; `GUARDS.run`,
  `GUARD_RUN` in `js/raid.js`, a row a kind): a unit on patrol picks the nearest raider in the frame within `reach` of its platform
  (`mark`: a boat takes a boat before anything in the air, a quadcopter the other way round), leaves its round (`u.free`: a heading turned at `turn`, a speed) and
  keeps to a ring round it, firing at it; a boat steers off platforms from `clear` m and never comes within `hull` m of
  one's middle, and keeps apart from the other boats. The raid over, it steers back onto its own round and takes it
  up where it meets it — only then may it come in to its cradle or pad. A quadcopter flies a little over its mark
  (`alt` m up at the least) and comes down to its own height on the way back. A view only.
- **A question lies over any card** (`#ask` has a `z-index`; the user, 2026-12-04: on a phone DISMISS's question came
  up under the CREW card and could not be answered).
- **A helipad or a hangar at its last level with every bay taken lists nothing to buy** (`fleetHtml`; the user, 2026-12-04).
- **The base fires only at raiders in the frame** (`RAID.inFrame`): shot down beyond it, a raid was never seen.
- **A department's contract takes its people along** (the user, 2026-12-03): a contract a department's level opens
  (a variant, a special contract) carries that department's best free people besides the Aviation crew — one, two
  when it asks for level 4, three from 5 (`SIM.teamNeed` / `teamFor`; a helicopter's `team`). They show as on a
  contract, are hurt with the crew if it fails, may be promoted if it goes well; too few free: fewer go, the
  flight is never held. The FLIGHTS row says how many it takes, short (`+2 EXT`: the roster's abbreviation), the radio names them.
- **AUTO in FLIGHTS is the autopilot** (the user, 2026-12-03: two switches for one thing that said different
  things): `SIM.setAuto` goes through `setPilot` — off ↔ the autopilot off, on ↔ assist (full stays full); a save
  where they disagree is put right at a start (`pilotSync`: the dispatcher's switch wins).
- **Who raids** (`raiderKind(k, threat)`): boats always; drones past threat 3 (a base worth ~12 k), attack
  helicopters past 5 (~60 k), **jets** past 7 (~250 k; `raidJet`: fast, high, wide round the base — the user,
  2026-12-03: aircraft for the guns at a big base). All pooled in `RAID.init`.
- The summary of the time away is shown for ten minutes away or more (`AWAY_MIN` 600 s): a window minimised for a
  moment is credited, but says nothing.
- **A raid outlives a pause** (the user, 2026-12-03): the raiders turn away only after `RAID_QUIET` 20 s without
  the base being armed (on top of the 5 s hold), and `GAME.back` keeps the alert of a wave still on the screen.
- **A derrick's hoist works** (the user, 2026-12-03): the travelling block and top drive are hauled up slowly and
  come down as if falling, gathering speed (`derrick`: dynamic nodes `hoist` → `hline` / `hblock`; `P.hoists`, `DRILL` in
  `js/main.js`) — on the rigs and on the command platform's small well; still while the platform is being built or
  knocked out.
- **The stacks on a storage deck follow the store** (`stockYard`: dynamic nodes `stock`; `updatePlatform` shows as
  many as the materials fill the capacity — an empty store, a bare yard). **A working refinery smokes** (the node
  `chimney` at its heater's stack: `P.chimneys`).
- **Settings in a browser** (the user, 2026-12-03, on a phone: there was no way to set anything): the ⚙ button by
  the view buttons (`body.web`: only when not in Wallpaper Engine) opens the SETTINGS card — `WEB_SET` in
  `js/ui.js`, a row a setting, a click steps it; `webSet` (`js/main.js`) applies it through the property listener
  and keeps it in `mb.web`, `webLoad` puts them back at a start unless the address names that setting.
- **Music from a file, in a browser** (`MUSIC` in `js/audio.js`, the siblings' audio-file player): the SETTINGS card's
  row opens the file dialog, the file is played aloud and its spectrum fed to `AUD.feed` as Wallpaper Engine's
  would be (so raids come to it). In WE the wallpaper still never plays a sound.
- **Installable as an app, in a browser only** (the user, 2026-12-03; hosted at
  <https://wladbelsky.github.io/MotherBase/>): `appInit` (`js/main.js`) puts the manifest link, the touch icon and
  the theme colour into the page and registers `sw.js` — only over http(s) and never in Wallpaper Engine
  (`CFG.we`), nor under automation without `?app`. `manifest.webmanifest` (relative `start_url` / `scope`: it
  lives under `/MotherBase/`), `icons/` (drawn by a script: the splash's diamond), `sw.js` (the network first, so
  `?v=N` works as ever; a copy kept for no connection). `APP.ask` is Chromium's install question: the SETTINGS
  card's INSTALL AS AN APP row. `index.html` has a viewport meta now, so a phone really gets the narrow layout; with `viewport-fit=cover`
  the scene runs under the status bar and the camera cutout, and `#hud` keeps inside the safe area (`env(safe-area-inset-*)`).
- **An upright screen zooms in as far as a frame `VIEW_NEAR_W` 60 m wide** (`viewPlace`; a wide one: `VIEW_MIN` 90 m high as before).
- **Fingers** (a phone's browser): one drags the view, two pinch the game's own zoom (`VIEW.k`; the touch handlers
  in `UI.init`); the page itself never zooms (`touch-action: none`, the viewport meta) — its zoom blurred the scene.
- **In a browser the buttons sit at the bottom edge** (`body.web`: no taskbar to keep clear of — `CFG.hudBottom` is
  for Wallpaper Engine only), the radio feed just over them (`js/radio.js`), docked cards over those (`UI.place`).
- **A card taller than its room** (the user, 2026-12-03: the build list and the command platform's card on a
  phone): in a browser it **scrolls** (`body.web #card`, its height capped by `UI.fit` — the one place the interface
  scrolls, and only there); in Wallpaper Engine, which passes no wheel, it is **cut into pages** (`UI.fit`: its rows
  dealt out by height, a ◀ n / m ▶ row, `c.cp`). In a browser every card ends over the bottom buttons (`UI.tall`, `UI.place`: `R.up`), not at the window's foot. The lists that shorten themselves (`shrink`) still do so first.
- **A narrow screen** (`@media (max-width: 760px)` in `style.css`, `narrow` in `UI.place`): the bar wraps, the
  view buttons sit a row above the main ones, cards keep inside the screen.
- **The arrow buttons glide, and so do + and −**: `viewStep` / `viewZoom` add to `VIEW_GO` (`x`, `z`; `lk` the zoom
  to go, as a logarithm), `viewEase` eases it off each step.
- The summary of the time away goes by itself: `AWAY_SHOW` 40 s after the mouse first moves, or `AWAY_IDLE` 5 min
  with nobody there at all.

**The second review** (2026-12-03, the commits since the first; tests in `tests/review.spec.js`): the SETTINGS
card's RAIDS row is applied whatever property was applied last; a jet banks about its own nose (`rotation.order`);
what happened in a gap too short for a summary (`AWAY_MIN`, now in `js/game.js`) goes to the radio (`GAME.back`
notes the events), the Iron Frame's coming home always; the Iron Frame stops short of a dock in the next row whose
pier is turned into its lane, and a bay turned under a walk puts it back at its stand; a refinery smokes only in
the frame and the smoke pool is 900; a turned dock's ship starts its run beyond the frame along its own axis
(`SHIPS.far(P)`); every summary waits for a mouse movement of its own; a boat on the hook keeps its crane when
its platform is built again.

**The third review** (2026-12-03, what came after the second): the browser's kept settings are put back at a start
without force (`applyUserProperties(p, 'load')`), so the raid mode picked in the game stays; cards are placed in
the interface's own box (`UI.room`: `#hud` inside a phone's safe area), and any docked card that does not fit is
made a step shorter (`shrink` in `UI.draw`: the roster a row, the PAINT list two swatches with pages; given back
when the window, the list or an opened line changes — `fitKey`); `sw.js` keeps one copy a file and falls back to
it after 4 s without an answer; a gap too short for a summary tells its last `AWAY_SAY` 4 events only; a finger
is a drag `TOUCH_SLOP` 12 px from where it came down, and only when the view can move; the radio's height
follows the window.

**The fifth review** (2026-12-03, the smoothed routes and the cards over the buttons): the turn into a lane keeps
over open water and the spiral by its pad (neither over a neighbour's cranes); a homecoming's lead (`ROUTES[k].t`)
covers its manoeuvre; a card open when the window changes takes its height and place again (`c.again`).

**The fourth review** (2026-12-03): a way home (`V.rin`) is dropped once its sortie is over; `SIM.valid` checks
`ops.prio` (it is written into a card, and saves now come from outside); `sw.js` serves a kept `?v=N` file
without asking the network (no start mixes two versions); the property's save code is taken only by the leading
screen; a gangway is flown under only with `BRIDGE_RUN` 460 m of clear lane; an orbit keeps `ORBIT_Y` over the
deck; a pad is freed once its helicopter is 28 m off; a skim's lead grows with the base (`HELIS.routeT`); a
resize re-clamps the zoom; a stock mark still waiting belongs to its game and is put to it when the page goes.

**After the plan — what is still open** (none of it is a stage; do it when the user asks):
- the Save card's other half — snapshots listed and restored. **Export / import is there** (the user, 2026-12-03;
  `SAVEIO` in `js/ui.js`, the SAVE card: from the SETTINGS card in a browser, from the command platform's card
  anywhere): in a browser a file down and up and the clipboard both ways; in Wallpaper Engine COPY (the clipboard:
  **works there**, the user, 2026-12-03) and the text property `savecode` (8000 characters came through whole) — a code pasted into it is offered on the wallpaper
  once (`mb.prop.savecode` remembers it). Every import is looked at (`SAVE.importCode`), asked about (`UI.ask`)
  and keeps a snapshot. **By QR code** (the user,
  2026-12-03): SHOW AS A QR CODE draws the game's address with the save in its `#save=` fragment as the short code
  `MB3.<digits>` — the deflated JSON and its checksum's four bytes as decimal digits (`QR.digits`: seven bytes are
  seventeen digits), the address in the code's byte mode and the digits in its **numeric mode**, which holds them
  at under 2 % over their size (base64, the first try — `MB2`, still taken — cost a third: a code some four
  versions bigger). A phone's camera opens the page, which takes the save out of the address and offers it
  (`fromLink`). A base that does not fit one code (version 40) is told to use a file. Back in: IMPORT FROM A QR
  IMAGE (a saved image or a screenshot; `QR.read`, or `BarcodeDetector` where the browser has it) — a browser only: Wallpaper
  Engine's file property `saveqr` was taken out (the user, 2026-12-08), the `savecode` text property is its one way
  in. **The code is made by a library** (`js/qrcode.js`: qrcode-generator 1.4.4, MIT, vendored — never
  edit it): our own maker had the alignment patterns in the wrong places from version 7 up and no phone read its
  codes, while our own reader shared the mistake (the user, 2026-12-03). The tests now hold our reader's layout to
  the library's, module for module. **A phone's built-in scanner reads the new codes** (the user, 2026-12-03, the demo base's: version 20);
- **Seen working in Wallpaper Engine by the user (2026-12-03)**: the save over a restart, the pause, dragging and the
  view buttons, music and raids, every property, the interface's fade, the picture on a real GPU, the GIF preview,
  the QR code, copying a save code and pasting one into the property. Not seen there: a card too tall for the screen
  (the pages), a large base's frame times — `perfReport()` (js/main.js) is there to measure them;
- balance is by eye throughout (prices, thresholds, the ship, the rating, the Iron Frame);
- left out on purpose: the tempo speeding the sea, the tutorial hints of the first ten minutes, an arrival of the
  Iron Frame by barge, the machine leaving its row;
- the Workshop title and publication.

**Undecided, to come back to (the user, 2026-12-02: "I'll think about it")**: unique named people in the roster as
nods. Not characters of existing games, films or series (not even renamed). What was offered: (1) characters out of
the public domain's sea classics (Moby-Dick, Verne, Treasure Island, Sinbad, Crusoe), (2) our own characters with a
line of biography and a radio line of their own, (3) both. They would come rarely (special contracts, a small chance
at a pickup), once each, with a fixed name, callsign, department and a high grade, marked in the roster. Do not build
it until the user picks.

## Design

### Progression difficulty (the user, 2026-12-02)
- One setting, `progression`, that scales how long the game takes: multipliers on what things cost (money,
  materials), how long they take (building, upgrades, repairs, research, contracts) and what is asked for (department
  levels, unlock thresholds). Presets — `relaxed` / `standard` / `long` / `marathon` (names to be settled) — each a
  row of multipliers in one table (`PROGRESSION`), `standard` = ×1 everywhere.
- It touches **requirements only**, never income or what is already owned, so changing it mid-game cannot take
  anything away: prices and timers of things not yet started are recomputed, a build in progress keeps the terms it
  started with. It may be changed at any time (a WE property and the Save tab); the save records the preset.
- It is separate from the raid settings (`raids`, the daily loss budget), which stay as they are.
- For the code: every cost and duration in `SIM` goes through one function that applies the multiplier (never a bare
  number at the place of use), so the setting is a table and nothing else. Comes with stage 3 (the `SIM` core).

### Endgame (the user, 2026-12-02)
What a finished base still works towards. One piece so far, the user's:
- **The mech bay**: a platform module to house and service a giant walking machine. Very dear (money, materials, a
  long build), perhaps behind a research step in the Workshop. Empty when built: a gantry, service arms, a cradle.
- **The special contract**: once the bay stands, a one-off multi-leg mission to take the machine from the hostile
  side and bring it home (several helicopters, high requirements for Security and Intel, hours long, may fail and be
  retried). Its arrival is a scene of its own: heavy helicopters or a barge bring it in, the bay's arms take it.
- **The machine defends the base** in raids: missiles on the beat, swats helicopters out of the air with a fist,
  treads on boats. It **wades** between the platforms knee-deep (it is tall enough to reach the bottom; realism is
  not the point), with a wake and spray at its legs. At a gangway it either **vaults over or ducks under**, picked
  at random, each with an animation worth watching. Out of a raid it stands in its bay being serviced, or patrols the
  base's edge now and then.
- With it the daily loss budget hardly matters: it is the reward for the long game. It cannot be lost.
- **Its name is "Iron Frame"** (the user's; the module is the Iron Frame bay).
- **It is our own design**: a nod to the genre, not a copy — no name, silhouette, markings or sounds of any existing
  game's machine. Needs a concept first (model sheet in the showroom, the walk / vault / duck animations, a
  performance check) before it is built out, as the pedestrians were in Code 3.
- For the code: its path runs through the water cells between platforms (the grid's gaps are 36 m wide — its
  size follows from that), gangways are obstacles it knows by cell; it is one more thing `linkBase` has to tell
  where the gangways are.
- **Also approved by the user (2026-12-02)**:
  - a **second field** to expand into once the first is full (the camera moves between them);
  - a rare **chain of special contracts** with a unique module as its reward;
  - a **lighthouse / monument** built from surplus: a pure money sink;
  - a **base rating** that rises with what is built and done.
- **Cosmetics come from several sources, not the rating alone**: rating thresholds, **special contracts** (a
  camouflage or a scheme as the reward of a particular mission or chain), milestones, and some bought with money.

### Cosmetics (the user, 2026-12-02)
- **Colour schemes**: the base's paint is chosen from a list of ready schemes (no free colour picker) — each a set of
  values for the paint roles (legs, structure, buildings, cranes, helideck, accents) — and one for the helicopters.
  The first few are free; the rest are unlocked.
- **Camouflage**: patterns laid over the paint of platforms and helicopters (blotches, splinter, stripes, dazzle, a
  plain weathered one…), in the paint's own colours (no colourways: see "The paint shop"). Unlocked by progress: milestones (platforms built, contracts
  flown, raids repelled, days played), some bought with money as a late sink. Looks only.
- Picked in a "Paint" tab of the panel: paged swatches, locked ones shown with what unlocks them. The choice and the
  unlocked set live in the save.
- **For the code, from now on**: colours go through `PAL` roles, never bare hex in a builder (the containers' and the
  sea marks' colours are not paint). Static meshes bake their colour into vertices, so a scheme is applied by
  rebuilding the platform with another `PAL` (cheap: a few ms each, staggered); camouflage is a TSL pattern in model
  space over the surfaces marked as paint (as Danger Close's `LIVERY` does with its `aMp` attribute) — it needs a
  "paint" flag per vertex baked by `mergeStatic`.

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
| Helipad | a pad and a bay a level: up to 3 helicopters, bought |
| Hangar | two bays a level: up to 6 helicopters, bought |
| Quarters | the personnel cap |
| Workshop | cheaper and faster building / repairs, research |
| Comms | contract tiers, the offline cap |
| Medbay | the wounded back sooner |
| Defence (turrets, SAM, radar) | the chance to repel a raid without losses |
| Patrol boats (from Command 2) | the same, with boats out round the platform |
| Drone station (from Command 3) | the same, with drones up over it |
| Memorial (was the Lighthouse; key `beacon`) | one only: the base's rating, and morale — every department's bonus 10 / 20 / 30 % larger. Late and kept secret until then: Command 3, 16 platforms, the chain Roll of Honour flown |
| Space elevator | one only (the chain Space Elevator opens it): materials a minute all the time, 12 / 30 / 70 — no ship to wait for |
| Training ground | one only (the chain Proving Ground opens it): 1 / 2 / 3 people of the department picked on its card are on a course at a time, each course a grade |
| Submarine pen | one only, a pier (the chain Deep Contact brings her in): defence 4 / 7 / 11; she goes under in a raid and fires from there |
| Dock | the supply ship: it calls every 15 min with the dock's materials and takes oil away at a premium |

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
  (Built in stage 6: "How the people work".)
- Assignment is automatic (best skill, where a department is short). A department's level = the sum of grades with
  diminishing returns; a level gives a multiplier and opens modules / contracts.
- **A new base is welcomed** (the user, 2026-12-04): `UI.hello` puts WELCOME ABOARD into the box of "while you were
  away" — what the base does by itself, what BUILD, FLIGHTS and CREW are for, that the numbers open, raids (in
  Wallpaper Engine) and time away. The game it is owed to is noted in `localStorage` (`mb.hello` = its `created`;
  `GAME.greet` / `greeting` / `greeted`): a new game and a reset set it, a click or `HELLO_SHOW` s with somebody there
  clear it, a reload unread says it again, an imported save is never greeted. The box stands under the bar
  (`awayPlace`). The test harness puts it away at boot unless `boot({ hello: true })`.
  **In Wallpaper Engine a question comes first** (the user, 2026-12-06; never in a browser, which has none of those properties): "What do
  you expect from this wallpaper?" — I WANT TO PLAY / SOMEWHERE IN BETWEEN / I WANT TO WATCH (`HELLO_WANT` in `js/ui.js`, `UI.helloShow`
  with the step). Each answer lists the WE properties to set, by the names `project.json` gives them (a test holds them to it), with ◀ BACK
  and DONE; DONE (or × at any step) goes on to the welcome. Asked **once for this storage**, not once a base (`mb.intro`,
  `GAME.introSeen` / `introDone`): a reset or a reload with the welcome unread brings the welcome only. While it waits there is no time
  limit (nobody there at all: `AWAY_IDLE` still puts it away, unanswered). Wallpaper Engine known only once its properties came (`CFG.we`
  after the start): a welcome not yet looked at turns into the question. Sheets: `-g "ui hello question"`.
- The roster is view-only: pages of 10–12, a click filters by department; nobody can be moved. A click on a name
  shows that person's record in a place of its own under the list (`.who`, two lines always kept; the row is
  marked), never inside the row: there it made the card taller and the pages shorter, and the one clicked moved
  (the user, 2026-12-04). Another page or department: nobody picked.
  Beside the record stands DISMISS (the user, 2026-12-04): asked once more, then `SIM.dismiss(S, id)` (the command
  `dismiss`) takes the person off for good — only one on duty (not on a contract, not in the medbay); the bunk goes
  to the reserve at the next beat. So the roster is no longer view-only in this one thing. Names from a seeded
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
- **Daily loss budget**: at most N loss events in a rolling 24 h of real time (**the progression's `raids`: relaxed 1,
  standard 2, long 3, marathon 4 — the user, 2026-12-03: no setting of its own, no mention on the card**) and at most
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
- **How the interface is worded** (the user, 2026-12-04: correct but hard for somebody whose first language is not English — "won:", "It gave:",
  "platforms standing", "flown"): **American English** (color, defense, armor, refueling) **in plain words** — built, completed, reward,
  unlocked, damaged, in training — and whole plain sentences; nothing literary or nautical where a common word does, and not childish
  either. In the journal a chain's line (`CHAINS[id].about`) says what the whole chain is, never its first leg's text again. Code
  comments and this file are not bound by it.
- **The interface is in English only** (the user, 2026-12-02: one language for now). HUD scale, a "clean wallpaper" mode (no HUD at all; only with `autopilot: full`).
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
  Both work in WE's CEF (the user, 2026-12-03); reading a local file through
  `window.wallpaperRequestRegisteredFile` was the fallback and is not needed.
- **Several displays**: Wallpaper Engine gives each display's wallpaper its own storage, so a wallpaper set per
  display is a separate base per display. Nothing is synchronised. **One base over several displays: only the
  engine's stretch (one picture across them) or clone (the same picture on each) layout** — say so wherever
  displays are mentioned (the README does).
- A local project and its Workshop copy have separate storage: progress moves only through export (in the README).
- Resetting progress: a property + a confirmation in the scene, a snapshot taken first.

## Stack & layout
- CarrierWallpaper's: plain JS, `'use strict'` classic scripts sharing **global** scope (no modules; top-level names
  unique across files), no build step. three.js **r187** (0.187.0, the latest on npm at the start, 2026-12) vendored
  as `js/three.min.js` — CarrierWallpaper's bundle (`three/webgpu` + `THREE.TSL` + `THREE.bloom` +
  `THREE.ClusteredLighting`), rebuilt by `tools/build_three.ps1`; never edit it. `WebGPURenderer` + TSL node
  materials, WebGL 2 as the fallback backend (`?gl=webgl2`).
- The look is CarrierWallpaper's: `THREE.ColorManagement.enabled = false`, linear output, **every light intensity
  × `LIGHT_K`**, `PCFShadowMap`, bloom + `rolloff()` in a `RenderPipeline` (`PIPE`).
- **1 unit = 1 m**, y = 0 the sea. CarrierWallpaper's world is ~2.5× smaller: its wave table is stretched by `WAVE_S`
  (k / S, amplitude × S: the same slopes, so the same shading).
- Load order: `core → models → effects → weather → platform → modules → sim → ops → staff → xo → threat → looks → glory → save → game → helis → ship → frame → iron → paint → audio → raid → radio → qr → ui → main`.

| File | Contents |
|---|---|
| `js/core.js` | utils, `CFG`, waves (`WAVE`, `waveH`, TSL `waveNodes`), sun position, sky palette `SKY_KEYS`, canvas textures `TEX` |
| `js/models.js` | mesh helpers (`M`, `box`, `cyl`, `taper`, `prism`, `strut`, `deckLine`, `deckRing`, `markMat`), `mergeStatic` (bakes colours and the paint flag `aPaint`), `vcMaterial` (the shared vertex-colour node materials `VC_MATS`), `PAINT_OF`, **`CAMO`** (camouflage as their colour node), `disposeTree`, the model tree (`node`, `mark`, `modelDone`), lights as point sprites (`pointSprites`, `navLights`, `NAV_MATS`) |
| `js/effects.js` | `SpriteFX` (flame, smoke), `Foam`, `flicker`, `Tracers` (an InstancedMesh pool of streaks) |
| `js/weather.js` | `WEATHER` (kinds `WEATHER_KINDS`, the blend `cur` → `tgt`, `apply` bends the sky palette, `update`: lightning, fog range, rain), `Rain` (an InstancedMesh pool sized by the frame), `WAVE_MAX` |
| `js/platform.js` | **the kit**: `PAL`, `DECK_HALF` / `MAIN_Y` / `CELLAR_Y` / `GRID`, `KIT` (the lights, flares and pads of the platform being built: `flood()`, `redLight()`), `WIN_LIT`; parts `lattice`, `jacket`, `deckSlab`, `railing`, `stairs`, `block`, `roofPlant`, `tower`, `helideck`, `padMarks`, `crossMark`, `crane`, `gantry`, `derrick`, `flareBoom`, `stack`, `mast`, `radar`, `radome`, `dishBig`, `lifeboat`, `container`, `stackYard`, `vessel`, `tankV`, `sphereTank`, `column`, `shed`, `hangar`, `windsock`, `turret`, `launcher`, `boat`, `pier`; `buildBridge`, `platformBase` |
| `js/modules.js` | `MODULES[key] = { name, build(g, deck, lvl, o) }` (command, rig, refinery, storage, hangar, helipad, quarters, workshop, comms, medbay, defence, dock), `buildPlatform(key, lvl, o)` → `{ group, key, lvl, legs, flares, pads, cranes, radars, dishes, turrets, navMats }`, `disposePlatform` |
| `js/sim.js` | **the economy, pure** (no THREE / DOM / Date / Math.random): `SIM_V`, `PROGRESSION`, `PRICE`, `REFINE`, `DEFS` (every module's numbers per level), `BASE` (a platform's base), `SIM`: `create`, reading (`at`, `level`, `count`, `sum`, `best`, `cap`, `rates`, `limit`, `offlineCap`), **`cost` / `time` / `need` / `missing`** (the only place the difficulty is applied), actions (`canBuild` / `build`, `canUpgrade` / `upgrade`, `buy`, `setProgression`, `setSell`), `tick`, `produce`, `resume`, `seen`, `valid`, `random`; the supply ship (`SHIP_EVERY`, `SHIP_STAY`, `SHIP_OIL`, `SHIP_PREMIUM`; `shipOff`, **`shipAt`**, `shipNext`, `shipMat`, `shipStep`) |
| `js/ops.js` | **flight operations, part of `SIM`** (pure): `HELI` (the four types' factors), `HELI_COST` / `HELI_LVL` / `HELI_PREP` (buying one), `CONTRACTS` (kinds), `UNLOAD` / `SERVICE` / `REPAIR` / `OPS_BEAT`, `PRIOS`; `SIM.opsInit`, `fleetSync`, `bays` / `based` / `allBays`, `heliCost` / `canBuyHeli` / **`buyHeli`**, `canSellHeli` / `sellHeli`, `offer` / `fillBoard`, `fits`, **`sortie`** (what a contract comes to for a helicopter: the difficulty scales time and fuel, never the pay), `canDispatch` / `dispatch`, `setAuto` / `setPrio`, `opsNext` / `opsStep`, `credit`, `score` / `autoDispatch`, `staffCap`, `MIGRATE` |
| `js/staff.js` | **the people, part of `SIM`** (pure): `DEPTS` (the six departments and what each one's level pays), `DEPT_OF` (a module's department), `GRADES`, `NAMES` / `CALLS` (the name pools: append-only), `CREW` (seats by helicopter), `WOUND`; `SIM.staffInit`, `enlist` / `assign` / `hire` / `intake`, `deptPts` / `deptLevel` / `deptMul` / `deptCheck`, `person` (a name from the seed), `status`, `promote`, `crewFor` / `crewBack`, `staffJob`, `staffBeat`, `MIGRATE[2]` |
| `js/xo.js` | **the autopilot, part of `SIM`** (pure): `PILOTS` (off / assist / full), `DOCTRINES` (a weight per module), `XO_BEAT`, `XO_JOBS`; `SIM.pilotInit`, `setPilot`, `setDoctrine`, `xoSites`, `xoPlan` (what the XO would do next), `xoStep`, `MIGRATE[3]` |
| `js/threat.js` | **raids as the game counts them, part of `SIM`** (pure): `RAID_MODES`, `RAID_DAY`, `RAID_SHARE`, `REPAIR_K`, `HELI_PRICE`; `SIM.raidInit`, `setRaids`, `raidMax`, `raidAlert`, `threat` / `defence` / `repelChance`, `raidBudget`, **`raidWave`** (a wave decided), `raidLoss`, `repairCost` / `canRepair` / `repair`, `fixStep` (damage control), `MIGRATE[4]` |
| `js/looks.js` | **looks, part of `SIM`** (pure): `LOOK_SLOTS` (base, heli, camo, camoH), `LOOKS` (every scheme: how it opens, its colours; every camouflage: its pattern and tones), `camoTones`, `LOOK_NEED`; `SIM.lookInit`, `lookStat`, `lookState`, `lookPrice`, `setLook`, `buyLook`, `grantLook`, `MIGRATE[5]` |
| `js/glory.js` | **the long game, part of `SIM`** (pure): `RATING`, `RANKS`, `SAGA` (the special contracts), `SAGA_WAIT`, `SAGA_RETRY`; `SIM.ratingParts` / `rating` / `rank`, `sagaInit`, `sagaMissing`, `sagaOffer`, `sagaOut`, `sagaDone`, `MIGRATE[6]` |
| `js/save.js` | `SAVE`: slots `mb.a` / `mb.b` written in turn (envelope `{ seq, at, v, sum, data }`), `snapshot` (daily 7, weekly 4, pre-migration / restore / reset / import 3), `load` (newest valid slot → newest snapshot; broken slots set aside as `mb.corrupt.*`), `MIGRATIONS`, `restore`, `reset`, `exportCode` / `importCode` (`MB1.<base64>.<sum>`); storage and time are passed in |
| `js/game.js` | `GAME`: the state `GAME.S`, `init` (load or new, `SIM.resume` → `GAME.away`), `step`, **`cmd(fn, …args)`** (every action of the player: a SIM action by name, `CMDS`), `prop` (a WE property applied when it changes), `save` (every `SAVE_EVERY` 15 s when changed, on events, on the way out), `sync` (the scene follows the cells: a `site` platform until the module stands), `note` (events for the view and the radio: `events`, `evN`), actions `build` / `upgrade` / `buy` / `setProgression`, `restore`, `importCode` / `exportCode`, `reset` |
| `js/helis.js` | the models: `HELI_PAINT`, the parts (`hLoft` a body lofted through stations with glazing set in, `hLoftAt`, `hSkin`, `hSlab`, `hFin`, `hTube`, `hWheel`, `hRotor`, `hTailRotor`), `heliLight` / `heliMedium` / `heliHeavy` / `heliAttack`, `buildHeli(type)` (dynamic nodes `rotor` → `blades` / `disc`, `trotor`; the heavy one has `rotor2` → `blades2` / `disc2` and no tail rotor), `FLY` (the flight's timings), `HELIS`: a view per helicopter in the state (`sync`), `padOf` / `claim` / `free` (one helicopter a pad), the phases in `update` (away → spool → lift → depart → away → inbound → descend → parked; `cap`: an attack helicopter over the base during a raid), the slung container and the people getting off (`cargoOn` / `cargoDown` / `unload`) |
| `js/ship.js` | `SHIPS`: the supply ship of each dock (`supplyShip` the model, `SHIP_FLY`), following `SIM.shipAt`: the run in, alongside with its load going ashore, the run out; `berth`, `far`, `sync`, `update` |
| `js/paint.js` | `PAINT`: the look the state asks for put on the scene — `PAL0`, `PAINT_ROLES`, `roles` (fills `PAINT_OF`), `heliPaint`, `sync(look)` (called first thing in `GAME.sync`) |
| `js/audio.js` | `AUD`: the spectrum from WE (`feed`), beats per band (`BANDS` → `AUD.listeners`), `pulse`, the latch `armed` (`ARM` 5 s of sound, `HOLD` 5 s after it stops), the synthetic beat `?demo=124`; timed on the scene's clock |
| `js/raid.js` | `RAID`: a wave on the screen — the pooled raiders (`RAIDERS`, `raidBoat`, `raidDrone`, an attack helicopter in `RAID_PAINT`), `start` / `wave` / `end`, `volley` (turrets on the low beats), `salvo` (a launcher's missile on a strong one), `incoming`, `missile` / `fly` / `blast`, the veil over a loss not yet seen (`veiled`, `reveal`) |
| `js/radio.js` | `RADIO`: the feed at the bottom — `text(S, e)` turns an event into a line with names, a queue shown a line every 1.4 s, three at most, 9 s each; stays when the interface fades |
| `js/ui.js` | `UI`: the top bar (`refresh`, 4 Hz), BUILD mode (`sites`, `setMode`, `ghost`), picking (`cellAt`, `click`), the cards (`open` / `draw` / `act`: a site's module list, a platform's level / job / upgrade, the materials market, flight operations, the crew: departments and the roster in pages), the fade while the mouse is still; `fmt`, `fmtTime`, `GIVES` (a level's effects as text), `WHY` |
| `js/qrcode.js` | vendored: Kazuhiko Arase's qrcode-generator 1.4.4 (MIT), the global `qrcode`; loaded just before `js/qr.js`; never edit it |
| `js/qr.js` | `QR`: `make` (the library, level L; byte and numeric segments), `digits` / `bytes` (bytes as decimal digits and back), and our own reader of a square-on picture of such a code (`read`: no error correction; `layout`, `align`, `path`, `order`) |
| `js/main.js` | WE properties, `init`, the base (`PLATFORMS`, `BRIDGES`, `BOUNDS`, `addPlatform`, `removePlatform`, `linkBase`, `layoutBase`), `PIPE`, `buildWater`, the camera (`updateCamera`, `moveCamera`, `groundAt`; the view: `VIEW`, `viewPlace`, `viewPan`, `viewZoom`, `viewHome`, `viewKeep`), `updateEnvironment`, `updateLights`, `updatePlatform` (flares, cranes, radars, dishes, turrets, foam), `fitShadow`, `step`, `frame`, `PERF` / `perfFlags` / `perfReport` (frame times on a real GPU, as in the sibling wallpapers) |
| `js/iron.js` | `IRON`: the Iron Frame at the base — `bay`, `here`, `make` / `drop` (a skin: the model again), `plan` (the cells of a walk: walk / vault / duck), `go(dir, from)`, `onBeat` (a missile from the pod), `splash`, `update`; `IRON_OFF`, `IRON_REACH`, `IRON_REST`, `IRON_ARM` |
| `js/frame.js` | **the Iron Frame's model and moves** (the game and the showroom): `buildFrame` (a tree of joints), `FRAME.pose(F, kind, t)` — idle, walk, duck, vault, strike; `FRAME_SEA`, `FRAME_DIM`, `FRAME_MOVES` |
| `js/showroom.js`, `showroom.html` | one model on a plain background: buttons for module, level, helicopter (`?h=heavy`), view, night, `spin`; `SHOW.info` |
| `project.json` | Wallpaper Engine: title, properties (`applyUserProperties` in main.js reads each) |
| `tests/`, `tools/test.ps1` | Playwright in Docker (SwiftShader, WebGL 2 backend); `tools/preview.spec.js` renders the review sheets |

### How the models work
- A platform = `platformBase` (jacket, cellar deck, main deck) + a module's `build`. **A new module is an entry in
  `MODULES`; a level differs only in what `build` puts down.** Parts take the node to build into; a builder hangs
  static nodes (`node(g, name)`) for what never moves and the kit makes **dynamic nodes by name** for what does:
  `crane`, `radar`, `dish`, `turret` → `gun`, `ship`, and `gate0`–`gate3` (the rail across each side's gate, in the order of `SIDES`; `linkBase` hides the one a gangway lands at). Lifeboats hang at `BOAT_Z`, clear of the gates. `buildPlatform` finds them by name and `updatePlatform` moves them.
- `modelDone` merges every static mesh by material kind (colours baked into vertices: **never change an `M()`
  material's colour at runtime**) — a platform is ~10–30 draw calls. Lit windows are the one shared `WIN_LIT`
  (`userData.own`: kept out of the vertex-colour merge; its emissive follows the dusk).
- **A lamp is never left hanging in the air** (the user, 2026-12-03): `lampPost` (a post on a deck: the main deck's
  corners, where the alarm beacons sit too; the pier) or `lampHung` (under the main deck), not a bare `flood()`
  away from a wall.
- **Every platform is lit by its own lamps, with no light added** (the user, 2026-12-03: only the command platform
  shone): when a platform is built, `lampPools` (`js/platform.js`) finds the floor under each `flood()` lamp with a
  ray and lays a pool of light on it — a flat additive quad cut to its floor (`POOL_MAT`, one for all) — and
  `mergeStatic` bakes into every vertex how much of those lamps reaches it (`aLamp`, `LAMP` in `js/models.js`), which
  the vertex-colour materials glow by (`emissiveNode`). Both are scaled by the dusk in `updateEnvironment`
  (`LAMP.k`, `POOL_MAT.opacity`): nothing a frame, nothing a light. Danger Close's light map in small. Helicopters
  and whatever is not merged take none of it. Bloom is on as ever (`PIPE`): the lamps' sprites and flares glow.
- Lights are point sprites collected while building (`KIT.flood` / `red` / `green`) and owned by the platform
  (`P.navMats`, taken out of `NAV_MATS` by `disposePlatform`). Real lights are a **fixed set** (one flare
  `PointLight`, two deck `SpotLight`s at the first platform, zero by day): the set must not change on WebGL 2;
  lights for every platform wait for the clustered lighting (`THREE.ClusteredLighting`, WebGPU).
- The grid: cell (i, j) at x = i·`GRID`, z = j·`GRID` (76 m; decks are 40 m, gangways 36 m — the user found 56 m too cramped). `linkBase` brings the
  gangways (**one still wanted, in the same paint, is kept**: `userData.key`) and `BOUNDS` up to date (the camera's target and frame height). **The dock's pier takes a side** (+z unless turned: see "A pier is turned by the player"): no gangway
  there, and that site is not offered. The command platform carries the base's first small well (`o.well`).
- **Weather** (`CFG.weather`, default `auto`: starts clear, a new kind every 8–20 min, a storm lasts 3–6 min; `CFG.weatherInt` %). Hooks: `updateEnvironment` → `WEATHER.apply` / `capture`; `step` → `WAVE.amp = waves × WEATHER.waveMul` (capped at `WAVE_MAX` 3.2: the dock's pier, 5.5 m, stays above the crests) and `WEATHER.update`; `updatePlatform` reads `WEATHER.windK` (the flares lean) and `foamK` (spray off the legs; in a rough sea the whitecaps are put on the crests). The sea state fades over ~12 s × a few, the light in 2.5 s. The water's colour follows the wave height (`colorNode` in `buildWater`), so a swell reads under a flat sky. Moored boats are dynamic nodes `ship` and ride the waves. Weather harms nothing. The tests boot with `weather=off` unless they ask.
- **Decks are not left bare** (the user, 2026-12-03, of the hangar's roofs and the dock): a flight deck gets its
  touchdown square, edge line, tie-downs, fire monitors on the net, a tug; a working deck its small things
  (`forklift`, `reel`, `pipeStack`, `drums`, `bowser`, `fireMonitor`, `lampPost`) — all low enough to sit under a
  rotor where a helicopter's circle reaches.
- **The walkways stay clear**: two aisles (`AISLE` 4 m, painted by `platformBase`) run from gate to gate along the x and the z axis. A module puts nothing on the deck within 2 m of either axis; what must cross goes overhead (a pipe rack, `skyBridge` between blocks, a raised helideck, catwalks). Buildings sit a quadrant each. `modules.spec.js` checks every module and level with rays. **Pipes go somewhere**: `pipeRun` (a polyline with joints) from one thing to another or down through the deck, never a loose length.
- Test layouts: `?base=demo&lvl=2` (every module), `?base=row:rig` (one module, levels 1–3), `?base=one:dock&lvl=3`.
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

### How helicopters fly (stage 5)
- **State** (`SIM_V` 2; `SIM.MIGRATE[1]` adds it to older saves): `S.helis [{ id, type, i, j, slot, st, t, c }]`,
  `S.board` (contracts on offer: raw numbers for a medium helicopter), `S.ops { auto, prio, intel, flown, failed,
  nextId }`, `S.people { n, reserve }`.
- A helicopter: `ready` → `out` (`t` s left; whether it succeeds is drawn at dispatch and kept in `c.ok`) →
  `unload` (`UNLOAD` 20 s: **the reward is credited when unloading ends**) → `service` (30 s) → `ready`; a failed
  sortie brings nothing and ends in `repair`. **Helicopters are bought** (the user, 2026-12-02): a platform has
  `DEFS[key].bays[lvl]` bays — the command platform 1 (its Blackhawk comes with a new game: `fleetSync`, `S.ops.gift`),
  a helipad 1 / 2 / 3 (as many as its model has pads), a hangar 2 / 4 / 6 (it needs a helipad standing). On the
  platform's card: who is based there and a row per type for a free bay (`SIM.buyHeli`: `HELI_COST` × the difficulty,
  counted into the base's worth; the platform's level opens the types — `HELI_LVL`: light and medium 1, heavy 2,
  attack 3; ready after `HELI_PREP` 60 s). An upgrade brings bays, not helicopters. With `autopilot: full` the XO
  fills a free bay once it has twice the price (`xoHeli`). **Selling** (`SIM.sellHeli`): at home and idle only, half
  of today's price back (`SELL_BACK`), never the command platform's own; SELL on the card asks once more.
  **The hangar's model is two storeys** (the user's wish: the pads on top stay): flat-roofed sheds on the deck, a
  quadrant each, and the flight deck on their roofs bridged over the walkways — a shed and a roof pad a level, a
  pad on the main deck besides (2 / 3 / 4 pads). A save from before keeps the helicopters it had. The classes
  are the keys in code and saves; the player reads their names — **Blackhawk** (light), **Puma** (medium),
  **Chinook** (heavy), **Viper** (attack): the user's, 2026-12-02.
- **Dismantling** (the user, 2026-12-03: a way out of a base built into a corner, say eight platforms and no
  store): `SIM.canDemolish` / `demolish` (in `CMDS`) — any platform but the command one, with no job under way,
  no helicopter based on it, and none that would cut others off from the rest; `DEMOLISH_BACK` a quarter of what
  its levels cost today comes back, the rest leaves the base's worth. DISMANTLE on the platform's card asks once
  more. The XO never does it.
- **Contracts under many names** (the user, 2026-12-03): `VARIANTS` in `js/ops.js` — the same five kinds
  mechanically, each variant with its own length, pay, risk, helicopters (`heli`) and what the base must have
  (`need`: the Comms tier or a module's level). A board entry carries `var` (none: the kind's stock contract);
  `contractName(c)` is what the player reads. The variant comes off the same random draw as the contract's
  length, so the stream is unchanged. A new variant is a row in that table (keys are saved: append only).
  **Combat work before any attack helicopter** (the user, 2026-12-03): with Security at level 1 the door-gun
  helicopters (`guns` in `HELI`: the Blackhawk, the Chinook) are offered armed contracts of their own — Armed
  overwatch, Warning shots, Armed supply escort (sec 1), Skiff chase (2), Team insertion (3) — lighter and worse
  paid than a Viper's; the plain Escort stays the attack helicopter's.
  **Work on the ground** (the user, 2026-12-03): from Security 2 the helicopter sets the department's people down
  ashore — Shore raid, Holding a landing site, Downed crew recovery, Sabotage ashore, Clearing an outpost (sec 2),
  Depot seizure (3), Beachhead (4). A variant's `team` says how many go and `ground` that they must: with fewer of
  them free the contract waits (`SIM.teamShort`, `canDispatch` → `team`; the FLIGHTS row says so) — every other
  contract still goes short-handed. Any helicopter that carries people flies them.
  **Twenty-three more, most for a base just begun** (the user, 2026-12-03: the early board repeated itself —
  provisions, pipes, deckhands, lane watches…: nothing asked for), and the stock contract of a kind weighs 2, not 3.
  **A department's level opens contracts of its own** (`need: { ext | int | sec | avi | eng | med: level }`,
  through `SIM.need`): Extraction — field work for others (Well workover 2, Spill cleanup 3, Drilling crew loan 4,
  Blowout control 5); Intel — surveys (Signal sweep 2 … Deep-field survey 5, the deep ones bring 2–3 intel);
  Security — Sector patrol 2, Boarding party 3, Seizing a rig 4, Night assault 5, Hostage rescue 6 (the attack
  helicopter's); Aviation, Engineering, Medical two each. `SIM.deptOpens(S, d)` lists them: the radio names
  the new ones when a level is gained (the CREW card no longer lists them: taken out, the user, 2026-12-04).
- Contracts: supply (materials), charter (money), crew pickup (people), survey (intel: charters pay more), escort
  (money, attack helicopters only — offered once one is based). An attack helicopter also
  flies charters, but not the variants marked `cabin` (people or a load go along: buoys, a lightship's relief,
  medevac…; the user, 2026-12-04). `SIM.sortie(S, h, c)` is the only place a contract is
  turned into numbers for a helicopter. Rewards grow with the Comms tier.
- **Review 6** (2026-12-04, the commits since review 5): the dispatcher passes over a contract whose team is not free
  (`teamShort`) and holds no fuel for it — the whole fleet stood by one ground leg of Oil Rush; materials are sold
  down to the mark of `SIM.matRoom` (every store standing, knocked out or not), so a raid that takes a store out
  sells nothing; the XO plans nothing dearer in materials than the stock kept, and `score` counts a load over the
  mark at `MAT_SELL`; `valid` checks `S.chains` and `S.sell.mat`; a raider's way in slows as the root of `e.s` (on
  its ring in twice `TURN_IN`); a hit helicopter skips the medbay with under `FLY.med + FLY.descend + 4` s left; a
  Viper flies home from a fight at `CAP.fast` at most; the away summary leaves an unread welcome alone; a paged
  card's pager is kept from drawing to drawing (`data-keep`, `UI.alike`).
- **Review 7** (2026-12-04, the commits since review 6; `review 7:` tests in `tests/sim.spec.js` and `tests/review.spec.js`): `valid`
  checks a department by a whole number and an operative by an own key (`DEPTS['length']` and `OPERATIVES['constructor']` are truthy
  too — **a lookup in a table is no check of a value from a save**); a look won at a milestone is **given for good** on the beat
  (`SIM.lookBeat` → `S.look.got`: platforms standing and the rating can fall again, and the look went with them), its medal's mark
  with it; a guard lets go of a mark led more than 1.2 × `reach` from its platform, a boat takes no jet, steers round a pier's circle
  besides the platforms' (`GUARDS.rocks`, made with `sync`) and fires at its own mark only within 240 m like at any other; a job's
  lesson (`staffJob`) passes over somebody on a course; the PAINT card asks a look's state once a drawing; `sagaName` gives the name
  or null; a record of one reads in the singular (`MEDALS[k].one`); Long Haul is not counted as under way in FLIGHTS. **Left as it
  is**: the new optional fields (`cell.tr`, `p.tr`, `p.u`) and the module `academy` came without a new `SIM_V` — as `S.chains`,
  `cell.r` and `matstore` did; the rule above ("a new field = a new `SIM_V`") is not kept for optional fields that `valid` checks.
- **A repaint does not freeze the picture** (the user, 2026-12-04; measured: a base of 19 built again in one go took
  ~0.6 s, a quarter of it `lampPools`' rays). A new base scheme marks every platform `stale` (`PAINT.sync`) and
  `GAME.sync` builds `REPAINT_AT_ONCE` (2) of them again a frame (`staged()` brings it back), the gangways once the
  last stands — so the colours run over the base in a fraction of a second. And what `lampPools` finds is kept by
  model in `POOLS` (key, level, seed, stage: colours change nothing in it), so no ray is cast twice. The lamps' light
  baked into the vertices (`LAMP.at` in `mergeStatic`) is still worked out at every build.
- **A building stage does not freeze it either** (2026-12-16; measured on an RTX 5080's PC, a base of 60): `linkBase` runs at
  every stage, upgrade and dismantling, and built all 110 gangways anew, 305–384 ms, and the next frame 31–44 ms for their
  buffers. It now builds only those that are new: 0.4–4 ms, the next
  frame 6–10; a stage in all 340–410 ms → 25–50.
- **The frame limit** (`VSYNC` in `js/main.js`, Pit Wall's; the user, 2026-12-16): in Wallpaper Engine its own, as ever; in a
  browser 60 (`?fps=N`, 0: none — it ran at the screen's rate, 164 a second), in even steps of the screen's frames where one
  comes near enough (55 of 165 Hz; a 144 Hz screen gets 60 in steps of 2 and 3).
- **What the sibling wallpapers gained and this one does not need** (measured 2026-12-16): `DynamicDrawUsage` (Pit Wall: three
  sent such a buffer again in every pass) — here each goes once a frame all the same; many small buffers at 64 KB of video memory
  each — some 2600 at 60 platforms, 690 MB the whole process at 1440p; the shadow map's unread colour in one byte would give 12 MB.
  A frame at 60 platforms: 1.7 ms of steps, 7–9 of drawing (a third of it the shadow pass), the card under 1.
- **The geometry count is taken after a whole blink** (tests): `renderer.info.memory.geometries` counts what has been
  drawn, and a lamp that blinks is not drawn while dark — a count after one frame hangs on the moment (this, not a
  leak, was the "one geometry a forklift left behind"; the forklift is back on the Materials store).
- **Materials store** (`matstore`; the user, 2026-12-04): from Command 3, any number, room for materials alone
  (1500 / 4500 / 12000 — a Storage at level 3 holds 2400). One standing lets materials be **sold**: all that comes
  lands (ship, elevator, a contract's load), and what is over the stock kept goes at `MAT_SELL` $6 — half the
  market's $12 (`SIM.matSold`, `matKeep`, in `SIM.produce`). The stock kept is `S.sell.mat`, absent = 100 % (only
  what the store has no room for); the materials card steps it over `MAT_STEPS` (never below 25 %: builds take
  materials), and the market sells no more than up to it. Its model has no tanks (they read as oil): warehouses and
  container stacks, the yard under the gantry following the stock.
- **Intel** (`S.ops.intel`, from surveys): each adds `INTEL_PAY` 2 % to every charter offered from then on; FLIGHTS
  says what it has come to ("Intel bonus: charters pay +N %").
- **Hit on its sortie, a helicopter stops at the medbay first** (the user, 2026-12-04; view only, `js/helis.js`): a
  failed sortie comes in `FLY.med` earlier, to the nearest medbay with a pad (level 2 up; `medOf`, one helicopter a
  pad) — `meddown`, `medstay` (`MED.stay` s, rotors turning, two figures in white walk off: `medParty`), `medup`,
  then the `hop` to its own pad and down as the sortie ends. No such pad: straight home, as before.
- The dispatcher (`S.ops.auto`, on by default; off while away): on a beat of `OPS_BEAT` 5 s of game time every ready
  helicopter takes the contract that scores best under `S.ops.prio` and that there is fuel for. The beat is a grid in
  `S.t` and `tick` stops at it and at every helicopter's timer, so the same game results whatever the step (tested).
- Fuel: the command platform's own small still (`refine` 4 / 6 / 10 oil a min) feeds the first helicopter; a new game
  starts with 20 fuel, so the first flight leaves within seconds.
- People: `S.people.n` aboard (capped by `staffCap`: the sum of `staff`), the rest wait in `reserve`; who they are:
  "How the people work" below.
- **The view never feeds back** (`js/helis.js`): the phases follow the state's `st` / `t`; an inbound flight starts
  `FLY.lead` s before its sortie ends so it touches down on time; after a reload a helicopter out on a sortie is
  simply away. One helicopter a pad (`HELIS.busy`); an idle one gives its pad up (it is 'in the hangar': hidden).
  A flight that cannot be shown (no pad built yet) is not shown, and pays all the same.
- **The models** (redone at the user's word, 2026-12-02: the first ones were boxes): built Danger Close's way, in
  metres — a body lofted round through stations (`hLoft`: superellipse sections, the glazing set into its cells with
  the body left between panes as frames), stripes and bands following its curve (`hSkin`), then the parts. Each has
  its own silhouette: the Blackhawk low and wide with a tail wheel, the Puma tall with a row of windows and gear
  fairings, the **Chinook with two rotors turning against each other** on pylons and no tail rotor, the Viper narrow
  with a stepped canopy, stub wings and skids. ~2000–3000 triangles, 7–10 meshes each. `userData.R` is the circle its
  rotors sweep (the Chinook: both); nose, tail and blades stay within 11.5 m of the pad's centre (tested). Colours: `HELI_PAINT`
  (stage 9's schemes take it over). Look a changed model over in the showroom (`?h=`), sheets: `-g model`.
- **A slung load is set down before the landing** (the user, 2026-12-03: the container went through the pad and
  turned up beside it): the storage and the command platforms have a **cargo deck** (`cargoDeck` in the kit: a
  ledge off the -z edge with a marked box, open to the sky; `KIT.drop` → `P.drop`). A supply run comes in
  `FLY.sling` s earlier, over the cargo deck of the storage platform nearest its pad — the command platform's
  without one (`HELIS.dropOf`) —, phase `lower` (the container down onto the deck, let go), `hop` (over to its own
  pad), then `descend` as ever, touching down as the sortie ends. No cargo deck standing: beside the helicopter as
  before. Sheets: `-g sling`.
- **Routes** (the user, 2026-12-03: flights worth watching; `ROUTES`, `HELIS.pickRoute` / `path` / `dOut` / `at` in
  `js/helis.js`): a departure and a homecoming each take one — `direct`, `orbit` (once round its platform),
  `spiral` (a corkscrew over the pad), `slalom` (S-turns), `skim` (down to the wave tops beyond the base, spray
  under it), `bridges` (down into the lane between two platforms and under their gangway: `HELIS.bridge` picks one
  by the pad with no pier, building site or Iron Frame bay near). A route is a curve through a few points near the
  pad flown at `ROUTE_V`, then the old run to beyond the frame; a homecoming is the same way flown backwards and
  starts `ROUTES[kind].t` s earlier (picked ahead: `V.rin`), so it still touches down as the sortie ends. The
  Chinook flies only `ROUTE_HEAVY` (direct, orbit, skim). Damaged (it smokes), with a slung load, or back from a
  short hop: direct. The nose follows the way it moves, banked into turns (`steer`). `HELIS.force` / `?route=` fix
  one for the tests and sheets. A view only. **No corners on a way** (the user, 2026-12-03: the slalom turned in
  jerks of some 30°): the spiral (a climbing circle of 14 m through the pad, lying out towards the sea — at 8 m it was a turn on the spot), the slalom (a sine fading out) and
  `bridges` (straight to a 13 m circle in the water between its row and the next, round it into the lane, under
  the gangway) are drawn point by point; the others are a curve through their points that sets off straight (`B`)
  and ends heading for the run out (`E`), laid out again in even steps and eased (`ROUTE_EASE`). The routes test
  holds every way under 0.15 rad of turn a metre, the spiral by its pad and the turn into the lane clear of the
  other platforms' decks.
- **Rebasing** (the user, 2026-12-03): a helicopter at home and idle has MOVE beside SELL on its platform's card —
  then a list of the platforms with a free bay that take its type, the nearest first (eight at most). `SIM.canMoveHeli`
  / `moveHeli` (in `CMDS`) / `moveSites`: free, at once its new home (`i`, `j`, `slot`), state `move` for `MOVE_T`
  seconds by the distance, then ready. On the scene (`V.ferry`): spool, lift, the `hop` over to the new pad, down;
  a helicopter in its hangar, or one whose new pad is taken, turns up there unseen.
- **Turrets turn, they do not jump** (the user, 2026-12-03): `RAID.volley` gives a turret its raider (`t.track`,
  kept `TURRET_HOLD`), `updatePlatform` turns it after it at `TURRET_SLEW` and raises the barrel to it; it fires
  once it bears within 0.35 rad.
- **Door guns** (the user, 2026-12-03): the Blackhawk and the Chinook carry one in a door each side (`hDoorGun`;
  `userData.guns` the muzzle). Caught in the air by a raid — flying out, or home undamaged — the gunner on the
  raider's side fires with the base's guns (`RAID.gunships`, within `DOOR_REACH`; a third of the bursts hit). A view.
- **A helicopter under repair has its repair equipment round it** (`repairKit` in `js/helis.js`: a work stand, a
  tool cart, a generator, a panel off, cones — a view of `st === 'repair'`).
- The FLIGHTS card: the fleet with states, the board (a click sends the first ready helicopter that fits), AUTO
  on / off, the priority. **A helicopter may be picked first** (the user, 2026-12-04): a click on a ready one in the fleet list marks it
  (`c.heli`; again: nobody) — the board then shows each contract as it comes to for that one (`SIM.sortie`), those it cannot fly locked,
  and the next contract clicked is flown by it. It is docked over its button.

### How the people work (stage 6)
- **State** (`SIM_V` 3; `SIM.MIGRATE[2]` makes `S.people.n` people for an older save): `S.staff [{ id, s, d, g, at,
  w }]` — `s` the seed the name comes from, `d` the department (an index into `DEPTS`), `g` the grade 1–5 (`GRADES`:
  Deckhand, Operator, Specialist, Chief, Master), `at` the day of arrival, `w` seconds left in the medbay;
  `S.hr { next, rng, lv }`; a helicopter's `crew` [ids] while it is out. `S.people.n` always equals `S.staff.length`.
- **Names are never stored**: `SIM.person(p)` makes the name and the callsign from the seed and the pools
  (`NAMES`: four pools — English, Slavic, Japanese, Scandinavian, the user's choice — of 32 first and 32 last names each, `CALLS`). The callsigns were more than tripled (the user, 2026-12-04: the first lot was dull — nicknames of the kind real crews give: a mishap, a habit, the radio alphabet); **a pool made longer deals its entries out anew** (the pick is the seed modulo the pool's length), so that renamed every callsign once. **The pools are append-only** — a changed entry renames
  people in every save.
- **Nobody is managed by hand** (the user's choice). A newcomer goes to the department shortest of people for what it
  runs — each standing module level weighs for its department (`DEPT_OF`) — with its own aptitude counting for a head
  and a half (`assign`). A new game's four: one each in Extraction, Aviation (an Operator: the first pilot),
  Engineering, Intel.
- **A department's level** = ⌊√(its people's grades summed)⌋, the wounded not counted, up to 10 (100 points); past it a level every `DEPT_STEP` 10 points, `DEPT_MAX` 100 at most (1000 points; the
  user, 2026-12-04: ten was reached at 19 platforms of 80), and such a level counts `DEPT_LATE` a quarter of an early one in the bonus, the
  defence and the rating (`SIM.deptEff`; `deptNext` the points the next asks for). Level 1 is the
  baseline (a new game is unchanged); each level over it pays `k`: Extraction +5 % oil, Aviation +4 % flight speed,
  Engineering +4 % building speed (`SIM.speed`: with the workshop), Intel +1 % contract success, Medical +20 %
  recovery, Security +6 % escort pay (raids later). **A module's third level asks for its department at level 3**
  (`DEPT_GATE`, through `SIM.need`: the difficulty scales it) — `missing` reports `{ what: 'dept', d, need }`.
- Recruits come from crew pickup contracts (`hire`: aboard while there is room, the rest to the reserve; `intake`
  takes them aboard on the beat as quarters go up). Grades at hiring 1–4, better with the Comms tier. Promotion: one
  of a module's department when it is built or raised (`staffJob`), a sortie's crew 8 % a good flight (`PROMOTE`).
- A sortie takes its crew from Aviation's best who are free (`CREW` seats; nobody fit: hired hands fly it, the flight
  is never held). A failed sortie puts its crew in the medbay for `WOUND` 900 s × the difficulty ÷ the medbay's
  `heal` ÷ Medical; they mend on the beat (`staffBeat`).
- People draw from their own random stream (`S.hr.rng`), so they shift nothing else in a game.
- Events: `hired { ids }`, `wounded { ids }`, `recovered { id }`, `promoted { id, g }`, `dept { d, lvl }` (a level
  gained). `RADIO` reads every event out as a line; the CREW card (the CREW button or the bar's CREW cell) lists the
  departments (a click filters the roster) and the roster in pages sized to the window (a click on a person opens a
  record under the list: grade, department, status, the day they came aboard — and DISMISS beside it; `dismissed
  { id, s, d }` is the event).
- The radio feed is outside the interface's fade: `#hud.away` hides every child but `#radio`.

### The long game (stage 11, under way)
- **The rating** (`SIM.rating`, never stored): 8 / 20 / 45 a platform by its level, 6 a department level, 6 a
  helicopter, a quarter of a point a contract flown (2000 counted), 3 a raid held off (100 counted), 80 a special
  contract, the lighthouse's `glory`. `SIM.rank`: Outpost → Station (120) → Field base (300) → Sea fort (600) →
  Stronghold (1000) → Citadel (1600) → Motherbase (2500). Shown on the command platform's card. It opens looks
  (`need: { rating }`) and special contracts; nothing else reads it.
- **The memorial** (`beacon`, `max: 1` — "only one may stand"; **renamed from the Lighthouse by the user, 2026-12-03**,
  the key and the model stay; it now also gives `morale` 0.1 / 0.2 / 0.3 — `SIM.deptMul` makes every department's
  bonus that much larger — and is opened by the chain Roll of Honour instead of the third special contract): the money sink. Three levels (40 k / 260 k /
  1.4 M; 2 h / 12 h / 3 days), each `glory` 120 / 300 / 700 and nothing else. A banded tower in one quadrant with a
  turning lamp (a `radar` node with `userData.spin`), the keeper's house, a square with flags at level 2, a taller
  tower and a gilded monument at 3. No doctrine names it: **the XO never builds or raises it** (`xoPlan` skips
  what has no weight).
- **Chains of special contracts** (the user, 2026-12-03: more of them, for different levels of a base; `CHAINS` in
  `js/glory.js`). `SAGA` is one flat list, a leg is its index there (kept in saves: **new legs only ever at the
  end**), each leg names its `chain` (none: `wreck`, the first — its state is still `S.saga`); the others live in
  `S.chains { id: { step, at, n } }`, **made when first looked at** (`SIM.chain(S, id, true)`: no migration, `SIM_V`
  stays 8). Every chain offers one contract at a time, side by side with the others (`sagaOffer` → `sagaBusy`,
  `sagaMissing(S, id)`); a leg's `need` may name a rating, a department, a module or another chain; `team` /
  `ground` take people along as the variants do (`teamNeed`); `look` may be a list. What a chain gives is **read off
  its state** (`chainDone`), never stored apart:
  | chain | legs | asks for | gives |
  |---|---|---|---|
  | `wreck` The Wreck | Cold Trail … Iron Tide (7) | as before | looks, the Iron Frame |
  | `rush` Oil Rush | Wildcat, Heavy Iron, Claim Jumpers (a team of 2 SEC on the ground; any helicopter that carries people — no Viper needed) | from 10 min in; Ext 1, Sec 1 | `RUSH_OIL` 25 oil a minute for good (`SIM.wellOil`, in `rates`) |
  | `drift` Drifter | Adrift, Lines Aboard, Long Tow | rating 250, Int 2, Eng 2–3 | `DRIFT_LIMIT` +1 platform over the limit |
  | `flag` Black Flag | Dark Hull, Shore Party, Cut the Line, Boarding | rating 350, Sec 2–4 | the third leg: the Corsair looks (base, helicopters, the camouflage Boarding stripes); the last: a prize boat — `PRIZE_GUARD` 2 in the defence, shown by `GUARDS` (id `prize`, `PRIZE_PAINT`: dark, a black flag with two white bars crossed at its stern, always out round the command platform, `PRIZE_OUT` m outside the other boats' round) |
  | `hunt` Deep Contact | Sound Line, Datum, Hold Down, Surfaced | rating 600, Int 3–4, Sec 3–4 | the module `subpen` can be built |
  | `lift` Space Elevator | Falling Star, Loose Thread, Shepherd, Needle's Eye, Counterweight | rating 300 / 600 / 900, then Avi 4, Eng 4 | the module `elevator` can be built. A nod to a series of air-combat games in tone only (the drones round the tower, the flight down the shaft): **no name, craft or place of it** |
  | `names` Roll of Honour | Old Hands, The Bell, Last Watch | rating 700, Med 2, Eng 3, Avi 3 | the memorial can be built |
  | `prove` Proving Ground | Deep Draw, Blind Approach, Field Repair (a team of 3 ENG on the ground), Cold Read, All Hands, Live Fire — a leg a department | Command 3, rating 1000; Ext 4, Avi 4, Eng 4, Int 4, Med 3, Sec 4 | the module `academy` can be built |
  | `jungle` Cold Jungle | Righteous Mission, Operation Snake Catcher (one of SEC on the ground each; 6 h and 10 h, 60 % and 50 %) | Command 2, rating 600; Sec 3, Sec 4 | the special operative John Zmeyev joins Security |
  | `haul` Long Haul (`loop`) | one leg that comes round again | Command 3; once flown, again in `wait` 24 h of game time | long (240 min) and hard (60 %): each one flown takes `EASE.step` 2 % off what costs and times still are — compounded, with no floor (the user, 2026-12-05: the 40 % cap went; never nothing) (`SIM.ease`, applied in `SIM.prog` — the one place those are scaled) |
  A module opened by a chain names it in its `need` (`{ lift: 5 }`; `missing` → `{ what: 'chain', id, need }`). The
  rating counts a side chain's leg for `RATING.side` 30 (the first chain's 80). The dispatcher counts a special
  contract `SPECIAL_WORTH` beside its pay (Long Haul pays nothing) and saves fuel for the dearest on the board. In
  FLIGHTS each chain begun says what its next leg waits for; the radio says what a finished chain gave (`SAGA_SAID`).
  **A one-only module (`max`) leaves the BUILD list once it stands** (the user, 2026-12-03).
- **Rare contracts** (`HOT` in `js/ops.js`; the user, 2026-12-03): an offer of the board is one with chance `p` 5 %
  (off the same random draw as the rest — the stream is as it was), never two at once, never a survey: pay × `mul` 3
  (and × its greater length), `len` 1.4 × as long, `risk` 7 % likelier to fail, gone in 7 min. `c.hot`; in FLIGHTS
  a red warning triangle before its name and a reddish glow (`.hot`, `.warn` in style.css).
- **Contracts do expire** (asked 2026-12-03): a board contract lives `BOARD_LIFE` 10–25 min of game time
  (`fillBoard` drops it and offers another); only special contracts wait for ever.
- **Special operatives** (the user, 2026-12-04; `OPERATIVES` in `js/staff.js`): people with a name of their own, each brought once
  by a special contract's leg (`agent: key` → `SIM.recruit` in `sagaDone`; the event `operative`, read out as the row's `hail`). A
  person carries `u`, the key (**saved: append only**; `valid` refuses one it does not know); name, callsign, department and grade are
  the row's (`SIM.person`). They come aboard whatever the quarters hold, are never dismissed (`why: 'unique'`), and `tough` ones are
  never laid up (a failed sortie, a raid). In the roster: a gold star, the row's `bio` in the record, no DISMISS. A new one is a row
  there and an `agent` on a leg. The first: **John Zmeyev, "Jack"** (Security, Master, tough), who comes home with **Cold Jungle**
  (`jungle`: Righteous Mission, 6 h, 60 %; Operation Snake Catcher, 10 h, 50 % — from Command 2, rating 600, Security 3 then 4, one of
  Security put down alone each time; rebels in an unnamed jungle building a nuclear weapon of a new kind) — a nod to a jungle
  infiltration in another game, in tone and in names near it.
  **Eight more, one for every department but Security** (the user, 2026-12-05, who picked each from offered nods; **no powers of their
  own** — not `tough`, nothing but the name, the grade (Master) and the bio). Each chain's last leg brings its operative; its first
  leg's `need` names its department first (so a `team` is of it):
  | chain | legs | asks for | operative | a nod to |
  |---|---|---|---|---|
  | `whale` The White Whale | The Doubloon, Gam at Sea, The Chase (4 h, a team of 2 EXT ashore) | rating 500; Ext 3, 3, 4 | Owen Starling, "First Mate" (Extraction) | Moby-Dick's first mate |
  | `wing` One Wing | Mercenary's Contract, One Wing Home, Old Buddy | rating 300; Avi 2, 3, 3 + Sec 2 | Lenny Faulk, "Solo" (Aviation) | an air-combat series: the partner home on one wing |
  | `amber` Amber Squadron | Amber Noses, The Rival, Last Sortie | rating 500; Avi 3, 3 + Int 2, 4 | Ilse Varga, "Amber Four" (Aviation) | the same: the enemy aces with painted noses |
  | `unsung` Unsung Run | Dead Dogs, Demons of the Tale, The Ghosts Fly | rating 800; Avi 4, 4 + Int 3, 5 | Kay Nakase, "Blade" (Aviation) | the same: the squadron in disgrace |
  | `ace` Infinity One | Standing Stones, The Ribbon, Endless Loop (4 h, 60 %) | rating 1200; Avi 5, 5 + Sec 4, 6 | Morgan Byers, "Infinity" (Aviation) | the same: the lone ace known by his emblem |
  | `scott` Great Scott | Clock Tower, Lightning Rod (a team of 2 ENG ashore), One Point Two | rating 500; Eng 3, 3, 4 | Emmet Braun, "Doc" (Engineering) | a time-travel film's inventor |
  | `radio` Old Frequency | Frequency 140.96, Ghost Signal (one of INT ashore) | Cold Jungle flown, Int 3, 4 | Sig Ingram, "Sigint" (Intel) | the jungle game's radio team |
  | `house` House Call | Field Dressing, Movie Night (2 of MED ashore) | Old Frequency flown, Med 3, 4 | Clara Paramore, "Medic" (Medical) | the same team's doctor |
  | `shell` Shell Game (the user, 2026-12-08: the operative and the legs his) | Deep Dock (a team of 3 SEC ashore), Jump Jet (a gunship only), Oil Fence (one of INT ashore), Rooftop Exfil | rating 900; Sec 4, Sec 4 + Avi 4, Int 4, Sec 5 | Jack Raikovich, "Reaper" (Security; no powers, unlike Zmeyev) | the second game of the jungle game's series: the President held on an offshore cleanup plant, the rookie sent in alone |
- **FLIGHTS and the radio name the special contract a helicopter is out on** (`sagaName` in `js/ops.js`).
- **The journal** (the user, 2026-12-04; the card `log`, opened by QUESTS / MEDALS at the foot of FLIGHTS; `questsHtml`, `medalsHtml` in
  `js/ui.js`). **QUESTS**: a row a chain the player has had word of (`questSeen`: a leg flown, or one on the board or in the air);
  one picked (`c.q`): what the chain is about (`CHAINS[id].about`), every leg flown with its text and what it paid (`legGives`), **the
  next leg only** with what it waits for (`questWait`), then how many are still to come; a chain flown out shows all of it and what it
  gave (`CHAINS[id].gives` — never told before). A next leg that waits for a module still kept secret is not even named. **What each
  chain waits for stood in FLIGHTS, a line a chain: it is the journal's now** (FLIGHTS says only how many are under way — a phone's
  card was too long). **MEDALS** (`MEDALS` in `js/glory.js`, `SIM.medals(S)`; nothing stored): six records — contracts flown,
  platforms standing, raids held off, days of running, base rating, money earned — each a row of marks: a mark is a look's milestone
  (`LOOKS[…].need`: the look is its reward) or one of `more`, which give only the mark; the difficulty scales them as it does the looks.
  A medal's row is short (marks won, the count, the next mark, a bar); a click opens the looks its marks have brought (`c.m`); a mark
  not won names no look. **A look that is a medal's is not listed in the PAINT shop until it is won** (the list's filter on `why ===
  'need'`). A new record: a row in `MEDALS` and a counter in `SIM.medals`.
- **The training ground** (`academy`; the user, 2026-12-04; `js/staff.js`): its cell carries the order `tr { d, doc, n }` — the
  department on its courses (`null`: nobody new), the order they are taken in (`TRAIN_DOCS`: `top` the highest grades first, `low`
  the lowest, `even` one and the other in turn by `n`, the courses begun), set by `SIM.setTrain(S, d, doc)` (in `CMDS`; `undefined`
  keeps a half). A person on a course carries `tr`, the seconds left: `TRAIN` 1 h / 3 h / 8 h / 20 h by the grade held, × the
  difficulty (`trainTime`). `trainBeat` (from `staffBeat`) counts them down, gives the grade (`promote`: the event `promoted`) and
  fills the free seats (`DEFS.academy.seats`) from `trainPool` — fit, on the base, not a Master. On a course: status `training`,
  not flown as crew, not taken along, not dismissed; still counted in the department's level. The order changed: those on a course
  finish it. The ground knocked out: the courses wait; dismantled: they are gone. **No field of its own in the state and no
  migration** (`cell.tr` and `p.tr` are optional; `valid` checks both), `SIM_V` stays 8. It runs on the beat, so time away teaches
  within the cap on time away (the user's "a cap like the resources'" was read so — **to be confirmed**). The card (`trainHtml`):
  TRAINING with a button for the department (nobody → each in turn) and one for the order, a row a person on a course, the free
  seats. The XO never builds it (no doctrine names it). The model's levels differ plainly (the user: too alike at first): 1 — a
  one-storey schoolhouse, a low drill tower, an obstacle course; 2 — a school of three floors, the tower twice as high with a fire
  pan, a range, a helicopter's hull on a frame; 3 — a watch cab and flags, a hoist portal over the hull, a pool to ditch in, moving
  targets and a range hut, a simulator hall with its dome.
- **The space elevator** (`MODULES.elevator`): the anchor in one quadrant (drum, collar, four buttresses off the
  drum's rim so the walkways stay clear), the tether — a ribbon 1500 m up, part of the static model, lit at
  intervals — and two dynamic nodes `climber` (`P.climbers`; `updatePlatform` runs them: `CLIMB` — loaded at the
  anchor, up out of sight, back). `mat_up` is landed all the time (`produce`), counted in `rates().mat`.
- **The submarine pen** (`MODULES.subpen`, a pier): the boat is `submarine()` (js/platform.js: our own, no class or
  pennant), a dynamic node `sub` kept in `P.ships` (`sub: true, dive`): she rides the sea, goes under in `SUB_DIVE.t`
  s when a raid is on (`RAID.phase === 'wave'`) and comes up after it; under water `RAID.subFire` (every 3.5–7 s)
  puts a missile up through the surface at a raider in the frame (`userData.hatch`). She counts as guns for a wave.
- **Special contracts** (`SAGA`, `S.saga { step, at }`, `SIM_V` 7, `MIGRATE[6]`): a chain, one on offer at a time,
  outside the board's slots and never expiring, once the base has the rating and the department level it asks for
  (through `SIM.need`) and `SAGA_WAIT` 30 min have passed since the last. It names the helicopter types that may
  fly it (`fits`), is paid as written whatever flies it, and gives a look marked `special` in `LOOKS` — to be had
  no other way (`sagaDone` → `grantLook`). A failed one is offered again `SAGA_RETRY` 15 min after it would have
  been back. Four so far: Cold Trail (Ghost), Night Ferry (Ember), Broken Tow (Ironwork), Deep Salvage (Salvor);
  the legs that bring the Iron Frame home come after its concept is accepted. The dispatcher flies them like any
  other contract. In the FLIGHTS card they are gold with a star, and a line says what the next one waits for.
- **The Iron Frame — a concept only** (`js/frame.js`, the showroom: `?f=idle|walk|duck|vault|strike`, `&ft=` freezes
  the time). Our own machine. **The second design** (the user, 2026-12-03, on seeing the first — a walking rig of
  caissons, stacks and a lattice mast: "nothing of an oil platform on it; more triangular, futuristic, leaner"): a
  slim dark frame under pale faceted armour, every plate a wedge or a blade (`fPlate`: an outline extruded) — an
  arrowhead of a chest over a narrow waist, a wedge head with a lit visor, swept fins, blade forearms, knee spikes,
  spearhead feet, a few lit cyan lines (`fGlow`). Its colours are its own (`FRAME_PAL`), not the base's paint.
  Model space has its origin on the seabed: it stands ~55 m, wades with the sea at its knees (`FRAME_SEA` 14 m),
  ~41 m over the water. **Third pass** (the user: the chest jutted too far; a missile launcher behind the shoulder;
  more polish and detail; the corners eased): a flat chest cut at its corners (`fPlateX`), plates bevelled inside
  their outline, a six-tube pod on an arm behind the left shoulder (the node `pod`), skirts, rams, panel lines,
  louvres, a ridge down the spine. 4200 triangles, 24 meshes. A tree of
  dynamic joints; `FRAME.pose(F, kind, t)` is pure (the same t, the same pose) and returns the root's `{ x, y,
  jets }`. **walk**: a 7 s stride, ~5.6 m/s, the lower foot always on the bottom (the pelvis height is solved from
  the legs). **duck**: wades up, goes down to its chest with the hull leaning forward and its arms out ahead,
  shuffles under the gangway (everything under 22.6 m over the sea), comes up. **vault**: crouches, 3.6 s in the
  air on two jets with its legs tucked (its feet 26.5 m and more over the sea above the gangway), lands deep, walks
  on. **strike**: a swat with the right arm. Tested in `tests/frame.spec.js`; sheets `-g "frame "`.
- **The Iron Frame in the game.** `framebay` (one only, `pier: true` like the dock: its +z side is kept to the sea —
  `DEFS[key].pier` is what `canBuild`, the BUILD sites and `linkBase` read now; 150 k / 950 k / 5 M, asks for Command
  3 and a Workshop 2). **A platform like the others with buildings no other has** (the user, 2026-12-03, after a bay done wholly in
  the machine's look — dark deck, cyan lines — was turned down: "give it back the look of the other platforms, just
  put unique buildings on it"): the base's deck and paint (`PAL`), two claws arching out over the stand with a yoke
  between them, a gallery at its shoulders, a faceted hall, a tower cut at its corners, **a missile store** (a
  magazine behind blast walls, a rack of six rounds a level). **The machine's spares lie about the deck only once it
  is home**: the node `ironparts` (a forearm blade, chest plates, a shin plate, a head's shell — in `FRAME_PAL`
  colours), hidden when built, shown by `IRON.update`. Three more special contracts once it stands (Iron Rumour, Clear Water, Iron Tide —
  `need: { framebay: 1, … }`); the last has `frame: true`: `S.frame.home` (`SIM_V` 8, `MIGRATE[7]`), event `frame`.
  From then on `SIM.frameGuard` adds the bay's `frame` (6 / 9 / 13) to `defence` — nothing while the bay is knocked
  out — and the rating counts 300. It cannot be lost.
- **At the base** (`IRON`, view only): it stands in the sea `IRON_OFF` 34 m off the bay's middle, facing +x. **Its
  walk** is along that line — the water between its row and the next, which every gangway of the row crosses. The
  way is cut into cells of 76 m (`FRAME.LEN`): where a gangway crosses, the cell is a `vault` or a `duck` drawn at
  random, elsewhere a plain walk; `IRON_REACH` 4 cells at most, never past a dock (its pier and ship), never where
  no platform stands; a turn, and back the same way. The moves fit a cell exactly and hand the stride's phase on
  (`FRAME.pose(F, kind, t, ph0)` → `ph`). It goes by itself every `IRON_REST` 5–10 min, and walks in from the far
  end when it first comes home. **In a raid it hunts** (`mode: 'hunt'`; the user, 2026-12-06: it stood at its stand turning
  on the spot, and its swats hit the air — the old blow killed whatever was nearest within 62 m of the stand, wherever the
  fist was): for the whole raid on the screen (`RAID.phase === 'wave'`, not the sirens' `S.raid.alert`) it goes along the
  same line, a move at a time (`huntLeg`: the half walk off its stand, then a cell — a gangway vaulted or ducked, drawn
  each time), to the stop (`stopAt` / `stopOf`: its stand and the cells' ends, as far as `plan` allows either way) nearest
  the raider it is after (`huntPick`, kept 2.5 s by the clock: the nearest of **its own raiders** first, else the nearest
  in the frame that is no jet and comes within 0.8 × `IRON_GRAB` of the line; one it stood facing `IRON_STALL` 6 s
  without a swat is let be for 10 s), turning to its way first
  (`IRON_YAW`); a move once begun is finished; a raid begun during a walk takes over at the end of that move. Within
  `IRON_NEAR` 45 m of it along the line it stays, faces it, and swats a drone or a helicopter that comes within
  `IRON_GRAB` 70 m: the raider is held (`e.held` — `RAID.wave` leaves it alone, `drop` / `kill` let go) and drawn in
  over the wind-up to where the fist comes down (`IRON_FIST`, measured off the 'strike' pose: some 26 m ahead at 25 m
  up, 8 m at 60), and at the blow (`hit` 1.88 s) it is killed and flung ahead and down. A boat within `IRON_STOMP` 20 m
  is trodden under; the pod's missile (`IRON.onBeat`) goes at one of its own boats first, then at a boat — never at its
  own that fly (the fist's). The raid over, it walks home and stands.
  **Its own raiders** (`e.prey`; the user, 2026-12-07: a hundred metres out it turned on the spot again — the others
  circle their platforms 52–108 m round, out of reach of its line, and the guns took what came near): while it hunts
  `RAID.wave` keeps `IRON_PREY` 2 of them up (`RAID.spawnPrey`, in turn `RAID_PREY` drone, heli, drone, boat), over the
  wave's number (`size` leaves them room in the pool). Each comes in from beyond the frame to a stop one or two from the
  machine's (`IRON.preyAt`; its centre `e.O`, its stop `e.stop` — the machine goes straight there) and circles it at
  28–42 m, at 0.45 of the usual pace so the machine turns faster than it goes round; a boat circles at 36–44 m and
  closes in 1.2 m/s, under its feet in the end. `RAID.inFrame` leaves them out (and any raider held in a swat), so no
  turret, guard, helicopter, sub or launcher fires at them; `RAID.hurt` does nothing to a held one.
  A breach's raider is never held (its missile must land). Sheets: `-g "iron raid"` (close on the machine). Foam
  where it wades, flame under a vault, a ring of spray where it lands. The supply ships' lane (49.5 m) passes clear
  of it (it reaches 42.5 m).
- **Its skins** (`LOOKS.frame`, the slot `frame` in `S.look`): hull / shade / frame / glow over `FRAME_PAL`
  (`buildFrame(pal)`; a change builds the model again). **Kept out of sight until the machine is home** (the user:
  no spoilers): `lookState` answers `hidden`, the PAINT card has no IRON FRAME tab before that.
- **Kept as a surprise** (the user, 2026-12-03): a module marked `secret` in `DEFS` (the bay, the memorial, the elevator, the submarine pen) is left off the BUILD
  list until what it asks for stands — a `need` may name `saga: n` (so many special contracts done: the bay asks for
  the first, Cold Trail) or a chain (`names: 3` — the memorial, with Command 3 and 16 platforms, so nobody sinks
  an early game into it) (`secretKey` in `js/ui.js`); the FLIGHTS card says nothing of the special
  contracts before the first one (Cold Trail) is on the board, and never names a secret module a later one waits
  for. The rules in `SIM` are unchanged: it is the interface that keeps quiet.
- Not done: the machine does not leave its row or cross to another (it fights from anywhere along it); no arrival by barge.

### The supply ship, the last properties, the long run (stage 10)
- **The dock's materials come by ship.** Nothing about it is stored: `SIM.shipAt(S, cell)` reads the ship's place
  off the game clock — a call every `SHIP_EVERY` 900 s, shifted per dock (`shipOff`), `SHIP_STAY` 180 s alongside →
  `{ st: 'away' | 'moored', left }`. A dock's `mat_in` is still its average a minute (the bar shows it); it is
  landed five times as fast while the ship is there (`shipMat`, in `produce`), up to the store's capacity. Leaving,
  the ship takes oil: up to the dock's `hold` (150 / 400 / 1000), never more than `SHIP_OIL` half of the stock, paid
  at `SHIP_PREMIUM` 1.3 × the market. `tick` stops at every arrival and departure (`shipNext`), so the result does
  not depend on the step; events `shipin { i, j }`, `shipout { i, j, oil, money }` (`shipStep` compares the state
  before and after a step: no double count at a boundary). A dock knocked out is not called at. Time away counts
  the calls like everything else (the summary says how many).
- **On the screen** (`SHIPS`, `js/ship.js`): a 46 m supply vessel per dock, built when the dock stands and hidden
  while away. The last `SHIP_FLY.in` 90 s of 'away' it runs in from beyond the frame along the lane between the
  rows of platforms (from +x, slowing to a stop abreast of its pier, then `side` 22 s sideways to it; the lane is
  `lane` 49.5 m from the row: clear of every pier and moored ship in it, which reach 43 m, and of the next row's
  decks from 56 m), lies at the pier's end riding the sea
  while the six stacks on its deck (`load0`–`load5`, dynamic nodes) go ashore one by one, then runs out the other
  way for `SHIP_FLY.out` 75 s, with a bow wave and a wake (`FX.foam`). The pier's end is its berth: the dock's small
  boat there is gone (level 2 and 3 keep the one at the side). Without the game (`?base=`) it lies alongside. A new
  paint scheme rebuilds it with its platform. It passes under gangways (18 m to its masthead, decks at 24).
  Two ships under way in one row's lane at the same moment may still overlap (their calls are shifted per dock, so
  it is rare).
- The dock's card says when the ship is due or leaves.
- **Properties added**: `interface` — full / the radio feed only / none (`body.hud-radio`, `hud-none`; CSS only,
  the game runs the same); `resetprogress` — a box that, **when it goes from off to on while the wallpaper runs**
  (`resetProp`: the last value is kept in `mb.prop.resetprogress`; WE sends every property at each start), puts a
  question on the wallpaper (`UI.ask`, `#ask`: shown whatever `interface` says); RESET there calls `GAME.reset`
  (a snapshot first). Still to come with the Save card: listing and restoring snapshots.
- **The long run** (`tests/soak.spec.js`, ~40 min of the scene: every kind of thing at once, music on, weather
  turning, paint changed, cards opened): geometries, textures, scene objects, light materials, the shared
  vertex-colour materials and DOM nodes are counted after 10 minutes and again after 40 and must not have grown (but for the helicopters' slung containers, made once each: three objects a helicopter of slack).
  It does not measure the JS heap or a real GPU's memory.
- `preview.gif` (WE's thumbnail, named in `project.json`; the user, 2026-12-03: animated, a close frame of a small
  base with its helicopter climbing away) is made by the sheet `-g "preview gif"` (`tools/preview.spec.js`: 44
  frames of 360², written by our own `tools/gif.js`; keep it under 1 MB, the Workshop's limit) → copy
  `test-results/preview.gif` over it.

### The paint shop (stage 9)
- **State** (`SIM_V` 6, `MIGRATE[5]`): `S.look { base, heli, camo, camoH, got }` — a colour scheme and a camouflage
  for the platforms, the same for the helicopters; `got` lists what was bought or given (`'slot.id'`). Every entry
  is in `LOOKS` and opens one way: `free`, a milestone `need` (platforms standing, contracts flown, raids held,
  days the game has run — through `SIM.need`, so the difficulty scales it) or a `price` (money, not counted into
  the base's worth). `SIM.grantLook` gives one outright: what a special contract will pay with (stage 11). Looks
  change no number of the game.
- **A base scheme is a set of `PAL` values** (`pal`: leg, white, sand, olive, orange, green…). Applying it
  (`PAINT.sync`): `PAL` = `PAL0` + the scheme, every platform removed and built again by `GAME.sync` — colours are
  baked into vertices, the kit is seeded, so the platforms are the same but for the paint (tested vertex for
  vertex). **So a builder must read `PAL.x` when it runs, never keep a colour in a constant.**
- **A helicopter scheme** gives C / C2 / T for every type (`stock`: each type's own `HELI_PAINT`);
  `HELIS.repaint()` drops the views and they are made again (`buildHeli(type, PAINT.heliPaint(type))`).
- **Camouflage is a shader, not geometry.** Merged static meshes share a handful of vertex-colour materials
  (`VC_MATS`, now `MeshPhongNodeMaterial`s whose colour node is `CAMO.node()`): the vertex colour, and — when a
  camouflage is set — a pattern in model space (`attribute('position')` of the merged mesh: it stays put on a
  platform and turns with a helicopter) over the vertices whose `aPaint` is 1 (platform paint) or 2 (helicopter
  paint). `mergeStatic` writes `aPaint` from `PAINT_OF` (colour → flag), which `PAINT.roles()` fills: the `PAL`
  roles `PAINT_ROLES` (leg, white, sand, olive) and the helicopters' C / C2. Decks, steel, pipes, glass, containers,
  rotors and the raiders are not paint. Styles: `blotch`, `splinter`, `stripes`, `dazzle`, `digital`, `wave`, `spots`, `mist`, `bands`,
  `leopard`, `weather` (the paint faded and streaked with rust: the one fixed colour) — all in the paint's own tones (below). `CAMO.set` rebuilds the node:
  those few materials compile again, once.
- **A camouflage has no colours of its own** (the user, 2026-12-03): it is a pattern over the paint under it — the
  vertex colour, a darker and a paler tone of it (`tone` in `LOOKS`, `CAMO.node`), so every scheme wears every
  camouflage in its own colours; the card's swatch is `camoTones` over the scheme in use. What had differed only
  in colour became patterns of their own (the keys are kept for the saves): helicopters' `sea` → Waves (`wave`),
  `desert` → Pebble (`spots`), `ghost` → a soft mist (`mist`), `zebra` → Bands (`bands`); new for money: the
  **Flamingo** scheme (pink) and **Leopard** (`leopard`). Weathered keeps its rust.
- **On a phone** the PAINT card shows the schemes or the camouflage, one list at a time, two swatches a row
  (`c.part`), and the CREW card's roster loses rows until the card fits between the bar and the buttons (`c.cut`,
  `UI.room`).
- **Paint flags are bits** (`PAINT_OF`: 1 the base's, 2 the helicopters'; `PAINT_KIND` is what is being built —
  `buildHeli` sets 2): a colour that is both (Yard yellow) no longer puts the helicopters' camouflage on the legs.
- **A new scheme or camouflage is an entry in `LOOKS`** (a new style: a branch in `CAMO.node`'s `pattern`).
- The PAINT card (the PAINT button): BASE / HELICOPTERS, swatches four to a row on a wider card (`#card.wide`), a locked one says what it asks
  for and how far along it is, one with a price is bought with a click.
- **The bottom buttons step back** (the user, 2026-12-02): `#btns` and `#view` go 70 % clear (`.dim`) when the
  pointer has not been over them for `BTN_DIM` 20 s and no card or mode is open; the pointer over them brings them
  back (CSS `:hover`, then `UI.dims` resets the count) — **in Wallpaper Engine only** (`CFG.we`: the audio listener is
  there, or properties have arrived; the user, 2026-12-03: in a browser nothing fades and nothing dims); opening a card or a mode brings both groups back at once (`UI.wake`) and keeps them so while it is open. The whole interface still fades when the mouse is still.
- Not seen on a real GPU: the patterns' look and cost at full screen (five noise lookups a pixel at most).

### Music and raids (stage 8)
- **No sound is ever played**: the wallpaper listens (WE's audio listener: 128 values some 30 times a second,
  `project.json` `supportsaudioprocessing`). `AUD.armed`: 5 s of sound arm the base (a notification ping does not),
  5 s of silence stand it down. `AUD.pulse` (a kick's afterglow) makes the flares leap — in every mode, `off` too.
- **A wave is decided in `SIM` the moment it starts** (`GAME.cmd('raidWave', now)`): held off with the chance
  `repelChance` = 25 % + 72 % × D / (D + threat) — D the defences (`guard` of every defence module, half of
  Security's level, an attack helicopter at home), the threat 1 + log₂(1 + worth / 4000) — or it gets through.
  Held: salvage (money and materials, +10 % a wave on a streak, to +100 %). Through, in the mode `losses`: a module
  knocked out (`cell.down`: it gives nothing — `SIM.on(c)` — and one or two of its department are hurt) or a
  helicopter hit on its pad (`hit`: paid for with what money there is, `HELI_DOWN` × the usual repair).
- **The day's budget** (`raidBudget`): at most `SIM.raidMax(S)` losses (`PROGRESSION[…].raids`: 1 / 2 / 3 / 4) in any 24 h of **real** time
  (`S.raid.log`), together worth at most `RAID_SHARE` 5 % of the base (a loss dearer than what is left of that is
  not taken). Past it, and in the mode `cosmetic`, a breach harms nothing. The command platform is never hit;
  levels and platforms are never lost; money never goes negative. A clock set back does not bring the budget back.
- **Repair** (`SIM.repair`): 15 % of the money and 10 % of the materials the module's levels cost, a quarter of
  its last level's time (the difficulty scales all three), not counted into the base's worth. With the autopilot
  on `assist` or `full` damage control does it by itself as soon as it can pay (`fixStep`, on the XO's beat); `off`:
  the REPAIR button on the module's card.
- **The sirens** (`S.raid.alert`, set by the view for the length of a wave, cleared by `resume`). Nothing stops for
  them (the design said building and flights wait; with music on all day that would stop the game). Instead (the
  user, 2026-12-02): **in the mode `losses` (`SIM.raidRush`: only where there is something to lose — the user,
  2026-12-03) a sortie sent out under a raid takes `RAID_RUSH` 75 % of its time, and a helicopter leaving
  or coming home through one may be hit** (`raidFlak`: `RAID_FLAK` 30 % with no defences, less with them) — the
  sortie fails, it lands damaged (`hit`), its crew is hurt. Only in the mode `losses` and only within the same daily
  budget as every other loss. The attack helicopter takes no contract during a raid: it defends.
- **Alarm beacons**: four red lights at each deck's corners (`addPlatform`, `userData.alarm`), lit and blinking only
  while the alert is on, day and night.
- **The attack helicopter goes up** (`HELIS` phase `cap`): at home and ready when a wave comes, it spools up, lifts
  and flies round the middle of the view, firing with the turrets (`RAID.gunships`), then lands on its pad. A view
  of its own: in the game it never left (`ready`, and it counts in `defence`).
- **A raid lasts as long as the music** (the user, 2026-12-03: it ended after one wave): the game decides a wave
  only every `RAID_NEXT` as before (`RAID.start`, then `rewave` in a raid still going on: `decide`), the sirens
  (`S.raid.alert`, with all it does to flights) sound for `RAID_LEN` after each decision, and between decisions
  the fight goes on on the screen — raiders shot down are replaced (`spawn`, up to `size` = the game's count ×
  `RAID_MANY` 2: twice as many as before; the pool is 26), the guns keep firing. It ends `RAID_QUIET` after the
  music does; music back after a quiet passage takes the fight up again at once (`RAID.resume`: nothing decided,
  the next wave when it was due). RAID in the bar and the alarm beacons stay on for as long as the raid is on the
  screen (`RAID.phase`), not only while the sirens sound. **AUTO RAIDS** on the command platform's card, in a browser only (`RAID.setSelf`, kept in `mb.web`):
  raids come by themselves at random (`RAID_SELF`), no music needed.
- **On the screen** (`RAID`, the leading instance only): waves come `RAID_FIRST` 8–15 s after arming, then at
  least `RAID_NEXT` 4–8 min apart however often the music stops and starts; a wave lasts `RAID_LEN` 52 s. Two to
  eight raiders (boats; drones and a helicopter as the threat grows) spiral in from beyond the frame to a ring
  round the platforms nearest the view. Turrets lay on the nearest and fire on the low beats (a steady rate when
  the music has none), a defence platform of level 2 and up sends a missile on a strong beat, the raiders fire back
  on the mid beats (sparks only). A breach is one raider's missile (it cannot be killed before it fires) into what
  `SIM` says was lost; **until it lands the loss is veiled** (`RAID.veiled`: `P.down` stays false, the helicopter
  does not smoke). Music stopping mid-wave: they turn away, the loss is shown at once.
- Everything is pooled: 6 boats, 4 drones, 2 helicopters built in `RAID.init`, tracers and sprites from their
  pools; a wave makes no geometry (tested).
- Settings: the command platform's card (RAIDS: the mode; it shows how often the base holds; with losses on it
  says flights go out quicker), the WE properties `raids`, `audiosensitivity` (applied when changed, as the
  autopilot's), `?raids=`, `?demo=124`.
- **The wallpaper standing still** (paused under a full-screen window, asleep): the scene's clock stops with it, so
  on coming back `GAME.back` calls `AUD.stood()` (nothing is known to be playing: the latch lets go in a second
  unless sound is fed again) and `RAID.stood(gap)` (if the music is then found gone, the real time stood counts as
  quiet: the raiders turn away at once, or the raid is over after `RAID_QUIET` + 45 s of it). The user, 2026-12-03:
  music switched off during a pause, the raid went on for a long time. With the music still on the raid carries on.
- **Raiders curve onto their ring and off it** (`TURN_IN` 3.2 s, `e.s` in `RAID.place`; the user, 2026-12-03: an
  aircraft changed course by some 90° at once where its run in met the ring): the run in flattens into the ring,
  the way out opens from it; a jet rolls into its bank. **One shot down keeps its way on** (`e.wx` / `e.wz` kept by
  `place`, taken by `kill`): it falls ahead of where it was hit, nose going down, rolling — not straight down.
- **The attack helicopter in a raid** (`HELIS.capStep`, `CAP`; the user, 2026-12-03: as in Danger Close, its nose
  on the enemy): a course and a nose apart from each other — fast with its nose where it goes, in to the nearest
  raider in the frame; within `brake` of that raider's ring slow, sliding round it `ring` m off with its nose (and
  its pitch) on it for `hold` s, then the next; round the base when there is none. Its gun fires only at that
  raider and only within `cone` of the nose (`RAID.gunships`). **It stays up for as long as the raid is fought**
  (it used to land 48 s into the first wave and sit through the rest: the wave's clock, not the raid's): down after
  `CAP.quiet` s without music or `CAP.idle` s of an empty sky. Ready but kept for a raid, FLIGHTS says so
  (`heliBusy` in js/ui.js: "up against the raid" / "standing by for the raid", a contract only it could fly "held
  for the raid" and its button off).
- Left out for now: the tempo speeding the sea.

### Time away, the autopilot (stage 7)
- **Back after a while**: `GAME.away` (what `SIM.resume` returned) is summed up by `UI.welcome` in the `#away` panel
  when at least `AWAY_MIN` 600 s were credited — money earned, stock changes, jobs finished, helicopters home,
  recruits, and whether the cap cut it. It stays outside the interface's fade and is put away by a click or
  `AWAY_SHOW` 40 s **after the first mouse movement** (nobody may be there when the wallpaper starts). The radio says
  welcome once. Time away is passive: jobs finish, what was in the air comes home, nothing new takes off or is ordered.
- **Autopilot** (`S.auto { mode, doc }`, `SIM_V` 4, `MIGRATE[3]`): `off` — nothing is done (the dispatcher off too);
  `assist` (the default) — the dispatcher flies, the player builds; `full` — the XO also orders platforms and
  upgrades. Changed on the command platform's card, by the WE properties `autopilot` / `doctrine`, or `?auto=` /
  `?doctrine=`. **A property is applied when its value changes, not at every start** (`GAME.prop` remembers the last
  one in `mb.prop.*`): WE sends every property at each start, and what was picked in the game must stay.
- **The XO** (`xoStep`, every `XO_BEAT` 30 s of game time, never while away, at most `XO_JOBS` 2 jobs going): scores
  everything that could be done — a module on the nearest free site, an upgrade — by the doctrine's weight over the
  levels of that module already standing, cheaper things a little ahead; Command's own upgrade weighs in when the
  platform limit is near. It saves up for the best unless something nearly as good (60 %) can be paid for now, buys
  the materials it is short of at the market price, and only ever calls `SIM.build` / `upgrade` / `buy`: the same
  prices, requirements and department gates as the player. An order is the event `ordered { act, key, i, j, lvl }`.
- **One game per storage, nothing shared** (the user, 2026-12-03: the displays turned out to have separate saves in
  Wallpaper Engine, so the leader lock, the followers and `mb.cmd` were removed). Two browser tabs on one address
  each run their own copy and both write the save: the last one wins. **Everything the player does still goes
  through `GAME.cmd`** — a `SIM` method listed in `CMDS`. A second page over the same storage in a test is
  `new Wallpaper(page2).boot({ keep: true })`.

### The view (the user, 2026-12-02: a movable camera, so the base need not fit the screen)
- The frame follows the base while it is small (`BOUNDS.viewH`); past `VIEW_FIT` 400 m of height (about 5 × 5
  cells) it stops growing. Then the player moves about: **a drag on the scene or the arrow buttons pan** (`viewPan`,
  `viewStep`: a third of the frame a click; `VIEW.px` / `pz`, metres from the base's middle, held within its extent + half
  a frame) — **only while the base does not fit the frame** (`viewRoam`; the user's wish: no dragging a small
  base about; the arrows and the grabbing hand show only then, `body.roam`) —, the **+ / −** buttons zoom (`viewZoom`:
  `VIEW.k`, from `VIEW_MIN` 90 m out to the whole base or `VIEW_FAR` 760 m), **◎** comes home (`viewHome`). The view
  is kept in `localStorage` (`mb.view`). No wheel, no keyboard (WE passes neither). **Whether WE passes a drag is not
  known** (the user had not tried): the arrows do the same without one.
- A press that travels more than 6 px is a drag, not a click (`UI.drag` / `dragged`): it opens no card.
- What goes with the look-at point (`updateCameraPose`): the sun and its target (`SUN_DIR`: the shadow camera is
  fitted to the frame as before), the water plane on its 8 m grid with `waterUniforms.uOff` (the waves are a function
  of world position on the GPU as on the CPU), the rain. Helicopters leave for and come from beyond the frame
  (`HELIS.far` is measured from `CAM_TGT`).
- The WE property `zoom` still scales the whole thing; orbit and drift turn about the look-at point.
- **The camera's near plane is behind it** (`-CAM_D * 4`; an orthographic camera may): zoomed all the way out on an
  upright screen the frame reaches some 2 km towards the camera, which stands `CAM_D` 900 m from the middle, and a
  helicopter flying out that way vanished in mid-frame (the user, 2026-12-03).
- **Not measured**: the frame rate with 60–80 platforms on a real GPU (each is 10–30 draw calls; those off the frame
  are culled, a full zoom-out shows them all).

### How a platform goes up (stage 4)
- **Building stages**: the builders wrap each thing that goes up as one step in `stg(() => { … })` — the jacket,
  the cellar deck, the main deck (`platformBase`), then each structure of the module, big ones first, the yard last.
  `buildPlatform(key, 1, { upto: k })` is the same build stopped after stage k, stage k wrapped in `scaffold` (round
  its measured box; not round a stage spread over the deck, and not round a part marked bare — `stg(fn, true)`: what
  hangs over the sea or is a frame itself, a helideck, a crane, a flare boom, a pier). The works: a `barge` (a `ship`
  with a `crane`) alongside until the main deck is on, then two `towerCrane`s standing off its edges (the user,
  2026-12-02: no barge at the late stages, cranes on the platform, no scaffolding on overhanging parts). **A new structure in a module goes into a `stg` of its own**; what stages share is declared outside them.
- The stage follows the job's time: `stageOf(key, job)` = its progress × `stageCount(key)`. Nothing about it is
  stored, so a reload or time away lands on the right stage. `GAME.step` re-syncs when `staged()` says a site moved
  on (no event for it). A gangway appears once both ends have a deck (`P.deck`).
- An upgrade: the standing model keeps working, with scaffolding round its two biggest single structures and the
  tower cranes (`{ works: true }`), then the new level's model replaces it.
- **The kit never calls `Math.random`**: `krand` / `krandi` / `kpick` (a seeded stream: the platform's cell, re-seeded
  per stage), so a platform looks the same at every stage and after every reload (tested).
- The interface (`js/ui.js`) keeps no game state: it reads `GAME.S` through `SIM` and acts through `GAME`. A click
  finds its cell on the deck plane (`cellAt`). English only; no scrolling, no keyboard; cards stay above
  `CFG.hudBottom`. Off with `?base=` and `?hud=0`. `wp.snap(file)` in the tests saves the page with the interface.
- Test layouts: `?base=build:rig` (every building stage of a module), `?base=works:quarters&lvl=2` (an upgrade).

### How the game runs (stage 3)
- **`SIM` owns the rules, the state is plain JSON, the view only reads.** The state: `{ v, created, lastSeen, t, rng,
  prog, res: { money, oil, fuel, mat }, sell: { oil, fuel }, cells: [{ i, j, key, lvl, job }], stats, ext }`.
  `lvl` 0 = a platform still being built; `job = { to, left, total }` while building / upgrading (an upgrade keeps
  the module working at its old level). `ext` is the room for later stages (helicopters, staff, cosmetics, prestige).
- **A cost, a duration, a threshold is never a bare number where it is used**: `SIM.cost(S, key, lvl, newSite)`,
  `SIM.time(…)`, `SIM.need(S, v)`. They apply `PROGRESSION[S.prog]` (and the workshop's discount). A change of
  difficulty leaves a job under way alone. Income is never scaled.
- Production (`produce`): oil drawn → refined (`REFINE` 2 oil per fuel) → **what is over the stock kept
  (`S.sell`: a share of the capacity, oil 0.1, fuel 0.5) is sold as it comes**, so nothing is lost and income starts
  at once. Materials: from the dock (per min) up to the store's capacity, or bought at `PRICE.mat` (dear). Storage
  matters for materials (a level-3 module asks for more than the command platform holds) and for the fuel reserve.
- `tick(S, dt)` stops at every job's end (rates change there), in steps of `SIM_STEP` 30 s at most, so a frame, an
  hour and three days give the same result; it returns events (`built`, `upgraded`).
- Numbers to tune live in `DEFS` / `BASE` / `PRICE` only. Pace at `standard`: the first rig is affordable ~10 min in.
  Command level sets the platform limit (**8 / 24 / 80**) and asks for platforms standing (6 / 18) to upgrade.
- **Pace (the user, 2026-12-02: slower, and a base that can go on growing)**: a platform's base is dearer by
  `BASE.growth` for each of the first `BASE.early` 12 standing, then by `BASE.late` (materials: `matGrowth` /
  `matLate`), so the eightieth is out of reach for months but never forbidden; levels 2 and 3 cost 6–10× and 5–7×
  the level before and take 5–9× as long. Measured with `autopilot: full`, balanced, running round the clock
  (2026-12-02): 8 platforms in 2.5 h, 12 in 10 h, 20 in 31 h, 24 in 2 days, 40 in 12 days, 50 in 38 days, 57 after
  90 days. Before the change: 19 in a day and the limit of 20 the day after.
- Time away (`SIM.resume`): capped by `offlineCap` (8 h; Comms 24 / 48 / 72), a clock set back credits nothing and
  never moves `lastSeen` back. `GAME.away` holds the summary (shown from stage 7).
- **A new field in the state = a new `SIM_V` and a `SAVE.MIGRATIONS[old]`**; `SIM.valid` must still accept it.
- `?base=` test layouts run without the game (`GAME.on` false): nothing loaded, nothing saved. `?prog=long` and the
  WE property `progression` set the difficulty (the property wins over the save).
- Console: `GAME.S`, `GAME.build(i, j, key)`, `GAME.upgrade(i, j)`, `GAME.buy(n)`, `GAME.exportCode()`,
  `GAME.importCode(code)`, `SAVE.snapshots()`, `GAME.restore(key)`, `GAME.reset()`.

## Running & testing
- Browser preview: `python -m http.server 8769` in this folder → `http://localhost:8769/` (and `/showroom.html`). URL
  parameters: `?hour=22`, `?zoom=150`, `?az=120`, `?cam=orbit` / `drift`, `?camspeed=3`, `?waves=150`, `?weather=storm` / `?wint=150`, `?bloom=0`,
  `?shadows=0`, `?ts=N` (time scale), `?gl=webgl2`, `?prog=long`, `?auto=full` / `?doctrine=economy`, `?raids=cosmetic`, `?demo=124` (a synthetic beat: music), `?base=` / `?lvl=` (above), `?gputime=1` (GPU times for `perfReport`), `?fps=0` (no frame limit in a browser).
- WE: "Open from File" → `project.json`.
- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1 [file / -g pattern]` (Playwright in Docker, no
  local Node; `$env:SEED = N`). The harness (`tests/support/harness.js`): seeded `Math.random`, fixed date, no
  `requestAnimationFrame` (time advances through `wp.sim(sec)`), `__t.render()` draws a frame as three's animation
  loop would, `wp.shot(file)` saves it. Run them after a change.
- Review sheets: `tools/test.ps1 -c tools/preview.config.js [-g "screens|base|row|weather|model"]` → `test-results/*.jpg`.
- `repo.spec.js` checks the cache-buster, the load order line above and the three.js version.

## Rules / conventions
- **A WE dropdown option is at most 18 characters** (the user, 2026-12-03: longer ones are cut off in the list); what
  it means goes into the property's own text or the README.
- **After changing any JS/CSS file, bump the cache-buster** `?v=N` on all `<script>`/`<link>` tags in `index.html`
  (WE's CEF caches aggressively). Current: `v=119`.
- Personal git identity in this repo (`wladbelsky`, set locally); remote `origin` = github.com/wladbelsky/MotherBase. Commits and pushes only when asked.
- **Code is formatted by Prettier** (the user, 2026-12-14: the dense one-liners of the sibling projects went — a comment put
  into the middle of a long line swallowed the code after it, some eight times in another project): `.prettierrc.json`
  (width 120, single quotes, semicolons), `.prettierignore` (the vendored `three.min.js` and `qrcode.js`). **A comment
  stands on a line of its own, or at the very end of a line**, never with code after it. After editing, run
  `npx prettier --write <files>` in the Docker image (`docker run … mcr.microsoft.com/playwright:v1.63.0-noble`, as
  `tools/test.ps1` does); `tests/repo.spec.js` fails on a file that is not formatted. The one formatting commit is in
  `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs`). No minified build: the files
  are loaded from disk in WE. Short comments, `const` scratch vectors at module level, as before.
- No scrolling UI and no keyboard input in Wallpaper Engine (it passes neither): what does not fit is paged there. In a browser a card too tall may scroll (`UI.fit`).
