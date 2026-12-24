"""Cuts one long take into public/voice/01.wav to 11.wav. Usage: uv run --with numpy --with scipy python voice/cut.py out/voice/clean.wav voice/cuts.json

cuts.json has the start and end of every line in seconds, and `drop`, short pieces to take out."""
import json, subprocess, sys
import numpy as np
from scipy.io import wavfile

take, cuts = sys.argv[1], json.load(open(sys.argv[2]))
R = 48000
# Run voice/clean.py first: it leaves only the voice. Here: rumble off, and quiet words closer to loud ones. Then one loudness for the whole take, so lines keep their level.
clean = 'highpass=f=75,acompressor=threshold=-24dB:ratio=2.2:attack=8:release=140:makeup=1,equalizer=f=3500:t=q:w=1:g=1.5,volume={}dB,alimiter=limit=0.8:level=false'
def run(gain):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', take, '-ac', '1', '-ar', str(R), '-af', clean.format(gain), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()
def loud(x):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
    return float(p.rsplit('I:', 1)[1].split('LUFS')[0])
speech = lambda x: np.concatenate([x[int(a * R):int(b * R)] for a, b in cuts['lines']])
def hush(x):
    """Silence wherever nobody speaks. Speech opens at -34 dB and stays open down to -46, with room for soft starts and endings."""
    step = int(0.01 * R)
    level = 20 * np.log10(np.sqrt((x[:len(x) // step * step].reshape(-1, step) ** 2).mean(1)) + 1e-9)
    level = np.convolve(level, np.ones(3) / 3, 'same')
    on, a = np.zeros(len(level), bool), 0
    for i in range(len(level) + 1):
        if i < len(level) and level[i] > -46: continue
        if i - a >= 5 and level[a:i].max() > -34: on[max(0, a - 6):i + 12] = True
        a = i + 1
    gain = np.convolve(np.repeat(on, step).astype(np.float32), np.ones(4 * step) / (4 * step), 'same')
    print(f'silent for {100 * (1 - speech(np.repeat(on, step).astype(np.float32)).mean()):.0f}% of the lines')
    return x[:len(gain)] * gain
x = hush(run(-16 - loud(speech(run(0)))))
print('speech at', loud(speech(x)), 'LUFS, peak', round(float(np.abs(x).max()), 2))
for n, (a, b) in enumerate(cuts['lines'], 1):
    piece, at = np.zeros(0, np.float32), a
    for c, d in [q for q in cuts['drop'] if a < q[0] < b] + [(b, None)]:
        part = x[int(at * R):int(c * R)].copy()
        f = int(0.008 * R)
        if len(piece):
            ramp = np.linspace(0, 1, f, dtype=np.float32)
            piece[-f:] = piece[-f:] * (1 - ramp) + part[:f] * ramp
            part = part[f:]
        piece, at = np.concatenate([piece, part]), d
    i, o = int(0.02 * R), int(0.09 * R)
    piece[:i] *= np.linspace(0, 1, i); piece[-o:] *= np.linspace(1, 0, o)
    wavfile.write(f'public/voice/{n:02d}.wav', R, (piece * 32767).astype(np.int16))
    print(f'{n:02d} {len(piece) / R:.2f} s')
