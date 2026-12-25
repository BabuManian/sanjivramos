"""Hats of the player figure (pack 'wear'). Origin = middle of the head, nose to +Y, sizes in metres. T = the player's hat colour, U = a contrast to it.
Hair is pressed flat above the rim height in people3d.js (RIM), so hats only have to clear the shell that dome() describes."""
from lib import model, TAU
from mathutils import Vector as V, noise
from props_people import along, hoop, mark, oval, star, seam, face, wrap_part, trunk, sgn, heart, BODY
import math, re

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
sat = lambda v: max(0.0, min(1.0, v))
def wear(name, *a, **k):
    """hats, and what belongs to them, are a pack of their own: a page loads only what somebody in it wears"""
    return wrap_part('hats' if re.match('w_(hat|glare|bubble|prop|gear|spark)', name) else 'wear')(name, *a, **k)
GOLD, STEEL, IVORY = "M#f2c14e", "M#c3cad4", "S#efe6cf"

# ---------------------------------------------------------------- shapes
def dome(z0, g=.014, top=.985, sx=1.0, sy=1.0, sz=1.0):
    """a shell over the head from height z0 to the top, g outside the pressed hair"""
    a, b, h = (.214 + g) * sx, (.208 + g) * sy, (.203 + g) * sz
    s0 = math.asin(max(-.98, min(.98, (z0 - .04) / h)))
    def f(u, v):
        e = s0 + (pi / 2 - s0) * v * top
        return V((cos(TAU * u) * cos(e) * a, -.012 + sin(TAU * u) * cos(e) * b, .04 + sin(e) * h))
    return f

def flat(m, pts, W, D, mat, nu=12, side=(1, 0, 0), steps=3):
    """a flattened tube along the points, half widths W along side, half depths D: ears, blades, ribbons"""
    rows = [(*p, w, d) for p, w, d in zip(pts, W, D)]
    n = (len(pts) - 1) * steps
    R = [along(rows, j / n) for j in range(n + 1)]
    S = V(side)
    def f(u, v):
        i = min(n, round(v * n))
        c = V(R[i][:3])
        d = (V(R[min(n, i + 1)][:3]) - V(R[max(0, i - 1)][:3])).normalized()
        s = (S - d * S.dot(d)).normalized()
        return c + s * cos(TAU * u) * max(R[i][3], 2e-4) + d.cross(s) * sin(TAU * u) * max(R[i][4], 2e-4)
    m.grid(f, nu, n, mat, cap=(True, True))

def wall(m, f, th, nu, mat, nv=2, closed=True):
    """a band with thickness: f(u, k) is its outside, k 0..1 from the lower to the upper edge"""
    J = [(0, 1)] + [(k / nv, 0) for k in range(nv + 1)] + [(1, 1), (0, 1)]
    def g(u, v):
        k, inside = J[round(v * (len(J) - 1))]
        p = V(f(u, k))
        return p - (p - V((0, -.012, p.z))).normalized() * th if inside else p
    m.grid(g, nu, len(J) - 1, mat, closed)

def brim(m, f, nu, nv, th, mat, closed=True):
    """a sheet with thickness, f(u, k) with k 0..1 from the head outwards; mat may be (below, above)"""
    n = 2 * nv + 1
    def g(u, v):
        j = round(v * n)
        k = j / nv if j <= nv else (n - j) / nv
        return V(f(u, k)) + V((0, 0, (-1 if j <= nv else 1) * th / 2 * (.7 if k == 1 else 1)))
    m.grid(g, nu, n, (lambda i, j: mat[0] if j < nv else mat[1]) if isinstance(mat, tuple) else mat, closed)

def fur(m, f, r, mat='R#f6f3ec~plain', nu=30, nv=7, amp=.34, q=30, sq=1.0):
    """a fluffy roll along the closed path f(u)"""
    def g(u, v):
        p, d = V(f(u)), (V(f(u + .008)) - V(f(u - .008))).normalized()
        o, b = V((d.y, -d.x, 0)).normalized(), TAU * v - pi
        k = r * (1 + amp * noise.noise(p * q + V((cos(b) * 1.4, sin(b) * 1.4, cos(b)))))
        return p + o * cos(b) * k + V((0, 0, 1)) * sin(b) * k * sq
    m.grid(g, nu, nv, mat)

def puff(m, x, y, z, r, mat, amp=.2, nu=16, nv=9, q=5.0, sx=1, sy=1, sz=1, seed=0):
    def g(u, v):
        e = (v - .5) * pi * .985
        d = V((cos(TAU * u) * cos(e), sin(TAU * u) * cos(e), sin(e)))
        k = r * (1 + amp * noise.noise(d * q + V((seed, 0, 0))))
        return V((x + d.x * k * sx, y + d.y * k * sy, z + d.z * k * sz))
    m.grid(g, nu, nv, mat, cap=(True, True))

def feather(m, p, d, n, L, w, mat, curl=.12, fine=False, both=True):
    """a feather from p along d, its face towards n"""
    p, d, n = V(p), V(d).normalized(), V(n)
    s = d.cross(n).normalized()
    n = s.cross(d)
    rows = [(0, .16), (.3, .46), (.7, .5), (.92, .30), (1, 0)] if fine else [(0, .22), (.62, .5), (1, 0)]
    P, F = [], []
    for t, k in rows:
        c = p + d * L * t - n * curl * L * t * t
        P += [c - s * w * k - n * w * .22 * k, c, c + s * w * k - n * w * .22 * k]
    for i in range(len(rows) - 1):
        a = i * 3
        F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    m.raw(P, F, mat, both)

def horn(m, pts, r0, mat, seg=9, n=16, ridge=.06, power=.75, tip=None):
    rows = [along(pts, i / n) for i in range(n + 1)]
    R = [max(.0012, r0 * (1 - i / n) ** power * (1 + (ridge if i % 2 else -ridge) * (1 - i / n))) for i in range(n + 1)]
    cut = n - max(3, n // 4) if tip else n
    m.tube(rows[:cut + 1], R[:cut + 1], mat, seg, 1, soft=False)
    if tip:
        m.tube(rows[cut:], R[cut:], tip, seg, 1, soft=False)

def gem(m, x, y, z, r, mat='TS', seg=8, set_=GOLD):
    """a cut stone that looks to the front, in a setting"""
    if set_:
        m.lathe_y(x, y, z, [(r * 1.12, -r * .4), (r * 1.34, r * .10), (r * 1.14, r * .30), (r * .9, r * .12)], set_, 12)
    old, m.facets = m.facets, True
    m.lathe_y(x, y, z, [(r * .86, -r * .1), (r, r * .30), (r * .60, r * .72), (.0001, r * .76)], mat, seg)
    m.facets = old

def facing(m, a, z, f, lift=0.0):
    """context on the outside of f at the angle a (turns, .25 = front): +Y looks outwards"""
    p = f(a, sat(z))
    o = V((p.x, p.y + .012, 0)).normalized()
    return m.at(p.x + o.x * lift, p.y + o.y * lift, p.z, rz=math.atan2(o.y, o.x) - pi / 2)

def rivets(m, f, v, n, r, mat, a0=0.0, a1=1.0):
    for i in range(n):
        p = f(a0 + (a1 - a0) * i / (n if a1 - a0 == 1 else n - 1), v)
        with m.at(p.x, p.y, p.z, rz=math.atan2(p.y + .012, p.x) - pi / 2):
            m.lathe_y(0, 0, 0, [(r, -.001), (r * .9, r * .55), (.0001, r * .85)], mat, 6)

def ribbon(m, pts, w, side, mat, steps=4):
    """a thin cloth band seen from both sides; w: a number or one per point"""
    C = m.curve(pts, steps)
    S, n = V(side), len(C) - 1
    P = []
    for i, c in enumerate(C):
        d = (C[min(n, i + 1)] - C[max(0, i - 1)]).normalized()
        s = (S - d * S.dot(d)).normalized()
        k = (along([(q,) for q in w], i / n)[0] if isinstance(w, (list, tuple)) else w) / 2
        P += [c - s * k, c + s * k]
    m.raw(P, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], mat, True)

def bow(m, x, y, z, w, h, mat, knot=None, tails=.0, rx=0.0, rz=0.0):
    """a tied bow that looks to the front"""
    with m.at(x, y, z, rx=rx, rz=rz):
        for s in (-1, 1):
            flat(m, [(s * .006, 0, 0), (s * w * .28, .006, h * .02), (s * w * .72, .008, h * .04), (s * w, .002, h * .02)], [h * .10, h * .36, h * .50, h * .34], [.006, h * .17, h * .20, h * .05], mat, 12, (0, 0, 1), 2)
            m.light = -.3; ribbon(m, [(s * .012, h * .165, 0), (s * w * .40, h * .235, h * .02)], [.004, .002], (0, 0, 1), mat, 1); m.light = 0
            if tails:
                ribbon(m, [(s * .006, -.002, -.004), (s * w * .36, .004, -tails * .5), (s * w * .50, 0, -tails)], [h * .22, h * .34, h * .44], (1, 0, 0), mat, 3)
        puff(m, 0, h * .06, 0, h * .20, knot or mat, .06, 10, 6, 3, 1, .85, 1.15)

def hat(n, tris, **k):
    return wear('w_hat%d' % n, tris * 2.6, **k)

def over(m, r, mat, seg=7, a=.250, h=.262, y=-.012, z=.02, lo=0.0, hi=pi, steps=18):
    """a band over the top of the head from ear to ear"""
    m.tube([(cos(mix(lo, hi, i / steps)) * a, y, z + sin(mix(lo, hi, i / steps)) * h) for i in range(steps + 1)], r, mat, seg, 1, soft=False)

# ---------------------------------------------------------------- hats 1-24
@hat(1, 1500)                                            # cap
def _(m):
    f = dome(.085, .022, sz=1.03)
    m.grid(f, 30, 8, 'T~cloth', cap=(False, True))
    t = m.surface()
    for k in range(6):
        seam(m, t, [f((k + .5) / 6, v) for v in (.03, .35, .7, .97)], .0045, toward=None)
        p = f(k / 6, .62); q = V((p.x, p.y + .012, p.z - .04)).normalized()
        m.light = -.35; m.ball(*(p + q * .0005), .0065, 'T~cloth', 0); m.light = 0
    m.lathe([(.015, .268), (.0145, .277), (.008, .282), (.0001, .283)], 'T~cloth', 12, 0, -.012)
    m.tube(hoop(f, 0, 30), .0062, 'T~cloth', 5, 1, closed=True)
    def peak(u, k):
        a = pi / 2 + (u - .5) * 2.10
        c = sin((u * .92 + .04) * pi)
        p = V((cos(a) * .226, -.012 + sin(a) * .222, .088))
        return V((p.x * (1 + .05 * k), p.y + .170 * k * c ** .55, .088 - .012 * k - .034 * ((u - .5) * 2) ** 2 * k + .010 * sin(k * pi)))
    brim(m, peak, 18, 5, .0095, ('U~cloth', 'T~cloth'), closed=False)
    t = m.surface()
    for k in (.42, .68, .93):
        m.light = -.28; m.tube([peak(.04 + .92 * i / 14, k) + V((0, 0, .0052)) for i in range(15)], .0014, 'T~cloth', 3, 1, soft=False); m.light = 0
    mark(m, t, oval(0, .158, .043, .043, 20), 'U~cloth', .004, .02)
    mark(m, t, star(0, .158, .034), 'T~cloth', .008, .02)

@hat(2, 1500)                                            # beanie
def _(m):
    f = dome(.065, .026, .97, sz=1.12)
    def knit(u, v):
        p, k = f(u, v), 1 + (.013 if round(u * 52) % 2 else -.013) * (1 - v * .7)
        return V((p.x * k, -.012 + (p.y + .012) * k, p.z))
    m.grid(knit, 52, 7, 'T~cloth', cap=(False, True))
    g = dome(.055, .036, 1)
    def cuff(u, k):
        p = g(u, 0); o = V((p.x, p.y + .012, 0)).normalized()
        return V((p.x, p.y, .050 + .074 * k)) + o * ((.004 if round(u * 60) % 2 else -.003) + .007 * sin(pi * (.12 + .76 * k)))
    wall(m, cuff, .016, 60, 'T~cloth', 2)
    m.light = -.12; mark(m, m.surface(), [(-.034, .066), (.034, .066), (.034, .104), (-.034, .104)], 'U~cloth', .005, .03); m.light = 0
    puff(m, 0, -.012, .318, .058, 'U~cloth', .42, 16, 9, 6)

@hat(3, 1500, clean=False)                               # crown
def _(m):
    n = 6
    path = lambda u, z: V((cos(TAU * u) * (.206 + (z - .165) * .16), -.012 + sin(TAU * u) * (.200 + (z - .165) * .16), z))
    tooth = lambda u: abs(((u - .25) * n + .5) % 1 - .5) * 2                          # 0 on a point, 1 between two
    wall(m, lambda u, k: path(u, .165 + k * (.062 + .088 * (1 - tooth(u)) ** 1.25)), .008, n * 6, GOLD, 3)
    m.grid(lambda u, v: V((cos(TAU * u) * .198 * cos(v * 1.45), -.012 + sin(TAU * u) * .192 * cos(v * 1.45), .190 + .092 * sin(v * 1.5) * (1 + .10 * cos(TAU * u * 4)))), 24, 5, 'T~cloth', cap=(False, True))
    for z, r in ((.170, .0085), (.218, .0050)):
        m.tube([path(i / 36, z) * 1.0 + V((cos(TAU * i / 36), sin(TAU * i / 36), 0)) * .002 for i in range(36)], r, GOLD, 5, 1, closed=True, soft=False)
    for i in range(n):
        a = .25 + i / n
        p = path(a, .322)
        m.ball(p.x, p.y, p.z, .0145, GOLD, 1)
        with m.at(*path(a, .196), rz=TAU * a - pi / 2):
            gem(m, 0, .001, 0, .0185 if i == 0 else .0125, 'TS' if i % 2 == 0 else 'S#2f6fed')
        with m.at(*path(a + .5 / n, .196), rz=TAU * (a + .5 / n) - pi / 2):
            m.lathe_y(0, 0, 0, [(.008, -.002), (.0075, .004), (.0001, .008)], 'S#f7f4ee', 8)

@hat(4, 1200)                                            # top hat
def _(m):
    def f(u, k):
        a = TAU * u
        r = mix(.196, .305, k)
        return V((cos(a) * r, -.012 + sin(a) * r * 1.03, .218 + .046 * k ** 2 * abs(cos(a)) ** 1.6 - .006 * k))
    brim(m, f, 36, 4, .011, '#16181d~plain')
    m.tube([f(i / 36, 1) for i in range(36)], .0068, 'T~cloth', 6, 1, closed=True, soft=False)
    m.lathe([(.206, .212), (.203, .240), (.194, .34), (.193, .44), (.199, .54), (.212, .612), (.211, .622), (.196, .628), (.0001, .630)], '#16181d~plain', 32, 0, -.012)
    m.lathe([(.2065, .226), (.2090, .232), (.2020, .292), (.1995, .297), (.190, .297)], 'T~cloth', 32, 0, -.012)
    bow(m, .196, .035, .262, .040, .062, 'T~cloth', rz=-1.30)
    m.ball(-.150, .128, .300, .010, GOLD, 1); feather(m, (-.150, .118, .262), (-.30, -.22, 1), (-.6, 1, .1), .150, .050, 'U~cloth', .3, True)

@hat(5, 900)                                             # headband, knotted at the back
def _(m):
    f = lambda u, k: V((cos(TAU * u) * (.246 + .004 * sin(pi * k)), -.012 + sin(TAU * u) * (.236 + .004 * sin(pi * k)), .098 + .058 * k + .012 * sin(TAU * u)))
    wall(m, f, .009, 36, 'T~cloth', 3)
    for k in (.16, .84):
        m.tube([f(i / 36, k) for i in range(36)], .0036, 'U~cloth', 4, 1, closed=True, soft=False)
    mark(m, m.surface(), oval(0, .140, .022, .022, 16), 'U~cloth', .003, .02)
    puff(m, 0, -.262, .116, .030, 'T~cloth', .12, 10, 6, 3, 1.1, .8, 1)
    ribbon(m, [(-.008, -.268, .112), (-.050, -.320, .070), (-.070, -.330, -.030), (-.105, -.350, -.115)], [.026, .040, .046, .050], (1, .3, 0), 'T~cloth')
    ribbon(m, [(.008, -.268, .112), (.045, -.330, .082), (.075, -.355, .000), (.085, -.385, -.070)], [.026, .040, .046, .050], (1, -.3, 0), 'T~cloth')

