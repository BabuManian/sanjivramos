"""Pick-ups, tools and gadgets (pack 'items'), made by hand. The games rely on their size, their origin and on what T, U and GT colour:
pick-ups turn around their own middle, the flashlight, the rocket and the bat point to +Y, the lantern, the mine, the flag and the trophy stand on the ground."""
from lib import model, Model, TAU
from mathutils import Vector as V, noise
from props_cars import both
from props_people import star, heart
from props_wear import ribbon, puff
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
STEEL, DARK, IRON, CHROME = 'M#aeb5c0', 'M#2b2f38', 'M#4a505c', 'C#e6eaf0'
BRASS, BLACK, RUBBER = 'M#c79a3a', '#14161b~plain', '#1b1d22~cloth'
SIDES = {'front': ((-1, 0, 0), (0, 0, 1)), 'back': ((1, 0, 0), (0, 0, 1)), 'right': ((0, 1, 0), (0, 0, 1)), 'left': ((0, -1, 0), (0, 0, 1)), 'top': ((1, 0, 0), (0, 1, 0))}


def gear(name, tris=1500, angle=35, ground=False):
    return model('items', name, angle=angle, ground=ground, max_tris=tris, exact=True)

# ---------------------------------------------------------------- shapes
def rounded(p, n=2, k=.25):
    """an outline with its corners cut n times"""
    for _ in range(n):
        q = []
        for a, b in zip(p, p[1:] + p[:1]):
            q += [(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k), (b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k)]
        p = q
    return p

def spikes(n, r1, r2, z=0, turn=pi / 2):
    return [(cos(turn + k * pi / n) * (r2 if k % 2 else r1), z + sin(turn + k * pi / n) * (r2 if k % 2 else r1)) for k in range(2 * n)]

def pillow(m, pts, rows, mat, c=(0, 0), y=0):
    """a cushion in the XZ plane, front and back alike: pts = outline, counter-clockwise in x and z; rows = (size, half thickness) from the rim to the middle"""
    J, n = [(k, -h) for k, h in reversed(rows)] + [(k, h) for k, h in (rows if rows[0][1] else rows[1:])], len(pts)
    def f(u, v):
        (k, h), a = J[round(v * (len(J) - 1))], pts[round(u * n) % n]
        return (c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k, h)
    with m.at(0, y, 0, rx=pi / 2):
        m.grid(f, n, len(J) - 1, mat)

def sphere(m, x, y, z, r, mat, nu=24, nv=12, sz=1.0):
    m.grid(lambda u, v: (x + r * cos(TAU * u) * sin(pi * v), y + r * sin(TAU * u) * sin(pi * v), z - r * sz * cos(pi * v)), nu, nv, mat)

def facet(m, pts, mat, out, light=0.0):
    """one flat face that looks towards out"""
    a, b, c = (V(p) for p in pts[:3])
    m.light = light
    m.raw(pts if (b - a).cross(c - a).dot(V(out)) > 0 else pts[::-1], [tuple(range(len(pts)))], mat)
    m.light = 0.0

def stroke(pts, w, steps=5, cap=5):
    """the outline of a pen stroke through the points, with round ends: letters, bolts, cracks"""
    C = [V((p.x, p.y)) for p in Model.curve([(a, b, 0) for a, b in pts], steps)]
    L, R = [], []
    for i, p in enumerate(C):
        d = (C[min(len(C) - 1, i + 1)] - C[max(0, i - 1)]).normalized()
        n = V((-d.y, d.x)) * w / 2
        L.append(p + n); R.append(p - n)
    def end(c, a, s):
        q = math.atan2((a - c).y, (a - c).x)
        return [c + V((cos(q + pi * k / cap), sin(q + pi * k / cap))) * w / 2 for k in range(1, cap)]
    return [tuple(p) for p in R + end(C[-1], R[-1], 1) + L[::-1] + end(C[0], L[0], -1)]

def stamp(m, tree, side, o, pts, mat, lift=.004, fine=0.0, s=1.0, z=0.0):
    """a flat mark on a side of what is built so far; its points run to the right and up as seen from that side"""
    m.decal(tree, o, *SIDES[side], [(a * s, b * s + z) for a, b in pts], mat, lift, fine)

def plus(r, w):
    return [(-w, -r), (w, -r), (w, -w), (r, -w), (r, w), (w, w), (w, r), (-w, r), (-w, w), (-r, w), (-r, -w), (-w, -w)]

BOLT = [(.10, 1.0), (-.52, -.12), (-.06, -.12), (-.22, -1.0), (.54, .22), (.06, .22), (.42, 1.0)]

def knurl(m, r, y0, y1, mat, n=24, rows=5, d=.0022):
    """a gripped handle around the Y axis"""
    def f(u, v):
        i, j = round(u * n), round(v * rows)
        k = r + (d if (i + j) % 2 else -d)
        return (k * cos(TAU * u), k * sin(TAU * u), mix(y0, y1, v))
    with m.at(rx=-pi / 2):
        m.grid(f, n, rows, mat)

# ---------------------------------------------------------------- pick-ups
@gear('coin', 1000, 30)
def _(m):
    n = 36
    P = [(0, -.034), (.194, -.034), (.202, -.050), (.236, -.054), (.250, -.046), (0, -.036), (0, .036), (.250, .046), (.236, .054), (.202, .050), (.194, .034), (0, .034)]
    def f(u, v):
        j = round(v * 11)
        r, y = P[j]
        if j in (5, 6):
            r = .260 if round(u * n) % 2 else .2495          # milled edge
        return (r * cos(TAU * u), r * sin(TAU * u), y)
    with m.at(rx=pi / 2):
        m.grid(f, n, 11, 'TM')
    S = spikes(5, .142, .060)
    for s in (-1, 1):
        o = (0, s, 0)
        for k in range(10):
            a, b = S[k], S[(k + 1) % 10]
            facet(m, [(0, s * .056, 0), (a[0], s * .036, a[1]), (b[0], s * .036, b[1])], 'GT' if k % 2 else 'TM', o, .30 if k % 2 == 0 else 0)
        for k in range(15):
            a = TAU * (k + .5) / 15
            x, z = cos(a) * .170, sin(a) * .170
            q = [(x + cos(a + b) * .0085, s * .0335, z + sin(a + b) * .0085) for b in (0, pi / 2, pi, -pi / 2)]
            for i in range(4):
                facet(m, [(x, s * .043, z), q[i], q[(i + 1) % 4]], 'TM', o, .25)

@gear('gem', 260, 4)
def _(m):
    n = 8
    P = lambda r, z, k: (r * cos(TAU * k / n), r * sin(TAU * k / n), z)
    hi, lo = .068, .046
    for k in range(n):
        T0, T1, S0, S1 = P(.150, .212, k), P(.150, .212, k + 1), P(.212, .156, k - .5), P(.212, .156, k + .5)
        G0, Gm, G1 = P(.260, hi, k), P(.260, hi, k + .5), P(.260, hi, k + 1)
        g0, gm, g1 = P(.260, lo, k), P(.260, lo, k + .5), P(.260, lo, k + 1)
        M0, M1, C = P(.118, -.132, k - .5), P(.118, -.132, k + .5), (0, 0, -.300)
        mid = V(P(1, .4, k + .5))
        odd = k % 2
        facet(m, [(0, 0, .212), T0, T1], 'TS', (0, 0, 1), .30 if odd else .12)
        facet(m, [T0, T1, S1], 'GT' if odd else 'TS', mid, .42)
        facet(m, [T0, S0, G0], 'TS', mid, .06 if odd else .34); facet(m, [T0, S1, G0], 'TS', mid, -.10 if odd else .16)
        facet(m, [S1, G0, Gm], 'TS', mid, .22); facet(m, [S1, Gm, G1], 'TS', mid, -.16)
        for a, b, c, d in ((G0, Gm, gm, g0), (Gm, G1, g1, gm)):
            facet(m, [a, b, c, d], 'TS', mid, .38)
        low = V(P(1, -.4, k + .5))
        facet(m, [g0, gm, M1], 'TS', low, .20 if odd else -.22); facet(m, [gm, g1, M1], 'TS', low, -.26 if odd else .12)
        facet(m, [g0, M0, C], 'TS', V(P(1, -.4, k)), .28 if odd else -.10); facet(m, [g0, M1, C], 'TS', V(P(1, -.4, k)), -.30 if odd else .02)

