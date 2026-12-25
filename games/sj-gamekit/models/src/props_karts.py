"""Go-karts, open cars, wheels and what sits on them. Nose faces +Y. The game adds the driver at (0, -0.3), the wheels
(outside W/2, at +-(L/2 - 0.42)) and the steering wheel at (0, 0.42, 0.92)."""
from lib import model, TAU
from props_cars import rr, st, both, gap, dense, lamp, BLACK, LAMP, DARKGLASS, TAIL, GAP
import math

STEEL, CHROME, SEAT = 'M#8b909c', 'C#c9ced8', '~cloth'

def plate(m, pts, h, z, mat='#1d1f27'):
    """a flat plate from its outline seen from above, [(x, y), ...]"""
    with m.at(0, 0, z, rx=-math.pi / 2):
        m.prism(pts, h, mat, bevel=.008)

def chassis(m, W, L, z=0.3):
    """flat floor with side rails, bent front and rear hoops"""
    w, h = W * .43, L * .47
    plate(m, [(-w * .7, -h), (w * .7, -h), (w, -h * .62), (w, h * .5), (w * .62, h), (-w * .62, h), (-w, h * .5), (-w, -h * .62)], .05, z)
    both(lambda s: m.tube([(s * w * .6, -h * 1.0, z + .06), (s * w * .98, -h * .6, z + .06), (s * w * 1.0, 0, z + .06), (s * w * .98, h * .5, z + .06), (s * w * .6, h * 1.0, z + .06)], .035, STEEL, 7, 4))

def bumpers(m, W, L, mat=CHROME, z=.42):
    y, w = L / 2, W * .38
    m.tube([(-w, y - .3, z - .06), (-w, y + .02, z), (-w * .7, y + .12, z), (w * .7, y + .12, z), (w, y + .02, z), (w, y - .3, z - .06)], .04, mat, 8, 4)
    m.tube([(-w, -y + .3, z - .04), (-w, -y + .0, z), (-w * .75, -y - .1, z), (w * .75, -y - .1, z), (w, -y + .0, z), (w, -y + .3, z - .04)], .04, mat, 8, 4)

def nose(m, W, L, top=.66, w=.37, tip=.40, num=True):
    """front fairing: a wedge that opens into a dash, lamps and a number plate"""
    y, a = L / 2, W * w
    k = m._part(lambda q: q.skin([rr(y + .02, 0, a * .74, .32, tip + .04, .05), rr(y - .06, 0, a * .92, .27, tip + .12, .07, .92), rr(y - .4, 0, a * 1.0, .28, top - .06, .1, .84), rr(y - .8, 0, a * .92, .30, top + .06, .12, .8), rr(y - 1.02, 0, a * .82, .32, top + .16, .1, .8), rr(y - 1.12, 0, a * .74, .36, top + .15, .08, .8)], 'TS', 2))
    t = k.surface(); m._take(k._mesh())
    lamp(m, t, [(a * .9, y - .30, tip + .16), (a * .78, y - .12, tip + .13), (a * .5, y - .02, tip + .08)], [.03, .11, .07])
    m.strip(t, [(0, y - .08, 3), (0, y - .82, 3)], a * .62, 'US', .006, 6, 3, toward=(0, 0, -1))
    if num: m.strip(t, [(0, y - .24, 3), (0, y - .54, 3)], a * .42, BLACK, .012, 4, 2, toward=(0, 0, -1))
    m.skin([rr(y - .2 + d, 0, W * v, .235, .30, .02) for d, v in ((-.12, .40), (0, .43), (.1, .40), (.16, .32))], 'US', 1)
    gap(m, t, dense([(a * 2, y - .72, .3), (a * 2, y - .74, .5), (a * .6, y - .76, 1.0)], 4))
    return t

def pods(m, W, L, z=.34, h=.38, vent=True, stripe=True):
    """side fairings with an open intake at the front and louvres"""
    x, l = W / 2 - .19, L * .3
    def one(s):
        k = m._part(lambda q: q.skin([rr(-l * 1.1, s * (x - .03), .10, z + .04, z + h * .62, .05), rr(-l * .95, s * x, .17, z, z + h * .92, .07, .9), rr(-l * .2, s * x, .19, z, z + h * 1.06, .08, .86), rr(l * .55, s * x, .18, z, z + h * .9, .07, .88), rr(l * .86, s * (x + .01), .165, z + .01, z + h * .74, .06, .9)], 'TS', 1))
        t = k.surface(); m._take(k._mesh())
        m.box(s * (x + .01), l * .87, z + .06, .24, .05, h * .5, BLACK, .03)
        if stripe: m.strip(t, [(s * 3, l * .74, z + h * .34), (s * 3, 0, z + h * .42), (s * 3, -l * .95, z + h * .62)], [.05, .09, .16], 'US', .006, 6, 1, toward=(-s, 0, 0))
        if vent:
            for i in range(4): m.strip(t, [(s * (x - .09), -l * (.25 + i * .13), 3), (s * (x + .10), -l * (.31 + i * .13), 3)], .035, BLACK, .006, 2, 1, toward=(0, 0, -1))
    both(one)