@hat(6, 2300, clean=False)                               # motorbike helmet, visor up
def _(m):
    f = dome(-.155, .062, .985)
    nu, nv = 40, 16
    open_ = lambda i, j: abs(((i + .5) / nu - .25)) < .168 and j < 8
    m.grid(f, nu, nv, lambda i, j: None if open_(i, j) else 'TS', cap=(False, True))
    m.box(0, .083, -.234, .034, .026, .010, STEEL, .003)
    m.light = -.6; m.grid(lambda u, v: V((f(u, v).x * .93, (f(u, v).y + .012) * .93 - .012, .04 + (f(u, v).z - .04) * .93)), nu // 2, nv // 2, lambda i, j: None if open_(i * 2, j * 2) and open_(i * 2 + 1, j * 2) else 'R#2b2f36', cap=(False, False)); m.light = 0
    e0, e1 = .25 - 6.5 / 40, .25 + 6.5 / 40                                           # rubber round the opening
    edge = [f(e0, j / 8 * .5) for j in range(9)] + [f(mix(e0, e1, i / 13), .5) for i in range(1, 13)] + [f(e1, (8 - j) / 8 * .5) for j in range(9)]
    m.tube(edge, .0105, 'R#1b1e24', 6, 1, soft=False)
    m.tube([f(mix(e1, 1 + e0, i / 26), 0) for i in range(27)], .0125, 'R#1b1e24', 6, 1, soft=False)
    t = m.surface()
    for s, w, mt in ((0, .058, 'US'), (.048, .008, 'S#f8fafc'), (-.048, .008, 'S#f8fafc')):
        m.strip(t, [(s, .27, .165), (s, .20, .275), (s, 0, .33), (s, -.20, .25), (s, -.30, .06), (s, -.26, -.10)], w, mt, .0035, 5, 2 if w > .02 else 1)
    v = dome(-.155, .080, .985)                                                       # the visor, pushed up
    m.grid(lambda u, w: v(mix(.25 - .15, .25 + .15, u), mix(.50, .70, w)), 18, 5, 'W#7dd3fc', closed=False)
    m.tube([v(mix(.10, .40, i / 18), .50) for i in range(19)], .0062, 'S#22262e', 5, 1, soft=False)
    for s in (-1, 1):
        with m.at(s * .270, .035, .085, ry=s * pi / 2):
            m.lathe([(.034, -.01), (.034, .010), (.028, .016), (.012, .016), (.010, .012), (.0001, .012)], STEEL, 16)
        flat(m, [(s * .268, .040, .095), (s * .262, .100, .135), (s * .225, .170, .180)], [.016, .013, .010], [.006, .006, .006], 'S#22262e', 8, (0, -.5, 1), 3)
        m.light = -.6; mark(m, t, [(s * .075, .238), (s * .125, .222), (s * .125, .208), (s * .075, .224)], 'R#14161a', .004, .03); m.light = 0
        ribbon(m, [(s * .232, .015, -.075), (s * .190, .035, -.150), (s * .100, .065, -.212), (0, .080, -.226)], .022, (0, 1, 0), 'R#1b1e24')

@hat(7, 1700)                                            # wizard
def _(m):
    def f(u, k):
        a = TAU * u
        r = mix(.196, .345, k)
        return V((cos(a) * r, -.012 + sin(a) * r, .212 - .030 * k + .022 * k * sin(3 * a + 1) + .012 * k * sin(5 * a)))
    brim(m, f, 36, 4, .010, 'T~cloth')
    m.light = -.25; m.tube([f(i / 36, 1) for i in range(36)], .0055, 'T~cloth', 5, 1, closed=True, soft=False); m.light = 0
    S = [(0, -.012, .200, .212), (0, -.014, .290, .172), (-.004, -.022, .395, .122), (.004, -.042, .495, .084), (.030, -.082, .580, .057), (.072, -.142, .628, .036), (.112, -.205, .622, .016), (.128, -.232, .606, .003)]
    n = 32
    R = [along(S, i / n) for i in range(n + 1)]
    m.tube([r[:3] for r in R], [max(.002, r[3] * (1 + .045 * sin(i * 1.35) * min(1, i / 8))) for i, r in enumerate(R)], 'T~cloth', 22, 1, soft=False)
    m.lathe([(.216, .220), (.2165, .226), (.196, .268), (.188, .270)], 'U~cloth', 32, 0, -.012)
    with m.at(0, .197, .247, rx=.42):
        for a, b in (((-.034, 0, -.026), (.034, 0, -.026)), ((.034, 0, -.026), (.034, 0, .026)), ((.034, 0, .026), (-.034, 0, .026)), ((-.034, 0, .026), (-.034, 0, -.026)), ((0, .003, -.024), (0, .003, .012))):
            m.tube([a, b], .0055, GOLD, 5, 1)
    t = m.surface()
    for x, z, r in ((-.062, .335, .026), (.050, .395, .020), (-.018, .445, .015)):
        mark(m, t, star(x, z, r, .42, 5, x * 4), GOLD + '~plain', .004, .02)
    mark(m, t, [(.080 + cos(q) * .026, .318 + sin(q) * .026) for q in [pi * (.35 + 1.3 * i / 9) for i in range(10)]] + [(.090 + cos(q) * .020, .318 + sin(q) * .022) for q in [pi * (1.55 - 1.1 * i / 8) for i in range(9)]], GOLD + '~plain', .004, .02)
    for a, b in ((.62, .30), (.80, .42), (.70, .52)):
        p = V((cos(TAU * a) * .3, sin(TAU * a) * .3, b + .03))
        m.decal(t, (p.x, p.y, p.z), (-sin(TAU * a), cos(TAU * a), 0), (0, 0, 1), [(x, z) for x, z in star(0, 0, .022)][::-1], GOLD + '~plain', .004, .02)

@hat(8, 1500, clean=False)                               # headphones
def _(m):
    over(m, .0095, 'S#23262d~plain', 7, .252, .275, z=.02)
    over(m, .0200, 'T~cloth', 9, .249, .258, z=.02, lo=.75, hi=pi - .75, steps=12)
    for s in (-1, 1):
        m.box(s * .250, -.012, .030, .014, .026, .075, STEEL, .004)
        with m.at(s * .222, -.014, -.004, ry=s * pi / 2, rx=0):
            m.lathe([(.040, .002), (.072, .003), (.079, .014), (.079, .030), (.068, .046), (.046, .051), (.044, .047), (.0001, .047)], 'TS', 24)
            m.torus(0, 0, .003, .060, .0185, 'R#1d2026', 24, 8)
            m.torus(0, 0, .0505, .044, .0032, 'US', 24, 5)
            m.lathe([(.022, .047), (.021, .052), (.0001, .053)], 'US', 14)
        m.tube([(s * .262, -.012, .072), (s * .284, -.012, .030), (s * .270, -.012, .004)], .0070, STEEL, 6, 3)
    m.tube([(-.262, .030, -.030), (-.262, .110, -.075), (-.190, .200, -.110), (-.075, .245, -.112)], .0052, 'S#23262d~plain', 6, 5)
    puff(m, -.062, .247, -.112, .0165, 'R#1d2026', .10, 10, 6, 6, 1.3)

@hat(9, 1700)                                            # cowboy
def _(m):
    def f(u, k):
        a = TAU * u
        c = abs(cos(a))
        return V((cos(a) * mix(.200, .385 - .045 * k, k), -.012 + sin(a) * mix(.196, .345, k), .196 + .120 * c ** 2.4 * k ** 1.7 - .030 * (1 - c) * k + (.010 * k if sin(a) < 0 else 0)))
    brim(m, f, 36, 4, .012, 'TR~plain')
    m.light = -.30; m.tube([f(i / 40, 1) for i in range(40)], .0072, 'TR~plain', 6, 1, closed=True, soft=False)
    m.tube([f(i / 40, .90) + V((0, 0, .0066)) for i in range(40)], .0016, 'TR~plain', 3, 1, closed=True, soft=False); m.light = 0
    P = [(.186, .212, .206), (.255, .206, .202), (.330, .192, .196), (.395, .172, .184), (.425, .146, .162), (.428, .105, .125), (.415, .055, .078), (.408, .002, .004)]
    def g(u, v):
        z, w, d = along(P, v)[:3]
        a = TAU * u
        x, y = cos(a) * w, sin(a) * d
        k = sat((z - .24) / .16)
        x *= 1 - .36 * k * math.exp(-((y - .13) / .085) ** 2)                          # pinched in front
        z -= .052 * math.exp(-(x / .042) ** 2) * k * (1 if y < .15 else .6)            # the crease along the top
        return V((x, -.012 + y, z))
    m.grid(g, 28, 13, 'TR~plain', cap=(False, True))
    h = lambda u, k: V((cos(TAU * u) * (.2165 - .006 * k), -.012 + sin(TAU * u) * (.2115 - .006 * k), .202 + .040 * k))
    wall(m, h, .012, 36, 'UR~plain', 1)
    for i in range(9):
        a = .25 + i / 9
        with m.at(*h(a, .5), rz=TAU * a - pi / 2):
            m.lathe_y(0, 0, 0, [(.0165 if i == 0 else .0120, -.002), (.0160 if i == 0 else .0115, .004), (.007, .0065), (.0001, .0060)], STEEL, 10)

@hat(10, 1800)                                           # pirate's tricorne
def _(m):
    C = '#17191f~cloth'
    def f(u, k):
        a = TAU * u
        up = .5 - .5 * cos(3 * (a + pi / 2))
        up = up ** .8
        r = .204 + k * mix(.215, .058, up)
        return V((cos(a) * r, -.012 + sin(a) * r * .98, .180 + k * mix(.030, .165, up) + .03 * k * k * (1 - up)))
    brim(m, f, 48, 4, .011, C)
    m.tube([f(i / 48, 1) for i in range(48)], .0078, GOLD, 6, 1, closed=True, soft=False)
    m.grid(dome(.165, .010, .985, sz=1.13), 28, 6, C, cap=(False, True))
    y = .262
    with m.at(0, y, .262, rx=.18):
        for s in (-1, 1):
            m.tube([(s * -.062, .004, -.045), (s * .062, .004, .030)], .0072, IVORY, 6, 1)
            for e in (-1, 1):
                for q in (-1, 1):
                    m.ball(s * e * .063 + q * .004, .004, (.030 if e > 0 else -.045) + q * .007, .0085, IVORY, 0)
        puff(m, 0, .012, .012, .040, IVORY, .04, 14, 8, 2, 1, .52, .92)
        m.box(0, .014, -.040, .040, .022, .024, IVORY, .006)
        for s in (-1, 1):
            m.lathe_y(s * .015, .030, .010, [(.0110, -.004), (.0110, .003), (.0001, .003)], 'R#17191f', 10)
            m.box(s * .0065, .026, -.040, .0022, .003, .020, 'R#17191f')
        m.lathe_y(0, .032, -.010, [(.0052, -.003), (.0045, .002), (.0001, .002)], 'R#17191f', 3)
    for i, (l, q) in enumerate(((.30, 0), (.26, .18), (.24, -.15))):
        feather(m, (-.205, .075, .235), (-.55 - q, -.75, .52 + q * .8), (-.7, .5, .6), l, .085, 'T~cloth', .5, True)

@hat(11, 1300)                                           # party hat
def _(m):
    r = lambda z: .150 * (1 - (z - .188) / .43) + .003
    m.lathe([(r(z), z) for z in (.188, .26, .34, .42, .50, .575, .612)], 'T~plain', 28, 0, -.012)
    for k in range(3):                                   # a paper stripe winds up
        A, B, F = [], [], []
        for i in range(37):
            q = i / 36
            for dz, L in ((0, A), (.040 * (1 - q * .75), B)):
                z = .196 + q * .36 + dz
                a = TAU * (k / 3 + q * .85)
                L.append((cos(a) * (r(z) + .0022), -.012 + sin(a) * (r(z) + .0022), z))
        m.raw(A + B, [(i, i + 1, i + 38, i + 37) for i in range(36)], 'U~plain')
    for i in range(26):                                  # frill
        a = TAU * i / 26
        p = V((cos(a) * .148, -.012 + sin(a) * .148, .196))
        feather(m, p, (cos(a), sin(a), -.35), (0, 0, 1), .040, .036, GOLD + '~plain', .2)
    for i in range(22):                                  # tinsel on the tip
        q = V((cos(i * 2.4) * .8, sin(i * 2.4) * .8, .2 + (i % 5) * .3)).normalized()
        feather(m, (0, -.012, .600), q, (q.y, -q.x, .3), .070, .014, GOLD + '~plain', .5)
    m.tube([(s * x, y, z) for s, x, y, z in ((-1, .145, -.012, .195), (-1, .222, -.005, .05), (-1, .190, .030, -.12), (0, 0, .060, -.224), (1, .190, .030, -.12), (1, .222, -.005, .05), (1, .145, -.012, .195))], .0022, 'R#f8fafc', 4, 5)

def ear(m, s, tall, lean, bend=0.0, w=.046, d=.020, mat='TR~plain', inner='#f6b6c8~plain', base=(.098, -.012, .222)):
    x, y, z = s * base[0], base[1], base[2]
    P = [(x, y, z), (x + s * lean * .35, y - .004, z + tall * .36), (x + s * lean * .8, y - .006 + bend * .4, z + tall * (.72 - abs(bend) * .5)), (x + s * lean * 1.3, y + bend * 1.5, z + tall * (1 - abs(bend) * 2.4))]
    flat(m, P, [w * .55, w * 1.02, w * .92, .004], [d * .9, d, d * .8, .003], mat, 12, steps=4)
    flat(m, [(px, py + d * .42, pz + tall * .03) for px, py, pz in P], [w * .22, w * .62, w * .52, .002], [d * .62, d * .72, d * .5, .002], inner, 10, steps=4)

@hat(12, 1000)                                           # bunny ears
def _(m):
    over(m, .0095, 'T~cloth', 7, .247, .262, z=.03)
    ear(m, 1, .36, .045); ear(m, -1, .36, .045, .085)

@hat(13, 900)                                            # cat ears
def _(m):
    over(m, .0085, 'S#23262d~plain', 7, .247, .262, z=.03)
    for s in (-1, 1):
        P = [(s * .128, -.012, .205), (s * .146, -.014, .270), (s * .160, -.018, .335), (s * .168, -.020, .378)]
        flat(m, P, [.074, .058, .030, .004], [.022, .020, .012, .003], 'TR~plain', 12, (1, 0, -s * .55), 3)
        flat(m, [(x - s * .002, y + .012, z + .006) for x, y, z in P[:3]] + [(s * .163, -.008, .352)], [.044, .036, .018, .002], [.012, .012, .008, .002], '#f6b6c8~plain', 10, (1, 0, -s * .55), 3)
        for i in range(6):
            feather(m, (s * (.112 + i * .010), .012, .218 + .002 * i), (s * (i - 2) * .10, .16, 1), (0, 1, -.2), .050, .015, 'R#fdf6ee~plain', -.2)

@hat(14, 600)                                            # halo, moves by itself
def _(m):
    m.torus(0, 0, 0, .165, .0145, 'G#ffe56b', 36, 8)
    m.torus(0, 0, 0, .165, .0052, 'G#fffbe0', 36, 5)
    for i in range(12):
        a = TAU * i / 12
        feather(m, (cos(a) * .176, sin(a) * .176, 0), (cos(a), sin(a), 0), (0, 0, 1), .040 if i % 2 else .026, .014, 'G#ffe56b', 0)

@hat(15, 900, clean=False)                               # horns
def _(m):
    for s in (-1, 1):
        horn(m, [(s * .100, .050, .205), (s * .150, .055, .275), (s * .178, .075, .345), (s * .158, .110, .410), (s * .120, .140, .440)], .043, 'TS', 11, 20, .055, .62, 'S#1c1c22')
        m.torus(s * .108, .050, .214, .040, .011, 'S#1c1c22', 14, 6)

@hat(16, 1500)                                           # chef
def _(m):
    f = lambda u, k: V((cos(TAU * u) * (.232 + .010 * k), -.012 + sin(TAU * u) * (.226 + .010 * k), .125 + .140 * k + .010 * sin(TAU * u)))
    wall(m, f, .010, 36, '#f8fafc~cloth', 3)
    P = [(.255, .236, 0), (.290, .272, .4), (.350, .312, 1), (.410, .300, 1), (.448, .235, .9), (.458, .130, .5), (.452, .030, 0)]
    def g(u, v):
        z, r, k = along(P, v)[:3]
        a = TAU * u
        q = 1 + k * (.040 * cos(a * 11) + .05 * noise.noise(V((cos(a) * 1.6, sin(a) * 1.6, z * 6))))
        return V((cos(a) * r * q + .010 * k, -.012 + sin(a) * r * q, z + .018 * k * cos(a * 2 + .6)))
    m.grid(g, 66, 9, '#f8fafc~cloth', cap=(False, True))
    m.tube([f(i / 36, .10) for i in range(36)], .0062, 'T~cloth', 5, 1, closed=True, soft=False)
    t = m.surface()
    mark(m, t, oval(0, .200, .034, .034, 18), 'T~cloth', .003, .02)
    mark(m, t, star(0, .200, .024), '#f8fafc~cloth', .007, .02)

@hat(17, 1000)                                           # flower behind the ear
def _(m):
    with m.at(.196, .085, .150, rz=-1.02, rx=.30):
        for i in range(3):
            a = 2.6 + i * 1.1
            flat(m, [(0, -.010, 0), (cos(a) * .055, -.012, sin(a) * .055), (cos(a) * .110, -.026, sin(a) * .110)], [.008, .024, .002], [.004, .004, .002], '#2f9e44~leaf', 8, (-sin(a), 0, cos(a)), 3)
        for L, n, w, y, o in ((.082, 6, .037, 0, 0), (.056, 5, .029, .012, .4)):
            for i in range(n):
                a = TAU * i / n + o
                m.light = .10 if y else 0
                flat(m, [(cos(a) * .010, y, sin(a) * .010), (cos(a) * L * .55, y + .012, sin(a) * L * .55), (cos(a) * L, y + .004, sin(a) * L)], [.008, w, .010], [.005, .006, .003], 'T~plain', 8, (-sin(a), 0, cos(a)), 3)
        m.light = 0
        puff(m, 0, .022, 0, .021, 'S#ffcf33', .10, 12, 7, 9, 1, .7, 1)

@hat(18, 1900)                                           # santa
def _(m):
    S = [(0, -.012, .095, .222), (0, -.014, .180, .208), (.004, -.020, .275, .172), (.022, -.044, .365, .128), (.078, -.080, .420, .096), (.158, -.112, .404, .073), (.222, -.128, .330, .052), (.246, -.130, .245, .034), (.248, -.128, .205, .014)]
    n = 36
    R = [along(S, i / n) for i in range(n + 1)]
    m.tube([r[:3] for r in R], [max(.004, r[3] * (1 + .035 * sin(i * 1.2) * min(1, i / 12))) for i, r in enumerate(R)], 'T~cloth', 22, 1, soft=False)
    fur(m, lambda u: (cos(TAU * u) * .234, -.012 + sin(TAU * u) * .229, .118 + .010 * sin(TAU * u)), .034, nu=64, nv=8, amp=.26, q=38, sq=1.05)
    puff(m, .250, -.128, .168, .054, 'R#f6f3ec~plain', .30, 20, 11, 7)

@hat(19, 1800, clean=False)                              # viking
def _(m):
    f = dome(.100, .024, sz=1.05)
    m.grid(f, 32, 8, 'M#8f98a5', cap=(False, True))
    B = 'M#b98a45'
    wall(m, lambda u, k: V((cos(TAU * u) * .246, -.012 + sin(TAU * u) * .240, .092 + .044 * k)), .014, 36, B, 1)
    t = m.surface()
    for a in (0, pi / 2):
        P = [(cos(a) * cos(q) * .3, -.012 + sin(a) * cos(q) * .3, .04 + sin(q) * .3) for q in (.45, .8, 1.2, pi / 2, pi - 1.2, pi - .8, pi - .45)]
        m.strip(t, P, .034, B, .006, 4, 1)
    rivets(m, lambda u, v: V((cos(TAU * u) * .247, -.012 + sin(TAU * u) * .241, .114)), 0, 16, .0075, STEEL)
    m.lathe([(.022, .272), (.018, .286), (.008, .300), (.0001, .306)], B, 12, 0, -.012)
    flat(m, [(0, .232, .110), (0, .238, .060), (0, .240, .010), (0, .238, -.012)], [.026, .018, .020, .010], [.007, .007, .007, .005], B, 8, steps=3)
    for s in (-1, 1):
        horn(m, [(s * .215, -.012, .150), (s * .300, -.010, .172), (s * .352, .000, .245), (s * .338, .015, .345), (s * .300, .030, .410)], .048, IVORY, 12, 22, .040, .60, 'S#6d5a45')
        m.tube([(s * .212, -.012, .148), (s * .256, -.012, .156)], [.056, .052], B, 14, 1)
    fur(m, lambda u: (cos(TAU * u) * .232, -.012 + sin(TAU * u) * .226, .088), .020, 'R#7a5c3e~plain', 36, 6, .4, 40)

@hat(20, 1400)                                           # propeller cap, the blades are w_prop
def _(m):
    f = dome(.085, .022, sz=1.03)
    m.grid(f, 30, 8, lambda i, j: ('T~cloth', 'U~cloth')[(i // 5) % 2], cap=(False, True))
    t = m.surface()
    for k in range(6):
        seam(m, t, [f(k / 6, v) for v in (.03, .35, .7, .97)], .005, toward=None)
    m.tube(hoop(f, 0, 30), .0068, 'T~cloth', 5, 1, closed=True)
    def peak(u, k):
        a = pi / 2 + (u - .5) * 1.7
        return V((cos(a) * .228, -.012 + sin(a) * .224 + .095 * k * sin((u * .9 + .05) * pi) ** .6, .088 - .010 * k - .020 * ((u - .5) * 2) ** 2 * k))
    brim(m, peak, 16, 3, .010, 'T~cloth', closed=False)
    m.lathe([(.034, .262), (.030, .276), (.012, .286), (.009, .345), (.0001, .347)], 'S#facc15', 14, 0, -.012)

@wear('w_prop', 520)                                     # turns around the origin
def _(m):
    for s in (-1, 1):
        flat(m, [(0, 0, .002), (s * .06, 0, .004), (s * .18, 0, .006), (s * .275, 0, .004)], [.012, .030, .036, .018], [.006, .004, .004, .003], 'TS', 10, (0, 1, .45 * s), 3)
    m.lathe([(.020, -.010), (.022, .004), (.012, .016), (.0001, .019)], 'S#ef4444', 12)

@hat(21, 1000)                                           # hair bow
def _(m):
    bow(m, .118, .060, .262, .105, .110, 'T~cloth', tails=.10, rx=-.35, rz=-.30)
    t = m.surface()
    for x, z in ((.046, .262), (.070, .244), (.072, .284), (.164, .282), (.190, .262), (.166, .246)):
        mark(m, t, oval(x, z, .0095, .0095, 10), 'U~cloth', .003, .02)

@hat(22, 1400, clean=False)                              # antennae
def _(m):
    over(m, .0080, 'S#23262d~plain', 7, .247, .262, z=.03)
    for s in (-1, 1):
        a, b = V((s * .092, -.012, .272)), V((s * .150, .010, .450))
        d = (b - a).normalized(); x = d.orthogonal().normalized(); y = d.cross(x)
        m.tube([a + (b - a) * (i / 40) + (x * cos(i * 1.05) + y * sin(i * 1.05)) * .0105 for i in range(41)], .0026, STEEL, 4, 1, soft=False)
        m.lathe([(.014, .266), (.012, .280), (.0001, .282)], 'S#23262d~plain', 10, s * .092, -.012)
        m.ball(b.x, b.y, b.z + .022, .034, 'GT', 2)

def fedora(m, band, gems=False):
    def f(u, k):
        a = TAU * u
        return V((cos(a) * mix(.198, .315, k), -.012 + sin(a) * mix(.194, .322, k), .186 - .034 * k * sat(sin(a)) ** 1.3 + .040 * k ** 1.6 * sat(-sin(a)) + .016 * k * k * abs(cos(a))))
    brim(m, f, 36, 3, .010, 'T~cloth')
    m.light = -.25; m.tube([f(i / 40, 1) for i in range(40)], .0058, 'T~cloth', 5, 1, closed=True, soft=False); m.light = 0
    P = [(.176, .208, .203), (.235, .202, .199), (.300, .186, .194), (.350, .164, .184), (.372, .134, .158), (.370, .090, .115), (.360, .045, .060), (.356, .002, .003)]
    def g(u, v):
        z, w, d = along(P, v)[:3]
        a = TAU * u
        x, y, k = cos(a) * w, sin(a) * d, sat((z - .22) / .13)
        x *= 1 - .42 * k * math.exp(-((y - .15) / .075) ** 2)
        z -= .048 * math.exp(-(x / .050) ** 2) * k * sat(1 - ((y + .005) / .16) ** 2)
        return V((x, -.012 + y, z))
    m.grid(g, 28, 13, 'T~cloth', cap=(False, True))
    h = lambda u, k: V((cos(TAU * u) * (.2125 - .009 * k), -.012 + sin(TAU * u) * (.2070 - .005 * k), .192 + .046 * k))
    wall(m, h, .012, 36, band, 1)
    bow(m, .206, .010, .216, .030, .050, band, rz=-pi / 2)
    if gems:
        for i in range(9):
            a = .25 + (i - 4) * .058
            with m.at(*h(a, .5), rz=TAU * a - pi / 2):
                gem(m, 0, .002, 0, .0115 if i % 2 else .0085, 'S#fde047' if i % 2 else 'S#f8fafc', 6, None)
    else:
        for l, q in ((.150, 0), (.118, .25)):
            feather(m, (.204, -.018, .215), (.10, -.55 - q, 1 - q), (1, .2, .1), l, .040, ('#2563eb', '#f8fafc')[q > 0] + '~cloth', .35, True)

@hat(23, 1700)
def _(m): fedora(m, '#17191f~cloth')
@hat(24, 1700)
def _(m): fedora(m, '#17191f~cloth', True)
@wear('w_spark', 80)                                     # circles the sparkle fedora
def _(m):
    P = [(cos(TAU * i / 8) * (.034 if i % 2 == 0 else .010), 0, sin(TAU * i / 8) * (.034 if i % 2 == 0 else .010)) for i in range(8)] + [(0, .008, 0), (0, -.008, 0)]
    m.raw(P, [((i + 1) % 8, i, 8) for i in range(8)] + [(i, (i + 1) % 8, 9) for i in range(8)], 'GT', True)

# ---------------------------------------------------------------- hats 25-44
def fan(m, s, root, n, L, w, mat, a0=.05, a1=1.35, out=.32, lift=0.0, step=.016, fine=True, curl=.10):
    """feathers of a wing on the side of a helmet: from straight up round to the back"""
    for i in range(n):
        k = i / max(1, n - 1)
        a = mix(a0, a1, k)
        feather(m, (s * (root[0] + lift), root[1] - step * i * .9, root[2] + step * (n - i) * .30), (s * out, -sin(a), cos(a)), (s, .15, .1), L * (1 - .34 * k), w, mat, curl, fine)

def helm(m, f, mat, nu=32, nv=8, rim=None, z=.095):
    m.grid(f, nu, nv, mat, cap=(False, True))
    if rim:
        wall(m, lambda u, k: V((cos(TAU * u) * .247, -.012 + sin(TAU * u) * .241, z + .040 * k)), .015, 32, rim, 1)

def crystal(m, p, d, r, L, mat, seg=5):
    p, d = V(p), V(d).normalized()
    m.tube([p, p + d * L * .14, p + d * L * .70, p + d * L], [r * .74, r, r * .86, .0008], mat, seg, 1, soft=False)

def patch(m, pts_u, pts_v, f, mat, nu=14, nv=6):
    m.grid(lambda u, v: f(mix(*pts_u, u), mix(*pts_v, v)), nu, nv, mat, closed=False)

def follow(t, a, z, lift):
    """the point of the head's skin in the direction a (turns) at the height z"""
    o = V((cos(TAU * a), sin(TAU * a), 0))
    hit = t.ray_cast(V((0, -.012, z)) + o * .8, -o)[0]
    return (hit if hit else V((0, -.012, z)) + o * .10) + o * lift

def shadow(a, e, r=1.0):
    """the darkness inside the hood: smooth, in front of the nose"""
    return V((cos(TAU * a) * cos(e) * .212 * r, -.012 + sin(TAU * a) * cos(e) * .236 * r, -.012 + sin(e) * .222 * r))

@hat(25, 1300)                                           # shadow hood, the eyes are w_glare
def _(m):
    h = dome(-.215, .050, .985)
    def f(u, v):
        p = h(u, v)
        k = sat((-p.y + .10) / .34) * sat((p.z + .05) / .28)
        return p + V((0, -.085 * k * k, .055 * k)) + V((p.x, p.y, 0)) * .035 * noise.noise(V((p.x * 6, p.y * 6, p.z * 9)))
    nu, nv = 36, 14
    hole = lambda i, j: abs((i + .5) / nu - .25) < .155 and 1 <= j < 9
    m.grid(f, nu, nv, lambda i, j: None if hole(i, j) else 'T~cloth', cap=(False, True))
    e0, e1 = .25 - 5.5 / nu, .25 + 5.5 / nu
    edge = [f(e0, j / nv) for j in range(1, 10)] + [f(mix(e0, e1, i / 11), 9 / nv) for i in range(1, 11)] + [f(e1, j / nv) for j in range(9, 0, -1)] + [f(mix(e1, e0, i / 11), 1 / nv) for i in range(1, 11)]
    m.tube(edge, .0105, 'T~cloth', 6, 1, closed=True, soft=False)
    m.tube([p + V((p.x, p.y, 0)).normalized() * .010 for p in edge], .0050, GOLD, 5, 1, closed=True, soft=False)
    m.grid(lambda u, v: shadow(mix(-.03, .53, u), mix(-1.05, 1.30, v)), 18, 9, 'R#050507~plain', closed=False)
    def cowl(u, k):
        a = TAU * u
        return V((cos(a) * mix(.262, .185, k), -.020 + sin(a) * mix(.205, .180, k), mix(-.335, -.200, k) + .012 * sin(a * 5) * (1 - k)))
    wall(m, cowl, .010, 32, 'T~cloth', 3)
    m.lathe_y(0, .205, -.262, [(.026, -.012), (.028, .004), (.020, .010), (.0001, .011)], GOLD, 14)

@wear('w_glare', 80)
def _(m):
    t = m._part(lambda q: q.grid(lambda u, v: shadow(mix(-.03, .53, u), mix(-1.05, 1.30, v)), 18, 9, 'T', closed=False)).surface()
    for s in (-1, 1):
        mark(m, t, [(s * .040, .008), (s * .076, .000), (s * .118, .020), (s * .126, .042), (s * .084, .034)], 'GT', .006, .03)

@hat(26, 2200, clean=False)                              # winged helm
def _(m):
    f = dome(.095, .024, sz=1.08)
    helm(m, f, 'M#c5ccd8', rim='TM')
    m.tube([(0, cos(a) * .243 - .012, .04 + sin(a) * .250) for a in [mix(.30, 2.75, i / 14) for i in range(15)]], [.010 + .010 * sin(pi * i / 14) for i in range(15)], 'TM', 7, 1, soft=False)
    rivets(m, lambda u, v: V((cos(TAU * u) * .248, -.012 + sin(TAU * u) * .242, .115)), 0, 14, .0070, GOLD)
    flat(m, [(0, .232, .105), (0, .240, .060), (0, .240, .010)], [.020, .014, .010], [.006, .006, .005], 'TM', 8, steps=3)
    for s in (-1, 1):
        fan(m, s, (.236, .010, .105), 7, .300, .062, '#f4f6fa~plain', .02, 1.30, .34)
        fan(m, s, (.236, .014, .100), 6, .185, .050, '#dfe6f0~plain', .05, 1.35, .30, .012)
        with m.at(s * .246, .005, .118, ry=s * pi / 2):
            m.lathe([(.040, -.006), (.040, .008), (.028, .018), (.0001, .022)], GOLD, 16)

@hat(27, 1300)                                           # crystal crown
def _(m):
    path = lambda u, k: V((cos(TAU * u) * (.236 + .006 * k), -.012 + sin(TAU * u) * (.228 + .006 * k), .150 + .036 * k + .010 * sin(TAU * u)))
    wall(m, path, .009, 36, STEEL, 2)
    for k in (0, 1):
        m.tube([path(i / 32, k) for i in range(32)], .0052, STEEL, 5, 1, closed=True, soft=False)
    for i, L in enumerate((.085, .125, .155, .205, .155, .125, .085)):
        a = .25 + (i - 3) * .068
        p = path(a, .9); o = V((p.x, p.y + .012, 0)).normalized()
        crystal(m, p + V((0, 0, -.012)), o * .16 + V((0, 0, 1)), .0205 if i % 2 else .0165, L, 'GT' if i % 2 else 'TS')
        for s in (-1, 1):
            crystal(m, p + V((-o.y, o.x, 0)) * s * .020, o * .3 + V((-o.y, o.x, 0)) * s * .45 + V((0, 0, 1)), .0085, L * .42, 'S#eef8ff')
        with m.at(*p, rz=TAU * a - pi / 2):
            m.lathe_y(0, .002, -.014, [(.010, -.002), (.009, .005), (.0001, .008)], 'GT' if i == 3 else 'S#eef8ff', 6)

@hat(28, 1900, clean=False)                              # flame helm, the flames are w_flame
def _(m):
    f = dome(.075, .024, sz=1.02)
    helm(m, f, 'TM', rim='M#4a2a22', z=.072)
    for s in (-1, 1):
        flat(m, [(s * .232, .045, .095), (s * .240, .075, .010), (s * .215, .120, -.070), (s * .165, .160, -.125)], [.050, .052, .038, .010], [.010, .010, .009, .005], 'TM', 10, (0, 1, 0), 3)
        for k, (dy, L) in enumerate(((.055, .135), (.0, .175), (-.055, .140))):
            flat(m, [(s * .240, dy, .115), (s * .268, dy - .020, .115 + L * .45), (s * .258, dy - .055, .115 + L * .8), (s * .276, dy - .080, .115 + L)], [.026, .024, .013, .001], [.008, .008, .006, .001], ('GT', 'TM', 'GT')[k], 8, (0, 1, .3), 3)
    m.lathe([(.120, .222), (.108, .246), (.092, .252), (.088, .236)], 'M#4a2a22', 20, 0, -.012)
    m.lathe([(.088, .238), (.0001, .244)], 'G#ff7a1a', 20, 0, -.012)
    t = m.surface()
    mark(m, t, [(0, .098), (.030, .118), (.036, .150), (.018, .178), (.014, .156), (.002, .212), (-.016, .160), (-.022, .182), (-.036, .146), (-.028, .114)], 'G#ff8a1f', .006, .02)
    mark(m, t, [(0, .106), (.015, .122), (.014, .142), (.002, .172), (-.012, .142), (-.013, .120)], 'G#ffe27a', .010, .02)
    rivets(m, lambda u, v: V((cos(TAU * u) * .248, -.012 + sin(TAU * u) * .242, .092)), 0, 14, .0072, GOLD)

@hat(29, 1500)                                           # frost horns
def _(m):
    path = lambda u, k: V((cos(TAU * u) * .240, -.012 + sin(TAU * u) * .232, .130 + .032 * k))
    wall(m, path, .009, 32, 'M#cfe3f2', 1)
    for s in (-1, 1):
        rows = [(s * .175, .020, .165), (s * .262, .025, .205), (s * .318, .040, .290), (s * .312, .070, .385), (s * .268, .095, .455)]
        horn(m, rows, .044, 'S#a9e2fa', 6, 14, .09, .62, 'G#e4f9ff')
        for i, (x, z, L, q) in enumerate(((.190, .180, .110, .1), (.215, .165, .085, .9), (.160, .185, .095, -.4), (.268, .235, .075, 1.3), (.300, .300, .060, 1.6))):
            crystal(m, (s * x, .040, z), (s * q, .30, 1), .0135, L, 'G#c5f1ff' if i % 2 else 'S#e6f7ff')
    for i in range(5):
        a = .25 + (i - 2) * .050
        p = path(a, 0)
        crystal(m, p, V((p.x, p.y, 0)).normalized() * .2 + V((0, 0, -1)), .0085, .034 + .022 * (i % 2 == 0), 'S#d3f1ff')
    with m.at(0, .222, .146):
        gem(m, 0, 0, 0, .017, 'GT', 8, STEEL)

@hat(30, 2300, clean=False)                              # royal helm
def _(m):
    f = dome(.080, .024, sz=1.08)
    helm(m, f, GOLD, rim='M#b0672c', z=.080)
    for a in (.0, .125, .375, .5, .625, .875):
        m.tube([f(a, v) for v in (.05, .3, .6, .9)], .0060, 'M#b0672c', 5, 3)
    m.tube([(0, cos(a) * .250 - .012, .04 + sin(a) * .256) for a in [mix(.45, 2.95, i / 14) for i in range(15)]], .0165, GOLD, 8, 1, soft=False)
    for i in range(17):
        a = mix(.55, 3.05, i / 16)
        o = V((0, cos(a), sin(a)))
        for s in (-1, 1):
            m.light = -.06 * (i % 2); feather(m, (s * .008, o.y * .255 - .012, .04 + o.z * .262), o + V((s * .16, -.55, .05)), (s, .3, .1), .135 - .040 * abs(i / 16 - .45), .050, 'T~cloth', .15, True); m.light = 0
    for s in (-1, 1):
        flat(m, [(s * .236, .050, .090), (s * .240, .070, .010), (s * .222, .100, -.070), (s * .190, .120, -.120)], [.040, .046, .036, .008], [.009, .009, .008, .005], GOLD, 10, (0, 1, 0), 3)
        with m.at(s * .248, .046, .070, ry=s * pi / 2):
            m.lathe([(.019, -.004), (.019, .006), (.008, .010), (.0001, .010)], 'M#b0672c', 12)
    with m.at(0, .228, .102):
        gem(m, 0, .002, 0, .022, 'S#d91f2e', 8)
    rivets(m, lambda u, v: V((cos(TAU * u) * .248, -.012 + sin(TAU * u) * .242, .100)), 0, 12, .0072, GOLD, .32, 1.18)

def feather_helm(m, metal, rim, c1, c2, sign):
    f = dome(.085, .024, sz=1.05)
    helm(m, f, metal, rim=rim, z=.082)
    m.tube([(0, cos(a) * .243 - .012, .04 + sin(a) * .244) for a in [mix(.35, 2.6, i / 12) for i in range(13)]], .0105, rim, 7, 1, soft=False)
    flat(m, [(0, .232, .100), (0, .242, .055), (0, .243, .005), (0, .240, -.018)], [.026, .017, .017, .006], [.007, .007, .007, .004], rim, 8, steps=3)
    for s in (-1, 1):
        fan(m, s, (.236, .022, .100), 8, .360, .066, c1, -.12, 1.42, .46)
        fan(m, s, (.236, .026, .096), 7, .230, .056, c2, -.05, 1.42, .40, .013)
        fan(m, s, (.236, .030, .092), 5, .120, .044, c1, .05, 1.35, .34, .024)
        flat(m, [(s * .250, .066, .098), (s * .262, .030, .124), (s * .262, -.030, .128), (s * .250, -.075, .110)], [.010, .030, .026, .006], [.008, .013, .012, .005], rim, 10, (0, 0, 1), 3)
        flat(m, [(s * .236, .060, .085), (s * .238, .080, .010), (s * .212, .118, -.060)], [.034, .034, .006], [.008, .008, .005], metal, 10, (0, 1, 0), 3)
    sign(m)

@hat(31, 2300, clean=False)                              # storm wings
def _(m):
    def bolt(m):
        mark(m, m.surface(), [(.016, .215), (-.022, .160), (-.002, .160), (-.018, .112), (.026, .172), (.004, .172)], 'G#bfe9ff', .006, .02)
    feather_helm(m, 'TM', GOLD, '#bae6fd~plain', '#7cc4ee~plain', bolt)

@hat(32, 2300, clean=False)                              # angel wings
def _(m):
    def sun(m):
        t = m.surface()
        mark(m, t, star(0, .168, .042, .5, 8), 'S#ffffff', .006, .02); mark(m, t, oval(0, .168, .015, .015, 12), 'GT', .010, .02)
    feather_helm(m, GOLD, 'M#e9edf3', '#fbfbf8~plain', '#eef1f6~plain', sun)

@hat(33, 2500, clean=False)                              # dragon
def _(m):
    f = dome(.070, .022, sz=1.04)
    m.grid(f, 26, 7, 'T~plain', cap=(False, True))
    for j in range(5):                                   # scales, each row over the next one down
        v = .06 + j * .165
        n = max(6, round(22 * cos(v * 1.45)))
        for i in range(n):
            a = (i + .5 * (j % 2)) / n
            p, q = f(a, v + .15), f(a, max(0, v - .04))
            o = V((p.x, p.y + .012, max(0, p.z - .04))).normalized()
            m.light = .10 * noise.noise(p * 30) - .10 * (i % 2); feather(m, p + o * .005, q - p + o * .012, o, .072, .070, 'TS', -.12, False, False); m.light = 0
    for i in range(7):                                   # spikes from front to back
        a = mix(1.00, 2.95, i / 6)
        o = V((0, cos(a), sin(a)))
        L = .050 + .055 * sin(pi * (i + 1) / 8)
        flat(m, [V((0, -.012, .04)) + o * .225, V((0, -.012, .04)) + o * (.225 + L * .6) + V((0, -.010, 0)), V((0, -.012, .04)) + o * (.225 + L) + V((0, -.030, 0))], [.030, .018, .001], [.009, .006, .001], 'S#8a1f1f', 8, (0, -sin(a), cos(a)), 2)
    for s in (-1, 1):
        horn(m, [(s * .110, .030, .222), (s * .165, -.020, .295), (s * .200, -.110, .345), (s * .205, -.200, .350), (s * .190, -.265, .385)], .040, IVORY, 9, 18, .05, .62, 'S#4a3a2c')
        horn(m, [(s * .215, -.030, .130), (s * .285, -.070, .155), (s * .320, -.150, .175)], .024, IVORY, 7, 10, .05, .7, 'S#4a3a2c')
        flat(m, [(s * .030, .205, .142), (s * .090, .195, .172), (s * .165, .150, .190), (s * .205, .095, .215)], [.013, .020, .016, .002], [.014, .018, .014, .002], 'TS', 8, (0, 0, 1), 3)       # brow over the dragon's eye
        mark(m, m.surface(), [(s * .062, .128), (s * .098, .124), (s * .128, .142), (s * .096, .150), (s * .070, .144)], 'G#ffd23f', .010, .03)
    for i in range(11):                                  # upper teeth round the edge
        a = .25 + (i - 5) * .036
        p = f(a, 0)
        L = .050 if i in (2, 8) else .026
        m.tube([p + V((0, 0, .010)), p + V((0, .004, -L * .5)), p + V((0, 0, -L))], [.0095, .0070, .0006], IVORY, 6, 1)
    m.tube([f(i / 32, 0) for i in range(32)], .0095, 'T~plain', 6, 1, closed=True, soft=False)

@hat(34, 2600, clean=False)                              # knight
def _(m):
    f = dome(-.200, .046, .985, sz=1.02)
    m.grid(f, 32, 13, 'M#aab2bf', cap=(False, True))
    def neck(u, k):
        a = TAU * u
        return V((cos(a) * mix(.225, .168, k), -.012 + sin(a) * mix(.200, .160, k), mix(-.315, -.190, k)))
    for lo, hi in ((0, .42), (.34, .74), (.66, 1.05)):
        wall(m, lambda u, k: neck(u, mix(lo, hi, k)) * 1.0 + V((cos(TAU * u), sin(TAU * u), 0)) * .007 * (1 - k), .008, 28, 'M#9aa3b1', 1)
    def visor(u, v):
        a, z = mix(.055, .445, u), mix(-.150, .118, v)
        o = V((cos(TAU * a), sin(TAU * a), 0))
        k = sat(1 - abs((a - .25) / .195)) ** 1.1
        return V((0, -.012, z)) + V((o.x * .268, o.y * .262, 0)) * sqrt(max(.05, 1 - ((z - .02) / .30) ** 2)) + V((0, .070 * k * (1 - abs((z + .005) / .15) ** 1.4), 0))
    m.grid(visor, 20, 9, 'M#c3cad4', closed=False)
    ring = [visor(0, j / 9) for j in range(10)] + [visor(i / 20, 1) for i in range(1, 20)] + [visor(1, 1 - j / 9) for j in range(10)] + [visor(1 - i / 20, 0) for i in range(1, 20)]
    m.tube(ring, .0070, 'M#8b94a2', 5, 1, closed=True, soft=False)
    t = m.surface()
    for s in (-1, 1):
        slit = [(s * .022, .030), (s * .150, .036), (s * .150, .056), (s * .022, .048)]
        mark(m, t, [(x * 1.0 + s * d, z + e) for (x, z), d, e in zip(slit, (-.008, .008, .008, -.008), (-.008, -.008, .008, .008))], GOLD, .004, .03)
        mark(m, t, slit, 'R#08090c', .0065, .03)
        for i in range(4):
            for j in range(2):
                mark(m, t, oval(s * (.040 + i * .026), -.040 - j * .034 - i * .004, .0070, .0070, 8), 'R#08090c', .004)
        with m.at(s * .272, -.005, .055, ry=s * pi / 2):
            m.lathe([(.030, -.012), (.030, .006), (.022, .013), (.008, .014), (.0001, .013)], GOLD, 14)
    m.strip(t, [(0, 1, -.135), (0, 1, 0), (0, 1, .115)], .010, GOLD, .005, 4, 1, toward=(0, -1, 0))
    m.tube([(0, cos(a) * .262 - .012, .04 + sin(a) * .262) for a in [mix(.55, 2.6, i / 12) for i in range(13)]], .0095, 'M#8b94a2', 7, 1, soft=False)
    m.lathe([(.020, .285), (.024, .300), (.016, .330), (.0001, .332)], GOLD, 12, 0, -.080)
    for i in range(15):
        k = i / 14
        q = (i * 7 % 15) / 14 - .5
        m.light = -.08 * (i % 3); feather(m, (0, -.080, .322), (q * .62, -.45 - .75 * k, 1 - .62 * k), (q * .6, -.4, 1), .30 - .05 * abs(q), .070, 'T~cloth', .55, True); m.light = 0

@hat(35, 2400, clean=False)                              # samurai
def _(m):
    f = dome(.085, .026, sz=1.10)
    D = 'M#3a4356'
    m.grid(lambda u, v: V((0, -.012, .04)) + (f(u, v) - V((0, -.012, .04))) * (1 + (.030 if round(u * 32) % 4 == 0 else 0) * (1 - v)), 32, 7, D, cap=(False, True))
    m.lathe([(.034, .286), (.030, .298), (.018, .302), (.012, .312), (.0001, .312)], GOLD, 14, 0, -.012)
    for j in range(4):                                   # neck guard in lames, laced with cords
        def lame(u, k, j=j):
            a = pi / 2 + .98 + (TAU - 1.96) * u
            r = .246 + .020 * j + .026 * (1 - k)
            return V((cos(a) * r, -.012 + sin(a) * r * .98, .088 - .044 * j + .046 * k - .012 * (1 - k)))
        wall(m, lame, .007, 24, 'S#1d2433~plain', 1, closed=False)
        for i in range(11):
            p = lame((i + .5) / 11, .20); q = lame((i + .5) / 11, .85); o = V((p.x, p.y, 0)).normalized()
            m.tube([p + o * .004, q + o * .004], .0052, 'T~cloth', 4, 1)
    for s in (-1, 1):                                    # turned-back flaps
        flat(m, [(s * .205, .125, .130), (s * .262, .110, .128), (s * .310, .070, .122)], [.030, .036, .024], [.006, .006, .004], 'S#1d2433~plain', 10, (0, 0, 1), 3)
        with m.at(s * .272, .118, .128, rz=-s * .45):
            m.lathe_y(0, 0, 0, [(.017, -.002), (.017, .005), (.010, .007), (.0001, .006)], GOLD, 12)
    def peak(u, k):
        a = pi / 2 + (u - .5) * 1.8
        return V((cos(a) * (.238 + .055 * k), -.012 + sin(a) * (.232 + .055 * k), .108 - .030 * k))
    brim(m, peak, 16, 2, .008, 'S#1d2433~plain', closed=False)
    m.tube([peak(i / 16, 1) for i in range(17)], .0055, GOLD, 5, 1, soft=False)
    H = [(cos(a) * .165, .245 + .010 * abs(cos(a)), .315 + sin(a) * .150) for a in [mix(pi * .86, TAU + pi * .14, i / 16) for i in range(17)]]      # golden crescent
    flat(m, H, [.004 + .020 * sin(pi * i / 16) ** .8 for i in range(17)], [.0045] * 17, GOLD, 8, (0, 0, 1), 1)
    with m.at(0, .238, .150):
        gem(m, 0, .004, 0, .022, 'TS', 8)
    for s in (-1, 1):
        m.tube([(s * .222, .040, .080), (s * .205, .070, -.060), (s * .120, .100, -.180), (0, .120, -.224)], .0075, 'T~cloth', 5, 4)

@hat(36, 2300)                                           # pumpkin head
def _(m):
    def f(u, v):
        a, e = TAU * u, (v - .5) * pi * .985
        k = abs(cos(a * 5)) ** .55
        r = .238 + .074 * k * cos(e) ** .6
        return V((cos(a) * r * cos(e) ** .62, -.006 + sin(a) * r * .95 * cos(e) ** .62, .015 + (.238 + .012 * k) * sin(e) - .050 * (1 - cos(e)) ** 3 * (1 if e > 0 else -1)))
    m.grid(f, 60, 12, 'S#e8741c~plain', cap=(True, True))
    m.tube([(0, -.006, .200), (.004, -.010, .260), (.022, -.018, .305), (.055, -.020, .330)], [.044, .026, .021, .025], '#6f7a35~bark', 7, 4)
    m.tube([(.020, -.030, .235), (.090, -.040, .275), (.150, -.030, .245), (.150, .000, .215), (.120, -.010, .222)], .0052, '#5c8a35~plain', 5, 5)
    flat(m, [(-.015, -.020, .232), (-.085, -.010, .252), (-.165, .010, .222)], [.012, .058, .004], [.004, .006, .002], '#4f9a3a~leaf', 10, (0, 1, 0), 3)
    t = m.surface()
    eye_ = lambda s, g: [(s * (.036 - g), -.004 - g), (s * (.132 + g * 1.4), -.004 - g), (s * (.092), .078 + g * 1.7)]
    M = [(-.150, -.072), (-.108, -.086), (-.092, -.066), (-.060, -.092), (-.020, -.098), (-.008, -.074), (.020, -.074), (.032, -.098), (.070, -.090), (.092, -.066), (.110, -.086), (.150, -.072), (.118, -.132), (.066, -.158), (.052, -.134), (.022, -.136), (.012, -.164), (-.040, -.162), (-.052, -.138), (-.080, -.140), (-.100, -.146)]
    for g, mt, lift in ((.010, '#4a1a05~plain', .004), (0, 'G#ffcf3d', .009)):
        for s in (-1, 1):
            mark(m, t, eye_(s, g), mt, lift, .03)
        mark(m, t, [(-.018 - g, -.050 - g * .7), (.018 + g, -.050 - g * .7), (0, -.012 + g)], mt, lift, .03)
        mark(m, t, [(x * (1 + g * 5), -.112 + (z + .112) * (1 + g * 16)) for x, z in M], mt, lift + .004, .016)

@hat(37, 1200, clean=False)                              # tiara
def _(m):
    arc = lambda u, z: V((cos(pi * u) * .246, -.012 + sin(pi * u) * .238, z))
    top = lambda u: .150 + .095 * max(0, sin(pi * u)) ** 3
    m.tube([arc(i / 28, .146 + .018 * sin(pi * i / 28)) for i in range(29)], .0072, GOLD, 6, 1, soft=False)
    m.tube([arc(.14 + .72 * i / 24, top(.14 + .72 * i / 24) + .014 * abs(cos(i / 24 * pi * 5))) for i in range(25)], .0050, GOLD, 5, 1, soft=False)
    for i in range(9):
        u = .18 + .64 * i / 8
        lo, hi = arc(u, .160), arc(u, top(u) + .006)
        for s in (-1, 1):
            m.tube([lo, lo.lerp(hi, .5) + V((s * .012, 0, 0)), hi], .0026, GOLD, 4, 3)
        with m.at(*lo.lerp(hi, .5), rz=pi * u - pi / 2):
            gem(m, 0, .001, 0, .017 if i == 4 else .0095, 'TS' if i % 2 == 0 else 'S#f7fbff', 8, GOLD if i == 4 else None)
        m.ball(hi.x, hi.y, hi.z + .006, .0075, 'S#fbf8f0', 1)

@hat(38, 900)                                            # traffic cone
def _(m):
    m.box(0, -.012, .196, .50, .50, .026, 'R#e2601a~plain', .012, 2)
    m.box(0, -.012, .218, .42, .42, .014, 'R#e2601a~plain', .010, 2)
    r = lambda z: .172 - (z - .225) * .33
    Z = [.226, .275, .30, .355, .40, .455, .50, .595, .622]
    for i, (a, b) in enumerate(zip(Z, Z[1:])):
        w = i in (2, 4)
        m.lathe([(r(a) + (.002 if w else 0), a), (r(b) + (.002 if w else 0), b)], 'S#f3f4f1' if w else 'S#f0701e', 24, 0, -.012)
    m.lathe([(r(.622), .622), (r(.622) * .6, .630), (.018, .622), (.0001, .60)], 'S#c9550f', 24, 0, -.012)

@hat(39, 1700, clean=False)                              # space helmet: ring and gear, the glass is w_bubble
def _(m):
    m.lathe([(.248, -.330), (.268, -.322), (.272, -.300), (.262, -.286), (.262, -.268), (.246, -.258), (.226, -.262), (.226, -.330)], 'TS', 36, 0, -.012)
    m.lathe([(.2735, -.306), (.2760, -.302), (.2760, -.292), (.2700, -.288)], STEEL, 36, 0, -.012)
    for i in range(14):
        a = TAU * (i + .5) / 14
        with m.at(cos(a) * .262, -.012 + sin(a) * .262, -.277, rz=a - pi / 2):
            m.lathe_y(0, 0, 0, [(.0080, -.002), (.0072, .004), (.0001, .006)], STEEL, 6)
    for s in (-1, 1):
        with m.at(s * .318, -.020, .010, ry=s * pi / 2):
            m.lathe([(.062, -.022), (.066, -.006), (.066, .014), (.052, .028), (.030, .030), (.0001, .028)], 'S#eef1f5', 20)
            m.torus(0, 0, .016, .060, .0065, 'TS', 20, 6)
        m.tube([(s * .322, -.080, -.010), (s * .345, -.140, -.110), (s * .290, -.200, -.230), (s * .200, -.225, -.300)], .0155, 'R#5b6472~plain', 8, 5)
    m.tube([(.336, -.020, .070), (.350, -.020, .180), (.346, -.018, .235)], .0045, STEEL, 5, 3); m.ball(.346, -.018, .245, .0125, 'G#ff5a4d', 1)
    m.box(-.350, .012, .062, .036, .062, .040, 'S#eef1f5', .008, 2); m.lathe_y(-.350, .044, .082, [(.0145, -.004), (.0150, .004), (.0001, .007)], 'G#fff2c2', 12)

@wear('w_bubble', 900)
def _(m):
    m.grid(lambda u, v: V((cos(TAU * u) * cos(mix(-.95, 1.54, v)) * .325, -.012 + sin(TAU * u) * cos(mix(-.95, 1.54, v)) * .318, .018 + sin(mix(-.95, 1.54, v)) * .332)), 32, 12, 'W#dff2ff', cap=(False, True))

@hat(40, 1700)                                           # ninja
def _(m):
    f, t = dome(.088, .014), face(m)
    fold = lambda p, k=.012: p + V((p.x, p.y + .012, 0)).normalized() * k * noise.noise(V((p.x * 9, p.y * 9, p.z * 26)))
    m.grid(lambda u, v: fold(f(u, v)), 30, 7, 'T~cloth', cap=(False, True))
    m.grid(lambda u, v: fold(follow(t, u, mix(-.262, -.036 + (.055 if sin(TAU * u) < .1 else 0), v), .014 + .012 * sat(1 - abs(sin(TAU * u)) * 3))), 36, 9, 'T~cloth')
    m.tube([fold(follow(t, i / 30, -.036 + (.055 if sin(TAU * i / 30) < .1 else 0), .016 + .012 * sat(1 - abs(sin(TAU * i / 30)) * 3))) for i in range(30)], .0075, 'T~cloth', 5, 1, closed=True, soft=False)
    g = lambda u, k: V((cos(TAU * u) * .2360, -.012 + sin(TAU * u) * .2290, .094 + .046 * k))
    m.light = -.22; wall(m, g, .010, 34, 'T~cloth', 2); m.light = 0
    patch(m, (.25 - .085, .25 + .085), (.10, .90), lambda u, k: g(u, k) + V((cos(TAU * u), sin(TAU * u), 0)) * .0045, STEEL, 10, 2)
    rivets(m, lambda u, v: g(u, .5) + V((cos(TAU * u), sin(TAU * u), 0)) * .0045, 0, 2, .0062, 'M#6b7482', .178, .322)
    mark(m, m.surface(), star(0, .117, .015, .42, 4), 'M#6b7482', .003, .02)
    puff(m, 0, -.252, .116, .027, 'T~cloth', .12, 10, 6, 3, 1.1, .8, 1)
    m.light = -.10
    ribbon(m, [(-.006, -.262, .112), (-.060, -.330, .090), (-.085, -.390, .010), (-.140, -.440, -.045)], [.024, .040, .050, .056], (0, .3, 1), 'T~cloth')
    ribbon(m, [(.006, -.262, .112), (.040, -.340, .060), (.085, -.380, -.030), (.095, -.430, -.110)], [.024, .040, .050, .056], (0, .3, 1), 'T~cloth')
    m.light = 0

@hat(41, 2100, clean=False)                              # gear top hat, the turning gear is w_gear
def _(m):
    C, B = '#6a4327~plain', 'M#c77d3e'
    def f(u, k):
        a = TAU * u
        r = mix(.196, .310, k)
        return V((cos(a) * r, -.012 + sin(a) * r * 1.03, .214 + .044 * k ** 2 * abs(cos(a)) ** 1.6))
    brim(m, f, 34, 3, .011, C)
    m.tube([f(i / 34, 1) for i in range(34)], .0070, B, 6, 1, closed=True, soft=False)
    m.lathe([(.206, .208), (.202, .240), (.194, .34), (.194, .44), (.200, .52), (.210, .585), (.209, .594), (.194, .600), (.0001, .602)], C, 30, 0, -.012)
    for a, b in ((.300, .330), (.560, .580)):
        m.lathe([(.2020, a), (.2035, a + .004), (.2055 if a > .4 else .2005, b - .004), (.190, b)], B, 30, 0, -.012)
    rivets(m, lambda u, v: V((cos(TAU * u) * .2020, -.012 + sin(TAU * u) * .2020, .315)), 0, 16, .0065, 'M#e9c98a')
    g = lambda u, k: V((cos(TAU * u) * .214, -.012 + sin(TAU * u) * .214, .222 + .034 * k))
    wall(m, g, .010, 30, 'R#2a1c12~plain', 1)
    for s in (-1, 1):                                    # goggles
        with m.at(s * .070, .200, .245, rz=-s * .34, rx=.12):
            m.lathe_y(0, 0, 0, [(.056, -.020), (.058, .010), (.053, .024), (.046, .026), (.044, .016)], B, 18)
            m.lathe_y(0, .014, 0, [(.045, 0), (.030, .006), (.0001, .009)], 'TS', 18)
    m.tube([(-.016, .220, .246), (0, .226, .250), (.016, .220, .246)], .0075, B, 6, 2)
    m.tube([(-.206, -.040, .345), (-.236, -.045, .400), (-.236, -.050, .500), (-.214, -.055, .548)], .0125, B, 8, 4)
    m.lathe_y(-.090, .172, .440, [(.030, -.010), (.032, .006), (.028, .010), (.0001, .010)], B, 14); m.lathe_y(-.090, .183, .440, [(.025, -.001), (.0001, .001)], 'S#f4ecd6', 14)
    m.tube([(-.090, .186, .440), (-.078, .186, .456)], .0020, 'S#b91c1c', 4, 1)

@wear('w_gear', 620, clean=False)                        # turns around the axis that looks to the front
def _(m):
    n = 12
    P = []
    for i in range(n * 4):
        P.append((cos(TAU * (i + .5) / (n * 4)) * (.082 if i % 4 in (1, 2) else .066), sin(TAU * (i + .5) / (n * 4)) * (.082 if i % 4 in (1, 2) else .066)))
    N = len(P)
    m.raw([(x, y, z) for y in (-.006, .006) for x, z in P] + [(x * .55, y, z * .55) for y in (-.006, .006) for x, z in P], [f for i in range(N) for j in ((i + 1) % N,) for f in ((i + N, j + N, j, i), (i + N, i + 3 * N, j + 3 * N, j + N), (i, j, j + 2 * N, i + 2 * N), (i + 3 * N, i + 2 * N, j + 2 * N, j + 3 * N))], 'M#e0ad4b')
    for i in range(3):
        a = TAU * i / 6
        m.tube([(cos(a) * .040, 0, sin(a) * .040), (-cos(a) * .040, 0, -sin(a) * .040)], .0060, 'M#e0ad4b', 5, 1)
    m.lathe_y(0, 0, 0, [(.018, -.010), (.019, .008), (.010, .013), (.0001, .013)], 'M#8d5a2b', 10)

@hat(42, 1500, clean=False)                              # dark crown
def _(m):
    D = 'M#3b3d49'
    path = lambda u, k: V((cos(TAU * u) * (.236 + .008 * k), -.012 + sin(TAU * u) * (.228 + .008 * k), .118 + .050 * k + .010 * sin(TAU * u)))
    wall(m, path, .010, 36, D, 2)
    for i in range(10):
        a = .25 + i / 10
        p = path(a, .8); o = V((p.x, p.y + .012, 0)).normalized()
        L = (.215, .165, .120, .105, .100, .115, .100, .105, .120, .165)[i]
        flat(m, [p, p + o * .034 + V((0, 0, L * .40)), p + o * .020 + V((0, 0, L * .75)), p - o * .012 + V((0, 0, L))], [.022, .018, .010, .0008], [.010, .009, .006, .0008], D, 6, (-o.y, o.x, 0), 3)
        q = path(a + .05, .5); w = V((q.x, q.y + .012, 0)).normalized()
        with m.at(*(q + w * .001), rz=TAU * (a + .05) - pi / 2):
            m.lathe_y(0, 0, 0, [(.0105, -.003), (.0090, .004), (.0001, .008)], 'GT', 4)
    with m.at(*path(.25, .5)):
        gem(m, 0, .020, 0, .028, 'GT', 6, 'M#6a6d7c')
    for k in (0, 1):
        m.tube([path(i / 32, k) for i in range(32)], .0058, 'M#6a6d7c', 5, 1, closed=True, soft=False)

@hat(43, 1700)                                           # witch
def _(m):
    def f(u, k):
        a = TAU * u
        r = mix(.196, .400, k)
        return V((cos(a) * r, -.012 + sin(a) * r, .206 - .055 * k * k + .026 * k * sin(2 * a + .8) + .014 * k * sin(5 * a)))
    brim(m, f, 38, 4, .010, 'T~cloth')
    m.light = -.25; m.tube([f(i / 38, 1) for i in range(38)], .0055, 'T~cloth', 5, 1, closed=True, soft=False); m.light = 0
    S = [(0, -.012, .196, .208), (0, -.016, .270, .176), (.004, -.030, .360, .134), (-.004, -.055, .440, .102), (-.034, -.080, .505, .074), (-.086, -.092, .540, .050), (-.140, -.098, .512, .030), (-.172, -.100, .462, .012), (-.180, -.100, .436, .002)]
    n = 32
    R = [along(S, i / n) for i in range(n + 1)]
    m.tube([r[:3] for r in R], [max(.0016, r[3] * (1 + .050 * sin(i * 1.45 + .5) * min(1, i / 6))) for i, r in enumerate(R)], 'T~cloth', 22, 1, soft=False)
    m.lathe([(.212, .216), (.2125, .222), (.190, .266), (.182, .268)], '#15161c~cloth', 32, 0, -.012)
    with m.at(0, .196, .243, rx=.46):
        c = [(-.036, 0, -.028), (.036, 0, -.028), (.036, 0, .028), (-.036, 0, .028)]
        for a, b in zip(c, c[1:] + c[:1]):
            m.tube([a, b], .0062, GOLD, 5, 1)
    t = m.surface()
    m.light = -.18; mark(m, t, [(.050, .318), (.102, .330), (.094, .378), (.046, .366)], 'U~cloth', .004, .02); m.light = 0
    for a, b in (((.056, .322), (.056, .306)), ((.080, .328), (.082, .312)), ((.098, .346), (.112, .348)), ((.094, .366), (.108, .372)), ((.062, .368), (.058, .384))):
        m.strip(t, [(a[0], 1, a[1]), (b[0], 1, b[1])], .0040, '#f3e6c8~plain', .007, 2, 1, toward=(0, -1, 0))
    m.tube([(-.176, -.100, .440), (-.178, -.100, .405)], .0020, GOLD, 4, 1)
    mark_z = star(0, 0, .026)
    m.raw([(-.178 + x, -.100, .382 + z) for x, z in mark_z] + [(-.178, -.093, .382), (-.178, -.107, .382)], [((i + 1) % 10, i, 10) for i in range(10)] + [(i, (i + 1) % 10, 11) for i in range(10)], GOLD, True)

@hat(44, 2200)                                           # pharaoh
def _(m):
    f = dome(-.060, .030, .985, sz=1.02)
    nu, nv = 36, 14
    hole = lambda i, j: abs((i + .5) / nu - .25) < .195 and j < 5
    def g(u, v):                                         # the cloth widens over the ears
        p = f(u, v)
        k = sat((.16 - p.z) / .22)
        return V((p.x * (1 + .16 * k), p.y, p.z))
    m.grid(g, nu, nv, lambda i, j: None if hole(i, j) else ('T~cloth', GOLD + '~plain')[j % 2], cap=(False, True))
    wall(m, lambda u, k: V((cos(TAU * u) * .2500, -.012 + sin(TAU * u) * .2440, .088 + .036 * k)), .010, 34, GOLD, 1)
    for s in (-1, 1):                                    # the two lappets on the chest
        P = [(s * .262, .030, .095), (s * .268, .060, -.050), (s * .225, .110, -.190), (s * .150, .150, -.300), (s * .135, .158, -.420)]
        W = [.055, .075, .070, .060, .058]
        n = 14
        rows = [along([(*p, w) for p, w in zip(P, W)], i / n) for i in range(n + 1)]
        for i in range(n):
            a, b = rows[i], rows[i + 1]
            def q(u, v, a=a, b=b):
                r = [mix(x, y, 1 - v) for x, y in zip(a, b)]
                c = V(r[:3]); d = (V(b[:3]) - V(a[:3])).normalized()
                sd = V((.55, .85, 0)) if r[2] > -.12 else V((1, .15 * -s, 0))
                sd = (V((s * .35, .94, 0)).lerp(V((s, 0, 0)), sat((-.02 - r[2]) / .22))).normalized()
                o = sd.cross(d).normalized() * s
                return c + sd * cos(TAU * u) * r[3] + o * sin(TAU * u) * .012 * -1 * (1 if s > 0 else 1)
            m.grid(lambda u, v, q=q: q(-u if s > 0 else u, v), 10, 1, ('T~cloth', GOLD + '~plain')[i % 2], cap=(i == n - 1, False))
    m.tube([(0, .225, .105), (0, .262, .135), (0, .272, .180), (0, .250, .215), (0, .262, .250), (0, .295, .262)], [.012, .013, .016, .018, .015, .006], GOLD, 8, 4)      # the cobra
    flat(m, [(0, .262, .150), (0, .264, .195), (0, .255, .235)], [.010, .034, .012], [.006, .008, .006], GOLD, 10, steps=3)
    for s in (-1, 1):
        m.ball(s * .010, .276, .262, .0048, 'S#dc2626', 0)
    m.tube([(0, -.250, .040), (0, -.290, -.060), (0, -.285, -.200)], [.050, .036, .030], 'T~cloth', 10, 4)
    for z in (-.040, -.100, -.160):
        m.torus(0, -.288, z, .034, .0055, GOLD, 14, 5)

# ---------------------------------------------------------------- accessories: 1 2 3 11 12 15 sit on the head, the others on the body (origin = floor)
_chest = []
def chest(m):
    if not _chest:
        _chest.append(m._part(lambda q: q.grid(trunk(BODY, .012), 44, 22, 'T', cap=(True, True))).surface())
    return _chest[0]

def lay(t, pts, lift, steps=5):
    """a smooth line that lies on the body"""
    out = []
    from lib import Model
    for p in Model.curve(pts, steps):
        q, n = t.find_nearest(p)[:2]
        out.append(q + (n if n.dot(q - V((0, 0, q.z))) > 0 else -n) * lift)
    return out

@wear('w_acc1', 3520)                                    # glasses
def _(m):
    for s in (-1, 1):
        with m.at(s * .085, .211, .014, rz=-s * .20):
            m.tube([(sgn(cos(TAU * i / 26), .72) * .066, 0, sgn(sin(TAU * i / 26), .72) * .058) for i in range(26)], .0078, 'T~plain', 7, 1, closed=True, soft=False)
            m.tube([(sgn(cos(TAU * i / 22), .72) * .0575, -.001, sgn(sin(TAU * i / 22), .72) * .0495) for i in range(22)], .0022, STEEL, 4, 1, closed=True, soft=False)
        m.tube([(s * .148, .196, .034), (s * .190, .140, .040), (s * .214, .020, .034), (s * .219, -.034, .014), (s * .214, -.052, -.020)], [.0072, .0058, .0052, .0056, .0040], 'T~plain', 6, 4)
        m.box(s * .150, .192, .026, .012, .012, .016, STEEL, .002)
        m.ball(s * .024, .206, -.012, .0070, '#f3f4f6', 1, sx=.6)
    m.tube([(-.026, .220, .030), (0, .229, .040), (.026, .220, .030)], .0070, 'T~plain', 7, 4)

@wear('w_acc2', 3300)                                    # sunglasses
def _(m):
    for s in (-1, 1):
        with m.at(s * .086, .206, .012, rz=-s * .24, sz=.84):
            m.lathe_y(0, 0, 0, [(.070, -.006), (.071, .004), (.060, .013), (.036, .0195), (.0001, .022)], 'S#0c0e14~plain', 24)
            m.torus(0, .003, 0, .0705, .0052, 'TM', 26, 5, axis='y')
        m.tube([(s * .150, .188, .040), (s * .194, .130, .042), (s * .216, .010, .034), (s * .218, -.040, .010), (s * .212, -.056, -.022)], [.0068, .0055, .0048, .0052, .0040], 'TM', 6, 4)
    m.tube([(-.030, .222, .022), (0, .231, .030), (.030, .222, .022)], .0052, 'TM', 6, 4)
    m.tube([(-.105, .208, .066), (-.040, .232, .064), (0, .236, .062), (.040, .232, .064), (.105, .208, .066)], .0052, 'TM', 6, 4)

@wear('w_acc3', 2860)                                    # face mask
def _(m):
    t = face(m)
    top = lambda a: -.006 - .030 * (abs(a - .25) / .20) ** 1.4 * 1.0
    def f(u, v):
        a = mix(.055, .445, u)
        p = follow(t, a, mix(-.178 + .020 * (abs(a - .25) / .2) ** 2, top(a), v), .013 + .0042 * (1 - abs(((v * 3.0) % 1) * 2 - 1)))
        return p
    m.grid(f, 20, 13, 'T~cloth', closed=False)
    edge = [f(i / 20, 0) for i in range(21)] + [f(1, j / 6) for j in range(1, 6)] + [f(1 - i / 20, 1) for i in range(21)] + [f(0, 1 - j / 6) for j in range(1, 6)]
    m.light = -.14; m.tube(edge, .0042, 'T~cloth', 5, 1, closed=True, soft=False); m.light = 0
    for s in (-1, 1):
        u = 1 if s < 0 else 0
        m.tube([f(u, .90), (s * .214, .040, .036), (s * .228, -.040, .044), (s * .226, -.058, -.010), (s * .212, -.020, -.070), f(u, .12)], .0032, '#f1f5f9', 5, 4)
    m.tube([f(.36 + .28 * i / 8, .985) + V((0, .002, 0)) for i in range(9)], .0030, STEEL, 4, 1, soft=False)

@wear('w_acc11', 1980)                                    # eye patch
def _(m):
    t = face(m)
    with m.at(-.085, .196, .014, rz=.24, sz=1.04):
        m.lathe_y(0, 0, 0, [(.062, -.010), (.064, .004), (.056, .016), (.034, .025), (.0001, .029)], 'T~cloth', 22)
        m.light = .25; m.tube([(cos(TAU * i / 26) * .0555, .0172, sin(TAU * i / 26) * .0555) for i in range(26)], .0016, 'T~cloth', 3, 1, closed=True, soft=False); m.light = 0
    wall(m, lambda u, k: follow(t, u, .062 + .030 * cos(TAU * (u - .12)) + (k - .5) * .014, .010), .004, 40, 'T~cloth', 1)

@wear('w_acc12', 1980, clean=False)                       # monocle
def _(m):
    with m.at(.085, .212, .014, rz=-.22):
        m.torus(0, 0, 0, .0600, .0062, GOLD, 28, 7, axis='y'); m.torus(0, .004, 0, .0540, .0022, GOLD, 24, 4, axis='y')
        m.torus(.060, .002, -.026, .0085, .0022, GOLD, 10, 4, axis='y')
    P = m.curve([(.146, .200, -.018), (.176, .176, -.100), (.196, .110, -.168), (.186, .070, -.236), (.150, .080, -.290)], 9)
    m.tube(P, [.0042 if i % 2 else .0019 for i in range(len(P))], GOLD, 5, 1, soft=False)
    m.ball(.150, .080, -.292, .0085, GOLD, 1)

@wear('w_acc15', 1540, clean=False)                       # hoop earrings
def _(m):
    for s in (-1, 1):
        with m.at(s * .224, -.016, -.082, rz=s * .55):
            m.torus(0, 0, 0, .034, .0050, GOLD, 22, 6, axis='y')
            gem(m, 0, .002, -.036, .0095, 'TS', 6)
        m.ball(s * .222, -.014, -.046, .0068, GOLD, 1)

def knit(m, path, r, nu, nv=8, seed=0):
    """a knitted roll with stripes along the closed path"""
    def g(u, v):
        p, d = V(path(u)), (V(path(u + .006)) - V(path(u - .006))).normalized()
        o, b = V((d.y, -d.x, 0)).normalized(), TAU * v - pi
        k = r * (1 + (.055 if round(u * nu) % 2 else -.045) + .10 * noise.noise(V((cos(TAU * u) * 2 + seed, sin(TAU * u) * 2, cos(b)))))
        return p + o * cos(b) * k + V((0, 0, 1)) * sin(b) * k
    m.grid(g, nu, nv, lambda i, j: 'U~cloth' if (i // 3) % 5 == 1 else 'T~cloth')

@wear('w_acc4', 5280)                                    # scarf
def _(m):
    knit(m, lambda u: (cos(TAU * u) * .134, -.018 + sin(TAU * u) * .122, 1.468 + .012 * sin(TAU * u + 2.2)), .038, 60)
    knit(m, lambda u: (cos(TAU * u) * .162, -.012 + sin(TAU * u) * .146, 1.432 - .026 * sat(sin(TAU * u)) + .010 * cos(TAU * u)), .036, 60, seed=4)
    for x, P in ((.050, [(.045, .150, 1.430), (.052, .190, 1.350), (.060, .196, 1.230), (.070, .190, 1.090)]), (-.030, [(-.004, .150, 1.432), (-.022, .198, 1.360), (-.040, .206, 1.270), (-.052, .200, 1.170)])):
        flat(m, P, [.030, .040, .044, .046], [.018, .013, .012, .011], lambda i, j: 'U~cloth' if j % 5 == 3 else 'T~cloth', 12, steps=5)
        for i in range(7):
            q = V(P[-1]) + V(((i - 3) * .0125, 0, .004))
            m.tube([q, q + V(((i - 3) * .002, .003 * (-1) ** i, -.030)), q + V(((i - 3) * .004, 0, -.052))], [.0044, .0040, .0052], 'U~cloth' if i % 2 else 'T~cloth', 4, 2)

def pouch(m, x, y, rows, mat, nu=20, p=3.0, seg=2):
    """a stuffed bag; rows (z, half width, half depth)"""
    n = (len(rows) - 1) * seg
    def f(u, v):
        z, w, d = along(rows, v)[:3]
        return V((x + sgn(cos(TAU * u), 2 / p) * w, y + sgn(sin(TAU * u), 2 / p) * d, z))
    m.grid(f, nu, n, mat, cap=(True, True))

def belt(m, t, pts, w, mat, lift=.004, th=.008, steps=6, trim=None):
    """a strap round the body: smoothed on the surface first, so it never twists"""
    P = lay(t, pts, 0, steps)
    for _ in range(6):
        P = [P[0]] + [t.find_nearest((P[i - 1] + P[i] * 2 + P[i + 1]) / 4)[0] for i in range(1, len(P) - 1)] + [P[-1]]
    N = []
    for p in P:
        q, n = t.find_nearest(p + (p - V((0, 0, p.z))).normalized() * .004)[:2]
        N.append(n if n.dot(p - V((0, 0, p.z - .15))) > 0 else -n)
    N = [(N[max(0, i - 1)] + N[i] * 2 + N[min(len(N) - 1, i + 1)]).normalized() for i in range(len(N))]
    S = []
    for i, n in enumerate(N):
        s = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]).cross(n).normalized()
        S.append(-s if S and s.dot(S[-1]) < 0 else s)
    def row(x, h):
        out = []
        for p, n, s in zip(P, N, S):
            q = t.find_nearest(p + s * x + n * .004)[0]
            out.append(q + n * h)
        return out
    R = [row(-w / 2, lift - .004), row(-w / 2, lift + th), row(-w / 6, lift + th + .001), row(w / 6, lift + th + .001), row(w / 2, lift + th), row(w / 2, lift - .004)]
    n = len(P)
    F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(5) for i in range(n - 1)]
    m.raw([p for r in R for p in r], F, mat, True)
    if trim is not None:
        m.light = trim
        for x in (-w * .36, w * .36):
            m.tube([p + k * (th + .0015) for p, k in zip(row(x, lift), N)], .0012, mat, 3, 1, soft=False)
        m.light = 0
    return P, N

def harness(m, mat, lift=.013, w=.042, top=1.34, back=.14):
    t = chest(m)
    for s in (-1, 1):
        L = [(s * .095, -.150, top), (s * .108, -.080, 1.470), (s * .118, .040, 1.470), (s * .128, .150, 1.340), (s * .150, .180, 1.200), (s * .215, .110, 1.080), (s * .250, -.030, 1.040), (s * back, -.170, 1.020)]
        P, N = belt(m, t, L, w, mat, trim=.35)
        k = min(range(len(P)), key=lambda i: (P[i] - V((s * .150, .15, 1.215))).length)
        with m.at(*(P[k] + N[k] * .013), rz=math.atan2(N[k].y, N[k].x) - pi / 2, ry=-s * .30):
            m.box(0, .002, -.016, w + .016, .009, .032, STEEL, .003); m.box(0, .006, -.008, w - .010, .006, .015, '#17191f', .001)
    return t

@wear('w_acc5', 6600)                                    # backpack
def _(m):
    harness(m, 'U~cloth')
    pouch(m, 0, -.236, [(.925, .100, .040), (.940, .150, .066), (1.040, .170, .082), (1.220, .168, .080), (1.310, .154, .068), (1.352, .112, .044), (1.364, .040, .016)], 'T~cloth')
    pouch(m, 0, -.326, [(.965, .060, .012), (.975, .108, .032), (1.060, .118, .036), (1.130, .114, .030), (1.146, .080, .012)], 'T~cloth')
    t = m.surface()
    m.strip(t, [(0, -.170, 1.375), (0, -.260, 1.372), (0, -.318, 1.310), (0, -.330, 1.215)], [.235, .270, .290, .270], 'U~cloth', .0085, 5, 6)
    for s in (-1, 1):
        seam(m, t, [(s * .145, -.322, .960), (s * .160, -.316, 1.080), (s * .158, -.312, 1.220)], .004, toward=(0, 1, 0))
        m.strip(t, [(s * .075, -.330, 1.260), (s * .075, -.340, 1.190), (s * .075, -.365, 1.110)], .024, '#17191f~cloth', .013, 4, 1, toward=(0, 1, 0))
        m.box(s * .075, -.362, 1.136, .036, .010, .026, STEEL, .003); m.box(s * .075, -.367, 1.142, .020, .006, .014, '#17191f', .001)
    m.tube([(-.040, -.180, 1.360), (-.030, -.180, 1.405), (.030, -.180, 1.405), (.040, -.180, 1.360)], .0075, '#17191f~cloth', 6, 3)
    m.lathe_y(0, -.372, 1.050, [(.0001, -.012), (.022, -.010), (.026, 0)], GOLD, 14)
    pouch(m, .196, -.240, [(.950, .030, .034), (.965, .036, .042), (1.060, .038, .044)], 'U~cloth', 14)      # bottle in its side pocket
    m.lathe([(.0001, .96), (.030, .965), (.031, 1.130), (.024, 1.152), (.016, 1.160), (.016, 1.172)], 'S#7dd3fc', 14, .198, -.240)
    m.lathe([(.020, 1.168), (.020, 1.192), (.0001, 1.194)], '#f8fafc', 12, .198, -.240)
    m.tube([(-.165, -.250, .876), (.165, -.250, .876)], .050, '#8c7a55~cloth', 14, 1)                     # bedroll
    for s in (-1, 1):
        m.torus(s * .090, -.250, .876, .0505, .0060, '#5b3a22~plain', 16, 5, axis='x')
        m.tube([(s * .1655, -.250 + cos(q * .62) * (.044 - q * .0030), .876 + sin(q * .62) * (.044 - q * .0030)) for q in range(14)], .0026, '#6e5f41~cloth', 4, 1, soft=False)

@wear('w_acc6', 3300)                                    # cape, swings from the neck
def _(m):
    def f(u, v, d=0.0):
        k = 1 - v
        x = (u - .5) * 2
        hw = mix(.205, .470, k ** .85)
        fold = sin(u * TAU * 4.5 + .6) * .5 + .5 * sin(u * TAU * 7 + 2 + k)
        return V((x * hw, -.052 - .118 * k - .040 * k * k + .026 * k ** .7 * fold + .125 * abs(x) ** 2.2 * (1 - k) ** 1.5 + d, .012 - .900 * k - .018 * k * cos(u * TAU * 4.5 + .6)))
    m.grid(f, 40, 12, 'T~cloth', closed=False)
    m.grid(lambda u, v: f(1 - u, v, .0065), 40, 12, 'U~cloth', closed=False)
    m.tube([f(i / 40, 0) for i in range(41)], .0062, GOLD + '~cloth', 5, 1, soft=False)
    m.tube([f(i / 20, 1) + V((0, .004, .006)) for i in range(21)], [.012 + .008 * sin(pi * i / 20) for i in range(21)], 'T~cloth', 7, 1, soft=False)
    for s in (-1, 1):
        with m.at(s * .196, .100, .004, rx=-.55, rz=-s * .3):
            m.lathe_y(0, 0, 0, [(.030, -.010), (.032, .004), (.024, .010), (.0001, .012)], GOLD, 16); m.ball(0, .012, 0, .012, 'TS', 1)

@wear('w_acc7', 3740)                                    # right wing
def _(m):
    E = [(0, 0, 0), (.090, -.012, .115), (.220, -.020, .195), (.360, -.022, .190), (.470, -.018, .110)]
    m.tube(E, [.020, .022, .019, .014, .005], 'T~plain', 8, 5)
    for n, a, b, L0, L1, w, y, mt in ((11, .10, 1.0, .250, .330, .064, 0, 'T~plain'), (10, .10, .97, .150, .200, .056, -.011, 'U~plain'), (9, .06, .93, .075, .110, .046, -.020, 'T~plain')):
        for i in range(n):
            k = i / (n - 1)
            r = along(E, mix(a, b, k))
            q = mix(-1.45, .10, k ** 1.25)
            m.light = .05 * (i % 2); feather(m, (r[0], r[1] + y, r[2]), (cos(q), 0, sin(q)), (0, -1, 0), mix(L0, L1, k ** .8) * (1 - .12 * (k > .95)), w, mt, .10, True)
    m.light = 0

@wear('w_acc8', 1540)
def _(m):
    bow(m, 0, .140, 1.408, .072, .066, 'T~cloth')
    t = m.surface()
    for s in (-1, 1):
        for x, z in ((.034, 1.420), (.034, 1.396), (.056, 1.408)):
            mark(m, t, oval(s * x, z, .0052, .0052, 8), 'U~cloth', .003, .02)
    m.strip(chest(m), [(-.090, .080, 1.425), (0, .150, 1.410), (.090, .080, 1.425)], .016, 'T~cloth', .010, 5, 1)

@wear('w_acc9', 1980)                                     # tie
def _(m):
    t = chest(m)
    y = lambda z: t.ray_cast(V((0, 1, z)), V((0, -1, 0)))[0].y
    Z = [1.402, 1.360, 1.290, 1.200, 1.110, 1.050, 1.012]
    flat(m, [(0, y(z) + .017, z) for z in Z], [.013, .020, .025, .031, .038, .042, .002], [.0075, .006, .006, .006, .006, .006, .002], lambda i, j: 'U~cloth' if (j + 2) % 5 == 0 else 'T~cloth', 10, steps=4)
    flat(m, [(0, y(1.402) + .014, 1.440), (0, y(1.402) + .021, 1.418), (0, y(1.402) + .019, 1.392)], [.026, .023, .014], [.012, .015, .010], 'T~cloth', 10, steps=3)
    m.strip(t, [(-.085, .080, 1.430), (0, .150, 1.424), (.085, .080, 1.430)], .015, 'T~cloth', .010, 5, 1)
    m.box(0, y(1.22) + .0245, 1.214, .058, .006, .009, GOLD, .002)

@wear('w_acc10', 3300, clean=False)                      # chain
def _(m):
    P = lay(chest(m), [(-.050, -.105, 1.462), (-.120, -.020, 1.462), (-.118, .090, 1.400), (-.075, .150, 1.300), (0, .170, 1.245), (.075, .150, 1.300), (.118, .090, 1.400), (.120, -.020, 1.462), (.050, -.105, 1.462)], .012, 9)
    m.tube(P, [.0072 if i % 2 else .0030 for i in range(len(P))], GOLD, 6, 1, soft=False)
    q = P[len(P) // 2]
    with m.at(q.x, q.y + .008, q.z - .046):
        m.lathe_y(0, 0, 0, [(.043, -.005), (.045, .002), (.041, .008), (.034, .006), (.033, .003), (.0001, .003)], GOLD, 24)
        gem(m, 0, .004, 0, .020, 'TS', 8)
        for i in range(8):
            a = TAU * i / 8
            m.ball(cos(a) * .0375, .008, sin(a) * .0375, .0036, '#fff7d6', 0)
        m.torus(0, .001, .050, .0090, .0026, GOLD, 10, 4, axis='x')

@wear('w_acc13', 5850, clean=False)                      # jetpack, the flames are w_flame
def _(m):
    harness(m, '#23262d~cloth')
    for s in (-1, 1):
        x, y = s * .108, -.240
        m.lathe([(.040, .955), (.066, .968), (.076, 1.000), (.077, 1.280), (.074, 1.300)], 'M#aab3c0', 20, x, y)
        m.lathe([(.0775, 1.288), (.0790, 1.300), (.0720, 1.340), (.0480, 1.372), (.0160, 1.390), (.0100, 1.412), (.0001, 1.414)], 'TS', 20, x, y)
        for z in (1.030, 1.250):
            m.lathe([(.0775, z), (.0810, z + .003), (.0810, z + .019), (.0775, z + .022)], '#2b303a', 20, x, y)
        m.lathe([(.034, .958), (.030, .940), (.052, .895), (.056, .892), (.048, .900), (.026, .936), (.0001, .938)], 'M#5b6472', 18, x, y)
        flat(m, [(s * .178, y - .010, 1.150), (s * .232, y - .024, 1.060), (s * .240, y - .030, .965)], [.050, .036, .010], [.007, .006, .003], 'TS', 10, (0, 0, 1), 3)
        m.tube([(s * .108, -.316, 1.215), (s * .060, -.345, 1.180), (0, -.330, 1.160)], .0085, '#c2410c~plain', 6, 4)
    m.box(0, -.236, 1.010, .090, .100, .270, 'M#6b7482', .016, 2)
    m.lathe_y(0, -.290, 1.215, [(.0001, -.010), (.024, -.009), (.0265, -.004), (.0265, .010)], '#f3f4f1', 16); m.tube([(0, -.301, 1.215), (.011, -.301, 1.229)], .0018, '#dc2626', 4, 1)
    m.box(0, -.290, 1.060, .052, .010, .070, '#22262e', .003)
    for i in range(3):
        m.ball(0, -.297, 1.080 + i * .020, .0065, ('G#4ade80', 'G#fde047', 'G#f87171')[i], 1)

@wear('w_acc14', 2860)                                   # fluffy tail
def _(m):
    P = [(0, .020, 0, .022), (0, -.080, -.020, .040), (0, -.190, .010, .062), (0, -.275, .100, .080), (0, -.300, .225, .084), (0, -.262, .345, .066), (0, -.205, .425, .034), (0, -.170, .462, .004)]
    nv = 34
    def f(u, v):
        x, y, z, r = along(P, v)
        d = (V(along(P, min(1, v + .02))[:3]) - V(along(P, max(0, v - .02))[:3])).normalized()
        o = d.cross(V((1, 0, 0))).normalized()
        q = V((cos(TAU * u), 0, 0)) + o * sin(TAU * u)
        c = V((x, y, z))
        return c + q * r * (1 + .30 * noise.noise((c + q * r) * V((26, 26, 26)).length / 45 * 1.0 + q * 2.2) + .13 * sin(u * TAU * 9 + v * 40) * sin(v * 60 + u * 9))
    m.grid(f, 27, nv, lambda i, j: 'U~plain' if j >= nv * .70 + (2.2 if i % 3 == 0 else 0) else 'T~plain', cap=(True, True))

# ---------------------------------------------------------------- things in the hand (origin = the grip in the fist, +Z out of the thumb side, +Y forwards)
WOOD, HIDE = '#8b5e34~woodz', '#5b3a22~plain'
def grip(m, a, b, r=.0165, mat=HIDE, n=12):
    m.tube([(0, 0, mix(a, b, i / n)) for i in range(n + 1)], [r * (1.06 if i % 2 else .94) for i in range(n + 1)], mat, 10, 1, soft=False)

@wear('w_held1', 2860, clean=False)                      # sword
def _(m):
    Z = [(.085, .030), (.30, .027), (.60, .024), (.78, .020), (.86, .013), (.905, .001)]
    P, F = [], []
    for z, w in Z:
        P += [(-w, 0, z), (-w * .42, .0072, z), (w * .42, .0072, z), (w, 0, z), (w * .42, -.0072, z), (-w * .42, -.0072, z)]
    for i in range(len(Z) - 1):
        for j in range(6):
            a, b = i * 6 + j, i * 6 + (j + 1) % 6
            F.append((a, a + 6, b + 6, b))
    m.raw(P, F, 'M#e3e8f0')
    m.tube([(0, .0076, .10), (0, .0076, .58)], [.0042, .0020], 'M#9aa4b3', 4, 1); m.tube([(0, -.0076, .10), (0, -.0076, .58)], [.0042, .0020], 'M#9aa4b3', 4, 1)
    m.tube([(-.128, 0, .120), (-.110, 0, .092), (-.050, 0, .080), (0, 0, .078), (.050, 0, .080), (.110, 0, .092), (.128, 0, .120)], [.012, .0155, .0135, .0185, .0135, .0155, .012], 'TM', 9, 4)
    for y in (-1, 1):
        with m.at(0, 0, .080, rz=0 if y > 0 else pi):
            gem(m, 0, .017, 0, .0125, 'S#38bdf8', 8)
    grip(m, -.075, .070)
    m.lathe([(.012, -.080), (.026, -.096), (.028, -.112), (.018, -.128), (.0001, -.132)], 'TM', 14)

@wear('w_held2', 2860)                                   # wand
def _(m):
    for k in (0, 1):
        m.tube([(cos(TAU * (i / 11 + k / 2)) * .0105, sin(TAU * (i / 11 + k / 2)) * .0105, -.105 + i * .0135) for i in range(35)], [.0118 - i * .00012 for i in range(35)], ('#7b4a28~plain', '#a06a3b~plain')[k], 6, 1, soft=False)
    for z in (-.108, .075, .365):
        m.lathe([(.0001, z - .012), (.018, z - .010), (.022, z), (.018, z + .010), (.0001, z + .012)], GOLD, 12)
    for s, r, d, mt in ((0, .104, .032, 'TS'), (1, .058, .044, 'G#fff3b0')):
        S = star(0, .432, r, .46)
        m.raw([(x, 0, z) for x, z in S] + [(0, d, .432), (0, -d, .432)], [((i + 1) % 10, i, 10) for i in range(10)] + [(i, (i + 1) % 10, 11) for i in range(10)], mt)
    for x, y, z, r in ((.105, .030, .560, .020), (-.120, -.020, .420, .016), (.085, -.030, .365, .013)):
        S = star(x, z, r, .30, 4)
        m.raw([(a, y, b) for a, b in S] + [(x, y + r * .4, z), (x, y - r * .4, z)], [((i + 1) % 8, i, 8) for i in range(8)] + [(i, (i + 1) % 8, 9) for i in range(8)], 'G#fff3b0')

@wear('w_held3', 4400, clean=False)                      # shield
def _(m):
    R = [(-.360, .004), (-.300, .060), (-.200, .122), (-.080, .172), (.060, .196), (.180, .198), (.236, .190), (.262, .150)]
    hw = lambda v: along(R, v)
    def f(u, v, y=0.0, s=1):
        z, w = hw(v)[:2]
        x = (.5 - u) * 2 * s
        return V((x * w, .092 - .070 * x * x * (w / .198) - .10 * (z - .02) ** 2 + y, z + .022 * (1 - x * x) * sat((v - .86) / .14)))
    m.grid(f, 16, 14, 'TM', closed=False)
    m.grid(lambda u, v: f(u, v, -.014, -1), 12, 10, '#7a5230~woodz', closed=False)
    ring = [f(0, j / 14, -.006) for j in range(15)] + [f(i / 12, 1, -.006) for i in range(1, 12)] + [f(1, 1 - j / 14, -.006) for j in range(14)]
    m.tube(ring, .0125, GOLD, 7, 1, closed=True, soft=False)
    t = m._part(lambda q: q.grid(f, 16, 14, 'T', closed=False)).surface()
    for pts in ([(-.030, -.262), (.030, -.262), (.030, .232), (-.030, .232)], [(-.170, .042), (.170, .042), (.170, .102), (-.170, .102)]):
        mark(m, t, pts, 'US', .0045, .035)
    with m.at(0, .094, .072):
        m.lathe_y(0, 0, 0, [(.066, -.004), (.066, .010), (.050, .016), (.046, .030), (.026, .046), (.0001, .050)], GOLD, 20)
        for i in range(8):
            m.lathe_y(cos(TAU * i / 8) * .058, .012, sin(TAU * i / 8) * .058, [(.0065, 0), (.0050, .004), (.0001, .005)], STEEL, 6)
    for x, z in ((-.140, .190), (.140, .190), (-.140, -.040), (.140, -.040), (-.075, -.190), (.075, -.190)):
        q = t.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]
        m.lathe_y(q.x, q.y, q.z, [(.0100, -.002), (.0085, .005), (.0001, .0075)], GOLD, 8)
    for z in (-.055, .055):
        m.tube([(-.070, .040, z), (-.045, -.012, z), (.045, -.012, z), (.070, .040, z)], .0085, HIDE, 6, 4)

@wear('w_held4', 2200)                                   # balloon
def _(m):
    m.lathe([(.0001, 1.044), (.018, 1.050), (.060, 1.090), (.125, 1.180), (.168, 1.290), (.176, 1.370), (.158, 1.450), (.110, 1.512), (.050, 1.540), (.0001, 1.546)], 'TS', 26)
    m.lathe([(.022, 1.016), (.018, 1.024), (.008, 1.040), (.012, 1.050)], 'TS', 12)
    m.tube([(.010 * sin(i * .55), .010 * cos(i * .42), mix(-.075, 1.028, i / 26)) for i in range(27)], .0030, '#e5e7eb', 4, 1, soft=False)
    bow(m, 0, .012, 1.012, .040, .034, 'U~cloth', tails=.07)

@wear('w_held5', 5940, clean=False)                      # electric guitar
def _(m):
    B = [(0, -.545), (.070, -.540), (.120, -.505), (.130, -.455), (.112, -.400), (.092, -.350), (.104, -.300), (.140, -.255), (.142, -.225), (.112, -.222), (.066, -.262), (.026, -.285), (-.026, -.285), (-.062, -.255), (-.098, -.196), (-.128, -.178), (-.140, -.206), (-.122, -.270), (-.094, -.340), (-.108, -.400), (-.130, -.455), (-.118, -.510), (-.068, -.542)]
    m.prism(B, .044, 'TS', 0, 0, 0, .010)
    m.prism([(.020, -.500), (.082, -.470), (.080, -.400), (.060, -.340), (.080, -.292), (.040, -.292), (-.030, -.292), (-.060, -.330), (-.028, -.420)], .0040, '#f5f3ea', 0, .0235, 0, .001)
    m.box(0, .016, -.330, .036, .020, .670, '#c08a52~woodz', .006)
    m.box(0, .027, -.290, .034, .006, .625, '#3a2418~woodz', .002)
    for i in range(12):
        m.box(0, .031, -.225 + .056 * i * (1 - i * .012), .033, .003, .0030, STEEL)
    for i in (2, 4, 6, 8):
        m.lathe_y(0, .0305, -.200 + .053 * i, [(.0048, 0), (.0001, .001)], '#f8fafc', 8)
    m.prism([(-.022, .330), (.022, .330), (.030, .375), (.034, .470), (.010, .500), (-.022, .485), (-.030, .400)], .018, 'TS', 0, .014, 0, .004)
    for i in range(6):
        s, z = (-1) ** i, .375 + (i // 2) * .036
        m.tube([(s * .026, .014, z), (s * .046, .014, z)], .0034, STEEL, 5, 1); m.ball(s * .053, .014, z, .0095, STEEL, 1, sx=.6)
        m.cyl((-.012 if s < 0 else .012), .028, z, .0040, .010, STEEL, 6, axis='y')
    for z in (-.375, -.430):
        m.box(0, .029, z, .078, .012, .022, '#17191f', .003)
        for i in range(6):
            m.ball(-.026 + i * .0104, .036, z + .011, .0032, STEEL, 0)
    m.box(0, .030, -.490, .070, .013, .022, STEEL, .003)
    for x, z in ((.080, -.455), (.090, -.490), (.066, -.505)):
        m.lathe_y(x, .026, z, [(.0110, 0), (.0100, .010), (.0001, .011)], '#f5f3ea', 10)
    for i in range(6):
        x = -.0125 + i * .005
        m.tube([(x * 1.9, .0405, -.480), (x, .0345, .330)], .0009 + .0002 * (5 - i), 'M#e8edf5', 3, 1)

@wear('w_held6', 3300)                                   # ice cream
def _(m):
    m.lathe([(.0001, -.105), (.010, -.100), (.044, .062), (.048, .070), (.040, .074)], '#d9a25a~plain', 16)
    for d in (-1, 1):
        for k in range(5):
            m.tube([(cos(d * i * .22 + k * TAU / 5) * mix(.0115, .0445, i / 11), sin(d * i * .22 + k * TAU / 5) * mix(.0115, .0445, i / 11), mix(-.095, .062, i / 11)) for i in range(12)], .0022, '#b87a35~plain', 3, 1, soft=False)
    puff(m, 0, 0, .104, .060, 'T~plain', .10, 18, 11, 4)
    def drip(u, v):
        a = TAU * u
        L = .034 + .020 * sin(a * 3 + 1) + .012 * sin(a * 5)
        return V((cos(a) * (.0590 - .004 * (1 - v)), sin(a) * (.0590 - .004 * (1 - v)), mix(.104 - L, .112, v)))
    m.grid(drip, 26, 3, 'T~plain')
    puff(m, .004, 0, .178, .050, 'U~plain', .12, 18, 11, 4, seed=3)
    t = m.surface()
    for i in range(22):
        a, e = i * 2.4, .1 + (i % 5) * .26
        o = V((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
        c = V((.004, 0, .178)) if i % 2 else V((0, 0, .104))
        p = t.ray_cast(c + o * .3, -o)[0]
        if p:
            q = o.orthogonal().normalized() * .0065
            m.tube([p - q, p + q], .0024, ('#ef4444', '#facc15', '#38bdf8', '#22c55e', '#f472b6')[i % 5], 4, 1)
    m.ball(.004, 0, .236, .0165, 'S#d11b2b', 2); m.tube([(.004, 0, .250), (.010, .004, .268), (.026, .006, .282)], .0018, '#3f6212', 4, 3)

@wear('w_held7', 3300)                                   # flag
def _(m):
    m.tube([(0, 0, -.140), (0, 0, 1.190)], [.0140, .0115], WOOD, 9, 1)
    m.lathe([(.013, 1.186), (.020, 1.194), (.010, 1.204), (.022, 1.222), (.016, 1.244), (.0001, 1.262)], GOLD, 12)
    def f(u, v, s=1):
        k = 1 - u if s > 0 else u
        return V((.045 * sin(k * 7.5 + v * .8) * k ** .7 + s * .0025, -.014 - .600 * k, mix(.770, 1.170, v) - .050 * k * k + .012 * sin(k * 9) * k))
    m.grid(lambda u, v: f(u, v), 20, 8, lambda i, j: 'U~cloth' if j in (3, 4) else 'T~cloth', closed=False)
    m.grid(lambda u, v: f(u, v, -1), 20, 8, lambda i, j: 'U~cloth' if j in (3, 4) else 'T~cloth', closed=False)
    t = m._part(lambda q: q.grid(lambda u, v: f(u, v), 20, 8, 'T', closed=False)).surface()
    for s in (-1, 1):
        S = star(0, 0, .095)
        m.decal(t, (s * .3, -.300, .966), (0, -1 * s, 0) if s > 0 else (0, 1, 0), (0, 0, 1), S if s < 0 else S[::-1], GOLD + '~cloth', .007 if s > 0 else -.012, .03) if s > 0 else None
    for z in (.785, .970, 1.155):
        m.torus(0, 0, z, .0165, .0035, GOLD, 12, 5)

@wear('w_held8', 2860)                                   # torch, the flames are w_flame
def _(m):
    m.tube([(0, 0, -.190), (0, 0, .050), (.002, 0, .250)], [.0145, .0190, .0240], WOOD, 9, 4)
    grip(m, -.075, .075, .0215)
    m.lathe([(.024, .215), (.036, .235), (.050, .290), (.056, .345), (.050, .345), (.043, .290), (.0001, .262)], 'M#4a4f5a', 14)
    for i in range(6):
        a = TAU * i / 6
        m.tube([(cos(a) * .040, sin(a) * .040, .240), (cos(a) * .066, sin(a) * .066, .320), (cos(a) * .052, sin(a) * .052, .392)], [.0062, .0055, .0025], 'M#3a3e48', 5, 4)
    m.torus(0, 0, .305, .0600, .0052, 'M#3a3e48', 18, 5); m.torus(0, 0, .222, .0270, .0055, GOLD, 14, 5)
    for i in range(9):
        a = i * 2.4
        m.ball(cos(a) * .028 * sqrt(i / 9), sin(a) * .028 * sqrt(i / 9), .336 + .010 * (i % 3), .0165, ('G#ff7a1a', '#2a1a14', 'G#ffb347')[i % 3], 1, rough=.25)

@wear('w_held9', 1980)                                    # phone
def _(m):
    m.box(0, 0, -.052, .086, .0125, .176, 'TS', .0060, 3)
    m.box(0, -.0052, -.0480, .0785, .0060, .1680, '#0b0d12', .0025, 2)
    m.raw([(-.0365, -.00835, -.0440), (.0365, -.00835, -.0440), (.0365, -.00835, .1160), (-.0365, -.00835, .1160)], [(0, 1, 2, 3)], 'G#9bd7ff')
    for i in range(12):
        x, z = -.0255 + (i % 4) * .0170, .062 - (i // 4) * .0210
        m.raw([(x - .0060, -.0088, z - .0060), (x + .0060, -.0088, z - .0060), (x + .0060, -.0088, z + .0060), (x - .0060, -.0088, z + .0060)], [(0, 1, 2, 3)], ('G#ff6b6b', 'G#ffd166', 'G#4ade80', 'G#a78bfa', 'G#ffffff')[i % 5])
    m.raw([(-.0300, -.0088, .0860), (.0300, -.0088, .0860), (.0300, -.0088, .1020), (-.0300, -.0088, .1020)], [(0, 1, 2, 3)], 'G#ffffff')
    m.box(-.0200, .0075, .0780, .034, .0060, .036, 'M#30343f', .0030, 2)
    for dx, dz in ((-.0075, .0085), (.0075, .0085), (-.0075, -.0085)):
        m.lathe_y(-.0200 + dx, .0100, .0960 + dz, [(.0062, 0), (.0060, .0030), (.0040, .0030), (.0001, .0022)], 'S#0c0e14', 10)
    m.lathe_y(-.0125, .0100, .0875, [(.0030, 0), (.0001, .0012)], 'G#fff7d6', 8)
    m.box(.0437, 0, .040, .0024, .0045, .0220, STEEL); m.box(-.0437, 0, .046, .0024, .0045, .0300, STEEL)

@wear('w_held10', 4400)                                  # umbrella
def _(m):
    m.tube([(0, 0, -.060), (0, 0, .985)], .0085, STEEL, 8, 1); m.lathe([(.010, .965), (.012, .985), (.004, 1.020), (.0001, 1.040)], STEEL, 10)
    m.tube([(0, 0, .090), (0, 0, -.120), (0, .020, -.165), (0, .058, -.170), (0, .078, -.135)], .0145, '#6b3f22~woodz', 9, 5)
    n, nv = 8, 6
    def f(u, v, d=0.0):
        a = TAU * u
        k = 1 - v
        seg = abs(((u * n) % 1) - .5) * 2                                                 # 1 on a rib
        r = .455 * sin(k * 1.36) / sin(1.36) * (1 - .075 * (1 - seg ** 2) * k ** 2)
        return V((cos(a) * r, sin(a) * r, .965 - .235 * k ** 1.9 + .020 * (1 - seg ** 2) * k * k - d))
    m.grid(f, n * 4, nv, lambda i, j: ('T~cloth', 'U~cloth')[(i // 4) % 2], cap=(False, True))
    m.light = -.12; m.grid(lambda u, v: f(1 - u, v, .006), n * 4, nv, lambda i, j: ('U~cloth', 'T~cloth')[(i // 4) % 2], cap=(False, False)); m.light = 0
    for i in range(n):
        P = [f(i / n, 1 - j / 5, .008) for j in range(6)]
        m.tube(P, .0030, STEEL, 4, 1, soft=False); q = f(i / n, 0)
        m.ball(q.x, q.y, q.z, .0075, STEEL, 0)
        c = f(i / n, .52, .010); m.tube([(c.x * .03, c.y * .03, .700), c], .0024, STEEL, 4, 1)
    m.lathe([(.012, .680), (.017, .690), (.017, .712), (.012, .720)], '#17191f', 12)

@wear('w_held11', 3300, clean=False)                     # war hammer
def _(m):
    m.tube([(0, 0, -.330), (0, 0, .470)], [.0165, .0185], WOOD, 10, 1); grip(m, -.110, .110, .0225, n=18)
    m.lathe([(.0001, -.372), (.018, -.366), (.027, -.348), (.018, -.330), (.0001, -.326)], 'TM', 12)
    m.box(0, 0, .345, .118, .250, .128, 'M#8f98a5', .014, 2)
    for s in (-1, 1):
        m.box(0, s * .146, .333, .142, .052, .152, 'M#b9c1cc', .014, 2)
        m.box(0, s * .100, .338, .128, .020, .142, 'TM', .004)
        with m.at(s * .060, 0, .409, rz=-s * pi / 2):
            m.lathe_y(0, 0, 0, [(.040, -.004), (.040, .004), (.032, .007), (.031, .003), (.0001, .003)], GOLD, 18)
            m.raw([(x, .0050, z) for x, z in [(.010, .026), (-.016, .002), (-.002, .002), (-.010, -.026), (.016, -.002), (.002, -.002)]], [(0, 1, 2), (0, 2, 5), (5, 2, 3), (5, 3, 4)], 'GT', True)
    m.lathe([(.030, .473), (.026, .486), (.010, .492), (.0001, .493)], 'TM', 12)
    for z in (.250, .320):
        m.lathe([(.020, z), (.0255, z + .004), (.0255, z + .016), (.020, z + .020)], GOLD, 12)

@wear('w_held12', 2860)                                  # bow
def _(m):
    L = [(0, -.118, -.440), (0, -.100, -.400), (0, -.040, -.300), (0, .022, -.170), (0, .030, -.070), (0, .008, 0), (0, .030, .070), (0, .022, .170), (0, -.040, .300), (0, -.100, .400), (0, -.118, .440)]
    flat(m, L, [.007, .010, .015, .019, .017, .016, .017, .019, .015, .010, .007], [.005, .007, .010, .012, .013, .015, .013, .012, .010, .007, .005], 'T~woodz', 9, (1, 0, 0), 4)
    grip(m, -.055, .055, .0200)
    for s in (-1, 1):
        for z, y, r in ((.105, .031, .0215), (.235, -.004, .0190), (.385, -.092, .0130)):
            m.torus(0, y, s * z, r, .0045, GOLD, 14, 5)
        m.tube([(0, -.094, s * .392), (0, -.112, s * .380), (0, -.120, 0)], .0022, '#f1ead6', 4, 1)
    m.tube([(0, -.120, -.045), (0, -.120, .045)], .0040, '#b91c1c', 6, 1)
    m.tube([(0, -.150, .012), (0, .400, .012)], .0050, '#c99a5b~plain', 6, 1)                       # an arrow, ready
    m.cone(0, 0, 0, .0001, .0001, STEEL, 3) if False else m.lathe_y(0, .400, .012, [(.0060, -.006), (.0150, 0), (.0001, .046)], STEEL, 4)
    for i in range(3):
        a = TAU * i / 3 + pi / 2
        m.raw([(0, -.140, .012), (cos(a) * .024, -.150, .012 + sin(a) * .024), (cos(a) * .024, -.085, .012 + sin(a) * .024), (0, -.060, .012)], [(0, 1, 2, 3)], 'U', True)

@wear('w_held13', 3740)                                  # lollipop
def _(m):
    m.tube([(0, 0, -.140), (0, 0, .215)], .0085, '#f8fafc', 8, 1)
    for k in (0, 1):
        P = []
        for i in range(47):
            a = i / 46 * TAU * 2.6
            r = .006 + .0148 * a / TAU * 2.05
            P.append((cos(a + k * pi) * r, 0, .312 + sin(a + k * pi) * r))
        m.tube(P, [.0075 + .0082 * min(1, i / 8) for i in range(47)], ('TS', 'US')[k], 7, 1, soft=False)
    bow(m, 0, .012, .206, .046, .040, 'T~cloth', tails=.05)

@wear('w_held14', 3740)                                  # fishing rod
def _(m):
    P = [(0, -.110, -.200), (0, 0, 0), (0, .220, .400), (0, .460, .800), (0, .640, 1.030), (0, .800, 1.140)]
    m.tube(P, [.0115, .0110, .0085, .0060, .0042, .0025], 'TS', 8, 5)
    for a, b, r, mt in ((-.92, -.35, .0200, '#c8a06a~plain'), (.10, .50, .0185, '#c8a06a~plain')):
        d = V((0, .55, 1)).normalized()
        m.tube([d * .20 * a, d * .20 * (a + b) / 2, d * .20 * b], [r * .85, r, r * .9], mt, 10, 2)
    with m.at(0, .058, .000, rx=-.50):
        m.tube([(0, -.020, .020), (0, .026, .018)], .0065, '#23262d', 6, 1)
        m.lathe_y(0, 0, 0, [(.0001, 0), (.0001, .0001)], STEEL, 3) if False else m.cyl(0, .050, .018, .027, .044, 'M#30343f', 16, axis='x')
        for s in (-1, 1):
            m.cyl(s * .024, .050, .018, .034, .006, STEEL, 18, axis='x')
        m.tube([(.028, .050, .018), (.046, .050, .018), (.046, .076, .036), (.062, .076, .036)], .0038, STEEL, 5, 1); m.ball(.066, .076, .036, .0095, '#17191f', 1)
    for y, z, r in ((.235, .430, .0130), (.455, .795, .0100), (.640, 1.032, .0075), (.800, 1.142, .0050)):
        m.torus(0, y, z + r, r, .0016, STEEL, 10, 4, axis='y')
    m.tube([(0, .090, .030), (0, .235, .443), (0, .455, .805), (0, .640, 1.040), (0, .802, 1.146), (0, .806, .900), (0, .806, .660)], .0011, '#f8fafc', 3, 1)
    m.lathe([(.0001, .575), (.016, .590), (.024, .616)], '#f8fafc', 12, 0, .806); m.lathe([(.024, .616), (.017, .642), (.004, .656), (.004, .676), (.0001, .677)], 'S#dc2626', 12, 0, .806)
    m.tube([(0, .806, .575), (0, .806, .500), (0, .806, .468), (0, .818, .455), (0, .830, .466), (0, .828, .484)], .0020, STEEL, 4, 3)

@wear('w_stick', 900)                                    # a club in one colour
def _(m):
    m.lathe([(.0001, -.128), (.030, -.124), (.033, -.110), (.022, -.096), (.0205, .060), (.0270, .180), (.0375, .330), (.0400, .420), (.0340, .458), (.0001, .470)], 'TS', 16)
    m.light = -.35; grip(m, -.088, .070, .0232, 'T~cloth', 12); m.light = 0
    for z in (.200, .365):
        m.lathe([(.029 + (.012 if z > .3 else 0), z), (.0305 + (.012 if z > .3 else 0), z + .004), (.0305 + (.012 if z > .3 else 0), z + .014), (.029 + (.0125 if z > .3 else 0), z + .018)], 'UM', 16) if False else m.lathe([(.0280 + (z - .2) * .068, z), (.0315 + (z - .2) * .068, z + .004), (.0315 + (z - .2) * .068, z + .014), (.0285 + (z - .2) * .068, z + .018)], STEEL, 16)

@wear('w_flame', 420)
def _(m):
    for k, (r, L, q) in enumerate(((.058, .300, 0), (.030, .190, 2.1), (.028, .165, 4.2))):
        n = 7
        o = V((cos(q), sin(q), 0)) * (.036 if k else 0)
        rows = [(0, .35), (.10, .85), (.25, 1.0), (.45, .78), (.65, .50), (.84, .22), (1, .01)]
        m.tube([o + V((sin(t * 5 + q) * .016 * t * (1 + k), cos(t * 4 + q) * .014 * t * (1 + k), t * L)) for t, _ in rows], [r * w for _, w in rows], 'GT', 7, 1, soft=False)

# ---------------------------------------------------------------- pets (origin = the ground below them, nose to +Y; T = coat, U = a contrast)
def peep(m, x, y, z, r, look=(.25, 1, .15), iris=None, lid=None):
    """a shiny eye with two lights in it"""
    d = V((look[0] * (1 if x >= 0 else -1), look[1], look[2])).normalized()
    m.ball(x, y, z, r, iris or 'S#120e0c', 2)
    a = V((x, y, z)) + d * r * .72
    if iris:                                             # a slit pupil and a dark rim
        with m.at(*(V((x, y, z)) + d * r * .40), rz=-math.atan2(d.x, d.y)):
            m.ball(0, 0, 0, r * .68, 'S#120e0c', 2, sx=.40, sz=1.05)
        m.torus(x, y - r * .05, z, r * .99, r * .16, '#241a14', 14, 4, axis='y')
        a = V((x, y, z)) + d * r * .84
    m.ball(a.x + r * .32, a.y, a.z + r * .36, r * .25, '#ffffff', 1); m.ball(a.x - r * .28, a.y, a.z - r * .30, r * .13, '#ffffff', 0)
    if lid:
        m.torus(x, y + r * .08, z, r * 1.02, r * .20, lid, 14, 4, axis='y')

def legs(q, xs, ys, h, r, mat='T~plain', foot=1.25):
    for x in xs:
        for y in ys:
            for k in range(5):
                q.ball(x, y, mix(r * .8, h, k / 4), r * mix(1.0, 1.25, k / 4), mat, 1)
            q.ball(x, y + r * .55, r * .72, r * foot, mat, 1, sz=.72, sy=1.25)

@wear('w_pet1', 5060)                                    # cat
def _(m):
    F = 'T~plain'
    def body(q):
        for x, y, z, r, a, b, c in ((0, -.095, .150, .088, 1, 1.05, 1), (0, -.010, .155, .080, 1, 1.25, .95), (0, .080, .160, .084, .95, 1, 1.05), (0, .135, .215, .062, 1, 1, 1.2)):
            q.ball(x, y, z, r, F, 2, a, b, c)
        legs(q, (-.045, .045), (-.115, .095), .110, .024)
    def head(q):
        q.ball(0, .190, .330, .108, F, 3, 1.10, .96, .95); q.ball(0, .272, .300, .042, F, 2, 1.35, 1, .85)
        for s in (-1, 1):
            q.ball(s * .062, .225, .298, .052, F, 2)
    m.fuse(body, F, .013, 5, 700); m.fuse(head, F, .010, 5, 620)
    t = m.surface()
    m.decal(t, (0, .5, .286), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 16) * .058, sin(TAU * i / 16) * .036) for i in range(16)], 'U~plain', .003, .02)
    m.decal(t, (0, .5, .165), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 14) * .044, sin(TAU * i / 14) * .062) for i in range(14)], 'U~plain', .003, .03)
    m.lathe_y(0, .312, .312, [(.0135, -.010), (.0125, .003), (.0001, .008)], 'S#f08aa0', 3)
    m.tube([(-.026, .306, .280), (-.013, .314, .273), (0, .316, .286), (.013, .314, .273), (.026, .306, .280)], .0026, '#4a2a26', 4, 3)
    for s in (-1, 1):
        peep(m, s * .052, .268, .346, .0265, iris='S#8fd14a')
        flat(m, [(s * .062, .185, .400), (s * .078, .182, .445), (s * .090, .178, .492)], [.044, .028, .002], [.016, .012, .002], F, 10, (1, 0, -s * .4), 3)
        flat(m, [(s * .063, .194, .406), (s * .078, .191, .442), (s * .087, .186, .474)], [.027, .017, .001], [.011, .008, .001], '#f6b6c8~plain', 8, (1, 0, -s * .4), 2)
        for k in range(3):
            m.tube([(s * .036, .302, .300 - k * .008), (s * .120, .300, .312 - k * .020)], [.0016, .0006], '#f8fafc', 3, 1)
        for y in (-.100, .122):
            m.ball(s * .045, y + .018, .018, .0250, 'U~plain', 1, sz=.72, sy=1.2)
    for y in (-.145, -.095, -.045, .005):                # stripes over the back
        m.light = -.30; m.strip(t, [(-.082, y, .175), (-.045, y + .006, .235), (0, y + .012, .250), (.045, y + .006, .235), (.082, y, .175)], [.004, .018, .024, .018, .004], F, .003, 3, 1); m.light = 0
    for s in (-1, 0, 1):
        m.light = -.30; m.strip(t, [(s * .026, .235, .432), (s * .020, .185, .445), (s * .022, .130, .425)], [.008, .013, .004], F, .003, 3, 1); m.light = 0
    P = [(0, -.170, .175, .020), (0, -.250, .165, .023), (.010, -.310, .220, .024), (.020, -.318, .310, .024), (.010, -.290, .390, .024), (-.010, -.292, .430, .010)]
    m.tube([p[:3] for p in P[:5]], [p[3] for p in P[:5]], F, 9, 4); m.tube([p[:3] for p in P[4:]], [.0245, .006], 'U~plain', 9, 4)
    m.torus(0, .152, .245, .066, .0085, 'S#dc2626', 20, 6); m.ball(0, .218, .232, .0145, GOLD, 1)

@wear('w_pet2', 5060)                                    # dog
def _(m):
    F, C, E = 'T~plain', '#fdf6ea~plain', '#78350f~plain'
    def body(q):
        for x, y, z, r, a, b, c in ((0, -.095, .155, .092, 1, 1, 1), (0, -.005, .158, .086, 1, 1.25, .95), (0, .085, .165, .096, .95, 1, 1.05), (0, .140, .225, .068, 1, 1, 1.2)):
            q.ball(x, y, z, r, F, 2, a, b, c)
        legs(q, (-.052, .052), (-.115, .100), .115, .028)
    def head(q):
        q.ball(0, .185, .335, .110, F, 3, 1.06, .98, .98); q.ball(0, .285, .302, .052, F, 2, 1.15, 1.25, .85)
        for s in (-1, 1):
            q.ball(s * .055, .220, .300, .054, F, 2)
    m.fuse(body, F, .013, 5, 680); m.fuse(head, F, .010, 5, 620)
    t = m.surface()
    m.decal(t, (0, .6, .292), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 18) * .064, sin(TAU * i / 18) * .044) for i in range(18)], C, .0055, .012)
    m.strip(t, [(0, .330, .335), (0, .262, .392), (0, .200, .446)], [.040, .030, .016], C, .003, 4, 2)
    m.decal(t, (0, .6, .170), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 16) * .052, sin(TAU * i / 16) * .070) for i in range(16)], C, .0055, .015)
    m.ball(0, .349, .326, .0200, 'S#1a1210', 2, sx=1.25, sz=.85)
    m.tube([(-.040, .318, .284), (-.020, .336, .272), (0, .342, .290), (.020, .336, .272), (.040, .318, .284)], .0030, '#3a2018', 4, 3)
    flat(m, [(0, .322, .276), (0, .346, .252), (0, .350, .222)], [.018, .019, .008], [.005, .006, .004], 'S#ef7a90', 9, steps=3)
    for s in (-1, 1):
        peep(m, s * .048, .268, .362, .0225)
        flat(m, [(s * .066, .165, .422), (s * .112, .172, .418), (s * .134, .186, .360), (s * .136, .200, .300), (s * .128, .208, .262)], [.024, .044, .050, .040, .008], [.014, .018, .018, .015, .005], E, 12, (0, 1, .2), 4)
        for y in (-.095, .125):
            m.ball(s * .052, y + .016, .020, .0290, C, 1, sz=.72, sy=1.2)
    m.decal(t, (.3, -.060, .190), (0, 1, 0), (0, 0, 1), [(cos(TAU * i / 12) * .055, sin(TAU * i / 12) * .040) for i in range(12)], E, .003, .03)
    m.tube([(0, -.172, .205), (0, -.235, .270), (0, -.250, .335), (0, -.225, .385)], [.024, .025, .020, .005], F, 9, 4)
    m.torus(0, .150, .258, .073, .0100, 'U~cloth', 20, 6)
    m.lathe_y(0, .222, .232, [(.0160, -.002), (.0160, .003), (.0001, .005)], GOLD, 12)

@wear('w_pet3', 3740)                                    # bird, the wings are w_wing3
def _(m):
    F = 'T~plain'
    def body(q):
        for y, z, r, b in ((-.080, .185, .062, 1.3), (0, .200, .088, 1.15), (.075, .240, .078, 1), (.115, .325, .080, 1)):
            q.ball(0, y, z, r, F, 3, 1, b, 1)
    m.fuse(body, F, .010, 6, 760)
    t = m.surface()
    m.decal(t, (0, .6, .215), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 16) * .058, sin(TAU * i / 16) * .072) for i in range(16)], 'U~plain', .003, .03)
    m.lathe_y(0, .182, .322, [(.0240, -.012), (.0200, .014), (.0100, .040), (.0001, .056)], 'S#f59e0b', 10)
    m.lathe_y(0, .180, .308, [(.0170, -.010), (.0120, .012), (.0001, .034)], 'S#d97706', 8)
    for s in (-1, 1):
        peep(m, s * .050, .160, .350, .0200, (.8, 1, .1), lid='#fff7ed')
        m.ball(s * .058, .160, .312, .0150, '#fb9a9a~plain', 1, sx=.5)
        m.tube([(s * .030, .010, .120), (s * .032, .018, .060), (s * .034, .010, .014)], .0060, 'S#f59e0b', 5, 2)
        for a in (-.5, 0, .5, 3.14):
            m.tube([(s * .034, .010, .012), (s * .034 + sin(a) * .036, .010 + cos(a) * .036 * (.6 if a > 3 else 1), .006)], [.0055, .0030], 'S#f59e0b', 5, 1)
    for i in range(5):
        feather(m, (0, -.140, .190), ((i - 2) * .20, -1, .12 + .10 * abs(i - 2)), (0, .1, 1), .150, .044, 'U~plain' if i % 2 else F, .1, True)
    for i in range(3):
        feather(m, (0, .100, .398), ((i - 1) * .30, -.55, 1), (0, 1, .2), .085, .030, F, -.4, True)