@gear('star', 1400, 60)
def _(m):
    p = [(x, z) for x, z in rounded(spikes(5, .352, .180), 2, .24)]
    pillow(m, p, [(1, 0), (.992, .026), (.93, .050), (.74, .071), (.42, .086), (0, .092)], 'TS')
    t = m.surface()
    for side in ('front', 'back'):
        stamp(m, t, side, (0, 0, 0), rounded(spikes(5, .198, .096), 3, .22), 'GT', .004, .05)

@gear('heart', 1300, 70)
def _(m):
    def f(u, v):                                                             # the classic heart (x2 + 9/4 y2 + z2 - 1)3 = x2 z3 + 9/80 y2 z3, met by rays from the middle
        x, y, z = cos(TAU * u) * sin(pi * v), cos(pi * v), sin(TAU * u) * sin(pi * v)
        a, b = 0.0, 1.6
        for _ in range(22):
            r = (a + b) / 2
            X, Y, Z = (x * r) ** 2, (y * r) ** 2, z * r
            if (X + 2.25 * Y + Z * Z - 1) ** 3 - X * Z ** 3 - .1125 * Y * Z ** 3 > 0: b = r
            else: a = r
        return (x * r * .2545, y * r * .150, z * r * .2360 - .036)
    m.grid(f, 40, 16, 'TS')

@gear('power', 1750, 38)
def _(m):
    sphere(m, 0, 0, 0, .150, 'GT', 18, 9)
    band = lambda r, w, t: [(-w, r - t), (-w * .55, r - t * 1.25), (w * .55, r - t * 1.25), (w, r - t), (w, r + t * .6), (w * .55, r + t), (-w * .55, r + t), (-w, r + t * .6)]
    m.revolve_x(band(.360, .032, .018), 'TM', 32)
    with m.at(rz=pi / 2):
        m.revolve_x(band(.300, .026, .015), 'TM', 28)
    with m.at(ry=pi / 2, rz=.5):
        m.revolve_x(band(.244, .020, .012), 'TM', 24)
    for s in (-1, 1):                                                        # pivots and little lamps
        m.cyl(0, 0, s * .330, .017, .05, STEEL, 7) if s < 0 else m.cyl(0, 0, .292, .017, .05, STEEL, 7)
        for k in range(4):
            a = pi / 4 + k * pi / 2
            with m.at(0, cos(a) * .377, sin(a) * .377, rx=a - pi / 2):
                m.sharp = True; m.box(0, 0, -.006, .034, .034, .010, 'GT') if s > 0 else None; m.sharp = False

@gear('gift', 2000, 40)
def _(m):
    m.box(0, 0, -.25, .47, .47, .37, 'T', .012, 2)
    m.box(0, 0, .112, .535, .535, .012, 'T', .004); m.box(0, 0, .120, .54, .54, .108, 'T', .014, 2)
    m.light = -.35; m.box(0, 0, .104, .50, .50, .012, 'T', .002); m.light = 0
    t = m.surface()                                                          # printed paper: lighter dots, a folded seam
    m.light = .30
    for i, side in enumerate(('front', 'right', 'back', 'left')):
        o = {'front': (0, .3, 0), 'back': (0, -.3, 0), 'right': (.3, 0, 0), 'left': (-.3, 0, 0)}[side]
        for a, b, r in ((-.155, -.02, .026), (-.10, -.12, .020), (-.17, -.19, .022), (.11, -.05, .020), (.17, -.14, .026), (.10, -.20, .018), (.18, .02, .016)):
            stamp(m, t, side, o, [(a + r * cos(TAU * k / 9), b + r * sin(TAU * k / 9)) for k in range(9)], 'T', .0015)
        for a in (-.19, -.12, .12, .19):
            stamp(m, t, side, o, [(a + .014 * cos(TAU * k / 7), .172 + .014 * sin(TAU * k / 7)) for k in range(7)], 'T', .0015)
    m.light = 0
    for a, w, z0, z1 in ((.4735, .074, -.248, .110), (.5440, .078, .118, .226)):       # ribbon with a hem on both sides
        for rz in (0, pi / 2):
            with m.at(rz=rz):
                m.box(0, 0, z0 - .003, w, a + .012, z1 - z0 + .008, 'U~cloth', .004)
                m.light = -.22; both(lambda s: m.box(s * w * .40, 0, z0 - .004, .006, a + .015, z1 - z0 + .010, 'U~cloth')); m.light = 0
    top = .232
    m.light = .55                                                            # the light that falls through thin ribbon
    loop = [(0, 0, .004), (.070, 0, .062), (.135, 0, .104), (.176, 0, .084), (.160, 0, .034), (.080, 0, .006), (0, 0, .004)]
    for k in range(6):
        with m.at(0, 0, top, rz=k * TAU / 6 + .35, s=1.05):
            ribbon(m, loop, [.03, .062, .078, .080, .076, .055, .03], (0, 1, 0), 'U~cloth', 2)
    for k in range(4):
        with m.at(0, 0, top + .03, rz=k * TAU / 4 + .1, ry=-.55, s=.80):
            ribbon(m, loop, [.03, .06, .074, .074, .07, .05, .03], (0, 1, 0), 'U~cloth', 2)
    for a in (.9, 2.7, 4.6):
        with m.at(0, 0, top, rz=a):
            ribbon(m, [(.02, 0, .012), (.11, .012, .030), (.19, -.008, .010), (.25, .006, .008)], [.03, .055, .060, .062], (0, 1, 0), 'U~cloth', 3)
    puff(m, 0, 0, top + .062, .034, 'U~cloth', .12, 9, 5, 4); m.light = 0

