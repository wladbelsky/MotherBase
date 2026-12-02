# Motherbase

An idle game as a live wallpaper for Wallpaper Engine: an offshore base on oil platforms that grows over weeks.
Helicopters fly contracts and bring back money, materials and people; new platforms and modules are built with what
they earn. Isometric three.js scene (WebGPU, WebGL 2 fallback), progress kept in `localStorage` with backups.

![The base](screenshots/base.jpg)
![Day](screenshots/day.jpg)
![Night](screenshots/night.jpg)

**Status:** stages 1–5 of 11: the scene (sea, weather, day and night), eleven kinds of platform at three levels each,
the economy's core, saving, building (pick a site, pick a module, watch it go up stage by stage) and helicopters that
fly contracts. People with names, autopilot and music are still to come. The design and the staged plan are
in [CLAUDE.md](CLAUDE.md).

## Looking at it
- Wallpaper Engine: "Open from File" → `project.json`.
- Browser: `python -m http.server 8769` in this folder, then `http://localhost:8769/`.
  `?hour=22`, `?zoom=150`, `?az=120`, `?cam=orbit`; `?base=demo&lvl=3` shows every module, `?base=row:rig` one module
  at its three levels; `http://localhost:8769/showroom.html` one model at a time.
- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1` (Docker).

Note: a local project and its Workshop copy have separate storage in Wallpaper Engine — progress will move between
them only through the save export / import.