def petwing(m, E, rows, web=False):
    if web:
        n = len(rows)
        m.tube(E, [.0130, .0115, .0100, .0040], 'T~plain', 7, 4)
        w = V(E[2])
        P = [w] + [V(p) for p in rows] + [V(E[0])]
        for a, b in zip(P[1:], P[2:]):
            mid = (a + b) / 2 + (w - (a + b) / 2) * .22
            m.raw([w, a, mid, b, (w + a) / 2 + V((0, -.010, 0)), (w + b) / 2 + V((0, -.010, 0)), (w + mid) / 2 + V((0, .012, 0))], [(0, 4, 6), (0, 6, 5), (4, 1, 2, 6), (6, 2, 3, 5)], 'U~plain', True)
        for p in rows:
            m.tube([w, (w + V(p)) / 2 + V((0, -.012, 0)), p], [.0085, .0060, .0020], 'T~plain', 6, 3)
        m.tube([w, w + V((.010, 0, .034)), w + V((.028, 0, .052))], [.0080, .0050, .0008], IVORY, 6, 2)
        return
    m.tube(E, [.0120, .0120, .0090, .0030], 'T~plain', 7, 4)
    for n, L, w, y, mt in rows:
        for i in range(n):
            k = i / (n - 1)
            r = along(E, mix(.08, 1, k)); q = mix(-1.35, .05, k ** 1.2)
            feather(m, (r[0], y, r[2]), (cos(q), 0, sin(q)), (0, -1, 0), L * mix(.80, 1.15, k), w, mt, .1, True)

