"""People: the player figure in parts, put together and moved by person() in gl3d.js. Nose to +Y, sizes in metres.
Head parts have their origin in the middle of the head, body parts on the floor, arms at the shoulder, legs at the hip.
The two colours the engine passes are T and U; what they mean stands next to each part. Left arms, legs, shoes and eyes are the mirrored model ('name~')."""
from lib import model, TAU
from mathutils import Vector, noise
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
sgn = lambda v, e: math.copysign(abs(v) ** e, v)

def wrap_part(pack):
    """@part(...) for another pack: near = trimmings this thin cast no shadow"""
    def deco(name, tris, angle=50, clean=True, near=.009):
        def make(fn):
            def run(m):
                m.clean, m.near = clean, near
                fn(m)
            return model(pack, name, angle=angle, ground=False, max_tris=tris, exact=True)(run)
        return make
    return deco

def part(name, tris, angle=60, clean=True):
    def deco(fn):
        def run(m):
            m.clean, m.near = clean, .013
            fn(m)
        return model('people', name, angle=angle, ground=False, max_tris=tris, exact=True)(run)
    return deco

# ====================================================================== head
SK = 'TR~plain'
def skull(q):
    """head, nose, cheeks and chin as soft lumps, melted together afterwards"""
    q.ball(0, -.012, .040, .200, SK, 3, 1.03, 1.0, .97)
    q.ball(0, .018, -.066, .155, SK, 3, 1.09, 1.0, .92)
    q.ball(0, .078, -.146, .058, SK, 2, 1.30, 1, .85)
    q.tube([(0, -.028, -.12), (0, -.026, -.225), (0, -.014, -.33)], [.080, .079, .060], SK, 12, 3)
    q.ball(0, .186, -.036, .0230, SK, 2, 1.05, 1, .95); q.tube([(0, .172, .03), (0, .183, -.03)], [.010, .016], SK, 6, 1)      # nose
    for s in (-1, 1):
        q.ball(s * .100, .086, -.066, .062, SK, 2, 1.1, 1, .95)

_face = []
def face(m):
    """the skin of the head, made once for everything that lies on it"""
    if not _face:
        _face.append(m._part(lambda q: q.fuse(skull, SK, .0115, 6, 3200)).surface())
    return _face[0]

def on(t, x, z, lift=0.0):
    """the place on the face straight behind (x, z), and which way the skin looks there"""
    hit, n = t.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)))[:2]
    if hit is None:
        hit, n = t.find_nearest(Vector((x, .1, z)))[:2]
    n = -n if n.y < 0 else n
    return hit + n * lift, n

def mark(m, t, pts, mat, lift=.003, fine=.02, o=(0, 1, 0)):
    """a shape painted on the front of a surface: pts (x, z), in either direction round"""
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    m.decal(t, o, (-1, 0, 0), (0, 0, 1), [(-x, z) for x, z in (pts if a < 0 else pts[::-1])], mat, lift, fine)

def oval(cx, cz, rx, rz, n=14, turn=0.0):
    return [(cx + cos(TAU * i / n) * rx * cos(turn) - sin(TAU * i / n) * rz * sin(turn), cz + cos(TAU * i / n) * rx * sin(turn) + sin(TAU * i / n) * rz * cos(turn)) for i in range(n)]

def star(cx, cz, r, k=.45, n=5, turn=0.0):
    return [(cx + sin(turn + pi * i / n) * (r if i % 2 == 0 else r * k), cz + cos(turn + pi * i / n) * (r if i % 2 == 0 else r * k)) for i in range(2 * n)]

def heart(cx, cz, r, n=18):
    return [(cx + r * .062 * 16 * sin(a) ** 3, cz + r * .062 * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a) + 2)) for a in (TAU * i / n for i in range(n))]

@part('p_head', 2450)                                    # T = skin
def _(m):
    m.fuse(skull, SK, .0115, 6, 1750)
    for s in (-1, 1):                                    # ears: the rim, the bowl inside, the lobe
        with m.at(s * .200, -.020, -.002, rz=-s * .30):
            R = [(s * .004, .024, -.040), (s * .014, .028, -.012), (s * .020, .020, .026), (s * .024, -.004, .044), (s * .024, -.026, .030), (s * .020, -.032, .002), (s * .013, -.018, -.030), (s * .006, .000, -.040), (s * .000, .014, -.036)]
            m.tube(R, [.006, .009, .010, .0105, .0105, .010, .0110, .0120, .008], SK, 6, 2)
            m.light = -.14; m.ball(s * .006, -.003, .000, .036, SK, 1, .42, .85, 1.18); m.light = 0
A, B, C = .046, .020, .058                               # an eye: half width, bulge, half height
def dome(x, z, lift=0.0, k=1.0):
    return (x, B * k * sqrt(max(0, 1 - (x / A / k) ** 2 - (z / C / k) ** 2)) - .004 + lift, z)

