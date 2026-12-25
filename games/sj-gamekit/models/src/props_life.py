"""Creatures and monsters, second generation: melted skins, ribs, claws, fur, cloth in rags.
They are drawn by the games at a fixed height, so most are built around that height (ground=False) with their nose to +Y."""
from lib import model, TAU
from mathutils import Vector, noise
import math

cos, sin, pi = math.cos, math.sin, math.pi

def life(name, tris, angle=55, ground=False):
    return model('life', name, angle=angle, ground=ground, max_tris=tris, exact=True)

def fur(m, tree, spots, mat, size=.12, wide=.7, back=(0, -1, -.35), lift=.16, light=0.0, high=.20):
    """clumps of hair lying on a body like roof tiles: they start on the surface, run backwards and lift at the tip"""
    old, m.light = m.light, light
    for p in spots:
        hit = tree.find_nearest(Vector(p))
        n = hit[1]
        if n.dot(Vector(p) - hit[0]) < 0 and (Vector(p) - hit[0]).length > 1e-4:
            n = -n
        t = Vector(back) + Vector((m.rnd.uniform(-.22, .22), m.rnd.uniform(-.12, .12), m.rnd.uniform(-.16, .16)))
        t = (t - n * t.dot(n)).normalized()
        g, s = size * m.rnd.uniform(.8, 1.2), t.cross(n)
        w, o, first = g * wide / 2, hit[0] - n * g * .05, len(m.bm.verts)
        m.raw([o - s * w, o + s * w, o + n * w * 2 * high + t * g * .28, o + t * g + n * g * lift + s * g * m.rnd.uniform(-.12, .12)], [(0, 2, 3), (1, 3, 2), (0, 1, 2)], mat)
        m.bm.verts.ensure_lookup_table()
        for i, d in enumerate((n - s * .6, n + s * .6, n - t * .1, n + t * .35)):
            m.bm.verts[first + i][m.crowns] = (m.stack[-1].to_3x3() @ d).normalized()
    m.light = old

def coat(tree, ring, start=0.0, arc=(0, TAU), far=.6):
    """spots for fur(): rows round a body; ring = [(y, z, how many)] along its middle, every second row shifted by half a step"""
    out = []
    for i, (y, z, n) in enumerate(ring):
        for k in range(n):
            a = arc[0] + (arc[1] - arc[0]) * (k + .5 * (i % 2) + start) / n
            d = Vector((sin(a), 0, cos(a)))
            hit = tree.ray_cast(Vector((0, y, z)) + d * far, -d)
            if hit[0]:
                out.append(hit[0] + d * .002)
    return out

def hug(tree, pts, lift=0.0):
    """moves points onto a surface, lifted a little"""
    out = []
    for p in pts:
        q, n = tree.find_nearest(Vector(p))[:2]
        out.append(q + (n if n.dot(Vector(p) - q) >= 0 else -n) * lift)
    return out

def eye(m, x, y, z, r, iris='#2b1b10', look=(0, 1, 0), white=None):
    d = Vector(look).normalized()
    if white:
        m.ball(x, y, z, r, white, 2)
        c = Vector((x, y, z)) + d * r * .52
        m.ball(c.x, c.y, c.z, r * .62, iris, 1)
        c = Vector((x, y, z)) + d * r * .92
        m.ball(c.x, c.y, c.z, r * .30, 'S#050505', 1)
    else:
        m.ball(x, y, z, r, 'S' + iris, 2)
    c = Vector((x, y, z)) + d * r * (1.0 if white else .84) + Vector((r * .28, 0, r * .36))
    m.ball(c.x, c.y, c.z, r * .20, 'G#ffffff', 0)

def globe(m, x, y, z, r, look, white, iris, wide=.62):
    """a big round eye: the iris lies on the ball as round caps, so its rim stays a clean circle"""
    d = Vector(look).normalized()
    m.ball(x, y, z, r, 'S' + white, 2)
    with m.at(x, y, z, rx=-(pi / 2 - math.asin(d.z)), rz=math.atan2(-d.x, d.y)):
        for k, (a, mat) in enumerate(((wide + .09, 'S#2a1206~plain'), (wide, 'S' + iris + '~plain'), (wide * .46, 'S#050505~plain'))):
            q = r * (1.012 + .012 * k)
            m.lathe([(q * sin(a * j / 4), q * cos(a * j / 4)) for j in (4, 3, 2, 1, 0)], mat, 22)
    c = Vector((x, y, z)) + (d + Vector((.26, 0, .34))).normalized() * r * 1.02
    m.ball(c.x, c.y, c.z, r * .13, 'G#ffffff', 1)

# ---------- outpost: the crawler, drawn .42 above the ground; the legs are the game's ----------
@life('crawler', 3150)
def _(m):
    def body(q):
        for x, y, z, r, sx, sy, sz in [(0, -.60, .30, .15, 1.25, 1.1, .9), (0, -.36, .27, .13, 1.1, 1.3, .9), (0, -.10, .27, .16, 1.1, 1.3, 1.0), (0, .18, .29, .215, 1.08, 1.1, .92), (0, .40, .33, .15, 1.15, 1, .9), (0, .56, .35, .095, 1, 1.4, 1),
                                       (0, .78, .35, .150, .95, 1.15, .92), (0, .92, .30, .105, 1.0, 1.1, .8), (0, .90, .19, .070, 1.25, 1.3, .55)]:
            q.ball(x, y, z, r, 'T', 2, sx, sy, sz)
        for s in (-1, 1):
            q.ball(s * .22, .35, .36, .105, 'T', 2); q.ball(s * .19, -.42, .36, .10, 'T', 2)      # shoulder and hip knobs
            q.tube([(s * .10, .45, .42), (s * .24, .34, .42), (s * .16, .10, .43)], .035, 'T', 6, 2)
            q.tube([(s * .05, .99, .42), (s * .115, .90, .42), (s * .11, .76, .45)], .026, 'T', 6, 2)
    m.fuse(body, 'T~plain', .026, 5, 1080)
    t = m.surface()
    for k in range(6):                                  # ribs under the skin
        y = .33 - k * .072
        for s in (-1, 1):
            m.tube([(s * .05, y, .485 - .012 * k), (s * (.215 - .012 * k), y - .02, .37), (s * (.20 - .018 * k), y - .05, .22), (s * .07, y - .03, .125 + .012 * k)], [.012, .019, .017, .008], 'T~plain', 5, 2)
    m.light = -.12
    for k in range(13):                                 # spine
        y = .54 - k * .092
        hit = t.ray_cast(Vector((0, y, 2)), Vector((0, 0, -1)))
        z = hit[0].z if hit[0] else .4
        m.lathe([(.034, z - .03), (.024, z + .02), (.004, z + .075 - .0035 * abs(k - 5) * 2)], '#5b5666~plain', 5, 0, y)
    m.light = 0
    m.ball(0, .915, .236, .080, '#3a0b0f~plain', 2, sx=1.0, sy=.92, sz=.62)      # the gullet between skull and jaw
    for i in range(18):                                 # two rows of needle teeth
        a = TAU * i / 18
        x, z = cos(a) * .072, .236 + sin(a) * .044
        y = .925 + .066 * math.sqrt(max(0, 1 - (x / .078) ** 2))
        k = -.050 if sin(a) > 0 else .042
        m.raw([(x - .010, y, z), (x + .010, y, z), (x, y + .013, z), (x * .88, y + .020, z + k)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)] if k > 0 else [(1, 0, 3), (2, 1, 3), (0, 2, 3)], '#efe9d8~plain')
    for s in (-1, 1):
        for x, z, r in ((.058, .392, .021), (.098, .372, .016), (.036, .424, .012), (.118, .335, .010)):
            hit = t.ray_cast(Vector((s * x, 2, z)), Vector((0, -1, 0)))
            m.ball(s * x, (hit[0].y if hit[0] else .9), z, r, 'G#ff5a4d', 1)
        m.tube([(s * .070, .90, .20), (s * .115, .97, .165), (s * .125, 1.03, .10), (s * .09, 1.07, .045)], [.020, .017, .012, .002], 'T~plain', 5, 2)      # feelers

