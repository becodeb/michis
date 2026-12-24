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

## Secrets
| Where | Puzzle | Clue | Look |
| --- | --- | --- | --- |
| House, window at night | The building across the street is a 4x4 board: light one window per row, column and colour | It is the game's own rule; the facade has four colours | Quilt board |
| Home, the name of the game | Its letters are piano keys: play the win melody | The tune heard on every win | Name colours |
| A level, before anything else | Cross exactly the four corners first | A small drawing in the house (four corners crossed) | Bow tie |
| House, the frame | The drawings found are touched in the order of a tune or a story told in the room | The book spines | Flower crown |
| Home, the sleeping cat | Stroke it slowly from side to side until it purrs | It purrs in the house too | Scarf |

The writer may change a puzzle that does not work in the hand, keeping one clue each.

## Tasks
- [x] S1 What was found and what is worn: storage, a pure module with tests, a "Detalles" group in Settings that exists only once something was found.
- [x] S2 Quilt board.
- [x] S3 Accessories.
- [ ] S4 Name colour, server included.
- [ ] S5 The five puzzles and their clues.
- [ ] S6 Checks: scripts/check-secretos.mjs, both themes, 5x5 to 10x10.

## Checks
TDD off. Runner: `node --test tools/*.test.mjs server.test.mjs`; browser: smoke, check-features, check-hard, check-casa, check-offline, check-secretos. RDD off.

## Route and delivery
Delegated direct, one writer in the worktree michis-casa, branch feat/secrets. One commit per task, forecast about 1000 authored lines, single merge into feat/mvp.

## Progress
- 2026-12-24: plan written.