def seat(m, y=-.42, z=.36, back=.62, colour='US'):
    """bucket seat: curved shell, padded middle, bolsters, belts"""
    with m.at(0, y - .06, z, rx=.16):
        m.skin([[(x, d + (abs(x) / .33) ** 2 * .10, h) for x, d in ((-.33 * w, .0), (-.17 * w, -.02), (0, -.03), (.17 * w, -.02), (.33 * w, .0), (.35 * w, -.05), (.17 * w, -.10), (0, -.11), (-.17 * w, -.10), (-.35 * w, -.05))] for h, w in ((0, .95), (back * .3, 1.0), (back * .62, 1.0), (back * .86, .74), (back * 1.0, .58))], '#1d1f26', 1)
        m.skin([rr(.02, 0, .17, .06, back * .84, .06, .8), rr(.045, 0, .15, .1, back * .8, .06, .8)], colour + SEAT, 1)
        both(lambda s: m.skin([rr(.0, s * .26, .055, .02, back * .62, .04), rr(.10, s * .275, .04, .04, back * .56, .04)], '#2b2e38~cloth', 1))
        both(lambda s: m.box(s * .085, .052, back * .3, .04, .01, back * .5, 'R#c5202a', .003))
    m.skin([rr(y - .02, 0, .3, z - .07, z + .06, .05), rr(y + .2, 0, .32, z - .07, z + .07, .05), rr(y + .44, 0, .29, z - .07, z + .08, .05)], '#24262e~cloth', 1)

def engine(m, L, z=.42, big=1.0, stacks=True):
    """air-cooled engine: finned head, carburettor, chain cover and two bent headers"""
    y = -L / 2 + .40
    m.skin([rr(y + a, 0, .36 * big, z, z + b, .06, .92) for a, b in ((.24, .2), (.2, .24), (-.18, .24), (-.23, .19))], STEEL, 1)
    m.sharp = True
    for k in range(6): m.box(0, y, z + .235 + k * .034, (.54 - .02 * k) * big, .34, .018, 'M#aab0bd')
    m.sharp = False
    m.box(0, y, z + .22, .42 * big, .26, .2, 'M#4a4e59', .01); m.skin([rr(y + a, 0, .2 * big, z + .42, z + .42 + b, .04, .85) for a, b in ((.16, .05), (.12, .09), (-.12, .09), (-.16, .05))], 'US', 1)
    with m.at(0, y + .02, z + .5):
        m.lathe([(.001, 0), (.10, 0), (.115, .02), (.115, .11), (.095, .135), (.001, .14)], CHROME, 14)
    m.cyl(-.36 * big, y, z + .12, .13, .05, 'M#5b606c', 14, axis='x')
    if stacks:
        both(lambda s: m.tube([(s * .2, y - .16, z + .34), (s * .28, y - .34, z + .30), (s * .32, y - .42, z + .12), (s * .33, y - .58, z + .10)], [.042, .042, .046, .06], CHROME, 9, 4)); both(lambda s: m.cyl(s * .33, y - .585, z + .10, .046, .012, '#050506', 10, axis='y'))

def tail(m, W, L, z=.5):
    both(lambda s: m.box(s * W * .3, -L / 2 - .06, z, .2, .05, .08, BLACK, .02)); both(lambda s: m.box(s * W * .3, -L / 2 - .085, z + .005, .16, .03, .05, TAIL, .012))

def dash(m, W, y=.52, z=.72):
    """column up to the wheel, a small display and pedals"""
    m.tube([(0, y + .16, z - .16), (0, .47, .89)], .026, STEEL, 7, 1); m.box(0, y + .12, z + .02, .3, .05, .13, DARKGLASS, .02, rx=-.4); m.box(0, y + .092, z + .045, .22, .012, .075, 'G#7dd3fc', .006, rx=-.4)

def mudguards(m, W, L, r=.36, ww=.32, mat='TS'):
    for sy in (-1, 1):
        def one(s):
            x, y = s * (W / 2 + ww / 2 - .02), sy * (L / 2 - .42)
            pts = [math.pi * (k / 7 * .74 + .13) for k in range(8)]
            m.skin([[(x + a * ww * .62, y + math.cos(p) * (r * 1.2 + b), r + math.sin(p) * (r * 1.2 + b)) for a, b in ((-1, -.03), (-.9, .012), (0, .035), (.9, .012), (1, -.03), (0, .012))] for p in pts], mat, 1)
            m.tube([(s * (W / 2 - .3), y, r + .1), (s * (W / 2 - .12), y, r * 2.1), (x, y, r * 2.26)], .02, STEEL, 6, 2)
        both(one)

def pilot(m, x, y, z, suit, scale=1.0):
    """a driver from the hips up with the hands on the wheel"""
    with m.at(x, y, z, s=scale):
        m.fuse(lambda k: (k.ball(0, 0, .14, .24, suit, 2, sy=.72), k.ball(0, .0, .38, .25, suit, 2, sy=.68), k.ball(0, .01, .52, .13, suit, 2), both(lambda s: (k.ball(s * .24, .02, .44, .11, suit, 2), k.tube([(s * .24, .03, .44), (s * .31, .2, .28), (s * .17, .46, .34)], [.09, .075, .06], suit, 8, 3)))), suit, .035, 4, 700)
        both(lambda s: m.ball(s * .17, .48, .34, .062, '#1d1f27', 2)); m.torus(0, .52, .34, .17, .02, BLACK, 16, 6, axis='y'); m.box(0, .19, .3, .16, .02, .1, '#f4f4f5', .008)
        helmet(m, 0, .03, .82, .24, 'S#f1f5f9', 'TS')

