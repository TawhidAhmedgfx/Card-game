# The ice wall of 3.6: five kinds of sounds, all of them calculated here, no recording. python3 tools/dz/sounds36.py -> dzpack/ice.sfx
import json, struct, subprocess, numpy as np
from scipy.signal import butter, sosfilt
SR = 48000; rng = np.random.default_rng(36)
t = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.normal(0, 1, int(d * SR))
def filt(x, lo=None, hi=None):
    if lo: x = sosfilt(butter(2, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(2, hi, 'low', fs=SR, output='sos'), x)
    return x
def mix(*l, dur=None):
    n = int((dur or max(a + len(x) / SR for a, x in l)) * SR); o = np.zeros(n)
    for a, x in l: i = int(a * SR); x = x[:max(0, n - i)]; o[i:i + len(x)] += x
    return o
def fade(x, a=.001, b=.05): x = x.copy(); i, j = max(1, int(a * SR)), max(1, int(b * SR)); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.linspace(1, 0, j) ** 1.5; return x
thump = lambda f0, f1, d, k: np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t(d) / (k * .5))) / SR) * np.exp(-t(d) / k)
# a splinter of ice rings at a few frequencies that do not belong together, very short
def tick(f, d=.09, k=.016, v=1.): return v * sum(a * np.sin(2 * np.pi * f * m * t(d) + p) * np.exp(-t(d) / (k / m ** .4)) for m, a, p in ((1, 1, 0), (1.73, .6, 1), (2.61, .42, 2), (3.94, .25, .5))) + .35 * v * filt(noise(d), 3500) * np.exp(-t(d) / .004)
def shower(n, d, lo, hi, v=1., first=0, bend=1.6): return mix(*[(first + d * rng.random() ** bend, tick(rng.uniform(lo, hi), v=v * rng.uniform(.25, 1), k=rng.uniform(.008, .03))) for _ in range(n)], dur=first + d + .12)
def crackle(d, n, v=1.): return mix(*[(d * rng.random(), filt(noise(.012), 900, 9000) * np.exp(-t(.012) / .002) * v * rng.uniform(.3, 1)) for _ in range(n)], dur=d + .02)
S = {}
def put(n, x, rms): x = x / max(1e-9, np.sqrt(np.mean(x[np.abs(x) > .02 * np.abs(x).max()] ** 2))) * rms; p = np.abs(x).max(); x = np.tanh(x / .9) * .9 if p > .9 else x; S[n] = x
grow = np.exp(-((t(.42) - .1) / .11) ** 2)
put('iceup', fade(mix((0, filt(noise(.42), 500, 5200) * grow * .8), (0, crackle(.2, 46, 1.5)), (.02, thump(170, 48, .4, .1) * 1.7), (.09, thump(90, 42, .4, .13) * 1.3), (.05, shower(16, .38, 1500, 4600, .55))), .002, .2), .2)
for i, f in enumerate((900, 1080, 760)): put(f'icehit{i + 1}', fade(mix((0, tick(f, .16, .03, .8)), (0, thump(300, 140, .1, .02) * .8), (.0, filt(noise(.05), 1200, 8000) * np.exp(-t(.05) / .008) * .7), (.03, shower(4, .1, 2200, 5200, .4))), .0005, .08), .16)
put('icecrack', fade(mix((0, filt(noise(.09), 500, 9000) * np.exp(-t(.09) / .013) * 1.6), (0, thump(420, 120, .22, .05) * 1.2), (.035, filt(noise(.06), 900, 9000) * np.exp(-t(.06) / .009)), (.05, crackle(.35, 30, .9)), (.04, shower(9, .4, 1300, 3800, .5))), .0005, .2), .18)
put('icebreak', fade(mix((0, filt(noise(.3), 250, 9000) * np.exp(-t(.3) / .05) * 1.7), (0, thump(190, 44, .5, .12) * 2), (.0, shower(60, 1.0, 1100, 5200, .75, 0, 2.2)), (.18, thump(130, 60, .2, .05) * .8), (.31, thump(150, 70, .2, .04) * .6), (.45, thump(120, 60, .2, .04) * .4), (.05, crackle(.9, 60, .8))), .0005, .5), .2)
put('icemelt', fade(mix((0, filt(noise(1.0), 1800, 7000) * np.sin(np.pi * t(1.0)) ** 2 * .3), (.1, shower(10, .8, 700, 1500, .5)), (.0, crackle(.9, 14, .5))), .05, .4), .06)
head, body = {}, b''
for n, x in S.items():
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '44100', '/tmp/one.mp3', '-y'], input=x.astype('<f4').tobytes()); assert not r.returncode
    d = open('/tmp/one.mp3', 'rb').read(); head[n] = [len(body), len(d)]; body += d; print(n, f'{len(x) / SR:.2f} s', len(d))
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open('dzpack/ice.sfx', 'wb').write(struct.pack('<I', len(h)) + h + body); print('ice.sfx', 4 + len(h) + len(body))
