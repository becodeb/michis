#!/usr/bin/env bash
# Rebuilds public/sounds/*.mp3 from the original CC0 recordings listed in public/sounds/CREDITS.md.
# Usage: SRC=/path/with/originals FFMPEG=/path/to/ffmpeg scripts/build-sounds.sh
# SRC layout: kis/ (Kenney interface sounds, *.wav), jing/ (Kenney jingles, OGG/...), cats/ (cat recordings).
set -euo pipefail
SRC=${SRC:?set SRC}; FFMPEG=${FFMPEG:-ffmpeg}
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/sounds"
KIS="$SRC/kis/kenney-interface-sounds-master/addons/kenney_interface_sounds"
mkdir -p "$OUT"

# build <name> <input> <start_s> <dur_s> <fade_ms> <target_rms_dB>
# Trims leading silence (-55 dB) after seeking, cuts to <dur_s>, fades the tail, sets RMS and peak, mono 44.1 kHz mp3.
build() {
  local name=$1 in=$2 start=$3 dur=$4 fade=$5 target=$6 tmp
  tmp=$(mktemp --suffix=.wav)
  local pre="atrim=start=$start,asetpts=PTS-STARTPTS,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0,atrim=duration=$dur"
  local fo; fo=$(awk -v d="$dur" -v f="$fade" 'BEGIN{printf "%.4f", d - f/1000}')
  "$FFMPEG" -v error -y -i "$in" -ac 1 -ar 44100 -af "$pre,afade=t=out:st=$fo:d=$(awk -v f="$fade" 'BEGIN{print f/1000}')" "$tmp"
  local rms; rms=$("$FFMPEG" -nostats -v error -i "$tmp" -af "astats=metadata=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-" -f null - \
    | awk -F= '/RMS_level=/{v=$2} END{print v}')
  local gain; gain=$(awk -v t="$target" -v r="$rms" 'BEGIN{printf "%.2f", t - r}')
  "$FFMPEG" -v error -y -i "$tmp" -af "volume=${gain}dB,alimiter=limit=0.89:attack=1:release=20:level=disabled" \
    -ac 1 -ar 44100 -c:a libmp3lame -b:a 80k "$OUT/$name.mp3"
  rm -f "$tmp"
  echo "$name: rms ${rms} dB, gain ${gain} dB"
}

build x       "$KIS/drop_001.wav"                          0 0.110 25 -17
build x-off   "$KIS/drop_003.wav"                          0 0.130 40 -23
build violate "$KIS/bong_001.wav"                          0 0.130 50 -23
build button  "$KIS/click_003.wav"                         0 0.019  4 -25
build cat1    "$SRC/cats/Meow.ogg"                         0 0.460 80 -20
build cat2    "$SRC/cats/kitten_mew-1.wav"                 0 0.560 110 -20
build cat3    "$SRC/cats/cat_softmew.wav"               0.28 0.600 120 -20
build win     "$SRC/jing/OGG/jingles_PIZZA/jingles_PIZZA07.ogg" 0 1.320 150 -19
