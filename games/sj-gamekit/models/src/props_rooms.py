"""Furniture and fittings (pack 'indoor'), made by hand. Fronts face +Y. The games fit most of them into boxes, so sizes, origins and
what T colours have to stay as they are; the sofa has its back at -X, the bed its pillows at -Y, the door is one unit wide and high."""
from lib import model, Model, TAU
from mathutils import Vector as V, noise
from props_gear import rounded, sphere, stroke, BOLT
from props_cars import both
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
W1, W2, W3, W4 = '#5a3a20~wood', '#6f4a2a~wood', '#432a17~wood', '#8a5c33~wood'
BRASS, GOLD, STEEL, IRON, DARK, CHROME, BLACK = 'M#c79a3a', 'M#d8ab45', 'M#aeb5c0', 'M#3b4049', 'M#2b2f38', 'C#e6eaf0', '#14161b~plain'
TURN = {'front': pi, 'back': 0, 'right': pi / 2, 'left': -pi / 2}


def room(name, tris=2000, angle=38, ground=True):
    return model('indoor', name, angle=angle, ground=ground, max_tris=tris, exact=True)

# ---------------------------------------------------------------- joinery
def on(m, side, a=0, out=0, z=0, **k):
    """work on a side as if it lay on the table: x to the right, y up, z towards the viewer; a, z = where on that side, out = how far from the middle"""
    q = TURN[side]
    return m.at(a * cos(q) + out * sin(q), a * sin(q) - out * cos(q), z, rx=pi / 2, rz=q, **k)

def rect(m, w, d, prof, mat, x=0, y=0, cap=(False, False), along=None):
    """a profile [(out, z), ...], from the bottom up, led round a w x d rectangle with mitred corners: mouldings, plinths, panels"""
    C, n = ((1, 1), (-1, 1), (-1, -1), (1, -1)), len(prof) - 1
    def f(u, v):
        (a, b), (o, z) = C[round(u * 4) % 4], prof[round(v * n)]
        return (x + a * (w / 2 + o), y + b * (d / 2 + o), z)
    return m.grid(f, 4, n, mat, cap=cap, along=along)

def rings(m, outline, prof, mat, cap=True, along=(0, 1, 0)):
    """the same for any outline(out) -> points, counter-clockwise"""
    R, n = [outline(o) for o, _ in prof], len(prof) - 1
    k = len(R[0])
    return m.grid(lambda u, v: (*R[round(v * n)][round(u * k) % k], prof[round(v * n)][1]), k, n, mat, cap=(False, cap), along=along)

def arched(w, h, rise, n=8, x=0, y=0):
    """outline of a panel with a round top"""
    def g(o):
        a, b, t = w / 2 + o, -h / 2 - o, h / 2 - rise
        return [(x - a, y + b), (x + a, y + b)] + [(x + a * cos(pi * k / n), y + t + (rise + o) * sin(pi * k / n)) for k in range(n + 1)]
    return g

LEAF = [(0, 0), (0, .018), (-.004, .022), (-.052, .022), (-.058, .010), (-.072, .010), (-.098, .018)]       # a door leaf: frame, groove, raised field
FIELD = [(.012, 0), (.012, .008), (.004, .013), (-.008, .012), (-.014, .003), (-.030, .003), (-.056, .011)]   # a raised field in a moulding, set on a flat board

def nails(m, pts, r, mat, out, h=None, seg=6):
    """low domed heads: upholstery nails, rivets, pegs; seg triangles each"""
    o = V(out).normalized()
    a = o.orthogonal().normalized()
    b, top = o.cross(a), o * (h or r * .55)
    for p in pts:
        p = V(p)
        m.raw([p + (a * cos(TAU * k / seg) + b * sin(TAU * k / seg)) * r for k in range(seg)] + [p + top], [(k, (k + 1) % seg, seg) for k in range(seg)], mat)

def bar(m, x, y, L, mat, r=.007, out=.042, up=False, seg=6):
    """a handle on a side (inside on())"""
    P = [(-L / 2, 0), (-L / 2, out * .78), (-L / 2 + out * .3, out), (L / 2 - out * .3, out), (L / 2, out * .78), (L / 2, 0)]
    m.tube([(x, y + a, z) if up else (x + a, y, z) for a, z in P], r, mat, seg, soft=False)

def knob(m, x, y, mat, s=1.0, seg=10):
    m.lathe([(r * s, z * s) for r, z in ((.017, 0), (.017, .004), (.009, .008), (.009, .018), (.021, .026), (.0245, .034), (.019, .043), (.0001, .047))], mat, seg, x, y)

def ring_pull(m, x, y, mat, r=.034):
    turned(m, x, y, [(.020, 0), (.020, .005), (.010, .010), (.009, .021)], mat, 7)
    m.tube([(x + sin(TAU * k / 11) * r, y - r * .92 - cos(TAU * k / 11) * r, .014) for k in range(11)], .0045, mat, 4, soft=False, closed=True)

def outline(w, d, sq=.32, n=24):
    """a rectangle with soft corners; sq 1 = ellipse"""
    P = lambda v: math.copysign(abs(v) ** sq, v)
    return [(P(cos(TAU * k / n)) * w / 2, P(sin(TAU * k / n)) * d / 2) for k in range(n)]

STUFFED = [(.02, -.5), (.62, -.5), (.90, -.42), (.985, -.20), (1, 0), (.985, .20), (.90, .40), (.66, .49), (.34, .5), (.02, .5)]
def cushion(m, x, y, z, w, d, h, mat, crown=.35, sq=.32, n=24, pipe=None, wob=0.0, dent=0.0, rx=0, ry=0, rz=0):
    """a stuffed cushion, z = its underside; crown: how much higher the middle is; pipe: material of the corded seam; dent: a hollow where somebody sat or slept"""
    O, J = outline(1, 1, sq, n), len(STUFFED) - 1
    off = m.rnd.random() * 40
    with m.at(x, y, z + h / 2, rx=rx, ry=ry, rz=rz):
        def f(u, v):
            k, q = STUFFED[round(v * J)]
            a, b = O[round(u * n) % n]
            up = (crown * (1 - k * k) - dent * math.exp(-(a * k * 3.2) ** 2 - (b * k * 3.2) ** 2)) if q > 0 else 0
            return (a * k * w, b * k * d, (q + up + (noise.noise((a * k * w * 7 + off, b * k * d * 7, q)) * wob if q > 0 else 0)) * h)
        m.grid(f, n, J, mat, cap=(False, True))
        if pipe:
            m.tube([(a * w * 1.004, b * d * 1.004, 0) for a, b in O], .0080, pipe, 3, soft=False, closed=True)

def slat(m, y, z, w, h, th, sag, mat, crest=0.0, n=8):
    """a curved board across the back of a chair: its middle set back by sag, its upper edge raised by crest"""
    E = ((1, 0), (1, 1), (0, 1), (0, 0))
    def f(u, v):
        a, b = E[round(u * 4) % 4]
        k = 1 - (2 * v - 1) ** 2
        return ((v - .5) * w, y - sag * k + a * th, z + b * (h + crest * k))
    m.grid(f, 4, n, mat, cap=(True, True), along=(1, 0, 0))

def turned(m, x, y, prof, mat, seg=10, z=0):
    old, m.facets = m.facets, True
    m.lathe(prof, mat, seg, x, y, z)
    m.facets = old

LIMP = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
def book(m, x, y, z, w, d, h, mat, band=None, lean=0.0):
    """a book standing on a shelf, its round spine to +Y"""
    s, r = w / 2, min(.016, w * .3)
    o = [(s, -d / 2), (s, d / 2 - r), (s * .55, d / 2 - r * .15), (-s * .55, d / 2 - r * .15), (-s, d / 2 - r), (-s, -d / 2)]
    n = len(o)
    with m.at(x, y, z, ry=lean):
        m.raw([(a, b, 0) for a, b in o] + [(a, b, h) for a, b in o] + [(a * (.80 if b > 0 else .96), b - (.012 if b > 0 else 0), h) for a, b in o],
              [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)] + [(n + k, n + k + 1, 2 * n + k + 1, 2 * n + k) for k in range(1, 4)], mat)
        m.raw([(a * (.80 if b > 0 else .96), b - (.012 if b > 0 else 0), h - .001) for a, b in o], [tuple(range(n))], '#e6dcc0~plain')
        if band:
            for q, t in ((.16, .012), (.82, .016)):
                P = [(a * 1.03, b + .0016) for a, b in o[1:5]]
                m.raw([(a, b, h * q) for a, b in P] + [(a, b, h * q + t) for a, b in P], [(k, k + 1, 5 + k, 4 + k) for k in range(3)], band)

def tome(m, x, y, z, w, d, h, mat, rz=0.0, trim=GOLD):
    """a book that lies flat, spine to -X"""
    b, old, m.sharp = .003 if trim else 0, m.sharp, True
    with m.at(x, y, z, rz=rz):
        m.box(0, 0, 0, w, d, h * .16, mat, b); m.box(0, 0, h * .84, w, d, h * .16, mat, b)
        m.box(.006, 0, h * .14, w - .026, d - .020, h * .72, '#e6dcc0~plain')
        m.box(-w / 2 + .004, 0, h * .06, .012, d, h * .88, mat, b)
        if trim:
            rect(m, w - .040, d - .040, [(0, h + .0008), (-.007, h + .0008)], trim)
            nails(m, [(a * (w / 2 - .014), b * (d / 2 - .014), h) for a in (-1, 1) for b in (-1, 1)], .009, trim, (0, 0, 1), .003, 4)
    m.sharp = old

# ---------------------------------------------------------------- storage
@room('shelf', 2500)
def _(m):
    for s in (-1, 1):
        m.box(s * .860, -.005, .08, .085, .84, 2.38, W1, .008)
        m.box(s * .860, .418, .10, .062, .016, 2.32, W2, .005)
        for z, h in ((.42, .56), (1.30, 1.00)):
            with on(m, 'right' if s > 0 else 'left', 0, .9025, z + (.22 if h > .9 else 0)):
                rect(m, .60, h, FIELD, W1, cap=(False, True), along=(0, 1, 0))
    m.box(0, -.405, .08, 1.70, .025, 2.36, W3, .002)
    m.tone = .05
    for k in range(5):
        m.box(0, -.01, .085 + k * .585, 1.65, .78, .045, W2, .008)
    m.tone = 0
    rect(m, 1.805, .84, [(0, 0), (.020, 0), (.020, .082), (.010, .096), (.004, .108), (-.08, .108)], W1, y=-.005)
    rect(m, 1.805, .84, [(-.03, 2.440), (.004, 2.440), (.004, 2.470), (.012, 2.480), (.022, 2.506), (.040, 2.532), (.045, 2.546), (.045, 2.590), (.036, 2.602), (.036, 2.62)], W1, y=0, cap=(False, True))
    n = 10
    m.prism([(.82, 2.455), (-.82, 2.455)] + [(mix(-.82, .82, k / n), 2.315 + .072 * sin(pi * k / n)) for k in range(n + 1)], .028, W1, 0, .402)
    cols = ['#7d2b2b', '#2c5078', '#3b6b45', '#a07a35', '#5f3a70', '#b9ab88', '#343b47', '#8a4a22', '#1f4d4a']
    lean, i = 0.0, 3
    for k in range(4):
        z, x, end = .130 + k * .585, -.79, .79
        while x < end - .07:
            if k == 1 and .16 < x < .55:                                    # room for a vase
                x = .56; lean = 0
            if k == 3 and -.30 < x < .10:                                   # a pile that lies flat
                for j, (w, d, h, c, a) in enumerate(((.36, .28, .075, 0, .05), (.33, .25, .060, 3, -.08), (.29, .22, .048, 4, .16))):
                    with m.at(-.10, .19, z + (0, .076, .137)[j], rz=pi / 2 + a):
                        tome(m, 0, 0, 0, d, w, h, cols[c] + '~plain', trim=None)
                x = .12; lean = 0
            w = min(m.rnd.uniform(.085, .150), end - x)
            h, d = m.rnd.uniform(.32, .455), m.rnd.uniform(.26, .36)
            if m.rnd.random() < .10 and x < end - .3:                       # a gap, the next one leans on its neighbour
                x += .055; lean = -.13
            c = cols[i % len(cols)]
            book(m, x + w / 2 + (h * .06 if lean else 0), .345 - d / 2 - m.rnd.uniform(0, .05), z + (.006 if lean else 0), w * .97, d, h, c + ('~cloth' if i % 3 else '~plain'), (GOLD, None, 'M#b9b2a0')[i % 3], lean)
            x += w + (h * .11 if lean else 0); lean = 0; i += 1 + (m.rnd.random() < .4)
    turned(m, .36, .14, [(.058, 0), (.105, .10), (.118, .17), (.100, .24), (.048, .305), (.044, .335), (.066, .375), (.036, .340)], 'S#3f6f8f', 14, .715)
    turned(m, .36, .14, [(.1165, .152), (.1200, .170), (.1155, .188)], GOLD, 14, .715)

def drawer(m, x, y, w, h, mat, pull, field=True):
    """a drawer front with its handle, on a side"""
    rect(m, w, h, [(0, 0), (0, .014), (-.005, .019), (-.022, .019), (-.030, .013)] if field else [(0, 0), (0, .014), (-.005, .019)], mat, x, y, (False, True), (1, 0, 0))
    pull(m, x, y)

@room('wardrobe', 2040)
def _(m):
    T = 'T~wood'
    m.box(0, -.01, .12, 1.25, .80, 2.04, T, .010)
    rect(m, 1.25, .80, [(-.03, 2.120), (.004, 2.120), (.004, 2.150), (.014, 2.160), (.024, 2.190), (.044, 2.214), (.052, 2.226), (.052, 2.262), (.040, 2.274), (.030, 2.300)], T, y=-.01, cap=(False, True))
    rect(m, 1.25, .80, [(.030, .100), (.030, .150), (.018, .162), (.006, .176)], T, y=-.01)
    for side, w, o in (('front', 1.31, .418), ('back', 1.31, .436), ('left', .85, .652), ('right', .85, .652)):   # plinth cut out between the feet
        with on(m, side, 0, o, 0):
            a, n = w / 2, 8
            P = [(-a, 0), (-a + .13, 0)] + [(-a + .13 + .05 * sin(pi / 2 * k / 3), .075 * k / 3) for k in range(1, 4)] + [(a - .13 - .05 * sin(pi / 2 * k / 3), .075 * k / 3) for k in range(3, 0, -1)] + [(a - .13, 0), (a, 0), (a, .105), (-a, .105)]
            m.raw([(x, y, .010) for x, y in P], [tuple(range(len(P)))], T)
    m.sharp = True
    for x in (-.588, .588):
        for y in (-.363, .343):
            m.box(x, y, 0, .130, .130, .11, T)
    m.sharp = False
    with on(m, 'front', 0, .390, 0):
        for s in (-1, 1):
            rect(m, .596, 1.605, [(0, 0), (0, .020), (-.005, .025)], T, s * .302, 1.300, (False, True), (0, 1, 0))
            with m.at(0, 0, .025):
                rings(m, arched(.40, .84, .16, 8, s * .302, 1.560), FIELD, T)
                rect(m, .40, .44, FIELD, T, s * .302, .800, (False, True), (0, 1, 0))
            m.box(s * .052, 1.195, .024, .034, .130, .006, BRASS, .003)
            knob(m, s * .052, 1.220, BRASS, .95)
            m.raw([(s * .052 + a, 1.160 + b, .0312) for a, b in ((-.004, -.014), (.004, -.014), (.0055, .004), (0, .010), (-.0055, .004))], [(0, 1, 2, 3, 4)], BLACK)
            for y in (.62, 1.30, 1.98):
                m.cyl(s * .604, y, .026, .009, .085, BRASS, 6, axis='y')
            drawer(m, s * .302, .330, .590, .270, T, lambda m, x, y: [(ring_pull(m, x + b, y + .015, BRASS)) for b in (-.14, .14)])
        for k in range(9):                                                  # a carved fan over the doors
            a = pi * (k + .5) / 9
            m.raw([(0, 2.128, .030), (cos(a - .15) * .085, 2.128 + sin(a - .15) * .055, .026), (cos(a) * .105, 2.128 + sin(a) * .068, .030), (cos(a + .15) * .085, 2.128 + sin(a + .15) * .055, .026), (cos(a) * .06, 2.128 + sin(a) * .038, .040)],
                  [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], T)
    for s in ('left', 'right'):
        with on(m, s, .01 if s == 'right' else -.01, .625, 0):
            rect(m, .60, .92, FIELD, T, 0, 1.57, (False, True), (0, 1, 0)); rect(m, .60, .70, FIELD, T, 0, .62, (False, True), (0, 1, 0))