def helmet(m, x, y, z, r, mat, trim):
    with m.at(x, y, z, s=r / .25):
        k = m._part(lambda q: q.fuse(lambda f: (f.ball(0, -.01, .02, .245, mat, 3, sy=1.06), f.ball(0, .075, -.09, .195, mat, 3, sx=.98), f.cyl(0, -.01, -.235, .185, .12, mat, 24)), mat, .02, 5, 900)); t = k.surface(); m._take(k._mesh())
        m.strip(t, [(-.21, .07, .03), (-.13, .21, .035), (0, .27, .035), (.13, .21, .035), (.21, .07, .03)], [.10, .15, .16, .15, .10], 'S#0e1621', .007, 4, 4); m.strip(t, [(-.22, .02, .03), (-.21, .07, .03)], .13, BLACK, .012, 1, 1); m.strip(t, [(.22, .02, .03), (.21, .07, .03)], .13, BLACK, .012, 1, 1)
        m.strip(t, [(0, .2, .21), (0, .0, .3), (0, -.24, .12), (0, -.26, -.08)], [.05, .10, .11, .08], trim, .006, 4, 2)

def kart(name, W, L, tris=5200):
    def deco(fn):
        @model('cars', name, ground=False, angle=36, max_tris=tris, exact=True)
        def _(m):
            fn(m, W, L)
        return fn
    return deco

@kart('kart0', 1.7, 2.7)               # classic
def _(m, W, L):
    chassis(m, W, L); nose(m, W, L); pods(m, W, L); seat(m); dash(m, W); engine(m, L); bumpers(m, W, L); tail(m, W, L)

@kart('kart1', 1.6, 3.0)               # racer: long needle nose, front and rear wings
def _(m, W, L):
    chassis(m, W, L); nose(m, W, L, .56, .30, .36); pods(m, W, L, .32, .32); seat(m, colour='TS'); dash(m, W); engine(m, L, big=.92); tail(m, W, L, .44)
    y = -L / 2 + .16
    for z, d, dy in ((1.0, .40, 0), (1.10, .2, -.2)):
        m.skin([[(x, y + dy + a * d, z + b + .02 * (1 - (x / W * 2) ** 2)) for a, b in ((.5, 0), (.3, .035), (0, .045), (-.4, .04), (-.5, .03), (0, .0))] for x in (W * 1.06 * (k / 4 - .5) for k in range(5))], 'TS', 1)
    both(lambda s: m.side([(y + .32, 1.14), (y + .26, .86), (y - .3, .84), (y - .36, 1.2)], .03, 'US', s * W * .54, .008)); both(lambda s: m.tube([(s * .3, y + .12, .44), (s * .34, y + .06, .74), (s * .34, y, 1.0)], .03, BLACK, 7, 2))
    m.skin([[(x, L / 2 - .02 + a * .3, .27 + b) for a, b in ((.5, 0), (.2, .03), (-.3, .05), (-.5, .05), (0, -.005))] for x in (W * 1.02 * (k / 4 - .5) for k in range(5))], 'US', 1); both(lambda s: m.side([(L / 2 + .16, .25), (L / 2 + .1, .44), (L / 2 - .24, .46), (L / 2 - .22, .25)], .03, 'TS', s * W * .51, .008))

@kart('kart2', 1.9, 2.5)               # buggy: roll cage, spot lamps, mudguards
def _(m, W, L):
    chassis(m, W, L); nose(m, W, L, .74, .34, .46); pods(m, W, L, .4, .34); seat(m, colour='US'); dash(m, W); engine(m, L, .5); bumpers(m, W, L, BLACK, .48); tail(m, W, L, .56)
    x = W / 2 - .19
    both(lambda s: m.tube([(s * x, .72, .62), (s * x, .42, 1.12), (s * (x - .06), .04, 1.76), (s * (x - .08), -.10, 1.83), (s * (x - .08), -.5, 1.83), (s * (x - .04), -.6, 1.76), (s * x, -.74, .62)], .042, CHROME, 8, 4))
    for y, z in ((-.06, 1.83), (-.52, 1.84)): m.tube([(-x + .08, y, z), (x - .08, y, z)], .042, CHROME, 8, 1)
    m.tube([(-x + .04, -.66, 1.2), (x - .04, -.66, 1.2)], .034, CHROME, 7, 1); both(lambda s: m.tube([(s * (x - .1), -.55, 1.78), (s * .42, -1.06, .74)], .034, CHROME, 7, 1)); m.skin([rr(y, 0, x - .08, 1.84, 1.90, .02) for y in (-.08, -.12, -.46, -.5)], 'TS', 1)
    for q in (-.42, -.14, .14, .42): m.lathe_y(q, .02, 1.94, [(.001, .05), (.085, .035), (.1, 0), (.06, -.08), (.001, -.09)], 'S#1a1c21', 12); m.lathe_y(q, .076, 1.94, [(.001, .012), (.075, .002), (.08, -.01)], LAMP, 12)
    mudguards(m, W, L)

