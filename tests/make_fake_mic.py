"""Writes tests/fixtures/fake-mic.wav: speech-like bursts (2.5 s) and 3.5 s pauses, repeating.
Chrome plays it as the microphone (--use-file-for-fake-audio-capture)."""
import wave, struct, random, math, os
sr = 48000; out = []; random.seed(1)
for _ in range(60):
    for i in range(int(sr * 2.5)):
        env = 0.5 + 0.5 * math.sin(2 * math.pi * 4 * i / sr)
        out.append(int(9000 * env * (random.random() * 2 - 1) * 0.7 + 6000 * env * math.sin(2 * math.pi * 180 * i / sr)))
    out += [int(random.random() * 60 - 30) for _ in range(int(sr * 3.5))]
os.makedirs('tests/fixtures', exist_ok=True)
w = wave.open('tests/fixtures/fake-mic.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
w.writeframes(b''.join(struct.pack('<h', max(-32768, min(32767, x))) for x in out)); w.close()
print('wrote tests/fixtures/fake-mic.wav')