@wear('w_wing3', 1760)
def _(m): petwing(m, [(0, 0, 0), (.055, 0, .045), (.130, 0, .062), (.200, 0, .030)], [(8, .125, .040, 0, 'U~plain'), (7, .070, .036, -.007, 'T~plain')])

@wear('w_wing7', 1540)
def _(m): petwing(m, [(0, 0, 0), (.080, 0, .070), (.150, 0, .125), (.170, 0, .130)], [(.330, 0, .070), (.290, 0, -.030), (.200, 0, -.085), (.095, 0, -.080)], True)

@wear('w_pet4', 3080)                                    # slime
def _(m):
    def f(u, v):
        a = TAU * u
        z, r = along([(0, .150), (.012, .176), (.060, .168), (.130, .150), (.195, .112), (.232, .062), (.246, .020), (.258, .002)], v)[:2]
        k = 1 + .050 * sin(a * 3 + .7) * (1 - v) ** 2 + .030 * sin(a * 5) * (1 - v) ** 3
        return V((cos(a) * r * k, sin(a) * r * k * .96, z))
    m.grid(f, 32, 16, 'TS', cap=(True, True))
    t = m.surface()
    for s in (-1, 1):
        q = t.ray_cast(V((s * .056, 1, .130)), V((0, -1, 0)))[0]
        peep(m, s * .056, q.y - .006, .130, .0290)
        mark(m, t, oval(s * .096, .088, .020, .011), '#ff9aa8', .003, .02)
    m.tube([t.ray_cast(V((x, 1, .092 - .022 * (1 - (x / .034) ** 2))), V((0, -1, 0)))[0] + V((0, .002, 0)) for x in (-.034, -.022, -.008, .008, .022, .034)], .0036, '#241a18', 5, 2)
    m.light = .28; mark(m, t, oval(-.058, .196, .026, .013, 14, .5), 'TS', .003, .02); m.light = 0
    m.tube([(0, 0, .245), (.006, 0, .275), (.026, .002, .296)], [.014, .009, .010], 'TS', 7, 3)