def claw(m, x, y, z, d, size, mat='#d9d2bd~plain'):
    d = Vector(d).normalized()
    p = Vector((x, y, z))
    m.tube([p, p + d * size * .55 + Vector((0, 0, size * .10)), p + d * size - Vector((0, 0, size * .30))], [size * .20, size * .15, size * .01], mat, 5, 2)

@life('crawler_leg', 620)                               # hip at the origin, sideways along +X: thigh up, shin down to a clawed foot; 1.05 wide
def _(m):
    m.fuse(lambda q: [q.tube([(0, 0, 0), (.22, 0, .24), (.42, 0, .36)], [.068, .058, .040], 'T', 8, 3), q.ball(.42, 0, .36, .056, 'T', 2), q.ball(.12, .015, .14, .066, 'T', 2, sx=1.5),
                      q.tube([(.42, 0, .36), (.62, 0, .02), (.74, 0, -.36), (.78, 0, -.70)], [.044, .048, .030, .026], 'T', 8, 3), q.ball(.80, 0, -.71, .042, 'T', 2, sx=1.4)], 'T~plain', .018, 3, 360)
    for a in (-.75, 0, .75):
        d = Vector((cos(a), sin(a) * .85, -.25))
        m.tube([(.79, 0, -.71), Vector((.79, 0, -.715)) + d * .085], [.020, .014], 'T~plain', 5, 1)
        c = Vector((.79, 0, -.715)) + d * .08
        claw(m, c.x, c.y, c.z, d, .075)
    claw(m, .43, -.02, .38, (.1, -.6, .8), .07, '#5b5666~plain')

# ---------- manor: the Widow. Head, eyes and arms are the game's ----------
@life('ghost_dress', 5400, 60, True)
def _(m):
    prof = [(0, .54), (.10, .50), (.35, .43), (.70, .345), (1.05, .265), (1.32, .205), (1.48, .188)]
    def gown(u, v):
        a, h = TAU * u, v * 6
        i = min(5, int(h)); k = h - i
        z, r = prof[i][0] * (1 - k) + prof[i + 1][0] * k, prof[i][1] * (1 - k) + prof[i + 1][1] * k
        drape = (1 - v) ** 1.1
        r *= 1 + .13 * drape * cos(a * 11 + sin(a * 2) * 1.4) + .05 * drape * sin(a * 5 + 1)
        if v == 0:
            z += .05 + .17 * abs(noise.noise(Vector((cos(a) * 4, sin(a) * 4, 2)))) + (.09 if round(u * 60) % 2 else 0)
        return (cos(a) * r, sin(a) * r * .92, z)
    m.grid(gown, 60, 12, 'T~cloth', cap=(True, False))
    # second, shorter layer with a scalloped lace hem
    m.grid(lambda u, v: Vector(gown(u, .30 + .62 * v)) * 1.0 + Vector((cos(TAU * u), sin(TAU * u), 0)) * (.055 * (1 - v)) + Vector((0, 0, .055 * abs(sin(TAU * u * 9)) if v == 0 else 0)), 54, 4, lambda i, j: '#6d5f86~cloth' if j == 0 else 'T~cloth')
    m.lathe([(.178, 1.44), (.196, 1.47), (.196, 1.52), (.180, 1.55)], '#6d5f86~cloth', 20)            # sash and bow at the back
    for s in (-1, 1):
        m.tube([(0, -.19, 1.49), (s * .14, -.27, 1.56), (s * .22, -.27, 1.46), (s * .10, -.23, 1.42), (0, -.19, 1.49)], [.02, .04, .045, .035, .02], '#6d5f86~cloth', 6, 3)
        m.tube([(0, -.20, 1.48), (s * .07, -.28, 1.20), (s * .10, -.36, .85)], [.025, .04, .05], '#6d5f86~cloth', 5, 3)
    m.skin([[(cos(TAU * i / 10) * w, sin(TAU * i / 10) * d + o, z) for i in range(10)] for z, w, d, o in ((1.46, .175, .15, 0), (1.62, .185, .155, .01), (1.80, .205, .16, .015), (1.93, .235, .14, 0), (2.02, .20, .115, 0), (2.10, .085, .085, 0))], 'T~cloth', 1)
    t = m.surface()
    for k in range(6):                                  # corset lacing, brooch, lace collar
        z = 1.56 + .055 * k
        for s in (-1, 1):
            m.strip(t, [(s * .05, .3, z), (-s * .05, .3, z + .05)], .012, '#6d5f86~cloth', .006, 2, 1, soft=False, toward=(0, -1, 0))
    m.ball(0, .125, 1.985, .026, 'S#b0122a', 1, sy=.6); m.torus(0, .125, 1.985, .030, .008, 'M#c9b36a', 10, 4, axis='y')
    m.tone = .10
    for i in range(22):
        a = TAU * i / 22
        m.leaf((cos(a) * .10, sin(a) * .10, 2.075), (cos(a), sin(a), .15), (0, 0, 1), .085, .034, '#6d5f86~cloth', .1, True)
    for s in (-1, 1):                                   # puffed, torn sleeves
        m.fuse(lambda q: [q.ball(s * .245, 0, 1.95, .085, 'T', 2), q.ball(s * .275, .01, 1.87, .075, 'T', 2)], 'T~cloth', .02, 2, 110)
        for i in range(6):
            a = TAU * i / 6
            m.leaf((s * .285 + cos(a) * .05, .01 + sin(a) * .05, 1.83), (cos(a) * .3, sin(a) * .3, -1), (cos(a), sin(a), 0), .12, .06, 'T~cloth', .1, True)
    def skull(q):
        q.ball(0, -.01, 2.53, .148, '#8d8798', 3, .92, 1.0, 1.08); q.ball(0, .045, 2.40, .085, '#8d8798', 2, .95, 1, 1.05); q.ball(0, .01, 2.22, .058, '#8d8798', 2, sz=2.4)
        for s in (-1, 1):
            q.ball(s * .078, .085, 2.445, .036, '#8d8798', 1)
        q.tube([(0, .135, 2.53), (0, .160, 2.455)], [.014, .022], '#8d8798', 6, 1)
    k = m._part(lambda q: q.fuse(skull, '#8d8798~plain', .016, 3, 620))
    m.cut(lambda q: q._take(k._mesh()), lambda q: [q.ball(s * .062, .165, 2.485, .043, '#0a0810', 2, sy=.9, sz=.85) for s in (-1, 1)] + [q.ball(0, .15, 2.365, .036, '#0a0810', 2, sx=.95, sz=.65)])
    # a veil over the head, open in front, falling down the back in strands
    def veil(u, v):
        a = pi * .74 + TAU * .885 * u + .36              # leaves the face open
        e = 1 - v
        r = .205 * math.sqrt(max(0, 1 - max(0, 1 - e * 1.25) ** 2.2)) + .02 + .10 * e ** 3
        z = 2.79 - .62 * e ** 1.25 + (.05 * sin(a * 9) if v == 0 else 0)
        return (cos(a) * r, sin(a) * r * 1.02 - .015, z)
    m.grid(veil, 22, 7, 'T~cloth', closed=False)
    m.grid(lambda u, v: veil(1 - u, v), 22, 7, '#6d5f86~cloth', closed=False)
    for i in range(16):
        a = pi + pi * (i + .5) / 16
        x, y = cos(a) * .21, sin(a) * .19
        l = .55 + .35 * abs(sin(i * 1.7))
        m.tube([(x, y, 2.28), (x * 1.18, y * 1.35, 2.28 - l * .5), (x * 1.05 + .02 * sin(i * 3), y * 1.55, 2.28 - l)], [.030, .024, .003], 'T~cloth', 4, 2)

def hand(m, z, y, r, long, mat, nail, curl=.05, wide=1.0):
    """palm at height z, thumb forward, fingers curling to -X (a right hand; games draw 'name~' for the left one)"""
    for k in range(4):
        o = (.030 - k * .020) * wide
        l = long * (.86, 1.0, .96, .76)[k]
        m.tube([(0, y + o, z), (.008, y + o * 1.5, z - l * .45), (-curl * .5, y + o * 1.7, z - l * .85)], [r, r * 1.1, r * .72], mat, 5, 2)
        m.tube([(-curl * .47, y + o * 1.7, z - l * .82), (-curl * 1.4, y + o * 1.7, z - l * 1.12)], [r * .78, r * .1], nail, 4, 1)
    m.tube([(-.004, y + .034 * wide, z + .045), (-curl * .3, y + .078 * wide, z - .03), (-curl * .8, y + .088 * wide, z - .11)], [r * 1.25, r * 1.15, r * .3], mat, 5, 2)

