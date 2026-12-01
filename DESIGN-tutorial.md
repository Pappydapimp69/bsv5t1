# First day, reworked: the town chapter teaches the economy (design, 2026-12-01)

## Owner's decisions (2026-12-01)
1. Town chapter comes right after the Morning crystal and is required.
2. The overseer is a helper opened from the town view (U). Speed: real speed, no free buildings (owner confirmed
   2026-12-01: "real speed is fine").
3. Barracks and soldier move to the giant chapter; horse and map to the land goals.
Standing rule: giant goals come last.

## Chapters
0. **Morning**: the crystal (unchanged).
1. **Your town** (required): the goals below, one appearing after another, each ending in something visible.
   The land goals (Board wolf job, dodge, heavy blow, shrine, spring/stones, 3 places, talent, horse, map) open
   alongside as optional side goals; they never gate a chapter. The light follows the town goal.
2. **The giant**: barracks, train a soldier and send them to the giant (optional), strike a chain, climb, knee.

Chapter indices change (the giant was 3, now 2), so `chainsOpen` (`src/giant.js:25`, `tutChapter()<3`) becomes `<2`.
Waves (`src/folk.js:221`) and world events (`src/rpg/world.js:78`) keep `tutChapter()<2&&S.t<480`: held through the
town chapter until 8 minutes.

## Time limit (2026-12-01)
At 10:00 of the match the giant chapter opens even if town goals remain; they stay in the journal as optional.
Evidence (tools/fullmatch.js, before the limit): 45 s a goal woke the giant at 15:29-15:45; 60 s stalled one seed on
the carpenter (wood 1-29 for 4 minutes) and woke it at 21:53 via the 20-minute fallback; 90 s left every seed in the
town chapter at dusk. A building goal short of materials shows `(need N wood)` in the journal, and after 3 minutes
stuck the elders bring the materials (as they lend gold). Reverse if the owner wants the chapter strictly required.

## Town goals, in order (each appears when the one before is done)
| id | Goal | Visible end | Check |
|---|---|---|---|
| charter | Take "A town of our own" at the Board | the quest line on screen; it pays as each building goes up | charter quest taken |
| house | Build a house | settlers walk in and fill it (count n/5) | a house of yours has people |
| rent | Collect your first rent | "House rent +2 gold" | rent paid to you |
| woodcutter | Build a woodcutter | its workers walk from your house and chop | a woodcutter has a worker present |
| well | Build a well beside your houses | water jars on the house | a house watered |
| farm | Build a farm beside water | the field grows (harvest is a goal that appears) | a farm stands |
| harvest | See the first harvest reach the granary (appears with the farm; ~70 s; does not block the next goal) | a cart with grain | a harvest delivered |
| granary | Build a granary | carts of grain to the bazaar | a granary stands |
| bazaar | Build a bazaar near the houses | a grain basket at the house | a house fed |
| look | Look over your town (U) and tap your house | the house panel: what it needs to grow | a house inspected in the town view |
| grow | See a house grow into a cottage | dust, chime; rent doubles | a house at level 2 |
| overseer | Ask the overseer (U, then H) | a list of what the town lacks | overseer opened |
| carpenter | Build a carpenter | planks to furniture | furniture in the store |
| furniture | See furniture reach a cottage | a crate on the trader's shoulder | a house with furniture |
| villa | Grow a villa (20 wood, 40 stone and furniture) | a stone villa | a house at level 3 |

Hunger and leaving are taught in text (bazaar hint, chapter card, overseer), not by starving the player.

## Evidence
- Start: 40 gold, empty town, store 200 food / 200 wood / 100 stone (probe, seed 3).
- The charter quest pays 30/40/50/60/70 gold + 25 of the scarcest material per building (`src/rpg/questlog.js:16-23,50`).
- Scripted efficient player at real speed, seeds 3/11/22 (scratch probe `chain2.js`): first settler 26-30 s; water
  52 s; food 93 s; cottage 100 s; harvest carried 131 s; furniture in a house 136-152 s; villa 150-170 s. Gold dipped
  to 1-2 around 50 s; wood fell to 4-22 at 100 s on two seeds. A person will be slower.
- Without a woodcutter (first probe, seed 3) wood ran out by 90 s and no villa came in 500 s, so the woodcutter is
  taught before the well.

## Overseer helper
`overseerAdvice(t)` returns every current warning (water, food, furniture, wood) plus, during the first day, the
tracked town goal's hint. The town view's Y action (H key, pad Y) opens it. The pushed warnings stay as they are
(silent in the first day's first 480 s).