@room('locker', 1800)
def _(m):
    T = 'T~metal'
    m.box(0, -.01, .075, 1.19, .81, 2.085, T, .010)
    m.box(0, -.01, 2.158, 1.20, .82, .042, T, .012)
    m.light = -.4; m.box(0, .0, .02, 1.12, .74, .06, T, .004); m.light = 0
    for x in (-.53, .53):
        for y in (-.34, .32):
            m.box(x, y, 0, .07, .07, .03, '#1a1c21~plain', .006)
    DIG = {'1': [(-.3, .5), (.05, 1), (.05, -1)], '4': [(.45, -1), (.45, 1), (-.55, -.35), (.75, -.35)], '7': [(-.55, 1), (.55, 1), (-.1, -1)], '2': [(-.5, .55), (0, 1), (.5, .5), (-.55, -1), (.6, -1)]}
    with on(m, 'front', 0, .395, 0):
        m.raw([(-.006, .10, .004), (.006, .10, .004), (.006, 2.14, .004), (-.006, 2.14, .004)], [(0, 1, 2, 3)], BLACK)
        for s in (-1, 1):
            x = s * .294
            rect(m, .556, 2.010, [(0, 0), (0, .024), (-.006, .030), (-.020, .030), (-.026, .025)], T, x, 1.115, (False, True), (0, 1, 0))
            for k, y in enumerate([1.93 - j * .052 for j in range(6)] + [.34 - j * .052 for j in range(3)]):      # louvres: a dark slot under a pressed lip
                a, b = .150, .012
                m.raw([(x - a, y - b, .0262), (x + a, y - b, .0262), (x + a, y + b * .6, .0262), (x - a, y + b * .6, .0262)], [(0, 1, 2, 3)], BLACK)
                m.raw([(x - a, y + b * 1.5, .026), (x + a, y + b * 1.5, .026), (x + a, y - b * .3, .041), (x - a, y - b * .3, .041), (x + a, y - b * .3, .026), (x - a, y - b * .3, .026)], [(3, 2, 1, 0), (2, 4, 1), (3, 0, 5), (3, 5, 4, 2)], T)
            m.box(x, 1.505, .025, .150, .062, .006, STEEL, .002); m.box(x, 1.505, .0305, .132, .044, .0012, '#efe9da~plain', .0004)
            for j, c in enumerate('14' if s > 0 else '27'):
                P = stroke([(a * .010, b * .013) for a, b in DIG[c]], .0050, 1, 2)
                m.raw([(x - .016 + j * .034 + a, 1.505 + b, .0325) for a, b in P], [tuple(range(len(P)))], '#1b1e25~plain')
            h = x - s * .215                                                 # the latch near the middle
            m.box(h, 1.100, .0245, .070, .230, .008, STEEL, .003)
            m.box(h, 1.085, .0320, .042, .150, .003, '#23262d~plain', .001)
            m.box(h, 1.120, .0330, .028, .110, .020, CHROME, .006, 1)
            for y in (.45, 1.115, 1.78):
                m.cyl(x + s * .284, y, .022, .010, .11, STEEL, 6, axis='y')
            nails(m, [(x + a * .245, y, .030) for a in (-1, 1) for y in (.16, 2.07)], .010, STEEL, (0, 0, 1), .005, 5)
        h = -.294 + .215                                                    # a padlock on one, stickers on the other
        m.box(h, .962, .036, .056, .050, .022, BRASS, .007, 2)
        m.tube([(h - .017, .985, .047), (h - .017, 1.010, .047), (h, 1.026, .047), (h + .017, 1.010, .047), (h + .017, .985, .047)], .0045, CHROME, 6, 2)
        m.raw([(h - .004, .950, .0585), (h + .004, .950, .0585), (h + .003, .966, .0585), (h - .003, .966, .0585)], [(0, 1, 2, 3)], BLACK)
        for (x, y, r, c, q) in ((.30, 1.29, .062, '#e0b63a~plain', .2), (.40, 1.20, .048, '#c0483f~plain', -.3)):
            P = [(x + cos(q + TAU * k / 12) * r, y + sin(q + TAU * k / 12) * r) for k in range(12)]
            m.raw([(a, b, .0264) for a, b in P], [tuple(range(12))], c)
        P = [(.30 + a * .036, 1.29 + b * .036) for a, b in BOLT]
        m.raw([(a, b, .0272) for a, b in P], [tuple(range(7))], '#2a2d35~plain')
    for s in ('left', 'right'):
        with on(m, s, 0, .595, 0):
            rect(m, .66, 1.86, [(.010, 0), (0, .006), (-.012, .006), (-.020, .001)], T, 0, 1.12, (False, True), (0, 1, 0))
            nails(m, [(a * .37, y, 0) for a in (-1, 1) for y in (.18, .82, 1.46, 2.08)], .011, T, (0, 0, 1), .005, 5)

@room('counter', 1750)
def _(m):
    F, B = '#a17e58~wood', '#8b6b4a~wood'
    m.box(0, 0, .10, 1.72, 1.66, .90, B, .006); m.box(0, 0, 0, 1.58, 1.52, .11, '#262320~plain', .004)
    m.box(0, 0, 1.012, 1.82, 1.84, .078, '#cbd5e1~stone', .024, 2)
    rect(m, 1.72, 1.66, [(0, .965), (.022, .972), (.022, .992), (.034, 1.002), (.034, 1.014)], F)
    for side in ('front', 'back'):
        with on(m, side, 0, .830, 0):
            for x in (-.425, .425):
                rect(m, .800, .585, LEAF, F, x, .425, (False, True), (0, 1, 0))
                bar(m, x - math.copysign(.335, x), .560, .150, STEEL, up=True)
                drawer(m, x, .848, .800, .195, F, lambda m, x, y: bar(m, x, y, .200, STEEL))
                for y in (.24, .61):
                    m.cyl(x + math.copysign(.403, x), y, .012, .008, .06, STEEL, 6, axis='y')
    for side in ('left', 'right'):
        with on(m, side, 0, .860, 0):
            for x in (-.40, .40):
                rect(m, .62, .66, FIELD, B, x, .535, (False, True), (0, 1, 0))

def strongbox(m, lid=0):                                                    # lid: how far it is open
    T, G, m.near = 'T~wood', 'M#c79a3a', .035
    P = [(-.02, .030)]
    for k in range(3):
        a, b = .034 + k * .156, .034 + k * .156 + .150
        P += [(-.006, a), (0, a + .007), (0, b - .007), (-.006, b)]
    rect(m, 1.02, .64, P + ([(-.02, .505), (-.05, .505), (-.05, .10)] if lid else [(-.02, .505)]), T, cap=(True, True), along=(1, 0, 0))
    arc = lambda q, o=0.0: ((.322 + o) * cos(q), .512 + (.286 + o) * sin(q))
    ring, n = [], 7
    for k in range(n):                                                      # the lid: seven planks bent to a barrel
        a, b = pi * k / n, pi * (k + 1) / n
        ring += [arc(a + .012, -.007), arc(a + .045), arc((a + b) / 2, .003), arc(b - .045), arc(b - .012, -.007)]
    ring = [(.322, .506)] + ring + [(-.322, .506)]
    with m.at(0, -.32, .506, rx=lid), m.at(0, .32, -.506):
        with m.at(rz=pi / 2):
            m.prism(ring, 1.02, 'T~woodx')
            for y in (-.400, 0, .400):                                          # iron bands over it, rivets on them
                o, i = [arc(pi * k / 10, .013) for k in range(11)], [arc(pi * k / 10, -.012) for k in range(11)]
                m.prism(o + i[::-1], .080 if y else .105, G, y=y)
            for y in (-.400, .400):
                for q in (.22, .40, .60, .78):
                    x, z = arc(pi * q, .013)
                    nails(m, [(x, y, z)], .015, 'M#e3bd62', (cos(pi * q) * .286, 0, sin(pi * q) * .322), .009)
        rect(m, 1.02, .64, [(-.01, .498), (.012, .498), (.012, .526), (-.01, .526)], G)
    rect(m, 1.02, .64, [(-.01, .456), (.011, .456), (.011, .492), (-.01, .492)], G)
    rect(m, 1.02, .64, [(-.05, .012), (.011, .012), (.011, .060), (-.01, .064)], G, cap=(True, False))
    m.sharp = True
    for x in (-.400, .400):
        for s in (-1, 1):
            m.box(x, s * .325, .05, .080, .018, .42, G)
            nails(m, [(x, s * .334, z) for z in (.115, .255, .395)], .015, 'M#e3bd62', (0, s, 0), .009)
    for a in (-1, 1):                                                       # corner irons and feet
        for b in (-1, 1):
            m.box(a * .483, b * .3255, .05, .070, .016, .42, G); m.box(a * .5145, b * .292, .05, .016, .070, .42, G)
            nails(m, [(a * .478, b * .3335, z) for z in (.17, .34)], .012, 'M#e3bd62', (0, b, 0), .007, 5)
            m.box(a * .44, b * .25, 0, .12, .11, .032, G)
    m.sharp = False
    with on(m, 'front', 0, .320, 0):                                        # lock plate, hasp, keyhole
        S = rounded([(-.090, .585), (-.105, .47), (-.070, .375), (0, .335), (.070, .375), (.105, .47), (.090, .585)], 1, .2)
        rings(m, lambda o: [(a * (1 + o / .10), .47 + (b - .47) * (1 + o / .12)) for a, b in S], [(0, 0), (0, .024), (-.006, .032), (-.018, .032), (-.022, .027)], 'M#e2b94f')
        if not lid:
            m.box(0, .560, .026, .062, .105, .020, G, .006); m.cyl(0, .612, .034, .013, .085, G, 8, axis='x')
        K = [(.013 * cos(q), .452 + .013 * sin(q)) for q in [pi * (-.28 + 1.56 * k / 9) for k in range(10)]] + [(-.012, .405), (.012, .405)]
        m.raw([(a, b, .0285) for a, b in K], [tuple(range(len(K)))], '#0c0a08~plain')
    for s in ('left', 'right'):
        with on(m, s, 0, .510, 0):
            m.box(0, .345, 0, .190, .050, .016, G, .005)
            for a in (-.070, .070):
                m.cyl(a, .345, .022, .015, .030, G, 8, axis='x')
            m.tube([(-.070, .345, .022), (-.078, .300, .026), (-.045, .262, .028), (.045, .262, .028), (.078, .300, .026), (.070, .345, .022)], .010, 'M#3b3f48', 7, 3)
            nails(m, [(a, .345, .016) for a in (-.040, .040)], .010, 'M#e3bd62', (0, 0, 1), .006, 5)

room('chest', 2500)(strongbox)
room('chest_open', 2600)(lambda m: strongbox(m, 1.85))

# ---------------------------------------------------------------- tables and chairs
def table(m):
    m.tone = .06
    for k in range(5):
        m.box(0, -.640 + k * .320, .897, 1.372, .315, .052, W2, .007)
    for s in (-1, 1):
        m.box(s * .742, 0, .892, .116, 1.60, .060, W2, .009)
    m.tone = 0
    nails(m, [(s * .742, y, .952) for s in (-1, 1) for y in (-.64, -.32, 0, .32, .64)], .012, W3, (0, 0, 1), .0025, 6)
    n = 9
    for r in range(4):
        with m.at(rz=r * pi / 2):
            m.prism([(.585, .895), (-.585, .895)] + [(mix(-.585, .585, k / n), .742 + .060 * (1 - (2 * k / n - 1) ** 2) ** .6) for k in range(n + 1)], .028, W1, 0, .620)
    for x in (-.64, .64):
        for y in (-.64, .64):
            m.box(x, y, .690, .128, .128, .204, W1, .008)
            turned(m, x, y, [(.028, 0), (.043, .022), (.030, .075), (.040, .115), (.060, .240), (.054, .400), (.034, .575), (.051, .612), (.051, .640), (.038, .655), (.058, .692)], W1, 10)

@room('table', 1750)
def _(m):
    table(m)

@room('table_set', 3600)
def _(m):
    table(m)
    m.lathe([(.105, .952), (.105, .962), (.092, .974), (.042, .986), (.023, 1.012), (.030, 1.045), (.047, 1.076), (.040, 1.112), (.019, 1.145), (.013, 1.215), (.0001, 1.215)], 'M#b08d3c', 16, .10, .05)
    n = 20
    m.lathe([(.196, 1.182), (.200, 1.186), (.112, 1.400), (.0001, 1.402)], 'G#ffd98a', n, .10, .05)
    for r, z in ((.2005, 1.188), (.1125, 1.399)):
        m.tube([(.10 + cos(TAU * k / n) * r, .05 + sin(TAU * k / n) * r, z) for k in range(n)], .0058, '#a97f3c~cloth', 3, soft=False, closed=True)
    for k in range(n):                                                      # the pleats of the shade
        a = TAU * (k + .5) / n
        m.raw([(.10 + cos(a + d) * r, .05 + sin(a + d) * r, z) for d, r, z in ((-.022, .2000, 1.192), (.022, .2000, 1.192), (.022, .1135, 1.396), (-.022, .1135, 1.396))], [(0, 1, 2, 3)], 'G#eebb62')
    m.lathe([(.014, 1.398), (.006, 1.404), (.010, 1.412), (.0001, 1.421)], 'M#b08d3c', 8, .10, .05)
    m.tube([(.168, .05, 1.20), (.170, .05, 1.13)], .0022, 'M#b08d3c', 4, 1); m.ball(.170, .05, 1.125, .008, 'M#b08d3c', 0)
    tome(m, -.40, .25, .952, .30, .40, .066, '#7f1d1d~cloth', .4); tome(m, -.385, .262, 1.018, .24, .32, .048, '#274c5e~cloth', .78)
    m.raw([(-.45, .045, 1.0165), (-.425, .052, 1.0165), (-.440, -.008, .985), (-.462, -.012, .985)], [(0, 1, 2, 3)], '#c0483f~cloth', True)
    with m.at(-.36, .25, 1.0705, rz=.2):                                     # spectacles
        for s in (-1, 1):
            m.tube([(s * .038 + cos(TAU * k / 12) * .028, sin(TAU * k / 12) * .028, 0) for k in range(12)], .0028, GOLD, 3, soft=False, closed=True)
            m.tube([(s * .066, 0, .001), (s * .070, .05, .004), (s * .055, .105, .001)], .0024, GOLD, 4, 3)
        m.tube([(-.011, 0, .001), (0, -.004, .006), (.011, 0, .001)], .0024, GOLD, 4, 2)
    m.lathe([(.075, .952), (.088, .962), (.084, .964), (.050, .957), (.0001, .957)], 'S#e9e4d8', 16, .42, -.36)
    m.lathe([(.030, .958), (.046, .966), (.052, 1.00), (.053, 1.046), (.049, 1.046), (.047, 1.030), (.0001, 1.030)], 'S#e9e4d8', 16, .42, -.36)
    m.lathe([(.0465, 1.0315), (.0001, 1.0318)], 'S#3a2013', 14, .42, -.36)
    m.tube([(.472, -.36, 1.030), (.500, -.36, 1.026), (.502, -.36, .992), (.470, -.36, .982)], .0062, 'S#e9e4d8', 6, 3)