@life('widow_arm', 980)                                 # shoulder at the origin, hanging to -1.45: T = sleeve, U = pale skin
def _(m):
    def sleeve(u, v):
        a, h = TAU * u, 1 - v
        r = .062 - .012 * min(1, h * 2) + .085 * max(0, h - .62) ** 1.2 * 2.4
        return (cos(a) * r * (1 + .10 * h * cos(a * 5)), sin(a) * r * 1.15 * (1 + .10 * h * cos(a * 5)) - .10 * max(0, h - .6), -.98 * h + (.07 * (round(u * 20) % 2) if v == 0 else 0))
    m.grid(sleeve, 20, 9, 'T~cloth', cap=(True, True))
    m.light = .35
    m.tube([sleeve(i / 20, .11) for i in range(20)], .010, '#6d5f86~cloth', 4, 1, closed=True)
    m.light = 0
    m.fuse(lambda q: [q.tube([(0, 0, -.78), (0, .01, -1.06)], [.032, .022], 'U', 8, 1), q.ball(0, .012, -1.115, .040, 'U', 2, sx=.55, sz=1.25)], 'U~plain', .011, 2, 110)
    hand(m, -1.145, .012, .0098, .27, 'U~plain', '#2a2530~plain')
    for i in range(5):                                  # torn lace
        a = TAU * i / 5
        m.leaf((cos(a) * .10, sin(a) * .11 - .03, -.93), (cos(a) * .2, sin(a) * .2, -1), (cos(a), sin(a), 0), .20 + .05 * (i % 2), .06, 'T~cloth', .1, True, .3)

# ---------- hollow: the tall one, drawn 1.33 above the ground; long arms and legs are the game's ----------
@life('pale_man', 4700)
def _(m):
    def body(q):
        for x, y, z, r, sx, sy, sz in [(0, 0, .10, .135, 1.15, .85, .8), (0, 0, .30, .105, 1.05, .8, 1.3), (0, .005, .50, .115, 1.05, .82, 1.3), (0, .015, .78, .165, 1.05, .74, 1.15), (0, .010, 1.00, .175, 1.10, .68, .85), (0, 0, 1.17, .115, 1.9, .75, .55),
                                       (0, .01, 1.32, .055, 1, 1, 1.9), (0, .025, 1.44, .062, 1, 1, 1.2)]:
            q.ball(x, y, z, r, 'T', 2, sx, sy, sz)
        q.ball(0, .035, 1.60, .150, 'T', 3, .88, .95, 1.12); q.ball(0, .075, 1.475, .085, 'T', 2, 1, 1, .85)
        for s in (-1, 1):
            q.ball(s * .27, 0, 1.17, .072, 'T', 2); q.tube([(s * .04, .10, 1.205), (s * .16, .095, 1.215), (s * .27, .01, 1.19)], .022, 'T', 6, 2)
            q.ball(s * .115, 0, .05, .085, 'T', 2); q.tube([(s * .035, .14, 1.665), (s * .08, .155, 1.672), (s * .125, .10, 1.655)], .020, 'T', 6, 2)
            q.ball(s * .095, .115, 1.535, .030, 'T', 1)
    def holes(q):
        for s in (-1, 1):
            q.ball(s * .062, .190, 1.605, .048, '#0a0808', 2, sx=.95, sz=1.15)
        q.ball(0, .185, 1.445, .058, '#0a0808', 2, sx=.62, sz=1.35)
    k = m._part(lambda q: q.fuse(body, 'T~plain', .020, 5, 1500))
    t = k.surface()
    m.cut(lambda q: q._take(k._mesh()), holes)
    for s in (-1, 1):
        m.ball(s * .060, .155, 1.605, .013, 'G#ff3b2f', 1)
    for i in range(12):                                 # teeth round the open mouth
        a = TAU * i / 12
        x, z, k2 = cos(a) * .031, 1.445 + sin(a) * .066, (-.030 if sin(a) > 0 else .026)
        m.raw([(x - .007, .148, z), (x + .007, .148, z), (x, .160, z), (x * .7, .152, z + k2)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)] if k2 > 0 else [(1, 0, 3), (2, 1, 3), (0, 2, 3)], '#8d877c~plain')
    for i in range(7):                                  # ribs, wrapped round the chest
        z = 1.05 - i * .068
        w = (.168, .182, .186, .180, .168, .150, .128)[i]
        for s in (-1, 1):
            m.tube(hug(t, [(s * .012, .2, z - .025), (s * w * .45, .2, z - .034), (s * w * .9, .11, z - .025), (s * w * 1.1, .0, z + .01), (s * w * .9, -.11, z + .045), (s * w * .45, -.2, z + .06), (s * .02, -.2, z + .07)], .001), [.006, .011, .013, .0135, .013, .011, .007], 'T~plain', 5, 1)
    m.light = -.10
    for i in range(13):                                 # spine
        z = .12 + i * .092
        hit = t.ray_cast(Vector((0, -2, z)), Vector((0, 1, 0)))
        y = hit[0].y if hit[0] else -.1
        m.ball(0, y + .004, z, .024, '#8d877c~plain', 1, sx=.75, sz=1.3)
    m.light, m.tone = 0, .12
    for i in range(20):                                 # rags round the hips
        a = TAU * i / 20
        m.leaf((cos(a) * .145, sin(a) * .108, .13), (cos(a) * .10, sin(a) * .10, -1), (cos(a), sin(a), 0), .22 + .14 * abs(sin(i * 2.3)), .095, '#4a443c~cloth', .1, True, .35)
    m.torus(0, 0, .13, .135, .018, '#3a342d~cloth', 20, 5)
    for s in (-1, 1):                                   # thin wet hair
        for i in range(7):
            a = s * (1.9 + i * .22)
            x, y = sin(a) * .128, .03 + cos(a) * .135
            m.tube([(x * .45, .02 + y * .3, 1.765), (x * 1.02, y * 1.02, 1.64), (x * 1.08, y * 1.10, 1.40 - .05 * (i % 3))], [.010, .010, .002], '#1c1917~cloth', 4, 2)

@life('thin_arm', 800)                                  # shoulder at the origin, hanging to -1.85: elbow, wrist, long claws
def _(m):
    m.fuse(lambda q: [q.ball(0, 0, -.01, .060, 'T', 2), q.tube([(0, 0, 0), (.012, -.02, -.38), (0, -.035, -.78)], [.052, .036, .030], 'T', 8, 3), q.ball(0, -.035, -.80, .044, 'T', 2, sz=1.2),
                      q.tube([(0, -.035, -.80), (-.006, .0, -1.10), (0, .02, -1.42)], [.032, .034, .022], 'T', 8, 3), q.ball(0, .024, -1.47, .040, 'T', 2, sx=.6, sz=1.3)], 'T~plain', .015, 3, 360)
    hand(m, -1.50, .024, .0115, .33, 'T~plain', '#1b1716~plain', .06)

@life('thin_leg', 600)                                  # hip at the origin, foot at -1.4
def _(m):
    m.fuse(lambda q: [q.tube([(0, 0, 0), (.006, .02, -.32), (0, .03, -.66)], [.070, .052, .040], 'T', 8, 3), q.ball(0, .035, -.69, .052, 'T', 2, sz=1.2), q.tube([(0, .03, -.70), (0, -.02, -1.0), (0, -.01, -1.33)], [.042, .044, .026], 'T', 8, 3),
                      q.ball(0, -.02, -1.355, .040, 'T', 2), q.ball(0, .08, -1.375, .045, 'T', 2, sy=1.9, sz=.55)], 'T~plain', .018, 3, 330)
    for k in range(4):
        x = -.033 + k * .022
        m.tube([(x, .14, -1.375), (x * 1.3, .205, -1.385)], [.013, .009], 'T~plain', 5, 1)
        claw(m, x * 1.3, .20, -1.383, (0, 1, -.1), .035, '#1b1716~plain')

