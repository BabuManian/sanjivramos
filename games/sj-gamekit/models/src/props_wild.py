"""Trees, rocks, plants, sweets and space rocks, second generation: single leaves, chiselled stone, ribs and rings. <name>_lo = the same thing for far away (push(..., { far: true }))."""
from lib import model, TAU
from mathutils import Vector, noise
import math

cos, sin, pi = math.cos, math.sin, math.pi
BARK, BARK_D, CUTW = '#5f4128~bark', '#4a321f~bark', '#d0aa74~woodz'
LEAF = ['#24602b~leaf', '#2f7633~leaf', '#3d8f3c~leaf', '#55a845~leaf']
JUNGLE = ['#0f4526~leaf', '#17602f~leaf', '#22803c~leaf', '#3b9c4c~leaf']
NEEDLE = ['#143c28~leaf', '#1c5437~leaf', '#276b47~leaf', '#38855a~leaf']
SNOW = '#f4f8ff~snow'

def wild(name, tris, angle=40, ground=True):
    return model('nature', name, angle=angle, ground=ground, max_tris=tris, exact=True)

def even(pts, n):
    """n + 1 points the same distance apart along a line of points"""
    d = [0]
    for a, b in zip(pts, pts[1:]):
        d.append(d[-1] + (b - a).length)
    out, k = [], 0
    for i in range(n + 1):
        x = d[-1] * i / n
        while k < len(d) - 2 and d[k + 1] < x:
            k += 1
        out.append(pts[k].lerp(pts[k + 1], (x - d[k]) / max(1e-9, d[k + 1] - d[k])))
    return out

def wob(a, b, k=1.0, s=0.0):
    return noise.noise(Vector((cos(a) * k + s, sin(a) * k - s, b)))

def trunk(m, h, r0, r1, mat=BARK, bend=(0, 0), roots=5, flare=.9, nu=9, nv=6, lump=.12):
    """tapered, slightly crooked, with root flares at the foot"""
    def f(u, v):
        a = TAU * u
        r = (r0 + (r1 - r0) * v ** .8) * (1 + wob(a, v * 4, 1.4, 3) * lump) + r0 * flare * max(0, 1 - v * h / (r0 * 2.6)) ** 2.4 * (.55 + .45 * cos(a * roots))
        return (cos(a) * r + bend[0] * v * v, sin(a) * r + bend[1] * v * v, h * v)
    return m.grid(f, nu, nv, mat, cap=(False, True))

# ---------- conifers ----------
def pine(m, layers=8, most=15, side=True, snow=False, top=5.4):
    trunk(m, 1.7, .2, .15, BARK_D, nu=8, nv=3)
    m.tone = .10
    for k in range(layers):
        t = k / (layers - 1)
        z, R, n = 1.02 + (top - 1.75) * t, 1.52 * (1 - t) ** .82 + .2, int(most - (most - 6) * t)
        fall, up = .36 * (1 - .45 * t), .34 * (1 - .3 * t)
        old, m.facets = m.facets, True
        m.cone(0, 0, z - fall * .55, R * .60, up + fall + .32, NEEDLE[0], 7, turn=k)
        m.facets = old
        for i in range(n):
            a = TAU * (i + .5 * (k % 2)) / n + m.rnd.uniform(-.09, .09)
            d, g = Vector((cos(a), sin(a), 0)), R * m.rnd.uniform(.9, 1.08)
            p, q = d * R * .12 + Vector((0, 0, z + up)), d * g + Vector((0, 0, z - fall * m.rnd.uniform(.8, 1.25)))
            run, wide = q - p, TAU * R / n * .92
            nrm = Vector((d.x * .5, d.y * .5, 1))
            mat = NEEDLE[min(3, int(m.rnd.uniform(.6, 2.7) + t * .8))]
            m.leaf(p, run, nrm, run.length, wide, mat, .28, tip=.60)
            if side:
                s = d.cross(Vector((0, 0, 1)))
                for o in (-1, 1):
                    m.leaf(p + run * .34, run.normalized() + s * o * .55, nrm, run.length * .58, wide * .55, mat, .28, tip=.55)
            if snow and (side or i % 2 == 0):
                m.leaf(p + run * .10 + Vector((0, 0, .035)), run, nrm, run.length * m.rnd.uniform(.62, .86), wide * .74, SNOW, .24, tip=.62)
    m.tone = 0
    old, m.facets = m.facets, True
    m.cone(0, 0, top - .72, .2, .74, SNOW if snow else NEEDLE[2], 6)
    m.facets = old

wild('pine', 900)(lambda m: pine(m))
wild('pine_snow', 1100)(lambda m: pine(m, snow=True))
wild('pine_lo', 260)(lambda m: pine(m, 6, 10, False))
wild('pine_snow_lo', 330)(lambda m: pine(m, 6, 10, False, True))

@wild('festive_tree', 2600)
def _(m):
    pine_scale = .445
    with m.at(s=pine_scale, sx=1.12, sy=1.12):
        pine(m, 7, 14, True, False, 4.7)
    t, balls = m.surface(), ['G#ff5d5d', 'G#ffd34d', 'G#6fd6ff', 'G#ff5d5d', 'S#d4af37', 'S#c81e3a']
    at = lambda a, z, o=0: Vector((cos(a), sin(a), 0)) * ((.66 * (1 - max(0, z - .42) / 1.78) ** .9) + .05 + o) + Vector((0, 0, z))
    for i in range(30):                                # baubles
        a, z = i * 2.4, .42 + 1.45 * (i / 30) ** .9
        p = at(a, z, -.02)
        m.ball(p.x, p.y, p.z, .042 - .012 * i / 30, balls[i % 6], 1)
    m.tube([at(i * .62, .40 + 1.5 * i / 34, .015) for i in range(35)], .011, 'S#e8c65a', 4, 2)      # tinsel winding up
    m.prism([((.2 if i % 2 == 0 else .085) * sin(TAU * i / 10), (.2 if i % 2 == 0 else .085) * cos(TAU * i / 10)) for i in range(10)], .06, 'G#ffe08a', 0, 0, 2.2, .01)

# ---------- leaf trees ----------
CROWNS = [(0, 0, 3.72, 1.30), (1.02, .2, 3.02, .90), (-.95, .35, 3.12, .95), (.12, -.95, 3.05, .86), (.05, .1, 4.58, .70)]

