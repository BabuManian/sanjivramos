"""The fighters of Stick Clash (pack 'stick'): slim round limbs that hang down from their joint, front +Y. 1 unit = 1 m.
T = body colour, U = headband colour (wraps, belt, trim). Lengths that sj-clash relies on: upper arm .36, forearm .27, thigh .48, shin .395, trunk .70, sole .085 under the ankle."""
from lib import model, TAU
from props_cars import both
from props_gear import mix
from props_tools import solid
import math

cos, sin, pi = math.cos, math.sin, math.pi
WRAP, INK, STEEL = 'UR', 'S#0b0f19', 'M#c8cfda'

def part(name, tris=1500, angle=42):
    return model('stick', name, angle=angle, ground=False, max_tris=tris, exact=True)

def rod(m, rows, mat='T', seg=14, cap=(True, True), sq=1.0):
    """a round body through rows of (z, half width, half depth, shift forward), lowest first; sq < 1 makes it boxier"""
    p = lambda v: math.copysign(abs(v) ** sq, v)
    solid(m, [[(p(cos(TAU * k / seg)) * w, y + p(sin(TAU * k / seg)) * d, z) for k in range(seg)] for z, w, d, y in rows], mat, cap)

def bone(m, L, prof, mat='T', seg=14):
    """a limb of length L below the origin with two round ends; prof: (share of the length, radius, shift forward), top first"""
    (_, r0, y0), (_, r1, y1) = prof[0], prof[-1]
    A = (.25, .60, .95, 1.25)
    rod(m, [(-L - r1 * cos(a), r1 * sin(a), r1 * sin(a), y1) for a in A] + [(-t * L, r, r, y) for t, r, y in reversed(prof)] + [(r0 * cos(a), r0 * sin(a), r0 * sin(a), y0) for a in reversed(A)], mat, seg)

def wraps(m, L, prof, t0, t1, n, mat=WRAP):
    """a bandage round a limb"""
    for i in range(n):
        t = mix(t0, t1, i / max(1, n - 1)); k = next(j for j in range(1, len(prof)) if prof[j][0] >= t - 1e-6); a, b = prof[k - 1], prof[k]
        f = (t - a[0]) / (b[0] - a[0]); r, y = mix(a[1], b[1], f), mix(a[2], b[2], f)
        with m.at(0, y, -t * L, rx=.20 if i % 2 else -.16, ry=.12 if i % 2 else -.14):
            m.lathe([(r - .003, -.021), (r + .0045, -.018), (r + .0062, 0), (r + .0045, .018), (r - .003, .021)], mat, 16)

UPPER = [(0, .060, 0), (.18, .062, .002), (.42, .055, .006), (.70, .046, .003), (1, .042, 0)]
FORE = [(0, .043, 0), (.18, .050, .002), (.40, .047, .002), (.75, .037, 0), (1, .034, 0)]
THIGH = [(0, .078, 0), (.16, .082, .004), (.42, .074, .010), (.75, .059, .004), (1, .053, 0)]
SHIN = [(0, .054, .002), (.14, .056, -.004), (.32, .060, -.012), (.60, .046, -.006), (1, .036, 0)]

@part('s_upper', 700)
def _(m): bone(m, .36, UPPER)

@part('s_fore', 1500)
def _(m):
    bone(m, .27, FORE); wraps(m, .27, FORE, .42, .98, 6)

@part('s_thigh', 700)
def _(m): bone(m, .48, THIGH, seg=16)

@part('s_shin', 1500)
def _(m):
    bone(m, .395, SHIN); wraps(m, .395, SHIN, .62, .97, 6)

@part('s_fist', 1300, 50)
def _(m):
    """a closed hand under the wrist, right side; the thumb points forward"""
    m.lathe([(.030, .012), (.036, .002), (.037, -.016), (.033, -.030)], WRAP, 14)
    m.box(.002, 0, -.092, .060, .098, .072, 'T', .020)
    for k in range(4):
        y = .040 - k * .0265
        m.tube([(.026, y, -.066), (.031, y, -.096), (.008, y, -.122), (-.026, y, -.112), (-.034, y, -.082)], [.0150, .0165, .0162, .0150, .0110], 'T', 8, 2)
    m.tube([(-.004, .050, -.034), (-.030, .064, -.058), (-.046, .046, -.086)], [.0175, .0175, .0135], 'T', 8, 2)
    with m.at(0, 0, -.056, ry=.10): m.lathe([(.030, -.012), (.0455, -.010), (.047, 0), (.0455, .010), (.030, .012)], WRAP, 14)