@gear('trophy', 3900, 34, True)
def _(m):
    m.box(0, 0, 0, .60, .60, .055, '#1c2430~plain', .010, 2); m.box(0, 0, .055, .52, .52, .115, '#1f2937~plain', .012, 2, .94); m.box(0, 0, .168, .46, .46, .024, '#1c2430~plain', .008)
    for rz in (0, pi):
        with m.at(rz=rz):
            m.box(0, .2475, .078, .26, .012, .070, 'TM', .003, rx=.07); both(lambda s: m.studs([(s * .115, .2560, .114)], .006, STEEL, 'y', 1))
            m.light = -.5; [m.box(0, .2545, .096 + k * .016, .16 - .05 * k, .003, .005, 'TM', rx=.07) for k in (0, 1)]; m.light = 0
    m.lathe([(.185, .19), (.188, .206), (.165, .222), (.120, .236), (.072, .268), (.052, .310), (.050, .345), (.078, .362), (.086, .384), (.078, .406), (.050, .422), (.048, .450), (.062, .488), (.060, .492), (.0001, .492)], 'TM', 20)
    n = 40
    R = [(.050, .486), (.112, .510), (.182, .560), (.236, .626), (.268, .700), (.284, .780), (.292, .800), (.292, .812), (.284, .822), (.296, .920), (.314, 1.020), (.334, 1.070), (.350, 1.086), (.350, 1.100), (.330, 1.100), (.300, 1.030), (.276, .90), (.240, .720), (.0001, .640)]
    def f(u, v):
        j = round(v * (len(R) - 1))
        r, z = R[j]
        if 1 <= j <= 4:
            r *= 1 + .050 * (1 if round(u * n) % 4 in (1, 2) else -.35) * (1 if j < 4 else .6)      # fluted bowl
        return (r * cos(TAU * u), r * sin(TAU * u), z)
    m.grid(f, n, len(R) - 1, 'TM')
    for s in (-1, 1):
        m.tube([(s * .262, 0, .670), (s * .330, 0, .640), (s * .430, 0, .690), (s * .505, 0, .800), (s * .520, 0, .920), (s * .468, 0, 1.010), (s * .392, 0, 1.020), (s * .318, 0, .985)], [.020, .024, .028, .030, .030, .027, .022, .018], 'TM', 8, 3)
        m.tube([(s * .430, 0, .690), (s * .478, 0, .640), (s * .468, 0, .592), (s * .428, 0, .598), (s * .430, 0, .628)], [.018, .017, .015, .013, .010], 'TM', 6, 3)
        puff(m, s * .528, 0, .880, .024, 'TM', 0, 8, 5)
    t = m.surface()
    for side, y in (('front', .5), ('back', -.5)):
        stamp(m, t, side, (0, y, .925), star(0, 0, .098, .45), 'G#fff3c4', .010, .05)
        for s in (-1, 1):                                                    # laurel
            for k in range(6):
                a = -1.35 + k * .42
                x, z = s * cos(a) * .150, .925 + sin(a) * .134
                d = V((-s * sin(a), cos(a))) + V((s * cos(a), sin(a))) * .55
                d.normalize(); q = V((-d.y, d.x)) * .015
                L = [(x - d.x * .030, z - d.y * .030), (x + q.x, z + q.y), (x + d.x * .034, z + d.y * .034), (x - q.x, z - q.y)]
                flip = -1 if side == 'front' else 1
                L = [(flip * a_, b_ - .925) for a_, b_ in L]
                m.light = .32; stamp(m, t, side, (0, y, .925), L if sum(L[i][0] * L[(i + 1) % 4][1] - L[(i + 1) % 4][0] * L[i][1] for i in range(4)) > 0 else L[::-1], 'TM', .007); m.light = 0

@gear('balloon', 900, 60)
def _(m):
    P = [(.022, -.385), (.034, -.374), (.075, -.340), (.136, -.268), (.205, -.165), (.262, -.045), (.298, .075), (.306, .150), (.288, .235), (.240, .308), (.165, .357), (.085, .376), (.0001, .380)]
    m.lathe(P, 'TS', 26)
    m.light = -.12; m.torus(0, 0, -.388, .024, .012, 'TS', 10, 5)
    n = 16
    m.grid(lambda u, v: ((.016 + .048 * v ** .8 + (.007 * v if round(u * n) % 2 else -.004 * v)) * cos(TAU * u), (.016 + .048 * v ** .8 + (.007 * v if round(u * n) % 2 else -.004 * v)) * sin(TAU * u), -.392 - .055 * v + (.010 * v if round(u * n) % 2 else 0)), n, 3, 'TS', cap=(False, True))
    m.light = 0

@gear('itembox', 2850, 32)
def _(m):
    m.box(0, 0, -.465, .93, .93, .93, 'T', .05); t = m.surface()
    e = .465
    for a in range(3):                                                       # a polished frame round every side
        with m.at(rx=pi / 2 if a == 1 else 0, ry=pi / 2 if a == 2 else 0):
            for x in (-e, e):
                for y in (-e, e):
                    m.box(x * .966, y * .966, -.40, .100, .100, .80, 'TS', .026)
    for x in (-e, e):
        for y in (-e, e):
            for z in (-e, e):
                m.box(x * .958, y * .958, z * .958 - .070, .140, .140, .140, 'M#dfe4ec', .030)
                for s, ax in ((x, 'x'), (y, 'y'), (z, 'z')):
                    m.studs([(x * .958 + (x / e * .070 if ax == 'x' else 0), y * .958 + (y / e * .070 if ax == 'y' else 0), z * .958 + (z / e * .070 if ax == 'z' else 0))], .022, 'M#8b929e', ax, 1 if s > 0 else -1, .010, 5)
    hook = stroke([(-.150, .118), (-.128, .216), (0, .262), (.128, .214), (.146, .112), (.072, .030), (.006, -.030), (0, -.092)], .092, 2, 4)
    dot = [(.060 * cos(TAU * k / 12), -.212 + .060 * sin(TAU * k / 12)) for k in range(12)]
    for r, side in enumerate(('front', 'left', 'back', 'right')):
        m.light = -.45; [stamp(m, t, side, ((0, .6, 0), (-.6, 0, 0), (0, -.6, 0), (.6, 0, 0))[r], [(a * 1.10, b * 1.05) for a, b in p], 'T', .003) for p in (hook, dot)]; m.light = 0
        with m.at(rz=r * TAU / 4):
            for p in (hook, dot):
                m.prism([(-a * .90, b * .90 if p is dot else b * .965 + .002) for a, b in p], .044, 'G#fff7d6', 0, .470, -.021 if p is dot else 0)

@gear('ball_orb', 2750, 50)
def _(m):
    sphere(m, 0, 0, 0, .492, 'TS', 28, 16)
    t = m.surface()
    with m.at(ry=-pi / 2):
        for s in (-1, 1):
            m.revolve_x([(s * .052, .482), (s * .066, .505), (s * .092, .506), (s * .104, .476)], 'M#dfe4ec', 32)
        m.revolve_x([(-.052, .480), (-.040, .520), (.040, .520), (.052, .480)], 'GT', 32)
    for k in range(6):
        a = k * TAU / 6
        for s in (-1, 1):
            m.light = -.45; m.strip(t, [(cos(a) * .5 * cos(e), sin(a) * .5 * cos(e), s * .5 * sin(e)) for e in (.24, .55, .86, 1.16)], .012, 'T', .002, 2); m.light = 0
    for s in (-1, 1):
        with m.at(rx=0 if s > 0 else pi):
            m.lathe([(.205, .452), (.198, .470), (.150, .486), (.142, .476), (.0001, .476)], 'M#dfe4ec', 20); m.lathe([(.100, .474), (.092, .496), (.0001, .502)], 'GT', 14)
            m.studs([(cos(a) * .172, sin(a) * .172, .481) for a in (TAU * k / 6 for k in range(6))], .012, 'M#8b929e', 'z', 1)