# ---------- lantern: the cloaked shade; the eyes are the game's (at y .34, height 1.9) ----------
@life('shade', 3200, 60, True)
def _(m):
    prof = [(.02, .47), (.30, .41), (.75, .34), (1.20, .30), (1.52, .335), (1.68, .26)]
    def cloak(u, v, grow=0.0, seed=0):
        a, h = TAU * u, v * 5
        i = min(4, int(h)); k = h - i
        z, r = prof[i][0] * (1 - k) + prof[i + 1][0] * k, prof[i][1] * (1 - k) + prof[i + 1][1] * k
        r = (r + grow * (1 - v)) * (1 + .15 * (1 - v * .8) * cos(a * 9 + sin(a * 3 + seed) * 1.2) * (1 if v < 1 else 0))
        if v == 0:
            z += .30 * abs(noise.noise(Vector((cos(a) * 3, sin(a) * 3, seed)))) + (.16 if round(u * 54) % 2 else 0)
        return Vector((cos(a) * r, sin(a) * r, z))
    m.grid(cloak, 54, 10, 'T~cloth', cap=(True, False))
    m.grid(lambda u, v: cloak(u, .52 + .48 * v) + Vector((cos(TAU * u), sin(TAU * u), 0)) * .055 * (1 - v * .7) - Vector((0, 0, .10 * abs(sin(TAU * u * 6.5)) if v == 0 else 0)), 54, 4, 'T~cloth')
    def hood(u, v, inner=0.0):                          # a deep, pointed hood
        a = pi / 2 + .62 + (TAU - 1.24) * u
        e = v
        r = (.265 * math.sqrt(max(0, 1 - e ** 2.6)) + .012) * (1 - inner)
        lean = .10 * e
        z = 1.66 + .66 * e + .16 * max(0, -sin(a)) * e
        front = .10 * max(0, sin(a)) * (1 - e * .4)
        return Vector((cos(a) * r * .95, sin(a) * r * 1.12 + front + .02 - lean * .6, z))
    m.grid(hood, 26, 8, 'T~cloth', closed=False)
    m.light = -.65
    m.grid(lambda u, v: hood(1 - u, v, .08), 26, 8, 'T~cloth', closed=False)
    m.lathe([(.0001, 1.60), (.21, 1.62), (.20, 1.95), (.10, 2.2), (.0001, 2.22)], 'T~cloth', 14, 0, -.03)
    m.light = 0
    rim = [hood(0, k / 8) for k in range(9)] + [hood(1, k / 8) for k in range(8, -1, -1)]
    m.tube(rim, .020, 'T~cloth', 5, 1)
    m.tone = .15
    for i in range(20):                                 # hanging shreds
        a = TAU * i / 20 + .1
        z = .55 + .55 * abs(sin(i * 1.9))
        c = cloak((a / TAU) % 1, min(1, z / 1.68))
        m.leaf(c + Vector((cos(a), sin(a), 0)) * .02, (cos(a) * .22, sin(a) * .22, -1), (cos(a), sin(a), .1), .34 + .2 * abs(sin(i)), .10, 'T~cloth', .15, True, .3)
    m.tone = 0
    m.torus(0, 0, 1.155, .305, .022, 'T~cloth', 26, 5)
    for s in (-1, 1):
        m.tube([(s * .04, .315, 1.15), (s * .08, .36, .92), (s * .06, .37, .70)], [.02, .017, .012], 'T~cloth', 5, 2)

@life('shade_arm', 600)                                 # shoulder at the origin, hanging to -.95: a wide torn sleeve and a bony hand
def _(m):
    m.grid(lambda u, v: Vector((cos(TAU * u) * (.055 + .075 * (1 - v) ** 1.5), sin(TAU * u) * (.06 + .10 * (1 - v) ** 1.5) - .05 * (1 - v), -.62 * (1 - v) + (.10 * (round(u * 16) % 2) if v == 0 else 0))), 16, 5, 'T~cloth', cap=(True, True))
    m.light = .5
    m.tube([(0, 0, -.45), (0, .01, -.70)], [.026, .020], 'T~plain', 6, 1); m.ball(0, .012, -.72, .034, 'T~plain', 1, sx=.6, sz=1.2)
    hand(m, -.74, .012, .0095, .20, 'T~plain', 'T~plain', .04)

@life('crook', 1400)                                     # the Warden's staff, 3 m, its lamp hangs from the hook at (0, .34, 2.52); T = wood
def _(m):
    m.tube([(0, 0, 0), (.02, .01, .7), (-.015, -.01, 1.5), (.01, .0, 2.3), (0, .02, 2.72), (0, .12, 2.95), (0, .27, 2.93), (0, .345, 2.78), (0, .33, 2.66)], [.034, .040, .036, .042, .040, .038, .034, .028, .016], 'T~wood', 8, 3)
    for z, a in ((.55, .4), (1.2, 2.2), (1.9, 4.1)):
        m.tube([(0, 0, z), (cos(a) * .05, sin(a) * .05, z + .05), (cos(a) * .075, sin(a) * .075, z + .10)], [.03, .018, .006], 'T~wood', 5, 2)
    for z in (1.42, 1.48, 1.54, 1.60):
        m.torus(-.013, -.008, z, .042, .012, '#7a6a52~cloth', 12, 5)
    for k in range(3):
        m.torus(0, .337, 2.655 - k * .045, .020, .0055, 'M#8f97a3', 10, 4, axis='x' if k % 2 else 'y')
    for i in range(5):                                  # charms on a string
        m.leaf((.045, .02, 1.40 - .02 * i), (.12 * cos(i), .12 * sin(i * 2), -1), (cos(i * 1.3), sin(i * 1.3), .1), .16, .045, '#cfd6e4~cloth', .1, True, .5)

