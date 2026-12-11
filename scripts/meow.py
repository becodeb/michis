#!/usr/bin/env python3
"""Cuts one meow out of a recording and exaggerates its pitch curve (used by build-sounds.sh; standard library only).

meow.py <in.wav> <out.wav> <start s> <end s> <curve>
  in.wav  mono 16-bit 44.1 kHz
  curve   semitones along the source, evenly spaced, comma separated: "1,5,1" starts a little up, rises, falls back.
          The sound is simply played faster or slower as it goes, so its mouth shape rides along like a cartoon voice.
"""
import array, sys, wave

src, dst, start, end, curve = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), [float(c) for c in sys.argv[5].split(',')]
with wave.open(src) as w:
    assert (w.getnchannels(), w.getsampwidth()) == (1, 2)
    sr = w.getframerate()
    x = array.array('h', w.readframes(w.getnframes()))
x = x[int(start * sr):int(end * sr)]


def semis(p):
    """Catmull-Rom through the curve points, p in 0..1."""
    t = p * (len(curve) - 1); i = min(int(t), len(curve) - 2); t -= i
    a, b, c, d = curve[max(i - 1, 0)], curve[i], curve[i + 1], curve[min(i + 2, len(curve) - 1)]
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))


out = array.array('h'); pos = 1.0; last = len(x) - 3
while pos < last:
    i = int(pos); t = pos - i
    a, b, c, d = x[i - 1], x[i], x[i + 1], x[i + 2]
    v = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    out.append(max(-32768, min(32767, round(v))))
    pos += 2 ** (semis(pos / len(x)) / 12)
with wave.open(dst, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes(out.tobytes())
