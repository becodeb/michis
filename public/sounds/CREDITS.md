# Sound credits

Every source is CC0 1.0 (public domain); no attribution is required. Licences were checked on each source page on 2026-12-11.
Every shipped mp3 is cut from the original by `scripts/build-sounds.sh` (mono, 44.1 kHz, 80 kbps): trimmed, pitch-shifted by a plain sample-rate change, filtered, faded and loudness-matched.
The originals stay in `~/.cache/michis-sounds/src` (not in the repo): Freesound previews are the public CC0 preview mp3s, the Kenney packs are the OpenGameArt zips.
Nothing is synthesised: the win jingles are one recorded note re-pitched to a rising major arpeggio.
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

## Win jingles (`win/<set>.mp3`)

| Set | Recorded note | Author | Source | Notes played |
| --- | --- | --- | --- | --- |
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
| mallet | [Marimba - F#5 (VSCO 2 one-shot)](https://freesound.org/people/sgossner/sounds/373586/) | sgossner (Versilian Studios) | Freesound (CC0) | the same recorded note the win jingle "a" uses, one soft strike (0.75 s), low-pass 6 kHz |
| boom | `drop_001.ogg` | Kenney | Interface Sounds, https://opengameart.org/content/interface-sounds | slowed to rate 0.55 (a soft thud), low-pass 1.8 kHz |