# ---------------------------------------------------------------- track hazards
@gear('slime', 2150, 60, True)
def _(m):
    spots = [(0, 0, .50, .17), (.36, .22, .24, .12), (-.34, .28, .26, .13), (-.30, -.32, .24, .11), (.30, -.34, .25, .13), (.52, -.04, .14, .08), (-.54, .02, .13, .08), (.05, .52, .12, .08), (-.02, -.54, .11, .07)]
    def body(k):
        for x, y, r, h in spots:
            k.ball(x, y, 0, r, 'T', 2, sz=h / r)
        for a, r0, r1, w in ((.55, .3, .50, .10), (2.45, .3, .50, .11), (3.95, .3, .48, .10), (5.45, .3, .50, .10)):
            k.tube([(cos(a) * r0, sin(a) * r0, .02), (cos(a) * r1, sin(a) * r1, .015)], [w, w * .7], 'T', 8, 3)
        k.box(0, 0, -.30, 1.6, 1.6, .30, 'T', .001)
    m.cut(lambda k: k.fuse(body, 'TS', .028, 5, 1100), lambda k: k.box(0, 0, -.60, 2, 2, .606, 'TS', .0005))
    for x, y, z, r in ((.10, .06, .165, .075), (-.18, .14, .130, .046), (.22, -.12, .130, .040), (-.10, -.22, .125, .055), (.38, .24, .100, .034), (-.36, .30, .110, .036), (.02, .26, .115, .026), (-.33, -.30, .095, .030)):
        sphere(m, x, y, z, r, 'TS', 10, 6)
    for x, y, z, r in ((.115, .080, .222, .026), (-.10, -.235, .170, .018), (.30, -.33, .125, .020), (-.02, .02, .168, .016)):
        sphere(m, x, y, z, r, 'GT', 8, 5)

@gear('bomb', 1950, 45)
def _(m):
    sphere(m, 0, 0, 0, .420, 'S#1b1d26', 28, 15)
    t = m.surface()
    m.strip(t, [(.42 * cos(a), .42 * sin(a), .0) for a in (TAU * k / 24 for k in range(24))], .020, 'S#2b2f3c', .004, 1, closed=True)
    m.lathe([(.158, .372), (.160, .392), (.142, .402), (.142, .424), (.150, .432), (.150, .462), (.136, .474), (.070, .474), (.062, .462), (.0001, .458)], 'M#5b6270', 18)
    m.studs([(.108 * cos(a), .108 * sin(a), .474) for a in (TAU * k / 6 for k in range(6))], .012, 'M#8b929e', 'z', 1)
    rope = Model.curve([(0, 0, .44), (.010, 0, .505), (.045, .010, .560), (.092, .012, .600), (.120, .004, .640)], 6)
    m.tube(rope, [.027 if i % 2 else .022 for i in range(len(rope))], '#d9c08a~cloth', 7, 1, soft=False)
    m.tube([rope[-1], rope[-1] + V((.012, 0, .022))], [.022, .017], '#3a2c1e~plain', 7, 1, soft=False)
    x, y, z = rope[-1] + V((.014, 0, .028))
    sphere(m, x, y, z, .034, 'G#fff3c4', 8, 5)
    for k in range(11):                                                      # sparks
        h = 1 - 2 * (k + .5) / 11
        a, q = k * 2.4, sqrt(1 - h * h)
        d, L = V((q * cos(a), q * sin(a), h * .9 + .15)).normalized(), .078 if k % 2 else .058
        s = d.orthogonal().normalized() * .012; w = d.cross(s)
        o = V((x, y, z)) + d * .022
        m.raw([o + s, o - s * .5 + w * .87, o - s * .5 - w * .87, o + d * L], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], 'G#ffb03a')

@gear('mine', 2450, 32, True)
def _(m):
    n = 32
    P = [(.262, 0), (.280, .012), (.280, .040), (.268, .050), (.268, .058), (.236, .072), (.196, .082), (.190, .092), (.150, .100), (.0001, .102)]
    m.lathe(P, 'M#343947', n)
    for k in range(8):
        with m.at(rz=(k + .5) * TAU / 8):
            m.box(.216, 0, .060, .070, .026, .022, 'M#272b36', .005, ry=.42); m.box(.279, 0, .010, .012, .070, .032, 'M#232732', .003)
    for k in range(4):
        with m.at(rz=k * TAU / 4):
            m.box(.226, 0, .058, .074, .062, .024, 'T', .006, ry=.42); m.light = -.6; m.box(.232, 0, .0765, .040, .010, .006, 'T', .001, ry=.42); m.light = 0
            m.studs([(.166, 0, .0965)], .012, 'M#aab1bd', 'z', 1)
    m.lathe([(.118, .098), (.118, .108), (.104, .116), (.088, .116), (.084, .110), (.0001, .110)], 'M#aab1bd', 20)
    m.lathe([(.074, .108), (.074, .126), (.056, .142), (.024, .149), (.0001, .150)], 'GT', 16)
    for k in range(3):                                                       # feelers
        a = k * TAU / 3 + .5
        m.tube([(cos(a) * .100, sin(a) * .100, .108), (cos(a) * .112, sin(a) * .112, .130), (cos(a) * .136, sin(a) * .136, .146)], [.007, .006, .005], 'M#aab1bd', 6, 2); sphere(m, cos(a) * .138, sin(a) * .138, .143, .0085, 'S#e5484d', 7, 4)

@gear('rocket', 3400, 34)
def _(m):
    m.lathe_y(0, 0, 0, [(.105, -.310), (.148, -.292), (.166, -.240), (.172, -.140), (.172, .150), (.166, .230), (.158, .250)], 'TS', 24)
    m.lathe_y(0, 0, 0, [(.160, .246), (.160, .262), (.150, .300), (.124, .390), (.086, .480), (.044, .556), (.018, .590), (.0001, .596)], 'S#f8fafc', 24)
    m.lathe_y(0, 0, 0, [(.020, .586), (.022, .600), (.013, .612), (.010, .628), (.0001, .632)], STEEL, 10)
    for y, w in ((-.225, .018), (.168, .030)):
        r = .1735 if y > 0 else .1705
        m.lathe_y(0, y, 0, [(r - .012, -w / 2), (r + .004, -w / 2 + .002), (r + .004, w / 2 - .002), (r - .012, w / 2)], 'S#f8fafc', 24)
    m.lathe_y(0, 0, 0, [(.098, -.300), (.100, -.316), (.092, -.330), (.098, -.350), (.122, -.396), (.130, -.410), (.118, -.410), (.090, -.360), (.0001, -.340)], 'M#3a404c', 20)
    for k in range(3):
        with m.at(ry=k * TAU / 3 + pi / 2):
            with m.at(rx=-pi / 2):                                            # swept fin, seen from above in x and y
                m.prism([(.150, -.300), (.206, -.368), (.300, -.404), (.316, -.380), (.292, -.280), (.226, -.160), (.150, -.050)], .024, 'S#f8fafc', bevel=.007)
                m.prism([(.292, -.396), (.312, -.402), (.322, -.386), (.298, -.276), (.282, -.286)], .034, 'TS', bevel=.006)
    t = m.surface()
    for a in (.52, .52 + pi):                                                 # portholes
        d = V((cos(a), 0, sin(a)))
        with m.at(d.x * .164, .045, d.z * .164, ry=pi / 2 - a):
            m.lathe([(.060, -.010), (.060, .012), (.050, .018), (.044, .012), (.044, .006)], STEEL, 18); m.lathe([(.045, .004), (.030, .010), (.0001, .013)], 'W#7fd3f5', 14)
            m.studs([(cos(b) * .053, sin(b) * .053, .015) for b in (TAU * k / 6 for k in range(6))], .0045, 'M#6b7280', 'z', 1, None, 5)
    for y in (-.190, .120):
        for k in range(12):
            a = TAU * k / 12 + .26
            with m.at(cos(a) * .1722, y, sin(a) * .1722, ry=pi / 2 - a):
                m.sharp = True; m.lathe([(.006, -.001), (.004, .004), (.0001, .005)], STEEL, 5); m.sharp = False
    m.light = -.4; m.strip(t, [(0, y, .3) for y in (-.21, -.05, .15)], .005, 'T', .0015, 1, soft=False, toward=(0, 0, -1)); m.light = 0

