# Michis — redesign and motivation

## Objective
Make the game look better and give more reasons to come back, comparing before and after on every screen and keeping only what is better.
Owner request (2026-12-24): redesign buttons, UI, sizes, cats; look for UX and motivation improvements. Ideas that change the game a lot are
shown to the owner first, as pictures, and are not implemented.

## What is wrong today (from screenshots at 360x780, light and dark)
- Board: the white crosses are louder than the cats; on 10x10 a cat is ~26 px and unreadable; almost half of the screen is empty.
- Home: four equal white cards read like a settings page; the streak, the next cat and the next hard level are hidden or faint.
- Win sheet: a list of centred lines; the player's own cat is not there; "Siguiente nivel" and "Retar" weigh the same.
- Motivation: two new cats between levels 150 and 400; the crown is shown once and never counted.

## Constraints kept
- Owner decisions: natural sticker cats without blush or sparkle eyes; the tile colour stays visible around a board cat; chunky crosses;
  no lives and no penalty during play; the board never tells that a cat is off the solution; minimal chrome while playing.
- Performance rules of T25-T29: one bitmap per picture, only transform/opacity animate, no layout in a tap.
- Copy in short Spanish (voseo, as the app already uses); code, comments and docs in English. AA contrast in both themes. Reduced motion respected.
- No new modules without modulepreload and service worker precache.

## Design direction
- Colour: plum ink #4A3A5C, yarn #FFC94A for the one main action, tile colours of the board reused as the accents of the UI.
  The home scene takes a colour of its own from the cat in use (each cat has its room colour).
- Type: Fredoka only; three clear sizes per screen.
- Boldness goes in the cat and its scene. Everything else stays quiet.

## Tasks
- [x] R1 Board: cats readable at small sizes (simplified face below ~44 px: bigger eyes, thinner die-cut, no whiskers), crossed cells step
  back so open cells and cats stand out, board uses the full width, a strip with one small cat per row that fills as cats are placed,
  new toolbar. Check: before/after at 5x5 and 10x10, light and dark.
- [x] R2 Home: scene with the cat, week strip of the day streak, a path of 5 levels that shows the hard one coming, "Jugar" with the level,
  daily and friends as two coloured tiles. Check: before/after, new player and level 213, short phone (360x640).
- [x] R3 Win sheet: the cat in use peeks over the sheet, one main action, crown only without hints and errors, and it adds to a total.
  Old wins that showed a crown (0 hints, errors never recorded) keep it. Check: unit tests for the count, before/after.
- [x] R4 Four new cats (Bengala 200, Esfinge 300, Canela 350, Luna 500), collection with room colours, crowns and what is missing.
  Check: unit tests for the order of unlocks, gallery at 31/48/80 px.
- [x] R5 Buttons, sheets, settings and friends in the same language. Check: before/after.
- [x] R6 Concepts for the owner (pictures and one prototype, outside the repo).

## Checks
- TDD: off (no project config, no user choice). Runner: `node --test tools/*.test.mjs server.test.mjs`; browser: scripts/check-features.mjs, smoke.mjs,
  check-hard.mjs, check-daily.mjs, check-cross-look.mjs.
- RDD: off (global), no native review.

## Routes
- R1-R5: delegated direct, one writer (2+ non-trivial files each). R6: delegated direct, no repo writes, in parallel.

## Delivery
Branch `feat/redesign` from `feat/mvp`; one commit per task. Push, merge and deploy are the owner's decision. Forecast: ~700 authored lines.

