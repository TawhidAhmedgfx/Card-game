"""Leaves, grass and palm fronds, drawn by ourselves leaf by leaf. One picture with 4 x 4 fields, colour + see-through."""
import cairocffi as C, numpy as np, math, random, cv2, subprocess, os
N = 512; R = random.Random(5)
def mixc(a, b, t): return tuple(x * (1 - t) + y * t for x, y in zip(a, b))
def leaf(c, x, y, ang, L, W, col, light=1.0, tip=1.6, veins=6, bend=0.0, rib=.25, hole=0):
    """one leaf from its stem at x,y; ang 0 = up"""
    c.save(); c.translate(x, y); c.rotate(ang); n = 14; pts = []
    for i in range(n + 1):
        t = i / n; w = W / 2 * math.sin(math.pi * min(1, t ** .8)) ** .9 * (1 - t ** 4 * (tip - 1)); pts.append((t, max(w, .2)))
    bx = lambda t: bend * L * t * t
    for s in (-1, 1):
        c.move_to(0, 0)
        for t, w in pts: c.line_to(bx(t) + s * w, -t * L)
        for t, w in reversed(pts): c.line_to(bx(t), -t * L)
        c.close_path(); k = light * (1.0 if s > 0 else .78); g = C.LinearGradient(0, 0, 0, -L); a = mixc(col, (.02, .05, .01), .25); b = mixc(col, (.75, .85, .35), .1 * light)
        g.add_color_stop_rgb(0, *(min(1, v * k) for v in a)); g.add_color_stop_rgb(.5, *(min(1, v * k) for v in col)); g.add_color_stop_rgb(1, *(min(1, v * k) for v in b)); c.set_source(g); c.fill()
    lc = mixc(col, (.8, .9, .5), rib + .15); c.set_source_rgba(*(min(1, v * light) for v in lc), .75); c.set_line_width(max(.7, W * .05)); c.move_to(0, 0)
    for t, _ in pts: c.line_to(bx(t), -t * L * .97)
    c.stroke(); c.set_line_width(max(.35, W * .018)); c.set_source_rgba(*(min(1, v * light) for v in lc), .4)
    for i in range(1, veins + 1):
        t = i / (veins + 1); w = pts[int(t * n)][1]
        for s in (-1, 1): c.move_to(bx(t), -t * L); c.line_to(bx(t) + s * w * .9, -t * L - w * .75); c.stroke()
    for _ in range(hole): t = R.uniform(.2, .8); c.set_operator(C.OPERATOR_DEST_OUT); c.arc(bx(t) + R.uniform(-W, W) * .3, -t * L, R.uniform(1, 3), 0, 7); c.set_source_rgba(0, 0, 0, 1); c.fill(); c.set_operator(C.OPERATOR_OVER)
    c.restore()
def surf(w=N, h=N): s = C.ImageSurface(C.FORMAT_ARGB32, w, h); return s, C.Context(s)
def out(s): w, h = s.get_width(), s.get_height(); a = np.frombuffer(bytes(s.get_data()), np.uint8).reshape(h, w, 4).astype(np.float32); al = a[:, :, 3:] / 255; a[:, :, :3] = np.where(al > .003, a[:, :, :3] / np.maximum(al, .003), 0); return a.clip(0, 255)
def twig(c, pts, w, col=(.2, .15, .09)):
    c.set_source_rgb(*col); c.set_line_cap(C.LINE_CAP_ROUND)
    for i in range(len(pts) - 1): c.set_line_width(w * (1 - i / len(pts) * .7)); c.move_to(*pts[i]); c.line_to(*pts[i + 1]); c.stroke()
