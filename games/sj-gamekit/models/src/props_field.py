"""Cover and machines for battle maps (pack 'field'). Every piece fills a cell of 2 x 2 m, so rows of them close up. 1 unit = 1 m, front +Y."""
from lib import model, TAU
from mathutils import Vector as V
from props_gear import mix
import math

cos, sin, pi = math.cos, math.sin, math.pi
STEEL, BRIGHT, IRON, DARK, HOLE = 'M#7d8590', 'M#c3c9d2', '#3a3f49~metal', '#23272f~metal', '#0b0d11~plain'


def field(name, tris=1500, angle=34):
    return model('field', name, angle=angle, max_tris=tris, exact=True)

def sides(m):
    """the four sides of a piece one after the other: build each as if it were the front (+Y)"""
    for k in range(4):
        with m.at(rz=k * pi / 2):
            yield k

def plate(m, pts, mat):
    """a flat piece that looks to +Y; pts counter-clockwise as seen from the front (x runs to the LEFT there)"""
    m.raw(pts, [tuple(range(len(pts)))], mat)

@field('f_sandbags', 2300, 60)
def _(m):
    m.near = .02
    pw = lambda v, p: math.copysign(abs(v) ** p, v)
    for j in range(5):
        for k in range(3):
            for q in range(4):
                if j < 4 and k == 1 and q in (1, 2): continue            # nobody ever sees these
                x, y, z = (k - 1) * .66 + (.05 if j % 2 else -.05), (q - 1.5) * .5, .112 + j * .216
                m.light = m.rnd.uniform(-.14, .12)
                m.grid(lambda u, v: (x - pw(cos(pi * v), .62) * .345, y + pw(cos(TAU * u), .72) * sin(pi * v) ** .42 * .262, z + pw(sin(TAU * u), .72) * sin(pi * v) ** .5 * .122), 6, 4, '#b5a27a~cloth')
    m.light = 0

@field('f_barrier', 1500, 30)
def _(m):
    """three rows of concrete barriers with painted warning stripes (T)"""
    prof = [(-.30, 0), (-.30, .09), (-.17, .36), (-.11, 1.05), (-.075, 1.10), (.075, 1.10), (.11, 1.05), (.17, .36), (.30, .09), (.30, 0)]
    for r, y in enumerate((-.68, 0, .68)):
        m.light = (.05, -.07, 0)[r]
        m.side([(y + a, z) for a, z in prof], 1.96, '#a3a9b1~slab', 0, .012)
        m.light = 0
        for x in (-.55, .55):
            m.box(x, y, 0, .26, .612, .075, HOLE)
            m.tube([(x - .07, y, 1.08), (x - .06, y, 1.15), (x + .06, y, 1.15), (x + .07, y, 1.08)], .011, STEEL, 5, 3)
    for s in (0, 1):
        with m.at(rz=s * pi):
            Y = lambda z: .68 + .17 - (z - .36) / .69 * .06 + .004
            for k in range(8):
                x = -.94 + k * .235
                quad = lambda a, b: [(a + .10, Y(.70), .70), (a, Y(.96), .96), (b, Y(.96), .96), (b + .10, Y(.70), .70)]
                plate(m, quad(x - .05, min(x + .0675, .94)), 'T~paint'); plate(m, quad(x + .0675, min(x + .185, .84)), '#1b1d22~paint') if x + .0675 < .80 else None

