"""বেড়া বাজার, the ground of Call Off Bera. Everything here is laid out by ourselves: streets, houses, stalls. python3 map.py <out.npz> <solids.json>
   Space: x to the right, y up, z towards us, metres. Faces are quads of a material; 'big' ones get a place in the light picture, small ones carry their light in the corners."""
import sys, json, math, random
import numpy as np
R = random.Random(71)
MATS = ['p_cream', 'p_lime', 'p_teal', 'p_orange', 'p_pink', 'p_yellow', 'p_white', 'p_blue', 'brick', 'dplaster', 'conc', 'conc2', 'road', 'pave', 'shutter', 'wood', 'metal', 'tin', 'glass', 'flat', 'sign', 'grill', 'tiles']
SIZE = dict(brick=2.2, dplaster=2.6, conc=2.6, conc2=2.8, road=4.2, pave=2.4, shutter=1.1, wood=1.5, metal=2, tin=1.6, glass=2, flat=1, tiles=2)
Q = {m: [] for m in MATS}; SOL = []; PROPS = []
class Fr:  # a place on the ground, turned round the upright axis
    def __init__(s, x=0, y=0, z=0, a=0): s.o = np.array([x, y, z], float); c, n = math.cos(a), math.sin(a); s.m = np.array([[c, 0, n], [0, 1, 0], [-n, 0, c]]); s.a = a
    def p(s, v): return s.m @ np.array(v, float) + s.o
    def at(s, x=0, y=0, z=0, a=0): f = Fr(); f.o = s.p((x, y, z)); f.a = s.a + a; c, n = math.cos(f.a), math.sin(f.a); f.m = np.array([[c, 0, n], [0, 1, 0], [-n, 0, c]]); return f
W0 = Fr()
def quad(f, m, a, b, c, d, uv=None, tint=(1, 1, 1), big=False, low=None, twin=False):
    """a b c d against the clock seen from the front, a and b below. uv: corners, or None for metres. low: tint of the lower corners"""
    P = [f.p(v) for v in (a, b, c, d)]
    if uv is None:
        s = SIZE.get(m, 2.4); U, V = np.array(b, float) - np.array(a, float), np.array(d, float) - np.array(a, float); lu, lv = np.linalg.norm(U), np.linalg.norm(V)
        u0, v0 = (P[0][0] + P[0][2]) / s, P[0][1] / s
        if abs(np.cross(P[1] - P[0], P[3] - P[0])[1]) > .9 * lu * lv: uv = [(p[0] / s, p[2] / s) for p in P]
        else: uv = [(u0, v0), (u0 + lu / s, v0), (u0 + lu / s, v0 + lv / s), (u0, v0 + lv / s)]
    t = [tint] * 4 if low is None else [low, low, tint, tint]; Q[m].append((P, uv, t, big))
    if twin: Q[m].append(([P[1], P[0], P[3], P[2]], [uv[1], uv[0], uv[3], uv[2]], [t[1], t[0], t[3], t[2]], big))
def box(f, m, x, y, z, w, h, d, tint=(1, 1, 1), skip='', big=False, low=None):
    """middle of the foot at x y z. skip: letters of l r t b f(ront, +z) k(back)"""
    a, b, c, e = x - w / 2, x + w / 2, z - d / 2, z + d / 2; t = y + h; k = dict(tint=tint, big=big, low=low)
    if 'f' not in skip: quad(f, m, (a, y, e), (b, y, e), (b, t, e), (a, t, e), **k)
    if 'k' not in skip: quad(f, m, (b, y, c), (a, y, c), (a, t, c), (b, t, c), **k)
    if 'l' not in skip: quad(f, m, (a, y, c), (a, y, e), (a, t, e), (a, t, c), **k)
    if 'r' not in skip: quad(f, m, (b, y, e), (b, y, c), (b, t, c), (b, t, e), **k)
    if 't' not in skip: quad(f, m, (a, t, e), (b, t, e), (b, t, c), (a, t, c), tint=tint, big=big)
    if 'b' not in skip: quad(f, m, (a, y, c), (b, y, c), (b, y, e), (a, y, e), tint=tint, big=big)
def tube(f, m, pts, r, tint=(1, 1, 1), n=6):
    pts = [np.array(p, float) for p in pts]; ring = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); d /= np.linalg.norm(d) + 1e-9; u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(d, u); ring.append([p + r * (math.cos(2 * math.pi * k / n) * u + math.sin(2 * math.pi * k / n) * v) for k in range(n)])
    for a, b in zip(ring, ring[1:]):
        for k in range(n): j = (k + 1) % n; quad(f, m, a[k], b[k], b[j], a[j], uv=[(0, 0), (1, 0), (1, .2), (0, .2)], tint=tint)
def cyl(f, m, x, y, z, r, h, tint=(1, 1, 1), n=14, top=True):
    c = [(x + r * math.sin(2 * math.pi * k / n), z + r * math.cos(2 * math.pi * k / n)) for k in range(n)]
    for k in range(n):
        a, b = c[k], c[(k + 1) % n]; quad(f, m, (a[0], y, a[1]), (b[0], y, b[1]), (b[0], y + h, b[1]), (a[0], y + h, a[1]), uv=[(k / n * 2, 0), ((k + 1) / n * 2, 0), ((k + 1) / n * 2, h), (k / n * 2, h)], tint=tint)
        if top and k % 2 == 0: e = c[(k + 2) % n]; quad(f, m, (x, y + h, z), (a[0], y + h, a[1]), (b[0], y + h, b[1]), (e[0], y + h, e[1]), tint=tint)
