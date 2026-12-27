"""Runway Rush 3D: dresses (slot 'dress') and back pieces (slot 'back'), pack 'runway'.
Frames as SPEC-3D.md section 2: chest / skirt / hips / back = floor origin (the skirt hangs from z .93, the renderer swings it about
the hip point (0, .80); back pieces swing about (0, -.12, 1.42) Blender), arm = right shoulder at the origin (elbow -.29),
fore = right elbow at the origin (wrist -.30, no hand), thigh = right hip joint at the origin (knee -.385), shin = knee at the origin.
T = the item's main colour (patterns are painted on T only), U = accent (trims, sashes, hems, veins), S / M = fixed (gems, metal)."""
from lib import TAU
from mathutils import Vector as V, noise
from props_people import wrap_part, along, trunk, hoop, mark, oval, star, heart, sgn, BODY, limb, JOINT, BALL, SLV
from props_wear import feather, flat, bow, lay, belt, puff, chest as body_tree
import math, bisect

cos, sin, pi, sqrt, exp = math.cos, math.sin, math.pi, math.sqrt, math.exp
mix = lambda a, b, k: a + (b - a) * k
sat = lambda v: max(0.0, min(1.0, v))
part = wrap_part('runway')
GOLD, SILVER, PEARL, CRYSTAL = 'M#f2c14e', 'M#d7dbe3', 'S#fbf3e6', 'S#eef9ff'
TC, UC, US = 'T~cloth', 'U~cloth', 'US'

# ------------------------------------------------------------------ body shells
DRESS = [(.86, .212, .134, 0), (.92, .196, .124, 0), (1.02, .204, .130, .003)] + BODY[4:]      # p_shirt7: the fitted dress torso


class Shell:
    """the torso (rows z, half width, half depth, y) as a function of an angle and a height. th = 0 in front, counter-clockwise from above"""
    def __init__(s, prof, g=.008, p=2.45):
        s.T = [along(prof, i / 300) for i in range(301)]
        s.Z, s.g, s.e = [r[0] for r in s.T], g, 2 / p

    def row(s, z):
        i = min(len(s.Z) - 2, max(0, bisect.bisect(s.Z, z) - 1))
        a, b = s.T[i], s.T[i + 1]
        k = sat((z - a[0]) / max(1e-9, b[0] - a[0]))
        return [mix(a[j], b[j], k) for j in (1, 2, 3)]

    def __call__(s, th, z, g=None):
        w, d, y = s.row(z)
        g = s.g if g is None else g
        a = pi / 2 + th
        return V((sgn(cos(a), s.e) * (w + g), y + sgn(sin(a), s.e) * (d + g), z))


def ang(th):
    """-pi .. pi, positive = the figure's left side"""
    return (th + pi) % TAU - pi

_trees = {}
def tree(m, prof=DRESS, g=.008, top=1.468):
    """a closed copy of a torso shell to lay straps and trims on"""
    key = (id(prof), g)
    if key not in _trees:
        sh = Shell(prof, g)
        _trees[key] = m._part(lambda q: q.grid(lambda u, v: sh(TAU * u, mix(sh.Z[0], top, v)), 40, 26, 'T', cap=(True, True))).surface()
    return _trees[key]


def bodice(m, top, low=.86, g=.008, mat=TC, nu=40, nv=10, prof=DRESS, fold=0.0, seed=0.0, trim=None, tr=.0060, ruche=0.0, cap=False):
    """the fitted top of a dress from low up to the neckline top(th)"""
    sh = Shell(prof, g)
    def F(u, v, dg=0.0):
        th = TAU * u
        z = low + (top(th) - low) * v
        k = 1 + (fold * noise.noise(V((cos(th) * 2.2 + seed, sin(th) * 2.2, z * 7))) if fold else 0) + (ruche * sin(z * 150) if ruche else 0)
        p = sh(th, z, sh.g + dg)
        return V((p.x * k, p.y * k, p.z))
    m.grid(F, nu, nv, mat, cap=(False, cap))
    if trim:
        m.tube([F(i / nu, 1, .001) for i in range(nu)], tr, trim, 5, 1, closed=True)
    return F, sh


def sash(m, z, g=.016, r=.013, mat=US, prof=DRESS, n=28, seg=6):
    sh = Shell(prof, g)
    m.tube([sh(TAU * i / n, z) for i in range(n)], r, mat, seg, 1, closed=True)


def strap(m, s, mat, r=.0055, f=(.095, 1.30), b=(.095, 1.24), lift=.006, prof=DRESS, top=(.125, 1.45), steps=3):
    t = tree(m, prof)
    x0, z0 = f
    x1, z1 = b
    P = [(s * x0, .16, z0), (s * mix(x0, top[0], .6), .11, mix(z0, top[1], .7)), (s * top[0], .02, top[1] + .02), (s * mix(x1, top[0], .6), -.09, mix(z1, top[1], .7)), (s * x1, -.16, z1)]
    Q = lay(t, P, lift + r, steps)
    m.tube(Q, r, mat, 6, 1)
    return Q


def gem(m, p, r, mat, n=(0, 1, 0)):
    """a small cut stone: 8 facets"""
    p, n = V(p), V(n).normalized()
    a = n.orthogonal().normalized()
    b = n.cross(a)
    P = [p + n * r * .55, p + a * r, p + b * r, p - a * r, p - b * r, p - n * r * .25]
    m.raw(P, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)], mat)


def neck_sweet(base=1.245, cups=.052, notch=.032, back=.022):
    def f(th):
        t = abs(ang(th))
        return base + back * (cos(t) - 1) * .5 + cups * exp(-((t - .42) / .27) ** 2) - notch * exp(-(t / .11) ** 2)
    return f

def neck_straight(front=1.285, back=1.235):
    return lambda th: mix(back, front, (1 + cos(th)) / 2)

def neck_v(depth=1.19, peak=1.30, side=1.255, back=1.18, w=.5):
    def f(th):
        t = abs(ang(th))
        if t < w:
            return mix(depth, peak, (t / w) ** .85)
        return mix(peak, side, sat((t - w) / (pi / 2 - w))) if t < pi / 2 else mix(side, back, sat((t - pi / 2) / (pi / 2)) ** .8)
    return f


# ------------------------------------------------------------------ skirts
def gskirt(m, rows, mat=TC, n=12, deep=.04, nu=None, nv=10, kind='fold', hem=None, trail=0.0, e=.9, ph=0.0, lining=.45, lin=.5, seed=0.0, wob=0.0, wave=0.0, dp=1.3):
    """a skirt through rows (z, half width, half depth, y) from the waist (s = 0) to the hem (s = 1).
    deep: folds (number or function of s); kind 'pleat' = knife pleats; hem(th, s, z) -> z moves the hem; trail: longer behind"""
    nu = nu or n * 4
    dfun = deep if callable(deep) else (lambda s: deep * s ** dp)
    def f(u, v, sc=1.0):
        s, th = 1 - v, TAU * u
        z, w, d, y = along(rows, s)
        if hem:
            z = hem(th, s, z)
        if kind == 'pleat':
            fl = 1.0 if round(u * nu) % 2 else -1.0
        else:
            fl = sin(n * th + ph) + (wob * noise.noise(V((cos(th) * 2 + seed, sin(th) * 2, s * 3))) if wob else 0)
        r = (1 + dfun(s) * fl) * sc
        a = pi / 2 + th
        c, si = cos(a), sin(a)
        back = trail * max(0.0, -si) ** 2 * s ** 3
        return V((sgn(c, e) * w * r, y + sgn(si, e) * d * r - back, z + wave * s * s * fl))
    m.grid(f, nu, nv, mat)
    if lining:
        m.light = -lining
        k = max(2, round(nv * (1 - lin)))
        m.grid(lambda u, v: f(1 - u, v * (1 - lin), .975), nu, k, mat if not callable(mat) else TC)
        m.light = 0
    return f


def tulle(m, z, r0, r1, n, amp, mat, nu=48, nv=2, droop=.05, ph=0.0, th=.003):
    """one layer of a tutu: a ruffled disc from r0 to r1 (half width, half depth), both sides"""
    def f(u, v, off=0.0):
        t, a = TAU * u, pi / 2 + TAU * u
        w, d = mix(r0[0], r1[0], v), mix(r0[1], r1[1], v)
        return V((sgn(cos(a), .9) * w, sgn(sin(a), .9) * d, z - droop * v * v + amp * v ** 1.4 * sin(n * t + ph) + off))
    m.grid(f, nu, nv, mat)                                        # faces down
    m.grid(lambda u, v: f(1 - u, v, th), nu, nv, mat)             # faces up


# ------------------------------------------------------------------ sleeves
def grown(R, g):
    return [(z, w + g, d + g, y) for z, w, d, y in R]

def tubeskin(m, R, mat=TC, nu=16, nv=10, fold=.0, seed=7, cap=(False, True), wave=None):
    def f(u, v):
        p = limb(R, u, v, fold, seed, 1)
        if wave:
            k = 1 + wave(u, v)
            p = V((p.x * k, (p.y - along(R, v)[3]) * k + along(R, v)[3], p.z))
        return p
    m.grid(f, nu, nv, mat, cap=cap)
    return f

def opening(m, f, nu, mat, light=-.5, z=.010):
    """the dark inside of an open hem"""
    m.light = light
    m.raw([f(i / nu, 0) + V((0, 0, z)) for i in range(nu)][::-1], [tuple(range(nu))], mat)
    m.light = 0

ARM = JOINT + [(-.285, .067, .071, -.011), (-.23, .070, .074, -.009), (-.13, .078, .082, -.002)] + BALL      # p_arm1