@kart('kart3', 1.8, 2.3)               # bubble car: round shell with a white ring
def _(m, W, L):
    def shell(k): k.lathe([(.55, .26), (.84, .28), (.98, .42), (1.04, .60), (1.0, .78), (.88, .92), (.76, .97), (.70, .93), (.66, .7), (.6, .4)], 'TS', 32)
    def holes(k):
        for sy in (-1, 1): both(lambda s: k.cyl(s * (W / 2 + .24), sy * (L / 2 - .42), .36, .44, .7, BLACK, 22, axis='x'))
    plate(m, [(math.cos(a) * .7, math.sin(a) * .7) for a in (TAU * k / 20 for k in range(20))], .06, .28)
    m.cut(shell, holes); t = m.surface(); m.torus(0, 0, .94, .80, .05, 'US~cloth', 32, 8); seat(m, -.4, .42, .6); dash(m, W, .4, .74)
    both(lambda s: m.lathe_y(s * .40, .93, .66, [(.001, .09), (.10, .075), (.135, .03), (.14, -.02), (.1, -.12)], LAMP, 18)); both(lambda s: m.torus(s * .40, .945, .66, .145, .022, CHROME, 18, 6, axis='y'))
    m.strip(t, dense([(-.24, 3, .46), (0, 3, .42), (.24, 3, .46)], 3), .09, BLACK, .008, 2, 1, toward=(0, -1, 0)); gap(m, t, [(math.cos(a) * 1.2, math.sin(a) * 1.2, .5) for a in (math.pi * (k / 10 * .3 - .15) for k in range(11))], .03)
    engine(m, L, .42, .8); both(lambda s: m.strip(t, [(s * .3, -3, .7), (s * .6, -3, .7)], .10, TAIL, .012, 3, 1, toward=(0, 1, 0)))

@kart('kart4', 2.1, 3.1, 6000)         # truck: big rig front with stacks and a bed
def _(m, W, L):
    chassis(m, W, L, .32); w = W * .40
    k = m._part(lambda q: q.skin([rr(1.52, 0, w * .92, .38, .98, .08, .94), rr(1.46, 0, w * 1.02, .36, 1.04, .08, .93), rr(1.1, 0, w * 1.05, .36, 1.09, .09, .92), rr(.7, 0, w * 1.05, .36, 1.12, .09, .92), rr(.52, 0, w * 1.0, .38, 1.12, .06, .92)], 'TS', 2)); t = k.surface(); m._take(k._mesh())
    m.box(0, 1.5, .46, w * 1.5, .07, .46, BLACK, .03); m.sharp = True
    for q in range(7): m.box((q - 3) * w * .2, 1.55, .5, .035, .03, .38, CHROME)
    m.sharp = False
    m.tube([(-w * .76, 1.54, .46), (-w * .76, 1.54, .92), (w * .76, 1.54, .92), (w * .76, 1.54, .46)], .028, CHROME, 8, 1, soft=False); m.skin([rr(y, 0, v, .24, .44, .06) for y, v in ((1.46, W * .47), (1.52, W * .48), (1.66, W * .45), (1.71, W * .38))], CHROME, 1)
    both(lambda s: m.box(s * w * .93, 1.49, .62, .2, .1, .2, CHROME, .03)); both(lambda s: m.box(s * w * .93, 1.535, .645, .15, .05, .15, LAMP, .025)); m.strip(t, [(0, 1.42, 3), (0, .56, 3)], .5, 'US', .006, 5, 3, toward=(0, 0, -1)); gap(m, t, dense([(w * .84, .6, 3), (w * .84, 1.38, 3), (0, 1.42, 3)], 5), toward=(0, 0, -1))
    m.skin([rr(.56, 0, .72, 1.06, 1.3, .03, .94), rr(.53, 0, .73, 1.06, 1.33, .03, .94)], 'W#8ecbe8', 1); m.tube([(-.76, .55, 1.08), (-.7, .53, 1.36), (.7, .53, 1.36), (.76, .55, 1.08)], .028, BLACK, 7, 2)
    both(lambda s: m.skin([rr(y, s * (W / 2 - .15), .14, .36, h, .05, .94) for y, h in ((.56, .84), (.5, .9), (-.4, .92), (-1.2, .92), (-1.28, .88))], 'TS', 1)); both(lambda s: m.box(s * (W / 2 - .15), -.35, .92, .22, 1.5, .025, 'US', .008))
    both(lambda s: m.lathe([(.07, .9), (.07, 1.14), (.055, 1.16), (.055, 1.44), (.075, 1.58), (.06, 1.58), (.045, 1.44)], CHROME, 12, s * .74, .30)); m.box(0, -1.32, .4, W * .84, .08, .5, 'TS', .03); m.box(0, -1.37, .5, W * .5, .02, .22, 'US', .008); seat(m, -.3, .5, .6); dash(m, W, .4, .8); engine(m, L, .4, .9, False)
    both(lambda s: m.box(s * W * .4, -1.37, .48, .16, .05, .28, TAIL, .02)); m.skin([rr(y, 0, W * .42, .30, .42, .03) for y in (-1.34, -1.38, -1.48, -1.52)], CHROME, 1)

