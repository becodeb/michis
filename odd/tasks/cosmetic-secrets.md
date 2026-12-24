# Cosmetic secrets

## Objective
Small, discreet puzzles hidden around the game that unlock looks, never advantages (owner 2026-12-24).

## Constraints
- Purely aesthetic. Levels, hints, times, streaks, crowns, ranking and unlocks of cats are untouched; the game is just as much fun without finding any.
- Discreet but findable: every puzzle has a clue somewhere in the game itself. Nothing announces that secrets exist, how many there are or which are missing.
- Never in the way of the puzzle: nothing pops up, moves or makes a sound over a level being played. What is found on a board shows up later, on home.
- Whatever is worn must keep the board legible: region colours, crosses and cats at least as clear as in the plain board (tools/palette.test.mjs floors). No accessories on board cats.
- What friends see is a value from a fixed list, checked by the server.

## Looks
- Quilt board (concept B, liked by the owner): stitched fabric over the same region colours; pattern only where the tile has room, seams always.
- Accessories for the chosen cat: on home, win sheet, house, collection and friends.
- A colour for the player's name, seen by friends.
- Small fish as the confetti of a win: same count and cost, paws and hearts stay.

## Secrets
| Where | Puzzle | Clue | Look |
| --- | --- | --- | --- |
| House, window at night (or with the lamp off) | The building across the street is a 4x4 board: touch it to see it close, and light one window per row, column and colour | It is the game's own rule: four floors, four colours, one window already lit with a cat in it; two that clash tremble | Quilt board |
| Home, the name of the game | Its letters are piano keys, low to high: play the win melody, G B D G (M, c, h, s) | The tune heard on every win; touched, the name comes closer and each letter sounds and hops | Name colours |
| A level, before anything else | Cross exactly the four corners first | A page pinned to the wall of the house (a board with its four corners crossed), which can be looked at close | Bow tie |
| House, the frame | With the frame close, touch the heart, the star, the cup and the fish: a rising chord | The spines of the books carry those four drawings, in that order on the shelf | Flower crown |
| Home, the sleeping cat | Stroke it slowly from side to side until it purrs | Cats purr when petted in the house; here two passes make it smile and four say "Prr" | Scarf |
| House, a small cupboard on the wall between the frame and the odd fish | A lock with three wheels, 0 to 9: turn each one to how many of what is drawn over it there are in the room (four books, a cushion with a paw, two curtains) | The drawings over the wheels; the things are in sight at any hour, date and progress | Fish instead of paper in the confetti |

The writer may change a puzzle that does not work in the hand, keeping one clue each.

Changes made while building (S5), and why:
- The building is a tower that ends in the upper pane: lower down, the cat on the sill and the plant cover it. Its colours were searched so that there is one answer with or without the rule about touching.
- The frame's tune can only be played once its four drawings are there (petting a cat, the moon, the mug and the odd fish). The books grew a few units so the drawings on their spines can be read; their order by height, which is another secret, is the same.
- The name grows to twice its size on the first touch and goes back alone after 6 s: at its normal size a letter is about 17 px wide.
- The corners are recognised by what is on the board (exactly those four crosses, the last one just made by hand), not by a count from the start of the level, so somebody who slips can clear and try again. A corner crossed by a hint does not count.
- The home cat wakes when the finger goes up instead of when it comes down, so a stroke is not taken for a tap.

## Tasks
- [x] S1 What was found and what is worn: storage, a pure module with tests, a "Detalles" group in Settings that exists only once something was found.
- [x] S2 Quilt board.
- [x] S3 Accessories.
- [x] S4 Name colour, server included.
- [x] S5 The five puzzles and their clues.
- [x] S5b One more of another kind, asked by the owner (2026-12-24: varied puzzles, different things unlocked in different ways, nothing random): the cupboard with the lock. Its numbers come from the lists the room is drawn with (`LOCK` in room.js), so they cannot drift apart. It stays open afterwards.
- [x] S6 Checks: scripts/check-secretos.mjs, both themes, 5x5 to 10x10.

## Checks
TDD off. Runner: `node --test tools/*.test.mjs server.test.mjs`; browser: smoke, check-features, check-hard, check-casa, check-offline, check-secretos. RDD off.

## Route and delivery
Delegated direct, one writer in the worktree michis-casa, branch feat/secrets. One commit per task, forecast about 1000 authored lines, single merge into feat/mvp.

## Progress
- 2026-12-24: plan written.
- 2026-12-24: S1-S6 done for 1.15.0. On the final code: unit 149, check-secretos 83, smoke 28, check-features 86, check-hard 13, check-daily 11, check-casa 37, check-sounds 33, check-offline 18, all pass. A tap on a 10x10 with the quilt costs the same as without it (perf-marks, two alternated runs each, inside the noise). Not tried on a real phone.
- 2026-12-24: 1.15.0 deployed (build 0db91b6155, commit d64e9f2): /health 200, 14 served files identical to the repo, smoke 28 against production. A name colour was not set in production, so as not to leave test players there.