@part('s_foot', 1200, 50)
def _(m):
    """a fighting shoe, the ankle is the origin and the sole lies at -.085"""
    ring = lambda w, a, b, n=14: [(math.copysign(abs(cos(TAU * k / n)) ** .75, cos(TAU * k / n)) * w, mix(a, b, .5 + .5 * math.copysign(abs(sin(TAU * k / n)) ** .8, sin(TAU * k / n)))) for k in range(n)]
    S = [(-.078, .022, -.062, .000), (-.070, .036, -.076, .018), (-.040, .045, -.078, .030), (.005, .047, -.078, .022), (.060, .050, -.078, -.010), (.110, .052, -.078, -.026), (.150, .044, -.076, -.034), (.170, .026, -.068, -.044)]
    solid(m, [[(x, y, z) for x, z in ring(w, a, b)][::-1] for y, w, a, b in S], 'T')
    solid(m, [[(x * 1.07, y * 1.03, z) for x, z in ring(w, -.085, -.066, 14)][::-1] for y, w, a, b in S], 'UR')
    m.lathe([(.034, .052), (.043, .048), (.045, .030), (.043, .012), (.034, .008)], WRAP, 14)
    for y, z, w in ((.040, .006, .030), (.075, -.012, .033)): m.tube([(-w, y - .012, z - .030), (-w * .55, y, z), (0, y + .004, z + .005), (w * .55, y, z), (w, y - .012, z - .030)], .0052, WRAP, 6, 2)

@part('s_trunk', 3000, 44)
def _(m):
    """from the hips (origin) up to the neck at .70 and on into the head"""
    rod(m, [(-.105, .050, .050, 0), (-.085, .088, .074, -.004), (-.030, .110, .086, -.006), (.045, .100, .078, 0), (.130, .086, .068, .004), (.230, .096, .074, .006), (.340, .122, .088, .008), (.450, .146, .096, .006),
            (.545, .160, .092, .000), (.610, .142, .076, -.006), (.655, .088, .060, -.006), (.690, .054, .050, -.002), (.760, .049, .047, .004), (.835, .052, .050, .008)], 'T', 24, sq=.86)
    both(lambda s: m.ball(s * .160, -.002, .590, .066, 'T', 2))                                                             # shoulders
    t = m.surface()
    for s in (1, -1):                                                                                                        # the collar of a fighting jacket, crossing over the chest
        m.strip(t, [(s * .062, .02, .672), (s * .070, .3, .560), (s * .030, .3, .400), (-s * .030, .3, .260), (-s * .072, .3, .130)], .030, WRAP, .006 + .003 * s, 5, 2)
        m.strip(t, [(s * .062, .02, .672), (s * .030, -.3, .664), (0, -.3, .660)], .030, WRAP, .006, 4, 2)
    m.strip(t, [(0, -.3, .60), (0, -.3, .42), (0, -.3, .20)], .012, 'T', -.004, 5, 1)
    ring = lambda k, dz, a: (cos(a) * (.094 + k), sin(a) * (.074 + k) + .001, .078 + dz + .006 * sin(a * 2))
    m.grid(lambda u, v: ring(.006 + .008 * sin(pi * v), mix(-.030, .030, v), u * TAU), 24, 4, WRAP)                          # belt
    m.ball(.012, .094, .076, .026, WRAP, 2, sx=1.25, sy=.75, sz=1)
    for x, l, k in ((.030, .25, .30), (-.012, .21, -.14)):
        m.grid(lambda u, v, x=x, l=l, k=k: (x + k * .30 * (1 - v) + (u - .5) * .040, .096 + .030 * sin((1 - v) * 2.4) + .004 * cos(u * pi), .070 - l * (1 - v)), 3, 6, WRAP, closed=False)
        m.grid(lambda u, v, x=x, l=l, k=k: (x + k * .30 * (1 - v) - (u - .5) * .040, .092 + .030 * sin((1 - v) * 2.4) + .004 * cos(u * pi), .070 - l * (1 - v)), 3, 6, WRAP, closed=False)

