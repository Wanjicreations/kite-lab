# Kite Lab

A small browser trainer for the two core skills of a ranged attacker ("marksman") in
top-down action games, inspired by MOBA games:

- **Aim:** right-clicking exactly on a moving enemy, not the ground next to it.
- **Kiting:** auto-attacking, then moving between attacks so enemies never catch you,
  without cancelling the attack by moving too early.

Pick one of five 60-second training modes (kiting, last-hitting, skillshot dodging,
target focus and survival) on a full three-lane map seen through an angled MOBA-style
camera (or one of three small classic maps), and get a breakdown of how cleanly you
played at the end.

This is a fan-made practice tool. All shapes and colours are original, and it uses no
third-party game names, art, icons, sounds or fonts.

## Running it

Needs [Node.js](https://nodejs.org/) 22.12 or newer (the test runner needs it; Vite alone accepts 20.19+).

```sh
npm install
npm run dev       # play at http://localhost:5173
npm run build     # static site in dist/ (open with any static file server)
npm run preview   # serve the built dist/ locally
npm test          # unit tests (Vitest)
npm run lint      # ESLint + Prettier check
```

The build uses relative paths, so `dist/` can be dropped onto any static host or
opened from a sub-folder.

## Windows app

The same game also ships as a Windows desktop app (built with Electron). It opens
fullscreen on your monitor and runs at the monitor's refresh rate.

```sh
npm run desktop    # build, then run it in a desktop window (no installer)
npm run dist:win   # build the installer and a portable exe into release/
npm run icon       # redraw build/icon.png (only if you change the icon script)
```

`npm run dist:win` produces two files in `release/`:

- `Kite-Lab-Setup-<version>.exe`: an installer with Start-menu and desktop shortcuts
  and an uninstaller. It installs for the current user, so it doesn't need admin rights.
- `Kite-Lab-<version>-portable.exe`: a single exe that runs without installing.

In the app:

- **F11** or **Alt+Enter** switches between fullscreen and a window. The same switch is
  under **Settings → Display**. The app remembers the mode and window position.
- **Esc** still pauses; it doesn't leave fullscreen.
- **Cursor lock:** during a run the mouse can't leave the game (the monitor in
  fullscreen, the game area in a window), so a fast flick can't land a click on another
  screen. It's released whenever you pause, finish a run, open a menu or switch away
  (Alt+Tab, the Windows key). Turn it off under **Settings → Display**.
- **Mouse sensitivity** (Settings → Mouse): one slider, 0–100 in steps of 5, like the
  in-game slider in MOBA games. On first launch it starts at your own pointer speed, so
  nothing changes until you move it. Each step of 5 is one of Windows' 20 pointer-speed
  levels, and 50 is the Windows default (level 10). It applies only while the game is
  focused. Your own Windows speed comes back when you switch away, minimise or quit, and
  is never overwritten in your Windows profile. If the app is killed before it can
  restore your speed, the next launch restores it. The same slider sets the turn speed
  in Aim mode.
- **Quit** on the main menu closes the app.
- Settings, best scores and run history are saved in `%APPDATA%\kite-lab`.

Notes:

- The exes aren't code-signed, so Windows SmartScreen shows "Windows protected your PC"
  the first time. Click **More info → Run anyway**. Signing needs a paid certificate.
- The packaging tool (NSIS) can't read paths longer than 260 characters. If
  `npm run dist:win` fails with `could not open file ... .nsh`, move the project to a
  shorter folder path.
