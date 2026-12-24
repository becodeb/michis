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
- [ ] H1 The house as a screen (#/casa): room, cat rigs built from js/art.js, idle life and scenes, unlocked cats, medals earned, window with the real time of day; loaded on demand; leaves nothing running.
- [ ] H2 The hidden way in, on home: a detail that looks like decoration and answers to curiosity.
- [ ] H3 Secrets inside (touch, time and date), and a quiet trace of the ones found.
- [ ] H4 Checks: scripts/check-casa.mjs, unit tests for the pure rules, both themes, 360x640 and 390x844, idle CPU.

## Checks
TDD off (no project config, no user choice). Runner: `node --test tools/*.test.mjs server.test.mjs`; browser: smoke, check-features, check-offline, check-casa. RDD off.

## Route and delivery
Delegated direct, one writer in its own worktree (several non-trivial files). One commit per task on `feat/cat-house`. Forecast: about 900 authored lines, most of them the prototype already seen and approved; single merge into feat/mvp.

## Progress
- 2026-12-24: plan written. Prototype in ~/.cache/michis-work/ideas-2026-12/casa.html.
