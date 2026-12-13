#!/usr/bin/env python3
"""Renders the Relax background melodies (T33) as seamless loops.

    music.py <style> <out.wav> [pad s]

style: piano (soft electric piano, chords + melody), box (music box, melody an octave up over a sparse bass), kalimba (plucked,
arpeggiated chords + melody). All three play the same 16-bar tune in F major at 64 bpm, so one loop is exactly 60 s.

Everything is rendered into a circular buffer of exactly one loop: a note (or the reverb tail) that runs past the end wraps to
the start, so the loop has no seam. The file is that loop with `pad` s of its own continuation on both sides (default 0.15 s),
like the rain: the game loops [pad, pad + 60] and no decoder padding can reach the seam. Mono, 44.1 kHz, float32 written as
16-bit PCM; levelling and mp3 encoding happen in scripts/build-sounds.sh. Needs numpy (the sounds venv); deterministic.
"""
import sys
import wave

import numpy as np

SR = 44100
BPM = 64
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 16
N = int(round(BARS * BAR * SR))  # 60 s
rng = np.random.default_rng(7)

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

# Chords, two bars each, twice: Fmaj7 | Am7 | Bbmaj7 | C6 (soft voicings around C3-C4).
CHORDS = {
    'F': [41, 48, 52, 57],
    'Am': [45, 52, 55, 60],
    'Bb': [46, 53, 57, 62],
    'C': [48, 55, 57, 64],
}
PROG = ['F', 'F', 'Am', 'Am', 'Bb', 'Bb', 'C', 'C'] * 2
# Melody: (bar, beat, midi, beats). F major pentatonic, sparse, the second half a variation of the first.
F4, G4, A4, C5, D5, E4, E5, F5 = 65, 67, 69, 72, 74, 64, 76, 77
MELODY = [
    (0, 0, A4, 2), (0, 2.5, C5, 1.5),
    (1, 0, A4, 1), (1, 1, G4, 1), (1, 2, F4, 2),
    (2, 0, E4, 2), (2, 2, G4, 2),
    (3, 0, A4, 4),
    (4, 0, D5, 1.5), (4, 1.5, C5, 0.5), (4, 2, A4, 2),
    (5, 0, G4, 2), (5, 2, A4, 1), (5, 3, C5, 1),
    (6, 0, D5, 3),
    (7, 0, C5, 2), (7, 2, G4, 2),
    (8, 0, F5, 2), (8, 2, D5, 1), (8, 3, C5, 1),
    (9, 0, A4, 3),
    (10, 0, G4, 1), (10, 1, A4, 1), (10, 2, C5, 2),
    (11, 0, E5, 2), (11, 2, D5, 2),
    (12, 0, D5, 1), (12, 1, C5, 1), (12, 2, A4, 2),
    (13, 0, G4, 4),
    (14, 0, F4, 1), (14, 1, G4, 1), (14, 2, A4, 2),
    (15, 0, E4, 2),
]

def env(n, attack, decay, hold, release=0.35):
    """Attack, exponential decay, and a release that starts after `hold` s (the written length)."""
    t = np.arange(n) / SR
    e = np.minimum(t / attack, 1.0) * np.exp(-t / decay)
    rel = np.clip(1 - (t - hold) / release, 0, 1)
    return e * rel

def epiano(f, dur, vel):
    n = int((dur + 0.4) * SR)
    t = np.arange(n) / SR
    idx = 1.1 * np.exp(-t / 0.22) + 0.12  # a soft bell on the attack that fades into a round tone
    out = np.zeros(n)
    for cents in (-3, 3):  # a gentle chorus
        fc = f * 2 ** (cents / 1200)
        out += np.sin(2 * np.pi * fc * t + idx * np.sin(2 * np.pi * fc * t))
    out *= 0.5 * env(n, 0.006, 2.2, dur)
    return vel * out

