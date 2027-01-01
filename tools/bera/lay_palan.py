# বড় পালান: homesteads of tin, mud walls, vegetable beds, banana and mango trees, a yard in the middle. Run by map.py
OUT[0] = True
def pick(x, z):
    if math.hypot(x * .8, z) < 8: return 'soil', (1.3, 1.2, 1.08), 0
    return 'soil', (1.12, 1.06, 1), .85 if abs(x) > 27 or abs(z) > 19 else .55 * (math.sin(x * .55 + z * .33) + math.sin(z * .6 - x * .27) > .35)
FAR = (5, 10); ground(pick); MUD = (.86, .66, .48); BA = (.95, .82, .6)
def mud(x0, z0, x1, z1, h=1.15): wall(x0, z0, x1, z1, h, 'dplaster', .34, False, MUD)
def hay(x, z, r=1.35):
    f = Fr(x, 0, z, rnd(0, 6)); t = (1, 1, 1); H = [(r * .86, 0), (r, .7), (r * .92, 1.3), (r * .66, 1.9), (r * .3, 2.4), (0, 2.65)]; n = 16
    for (a, y0), (b, y1) in zip(H, H[1:]):
        for k in range(n): p, q = k * 2 * math.pi / n, (k + 1) * 2 * math.pi / n; e = lambda u, w, y: (math.sin(u) * w, y, math.cos(u) * w); quad(f, 'straw', e(p, a, y0), e(q, a, y0), e(q, b, y1), e(p, b, y1), uv=[(k / n * 4, y0 * .6), ((k + 1) / n * 4, y0 * .6), ((k + 1) / n * 4, y1 * .6), (k / n * 4, y1 * .6)], tint=t)
    tube(f, 'flat', [(0, 2.5, 0), (0, 3.1, 0)], .04, (.3, .22, .1), 5); [solid(f, 0, 0, 0, 2 * r * .5, 1.75, 2 * r * .88, 3, a=k * math.pi / 3) for k in range(3)]; solid(f, 0, 1.75, 0, r * .9, .6, r * .9, 3)
def fence(x0, z0, x1, z1, h=1.9, m='tin', tint=(.95, .9, .86)):
    d = math.hypot(x1 - x0, z1 - z0); f = Fr((x0 + x1) / 2, 0, (z0 + z1) / 2, math.atan2(-(z1 - z0), x1 - x0)); box(f, m, 0, .04, 0, d, h, .06, tint=tint, skip='b', big=True); solid(f, 0, 0, 0, d, h + .04, .1, 2)
    for i in range(int(d / 2) + 1): box(f, 'wood', -d / 2 + .05 + i * (d - .1) / max(1, int(d / 2)), 0, -.07, .09, h + .2, .09, tint=(.7, .55, .4), skip='b')