@field('f_ruin', 4800, 40)
def _(m):
    """blocks of a fallen temple wall with rings cut into them and moss on top. T = stone"""
    m.near = .02
    cuts = [[(-.98, -.36), (-.34, .40), (.42, .98)], [(-.98, -.08), (-.06, .60), (.62, .98)], [(-.95, -.40), (-.38, .30), (.32, .74)]]
    z = 0
    for j, h in enumerate((.40, .36, .33)):
        for r in (0, 1):
            for a, b in (cuts[j] if r else [(-q, -p) for p, q in cuts[j]]):
                m.light = m.rnd.uniform(-.14, .10)
                t = m.rnd.uniform(-.02, .02)
                m.box((a + b) / 2, (.49 if r else -.49) + t, z, b - a, .97, h - .012, 'T~stone', .035, rz=t)
        z += h
    m.light = -.25
    for s in (0, 1):
        with m.at(rz=s * pi):
            for x in (-.56, .02, .60):
                m.torus(x, .985, .59, .115, .020, 'T~stone', 14, 5, axis='y'); m.torus(x, .985, .59, .050, .018, 'T~stone', 10, 5, axis='y')
    for x, y, r in ((.86, .55, .16), (.80, -.62, .13), (-.80, .84, .10)):
        m.light = m.rnd.uniform(-.1, .1); m.boulder(x, y, .84 + r * .5, r, r * .9, r * .7, 'T~stone', tris=44, cuts=8)
    m.light = 0
    for x, y, a, b in ((-.45, .30, .44, .34), (.30, -.44, .46, .30), (-.62, -.60, .30, .28)):
        m.boulder(x, y, 1.085, a, b, .045, '#5f7d3c~grass', tris=60, cuts=9)
    for x0, y0 in ((-.30, 1.0), (.36, 1.0), (-.72, -1.0), (.20, -1.0)):       # ivy hangs down both sides
        s = 1 if y0 > 0 else -1; p = [V((x0 + .05 * sin(k * 1.3), y0 + s * .012, 1.09 - k * .13)) for k in range(6)]
        m.tube(p, .010, '#5b4a2c~bark', 4, 2)
        for k in range(1, 6):
            for d in (-1, 1): m.leaf(p[k], V((d * .8, s * .25, -.4)), V((0, s, .2)), .13, .8, ('#4f7a35', '#6a9444')[(k + d) % 2] + '~leaf')

@field('f_core', 3200, 30)
def _(m):
    """humming machinery behind armour plates. H = light in the tint"""
    m.box(0, 0, 0, 1.98, 1.98, .10, DARK, .02)
    m.box(0, 0, .10, 1.78, 1.78, .88, '#343a4d~panel', .10)
    m.box(0, 0, .97, 1.94, 1.94, .11, '#4a5069~metal', .04)
    for k in sides(m):
        for s in (-1, 1): m.box(s * .87, .87, .13, .085, .085, .82, 'GT', .02) if s > 0 else None
        m.box(0, .89, .20, 1.30, .05, .60, '#4a5069~metal', .02)
        m.box(0, .905, .27, 1.16, .05, .46, HOLE)
        for q in range(5): m.box(0, .925, .30 + q * .085, 1.12, .05, .030, IRON, .006, rx=-.5)
        m.box(0, .93, .80, 1.24, .02, .022, 'GT')
        for s in (-1, 1): m.studs([(s * .60, .915, .235), (s * .60, .915, .765)], .018, BRIGHT, 'y', 1, .010)
    m.lathe([(.0001, 1.115), (.30, 1.115), (.33, 1.100), (.40, 1.100), (.43, 1.120), (.56, 1.120), (.60, 1.075)], IRON, 24)
    m.torus(0, 0, 1.108, .365, .020, 'GT', 24, 5)
    for k in range(6): m.box(cos(k * TAU / 6) * .17, sin(k * TAU / 6) * .17, 1.112, .20, .030, .014, DARK, .004, rz=k * TAU / 6)

