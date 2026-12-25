"""Race cars with real bodywork: a smooth shell, carved wheel arches, glass, panel gaps, lamps and trim. Nose faces +Y.
Wheels are separate models (wheel_car, wheel_off): the racer puts them at (+-1.05, +-1.35), radius 0.42 (truck 1.6, 0.475)."""
from lib import model, TAU
import math

GAP, BLACK, LAMP, TAIL, DARKGLASS = '#08090b', '#0d0e11', 'G#fff6d8', 'G#d81e1e', 'S#16181d'

def half(pts):
    """mirror the right half of a ring: starts and ends on the middle line"""
    return pts + [(-x, z) for x, z in reversed(pts[1:-1])]

def st(y, w, z0, zw, zs, zd, deck=0.78, sill=0.93, crown=0.03, under=0.8):
    """one slice of a body: half width, floor, waist, shoulder, deck height"""
    return [(x, y, z) for x, z in half([(0, z0), (w * under, z0), (w * sill, z0 + 0.1), (w, zw), (w * 0.965, zs), (w * deck, zd), (0, zd + crown)])]

def cab(y, w, zb, zt, top=0.8, mid=0.95, crown=0.03):
    h = zt - zb
    return [(x, y, z) for x, z in half([(0, zb - 0.12), (w, zb - 0.12), (w * mid, zb + h * 0.45), (w * top, zt), (0, zt + crown)])]

def both(fn):
    for s in (-1, 1):
        fn(s)

def body(m, rings, wx=1.05, wz=1.35, wr=0.42, zc=None, arch=1.1, lip='TS', deep=0.52):
    """the shell with its four arches cut out and a rolled lip around each"""
    R, zc = wr * arch, wr if zc is None else zc
    def tools(k):
        for sy in (-1, 1):
            both(lambda s: k.cyl(s * (wx + 0.5 - deep / 2), sy * wz, zc, R, deep + 1.0, BLACK, 30, axis='x'))
    m.cut(lambda k: k.skin(rings, 'TS', 2), tools)
    tree = m.surface()
    for sy in (-1, 1):
        def lipped(s):
            pts = [(s * 1.5, sy * wz + math.cos(a) * R * 1.05, zc + math.sin(a) * R * 1.05) for a in (math.pi * (k / 12 * 1.12 - 0.06) for k in range(13))]
            m.strip(tree, pts, 0.055, lip, 0.014, 2, 1, toward=(-s, 0, 0))
        both(lipped)
    return tree

def glass(m, rings, roof, pillars, width=1.0, trim=BLACK, roofmat='TS'):
    """cabin: a glass shell with a painted roof and pillars on it. roof = (front y, back y)"""
    k = m._part(lambda q: q.skin(rings, 'W#141c27', 2))
    tree = k.surface()
    m._take(k._mesh())
    m.strip(tree, [(0, roof[0], 3), (0, (roof[0] + roof[1]) / 2, 3), (0, roof[1], 3)], width, roofmat, 0.016, 4, 6, toward=(0, 0, -1))
    for pts, w in pillars:
        both(lambda s: m.strip(tree, [(s * x, y, z) for x, y, z in pts], w, 'TS', 0.013, 4, 1))
    return tree

def gap(m, tree, pts, w=0.013, mirror=True, toward=None, soft=False, closed=False):
    def one(s):
        m.strip(tree, [(s * x, y, z) for x, y, z in pts], w, GAP, 0.004, 5, 1, soft=soft, closed=closed, toward=toward and (s * toward[0], toward[1], toward[2]))
    both(one) if mirror else one(1)

def dense(pts, n=5):
    out = []
    for a, b in zip(pts, pts[1:]):
        out += [tuple(p + (q - p) * k / n for p, q in zip(a, b)) for k in range(n)]
    return out + [pts[-1]]

def doors(m, tree, y0, y1, zb, zt, handle=True):
    """door gaps on both flanks, thrown on from the side, with a flush handle"""
    gap(m, tree, dense([(2, y0 + 0.05, zt), (2, y0, (zb + zt) / 2), (2, y0 + 0.08, zb), (2, y1 - 0.1, zb), (2, y1, zb + 0.12), (2, y1 - 0.02, zt)]), toward=(-1, 0, 0))
    if handle:
        both(lambda s: m.strip(tree, [(s * 2, y1 + 0.13, zt - 0.1), (s * 2, y1 + 0.3, zt - 0.1)], 0.035, 'C#c9ced8', 0.014, 2, 1, toward=(-s, 0, 0)))