def cluster(cols, n, L, W, droop=.4, spread=.46, tip=1.6, veins=6, flowers=None, layers=3):
    s, c = surf(); cx = cy = N / 2
    for lay in range(layers):
        k = .42 + .58 * lay / max(1, layers - 1)
        for b in range(7):
            a = b / 7 * 6.283 + R.uniform(-.4, .4) + lay * .5; r = N * spread * R.uniform(.55, .95); p = [(cx + math.cos(a) * r * t, cy + math.sin(a) * r * t + droop * 40 * t * t) for t in (0, .35, .7, 1)]
            twig(c, p, 5, tuple(v * k for v in (.24, .18, .11)))
            for i in range(n):
                t = R.uniform(.18, 1.02); q = min(2, int(t * 3)); f = t * 3 - q; x = p[q][0] * (1 - f) + p[q + 1][0] * f; y = p[q][1] * (1 - f) + p[q + 1][1] * f; side = R.choice((-1, 1)); an = a + math.pi / 2 + side * R.uniform(.35, 1.25); an = an + (math.pi - an) * droop * R.uniform(.2, .7) if droop else an
                l = L * R.uniform(.7, 1.15); ex, ey = x + math.sin(an) * l, y - math.cos(an) * l
                if not (4 < ex < N - 4 and 4 < ey < N - 4): continue
                leaf(c, x, y, an, l, W * R.uniform(.8, 1.15), mixc(R.choice(cols), R.choice(cols), R.random()), k * R.uniform(.8, 1.18), tip, veins, R.uniform(-.12, .12), hole=int(R.random() < .08))
            if flowers and lay >= 1:
                for _ in range(flowers):
                    t = R.uniform(.5, 1); x = cx + math.cos(a) * r * t + R.uniform(-26, 26); y = cy + math.sin(a) * r * t + R.uniform(-26, 26); fc = R.choice([(.85, .12, .04), (.95, .25, .05), (.8, .06, .05)])
                    for e in range(5): leaf(c, x, y, e * 1.257 + R.random(), 13, 10, fc, k * R.uniform(.85, 1.2), 1, 0, 0, .1)
    return out(s)
def feather(cols, flowers):
    s, c = surf(); cx = cy = N / 2
    for lay in range(3):
        k = .45 + .27 * lay
        for b in range(9):
            a = b / 9 * 6.283 + R.uniform(-.3, .3); r = N * R.uniform(.34, .47); x1, y1 = cx + math.cos(a) * r, cy + math.sin(a) * r; twig(c, [(cx, cy), (x1, y1)], 3, tuple(v * k for v in (.2, .22, .1)))
            for i in range(9):
                t = .2 + .8 * i / 9; x, y = cx + (x1 - cx) * t, cy + (y1 - cy) * t
                for sd in (-1, 1):
                    an = a + math.pi / 2 + sd * 1.15; l = 62 * math.sin(math.pi * (.15 + .8 * t)) ; col = mixc(R.choice(cols), R.choice(cols), R.random())
                    for j in range(12): q = (j + 1) / 12; px, py = x + math.sin(an) * l * q, y - math.cos(an) * l * q; [leaf(c, px, py, an + e * 1.1, 10, 4.2, col, k * R.uniform(.8, 1.2), 1, 0, 0, .1) for e in (-1, 1)]
            if lay:
                for _ in range(flowers): x = cx + math.cos(a) * r * R.uniform(.4, 1) + R.uniform(-22, 22); y = cy + math.sin(a) * r * R.uniform(.4, 1) + R.uniform(-22, 22); fc = R.choice([(.82, .1, .03), (.93, .22, .04), (.75, .05, .04)]); [leaf(c, x, y, e * 1.257 + R.random(), 15, 12, fc, k * R.uniform(.85, 1.2), 1, 0, 0, .1) for e in range(5)]
    return out(s)
def frond(w, h, cols, n, ll, lw, stem, droop):
    """palm frond lying along x, stem at the left"""
    s, c = surf(w, h); my = h * .5
    for lay in (0, 1):
        for i in range(n):
            t = (i + R.random() * .5) / n; x = 10 + t * (w - 40); l = ll * math.sin(math.pi * (.14 + .8 * t)) ** .7 * R.uniform(.88, 1.05)
            for sd in (-1, 1): an = math.pi / 2 + sd * (.95 - .55 * t + R.uniform(-.09, .09)); leaf(c, x, my, an, min(l, abs(h / 2 - 4) / max(.2, abs(math.cos(an)))), lw, mixc(cols[0], cols[1], R.random()), (.62 if lay == 0 else 1) * R.uniform(.82, 1.15), 1.2, 0, sd * droop, .3)
    c.set_source_rgb(*stem); c.set_line_width(6); c.move_to(0, my); c.line_to(w * .6, my); c.stroke(); c.set_line_width(3); c.move_to(w * .5, my); c.line_to(w - 40, my); c.stroke(); return out(s)
