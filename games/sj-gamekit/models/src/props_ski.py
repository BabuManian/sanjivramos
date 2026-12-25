"""Winter sports (pack 'ski'): what a skier wears and what stands on a piste. 1 unit = 1 m, front +Y."""
from lib import model, Model, TAU
from mathutils import Vector as V
from props_cars import both
from props_gear import mix
from props_tools import solid
import math

cos, sin, pi = math.cos, math.sin, math.pi
STEEL, BRIGHT, DARK = 'M#8d949f', 'M#d3d9e2', 'M#2b2f38'
BLACK, RUBBER, STRAP = '#15171c~plain', 'R#1b1d22', '#1f2430~cloth'


def ski(name, tris=2600, angle=34, ground=False):
    return model('ski', name, angle=angle, ground=ground, max_tris=tris, exact=True)

def along(p, y):
    """value at y of the straight pieces [(y, value), ...]"""
    for (a, u), (b, v) in zip(p, p[1:]):
        if y <= b:
            return mix(u, v, max(0, (y - a) / (b - a)))
    return p[-1][1]

@ski('ski', 1900)
def _(m):
    """a freestyle ski with both ends turned up, the middle of the boot on the origin. T = top sheet, U = its pattern and the ends"""
    Y = [-.90, -.885, -.86, -.82, -.77, -.71, -.63, -.52, -.40, -.27, -.14, 0, .14, .27, .40, .52, .63, .71, .77, .82, .87, .91, .94, .955]
    half = [(-.90, .012), (-.885, .030), (-.86, .043), (-.82, .054), (-.77, .0585), (-.40, .050), (0, .045), (.40, .052), (.77, .061), (.82, .058), (.87, .049), (.91, .037), (.94, .022), (.955, .010)]
    lift = lambda y: .55 * max(0, abs(y + .01) - .70) ** 1.75 * (2.6 if y > 0 else 2.3)
    thick = lambda y: .008 + .016 * max(0, 1 - (abs(y) / .72) ** 2)
    P = lambda y, x, h: (x, y, lift(y) + h)
    def colour(i, j):
        y = (Y[j] + Y[j + 1]) / 2
        if abs(y) > .74: return 'US'
        return 'US' if i in (1, 4) or (abs(y) > .30 and (i + j) % 3 == 0) else 'TS'
    m.grid(lambda u, v: P(Y[round(v * 23)], (u * 2 - 1) * along(half, Y[round(v * 23)]) * .94, thick(Y[round(v * 23)]) + .0012 * sin(u * pi)), 6, 23, lambda i, j: colour(5 - i, j), closed=False)
    for s in (1, -1):
        m.grid(lambda u, v: P(Y[round(v * 23)], s * mix(1, .94, u if s > 0 else 1 - u) * along(half, Y[round(v * 23)]), (u if s > 0 else 1 - u) * thick(Y[round(v * 23)])), 1, 23, BRIGHT, closed=False)
    m.grid(lambda u, v: P(Y[round(v * 23)], (1 - u * 2) * along(half, Y[round(v * 23)]), 0), 2, 23, 'S#1f2937', closed=False)
    # the binding: toe piece, heel piece, brake
    h = thick(0)
    m.box(0, .19, h, .064, .105, .012, BLACK, .003); m.box(0, .205, h + .012, .050, .060, .026, 'T', .008); m.box(0, .163, h + .014, .066, .020, .030, DARK, .005)
    m.box(0, -.19, h, .064, .120, .012, BLACK, .003); m.box(0, -.215, h + .012, .048, .070, .038, 'T', .010); m.box(0, -.168, h + .022, .052, .022, .040, DARK, .006); m.box(0, -.252, h + .042, .030, .050, .010, 'U', .004, rx=-.35)
    both(lambda s: m.tube([(s * .040, -.150, h + .010), (s * .054, -.190, h + .006), (s * .056, -.260, h + .020)], .0032, STEEL, 6, 3))