def musicbox(f, dur, vel):
    n = int(min(dur + 1.6, 3.0) * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * np.exp(-t / 1.1)
    out += 0.22 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.35)
    out += 0.06 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.12)
    out *= np.minimum(t / 0.002, 1.0)
    return vel * out

def kalimba(f, dur, vel):
    n = int(min(dur + 1.2, 2.6) * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.85)
    out += 0.12 * np.sin(2 * np.pi * f * 5.95 * t) * np.exp(-t / 0.05)
    out += 0.08 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.3)
    out *= np.minimum(t / 0.003, 1.0)
    return vel * out

buf = np.zeros(N)

def put(sig, at):
    """Adds `sig` at `at` s, wrapping past the end of the loop."""
    i = int(round(at * SR)) % N
    while len(sig):
        k = min(len(sig), N - i)
        buf[i:i + k] += sig[:k]
        sig = sig[k:]
        i = 0

def human(at, vel):
    return at + rng.normal(0, 0.006), vel * (1 + rng.normal(0, 0.07))

def render(style):
    for b, name in enumerate(PROG):
        notes = CHORDS[name]
        t0 = b * BAR
        if style == 'piano':
            for beat, vel in ((0, 0.16), (2, 0.10)):  # the chord on 1, softer again on 3, rolled a little
                for k, m in enumerate(notes):
                    at, v = human(t0 + beat * BEAT + k * 0.025, vel)
                    put(epiano(hz(m), 2 * BEAT, v), at)
        elif style == 'box':
            at, v = human(t0, 0.22)  # just the root, low and soft
            put(musicbox(hz(notes[0] + 12), BAR, v), at)
            if b % 2:
                at, v = human(t0 + 2 * BEAT, 0.14)
                put(musicbox(hz(notes[1] + 12), BAR, v), at)
        else:  # kalimba: the chord as a slow arpeggio in eighths, up and back
            order = [0, 1, 2, 3, 2, 1, 2, 3]
            for k, j in enumerate(order):
                at, v = human(t0 + k * BEAT / 2, 0.11 if k else 0.15)
                put(kalimba(hz(notes[j] + 12), BEAT, v), at)
    for b, beat, m, beats in MELODY:
        at, v = human(b * BAR + beat * BEAT, 0.30)
        dur = beats * BEAT
        if style == 'piano':
            put(epiano(hz(m), dur, v), at)
        elif style == 'box':
            put(musicbox(hz(m + 12), dur, v * 0.9), at)
        else:
            put(kalimba(hz(m + 12), dur, v * 0.9), at)

def reverb(x, wet, seconds=2.6, decay=0.7):
    """Circular convolution with a soft noise tail: the reverb of the end of the loop rings into its start."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = lowpass(rng.normal(0, 1, n) * np.exp(-t / decay), 3500)  # a dark tail
    ir /= np.sqrt((ir ** 2).sum())
    h = np.zeros(N)
    h[:n] = ir
    y = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(h), N)
    return (1 - wet) * x + wet * y * (np.abs(x).max() / (np.abs(y).max() + 1e-12))

def lowpass(x, fc):
    """Zero-phase-ish low-pass in the frequency domain (smooth roll-off), for the reverb tail."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    X /= np.sqrt(1 + (f / fc) ** 4)
    return np.fft.irfft(X, n)

def main():
    style, out = sys.argv[1], sys.argv[2]
    pad = float(sys.argv[3]) if len(sys.argv) > 3 else 0.15
    if style not in ('piano', 'box', 'kalimba'):
        sys.exit('style: piano | box | kalimba')
    render(style)
    wet = {'piano': 0.30, 'box': 0.38, 'kalimba': 0.35}[style]
    y = reverb(buf, wet)
    y /= np.abs(y).max() + 1e-12
    y *= 0.7
    p = int(round(pad * SR))
    y = np.concatenate([y[-p:], y, y[:p]])
    pcm = (np.clip(y, -1, 1) * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

if __name__ == '__main__':
    main()