- The cursor lock uses the Windows `ClipCursor` function through
  [koffi](https://koffi.dev/), and mouse sensitivity uses `SystemParametersInfo`
  (`electron/mouse-speed.cjs`). koffi is loaded only by the desktop shell, never by the
  game page.
- The page talks to the desktop shell only through `electron/preload.cjs` (fullscreen,
  cursor lock, mouse sensitivity, updates and quit). It has no Node access and is served from a private `app://` origin with
  a strict Content Security Policy.

## Controls

| Input                   | Action                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Right-click ground      | Move there                                                                                                                |
| Hold right-click        | Keep moving toward the cursor                                                                                             |
| Right-click an enemy    | Attack it (walks into range first if needed)                                                                              |
| **A**, then left-click  | Attack-move: attack the in-range enemy nearest the cursor, or walk there and attack the first enemy that comes into range |
| Left-click (option)     | Attack-move without pressing A (turn on in Settings)                                                                      |
| **S**                   | Stop                                                                                                                      |
| **C**                   | Toggle the attack-range circle                                                                                            |
| **Esc**                 | Pause / resume                                                                                                            |
| **R**                   | Restart from the results screen                                                                                           |
| **F3**                  | Frame-rate overlay (FPS, frame times, sim ticks per frame)                                                                |
| **F11** / **Alt+Enter** | Fullscreen / window (Windows app only)                                                                                    |

Switching windows or tabs pauses the game and releases a held right-click.

**Settings** (from the menu or the pause screen) let you rebind attack-move, stop and
the range toggle (R, Esc, Space and F3 are reserved; picking a key that's already used
swaps the two), turn on left-click attack-move, choose whether the range circle starts
on, pick the difficulty and set the volume.

**Attack speed** (Settings → Gameplay) sets attacks per second, from 0.60 to 2.50
(default 0.90, the prototype's). The wind-up stays 22% of the time between attacks, so
faster attacks leave a shorter window to move in: at 2.00 you get 0.5 s between shots
and a 0.11 s wind-up. It applies from the next run, and the results screen shows the
speed each run used. Runs at every speed share one history and best score per
difficulty. Everything is saved in your browser (or, in
the Windows app, in the app's own data folder).

**Colour-blind friendly colours** (Settings → Visuals, off by default) switches to the
Okabe–Ito palette, which stays distinct with red-green and blue-yellow colour
blindness: grunts vermillion, runners orange, tanks pink, dashers green, spitters yellow
and you sky blue. Move and attack-move clicks become blue and vermillion instead of
green and red. Every enemy kind also gets its own shape inside (runners a dot, tanks a
square), so no information is carried by colour alone.

Sounds are short and synthesized in the browser with the Web Audio API (no audio
files): shot fired, hit, kill, cancelled auto and taking damage. Sound starts after your
first click or key press, as browsers require.

### How attacks work

An attack has a short **wind-up** (the gold arc around you, 22% of the attack interval)
before the shot leaves. Moving or picking a new target during the wind-up **cancels**
the attack and resets the attack timer. Once the shot has fired, you are free to move
until the timer bar under you fills again. That gap is where kiting happens.

- Attack speed 0.9/s (one attack every 1.11 s), range 260 units to the enemy's edge.
- Shots are homing and always land unless the target dies first.

The rest of this section describes the enemies in **Survival**, the horde mode; Kiting
has its own fighters (see [Training modes](#training-modes)).

- Grunts (red), runners (orange, from 12 s) and tanks (purple, from 28 s) deal contact
  damage at most once every 0.8 s each.
- With **Dashers and spitters** on (Settings → Gameplay, on by default), two more kinds
  join the mix. Each has a shape inside it, so they differ by more than colour:
  - **Dashers** (teal, arrow, from 20 s) walk in, then stop for 0.5 s and show their
    lane before lunging 280 units in a straight line. They rest for 0.6 s afterwards
    (white outline): free hits.
  - **Spitters** (pink, ring, from 34 s, at most 3 at a time) keep just outside your
    range and fire slow bolts after a 0.55 s aim (dashed line and closing ring). Bolts
    fly straight and stop at pillars, so step sideways or put a pillar between you.

  Turn it off for the classic mix: the same seed then plays exactly as before, so old
  scores stay comparable. Each run in your history records which mix it used.

- Surviving the full minute adds a bonus of 500 + 5 × remaining HP.

Difficulty changes enemy speed, spawn rate and the maximum number of enemies alive
(Easy 9, Normal 13, Hard 17).

## Training modes

Pick the mode and map on the menu. Each mode keeps its own history and best scores per
difficulty. Survival keeps the history and bests from before modes existed (it was the
original kiting mode).

- **Kiting**: a skirmish against a few tough melee fighters, the way a marksman kites in
  a real fight. Waves arrive from the side of the arena farthest from you, never more
  than 3 / 4 / 5 alive (Easy / Normal / Hard). Fighters don't hurt on touch: when one
  reaches you it stops and shows a **red cone** that fills over 0.6 / 0.48 / 0.4 s, then
  swings. Anything of you inside the cone when it fills takes the hit; step back or
  sideways out of it and it misses ("dodged"), then stands still for 0.5 s (white
  outline) while you shoot it. The loop is shoot, step, shoot.
  - **Brawlers** (red, diamond pointing where they face): 6 HP, nearly as fast as you
    (160 units/s against your 195 on Normal).
  - **Divers** (the teal dashers, from the third wave): lunge along a shown lane to close
    the gap (the lunge hurts if it connects), then fight like a brawler.
  - **Spitter** (pink, from the fourth wave, one at a time): pokes from just outside your
    range with slow bolts, so you have to step in to kill it.

  The first four waves are always the same (one brawler; two; a diver and a brawler; two
  brawlers and a spitter); after that they are random. Results: kills, **dodged %**
  (swings, lunges and bolts that missed you), kite efficiency, attack uptime, damage
  taken, cancelled autos and click accuracy. Standing still and trading never works here.

- **Survival** (the original mode): a horde pours in from every side and hurts on touch;
  shoot, keep moving and last the minute. You will be swarmed, so this trains staying
  alive more than clean kiting. The enemies above and the stats table below describe this
  mode.
- **Last-hitting**: every 14 seconds a wave of three melee and three ranged minions walks
  in from the right and holds a line, while an unseen allied wave chips 2–6 health off
  each of them every half second or so (faster on Hard). Your shots deal 10 damage, and
  only the killing blow earns gold (20 for melee, 15 for ranged). A white tick on each
  health bar marks where one shot kills; remember that the wind-up and the shot's flight
  take time. Results: **CS** (your last hits out of minions that died), last hits, missed
  minions, and **too late** (missed while your shot was already on the way).
- **Skillshot dodge**: eight casters sit on the arena edge (diamonds). A caster lights
  up and shows its lane, then fires a thin fast bolt or (from 15 s) a wide slow wave.
  From 8 s, ground blasts mark a circle that lands 0.85 s later. Casters aim where you
  are heading: not at all on Easy, about half way on Normal, mostly on Hard. Pillars
  block shots. Each shot or blast that misses scores 100, plus the survival bonus.
  Results: **dodged %**, shots dodged, hits taken, damage and move clicks per minute.
- **Target focus**: a tight group (5, 7 or 9 units) drifts around the arena, its members
  sliding over each other. One is marked (gold, with a crown and a pulsing ring) and is
  drawn on top of the stack, so a click anywhere on it picks it. Kill it for 300 points
  and the mark moves to another unit; each attack order that switches to an unmarked unit
  costs 50. Results: **right target %**, marks killed, wrong targets and the average time
  from a mark appearing to its death.
- **Aim (first-person)**: a mouse-aim drill in a shooter's first-person view. Three
  spheres sit on a 5×4 grid on the far wall; turn with the mouse and left-click to shoot.
  A hit is +100 and a new sphere appears in another free slot; a miss is -50 (the score
  never drops below zero). Difficulty sets the sphere size (about 3.1°, 2.6° and 1.9° from
  centre to edge). The mouse is captured with pointer lock while you play, using raw
  input where the browser supports it so Windows' pointer speed and acceleration don't
  change your aim. Esc pauses and frees the mouse; click Resume to pick it back up.
  You hold a pistol (a small flat-shaded 3D model with a gloved hand) whose slide
  cycles and muzzle rises when you fire. **Turn speed** comes from the mouse
  sensitivity slider (Settings → Mouse, 0–100 in steps of 5): at 50 each mouse count
  turns you 0.022°, and every step of 5 scales that by the matching Windows
  pointer-speed multiplier (100 is 3.5×), so turning speeds up just like the cursor.
  Enter your mouse DPI to see it as cm per 360°. The view is a fixed 103° horizontal
  field of view.
  Results: accuracy, targets hit, targets per second, average time between hits, misses
  and best streak. Map choice doesn't apply.

Maps:

- **Three-Lane Valley** (default): an original map in the classic MOBA layout, about four
  screens across. Two bases in opposite corners (paved platforms with a fountain, a core
  and a gate on each lane), three lanes lined with towers, a river corner to corner with
  a stone-ringed pit on each bank, and jungle between: winding paths, camps, brush,
  boulders and forested walls. The two halves are the same, turned half a turn.

  Each drill plays in an arena-sized area of the map (the gold rectangle; outside it is
  darkened). By default: last-hitting in the bottom lane, kiting in a west jungle
  clearing, skillshot dodge in the upper river, target focus at the middle crossing and
  survival in the lower river. **Click anywhere on the minimap** (bottom right) during a
  drill to move it there: it restarts around that spot. Click the gold diamond to go
  back to the default spot. Moved spots last until you close the game.

  Inside the drill area the map is real: walls, boulders and buildings block you and
  the enemies. Right-click behind a wall and you walk round it; enemies path round
  walls to reach you; a click inside a wall walks to the nearest open ground. Drills in
  tight jungle are harder than in the open, and all spots share one history and best
  score per mode.

- Classic one-screen maps: **Pillar Arena** (the original four pillars), **Open Field**
  (no cover) and **Grove** (eight small pillars).

**Angled camera** (Settings → Visuals, on by default) looks at the ground at an angle, as
in MOBA games: units, pillars, towers and walls stand up and cast shadows. Click a
unit's body to target it, as you see it. Turn it off to look straight down.

## What the stats mean

| Stat                      | Meaning                                                                                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Score**                 | Points per kill (grunt 100, runner 150, tank 250, dasher and spitter 200; kiting: brawler 150) plus the survival bonus. The best score is saved per mode and difficulty in your browser.      |
| **Kills**                 | Enemies killed.                                                                                                                                                                               |
| **Survived**              | Seconds until you were caught, or 60.0.                                                                                                                                                       |
| **Target-click accuracy** | Right-clicks that landed on an enemy, divided by those plus **near-misses** (ground right-clicks within 34 units of an enemy, shown as a yellow X). Measures how precisely you click targets. |
| **Kite efficiency**       | Of the time between a shot firing and the next attack becoming ready, the share you spent moving. High means you used the free time to reposition.                                            |
| **Attack uptime**         | Shots × attack interval ÷ time survived (capped at 100%). How close you got to attacking non-stop.                                                                                            |
| **Cancelled autos**       | Attacks you cancelled by moving or re-targeting during the wind-up.                                                                                                                           |
| **Damage taken**          | Total contact, swing and bolt damage.                                                                                                                                                         |
| **Dodged**                | Kiting, or survival with dashers and spitters: the share of swings, lunges and bolts that missed you. Bolts stopped by a pillar count as dodged.                                              |
| **APM**                   | Right-clicks, attack-moves and stops per minute.                                                                                                                                              |

The aim is high kite efficiency **and** high uptime with few cancels: move between
attacks, but be back in range and standing still when the timer is ready.

Below the stats, the results screen shows your **last runs in that mode on that
difficulty** (the newest 20 are kept for each, in your browser): a small trend line for
score and for the mode's headline percentage (kite efficiency, CS, dodged or right
target), this run's change against your average, and each run's value on hover.

Beside the stats, **Where it happened** maps the run onto the arena: near-misses
(yellow ✕), cancelled autos (blue ring), hits taken (magenta diamond), clicks on enemies
(light dot), move clicks (grey dot, off by default) and the path you walked. The chips
above the map switch each layer on and off and show its count. The timeline under the map
lays the same mistakes out over the minute; hover it (or any mark) to see where you were
at that moment, with everything more than a second away faded out.

At the top of the results, a **coaching tip** points at the weakest part of the run:
cancelled autos, click accuracy, kiting, attack uptime, dodging, or getting caught early.
A stat only counts once there's enough data to judge it (for example at least 5 target
clicks for accuracy). The other modes have their own tips: late shots and ignored
minions when last-hitting, shots that got through when dodging, and wrong targets or
slow kills in target focus (judged against your attack speed).

## Project layout

```
src/
  main.ts          wiring: loop, input, sim, renderer, overlays
  config.ts        every gameplay number (from the prototype) and difficulty settings
  modes.ts         the training modes: names, menu text, how runs are filed
  report.ts        per-mode results tiles, headline stat and coaching tip
  aim/             first-person aim mode: pure rules (sim.ts), results, pointer lock, and a
                   Canvas 2D perspective renderer (room, spheres, pistol, crosshair)
  core/            fixed-timestep loop, input -> commands, seeded RNG, viewport
  sim/             pure game logic: state, commands, player, enemies, projectiles, bolts,
                   stats, and one file per extra mode (skirmish, lasthit, dodge, focus)
  review.ts        run log for the results-screen click map (built from sim events)
  render/          canvas renderer, cached arena layer, HUD, effects, F3 overlay
  ui/              DOM overlays (menu, pause, results) and localStorage helpers
  maps/            map definitions as plain data
  desktop.ts       bridge to the Windows app shell (undefined in a browser)
electron/          Windows app shell: window, fullscreen, app:// file server, preload
build/             app icon used by the installer
scripts/           make-icon.mjs draws build/icon.png
tests/             Vitest unit tests for the simulation
prototype/         the original single-file prototype, kept for side-by-side comparison
```

Design rules:

- **`sim/` is pure.** It never imports `render/` or `ui/` and never touches `window`,
  `document`, `localStorage` or `performance`. ESLint enforces this.
- **Input becomes commands** (move, attack target, attack-move, stop) stamped with a
  time and applied at the start of the next sim tick. The renderer only reads state.
- **Fixed timestep:** the sim runs at 180 ticks per second whatever the monitor's
  refresh rate; rendering interpolates between the last two ticks.
- **Little per-frame garbage:** enemies, projectiles, bolts, sim events and effects are
  pooled, so the garbage collector has little to do mid-run. Hot loops use indexed `for`
  instead of `for…of` (V8 creates an iterator object for those until a function is
  fully optimized), HUD numbers come from cached strings, and the renderer copies the
  per-enemy palette values into flat fields rather than looking them up through the
  nested palette object every enemy, every frame. Measured inside the browser, those
  changes cut a Hard frame's drawing garbage by several times, though the absolute
  numbers swing a lot between runs as the browser optimises the code differently.
- The sim reports what happened through events (`fire`, `hit`, `kill`, `cancel`, …),
  which drive the visual effects.

## Adding a map

Maps are data in `src/maps/`. The sim only reads the `MapDef` fields, so a new map
needs no sim changes.

1. Copy `src/maps/grove.ts` to e.g. `src/maps/crossroads.ts` and export a new `MapDef`
   with its own `id` and `name`:
   - `world`: the logical size the canvas is letterboxed to (1600 × 900 for the arena).
   - `bounds`: the playable rectangle. Players and enemies are kept inside it.
   - `pillars`: circular obstacles `{ x, y, r }`. Units are pushed out of them.
   - `playerStart`: where the player spawns.
   - `spawnEdges`: line segments enemies spawn on. The spawner picks an edge at random,
     then a random point along it, retrying to stay at least 420 units from the player.
     `sideEdges(bounds, inset)` gives the four sides.
   - `colors`: backdrop, floor, grid, walls and pillar colours.
2. Add it to `MAPS` in `src/maps/index.ts`. The menu's map picker lists it, and settings
   and history store its `id`.
3. Check it plays in every mode: `npm run dev`. Last-hitting minions stand 190–255 units
   right of `playerStart`, and the skillshot casters sit on the playable edge, so keep
   those spots clear of pillars. To test it in the sim, pass `map` to
   `createState({ seed, map })` in a test.

The arena's floor texture, shadows and vignette are generated from the map data by
`src/render/arena-layer.ts`, so they adapt automatically.

The big map works differently. `src/maps/valley.ts` describes it as circles and
polygons (`terrain`: open ground, lanes, river, brush, bases, pits, camps, rocks,
buildings), and `valleyFor(mode, at?)` returns a `MapDef` for a drill around a spot:
its `bounds`, its rocks and buildings as `pillars`, and a `nav` grid of the walls inside
it (`src/sim/nav.ts`: signed distance to the nearest wall, for push-out and line of
sight). Units walk round walls along a distance field from their goal
(`src/sim/path.ts`). Without `nav` all of this is skipped, so the classic maps play
exactly as before. `src/render/terrain.ts` draws the scenery into cached tiles, and the
camera follows the player because the map has `terrain`.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request once the project is on
GitHub:

- **Lint, type-check, test, build** (Ubuntu): `npm ci`, `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`.
- **Windows installer** (after the checks pass): builds the installer and portable exe
  and keeps them for 14 days as the `kite-lab-windows` artifact on the run's page. It
  never publishes anything.

## Releasing and auto-updates

The installed Windows app checks the project's GitHub Releases a few seconds after it
starts. If there's a newer version it downloads it in the background, shows "Version
X is ready" on the menu, and installs it when you quit (or straight away with **Restart
now**). The portable exe can't replace itself, so it only says a newer version exists,
with a **Download** button that opens the releases page. When the check fails (offline,
say), nothing is shown and it tries again next launch. The browser version needs none
of this.

To publish a release:

1. Bump the version: `npm version patch` (or `minor` / `major`). This updates
   `package.json`, commits and creates the matching `v1.2.3` tag.
2. Push the commit and the tag: `git push --follow-tags`.
3. `.github/workflows/release.yml` checks that the tag matches `package.json`, runs the
   lint, type-check and tests, builds the installer and portable exe, and publishes
   them as a GitHub Release with `latest.yml`, which installed copies read to find the
   update.

Updates come from `Wanjicreations/kite-lab` (the `publish` entry in `package.json`).
The repository has to stay public for installed copies to download them.

## Not built yet

- Code signing for the Windows installer (needs a paid certificate), so Windows
  SmartScreen warns on first launch.