@wear('w_pet5', 4620, clean=False)                       # robot
def _(m):
    B = 'S#dfe5ee'
    m.box(0, -.020, .100, .190, .170, .140, B, .030, 3); m.box(0, .062, .125, .110, .012, .078, 'TS', .008, 2)
    for i in range(3):
        m.ball(-.030 + i * .030, .070, .182, .0075, ('G#4ade80', 'G#fde047', 'G#f87171')[i], 1)
    for i in range(4):
        m.box(0, .069, .136 + i * .009, .060, .003, .0035, '#22262e')
    m.lathe([(.034, .236), (.030, .244), (.034, .252), (.030, .260), (.034, .268)], '#3a404c', 14, 0, .010)
    m.box(0, .020, .262, .230, .180, .160, B, .040, 3)
    m.box(0, .104, .278, .184, .014, .118, '#10141c', .014, 3)
    for s in (-1, 1):
        m.lathe_y(s * .045, .110, .350, [(.0200, 0), (.0190, .004), (.0001, .005)], 'GT', 14); m.ball(s * .045 + .006, .116, .357, .0052, 'G#ffffff', 0)
        m.lathe([(.034, 0), (.036, .010), (.026, .020), (.0001, .022)], 'TS', 14) if False else None
        with m.at(s * .114, .015, .342, ry=s * pi / 2):
            m.lathe([(.034, -.004), (.036, .008), (.026, .018), (.0001, .020)], 'TS', 16)
        R, H, n = .044, .076, 22                                                       # tracks: a band round three wheels
        ring = [(H * k + cos(q) * R, .048 + sin(q) * R) for k, lo in ((1, -pi / 2), (-1, pi / 2)) for q in (lo + pi * i / 8 for i in range(9))]
        with m.at(s * .092, -.010, 0):
            m.side(ring, .052, '#262b35~plain', 0, .004)
            L = 4 * H + TAU * R
            for i in range(n):
                d = L * i / n
                if d < 2 * H: y, z, a = -H + d, .048 + R, 0
                elif d < 2 * H + pi * R: q = (d - 2 * H) / R; y, z, a = H + sin(q) * R, .048 + cos(q) * R, -q
                elif d < 4 * H + pi * R: y, z, a = H - (d - 2 * H - pi * R), .048 - R, pi
                else: q = (d - 4 * H - pi * R) / R; y, z, a = -H - sin(q) * R, .048 - cos(q) * R, pi - q
                with m.at(0, y, z, rx=a):
                    m.box(0, 0, -.001, .060, .0085, .0055, '#3b424f')
        for i in range(3):
            m.cyl(s * .119, -.086 + i * .076, .048, .029, .010, 'TS' if i == 1 else STEEL, 12, axis='x')
        m.tube([(s * .096, .010, .205), (s * .140, .030, .190), (s * .148, .080, .165)], [.0130, .0105, .0095], '#3a404c', 7, 3)
        for d in (-1, 1):
            m.tube([(s * .148, .080, .165), (s * .148 + d * .016, .102, .160), (s * .148 + d * .007, .122, .156)], [.0080, .0070, .0040], STEEL, 5, 2)
    m.tube([(-.036 + .012 * i, .1125, .3105 - .008 * sin(pi * i / 6)) for i in range(7)], .0040, 'GT', 5, 1)
    m.tube([(.060, .000, .415), (.066, -.004, .490)], .0048, STEEL, 6, 1); m.ball(.067, -.004, .502, .0175, 'G#ff4d4d', 1)