R = .186
def skull(a, e, out=0.0):
    """a point of the head: a = angle from the front, e = height angle"""
    chin = 1 - .16 * max(0, -sin(e)) ** 1.6
    return (sin(a) * cos(e) * (R * .95 + out) * chin, cos(a) * cos(e) * (R + out) * (chin if cos(a) < 0 else 1 - .06 * max(0, -sin(e))), sin(e) * (R * 1.06 + out))

@part('s_head', 1500, 50)
def _(m):
    m.grid(lambda u, v: skull(-u * TAU, mix(-1.50, 1.50, v)), 26, 16, 'TS', cap=(True, True))
    for s in (1, -1):                                                                                                       # angry eyes
        pts = [(-.052, .030), (-.020, .012), (.020, -.004), (.044, -.010), (.036, -.036), (.008, -.050), (-.028, -.040), (-.050, -.012)]
        P = [skull(s * (.40 - x / R), z / R - .02, .0060) for x, z in pts]
        F = [tuple(range(8)) if s < 0 else tuple(range(8))[::-1]]
        m.raw(P, F, INK); m.ball(*skull(s * .43, -.03, .0045), .0085, 'G#ffffff', 1)

def band(m, z0, z1, mat, out=.007, n=30):
    e0, e1 = z0 / R, z1 / R
    m.grid(lambda u, v: skull(-u * TAU, mix(e0, e1, v) + .02 * sin(u * TAU), out * (.4 + 1.0 * sin(pi * mix(.12, .88, v)))), n, 4, mat)

def tails(m, z, mat, L=.30):
    m.ball(0, -R - .012, z, .024, mat, 2, sx=1.2, sy=.8)
    for s, l, k in ((1, L, .10), (-1, L * .84, -.07)):
        for f in (1, -1):
            m.grid(lambda u, v: (k * (1 - v) + s * .012 + f * (u - .5) * .040 * (.8 + .3 * (1 - v)), -R - .014 - l * (1 - v) * .82, z + .034 * sin((1 - v) * 5.2 + s) - l * .42 * (1 - v) ** 1.5 + f * .0014), 2, 10, mat, closed=False)

@part('s_band', 1100, 50)
def _(m):
    """headband with a steel plate"""
    band(m, .055, .098, WRAP); tails(m, .070, WRAP)

@part('s_blindfold', 1300, 50)
def _(m):
    band(m, -.040, .046, WRAP, .008); band(m, -.004, .012, WRAP, .012); tails(m, .004, WRAP, .36)

@part('s_hair', 2200, 50)
def _(m):
    """a white shock of hair"""
    rnd = m.rnd
    m.grid(lambda u, v: skull(-u * TAU, mix(.52 + .30 * cos(u * TAU), 1.5, v), .010), 22, 6, 'T', cap=(False, True))
    for i in range(34):
        a, e = i * 2.39996, mix(.55, 1.42, ((i * .618) % 1) ** .8); p = skull(a, e, .002); l = mix(.085, .135, rnd.random()); lift = .035 + .05 * sin(e)
        d = (sin(a) * cos(e), cos(a) * cos(e) - .25, sin(e) * .8); q = tuple(p[k] + d[k] * l * .55 + (0, -.012, .010)[k] for k in range(3)); r = tuple(p[k] + d[k] * l + (0, -.030, lift - .02)[k] for k in range(3))
        m.tube([p, q, r], [.030, .021, .002], 'T', 6, 2)

@part('s_horns', 700, 50)
def _(m):
    both(lambda s: m.tube([(s * .105, .070, .135), (s * .165, .105, .200), (s * .185, .085, .285), (s * .150, .040, .350)], [.036, .030, .019, .002], 'US', 10, 4))
    for i in range(3): both(lambda s: m.cone(s * .03 * (i > 0), -.06 - i * .05, .185 - i * .030, .020, .060, 'US', 8))

