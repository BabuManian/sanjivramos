"""Camp, workshop and backwoods things (pack 'camp'), made by hand for the forest game. Fronts face +Y, 1 unit = 1 m.
What stands on uneven ground reaches .3 below it. Parts that move are models of their own: grinder_teeth, drill_rod, sprinkler_arm, turret_bow, trap_jaw, mill_sail, water_wheel."""
from lib import model, Model, TAU
from mathutils import Vector as V, noise
from props_gear import rounded, sphere, stroke
from props_rooms import on, rect, rings, nails, turned, cushion, masonry, cobble, flame, TURN, STEEL, IRON, DARK, CHROME, BLACK, BRASS
from props_places import pane, plank, beam, batten, flat, letters, around
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
BARK, CUT, RING = '#5d412a~bark', '#c89f68~plain', '#a87c4a~plain'
P1, P2, P3, P4 = '#8b6b45~wood', '#75563a~wood', '#a07c50~wood', '#5b3f28~wood'
ROPE, STRAW, RUST = '#c4a878~cloth', '#d9b765~plain', '#8a4a2c~metal'


def camp(name, tris=2000, angle=38, ground=True):
    return model('camp', name, angle=angle, ground=ground, max_tris=tris, exact=True)

# ---------------------------------------------------------------- helpers
def log(m, a, b, r, seg=9, bark=BARK, r2=None, n=3, rough=.07, ends=(1, 1)):
    """a round timber from a to b with its own bumps; ends: 0 open, 1 sawn, 2 sharpened"""
    a, b = V(a), V(b)
    d = b - a
    L = d.length
    d /= L
    s = d.orthogonal().normalized()
    u, off = d.cross(s), m.rnd.random() * 50
    R = lambda i, t: mix(r, r2 or r, t) * (1 + rough * 2 * noise.noise((cos(TAU * i / seg) * 1.6 + off, sin(TAU * i / seg) * 1.6, t * L * 1.7)))
    P = lambda i, t, k=1.0, e=0.0: a + d * (L * t + e) + (s * cos(TAU * i / seg) + u * sin(TAU * i / seg)) * R(i % seg, t) * k
    m.raw([P(i, j / n) for j in range(n + 1) for i in range(seg)], [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(n) for i in range(seg)], bark)
    for t, kind, e in ((0, ends[0], -1), (1, ends[1], 1)):
        q = mix(r, r2 or r, t)
        turn = lambda f: f if e > 0 else f[::-1]
        if kind == 1:
            A = [P(i, t, 1, 0) for i in range(seg)] + [P(i, t, .86, e * q * .10) for i in range(seg)]
            m.raw(A, [turn((i, (i + 1) % seg, seg + (i + 1) % seg, seg + i)) for i in range(seg)], RING)
            m.raw(A[seg:], [turn(tuple(range(seg)))], CUT)
        elif kind == 2:
            tip = a + d * (L * t + e * q * 3.4)
            m.raw([P(i, t) for i in range(seg)] + [tip], [turn((i, (i + 1) % seg, seg)) for i in range(seg)], CUT)

def lashing(m, c, axis, r, w=.07, turns=3, mat=ROPE, seg=8):
    """rope wound round a pole at c"""
    d = V(axis).normalized()
    s = d.orthogonal().normalized()
    u = d.cross(s)
    n = seg * turns
    m.tube([V(c) + d * (k / n - .5) * w + (s * cos(TAU * k / seg) + u * sin(TAU * k / seg)) * (r + .006) for k in range(n + 1)], w / turns * .52, mat, 4, soft=False)

def stone(m, x, y, z, r, mat='#7d8088~stone', tris=54, sz=.75, tone=.16):
    m.light = m.rnd.uniform(-tone, tone)
    m.boulder(x, y, z, r * m.rnd.uniform(.9, 1.15), r * m.rnd.uniform(.85, 1.05), r * sz, mat, tris=tris, cuts=9, rough=.10, turn=m.rnd.uniform(0, 3))
    m.light = 0

def wheel_y(m, x, y, z, r, w, tyre='#17191d~plain', hub=STEEL, seg=16):
    """a wheel that rolls along X"""
    m.lathe_y(x, y, z, [(r * .60, -w / 2), (r * .93, -w / 2), (r, -w * .28), (r, w * .28), (r * .93, w / 2), (r * .60, w / 2)], tyre, seg)
    m.lathe_y(x, y, z, [(.001, -w * .34), (r * .22, -w * .40), (r * .56, -w * .26), (r * .62, -w * .46), (r * .62, w * .46), (r * .56, w * .26), (r * .22, w * .40), (.001, w * .34)], hub, seg)

def cloth(m, f, nu, nv, mat, tone=None):
    """a sheet seen from both sides, f(u, v) -> point"""
    p = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    q = lambda i, j: j * (nu + 1) + i
    m.raw(p, [(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)) for j in range(nv) for i in range(nu)], mat, True)

# ---------------------------------------------------------------- the camp
@camp('tent', 4200, 44)
def _(m):
    W, D, H = 1.62, 1.75, 2.15
    m.near = .03
    def roof(s):
        def f(u, v):                                                        # u along the ridge, v from the eaves up
            y = mix(-D, D, u)
            hang = .10 * sin(pi * u) * (.35 + .65 * v) + .045 * abs(sin(u * pi * 3)) * (1 - v)
            x = W * (1 - v) ** .92 + .02
            return (s * (x - .10 * sin(pi * v) * (1 + .3 * sin(u * 9))), y * (1 - .035 * v), H * v - hang * v ** .5 + (.02 if v == 0 else 0))
        return f
    for s in (-1, 1):
        f = roof(s)
        cloth(m, f if s > 0 else (lambda u, v: f(1 - u, v)), 12, 8, 'T~cloth')
        for u in (.0, .333, .667, 1.0):                                     # seams
            m.tube([V(f(u, v / 6)) + V((s * .012, 0, .012)) for v in range(7)], .013, 'T~cloth', 4, soft=False)
        m.tube([V(f(k / 12, 0)) + V((0, 0, .01)) for k in range(13)], .020, ROPE, 4, soft=False)
        for k, u in enumerate((.02, .35, .65, .98)):                         # guy ropes and pegs
            p = V(f(u, .32)) if k in (0, 3) else V(f(u, .0))
            q = V((s * (W + (.75 if k in (0, 3) else .22)), p.y * (1.12 if k in (0, 3) else 1), .02))
            m.tube([p, q], .009, ROPE, 4, soft=False)
            m.box(q.x, q.y, -.10, .035, .035, .24, P4, .008, ry=s * .5)
    m.tube([(0, y / 8 * (D + .10), H + .012 - .06 * sin(pi * (y / 16 + .5))) for y in range(-8, 9)], .026, 'T~cloth', 6, soft=False)
    cloth(m, lambda u, v: (mix(-W, W, u) * (1 - v) ** .92, -D + .03 + .05 * sin(pi * v) * sin(u * pi), H * v), 8, 7, 'T~cloth')            # closed at the back
    for s in (-1, 1):                                                       # front flaps, tied back
        cloth(m, lambda u, v: (s * mix(W * (1 - v) ** .92, W * (1 - v) ** .92 * (.62 - .30 * v), u if s < 0 else 1 - u), D - .05 + .10 * sin(u * pi * 2.4) * (1 - v) + .02, H * v), 6, 6, 'T~cloth')
        m.tube([(s * W * .60, D + .05, .92), (s * W * .47, D + .10, .90), (s * W * .36, D + .04, .94)], .016, ROPE, 5, 2)
        log(m, (0, s * (D + .02), -.25), (0, s * (D + .02), H + .16), .038, 7, P2, .032)
    m.box(0, 0, .004, W * 1.86, D * 1.94, .016, '#4a4438~cloth')
    for x, y, a, c in ((.62, -.35, .08, '#7a3b2c~cloth'), (-.62, -.30, -.10, '#3f5573~cloth')):          # two sleeping bags
        cushion(m, x, y, .02, .74, 1.95, .17, c, .3, .4, 18, rz=a); cushion(m, x + a, y - .74, .15, .50, .32, .10, '#d8d2c4~cloth', .5, .5, 12)
    m.box(0, .45, .02, .32, .24, .22, '#8b5a2b~wood', .02)
    sphere(m, 0, .45, .285, .055, 'G#ffd98a', 8, 5); m.cyl(0, .45, .24, .045, .02, IRON, 8); m.cyl(0, .45, .335, .040, .02, IRON, 8)
    f = roof(1)
    a, b = V(f(.55, .42)), V(f(.55, .56))                                   # a patch
    m.raw([V(f(u, v)) + V((.012, 0, .012)) for u, v in ((.50, .40), (.64, .41), (.63, .56), (.51, .55))], [(0, 1, 2, 3)], '#c9b48a~cloth', True)

@camp('firepit', 1250, 40)
def _(m):
    m.near = .02
    for k in range(10):
        a = TAU * k / 10 + m.rnd.uniform(-.08, .08)
        stone(m, cos(a) * .66, sin(a) * .66, .045, .165, ('#7d8088~stone', '#8b8a86~stone', '#6d7078~stone')[k % 3], 50, .78)
    m.lathe([(.60, 0), (.42, .035), (.18, .060), (.0001, .066)], '#4a4643~soil', 14)
    for k in range(6):                                                      # charred logs leaning together
        a = TAU * k / 6 + .3
        r, q = .050 + .012 * (k % 3), .46 + .05 * (k % 2)
        log(m, (cos(a) * q, sin(a) * q, .06), (cos(a + .25) * .035, sin(a + .25) * .035, .43 + .05 * (k % 2)), r, 7, '#2e241d~bark' if k % 2 else '#4a3424~bark', r * .8, 2)
    log(m, (-.38, -.14, .10), (.36, .16, .12), .065, 8, '#3a2b20~bark', None, 2)

@camp('fire', 760)
def _(m):
    m.clean = True
    C = [('G#fff3bd', 'G#ffc83f', 'G#ff8a1e'), ('G#ffe08a', 'G#ffa52b', 'G#f4601a')]
    flame(m, 0, 0, .02, .205, 1.0, .05, 7, C[0], .4)
    for k in range(5):
        a = TAU * k / 5
        flame(m, cos(a) * .20, sin(a) * .20, 0, .125, .62 + .10 * (k % 2), .10 * cos(a), 6, C[k % 2], k * 1.7)
    for k in range(9):                                                      # embers round the foot
        a = k * 2.4
        m.ball(cos(a) * (.16 + .028 * k), sin(a) * (.16 + .028 * k), .03, .030, 'G#ff6a1c', 0)

