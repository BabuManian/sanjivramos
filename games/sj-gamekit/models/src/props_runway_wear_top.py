"""Runway Rush: tops and outerwear (pack 'runway'), slots 'top' and 'outer' of sj-runway/catalog3d.js.
Frames (SPEC-3D.md section 2): chest / back = floor origin, figure standing, nose to +Y (like p_shirt*); arm = RIGHT shoulder joint at the origin,
elbow at z = -.29 (like p_arm1); fore = elbow at the origin, cuff near -.27, no hand (the hand belongs to the body); skirt = floor origin,
hangs from ~.94 (coat tails, the renderer sways it about z = .80).
Tops sit 4-10 mm outside the people pack's shirt (BODY), jackets and coats 16-24 mm, because they are worn over a top.
T = the item's main colour (patterns are painted only on T), U = its accent colour, S / M = fixed colours (buttons, zips, gems, metal)."""
from lib import model, TAU
from mathutils import Vector as V, noise
from props_people import along, sgn, limb, mark, on, oval, star, heart, seam, BODY, JOINT, BALL, SLV
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
sat = lambda v: max(0.0, min(1.0, v))


def part(name, tris, angle=50, clean=True, near=.009):
    """@part: a model of the runway pack, origin as the segment says (never put on the ground)"""
    def deco(fn):
        def run(m):
            m.clean, m.near = clean, near
            fn(m)
        return model('runway', name, angle=angle, ground=False, max_tris=tris, exact=True)(run)
    return deco


# ====================================================================== the body shell the clothes are cut from
P_EXP = 2.45
E = 2 / P_EXP
PROF = [(.725, .229, .140, 0)] + BODY                    # rows (z, half width, half depth, y), a little below the shirt's hem for jackets
_TT = [along(PROF, i / 1500) for i in range(1501)]

def tz(z):
    """the profile parameter at height z"""
    if z <= _TT[0][0]:
        return 0.0
    if z >= _TT[-1][0]:
        return 1.0
    lo, hi = 0, 1500
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if _TT[mid][0] < z:
            lo = mid
        else:
            hi = mid
    a, b = _TT[lo][0], _TT[hi][0]
    return (lo + (z - a) / max(1e-9, b - a)) / 1500

def prof(z):
    return along(PROF, tz(z))

def bp(a, z, g=0.0):
    """a point on the body shell grown by g: a = pi/2 in front, 0 at the right side"""
    _, w, d, y = prof(z)
    c, s = cos(a), sin(a)
    return V((sgn(c, E) * (w + g), y + sgn(s, E) * (d + g), z))

def outside(p, g=.010):
    """pushes a point out of the body shell grown by g"""
    p = V(p)
    if not .725 <= p.z <= 1.468:
        return p
    _, w, d, y = prof(p.z)
    x, q = p.x, p.y - y
    r = ((abs(x) / (w + g)) ** P_EXP + (abs(q) / (d + g)) ** P_EXP) ** (1 / P_EXP)
    return V((x / r, y + q / r, p.z)) if r < 1 else p

def sm(x):
    """1 at 0, smoothly 0 from |x| = 1"""
    return .5 + .5 * cos(pi * min(1.0, abs(x)))

def df(a):
    """angle from the front centre, 0 … pi"""
    return abs((a - pi / 2 + pi) % TAU - pi)

def db(a):
    return pi - df(a)

def crew(top=1.458, front=.040, back=.004, w=.95):
    return lambda a: top - front * sm(df(a) / w) - back * sm(db(a) / w)

def vneck(top=1.458, depth=.16, w=.55, back=.0):
    return lambda a: top - depth * max(0.0, 1 - df(a) / w) ** 1.1 - back * sm(db(a) / .9)

def shell(m, mat, lo=.80, hi=1.458, g=.008, nu=30, nv=13, gap=0.0, fold=0.0, seed=0.0, gz=None):
    """a garment round the torso from the hem lo to the top edge hi (heights, or functions of the angle a).
    gap: angle left open in front on each side (a number or a function of v); gz(a, z): extra width; folds only push outwards"""
    L = lo if callable(lo) else (lambda a, h=lo: h)
    H = hi if callable(hi) else (lambda a, h=hi: h)
    G = gap if callable(gap) else (lambda v, h=gap: h)
    closed = not (callable(gap) or gap)
    def f(u, v):
        gp = G(v)
        a = pi / 2 + gp + (TAU - 2 * gp) * u
        t0, t1 = tz(L(a)), tz(H(a))
        z, w, d, y = along(PROF, t0 + (t1 - t0) * v)
        gg = g + (gz(a, z) if gz else 0.0)
        c, s = cos(a), sin(a)
        k = 1 + (fold * (.5 + .5 * noise.noise(V((c * 2.2 + seed, s * 2.2, z * 7)))) if fold else 0)
        return V((sgn(c, E) * (w * k + gg), y + sgn(s, E) * (d * k + gg), z))
    m.grid(f, nu, nv, mat, closed=closed)
    f.nu, f.closed = nu, closed
    return f

def row(f, v, n=None, closed=None, lift=0.0):
    n = n or f.nu
    closed = f.closed if closed is None else closed
    P = [f(i / n, v) for i in range(n if closed else n + 1)]
    if lift:
        P = [p + V((p.x, p.y, 0)).normalized() * lift for p in P]
    return P

def lining(m, f, mat, nv, inset=.004, v0=0.0, v1=1.0, light=-.25, nu=None):
    """the inside of an open garment, seen through the front"""
    def h(u, v):
        p = f(1 - u, v0 + (v1 - v0) * v)
        r = V((p.x, p.y, 0))
        return p - r.normalized() * inset
    old, m.light = m.light, light
    m.grid(h, nu or f.nu, nv, mat, closed=f.closed)
    m.light = old

def edge(m, P, r, mat, closed=False, light=-.06, seg=4):
    old, m.light = m.light, light
    m.tube(P, r, mat, seg, 1, closed=closed, soft=False)
    m.light = old

def front_edges(m, f, r, mat, nv=12, light=-.04):
    """the two front edges of an open jacket"""
    for k in (0, 1):
        edge(m, [f(k, v / nv) for v in range(nv + 1)], r, mat, light=light)

_REF = {}
def ref(m, g=.008):
    """an invisible shell round the body to lay straps, sashes and trims on"""
    if g not in _REF:
        _REF[g] = m._part(lambda q: q.grid(lambda u, v: bp(pi / 2 + TAU * u, mix(.725, 1.466, v), g), 36, 30, 'T~cloth', cap=(True, True))).surface()
    return _REF[g]

def mk(m, t, pts, mat, lift=.004, fine=.03, back=False):
    """a flat shape (x, z) laid on the front (or the back) of the surface t"""
    if not back:
        return mark(m, t, pts, mat, lift, fine)
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    m.decal(t, (0, -1, 0), (1, 0, 0), (0, 0, 1), pts if a > 0 else pts[::-1], mat, lift, fine)

def btn(m, t, x, z, r=.0085, mat='S#f4f1e8', lift=.001, holes=False):
    """a button on the front of t"""
    p, n = on(t, x, z, lift)
    with m.at(p.x, p.y, p.z, rz=-math.atan2(n.x, n.y)):
        m.lathe_y(0, 0, 0, [(r * .94, 0), (r, .0025), (r * .80, .0048), (.0001, .0040)], mat, 8)
    return p

def stud(m, p, r, mat, n=None):
    """a little dome at p looking along n (default: out from the body's axis)"""
    p = V(p)
    n = V(n) if n else V((p.x, p.y, 0)).normalized()
    with m.at(p.x, p.y, p.z, rz=-math.atan2(n.x, n.y), rx=math.asin(max(-1, min(1, n.z)))):
        m.lathe_y(0, 0, 0, [(r, -.001), (r, .0015), (r * .62, r * .8), (.0001, r * .95)], mat, 8)

def onb(t, x, z, lift=0.0):
    """like on(), from behind"""
    hit, n = t.ray_cast(V((x, -1, z)), V((0, 1, 0)))[:2]
    if hit is None:
        hit, n = t.find_nearest(V((x, -.1, z)))[:2]
    n = -n if n.y > 0 else n
    return hit + n * lift, n

def onside(t, y, z, s=1, lift=0.0):
    hit, n = t.ray_cast(V((s, y, z)), V((-s, 0, 0)))[:2]
    if hit is None:
        hit, n = t.find_nearest(V((s * .3, y, z)))[:2]
    n = -n if n.x * s < 0 else n
    return hit + n * lift, n

def sides(m, t, z0=.82, z1=1.27, w=.0032, mat='T~cloth'):
    for s in (-1, 1):
        seam(m, t, [(s * .4, .0, z0), (s * .4, -.002, mix(z0, z1, .5)), (s * .4, -.010, z1)], w, mat, toward=(-s, 0, 0))

def bow(m, x, y, z, w, mat, tails=.06, turn=0.0, rz=0.0, seg=5):
    """a small ribbon bow facing +Y (rz turns it round the body)"""
    with m.at(x, y, z, rz=rz, ry=turn):
        for s in (-1, 1):
            m.tube([(0, 0, 0), (s * w * .55, .004, w * .42), (s * w, .002, w * .30), (s * w * .95, .002, -w * .25), (s * w * .5, .004, -w * .30), (0, 0, 0)], [w * .16, w * .26, w * .30, w * .28, w * .22, w * .16], mat, seg, 2)
            if tails:
                m.tube([(0, 0, 0), (s * w * .30, .004, -tails * .5), (s * w * .55, .000, -tails)], [w * .14, w * .16, w * .18], mat, 4, 2)
        m.ball(0, .006, 0, w * .22, mat, 1, 1, .8, 1.1)

