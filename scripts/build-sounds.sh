#!/usr/bin/env bash
# Rebuilds every mp3 under public/sounds from the original CC0 recordings listed in public/sounds/CREDITS.md.
# Usage: scripts/build-sounds.sh            (uses ~/.cache/michis-sounds: bin/ffmpeg and src/)
#        SRC=/dir/with/originals FFMPEG=/path/to/ffmpeg scripts/build-sounds.sh
# SRC layout (see CREDITS.md for where each comes from):
#   meow/<freesound id>.mp3          public CC0 previews from freesound.org
#   kis/x/Audio/*.ogg                Kenney Interface Sounds      jing/x/OGG/jingles_*/*.ogg  Kenney Music Jingles
#   rpg/x/RPG Sound Pack/...         Kenney RPG Sound Pack        notes/*.mp3                 single notes for jingles (win section)
#   piano/Player_dyn*_rr1_*.wav      Keys/Upright Piano of VSCO 2 CE (github.com/sgossner/VSCO-2-CE)
#   xsets/<freesound id>/preview.mp3 HQ CC0 previews from freesound.org for cross sets g-r
set -euo pipefail
CACHE=${MICHIS_SOUNDS:-$HOME/.cache/michis-sounds}
SRC=${SRC:-$CACHE/src}; FFMPEG=${FFMPEG:-$CACHE/bin/ffmpeg}
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/sounds"
KI="$SRC/kis/x/Audio"; RPG="$SRC/rpg/x/RPG Sound Pack/inventory"; JG="$SRC/jing/x/OGG"
mkdir -p "$OUT/cat" "$OUT/x" "$OUT/win" "$OUT/streak"

# level <wav> <target dB>: prints "<gain dB> <phone dB> <full dB>".
# Loudness is judged as a phone speaker plays it: small speakers lose almost everything below ~500 Hz, so two files with
# the same full-band RMS can be 10 dB apart on a phone. Both numbers are the loudest 50 ms. The gain that reaches the
# target on the phone is capped at 8 dB over the target full-band, so a mostly-low sound is not blasted on headphones.
level() {
  local wav=$1 target=$2 phone full
  phone=$(rmspeak "$wav" "highpass=f=500:p=2,highpass=f=350:p=2,"); full=$(rmspeak "$wav" "")
  awk -v t="$target" -v p="$phone" -v f="$full" 'BEGIN{g=t-p; c=t+8-f; if (c<g) g=c; printf "%.2f %.1f %.1f", g, p, f}'
}
# The silence on both sides matters: astats only starts tracking the peak after one full window, so an attack at 0 ms would be missed.
rmspeak() {
  "$FFMPEG" -nostats -v error -i "$1" -af "adelay=100:all=1,apad=pad_dur=0.1,${2}astats=length=0.05:metadata=1,ametadata=print:key=lavfi.astats.Overall.RMS_peak:file=-" -f null - \
    | awk -F= '/RMS_peak=/{v=$2} END{print v}'
}

# b <out path under public/sounds, no ext> <input> <src start s> <src dur s> <rate> <fade-in ms> <fade-out ms> <target phone dB> <filters after the pitch change>
# Trims leading silence after seeking, changes pitch+speed by <rate>, filters, fades, levels it (see level) and limits the peak, mono 44.1 kHz mp3.
b() {
  local name=$1 in=$2 start=$3 dur=$4 rate=$5 fi=$6 fo=$7 target=$8 filt=${9:-anull} tmp
  tmp=$(mktemp --suffix=.wav)
  local odur; odur=$(awk -v d="$dur" -v r="$rate" 'BEGIN{printf "%.4f", d / r}')
  local pre="aresample=44100,atrim=start=$start,asetpts=PTS-STARTPTS,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.004,atrim=duration=$dur"
  pre="$pre,asetrate=$(awk -v r="$rate" 'BEGIN{printf "%d", 44100*r}'),aresample=44100,$filt"
  local fos; fos=$(awk -v d="$odur" -v f="$fo" 'BEGIN{v=d-f/1000; if (v<0) v=0; printf "%.4f", v}')
  "$FFMPEG" -v error -y -i "$in" -ac 1 -ar 44100 -af "$pre,afade=t=in:d=$(awk -v f="$fi" 'BEGIN{print f/1000}'),afade=t=out:st=$fos:d=$(awk -v f="$fo" 'BEGIN{print f/1000}')" "$tmp"
  local gain phone full; read -r gain phone full <<<"$(level "$tmp" "$target")"
  mkdir -p "$(dirname "$OUT/$name.mp3")"
  "$FFMPEG" -v error -y -i "$tmp" -af "volume=${gain}dB,alimiter=limit=0.89:attack=1:release=20:level=disabled" \
    -ac 1 -ar 44100 -c:a libmp3lame -b:a 80k "$OUT/$name.mp3"
  rm -f "$tmp"
  echo "$name: phone ${phone} dB, full ${full} dB, gain ${gain} dB"
}