@camp('workbench', 3300)
def _(m):
    m.near = .03
    for k, y in enumerate((-.45, -.15, .15, .45)):
        m.light = (.06, -.05, .03, -.08)[k]
        m.box((.02, -.02, .01, 0)[k], y, .82, 2.40, .285, .08, P1, .010)
    m.light = 0
    for x in (-1.02, 1.02):
        for y in (-.46, .46):
            m.box(x, y, -.05, .115, .115, .87, P2, .012)
        m.box(x, 0, .74, .09, .95, .08, P2, .008); m.box(x, 0, .16, .08, .84, .09, P2, .008)
    m.box(0, .46, .70, 1.94, .05, .12, P2, .008); m.box(0, -.46, .70, 1.94, .05, .12, P2, .008)
    for y in (-.28, 0, .28):
        m.box(0, y, .25, 2.10, .24, .035, P4, .006)
    for x in (-.55, .55):                                                   # braces at the back
        beam_ = V((x, -.46, .28))
        m.box(x, -.475, .42, .07, .03, .62, P2, .004, ry=.72 if x < 0 else -.72)
    m.box(-.62, .02, .285, .50, .52, .30, '#7a5230~woodx', .010); m.box(-.62, .285, .40, .16, .012, .05, IRON)       # a drawer box, a paint tin, planks
    turned(m, .02, .12, [(.115, 0), (.120, .012), (.115, .020), (.115, .215), (.121, .222), (.121, .232), (.100, .232)], '#a8b0ba~metal', 14, .286); m.cyl(.02, .12, .508, .098, .004, '#b8382e', 12)
    for k in range(3):
        m.box(.72, -.10 + .02 * k, .287 + k * .045, .62, .20, .042, P3, .005, rz=.05 * k)
    with m.at(-.88, .34, .90):                                              # vise
        m.box(0, 0, 0, .20, .24, .04, IRON, .008); m.box(0, -.02, .04, .13, .10, .13, '#3f6b8a~metal', .012); m.box(0, .10, .055, .13, .05, .115, '#3f6b8a~metal', .010)
        m.box(0, .068, .135, .135, .014, .038, STEEL); m.box(0, .036, .135, .135, .014, .038, STEEL)
        m.cyl(0, .20, .100, .016, .20, STEEL, 8, axis='y'); m.cyl(0, .285, .100, .009, .20, STEEL, 6, axis='x'); m.ball(-.10, .285, .100, .016, STEEL, 1); m.ball(.10, .285, .100, .016, STEEL, 1)
    with m.at(-.22, .08, .90, rz=.35):                                      # a plank half sawn through, the saw still in it
        m.box(0, 0, .0, .86, .17, .045, P3, .005)
    with m.at(-.10, .10, .952, rz=1.95, ry=0):
        m.raw([(-.02, 0, 0), (.44, 0, .015), (.46, 0, .055), (-.02, 0, .13)], [(0, 1, 2, 3)], 'M#c5ccd6', True)
        m.raw([(-.02 + .46 * k / 12 + (.012 if k % 2 else 0), 0, .015 * k / 12 - (.012 if k % 2 else 0)) for k in range(13)] + [(.44, 0, .03), (-.02, 0, .03)], [tuple(range(15))], 'M#aab2be', True)
        m.box(-.085, 0, .0, .13, .028, .13, '#6b3a1e~woodx', .018)
    with m.at(.48, .28, .90, rz=-.5):                                       # hammer
        m.box(0, 0, .012, .30, .030, .024, '#a4713d~woodx', .008); m.box(.16, 0, .004, .046, .125, .042, 'M#6b727e', .008); m.box(.16, .072, .010, .036, .020, .030, STEEL, .006)
    for k, (x, a, c) in enumerate(((.80, .1, '#b8382e'), (.88, .02, '#d9a441'), (.96, -.12, '#3f6b8a'))):         # chisels in a row
        with m.at(x, .30, .90, rz=a):
            m.box(0, .08, .006, .020, .17, .008, STEEL); m.cyl(0, -.06, .016, .015, .12, c, 8, axis='y')
    turned(m, .56, -.30, [(.055, 0), (.055, .10), (.059, .104), (.049, .104), (.049, .070), (.0001, .070)], '#8d949f~metal', 12, .90)
    for k in range(7):
        a = k * 2.4
        m.tube([(.56 + cos(a) * .022, -.30 + sin(a) * .022, .965), (.56 + cos(a) * .045, -.30 + sin(a) * .045, 1.06)], .0045, STEEL, 4, soft=False)
    for k in range(9):                                                      # shavings
        x, y, a = m.rnd.uniform(-.55, .25), m.rnd.uniform(-.35, -.05), m.rnd.uniform(0, 6)
        m.tube([(x + cos(a + q * 1.1) * .022, y + sin(a) * .012 * q, .916 + .016 * sin(q * 1.1)) for q in range(5)], .007, '#e0bd84~plain', 3, soft=False)

@camp('grinder', 2700)
def _(m):
    Y, m.near = '#c98a1c~metal', .03
    for x in (-.52, .52):
        for y in (-.54, .54):
            m.box(x, y, -.05, .085, .085, .45, IRON, .006); m.box(x, y, -.06, .15, .15, .03, IRON, .004)
        m.box(x, 0, .10, .05, 1.06, .05, IRON, .004)
    rect(m, 1.18, 1.22, [(0, .34), (.02, .36), (.02, .98), (0, 1.0)], '#59616d~panel', cap=(True, True))
    rect(m, 1.22, 1.26, [(0, .96), (.03, .97), (.03, 1.05), (0, 1.06)], IRON)
    n = [(-.30, .98), (-.02, 1.52), (.02, 1.52), (.05, 1.56), (.05, 1.60), (-.02, 1.60), (-.05, 1.54), (-.33, 1.00)]             # the hopper: open on top, one can look in
    rect(m, 1.18, 1.26, n, Y, cap=(False, True))
    for side, w in (('front', .63), ('back', .63), ('right', .59), ('left', .59)):
        with on(m, side, 0, w - .012, 0):
            for k in range(3):                                              # ribs
                x = (k - 1) * .36
                m.raw([(x - .012, 1.05, -.24), (x + .012, 1.05, -.24), (x + .012, 1.50, .012), (x - .012, 1.50, .012), (x - .012, 1.05, -.19), (x + .012, 1.05, -.19), (x + .012, 1.50, .036), (x - .012, 1.50, .036)], [(4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6)], Y)
    with on(m, 'front', 0, .632, 0):                                        # stripes, the chute, a sign
        for k in range(9):
            x = -.56 + k * .14
            flat(m, [(x, .865), (x + .07, .865), (x + .115, .955), (x + .045, .955)], .0015, '#f2c230' if k % 2 == 0 else '#17191d')
        rect(m, .52, .26, [(.0, 0), (.0, .05), (-.02, .05), (-.02, -.10)], IRON, 0, .52); pane(m, -.24, .41, .24, .63, .002, BLACK)
        flat(m, [(.33, .55), (.50, .55), (.415, .70)], .0015, '#f2c230'); flat(m, [(.405, .60), (.425, .60), (.430, .66), (.400, .66)], .003, '#17191d'); flat(m, [(.405, .570), (.425, .570), (.425, .588), (.405, .588)], .003, '#17191d')
    m.raw([(-.25, .60, .42), (.25, .60, .42), (.29, .90, .16), (-.29, .90, .16)], [(0, 1, 2, 3)], STEEL, True)
    for s in (-1, 1):
        m.raw([(s * .25, .60, .42), (s * .25, .60, .52), (s * .29, .90, .26), (s * .29, .90, .16)], [(0, 1, 2, 3)], STEEL, True)
    m.box(0, 1.0, -.05, .74, .42, .035, P4, .006)                           # the bin below it
    for a, b, w, d in ((0, .80, .74, .03), (0, 1.20, .74, .03), (-.355, 1.0, .03, .42), (.355, 1.0, .03, .42)):
        m.box(a, b, -.05, w, d, .24, P2, .006)
    with on(m, 'right', 0, .610, 0):                                        # gears and the crank on the right
        turned(m, 0, .66, [(.17, 0), (.17, .035), (.13, .035), (.12, .020), (.05, .020), (.05, .10), (.0001, .10)], IRON, 18)
        for k in range(18):
            a = TAU * k / 18
            m.box(cos(a) * .178, .66 + sin(a) * .178, .004, .024, .022, .028, IRON, rz=a)
        m.tube([(0, .66, .085), (0, .66, .125), (.02, .48, .150)], .018, STEEL, 7, soft=False); m.cyl(.02, .48, .14, .024, .16, '#7a3b1e', 9)
    with on(m, 'left', 0, .610, 0):                                         # a motor on the left
        m.lathe([(.16, 0), (.16, .19), (.12, .22), (.0001, .22)], '#3f6b8a~metal', 14, 0, .62)
        for k in range(10):
            a = TAU * k / 10
            m.box(cos(a) * .165, .62 + sin(a) * .165, .02, .02, .012, .16, '#345a74~metal', rz=a)
        m.tube([(0, .46, .10), (.06, .30, .16), (.10, .06, .05)], .014, BLACK, 5, 3)

@camp('grinder_teeth', 900, ground=False)
def _(m):
    m.cyl(0, 0, 0, .060, 1.06, STEEL, 10, axis='x')
    for k in range(6):
        x, n = -.40 + k * .16, 7
        with m.at(x, 0, 0, rx=k * .5):
            pts = []
            for i in range(n):
                a = TAU * i / n
                pts += [(a, .115), (a + .42, .215), (a + .50, .205), (a + .56, .125)]
            P = lambda s: [(s * .026, cos(a) * r, sin(a) * r) for a, r in pts]
            q = len(pts)
            m.raw(P(-1) + P(1), [tuple(range(q))[::-1], tuple(range(q, 2 * q))] + [(i, (i + 1) % q, q + (i + 1) % q, q + i) for i in range(q)], '#9aa3b0~metal')

@camp('beacon', 3300)
def _(m):
    m.near = .02
    rect(m, 1.10, 1.10, [(.0, -.3), (.0, 2.2)], '#55585f~stone')
    for side in TURN:
        with on(m, side, 0, .55, 0):
            masonry(m, -.60, .60, .26, 2.02, 7, '#8f949c~stone', .07, .014, (.26, .42), .012, tone=.16)
    for z, h, w, c in ((-.3, .56, 1.44, '#6d7179~stone'), (2.02, .16, 1.36, '#7d818a~stone')):
        for a in (-1, 1):
            for b in (-1, 1):
                m.light = m.rnd.uniform(-.1, .1)
                m.box(a * w / 4, b * w / 4, z, w / 2 - .012, w / 2 - .012, h, c, .03)
    m.light = 0
    turned(m, 0, 0, [(.34, 2.17), (.40, 2.20), (.30, 2.26), (.46, 2.34), (.72, 2.50), (.84, 2.62), (.88, 2.64), (.88, 2.69), (.80, 2.69), (.66, 2.53), (.40, 2.42), (.0001, 2.40)], IRON, 20)
    for k in range(8):                                                      # the basket: bars that lean outwards
        a = TAU * k / 8 + .2
        m.tube([(cos(a) * .82, sin(a) * .82, 2.66), (cos(a) * .92, sin(a) * .92, 2.86), (cos(a) * .86, sin(a) * .86, 2.97)], [.024, .020, .008], IRON, 5, 2)
    m.tube([(cos(TAU * k / 20) * .90, sin(TAU * k / 20) * .90, 2.81) for k in range(20)], .018, IRON, 5, soft=False, closed=True)
    for k in range(4):                                                      # a sun carved into each side
        with on(m, list(TURN)[k], 0, .628, 0):
            m.raw([(cos(TAU * i / 16) * .13, 1.18 + sin(TAU * i / 16) * .13, .001) for i in range(16)], [tuple(range(16))], '#d9a441~metal')
            for i in range(8):
                a = TAU * i / 8
                flat(m, [(cos(a - .16) * .16, 1.18 + sin(a - .16) * .16), (cos(a) * .25, 1.18 + sin(a) * .25), (cos(a + .16) * .16, 1.18 + sin(a + .16) * .16)], .001, '#d9a441~metal')

@camp('pallet', 420)
def _(m):
    m.sharp = True
    for y in (-.82, 0, .82):
        m.box(0, y, .035, 2.16, .10, .095, P2)
    m.tone = .10
    for k in range(8):
        m.box(-.98 + k * .28, 0, .130, .20, 1.80, .030, P1, rz=m.rnd.uniform(-.012, .012))
    for x in (-.98, 0, .98):
        m.box(x, 0, 0, .18, 1.80, .034, P2)

