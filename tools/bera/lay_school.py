# ভুট্টর স্কুল মাঠ: a field of grass, the long school with its walk of pillars, the monument, sheds and mango trees. Run by map.py
OUT[0] = True
def pick(x, z):
    g = math.hypot(x / 17, (z - 2.5) / 11); g = 1 if g < .85 else .5 if g < 1.1 else .28 * (math.sin(x * .9 + z * .37) + math.sin(z * .8 - x * .31) > .7)
    return ('pave', (1.1, 1.05, .97), 0) if z < -18 else ('soil', (1.12, 1.06, 1), g)
FAR = (8, 17); ground(pick)
# the school: two floors, rooms behind a walk that one can run through
S0, S1, SZ = -26, 18, -22.6; SW = S1 - S0; f = Fr((S0 + S1) / 2, 0, SZ); nb = 11; b = SW / nb; YT = (1.02, 1, .96)
for q, y in ((0, .16), (1, 3.5)):
    h = 3.3
    for i in range(nb):
        u0, u1 = -SW / 2 + b * i, -SW / 2 + b * (i + 1); c = (u0 + u1) / 2
        if i % 3 == 1: hole(f, 'p_yellow', u0, u1, y, y + h, c - .6, c + .6, y + .02, y + 2.25, .2, YT, (.74, .72, .68)); quad(f, 'metal', (c - .6, y, -.18), (c + .6, y, -.18), (c + .6, y + 2.25, -.18), (c - .6, y + 2.25, -.18), tint=(.45, 1.1, .8))
        else: hole(f, 'p_yellow', u0, u1, y, y + h, c - 1.05, c + 1.05, y + .95, y + 2.35, .2, YT, (.74, .72, .68)); pane(f, c, y + .95, 2.1, 1.4, -.15); grill(f, c, y + .95, 2.1, 1.4, -.05, 2)
for y in (0, 3.34): box(f, 'conc', 0, y, 1.4, SW, .16, 2.8, tint=CONC, skip='bk' if y == 0 else 'k', big=True)
solid(f, 0, -.5, 1.4, SW, .66, 2.8); solid(f, 0, 3.34, 1.4, SW, .16, 2.8); solid(f, 0, -.5, -3, SW, 8.8, 6)
for i in range(nb + 1): x = -SW / 2 + b * i; x = max(-SW / 2 + .2, min(SW / 2 - .2, x)); box(f, 'p_white', x, .16, 2.62, .32, 3.18, .32, skip='tb', low=(.7, .66, .6)); box(f, 'p_white', x, 3.5, 2.62, .26, 3.1, .26, skip='tb'); solid(f, x, 0, 2.62, .32, 3.5, .32)
for i in range(nb): grill(f, -SW / 2 + b * (i + .5), 3.5, b - .3, .95, 2.66, 0, True)
box(f, 'conc', 0, 6.6, 1.2, SW + .6, .2, 3.8, tint=CONC, skip='k', big=True); box(f, 'p_yellow', 0, 6.8, 2.9, SW + .4, .7, .18, tint=YT, skip='b'); quad(f, 'conc2', (-SW / 2, 6.82, 0), (SW / 2, 6.82, 0), (SW / 2, 6.82, -6), (-SW / 2, 6.82, -6), big=True)
for s in (-1, 1): quad(f, 'p_yellow', *((s * SW / 2, 0, 0), (s * SW / 2, 0, -6), (s * SW / 2, 7.5, -6), (s * SW / 2, 7.5, 0))[::1 if s > 0 else -1], tint=YT, big=True)
sign(f.at(0, 0, 2.95), 0, 6.72, 7.4, .9, .05, 24)
row(-X, -Z, 0, 12, [(12, 3, P('brick', old=True))]); row(18, -Z, 0, 20, [(10, 2, P('p_teal', old=True)), (10, 3, P('p_cream'))])
row(X, Z, math.pi, 76, [(13, 2, P('p_white', old=True)), (12, 3, P('p_lime')), (14, 2, P('brick', old=True)), (12, 3, P('p_orange', ground=['shop', 'shop', 'door'])), (13, 2, P('p_blue', old=True)), (12, 3, P('p_pink'))])
row(-X, Z, math.pi / 2, 52, [(13, 2, P('p_cream', old=True)), (13, 3, P('p_teal')), (13, 2, P('brick', old=True, ground='wall')), (13, 2, P('p_yellow', old=True))]); row(X, -Z, -math.pi / 2, 52, [(13, 3, P('p_orange', old=True)), (13, 2, P('p_white')), (13, 3, P('p_lime', old=True, ground='wall')), (13, 2, P('p_cream'))])
# the monument: five white frames on three steps, a red sun behind them
m = Fr(0, 0, -5)
for i in range(3): box(m, 'conc', 0, .18 * i, 0, 8.4 - i * 1.1, .18, 4.2 - i * .8, tint=CONC, skip='b', big=True); solid(m, 0, 0, 0, 8.4 - i * 1.1, .18 * (i + 1), 4.2 - i * .8)
for x, h, w in ((0, 3.6, 1.5), (-1.55, 2.7, 1.0), (1.55, 2.7, 1.0), (-2.55, 2.0, .8), (2.55, 2.0, .8)):
    for s in (-1, 1): box(m, 'p_white', x + s * w / 2, .54, -.5, .2, h, .26, skip='b', big=True); solid(m, x + s * w / 2, .5, -.5, .2, h, .26)
    box(m, 'p_white', x, .54 + h, -.5, w + .2, .2, .26); solid(m, x, .54 + h, -.5, w + .2, .2, .26)
    solid(m, x, .5, -.5, w, h, .1, 4)
    for s in (-.2, .2): box(m, 'flat', x + s * w, .54, -.5, .035, h, .035, tint=(.55, .55, .55), skip='tb')
