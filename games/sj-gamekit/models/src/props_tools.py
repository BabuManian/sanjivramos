"""Tools a person holds (pack 'tools'), seen close up in first person. 1 unit = 1 m, the hand on the origin.
Axes, hammer, torch, bow and rod stand upright (+Z), their edge or face looks forward (+Y); spear, chainsaw and revolver point forward (+Y)."""
from lib import model, Model, FN, TAU
from mathutils import Vector as V, noise
from props_cars import both
from props_gear import mix, stroke, rounded, stamp, knurl
from props_weapons import trigger, pins
from props_wear import feather
import math

cos, sin, pi = math.cos, math.sin, math.pi
STEEL, BRIGHT, DARK, IRON = 'M#8d949f', 'M#d3d9e2', 'M#2b2f38', 'M#565c68'
ASH, HICKORY, LEATHER, CORD, RUBBER, BLACK = '#c2935a~woody', '#7c4b28~woody', 'R#5a3620~cloth', 'R#c9b48a~cloth', '#1b1d22~cloth', '#101115~plain'


def tool(name, tris=2600, angle=34):
    return model('tools', name, angle=angle, ground=False, max_tris=tris, exact=True)

def solid(m, rows, mat, cap=(True, True)):
    """a skin over rings of points, all with the same number of points"""
    n, F = len(rows[0]), []
    for j in range(len(rows) - 1):
        F += [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for k in range(n)]
    if cap[0]: F.append(tuple(range(n))[::-1])
    if cap[1]: F.append(tuple(range(len(rows) * n - n, len(rows) * n)))
    m.raw([p for r in rows for p in r], F, mat)

class Haft:
    """a wooden handle along Z through [(z, y, half width, half depth), ...] from the bottom up; at(z) = its middle and size there"""
    def __init__(self, path, steps=3, sq=.86):
        self.C, self.sq = Model.curve([V(p) for p in path], steps), sq
    def at(self, z):
        C = self.C
        for a, b in zip(C, C[1:]):
            if a[0] <= z <= b[0]:
                k = (z - a[0]) / max(1e-9, b[0] - a[0])
                return a.lerp(b, k)
        return C[0] if z < C[0][0] else C[-1]
    def ring(self, c, n, more=0.0, f=None):
        z, y, w, d = c
        out = []
        for k in range(n):
            a = TAU * k / n
            e = more + (f(k / n) if f else 0)
            out.append((math.copysign(abs(cos(a)) ** self.sq, cos(a)) * (w + e), y + math.copysign(abs(sin(a)) ** self.sq, sin(a)) * (d + e), z))
        return out
    def build(self, m, mat, n=14):
        C = [c for i, c in enumerate(self.C) if not i or (c - self.C[i - 1]).length > 1e-4]
        lo, hi = C[0], C[-1]
        ends = lambda c, k, dz: V((c[0] + dz, c[1], c[2] * k, c[3] * k))
        solid(m, [self.ring(c, n) for c in [ends(lo, .55, -.006), ends(lo, .88, -.0035)] + C + [ends(hi, .9, .002)]], mat)
    def wrap(self, m, z0, z1, turns, t, mat, n=14, rows=4, slope=1.4):
        """tape or cord wound round the handle: every turn lies over the edge of the one below"""
        J = max(8, int(turns * rows))
        R = []
        for j in range(J + 1):
            v = j / J
            c, edge = self.at(mix(z0, z1, v)), min(1, v * 14, (1 - v) * 14)
            R.append(self.ring(c, n, .0004, lambda u: t * (.35 + .65 * (1 - ((v * turns + u) % 1)) ** slope) * edge))
        solid(m, R, mat)
    def band(self, m, z, h, t, mat, n=16):
        """a ring around the handle"""
        solid(m, [self.ring(self.at(z + dz), n, e) for dz, e in ((-h / 2, -.001), (-h / 2, t * .7), (-h * .3, t), (h * .3, t), (h / 2, t * .7), (h / 2, -.001))], mat)

def bit(m, secs, mat, nz=8, cap=(True, True), back=1, jag=0.0):
    """forged steel, level slices from the back to the edge: (y, half thickness, bottom, top, how far the corners lag behind the middle)"""
    rows = []
    for y, hx, zb, zt, lag in secs:
        one = []
        for i in range(nz + 1):
            q = 2 * i / nz - 1
            nick = jag * noise.noise(V((i * 1.7, y * 40, back * 3.1))) if hx < .0012 else 0
            one.append((hx * (1 - .30 * abs(q) ** 6), back * (y - lag * q * q + nick), mix(zb, zt, i / nz)))
        rows.append((one + [(0, back * (y - lag), zt + hx * .22)] + [(-a, b, c) for a, b, c in one[::-1]] + [(0, back * (y - lag), zb - hx * .22)])[::-back])
    solid(m, rows, mat, cap)