def solid(f, x, y, z, w, h, d, mat=0, a=0): p = f.p((x, y, z)); SOL.append([*map(float, p), w, h, d, f.a + a, mat])
def prop(f, n, x=0, y=0, z=0, a=0, s=1, hit=None): p = f.p((x, y, z)); PROPS.append([n, *map(float, p), f.a + a, s]); hit and solid(f, x, y, z, *hit, a=a)
CONC = (.92, .9, .86); DIM = (.62, .6, .57); FH = 3.15; GH = 3.5
SIGN = [0]; ALPHA = [0]
def rnd(a, b): return a + (b - a) * R.random()
def sign(f, x, y, w, h, o, i=None):
    i = SIGN[0] if i is None else i; SIGN[0] = i + 1; i %= 24; c, r = i % 3, i // 3; u0, v1 = c / 3 + .001, 1 - r / 10 - .001; u1, v0 = u0 + 1 / 3 - .002, v1 - 1 / 10 + .002
    quad(f, 'sign', (x - w / 2, y, o), (x + w / 2, y, o), (x + w / 2, y + h, o + .1), (x - w / 2, y + h, o + .1), uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    for s in (-1, 1): quad(f, 'flat', *((x + s * w / 2, y, o - .16), (x + s * w / 2, y, o), (x + s * w / 2, y + h, o + .1), (x + s * w / 2, y + h, o - .16))[::s], uv=[(0, 0)] * 4, tint=(.2, .2, .2))
    quad(f, 'flat', (x - w / 2, y + h, o + .1), (x + w / 2, y + h, o + .1), (x + w / 2, y + h, o - .16), (x - w / 2, y + h, o - .16), uv=[(0, 0)] * 4, tint=(.25, .25, .25)); quad(f, 'flat', (x - w / 2, y, o - .16), (x + w / 2, y, o - .16), (x + w / 2, y, o), (x - w / 2, y, o), uv=[(0, 0)] * 4, tint=(.12, .12, .12))
def grill(f, x, y, w, h, o, k, twin=False):  # 4 patterns side by side in one picture with holes, one metre each
    u0 = k / 4 + .002; n = max(1, round(w)); m = max(1, round(h))
    for i in range(n):
        for j in range(m): quad(f, 'grill', (x - w / 2 + w * i / n, y + h * j / m, o), (x - w / 2 + w * (i + 1) / n, y + h * j / m, o), (x - w / 2 + w * (i + 1) / n, y + h * (j + 1) / m, o), (x - w / 2 + w * i / n, y + h * (j + 1) / m, o), uv=[(u0, .004), (u0 + .246, .004), (u0 + .246, .996), (u0, .996)], tint=GT[k], twin=twin)
GT = [(.12, .2, .32), (.75, .74, .7), (.16, .15, .15), (.3, .16, .1)]
def hole(f, m, x0, x1, y0, y1, hx0, hx1, hy0, hy1, deep, tint, low=None):
    """a wall with one opening, and the sides of that opening"""
    g = lambda a, b, c, d, l=None: b > a and d > c and quad(f, m, (a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0), tint=tint, big=True, low=l)
    g(x0, hx0, y0, y1, low); g(hx1, x1, y0, y1, low); g(hx0, hx1, hy1, y1); g(hx0, hx1, y0, hy0, low)
    k = dict(tint=tint); quad(f, m, (hx0, hy0, 0), (hx0, hy0, -deep), (hx0, hy1, -deep), (hx0, hy1, 0), **k); quad(f, m, (hx1, hy0, -deep), (hx1, hy0, 0), (hx1, hy1, 0), (hx1, hy1, -deep), **k); quad(f, m, (hx0, hy1, -deep), (hx1, hy1, -deep), (hx1, hy1, 0), (hx0, hy1, 0), **k); quad(f, m, (hx0, hy0, 0), (hx1, hy0, 0), (hx1, hy0, -deep), (hx0, hy0, -deep), **k)
def pane(f, x, y, w, h, o, open_=False):
    t = (.35, .33, .3) if R.random() < .5 else (.2, .27, .35); quad(f, 'glass', (x - w / 2, y, o), (x + w / 2, y, o), (x + w / 2, y + h, o), (x - w / 2, y + h, o), tint=(1, 1, 1))
    for a in (-w / 2 + .035, 0, w / 2 - .035): box(f, 'flat', x + a, y, o + .02, .07, h, .05, tint=t, skip='tbk')
    for b in (0, h - .07): box(f, 'flat', x, y + b, o + .02, w, .07, .05, tint=t, skip='lrk')
CLOTH = [(.62, .1, .1), (.1, .38, .2), (.85, .83, .78), (.75, .45, .08), (.2, .12, .4), (.12, .3, .5), (.7, .2, .35)]
def laundry(f, x0, x1, y, o):
    x = x0 + .1; tube(f, 'flat', [(x0, y, o), (x1, y, o)], .008, (.2, .2, .2), 3)
    while x < x1 - .4:
        w = rnd(.35, .8); h = rnd(.55, .95); t = R.choice(CLOTH); n = 3
        if x + w > x1: break
        for i in range(n): a, b = x + w * i / n, x + w * (i + 1) / n; da, db = .03 * math.sin(i * 2.1 + x), .03 * math.sin((i + 1) * 2.1 + x); quad(f, 'flat', (a, y - h, o + da * 2), (b, y - h, o + db * 2), (b, y, o + db * .3), (a, y, o + da * .3), uv=[(0, 0)] * 4, tint=t, twin=True)
        x += w + rnd(.03, .25)
def balcony(f, x, y, w, m, tint, k, cage):
    d = 1.05; box(f, 'conc', x, y - .14, d / 2, w, .14, d, tint=CONC, skip='k')
    if k < 0: box(f, m, x, y, d - .05, w, .85, .1, tint=tint, skip='b'); [box(f, m, x + s * (w / 2 - .05), y, d / 2, .1, .85, d - .1, tint=tint, skip='bfk') for s in (-1, 1)]
    else:
        h = 2.5 if cage else .95; grill(f, x, y, w, h, d - .03, k, True); [grill(f.at(x + s * (w / 2 - .02), 0, 0, s * math.pi / 2), 0 - s * 0 - 0, y, d, h, 0, k, True) for s in ()]
        for s in (-1, 1): quad(f, 'grill', (x + s * (w / 2 - .02), y, 0), (x + s * (w / 2 - .02), y, d), (x + s * (w / 2 - .02), y + .95, d), (x + s * (w / 2 - .02), y + .95, 0), uv=[(k / 4 + .002, .004), (k / 4 + .248, .004), (k / 4 + .248, .996), (k / 4 + .002, .996)], tint=GT[k], twin=True)
        box(f, 'flat', x, y + .95, d - .03, w, .05, .06, tint=GT[k], skip='lr')
    if R.random() < .75: laundry(f, x - w / 2 + .15, x + w / 2 - .15, y + (1.55 if k < 0 or cage else 1.12), d - .16 if k < 0 or cage else d + .05)
def facade(f, w, n, m, tint=(1, 1, 1), ground='shops', old=False, seed=0, balc=.4):
    """one front of a house, w wide, foot in the middle of f, looking along +z"""
    bays = max(1, round(w / 3.3)); b = w / bays; low = tuple(c * .72 for c in tint); H = GH + FH * (n - 1); gk = R.randrange(4)
    for i in range(bays):
        x0, x1 = -w / 2 + b * i, -w / 2 + b * (i + 1); cx = (x0 + x1) / 2; g = ground if isinstance(ground, str) else ground[i % len(ground)]
        if g == 'shops': g = 'shop' if R.random() < .72 else 'door'
        base = m if not old else R.choice([m, 'dplaster', 'brick'])
        if g == 'shop':
            hw = b / 2 - .28; hole(f, base, x0, x1, 0, GH, cx - hw, cx + hw, .12, 2.65, .28, tint, low); c = R.choice([(.22, .4, .5), (.5, .2, .14), (.24, .36, .26), (.5, .5, .48), (.55, .47, .3)]); quad(f, 'shutter', (cx - hw, .12, -.24), (cx + hw, .12, -.24), (cx + hw, 2.65, -.24), (cx - hw, 2.65, -.24), tint=tuple(q * 1.7 for q in c)); box(f, 'conc', cx, 0, .14, hw * 2 + .2, .12, .4, tint=CONC, skip='bk'); sign(f, cx, 2.72, min(b - .1, 3.1), .72, .2)
        elif g == 'door':
            hole(f, base, x0, x1, 0, GH, cx - .62, cx + .62, .08, 2.25, .22, tint, low); c = R.choice([(.4, .13, .1), (.12, .25, .4), (.35, .3, .16)]); quad(f, 'metal', (cx - .62, .08, -.2), (cx + .62, .08, -.2), (cx + .62, 2.25, -.2), (cx - .62, 2.25, -.2), tint=tuple(q * 4 for q in c)); box(f, 'flat', cx, .08, -.18, .03, 2.17, .03, tint=(.05, .05, .05), skip='tbk')
            for s in (-1, 1):
                for yy in (.25, 1.25): box(f, 'metal', cx + s * .31, yy, -.19, .42, .8, .03, tint=tuple(q * 3.3 for q in c), skip='k')
            box(f, 'conc', cx, 2.4, .3, 1.7, .09, .6, tint=CONC, skip='k')
            if R.random() < .7: prop(f, 'power_box_01', cx + 1.0, 1.55, .05, 0, .8)
        else: quad(f, base, (x0, 0, 0), (x1, 0, 0), (x1, GH, 0), (x0, GH, 0), tint=tint, big=True, low=low)
        if g == 'wall' and R.random() < .5: poster(f, cx + rnd(-.6, .6), rnd(1.1, 1.5), .03)
        for q in range(1, n):
            y = GH + FH * (q - 1); r = R.random(); mm = m if not old or R.random() < .55 else R.choice(['dplaster', 'brick', m])
            if r < balc and b > 2.6:
                hole(f, mm, x0, x1, y, y + FH, cx - .95, cx + .1, y + .04, y + 2.2, .16, tint); quad(f, 'metal', (cx - .95, y, -.15), (cx + .1, y, -.15), (cx + .1, y + 2.2, -.15), (cx - .95, y + 2.2, -.15), tint=R.choice([(.9, .5, .4), (.5, .9, 1.3), (1.1, .9, .6)])); pane(f, cx + .72, y + .9, .8, 1.2, .015); balcony(f, cx, y, b - .35, m, tint, R.choice([-1, 0, 1, 2]), R.random() < .3)
            elif r < .93:
                hw, y0, y1 = .78, y + .85, y + 2.25; hole(f, mm, x0, x1, y, y + FH, cx - hw, cx + hw, y0, y1, .18, tint); pane(f, cx, y0, hw * 2, y1 - y0, -.13); grill(f, cx, y0, hw * 2, y1 - y0, -.03, gk); box(f, 'conc', cx, y1 + .14, .26, hw * 2 + .5, .09, .52, tint=CONC, skip='k'); box(f, 'conc', cx, y0 - .08, .05, hw * 2 + .2, .08, .16, tint=CONC, skip='k')
                if R.random() < .3: prop(f, 'exterior_aircon_unit', cx + b / 2 - .62, y + .5, .24, 0, .9)
            else: quad(f, mm, (x0, y, 0), (x1, y, 0), (x1, y + FH, 0), (x0, y + FH, 0), tint=tint, big=True)
    if not old:
        for i in range(bays + 1): box(f, 'conc', -w / 2 + b * i, 0, .035, .28, H, .07, tint=CONC, skip='tbk', low=DIM)
        for q in range(n): box(f, 'conc', 0, GH + FH * q - .14, .045, w, .24, .09, tint=CONC, skip='lrk')
    else:
        box(f, 'conc', 0, GH - .1, .09, w + .1, .2, .18, tint=(1, .97, .9), skip='k'); box(f, 'conc', 0, H - .12, .14, w + .2, .28, .28, tint=(1, .97, .9), skip='k')
    box(f, m if not old else 'dplaster', 0, H, -.09, w, .95, .18, tint=tint, skip='b')
    if R.random() < .8: x = R.choice([-1, 1]) * (w / 2 - .32); tube(f, 'flat', [(x, .3, .1), (x, H + .6, .1)], .055, R.choice([(.45, .44, .42), (.2, .14, .1), (.25, .3, .27)]), 7)
    return H
def poster(f, x, y, o):
    i = R.randrange(8); u0 = i / 8; w, h = .5, .72
    quad(f, 'sign', (x - w / 2, y, o), (x + w / 2, y, o), (x + w / 2, y + h, o), (x - w / 2, y + h, o), uv=[(u0 + .003, .003), (u0 + .122, .003), (u0 + .122, .197), (u0 + .003, .197)], tint=(.9, .88, .84))
def roof(x0, x1, z0, z1, H, m='conc2'):
    quad(W0, m, (x0, H, z1), (x1, H, z1), (x1, H, z0), (x0, H, z0), big=True)
    for _ in range(2): cx, cz = rnd(x0 + 1.5, x1 - 1.5), rnd(z0 + 1.5, z1 - 1.5); f = Fr(cx, H, cz); box(f, 'brick', 0, 0, 0, 1.5, .9, 1.5, skip='b'); cyl(f, 'flat', 0, .9, 0, .62, 1.3, tint=(.035, .035, .04)); cyl(f, 'flat', 0, 2.2, 0, .3, .15, tint=(.035, .035, .04))
def block(x0, x1, z0, z1, n, sides):
    """a house in the middle of the ground. sides: n e s w -> how that front looks"""
    H = 0
    for k, (cx, cz, a, w) in dict(s=((x0 + x1) / 2, z1, 0, x1 - x0), n=((x0 + x1) / 2, z0, math.pi, x1 - x0), e=(x1, (z0 + z1) / 2, math.pi / 2, z1 - z0), w=(x0, (z0 + z1) / 2, -math.pi / 2, z1 - z0)).items():
        H = facade(Fr(cx, 0, cz, a), w, n, **sides.get(k, sides['*']))
    roof(x0, x1, z0, z1, H); solid(W0, (x0 + x1) / 2, -.5, (z0 + z1) / 2, x1 - x0, H + 1.4, z1 - z0)
def row(x0, z0, a, length, styles, deep=8):
    """houses side by side along a street; x0 z0 is the left end seen from the street"""
    f = Fr(x0, 0, z0, a); u = 0; i = 0
    while u < length - .5:
        w = min(length - u, styles[i % len(styles)][0]); w = length - u if length - u - w < 4 else w; _, n, k = styles[i % len(styles)]; g = f.at(u + w / 2, 0, 0); H = facade(g, w, n, **k)
        quad(g, k['m'], (w / 2, 0, 0), (w / 2, 0, -deep), (w / 2, H + .95, -deep), (w / 2, H + .95, 0), tint=k.get('tint', (1, 1, 1)), big=True); quad(g, k['m'], (-w / 2, 0, -deep), (-w / 2, 0, 0), (-w / 2, H + .95, 0), (-w / 2, H + .95, -deep), tint=k.get('tint', (1, 1, 1)), big=True)
        quad(g, 'conc2', (-w / 2, H, 0), (w / 2, H, 0), (w / 2, H, -deep), (-w / 2, H, -deep), big=True); t = g.at(rnd(-w / 4, w / 4), H, -rnd(2, 5)); box(t, 'brick', 0, 0, 0, 1.5, .9, 1.5, skip='b'); cyl(t, 'flat', 0, .9, 0, .62, 1.3, tint=(.035, .035, .04)); solid(g, 0, -.5, -deep / 2, w, H + 1.4, deep); u += w; i += 1
    return f
# ---- the ground: 76 by 52 m of streets ----
X, Z = 38, 26
for i in range(-19, 19):
    for j in range(-13, 13):
        x, z = i * 2, j * 2; mid = abs(z + 1) < 5 and abs(x + 1) < 25; quad(W0, 'pave' if (abs(x + 1) < 9 and abs(z + 1) < 7) else 'road', (x, 0, z + 2), (x + 2, 0, z + 2), (x + 2, 0, z), (x, 0, z), big=True, tint=(1.16, 1.08, .96) if not mid else (1.1, 1.05, .97))
solid(W0, 0, -2, 0, 120, 2, 120, 1)
N = dict; P = lambda m, **k: dict(m=m, **k)
row(-X, -Z, 0, 76, [(13, 3, P('p_teal')), (10, 4, P('p_cream', ground=['shop', 'shop', 'door'])), (14, 3, P('p_yellow', old=True)), (12, 4, P('p_lime')), (15, 3, P('brick', old=True, tint=(1, 1, 1))), (12, 4, P('p_pink'))])
row(X, Z, math.pi, 76, [(12, 4, P('p_orange')), (14, 3, P('p_white')), (12, 3, P('p_cream', old=True)), (13, 4, P('p_blue')), (12, 3, P('p_yellow')), (13, 4, P('p_pink', old=True))])
row(-X, Z, math.pi / 2, 52, [(13, 4, P('p_lime')), (13, 3, P('p_white')), (13, 3, P('p_orange', old=True)), (13, 4, P('p_cream'))])
row(X, -Z, -math.pi / 2, 52, [(13, 3, P('p_pink')), (13, 4, P('p_teal')), (13, 3, P('p_cream')), (13, 3, P('brick', old=True))])
block(-24, -8, -17, -5.2, 3, {'*': P('p_orange'), 'w': P('p_orange', ground=['door', 'wall', 'wall']), 'e': P('p_orange', ground=['wall', 'shop', 'wall']), 's': P('p_orange', ground='shop')})
block(8, 24, -17, -5.2, 3, {'*': P('p_yellow', old=True), 's': P('p_yellow', old=True, ground='shop'), 'e': P('p_yellow', old=True, ground=['door', 'wall', 'wall'])})
block(-24, -8, 5.2, 16, 3, {'*': P('brick', old=True), 'n': P('brick', old=True, ground='shop'), 'w': P('brick', old=True, ground=['wall', 'door', 'wall'])})
block(8, 24, 5.2, 16, 3, {'*': P('p_teal'), 'n': P('p_teal', ground='shop'), 'e': P('p_teal', ground=['wall', 'wall', 'door'])})
# ---- the market hall in the middle: pillars, a tin roof, two walls that close the view from end to end ----
h = Fr(0, 0, 0); box(h, 'conc', 0, 0, 0, 10, .16, 9, tint=CONC, skip='b', big=True); solid(h, 0, -.5, 0, 10, .66, 9)
for x in (-4.7, 0, 4.7):
    for z in (-4.2, 4.2): box(h, 'conc', x, .16, z, .34, 3.6, .34, tint=CONC, skip='tb', low=DIM); solid(h, x, 0, z, .34, 3.8, .34)
for z0, s in ((-5.2, 1), (5.2, -1)): quad(h, 'tin', *((-5.6, 3.7, z0), (5.6, 3.7, z0), (5.6, 5, 0), (-5.6, 5, 0))[::-s] if s > 0 else ((-5.6, 3.7, z0), (5.6, 3.7, z0), (5.6, 5, 0), (-5.6, 5, 0)), tint=(.8, .85, .9), twin=True)
for s in (-1, 1): Q['tin'].append(([h.p(v) for v in ((s * 5.5, 3.7, 5.2 * s), (s * 5.5, 3.7, -5.2 * s), (s * 5.5, 5, 0), (s * 5.5, 5, 0))], [(0, 0), (6, 0), (3, 1), (3, 1)], [(.8, .85, .9)] * 4, False))
solid(h, 0, 3.75, 0, 11, .2, 10.2)
for x in (-4.7, 0, 4.7): box(h, 'flat', x, 3.7, 0, .12, .16, 8.6, tint=(.2, .1, .07), skip='lr')
for x, z0, z1 in ((-1.6, -4.2, .6), (1.6, -.6, 4.2)): box(h, 'p_white', x, .16, (z0 + z1) / 2, .22, 2.5, z1 - z0, skip='b', big=True, low=(.7, .7, .68)); solid(h, x, 0, (z0 + z1) / 2, .22, 2.66, z1 - z0)
def stall(f, w=2.4, i=0):
    box(f, 'wood', 0, .75, 0, w, .06, .95, tint=(1.1, .9, .7)); [box(f, 'wood', sx * (w / 2 - .06), 0, sz * .4, .07, .75, .07, skip='tb') for sx in (-1, 1) for sz in (-1, 1)]; box(f, 'wood', 0, .2, .44, w, .55, .03, tint=(.9, .75, .6)); solid(f, 0, 0, 0, w, .85, .95)
    for k in range(int(w / .55)): prop(f, ['plastic_crate_01', 'cardboard_box_01', 'plastic_crate_02'][(k + i) % 3], -w / 2 + .35 + k * .55, .81 + (.18 if (k + i) % 3 == 1 else 0), 0, rnd(-.2, .2), 1)
stall(h.at(-3.4, .16, 2.4, math.pi / 2), 2.8, 0); stall(h.at(3.4, .16, -2.4, -math.pi / 2), 2.8, 1)
prop(h, 'plastic_monobloc_chair_01', -3.2, .16, -1.4, 1, 1, (.5, .8, .5)); prop(h, 'plastic_monobloc_chair_01', 3.3, .16, 1.6, -2, 1, (.5, .8, .5))
sign(h.at(0, 0, 5.32), 0, 2.95, 6.2, 1.0, 0, 21); sign(h.at(0, 0, -5.32, math.pi), 0, 2.95, 6.2, 1.0, 0, 21)
# ---- cover in the lanes ----
def crate(f, x, z, s=1.2, a=0, y=0):
    g = f.at(x, y, z, a); t = (1.25, 1.02, .74); box(g, 'wood', 0, 0, 0, s, s, s, tint=t, skip='b')
    for sx in (-1, 1):
        for sz in (-1, 1): box(g, 'wood', sx * s / 2, 0, sz * s / 2, .1, s + .02, .1, tint=(1.45, 1.2, .88), skip='b')
    for yy in (0, s - .1): [box(g, 'wood', 0, yy, sz * s / 2, s, .1, .06, tint=(1.4, 1.15, .85), skip='lr') for sz in (-1, 1)]; [box(g, 'wood', sx * s / 2, yy, 0, .06, .1, s, tint=(1.4, 1.15, .85), skip='fk') for sx in (-1, 1)]
    solid(g, 0, 0, 0, s + .06, s, s + .06, 3)
def barrier(f, x, z, a=0, n=1):
    g = f.at(x, 0, z, a)
    for i in range(n): prop(g, 'concrete_road_barrier', (i - (n - 1) / 2) * 1.62, 0, 0, 0, 1.05)
    solid(g, 0, 0, 0, 1.62 * n, .88, .45)
def cng(f, x, z, a=0):
    """a green three-wheeler, drawn by ourselves"""
    g = f.at(x, 0, z, a); G, D = (.05, .23, .1), (.03, .03, .035); k = dict(uv=[(0, 0)] * 4)
    GR, K = (.9, 3.1, 1.25), (.05, .05, .055)
    for s in (-1, 1):
        o = s * .64; F = lambda m, pts, t: quad(g, m, *[(o, p[1], p[0]) for p in (pts if s < 0 else pts[::-1])], tint=t, twin=True)
        F('metal', [(-1.36, .3), (.95, .3), (.95, .74), (-1.36, .74)], GR); F('metal', [(-1.36, .74), (-.95, .74), (-.92, 1.2), (-1.33, 1.2)], GR); F('flat', [(-1.33, 1.2), (-.92, 1.2), (-.9, 1.72), (-1.27, 1.72)], K); F('metal', [(.95, .3), (1.24, .52), (1.18, .98), (.95, .98)], GR); F('flat', [(-1.36, .5), (.95, .5), (.95, .56), (-1.36, .56)], (.75, .62, .1))
        for z_ in (-.28,): tube(g, 'flat', [(o, .74, z_), (o, 1.72, z_)], .02, (.75, .75, .72), 5)
        for y_ in (.92, 1.08, 1.24): tube(g, 'flat', [(o, y_, -.92), (o, y_, .7 if y_ > 1 else .9)], .012, (.75, .75, .72), 4)
        tube(g, 'flat', [(o * .97, .98, 1.14), (o * .94, 1.74, .62)], .025, (.12, .5, .2), 6); tube(g, 'flat', [(o * .6, .86, 1.2), (o * 1.25, 1.12, 1.12)], .012, K, 4); box(g, 'flat', o * 1.3, 1.08, 1.1, .12, .17, .04, tint=K)
    for i in range(4):
        z0, z1 = -1.32 + i * .5, -.82 + i * .5; y = lambda q: 1.72 + .07 * math.sin((q + 1.32) / 2 * math.pi); quad(g, 'flat', (-.67, y(z0), z0), (-.67, y(z1), z1), (.67, y(z1), z1), (.67, y(z0), z0), tint=K, twin=True)
        for s in (-1, 1): quad(g, 'flat', *((s * .67, y(z0) - .13, z0), (s * .67, y(z1) - .13, z1), (s * .67, y(z1), z1), (s * .67, y(z0), z0))[::s], tint=K, twin=True)
    quad(g, 'glass', (-.6, 1.0, 1.13), (.6, 1.0, 1.13), (.56, 1.72, .64), (-.56, 1.72, .64), tint=(1.6, 1.8, 1.9)); quad(g, 'metal', (-.64, .52, 1.24), (.64, .52, 1.24), (.62, 1.0, 1.16), (-.62, 1.0, 1.16), tint=GR); quad(g, 'metal', (-.6, .3, .98), (.6, .3, .98), (.64, .52, 1.24), (-.64, .52, 1.24), tint=GR); quad(g, 'metal', (.64, .3, -1.36), (-.64, .3, -1.36), (-.64, 1.2, -1.33), (.64, 1.2, -1.33), tint=GR); quad(g, 'flat', (.64, 1.2, -1.33), (-.64, 1.2, -1.33), (-.64, 1.72, -1.27), (.64, 1.72, -1.27), tint=K); quad(g, 'flat', (.3, .5, -1.375), (-.3, .5, -1.375), (-.3, .68, -1.37), (.3, .68, -1.37), tint=(.75, .62, .1))
    box(g, 'flat', 0, .3, -.15, 1.24, .06, 2.3, tint=D); RED = (.32, .05, .045); box(g, 'flat', 0, .5, -.8, 1.16, .26, .5, tint=RED); box(g, 'flat', 0, .7, -1.12, 1.16, .56, .14, tint=RED); box(g, 'flat', 0, .46, .3, .6, .3, .36, tint=K); tube(g, 'flat', [(-.3, 1.0, .82), (.3, 1.0, .82)], .02, K, 5); tube(g, 'flat', [(0, .5, 1.0), (0, 1.0, .82)], .02, K, 5)
    for s in (-1, 1): box(g, 'flat', s * .5, .62, -1.38, .14, .1, .03, tint=(.6, .03, .02))
    for x1, z1 in ((-.55, -.9), (.55, -.9), (0, 1.1)):
        t = g.at(x1, .24, z1)
        for i in range(12):
            a0, a1 = i * math.pi / 6, (i + 1) * math.pi / 6; p = lambda q, r, o: (o, math.sin(q) * r, math.cos(q) * r); quad(t, 'flat', p(a1, .24, -.07), p(a1, .24, .07), p(a0, .24, .07), p(a0, .24, -.07), tint=D, **k)
            for o in (-.07, .07): quad(t, 'flat', *((0 * 1 + o, 0, 0), p(a0, .24, o), p(a1, .24, o), p(a1, .24, o))[::1 if o > 0 else -1], tint=(.09, .09, .09) if i % 2 else (.05, .05, .05), **k)
    for s in (-1, 1): cyl(g.at(s * .4, .74, 1.2), 'flat', 0, -.07, 0, .085, .14, tint=(.85, .85, .8), n=12)
    solid(g, 0, 0, -.05, 1.35, 1.78, 2.65, 2)
crate(W0, -14, -21.4, 1.25, .1); crate(W0, -12.7, -21.6, 1.25, -.05); crate(W0, -13.4, -21.5, 1.0, .3, 1.25); prop(W0, 'covered_car', 13, .3, -22.4, math.pi / 2 + .08, 1, (1.8, 1.3, 4.4)); SOL[-1][1] = 0; barrier(W0, -1, -19.2, .12, 2); barrier(W0, 27, -20, 1.3, 2); cng(W0, -27.5, -20, .5)
crate(W0, -15, 1.4, 1.25, .2); crate(W0, -13.6, 1.9, 1.05, -.3); barrier(W0, -10.8, -2.4, 1.5, 2); crate(W0, 15, -1.4, 1.25, .2); crate(W0, 13.6, -1.9, 1.05, -.3); barrier(W0, 10.8, 2.4, 1.6, 2); barrier(W0, -23.5, 0, 1.57, 2); barrier(W0, 23.5, 0, 1.57, 2)
crate(W0, 14, 21.4, 1.25, .1); crate(W0, 12.7, 21.6, 1.25, -.05); crate(W0, 13.4, 21.5, 1.0, .3, 1.25); cng(W0, -13, 22, 1.65); barrier(W0, 1, 19.4, -.1, 2); barrier(W0, -27, 20, 1.8, 2); cng(W0, 28, 21, -2.4)
for x, z, a in ((-29.5, -9, .3), (29.5, 9, .3 + math.pi)): f = Fr(x, 0, z, a); [prop(f, 'cement_bag', (i % 3) * .5 - .5, .18 * (i // 3), 0, math.pi / 2 * 0 + rnd(-.1, .1), 1.05) for i in range(12)]; solid(f, 0, 0, 0, 1.6, .76, .75)
for x, z in ((-7.2, -14), (-6.6, -14.4), (7.2, 13.6), (6.5, 14), (-35.5, 22), (35, -22)): prop(W0, R.choice(['Barrel_01', 'barrel_03']), x, 0, z, rnd(0, 6), 1.05, (.58, .95, .58))
for x, z, n in ((-26.6, -23.4, 'metal_trash_can'), (25.6, 14.5, 'metal_trash_can'), (-25, 14.6, 'utility_box_01'), (25, -15.6, 'utility_box_01'), (-7.3, 7.6, 'small_lpg_tank'), (7.3, -7.7, 'small_lpg_tank')): prop(W0, n, x, 0, z, rnd(-.3, .3), 1, (.5, .9, .45))
for x, z, a in ((-19, 4.4, math.pi), (19, -4.4, 0), (-36.6, 10, math.pi / 2), (36.6, -10, -math.pi / 2)): prop(W0, 'painted_wooden_bench', x, 0, z, a, 1.1, (1.25, .5, .5))
for x, z in ((-34, 23), (33.4, -24), (-6.9, 15.2), (22, 24.6)): [prop(W0, 'old_tyre', x, .09 + i * .165, z, rnd(0, 6), 1.0) for i in range(3)]
for x, z in ((-20.5, -4.6), (20.2, 4.7), (-34.6, -24.4), (34.5, 24.5), (-9, 25.2), (9.5, -25.2)): [prop(W0, 'plastic_crate_02', x + rnd(-.05, .05), i * .245, z, rnd(-.2, .2), 1) for i in range(2)]; prop(W0, 'cardboard_box_01', x + .55, .18, z, rnd(0, 3), 1); prop(W0, 'planter_pot_clay', x - .5, 0, z, 0, 1.3)
# ---- cloth banners over the streets, poles and wires ----
def banner(x0, z0, x1, z1, y, i, h=1.0):
    d = np.hypot(x1 - x0, z1 - z0); a = math.atan2(-(z1 - z0), x1 - x0); f = Fr((x0 + x1) / 2, 0, (z0 + z1) / 2, a); w = min(d - .6, 7.4)
    for q, b in ((f, 0), (f.at(0, 0, 0, math.pi), 0)): k = i % 24; u0, v1 = (k % 3) / 3 + .001, 1 - (k // 3) / 10 - .001; quad(q, 'sign', (-w / 2, y, .01), (w / 2, y, .01), (w / 2, y + h, .01), (-w / 2, y + h, .01), uv=[(u0, v1 - .098), (u0 + .331, v1 - .098), (u0 + .331, v1), (u0, v1)])
    for yy in (y + .02, y + h - .02): tube(f, 'flat', [(-d / 2, yy + .15, 0), (-w / 2, yy, 0), (w / 2, yy, 0), (d / 2, yy + .15, 0)], .012, (.1, .1, .1), 3)
banner(-24, -11, -38, -11, 4.6, 22); banner(24, 11, 38, 11, 4.6, 23); banner(-3, -17, -3, -26, 4.7, 20, 1.1); banner(3, 16, 3, 26, 4.7, 19, 1.1)
def wires(a, b, n=4):
    a, b = np.array(a, float), np.array(b, float)
    for k in range(n): o = np.array([rnd(-.2, .2), rnd(-.35, .35), rnd(-.2, .2)]); s = rnd(.4, 1.3); tube(W0, 'flat', [a + (b - a) * t + o * (1 if k else 0) + np.array([0, -s * 4 * t * (1 - t), 0]) for t in np.linspace(0, 1, 7)], .013, (.02, .02, .02), 3)
POLES = [(-25.2, -18.2), (-6.6, -18.2), (6.8, -18.2), (25.2, -18.2), (-25.2, 17.2), (-6.8, 17.2), (6.6, 17.2), (25.2, 17.2)]
for x, z in POLES:
    cyl(W0, 'conc', x, 0, z, .15, 8.2, tint=(.85, .83, .8), n=8); solid(W0, x, 0, z, .3, 8, .3); box(Fr(x, 7.4, z), 'flat', 0, 0, 0, 1.4, .1, .1, tint=(.12, .1, .09)); prop(W0, 'power_box_01', x, 2.1, z + (.16 if z < 0 else -.16), 0 if z < 0 else math.pi, .7)
for i in range(3):
    for r in (0, 4): wires((POLES[r + i][0], 7.5, POLES[r + i][1]), (POLES[r + i + 1][0], 7.5, POLES[r + i + 1][1]), 5)
for r, z in ((0, -26), (4, 26)): [wires((POLES[r + i][0], 7.4, POLES[r + i][1]), (POLES[r + i][0] + rnd(-6, 6), rnd(6, 9), z), 3) for i in range(4)]
wires((-25.2, 7.4, -18.2), (-38, 7, -13), 4); wires((25.2, 7.4, -18.2), (38, 8, -9), 4); wires((-25.2, 7.4, 17.2), (-38, 8, 10), 4); wires((25.2, 7.4, 17.2), (38, 7, 12), 4); wires((-6.6, 7.4, -18.2), (-6.8, 7.4, 17.2), 5); wires((6.8, 7.4, -18.2), (6.6, 7.4, 17.2), 4)
# ---- houses far behind the first row, so that the sky has a rim ----
for i in range(46):
    a = i / 46 * 2 * math.pi + rnd(-.03, .03); r = rnd(1.0, 1.35); x, z = math.cos(a) * 62 * r, math.sin(a) * 50 * r; hh = rnd(10, 24); m = R.choice(MATS[:8]); w, d = rnd(8, 14), rnd(8, 14); f = Fr(x, 0, z, 0); box(f, m, 0, 0, 0, w, hh, d, skip='b', big=False)
    for s, (ox, oz, an, ww) in enumerate(((0, d / 2, 0, w), (0, -d / 2, math.pi, w), (w / 2, 0, math.pi / 2, d), (-w / 2, 0, -math.pi / 2, d))):
        g = f.at(ox, 0, oz, an); n_ = g.p((0, 0, 1)) - g.p((0, 0, 0))
        if n_[0] * x + n_[2] * z > 0: continue
        for y in np.arange(7, hh - 1.5, 3.1):
            for u in np.arange(-ww / 2 + 1.6, ww / 2 - .8, 2.8): quad(g, 'glass', (u - .6, y, .03), (u + .6, y, .03), (u + .6, y + 1.3, .03), (u - .6, y + 1.3, .03))
out = {}
for m in MATS:
    q = Q[m]; n = len(q); out[m + '.p'] = np.array([c[0] for c in q], np.float32).reshape(n, 4, 3); out[m + '.uv'] = np.array([c[1] for c in q], np.float32).reshape(n, 4, 2); out[m + '.t'] = np.array([c[2] for c in q], np.float32).reshape(n, 4, 3); out[m + '.b'] = np.array([c[3] for c in q], bool)
np.savez(sys.argv[1], **out); json.dump(dict(solids=SOL, props=PROPS), open(sys.argv[2], 'w'))
print({m: len(Q[m]) for m in MATS}, 'quads', sum(map(len, Q.values())), 'big', sum(int(c[3]) for q in Q.values() for c in q), 'solids', len(SOL), 'props', len(PROPS))