@kart('kart5', .7, 2.6)                # bike
def _(m, W, L):
    k = m._part(lambda q: q.skin([rr(-1.08, 0, .06, .92, 1.0, .03), rr(-.9, 0, .12, .80, .98, .05, .8), rr(-.45, 0, .15, .72, .88, .05, .9), rr(-.12, 0, .16, .66, .94, .06, .9), rr(.1, 0, .23, .62, 1.12, .1, .72), rr(.42, 0, .24, .62, 1.14, .1, .66), rr(.7, 0, .2, .66, 1.04, .08, .7), rr(.8, 0, .13, .72, .98, .05, .8)], 'TS', 2)); t = k.surface(); m._take(k._mesh())
    f = m._part(lambda q: q.skin([rr(1.34, 0, .07, .88, .98, .04), rr(1.26, 0, .16, .78, 1.08, .07, .8), rr(1.0, 0, .24, .70, 1.18, .1, .7), rr(.78, 0, .25, .72, 1.16, .09, .74), rr(.7, 0, .22, .76, 1.1, .08, .76)], 'TS', 2)); u = f.surface(); m._take(f._mesh())
    lamp(m, u, [(.20, 1.10, .98), (.12, 1.27, .95), (.03, 1.32, .93)], [.03, .09, .06]); m.skin([rr(1.06, 0, .13, 1.08, 1.13, .02, .8), rr(.92, 0, .17, 1.10, 1.30, .04, .7), rr(.82, 0, .15, 1.12, 1.36, .04, .7)], 'W#8ecbe8', 1)
    m.skin([rr(-.62, 0, .13, .88, .98, .04), rr(-.5, 0, .16, .86, .96, .04), rr(-.1, 0, .17, .85, .93, .04), rr(.06, 0, .12, .88, .96, .03)], '#24262e~cloth', 1); m.skin([rr(-1.0, 0, .1, .94, 1.04, .03), rr(-.86, 0, .13, .92, 1.03, .03), rr(-.68, 0, .12, .90, 1.0, .03)], '#24262e~cloth', 1)
    m.skin([rr(-.3, 0, .15, .34, .62, .05), rr(-.2, 0, .19, .30, .66, .06), rr(.22, 0, .19, .30, .64, .06), rr(.34, 0, .14, .36, .56, .05)], STEEL, 1); m.sharp = True
    for q in range(5): m.box(0, .2 + q * .012, .5 + q * .042, .42 - q * .01, .24, .02, 'M#aab0bd')
    m.sharp = False
    both(lambda s: m.cyl(s * .2, .0, .44, .12, .05, 'M#5b606c', 16, axis='x')); both(lambda s: m.side([(.62, .42), (.72, .8), (.3, .86), (-.02, .62), (.1, .40), (.4, .34)], .025, 'TS', s * .235, .01)); both(lambda s: m.side([(.5, .5), (.58, .7), (.34, .74), (.16, .58)], .03, 'US', s * .238, .008))
    both(lambda s: m.tube([(s * .12, .82, 1.16), (s * .125, 1.0, .62), (s * .13, 1.06, .36)], [.036, .036, .03], 'M#d9a441', 9, 3)); both(lambda s: m.tube([(s * .1, .8, 1.2), (s * .22, .74, 1.24), (s * .36, .64, 1.22)], .024, BLACK, 8, 3)); both(lambda s: m.tube([(s * .24, .73, 1.24), (s * .37, .63, 1.22)], .034, '#2b2e38~cloth', 8, 1))
    both(lambda s: m.tube([(s * .15, -.22, .46), (s * .16, -.6, .42), (s * .16, -.9, .36)], [.05, .045, .04], STEEL, 8, 3)); m.tube([(0, -.3, .56), (0, -.52, .82)], .045, 'US', 10, 1); both(lambda s: m.tube([(s * .16, .24, .38), (s * .2, .0, .27), (s * .24, -.4, .36), (s * .25, -.62, .52), (s * .25, -1.0, .66)], [.035, .035, .05, .072, .075], CHROME, 10, 4)); both(lambda s: m.cyl(s * .25, -1.02, .665, .055, .02, '#050506', 10, axis='y'))
    m.box(0, -1.09, .93, .16, .03, .05, TAIL, .012); both(lambda s: m.tube([(s * .16, -.2, .5), (s * .34, -.2, .48)], .022, STEEL, 6, 1)); m.skin([[(x, 1.0 + math.cos(p) * r, .36 + math.sin(p) * r) for x, r in ((-.12, .40), (0, .43), (.12, .40), (0, .405))] for p in (math.pi * (q / 6 * .6 + .2) for q in range(7))], 'TS', 1)