def banana(w, h):
    s, c = surf(w, h); my = h / 2; n = 60; P = lambda t: h * .43 * math.sin(math.pi * min(1, .06 + t * .95)) ** .55
    for sd in (-1, 1):
        t = .02
        while t < .985:
            d = R.uniform(.012, .06); g = .0025 if R.random() < .5 else .006 * R.random(); x0, x1 = 8 + t * (w - 20), 8 + (t + d) * (w - 20); a, b = P(t), P(min(.999, t + d)); sl = R.uniform(8, 20); col = mixc((.27, .42, .1), (.4, .52, .16), R.random()); k = 1 if sd > 0 else .84; G = C.LinearGradient(0, my, 0, my + sd * a); G.add_color_stop_rgb(0, *(v * k * 1.05 for v in col)); G.add_color_stop_rgb(.8, *(v * k * .85 for v in col)); G.add_color_stop_rgb(1, .42 * k, .36 * k, .14 * k)
            c.set_source(G); c.move_to(x0, my); c.line_to(x0 + sl, my + sd * a * R.uniform(.93, 1)); c.line_to(x1 + sl - g * w, my + sd * b * R.uniform(.93, 1)); c.line_to(x1 + 1, my); c.close_path(); c.fill(); c.set_source_rgba(.75, .85, .4, .16); c.set_line_width(.8)
            for i in range(int(d * 170)): x = x0 + (x1 - x0) * i / max(1, d * 170); c.move_to(x, my); c.line_to(x + sl, my + sd * a * .95); c.stroke()
            t += d + g
    c.set_source_rgb(.56, .62, .3); c.set_line_width(9); c.move_to(0, my); c.line_to(w * .9, my); c.stroke(); return out(s)
def tuft(cols, n, lw, lo, hi, seeds=0, lean=.5):
    s, c = surf()
    for i in range(n):
        k = .5 + .5 * i / n; x = N / 2 + R.gauss(0, .24) * N * .62; x = max(30, min(N - 30, x)); h = N * R.uniform(lo, hi) * (1 - abs(x - N / 2) / N * .7); a = (x - N / 2) / N * lean * 2 + R.gauss(0, .16) * lean; col = mixc(R.choice(cols), R.choice(cols), R.random()); leaf(c, x, N - 1, a, h, lw * R.uniform(.7, 1.3), col, k * R.uniform(.85, 1.15), 1.3, 0, R.uniform(-.25, .25) * lean, .15)
        if seeds and R.random() < seeds:
            tx, ty = x + math.sin(a) * h * .96, N - math.cos(a) * h * .96
            for j in range(26): q = j / 26; leaf(c, tx + math.sin(a) * -q * 90 + R.uniform(-6, 6), ty + q * 80, math.pi + R.uniform(-.8, .8), 13, 6.5, mixc((.72, .56, .2), (.6, .52, .18), R.random()), k * R.uniform(.85, 1.2), 1, 0, 0, .1)
    return out(s)
def pads():
    s, c = surf()
    for lay in range(3):
        for i in range(26):
            a = R.random() * 6.283; r = N * .4 * math.sqrt(R.random()); x, y = N / 2 + math.cos(a) * r, N / 2 + math.sin(a) * r; k = .55 + .22 * lay; rr = R.uniform(24, 42); G = C.RadialGradient(x - 6, y - 6, 2, x, y, rr); col = mixc((.2, .36, .1), (.34, .47, .15), R.random()); G.add_color_stop_rgb(0, *(min(1, v * k * 1.35) for v in col)); G.add_color_stop_rgb(1, *(v * k * .8 for v in col)); c.set_source(G); b = R.random() * 6.3; c.move_to(x, y); c.arc(x, y, rr, b, b + 5.9); c.close_path(); c.fill()
    for i in range(7): x, y = N / 2 + R.uniform(-150, 150), N / 2 + R.uniform(-150, 150); [leaf(c, x, y, e * 1.05 + .2, 20, 12, (.62, .45, .78), R.uniform(.9, 1.15), 1, 0, 0, .2) for e in range(6)]
    return out(s)
