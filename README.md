# Kite Lab

A small browser trainer for the two core skills of a ranged attacker ("marksman") in
top-down action games, inspired by MOBA games:

- **Aim:** right-clicking exactly on a moving enemy, not the ground next to it.
- **Kiting:** auto-attacking, then moving between attacks so enemies never catch you,
  without cancelling the attack by moving too early.

Enemies chase you for 60 seconds. Shoot them, keep your distance, and get a breakdown
of how cleanly you played at the end.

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

## Controls

| Input                  | Action                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Right-click ground     | Move there                                                                                                                |
| Hold right-click       | Keep moving toward the cursor                                                                                             |
| Right-click an enemy   | Attack it (walks into range first if needed)                                                                              |
| **A**, then left-click | Attack-move: attack the in-range enemy nearest the cursor, or walk there and attack the first enemy that comes into range |
| Left-click (option)    | Attack-move without pressing A (turn on in Settings)                                                                      |
| **S**                  | Stop                                                                                                                      |
| **C**                  | Toggle the attack-range circle                                                                                            |
| **Esc**                | Pause / resume                                                                                                            |
| **R**                  | Restart from the results screen                                                                                           |
| **F3**                 | Frame-rate overlay (FPS, frame times, sim ticks per frame)                                                                |

Switching windows or tabs pauses the game and releases a held right-click.

**Settings** (from the menu or the pause screen) let you rebind attack-move, stop and
the range toggle (R, Esc, Space and F3 are reserved; picking a key that's already used
swaps the two), turn on left-click attack-move, choose whether the range circle starts
on, pick the difficulty and set the volume. Everything is saved in your browser.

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
- Grunts (red), runners (orange, from 12 s) and tanks (purple, from 28 s) deal contact
  damage at most once every 0.8 s each.
- Surviving the full minute adds a bonus of 500 + 5 × remaining HP.

Difficulty changes enemy speed, spawn rate and the maximum number of enemies alive
(Easy 9, Normal 13, Hard 17).

## What the stats mean

| Stat                      | Meaning                                                                                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Score**                 | Points per kill (grunt 100, runner 150, tank 250) plus the survival bonus. The best score is saved per difficulty in your browser.                                                            |
| **Kills**                 | Enemies killed.                                                                                                                                                                               |
| **Survived**              | Seconds until you were caught, or 60.0.                                                                                                                                                       |
| **Target-click accuracy** | Right-clicks that landed on an enemy, divided by those plus **near-misses** (ground right-clicks within 34 units of an enemy, shown as a yellow X). Measures how precisely you click targets. |
| **Kite efficiency**       | Of the time between a shot firing and the next attack becoming ready, the share you spent moving. High means you used the free time to reposition.                                            |
| **Attack uptime**         | Shots × attack interval ÷ time survived (capped at 100%). How close you got to attacking non-stop.                                                                                            |
| **Cancelled autos**       | Attacks you cancelled by moving or re-targeting during the wind-up.                                                                                                                           |
| **Damage taken**          | Total contact damage.                                                                                                                                                                         |
| **APM**                   | Right-clicks, attack-moves and stops per minute.                                                                                                                                              |

The aim is high kite efficiency **and** high uptime with few cancels: move between
attacks, but be back in range and standing still when the timer is ready.

Below the stats, the results screen shows your **last runs on that difficulty** (the
newest 20 are kept per difficulty, in your browser): a small trend line for score and
for kite efficiency, this run's change against your average, and each run's value on
hover.

At the top of the results, a **coaching tip** points at the weakest part of the run:
cancelled autos, click accuracy, kiting, attack uptime, or getting caught early. A stat
only counts once there's enough data to judge it (for example at least 5 target clicks
for accuracy).

## Project layout

```
src/
  main.ts          wiring: loop, input, sim, renderer, overlays
  config.ts        every gameplay number (from the prototype) and difficulty settings
  core/            fixed-timestep loop, input -> commands, seeded RNG, viewport
  sim/             pure game logic: state, commands, player, enemies, projectiles, stats
  render/          canvas renderer, cached arena layer, HUD, effects, F3 overlay
  ui/              DOM overlays (menu, pause, results) and localStorage helpers
  maps/            map definitions as plain data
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
- **No per-frame allocation:** enemies, projectiles, sim events and effects are pooled.
- The sim reports what happened through events (`fire`, `hit`, `kill`, `cancel`, …),
  which drive the visual effects.

## Adding a map

Maps are data in `src/maps/`. The sim only reads the `MapDef` fields, so a new map
needs no sim changes.

1. Copy `src/maps/arena.ts` to e.g. `src/maps/crossroads.ts` and export a new `MapDef`:
   - `world`: the logical size the canvas is letterboxed to (1600 × 900 for the arena).
   - `bounds`: the playable rectangle. Players and enemies are kept inside it.
   - `pillars`: circular obstacles `{ x, y, r }`. Units are pushed out of them.
   - `playerStart`: where the player spawns.
   - `spawnEdges`: line segments enemies spawn on. The spawner picks an edge at random,
     then a random point along it, retrying to stay at least 420 units from the player.
   - `colors`: backdrop, floor, grid, walls and pillar colours.
2. Use it: in `src/main.ts` replace `const map = ARENA;` with your map (or add a picker
   to the menu that passes the chosen map to `createState`).
3. Check it plays: `npm run dev`. To test it in the sim, pass `map` to
   `createState({ seed, map })` in a test.

The arena's floor texture, shadows and vignette are generated from the map data by
`src/render/arena-layer.ts`, so they adapt automatically.

## Planned, not built yet

- Last-hitting mode (minion-style waves, gold for last hits).
- Skillshot-dodge mode.
- Teamfight target selection (click the right target among overlapping units).
- More maps.
