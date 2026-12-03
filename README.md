# Motherbase

An idle game as a live wallpaper for Wallpaper Engine: an offshore base on oil platforms that grows over weeks.
Helicopters fly contracts and bring back money, materials and people; a supply ship calls at the dock; new platforms
and modules are built with what they earn. Isometric three.js scene (WebGPU, WebGL 2 fallback), time of day from the
PC clock, progress kept in `localStorage` with backups.

It is a piece of entertainment in the style of a video game, not a model of anything real.

**Play it in a browser: <https://wladbelsky.github.io/MotherBase/>** — it can be installed from there as an app
(the browser's menu: *Install* / *Add to Home Screen*, or the row in **⚙** settings).

![The base](screenshots/base.jpg)
![Night](screenshots/night.jpg)
![Paint](screenshots/paint-navy-splinter.jpg)

## What there is
- **A base that grows.** Sixteen kinds of platform (rig, refinery, tanks, helipad, hangar, quarters, workshop,
  comms, medbay, defence, patrol boats, drone station, dock, memorial, the command platform and three kept as a surprise), three levels each, built stage by stage in scaffolding. Up to 80
  platforms (one that turned out a mistake can be dismantled); the view can be moved and zoomed once the base outgrows the screen.
- **Helicopters and contracts.** Four types, bought for the bays of helipads and hangars; they fly supply runs,
  charters, crew pickups, surveys and escorts, and are paid when they have unloaded.
- **People.** Recruits with names join six departments; a department's level pays a bonus and opens the third level
  of its modules. Nobody is managed by hand.
- **It plays itself if you let it.** Autopilot: off / flights only / flights and building by a doctrine. Time away is
  credited up to a cap, with a summary when you come back.
- **Music brings raids.** The wallpaper listens to what is playing (it never plays a sound): after a few seconds of
  music the base goes to alert, raiders come from beyond the frame and the defences fire on the beat. Losses are
  capped per day (by the progression) and can be switched off.
- **Paint.** Colour schemes and camouflage for the base and the helicopters, unlocked by milestones or bought.
- **A long game.** A base rating with ranks, a memorial to sink a fortune into (it lifts every department), and
  **chains of special contracts** (★ in FLIGHTS) for every stage of a base, each with a reward of its own: a well
  that gives oil for good, a platform over the limit, a prize boat under a black flag, a submarine with her pen, a
  space elevator that lands materials without a ship — and something at the end of the first of them. Now and then
  the board offers a **rare contract** (a red warning triangle): it pays several times over and does not wait long.
- **Weather**, day and night, a rough sea in a storm.

## Playing
Everything is done with clicks (Wallpaper Engine passes no keyboard and no mouse wheel):
- **BUILD** → pick a free site next to a platform → pick a module. A click on a platform opens its card: what it
  gives, upgrade, repair, the helicopters based there.
- **FLIGHTS**: the fleet and the contract board; the dispatcher flies by itself unless you switch it off.
- **CREW**: the departments and the roster. **PAINT**: schemes and camouflage.
- The command platform's card holds the autopilot and the raid settings.
- **OIL** and **FUEL** in the top bar: where each comes from, what is sold and for how much, and how much is kept in
  stock (a click changes it). **MATERIALS**: the market.
- A dock (and one more platform) keeps a side to the sea: **TURN** on its card picks which.
- A big base: drag the scene or use the arrows at the bottom right; **+ / −** zoom, **◎** comes home.
- In a browser **⚙** (bottom right) opens the settings that Wallpaper Engine has as properties, a test beat, and
  **MUSIC FROM A FILE**: pick an audio file and the base hears it as it would the PC's sound in Wallpaper Engine.

## Wallpaper Engine properties
| Property | What it does |
|---|---|
| Camera zoom / mode / angle / rotation | static, orbit or drift |
| Time of day | the PC clock or a fixed hour |
| Music: raids on the base | off (the music only makes the flares leap) / cosmetic / with losses (flights then go out quicker under a raid; how many losses a day — 1 to 4 — follows Progression) |
| Audio sensitivity | how loud the music must be: to count as a beat, and to bring a raid at all |
| Wave height, weather, weather strength | the weather harms nothing |
| Interface | full / the radio feed only / none (set Autopilot to Full) |
| Interface size, hide while the mouse is still | |
| Progression | how long the game takes: costs, build times, requirements. Never takes anything away |
| Autopilot, doctrine | applied when changed; what you pick in the game stays otherwise |
| Shadows, bloom | performance |
| Reset progress | asks once more on the wallpaper; a snapshot of the old game is kept |

## Saving
Progress is written every 15 s and when the wallpaper is paused or closed (time it stood paused, or the PC slept, is
credited like time away), to two slots in turn, with daily and
weekly snapshots. **A local project and its Workshop copy have separate storage in Wallpaper Engine** — and so does
every browser: progress does not move between them by itself. Clearing Wallpaper Engine's web cache deletes it.
**Several displays.** Each display's wallpaper keeps its own save, and nothing is synchronised between them. For
one base over several displays use Wallpaper Engine's **stretch** layout (one picture across them) or **clone**
(the same picture on each); a wallpaper set per display is a separate base per display.

**Rebasing a helicopter.** On its platform's card an idle helicopter has **MOVE**: pick a platform with a free bay
and it flies over.

**Moving a save.** The command platform's card (and ⚙ in a browser) has **SAVE: EXPORT / IMPORT**. In a browser a
save goes out as a file or a copied code and comes in the same ways. In Wallpaper Engine COPY puts the code on the
clipboard, and a code pasted into the wallpaper's *Save code* property is offered on the wallpaper. **SHOW AS A QR CODE** puts the save on the screen for a phone's camera: the game
opens on the phone with it. An import always
asks first and keeps the game it replaces as a snapshot.

## Looking at it outside Wallpaper Engine
- Wallpaper Engine: "Open from File" → `project.json`.
- Browser: <https://wladbelsky.github.io/MotherBase/>, or `python -m http.server 8769` in this folder, then
  `http://localhost:8769/`. Over http(s) the page is installable as an app (`manifest.webmanifest`, `sw.js`,
  `icons/`); it keeps its own progress like any other browser, and opens without a connection once it has run.
  `?hour=22`, `?zoom=150`, `?az=120`, `?cam=orbit`, `?weather=storm`, `?auto=full`, `?demo=124` (a synthetic beat
  in place of music), `?ts=20` (time ×20); `?base=demo&lvl=3` shows every module without the game,
  `?base=row:rig` one module at its three levels; `http://localhost:8769/showroom.html` one model at a time.
- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1` (Playwright in Docker).

## Not verified yet
Built and tested in a browser on a software renderer only. Not yet tried: Wallpaper Engine itself (whether its
per-monitor instances share storage, whether it passes mouse drags), a real GPU at full screen with a large base,
real music.

The design and the staged plan (all eleven stages done) are in [CLAUDE.md](CLAUDE.md).

## Third-party code

- [three.js](https://threejs.org/) (MIT) — `js/three.min.js`
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT) — `js/qrcode.js`, the QR codes a save is shown as
