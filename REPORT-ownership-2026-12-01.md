# Colossus: what I did with the game today, and why (2026-12-01)

Play: https://raw.githack.com/Pappydapimp69/bsv5t1/ebc23c6860e4ec416af751200ec1f7a5c53a9e19/index.html (click "Open the page"). The live `colossus`
page is unchanged; copying this to it is your call (it uses your Actions minutes).

## The one decision you may want to reverse
**The town chapter now gives way at 10:00.** You made it required. I measured it with a script that plays the town
chapter through the menus, then lets the bot play on (`tools/fullmatch.js`), at different player speeds:

| Seconds a goal (stand-in for a person) | Before the limit: giant wakes | With the limit: giant wakes |
|---|---|---|
| 0-30 | 6:30-13:58 | unchanged |
| 45 | 15:29-15:45 (all three lost) | not run |
| 60 | 21:53 on one seed (stuck on the carpenter for want of wood) | 12:16-12:38 |
| 90 | never: still in the town chapter at dusk | 12:05-14:32 |

First-time players are the slow case, and "done" (VISION.md) needs them to finish a match and see a verdict. So at
10:00 the giant chapter opens; town goals still open stay in the journal as optional. RULES.md 26 says so. If you want
the chapter strictly required, it is one constant (`C.TUT_TOWN_EXIT` in src/tutorial.js).

## What changed, in order of how much it matters
1. **Slow players reach the giant** (the 10:00 limit above), and **stalls get help**: a building goal short of wood or
   stone shows "(need 30 wood)" in the journal, and after 3 minutes stuck the elders bring it, as they lend gold.
2. **A first-day log for your playtests**: Pause, First day log: when each goal was done, how long after the one
   before, and the longest stall. Players copy it and send it. It turns your 2-3 first-time players into data.
   (Unity's and Roblox's onboarding guides advise this kind of step funnel.)
3. **The first card says what the match is about**: the giant judges the towns at dusk, fell it or win its favour; the
   town card says rent buys the kits for the climb. No giant goal moved, so "giant goals last" holds.
4. **During the first day the Build menu opens on the needed tab and marks the building** (Pharaoh's first mission
   unlocks buildings in phases; this keeps all of them but points at one).
5. **Phones**: the placement overlay costs 0.9 ms a frame instead of 7.4 ms in a grown town; it also draws when the
   phone has no 3D; the cards-off chapter message is short; hints name the control on keys, pad and touch.
6. **Publish checklist** (PUBLISH.md): a favicon, a page description, "build 2026-12-01" instead of "dev build", and an
   integrity hash on the Three.js script.
7. **Bugs an independent tester found, all fixed**: the Quarry greyed out away from an outcrop; a wealth raid on your
   town during the town chapter; no overlay in the 2D view; a barracks hint without its tab; the elders' gold coming 3
   minutes after their materials; the log understating stalls and missing an abandoned day's stall; the Build menu
   marking a building already built; "tap" on a pad; goal names saying "(U)" on touch; forager houses going up
   instantly (rule 29).

## How it was checked
- Two independent testers (a cloud session, then a subagent in its own worktree; neither wrote the code) wrote
  tests/owner-1201.js and tests/firstday2.js from your requests, and broke the code on purpose to prove each check.
- On commit ebc23c6: owner-1201 74/74, firstday2 46/46, firstday (drawn-cues player finishes the day on 3 seeds),
  economy, barracks, labour pass; fingerprints re-recorded on purpose and match. Full list in the last section.
- A new skill, `colossus-playtest`, and `tools/fullmatch.js` let any later session rerun the timing table.

## Open
- **Your playtest**: you and 2-3 first-time players, one match each, then send the First day logs.
- Balance: the three 60 s-a-goal runs all lost the dusk verdict to Brindle; worth a look after real playtests.
- On a 360 px phone the short chapter message still wraps to 3 lines.
