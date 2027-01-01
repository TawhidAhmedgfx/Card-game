"""Sounds of সুন্দর বন জঙ্গল -> out/bon.sfx. Run in the working folder. ak.mp3: recorded and supplied by Tawhid (single shots, a burst, a reload). Animals: Freesound, all CC0, see CREDITS.md. Small things are taken over from the pack of Dead Zone (argument 1: dzpack/sounds.sfx, 2: ak.mp3)."""
import sys, json, struct, subprocess, numpy as np
SR = 44100; OUT = {}
def load(f, a=0, b=None): x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy(); return x[int(a * SR):None if b is None else int(b * SR)]
def fade(x, i=.004, o=.05): x = x.copy(); n, m = max(1, int(i * SR)), max(1, int(o * SR)); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def norm(x, p=.89): return x * p / (np.abs(x).max() + 1e-9)
def band(x, lo=0, hi=1e9): X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4); return np.fft.irfft(X, len(x)).astype(np.float32)
def pitch(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x).astype(np.float32)
def put(n, x, rate='96k'): r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', rate, '-map_metadata', '-1', '-f', 'mp3', '-'], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), capture_output=True); OUT[n] = r.stdout; print(n, f'{len(x) / SR:.2f}s', len(r.stdout))
S = lambda i, a=0, b=None: load(f'snd/{i}.mp3', a, b)
# --- the AK of Tawhid: three single shots, eight shots out of the burst with the echo behind them, the end of the burst, the reload ---
A = sys.argv[2]
def onset(t, w=.06): x = load(A, t - w, t + w); n = 64; e = np.array([np.abs(x[i:i + n]).max() for i in range(0, len(x) - n, n)]); return t - w + np.argmax(e > e.max() * .35) * n / SR - .002
for i, t in enumerate((.43, 1.32, 2.28)): t = onset(t); put(f'ak{i + 1}', fade(norm(load(A, t, t + .84)), .001, .25), '128k')
for i in range(8): t = onset(5.03 + i * .1103, .03); put(f'akb{i + 1}', fade(norm(load(A, t, t + .2), .86), .001, .1), '128k')
t = onset(7.235, .03); put('akend', fade(norm(load(A, t, t + .85), .86), .001, .3), '128k'); put('akload', fade(norm(load(A, 8.1, 9.95), .8), .01, .1), '128k')
# --- the sniper: a real shot, the same one deeper, a falling bass one feels in the chest, and the jungle that answers ---
s = S(514228, .02, 2.6); n = int(3.0 * SR); m = np.zeros(n, np.float32); tt = np.arange(n) / SR; q = norm(s); m[:len(q)] += q * .8; d = norm(pitch(band(s, 0, 2500), .62)); k = min(n, len(d)); m[:k] += d[:k] * .9
f = 34 + 70 * np.exp(-tt * 9); m += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3.4) * 1.15 * np.minimum(1, tt * 400); g = np.random.default_rng(3); tail = band(g.normal(0, 1, n).astype(np.float32), 50, 700); m += norm(tail) * .28 * np.exp(-tt * 1.7) * np.minimum(1, tt * 9)
for dt, v in ((.21, .3), (.47, .2), (.83, .12)): e = band(m, 60, 900); z = int(dt * SR); m[z:] += e[:-z] * v
put('sniper', fade(norm(np.tanh(m * 1.9), .97), .0005, .6), '160k')
# --- animals ---
put('tiger1', fade(norm(band(S(263115, 1.1, 4.4), 60)), .03, .4)); put('tiger2', fade(norm(band(S(571288, .08, 1.15), 50)), .01, .1)); put('tiger3', fade(norm(band(S(811790), 50)), .01, .1)); put('panther1', fade(norm(S(439280, 15, 18.2)), .05, .3)); put('panther2', fade(norm(S(439280, 62.2, 64)), .05, .2))
put('elephant1', fade(norm(S(527845)), .01, .1)); put('elephant2', fade(norm(S(507467, 1.4, 3.1)), .02, .2)); put('elephant3', fade(norm(S(819668, 5, 7.6)), .05, .3)); put('bear1', fade(norm(band(S(763026, 2.9, 4.9), 50)), .04, .2)); put('bear2', fade(norm(band(pitch(S(439441, .1, 2), .85), 40)), .03, .2))
put('croc1', fade(norm(band(pitch(S(825609, .05, 2.6), .8), 40)), .02, .3)); put('croc2', fade(norm(S(675513, 1.6, 4.9), .7), .1, .4)); put('boar1', fade(norm(S(233177, .18, .5)), .01, .08)); put('boar2', fade(norm(S(352698, .9, 2.9)), .02, .15)); put('boar3', fade(norm(S(842313)), .01, .1))
put('deer1', fade(norm(band(S(696776), 150)), .01, .08)); x = S(569926, 2.8, 3.7); put('deer2', fade(norm(band(x, 300, 7000)), .03, .2)); put('rhino1', fade(norm(S(350424, .1, 2.2)), .03, .2)); put('rhino2', fade(norm(S(350424, 7.6, 10.4)), .03, .3))
put('cobra1', fade(norm(band(S(553374, .8, 3.3), 400), .7), .15, .3)); put('cobra2', fade(norm(band(S(540162, .9, 1.9), 400), .7), .02, .2)); put('lizard1', fade(norm(pitch(band(S(252768, .9, 3), 300), .7), .7), .1, .3)); put('bird1', fade(norm(S(241032, .1, 1.2)), .01, .2)); put('bird2', fade(norm(S(532180, 1.1, 2.9)), .01, .3))
# --- hits, weight, water, money ---
for i, a in enumerate((.15, .55, 1.25)): put(f'thump{i + 1}', fade(norm(S(423301, a, a + .32), .8), .002, .1))
put('fall', fade(norm(S(504626, .45, 1.1)), .005, .2)); put('fallbig', fade(norm(band(pitch(S(504626, .45, 1.2), .6), 0, 2500)), .005, .3)); put('splashbig', fade(norm(S(442773, 0, 1.7), .8), .01, .4)); put('cash', fade(norm(S(209578, .15, 1.6), .75), .01, .3)); put('wave', fade(norm(S(441593, .05, 4)), .005, 1.))
def loop(x, c=1.5): k = int(c * SR); w = np.linspace(0, 1, k); y = x[:-k].copy(); y[:k] = y[:k] * np.sqrt(w) + x[-k:] * np.sqrt(1 - w); return y
put('jungle', loop(norm(S(479573, 18, 58), .6)), '80k'); put('river', loop(norm(S(548373, 2, 15), .5)), '64k')
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4 + n])
for k, (a, l) in J.items():
    if k in 'gun_m4 gun_smg gun_shotgun gun_lmg gun_pistol magout magin bolt empty shell hit_wood hit_soil hit_water headhit hitmark killmark youdie swap getammo jump land buy coins heart bandage alert ping'.split() or k.rstrip('0123456789') in ('flesh', 'hurt', 'step_soil', 'step_grass', 'step_water', 'swing'): OUT[k] = b[4 + n + a:4 + n + a + l]
h = {}; at = 0
for k, v in OUT.items(): h[k] = [at, len(v)]; at += len(v)
H = json.dumps(h, separators=(',', ':')).encode(); H += b' ' * (-len(H) % 4); open('out/bon.sfx', 'wb').write(struct.pack('<I', len(H)) + H + b''.join(OUT.values())); print('bon.sfx', at)