# ====================================================================== dresses
# ---------------------------------------------------------------- ball gown
@part('r_gown_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(), fold=.008, nu=44, nv=12, trim=UC, tr=.0065)
    sash(m, .925, .018, .015, US)
    t = m.surface()
    for x in (-.11, -.05, .05, .11):                              # boning seams
        m.light = -.18; m.strip(t, [(x, 1, .88), (x * 1.08, 1, 1.05), (x * 1.18, 1, 1.20)], .004, TC, .002, 3, 1, toward=(0, -1, 0)); m.light = 0
    p = t.ray_cast(V((0, 1, 1.246)), V((0, -1, 0)))[0]
    gem(m, p + V((0, .006, 0)), .013, 'S#ffffff'); gem(m, p + V((.020, .004, .010)), .008, 'S#ffffff'); gem(m, p + V((-.020, .004, .010)), .008, 'S#ffffff')
    q = sh(0, .925, .034)
    with m.at(q.x, q.y, q.z):
        m.ball(0, 0, 0, .020, GOLD, 1, 1, .6, 1); gem(m, (0, .012, 0), .011, 'S#c8a2ff')

@part('r_gown_skirt', 2400)                                      # a wide bell to the floor
def _(m):
    R = [(.930, .210, .136, 0), (.86, .300, .240, 0), (.74, .405, .372, 0), (.56, .500, .480, -.01), (.34, .565, .552, -.03), (.15, .600, .594, -.045), (.030, .618, .618, -.06)]
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 18, lambda s: .045 * s ** 1.1, 72, 11, trail=.10, lining=.42, lin=.55, wob=.35)
    m.tube([f(i / 72, 0) + V((0, 0, .004)) for i in range(72)], .010, UC, 5, 1, closed=True)

# ---------------------------------------------------------------- mini
@part('r_mini_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_straight(1.290, 1.245), fold=.006, nu=40, nv=11, trim=UC, tr=.0045)
    for s in (-1, 1):
        strap(m, s, TC, .0058, (.098, 1.288), (.100, 1.248))
    sash(m, .925, .014, .0085, TC)
    t = m.surface()
    for x in (-.075, .075):
        m.light = -.2; m.strip(t, [(x, 1, .88), (x * 1.15, 1, 1.08), (x * 1.3, 1, 1.26)], .004, TC, .002, 3, 1, toward=(0, -1, 0)); m.light = 0
    p = t.ray_cast(V((0, 1, 1.280)), V((0, -1, 0)))[0]
    bow(m, p.x, p.y + .010, p.z - .004, .042, .040, UC)

@part('r_mini_skirt', 1600)                                      # short A-line, mid thigh
def _(m):
    R = [(.930, .206, .131, 0), (.86, .238, .162, 0), (.78, .268, .205, 0), (.67, .292, .245, 0), (.565, .312, .272, 0)]
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 10, .035, 50, 7, lining=.45, lin=.35)
    m.tube([f(i / 50, 0) for i in range(50)], .0060, UC, 5, 1, closed=True)

# ---------------------------------------------------------------- slip
@part('r_slip_chest', 2200)
def _(m):
    F, sh = bodice(m, neck_v(1.205, 1.300, 1.255, 1.150, .46), fold=.004, nu=44, nv=11)
    m.light = -.08; m.tube([F(i / 44, 1, .0015) for i in range(44)], .0042, UC, 5, 1, closed=True); m.light = 0
    t = m.surface()
    for k in range(-9, 10):                                       # scalloped lace along the neckline
        u = (k / 44) % 1
        p = F(u, 1, .002)
        if abs(ang(TAU * u)) < 1.2:
            m.ball(p.x, p.y + .002, p.z - .004, .0062, UC, 0, 1, .45, 1)
    for s in (-1, 1):
        strap(m, s, TC, .0040, (.085, 1.290), (.080, 1.160))
    for i in range(5):                                            # soft cowl drape in the front
        z = 1.235 - i * .022
        q = [t.ray_cast(V((x, 1, z + .030 * (1 - (x / .09) ** 2))), V((0, -1, 0)))[0] for x in (-.085, -.045, 0, .045, .085)]
        if all(q):
            m.light = -.10; m.tube([p + V((0, .0035, 0)) for p in q], .0028, TC, 4, 3); m.light = 0
    sash(m, .925, .012, .0065, TC)

@part('r_slip_skirt', 2000)                                      # bias cut to the floor, a little train
def _(m):
    R = [(.930, .206, .131, 0), (.80, .248, .160, 0), (.60, .262, .200, 0), (.42, .282, .248, -.01), (.22, .320, .310, -.025), (.035, .372, .378, -.05)]
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 9, lambda s: .055 * s ** 1.6, 54, 12, trail=.16, lining=.42, lin=.6, wob=.4)
    m.tube([f(i / 54, 0) + V((0, 0, .003)) for i in range(54)], .0045, UC, 4, 1, closed=True)

# ---------------------------------------------------------------- mermaid
@part('r_mermaid_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(1.240, .056, .036), fold=.004, nu=44, nv=12, trim=UC, tr=.0055)
    sash(m, .925, .012, .010, TC)
    for k in range(-8, 9):                                        # pearls along the neckline
        u = (k / 34) % 1
        p = F(u, 1, .009)
        m.ball(p.x, p.y, p.z + .004, .0065, PEARL, 0)
    t = m.surface()
    for s in (-1, 1):                                             # a shell in the middle of each cup
        p = t.ray_cast(V((s * .085, 1, 1.255)), V((0, -1, 0)))[0]
        with m.at(p.x, p.y + .004, p.z, rz=-s * .35):
            for i in range(5):
                q = -1.0 + .5 * i
                m.tube([(0, 0, -.012), (sin(q) * .020, .004, -.012 + cos(q) * .022)], [.0040, .0062], UC, 5, 2)

@part('r_mermaid_skirt', 2400)                                   # tight to the knee, then a fin of a flare
def _(m):
    R = [(.930, .206, .131, 0), (.80, .250, .158, 0), (.62, .238, .162, 0), (.45, .214, .158, 0), (.33, .262, .232, -.01), (.20, .368, .358, -.03), (.10, .440, .450, -.05), (.020, .490, .505, -.07)]
    dd = lambda s: .11 * sat((s - .45) / .55) ** 1.3
    f = gskirt(m, R, lambda i, j: UC if j < 2 else TC, 14, dd, 70, 13, trail=.14, lining=.40, lin=.62, wob=.3, wave=.012)
    m.tube([f(i / 70, 0) + V((0, 0, .003)) for i in range(70)], .0055, UC, 4, 1, closed=True)

# ---------------------------------------------------------------- sundress
@part('r_sundress_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(1.255, .030, .018), fold=.006, nu=40, nv=11, trim=UC, tr=.0050)
    for s in (-1, 1):
        Q = strap(m, s, UC, .0070, (.090, 1.282), (.095, 1.238))
        k = min(range(len(Q)), key=lambda i: Q[i].z * -1)
        p = Q[k]
        bow(m, p.x, p.y + .010, p.z + .004, .040, .036, UC, rx=-.25, tails=.05)
    sash(m, .925, .014, .0095, UC)
    t = m.surface()
    for k in range(5):                                            # smocking across the back
        z = 1.00 + k * .045
        m.light = -.22; m.strip(t, [(x, -1, z) for x in (.17, .09, 0, -.09, -.17)], .004, TC, .002, 3, 1, toward=(0, 1, 0)); m.light = 0
    for z in (1.04, 1.11, 1.18):
        p = t.ray_cast(V((0, 1, z)), V((0, -1, 0)))[0]
        m.ball(p.x, p.y + .002, p.z, .0075, 'S#fffaf0', 0)

@part('r_sundress_skirt', 2000)                                  # full, to the knee
def _(m):
    R = [(.930, .206, .131, 0), (.84, .268, .210, 0), (.72, .330, .292, 0), (.58, .372, .345, 0), (.42, .398, .374, 0)]
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 12, .045, 60, 9, lining=.45, lin=.4, wob=.25)
    P = [f(i / 120, 0) + V((0, 0, .010 + .010 * abs(sin(pi * i / 2)))) for i in range(120)]
    m.tube([f(i / 60, 0.115) for i in range(60)], .0042, UC, 4, 1, closed=True)      # rick-rack above the hem
    m.tube(P[::2], .0040, UC, 4, 1, closed=True) if False else None

# ---------------------------------------------------------------- tutu dress
@part('r_tutudress_chest', 2200)
def _(m):
    F, sh = bodice(m, neck_v(1.255, 1.285, 1.255, 1.165, .7), fold=.003, nu=40, nv=11, trim=UC, tr=.0045)
    for s in (-1, 1):
        strap(m, s, TC, .0065, (.090, 1.282), (.085, 1.170))
    sash(m, .925, .013, .0100, US)
    p = Shell(DRESS, .025)(pi, .925)
    bow(m, p.x, p.y, p.z, .060, .050, US, tails=.10, rz=pi)
    t = m.surface()
    for x, z in ((0, 1.21), (-.03, 1.13), (.03, 1.13), (0, 1.05)):
        q = t.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]
        gem(m, q + V((0, .003, 0)), .008, 'S#fff1f7')

@part('r_tutudress_skirt', 2300)                                 # leotard briefs and layered tulle
def _(m):
    P = [(.705, .074, .064, .002), (.722, .146, .102, .002), (.750, .210, .130, .001), (.778, .222, .134, 0), (.800, .216, .128, 0), (.850, .204, .122, 0), (.890, .200, .124, 0), (.930, .204, .130, 0)]
    m.grid(trunk(P, .004), 26, 8, TC, cap=(True, False))
    for k, (z, w, d, mt, n) in enumerate(((.905, .40, .38, TC, 13), (.880, .44, .42, UC, 15), (.855, .46, .44, TC, 17), (.828, .43, .41, UC, 19))):
        tulle(m, z, (.212 + .006 * k, .140 + .005 * k), (w, d), n, .018, mt, 52, 2, .050, k * .9)
    m.light = -.1; m.tube(hoop(trunk(P, .004), .99, 28, .004), .0080, TC, 5, 1, closed=True); m.light = 0