def knot(m, p, r, mat, s=1.0):
    """a small knot with two loose ends"""
    x, y, z = p
    m.ball(x, y, z, r * 1.5, mat, 1, sz=.8)
    m.tube([(x, y, z), (x + s * r * 3, y + r * 2, z - r * 3), (x + s * r * 4, y + r, z - r * 11), (x + s * r * 2.6, y + r * 2, z - r * 17)], [r, r, r * .9, r * .5], mat, 6, 3)
    m.tube([(x, y, z), (x + s * r * 1.4, y + r * 3, z - r * 4), (x + s * r * 1.0, y + r * 3.4, z - r * 13)], [r, r * .9, r * .5], mat, 6, 3)

# ---------------------------------------------------------------- axes
@tool('axe', 4000)
def _(m):
    H = Haft([(-.165, .020, .0135, .0215), (-.150, .017, .0150, .0245), (-.120, .006, .0132, .0190), (-.060, -.002, .0126, .0170), (.020, .000, .0128, .0172), (.120, .006, .0130, .0178), (.240, .007, .0128, .0186), (.330, .003, .0124, .0196), (.462, .000, .0122, .0215)])
    H.build(m, ASH)
    H.wrap(m, -.095, .072, 8.5, .0030, LEATHER)
    H.band(m, -.096, .010, .0042, CORD); H.band(m, .074, .010, .0042, CORD)
    m.box(0, .0, .4615, .0030, .034, .0050, STEEL, .0008)                              # the wedge that spreads the wood
    m.torus(0, .018, -.151, .0065, .0024, BRIGHT, 12, 6, axis='x')
    both(lambda s: m.torus(s * .0135, .018, -.151, .0052, .0016, 'M#c79a3a', 12, 6, axis='x'))
    m.tube([(.013, .018, -.151), (.024, .022, -.168), (.016, .020, -.205), (-.004, .017, -.214), (-.020, .015, -.196), (-.022, .018, -.166), (-.013, .018, -.151)], .0023, LEATHER, 6, 4)
    back = [(-.054, .0150, .386, .438, 0), (-.0505, .0186, .382, .442, 0), (-.030, .0206, .379, .445, 0), (-.012, .0224, .366, .447, 0), (.006, .0224, .362, .448, 0), (.024, .0200, .372, .448, 0), (.042, .0138, .376, .451, 0), (.064, .0096, .364, .457, .001), (.084, .0070, .344, .464, .004)]
    bit(m, back, 'T', cap=(True, False))
    bit(m, [(.084, .0070, .344, .464, .004), (.088, .0060, .338, .466, .005), (.110, .0026, .320, .473, .012), (.119, .0004, .314, .476, .017)], BRIGHT, cap=(False, True), jag=.0016)
    m.box(0, -.0565, .388, .032, .006, .048, STEEL, .002)                               # the poll, hammered bright
    t = m.surface()
    for side, s in (('right', 1), ('left', -1)):
        stamp(m, t, side, (s * .3, .040 * s, .409), stroke([(-.020, .010), (-.008, -.008), (.004, .010), (.016, -.008)], .0034, 3, 3), BRIGHT, .0006)
        stamp(m, t, side, (s * .3, .040 * s, .409), stroke([(-.022, -.018), (.018, -.018)], .0026, 2, 3), BRIGHT, .0006)

