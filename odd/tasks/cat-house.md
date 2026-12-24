# Cat house, hidden

## Objective
The cat house prototype becomes a real place in the game, as an Easter egg with more Easter eggs inside (owner 2026-12-24).

## Why
The owner liked the idea (all the cats together, moving, doing pretty random things) but it must never pull focus from the puzzle, and opening the game must not become necessary for it.

## Constraints
- Hidden: no button, label, badge, notification or mention anywhere else. Whoever finds it, finds it.
- No rewards, chores, counters, timers or streaks. Nothing gets worse by not visiting.
- Costs nothing to who does not find it: loaded on demand, no preload, no work on home, board or win.
- Works offline, respects sound, vibration, theme and reduced motion. Only transform and opacity animate; everything stops when the page is hidden or the screen is left.
- Only the cats the player has unlocked live there, natural sticker cats as in the rest of the game.

## Tasks
- [x] H1 The house as a screen (#/casa): room, cat rigs built from js/art.js, idle life and scenes, unlocked cats, medals earned, window with the real time of day; loaded on demand; leaves nothing running.
- [x] H2 The hidden way in, on home: a detail that looks like decoration and answers to curiosity.
- [x] H3 Secrets inside (touch, time and date), and a quiet trace of the ones found.
- [x] H4 Checks: scripts/check-casa.mjs, unit tests for the pure rules, both themes, 360x640 and 390x844, idle CPU.

## Checks
TDD off (no project config, no user choice). Runner: `node --test tools/*.test.mjs server.test.mjs`; browser: smoke, check-features, check-offline, check-casa. RDD off.

## Route and delivery
Delegated direct, one writer in its own worktree (several non-trivial files). One commit per task on `feat/cat-house`. Forecast: about 900 authored lines, most of them the prototype already seen and approved; single merge into feat/mvp.

## Progress
- 2026-12-24: plan written. Prototype in ~/.cache/michis-work/ideas-2026-12/casa.html.
- 2026-12-24: H1 `9768c7b` (screen, rigs, idle life, plays, window by the hour, medals; precached, never preloaded: `LAZY` in tools/preload.test.mjs), H2 `0204909` (cat flap on home's wall: swings, shows eyes, opens), H3 `169495f` (13 secrets, 3 of them on special dates, and the frame), then `0d4ca91` (repeated touches are timed by the event: with a frozen main thread three quick touches on the sun were lost). H4 is the commit of scripts/check-casa.mjs and this note.
- Route: delegated direct, one writer in the worktree michis-casa. About 2000 authored lines against a forecast of 900: the rigs, the plays and the check are longer than the prototype's, still one coherent feature.
- Checks: unit 129/129; check-casa 37/37 (light and dark, twice each); smoke 28, check-features 86, check-offline 18, all green. One earlier dark run of check-casa missed the sun secret, which led to the fix above.
- Cost for who does not find it: no request on home, about 37 KB gzip (106 KB raw) more in the precache, about 1 KB gzip more in files home already loads. Idle main thread on the Raspberry (headless, software rendering): home 0.6%, one cat 5%, seven cats 16%.
- Not verified: a real phone (touch, vibration, frame rate) and how the notes and meows sound. On a wide screen (tablet or desktop, landscape) the room's picture ends before the window does and plain colour goes on.
- Next: merge into feat/mvp together with the music change, bump the version there.