# ---------- storm: the dog, drawn .27 above the ground (legs from hip height .30, tail from .62) ----------
@life('dog', 3100)
def _(m):
    F, C, D = '#c08a4a~plain', '#ead2ab~plain', '#8a5a2b~plain'
    def body(q):
        for x, y, z, r, sx, sy, sz in [(0, -.27, .19, .135, 1.05, 1.0, 1.05), (0, -.08, .18, .120, 1.05, 1.4, 1.0), (0, .14, .18, .155, 1.0, 1.15, 1.12), (0, .28, .29, .105, 1, 1, 1.2), (0, .36, .40, .100, 1, 1, 1.1)]:
            q.ball(x, y, z, r, F, 2, sx, sy, sz)
        for s in (-1, 1):
            q.ball(s * .10, .20, .10, .075, F, 2, sz=1.3); q.ball(s * .10, -.28, .12, .085, F, 2, sz=1.2)
    def head(q):
        q.ball(0, .43, .465, .140, F, 3, 1.05, 1.0, .98); q.ball(0, .56, .425, .075, F, 2, 1.0, 1.35, .85); q.ball(0, .665, .430, .052, F, 2, 1.1, 1, .85)
        for s in (-1, 1):
            q.ball(s * .066, .50, .425, .062, F, 2); q.ball(s * .055, .53, .53, .036, F, 1)
    m.fuse(body, F, .020, 5, 620); m.fuse(head, F, .016, 4, 520)
    t = m.surface()
    m.decal(t, (0, .60, .40), (1, 0, 0), (0, -.35, 1), [(cos(TAU * i / 12) * .056, sin(TAU * i / 12) * .060) for i in range(12)][::-1], C, .004, .03)
    m.strip(t, [(0, .46, .62), (0, .56, .53), (0, .64, .50)], [.030, .042, .055], C, .004, 3, 2, toward=(0, -.4, -1))
    m.decal(t, (0, .24, .13), (-1, 0, 0), (0, .25, 1), [(cos(TAU * i / 14) * .095, sin(TAU * i / 14) * .15) for i in range(14)], C, .005, .05)
    m.ball(0, .722, .462, .026, 'S#1c1410', 2, sx=1.25, sz=.85)
    m.tube([(0, .715, .440), (0, .712, .410)], .004, '#1c1410', 4, 1)
    for s in (-1, 1):
        m.tube([(0, .712, .408), (s * .030, .690, .392), (s * .050, .640, .394)], .0042, '#1c1410', 4, 2)
        eye(m, s * .066, .548, .492, .0205, '#111111', (s * .35, 1, .2)); m.torus(s * .066, .545, .492, .0215, .0048, D, 10, 4, axis='y')
        # hanging ears with a lighter inside
        m.skin([[(s * (.112 + dx), .425 + dy + w * cos(TAU * i / 6), z + h * sin(TAU * i / 6)) for i in range(6)] for dx, dy, z, w, h in ((-.012, 0, .572, .046, .014), (.030, .012, .566, .062, .016), (.058, .022, .515, .066, .016), (.060, .026, .440, .054, .014), (.052, .026, .388, .024, .008))], D, 1)
        for k in range(3):
            m.raw([(s * (.045 + .010 * k), .672, .418 - .011 * k), (s * (.045 + .010 * k), .672, .421 - .011 * k), (s * (.125 + .012 * k), .700 - .012 * k, .428 - .028 * k)], [(0, 1, 2)], '#3b2a1c', True)
    m.tube([(0, .690, .385), (0, .725, .355), (0, .728, .315)], [.020, .022, .016], 'S#e2607a', 6, 3) if False else m.skin([[(x * w, .690 + y, z + h * k) for x, k in ((-1, 0), (-.5, 1), (.5, 1), (1, 0), (.5, -1), (-.5, -1))] for w, y, z, h in ((.018, -.03, .392, .005), (.021, .012, .384, .006), (.022, .030, .352, .006), (.013, .028, .322, .004))], 'S#e2607a', 1)
    m.torus(0, .315, .335, .108, .0165, 'S#dc2626', 20, 6, axis='z') if False else None
    with m.at(0, .312, .318, rx=-.62):
        m.lathe([(.108, -.020), (.120, -.018), (.122, 0), (.120, .018), (.108, .020)], '#dc2626~cloth', 20)
        for i in range(8):
            a = TAU * i / 8 + .2
            m.ball(cos(a) * .121, sin(a) * .121, 0, .0062, 'M#e8c35a', 0)
        m.torus(0, .128, -.026, .012, .003, 'M#e8c35a', 10, 4, axis='x'); m.cyl(0, .131, -.055, .021, .006, 'M#e8c35a', 14, axis='y')
    fur(m, t, coat(t, [(.29, .20, 7), (.27, .13, 7), (.24, .06, 7)], arc=(pi * .72, pi * 1.28)), C, .085, .8, (0, -.35, -1), .20)
    fur(m, t, [(s * .16, .37, z) for s in (-1, 1) for z in (.40, .46)], F, .075, .8, (0, -.8, -.6), .22)
    fur(m, t, [(x, -.40, z) for x, z in ((-.08, .20), (0, .24), (.08, .20), (-.05, .13), (.05, .13), (0, .17))], F, .075, .8, (0, -.4, -1), .16, .10)
    fur(m, t, [(x, .40, .62) for x in (-.03, 0, .03)], F, .065, .8, (0, -1, .1), .35)

@life('dog_leg', 560)                                   # hip at the origin, paw at -.30, toes to +Y
def _(m):
    F, C = '#c08a4a~plain', '#ead2ab~plain'
    m.fuse(lambda q: [q.ball(0, 0, -.02, .058, F, 2, sz=1.3), q.tube([(0, 0, -.04), (0, -.010, -.14), (0, .002, -.25)], [.050, .037, .031], F, 10, 2), q.ball(0, .022, -.272, .040, F, 2, sx=1.05, sy=1.35, sz=.72)], F, .0118, 4, 230)
    for k in (-1, 0, 1):
        m.ball(k * .022, .064 - abs(k) * .006, -.280, .017, C, 1); m.ball(k * .022, .080 - abs(k) * .006, -.284, .006, '#1c1410', 0)

@life('dog_tail', 290)                                  # root at the origin, up and back along +Z, .34 long
def _(m):
    F = '#c08a4a~plain'
    k = m._part(lambda q: q.tube([(0, 0, -.02), (0, -.015, .10), (0, .01, .22), (0, .05, .33)], [.028, .036, .034, .006], F, 8, 3))
    t = k.surface(); m._take(k._mesh())
    fur(m, t, [(.06 * cos(a), .06 * sin(a), z) for z, o in ((.03, 0), (.09, .5), (.15, 0), (.21, .5), (.26, 0)) for a in (TAU * (o + i) / 7 for i in range(7))], F, .095, .75, (0, .05, 1), .22)
    fur(m, t, [(.04 * cos(a), .035 + .04 * sin(a), .30) for a in (TAU * i / 6 for i in range(6))], '#ead2ab~plain', .085, .8, (0, .3, 1), .12)

# ---------- lantern: wolf, bear and alpha (stretched by the game), drawn .38 above the ground ----------
@life('beast', 2700)
def _(m):
    F, B = 'T~plain', 'U~plain'
    def body(q):
        for x, y, z, r, sx, sy, sz in [(0, -.34, .24, .165, 1.05, 1.0, 1.08), (0, -.12, .22, .150, 1.05, 1.45, 1.02), (0, .16, .24, .205, 1.0, 1.05, 1.08), (0, .34, .35, .150, 1.05, 1.0, 1.1), (0, .46, .44, .130, 1.05, 1, 1.05)]:
            q.ball(x, y, z, r, F, 2, sx, sy, sz)
        for s in (-1, 1):
            q.ball(s * .13, .24, .14, .095, F, 2, sz=1.4); q.ball(s * .12, -.34, .16, .105, F, 2, sz=1.3)
    def head(q):
        q.ball(0, .60, .485, .135, F, 3, 1.08, 1.05, .92); q.ball(0, .74, .445, .080, F, 2, .92, 1.4, .82); q.ball(0, .85, .450, .050, F, 2, 1.0, 1, .85)
        for s in (-1, 1):
            q.ball(s * .075, .66, .43, .060, F, 2); q.ball(s * .055, .70, .555, .032, F, 1)
    m.fuse(body, F, .026, 5, 560); m.fuse(head, F, .018, 4, 500)
    t = m.surface()
    m.decal(t, (0, .79, .43), (1, 0, 0), (0, -.35, 1), [(cos(TAU * i / 12) * .060, sin(TAU * i / 12) * .080) for i in range(12)][::-1], B, .005, .04)
    m.ball(0, .905, .478, .027, 'S#111111', 2, sx=1.25, sz=.85)
    for s in (-1, 1):
        m.tube([(0, .897, .440), (s * .032, .872, .418), (s * .058, .800, .414)], .0050, '#111111', 4, 2)
        m.raw([(s * .024 - .008, .884, .424), (s * .024 + .008, .884, .424), (s * .024, .894, .424), (s * .025, .888, .386)], [(1, 0, 3), (2, 1, 3), (0, 2, 3)], '#f3ead2~plain')
        eye(m, s * .070, .705, .520, .0195, '#d9982a', (s * .4, 1, .15)); m.ball(s * .0745, .7235, .5225, .0085, 'S#0a0a0a', 1)
        m.tube([(s * .036, .735, .528), (s * .070, .722, .548), (s * .104, .690, .540)], [.006, .010, .005], F, 5, 2)
        # upright ears, darker inside
        with m.at(s * .092, .555, .585, ry=s * .22, rx=-.10):
            m.skin([[(cos(TAU * i / 6) * w, sin(TAU * i / 6) * d + o, z) for i in range(6)] for z, w, d, o in ((-.03, .052, .034, 0), (.03, .050, .026, .004), (.08, .032, .018, .008), (.128, .008, .006, .010))], F, 1)
            m.light = -.35; m.raw([(-.030, .034, .0), (.030, .034, .0), (0, .024, .095)], [(1, 0, 2)], F); m.light = 0
    for i in range(6):                                  # whiskers and a ruff
        s = -1 if i % 2 else 1
        m.raw([(s * .045, .845, .43 + .008 * i), (s * .045, .845, .433 + .008 * i), (s * .16, .85, .41 + .018 * i)], [(0, 1, 2)], '#d8d3c8', True)
    m.tone = .10
    fur(m, t, coat(t, [(-.44, .26, 8), (-.36, .24, 12), (-.27, .23, 13), (-.18, .22, 13), (-.09, .22, 13), (0, .22, 14), (.09, .23, 15)], arc=(-pi * .70, pi * .70)), F, .135, .85, (0, -1, -.12), .14)
    fur(m, t, coat(t, [(-.22, .22, 4), (-.10, .22, 4), (.02, .22, 5), (.14, .24, 5)], arc=(pi * .72, pi * 1.28)), B, .125, .9, (0, -1, 0), .12)
    fur(m, t, coat(t, [(.18, .25, 16), (.26, .29, 15), (.34, .35, 14), (.41, .40, 13), (.47, .44, 12)]), F, .175, .85, (0, -1, -.25), .30, .06)
    fur(m, t, [(s * .15, .60, z) for s in (-1, 1) for z in (.41, .47, .53)], B, .10, .8, (0, -1, -.25), .30)

