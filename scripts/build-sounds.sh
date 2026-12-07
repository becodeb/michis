#!/usr/bin/env bash
# Rebuilds public/sounds/*.mp3 from the original CC0 recordings listed in public/sounds/CREDITS.md.
# Usage: SRC=/path/with/originals FFMPEG=/path/to/ffmpeg scripts/build-sounds.sh
# SRC layout: kis/ (Kenney interface sounds, *.wav), jing/ (Kenney jingles, OGG/...), kitten-long.mp3 (Freesound 476918 preview).
set -euo pipefail
SRC=${SRC:?set SRC}; FFMPEG=${FFMPEG:-ffmpeg}
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/sounds"
KIS="$SRC/kis/kenney-interface-sounds-master/addons/kenney_interface_sounds"
mkdir -p "$OUT"

# build <name> <input> <start_s> <dur_s> <fade_ms> <target_rms_dB> [extra_filter]
# Trims leading silence (-55 dB) after seeking, cuts to <dur_s>, fades the tail, sets RMS and peak, mono 44.1 kHz mp3.
build() {
  local name=$1 in=$2 start=$3 dur=$4 fade=$5 target=$6 extra=${7:-} tmp
  tmp=$(mktemp --suffix=.wav)
  local pre="${extra:+$extra,}atrim=start=$start,asetpts=PTS-STARTPTS,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0,atrim=duration=$dur"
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
build win     "$SRC/jing/OGG/jingles_PIZZA/jingles_PIZZA07.ogg" 0 1.320 150 -19

# Kitten meows: slices of one long CC0 recording (start = onset minus 50 ms of near-silence, which the trim removes).
K="$SRC/kitten-long.mp3"; HP="highpass=f=150"
build meow-01 "$K"  4.91 0.43 70 -20 "$HP"
build meow-02 "$K"  3.85 0.52 70 -20 "$HP"
build meow-03 "$K" 27.01 0.52 70 -20 "$HP"
build meow-04 "$K" 28.85 0.58 70 -20 "$HP"
build meow-05 "$K" 29.84 0.62 70 -20 "$HP"
build meow-06 "$K" 30.77 0.60 70 -20 "$HP"
build meow-07 "$K" 40.22 0.65 70 -20 "$HP"
build meow-08 "$K" 42.77 0.62 70 -20 "$HP"
build meow-09 "$K" 49.90 0.49 70 -20 "$HP"
build meow-10 "$K" 52.19 0.57 70 -20 "$HP"
build meow-11 "$K" 14.86 0.60 70 -20 "$HP"
build mrrp    "$K" 28.08 0.24 50 -23 "$HP"
build meow-win "$K" 43.71 0.70 90 -19 "$HP"
