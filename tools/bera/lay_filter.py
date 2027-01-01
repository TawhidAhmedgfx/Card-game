# ফিলটার: the water works. The tower in the middle, covered basins, blue pipes and tanks, pump houses. Run by map.py
OUT[0] = True
def pick(x, z):
    if abs(x) < 8 and abs(z) < 8: return 'pave', (1.1, 1.05, .97), 0
    if (abs(x) > 27 and abs(z) < 6) or (abs(z) > 20 and abs(x) < 10): return 'soil', (1.1, 1.05, 1), .9
    return 'road', (1.12, 1.08, 1), .42 * (math.sin(x * .7 + z * .41) + math.sin(z * .9 - x * .23) > 1.1)
ground(pick); BLUE = (.35, .9, 2.1); PW = (1.02, 1.02, 1)
def ring(f, r, h, mat=2, n=3): [solid(f, 0, 0, 0, 2 * r * .5, h, 2 * r * .9, mat, a=k * math.pi / n) for k in range(n)]
def pipe(x0, z0, x1, z1, r=.46, y=None):
    """a big pipe on the ground, on two saddles"""
    d = math.hypot(x1 - x0, z1 - z0); f = Fr((x0 + x1) / 2, 0, (z0 + z1) / 2, math.atan2(-(z1 - z0), x1 - x0)); y = r + .12 if y is None else y; tube(f, 'metal', [(-d / 2, y, 0), (d / 2, y, 0)], r, BLUE, 14)
    for s in (-1, 1):
        cyl_end = [(s * d / 2, y + math.sin(k * math.pi / 7) * r * 1.12, math.cos(k * math.pi / 7) * r * 1.12) for k in range(14)]; tube(f, 'metal', [(s * (d / 2 - .1), y, 0), (s * d / 2, y, 0)], r * 1.14, (.25, .62, 1.5), 14)
        for k in range(0, 14, 1): a, b = cyl_end[k], cyl_end[(k + 1) % 14]; quad(f, 'flat', *(((s * d / 2, y, 0), a, b, b) if s < 0 else ((s * d / 2, y, 0), b, a, a)), uv=[(0, 0)] * 4, tint=(.03, .07, .14))
        box(f, 'conc', s * d * .3, 0, 0, .4, r * .9, r * 2, tint=CONC, skip='b')
    solid(f, 0, 0, 0, d, y + r * .96, r * 1.84, 2)
def tank(x, z, r=1.25, h=2.7):
    f = Fr(x, 0, z); cyl(f, 'conc', 0, 0, 0, r + .2, .2, tint=CONC, n=18); cyl(f, 'metal', 0, .2, 0, r, h, tint=BLUE, n=20); cyl(f, 'metal', 0, .2 + h, 0, r * .72, .22, tint=BLUE, n=20); cyl(f, 'metal', 0, 1.3, 0, r + .03, .12, tint=(.2, .5, 1.2), n=20, top=False); tube(f, 'metal', [(0, h + .3, 0), (0, h + .8, 0), (r + .45, h + .8, 0), (r + .45, 0, 0)], .09, BLUE, 8); solid(f, r + .45, 0, 0, .18, h + .8, .18, 2); ring(f, r, h + .3); ring(f, r + .2, .2, 0)
def basin(x0, x1, z0, z1, h=1.25):
    """a covered basin: one shoots over it standing, and may climb on it"""
    w, d = x1 - x0, z1 - z0; f = Fr((x0 + x1) / 2, 0, (z0 + z1) / 2); box(f, 'conc', 0, 0, 0, w, h, d, tint=CONC, skip='b', big=True, low=DIM); solid(f, 0, 0, 0, w, h + .03, d + .1)
    for i in range(round(w / 3)): box(f, 'p_blue', -w / 2 + 1.5 + i * (w - 3) / max(1, round(w / 3) - 1), 0, 0, .3, h + .03, d + .12, tint=PW, skip='b', low=DIM)
    for i in range(2): u = (i - .5) * w * .5; box(f, 'metal', u, h, 0, 1, .16, 1, tint=(.35, .5, .6), skip='b'); solid(f, u, h, 0, 1, .16, 1, 2)
    for s in (-1, 1): tube(f, 'flat', [(-w / 2 + .1, h + .1, s * (d / 2 - .12)), (w / 2 - .1, h + .1, s * (d / 2 - .12))], .03, (.75, .6, .1), 6)