# ---------------------------------------------------------------- things to find
@gear('key', 1500, 36)
def _(m):
    for a in (pi / 2, pi / 2 + TAU / 3, pi / 2 - TAU / 3):                    # a trefoil grip
        x, z = cos(a) * .066, .212 + sin(a) * .066
        m.torus(x, 0, z, .056, .0165, 'TM', 16, 6, 'y')
    m.lathe_y(0, 0, .212, [(.0001, -.021), (.026, -.018), (.030, 0), (.026, .018), (.0001, .021)], 'TM', 12)
    m.lathe([(.0001, .124), (.030, .122), (.036, .112), (.030, .102), (.022, .098), (.022, .088), (.032, .082), (.032, .070), (.021, .062), (.020, -.180), (.027, -.186), (.027, -.198), (.020, -.204), (.019, -.300), (.013, -.316), (.0001, -.320)], 'TM', 12)
    bit = [(.012, -.300), (.150, -.300), (.150, -.268), (.112, -.268), (.112, -.242), (.150, -.242), (.150, -.206), (.092, -.206), (.092, -.226), (.064, -.226), (.064, -.200), (.012, -.200)]
    m.prism(bit, .032, 'TM', bevel=.003)
    m.light = -.35; m.prism([(.034, -.280), (.060, -.280), (.060, -.254), (.034, -.254)], .034, 'TM'); m.light = 0
    for s in (-1, 1):
        with m.at(0, s * .019, .212, rx=-s * pi / 2):
            m.lathe([(.016, 0), (.013, .008), (.0001, .010)], 'S#e5484d', 8)

@gear('battery', 1450, 34)
def _(m):
    m.lathe([(.070, -.150), (.082, -.147), (.086, -.140), (.086, -.112), (.082, -.108)], 'M#8b929e', 20)
    m.lathe([(.082, -.112), (.082, .020)], '#1b212c~plain', 20)
    m.lathe([(.082, .018), (.0865, .022), (.0865, .030), (.083, .034), (.083, .088), (.0865, .092), (.0865, .100), (.082, .104)], 'TS', 20)
    m.lathe([(.082, .102), (.086, .106), (.086, .118), (.078, .128), (.050, .131), (.046, .127), (.036, .127), (.034, .150), (.029, .156), (.0001, .158)], 'M#aab1bd', 20)
    n = 24
    t = m.surface()
    for a in (pi / 2, -pi / 2):
        side = 'front' if a > 0 else 'back'
        stamp(m, t, side, (0, .2 * sin(a), -.046), rounded([(-.036, -.054), (.036, -.054), (.036, .054), (-.036, .054)], 1, .16), '#2b3342~plain', .0012, .03)
        stamp(m, t, side, (0, .2 * sin(a), -.046), [(x * .040, z * .044) for x, z in BOLT], 'G#ffe08a', .0030, .03)
        stamp(m, t, side, (0, .2 * sin(a), .061), plus(.016, .0045), '#f8fafc~plain', .0016)
    for k in range(5):                                                       # charge marks round the side
        for s in (0, pi):
            a = s + (k - 2) * .20
            with m.at(cos(a) * .0822, sin(a) * .0822, -.090 + k * .024, rz=a):
                m.sharp = True; m.box(0, 0, 0, .004, .014, .014, 'GT' if k < 4 else '#3b4557~plain'); m.sharp = False
    m.sharp = True
    for k in range(1, n, 2):
        a = TAU * k / n
        with m.at(cos(a) * .0855, sin(a) * .0855, -.137, rz=a):
            m.box(0, 0, 0, .004, .008, .022, 'M#5b6270')
    m.sharp = False

@gear('medkit', 3000, 34)
def _(m):
    W = '#f1f4f8~plain'
    both(lambda s: m.box(0, s * .0535, -.140, .440, .095, .280, W, .026, 3))
    m.box(0, 0, -.134, .428, .024, .268, '#aab3c0~plain', .010)
    for s in (-1, 1):                                                        # red bumpers on the corners
        for z in (-.140, .072):
            both(lambda q: m.box(q * .1920, s * .0545, z, .064, .101, .068, 'S#d8343c', .024, 2))
    t = m.surface()
    for s, side in ((1, 'front'), (-1, 'back')):
        m.lathe_y(0, s * .1005, -.004, [(.082, -.004 * s), (.082, .003 * s), (.076, .005 * s), (.0001, .005 * s)][:: 1 if s > 0 else -1], '#ffffff~plain', 24)
        m.prism(rounded(plus(.060, .021), 1, .10), .011, 'G#ff4d4d', 0, s * .1055, -.004, .0025)
    for s in (-1, 1):                                                        # catches, hinges
        m.box(s * .120, .060, .134, .046, .070, .012, STEEL, .003); m.box(s * .120, .098, .098, .040, .012, .046, STEEL, .004); m.box(s * .120, .1055, .104, .020, .006, .018, 'M#6b7280', .002)
        m.cyl(s * .120, -.012, .142, .008, .060, STEEL, 8, axis='x')
    m.tube([(-.082, 0, .138), (-.080, 0, .176), (-.062, 0, .204), (0, 0, .211), (.062, 0, .204), (.080, 0, .176), (.082, 0, .138)], .0085, 'M#8b929e', 7, 3)
    m.tube([(-.050, 0, .2075), (0, 0, .2115), (.050, 0, .2075)], [.0125, .0140, .0125], RUBBER, 8, 3)
    both(lambda s: m.box(s * .082, 0, .134, .030, .034, .012, 'M#6b7280', .004))
    for k in range(3):
        m.box(.165, .1005, -.030 - k * .016, .034, .003, .005, '#aab3c0~plain')

@gear('fuel_can', 2350, 34)
def _(m):
    out = rounded([(-.190, -.240), (.190, -.240), (.190, .072), (.108, .162), (-.190, .162)], 1, .12)
    m.prism(out, .150, 'T', bevel=.020)
    m.prism([(x * 1.035, (z + .04) * 1.030 - .04) for x, z in out], .012, 'T', bevel=.002)           # welded seam
    inner = rounded([(-.150, -.198), (.150, -.198), (.150, .050), (.088, .118), (-.150, .118)], 1, .14)
    m.prism(inner, .178, 'T', bevel=.012)
    m.light = -.30; m.prism([(x * .86, (z + .04) * .86 - .04) for x, z in inner], .1795, 'T'); m.light = 0
    for s in (-1, 1):                                                        # pressed cross
        for a, L in ((.80, .296), (-.80, .296)):
            m.box(0, s * .0885, -.046 - L / 2, .034, .018, L, 'T', .007, 2, rx=0, ry=a)
        m.lathe_y(0, s * .096, -.046, [(.040, -.012), (.040, .002), (.034, .006), (.0001, .006)] if s > 0 else [(.0001, -.006), (.034, -.006), (.040, -.002), (.040, .012)], 'T', 16)
        stampy = [(0, .030), (-.027, -.017), (.027, -.017)]
        m.prism([(x * .95, z * .95 - .046) for x, z in stampy], .006, '#facc15~plain', 0, s * .1035, 0); m.prism([(-.003, -.052), (.003, -.052), (.004, -.030), (-.004, -.030)], .0085, BLACK, 0, s * .1035, 0)
    for y in (-.052, 0, .052):                                               # three handles
        m.tube([(-.150, y, .152), (-.146, y, .196), (-.118, y, .212), (-.010, y, .212), (.018, y, .196), (.022, y, .152)], .0125, 'T', 7, 3)
    with m.at(.128, 0, .118, ry=.74):
        m.lathe([(.040, -.020), (.040, .016), (.033, .022), (.031, .050), (.036, .054)], 'T', 16)
        m.lathe([(.037, .052), (.040, .056), (.040, .096), (.035, .104), (.0001, .106)], 'S#facc15', 16)
        for k in range(12):
            a = TAU * k / 12
            with m.at(cos(a) * .040, sin(a) * .040, .060, rz=a):
                m.sharp = True; m.box(0, 0, 0, .005, .008, .030, '#d9a90b~plain'); m.sharp = False
        m.tube([(-.046, .026, .030), (-.050, .024, .080), (-.030, .020, .112), (0, 0, .116)], .0045, STEEL, 6, 2); m.tube([(-.046, -.026, .030), (-.050, -.024, .080), (-.030, -.020, .112), (0, 0, .116)], .0045, STEEL, 6, 2)