def fallen():
    s, c = surf()
    for i in range(46): leaf(c, R.uniform(50, N - 50), R.uniform(50, N - 50), R.random() * 6.3, R.uniform(26, 44), R.uniform(9, 15), R.choice([(.36, .24, .1), (.42, .32, .12), (.28, .17, .08), (.4, .4, .16)]), R.uniform(.7, 1.1), 1.4, 4, R.uniform(-.2, .2))
    return out(s)
G = [(.13, .24, .07), (.18, .3, .08), (.24, .36, .11)]; T = {}
T[0] = cluster(G, 11, 104, 27, .5); T[1] = cluster([(.2, .33, .09), (.27, .42, .12), (.16, .27, .07)], 17, 46, 27, .1, veins=4); T[2] = feather([(.24, .4, .1), (.32, .47, .14)], 9); T[3] = cluster([(.12, .25, .07), (.17, .31, .09), (.22, .37, .1)], 11, 76, 44, .15, veins=7)
T[4] = frond(1024, 512, [(.24, .35, .1), (.36, .44, .14)], 78, 250, 15, (.5, .46, .22), .1); T[6] = banana(1024, 512); T[8] = cluster([(.28, .42, .12), (.36, .47, .16), (.45, .46, .18)], 16, 88, 12, .55, tip=1.2, veins=0); T[9] = tuft([(.24, .36, .09), (.32, .42, .13), (.42, .44, .18)], 74, 15, .35, .93); T[10] = tuft([(.36, .46, .12), (.48, .5, .16), (.3, .42, .1)], 84, 11, .5, .95, .5, .4); T[11] = cluster([(.2, .32, .1), (.3, .42, .15), (.26, .34, .1)], 14, 52, 24, 0, veins=5)
T[12] = tuft([(.4, .42, .18), (.52, .46, .24), (.3, .38, .12)], 44, 12, .4, .95, .35, .8); T[13] = frond(512, 512, [(.16, .29, .08), (.24, .38, .12)], 26, 240, 26, (.42, .45, .2), .12); T[14] = pads(); T[15] = fallen()
A = np.zeros((2048, 2048, 4), np.float32)
for i, t in T.items(): y, x = i // 4 * N, i % 4 * N; A[y:y + N, x:x + t.shape[1]] = t
# colour runs on under the see-through edge, so far away no dark seams appear
rgb, al = A[:, :, :3], A[:, :, 3:] / 255; acc, w = rgb * al, al.copy()
for k in (5, 17, 61): b = cv2.blur(rgb * al, (k, k)); bw = cv2.blur(al, (k, k))[:, :, None]; f = np.where(bw > .001, b / np.maximum(bw, .001), 0); acc = np.where(w > .02, acc, f); w = np.where(w > .02, w, np.where(bw > .001, 1, 0))
col = np.where(al > .02, rgb, acc); n = np.random.default_rng(1).normal(0, 1, (512, 512)).astype(np.float32); n = cv2.resize(cv2.GaussianBlur(n, (0, 0), 1.2), (2048, 2048)); col = col * (1 + n[:, :, None] * .16); O = np.dstack([col, A[:, :, 3]]).clip(0, 255).astype(np.uint8); cv2.imwrite('leaf/atlas.png', O)
subprocess.run(['/home/claude/dz/ktx/bin/ktx', 'create', '--format', 'R8G8B8A8_SRGB', '--assign-oetf', 'srgb', '--generate-mipmap', '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '160', 'leaf/atlas.png', '/home/claude/tash-adda/dzpack/leaves.ktx2'], check=True)
bg = np.float32([190, 170, 150]); v = O[:, :, :3] * (O[:, :, 3:] / 255.) + bg * (1 - O[:, :, 3:] / 255.); cv2.imwrite('/tmp/leaf.jpg', cv2.resize(v.astype(np.uint8), (1300, 1300), interpolation=cv2.INTER_AREA)); print(os.path.getsize('/home/claude/tash-adda/dzpack/leaves.ktx2') // 1024, 'KB')
