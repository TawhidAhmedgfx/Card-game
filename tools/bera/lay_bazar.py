# বেড়া বাজার: streets, four blocks of houses, the market hall in the middle. Run by map.py
for i in range(-19, 19):
    for j in range(-13, 13):
        x, z = i * 2, j * 2; mid = abs(z + 1) < 5 and abs(x + 1) < 25; quad(W0, 'pave' if (abs(x + 1) < 9 and abs(z + 1) < 7) else 'road', (x, 0, z + 2), (x + 2, 0, z + 2), (x + 2, 0, z), (x, 0, z), big=True, tint=(1.16, 1.08, .96) if not mid else (1.1, 1.05, .97))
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
stall(h.at(-3.4, .16, 2.4, math.pi / 2), 2.8, 0); stall(h.at(3.4, .16, -2.4, -math.pi / 2), 2.8, 1)
prop(h, 'plastic_monobloc_chair_01', -3.2, .16, -1.4, 1, 1, (.5, .8, .5)); prop(h, 'plastic_monobloc_chair_01', 3.3, .16, 1.6, -2, 1, (.5, .8, .5))
sign(h.at(0, 0, 5.32), 0, 2.95, 6.2, 1.0, 0, 21); sign(h.at(0, 0, -5.32, math.pi), 0, 2.95, 6.2, 1.0, 0, 21)
# ---- cover in the lanes ----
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
banner(-24, -11, -38, -11, 4.6, 22); banner(24, 11, 38, 11, 4.6, 23); banner(-3, -17, -3, -26, 4.7, 20, 1.1); banner(3, 16, 3, 26, 4.7, 19, 1.1)
POLES = [(-25.2, -18.2), (-6.6, -18.2), (6.8, -18.2), (25.2, -18.2), (-25.2, 17.2), (-6.8, 17.2), (6.6, 17.2), (25.2, 17.2)]
for x, z in POLES:
    cyl(W0, 'conc', x, 0, z, .15, 8.2, tint=(.85, .83, .8), n=8); solid(W0, x, 0, z, .3, 8, .3); box(Fr(x, 7.4, z), 'flat', 0, 0, 0, 1.4, .1, .1, tint=(.12, .1, .09)); prop(W0, 'power_box_01', x, 2.1, z + (.16 if z < 0 else -.16), 0 if z < 0 else math.pi, .7)
for i in range(3):
    for r in (0, 4): wires((POLES[r + i][0], 7.5, POLES[r + i][1]), (POLES[r + i + 1][0], 7.5, POLES[r + i + 1][1]), 5)
for r, z in ((0, -26), (4, 26)): [wires((POLES[r + i][0], 7.4, POLES[r + i][1]), (POLES[r + i][0] + rnd(-6, 6), rnd(6, 9), z), 3) for i in range(4)]
wires((-25.2, 7.4, -18.2), (-38, 7, -13), 4); wires((25.2, 7.4, -18.2), (38, 8, -9), 4); wires((-25.2, 7.4, 17.2), (-38, 8, 10), 4); wires((25.2, 7.4, 17.2), (38, 7, 12), 4); wires((-6.6, 7.4, -18.2), (-6.8, 7.4, 17.2), 5); wires((6.8, 7.4, -18.2), (6.6, 7.4, 17.2), 4)