@room('chair', 1300)
def _(m):
    rect(m, .475, .455, [(-.03, .400), (0, .404), (0, .440), (.010, .448), (.010, .462), (0, .470)], W2, y=.008, cap=(True, True))
    cushion(m, 0, .012, .464, .43, .40, .050, 'T~cloth', .45, .30, 18)
    for s in (-1, 1):                                                       # back legs and posts from one bent piece
        a = Model.curve([(-.196, 0, 0), (-.180, .24, 0), (-.176, .46, 0), (-.190, .85, 0), (-.214, 1.225, 0)], 2)
        b = Model.curve([(-.232, 0, 0), (-.216, .24, 0), (-.214, .46, 0), (-.224, .85, 0), (-.246, 1.225, 0)], 2)
        m.side([(p.x, p.y) for p in a] + [(p.x, p.y) for p in reversed(b)], .038, W1, s * .212)
        turned(m, s * .212, -.230, [(.014, 1.222), (.011, 1.232), (.020, 1.250), (.012, 1.274), (.0001, 1.280)], W1, 8)
        turned(m, s * .205, .200, [(.015, 0), (.021, .02), (.015, .06), (.025, .16), (.027, .28), (.018, .345), (.026, .362), (.026, .404)], W1, 9)
        m.cyl(s * .208, .000, .150, .0105, .385, W1, 6, axis='y'); m.cyl(s * .208, .000, .235, .0105, .385, W1, 6, axis='y')
    m.cyl(0, .010, .150, .0105, .41, W1, 6, axis='x'); m.cyl(0, .200, .215, .0115, .40, W1, 6, axis='x')
    slat(m, -.226, .700, .400, .062, .018, .018, W2); slat(m, -.236, .880, .400, .062, .018, .021, W2, .006); slat(m, -.247, 1.070, .404, .082, .018, .004, W2, .040)

def six_panels(m, w, h, mat):
    """raised fields of a panelled door on the side one works on"""
    for x in (-1, 1):
        for y, k in ((-.300, .285), (.085, .325), (.375, .125)):
            rect(m, w * .335, h * k, [(.014, 0), (.014, .010), (.004, .016), (-.010, .014), (-.018, -.004), (-.034, -.004), (-.066, .008)], mat, x * w * .220, y * h, (False, True), (0, 1, 0))

@room('door', 1340)
def _(m):
    T, w, h, t = 'T~wood', 1.10, 2.15, .12
    with m.at(.5, 0, 0, sx=1 / w, sy=1 / t, sz=1 / h):
        m.box(0, 0, 0, w, .080, h, T, .004)
        for side in ('front', 'back'):
            k = 1 if side == 'back' else -1                                 # the hinges are at x = 0
            with on(m, side, 0, .040, 0):
                with m.at(0, h / 2, 0):
                    six_panels(m, w, h, T)
                    m.box(0, -h / 2 + .012, 0, w - .06, .150, .004, 'M#d8b04a', .001)
                m.box(k * .455, 1.000, 0, .058, .235, .005, 'M#d8b04a', .002)
                m.lathe([(.024, .005), (.012, .010), (.012, .030), (.030, .040), (.034, .050), (.028, .058), (.0001, .061)], 'M#d8b04a', 14, k * .455, 1.030)
                P = [(k * .455 + .0075 * cos(q), .948 + .0075 * sin(q)) for q in [pi * (-.25 + 1.5 * j / 7) for j in range(8)]] + [(k * .455 - .006, .918), (k * .455 + .006, .918)]
                m.raw([(a, b, .0062) for a, b in P], [tuple(range(len(P)))], '#0c0a08~plain')
        for z in (.25, 1.07, 1.88):
            m.cyl(-.540, .040, z, .011, .13, 'M#d8b04a', 7)

@room('pillar', 2120)
def _(m):
    T = 'T~stone'
    m.box(0, 0, 0, .90, .90, .135, T, .014, 2)
    m.lathe([(.400, .132), (.436, .150), (.436, .192), (.385, .214), (.362, .240), (.392, .266), (.396, .288), (.346, .308), (.338, .322)], T, 28)
    n, J = 48, [(.315, 0, .338), (.350, 0, .334), (.400, .8, .331), (.440, 1, .329), (1.35, 1, .322), (2.36, 1, .300), (2.400, .8, .298), (2.440, 0, .297), (2.505, 0, .296)]
    def f(u, v):
        z, d, r = J[round(v * (len(J) - 1))]
        r -= d * (0, .026, .026)[round(u * n) % 3]
        return (r * cos(TAU * u), r * sin(TAU * u), z)
    m.grid(f, n, len(J) - 1, T)
    m.lathe([(.290, 2.500), (.320, 2.510), (.320, 2.532), (.292, 2.545), (.292, 2.600), (.340, 2.642), (.396, 2.708), (.390, 2.752)], T, 28)
    rect(m, .80, .80, [(-.04, 2.742), (0, 2.746), (0, 2.800), (.010, 2.812), (.016, 2.836), (.034, 2.868), (.038, 2.884), (.038, 2.962), (.028, 2.972), (.028, 3.0)], T, cap=(True, True))
    for k in range(9):                                                      # leaves round the neck
        a = TAU * k / 9
        with m.at(cos(a) * .294, sin(a) * .294, 2.548, rz=a - pi / 2):
            W = [(.044, 0, .004), (.074, .045, .014), (.064, .085, .038), (.026, .108, .070)]
            m.raw([p for w, z, o in W for p in ((-w, o, z), (0, o + .014, z), (w, o, z))], [(3 * j + i + 1, 3 * j + i, 3 * j + i + 3, 3 * j + i + 4) for j in range(3) for i in range(2)], T, True)

# ---------------------------------------------------------------- upholstery and beds
def tufts(m, x0, x1, z0, z1, y, mat, deep=.034, nx=16, nz=8, lean=0.0, buttons=None):
    """a deep-buttoned back that looks to +Y: diamonds between the buttons; nx, nz are steps of a quarter and a half diamond"""
    def h(i, j):
        return deep * sqrt(max(0, abs(sin(pi * (i + j) / 4)) * abs(sin(pi * (i - j) / 4))))
    P = lambda i, j, k=0.0: (mix(x0, x1, i / nx), y + h(i, j) + k - lean * j / nz, mix(z0, z1, j / nz))
    F, q = [], lambda i, j: j * (nx + 1) + i
    for j in range(nz):
        for i in range(nx):                                                 # looking from +Y, x runs to the left
            a, b, c, d = q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)
            F += [(b, a, d), (b, d, c)] if (i + j + 1) % 4 == 0 else [(b, a, c), (a, d, c)]
    m.raw([P(i, j) for j in range(nz + 1) for i in range(nx + 1)], F, mat)
    if buttons:
        nails(m, [P(i, j, -.004) for j in range(1, nz) for i in range(1, nx) if (i + j) % 4 == 0 and (i - j) % 4 == 0], .015, buttons, (0, 1, 0), .010, 6)

def roll_arm(m, s, x, w, r, zr, z0, y0, y1, mat, trim=None, cord=None):
    """a rolled arm (s = side): a slab with a scroll along its top, its front edged with nails"""
    a = [(x + cos(q) * r, zr + sin(q) * r) for q in [mix(pi * 1.12, -pi * .14, k / 9) for k in range(10)]]
    O = [(x - w / 2, z0), (x - w / 2, zr - r * .72)] + a + [(x + w / 2, zr - r * .80), (x + w / 2, z0)]
    if s < 0:
        O = [(-p, q) for p, q in O]
    mid = (s * x, zr - .10)
    small = lambda k: [(mid[0] + (p - mid[0]) * k, mid[1] + (q - mid[1]) * k) for p, q in O]
    m.loft([(y0, O), (y1 - .020, O), (y1 - .005, small(.985)), (y1, small(.94))], mat, soft=False)
    if cord:
        m.tube([(p, y1 - .004, q) for p, q in small(.965)], .0075, cord, 5, soft=False, closed=True)
    if trim:
        nails(m, [(p, y1, q) for p, q in small(.80)[1:-1]], .011, trim, (0, 1, 0), .006, 5)

@room('armchair', 3000, 42)
def _(m):
    T, D = 'T~cloth', 'T~cloth'
    m.box(0, .030, .115, 1.02, 1.04, .250, T, .030)
    for x in (-.50, .50):
        for y in (-.50, .46):
            turned(m, x, y, [(.022, 0), (.034, .012), (.026, .045), (.046, .085), (.050, .125)], W3, 9)
    cushion(m, 0, .110, .350, .770, .910, .165, T, .28, .24, 22, D, .05, .10)
    for s in (-1, 1):
        roll_arm(m, s, .505, .205, .124, .640, .112, -.50, .590, T, BRASS, D)
    R = rounded([(-.540, .112), (.540, .112), (.555, .75), (.500, 1.225), (-.500, 1.225), (-.555, .75)], 1, .16)
    m.prism(R, .190, T, 0, -.530, 0, .022)
    m.light = .06
    tufts(m, -.400, .400, .470, 1.150, -.375, T, .040, 16, 8, .050, 'T~cloth')
    m.light = 0
    m.tube([(-.440, -.385, .46), (-.455, -.392, .80), (-.440, -.420, 1.08), (-.350, -.432, 1.185), (0, -.440, 1.200), (.350, -.432, 1.185), (.440, -.420, 1.08), (.455, -.392, .80), (.440, -.385, .46)], .052, T, 9, 2)
    with on(m, 'back', 0, .625, 0):
        nails(m, [(a * .46, z, 0) for a in (-1, 1) for z in (.20, .32, .44, .56, .68, .80, .92, 1.04)], .010, BRASS, (0, 0, 1), .005, 5)

@room('sofa', 3300, 42)
def _(m):
    T = 'T~cloth'
    with m.at(rz=-pi / 2):                                                  # built with its front to +Y, then turned to +X
        m.box(0, -.010, .110, 1.90, 1.62, .240, T, .030)
        for x in (-.88, .88):
            for y in (-.72, .70):
                turned(m, x, y, [(.018, 0), (.026, .010), (.040, .105), (.044, .118)], W3, 8)
        for s in (-1, 1):
            cushion(m, s * .405, .230, .335, .800, 1.14, .185, T, .24, .22, 18, T, .04, .06)
            cushion(m, s * .405, -.385, .520, .790, .500, .200, T, .40, .26, 18, T, .05, rx=-1.30)
            roll_arm(m, s, .905, .150, .092, .565, .112, -.70, .835, T, None, T)
        n = 9
        B = [(-.560, .30), (-.560, .80)] + [(-.690 + .125 * cos(q), .845 + .125 * sin(q)) for q in [mix(-.1, pi * 1.1, k / n) for k in range(n + 1)]] + [(-.835, .74), (-.845, .112), (-.62, .112)]
        m.side(B, 1.97, T)
        cushion(m, .600, -.115, .520, .440, .420, .130, '#f3d9a4~cloth', .75, .55, 20, '#c98f3c~cloth', .06, rx=-1.02, rz=.30)
        for k in range(3):                                                  # a folded blanket over one arm
            m.light = -.05 * k
            c = [(-1.004 + .004 * k, .36 + .05 * k), (-1.000, .52), (-.972, .640), (-.905, .668), (-.838, .640), (-.806, .56), (-.800, .46 - .02 * k)]
            m.raw([(a, .30 + k * .13 + b, z + .008 + .002 * k) for a, z in c for b in (0, .124)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(c) - 1)], ('#d9d2c3~cloth', '#b9503f~cloth', '#d9d2c3~cloth')[k], True)
        m.light = 0

def bedpost(m, x, y, h, mat, top=1.0):
    m.box(x, y, 0, .082, .082, h, mat, .007)
    turned(m, x, y, [(.026, h - .004), (.036, h + .010), (.022, h + .022), (.036, h + .045), (.036, h + .062), (.020, h + .080), (.0001, h + .084)], mat, 9)

@room('bed', 3300, 42)
def _(m):
    A, B, S = W1, W2, '#f4f1ea~cloth'
    for x in (-.874, .874):
        bedpost(m, x, -.955, .916, A); bedpost(m, x, .955, .560, A)
        m.box(x, 0, .165, .040, 1.86, .190, B, .008)
    n = 12
    for y, z0, z1, up, side in ((-.955, .20, .74, .150, 'front'), (.955, .14, .44, .070, 'front')):
        m.prism([(-.840, z0), (.840, z0)] + [(mix(.840, -.840, k / n), z1 + up * sin(pi * k / n) ** .8) for k in range(n + 1)], .040, B, 0, y)
        P = [(mix(-.850, .850, k / n), y, z1 + up * sin(pi * k / n) ** .8 + .004) for k in range(n + 1)]
        m.tube(P, .024, A, 7, soft=False)
        for a in (-.545, 0, .545):
            with on(m, side, a, y + .020, (z0 + z1) / 2 + .02):
                rect(m, .440, z1 - z0 - .06, FIELD, B, cap=(False, True), along=(0, 1, 0))
    m.box(0, 0, .290, 1.70, 1.84, .230, S, .045, 2)
    for z in (.312, .498):
        m.tube([(a * .852, b * .922, z) for a, b in outline(2, 2, .10, 16)], .008, '#d8d2c4~cloth', 4, soft=False, closed=True)
    X = [(-.900, .235), (-.918, .330), (-.910, .440), (-.872, .528), (-.780, .562), (-.560, .574), (-.300, .582), (0, .586), (.300, .582), (.560, .574), (.780, .562), (.872, .528), (.910, .440), (.918, .330), (.900, .235)]
    def quilt(y0, y1, up, hem, wob, tail):
        def f(u, v):
            x, z = X[round(u * (len(X) - 1))]
            y, side = mix(y0, y1, v), max(0, (abs(x) - .84) / .08)
            low = max(0, .56 - z) / .33
            z = z + up + hem * low if low > .9 else z + up
            w = noise.noise((x * 4 + 3, y * 3.4, 1.7)) * wob + noise.noise((x * 9, y * 8, 4)) * wob * .4
            x += math.copysign(sin(y * 21 + x * 3) * .013 * low + up, x) if side > .3 else 0
            z += w * (1 - low)
            if tail and v > .90:
                z -= (v - .90) * 1.3 * (1 - low * .6)
            return (x, y, z)
        return f
    m.grid(quilt(-.420, .915, 0, 0, .030, True), len(X) - 1, 16, 'T~cloth', closed=False)
    m.grid(quilt(-.500, -.225, .016, .050, .016, False), len(X) - 1, 4, '#ffffff~cloth', closed=False)      # the sheet turned down over it
    for k, x in enumerate((-.420, .420)):
        cushion(m, x, -.690, .512, .700, .430, .120, '#ffffff~cloth', .62, .42, 20, None, .16, .40, rx=.16, rz=.05 - .10 * k)