# ---------------------------------------------------------------- walls
@camp('log_wall', 1500, 44)
def _(m):
    m.near = .02
    for k in range(7):
        z = -.12 + k * .335
        m.light = m.rnd.uniform(-.12, .10)
        log(m, (-1.56 - .05 * (k % 2), (.015, -.02)[k % 2], z), (1.53 + .06 * (k % 3 == 0), (-.01, .02)[k % 2], z), .172, 9, BARK, None, 5, .06)
    m.light = 0
    for x in (-1.34, 1.34):
        for y in (-.215, .215):
            log(m, (x, y, -.3), (x, y, 2.28 + .06 * (y > 0)), .070, 7, '#6b4d33~bark', .060, 2, ends=(0, 2))
        for z in (.40, 1.42):
            m.tube([(x + a * .10, b * .30, z + .02 * a) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .020, ROPE, 5, soft=False, closed=True)
    for k, x in enumerate((-.7, .1, .9)):                                   # moss
        m.leaf((x, .14, .2 + k * .67), (0, 1, .4), (0, .3, 1), .16, .10, '#5b7f3b~leaf', .1, True)

@camp('stone_wall', 3000, 42)
def _(m):
    m.near = .02
    m.box(0, 0, -.3, 2.90, .44, 2.62, '#4f5157~stone')
    for side in ('front', 'back'):
        with on(m, side, 0, .20, 0):
            masonry(m, -1.5, 1.5, -.30, 2.22, 7, '#858a91~stone' if side == 'front' else '#7f848b~stone', .10, .018, (.36, .62), .022, tone=.18)
    for side in ('left', 'right'):
        with on(m, side, 0, 1.43, 0):
            masonry(m, -.27, .27, -.30, 2.22, 7, '#82878e~stone', .07, .018, (.24, .34), .015, tone=.18)
    x = -1.5
    while x < 1.42:                                                         # coping stones
        w = min(m.rnd.uniform(.30, .52), 1.5 - x)
        m.light = m.rnd.uniform(-.14, .14)
        m.box(x + w / 2, 0, 2.20, w - .02, .62, m.rnd.uniform(.15, .23), '#8b9097~stone', .035)
        x += w
    m.light = 0
    for x, z in ((-1.1, .5), (.3, 1.4), (1.2, .9), (-.4, 2.0)):
        for k in range(4):
            m.leaf((x + k * .06, .305, z + .03 * (k % 2)), (m.rnd.uniform(-.6, .6), .9, .5), (0, .4, 1), .10, .06, '#5b7f3b~leaf', .15, True)

@camp('rail_fence', 1500, 44)
def _(m):
    m.near = .02
    for x, h in ((-.92, 1.12), (0, 1.06), (.92, 1.14)):
        log(m, (x, 0, -.3), (x + .01, .01, h), .068, 8, '#6b4d33~bark', .060, 3)
    for z, y in ((.36, .075), (.66, -.075), (.95, .075)):
        m.light = m.rnd.uniform(-.1, .1)
        log(m, (-1.03, y, z + .02), (1.03, y * .9, z - .025), .046, 7, '#8b6b45~bark', .040, 4, .10)
        for x in (-.92, 0, .92):
            lashing(m, (x, y * .5, z), (1, 0, .4), .070, .05, 2, ROPE, 6)
    m.light = 0

@camp('spikes', 1700, 40)
def _(m):
    m.near = .02
    log(m, (-1.02, 0, .30), (1.02, 0, .30), .092, 9, BARK, None, 4)
    for k in range(7):
        s, x = 1 if k % 2 else -1, -.84 + k * .28
        a = V((x, -s * .40, -.16)); b = V((x + m.rnd.uniform(-.05, .05), s * .50, m.rnd.uniform(.80, .96)))
        log(m, a, b, .052, 7, '#8a6a48~bark', .046, 3, .06, (1, 2))
        lashing(m, (x, 0, .31), (1, .3 * s, 0), .098, .09, 2, ROPE, 7)
    for s in (-1, 1):
        log(m, (s * .98, -.34, -.10), (s * .94, .30, .58), .046, 7, '#6b4d33~bark', None, 2); log(m, (s * .92, .34, -.10), (s * .96, -.30, .58), .046, 7, '#6b4d33~bark', None, 2)

# ---------------------------------------------------------------- food and work
@camp('rack', 1150, 44)
def _(m):
    m.near = .02
    for s in (-1, 1):
        log(m, (s * .74, -.24, -.3), (s * .70, .05, 1.60), .036, 7, '#6b4d33~bark', .030, 3); log(m, (s * .72, .24, -.3), (s * .70, -.05, 1.60), .036, 7, '#6b4d33~bark', .030, 3)
        lashing(m, (s * .70, 0, 1.46), (1, 0, .2), .052, .10, 3, ROPE, 7)
        log(m, (s * .73, -.17, .30), (s * .73, .17, .30), .022, 6, '#8b6b45~bark', None, 1)
    log(m, (-.86, 0, 1.51), (.86, 0, 1.52), .032, 7, '#8b6b45~bark', .027, 4)
    log(m, (-.80, -.13, 1.05), (.80, -.13, 1.04), .020, 6, '#8b6b45~bark', None, 3)
    for k in range(5):
        x = -.42 + k * .25
        m.tube([(x, -.03, 1.51), (x, 0, 1.55), (x, .035, 1.51), (x, .012, 1.44), (x + .012, .0, 1.41), (x, -.012, 1.43)], .0065, IRON, 4, 1)

@camp('meat', 130, ground=False)
def _(m):                                                                   # a strip that hangs from its hook at the origin
    E = [(0, .012), (-.05, .052), (-.16, .070), (-.30, .062), (-.42, .072), (-.52, .050), (-.57, .012)]
    cl = lambda s: [(a * w + .012 * sin(z * 9), s * .016 + .020 * sin(z * 7 + a), z) for z, w in E for a in (-1, 0, 1)]
    q = lambda i, j: j * 3 + i
    F = [(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)) for j in range(6) for i in range(2)]
    m.raw(cl(1), [f for f in F], 'T~cloth'); m.raw(cl(-1), [f[::-1] for f in F], 'T~cloth')
    m.raw([(a * w * .30 + .012 * sin(z * 9), .018 + .020 * sin(z * 7 + a * .3) + .003, z) for z, w in E[1:-1] for a in (-1, 1)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(4)], '#e8c3a8~plain', True)

@camp('pot', 2100)
def _(m):
    m.near = .02
    m.lathe([(.0001, .235), (.20, .240), (.335, .300), (.410, .420), (.425, .540), (.395, .670), (.365, .745), (.372, .770), (.420, .800), (.425, .825), (.400, .838), (.350, .800), (.330, .740), (.340, .60)], '#2a2c31~metal', 26)
    for k in range(3):
        a = TAU * k / 3 + pi / 6
        m.tube([(cos(a) * .30, sin(a) * .30, .36), (cos(a) * .40, sin(a) * .40, .18), (cos(a) * .42, sin(a) * .42, -.06)], [.045, .034, .026], '#2a2c31~metal', 7, 2)
    rect_ = [(cos(TAU * k / 24) * .418, sin(TAU * k / 24) * .418, .60) for k in range(24)]
    m.tube(rect_, .012, '#34373d~metal', 5, soft=False, closed=True)
    for s in (-1, 1):
        m.tube([(s * .385, -.05, .735), (s * .465, -.045, .755), (s * .475, 0, .762), (s * .465, .045, .755), (s * .385, .05, .735)], .014, '#34373d~metal', 5, 2)
    m.tube([(.455, .0, .755), (.44, .20, .93), (.26, .33, 1.03), (0, .37, 1.06), (-.26, .33, 1.03), (-.44, .20, .93), (-.455, .0, .755)], .0125, STEEL, 6, 2)          # the handle, tipped to the front
    for k in range(8):
        a = TAU * k / 8
        stone(m, cos(a) * .40, sin(a) * .40, -.02, .095, '#6d7078~stone', 36, .8)
    for k in range(5):
        a = TAU * k / 5 + .5
        log(m, (cos(a) * .33, sin(a) * .33, .03), (cos(a) * .05, sin(a) * .05, .10), .034, 6, '#3a2b20~bark', None, 1)
    m.tube([(.20, -.10, .70), (.36, -.24, .98), (.42, -.30, 1.12)], [.012, .011, .014], '#a4713d~woody', 6, 2)              # a spoon

@camp('stew', 320)
def _(m):
    m.lathe([(.350, 0), (.20, .010), (.0001, .014)], 'T', 20)
    for k in range(9):
        a, r = k * 2.4, .06 + .028 * k
        m.ball(cos(a) * r, sin(a) * r, .012, .030 - .001 * k, ('#d97b2b', '#e8c872', '#5f8f3a')[k % 3], 0, 1, 1, .5)

@camp('biofuel', 3100)
def _(m):
    G, m.near = '#2f7d45~metal', .02
    m.box(0, 0, .02, 1.40, 1.10, .10, '#3b434f~metal', .012)
    for x in (-.55, .55):
        m.box(x, 0, -.3, .14, 1.04, .33, IRON, .01)
    m.lathe([(.0001, .16), (.24, .17), (.305, .26), (.310, .40), (.310, 1.42), (.300, 1.52), (.22, 1.62), (.10, 1.68), (.10, 1.74), (.13, 1.75), (.13, 1.79), (.0001, 1.80)], G, 22, -.32, 0)
    for z in (.44, .92, 1.40):
        turned(m, -.32, 0, [(.310, z), (.322, z + .006), (.322, z + .044), (.310, z + .05)], '#27693a~metal', 22)
    for k in range(4):
        a = TAU * k / 4 + pi / 4
        m.box(-.32 + cos(a) * .29, sin(a) * .29, .10, .06, .06, .22, IRON, .006, rz=a)
    with m.at(-.32, 0, 0):
        with on(m, 'front', 0, .312, 0):                                    # sight glass and a leaf badge
            m.box(.0, .80, .0, .050, .46, .026, STEEL, .006); pane(m, -.012, .605, .012, .995, .0275, 'G#9be36a')
    m.lathe([(.0001, .12), (.225, .12), (.235, .14), (.235, .94), (.225, .96), (.17, 1.02), (.06, 1.06), (.06, 1.10), (.0001, 1.10)], '#7d8794~metal', 20, .34, -.10)
    m.box(.34, .22, .12, .44, .30, .62, '#59616d~panel', .012)
    with on(m, 'front', -.34, .372, 0):                                     # control panel (x runs to the right as seen from the front, -x of the world)
        rect(m, .36, .30, [(.0, 0), (.0, .014), (-.012, .014), (-.016, .004)], IRON, 0, .56, cap=(False, True))
        turned(m, -.09, .60, [(.056, .004), (.058, .022), (.050, .024), (.048, .014), (.0001, .014)], STEEL, 14); m.raw([(-.09 - .004, .60, .017), (-.09 + .004, .60, .017), (-.09 + .030, .632, .017)], [(0, 1, 2)], '#c5362c')
        for k, c in enumerate(('#c5362c', '#e0b03a', '#3f9b58')):
            turned(m, -.13 + k * .06, .47, [(.016, .004), (.016, .016), (.0001, .020)], c, 8)
        m.tube([(.09, .46, .01), (.09, .50, .045), (.09, .54, .050)], .009, '#c5362c', 6, soft=False)
        for k in range(5):
            batten(m, .30 + .0 - .47 + k * .085, .17, .34, .05, .006, IRON)
    m.tube([(-.32, 0, 1.76), (-.32, 0, 1.88), (-.20, -.02, 1.92), (.20, -.08, 1.90), (.34, -.10, 1.80), (.34, -.10, 1.08)], .038, '#b87440~metal', 9, 3)                 # the copper pipe
    m.tube([(-.05, .20, .34), (.06, .32, .34), (.13, .30, .36)], .030, '#b87440~metal', 8, 2)
    for x, y, z in ((-.32, 0, 1.83), (.34, -.10, 1.24)):
        turned(m, x, y, [(.040, 0), (.054, .004), (.054, .036), (.040, .040)], STEEL, 10, z)
    with m.at(.34, .04, 1.40, rx=-pi / 2):                                  # a valve wheel
        m.cyl(0, 0, -.12, .014, .13, STEEL, 6)
        m.tube([(cos(TAU * k / 14) * .075, sin(TAU * k / 14) * .075, 0) for k in range(14)], .011, '#c5362c', 5, soft=False, closed=True)
        for k in range(3):
            a = TAU * k / 6
            m.tube([(cos(a) * .075, sin(a) * .075, 0), (-cos(a) * .075, -sin(a) * .075, 0)], .007, '#c5362c', 4, soft=False)
    for k in range(2):                                                      # a jerrycan's worth of drips below the tap
        m.cyl(-.32, .36 + k * .05, .30, .018, .10, BRASS, 7, axis='y') if k == 0 else m.cyl(-.32, .42, .24, .016, .08, BRASS, 7)
    turned(m, -.32, .43, [(.10, 0), (.115, .02), (.115, .012), (.115, .17), (.108, .17), (.104, .03), (.0001, .03)], '#8d949f~metal', 14, .12)

@camp('compost', 1500)
def _(m):
    m.near = .02
    for x in (-.54, .54):
        for y in (-.54, .54):
            m.box(x, y, -.3, .09, .09, 1.24, P4, .008)
    m.tone = .10
    for k in range(5):
        z = .02 + k * .178
        for s in (-1, 1):
            m.box(0, s * .565, z, 1.20, .030, .130, P1, .004, ry=m.rnd.uniform(-.008, .008)); m.box(s * .565, 0, z, .030, 1.14, .130, P1, .004)