@tool('strongaxe', 5900)
def _(m):
    H = Haft([(-.205, .0, .0150, .0170), (-.185, .0, .0158, .0178), (-.130, .0, .0140, .0165), (.0, .0, .0138, .0168), (.200, .0, .0140, .0178), (.380, .0, .0138, .0190), (.592, .0, .0138, .0200)])
    H.build(m, HICKORY)
    m.lathe([(.0001, -.262), (.0065, -.250), (.0125, -.232), (.0195, -.222), (.0215, -.212), (.0205, -.198), (.0175, -.190)], STEEL, 12)
    H.wrap(m, -.130, .080, 13, .0034, LEATHER); H.band(m, -.132, .012, .0050, IRON); H.band(m, .083, .012, .0050, IRON)
    for z in (.170, .182, .194): H.band(m, z, .009, .0036, CORD)
    both(lambda s: m.box(s * .0150, 0, .330, .0040, .020, .150, IRON, .0014))           # steel strips down the wood, riveted
    for z in (.350, .390, .430): both(lambda s: m.ball(s * .0176, 0, z, .0052, BRIGHT, 1, sx=.6))
    both(lambda s: bit(m, [(-.004, .0245, .474, .586, 0), (.018, .0240, .474, .586, 0), (.034, .0190, .478, .584, 0), (.052, .0125, .474, .588, .001), (.080, .0098, .452, .604, .003), (.108, .0076, .418, .628, .010)], 'T', cap=(False, False), back=s))
    both(lambda s: bit(m, [(.108, .0076, .418, .628, .010), (.112, .0064, .412, .632, .012), (.142, .0028, .380, .656, .030), (.156, .0004, .366, .668, .042)], BRIGHT, nz=12, cap=(False, True), back=s, jag=.0022))
    m.lathe([(.0205, .584), (.0225, .590), (.0190, .600), (.0110, .612), (.0060, .640), (.0001, .678)], STEEL, 12)
    m.torus(0, 0, .586, .0215, .0036, BRIGHT, 18, 6); m.torus(0, 0, .474, .0205, .0040, BRIGHT, 18, 6)
    t = m.surface()
    for side, s in (('right', 1), ('left', -1)):
        for b in (1, -1):
            o = (s * .3, 0, .530)
            stamp(m, t, side, o, stroke([(b * .034, .030), (b * .062, .022), (b * .080, .0), (b * .062, -.022), (b * .034, -.030)], .0042, 4, 3), BRIGHT, .0007, .012)
            stamp(m, t, side, o, stroke([(b * .036, .0), (b * .064, .0)], .0036, 2, 3), BRIGHT, .0007)
            stamp(m, t, side, o, [(b * .064 * 1 + a, c) for a, c in rounded([(-.007, 0), (0, -.007), (.007, 0), (0, .007)], 1)][::1], 'G#7dd3fc', .0011)

# ---------------------------------------------------------------- spear
@tool('spear', 4900)
def _(m):
    with m.at(rx=-pi / 2):                                                             # built upright, then laid forward
        H = Haft([(-.760, .004, .0125, .0125), (-.700, .003, .0148, .0148), (-.480, -.004, .0142, .0140), (-.200, .003, .0150, .0148), (.060, -.002, .0142, .0142), (.320, .004, .0138, .0140), (.560, .000, .0132, .0132), (.690, .000, .0120, .0120)], 4, 1.0)
        H.build(m, ASH, 12)
        for z, a in ((-.52, .4), (-.29, 2.6), (.30, 1.1), (.46, 4.2)):                  # where twigs were cut off
            c = H.at(z)
            m.ball(cos(a) * c[2] * .82, c[1] + sin(a) * c[3] * .82, z, .0085, '#8a5a2e~woody', 1, sz=1.5)
        H.wrap(m, -.105, .100, 9, .0034, LEATHER); H.band(m, -.107, .010, .0046, CORD); H.band(m, .102, .010, .0046, CORD)
        m.lathe([(.0001, -.842), (.0070, -.800), (.0130, -.768), (.0170, -.760), (.0170, -.700), (.0150, -.696)], STEEL, 12)
        m.lathe([(.0148, .560), (.0176, .564), (.0176, .572), (.0160, .578), (.0156, .640), (.0140, .690), (.0100, .716)], STEEL, 14, 0, 0, 0)
        both(lambda s: m.ball(s * .0150, 0, .605, .0046, BRIGHT, 1, sx=.6))
        for k in range(9): H.band(m, .500 + k * .0066, .0064, .0040 + .0006 * (k % 2), CORD, 12)
        rows = []                                                                      # a leaf-shaped blade with a ridge down the middle
        for z, w, d in ((.690, .0090, .0085), (.712, .0110, .0100), (.730, .0250, .0092), (.752, .0395, .0084), (.785, .0445, .0074), (.830, .0400, .0064), (.880, .0300, .0052), (.925, .0175, .0038), (.955, .0070, .0022), (.968, .0006, .0006)):
            rows.append([(w, 0, z), (w * .82, d * .20, z), (w * .30, d * .52, z), (0, d, z), (-w * .30, d * .52, z), (-w * .82, d * .20, z), (-w, 0, z), (-w * .82, -d * .20, z), (-w * .30, -d * .52, z), (0, -d, z), (w * .30, -d * .52, z), (w * .82, -d * .20, z)])
        solid(m, rows, BRIGHT)
        for a, l in ((.5, .16), (1.5, .13)):
            c = (cos(a) * .017, sin(a) * .017, .502)
            m.tube([c, (c[0] * 1.6, c[1] * 1.6, .488), (c[0] * 1.9, c[1] * 1.9, .470)], .0016, CORD, 5, 2)
            feather(m, V((c[0] * 1.9, c[1] * 1.9, .474)), V((cos(a) * .22, sin(a) * .22, -1)).normalized(), V((cos(a), sin(a), .2)).normalized(), l, .034, '#f1ece0' if a < 1 else '#8a4b2a')
        def cloth(u, v):
            a = 2.6 + (u - .5) * 1.1 * (1 - v * .3)
            r = .018 + v * .030 + sin(v * 9 + u * 3) * .006
            return (cos(a) * r, sin(a) * r, .512 - v * .150 - (.022 * abs(u - .5) if v > .99 else 0))
        m.grid(cloth, 5, 9, 'T~cloth', closed=False); m.grid(lambda u, v: cloth(1 - u, v), 5, 9, 'T~cloth', closed=False)