@kart('kart6', 1.9, 2.8)               # hover craft
def _(m, W, L):
    k = m._part(lambda q: q.skin([rr(-1.46, 0, .52, .46, .84, .1, .8), rr(-1.34, 0, .72, .42, .92, .14, .72), rr(-.7, 0, .96, .40, .98, .16, .7), rr(-.1, 0, .94, .39, .94, .16, .7), rr(.5, 0, .76, .40, .88, .15, .66), rr(1.1, 0, .46, .44, .78, .12, .64), rr(1.44, 0, .22, .50, .68, .07, .7), rr(1.52, 0, .12, .54, .64, .04, .7)], 'TS', 2)); t = k.surface(); m._take(k._mesh())
    m.strip(t, [(0, 1.42, 3), (0, .7, 3)], [.1, .42], 'US', .006, 6, 3, toward=(0, 0, -1)); lamp(m, t, [(.52, .92, .68), (.34, 1.2, .67), (.12, 1.46, .64)], [.03, .07, .04]); gap(m, t, dense([(.86, .1, 3), (.62, .62, 3), (0, .7, 3)], 5), toward=(0, 0, -1)); both(lambda s: m.strip(t, [(s * 3, .6, .62), (s * 3, -.2, .64), (s * 3, -1.2, .66)], [.02, .04, .05], 'G#67e8f9', .008, 6, 1, toward=(-s, 0, 0)))
    m.skin([rr(.36, 0, .36, .84, .92, .04), rr(.28, 0, .42, .84, .96, .05), rr(-.5, 0, .44, .84, .99, .05), rr(-.62, 0, .38, .84, .96, .04)], BLACK, 1)
    def pad(x, y, r):
        with m.at(x, y, .28):
            m.lathe([(r * .6, .0), (r, .0), (r * 1.12, .05), (r * 1.08, .14), (r * .7, .2)], 'M#3f424d', 22); m.lathe([(.001, .02), (r * .86, .012), (r * .9, .03)], 'G#67e8f9', 22)
    both(lambda s: pad(s * .62, -.85, .24)); both(lambda s: pad(s * .44, .72, .18))
    def fin(s):
        m.side([(-.5, .74), (-1.3, .78), (-1.52, 1.2), (-1.2, 1.2)], .05, 'US', s * .88, .014); m.side([(-1.24, 1.0), (-1.4, 1.02), (-1.47, 1.16), (-1.3, 1.16)], .056, 'TS', s * .88, .006)
        m.lathe_y(s * .36, -1.36, .68, [(.12, .1), (.17, .04), (.18, -.14), (.15, -.2), (.13, -.2), (.12, -.06), (.001, -.05)], 'M#4a4e59', 20); m.lathe_y(s * .36, -1.45, .68, [(.001, .0), (.115, .0), (.12, .01)], 'G#a5f3fc', 16)
    both(fin); seat(m, -.4, .84, .5)

# ---------- the racer's open cars
@kart('car_kart', 1.7, 3.3, 6000)
def _(m, W, L):
    chassis(m, W, L, .3); nose(m, W, L, .66, .34, .40); pods(m, W, L, .34, .40); seat(m, -.75); dash(m, W, .3, .74); engine(m, L, .42); bumpers(m, W, L); tail(m, W, L, .52); pilot(m, 0, -.55, .5, 'US')

@model('cars', 'driver', ground=False, angle=40, max_tris=1500, exact=True)
def _(m):
    helmet(m, 0, 0, 0, .25, 'TS', 'S#f4f4f5')

@model('cars', 'steering', ground=False, max_tris=900, exact=True)
def _(m):
    m.torus(0, 0, 0, .2, .024, '#15161b~cloth', 24, 8); m.lathe([(.001, -.02), (.05, -.02), (.055, .005), (.04, .016), (.001, .018)], 'S#2b2e38', 14); m.sharp = True
    for a in (0, TAU * .36, -TAU * .36):
        with m.at(rz=a): m.box(0, .11, -.008, .045, .15, .014, 'M#8b909c')
    m.sharp = False; m.box(0, .19, .01, .05, .035, .03, 'US', .008)

@kart('car_buggy', 1.7, 3.8, 6500)
def _(m, W, L):
    k = m._part(lambda q: q.skin([rr(1.92, 0, .24, .44, .58, .05), rr(1.82, 0, .34, .40, .68, .08, .84), rr(1.4, 0, .54, .37, .82, .12, .76), rr(.8, 0, .72, .35, .90, .12, .8), rr(.5, 0, .78, .35, .90, .1, .86), rr(-.5, 0, .82, .35, .90, .1, .88), rr(-.95, 0, .80, .36, .98, .12, .8), rr(-1.45, 0, .64, .42, .98, .12, .76), rr(-1.7, 0, .5, .5, .9, .1, .8)], 'TS', 2)); t = k.surface(); m._take(k._mesh())
    m.skin([rr(.52, 0, .5, .8, .905, .04), rr(.44, 0, .58, .8, .93, .05), rr(-.6, 0, .6, .8, .95, .05), rr(-.7, 0, .52, .8, .93, .04)], BLACK, 1); m.strip(t, [(0, 1.8, 3), (0, .64, 3)], [.2, .56], 'US', .006, 7, 3, toward=(0, 0, -1)); hoops(m); seat(m, -.62, .7, .7); pilot(m, 0, -.42, .72, 'US', .9)
    both(lambda s: m.lathe_y(s * .30, 1.78, .80, [(.001, .06), (.1, .045), (.125, 0), (.08, -.1), (.001, -.12)], 'S#1a1c21', 14)); both(lambda s: m.lathe_y(s * .30, 1.832, .80, [(.001, .014), (.095, .004), (.1, -.01)], LAMP, 14)); lamp(m, t, [(.52, -1.62, .84), (.34, -1.7, .82)], [.09, .09], TAIL)
    for y in (1.35, -1.35):
        both(lambda s: m.tube([(s * .5, y - .18, .46), (s * .92, y, .42), (s * .5, y + .18, .46)], .032, STEEL, 7, 1, soft=False)); both(lambda s: m.tube([(s * .56, y, .92), (s * .86, y, .48)], .05, 'C#c9ced8', 8, 1)); both(lambda s: m.tube([(s * (.6 + .05 * math.cos(q * 1.1)) + s * q * .009, y + .068 * math.sin(q * 1.1), .9 - q * .0135) for q in range(28)], .014, 'US', 5, 1, soft=False))
    engine(m, 3.3, .74, .9); m.tube([(-.3, 1.86, .4), (-.32, 2.0, .62), (.32, 2.0, .62), (.3, 1.86, .4)], .036, BLACK, 8, 3)