@room('crib', 3350, 42)
def _(m):
    A, B, C = '#d6c7a8~wood', '#e8dcc0~wood', '#f5f5f4~cloth'
    for x in (-.612, .612):
        for y in (-.672, .672):
            m.box(x, y, .030, .064, .064, .855, A, .008)
            turned(m, x, y, [(.018, .882), (.018, .902), (.034, .928), (.022, .952), (.0001, .960)], A, 7)
            turned(m, x, y, [(.018, 0), (.031, .016), (.022, .032)], A, 7)
    for s in (-1, 1):
        for z, h in ((.260, .060), (.790, .066)):
            m.box(s * .612, 0, z, .040, 1.30, h, A, .012)
        for k in range(8):
            turned(m, s * .612, -.546 + k * .156, [(.011, .316), (.018, .555), (.011, .794)], B, 6)
    n = 10
    for s, side in ((1, 'front'), (-1, 'back')):                            # solid ends with a moon and stars
        m.prism([(-.585, .240), (.585, .240)] + [(mix(.585, -.585, k / n), .800 + .075 * sin(pi * k / n)) for k in range(n + 1)], .028, B, 0, s * .672)
        m.tube([(mix(-.585, .585, k / n), s * .672, .804 + .075 * sin(pi * k / n)) for k in range(n + 1)], .021, A, 6, soft=False)
        with on(m, side, 0, .686, 0):
            M = [(cos(q) * .105, .570 + sin(q) * .105) for q in [mix(.95, TAU - .95, k / 12) for k in range(13)]]
            M += [(.061 + cos(q) * .085 - .012, .570 + sin(q) * .085) for q in [mix(TAU - 1.62, 1.62, k / 9) for k in range(10)]]
            m.raw([(a, b, .003) for a, b in M], [tuple(range(len(M)))], '#e3b84f~plain')
            for x, y, r in ((.19, .66, .040), (-.24, .47, .034), (.27, .46, .028), (-.27, .69, .026)):
                m.raw([(x + cos(pi / 2 + pi * k / 5) * (r if k % 2 == 0 else r * .45), y + sin(pi / 2 + pi * k / 5) * (r if k % 2 == 0 else r * .45), .003) for k in range(10)], [tuple(range(10))], '#8fb4d9~plain')
    m.box(0, 0, .270, 1.17, 1.28, .030, B, .004)
    cushion(m, 0, 0, .298, 1.16, 1.28, .110, C, .10, .14, 20, '#cfd8e2~cloth')
    cushion(m, 0, -.440, .405, .600, .300, .075, '#ffffff~cloth', .60, .42, 16, None, .10, .25)
    m.grid(lambda u, v: ((u - .5) * 1.10, mix(-.10, .60, v), .424 + noise.noise((u * 5, v * 5, 2)) * .026 - .05 * max(0, abs(u - .5) - .44) * 16), 10, 7, '#9fc3e4~cloth', closed=False)
    m.grid(lambda u, v: ((u - .5) * 1.11, mix(-.16, -.02, v), .432 + .022 * sin(pi * v) - .05 * max(0, abs(u - .5) - .44) * 16), 10, 3, '#f4f7fa~cloth', closed=False)
    F = '#a9743d~cloth'                                                     # a teddy bear leaning on the pillow
    with m.at(.330, -.250, .440, rz=-.35, rx=.35):
        sphere(m, 0, 0, .070, .082, F, 10, 6, 1.05); sphere(m, 0, .002, .205, .068, F, 10, 6)
        sphere(m, 0, .058, .192, .030, '#d9b184~cloth', 8, 4); m.ball(0, .089, .200, .010, BLACK, 0)
        for s in (-1, 1):
            sphere(m, s * .052, -.004, .262, .025, F, 8, 4); sphere(m, s * .088, .030, .110, .032, F, 8, 4, 1.4); sphere(m, s * .052, .088, .018, .036, F, 8, 4)
            m.ball(s * .026, .063, .222, .0075, BLACK, 0)

@room('pew', 1300)
def _(m):
    E = [(.300, 0), (.305, .050), (.262, .085), (.246, .330), (.290, .400), (.302, .480), (.268, .545), (.160, .562), (.010, .585), (-.090, .690), (-.140, .860), (-.168, .960), (-.215, 1.012), (-.272, .996), (-.296, .930), (-.268, .860), (-.262, .300), (-.285, .085), (-.310, .050), (-.310, 0)]
    for s in (-1, 1):
        m.side(rounded(E, 1, .22), .070, W1, s * .972)
        with on(m, 'right' if s > 0 else 'left', 0, 1.007, 0):
            rect(m, .27, .30, FIELD, W1, 0, .260, (False, True), (0, 1, 0))
    m.box(0, .045, .425, 1.890, .480, .045, W2, .012); m.box(0, .262, .345, 1.890, .024, .085, W2, .006)
    with m.at(0, -.205, .30, rx=.085):
        m.box(0, 0, 0, 1.890, .034, .680, W2, .006)
        m.box(0, .004, .640, 1.890, .070, .050, W1, .012)
        with on(m, 'front', 0, .017, 0):
            for k in range(4):
                rect(m, .390, .360, FIELD, W2, -.690 + k * .460, .410, (False, True), (0, 1, 0))
        m.box(0, -.075, .270, 1.880, .120, .020, W1, .004); m.box(0, -.128, .285, 1.880, .016, .060, W1, .004)
        for x, c in ((-.55, '#6b1f24~cloth'), (-.40, '#1f3a5c~cloth'), (.50, '#6b1f24~cloth')):
            m.sharp = True; m.box(x, -.080, .292, .120, .036, .170, c); m.box(x + .004, -.080, .296, .112, .026, .168, '#e6dcc0~plain'); m.sharp = False
    m.box(0, .050, .468, 1.840, .400, .034, '#6b1f24~cloth', .014, 2)

@room('gurney', 3260)
def _(m):
    P, S = '#7f9a97~cloth', '#e9e9e4~cloth'
    loop = lambda a, b, r, z: [(x, y, z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)) for x, y in ([(sx * a, sy * (b - r)), (sx * (a - r * .3), sy * (b - r * .3)), (sx * (a - r), sy * b)] if sx * sy > 0 else [(sx * (a - r), sy * b), (sx * (a - r * .3), sy * (b - r * .3)), (sx * a, sy * (b - r))])]
    m.tube(loop(.780, .300, .06, .215), .0165, STEEL, 6, soft=False, closed=True)
    m.tube(loop(.860, .360, .08, .700), .0190, STEEL, 6, soft=False, closed=True)
    for x in (-.700, .700):
        for y in (-.300, .300):                                             # casters
            m.cyl(x, y, .140, .017, .080, STEEL, 7)
            m.sharp = True; m.box(x, y, .128, .062, .058, .016, STEEL)
            for s in (-1, 1):
                m.box(x, y + s * .026, .050, .030, .005, .082, STEEL)
            m.sharp = False
            m.lathe_y(x, y, .064, [(.050, -.017), (.064, -.010), (.064, .010), (.050, .017)], '#17191d~plain', 10); m.lathe_y(x, y, .064, [(.026, -.020), (.026, .020)], STEEL, 6)
        m.box(x, 0, .204, .040, .58, .022, STEEL, .004)
    for y in (-.285, .285):                                                 # scissor legs, a gas spring between them
        for a, b in ((-.560, .420), (.560, -.420)):
            m.tube([(a, y, .225), (b, y, .690)], .0150, STEEL, 7, soft=False)
        m.lathe_y(-.02, y, .452, [(.026, -.022), (.026, .022)], DARK, 9)
    m.cyl(0, 0, .458, .013, .57, STEEL, 7, axis='y'); m.tube([(-.30, 0, .235), (.10, 0, .520)], .024, DARK, 8, soft=False); m.tube([(.10, 0, .520), (.30, 0, .665)], .012, CHROME, 7, soft=False)
    m.box(0, 0, .706, 1.62, .640, .022, '#8d949c~metal', .004)
    for x, w in ((-.560, .560), (.020, .580), (.580, .520)):                # the pad, in three pieces
        m.box(x, 0, .728, w, .660, .085, P, .026)
    n = 12
    Y = [(-.372, .690), (-.366, .760), (-.330, .812), (-.200, .821), (0, .824), (.200, .821), (.330, .812), (.366, .760), (.374, .640)]
    m.grid(lambda u, v: (mix(-.12, .835, u) + (0 if .02 < v < .98 else noise.noise((u * 9, v * 3, 0)) * .03), Y[round(v * 8)][0] + sin(u * 24) * .008 * (abs(v - .5) > .42), Y[round(v * 8)][1] + .012 + noise.noise((u * 7, v * 4, 3)) * .016), n, 8, S, closed=False)
    m.tube([(-.12, y, z + .010) for y, z in Y], .020, S, 6, 1)
    cushion(m, -.600, 0, .808, .400, .520, .085, '#f7f7f4~cloth', .55, .40, 18, None, .12, .35)
    for x in (.12, .56):                                                    # straps with buckles
        m.raw([(x + a * .026, y * 1.016, z + .024) for y, z in Y for a in (-1, 1)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(8)], '#6b4a2c~cloth', True)
        m.box(x, .110, .843, .070, .058, .008, STEEL, .002); m.box(x, .110, .8515, .040, .034, .002, '#6b4a2c~cloth', .0004)
    for s in (-1, 1):                                                       # side rails and the handles to push it
        m.tube([(-.42, s * .415, .700), (-.44, s * .420, .900), (-.38, s * .420, .955), (.38, s * .420, .955), (.44, s * .420, .900), (.42, s * .415, .700)], .0135, STEEL, 6, 2)
        for x in (-.21, 0, .21):
            m.cyl(x, s * .418, .702, .0085, .250, STEEL, 6)
        m.box(0, s * .388, .690, .90, .05, .026, STEEL, .004)
        m.tube([(s * .860, -.200, .700), (s * .885, -.200, .820), (s * .885, 0, .845), (s * .885, .200, .820), (s * .860, .200, .700)], .0140, STEEL, 6, 2)
        m.tube([(s * .885, -.110, .838), (s * .886, 0, .846), (s * .885, .110, .838)], .0190, '#1b1d22~cloth', 8, 2)

# ---------------------------------------------------------------- fire, stone and clockwork
def flame(m, x, y, z, r, h, lean=0.0, seg=6, cols=('G#fff0b0', 'G#ffc043', 'G#ff7a1f'), ph=0.0):
    """a tongue of fire: pale at its foot, orange at its flickering tip"""
    R = [(.30, 0), (.86, .10), (1, .22), (.90, .36), (.66, .52), (.44, .68), (.22, .84), (.01, 1)]
    w = lambda t: (sin(t * 5.2 + ph) - sin(ph)) * .62 * r * t ** .8
    def part(a, b):
        def g(u, v):
            k, t = R[a + round(v * (b - a))]
            q = TAU * u + t * 1.6 + ph
            return (x + cos(q) * r * k + w(t) + lean * t * t * h, y + sin(q) * r * k * .62 + cos(t * 4.4 + ph) * .20 * r * t, z + t * h)
        return g
    for a, b, c in ((0, 2, cols[0]), (2, 4, cols[1]), (4, 7, cols[2])):
        m.grid(part(a, b), seg, b - a, c)

def candle(m, x, y, z, h, r=.020, mat='#f3ead2~plain', seg=8):
    turned(m, x, y, [(r * 1.04, 0), (r, h - .006), (r * .80, h), (.0001, h - .008)], mat, seg, z)
    for a, l in ((.6, .30), (3.4, .45)):                                    # wax that ran down
        m.tube([(x + cos(a) * r * .95, y + sin(a) * r * .95, z + h - .002), (x + cos(a) * r * 1.04, y + sin(a) * r * 1.04, z + h * (1 - l))], [r * .16, r * .26], mat, 4, soft=False)
    turned(m, x, y, [(r * .10, h - .010), (.0001, h + r * .8)], '#1b1512~plain', 3, z)
    turned(m, x, y, [(r * .20, 0), (r * .52, r * .7), (r * .40, r * 1.5)], 'G#fff0b8', 6, z + h + r * .3); turned(m, x, y, [(r * .40, r * 1.5), (r * .16, r * 2.3), (.0001, r * 3.0)], 'G#ffb347', 6, z + h + r * .3)

def cobble(m, P, h, mat, k=.84, z=0.0):
    """one stone of a wall, on the side one works on: any outline, raised by h, its edges broken"""
    n, cx, cy = len(P), sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    R = [(x, y, z) for x, y in P] + [(x, y, z + h * .62) for x, y in P] + [(cx + (x - cx) * k, cy + (y - cy) * k, z + h * m.rnd.uniform(.92, 1.06)) for x, y in P]
    m.raw(R, [(k0, (k0 + 1) % n, n + (k0 + 1) % n, n + k0) for k0 in range(n)] + [(n + k0, n + (k0 + 1) % n, 2 * n + (k0 + 1) % n, 2 * n + k0) for k0 in range(n)] + [tuple(range(2 * n, 3 * n))], mat)

def masonry(m, x0, x1, z0, z1, rows, mat, h=.05, gap=.012, wide=(.24, .42), jig=.010, skip=None, tone=.14, ends=None):
    """courses of uneven stones on the side one works on; skip(x, z) leaves a hole; ends: list of (left, right) limits by course"""
    H = (z1 - z0) / rows
    for j in range(rows):
        a, b = ends(j) if ends else (x0, x1)
        n = max(1, round((b - a) / m.rnd.uniform(*wide)))
        w = [m.rnd.uniform(.75, 1.25) for _ in range(n)]
        t, x = sum(w), a
        for q in w:
            q *= (b - a) / t
            if not (skip and skip(x + q / 2, z0 + (j + .5) * H)):
                m.light = m.rnd.uniform(-tone, tone)
                J = lambda: m.rnd.uniform(0, jig)
                cobble(m, [(x + gap / 2 + J(), z0 + j * H + gap / 2 + J()), (x + q - gap / 2 - J(), z0 + j * H + gap / 2 + J()), (x + q - gap / 2 - J(), z0 + (j + 1) * H - gap / 2 - J()), (x + gap / 2 + J(), z0 + (j + 1) * H - gap / 2 - J())], h * m.rnd.uniform(.75, 1.2), mat)
            x += q
    m.light = 0

