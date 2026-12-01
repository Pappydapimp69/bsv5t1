# Colossus: publish checklist (2026-12-01)

Each line says how it is checked and where it stands, from a lookup on commit 322df6e. "Owner" marks a decision only
the owner can make.

## Must pass
| # | Item | How it is checked | Status |
|---|---|---|---|
| 1 | The page loads with no script errors; human and giant roles start | `node tests/load.js` | passes on every commit today |
| 2 | Phone (360x740, touch and keys): HUD zones do not overlap | `tests/load.js` (RULES 6) | passes |
| 3 | Every suite passes against today's rules (RULES 26-30) | `node tests/<name>.js` for each file in tests/ | **open**: barracks, economy, firstday and fingerprint fail on intended changes; an independent tester is updating them |
| 4 | A match fits: the giant wakes well before dusk on the guided first day | `node tools/fullmatch.js SEED SLACK` (colossus-playtest skill) | at 0-90 s a goal, 11 runs: giant awake 6:30-14:32 of 25:00 (the town chapter gives way at 10:00); every match reached a dusk verdict |
| 5 | First-time players finish one match per role and can say which path won and why (VISION "Done") | Owner and 2-3 first-time players; each sends their First day log (Pause, First day log, Copy) | **open: owner** |
| 6 | Speed on a phone | the placement overlay peaks at 0.9 ms a frame on a desktop (was 7.4 ms); no phone measured yet | **open**: one real phone run |

## Should fix before publishing
| # | Item | Fact | Fix |
|---|---|---|---|
| 7 | ~~The corner label reads "dev build"~~ | now "build 2026-12-01" | bump the date at each publish |
| 8 | ~~No favicon~~ | an inline SVG giant icon in index.html | done |
| 9 | ~~No page description~~ | `<meta name="description">` from VISION.md | done |
| 10 | ~~Three.js from jsDelivr with no integrity hash~~ | now pinned 0.150.1 with a sha384 integrity hash (checked: it loads, REVISION 150, no console errors); if the CDN fails or changes the file, the game falls back to its 2D view | done |

## Already true
- No network calls besides the Three.js CDN: no fetch, XMLHttpRequest, sendBeacon or WebSocket in src/ (grep).
- Saves stay in the browser (localStorage): settings, first-day state and the last five first-day logs; nothing
  personal.
- Keys, mouse, touch and gamepad all have controls (src/input.js).
- The sound engine is the owner's own (src/vendor/se.js, from the owner's sound-engine repository).

## Owner's calls
- Where it is published, and the deadline (VISION.md, Open for the owner).
- Whether giant mode ships at launch.
- When to copy z2colossus to the live `colossus` page (the deploy uses the owner's Actions minutes).