@camp('heap', 320, 60)
def _(m):                                                                   # soil with leaves and peel, on one square metre, half a metre high
    f = lambda u, v: (mix(-.5, .5, u), mix(-.5, .5, v), .40 + .10 * noise.noise((u * 4, v * 4, 1)) * 2 * min(1, 6 * min(u, 1 - u, v, 1 - v)) - .34 * (max(abs(u - .5), abs(v - .5)) * 2) ** 6)
    m.grid(f, 9, 9, '#4a3423~soil', closed=False)
    for k in range(16):
        x, y = m.rnd.uniform(-.38, .38), m.rnd.uniform(-.38, .38)
        m.leaf((x, y, f(x + .5, y + .5)[2] + .02), (m.rnd.uniform(-.5, .5), m.rnd.uniform(-.5, .5), 1), (m.rnd.uniform(-1, 1), m.rnd.uniform(-1, 1), .2), .11, .05, ('#8a9a3a~leaf', '#b07a2c~leaf', '#d9862b~leaf', '#6b7f35~leaf')[k % 4], .2, True)

@camp('derrick', 2750)
def _(m):
    m.near = .02
    A = lambda s, t, z: V((s * mix(.82, .26, z / 4.1), t * mix(.82, .26, z / 4.1), z))
    for s in (-1, 1):
        for t in (-1, 1):
            m.tube([A(s, t, -.3), A(s, t, 4.1)], [.052, .040], RUST, 6, soft=False); m.box(s * .84, t * .84, -.08, .24, .24, .10, '#8b8f96~stone', .012)
    Z = [.16, 1.0, 1.78, 2.50, 3.15, 3.70]
    for j, z in enumerate(Z):
        for (a, b), (c, d) in zip(((-1, -1), (1, -1), (1, 1), (-1, 1)), ((1, -1), (1, 1), (-1, 1), (-1, -1))):
            m.tube([A(a, b, z), A(c, d, z)], .022, RUST, 5, soft=False)
            if j < 5:
                m.tube([A(a, b, z), A(c, d, Z[j + 1])], .015, IRON, 4, soft=False); m.tube([A(c, d, z), A(a, b, Z[j + 1])], .015, IRON, 4, soft=False)
    for k in range(5):
        m.box(-.60 + k * .30, 0, .12, .28, 1.50, .045, P2, .005) if k != 2 else None
    m.box(0, 0, 4.08, .66, .66, .07, IRON, .01)
    for s in (-1, 1):
        m.lathe_y(0, s * .10, 4.24, [(.03, -.03), (.14, -.03), (.11, 0), (.14, .03), (.03, .03)], '#d9a441~metal', 16); m.box(0, s * .19, 4.12, .10, .025, .20, IRON)
    m.lathe([(.26, -.05), (.26, .20), (.20, .26), (.17, .26), (.17, .60), (.22, .62), (.22, .68), (.12, .70), (.12, .40)], '#59616d~metal', 16)
    for k in range(8):
        a = TAU * k / 8
        m.cyl(cos(a) * .195, sin(a) * .195, .68, .018, .03, STEEL, 6)
    m.tube([(.17, 0, .42), (.50, 0, .42), (.60, .0, .34), (.92, .30, .20), (1.06, .42, .06)], .045, '#3f6b8a~metal', 8, 2)
    m.tube([(-.52, -.50, .17), (-.52, -.50, .50)], .02, IRON, 5, soft=False); m.box(-.52, -.46, .46, .30, .22, .30, '#d9a441~metal', .02)
    with on(m, 'front', .52, -.35, 0):
        turned(m, 0, .63, [(.055, 0), (.055, .014), (.045, .016), (.0001, .010)], '#e8eaee', 12)

@camp('drill_rod', 800, ground=False)
def _(m):                                                                   # the block on its ropes and the rod below; y 0 = its lowest point
    m.cyl(0, 0, 0, .050, 1.50, STEEL, 10)
    for z in (.10, .72, 1.34):
        turned(m, 0, 0, [(.050, 0), (.074, .012), (.074, .10), (.050, .112)], IRON, 10, z)
    m.box(0, 0, 1.44, .30, .24, .34, '#e0a92a~metal', .05, 2)
    for s in (-1, 1):
        m.lathe_y(0, s * .125, 1.61, [(.001, -.014), (.115, -.014), (.115, .014), (.001, .014)], IRON, 14)
        m.tube([(s * .10, 0, 1.72), (s * .10, 0, 2.6)], .011, DARK, 4, soft=False)
    for k in range(4):
        x = -.12 + k * .08
        flat_ = [(x - .02, .1215, 1.50), (x + .02, .1215, 1.50), (x + .05, .1215, 1.60), (x + .01, .1215, 1.60)]
        m.raw(flat_, [(3, 2, 1, 0)], '#17191d', True)

@camp('hive', 1000)
def _(m):
    Y, W = '#e3b23c~paint', '#f0e6cf~paint'
    m.near = .02
    for x in (-.27, .27):
        for y in (-.27, .27):
            m.box(x, y, -.3, .07, .07, .56, P4, .008)
    m.box(0, .04, .25, .74, .84, .05, P2, .008)
    for k, (z, h, c) in enumerate(((.30, .26, Y), (.565, .26, W), (.83, .17, Y))):
        rect(m, .64, .66, [(0, z), (.012, z + .006), (.012, z + h - .012), (0, z + h - .004)], c, cap=(True, True))
        for side, w in (('left', .334), ('right', .334), ('front', .344)):
            if side == 'front' and k == 0:
                continue
            with on(m, side, 0, w, 0):
                rect(m, .15, .035, [(0, 0), (-.004, -.012)], c, 0, z + h * .68, cap=(False, True))
    with on(m, 'front', 0, .3455, 0):
        pane(m, -.20, .305, .20, .330, .001, BLACK)
    m.prism([(-.41, 1.0), (.41, 1.0), (.41, 1.045), (0, 1.13), (-.41, 1.045)], .84, '#9aa3b0~metal', 0, 0, 0)
    stone(m, .08, -.05, 1.10, .10, '#7d8088~stone', 40, .55)

@camp('sprinkler', 600)
def _(m):
    m.cyl(0, 0, -.3, .030, 1.08, '#7d8794~metal', 9)
    for z in (.02, .40, .70):
        turned(m, 0, 0, [(.030, 0), (.046, .006), (.046, .046), (.030, .052)], BRASS, 9, z)
    m.lathe([(.16, 0), (.17, .012), (.10, .035), (.03, .05)], IRON, 12)
    m.tube([(0, .02, .16), (0, .16, .16), (.02, .30, .05), (.10, .42, .02)], .018, '#2f6b45', 6, 2)
    m.tube([(.03, 0, .52), (.085, 0, .52), (.085, 0, .57)], .010, '#c5362c', 5, soft=False); m.box(.085, 0, .565, .022, .09, .014, '#c5362c', .004)

@camp('sprinkler_arm', 400, ground=False)
def _(m):
    turned(m, 0, 0, [(.035, -.045), (.050, -.035), (.050, .030), (.030, .050), (.0001, .055)], BRASS, 10)
    for s in (-1, 1):
        m.tube([(s * .03, 0, 0), (s * .26, 0, .005), (s * .31, s * .03, .03), (s * .33, s * .07, .05)], [.016, .014, .014, .018], STEEL, 7, 2)
        m.lathe_y(s * .333, s * .078, .052, [(.012, -.012), (.024, .012), (.0001, .012)], BRASS, 7) if s > 0 else m.lathe_y(s * .333, s * .078, .052, [(.0001, -.012), (.024, -.012), (.012, .012)], BRASS, 7)

