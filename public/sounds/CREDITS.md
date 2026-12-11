# Sound credits

Every source is CC0 1.0 (public domain); no attribution is required. Licences were checked on each source page on 2026-12-11.
Every shipped mp3 is cut from the original by `scripts/build-sounds.sh` (mono, 44.1 kHz, 80 kbps): trimmed, pitch-shifted by a plain sample-rate change, filtered, faded and loudness-matched.
The originals stay in `~/.cache/michis-sounds/src` (not in the repo): Freesound previews are the public CC0 preview mp3s, the Kenney packs are the OpenGameArt zips.
Nothing is synthesised: the win jingles are one recorded note re-pitched to a rising major arpeggio.
Which slice of which recording was picked, and why, is in the task notes (T19): the human description of the source first, then measured pitch, tremolo rate and brightness.

## Cats (`cat/<set>-<n>.mp3`, `<set>-win`, `<set>-home`)

| Set | Source recording (Freesound, CC0) | Author | Words on the source page | Slices (source seconds) |
| --- | --- | --- | --- | --- |
| a "Prrt" | [Cat trilling](https://freesound.org/people/jsbarrett/sounds/200336/) | jsbarrett | "cat, kitten, kitty, trill" | 3.75, 7.79, 9.91, 6.31; win = 7.79 |
| a "Prrt" | [Cat trills shortly (calm/quiet)](https://freesound.org/people/CatPhony/sounds/850104/) | CatPhony | "calm, quiet, trill"; "Cat trills shortly in a quiet or calm voice" | 0.18; home = 0.18 |
| a "Prrt" | [Chatter and Trill](https://freesound.org/people/CatPhony/sounds/850103/) | CatPhony | "chatter, trill" | 0.48 |
| b "Gorjeo" | [catpurrchirp.m4a](https://freesound.org/people/dreamstobecome/sounds/535318/) | dreamstobecome | "gentle purring as well as a few happy chirps while sitting on someone's lap" | 3.69, 12.98, 6.55; win = 3.69 |
| b "Gorjeo" | [Cat Chirping](https://freesound.org/people/yahsay/sounds/842520/) | yahsay | "A quiet chirping noise from a cat" | 0.31; home = 0.31 |
| c "Hola" | [Cat_Say_Hello_and_Moan...](https://freesound.org/people/TSP-Talk/sounds/808411/) | TSP-Talk | "greeting, hello... a soft meow" | 6.67, 21.62, 2.11, 3.58, 23.13; win = 6.67 |
| c "Hola" | [Pearl mmrrovvv sound](https://freesound.org/people/Sadiquecat/sounds/844502/) | Sadiquecat | "greeting / acknowledge my existence... 'I'm here' type sound" | 0.04; home = 0.04 |
| d "Ronroneo" | [Cat Getting Back Scratches - Purring with Vocal Trills and Tremolo](https://freesound.org/people/Valerie-Vivegnis/sounds/865419/) | Valerie-Vivegnis | "purring, trills, cozy, happy, sweet" | 1.27, 2.42, 3.95, 19.29, 20.92; win = 2.42; home = 1.27 |

Rejected on purpose: the kitten recording of the first round (a kitten calling, short and bright), and the MBPL "Cat trill 1-6" files (a 130 Hz rumble under a 1.2 kHz chirp).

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