# the tower
T = Fr(0, 0, 0)
for x in (-2.7, 2.7):
    for z in (-2.7, 2.7): box(T, 'conc', x, 0, z, .7, 9.4, .7, tint=CONC, skip='tb', big=True, low=DIM); solid(T, x, 0, z, .7, 9.4, .7)
for y in (3.4, 6.5):
    for s in (-2.7, 2.7): box(T, 'conc', 0, y, s, 4.7, .45, .45, tint=CONC, skip='lr'); box(T, 'conc', s, y, 0, .45, .45, 4.7, tint=CONC, skip='fk')
solid(T, 0, 9.2, 0, 10, 4.4, 10); cyl(T, 'conc', 0, 9.2, 0, 5.1, .35, tint=CONC, n=28); cyl(T, 'p_blue', 0, 9.55, 0, 4.7, 3.6, tint=PW, n=28); cyl(T, 'conc', 0, 13.15, 0, 4.95, .25, tint=CONC, n=28); cyl(T, 'p_blue', 0, 13.4, 0, 2.6, .5, tint=PW, n=28)
for i in range(14):
    a, b_ = i * math.pi / 7, (i + 1) * math.pi / 7; e = lambda q: (math.sin(q) * 5.1, 9.2, math.cos(q) * 5.1); quad(T, 'conc', (0, 9.2, 0), e(b_), e(a), e(a), uv=[(0, 0), (1, 0), (1, 1), (1, 1)], tint=(.7, .7, .68))