@room('stove', 3900)
def _(m):
    E, F = 'S#2b2c31~plain', 'S#3f4047~plain'
    m.box(0, -.02, 0, 1.84, .98, .11, '#121316~plain', .004)
    m.box(0, 0, .10, 1.96, 1.10, .800, E, .014)
    m.box(0, .005, .898, 2.04, 1.20, .046, 'M#34363d', .012)
    with on(m, 'front', 0, .550, 0):
        for x, w in ((-.640, .640), (.640, .640)):                          # two ovens
            rect(m, w, .560, [(0, 0), (0, .026), (-.010, .036), (-.040, .036), (-.050, .030)], F, x, .430, (False, True), (0, 1, 0))
            for y in (.24, .62):
                m.cyl(x + math.copysign(w / 2 + .010, x), y, .022, .013, .08, CHROME, 7, axis='y')
            bar(m, x - math.copysign(.245, x), .430, .200, CHROME, .010, .066, True)
        m.lathe([(.082, .028), (.082, .044), (.072, .050), (.070, .044), (.0001, .044)], CHROME, 18, -.640, .560)          # a thermometer
        turned(m, -.640, .560, [(.069, .0455), (.0001, .0455)], '#f3ead2~plain', 16)
        for k in range(7):
            a = mix(pi * 1.2, -pi * .2, k / 6)
            m.raw([(-.640 + cos(a + d) * r, .560 + sin(a + d) * r, .0465) for r, d in ((.052, -.05), (.063, -.05), (.063, .05), (.052, .05))], [(0, 1, 2, 3)], '#c0392b~plain' if k > 4 else BLACK)
        m.raw([(-.640 - .010, .560 - .008, .0475), (-.640 + .006, .560 - .012, .0475), (-.640 + .030, .560 + .046, .0475)], [(0, 1, 2)], '#c0392b~plain')
        rect(m, .560, .360, [(0, 0), (0, .026), (-.010, .036), (-.050, .036), (-.058, .012)], F, 0, .530, (False, False), (0, 1, 0))      # the fire behind its bars
        m.raw([(-.225, .405, .008), (.225, .405, .008), (.225, .655, .008), (-.225, .655, .008)], [(0, 1, 2, 3)], 'G#e8541d')
        m.raw([(-.225, .405, .011), (.225, .405, .011), (.225, .470, .011), (.12, .505, .011), (.04, .470, .011), (-.05, .520, .011), (-.13, .475, .011), (-.225, .500, .011)], [tuple(range(8))], 'G#ffb347')
        m.sharp = True
        for k in range(6):
            m.box(-.180 + k * .072, .530, .014, .016, .262, .014, 'M#1f2025')
        m.sharp = False
        rect(m, .560, .170, [(0, 0), (0, .026), (-.010, .036), (-.030, .036)], F, 0, .235, (False, True), (0, 1, 0)); bar(m, 0, .235, .160, CHROME, .010, .070)
        for k in range(6):                                                  # knobs, each with its pointer
            x = -.80 + k * .32
            turned(m, x, .805, [(.040, .002), (.030, .010), (.027, .040), (.0001, .042)], CHROME, 10)
            m.raw([(x - .0035, .803, .0427), (x + .0035, .803, .0427), (x + .0035, .829, .0427), (x - .0035, .829, .0427)], [(0, 1, 2, 3)], '#e0483a~plain')
    m.tube([(-.90, .630, .870), (.90, .630, .870)], .018, CHROME, 9, soft=False)
    for x in (-.90, -.30, .30, .90):
        m.cyl(x, .585, .870, .012, .10, CHROME, 6, axis='y'); turned(m, x, .630, [(.0001, .844), (.022, .855), (.027, .870), (.022, .885), (.0001, .896)], CHROME, 7)
    c, n = [(.654, .560), (.656, .72), (.654, .850), (.634, .8915), (.612, .870), (.606, .76), (.608, .640)], 4                           # a tea towel over the rail
    for k in range(n):
        x = -.830 + .115 * k
        m.raw([(x + b, y + sin((x + b) * 40) * .004, z) for y, z in c for b in (0, .115)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(c) - 1)], '#b9282b~cloth' if k % 2 else '#efe9da~cloth', True)
    m.box(0, -.560, .930, 1.98, .050, .225, E, .010); m.box(0, -.500, 1.140, 1.98, .180, .026, 'M#34363d', .008)
    for x in (-.86, .86):
        m.tube([(x, -.535, 1.00), (x, -.470, 1.055), (x, -.425, 1.140)], .010, CHROME, 6, 2)
    for x, y in ((-.560, .110), (.060, .110), (.620, .110)):                # hot plates: rings let into the top
        turned(m, x, y, [(.235, .942), (.235, .952), (.200, .954), (.192, .948), (.182, .954), (.0001, .954)], 'M#26272c', 16)
    P = 'M#b45309'
    m.lathe([(.170, .954), (.184, .966), (.186, 1.150), (.196, 1.160), (.178, 1.166), (.110, 1.192), (.0001, 1.203)], P, 22, -.560, .110)       # a copper pot
    turned(m, -.560, .110, [(.012, 1.198), (.012, 1.216), (.028, 1.230), (.024, 1.246), (.0001, 1.250)], BRASS, 10)
    for s in (-1, 1):
        m.tube([(-.560 + s * .183, .070, 1.095), (-.560 + s * .232, .075, 1.105), (-.560 + s * .236, .145, 1.105), (-.560 + s * .183, .150, 1.095)], .0105, BRASS, 6, 2)
    K = 'S#2f6f78'                                                          # an enamel kettle
    turned(m, .620, .110, [(.130, .954), (.152, .964), (.158, 1.010), (.142, 1.070), (.100, 1.112), (.062, 1.124), (.060, 1.130), (.030, 1.142), (.0001, 1.144)], K, 16)
    m.ball(.620, .110, 1.156, .017, BLACK, 0); m.tube([(.495, .110, 1.010), (.425, .110, 1.050), (.392, .110, 1.105)], [.030, .020, .014], K, 8, 3)
    m.tube([(.545, .110, 1.105), (.550, .110, 1.200), (.620, .110, 1.246), (.690, .110, 1.200), (.695, .110, 1.105)], .0085, STEEL, 6, 3); m.tube([(.580, .110, 1.230), (.620, .110, 1.248), (.660, .110, 1.230)], .016, W2, 7, 2)
    turned(m, .060, .110, [(.140, .954), (.176, .982), (.182, .990), (.174, .990), (.138, .964), (.0001, .962)], 'M#1f2025', 16); m.tube([(.060, .280, .984), (.060, .400, 1.000), (.060, .520, 1.004)], [.012, .013, .016], W3, 7, 1)
    for x, y, r, h in ((.075, .080, .036, .012), (.030, .150, .034, .012)):  # two fried eggs
        turned(m, x, y, [(r * 1.5, .965), (r * 1.3, .969), (.0001, .970)], '#fbfaf4~plain', 10); turned(m, x, y, [(r * .55, .969), (r * .42, .980), (.0001, .984)], 'S#f2a71b', 9)

@room('fireplace', 3900)
def _(m):
    S, D = '#8a837c~stone', '#5d5751~stone'
    m.box(0, .040, 0, 2.90, 1.300, .100, '#77706a~stone', .020)
    for x in (-1.085, 1.085):                                               # the cores of the piers stay in the joints
        m.box(x, -.080, .10, .590, .940, 1.08, D)
    m.box(0, -.080, .800, 1.60, .940, .380, D); m.box(0, -.500, .10, 1.62, .100, .72, '#2a2422~brick')
    for s in (-1, 1):
        m.raw([(s * .790, .390, .10), (s * .660, -.450, .10), (s * .660, -.450, .82), (s * .790, .390, .82)], [(3, 2, 1, 0) if s < 0 else (0, 1, 2, 3)], '#241e1c~brick', True)
    m.box(0, -.05, .098, 1.58, .86, .012, '#171311~plain')
    with on(m, 'front', 0, .390, 0):
        n, R = 9, 1.373                                                      # .25 high over an opening of 1.58, its top at .905
        cz = .905 - R
        at = lambda q, r: (cos(q) * r, cz + sin(q) * r)
        q0 = math.acos(.790 / R)
        for k in range(n):
            a, b = pi - q0 - (pi - 2 * q0) * (k + .035) / n, pi - q0 - (pi - 2 * q0) * (k + .965) / n
            key = k == n // 2
            m.light = .10 if key else m.rnd.uniform(-.10, .06)
            r2 = R + (.235 if key else .185)
            cobble(m, [at(a, R - (.02 if key else 0)), at(b, R - (.02 if key else 0)), at(b, r2), at(a, r2)], .085 if key else .062, S)
        m.light = 0
        top = lambda x: cz + sqrt(max(0, (R + .195) ** 2 - x * x))
        for x0, x1 in ((-1.38, -.800), (.800, 1.38)):
            masonry(m, x0, x1, .10, 1.18, 5, S, .050, .016, (.22, .36), .012)
        for s in (-1, 1):                                                   # fill between arch and beam
            for a, b in ((.36, .58), (.58, .800)):
                m.light = m.rnd.uniform(-.1, .08)
                P = [(s * a, top(a) + .010), (s * b - s * .012, min(top(b) + .010, 1.16)), (s * b - s * .012, 1.172), (s * a, 1.172)]
                cobble(m, P if s > 0 else P[::-1], .046, S)
        m.light = 0
    for side in ('left', 'right'):
        with on(m, side, .080 if side == 'left' else -.080, 1.380, 0):
            masonry(m, -.470, .470, .10, 1.18, 5, S, .046, .016, (.26, .42), .012)
    m.box(0, -.015, 1.176, 2.86, 1.140, .165, W3, .022); m.box(0, .0, 1.335, 2.90, 1.200, .028, W1, .008)
    for x in (-1.06, 1.06):                                                 # carved brackets
        m.side([(.38, .985), (.44, .990), (.470, 1.050), (.520, 1.090), (.545, 1.180), (.38, 1.180)], .200, W3, x, .010)
    for x, z, a in ((-.70, 1.255, .3), (.10, 1.262, 1.1), (.86, 1.248, 2.0)):       # cracks in the beam
        with on(m, 'front', x, .556, z):
            P = stroke([(-.16, .010), (-.04, -.006), (.06, .004), (.17, -.008)], .007, 1, 2)
            m.raw([(q, w, 0) for q, w in P], [tuple(range(len(P)))], '#1d110a~plain')
    I = 'M#2a2b30'
    for x in (-.36, .36):                                                   # fire dogs
        m.tube([(x, .260, .110), (x, .250, .200), (x, .210, .225), (x, -.330, .225), (x, -.360, .110)], .015, I, 6, 1)
        turned(m, x, .262, [(.016, .11), (.016, .40), (.034, .425), (.034, .455), (.0001, .480)], BRASS, 9)
        m.tube([(x - .075, .262, .110), (x - .040, .262, .175), (x, .262, .190), (x + .040, .262, .175), (x + .075, .262, .110)], .013, I, 6, 1)
    def log(a, b, r, bark='#4a3324~bark'):
        a, b = V(a), V(b)
        m.tube([a, a.lerp(b, .35) + V((0, .006, .008)), a.lerp(b, .7) - V((0, .006, 0)), b], [r, r * 1.05, r * .98, r * .92], bark, 9, 1, soft=False)
        d = (b - a).normalized()
        for p, o, q in ((a, -d, r), (b, d, r * .92)):
            u = o.orthogonal().normalized(); w = o.cross(u)
            for k, c in ((.96, '#b98a55~plain'), (.62, '#9a6d3e~plain'), (.30, '#c79a63~plain')):
                e = p + o * (.0015 + (1 - k) * .004)
                m.raw([e + (u * cos(TAU * i / 9) + w * sin(TAU * i / 9)) * q * k for i in range(9)], [tuple(range(9))], c)
    log((-.50, -.150, .300), (.48, -.120, .295), .078); log((-.46, .080, .300), (.52, .060, .302), .070); log((-.36, .000, .425), (.40, -.080, .430), .066); log((-.10, .24, .180), (.26, -.26, .520), .042)
    for k in range(13):                                                     # embers in the ash
        x, y = m.rnd.uniform(-.44, .44), m.rnd.uniform(-.28, .20)
        m.ball(x, y, .122, m.rnd.uniform(.022, .042), ('G#ff6a1c', '#2b2320~plain', 'G#c8380f')[k % 3], 0, rough=.2)
    for k, (x, y, r, h, l) in enumerate(((-.30, -.02, .075, .30, .12), (-.17, -.05, .100, .46, .04), (-.02, -.02, .115, .56, -.05), (.13, -.05, .100, .44, .06), (.27, -.03, .078, .32, -.10), (.04, .13, .060, .27, .08), (-.12, .14, .050, .22, -.10), (.20, .15, .048, .20, .10), (-.36, .10, .040, .16, .05))):
        flame(m, x, y, .285 + (.06 if abs(x) < .2 and y < .1 else 0), r, h, l, 6, ph=k * 1.9)

@room('clock', 3420)
def _(m):
    rect(m, 1.04, .88, [(0, 0), (.058, 0), (.058, .085), (.044, .100), (.030, .108), (.012, .135), (0, .140), (0, .590), (.016, .600), (.016, .618), (-.040, .652), (-.100, .670)], W1, y=.020, cap=(False, True))
    with on(m, 'front', 0, .460, .365):
        rect(m, .760, .340, FIELD, W1, cap=(False, True), along=(1, 0, 0))
    for side, o in (('left', .52), ('right', .52)):
        with on(m, side, .02 if side == 'right' else -.02, o, .365):
            rect(m, .600, .340, FIELD, W1, cap=(False, True), along=(1, 0, 0))
    for s in (-1, 1):                                                       # the waist: walls round a lit hollow
        m.box(s * .345, -.010, .660, .070, .660, 1.010, W1, .006)
        with on(m, 'right' if s > 0 else 'left', -.010 * s, .380, 1.165):
            rect(m, .440, .800, FIELD, W1, cap=(False, True), along=(0, 1, 0))
        turned(m, s * .372, .312, [(.026, .665), (.026, .700), (.017, .715), (.021, .780), (.021, 1.550), (.017, 1.610), (.026, 1.625), (.026, 1.665)], W2, 9)
    m.box(0, -.320, .660, .640, .030, 1.010, W3)
    with on(m, 'front', 0, .290, 1.165):
        rect(m, .625, .985, [(0, -.02), (0, .020), (-.010, .028), (-.052, .028), (-.062, .018), (-.070, .018), (-.070, -.02)], W2, along=(0, 1, 0))
        knob(m, .285, .020, BRASS, .8)
    m.cyl(0, .060, .900, .0075, .760, BRASS, 6); m.lathe_y(0, .070, .900, [(.012, -.016), (.092, -.010), (.104, 0), (.092, .012), (.060, .020), (.012, .022)], BRASS, 18)
    for s in (-1, 1):
        x, z = s * .150, 1.000 + .11 * s
        m.lathe([(.012, z - .010), (.042, z), (.044, z + .010), (.044, z + .215), (.036, z + .232), (.010, z + .240)], BRASS, 12, x, .050); m.cyl(x, .050, z + .235, .0045, 1.640 - z - .235, BRASS, 4)
    rect(m, .960, .800, [(-.110, 1.655), (-.030, 1.672), (0, 1.690), (.018, 1.700), (.018, 1.728), (0, 1.738), (0, 2.170), (.020, 2.180), (.036, 2.205), (.070, 2.232), (.078, 2.246), (.078, 2.268), (.060, 2.276)], W1, y=.030, cap=(True, True))
    with on(m, 'front', 0, .430, 1.954):                                    # the dial
        rect(m, .790, .405, [(0, 0), (0, .016), (-.008, .022), (-.030, .022), (-.036, .010)], W2, along=(1, 0, 0))
        m.raw([(-.360, -.168, .004), (.360, -.168, .004), (.360, .168, .004), (-.360, .168, .004)], [(0, 1, 2, 3)], 'M#b8893a')
        m.lathe([(.180, .006), (.180, .022), (.172, .028), (.164, .024), (.162, .012), (.0001, .012)], GOLD, 26, 0, 0); m.lathe([(.161, .0135), (.0001, .0135)], '#f3ead2~plain', 26, 0, 0)
        for k in range(12):
            a, w, r = TAU * k / 12, .0075 if k % 3 == 0 else .0042, .108 if k % 3 == 0 else .122
            d, e = V((sin(a), cos(a), 0)), V((cos(a), -sin(a), 0))
            m.raw([d * q + e * w * t + V((0, 0, .0148)) for q, t in ((r, -1), (r, 1), (.150, 1), (.150, -1))][::-1], [(0, 1, 2, 3)], BLACK)
        for a, l, w, z in ((-.960, .092, .0080, .0170), (1.047, .134, .0058, .0190)):            # ten past ten
            d, e = V((sin(a), cos(a), 0)), V((cos(a), -sin(a), 0))
            m.raw([d * q * l + e * w * t + V((0, 0, z)) for q, t in ((-.16, 0), (.10, -1), (.62, -.75), (1, 0), (.62, .75), (.10, 1))][::-1], [tuple(range(6))], BLACK)
        m.lathe([(.011, .016), (.009, .024), (.0001, .026)], GOLD, 8, 0, 0)
        for a in (-1, 1):
            for b in (-1, 1):                                               # leaves in the corners
                m.raw([(a * .345, b * .155, .0050), (a * .235, b * .150, .0050), (a * .215, b * .118, .0050), (a * .262, b * .100, .012), (a * .290, b * .060, .0050), (a * .318, b * .052, .0050)], [tuple(range(6))[::-1 if a * b > 0 else 1]], 'M#e3bd62')
        for s in (-1, 1):
            m.lathe([(.052, 0), (.052, .008), (.036, .014), (.0001, .016)], GOLD, 12, s * .285, 0); m.lathe([(.034, .0155), (.0001, .017)], ('#27406b~plain', '#6b2737~plain')[s > 0], 12, s * .285, 0)
    for s in (-1, 1):                                                       # columns of the hood, a swan-neck pediment
        turned(m, s * .455, .442, [(.034, 1.738), (.034, 1.762), (.022, 1.776), (.027, 1.830), (.024, 2.110), (.034, 2.128), (.034, 2.170)], W2, 10)
        A = Model.curve([(.500, 2.276, 0), (.420, 2.292, 0), (.300, 2.345, 0), (.190, 2.385, 0), (.110, 2.375, 0)], 3)
        P = [(s * p.x, p.y) for p in A] + [(s * .080, 2.330), (s * .060, 2.276)]
        m.prism(P if s > 0 else P[::-1], .050, W1, 0, .420)
        m.tube([(s * p.x, .440, p.y) for p in A], .017, W2, 6, soft=False)
        m.lathe_y(s * .105, .440, 2.352, [(.034, -.030), (.040, .012), (.026, .024), (.006, .030)], GOLD, 10)
    turned(m, 0, .400, [(.050, 2.268), (.050, 2.292), (.022, 2.304), (.022, 2.320), (.046, 2.350), (.040, 2.378), (.014, 2.396), (.0001, 2.420)], GOLD, 12)
    m.prism([(-.075, 2.270), (.075, 2.270), (.060, 2.300), (-.060, 2.300)], .060, W1, 0, .415)