# ---------------------------------------------------------------- defence
@camp('turret', 1700)
def _(m):
    m.near = .02
    for k in range(3):                                                      # three legs, cross pieces, an iron head
        a = TAU * k / 3 + pi / 2
        log(m, (cos(a) * .46, sin(a) * .46, -.3), (cos(a) * .10, sin(a) * .10, .78), .058, 8, '#6b4d33~bark', .050, 3)
        b = a + TAU / 3
        log(m, (cos(a) * .36, sin(a) * .36, .06), (cos(b) * .36, sin(b) * .36, .06), .032, 6, '#8b6b45~bark', None, 2)
        lashing(m, (cos(a) * .36, sin(a) * .36, .06), (0, 0, 1), .070, .08, 2, ROPE, 7)
    turned(m, 0, 0, [(.17, .70), (.19, .72), (.19, .80), (.13, .83), (.10, .84), (.10, .90), (.15, .91), (.15, .95), (.0001, .95)], IRON, 14)
    m.box(0, 0, .30, .30, .30, .20, P1, .010); rect(m, .30, .30, [(0, .36), (.010, .364), (.010, .396), (0, .40)], IRON)   # a box of bolts
    for k in range(7):
        x, y = -.09 + (k % 4) * .06, -.05 + (k // 4) * .09
        m.cyl(x, y, .46, .008, .16, '#c79a62~woodz', 5)
        for q in (0, 1):
            a = pi / 2 * q
            m.raw([(x + cos(a) * .022, y + sin(a) * .022, .565), (x - cos(a) * .022, y - sin(a) * .022, .565), (x - cos(a) * .022, y - sin(a) * .022, .615), (x + cos(a) * .022, y + sin(a) * .022, .615)], [(0, 1, 2, 3)], '#c5362c', True)

@camp('turret_bow', 1700, ground=False)
def _(m):                                                                   # points along +Y, its pin at the origin
    m.sharp = False
    m.box(0, 0, -.10, .11, .11, .07, IRON, .01)
    m.side(rounded([(-.46, .02), (-.40, -.04), (.40, -.04), (.47, .0), (.47, .055), (-.10, .055), (-.44, .075)], 1, .2), .095, '#7a5230~woody', 0)
    m.box(0, .10, .052, .032, .72, .006, STEEL)
    n = 9
    L = [(mix(-1, 1, k / (2 * n)) * .56, .36 - .20 * abs(mix(-1, 1, k / (2 * n))) ** 2.2, .040) for k in range(2 * n + 1)]
    m.tube(L, [.011 + .018 * (1 - abs(k - n) / n) for k in range(2 * n + 1)], '#8d949f~metal', 7, soft=False)
    m.box(0, .355, -.03, .15, .06, .13, IRON, .01)
    for s in (-1, 1):
        m.tube([(s * .56, .16, .040), (0, -.16, .062)], .0055, '#e9e2cf~cloth', 4, soft=False); m.ball(s * .56, .16, .040, .016, IRON, 1)
        m.tube([(s * .05, -.30, .0), (s * .115, -.30, .0), (s * .150, -.24, -.02)], .011, STEEL, 6, soft=False); m.cyl(s * .155, -.235, -.055, .015, .07, '#5a3a20~woodz', 7)
        lashing(m, (s * .045, .36, .04), (1, 0, 0), .040, .05, 3, ROPE, 7)
    m.cyl(0, .15, .070, .0095, .66, '#c79a62~woody', 6, axis='y')           # the bolt
    m.raw([(0, .58, .070), (.022, .49, .070), (0, .51, .080), (-.022, .49, .070), (0, .51, .060)], [(0, 2, 1), (0, 3, 2), (0, 1, 4), (0, 4, 3), (1, 2, 3, 4)], STEEL)
    for q in range(3):
        a = pi / 2 + TAU * q / 3
        m.raw([(0, -.17, .070), (cos(a) * .035, -.17, .070 + sin(a) * .035), (cos(a) * .035, -.10, .070 + sin(a) * .035), (0, -.06, .070)], [(0, 1, 2, 3)], '#c5362c', True)
    m.box(0, -.20, .060, .05, .07, .035, IRON, .006); m.tube([(0, -.22, -.04), (0, -.25, -.10), (0, -.20, -.14)], .008, IRON, 5, 2)
    m.tube([(-.0, -.40, -.04), (0, -.48, -.13), (0, -.50, -.20)], [.026, .024, .020], '#5a3a20~woodz', 7, 2)

@camp('bear_trap', 960)
def _(m):
    m.box(0, 0, 0, .10, .80, .018, IRON, .004); m.box(0, 0, 0, .62, .08, .016, IRON, .004)
    turned(m, 0, 0, [(.10, .02), (.115, .026), (.115, .036), (.0001, .042)], '#8a4a2c~metal', 14)
    for s in (-1, 1):
        for k in range(2):                                                  # leaf springs
            m.tube([(0, s * .36, .03 + k * .012), (0, s * .47, .055 + k * .03), (0, s * .56, .04 + k * .012)], .018, STEEL, 5, 2)
        m.box(0, s * .36, .012, .16, .05, .06, IRON, .006)
    P = [(.10, -.56, .03), (.22, -.62, .015), (.34, -.60, .012), (.45, -.68, .012), (.56, -.66, .012)]
    for a, b in zip(P, P[1:]):
        c = (V(a) + V(b)) / 2
        m.torus(c.x, c.y, c.z + .004, .045, .011, IRON, 9, 4)

@camp('trap_jaw', 620, ground=False)
def _(m):                                                                   # half a ring that stands up from its hinge on the Y axis, teeth inwards (-X)
    n, R = 14, .335
    A = [pi * k / n for k in range(n + 1)]
    m.tube([(0, -cos(a) * R, sin(a) * R * 1.02) for a in A], .016, '#6d7480~metal', 6, soft=False)
    for k in range(1, 13):
        a = pi * k / 13
        c = V((0, -cos(a) * R, sin(a) * R * 1.02))
        t, o = V((0, sin(a), cos(a) * 1.02)).normalized(), V((0, -cos(a), sin(a)))
        m.raw([c + t * .024 + V((-.004, 0, 0)), c - t * .024 + V((-.004, 0, 0)), c + V((-.078, 0, 0)) + o * .004, c + o * .014 + V((-.004, 0, 0)), c - o * .014 + V((-.004, 0, 0))], [(0, 3, 2), (3, 1, 2), (1, 4, 2), (4, 0, 2)], '#b9c0ca~metal')

@camp('scarecrow', 2700, 46)
def _(m):
    S, m.near = '#3a5f94~cloth', .02
    log(m, (0, -.03, -.3), (0, -.03, 1.72), .040, 8, '#6b4d33~bark', .034, 4)
    log(m, (-.76, -.03, 1.50), (.76, -.03, 1.52), .028, 7, '#6b4d33~bark', None, 3)
    n = 16
    prof = [(.20, .16, .74), (.235, .165, .86), (.215, .150, 1.05), (.225, .150, 1.28), (.250, .135, 1.44), (.17, .10, 1.56), (.075, .070, 1.62)]
    m.grid(lambda u, v: (lambda a, r: (cos(a) * r[0] * (1 + .05 * sin(a * 6 + v * 4)), sin(a) * r[1] * (1 + .06 * sin(a * 5)) - .01, r[2] + (.03 * sin(a * 7) if v == 0 else 0)))(TAU * u, prof[round(v * 6)]), n, 6, S)
    for s in (-1, 1):                                                       # sleeves, straw at the cuffs
        P = [(s * .14, -.02, 1.50), (s * .34, -.02, 1.50), (s * .54, -.01, 1.48), (s * .63, 0, 1.47)]
        m.tube(P, [.105, .092, .080, .088], S, 9, 2)
        for k in range(12):
            a = TAU * k / 12
            m.tube([(s * .60, cos(a) * .05, 1.47 + sin(a) * .05), (s * (.72 + .05 * (k % 3)), cos(a) * .10, 1.46 + sin(a) * .10 - .03)], [.009, .004], STRAW, 3, soft=False)
    for k in range(20):                                                     # straw below the shirt
        a = TAU * k / 20
        m.tube([(cos(a) * .15, sin(a) * .11, .80), (cos(a) * .21, sin(a) * .16, .58 + .05 * (k % 3))], [.010, .004], STRAW, 3, soft=False)
    m.tube([(cos(TAU * k / 12) * .232, sin(TAU * k / 12) * .165 - .01, .95 + .012 * sin(k)) for k in range(12)], .016, ROPE, 5, soft=False, closed=True)
    k0 = m.surface()
    for z in (1.12, 1.25, 1.38):
        m.decal(k0, (0, .5, z), (-1, 0, 0), (0, 0, 1), [(cos(TAU * q / 8) * .016, sin(TAU * q / 8) * .016) for q in range(8)], '#e8dcc0', .006)
    m.decal(k0, (-.11, .5, 1.06), (-1, 0, 0), (0, 0, 1), [(-.055, -.05), (.05, -.055), (.055, .05), (-.05, .055)], '#b8382e~cloth', .006, .03)
    O = '#dd7a22~plain'                                                     # the pumpkin
    f = lambda u, v: (lambda a, b: (cos(a) * sin(b) * .215 * (1 + .075 * abs(cos(a * 4)) - .03), sin(a) * sin(b) * .205 * (1 + .075 * abs(cos(a * 4)) - .03) - .01, 1.80 - cos(b) * .175 + .02 * sin(b) ** 8))(TAU * u, pi * v)
    m.grid(f, 32, 11, O)
    m.tube([(0, -.01, 1.95), (.01, 0, 2.0), (.04, .02, 2.04)], [.035, .026, .022], '#5f7a34~bark', 6, 2)
    k1 = m.surface()
    E = [(-.045, -.035), (.045, -.035), (.0, .05)]
    for s in (-1, 1):
        m.decal(k1, (s * .080, .5, 1.845), (-1, 0, 0), (0, 0, 1), [(s * a, b) for a, b in (E if s > 0 else E[::-1])], 'G#ffb52e', .004, .03)
    m.decal(k1, (0, .5, 1.795), (-1, 0, 0), (0, 0, 1), [(-.018, -.012), (.018, -.012), (0, .024)], 'G#ffb52e', .004, .03)
    M = [(-.125, .020), (-.085, -.010), (-.070, .010), (-.040, -.028), (0, -.034), (.012, -.012), (.034, -.030), (.085, -.010), (.125, .020), (.070, -.045), (.050, -.062), (.028, -.050), (.006, -.070), (-.055, -.062), (-.090, -.035)]
    m.decal(k1, (0, .5, 1.735), (-1, 0, 0), (0, 0, 1), [M[i] for i in (0, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1)], 'G#ffb52e', .004, .03)
    H = '#b98a45~cloth'
    with m.at(0, -.02, 1.955, rx=-.10, ry=.08):                             # a straw hat with a dented crown
        m.lathe([(.16, -.002), (.36, -.012), (.375, .004), (.36, .012), (.185, .020), (.170, .10), (.150, .165), (.09, .185), (.0001, .150)], H, 22)
        turned(m, 0, 0, [(.186, .024), (.190, .030), (.183, .066), (.176, .070)], '#7a2f26~cloth', 22)

# ---------------------------------------------------------------- tables, beds, comforts
def trestle(m, top, planks=5, T=P1):
    for k in range(planks):
        w = 1.0 / planks
        m.light = m.rnd.uniform(-.09, .08)
        m.box(m.rnd.uniform(-.012, .012), -.5 + (k + .5) * w, top - .065, 1.60, w - .010, .065, T, .009)
    m.light = 0
    for s in (-1, 1):
        for t in (-1, 1):
            m.box(s * .60, t * .17, -.02, .085, .085, top - .05, P2, .008, rx=t * .42)
        m.box(s * .60, 0, top - .145, .085, .90, .082, P2, .008); m.box(s * .60, 0, .20, .06, .66, .07, P2, .006)
    m.box(0, 0, .215, 1.20, .06, .075, P2, .008)

@camp('camp_table', 1500)
def _(m):
    m.near = .02
    trestle(m, .80)
    turned(m, .45, .18, [(.034, 0), (.040, .006), (.042, .085), (.036, .085), (.034, .012), (.0001, .012)], '#c5362c~paint', 12, .80); m.tube([(.488, .18, .815), (.525, .18, .83), (.523, .18, .865), (.487, .18, .872)], .006, '#c5362c~paint', 5, 2)
    turned(m, -.30, -.08, [(.075, 0), (.115, .010), (.120, .018), (.075, .010), (.0001, .008)], '#d8dce2~paint', 16, .80)
    m.box(-.30, -.10, .812, .10, .06, .035, '#b87a3d~plain', .015)

@camp('map_table', 2300)
def _(m):
    m.near = .02
    trestle(m, .93)
    f = lambda u, v: ((u - .5) * 1.30, (v - .5) * .78, .934 + .006 + (.05 * max(0, (u - .90) / .10) ** 1.6 if v > .4 else 0) + .035 * max(0, (.08 - u) / .08) ** 1.6)
    m.grid(f, 14, 6, '#e5d6ae~plain', closed=False)
    k = m.surface()
    mark = lambda pts, c, z=.002: m.raw([(x, y, .9405 + z) for x, y in pts], [tuple(range(len(pts)))], c)
    mark([(cos(TAU * q / 14) * (.15 + .03 * sin(q * 2.1)) - .26, sin(TAU * q / 14) * (.10 + .02 * cos(q * 1.7)) + .10) for q in range(14)], '#6fa3b8')               # a lake, woods, a path, a cross
    for x, y, s in ((.10, .18, 1), (.17, .13, .8), (.05, .11, .9), (.28, -.16, 1), (.22, -.20, .8), (-.42, -.18, 1), (-.36, -.22, .8)):
        mark([(x - .030 * s, y - .02 * s), (x + .030 * s, y - .02 * s), (x, y + .045 * s)], '#5f7f4a')
    P = [(-.50, .24), (-.40, .02), (-.18, -.10), (.02, -.04), (.20, .02), (.38, .16)]
    for a, b in zip(P, P[1:]):
        for t in (.1, .45, .8):
            c = V((mix(a[0], b[0], t), mix(a[1], b[1], t))); d = (V(b) - V(a)).normalized() * .022; n = V((-d.y, d.x)) * .28
            mark([c - d - n, c + d - n, c + d + n, c - d + n], '#8a3a2c')
    for a in (.785, -.785):
        d, n = V((cos(a), sin(a))) * .035, V((-sin(a), cos(a))) * .007
        c = V((.42, .19)); mark([c - d - n, c + d - n, c + d + n, c - d + n], '#c5362c', .003)
    for x, y, c in ((-.18, -.10, '#c5362c'), (.20, .02, '#3f6b8a'), (-.26, .10, '#e0b03a')):         # pins
        m.cyl(x, y, .935, .0035, .045, STEEL, 5); m.ball(x, y, .985, .014, c, 1)
    turned(m, .52, -.20, [(.055, 0), (.058, .006), (.058, .018), (.050, .020), (.047, .014), (.0001, .014)], BRASS, 16, .94)
    m.raw([(.52, -.165, .956), (.529, -.20, .956), (.511, -.20, .956)], [(2, 1, 0)], '#c5362c', True); m.raw([(.52, -.235, .956), (.529, -.20, .956), (.511, -.20, .956)], [(0, 1, 2)], '#e8eaee', True)
    with m.at(-.60, -.28, .945, rz=.7):
        m.cyl(0, 0, .010, .0085, .20, '#e0a92a~plain', 6, axis='x'); m.cyl(.106, 0, .010, .005, .016, '#2b2f38', 6, axis='x')
    turned(m, -.66, .34, [(.034, 0), (.040, .006), (.042, .085), (.036, .085), (.034, .060), (.0001, .060)], '#3f6b8a~paint', 12, .93)
    m.cyl(.62, .36, .965, .032, .34, '#d9c79a~plain', 9, axis='x'); m.cyl(.46, .44, .960, .026, .30, '#cdb98a~plain', 9, axis='x')          # rolled maps

@camp('bedroll', 1500, 50)
def _(m):
    m.box(0, 0, 0, .90, 2.0, .022, '#6b5a3c~cloth', .008)
    def quilt(u, v):
        r, a = (.17 - .05 * v ** 4) * (1 - .9 * max(0, (v - .93) / .07) ** 2), pi * (1 - u)
        c = cos(a)
        return (math.copysign(abs(c) ** .65, c) * mix(.40, .33, v), mix(-.62, .95, v), .022 + sin(a) * r * (1 + .10 * sin(v * 40)))
    m.grid(quilt, 14, 20, 'T~cloth', closed=False)
    m.grid(lambda u, v: ((.5 - u) * .80, mix(-.64, -.36, v), .045 + .150 * sin(pi * min(1, max(0, u))) ** .5 + .012), 10, 3, 'U~cloth', closed=False)
    m.tube([V(quilt(.62, v / 40)) + V((0, 0, .004)) for v in range(8, 36)], .007, BRASS, 4, soft=False)
    cushion(m, 0, -.80, .022, .62, .34, .13, '#e7e2d6~cloth', .55, .45, 18, '#c9c2b0~cloth', .10, .22)

@camp('rug', 520)
def _(m):
    m.box(0, 0, 0, 1.90, 1.40, .014, '#8f2a25~cloth')
    z = .0145
    R = lambda w, d, t, c, q: rect(m, w, d, [(0, q), (-t, q)], c)
    R(1.80, 1.30, .05, '#d9ab4a~cloth', z); R(1.62, 1.12, .035, '#2c3f63~cloth', z); R(1.46, .96, .02, '#d9ab4a~cloth', z)
    for k in range(3):
        x = (k - 1) * .46
        for r, c, q in ((.21, '#2c3f63~cloth', .0), (.155, '#d9ab4a~cloth', .0006), (.105, '#8f2a25~cloth', .0012), (.05, '#e9dcc0~cloth', .0018)):
            m.raw([(x + r * 1.05, 0, z + q), (x, r * 1.75, z + q), (x - r * 1.05, 0, z + q), (x, -r * 1.75, z + q)], [(0, 1, 2, 3)], c)
    for s in (-1, 1):
        for k in range(12):                                                 # stepped triangles along the edge, a fringe
            x = -.72 + k * .131
            m.raw([(x - .042, s * .445, z), (x + .042, s * .445, z), (x, s * .385, z)], [(0, 1, 2) if s < 0 else (2, 1, 0)], '#e9dcc0~cloth')
        for k in range(22):
            y = -.67 + k * .0638
            m.raw([(s * .95, y - .012, .010), (s * .95, y + .012, .010), (s * (1.02 + .012 * (k % 3)), y + .010, .003), (s * (1.02 + .012 * (k % 3)), y - .010, .003)], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], '#e9dcc0~cloth', True)