@life('bear', 2700)                                     # drawn .38 above the ground, T = fur, U = muzzle and belly
def _(m):
    F, B = 'T~plain', 'U~plain'
    def body(q):
        for x, y, z, r, sx, sy, sz in [(0, -.36, .33, .33, 1.08, .95, 1), (0, -.04, .31, .32, 1.1, 1.3, 1), (0, .26, .36, .31, 1.08, 1, 1.02), (0, .22, .58, .20, 1.1, 1.2, .9), (0, .50, .47, .235, 1.08, 1.1, 1)]:
            q.ball(x, y, z, r, F, 2, sx, sy, sz)
        for s in (-1, 1):
            q.ball(s * .27, .40, .12, .155, F, 2, sz=1.35); q.ball(s * .27, -.41, .12, .165, F, 2, sz=1.3)
    def head(q):
        q.ball(0, .73, .505, .205, F, 3, 1.08, 1.0, .95); q.ball(0, .91, .435, .112, F, 2, 1.0, 1.35, .88); q.ball(0, 1.02, .445, .072, F, 2, 1.1, .9, .85)
        for s in (-1, 1):
            q.ball(s * .115, .80, .42, .095, F, 2); q.ball(s * .080, .865, .565, .046, F, 1); q.ball(s * .155, .655, .68, .062, F, 2, sy=.6)
    m.fuse(body, F, .042, 5, 560); m.fuse(head, F, .026, 4, 560)
    t = m.surface()
    m.decal(t, (0, .98, .46), (1, 0, 0), (0, -.35, 1), [(cos(TAU * i / 14) * .098, sin(TAU * i / 14) * .125) for i in range(14)][::-1], B, .006, .05)
    m.ball(0, 1.085, .487, .040, 'S#111111', 2, sx=1.3, sz=.85)
    for s in (-1, 1):
        m.tube([(0, 1.082, .440), (s * .045, 1.045, .402), (s * .082, .955, .392)], .0065, '#111111', 4, 2)
        m.raw([(s * .034 - .011, 1.062, .410), (s * .034 + .011, 1.062, .410), (s * .034, 1.074, .410), (s * .036, 1.066, .358)], [(1, 0, 3), (2, 1, 3), (0, 2, 3)], '#f3ead2~plain')
        eye(m, s * .092, .905, .548, .0225, '#8a4b16', (s * .4, 1, .15)); m.ball(s * .097, .9265, .551, .0105, 'S#0a0a0a', 1)
        m.tube([(s * .05, .935, .572), (s * .092, .918, .590), (s * .135, .872, .576)], [.008, .014, .006], F, 5, 2)
        m.light = -.30; m.ball(s * .157, .690, .678, .038, F, 2, sy=.42); m.light = 0
    m.tone = .10
    fur(m, t, coat(t, [(-.60, .32, 9), (-.50, .33, 13), (-.40, .33, 15), (-.30, .32, 15), (-.20, .32, 15), (-.10, .32, 15), (0, .33, 15), (.10, .36, 16)], arc=(-pi * .72, pi * .72), far=.9), F, .185, .9, (0, -1, -.15), .13)
    fur(m, t, coat(t, [(.20, .38, 18), (.30, .41, 17), (.40, .44, 16), (.50, .47, 15), (.58, .48, 13)], far=.9), F, .200, .9, (0, -1, -.30), .22, .05)
    fur(m, t, [(s * .24, .74, z) for s in (-1, 1) for z in (.36, .44, .52)], F, .14, .85, (0, -1, -.35), .25)

@life('beast_leg', 700)                                 # hip at the origin, 1 unit long down to the paw (scaled by the game), toes to +Y
def _(m):
    F = 'T~plain'
    m.fuse(lambda q: [q.ball(0, 0, -.06, .19, F, 2, sx=.85, sz=1.25), q.tube([(0, 0, -.1), (0, -.05, -.42), (0, .0, -.86)], [.17, .115, .090], F, 8, 2), q.ball(0, .06, -.92, .125, F, 2, sx=1.0, sy=1.35, sz=.70)], F, .042, 3, 190)
    for k in (-1, 0, 1):
        m.ball(k * .070, .19 - abs(k) * .02, -.945, .055, F, 1); claw(m, k * .070, .225 - abs(k) * .02, -.945, (0, 1, -.2), .085, '#1b1716~plain')
    t = m.surface()
    fur(m, t, [(cos(a) * .3, sin(a) * .3, z) for z, o in ((-.06, 0), (-.20, .5), (-.34, 0), (-.48, .5)) for a in (TAU * (o + i) / 7 for i in range(7))], F, .24, .85, (0, -.15, -1), .10)

@life('beast_tail', 360)                                # root at the origin, 1 unit long along -Y, hanging a little
def _(m):
    F = 'T~plain'
    k = m._part(lambda q: q.tube([(0, .05, 0), (0, -.25, -.02), (0, -.62, -.04), (0, -1.0, .02)], [.07, .125, .150, .02], F, 8, 3))
    t = k.surface(); m._take(k._mesh()); m.tone = .08
    fur(m, t, [(.2 * cos(a), y, .2 * sin(a)) for y, o in ((-.08, 0), (-.22, .5), (-.36, 0), (-.50, .5), (-.64, 0)) for a in (TAU * (o + i) / 8 for i in range(8))], F, .29, .75, (0, -1, 0), .20)
    fur(m, t, [(.12 * cos(a), -.80, .12 * sin(a)) for a in (TAU * i / 7 for i in range(7))], 'U~plain', .27, .8, (0, -1, 0), .06)

