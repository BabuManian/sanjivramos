"""Runway Rush (pack 'runway'): bottoms, shoes, things held in the hand, and the stage. See sj-runway/SPEC-3D.md.
Frames (Blender, Z up, the figure looks to +Y, RIGHT side only: the renderer mirrors 'name~' for the left):
  hips  = floor origin (waistbands, trouser tops)          thigh = right hip joint at the origin, knee at z -.385
  shin  = knee at the origin, sole of the foot at -.415    skirt = floor origin, hangs from the waist, swung about (0, 0, .80)
  chest = floor origin                                     grip  = the grip in the right fist, as w_held*: +Z out of the thumb side, +Y forwards
Materials: T = main colour (patterns go only on T), U = accent (soles, laces, belts, trims, straps), S/M/W = fixed, G = glows.
Stage props stand on the floor (ground=True); the catwalk runs from the audience end at y = 0 to the entrance at y = +14."""
from lib import model, TAU
from mathutils import Vector as V, noise
from props_people import along, trunk, limb, sgn, hoop, seam, mark, oval, star, heart, BODY
from props_wear import bow, puff, gem, ribbon, flat as fband, grip as wgrip
from props_places import letters
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
sat = lambda v: max(0.0, min(1.0, v))
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(sat((x - a) / (b - a)))
GOLD, SILVER, STEEL, BRASS, DARKM = 'M#e2b84a', 'M#d7dbe3', 'M#aeb5c0', 'M#c79a3a', 'M#3b4049'


def part(name, tris, angle=50, ground=False, clean=True, near=.006):
    """worn things: no wear and tear, thin trims cast no shadow"""
    def deco(fn):
        def run(m):
            m.clean, m.near = clean, near
            fn(m)
        return model('runway', name, angle=angle, ground=ground, max_tris=tris, exact=True)(run)
    return deco

def stage(name, tris=4000, angle=38):
    return part(name, tris, angle, True, False, 0.0)

