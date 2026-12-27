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

def lining(m, f, mat, nv, inset=.004, v0=0.0, v1=1.0, light=-.25):
    """the inside of an open garment, seen through the front"""
    def h(u, v):
        p = f(1 - u, v0 + (v1 - v0) * v)
        r = V((p.x, p.y, 0))
        return p - r.normalized() * inset
    old, m.light = m.light, light
    m.grid(h, f.nu, nv, mat, closed=f.closed)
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
        m.lathe_y(0, 0, 0, [(r * .94, 0), (r, .0025), (r * .80, .0048), (.0001, .0040)], mat, 10)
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

def bow(m, x, y, z, w, mat, tails=.06, turn=0.0, rz=0.0):
    """a small ribbon bow facing +Y (rz turns it round the body)"""
    with m.at(x, y, z, rz=rz, ry=turn):
        for s in (-1, 1):
            m.tube([(0, 0, 0), (s * w * .55, .004, w * .42), (s * w, .002, w * .30), (s * w * .95, .002, -w * .25), (s * w * .5, .004, -w * .30), (0, 0, 0)], [w * .16, w * .26, w * .30, w * .28, w * .22, w * .16], mat, 6, 2)
            if tails:
                m.tube([(0, 0, 0), (s * w * .30, .004, -tails * .5), (s * w * .55, .000, -tails)], [w * .14, w * .16, w * .18], mat, 5, 2)
        m.ball(0, .006, 0, w * .22, mat, 1, 1, .8, 1.1)