@part('s_visor', 900, 45)
def _(m):
    """a glowing glass over the eyes"""
    f = lambda u, v, o: skull(mix(1.30, -1.30, u), mix(-.22, .30, v) + .10 * abs(u * 2 - 1) * (v - .3), .012 + o + .010 * sin(pi * v))
    m.grid(lambda u, v: f(u, v, 0), 22, 4, 'GT', closed=False)
    m.tube([f(i / 22, 0, .001) for i in range(23)] + [f(1 - i / 22, 1, .001) for i in range(23)], .0065, '#111827~plain', 6, 1, closed=True, soft=False)
    band(m, .010, .046, '#111827~cloth', .004)

@part('s_scarf', 1500, 50)
def _(m):
    """round the neck, two ends blowing back; the origin is the neck joint"""
    for z, r, w in ((.030, .076, .030), (.066, .070, .027)): m.torus(0, .004, z, r, w, WRAP, 22, 10)
    for s, l in ((1, .52), (-1, .42)):
        for f in (1, -1):
            m.grid(lambda u, v: (s * (.030 + .10 * (1 - v)) + f * (u - .5) * mix(.085, .060, v), -.070 - l * (1 - v), .060 + .040 * sin((1 - v) * 6 + s) - .30 * l * (1 - v) ** 2 + f * .0016), 3, 12, WRAP, closed=False)

@part('s_mohawk', 1100, 50)
def _(m):
    """a crest of flame, T = colour"""
    for i in range(9):
        e = mix(.42, 2.55, i / 8); y, z = cos(e), sin(e); h = .115 + .055 * sin(i / 8 * pi)
        m.tube([(0, y * R * .93, z * R * .98), (.010 * (-1) ** i, y * (R + h * .55), z * (R + h * .55) + .010), (0, y * (R + h * .8) - h * .45, z * (R + h * .9) + h * .22)], [.040, .031, .002], 'GT' if i % 2 else 'TS', 8, 3)

@part('s_topknot', 1100, 50)
def _(m):
    """black hair tied up, and an eyepatch"""
    m.grid(lambda u, v: skull(-u * TAU, mix(.42 + .34 * cos(u * TAU), 1.5, v), .010), 24, 7, 'S#14161d', cap=(False, True))
    m.lathe([(.020, .188), (.030, .196), (.030, .214), (.020, .222)], 'M#d4a72c', 12, 0, -.05); m.tube([(0, -.05, .205), (0, -.075, .262), (0, -.150, .285), (0, -.215, .235)], [.022, .036, .030, .003], 'S#14161d', 10, 4)
    P = [skull(-.42 + .24 * cos(TAU * k / 14), .02 + .27 * sin(TAU * k / 14), .009) for k in range(14)]; m.raw(P, [tuple(range(14))[::-1]], '#0b0f19~cloth')
    m.tube([skull(-.42 + .5 * i / 9 * -1.0, .10 + .06 * i / 9, .006) for i in range(10)], .0055, '#0b0f19~cloth', 5, 1, soft=False); m.tube([skull(-.30 + i / 11 * 2.9, .20 + .50 * sin(i / 11 * 1.6), .007) for i in range(12)], .0055, '#0b0f19~cloth', 5, 1, soft=False)

@part('s_glove', 900, 60)
def _(m):
    """a boxing glove instead of the fist"""
    m.lathe([(.040, .040), (.050, .034), (.052, -.010), (.046, -.022)], '#f8fafc~cloth', 16)
    with m.at(0, .008, -.092): m.ball(0, 0, 0, .078, 'US', 3, sx=.86, sy=1.02, sz=1.05)
    with m.at(-.046, .046, -.066, rx=.5): m.ball(0, 0, 0, .036, 'US', 2, sx=.9, sy=.9, sz=1.5)
    m.torus(.0, .008, -.092, .0790, .0030, '#7f1d1d~plain', 24, 5, axis='x')

@part('s_wings', 700, 50)
def _(m):
    """little wings on the outside of an ankle"""
    for k, (l, a) in enumerate(((.17, .55), (.145, .25), (.115, -.05))):
        with m.at(.042, -.02, .030 - k * .022, rx=a): m.loft([(-l, [(-.002, 0), (.002, 0), (.002, .006), (-.002, .006)]), (-l * .6, [(-.004, -.006), (.004, -.006), (.004, .026), (-.004, .026)]), (0, [(-.005, -.010), (.005, -.010), (.005, .020), (-.005, .020)])], 'S#f8fafc' if k % 2 == 0 else 'US', soft=False)