def disc(m, cx, cz, rx, rz, mat, lift=0.0, seg=14, rings=(1,), k=1.0):
    V, F = [dome(cx, cz, lift, k)], []
    for r in rings:
        V += [dome(cx + cos(TAU * i / seg) * rx * r, cz + sin(TAU * i / seg) * rz * r, lift, k) for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        F.append((0, 1 + j, 1 + i))
        for r in range(len(rings) - 1):
            a, b = 1 + r * seg, 1 + (r + 1) * seg
            F.append((a + i, a + j, b + j, b + i))
    m.raw(V, F, mat)

def eyeball(m, lid=.70, tilt=0.0, iris=1.0, pupil='round', size=1.0, white='S#fbfcff', col='TS', shine=1.0):
    """T = iris, U = skin of the lid"""
    t = face(m)
    p, n = on(t, .084, .018)
    with m.at(p.x, p.y, p.z, rz=-math.atan2(n.x, n.y), s=size):
        disc(m, 0, 0, A * .995, C * .995, white, 0, 18, (.55, .86, 1))
        m.light = -.42; disc(m, -.004, -.001, .0335 * iris, .0440 * iris, col, .0010); m.light = 0
        disc(m, -.004, -.001, .0290 * iris, .0390 * iris, col, .0018, 14, (.6, 1))
        if pupil == 'cat':
            disc(m, -.004, -.001, .0070, .0350, 'S#07070b', .0030, 10)
        else:
            disc(m, -.004, -.001, .0165 * iris, .0235 * iris, 'S#07070b', .0030, 12)
        disc(m, .0085, .0165, .0092 * shine, .0108 * shine, 'G#ffffff', .0046, 9); disc(m, -.0150, -.0180, .0046 * shine, .0052 * shine, 'G#ffffff', .0046, 6)
        if shine > 1:
            disc(m, .0100, -.0170, .0050, .0055, 'G#ffffff', .0046, 6)
        if lid < 1:                                      # the upper lid and its lashes
            K = 1.10
            def shell(u, v, out=0.0):
                X = 1 - 2 * u
                top = sqrt(max(0, 1 - X * X))
                e = max(-top, min(top, lid + tilt * X))
                Z = e + (top - e) * v
                return (A * K * X, B * K * 1.14 * sqrt(max(0, 1 - X * X - Z * Z)) - .004 + out, C * K * Z)
            m.grid(shell, 12, 3, 'U~plain', closed=False)
            m.tube([shell(.06 + .88 * i / 10, 0, .0012) for i in range(11)], [.0018, .0040, .0046, .0046, .0046, .0046, .0046, .0046, .0046, .0040, .0018], '#1c1512~plain', 5, 1)

def lidline(m, pts, r=.0058, mat='#1c1512~plain'):
    t = face(m)
    m.tube([on(t, x, z, .0025)[0] for x, z in pts], [r * .45] + [r] * (len(pts) - 2) + [r * .45], mat, 5, 2)

@part('p_eye0', 420)
def _(m): eyeball(m)
@part('p_eye1', 140)                                     # happy: ^
def _(m): lidline(m, [(.084 + x, .004 + .034 * (1 - (x / .043) ** 2)) for x in (-.043, -.030, -.015, 0, .015, .030, .043)], .0068)
@part('p_eye2', 420)
def _(m): eyeball(m, .02)
@part('p_eye3', 420)
def _(m): eyeball(m, 1, iris=.80, size=1.13)
@part('p_eye5', 420)
def _(m): eyeball(m, .42, .22)
@part('p_eye6', 420)
def _(m):
    t = face(m)
    mark(m, t, star(.084, .016, .064, .50), '#a8790a~plain', .004, .03); mark(m, t, star(.084, .018, .053, .50), 'S#facc15', .012, .03); mark(m, t, oval(.072, .034, .008, .006, 7), 'G#ffffff', .016, 0)
@part('p_eye7', 420)
def _(m):
    t = face(m)
    mark(m, t, heart(.084, .010, .062), '#8f1414~plain', .004, .03); mark(m, t, heart(.084, .012, .051), 'S#ef4444', .012, .03); mark(m, t, oval(.066, .034, .009, .006, 7, .6), 'G#ffffff', .016, 0)
@part('p_eye8', 420)
def _(m): eyeball(m, .52, .20, 1.12, 'cat', col='S#facc15')
@part('p_eye9', 420)
def _(m): eyeball(m, .22, .50)
@part('p_eye10', 180)                                    # closed, also used for blinking
def _(m):
    lidline(m, [(.084 + x, -.004 - .026 * (1 - (x / .045) ** 2)) for x in (-.045, -.030, -.015, 0, .015, .030, .045)])
    t = face(m)
    for x in (.024, .036, .046):
        a, b = on(t, .084 + x, -.004 - .026 * (1 - (x / .045) ** 2), .003)[0], on(t, .084 + x * 1.28, -.020 - .016 * (1 - (x / .045) ** 2), .006)[0]
        m.tube([a, b], [.0035, .001], '#1c1512~plain', 4, 1)
@part('p_eye11', 440)
def _(m): eyeball(m, .80, iris=1.18, size=1.10, shine=1.45)

def brow(m, a, b, c, r=.0100):
    """heights over the eye: inner end, middle, outer end; T = hair"""
    t = face(m)
    P = m.curve([on(t, x, z, .003)[0] for x, z in ((.038, a), (.084, b), (.136, c))], 4)
    n = len(P) - 1
    N = [on(t, p.x, p.z)[1] for p in P]
    def f(u, v):
        i = round((1 - u) * n)
        w = r * (.35 if i == 0 else .75 + .5 * (i / n) if i < n * .4 else 1 - .86 * ((i / n - .4) / .6) ** 1.5)
        s = pi * v
        return P[i] + Vector((0, 0, -cos(s) * w)) + N[i] * sin(s) * w * .75
    m.grid(f, n, 4, 'T~plain', closed=False)
for _i, _h in {0: (.090, .106, .094), 1: (.074, .098, .112), 2: (.114, .108, .086), 5: (.116, .136, .116)}.items():
    part('p_brow%d' % _i, 130)(lambda m, h=_h: brow(m, *h))
part('p_brow4', 130)(lambda m: brow(m, .090, .108, .092, .0165))

LIP, IN, TONGUE, TOOTH = '#8a3b34~plain', '#430c12~plain', 'S#e2607a', 'S#fdfcf7'
def line(m, pts, r=.0050, mat=LIP):
    t = face(m)
    m.tube([on(t, x, z, .0012)[0] for x, z in pts], [r * .55] + [r] * (len(pts) - 2) + [r * .55], mat, 5, 2)

def jaws(m, top, low, teeth=0.0, tongue=None, gaps=0):
    """an open mouth: top and low are heights over x in -1 … 1; teeth = height of the upper row"""
    t, w = face(m), max(abs(p[0]) for p in top)
    out = top + low[::-1]
    mark(m, t, out, IN, .0022, .018)
    if tongue:
        mark(m, t, tongue, TONGUE, .0040, .02)
    if teeth:
        a = [(x * .93, z - .0015) for x, z in top]
        mark(m, t, a + [(x * .97, max(z - teeth, _low(low, x) + .003)) for x, z in a[::-1]], TOOTH, .0056, .02)
        for i in range(gaps):
            x = w * .93 * (2 * (i + 1) / (gaps + 1) - 1)
            m.tube([on(t, x, _low(top, x) - .002, .0060)[0], on(t, x, _low(top, x) - teeth + .001, .0060)[0]], .0008, '#b8b2a4~plain', 3, 1)
    C = [on(t, x, z, .0015)[0] for x, z in out]
    m.tube(C, .0040, LIP, 5, 1, closed=True)

def _low(pts, x):
    for (a, b), (c, d) in zip(pts, pts[1:]):
        if min(a, c) - 1e-9 <= x <= max(a, c) + 1e-9:
            return b + (d - b) * (x - a) / ((c - a) or 1)
    return pts[-1][1]

X9 = [i / 4 - 1 for i in range(9)]
@part('p_mouth0', 180)                                   # smile
def _(m): line(m, [(x * .058, -.086 - .022 * (1 - x * x)) for x in X9])
@part('p_mouth1', 540)                                   # grin
def _(m): jaws(m, [(x * .066, -.082 - .006 * (1 - x * x)) for x in X9], [(x * .066, -.082 - .050 * sqrt(1 - x * x)) for x in X9], .016, oval(0, -.120, .030, .010, 12))
@part('p_mouth2', 180)
def _(m): line(m, [(x * .046, -.100) for x in X9])
@part('p_mouth3', 320)
def _(m): jaws(m, [(x * .036, -.100 + .026 * sqrt(1 - x * x)) for x in X9], [(x * .036, -.100 - .030 * sqrt(1 - x * x)) for x in X9], 0, oval(0, -.119, .021, .009, 12))
@part('p_mouth4', 180)                                   # smirk
def _(m): line(m, [(x * .052 + .008, -.104 + (.030 * max(0, x) ** 1.8)) for x in X9])
@part('p_mouth5', 420)                                   # tongue out
def _(m):
    line(m, [(x * .056, -.086 - .020 * (1 - x * x)) for x in X9])
    t = face(m)
    p, n = on(t, .014, -.106)
    with m.at(p.x, p.y, p.z, rx=.10):
        m.skin([[(cos(TAU * i / 8) * w, y + sin(TAU * i / 8) * .006, z) for i in range(8)] for z, w, y in ((.004, .019, -.004), (-.012, .021, .008), (-.030, .019, .012), (-.040, .010, .010))], TONGUE, 1)
        m.tube([(0, .010, .0), (0, .0165, -.026)], .0013, '#a93b55~plain', 4, 1)
@part('p_mouth6', 500)                                   # teeth
def _(m): jaws(m, [(x * .060, -.084 + .003 * x * x) for x in X9], [(x * .060, -.084 - .036 * (1 - x ** 4)) for x in X9], .034, None, 5)
@part('p_mouth7', 260)
def _(m): jaws(m, [(x * .021, -.102 + .021 * sqrt(1 - x * x)) for x in X9], [(x * .021, -.102 - .023 * sqrt(1 - x * x)) for x in X9])
@part('p_mouth8', 300)                                   # fangs
def _(m):
    line(m, [(x * .056, -.090 - .010 * (1 - x * x)) for x in X9])
    t = face(m)
    for s in (-1, 1):
        a = on(t, s * .032, -.096, .002)[0]
        m.lathe([(.0005, a.z - .026), (.0050, a.z - .012), (.0078, a.z)], TOOTH, 7, a.x, a.y + .001)
@part('p_mouth9', 180)                                   # frown
def _(m): line(m, [(x * .050, -.112 + .020 * (1 - x * x)) for x in X9])
@part('p_mouth10', 320)                                  # cat
def _(m):
    for s in (-1, 1):
        line(m, [(s * (.024 + .024 * cos(a)), -.092 - .017 * sin(a)) for a in (pi * i / 6 for i in range(7))], .0046)
    line(m, [(0, -.092), (0, -.080), (0, -.070)], .0034)

@part('p_mark1', 160)                                    # freckles
def _(m):
    t = face(m)
    for s in (-1, 1):
        for x, z, r in ((.070, -.046, .0062), (.094, -.038, .0050), (.114, -.052, .0058), (.084, -.062, .0050), (.104, -.070, .0046), (.128, -.036, .0046)):
            mark(m, t, oval(s * x, z, r, r * .9, 6), '#b06a3c~plain', .0016, 0)
@part('p_mark2', 140)
def _(m):
    t = face(m)
    for s in (-1, 1):
        mark(m, t, oval(s * .122, -.052, .034, .021, 14), '#f58fa8~plain', .0016, .02)
def clump(m, pts, w, h, mat='T~plain', steps=2, root=.6, tip=.05, peak=.4, mid=(0, 0, 0), full=False, seg=4):
    """a strand of hair along the points: rounded on top, thin at the tip; full = seen from below too"""
    P = m.curve(pts, steps)
    n, F = len(P) - 1, []
    for i, p in enumerate(P):
        d = (P[min(n, i + 1)] - P[max(0, i - 1)]).normalized()
        o = p - Vector(mid)
        o = (o - d * o.dot(d)).normalized()
        k = i / n
        F.append((p, d.cross(o), o, root + (1 - root) * k / peak if k < peak else 1 - (1 - tip) * ((k - peak) / (1 - peak)) ** 1.7))
    def f(u, v):
        p, s, o, g = F[round(v * n)]
        a = pi - (TAU if full else pi) * u
        return p + s * cos(a) * w * g / 2 + o * sin(a) * h * g * (1 if sin(a) >= 0 else .6)
    m.grid(f, seg + 2 if full else seg, n, mat, closed=full, cap=(full, full))
@part('p_mark3', 300)                                    # mustache, T = hair
def _(m):
    t = face(m)
    m.tone = .12
    for s in (-1, 1):
        for dz, r, e in ((.004, 1.0, .100), (-.007, .85, .080)):
            clump(m, [on(t, s * .004, -.070 + dz, .004)[0], on(t, s * .036, -.066 + dz, .010)[0], on(t, s * .070, -.080 + dz, .008)[0], on(t, s * e, -.070 + dz, .006)[0]], .024 * r, .015, steps=3)
@part('p_mark4', 1000)                                    # full beard
def _(m):
    t = face(m)
    m.tone = .12
    for s in (-1, 1):
        clump(m, [on(t, s * .004, -.070, .004)[0], on(t, s * .036, -.066, .010)[0], on(t, s * .074, -.084, .008)[0], on(t, s * .092, -.118, .006)[0]], .026, .015, steps=3)
    for row, (z0, k) in enumerate(((-.030, .7), (-.085, 1.0), (-.120, 1.0))):
        for i in range(13):
            a = -1.42 + 2.84 * (i + .5 * (row % 2)) / 12
            if row == 1 and abs(a) < .42:
                continue
            q = Vector((sin(a), cos(a), 0))
            if row == 0 and abs(a) < 1.0:
                continue
            p0 = t.ray_cast(Vector((0, 0, z0)) + q * .6, -q)[0] or q * .17 + Vector((0, 0, z0))
            p1 = t.ray_cast(Vector((0, 0, z0 - .05)) + q * .6, -q)[0] or q * .15 + Vector((0, 0, z0 - .05))
            clump(m, [p0 + q * .002, p1 + q * .016, p1 * Vector((1, 1, 0)).length * 0 + Vector((p1.x * .90, p1.y * .92, z0 - .085 - .030 * k * cos(a))) + q * .012], .052, .016, steps=2, root=.8, peak=.3)
@part('p_mark5', 200)                                    # scar
def _(m):
    t = face(m)
    P = [(.140, .078), (.139, .040), (.146, -.002), (.128, -.046), (.120, -.082)]
    m.tube([on(t, x, z, .001)[0] for x, z in P], [.0015, .0046, .0052, .0046, .0015], '#d98a86~plain', 5, 2)
    for x, z in ((.139, .052), (.142, -.014), (.125, -.056)):
        m.tube([on(t, x - .014, z + .003, .0015)[0], on(t, x, z, .0045)[0], on(t, x + .013, z - .003, .0015)[0]], .0020, '#b8605f~plain', 4, 1)
@part('p_mark6', 240)                                    # whiskers
def _(m):
    t = face(m)
    for s in (-1, 1):
        for k in (-1, 0, 1):
            a = on(t, s * .092, -.060 + k * .016, .001)[0]
            m.tube([a, a + Vector((s * .055, .012, k * .008 + .003)), a + Vector((s * .110, -.006, k * .022))], [.0026, .0020, .0006], '#2a2320~plain', 4, 2)
    mark(m, t, [(-.018, -.022), (.018, -.022), (.010, -.040), (0, -.046), (-.010, -.040)], 'S#2a1b1b', .0300, 0)
@part('p_mark7', 160)                                    # face paint, T = its colour
def _(m):
    t = face(m)
    for s in (-1, 1):
        for z in (-.040, -.064):
            mark(m, t, [(s * .070, z + .007), (s * .150, z + .016), (s * .146, z + .003), (s * .074, z - .006)], 'T~plain', .0018, .025)
@part('p_mark8', 260)                                    # plaster over the nose
def _(m):
    t = face(m)
    P = [on(t, x, -.022 + x * .10, .003 if abs(x) > .02 else .006)[0] for x in (-.066, -.045, -.022, 0, .022, .045, .066)]
    n = len(P) - 1
    m.grid(lambda u, v: P[round((1 - u) * n)] + Vector((0, .001, (v - .5) * .034 * (1 if 0 < round((1 - u) * n) < n else .72))), n, 1, '#e8c39a~cloth', closed=False)
    m.grid(lambda u, v: P[2 + round((1 - u) * 2)] + Vector((0, .0035, (v - .5) * .026)), 2, 1, '#f7e3c6~cloth', closed=False)
    for i in (1, 5):
        for k in (-1, 1):
            m.ball(P[i].x, P[i].y + .003, P[i].z + k * .007, .0020, '#c99c6d~plain', 0)
@part('p_mark9', 120)
def _(m):
    t = face(m)
    mark(m, t, star(.118, -.050, .036, turn=.25), '#ffffff~plain', .0020, 0); mark(m, t, star(.118, -.050, .029, turn=.25), 'TS', .0040, 0)

# ====================================================================== hair, T = hair colour
MID, RR = Vector((0, -.012, .040)), (.206, .200, .194)
def sk(f, th, lift=.0):
    """a place on the head: f = 0 in front, pi/2 at the right ear; th = 0 on the crown, pi/2 at eye height"""
    return MID + Vector(((RR[0] + lift) * sin(th) * sin(f), (RR[1] + lift) * sin(th) * cos(f), (RR[2] + lift) * cos(th)))

def hairline(f, K=((0, 1.04), (.5, 1.05), (.85, 1.16), (1.15, 1.42), (1.5, 1.50), (1.85, 1.95), (2.4, 2.20), (pi, 2.28))):
    f = abs((f + pi) % TAU - pi)
    for (a, x), (b, y) in zip(K, K[1:]):
        if f <= b:
            return x + (y - x) * (f - a) / (b - a)
    return K[-1][1]

def cap(m, lift=.014, nu=40, nv=5, groove=.006, edge=hairline, mat='T~plain'):
    """hair combed close to the head, in fine strands from the crown to the hairline"""
    def f(u, v):
        a = pi / 2 - TAU * u
        th = edge(a) * (1 - v)
        return sk(a, max(th, 1e-4), (lift if v > 0 else .001) + groove * (round(u * nu) % 2) * (1 - v) * (1 if v > 0 else .2))
    m.grid(f, nu, nv, mat)

def sweep(m, n, turn, start, end, w, h, lift=.030, f0=0.0, arc=TAU, wild=.05, steps=2, root=.6):
    """strands lying on the head from th = start to end(f), turned sideways by turn on their way"""
    for i in range(n):
        f = f0 + arc * (i + .5) / n
        e = end(f) + m.rnd.uniform(-wild, wild)
        g = m.rnd.uniform(-wild, wild)
        clump(m, [sk(f - turn, start, lift * .6), sk(f - turn * .6 + g, start + (e - start) * .4, lift), sk(f - turn * .2 + g, start + (e - start) * .75, lift * .9), sk(f, e, lift * .25)], w, h, steps=steps, mid=MID, root=root)

def tail(m, pts, w, h, n=7, spread=.03, mat='T~plain', steps=3, tip=.05):
    """a bundle of strands along the points: ponytails, long hair"""
    P = [Vector(p) for p in pts]
    for i in range(n):
        a = TAU * i / n
        o = Vector((cos(a), sin(a), 0)) * spread
        clump(m, [p + o * (.35 if k == 0 else 1 if k < len(P) - 1 else .5) + Vector((0, 0, (i % 3) * -.018 if k == len(P) - 1 else 0)) for k, p in enumerate(P)], w, h, mat, steps, full=True, mid=sum(P, Vector()) / len(P) + Vector((0, .2, 0)) if n == 1 else P[1] - o * 3 + Vector((0, 0, -.001)), tip=tip)

@part('p_hair0', 1500)                                   # short
def _(m):
    cap(m); m.tone = .14
    sweep(m, 17, .35, .22, lambda f: hairline(f) + .05, .098, .024)
    sweep(m, 6, .55, .45, lambda f: 1.18, .085, .026, .034, -.75, 1.5, .06)
@part('p_hair1', 2200, 75)                                   # spiky
def _(m):
    cap(m); m.tone = .16
    for k, (th, n, l) in enumerate(((.10, 3, .150), (.48, 8, .150), (.86, 12, .125), (1.22, 9, .085))):
        for i in range(n):
            f = TAU * (i + .5 * (k % 2)) / n if k < 3 else 1.15 + (TAU - 2.3) * (i + .5) / n
            a, d = sk(f, th, .004), (sk(f, th, 1) - sk(f, th, 0)).normalized()
            d = (d + Vector((0, .25, .45 if k < 3 else -.15))).normalized()
            clump(m, [a, a + d * l * .45, a + d * l + Vector((0, .012, .012))], .092, .034, steps=2, root=1, peak=.1, full=True, mid=a - Vector((sin(f + .3), cos(f + .3), 0)) * .3)
def curtain(m, end, n=15, wave=0.0, out=.0, w=.085, front=.95, steps=3):
    """long hair falling from the crown behind the ears down to the height end(f)"""
    for i in range(n):
        f = front + (TAU - 2 * front) * (i + .5) / n
        z, r = end(f), 1 + out
        a = sk(f, 1.45, .030)
        g = m.rnd.uniform(-.012, .012)
        P = [sk(f, .30, .022), sk(f, .85, .036), a]
        k = max(2, int((a.z - z) / .13))
        for j in range(1, k + 1):
            q = j / k
            P.append(Vector((a.x * (1 - .10 * q) * r + wave * sin(j * 2.1 + i * .6) + g, a.y * (1 - .06 * q) * r - .018 * q + wave * cos(j * 2.1 + i * .6) * .5, a.z + (z - a.z) * q)))
        clump(m, P, w, .026, steps=2 if k < 4 else steps - 1, root=.6, peak=.45, tip=.25, full=True, mid=(0, 0, a.z * .3))
def fringe(m, n=7, side=.30, w=.080, to=1.16, arc=1.7, lift=.034):
    for i in range(n):
        f = -arc / 2 + arc * (i + .5) / n
        clump(m, [sk(f * .35 + side * .2, .28, .020), sk(f * .8 + side * .1, .68, lift), sk(f - side * .15, to * .88, lift), sk(f - side * .35, to + .05 * cos(i * 2.4), lift * .55)], w, .024, steps=2, mid=MID)
@part('p_hair2', 2500)                                   # long
def _(m):
    cap(m, nu=28, nv=4); m.tone = .13
    curtain(m, lambda f: -.40 if abs(f - pi) < 1.5 else -.30, 16, 0, .02, .092)
    fringe(m, 7, .5)
@part('p_hair3', 2400)                                   # bob
def _(m):
    cap(m, nu=28, nv=4); m.tone = .12
    curtain(m, lambda f: -.155, 17, 0, .07, .086, .80)
    fringe(m, 8, 0, .072, 1.22, 1.75)
@part('p_hair4', 2100, 75)                                   # mohawk
def _(m):
    m.light = -.25; cap(m, .004, 32, 4, .002); m.light = 0; m.tone = .16
    for i in range(11):
        th = -1.05 + 3.0 * i / 10
        for s in (-1, 0, 1):
            a = MID + Vector((s * .024, (RR[1] + .004) * -sin(th), (RR[2] + .004) * cos(th)))
            d = Vector((s * .10, -sin(th) - .30, cos(th) + .25)).normalized()
            l = (.17 + .05 * sin(pi * i / 10)) * (1 if s == 0 else .82)
            clump(m, [a, a + d * l * .5, a + d * l + Vector((0, -.02, .0))], .066, .024, steps=2, root=1, peak=.1, full=True, mid=a - Vector((s or .3, 0, 0)))
@part('p_hair5', 1750)                                   # bun
def _(m):
    cap(m, .020, 44, 6, .008); m.tone = .12
    c = MID + Vector((0, -.095, .235))
    m.ball(c.x, c.y, c.z, .082, 'T~plain', 2)
    for i in range(9):
        a = TAU * i / 9
        clump(m, [c + Vector((cos(a + k * .55), sin(a + k * .55), 0)) * (.086 * sin(.35 + k * .62)) + Vector((0, 0, .088 * cos(.35 + k * .62))) for k in range(4)], .062, .016, steps=2, mid=c)
    m.torus(c.x, c.y + .012, c.z - .068, .056, .013, '#e11d48~cloth', 16, 6)
    for s in (-1, 1):
        clump(m, [sk(s * 1.02, 1.0, .018), sk(s * 1.10, 1.4, .030), Vector((s * .212, .060, -.05)), Vector((s * .198, .068, -.13))], .034, .014, steps=3, full=True, mid=MID)
    fringe(m, 5, .55, .078, 1.02, 1.2, .026)
def curls(n, seed=0.0, zmin=-.6):
    """centres of n locks spread evenly over a ball"""
    out = []
    for i in range(n):
        h = 1 - (1 - zmin) * (i + .5) / n
        a = i * 2.399963 + seed
        r = sqrt(1 - h * h)
        out.append(Vector((r * cos(a), r * sin(a), h)))
    return out
def tight(d, C, size):
    """height of tight curls in direction d: little domes round the centres C, with grooves between them"""
    e = sorted((d - c).length_squared for c in C)[:2]
    return min(1.0, (sqrt(e[1]) - sqrt(e[0])) / size)
@part('p_hair6', 3800, 130)                                   # curly
def _(m):
    m.light = -.12; cap(m, .016, 28, 4, 0); m.light = 0; m.tone = .18
    for i, o in enumerate(curls(54, 0, -.42)):
        f, th = math.atan2(o.x, o.y), math.acos(o.z)
        if th > hairline(f) + .10:
            continue
        s = o.cross(Vector((0, 0, 1))).normalized() if abs(o.z) < .95 else Vector((1, 0, 0))
        q = o.cross(s)
        r, p, t0 = .030 + .006 * sin(i * 2.3), sk(f, th, .024 + .008 * sin(i * 1.7)), i * 1.3
        P = [p + (s * cos(a) + q * sin(a)) * r * (1 - .10 * k) + o * (.0085 * k - .014) for k, a in ((k, TAU * k / 6 + t0) for k in range(9))]
        m.tube(P, [.012, .021, .024, .024, .024, .023, .021, .017, .008], 'T~plain', 5, 1)
@part('p_hair8', 2200)                                   # ponytail
def _(m):
    cap(m, .020, 44, 6, .008); m.tone = .12
    c = MID + Vector((0, -.205, .085))
    m.torus(c.x, c.y - .012, c.z + .004, .034, .013, '#e11d48~cloth', 14, 6, axis='y')
    tail(m, [c + Vector((0, .01, 0)), c + Vector((0, -.095, .012)), c + Vector((0, -.130, -.13)), c + Vector((0, -.095, -.30)), c + Vector((0, -.110, -.43))], .070, .030, 8, .030)
    fringe(m, 5, .7, .080, 1.06, 1.25, .026)
@part('p_hair9', 1900)                                   # side part
def _(m):
    cap(m); m.tone = .13
    sweep(m, 13, .10, .30, lambda f: hairline(f) + .04, .105, .022, .028, 1.05, TAU - 2.1)
    for i in range(7):                                   # combed over from the parting on the left, the front strand last
        th = .34 + .115 * i
        clump(m, [sk(-.80 + .02 * i, th, .010), sk(-.30, th * .96, .034 + .003 * i), sk(.38, th * .98 + .03, .044 + .003 * i), sk(.92, th + .13, .036), sk(1.22, th + .30, .012)], .088, .026, steps=2, root=.35, tip=.12, peak=.40, mid=MID)
@part('p_hair10', 3000)                                  # afro
def _(m):
    m.tone = .06
    c, C = MID + Vector((0, -.045, .070)), curls(150, .4, -.80)
    def f(u, v):
        a, th = TAU * u, .02 + 2.30 * (1 - v)
        d = Vector((sin(th) * cos(a), sin(th) * sin(a), cos(th)))
        k = .955 + .060 * tight(d, C, .13) + .03 * noise.noise(d * 3)
        p = c + Vector((d.x * .305, d.y * .270, d.z * .268)) * k
        if d.y > 0 and th > .95:                         # leave the face free
            p.y = min(p.y, .165 - (th - .95) * .16)
        return p
    m.grid(f, 62, 24, 'TR~plain')
def braid(m, pts, r, n, tie='#e11d48~cloth'):
    P = m.curve(pts, 8)
    for i in range(n):
        k = i / n * (len(P) - 1)
        p = P[int(k)].lerp(P[min(len(P) - 1, int(k) + 1)], k % 1)
        d = (P[min(len(P) - 1, int(k) + 1)] - P[int(k)]).normalized()
        g = r * (1 - .35 * i / n)
        s = -1 if i % 2 else 1
        with m.at(p.x + s * g * .42, p.y, p.z, ry=s * .55):
            m.ball(0, 0, 0, g, 'T~plain', 2, .82, .95, 1.35)
    e = P[-1]
    m.torus(e.x, e.y, e.z, r * .50, r * .24, tie, 10, 5)
    for i in range(5):
        a = TAU * i / 5
        clump(m, [e, e + Vector((cos(a) * r * .5, sin(a) * r * .5, -.045)), e + Vector((cos(a) * r * .3, sin(a) * r * .3, -.095))], r * .9, r * .3, steps=1, full=True, mid=e - Vector((cos(a), sin(a), 0)))
@part('p_hair11', 2800, 95)                                  # braids
def _(m):
    cap(m, .018, 44, 6, .008); m.tone = .10
    for s in (-1, 1):
        braid(m, [(s * .185, -.095, -.045), (s * .222, -.075, -.16), (s * .225, .0, -.30), (s * .215, .060, -.42)], .040, 9)
    fringe(m, 6, 0, .085, 1.10, 1.5, .026)
@part('p_hair12', 2150)                                  # pigtails
def _(m):
    cap(m, .018, 44, 6, .008); m.tone = .12
    for s in (-1, 1):
        c = Vector((s * .205, -.045, .135))
        with m.at(c.x + s * .012, c.y, c.z, ry=s * 1.0):
            m.torus(0, 0, 0, .030, .013, '#e11d48~cloth', 12, 6)
        tail(m, [c, c + Vector((s * .080, -.010, .035)), c + Vector((s * .125, -.005, -.09)), c + Vector((s * .100, .010, -.24))], .058, .026, 6, .024, steps=2)
    fringe(m, 7, 0, .078, 1.18, 1.65, .026)
@part('p_hair13', 1700)                                  # flat top
def _(m):
    m.light = -.18; cap(m, .006, 36, 4, .003); m.light = 0
    def ring(a, k):                                      # k = 0 on the head, 1 = upper edge of the box
        b = sk(pi / 2 - a, min(hairline(pi / 2 - a), 1.30), .008)
        t = Vector((sgn(cos(a), .55) * .186, -.012 + sgn(sin(a), .55) * .176, .268))
        q = b.lerp(t, k)
        q.x += (t.x - b.x) * .30 * sin(pi * k); q.y += (t.y - b.y) * .30 * sin(pi * k)
        return q
    def bristle(p, h=.006):
        return p + Vector((noise.noise(p * 95), noise.noise(p * 95 + Vector((9, 0, 0))), noise.noise(p * 95 + Vector((0, 9, 0))))) * h
    m.grid(lambda u, v: bristle(ring(TAU * u, v)), 44, 6, 'TR~plain')
    def top(u, v):
        p = ring(TAU * u, 1)
        return bristle(Vector((p.x * (1 - v), (p.y + .012) * (1 - v) - .012, p.z + .010 * sqrt(v))), .006 if v < 1 else 0)
    m.grid(top, 44, 5, 'TR~plain')
@part('p_hair14', 2700, 95)                                  # messy
def _(m):
    cap(m); m.tone = .16
    for i, o in enumerate(curls(30, .8, -.20)):
        f, th = math.atan2(o.x, o.y), math.acos(o.z)
        if th > hairline(f) - .05:
            continue
        a = m.rnd.uniform(-1.1, 1.1)
        p, e = sk(f, th, .004), sk(f + a * .40, min(th + .46, hairline(f) + .12), .034 + .028 * m.rnd.random())
        clump(m, [p, p.lerp(e, .5) + (p - MID).normalized() * .034, e], .104, .038, steps=3, root=.75, tip=.12, peak=.35, mid=MID, full=True, seg=4)
    fringe(m, 6, -.5, .084, 1.16, 1.5, .040)
@part('p_hair15', 2900)                                  # long and wavy
def _(m):
    cap(m, nu=28, nv=4); m.tone = .13
    curtain(m, lambda f: -.50 if abs(f - pi) < 1.4 else -.36, 16, .020, .10, .098, .92, 3)
    fringe(m, 7, .6, .085, 1.12)

# ====================================================================== body: T = shirt, U = second colour (see each)
def along(prof, v):
    """smooth between rows of numbers"""
    n = len(prof) - 1
    x = min(n - 1e-6, max(0, v * n))
    i, t = int(x), x - int(x)
    a, b, c, d = (prof[max(0, min(n, i + k))] for k in (-1, 0, 1, 2))
    return [.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(len(b))]

def trunk(prof, grow=0.0, p=2.45, fold=0.0, seed=0.0, gap=0.0):
    """point on a body shell; rows (z, half width, half depth, y). gap: angle left open in front, on both sides"""
    e = 2 / p
    def f(u, v):
        z, w, d, y = along(prof, v)
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        c, s = cos(a), sin(a)
        k = 1 + (fold * noise.noise(Vector((c * 2.2 + seed, s * 2.2, z * 7))) if fold else 0)
        return Vector((sgn(c, e) * (w + grow) * k, y + sgn(s, e) * (d + grow) * k, z))
    return f

BODY = [(.775, .230, .138, 0), (.80, .234, .142, 0), (.90, .225, .136, 0), (1.02, .222, .140, .003), (1.15, .236, .152, .006), (1.27, .252, .150, .001), (1.345, .256, .132, -.006), (1.395, .236, .114, -.012), (1.432, .172, .099, -.017), (1.457, .118, .088, -.021), (1.468, .102, .084, -.022)]
def hoop(f, v, n=26, lift=0.0):
    P = [f(i / n, v) for i in range(n)]
    c = sum(P, Vector()) / n
    return [p + (p - c).normalized() * lift for p in P]
def torso(m, mat='T~cloth', nu=28, nv=13, prof=BODY, **k):
    f = trunk(prof, **k)
    m.grid(f, nu, nv, mat, closed=not k.get('gap'), cap=(False, True) if not k.get('gap') else (False, False))
    return f
def seam(m, t, pts, w=.0035, mat='T~cloth', light=-.30, lift=.0025, toward=(0, -1, 0)):
    old, m.light = m.light, light
    m.strip(t, pts, w, mat, lift, 3, 1, toward=toward)
    m.light = old

def ribs(m, f, n, z, h, grow=.010, mat='T~cloth', v=.02):
    """a knitted band round the waist: n ribs"""
    P = hoop(f, v, n * 4)
    c = sum(P, Vector()) / len(P)
    def g(u, w):
        i = round(u * n * 4) % (n * 4)
        d = Vector((P[i].x - c.x, P[i].y - c.y, 0)).normalized()
        return Vector((P[i].x, P[i].y, z + h * (w * 1.4 - .4))) + d * (grow + (.0055 if i % 4 in (1, 2) else 0) - (.006 if w in (0, 1) else 0))
    m.grid(g, n * 4, 3, mat)
@part('p_shirt0', 1550)                                  # T-shirt
def _(m):
    f = torso(m, fold=.030)
    m.light = -.10; m.tube(hoop(f, .985), .0115, 'T~cloth', 6, 1, closed=True); m.tube(hoop(f, .012), .0055, 'T~cloth', 5, 1, closed=True); m.light = 0
    t = m.surface()
    m.light = -.32; m.tube(hoop(f, .055, 30, .0004), .0016, 'T~cloth', 3, 1, closed=True); m.light = 0
@part('p_shirt1', 2800)                                  # hoodie: U = lining and strings
def _(m):
    f = torso(m, grow=.012, fold=.040)
    m.tube(hoop(f, .010, lift=-.004), .016, 'T~cloth', 6, 1, closed=True)
    ribs(m, f, 21, .775, .032)
    t = m.surface()
    pocket = [(-.115, .865), (.115, .865), (.115, .945), (.078, 1.015), (-.078, 1.015), (-.115, .945)]
    m.light = -.07; mark(m, t, pocket, 'T~cloth', .012, .04); m.light = 0
    for s in (-1, 1):
        seam(m, t, [(s * .080, 1, 1.012), (s * .098, 1, .980), (s * .114, 1, .945)], .007, lift=.0145)
    def hood(u, v, r=1.0, dz=0.0):                       # lying on the back, open towards the neck
        a = pi + pi * u
        q = pi * v
        w = .150 * r
        return Vector((cos(a) * (.098 + w * .52 * sin(q)) , -.030 + sin(a) * (.075 + w * .95 * sin(q)), 1.440 + dz - cos(q) * .058 * r - .030 * (1 - sin(a) * -1) + .012))
    m.grid(lambda u, v: hood(u, v), 16, 8, 'T~cloth', closed=False)
    m.grid(lambda u, v: hood(1 - u, .55 + .45 * v, .86, -.004), 14, 4, 'U~cloth', closed=False)
    m.tube([(cos(a) * .118, -.022 + sin(a) * .100, 1.452 - .034 * max(0, sin(a))) for a in (TAU * i / 20 for i in range(20))], [.021], 'T~cloth', 7, 1, closed=True) if False else m.tube([(cos(a) * .118, -.022 + sin(a) * .100, 1.452 - .034 * max(0, sin(a))) for a in (TAU * i / 20 for i in range(20))], .021, 'T~cloth', 7, 1, closed=True)
    for s in (-1, 1):
        m.tube([(s * .036, .096, 1.418), (s * .042, .150, 1.36), (s * .040, .172, 1.27), (s * .044, .178, 1.21 - .02 * s)], .0056, 'U~cloth', 5, 3)
        m.tube([(s * .044, .178, 1.215 - .02 * s), (s * .044, .178, 1.185 - .02 * s)], .0078, 'M#c9ced6', 6, 1); m.torus(s * .036, .096, 1.420, .0095, .0035, 'M#c9ced6', 10, 4, axis='y')
@part('p_shirt2', 2300)                                  # jacket, open over a U shirt
def _(m):
    torso(m, 'U~cloth', 22, 10, fold=.02)
    f = trunk(BODY, .017, fold=.045, gap=.30)
    m.grid(f, 30, 13, 'T~cloth', closed=False)
    t = m.surface()
    for k in (0, 1):                                     # front edges with the zip
        P = [f(k, v / 12) for v in range(13)]
        m.tube(P, .0085, 'T~cloth', 5, 1); m.tube([p + Vector((.010 * (1 if k == 0 else -1) * -1, .004, 0)) for p in P[:11]], .0040, 'M#c9ced6', 4, 1)
        s = -1 if k == 0 else 1
        m.skin([[Vector(p) for p in r] for r in ([(s * .060, .110, 1.405), (s * .118, .050, 1.462), (s * .108, -.060, 1.476), (s * .050, -.110, 1.470)], [(s * .070, .126, 1.400), (s * .135, .056, 1.455), (s * .122, -.070, 1.468), (s * .052, -.126, 1.462)], [(s * .092, .150, 1.330), (s * .160, .066, 1.402), (s * .140, -.090, 1.425), (s * .055, -.140, 1.425)], [(s * .085, .142, 1.334), (s * .152, .058, 1.398), (s * .132, -.082, 1.420), (s * .053, -.132, 1.420)])], 'T~cloth', 1)
        m.light = -.12; mark(m, t, [(s * .085, .885), (s * .185, .925), (s * .180, .950), (s * .080, .912)], 'T~cloth', .008, .04); m.light = 0
        seam(m, t, [(s * .10, 1, 1.23), (s * .16, 1, 1.24), (s * .22, 1, 1.235)], .005)
        m.lathe_y(s * .135, .172, .93, [(.0001, .0), (.0072, .002), (.0072, .006), (.0001, .008)], 'M#c9ced6', 10) if False else None
    m.tube(hoop(trunk(BODY, .017, gap=.30), .02, 28), .018, 'T~cloth', 6, 1)
    seam(m, t, [(x, -1, 1.27) for x in (.23, .1, 0, -.1, -.23)], .006, toward=(0, 1, 0))
    m.tube([(-.030, .148, 1.30), (0, .150, 1.33), (.030, .148, 1.30)], .003, 'U~cloth', 4, 1) if False else None
@part('p_shirt3', 1700)                                  # stripes in U
def _(m):
    f = trunk(BODY, fold=.026)
    m.grid(f, 28, 18, lambda i, j: 'U~cloth' if j % 4 in (2, 3) else 'T~cloth', cap=(False, True))
    m.tube(hoop(f, .985), .0125, 'U~cloth', 6, 1, closed=True); m.tube(hoop(f, .012), .0065, 'T~cloth', 5, 1, closed=True)
@part('p_shirt4', 2700)                                  # waistcoat over a U shirt
def _(m):
    torso(m, 'U~cloth', 24, 12, fold=.02)
    V = [(.755, .232, .140, 0)] + BODY[1:7] + [(1.405, .205, .112, -.012)]
    def f(u, v, g=.014):
        z, w, d, y = along(V, v)
        gap = .045 + .62 * max(0, (v - .50) / .50) ** 1.25
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        z -= .055 * max(0, 1 - abs(a - pi / 2 if u < .5 else a - 5 * pi / 2) / .55) if v == 0 else 0
        return Vector((sgn(cos(a), .82) * (w + g), y + sgn(sin(a), .82) * (d + g), z))
    m.grid(f, 30, 13, 'T~cloth', closed=False)
    t = m.surface()
    for k in (0, 1):
        m.tube([f(k, v / 13) for v in range(14)], .0070, 'T~cloth', 5, 1)
        s = -1 if k == 0 else 1
        seam(m, t, [(s * .095, 1, .925), (s * .175, 1, .940)], .010)
    m.tube([f(i / 30, 0) for i in range(31)], .0065, 'T~cloth', 5, 1)
    for z in (.855, .930, 1.005, 1.080):
        p = on(t, .016, z, .002)[0]
        m.lathe_y(p.x, p.y, p.z, [(.0095, 0), (.0100, .003), (.0075, .006), (.0001, .0052)], '#e8d9b0', 10)
    m.tube(hoop(trunk(BODY), .985), .0125, 'U~cloth', 6, 1, closed=True)
    m.tube([(.020, .158, .935), (.070, .166, .905), (.120, .160, .935)], .0028, 'M#e6c35a', 4, 4)      # watch chain
@part('p_shirt5', 3500, 40, False)                       # armour: U = plates
def _(m):
    torso(m, 'T~cloth', 24, 10, fold=.02)
    P = [(.965, .218, .150, 0), (1.04, .236, .172, .004), (1.15, .256, .186, .008), (1.27, .272, .180, .004), (1.35, .262, .158, -.002), (1.405, .200, .132, -.010)]
    f = trunk(P, .006, 2.3)
    m.grid(f, 30, 9, 'U~metal')
    for v in (0, 1):
        m.tube(hoop(f, v, 30), .0095, 'U~metal', 6, 1, closed=True)
    for k in range(3):                                   # plates over the belly, one under the other
        z = .965 - k * .058
        g = trunk([(z - .062, .238 + .006 * k, .160 + .005 * k, 0), (z - .020, .232, .156, 0), (z + .012, .218, .146, 0)], .004, 2.3)
        m.grid(g, 28, 2, 'U~metal'); m.tube(hoop(g, 0, 28), .0060, 'U~metal', 5, 1, closed=True)
    t = m.surface()
    m.light = -.25; m.strip(t, [(0, 1, 1.385), (0, 1, 1.2), (0, 1, .985)], .006, 'U~metal', .003, 4, 1, toward=(0, -1, 0)); m.light = 0
    for s in (-1, 1):
        m.strip(t, [(s * .02, 1, 1.02), (s * .11, 1, 1.09), (s * .20, 1, 1.20), (s * .225, 1, 1.30)], .010, 'M#e2b84a', .004, 4, 1, toward=(0, -1, 0))
        for x, z in ((.205, 1.33), (.215, 1.04)):
            p = on(t, s * x, z, .001)[0]
            m.ball(p.x, p.y, p.z, .0095, 'M#e2b84a', 1)
    mark(m, t, star(0, 1.215, .052, .5, 4), 'M#e2b84a', .006, .03); mark(m, t, star(0, 1.215, .026, .55, 4), 'S#38bdf8', .010, 0)
@part('p_shirt6', 2500)                                  # suit: white shirt, U tie
def _(m):
    torso(m, '#f8fafc~cloth', 22, 11, fold=.01)
    V = [(.745, .236, .146, 0)] + BODY[1:7] + [(1.415, .200, .112, -.012), (1.445, .135, .096, -.018)]
    def f(u, v, g=.016):
        z, w, d, y = along(V, v)
        gap = .02 + .60 * max(0, (v - .46) / .54) ** 1.1
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        return Vector((sgn(cos(a), .82) * (w + g), y + sgn(sin(a), .82) * (d + g), z))
    m.grid(f, 30, 14, 'T~cloth', closed=False)
    t = m.surface()
    m.light = -.10
    for s in (-1, 1):                                    # lapels
        L = [(s * .012, 1.075), (s * .052, 1.215), (s * .080, 1.300), (s * .122, 1.290), (s * .108, 1.335), (s * .150, 1.375), (s * .118, 1.418), (s * .078, 1.395), (s * .040, 1.25)]
        mark(m, t, L, 'T~cloth', .009, .035)
        m.light = -.16; mark(m, t, [(s * .095, .895), (s * .185, .905), (s * .185, .930), (s * .095, .920)], 'T~cloth', .008, .04); m.light = -.10
    m.light = 0
    for z in (.930, 1.010):
        p = on(t, .014, z, .002)[0]
        m.lathe_y(p.x, p.y, p.z, [(.0105, 0), (.0110, .003), (.0080, .006), (.0001, .0050)], '#111827', 10)
    m.skin([[(x * w, y + d, z) for x, d in ((-1, 0), (-.5, .008), (.5, .008), (1, 0), (.5, -.006), (-.5, -.006))] for z, w, y in ((1.405, .020, .108), (1.372, .023, .128), (1.355, .014, .136), (1.25, .026, .163), (1.13, .034, .170), (1.09, .006, .170))], 'US', 1)
    for s in (-1, 1):                                    # shirt collar, pocket square
        m.raw([(s * .006, .106, 1.420), (s * .088, .050, 1.468), (s * .080, .078, 1.418), (s * .046, .122, 1.385)], [(0, 1, 2, 3)] if s < 0 else [(3, 2, 1, 0)], '#ffffff~cloth', True)
    m.tube(hoop(trunk(BODY), .985), .0120, '#ffffff~cloth', 6, 1, closed=True)
    mark(m, t, [(-.165, 1.245), (-.115, 1.245), (-.118, 1.268), (-.128, 1.284), (-.140, 1.270), (-.152, 1.288), (-.163, 1.268)], 'US', .010, 0)
@part('p_shirt7', 1950)                                  # dress: U = ribbon and collar
def _(m):
    P = [(.86, .212, .134, 0), (.92, .196, .124, 0), (1.02, .204, .130, .003)] + BODY[4:]
    f = torso(m, 'T~cloth', 26, 11, P, fold=.012)
    m.tube(hoop(f, .10, 26, .004), .017, 'US', 7, 1, closed=True)
    for s in (-1, 1):                                    # bow at the back
        m.tube([(0, -.150, .925), (s * .070, -.195, .965), (s * .105, -.190, .915), (s * .050, -.178, .895), (0, -.150, .925)], [.012, .022, .026, .020, .012], 'US', 6, 3)
        m.tube([(0, -.150, .920), (s * .035, -.200, .82), (s * .060, -.225, .70)], [.012, .020, .022], 'US', 5, 3)
        m.skin([[(s * x, y, z) for x, y, z in r] for r in ([(.004, .100, 1.425), (.062, .082, 1.448), (.112, .030, 1.462)], [(.006, .128, 1.402), (.082, .116, 1.408), (.150, .040, 1.428)], [(.014, .150, 1.362), (.080, .146, 1.350), (.158, .080, 1.385)], [(.012, .142, 1.366), (.078, .136, 1.356), (.150, .072, 1.388)])], 'U~cloth', 1)
    t = m.surface()
    for z in (1.02, 1.09, 1.16, 1.23):
        p = on(t, 0, z, .001)[0]; m.ball(p.x, p.y, p.z, .0085, 'S#fdf6e3', 1)
def skirt(m, top, low, w0, d0, w1, d1, n, deep, mat='T~cloth', rows=7, y=0.0, hem=None):
    """pleats that open towards the hem"""
    def f(u, v):
        a, h = TAU * u, 1 - v
        k = h ** .85
        r = 1 + deep * h * (1 if round(u * n * 2) % 2 else -1)
        return Vector((sgn(cos(a), .86) * (w0 + (w1 - w0) * k) * r, y + sgn(sin(a), .86) * (d0 + (d1 - d0) * k) * r, low + (top - low) * v))
    m.grid(f, n * 2, rows, (lambda i, j: hem if j == 0 else mat) if hem else mat)
    m.grid(lambda u, v: f(1 - u, v) * 1.0 - Vector((0, 0, 0)), n * 2, 2, mat) if False else None
    m.light = -.45
    m.grid(lambda u, v: Vector((f(1 - u, v * .5).x * .97, y + (f(1 - u, v * .5).y - y) * .97, f(1 - u, v * .5).z)), n * 2, 2, mat)
    m.light = 0
    return f
@part('p_skirt7', 1100)                                  # dress skirt, hangs from .92
def _(m): skirt(m, .925, .530, .205, .130, .330, .285, 18, .055, hem='U~cloth')
@part('p_shirt8', 2350)                                  # overalls: U = trousers' colour
def _(m):
    torso(m, 'T~cloth', 28, 13, fold=.028)
    f = trunk(BODY, .012)
    g = lambda u, v: f(u, v * .30)
    m.grid(g, 30, 4, 'U~cloth')
    t = m.surface()
    mark(m, t, [(-.128, .996), (.128, .996), (.108, 1.20), (-.108, 1.20)], 'U~cloth', .007, .035)
    m.tube(hoop(g, 1, 30, .004), .0080, 'U~cloth', 5, 1, closed=True)
    t2 = m.surface()
    m.light = -.10; mark(m, t2, [(-.058, 1.055), (.058, 1.055), (.058, 1.135), (-.058, 1.135)], 'U~cloth', .008, .04); m.light = 0
    seam(m, t2, [(-.056, 1, 1.128), (.056, 1, 1.128)], .003, 'U~cloth', .35, .011); seam(m, t2, [(-.102, 1, 1.190), (.102, 1, 1.190)], .003, 'U~cloth', .35, .003)
    for s in (-1, 1):                                    # straps over the shoulders, brass buttons
        m.strip(t, [(s * .092, .3, 1.175), (s * .112, .3, 1.30), (s * .130, .10, 1.50), (s * .118, -.10, 1.50), (s * .085, -.3, 1.32), (s * .050, -.3, 1.16), (s * .035, -.3, 1.02)], .040, 'U~cloth', .009, 4, 2)
        p = on(t2, s * .092, 1.178, .010)[0]
        m.lathe_y(p.x, p.y, p.z, [(.0150, 0), (.0158, .004), (.0120, .008), (.0001, .0065)], 'M#e2b84a', 12)
    m.tube(hoop(trunk(BODY), .985), .0120, 'T~cloth', 6, 1, closed=True)
@part('p_shirt9', 2250)                                  # tank top: U = skin
def _(m):
    torso(m, 'U~plain', 26, 12)
    def f(u, v):
        a = pi / 2 + TAU * u
        side, front = abs(cos(a)) ** 1.6, sin(a)
        top = .915 - .245 * side - (.135 if front > 0 else .09) * max(0, 1 - abs(cos(a)) / .52)
        return trunk(BODY, .008, fold=.022)(u, v * top)
    m.grid(f, 36, 12, 'T~cloth')
    m.light = -.10; m.tube([f(i / 36, 1) for i in range(36)], .0060, 'T~cloth', 5, 1, closed=True); m.tube([f(i / 28, 0) for i in range(28)], .0055, 'T~cloth', 5, 1, closed=True); m.light = 0
@part('p_shirt10', 2500)                                 # sweater: U = collar and pattern
def _(m):
    f = torso(m, 'T~cloth', 30, 13, grow=.014, fold=.035)
    m.tube(hoop(f, .985, 24, -.004), .023, 'U~cloth', 7, 1, closed=True)
    ribs(m, f, 22, .770, .040, .008)
    t = m.surface()
    for k, z in enumerate((1.205, 1.265)):
        m.strip(t, [f(i / 28, 0) * Vector((1, 1, 0)).length * 0 + Vector((f(i / 28, .56 + .05 * k).x * 1.2, f(i / 28, .56 + .05 * k).y * 1.2, z)) for i in range(28)], .012, 'U~cloth', .004, 1, 1, closed=True)
    for i in range(20):                                  # a row of diamonds
        p = Vector(f(i / 20, .585)); n = Vector((p.x, p.y, 0)).normalized()
        q = t.ray_cast(Vector((0, 0, 1.235)) + n * .6, -n)
        if q[0]:
            s = Vector((-n.y, n.x, 0)); c = q[0] + n * .004
            m.raw([c - s * .013, c - Vector((0, 0, .018)), c + s * .013, c + Vector((0, 0, .018))], [(0, 1, 2, 3)], 'U~cloth')
    for x in (-.075, .075):                              # two cables
        for i in range(9):
            for s in (-1, 1):
                a, b = on(t, x - s * .010, .875 + i * .036, .004)[0], on(t, x + s * .010, .911 + i * .036, .004 + .003 * s)[0]
                m.tube([a, b], .0075, 'T~cloth', 5, 1)
@part('p_shirt11', 2100)                                 # robe: U = trim and sash
def _(m):
    f = torso(m, 'T~cloth', 28, 12, grow=.012, fold=.035)
    t = m.surface()
    m.strip(t, [(-.105, .3, 1.458), (-.060, .3, 1.36), (.030, .3, 1.17), (.105, .3, .96)], .042, 'US', .006, 4, 2, toward=(0, -1, 0))
    m.strip(t, [(.105, .3, 1.458), (.060, .3, 1.36), (.004, .3, 1.245)], .042, 'US', .0045, 4, 2, toward=(0, -1, 0))
    m.tube(hoop(f, .985), .0150, 'US', 6, 1, closed=True)
    m.tube(hoop(f, .185, 28, .004), .020, 'US', 7, 1, closed=True); m.tube(hoop(f, .215, 28, .004), .014, 'US', 6, 1, closed=True)
    m.ball(.055, .160, .925, .026, 'US', 2, sy=.7)
    for x, y, l in ((.050, .010, .24), (.085, .0, .20)):
        m.tube([(.055, .162, .92), (x + .012, .176 + y, .92 - l * .5), (x, .180 + y, .92 - l)], [.010, .013, .015], 'US', 5, 2)
@part('p_skirt11', 1100)                                 # robe below the sash, hangs from .93
def _(m):
    f = skirt(m, .935, .225, .232, .150, .315, .290, 13, .030, hem='US', rows=8)
@part('p_shirt12', 2100)                                 # jersey: U = panels and number
def _(m):
    f = trunk(BODY, .006, fold=.026)
    m.grid(f, 32, 16, lambda i, j: 'U~cloth' if j in (11, 12) or (i in (7, 8, 23, 24) and j < 11) else 'T~cloth', cap=(False, True))
    m.tube([Vector((p.x, p.y, p.z - (.034 * max(0, 1 - abs(p.x) / .075) if p.y > 0 else 0))) for p in hoop(f, .985, 28)], .0125, 'U~cloth', 6, 1, closed=True)
    t = m.surface()
    mark(m, t, [(.058, 1.180), (-.058, 1.180), (-.058, 1.148), (-.002, .950), (.042, .950), (-.012, 1.136), (.058, 1.136)], 'U~cloth', .004, .03)
    m.decal(t, (0, -1, 0), (1, 0, 0), (0, 0, 1), [(-.075, 1.255), (-.075, 1.205), (.022, 1.205), (-.040, .965), (.010, .965), (.075, 1.222), (.075, 1.255)], 'U~cloth', .004, .03)
@part('p_shirt13', 2500)                                 # lab coat, T = the shirt under it
def _(m):
    W = '#f1f5f9~cloth'
    torso(m, 'T~cloth', 22, 11, fold=.02)
    V = [(.80, .236, .146, 0)] + BODY[2:7] + [(1.415, .200, .112, -.012), (1.450, .130, .096, -.018)]
    def f(u, v, g=.020):
        z, w, d, y = along(V, v)
        gap = .24 + .34 * max(0, (v - .5) / .5)
        a = pi / 2 + gap + (TAU - 2 * gap) * u
        return Vector((sgn(cos(a), .82) * (w + g), y + sgn(sin(a), .82) * (d + g), z))
    m.grid(f, 30, 12, W, closed=False)
    t = m.surface()
    m.light = -.07
    for s in (-1, 1):
        mark(m, t, [(s * .070, 1.06), (s * .085, 1.22), (s * .098, 1.31), (s * .148, 1.30), (s * .130, 1.345), (s * .160, 1.385), (s * .120, 1.425), (s * .100, 1.40)], W, .009, .035)
        mark(m, t, [(s * .100, .835), (s * .190, .845), (s * .190, .945), (s * .100, .935)], W, .008, .04)
    mark(m, t, [(-.185, 1.165), (-.110, 1.165), (-.110, 1.245), (-.185, 1.245)], W, .008, .04)
    m.light = 0
    for k, (x, c) in enumerate(((-.165, 'S#ef4444'), (-.148, 'S#2563eb'), (-.131, 'S#111827'))):
        p = on(t, x, 1.24, .014)[0]
        m.cyl(p.x, p.y, 1.215, .0050, .062, c, 7); m.box(p.x, p.y + .006, 1.245, .004, .003, .028, 'M#cbd5e1')
    for k in (0, 1):
        m.tube([f(k, v / 12) for v in range(13)], .0075, W, 5, 1)
    for z in (.875, .955, 1.035):
        p = on(t, .098, z, .003)[0]; m.lathe_y(p.x, p.y, p.z, [(.0090, 0), (.0095, .003), (.0070, .005), (.0001, .0042)], '#94a3b8', 9)
    m.tube(hoop(trunk(BODY), .985), .0125, 'T~cloth', 6, 1, closed=True)
@part('p_skirt13', 900)                                  # coat tails, hang from .84
def _(m):
    W = '#f1f5f9~cloth'
    def f(u, v, g=0.0):
        h = 1 - v
        a = pi / 2 + .24 + .10 * h + (TAU - .48 - .20 * h) * u
        r = 1 + .022 * h * sin(a * 9)
        return Vector((sgn(cos(a), .84) * (.256 + .040 * h - g) * r, sgn(sin(a), .84) * (.166 + .075 * h - g) * r, .600 + .24 * v))
    m.grid(f, 32, 5, W, closed=False); m.light = -.30; m.grid(lambda u, v: f(1 - u, v, .006), 32, 3, W, closed=False); m.light = 0
    m.tube([f(i / 32, 0) for i in range(33)], .0060, W, 5, 1)

@part('p_hips', 520)                                     # T = trousers
def _(m):
    P = [(.705, .070, .060, .002), (.722, .140, .096, .002), (.750, .204, .124, .001), (.778, .216, .128, 0), (.800, .208, .122, 0), (.850, .196, .114, 0), (.885, .176, .102, 0)]
    m.grid(trunk(P, fold=.018), 26, 8, 'T~cloth', cap=(True, True))
    t = m.surface()
    seam(m, t, [(0, 1, .770), (0, 1, .74), (0, 1, .71)], .0045)

def limb(R, u, v, fold=.0, seed=0.0, sq=.88):
    """a sleeve or trouser leg through rows (z, half width, half depth, y), with creases where it bends"""
    z, w, d, y = along(R, v)
    a = TAU * u
    k = 1 + fold * noise.noise(Vector((cos(a) * 2 + seed, sin(a) * 2, z * 12)))
    return Vector((sgn(cos(a), sq) * w * k, y + sgn(sin(a), sq) * d * k, z))

@part('p_leg', 560)                                      # thigh, T = trousers; hip at the origin, knee at -.385
def _(m):
    R = [(-.478, .026, .028, .012), (-.462, .062, .066, .012), (-.425, .084, .090, .013), (-.385, .091, .097, .012), (-.30, .095, .101, .009), (-.20, .103, .110, .005), (-.10, .106, .112, .001), (-.02, .099, .100, 0), (.040, .072, .072, 0), (.072, .034, .036, 0)]
    m.grid(lambda u, v: limb(R, u, v, .045), 16, 15, 'T~cloth', cap=(True, True))
    t = m.surface()
    seam(m, t, [(.3, .0, -.03), (.3, .0, -.20), (.3, .008, -.36)], .0040, toward=(-1, 0, 0))
    seam(m, t, [(.050, 1, -.028), (.078, 1, -.060), (.100, 1, -.110)], .0050)      # pocket
@part('p_shin', 700)                                     # T = trousers; knee at the origin
def _(m):
    R = [(-.306, .087, .093, .004), (-.285, .090, .097, .003), (-.24, .085, .092, .001), (-.16, .084, .091, .000), (-.08, .086, .093, .006), (0, .090, .096, .012), (.045, .076, .082, .012), (.075, .048, .052, .012), (.088, .016, .018, .012)]
    def f(u, v):
        p = limb(R, u, v, .045, 3)
        k = 1 + (.030 * sin(p.z * 95 + p.x * 14) if -.28 < p.z < -.14 else 0)
        return Vector((p.x * k, p.y * k, p.z))
    m.grid(f, 16, 15, 'T~cloth', cap=(False, True))
    m.light = -.12; m.tube([f(i / 16, 0) for i in range(16)], .0085, 'T~cloth', 5, 1, closed=True)
    m.light = -.55; m.raw([f(i / 16, 0) for i in range(16)][::-1], [tuple(range(16))], 'T~cloth'); m.light = 0
    t = m.surface()
    seam(m, t, [(.3, .010, -.02), (.3, .0, -.14), (.3, 0, -.29)], .0040, toward=(-1, 0, 0))
@part('p_leg7', 320)                                     # tights: thigh
def _(m):
    R = [(-.452, .018, .020, .006), (-.438, .042, .045, .006), (-.41, .055, .059, .006), (-.385, .058, .062, .006), (-.28, .066, .071, .007), (-.12, .083, .091, .002), (.02, .086, .094, 0), (.075, .040, .045, 0)]
    m.grid(lambda u, v: limb(R, u, v, 0, 0, 1), 14, 10, 'T~cloth', cap=(True, True))
@part('p_shin7', 300)
def _(m):
    R = [(-.330, .043, .047, .000), (-.24, .046, .052, -.005), (-.12, .058, .067, -.010), (-.04, .056, .061, .002), (0, .057, .061, .006), (.035, .046, .049, .006), (.052, .020, .022, .006)]
    m.grid(lambda u, v: limb(R, u, v, 0, 0, 1), 14, 9, 'T~cloth', cap=(True, True))

@part('p_shoe', 1400)                                    # T = shoe; sits under the leg with its sole at -.80
def _(m):
    def sole(u, z, g=0.0):
        a = TAU * u
        y = sin(a)
        w = .074 + (.012 if y > 0 else -.004) * abs(y) ** .8
        return Vector((sgn(cos(a), .72) * (w + g), .050 + sgn(y, .88) * (.150 + g), z + (.012 * max(0, y - .55) if z < -.77 else 0)))
    m.grid(lambda u, v: sole(u, -.800 + .036 * v, -.004 if v in (0, 1) else .003), 24, 3, '#f4f4f2~plain', cap=(True, False))
    m.light = -.25; m.tube([sole(i / 24, -.786, .0032) for i in range(24)], .0022, '#f4f4f2~plain', 4, 1, closed=True); m.light = 0
    R = [(0, 0), (.3, .004), (.62, -.004), (.85, -.022), (1, -.040)]
    def up(u, v):                                        # the upper: low round toe, higher heel
        a = TAU * u
        y = sin(a)
        p = sole(u, 0, -.004)
        top = .034 + .092 * max(0, min(1, (.45 - y) / 1.15)) ** .8
        shrink = 1 - .52 * v ** 2.2 if y > .1 else 1 - (.20 + .18 * max(0, y + .2)) * v ** 1.6
        return Vector((p.x * (1 - .30 * v ** 1.8), .0 + (p.y - .0) * (shrink if y > 0 else 1 - .28 * v ** 2), -.764 + top * v ** .8))
    m.grid(up, 24, 6, 'T~plain')
    m.light = -.45; m.raw([up(i / 24, 1) for i in range(24)], [tuple(range(24))], 'T~plain'); m.light = 0
    m.tube([up(i / 24, 1) for i in range(24)], .0100, 'T~cloth', 6, 1, closed=True)
    t = m.surface()
    m.light = -.10
    m.strip(t, [(0, .175, -.60), (0, .125, -.60), (0, .075, -.60), (0, .040, -.60)], [.030, .040, .046, .050], 'T~cloth', .004, 3, 2, toward=(0, .15, -1))      # tongue
    m.light = .12; mark(m, t, oval(0, -.752, .052, .020, 14), 'T~plain', .004, .03); m.light = 0
    for k in range(4):                                   # laces
        y = .130 - k * .028
        for s in (-1, 1):
            P = [t.ray_cast(Vector((x, yy, -.50)), Vector((0, 0, -1)))[0] for x, yy in ((-s * .026, y), (0, y + .010), (s * .026, y + .020))]
            if all(P):
                m.tube([p + Vector((0, 0, .006)) for p in P], .0036, '#ffffff~cloth', 5, 1)
    for s in (-1, 1):                                    # a swoosh of white on the side, heel tab, bow
        m.strip(t, [(s * .3, .085, -.738), (s * .3, .040, -.730), (s * .3, -.010, -.712), (s * .3, -.050, -.700)], [.006, .014, .012, .005], '#ffffff~plain', .003, 3, 1, toward=(-s, 0, 0))
        m.tube([(0, .042, -.655), (s * .024, .058, -.648), (s * .034, .050, -.660), (0, .042, -.657)], .0032, '#ffffff~cloth', 4, 2)

# ---------- arms: shoulder at the origin, elbow at -.29; T = sleeve, U = skin
E = .29                                                  # forearms (p_fore…) have their origin at the elbow
def skinarm(m, R, rows=6, mat='U~plain'):
    m.grid(lambda u, v: limb(R, u, v, 0, 0, 1), 12, rows, mat, cap=(True, True))
UP = [(-.338, .016, .017, -.012), (-.326, .036, .038, -.012), (-.305, .048, .050, -.012), (-.28, .051, .053, -.011), (-.20, .056, .058, -.006), (-.10, .058, .060, -.002)]
LOW = [(-.270, .034, .037, .010), (-.21, .040, .044, .006), (-.12, .050, .054, -.004), (-.04, .049, .051, -.011), (.0, .050, .052, -.012), (.028, .040, .042, -.012), (.045, .018, .019, -.012)]
def sleeve(m, R, mat='T~cloth', nu=16, nv=10, fold=.05, hem=.008, dark=True):
    f = lambda u, v: limb(R, u, v, fold, 7, 1)
    m.grid(f, nu, nv, mat, cap=(not hem, True))
    if hem:
        m.light = -.10; m.tube([f(i / nu, 0) for i in range(nu)], hem, mat, 5, 1, closed=True); m.light = 0
        if dark:
            m.light = -.50; m.raw([f(i / nu, .0) + Vector((0, 0, .012)) for i in range(nu)][::-1], [tuple(range(nu))], mat); m.light = 0
    return f
BALL = [(-.055, .080, .084, 0), (-.012, .076, .080, 0), (.020, .060, .063, 0), (.040, .036, .038, 0), (.048, .012, .013, 0)]
@part('p_arm0', 700)                                     # short sleeve
def _(m): skinarm(m, UP); sleeve(m, [(-.245, .078, .082, -.005), (-.19, .078, .083, -.003), (-.12, .080, .085, 0)] + BALL)
@part('p_arm9', 420)                                     # bare arm with shoulder
def _(m): skinarm(m, UP[:-1] + [(-.12, .062, .064, -.003), (-.055, .071, .074, 0), (-.012, .069, .072, 0), (.018, .056, .058, 0), (.036, .034, .035, 0), (.044, .011, .012, 0)], 12)
JOINT = [(-.345, .020, .021, -.011), (-.334, .042, .045, -.011), (-.312, .060, .064, -.011)]
@part('p_arm1', 500)                                     # long sleeve
def _(m): sleeve(m, JOINT + [(-.285, .067, .071, -.011), (-.23, .070, .074, -.009), (-.13, .078, .082, -.002)] + BALL, nv=14, fold=.07, hem=0)
@part('p_arm10', 500)
def _(m): sleeve(m, [(z, w + .008, d + .008, y) for z, w, d, y in JOINT] + [(-.285, .077, .081, -.011), (-.23, .081, .085, -.009), (-.13, .086, .090, -.002)] + BALL, nv=14, fold=.06, hem=0)
@part('p_arm5', 1600, 40, False)                         # armour: U = plates
def _(m):
    sleeve(m, JOINT + [(-.285, .064, .068, -.011), (-.23, .066, .070, -.009), (-.13, .076, .080, -.002)] + BALL, nv=10, nu=14, hem=0)
    for k, (z, r) in enumerate(((-.115, .106), (-.075, .101), (-.030, .092))):      # shoulder plates, one over the other
        def f(u, v, z=z, r=r):
            c = cos(v * 1.35) ** .8
            return Vector((cos(TAU * u) * r * c * 1.02, sin(TAU * u) * r * 1.04 * c, z + r * .72 * sin(v * 1.35)))
        m.grid(f, 18, 4, 'U~metal', cap=(False, True))
        m.tube([f(i / 18, 0) for i in range(18)], .0055, 'M#e2b84a' if k == 0 else 'U~metal', 5, 1, closed=True)
    m.ball(0, -.050, -.290, .030, 'U~metal', 2, 1.2, .8, 1.3); m.torus(0, -.012, -.290, .064, .008, 'U~metal', 14, 5)      # elbow
@part('p_arm7', 850)                                     # puffed sleeve
def _(m):
    skinarm(m, UP)
    def f(u, v):
        a, q = TAU * u, pi * v
        r = (.046 + .056 * sin(q) ** .8) * (1 + .07 * sin(a * 9) * sin(q))
        return Vector((cos(a) * r, sin(a) * r * 1.04, -.215 + .245 * v))
    m.grid(f, 36, 6, 'T~cloth', cap=(False, True)); m.tube([(cos(TAU * i / 16) * .058, sin(TAU * i / 16) * .060, -.212) for i in range(16)], .0100, 'T~cloth', 6, 1, closed=True)
@part('p_arm12', 950)                                    # jersey sleeve with two rings
def _(m):
    skinarm(m, UP)
    f = sleeve(m, [(-.250, .082, .086, -.005), (-.19, .080, .085, -.003), (-.12, .081, .086, 0)] + BALL)
    for v in (.10, .20):
        m.tube([f(i / 16, v) + Vector((cos(TAU * i / 16), sin(TAU * i / 16), 0)) * .001 for i in range(16)], .0050, '#ffffff~cloth', 4, 1, closed=True)
@part('p_fore0', 200)                                    # bare forearm, U = skin
def _(m): skinarm(m, LOW, 7)
SLV = [(-.225, .055, .060, .006), (-.17, .060, .065, .000), (-.08, .063, .067, -.010), (0, .066, .070, -.011), (.030, .056, .060, -.011), (.052, .034, .036, -.011), (.060, .012, .013, -.011)]
def cuff(m, r, z0, z1, mat='T~cloth', d=.004):
    m.grid(lambda u, v: Vector((cos(TAU * u) * (r + (d if 0 < v < 1 else 0)), .010 + sin(TAU * u) * (r * 1.07 + (d if 0 < v < 1 else 0)), z0 + (z1 - z0) * v)), 16, 3, mat)
    m.light = -.5; m.raw([(cos(TAU * i / 16) * r, .010 + sin(TAU * i / 16) * r * 1.07, z0 + .006) for i in range(16)][::-1], [tuple(range(16))], mat); m.light = 0
@part('p_fore1', 520)                                    # long sleeve with a cuff
def _(m):
    sleeve(m, [(-.250, .050, .054, .010)] + SLV, nv=11, fold=.07, hem=0)
    m.light = -.08; cuff(m, .0535, -.268, -.226)
@part('p_fore10', 700)                                   # knitted, ribbed cuff
def _(m):
    sleeve(m, [(-.235, .062, .067, .009)] + [(z, w + .010, d + .010, y) for z, w, d, y in SLV[1:]], nv=11, fold=.06, hem=0)
    m.light = -.5; m.raw([(cos(TAU * i / 14) * .050, .010 + sin(TAU * i / 14) * .054, -.262) for i in range(14)][::-1], [tuple(range(14))], 'T~cloth'); m.light = 0
    def g(u, v):
        i = round(u * 48) % 48
        r = .0565 + (.0050 if i % 4 in (1, 2) else 0) - (.005 if v in (0, 1) else 0)
        return Vector((cos(TAU * u) * r, .0095 + sin(TAU * u) * (r + .004), -.272 + .064 * v))
    m.grid(g, 48, 3, 'T~cloth')
@part('p_fore6', 740)                                    # suit: white cuff, buttons
def _(m):
    cuff(m, .046, -.276, -.235, '#ffffff~cloth', .001)
    sleeve(m, [(-.252, .054, .058, .010)] + SLV, nv=11, fold=.045)
    for k in range(3):
        m.ball(.050, -.026, -.238 + k * .020, .0060, '#111827', 0)
@part('p_fore5', 800, 40, False)                         # armour
def _(m):
    sleeve(m, [(-.250, .046, .050, .010)] + SLV, nv=9, nu=14, hem=0)
    m.lathe([(.056, -.262), (.066, -.254), (.064, -.16), (.077, -.095), (.081, -.088), (.074, -.080)], 'U~metal', 16, 0, .002)
    for z, r in ((-.236, .0680), (-.120, .0735)):
        m.tube([(cos(TAU * i / 16) * r, .002 + sin(TAU * i / 16) * r, z) for i in range(16)], .0045, 'M#e2b84a', 4, 1, closed=True)
    m.box(.066, .002, -.205, .012, .030, .070, 'U~metal', .003)
@part('p_fore11', 920)                                   # wide sleeve of a robe
def _(m):
    skinarm(m, LOW[:4], 4)
    R = [(-.228, .098, .150, -.030), (-.16, .090, .128, -.022), (-.08, .076, .096, -.014), (0, .066, .072, -.011), (.030, .056, .060, -.011), (.052, .034, .036, -.011), (.060, .012, .013, -.011)]
    f = sleeve(m, R, nu=20, nv=11, fold=.06, hem=.011, dark=False)
    m.light = -.4; m.grid(lambda u, v: limb(R, 1 - u, v * .45, .06, 7, 1) * .985, 20, 3, 'T~cloth'); m.light = 0
@part('p_hand', 780)                                     # T = skin: a loose fist, thumb in front, round something that points forward; origin at the elbow
def _(m):
  with m.at(0, 0, E):
    m.fuse(lambda q: [q.tube([(0, .010, -.530), (0, .010, -.570)], [.034, .036], SK, 10, 1), q.ball(.004, .008, -.600, .047, SK, 2, .62, .98, .98)], SK, .010, 3, 170)
    for k in range(4):
        y, r = .040 - k * .0215, (.0125, .0132, .0128, .0112)[k]
        m.tube([(.016, y, -.612), (.020, y, -.642), (.002, y - .001, -.668), (-.024, y - .002, -.660), (-.030, y - .002, -.634)], [r, r * 1.08, r * 1.05, r, r * .7], SK, 7, 2)
    m.tube([(-.004, .040, -.578), (-.022, .056, -.600), (-.036, .046, -.626), (-.034, .026, -.642)], [.0145, .0145, .0130, .0085], SK, 7, 2)
@part('p_palm', 900)                                     # T = skin: the hand hanging open
def _(m):
  with m.at(0, 0, E):
    m.fuse(lambda q: [q.tube([(0, .010, -.530), (0, .010, -.565)], [.034, .035], SK, 10, 1), q.ball(.002, .010, -.598, .043, SK, 2, .52, .98, 1.06)], SK, .009, 3, 220)
    for k in range(4):
        y, r, l = .040 - k * .0203, (.0114, .0122, .0117, .0102)[k], (.056, .064, .059, .046)[k]
        m.tube([(.004, y, -.616), (.004, y + .001, -.618 - l * .45), (-.005, y + .001, -.618 - l * .82), (-.015, y, -.618 - l)], [r, r * 1.02, r * .95, r * .50], SK, 7, 2)
    m.tube([(-.002, .036, -.574), (-.009, .059, -.596), (-.016, .064, -.620), (-.021, .060, -.640)], [.0155, .0142, .0124, .0066], SK, 7, 2)
@part('p_glove', 700, 45, False)                         # armoured glove, T = plates
def _(m):
  with m.at(0, 0, E):
    m.lathe([(.040, -.545), (.044, -.575), (.040, -.60)], 'T~metal', 14, 0, .008)
    m.box(.004, .008, -.638, .054, .092, .060, 'T~metal', .014)
    for k in range(4):
        y = .040 - k * .0215
        m.tube([(.022, y, -.622), (.024, y, -.650), (.002, y, -.674), (-.024, y, -.664), (-.030, y, -.638)], [.0130, .0138, .0135, .0125, .0095], 'T~metal', 6, 1)
    m.tube([(-.004, .044, -.584), (-.024, .058, -.604), (-.038, .046, -.630)], [.0150, .0150, .0120], 'T~metal', 7, 2)