@ski('ski_boot', 2600, 38)
def _(m):
    """a hard boot, the sole on z = 0, the leg goes in at z = .30. T = shell, U = tongue and buckles"""
    foot = [(-.135, .036, .020, .110), (-.128, .046, .012, .135), (-.090, .052, .010, .150), (-.030, .054, .010, .150), (.040, .056, .010, .122), (.090, .057, .010, .098), (.130, .052, .012, .080), (.158, .038, .018, .062), (.166, .022, .026, .050)]
    ring = lambda w, a, b, n=14: [(math.copysign(abs(cos(TAU * k / n)) ** .7, cos(TAU * k / n)) * w, mix(a, b, .5 + .5 * math.copysign(abs(sin(TAU * k / n)) ** .75, sin(TAU * k / n)))) for k in range(n)]
    solid(m, [[(x, y, z) for x, z in ring(w, a, b)][::-1] for y, w, a, b in foot], 'TS')
    for y, d in ((-.085, .095), (.095, .125)): m.box(0, y, 0, .070, d, .018, RUBBER, .003)
    # the cuff leans forward and is open at the top
    cuff = [(.105, .058, .078, -.030), (.150, .057, .076, -.026), (.215, .058, .076, -.012), (.275, .062, .080, .004), (.312, .066, .084, .012)]
    C = lambda u, v: (lambda c: (cos(u * TAU) * c[0], c[2] + sin(u * TAU) * c[1], c[3]))([mix(cuff[min(3, int(v * 4))][k], cuff[min(3, int(v * 4)) + 1][k], v * 4 - min(3, int(v * 4))) for k in (1, 2, 3, 0)])
    m.grid(C, 18, 4, lambda i, j: 'US' if 3 <= i <= 5 else 'TS')
    m.grid(lambda u, v: (lambda p: (p[0] * .86, (p[1] - .012) * .86 + .012, .322 - v * .06))(C(-u, 1)), 18, 1, RUBBER)
    m.torus(0, .012, .314, .0705, .010, RUBBER, 18, 6)
    m.cyl(0, .010, .270, .060, .006, RUBBER, 18)                                          # seen when the shin leans far forward
    for z, y, w in ((.128, .060, .050), (.178, .064, .052), (.235, .078, .056), (.284, .092, .060)):
        m.tube([(-w - .004, y - .055, z - .010), (-w * .55, y - .004, z), (0, y + .010, z + .002), (w * .55, y - .004, z), (w + .004, y - .055, z - .010)], .0050, DARK, 6, 4)
        m.box(w * .62, y - .010, z - .008, .034, .012, .016, BRIGHT, .003, rz=-.62)
    m.box(0, .020, .118, .016, .118, .012, 'U', .004, rx=-.18)

@ski('ski_pole', 700)
def _(m):
    """a pole hanging down from the hand, which is on the origin. T = shaft, U = grip"""
    m.lathe([(.0001, .062), (.014, .060), (.019, .050), (.0175, .038), (.0145, .026), (.0165, .010), (.0145, -.008), (.0165, -.026), (.0150, -.046), (.0175, -.056), (.0110, -.064)], 'UR', 12)
    m.tube([(0, 0, -.060), (0, 0, -.55), (0, 0, -1.06)], [.0088, .0080, .0055], 'TS', 8, 1, soft=False)
    m.cone(0, 0, -1.12, .0001, .065, STEEL, 8); m.cyl(0, 0, -1.12, .0012, .062, BRIGHT, 8, .0050)
    m.lathe([(.006, -1.012), (.022, -1.020), (.046, -1.030), (.047, -1.034), (.022, -1.030), (.006, -1.026)], BLACK, 14)
    m.tube([(0, .010, .046), (.030, .030, .020), (.034, .030, -.060), (.004, .020, -.088), (-.026, .024, -.050), (-.022, .022, .020), (0, .010, .046)], .0042, STRAP, 5, 3)

@ski('goggles', 1500, 40)
def _(m):
    """over the eyes of p_head, the strap goes round the helmet. T = mirror lens, U = strap"""
    A = 1.24
    def at(u, v, out):
        a = (u * 2 - 1) * A
        nose = .030 * math.exp(-((u - .5) / .085) ** 2) * (1 - v)
        z = mix(-.066 + .018 * abs(u * 2 - 1) ** 3, .074 - .020 * abs(u * 2 - 1) ** 3, v) + nose
        r = 1 + (out + .016 * sin(pi * v) * cos(a)) / .22
        return (sin(a) * .222 * r, cos(a) * .222 * r + .004, z)
    m.grid(lambda u, v: at(1 - mix(.045, .955, u), mix(.10, .90, v), .034), 22, 6, 'TS', closed=False)
    edge = [(u, 0) for u in [i / 22 for i in range(23)]] + [(1, .5)] + [(1 - i / 22, 1) for i in range(23)] + [(0, .5)]
    m.tube([at(1 - u, v, .030) for u, v in edge], .0085, BLACK, 7, 1, closed=True, soft=False)
    m.grid(lambda u, v: at(1 - u, v, .002 + .026), 22, 1, BLACK, closed=False)
    both(lambda s: m.box(s * .243, .070, -.016, .016, .034, .046, BLACK, .005, rz=-s * .30))
    m.grid(lambda u, v: (-sin(1.28 + u * (TAU - 2.56)) * (.262 + .030 * sin(u * pi)), cos(1.28 + u * (TAU - 2.56)) * (.250 + .030 * sin(u * pi)) + .003, mix(-.018, .022, v) + .034 * sin(u * pi)), 30, 1, 'UR', closed=False)