def hoops(m):
    both(lambda s: m.tube([(s * .72, 1.0, .82), (s * .74, .62, 1.3), (s * .70, .26, 1.86), (s * .69, .1, 1.95), (s * .69, -.7, 1.97), (s * .70, -.84, 1.9), (s * .78, -.96, .9)], .046, 'US', 9, 4)); both(lambda s: m.tube([(s * .70, -.8, 1.9), (s * .5, -1.5, .94)], .04, 'US', 8, 1)); both(lambda s: m.tube([(s * .78, .5, .9), (s * .80, .3, 1.16), (s * .81, -.7, 1.16), (s * .79, -.9, 1.1)], .036, 'US', 8, 3))
    for y, z in ((.16, 1.94), (-.74, 1.97)): m.tube([(-.69, y, z), (.69, y, z)], .046, 'US', 9, 1)
    m.skin([rr(y, 0, .64, 1.97, 2.03, .02) for y in (.12, .08, -.66, -.7)], 'TS', 1); m.tube([(-.72, -.84, 1.5), (.72, -.84, 1.5)], .036, 'US', 8, 1)

@kart('car_formula', 2.2, 5.0, 7000)
def _(m, W, L):
    k = m._part(lambda q: q.skin([rr(2.46, 0, .09, .26, .36, .03), rr(2.3, 0, .13, .25, .42, .05), rr(1.6, 0, .20, .25, .60, .08, .84), rr(.9, 0, .30, .23, .76, .1, .8), rr(.42, 0, .36, .22, .82, .1, .82), rr(-.1, 0, .40, .22, .84, .1, .82), rr(-.62, 0, .40, .22, .88, .1, .72), rr(-1.2, 0, .32, .24, .84, .1, .6), rr(-1.9, 0, .18, .32, .66, .07, .6), rr(-2.2, 0, .1, .4, .58, .04, .7)], 'TS', 2)); t = k.surface(); m._take(k._mesh())
    k = m._part(lambda q: q.skin([rr(-.42, 0, .13, .84, 1.14, .05, .9), rr(-.5, 0, .16, .8, 1.18, .06, .8), rr(-.9, 0, .15, .7, 1.12, .06, .6), rr(-1.6, 0, .09, .6, .88, .04, .5), rr(-2.05, 0, .05, .5, .66, .02, .6)], 'TS', 2)); u = k.surface(); m._take(k._mesh())
    m.box(0, -.40, .95, .17, .05, .15, BLACK, .04); m.side([(-.8, 1.08), (-1.95, .62), (-2.05, 1.02), (-1.5, 1.06)], .022, 'US', 0, .006); m.skin([rr(.34, 0, .20, .76, .845, .03), rr(.28, 0, .24, .76, .87, .04), rr(-.3, 0, .25, .76, .885, .04), rr(-.4, 0, .2, .76, .88, .03)], BLACK, 1); pilot(m, 0, -.2, .42, 'US', .84)
    def pod(s):
        q = m._part(lambda v: v.skin([rr(.46, s * .66, .22, .26, .60, .07), rr(.38, s * .68, .27, .23, .66, .08, .9), rr(-.2, s * .68, .28, .22, .66, .09, .84), rr(-.9, s * .58, .22, .22, .56, .08, .76), rr(-1.45, s * .40, .12, .24, .42, .05, .8)], 'TS', 2)); f = q.surface(); m._take(q._mesh())
        m.box(s * .67, .44, .34, .34, .05, .22, BLACK, .05); m.strip(f, [(s * 3, .3, .42), (s * 3, -.4, .44), (s * 3, -1.2, .36)], [.05, .15, .05], 'US', .006, 7, 1, toward=(-s, 0, 0))
        for i in range(5): m.strip(f, [(s * .56, -.2 - i * .13, 3), (s * .76, -.26 - i * .13, 3)], .045, BLACK, .006, 2, 1, toward=(0, 0, -1))
        for y, b in ((1.6, .3), (-1.6, .3)):
            for a, z0, z1 in ((.22, .52, .5), (-.22, .52, .5), (.2, .3, .34), (-.2, .3, .34)): m.tube([(s * .16, y + a, z0), (s * .9, y, z1)], .017, 'S#1a1c21', 6, 1)
            m.tube([(s * .18, y, .56), (s * .86, y, .36)], .014, STEEL, 6, 1)
        m.side([(2.5, .12), (2.46, .36), (2.0, .38), (1.98, .12)], .022, 'TS', s * 1.13, .006); m.side([(-1.92, .5), (-1.9, 1.16), (-2.46, 1.18), (-2.44, .66)], .028, 'TS', s * .93, .008); m.tube([(s * .26, .3, .82), (s * .5, .34, .92)], .014, BLACK, 5, 1); m.box(s * .54, .33, .88, .15, .04, .08, 'US', .015)
    both(pod)
    for y, z, d, up in ((2.34, .17, .34, 0), (2.14, .24, .2, .04), (2.0, .31, .14, .05)):
        m.skin([[(x, y + a * d - abs(x) * .06, z + b + up * abs(x)) for a, b in ((.5, 0), (.2, .02), (-.3, .035), (-.5, .035), (0, .0))] for x in (-1.12, -.7, -.2, 0, .2, .7, 1.12)], 'US' if y != 2.14 else 'TS', 1)
    for y, z, d in ((-2.12, 1.10, .36), (-2.32, 1.17, .16)): m.skin([[(x, y + a * d, z + b) for a, b in ((.5, 0), (.25, .02), (-.3, .045), (-.5, .05), (0, .005))] for x in (-.92, -.5, 0, .5, .92)], 'US', 1)
    m.skin([[(x, -2.2 + a * .2, .66 + b) for a, b in ((.5, 0), (0, .02), (-.5, .04), (0, .0))] for x in (-.92, 0, .92)], BLACK, 1); m.tube([(0, -2.0, .56), (0, -2.12, .84), (0, -2.14, 1.1)], .035, BLACK, 8, 2)
    m.tube([(0, .52, .80), (0, .42, 1.0), (0, .3, 1.08)], [.03, .026, .03], 'M#3f424d', 8, 3); m.tube([(-.26, -.46, .90), (-.31, -.2, 1.04), (-.28, .1, 1.09), (-.12, .28, 1.085), (0, .31, 1.08), (.12, .28, 1.085), (.28, .1, 1.09), (.31, -.2, 1.04), (.26, -.46, .90)], .032, 'M#3f424d', 8, 4)
    plate(m, [(-.3, 2.0), (.3, 2.0), (.98, .7), (1.0, -1.0), (.6, -1.9), (-.6, -1.9), (-1.0, -1.0), (-.98, .7)], .035, .19); m.box(0, -2.26, .46, .12, .04, .14, TAIL, .015); m.lathe_y(0, -2.3, .60, [(.05, .2), (.055, 0), (.045, 0), (.04, .1), (.001, .1)], CHROME, 12)

