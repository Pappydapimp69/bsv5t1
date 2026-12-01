# Colossus code map

The game runs from `index.html`, which holds the page skeleton, the HUD markup, the Three.js CDN tag, the inline
sound-engine worklet (read as text by id) and an ordered list of classic `<script src>` files. There is no build step
and no module system: every file shares one global scope, as the single file did, so the tests and the page can call
and reassign any top-level function (`hitBeast`, `startRaid`, `__col`, ...).

**Load order matters only at load time.** A file may *call* anything at run time, but a top-level statement that runs
while loading may only use what earlier files define. The wrappers that extend functions from other files live in
`src/wire.js`, which loads after every definition.

| # | File | Lines | Top-level definitions | What it holds |
|---|---|---|---|---|
| 1 | `src/vendor/se.js` | 2 | 0 | the bundled Sound-engine (main thread); its AudioWorklet stays inline in index.html as text |
| 2 | `src/core.js` | 147 | 34 | rng and helpers, the constants C, the giant's climbable body grid, the save |
| 3 | `src/audio.js` | 195 | 37 | sound: effects, the orchestra cues, the giant's voice |
| 4 | `src/state.js` | 114 | 25 | the sim state S, omens, memory, newGame and the people in it |
| 5 | `src/land.js` | 153 | 24 | the land: heights, rivers, lakes, roads, trees, ruins, fairness |
| 6 | `src/giant.js` | 204 | 45 | messages, the giant on the ground: walking, feet, chains, waking, its actions |
| 7 | `src/humans.js` | 133 | 29 | humans: day and night, climbing on, the action buttons (humanCtx, humanAct), what can be built |
| 8 | `src/rpg/town.js` | 23 | 7 | house cap, civic buildings, prosperity and festivals |
| 9 | `src/rpg/mounts.js` | 23 | 7 | horses: buying, riding, being thrown, levels |
| 10 | `src/town.js` | 269 | 67 | territory, rent, build jobs, upgrades, towers, barracks, soldiers and their orders |
| 11 | `src/folk.js` | 294 | 51 | forager, soldier and hero goals; the foragers' economy; raids, stars, caravans, waves, stepEvents; packs; giant sites |
| 12 | `src/tutorial.js` | 79 | 16 | the guided first day and the camera flight |
| 13 | `src/rpg/world.js` | 125 | 27 | places (shrines, springs, stones, herbs, camps), merchant, travellers, deer, hound, treasure, world events, ruins |
| 14 | `src/rpg/hero.js` | 91 | 22 | levels, talents, charms, crafting, the hero sheet, skills, hits on beasts, kills |
| 15 | `src/rpg/quests.js` | 55 | 12 | board jobs, bounties, the elders' tale and the Rim Warlord, goal targets |
| 16 | `src/rpg/economy.js` | 295 | 60 | the town economy: houses that settlers fill, with food and water stores that their occupants use up; workplaces that employ settlers (drawn working at them); farms that grow and harvest; carriers (harvest to granary, grain to bazaar, food and water to houses); stockpiles, fires, worn roads, outcrops, ages, the resource bar, the Hall's work panel, farm and worker drawing; `wireEconomy()` hooks it into newGame, foundVillage, civicWhy, canUpgrade, stepBuilds and g3Build |
| 17 | `src/rpg/labour.js` | 103 | 40 | the workforce: people with a home, hiring rounds by priority, the commute beyond 1000 paces and trips home, moving to closer work, workers present, the overseer; demolish and the homeless; buying materials; range rings and spot notes while building |
| 18 | `src/rpg/questlog.js` | 72 | 20 | story quests taken from a town's Board (steps read from the town's state, paid as done; at most three), the collapsible quest tracker (O opens, N cycles) and where the tracked quest points |
| 19 | `src/climb.js` | 69 | 6 | a person's step on the ground and on the giant |
| 20 | `src/combat.js` | 111 | 26 | monsters, shots, telegraphed combat, knockback |
| 21 | `src/bots.js` | 202 | 12 | bots: the giant, heroes, foragers, soldiers |
| 22 | `src/step.js` | 44 | 5 | the fixed sim step |
| 23 | `src/input.js` | 139 | 29 | keys, mouse, touch and gamepad |
| 24 | `src/menus.js` | 90 | 16 | menus: title, help, pause, army, chronicle |
| 25 | `src/rpg/meta.js` | 37 | 10 | today's goals, first-time hints, renown, What's new |
| 26 | `src/menus-town.js` | 49 | 5 | end screen, build menu, town menu, start() |
| 27 | `src/render3d.js` | 275 | 30 | camera and render; the Three.js ground view (figures, beasts, places, decor are drawn here) |
| 28 | `src/atmosphere.js` | 264 | 27 | atmosphere: haze, storm, rain, birds, wind and weather sound |
| 29 | `src/view2d.js` | 360 | 55 | the canvas 2D fallback ground view and the giant's body panel |
| 30 | `src/hud.js` | 103 | 15 | HUD, skill bar, buttons |
| 31 | `src/wire.js` | 21 | 0 | wrappers that extend functions defined across files. In the single-file build these ran |
| 32 | `src/main.js` | 34 | 6 | the frame loop, the test hook, start-up |

