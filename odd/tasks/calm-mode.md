# Calm mode ("Modo tranquilo")

## Objective
A switch in Settings that turns Michis into a game a 90-year-old can play and enjoy on their own (owner 2026-12-24: for their
grandmother). It starts with much easier levels and gets harder far more slowly, so everything is discovered along the way.

## Why
The normal campaign needs pairs of colours (T4) at level 9 and 7x7 boards at level 11, and a cat needs a double tap within 300 ms.

## Decisions
- Off by default. Its own pack (`public/levels/calm.json`, ids `t001`...) and its own cursor (`calm.next`), so switching on or off
  never touches the normal progress, the friends' ranking (the server only ever raises `levelsDone`) or `campaign.json`.
- 300 levels: 4x4 to 8x8. Every level can be solved in small visible steps; never the lookahead technique (T5). Each fifth level
  of a harder stage is a breather. After 300 the last stages repeat, turned or mirrored, so it never ends.
- One tap places a cat, another removes it. A second touch on the same cell within half a second is ignored (shaky hands).
  Crosses are drawn by the game, and go away with the cat that made them. A tap on such a cross shows which cat explains it.
- One short rule at a time in the first levels. The hint button calls for attention after a while without a move, or when a
  colour has no room left.
- Three lives (owner 2026-12-25: so she notices whether a cat is well placed). A cat off the solution shakes its head, leaves and its
  cell stays crossed; it costs one life. At zero the same level starts over with three. Only calm mode: the normal board still never
  says that a cat is wrong.
- No clock, errors, crowns or challenge link; bigger text; home without the daily challenge and friends (both are for the hard game).
- Cats and medals are earned in either mode with the same thresholds, and are kept in both.

## Constraints
UI copy in Spanish like the rest of the game; code in English; no dependencies; no build step; the normal mode must not change.

## Tasks
- [x] C1 Pack: `tools/gen-calm.mjs`, `public/levels/calm.json`, `tools/calm.test.mjs`. Route: inline (one script and its test).
- [x] C2 Client: storage, progress, route, board input, tips, hint nudge, win sheet, home, settings, styles, service worker, unit
      tests. Route: delegated direct (writer trigger: 2+ non-trivial files).
- [x] C3 Browser check `scripts/check-calm.mjs` (played as a player would), regressions of the existing checks, screenshots.
- [x] C4 Version bump, merge into `feat/mvp`, deploy.
- [x] C5 Three lives. Branch `feat/calm-lives`. Route: delegated direct (writer trigger: board, game screen, styles, checks).
- [x] C6 The strip over the board shows the colours that still miss their cat (owner 2026-12-25), in every mode: one tile per colour in
      reading order (the packs number the colours by the row of their cat, so that order would give rows away). `scripts/check-strip.mjs`.
      Route: inline.
- [x] C7 A new calm curve from level 26 on, and the normal endless one from 231 on. Branch `feat/curves`. Route: inline (generators and tests).
- [x] C8 A measure that agrees with players (2026-12-26: 240, marked hard, was easy; 241, unmarked, much harder). `tools/human.mjs` always
      takes the easiest deduction in sight and lets the worst moment weigh more than the number of steps: 240 gives 2.6, 241 gives 10.
      Marks redone for all numbered levels (campaign too); boards change from 251 on. Route: inline.
- [x] C9 Store how each level is played (time of every move, no names) and read it back as totals per level, to check C8 against real
      play. Branch `feat/plays`. Route: delegated direct (writer trigger: server, client, checks).
- [x] C10 The order of levels 21 to 1060 rethought (owner 2026-12-26: as fun and gripping as possible, always harder but mixing easy and hard).
      Every ten is a story that ends in its hard level (the one ending in 0, seen coming on the home path), every fifty a chapter with a
      very hard end and a light ten after it, no two thoughtful levels together, sizes and tricks change, no wall on an empty board, no
      board twice. Rules at the top of `tools/gen-curve.mjs`, fixed by `tools/levels.test.mjs`. Branch `feat/waves`. Route: inline.
