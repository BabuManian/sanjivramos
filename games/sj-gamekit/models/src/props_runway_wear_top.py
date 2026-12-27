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

def edge(m, P, r, mat, closed=False, light=-.06, seg=5):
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

def bow(m, x, y, z, w, mat, tails=.06, turn=0.0):
    """a small ribbon bow facing +Y"""
    with m.at(x, y, z, ry=turn):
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