def mirrors(m, x, y, z):
    def one(s):
        m.tube([(s * (x - 0.12), y, z - 0.05), (s * (x + 0.02), y, z + 0.01)], 0.018, BLACK, 6, 1)
        m.ball(s * (x + 0.09), y, z + 0.045, 0.1, 'TS', 2, sx=1.0, sy=0.62, sz=0.62)
        m.box(s * (x + 0.09), y - 0.058, z + 0.005, 0.14, 0.012, 0.08, 'C#dfe6ee', 0.004)
    both(one)

def exhaust(m, x, y, z, r=0.055):
    def one(s):
        m.lathe_y(s * x, y, z, [(r * 0.7, 0.16), (r, 0.16), (r * 1.08, 0.0), (r * 0.86, 0.0), (r * 0.8, 0.1), (0.001, 0.1)], 'C#c9ced8')
    both(one)

def wing(m, y, z, w, d, up, plate=0.2):
    n = 7
    prof = [(d * 0.5, 0.0), (d * 0.36, 0.035), (0.0, 0.05), (-d * 0.4, 0.03), (-d * 0.5, 0.0), (0.0, -0.012)]
    m.skin([[(x, y + py, z + up + pz + 0.03 * (1 - (x / w * 2) ** 2)) for py, pz in prof] for x in (w * (k / (n - 1) - 0.5) for k in range(n))], 'US', 1)
    def one(s):
        m.side([(y + d * 0.62, z + up + 0.07), (y + d * 0.5, z + up - plate * 0.6), (y - d * 0.45, z + up - plate * 0.7), (y - d * 0.62, z + up + 0.1)], 0.022, 'TS', s * w / 2, 0.006)
        m.side([(y + d * 0.25, z - 0.06), (y + d * 0.34, z + up), (y + d * 0.0, z + up), (y - d * 0.2, z - 0.06)], 0.03, BLACK, s * w * 0.3, 0.006)
    both(one)

def splitter(m, y, w, z=0.2):
    m.prism([(-w, 0), (w, 0), (w, 0.03), (-w, 0.03)], 0.34, BLACK, 0, y, z, 0.01)
    both(lambda s: m.box(s * w, y - 0.02, z, 0.02, 0.3, 0.13, BLACK, 0.006))

def diffuser(m, y, w, z=0.2):
    m.box(0, y, z, w, 0.3, 0.1, BLACK, 0.02)
    for k in range(5):
        m.box((k / 4 - 0.5) * w * 0.8, y - 0.16, z - 0.02, 0.018, 0.12, 0.13, '#202329', 0.004)

def grille(m, y, z, w, h, rows=4, mat='M#2a2d33'):
    m.box(0, y, z, w, 0.05, h, BLACK, 0.015)
    m.sharp = True
    for k in range(rows):
        m.box(0, y + 0.03, z + h * (k + 0.5) / rows - 0.008, w * 0.95, 0.018, 0.016, mat)
    m.sharp = False

def lamp(m, tree, pts, w, mat=LAMP, frame=True, toward=None):
    """a lamp that follows the bodywork: black surround, bright lens"""
    def one(s):
        P = [(s * x, y, z) for x, y, z in pts]
        if frame:
            m.strip(tree, P, [v + 0.045 for v in w], DARKGLASS, 0.007, 5, 3)
        m.strip(tree, P, w, mat, 0.014, 5, 2)
    both(one)

def car(name, build, budget=6000):
    @model('cars', name, ground=False, angle=34, max_tris=budget, exact=True)
    def _(m):
        build(m)

def rr(y, x, w, z0, z1, r=0.06, top=1.0):
    """one slice of a rounded box: centre x, half width, bottom, top; `top` narrows the upper edge"""
    t, r = w * top, min(r, w * 0.8, (z1 - z0) * 0.45)
    return [(x + a, y, b) for a, b in [(-w + r, z0), (w - r, z0), (w, z0 + r), (w, (z0 + z1) / 2), (t, z1 - r), (t - r, z1), (0, z1 + 0.004), (-t + r, z1), (-t, z1 - r), (-w, (z0 + z1) / 2), (-w, z0 + r)]]