@ski('gondola', 3200, 36, ground=True)
def _(m):
    """a lift cabin hanging from the rope at z = 3.05. T = body, U = stripe"""
    W, D = .86, .74
    ring = lambda k, z, n=28: [(math.copysign(abs(cos(TAU * i / n)) ** .42, cos(TAU * i / n)) * W * k, math.copysign(abs(sin(TAU * i / n)) ** .42, sin(TAU * i / n)) * D * k, z) for i in range(n)]
    solid(m, [ring(.80, .06), ring(.90, .10), ring(.96, .22), ring(.985, .46), ring(.99, .62)], 'TS', cap=(True, False))
    solid(m, [ring(.992, .62), ring(.998, .66), ring(.998, .72), ring(.990, .76)], 'US', cap=(False, False))
    solid(m, [ring(.965, .74), ring(.955, 1.10), ring(.925, 1.52)], 'S#22384d', cap=(False, False))                    # tinted glass
    solid(m, [ring(.955, 1.50), ring(.965, 1.56), ring(.93, 1.70), ring(.80, 1.80), ring(.45, 1.86)], 'TS')
    for x, y in [(sx * .752, sy * .648) for sx in (1, -1) for sy in (1, -1)]: m.tube([(x, y, .72), (x * .985, y * .985, 1.12), (x * .955, y * .955, 1.54)], .034, 'TS', 8, 2)
    for x in (.02, -.02): m.box(x, .728, .14, .012, .020, 1.36, DARK, .003)                                           # sliding door
    both(lambda s: (m.box(s * .36, .728, .74, .020, .022, .78, BLACK, .004), m.box(s * .855, 0, .74, .022, .024, .78, BLACK, .004)))
    m.box(0, .735, .72, 1.50, .018, .020, BLACK, .004)
    for x in (-.5, -.3, -.1, .1, .3, .5): m.tube([(x, -.742, .30), (x, -.80, .32), (x, -.80, .56), (x, -.742, .58)], .012, STEEL, 6, 2)     # ski rack
    m.box(0, -.80, .30, 1.20, .016, .024, STEEL, .004); m.box(0, -.80, .54, 1.20, .016, .024, STEEL, .004)
    m.box(0, 0, 1.82, .34, .30, .10, DARK, .02)
    m.tube([(0, 0, 1.90), (0, 0, 2.30), (.20, 0, 2.62), (.20, 0, 2.90), (.05, 0, 3.02)], .038, 'TS', 10, 4)
    m.box(.02, 0, 2.98, .12, .46, .12, DARK, .03); both(lambda s: m.cyl(.02, s * .16, 3.09, .055, .05, STEEL, 12, axis='x'))

@ski('lift_tower', 4200, 36, ground=True)
def _(m):
    """a mast of the gondola lift, the ropes run at x = -1.9 and 1.9, z = 15.6 along Y. T = mast"""
    m.box(0, 0, -.6, 1.5, 1.5, .95, 'R#9aa3ad~stone', .05)
    m.cyl(0, 0, .35, .52, .10, DARK, 20)
    for k in range(10): m.cyl(cos(TAU * k / 10) * .44, sin(TAU * k / 10) * .44, .42, .035, .10, BRIGHT, 6)
    m.cyl(0, 0, .42, .36, 15.2, 'TS', 18, .24)
    m.lathe([(.352, 1.5), (.372, 1.5), (.372, 2.6), (.345, 2.6)], 'U', 18)
    both(lambda s: m.tube([(s * .15, .44, .9), (s * .15, .34, 15.5)], .022, STEEL, 6, 1, soft=False))
    for i in range(36): m.box(0, .435 - i * .0028, 1.1 + i * .40, .30, .022, .022, STEEL)
    m.box(0, 0, 15.45, 4.3, .30, .34, 'TS', .04); m.box(0, 0, 15.79, 3.2, .16, .10, STEEL, .02)
    for s in (1, -1):
        m.box(s * 1.9, 0, 15.12, .16, 2.5, .20, DARK, .03); m.box(s * 1.9, 0, 15.28, .22, .5, .22, DARK, .03)
        for k in range(6): m.cyl(s * 1.9, -1.05 + k * .42, 15.42, .17, .09, RUBBER, 14, axis='x'); m.cyl(s * 1.9, -1.05 + k * .42, 15.42, .07, .12, BRIGHT, 8, axis='x')
        m.box(s * 1.45, .62, 15.10, .70, 2.2, .03, STEEL, .005); m.tube([(s * 1.12, -.45, 15.9), (s * 1.12, 1.7, 15.9)], .018, STEEL, 6, 1, soft=False)
        for y in (-.45, .6, 1.7): m.tube([(s * 1.12, y, 15.12), (s * 1.12, y, 15.9)], .018, STEEL, 6, 1, soft=False)