- [x] C11 How long each kind of reasoning takes to find, against the price the model gives it (owner 2026-12-26). The server replays each
      run when it arrives (`tools/reasons.mjs`) and `GET /api/plays/reasons` gives totals per kind and per anonymous player.
      Route: delegated direct (writer trigger: model, server, client, report, checks).
- [x] C12 The reasoning measured is the one the player ended up making, read from the crosses and the cats, not the one the model would take
      (owner 2026-12-26). Moves carry every cell they change; each cross or cat is matched with the deduction that explains it best from
      what that player had already shown. Branch `feat/seen`. Route: delegated direct (writer trigger).

- [x] C13 The difficulty is the time a level really takes (owner 2026-12-27: "reorder or change the levels so that they are as hard as you
      expected, and keep analysing", from everybody's plays, not only the owner's). Expected seconds instead of a score, fitted on both
      players; hard levels ask for several knots; dearer rows; calm levels 44 to 100 always open with a cat in sight. Automatic hints in
      calm mode only (owner). Harder in general: "the levels feel easy" (owner). A phone left on is not thinking (owner). Branch `feat/real-times`. Route: delegated direct (writer trigger), numbers measured by the parent.
- [x] C14 The win sheet of a normal level says the best time anybody made on that board (owner 2026-12-27), and marks mine in colour when I
      am the first to finish it or the fastest. Anonymous: only a time and how many finished it. Only first wins without hints count, so a
      replay never takes a record; offline the sheet is as today and never waits. After C13, its own commit. Route: delegated direct.
- [x] C15 The Galaxy S20+ that one of the players uses stutters (owner 2026-12-28). Pictures are kept between launches and between board
      sizes, never drawn while the player touches or during the win. Branch `feat/s20-smooth`. Route: delegated direct (writer trigger).
- [x] C16 "I left a level half way, came back and it started from zero" (owner 2026-12-29). Closed on the win sheet, the app opened the
      same finished level from zero, and a finished level played again was never restored. Also: two open windows erased each other's save.
      Branch `fix/keep-game`. Route: direct inline (few lines in three files, already read to diagnose).
- [ ] C17 Difficulty proportional to solving time (owner 2026-12-31: "use us to experiment, any difficulty, any order, until you find out what
      it depends on"). a) the experiment: levels 121-180 and 331-390 are 60 designed levels, the same 48 boards for both players. b) read it
      with `node tools/experiment-report.mjs BASE`. c) recalibrate human.mjs and reorder what nobody played. Branch `feat/time-experiment`.
      Route: delegated direct, verified by the parent.

## Checks
TDD off (same as mvp.md). `node --test tools/*.test.mjs scripts/*.test.mjs server.test.mjs`; smoke, check-features, check-hard,
check-calm, check-offline. Delivery: one branch `feat/calm-mode`, forecast ~700 authored lines (the pack is generated).

## Progress
- 2026-12-24: C1 done (86ee52b): 300 levels, none repeated even turned, all solvable by small steps.
- 2026-12-24: C2 and C3 done by a delegated writer, reviewed by the parent (diff and screenshots). Unit 169, check-calm, smoke,
  check-features, check-hard and check-offline all pass. Cats and medals count from the larger of both modes. Never tried by a
  real person, nor on a real phone: the pace (`STAGES`) and the 25 s of the hint nudge are guesses to adjust with feedback.
- 2026-12-24: 1.16.0 deployed (build f5adbd54ea, commit 3a0e79a): /health 200, served files identical to the repo, smoke and
  check-calm green against production.
- 2026-12-24: auto-deploy (owner's request): a GitHub push webhook on `becodeb/michis` calls Coolify's manual webhook, signed with
  the secret stored in Coolify. From now on every push to `feat/mvp` goes to production; work in progress belongs on other branches.
- 2026-12-25: C5 done by a delegated writer, diff and screenshots reviewed by the parent. Unit 173, check-calm, smoke, check-features
  and check-hard pass locally. Not checked: a real phone, the sound, reduced motion.
- 2026-12-25: C6 deployed (1.18.0). C7: calm levels 1 to 26 are unchanged; then the first "only fits in this line" comes at 44 on a 5x5
  (was 61), the first pair at 126 on a 6x6 (was 271), and the last 40 need two or three pairs. One life left makes the hint button call.
- C7, normal game: by `humanEffort` (tools/solver.mjs) levels marked hard ran from 3 to 25 and ordinary ones up to 7, so they overlapped.
  Boards 61 to 230 are untouched, only their mark is worked out again (34 marked before, 15 now). From 231 on (tools/gen-curve.mjs):
  waves of ten with quick 7x7/8x8 boards, medium, two or three interesting ones and ONE hard, in a changing order; nothing over 18.
- The measure is a model: real solve times (production /api/perf) could not be read, a deny rule in the owner's settings blocks the key.
- 2026-12-26: C9 done (work-unit commit "feat(plays)"). Phones queue one anonymous record per run and send it to `POST /api/plays`; the
  best times they already had for levels 1-230 go once. `GET /api/plays/levels` gives totals per level, `node scripts/plays-report.mjs
  BASE [mode] [from] [to]` puts them beside the model. The endpoint has its own rate bucket: behind the proxy everybody shares one
  address, and a queue would have taken the quota of friends and the daily. check-offline expected level 900 to be 9x9; it is 8x8
  since 1.19.0, so the check now reads the size from the pack. Unit 196; smoke, check-calm, check-features, check-hard, check-strip,
  check-offline, check-plays and check-telemetry pass locally. Not tried: a real phone, the Docker build before deploying.
  Next: compare the real pace and waits with `tools/human.mjs` once there is data.
- 2026-12-26: C10 and C11 done. Levels 21 to 1060 have new places and mostly new boards; 1 to 20 are the same. Medians climb 1.2, 1.5,
  1.6, 1.8, 2.0, 2.0 and every ten has its hard level at the end; old boards only come at their old number or before it, so nobody
  replays one. `CURVE_POOL=file` keeps the generated boards to try another order in seconds. A run now carries its board, and `why`
  (kind of reasoning, price, wait, longest pause) is worked out by the server when it arrives: at most ~10 ms on the Pi for a 10x10.
  `plays-report.mjs` compares price and real seconds per kind and per anonymous player. Unit 216; smoke, check-calm, check-features,
  check-hard, check-strip, check-secretos, check-daily, check-offline and check-plays pass locally; the Docker image was built and
  answered. No real data yet: prices, limits of the marks and the curve itself are still a model to correct with it.
- 2026-12-26: first real reading (one player, 12 clean runs of levels 30 to 40): one block takes about half of each level; simple steps
  that were the only way on cost 17 to 70 s, as much as sets of two or three; too few runs to change prices. C12 done after it: drags,
  undos and hints carry their cells, and the server reads the deductions the player made from crosses and cats (`why` v2, older runs are
  read again up to their first drag). A cat with no crosses before it still gets the least reasoning that explains it. Unit 223; smoke,
  check-calm, check-features, check-hard, check-strip, check-daily, check-offline and check-plays pass locally; Docker image built and
  answering; worst run 13 ms on the Pi.
- 2026-12-27: C13 done. The plays of two people (253 level times) showed that levels marked hard were no slower: the score let one dear
  step decide. `humanEffort().score` is now the expected seconds of a typical run (size, hardest step, the rest), hard from 210, very hard
  from 320, with three knots at least; two quick levels per ten instead of three or more. Mean expected seconds went from 84, 106, 111,
  115, 117, 119 to 116, 133, 143, 152, 158, 163 (levels 21-60, -150, -300, -500, -750, -1050). Waits count up to 120 s and old times over
  600 s are left out: some were a phone left on. Without them the higher price of rows stands on few levels. Calm: seven boards replaced
  (44 47 51 81 82 96 97), the hint comes up by itself after 45 s without a change or after two losses in a row, not counted as asked for.
  Unit 233; smoke, check-calm, check-features, check-hard, check-strip, check-secretos, check-daily, check-offline and check-plays pass
  locally. The error for one level is still about x1.6 either way: `node tools/fit-time.mjs BASE` repeats the fit as plays arrive.
- 2026-12-27: C13 deployed (1.23.0, b4284d0): served packs identical to the repo; smoke, check-hard and check-calm pass in production.
- 2026-12-27: C14 done. `GET /api/plays/best` answers how many others finished a board and the fastest first win without hints; the sheet
  shows "first", "fastest" or the time to beat, or nothing without an answer. Unit 243; check-plays, check-offline, check-daily, smoke,
  check-features, check-hard, check-strip and check-calm pass locally. Known limits: two phones count as two people; a run cleared with
  Borrar, left and opened again only counts the time since the clearing; the sheet with every optional line at once was not looked at.
- 2026-12-27: 1.24.0 and 1.25.0 deployed. The owner did not want the "first to finish" line, so with nobody else the sheet is as before.
  `GET /api/perf/phones?days=7&version=` is public (owner agreed): totals per phone model, no ids. First reading, 475 reports: levels open
  in 30 to 60 ms (median), a mark shows in 14 to 48 ms, wins run at 60 fps. The one weak spot is a Galaxy S20+: single frames up to 1.8 s
  while bitmaps.js decodes the cats in 1.6.0, 0.8 s in 1.16.0, 0.16 to 0.29 s from 1.19.0 on. Nothing changed for it yet.
- 2026-12-28: C15. Reports of that phone (1.16.0 to 1.22.0) blame two scripts for the long frames: bitmaps.js drawing SVG pictures and
  audio.js reading every sample. The pictures lived only in memory, so each launch and each change of board size drew 32 to 42 again.
  Now `pic-store.js` keeps them in IndexedDB by content. `scripts/perf-sizes.mjs` (CPU x6, 8 levels): 232 pictures drawn before and 96 now
  on the first load, 238 before and 0 now on the second. The long tasks did NOT go down in total (13, 1701 ms before; 11, 1635 ms now on
  the second load, inside the noise): what is left is one task when a level opens, about 150 to 210 ms at x6. `scripts/check-pics.mjs` is
  new. Unit 249; check-daily, smoke, check-calm, check-features, check-hard, check-strip, check-secretos and check-plays pass locally.
  Not verified: the phone itself. Its delay from a tap to the screen (57 ms median, 29 on an S25) has no explanation yet and may not
  change; compare `GET /api/perf/phones?version=1.26.0` with 1.22.0.
- 2026-12-29: C16. All three reproduced first with `scripts/check-resume.mjs` (6 of 7 failing), then fixed. Which one hit the owner is an
  inference: the public totals of level 89 show one player with two wins and one run left half way, which fits the first two. Unit 249;
  check-resume, check-daily, smoke, check-calm, check-features, check-hard, check-strip, check-secretos, check-plays and check-offline pass.
- 2026-12-31: C17a. Before it, 97 clean levels of the 1.23.0 curve: the order agrees with the times only fairly (rank 0.62 and 0.48), the
  11 marked levels all came in under the estimate and "very hard" was no slower than "hard". The best refit caps the dearest step at 3 and
  halves the weight of the rest, for a small gain (0.387 against 0.397 in log), so played boards cannot tell the features apart.
  Design: 3 sizes x 4 bands of the dearest step x 2 of the rest x 2 of alternatives, plus 12 boards that come back turned at least 25 levels
  later (how much is chance). No marks on them. Limit: few boards with a very dear step exist, so there the alternatives barely differ.
  Unit 261; check-daily, smoke, check-hard, check-features and check-offline pass.