Styles: `src/style.css`. Tests: `tests/*.js` (Playwright, Three.js blocked, 2D fallback). `tests/fingerprint.js` hashes
four seeded runs; run it after any change that should not alter gameplay, and `--record` only when gameplay is meant
to change. `tests/firstday.js` checks the first day's rules and plays it with a player that follows only what is drawn. `tests/load.js` checks every script loads with no errors and both roles start. `tests/economy.js` checks the town economy and the quest Board and tracker; `tests/labour.js` the workforce, demolition, supply and building looks. `tests/owner-1201.js` checks the owner's requests of 2026-12-01 (the town chapter, the overseer helper, quest pay, build tabs, build times, no house limit, placement mode); `--mutate` breaks the code on purpose and confirms the checks catch it.

Where to look:
- **Human RPG layer** (talents, skills, charms, places, quests, civic buildings, mounts, renown): `src/rpg/`.
  Its drawing lives inside the render closures in `src/render3d.js` (figures, horses, places, decor) and in the overlay
  pass of `src/view2d.js` (labels, map, speech, effects), because those draw with the closures' instance pools.
- **The giant** (walking, chains, waking, actions): `src/giant.js`; its bot: `src/bots.js`; its panel: `src/view2d.js`.
- **The town economy** (settlers, workplaces, stockpiles, fires, worn roads, ages, resource bar; since 2026-11-30 also houses that grow by themselves, the carpenter and furniture, wood and stone costs for ages and towers, the overseer, building info and building from the town view): `src/rpg/economy.js`; the town view camera (U) in `src/input.js` and `src/main.js`; the Hall tab in `src/menus-town.js`; the owner's rules in `RULES.md`; tests in `tests/economy.js`.
- **Quests and the tracker**: `src/rpg/questlog.js` (Board quests, tracker); tasks (board jobs, bounties, the elders' tale) stay in `src/rpg/quests.js`; the Board tab in `src/menus-town.js`.
- **The first day**: `src/tutorial.js` (open chapters: a goal table drives the journal in `src/hud.js`, the marks in `src/view2d.js` and the landmark lights in `src/atmosphere.js`; tests in `tests/firstday.js`). **Menus**: `src/menus.js`, `src/menus-town.js`, `src/rpg/meta.js`.
- **Measuring play** (beat timing, first-day flow, overlay cost): `tools/fullmatch.js SEED [SLACK]` and the
  `colossus-playtest` skill (`.claude/skills/colossus-playtest/SKILL.md`); players' first-day logs under Pause.
- **Sim step order**: `src/step.js`. **Frame loop and test hook**: `src/main.js`.