def hood(m, t, y0, y1, w0, w1):
    gap(m, t, dense([(w0, y0, 3), (w1, y1, 3), (0, y1 + 0.05, 3)], 8), toward=(0, 0, -1))

def stripes(m, layers, xs, w, mat='US'):
    """layers: (surface, y from, y to, lift)"""
    for x in xs:
        for t, a, b, lift in layers:
            m.strip(t, [(x, a, 3), (x, b, 3)], w, mat, lift, 6, 2, toward=(0, 0, -1))

# ---------- roadster: a low sports coupe
def roadster(m):
    t = body(m, [st(2.12, .84, .32, .44, .52, .56), st(2.04, 1.02, .23, .45, .62, .66), st(1.78, 1.18, .2, .50, .82, .82, .68), st(1.35, 1.25, .2, .56, 1.02, .92, .60), st(.92, 1.17, .2, .56, .95, .92, .66),
                 st(.2, 1.06, .2, .58, .84, .92, .8), st(-.6, 1.09, .2, .60, .90, .95, .8), st(-1.3, 1.26, .21, .64, 1.06, 1.0, .66), st(-1.8, 1.18, .24, .66, .98, 1.0, .74), st(-2.08, 1.02, .30, .64, .88, .95, .8), st(-2.15, .9, .38, .62, .80, .88, .8)])
    g = glass(m, [cab(1.02, .72, .84, .88), cab(.92, .80, .86, .92), cab(.35, .86, .90, 1.18, .74), cab(-.15, .87, .92, 1.39, .7), cab(-.75, .86, .94, 1.38, .7), cab(-1.35, .80, .96, 1.16, .74), cab(-1.72, .70, .96, .99), cab(-1.8, .6, .94, .96)],
              (.02, -.86), [([(.72, .96, .92), (.72, .4, 1.19), (.63, -.05, 1.38), (.61, -.4, 1.42), (.62, -.85, 1.39), (.68, -1.3, 1.2), (.66, -1.66, 1.02)], .075), ([(.86, -.62, .94), (.78, -.64, 1.2), (.63, -.66, 1.4)], .07)], 1.16)
    doors(m, t, .72, -.58, .34, .88)
    hood(m, t, 1.0, 1.92, .74, .56); gap(m, t, dense([(.76, -1.78, 3), (.74, -2.0, 3), (0, -2.04, 3)], 6), toward=(0, 0, -1))
    lamp(m, t, [(1.06, 1.72, .86), (.98, 1.9, .76), (.74, 2.06, .66)], [.05, .14, .09]); lamp(m, t, [(1.0, -2.06, .80), (.6, -2.15, .82), (.02, -2.16, .82)], [.10, .07, .05], TAIL)
    grille(m, 2.05, .32, 1.1, .16, 3); both(lambda s: m.box(s * .78, 1.96, .32, .24, .14, .14, BLACK, .03)); splitter(m, 1.94, .92, .19); diffuser(m, -1.96, 1.3, .22)
    both(lambda s: m.side([(.86, .19), (.86, .27), (-.86, .27), (-.86, .19)], .05, BLACK, s * 1.03, .012)); both(lambda s: m.strip(t, [(s * 2, -.70, .74), (s * 2, -.88, .76)], [.03, .18], BLACK, .008, 4, 1, toward=(-s, 0, 0)))
    stripes(m, [(t, 1.98, 1.06, .006), (g, .0, -.84, .022), (t, -1.84, -2.03, .006)], (-.21, .21), .17)
    mirrors(m, .92, .66, 1.0); exhaust(m, .42, -2.16, .32); wing(m, -1.92, 1.0, 1.86, .36, .27)
car('car_roadster', roadster)