def ip(R, z):
    """(half width, half depth, y) of rows (z, w, d, y) at height z, straight between rows"""
    R = sorted(R)
    if z <= R[0][0]:
        return R[0][1:]
    for a, b in zip(R, R[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(mix(p, q, t) for p, q in zip(a[1:], b[1:]))
    return R[-1][1:]

def dome(zk, w, d, y, down, n=4, k=1.0):
    """rows that close a limb round a joint at zk: a half ball, so it bends without showing an edge"""
    r = (w + d) / 2 * k
    out = []
    for i in range(1, n + 1):
        a = pi / 2 * (i / n) * .96
        out.append((zk - r * sin(a) if down else zk + r * sin(a), w * cos(a), d * cos(a), y))
    return out if not down else out[::-1]

def ring(f, v, n):
    return [f(i / n, v) for i in range(n)]

def lid(m, P, mat, light=-.55, up=False):
    """the dark inside of an opening"""
    m.light = light
    m.raw(P if up else P[::-1], [tuple(range(len(P)))], mat)
    m.light = 0

# ====================================================================== legs
LEG = [(-.385, .091, .097, .012), (-.30, .095, .101, .009), (-.20, .103, .110, .005), (-.10, .106, .112, .001), (-.02, .099, .100, 0), (.040, .072, .072, 0), (.072, .034, .036, 0)]       # p_leg
SHIN = [(-.40, .087, .093, .004), (-.306, .087, .093, .004), (-.285, .090, .097, .003), (-.24, .085, .092, .001), (-.16, .084, .091, .000), (-.08, .086, .093, .006), (0, .090, .096, .012)]   # p_shin
LEG7 = [(-.385, .058, .062, .006), (-.28, .066, .071, .007), (-.12, .083, .091, .002), (.02, .086, .094, 0), (.050, .070, .076, 0), (.075, .040, .045, 0)]       # p_leg7: the bare thigh
SHIN7 = [(-.40, .043, .047, .000), (-.330, .043, .047, .000), (-.24, .046, .052, -.005), (-.12, .058, .067, -.010), (-.04, .056, .061, .002), (0, .057, .061, .006)]       # p_shin7

def thigh_rows(base, grow, low=-.385, zs=(-.34, -.28, -.20, -.12, -.06, -.02, .035, .068)):
    """rows of a trouser thigh from the knee (or a hem at low) up past the hip joint; grow(z) = how far outside the base"""
    R = []
    for z in [low] + [z for z in zs if z > low + .02]:
        w, d, y = ip(base, z)
        g = grow(z)
        R.append((z, w + g * (1 if z < .03 else .7), d + g * (1 if z < .03 else .7), y))
    return R

def thigh(m, base, grow, mat='T~cloth', fold=.04, low=-.385, nu=16, sq=.88, hem=None):
    """a thigh piece; low = -.385: closed round the knee, else an open hem there"""
    R = thigh_rows(base, grow, low)
    if low <= -.384:
        z, w, d, y = R[0]
        R = dome(z, w, d, y, True, 3) + R
    top = R[-1]
    R = R + [(top[0] + .012, top[1] * .55, top[2] * .55, top[3])]
    f = lambda u, v: limb(R, u, v, fold, 0, sq)
    m.grid(f, nu, len(R) + 4, mat, cap=(low <= -.384, True))
    if low > -.384:
        P = ring(f, 0, nu)
        if hem:
            m.light = -.08; m.tube(P, hem, mat, 5, 1, closed=True); m.light = 0
        lid(m, [p + V((0, 0, .010)) for p in P], mat)
    return f

def shin(m, base, grow, low=-.34, mat='T~cloth', fold=.04, nu=16, sq=.88, hem=.0085, zs=(-.30, -.24, -.18, -.12, -.06), cuff=None):
    """a trouser shin from a round knee down to the hem at low"""
    R = []
    for z in [low] + [z for z in zs if z > low + .02] + [0]:
        w, d, y = ip(base, z)
        g = grow(z)
        R.append((z, w + g, d + g, y))
    z, w, d, y = R[-1]
    R = R + dome(0, w, d, y, False, 3)
    f = lambda u, v: limb(R, u, v, fold, 3, sq)
    m.grid(f, nu, len(R) + 5, mat, cap=(False, True))
    P = ring(f, 0, nu)
    if hem:
        m.light = -.10; m.tube(P, hem, cuff or mat, 5, 1, closed=True); m.light = 0
    lid(m, [p + V((0, 0, .008)) for p in P], mat)
    return f

HIPS = [(.700, .060, .054, .004), (.712, .122, .086, .003), (.735, .190, .116, .002), (.765, .218, .130, 0), (.800, .220, .130, 0), (.850, .213, .125, 0), (.900, .207, .124, 0), (.940, .207, .126, 0), (.980, .209, .128, 0)]

def hips(m, waist=.92, grow=.0, mat='T~cloth', band=.014, band_mat=None, fold=.012, nu=26):
    """trouser top: crotch to the waistband; returns the surface function"""
    R = [(z, w + grow * (z > .72), d + grow * (z > .72), y) for z, w, d, y in HIPS if z < waist - .015] + [(waist, *(q + grow for q in ip(HIPS, waist)[:2]), 0)]
    f = trunk(R, fold=fold)
    m.grid(f, nu, len(R) + 2, mat, cap=(True, False))
    lid(m, [p - V((0, 0, .004)) for p in ring(f, 1, nu)], mat, up=True)
    if band:
        m.tube(hoop(f, 1, nu, .002), band, band_mat or mat, 6, 1, closed=True)
    return f

def loops(m, f, n=6, mat='T~cloth', h=.040, v=.985):
    """belt loops round the waistband"""
    for i in range(n):
        u = (i + .5) / n
        p = f(u, v)
        o = V((p.x, p.y, 0)).normalized()
        a = p + o * .012
        m.tube([a + V((0, 0, .010)), a + o * .004 + V((0, 0, -h * .5)), a - V((0, 0, h))], .0042, mat, 4, 1, soft=False)

def belt(m, f, w=.034, mat='U~plain', buckle='M#d7dbe3', v=.985, lift=.010, nu=30, holes=True):
    """a belt round the waist with a buckle in front"""
    P = hoop(f, v, nu, lift)
    m.grid(lambda u, k: P[round(u * nu) % nu] + V((0, 0, (k - .5) * w)) + (P[round(u * nu) % nu] - V((0, 0, P[0].z))).normalized() * .0 , nu, 1, mat)
    m.grid(lambda u, k: P[round(u * nu) % nu] * V((.97, .97, 1)) + V((0, .003, (k - .5) * w)), nu, 1, mat) if False else None
    c = f(.0, v)
    c = V((0, c.y + lift + .006, c.z))
    m.box(0, c.y, c.z - w * .62, w * 1.45, .008, w * 1.24, buckle, .003)
    m.box(0, c.y + .003, c.z - w * .42, w * 1.05, .008, w * .84, mat, .002)
    m.box(-w * .10, c.y + .006, c.z - .002, w * .55, .004, .004, buckle, .001)
    return c

def topseam(m, t, pts, mat='U~cloth', w=.0028, lift=.0022, toward=(0, -1, 0)):
    m.strip(t, pts, w, mat, lift, 3, 1, toward=toward)

def rivet(m, t, x, z, mat=BRASS, front=True, r=.0055):
    hit = t.ray_cast(V((x, 1 if front else -1, z)), V((0, -1 if front else 1, 0)))
    if hit[0]:
        p, n = hit[0], hit[1] if hit[1].y * (1 if front else -1) > 0 else -hit[1]
        with m.at(p.x, p.y, p.z, rx=-pi / 2 if front else pi / 2):
            m.lathe([(r, -.001), (r, .0012), (r * .6, .0022), (.0001, .0024)], mat, 8)

def pocket_back(m, t, mat='T~cloth', stitch='U~cloth', z0=.80, z1=.885):
    """back pockets of jeans, both sides"""
    for s in (-1, 1):
        P = [(s * .045, z1), (s * .135, z1), (s * .130, z0 + .012), (s * .090, z0 - .010), (s * .050, z0 + .012)]
        m.decal(t, (0, -1, 0), (-1, 0, 0), (0, 0, 1), [(-x, z) for x, z in (P if s < 0 else P[::-1])] if False else [(x, z) for x, z in (P[::-1] if s > 0 else P)], mat, .004, .025)
        topseam(m, t, [(s * .046, -1, z1 - .006), (s * .134, -1, z1 - .006)], stitch, .0024, .0052, (0, 1, 0))
        topseam(m, t, [(s * .078, -1, z0 + .035), (s * .092, -1, z0 + .050), (s * .102, -1, z0 + .035), (s * .116, -1, z0 + .052)], stitch, .0024, .0052, (0, 1, 0))

def front_pockets(m, t, z=.905, stitch='U~cloth', fly=True, lift=.0024):
    for s in (-1, 1):
        topseam(m, t, [(s * .112, 1, z - .004), (s * .140, 1, z - .034), (s * .172, 1, z - .062), (s * .196, 1, z - .072)], stitch, .0030, lift)
    if fly:
        topseam(m, t, [(.006, 1, z - .010), (.034, 1, z - .020), (.036, 1, z - .090), (.018, 1, z - .118), (0, 1, z - .124)], stitch, .0026, lift)

# ---------------------------------------------------------------------- jeans
def jeans_hips(m, waist=.915, grow=.004, back=True, stitch='U~cloth', loops_=True, button=True):
    f = hips(m, waist, grow)
    t = m.surface()
    front_pockets(m, t, waist - .012, stitch)
    if back:
        pocket_back(m, t, 'T~cloth', stitch, waist - .125, waist - .040)
        topseam(m, t, [(-.21, -1, waist - .055), (0, -1, waist - .085), (.21, -1, waist - .055)], stitch, .0026, .0030, (0, 1, 0))        # the yoke
    if loops_:
        loops(m, f, 6)
    if button:
        c = f(0, 1)
        m.lathe_y(0, c.y + .010, c.z, [(.0105, -.003), (.0110, .002), (.0080, .004), (.0001, .0045)], BRASS, 12)
    for s in (-1, 1):
        rivet(m, t, s * .180, waist - .040)
    return f

@part('r_jeans_hips', 900)
def _(m): jeans_hips(m)

@part('r_jeans_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .005, fold=.04)
    t = m.surface()
    topseam(m, t, [(.3, .0, -.02), (.3, .0, -.20), (.3, .006, -.38)], 'U~cloth', .0028, .0035, (-1, 0, 0))
    topseam(m, t, [(.3, -.006, -.02), (.3, -.006, -.20), (.3, -.002, -.38)], 'U~cloth', .0028, .0035, (-1, 0, 0))

@part('r_jeans_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .005 + .006 * sat((-.15 - z) / .2), -.345, hem=.0095)
    t = m.surface()
    topseam(m, t, [(.3, .006, -.02), (.3, .002, -.18), (.3, .0, -.33)], 'U~cloth', .0028, .0035, (-1, 0, 0))
    m.light = -.0; m.tube([p + V((0, 0, .022)) + V((p.x, p.y - .004, 0)).normalized() * .0012 for p in ring(f, 0, 16)], .0022, 'U~cloth', 3, 1, closed=True); m.light = 0

# ---------------------------------------------------------------------- skinny jeans: close to the bare leg
def tight(base, g, extra=None):
    return lambda z: g + (extra(z) if extra else 0)

@part('r_skinny_hips', 900)
def _(m): jeans_hips(m, .925, .002)

@part('r_skinny_thigh', 900)
def _(m):
    thigh(m, LEG7, tight(LEG7, .012), fold=.03, sq=.95)
    t = m.surface()
    topseam(m, t, [(.3, .0, -.02), (.3, .0, -.20), (.3, .004, -.38)], 'U~cloth', .0026, .0030, (-1, 0, 0))
    for k in range(3):                                   # worn-in creases at the top of the thigh
        z = -.03 - k * .022
        m.light = -.12; m.strip(t, [(.03, 1, z), (.0, 1, z - .010), (-.035, 1, z - .004)], .0035, 'T~cloth', .0018, 3, 1, toward=(0, -1, 0)); m.light = 0

@part('r_skinny_shin', 900)
def _(m):
    f = shin(m, SHIN7, lambda z: .012 + .004 * sat((-.25 - z) / .08), -.335, hem=.0065, sq=.95, fold=.025)
    t = m.surface()
    topseam(m, t, [(.3, .006, -.02), (.3, .002, -.18), (.3, .0, -.32)], 'U~cloth', .0026, .0030, (-1, 0, 0))
    for k in range(3):                                   # bunched at the ankle
        z = -.30 + k * .016
        m.light = -.15; m.strip(t, [(.3, .03, z), (.3, -.01, z + .006), (.3, -.04, z - .002)], .0035, 'T~cloth', .0018, 3, 1, toward=(-1, 0, 0)); m.light = 0

# ---------------------------------------------------------------------- wide-leg trousers, high waist, a crease down the front, U = belt
@part('r_wide_hips', 900)
def _(m):
    f = hips(m, .975, .010, band=.016)
    t = m.surface()
    belt(m, f, .030, 'U~plain', GOLD, .97, .010)
    loops(m, f, 6, h=.034)
    for s in (-1, 1):                                    # pleats in front
        for dx in (.060, .095):
            m.light = -.18; m.strip(t, [(s * dx, 1, .94), (s * (dx + .004), 1, .86), (s * (dx + .010), 1, .79)], .004, 'T~cloth', .002, 3, 1); m.light = 0
        topseam(m, t, [(s * .150, 1, .955), (s * .178, 1, .90), (s * .205, 1, .86)], 'T~cloth', .0030, .0030)

def crease(m, t, z0, z1, x=.0, y=1, mat='T~cloth', light=.10):
    m.light = light
    m.strip(t, [(x, y, z0), (x, y, (z0 + z1) / 2), (x, y, z1)], .004, mat, .0016, 3, 1, toward=(0, -y, 0))
    m.light = 0

@part('r_wide_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .012 + .030 * sat(-z / .385), fold=.03)
    t = m.surface()
    crease(m, t, -.06, -.40, .012)

@part('r_wide_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .042 + .045 * sat(-z / .38), -.385, hem=.010, fold=.03, nu=18, zs=(-.33, -.26, -.18, -.10))
    t = m.surface()
    crease(m, t, .02, -.37, .014)

# ---------------------------------------------------------------------- shorts, U = drawstring and piping
@part('r_shorts_hips', 900)
def _(m):
    f = hips(m, .915, .010, band=.016)
    t = m.surface()
    front_pockets(m, t, .905, 'T~cloth', True, .0030)
    for s in (-1, 1):
        m.tube([(s * .012, f(0, 1).y + .016, .910), (s * .022, f(0, 1).y + .018, .860), (s * .016, f(0, 1).y + .016, .825)], .0042, 'U~cloth', 5, 3)
        m.ball(s * .016, f(0, 1).y + .016, .822, .0070, 'U~plain', 1)
    loops(m, f, 4, h=.032)

@part('r_shorts_thigh', 900)
def _(m):
    f = thigh(m, LEG, lambda z: .012 + .020 * sat((-.06 - z) / .14), fold=.04, low=-.175, hem=.010)
    t = m.surface()
    m.strip(t, [(.3, .0, -.0), (.3, .0, -.08), (.3, .0, -.168)], .010, 'U~cloth', .0030, 3, 1, toward=(-1, 0, 0))     # side stripe
    m.tube([p + V((0, 0, .002)) for p in ring(f, 0, 16)], .0046, 'U~cloth', 4, 1, closed=True)

# ---------------------------------------------------------------------- cargo pants: big side pockets, cuffed ankles, U = belt and straps
@part('r_cargo_hips', 900)
def _(m):
    f = hips(m, .905, .016)
    t = m.surface()
    belt(m, f, .034, 'U~cloth', SILVER, .975, .012)
    loops(m, f, 6, 'T~cloth', .036)
    front_pockets(m, t, .895, 'T~cloth', True, .0032)
    for s in (-1, 1):
        m.decal(t, (0, -1, 0), (-1, 0, 0), (0, 0, 1), [(x, z) for x, z in [(s * .05, .78), (s * .14, .78), (s * .14, .855), (s * .05, .855)][::(1 if s < 0 else -1)]], 'T~cloth', .006, .03)
        m.light = -.08
        m.decal(t, (0, -1, 0), (-1, 0, 0), (0, 0, 1), [(x, z) for x, z in [(s * .046, .835), (s * .144, .835), (s * .144, .868), (s * .046, .868)][::(1 if s < 0 else -1)]], 'T~cloth', .009, .03)
        m.light = 0

@part('r_cargo_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .016 + .010 * sat(-z / .3), fold=.06)
    t = m.surface()
    m.light = -.04
    m.decal(t, (.3, 0, 0), (0, 1, 0), (0, 0, 1), [(-.060, -.30), (.060, -.30), (.062, -.16), (-.062, -.16)][::-1], 'T~cloth', .008, .025)      # the big pocket on the outside
    m.light = -.10
    m.decal(t, (.3, 0, 0), (0, 1, 0), (0, 0, 1), [(-.064, -.175), (.064, -.175), (.066, -.140), (-.066, -.140)][::-1], 'T~cloth', .014, .025)
    m.light = 0
    for y in (-.03, .03):
        hit = t.ray_cast(V((1, y, -.16)), V((-1, 0, 0)))
        if hit[0]:
            m.box(hit[0].x + .016, y, -.176, .010, .014, .022, 'U~cloth', .003)
            m.ball(hit[0].x + .021, y, -.168, .0050, SILVER, 0)
    topseam(m, t, [(.3, .0, -.02), (.3, .0, -.12)], 'T~cloth', .0030, .0035, (-1, 0, 0))
    for z in (-.33, -.36):
        m.light = -.14; m.strip(t, [(.03, 1, z), (0, 1, z - .010), (-.03, 1, z)], .004, 'T~cloth', .002, 3, 1); m.light = 0

@part('r_cargo_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .016 - .028 * sat((-.20 - z) / .1), -.325, hem=.013, fold=.06)
    t = m.surface()
    for s in (-1, 1):                                    # a strap round the ankle
        pass
    P = ring(f, .04, 16)
    m.tube([p + V((p.x, p.y, 0)).normalized() * .006 for p in P], .010, 'U~cloth', 4, 1, closed=True)
    p = f(0, .04)
    m.box(p.x + .016, p.y, p.z - .010, .010, .020, .020, SILVER, .002)

# ---------------------------------------------------------------------- flares
@part('r_flares_hips', 900)
def _(m):
    f = jeans_hips(m, .895, .002)

@part('r_flares_thigh', 900)
def _(m):
    thigh(m, LEG7, lambda z: .014 + .006 * sat(-z / .3), fold=.025, sq=.92)
    t = m.surface()
    topseam(m, t, [(.3, .0, -.02), (.3, .0, -.20), (.3, .004, -.38)], 'U~cloth', .0028, .0030, (-1, 0, 0))

@part('r_flares_shin', 900)
def _(m):
    f = shin(m, SHIN7, lambda z: .020 + .110 * smooth(-.08, -.39, z) ** 1.3, -.392, hem=.010, fold=.035, nu=20, zs=(-.35, -.30, -.25, -.20, -.14, -.07), sq=.9)
    t = m.surface()
    topseam(m, t, [(.3, .006, -.02), (.3, .0, -.20), (.3, .0, -.37)], 'U~cloth', .0028, .0035, (-1, 0, 0))
    m.tube([p + V((0, 0, .024)) + V((p.x, p.y, 0)).normalized() * .0008 for p in ring(f, 0, 20)], .0022, 'U~cloth', 3, 1, closed=True)

# ---------------------------------------------------------------------- leggings: second skin, U = a stripe down the side
@part('r_leggings_hips', 900)
def _(m):
    R = [(z, w - .010, d - .008, y) for z, w, d, y in HIPS]
    f = trunk([r for r in R if r[0] < .945] + [(.955, .200, .123, 0)])
    m.grid(f, 26, 10, 'T~cloth', cap=(True, False))
    lid(m, [p - V((0, 0, .004)) for p in ring(f, 1, 26)], 'T~cloth', up=True)
    m.grid(lambda u, v: f(u, .80 + .2 * v) + V((f(u, 1).x, f(u, 1).y, 0)).normalized() * .003, 26, 2, 'T~cloth')       # wide waistband
    t = m.surface()
    m.light = -.14; m.tube(hoop(f, .80, 26, .004), .0022, 'T~cloth', 3, 1, closed=True); m.light = 0
    m.strip(t, [(.3, 0, .955), (.3, 0, .84), (.3, 0, .74)], .016, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))
    m.strip(t, [(-.3, 0, .955), (-.3, 0, .84), (-.3, 0, .74)], .016, 'U~cloth', .0026, 3, 1, toward=(1, 0, 0))

@part('r_leggings_thigh', 900)
def _(m):
    thigh(m, LEG7, lambda z: .004, fold=0, sq=1)
    t = m.surface()
    m.strip(t, [(.3, 0, .04), (.3, 0, -.15), (.3, .002, -.40)], .016, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))

@part('r_leggings_shin', 900)
def _(m):
    f = shin(m, SHIN7, lambda z: .004, -.322, hem=.0042, fold=0, sq=1)
    t = m.surface()
    m.strip(t, [(.3, .004, .06), (.3, 0, -.15), (.3, 0, -.31)], .016, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))

# ---------------------------------------------------------------------- joggers: loose, ribbed ankle cuffs, U = drawstring and stripes
def ribcuff(m, cx, cy, z0, z1, rx, ry, n=10, mat='T~cloth'):
    def g(u, v):
        i = round(u * n * 4) % (n * 4)
        k = (.004 if i % 4 in (1, 2) else 0) - (.004 if v in (0, 1) else 0)
        return V((cx + cos(TAU * u) * (rx + k), cy + sin(TAU * u) * (ry + k), z0 + (z1 - z0) * v))
    m.grid(g, n * 4, 3, mat)
    lid(m, [V((cx + cos(TAU * i / 16) * (rx - .004), cy + sin(TAU * i / 16) * (ry - .004), z0 + .004)) for i in range(16)], mat)

@part('r_joggers_hips', 900)
def _(m):
    f = hips(m, .915, .016, band=0)
    m.grid(lambda u, v: f(u, .80 + .20 * v) + V((f(u, 1).x, f(u, 1).y, 0)).normalized() * .006, 26, 2, 'T~cloth')
    lid(m, [p + V((p.x, p.y, 0)).normalized() * .006 - V((0, 0, .002)) for p in ring(f, 1, 26)], 'T~cloth', up=True)
    c = f(0, .9)
    for s in (-1, 1):
        m.tube([(s * .010, c.y + .008, .905), (s * .028, c.y + .010, .860), (s * .020, c.y + .009, .800)], .0040, 'U~cloth', 5, 3)
        m.cyl(s * .020, c.y + .009, .786, .0052, .016, 'U~plain', 7)
    t = m.surface()
    for s in (-1, 1):
        m.strip(t, [(s * .3, 0, .90), (s * .3, 0, .80), (s * .3, 0, .72)], .014, 'U~cloth', .0028, 3, 1, toward=(-s, 0, 0))

@part('r_joggers_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .014, fold=.06)
    t = m.surface()
    m.strip(t, [(.3, 0, .05), (.3, 0, -.15), (.3, .002, -.40)], .014, 'U~cloth', .0028, 3, 1, toward=(-1, 0, 0))

@part('r_joggers_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .012 - .024 * smooth(-.20, -.28, z), -.282, hem=0, fold=.07)
    t = m.surface()
    m.strip(t, [(.3, .006, .06), (.3, 0, -.15), (.3, 0, -.27)], .014, 'U~cloth', .0028, 3, 1, toward=(-1, 0, 0))
    w, d, y = ip(SHIN, -.30)
    ribcuff(m, 0, .002, -.325, -.272, .066, .072, 10)

# ---------------------------------------------------------------------- overalls: denim bib and straps, U = stitching, brass buttons
@part('r_overalls_chest', 2400)
def _(m):
    P = [(.86, .214, .136, 0), (.90, .212, .136, 0), (1.02, .210, .142, .003), (1.15, .224, .154, .006), (1.27, .240, .152, .001), (1.345, .244, .134, -.006)]
    f = trunk(P, .012)
    def bib(u, v):                                       # the front panel, a part of the shell round the chest
        return f(.5 + (u - .5) * .36 - .5 + .25 if False else u, v)
    # the bib: u from -.13 to .13 of the way round, front at u = 0
    def front(u, v):
        p = f((u - .5) * .26, v * .62)
        return p
    m.grid(front, 12, 6, 'T~cloth', closed=False)
    m.light = -.4; m.grid(lambda u, v: front(1 - u, v) - V((0, .006, 0)), 12, 3, 'T~cloth', closed=False); m.light = 0
    def back(u, v):
        return f(.5 + (u - .5) * .26, v * .34)
    m.grid(back, 12, 3, 'T~cloth', closed=False)
    m.light = -.4; m.grid(lambda u, v: back(1 - u, v) + V((0, .006, 0)), 12, 2, 'T~cloth', closed=False); m.light = 0
    edge = [front(0, j / 6) for j in range(7)] + [front(i / 12, 1) for i in range(1, 12)] + [front(1, 1 - j / 6) for j in range(7)]
    m.tube(edge, .0055, 'T~cloth', 5, 1, soft=False)
    t = m.surface()
    top = front(.5, 1).z
    mark(m, t, [(-.062, top - .125), (.062, top - .125), (.062, top - .040), (-.062, top - .040)], 'T~cloth', .009, .03)       # bib pocket
    seam(m, t, [(-.060, 1, top - .050), (.060, 1, top - .050)], .0028, 'U~cloth', 0, .0115)
    seam(m, t, [(-.060, 1, top - .118), (.060, 1, top - .118)], .0028, 'U~cloth', 0, .0115)
    for s in (-1, 1):
        a = front(.5 + s * .5, 1)
        seam(m, t, [(s * .095, 1, top - .012), (s * .095, 1, (top + .86) / 2), (s * .095, 1, .88)], .0026, 'U~cloth', 0, .0035)
        b = back(.5 - s * .5, 1)
        P = [a + V((-s * .022, -.004, -.012)), a + V((-s * .010, -.030, .060)), V((s * .118, .040, 1.46)), V((s * .122, -.060, 1.46)), V((s * .110, -.150, 1.30)), V((s * .070, -.165, 1.16)), b + V((-s * .02, .004, .006))]
        T = [p for p in P]
        m.strip(m.surface(), T, .038, 'T~cloth', .006, 4, 2)
        m.lathe_y(a.x - s * .022, a.y + .012, a.z - .012, [(.0150, 0), (.0158, .004), (.0120, .008), (.0001, .0065)], BRASS, 12)
        m.box(a.x - s * .022, a.y + .006, a.z - .040, .030, .006, .044, BRASS, .002)

@part('r_overalls_hips', 900)
def _(m):
    f = hips(m, .905, .010, band=.012)
    t = m.surface()
    front_pockets(m, t, .895, 'U~cloth')
    pocket_back(m, t, 'T~cloth', 'U~cloth', .78, .865)
    for s in (-1, 1):                                    # side buttons
        c = f(.25 if s > 0 else .75, .85)
        m.lathe_y(c.x + s * .004, c.y, c.z, [(.010, 0), (.011, .004), (.008, .007), (.0001, .006)], BRASS, 10) if False else m.ball(c.x + s * .006, c.y, c.z, .0085, BRASS, 1, .6, 1, 1)

@part('r_overalls_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .010, fold=.045)
    t = m.surface()
    topseam(m, t, [(.3, .0, -.02), (.3, .0, -.20), (.3, .006, -.38)], 'U~cloth', .0028, .0035, (-1, 0, 0))
    m.decal(t, (-.3, 0, 0), (0, -1, 0), (0, 0, 1), [(-.020, -.10), (.020, -.10), (.020, -.02), (-.020, -.02)][::-1], 'T~cloth', .006, .02) if False else None

@part('r_overalls_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .010, -.30, hem=.0, fold=.045)
    rows = [(-.335, .102, .108), (-.300, .102, .108), (-.265, .100, .106)]
    m.grid(lambda u, v: V((cos(TAU * u) * along(rows, v)[1], .004 + sin(TAU * u) * along(rows, v)[2], along(rows, v)[0])), 16, 3, 'T~cloth')      # rolled-up cuff
    m.tube([V((cos(TAU * i / 16) * .103, .004 + sin(TAU * i / 16) * .109, -.334)) for i in range(16)], .0040, 'U~cloth', 4, 1, closed=True)
    lid(m, [V((cos(TAU * i / 16) * .098, .004 + sin(TAU * i / 16) * .104, -.328)) for i in range(16)], 'T~cloth')

# ---------------------------------------------------------------------- pajama pants: loose, U = cuffs and the bow
@part('r_pjpants_hips', 900)
def _(m):
    f = hips(m, .925, .020, band=0, fold=.02)
    m.grid(lambda u, v: f(u, .78 + .22 * v) + V((f(u, 1).x, f(u, 1).y, 0)).normalized() * (.006 + .003 * sin(u * TAU * 22)), 52, 2, 'T~cloth')      # gathered elastic
    lid(m, [p + V((p.x, p.y, 0)).normalized() * .006 - V((0, 0, .002)) for p in ring(f, 1, 26)], 'T~cloth', up=True)
    c = f(0, .9)
    bow(m, 0, c.y + .010, .895, .060, .040, 'U~cloth', tails=.06)

@part('r_pjpants_thigh', 900)
def _(m):
    thigh(m, LEG, lambda z: .018 + .010 * sat(-z / .385), fold=.07)

@part('r_pjpants_shin', 900)
def _(m):
    f = shin(m, SHIN, lambda z: .030 + .008 * sat(-z / .3), -.345, hem=0, fold=.07)
    P = ring(f, 0, 16)
    m.grid(lambda u, v: P[round(u * 16) % 16] + V((P[round(u * 16) % 16].x, P[round(u * 16) % 16].y - .006, 0)).normalized() * (.008 + .002 * sin(pi * v)) + V((0, 0, .040 * v)), 16, 2, 'U~cloth')
    m.tube([p + V((p.x, p.y, 0)).normalized() * .008 for p in P], .0060, 'U~cloth', 5, 1, closed=True)

# ---------------------------------------------------------------------- hero tights: T = suit, U = briefs, belt and stripes
@part('r_herotights_hips', 900)
def _(m):
    R = [(z, w - .008, d - .006, y) for z, w, d, y in HIPS]
    f = trunk([r for r in R if r[0] < .935] + [(.945, .202, .124, 0)])
    m.grid(f, 26, 9, 'T~cloth', cap=(True, False))
    lid(m, [p - V((0, 0, .004)) for p in ring(f, 1, 26)], 'T~cloth', up=True)
    def brief(u, v):                                     # briefs over the tights, cut high on the hips
        p = f(u, 0)
        a = pi / 2 + TAU * u
        side = abs(cos(a)) ** 1.5
        top = .30 + .45 * (1 - side) * 0 + .55
        lo = mix(.0, .40, side)
        q = f(u, mix(lo, .78, v))
        return q + V((q.x, q.y, 0)).normalized() * .005
    m.grid(brief, 26, 4, 'U~cloth')
    g = lambda u, v: brief(u, 1) + V((0, 0, .028 * v))
    m.grid(lambda u, v: f(u, .80 + .12 * v) + V((f(u, .85).x, f(u, .85).y, 0)).normalized() * .010, 26, 1, 'U~plain')       # belt
    c = f(0, .86)
    m.box(0, c.y + .012, c.z - .020, .062, .010, .044, GOLD, .006)
    m.box(0, c.y + .016, c.z - .012, .036, .006, .028, 'U~plain', .004)
    for s in (-1, 1):
        q = brief(.5 + s * .0, 0)
    t = m.surface()

@part('r_herotights_thigh', 900)
def _(m):
    thigh(m, LEG7, lambda z: .004, fold=0, sq=1)
    t = m.surface()
    m.strip(t, [(.3, 0, .0), (.3, 0, -.20), (.3, .002, -.40)], .010, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))

@part('r_herotights_shin', 900)
def _(m):
    f = shin(m, SHIN7, lambda z: .004, -.322, hem=.0042, fold=0, sq=1)
    t = m.surface()
    m.strip(t, [(.3, .004, .06), (.3, 0, -.15), (.3, 0, -.31)], .010, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))
    S = star(0, -.03, .030, .45)                        # a star on the knee
    m.decal(t, (0, 1, 0), (-1, 0, 0), (0, 0, 1), [(-x, z) for x, z in S[::-1]], 'U~plain', .003, .012) if False else mark(m, t, S, 'U~plain', .003, .012)

# ---------------------------------------------------------------------- greaves: knight's leg armour; T = plates, U = gold trims
ARM = 'T~plain'
def plate(m, f, a0, a1, v0, v1, mat=ARM, nu=8, nv=4, out=.0):
    """a curved plate on the shell f between angles a0..a1 (turns) and heights v0..v1, with a rolled trim"""
    g = lambda u, v: f(mix(a0, a1, u), mix(v0, v1, v)) + V((f(mix(a0, a1, u), mix(v0, v1, v)).x, f(mix(a0, a1, u), mix(v0, v1, v)).y, 0)).normalized() * out
    m.grid(g, nu, nv, mat, closed=False)
    m.light = -.35; m.grid(lambda u, v: g(1 - u, v) - V((g(1 - u, v).x, g(1 - u, v).y, 0)).normalized() * .004, nu, 1, mat, closed=False); m.light = 0
    return g

@part('r_greaves_hips', 900, clean=False)
def _(m):
    f = hips(m, .925, .010, band=0, mat='#3a3f4a~cloth')
    c = f(0, 1)
    m.grid(lambda u, v: f(u, .80 + .2 * v) + V((f(u, 1).x, f(u, 1).y, 0)).normalized() * .010, 26, 1, 'U~plain')      # sword belt
    m.box(0, c.y + .016, .895, .050, .010, .050, 'U~plain', .006)
    m.ball(0, c.y + .022, .920, .010, 'S#c81e3a', 1)
    F = trunk([(.70, .250, .160, 0), (.80, .240, .150, 0), (.88, .226, .140, 0)])
    for k, (z0, z1) in enumerate(((.83, .90), (.77, .84), (.71, .78))):        # tassets: three lames over the hips
        G = trunk([(z0, .244 + .014 * k, .156 + .012 * k, 0), (z1, .236 + .010 * k, .148 + .010 * k, 0)])
        for a0, a1 in ((-.19, -.04), (.04, .19), (.30, .45), (.55, .70)):
            g = plate(m, G, a0, a1, 0, 1, ARM, 5, 1)
            m.tube([g(i / 5, 0) for i in range(6)], .0040, 'U~plain', 4, 1)

@part('r_greaves_thigh', 900, clean=False)
def _(m):
    f = thigh(m, LEG7, lambda z: .016, '#3a3f4a~cloth', fold=.02, sq=1)
    R = [(-.33, .084, .090, .006), (-.20, .096, .104, .004), (-.06, .104, .112, .001), (.02, .100, .106, 0)]
    G = lambda u, v: limb(R, u, v, 0, 0, 1)
    g = plate(m, G, .02, .48, 0, 1, ARM, 12, 5)        # cuisse: the plate over the front of the thigh
    m.tube([g(i / 12, 1) for i in range(13)], .0050, 'U~plain', 5, 1)
    m.tube([g(i / 12, 0) for i in range(13)], .0045, 'U~plain', 5, 1)
    m.light = .15; m.tube([g(.5, j / 5) + V((0, .004, 0)) for j in range(6)], .0035, ARM, 4, 1); m.light = 0
    for u in (.08, .92):
        p = g(u, .5)
        m.ball(p.x, p.y, p.z, .0060, GOLD, 0)

@part('r_greaves_shin', 900, clean=False)
def _(m):
    shin(m, SHIN7, lambda z: .014, -.33, '#3a3f4a~cloth', .02, 14, 1, .005)
    R = [(-.33, .070, .078, .010), (-.24, .068, .082, .006), (-.13, .080, .094, .000), (-.04, .078, .090, .006)]
    G = lambda u, v: limb(R, u, v, 0, 0, 1)
    g = plate(m, G, .04, .46, 0, 1, ARM, 12, 5)          # the greave
    m.tube([g(i / 12, 1) for i in range(13)], .0050, 'U~plain', 5, 1)
    m.tube([g(i / 12, 0) for i in range(13)], .0045, 'U~plain', 5, 1)
    m.light = .15; m.tube([g(.5, j / 5) + V((0, .004, 0)) for j in range(6)], .0035, ARM, 4, 1); m.light = 0
    def cop(u, v):                                       # poleyn: a round cop over the knee, still round when the knee bends
        a, e = TAU * u, pi * .52 * v
        return V((cos(a) * .070 * sin(e + .35), .012 + .074 * cos(e) * .0 + sin(a) * .070 * sin(e + .35) * 1.02 + .030, .0 - .060 * cos(e + .35) + .02))
    def kc(u, v):
        a = pi / 2 + (u - .5) * 2.2
        e = (v - .5) * 2.2
        return V((cos(a) * cos(e) * .084, .006 + sin(a) * cos(e) * .090, sin(e) * .084))
    m.grid(kc, 10, 6, ARM, closed=False)
    m.light = -.35; m.grid(lambda u, v: kc(1 - u, v) * .95, 10, 3, ARM, closed=False); m.light = 0
    m.tube([kc(i / 10, 0) for i in range(11)] + [kc(1, j / 6) for j in range(1, 7)] + [kc(1 - i / 10, 1) for i in range(1, 11)] + [kc(0, 1 - j / 6) for j in range(1, 6)], .0045, 'U~plain', 4, 1, closed=True, soft=False)
    m.lathe_y(0, .098, 0, [(.020, -.004), (.020, .002), (.014, .010), (.0001, .012)], 'U~plain', 12)

# ---------------------------------------------------------------------- leather pants: close fit, laced side seam, U = laces
@part('r_leatherpants_hips', 900)
def _(m):
    f = jeans_hips(m, .91, .0, back=False, stitch='T~plain', loops_=True, button=False)
    c = f(0, 1)
    m.box(0, c.y + .006, c.z - .010, .016, .008, .020, SILVER, .003)
    m.tube([(0, c.y + .004, c.z - .030), (0, c.y + .006, c.z - .110)], .0028, SILVER, 4, 1)

@part('r_leatherpants_thigh', 900)
def _(m):
    thigh(m, LEG7, lambda z: .010, 'T~plain', fold=.02, sq=.96)
    t = m.surface()
    m.light = -.25; m.strip(t, [(.3, -.002, .02), (.3, -.002, -.20), (.3, .0, -.38)], .010, 'T~plain', .0016, 3, 1, toward=(-1, 0, 0)); m.light = 0
    for k in range(7):                                   # lacing down the outside
        z = -.03 - k * .05
        P = [t.ray_cast(V((.3, y, z + dz)), V((-1, 0, 0)))[0] for y, dz in ((-.010, 0), (.010, -.025))]
        if all(P):
            m.tube([p + V((.004, 0, 0)) for p in P], .0026, 'U~plain', 4, 1)
            for p in P:
                m.cyl(p.x + .002, p.y, p.z, .0040, .003, SILVER, 6, axis='x')

@part('r_leatherpants_shin', 900)
def _(m):
    f = shin(m, SHIN7, lambda z: .010 + .010 * sat((-.20 - z) / .12), -.34, 'T~plain', .02, sq=.96, hem=.0055)
    t = m.surface()
    for k in range(5):
        z = -.03 - k * .06
        P = [t.ray_cast(V((.3, y, z + dz)), V((-1, 0, 0)))[0] for y, dz in ((-.010, 0), (.010, -.03))]
        if all(P):
            m.tube([p + V((.004, 0, 0)) for p in P], .0026, 'U~plain', 4, 1)
            for p in P:
                m.cyl(p.x + .002, p.y, p.z, .0040, .003, SILVER, 6, axis='x')

# ---------------------------------------------------------------------- biker shorts
@part('r_biker_hips', 900)
def _(m):
    R = [(z, w - .010, d - .008, y) for z, w, d, y in HIPS]
    f = trunk([r for r in R if r[0] < .945] + [(.950, .200, .123, 0)])
    m.grid(f, 26, 10, 'T~cloth', cap=(True, False))
    lid(m, [p - V((0, 0, .004)) for p in ring(f, 1, 26)], 'T~cloth', up=True)
    m.grid(lambda u, v: f(u, .82 + .18 * v) + V((f(u, 1).x, f(u, 1).y, 0)).normalized() * .003, 26, 2, 'U~cloth')
    t = m.surface()
    for s in (-1, 1):
        m.strip(t, [(s * .3, 0, .90), (s * .3, 0, .80), (s * .3, 0, .72)], .010, 'U~cloth', .0026, 3, 1, toward=(-s, 0, 0))

@part('r_biker_thigh', 900)
def _(m):
    f = thigh(m, LEG7, lambda z: .004, fold=0, sq=1, low=-.215, hem=.0045)
    t = m.surface()
    m.strip(t, [(.3, 0, .04), (.3, 0, -.10), (.3, .0, -.205)], .010, 'U~cloth', .0026, 3, 1, toward=(-1, 0, 0))
    m.grid(lambda u, v: f(u, v * .06) + V((f(u, 0).x, f(u, 0).y, 0)).normalized() * .0025, 14, 1, 'U~cloth')

# ====================================================================== skirts: floor origin, from the waist (z ~ .93) down; the renderer swings them about (0, 0, .80)
def flare(m, prof, mat='T~cloth', nu=36, folds=0, deep=0.0, pleats=0, pdeep=0.0, seed=0.0, sq=.9, nv=None, inner=.5, hem=None, hem_r=.0055, wave=0.0):
    """a skirt shell through rows (z, half width, half depth, y) from the hem up to the waist.
    folds: soft folds that open towards the hem; pleats: knife pleats; wave: the hem goes up and down with the folds"""
    top, low = prof[-1][0], prof[0][0]
    nv = nv or len(prof) * 2
    def f(u, v, k=1.0):
        z, w, d, y = along(prof, v)
        h = sat((top - z) / (top - low))
        a = TAU * u
        r = 1.0
        if pleats:
            r += pdeep * h ** .85 * (1 if round(u * pleats * 2) % 2 else -1)
        if folds:
            r += deep * h ** 1.1 * (sin(a * folds + seed) * .75 + .45 * noise.noise(V((cos(a) * 2.5 + seed, sin(a) * 2.5, 0))))
        z += wave * h ** 2 * sin(a * folds + seed) if folds else 0
        return V((sgn(cos(a), sq) * w * r * k, y + sgn(sin(a), sq) * d * r * k, z))
    m.grid(f, nu, nv, mat)
    if inner:
        m.light = -.45
        m.grid(lambda u, v: f(1 - u, v * inner, .975), nu, max(2, round(nv * inner)), mat)
        m.light = 0
    if hem:
        m.tube([f(i / nu, 0) for i in range(nu)], hem_r, hem, 5, 1, closed=True)
    return f

def waistband(m, f, h=.034, mat='T~cloth', out=.005, nu=30):
    P = [f(i / nu, 1) for i in range(nu)]
    c = sum(P, V()) / nu
    def g(u, v):
        p = P[round(u * nu) % nu]
        o = V((p.x - c.x, p.y - c.y, 0)).normalized()
        return p + o * (out if 0 < v < 1 else out * .3) - V((0, 0, h * (1 - v) * 1.0)) + V((0, 0, .004 * v))
    m.grid(g, nu, 3, mat)
    m.grid(lambda u, v: g(u, 3 / 3) * 1.0 if False else V((g(1 - u, 1).x * (1 - .04 * v), g(1 - u, 1).y * (1 - .04 * v), g(1 - u, 1).z)), nu, 1, mat) if False else None
    return g

@part('r_miniskirt_skirt', 2400)                         # leather mini: U = belt and stitching
def _(m):
    P = [(.615, .262, .212, 0), (.70, .249, .184, 0), (.80, .234, .152, 0), (.87, .217, .135, 0), (.925, .208, .129, 0)]
    f = flare(m, P, 'T~plain', 32, 5, .025, nv=8, seed=1.3, hem='T~plain', hem_r=.0045)
    t = m.surface()
    for u in (.08, .42, .58, .92):                       # panel seams
        seam(m, t, [f(u, 0) * 1.3, f(u, .5) * 1.3, f(u, 1) * 1.3], .0032, 'U~plain', .0, .0018, toward=None) if False else m.strip(t, [f(u, v / 4) for v in range(5)], .0028, 'U~plain', .0018, 2, 1)
    m.strip(t, [f(i / 32, .07) for i in range(32)], .0028, 'U~plain', .0018, 1, 1, closed=True)
    g = waistband(m, f, .030, 'U~plain', .007)
    c = f(0, 1)
    m.box(0, c.y + .012, .898, .046, .008, .038, SILVER, .003)
    m.box(0, c.y + .015, .902, .030, .008, .024, 'U~plain', .002)
    m.box(-.004, c.y + .018, .914, .020, .004, .004, SILVER, .001)
    b = f(.75, 1)
    m.tube([V((0, b.y - .004, .91)), V((0, f(.75, 0).y - .004, .64))], .0030, SILVER, 4, 1)        # zip at the back
    m.box(0, b.y - .010, .885, .010, .006, .024, SILVER, .002)

@part('r_pleated_skirt', 2400)                           # school skirt: knife pleats, U = waistband
def _(m):
    P = [(.555, .330, .290, 0), (.66, .292, .240, 0), (.78, .250, .180, 0), (.87, .222, .144, 0), (.925, .208, .130, 0)]
    f = flare(m, P, 'T~cloth', 40, pleats=20, pdeep=.050, nv=7, sq=.86, inner=.45)
    g = waistband(m, f, .032, 'U~cloth', .006)
    c = f(0, 1)
    m.lathe_y(.070, c.y + .010, .905, [(.0085, -.002), (.0090, .002), (.0065, .004), (.0001, .0038)], '#f4f4f2~plain', 10)
    m.light = -.25; m.tube([f(i / 40, 0) for i in range(40)], .0030, 'T~cloth', 4, 1, closed=True); m.light = 0

@part('r_longskirt_skirt', 2400)                         # boho maxi: three tiers with lace trims (U)
def _(m):
    P = [(.07, .50, .47, -.01), (.20, .45, .42, -.01), (.34, .39, .35, -.005), (.48, .34, .29, 0), (.62, .29, .23, 0), (.76, .245, .172, 0), (.86, .222, .142, 0), (.935, .208, .129, 0)]
    f = flare(m, P, 'T~cloth', 40, 13, .055, nv=14, seed=.6, inner=.35, wave=.012)
    t = m.surface()
    for v in (.33, .64):                                 # tier seams: gathered, with lace
        Q = [f(i / 48, v) for i in range(48)]
        m.tube([q + V((q.x, q.y, 0)).normalized() * (.004 + .003 * (i % 2)) for i, q in enumerate(Q)], .0060, 'T~cloth', 4, 1, closed=True)
        m.grid(lambda u, k: Q[round(u * 48) % 48] + V((Q[round(u * 48) % 48].x, Q[round(u * 48) % 48].y, 0)).normalized() * (.006 + .010 * k + .004 * (round(u * 48) % 2)) - V((0, 0, .030 * k)), 48, 1, 'U~cloth')
    Q = [f(i / 48, 0) for i in range(48)]
    m.grid(lambda u, k: Q[round(u * 48) % 48] + V((Q[round(u * 48) % 48].x, Q[round(u * 48) % 48].y, 0)).normalized() * (.002 + .008 * k + .006 * (round(u * 48) % 2)) - V((0, 0, .028 * k)), 48, 1, 'U~cloth')
    g = waistband(m, f, .028, 'T~cloth', .006)
    c = f(0, 1)
    for s in (-1, 1):                                    # a tie at the waist
        m.tube([(s * .010, c.y + .010, .915), (s * .026, c.y + .016, .86), (s * .018, c.y + .016, .78)], .0038, 'U~cloth', 4, 3)
        m.ball(s * .018, c.y + .016, .775, .008, 'S#c9a56a', 1)

@part('r_tutu_skirt', 2400)                              # tulle layers on a satin basque, U = waistband
def _(m):
    B = [(.765, .222, .150, 0), (.82, .224, .146, 0), (.88, .216, .136, 0), (.935, .207, .128, 0)]
    f = trunk(B)
    m.grid(f, 26, 4, 'T~plain', cap=(True, False))
    for k in range(4):                                   # each layer stands out a little lower and wider than the one above
        z, R = .840 - k * .028, .37 + k * .028
        seed = k * 1.7
        def lay(u, v, s=1.0, z=z, R=R, seed=seed):
            a = TAU * u
            r0x, r0y = .214, .140
            x, y = cos(a), sin(a)
            r = mix(1.0, R / .22, v)
            fl = .030 * v * sin(a * 23 + seed) + .012 * v * sin(a * 9 + seed * 2)
            return V((x * (r0x * r + fl), y * (r0y * r * 1.08 + fl), z - .040 * v ** 1.6 + .018 * v * sin(a * 23 + seed) + s * .0015))
        m.grid(lambda u, v: lay(u, v), 48, 2, 'T~cloth')
        m.light = -.12; m.grid(lambda u, v: lay(1 - u, v, -1), 48, 2, 'T~cloth'); m.light = 0
    g = waistband(m, f, .034, 'U~plain', .006)
    c = f(0, 1)
    bow(m, 0, c.y + .012, .905, .070, .046, 'U~plain', tails=.07)

@part('r_grass_skirt', 2400)                             # T = fresh grass, U = dry straw and the woven band
def _(m):
    R = m.rnd
    n = 58
    for i in range(n):
        a = TAU * (i + R.uniform(-.3, .3)) / n
        x, y = cos(a), sin(a)
        top = V((x * .222, y * .146, .885))
        L = R.uniform(.38, .44)
        out = R.uniform(.05, .09)
        tip = V((x * (.222 + out + .06), y * (.146 + out * 1.2 + .09), .885 - L))
        mid = (top + tip) / 2 + V((x * .015, y * .015, 0))
        ribbon(m, [top, mid, tip + V((R.uniform(-.01, .01), R.uniform(-.01, .01), 0))], [.030, .024, .006], (-y, x, 0), 'U~plain' if i % 4 == 2 else 'T~plain', 2)
    for i in range(n // 2):                              # an inner row, shorter, so the legs never show between the blades
        a = TAU * (i + .5) / (n // 2)
        x, y = cos(a), sin(a)
        top = V((x * .214, y * .140, .875))
        tip = V((x * .27, y * .22, .52))
        ribbon(m, [top, (top + tip) / 2, tip], [.050, .046, .02], (-y, x, 0), 'T~plain', 2)
    f = trunk([(.86, .226, .150, 0), (.905, .222, .145, 0)])
    m.grid(lambda u, v: f(u, v) + V((0, 0, .004 * sin(u * TAU * 30))), 30, 2, 'U~plain')
    for z in (.868, .896):
        m.light = -.2; m.tube(hoop(f, (z - .86) / .045, 30, .003), .0030, 'U~plain', 3, 1, closed=True); m.light = 0
    for a, c in ((.15, 'S#ff6ec7'), (.42, 'S#fde047'), (-.20, 'S#ffffff')):      # three flowers on the band
        p = f(a, .5)
        o = V((p.x, p.y, 0)).normalized()
        for k in range(5):
            b = TAU * k / 5
            q = p + o * .010 + V((-o.y, o.x, 0)) * cos(b) * .016 + V((0, 0, sin(b) * .016))
            m.ball(q.x, q.y, q.z, .011, c, 1, 1, 1, 1)
        m.ball(p.x + o.x * .016, p.y + o.y * .016, p.z, .007, 'S#f59e0b', 1)

@part('r_kilt_skirt', 2400)                              # tartan kilt: pleated behind, flat apron in front, U = fringe and straps, a kilt pin
def _(m):
    P = [(.475, .272, .218, 0), (.60, .258, .195, 0), (.74, .240, .160, 0), (.85, .222, .140, 0), (.932, .209, .130, 0)]
    def pl(u):                                           # pleats only behind
        a = TAU * u
        return 1 if sin(a) < -.05 else 0
    top, low = P[-1][0], P[0][0]
    def f(u, v, k=1.0):
        z, w, d, y = along(P, v)
        h = sat((top - z) / (top - low))
        a = TAU * u
        r = 1 + (.040 * h ** .7 * (1 if round(u * 44) % 2 else -1)) * pl(u)
        return V((sgn(cos(a), .9) * w * r * k, y + sgn(sin(a), .9) * d * r * k, z))
    m.grid(f, 44, 8, 'T~cloth')
    m.light = -.45; m.grid(lambda u, v: f(1 - u, v * .45, .975), 44, 3, 'T~cloth'); m.light = 0
    def apron(u, v):                                     # the over-apron, its edge on the right front
        a = TAU * mix(-.10, .17, u)
        z, w, d, y = along(P, v)
        return V((sgn(cos(a), .9) * (w + .006), y + sgn(sin(a), .9) * (d + .006), z))
    m.grid(apron, 12, 8, 'T~cloth', closed=False)
    t = m.surface()
    E = [apron(0, j / 8) for j in range(9)]
    m.tube(E, .0035, 'T~cloth', 4, 1)
    for j in range(24):                                  # the fringe down the apron's edge
        p = apron(0, j / 24)
        m.tube([p, p + V((.003, .0035, -.020))], .0022, 'U~cloth', 3, 1)
    g = waistband(m, f, .030, 'T~cloth', .008)
    p = apron(.25, .12)
    m.tube([p + V((0, .010, .055)), p + V((-.006, .010, -.010))], .0030, SILVER, 5, 1)        # the kilt pin
    m.ball(p.x - .006, p.y + .012, p.z - .014, .0075, 'S#7b2cff', 1)
    m.ball(p.x, p.y + .010, p.z + .058, .0045, SILVER, 0)
    for z in (.905, .880):                               # straps and buckles on the left hip
        q = f(.36, (z - low) / (top - low))
        o = V((q.x, q.y, 0)).normalized()
        m.box(q.x + o.x * .010, q.y + o.y * .010, z - .009, .050, .006, .012, 'U~plain', .002, rz=math.atan2(o.y, o.x) + pi / 2)
        m.box(q.x + o.x * .013, q.y + o.y * .013, z - .010, .014, .005, .016, SILVER, .002, rz=math.atan2(o.y, o.x) + pi / 2)
    m.tube([f(i / 44, 0) for i in range(44)], .0030, 'T~cloth', 4, 1, closed=True)

@part('r_pencil_skirt', 2400)                            # pencil skirt to the knee, back vent, U = a thin belt
def _(m):
    P = [(.455, .196, .140, -.004), (.56, .214, .148, -.004), (.68, .230, .154, -.002), (.78, .236, .154, 0), (.86, .224, .142, 0), (.945, .206, .128, 0)]
    f = flare(m, P, 'T~cloth', 34, 6, .012, nv=10, seed=2.2, inner=.3, sq=.88)
    t = m.surface()
    m.light = -.6; m.strip(t, [f(.75, 0), f(.75, .08), f(.75, .17)], .010, 'T~cloth', .0014, 2, 1); m.light = 0        # the vent
    m.light = -.2; m.strip(t, [f(.75, .17), f(.75, .5), f(.75, 1)], .0022, 'T~cloth', .0014, 2, 1); m.light = 0
    for s in (-1, 1):                                    # darts
        m.light = -.18; m.strip(t, [f(.25 + s * .17, 1), f(.25 + s * .17, .82)], .003, 'T~cloth', .0014, 2, 1); m.light = 0
    m.light = -.1; m.tube([f(i / 34, 0) for i in range(34)], .0035, 'T~cloth', 4, 1, closed=True); m.light = 0
    P2 = [f(i / 34, .965) for i in range(34)]
    c = sum(P2, V()) / 34
    m.grid(lambda u, v: P2[round(u * 34) % 34] + (P2[round(u * 34) % 34] - c).normalized() * .006 * V((1, 1, 0)).length * .7 + V((0, 0, (v - .5) * .020)), 34, 1, 'U~plain')
    q = f(0, .965)
    m.box(0, q.y + .009, q.z - .013, .030, .006, .026, GOLD, .003)
    m.box(0, q.y + .012, q.z - .008, .018, .006, .016, 'U~plain', .002)

@part('r_ballskirt_skirt', 2400)                         # ballgown: a full bell to the floor, a draped overskirt, U = gold trims
def _(m):
    P = [(.018, .700, .660, -.03), (.16, .640, .600, -.025), (.34, .540, .500, -.015), (.52, .430, .390, -.005), (.68, .330, .280, 0), (.80, .262, .196, 0), (.88, .224, .146, 0), (.945, .207, .128, 0)]
    f = flare(m, P, 'T~cloth', 40, 11, .060, nv=12, seed=.4, inner=.25, wave=.010)
    m.tube([f(i / 40, 0) + V((0, 0, .006)) for i in range(40)], .0090, 'U~plain', 5, 1, closed=True)
    O = [(.40, .555, .515, -.012), (.52, .460, .420, -.004), (.66, .360, .310, 0), (.79, .278, .210, 0), (.88, .232, .152, 0), (.945, .212, .132, 0)]
    def over(u, v):                                      # the overskirt hangs in five swags, caught up between them
        a = TAU * u
        sc = abs(sin(a * 2.5))
        z, w, d, y = along(O, v)
        lift = (1 - v) * .16 * (1 - sc) ** 2
        k = 1 + .018 * (1 - v)
        return V((sgn(cos(a), .9) * w * k, y + sgn(sin(a), .9) * d * k, z + lift + (1 - v) * .03 * (1 - sc)))
    m.grid(over, 40, 6, 'T~cloth')
    m.light = -.45; m.grid(lambda u, v: over(1 - u, v * .4) * .985, 40, 2, 'T~cloth'); m.light = 0
    m.tube([over(i / 40, 0) for i in range(40)], .0070, 'U~plain', 5, 1, closed=True)
    for k in range(5):                                   # a gold rosette where each swag is caught up
        u = (k + .5) / 5 / 1.0
        u = (k * 2 + 1) / 10 + .0
        a = TAU * u
        p = over(u + .0, 0)
        p = over((k / 5) + .2 * 0, .0)
    for k in range(5):
        u = k / 2.5 / TAU * pi if False else (k / 5)
        p = over(u, 0)
        o = V((p.x, p.y, 0)).normalized()
        m.ball(p.x + o.x * .010, p.y + o.y * .010, p.z + .004, .020, 'U~plain', 1, 1, 1, 1, rough=.25)
    g = waistband(m, f, .030, 'U~plain', .010)
