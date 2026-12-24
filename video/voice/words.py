"""Finds when every word of the script is said, on this PC, and writes public/voice/words.json.
Usage: uv run --with faster-whisper python voice/words.py"""
import difflib, json, re, subprocess
import numpy as np
from faster_whisper import WhisperModel

lines = re.findall(r"\{ say: '(.*?)'(?:,| \})", open('src/lines.ts', encoding='utf8').read())
key = lambda w: re.sub(r'[^a-z0-9]', '', w.lower().replace('five', '5'))
model = WhisperModel('medium.en', device='cpu', compute_type='int8', cpu_threads=8)
out = []
for n, say in enumerate(lines, 1):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'public/voice/{n:02d}.wav', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    segs, _ = model.transcribe(x, language='en', word_timestamps=True, condition_on_previous_text=False, initial_prompt='SignOS, Sign-Speak, IRIS 5, ASL, Notepad.')
    heard = [w for s in segs for w in s.words]
    script = say.split(' ')
    times = [None] * len(script)
    for tag, a, b, c, d in difflib.SequenceMatcher(None, [key(w) for w in script], [key(w.word) for w in heard], autojunk=False).get_opcodes():
        if tag == 'equal' or b - a == d - c:
            for i in range(b - a): times[a + i] = [round(float(heard[c + i].start), 2), round(float(heard[c + i].end), 2)]
        if tag != 'equal': print(f'line {n}: script "{" ".join(script[a:b])}", heard "{"".join(w.word for w in heard[c:d]).strip()}"')
    print(f'{n:02d}', ''.join(w.word for w in heard))
    out.append(times)
json.dump(out, open('public/voice/words.json', 'w'))
print('words without a time:', sum(t is None for l in out for t in l))