@gear('flashlight', 2800, 34)
def _(m):
    B = 'M#343a46'
    m.lathe_y(0, 0, 0, [(.0001, -.200), (.034, -.200), (.041, -.195), (.043, -.186), (.043, -.166), (.046, -.162), (.046, -.156)], B, 20)
    knurl(m, .0470, -.156, -.060, B, 26, 7, .0020)
    m.lathe_y(0, 0, 0, [(.0465, -.062), (.044, -.058), (.044, -.050), (.050, -.046), (.050, -.004), (.045, .002), (.045, .024), (.052, .040), (.066, .070), (.074, .088)], B, 20)
    for y in (.094, .108, .122):                                             # cooling fins
        m.lathe_y(0, y, 0, [(.066, -.005), (.0765, -.004), (.0765, .004), (.066, .005)], B, 22)
    m.lathe_y(0, 0, 0, [(.066, .084), (.067, .134), (.077, .140), (.080, .148), (.080, .184), (.072, .190), (.069, .186), (.068, .174)], 'M#23272f', 22)
    m.sharp = True
    for k in range(8):
        a = TAU * k / 8
        with m.at(cos(a) * .0755, .1905, sin(a) * .0755, ry=-a):
            m.box(0, 0, -.012, .009, .013, .024, 'M#23272f', .002)
    m.sharp = False
    m.lathe_y(0, 0, 0, [(.070, .186), (.062, .180), (.030, .166)], 'C#f2f5f9', 20); m.lathe_y(0, 0, 0, [(.063, .1815), (.036, .1850), (.0001, .1865)], 'G#fff6d8', 18)
    m.box(0, -.025, .045, .030, .050, .012, 'M#23272f', .004); m.box(0, -.025, .054, .018, .030, .009, 'S#ef4444', .003, 2)
    m.tube([(0, -.150, -.046), (0, -.150, -.060), (0, -.120, -.062), (0, -.050, -.058), (0, -.040, -.050)], .0045, STEEL, 6, 2)
    m.torus(0, -.200, -.012, .014, .0028, STEEL, 12, 5, 'x')

def board(m, x0, x1, w, th, mat, jag=(0, 0)):
    """a plank along x, lying; jag: how far its ends are splintered"""
    L = [(x0 + (m.rnd.uniform(0, jag[0]) if jag[0] else 0), -w / 2 + w * k / 5) for k in range(6)] if jag[0] else [(x0, -w / 2), (x0, w / 2)]
    R = [(x1 - m.rnd.uniform(0, jag[1]), w / 2 - w * k / 5) for k in range(6)] if jag[1] else [(x1, w / 2), (x1, -w / 2)]
    with m.at(rx=pi / 2):
        m.prism((L + R)[::-1], th, mat, bevel=.005)

@gear('planks', 2150, 34)
def _(m):
    A, B = '#946833~woodx', '#a8793f~woodx'
    for y, z, r, mat, jag, light in ((-.105, -.050, .045, A, (0, .05), 0), (.098, -.050, -.035, B, (.05, 0), .05), (.002, .008, .115, B, (0, .07), .10), (-.028, .044, -.085, A, (.06, 0), -.06)):
        with m.at(0, y, z, rz=r):
            m.light = light; board(m, -.585, .585, .165, .040 if z < 0 else .030, mat, jag); m.light = light - .35
            for x, q in ((-.30, .03), (.12, -.04), (.36, .02)):                # knots and cracks
                m.lathe([(.017, .0155 if z > 0 else .0205), (.010, .0185 if z > 0 else .0235), (.0001, .0175 if z > 0 else .0225)], mat, 7, x, q, 0)
            m.light = 0
            top = .015 if z > 0 else .020
            m.studs([(sx * .52, sy * .045, top) for sx in (-1, 1) for sy in (-1, 1)], .011, 'M#6b7280', 'z', 1, .005, 6)
            if z > 0:
                for sx in (-1, 1):
                    m.tube([(sx * .43, .03, top), (sx * .43, .03, top + .022), (sx * .438, .028, top + .034)], .004, 'M#8a6a50', 5, 1, soft=False)
    for x in (-.46, .46):                                                    # rope round the bundle
        for d in (-.011, .011):
            m.tube([(x + d, -.200, -.030), (x + d, -.196, -.060), (x + d, 0, -.079), (x + d, .196, -.060), (x + d, .200, -.030), (x + d, .110, .036), (x + d, 0, .066), (x + d, -.110, .056)], .0085, '#c9b07c~cloth', 5, 2, closed=True)

@gear('fuse', 1800, 34)
def _(m):
    CER, CAP = '#ece6d6~plain', 'M#c98a35'
    for s in (-1, 1):
        with m.at(rx=0 if s > 0 else pi):
            m.lathe([(.056, .078), (.0615, .082), (.0635, .090), (.0600, .096), (.0600, .118), (.0635, .124), (.0635, .134), (.054, .143), (.030, .146), (.028, .150), (.0001, .150)], CAP, 20)
            m.studs([(cos(a) * .044, sin(a) * .044, .1435) for a in (TAU * k / 4 for k in range(4))], .0055, 'M#8b6a2a', 'z', 1)
    m.lathe([(.055, -.082), (.055, -.046), (.050, -.042), (.050, -.040)], CER, 20); m.lathe([(.050, .040), (.050, .042), (.055, .046), (.055, .082)], CER, 20)
    m.lathe([(.0455, -.043), (.0455, .043)], 'GT', 18)
    m.sharp = True
    for k in range(6):
        a = TAU * k / 6 + .3
        with m.at(cos(a) * .0485, sin(a) * .0485, -.044, rz=a):
            m.box(0, 0, 0, .009, .013, .088, CER, .002)
    m.sharp = False
    t = m.surface()
    for side, y in (('front', .2), ('back', -.2)):
        for k in range(3):
            stamp(m, t, side, (0, y, -.064 + 0), [(-.020 + k * .014, -.004), (-.010 + k * .014, -.004), (-.010 + k * .014, .004), (-.020 + k * .014, .004)], '#b4322f~plain', .0015)
        stamp(m, t, side, (0, y, .064), [(x * .010, z * .013) for x, z in BOLT], '#b4322f~plain', .0015, .02)

