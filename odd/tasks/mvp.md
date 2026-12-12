# Michis — MVP

## Objective
An installable mobile web game (PWA) of the "one cat per row, column and color region" logic
genre, with original name, art, levels and look. Satisfying feel (animations, sound, haptics),
progression, and asynchronous competition with friends. Deployed at https://michis.becode.com.ar.

## Problem / why
The owner plays a commercial game of this genre (Meowdoku) and wants his own version for his phone:
same core feel, nicer, no ads, no useless buttons, no lives, and a way to compete with friends.

## Constraints
- Original game: own name ("Michis"), own SVG art, own generated levels. Do NOT copy the
  commercial game's name, characters, art, sounds, levels or layout.
- Mechanics of the genre are fine: N×N board, N colored regions, exactly one cat per row,
  per column and per region; no two cats touch (including diagonally). Every level has exactly
  one solution.
- No lives, no "wrong move" penalty, no checking moves against the solution. Rule violations
  (two cats in a row/column/region, or touching) are shown softly so the player understands why.
- Minimal UI: back, undo, hint, settings. No other chrome.
- UI copy in Spanish (neutral, short). Code, comments, identifiers in English.
- No-build vanilla ES modules frontend; tiny Node server with zero npm dependencies.
- Must run well on a mid-range Android phone; touch-first; works offline after first load.

## Architecture
- `tools/gen-levels.mjs` + `tools/solver.mjs`: offline generator and logical solver.
  Output: `public/levels/campaign.json`, `public/levels/daily.json`.
- `public/`: `index.html`, `styles.css`, `js/*.js`, `sw.js`, `manifest.webmanifest`, `icons/`.
- `server.js`: static files + JSON API, data in `$DATA_DIR/db.json` (default `./data`).
- `Dockerfile` (node:22-alpine), port 3000, `GET /health`, volume `/data`.

### Level format (contract between generator and client)
```json
{ "version": 1, "levels": [
  { "id": "c001", "n": 5, "regions": "aabbbaacbb...", "solution": [0,2,4,1,3], "difficulty": 1.4 }
]}
```
- `regions`: string of length n*n, row-major, letters `a`.. (one letter per region, n regions).
- `solution[r]` = column of the cat in row r.
- `difficulty`: float from the solver grade (higher = harder). Campaign sorted by chapter then difficulty.
- `daily.json`: same shape, ~400 levels (n 7–9, medium/hard). Daily index =
  days since 2026-12-01 (UTC-3 local date) modulo length.

### Campaign layout
10 chapters × 20 levels = 200 levels: ch1 5×5, ch2 6×6, ch3 6×6 harder, ch4 7×7, ch5 7×7 harder,
ch6 8×8, ch7 8×8 harder, ch8 9×9, ch9 9×9 harder, ch10 10×10. Difficulty rises within a chapter.

### API contract (server)
All JSON. Auth = `token` (random 24 bytes hex) kept in localStorage; never exposed in GET responses.
- `POST /api/players` `{name}` → `{id, token, name}` (name 1–16 chars, trimmed).
- `PATCH /api/players/me` `{token, name?, levelsDone?, catSkin?}` → `{ok}` (levelsDone only increases).
- `POST /api/daily` `{token, date:"YYYY-MM-DD", ms, hints}` → `{ok, best}` (keeps best ms per date).
- `POST /api/groups` `{token, name}` → `{code}` (6 chars, no ambiguous letters); creator joins.
- `POST /api/groups/:code/join` `{token}` → `{ok, group}`.
- `POST /api/groups/:code/leave` `{token}` → `{ok}`.
- `GET /api/groups/:code?date=YYYY-MM-DD` → `{code, name, members:[{id, name, catSkin, levelsDone, streak, daily:{ms,hints}|null}]}`.
- `GET /api/players/me/groups?token=` → `{groups:[{code,name,members:count}]}`.
- Challenge links need no server: `/?reto=<levelId>&t=<ms>&de=<name>`.
- Basic limits: body ≤ 4 KB, ≤ 30 groups per player, ≤ 50 members per group, simple per-IP rate limit.