@ski('piste_flag', 420, 40, ground=True)
def _(m):
    """a marker pole beside the piste. T = flag and rings"""
    m.tube([(0, 0, -.5), (0, 0, 2.2)], .034, '#f1f5f9~plain', 8, 1, soft=False); m.ball(0, 0, 2.22, .046, 'T', 1)
    for z in (.7, 1.25): m.cyl(0, 0, z, .038, .20, 'T', 10)
    wave = lambda x, z: .055 * sin(x * 9 + z * 2) * x / .62
    for s in (1, -1): m.grid(lambda u, v: ((u if s < 0 else 1 - u) * .62, wave((u if s < 0 else 1 - u) * .62, v) - s * .004, 1.68 + v * .44 - .05 * (u if s < 0 else 1 - u) * (1 - v)), 8, 3, 'TR', closed=False)

@ski('ski_helmet', 2600, 42)
def _(m):
    """sits on p_head. T = shell, U = stripes"""
    R, C = (.264, .256, .240), .012
    rim = lambda a: mix(mix(.092, -.030, min(1, max(0, (abs(a) - .75) / .55))), -.078, min(1, max(0, (abs(a) - 1.75) / .9)))
    def at(a, k, out=0.0):
        e0 = math.asin((rim(a) - C) / R[2])
        e = mix(e0, pi / 2, k)
        return (sin(a) * cos(e) * (R[0] + out), cos(a) * cos(e) * (R[1] + out), C + sin(e) * (R[2] + out))
    turn = lambda u: pi - u * TAU                                                       # counter-clockwise from above
    m.grid(lambda u, v: at(turn(u), v ** .9), 32, 9, 'TS')
    m.grid(lambda u, v: at(-turn(u), v * .5, -.018), 32, 3, RUBBER)
    m.tube([at(turn(i / 32), 0, -.008) for i in range(32)], .0105, BLACK, 6, 1, closed=True, soft=False)
    def over(x, e, out):                                                                 # a point on the shell at sideways place x, going over the top from the front (e = 0) to the back (e = pi)
        q = math.sqrt(max(0, 1 - (x / R[0]) ** 2))
        return (x, cos(e) * q * (R[1] + out), C + sin(e) * q * (R[2] + out))
    def patch(x0, x1, e0, e1, n, mat, out, pinch=0.0):
        m.grid(lambda u, v: over(mix(x0, x1, u) + ((x0 + x1) / 2 - mix(x0, x1, u)) * pinch * abs(v * 2 - 1) ** 2, mix(e0, e1, v), out), 2, n, mat, closed=False)
    both(lambda s: patch(s * .060 - .011, s * .060 + .011, .42, 2.95, 14, 'US', .0022))
    for e in (.70, 1.18, 1.66): both(lambda s: patch(s * .118 - .015, s * .118 + .015, e, e + .32, 4, BLACK, .0024, .8))
    for e in (1.0, 1.55): patch(-.016, .016, e, e + .36, 4, BLACK, .0024, .8)
    both(lambda s: (m.ball(s * .238, -.012, -.062, .078, RUBBER, 1, sx=.34, sy=.86, sz=1.0), m.cyl(s * .262, -.012, -.060, .026, .010, DARK, 12, axis='x')))
    m.box(0, -.262, -.030, .060, .020, .040, DARK, .006)                                  # the clip for the goggles
    m.tube([(-.222, .010, -.110), (-.185, .050, -.190), (-.090, .082, -.262), (0, .090, -.282), (.090, .082, -.262), (.185, .050, -.190), (.222, .010, -.110)], .0070, STRAP, 5, 3)