# ---------- muscle: long bonnet, square shoulders, scoop
def muscle(m):
    t = body(m, [st(2.12, 1.0, .34, .52, .80, .86, .84), st(2.08, 1.08, .26, .54, .92, .96, .84), st(1.8, 1.2, .22, .60, 1.04, 1.02, .8), st(1.35, 1.26, .22, .62, 1.10, 1.05, .76), st(.9, 1.2, .22, .62, 1.06, 1.05, .78),
                 st(.2, 1.10, .22, .64, 1.0, 1.05, .86), st(-.6, 1.12, .22, .66, 1.02, 1.08, .86), st(-1.3, 1.27, .23, .68, 1.12, 1.10, .74), st(-1.8, 1.2, .26, .70, 1.08, 1.12, .8), st(-2.06, 1.08, .30, .70, 1.0, 1.10, .86), st(-2.12, 1.0, .38, .70, .92, 1.02, .86)], arch=1.12)
    g = glass(m, [cab(.72, .78, .98, 1.02), cab(.62, .84, 1.0, 1.06), cab(.2, .88, 1.02, 1.34, .78), cab(-.05, .89, 1.03, 1.5, .76), cab(-.8, .88, 1.05, 1.48, .76), cab(-1.3, .82, 1.07, 1.26, .78), cab(-1.62, .74, 1.07, 1.1), cab(-1.7, .66, 1.05, 1.08)],
              (.04, -.9), [([(.76, .66, 1.06), (.76, .3, 1.32), (.70, -.02, 1.48), (.69, -.4, 1.53), (.69, -.9, 1.46), (.72, -1.3, 1.26), (.7, -1.58, 1.12)], .085), ([(.88, -.74, 1.06), (.82, -.8, 1.28), (.69, -.84, 1.49)], .16)], 1.26)
    doors(m, t, .66, -.6, .36, 1.0); hood(m, t, .78, 2.0, .80, .80); gap(m, t, dense([(.82, -1.72, 3), (.82, -2.02, 3), (0, -2.03, 3)], 6), toward=(0, 0, -1))
    m.box(0, 2.08, .62, 1.9, .06, .26, BLACK, .03)
    for x in (-.78, -.52, .52, .78): m.lathe_y(x, 2.1, .75, [(.001, .035), (.08, .03), (.105, .0), (.12, -.03)], LAMP, 14); m.torus(x, 2.1, .75, .112, .014, 'C#c9ced8', 16, 6, axis='y')
    grille(m, 2.08, .66, .72, .18, 4); m.tube([(-1.02, 1.98, .42), (-.9, 2.16, .42), (0, 2.2, .42), (.9, 2.16, .42), (1.02, 1.98, .42)], .05, 'C#c9ced8', 8, 4)
    m.tube([(-1.02, -2.0, .46), (-.9, -2.16, .46), (0, -2.2, .46), (.9, -2.16, .46), (1.02, -2.0, .46)], .05, 'C#c9ced8', 8, 4)
    for x in (.36, .60, .84): lamp(m, t, [(x - .09, -2.14, .84), (x + .09, -2.12, .84)], [.13, .13], TAIL)
    m.skin([rr(1.72, 0, .30, .98, 1.10, .05, .9), rr(1.66, 0, .33, .98, 1.16, .05, .9), rr(1.3, 0, .33, .98, 1.17, .05, .9), rr(.92, 0, .27, .98, 1.08, .05, .9)], 'TS', 1); m.box(0, 1.715, 1.06, .5, .03, .075, BLACK, .015)
    stripes(m, [(t, 2.04, 1.76, .006), (t, .9, .76, .006), (g, -.02, -.88, .022), (t, -1.76, -2.04, .006)], (-.23, .23), .2)
    both(lambda s: m.strip(t, [(s * 2, .7, .92), (s * 2, -.55, .94), (s * 2, -.95, .98)], [.02, .05, .10], 'US', .006, 6, 1, toward=(-s, 0, 0)))
    mirrors(m, .95, .46, 1.14); exhaust(m, .55, -2.2, .30, .06); diffuser(m, -2.0, 1.2, .22); m.skin([[(x, -2.02 + a, 1.12 + b) for a, b in ((.12, -.02), (-.06, -.03), (-.13, .09), (-.1, .1), (.02, .04))] for x in (-1.0, -.6, 0, .6, 1.0)], 'TS', 1)
car('car_muscle', muscle)