def gothic(w, h, rise, n=5):
    """outline of a pointed arch, its foot at y 0"""
    def g(o):
        a, t = w / 2 + o, h - rise
        r = (a * a + rise * rise) / (2 * a)
        q = math.asin(min(1, rise / r)) if rise < r else pi / 2
        R = [(a - r + r * cos(q * k / n), t + r * sin(q * k / n)) for k in range(n)]
        return [(-a, -o * .3), (a, -o * .3)] + R + [(0, t + rise + o * .8)] + [(-x, y) for x, y in reversed(R)]
    return g

@room('altar', 3800)
def _(m):
    A, B, C = '#a8a29e~stone', '#d6d3d1~stone', '#8b857f~stone'
    rect(m, 2.86, .680, [(0, 0), (.060, 0), (.060, .050), (.050, .060), (.030, .062), (.030, .110), (.018, .122), (0, .132), (0, .860), (.014, .872), (.040, .900), (.060, .930), (.060, 1.000), (.050, 1.010)], A, cap=(True, True))
    with on(m, 'back', 0, .340, .490):
        for x in (-.94, 0, .94):
            rect(m, .800, .560, FIELD, A, x, 0, (False, True), (1, 0, 0))
    for side in ('front',):
        with on(m, side, 0, .340, .150):
            for k in range(5):
                x = -1.120 + k * .560
                g = gothic(.430, .660, .240)
                rings(m, lambda o, x=x: [(x + a, b) for a, b in g(o)], [(.026, 0), (.020, .022), (.002, .024), (-.012, .004), (-.024, .002)], B)
                if side == 'front':
                    turned(m, x, .470, [(.058, .004), (.054, .020), (.038, .012), (.0001, .012)], B, 9)
                    for q in range(4):
                        a = pi / 4 + q * pi / 2
                        m.raw([(x + cos(a) * .018, .470 + sin(a) * .018, .014), (x + cos(a - .5) * .034, .470 + sin(a - .5) * .034, .016), (x + cos(a) * .046, .470 + sin(a) * .046, .016), (x + cos(a + .5) * .034, .470 + sin(a + .5) * .034, .016)], [(0, 1, 2, 3)], C)
            if side == 'front':
                for k in range(6):
                    x = -1.400 + k * .560
                    with m.at(x, 0, .016, rx=-pi / 2):
                        turned(m, 0, 0, [(.032, 0), (.019, .042), (.019, .43), (.034, .470), (.0001, .485)], B, 7)
    def cloth(x0, x1, path, mat, n=8, wave=.010):
        L = len(path) - 1
        m.grid(lambda u, v: (mix(x1, x0, u), path[round(v * L)][0] + sin(u * (x1 - x0) * 24) * wave * path[round(v * L)][2] * (1 if n < 12 else min(1, max(0, (abs(mix(x1, x0, u)) - .45) * 9))), path[round(v * L)][1]), n, L, mat, closed=False)
    W = [(.418, .800, 1), (.412, .960, .6), (.408, 1.008, .2), (.390, 1.020, 0), (-.390, 1.020, 0), (-.408, 1.008, .2), (-.412, .960, .6), (-.418, .800, 1)]
    cloth(-1.36, 1.36, W, '#f5efe0~cloth', 20)
    for k in range(34):                                                     # lace points along its front hem
        x = -1.36 + 2.72 * k / 34
        y = [.418 + sin((q / 2.72) * 2.72 * 24) * .010 for q in (x + 1.36, x + 1.36 + .040, x + 1.36 + .080)]
        m.raw([(x, y[0], .802), (x + .080, y[2], .802), (x + .040, y[1] + .001, .760)], [(0, 2, 1)], '#f5efe0~cloth', True)
    R = [(.436, .420, 1), (.434, .700, .8), (.424, .960, .4), (.418, 1.016, .1), (.392, 1.0290, 0), (-.392, 1.0290, 0), (-.418, 1.016, .1), (-.424, .960, .4), (-.434, .700, .8), (-.436, .420, 1)]
    cloth(-.430, .430, R, '#7f1d1d~cloth', 9, .008)
    for s in (-1, 1):
        m.raw([(s * x, y + .0035, z + (.0015 if abs(y) < .4 else 0)) if y > 0 else (s * x, y - .0035, z + (.0015 if abs(y) < .4 else 0)) for y, z, _ in R for x in (.375, .400)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(R) - 1)], 'M#d8ab45', True)
    for y in (.436, -.436):
        for k in range(22):                                                 # its golden fringe
            x = -.430 + .860 * (k + .5) / 22
            w = sin((x + .43) * 24) * .008
            m.raw([(x - .016, y + w, .425), (x + .016, y + w, .425), (x + .011, y + w * 1.2, .372), (x - .011, y + w * 1.2, .372)], [(0, 1, 2, 3)], 'M#d8ab45', True)
    with on(m, 'front', 0, .4475, .700):
        X = [(-.022, -.150), (.022, -.150), (.016, .030), (.100, .022), (.100, .066), (.016, .058), (.022, .140), (-.022, .140), (-.016, .058), (-.100, .066), (-.100, .022), (-.016, .030)]
        m.raw([(a, b, 0) for a, b in X], [(0, 1, 2, 11), (2, 3, 4, 5), (5, 6, 7, 8), (8, 9, 10, 11), (2, 5, 8, 11)], 'M#e3bd62')
    for x in (-1.14, 1.14):
        turned(m, x, 0, [(.084, 1.020), (.082, 1.032), (.024, 1.052), (.016, 1.085), (.034, 1.108), (.014, 1.132), (.014, 1.178), (.056, 1.200), (.0001, 1.200)], BRASS, 12)
        candle(m, x, 0, 1.198, .165, .022)
    for x, y, h in ((-.86, .10, .115), (-.74, -.08, .165), (.80, -.06, .140)):
        candle(m, x, y, 1.020, h, .034)
    with m.at(0, .000, 1.082, rx=-.28):                                      # the open book on its rest
        m.box(0, 0, .0, .600, .370, .018, W3, .004); m.box(0, .182, .010, .600, .018, .036, W3, .004)
        m.box(0, 0, .020, .560, .340, .010, '#4a1418~cloth', .003)
        for s in (-1, 1):
            Q = [(0, .012), (.03, .046), (.09, .052), (.18, .044), (.262, .030)]
            m.raw([(s * a, b, .024 + c) for a, c in Q for b in (-.158, .158)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(4)], '#f3ead2~plain', True)
            m.raw([(s * a, .158, .024 + c) for a, c in Q] + [(s * .262, .158, .028), (0, .158, .028)], [tuple(range(7))[::1 if s < 0 else -1]], '#d8cdb0~plain', True)
            for j in range(7):
                y, r = .118 - j * .040, .90 if j % 3 else .72
                a = [(.045, .0495), (.09, .0530), (.18, .0450), (.18 + .062 * r, .0365)]
                m.raw([(s * p, y + b, .0252 + c) for p, c in a for b in (0, .007)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(3)], '#6d6250~plain' if j else '#a3262a~plain', True)
        m.tube([(.004, -.150, .052), (.002, 0, .066), (.004, .165, .050), (.010, .215, .010)], .004, '#a3262a~cloth', 4, 2)