def ruffle(m, P, N, h, mat, waves=None, amp=.35, droop=(0, 0, -1), rows=2, both=False, light=0.0):
    """a frill along the points P: a strip h wide that hangs along droop and waves out along the normals N"""
    n = len(P) - 1
    waves = waves or max(3, n // 2)
    D = V(droop).normalized()
    old, m.light = m.light, light
    def f0(u, v):
        i = round(u * n)
        w = sin(TAU * waves * u) * amp * h * v
        return P[i] + N[i] * (w + .004) + D * h * v
    a, b, c = f0(0, 0), f0(1 / n, 0), f0(0, 1 / rows)
    flip = (b - a).cross(c - a).dot(N[0]) < 0          # the front of the frill looks along N
    f = (lambda u, v: f0(1 - u, v)) if flip else f0
    m.grid(f, n, rows, mat, closed=False)
    if both:
        m.light = light - .25
        m.grid(lambda u, v: f0(u if flip else 1 - u, v) - N[round((u if flip else 1 - u) * n)] * .0025, n, rows, mat, closed=False)
    m.light = old


# ====================================================================== sleeves
def grow(R, g, gy=0.0, k=1.0):
    return [(z, w + g * (k if z > .0 else 1), d + g * (k if z > .0 else 1), y + gy) for z, w, d, y in R]

ARM = JOINT + [(-.285, .067, .071, -.011), (-.23, .070, .074, -.009), (-.13, .078, .082, -.002)] + BALL     # = p_arm1
SHORT = [(-.245, .078, .082, -.005), (-.19, .078, .083, -.003), (-.12, .080, .085, 0)] + BALL             # = p_arm0
FORE = [(-.250, .050, .054, .010)] + SLV                                                                   # = p_fore1

def slv(m, R, mat='T~cloth', nu=16, nv=10, fold=.04, hem=0.0, hemmat=None, seed=7, inner=True):
    """a sleeve through rows (z, half width, half depth, y); folds only push outwards. hem: a rolled edge round the open end"""
    def f(u, v):
        z, w, d, y = along(R, v)
        a = TAU * u
        k = 1 + fold * (.5 + .5 * noise.noise(V((cos(a) * 2 + seed, sin(a) * 2, z * 12))))
        return V((cos(a) * w * k, y + sin(a) * d * k, z))
    m.grid(f, nu, nv, mat, cap=(not hem, True))
    if hem:
        edge(m, [f(i / nu, 0) for i in range(nu)], hem, hemmat or mat, True, -.08)
        if inner:
            old, m.light = m.light, -.5
            m.raw([f(i / nu, .0) + V((0, 0, .010)) for i in range(nu)][::-1], [tuple(range(nu))], mat)
            m.light = old
    f.nu, f.closed = nu, True
    return f

def ring(R, z, n=16, lift=0.0):
    """the ring of a sleeve R at height z"""
    for (z0, w0, d0, y0), (z1, w1, d1, y1) in zip(R, R[1:]):
        if z0 <= z <= z1:
            k = (z - z0) / (z1 - z0)
            w, d, y = mix(w0, w1, k), mix(d0, d1, k), mix(y0, y1, k)
            break
    else:
        _, w, d, y = R[0]
    return [V((cos(TAU * i / n) * (w + lift), y + sin(TAU * i / n) * (d + lift), z)) for i in range(n)]

def band(m, R, z0, z1, mat, lift=.003, n=16):
    """a raised band round a sleeve between z0 and z1"""
    def f(u, v):
        p = ring(R, mix(z0, z1, v), n, lift + (.0015 if 0 < v < 1 else -.001))
        return p[round(u * n) % n]
    m.grid(f, n, 3, mat)

def cuffring(m, r, z0, z1, mat='T~cloth', d=.004, y=.010, n=16, inner=True):
    """a cuff: a short tube with a dark inside, open at the bottom"""
    m.grid(lambda u, v: V((cos(TAU * u) * (r + (d if 0 < v < 1 else 0)), y + sin(TAU * u) * (r * 1.07 + (d if 0 < v < 1 else 0)), z0 + (z1 - z0) * v)), n, 3, mat)
    if inner:
        old, m.light = m.light, -.5
        m.raw([(cos(TAU * i / n) * r * .97, y + sin(TAU * i / n) * r * 1.04, z0 + .006) for i in range(n)][::-1], [tuple(range(n))], mat)
        m.light = old

def knit(m, r, z0, h, mat='T~cloth', y=.010, n=12, k=1.07):
    """a ribbed cuff"""
    def g(u, v):
        i = round(u * n * 4) % (n * 4)
        q = r + (.0040 if i % 4 in (1, 2) else 0) - (.004 if v in (0, 1) else 0)
        return V((cos(TAU * u) * q, y + sin(TAU * u) * q * k, z0 + h * v))
    m.grid(g, n * 4, 3, mat)
    old, m.light = m.light, -.5
    m.raw([(cos(TAU * i / 14) * (r - .004), y + sin(TAU * i / 14) * (r - .004) * k, z0 + .006) for i in range(14)][::-1], [tuple(range(14))], mat)
    m.light = old

def waistrib(m, f, n, z, h, grow_=.006, mat='T~cloth', v=.0):
    """a knitted band round the hem of a shell f"""
    P = row(f, v, n * 4, True)
    def g(u, w):
        i = round(u * n * 4) % (n * 4)
        d = V((P[i].x, P[i].y, 0)).normalized()
        return V((P[i].x, P[i].y, z + h * w)) + d * (grow_ + (.0050 if i % 4 in (1, 2) else 0) - (.005 if w in (0, 1) else 0))
    m.grid(g, n * 4, 3, mat)


# ====================================================================== TOPS
@part('r_tee_chest', 2400)                               # classic tee: U = ringer collar and the sleeve bands
def _(m):
    f = shell(m, 'T~cloth', .800, crew(), .007, 32, 15, fold=.022)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    edge(m, row(f, 1, 28, lift=.002), .0105, 'U~cloth', True, -.02, 6)
    t = m.surface()
    sides(m, t)
    m.light = -.30; m.tube(row(f, .035, 32, lift=.0008), .0014, 'T~cloth', 3, 1, closed=True); m.light = 0

@part('r_tee_arm', 900)
def _(m):
    R = grow(SHORT, .006)
    slv(m, R, 'T~cloth', 18, 9, .035, .0075, 'U~cloth')
    band(m, R, -.236, -.222, 'U~cloth', .002, 18)


def collar(m, mat, gap=.24, back=1.428, front=1.372, w=.62, g=.014, top=1.478, rx=.114, ry=.096, y0=-.020, nu=20, roll=.010, rim=None, under=None):
    """a shirt collar: from the stand round the neck down over the shoulders, its points in front"""
    def f(u, v, inset=0.0):
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        c, s = cos(a), sin(a)
        p0 = V((c * (rx - inset), y0 + s * (ry - inset), top))
        p1 = bp(a, back - (back - front) * sm(df(a) / w), g - inset)
        return p0.lerp(p1, v) + V((c, s, 0)) * roll * sin(pi * v)
    m.grid(lambda u, v: f(1 - u, v), nu, 3, mat, closed=False)        # (u runs clockwise here, so the top faces look up)
    old, m.light = m.light, -.25
    m.grid(lambda u, v: f(u, v, .003), nu, 3, under or mat, closed=False)
    m.light = old
    edge(m, [f(i / nu, 1, .0015) for i in range(nu + 1)], .0032, rim or mat, False, -.04, 4)
    for k in (0, 1):
        edge(m, [f(k, v / 3, .0015) for v in range(4)], .0030, rim or mat, False, -.04, 4)
    return f

def stand(m, mat, z0=1.445, z1=1.480, rx=.110, ry=.092, y0=-.020, n=20, gap=0.0):
    """the band round the neck under a collar"""
    def f(u, v):
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        k = 1 + .10 * (1 - v) ** 2
        return V((cos(a) * rx * k, y0 + sin(a) * ry * k, mix(z0, z1, v)))
    m.grid(f, n, 2, mat, closed=not gap)
    return f

def column(f, u, n=12, v0=0.0, v1=1.0, lift=0.0):
    P = [f(u, mix(v0, v1, j / n)) for j in range(n + 1)]
    return [p + V((p.x, p.y, 0)).normalized() * lift for p in P] if lift else P

@part('r_tank_chest', 2400)                              # tank top: U = the binding round the neck and the armholes
def _(m):
    def hi(a):
        c = abs(cos(a))
        base = 1.300 - .030 * sm(df(a) / .55) if sin(a) > 0 else 1.335 - .020 * sm(db(a) / .55)
        return base - .118 * sat((c - .42) / .58) ** 1.25
    f = shell(m, 'T~cloth', .800, hi, .007, 36, 13, fold=.020)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    edge(m, row(f, 1, lift=.001), .0042, 'U~cloth', True, 0)
    t, r = m.surface(), ref(m, .007)
    for s in (-1, 1):
        S = [(s * .126, .15, 1.292), (s * .146, .10, 1.385), (s * .152, .02, 1.424), (s * .150, -.06, 1.405), (s * .132, -.12, 1.335)]
        m.strip(r, S, .034, 'T~cloth', .002, 4, 2)
        for k in (-1, 1):
            m.strip(r, [(x + s * k * .017, y, z) for x, y, z in S], .007, 'U~cloth', .0045, 4, 1)
    sides(m, t, .82, 1.15)

@part('r_longtee_chest', 2400)                           # long sleeve tee: U = two stripes over the chest
def _(m):
    f = shell(m, 'T~cloth', .800, crew(), .007, 32, 15, fold=.020)
    for z in (1.150, 1.215):
        shell(m, 'U~cloth', z, z + .036, .0125, 32, 1)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    edge(m, row(f, 1, 28, lift=.002), .0105, 'T~cloth', True, -.08, 6)
    t = m.surface()
    sides(m, t)
    m.light = -.30; m.tube(row(f, .035, 32, lift=.0008), .0014, 'T~cloth', 3, 1, closed=True); m.light = 0

@part('r_longtee_arm', 900)
def _(m):
    R = grow(ARM, .005)
    slv(m, R, 'T~cloth', 16, 14, .05)
    band(m, R, -.115, -.095, 'U~cloth', .0015); band(m, R, -.080, -.060, 'U~cloth', .0015)

@part('r_longtee_fore', 900)
def _(m):
    slv(m, grow(FORE, .007), 'T~cloth', 16, 11, .05)
    knit(m, .0615, -.272, .052, 'T~cloth', .010, 12)

@part('r_crop_chest', 2400)                              # crop top: U = lettuce trim, neckline and a little heart
def _(m):
    lo = lambda a: 1.060 - .012 * sm(df(a) / 1.2)
    f = shell(m, 'T~cloth', lo, crew(1.458, .070, .0, 1.05), .007, 32, 9, fold=.016)
    P = row(f, 0, 48)
    N = [V((p.x, p.y, 0)).normalized() for p in P]
    ruffle(m, P + [P[0]], N + [N[0]], .020, 'U~cloth', 24, .40, rows=1, light=-.02)
    edge(m, row(f, 1, lift=.0015), .0050, 'U~cloth', True, 0)
    t = m.surface()
    mk(m, t, heart(-.085, 1.250, .034), 'U~cloth', .004, .02)

@part('r_crop_arm', 900)                                 # a puffed cap sleeve
def _(m):
    def f(u, v):
        a, q = TAU * u, pi * v
        r = (.074 + .028 * sin(q) ** .8) * (1 + .06 * sin(a * 8) * sin(q) ** 2)
        return V((cos(a) * r, -.004 + sin(a) * r * 1.04, -.150 + .195 * v))
    m.grid(f, 32, 7, 'T~cloth', cap=(False, True))
    P = [f(i / 32, 0) for i in range(33)]
    N = [V((p.x, p.y + .004, 0)).normalized() for p in P]
    ruffle(m, P, N, .014, 'U~cloth', 12, .45, rows=1, light=-.02)
    old, m.light = m.light, -.5; m.raw([f(i / 32, 0) + V((0, 0, .006)) for i in range(32)][::-1], [tuple(range(32))], 'T~cloth'); m.light = old

@part('r_hoodie_chest', 2400)                            # hoodie: U = lining of the hood and the strings
def _(m):
    f = shell(m, 'T~cloth', .790, crew(1.452, .026), .016, 28, 12, fold=.032)
    waistrib(m, f, 14, .772, .036, .004)
    edge(m, row(f, 1, 22, lift=-.002), .015, 'T~cloth', True, -.04, 6)
    t = m.surface()
    pocket = [(-.120, .855), (.120, .855), (.120, .940), (.082, 1.012), (-.082, 1.012), (-.120, .940)]
    m.light = -.06; mk(m, t, pocket, 'T~cloth', .010, .04); m.light = 0
    for s in (-1, 1):
        seam(m, t, [(s * .082, 1, 1.010), (s * .101, 1, .978), (s * .118, 1, .942)], .007, lift=.0125)
    sides(m, t, .82, 1.27)
    def hood(u, v, r=1.0, dz=0.0):                       # lying on the back, open towards the neck
        a = pi + pi * u
        q = pi * v
        w = .150 * r
        return V((cos(a) * (.104 + w * .54 * sin(q)), -.034 + sin(a) * (.084 + w * .92 * sin(q)), 1.452 + dz - cos(q) * .060 * r - .030 * (1 + sin(a)) + .012))
    m.grid(lambda u, v: hood(u, v, 1.0, -.040), 16, 7, 'T~cloth', closed=False)
    m.grid(lambda u, v: hood(1 - u, .55 + .45 * v, .86, -.044), 12, 4, 'U~cloth', closed=False)
    m.tube([(cos(a) * .124, -.024 + sin(a) * .104, 1.454 - .030 * max(0, sin(a))) for a in (TAU * i / 16 for i in range(16))], .020, 'T~cloth', 6, 1, closed=True)
    for s in (-1, 1):
        m.tube([(s * .040, .100, 1.424), (s * .046, .150, 1.36), (s * .043, .170, 1.27), (s * .046, .176, 1.20 - .02 * s)], .0056, 'U~cloth', 5, 3)
        m.tube([(s * .046, .176, 1.205 - .02 * s), (s * .046, .176, 1.178 - .02 * s)], .0075, 'M#c9ced6', 6, 1); m.torus(s * .040, .100, 1.426, .0095, .0035, 'M#c9ced6', 10, 4, axis='y')

@part('r_hoodie_arm', 900)
def _(m):
    slv(m, grow(ARM, .013, k=1.1), 'T~cloth', 16, 14, .07)

@part('r_hoodie_fore', 900)
def _(m):
    slv(m, [(-.228, .064, .069, .010)] + grow(SLV, .013), 'T~cloth', 16, 11, .07)
    knit(m, .0645, -.275, .062, 'T~cloth', .010, 12)

@part('r_blouse_chest', 2400)                            # puff blouse: U = ribbon tie at the neckline
def _(m):
    hi = lambda a: 1.452 - .085 * sm(df(a) / .85) - .010 * sm(db(a) / .9)
    f = shell(m, 'T~cloth', .800, hi, .010, 30, 12, fold=.040)
    edge(m, row(f, 0), .0060, 'T~cloth', True)
    N = row(f, 1, 30, lift=.0025)
    edge(m, N, .0065, 'T~cloth', True, -.02, 6)
    edge(m, [p + V((0, 0, -.010)) + V((p.x, p.y, 0)).normalized() * .003 for p in N], .0032, 'U~cloth', True, 0, 4)
    t = m.surface()
    p = on(t, 0, 1.358, .004)[0]
    bow(m, p.x, p.y + .004, p.z, .030, 'U~cloth', .055)
    for z in (1.300, 1.240, 1.180, 1.120, 1.060):
        btn(m, t, 0, z, .0060, 'S#fbf7ef')
    m.light = -.25
    for k in range(-3, 4):                              # gathers under the neckline
        x = k * .028
        q = on(t, x, 1.352 - .012 * abs(k), .0015)[0]; r = on(t, x * 1.15, 1.290 - .012 * abs(k), .0015)[0]
        m.tube([q, r], .0022, 'T~cloth', 3, 1)
    m.light = 0
    sides(m, t)

@part('r_blouse_arm', 900)                               # big puffed short sleeve with a ribbon band
def _(m):
    def f(u, v):
        a, q = TAU * u, pi * v
        r = (.068 + .052 * sin(q) ** .75) * (1 + .07 * sin(a * 9) * sin(q) ** 1.5)
        return V((cos(a) * r, -.004 + sin(a) * r * 1.04, -.228 + .274 * v))
    m.grid(f, 27, 7, 'T~cloth', cap=(False, True))
    edge(m, [V((cos(TAU * i / 18) * .072, -.004 + sin(TAU * i / 18) * .075, -.226)) for i in range(18)], .0085, 'U~cloth', True, 0, 5)
    old, m.light = m.light, -.5; m.raw([f(i / 27, 0) + V((0, 0, .008)) for i in range(27)][::-1], [tuple(range(27))], 'T~cloth'); m.light = old

@part('r_corset_chest', 2400)                            # corset: U = lacing and lace trim; boning channels, eyelets
def _(m):
    lo = lambda a: .865 - .050 * sm(df(a) / .55) - .012 * sm(db(a) / .5)
    def hi(a):
        d = df(a)
        if sin(a) > 0 or d < pi / 2:
            return 1.236 + .072 * sm((d - .34) / .42) - .010 * sm(d / .12) + .008 * sm(db(a) / 1.4)
        return 1.236 - .010 * sm(db(a) / 1.0)
    f = shell(m, 'T~cloth', lo, hi, .006, 32, 10)
    edge(m, row(f, 0, 20, lift=.0015), .0050, 'U~cloth', True, 0)
    edge(m, row(f, 1, 28, lift=.0015), .0050, 'U~cloth', True, 0)
    P = row(f, 1, 34, lift=.003)
    N = [V((p.x, p.y, 0)).normalized() for p in P]
    ruffle(m, P + [P[0]], N + [N[0]], .016, 'U~cloth', 24, .35, droop=(0, 0, 1), rows=1, light=.0)
    m.light = -.18
    for u in (.07, .22, .38, .5, .62, .78, .93):   # boning
        edge(m, column(f, u, 6, .05, .95, .0016), .0030, 'T~cloth', False, -.18, 3)
    m.light = 0
    t = m.surface()
    L = []
    for k in range(6):                                   # eyelets and the criss-cross lacing at the front
        z = .885 + k * .062
        a, b = on(t, -.020, z, .002)[0], on(t, .020, z, .002)[0]
        for p in (a, b):
            m.torus(p.x, p.y, p.z, .0052, .0018, 'M#d8dbe2', 6, 3, axis='y')
        L.append((a, b))
    for (a0, b0), (a1, b1) in zip(L, L[1:]):
        m.tube([a0 + V((0, .003, 0)), b1 + V((0, .003, 0))], .0024, 'U~cloth', 4, 1)
        m.tube([b0 + V((0, .004, 0)), a1 + V((0, .004, 0))], .0024, 'U~cloth', 4, 1)
    a, b = L[-1]
    p = (a + b) / 2 + V((0, .006, .006))
    bow(m, p.x, p.y, p.z, .020, 'U~cloth', .045, seg=4)
    m.light = -.4; m.strip(t, [(0, 1, .860), (0, 1, 1.05), (0, 1, 1.24)], .022, 'T~cloth', .0012, 4, 1, toward=(0, -1, 0)); m.light = 0

@part('r_sweater_chest', 2400)                           # chunky sweater: U = the collar and a yoke of diamonds; cables in front
def _(m):
    f = shell(m, 'T~cloth', .800, crew(1.452, .030), .017, 30, 13, fold=.030)
    waistrib(m, f, 21, .772, .044, .006)
    edge(m, row(f, 1, 24, lift=-.002), .022, 'U~cloth', True, -.02, 7)
    t = m.surface()
    for k, z in enumerate((1.205, 1.272)):
        m.strip(t, [V((f(i / 28, tz(z)).x * 1.3, f(i / 28, tz(z)).y * 1.3, z)) for i in range(28)], .011, 'U~cloth', .004, 1, 1, closed=True)
    for i in range(22):
        a = pi / 2 + TAU * i / 22
        n = V((cos(a), sin(a), 0))
        q = t.ray_cast(V((0, 0, 1.238)) + n * .6, -n)
        if q[0]:
            s = V((-n.y, n.x, 0)); c = q[0] + q[1] * .004
            m.raw([c - s * .014, c - V((0, 0, .020)), c + s * .014, c + V((0, 0, .020))], [(0, 1, 2, 3)], 'U~cloth')
    for x in (-.080, .080):                              # two cables
        for i in range(8):
            for s in (-1, 1):
                a, b = on(t, x - s * .011, .860 + i * .038, .004)[0], on(t, x + s * .011, .898 + i * .038, .004 + .003 * s)[0]
                m.tube([a, b], .0078, 'T~cloth', 4, 1)

@part('r_sweater_arm', 900)
def _(m):
    R = grow(ARM, .014, k=1.1)
    slv(m, R, 'T~cloth', 16, 14, .06)
    for i in range(6):                                   # a cable down the outside
        for s in (-1, 1):
            z = -.300 + i * .042
            a, b = ring(R, z, 32, .002)[(32 - s * 2) % 32], ring(R, z + .042, 32, .004 + .002 * s)[(32 + s * 2) % 32]
            m.tube([a, b], .0068, 'T~cloth', 4, 1)
    band(m, R, -.050, -.030, 'U~cloth', .003)

@part('r_sweater_fore', 900)
def _(m):
    slv(m, [(-.230, .066, .071, .010)] + grow(SLV, .013), 'T~cloth', 16, 11, .06)
    knit(m, .0660, -.278, .070, 'T~cloth', .010, 12)

@part('r_tube_chest', 2400)                              # tube top, ruched all round: U = the twisted knot in front
def _(m):
    hi = lambda a: 1.282 + .016 * sm(df(a) / .9) - .010 * sat(abs(cos(a)) - .4)
    gz = lambda a, z: .0045 * (.5 + .5 * cos(TAU * (z - 1.02) / .0234))
    f = shell(m, 'T~cloth', 1.020, hi, .006, 30, 24, gz=gz)
    edge(m, row(f, 0, lift=.001), .0060, 'T~cloth', True, -.04)
    edge(m, row(f, 1, lift=.001), .0060, 'T~cloth', True, -.04)
    t = m.surface()
    p = on(t, 0, 1.180, .006)[0]
    m.ball(p.x, p.y + .004, p.z, .022, 'U~cloth', 2, 1.1, .75, 1.2)
    for s in (-1, 1):
        for dz in (-.022, .022):
            q = on(t, s * .060, 1.180 + dz * 1.6, .004)[0]
            m.tube([p + V((s * .010, .004, dz * .4)), (p + q) / 2 + V((0, .010, 0)), q], [.012, .010, .006], 'U~cloth', 6, 2)

@part('r_jersey_chest', 2400)                            # team jersey: U = V-neck, side panels, shoulder yoke and the number 17
def _(m):
    f = shell(m, lambda i, j: 'U~cloth' if j >= 12 or (i in (7, 8, 23, 24) and j < 12) else 'T~cloth', .790, vneck(1.456, .090, .45), .010, 32, 15, fold=.022)
    edge(m, row(f, 0), .0060, 'T~cloth', True)
    edge(m, row(f, 1, 32, lift=.003), .0110, 'U~cloth', True, -.02, 6)
    t = m.surface()
    one = lambda x, z, h: [(x, z), (x + h * .18, z), (x + h * .18, z + h), (x + h * .04, z + h), (x - h * .08, z + h * .86), (x - h * .08, z + h * .76), (x, z + h * .80)]
    seven = lambda x, z, h: [(x, z + h), (x, z + h * .84), (x + h * .34, z + h * .84), (x + h * .06, z), (x + h * .26, z), (x + h * .56, z + h * .90), (x + h * .56, z + h)]
    flip = lambda P: [(-x, z) for x, z in P]            # shapes are drawn as seen; the front is seen with +x on the left
    mk(m, t, flip(one(-.070, 1.020, .150)), 'U~cloth', .004, .03); mk(m, t, flip(seven(-.005, 1.020, .150)), 'U~cloth', .004, .03)
    mk(m, t, one(-.110, .930, .260), 'U~cloth', .004, .04, back=True)
    mk(m, t, seven(.005, .930, .260), 'U~cloth', .004, .04, back=True)

@part('r_jersey_arm', 900)
def _(m):
    R = grow([(-.250, .080, .084, -.005), (-.19, .080, .085, -.003), (-.12, .081, .086, 0)] + BALL, .006)
    slv(m, R, 'T~cloth', 18, 9, .03, .0070, 'U~cloth')
    for z in (-.215, -.195):
        band(m, R, z - .007, z + .007, 'U~cloth', .002, 18)

@part('r_shirt_chest', 2400)                             # button shirt: U = piping of the collar, the placket and the pocket
def _(m):
    lo = lambda a: .785 + .050 * abs(cos(a)) ** 2
    f = shell(m, 'T~cloth', lo, crew(1.458, .022), .007, 30, 14, fold=.018)
    edge(m, row(f, 0), .0050, 'T~cloth', True)
    stand(m, 'T~cloth', 1.446, 1.476, .112, .094, -.020, 20, .20)
    collar(m, 'T~cloth', .24, 1.426, 1.372, .62, .014, 1.476, rim='U~cloth')
    t = m.surface()
    m.light = .04; mk(m, t, [(-.016, .79), (.016, .79), (.016, 1.40), (-.016, 1.40)], 'T~cloth', .0035, .04); m.light = 0
    for s in (-1, 1):
        seam(m, t, [(s * .0175, 1, .80), (s * .0175, 1, 1.10), (s * .0175, 1, 1.39)], .0022, 'U~cloth', 0, .0045)
    for z in (.880, .975, 1.070, 1.165, 1.260, 1.352):
        btn(m, t, 0, z, .0068, 'S#f6f3ea', .004)
    m.light = -.05; mk(m, t, [(-.150, 1.120), (-.070, 1.120), (-.068, 1.215), (-.152, 1.215)], 'T~cloth', .006, .03); m.light = 0
    seam(m, t, [(-.152, 1, 1.205), (-.068, 1, 1.205)], .0025, 'U~cloth', 0, .0085)
    seam(m, t, [(x, -1, 1.300 - .010 * (1 - abs(x) / .2)) for x in (.22, .1, 0, -.1, -.22)], .0035, toward=(0, 1, 0))
    sides(m, t, .84, 1.22)

@part('r_shirt_arm', 900)
def _(m):
    slv(m, grow(ARM, .005), 'T~cloth', 16, 14, .05)

@part('r_shirt_fore', 900)                               # barrel cuff with two buttons, U piping
def _(m):
    slv(m, [(-.236, .054, .058, .010)] + grow(SLV, .007), 'T~cloth', 16, 11, .05)
    cuffring(m, .0575, -.274, -.222, 'T~cloth', .004)
    m.tube([V((cos(TAU * i / 16) * .0620, .010 + sin(TAU * i / 16) * .0665, -.221)) for i in range(16)], .0018, 'U~cloth', 4, 1, closed=True)
    for z in (-.258, -.240):
        stud(m, V((.040, -.034, z)), .0050, 'S#f6f3ea', V((.7, -.7, 0)))

@part('r_offshoulder_chest', 2400)                       # off-shoulder top: a wide flounce round the upper body, U = its edge
def _(m):
    f = shell(m, 'T~cloth', .800, 1.292, .008, 32, 11, fold=.026)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    n = 44
    def fl(u, v, inset=0.0):
        a = pi / 2 + TAU * u
        c, s = cos(a), sin(a)
        p = bp(a, 1.300, .012 + .068 * abs(c) ** 3)
        o = V((c, s, 0))
        w = sin(TAU * 13 * u) * .010 * v
        return p + o * (.006 + .026 * v + w - inset) + V((0, 0, -.082 * v))
    m.grid(lambda u, v: fl(1 - u, v), n, 3, 'T~cloth')
    old, m.light = m.light, -.22; m.grid(lambda u, v: fl(u, v, .005), n, 3, 'T~cloth'); m.light = old
    edge(m, [fl(i / n, 1, .0015) for i in range(n)], .0042, 'U~cloth', True, 0)
    edge(m, [fl(i / 32, 0, -.002) for i in range(32)], .0060, 'T~cloth', True, -.1)
    t = m.surface()
    sides(m, t, .82, 1.15)

@part('r_offshoulder_arm', 900)                          # the sleeve starts below the shoulder: a puff with a frill on top
def _(m):
    def f(u, v):
        a, q = TAU * u, pi * v
        r = (.068 + .022 * sin(q) ** .8) * (1 + .05 * sin(a * 8) * sin(q))
        return V((cos(a) * r, -.004 + sin(a) * r * 1.04, -.205 + .150 * v))
    m.grid(f, 24, 6, 'T~cloth')
    P = [f(i / 24, 1) for i in range(25)]
    N = [V((p.x, p.y + .004, 0)).normalized() for p in P]
    ruffle(m, P, N, .030, 'T~cloth', 9, .40, droop=(0, 0, -.6), rows=2, both=True)
    Q = [P[i] + N[i] * (.012 + sin(TAU * 9 * i / 24) * .012) + V((0, 0, -.018)) for i in range(25)]
    edge(m, Q, .0034, 'U~cloth', False, 0)
    edge(m, [f(i / 18, 0) for i in range(18)], .0075, 'U~cloth', True, 0)
    old, m.light = m.light, -.5
    for v, d in ((0, .007), (1, -.007)):
        m.raw([f(i / 24, v) + V((0, 0, d)) for i in range(24)][::(-1 if v == 0 else 1)], [tuple(range(24))], 'T~cloth')
    m.light = old

@part('r_turtleneck_chest', 2400)                        # turtleneck: a tall ribbed collar folded over; U = a tipping stripe at the hem
def _(m):
    f = shell(m, 'T~cloth', .800, 1.462, .006, 30, 14, fold=.016)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    edge(m, row(f, .03, lift=.0012), .0026, 'U~cloth', True, 0, 3)
    def neck(u, v, lift=0.0):
        a = pi / 2 + TAU * u
        i = round(u * 56) % 56
        rib = .0030 if i % 2 else 0
        z = mix(1.432, 1.528 + .026 * sm(db(a) / 1.6), v)
        r = .006 + rib + lift + .010 * (1 - v) ** 2
        return V((cos(a) * (.100 + r), -.024 + sin(a) * (.092 + r), z))
    m.grid(neck, 56, 3, 'T~cloth')
    edge(m, [neck(i / 28, 1, -.002) for i in range(28)], .0085, 'T~cloth', True, -.02, 5)
    old, m.light = m.light, -.5
    m.grid(lambda u, v: neck(1 - u, 1 - .25 * v, -.008), 28, 1, 'T~cloth'); m.light = old
    t = m.surface()
    sides(m, t)

@part('r_turtleneck_arm', 900)
def _(m):
    slv(m, grow(ARM, .004), 'T~cloth', 16, 14, .04)

@part('r_turtleneck_fore', 900)
def _(m):
    slv(m, grow(FORE, .006), 'T~cloth', 16, 11, .04)
    knit(m, .0615, -.276, .060, 'T~cloth', .010, 12)
    m.tube([V((cos(TAU * i / 16) * .0590, .010 + sin(TAU * i / 16) * .0632, -.262)) for i in range(16)], .0022, 'U~cloth', 3, 1, closed=True)

@part('r_sequincami_chest', 2400)                        # sequin cami: smooth (the shader does the sequins), U = spaghetti straps and piping
def _(m):
    def hi(a):
        d = df(a)
        if d < pi / 2:
            return 1.222 + .080 * sm((d - .36) / .50) - .034 * sm(d / .20)
        return 1.228 - .008 * sm(db(a) / .8)
    f = shell(m, 'T~cloth', lambda a: .835 - .012 * sm(df(a) / .8), hi, .006, 34, 12)
    edge(m, row(f, 0), .0045, 'T~cloth', True)
    edge(m, row(f, 1, lift=.001), .0030, 'U~cloth', True, 0, 4)
    r = ref(m, .008)
    for s in (-1, 1):
        m.strip(r, [(s * .108, .15, 1.292), (s * .132, .10, 1.392), (s * .140, .02, 1.432), (s * .136, -.06, 1.405), (s * .118, -.12, 1.236)], .008, 'U~cloth', .003, 4, 1)

@part('r_armor_chest', 2400, 40, False)                  # knight armour: T = steel breastplate, U = gold trim; gorget and fauld lames
def _(m):
    T, G = 'TM', 'U~metal'
    m.whole = True
    gz = lambda a, z: .012 * sm(df(a) / 1.1) * sat((z - .95) / .25) * sat((1.38 - z) / .12) + .004
    hi = lambda a: 1.440 - .018 * sm(df(a) / .9)
    f = shell(m, T, .930, hi, .020, 28, 11, gz=gz)
    edge(m, row(f, 1, 24, lift=-.001), .0080, G, True, 0)
    edge(m, row(f, 0, 24, lift=.001), .0065, G, True, 0)
    for k in range(3):                                   # fauld: lames one under the other
        z = .930 - k * .055
        L = shell(m, T, z - .068, z - .004, .026 + .004 * k, 22, 2)
        if k == 2:
            edge(m, row(L, 0, 20, lift=.001), .0048, G, True, -.05, 3)
    for k in range(2):                                   # gorget: two rings round the neck, over the shoulders
        def g(u, v, k=k):
            a = pi / 2 + TAU * u
            z = mix(1.428 + .026 * k, 1.466 + .022 * k, v)
            p = bp(a, min(z, 1.466), .036 - .010 * k)
            return V((p.x, p.y, z))
        m.grid(g, 22, 2, T)
        edge(m, [g(i / 22, 0) for i in range(22)], .0042, G if k == 0 else T, True, -.05, 3)
    t = m.surface()
    m.light = -.22; m.strip(t, [(0, 1, 1.40), (0, 1, 1.15), (0, 1, .95)], .007, T, .003, 4, 1, toward=(0, -1, 0)); m.light = 0
    for s in (-1, 1):
        m.strip(t, [(s * .030, 1, 1.00), (s * .100, 1, 1.085), (s * .170, 1, 1.200), (s * .200, 1, 1.300)], .009, G, .004, 3, 1, toward=(0, -1, 0))
        for x, z in ((.205, 1.330), (.200, 1.000), (.140, 1.400)):
            stud(m, on(t, s * x, z, .001)[0], .0080, G)
        for x, z in ((.100, .985),):
            stud(m, onb(t, s * x, z, .001)[0], .0070, G)
    mk(m, t, star(0, 1.205, .050, .45, 4), G, .006, .03); mk(m, t, oval(0, 1.205, .016, .016, 8), 'S#2b6cff', .010, 0)

@part('r_armor_arm', 900, 40, False)                     # pauldron, rerebrace and the elbow cop over mail
def _(m):
    T, G = 'TM', 'U~metal'
    slv(m, grow(ARM, .008), 'M#7d838f', 10, 7, 0)
    for k, (z, r) in enumerate(((-.100, .110), (-.036, .100))):
        def f(u, v, z=z, r=r):
            c = cos(v * 1.35) ** .8
            return V((cos(TAU * u) * r * c * 1.02, sin(TAU * u) * r * 1.05 * c, z + r * .72 * sin(v * 1.35)))
        m.grid(f, 14, 3, T, cap=(False, True))
        if k == 0:
            edge(m, [f(i / 14, 0) for i in range(14)], .0050, G, True, -.04, 3)
    m.lathe([(.082, -.250), (.086, -.240), (.084, -.150), (.090, -.142)], T, 16, 0, -.006)
    edge(m, [V((cos(TAU * i / 16) * .087, -.006 + sin(TAU * i / 16) * .087, -.246)) for i in range(16)], .0040, G, True, 0)
    m.ball(0, -.050, -.292, .034, T, 0, 1.2, .8, 1.25); m.torus(0, -.008, -.292, .076, .009, T, 12, 4)
    stud(m, V((.080, -.030, -.292)), .012, G, V((1, 0, 0)))

@part('r_armor_fore', 900, 40, False)                    # vambrace with gold bands
def _(m):
    T, G = 'TM', 'U~metal'
    slv(m, grow(FORE, .006), 'M#7d838f', 12, 8, 0)
    m.lathe([(.062, -.272), (.071, -.262), (.069, -.160), (.082, -.090), (.086, -.082), (.078, -.074)], T, 16, 0, .004)
    for z, r in ((-.248, .0720), (-.130, .0770)):
        m.tube([V((cos(TAU * i / 16) * r, .004 + sin(TAU * i / 16) * r, z)) for i in range(16)], .0045, G, 4, 1, closed=True)
    m.box(.071, .004, -.215, .012, .032, .070, T, .003)

@part('r_spacesuit_chest', 2400)                         # space suit: bulky white, U = panels and hoses; helmet ring, chest box with lights
def _(m):
    f = shell(m, lambda i, j: 'U~cloth' if j >= 11 else 'T~cloth', .790, crew(1.450, .020), .028, 30, 13, fold=.022)
    edge(m, row(f, 0, 26), .010, 'T~cloth', True, -.05, 5)
    m.lathe([(.122, 1.430), (.140, 1.438), (.142, 1.470), (.130, 1.482), (.118, 1.478)], 'M#c3c9d3', 18, 0, -.022)
    m.lathe([(.143, 1.448), (.147, 1.452), (.147, 1.462), (.143, 1.466)], 'U~cloth', 18, 0, -.022)
    t = m.surface()
    for z in (.880, .960):
        seam(m, t, [(x, 1, z) for x in (-.22, -.1, 0, .1, .22)], .0045)
    p = on(t, 0, 1.140, 0)[0]
    m.box(0, p.y + .022, 1.075, .200, .056, .130, 'T~cloth', .012)
    m.box(0, p.y + .049, 1.088, .168, .006, .040, 'S#1b2433', .002)
    for k, c in enumerate(('G#ff3b3b', 'G#3bff6b', 'G#3bb8ff', 'G#ffd23b')):
        m.cyl(-.054 + k * .036, p.y + .052, 1.170, .0075, .006, c, 8, axis='y')
    for x in (-.070, -.040):
        m.cyl(x, p.y + .052, 1.108, .007, .005, 'G#7dffb2', 8, axis='y')
    m.box(.035, p.y + .053, 1.096, .060, .004, .020, 'G#5ad7ff', .001)
    m.box(0, p.y + .052, 1.135, .204, .010, .010, 'U~cloth', .002)
    for s in (-1, 1):                                    # hoses round to the back
        m.tube([(s * .085, p.y + .030, 1.100), (s * .170, p.y - .010, 1.060), (s * .235, .040, 1.020), (s * .245, -.060, 1.050), (s * .180, -.150, 1.120)], .013, 'U~cloth', 7, 3)
        for k in range(5):
            q = [(s * .085, p.y + .030, 1.100), (s * .170, p.y - .010, 1.060), (s * .235, .040, 1.020), (s * .245, -.060, 1.050)][min(3, k)]
    m.box(0, -.050, .805, .48, .0, .0, 'U~cloth') if False else None
    edge(m, row(f, .07, 26, lift=.006), .012, 'U~cloth', True, 0, 5)
    mk(m, t, [(-.165, 1.255), (-.095, 1.255), (-.095, 1.300), (-.165, 1.300)], 'S#1b2a6b', .006, 0)
    for k in range(3):
        mk(m, t, [(-.165, 1.255 + k * .015), (-.095, 1.255 + k * .015), (-.095, 1.2625 + k * .015), (-.165, 1.2625 + k * .015)], 'S#e11d48', .008, 0)

@part('r_spacesuit_arm', 900)
def _(m):
    R = grow(ARM, .026, k=1.15)
    slv(m, R, 'T~cloth', 16, 14, .05)
    for z in (-.300, -.276):
        band(m, R, z - .006, z + .006, 'T~cloth', .002)
    band(m, R, -.110, -.090, 'U~cloth', .002)
    with m.at(.102, -.004, -.060, rz=pi / 2):
        m.lathe_y(0, 0, 0, [(.030, -.001), (.031, .002), (.026, .004), (.0001, .004)], 'S#1b2a6b', 14)
    m.decal(m.surface(), (.2, 0, -.06), (0, 1, 0), (0, 0, 1), star(0, 0, .022, .45), 'S#ffffff', .007, 0)

@part('r_spacesuit_fore', 900)
def _(m):
    slv(m, [(-.236, .066, .070, .010)] + grow(SLV, .024), 'T~cloth', 16, 11, .05)
    m.lathe([(.060, -.282), (.068, -.282), (.070, -.250), (.064, -.244)], 'M#c3c9d3', 16, 0, .010)
    band(m, [(-.25, .074, .078, .010), (-.10, .080, .084, .0)], -.205, -.185, 'U~cloth', .004)
    m.box(.004, .094, -.140, .040, .014, .050, 'T~cloth', .006)
    m.box(.004, .1015, -.140, .028, .002, .032, 'G#5ad7ff', .001)

@part('r_ninja_chest', 2400)                             # ninja wrap: crossed front, U = the wide sash
def _(m):
    f = shell(m, 'T~cloth', .800, vneck(1.456, .150, .62), .010, 30, 13, fold=.030)
    edge(m, row(f, 0), .0060, 'T~cloth', True)
    t, r = m.surface(), ref(m, .020)
    m.light = -.06
    m.strip(r, [(.100, .085, 1.448), (.060, .135, 1.36), (-.020, .155, 1.20), (-.130, .150, 1.040), (-.220, .090, .930)], .046, 'T~cloth', .0, 4, 2)
    m.light = -.16
    m.strip(r, [(-.100, .085, 1.448), (-.070, .130, 1.37), (-.040, .148, 1.30)], .046, 'T~cloth', -.003, 4, 2)
    m.light = 0
    m.tube([(-.230, .130, 1.120), (-.242, .080, 1.060), (-.250, .050, .935)], .004, 'T~cloth', 4, 2) if False else None
    s = shell(m, 'U~cloth', .865, .950, .026, 30, 2)
    for v in (0, 1):
        edge(m, row(s, v, lift=.001), .0040, 'U~cloth', True, -.08)
    p = V((.205, .080, .905))
    m.ball(p.x, p.y, p.z, .028, 'U~cloth', 1, 1, .8, 1.1)
    for dx, l in ((.018, .17), (-.010, .14)):
        m.tube([p, p + V((dx, .012, -l * .5)), p + V((dx * 1.6, .006, -l))], [.020, .019, .016], 'U~cloth', 5, 2)

@part('r_ninja_arm', 900)
def _(m):
    slv(m, grow(ARM, .010, k=1.05), 'T~cloth', 16, 14, .07)

@part('r_ninja_fore', 900)                               # forearm wrapped in U bands
def _(m):
    R = [(-.236, .055, .059, .010)] + grow(SLV, .008)
    slv(m, R, 'T~cloth', 16, 11, .05)
    P = []
    for i in range(43):
        z = -.272 + i * .0032
        a = i * .62
        q = ring(R, min(z, -.150), 32, .003)
        P.append(V((cos(a) * (q[0].x + .002), .010 + sin(a) * (q[8].y - .010 + .002), z)))
    m.tube(P, .0062, 'U~cloth', 4, 1, soft=False)
    edge(m, [V((cos(TAU * i / 16) * .060, .010 + sin(TAU * i / 16) * .064, -.272)) for i in range(16)], .006, 'U~cloth', True, -.05)

@part('r_chefcoat_chest', 2400)                          # chef jacket: double breasted, mandarin collar; U = piping and knotted buttons
def _(m):
    f = shell(m, 'T~cloth', .790, crew(1.452, .024), .014, 28, 13, fold=.022)
    edge(m, row(f, 0), .0060, 'T~cloth', True)
    c = stand(m, 'T~cloth', 1.446, 1.496, .116, .100, -.020, 20, .10)
    edge(m, [c(i / 22, 1) for i in range(23)], .0030, 'U~cloth', False, 0)
    for k in (0, 1):
        edge(m, [c(k, v / 2) for v in range(3)], .0030, 'U~cloth', False, 0)
    t = m.surface()
    flap = [(-.112, .790), (.105, .790), (.105, 1.180), (.060, 1.330), (.010, 1.425), (-.112, 1.425)]
    m.light = .03; mk(m, t, flap, 'T~cloth', .004, .04); m.light = 0
    seam(m, t, [(.106, 1, .80), (.106, 1, 1.00), (.106, 1, 1.18), (.062, 1, 1.33), (.012, 1, 1.42)], .0024, 'U~cloth', 0, .0065)
    for z in (.900, .990, 1.080, 1.170, 1.260):
        for x in (-.072, .072):
            p = btn(m, t, x, z, .0075, 'US', .0045)
    sides(m, t, .82, 1.22)
    m.light = -.05; mk(m, t, [(-.185, 1.170), (-.125, 1.170), (-.125, 1.235), (-.185, 1.235)], 'T~cloth', .007, 0); m.light = 0
    p = on(t, -.150, 1.225, .009)[0]
    m.cyl(p.x - .012, p.y, 1.200, .0045, .058, 'S#c9ced6', 7); m.cyl(p.x + .010, p.y, 1.205, .0045, .050, 'US', 7)

@part('r_chefcoat_arm', 900)
def _(m):
    slv(m, grow(ARM, .010), 'T~cloth', 16, 14, .05)

@part('r_chefcoat_fore', 900)                            # turned-back cuff with U piping
def _(m):
    slv(m, [(-.230, .058, .062, .010)] + grow(SLV, .010), 'T~cloth', 16, 11, .05)
    cuffring(m, .0610, -.274, -.212, 'T~cloth', .004)
    m.tube([V((cos(TAU * i / 16) * .0655, .010 + sin(TAU * i / 16) * .0700, -.211)) for i in range(16)], .0020, 'U~cloth', 3, 1, closed=True)

@part('r_pirateshirt_chest', 2400)                       # pirate shirt: billowy, deep laced V with a ruffle, big collar; U = the lacing
def _(m):
    f = shell(m, 'T~cloth', .790, vneck(1.456, .200, .52), .016, 32, 14, fold=.055)
    edge(m, row(f, 0), .0070, 'T~cloth', True)
    collar(m, 'T~cloth', .30, 1.395, 1.300, .75, .026, 1.478, .118, .100, -.020, 22, .016)
    t = m.surface()
    for s in (-1, 1):                                    # ruffles along the V
        P = [on(t, s * (.012 + .068 * k / 8), 1.262 + .190 * k / 8, .002)[0] for k in range(9)]
        N = [V((s * .6, 1, 0)).normalized()] * 9
        ruffle(m, P, N, .022, 'T~cloth', 4, .45, droop=(s, .5, -.3), rows=1, both=True)
    L = []
    for k in range(4):
        z = 1.290 + k * .040
        x = .016 + .050 * (z - 1.262) / .190
        L.append((on(t, -x, z, .004)[0], on(t, x, z, .004)[0]))
    for (a0, b0), (a1, b1) in zip(L, L[1:]):
        m.tube([a0, b1], .0026, 'U~cloth', 4, 1); m.tube([b0, a1], .0026, 'U~cloth', 4, 1)
    a, b = L[-1]
    for s, q in ((-1, a), (1, b)):
        m.tube([q, q + V((s * .012, .010, -.06)), q + V((s * .006, .016, -.13))], .0026, 'U~cloth', 4, 2)
    sides(m, t, .82, 1.25)

@part('r_pirateshirt_arm', 900)
def _(m):
    slv(m, grow(ARM, .020, k=1.1), 'T~cloth', 18, 14, .09)

@part('r_pirateshirt_fore', 900)                         # a balloon sleeve gathered into a cuff with a frill at the wrist
def _(m):
    R = [(-.232, .060, .064, .010), (-.215, .072, .077, .006), (-.17, .090, .096, .000), (-.08, .092, .098, -.010)] + grow(SLV[3:], .022)
    slv(m, R, 'T~cloth', 18, 11, .10)
    cuffring(m, .0590, -.262, -.228, 'T~cloth', .003)
    P = [V((cos(TAU * i / 24) * .060, .010 + sin(TAU * i / 24) * .064, -.262)) for i in range(25)]
    N = [V((cos(TAU * i / 24), sin(TAU * i / 24), 0)) for i in range(25)]
    ruffle(m, P, N, .030, 'T~cloth', 7, .30, droop=(0, 0, -1), rows=2, both=True)
    edge(m, [V((cos(TAU * i / 16) * .062, .010 + sin(TAU * i / 16) * .066, -.229)) for i in range(16)], .0024, 'U~cloth', True, 0, 3)

@part('r_herosuit_chest', 2400)                          # hero suit (latex): U = emblem, collar, side stripes and belt
def _(m):
    f = shell(m, 'TS', .790, 1.462, .0065, 30, 14)
    edge(m, row(f, 1, 24, lift=.001), .0075, 'US', True, 0, 5)
    belt = shell(m, 'US', .800, .850, .010, 30, 2)
    for v in (0, 1):
        edge(m, row(belt, v, lift=.001), .0035, 'US', True, -.1)
    t = m.surface()
    shield = [(0, 1.080), (.105, 1.185), (.120, 1.300), (.050, 1.330), (0, 1.300), (-.050, 1.330), (-.120, 1.300), (-.105, 1.185)]
    mk(m, t, shield, 'US', .004, .03)
    mk(m, t, star(0, 1.225, .068, .42), 'TS', .008, .03)
    for s in (-1, 1):
        m.strip(t, [(s * .4, .00, .86), (s * .4, .000, 1.05), (s * .4, -.010, 1.25)], [.016, .030, .020], 'US', .003, 3, 1, toward=(-s, 0, 0))
    m.box(0, .148, .796, .060, .010, .062, 'M#e8ecf2', .006)
    m.box(0, .154, .808, .034, .004, .038, 'US', .004)

@part('r_herosuit_arm', 900)
def _(m):
    R = grow(ARM, .0065)
    slv(m, R, 'TS', 16, 14, 0)
    band(m, R, -.070, -.050, 'US', .0015)

@part('r_herosuit_fore', 900)                            # flared gauntlet cuffs with fins
def _(m):
    slv(m, grow(FORE, .0065), 'TS', 16, 11, 0)
    m.lathe([(.057, -.272), (.063, -.270), (.070, -.200), (.083, -.150), (.086, -.140), (.080, -.140), (.064, -.196), (.058, -.262)], 'US', 16, 0, .010)
    for a in (0, pi * .72, -pi * .72):
        with m.at(cos(a) * .072, .010 + sin(a) * .074, -.180, rz=a):
            m.prism([(0, -.040), (.024, .030), (0, .045)], .006, 'US')

@part('r_pjtop_chest', 2400)                             # pyjama top: camp collar, pocket, U = piping
def _(m):
    f = shell(m, 'T~cloth', .785, vneck(1.456, .120, .55), .013, 30, 13, fold=.030, gap=.035)
    edge(m, row(f, 0), .0055, 'U~cloth', False, 0)
    front_edges(m, f, .0048, 'U~cloth')
    collar(m, 'T~cloth', .28, 1.405, 1.322, .70, .022, 1.474, .114, .098, -.020, 20, .012, 'U~cloth')
    t = m.surface()
    for z in (.880, .980, 1.080, 1.180, 1.270):
        btn(m, t, .022, z, .0068, 'S#ffffff', .004)
    m.light = -.04; mk(m, t, [(-.160, 1.120), (-.075, 1.120), (-.075, 1.205), (-.160, 1.205)], 'T~cloth', .006, .03); m.light = 0
    seam(m, t, [(-.162, 1, 1.200), (-.073, 1, 1.200)], .0035, 'U~cloth', 0, .0085)
    sides(m, t, .82, 1.22)

@part('r_pjtop_arm', 900)
def _(m):
    slv(m, grow(ARM, .010, k=1.05), 'T~cloth', 16, 14, .06)

@part('r_pjtop_fore', 900)
def _(m):
    slv(m, [(-.240, .060, .064, .010)] + grow(SLV, .010), 'T~cloth', 16, 11, .06, .0045, 'U~cloth')

@part('r_halter_chest', 2400)                            # halter: a gathered front on a neck strap, open back; U = the gold O-ring
def _(m):
    def hi(a):
        d = df(a)
        if d < 1.0:
            k = sat((d - .26) / .74)
            return 1.392 - .222 * (3 * k * k - 2 * k ** 3)
        return 1.170 - .150 * sat((d - 1.0) / .9)
    f = shell(m, 'T~cloth', lambda a: .870 - .030 * sm(df(a) / .7) + .040 * sm(db(a) / 1.3), hi, .007, 34, 13, fold=.026)
    edge(m, row(f, 0), .0050, 'T~cloth', True)
    edge(m, row(f, 1, lift=.001), .0042, 'T~cloth', True, -.02)
    t = m.surface()
    o = on(t, 0, 1.300, .007)[0]
    m.torus(o.x, o.y, o.z, .020, .0045, 'U~metal', 16, 6, axis='y')
    m.light = -.22
    for k in range(-4, 5):                               # gathers into the ring
        if k:
            for dz in (1, -1):
                q = on(t, k * .028, 1.300 + dz * (.040 + .010 * abs(k)), .0016)[0]
                m.tube([o + (q - o).normalized() * .024, q], .0024, 'T~cloth', 3, 1)
    m.light = 0
    neck = [V((cos(a) * .108, -.022 + sin(a) * .097, 1.474 - .012 * max(0, sin(a)))) for a in (pi / 2 + TAU * i / 24 for i in range(24))]
    for s in (-1, 1):
        a = on(t, s * .072, 1.380, .006)[0]
        m.tube([a, a + V((s * .010, -.012, .040)), neck[6 if s > 0 else 18] + V((0, .012, 0))], .0080, 'T~cloth', 5, 2)
    m.tube(neck[4:21], .0080, 'T~cloth', 5, 2)

@part('r_ruffle_chest', 2400)                            # ruffle blouse: a cascade of ruffles (jabot) and a ruffled high collar; U = gold brooch
def _(m):
    f = shell(m, 'T~cloth', .800, 1.460, .009, 30, 13, fold=.026)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    c = stand(m, 'T~cloth', 1.440, 1.500, .112, .096, -.020, 22)
    P = [c(i / 30, 1) for i in range(31)]
    N = [V((p.x, p.y + .020, 0)).normalized() for p in P]
    ruffle(m, P, N, .022, 'T~cloth', 11, .40, droop=(0, 0, .6), rows=1, both=True)
    t = m.surface()
    for k, (z, w) in enumerate(((1.405, .060), (1.345, .072), (1.280, .080), (1.210, .084), (1.140, .078))):
        n = 12
        P = [on(t, -w + 2 * w * i / n, z - .010 * (1 - (i / n * 2 - 1) ** 2), .004 + .002 * k)[0] for i in range(n + 1)]
        N = [V((0, 1, .2)).normalized()] * (n + 1)
        ruffle(m, P, N, .062, 'T~cloth', 5, .30, droop=(0, .28, -1), rows=2, both=True, light=.02 - .03 * k)
    p = on(t, 0, 1.470, .010)[0] + V((0, .018, 0))
    with m.at(p.x, p.y + .004, p.z):
        m.lathe_y(0, 0, 0, [(.0001, -.004), (.019, -.002), (.021, .002), (.016, .006), (.0001, .007)], 'U~metal', 16)
        m.ball(0, .006, 0, .010, 'S#c4123a', 1, 1, .7, 1.2)
    for s in (-1, 1):
        m.ball(s * .016, p.y + .006, p.z - .016, .004, 'S#fbf6ea', 0)
    sides(m, t)

@part('r_ruffle_arm', 900)                               # leg-of-mutton: puffed at the top
def _(m):
    R = [(z, w + .006 + .040 * sat((z + .16) / .16) ** 1.4 * (1 if z < .03 else .5), d + .006 + .042 * sat((z + .16) / .16) ** 1.4 * (1 if z < .03 else .5), y) for z, w, d, y in ARM]
    slv(m, R, 'T~cloth', 18, 14, .07)

@part('r_ruffle_fore', 900)                              # a deep ruffled cuff
def _(m):
    slv(m, grow(FORE, .006), 'T~cloth', 16, 11, .04)
    cuffring(m, .0590, -.262, -.226, 'T~cloth', .003)
    for k, (z, h) in enumerate(((-.262, .040), (-.236, .034))):
        P = [V((cos(TAU * i / 24) * .061, .010 + sin(TAU * i / 24) * .065, z)) for i in range(25)]
        N = [V((cos(TAU * i / 24), sin(TAU * i / 24), 0)) for i in range(25)]
        ruffle(m, P, N, h, 'T~cloth', 8, .32, droop=(0, 0, -1), rows=2 - k, both=True, light=-.04 * k)

@part('r_bustier_chest', 2400)                           # bustier: velvet cups, U = piping, boning and a little bow
def _(m):
    def hi(a):
        d = df(a)
        if d < pi / 2:
            return 1.250 + .074 * sm((d - .34) / .42) - .016 * sm(d / .13)
        return 1.236 - .010 * sm(db(a) / 1.0)
    lo = lambda a: .975 - .030 * sm(df(a) / .40)
    f = shell(m, 'T~cloth', lo, hi, .006, 34, 10)
    edge(m, row(f, 0, 30, lift=.001), .0045, 'US', True, 0)
    edge(m, row(f, 1, 34, lift=.001), .0050, 'US', True, 0)
    for u in (.06, .16, .30, .42, .5, .58, .70, .84, .94):
        edge(m, column(f, u, 6, .04, .92, .0018), .0026, 'US', False, 0, 3)
    t = m.surface()
    for s in (-1, 1):                                    # seams under the cups
        P = [on(t, s * (.010 + .190 * k / 10), 1.205 + .055 * (1 - (k / 10 * 2 - 1) ** 2) - .040 * (k / 10), .0016)[0] for k in range(11)]
        m.tube(P, .0024, 'US', 3, 1)
    p = on(t, 0, 1.238, .006)[0]
    bow(m, p.x, p.y, p.z, .020, 'US', .030)

@part('r_mesh_chest', 2400)                              # mesh top (the shader makes it sheer), U = neon flatlock seams and binding
def _(m):
    f = shell(m, 'T~cloth', .800, crew(1.460, .030), .0065, 32, 14)
    edge(m, row(f, 0, lift=.0008), .0040, 'U~cloth', True, 0)
    edge(m, row(f, 1, lift=.0008), .0055, 'U~cloth', True, 0)
    t = m.surface()
    for s in (-1, 1):
        seam(m, t, [(s * .4, .0, .82), (s * .4, -.002, 1.05), (s * .4, -.010, 1.24)], .0040, 'U~cloth', 0, .0022, toward=(-s, 0, 0))
        for side in (1, -1):                             # raglan lines from the armpit to the neck
            P = [(s * mix(.235, .095, k / 6), side * .3, mix(1.250, 1.452, k / 6)) for k in range(7)]
            m.strip(t, P, .0040, 'U~cloth', .0022, 3, 1, toward=(0, -side, -.25))

@part('r_mesh_arm', 900)
def _(m):
    R = grow(ARM, .0065)
    slv(m, R, 'T~cloth', 16, 14, 0)
    for side in (0, 8):
        m.tube([ring(R, z, 16, .0015)[side] for z in (-.30, -.20, -.10)] + [V((.084 if side == 0 else -.084, 0, -.02))], .0026, 'U~cloth', 3, 2)

@part('r_mesh_fore', 900)
def _(m):
    R = grow(FORE, .0070)
    slv(m, R, 'T~cloth', 16, 11, 0)
    edge(m, [V((cos(TAU * i / 16) * .059, .010 + sin(TAU * i / 16) * .063, -.252)) for i in range(16)], .0045, 'U~cloth', True, 0)
    m.tube([ring(R, z, 16, .0015)[0] for z in (-.25, -.15, -.05, .02)], .0026, 'U~cloth', 3, 2)

@part('r_sailor_chest', 2400)                            # sailor top: U = the big square collar, white stripes on it, a red neckerchief
def _(m):
    hi = vneck(1.456, .170, .55)
    f = shell(m, 'T~cloth', .790, hi, .009, 30, 12, fold=.020)
    edge(m, row(f, 0), .0055, 'T~cloth', True)
    n = 36
    def zo(a):
        b = db(a)
        back = 1.205 if b < .80 else 1.205 + 1.2 * sat((b - .80) / .40) ** 1.5
        return min(hi(a) - .066 * (1 - .4 * sm(df(a) / .3)), back)
    def cl(u, v, lift=0.0):
        a = pi / 2 + .02 + (TAU - .04) * u
        z = mix(hi(a) + .004, zo(a), v)
        return bp(a, z, .016 + lift)
    m.grid(lambda u, v: cl(1 - u, v), n, 4, 'U~cloth', closed=False)
    edge(m, [cl(i / n, 1, -.002) for i in range(n + 1)], .0040, 'U~cloth', False, -.05, 3)
    edge(m, [cl(i / n, 0, -.002) for i in range(n + 1)], .0050, 'U~cloth', False, -.05, 3)
    for k in (.70, .82):
        m.tube([cl(i / n, k, .0022) for i in range(n + 1)], .0028, 'S#ffffff~cloth', 3, 1)
    t = m.surface()
    p = on(t, 0, hi(pi / 2) - .004, .012)[0]
    m.ball(p.x, p.y + .004, p.z, .020, 'S#e11d48~cloth', 1, 1.1, .75, 1.2)
    for s in (-1, 1):
        m.tube([p + V((s * .006, .004, -.006)), p + V((s * .030, .012, -.060)), p + V((s * .036, .010, -.110))], [.014, .017, .020], 'S#e11d48~cloth', 5, 2)
        m.tube([p + V((s * .012, .002, .004)), p + V((s * .050, -.006, .040))], [.012, .010], 'S#e11d48~cloth', 5, 1)
    sides(m, t, .82, 1.20)

@part('r_sailor_arm', 900)
def _(m):
    R = grow(SHORT, .006)
    slv(m, R, 'T~cloth', 18, 9, .03, .0070, 'U~cloth')
    band(m, R, -.240, -.208, 'U~cloth', .0018, 18)
    m.tube(ring(R, -.217, 18, .0045), .0018, 'S#ffffff~cloth', 3, 1, closed=True)


# ====================================================================== OUTERWEAR (worn over a top)
OUT_ARM = grow(ARM, .017, k=1.25)                         # with a little shoulder pad
OUT_FORE = [(-.262, .064, .069, .010)] + grow(SLV, .015)

def jacket(m, mat='T~cloth', lo=.780, g=.021, gap=.035, vstart=.50, vtop=.56, hi=None, nu=30, nv=13, fold=.024, lin=None, lin_light=-.32, rim=.0058):
    """an open-fronted jacket: buttoned low, its front opening widening towards the neck; lined"""
    G = lambda v: gap + vtop * sat((v - vstart) / (1 - vstart)) ** 1.1
    f = shell(m, mat, lo, hi or crew(1.452, .018), g, nu, nv, gap=G, fold=fold)
    lining(m, f, lin or mat, max(6, nv // 2 + 1), .0065, light=lin_light, nu=f.nu // 2)
    front_edges(m, f, rim, mat, nv)
    edge(m, row(f, 0), rim + .0005, mat, False, -.06)
    return f

def lapels(m, t, mat, k=1.0, peak=False, light=-.10, lift=.008, rim=None, fine=.05):
    """notched (or peaked) lapels as raised panels on the front"""
    old, m.light = m.light, light
    for s in (-1, 1):
        if peak:
            L = [(.014, 1.000), (.052, 1.180), (.088, 1.290), (.150, 1.330), (.126, 1.362), (.120, 1.420), (.078, 1.398), (.036, 1.22)]
        else:
            L = [(.014, 1.000), (.052, 1.185), (.084, 1.292), (.128, 1.284), (.114, 1.333), (.154, 1.374), (.120, 1.420), (.078, 1.398), (.036, 1.22)]
        L = [(s * x * k, z) for x, z in L]
        mk(m, t, L, mat, lift, fine)
        if rim:
            m.light = light - .02
            P = [on(t, x, z, lift + .0015)[0] for x, z in L[:6]]
            m.tube(P, .0022, rim, 3, 1)
            m.light = light
    m.light = old

def tails(m, mat='T~cloth', top=.950, bot=.450, w0=.244, d0=.156, w1=.330, d1=.290, gap0=.10, gap1=.30, nu=32, nv=7, wave=.020, flare=.80,
          inner=None, inner_light=-.32, hem=None, vent=0.0, seed=0.0, p=.84, gz=None):
    """coat tails, hanging from top to bot; open in front (gap angles). vent: height of a slit up the back"""
    def f(u, v, inset=0.0):
        z = mix(bot, top, v)
        k = sat((flare - z) / (flare - bot)) ** .9
        gp = mix(gap0, gap1, k)
        a = pi / 2 + gp + (TAU - 2 * gp) * u
        r = 1 + wave * k * sin(a * 9 + seed)
        e = (gz(a, z) if gz else 0.0) - inset
        return V((sgn(cos(a), p) * (mix(w0, w1, k) * r + e), sgn(sin(a), p) * (mix(d0, d1, k) * r + e), z))
    hole = (lambda i, j: None if vent and abs(i - nu / 2) < .6 and mix(bot, top, (j + .5) / nv) < bot + vent else mat) if vent else mat
    m.grid(f, nu, nv, hole, closed=False)
    old, m.light = m.light, inner_light
    m.grid(lambda u, v: f(1 - u, v, .004), nu, nv, (lambda i, j: None if hole(nu - 1 - i, j) is None else (inner or mat)) if vent else (inner or mat), closed=False)
    m.light = old
    if vent:
        for s in (-.5, .5):
            u = (nu / 2 + s) / nu
            edge(m, [f(u, j / 4 * (vent / (top - bot))) for j in range(5)], .0045, mat, False, -.06)
    if vent:
        i0 = int(nu / 2)
        edge(m, [f(i / nu, 0, .001) for i in range(i0 + 1)], .0055, hem or mat, False, -.04)
        edge(m, [f(i / nu, 0, .001) for i in range(i0 + 1, nu + 1)], .0055, hem or mat, False, -.04)
    else:
        edge(m, [f(i / nu, 0, .001) for i in range(nu + 1)], .0055, hem or mat, False, -.04)
    for k in (0, 1):
        edge(m, [f(k, v / nv, .001) for v in range(nv + 1)], .0050, mat, False, -.04)
    f.nu, f.closed = nu, False
    return f

@part('r_blazer_chest', 2400)                            # blazer: notched lapels, flap pockets; U = gold buttons and the crest
def _(m):
    f = jacket(m, 'T~cloth', lambda a: .770 + .025 * sm(df(a) / .45), .021, .030, .48, .56)
    t = m.surface()
    lapels(m, t, 'T~cloth', 1.08, rim='T~cloth')
    collar(m, 'T~cloth', .78, 1.402, 1.392, .5, .026, 1.484, .120, .104, -.022, 16, .010)
    for z in (.900, .990):
        btn(m, t, .022, z, .0098, 'U~metal', .002)
    for s in (-1, 1):
        m.light = -.12; mk(m, t, [(s * .085, .885), (s * .195, .895), (s * .193, .935), (s * .087, .925)], 'T~cloth', .007, .04); m.light = 0
    m.light = -.10; mk(m, t, [(-.188, 1.180), (-.110, 1.188), (-.110, 1.200), (-.188, 1.192)], 'T~cloth', .006, 0); m.light = 0
    mk(m, t, [(-.170, 1.215), (-.128, 1.215), (-.126, 1.262), (-.149, 1.285), (-.172, 1.262)], 'U~cloth', .007, .02)
    mk(m, t, star(-.149, 1.247, .013, .45), 'S#1b2a6b', .010, 0)
    sides(m, t, .80, 1.24)
    seam(m, t, [(0, -1, .78), (0, -1, .88)], .0030, toward=(0, 1, 0))

@part('r_blazer_arm', 900)
def _(m):
    slv(m, OUT_ARM, 'T~cloth', 16, 14, .04)

@part('r_blazer_fore', 900)
def _(m):
    slv(m, OUT_FORE, 'T~cloth', 16, 11, .04, .0050)
    for k in range(3):
        stud(m, V((.044, -.048, -.250 + k * .018)), .0055, 'U~metal', V((.55, -.83, 0)))

@part('r_leather_chest', 2400, 40)                       # biker jacket: wide lapels with snaps, zip, belt; U = the hardware
def _(m):
    f = jacket(m, 'TS', .775, .022, .025, .55, .52, nu=24, nv=10, fold=.020, lin='S#202024')
    belt = shell(m, 'TS', .778, .822, .025, 28, 2, gap=.03)
    edge(m, row(belt, 1, lift=.001), .0035, 'TS', False, -.12)
    t = m.surface()
    lapels(m, t, 'TS', 1.25, light=-.04, lift=.010, rim='TS')
    collar(m, 'TS', .80, 1.405, 1.395, .5, .027, 1.486, .122, .106, -.022, 16, .010)
    m.strip(t, [(.034, 1, .79), (.040, 1, .95), (.050, 1, 1.12), (.060, 1, 1.20)], .010, 'U~metal', .004, 3, 1, toward=(0, -1, 0))
    p = on(t, .060, 1.205, .010)[0]
    m.box(p.x, p.y, p.z - .022, .010, .006, .026, 'U~metal', .002)
    for s, x, z in ((1, .150, 1.360), (-1, -.150, 1.360), (1, .056, 1.170), (-1, -.056, 1.170)):
        stud(m, on(t, x, z, .012)[0], .0062, 'U~metal')
    m.strip(t, [(-.190, 1, 1.180), (-.105, 1, 1.275)], .006, 'U~metal', .004, 2, 1, toward=(0, -1, 0))
    for s in (-1, 1):
        m.strip(t, [(s * .195, 1, .870), (s * .120, 1, .960)], .006, 'U~metal', .004, 2, 1, toward=(0, -1, 0))
        m.strip(ref(m, .040), [(s * .110, .01, 1.452), (s * .170, .00, 1.430), (s * .235, .00, 1.380)], .028, 'TS', .002, 3, 1)
        q = on(ref(m, .040), s * .125, 1.446, .006)[0]
        stud(m, (s * .120, 0, 1.462), .0060, 'U~metal', (0, 0, 1))
    b = on(t, -.150, .800, .004)[0]
    m.box(b.x, b.y + .002, .780, .040, .010, .040, 'U~metal', .003)
    m.box(b.x, b.y + .008, .787, .024, .006, .026, 'S#18181b', .002)
    sides(m, t, .82, 1.24)

@part('r_leather_arm', 900, 40)
def _(m):
    slv(m, grow(ARM, .016, k=1.15), 'TS', 16, 14, .045)

@part('r_leather_fore', 900, 40)                         # with a zip at the cuff
def _(m):
    slv(m, OUT_FORE, 'TS', 16, 11, .045, .0050)
    m.tube([ring(OUT_FORE, z, 16, .002)[12] for z in (-.262, -.230, -.200)], .0035, 'U~metal', 4, 1)
    m.box(.0, -.074, -.212, .008, .006, .022, 'U~metal', .002)

def baffles(n, rows, amp, base):
    """the puffs of a quilted jacket, by the row parameter v"""
    return lambda v: base + amp * abs(sin(pi * v * n)) ** .65

@part('r_puffer_chest', 2400)                            # puffer: quilted baffles, high collar; U = collar, zip tape, hem
def _(m):
    nb, rows = 7, 4
    B = baffles(nb, rows, .022, .026)
    def f(u, v):
        a = pi / 2 + TAU * u
        t0, t1 = tz(.790), tz(1.432)
        z, w, d, y = along(PROF, t0 + (t1 - t0) * v)
        g = B(v) * (1 - .35 * sat((z - 1.36) / .08))
        c, s = cos(a), sin(a)
        return V((sgn(c, E) * (w + g), y + sgn(s, E) * (d + g), z))
    m.grid(f, 26, nb * rows, 'T~cloth')
    f.nu, f.closed = 26, True
    def col(u, v, lift=0.0):
        a = pi / 2 + TAU * u
        k = .030 + lift + .030 * (1 - v) ** 2
        return V((cos(a) * (.104 + k), -.022 + sin(a) * (.094 + k), mix(1.442, 1.545 + .016 * sm(db(a) / 1.5), v)))
    m.grid(col, 24, 3, 'U~cloth')
    edge(m, [col(i / 24, 1, -.003) for i in range(24)], .0085, 'U~cloth', True, -.02, 5)
    old, m.light = m.light, -.5; m.grid(lambda u, v: col(1 - u, 1 - .3 * v, -.009), 24, 1, 'U~cloth'); m.light = old
    sh = shell(m, 'U~cloth', .770, .812, .030, 26, 2)
    t = m.surface()
    m.strip(t, [(0, 1, .775), (0, 1, 1.10), (0, 1, 1.42), (0, 1, 1.53)], .016, 'U~cloth', .002, 3, 1, toward=(0, -1, 0))
    m.strip(t, [(0, 1, .775), (0, 1, 1.10), (0, 1, 1.42), (0, 1, 1.53)], .004, 'M#c9ced6', .0045, 3, 1, toward=(0, -1, 0))
    p = on(t, 0, 1.500, .006)[0]
    m.box(p.x + .004, p.y + .003, p.z - .030, .010, .006, .030, 'M#c9ced6', .002)
    for s in (-1, 1):
        m.strip(t, [(s * .4, .00, .82), (s * .4, .000, 1.05), (s * .4, -.010, 1.30)], .005, 'T~cloth', .001, 3, 1, toward=(-s, 0, 0)) if False else None
        m.strip(t, [(s * .120, 1, .860), (s * .170, 1, .990)], .004, 'M#c9ced6', .003, 2, 1, toward=(0, -1, 0))

def puffsleeve(m, R, nb, amp, mat='T~cloth', nu=16, rows=4, z0=-1.0):
    def f(u, v):
        z, w, d, y = along(R, v)
        g = amp * abs(sin(pi * v * nb)) ** .65 if z > z0 else 0
        a = TAU * u
        return V((cos(a) * (w + g), y + sin(a) * (d + g), z))
    m.grid(f, nu, nb * rows, mat, cap=(True, True))

@part('r_puffer_arm', 900)
def _(m):
    puffsleeve(m, grow(ARM, .026, k=1.15), 6, .016, nu=16, rows=4)

@part('r_puffer_fore', 900)
def _(m):
    R = [(-.236, .068, .073, .010)] + grow(SLV, .028)
    puffsleeve(m, R, 4, .014, nu=16, rows=4)
    knit(m, .0640, -.284, .050, 'U~cloth', .010, 12)

@part('r_cape_back', 2400)                               # royal cape: T outside, U lining and the trim; swings about (0, -.12, 1.42)
def _(m):
    nu, nv = 32, 13
    def f(u, v, d=0.0):
        k = 1 - v                                        # 0 at the shoulders, 1 at the hem
        X = (u - .5) * 2
        hw = .212 + .255 * k ** .8
        fold = sin(u * TAU * 4.5 + .6) * .6 + .4 * sin(u * TAU * 7 + 2 + k)
        x = X * hw
        y = -.150 - .150 * k ** 1.15 + .110 * abs(X) ** 2.2 * (1 - k) ** 1.6 + .030 * k ** .8 * fold
        z = 1.452 - .040 * abs(X) ** 2 * (1 - k) ** 2 - 1.100 * k - .020 * k * cos(u * TAU * 4.5 + .6)
        p = outside(V((x, y, z)), .030)
        if p.z < .80:
            p.y = min(p.y, -.150 - (.80 - p.z) * .25)
        n = V((p.x * .35, p.y + .05, 0)).normalized()       # the lining lies a little inside the cloth
        return p - n * d
    m.grid(f, nu, nv, 'T~cloth', closed=False)
    m.grid(lambda u, v: f(1 - u, v, .006), nu, nv, 'U~cloth', closed=False)
    edge(m, [f(i / nu, 0, .003) for i in range(nu + 1)], .0080, 'U~cloth', False, 0, 4)
    for k in (0, 1):
        edge(m, [f(k, v / nv, .003) for v in range(nv + 1)], .0065, 'U~cloth', False, 0)
    edge(m, [f(i / 20, 1, .003) + V((0, 0, .004)) for i in range(21)], .012, 'T~cloth', False, -.04, 5)

@part('r_cape_chest', 2400)                              # the cape's clasp: an ermine collar round the shoulders, gold clasps and chain
def _(m):
    n = 32
    def er(u, v, lift=0.0):
        a = pi / 2 + .34 + (TAU - .68) * u
        c, s = cos(a), sin(a)
        q = pi * v
        base = bp(a, 1.420, .030)
        o = V((c, s, 0))
        bump = .010 * noise.noise(V((c * 3, s * 3, v * 2))) + .006 * sin(a * 11)
        return base + o * (.040 * sin(q) + bump * sin(q) + lift) + V((0, 0, .046 * cos(q) - .006))
    m.grid(lambda u, v: er(1 - u, v), n, 6, 'S#f7f5ee~cloth', closed=False)
    for i in range(14):                                  # ermine tails
        u = (i + .5) / 14
        p = er(u, .5, .002)
        c = V((p.x, p.y, 0)).normalized()
        with m.at(p.x, p.y, p.z, rz=-math.atan2(c.x, c.y)):
            m.ball(0, .004, -.004 * (i % 2), .0085, 'S#151515~cloth', 0, .7, .5, 1.4)
    for s in (-1, 1):
        p = er(0 if s < 0 else 1, .5, .004)
        with m.at(p.x, p.y + .004, p.z):
            m.lathe_y(0, 0, 0, [(.0001, -.004), (.026, -.002), (.028, .004), (.022, .009), (.0001, .010)], 'U~metal', 16)
            m.ball(0, .012, 0, .011, 'S#9f1239', 1, 1, .7, 1)
    a, b = er(0, .5, .006), er(1, .5, .006)
    m.tube([a, (a + b) / 2 + V((0, .012, -.030)), b], .0028, 'U~metal', 4, 3)
    m.tube([a + V((0, 0, -.010)), (a + b) / 2 + V((0, .014, -.058)), b + V((0, 0, -.010))], .0028, 'U~metal', 4, 3)

@part('r_trench_chest', 2400)                            # trench coat: double breasted, storm flap, epaulettes, belt; U = buttons and buckle
def _(m):
    f = jacket(m, 'T~cloth', .790, .022, .040, .55, .50, nu=24, nv=9, fold=.022)
    belt = shell(m, 'T~cloth', .880, .930, .030, 28, 2)
    for v in (0, 1):
        edge(m, row(belt, v, lift=.001), .0032, 'T~cloth', True, -.12)
    t = m.surface()
    lapels(m, t, 'T~cloth', 1.30, light=-.08, lift=.009, rim='T~cloth', fine=.07)
    collar(m, 'T~cloth', .80, 1.410, 1.398, .5, .028, 1.500, .124, .108, -.022, 16, .012)
    m.light = -.06; mk(m, t, [(.020, 1.150), (.200, 1.150), (.215, 1.330), (.150, 1.370), (.060, 1.320)], 'T~cloth', .012, .06); m.light = 0
    for z in (.990, 1.090, 1.180):
        for x in (-.085, .085):
            btn(m, t, x, z, .0090, 'U~cloth', .010)
    m.sharp = True
    b = on(t, -.040, .905, .006)[0]
    m.box(b.x, b.y + .004, .884, .046, .008, .042, 'U~metal', .004); m.box(b.x, b.y + .010, .893, .030, .006, .024, 'T~cloth', .002)
    m.tube([b + V((-.020, .010, 0)), b + V((-.050, .030, -.040)), b + V((-.060, .034, -.110))], [.012, .011, .010], 'T~cloth', 5, 2)
    r = ref(m, .044)
    for s in (-1, 1):
        m.strip(r, [(s * .110, .01, 1.454), (s * .170, .00, 1.432), (s * .240, .00, 1.384)], .030, 'T~cloth', .002, 3, 1)
        stud(m, (s * .122, .0, 1.465), .0065, 'U~cloth', (0, 0, 1))
        m.light = -.12; mk(m, t, [(s * .100, .960), (s * .190, .990), (s * .195, 1.020), (s * .105, .990)], 'T~cloth', .008, 0); m.light = 0
    sides(m, t, .94, 1.24)

@part('r_trench_skirt', 1800)                            # the long skirt of the trench, open in front, a vent at the back, U lining
def _(m):
    f = tails(m, 'T~cloth', .950, .420, .246, .158, .330, .300, .12, .26, 32, 8, .018, .80, 'U~cloth', vent=.22)
    t = m.surface()
    m.light = -.25
    for s in (-1, 1):
        P = [t.ray_cast(V((s * .3, .25, z)), V((-s * .35, -1, 0)).normalized())[0] for z in (.78, .70, .62)]
        if all(P):
            m.tube([p + V((0, .004, 0)) for p in P], .0022, 'T~cloth', 3, 1)
    m.light = 0

@part('r_trench_arm', 900)
def _(m):
    slv(m, grow(ARM, .019, k=1.2), 'T~cloth', 16, 14, .04)

@part('r_trench_fore', 900)                              # a strap with a buckle round the cuff
def _(m):
    R = [(-.270, .066, .071, .010)] + grow(SLV, .017)
    slv(m, R, 'T~cloth', 16, 11, .04, .0055)
    band(m, R, -.238, -.218, 'T~cloth', .004)
    m.box(.074, .006, -.236, .008, .026, .024, 'U~metal', .003)
    m.box(.077, .006, -.232, .006, .016, .014, 'T~cloth', .002)

@part('r_kimono_chest', 2400)                            # kimono jacket: wide open front, U = the collar band (eri) down both edges
def _(m):
    f = shell(m, 'T~cloth', .770, crew(1.452, .010), .022, 30, 13, gap=.20, fold=.026)
    lining(m, f, 'U~cloth', 8, .0065, light=-.10, nu=15)
    nv = 13
    for k, s in ((0, -1), (1, 1)):
        P = [f(k, v / nv) for v in range(nv + 1)]
        def band_(u, v, P=P, s=s):
            i = round(u * nv)
            p = P[i]
            c = V((p.x, p.y, 0)).normalized()
            side = V((-c.y, c.x, 0)) * (1 if k == 0 else -1)
            return p + side * (.048 * v) + c * (.004 + .004 * sin(pi * v))
        m.grid(band_, nv, 2, 'U~cloth', closed=False)
        m.grid(lambda u, v, b=band_: b(u, 1 - v) - V((b(u, 1 - v).x, b(u, 1 - v).y, 0)).normalized() * .006, nv, 2, 'U~cloth', closed=False)
    def back(u, v):                                      # the band round the back of the neck
        a = pi / 2 + .20 + (TAU - .40) * u
        c, s = cos(a), sin(a)
        p = bp(a, 1.452 - .010 * sm(df(a) / .95), .026)
        return p + V((c, s, 0)) * .004 + V((0, 0, -.044 * v)) + V((c, s, 0)) * .010 * v
    m.grid(lambda u, v: back(1 - u, v), 22, 2, 'U~cloth', closed=False)
    edge(m, row(f, 0), .0060, 'T~cloth', False, -.04)
    t = m.surface()
    sides(m, t, .80, 1.24)

@part('r_kimono_arm', 900)                               # wide sleeve, hanging in a deep pouch
def _(m):
    R = [(-.330, .098, .150, -.030), (-.29, .100, .150, -.030), (-.20, .100, .128, -.020), (-.12, .098, .108, -.008)] + grow(BALL, .020)
    slv(m, R, 'T~cloth', 18, 12, .05, 0)

@part('r_kimono_fore', 900)                              # the open end of the wide sleeve, U = its band
def _(m):
    R = [(-.228, .100, .156, -.030), (-.16, .100, .150, -.030), (-.08, .098, .130, -.022), (0, .094, .118, -.020), (.030, .085, .095, -.016), (.052, .056, .062, -.012), (.060, .020, .022, -.011)]
    f = slv(m, R, 'T~cloth', 20, 10, .05, .0070, 'U~cloth', inner=False)
    band(m, R, -.228, -.204, 'U~cloth', .003, 20)
    old, m.light = m.light, -.42; m.grid(lambda u, v: limb(R, 1 - u, v * .40, 0, 7, 1) * 1.0 - V((limb(R, 1 - u, v * .40, 0, 7, 1).x * .03, limb(R, 1 - u, v * .40, 0, 7, 1).y * .03, 0)), 20, 3, 'U~cloth'); m.light = old

@part('r_cardigan_chest', 2400)                          # cardigan: V-neck, ribbed button band and hem, patch pockets; U = buttons
def _(m):
    f = jacket(m, 'T~cloth', .780, .019, .030, .50, .44, crew(1.452, .012), 28, 12, .032, rim=.0050)
    waistrib(m, f, 15, .770, .040, .004)
    t = m.surface()
    for s in (-1, 1):
        m.strip(t, [(s * .030, 1, .78), (s * .040, 1, 1.00), (s * .080, 1, 1.22), (s * .110, 1, 1.40), (s * .110, 1, 1.47)], .026, 'T~cloth', .0045, 3, 2, toward=(0, -1, 0)) if False else None
    for k in (0, 1):
        P = [f(k, v / 12) for v in range(13)]
        for j in (-1, 1):
            m.tube([p + V((p.x, p.y, 0)).normalized() * .004 + V((-p.y, p.x, 0)).normalized() * j * .008 * (1 if k else -1) for p in P], .0042, 'T~cloth', 4, 1)
    for z in (.840, .920, 1.000, 1.080, 1.160):
        btn(m, t, .024, z, .0085, 'US', .006)
    for s in (-1, 1):
        m.light = -.06; mk(m, t, [(s * .085, .845), (s * .185, .850), (s * .182, .955), (s * .088, .950)], 'T~cloth', .008, .035); m.light = 0
        seam(m, t, [(s * .087, 1, .940), (s * .183, 1, .945)], .006, 'T~cloth', -.12, .010)

@part('r_cardigan_arm', 900)                             # with a U elbow patch
def _(m):
    R = grow(ARM, .016, k=1.1)
    slv(m, R, 'T~cloth', 16, 14, .05)
    t = m.surface()
    m.decal(t, (0, -.3, -.265), (1, 0, 0), (0, 0, 1), oval(0, 0, .036, .052, 12), 'U~cloth', .004, .02)

@part('r_cardigan_fore', 900)
def _(m):
    slv(m, [(-.236, .066, .071, .010)] + grow(SLV, .015), 'T~cloth', 16, 11, .05)
    knit(m, .0660, -.280, .060, 'T~cloth', .010, 12)

@part('r_waistcoat_chest', 2400)                         # waistcoat: deep V, pointed front, welt pockets; U = buttons and the satin back
def _(m):
    def hi(a):
        c = abs(cos(a))
        arm = 1.452 - .250 * sat((c - .40) / .60) ** 1.2
        v = 1.452 - .300 * max(0.0, 1 - df(a) / .62) ** 1.05
        return min(arm, v)
    lo = lambda a: .770 - .045 * max(0.0, 1 - df(a) / .38) + .012 * sm(db(a) / 1.0)
    f = shell(m, lambda i, j: 'U~cloth' if 9 <= i <= 21 else 'T~cloth', lo, hi, .017, 30, 12, gap=.018, fold=.012)
    lining(m, f, 'U~cloth', 7, .0065, light=-.25, nu=15)
    front_edges(m, f, .0050, 'T~cloth')
    edge(m, row(f, 0), .0055, 'T~cloth', False)
    edge(m, row(f, 1, lift=-.001), .0050, 'T~cloth', False, -.04)
    t = m.surface()
    for z in (.820, .885, .950, 1.015, 1.080):
        btn(m, t, .020, z, .0080, 'U~metal', .002)
    for s in (-1, 1):
        m.light = -.16; mk(m, t, [(s * .090, .915), (s * .175, .930), (s * .175, .940), (s * .090, .925)], 'T~cloth', .006, 0); m.light = 0
    m.tube([on(t, -.150, .930, .006)[0], on(t, -.080, .885, .009)[0], on(t, .020, .955, .005)[0]], .0024, 'M#e2b84a', 4, 3)
    b = onb(t, 0, .920, .004)[0]
    m.box(0, b.y - .002, .905, .030, .006, .026, 'M#c9ced6', .002)
    for s in (-1, 1):
        m.strip(t, [(s * .17, -1, .918), (s * .02, -1, .918)], .020, 'U~cloth', .004, 2, 1, toward=(0, 1, 0))

@part('r_varsity_chest', 2400)                           # varsity jacket: T wool body, striped knit trims, a chenille letter; U = the stripes and the letter
def _(m):
    f = shell(m, 'T~cloth', .800, crew(1.450, .030), .020, 26, 11, gap=.020, fold=.020)
    lining(m, f, 'T~cloth', 7, .0065, light=-.32, nu=13)
    waistrib(m, f, 16, .772, .046, .004)
    P = row(f, 0, 40, True)
    for z in (.786, .800):
        m.tube([V((p.x * 1.035, p.y * 1.035, z)) for p in P[2:-1]], .0034, 'U~cloth', 3, 1)
    def col(u, v, lift=0.0):
        a = pi / 2 + .12 + (TAU - .24) * u
        k = .030 + lift + .012 * (1 - v)
        return V((cos(a) * (.106 + k), -.022 + sin(a) * (.096 + k), mix(1.430, 1.492, v)))
    m.grid(col, 22, 3, 'T~cloth', closed=False)
    for v in (.45, .70):
        m.tube([col(i / 22, v, .003) for i in range(23)], .0030, 'U~cloth', 3, 1)
    for k in (0, 1):
        edge(m, [f(k, v / 11) for v in range(12)], .0065, 'T~cloth', False, -.04)
    t = m.surface()
    for z in (.900, 1.020, 1.140, 1.260):
        stud(m, on(t, .028, z, .002)[0], .0070, 'S#f5f5f0')
    S = [(0, 0), (1, 0), (1, .8), (.3, .8), (.3, 1.1), (.7, 1.1), (.7, 1.0), (1, 1.0), (1, 1.4), (0, 1.4), (0, .6), (.7, .6), (.7, .3), (.3, .3), (.3, .4), (0, .4)]
    mk(m, t, [(-(.090 + x * .074), 1.110 + z * .074) for x, z in S], 'U~cloth', .006, .04)      # an S on the left chest, as seen
    for s in (-1, 1):
        m.light = -.12; mk(m, t, [(s * .110, .860), (s * .145, .860), (s * .175, 1.000), (s * .140, 1.000)], 'T~cloth', .006, 0); m.light = 0

@part('r_varsity_arm', 900)                              # U leather sleeves
def _(m):
    slv(m, grow(ARM, .018, k=1.1), 'US', 16, 14, .035)

@part('r_varsity_fore', 900)
def _(m):
    slv(m, [(-.236, .066, .071, .010)] + grow(SLV, .016), 'US', 16, 11, .035)
    knit(m, .0670, -.282, .052, 'T~cloth', .010, 12)
    for z in (-.262, -.250):
        m.tube([V((cos(TAU * i / 16) * .0720, .010 + sin(TAU * i / 16) * .0770, z)) for i in range(16)], .0026, 'U~cloth', 3, 1, closed=True)

@part('r_denimjacket_chest', 2400)                       # denim jacket: point collar, yokes, flap pockets, copper buttons; U = contrast stitching
def _(m):
    f = shell(m, 'T~cloth', .800, crew(1.450, .028), .020, 30, 12, gap=.022, fold=.022)
    lining(m, f, 'T~cloth', 7, .0065, light=-.32, nu=15)
    wb = shell(m, 'T~cloth', .790, .835, .024, 30, 2, gap=.022)
    t = m.surface()
    collar(m, 'T~cloth', .26, 1.418, 1.350, .66, .030, 1.490, .122, .106, -.022, 20, .014)
    for k in (0, 1):
        edge(m, [f(k, v / 12) for v in range(13)], .0062, 'T~cloth', False, -.04)
    stitch = lambda P, **k: seam(m, t, P, .0018, 'U~cloth', 0, .0050, **k)
    for s in (-1, 1):
        stitch([(s * .025, 1, 1.300), (s * .120, 1, 1.320), (s * .210, 1, 1.345)])
        stitch([(s * .025, 1, 1.290), (s * .120, 1, 1.310), (s * .210, 1, 1.335)])
        m.light = -.06; mk(m, t, [(s * .065, 1.200), (s * .160, 1.200), (s * .160, 1.250), (s * .112, 1.228), (s * .065, 1.250)], 'T~cloth', .007, 0); m.light = 0
        btn(m, t, s * .112, 1.232, .0070, 'M#b87333', .009)
        for x in (.060, .110, .160):
            stitch([(s * x, 1, .845), (s * x, 1, 1.18)])
        stitch([(s * .030, 1, .840), (s * .030, 1, 1.40)])
    stitch([(x, -1, 1.300 - .040 * (1 - abs(x) / .22)) for x in (.22, .11, 0, -.11, -.22)], toward=(0, 1, 0))
    stitch([(x, -1, .845) for x in (.22, .11, 0, -.11, -.22)], toward=(0, 1, 0))
    for z in (.812, .930, 1.050, 1.170, 1.300):
        btn(m, t, .030, z, .0078, 'M#b87333', .003)
    for s in (-1, 1):
        stud(m, on(t, s * .190, .812, .002)[0], .0060, 'M#b87333')

@part('r_denimjacket_arm', 900)
def _(m):
    R = grow(ARM, .018, k=1.1)
    slv(m, R, 'T~cloth', 16, 14, .04)
    m.tube([ring(R, z, 16, .0015)[12] for z in (-.33, -.20, -.10, .0)], .0018, 'U~cloth', 3, 2)

@part('r_denimjacket_fore', 900)                         # button cuff with U stitching
def _(m):
    R = [(-.236, .066, .071, .010)] + grow(SLV, .016)
    slv(m, R, 'T~cloth', 16, 11, .04)
    cuffring(m, .0665, -.284, -.236, 'T~cloth', .003)
    for z in (-.280, -.240):
        m.tube([V((cos(TAU * i / 16) * .0710, .010 + sin(TAU * i / 16) * .0760, z)) for i in range(16)], .0016, 'U~cloth', 3, 1, closed=True)
    stud(m, V((.040, -.054, -.260)), .0060, 'M#b87333', V((.6, -.8, 0)))

def fluff(a, z, base=.020, amp=.012, seed=0.0):
    return base + amp * (.5 + .5 * noise.noise(V((cos(a) * 3.1 + seed, sin(a) * 3.1, z * 9))))

@part('r_furcoat_chest', 2400, 70)                       # faux fur coat: fluffy, a big shawl collar; U = lining and hook clasps
def _(m):
    G = lambda v: .10 + .26 * sat((v - .45) / .55)
    f = shell(m, 'T~cloth', .780, crew(1.452, .012), .022, 28, 12, gap=G, gz=lambda a, z: fluff(a, z, .006, .020))
    lining(m, f, 'U~cloth', 7, .0065, light=-.12, nu=14)
    P = [f(0, v / 10) for v in range(11)][::-1]
    Q = []
    for i in range(1, 12):
        a = pi / 2 + .36 + (TAU - .72) * i / 12
        Q.append(bp(a, 1.440 - .006 * sm(df(a) / .9), .040))
    P += Q + [f(1, v / 10) for v in range(11)]
    R = [.024 + .022 * sat((p.z - .95) / .40) + .006 * noise.noise(p * 14) for p in P]
    m.tube([p + V((p.x, p.y, 0)).normalized() * .010 for p in P], R, 'T~cloth', 8, 1, soft=False)
    edge(m, row(f, 0), .016, 'T~cloth', False, -.04, 6)
    t = m.surface()
    for z in (1.000, 1.080):
        for s in (-1, 1):
            p = f(0 if s < 0 else 1, (tz(z) - tz(.78)) / (tz(1.40) - tz(.78)))
            m.box(p.x + s * .012, p.y + .010, z - .010, .016, .008, .020, 'M#d9c28a', .003)

@part('r_furcoat_skirt', 1800, 70)                       # the long fluffy skirt of the fur coat
def _(m):
    f = tails(m, 'T~cloth', .950, .450, .248, .160, .335, .305, .18, .30, 26, 8, .010, .80, 'U~cloth', gz=lambda a, z: fluff(a, z, .002, .018, 3))
    for k in (0, 1):
        P = [f(k, v / 8) for v in range(9)]
        m.tube([p + V((p.x, p.y, 0)).normalized() * .006 for p in P], [.022 + .006 * noise.noise(p * 14) for p in P], 'T~cloth', 7, 1, soft=False)
    P = [f(i / 26, 0) for i in range(27)]
    m.tube(P, [.020 + .006 * noise.noise(p * 14) for p in P], 'T~cloth', 6, 1, soft=False)

@part('r_furcoat_arm', 900, 70)
def _(m):
    R = grow(ARM, .028, k=1.15)
    slv(m, R, 'T~cloth', 16, 13, .14, seed=3)

@part('r_furcoat_fore', 900, 70)                         # wide fluffy cuffs
def _(m):
    R = [(-.250, .078, .083, .010)] + grow(SLV, .026)
    slv(m, R, 'T~cloth', 16, 10, .14, seed=5)
    P = [V((cos(TAU * i / 14) * .082, .010 + sin(TAU * i / 14) * .087, -.250 + .006 * noise.noise(V((i, 0, 0))))) for i in range(14)]
    m.tube(P, [.022 + .006 * noise.noise(V((i * .7, 1, 0))) for i in range(14)], 'T~cloth', 7, 1, closed=True, soft=False)

def panel(m, mat, a0, a1, lo, hi, g, nu, nv, flare=0.0):
    """a piece of the shell between the angles a0 and a1 (counter-clockwise)"""
    def f(u, v):
        a = mix(a0, a1, u)
        t0, t1 = tz(lo), tz(hi)
        z, w, d, y = along(PROF, mix(t0, t1, v))
        e = g + flare * (1 - v)
        c, s = cos(a), sin(a)
        return V((sgn(c, E) * (w + e), y + sgn(s, E) * (d + e), z))
    m.grid(f, nu, nv, mat, closed=False)
    f.nu, f.closed = nu, False
    return f

@part('r_tabard_chest', 2400)                            # knight tabard: front and back panels open at the sides; U = the gold border and the cross
def _(m):
    hiy = crew(1.450, .025)
    y = shell(m, 'T~cloth', 1.300, hiy, .024, 28, 5)
    edge(m, row(y, 1, 24, lift=-.002), .0070, 'U~cloth', True, 0)
    for c in (pi / 2, 3 * pi / 2):
        p = panel(m, 'T~cloth', c - .90, c + .90, .780, 1.310, .024, 12, 8)
        old, m.light = m.light, -.3
        m.grid(lambda u, v: p(1 - u, v) - V((p(1 - u, v).x, p(1 - u, v).y, 0)).normalized() * .004, 12, 8, 'T~cloth', closed=False)
        m.light = old
        for k in (0, 1):
            edge(m, [p(k, v / 8) for v in range(9)], .0070, 'U~cloth', False, 0)
        edge(m, [p(i / 12, 0) for i in range(13)], .0070, 'U~cloth', False, 0)
    belt = shell(m, 'S#5a3a22', .860, .905, .034, 28, 2)
    t = m.surface()
    b = on(t, 0, .882, .004)[0]
    m.box(0, b.y + .002, .866, .048, .008, .036, 'M#d9dde3', .004); m.box(0, b.y + .008, .872, .030, .006, .024, 'S#5a3a22', .002)
    cross = [(-.024, .960), (.024, .960), (.024, 1.120), (.095, 1.120), (.095, 1.165), (.024, 1.165), (.024, 1.230), (-.024, 1.230), (-.024, 1.165), (-.095, 1.165), (-.095, 1.120), (-.024, 1.120)]
    mk(m, t, cross, 'U~cloth', .004, .03)
    mk(m, t, cross, 'U~cloth', .004, .03, back=True)

@part('r_tabard_skirt', 1800)                            # the panels below the belt, front and back
def _(m):
    for c in (pi / 2, 3 * pi / 2):
        def f(u, v, c=c, inset=0.0):
            a = mix(c - .85, c + .85, u)
            z = mix(.500, .950, v)
            k = (.95 - z) / .45
            w, d = .248 + .050 * k, .162 + .090 * k
            q = sin(a)
            return V((sgn(cos(a), .7) * (w - inset), sgn(q, .7) * (d - inset) + .012 * k * sin(u * TAU * 2) * (1 if q > 0 else -1), z))
        m.grid(f, 12, 7, 'T~cloth', closed=False)
        old, m.light = m.light, -.3; m.grid(lambda u, v: f(1 - u, v, inset=.004), 12, 7, 'T~cloth', closed=False); m.light = old
        for k in (0, 1):
            edge(m, [f(k, v / 7) for v in range(8)], .0070, 'U~cloth', False, 0)
        edge(m, [f(i / 12, 0) for i in range(13)], .0075, 'U~cloth', False, 0)

@part('r_labcoat_chest', 2400)                           # lab coat: notched lapels, pens in the pocket; U = the pens and the badge
def _(m):
    f = jacket(m, 'T~cloth', .790, .022, .040, .50, .52, nu=28, nv=12, fold=.022)
    t = m.surface()
    lapels(m, t, 'T~cloth', 1.12, light=-.07, rim='T~cloth')
    collar(m, 'T~cloth', .78, 1.405, 1.395, .5, .027, 1.488, .120, .104, -.022, 16, .010)
    for z in (.880, .970, 1.060):
        btn(m, t, .046, z, .0088, 'S#e8ebf0', .003)
    m.light = -.06; mk(m, t, [(-.190, 1.165), (-.112, 1.165), (-.112, 1.245), (-.190, 1.245)], 'T~cloth', .008, .03); m.light = 0
    for k, x in enumerate((-.172, -.155, -.138)):
        p = on(t, x, 1.24, .014)[0]
        m.cyl(p.x, p.y, 1.215, .0050, .060, 'US' if k != 1 else 'S#111827', 7); m.box(p.x, p.y + .006, 1.245, .004, .003, .026, 'M#cbd5e1')
    mk(m, t, [(.105, 1.200), (.180, 1.205), (.180, 1.235), (.105, 1.230)], 'S#ffffff', .010, 0)
    mk(m, t, [(.105, 1.222), (.180, 1.227), (.180, 1.235), (.105, 1.230)], 'U~cloth', .012, 0)
    sides(m, t, .82, 1.24)

@part('r_labcoat_skirt', 1800)                           # long tails with pockets and a back vent
def _(m):
    f = tails(m, 'T~cloth', .950, .500, .246, .158, .300, .262, .16, .26, 30, 7, .016, .80, vent=.20)
    t = m.surface()
    for s in (-1, 1):
        P = [t.ray_cast(V((x, .6, z)), V((0, -1, 0)))[0] for x, z in ((s * .100, .780), (s * .205, .770), (s * .205, .660), (s * .105, .668))]
        if all(P):
            old, m.light = m.light, -.06
            m.raw([p + V((0, .006, 0)) for p in (P if s > 0 else P[::-1])], [(0, 1, 2, 3)] if s < 0 else [(3, 2, 1, 0)], 'T~cloth')
            m.light = old

@part('r_labcoat_arm', 900)
def _(m):
    slv(m, grow(ARM, .018, k=1.1), 'T~cloth', 16, 14, .04)

@part('r_labcoat_fore', 900)
def _(m):
    slv(m, [(-.266, .066, .071, .010)] + grow(SLV, .016), 'T~cloth', 16, 11, .04, .0055)

@part('r_raincoat_chest', 2400)                          # raincoat (gloss): toggles, hood on the back; U = toggles, piping and hood lining
def _(m):
    f = shell(m, 'TS', .790, crew(1.452, .022), .024, 28, 12, fold=.022)
    edge(m, row(f, 0), .0062, 'TS', True)
    t = m.surface()
    m.light = .03; mk(m, t, [(-.030, .790), (.034, .790), (.034, 1.430), (-.030, 1.430)], 'TS', .004, .04); m.light = 0
    seam(m, t, [(.035, 1, .80), (.035, 1, 1.10), (.035, 1, 1.42)], .0028, 'U~cloth', 0, .006)
    for z in (.880, .990, 1.100, 1.210, 1.320):
        p = on(t, .002, z, .010)[0]
        m.tube([p + V((-.020, 0, 0)), p + V((.020, 0, 0))], [.0060, .0075, .0060], 'US', 6, 2)
        m.tube([p + V((-.026, -.004, .002)), p + V((-.044, -.006, .006))], .0018, 'U~cloth', 3, 1)
    def hood(u, v, r=1.0, dz=0.0):
        a = pi + pi * u
        q = pi * v
        w = .155 * r
        return V((cos(a) * (.110 + w * .54 * sin(q)), -.038 + sin(a) * (.090 + w * .92 * sin(q)), 1.452 + dz - cos(q) * .060 * r - .030 * (1 + sin(a)) + .014))
    m.grid(lambda u, v: hood(u, v, 1.0, -.040), 16, 7, 'TS', closed=False)
    m.grid(lambda u, v: hood(1 - u, .55 + .45 * v, .86, -.044), 12, 4, 'U~cloth', closed=False)
    m.tube([(cos(a) * .130, -.026 + sin(a) * .110, 1.458 - .030 * max(0, sin(a))) for a in (TAU * i / 16 for i in range(16))], .018, 'TS', 6, 1, closed=True)
    sides(m, t, .82, 1.24, mat='TS')

@part('r_raincoat_skirt', 1800)                          # A-line skirt of the raincoat with flap pockets
def _(m):
    f = tails(m, 'TS', .950, .540, .250, .162, .315, .275, .035, .16, 30, 7, .010, .82, 'U~cloth', hem='U~cloth')
    t = m.surface()
    for s in (-1, 1):
        P = [t.ray_cast(V((x, .6, z)), V((0, -1, 0)))[0] for x, z in ((s * .090, .770), (s * .210, .760), (s * .212, .730), (s * .092, .740))]
        if all(P):
            m.raw([p + V((0, .008, 0)) for p in (P if s > 0 else P[::-1])], [(0, 1, 2, 3)] if s < 0 else [(3, 2, 1, 0)], 'TS')
    p = on(t, .002, .800, .010)[0]
    m.tube([p + V((-.020, 0, 0)), p + V((.020, 0, 0))], [.0060, .0075, .0060], 'US', 6, 2)

@part('r_raincoat_arm', 900)
def _(m):
    slv(m, grow(ARM, .020, k=1.1), 'TS', 16, 14, .04)

@part('r_raincoat_fore', 900)                            # a U tab at the cuff
def _(m):
    R = [(-.266, .068, .073, .010)] + grow(SLV, .018)
    slv(m, R, 'TS', 16, 11, .04, .0060)
    m.box(.074, .004, -.255, .008, .022, .040, 'U~cloth', .004)

@part('r_bolero_chest', 2400)                            # bolero: cropped, rounded fronts; U = gold braid round every edge
def _(m):
    lo = lambda a: 1.115 + .150 * sm(df(a) / 1.25)
    f = shell(m, 'T~cloth', lo, crew(1.452, .016), .019, 28, 9, gap=.50, fold=.016)
    lining(m, f, 'T~cloth', 6, .0065, light=-.35, nu=14)
    P = [f(0, v / 9) for v in range(10)][::-1] + []
    edge(m, row(f, 0), .0068, 'U~cloth', False, 0, 5)
    for k in (0, 1):
        edge(m, [f(k, v / 9) for v in range(10)], .0068, 'U~cloth', False, 0, 5)
    edge(m, row(f, 1, lift=.001), .0068, 'U~cloth', False, 0, 5)
    for k in (0, 1):
        p = f(k, .5)
        o = V((p.x, p.y, 0)).normalized()
        m.ball(p.x + o.x * .008, p.y + o.y * .008, p.z, .010, 'U~metal', 0)

@part('r_bolero_arm', 900)                               # sleeve to the elbow with a braid
def _(m):
    R = [(-.272, .072, .076, -.010), (-.23, .076, .080, -.008), (-.13, .084, .088, -.002)] + grow(BALL, .022, k=1.1)
    slv(m, R, 'T~cloth', 16, 11, .035, .0066, 'U~cloth')
    band(m, R, -.258, -.244, 'U~cloth', .002)

@part('r_tuxedo_chest', 2400)                            # tuxedo: satin peaked lapels, one button; U = the pocket square
def _(m):
    f = jacket(m, 'T~cloth', .785, .020, .025, .46, .58, nu=28, nv=12, fold=.016)
    t = m.surface()
    lapels(m, t, 'TS', 1.10, peak=True, light=-.02, rim='TS')
    collar(m, 'TS', .80, 1.400, 1.392, .5, .026, 1.484, .120, .104, -.022, 16, .010)
    btn(m, t, .020, .935, .0100, 'TS', .002)
    m.light = -.12; mk(m, t, [(-.188, 1.180), (-.112, 1.188), (-.112, 1.200), (-.188, 1.192)], 'T~cloth', .006, 0); m.light = 0
    for x, z in ((-.180, 1.190), (-.150, 1.226), (-.128, 1.196)):
        p = on(t, x, z, .005)[0]
        m.raw([p + V((0, .003, -.034)), p + V((-.014, .004, .000)), p + V((0, .003, .010)), p + V((.014, .004, .000))], [(0, 3, 2, 1)], 'U~cloth', True)
    for s in (-1, 1):
        m.light = -.14; mk(m, t, [(s * .095, .895), (s * .185, .905), (s * .185, .912), (s * .095, .902)], 'T~cloth', .006, 0); m.light = 0

@part('r_tuxedo_skirt', 1800)                            # tailcoat tails at the back
def _(m):
    f = tails(m, 'T~cloth', .950, .470, .246, .158, .270, .220, 1.05, 1.25, 26, 8, .006, .84, vent=.40, inner_light=-.38)

@part('r_tuxedo_arm', 900)
def _(m):
    slv(m, grow(ARM, .016, k=1.2), 'T~cloth', 16, 14, .03)

@part('r_tuxedo_fore', 900)                              # U shirt cuff and a cufflink showing below the sleeve
def _(m):
    slv(m, [(-.252, .064, .069, .010)] + grow(SLV, .015), 'T~cloth', 16, 11, .03, .0050)
    cuffring(m, .0560, -.278, -.240, 'U~cloth', .002)
    stud(m, V((.040, -.042, -.262)), .0070, 'M#e2b84a', V((.7, -.7, 0)))

@part('r_poncho_chest', 2400)                            # poncho: a square of cloth with a diamond hem and fringes; U = fringe, neck trim and bands
def _(m):
    nu, nv = 36, 10
    def f(u, v, lift=0.0):
        a = pi / 2 + TAU * u
        c, s = cos(a), sin(a)
        o = V((c, s, 0))
        p0 = V((c * .118, -.022 + s * .104, 1.466))
        p1 = bp(a, 1.395, .040) + o * (.090 * abs(c) ** 2.5)
        corner = abs(sin(2 * a))                         # points front, back and at the sides
        rr = .40 + .10 * (1 - corner)
        p2 = V((c * rr * 1.02, s * rr * .92, .820 + .110 * corner))
        q = 2 * p1 - (p0 + p2) / 2
        p = p0 * (1 - v) ** 2 + q * 2 * v * (1 - v) + p2 * v * v
        return outside(p + o * lift, .030)
    m.grid(lambda u, v: f(1 - u, v), nu, nv, 'T~cloth')
    old, m.light = m.light, -.35; m.grid(lambda u, v: f(u, v, -.005), 24, 6, 'T~cloth'); m.light = old
    m.tube([f(i / 24, 0, .004) for i in range(24)], .010, 'U~cloth', 5, 1, closed=True)
    for v in (.80, .86):
        m.tube([f(i / nu, v, .003) for i in range(nu)], .0045, 'U~cloth', 3, 1, closed=True)
    m.tube([f(i / nu, 1, .0) for i in range(nu)], .0045, 'T~cloth', 3, 1, closed=True)
    old, m.sharp = m.sharp, True
    for i in range(60):
        p = f(i / 60, 1)
        m.tube([p, p + V((0, 0, -.070)) + V((p.x, p.y, 0)).normalized() * .006], [.0035, .0022], 'U~cloth', 3, 1)
    m.sharp = old

@part('r_sash_chest', 2400)                              # pageant sash over the right shoulder to the left hip; U = trim and the rosette
def _(m):
    r = ref(m, .010)
    c = V((-.030, 0, 1.150))
    e1, e2 = V((0, 1, 0)), V((-.53, 0, -.848)).normalized()
    P = []
    for i in range(40):
        t_ = TAU * i / 40
        d = e1 * cos(t_) + e2 * sin(t_)
        hit = r.ray_cast(c + d * 1.2, -d)[0]
        if hit:
            P.append(hit)
    m.strip(r, P, .090, 'TS', .004, 2, 2, closed=True)
    for k in (-1, 1):
        m.strip(r, P, .010, 'U~metal', .0065, 2, 1, closed=True) if False else None
    t = m.surface()
    Q = [P[i] for i in range(len(P))]
    n = len(Q)
    for k in (-1, 1):
        E = []
        for i in range(n):
            a, b = Q[i - 1], Q[(i + 1) % n]
            hit, nr = r.find_nearest(Q[i])[:2]
            side = (b - a).cross(nr).normalized()
            E.append(Q[i] + side * k * .043 + nr * .007)
        m.tube(E, .0034, 'U~metal', 4, 1, closed=True)
    p = Q[min(range(n), key=lambda i: (Q[i].x + .21) ** 2 + (Q[i].z - .90) ** 2 + (Q[i].y - .14) ** 2 * 4)]
    o = V((p.x, p.y, 0)).normalized()
    with m.at(p.x + o.x * .012, p.y + o.y * .012, p.z, rz=-math.atan2(o.x, o.y)):
        Pr = [V((cos(TAU * i / 20) * .040, 0, sin(TAU * i / 20) * .040)) for i in range(21)]
        Nr = [V((cos(TAU * i / 20), 0, sin(TAU * i / 20))) for i in range(21)]
        ruffle(m, Pr, [V((0, 1, 0))] * 21, .026, 'U~cloth', 9, .45, droop=(0, .6, 0), rows=1, both=True)
        for i in range(20):
            pass
        m.lathe_y(0, .006, 0, [(.0001, 0), (.026, .002), (.024, .010), (.0001, .014)], 'US', 16)
        for s in (-1, 1):
            m.tube([(s * .010, .004, -.020), (s * .028, .006, -.080), (s * .036, .004, -.130)], [.011, .013, .015], 'U~cloth', 4, 2)
