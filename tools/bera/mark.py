"""The name of the game as one drawing. mark.py <saira-stencil-one-latin-400-normal.woff2 or .ttf> : prints the two paths (the font is OFL, @fontsource/saira-stencil-one)"""
import sys; from fontTools.ttLib import TTFont; from fontTools.pens.svgPathPen import SVGPathPen; from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); cm = f.getBestCmap(); cap = f['OS/2'].sCapHeight or 700
def line(t, x0, base, W, track=0):
    adv = [gs[cm[ord(c)]].width for c in t]; s = W / (sum(adv) + track * (len(t) - 1)); x = x0; o = []
    for c, a in zip(t, adv): p = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.')); gs[cm[ord(c)]].draw(TransformPen(p, (s, 0, 0, -s, x, base))); o.append(p.getCommands()); x += (a + track) * s
    return ''.join(o), cap * s
h2 = line('BERA', 0, 0, 300)[1]; h1 = line('CALL OFF', 0, 0, 296, 30)[1]; H = h1 + 9 + h2; a = line('CALL OFF', 2, h1, 296, 30)[0]; b = line('BERA', 0, H, 300)[0]
print(round(H)); print(a); print(b)
