# Sound credits

Every source is CC0 1.0 (public domain); no attribution is required. Licences were checked on each source page on 2026-12-11.
Every shipped mp3 is cut from the original by `scripts/build-sounds.sh` (mono, 44.1 kHz, 80 kbps): trimmed, pitch-shifted by a plain sample-rate change, filtered, faded and loudness-matched.
The originals stay in `~/.cache/michis-sounds/src` (not in the repo): Freesound previews are the public CC0 preview mp3s, the Kenney packs are the OpenGameArt zips.
Nothing is synthesised: the win jingles are recorded notes: a real piano ("f"), or one note re-pitched to a rising major arpeggio.
Which slice of which recording was picked, and why, is in the task notes (T19): the human description of the source first, then measured pitch, tremolo rate and brightness.

## Cats (`cat/<set>-<n>.mp3`, `<set>-home`)

One clear "miau" per set, its pitch curve exaggerated by `scripts/meow.py`; the game plays it one pentatonic step higher with each cat on the board.

| Set | Source recording (Freesound, CC0) | Author | Words on the source page |
| --- | --- | --- | --- |
| e "Miau" | [beef_mow1.wav](https://freesound.org/people/nfrae/sounds/100030/) | nfrae | "cat meow" |
| f "Dibujito" | [Cartoon Cat Sound (Sped Up Dude Meowing)](https://freesound.org/people/qubodup/sounds/871570/) | qubodup | "Man made cat sound... Sped up 1.8x" |
| g "Videojuego" | [Cat Meow #3](https://freesound.org/people/huw2k8/sounds/817886/) | huw2k8 | "Cat sound I made for a videogame" |
| h "Mimoso" | [Cat Meow3.wav](https://freesound.org/people/steffcaffrey/sounds/262314/) | steffcaffrey | "Male cat meow greeting" |

Rejected by the owner: short kitten calls (round 1), trills, chirps and purrs (round 2, letters a-d).

## Crosses (`x/<set>-<n>.mp3`, `<set>-off`)

| Set | Material | Author | Source | Processing |
| --- | --- | --- | --- | --- |
| a "Madera" | `wood-small.wav` | Kenney | RPG Sound Pack, https://opengameart.org/content/rpg-sound-pack | 4 pitches (rate 0.45-0.62), low-pass 900 Hz |
| b "Lápiz" | `scratch_001-005.ogg` | Kenney | Interface Sounds, https://opengameart.org/content/interface-sounds | rate 0.75, band 200-1600 Hz |
| c "Burbuja" | `bubble.wav`, `bubble2.wav`, `bubble3.wav` | Kenney | RPG Sound Pack | first 100 ms, low-pass 1.3 kHz |
| d "Thock" | `tick_001/002/004.ogg`, `click_004.ogg` | Kenney | Interface Sounds | rate 0.25-0.35, band 90-800/1000 Hz |
| e "Almohadón" | `cloth.wav`, `cloth-heavy.wav` | Kenney | RPG Sound Pack | first 90 ms, low-pass 1.2 kHz |
| f "Marimba" | `pluck_001.ogg` | Kenney | Interface Sounds | 4 pitches (rate 0.5-0.7), low-pass 1.5 kHz |
| button, violate | `click_003.ogg`, `bong_001.ogg` | Kenney | Interface Sounds | softened (low-pass 3.5 kHz / 800 Hz) |

Kenney packs: licence page of each OpenGameArt entry says CC0; the zips carry `License.txt` (CC0 1.0).

### More cross proposals, sets g-r (T26)

Same rules as a-f (low, soft, 70-130 ms, about -25 dB on a phone speaker). All sources are CC0 1.0, checked on each Freesound page on 2026-12-12 (`creativecommons.org/publicdomain/zero`). The HQ previews are kept in `~/.cache/michis-sounds/src/xsets/<id>/`; `scripts/build-sounds.sh` cuts them.

| Set | Source recording (Freesound, CC0) | Author | Processing |
| --- | --- | --- | --- |
| g "Brocha" | [Brush 3 strokes](https://freesound.org/people/grakshay/sounds/641753/) | grakshay | the three strokes cut apart, rate 0.55-0.70, band 200-1500 Hz (two poles twice) |
| h "Tiza" | [writing - chalk - set down 01](https://freesound.org/people/Anthousai/sounds/398489/), [drawing with chalk 01](https://freesound.org/people/_sinny_/sounds/822704/) and [02](https://freesound.org/people/_sinny_/sounds/822705/) | Anthousai, _sinny_ | the tick and short chalk strokes, rate 0.65-0.9, low-pass 1.6-2.2 kHz |
| i "Gota" | [Quick Water Droplet](https://freesound.org/people/qubodup/sounds/792931/), [Fine Water Drop](https://freesound.org/people/qubodup/sounds/792927/), [Water_Drip_UI-01](https://freesound.org/people/SignatureSoundsOrg/sounds/873023/) | qubodup, SignatureSoundsOrg | first 90-140 ms, rate 0.85-1.0, low-pass 1.2-1.4 kHz |
| j "Corcho" | [Popping Cork](https://freesound.org/people/milcahrawr/sounds/622150/), [Wine cork](https://freesound.org/people/HenKonen/sounds/757257/), [Cork Pop](https://freesound.org/people/Qvantor/sounds/882264/) | milcahrawr, HenKonen, Qvantor | first 80-90 ms, rate 0.6-0.9, low-pass 1.1-1.5 kHz |
| k "Kalimba" | [Kalimba C3](https://freesound.org/people/dvdfu/sounds/536549/) | dvdfu | first 70-90 ms (muted by the fade), rate 0.6-0.95, low-pass 1.8 kHz |
| l "Tac" | [Wood block hit](https://freesound.org/people/thomasjaunism/sounds/218460/), [wood_block.ogg](https://freesound.org/people/stwime/sounds/555545/) | thomasjaunism, stwime | rate 0.5-0.75, low-pass 1.5-1.8 kHz |
| m "Clic suave" | `select_001`, `select_002`, `select_005`, `click_001` | Kenney | Interface Sounds, https://opengameart.org/content/interface-sounds; rate 0.6-0.8, low-pass 1.5-1.8 kHz |
| n "Sello" | [Stamp](https://freesound.org/people/kermite607/sounds/362622/) and [Stamp](https://freesound.org/people/kermite607/sounds/362623/), [40- sello.wav](https://freesound.org/people/mushusito/sounds/472471/) | kermite607, mushusito | rate 0.55-0.8, low-pass 1.0-1.4 kHz |
| o "Cuaderno" | [tap-6ts.wav](https://freesound.org/people/yaplasut1843/sounds/517098/), [ppk-tap-11.wav](https://freesound.org/people/OceanCookies/sounds/115496/) | yaplasut1843, OceanCookies | rate 0.55-0.95, low-pass 1.2-1.8 kHz |
| p "Fieltro" | [Rhoda Knock](https://freesound.org/people/neverheardof.me/sounds/434518/), [EP-322 Vibraphone C High mp staccato 02](https://freesound.org/people/jonwalter43/sounds/593538/) | neverheardof.me, jonwalter43 | rate 0.6-0.9, low-pass 1.0-1.5 kHz |
| q "Ping-pong" | [Ping pong ball hit](https://freesound.org/people/michorvath/sounds/269718/), [ping pong low.wav](https://freesound.org/people/goncalo95/sounds/396406/) | michorvath, goncalo95 | rate 0.45-0.9, low-pass 1.2-1.8 kHz |
| r "Cuerda" | [Ukulele un-tuning plock](https://freesound.org/people/Sadiquecat/sounds/727372/), [Ukulele plong perc](https://freesound.org/people/Sadiquecat/sounds/742997/) | Sadiquecat | rate 0.55-0.8, 120 Hz high-pass on the plock, low-pass 1.2-1.6 kHz |

## Win jingles (`win/<set>.mp3`)

| Set | Recorded note | Author | Source | Notes played |
| --- | --- | --- | --- | --- |
| f "Piano" (default) | [Upright Piano](https://github.com/sgossner/VSCO-2-CE/tree/master/Keys/Upright%20Piano), 8 notes, soft and medium | Simon Dalzell (Ivy Audio) for VSCO 2 CE (Versilian Studios) | GitHub, CC0 | G3 G4 B4 D5 G5, then G major ringing; every note its own recording |
| a "Marimba" | [Marimba - F#5 (VSCO 2 one-shot)](https://freesound.org/people/sgossner/sounds/373586/) | sgossner (Versilian Studios) | Freesound | G4 B4 D5 G5 (+G3 under the last) |
| b "Kalimba" | [G4 soft - kalimba](https://freesound.org/people/hollandm/sounds/691805/) | hollandm | Freesound | D5 G5 B5 D6 G6 |
| c "Caja de música" | [Hand Crank Music Box [G5 Note]](https://freesound.org/people/moodyfingers/sounds/732943/) | moodyfingers | Freesound | G4 B4 D5 G5 |
| d "Tambor de acero" | [F3 - steel tongue drum](https://freesound.org/people/hollandm/sounds/692829/) | hollandm | Freesound | F4 A4 C5 F5 (+F3 under the last) |
| e "Glockenspiel" | [Glock-G4.wav](https://freesound.org/people/hollandm/sounds/693357/) | hollandm | Freesound | G5 B5 D6 G6 |

The Kenney Music Jingles pack (https://opengameart.org/content/85-short-music-jingles, CC0) was measured and not used: take 07 of every family (and NES00, HIT15) is the same F-E-Eb-D descending cue, the old win sound.

## Kill-streak layers (`streak/*.mp3`)

Every cat of a level adds layers to its meow (js/streak.js); the game re-pitches them with `playbackRate`.

| File | Material | Author | Source | Processing |
| --- | --- | --- | --- | --- |
| note | Upright Piano, `Player_dyn2_rr1_028.wav` | Simon Dalzell (Ivy Audio) for VSCO 2 CE | GitHub, CC0 | G5, one soft note of the same piano as the win jingle "f" (it was a marimba until 2026-12-24) |
| boom | `drop_001.ogg` | Kenney | Interface Sounds, https://opengameart.org/content/interface-sounds | slowed to rate 0.55 (a soft thud), low-pass 1.8 kHz |

## Background music (`music/c.mp3` ... `i.mp3`)

Optional background music ("Música de fondo" in Settings, off by default). All are CC0 from OpenGameArt. Each is one seamless loop, mono, 56 kbps, levelled to -41.5 LUFS (scripts/build-sounds.sh `track`), with 0.15 s of its own continuation on each side.

| File | Title | Author | Source | Processing |
| --- | --- | --- | --- | --- |
| c | Apple Cider | Zane Little | https://opengameart.org/node/157225 (CC0) | `apple_cider.ogg`, 190 s loop made with a 4 s crossfade of its end into its start |
| d | Calm Track | pmiller | https://opengameart.org/content/calm-track (CC0) | `calm_track-loop.ogg`, trimmed to its 249.2 s loop (loops by design) |
| e | Menu music loop (tiggo) | qubodup | https://opengameart.org/node/174263 (CC0) | `menumusicloop-tiggo.ogg`, trimmed to its 51.6 s loop (loops by design) |
| f | Level music loop (tigrun) | qubodup | https://opengameart.org/node/174263 (CC0) | `levelmusicloop-tigrun.ogg`, trimmed to its 41.28 s loop (loops by design) |
| g | Catmint in C major | Kistol | https://opengameart.org/node/124160 (CC0) | `catmint_in_c_major_looped.ogg`, its 154.668 s loop (loops by design) |
| h | Bluebonnet in B major | Kistol | https://opengameart.org/node/124999 (CC0) | `bluebonnet_in_b_major_looped.ogg`, its 108.567 s loop (loops by design) |
| i | Forget Me Not in F major | Kistol | https://opengameart.org/node/124293 (CC0) | `forget_me_not_in_f_major_looped.ogg`, its 124.1 s loop (loops by design) |

Removed 2026-12-24: a and b (Cozy Puzzle by MintoDog): a steady band with 4 to 6 onsets per second and hardly any dynamics, "like a casino" (owner). The three pieces by Kistol are solo piano, about 2 onsets per second.