# ---------- storm: the smiling mask ----------
@life('grin_mask', 1850, 60)
def _(m):
    def face(u, v, d=0.0):
        a, e = TAU * u, v
        r = .228 * (1 - e) * (1 - .10 * max(0, -sin(a)) * abs(cos(a)))
        x, z = cos(a) * r * .94, sin(a) * r * 1.04
        y = .105 * math.sqrt(max(0, 1 - (r / .240) ** 2)) - .03
        y += .016 * math.exp(-((x) ** 2 + (z + .015) ** 2) / .0010) + .012 * sum(math.exp(-((x - s * .115) ** 2 + (z + .055) ** 2) / .0022) for s in (-1, 1))      # nose, cheeks
        return (x * (1 - d * .02), y - d * .012, z * (1 - d * .02))
    m.grid(lambda u, v: face(1 - u, v), 40, 9, 'S#f4ecd8')                    # front
    m.light = -.4; m.grid(lambda u, v: face(u, v, 1), 40, 5, '#cfc3a6~plain'); m.light = 0
    m.tube([Vector(face(i / 28, 0)) for i in range(28)], .007, 'S#d9ceb2', 5, 1, closed=True)
    t = m.surface()
    F = dict(o=(0, .3, 0), u=(-1, 0, 0), v=(0, 0, 1))
    def put(pts, mat, lift, fine=.03):
        m.decal(t, F['o'], F['u'], F['v'], pts, mat, lift, fine)
    for s in (-1, 1):
        ey = [(.030, .036), (.052, .066), (.090, .078), (.126, .062), (.140, .034), (.112, .046), (.086, .052), (.056, .046)]      # laughing eyes, curved up
        ey = [(s * x, z) for x, z in ey]
        put(ey if s < 0 else ey[::-1], '#0c0e14~plain', .003)
        br = [(s * x, z) for x, z in ((.030, .098), (.082, .122), (.136, .100), (.132, .092), (.082, .110), (.034, .090))]
        put(br if s < 0 else br[::-1], '#3a2a20~plain', .003)
        ck = [(s * .128 + cos(TAU * i / 12) * .032, -.030 + sin(TAU * i / 12) * .032) for i in range(12)]
        put(ck, '#d9534f~plain', .0025)
        m.torus(s * .222, -.004, .030, .010, .0035, 'M#8b8f98', 10, 4, axis='x'); m.tube([(s * .222, -.014, .030), (s * .200, -.09, .020), (s * .12, -.13, .010)], .006, '#7f1d1d~cloth', 4, 2)
    top = [(-.150, -.052), (-.100, -.078), (-.050, -.090), (0, -.094), (.050, -.090), (.100, -.078), (.150, -.052)]
    low = [(.128, -.108), (.085, -.142), (.040, -.160), (0, -.165), (-.040, -.160), (-.085, -.142), (-.128, -.108)]
    put((top + low)[::-1], '#120a0c~plain', .003, .03)
    for k in range(9):                                                         # a wide row of teeth
        x = -.112 + k * .028
        z0 = -.080 - .016 * (1 - (x / .15) ** 2); z1 = -.118 - .024 * (1 - (x / .13) ** 2)
        put([(x - .0125, z1), (x + .0125, z1), (x + .0125, z0), (x - .0125, z0)], 'S#f8f4e6', .007, 0)
    m.strip(t, [(.05, .3, .20), (.075, .3, .14), (.055, .3, .095), (.085, .3, .07)], .0035, '#6b6250~plain', .003, 2, 1, soft=False, toward=(0, -1, 0))      # a crack

# ---------- Tung Tung Run: the carved log, 3 m. The game moves its jaw, arms and legs ----------
WOOD, LIMB, BARK = '#a5703c~woody', '#6f4724~woody', '#463121~bark'
LOG = [(.50, .36), (.515, .42), (.56, .470), (.66, .495), (.96, .500), (1.42, .488), (1.98, .500), (2.40, .515), (2.74, .500), (2.84, .488), (2.91, .468), (2.95, .435)]
def girth(z):
    for (a, p), (b, q) in zip(LOG, LOG[1:]):
        if z <= b:
            return p + (q - p) * max(0, z - a) / (b - a)
    return LOG[-1][1]