@wear('w_pet6', 3300)                                    # ghost
def _(m):
    def f(u, v):
        a = TAU * u
        z, r = along([(.020, .128), (.060, .120), (.150, .112), (.240, .112), (.320, .102), (.385, .066), (.408, .022), (.412, .002)], v)[:2]
        k = (1 - v) ** 1.6
        return V((cos(a) * r * (1 + .15 * k * cos(a * 6)), sin(a) * r * (1 + .15 * k * cos(a * 6)) - .05 * k * k, z + .036 * k * cos(a * 6 + 1.2)))
    m.grid(f, 48, 16, 'T~plain', cap=(False, True))
    m.light = -.4; m.grid(lambda u, v: f(1 - u, v * .4) * .985, 48, 5, 'T~plain', cap=(False, False)); m.light = 0
    t = m.surface()
    for s in (-1, 1):
        mark(m, t, oval(s * .040, .300, .0185, .028), 'S#15131c', .003, .02); mark(m, t, oval(s * .040 + .006, .312, .0060, .0080, 10), '#ffffff', .006, .02)
        mark(m, t, oval(s * .072, .262, .016, .009), '#ffb3c1~plain', .003, .02)
        m.tube([(s * .100, .020, .235), (s * .142, .046, .240), (s * .158, .070, .268)], [.030, .024, .012], 'T~plain', 9, 4)
    mark(m, t, oval(0, .250, .0150, .0190), '#7a2f45', .003, .02); mark(m, t, oval(0, .242, .0095, .0080, 10), 'S#ff7d95', .006, .02)
    m.tube([(0, 0, .405), (.006, -.012, .440), (.030, -.030, .462)], [.016, .011, .002], 'T~plain', 7, 4)