def oak(m, mats, core, n=58, size=.46, sub=1, limbs=True):
    trunk(m, 2.7, .27, .17, BARK, (.05, -.03), nu=9 if limbs else 6, nv=6 if limbs else 2)
    if limbs:
        for q in ((.95, .18, 2.9), (-.85, .32, 3.0), (.1, -.85, 2.9)):
            m.tube([(q[0] * .05, q[1] * .05, 1.45), (q[0] * .5, q[1] * .55, 2.05), q], [.12, .085, .05], BARK, 6, 2)
    m.tone = .13
    for x, y, z, r in CROWNS:
        m.foliage(x, y, z, r, mats, int(n * r ** 1.6) + 6, size * (.75 + .25 * r), .56, .86, core=core, sub=sub)

wild('oak', 1350)(lambda m: oak(m, LEAF, '#1f5426~leaf'))
wild('oak_tint', 1350)(lambda m: oak(m, ['T~leaf'], 'T~leaf'))
wild('oak_lo', 420)(lambda m: oak(m, LEAF[1:], '#28652c~leaf', 9, 1.0, 1, False))
wild('oak_tint_lo', 420)(lambda m: oak(m, ['T~leaf'], 'T~leaf', 9, 1.0, 1, False))

@wild('jungle', 1500)
def _(m):
    trunk(m, 4.0, .26, .16, '#5e4527~bark', (.1, .05), 4, 1.7, 12, 7)
    for a in (.4, 2.6, 4.5):
        m.tube([(.05, .03, 2.9), (cos(a) * .7, sin(a) * .7, 3.45), (cos(a) * 1.2, sin(a) * 1.2, 3.75)], [.1, .07, .04], '#5e4527~bark', 6, 2)
    m.tone = .13
    for x, y, z, r, s in [(0, 0, 4.45, 1.25, .5), (1.0, .35, 3.85, .95, .42), (-.95, .5, 3.95, 1.0, .42), (.05, -1.05, 3.9, .95, .42), (.05, 0, 4.85, .7, .5)]:
        m.foliage(x, y, z, r, JUNGLE, int(48 * r ** 1.5), .62, .42, s, .7, '#0c3a20~leaf')
    m.tone = 0
    for i in range(6):                                 # creepers
        a, r = i * 1.1 + .3, .8 + .13 * i
        x, y, l = cos(a) * r, sin(a) * r, .8 + .35 * (i % 3)
        m.tube([(x, y, 3.75), (x + .05, y - .04, 3.75 - l * .5), (x - .03, y + .02, 3.75 - l)], .014, '#3f7d2c~leaf', 3, 2)
        for k in range(3):
            m.leaf((x, y, 3.6 - l * (k + .5) / 3.2), (cos(a + k * 2), sin(a + k * 2), -.8), (cos(a), sin(a), .6), .2, .11, '#4f9a35~leaf', .2, True)

@wild('palm', 1350)
def _(m):
    def stem(v): return Vector((.95 * v ** 1.7 - .05, .12 * sin(v * 3), 3.9 * v))
    def f(u, v):
        a, ring = TAU * u, (v * 13) % 1
        r = .235 - .115 * v + .13 * max(0, 1 - v * 9) ** 2 + .026 * (1 - ring)
        return stem(v) + Vector((cos(a) * r, sin(a) * r, 0))
    m.grid(f, 8, 26, lambda i, j: '#8f6a3c~woody' if j % 2 else '#74532c~woody', cap=(False, True))
    top = stem(1) + Vector((0, 0, .05))
    for i in range(4):
        a = i * TAU / 4 + .5
        m.ball(top.x + cos(a) * .17, top.y + sin(a) * .17, top.z - .12, .125, ('#5a3519~bark', '#6d8c33')[i % 3 == 2], 1, sz=1.1)
    m.tone = .12
    P = ['#2c8038~leaf', '#36963f~leaf', '#4bab49~leaf']
    for i in range(12):
        a, inner = i * TAU / 12 * 1.0 + (.26 if i % 2 else 0), i % 2
        d, L, rise = Vector((cos(a), sin(a), 0)), (2.28, 1.9)[inner], (.50, 1.05)[inner]
        rib = lambda t: top + d * L * t * (1 - .12 * t) + Vector((0, 0, rise * t * 1.7 - (rise * 1.7 + (.75, .35)[inner]) * t * t))
        s, n = d.cross(Vector((0, 0, 1))), 11
        for k in range(n):
            t = .10 + .84 * k / (n - 1)
            p, q = rib(t), rib(min(1.06, t + .09))
            run = (q - p).normalized()
            g = .62 * (1 - .75 * abs(t - .42) ** 1.2) * (1 - .35 * t)
            for o in (-1, 1):                          # a feather on each side, hanging a little
                tip = p + run * g * .62 + s * o * g * .72 - Vector((0, 0, g * .34))
                v = [p - run * .03, p + run * .20, tip]
                m.raw(v if o < 0 else [v[1], v[0], v[2]], [(0, 1, 2)], P[(k + i) % 3], True)
        m.raw([rib(0) - s * .03, rib(0) + s * .03, rib(.5) + s * .018, rib(.5) - s * .018, rib(1)], [(0, 1, 2), (0, 2, 3), (3, 2, 4)], '#7fae4f~leaf', True)

@wild('dead_tree', 640)
def _(m):
    m.at(s=.82).__enter__()
    B = '#40332a~bark'
    trunk(m, 2.3, .23, .15, B, (.12, .05), 5, 1.2, 9, 7, .22)
    def limb(p, q, r, deep):
        p, q = Vector(p), Vector(q)
        k = (p + q) / 2 + Vector((m.rnd.uniform(-.14, .14), m.rnd.uniform(-.14, .14), -.10))
        m.tube([p, k, q], [r, r * .72, r * (.42 if deep else .12)], B, 5 if deep else 4, 2)
        if deep:
            for s in (-1, 1):
                d = (q - k).normalized()
                e = (d + d.orthogonal() * s * m.rnd.uniform(.5, .9) + Vector((0, 0, .35))).normalized()
                limb(k.lerp(q, .85 if s > 0 else .35), k.lerp(q, .85) + e * (q - p).length * m.rnd.uniform(.45, .7), r * .42, False)
    for q in ((1.05, .2, 3.5), (-.62, .3, 3.75), (.25, -.7, 3.45), (.2, .15, 4.3)):
        limb((.12, .05, 2.2), q, .115, True)
    limb((.06, .02, 1.35), (-.6, -.4, 2.0), .07, True)
    m.torus(-.175, -.09, 1.02, .075, .028, B, 9, 5, axis='x'); m.cyl(-.165, -.09, 1.02, .07, .02, '#120d0a', 9, axis='x')
    m.cone(.17, .06, .95, .05, .34, B, 5)