# ---------- rally: a tall hot hatch with a roof scoop and spot lamps
def rally(m):
    t = body(m, [st(2.06, .94, .34, .50, .66, .72, .82), st(1.98, 1.06, .26, .52, .78, .84, .8), st(1.7, 1.2, .24, .58, .98, .94, .74), st(1.35, 1.28, .24, .62, 1.10, 1.0, .7), st(.92, 1.2, .24, .62, 1.04, 1.02, .74),
                 st(.2, 1.09, .24, .64, .98, 1.04, .84), st(-.6, 1.11, .24, .66, 1.0, 1.08, .84), st(-1.3, 1.28, .25, .70, 1.14, 1.12, .72), st(-1.7, 1.2, .28, .72, 1.1, 1.14, .78), st(-1.94, 1.08, .32, .70, 1.0, 1.1, .84), st(-2.0, 1.0, .40, .70, .92, 1.02, .84)], arch=1.14)
    g = glass(m, [cab(1.04, .76, .96, .99), cab(.94, .84, .97, 1.03), cab(.46, .88, 1.0, 1.36, .8), cab(.1, .89, 1.02, 1.58, .77), cab(-.7, .89, 1.04, 1.6, .77), cab(-1.35, .87, 1.06, 1.56, .78), cab(-1.72, .82, 1.06, 1.3, .8), cab(-1.86, .76, 1.06, 1.12, .84)],
              (.18, -1.44), [([(.76, .98, 1.03), (.76, .55, 1.32), (.71, .15, 1.55), (.70, -.4, 1.62), (.70, -1.0, 1.61), (.71, -1.4, 1.54)], .085), ([(.88, -.22, 1.06), (.82, -.24, 1.32), (.70, -.26, 1.6)], .075), ([(.86, -1.3, 1.1), (.80, -1.38, 1.32), (.71, -1.42, 1.54)], .2)], 1.3)
    doors(m, t, .74, -.22, .36, .98); doors(m, t, -.24, -.86, .36, 1.0); hood(m, t, 1.04, 1.86, .76, .7)
    lamp(m, t, [(1.08, 1.68, .92), (.98, 1.86, .84), (.70, 2.0, .76)], [.08, .17, .12]); both(lambda s: lamp_v(m, t, s)); grille(m, 2.0, .56, .9, .14, 3); grille(m, 2.0, .34, 1.3, .14, 3)
    for x in (-.57, -.19, .19, .57): m.lathe_y(x, 2.1, .60, [(.001, .06), (.12, .05), (.135, .02), (.13, -.02), (.05, -.08), (.001, -.08)], 'S#1a1c21', 14); m.lathe_y(x, 2.155, .60, [(.001, .018), (.105, .006), (.11, -.01)], LAMP, 14)
    m.tube([(-.76, 1.98, .46), (-.6, 2.08, .46), (.6, 2.08, .46), (.76, 1.98, .46)], .022, BLACK, 6, 2)
    m.skin([rr(.02, 0, .2, 1.56, 1.66, .04, .9), rr(-.02, 0, .23, 1.56, 1.74, .05, .9), rr(-.3, 0, .22, 1.56, 1.72, .05, .9), rr(-.58, 0, .16, 1.56, 1.62, .03, .9)], 'US', 1); m.box(0, .02, 1.63, .32, .03, .06, BLACK, .012)
    stripes(m, [(t, 1.94, 1.1, .006)], (0,), .5); both(lambda s: m.strip(t, [(s * 2, .84, .52), (s * 2, -.86, .72)], [.09, .24], 'US', .006, 8, 1, toward=(-s, 0, 0)))
    both(lambda s: m.box(s * 1.08, .82, .16, .03, .04, .3, BLACK, .006)); both(lambda s: m.box(s * 1.08, -1.88, .14, .03, .04, .32, BLACK, .006))
    mirrors(m, .93, .7, 1.1); splitter(m, 1.9, .94, .22); diffuser(m, -1.84, 1.3, .24); exhaust(m, .56, -2.04, .32, .07); wing(m, -1.78, 1.46, 1.66, .34, .2, .16)
def lamp_v(m, t, s):
    m.strip(t, [(s * 1.0, -1.92, 1.02), (s * .98, -2.0, .84), (s * .96, -2.0, .68)], .17, DARKGLASS, .007, 4, 2); m.strip(t, [(s * 1.0, -1.92, 1.0), (s * .98, -2.0, .84), (s * .96, -2.0, .7)], .11, TAIL, .014, 4, 2)
car('car_rally', rally)

