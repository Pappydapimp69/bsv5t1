# The town, made to play like Pharaoh: what changed while you were away (2026-11-30)

Everything is on `z2colossus`. Nothing went to `colossus`, so the live page hasn't changed. Copying this to the live
game is your call, because that push uses Actions minutes.

## What you'll notice
1. **Houses grow by themselves, as in Pharaoh.** A hut becomes a cottage, then a villa, once a well carrier and a
   bazaar trader keep it supplied. Nobody pays crystals to raise a house any more. Each step gives a dust ring, a
   chime and a short label. A house that runs short falls back a level with a crumble and a falling note.
2. **Wood and stone have jobs.**
   - Growing a house costs wood (hut to cottage: 20). A villa costs 20 wood and 40 stone.
   - Town ages cost wood and stone plus half the old crystals: Village 60 wood and 30 stone, Town 120 and 80, City
     200 and 150.
   - Watchtower raises cost stone.
3. **Furniture, the villagers' first goods.**
   - A new **carpenter** turns wood into furniture. It has its own look: a moving saw, plank stacks that follow
     your wood, chairs by the door, and a saw sound.
   - Bazaar traders carry the furniture to houses, with a crate on their shoulders.
   - Villas need furniture to grow and to stay villas.
4. **Town view: press U** (pad: Back, or "Look over the town" in the Hall).
   - The camera rises over your town.
   - Move keys or a drag pan the view.
   - Tap a building (or press J) to see Pharaoh-style info: people, food, water and furniture, and what it needs to
     grow next.
   - **Press L to build in the middle of the view.** Your hero walks there and builds it.
5. **The overseer.** One line tells you when houses lack water, food or furniture, or when the builders have no
   wood, and what to build.
6. **Sounds.** An axe at woodcutters, a chisel at quarries, a saw at the carpenter, and a bell when a fire starts.
7. **Smoother economy.**
   - Farms yield 150 (was 100).
   - Woodcutters make 18 (was 12).
   - A settlement may have up to 3 bazaars (was 1).
   - Each barracks employs 4 (your rule).
   - The town bots now plan farms, bazaars, a quarry and a carpenter, instead of starving.

## How it was checked
A fresh session that didn't write the code tested it:
- It wrote 33 new checks for the new rules (RULES.md 21–25), then broke the code on purpose 34 ways; every break
  failed its check.
- Every suite passed. Four old checks changed because the rules changed on purpose, for example the old "raise a
  house by hand" check.
- It found bugs, and these are fixed and retested:
  - bot towns raised their age with crystals only;
  - the watchtower menu ignored its stone cost;
  - furniture ran out in 22 s;
  - houses flipped between levels (a house that falls back now waits 90 s before it can grow again);
  - villas looked like cottages (they're stone now);
  - the first-day hint gave the wrong cost.
- **I broke the branch once.** A comment I added swallowed a line of code, and the game didn't load for about 25–30
  minutes, until the tester caught it. It's fixed, and it was never on the live page. I now check every file parses
  before each commit.

**Second round** (every suite passes, 34 more new checks, and 35 deliberate breaks all caught). These are
bot-played matches as Ashville at minute 20, across 6 seeds:
- Every match has cottages: 1–3 per match. Villas appeared in 2 of 6 matches: 3 in one, 1 in the other.
- Houses flipping between levels fell from up to 7 a match to at most 2.
- Food is still the limit. 1–2 houses were hungry in 4 of 6 matches, and one town lost its only farm.

**Last fix, not yet checked by the tester.**
- Rival towns built almost no farms, because their bot hero held the giant's wake horn and skipped all town
  building. Now they build once the giant is awake. In my check, Brindle went from no farms to 2–4 in 3 of 4
  matches.
- The same commit makes the town view's buttons read Look and Build here instead of Attack, keeps a fire that
  starts at time 0, and stops a crash when the town view is opened before the first frame.
- An independent review run found every suite passing on it. The tester's own new checks and deliberate breaks
  for it are still running.

Still open: the town marker cube sits on top of the villa's roof. The tester thought the Hall's age button hid
the wood and stone cost, but the reviewer checked in a browser and it shows, for example "Advance to the Village
age – 4 crystals, 60 wood, 30 stone".

## Decisions for you
- **Deploy?** Copy this batch to the live `colossus` page (one push, which uses Actions minutes). You can wait for
  the tester to finish the last fix, or push now, since every suite passes on it.
- **Placement view.** The town view builds at the middle of the screen. A full Pharaoh-style ghost that follows the
  mouse would be the next step.
- **More goods.** Pottery from clay, or beer from barley, would give villas a second need and the town a second
  chain, as in Pharaoh.
