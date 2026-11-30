# The town and its economy: where it stands (2026-11-30)

**Verdict:** your rules are all in, and the town runs. But a mistake in the town bot's build order starves the town,
wood and stone have nowhere useful to go, and you play the town from a list rather than like a city builder.

## What works
- All 19 of your town rules are in the code, and their checks pass. Settlers arrive, work, carry, wear roads, and fires
  break out.
- In all 6 test matches the town reached City age, with no errors.

## What needs work, worst first
1. **The bot starves its own town.**
   - It builds 4 barracks, which take 24 jobs. It stops building whenever jobs outnumber settlers by more than 4, and
     that stop comes before its "build another farm" check. So it never builds a second farm.
   - In all 6 matches, food hit 0 by minute 20 and most houses went hungry. Most houses stayed at level 1, so rent
     stayed low. In two matches people left: 35 down to 18, and 27 down to 19.
   - In a test with the farm check moved first (not in the game yet), the bot built 2–4 farms, and food was in stock
     at minute 20 in 5 of 6 matches. Hungry houses fell from 34 of 49 to 18 of 45, and houses above level 1 rose from
     13 to 28.
   - Some hunger remains, so the farm numbers may still be a little low. A settler eats 6 food a minute, and a fully
     staffed farm makes about 86 a minute.
2. **Hunger is easy to miss.** The signs are small: each house's grain basket empties, food shows 0 in the resource
   bar, and "Hungry houses" appears in the Hall's prosperity line. Nothing tells you when food runs out.
3. **Wood and stone have nowhere to go.** Late in the match, 300–840 wood sits unspent. Wood and stone only buy town
   buildings, or sell at the bazaar for 20 gold per 100. The only thing that reaches the giant is rent gold.
4. **It doesn't play like a strategy city builder.** You build by walking your hero to a spot and picking from a list
   of 14 buildings. There's no view of the whole town, and you can't see who's hungry or which building is
   short-handed where you're looking.
5. **All of this comes from bots.** Nobody has played the town since your rules went in.

## A premise I'm questioning
The vision says the town is smaller than the games it borrows from. Your rules describe a full Nile-valley builder,
though: carriers, house levels, supply chains. Those towns take hours to grow. My guess (not measured) is that this
one gets a few minutes before the hero leaves to climb. The current build sits between the two. Either:
- **the town is half the game**, so it needs a town view and more of the match; or
- **the town is the engine for the climb**, so its supply chains can be simpler.

That's your call.

## What I'd do first (no new systems)
1. **Fix the bot's build order** so it builds farms when houses go hungry, then rerun the 6 matches. This is a bug, not
   a design change.
2. **Judge the farm numbers on the fixed bot,** and add one warning line when a town's food runs out.
3. **Give wood and stone a job on the giant,** so kits cost materials as well as gold. This needs your yes.
4. **Play one match.** You play Ashville for 25 minutes, and we watch only the town.

How this was measured:
- 6 bot-played matches as Ashville (seeds 11–66), with stock logged every 5 minutes.
- Houses tracked every 4 minutes in 3 of those matches.
- One rerun of all 6 to minute 20, with the bot's farm check moved first.

Bots show the economy's maths, not how a person plays.
