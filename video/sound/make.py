# /// script
# dependencies = ["numpy", "scipy"]
# ///
"""Makes all sound of the film from code, so nothing in it is anyone else's work.
Run in video/: uv run sound/make.py. Writes public/sound. Needs ffmpeg."""
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
OUT = Path("public/sound")
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(5)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda s: np.arange(int(s * SR)) / SR


def band(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x)


def fade(x, a=0.002, r=0.01):
    n, m = int(a * SR), int(r * SR)
    x = x.copy()
    x[..., :n] *= np.linspace(0, 1, n)
    x[..., -m:] *= np.linspace(1, 0, m)
    return x


def string(note, length, bright=0.5):
    """A plucked string (Karplus-Strong)."""
    p = SR / hz(note)
    n = int(p)
    line = band(rng.uniform(-1, 1, n + 400), "low", 1200 + 6000 * bright)[400:]
    line -= line.mean()
    out = np.empty(int(length * SR))
    for i in range(0, len(out), n):
        part = out[i : i + n]
        part[:] = line[: len(part)]
        line = 0.4975 * (line + np.roll(line, 1))
    return fade(out / (np.abs(out).max() + 1e-9), 0.001, 0.05)


def bell(note, length, hard=1.0, decay=0.5):
    """A soft electric piano (one sine bends another)."""
    t, f = T(length), hz(note)
    return fade(np.sin(2 * np.pi * f * t + hard * np.exp(-t / 0.18) * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t / decay), 0.004, 0.03)


def wood(f, length=0.09, noise=0.3):
    t = T(length)
    body = np.sin(2 * np.pi * f * t * (1 + 0.25 * np.exp(-t / 0.006))) * np.exp(-t / (length / 4.5))
    return fade(body + noise * band(rng.standard_normal(len(t)), "high", 2500) * np.exp(-t / 0.004), 0.0005, 0.01)


def air(length, f0, f1, peak=0.5):
    n = int(length * SR)
    p = np.linspace(0, 1, n)
    noise, out = rng.standard_normal(n), np.zeros(n)
    for i, f in enumerate(np.geomspace(f0, f1, 24)):
        near = np.clip(1 - np.abs(p * 23 - i), 0, 1)
        out += band(noise, "band", [f * 0.7, f * 1.4]) * near
    return out * np.where(p < peak, (p / peak) ** 2, ((1 - p) / (1 - peak)) ** 1.6)


def room(x, wet=0.25, length=1.4):
    x = np.atleast_2d(x)
    x = np.vstack([x, x]) if len(x) == 1 else x
    t = T(length)
    out = np.zeros((2, x.shape[1] + len(t) - 1))
    for c in range(2):
        tail = band(rng.standard_normal(len(t)), "low", 4500) * np.exp(-t / (length / 5))
        out[c] = fftconvolve(x[c], tail / np.sqrt((tail**2).sum()))
        out[c] *= wet
        out[c, : x.shape[1]] += x[c]
    return out


def save(name, x, peak=0.8):
    x = np.atleast_2d(x)
    x = x / np.abs(x).max() * peak
    wavfile.write(OUT / f"{name}.wav", SR, (x.T * 32767).astype(np.int16))


def mix(*parts):
    """(second, gain, sound) parts on one track."""
    n = max(int(at * SR) + len(s) for at, _, s in parts)
    out = np.zeros(n)
    for at, gain, s in parts:
        i = int(at * SR)
        out[i : i + len(s)] += gain * s
    return out


# Effects. They share the notes of the music: D major.
save("key", mix((0, 1, wood(420, 0.08, 0.6)), (0.055, 0.4, wood(620, 0.05, 0.5))))
save("mouse", mix((0, 1, wood(1500, 0.03, 0.9)), (0.07, 0.6, wood(1900, 0.025, 0.9))))
save("mic", room(mix((0, 1, bell(74, 0.5, 0.4, 0.12)), (0.09, 0.8, bell(78, 0.5, 0.4, 0.12))), 0.15))
save("bump", room(mix((0, 1, wood(150, 0.22, 0.15)), (0.0, 0.5, wood(95, 0.3, 0.05))), 0.12, 0.7))
save("air", room(air(0.75, 350, 1900, 0.55), 0.2, 0.9), 0.6)
save("air-down", room(air(0.7, 1700, 300, 0.35), 0.2, 0.9), 0.6)
save("lid", mix((0, 0.25, air(0.8, 250, 900, 0.6)), (0.78, 1, wood(240, 0.09, 0.4))))
save("pop", room(wood(560, 0.1, 0.12), 0.12, 0.6))
save("ask", room(mix((0, 0.9, bell(69, 0.8, 0.5, 0.2)), (0.11, 1, bell(74, 0.9, 0.5, 0.25))), 0.2))
save("done", room(mix((0, 0.8, bell(74, 0.8, 0.6, 0.2)), (0.09, 0.8, bell(78, 0.8, 0.6, 0.22)), (0.18, 1, bell(81, 1.2, 0.6, 0.35))), 0.25))
save("no", room(mix((0, 1, bell(62, 0.5, 0.5, 0.14)), (0.13, 0.9, bell(61, 0.7, 0.5, 0.18))), 0.15))
save("hold", fade(np.sin(2 * np.pi * np.cumsum(np.linspace(220, 330, int(1.0 * SR))) / SR) * np.linspace(0.15, 1, int(1.0 * SR)), 0.05, 0.06), 0.5)
for i, n in enumerate([62, 64, 66, 69, 71, 74, 76, 78, 81]):
    save(f"note-{i}", mix((0, 1, wood(hz(n + 12), 0.1, 0.25)), (0, 0.6, bell(n + 12, 0.25, 0.3, 0.07))))