c = m.at(0, 2.5, -.72); [quad(c, 'flat', (0, 0, o), (math.sin(a) * .95, math.cos(a) * .95, o), (math.sin(a - s * .5236) * .95, math.cos(a - s * .5236) * .95, o), (math.sin(a - s * .5236) * .95, math.cos(a - s * .5236) * .95, o), uv=[(0, 0)] * 4, tint=(.72, .03, .03)) for o, s in ((.03, 1), (-.03, -1)) for a in np.arange(12) * .5236]
# the field
for x, a in ((-14.5, math.pi / 2), (14.5, -math.pi / 2)):
    g = Fr(x, 0, 4.5, a); W_ = (.85, .85, .82)
    for s in (-2.6, 2.6): tube(g, 'flat', [(s, 0, 0), (s, 2.2, 0)], .05, W_, 8); solid(g, s, 0, 0, .1, 2.2, .1, 2); tube(g, 'flat', [(s, 2.2, 0), (s, 0, -1.2)], .03, W_, 6)
    tube(g, 'flat', [(-2.6, 2.2, 0), (2.6, 2.2, 0)], .05, W_, 8); grill(g, 0, 0, 5.2, 1.0, -1.2, 3, True); solid(g, 0, 0, -1.2, 5.2, 1, .06, 4)
shed(-27, -16, 3.6, 10, m='p_teal', tint=(1, 1, 1)); shed(16, 27, -10, -3.6, m='brick'); shed(-25, -18, -15, -9.4, m='dplaster', h=2.9, rise=1.1); shed(18, 25, 9.4, 15, m='p_orange', h=2.9, rise=1.1)
wall(-11.5, -11.5, -5.5, -11.5); wall(6, -11.6, 12, -11.6); wall(-9.5, 1, -9.5, 6.5); wall(9.5, 1.5, 9.5, 7); wall(-5, 11, 1, 11); wall(6, 15.5, 12, 15.5); wall(-31, -2, -28, -2); wall(28, 1.5, 31, 1.5)
bricks(-3, 4.5, .4); bricks(4.2, 2.4, -.5, 2.2); bricks(-13, 15.5, .1); bricks(13.5, -7.5, 1.4, 2.2); bricks(-31.5, 3.5, 1.5, 2.2); bricks(31.5, -3.5, 1.6, 2.2); bricks(-13.4, -6.6, 1.5, 2); bricks(3.5, 19, .05); bricks(-2, -15.5, .1, 2.2)
crate(W0, -22.4, 1.9, 1.2, .1); crate(W0, -21.1, 1.7, 1.0, -.2); crate(W0, 21.5, -1.9, 1.2, .1); crate(W0, 20.2, -1.7, 1.0, -.2); cng(W0, -31, -21, .6); cng(W0, 31, 21, -2.5); barrier(W0, 30.5, 13, 1.4, 2); barrier(W0, -30.5, -12.5, 1.4, 2)
for x, z, h, r in ((-12.5, -2.4, 4.6, 3.0), (12, 11.2, 4.4, 2.8), (-5.2, 17.6, 4.2, 2.6), (30.5, 6.4, 4.2, 2.5), (-31, -7.4, 4.4, 2.6), (13.4, -15, 4.2, 2.5)): tree(x, z, h, r)
for x, z in ((-12.5, -2.4), (12, 11.2)):  # a seat round the tree
    g = Fr(x, 0, z)
    for k in range(8): a = k * math.pi / 4; box(g.at(math.sin(a) * 1.05, 0, math.cos(a) * 1.05, a), 'conc', 0, 0, 0, .87, .42, .45, tint=CONC, skip='b')
    for k in range(4): solid(g, 0, 0, 0, 1.0, .42, 2.5, a=k * math.pi / 4)
banana(-35.6, 6, 3); banana(35.6, -7, 3); banana(-16, 23.4, 3); banana(20, 23, 3); palm(-35, -13, 7.4); palm(35, 15, 7)
for x, z, a in ((-8, -18.9, 0), (4, -18.9, 0)): prop(W0, 'painted_wooden_bench', x, 0, z, a, 1.1, (1.25, .5, .5))
for x, z in ((-28.6, 5), (28.6, -5), (-15, 9.2)): prop(W0, R.choice(['Barrel_01', 'barrel_03']), x, 0, z, rnd(0, 6), 1.05, (.58, .95, .58))
POLES = [(-36, -18.6), (-14.6, 18.6), (14.8, 19.4), (36, 18.6)]
for x, z in POLES: cyl(W0, 'conc', x, 0, z, .15, 8.2, tint=(.85, .83, .8), n=8); solid(W0, x, 0, z, .3, 8, .3); box(Fr(x, 7.4, z), 'flat', 0, 0, 0, 1.4, .1, .1, tint=(.12, .1, .09))
wires((-14.6, 7.5, 18.6), (14.8, 7.5, 19.4), 5); wires((14.8, 7.5, 19.4), (36, 7.5, 18.6), 5); wires((-38, 7, 12), (-14.6, 7.5, 18.6), 4)
