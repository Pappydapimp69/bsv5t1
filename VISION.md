# Colossus: the final game (vision, 2026-11-30)

## What it is
**A city builder and an action RPG, played around a living colossus.** Three towns race to tame it or topple it.
The short pitch: Civilization meets Shadow of the Colossus, in a match that ends at dusk, 25 minutes in.

Each part of the game borrows from a genre players already know, and each has its own job:

| Part | What it is like | What it gives the player | Its job in the match |
|---|---|---|---|
| **The town** | a strategy city builder (Age of Empires, Civilization, the Nile-valley builders) | long-term choices: where to build, what to grow, what to spend | **power**: its rent buys the kits you take onto the giant |
| **The hero** | an action RPG (Zelda: Breath of the Wild, Diablo) | hands-on play: fight, ride, explore, level up, gear up | **reach**: it gets you onto the giant |
| **The colossus** | **something else** (below) | a single shared prize that is alive | **the point**: every match is decided on it |

**The colossus is the part no other game has.** It is four things at once:
- **a place**: a mountain you climb, hold by hold, as in Shadow of the Colossus;
- **a fortress**: you build on its body (cannons, braces, ladders), so the map's high ground walks;
- **a weapon**: a cannon mounted on its body fires on every town but yours, and it marches on the towns that wronged it;
- **a judge**: it remembers who chained it, who wounded it and who tended it, and at dusk, if someone has woken it, it picks a winner.

Strategy games have a map you fight over, and RPGs have a boss you fight. Here they are the same thing: the boss is
the map, and it has opinions. You can also play the colossus itself, one against three towns.

**The town is half the game** (owner, 2026-11-30). It is a real city builder, not a menu: it needs a view of the
whole town and a fair share of the match. The hero is the other half's hands, and is deliberately smaller than the
RPGs it borrows from.

**What it is not:** a full 4X or an open-world RPG. Whether it goes online is still the owner's call.

## Why this, and not more
The premise in BRIEF.md is already in the code. Towns break the chains, wake the giant, mount cannons on it, drive
wedges into its joints, and brace or tend it. What's missing is a game that makes this clear. Ten days of requests
(Age of Empires, then a Nile-valley builder, RPG levels, mounts, combat, quests, an exploratory first day) each landed
as its own system next to the giant. None of them fed it. An earlier session found that making causes visible did
more per hour than adding systems.

## How a match runs
1. **Morning: the town and the walk out.** Houses draw settlers and workplaces employ them (RULES.md). Rent and quests
   pay the gold that buys kits for the giant. Kits are on sale from 0:45, because play showed players have to meet
   the giant early.
2. **The chains.** Four chains hold the giant. Break them, bring a wake horn (20 sky crystals) to the head and sound
   it, and the giant thanks your town. Once all the chains are weak, it can also tear free on its own, and then no
   town gets the thanks.
3. **Afternoon: fell or favour.** To fell it, drive wedges into the joints and open a way to the Heart-stone. To win
   its favour, brace it, tend it, pull wedges and wreck rival cannons. The rival towns chase their own paths on the
   same body.
4. **Dusk: the verdict.** If it's awake, it either falls or lies down beside the *one person* it favours. You win if
   that person is you, or if it fell and your town still stands. If it's still chained at dusk, the match rolls into
   a second day. The end screen says in one line which path won and why.

**Measured (9 autoplay human matches, seeds 11, 22 and 33):** every match reached dusk at 25:00 with the giant awake.
None rolled into a second day, and none ended with the Heart-stone shattered. Without the guided first day, the giant
woke at 5:36–6:56. With it, the giant woke at 21:30–21:36 in every seed, which left about 3.5 minutes for fell or
favour. These were bots on the first town only. People will play differently.

## Pillars
- **The giant is the centre.** Each system has to get you onto the giant or keep your work there.
- **The town is half the game.** It runs on the owner's rules, is played like a city builder, and pays for the climb.
- **The hero does the work.** Levels, charms and the horse exist to climb, fight on the body and shorten the walk.
- **One goal on screen.** The only standing guidance is the two paths and the current step.

## Until publish
- No new systems. Work only on:
  - making the two paths visible from the first minute;
  - the beat timing, set from play rather than guessed;
  - the HUD held to one goal;
  - balance from real play;
  - speed on a phone;
  - the publish checklist.
- Things to hide or trim if they don't feed the match (owner decides): beast waves, caravans, world events,
  bounties, deer, hound and treasure, and renown.
- **Done** means the owner and 2–3 first-time players each finish one match per role, and can say which path they
  took and why they won or lost.

## Open for the owner
- The deadline, and where the game is published.
- Whether giant mode ships at launch.
- Online: the brief left it open. I suggest it comes after publish, because the deterministic sim suits a version run
  by one host.
- On the guided first day the giant wakes about 3.5 minutes before dusk, which leaves almost no time for the
  afternoon. Should the first day end at the wake, or should the wake come earlier?
- Whether a match still chained at dusk should end there or roll on.
- Whether the town's wood and stone should pay for work on the body. Today gold is the only link.
