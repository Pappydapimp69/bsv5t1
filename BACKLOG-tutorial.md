# First-day tutorial rework: backlog (ranked)

Task from the owner (2026-12-01): the town chapter of `src/tutorial.js` teaches the economy, each step ending in
something visible. Giant goals stay last (owner's rule).

## Facts found (source for each)
- Start: 40 gold, empty town, store 200 food / 200 wood / 100 stone, 6 hall people (headless probe, seed 3, t=0).
- Costs, gold + materials (`src/rpg/economy.js:15-17,42`): house 30 + 40 wood; well 20 + 25 stone; farm 25 + 40 wood;
  granary 35 + 50 wood, 20 stone; bazaar 40 + 60 wood, 20 stone; carpenter 30 + 30 wood, 10 stone.
- Rent 2 gold x house level every 15 s (`src/town.js:7,55-58`).
- The Board quest "A town of our own" (`src/rpg/questlog.js:16-23,50`) pays 30/40/50/60/70 gold + 25 of the scarcest
  material for house, well, farm, granary, bazaar; from 40 gold the chain pays for itself (z2 reviewer's arithmetic,
  checked against the code).
- Granary carts draw on the town food store (`economy.js:137-138`), so the 200 starting food feeds the first bazaar
  before any farm harvests.
- Overseer is silent while the first day runs and S.t < 480 (`economy.js:178`).
- Hall's 6 people work (`economy.js:22,92-93`); farm+granary+bazaar+well = 17 jobs, so ~3 huts to staff fully.
- Bug: tutorial hint says "House (40 gold)", cost is 30 (`tutorial.js:39` vs `economy.js:17`).

## Status (2026-12-01, 20:30 UTC)
Play: https://raw.githack.com/Pappydapimp69/bsv5t1/1d375d23a21abc56c92b8dbf4acb4f0c9f28be23/index.html (click "Open the
page"; checked in Chromium: loads, Three.js, no page errors). The live `colossus` page is unchanged (5da04cd).
Commits on z2colossus: e56b925 tutorial, overseer helper, quest pay; 33b778f build tabs; 6fad067 build times;
41a5cf6 no house limit + RULES 26-30; 0afee66 placement mode; b0975a1 workers at resources + 3D poses; 1297041
woodcutter lesson near trees; ed8dbef 2D tools; d100620 hints mention placing; c87af54 villa marker; 1ecb134 house
name; 1d375d2 Quarry no longer greyed out away from an outcrop (tester 1 found it).
Testing: tester 1 on 0afee66 (before the worker changes) still running, no report yet; a second tester for the later commits (workers, poses, quarry fix) was not started, because creating a session asks the owner for approval.
Own checks: tests/load.js on every commit; a menu-driven smoke (Board, placing with X, town view, overseer; wolf
kills set by script) reached a villa at 211 s (seed 3) and 201 s (seed 22) with no page errors.

## Backlog
1. [done] Three questions: town chapter order/required; head start vs real speed; move barracks/soldier/horse.
2. [done] Probe: charter quest handed at town-chapter start; confirm gold never short of the next building; time each visible beat.
3. [done] Rewrite town chapter goals in `FIRST_DAY` (gold/rent, house+settlers, workplace, well → jars, farm → granary → bazaar
   → basket, house grows, carpenter → furniture → villa) with town-view (U) and overseer hooks.
4. Update `tests/firstday.js` drawn-cues player and rule checks; check the N-of-M threshold pitfall (memory d2bbc472).
5. [done] Fix the house-cost hint.
6. node --check + tests/load.js each commit; smoke run; fresh tester session on a fixed commit at the milestone.
7. Record lessons in z2 memory; report to the owner (reviewed by /z2).

## Owner's building requests (2026-12-01, mid-task), after the tutorial
8. [done 0afee66] Placement mode: choose a building in the Build menu, then walk about with a ghost; press X (pad) again to place.
   Inside the village boundary, a coloured overlay shows where it can go and its area of influence (well 650,
   bazaar 700 paces, `C.WELL_R`/`C.BAZAAR_R`). Search every caller of `openBuild`/`build` first (town view's L builds
   at the view centre today, `src/rpg/economy.js:274-277`).
9. [done 6fad067; site already drawn: rising block render3d.js:253, bar atmosphere.js:230] No instant builds: woodcutter, quarry, granary, carpenter, firehouse have no `BUILD_TIME` (`src/town.js:14`) and
   finish in 0 s (probe log "built granary in 0s"). Give every building a time and a visible construction site.
10. [done b0975a1] Workers at quarries and woodcutters walk to the outcrop or trees and work there, not at the building
    (check what `noIdleWalkers`, RULES 12, and labour.js expect first).
11. [done b0975a1, 3D only] A different worker animation for each building kind.
12. Act on the tester's report for 0afee66; then a second tester round on b0975a1 (workers, poses) and anything fixed.
13. [done 1297041: the tutorial points the woodcutter beside trees] Woodcutters with no tree within 520 paces fall back to working at the yard; consider placing guidance (overlay could
    favour spots near trees).
14. [done] 2D fallback view draws each workplace's tool (src/view2d.js workTool2d).
15. Report to the owner (through /z2), then ask whether to copy the batch to the live colossus page.
16. [done: the house marker cube in drawHouse sat inside the villa roof at z+38; now z+62] Town spire cube over a villa roof (REPORT-town-pharaoh.md "still open"): the cube is the spire top at the town
    centre (src/render3d.js:252); needs a reproduction (where the villa stood) before a fix.
