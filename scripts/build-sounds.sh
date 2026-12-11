#!/usr/bin/env bash
# Rebuilds every mp3 under public/sounds from the original CC0 recordings listed in public/sounds/CREDITS.md.
# Usage: scripts/build-sounds.sh            (uses ~/.cache/michis-sounds: bin/ffmpeg and src/)
#        SRC=/dir/with/originals FFMPEG=/path/to/ffmpeg scripts/build-sounds.sh
# SRC layout (see CREDITS.md for where each comes from):
#   cat/<freesound id>/preview.mp3   public CC0 previews from freesound.org
#   kis/x/Audio/*.ogg                Kenney Interface Sounds      jing/x/OGG/jingles_*/*.ogg  Kenney Music Jingles
#   rpg/x/RPG Sound Pack/...         Kenney RPG Sound Pack        notes/*.mp3                 single notes for jingles (win section)
set -euo pipefail
CACHE=${MICHIS_SOUNDS:-$HOME/.cache/michis-sounds}
SRC=${SRC:-$CACHE/src}; FFMPEG=${FFMPEG:-$CACHE/bin/ffmpeg}
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/sounds"
KI="$SRC/kis/x/Audio"; RPG="$SRC/rpg/x/RPG Sound Pack/inventory"; JG="$SRC/jing/x/OGG"; CAT="$SRC/cat"
mkdir -p "$OUT/cat" "$OUT/x" "$OUT/win"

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

# ---------- cats: slices picked by scripts' measurements (see CREDITS.md); highpass 150 Hz, lowpass 5 kHz, 8 ms fade in ----------
CATF="highpass=f=150,lowpass=f=5000"; CT=-21; CW=-20; CH=-25
# set a "Prrt": trills (jsbarrett 200336, CatPhony 850104/850103), pitched down ~1 semitone
J=$CAT/200336/preview.mp3
b cat/a-1 "$J" 3.75 0.40 0.94 8 70 $CT "$CATF"
b cat/a-2 "$J" 7.79 0.50 0.94 8 80 $CT "$CATF"
b cat/a-3 "$J" 9.91 0.33 0.94 8 70 $CT "$CATF"
b cat/a-4 "$J" 6.31 0.30 0.94 8 70 $CT "$CATF"
b cat/a-5 "$CAT/850104/preview.mp3" 0.18 0.50 0.94 8 80 $CT "$CATF"
b cat/a-6 "$CAT/850103/preview.mp3" 0.48 0.32 0.94 8 70 $CT "$CATF"
b cat/a-win  "$J" 7.79 0.50 1.0 8 90 $CW "$CATF"
b cat/a-home "$CAT/850104/preview.mp3" 0.18 0.50 0.9 10 90 $CH "$CATF"
# set b "Gorjeo": contented chirps of a cat on a lap (dreamstobecome 535318, yahsay 842520), pitched down ~3 semitones
G=$CAT/535318/preview.mp3
b cat/b-1 "$G" 3.69 0.50 0.85 8 80 $CT "$CATF"
b cat/b-2 "$G" 12.98 0.43 0.85 8 80 $CT "$CATF"
b cat/b-3 "$G" 6.55 0.50 0.85 8 80 $CT "$CATF"
b cat/b-4 "$CAT/842520/preview.mp3" 0.31 0.50 0.94 8 80 $CT "$CATF"
b cat/b-win  "$G" 3.69 0.50 0.85 8 90 $CW "$CATF"
b cat/b-home "$CAT/842520/preview.mp3" 0.31 0.50 0.9 10 90 $CH "$CATF"
# set c "Hola": soft greeting meows of an adult cat (TSP-Talk 808411, Sadiquecat 844502), pitched down ~2 semitones
H=$CAT/808411/preview.mp3
b cat/c-1 "$H" 6.67 0.50 0.88 8 90 $CT "$CATF"
b cat/c-2 "$H" 21.62 0.50 0.88 8 90 $CT "$CATF"
b cat/c-3 "$H" 2.11 0.25 0.88 8 60 $CT "$CATF"
b cat/c-4 "$H" 3.58 0.28 0.88 8 60 $CT "$CATF"
b cat/c-5 "$H" 23.13 0.50 0.88 8 90 $CT "$CATF"
b cat/c-6 "$CAT/844502/preview.mp3" 0.04 0.50 0.88 8 90 $CT "$CATF"
b cat/c-win  "$H" 6.67 0.50 0.95 8 100 $CW "$CATF"
b cat/c-home "$CAT/844502/preview.mp3" 0.04 0.50 0.85 10 100 $CH "$CATF"
# set d "Ronroneo": purring trills (Valerie-Vivegnis 865419), already low, not shifted
V=$CAT/865419/preview.mp3; CATD="highpass=f=120,lowpass=f=4500"
b cat/d-1 "$V" 1.27 0.32 1.0 8 70 $CT "$CATD"
b cat/d-2 "$V" 2.42 0.50 1.0 8 90 $CT "$CATD"
b cat/d-3 "$V" 3.95 0.46 1.0 8 90 $CT "$CATD"
b cat/d-4 "$V" 19.29 0.50 1.0 8 90 $CT "$CATD"
b cat/d-5 "$V" 20.92 0.42 1.0 8 80 $CT "$CATD"
b cat/d-win  "$V" 2.42 0.50 1.1 8 90 $CW "$CATD"
b cat/d-home "$V" 1.27 0.32 0.9 10 90 $CH "$CATD"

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