# The music: three layers on one clock. Sound.tsx sets how loud each one is, so it can grow with the film.
BPM, BARS = 116, 80
BEAT = 60 / BPM
LONG = BARS * 4 * BEAT + 3
N = int(LONG * SR)
# D, A, B minor, G: every note of a chord, and its bass.
CHORDS = [([62, 66, 69, 74], 38), ([61, 64, 69, 73], 33), ([62, 66, 71, 74], 35), ([62, 67, 71, 74], 31)]


class Track:
    def __init__(self):
        self.x = np.zeros((2, N))

    def add(self, s, beat, gain, pan=0.0):
        i = max(int((beat * BEAT + rng.normal(0, 0.003)) * SR), 0)
        s = s[: N - i]
        for c, g in enumerate([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]):
            self.x[c, i : i + len(s)] += s * g * gain


def marimba(note):
    t, f = T(0.7), hz(note)
    return fade(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.16) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.035) + 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.012), 0.001, 0.05)


def bubble(f, length=0.11):
    """A round blip that slides up, like a bubble."""
    t = T(length)
    return fade(np.sin(2 * np.pi * np.cumsum(f * (1 + 0.9 * (t / length) ** 2)) / SR) * np.sin(np.pi * t / length) ** 0.7, 0.003, 0.02)


def snap():
    t = T(0.12)
    burst = band(rng.standard_normal(len(t)), "band", [1400, 5200])
    return fade(burst * (np.exp(-t / 0.018) + 0.7 * np.exp(-np.abs(t - 0.012) / 0.004)), 0.0005, 0.02)


def drum():
    t = T(0.28)
    return fade(np.sin(2 * np.pi * np.cumsum(48 + 95 * np.exp(-t / 0.022)) / SR) * np.exp(-t / 0.09), 0.001, 0.03)


def bass(note, beats):
    t, f = T(BEAT * beats), hz(note)
    tone = np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) + 0.16 * np.sin(6 * np.pi * f * t)
    return fade(tone * np.exp(-t / 0.28), 0.004, 0.03)


soft, plucks, low = Track(), Track(), Track()
# Steps of the chord, by beat. Four bars make the tune, and the last bar of eight answers it.
TUNE = [
    [(0, 3), (0.75, 2), (1.5, 3), (2, 5), (3, 4), (3.5, 3)],
    [(0, 3), (0.75, 2), (1.5, 3), (2.5, 4), (3, 3)],
    [(0, 5), (0.75, 4), (1.5, 3), (2, 4), (3, 3), (3.5, 2)],
    [(0, 3), (0.5, 4), (1, 5), (2, 4), (2.75, 3), (3.5, 4)],
]
ANSWER = [(0, 5), (0.5, 5), (1.5, 4), (2, 3), (2.5, 4), (3, 5), (3.5, 6)]
hits = [snap() for _ in range(3)]
kick = drum()
for bar in range(BARS):
    chord, root = CHORDS[bar % 4]
    at = bar * 4
    ladder = chord + [n + 12 for n in chord]
    for b in (0.5, 1.5, 2.5, 3.5):  # short chords between the beats make it bounce
        for k, n in enumerate(chord[:3]):
            soft.add(bell(n, 0.32, 0.7, 0.13), at + b, 0.16, (k - 1) * 0.35)
    for k, n in enumerate(chord):
        soft.add(bell(n - 12, 2.0, 0.3, 0.9), at, 0.09, (k - 1.5) * 0.3)
    for b, step in ANSWER if bar % 8 == 7 else TUNE[bar % 4]:
        plucks.add(marimba(ladder[step] + (12 if ladder[step] < 72 else 0)), at + b, 0.34 * rng.uniform(0.85, 1.05), 0.3 * np.sin(bar * 1.3 + b))
    if bar % 2:
        for k in range(3):
            plucks.add(bubble(hz(chord[k + 1] + 12)), at + 3.25 + k * 0.25, 0.13, 0.5 - k * 0.5)
    for b, beats, up in [(0, 0.9, 0), (1.5, 0.45, 12), (2, 0.9, 0), (3, 0.45, 7), (3.5, 0.45, 12)]:
        low.add(bass(root + up, beats), at + b, 0.36)
    for b in range(4):
        low.add(kick, at + b, 0.42 if b % 2 == 0 else 0.26)
    for b in (1, 3):
        low.add(hits[rng.integers(3)], at + b, 0.2, -0.1)
    for b in range(8):
        low.add(band(rng.standard_normal(int(0.05 * SR)), "high", 7000) * np.exp(-T(0.05) / 0.011), at + b / 2, 0.05 if b % 2 else 0.02, 0.25)
for name, track, wet in [("soft", soft, 0.2), ("plucks", plucks, 0.22), ("low", low, 0.05)]:
    x = room(track.x, wet, 1.8)[:, :N]
    x = np.stack([band(c, "high", 35 if name == "low" else 140) for c in x])
    save(f"music-{name}", fade(x, 0.01, 2.5), 0.7)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(OUT / f"music-{name}.wav"), "-c:a", "aac", "-b:a", "192k", str(OUT / f"music-{name}.m4a")], check=True)
    (OUT / f"music-{name}.wav").unlink()
print(f"{LONG:.0f} seconds of music,", len(list(OUT.iterdir())), "files")