# ---------------------------------------------------------------- plants, machines, toys
@room('planter', 3600)
def _(m):
    W = '#6d5440~wood'
    P = [(-.02, .060)]
    for k in range(3):
        a, b = .064 + k * .176, .064 + k * .176 + .168
        P += [(-.006, a), (0, a + .007), (0, b - .007), (-.006, b)]
    rect(m, 2.86, .700, P + [(-.045, .590), (-.045, .480)], W, along=(1, 0, 0))
    for x in (-1.40, -.47, .47, 1.40):                                      # posts, screws and feet
        for y in (-.362, .362):
            m.box(x, y, 0, .100, .046, .600, W1, .008)
            with on(m, 'front' if y > 0 else 'back', x if y < 0 else -x, .385, 0):
                nails(m, [(0, z, 0) for z in (.15, .32, .50)], .012, STEEL, (0, 0, 1), .005, 5)
    rect(m, 2.90, .740, [(-.075, .596), (.030, .596), (.030, .634), (.022, .642), (-.066, .642), (-.075, .634)], W1, along=(1, 0, 0))
    m.grid(lambda u, v: ((u - .5) * 2.80, (v - .5) * .64, .560 + noise.noise((u * 14, v * 5, 3)) * .030), 18, 4, '#33251a~cloth', closed=False)
    G = ['#14572a~leaf', '#1f7a3a~leaf', '#2c9148~leaf', '#4bb163~leaf']
    for k, (x, y, r) in enumerate(((-1.08, .02, .32), (-.40, -.04, .36), (.32, .03, .34), (1.03, -.01, .33))):
        m.foliage(x, y, .800 + .02 * (k % 2), r, G, 84, .200, .55, .92, .40)
    def flower(x, y, z, r, c, o):
        o = V(o).normalized(); a = o.orthogonal().normalized(); b = o.cross(a); p = V((x, y, z)); q = m.rnd.random() * 2
        for k in range(5):
            t = q + TAU * k / 5
            d = a * cos(t) + b * sin(t); e = o.cross(d)
            m.raw([p, p + d * r * .62 - e * r * .44 + o * r * .22, p + d * r + o * r * .10, p + d * r * .62 + e * r * .44 + o * r * .22], [(0, 1, 2), (0, 2, 3)], c, True)
        nails(m, [p + o * r * .06], r * .26, '#f6c945~plain', o, r * .20, 5)
    for k in range(20):
        t, h = m.rnd.uniform(0, TAU), m.rnd.uniform(.0, .62)
        x, y, r = ((-1.08, .02, .32), (-.40, -.04, .36), (.32, .03, .34), (1.03, -.01, .33))[k % 4]
        d = V((cos(t) * cos(h), sin(t) * cos(h), sin(h)))
        q = V((x, y, .820)) + d * r * 1.15
        first = len(m.bm.verts)
        flower(q.x, q.y, q.z, m.rnd.uniform(.055, .085), ('#f472b6~plain', '#fb9fd0~plain', '#ec4899~plain', '#fde2ef~plain')[k // 4 % 4], d)
        m._crown(first, V((x, y, .70)))                                     # lit like the bush they grow on, also from behind
    for x in (-.74, -.04, .68):                                             # ivy that hangs over the edge
        p = [V((x, .330, .640)), V((x + .02, .420, .600)), V((x + .05, .425, .420)), V((x - .01, .420, .260))]
        C, first = Model.curve(p, 7), len(m.bm.verts)
        m.tube(C, .006, G[0], 3, soft=False)
        for j, c in enumerate(C[2:]):
            s, k = 1 if j % 2 else -1, m.rnd.uniform(.075, .115) * (1 - .35 * j / len(C))
            m.leaf(c, (s * m.rnd.uniform(.5, 1.1), .15, -m.rnd.uniform(.2, .8)), (s * .25, 1, .35), k, k * .85, G[1 + (j * 5 + 1) % 3], both=True)
        m._crown(first, V((x, .10, .42)))

@room('radio', 3400)
def _(m):
    A, B, T = '#78350f~wood', '#92500f~wood', '#5a280b~wood'
    rect(m, 1.34, 1.22, [(0, .090), (.050, .090), (.050, .118), (.030, .130), (0, .140), (0, .700), (.020, .712), (.060, .726), (.070, .740), (.070, .772), (.060, .782)], A, cap=(True, True))
    for x in (-.60, .60):
        for y in (-.54, .54):
            turned(m, x, y, [(.028, 0), (.040, .012), (.058, .070), (.050, .092)], T, 9)
    with on(m, 'front', 0, .610, .420):
        for x in (-.325, .325):
            rect(m, .600, .490, LEAF, B, x, 0, (False, True), (0, 1, 0)); ring_pull(m, x - math.copysign(.235, x), .030, BRASS, .030)
    for side in ('left', 'right'):
        with on(m, side, 0, .670, .420):
            rect(m, .980, .440, FIELD, A, cap=(False, True), along=(1, 0, 0))
    m.raw([(sx * a, sy * b, z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)) for a, b, z in ((.60, .42, .7835),)][::1], [(0, 1, 2, 3)], '#e7ddc6~cloth')      # a doily
    n, w, d, z0, z1 = 12, .480, .260, .785, 1.215                           # the radio: an arched wooden case
    O = [(-w, z0), (w, z0), (w, z1)] + [(cos(pi * k / n) * w, z1 + sin(pi * k / n) * .400) for k in range(1, n)] + [(-w, z1)]
    m.prism(O, d * 2, B, 0, 0)
    for y in (-d, d):                                                       # rounded edges, a base moulding
        m.tube([(x, y, z) for x, z in O[2:]], .024, A, 7, soft=False)
    rect(m, .960, .520, [(.040, .784), (.040, .822), (.026, .838), (.006, .848)], A)
    with on(m, 'front', 0, d + .001, 0):
        g = lambda o: [(-.360 - o, .990 - o), (.360 + o, .990 - o), (.360 + o, 1.215)] + [(cos(pi * k / 10) * (.360 + o), 1.215 + sin(pi * k / 10) * (.300 + o)) for k in range(1, 10)] + [(-.360 - o, 1.215)]
        G = g(0)
        m.raw([(a, b, .002) for a, b in G], [tuple(range(len(G)))], '#cdb489~cloth')
        rings(m, g, [(.022, 0), (.018, .014), (.004, .016), (0, .002)], A, False)
        for k in range(9):                                                  # threads of the speaker cloth
            x = -.320 + .080 * k
            m.raw([(x - .0025, 1.0, .0034), (x + .0025, 1.0, .0034), (x + .0025, 1.215 + sqrt(max(0, .29 ** 2 - (x * .80) ** 2)), .0034), (x - .0025, 1.215 + sqrt(max(0, .29 ** 2 - (x * .80) ** 2)), .0034)], [(0, 1, 2, 3)], '#a98a58~cloth')
        for x, h in ((-.180, .200), (0, .276), (.180, .200)):               # fretwork: three lancets
            m.sharp = True
            m.box(x - .060, 1.215 - .115 + h / 2 - .08, 0, .020, .230 + h, .020, B); m.box(x + .060, 1.215 - .115 + h / 2 - .08, 0, .020, .230 + h, .020, B)
            m.sharp = False
            m.tube([(x + cos(pi * k / 6) * .060, 1.215 + h - .080 + sin(pi * k / 6) * .070, .010) for k in range(7)], .011, B, 5, soft=False)
        m.box(0, 1.105, .0, .700, .022, .018, B, .003)
        D = [(cos(pi * k / 12) * .165, .872 + sin(pi * k / 12) * .105) for k in range(13)]                          # the glowing dial
        m.raw([(a, b, .010) for a, b in D], [tuple(range(13))], 'G#ffd98a')
        m.tube([(a, b, .008) for a, b in D] + [(-.165, .872, .008)], .0095, BRASS, 6, soft=False)
        for k in range(9):
            a = mix(pi * .08, pi * .92, k / 8)
            m.raw([(cos(a + e) * r * 1.57, .872 + sin(a + e) * r, .0112) for r, e in ((.080, -.018), (.096, -.018), (.096, .018), (.080, .018))], [(0, 1, 2, 3)], '#6b3410~plain')
        m.raw([(-.003, .876, .0125), (.003, .876, .0125), (.058, .956, .0125), (.054, .959, .0125)], [(0, 1, 2, 3)], '#b91c1c~plain')
        for x, r in ((-.310, .036), (.310, .036), (0, .024)):
            turned(m, x, .895 if x else .872, [(r * 1.25, .001), (r * 1.25, .006), (r, .010), (r * .92, .036), (r * .70, .042), (.0001, .042)], 'S#3a1d0c', 12)
            m.raw([(x - .003, (.895 if x else .872) + r * .20, .0428), (x + .003, (.895 if x else .872) + r * .20, .0428), (x + .003, (.895 if x else .872) + r * .66, .0428), (x - .003, (.895 if x else .872) + r * .66, .0428)], [(0, 1, 2, 3)], '#f3ead2~plain')
    turned(m, .330, -.180, [(.030, 0), (.026, .030), (.0085, .036), (.0085, .230), (.0062, .232), (.0062, .420), (.0042, .422), (.0042, .560), (.010, .566), (.010, .582), (.0001, .588)], CHROME, 7, 1.350)
    m.box(-.560, .400, .784, .170, .220, .022, '#1f2937~plain', .004); m.box(-.560, .400, .806, .150, .196, .003, '#efe9da~plain')      # a notebook and pencil
    for k in range(5):
        m.raw([(-.615, .330 + .030 * k, .8096), (-.505 - .02 * (k % 2), .330 + .030 * k, .8096), (-.505 - .02 * (k % 2), .335 + .030 * k, .8096), (-.615, .335 + .030 * k, .8096)], [(0, 1, 2, 3)], '#4b5563~plain')
    m.tube([(-.470, .320, .8165), (-.480, .470, .8165)], .0058, '#e0a82e~plain', 6, soft=False)
    m.tube([(.42, -.262, .90), (.46, -.42, .80), (.52, -.60, .786), (.60, -.690, .60), (.60, -.690, .06)], .008, '#17191d~plain', 5, 2)

@room('lever_box', 2100)
def _(m):
    F, G, Y, R = 'M#44403c', '#6b665f~metal', '#facc15~metal', '#dc2626~metal'
    m.box(0, 0, 0, .96, .96, .075, '#1d1c1a~metal', .010); m.box(0, 0, .075, .92, .92, .700, G, .016)
    rect(m, .92, .92, [(.0, .768), (.030, .774), (.030, .802), (.016, .812), (-.04, .814)], F, cap=(False, True))
    m.box(0, 0, .812, .660, .660, .030, Y, .008)
    m.box(0, 0, .842, .120, .420, .016, F, .004); m.box(0, 0, .8585, .046, .340, .001, '#0b0b0c~plain')
    nails(m, [(a * .285, b * .285, .842) for a in (-1, 1) for b in (-1, 1)] , .024, STEEL, (0, 0, 1), .016, 6)
    for side in ('front', 'back', 'left', 'right'):
        with on(m, side, 0, .460, 0):
            m.raw([(-.452, .640, .003), (.452, .640, .003), (.452, .742, .003), (-.452, .742, .003)], [(0, 1, 2, 3)], Y)             # warning stripes all round
            for k in range(6):
                x = -.405 + k * .150
                m.raw([(max(-.452, x - .062), .640, .0045), (x + .010, .640, .0045), (min(.452, x + .072), .742, .0045), (x, .742, .0045)], [(0, 1, 2, 3)], '#17171a~plain')
            nails(m, [(a * .415, b, 0) for a in (-1, 1) for b in (.115, .590)], .015, STEEL, (0, 0, 1), .009, 6)
            if side == 'front':
                rect(m, .640, .440, [(0, 0), (0, .022), (-.008, .030), (-.024, .030), (-.030, .024)], G, -.080, .345, (False, True), (0, 1, 0))
                P = [(-.080 + a, .420 + b) for a, b in ((-.115, -.095), (.115, -.095), (0, .110))]
                m.raw([(a, b, .0255) for a, b in P], [(0, 1, 2)], '#17171a~plain'); m.raw([(-.080 + (a + .080) * .80, .412 + (b - .412) * .80, .0268) for a, b in P], [(0, 1, 2)], Y)
                m.raw([(-.080 + a * .042, .398 + b * .052, .0280) for a, b in BOLT], [tuple(range(7))], '#17171a~plain')
                for k in range(4):
                    m.box(-.080, .165 + k * .036, .024, .300, .014, .010, F, .002)
                m.box(.190, .345, .028, .030, .110, .026, CHROME, .006)
                for y, c in ((.500, 'G#ff3b2f'), (.400, 'G#ffb020'), (.300, 'G#35e06a')):
                    turned(m, .345, y, [(.030, 0), (.030, .010), (.022, .014)], F, 9); turned(m, .345, y, [(.021, .012), (.018, .024), (.0001, .029)], c, 9)
            elif side == 'back':
                rect(m, .640, .440, FIELD, G, 0, .345, (False, True), (0, 1, 0))
            else:
                rect(m, .600, .340, [(.012, 0), (0, .010), (-.014, .010), (-.022, .002)], R if side == 'left' else G, 0, .375, (False, True), (0, 1, 0))
                if side == 'left':
                    for k in range(5):
                        m.raw([(-.200, .268 + k * .050, .0032), (.200 - .06 * (k % 3), .268 + k * .050, .0032), (.200 - .06 * (k % 3), .284 + k * .050, .0032), (-.200, .284 + k * .050, .0032)], [(0, 1, 2, 3)], '#f3ead2~plain')
    m.tube([(.476, -.300, .02), (.476, -.300, .540), (.440, -.300, .575)], .021, STEEL, 8, 3)                       # conduit with clips
    for z in (.160, .420):
        m.box(.474, -.300, z, .040, .070, .022, F, .004)

@room('ice_core', 3800)
def _(m):
    A, B = '#475569~metal', '#94a3b8~metal'
    n = 24
    turned(m, 0, 0, [(1.50, 0), (1.50, .120), (1.44, .165), (1.30, .175), (1.26, .215), (1.02, .235), (1.02, .200), (.0001, .200)], A, n)
    turned(m, 0, 0, [(1.505, .040), (1.515, .055), (1.515, .085), (1.505, .100)], '#facc15~metal', n)
    nails(m, [(cos(TAU * (k + .5) / 12) * 1.375, sin(TAU * (k + .5) / 12) * 1.375, .170) for k in range(12)], .038, STEEL, (0, 0, 1), .024, 6)
    turned(m, 0, 0, [(1.00, .212), (.86, .235), (.0001, .235)], 'G#5fbfe2', n)
    for k in range(4):                                                      # four pillars hold the lid
        with m.at(rz=pi / 4 + k * pi / 2):
            m.box(1.130, 0, .200, .200, .300, 1.560, A, .022); m.box(1.225, 0, .320, .030, .180, 1.300, B, .008)
            m.box(1.030, 0, .330, .014, .060, 1.280, 'G#8be9ff')
            m.tube([(1.300, -.090, .170), (1.330, -.095, .500), (1.290, -.085, .900), (1.285, -.080, 1.500), (1.180, -.070, 1.760)], .024, '#1c222c~plain', 6, 1)
            m.tube([(1.300, .090, .170), (1.320, .095, .600), (1.285, .080, 1.300), (1.180, .070, 1.760)], .019, '#b45309~plain', 5, 1)
            nails(m, [(1.241, a * .062, z) for a in (-1, 1) for z in (.40, .97, 1.54)], .018, STEEL, (1, 0, 0), .010, 6)
    turned(m, 0, 0, [(.90, 1.740), (1.30, 1.740), (1.34, 1.770), (1.34, 1.880), (1.28, 1.925), (.98, 1.945), (.94, 1.985), (.70, 2.000), (.66, 2.060), (.30, 2.075), (.26, 2.100), (.0001, 2.100)], A, n)
    turned(m, 0, 0, [(.0001, 1.738), (.88, 1.738), (.90, 1.742)], 'G#8be9ff', n)
    turned(m, 0, 0, [(1.342, 1.800), (1.352, 1.812), (1.352, 1.842), (1.342, 1.854)], B, n)
    nails(m, [(cos(TAU * k / 12) * 1.13, sin(TAU * k / 12) * 1.13, 1.933) for k in range(12)], .032, STEEL, (.0, 0, 1), .022, 6)
    ICE = ['G#3f9fc9', 'G#5fbfe2', 'G#86d9f3', 'G#b4edfc', 'G#e2faff']
    def shard(x, y, z, r, h, lx, ly, k0=0, sides=6, turn=0.0):              # crystals: six sides, a slanting point, each face its own shade of light
        P = [(cos(TAU * k / sides + turn), sin(TAU * k / sides + turn)) for k in range(sides)]
        B0 = [(x + a * r * .82, y + b * r * .82, z) for a, b in P]
        B1 = [(x + a * r + lx * h * .35, y + b * r + ly * h * .35, z + h * .35) for a, b in P]
        B2 = [(x + a * r * .86 + lx * h * .80, y + b * r * .86 + ly * h * .80, z + h * (.76 + .05 * a)) for a, b in P]
        top, L = (x + lx * h, y + ly * h, z + h), V((.45, .55, .70)).normalized()
        for k in range(sides):
            q = (k + 1) % sides
            for F in ([B0[k], B0[q], B1[q], B1[k]], [B1[k], B1[q], B2[q], B2[k]], [B2[k], B2[q], top]):
                a, b, c = (V(p) for p in F[:3])
                m.raw(F, [tuple(range(len(F)))], ICE[max(0, min(4, round(1.7 + 2.3 * (b - a).cross(c - a).normalized().dot(L)) + k0))])
    old, m.sharp = m.sharp, True
    shard(0, 0, .22, .36, 1.45, .02, -.03, 1, 6, .3)
    for k in range(9):
        a, r = TAU * k / 9 + .2, .46 + .10 * (k % 3)
        shard(cos(a) * r, sin(a) * r, .20, m.rnd.uniform(.13, .21), m.rnd.uniform(.50, 1.18), cos(a) * .18, sin(a) * .18, 0 if k % 3 else 1, 6, k)
    for k in range(8):
        a = TAU * k / 8 + .5
        shard(cos(a) * .84, sin(a) * .84, .20, .075, m.rnd.uniform(.16, .30), cos(a) * .4, sin(a) * .4, 0, 5, k)
    m.sharp = old

@room('rocking_horse', 4500, 50)
def _(m):
    H, W, A, R, D = '#b7791f~plain', '#7a4f2b~wood', '#a16207~wood', '#b91c1c~cloth', '#3f2a14~cloth'
    def body(k):
        k.ball(-.050, 0, .800, .215, H, 2, 1.62, .82, .94)
        k.ball(-.265, 0, .815, .185, H, 2, 1.0, .92, 1.0); k.ball(.180, 0, .815, .180, H, 2, 1.0, .90, 1.08)
        k.tube([(.170, 0, .800), (.285, 0, .945), (.375, 0, 1.080), (.430, 0, 1.180)], [.185, .140, .105, .088], H, 12, 3)
        k.tube([(.395, 0, 1.205), (.500, 0, 1.180), (.610, 0, 1.105), (.700, 0, 1.035)], [.088, .092, .070, .056], H, 12, 3)
        k.ball(.705, 0, 1.030, .062, H, 2, 1.0, .92, .96)
        for s in (-1, 1):
            k.tube([(.170, s * .085, .760), (.300, s * .115, .620), (.395, s * .130, .450), (.455, s * .135, .285)], [.090, .062, .040, .036], H, 9, 3)
            k.tube([(-.270, s * .090, .770), (-.390, s * .118, .620), (-.420, s * .130, .450), (-.520, s * .135, .285)], [.110, .072, .042, .037], H, 9, 3)
            k.cone(.400, s * .048, 1.250, .030, .085, H, 8)
    m.fuse(body, H, .020, 5, 1250)
    t = m.surface()
    for s in (-1, 1):                                                       # hooves, runners, foot rests
        for x in (.462, -.527):
            turned(m, x, s * .136, [(.050, .215), (.046, .262), (.040, .292), (.030, .300)], D, 9)
        c, n = [], 14
        for k in range(n + 1):
            x = mix(-.640, .840, k / n)
            c.append((x, .052 + ((x - .06) / .80) ** 2 * .175))
        O = [(x, z - .050) for x, z in c] + [(x, z + .034) for x, z in reversed(c)]
        m.prism(O, .046, W, 0, s * .196)
        for x, z in ((.462, .125), (-.527, .165)):
            m.box(x, s * .172, z, .085, .070, .062, A, .008)
    for x in (-.300, .060, .420):
        z = .052 + ((x - .06) / .80) ** 2 * .175
        m.box(x, 0, z + .006, .070, .440, .030, A, .006)
    m.cyl(.395, 0, 1.095, .016, .330, A, 8, axis='y')
    for s in (-1, 1):
        m.ball(.395, s * .168, 1.095, .024, R, 1); m.cyl(.300, s * .165, .505, .015, .13, A, 7, axis='y')
        m.ball(.566, s * .073, 1.172, .0165, BLACK, 1); m.ball(.574, s * .083, 1.179, .0050, '#ffffff~plain', 0)
        m.ball(.742, s * .032, 1.048, .0085, '#4b2e0d~plain', 0)
    # saddle, blanket, girth, bridle
    def seat(u, v):
        a, x = mix(1.35, -1.35, u), mix(-.215, .105, v)
        r = (.262 + .010 * sin(pi * v)) * (1 + .10 * (abs(v - .5) * 2) ** 3 * (abs(a) < .8))
        return (x, sin(a) * r * .86, .800 + cos(a) * r * .95 + .045 * (abs(v - .5) * 2) ** 2 * cos(a))
    m.grid(lambda u, v: (lambda q: (q[0] * 1.18 + .010, q[1] * .985, .800 + (q[2] - .800) * .975))(seat(mix(-.06, 1.06, u), v)), 14, 4, '#f3ead2~cloth', closed=False)
    m.grid(seat, 14, 6, R, closed=False)
    for v in (0, 1):
        m.tube([seat(k / 14, v) for k in range(15)], .011, GOLD, 4, soft=False)
    m.strip(t, [(-.055, .185 * cos(a), .800 - .220 * sin(a)) for a in [pi * k / 8 for k in range(9)]], .040, '#5b1515~cloth', .006, 2)
    for x, r in ((.655, .076), (.500, .108)):
        m.strip(t, [(x - .10 * cos(a) * .35, sin(a) * r, 1.075 + (.72 - x) * .36 + cos(a) * r) for a in [TAU * k / 12 for k in range(13)]], .020, R, .005, 1)
    for s in (-1, 1):
        m.strip(t, [(.655, s * .075, 1.080), (.580, s * .092, 1.120), (.500, s * .100, 1.150)], .018, R, .005, 3)
        nails(m, [(.655, s * .080, 1.080)], .015, GOLD, (0, s, 0), .008, 7)
        m.tube([(.655, s * .082, 1.078), (.520, s * .130, 1.010), (.330, s * .120, 1.020), (.150, s * .060, 1.070)], .0075, R, 5, 3)
    def lock(p, q, w, steps=2):
        """a lock of hair from p along the points q"""
        C = Model.curve([p] + q, steps)
        m.tube(C, [w * (.55 + .6 * sin(pi * min(1, k / (len(C) - 1) * 1.15 + .10))) * (1 - .75 * (k / (len(C) - 1)) ** 3) for k in range(len(C))], D, 4, soft=False)
    for k in range(9):                                                      # the mane falls to both sides
        f = k / 8
        x, z = mix(.395, .130, f), mix(1.268, .985, f)
        s = 1 if k % 2 else -1
        lock((x + .012, 0, z), [(x - .045, s * .070, z + .004), (x - .075, s * .118, z - .075), (x - .070, s * .128, z - .160)], .026)
        lock((x, 0, z + .012), [(x - .050, -s * .045, z + .024), (x - .100, -s * .080, z - .030)], .024, 1)
    for k in range(3):
        lock((.420, (k - 1) * .022, 1.285), [(.490, (k - 1) * .034, 1.282), (.540, (k - 1) * .040, 1.225)], .018, 1)
    for k in range(7):                                                      # and the tail
        a = TAU * k / 7
        lock((-.430, cos(a) * .014, .870 + sin(a) * .014), [(-.520, cos(a) * .040, .900 + sin(a) * .030), (-.590, cos(a) * .058, .780 + sin(a) * .030), (-.585 + .03 * sin(a), cos(a) * .060, .600 + .04 * sin(a * 2))], .030)

# ---------------------------------------------------------------- fixtures of the manor and the station
@room('fuse_box', 2650)
def _(m):                                                                   # hangs on a wall, 1.5 x .8 m, its lamp and dial glow in T
    G, m.near = '#4f5a55~metal', .02
    m.box(0, -.105, 0, 1.10, .03, .80, G); m.box(0, 0, 0, 1.10, .24, .03, G); m.box(0, 0, .77, 1.10, .24, .03, G)      # an open case
    for s in (-1, 1):
        m.box(s * .535, 0, .03, .03, .24, .74, G)
    m.box(0, .01, .80, 1.16, .30, .018, IRON, .004)
    with on(m, 'front', 0, .120, 0):
        rect(m, 1.10, .80, [(0, -.01), (0, .012), (-.03, .012), (-.03, -.01)], G, 0, .40)
        pane = lambda x0, y0, x1, y1, z, c: m.raw([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], c)
        pane(-.52, .03, .52, .77, -.125, '#2a2e2d~metal')
        for j in range(2):                                                  # porcelain fuses in two rows
            m.box(-.18, .50 - j * .27, -.125, .62, .17, .03, '#1d1f22~plain', .006)
            for i in range(5):
                x, y = -.42 + i * .12, .585 - j * .27
                turned(m, x, y, [(.044, -.095), (.044, -.05), (.036, -.03), (.030, .0), (.022, .008), (.0001, .008)], '#e9e4d6~plain', 12)
                turned(m, x, y, [(.012, .008), (.010, .014), (.0001, .015)], BRASS, 8)
        m.box(.36, .36, -.125, .22, .34, .06, '#7a1f1c~metal', .010)          # the main switch
        for s in (-1, 1):
            m.box(.36 + s * .06, .60, -.065, .022, .05, .05, BRASS, .003); m.box(.36 + s * .06, .40, -.065, .022, .05, .05, BRASS, .003)
            m.tube([(.36 + s * .06, .42, -.03), (.36 + s * .06, .62, -.02)], .009, BRASS, 5, soft=False)
        m.tube([(.29, .50, -.02), (.43, .50, -.02)], .012, IRON, 6, soft=False); m.cyl(.36, .50, -.02, .016, .10, '#1b1d22~plain', 9)
        turned(m, .36, .20, [(.075, -.125), (.080, -.09), (.068, -.085), (.064, -.10), (.0001, -.10)], STEEL, 16)
        m.raw([(.36 - .058, .185, -.098), (.36 + .058, .185, -.098), (.36 + .045, .235, -.098), (.36, .255, -.098), (.36 - .045, .235, -.098)], [tuple(range(5))], 'GT')
        m.raw([(.357, .19, -.096), (.363, .19, -.096), (.385, .245, -.096)], [(0, 1, 2)], BLACK)
        turned(m, .18, .72, [(.022, -.125), (.022, -.09), (.016, -.075), (.0001, -.068)], 'GT', 10)
        for k in range(5):                                                  # wires
            m.tube([(-.42 + k * .12, .50, -.10), (-.44 + k * .13, .44, -.085), (-.40 + k * .11, .385, -.10)], .007, ('#b8382e', '#d9a441', '#2c5078', '#3b6b45', '#1b1d22')[k] + '~plain', 4, 2)
    with m.at(-.55, .13, 0, rz=1.95):                                       # its door, swung open
        m.box(-.52, 0, .01, 1.04, .02, .78, G, .006)
        with m.at(-.52, -.012, .40):
            m.raw([(-.10, 0, -.10), (.10, 0, -.10), (0, 0, .10)], [(0, 1, 2)], '#e0b03a~plain', True); m.raw([(a * .055 + .0, -.002, b * .055 - .02) for a, b in BOLT], [tuple(range(len(BOLT)))], BLACK, True)
    for x in (-.30, .10):
        m.tube([(x, -.02, .80), (x, -.02, 1.02)], .028, STEEL, 8, soft=False)

@room('safe', 1500)
def _(m):                                                                   # a wall safe 1 m wide, its front open: safe_door closes it
    S, m.near = '#3b434c~metal', .02
    m.box(0, -.185, 0, 1.0, .03, .80, S); m.box(0, 0, 0, 1.0, .40, .05, S); m.box(0, 0, .75, 1.0, .40, .05, S)      # an open case
    for s in (-1, 1):
        m.box(s * .475, 0, .05, .05, .40, .70, S)
    with on(m, 'front', 0, .2005, 0):
        rect(m, 1.0, .80, [(.05, -.02), (.05, .02), (.0, .035), (-.05, .035), (-.06, .02), (-.06, -.05)], '#2b3138~metal', 0, .40)
        m.raw([(-.45, .05, -.33), (.45, .05, -.33), (.45, .75, -.33), (-.45, .75, -.33)], [(0, 1, 2, 3)], '#1d2126~metal')
        m.box(0, .39, -.33, .88, .02, .30, STEEL)
        for k in range(3):                                                  # gold and papers
            m.box(-.24 + (k % 2) * .12, .06 + (k // 2) * .06, -.24, .11, .055, .16, 'M#e8bd4e', .010)
        m.box(.20, .06, -.26, .22, .05, .17, '#d9ceb0~plain', .003); m.box(.21, .11, -.25, .20, .03, .16, '#7a1f1c~cloth', .004); m.box(.05, .40, -.28, .30, .03, .20, '#e6dcc0~plain', .002)

@room('safe_door', 1600, ground=False)
def _(m):                                                                   # hinge on the Z axis at the origin, the door runs to -X, its front looks to +Y; .9 x .7 m
    S, m.near = '#4a545f~metal', .02
    with m.at(-.445, 0, 0):
        m.box(0, -.03, -.345, .87, .10, .69, S, .012); m.box(0, -.10, -.30, .78, .06, .60, '#2b3138~metal', .010)
        for z in (-.20, 0, .20):
            m.cyl(-.41, -.095, z, .022, .10, CHROME, 8, axis='x')
        with on(m, 'front', 0, .0205, 0):
            rect(m, .80, .62, [(0, 0), (0, .012), (-.030, .012), (-.038, .002)], BRASS)
            turned(m, .0, .13, [(.105, 0), (.112, .010), (.108, .022), (.092, .024), (.088, .034), (.040, .036), (.036, .060), (.0001, .064)], '#1d2126~metal', 26)
            for k in range(20):
                a = TAU * k / 20
                b = .100
                m.raw([(cos(a - .02) * .094, .13 + sin(a - .02) * .094, .0252), (cos(a - .02) * .106, .13 + sin(a - .02) * .106, .0252), (cos(a + .02) * .106, .13 + sin(a + .02) * .106, .0252), (cos(a + .02) * .094, .13 + sin(a + .02) * .094, .0252)], [(0, 1, 2, 3)], '#e8eaee~plain')
            turned(m, 0, -.13, [(.036, 0), (.040, .03), (.026, .05), (.022, .075), (.0001, .08)], BRASS, 12)
            for k in range(3):                                              # a wheel with three spokes
                a = TAU * k / 3 + .3
                m.tube([(cos(a) * .02, -.13 + sin(a) * .02, .062), (cos(a) * .135, -.13 + sin(a) * .135, .066)], [.012, .010], BRASS, 6, soft=False); m.ball(cos(a) * .138, -.13 + sin(a) * .138, .066, .020, BRASS, 1)
            nails(m, [(a * .375, b * .285, .0) for a in (-1, 1) for b in (-1, 0, 1)], .018, STEEL, (0, 0, 1), .012, 7)
    for z in (-.24, .24):
        m.cyl(0, .012, z - .05, .028, .10, CHROME, 9)

@room('candle', 520)
def _(m):                                                                   # .3 m high with its flame, on a brass dish
    turned(m, 0, 0, [(.0001, 0), (.055, 0), (.075, .010), (.078, .018), (.070, .018), (.050, .010), (.028, .012), (.026, .040), (.022, .042)], BRASS, 16)
    m.tube([(.070, 0, .014), (.100, 0, .024), (.108, 0, .040), (.094, 0, .052), (.076, 0, .044)], .005, BRASS, 5, 2)
    candle(m, 0, 0, .012, .185, .022)

@room('padlock', 520, ground=False)
def _(m):                                                                   # .16 wide, .23 high, its middle at the origin; the body in T
    m.tube([(-.048, 0, .01), (-.048, 0, .070), (-.034, 0, .108), (0, 0, .122), (.034, 0, .108), (.048, 0, .070), (.048, 0, .01)], .0125, CHROME, 7, 2)
    m.side(rounded([(-.026, -.115), (.026, -.115), (.026, .018), (-.026, .018)], 2, .25), .150, 'TM', 0)
    for s, side in ((1, 'front'), (-1, 'back')):
        with on(m, side, 0, .0265, 0):
            turned(m, 0, -.045, [(.028, 0), (.028, .004), (.021, .005)], BRASS, 12)
            m.raw([(cos(a) * .010, -.040 + sin(a) * .010, .0062) for a in [mix(-1.0, pi + 1.0, k / 8) for k in range(9)]] + [(-.007, -.068, .0062), (.007, -.068, .0062)], [tuple(range(11))], BLACK)
            nails(m, [(a * .055, b, .0) for a in (-1, 1) for b in (-.092, .0)], .007, BRASS, (0, 0, 1), .004, 5)

@room('terminal', 2750)
def _(m):                                                                   # an old field computer, .5 wide, .42 high, its screen glows in T
    C, D, m.near = '#c9c2ab~plain', '#a59d86~plain', .02
    m.box(0, -.06, 0, .46, .36, .10, C, .014, 2)
    with on(m, 'front', 0, .1205, 0):
        for x in (-.11, .08):
            m.box(x, .055, 0, .16, .050, .004, D, .002); m.box(x, .055, .004, .12, .008, .002, BLACK)
        turned(m, .195, .055, [(.012, 0), (.012, .006), (.0001, .008)], 'GT', 8)
        for k in range(8):
            m.box(-.20 + k * .014, .022, 0, .007, .012, .002, BLACK)
    m.cyl(0, -.07, .10, .075, .022, D, 14)
    with m.at(0, -.07, .118, rx=-.10):
        P = rounded([(-.205, 0), (.205, 0), (.205, .300), (-.205, .300)], 2, .10)
        k = len(P)
        L = [[(a, .155, b) for a, b in P], [(a * .985, .165, .15 + (b - .15) * .985) for a, b in P]]
        B = [[(a, y, .15 + (b - .15) * q) for a, b in [(a * q, b) for a, b in P]] for y, q in ((-.10, 1.0), (-.19, .74), (-.21, .60))]
        R = [B[2], B[1], B[0], L[0], L[1]]
        m.raw(sum(R, []), [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i)[::-1] for j in range(4) for i in range(k)] + [tuple(range(k))], C)
        with on(m, 'front', 0, .165, 0):
            rect(m, .40, .29, [(0, .0), (-.026, .002), (-.040, -.012), (-.042, -.016)], D, 0, .15)
            n = 6
            m.grid(lambda u, v: ((u - .5) * .322, .15 + (v - .5) * .212, -.016 + .018 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)), n, n, '#0c1a12', closed=False)
            for j in range(6):                                              # lines of text
                w = (.22, .26, .14, .24, .08, .18)[j]
                m.raw([(-.135, .215 - j * .024, .004), (-.135 + w, .215 - j * .024, .004), (-.135 + w, .226 - j * .024, .004), (-.135, .226 - j * .024, .004)], [(0, 1, 2, 3)], 'GT')
            m.box(.17, .012, 0, .03, .010, .003, '#b8382e~plain')
        for k in range(6):
            m.box(-.10 + k * .04, -.02, .297, .018, .16, .004, BLACK)
    with m.at(0, .235, 0, rx=.06):                                          # keyboard and its curled lead
        m.box(0, 0, 0, .44, .15, .024, C, .006)
        for j in range(4):
            for i in range(12 if j else 5):
                x = -.187 + i * .034 if j else -.12 + i * .06
                m.box(x + .006 * (j % 2), -.048 + j * .032, .024, .028 if j else (.05 if i != 2 else .056), .026, .009, D if (i + j) % 7 else '#7a7462~plain', .003) if j else m.box(x, -.048, .024, .054, .026, .009, D, .003)
    m.tube([(.20, .16, .012), (.235, .13, .014), (.225, .09, .02), (.20, .11, .03)], .006, '#2b2f38~plain', 5, 3)