@camp('flowerbox', 1700, 50)
def _(m):
    m.near = .02
    for k, z in enumerate((-.02, .12, .26)):
        m.light = (.05, -.05, .02)[k]
        for s in (-1, 1):
            m.box(0, s * .235, z, 1.20, .030, .130, P1, .006); m.box(s * .585, 0, z, .030, .44, .130, P1, .006)
    m.light = 0
    for x in (-.60, .60):
        for y in (-.25, .25):
            m.box(x * .985, y, -.3, .055, .045, .72, P4, .006)
    m.grid(lambda u, v: ((u - .5) * 1.13, (v - .5) * .43, .345 + .022 * noise.noise((u * 9, v * 5, 1))), 10, 4, '#4a3423~soil', closed=False)
    C = ['#ee6fa8', '#f2c230', '#9a7fe0', '#ea5c5c', '#f59340', '#f4f0f7', '#ee6fa8']
    for k in range(9):
        x, y, h, c = -.48 + k * .12, (.07, -.08, .02)[k % 3], .34 + .06 * ((k * 5) % 3), C[(k * 3) % 7]
        q = V((x + m.rnd.uniform(-.03, .03), y + .03, .34 + h))
        m.tube([(x, y, .34), (x + .01, y, .34 + h * .5), q], .008, '#4d8a3a~leaf', 4, 2)
        for j in range(3):
            a = j * 2.2 + k
            m.leaf((x, y, .36 + j * .07), (cos(a), sin(a), .9), (0, 0, 1), .12, .034, '#4d8a3a~leaf', .2, True)
        d = V((.12 * sin(k * 2.0), .55, 1)).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a)
        for j in range(7):
            t = TAU * j / 7
            o = a * cos(t) + b * sin(t)
            s = a * -sin(t) + b * cos(t)
            m.raw([q, q + o * .035 + s * .020 + d * .006, q + o * .068 + d * .014, q + o * .035 - s * .020 + d * .006], [(0, 3, 2, 1)], c + '~plain', True)
        m.ball(*(q + d * .010), .018, '#7a4a1c' if c != '#f2c230' else '#b3541e', 0, 1, 1, .7)

@camp('solar_lamp', 900)
def _(m):
    m.near = .02
    m.cyl(0, 0, -.3, .042, 2.46, '#8d949f~metal', 10, .034); turned(m, 0, 0, [(.11, 0), (.12, .010), (.06, .03), (.042, .04)], IRON, 12)
    m.box(0, -.065, .55, .20, .13, .30, '#59616d~metal', .014); m.box(0, -.132, .66, .10, .006, .08, '#e0b03a')
    with m.at(0, 0, 2.20, rx=-.5):
        m.box(0, 0, -.02, .74, .54, .026, '#aeb5c0~metal', .006)
        for i in range(4):
            for j in range(3):
                m.box(-.27 + i * .18, -.17 + j * .17, .006, .168, .158, .003, 'S#17306b')
    m.tube([(0, 0, 1.92), (0, .16, 1.98), (0, .26, 1.95)], .018, '#8d949f~metal', 7, 3)
    turned(m, 0, .27, [(.028, .115), (.055, .10), (.130, .030), (.135, .015), (.128, .012)], '#3f4753~metal', 16, 1.84); turned(m, 0, .27, [(.110, .022), (.095, -.030), (.050, -.062), (.0001, -.070)], 'GT', 14, 1.84)

@camp('marker', 96, 60)
def _(m):
    m.boulder(0, 0, .10, .13, .12, .17, '#6d7078~stone', tris=60, cuts=9, rough=.10)
    for k in range(3):
        a = TAU * k / 3 + .4
        with m.at(cos(a) * .124, sin(a) * .118, .13, rz=a):
            m.raw([(0, -.018, 0), (0, .018, 0), (-.012, .012, .075), (-.012, -.012, .075)], [(0, 1, 2, 3)], 'GT')

@camp('planting_bed', 700)
def _(m):
    m.near = .02
    for s in (-1, 1):
        log(m, (-1.0, s * .92, .06), (1.0, s * .92, .06), .085, 8, BARK, None, 3); log(m, (s * .92, -.86, .06), (s * .92, .86, .06), .080, 8, BARK, None, 3)
    m.grid(lambda u, v: ((u - .5) * 1.76, (v - .5) * 1.76, .115 + .05 * sin(v * TAU * 4 - 1.5) + .02 * noise.noise((u * 8, v * 8, 2))), 8, 16, '#4a3423~soil', closed=False)

@camp('crop', 260, 60)
def _(m):                                                                   # leaves half a metre high; what it bears peeps out of the soil in T
    for k in range(9):
        a = TAU * k / 9
        r, h = .10 + .10 * (k % 2), .50 - .12 * (k % 3)
        m.raw([(0, 0, 0), (cos(a - .30) * r * .55, sin(a - .30) * r * .55, h * .55), (cos(a) * r * 1.35, sin(a) * r * 1.35, h), (cos(a + .30) * r * .55, sin(a + .30) * r * .55, h * .55)], [(0, 1, 2, 3)], '#5f9a3a~leaf' if k % 2 else '#74ad45~leaf', True)
    m.lathe([(.0001, -.10), (.045, -.02), (.055, .025), (.035, .045), (.0001, .042)], 'T', 9)

# ---------------------------------------------------------------- places in the woods
@camp('caravan', 4600)
def _(m):
    m.near = .03
    S = rounded([(-3.95, .55), (3.55, .55), (4.0, .95), (4.0, 2.35), (3.45, 2.95), (-3.45, 2.95), (-4.0, 2.45), (-4.0, .75)], 2, .22)
    n = len(S)
    B, W = 1.36, .10                                                        # body: the outline, rounded over towards both sides
    R = [(B - W, 1.0, 0), (B - .02, .988, 0), (B, .965, 0)]
    mid = V((0, 1.75))
    ring = lambda y, k: [((p[0]) * (1 - (1 - k) * .30), y, mid.y + (p[1] - mid.y) * k) for p in S]
    L = [ring(-R[2][0], .955), ring(-R[1][0], .985), ring(-R[0][0], 1), ring(R[0][0], 1), ring(R[1][0], .985), ring(R[2][0], .955)]
    lower = lambda i: 'U~metal' if (S[i][1] + S[(i + 1) % n][1]) / 2 < 1.12 else 'T~metal'
    for i in range(n):
        for j in range(5):
            q = (j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n)
            P = sum(L, [])
            m.raw([P[k] for k in q], [(0, 1, 2, 3)], lower(i) if j != 2 or S[i][1] < 1.12 else 'T~metal')
    for y, f in ((-B, 1), (B, -1)):                                          # sides: cream above, a band of colour below
        E = [(p[0], p[2]) for p in ring(0, .955)]
        cutz = 1.12
        def clip(keep):
            o = []
            for (a, b), (c, d) in zip(E, E[1:] + E[:1]):
                ia, ic = keep(b), keep(d)
                if ia: o.append((a, b))
                if ia != ic:
                    t = (cutz - b) / (d - b)
                    o.append((a + (c - a) * t, cutz))
            return o
        for pts, mat in ((clip(lambda z: z >= cutz), 'T~metal'), (clip(lambda z: z < cutz), 'U~metal')):
            m.raw([(a, y, b) for a, b in pts], [tuple(range(len(pts)))[::f]], mat)
    for side in ('front', 'back'):
        with on(m, side, 0, B, 0):
            m.box(0, 1.12, .0, 7.75, .035, .014, CHROME, .004)
            if side == 'front':                                             # as seen from the front: x runs to the right
                rect(m, .86, 1.86, [(0, 0), (.0, .020), (-.035, .026), (-.05, .012)], '#e9edf2~metal', -1.45, 1.66, cap=(False, False)); pane(m, -1.84, .78, -1.06, 2.54, .012, 'T~metal')
                rect(m, .46, .52, [(0, 0), (0, .022), (-.03, .022), (-.034, .004)], CHROME, -1.45, 2.12, cap=(False, True)); pane(m, -1.65, 1.90, -1.25, 2.34, .016, 'S#22374f')
                turned(m, -1.12, 1.58, [(.02, .012), (.02, .04), (.028, .05), (.0001, .06)], STEEL, 8)
                for x, w in ((1.15, 1.35), (2.95, .95), (-2.85, .95)):
                    rect(m, w, .74, [(.03, 0), (.03, .026), (-.02, .030), (-.03, .006)], CHROME, x, 1.90); pane(m, x - w / 2, 1.53, x + w / 2, 2.27, .006, 'S#22374f'); batten(m, x, 1.55, 2.25, .03, .024, CHROME)
                    flat(m, [(x - w / 2 + .05, 1.6), (x - w / 2 + .22, 1.6), (x - w / 2 + .42, 2.22), (x - w / 2 + .25, 2.22)], .007, 'S#4a6a8a')
                m.box(-1.45, .52, .12, .84, .06, .34, '#8b8f96~metal', .01)     # a step
            else:
                for x, w in ((-2.2, 1.3), (0, 1.0), (2.2, 1.3)):
                    rect(m, w, .74, [(.03, 0), (.03, .026), (-.02, .030), (-.03, .006)], CHROME, x, 1.90); pane(m, x - w / 2, 1.53, x + w / 2, 2.27, .006, 'S#22374f')
    for s in (-1, 1):                                                       # wheels under arches
        for x in (-.52, .42):
            wheel_y(m, x - .05, s * (B - .14), .36, .36, .22, hub='#d8dce2~metal', seg=18)
        m.tube([(-.05 + cos(a) * .98, s * (B + .02), .36 + sin(a) * .60) for a in [pi * k / 12 for k in range(13)]], .035, CHROME, 6, soft=False)
    m.box(0, 0, .40, 7.2, 2.2, .20, DARK)
    for y in (-.5, .5):
        m.tube([(-3.6, y, .55), (-4.75, 0, .50)], .045, IRON, 6, soft=False)
    m.box(-4.78, 0, .44, .22, .14, .14, IRON, .02); m.cyl(-4.55, 0, .0, .035, .62, STEEL, 8)                # hitch and jockey wheel, a gas bottle
    turned(m, -4.28, .0, [(.13, .56), (.15, .60), (.15, .96), (.10, 1.04), (.05, 1.06), (.05, 1.12), (.0001, 1.12)], '#c5362c~paint', 14)
    for x, y, c in ((3.99, -.95, 'S#b8382e'), (3.99, .95, 'S#b8382e')):
        m.box(x, y, 1.18, .05, .16, .26, c, .01)
    m.box(.9, -.1, 2.93, .70, .60, .10, '#e9edf2~metal', .03); m.box(-1.8, .2, 2.93, .50, .50, .07, 'S#5a6b7a', .02); m.cyl(2.6, .4, 2.9, .06, .28, STEEL, 9); m.cone(2.6, .4, 3.16, .10, .07, STEEL, 9)
    k = m.surface()
    for x, y, z, r in ((-3.2, 2, 1.35, .22), (.2, 2, .84, .30), (3.5, 2, 1.5, .18), (-.4, 2, 2.6, .20)):           # rust that creeps through
        m.decal(k, (x, y, z), (-1, 0, 0), (0, 0, 1), [(cos(TAU * q / 11) * r * m.rnd.uniform(.5, 1.1), sin(TAU * q / 11) * r * .55 * m.rnd.uniform(.5, 1.1)) for q in range(11)], RUST, .008)