# ---------------------------------------------------------------- chainsaw
@tool('chainsaw', 7600)
def _(m):
    # motor housing
    ring = lambda y, w, zb, zt, x=0.0, k=.72: (y, [(x + w * a, mix(zb, zt, b)) for a, b in ((1, .14), (1, .60), (k, .94), (.35, 1), (-.35, 1), (-k, .94), (-1, .60), (-1, .14), (-.86, 0), (.86, 0))])
    m.loft([ring(.062, .050, -.092, .072), ring(.078, .060, -.100, .092), ring(.150, .064, -.102, .106), ring(.235, .064, -.102, .104), ring(.285, .058, -.100, .084), ring(.302, .048, -.094, .064)], 'T', soft=False)
    m.box(0, .182, -.112, .118, .245, .014, DARK, .004)
    with m.at(0, .168, .098, rx=.02):                                                  # air filter cover with ribs and its screw
        m.loft([(-.074, [(x * .82, z * .7) for x, z in ((.046, 0), (.044, .022), (.028, .034), (-.028, .034), (-.044, .022), (-.046, 0))]), (-.064, [(.046, 0), (.044, .024), (.028, .037), (-.028, .037), (-.044, .024), (-.046, 0)]), (.056, [(.046, 0), (.044, .024), (.028, .037), (-.028, .037), (-.044, .024), (-.046, 0)]), (.070, [(x * .82, z * .7) for x, z in ((.046, 0), (.044, .022), (.028, .034), (-.028, .034), (-.044, .022), (-.046, 0))])], '#1d2027', soft=False)
        m.sharp = True
        for k in range(5): m.box(0, -.044 + k * .020, .0355, .050, .007, .0035, '#30343e')
        m.sharp = False
        m.cyl(0, .044, .034, .0125, .010, STEEL, 14); m.box(0, .044, .0435, .018, .0030, .0020, BLACK)
    # starter side: round cover with slots and the pull handle
    with m.at(-.0640, .188, -.010, ry=-pi / 2):
        m.lathe([(.0760, -.004), (.0760, .010), (.0700, .018), (.0560, .021), (.0540, .0185), (.0240, .0185), (.0220, .023), (.0001, .024)], '#1d2027', 26)
        m.sharp = True
        for k in range(14):
            a = TAU * k / 14
            m.box(cos(a) * .0390, sin(a) * .0390, .0180, .024, .0056, .0022, BLACK, rz=a + .45)
        m.sharp = False
        for k in range(3):
            a = TAU * k / 3 + .5
            m.cyl(cos(a) * .0690, sin(a) * .0690, .012, .0055, .008, BRIGHT, 8)
    m.tube([(-.078, .150, .058), (-.090, .150, .060), (-.090, .206, .060), (-.078, .206, .058)], .0078, BLACK, 8, 3); m.cyl(-.076, .178, .058, .0045, .020, CORD, 8, axis='x')
    # clutch side: cover, bar nuts
    m.side([(.060, -.070), (.066, .020), (.110, .044), (.230, .044), (.292, .022), (.300, -.040), (.262, -.076), (.110, -.084)], .020, 'U', .0730, .005)
    for y in (.205, .246): m.cyl(.086, y, -.014, .0085, .010, BRIGHT, 6, axis='x'); m.cyl(.0915, y, -.014, .0042, .008, STEEL, 8, axis='x')
    m.sharp = True
    for k in range(4): m.box(.0835, .098 + k * .020, -.052, .0024, .0075, .042, BLACK, rx=.35)
    m.sharp = False
    m.side([(.292, -.070)] + [q for k in range(5) for q in ((.300, -.064 + k * .024), (.326, -.054 + k * .024), (.302, -.046 + k * .024))] + [(.292, .056)], .0050, STEEL, .038, .0008)   # bumper spikes
    # exhaust
    m.box(-.012, .312, -.066, .070, .030, .078, IRON, .006); m.sharp = True
    for k in range(4): m.box(-.012, .3275, -.052 + k * .013, .044, .0030, .0050, BLACK)
    m.sharp = False
    both(lambda s: m.cyl(-.012 + s * .028, .328, .000, .0050, .006, BRIGHT, 6, axis='y'))
    # caps for fuel and oil
    for y, c in ((.098, '#2b2f38'), (.268, '#7a2a1c')):
        with m.at(-.0620, y, -.074, ry=-pi / 2):
            m.lathe([(.0155, -.002), (.0165, .004), (.0155, .010), (.0001, .010)], c, 14); m.box(0, 0, .010, .024, .0050, .0045, c, .001)
    # handles: the hand holds the rear one on the origin
    loop = [(0, .088, .070), (0, .040, .078), (0, .006, .056), (0, -.006, .012), (0, -.018, -.046), (0, -.012, -.088), (0, .030, -.102), (0, .084, -.098)]
    m.tube(loop, [.016, .0170, .0175, .0170, .0170, .0160, .0140, .0140], 'R#1d2027', 12, 5)
    C = Model.curve(loop, 5)
    for k in range(11, 21):                                                            # rings of rubber where the fingers lie
        d = C[k + 1] - C[k - 1]
        with m.at(*C[k], rx=math.atan2(-d.y, d.z)): m.torus(0, 0, 0, .0168, .0016, BLACK, 10, 4)
    trigger(m, .032, .024, .030); m.box(0, -.004, .068, .012, .036, .012, 'S#e2502b', .003, rx=.35)
    m.box(0, .032, -.110, .064, .100, .0080, DARK, .003)
    m.tube([(.062, .196, -.060), (.082, .196, -.010), (.086, .200, .070), (.066, .208, .150), (.020, .212, .172), (-.040, .212, .170), (-.080, .206, .138), (-.092, .200, .060), (-.088, .196, -.050), (-.060, .196, -.094)], .0112, 'R#1d2027', 10, 4)
    m.skin([[(x * w, .246 + y, z) for x, y in ((-.066, .006), (-.030, .013), (.030, .013), (.066, .006), (.066, -.001), (.030, .006), (-.030, .006), (-.066, -.001))] for z, w, in ((.062, .80), (.066, .86), (.120, 1.0), (.172, 1.0), (.190, .92), (.194, .84))], '#1d2027', 1)
    # guide bar and chain
    n, bx = 14, .0480
    end = [(.770 + cos(a) * .0320, sin(a) * .0320 - .012) for a in [pi / 2 - pi * k / n for k in range(n + 1)]]
    m.side([(.250, .018), *end, (.250, -.042)], .0052, BRIGHT, bx, .0010)
    m.side([(.330, -.0015), (.700, -.0015), (.712, -.012), (.700, -.0225), (.330, -.0225), (.318, -.012)], .0062, 'T', bx, .0008)
    m.cyl(bx, .770, -.012, .0130, .0070, STEEL, 14, axis='x')
    for k in range(4):
        a = TAU * k / 4 + .4
        m.cyl(bx, .770 + cos(a) * .0085, -.012 + sin(a) * .0085, .0018, .0082, BLACK, 6, axis='x')
    m.sharp = True
    for k in range(3): m.cyl(bx, .300 + k * .013, -.012, .0034, .0060, BLACK, 8, axis='x')
    path = [(y, .0225) for y in [.262 + .0195 * k for k in range(27)]] + [(.770 + cos(a) * .0365, sin(a) * .0365 - .012) for a in [pi / 2 - pi * (k + .5) / 6 for k in range(6)]] + [(y, -.0465) for y in [.769 - .0195 * k for k in range(27)]]
    for i, (y, z) in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        t = math.atan2(b[1] - a[1], b[0] - a[0])
        with m.at(bx, y, z, rx=t):
            if i % 3 == 1:                                                             # a cutter: hooked plate that leans to one side
                s = 1 if i % 2 else -1
                m.side([(-.0100, -.0050), (-.0100, .0040), (-.0060, .0105), (.0060, .0118), (.0085, .0050), (.0100, .0020), (.0100, -.0050)], .0030, BRIGHT, s * .0032)
                m.box(s * .0012, -.001, .0098, .0072, .0120, .0018, BRIGHT)
            else:
                m.box(.0032 * (1 if i % 3 else -1), 0, -.0045, .0026, .0190, .0090, STEEL)
                m.box(-.0032 * (1 if i % 3 else -1), 0, -.0045, .0026, .0120, .0080, IRON)
    m.sharp = False
    t = m.surface()
    for k in range(3): stamp(m, t, 'right', (.3, .205 + k * .015, .020), [(-.006, -.013), (.002, -.013), (.008, .013), (.0, .013)], 'T', .0008)