@gear('bat', 2650, 45)
def _(m):
    P = [(.0001, -.060), (.030, -.060), (.043, -.052), (.046, -.040), (.043, -.026), (.030, -.012), (.0270, .000)]
    m.lathe_y(0, 0, 0, P, 'T~woodz', 18)
    n = 14
    def f(u, v):                                                             # tape wound round the handle
        y = mix(0, .352, v)
        k = ((y / .0302) + u) % 1
        r = .0282 + .0032 * (1 - k) ** 1.4 + y * .004
        return (r * cos(TAU * u), r * sin(TAU * u), y)
    with m.at(rx=-pi / 2):
        m.grid(f, n, 36, 'R#1b2230', cap=(True, True))
    m.lathe_y(0, 0, 0, [(.0295, .350), (.0325, .354), (.0325, .364), (.0300, .368)], '#d7443e~cloth', 16)
    m.lathe_y(0, 0, 0, [(.0292, .362), (.0310, .430), (.0365, .540), (.0460, .670), (.0580, .800), (.0690, .930), (.0760, 1.050), (.0790, 1.160), (.0790, 1.255), (.0755, 1.296), (.0650, 1.322), (.0470, 1.335), (.0260, 1.339), (.0001, 1.340)], 'T~woodz', 22)
    for y, w, c in ((.735, .012, '#1f2937~plain'), (.760, .005, '#d9a441~plain'), (1.225, .010, '#1f2937~plain')):
        r = .0522 + (y - .735) * .096 if y < 1 else .0790
        m.lathe_y(0, y, 0, [(r - .006, -w / 2 - .001), (r + .0012, -w / 2), (r + .0022, w / 2), (r - .004, w / 2 + .001)], c, 20)
    t = m.surface()
    m.light = -.50
    m.decal(t, (0, 1.02, .3), (0, 1, 0), (-1, 0, 0), [(a * .085, b * .034) for a, b in [(cos(TAU * k / 18), sin(TAU * k / 18)) for k in range(18)]], 'T~woodz', .0008, .03); m.light = -.05
    m.decal(t, (0, 1.02, .3), (0, 1, 0), (-1, 0, 0), [(a * .074, b * .026) for a, b in [(cos(TAU * k / 18), sin(TAU * k / 18)) for k in range(18)]], 'T~woodz', .0016, .03); m.light = -.55
    for k, (a, b) in enumerate(((-.040, .030), (-.028, -.002), (.010, .036))):
        m.decal(t, (0, 1.02, .3), (0, 1, 0), (-1, 0, 0), stroke([(a, -.008), ((a + b) / 2, .008), (b, -.006)], .005, 2, 3), 'T~woodz', .0024, .03)
    m.light = 0

@gear('page', 1300, 60, True)
def _(m):
    m.clean = True
    h = lambda x, y: .0095 + .0050 * sin(x * 21 + y * 9) + .0042 * sin(y * 17 - x * 6 + 1) + (.0060 * max(0, (x + y - .24) / .12) ** 1.6)
    nx, ny, r = 12, 16, m.rnd
    X = [[-.148 + .296 * i / nx for i in range(nx + 1)] for _ in range(ny + 1)]
    Y = [[-.208 + .416 * j / ny for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny + 1):                                                  # torn along one side
        X[j][0] += r.uniform(0, .010) * (j % 2) + .003 * sin(j * 1.7); X[j][-1] -= r.uniform(0, .003)
    for i in range(nx + 1):
        Y[0][i] += r.uniform(0, .004); Y[-1][i] -= r.uniform(0, .004)
    for side, dz in ((1, 0), (-1, -.0022)):
        P = [(X[j][i], Y[j][i], h(X[j][i], Y[j][i]) + dz) for j in range(ny + 1) for i in range(nx + 1)]
        F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
        m.raw(P, F if side > 0 else [f[::-1] for f in F], '#e9dfc4~cloth')
    t = m.surface()
    INK, RED = '#2f2419~plain', '#8e2320~plain'
    def line(pts, w, mat=INK):
        m.strip(t, [(x, y, .05) for x, y in pts], w, mat, .0010, 2, toward=(0, 0, -1))
    for row, words in enumerate((5, 4, 5, 3)):                               # handwriting
        x, y = -.118, .172 - row * .024
        for k in range(words):
            L = r.uniform(.026, .050)
            if x + L > .122: break
            line([(x + L * q / 4, y + (.0035 if q % 2 else -.0030) * r.uniform(.6, 1.3)) for q in range(5)], .0026)
            x += L + .012
    line([(0, .060), (.002, -.02), (-.002, -.075)], .010)                    # somebody drew what they saw
    line([(-.002, -.070), (-.018, -.12), (-.022, -.172)], .0065); line([(0, -.070), (.018, -.12), (.024, -.172)], .0065)
    line([(0, .040), (-.036, -.004), (-.046, -.070)], .0048); line([(0, .040), (.036, -.002), (.048, -.066)], .0048)
    for a in range(3): line([(.018 * cos(q) * (1 - a * .22), .076 + .021 * sin(q) * (1 - a * .22)) for q in (TAU * k / 7 + a for k in range(8))], .0060)
    for s in (-1, 1): line([(s * .0075 - .003, .078), (s * .0075 + .003, .0785)], .0055, '#e9dfc4~plain')
    for x0, y0, x1, y1 in ((-.110, -.03, -.070, -.10), (-.104, -.06, -.066, -.13), (.074, .02, .112, -.05), (.082, -.02, .116, -.09)): line([(x0, y0), ((x0 + x1) / 2 + .004, (y0 + y1) / 2), (x1, y1)], .0030, RED)

@gear('lantern', 3200, 38, True)
def _(m):
    I, L = 'M#43474f', 'M#8b919c'
    m.lathe([(.126, 0), (.138, .006), (.140, .016), (.132, .026), (.130, .046), (.122, .060), (.096, .072), (.076, .076), (.076, .086), (.090, .090), (.092, .100), (.080, .106), (.0001, .106)], I, 24)
    m.lathe([(.022, .066), (.022, .078), (.016, .082), (.0001, .082)], BRASS, 10, .096, 0, 0)
    m.lathe([(.060, .102), (.082, .122), (.093, .160), (.092, .200), (.078, .242), (.062, .268), (.060, .276)], 'GT', 18)
    m.lathe([(.066, .270), (.092, .276), (.094, .288), (.074, .296), (.066, .300), (.066, .318), (.100, .326), (.103, .334), (.074, .352), (.060, .356), (.060, .372), (.050, .386), (.026, .394), (.0001, .396)], I, 24)
    m.sharp = True
    for k in range(8):                                                       # air holes
        a = TAU * (k + .5) / 8
        with m.at(cos(a) * .0655, sin(a) * .0655, .303, rz=a):
            m.box(0, 0, 0, .004, .024, .011, 'G#ffcf7a')
    m.sharp = False
    for z in (.150, .222):                                                   # wire guard
        m.torus(0, 0, z, .1035, .0042, L, 20, 5)
    for k in range(4):
        a = TAU * k / 4 + pi / 4
        m.tube([(cos(a) * .088, sin(a) * .088, .096), (cos(a) * .104, sin(a) * .104, .140), (cos(a) * .104, sin(a) * .104, .232), (cos(a) * .086, sin(a) * .086, .284)], .0045, L, 5, 2)
    for s in (-1, 1):                                                        # side tubes and the ears of the handle
        m.tube([(s * .112, 0, .052), (s * .134, 0, .090), (s * .134, 0, .260), (s * .118, 0, .312), (s * .078, 0, .336)], .0095, I, 7, 3)
        m.lathe_y(s * .118, 0, .318, [(.0001, -.012), (.013, -.010), (.013, .010), (.0001, .012)], L, 8)
    m.tube([(-.118, 0, .318), (-.120, 0, .380), (-.092, 0, .438), (-.040, 0, .464), (.040, 0, .464), (.092, 0, .438), (.120, 0, .380), (.118, 0, .318)], .0042, L, 6, 3)
    m.tube([(-.036, 0, .4645), (0, 0, .4675), (.036, 0, .4645)], [.0085, .0105, .0085], '#6f4425~woodx', 7, 2)
    m.tube([(0, .070, .096), (0, .118, .096)], .005, BRASS, 6, 1, soft=False); m.lathe_y(0, .118, .096, [(.0001, -.002), (.015, 0), (.015, .008), (.0001, .010)], BRASS, 10)

@gear('flag', 3250, 40, True)
def _(m):
    m.lathe([(.196, 0), (.200, .010), (.200, .034), (.186, .046), (.120, .060), (.086, .078), (.066, .110), (.064, .140), (.0001, .140)], '#64748b~metal', 24)
    m.studs([(cos(a) * .158, sin(a) * .158, .050) for a in (TAU * k / 6 for k in range(6))], .015, 'M#c3cad4', 'z', 1)
    m.cyl(0, 0, .12, .036, 2.44, 'M#e5e7eb', 14, .030)
    for z, r in ((.142, .052), (1.700, .043), (2.520, .042)):
        m.lathe([(.030, z - .018), (r, z - .014), (r, z + .014), (.030, z + .018)], 'M#aab1bd', 14)
    m.lathe([(.030, 2.55), (.046, 2.560), (.046, 2.574), (.026, 2.584)], 'M#aab1bd', 14); sphere(m, 0, 0, 2.655, .088, 'G#ffe08a', 14, 8)
    nx, nz = 20, 9
    def at(u, v):                                                            # u away from the pole, v upwards
        x = -.046 - .945 * u
        w = u ** .8
        y = w * (.105 * sin(u * 7.4 + v * .7) + .030 * sin(u * 15 + v * 2.2))
        z = mix(1.752, 2.478, v) - .060 * u * u + .018 * w * sin(u * 8 + 1)
        return V((x, y, z))
    P = [at(i / nx, j / nz) for j in range(nz + 1) for i in range(nx + 1)]
    q = lambda i, j: j * (nx + 1) + i
    for j in range(nz):
        hem = j in (0, nz - 1)
        m.light = -.16 if hem else 0
        F = [(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)) for i in range(nx)]
        for turned in (0, 1):
            m.raw([p + V((0, .004 if turned else -.004, 0)) for p in P], [f if turned == 0 else f[::-1] for f in F], 'T~cloth')
    m.light = 0
    S = [(-.50 + a * 1.32, .5 + b * 1.78) for a, b in star(0, 0, .155, .45)]
    for turned in (0, 1):                                                    # a sewn star that follows the folds
        t = Model(1, 'items', 'x')
        t.raw(P, [(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)) for j in range(nz) for i in range(nx)], '#ffffff~plain')
        m.decal(t.surface(), (0, .3 if turned else -.3, 0), (-1, 0, 0) if turned else (1, 0, 0), (0, 0, 1), [((-1 if turned else 1) * (-.046 + a * .945), mix(1.752, 2.478, b)) for a, b in (S if not turned else S[::-1])], '#f8fafc~cloth', .0085, .05)
    for z in (1.79, 2.02, 2.24, 2.44):                                       # rings and rope
        m.torus(0, 0, z, .042, .006, 'M#c3cad4', 12, 5); m.box(-.050, 0, z - .014, .022, .016, .028, 'M#aab1bd', .003)
    m.tube([(.040, .010, .62), (.050, .012, 1.3), (.044, .010, 2.50)], .005, '#d9d2bf~cloth', 5, 3); m.tube([(.036, -.012, .62), (.040, -.014, 1.4), (.040, -.010, 2.50)], .005, '#d9d2bf~cloth', 5, 3)
    m.box(.044, 0, .610, .018, .060, .022, 'M#aab1bd', .004)