# ---------- rocks ----------
ROCK, ROCK_L, RED = '#7d828d~stone', '#8f949e~stone', '#b0643c~stone'

def rocks(m, a, b, cap=None, big=420, lift=.05):
    """one big block that has split, two smaller ones leaning on it, rubble at the foot"""
    m.tone = .08
    m.boulder(-.12, .05, .42, .84, .74, .78, a, big, 26, .11, cap, lift, foot=.35)
    m.boulder(.52, -.05, .30, .50, .56, .52, a, big // 3, 18, .11, cap, lift * .9, turn=.5, foot=.3)
    m.boulder(-.70, -.42, .16, .34, .30, .28, b, 100, 14, .10, cap, lift * .8, foot=.3)
    m.boulder(.60, .58, .12, .30, .26, .24, b, 80, 13, .10, foot=.3)
    m.boulder(.30, -.66, .10, .26, .20, .19, b, 70, 12, .10, cap, lift * .7, foot=.3)
    for i in range(5):
        t = 3.0 + i * .8
        m.boulder(cos(t) * (.92 + .1 * (i % 2)), sin(t) * .84, .04, .10, .09, .07, b, 40, 9, .1)

wild('rock', 960, 32)(lambda m: rocks(m, ROCK, ROCK_L))
wild('rock_red', 960, 32)(lambda m: rocks(m, RED, '#c47a4c~stone'))
wild('rock_snow', 1000, 32)(lambda m: rocks(m, '#828a9a~stone', '#98a1b2~stone', SNOW, 360, .09))
wild('rock_snow_lo', 240, 32)(lambda m: m.boulder(.05, .03, .45, 1.0, .85, .72, '#828a9a~stone', 150, 13, .1, SNOW, .09))

@wild('rock_moss', 1150, 32)
def _(m):
    rocks(m, '#71767f~stone', '#80868f~stone', '#5d7d3f~leaf', 360, .045)
    t = m.surface()
    m.tone = .15
    for i in range(34):                                # little ferns and grass in the gaps
        a, r = m.rnd.random() * TAU, m.rnd.uniform(.72, 1.0)
        p = (cos(a) * r, sin(a) * r * .85, .02)
        m.leaf(p, (cos(a) * .5, sin(a) * .5, 1), (cos(a), sin(a), .4), m.rnd.uniform(.16, .32), .06, '#6b9440~leaf', .2, True)

@wild('mesa', 1100, 34)
def _(m):
    LAY = ['#a8552f~stone', '#c4703f~stone', '#b3603a~stone', '#d58a55~stone', '#9c4c2a~stone', '#cb7a47~stone']
    zs = [0, .10, .34, .40, .74, .80, 1.10, 1.16, 1.52, 1.58, 1.92, 2.0, 2.16, 2.2]
    rs = [1.0, .98, .93, .87, .86, .90, .85, .79, .78, .82, .77, .72, .74, .66]
    n = len(zs) - 1
    def f(u, v):
        a, j = TAU * u, round(v * n)
        return Vector((cos(a), sin(a), 0)) * rs[j] * (1 + wob(a, 5, 1.6) * .20 + wob(a, zs[j] * 1.5, 5, 7) * .10) + Vector((0, 0, zs[j] + wob(a, j, 2) * .035 * (0 < j < n)))
    m.grid(f, 30, n, lambda i, j: LAY[(j // 2) % 6], cap=(False, True))
    m.tone = .1
    for i in range(7):
        a = i * .93
        m.boulder(cos(a) * .92, sin(a) * .92, .06, .16, .14, .13, LAY[i % 4], 48, 10, .1, foot=.3)

@wild('lava_rock', 900, 34)
def _(m):
    n = 9
    def f(u, v):
        a = TAU * u
        r = (1 - v) ** 1.25 * .80 + .19
        z = 1.72 * v + wob(a, 3, 3) * .10 * (v > .9)
        return Vector((cos(a), sin(a), 0)) * r * (1 + wob(a, v * 3, 2.2) * .30 + wob(a, v * 6, 6) * .12) + Vector((0, 0, z))
    m.grid(f, 22, n, lambda i, j: ('#2a2422~stone', '#352c28~stone', '#231e1c~stone')[(i * 7 + j * 3) % 3], cap=(False, False))
    m.lathe([(.0001, 1.64), (.17, 1.65), (.21, 1.70)], 'G#ff7a1a', 12)
    t = m.surface()
    for a, l, w in ((.5, .98, .17), (1.5, .55, .11), (2.6, .85, .14), (4.4, 1.05, .19), (5.5, .6, .12)):
        pts = [Vector((cos(a + .16 * sin(k * 1.7)), sin(a + .16 * sin(k * 1.7)), 0)) * (.2 + .72 * (k / 6 * l) ** 1.1) + Vector((0, 0, 1.70 - 1.55 * k / 6 * l)) for k in range(7)]
        m.strip(t, pts, [w * .7, w, w * .8, w * 1.1, w * .7, w * .9, w * .3], '#120c0a~stone', .008, 2, 1)
        m.strip(t, pts, [w * .4, w * .62, w * .45, w * .7, w * .4, w * .5, w * .1], 'G#ff7a1a', .018, 2, 1)
    m.tone = .1
    for i in range(6):
        a = i * 1.05 + .3
        m.boulder(cos(a) * .92, sin(a) * .92, .08, .16, .14, .13, '#2f2724~stone', 48, 10, .12, foot=.3)

def shard(m, x, y, h, r, tilt, turn, mat, tip, seg=6):
    """a pointed crystal with cut corners and an off-centre tip"""
    with m.at(x, y, 0, rz=turn):
        with m.at(ry=tilt):
            old, m.facets = m.facets, True
            k = [r * m.rnd.uniform(.86, 1.12) for _ in range(seg)]
            f = lambda u, v: (cos(TAU * u) * k[round(u * seg) % seg] * (.86, 1.0, .94, .52)[round(v * 3)], sin(TAU * u) * k[round(u * seg) % seg] * (.86, 1.0, .94, .52)[round(v * 3)], (-.1, h * .12, h * .72, h * .9)[round(v * 3)])
            m.grid(f, seg, 3, lambda i, j: tip if j == 2 else mat)
            top = [f(i / seg, 1) for i in range(seg)]
            m.raw(top + [(r * .12, -r * .1, h)], [(i, (i + 1) % seg, seg) for i in range(seg)], tip)
            m.facets = old

@wild('ice', 560, 20)
def _(m):
    A, B, T = '#bfe6ff', '#a5dcfb', '#eaf8ff'
    m.tone = .07
    for x, y, h, r, t, a in [(0, .04, 2.38, .34, .04, .3), (-.48, -.05, 1.5, .24, .30, 2.9), (.52, -.08, 1.62, .26, .28, -.2), (.2, -.36, 1.05, .19, .34, -1.2), (-.24, .34, 1.2, .18, .30, 1.9), (.44, .30, .8, .14, .45, .7), (-.66, -.36, .7, .13, .5, 3.6), (-.14, -.44, .62, .12, .42, -2.0)]:
        shard(m, x, y, h, r, t, a, 'S' + (A if r > .2 else B), 'S' + T)
    m.boulder(0, 0, 0, .92, .60, .16, SNOW, 130, 5, .2)

@wild('crystal', 420, 20)
def _(m):
    m.tone = .10
    for x, y, h, r, t, a in [(0, -.05, 1.64, .22, .03, .2), (-.32, -.06, 1.02, .16, .32, 2.9), (.34, -.08, 1.12, .17, .30, -.2), (.1, -.26, .72, .13, .36, -1.3), (-.12, .16, .85, .13, .28, 1.9), (.42, .12, .5, .09, .5, .6), (-.44, -.3, .46, .09, .52, 3.8)]:
        shard(m, x, y, h, r, t, a, 'TS', 'GT' if r > .15 else 'TS')

# ---------- small plants ----------
@wild('bush', 640)
def _(m):
    m.tone = .14
    for x, y, z, r in [(0, 0, .48, .56), (.55, .1, .34, .40), (-.52, .14, .36, .42), (.08, -.42, .30, .36)]:
        m.foliage(x, y, z, r, LEAF, int(72 * r ** 1.2) + 4, .27, .55, .92, .3, '#1f5426~leaf')

@wild('fern', 460)
def _(m):
    m.tone = .14
    for i in range(11):
        a, L = i * TAU / 11 + (i % 2) * .2, .60 - .10 * (i % 3)
        d = Vector((cos(a), sin(a), 0)); s = d.cross(Vector((0, 0, 1)))
        rib = lambda t: d * L * t + Vector((0, 0, .02 + (.74 - .10 * (i % 3)) * t - .66 * t * t))
        m.raw([rib(0) - s * .012, rib(0) + s * .012, rib(.5) + s * .008, rib(.5) - s * .008, rib(1)], [(0, 1, 2), (0, 2, 3), (3, 2, 4)], '#7fae4f~leaf', True)
        for k in range(7):
            t = .10 + .80 * k / 6
            p, q, g = rib(t), rib(t + .13), .19 * (1 - .8 * (t - .3) ** 2) * (1.15 - t * .75)
            for o in (-1, 1):
                v = [p, q, p + (q - p) * 1.2 + s * o * g - Vector((0, 0, g * .25))]
                m.raw(v if o < 0 else [v[1], v[0], v[2]], [(0, 1, 2)], LEAF[1 + (k + i) % 3], True)

@wild('grass', 220)
def _(m):
    m.tone = .16
    for i in range(16):
        a, h, r = i * 2.4, m.rnd.uniform(.22, .45), .02 + .009 * i ** .8
        d, s, w = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0)), m.rnd.uniform(.011, .018)
        b = lambda t: d * (r + .17 * t * t * h / .4) + Vector((0, 0, h * t * (1.15 - .15 * t)))
        m.raw([b(0) - s * w, b(0) + s * w, b(.55) + s * w * .75, b(.55) - s * w * .75, b(1)], [(0, 1, 2), (0, 2, 3), (3, 2, 4)], ('#4d7c2f~leaf', '#5f9836~leaf', '#73ab45~leaf')[i % 3], True)

@wild('flower', 620)
def _(m):
    for x, y, h, r, a0 in [(0, 0, .345, .105, 0), (.16, .13, .27, .085, 1), (-.05, -.14, .24, .08, 2)]:
        lean = Vector((x * .35, y * .35, 0)); c = Vector((x, y, h)) + lean
        m.tube([(x, y, 0), (x + lean.x * .2, y + lean.y * .2, h * .55), c], [.0085, .007, .006], '#3f7d2c~leaf', 5, 2)
        for k in range(2):
            a = a0 + k * 2.6
            m.leaf((x, y, h * .28 + .05 * k), (cos(a), sin(a), .55), (-cos(a) * .4, -sin(a) * .4, 1), .13, .05, '#4a9234~leaf', .25, True)
        m.tone = .09
        for ring, (n, g, up) in enumerate(((8, 1.0, .10), (7, .72, .42))):
            for i in range(n):
                a = TAU * (i + ring * .5) / n + a0
                d = Vector((cos(a), sin(a), up))
                m.leaf(c + d * .012 + Vector((0, 0, .012 * ring)), d, (-cos(a) * up, -sin(a) * up, 1), r * g, r * .62 * g, 'T', -.10, True, .62)
        m.tone = 0
        m.ball(c.x, c.y, c.z + .010, r * .24, '#facc15', 1, sz=.65)

@wild('mushroom', 1300)
def _(m):
    for x, y, h, r, tx in [(0, 0, .225, .105, .06), (-.115, -.055, .150, .070, -.16), (.125, -.075, .125, .062, .20), (.05, .125, .105, .048, .1)]:
        with m.at(x, y, 0, ry=tx):
            m.lathe([(.0001, -.01), (r * .40, -.01), (r * .44, h * .08), (r * .30, h * .35), (r * .25, h * .72), (r * .28, h * .88)], '#f1ead9', 12)
            m.lathe([(r * .24, h * .64), (r * .46, h * .55), (r * .43, h * .60), (r * .25, h * .70)], '#e6dcc6', 12)      # skirt
            m.lathe([(r * .22, h * .84), (r * .93, h * .80), (r * .98, h * .84), (r * .3, h * .92)], '#dccfb4~woodz', 14)      # gills
            k = m._part(lambda q: q.lathe([(r * .95, h * .815), (r * 1.03, h * .86), (r * 1.0, h * .94), (r * .84, h + r * .22), (r * .55, h + r * .44), (r * .24, h + r * .55), (.0001, h + r * .57)], 'TS', 16))
            t = k.surface(); m._take(k._mesh())
            for i in range(8 if r > .09 else 5):       # raised white spots
                a, e = i * 2.4, .28 + .62 * (i / 8)
                c = Vector((cos(a) * r * e, sin(a) * r * e, h + r * .7)); g = r * (.15 - .06 * e) * m.rnd.uniform(.8, 1.25)
                m.decal(t, c, (1, 0, 0), (0, 1, 0), [(cos(TAU * q / 7) * g, sin(TAU * q / 7) * g) for q in range(7)], '#fffaf0', .0035)

@wild('stump', 900, 34)
def _(m):
    def f(u, v):
        a = TAU * u
        r = .36 + .025 * cos(a * 9) + wob(a, v * 2, 2) * .05 + .22 * (1 - v) ** 3 * (.5 + .5 * cos(a * 5 + .5)) + .03 * (1 - v)
        return (cos(a) * r, sin(a) * r, .47 * v + (v > .9) * (.02 * cos(a * 2)))
    m.grid(f, 32, 5, '#5b3e27~bark')
    m.grid(lambda u, v: Vector(f(u, 1)) * 1.0 + Vector((-cos(TAU * u), -sin(TAU * u), 0)) * (.0, .045, .15, .26, .38)[round(v * 4)] + Vector((0, 0, (0, .012, .010, .008, .006)[round(v * 4)])), 32, 4, lambda i, j: ('#8a6238~bark', '#d2ac76', '#b98d56', '#d2ac76')[j], cap=(False, True))
    for a, l in ((.1, .24), (1.36, .20), (2.62, .24), (3.87, .2), (5.13, .22)):
        m.tube([(cos(a) * .42, sin(a) * .42, .10), (cos(a) * (.42 + l * .5), sin(a) * (.42 + l * .5), .06), (cos(a) * (.45 + l), sin(a) * (.45 + l), -.02)], [.085, .06, .02], '#5b3e27~bark', 6, 2)
    m.raw([(-.1, -.02, .488), (.22, .12, .488), (.215, .13, .488), (-.2, .18, .488), (-.21, .172, .488)], [(0, 1, 2), (0, 3, 4)], '#6b4726~plain')
    m.tone = .12
    for i in range(3):                                 # bracket mushrooms and a sprout
        a = 4.6 + i * .16
        with m.at(cos(a) * .40, sin(a) * .40, .18 + .09 * i, rz=a):
            m.lathe([(.0001, 0), (.075 - .012 * i, .0), (.08 - .012 * i, .012), (.0001, .035)], '#d9a066', 10)
    for k in range(3):
        m.leaf((.30, -.18, .47), (cos(k * 2.1), sin(k * 2.1), 1.1), (-cos(k * 2.1), -sin(k * 2.1), .8), .13, .055, '#5f9836~leaf', .2, True)

@wild('log', 1100, 34)
def _(m):
    R = lambda a, x: .225 + .016 * cos(a * 8 + x) + wob(a, x * 1.3, 2) * .05
    f = lambda u, v: (-1.6 + 3.2 * v, cos(TAU * u) * R(TAU * u, v * 3.2), .235 + sin(TAU * u) * R(TAU * u, v * 3.2))
    m.grid(f, 22, 9, '#5a3d27~bark')
    k = m.surface()
    for s in (0, 1):
        e = 1 if s else -1
        ring = lambda u, v, s=s, e=e: Vector((e * (1.6 - .006 * round(v * 3)), .0, .235)) + (Vector(f(u if s else 1 - u, s)) - Vector((e * 1.6, 0, .235))) * (1, .84, .55, .25)[round(v * 3)]
        m.grid(ring, 22, 3, lambda i, j: ('#8a6238~bark', '#d2ac76', '#b98d56')[j], cap=(False, True))
    m.tube([(.55, .05, .38), (.62, .1, .58), (.60, .12, .73)], [.06, .05, .042], '#5a3d27~bark', 7, 2); m.cyl(.60, .12, .728, .036, .006, '#d2ac76', 7)
    m.tube([(-.9, -.12, .36), (-1.02, -.2, .48), (-1.05, -.22, .52)], [.05, .035, .03], '#5a3d27~bark', 6, 2)
    m.tone = .1
    for x, y, a, b in ((-.35, .02, .42, .15), (.95, -.04, .30, .13), (-1.2, .06, .2, .1)):
        m.decal(k, (x, y, .5), (1, 0, 0), (0, 1, 0), [(cos(TAU * q / 11) * a * m.rnd.uniform(.75, 1.15), sin(TAU * q / 11) * b * m.rnd.uniform(.8, 1.1)) for q in range(11)], '#5b7f3b~leaf', .016, .12)
    for i in range(12):
        x = -.65 + i * .075
        m.leaf((x, m.rnd.uniform(-.08, .1), .455), (m.rnd.uniform(-.5, .5), m.rnd.uniform(-.5, .5), 1), (0, -1, .3), m.rnd.uniform(.05, .1), .022, '#6b9440~leaf', .2, True)
    for i in range(4):
        with m.at(.12 + i * .11, -.215, .17 + .05 * (i % 2), rz=-pi / 2):
            m.lathe([(.0001, 0), (.055, 0), (.058, .01), (.0001, .028)], '#e0a96e', 9)

@wild('cactus', 1150)
def _(m):
    A, B, S = '#2f8a48~leaf', '#3da35a~leaf', '#f3ecd2'
    def ribbed(pts, r, ribs, rows, cap=5):
        C = m.curve(pts, max(1, rows // (len(pts) - 1)))
        L, side, F = len(C), Vector((0, 1, 0)), []
        for i, p in enumerate(C):
            d = (C[min(L - 1, i + 1)] - C[max(0, i - 1)]).normalized(); s = (side - d * side.dot(d)).normalized(); F.append((p, s, d.cross(s), d))
        n = L - 1 + cap
        def f(u, v):
            j, k = round(v * n), round(u * ribs * 2) % (ribs * 2)
            p, s, w, d = F[min(j, L - 1)]
            e = max(0, j - L + 1) / cap; q = r * (1.0 if k % 2 else .80) * (math.sqrt(max(0, 1 - e * e)) if e else 1)
            a = pi * k / ribs
            return p + (s * cos(a) + w * sin(a)) * max(q, 1e-5) + d * r * e
        m.grid(f, ribs * 2, n, lambda i, j: B if (i + 1) % 2 else A)
        for j in range(0, L, 1):                       # spines on the ribs
            p, s, w, d = F[j]
            for k in range(ribs):
                if (j + k) % 2: continue
                a = pi * (2 * k + 1) / ribs; o = s * cos(a) + w * sin(a); z = p + o * r + d * .03; g = r * .30
                for q in (-1, 1): m.raw([z - d * .012, z + d * .012, z + o * g + d * g * q * .7], [(0, 1, 2)], S, True)
    ribbed([(0, 0, 0), (.02, 0, 1.3), (0, 0, 2.52)], .30, 9, 10)
    ribbed([(.24, 0, 1.0), (.56, 0, 1.06), (.70, 0, 1.4), (.69, 0, 1.92)], .155, 7, 9, 4)
    ribbed([(-.24, 0, 1.4), (-.55, 0, 1.44), (-.70, 0, 1.74), (-.70, 0, 2.18)], .150, 7, 9, 4)
    for x, z, r in ((0, 2.82, .15), (.69, 2.07, .09), (-.7, 2.33, .08)):
        m.light = .9
        for i in range(7):
            a = TAU * i / 7
            m.leaf((x, 0, z), (cos(a), sin(a), .75), (-cos(a), -sin(a), .9), r * 1.25, r * .8, '#f472b6', .1, True, .6)
        m.ball(x, 0, z + .05, r * .28, '#fde047', 1)
        m.light = 0

@wild('pumpkin', 1000)
def _(m):
    k = m._part(lambda q: q.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * .70 * max(.02, sin(pi * (.06 + .90 * v)) ** .62) * (1 - .13 * (1 - abs(sin(TAU * u * 5))) ** 2.2) + Vector((0, 0, .40 - .40 * cos(pi * (.06 + .90 * v)) * (1 + .1 * (1 - v)) - (.07 * (v > .93)))), 40, 8, lambda i, j: '#e06a12' if (i // 2) % 2 else '#ea7a1b', cap=(True, True)))
    t = k.surface(); m._take(k._mesh())
    def face(pts, glow='G#ffd34d'):
        c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        big = [(c[0] + (x - c[0]) * 1.22, c[1] + (z - c[1]) * 1.25) for x, z in pts]
        m.decal(t, (0, .6, 0), (-1, 0, 0), (0, 0, 1), big, '#8a3b08~plain', .008, .055); m.decal(t, (0, .6, 0), (-1, 0, 0), (0, 0, 1), pts, glow, .018, .055)
    for s in (-1, 1): face([(s * .12, .46), (s * .34, .50), (s * .24, .66)][::s] if s > 0 else [(s * .24, .66), (s * .34, .50), (s * .12, .46)])
    face([(-.05, .39), (.05, .39), (0, .47)])
    face([(-.38, .34), (-.26, .20), (-.16, .23), (-.11, .15), (.02, .16), (.07, .22), (.16, .17), (.28, .20), (.38, .34), (.24, .28), (.16, .30), (.10, .25), (-.04, .25), (-.09, .30), (-.2, .27)])
    m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * (.11 - .05 * v + .05 * (1 - v) ** 3) * (1 + .22 * cos(TAU * u * 5)) + Vector((.10 * v * v, .03 * v, .72 + .30 * v)), 15, 4, '#5f7a2b~bark', cap=(False, True))
    m.tube([(.05, .04, .80), (.24, .10, .84), (.34, .22, .78), (.30, .36, .82), (.40, .42, .76)], .012, '#6d8c33~leaf', 4, 3)
    for a in (2.6, 4.2): m.leaf((cos(a) * .08, sin(a) * .08, .80), (cos(a), sin(a), .15), (0, 0, 1), .34, .28, '#4d7c0f~leaf', .25, True, .5)

# ---------- clouds and sweets ----------
@wild('cloud', 760, 80)
def _(m):
    m.fuse(lambda q: [q.ball(x, y, z, r, SNOW, 2) for x, y, z, r in [(0, 0, .62, .68), (.72, .10, .50, .52), (-.75, .05, .50, .54), (1.28, 0, .36, .34), (-1.35, .05, .36, .36), (.32, -.42, .40, .44), (-.38, -.45, .38, .42), (.30, .45, .42, .44), (-.36, .44, .40, .46), (.38, .1, .90, .40), (-.30, 0, .92, .38), (1.6, .05, .26, .22), (-1.7, 0, .26, .22), (.95, -.35, .32, .30), (-.98, -.35, .32, .30)]], SNOW, .07, 3, 740)

@wild('lollipop', 1600)
def _(m):
    m.lathe([(.0001, -.05), (.065, -.05), (.065, 3.3), (.0001, 3.3)], '#fff7fb', 10)
    k = m._part(lambda q: q.lathe_y(0, 0, 4.1, [(.0001, -.135), (.55, -.15), (.90, -.115), (1.02, -.05), (1.045, 0), (1.02, .05), (.90, .115), (.55, .15), (.0001, .135)], 'TS', 40))
    t = k.surface(); m._take(k._mesh())
    for s in (-1, 1):                                  # the white swirl on both sides
        for arm in range(4):
            pts = [Vector((cos(q) * r * s, s * .12, 4.1 + sin(q) * r)) for q, r in ((arm * TAU / 4 + i * .36, .05 + .86 * (i / 9) ** .9) for i in range(10))]
            m.strip(t, pts, [.05 + .17 * i / 9 for i in range(9)] + [.07], 'S#fffafc', .007, 2, 1, toward=(0, -s, 0))
    with m.at(0, 0, 3.0):                              # ribbon bow
        m.torus(0, 0, 0, .075, .03, 'S#fff0f6', 12, 6)
        for s in (-1, 1):
            m.tube([(0, -.08, 0), (s * .22, -.12, .14), (s * .36, -.10, .02), (s * .20, -.10, -.08), (0, -.08, 0)], [.03, .055, .06, .05, .03], 'S#fff0f6', 6, 3)
            m.tube([(0, -.09, -.02), (s * .12, -.12, -.24), (s * .10, -.10, -.46)], [.03, .045, .05], 'S#fff0f6', 5, 3)
        m.ball(0, -.10, 0, .065, 'S#fff0f6', 2)

@wild('candy_cane', 1400)
def _(m):
    P = [Vector((0, 0, z)) for z in (0, .5, 1.0, 1.5, 2.0, 2.5, 2.9)] + [Vector((.5 - .5 * cos(a), 0, 2.95 + .5 * sin(a) * .98)) for a in (.35, .75, 1.15, 1.57, 2.0, 2.4, 2.8, 3.14)] + [Vector((1.0, 0, 2.72))]
    C, n, nu, R = even(m.curve(P, 6), 40), 40, 12, .155
    def f(u, v):                                       # every ring of points is turned a little further: the stripes wind round
        i = round(v * n); p = C[i]; d = (C[min(n, i + 1)] - C[max(0, i - 1)]).normalized(); w = Vector((0, 1, 0)); s = w.cross(d)
        a = TAU * u + i * .44
        r = R * (.80 if i in (0, n) else 1)
        return p + (s * cos(a) + w * sin(a)) * r
    m.grid(f, nu, n, lambda i, j: ('S#fff5f7~plain', 'S#e11d48', 'S#e11d48', 'S#fff5f7~plain', 'S#c2143a', 'S#fff5f7~plain')[i % 6], cap=(True, True))
    with m.at(0, 0, 2.05):                             # a bow with a bell
        m.torus(0, 0, 0, .165, .03, 'S#1f9d55', 12, 4)
        for s in (-1, 1):
            m.tube([(0, -.18, 0), (s * .22, -.24, .14), (s * .34, -.22, .0), (s * .18, -.20, -.10), (0, -.18, 0)], [.03, .055, .065, .05, .03], 'S#1f9d55', 5, 2)
            m.tube([(0, -.19, -.02), (s * .13, -.24, -.24), (s * .11, -.21, -.46)], [.03, .045, .05], 'S#1f9d55', 4, 2)
        m.lathe([(.0001, -.10), (.075, -.10), (.062, -.04), (.045, .03), (.0001, .05)], 'M#e5b93c', 6, 0, -.24, 0); m.ball(0, -.24, -.115, .02, 'M#8a6a1e', 1)

@wild('cupcake', 1700)
def _(m):
    n = 44                                             # pleated paper case
    m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * (.56 + .22 * v + (.026 if round(u * n) % 2 else -.012) * (.5 + v)) + Vector((0, 0, .74 * v + (.016 if round(u * n) % 2 else 0) * (v > .9))), n, 2, lambda i, j: '#e88aa8~cloth' if i % 2 else '#fbd3df~cloth', cap=(True, False))
    m.lathe([(.74, .68), (.80, .76), (.78, .84), (.6, .9), (.0001, .9)], '#c98348~plain', 24)
    turns, seg, R = 3.6, 60, .0
    def swirl(u, v):                                   # one long sausage of icing, winding up to a tip
        t = v; a = TAU * turns * t; big = (.62 * (1 - t) ** .8); w = .235 * (1 - t) ** .55 + .02
        c = Vector((cos(a) * big, sin(a) * big, .92 + .80 * t ** .92)); o = Vector((cos(a), sin(a), 0))
        q = TAU * u; k = w * (1 + .10 * cos(q * 4))
        return c + o * cos(q) * k - Vector((0, 0, 1)) * sin(q) * k * .92
    m.grid(swirl, 10, seg, 'TS', cap=(True, True))
    m.lathe([(.45, .9), (.36, 1.2), (.2, 1.45), (.0001, 1.6)], 'TS', 14)
    t = m.surface(); C = ['#38bdf8', '#facc15', '#a3e635', '#ffffff', '#fb7185', '#c084fc']
    for i in range(46):                                # sprinkles
        a, z = i * 2.4, .92 + .62 * (i / 46)
        o = Vector((cos(a), sin(a), 0)); hit = t.ray_cast(o * 2 + Vector((0, 0, z + .4)), (-o - Vector((0, 0, .28))).normalized())
        if hit[0]:
            d = hit[1].orthogonal().normalized(); d = (d * cos(i) + hit[1].cross(d) * sin(i)) * .034; p = hit[0] + hit[1] * .008; s = hit[1].cross(d).normalized() * .0095; nn = hit[1] * .012
            m.raw([p - d - s, p + d - s, p + d + s, p - d + s, p - d + nn, p + d + nn], [(0, 1, 5), (0, 5, 4), (3, 4, 5), (3, 5, 2), (0, 4, 3), (1, 2, 5)], C[i % 6])
    m.ball(0, 0, 1.80, .125, 'S#d11a2a', 2); m.tube([(0, 0, 1.90), (.03, .02, 1.98), (.10, .03, 2.03)], .010, '#5f7a2b', 5, 3); m.leaf((.04, .02, 1.97), (-.6, .3, .35), (.2, 0, 1), .13, .06, '#4d9a35~leaf', .2, True)

@wild('snowman', 2300)
def _(m):
    m.fuse(lambda q: (q.ball(0, 0, .40, .455, SNOW, 3, sz=.92), q.ball(0, 0, .98, .325, SNOW, 3, sz=.95)), SNOW, .035, 3, 620); m.ball(0, 0, 1.42, .235, SNOW, 3, rough=.02)
    t = m.surface()
    m.lathe([(.62, -.01), (.58, .03), (.50, .055), (.36, .10)], SNOW, 20)
    # hat
    m.lathe([(.0001, 1.60), (.285, 1.595), (.30, 1.612), (.285, 1.63), (.19, 1.64), (.182, 1.88), (.195, 1.905), (.185, 1.92), (.0001, 1.92)], '#14161f~cloth', 24); m.lathe([(.186, 1.645), (.192, 1.65), (.190, 1.70), (.184, 1.705)], 'S#dc2626', 24)
    m.prism([(-.03, 0), (.03, 0), (.03, .045), (-.03, .045)], .012, 'M#e5b93c', 0, .192, 1.652, .003)
    m.leaf((.10, .165, 1.68), (.4, .1, .9), (0, 1, .2), .12, .05, '#2f8f3f~leaf', .2, True); m.leaf((.12, .16, 1.68), (.9, .1, .5), (0, 1, .2), .11, .05, '#2f8f3f~leaf', .2, True); m.ball(.10, .185, 1.685, .018, 'S#e11d48', 1)
    for s in (-1, 1):
        m.ball(s * .085, .205, 1.475, .030, 'S#0d0f14', 2); m.ball(s * .078, .228, 1.485, .008, '#ffffff', 1)
        m.tube([(s * .125, .20, 1.535), (s * .085, .222, 1.55), (s * .05, .222, 1.535)], .009, '#14161f', 5, 2)
    for i in range(7):
        a = -1.05 + i * .35; m.ball(sin(a) * .115, .20 + .02 * cos(a), 1.385 - .045 * cos(a), .0155, '#14161f~stone', 1, rough=.15)
    m.lathe_y(0, .20, 1.43, [(.044, 0), (.041, .03), (.044, .035), (.035, .09), (.037, .095), (.026, .16), (.027, .165), (.012, .235), (.0001, .26)], '#f97316', 10)
    for z, y in ((1.13, .285), (1.0, .322), (.86, .305)): m.ball(0, y, z, .028, '#14161f~stone', 1, sy=.6, rough=.12)
    # knitted scarf
    m.tone = .07
    m.grid(lambda u, v: Vector((cos(TAU * u) * (.235 + .045 * cos(TAU * v)), sin(TAU * u) * (.235 + .045 * cos(TAU * v)), 1.255 + .045 * sin(TAU * v) + .012 * cos(TAU * u))), 24, 8, lambda i, j: 'T~cloth' if i % 6 < 4 else '#fff7ed~cloth')
    for k in range(6): m.box(.13 + .012 * k, .285 + .008 * k, 1.19 - .055 * k, .10, .032, .056, 'T~cloth' if k % 3 else '#fff7ed~cloth', .008, rx=.12, ry=.12)
    for k in range(5): m.box(.165 + .02 * k + .012, .33, .865, .010, .01, .06, 'T~cloth')
    m.tone = 0
    for s in (-1, 1):
        e = Vector((s * .70, .06, 1.36)); m.tube([(s * .27, 0, 1.02), (s * .48, .04, 1.16), e], [.022, .017, .012], '#5b3a22~bark', 6, 2)
        for q in ((s * .75, .10, 1.45), (s * .74, .0, 1.42), (s * .66, .05, 1.47)): m.tube([e.lerp(Vector((s * .48, .04, 1.16)), .12), q], [.010, .004], '#5b3a22~bark', 4, 1)

# ---------- space ----------
@wild('asteroid', 1300, 30, False)
def _(m):
    pits = []
    for i, r in enumerate((.42, .30, .36, .24, .28, .19, .22, .16, .20)):
        h, a = 1 - 2 * (i + .6) / 9, i * 2.4 + .4
        pits.append(((math.sqrt(1 - h * h) * cos(a), math.sqrt(1 - h * h) * sin(a), h * .9), r))
    m.boulder(0, 0, -.05, 1.1, 1.0, .88, 'T~stone', 1240, 11, .15, pits=pits, pit_mat='#6f6b7c~stone')

@wild('planet', 1500, 60, False)
def _(m):
    m.grid(lambda u, v: Vector((sin(pi * v) * cos(TAU * u), sin(pi * v) * sin(TAU * u), -cos(pi * v))), 36, 14, lambda i, j: 'T' if j in (0, 1, 3, 4, 6, 8, 9, 11, 13) else 'U')
    t = m.surface()
    m.decal(t, (.35, .9, -.28), (-1, 0, 0), (0, 0, 1), [(cos(TAU * k / 14) * .24, sin(TAU * k / 14) * .12) for k in range(14)], '#fff3d6', .006, .10); m.decal(t, (.35, .9, -.28), (-1, 0, 0), (0, 0, 1), [(cos(TAU * k / 14) * .15, sin(TAU * k / 14) * .065) for k in range(14)], 'T', .012, .10)
    with m.at(rx=.10, ry=.16):
        for a, b, c, z in ((1.24, 1.42, '#c9b88a', .012), (1.45, 1.60, '#f0e2bd', .016), (1.63, 1.70, '#a8976b', .01), (1.73, 1.88, '#e0cf9f', .013)):
            m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * (a, b, b, a)[round(v * 4) % 4] + Vector((0, 0, (-z, -z, z, z)[round(v * 4) % 4])), 40, 4, c)
        for i in range(16):
            q = i * 2.4; r = 1.3 + .035 * (i % 15); m.ball(cos(q) * r, sin(q) * r, .02, .022 + .012 * (i % 3), '#d9c79a~stone', 1)

@wild('crater', 760, 34)
def _(m):
    prof = [(1.34, 0), (1.12, .10), (.96, .23), (.86, .27), (.76, .20), (.62, .07), (.40, .03)]
    m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * prof[round(v * 6)][0] * (1 + wob(TAU * u, 1, 1.6) * .13) + Vector((0, 0, max(0, prof[round(v * 6)][1] * (1 + wob(TAU * u, 9, 1.8) * .55)))), 34, 6, '#9a9ca4~stone', cap=(False, True))
    m.tone = .1
    for i in range(9):
        a = i * 2.4; r = (.9, .5, 1.15)[i % 3]; m.boulder(cos(a) * r, sin(a) * r, (.24, .05, .06)[i % 3], .10, .09, .07, '#a8abb4~stone' if i % 2 else '#8b8d96~stone', 44, 9, .1)

@wild('spike', 620, 30)
def _(m):
    m.box(0, 0, 0, 1, 1, .10, '#4a4c55~metal', .02); m.box(0, 0, .10, .86, .86, .03, '#2c2e36~metal', .01); m.studs([(x, y, .10) for x in (-.44, .44) for y in (-.44, .44)], .028, 'M#aeb4c0', 'z', 1)
    old, m.facets = m.facets, True
    for x in (-.24, .24):
        for y in (-.24, .24):
            m.lathe([(.175, .11), (.185, .13), (.165, .17), (.15, .175)], '#2c2e36~metal', 8, x, y); m.lathe([(.145, .16), (.115, .34), (.12, .36), (.110, .385), (.028, .93), (.0001, 1.0)], 'T~metal', 8, x, y)
    m.facets = old

@wild('island', 760, 34, False)
def _(m):
    edge = lambda a: 1.0 + wob(a, 2, 2) * .10
    prof = [(1.0, -.10), (.93, -.26), (.80, -.44), (.62, -.70), (.44, -.98), (.24, -1.28), (.04, -1.5)]
    m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * prof[6 - round(v * 6)][0] * (edge(TAU * u) + wob(TAU * u, v * 5, 3.5) * .28 * (v < .98)) + Vector((0, 0, prof[6 - round(v * 6)][1] + wob(TAU * u, v * 9, 4, 5) * .10 * (0 < v < .98))), 20, 6, lambda i, j: ('#5d5148~stone', '#6b5d50~stone', '#7a6450~stone', '#6b5d50~stone', '#7d5f41~bark', '#6b4c30~bark')[j], cap=(True, False))
    m.grid(lambda u, v: Vector((cos(TAU * u), sin(TAU * u), 0)) * (1.0 * edge(TAU * u) + (.0, .045, .035, -.05)[round(v * 3)]) + Vector((0, 0, (-.13 - .10 * (round(u * 40) % 2), -.05, .005, .03)[round(v * 3)])), 40, 3, 'T~leaf', cap=(False, True))
    for i in range(5):
        a = i * 1.3; m.tube([(cos(a) * .7, sin(a) * .7, -.5), (cos(a) * .74, sin(a) * .74, -.8), (cos(a) * .66, sin(a) * .66, -1.05)], [.022, .015, .006], '#6b4c30~bark', 4, 2)