shed(-25, -14, -14, -8, m='tin', tint=(.85, .95, 1.05), h=2.8, rise=1.3); shed(14, 25, 8, 14, m='tin', tint=(1, .85, .75), h=2.8, rise=1.3); shed(-25, -18.6, 1, 10, m='dplaster', tint=(1, .8, .62), h=2.7, rise=1.2); shed(18.6, 25, -10, -1, m='dplaster', tint=(1, .8, .62), h=2.7, rise=1.2)
shed(-9, -1, 12.4, 17.6, m='p_teal', h=2.9, rise=1.2); shed(1, 9, -17.6, -12.4, m='p_pink', h=2.9, rise=1.2); shed(-13, -8.5, -3.5, 2.5, m='tin', tint=(.8, 1, .85), h=2.5, rise=.9); shed(8.5, 13, -2.5, 3.5, m='tin', tint=(.95, .9, .8), h=2.5, rise=.9)
row(-X, -Z, 0, 76, [(13, 1, P('brick', old=True)), (12, 2, P('p_cream', old=True)), (14, 1, P('p_teal', old=True)), (12, 2, P('brick', old=True)), (13, 1, P('p_yellow', old=True)), (12, 2, P('p_white', old=True))]); row(X, Z, math.pi, 76, [(12, 2, P('p_pink', old=True)), (14, 1, P('brick', old=True)), (12, 2, P('p_lime', old=True)), (13, 1, P('p_white', old=True)), (12, 2, P('brick', old=True)), (13, 1, P('p_orange', old=True))])
row(-X, Z, math.pi / 2, 52, [(13, 1, P('p_cream', old=True)), (13, 2, P('brick', old=True)), (13, 1, P('p_yellow', old=True)), (13, 2, P('p_teal', old=True))]); row(X, -Z, -math.pi / 2, 52, [(13, 2, P('p_orange', old=True)), (13, 1, P('brick', old=True)), (13, 2, P('p_white', old=True)), (13, 1, P('p_cream', old=True))])
# the yard: the old tree with its seat, mats, hay
tree(0, 0, 5.4, 3.6, 1.5); g = Fr(0, 0, 0)
for k in range(10): a = k * math.pi / 5; box(g.at(math.sin(a) * 1.55, 0, math.cos(a) * 1.55, a), 'conc', 0, 0, 0, 1.06, .46, .6, tint=CONC, skip='b')
for k in range(5): solid(g, 0, 0, 0, 1.02, .46, 3.66, a=k * math.pi / 5)
hay(-5, -6.4); hay(5, 6.4); hay(-15.6, 5.4, 1.2); hay(15.6, -5.4, 1.2); hay(-29.5, -4, 1.3); hay(29.5, 4, 1.3); hay(-3.5, 22, 1.2); hay(3.5, -22, 1.2)
mud(-6.5, 5.2, -1.5, 7.6); mud(1.5, -7.6, 6.5, -5.2); mud(-16.4, -3.4, -16.4, .6); mud(16.4, -.6, 16.4, 3.4); mud(-12, 9, -12, 14); mud(12, -14, 12, -9); mud(-30, -14.6, -26.8, -11.6); mud(26.8, 11.6, 30, 14.6); mud(-10.5, -19, -4.5, -19); mud(4.5, 19, 10.5, 19)
fence(-13.8, -14.2, -9.4, -14.2); fence(9.4, 14.2, 13.8, 14.2); fence(-32, 3, -28, 3); fence(28, -3, 32, -3)
bed(-18, -18.5, 10, 4); bed(18, 18.5, 10, 4); bed(-18, 15.8, 8, 5.5); bed(18, -15.8, 8, 5.5); bed(6, 10, 5, 3.4); bed(-6, -10, 5, 3.4)
for x, z in ((-28, 12), (28, -12), (-12.4, -7), (12.4, 7), (-33.5, -8.5), (33.5, 8.5), (-15, 20.5), (15, -20.5), (-27.6, -18.8), (27.6, 18.8)): banana(x, z, 3)
tree(-32, 21, 4.6, 2.8); tree(32, -21, 4.6, 2.8); tree(-12, 6.2, 4.2, 2.3); tree(12, -6.2, 4.2, 2.3); palm(-34, 0, 7.6); palm(34, 1, 7.2); palm(10.8, 22.6, 8); palm(-10.8, -22.6, 8)
bricks(-27.6, -7.6, 1.5, 2); bricks(27.6, 7.6, 1.5, 2); bricks(-.5, 9.9, .1, 2.2); bricks(.5, -9.9, .1, 2.2); cng(W0, -31, -20.6, .7); cng(W0, 31, 20.6, -2.4)
for x, z in ((-13.6, -6.4), (13.6, 6.4), (-9.6, 11.8), (9.6, -11.8)): prop(W0, R.choice(['Barrel_01', 'barrel_03']), x, 0, z, rnd(0, 6), 1.05, (.58, .95, .58))
for x, z in ((-8, 3.4), (8, -3.4), (-17.4, 9), (17.6, -8.4)): prop(W0, 'planter_pot_clay', x, 0, z, 0, 1.5)