# ---------------------------------------------------------------- revolver
@tool('revolver', 5000, 32)
def _(m):
    m.side([(-.030, .058), (.098, .058), (.104, .052), (.104, .046), (-.030, .046)], .0200, 'TM', 0, .0025)                       # top strap
    m.side([(-.036, -.006), (-.044, .024), (-.040, .050), (-.030, .058), (-.006, .058), (-.006, -.010)], .0220, 'TM', 0, .0030)    # recoil shield
    m.side([(-.030, -.016), (-.026, -.004), (.060, -.001), (.104, .004), (.104, -.004), (.076, -.014), (.004, -.022)], .0200, 'TM', 0, .0025)
    m.side([(.062, -.004), (.062, .056), (.100, .056), (.104, .050), (.104, -.002)], .0180, 'TM', 0, .0020)
    def drum(u, v):                                                                    # cylinder with six flutes
        y = mix(-.003, .058, v)
        k = max(0.0, cos(6 * TAU * u)) ** 2.2 * (0 if v < .28 else min(1, (v - .28) * 6))
        r = .0222 - .0052 * k - (.0014 if v < .02 or v > .98 else 0)
        return (r * cos(TAU * u), -r * sin(TAU * u), y)
    with m.at(0, 0, .0240, rx=-pi / 2):
        m.grid(drum, 48, 9, 'M#aeb5c0', cap=(True, True))
    m.sharp = True
    for k in range(6):
        a = TAU * (k + .5) / 6
        x, z = cos(a) * .0143, .0240 + sin(a) * .0143
        m.cyl(x, .0585, z, .0054, .0016, BLACK, 10, axis='y'); m.cyl(x, -.0034, z, .0062, .0016, 'M#c79a3a', 10, axis='y'); m.cyl(x, -.0044, z, .0022, .0012, 'M#8d6a24', 6, axis='y')
        m.box(sin(a) * .0222 * 0 + cos(a + .52) * .0218, .004, .0240 + sin(a + .52) * .0218 - .0020, .0040, .0070, .0040, BLACK)
    m.sharp = False
    m.lathe_y(0, .100, .0384, [(.0124, 0), (.0130, .006), (.0118, .016), (.0112, .170), (.0106, .176), (.0070, .176), (.0070, .150), (.0001, .150)], 'TM', 18)
    m.side([(.100, .046), (.104, .0565), (.262, .0540), (.270, .046)], .0090, 'TM', 0, .0014)                                       # rib with slots
    m.sharp = True
    for k in range(6): both(lambda s: m.box(s * .0044, .128 + k * .0225, .0475, .0016, .0140, .0034, BLACK))
    for k in range(20): m.box(0, .110 + k * .0074, .0553 - k * .00012, .0066, .0024, .0012, BLACK)
    m.sharp = False
    m.side([(.100, .030), (.100, .0140), (.110, .0100), (.226, .0130), (.246, .0220), (.250, .030)], .0125, 'TM', 0, .0030)         # shroud of the ejector rod
    m.lathe_y(0, .062, .0205, [(.0036, 0), (.0036, .060), (.0052, .062), (.0052, .074), (.0001, .076)], BRIGHT, 10)
    m.side([(.232, .0540), (.262, .0700), (.268, .0700), (.268, .0530)], .0036, DARK, 0, .0004); m.box(0, .2600, .0615, .0040, .0060, .0066, 'G#ff7a3d', .0004, rx=.50)
    both(lambda s: m.box(s * .0062, -.020, .0570, .0042, .0100, .0080, DARK, .0008))
    m.side([(-.030, .040), (-.042, .052), (-.050, .070), (-.062, .076), (-.060, .0815), (-.044, .0800), (-.032, .064), (-.018, .056), (-.014, .040)], .0076, STEEL, 0, .0012)   # hammer
    m.sharp = True
    for k in range(4): m.box(0, -.0600 + k * .0042, .0795 + (.0012 * k if k < 3 else .003), .0086, .0014, .0020, BLACK, rx=.12)
    m.sharp = False
    trigger(m, .046, -.012, .034)
    rows = []                                                                          # wooden grip panels round the steel frame
    for z, y, w, d in ((.004, -.020, .0125, .0170), (-.008, -.024, .0160, .0190), (-.028, -.032, .0172, .0172), (-.050, -.042, .0180, .0180), (-.074, -.052, .0186, .0205), (-.096, -.060, .0184, .0235), (-.110, -.064, .0165, .0225), (-.114, -.064, .0120, .0170)):
        rows.append([(math.copysign(abs(cos(a)) ** .75, cos(a)) * w, y + math.copysign(abs(sin(a)) ** .85, sin(a)) * d, z) for a in [TAU * k / 14 for k in range(14)]])
    m.skin(rows, 'U~woody', 1)
    both(lambda s: m.cyl(s * .0168, -.030, -.024, .0062, .0040, 'M#c79a3a', 14, axis='x'))
    both(lambda s: m.cyl(s * .0184, -.050, -.070, .0036, .0030, BRIGHT, 8, axis='x'))
    pins(m, [(-.012, .004), (.050, -.008), (.090, .010), (.088, .040)], .0225, .0024)
    m.side([(-.010, .030), (-.016, .042), (-.004, .046), (.004, .036)], .0050, BRIGHT, -.0125, .0010)                              # latch
    m.torus(0, -.070, -.120, .0075, .0018, BRIGHT, 12, 6, axis='x')
    t = m.surface()
    for side, e in (('right', 1), ('left', -1)):                                       # checkered panels
        for j in range(9):
            for i in range(4 if j % 2 else 3):
                y, z = -.0400 - j * .0043 + (i - (1.5 if j % 2 else 1)) * .0070, -.0430 - j * .0062
                hit = t.ray_cast(V((e * .3, y, z)), V((-e, 0, 0)))[0]
                if hit and abs(hit.x) > .0125 and (y + .050) ** 2 + (z + .070) ** 2 > .0064 ** 2: stamp(m, t, side, (e * .3, y, z), [(-.0030, 0), (0, -.0030), (.0030, 0), (0, .0030)], '#3b2010~plain', .0005)

