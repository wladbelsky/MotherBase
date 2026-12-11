# Motherbase

[![tests](https://github.com/wladbelsky/MotherBase/actions/workflows/tests.yml/badge.svg)](https://github.com/wladbelsky/MotherBase/actions/workflows/tests.yml)

An idle game that runs as a live wallpaper in Wallpaper Engine: an offshore base on oil platforms that grows over
weeks. Helicopters fly contracts and bring back money, materials and people, a supply ship visits the dock, and you
use what they earn to build new platforms. Isometric three.js scene (WebGPU, with a WebGL 2 fallback). The time of
day follows your PC clock. Progress is saved in `localStorage` with backups.

It is entertainment in the style of a video game, not a model of anything real.

**Play it in a browser: <https://wladbelsky.github.io/MotherBase/>** — you can also install it from there as an app
(the browser menu: *Install* / *Add to Home Screen*, or the row in the **⚙** settings).

**Wallpaper Engine: [Motherbase in the Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3852962727).**

![The base](screenshots/base.jpg)
![Night](screenshots/night.jpg)
![Paint](screenshots/paint-navy-splinter.jpg)

## Features
- **A base that grows.** Sixteen kinds of platform (rig, refinery, tanks, helipad, hangar, quarters, workshop,
  comms, medbay, defense, patrol boats, drone station, dock, memorial, the command platform and a few secret ones),
  each with three levels, built step by step in scaffolding. Up to 80 platforms. You can dismantle a platform you no
  longer want, and you can move and zoom the view once the base is bigger than the screen.
- **Helicopters and contracts.** Four types that you buy for helipads and hangars. They fly supply runs, charters,
  crew pickups, surveys and escorts, and you get paid when they finish unloading.
- **People.** Named recruits join six departments. A higher department level gives a bonus and unlocks the third
  level of its modules. You do not assign anyone by hand.
- **It can play itself.** Autopilot: off / flights only / flights and building, following a doctrine. The base keeps
  working while you are away (up to a limit), and you get a summary when you come back.
- **Music brings raids.** The wallpaper listens to what is playing (it never plays sound itself). After a few seconds
  of music the base goes on alert, raiders arrive from off screen, and the defenses fire on the beat. Losses are
  limited per day (the limit depends on Progression) and can be turned off.
- **Paint.** Color schemes and camouflage for the base and the helicopters. Some are unlocked by progress, some are
  bought.
- **A long game.** A base rating with ranks, a memorial that costs a fortune (it boosts every department), and
  **chains of special contracts** (★ in FLIGHTS) for every stage of the game. Each chain has its own reward: a well
  that gives oil permanently, one platform over the limit, a captured boat, a submarine with its pen, a space
  elevator that delivers materials without a ship, special operatives with names of their own (one or more for every
  department) — and something big at the end of the first chain. The JOURNAL
  tracks the chains and your achievements. From time to time the board offers a **rare contract** (a red warning
  triangle): it pays several times more and disappears quickly.
- **Weather**, day and night, rough seas in a storm.

## How to play
Everything works with clicks (Wallpaper Engine does not pass the keyboard or the mouse wheel):
- **BUILD** → pick a free site next to a platform → pick a module. Click a platform to open its card: what it gives,
  upgrade, repair, and the helicopters based there.
- **FLIGHTS**: your helicopters and the contract board. Flights are sent out automatically unless you turn that off.
  Click a contract to send the first helicopter that fits, or click a helicopter first to choose which one flies.
- **CREW**: the departments and the list of people. **PAINT**: color schemes and camouflage.
- The command platform's card has the autopilot and raid settings.
- **OIL** and **FUEL** in the top bar: where each comes from, how much is sold and for what price, and how much is
  kept in stock (click to change it). **MATERIALS**: the market.
- A dock (and one more platform) keeps one side open to the sea. **TURN** on its card chooses which side.
- A big base: drag the scene or use the arrows at the bottom right. **+ / −** zoom, **◎** goes back to the center.
- In a browser, **⚙** (bottom right) opens the settings that Wallpaper Engine shows as properties, a test beat, and
  **MUSIC FROM A FILE**: pick an audio file and the base reacts to it the same way it reacts to PC sound in
  Wallpaper Engine.

## Wallpaper Engine properties
On the first start the wallpaper asks what you want from it — to play, to watch, or something in between — and
lists the properties to set for that.

| Property | What it does |
|---|---|
| Camera zoom / mode / angle / rotation | static, orbit or drift |
| Time of day | the PC clock or a fixed hour |
| Music: raids | off (music only makes the flares flicker) / for show / with losses (flights are then faster during a raid; the number of losses per day, 1 to 4, depends on Progression) |
| Audio sensitivity | how loud the music must be to count as a beat and to start a raid |
| Wave height, weather, weather strength | weather never damages anything |
| Interface | full / radio feed only / none (use this with Autopilot set to Full) |
| Interface size, hide when the mouse is idle | |
| Progression | how long the game takes: costs, build times, requirements. It never takes anything away |
| Autopilot, doctrine | applied when you change them; otherwise what you chose in the game stays |
| Shadows, bloom | performance |
| Reset progress | asks you to confirm on the wallpaper; a backup of the old game is kept |

## Saving
Progress is saved every 15 seconds and when the wallpaper is paused or closed. Time spent paused, or with the PC
asleep, counts as time away. The game writes to two save slots in turn and keeps daily and weekly backups.

**A local project and its Workshop copy have separate storage in Wallpaper Engine**, and so does every browser:
progress does not move between them automatically. Clearing Wallpaper Engine's web cache deletes it.

**Several displays.** Each display's wallpaper has its own save, and nothing is synced between them. For one base
across several displays, use Wallpaper Engine's **stretch** layout (one picture across all of them) or **clone**
(the same picture on each). A wallpaper set separately for each display is a separate base on each.

**Moving a helicopter to another platform.** On its platform's card, an idle helicopter has **MOVE**: pick a
platform with a free bay and it flies over.

**Moving a save.** The command platform's card (and ⚙ in a browser) has **SAVE: EXPORT / IMPORT**. In a browser you
can export a save as a file or as a copied code, and import it the same way. In Wallpaper Engine, COPY puts the code
on the clipboard; to import, paste a code into the wallpaper's *Save code* property and confirm on the wallpaper.
**SHOW AS A QR CODE** shows the save on screen for a phone camera: the game opens on the phone with that save. An
import always asks first and keeps the game it replaces as a backup.

## Running it outside Wallpaper Engine
- Wallpaper Engine: "Open from File" → `project.json`.
- Browser: <https://wladbelsky.github.io/MotherBase/>, or run `python -m http.server 8769` in this folder and open
  `http://localhost:8769/`. Over http(s) the page can be installed as an app (`manifest.webmanifest`, `sw.js`,
  `icons/`). It keeps its own progress like any other browser and works offline after the first run.
  `?hour=22`, `?zoom=150`, `?az=120`, `?cam=orbit`, `?weather=storm`, `?auto=full`, `?demo=124` (a synthetic beat
  instead of music), `?ts=20` (time ×20); `?base=demo&lvl=3` shows every module without the game,
  `?base=row:rig` shows one module at its three levels; `http://localhost:8769/showroom.html` shows one model at a
  time.
- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1` (Playwright in Docker).

## Not verified yet
The automated tests run in a browser on a software renderer. In Wallpaper Engine the save, pause, dragging, music
and raids, the properties and the QR code have been seen working. Not checked yet: frame rate with a very large
base on a real GPU, and cards that are too tall for the screen in Wallpaper Engine (they are split into pages
there).

The design and the build plan (all eleven stages done) are in [CLAUDE.md](CLAUDE.md).

## Third-party code

- [three.js](https://threejs.org/) (MIT) — `js/three.min.js`
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT) — `js/qrcode.js`, used to draw a save as a QR code