def ruffle(m, P, N, h, mat, waves=None, amp=.35, droop=(0, 0, -1), rows=2, both=False, light=0.0):
    """a frill along the points P: a strip h wide that hangs along droop and waves out along the normals N"""
    n = len(P) - 1
    waves = waves or max(3, n // 2)
    D = V(droop).normalized()
    old, m.light = m.light, light
    def f(u, v):
        i = round(u * n)
        w = sin(TAU * waves * u) * amp * h * v
        return P[i] + N[i] * (w + .004) + D * h * v
    m.grid(f, n, rows, mat, closed=False)
    if both:
        m.light = light - .25
        m.grid(lambda u, v: f(1 - u, v) - N[round((1 - u) * n)] * .0025, n, rows, mat, closed=False)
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
    m.grid(f, nu, 3, mat, closed=False)
    old, m.light = m.light, -.25
    m.grid(lambda u, v: f(1 - u, v, .003), nu, 3, under or mat, closed=False)
    m.light = old
    edge(m, [f(i / nu, 1, .0015) for i in range(nu + 1)], .0032, rim or mat, False, -.04, 4)
    for k in (0, 1):
        edge(m, [f(k, v / 3, .0015) for v in range(4)], .0030, rim or mat, False, -.04, 4)
    return f

def stand(m, mat, z0=1.445, z1=1.480, rx=.110, ry=.092, y0=-.020, n=20, gap=0.0):
    """the band round the neck under a collar"""
    def f(u, v):
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        k = 1 + .025 * (1 - v)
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
    f = shell(m, lambda i, j: 'U~cloth' if j in (8, 10) else 'T~cloth', .800, crew(), .007, 32, 15, fold=.020)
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
    knit(m, .0585, -.272, .052, 'T~cloth', .010, 12)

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
    f = shell(m, 'T~cloth', .790, crew(1.452, .026), .016, 30, 13, fold=.032)
    waistrib(m, f, 16, .772, .036, .004)
    edge(m, row(f, 1, 26, lift=-.002), .015, 'T~cloth', True, -.04, 6)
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
    m.grid(lambda u, v: hood(u, v), 18, 9, 'T~cloth', closed=False)
    m.grid(lambda u, v: hood(1 - u, .55 + .45 * v, .86, -.004), 16, 4, 'U~cloth', closed=False)
    m.tube([(cos(a) * .124, -.024 + sin(a) * .104, 1.454 - .030 * max(0, sin(a))) for a in (TAU * i / 20 for i in range(20))], .020, 'T~cloth', 6, 1, closed=True)
    for s in (-1, 1):
        m.tube([(s * .040, .100, 1.424), (s * .046, .150, 1.36), (s * .043, .170, 1.27), (s * .046, .176, 1.20 - .02 * s)], .0056, 'U~cloth', 5, 3)
        m.tube([(s * .046, .176, 1.205 - .02 * s), (s * .046, .176, 1.178 - .02 * s)], .0075, 'M#c9ced6', 6, 1); m.torus(s * .040, .100, 1.426, .0095, .0035, 'M#c9ced6', 10, 4, axis='y')

@part('r_hoodie_arm', 900)
def _(m):
    slv(m, grow(ARM, .013, k=1.1), 'T~cloth', 16, 14, .07)

@part('r_hoodie_fore', 900)
def _(m):
    slv(m, [(-.228, .064, .069, .010)] + grow(SLV, .013), 'T~cloth', 16, 11, .07)
    knit(m, .0580, -.275, .062, 'T~cloth', .010, 12)

@part('r_blouse_chest', 2400)                            # puff blouse: U = ribbon tie at the neckline
def _(m):
    hi = lambda a: 1.452 - .085 * sm(df(a) / .85) - .010 * sm(db(a) / .9)
    f = shell(m, 'T~cloth', .800, hi, .010, 34, 13, fold=.040)
    edge(m, row(f, 0), .0060, 'T~cloth', True)
    N = row(f, 1, 34, lift=.0025)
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
    f = shell(m, 'T~cloth', lo, hi, .006, 36, 11)
    edge(m, row(f, 0, 28, lift=.0015), .0050, 'U~cloth', True, 0)
    edge(m, row(f, 1, 36, lift=.0015), .0050, 'U~cloth', True, 0)
    P = row(f, 1, 44, lift=.003)
    N = [V((p.x, p.y, 0)).normalized() for p in P]
    ruffle(m, P + [P[0]], N + [N[0]], .016, 'U~cloth', 30, .35, droop=(0, 0, 1), rows=1, light=.0)
    m.light = -.18
    for u in (.045, .11, .19, .29, .40, .5, .60, .71, .81, .89, .955):   # boning
        edge(m, column(f, u, 6, .05, .95, .0016), .0030, 'T~cloth', False, -.18, 3)
    m.light = 0
    t = m.surface()
    L = []
    for k in range(7):                                   # eyelets and the criss-cross lacing at the front
        z = .885 + k * .052
        a, b = on(t, -.020, z, .002)[0], on(t, .020, z, .002)[0]
        for p in (a, b):
            m.torus(p.x, p.y, p.z, .0052, .0018, 'M#d8dbe2', 6, 3, axis='y')
        L.append((a, b))
    for (a0, b0), (a1, b1) in zip(L, L[1:]):
        m.tube([a0 + V((0, .003, 0)), b1 + V((0, .003, 0))], .0024, 'U~cloth', 4, 1)
        m.tube([b0 + V((0, .004, 0)), a1 + V((0, .004, 0))], .0024, 'U~cloth', 4, 1)
    a, b = L[-1]
    p = (a + b) / 2 + V((0, .006, .006))
    bow(m, p.x, p.y, p.z, .020, 'U~cloth', .045)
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
    knit(m, .0610, -.278, .070, 'T~cloth', .010, 12)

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
    stand(m, 'T~cloth', 1.436, 1.474, .112, .094, -.020, 20, .20)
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
    cuffring(m, .0545, -.274, -.222, 'T~cloth', .004)
    m.tube([V((cos(TAU * i / 16) * .0590, .010 + sin(TAU * i / 16) * .0630, -.221)) for i in range(16)], .0018, 'U~cloth', 4, 1, closed=True)
    for z in (-.258, -.240):
        stud(m, V((.040, -.034, z)), .0050, 'S#f6f3ea', V((.7, -.7, 0)))