# ---------- cats: ONE clear "miau" per set, its pitch curve exaggerated (scripts/meow.py); the game re-pitches it per cat ----------
# m <out> <freesound id> <start s> <end s> <semitone curve> <target phone dB>
m() {
  local raw shaped; raw=$(mktemp --suffix=.wav); shaped=$(mktemp --suffix=.wav)
  "$FFMPEG" -v error -y -i "$SRC/meow/$2.mp3" -af "aresample=44100,highpass=f=180,lowpass=f=9000" -ac 1 -ar 44100 -c:a pcm_s16le "$raw"
  python3 "$(dirname "$0")/meow.py" "$raw" "$shaped" "$3" "$4" "$5"
  b "$1" "$shaped" 0 "$("$FFMPEG" -v error -i "$shaped" -f s16le - | wc -c | awk '{printf "%.4f", $1/88200}')" 1.0 15 90 "$6" "highpass=f=200,highshelf=f=2800:g=-4,lowpass=f=6000"
  rm -f "$raw" "$shaped"
}
CT=-20; CH=-25
rm -f "$OUT"/cat/*.mp3
# set e "Miau": a real cat, the textbook curve (nfrae 100030)
m cat/e-1 100030 0.01 0.70 "0,4,4,1,-3" $CT
m cat/e-2 100030 0.01 0.70 "-1,3,5,3,-2" $CT
m cat/e-3 100030 0.01 0.62 "1,5,3,0,-4" $CT
m cat/e-home 100030 0.01 0.70 "-2,1,1,-2,-6" $CH
# set f "Dibujito": a person meowing like a cartoon, sped up (qubodup 871570)
m cat/f-1 871570 0.03 0.65 "-1,3,3,0,-2" $CT
m cat/f-2 871570 0.03 0.65 "-2,2,4,3,1" $CT
m cat/f-3 871570 0.03 0.65 "0,4,2,-1,-3" $CT
m cat/f-home 871570 0.03 0.65 "-3,0,0,-3,-5" $CH
# set g "Videojuego": voiced for a game (huw2k8 817886)
m cat/g-1 817886 0.03 0.51 "0,1,3,2,-1" $CT
m cat/g-2 817886 0.03 0.51 "0,2,4,4,2" $CT
m cat/g-3 817886 0.03 0.51 "1,2,2,0,-3" $CT
m cat/g-home 817886 0.03 0.51 "-2,-1,0,-2,-4" $CH
# set h "Mimoso": a real cat saying hello, softer (steffcaffrey 262314)
m cat/h-1 262314 0.03 0.82 "-1,2,3,0,-4" $CT
m cat/h-2 262314 0.03 0.82 "-2,1,3,3,0" $CT
m cat/h-3 262314 0.03 0.74 "0,3,1,-1,-4" $CT
m cat/h-home 262314 0.03 0.82 "-3,-1,-1,-3,-6" $CH

# ---------- crosses: about 6 dB below the cats, 40-110 ms, dry, low; all from recorded CC0 material ----------
# (source duration = wanted output duration x rate, because a lower rate stretches the sample)
XT=-25; XO=-29
W=$RPG/wood-small.wav
# set a "Madera"
b x/a-1 "$W" 0 0.048 0.45 3 40 $XT "lowpass=f=900"
b x/a-2 "$W" 0 0.052 0.50 3 40 $XT "lowpass=f=900"
b x/a-3 "$W" 0 0.058 0.56 3 40 $XT "lowpass=f=900"
b x/a-4 "$W" 0 0.064 0.62 3 40 $XT "lowpass=f=900"
b x/a-off "$W" 0 0.045 0.40 4 60 $XO "lowpass=f=800"
# set b "Lapiz"
b x/b-1 "$KI/scratch_001.ogg" 0 0.08 0.75 3 40 $XT "highpass=f=200,lowpass=f=1600"
b x/b-2 "$KI/scratch_003.ogg" 0 0.08 0.75 3 40 $XT "highpass=f=200,lowpass=f=1600"
b x/b-3 "$KI/scratch_004.ogg" 0 0.08 0.75 3 40 $XT "highpass=f=200,lowpass=f=1600"
b x/b-4 "$KI/scratch_005.ogg" 0 0.08 0.75 3 40 $XT "highpass=f=200,lowpass=f=1600"
b x/b-off "$KI/scratch_002.ogg" 0 0.065 0.6 4 60 $XO "highpass=f=200,lowpass=f=1800"
# set c "Burbuja"
b x/c-1 "$RPG/bubble.wav"  0 0.10 1.0  3 40 $XT "lowpass=f=1300"
b x/c-2 "$RPG/bubble2.wav" 0 0.10 1.0  3 40 $XT "lowpass=f=1300"
b x/c-3 "$RPG/bubble3.wav" 0 0.10 1.0  3 40 $XT "lowpass=f=1300"
b x/c-4 "$RPG/bubble.wav"  0 0.09 0.85 3 40 $XT "lowpass=f=1200"
b x/c-off "$RPG/bubble3.wav" 0 0.09 0.8 4 60 $XO "lowpass=f=1000"
# set d "Thock"
b x/d-1 "$KI/tick_001.ogg" 0 0.037 0.35 3 40 $XT "highpass=f=90,lowpass=f=1000"
b x/d-2 "$KI/tick_004.ogg" 0 0.030 0.28 3 40 $XT "highpass=f=90,lowpass=f=800"
b x/d-3 "$KI/click_004.ogg" 0 0.02 0.25 3 40 $XT "highpass=f=90,lowpass=f=800"
b x/d-4 "$KI/tick_002.ogg" 0 0.026 0.25 3 40 $XT "highpass=f=90,lowpass=f=800"
b x/d-off "$KI/tick_001.ogg" 0 0.028 0.26 4 60 $XO "highpass=f=90,lowpass=f=800"
# set e "Tela"
b x/e-1 "$RPG/cloth.wav" 0 0.09 1.0 3 40 $XT "lowpass=f=1200"
b x/e-2 "$RPG/cloth.wav" 0.1 0.09 0.9 3 40 $XT "lowpass=f=1200"
b x/e-3 "$RPG/cloth-heavy.wav" 0 0.09 1.0 3 40 $XT "lowpass=f=1200"
b x/e-4 "$RPG/cloth-heavy.wav" 0.1 0.09 0.9 3 40 $XT "lowpass=f=1200"
b x/e-off "$RPG/cloth-heavy.wav" 0 0.075 0.7 4 60 $XO "lowpass=f=900"
# set f "Marimba": a recorded pluck pitched down to ~200-300 Hz
b x/f-1 "$KI/pluck_001.ogg" 0 0.060 0.55 3 50 $XT "lowpass=f=1500"
b x/f-2 "$KI/pluck_001.ogg" 0 0.068 0.62 3 50 $XT "lowpass=f=1500"
b x/f-3 "$KI/pluck_001.ogg" 0 0.053 0.50 3 50 $XT "lowpass=f=1500"
b x/f-4 "$KI/pluck_001.ogg" 0 0.075 0.70 3 50 $XT "lowpass=f=1500"
b x/f-off "$KI/pluck_001.ogg" 0 0.05 0.45 4 60 $XO "lowpass=f=1200"

# ---------- more cross proposals g-r (T26): different materials, same rules: low, soft, 40-150 ms, dry; every source CC0 ----------
# Sources in $SRC/xsets/<freesound id>/preview.mp3 (HQ Freesound previews) and the Kenney packs above. The game pitches take 1 along a phrase.
XS=$SRC/xsets
# set g "Brocha": one stroke of a paintbrush on paper, sliced in three strokes (grakshay 641753), the hiss low-passed to a soft swish
b x/g-1 "$XS/641753/preview.mp3" 0.42 0.075 0.7 8 60 $XT "highpass=f=200,lowpass=f=1500:p=2,lowpass=f=1500:p=2"
b x/g-2 "$XS/641753/preview.mp3" 0.66 0.075 0.7 8 60 $XT "highpass=f=200,lowpass=f=1500:p=2,lowpass=f=1500:p=2"
b x/g-3 "$XS/641753/preview.mp3" 0.9 0.07 0.65 8 60 $XT "highpass=f=200,lowpass=f=1500:p=2,lowpass=f=1500:p=2"
b x/g-4 "$XS/641753/preview.mp3" 0.43 0.07 0.6 8 60 $XT "highpass=f=200,lowpass=f=1500:p=2,lowpass=f=1500:p=2"
b x/g-off "$XS/641753/preview.mp3" 0.91 0.06 0.55 8 60 $XO "highpass=f=200,lowpass=f=1500:p=2,lowpass=f=1500:p=2"
# set h "Tiza": a chalk tick and short chalk strokes (Anthousai 398489, _sinny_ 822705 / 822704)
b x/h-1 "$XS/398489/preview.mp3" 0.225 0.07 0.90 3 40 $XT "highpass=f=250,lowpass=f=2200"
b x/h-2 "$XS/822705/preview.mp3" 0.04 0.07 0.75 4 40 $XT "highpass=f=250,lowpass=f=1600:p=2"
b x/h-3 "$XS/822705/preview.mp3" 0.32 0.07 0.75 4 40 $XT "highpass=f=250,lowpass=f=1600:p=2"
b x/h-4 "$XS/822705/preview.mp3" 0.16 0.07 0.7 4 40 $XT "highpass=f=250,lowpass=f=1600:p=2"
b x/h-off "$XS/822704/preview.mp3" 0.3 0.05 0.65 4 50 $XO "highpass=f=250,lowpass=f=1400:p=2"
# set i "Gota": a water drop that plops (qubodup 792931 / 792927, SignatureSoundsOrg 873023)
b x/i-1 "$XS/792931/preview.mp3" 0 0.11 1.0 3 50 $XT "lowpass=f=1400"
b x/i-2 "$XS/792931/preview.mp3" 0 0.11 0.85 3 50 $XT "lowpass=f=1400"
b x/i-3 "$XS/873023/preview.mp3" 0 0.09 0.9 3 50 $XT "lowpass=f=1300"
b x/i-4 "$XS/792927/preview.mp3" 0.08 0.1 0.9 3 50 $XT "lowpass=f=1400"
b x/i-off "$XS/792931/preview.mp3" 0 0.09 0.85 4 60 $XO "lowpass=f=1200"
# set j "Corcho": a soft cork pop (milcahrawr 622150, HenKonen 757257, Qvantor 882264), low-passed so it is a "plop", not a bang
b x/j-1 "$XS/622150/preview.mp3" 0 0.09 0.80 3 50 $XT "lowpass=f=1500"
b x/j-2 "$XS/622150/preview.mp3" 0 0.09 0.70 3 50 $XT "lowpass=f=1500"
b x/j-3 "$XS/757257/preview.mp3" 0 0.08 0.7 3 50 $XT "lowpass=f=1400"
b x/j-4 "$XS/622150/preview.mp3" 0 0.08 0.90 3 50 $XT "lowpass=f=1500"
b x/j-off "$XS/622150/preview.mp3" 0 0.07 0.6 4 60 $XO "lowpass=f=1100"
# set k "Kalimba": a low kalimba note cut short, so it is muted (dvdfu 536549)
b x/k-1 "$XS/536549/preview.mp3" 0 0.09 0.85 3 70 $XT "lowpass=f=1800"
b x/k-2 "$XS/536549/preview.mp3" 0 0.09 0.75 3 70 $XT "lowpass=f=1800"
b x/k-3 "$XS/536549/preview.mp3" 0 0.08 0.7 3 70 $XT "lowpass=f=1800"
b x/k-4 "$XS/536549/preview.mp3" 0 0.09 0.95 3 70 $XT "lowpass=f=1800"
b x/k-off "$XS/536549/preview.mp3" 0 0.07 0.6 4 70 $XO "lowpass=f=1200"
# set l "Tac": a wood block (thomasjaunism 218460, stwime 555545)
b x/l-1 "$XS/218460/preview.mp3" 0 0.08 0.75 2 50 $XT "lowpass=f=1800"
b x/l-2 "$XS/218460/preview.mp3" 0 0.08 0.65 2 50 $XT "lowpass=f=1800"
b x/l-3 "$XS/555545/preview.mp3" 0 0.06 0.6 2 50 $XT "lowpass=f=1500"
b x/l-4 "$XS/555545/preview.mp3" 0 0.06 0.5 2 50 $XT "lowpass=f=1500"
b x/l-off "$XS/218460/preview.mp3" 0 0.06 0.5 3 60 $XO "lowpass=f=1100"
# set m "Click suave": Kenney interface selects and click, slowed and low-passed to a soft click
b x/m-1 "$KI/select_001.ogg" 0 0.04 0.60 3 25 $XT "lowpass=f=1800"
b x/m-2 "$KI/select_002.ogg" 0 0.04 0.60 3 25 $XT "lowpass=f=1800"
b x/m-3 "$KI/click_001.ogg" 0 0.06 0.70 3 30 $XT "lowpass=f=1800"
b x/m-4 "$KI/select_005.ogg" 0 0.08 0.8 3 40 $XT "lowpass=f=1500"
b x/m-off "$KI/select_002.ogg" 0 0.04 0.45 4 40 $XO "lowpass=f=1400"
# set n "Sello": a rubber stamp pressed on the table (kermite607 362622 / 362623, mushusito 472471)
b x/n-1 "$XS/362622/preview.mp3" 0 0.09 0.8 3 60 $XT "lowpass=f=1400"
b x/n-2 "$XS/362623/preview.mp3" 0 0.08 0.8 3 60 $XT "lowpass=f=1400"
b x/n-3 "$XS/472471/preview.mp3" 0 0.08 0.75 3 60 $XT "lowpass=f=1400"
b x/n-4 "$XS/362622/preview.mp3" 0 0.08 0.65 3 60 $XT "lowpass=f=1300"
b x/n-off "$XS/362623/preview.mp3" 0 0.07 0.55 4 70 $XO "lowpass=f=1000"
# set o "Cuaderno": a finger tap on a notebook (yaplasut1843 517098, OceanCookies 115496)
b x/o-1 "$XS/517098/preview.mp3" 0 0.075 0.75 3 50 $XT "lowpass=f=1700"
b x/o-2 "$XS/115496/preview.mp3" 0 0.08 0.95 3 50 $XT "highpass=f=150,lowpass=f=1800"
b x/o-3 "$XS/517098/preview.mp3" 0 0.08 0.65 3 50 $XT "lowpass=f=1600"
b x/o-4 "$XS/517098/preview.mp3" 0 0.07 0.85 3 50 $XT "lowpass=f=1700"
b x/o-off "$XS/517098/preview.mp3" 0 0.06 0.55 4 60 $XO "lowpass=f=1200"
# set p "Fieltro": a felt mallet on an electric-piano key (neverheardof.me 434518) and a soft vibraphone (jonwalter43 593538)
b x/p-1 "$XS/434518/preview.mp3" 0 0.08 0.8 3 60 $XT "lowpass=f=1500"
b x/p-2 "$XS/434518/preview.mp3" 0 0.09 0.90 3 60 $XT "lowpass=f=1500"
b x/p-3 "$XS/593538/preview.mp3" 0 0.09 0.75 3 60 $XT "lowpass=f=1500"
b x/p-4 "$XS/434518/preview.mp3" 0 0.08 0.85 3 60 $XT "lowpass=f=1500"
b x/p-off "$XS/434518/preview.mp3" 0 0.07 0.75 4 70 $XO "lowpass=f=1200"
# set q "Ping-pong": a ping-pong ball, slowed to a hollow "tok" (michorvath 269718, goncalo95 396406)
b x/q-1 "$XS/269718/preview.mp3" 0 0.07 0.6 2 50 $XT "lowpass=f=1800"
b x/q-2 "$XS/269718/preview.mp3" 0 0.07 0.55 2 50 $XT "lowpass=f=1800"
b x/q-3 "$XS/396406/preview.mp3" 0 0.09 0.9 2 50 $XT "lowpass=f=1600"
b x/q-4 "$XS/269718/preview.mp3" 0 0.06 0.5 2 50 $XT "lowpass=f=1600"
b x/q-off "$XS/269718/preview.mp3" 0 0.05 0.45 3 60 $XO "lowpass=f=1200"
# set r "Cuerda": a muted ukulele string (Sadiquecat 727372 / 742997)
b x/r-1 "$XS/727372/preview.mp3" 0 0.08 0.8 3 60 $XT "highpass=f=120,lowpass=f=1600"
b x/r-2 "$XS/727372/preview.mp3" 0 0.08 0.7 3 60 $XT "highpass=f=120,lowpass=f=1600"
b x/r-3 "$XS/742997/preview.mp3" 0 0.08 0.75 3 60 $XT "lowpass=f=1600"
b x/r-4 "$XS/742997/preview.mp3" 0 0.08 0.6 3 60 $XT "lowpass=f=1500"
b x/r-off "$XS/727372/preview.mp3" 0 0.07 0.55 4 70 $XO "highpass=f=120,lowpass=f=1200"

# ---------- the old UI sounds, a little softer and darker to match ----------
b button  "$KI/click_003.ogg" 0 0.019 1.0 1 4 -27 "lowpass=f=3500"
b violate "$KI/bong_001.ogg"  0 0.13  1.0 3 50 -27 "lowpass=f=1800"

# ---------- win jingles: ONE recorded note re-pitched to a rising major arpeggio that ends on the tonic ----------
# j <out> <input> <target phone dB> <final fade-out ms> <note>...   note = semitones:onset_ms:gain:length_ms (relative to the recorded note)
j() {
  local name=$1 in=$2 target=$3 ffo=$4; shift 4
  local n=$# k=0 tmp note mix=""
  local fc="[0:a]aresample=44100,silenceremove=start_periods=1:start_threshold=-60dB:start_silence=0.002,asplit=$n$(for ((q=0;q<n;q++)); do printf '[s%d]' $q; done);"
  for note in "$@"; do
    IFS=: read -r semi on g len <<<"$note"
    local rate; rate=$(awk -v s="$semi" 'BEGIN{printf "%.5f", 2^(s/12)}')
    local fo=$(( k == n-1 ? ffo : 90 ))
    fc+="[s$k]atrim=duration=$(awk -v l="$len" -v r="$rate" 'BEGIN{printf "%.4f", l/1000*r}'),asetpts=PTS-STARTPTS,asetrate=$(awk -v r="$rate" 'BEGIN{printf "%d", 44100*r}'),aresample=44100,"
    fc+="afade=t=in:d=0.003,afade=t=out:st=$(awk -v l="$len" -v f="$fo" 'BEGIN{printf "%.4f", (l-f)/1000}'):d=$(awk -v f="$fo" 'BEGIN{print f/1000}'),volume=$g,adelay=${on}|${on}[n$k];"
    mix+="[n$k]"; k=$((k+1))
  done
  fc+="${mix}amix=inputs=$n:normalize=0:dropout_transition=0,lowpass=f=${LP:-6000}"
  tmp=$(mktemp --suffix=.wav)
  "$FFMPEG" -v error -y -i "$in" -filter_complex "$fc" -ac 1 -ar 44100 "$tmp"
  local gain phone full; read -r gain phone full <<<"$(level "$tmp" "$target")"
  "$FFMPEG" -v error -y -i "$tmp" -af "volume=${gain}dB,alimiter=limit=0.89:attack=1:release=20:level=disabled" -ac 1 -ar 44100 -c:a libmp3lame -b:a 80k "$OUT/$name.mp3"
  rm -f "$tmp"; echo "$name: phone ${phone} dB, full ${full} dB, gain ${gain} dB"
}
WT=-20
# a "Marimba" G4 B4 D5 G5 (+G3 under the last) / sample G5 marimba
j win/a "$SRC/win/373586/preview.mp3" $WT 250 -12:0:1:260 -8:130:1:260 -5:260:1:260 0:390:1:650 -24:390:0.6:650
# b "Kalimba" D5 G5 B5 D6 G6 / sample G5 kalimba
LP=3500 j win/b "$SRC/win/691805/preview.mp3" $WT 250 -5:0:1:230 0:105:1:230 4:210:1:230 7:315:1:230 12:420:1:650
# c "Caja de musica" G4 B4 D5 G5 / sample G5 music box
j win/c "$SRC/win/732943/preview.mp3" $WT 250 -12:0:1:300 -8:150:1:300 -5:300:1:300 0:450:1:750
# d "Tambor de acero" F4 A4 C5 F5 (+F3 under the last) / sample F4 steel tongue drum
j win/d "$SRC/win/692829/preview.mp3" $WT 300 0:0:1:300 4:150:1:300 7:300:1:300 12:450:1:800 -12:450:0.6:800
# e "Glockenspiel" G5 B5 D6 G6 / sample toy glockenspiel (G7 as recorded) two octaves down
LP=3500 j win/e "$SRC/win/693357/preview.mp3" $WT 250 -24:0:1:260 -20:110:1:260 -17:220:1:260 -12:330:1:650

# f "Piano" (the default): a real upright piano, every note its own recording (VSCO 2 CE samples every 4 semitones, so none moves by
# more than 2), like the background music. A soft bass note, G4 B4 D5 rising, and G major left to ring.
# p <out> <target phone dB> <length s> <note>...   note = <sample>:<semitones>:<onset ms>:<gain>, samples under $SRC/piano
p() {
  local name=$1 target=$2 len=$3; shift 3
  local n=$# k=0 tmp fc="" mix="" in=() f semi on g
  for note in "$@"; do
    IFS=: read -r f semi on g <<<"$note"
    in+=(-i "$SRC/piano/Player_$f.wav")
    fc+="[$k:a]aresample=44100,pan=mono|c0=.5*c0+.5*c1,asetrate=$(awk -v s="$semi" 'BEGIN{printf "%d", 44100*2^(s/12)}'),aresample=44100,atrim=duration=$len,volume=$g,adelay=$on[n$k];"
    mix+="[n$k]"; k=$((k+1))
  done
  fc+="${mix}amix=inputs=$n:normalize=0:dropout_transition=0,aecho=0.9:0.6:41|67|103:0.12|0.09|0.06,atrim=duration=$len,afade=t=out:st=$(awk -v l="$len" 'BEGIN{print l-1.1}'):d=1.1:curve=qsin,highpass=f=90,lowpass=f=7000"
  tmp=$(mktemp --suffix=.wav)
  "$FFMPEG" -v error -y "${in[@]}" -filter_complex "$fc" -ac 1 -ar 44100 "$tmp"
  local gain phone full; read -r gain phone full <<<"$(level "$tmp" "$target")"
  "$FFMPEG" -v error -y -i "$tmp" -af "volume=${gain}dB,alimiter=limit=0.89:attack=1:release=20:level=disabled" -ac 1 -ar 44100 -c:a libmp3lame -b:a 96k "$OUT/$name.mp3"
  rm -f "$tmp"; echo "$name: phone ${phone} dB, full ${full} dB, gain ${gain} dB"
}
p win/f $WT 2.9 dyn1_rr1_016:2:0:.55 dyn2_rr1_024:-2:12:.6 dyn2_rr1_024:2:165:.7 dyn2_rr1_026:1:325:.85 dyn2_rr1_028:2:505:1.5 dyn2_rr1_020:1:520:.6 dyn2_rr1_024:2:532:.7 dyn1_rr1_016:2:540:.6

# ---------- kill-streak layers (js/streak.js): the game re-pitches these per cat with playbackRate ----------
# note: one soft piano note, G5 (the 77 key two semitones up), from the same piano as the win jingle.
p streak/note -24 1.3 dyn2_rr1_028:2:0:1
# boom: a soft low thud (Kenney drop_001 slowed down); the mid band keeps it audible on a phone speaker.
b streak/boom "$KI/drop_001.ogg" 0 0.2 0.55 2 140 -24 "lowpass=f=1800"

# ---------- background music (T35): six CC0 tracks from OpenGameArt as seamless loops, levelled by LUFS ----------
# track <out> <in> <start s> <loop s> <crossfade s, 0 = the source already loops> <pad s> <target phone dB>
track() {
  local name=$1 in=$2 start=$3 len=$4 xf=$5 pad=$6 target=$7 one ext
  one=$(mktemp --suffix=.wav); ext=$(mktemp --suffix=.wav)
  if [ "$xf" = 0 ]; then
    "$FFMPEG" -v error -y -i "$in" -af "atrim=start=$start:duration=$len,asetpts=PTS-STARTPTS" -ac 1 -ar 44100 "$one"
  else
    local fc="[0:a]atrim=start=$start:duration=$(awk -v l="$len" -v x="$xf" 'BEGIN{print l+x}'),asetpts=PTS-STARTPTS,asplit=2[a][b];"
    fc+="[a]atrim=start=$xf,asetpts=PTS-STARTPTS,afade=t=out:st=$(awk -v l="$len" -v x="$xf" 'BEGIN{print l-x}'):d=$xf:curve=tri[body];"
    fc+="[b]atrim=duration=$xf,asetpts=PTS-STARTPTS,afade=t=in:d=$xf:curve=tri,adelay=$(awk -v l="$len" -v x="$xf" 'BEGIN{printf "%d", (l-x)*1000}'):all=1[head];"
    fc+="[body][head]amix=inputs=2:normalize=0:duration=longest,atrim=duration=$len"
    "$FFMPEG" -v error -y -i "$in" -filter_complex "$fc" -ac 1 -ar 44100 "$one"
  fi
  # music is levelled by integrated loudness (LUFS): a whole track, not a one-shot
  local lufs gain; lufs=$("$FFMPEG" -nostats -i "$one" -af ebur128 -f null - 2>&1 | awk '/I:/{v=$2} END{print v}')
  gain=$(awk -v t="$target" -v i="$lufs" 'BEGIN{printf "%.2f", t-i}')
  "$FFMPEG" -v error -y -stream_loop 2 -i "$one" -af "volume=${gain}dB" -ss "$(awk -v l="$len" -v p="$pad" 'BEGIN{print l-p}')" -t "$(awk -v l="$len" -v p="$pad" 'BEGIN{print l+2*p}')" -ac 1 -ar 44100 "$ext"
  mkdir -p "$(dirname "$OUT/$name.mp3")"
  "$FFMPEG" -v error -y -i "$ext" -af "alimiter=limit=0.89:attack=1:release=20:level=disabled" -ac 1 -ar 44100 -c:a libmp3lame -b:a 56k "$OUT/$name.mp3"
  rm -f "$one" "$ext"
  echo "$name: ${lufs} LUFS, gain ${gain} dB"
}
# track music/<id> <src under $SRC/music> <start> <loop s> <crossfade s> <pad> <target LUFS>; the game loops [pad, pad + loop]
track music/c "$SRC/music/apple_cider.ogg" 0 190 4 0.15 -41                        # Zane Little, 4 s crossfade
track music/d "$SRC/music/calm_track-loop.ogg" 0 249.2 0 0.15 -41                  # pmiller, loops by design
track music/e "$SRC/music/menumusicloop-tiggo.ogg" 0 51.6 0 0.15 -41               # qubodup (tiggo), loops by design
track music/f "$SRC/music/levelmusicloop-tigrun.ogg" 0 41.28 0 0.15 -41            # qubodup (tigrun), loops by design
track music/g "$SRC/music/catmint_in_c_major_looped.ogg" 0 154.668 0 0.15 -41       # Kistol, loops by design
track music/h "$SRC/music/bluebonnet_in_b_major_looped.ogg" 0 108.567 0 0.15 -41    # Kistol, loops by design
track music/i "$SRC/music/forget_me_not_in_f_major_looped.ogg" 0 124.1 0 0.15 -41   # Kistol, loops by design