hump = lambda x, z, cx, cz, rx, rz: math.exp(-((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2)

@life('tung', 10400, 42)
def _(m):
    Z = [.50, .515, .56, .66, .80, .96, 1.12, 1.27, 1.39, 1.46, 1.50, 1.56, 1.64, 1.72, 1.80, 1.86, 1.90, 1.97, 2.04, 2.11, 2.18, 2.25, 2.32, 2.38, 2.43, 2.48, 2.53, 2.59, 2.67, 2.76, 2.84, 2.91, 2.95]
    nu, nv = 52, len(Z) - 1
    turn = lambda u: pi / 2 + pi * (.56 * (2 * u - 1) + .44 * (2 * u - 1) ** 3)            # more points on the face
    mouth = lambda a, z: abs(a - pi / 2) < .52 - .5 * abs(z - 1.68) and 1.495 < z < 1.865
    def log(u, v):
        a, j = turn(u), round(v * nv)
        z, i = Z[j], round(u * nu)
        r = girth(z)
        x = r * cos(a)
        r += .016 * noise.noise(Vector((cos(a) * 1.7, sin(a) * 1.7, z * 1.2)))
        if sin(a) > .15:
            for s in (-1, 1):
                r -= .085 * hump(x, z, s * .185, 2.235, .115, .110)                          # eye sockets, brows, cheeks
                k = max(0, min(1, (s * x - .05) / .31)); d = math.hypot(s * x - .05 - k * .31, z - 2.395 - k * .13)
                r += .055 * math.exp(-(d / .050) ** 2) + .034 * hump(x, z, s * .275, 2.00, .10, .085)
            r += .030 * hump(x, z, 0, 1.92, .20, .035) - (.150 if mouth(a, z) else 0)
        return (r * cos(a), r * sin(a), z)
    def skin(i, j):
        a, z = turn((i + .5) / nu), (Z[j] + Z[j + 1]) / 2
        return '#1d0c08~plain' if mouth(a, z) else WOOD
    m.grid(log, nu, nv, skin, cap=(True, False), along=(0, 0, 1))
    t = m.surface()
    ridge = lambda a, z: .016 * (round(a * 46 / TAU) % 2) + .020 * noise.noise(Vector((cos(a) * 5, sin(a) * 5, z * 4)))
    torn = lambda a: .74 + .98 * max(0, -sin(a)) + .30 * noise.noise(Vector((cos(a) * 2.4, sin(a) * 2.4, 1.3))) + .11 * noise.noise(Vector((cos(a) * 9, sin(a) * 9, 4)))
    rim = lambda a: 2.79 + .20 * noise.noise(Vector((cos(a) * 2.1, sin(a) * 2.1, 7.7))) - .07 * noise.noise(Vector((cos(a) * 9, sin(a) * 9, 2)))
    def rind(lo, hi, steps, up):                                                            # bark that is left, with a torn edge
        def f(u, v):
            a, k = TAU * u, steps[round(v * (len(steps) - 1))]
            z = lo(a) + (hi(a) - lo(a)) * k[0]
            g = girth(z) + .016 * noise.noise(Vector((cos(a) * 1.7, sin(a) * 1.7, z * 1.2)))
            r = g + (k[1] + ridge(a, z) if k[1] > 0 else k[1])
            return (r * cos(a), r * sin(a), z)
        m.grid(f, 46, len(steps) - 1, BARK, along=(0, 0, 1))
    rind(lambda a: .500, torn, [(0, -.03), (0, .022), (.10, .034), (.38, .036), (.70, .032), (.97, .026), (1, -.02)], True)
    rind(rim, lambda a: 2.952, [(0, -.02), (.10, .024), (.50, .034), (.92, .026), (1, .004), (1, -.03)], False)
    m.grid(lambda u, v: (girth(2.95) * (1 - v) * cos(TAU * u), girth(2.95) * (1 - v) * sin(TAU * u), 2.95 - .030 * sin(min(1, v * 2.2) * pi / 2) + .006 * sin(v * 40)), 26, 9, lambda i, j: ('#d9b176~plain', '#b88a4e~plain')[j % 2] if j else '#8a5c30~plain')      # growth rings
    def at(a, z, lift=.004):
        hit = t.ray_cast(Vector((cos(a) * 2, sin(a) * 2, z)), Vector((-cos(a), -sin(a), 0)))
        return hit[0] + Vector((cos(a), sin(a), 0)) * lift
    for a, P in ((2.30, [(0, 2.945), (.05, 2.84), (-.02, 2.72), (.06, 2.62), (.02, 2.50)]), (.42, [(0, 2.945), (-.05, 2.80), (.03, 2.66), (-.01, 2.56)]), (4.6, [(0, 2.945), (.06, 2.75), (-.02, 2.55), (.05, 2.30), (.01, 2.10)]), (2.75, [(.02, 1.62), (-.03, 1.45), (.04, 1.30), (0, 1.14)])):
        P = [at(a + d, z, 0) for d, z in P]                                                 # cracks where the wood dried
        m.strip(t, P, [.004] + [.022] * (len(P) - 2) + [.004], '#20120a~plain', .004, 3, 1, soft=False)
    for a, z, r in ((.10, 1.28, .085), (3.35, 2.05, .070), (5.1, 1.95, .095)):              # knots
        p = at(a, z)
        with m.at(p.x, p.y, p.z, rz=a - pi / 2):
            m.torus(0, .004, 0, r, r * .26, WOOD, 14, 5, axis='y'); m.torus(0, .010, 0, r * .52, r * .14, LIMB, 10, 4, axis='y'); m.ball(0, 0, 0, r * .42, '#3a2212~plain', 1, sy=.35)
    for s in (-1, 1):
        x, y, z = s * .185, .405, 2.235
        globe(m, x, y, z, .128, (-s * .26, 1, -.08), '#f3eedb', '#e07a18')
        with m.at(x, y, z, ry=-s * .42):                                                    # heavy lids, low on the inside
            lid = lambda lo, hi, r: (lambda u, v: (lambda f, e, q: (q * cos(e) * sin(f), q * cos(e) * cos(f), q * sin(e)))(1.75 - 3.5 * u, lo + (hi - lo) * v, r if 0 < v else .126))
            m.grid(lid(.42, 1.5, .143), 12, 4, WOOD, closed=False); m.light = -.12
        with m.at(x, y, z, ry=s * .10):
            m.grid(lambda u, v: lid(-1.25, -.62, .141)(u, 1 - v if v == 1 else v), 12, 3, WOOD, closed=False); m.light = 0
        m.tube(hug(t, [(s * .035, .6, 2.375), (s * .13, .6, 2.425), (s * .25, .6, 2.480), (s * .375, .5, 2.545)], .018), [.022, .040, .036, .012], '#38220f~woody', 7, 2)      # brows
        m.ball(s * .490, 0, 1.92, .100, LIMB, 2, rough=.05)                                  # shoulders
    m.tube([(0, .44, 2.19), (0, .545, 2.13), (0, .625, 2.06), (0, .650, 2.02)], [.036, .055, .070, .058], WOOD, 12, 3); m.ball(0, .652, 2.018, .066, WOOD, 2)
    for s in (-1, 1):
        m.ball(s * .052, .625, 2.005, .036, WOOD, 1); m.ball(s * .034, .685, 1.982, .014, '#1d0c08~plain', 1)
    for k in range(8):                                                                      # upper teeth, no two alike
        a, h = pi / 2 + (k - 3.5) * .118, (.070, .085, .062, .100, .096, .066, .090, .060)[k]
        with m.at(cos(a) * .474, sin(a) * .474, 1.868, rz=a - pi / 2, ry=.05 * (k % 3 - 1)):
            m.box(0, 0, -h, .050, .026, h, 'S#eadcb6~plain', .008, taper=1.25)
    m.ball(0, .355, 1.60, .125, 'S#8f2f30~plain', 2, sy=.9, sz=.34)
    m.tube([(.44, .10, 2.58), (.545, .125, 2.67), (.66, .14, 2.80)], [.040, .030, .014], LIMB, 7, 2); m.tube([(.55, .125, 2.68), (.64, .06, 2.70)], [.018, .008], LIMB, 5, 1)      # a last twig
    for p, d, n in (((.655, .14, 2.795), (.6, .1, .7), (-.5, .6, .6)), ((.62, .135, 2.76), (.75, .45, .1), (0, .4, .9)), ((.64, .06, 2.70), (.7, -.5, .15), (0, .3, .9)), ((.60, .13, 2.73), (-.1, .7, .5), (-.6, -.2, .7))):
        m.leaf(p, d, n, .150, .55, m.rnd.choice(('#4d8f3a~leaf', '#5fa548~leaf', '#3f7a30~leaf')), both=True)
    for a, z, r in ((3.85, 1.52, .105), (4.02, 1.40, .080), (3.72, 1.36, .070)):             # shelf fungus on the bark side
        p = at(a, z, .01)
        m.ball(p.x, p.y, p.z, r, '#c98f52~plain', 2, sz=.26); m.ball(p.x, p.y, p.z - r * .06, r * .93, '#efe0bf~plain', 1, sz=.24)

@life('tung_jaw', 700, 42)                               # drawn in the place of the log, the game lets it drop
def _(m):
    P = [(-.040, 1.430), (.018, 1.440), (.034, 1.520), (.036, 1.640), (.026, 1.695), (-.035, 1.705)]
    def lip(u, v):
        a, (o, z) = pi / 2 + (u * 2 - 1) * .60, P[round(v * 5)]
        k = 1 - abs(u * 2 - 1) ** 6
        return ((.492 + o * k - .035 * (1 - k)) * cos(a), (.492 + o * k - .035 * (1 - k)) * sin(a), 1.57 + (z - 1.57) * (1 - .25 * abs(u * 2 - 1) ** 4))
    m.grid(lip, 16, 5, WOOD, closed=False, along=(0, 0, 1))
    for k in range(7):
        a, h = pi / 2 + (k - 3) * .130, (.055, .080, .060, .072, .052, .086, .058)[k]
        with m.at(cos(a) * .474, sin(a) * .474, 1.695, rz=a - pi / 2, ry=.06 * ((k + 1) % 3 - 1)):
            m.box(0, 0, 0, .050, .026, h, 'S#eadcb6~plain', .008, taper=.78)

@life('tung_arm', 1250, 50)                              # shoulder at the origin; the fist at -.70 holds what points forward
def _(m):
    m.tube([(0, 0, .03), (.055, -.020, -.17), (.078, -.036, -.35)], [.066, .050, .054], LIMB, 9, 3); m.ball(.080, -.040, -.35, .068, LIMB, 2, rough=.10)
    m.tube([(.078, -.036, -.35), (.055, -.010, -.50), (.045, 0, -.64)], [.050, .042, .050], LIMB, 9, 3)
    m.tube([(.05, -.03, -.15), (.12, -.07, -.10), (.15, -.09, -.04)], [.022, .014, .006], LIMB, 5, 1); m.leaf((.15, -.09, -.05), (.4, -.3, .8), (.3, .8, .2), .10, .5, '#5fa548~leaf', both=True)
    m.ball(.052, 0, -.700, .080, LIMB, 2, sx=.50, sy=1.15, sz=1.0)
    for k in range(4):
        y = -.066 + k * .044
        m.tube([(cos(q) * .058, y + .004 * sin(q * 3 + k), -.700 + sin(q) * .058) for q in (.55, 1.45, 2.35, 3.25, 4.15, 4.8)], [.024, .024, .023, .021, .020, .012], LIMB, 6, 1)
    m.tube([(.055, .080, -.665), (.010, .108, -.640), (-.045, .100, -.655)], [.026, .024, .014], LIMB, 6, 2)

@life('tung_leg', 1000, 50)                              # hip at the origin, soles at -.58
def _(m):
    m.tube([(0, -.01, .06), (.014, .028, -.14), (.016, .044, -.28)], [.094, .076, .066], LIMB, 10, 3); m.ball(.016, .056, -.285, .078, LIMB, 2, rough=.08)
    m.tube([(.016, .044, -.28), (.006, .004, -.42), (0, -.010, -.535)], [.066, .054, .068], LIMB, 10, 3)
    for x, y, r in ((-.085, .215, .040), (.004, .250, .046), (.092, .205, .038), (.010, -.125, .036)):      # roots for toes
        m.tube([(0, -.005, -.500), (x * .55, y * .55, -.528), (x, y, -.580 + r)], [.058, r * 1.15, r * .75], LIMB, 7, 2); m.ball(x, y, -.580 + r * .80, r * .80, LIMB, 1)

# ---------- plain parts for figures that a game builds itself: unit size, front +Y stays flat ----------
@model('items', 'u_body', angle=50, ground=False)
def _(m):
    m.box(0, 0, -0.5, 1, 1, 1, 'T', 0.14, 2)

@model('items', 'u_limb', angle=60, ground=False)      # slightly tapered, rounded ends
def _(m):
    ring = lambda s: [(math.cos(TAU * (i + 0.5) / 8) * s / math.cos(TAU / 16), math.sin(TAU * (i + 0.5) / 8) * s / math.cos(TAU / 16)) for i in range(8)]
    sec = [(-0.5, 0.30), (-0.44, 0.42), (0.3, 0.48), (0.45, 0.45), (0.5, 0.34)]
    with m.at(rx=math.pi / 2):
        m.loft([(z, ring(s)) for z, s in sec], 'T')

@model('items', 'u_head', angle=50, ground=False)
def _(m):
    m.box(0, 0, -0.5, 1, 1, 1, 'T', 0.19, 2)