@gear('glider', 3000, 50)
def _(m):
    cells, sub = 8, 3
    N = cells * sub
    sec = [(1.0, .0), (.86, .55), (.62, .92), (.34, 1.0), (.12, .72), (0, .18), (.10, -.12), (.40, -.10), (.72, -.06)]       # a wing profile: back edge, top, nose, underside
    def at(i, k):
        t = -1 + 2 * i / N
        c, h = sec[k % len(sec)]
        bump = abs(sin(pi * i / sub))
        chord, x = 1.30 - .44 * abs(t) ** 2.2, 1.80 * sin(t * 1.12) / sin(1.12)
        z = .345 - 1.04 * (1 - cos(t * 1.02))
        lift = (.085 + .030 * bump) * (1 - .55 * abs(t) ** 3)
        n = V((sin(t * 1.02), 0, cos(t * 1.02)))
        y = .62 - .16 * abs(t) ** 2 - chord * c
        return V((x, y, z)) + n * h * lift
    K = len(sec)
    P = [at(i, k) for i in range(N + 1) for k in range(K)]
    for i in range(N):
        m.raw([P[(i + d) * K + k] for d in (0, 1) for k in range(K)], [(K + k, K + (k + 1) % K, (k + 1) % K, k) for k in range(K)], ('T' if (i // sub) % 2 == 0 else 'U') + '~cloth')
    for i in (0, N):                                                          # closed tips
        m.raw(P[i * K:(i + 1) * K], [tuple(reversed(range(K))) if i else tuple(range(K))], 'U~cloth')
    for i in range(0, N + 1, sub):                                            # tape over the seams
        m.tube([at(i, k) for k in (0, 1, 2, 3, 4, 5, 6)], .0085, 'U~cloth' if 0 < i < N else 'T~cloth', 4, 1)
    m.tube([at(i, 5) + V((0, .004, 0)) for i in range(0, N + 1, 1)], .016, 'U~cloth', 5, 1, soft=False)
    A, G = 'M#cbd5e1', '#1f2937~cloth'
    top = lambda s: V((s * 1.04, .20, .02))
    for s in (-1, 1):
        m.tube([(s * .500, 0, -1.145), (s * .780, .100, -.550), tuple(top(s))], .026, A, 8, 3); m.tube([(s * .500, 0, -1.145), (s * .700, -.20, -.560), (s * .985, -.42, .015)], .017, A, 6, 2)
        m.lathe([(.040, -.012), (.044, 0), (.044, .050), (.034, .064)], 'M#8b929e', 12, s * .500, 0, -1.150); m.tube([(s * .575, .026, -.995), (s * .690, .066, -.745)], .036, G, 8, 1, soft=False)
        sphere(m, *(top(s) + V((0, 0, .004))), .042, 'M#8b929e', 8, 5); sphere(m, s * .985, -.42, .015, .032, 'M#8b929e', 8, 5)
        for i, k in ((3, 5), (6, 5), (3, 0), (6, 0)):                         # rigging
            j = i if s < 0 else N - i
            m.tube([(s * .70, .06, -.72), tuple(at(j, k))], .0045, '#e5e7eb~plain', 3, 1, soft=False)
    m.tube([tuple(top(-1)), (-.55, .24, .085), (0, .26, .115), (.55, .24, .085), tuple(top(1))], .024, A, 8, 3); m.tube([(-.985, -.42, .015), (0, -.46, .085), (.985, -.42, .015)], .018, A, 6, 4)
