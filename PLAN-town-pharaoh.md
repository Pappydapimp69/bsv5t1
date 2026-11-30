# Plan: make the town feel like Pharaoh (owner away, 2026-11-30)

Owner's ask: make the town feel as much like Pharaoh as possible; smooth it; add visuals, sounds and animations; find a
use for wood and stone in the town; maybe new items for villagers; maybe buildings upgrade with wood and stone instead
of just crystals. The town is half the game (owner).

## What Pharaoh's town feel is made of, and where Colossus stands
| Pharaoh | Colossus today |
|---|---|
| Houses evolve **on their own** when supplied (food, water, goods, services) and devolve when not; you never pay to raise a house | The hero raises houses with crystals (`town.js` upgrade, `C.UP.house`); houses only devolve on their own |
| Industry chains: raw material → workshop → goods → bazaar → house | Only food (farm → granary → bazaar → house) and water (well → house) |
| Walkers visibly carry goods through streets | Carriers exist (granary carts, well and bazaar walkers) |
| A busy city with a sound for each building | Sounds are combat and UI only |
| Overseer messages when the city lacks something | A small "Needs food" label over each house; no town-level warning |
| Played from an overhead view | Built from a list at the hero's feet |

## Batches, in order (reviewed by z2; each ships its mechanics, look and sound together, then a fresh session tests it)
1. **Houses grow on their own, and farms can feed them.**
   - A supplied house grows from level 1 to 2 after 20 s, taking 30 wood from the town store, but only while the
     town has at least 100 food.
   - Farm yield goes from 100 to 150.
   - Devolving stays as it is. The hero's paid house raise is removed.
   - Town ages and tower raises cost half the crystals plus wood and stone: Village 60 wood and 30 stone, Town 120
     and 80, City 200 and 150.
   - A house growing gives a dust puff, a rising chime and one message. A house falling gives a crumble and a
     falling note.
2. **Furniture and the carpenter.** This batch opens level 3: 40 stone, 20 wood and furniture to grow, and
   furniture to stay at level 3.
   - The carpenter employs 3 and turns 10 wood into 10 furniture every 20 s.
   - Bazaar traders carry it to houses.
   - The carpenter has its own design and a saw sound, and bazaar walkers carry a crate.
   - The bot builds a carpenter after its bazaar.
3. **Overseer warning** through the existing announce line when food, water or furniture runs out. A fire bell,
   and axe and chisel sounds near workplaces.
4. **Town view (view only).** A key raises the camera over the town, and arrows or a drag pan it.
5. **Smoothness.** Tune the evolve timing and farm yield on the tester's six-match numbers.

## Premises, and what would change the plan
- Houses that grow on their own suit a hero who leaves to climb: the town keeps developing while you're on the giant.
  If the owner wants the hero to keep raising houses, batch 1 goes back to a paid raise that also costs wood and stone.
- Crystals stay a giant-and-hero currency (kits, the wake horn, gear, town ages). Taking houses off crystals frees
  them for the climb.
- The existing tests are regression alarms only (owner). Some will fail where behaviour changes on purpose; the
  tester updates those to the new rules, and RULES.md gets the new rules.