# ---------------------------------------------------------------- hammer
@tool('hammer', 4400)
def _(m):
    H = Haft([(-.130, .004, .0150, .0190), (-.112, .004, .0158, .0200), (-.060, -.002, .0142, .0168), (.000, .000, .0146, .0176), (.060, .000, .0134, .0162), (.105, .000, .0112, .0142), (.160, .000, .0096, .0128), (.262, .000, .0098, .0132)])
    H.build(m, ASH)
    H.wrap(m, -.122, .092, 1, .0022, 'T~cloth', 16, 26, 0)
    m.sharp = True
    for k in range(11): H.band(m, -.100 + k * .0165, .0052, .0036, '#14161b~cloth', 14)
    m.sharp = False
    H.band(m, .094, .010, .0036, STEEL)
    m.side([(-.016, .206), (-.018, .224), (-.014, .262), (.014, .262), (.020, .224), (.018, .206)], .0300, STEEL, 0, .0040)
    m.lathe_y(0, .010, .238, [(.0130, 0), (.0135, .010), (.0110, .022), (.0112, .034), (.0165, .044), (.0172, .050), (.0172, .062), (.0158, .066), (.0001, .067)], BRIGHT, 18)
    m.sharp = True
    for i in range(3):
        for j in range(3): m.box((i - 1) * .0070, .0775, .2340 + (j - 1) * .0070, .0046, .0012, .0046, STEEL)
    m.sharp = False
    def claw(s):                                                                       # two curved prongs for pulling nails
        P = [(-.010, .240, .0125, .0110), (-.034, .243, .0120, .0095), (-.060, .236, .0100, .0072), (-.084, .218, .0080, .0048), (-.100, .194, .0062, .0026), (-.106, .180, .0050, .0008)]
        C = Model.curve([V(p) for p in P], 3)
        rows = []
        for i, c in enumerate(C):
            y, z, w, h = c
            q = C[min(len(C) - 1, i + 1)] - C[max(0, i - 1)]
            n = V((-q[1], q[0])).normalized()
            gap = min(.0050, max(0, (-.024 - y) * .16)); x0 = s * gap; x1 = s * (gap + w)
            rows.append([(x0, y + n.x * h, z + n.y * h), (x1 * .92, y + n.x * h, z + n.y * h), (x1, y, z), (x1 * .92, y - n.x * h, z - n.y * h), (x0, y - n.x * h, z - n.y * h)][::s])
        solid(m, rows, STEEL)
    both(claw)
    m.box(0, 0, .2618, .0030, .020, .0045, BRIGHT, .0006)
    t = m.surface()
    for side, s in (('right', 1), ('left', -1)): stamp(m, t, side, (s * .3, 0, .234), stroke([(-.010, .010), (.0, -.010), (.010, .010)], .0030, 2, 3), BRIGHT, .0005)