@field('f_snowwall', 2300, 46)
def _(m):
    """cut blocks of snow, fresh snow and icicles on them"""
    m.near = .02
    for j in range(3):
        for r in (0, 1):
            e = [-.98, -.34 + (.20 if (j + r) % 2 else -.14), .34 + (.18 if (j + r) % 2 else -.10), .98]
            for a, b in zip(e, e[1:]):
                m.light = m.rnd.uniform(-.10, .04); t = m.rnd.uniform(-.012, .012)
                m.box((a + b) / 2, (.49 if r else -.49) + t, j * .335, b - a - .012, .97, .328, '#d5e4f2~snow', .030, rz=t)
    m.light = 0
    edge = lambda v: 1 - abs(v * 2 - 1) ** 6
    m.grid(lambda u, v: ((u - .5) * 2.04, (v - .5) * 2.04, .985 + (.095 + .022 * sin(u * 9 + v * 4) * cos(v * 7)) * min(edge(u), edge(v)) ** .5), 12, 12, '#f7fbff~snow', closed=False)
    for s in (0, 1):
        with m.at(rz=s * pi):
            for k in range(7):
                x, h, r = -.88 + k * .28 + m.rnd.uniform(-.07, .07), m.rnd.uniform(.10, .26), m.rnd.uniform(.018, .030)
                m.lathe([(r, 1.0), (r * .55, 1.0 - h * .5), (.0001, 1.0 - h)], '#bfe4ff~ice', 6, x, .985)

@field('f_aircon', 3800, 32)
def _(m):
    """a cooling unit for a flat roof with a fan on top, 2 m high. T = housing"""
    for x in (-.78, .78):
        m.box(x, 0, 0, .16, 1.9, .14, DARK, .01)
    m.box(0, 0, .14, 1.84, 1.84, 1.52, 'T~panel', .035)
    for k in sides(m):
        if k % 2 == 0:
            m.box(0, .915, .34, 1.56, .03, 1.14, HOLE)
            for q in range(10): m.box(0, .945, .37 + q * .110, 1.52, .085, .018, STEEL, .004, rx=-.62)
            for s in (-1, 1): m.box(s * .79, .935, .32, .05, .06, 1.18, 'T~metal', .010)
            for z in (.30, 1.47): m.box(0, .935, z, 1.63, .06, .05, 'T~metal', .010)
        else:
            m.box(-.36, .925, .30, .84, .03, 1.20, 'T~metal', .012); m.box(-.70, .950, .86, .05, .04, .18, DARK, .010)
            for z in (.44, 1.28): m.box(.06, .950, z, .06, .03, .10, STEEL, .006)
            m.box(.46, .925, 1.00, .44, .03, .40, '#facc15~paint', .006)
            plate(m, [(.62, .942, 1.06), (.30, .942, 1.06), (.46, .942, 1.34)], '#1b1d22~paint'); plate(m, [(.555, .944, 1.10), (.365, .944, 1.10), (.46, .944, 1.27)], '#facc15~paint')
    m.lathe([(.70, 1.69), (.70, 1.90), (.735, 1.925), (.775, 1.925), (.80, 1.90), (.82, 1.655)], 'T~metal', 28)
    m.cyl(0, 0, 1.655, .71, .03, HOLE, 24)
    for k in range(5):
        with m.at(rz=k * TAU / 5):
            m.raw([(.10, -.06, 1.79), (.66, -.16, 1.74), (.66, .16, 1.85), (.10, .08, 1.82)], [(0, 1, 2, 3)], IRON, both=True)
    m.cyl(0, 0, 1.70, .13, .16, DARK, 14)
    for r in (.24, .42, .60): m.torus(0, 0, 1.915, r, .010, BRIGHT, 24, 4)
    for k in range(4): m.box(0, 0, 1.918, 1.46, .022, .016, BRIGHT, .004, rz=k * pi / 4)
    for y in (-.70, -.56): m.tube([(.90, y, .60), (.985, y, .60), (.985, y, .30), (.985, y, .06)], .032, '#c07a45~metal', 7, 4)