@camp('plane_wreck', 5200)
def _(m):
    W, B, m.near = '#e3e7ec~panel', '#2f5fae~panel', .03
    E = [(-9.6, .42, 1.45), (-9.2, .95, 1.42), (-8.5, 1.28, 1.42), (-7.4, 1.50, 1.45), (-5.8, 1.56, 1.50), (-1.0, 1.56, 1.50), (2.2, 1.52, 1.52), (4.6, 1.22, 1.72), (6.6, .72, 2.05), (8.4, .30, 2.35)]
    n = 24
    def skin(u, v):
        i = min(len(E) - 2, int(v * (len(E) - 1)))
        t = v * (len(E) - 1) - i
        x, r, z = (mix(E[i][k], E[i + 1][k], t) for k in range(3))
        a = TAU * u
        return (x, cos(a) * r, z + sin(a) * r * 1.02 - .02 * x)
    band = lambda i, j: DARK if j == 0 else B if .02 < (i + .5) / n < .10 or .40 < (i + .5) / n < .48 else W
    m.grid(skin, n, len(E) - 1, lambda i, j: None if (j == 5 and i in (3, 4, 5, 6)) else band(i, j), cap=(True, True))               # a hole torn in the roof
    hole = [(skin(3 / n, 5 / 9)), (skin(7 / n, 5 / 9)), (skin(7 / n, 6 / 9)), (skin(3 / n, 6 / 9))]
    m.box(.6, .55, 2.35, 2.9, 1.9, .02, BLACK)
    for a, b in zip(hole, hole[1:] + hole[:1]):                             # ragged edges
        a, b = V(a), V(b)
        for k in range(5):
            p, q = a.lerp(b, k / 5), a.lerp(b, (k + 1) / 5)
            m.raw([p, q, p.lerp(q, .5) + V((0, 0, .22 + .16 * m.rnd.random())) + (p - V((.6, .3, 2.6))).normalized() * .12], [(0, 1, 2)], '#aab2be~metal', True)
    for side, s in (('front', 1), ('back', -1)):
        for k in range(8):                                                  # windows
            x = -6.0 + k * 1.02
            c = V((x, s * 1.515, 1.93 - .02 * x))
            P = [(x + cos(a) * .17, s * (1.560 - (.05 * max(0, sin(a)))), c.z + sin(a) * .22) for a in [TAU * q / 12 for q in range(12)]]
            m.raw(P, [tuple(range(12))[::-s]], 'S#1b2b3f')
            m.tube([V(p) + V((0, s * .004, 0)) for p in P], .020, STEEL, 4, soft=False, closed=True)
    for s in (-1, 1):                                                       # cockpit glass
        m.raw([(-9.05, s * .20, 2.42), (-9.02, s * .74, 2.20), (-8.30, s * 1.05, 2.42), (-8.25, s * .30, 2.80)], [(0, 1, 2, 3)[::-s]], 'S#1b2b3f', True)
    def wing(x0, x1, y0, y1, z0, z1, th, w=W, tip=.62):                     # the front wing still holds, the other lies broken on the ground
        P = lambda t, k: (mix(mix(x0, x1, .5), mix(x0, x1, .5) + .4, t) + (k - .5) * (x1 - x0) * mix(1, tip, t), mix(y0, y1, t), mix(z0, z1, t))
        prof = [(0, 0), (.06, .55), (.25, 1), (.60, .75), (1, .06), (.60, -.45), (.25, -.55), (.06, -.4)]
        q, J = len(prof), 6
        v = []
        for j in range(J + 1):
            for k, h in prof:
                p = P(j / J, k)
                v.append((p[0], p[1], p[2] + h * th * mix(1, .5, j / J)))
        f = [(j * q + i, j * q + (i + 1) % q, (j + 1) * q + (i + 1) % q, (j + 1) * q + i) for j in range(J) for i in range(q)] + [tuple(range(q))[::-1], tuple(range(J * q, J * q + q))]
        m.raw(v, f if y1 < y0 else [g[::-1] for g in f], w)
    wing(-3.2, .4, 1.35, 12.0, 1.10, 1.45, .26)
    with m.at(0, 0, 0, ry=.04, rz=-.12):
        wing(-3.6, -.4, -2.2, -8.4, .02, .12, .24, W, .7)
    for k in range(7):                                                      # torn metal at the root of the broken one
        m.raw([(-3.1 + k * .42, -1.40, 1.0), (-2.75 + k * .42, -1.40, 1.05), (-2.95 + k * .42, -1.95 - .3 * m.rnd.random(), .75 + .2 * m.rnd.random())], [(0, 1, 2)], '#aab2be~metal', True)
    for y, z in ((5.2, 1.02),):                                             # an engine with a bent propeller
        with m.at(0, y, z):
            m.grid(lambda u, v: (lambda e: (e[0], -cos(TAU * u) * e[1], sin(TAU * u) * e[1]))([(-3.75, .14), (-3.50, .40), (-3.1, .50), (-1.9, .46), (-1.1, .20)][round(v * 4)]), 16, 4, B, cap=(True, True))
            for k in range(3):
                a = TAU * k / 3 + .3
                d, o = V((0, cos(a), sin(a))), V((0, -sin(a), cos(a)))
                Q = [V((-3.72, 0, 0)) + d * r + o * w + V((-bend, 0, 0)) for r, w, bend in ((.10, -.05, 0), (.10, .05, 0), (.62, .11, .02), (.62, -.09, .02), (1.02, .05, .28), (1.02, -.07, .28))]
                m.raw(Q, [(0, 1, 2, 3), (3, 2, 4, 5)], DARK, True)
    m.prism([(6.3, 2.35), (8.75, 2.35), (9.25, 5.05), (8.15, 5.05)], .16, W, 0, 0, 0, .05); m.prism([(7.55, 3.2), (8.86, 3.2), (9.06, 4.2), (7.86, 4.2)], .172, B, 0, 0, 0)
    for s in (-1, 1):
        P = [(6.9, s * .35, 2.35), (8.5, s * .30, 2.38), (8.75, s * 2.7, 2.55 + .1 * s), (7.95, s * 2.7, 2.55 + .1 * s)]
        m.raw([V(p) + V((0, 0, .05)) for p in P] + [V(p) - V((0, 0, .05)) for p in P], [(0, 1, 2, 3)[::s], (4, 5, 6, 7)[::-s]] + [((k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k))[::-s] for k in range(4)], W)
    with on(m, 'front', -4.4, 1.545, 0):                                    # the door hangs open, its number half gone
        rect(m, .84, 1.60, [(.0, .0), (.0, .03), (-.05, .03)], STEEL, 0, 1.46); pane(m, -.40, .70, .40, 2.22, .006, BLACK)
    with on(m, 'front', 4.35, 1.17, 0):
        letters(m, 'N47', 0, 1.62, .46, '#2b3340~paint', .20, .20)
    k = m.surface()
    for x, y, z, r in ((-7.2, 4, 1.2, .5), (2.8, 4, 1.0, .45), (-3.0, 4, .7, .5), (4.2, -4, 1.7, .4), (-5, -4, 1.1, .6)):                # soot and moss
        m.decal(k, (x, y, z), (-1 if y > 0 else 1, 0, 0), (0, 0, 1), [(cos(TAU * q / 12) * r * m.rnd.uniform(.55, 1.15), sin(TAU * q / 12) * r * .6 * m.rnd.uniform(.55, 1.15)) for q in range(12)], '#6b7340~leaf' if r > .45 else '#3b3f46', .02, .2)

@camp('lorry', 8100)
def _(m):                                                                   # an old timber lorry, bonnet to the right (+X), like the wreck in the woods
    C, m.near = 'T~metal', .03
    m.box(0, 0, .72, 5.0, .90, .18, DARK, .02)
    for x in (1.75, -.85, -1.75):
        for s in (-1, 1):
            wheel_y(m, x, s * (.98 if x > 0 else .92), .50, .50, .30 if x > 0 else .46, hub='#c9cfd8~metal' if x > 0 else RUST, seg=18)
    cab = rounded([(.45, .92), (1.55, .92), (1.55, 1.75), (1.36, 2.62), (.52, 2.62), (.45, 2.52)], 1, .12)
    m.prism(cab, 2.0, C, 0, 0, 0, .05)
    m.prism(rounded([(1.50, .95), (2.62, .95), (2.68, 1.55), (2.55, 1.72), (1.50, 1.80)], 1, .16), 1.36, C, 0, 0, 0, .06)
    for s, side in ((1, 'front'), (-1, 'back')):                             # mudguards, doors, steps
        m.tube([(1.75 + cos(a) * .66, s * .93, .56 + sin(a) * .66) for a in [mix(-.1, pi + .1, k / 10) for k in range(11)]], .10, C, 7, soft=False)
        with on(m, side, 0, 1.0, 0):
            q = -s
            f = lambda a: a * q if side == 'front' else a
            X = lambda a: -a if side == 'front' else a
            P = [(X(.60), 1.72), (X(1.42), 1.72), (X(1.28), 2.44), (X(.62), 2.44)]
            m.raw([(a, b, .052) for a, b in P], [(0, 1, 2, 3)[::1 if side == 'back' else -1]], 'S#1b2b3f')
            m.tube([(a, b, .055) for a, b in P], .022, C, 4, soft=False, closed=True)
            m.box(X(.74), 1.56, .05, .14, .03, .03, STEEL, .006); m.box(X(1.0), .72, -.08, .70, .06, .26, DARK, .01)
    m.raw([(1.545, -.84, 1.80), (1.545, .84, 1.80), (1.385, .80, 2.50), (1.385, -.80, 2.50)], [(0, 1, 2, 3)], 'S#1b2b3f') ; m.box(1.485, 0, 1.80, .05, .035, .74, C, 0, ry=-.22)
    for k in range(9):                                                      # radiator
        m.box(2.655, -.40 + k * .10, 1.02, .05, .035, .56, STEEL, .008)
    m.box(2.665, 0, 1.56, .05, .98, .06, CHROME, .01); m.box(2.665, 0, .97, .05, .98, .06, CHROME, .01); m.box(2.86, 0, .72, .12, 2.05, .20, STEEL, .03)
    for s in (-1, 1):
        with m.at(2.62, s * .80, 1.30, ry=pi / 2):
            m.lathe([(.10, -.16), (.15, -.06), (.165, 0), (.150, .015), (.0001, .02)], CHROME, 14); m.lathe([(.140, .017), (.0001, .040)], 'S#e8e4cf', 14)
        m.tube([(1.45, s * 1.0, 1.95), (1.62, s * 1.18, 2.0)], .012, STEEL, 5, soft=False); m.box(1.64, s * 1.24, 1.90, .03, .16, .26, DARK, .01)
    m.tube([(.36, .80, .9), (.36, .80, 2.75), (.30, .80, 2.90)], .055, STEEL, 8, soft=False)
    m.box(-1.05, 0, .90, 2.75, 2.05, .10, P2, .01)
    for x in (-2.28, -1.05, .18):                                           # stakes and the load
        for s in (-1, 1):
            m.box(x, s * .98, .98, .09, .08, 1.10, IRON, .006)
    for k, (y, z) in enumerate(((-.66, 1.24), (-.22, 1.25), (.22, 1.24), (.66, 1.25), (-.44, 1.62), (0, 1.63), (.44, 1.62), (-.22, 2.0), (.22, 2.0))):
        m.light = m.rnd.uniform(-.14, .10)
        log(m, (-2.55 - .1 * (k % 3), y, z), (.30, y * .98, z + .02), .205, 9, BARK, .19, 3)
    m.light = 0
    for x in (-1.75, -.35):
        m.tube([(x, y, z) for y, z in ((-.98, 1.02), (-.90, 1.62), (-.42, 2.17), (0, 2.23), (.42, 2.17), (.90, 1.62), (.98, 1.02))], .016, STEEL, 5, soft=False)
    k = m.surface()
    for x, z, r in ((.95, 1.24, .20), (2.1, 1.32, .16)):
        for s in (-1, 1):
            m.decal(k, (x, s * 3, z), (-s, 0, 0), (0, 0, 1), [(cos(TAU * q / 10) * r * m.rnd.uniform(.5, 1.1), sin(TAU * q / 10) * r * .6 * m.rnd.uniform(.5, 1.1)) for q in range(10)], RUST, .010)