@wear('w_pet7', 5720)                                    # little dragon, the wings are w_wing7
def _(m):
    F, C = 'T~plain', 'U~plain'
    def body(q):
        for x, y, z, r, a, b, c in ((0, -.090, .150, .086, 1, 1.05, 1), (0, 0, .160, .092, 1, 1.1, 1.05), (0, .070, .200, .076, 1, 1, 1.1), (0, .115, .265, .056, 1, 1, 1.2), (0, -.180, .115, .054, 1, 1.2, .9), (0, -.250, .085, .038, 1, 1.3, .9)):
            q.ball(x, y, z, r, F, 2, a, b, c)
        legs(q, (-.066, .066), (-.095, .070), .105, .029)
    def head(q):
        q.ball(0, .165, .350, .094, F, 3, 1.05, 1, .95); q.ball(0, .260, .325, .054, F, 2, 1.10, 1.2, .82); q.ball(0, .300, .330, .036, F, 2, 1.3, 1, .85)
        for s in (-1, 1):
            q.ball(s * .052, .205, .400, .028, F, 1)
    m.fuse(body, F, .013, 5, 800); m.fuse(head, F, .010, 5, 640)
    t = m.surface()
    for i in range(7):                                   # belly plates, each tucked under the next
        z, w = .092 + i * .029, .058 - .0035 * i
        m.light = -.07 * (i % 2)
        mark(m, t, [(-w, z + .036), (-w * .98, z + .010), (-w * .55, z), (0, z - .004), (w * .55, z), (w * .98, z + .010), (w, z + .036)], C, .0040 + .0010 * i, .014)
    m.light = 0
    m.tube([(0, -.270, .078), (0, -.350, .070), (.030, -.420, .110), (.060, -.440, .180)], [.030, .021, .013, .006], F, 8, 4)
    flat(m, [(.058, -.438, .170), (.070, -.446, .205), (.078, -.448, .250)], [.006, .034, .001], [.006, .010, .001], C, 8, steps=3)
    for i, (y, z, L) in enumerate(((.110, .452, .034), (.050, .400, .038), (.030, .300, .040), (-.030, .262, .044), (-.095, .240, .040), (-.160, .185, .032), (-.225, .135, .026), (-.290, .108, .020))):
        q = t.find_nearest(V((0, y, z)))[0]
        flat(m, [(0, q.y, q.z - .010), (0, q.y - .008, q.z + L * .5), (0, q.y - .022, q.z + L)], [.022, .014, .001], [.0065, .0045, .001], C, 7, (0, 1, .2), 2)
    for s in (-1, 1):
        peep(m, s * .053, .238, .388, .0240, iris='S#ffc93c')
        horn(m, [(s * .046, .120, .428), (s * .060, .085, .466), (s * .060, .050, .500), (s * .050, .034, .528)], .0165, IVORY, 8, 10, .05)
        flat(m, [(s * .082, .140, .375), (s * .125, .120, .395), (s * .160, .092, .385)], [.024, .022, .002], [.007, .006, .002], C, 8, (0, 0, 1), 3)
        m.ball(s * .017, .332, .342, .0052, '#2a1a1a', 0)
        m.cone(s * .024, .312, .290, .0055, -.018, IVORY, 6) if False else m.tube([(s * .026, .316, .312), (s * .026, .318, .296)], [.0055, .0008], IVORY, 6, 1)
        for y in (-.095, .070):
            for k in (-1, 0, 1):
                m.tube([(s * .066 + k * .016, y + .044, .014), (s * .066 + k * .018, y + .062, .005)], [.0068, .0010], IVORY, 5, 1)
    m.tube([(-.040, .296, .308), (-.018, .326, .302), (0, .332, .306), (.018, .326, .302), (.040, .296, .308)], .0028, '#4a1f1f', 4, 3)