# ---------- wheels: radius 0.5, axle along X; rims take the game's colour, both sides are finished
def wheel(name, w, spokes, style, tris):
    @model('cars', name, ground=False, angle=36, max_tris=tris, exact=True)
    def _(m):
        r, h, rim, N = .5, w / 2, .5 * (.60 if style == 'knob' else .70), 36
        m.revolve_x([(-h * .70, rim), (-h * .94, rim * 1.05), (-h, r * .84), (-h * .93, r * .93), (-h * .74, r * .972), (0, r * .985), (h * .74, r * .972), (h * .93, r * .93), (h, r * .84), (h * .94, rim * 1.05), (h * .70, rim)], 'R#1b1c21', N)
        n = {'knob': 18, 'car': 24, 'kart': 24}[style]
        m.sharp = True
        for k in range(n):
            for s in (-1, 1):
                with m.at(rx=TAU * (k + .25 * s) / n):
                    if style == 'knob':
                        m.box(s * h * .32, 0, r * .955, h * .5, r * .17, r * .05, 'R#26282e'); m.box(s * h * .88, r * .06, r * .9, h * .3, r * .13, r * .085, 'R#26282e')
                    elif style == 'car': m.box(s * h * .52, 0, r * .966, h * .62, r * .20, r * .034, 'R#24262c', rz=s * .3)
                    else: m.box(s * h * .46, 0, r * .966, h * .34, r * .22, r * .034, 'R#24262c')
        m.sharp = False
        for s in (-1, 1):
            m.revolve_x([(s * h * .72, rim * 1.03), (s * h * .98, rim * 1.02), (s * h * 1.0, rim * .97), (s * h * .9, rim * .90), (s * h * .45, rim * .86)], 'C#dfe4ec', N)
            m.cyl(s * h * .34, 0, 0, rim * .66, .016, 'M#8b909c', 20, axis='x')
            for k in range(spokes):
                for off in ((-.14, .14) if style == 'car' else (0,)):
                    with m.at(rx=TAU * k / spokes + off):
                        a, b = (.055, .035) if style == 'car' else (.075, .062)
                        m.skin([[(s * x, y * f, z) for x, y in ((h * d + .02, -a), (h * d + .034, 0), (h * d + .02, a), (h * d - .03, a * .7), (h * d - .03, -a * .7))] for z, f, d in ((rim * .10, .9, .86), (rim * .5, .85, .78), (rim * .98, 1.5, .88))], 'TS', 1)
            m.revolve_x([(s * (h * .84 + .055), .001), (s * (h * .84 + .05), rim * .13), (s * (h * .84 + .02), rim * .2), (s * h * .6, rim * .26)], 'C#e5e7eb', 14)
            for k in range(5):
                with m.at(rx=TAU * (k + .5) / 5): m.cyl(s * (h * .84 + .02), 0, rim * .30, rim * .045, .03, 'C#e5e7eb', 6, axis='x')
        m.cyl(0, 0, 0, rim * .9, h * .4, '#101115', 24, axis='x')

wheel('wheel_kart', .46, 5, 'kart', 2600)
wheel('wheel_car', .40, 5, 'car', 3000)
wheel('wheel_off', .50, 6, 'knob', 3000)
