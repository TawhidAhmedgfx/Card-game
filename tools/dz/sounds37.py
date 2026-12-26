# 3.7: the opening with the logo, a quiet ending for who lost, the ship passing by, the jump. All calculated here, no recording. python3 tools/dz/sounds37.py -> dzpack/show.sfx
import json, struct, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; rng = np.random.default_rng(37)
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
def hall(x, d=1.6, w=.3): h = filt(noise(d), 200, 5200) * np.exp(-t(d) / (d * .24)); h /= np.sqrt((h ** 2).sum()); return np.pad(x, (0, len(h) - 1)) + w * fftconvolve(x, h)
thump = lambda f0, f1, d, k: np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t(d) / (k * .5))) / SR) * np.exp(-t(d) / k)
bell = lambda f, d, k, v=1.: v * sum(a * np.sin(2 * np.pi * f * m * t(d) + p) * np.exp(-t(d) / (k / m ** .6)) for m, a, p in ((1, 1, 0), (2.01, .5, 1), (2.76, .5, 2), (5.4, .22, .5), (8.9, .1, 1.5)))
key = lambda n, d, k, v=1.: v * sum(a * np.sin(2 * np.pi * 440 * 2 ** ((n - 69) / 12) * m * t(d)) * np.exp(-t(d) / (k / m ** .7)) for m, a in ((1, 1), (2, .38), (3, .16), (4, .07))) * np.minimum(1, t(d) / .008)
pad = lambda n, d, v=1.: v * sum(np.sin(2 * np.pi * 440 * 2 ** ((n - 69 + c) / 12) * t(d) + p) for c, p in ((-.07, 0), (.06, 1), (0, 2))) / 3 * np.sin(np.pi * t(d) / d) ** .7
def sweep(d, f0, f1, q=.35):  # noise whose middle moves
    x = noise(d); o = np.zeros_like(x); n = 24
    for i in range(n): f = f0 * (f1 / f0) ** ((i + .5) / n); w = np.exp(-(((t(d) / d) * n - i - .5) / 1.1) ** 2); o += filt(x, f * (1 - q), f * (1 + q)) * w
    return o
S = {}
def put(n, x, rms, kb=80): x = x / max(1e-9, np.sqrt(np.mean(x[np.abs(x) > .02 * np.abs(x).max()] ** 2))) * rms; p = np.abs(x).max(); x = np.tanh(x / .9) * .9 if p > .9 else x; S[n] = (x, kb)
# the logo: sparks run for 1.3 seconds, the ring closes with a hit, light glides across
fizz = filt(noise(1.35), 2500, 11000) * (t(1.35) / 1.35) ** 1.6 * (.55 + .45 * np.sign(np.sin(2 * np.pi * 23 * t(1.35) + 3 * np.sin(9 * t(1.35))))) * .5
sp = mix(*[(1.3 * rng.random() ** .6, filt(noise(.03), 2500) * np.exp(-t(.03) / .004) * rng.uniform(.4, 1.4)) for _ in range(70)], dur=1.36)
hit = mix((0, thump(150, 38, 1.1, .3) * 2.6), (0, filt(noise(.5), 120, 4500) * np.exp(-t(.5) / .06) * 1.3), (0, bell(196, 1.7, .5, .55)), (.0, bell(293.7, 1.5, .4, .35)), (.012, filt(noise(.2), 3000) * np.exp(-t(.2) / .02) * .8))
put('logo', fade(hall(mix((0, fizz), (0, sp), (.25, sweep(1.1, 180, 1500) * .5 * (t(1.1) / 1.1) ** 2), (1.35, hit), (1.72, sweep(.55, 2600, 7600) * .2 * np.sin(np.pi * t(.55) / .55))), 1.5, .28)[:int(3.3 * SR)], .02, .9), .17, 96)
# who lost: four quiet falling notes over a soft chord
A = mix((0, pad(45, 4.6, .5)), (0, pad(52, 4.6, .4)), (0, pad(60, 4.4, .3)), *[(.15 + i * .62, key(n, 3.2, 1.1, .8 - .1 * i)) for i, n in enumerate((76, 72, 71, 64))], (2.7, key(57, 2.2, 1.2, .5)))
put('m_lose', fade(hall(A, 2.2, .35)[:int(5.4 * SR)], .05, 1.8), .1, 80)
# the ship passes: a deep rumble that comes and goes and falls in pitch
d = 4.2; T = t(d); near = np.exp(-((T - 1.9) / .95) ** 2); f = 52 - 9 / (1 + np.exp(-(T - 1.9) * 4)); hum = sum(a * np.sin(2 * np.pi * np.cumsum(f * m) / SR + 2 * m) for m, a in ((1, 1), (1.5, .5), (2.02, .5), (3.1, .22)))
put('shippass', fade((filt(noise(d), 40, 420) * 2.2 + hum * .8 + filt(noise(d), 500, 2600) * .22 * near) * (.18 + near), .3, .7), .16, 64)
# the moment of the jump: everything is drawn in, then the air takes them
put('leap', fade(mix((0, sweep(.7, 300, 1800) * (t(.7) / .7) ** 2 * .8), (.68, thump(120, 34, .9, .25) * 1.6), (.68, sweep(1.5, 1600, 260) * np.exp(-t(1.5) / .5))), .01, .6), .15, 72)
head, body = {}, b''
for n, (x, kb) in S.items():
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', '-ar', '44100', '/tmp/one.mp3', '-y'], input=x.astype('<f4').tobytes()); assert not r.returncode
    b = open('/tmp/one.mp3', 'rb').read()
    if n == 'logo': open('src/dz/art/logo.mp3', 'wb').write(b); continue  # travels with the app: it is heard before the pack is there
    head[n] = [len(body), len(b)]; body += b; print(n, f'{len(x) / SR:.2f} s', len(b))
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open('dzpack/show.sfx', 'wb').write(struct.pack('<I', len(h)) + h + body); print('show.sfx', 4 + len(h) + len(body))
