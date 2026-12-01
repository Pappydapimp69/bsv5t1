---
name: colossus-playtest
description: Measure Colossus's beat timing and first-day flow from play, not from guesses. Use before and after any change to the first day (src/tutorial.js), the economy, chains, waves or anything that moves when the giant wakes; when asked how long the tutorial takes, whether a match fits in 25 minutes, or where players stall; and when a playtester sends a "First day log".
---

# Colossus playtest measurements

The vision's "Until publish" list asks for beat timing set from play and balance from real play. This skill is how a
session gets those numbers. It does not replace a fresh tester (project rule: the session that wrote a change does
not test it); it measures.

## 1. Full match timing (bot-finished)

```bash
node tools/fullmatch.js 3 0      # efficient player, seed 3
node tools/fullmatch.js 11 30    # 30 s of slack after each goal, standing in for a person
```

Run seeds 3, 11 and 22 at slack 0, 30, 60 and 90 (runs take 2-4 minutes each; run them one after another, in the
background). Sweep the slack: first-time players are the slow case, and a single guessed pace hid a cliff once
(at 30 s everything fit; at 60-90 s the giant woke late or never, before the town chapter's 10:00 limit). Report the
slowest pace at which the giant still wakes before about 15:00. Read the lines `town chapter over`, `first day
finished`, `giant awake` and `match end`.

Baseline (2026-12-01, commit 3603c42, VISION.md "Measured again"): town chapter 3:10-3:31 (slack 0) and
9:37-9:42 (slack 30); giant awake 6:30-6:51 and 11:37-13:58; every match reached dusk with a verdict.

Flags to raise with the owner:
- the giant wakes after 20:00 in any run (the afternoon of fell-or-favour disappears);
- a `stuck on GOAL` line (the script found no way past a goal: a tutorial bug or a missing cue);
- `ERRORS` not empty.

The script sets the wolf job's kills itself and moves the hero with h.tx/h.ty, so fights and walking take less time
than for a person. Say so when quoting its numbers.

## 2. Real players: the first-day log

Every first day writes a log to the save (last five days): when each goal was done, how long after the one before,
and the longest stretch without progress. A player opens it under Pause, First day log, and copies it.

When a log comes back:
1. List the three slowest steps (the `(+m:ss)` gaps) and the longest stall with the goal that ended it.
2. Compare with the slack-30 run of the same seed. A step much slower than the script means a missing cue there.
3. Record each finding in z2 memory as an observation on the first-day entries (`--project colossus`).

## 3. Overlay cost on phones

`placeCells` (src/rpg/labour.js) re-tests 60 cells a frame. If a change makes canBuild costlier, measure the peak
per-frame time in a grown town (autoplay 900 s, then call placeCells 12 times and take the maximum); keep it under
about 1 ms on a desktop.