@wear('w_pet8', 4620)                                    # bunny
def _(m):
    F, C = 'T~plain', '#fff8f2~plain'
    def body(q):
        q.ball(0, -.070, .130, .112, F, 3, 1, 1.02, 1.0); q.ball(0, .045, .145, .082, F, 2, 1, 1, 1.15)
        for s in (-1, 1):
            q.ball(s * .078, -.060, .085, .066, F, 2, .75, 1.2, 1.1); q.ball(s * .080, .035, .024, .030, F, 1, .95, 2.1, .75)
            q.ball(s * .036, .105, .070, .025, F, 1, sz=1.8); q.ball(s * .036, .120, .022, .025, F, 1, sy=1.4, sz=.75)
    def head(q):
        q.ball(0, .125, .300, .098, F, 3, 1.02, 1.0, .96); q.ball(0, .205, .275, .044, F, 2, 1.3, .95, .85)
        for s in (-1, 1):
            q.ball(s * .054, .165, .268, .048, F, 2)
    m.fuse(body, F, .012, 6, 760); m.fuse(head, F, .010, 5, 560)
    t = m.surface()
    m.decal(t, (0, .6, .262), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 16) * .052, sin(TAU * i / 16) * .032) for i in range(16)], C, .003, .02)
    m.decal(t, (0, .6, .150), (-1, 0, 0), (0, 0, 1), [(cos(TAU * i / 14) * .048, sin(TAU * i / 14) * .060) for i in range(14)], C, .003, .03)
    m.lathe_y(0, .242, .288, [(.0125, -.010), (.0115, .003), (.0001, .007)], 'S#f08aa0', 3)
    m.tube([(-.020, .240, .264), (-.010, .246, .258), (0, .247, .270), (.010, .246, .258), (.020, .240, .264)], .0024, '#5a3230', 4, 3)
    for s in (-1, 1):
        m.box(s * .0058, .243, .240, .0105, .006, .020, '#ffffff', .002)
        peep(m, s * .054, .196, .322, .0230)
        P = [(s * .036, .105, .372), (s * .056, .090, .450), (s * .078, .070, .540), (s * .092, .064, .610)]
        flat(m, P, [.020, .035, .034, .004], [.012, .013, .011, .003], F, 11, (1, .1, 0), 4)
        flat(m, [(x, y + .0075, z) for x, y, z in P[:3]] + [(s * .088, .070, .585)], [.011, .022, .020, .001], [.007, .008, .007, .001], '#f6b6c8~plain', 9, (1, .1, 0), 3)
        for k in range(3):
            m.tube([(s * .030, .232, .276 - k * .007), (s * .105, .226, .286 - k * .018)], [.0014, .0005], '#f8fafc', 3, 1)
    puff(m, 0, -.190, .150, .046, C, .30, 14, 9, 7)
    bow(m, 0, .165, .205, .042, .038, 'U~cloth')