## Tasks
- [x] T01 Generator + logical solver + graded level packs (`tools/`, `public/levels/`), with node tests.
- [x] T02 Game client: board, interactions, art, animations, sound, haptics, progression, daily,
      friends screens, challenge links, PWA (manifest, SW, icons).
- [x] T03 Server API + persistence + Dockerfile + node tests.
- [x] T04 Integration pass: run locally, headless screenshots at phone size, fix visual/feel issues.
- [x] T05 Deploy: GitHub repo `becodeb/michis`, Coolify app, domain michis.becode.com.ar, volume /data.
- [x] T06 Visual redesign after owner feedback (2026-12-05): light theme, flat soft tiles with gaps (replaces the quilt/seam concept), white brush X that draws lifted with a shadow and settles with a wooden tock, face-only cats with idle/pop animations.
- [x] T07 New controls (owner request 2026-12-05): tap = X / remove X / remove cat, double tap = cat (one undo step), axis-locked drag painting from an empty cell. 338d380.
- [x] T08 Cache-busting: Cloudflare served stale JS to real browsers even after purge-by-URL. Server computes BUILD (hash of public/), serves `/v/<BUILD>/...` immutable, templates index.html and sw.js. 2c22c45.
- [x] T09 Dark mode (owner request 2026-12-05): system-following theme + Automático/Claro/Oscuro setting.
- [x] T10 Real recorded sounds (owner: synth sounds feel robotic): CC0 samples (Kenney etc.), real cat chirps, credits file.
- [x] T11 Short campaign (60: 4/6/10/15/25 of 5..9) + 2000-level endless pack (9×9/10×10), skins unlocked at level milestones (4,10,20,35,60,100,150,250,400,600), progress migration, server levelsDone cap raised. T11a packs (generator writer), T11b client after T10. Owner 2026-12-05: campaign and endless are ONE continuous numbered sequence behind a single "Jugar" button (nobody uses a level selector); motivation hooks: big level number, day streak, milestone celebrations, next-skin progress bar, distance to friends.
- [x] T12 Cat style options: preview page /gatos.html with 6 original styles (A current, B flat, C soft volume, D colour line, E mochi, F sticker); owner picks one, then port it into art.js.
- [x] T12c Refine sticker cats (owner 2026-12-06: cheek tufts read as a glitch; wants a more stylized, attractive look): 3 variants on /gatos.html (Geométrico, Ilustrado, Minimal) with clean silhouettes; owner picks, then port to art.js.
- [x] T12d Port the owner's pick (2 · Ilustrado, 2026-12-07) into art.js; gallery shows final art only; new icon; home nap cat fits its tile.
- [x] T13 More meow variants (owner 2026-12-07): 11 kitten meows (no repeat within last 3), happy win meow over the jingle, soft mrrp on the home cat tap. CC0 source sliced and loudness-matched.
- [x] T14 Friends instead of groups (owner 2026-12-07: groups feel clunky). Each player has their own friend list and sees only their friends. Add by invite link (`/?amigo=<invite>`, per-player invite code, mutual and instant on open); remove with a long press. One list sorted by level (me included), with cat, name, level, streak and today's daily time. Home nudge comes from friends ("Te faltan N para pasar a X") and celebrates passing. Existing group co-members become mutual friends; groups leave the UI. Challenge links stay as they are. Route: delegated direct (server + client, 2+ non-trivial files).
- [x] T15 Install helper (owner 2026-12-07: everyone should play installed, not in the browser; make it nice). In the browser only (never when standalone): a home install button + a friendly sheet with a cat. Chrome/Android/desktop: native prompt via beforeinstallprompt. iOS Safari: illustrated steps (Share -> Agregar a inicio). In-app browsers (WhatsApp/Instagram/etc.): tell to open in Chrome/Safari with copy-link. Auto-opens once after the first solved level and then at most every 3 days until installed. Route: delegated direct.
- [x] T16 Teaching hints (owner 2026-12-08: a hint must show what you should have seen, e.g. "only one cell left in this column", "these two columns only hold these two colours, so cross the rest", without walls of text). Hint = the next logical deduction from the player's current board: mistakes first, then T1..T5 in increasing difficulty. Shown visually: dim the rest, outline the evidence (row/column/region), ghost X or ghost cat on the target cells, one short sentence. The player makes the move; "Hacerlo" applies it. Route: delegated direct.
- [x] T17 Keep playing when the VPS is down (owner 2026-12-10). Cause found: the service worker only falls back to the cached shell on a network error, but with the VPS down Cloudflare answers 502/52x, so the installed app shows that error page. Navigations must fall back on any non-ok response and on a slow one; the cached shell must always match its cached files; API 5xx counts as offline; times recorded offline must reach the server later. Route: inline in an isolated worktree (sw.js, small api.js change, one check script).
- [x] T18 Easy cat switching (owner 2026-12-10: "you unlock a cat and cannot tell where it went"). The only picker is buried in Settings and the collection is not tappable. Win sheet unlock card gets "Usar"; the collection becomes the picker (tap = use, ring + "En uso", "Nuevo" badge for unseen); the home cat opens it, with a visible affordance and a dot when there is an unseen cat; the Settings picker goes away. Route: delegated direct.
- [x] T19 Better sounds + audition page (owner 2026-12-11: the meows sound as if the cat were being hit; the X's are high-pitched and tiring). T13 picked the shortest, brightest kitten takes, which are distress calls. Replace now with gentle trills/soft meows and low, quiet, varied X sounds (calmer drag ladder), and publish /sonidos.html with several sets per sound; a set can be tried in the real game on that device. Owner added the same day: the win jingle sounds like losing, so it also gets replaced (rising, major, resolved) and its own proposals. Owner picks. Route: delegated direct. Evidence: 2e99a39..f1b3403; deployed as build f744b77d57 with Prrt, Madera and Marimba as defaults, levelled as a phone speaker plays them; check-sounds, smoke, check-features, check-offline and 47 unit tests pass. Nobody has listened to them yet: owner's letters pending.
- [x] T20 Cartoon meow (owner 2026-12-11: every cat sound is terrible; wants an exaggerated, classic, cute game "miau", the same one at changing pitch; and no meow on top of the win jingle). Four new sets e-h, one textbook meow each, with an exaggerated pitch curve; the game climbs a major pentatonic as cats are placed; win plays only the jingle. Route: inline (mechanical edits across known files; the tuning context was already loaded). Evidence: eb5d76b, live as build 5b748173ad; smoke and check-sounds pass on production (the first check-sounds run right after the deploy failed, the next two passed). Owner picked G (Videojuego), now the default.
- [x] T21 Kill-streak cats (owner 2026-12-11: "higher the more you place, more epic, like Valorant, each kill of the round more epic until the ace"). Each cat of a level escalates in pitch, musical layers, reverb, vibration and a visual burst; the cat that solves the board is the "ace" and flows into the win jingle (no meow on the jingle itself). Conflicting cats do not escalate. Route: delegated direct (writer trigger: audio, board, fx, css, page, checks). Done 2026-12-11: js/streak.js (maths, tools/streak.test.mjs), audio layers (mallet/boom/reverb/ace), ring/sparkles/punch/glow, haptics; checks in scripts/check-sounds.mjs; peaks n=6: 0.251 0.295 0.324 0.400 0.526 ace 0.859.
- [x] T22 Crosses that invite the next cross without tiring (owner 2026-12-11: "que te den ganas de poner la próxima cruz ya"). A hanging low phrase (pentatonic wave, max +5 semitones, restarts after 1.5 s), a small mallet-dyad release plus a light opacity sheen when a cross leaves a row/column/region with one open cell (once per line per level, at most one per 400 ms, never from the cat), and a fatigue guard (fast runs sink to -8 dB). Pure maths in js/crosses.js (tools/crosses.test.mjs); route: delegated direct. Done 2026-12-11.
- [x] T23 Performance: cached start instant, cheaper crosses and drags. Navigations to `/` come from the SW cache; `GET /api/build` + js/update.js swap builds once at a safe moment (sessionStorage guard); modulepreload/preload (tools/preload.test.mjs); sounds, reverb and SW deferred to idle/first pointerdown; X marks animate transform/opacity only; `contain: layout style` on cells; one reflow in sheen. Measured (2 runs, software raster): drag task time ~1490 ms -> ~903 ms (-39%), warm start ~1000 ms -> ~590 ms (-41%). Checked by scripts/check-update.mjs; route: delegated direct. Done 2026-12-11 (494e770).
- [x] T24 A wrongly placed cat reacts: it shakes its head and looks worried, partners shiver, the cells that explain the clash (row/column stretch, region, or both touching cells) flash red (opacity only, 600 ms), a stronger outline plus tint stays, a two-note mallet "oh-oh" (-5/-9 semitones, 110 ms apart, each with a soft octave so a phone speaker plays it) replaces the boop, vibration [25, 50, 25]. Undo does not trigger it; reduced motion keeps colour and sound. Pure logic `clashCells` in rules.js (tools/clash.test.mjs); checked in scripts/check-sounds.mjs; route: delegated direct. Done 2026-12-11.
- [x] T25 Winning dropped the frame rate (owner 2026-12-11: "cuando ganás re bajan los fps"). Profiled at 390x844 DPR 2, CPU 4x, software raster (this Pi has no GPU: `--use-gl=angle` is llvmpipe, so a "GPU" run is software GL and worse): every particle, ring and region glow was its own animated DOM node (~100 at once, many with `<svg><use>`), so each frame recalculated style for ~100 elements (style 920 ms of 3 s) and layerized ~100 layers; the 60-particle burst alone was a 70 ms task. Now one canvas + one rAF loop draws dust, confetti, paws, hearts, rings and the lit regions (fx.js: `lightCells`/`fadeLights`, region paths built once), the ring's blurred box-shadow is a faint wide stroke, the ace glow is one transform/opacity element, the cat hop forces a reflow only when it restarts, and the canvas drops to 1x and 30 fps (with 30% fewer particles) once it sees three slow frames. Interleaved before/after, 5 runs each, 2 s after the winning tap, level 400 (10x10): frames p50 16.7-33.3 -> 16.7, p95 67-117 -> 33-50 ms, max 133-250 -> 50-83 ms, frames over 50 ms 5-11 -> 0-2, long tasks 6-9 -> 1-4 (idle page at 4x: p95 16.8). Not met: p95 stays at 33 ms (one dropped frame in ~15 around the peak) and one run peaked at 83 ms; a Minecraft java process was using 100-180% CPU during the runs. Tool: scripts/perf-win.mjs. Route: delegated direct. Done 2026-12-11.
- [x] T26 More cross sounds, all side by side (owner 2026-12-12: the cross sounds still do not convince; give more options or put them all together). Twelve new cross sets g-r (Brocha, Tiza, Gota, Corcho, Kalimba, Tac, Clic suave, Sello, Cuaderno, Fieltro, Ping-pong, Cuerda): CC0 Freesound recordings plus Kenney, cut by scripts/build-sounds.sh (only the new lines were run, no existing mp3 changed; +107 KB), 78-143 ms, levelled to -25 dB on a phone speaker, author and URL of each source in public/sounds/CREDITS.md. /sonidos.html shows all 18 cross sets in a two-column grid (letter, name, one-line note, play, drag strip, "Probar en el juego") under a sticky "Con melodía / Sin melodía" switch that applies to every card; it is saved with the pick as `xMelody: false` in the `michis.sounds` choice (absent = with melody), the summary says "cruces K sin melodía", and audio.js honours it (`advance(state, now, melody)`: same note +/-0.25 semitone, runs still sink, release kept). Not listened to by anyone: the sets were chosen from source descriptions, measurements and spectrograms. Checked by scripts/check-sounds.mjs (113 files 200 + decode, grid of 18, switch, saved choice, game after reload) and tools/crosses.test.mjs; route: delegated direct. Done 2026-12-12.
- [x] T27 Lighter board: frame rate no longer falls as crosses pile up (owner 2026-12-12: "cada vez menos fps, cuantas más cruces voy poniendo peor"). A settled X is now ONE element (`i.st.sx.vN`, class-based picture shared as a stylesheet rule, no transform, opacity, filter or children; was 6 nodes: root, shadow, 4 strokes); the drawing-in animation is kept for new crosses and swapped to the settled element at animationend (600 ms fallback); remove, undo, hint ghost and shake still work. Cats, `.clash`, `.hx` and the sheen carry no persistent transform/opacity/filter/will-change (sheen is now temporary opacity-only films). Per-tap work no longer scales with the board: cached violations by version, diff-based `refresh()` over a dirty set, cached board rect, no forced layout. game.js saves with a 400 ms debounce flushed on pagehide, visibilitychange, hint and destroy; the timer ticks only when shown and aligned to the displayed second; idle life and fx colour polling sleep when hidden. New public/js/perf.js: light mode (long-animation-frame observer, 4 long frames within 10 s of a mark; fallback timing one frame in three) drops sparkles, rings, board punch, sheen and reverb for the session, keeps X/cat animations and sounds, honours prefers-reduced-motion. Numbers at CPU 4x (same scripts, 2 runs): leak.mjs per-tap median at 0 X 131 -> 115/117 ms (about -11 to -20% depending on run; the -40% target is NOT met, the rest is CSS animation machinery per tap), at 60-80 X 162-172 -> 93-100 ms (no longer grows with marks: 80 X is below 0 X), frame p95 17, max 17-33; per-tap without a recorder loop 115 -> 85 ms (-26%); nodes at 80 X 722 -> 340; idle tasks per 1.5 s 75-100 -> 45-65. perf.mjs drag mean task RATE=4 636 -> 417/422 ms (-34%), RATE=6 887 -> 629/738 ms (-17 to -29%, 30% target met only in one run). perf-win not worse (task 1.5-2.2 s vs 1.6-1.8 s, max 50-66 ms; one noisy run). Light mode was not triggered on this Pi at 4x and never run on a weak real device. Settled X compared against the old layered cross at DPR 2 and 3, light and dark: mean diff 1.4-1.6/255, 1.4-1.7% of samples off by >24 (anti-aliasing on stroke edges; not pixel-identical). Added scripts/perf-marks.mjs, scripts/check-cross-look.mjs, scripts/shot-marks.mjs, smoke checks (settled X is one element; nothing animates once settled) and a `.sh` film check in check-sounds. check-features lost its race with the fading sheet scrim (first taps after the challenge sheet closed hit `.sheet-back`; 1/40 before, 8/40 after) so it now waits for the sheet to detach. Route: delegated direct. Done 2026-12-12.
- [x] T28 Field telemetry from real phones (owner 2026-12-12: the S20+ friend stutters, "al ganar se nota mucho; toco y suena pero tarda en ponerse el gatito"; this Pi has no GPU and cannot reproduce it): public/js/telemetry.js (precached, preloaded) aggregates per level in memory and sends one anonymous report per level plus one per hide (sendBeacon, fetch keepalive fallback, under 16 KB): device (UA, userAgentData with model/platformVersion, DPR, screen/viewport, cores, memory, standalone, reduced motion, build, build time, version, light mode and when), tap->visible for X, X drag and cat (rAF + rAF), level open, the 3 s of frames after the win (n, p50, p95, max, >50 ms) and the win sheet time, event timing >=16 ms (input delay/handler/presentation), long-animation-frame top 10 with the 3 heaviest script attributions; rAF only for the 3 s after a win and (without LoAF) 1 s after a cat tap. Off under `navigator.webdriver` unless `localStorage['michis.perf.force']`. Server: POST /api/perf (<=20 KB, validated, 30 per 10 min per IP from cf-connecting-ip, appended to $DATA_DIR/perf.jsonl, rotated to perf.1.jsonl at 2 MB, adds server time and cf-ipcountry); GET /api/perf and /api/perf/summary need header `x-perf-key` = env PERF_KEY (404 when unset); scripts/perf-report.mjs prints the summary. Settings sheet: "Diagnóstico / Copiar diagnóstico" (clipboard JSON of the last report, "Copiado" 2 s) and a muted "Versión X.Y.Z · dd/mm hh:mm" line (package.json version + newest file mtime of PUBLIC_DIR as deploy time, Argentina UTC-3, templated as %VERSION% / %BUILD_TIME% metas); scripts/bump-version.mjs [patch|minor|major]; starts at 1.0.0. Checked by server.test.mjs (validation, 20 KB limit, rotation, key protection, summary, rate limit, build time/version), scripts/check-telemetry.mjs, smoke (version line). Cost: perf-win/perf-marks with and without TELE=1 are inside run-to-run noise (3 s task 1.47-2.5 s in both, a Minecraft process on the Pi). Not verified: never run on a real phone; PERF_KEY is not set in Coolify yet (owner does it); reports behind Cloudflare rely on cf-connecting-ip. Route: delegated direct. Done 2026-12-12.

## Routes (delegation evidence)
- T01, T02, T03: delegated direct (each writes 2+ non-trivial files), run in parallel on disjoint paths.
- T04: parent inline review + delegated fixes. T05: parent inline (API calls).

## Checks
- TDD: off (no project config, no user choice). Runner: `node --test`.
- T01: `node --test tools/*.test.mjs` green (Node 24 rejects a bare dir); every shipped level verified unique by the solver.
- T02: headless Chromium at 390×844 phone viewport: menu, board, win screen render; no console errors.
- T03: `node --test server.test.mjs` green.
- Delivery: feature branch `feat/mvp`; deploy follows that branch.

## Acceptance
- Installs on Android from Chrome ("Agregar a pantalla principal"), opens fullscreen, works offline.
- Tap cycles empty → X → cat → empty; drag paints/erases X's; undo; no lives.
- Solving shows a satisfying win sequence; progress persists; chapters unlock cat skins.
- Daily puzzle identical for everyone; friends group shows levels done and today's daily time.

## Progress
- 2026-12-05: project created, plan written.

- T03 done: f595e94, `node --test server.test.mjs` 14/14 (writer + parent re-run).
- T01 done: e5e5233, 200 campaign + 400 daily levels, all unique and logically solvable; `node --test tools/*.test.mjs` 8/8 (parent re-run). Generation ~4 min on the Pi.
- T02 done: 2adecd4..4430e6f; smoke 13/13 + check-features green (parent re-ran smoke).
- T04 done: 1e35b74 one distinct vivid fabric per region, solid seams, bigger cats. Screenshots reviewed by parent.
- T05 blocked: creating the public GitHub repo becodeb/michis was denied by the permission classifier; waiting for the owner's decision. Local server on the Pi LAN :3000 meanwhile.
- T05 done 2026-12-05: owner chose a public repo. becodeb/michis created and pushed; Coolify app `wb32htcwswsuldb7k4xuxojw` (Becode/production, branch feat/mvp, no auto-deploy: `POST /deploy?uuid=...&force=true`), persistent volume at /data. Production smoke 13/13 green.
- T06 done: 2416fa3 (writer) + parent fixes: chunkier X, SW precache with `?v=VERSION` because Cloudflare caches js/css for 4 h (sw v3). Deployed; production smoke 13/13.
- 2026-12-05: kept our own SVG cats after comparing with Fluent Emoji 3D (MIT) — owner delegated the choice. Icon, splash and theme colours moved to the light theme (sw v4); Chrome installability check on production: no errors besides the test's incognito mode. Cloudflare cache purged for icons and assets.
- T07+T08 deployed: a real browser on production loads the current board.js (md5 match through `/v/<BUILD>/`), double tap places a cat, production smoke all green.
- T09 done: be18349 (writer); dark screenshots reviewed by parent. theme.js precache handed to the T10 writer (owns sw.js).
- T10 done: 009cd0f, 8 CC0 samples (Kenney Interface Sounds via Calinou mirror, Kenney pizzicato jingle, 3 CC0 meows from OpenGameArt), credits in public/sounds/CREDITS.md. T09+T10 deployed; prod smoke green, dark theme and 8/8 samples decoded in a real browser. Sound choices unheard: owner to judge.
- T11a done: 26472a6, 60 campaign + 1000 endless (PC unreachable, generated on the Pi; `--endless 2000` later). T11b (client) in progress.
- T12: preview page cacb97d. Published via a temporary branch `preview/gatos` (= deployed feat/mvp + the preview commit) because feat/mvp already holds the new level packs the old client can't use. Coolify switched back to `feat/mvp` on the T11b deploy; preview branch deleted.
- T11b done: 069d385, 370f5d3, dc43b45 + server streak commit. One endless numbered sequence (60 campaign + 1000 endless, laps apply board symmetries), chapters screen removed, day streak, milestone skins, medals, friends nudge. Deployed; prod smoke green.
- T12 done: owner picked F (sticker) and asked to remove the generic look; 1374b54 per-skin silhouettes and personalities, irregular markings, no blush/sparkle eyes, tilted die-cut sticker; new icon. Deployed, prod smoke green, gallery at /gatos.html.
- T12c: b7b216f gallery with 3 refined variants (1 Geométrico, 2 Ilustrado, 3 Minimal), deployed at /gatos.html; parent pick: 2. Waiting for the owner's choice before porting to art.js.
- T12d done: 181856e + 95e32b0 (writer); parent reviewed 10×10 board and home light/dark.
- T13 done: 3e17f05, 13 new takes sliced from freesound 476918 (Luke100000, CC0); picks by measurement only, owner to judge by ear.
- T12d+T13 deployed 2026-12-07: prod smoke green; real browser loads current art.js/audio.js (md5 match), 18/18 samples decoded. Cloudflare purged for icons, manifest, gatos.html, cat-styles.js. Scratch work now lives in ~/.cache/michis-work (/tmp is a 4 GB RAM tmpfs that filled up).
- T14 done: 5976b2e (server, 20/20 tests) + 0cdd4c2 (client); parent re-ran server tests and reviewed friends list and home nudge screenshots.
- 2026-12-07 owner tweaks, ba4850e: board cats inset 10% so the tile colour shows; double tap on a cat removes it (the old code restored it on purpose). New smoke check; deployed, prod smoke green.
- 2026-12-07 back navigation (owner: phone back went to the previous level): nav.js keeps a depth in history.state; next level replaces the entry; in-app back uses history.back. New check-features checks.
- T15 done: a478786 (writer), checks green; parent reviewed home pill, Android-prompt and iOS sheets. Not tried on a real device yet. check-features flaked once at 'challenge win sheet says who won' (passed on rerun).
- T16 done: 9b60df5 engine, faafb00 + aaf523a UI (writer resumed after a Pi restart); parent shortened the T3/T4 copy (the ghost X's show the consequence) and labelled the mistake button "Sacarlo". 26/26 unit tests; the fallback reveal never fires on the 1460 shipped levels.
- T17 done: the installed app opens and plays with the server down (502 page, no answer, refused), checked by scripts/check-offline.mjs; it failed with "Bad gateway" before the fix. Offline levels and daily times reach the server on the next sync.
- T18 done: e954e27 (writer) + parent polish (smaller dot, previous cat stops smiling); parent reviewed home, collection and win sheet screenshots. check-features covers it.

## Next step
Owner plays on the phone and reports feel issues (animations, sound, haptics untested on a real device). No manual cache bump anymore (BUILD is automatic).