# ---------------------------------------------------------------- torch
@tool('torch', 4600, 40)
def _(m):
    H = Haft([(-.300, .006, .0115, .0115), (-.285, .005, .0150, .0150), (-.140, -.004, .0148, .0142), (.000, .003, .0158, .0154), (.150, -.002, .0166, .0168), (.300, .002, .0190, .0190)], 4, 1.0)
    H.build(m, '#6b4426~woody', 11)
    for z, a in ((-.19, .8), (.12, 3.6), (.19, 1.9)):
        c = H.at(z)
        m.ball(cos(a) * c[2] * .85, c[1] + sin(a) * c[3] * .85, z, .0095, '#4b2e18~woody', 1, sz=1.4)
    H.wrap(m, -.085, .075, 6, .0034, LEATHER); H.band(m, .077, .009, .0046, CORD)
    H.band(m, .222, .014, .0060, IRON)
    def rag(u, v):                                                                     # rags soaked in pitch, wound round the head
        z = mix(.236, .396, v)
        r = (.026 + .026 * sin(pi * min(1, v * 1.15 + .10)) ** .8) * (1 + .085 * ((v * 5.5 + u) % 1)) + .0030 * noise.noise(V((cos(TAU * u) * 3, sin(TAU * u) * 3, v * 9)))
        return (r * cos(TAU * u), r * sin(TAU * u), z)
    m.grid(rag, 16, 22, lambda i, j: 'R#6f5a3c~cloth' if j < 5 else 'R#3c2e20~cloth' if j < 9 else 'R#17120e~cloth', cap=(True, True))
    for k in range(5):                                                                 # an iron basket holds them
        a = TAU * k / 5 + .3
        c, s = cos(a), sin(a)
        m.tube([(c * .021, s * .021, .222), (c * .050, s * .050, .262), (c * .064, s * .064, .322), (c * .062, s * .062, .372), (c * .070, s * .070, .398)], [.0042, .0040, .0038, .0036, .0020], IRON, 6, 3)
    m.torus(0, 0, .330, .0640, .0036, IRON, 20, 5)
    knot(m, (.020, .012, .214), .0026, CORD)
    def tongue(x, y, r, h, lean, turn, mat, z=.345, n=9):
        def f(u, v):
            k = max(1e-4, (sin(pi * min(1, v * .80 + .20)) ** .8) * (1 - v) ** .62 * 1.55)
            a = TAU * u + turn + v * 2.1
            b = v * v * lean
            return (x * (1 - v * .55) + cos(a) * r * k + cos(turn) * b, y * (1 - v * .55) + sin(a) * r * k + sin(turn) * b, z + h * v)
        m.grid(f, n, 8, mat, cap=(True, True))
    fire = lambda i, j: 'G#fff0a8' if j < 1 + i % 2 else 'G#ffc23d' if j < 3 + (i // 2) % 2 else 'GT'    # bright at the wick, its own colour towards the tips
    tongue(0, 0, .030, .285, .020, .4, fire)
    for k in range(5):
        a = TAU * k / 5 + .9
        tongue(cos(a) * .034, sin(a) * .034, .026, .200 + .055 * (k % 2) + .022 * (k == 2), -.022, a, fire, .335 + .006 * (k % 3), 8)

# ---------------------------------------------------------------- the bow and the rod of the wardrobe, for games that need no wardrobe
tool('bow', 2860)(FN['w_held12'])
tool('rod', 3000)(FN['w_held14'])