# ---------------------------------------------------------------- wizard robe
@part('r_robe_chest', 2400)
def _(m):
    F, sh = bodice(m, lambda th: 1.462, fold=.030, g=.014, nu=34, nv=12, cap=True)
    t = m.surface()
    m.strip(t, [(-.100, .3, 1.452), (-.055, .3, 1.36), (.030, .3, 1.17), (.090, .3, .93)], .040, US, .006, 4, 2, toward=(0, -1, 0))
    m.strip(t, [(.100, .3, 1.452), (.058, .3, 1.36), (.006, .3, 1.245)], .040, US, .0045, 4, 2, toward=(0, -1, 0))
    sash(m, .925, .030, .016, US, n=30, seg=7)
    q = Shell(DRESS, .050)(0, .925)
    with m.at(q.x, q.y, q.z):                                     # crescent clasp
        m.tube([(sin(a) * .030, 0, cos(a) * .030) for a in [mix(.6, TAU - .6, i / 10) for i in range(11)]], [.004, .007, .009, .010, .010, .010, .010, .010, .009, .007, .004], GOLD, 6, 2)
        gem(m, (0, .006, 0), .010, 'S#7c3aed')
    def collar(u, v, g=0.0):                                     # a tall stand-up collar behind the neck
        a = pi / 2 + mix(.95, TAU - .95, u)
        r = mix(.118, .175, v ** 1.2) + g
        return V((cos(a) * r, -.022 + sin(a) * r * .95 - .028 * v, mix(1.425, 1.640, v)))
    m.grid(collar, 22, 4, TC, closed=False)
    m.grid(lambda u, v: collar(1 - u, v, -.006), 22, 4, UC, closed=False)
    m.tube([collar(i / 22, 1, -.003) for i in range(23)], .0060, US, 5, 1)
    for x, z in ((-.13, 1.10), (.15, 1.02), (-.08, .96), (.12, 1.22)):
        p = t.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]
        if p:
            mark(m, t, star(x, z, .020, .45), US, .006, .01)

@part('r_robe_skirt', 2400)                                      # to the floor, gold band down the front and round the hem
def _(m):
    R = [(.930, .218, .140, 0), (.80, .262, .180, 0), (.60, .305, .262, -.01), (.38, .352, .345, -.02), (.18, .405, .418, -.035), (.030, .440, .462, -.05)]
    nu = 52
    f = gskirt(m, R, lambda i, j: US if j == 0 or i in (0, nu - 1) else TC, 9, lambda s: .05 * s ** 1.2, nu, 12, trail=.12, lining=.42, lin=.55, wob=.3)
    t = m.surface()
    for k in range(9):
        th = TAU * (k + .5) / 9
        p = f(th / TAU, .17, 1.012)
        a = math.atan2(p.x, p.y)
        n = V((p.x, p.y, 0)).normalized()
        with m.at(p.x, p.y, p.z, rz=-a):
            m.raw([(sin(pi * i / 5) * (.030 if i % 2 == 0 else .013), .003, cos(pi * i / 5) * (.030 if i % 2 == 0 else .013)) for i in range(10)] + [(0, .004, 0)],
                  [(10, i, (i + 1) % 10) for i in range(10)][::-1] and [(10, (i + 1) % 10, i) for i in range(10)], US)

@part('r_robe_arm', 900)                                         # wide upper sleeve
def _(m):
    R = grown(JOINT, .016) + [(-.285, .090, .096, -.014), (-.23, .093, .099, -.012), (-.13, .096, .100, -.004)] + grown(BALL, .014)
    tubeskin(m, R, TC, 18, 14, .07, cap=(True, True))

@part('r_robe_fore', 900)                                        # a bell that falls past the wrist, gold band
def _(m):
    R = [(-.322, .148, .188, -.060), (-.30, .140, .176, -.052), (-.24, .118, .148, -.036), (-.15, .094, .112, -.022), (-.06, .080, .086, -.013), (0, .078, .082, -.011), (.030, .066, .070, -.011), (.052, .040, .042, -.011), (.062, .014, .015, -.011)]
    def f(u, v, sc=1.0):
        p = limb(R, u, v, .06, 9, 1)
        a = TAU * u
        dz = -.050 * max(0, -sin(a)) ** 1.5 * (1 - v) ** 3       # longer on the back of the arm
        y0 = along(R, v)[3]
        return V((p.x * sc, y0 + (p.y - y0) * sc, p.z + dz))
    m.grid(f, 20, 12, lambda i, j: US if j == 0 else TC, cap=(False, True))
    m.light = -.45; m.grid(lambda u, v: f(1 - u, v * .30, .96), 20, 3, TC); m.light = 0
    m.tube([f(i / 20, 0) for i in range(20)], .0070, US, 5, 1, closed=True)

# ---------------------------------------------------------------- wrap dress
@part('r_wrap_chest', 2400)
def _(m):
    top = lambda th: 1.165 + .285 * sat(abs(ang(th)) / .62) ** .9 if abs(ang(th)) < pi / 2 else 1.452
    F, sh = bodice(m, top, fold=.010, g=.010, nu=44, nv=12)
    t = m.surface()
    m.light = -.06; m.tube([F(i / 44, 1, .001) for i in range(-9, 10)], .0055, TC, 5, 1); m.light = 0
    m.tube([F(i / 44, 1, .001) for i in range(9, 36)], .0070, TC, 5, 1)
    m.light = -.15
    L = lay(t, [(-.062, .2, 1.235), (-.020, .2, 1.150), (.050, .2, 1.040), (.120, .2, .950)], .006, 3)
    m.tube(L, .0055, TC, 5, 1)                                    # the edge of the panel that wraps over
    for k in range(3):
        m.tube(lay(t, [(-.20 + .03 * k, .2, 1.08 - .03 * k), (-.10, .2, 1.00 - .02 * k), (0, .2, .96)], .004, 3), .0030, TC, 4, 1)
    m.light = 0
    sash(m, .925, .016, .0105, US)
    p = Shell(DRESS, .030)(pi / 2 - .30, .925)
    bow(m, p.x, p.y, p.z, .055, .048, US, tails=.30, rz=.55)

@part('r_wrap_skirt', 2400)                                      # midi, the wrap opens over the right leg
def _(m):
    R = [(.930, .208, .133, 0), (.80, .256, .172, 0), (.62, .300, .245, 0), (.45, .332, .300, 0), (.300, .352, .330, 0)]
    hem = lambda th, s, z: z + .060 * s ** 2 * (sin(th - .4) * .5 + .5) ** 2
    f = gskirt(m, R, TC, 9, .040, 54, 9, hem=hem, lining=.45, lin=.45, wob=.3)
    def g(u, v):                                                  # the panel on top, its free edge running down the right front
        th = mix(-.30, 1.55, u)
        p = f(th / TAU % 1, v, 1.0)
        n = V((p.x, p.y, 0)).normalized()
        return p + n * (.006 + .004 * (1 - v))
    m.grid(g, 14, 9, TC, closed=False)
    m.light = -.1; m.tube([g(0, j / 9) for j in range(10)], .0050, TC, 5, 1); m.light = 0
    m.tube([f(i / 54, 0) for i in range(54)], .0050, TC, 4, 1, closed=True)

@part('r_wrap_arm', 900)                                         # flutter sleeve
def _(m):
    R = [(-.165, .112, .118, -.008), (-.13, .100, .106, -.006), (-.07, .093, .098, -.002), (-.015, .090, .094, 0), (.022, .075, .078, 0), (.044, .048, .050, 0), (.056, .016, .017, 0)]
    f = tubeskin(m, R, TC, 32, 9, .02, wave=lambda u, v: .07 * sin(TAU * u * 7) * (1 - v) ** 3)
    m.light = -.45; m.grid(lambda u, v: f(1 - u, v * .3) * 1.0 - V((0, 0, 0)), 32, 2, TC); m.light = 0