# ---------- hyper: cab forward, big side intakes, tail blade
def hyper(m):
    t = body(m, [st(2.16, .72, .28, .34, .38, .40), st(2.06, .98, .2, .36, .50, .50, .7), st(1.8, 1.19, .18, .48, .88, .80, .64), st(1.35, 1.27, .18, .56, 1.08, .96, .62), st(.95, 1.17, .18, .54, 1.0, .92, .64),
                 st(.35, 1.02, .18, .48, .74, .86, .8), st(-.35, 1.04, .18, .54, .84, .92, .8), st(-.85, 1.18, .19, .62, 1.0, .98, .72), st(-1.35, 1.3, .2, .66, 1.10, 1.0, .62), st(-1.85, 1.2, .26, .68, .98, .98, .7), st(-2.12, 1.06, .38, .66, .84, .90, .8), st(-2.18, .96, .46, .64, .76, .82, .8)], arch=1.1)
    g = glass(m, [cab(1.36, .54, .70, .73), cab(1.24, .66, .73, .80), cab(.7, .78, .82, 1.1, .7), cab(.15, .80, .86, 1.27, .62), cab(-.45, .78, .9, 1.25, .58), cab(-1.1, .62, .94, 1.12, .6), cab(-1.75, .4, .95, 1.0, .7), cab(-1.86, .3, .92, .95)],
              (.2, -.42), [([(.62, 1.2, .82), (.62, .7, 1.09), (.53, .2, 1.27), (.49, -.4, 1.27), (.44, -1.1, 1.13), (.32, -1.7, 1.01)], .07)], .98)
    for y in (-.72, -.92, -1.12, -1.32, -1.52): m.strip(g, dense([(-.36, y - .05, 3), (0, y, 3), (.36, y - .05, 3)], 3), .085, BLACK, .024, 1, 1, soft=False, toward=(0, 0, -1))
    doors(m, t, .74, -.34, .34, .82, False); hood(m, t, 1.36, 1.98, .58, .5)
    both(lambda s: m.strip(t, [(s * 2, -.36, .62), (s * 2, -.6, .64), (s * 2, -.84, .72)], [.06, .26, .40], BLACK, .008, 6, 2, toward=(-s, 0, 0))); both(lambda s: m.strip(t, [(s * 2, .5, .36), (s * 2, -.3, .42), (s * 2, -.8, .5)], [.02, .05, .06], 'US', .010, 6, 1, toward=(-s, 0, 0)))
    lamp(m, t, [(1.1, 1.68, .80), (1.0, 1.86, .66), (.74, 2.04, .52)], [.03, .08, .05]); lamp(m, t, [(1.04, 1.76, .66), (.9, 1.94, .55)], [.03, .04], LAMP, False)
    lamp(m, t, [(1.08, -2.06, .80), (.6, -2.18, .76), (.0, -2.2, .76)], [.05, .045, .045], TAIL); both(lambda s: m.box(s * .7, 2.0, .24, .42, .16, .14, BLACK, .03)); splitter(m, 1.98, .96, .16); m.box(0, 2.1, .2, 1.6, .12, .025, 'US', .008)
    m.box(0, -2.12, .42, 1.6, .12, .22, BLACK, .04); diffuser(m, -2.02, 1.5, .2); m.lathe_y(-.12, -2.26, .52, [(.05, .14), (.07, .14), (.078, 0), (.06, 0), (.055, .08), (.001, .08)], 'C#c9ced8'); m.lathe_y(.12, -2.26, .52, [(.05, .14), (.07, .14), (.078, 0), (.06, 0), (.055, .08), (.001, .08)], 'C#c9ced8')
    mirrors(m, .86, .86, .98); wing(m, -1.86, 1.0, 2.0, .42, .34, .16); m.side([(-.6, 1.24), (-1.1, 1.14), (-1.84, .98), (-1.9, 1.3), (-1.7, 1.3)], .025, 'TS', 0, .006)
car('car_hyper', hyper)