@field('f_skylight', 1100, 28)
def _(m):
    """a roof window with the light on below"""
    m.box(0, 0, 0, 1.96, 1.96, .40, '#7b828d~slab', .03); m.box(0, 0, .40, 1.90, 1.90, .06, IRON, .015)
    H, L, W = 1.08, .88, .90
    for s in (0, 1):
        with m.at(rz=s * pi):
            for k in range(4):
                a, b = -L + k * L / 2, -L + (k + 1) * L / 2
                for q in (0, 1):
                    P = lambda x, t: (x, mix(W, 0, t), mix(.46, H - .02, t))
                    plate(m, [P(b, q / 2), P(a, q / 2), P(a, (q + 1) / 2), P(b, (q + 1) / 2)], ('G#f2b45c', 'G#ffd694', 'G#ffe6bd', 'G#e79f49')[(k * 2 + q * 3 + s) % 4])
            for k in range(5):
                x = -L + k * L / 2; m.tube([(x, W + .01, .455), (x, 0, H)], .026, DARK, 4, 1, soft=False)
            m.tube([(-L, W / 2, .775), (L, W / 2, .775)], .018, DARK, 4, 1, soft=False)
    for s in (0, 1):
        with m.at(rz=s * pi + pi / 2): plate(m, [(-W, L, .46), (W, L, .46), (0, L, H)][::-1], 'G#c98a3f'); m.tube([(0, L + .01, .46), (0, L + .01, H)], .020, DARK, 4, 1, soft=False)
    m.box(0, 0, H - .02, 1.86, .10, .05, IRON, .015)

@field('f_server', 2600, 30)
def _(m):
    """racks full of computers, 2 m high. H = lamps in the tint"""
    m.box(0, 0, 0, 1.96, 1.96, .10, DARK, .02); m.box(0, 0, .10, 1.86, 1.86, 1.78, '#262b38~metal', .05); m.box(0, 0, 1.86, 1.96, 1.96, .10, '#4a5069~metal', .03)
    for k in sides(m):
        m.box(.915, .915, .12, .07, .07, 1.72, 'GT', .02)
        for s in (-1, 1):
            m.box(s * .43, .925, .20, .78, .02, 1.58, HOLE)
            for q in range(7):
                z = .23 + q * .221; m.light = m.rnd.uniform(-.12, .14)
                m.sharp = True; m.box(s * .43, .945, z, .73, .04, .19, '#3d4456~panel'); m.sharp = False; m.light = 0
                for c in range(m.rnd.randint(2, 4)):
                    x = s * .43 + .30 - c * .062; plate(m, [(x, .967, z + .085), (x - .040, .967, z + .085), (x - .040, .967, z + .112), (x, .967, z + .112)], 'GT' if c % 3 else 'G#ffe08a')
                plate(m, [(s * .43 - .02, .967, z + .05), (s * .43 - .31, .967, z + .05), (s * .43 - .31, .967, z + .14), (s * .43 - .02, .967, z + .14)], '#14171e~plain')
    for s in (-1, 1):
        m.lathe([(.0001, 1.965), (.10, 1.975), (.12, 1.965), (.33, 1.965), (.35, 1.985), (.39, 1.985), (.41, 1.955)], IRON, 20, s * .45, 0)
        m.torus(s * .45, 0, 1.968, .225, .018, 'GT', 20, 4)

@field('f_pad', 1300, 34)
def _(m):
    """a jump pad. H = light in the tint"""
    m.lathe([(.0001, .085), (.62, .085), (.65, .112), (.86, .112), (.93, .075), (.98, 0)], DARK, 32)
    m.torus(0, 0, .108, .755, .026, 'GT', 32, 5)
    m.lathe([(.0001, .125), (.15, .125), (.18, .090)], IRON, 16); m.torus(0, 0, .112, .115, .016, 'GT', 16, 4)
    for k in range(4):
        with m.at(rz=k * pi / 2 + pi / 4):
            for y in (.26, .42): m.raw([(-.13, y, .094), (0, y + .10, .094), (.13, y, .094), (.13, y + .055, .094), (0, y + .155, .094), (-.13, y + .055, .094)], [(0, 1, 4, 5), (1, 2, 3, 4)], 'GT')
    m.studs([(cos(a) * .895, sin(a) * .895, .096) for a in [k * TAU / 8 for k in range(8)]], .024, BRIGHT, 'z', 1, .012)