# ---------------------------------------------------------------- fringe flapper
@part('r_flapper_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_v(1.215, 1.275, 1.250, 1.200, .42), low=.835, g=.016, prof=[(.80, .234, .142, 0), (.90, .226, .137, 0), (1.02, .224, .141, .003)] + BODY[4:], nu=40, nv=11, trim=UC, tr=.0060)
    for s in (-1, 1):
        strap(m, s, UC, .0062, (.084, 1.268), (.085, 1.205), prof=BODY)
    m.tube([F(i / 40, 0, .004) for i in range(40)], .013, UC, 6, 1, closed=True)     # beaded drop waist
    t = m.surface()
    mark(m, t, [(0, 1.055), (.050, 1.130), (0, 1.195), (-.050, 1.130)], UC, .004, .02)
    mark(m, t, [(0, 1.085), (.026, 1.130), (0, 1.170), (-.026, 1.130)], 'S#f2c14e', .007, .02)
    for i in range(30):                                           # a row of fringe under the bust
        u = i / 30
        if abs(ang(TAU * u)) > 2.2:
            continue
        a = F(u, .52, .004)
        n = V((a.x, a.y, 0)).normalized()
        sd = V((-n.y, n.x, 0)) * .005
        b = a - V((0, 0, .055)) + n * .006
        c = a - V((0, 0, .105)) + n * .010
        m.raw([a - sd, a + sd, b + sd, b - sd, c + sd * .7, c - sd * .7], [(0, 1, 2, 3), (3, 2, 4, 5)], TC, True)
    m.light = -.1; m.tube([F(i / 40, .52, .006) for i in range(40)], .0040, UC, 4, 1, closed=True); m.light = 0

@part('r_flapper_skirt', 2400)                                   # straight to the knee with three rows of fringe
def _(m):
    R = [(.930, .226, .138, 0), (.80, .252, .158, 0), (.65, .262, .185, 0), (.46, .272, .206, 0)]
    f = gskirt(m, R, TC, 8, .010, 40, 8, lining=.45, lin=.5)
    for k, (s0, L, n) in enumerate(((.25, .165, 44), (.55, .165, 46), (.88, .150, 48))):
        m.tube([f(i / 40, 1 - s0, 1.03) for i in range(40)], .0062, UC, 4, 1, closed=True)
        for i in range(n):
            u = (i + .5 * (k % 2)) / n
            a = f(u, 1 - s0, 1.04)
            nrm = V((a.x, a.y, 0)).normalized()
            sd = V((-nrm.y, nrm.x, 0)) * .0055
            b = a - V((0, 0, L * .5)) + nrm * (.010 + .004 * k)
            c = a - V((0, 0, L)) + nrm * (.016 + .006 * k)
            m.raw([a - sd, a + sd, b + sd, b - sd, c + sd * .6, c - sd * .6], [(0, 1, 2, 3), (3, 2, 4, 5)], TC, True)

# ---------------------------------------------------------------- ice queen
@part('r_icegown_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(1.248, .046, .030), fold=.004, nu=44, nv=12, trim=UC, tr=.0050)
    sash(m, .925, .014, .0090, UC)
    for k in range(-10, 11):
        u = (k / 44) % 1
        p = F(u, 1, .010)
        gem(m, p + V((0, 0, .003)), .0075 if k % 2 else .0105, CRYSTAL, (p.x, p.y, .3))
    t = m.surface()
    for x, z, r in ((0, 1.10, .036), (-.10, 1.00, .020), (.11, 1.16, .018), (.09, .97, .014)):     # snowflakes
        p = t.ray_cast(V((x, 1, z)), V((0, -1, 0)))[0]
        with m.at(p.x, p.y + .003, p.z, rz=-math.atan2(p.x, .4)):
            for i in range(6):
                q = TAU * i / 6
                m.tube([(0, 0, 0), (sin(q) * r, 0, cos(q) * r)], .0022, UC, 3, 1)
            gem(m, (0, .002, 0), r * .30, CRYSTAL)

@part('r_icegown_skirt', 2400)                                   # A-line gown with a short train and crystals
def _(m):
    R = [(.930, .208, .134, 0), (.82, .272, .214, 0), (.66, .350, .318, -.01), (.46, .432, .420, -.02), (.25, .500, .505, -.04), (.030, .548, .566, -.06)]
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 14, lambda s: .040 * s ** 1.2, 64, 11, trail=.30, lining=.42, lin=.55, wob=.3)
    m.tube([f(i / 64, 0) + V((0, 0, .004)) for i in range(64)], .0060, UC, 4, 1, closed=True)
    rnd = m.rnd
    for i in range(46):
        u, s = rnd.random(), sat(rnd.random() ** .7 * .95 + .03)
        p = f(u, 1 - s, 1.012)
        gem(m, p, .006 + .006 * rnd.random(), CRYSTAL, (p.x, p.y, 0))

@part('r_icegown_arm', 900)                                      # long fitted sleeve
def _(m):
    tubeskin(m, grown(ARM, .007), TC, 16, 14, .04, cap=(True, True))
    m.tube([limb(grown(BALL, .009), i / 16, .05) for i in range(16)], .0045, UC, 4, 1, closed=True)

@part('r_icegown_fore', 900)                                     # to the wrist, a point over the back of the hand
def _(m):
    R = [(-.300, .044, .048, .010), (-.27, .047, .051, .010), (-.225, .060, .064, .006)] + grown(SLV[1:], .006)
    f = tubeskin(m, R, TC, 16, 12, .03, cap=(False, True))
    def tip(u, v, g=0.0):                                         # on the outside (+x) of the hand
        a = mix(-.75, .75, u)
        L = .060 * (1 - abs(a) / .75) ** 1.2
        z = -.300 - L * v
        k = 1 - .30 * v
        return V((cos(a) * (.045 + g) * k, .010 + sin(a) * (.049 + g) * k, z))
    m.grid(tip, 10, 3, TC, closed=False)
    m.grid(lambda u, v: tip(1 - u, v, -.003), 10, 3, TC, closed=False)
    m.tube([tip(i / 10, 1, .001) for i in range(11)], .0030, UC, 4, 1)
    m.tube([f(i / 16, 0) for i in range(16) if not (i <= 2 or i >= 14)], .0030, UC, 4, 1)
    opening(m, f, 16, TC)

@part('r_icegown_back', 2400)                                    # sheer ice cape from the shoulders, trailing
def _(m):
    cape(m, w0=.165, w1=.62, path=[(-.150, 1.40), (-.205, 1.15), (-.290, .80), (-.390, .45), (-.500, .14), (-.680, .025), (-1.00, .012)], nu=20, nv=18,
         mat=TC, lin=TC, trim=UC, n=6, deep=.030, wrap=.16)
    rnd = m.rnd
    for i in range(14):                                           # snowflakes on the cape
        y0, z0, x0 = -.24 - .40 * (i / 14), 1.15 - .95 * (i / 14), (rnd.random() - .5) * .5
        r = .022 + .018 * rnd.random()
        with m.at(x0, y0 - .02, z0, rx=-.35):
            for k in range(3):
                q = pi * k / 3
                m.raw([(sin(q) * r - cos(q) * .003, -.004, cos(q) * r + sin(q) * .003), (sin(q) * r + cos(q) * .003, -.004, cos(q) * r - sin(q) * .003),
                       (-sin(q) * r + cos(q) * .003, -.004, -cos(q) * r - sin(q) * .003), (-sin(q) * r - cos(q) * .003, -.004, -cos(q) * r + sin(q) * .003)], [(0, 1, 2, 3)], CRYSTAL, True)
    for s in (-1, 1):
        gem(m, (s * .150, .060, 1.425), .014, CRYSTAL, (s * .3, 1, .6))


def cape(m, w0, w1, path, nu=20, nv=18, mat=TC, lin=TC, trim=UC, n=6, deep=.03, wrap=.16, tr=.0075, g=.016):
    """a cape / train: path = centre line (y, z) from the shoulders down the back (and over the floor);
    the top wraps round the shoulders by wrap, the rest falls in n soft folds; outside mat, inside lin, border trim"""
    t = tree(m, BODY, g)
    P = [V((0, y, z)) for y, z in path]
    C = m.curve(P, 4)
    Lc = [0.0]
    for a, b in zip(C, C[1:]):
        Lc.append(Lc[-1] + (b - a).length)
    def centre(v):
        x = v * Lc[-1]
        i = min(len(C) - 2, max(0, bisect.bisect(Lc, x) - 1))
        k = sat((x - Lc[i]) / max(1e-9, Lc[i + 1] - Lc[i]))
        return C[i].lerp(C[i + 1], k), (C[i + 1] - C[i]).normalized()
    def f(u, v, off=0.0):
        c, d = centre(v)
        X = (u - .5) * 2
        w = mix(w0, w1, v ** .8)
        k = sat(1 - v * 3)                                       # near the shoulders: round the body
        x = X * w
        fl = sin((u * n + .25) * TAU) * deep * sat(v * 4) * (1 + v)
        y = c.y + wrap * k * X * X + fl + (.06 * X * X * (1 - k) * sat(1 - (c.z - .05) / .5) if c.z < .5 else 0)
        z = c.z
        if c.z < .09:                                            # lying on the floor: the sides curl up a little
            z = max(.010, c.z) + .025 * X ** 4 + .004 * (fl / max(deep, 1e-6))
        p = V((x, y, z))
        if v < .35:                                              # never inside the back
            q, nn = t.find_nearest(p)[:2]
            if nn.dot(p - V((0, 0, p.z))) < 0:
                nn = -nn
            if (p - q).dot(nn) < .006:
                p = q + nn * .006
        nrm = d.cross(V((1, 0, 0))).normalized()                # points away from the body
        return p - nrm * off
    m.grid(lambda u, v: f(1 - u, v), nu, nv, mat, closed=False)
    m.light = -.25; m.grid(lambda u, v: f(u, v, -.004), nu, nv, lin, closed=False); m.light = 0
    if trim:
        m.tube([f(0, j / nv) for j in range(nv + 1)], tr, trim, 5, 1)
        m.tube([f(1, j / nv) for j in range(nv + 1)], tr, trim, 5, 1)
        m.tube([f(i / nu, 1) for i in range(nu + 1)], tr, trim, 5, 1)
    return f

# ---------------------------------------------------------------- jumpsuit
@part('r_jumpsuit_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_v(1.180, 1.430, 1.452, 1.455, .40), low=.775, g=.010, prof=BODY, fold=.02, nu=40, nv=12, cap=False)
    t = m.surface()
    m.raw([F(i / 40, 1, -.002) for i in range(40)][::-1], [tuple(range(40))], TC)
    for s in (-1, 1):                                             # big pointed seventies collar
        L = [F(.5 + s * k / 40, 1, .004) for k in range(10, 21)] if False else None
        P = [(s * .016, .150, 1.186), (s * .070, .118, 1.335), (s * .105, .072, 1.432), (s * .060, -.040, 1.468), (s * .0, -.088, 1.472)]
        Q = lay(t, P, .004, 3)
        out = [lay(t, [(s * .060, .165, 1.240), (s * .190, .120, 1.300), (s * .205, .060, 1.400), (s * .135, -.030, 1.475), (s * .0, -.105, 1.488)], .010, 3)]
        O = out[0]
        n = min(len(Q), len(O))
        V0 = Q[:n] + O[:n]
        Fc = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
        m.raw(V0, Fc if s > 0 else [f[::-1] for f in Fc], UC, True)
        m.tube(O[:n], .0040, UC, 4, 1)
    for z in (.88, 1.00, 1.12):
        p = t.ray_cast(V((.0, 1, z)), V((0, -1, 0)))[0]
        m.lathe_y(p.x, p.y + .001, p.z, [(.0080, 0), (.0085, .003), (.0060, .005), (.0001, .0045)], 'S#ffffff', 8)
    belt(m, tree(m, BODY, .012), [(x, y, .815) for x, y in ((.0, .2), (.15, .16), (.25, 0), (.15, -.16), (0, -.18), (-.15, -.16), (-.25, 0), (-.15, .16), (-.001, .2))], .042, UC, .003, .006, 4)
    p = t.ray_cast(V((0, 1, .815)), V((0, -1, 0)))[0]
    with m.at(p.x, p.y + .016, p.z):
        m.torus(0, 0, 0, .026, .0060, 'C#e8ecf2', 16, 5, axis='y'); m.box(0, 0, -.004, .006, .006, .008, 'C#e8ecf2')

@part('r_jumpsuit_hips', 700)
def _(m):
    P = [(.705, .070, .060, .002), (.722, .140, .096, .002), (.750, .204, .124, .001), (.778, .216, .128, 0), (.800, .208, .122, 0), (.850, .196, .114, 0), (.885, .176, .102, 0)]
    m.grid(trunk(P, .007, fold=.018), 26, 8, TC, cap=(True, True))

@part('r_jumpsuit_thigh', 900)                                   # wide leg
def _(m):
    R = [(-.480, .032, .034, .012), (-.462, .072, .076, .012), (-.425, .100, .106, .013), (-.385, .108, .114, .012), (-.30, .110, .116, .009), (-.20, .112, .118, .005), (-.10, .114, .120, .001), (-.02, .106, .108, 0), (.040, .078, .078, 0), (.072, .038, .040, 0)]
    m.grid(lambda u, v: limb(R, u, v, .045, 2, .88), 16, 15, lambda i, j: UC if i in (0, 15) and 2 < j < 15 else TC, cap=(True, True))

@part('r_jumpsuit_shin', 900)                                    # bell bottom, ends just over the shoe
def _(m):
    R = [(-.382, .158, .168, .022), (-.36, .154, .164, .020), (-.30, .138, .146, .014), (-.22, .118, .124, .008), (-.14, .106, .112, .004), (-.06, .104, .110, .006), (0, .106, .112, .012), (.045, .088, .094, .012), (.075, .058, .062, .012), (.090, .020, .022, .012)]
    f = lambda u, v: limb(R, u, v, .045, 3, .9)
    m.grid(f, 18, 14, lambda i, j: UC if i in (0, 17) and j > 0 else TC, cap=(False, True))
    m.light = -.08; m.tube([f(i / 18, 0) for i in range(18)], .0075, TC, 5, 1, closed=True); m.light = 0
    opening(m, f, 18, TC, -.55, .008)

@part('r_jumpsuit_arm', 900)
def _(m):
    tubeskin(m, grown(ARM, .008), TC, 16, 14, .06, cap=(True, True))
    m.tube([limb(grown(BALL, .010), i / 16, .05) for i in range(16)], .0045, UC, 4, 1, closed=True)

@part('r_jumpsuit_fore', 900)                                    # flared cuff
def _(m):
    R = [(-.300, .082, .088, .012), (-.27, .072, .078, .010), (-.21, .060, .065, .006)] + grown(SLV[1:], .007)
    f = tubeskin(m, R, TC, 18, 12, .05, cap=(False, True))
    m.tube([f(i / 18, 0) for i in range(18)], .0060, UC, 5, 1, closed=True)
    opening(m, f, 18, TC)

# ---------------------------------------------------------------- pinafore
@part('r_pinafore_chest', 2400)
def _(m):
    F, sh = bodice(m, lambda th: 1.462, g=.004, mat=UC, fold=.010, nu=30, nv=11, cap=True)      # the blouse
    t = m.surface()
    def bib(u, v, g=.014):                                       # T bib in front
        th = mix(-.62, .62, u)
        z = mix(.86, 1.245, v)
        return Shell(DRESS, g)(th, z)
    m.grid(lambda u, v: bib(1 - u, v), 12, 8, TC, closed=False)
    m.tube([bib(i / 12, 1, .015) for i in range(13)], .0055, TC, 5, 1)
    sh2 = Shell(DRESS, .016)
    m.grid(lambda u, v: sh2(TAU * u, mix(.86, .955, v)), 36, 2, TC)
    m.tube([sh2(TAU * i / 36, .955) for i in range(36)], .0050, TC, 5, 1, closed=True)
    t2 = m.surface()
    for s in (-1, 1):                                            # straps over the shoulders, crossing at the back
        P = [bib(.5 + s * .45, 1, .014), (s * .110, .06, 1.42), (s * .120, -.05, 1.44), (s * .060, -.15, 1.25), (-s * .060, -.15, 1.05), (-s * .085, -.15, .955)]
        belt(m, tree(m, DRESS, .012), [V(p) for p in P], .030, TC, .003, .005, 4)
        p = bib(.5 + s * .40, .93, .022)
        m.lathe_y(p.x, p.y, p.z, [(.0110, 0), (.0115, .003), (.0085, .006), (.0001, .0055)], 'S#f8f5ec', 10)
    for s in (-1, 1):                                            # round peter pan collar
        m.skin([[(s * x, y, z) for x, y, z in r] for r in ([(.006, .104, 1.428), (.060, .086, 1.452), (.108, .020, 1.466)], [(.010, .132, 1.402), (.086, .118, 1.414), (.150, .030, 1.438)], [(.020, .154, 1.360), (.090, .146, 1.364), (.165, .060, 1.398)], [(.016, .146, 1.364), (.086, .138, 1.368), (.156, .054, 1.400)])], UC, 1)
    p = t.ray_cast(V((0, 1, 1.0)), V((0, -1, 0)))[0]
    m.light = -.08; mark(m, m.surface(), [(-.050, 1.03), (.050, 1.03), (.046, 1.12), (-.046, 1.12)], TC, .019, .03); m.light = 0      # pocket

@part('r_pinafore_skirt', 1800)                                  # pleated, to the knee
def _(m):
    R = [(.930, .210, .136, 0), (.84, .246, .182, 0), (.70, .292, .248, 0), (.56, .322, .292, 0), (.45, .338, .312, 0)]
    gskirt(m, R, TC, 16, .050, 32, 8, kind='pleat', lining=.45, lin=.4, e=.95)

# ---------------------------------------------------------------- bubble
@part('r_bubble_chest', 2200)
def _(m):
    F, sh = bodice(m, neck_straight(1.280, 1.250), fold=.004, nu=40, nv=13, ruche=.012, g=.010)
    m.light = -.05; m.tube([F(i / 40, 1, .002) for i in range(40)], .0090, TC, 6, 1, closed=True); m.light = 0
    sash(m, .925, .016, .0105, US)
    p = Shell(DRESS, .030)(-.55, .935)
    bow(m, p.x, p.y, p.z, .075, .060, US, rz=-.35, tails=.12)

@part('r_bubble_skirt', 2000)                                    # puffed balloon, the hem tucked under
def _(m):
    R = [(.930, .206, .131, 0), (.86, .280, .218, 0), (.76, .350, .318, 0), (.66, .370, .345, 0), (.590, .345, .322, 0), (.555, .300, .272, 0), (.565, .262, .230, 0), (.600, .245, .208, 0)]
    f = gskirt(m, R, TC, 14, lambda s: .055 * sin(pi * min(1, s * 1.15)) ** .8, 56, 14, lining=0, wob=.3)
    m.light = -.5; m.grid(lambda u, v: f(1 - u, mix(0, .12, v), .96), 56, 2, TC); m.light = 0
    m.light = -.05; m.tube([f(i / 56, 1 - .72) for i in range(56)], .0040, UC, 4, 1, closed=True); m.light = 0

# ---------------------------------------------------------------- tiered ruffles
@part('r_tiered_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(1.250, .040, .026), fold=.005, nu=44, nv=11)
    def fl(u, v, g=0.0):                                         # a ruffle along the neckline, falling outwards
        p = F(u, 1, .004 + g)
        n = V((p.x, p.y, 0)).normalized()
        k = 1 - v
        return p + n * (.030 * k + .010 * k * sin(TAU * u * 22)) - V((0, 0, .048 * k))
    m.grid(lambda u, v: fl(u, v), 88, 2, lambda i, j: UC if j == 0 else TC)
    m.light = -.3; m.grid(lambda u, v: fl(1 - u, v, -.003), 88, 2, TC); m.light = 0
    sash(m, .925, .016, .0105, US)
    p = Shell(DRESS, .030)(pi, .925)
    bow(m, p.x, p.y, p.z, .070, .055, US, tails=.28, rz=pi)

@part('r_tiered_skirt', 2400)                                    # four ruffle tiers, each edged in U
def _(m):
    T = [(.930, .700, .206, .131, .300, .262, 13), (.725, .505, .282, .246, .370, .350, 17), (.530, .285, .350, .332, .450, .450, 21), (.310, .030, .430, .430, .560, .575, 25)]
    for k, (z0, z1, w0, d0, w1, d1, n) in enumerate(T):
        R = [(z0, w0, d0, 0), (mix(z0, z1, .5), mix(w0, w1, .45), mix(d0, d1, .45), -.01 * k), (z1, w1, d1, -.02 * k)]
        nu = 56
        f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, n, lambda s: .060 * s ** 1.5, nu, 4, ph=k * .7, lining=.45 if k == 3 else 0, lin=.5, trail=.06 * (k == 3))

# ---------------------------------------------------------------- high-low
@part('r_highlow_chest', 2400)
def _(m):
    def top(th):
        t = abs(ang(th))
        return 1.415 - .195 * sat((t - .28) / .70) ** .8 if t < 1.6 else mix(1.22, .985, sat((t - 1.6) / 1.0))
    F, sh = bodice(m, top, fold=.004, nu=44, nv=12, trim=TC, tr=.0045)
    t = m.surface()
    m.tube([(cos(a) * .112, -.018 + sin(a) * .098, 1.455 + .010 * sin(a)) for a in (TAU * i / 22 for i in range(22))], .0100, US, 6, 1, closed=True)     # halter ring
    sash(m, .925, .016, .0120, US)
    q = Shell(DRESS, .032)(0, .925)
    with m.at(q.x, q.y, q.z):
        m.torus(0, 0, 0, .020, .0060, GOLD, 14, 5, axis='y'); gem(m, (0, .004, 0), .010, 'S#2b4cdb')

@part('r_highlow_skirt', 2400)                                   # short in front, a floor-length train behind
def _(m):
    R = [(.930, .208, .133, 0), (.82, .290, .238, 0), (.64, .372, .352, -.01), (.42, .430, .440, -.03), (.20, .470, .500, -.05), (.030, .500, .540, -.07)]
    def hem(th, s, z):
        lo = .030 + .450 * ((1 + cos(th)) / 2) ** 1.7           # .48 in front, .03 behind
        return .930 + (lo - .930) * s
    f = gskirt(m, R, lambda i, j: UC if j == 0 else TC, 11, lambda s: .055 * s ** 1.2, 66, 11, hem=hem, trail=.22, lining=.40, lin=.20, wob=.35)
    m.tube([f(i / 66, 0) + V((0, 0, .003)) for i in range(66)], .0050, UC, 4, 1, closed=True)

# ---------------------------------------------------------------- sequin column
@part('r_column_chest', 2400)                                    # one shoulder
def _(m):
    def top(th):
        a = ang(th)
        r = sat(-sin(a)) ** 1.3                                   # the figure's right side goes over the shoulder
        return mix(1.235 - .02 * (1 - cos(a)) * .5, 1.448, r)
    F, sh = bodice(m, top, fold=.003, nu=44, nv=13)
    m.tube([F(i / 44, 1, .001) for i in range(44)], .0060, UC, 5, 1, closed=True)
    sash(m, .925, .012, .0090, TC)
    p = F(.75, 1, .010)
    with m.at(p.x - .02, p.y + .05, p.z - .03, rz=-.6):        # a sparkling brooch on the shoulder
        m.tube([(cos(TAU * i / 12) * .022, 0, sin(TAU * i / 12) * .022) for i in range(12)], .0050, GOLD, 5, 1, closed=True)
        gem(m, (0, .004, 0), .016, 'S#ffffff')
        for i in range(6):
            gem(m, (cos(TAU * i / 6) * .032, .0, sin(TAU * i / 6) * .032), .0075, 'S#ffffff')

@part('r_column_skirt', 2400)                                    # straight to the floor, a slit on the right
def _(m):
    R = [(.930, .208, .133, 0), (.80, .252, .160, 0), (.60, .256, .178, 0), (.40, .270, .222, 0), (.20, .296, .272, -.01), (.030, .322, .318, -.02)]
    nu, nv = 48, 12
    slit = lambda i, j: None if j < 6 and i in (41, 42) else TC     # front right, from the floor to the knee
    f = gskirt(m, R, slit, 8, .018, nu, nv, lining=.42, lin=.5, wob=.3, trail=.06)
    for i in (41, 43):
        m.tube([f(i / nu, j / nv, 1.0) for j in range(7)], .0040, UC, 4, 1)
    m.tube([f(i / nu, 0) + V((0, 0, .003)) for i in range(nu)], .0045, UC, 4, 1, closed=True)

# ---------------------------------------------------------------- puff-sleeve prom
@part('r_prom_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_sweet(1.252, .044, .028), fold=.005, nu=44, nv=12, trim=UC, tr=.0050)
    sash(m, .925, .016, .0120, US)
    p = Shell(DRESS, .030)(pi, .925)
    bow(m, p.x, p.y, p.z, .095, .075, US, tails=.42, rz=pi)
    t = m.surface()
    for k in range(5):                                            # lacing at the back
        z = .97 + k * .05
        a, b = t.ray_cast(V((.020, -1, z)), V((0, 1, 0)))[0], t.ray_cast(V((-.020, -1, z + .025)), V((0, 1, 0)))[0]
        if a and b:
            m.tube([a - V((0, .003, 0)), b - V((0, .003, 0))], .0025, UC, 3, 1)

@part('r_prom_skirt', 2400)                                      # full A-line to the floor with a petticoat peeking out
def _(m):
    R = [(.930, .206, .131, 0), (.84, .300, .262, 0), (.68, .400, .385, -.005), (.46, .480, .478, -.015), (.24, .530, .540, -.03), (.060, .558, .572, -.04)]
    f = gskirt(m, R, TC, 15, lambda s: .045 * s ** 1.1, 60, 10, lining=.42, lin=.55, wob=.3, trail=.06)
    R2 = [(.140, .545, .555, -.035), (.090, .575, .585, -.04), (.025, .590, .602, -.045)]
    g = gskirt(m, R2, UC, 26, lambda s: .040 * s, 78, 2, lining=0, ph=.3)
    m.light = -.4; m.grid(lambda u, v: g(1 - u, v * .5, .975), 78, 1, UC); m.light = 0

@part('r_prom_arm', 900)                                         # big puffed sleeve, ribbon at the hem
def _(m):
    R = [(-.205, .066, .070, 0), (-.17, .102, .106, 0), (-.11, .124, .128, 0), (-.04, .128, .132, 0), (.025, .112, .116, 0), (.068, .074, .078, 0), (.090, .022, .024, 0)]
    f = tubeskin(m, R, TC, 32, 10, .02, cap=(False, True), wave=lambda u, v: .060 * sin(TAU * u * 10) * sin(pi * min(1, v * 1.25)))
    m.tube([f(i / 32, 0) for i in range(0, 32, 2)], .0105, US, 6, 1, closed=True)
    opening(m, f, 32, TC)

# ---------------------------------------------------------------- sailor dress
@part('r_sailordress_chest', 2400)
def _(m):
    F, sh = bodice(m, neck_v(1.235, 1.455, 1.462, 1.462, .62), g=.006, fold=.010, nu=40, nv=12, cap=False)
    t = m.surface()
    m.raw([F(i / 40, 1, -.002) for i in range(40)][::-1], [tuple(range(40))], TC)
    tc = tree(m, DRESS, .016)
    def flap(u, v):                                              # the square collar: lapels in front, a flap down the back
        a = mix(-1, 1, u)
        x = a * mix(.125, .190, v ** .7)
        P = []
        return None
    for s in (-1, 1):                                            # lapels along the V
        A = lay(tc, [(s * .010, .2, 1.240), (s * .060, .2, 1.340), (s * .095, .2, 1.420), (s * .118, .0, 1.470), (s * .125, -.1, 1.440)], .002, 2)
        B = lay(tc, [(s * .045, .2, 1.235), (s * .120, .2, 1.320), (s * .175, .2, 1.395), (s * .205, .0, 1.420), (s * .205, -.1, 1.360)], .006, 2)
        n = min(len(A), len(B))
        Fc = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
        m.raw(A[:n] + B[:n], Fc if s < 0 else [f[::-1] for f in Fc], UC, True)
        m.tube(B[:n], .0030, TC, 3, 1)
    back = [[V((x, y, z)) for x in (-.205, -.100, 0, .100, .205)] for y, z in ((-.10, 1.36),)]
    Fb = []
    rows = []
    for j, z in enumerate((1.445, 1.40, 1.33, 1.26, 1.205)):
        r = []
        for x in (-.205, -.10, 0, .10, .205):
            q = tc.ray_cast(V((x, -1, z)), V((0, 1, 0)))[0] if j else tc.ray_cast(V((x * .62, -1, z)), V((0, 1, 0)))[0]
            r.append(q - V((0, .006, 0)) if q else V((x, -.15, z)))
        rows.append(r)
    Vb = [p for r in rows for p in r]
    Fb = [(j * 5 + i, j * 5 + i + 1, (j + 1) * 5 + i + 1, (j + 1) * 5 + i) for j in range(4) for i in range(4)]
    m.raw(Vb, [f[::-1] for f in Fb], UC, True)
    edge = [rows[0][0]] + [r[0] for r in rows[1:]] + rows[-1][1:] + [r[4] for r in rows[-2:0:-1]] + [rows[0][4]]
    m.tube([p - V((0, .002, 0)) for p in [r[0] for r in rows] + rows[-1][1:] + [r[4] for r in rows[::-1][1:]]], .0028, TC, 3, 1)
    with m.at(0, 0, 0):                                          # red neckerchief knot and tails
        p = t.ray_cast(V((0, 1, 1.240)), V((0, -1, 0)))[0]
        m.ball(p.x, p.y + .012, p.z, .018, 'S#d61f3c', 1, 1.2, .8, 1)
        for s in (-1, 1):
            m.tube([p + V((s * .006, .014, -.010)), p + V((s * .026, .018, -.060)), p + V((s * .036, .014, -.105))], [.010, .014, .016], 'S#d61f3c', 5, 2)
    sash(m, .925, .012, .0090, TC)

@part('r_sailordress_skirt', 1800)                               # pleated, navy stripes above the hem
def _(m):
    R = [(.930, .210, .136, 0), (.84, .248, .184, 0), (.70, .292, .248, 0), (.56, .322, .292, 0), (.44, .338, .312, 0)]
    gskirt(m, R, lambda i, j: UC if j in (1, 3) else TC, 15, .048, 30, 9, kind='pleat', lining=.45, lin=.4, e=.95)

@part('r_sailordress_arm', 900)                                  # short sleeve with two stripes
def _(m):
    R = [(-.235, .084, .088, -.005), (-.19, .084, .089, -.003), (-.12, .086, .091, 0)] + grown(BALL, .007)
    f = tubeskin(m, R, lambda i, j: UC if j in (1, 3) else TC, 16, 10, .03, cap=(False, True))
    m.light = -.10; m.tube([f(i / 16, 0) for i in range(16)], .0060, UC, 5, 1, closed=True); m.light = 0
    opening(m, f, 16, TC)


# ====================================================================== back pieces
def mirror2(m, build):
    """the right wing (+x) and its mirror image"""
    for s in (1, -1):
        build(s)

def fanwing(m, s, root, outline, mat, rim, rim_r=.006, veins=(), vein=None, vein_r=.0035, rings=(.34, .68, 1.0), yaw=-.36, tilt=.0, cup=.05):
    """a flat wing: outline (x out, z up) seen from behind, fanned out from the root; both sides; rim tube round it, veins to the given outline points"""
    rx, ry, rz = root
    def P(x, z):
        x2 = x * cos(yaw) - 0
        return V((s * (rx + x * cos(yaw)), ry + x * sin(yaw) - cup * (x * x + .3 * z * z) + tilt * z, rz + z))
    O = outline
    vs, fs = [P(0, 0)], []
    for t in rings:
        vs += [P(x * t, z * t) for x, z in O]
    n = len(O)
    for i in range(n - 1):
        fs.append((0, 1 + i, 2 + i))
        for k in range(len(rings) - 1):
            a, b = 1 + k * n, 1 + (k + 1) * n
            fs.append((a + i, b + i, b + i + 1, a + i + 1))
    if s < 0:
        fs = [f[::-1] for f in fs]
    m.raw(vs, fs, mat, True)
    if rim:
        m.tube([P(0, 0)] + [P(x, z) for x, z in O] + [P(0, 0)], rim_r, rim, 5, 1)
    for k in veins:
        x, z = O[k]
        m.tube([P(x * .02, z * .02), P(x * .5 + .01 * z, z * .5), P(x * .96, z * .96)], [vein_r * 1.4, vein_r, vein_r * .5], vein or rim, 4, 2)
    return P


@part('r_angel_back', 2400)                                      # layered white feathers, golden leading edge
def _(m):
    for s in (1, -1):
        with m.at(s * .065, -.180, 1.300, rz=s * -.42, ry=s * .10, sx=s):
            E = [(0, 0, 0), (.120, -.020, .150), (.290, -.040, .255), (.460, -.050, .240), (.600, -.040, .130)]
            m.tube(E, [.024, .026, .022, .016, .006], US, 7, 3)
            for n, a, b, L0, L1, w, y, mt in ((13, .06, 1.0, .380, .520, .085, .006, TC), (11, .05, .97, .240, .320, .074, -.006, TC), (9, .04, .93, .130, .180, .060, -.016, TC), (7, .10, .85, .070, .095, .046, -.024, US)):
                for i in range(n):
                    k = i / (n - 1)
                    r = along(E, mix(a, b, k))
                    q = mix(-1.50, .05, k ** 1.25)
                    m.light = .05 * (i % 2) - .04 * (y < 0)
                    feather(m, (r[0], r[1] + y, r[2]), (cos(q), 0, sin(q)), (0, -1, 0), mix(L0, L1, k ** .8), w, mt, .10, False)
            m.light = 0
    m.ball(0, -.165, 1.30, .040, US, 1, 1.5, .5, 1.1)

@part('r_butterfly_back', 2400)                                  # sheer T, black U veins and edges
def _(m):
    def r(q):                                                     # forewing lobe up, hindwing lobe down
        return .045 + .52 * exp(-((q - .52) / .48) ** 2) + .34 * exp(-((q + .78) / .42) ** 2)
    Q = [mix(1.62, -1.62, i / 33) for i in range(34)]
    O = [(cos(q) * r(q) * (1.06 if q > 0 else .95), sin(q) * r(q)) for q in Q]
    for s in (1, -1):
        fanwing(m, s, (.045, -.185, 1.250), O, TC, UC, .0060, (3, 7, 11, 14, 19, 23, 27, 30), UC, .0032, (.30, .62, 1.0), -.40, cup=.06)
        P = lambda x, z: V((s * (.045 + x * cos(-.40)), -.185 + x * sin(-.40) - .06 * (x * x + .3 * z * z) - .004, 1.25 + z))
        for x, z, rr in ((.40, .40, .040), (.30, .22, .026), (.26, -.32, .030)):            # eye spots
            c = P(x, z)
            m.raw([c] + [P(x + cos(TAU * i / 8) * rr, z + sin(TAU * i / 8) * rr) for i in range(8)], [(0, 1 + (i + 1) % 8, 1 + i) if s > 0 else (0, 1 + i, 1 + (i + 1) % 8) for i in range(8)], UC, True)
    m.tube([(0, -.190, 1.36), (0, -.205, 1.27), (0, -.195, 1.16)], [.020, .024, .016], UC, 7, 3)

@part('r_batwings_back', 2400)                                   # finger ribs in U, scalloped membranes in T
def _(m):
    W = (.24, .30)
    tips = [(.70, .36), (.74, .06), (.58, -.24), (.34, -.40), (.10, -.36)]
    O = [W]
    for a, b in zip([(.62, .44)] + tips, tips):
        pass
    O = [(.06, .16), (.14, .26), W, (.46, .38), tips[0]]
    for a, b in zip(tips, tips[1:]):
        for k in range(1, 6):
            t = k / 6
            mx, mz = mix(a[0], b[0], t), mix(a[1], b[1], t)
            d = sqrt(mx * mx + mz * mz)
            sag = .26 * sin(pi * t) * d * .5
            O.append((mx - mx / d * sag, mz - mz / d * sag))
        O.append(b)
    O.append((.05, -.24))
    for s in (1, -1):
        P = fanwing(m, s, (.050, -.180, 1.300), O, TC, None, yaw=-.38, cup=.07)
        m.tube([P(0, 0), P(.12, .20), P(*W)], [.020, .017, .014], UC, 7, 3)
        for x, z in tips:
            m.tube([P(*W), P(mix(W[0], x, .5), mix(W[1], z, .5) + .02), P(x, z)], [.012, .008, .0035], UC, 6, 3)
        m.tube([P(x, z) for x, z in O[4:]], .0035, UC, 4, 1)
        c = P(*W)
        m.cone(c.x, c.y, c.z + .005, .014, .055, 'S#e9e2cf', 6)

@part('r_fairywings_back', 2400)                                 # two slender sheer lobes each side, sparkling
def _(m):
    def r(q):
        return .030 + .62 * exp(-((q - .62) / .30) ** 2) + .42 * exp(-((q + .55) / .26) ** 2)
    Q = [mix(1.45, -1.25, i / 33) for i in range(34)]
    O = [(cos(q) * r(q), sin(q) * r(q)) for q in Q]
    for s in (1, -1):
        P = fanwing(m, s, (.040, -.180, 1.270), O, TC, UC, .0045, (5, 8, 10, 22, 24), UC, .0026, (.30, .65, 1.0), -.30, cup=.04)
        for k, (x, z) in enumerate(((.34, .48), (.22, .30), (.42, .34), (.20, -.20), (.30, -.30))):
            c = P(x, z)
            gem(m, c - V((0, .004, 0)), .010 if k % 2 else .014, 'S#ffffff', (0, -1, 0))
    m.ball(0, -.185, 1.28, .026, 'S#e9d5ff', 1, 1, .6, 1.3)
    for z in (1.33, 1.23):
        gem(m, (0, -.205, z), .014, 'S#f0abfc', (0, -1, 0))

@part('r_dragonwings_back', 2400)                                # big ribbed wings, scaly membranes, claws
def _(m):
    W = (.30, .36)
    tips = [(.92, .44), (.94, .04), (.74, -.34), (.44, -.56), (.14, -.48)]
    O = [(.08, .19), (.18, .31), W, (.56, .50), tips[0]]
    for a, b in zip(tips, tips[1:]):
        for k in range(1, 6):
            t = k / 6
            mx, mz = mix(a[0], b[0], t), mix(a[1], b[1], t)
            d = sqrt(mx * mx + mz * mz)
            sag = .22 * sin(pi * t) * d * .5
            O.append((mx - mx / d * sag, mz - mz / d * sag))
        O.append(b)
    O.append((.06, -.28))
    for s in (1, -1):
        P = fanwing(m, s, (.055, -.185, 1.300), O, TC, None, yaw=-.40, cup=.06, rings=(.25, .5, .75, 1.0))
        m.tube([P(0, 0), P(.14, .22), P(*W)], [.030, .024, .020], UC, 8, 3)
        for x, z in tips:
            m.tube([P(*W), P(mix(W[0], x, .5), mix(W[1], z, .5) + .03), P(x, z)], [.016, .011, .004], UC, 6, 3)
        m.tube([P(x, z) for x, z in O[4:]], .0040, UC, 4, 1)
        c = P(*W)
        m.cone(c.x, c.y, c.z + .010, .020, .080, 'S#efe6cf', 7)
        for x, z in tips[:3]:
            c = P(x, z)
            m.ball(c.x, c.y, c.z, .009, 'S#efe6cf', 0)

@part('r_bigbow_back', 2400)                                     # a giant satin bow between the shoulder blades
def _(m):
    bow(m, 0, -.200, 1.200, .330, .300, TC, UC, .55, rz=pi)
    m.light = -.2; m.tube([Shell(BODY, .012)(TAU * i / 28, 1.20) for i in range(28) if abs(ang(TAU * i / 28)) > 2.3], .0060, TC, 5, 1); m.light = 0

@part('r_guitarback_back', 2400)                                 # electric guitar on the back, strap across the chest
def _(m):
    keys = [(-.200, .000), (-.186, .110), (-.140, .172), (-.060, .190), (.030, .172), (.090, .128), (.140, .124), (.190, .142), (.236, .128), (.262, .080), (.270, .000)]
    def w(z):
        for (z0, a), (z1, b) in zip(keys, keys[1:]):
            if z0 <= z <= z1:
                k = (z - z0) / (z1 - z0)
                return mix(a, b, (1 - cos(pi * k)) / 2)
        return 0.0
    Z = [mix(-.200, .270, (1 - cos(pi * i / 18)) / 2) for i in range(19)]
    outline = [(w(z), z) for z in Z] + [(-w(z), z) for z in Z[::-1][1:-1]]
    with m.at(.10, -.215, .985, ry=-.47):                       # the guitar's front looks backwards (-y)
        with m.at(0, 0, 0, rz=pi):
            m.prism(outline, .046, 'TS', bevel=.008)
            m.prism([(x * .985, z) for x, z in outline], .050, 'TS') if False else None
            m.light = -.0
            m.prism([(-.030, .20), (.100, .175), (.120, .06), (.08, -.10), (.0, -.13), (-.06, -.02), (-.05, .12)], .004, 'U~plain', y=.025)        # pick guard
            for z in (.03, .13):
                m.box(0, .029, z - .016, .085, .010, .032, 'C#e3e7ee', .003)
            m.box(0, .029, -.085, .090, .012, .024, 'C#e3e7ee', .003)
            for k, (x, z) in enumerate(((.10, -.08), (.13, -.04), (.115, -.12))):
                m.cyl(x, .032, z, .013, .016, 'C#e3e7ee', 10, axis='y')
            m.box(0, .016, .210, .058, .026, .52, 'S#8a5a2b')           # neck and the fretboard
            m.box(0, .031, .210, .052, .006, .52, 'S#2a1a10')
            for i in range(10):
                m.box(0, .035, .25 + i * .045, .052, .002, .003, 'C#d7dbe3')
            m.prism([(-.040, .730), (.042, .730), (.060, .900), (.010, .930), (-.050, .905)], .022, 'TS', y=.012)       # head stock
            for i in range(3):
                for sd in (-1, 1):
                    m.cyl(sd * .056, .010, .770 + i * .045, .008, .030, 'C#e3e7ee', 6, axis='x')
            for i in range(6):
                x = (i - 2.5) * .0075
                m.tube([(x, .040, -.085), (x * 1.1, .040, .73)], .0010, 'C#e3e7ee', 3, 1, soft=False)
    t = body_tree(m)
    P = [(-.110, -.150, 1.470), (-.160, .060, 1.460), (-.110, .175, 1.300), (.040, .190, 1.120), (.200, .140, .930), (.250, .0, .860), (.200, -.140, .820)]
    belt(m, t, [V(p) for p in P], .046, 'U~cloth', .004, .006, 5, .35)

@part('r_shellcape_back', 2400)                                  # a scallop shell hanging from the nape, pearl trim
def _(m):
    n = 11
    def f(u, v, g=0.0):
        a = mix(-pi + .78, -.78, u)
        rib = abs(sin(u * n * pi))
        R = .90 * (1 + .035 * rib) * (1 - .12 * cos(a + pi / 2) ** 2)
        r = mix(.05, R, v)
        y = -.185 - .10 * r - .030 * rib * sat(v * 2) - .06 * (cos(a) * r) ** 2 * 2 + g
        x, z = cos(a) * r, 1.40 + sin(a) * r * .92
        if abs(x) < .24 and z > .9:                               # keep clear of the back
            y = min(y, -.195 - .10 * r)
        return V((x, y, z))
    m.grid(f, 66, 9, TC, closed=False)
    m.grid(lambda u, v: f(1 - u, v, .005), 66, 9, UC, closed=False)
    m.tube([f(i / 66, 1, .002) for i in range(67)], .0080, UC, 5, 1)
    for i in range(n + 1):                                        # pearls at the scallop points
        p = f(i / n, 1, .002)
        m.ball(p.x, p.y, p.z - .004, .013, PEARL, 1)
    for s in (-1, 1):                                             # hinge ears and the clasp shells in front
        m.ball(s * .045, -.185, 1.405, .030, TC, 1, 1, .5, .8)
        with m.at(s * .135, .085, 1.430, rz=-s * .45, rx=-.4):
            for i in range(5):
                q = -1.0 + .5 * i
                m.tube([(0, 0, -.014), (sin(q) * .024, .004, -.014 + cos(q) * .026)], [.0045, .0075], TC, 5, 2)
    t = body_tree(m)
    m.tube(lay(t, [(-.135, .085, 1.430), (-.07, .145, 1.360), (0, .160, 1.335), (.07, .145, 1.360), (.135, .085, 1.430)], .008, 3), .0065, PEARL, 6, 1)
    m.tube(lay(t, [(-.135, .085, 1.430), (-.120, -.05, 1.455), (-.045, -.17, 1.405)], .008, 2), .0055, PEARL, 6, 1)
    m.tube(lay(t, [(.135, .085, 1.430), (.120, -.05, 1.455), (.045, -.17, 1.405)], .008, 2), .0055, PEARL, 6, 1)

@part('r_quiver_back', 2400)                                     # leather quiver, arrows with red fletching, strap across the chest
def _(m):
    a, b = V((-.110, -.230, .930)), V((.150, -.250, 1.500))
    d = (b - a).normalized()
    ry = math.atan2(d.x, d.z)
    with m.at(a.x, a.y, a.z, ry=ry, rx=-math.asin(d.y)):
        L = (b - a).length
        m.lathe([(.0001, -.004), (.040, .0), (.054, .040), (.060, .25), (.064, L - .02), (.066, L)], 'T~cloth', 16)
        m.light = -.5; m.cyl(0, 0, L - .040, .058, .040, 'T~cloth', 16); m.light = 0
        for z in (.08, L - .020):
            m.torus(0, 0, z, .060 + .004 * (z > .1) + .002, .0060, 'U~cloth', 16, 5)
        m.torus(0, 0, L, .066, .0045, GOLD, 18, 5)
        m.box(0, -.068, .25, .044, .010, .16, 'T~cloth', .004)
        m.light = -.12; m.box(0, -.072, .255, .030, .006, .12, 'U~cloth', .002); m.light = 0
        for i, (x, y, l) in enumerate(((.018, .012, .24), (-.020, .016, .27), (.004, -.022, .25), (-.026, -.016, .22), (.028, -.014, .28))):
            base = V((x, y, L - .05))
            tip = V((x * 1.6, y * 1.6, L + l))
            m.cyl(x, y, L - .06, .0050, l + .06, 'S#c9a06a', 6)
            for k in range(3):
                q = TAU * k / 3 + i
                o = V((cos(q), sin(q), 0)) * .022
                m.raw([V((x, y, L + l - .095)), V((x, y, L + l - .010)), V((x, y, L + l)) + o * .9, V((x, y, L + l - .085)) + o], [(0, 1, 2, 3)], UC, True)
            m.cyl(x, y, L + l - .002, .0062, .012, 'S#141417', 6)
    t = body_tree(m)
    P = [(.130, -.160, 1.440), (.150, .040, 1.470), (.110, .175, 1.300), (-.040, .190, 1.120), (-.200, .140, .935), (-.250, .0, .880), (-.170, -.150, .930)]
    Q, N = belt(m, t, [V(p) for p in P], .040, 'T~cloth', .004, .006, 5, .35)
    k = len(Q) // 2
    with m.at(*(Q[k] + N[k] * .012), rz=math.atan2(N[k].y, N[k].x) - pi / 2):
        m.box(0, .002, -.020, .052, .010, .040, GOLD, .003); m.box(0, .006, -.012, .030, .006, .022, 'S#141417', .001)

@part('r_peacock_back', 2400)                                    # a semicircle of eyed feathers, fanned out behind
def _(m):
    C = V((0, -.235, .960))
    def place(q, r, back=0.0):
        """a point on the fan: q = angle from the right (0) over the top (pi/2) to the left (pi), r out from the hub"""
        return C + V((cos(q) * r, -.18 * r - back - .05 * sin(q) * r, sin(q) * r * .96))
    for row, (n, L, w, back, q0, q1) in enumerate(((27, .92, .064, .010, .05, pi - .05), (19, .64, .060, -.010, .18, pi - .18), (13, .40, .052, -.030, .3, pi - .3))):
        for i in range(n):
            q = mix(q0, q1, i / (n - 1))
            o, a = place(q, .06, back), place(q, L, back)
            side = V((-sin(q), 0, cos(q))) * w
            mid = place(q, L * .55, back)
            m.light = .04 * (i % 2) - .06 * row
            m.raw([o, mid - side * .45, a - side * .62 + (o - a) * .10, a, a + side * .62 + (o - a) * .10, mid + side * .45], [(0, 1, 2, 3), (0, 3, 4, 5)], TC, True)
            e = place(q, L * .86, back + .004)
            ring = [e + side * cos(TAU * k / 8) * .95 + V((cos(q), 0, sin(q) * .96)) * sin(TAU * k / 8) * w * 1.25 for k in range(8)]
            m.raw([e] + ring, [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)], 'S#b08d2a', True)
            e2 = place(q, L * .86, back + .008)
            ring2 = [e2 + side * cos(TAU * k / 8) * .58 + V((cos(q), 0, sin(q) * .96)) * sin(TAU * k / 8) * w * .78 for k in range(8)]
            m.raw([e2] + ring2, [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)], UC, True)
            m.light = 0
    m.ball(C.x, C.y + .02, C.z, .070, TC, 1, 1.6, .5, 1.0)
    gem(m, C + V((0, -.035, .01)), .020, GOLD, (0, -1, 0))

@part('r_train_back', 2400)                                      # a royal train from the shoulders, 1.5 m over the floor
def _(m):
    cape(m, w0=.190, w1=.78, path=[(-.120, 1.43), (-.190, 1.25), (-.250, .90), (-.330, .50), (-.440, .17), (-.640, .020), (-1.00, .010), (-1.45, .008), (-1.90, .008)], nu=20, nv=18,
         mat=TC, lin=TC, trim=UC, n=6, deep=.032, wrap=.17, tr=.0110)
    t = body_tree(m)
    for s in (-1, 1):
        with m.at(s * .150, .070, 1.430, rz=-s * .5, rx=-.6):
            m.torus(0, 0, 0, .020, .0060, GOLD, 14, 5, axis='y'); gem(m, (0, .006, 0), .015, 'S#c81d4a')
    m.tube(lay(t, [(-.150, .070, 1.430), (-.075, .150, 1.360), (0, .165, 1.340), (.075, .150, 1.360), (.150, .070, 1.430)], .010, 3), .0040, GOLD, 5, 1)