# ---------- truck: a lifted pickup
def truck(m):
    m.box(0, 0, .42, 1.5, 4.3, .16, BLACK, .03)
    t = body(m, [rr(2.4, 0, .98, .62, 1.24, .1, .95), rr(2.36, 0, 1.03, .56, 1.32, .09, .94), rr(2.05, 0, 1.06, .52, 1.42, .09, .92), rr(1.6, 0, 1.08, .52, 1.45, .08, .92), rr(1.1, 0, 1.06, .52, 1.45, .08, .93), rr(.2, 0, 1.06, .52, 1.42, .08, .97), rr(-.42, 0, 1.06, .52, 1.42, .06, .98), rr(-.5, 0, 1.06, .52, 1.42, .06, .98), rr(-1.6, 0, 1.08, .52, 1.42, .06, .98), rr(-2.36, 0, 1.06, .56, 1.42, .06, .98), rr(-2.42, 0, 1.03, .60, 1.38, .06, .98)], 1.05, 1.6, .475, .5, 1.2, BLACK)
    g = glass(m, [cab(1.32, .82, 1.4, 1.43, .9), cab(1.2, .9, 1.4, 1.5, .88), cab(.78, .92, 1.4, 1.98, .84), cab(.62, .92, 1.4, 2.12, .83), cab(-.2, .92, 1.4, 2.12, .83), cab(-.36, .91, 1.4, 1.98, .85), cab(-.42, .88, 1.4, 1.5, .88)],
              (.66, -.3), [([(.85, 1.26, 1.5), (.82, .86, 1.94), (.77, .6, 2.1), (.77, -.24, 2.12), (.8, -.34, 1.96), (.87, -.4, 1.5)], .11), ([(.92, .16, 1.46), (.86, .16, 1.8), (.77, .16, 2.12)], .08)], 1.52)
    m.box(0, -1.42, 1.405, 1.7, 1.74, .03, 'R#17181c'); m.sharp = True
    for k in range(7): m.box((k - 3) * .23, -1.42, 1.43, .05, 1.7, .014, 'R#24262c')
    m.sharp = False
    both(lambda s: m.skin([rr(y, s * .97, .075, 1.3, 1.62, .03) for y in (-.52, -.56, -1.4, -2.32, -2.36)], 'TS', 1)); m.box(0, -2.35, 1.3, 1.9, .09, .32, 'TS', .03); m.box(0, -.55, 1.3, 1.9, .07, .32, 'TS', .02)
    both(lambda s: m.box(s * .97, -1.44, 1.615, .17, 1.84, .03, BLACK, .01)); doors(m, t, 1.0, .14, .58, 1.4); doors(m, t, .12, -.4, .58, 1.4); hood(m, t, 1.3, 2.28, .86, .84); both(lambda s: m.strip(t, [(s * .5, 2.2, 3), (s * .5, 1.36, 3)], .05, 'TS', .02, 4, 2, toward=(0, 0, -1)))
    m.box(0, 2.4, .86, 1.5, .07, .36, BLACK, .04); m.sharp = True
    for k in range(4): m.box(0, 2.445, .92 + k * .08, 1.26, .02, .03, 'C#aab0bd')
    m.sharp = False
    both(lambda s: m.box(s * .82, 2.4, .9, .28, .1, .26, DARKGLASS, .04)); both(lambda s: m.box(s * .82, 2.44, .94, .2, .05, .17, LAMP, .03)); both(lambda s: m.box(s * .94, -2.4, .84, .16, .06, .4, TAIL, .025)); m.box(0, -2.415, 1.0, 1.2, .02, .2, 'S#2a2d33', .01)
    m.skin([rr(y, 0, w, .5, .78, .06) for y, w in ((2.36, 1.04), (2.4, 1.05), (2.54, .98), (2.58, .9))], 'M#5b606c', 1); m.tube([(-.62, 2.5, .72), (-.6, 2.62, .9), (-.5, 2.62, 1.12), (.5, 2.62, 1.12), (.6, 2.62, .9), (.62, 2.5, .72)], .035, BLACK, 8, 3); m.tube([(-.9, -2.44, .56), (.9, -2.44, .56)], .06, 'M#5b606c', 8, 1)
    both(lambda s: m.tube([(s * 1.02, .98, .56), (s * 1.14, .86, .44), (s * 1.14, -.8, .44), (s * 1.02, -.92, .56)], .045, BLACK, 7, 3)); m.tube([(-.72, -.42, 1.42), (-.7, -.46, 2.1), (-.6, -.48, 2.22), (.6, -.48, 2.22), (.7, -.46, 2.1), (.72, -.42, 1.42)], .045, BLACK, 8, 3)
    m.box(0, .52, 2.18, 1.3, .1, .09, BLACK, .03)
    for x in (-.48, -.16, .16, .48): m.lathe_y(x, .585, 2.25, [(.001, .03), (.09, .02), (.1, -.0), (.06, -.07)], LAMP, 12)
    mirrors(m, 1.06, 1.0, 1.52); exhaust(m, .62, -2.5, .46, .055)
car('car_truck', truck)