@camp('mill_sail', 620, ground=False)
def _(m):                                                                   # one arm of a windmill, from the hub at the origin 6 m upwards, seen from +Y
    m.box(0, 0, .2, .15, .13, 5.95, P2, .01)
    for k in range(12):
        z = 1.05 + k * .43
        m.box(.26, .05, z, 1.02, .035, .045, P2)
    for x in (-.22, .28, .76):
        m.box(x, .055, 1.0, .045, .035, 5.0, P2)
    f = lambda u, v: (mix(-.20, .75, u), -.01 - .10 * sin(pi * v * 3) ** 2 * sin(pi * u), mix(1.08, 5.72, v))
    cloth(m, f, 4, 12, '#ded6c4~cloth')

@camp('mill_hub', 460, ground=False)
def _(m):
    m.lathe_y(0, 0, 0, [(.001, -.65), (.16, -.65), (.16, .05), (.34, .10), (.36, .30), (.24, .42), (.001, .50)], IRON, 14)

@camp('water_wheel', 2100, ground=False)
def _(m):                                                                   # turns round the X axis, 2.3 m in radius
    n = 14
    for s in (-1, 1):
        for r, w in ((2.12, .10), (1.62, .07)):
            m.tube([(s * .26, cos(TAU * k / (2 * n)) * r, sin(TAU * k / (2 * n)) * r) for k in range(2 * n)], w * .55, P2, 4, soft=False, closed=True)
        for k in range(7):
            a = TAU * k / 7
            m.tube([(s * .26, cos(a) * .10, sin(a) * .10), (s * .26, cos(a) * 2.10, sin(a) * 2.10)], .055, P1, 4, soft=False)
    for k in range(n):                                                      # buckets
        a = TAU * k / n
        with m.at(0, 0, 0, rx=a):
            m.box(0, 0, 1.62, .56, .035, .66, P1, .004, rx=.0); m.raw([(-.28, 0, 1.64), (.28, 0, 1.64), (.28, .26, 1.86), (-.28, .26, 1.86)], [(0, 1, 2, 3)], P2, True)
    m.cyl(0, 0, 0, .13, 1.30, IRON, 12, axis='x'); m.cyl(0, 0, 0, .24, .70, P4, 12, axis='x')

@camp('well', 2750)
def _(m):
    m.near = .02
    m.lathe([(1.02, -.3), (1.02, .72)], '#55585f~stone', 20); m.lathe([(.80, .74), (.80, .0), (.0001, .0)], '#2e3036~stone', 16)
    for j in range(4):
        n = 13
        for k in range(n):
            a = TAU * (k + (j % 2) * .5) / n
            m.light = m.rnd.uniform(-.15, .15)
            with around(m, a, 1.0):
                w, z = pi * 1.06 / n, -.08 + j * .20
                cobble(m, [(-w + .01, z), (w - .01, z), (w - .01, z + .185), (-w + .01, z + .185)], .08, '#8b9097~stone')
    for k in range(11):
        a = TAU * k / 11
        m.light = m.rnd.uniform(-.12, .12)
        w = pi / 11 * .97
        P = lambda r, t: (cos(a + t * w) * r, sin(a + t * w) * r)
        B, T = [(*P(r, t), .72) for r, t in ((1.14, -1), (1.14, 1), (.76, 1), (.76, -1))], [(*P(r, t), .86) for r, t in ((1.11, -.95), (1.11, .95), (.79, .95), (.79, -.95))]
        m.raw(B + T, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], '#9aa0a8~stone')
    m.light = 0
    for s in (-1, 1):
        m.box(s * .98, 0, .60, .14, .16, 1.75, P2, .012)
        m.box(s * .80, 0, 2.02, .10, .10, .46, P2, .008, ry=-s * .8)
    log(m, (-1.10, 0, 1.62), (1.10, 0, 1.62), .075, 9, P1, None, 3); m.tube([(1.08, 0, 1.62), (1.20, 0, 1.62), (1.20, .0, 1.36), (1.34, 0, 1.36)], .018, IRON, 6, soft=False)
    lashing(m, (.1, 0, 1.62), (1, 0, 0), .080, .34, 7, ROPE, 8); m.tube([(.16, .085, 1.62), (.16, .085, 1.20)], .012, ROPE, 5, soft=False)
    turned(m, .16, .085, [(.115, 0), (.125, .02), (.15, .27), (.138, .27), (.115, .03), (.0001, .03)], P1.replace('~wood', '~woody'), 14, .86)
    for z in (.92, 1.07):
        turned(m, .16, .085, [(.128 + (z - .92) * .11, 0), (.134 + (z - .92) * .11, .004), (.134 + (z - .92) * .11, .026), (.128 + (z - .92) * .11, .03)], IRON, 14, z)
    m.tube([(.02, .085, 1.11), (.06, .085, 1.19), (.16, .085, 1.215), (.26, .085, 1.19), (.30, .085, 1.11)], .008, IRON, 5, 2)
    for s in (-1, 1):                                                       # a little roof
        m.raw([(-1.32, s * .92, 2.05), (1.32, s * .92, 2.05), (1.32, 0, 2.62), (-1.32, 0, 2.62)], [(0, 1, 2, 3)[::s * -1]], '#6b4a3a~shingle') ; m.raw([(-1.32, s * .92, 2.0), (1.32, s * .92, 2.0), (1.32, 0, 2.57), (-1.32, 0, 2.57)], [(0, 1, 2, 3)[::s]], P2)
        m.box(0, s * .925, 1.97, 2.66, .03, .10, P4, .004)
        m.raw([(s * 1.05, -.86, 2.05), (s * 1.05, .86, 2.05), (s * 1.05, 0, 2.58)], [(0, 1, 2)[::s]], '#8b6b45~planks', True)
    m.box(0, 0, 2.58, 2.70, .12, .07, P4, .01)

@camp('rowboat', 1500, 50)
def _(m):
    X = [(-1.95, .30, .30), (-1.80, .44, .08), (-1.0, .60, .0), (0, .66, -.02), (1.0, .58, .02), (1.6, .36, .10), (2.02, .04, .24)]
    n = 10
    def hull(k):
        def f(u, v):
            i = min(5, int(v * 6)); t = v * 6 - i
            x, w, b = (mix(X[i][q], X[i + 1][q], t) for q in range(3))
            a = pi * u
            return (x, cos(a) * w * k * (1 - .15 * sin(a) ** 4), (b if k == 1 else b + .05) + (.60 + .10 * (x / 2) ** 2 - b) * (1 - abs(sin(a)) ** .75))
        return f
    P = lambda k, turn: ([hull(k)(i / n, j / 12) for j in range(13) for i in range(n + 1)], [((j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1))[::turn] for j in range(12) for i in range(n)])
    m.raw(*P(1, 1), 'T~woodx'); m.raw(*P(.93, -1), '#9a7449~woodx')
    for s in (0, 1):
        m.tube([V(hull(.97)(s, j / 12)) + V((0, 0, .02)) for j in range(13)], .036, 'U~woodx', 6, soft=False)
    m.box(-1.86, 0, .16, .05, .74, .48, 'T~woody', .008)
    for x, w in ((-1.25, 1.02), (0, 1.20), (1.05, 1.0)):
        m.box(x, 0, .40, .26, w, .040, P1, .008)
    for x in (-.8, -.4, .4, .8):
        m.tube([(x, y, z) for y, z in ((-.54, .52), (-.44, .18), (0, .08), (.44, .18), (.54, .52))], .020, P2, 4, 2)
    for s in (-1, 1):                                                       # oars
        m.tube([(-.9, s * .28, .50), (1.0, s * .34, .62)], .022, P3.replace('~wood', '~woodx'), 6, soft=False); m.box(-1.12, s * .275, .465, .56, .13, .022, P3, .006, ry=-.06)

@camp('sandbags', 2300, 60)
def _(m):
    m.near = .02
    for j in range(4):
        n = 4 if j % 2 == 0 else 3
        for k in range(n):
            x = (k - (n - 1) / 2) * .50
            for y in ((-.24, .24) if j < 3 else (0,)):
                m.light = m.rnd.uniform(-.14, .12)
                f = lambda u, v: (lambda a, b: (x - copy(cos(b), .62) * .262, y + copy(cos(a), .72) * sin(b) ** .42 * .235, .115 + j * .212 + copy(sin(a), .72) * sin(b) ** .50 * .116))(TAU * u, pi * v)
                copy = lambda v, p: math.copysign(abs(v) ** p, v)
                m.grid(f, 9, 5, '#b5a27a~cloth')
    m.light = 0

@camp('mine_cart', 2500)
def _(m):
    m.near = .02
    for x in (-.48, .48):
        for s in (-1, 1):
            m.lathe_y(x, s * .70, .22, [(.001, -.05), (.21, -.05), (.21, 0), (.25, .0), (.25, .03), (.001, .03)] if s < 0 else [(.001, -.03), (.25, -.03), (.25, 0), (.21, 0), (.21, .05), (.001, .05)], IRON, 16)
        m.cyl(x, 0, .22, .035, 1.36, STEEL, 8, axis='y')
    m.box(0, 0, .30, 1.56, .94, .12, P2, .01)
    rect(m, 1.36, .96, [(0, .42), (.10, 1.10), (.13, 1.10), (.13, 1.16), (.06, 1.16), (-.05, .46)], RUST, cap=(True, True))
    for side, w, L in (('front', .48, 1.36), ('back', .48, 1.36), ('left', .68, .96), ('right', .68, .96)):
        with on(m, side, 0, w, 0):
            for k in range(3):
                x = (k - 1) * L * .40
                m.raw([(x - .03, .44, .012), (x + .03, .44, .012), (x + .03, 1.10, .112), (x - .03, 1.10, .112), (x - .03, .44, .0), (x + .03, .44, .0), (x + .03, 1.10, .09), (x - .03, 1.10, .09)], [(0, 1, 2, 3), (4, 0, 3, 7), (1, 5, 6, 2)], IRON)
                nails(m, [(x, .55 + q * .22, .030 + q * .034) for q in range(3)], .016, STEEL, (0, 0, 1), .01, 5)
    for k in range(13):                                                     # ore
        stone(m, m.rnd.uniform(-.56, .56), m.rnd.uniform(-.36, .36), 1.05 + m.rnd.uniform(0, .12), .19, '#6d6660~stone' if k % 4 else '#c58a3a~stone', 38, .8)
    for s in (-1, 1):
        m.tube([(s * .78, -.12, .36), (s * .90, -.10, .36), (s * .94, 0, .36), (s * .90, .10, .36), (s * .78, .12, .36)], .024, IRON, 6, 2)

@camp('telescope', 2750)
def _(m):
    m.near = .02
    m.lathe([(.60, 0), (.62, .03), (.62, .10), (.34, .16), (.26, .22), (.20, .95), (.30, 1.0), (.30, 1.10), (.0001, 1.12)], '#4a5260~metal', 18)
    for s in (-1, 1):
        m.box(s * .33, 0, 1.0, .08, .34, .62, '#3b434f~metal', .02); m.cyl(s * .33, 0, 1.52, .11, .10, BRASS, 12, axis='x')
    with m.at(0, 0, 1.52, rx=.75):
        m.lathe_y(0, 0, 0, [(.001, -1.05), (.10, -1.05), (.11, -1.0), (.11, -.80), (.20, -.72), (.24, -.62), (.24, 1.30), (.28, 1.32), (.28, 1.42), (.235, 1.42), (.225, 1.30), (.001, 1.28)], '#e3e7ec~metal', 20)
        for y in (-.55, -.1, .35, 1.05):
            m.lathe_y(0, y, 0, [(.241, -.03), (.256, -.024), (.256, .024), (.241, .03)], BRASS, 20)
        m.lathe_y(.0, 1.31, 0, [(.0001, 0), (.225, .001)], 'S#1b2b4f', 18); m.cyl(0, .10, .31, .055, .90, '#3b434f~metal', 10, axis='y')
        for y in (-.2, .4):
            m.box(0, y, .22, .06, .04, .08, IRON)
        m.cyl(0, -1.12, 0, .06, .16, BLACK, 10, axis='y')