## Progress
- 2026-12-24: before set captured, plan written. Previous unit: 0251b09 (errors on the win sheet).
- R1 done (v1.8.0): reduced face under 44 px, crossed tiles 66% / 50% (light / dark), 10x10 cells 28 -> 30 px and faces ~22 -> 28 px, strip and toolbar. Discarded: darker crosses and translucent crosses (worse in one theme), a board edge to edge (a drag from the first column would trigger Android's back gesture). Unit 104/104; smoke 28, features 83, hard 12, daily 11, cross-look 4 (features and hard failed once with the Pi under load 18, green on rerun).
- R2 done (v1.9.0): scene in the cat's room colour (also the phone's status bar), path with the hard level's flame, week strip, daily and friends tiles; the friends nudge now lives in the friends tile. No scroll at 360x640 with every line on. Unit 106/106; smoke 28 (failed once under load, green on rerun), features 84, hard 13, daily 11, offline green. The checks for theme-color and the hard line of home changed with the design.
- R3 done (v1.10.0): a crown takes no hints and no errors (mergeSolve/hasCrown/countCrowns, tools/crowns.test.mjs); hints and errors are icon + number tiles, green with a check at zero; the fullest sheet (hard, medal, new cat, streak) fits 360x640. Unit 110, smoke 28, hard 13, daily 11, cross-look 4 green; features 86 green in 2 of 3 runs, the other timed out placing cats with the Pi at load 16-30.
- R4 done (v1.11.0): Bengala 200, Esfinge 300, Canela 350, Luna 500 (one blue eye, one amber) appended after the first ten; SKIN_ORDER drives the next target and the collection; tools/skins.test.mjs. Gallery checked at 31/48/80 px. Unit 115, smoke 28, features 86, hard 13, daily 11, cross-look 4, all green in one run.
- R5 done (v1.12.0): every raised button is a key that sinks; settings in one group with icons; friends show each time once and avatars on the room colour. Unit 115, smoke 28, features 86, hard 13, daily 11, cross-look 4, sounds, diag 16, update 19, offline 18 green. check-telemetry never fully green on this Pi at load 14-27 (20 of 21, or taps lost); the commit before the redesign fails the same way. Win animation frame times match the old version (perf-win).
- R6 done: cat house (working prototype, wanted by the owner as a place to visit, never a chore), quilt board (legible at 8x8, busy at 10x10: optional theme at most), rooftop path (most expensive, overlaps R2). Files kept in ~/.cache/michis-work/ideas-2026-12.
- Parent review 2026-12-24: every screen looked at in light and dark; check-telemetry passed 21/21 once and timed out twice waiting for the win with the Pi under load 15 (other projects), as the base commit also does. Not tried on a real phone.
- 2026-12-24 deployed (owner: only the redesign for now): feat/mvp fast-forwarded to 4a23141 and pushed, Coolify deploy finished, build f63d19fd44. Before it, on an idle Pi: unit 115, smoke 28, features 86, hard 13, daily 11 green; check-telemetry 21/21 once and 20/21 once (effects tier lowered, the Pi has no GPU). Production: health 200, served files equal to the repo, smoke green.

- 2026-12-24 owner feedback (dark, level 19): region colours too alike, and crossed tiles so dimmed that their colour got lost. Measured in OKLab: closest pair 5.7 open and 3.2 crossed in dark. R1's crossed-tile dimming was the mistake and is gone; the colour under a cross is information.
- [x] R7 Colours that can be told apart (v1.12.1): crossed tiles keep the full colour; new palette (js/palette.js), closest pair 12.9 light / 12.2 dark / 8.2 with deuteranopia; each level picks, among 80 fixed shuffles, the one with the largest gap, above all between regions that touch (campaign: 12 or more). tools/palette.test.mjs keeps the floors. Unit 120, smoke, features, hard and cross-look green; levels 3, 19 and 213 looked at in both themes.

- [x] R8 Background music (owner 2026-12-24: "parece de un casino"). The default and its sibling were a steady lounge band (4.4 and 6.3 onsets per second, about 4 dB of dynamics). Now solo piano by Kistol (CC0): Catmint by default, Bluebonnet and Forget Me Not on /sonidos.html (about 2 onsets per second, 10 to 13 dB). Chosen by measurement, title and description, nobody has listened to them yet: the owner decides by ear.

- [x] R9 Nothing gets lost on the new colours (owner 2026-12-24: crosses and cats must not blend in, and all must still show). The palette now also stays away from the fur of the 14 cats (closest 6.9; before, the orange tile was the orange cat's own colour) and is deep enough for the white crosses. Closest pair of tiles 12.2 light / 11.4 dark, 7.1 with deuteranopia. Tiles under 50 px show a little more of themselves around the cat. Looked at: every cat on the first six tiles, levels 19 and 213, both themes.
- [x] R10 Piano for the win too (owner: next to the new music the marimba sounded artificial). New win set "f", a real upright piano (VSCO 2 CE, CC0), each note its own recording; the streak notes and the final chord use the same piano. The three background pieces take turns, with a breath between them; a piece picked on /sonidos.html loops alone. The owner approved the music by ear; nobody has heard the new win sound yet.

- 2026-12-24 deployed with the owner's OK ("anda subiendo a medida que puedas"): v1.14.0, feat/mvp pushed, build e6a21e558c. R7 to R10 and the cat house. Before it: unit 130, smoke 28, features 86, hard 13, daily 11, cross-look 4, casa 37, sounds 33, offline 18 green. Production: served files equal to the repo, smoke 28 green; a short 502 while the container was replaced, stable afterwards. Not tried on a real phone.

## Next step
Owner plays it on the phone. The cat house was approved on 2026-12-24 as an Easter egg: see odd/tasks/cat-house.md.