for s in (-.24, .24): tube(T, 'flat', [(3.2, .1, s), (3.2, 9.3, s)], .03, (.1, .1, .1), 6)
for i in range(26): tube(T, 'flat', [(3.2, .35 + i * .34, -.24), (3.2, .35 + i * .34, .24)], .016, (.1, .1, .1), 4)
solid(T, 3.2, 0, 0, .1, 9, .55, 2); box(T, 'p_white', 0, 0, -2.7, 4.7, 2.5, .26, skip='b', big=True, low=(.7, .7, .68)); solid(T, 0, 0, -2.7, 4.7, 2.5, .26); box(T, 'p_white', -2.7, 0, 1, .26, 1.1, 2.7, skip='b', big=True, low=(.7, .7, .68)); solid(T, -2.7, 0, 1, .26, 1.1, 2.7); tube(T, 'metal', [(0, 0, 0), (0, 9.2, 0)], .3, BLUE, 12); solid(T, 0, 0, 0, .54, 9.2, .54, 2)
sign(T.at(0, 0, -2.86, math.pi), 0, 1.35, 3.6, .9, .03, 25)
row(-X, -Z, 0, 76, [(14, 2, P('p_white', ground='wall')), (12, 3, P('p_blue')), (13, 2, P('brick', old=True, ground=['wall', 'door'])), (12, 2, P('p_cream', ground='wall')), (13, 3, P('p_teal')), (12, 2, P('brick', old=True))]); row(X, Z, math.pi, 76, [(13, 3, P('p_orange')), (13, 2, P('p_white', ground=['wall', 'wall', 'door'])), (12, 2, P('brick', old=True, ground='wall')), (14, 3, P('p_lime')), (12, 2, P('p_blue', ground='wall')), (12, 3, P('p_yellow'))])
row(-X, Z, math.pi / 2, 52, [(13, 2, P('brick', old=True, ground='wall')), (13, 3, P('p_cream')), (13, 2, P('p_white', ground='wall')), (13, 2, P('p_teal', old=True))]); row(X, -Z, -math.pi / 2, 52, [(13, 2, P('p_white', ground='wall')), (13, 3, P('p_pink')), (13, 2, P('brick', old=True, ground='wall')), (13, 3, P('p_cream'))])
block(-25, -12.5, -17, -9, 2, {'*': P('p_white'), 's': P('p_white', ground=['wall', 'door', 'shop']), 'n': P('p_white', ground='wall')}); block(12.5, 25, 9, 17, 2, {'*': P('p_blue'), 'n': P('p_blue', ground=['shop', 'door', 'wall']), 's': P('p_blue', ground='wall')})
basin(-25, -13, 4, 11); basin(13, 25, -11, -4); basin(-9.5, -3, 14, 19.5, 1.2); basin(3, 9.5, -19.5, -14, 1.2)
tank(-10, -3.4); tank(-10, .4); tank(10, 3.4); tank(10, -.4); tank(-28.6, 2.2, 1.1, 2.4); tank(28.6, -2.2, 1.1, 2.4); tank(3.4, 11, 1.1, 2.4); tank(-3.4, -11, 1.1, 2.4)
pipe(-8, 7.6, 1, 7.6); pipe(-1, -7.6, 8, -7.6); pipe(-22, -3.6, -14, -3.6); pipe(14, 3.6, 22, 3.6); pipe(-30.5, -14, -30.5, -7.5, .42); pipe(30.5, 7.5, 30.5, 14, .42); pipe(13.5, -17.5, 20, -17.5, .5); pipe(-20, 17.5, -13.5, 17.5, .5)
for x, z, a in ((-30, 7, .2), (30, -7, 3.3)): f = Fr(x, 0, z, a); [prop(f, 'cement_bag', (i % 3) * .5 - .5, .18 * (i // 3), 0, rnd(-.1, .1), 1.05) for i in range(12)]; solid(f, 0, 0, 0, 1.6, .76, .75)
crate(W0, -26.6, -19.5, 1.25, .2); crate(W0, -25.2, -19.9, 1.0, -.1); crate(W0, 26.6, 19.5, 1.25, .2); crate(W0, 25.2, 19.9, 1.0, -.1); barrier(W0, -11.5, 9.5, 1.5, 2); barrier(W0, 11.5, -9.5, 1.5, 2); barrier(W0, -5, -21.4, .1, 2); barrier(W0, 5, 21.4, .1, 2); prop(W0, 'covered_car', 20, .3, 21.6, math.pi / 2 + .05, 1, (1.8, 1.3, 4.4)); SOL[-1][1] = 0; cng(W0, -20, -21.6, 1.5)
for x, z in ((-11.6, -12), (-11.4, -12.9), (11.4, 12), (11.6, 12.9), (-26.2, 8), (26.2, -8), (-.5, 20), (.5, -20)): prop(W0, R.choice(['Barrel_01', 'barrel_03']), x, 0, z, rnd(0, 6), 1.05, (.58, .95, .58))
for x, z, n in ((-12, -14.5, 'utility_box_01'), (12, 14.5, 'utility_box_01'), (-36.4, 2, 'metal_trash_can'), (36.4, -2, 'metal_trash_can')): prop(W0, n, x, 0, z, math.pi / 2, 1, (.5, .9, .45))
tree(-33.5, -.6, 4.4, 2.5); tree(33.5, .6, 4.4, 2.5); tree(-8.6, 23, 4, 2.2); tree(8.8, -23, 4, 2.2); palm(34.6, -23, 7); palm(-34.6, 23, 7.5); banana(-31, 23.6, 3); banana(31, -23.6, 3)
POLES = [(-27, -18.4), (-9.8, -18.4), (11.6, -21.4), (27.2, 17.8), (9.8, 18.4), (-11.6, 21.4)]
for x, z in POLES: cyl(W0, 'conc', x, 0, z, .15, 8.2, tint=(.85, .83, .8), n=8); solid(W0, x, 0, z, .3, 8, .3); box(Fr(x, 7.4, z), 'flat', 0, 0, 0, 1.4, .1, .1, tint=(.12, .1, .09)); prop(W0, 'power_box_01', x, 2.1, z + (.16 if z < 0 else -.16), 0 if z < 0 else math.pi, .7)
for a, b in ((0, 1), (1, 2), (3, 4), (4, 5)): wires((POLES[a][0], 7.5, POLES[a][1]), (POLES[b][0], 7.5, POLES[b][1]), 5)