@part('s_katana', 1300, 34)
def _(m):
    """the hand is the origin, the blade is 1 long and points forward. T = steel, U = cutting edge"""
    Y = [(y, .040 * y * y, .021 if y < .9 else .021 * (1 - y) / .1 + .001) for y in (.05, .30, .55, .78, .92, 1)]
    solid(m, [[(-.0045, y, c), (.0045, y, c), (.0012, y, c + w), (-.0012, y, c + w)][::-1] for y, c, w in Y], 'TM')
    solid(m, [[(.0045, y, c), (-.0045, y, c), (0, y, c - w)][::-1] for y, c, w in Y], 'US')
    m.cyl(0, .044, 0, .043, .010, 'M#d4a72c', 20, axis='y'); m.cyl(0, .052, 0, .024, .014, 'M#8a6a1c', 12, axis='y')
    m.tube([(0, .040, 0), (0, -.10, -.002), (0, -.24, -.010)], [.0165, .0150, .0165], '#14161d~cloth', 10, 3)
    for i in range(7):
        for s in (1, -1): m.tube([(s * .0165, .020 - i * .036, -.012), (s * .0190, .002 - i * .036, 0), (s * .0165, -.016 - i * .036, .012)], .0040, WRAP, 5, 1)
    m.ball(0, -.247, -.010, .020, 'M#d4a72c', 2, sy=.6)

@part('s_wave', 900, 30)
def _(m):
    """a flying cut: a crescent that stands upright and faces forward. T = body, U = glowing edge"""
    n = 18
    for f in (1, -1):
        m.grid(lambda u, v: (lambda a, k: (sin(a) * mix(.98, .62 + .36 * abs(a / 1.25) ** 2, k), f * .055 * sin(pi * k) * cos(a / 1.25 * pi / 2), cos(a) * mix(.98, .62 + .36 * abs(a / 1.25) ** 2, k) - .55))(mix(-1.25, 1.25, v), u if f < 0 else 1 - u), 4, n, 'S#0a0a0d', closed=False)
    m.tube([(sin(a) * .985, 0, cos(a) * .985 - .55) for a in [mix(-1.25, 1.25, i / n) for i in range(n + 1)]], [.004, .022, .034, .040, .034, .022, .004], 'G#ff3020', 6, 1)

@part('s_orb', 1100, 60)
def _(m):
    """a fireball of radius .5, tail at the back: a white-hot core seen between coloured streaks. T = colour"""
    m.ball(0, .03, 0, .36, 'G#fff7d6', 3)
    for i in range(9):
        a = i / 9 * TAU; p = lambda t, r, y: (cos(a + t) * r, y, sin(a + t) * r)
        m.tube([p(0, .07, .42), p(.35, .30, .27), p(.8, .39, .02), p(1.25, .30, -.24), p(1.6, .17 + .05 * (i % 3), -.52), p(1.9, .10 + .06 * (i % 3), -.78 - .08 * (i % 2))], [.03, .065, .085, .075, .04, .002], 'GT', 6, 2)

@part('s_flame', 900, 60)
def _(m):
    """a tongue of fire, 1 high, foot at the origin: pale at the foot, orange, then red tips"""
    for i in range(7):
        a = i / 7 * TAU; c, s, h = cos(a), sin(a), (1.0, .66, .84, .58, .92, .72, .5)[i]; q = 0 if not i else 1
        P = [(c * .12 * q, s * .12 * q, 0), (c * .21 * q - s * .04, s * .21 * q + c * .04, h * .28), (c * .15 * q - s * .10, s * .15 * q + c * .10, h * .58), (c * .13 * q - s * .03, s * .13 * q + c * .03, h * .80), (c * .16 * q + s * .03, s * .16 * q - c * .03, h)]
        for (j, k, r0, r1, col) in ((0, 1, .075, .098, 'G#ffe58a'), (1, 2, .098, .070, 'G#ffab2e'), (2, 3, .070, .036, 'G#ff7a1c'), (3, 4, .036, .002, 'G#e8420e')): m.tube([P[j], P[k]], [r0, r1], col, 7, 1)
