"""Buildings, yard, track-side and station props (pack 'built'), made by hand. Fronts face +Y. Sizes, origins and what T colours stay as
the games know them: the towers stand on one square metre and get stretched, crates and barrels fill boxes, the arm of the lamp points to +X."""
from lib import model, Model, TAU
from mathutils import Vector as V, noise
from props_cars import rr, dense
from props_gear import rounded, stroke, BOLT
from props_rooms import on, rect, rings, arched, nails, bar, turned, cobble, masonry, TURN, LIMP, STEEL, IRON, DARK, CHROME, BLACK, BRASS
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k


def place(name, tris=2000, angle=38, ground=True):
    return model('built', name, angle=angle, ground=ground, max_tris=tris, exact=True)

# ---------------------------------------------------------------- building helpers (all but the last work on a side, see on())
def grain(m, mat, a):
    """'~wood' with its grain along the local direction a"""
    if not mat.endswith('~wood'):
        return mat
    q = [abs(v) for v in m.stack[-1].to_3x3() @ V(a)]
    return mat + 'xzy'[q.index(max(q))]

def pane(m, x0, y0, x1, y1, z, mat):
    m.raw([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat)

def plank(m, x, y, w, d, h, mat, b=.010, turn=0.0, z=0.0, wall=True):
    """a board w x d that stands out by h, its edges broken; wall False: neighbours hide its cut edges"""
    c, s = cos(turn), sin(turn)
    R = lambda o, q: [(x + a * (w / 2 - o) * c - e * (d / 2 - o) * s, y + a * (w / 2 - o) * s + e * (d / 2 - o) * c, z + q) for a, e in LIMP]
    L = ([R(0, 0)] if wall else []) + [R(0, h - b), R(b, h)]
    n = len(L) - 1
    m.raw(sum(L, []), [(4 * j + i, 4 * j + (i + 1) % 4, 4 * j + 4 + (i + 1) % 4, 4 * j + 4 + i) for j in range(n) for i in range(4)] + [tuple(range(4 * n, 4 * n + 4))], grain(m, mat, (c, s, 0) if w >= d else (-s, c, 0)))

def beam(m, a, b, w, h, mat, z=0.0, e=.010):
    """a plank from point a to point b"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    plank(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(dx, dy), w, h, mat, e, math.atan2(dy, dx), z)

def batten(m, x, y0, y1, w, h, mat, lying=False):
    """a strip without ends: three faces"""
    P = [(-w / 2, 0), (-w / 2 * .7, h), (w / 2 * .7, h), (w / 2, 0)]
    v = [((t, x + a, z) if lying else (x + a, t, z)) for t in (y0, y1) for a, z in P]
    m.raw(v, [((k + 4, k + 5, k + 1, k) if lying else (k, k + 1, k + 5, k + 4)) for k in range(3)], grain(m, mat, (1, 0, 0) if lying else (0, 1, 0)))

def flat(m, pts, z, mat):
    m.raw([(x, y, z) for x, y in pts], [tuple(range(len(pts)))], mat)

def letters(m, text, x, y, s, mat, z, w=.22, gap=1.0):
    """upright letters made of strokes, s = their height, x = the middle of the word"""
    G = {'0': [[(-.5, .6), (-.2, 1), (.2, 1), (.5, .6), (.5, -.6), (.2, -1), (-.2, -1), (-.5, -.6), (-.5, .6)]], '1': [[(-.3, .6), (.05, 1), (.05, -1)]], '2': [[(-.5, .55), (-.2, 1), (.25, 1), (.5, .6), (.45, .15), (-.5, -1), (.55, -1)]],
         '3': [[(-.45, .9), (.3, .95), (.45, .5), (0, .05), (.5, -.4), (.25, -.95), (-.5, -.85)]], '4': [[(.3, -1), (.3, 1), (-.55, -.4), (.6, -.4)]], '5': [[(.45, 1), (-.4, 1), (-.45, .15), (.2, .2), (.5, -.3), (.2, -.95), (-.5, -.85)]], '7': [[(-.5, 1), (.5, 1), (-.1, -1)]],
         '8': [[(0, .05), (-.4, .45), (0, 1), (.4, .45), (0, .05), (-.5, -.45), (0, -1), (.5, -.45), (0, .05)]], 'A': [[(-.55, -1), (0, 1), (.55, -1)], [(-.3, -.35), (.3, -.35)]], 'E': [[(.45, 1), (-.45, 1), (-.45, -1), (.45, -1)], [(-.4, .05), (.3, .05)]], 'F': [[(.45, 1), (-.45, 1), (-.45, -1)], [(-.4, .05), (.3, .05)]],
         'U': [[(-.5, 1), (-.5, -.6), (-.2, -1), (.2, -1), (.5, -.6), (.5, 1)]], 'L': [[(-.45, 1), (-.45, -1), (.5, -1)]], 'S': [[(.45, .75), (.15, 1), (-.25, 1), (-.45, .55), (.4, -.45), (.2, -1), (-.25, -1), (-.5, -.7)]], 'J': [[(.35, 1), (.35, -.6), (.05, -1), (-.3, -.9), (-.45, -.5)]], 'H': [[(-.5, 1), (-.5, -1)], [(.5, 1), (.5, -1)], [(-.45, 0), (.45, 0)]],
         'R': [[(-.45, -1), (-.45, 1), (.2, 1), (.45, .6), (.2, .1), (-.4, .1)], [(0, .1), (.5, -1)]], 'T': [[(-.55, 1), (.55, 1)], [(0, 1), (0, -1)]], 'O': [[(-.5, .6), (-.2, 1), (.2, 1), (.5, .6), (.5, -.6), (.2, -1), (-.2, -1), (-.5, -.6), (-.5, .6)]], '-': [[(-.35, 0), (.35, 0)]],
         'B': [[(-.45, -1), (-.45, 1), (.2, 1), (.42, .6), (.15, .08), (-.4, .08)], [(.15, .08), (.5, -.45), (.2, -1), (-.45, -1)]], 'C': [[(.5, .65), (.2, 1), (-.2, 1), (-.5, .6), (-.5, -.6), (-.2, -1), (.2, -1), (.5, -.65)]], 'D': [[(-.45, -1), (-.45, 1), (.15, 1), (.5, .55), (.5, -.55), (.15, -1), (-.45, -1)]],
         'G': [[(.5, .65), (.2, 1), (-.2, 1), (-.5, .6), (-.5, -.6), (-.2, -1), (.2, -1), (.5, -.6), (.5, -.05), (.1, -.05)]], 'I': [[(0, 1), (0, -1)]], 'K': [[(-.45, 1), (-.45, -1)], [(.5, 1), (-.4, -.05), (.5, -1)]], 'M': [[(-.6, -1), (-.55, 1), (0, -.2), (.55, 1), (.6, -1)]], 'N': [[(-.5, -1), (-.5, 1), (.5, -1), (.5, 1)]],
         'P': [[(-.45, -1), (-.45, 1), (.2, 1), (.48, .55), (.2, 0), (-.4, 0)]], 'V': [[(-.55, 1), (0, -1), (.55, 1)]], 'W': [[(-.65, 1), (-.35, -1), (0, .3), (.35, -1), (.65, 1)]], 'X': [[(-.5, 1), (.5, -1)], [(.5, 1), (-.5, -1)]], 'Y': [[(-.55, 1), (0, .05), (.55, 1)], [(0, .05), (0, -1)]], 'Z': [[(-.5, 1), (.5, 1), (-.5, -1), (.5, -1)]],
         '6': [[(.35, 1), (-.3, .5), (-.5, -.4), (-.2, -1), (.25, -1), (.5, -.5), (.2, -.02), (-.4, -.15)]], '9': [[(-.35, -1), (.3, -.5), (.5, .4), (.2, 1), (-.25, 1), (-.5, .5), (-.2, .02), (.4, .15)]]}
    h, a = s / 2, s * .5 * 1.55 * gap
    for k, ch in enumerate(text):
        cx = x + (k - (len(text) - 1) / 2) * a
        for line in G.get(ch, []):
            r = w * h / 2
            for p, q in zip(line, line[1:]):
                d = V((q[0] - p[0], q[1] - p[1])) * h
                L = d.length
                d /= L
                P = [(-r * .5, -r), (L + r * .5, -r), (L + r * .5, r), (-r * .5, r)]
                flat(m, [(cx + p[0] * h + d.x * u - d.y * v, y + p[1] * h + d.y * u + d.x * v) for u, v in P], z, mat)

def around(m, a, r, z=0.0, **k):
    """on() for a round wall: a = compass angle, x to the right, y up, z outwards"""
    return m.at(cos(a) * r, sin(a) * r, z, rx=pi / 2, rz=a + pi / 2, **k)

def window(m, x, y, w, h, frame, glass='G#ffd98a', bars=(2, 2), t=.10, deep=.06, sill=.10, z=.012):
    """frame, glass (at z) behind glazing bars, a sill"""
    pane(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z, glass)
    rect(m, w, h, [(t, 0), (t, deep), (0, deep), (0, z)], frame, x, y)
    for k in range(1, bars[0]):
        batten(m, x - w / 2 + w * k / bars[0], y - h / 2, y + h / 2, .055, deep * .75, frame)
    for k in range(1, bars[1]):
        batten(m, y - h / 2 + h * k / bars[1], x - w / 2, x + w / 2, .055, deep * .75, frame, True)
    if sill:
        plank(m, x, y - h / 2 - t - .02, w + t * 2 + .14, .09, deep + sill, frame, .015)

# ---------------------------------------------------------------- the city: towers on one square metre, three high; the games stretch them
def windows(m, out, w, z0, z1, cols, rows, tints, lit, dark=None, fx=.72, fz=.60):
    """a storey is awake or asleep: lit windows glow, dark ones shine or are left out"""
    dx, dz = w / cols, (z1 - z0) / rows
    for side in TURN:
        with on(m, side, 0, out, 0):
            for j in range(rows):
                awake = lit * m.rnd.uniform(.35, 1.45)
                for i in range(cols):
                    c = m.rnd.choice(tints) if m.rnd.random() < awake else dark
                    if c:
                        x, z = -w / 2 + (i + .5) * dx, z0 + (j + .5) * dz
                        pane(m, x - dx * fx / 2, z - dz * fz / 2, x + dx * fx / 2, z + dz * fz / 2, 0, c)

def plant(m, x, y, z, w, d, h, mat='#4a5170~plain'):
    """an air conditioner on a roof: louvres and a fan"""
    old, m.sharp = m.sharp, True
    m.box(x, y, z, w, d, h, mat)
    turned(m, x, y, [(min(w, d) * .40, h), (min(w, d) * .40, h + .012), (min(w, d) * .33, h + .012), (min(w, d) * .30, h + .002), (.0001, h + .002)], '#12141f~plain', 7, z)
    m.sharp = old

@place('tower_a', 1720)
def _(m):                                                                   # offices: a glass wall behind fins and floor bands
    B, D, m.near = '#2a3355~plain', '#1a1f36~plain', .05
    rect(m, .92, .92, [(0, .24), (0, 2.93)], 'S#1a2342')
    windows(m, .4620, .86, .268, 2.908, 6, 15, ['G#ffd98a', 'G#ffd98a', 'G#ffe9bd', 'G#f6b95c'], .52)
    for k in range(16):
        z = .262 + k * .1767
        rect(m, .92, .92, [(0, z - .016), (.020, z - .012), (.020, z + .012), (0, z + .016)] if k != 8 else [(0, z - .05), (.030, z - .05), (.030, z + .05), (0, z + .05)], B if k != 8 else D)
    for side in TURN:
        with on(m, side, 0, .460, 0):
            for i in range(5):
                x = (i - 2) * .1433
                m.raw([(x - .009, .24, 0), (x, .24, .036), (x + .009, .24, 0), (x - .009, 2.93, 0), (x, 2.93, .036), (x + .009, 2.93, 0)], [(0, 1, 4, 3), (1, 2, 5, 4)], '#3b4775~plain')
            pane(m, -.42, .035, .42, .225, .001, 'G#ffcf7a')                # the lobby is lit
            for i in range(7):
                batten(m, (i - 3) * .14, .02, .235, .020, .022, D)
            for i in range(3):
                pane(m, (i - 1) * .09 - .018 + .0, .06, (i - 1) * .09 + .018, .13, .0022, '#5b3b1d~plain')         # people waiting
    m.sharp = True
    for a in (-1, 1):
        for b in (-1, 1):
            m.box(a * .462, b * .462, 0, .076, .076, 2.985, B)
            m.box(a * .478, b * .478, .24, .012, .012, 2.70, 'G#7fa8ff')
    m.box(0, .485, .215, .44, .070, .024, '#3b4775~plain'); m.box(0, .5195, .220, .40, .002, .014, 'G#8be3ff')
    m.sharp = False
    rect(m, 1.0, 1.0, [(.020, 0), (.020, .030), (-.03, .040)], '#1c1f2e~plain')
    rect(m, .92, .92, [(.045, 2.925), (.052, 2.940), (.052, 3.020), (.010, 3.020), (.004, 2.965)], B, cap=(False, True))
    m.box(-.06, -.04, 2.965, .52, .52, .215, D, .010)
    for side, w in (('front', .22), ('back', .30), ('left', .28), ('right', .20)):
        with on(m, side, 0, w, 0):
            for i in range(4):
                pane(m, -.205 + i * .105, 3.055, -.125 + i * .105, 3.125, .001, 'G#ffd98a' if (i + len(side)) % 3 else 'S#2b3b66')
    plant(m, -.17, -.13, 3.18, .16, .14, .05); plant(m, .05, -.15, 3.18, .14, .14, .04)
    plant(m, .33, .30, 2.965, .16, .16, .09); plant(m, .33, .08, 2.965, .16, .16, .09)
    m.tube([(.10, .10, 3.17), (.10, .10, 3.70)], [.014, .006], '#94a3b8~plain', 5, soft=False)
    for z, r in ((3.33, .045), (3.45, .035), (3.56, .025)):
        m.raw([(.10 - r, .10, z), (.10, .10 - r, z), (.10 + r, .10, z), (.10, .10 + r, z)], [(0, 1, 2, 3)], '#94a3b8~plain', True)
    m.ball(.10, .10, 3.705, .034, 'G#ff5d5d', 0)

@place('tower_b', 2010)
def _(m):                                                                   # flats: balconies, a neon sign on the corner, a water tank
    B, L, D, m.near = '#3a2a55~plain', '#4d3a6e~plain', '#241a36~plain', .05
    rect(m, .88, .88, [(0, .28), (0, 2.92)], B)
    C = ['G#8be3ff', 'G#ff8fd8', 'G#ffd9a0', 'G#8be3ff']
    n, H = 9, .291
    for side in TURN:
        with on(m, side, 0, .440, 0):
            for j in range(n):
                z = .315 + j * H
                for i in (-1, 1):
                    x = i * .245
                    pane(m, x - .105, z + .018, x + .105, z + .205, .0015, m.rnd.choice(C) if m.rnd.random() < .60 else 'S#1b1430')      # a glass door, a curtain in some
                    if m.rnd.random() < .5:
                        a = x - .105 if m.rnd.random() < .5 else x + .055
                        pane(m, a, z + .018, a + .050, z + .205, .003, m.rnd.choice(['#8a3b63~plain', '#c9a3d8~plain', '#3b6e8a~plain']))
                    if (j + (i > 0)) % 2 or j % 3 == 0:                     # the balcony: slab and railing
                        q, o = .135, .066
                        m.raw([(x - q, z - .010, 0), (x + q, z - .010, 0), (x + q, z - .010, o), (x - q, z - .010, o), (x - q, z + .012, 0), (x + q, z + .012, 0), (x + q, z + .012, o), (x - q, z + .012, o)], [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (1, 5, 6, 2), (0, 3, 7, 4)], L)
                        m.raw([(x - q, z + .012, 0), (x - q, z + .012, o), (x + q, z + .012, o), (x + q, z + .012, 0), (x - q, z + .088, 0), (x - q, z + .088, o), (x + q, z + .088, o), (x + q, z + .088, 0)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], 'S#6b5a94')
                    else:
                        batten(m, z + .004, x - .125, x + .125, .024, .020, L, True)
                pane(m, -.050, z + .050, .050, z + .180, .0015, m.rnd.choice(C) if m.rnd.random() < .45 else 'S#1b1430')
            for x in (-.100, .100, -.400, .400):
                batten(m, x, .28, 2.92, .030, .016, L)
            pane(m, -.36, .040, -.06, .200, .0315, 'G#ff8fd8'); pane(m, .06, .040, .36, .200, .0315, 'G#ffd9a0')         # shops
            for a, c in ((-.21, '#c2477f~plain'), (.21, '#d98b2b~plain')):
                for k in range(4):
                    m.raw([(a - .17 + k * .085, .245, .030), (a - .17 + k * .085, .205, .076), (a - .085 + k * .085, .205, .076), (a - .085 + k * .085, .245, .030)], [(0, 1, 2, 3)], c if k % 2 else '#efe6f5~plain', True)
    m.sharp = True
    m.box(0, 0, 0, .94, .94, .275, D); m.box(0, 0, 0, 1.03, 1.03, .025, '#1c1f2e~plain')
    m.box(.462, .462, 1.05, .070, .070, 1.55, '#1a1226~plain')              # the sign
    for k in range(6):
        for s in ('front', 'right'):
            with on(m, s, -.462 if s == 'front' else .462, .498, 1.13 + k * .245):
                c = ('G#ff4fae', 'G#5ff0ff')[k % 2]
                flat(m, [(-.024, .02), (.024, .02), (.024, .15), (0, .19), (-.024, .15)], .0006, c)
    m.sharp = False
    rect(m, .88, .88, [(.030, 2.905), (.045, 2.920), (.045, 2.990), (.012, 2.990), (.004, 2.950)], L, cap=(False, True))
    m.box(-.20, .15, 2.95, .30, .28, .17, D, .010); m.box(-.20, .015, 2.955, .08, .012, .12, '#6b5a94~plain')
    for a in range(4):                                                      # the tank on its legs
        q = pi / 4 + a * pi / 2
        m.tube([(.20 + cos(q) * .125, -.15 + sin(q) * .125, 2.95), (.20 + cos(q) * .110, -.15 + sin(q) * .110, 3.05)], .011, '#2b2230~plain', 4, soft=False)
    turned(m, .20, -.15, [(.0001, 3.045), (.150, 3.045), (.150, 3.235), (.168, 3.232), (.090, 3.315), (.0001, 3.355)], '#6b4a34~woody', 12)
    for z in (3.09, 3.18):
        turned(m, .20, -.15, [(.150, z - .006), (.155, z), (.150, z + .006)], '#2b2f38~plain', 12)
    plant(m, -.25, -.22, 2.95, .20, .16, .07, '#54456e~plain')
    for a, h in ((-.02, .22), (.03, .30)):
        m.tube([(-.33 + a, .33, 2.95), (-.33 + a, .33, 2.95 + h)], .005, '#a99bc4~plain', 3, soft=False)
    m.tube([(-.38, .33, 3.17), (-.26, .33, 3.17)], .004, '#a99bc4~plain', 3, soft=False)

@place('tower_c', 1900)
def _(m):                                                                   # a stepped tower: piers that run up past every setback, a shining crown
    B, L, D, G, m.near = '#223c55~plain', '#345674~plain', '#15263a~plain', 'G#ffe08a', .05
    for (z0, w, z1, cols, rows) in ((.0, .98, 1.42, 5, 8), (1.42, .80, 2.20, 4, 5), (2.20, .62, 2.80, 3, 4), (2.80, .42, 3.18, 2, 2)):
        g, base = w - .07, z0 + (.26 if not z0 else .03)
        rect(m, g, g, [(0, z0), (0, z1)], 'S#13243a')
        windows(m, g / 2 + .0015, g - .03, base, z1 - .03, cols, rows, ['G#ffd98a', 'G#8be3ff', 'G#ffe9bd', 'G#ffb1de'], .62, None, .62, .66)
        for side in TURN:
            with on(m, side, 0, g / 2, 0):
                for i in range(cols + 1):
                    x, mid = -g / 2 + g * i / cols, 1 - abs(2 * i / cols - 1)
                    t, o, h = z1 + .045 + .075 * mid, .034, .017 if 0 < i < cols else .026
                    m.raw([(x - h, z0, 0), (x - h, z0, o), (x + h, z0, o), (x + h, z0, 0), (x - h, t, 0), (x - h, t - .015, o), (x + h, t - .015, o), (x + h, t, 0)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (4, 5, 6, 7)], L if i % 2 == 0 else B)
                for j in range(1, rows):
                    if not (rows == 8 and j % 2):
                        batten(m, base + (z1 - .03 - base) * j / rows, -g / 2, g / 2, .022, .012, B, True)
        rect(m, g, g, [(0, z1 - .035), (.022, z1 - .028), (.022, z1), (-.02, z1 + .012)], L, cap=(False, True))
    for side in TURN:                                                       # the entrance: a tall lit arch between lanterns
        with on(m, side, 0, .458, 0):
            P = [(-.085, .02), (.085, .02), (.085, .16)] + [(.085 * cos(pi * k / 6), .16 + .060 * sin(pi * k / 6)) for k in range(1, 6)] + [(-.085, .16)]
            flat(m, P, .0355, G); batten(m, 0, .02, .21, .012, .040, D)
            for x in (-.29, .29):
                pane(m, x - .075, .05, x + .075, .19, .0015, 'G#ffb1de' if x < 0 else 'G#8be3ff')
            batten(m, .245, -.455, .455, .030, .046, L, True)
        with on(m, side, 0, .155, 0):                                       # sunburst crown
            for k in range(5):
                a, h = (k - 2) * .30, .30 - abs(k - 2) * .055
                m.raw([(sin(a) * .03 - .020, 3.19, 0), (sin(a) * .03 + .020, 3.19, 0), (sin(a) * h * .5 + .017, 3.19 + cos(a) * h, -.045), (sin(a) * h * .5 - .017, 3.19 + cos(a) * h, -.045)], [(0, 1, 2, 3)], G if k % 2 == 0 else L, True)
    rect(m, .97, .97, [(.025, 0), (.025, .035), (-.02, .045)], D)
    turned(m, 0, 0, [(.13, 3.19), (.10, 3.36), (.085, 3.52), (.060, 3.60), (.050, 3.70)], 'S#345674', 8)
    turned(m, 0, 0, [(.088, 3.53), (.094, 3.545), (.080, 3.575)], G, 8); turned(m, 0, 0, [(.050, 3.70), (.034, 3.78), (.0001, 4.20)], G, 6)
    for a in range(4):
        with m.at(cos(pi / 4 + a * pi / 2) * .40, sin(pi / 4 + a * pi / 2) * .40, 1.43):
            turned(m, 0, 0, [(.030, 0), (.022, .05), (.030, .06), (.0001, .11)], G, 5)

# ---------------------------------------------------------------- farm
def shingles(m, eave, ridge, y0, y1, n, mat, lift=.055, cols=4):
    """one slope of a roof, laid in courses that lap over each other; eave and ridge are (x, z)"""
    (ex, ez), (rx, rz) = eave, ridge
    L = math.hypot(rx - ex, rz - ez)
    nx, nz = (rz - ez) / L * (1 if ex > rx else -1), abs(rx - ex) / L
    def f(u, v):
        j = round(v * 2 * n)
        t, o = (j // 2 + (j % 2)) / n, lift if j % 2 == 0 else .012
        if j == 2 * n:
            t, o = 1, .012
        y = mix(y0, y1, u) if ex > rx else mix(y1, y0, u)
        return (mix(ex, rx, t) + nx * o, y, mix(ez, rz, t) + nz * o)
    m.grid(f, cols, 2 * n, mat, closed=False, along=(0, 1, 0))

def lantern(m, x, y, s=1.0, metal=DARK):
    """a wall lantern (on a side)"""
    m.box(x, y, 0, .10 * s, .22 * s, .03 * s, metal); m.tube([(x, y + .02 * s, .02 * s), (x, y + .09 * s, .12 * s), (x, y + .06 * s, .20 * s)], .014 * s, metal, 4, soft=False)
    with m.at(x, y - .16 * s, .20 * s, rx=-pi / 2, s=s):
        turned(m, 0, 0, [(.050, 0), (.062, .012), (.078, .17)], 'G#ffd98a', 6); turned(m, 0, 0, [(.100, .17), (.090, .185), (.022, .235), (.0001, .25)], metal, 6); turned(m, 0, 0, [(.0001, -.02), (.050, 0)], metal, 6)

@place('house', 5200)
def _(m):
    S, W, F, D, R = '#e7dcc6~plain', '#f5f1e6~plain', '#7d766d~stone', '#2f5d57~plain', '#7c2d2d~shingle'
    m.near = .16
    rect(m, 7.0, 6.0, [(.06, 0), (.06, .34), (.02, .40)], F)
    n, z0, z1, P = 13, .40, 3.44, []
    for k in range(n):                                                      # clapboards: each laps over the one below
        P += [(.034, mix(z0, z1, k / n)), (.004, mix(z0, z1, (k + 1) / n))]
    q = [(1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1), (1, 0)]
    rings(m, lambda o: [(a * (3.5 + o), b * (3.0 + o)) for a, b in q], P, S, False, (1, 0, 0))
    half = lambda z: min(3.5, 4.0 * (5.98 - z) / 2.72)
    for side in ('front', 'back'):
        with on(m, side, 0, 3.0, 0):
            for k in range(11):
                a, b = 3.44 + k * .232, 3.44 + (k + 1) * .232
                m.raw([(-half(a), a, .034), (half(a), a, .034), (half(b), b, .004), (-half(b), b, .004), (-half(a), a, .004), (half(a), a, .004)], [(0, 1, 2, 3), (4, 5, 1, 0)], S)
            batten(m, 3.42, -3.5, 3.5, .16, .060, W, True)
            for s in (-1, 1):
                plank(m, s * 3.44, 1.92, .20, 3.04, .060, W, .012)
            rings(m, lambda o: [(cos(TAU * k / 14) * (.40 + o), 4.62 + sin(TAU * k / 14) * (.40 + o)) for k in range(14)], [(.11, 0), (.11, .09), (.0, .09), (0, .038)], W, False)        # a round attic window
            flat(m, [(cos(TAU * k / 14) * .40, 4.62 + sin(TAU * k / 14) * .40) for k in range(14)], .040, 'G#ffd98a')
            batten(m, 0, 4.22, 5.02, .05, .070, W); batten(m, 4.62, -.40, .40, .05, .070, W, True)
            for s in (-1, 1):                                               # the gable's truss
                beam(m, (s * .62, 5.28), (0, 5.72), .10, .10, W, .02); beam(m, (s * 1.0, 5.24), (0, 5.24), .10, .10, W, .02)
    for side in ('left', 'right'):
        with on(m, side, 0, 3.5, 0):
            for s in (-1, 1):
                plank(m, s * 2.94, 1.86, .20, 2.92, .060, W, .012)
            for x in (-1.55, 1.55):
                window(m, x, 1.86, 1.05, 1.25, W, z=.040, deep=.085)
                for s in (-1, 1):
                    plank(m, x + s * .83, 1.86, .36, 1.42, .050, D, .012)
                    for k in range(6):
                        batten(m, 1.86 - .55 + k * .22, x + s * .83 - .13, x + s * .83 + .13, .15, .066, D, True)
    m.prism([(-4.02, 3.20), (-4.02, 3.36), (0, 6.02), (4.02, 3.36), (4.02, 3.20), (0, 5.84)][::-1], 6.76, W)
    for s in (-1, 1):
        shingles(m, (s * 4.02, 3.36), (0, 6.02), -3.40, 3.40, 11, R)
        m.tube([(s * 4.05, -3.38, 3.30), (s * 4.05, 3.38, 3.30)], .055, '#d9d4c8~metal', 5, soft=False)                 # gutter and downpipe
        m.tube([(s * 4.02, -3.10, 3.26), (s * 3.62, -3.10, 3.02), (s * 3.60, -3.10, .20)], .040, '#d9d4c8~metal', 5, soft=False)
    m.prism([(-.20, 5.96), (0, 6.12), (.20, 5.96)][::-1], 6.84, '#5f2222~shingle')
    m.box(2.0, -1.2, 4.2, .80, .80, 1.86, '#8a5a44~brick', .012); m.box(2.0, -1.2, 6.02, .94, .94, .10, '#b9aa98~stone', .015)
    for x in (1.82, 2.18):
        turned(m, x, -1.2, [(.11, 6.12), (.10, 6.30), (.13, 6.36), (.08, 6.36), (.08, 6.20)], '#9a5638~plain', 8)
    with on(m, 'front', 0, 3.0, 0):
        for x in (-2.35, 2.35):
            window(m, x, 1.86, 1.15, 1.30, W, z=.040, deep=.085)
            for s in (-1, 1):
                plank(m, x + s * .87, 1.86, .34, 1.46, .050, D, .012)
                for k in range(6):
                    batten(m, 1.30 + k * .22, x + s * .87 - .12, x + s * .87 + .12, .15, .066, D, True)
            m.box(x, .95, .02, 1.30, .22, .24, '#6d4a30~wood', .012)        # flowers under the windows
            for k in range(9):
                a = x - .56 + k * .14
                m.ball(a, 1.10 + .05 * (k % 2), .15 + .06 * sin(k * 2.1), .095, '#3f8f4a~leaf', 0)
                m.ball(a + .03, 1.19 + .05 * (k % 2), .18 + .06 * sin(k * 2.1), .050, ('#e2557a~plain', '#f5c542~plain', '#f3efe6~plain')[k % 3], 0)
        rect(m, 1.06, 2.16, [(.12, 0), (.12, .105), (0, .105), (0, .030)], W, 0, 1.38)          # the front door
        plank(m, 0, 1.38, 1.06, 2.16, .042, D, .004)
        for y, h in ((.72, .56),):
            for s in (-1, 1):
                rect(m, .36, h, [(.02, .040), (.02, .064), (-.02, .064), (-.03, .048), (-.07, .062)], D, s * .24, y, (False, True), (0, 1, 0))
        rect(m, .84, 1.06, [(.02, .040), (.02, .066), (0, .066), (0, .046)], D, 0, 1.76); pane(m, -.42, 1.23, .42, 2.29, .047, 'G#ffe3ad')
        batten(m, 0, 1.23, 2.29, .045, .072, D); batten(m, 1.94, -.42, .42, .045, .072, D, True)
        turned(m, .44, 1.12, [(.045, .040), (.045, .060), (.020, .070), (.042, .100), (.0001, .125)], BRASS, 8); lantern(m, .92, 2.10, 1.25)
        plank(m, -.95, 2.05, .24, .16, .040, '#2b2f38~plain', .010); letters(m, '27', -.95, 2.05, .11, '#f5f1e6~plain', .0415, .2)
    P, B = '#8b6b4a~wood', '#f5f1e6~plain'                                   # the porch
    for k in range(7):
        m.tone = .06
        m.box(0, 3.10 + k * .195, .16, 3.0, .186, .10, P, .010)
    m.tone = 0
    m.box(0, 3.64, .0, 2.9, 1.20, .16, '#5a4a38~plain'); m.box(0, 4.40, .10, 1.7, .20, .08, P, .012); m.box(0, 4.50, 0, 1.9, .20, .10, P, .012)
    for s in (-1, 1):
        m.box(s * 1.36, 4.12, .26, .15, .15, 2.20, B, .020); m.box(s * 1.36, 4.12, .26, .21, .21, .16, B, .02); m.box(s * 1.36, 4.12, 2.28, .23, .23, .10, B, .02)
        with on(m, 'right' if s > 0 else 'left', 0, 1.36, 0):
            for y, h in ((1.06, .07), (.40, .05)):
                batten(m, y, s * 3.03, s * 4.06, h, .045, B, True) if s > 0 else batten(m, y, -4.06, -3.03, h, .045, B, True)
            for k in range(5):
                batten(m, s * (3.18 + k * .19), .40, 1.04, .050, .035, B)
        beam_y = 2.40
        m.box(s * 1.36, 3.62, beam_y, .13, 1.24, .13, B, .012)
        shingles(m, (s * 1.62, 2.58), (0, 3.22), 3.02, 4.34, 4, R, .035, 1)
    m.box(0, 4.12, 2.38, 2.86, .13, .16, B, .012)
    m.prism([(-1.62, 2.50), (-1.62, 2.58), (0, 3.22), (1.62, 2.58), (1.62, 2.50), (0, 3.12)][::-1], 1.30, B, y=3.68)
    with on(m, 'front', 0, 4.20, 0):
        flat(m, [(-1.40, 2.56), (1.40, 2.56), (0, 3.12)], 0, S); batten(m, 0, 2.56, 3.10, .09, .04, W)
        for s in (-1, 1):
            beam(m, (s * .80, 2.56), (0, 2.90), .07, .04, W)
    m.box(-.0, 3.42, .262, .90, .46, .018, '#8a4b32~cloth', .006)            # doormat, a pot plant
    turned(m, -1.02, 3.62, [(.13, .26), (.19, .54), (.21, .56), (.21, .62), (.16, .62), (.15, .56), (.0001, .56)], '#b5623c~plain', 10)
    m.foliage(-1.02, 3.62, .86, .27, ['#3f8f4a~leaf', '#5aa84f~leaf'], n=26, size=.24, core='#2f6f3b~leaf', sub=0)

@place('barn', 3600)
def _(m):
    R, W, D, G, T = '#a3271f~plain', '#f1ece0~plain', '#7a1c18~plain', '#4b5563~metal', '#5a6472~metal'
    m.near = .16
    top = [(5.0, 4.62), (3.86, 6.06), (0, 7.20)]
    roof = [(5.49, 4.18), (4.02, 6.10), (0, 7.36)]
    h = lambda x: (mix(4.62, 6.06, (5 - abs(x)) / 1.14) if abs(x) > 3.86 else mix(6.06, 7.20, (3.86 - abs(x)) / 3.86))
    rect(m, 10, 8, [(.08, 0), (.08, .38), (.02, .46)], '#7d766d~stone')
    for side in ('left', 'right'):
        with on(m, side, 0, 5.0, 0):
            pane(m, -4, .40, 0, 4.7, 0, R); pane(m, 0, .40, 4, 4.7, 0, R)
            for k in range(1, 16):
                if k % 5:
                    batten(m, -4 + k * .5, .44, 4.6, .075, .045, R)
            for s in (-1, 1):
                plank(m, s * 3.90, 2.55, .24, 4.20, .075, W, .015)
            for x in (-2.35, 0, 2.35):                                      # stable windows under a white board
                window(m, x, 2.35, 1.0, 1.0, W, 'S#26303c' if x else 'G#ffd98a', (2, 2), .11, .08)
    for side in ('front', 'back'):
        with on(m, side, 0, 4.0, 0):
            P = [(-5, .40), (0, .40), (5, .40)] + top[:2] + [(0, 7.20)] + [(-x, z) for x, z in top[1::-1]]
            m.raw([(x, z, 0) for x, z in P] + [(0, 4.6, 0)], [(8, k, (k + 1) % 8) for k in range(8)], R)
            for k in range(1, 20):
                x = -5 + k * .5
                if abs(x) > 1.9:
                    batten(m, x, .44, h(x) - .03, .075, .045, R)
                elif abs(x) > .2:
                    batten(m, x, 5.95 if abs(x) < 1 else 4.0, h(x) - .03, .075, .045, R)
            for s in (-1, 1):
                plank(m, s * 4.90, 2.55, .24, 4.20, .075, W, .015)
                for (a, b), (c, d) in zip(top, top[1:]):                    # white boards under the roof
                    beam(m, (s * a, b - .10), (s * c, d - .10), .24, .075, W)
            plank(m, 0, 4.02, 4.6, .10, .14, DARK, .010); batten(m, 3.88, -2.2, 2.2, .06, .18, DARK, True)            # rail of the sliding doors
            for s in (-1, 1):
                x, w = s * .90, 1.74
                pane(m, x - w / 2, .12, x + w / 2, 3.80, .10, D)
                for k in range(1, 6):
                    batten(m, x - w / 2 + k * w / 6, .14, 3.78, .030, .108, '#5e1512~plain')
                for y in (.24, 1.96, 3.68):
                    plank(m, x, y, w, .22, .165, W, .015)
                for q in (-1, 1):
                    plank(m, x + q * (w / 2 - .10), 1.96, .20, 3.66, .160, W, .015)
                for a, b in ((.36, 1.84), (2.08, 3.56)):
                    beam(m, (x - s * (w / 2 - .2), a), (x + s * (w / 2 - .2), b), .17, .150, W)
                bar(m, x - s * .72, 1.62, .42, DARK, .022, .25, True, 5)
                for q in (-.5, .5):                                         # hangers with wheels
                    plank(m, x + q, 3.90, .09, .38, .19, DARK, .010); turned(m, x + q, 4.10, [(.075, .15), (.075, .19), (.0001, .195)], STEEL, 8)
            rect(m, 1.46, 1.46, [(.13, 0), (.13, .08), (0, .08), (0, .02)], W, 0, 5.14); pane(m, -.73, 4.41, .73, 5.87, .02, D)      # the hay door
            for s in (-1, 1):
                beam(m, (-.70, 5.14 - s * .70), (.70, 5.14 + s * .70), .13, .060 + .004 * s, W, .02)
            m.box(0, 6.42, 0, .20, .22, .92 if side == 'front' else .30, '#6d4a30~wood', .012)
    with m.at(0, 4.72, 6.30):                                               # pulley and rope over the hay door
        m.cyl(0, 0, -.12, .10, .05, IRON, 10, axis='x'); m.tube([(0, .10, -.12), (0, .10, -1.30), (0, .06, -1.42), (0, -.02, -1.34)], .018, '#c9ad78~cloth', 4, soft=False); m.box(0, 0, -.06, .03, .03, .12, IRON)
    for s in (-1, 1):                                                       # gambrel roof of sheet metal with standing seams
        for (a, b), (c, d) in zip(roof, roof[1:]):
            P = [(s * a, b), (s * c, d)]
            L = math.hypot(c - a, d - b); nx, nz = s * (d - b) / L * .14, (a - c) / L * .14
            m.grid(lambda u, v: (mix(P[0][0], P[1][0], v) + nx, mix(-4.40, 4.40, u) * s, mix(b, d, v) + nz), 4, 2, G, closed=False)
            m.raw([(s * a, y, b) for y in (-4.40, 4.40)] + [(s * c, y, d) for y in (-4.40, 4.40)], [(0, 1, 3, 2)[::-s]], '#6d5a45~wood')
            for y in (-1, 1):
                m.raw([(s * a, y * 4.40, b), (s * c, y * 4.40, d), (s * c + nx, y * 4.40, d + nz), (s * a + nx, y * 4.40, b + nz)], [(0, 1, 2, 3)[::-s * y]], W)
            for k in range(12):
                y = -4.32 + k * .7855
                m.raw([(s * a + nx * f, y + o, b + nz * f) for o, f in ((-.030, 1), (0, 1.55), (.030, 1))] + [(s * c + nx * f, y + o, d + nz * f) for o, f in ((-.030, 1), (0, 1.55), (.030, 1))], [(0, 1, 4, 3)[::s], (1, 2, 5, 4)[::s]], T)
        m.raw([(s * 5.49, -4.40, 4.18), (s * 5.49, 4.40, 4.18), (s * 5.60, 4.40, 4.27), (s * 5.60, -4.40, 4.27)], [(0, 1, 2, 3)[::s]], W)
    m.prism([(-.26, 7.42), (0, 7.56), (.26, 7.42)][::-1], 8.84, T)
    m.box(0, 0, 7.30, .92, .92, .30, W, .015)                                # a cupola with louvres and a vane
    for side in TURN:
        with on(m, side, 0, .40, 0):
            pane(m, -.36, 7.56, .36, 7.72, 0, '#241a18~plain')
            for k in range(2):
                batten(m, 7.61 + k * .07, -.36, .36, .03, .03, W, True)
            for s in (-1, 1):
                batten(m, s * .37, 7.56, 7.74, .09, .035, W)
    turned(m, 0, 0, [(.0001, 7.72), (.74, 7.72), (.70, 7.76), (.0001, 7.96)], G, 4)

@place('hay', 1460)
def _(m):                                                                   # a round bale lying along x
    H, L, D = '#dcb653~woody', '#c79f3e~plain', '#a8842f~plain'
    n = 22
    prof = [(-1.20, .58), (-1.17, .74), (-1.06, .795), (-.72, .80), (-.62, .770), (-.52, .80), (-.10, .805), (0, .775), (.10, .805), (.52, .80), (.62, .770), (.72, .80), (1.06, .795), (1.17, .74), (1.20, .58)]
    wob = [1 + m.rnd.uniform(-.016, .016) for _ in range(n)]
    m.grid(lambda u, v: (prof[round(v * 14)][0], cos(TAU * u) * prof[round(v * 14)][1] * wob[round(u * n) % n], .815 + sin(TAU * u) * prof[round(v * 14)][1] * wob[round(u * n) % n]), n, 14, H, along=(0, 0, 1))
    for s in (-1, 1):                                                       # the rolled ends: straw wound up like a snail
        k = 34
        m.raw([(s * 1.185, cos(TAU * i / n) * .60, .815 + sin(TAU * i / n) * .60) for i in range(n)], [tuple(range(n))[::s]], D)
        P = [((.045 + .560 * i / k), TAU * i / k * 3.6 * s) for i in range(k + 1)]
        v = []
        for r, a in P:
            for o, x in ((-.062, 1.187), (-.030, 1.232), (.030, 1.232), (.062, 1.187)):
                v.append((s * x, cos(a) * max(.0, r + o), .815 + sin(a) * max(.0, r + o)))
        m.raw(v, [(4 * i + j, 4 * i + 1 + j, 4 * i + 5 + j, 4 * i + 4 + j) for i in range(k) for j in range(3)], L)
        for x in (.0, .62):
            if x or s > 0:
                m.tube([(s * x, cos(TAU * i / 18) * .786, .815 + sin(TAU * i / 18) * .786) for i in range(18)], .014, '#e8dcb8~plain', 3, soft=False, closed=True)
    for k in range(34):                                                     # loose straws
        a, x = m.rnd.uniform(0, TAU), m.rnd.uniform(-1.12, 1.12)
        p, t = V((x, cos(a) * .79, .815 + sin(a) * .79)), V((m.rnd.uniform(-.3, .3), -sin(a) + cos(a) * .55, cos(a) + sin(a) * .55)).normalized()
        q, w = p + t * m.rnd.uniform(.12, .22), V((.009, 0, 0))
        if q.z > .01 and p.z > .03:
            m.raw([p - w, p + w, q], [(0, 1, 2)], '#ecca6c~plain' if k % 2 else L, True)

# ---------------------------------------------------------------- castle, moon
@place('castle_tower', 2150)
def _(m):
    S, D, L, m.near = '#5a5858~stone', '#474645~stone', '#6f6c6c~stone', .05
    R = lambda z: 1.0 - .036 * z
    turned(m, 0, 0, [(1.075, 0), (1.075, .10), (1.03, .20), (R(.2), .24), (R(1.2), 1.2), (R(2.1), 2.1), (R(2.95), 2.95)], S, 16)
    turned(m, 0, 0, [(R(2.9), 2.90), (.93, 2.96), (.93, 3.04), (.90, 3.10)], L, 16)
    turned(m, 0, 0, [(1.0, 3.22), (1.075, 3.26), (1.075, 3.52), (.90, 3.52), (.90, 3.34), (.0001, 3.34)], L, 16)
    for k in range(16):                                                     # corbels carry the walk
        with around(m, TAU * (k + .5) / 16, .885):
            m.raw([(-.055, 3.02, 0), (.055, 3.02, 0), (.055, 3.16, .10), (-.055, 3.16, .10), (.055, 3.27, .17), (-.055, 3.27, .17), (-.055, 3.27, 0), (.055, 3.27, 0)], [(0, 1, 2, 3), (3, 2, 4, 5), (0, 3, 5, 6), (1, 7, 4, 2)], D)
    for k in range(8):                                                      # battlements with sloping caps
        with m.at(rz=TAU * (k + .5) / 8):
            m.tone = .10
            m.raw([(x, y, z) for z, i in ((3.50, 0), (3.86, 0), (3.87, .012), (3.94, .05)) for x, y in ((.895 - (.02 if z == 3.87 else -i), -.20 + i * .5), (1.075 + (.02 if z == 3.87 else -i), -.225 + i * .5), (1.075 + (.02 if z == 3.87 else -i), .225 - i * .5), (.895 - (.02 if z == 3.87 else -i), .20 - i * .5))],
                  [(4 * j + i, 4 * j + (i + 1) % 4, 4 * j + 4 + (i + 1) % 4, 4 * j + 4 + i) for j in range(3) for i in range(4)] + [(12, 13, 14, 15)], S)
    m.tone = 0
    for k in range(38):                                                     # single stones stand proud of the wall
        z, a = m.rnd.uniform(.32, 2.80), m.rnd.uniform(0, TAU)
        d = abs((a - pi / 2 + pi) % TAU - pi)
        if (z < 1.75 and d < .50) or (1.30 < z < 2.60 and min(abs((a - q + pi) % TAU - pi) for q in (pi / 2, pi / 2 + TAU / 3, pi / 2 - TAU / 3)) < .26):
            continue
        w, h = m.rnd.uniform(.11, .19), m.rnd.uniform(.065, .10)
        m.light = m.rnd.uniform(-.25, .22)
        with around(m, a, R(z) * .985, z):
            cobble(m, [(-w, -h), (w, -h), (w, h), (-w, h)], .045, S, .86)
    m.light = 0
    for k in range(3):                                                      # arrow slits, a fire behind them
        with around(m, pi / 2 + TAU * k / 3, R(2.1) * .985, 2.08):
            rect(m, .13, .52, [(.09, 0), (.08, .060), (.01, .060), (0, .010)], L); pane(m, -.065, -.26, .065, .26, .020, 'G#ff9a3c')
            batten(m, 0, -.26, .26, .020, .035, BLACK); batten(m, .03, -.065, .065, .020, .035, BLACK, True)
    with around(m, pi / 2, .985):                                           # the gate
        n, w, h0 = 6, .30, .86
        arch = lambda r: [(r * cos(pi * k / n), h0 + r * sin(pi * k / n)) for k in range(n + 1)]
        P = [(-w, .06), (w, .06)] + arch(w)
        flat(m, P, .035, '#5b3f28~woody')
        for x in (-.15, 0, .15):
            batten(m, x, .06, h0 + sqrt(w * w - x * x) - .01, .016, .040, '#2b1d12~plain')
        for y in (.30, .80):
            batten(m, y, -w, w, .055, .056, DARK, True); nails(m, [(x, y, .056) for x in (-.22, -.07, .07, .22)], .016, STEEL, (0, 0, 1), .010, 4)
        o, i = arch(w + .13), arch(w)
        for k in range(n):
            m.light = .12 * (-1) ** k
            m.raw([(x, y, z) for z in (0, .085) for x, y in (i[k], o[k], o[k + 1], i[k + 1])], [(4, 5, 6, 7), (0, 4, 7, 3), (1, 2, 6, 5)], L)
        for s in (-1, 1):
            for j in range(3):
                m.light = .12 * (-1) ** j
                x = s * (w + .068)
                plank(m, x, .20 + j * .285, .132 + .03 * (j % 2), .275, .085, L, .012)
        m.light = 0
        m.box(0, .03, 0, .78, .06, .19, L, .010)
        m.tube([(.17 + cos(TAU * k / 8) * .045, .56 + sin(TAU * k / 8) * .045, .060) for k in range(8)], .009, STEEL, 4, soft=False, closed=True)
    for s in (-1, 1):                                                       # torches at the gate
        with around(m, pi / 2 + s * .56, .965, 1.12):
            m.tube([(0, 0, 0), (0, .02, .10), (0, .16, .13)], .018, DARK, 5, soft=False); m.box(0, .13, .09, .07, .07, .08, DARK)
        a = pi / 2 + s * .56
        with m.at(cos(a) * 1.075, sin(a) * 1.075, 1.30, s=.9):
            turned(m, 0, 0, [(.030, 0), (.062, .06), (.040, .14), (.0001, .24)], 'G#ffb347', 6)
    turned(m, 0, 0, [(.030, 3.34), (.022, 4.86), (.045, 4.87), (.0001, 4.90)], '#3f3f46~metal', 5)
    def cloth(u, v):
        return (.02 + u * .80, .075 * sin(u * 5.2) * u, 4.80 - v * .46 - .05 * u)
    c, r = 6, 3
    V0 = [cloth(i / c, j / r) for j in range(r + 1) for i in range(c + 1)]
    V0[(c + 1) * 1 - 1] = cloth(1, 0); V0[2 * (c + 1) - 1] = cloth(.86, 1 / 3); V0[3 * (c + 1) - 1] = cloth(.86, 2 / 3)       # a swallowtail
    m.raw(V0, [(j * (c + 1) + i, (j + 1) * (c + 1) + i, (j + 1) * (c + 1) + i + 1, j * (c + 1) + i + 1) for j in range(r) for i in range(c)], 'T~cloth', True)

@place('moon_base', 4750)
def _(m):
    W, L, O, D, m.near = '#dfe5ee~plain', '#c3ccd9~plain', '#f59e0b~plain', '#39424f~metal', .10
    n = 20
    prof = [(3.40, .10), (3.30, .62), (3.22, 1.10), (2.94, 1.70), (2.46, 2.26), (1.80, 2.70), (.98, 3.00), (.0001, 3.08)]
    turned(m, 0, 0, [(3.66, 0), (3.66, .30), (3.56, .44), (3.42, .46)], L, n)
    turned(m, 0, 0, [(3.675, .12), (3.675, .24)], O, n)
    m.grid(lambda u, v: (cos(TAU * u) * prof[round(v * 7)][0], sin(TAU * u) * prof[round(v * 7)][0], prof[round(v * 7)][1]), n, 7, lambda i, j: L if (i // 2 + j) % 3 == 0 else W)
    for k in range(n // 2):                                                 # ribs over the dome
        a = TAU * k / (n // 2)
        with m.at(rz=a):
            P = [(r + (.035 if r > .5 else 0), z + .030) for r, z in prof[:-1]]
            v = []
            for r, z in P:
                v += [(r - .05, -.055, z - .02), (r, -.040, z), (r, .040, z), (r - .05, .055, z - .02)]
            m.raw(v, [(4 * j + i, 4 * j + i + 1, 4 * j + 5 + i, 4 * j + 4 + i) for j in range(len(P) - 1) for i in range(3)], '#aeb8c8~metal')
            nails(m, [(P[j][0] + .004, 0, P[j][1]) for j in (1, 3)], .028, STEEL, (1, 0, .5), .016, 5)
    for k in range(5):                                                      # round windows in deep frames
        a = TAU * k / 5 + .628 + pi / 2
        with m.at(cos(a) * 2.79, sin(a) * 2.79, 1.93, rx=pi / 2 - .72, rz=a + pi / 2):
            turned(m, 0, 0, [(.50, -.10), (.50, .10), (.45, .15), (.36, .15), (.33, .06)], '#4b5566~metal', 14)
            turned(m, 0, 0, [(.335, .06), (.20, .115), (.0001, .13)], 'G#8be3ff', 14)
            nails(m, [(cos(TAU * i / 8) * .405, sin(TAU * i / 8) * .405, .15) for i in range(8)], .024, STEEL, (0, 0, 1), .014, 4)
            flat(m, [(-.20, .02), (-.10, .16), (-.03, .19), (-.15, .0)], .128, 'G#e6fbff')
    with on(m, 'front', 0, 2.70, 0):                                        # the airlock
        A = arched(1.60, 1.95, .55, 8, 0, .985)
        rings(m, A, [(0, 0), (0, 1.30), (.07, 1.32), (.07, 1.50), (0, 1.54), (-.12, 1.54), (-.14, 1.47)], W, False, (1, 0, 0))
        rings(m, A, [(.012, .42), (.03, .44), (.03, .58), (.012, .60)], O, False, (1, 0, 0))
        P = A(-.14); flat(m, P, 1.47, '#6f7a8b~metal')
        rings(m, arched(1.02, 1.50, .42, 8, 0, .90), [(.05, 1.47), (.05, 1.53), (0, 1.53), (-.02, 1.50)], D, False); flat(m, arched(1.02, 1.50, .42, 8, 0, .90)(-.02), 1.505, L)
        rect(m, .46, .34, [(.05, 1.50), (.04, 1.55), (0, 1.55), (0, 1.52)], D, 0, 1.26); pane(m, -.23, 1.09, .23, 1.43, 1.525, 'G#8be3ff')
        m.tube([(cos(TAU * k / 12) * .15, .74 + sin(TAU * k / 12) * .15, 1.60) for k in range(12)], .022, '#d13b3b~plain', 5, soft=False, closed=True)        # a wheel to lock it
        for k in range(3):
            m.tube([(0, .74, 1.60), (cos(TAU * k / 3 + .5) * .15, .74 + sin(TAU * k / 3 + .5) * .15, 1.60)], .014, STEEL, 4, soft=False)
        m.cyl(0, .74, 1.50, .035, .115, STEEL, 7)
        for k in range(9):                                                  # hazard stripes on the sill
            x = -.49 + k * .11
            flat(m, [(x, .155), (x + .055, .155), (x + .105, .255), (x + .050, .255)], 1.512, '#1d2026~plain' if k % 2 else '#f5b51f~plain')
        m.box(.70, 1.62, 1.50, .10, .16, .06, D, .012); m.box(.70, 1.65, 1.56, .045, .045, .015, 'G#5dff8f'); m.box(.70, 1.585, 1.56, .045, .045, .015, 'G#ff5d5d')
    for s in (-1, 1):
        with on(m, 'right' if s > 0 else 'left', 0, .80, 0):
            letters(m, '07', s * 3.62, 1.05, .52, '#39424f~plain', .012, .2)
            rect(m, .50, .34, [(.03, 0), (.03, .05), (-.02, .06), (-.04, .03)], L, s * 3.62, .48, (False, True))
    m.sharp = True
    for k in range(3):                                                      # steps up to the hatch
        m.box(0, 4.20 + k * .05, .02 + (2 - k) * .055, 1.05, .10, .05, D)
    m.sharp = False
    m.box(0, 4.24, 0, 1.20, .20, .06, L, .015)
    turned(m, 0, 0, [(.62, 2.98), (.62, 3.16), (.54, 3.24), (.22, 3.26)], L, 14)
    turned(m, 0, 0, [(.16, 3.24), (.085, 3.40), (.075, 5.30), (.13, 5.36), (.13, 5.50), (.05, 5.56)], '#94a3b8~metal', 8)
    for k in range(3):                                                      # stays of the mast
        a = TAU * k / 3 + .4
        m.tube([(cos(a) * 1.55, sin(a) * 1.55, 2.80), (cos(a) * .07, sin(a) * .07, 4.70)], .014, STEEL, 3, soft=False)
        m.box(cos(a) * 1.55, sin(a) * 1.55, 2.72, .12, .12, .12, D, rz=a)
    with m.at(0, .10, 5.55, rx=-.95):                                        # the dish
        turned(m, 0, 0, [(.10, -.12), (.14, 0), (.52, .13), (.92, .40), (.95, .43), (.90, .43), (.50, .175), (.0001, .05)], '#eef2f7~plain', 18)
        for k in range(3):
            a = TAU * k / 3 + .5
            m.tube([(cos(a) * .80, sin(a) * .80, .36), (0, 0, .92)], .014, STEEL, 4, soft=False)
        turned(m, 0, 0, [(.05, .82), (.075, .90), (.055, 1.0), (.0001, 1.02)], O, 8)
    m.cyl(.30, -.16, 3.24, .018, 3.10, STEEL, 5); m.ball(.30, -.16, 6.42, .075, 'G#ff5d5d', 1)
    for (x, y), c in (((2.98, -2.86), '#e8edf4~plain'), ((2.36, -3.26), O)):  # air tanks at the back
        turned(m, x, y, [(.0001, .16), (.20, .20), (.30, .34), (.30, 1.34), (.20, 1.48), (.07, 1.52), (.07, 1.62), (.0001, 1.63)], c, 12)
        for z in (.46, 1.22):
            turned(m, x, y, [(.300, z - .03), (.318, z), (.300, z + .03)], D, 12)
        for q in range(3):
            m.box(x + cos(q * TAU / 3) * .24, y + sin(q * TAU / 3) * .24, 0, .05, .05, .32, D)
    m.tube([(2.98, -2.86, 1.60), (2.98, -2.70, 1.72), (2.60, -2.40, 1.72), (2.18, -2.00, 1.62)], .035, STEEL, 6, 2)
    with m.at(-2.80, -2.86, 0, rz=.62):                                      # a solar panel on its stand
        m.cyl(0, 0, 0, .05, 1.10, D, 6); m.box(0, 0, 0, .50, .50, .05, D)
        with m.at(0, 0, 1.12, rx=.60):
            m.box(0, 0, 0, 1.50, .92, .045, D, .01)
            for a in range(4):
                for b in range(2):
                    with m.at(-.54 + a * .36, -.215 + b * .43, .047):
                        m.raw([(-.165, -.20, 0), (.165, -.20, 0), (.165, .20, 0), (-.165, .20, 0)], [(0, 1, 2, 3)], 'S#1f3f86' if (a + b) % 2 else 'S#2a55a8')
    for a, w in ((2.2, .50), (4.05, .50), (5.4, .50)):                       # cabinets with vents round the foot
        with around(m, a, 3.40, .80):
            m.box(0, 0, 0, w, .52, .22, L, .02)
            for k in range(4):
                batten(m, -.15 + k * .10, -w * .36, w * .36, .045, .235, D, True)

# ---------------------------------------------------------------- lights
@place('lamp', 690)
def _(m):                                                                   # a street lamp, its arm to +X
    P, D, m.near = '#3f4756~metal', '#2b303c~metal', .06
    turned(m, 0, 0, [(.205, 0), (.205, .04), (.150, .08), (.135, .70), (.105, .78), (.080, .84)], D, 8)
    turned(m, 0, 0, [(.080, .84), (.070, 3.0), (.058, 5.10)], P, 8)
    for z in (2.7, 5.06):
        turned(m, 0, 0, [(.074, z - .05), (.088, z - .03), (.088, z + .03), (.066, z + .05)], D, 8)
    with around(m, 0, .128, .40):                                           # the service door
        plank(m, 0, 0, .13, .34, .022, '#4b5464~metal', .008); m.box(.035, .02, .02, .022, .034, .010, STEEL)
    for k in range(4):
        a = TAU * (k + .5) / 4
        turned(m, cos(a) * .172, sin(a) * .172, [(.022, .03), (.022, .075), (.0001, .085)], STEEL, 5)
    m.tube([(0, 0, 5.08), (.02, 0, 5.42), (.16, 0, 5.74), (.44, 0, 5.92), (.80, 0, 5.965)], [.056, .052, .046, .042, .040], P, 7, 2)
    m.tube([(.03, 0, 5.20), (.20, 0, 5.48), (.34, 0, 5.86)], .016, D, 4, 2)
    old, m.sharp = m.sharp, True
    prof = [(.60, .055, 5.93, 5.99), (.74, .150, 5.885, 6.03), (1.02, .185, 5.875, 6.06), (1.30, .170, 5.88, 6.04), (1.45, .100, 5.905, 5.985)]
    v = []
    for x, w, lo, hi in prof:
        v += [(x, -w, lo), (x, w, lo), (x, w, mix(lo, hi, .55)), (x, w * .55, hi), (x, -w * .55, hi), (x, -w, mix(lo, hi, .55))]
    n = len(prof)
    m.raw(v, [(6 * j + i, 6 * j + 6 + i, 6 * j + 6 + (i + 1) % 6, 6 * j + (i + 1) % 6)[::-1] for j in range(n - 1) for i in range(6)] + [(0, 1, 2, 3, 4, 5)[::-1], tuple(range(6 * n - 6, 6 * n))], D)
    for k in range(5):                                                      # cooling fins, the sensor
        m.raw([(.84 + k * .085, -.115, 6.045), (.84 + k * .085, .115, 6.045), (.84 + k * .085, .100, 6.085), (.84 + k * .085, -.100, 6.085)], [(0, 1, 2, 3)], '#4b5464~metal', True)
    turned(m, .74, 0, [(.034, 6.02), (.034, 6.06), (.0001, 6.075)], '#9fb3c8~plain', 6)
    m.box(1.06, 0, 5.862, .62, .27, .022, '#1a1e27~plain'); m.box(1.06, 0, 5.852, .56, .22, .014, 'G#ffeebf')
    m.sharp = old

@place('pole_light', 1500)
def _(m):                                                                   # a work light: two floodlights on a mast
    P, D, Y, m.near = '#475569~metal', '#2b3442~metal', '#e0a526~plain', .05
    m.box(0, 0, 0, .50, .50, .06, D, .012)
    for a in (-1, 1):
        for b in (-1, 1):
            turned(m, a * .19, b * .19, [(.026, .055), (.026, .095), (.0001, .105)], STEEL, 6)
            m.raw([(a * .06, b * .06, .06), (a * .20, b * .20, .06), (a * .06, b * .06, .30)], [(0, 1, 2)], P, True)      # gussets
    turned(m, 0, 0, [(.115, .06), (.105, 2.6)], P, 10); turned(m, 0, 0, [(.085, 2.6), (.080, 5.44), (.0001, 5.46)], P, 10)
    turned(m, 0, 0, [(.106, 2.46), (.130, 2.49), (.130, 2.62), (.088, 2.66)], D, 10)
    for k in range(4):                                                      # bands to be seen by
        turned(m, 0, 0, [(.114, .80 + k * .14), (.1135, .80 + k * .14 + .07)], Y if k % 2 == 0 else '#1b1e25~plain', 10)
    m.tube([(.13, 0, 2.55), (.19, 0, 2.55), (.22, 0, 2.50)], .015, STEEL, 5, soft=False); m.ball(.225, 0, 2.48, .026, '#d13b3b~plain', 0)      # crank of the winch
    m.box(0, -.135, 1.02, .24, .11, .34, '#39424f~metal', .012)             # switch box, cable up the mast
    with on(m, 'back', 0, .190, 0):
        plank(m, 0, 1.19, .19, .28, .012, '#566274~metal', .005); flat(m, [(a * .055, 1.20 + b * .055) for a, b in BOLT], .0135, '#f5c542~plain')
    m.tube([(.03, -.11, 1.36), (.05, -.10, 2.0), (.04, -.105, 2.9), (.05, -.095, 3.9), (.02, -.09, 5.20), (.10, -.06, 5.40)], .012, '#15171c~plain', 4, 2, soft=False)
    m.box(0, 0, 5.40, 1.22, .10, .09, D, .014)
    for s in (-1, 1):
        m.tube([(s * .08, 0, 5.02), (s * .42, 0, 5.40)], .020, D, 5, soft=False)
        x = s * .40
        for q in (-1, 1):                                                   # the yoke
            m.box(x + q * .235, 0, 5.36, .018, .060, .24, D)
        with m.at(x, .015, 5.52, rx=-.16):
            old, m.sharp = m.sharp, True
            m.raw([(a * w, y, b * h) for y, w, h in ((-.16, .13, .085), (-.10, .20, .135), (.10, .22, .150), (.13, .22, .150)) for a, b in LIMP],
                  [(4 * j + i, 4 * j + (i + 1) % 4, 4 * j + 4 + (i + 1) % 4, 4 * j + 4 + i)[::-1] for j in range(3) for i in range(4)] + [(0, 1, 2, 3)], '#1f2937~metal')
            with on(m, 'front', 0, .130, 0):
                rect(m, .40, .26, [(.02, 0), (.02, .016), (0, .016), (-.03, -.03)], '#3d4757~metal'); pane(m, -.170, -.10, .170, .10, -.030, 'S#e7efff')
                for a in range(4):
                    for b in range(3):                                      # the lamp's cells
                        turned(m, -.1275 + a * .085, -.066 + b * .066, [(.028, -.028), (.0001, -.018)], 'S#fffbe8', 5)
                for a in (-1, 0, 1):
                    batten(m, a * .10, -.13, .13, .010, .018, STEEL)
            with on(m, 'back', 0, .10, 0):
                for a in range(6):
                    m.raw([(-.15 + a * .06, -.11, .0), (-.15 + a * .06, .11, .0), (-.13 + a * .052, .075, .075), (-.13 + a * .052, -.075, .075)], [(0, 1, 2, 3)], '#39424f~metal', True)
            m.sharp = old

# ---------------------------------------------------------------- crates and barrels
SIDES = [('front', 0), ('right', 0), ('back', 0), ('left', 0)]

def crate(name, body, edge, tris=1480):
    @place(name, tris)
    def _(m):
        m.near, old = .03, m.sharp
        m.box(0, 0, .03, .90, .90, .94, '#241a12~plain')
        def face(side, k):
            n = 5
            for i in range(n):                                              # boards with a gap between them
                m.light = m.rnd.uniform(-.16, .12)
                y = -.415 + (i + .5) * .83 / n
                a, b = m.rnd.uniform(-.004, .004), m.rnd.uniform(-.004, .004)
                plank(m, 0, y, .84, .83 / n - .012, .022 + a, body, .006, z=.0, wall=False)
            m.light = 0
            for s in (-1, 1):
                plank(m, s * .440, 0, .118, 1.0 if k < 4 else .764, .048, edge, .010)
                plank(m, 0, s * .440, .764 if k < 4 else .900, .118, .048 if k < 4 else .0479, edge, .010)
            if k < 4:
                t = 1 if k % 2 else -1
                beam(m, (-.375, -.375 * t), (.375, .375 * t), .112, .044, edge, e=.009)
            nails(m, [(a * .440, b * y, .048) for a in (-1, 1) for b in (-1, 1) for y in (.455, .395, .12)], .010, STEEL, (0, 0, 1), .004, 4)
        for k, (side, _) in enumerate(SIDES):
            with on(m, side, 0, .452, .5):
                face(side, k)
            for s in (-1, 1):                                               # steel straps bent round the corners
                with on(m, side, 0, .4995, .5):
                    m.light = 0
                    pane(m, s * .5 if s < 0 else .36, .30, -.36 if s < 0 else .5, .345, .0012, '#59626f~metal'); pane(m, s * .5 if s < 0 else .36, -.345, -.36 if s < 0 else .5, -.30, .0012, '#59626f~metal')
        with m.at(0, 0, .952):
            face('top', 4)
        m.raw([(-.452, -.452, .004), (-.452, .452, .004), (.452, .452, .004), (.452, -.452, .004)], [(0, 1, 2, 3)], edge)
        m.sharp = old

crate('crate', '#a8743c~wood', '#7a4f26~wood')
crate('crate_tint', 'T~wood', '#3f3a36~wood')

@place('crate_supply', 1660)
def _(m):                                                                   # an army case: ribbed shell, latches, stencils
    A, B, D, m.near = '#4d5b3a~metal', '#5b6a45~metal', '#2f3a26~metal', .03
    rect(m, .93, .93, [(-.05, .0), (0, .025), (0, .640)], A, cap=(True, False)); rect(m, .93, .93, [(0, .665), (0, .965), (-.03, .990), (-.05, .995)], A, cap=(False, True))
    rect(m, .93, .93, [(0, .630), (.022, .636), (.022, .650), (.010, .652), (.022, .654), (.022, .670), (0, .676)], D)
    for a in (-1, 1):
        for b in (-1, 1):                                                   # rubber corners
            for z in (.0, .86):
                m.box(a * .43, b * .43, z, .14, .14, .14, '#23281d~plain', .024)
    for k, side in enumerate(('front', 'right', 'back', 'left')):
        with on(m, side, 0, .465, 0):
            for x in (-.30, .30):                                           # pressed ribs
                rect(m, .070, .46, [(.022, 0), (.010, .020), (0, .022)], B, x, .325, (False, True), (0, 1, 0)); rect(m, .070, .15, [(.022, 0), (.010, .020), (0, .022)], B, x, .800, (False, True), (0, 1, 0))
            if k % 2 == 0:
                for x in (-.165, .165):                                     # latches
                    m.box(x, .600, .018, .062, .090, .012, STEEL, .004); m.box(x, .690, .018, .050, .060, .016, STEEL, .004); m.tube([(x - .020, .590, .028), (x - .020, .700, .038), (x + .020, .700, .038), (x + .020, .590, .028)], .006, CHROME, 4, soft=False)
                pane(m, -.205, .215, .205, .465, .002, '#e5e7eb~plain'); pane(m, -.205, .285, .205, .330, .003, '#dc2626~plain')
                letters(m, '7-42', .060, .402, .072, '#1f2a18~plain', .003, .2)
                flat(m, [(-.150 + cos(pi / 2 + TAU * j / 10) * (.042 if j % 2 == 0 else .018), .402 + sin(pi / 2 + TAU * j / 10) * (.042 if j % 2 == 0 else .018)) for j in range(10)], .003, '#1f2a18~plain')
                for x in (-.150, -.05, .05, .150):
                    pane(m, x - .030, .240, x + .030, .262, .003, '#1f2a18~plain')
            else:                                                           # a handle in its recess
                rect(m, .300, .150, [(.024, 0), (.018, .014), (.004, .014), (0, -.012)], D, 0, .390); pane(m, -.15, .315, .15, .465, .002, '#1d2416~plain')
                m.tube([(-.125, .420, .006), (-.115, .420, .034), (.115, .420, .034), (.125, .420, .006)], .013, '#1b1e17~plain', 6, soft=False)
    with m.at(0, 0, .995):
        for x in (-.22, .22):
            rect(m, .085, .60, [(.022, -.002), (.010, .005), (0, .005)], B, x, 0, (False, True), (0, 1, 0))
        flat(m, [(cos(pi / 2 + TAU * j / 10) * (.110 if j % 2 == 0 else .045), sin(pi / 2 + TAU * j / 10) * (.110 if j % 2 == 0 else .045)) for j in range(10)], .0015, '#dfe3d6~plain')

@place('barrel', 900)
def _(m):                                                                   # an oil drum
    T, m.near = 'T~metal', .03
    n = 18
    turned(m, 0, 0, [(.355, .022), (.372, 0), (.393, .006), (.393, .024), (.376, .040), (.376, .300), (.392, .318), (.392, .338), (.376, .356), (.376, .644), (.392, .662), (.392, .682), (.376, .700), (.376, .960), (.393, .976), (.393, .994), (.374, 1.0), (.358, .982), (.350, .962), (.0001, .962)], T, n)
    for z0, z1, c in ((.395, .605, '#f4f1e8~plain'),):                       # a label half round, a warning in it
        a0, a1, k = pi / 2 - .62, pi / 2 + .62, 6
        P = [(cos(mix(a0, a1, i / k)) * .3785, sin(mix(a0, a1, i / k)) * .3785) for i in range(k + 1)]
        m.raw([(x, y, z) for z in (z0, z1) for x, y in P], [(i, i + 1, k + 2 + i, k + 1 + i) for i in range(k)], c)
    with around(m, pi / 2, .381, .5):
        for r, c, z in ((.088, '#1b1e25~plain', .0), (.074, '#f5b51f~plain', .001)):
            flat(m, [(0, -r), (r, 0), (0, r), (-r, 0)], z, c)
        S = [(-.016, -.044), (.018, -.040), (.034, -.012), (.022, .012), (.026, .034), (.006, .020), (-.002, .050), (-.024, .016), (-.034, -.016)]
        flat(m, S, .002, '#1b1e25~plain')
    turned(m, .20, .06, [(.062, .960), (.062, .976), (.050, .982), (.046, .992), (.0001, .992)], STEEL, 9); m.box(.20, .06, .990, .070, .016, .010, '#6b7280~metal')
    turned(m, -.17, -.14, [(.034, .960), (.034, .980), (.0001, .984)], STEEL, 7)
    m.sharp = True
    m.box(-.342, -.160, .956, .070, .050, .036, STEEL, rz=.45); m.cyl(-.352, -.166, .974, .010, .12, '#6b7280~metal', 5, axis='y')      # bolt of the clamping ring
    m.sharp = False

@place('wood_barrel', 1280)
def _(m):
    W, I, m.near = '#7a4f2b~woody', '#4b5563~metal', .02
    n = 16
    prof = [(.325, 0), (.372, .13), (.418, .32), (.432, .50), (.418, .68), (.372, .87), (.325, 1.0)]
    for k in range(n):                                                      # staves, each with rounded edges
        a, w = TAU * k / n, pi / n
        m.light = m.rnd.uniform(-.18, .14)
        v = []
        for r, z in prof:
            v += [(cos(a + t * w) * r * c, sin(a + t * w) * r * c, z) for t, c in ((-1, .975), (-.78, 1.0), (.78, 1.0), (1, .975))]
        m.raw(v, [(4 * j + i, 4 * j + i + 1, 4 * j + 5 + i, 4 * j + 4 + i) for j in range(6) for i in range(3)], W)
        t = [(cos(a + u * w) * r, sin(a + u * w) * r, z) for r, z in ((.325, 1.0), (.292, 1.0), (.292, .955)) for u in (-1, 1)]
        m.raw(t, [(0, 1, 3, 2), (2, 3, 5, 4)], W)
    m.light = 0
    turned(m, 0, 0, [(.0001, .02), (.325, .0)], '#3f2a18~plain', n)
    for k in range(5):                                                      # the lid's boards
        x0, x1 = -.292 + k * .1168, -.292 + (k + 1) * .1168
        h = lambda x: sqrt(max(0, .294 ** 2 - x * x))
        m.light = m.rnd.uniform(-.14, .12)
        m.raw([(x0 + .003, -h(x0), .955), (x1 - .003, -h(x1), .955), (x1 - .003, h(x1), .955), (x0 + .003, h(x0), .955)], [(0, 1, 2, 3)], '#8a5c33~woodz')
    m.light = 0
    for z, r, t in ((.085, .358, .030), (.265, .407, .034), (.735, .407, .034), (.915, .358, .030)):         # iron hoops
        d = .020 if z < .5 else -.020
        turned(m, 0, 0, [(r - d * .4, z - t), (r + .014 - d * .6, z - t), (r + .014 + d * .6, z + t), (r + d * .4, z + t)], I, n)
        with around(m, pi / 2 + z, r + .013, z):
            nails(m, [(-.026, 0, 0), (.026, 0, 0)], .013, STEEL, (0, 0, 1), .009, 5)
    with around(m, pi / 2, .424, .5):                                       # bung and brand
        turned(m, 0, 0, [(.044, 0), (.040, .022), (.0001, .026)], '#c9a06a~plain', 9)

# ---------------------------------------------------------------- yard
def ribbed(m, x0, x1, y0, y1, n, depth, mat, flat=.30, under=None):
    """a corrugated sheet on a side: n folds that go in by depth; under: material of its other face"""
    p, P = (x1 - x0) / n, []
    for i in range(n):
        x = x0 + i * p
        P += [(x, 0), (x + p * flat, 0), (x + p * .5, -depth), (x + p * (.5 + flat), -depth)]
    P.append((x1, 0))
    k = len(P)
    m.raw([(x, y, z) for y in (y0, y1) for x, z in P], [(i, i + 1, i + 1 + k, i + k) for i in range(k - 1)], mat)
    if under:
        m.raw([(x, y, z - .012) for y in (y0, y1) for x, z in P], [(i + k, i + 1 + k, i + 1, i) for i in range(k - 1)], under)

def soft(w, d, r, n=3):
    """outline(out) of a w x d plate whose corners have the radius r"""
    def g(o):
        R, P = max(r + o, .001), []
        for k, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            P += [(a * (w / 2 - r) + cos(pi + pi / 2 * (k + i / n)) * R, b * (d / 2 - r) + sin(pi + pi / 2 * (k + i / n)) * R) for i in range(n + 1)]
        return P
    return g

def round_text(m, text, a, r, z, s, mat, step, w=.22):
    """letters round a tank, the middle one at compass angle a"""
    for k, ch in enumerate(text):
        with around(m, a + (k - (len(text) - 1) / 2) * step, r, z):
            letters(m, ch, 0, 0, s, mat, 0, w)

@place('container', 2400)
def _(m):
    T, F, W, m.near = 'T~metal', '#3f3f46~metal', '#e9ebef~plain', .05
    old, m.sharp = m.sharp, True
    for side in ('front', 'back'):
        with on(m, side, 0, 1.165, 0):
            ribbed(m, -2.85, 2.85, .165, 2.375, 20, .052, T)
            s = 1 if side == 'front' else -1
            for x in (-1.42, 1.42):                                         # fork pockets
                pane(m, x - .20, .045, x + .20, .135, .0265, '#101114~plain')
            plank(m, 1.35, 1.72, 2.36, .56, .012, W, .004)                  # the shipping line's plate and the number
            letters(m, 'SEALOFT', 1.35, 1.72, .36, T, .0125, .24)
            plank(m, -2.05, 2.08, 1.00, .30, .012, W, .004); letters(m, '204 713', -2.05, 2.08, .17, '#1d2026~plain', .0125, .2)
            for x in (-2.55, 2.55):                                         # vents
                plank(m, x, 2.22, .22, .13, .030, T, .008)
                for k in range(3):
                    batten(m, 2.185 + k * .035, x - .085, x + .085, .014, .036, '#17181c~plain', True)
    with on(m, 'left', 0, 2.965, 0):
        ribbed(m, -1.045, 1.045, .165, 2.375, 7, .052, T); plank(m, -.52, 1.95, .74, .30, .012, W, .004); letters(m, '204 713', -.52, 1.95, .13, '#1d2026~plain', .0125, .2)
    with m.at(0, 0, 2.470):
        ribbed(m, -2.86, 2.86, -1.08, 1.08, 15, .040, T, .38)
    m.raw([(-2.9, -1.1, .05), (-2.9, 1.1, .05), (2.9, 1.1, .05), (2.9, -1.1, .05)], [(0, 1, 2, 3)], '#3a2a1c~woody')
    for a in (-1, 1):
        for b in (-1, 1):
            m.box(a * 2.925, b * 1.125, .11, .13, .13, 2.28, F)             # corner posts and their castings
            for z in (0, 2.38):
                m.box(a * 2.91, b * 1.11, z, .18, .18, .12, '#5a5a63~metal')
                for side, u in (('front' if b > 0 else 'back', -a * b * 2.91), ('right' if a > 0 else 'left', a * b * 1.11)):
                    with on(m, side, 0, 1.2005 if side in ('front', 'back') else 3.0005, z + .06):
                        flat(m, [(u + x * (1 if side in ('front', 'left') else 1), y) for x, y in ((-.045, -.018), (-.025, -.032), (.025, -.032), (.045, -.018), (.045, .018), (.025, .032), (-.025, .032), (-.045, .018))], 0, '#0d0e11~plain')
        m.box(0, a * 1.145, .02, 5.66, .09, .145, F); m.box(0, a * 1.145, 2.375, 5.66, .09, .105, F)
        m.box(a * 2.945, 0, .02, .09, 2.06, .145, F); m.box(a * 2.945, 0, 2.375, .09, 2.06, .105, F)
    with on(m, 'right', 0, 2.900, 0):                                       # the doors
        for s in (-1, 1):
            rect(m, 1.030, 2.205, [(0, 0), (0, .030), (-.012, .040), (-.075, .040), (-.095, .018)], T, s * .520, 1.270, (False, True), (0, 1, 0))
            for y, h in ((.555, .46), (1.270, .68), (1.985, .46)):
                rect(m, .74, h, [(.030, .018), (0, .038), (-.02, .038)], T, s * .520, y, (False, True), (0, 1, 0))
            batten(m, s * 1.040, .170, 2.370, .030, .046, '#15161a~plain')     # rubber seals
            for q in (-1, 1):                                               # locking rods with their brackets and handles
                x = s * .520 + q * .270
                m.cyl(x, 1.27, .066, .018, 2.33, STEEL, 7, axis='y')
                for y in (.155, .90, 1.66, 2.385):
                    plank(m, x, y, .085, .070, .092, '#83899a~metal', .012, wall=True)
                beam(m, (x, 1.12), (x + s * .20 * (1 if q * s < 0 else -1), 1.075), .034, .020, '#9aa1b0~metal', .080, .004)
                plank(m, x + s * .20 * (1 if q * s < 0 else -1), 1.075, .075, .095, .088, '#83899a~metal', .010)
            for y in (.34, .92, 1.62, 2.20):
                plank(m, s * 1.030, y, .110, .100, .060, '#5a5a63~metal', .010)
        plank(m, .525, 2.02, .60, .26, .044, W, .002); letters(m, '204 713', .525, 2.055, .105, '#1d2026~plain', .0445, .2)
        for k in range(3):
            batten(m, 1.965 - k * .026, .27, .27 + (.50, .36, .44)[k], .010, .0455, '#4b5563~plain', True)
        flat(m, [(-.525, 1.88), (-.425, 1.98), (-.525, 2.08), (-.625, 1.98)], .0405, '#1d2026~plain'); flat(m, [(-.525, 1.895), (-.440, 1.98), (-.525, 2.065), (-.610, 1.98)], .0415, '#f5b51f~plain'); flat(m, [(a * .036 - .525, b * .045 + 1.985) for a, b in BOLT], .0425, '#1d2026~plain')
    m.sharp = old

@place('tank', 2500)
def _(m):                                                                   # a fuel tank on its ring, ladder at -X
    W, R, D, m.near, n = '#e5e7eb~metal', '#dc2626~metal', '#475569~metal', .05, 26
    turned(m, 0, 0, [(1.055, 0), (1.055, .070), (1.010, .075)], '#5b6472~metal', n)
    turned(m, 0, 0, [(1.0, .06), (1.032, .11), (1.032, .545), (1.040, .550), (1.040, .560), (1.032, .565), (1.032, 1.075), (1.040, 1.080), (1.040, 1.090), (1.032, 1.095), (1.032, 1.52), (1.018, 1.585), (.960, 1.640), (.70, 1.715), (.30, 1.760), (.0001, 1.770)], W, n)
    turned(m, 0, 0, [(1.034, .640), (1.0365, .642), (1.0365, .880), (1.034, .882)], R, n); turned(m, 0, 0, [(1.034, .905), (1.0365, .907), (1.0365, .935), (1.034, .937)], R, n)
    round_text(m, 'FUEL', pi / 2, 1.0385, 1.30, .27, '#1d2026~plain', .20, .24)
    round_text(m, 'T-04', pi / 2, 1.0375, .762, .155, '#ffffff~plain', .125, .24)
    with around(m, pi / 2 - .62, 1.036, 1.30):                              # the warning
        for r, c, z in ((.150, '#1d2026~plain', .004), (.130, '#f5b51f~plain', .006)):
            flat(m, [(0, -r), (r, 0), (0, r), (-r, 0)], z, c)
        flat(m, [(a * 1.75, b * 1.75) for a, b in ((-.016, -.044), (.018, -.040), (.034, -.012), (.022, .012), (.026, .034), (.006, .020), (-.002, .050), (-.024, .016), (-.034, -.016))], .008, '#1d2026~plain')
    with around(m, pi / 2 - .62, 1.030, .30):                               # outlet: flange, pipe, valve with a red wheel
        turned(m, 0, 0, [(.115, 0), (.115, .030), (.060, .034), (.060, .040)], D, 12)
        nails(m, [(cos(TAU * k / 6) * .088, sin(TAU * k / 6) * .088, .030) for k in range(6)], .014, STEEL, (0, 0, 1), .010, 5)
    a = pi / 2 - .62
    P = lambda r, z: (cos(a) * r, sin(a) * r, z)
    m.tube([P(.99, .300), P(1.045, .300)], .050, D, 8, soft=False)
    with around(m, pi / 2 + .60, 1.034, .62):                               # gauge glass
        plank(m, 0, 0, .110, .72, .016, '#39424f~metal', .005); pane(m, -.030, -.31, .030, .31, .0165, '#0f141c~plain'); pane(m, -.022, -.30, .022, .09, .0175, 'G#ffb347')
        for k in range(7):
            pane(m, .030, -.285 + k * .095, .046, -.277 + k * .095, .0165, '#e9ebef~plain')
    m.sharp = True
    for y in (-.19, .19):                                                   # the ladder
        m.box(-1.080, y, .0, .034, .030, 1.93, D)
        for z in (.32, 1.42):
            m.box(-1.045, y, z, .060, .028, .028, D)
        m.tube([(-1.080, y, 1.92), (-1.040, y, 1.945), (-.90, y, 1.940), (-.84, y, 1.88), (-.84, y, 1.66)], .015, D, 5, soft=False)
    for k in range(7):
        m.cyl(-1.080, 0, .16 + k * .255, .013, .38, STEEL, 5, axis='y')
    m.sharp = False
    turned(m, .34, .26, [(.215, 1.690), (.215, 1.800), (.245, 1.806), (.245, 1.836), (.225, 1.846), (.0001, 1.862)], '#8b95a5~metal', 14)      # manhole, breather, a cap to fill it
    nails(m, [(.34 + cos(TAU * k / 8) * .228, .26 + sin(TAU * k / 8) * .228, 1.836) for k in range(8)], .016, STEEL, (0, 0, 1), .012, 5)
    m.tube([(.34 + cos(TAU * k / 10) * .10, .26 + sin(TAU * k / 10) * .10, 1.915) for k in range(10)], .013, R, 5, soft=False, closed=True); m.cyl(.34, .26, 1.85, .016, .070, STEEL, 6)
    for k in range(2):
        m.tube([(.34 + cos(pi * k / 2 + .3) * .10, .26 + sin(pi * k / 2 + .3) * .10, 1.915), (.34 - cos(pi * k / 2 + .3) * .10, .26 - sin(pi * k / 2 + .3) * .10, 1.915)], .008, R, 4, soft=False)
    turned(m, -.30, -.42, [(.048, 1.68), (.048, 1.860), (.105, 1.862), (.112, 1.885), (.060, 1.935), (.0001, 1.950)], D, 9)
    turned(m, -.36, .40, [(.075, 1.68), (.075, 1.790), (.095, 1.792), (.095, 1.840), (.0001, 1.848)], R, 10)
    for k in range(3):                                                      # eyes to lift it by
        q = TAU * k / 3 + .9
        m.tube([(cos(q) * .88 + sin(q) * t * .05, sin(q) * .88 - cos(q) * t * .05, z) for t, z in ((-1, 1.655), (-1, 1.72), (0, 1.755), (1, 1.72), (1, 1.655))], .014, D, 4, soft=False)

@place('tyres', 2580)
def _(m):                                                                   # three tyres stacked and bolted, the middle one painted
    half = [(.300, .080), (.332, .166), (.395, .185), (.470, .184), (.535, .165), (.590, .118), (.590, .030), (.574, .022)]
    prof = [(r, -h) for r, h in half] + [(r, h) for r, h in half[::-1]]
    n, k, m.near, m.whole = 20, len(prof), .012, True
    for z, c, a in ((.187, '#17181c~plain', .06), (.550, 'TR~plain', .20), (.913, '#17181c~plain', -.04)):
        with m.at(m.rnd.uniform(-.008, .008), m.rnd.uniform(-.008, .008), z, rz=a, s=.988):
            m.grid(lambda u, v: (cos(TAU * u) * prof[round(v * (k - 1))][0], sin(TAU * u) * prof[round(v * (k - 1))][0], prof[round(v * (k - 1))][1]), n, k - 1, c)
            turned(m, 0, 0, [(.302, .080), (.302, -.080)], '#0c0d10~plain', n)
            for i in range(n):                                              # cuts across the tread and the shoulders
                for s in (-1, 1):
                    b = TAU * i / n
                    P = [(.5915, .026, 0), (.5915, .118, .040), (.580, .1295, .046)]
                    m.raw([(cos(b + s * (t + e)) * r, sin(b + s * (t + e)) * r, s * h) for r, h, t in P for e in (-.018, .018)], [(2 * q, 2 * q + 1, 2 * q + 3, 2 * q + 2)for q in range(2)], '#060709~plain')
    for k in range(3):                                                      # straps through the stack
        q = TAU * k / 3 + .4
        m.tube([(cos(q) * .36, sin(q) * .36, 1.095), (cos(q) * .275, sin(q) * .275, 1.075), (cos(q) * .275, sin(q) * .275, .04)], .014, STEEL, 4, 1, soft=False)

@place('cone_marker', 700)
def _(m):
    m.whole = True
    O, W, m.near = '#f97316~plain', 'S#f8fafc~plain', .02
    rings(m, soft(.56, .56, .08), [(-.008, 0), (0, .012), (0, .038), (-.014, .052)], '#20242c~plain')
    turned(m, 0, 0, [(.218, .050), (.222, .066), (.196, .074), (.180, .115), (.150, .240)], O, 14)
    turned(m, 0, 0, [(.1525, .240), (.1525, .242), (.1195, .372), (.117, .372)], W, 14)
    turned(m, 0, 0, [(.117, .370), (.100, .440)], O, 14)
    turned(m, 0, 0, [(.1025, .440), (.1025, .442), (.0845, .512), (.082, .512)], W, 14)
    turned(m, 0, 0, [(.082, .510), (.050, .636), (.050, .652), (.042, .660), (.032, .652), (.030, .600), (.0001, .590)], O, 14)

@place('arrow_sign', 680)
def _(m):                                                                   # chevrons to +X, seen from +Y
    B, L, m.near = '#111827~plain', '#4b5563~metal', .04
    old, m.sharp = m.sharp, True
    for x in (-1.0, 1.0):
        turned(m, x, -.045, [(.105, 0), (.105, .035), (.064, .040), (.056, 2.96), (.0001, 2.985)], L, 8)
        for a in range(4):
            q = TAU * (a + .5) / 4
            turned(m, x + cos(q) * .083, -.045 + sin(q) * .060, [(.016, .03), (.016, .055), (.0001, .06)], STEEL, 4)
        for z in (2.02, 2.80):                                              # clamps that hold the board
            m.box(x, -.045, z, .150, .130, .050, '#6b7280~metal')
    with on(m, 'front', 0, 0, 2.475):
        O = soft(2.90, 1.15, .10)
        rings(m, O, [(-.012, .020), (0, .030), (0, .078), (-.010, .086), (-.045, .086), (-.050, .072)], '#c9ced8~metal', False, (1, 0, 0)); flat(m, O(-.050), .072, B)
        m.raw([(x, y, .020) for x, y in O(-.012)][::-1], [tuple(range(len(O(0))))], '#39424f~metal')
        for k in range(3):
            x = .92 - k * .90
            c = [(x + .28, -.42), (x - .06, -.42), (x - .42, 0), (x - .06, .42), (x + .28, .42), (x - .08, 0)]
            m.raw([(a, b, .0735) for a, b in c] , [(0, 5, 2, 1), (5, 4, 3, 2)], 'G#ffcf33')
        nails(m, [(a * 1.35, b * .48, .072) for a in (-1, 1) for b in (-1, 1)] + [(0, -.50, .072), (0, .50, .072)], .024, STEEL, (0, 0, 1), .014, 6)
        for y in (-.36, .36):
            m.box(0, y - .025, -.004, 2.5, .050, .026, L)                    # rails behind the board
    m.sharp = old

@place('gate', 2000)
def _(m):                                                                   # one leaf of a steel yard gate, 1.6 m wide
    m.tube([(-.765, 0, .09), (-.765, 0, 1.86), (.765, 0, 1.86), (.765, 0, .09)], .034, 'TM', 8, 1, closed=True, soft=False)
    for z in (.50, 1.02):
        m.cyl(0, 0, z, .024, 1.50, 'TM', 8, axis='x')
    m.tube([(-.74, 0, .52), (.74, 0, 1.00)], .020, 'TM', 7, 1, soft=False)
    for k in range(9):
        x = -.62 + k * .155
        m.cyl(x, 0, .10, .012, 1.80, 'TM', 6)
        m.cone(x, 0, 1.885, .024, .11, 'TM', 6)
    m.box(0, 0, .12, 1.49, .018, .36, 'U~panel', .004)
    for s in (-1, 1):
        for z in (.18, .42):
            for x in (-.68, -.23, .23, .68):
                m.cyl(x, s * .012, z, .012, .012, 'TM', 6, axis='y')
        m.box(0, s * .030, 1.16, .52, .012, .34, '#f0c02a~paint', .004)
        m.prism([(0, .28), (.13, .06), (-.13, .06)], .006, '#1d1f22~paint', 0, s * .038, 1.165)
        m.prism([(0, .235), (.092, .080), (-.092, .080)], .008, '#f0c02a~paint', 0, s * .038, 1.165)
        m.box(0, s * .040, 1.285, .020, .010, .070, '#1d1f22~paint', .002)
        m.box(0, s * .040, 1.258, .020, .010, .018, '#1d1f22~paint', .002)
    for k in range(7):                                                      # a chain round the closing post
        a = k * TAU / 7
        with m.at(.765 + cos(a) * .062, sin(a) * .062, 1.08 + .012 * sin(a * 3), rz=a + pi / 2, rx=1.4 * (k % 2), sx=1.35):
            m.torus(0, 0, 0, .026, .008, '#aab2bc~metal', 10, 5)
    m.box(.765, .095, .915, .085, .036, .095, '#d9a72c~metal', .010)
    m.torus(.765, .095, 1.015, .028, .008, '#aab2bc~metal', 12, 6, 'y')

@place('fence', 830)
def _(m):                                                                   # four metres of ranch fence
    P, R, m.near = '#5b4636~woody', '#6b5444~woodx', .02
    n = 6
    for k, x in enumerate((-1.9, -.63, .63, 1.9)):                          # posts, split and weathered
        h, t = 1.50 + m.rnd.uniform(-.02, .02), .068
        m.light = m.rnd.uniform(-.12, .10)
        C = [(cos(TAU * (i + .5) / 8) * t * 1.08, sin(TAU * (i + .5) / 8) * t * 1.08) for i in range(8)]
        w = [[1 + m.rnd.uniform(-.07, .07) for _ in range(8)] for _ in range(4)]
        v = [(x + a * w[j][i], b * w[j][i], z) for j, z in enumerate((0, .55, 1.10, h)) for i, (a, b) in enumerate(C)] + [(x + a * .72, b * .72, h + .055) for a, b in C] + [(x, 0, h + .14 if k != 2 else h + .12)]
        m.raw(v, [(8 * j + i, 8 * j + (i + 1) % 8, 8 * j + 8 + (i + 1) % 8, 8 * j + 8 + i) for j in range(4) for i in range(8)] + [(32 + i, 32 + (i + 1) % 8, 40) for i in range(8)], P)
        turned(m, x, 0, [(.105, 0), (.085, .035), (.070, .045)], '#4a3a2c~stone', 7)
    for j, (z, h) in enumerate(((.30, .15), (.72, .16), (1.14, .16))):         # rails with sagging, uneven edges
        q = 8
        m.light = (-.10, .06, .0)[j]
        v = []
        for i in range(q + 1):
            x = -2 + 4 * i / q
            d = -.018 * sin(pi * ((x + 1.9) / 1.266 % 1)) + m.rnd.uniform(-.006, .006)
            a, b = z + d + m.rnd.uniform(-.006, .006), z + h + d + m.rnd.uniform(-.006, .006)
            y = .048 + .006 * sin(i * 1.7 + j)
            v += [(x, y, a), (x, y + .030, a + .012), (x, y + .030, b - .012), (x, y, b)]
        m.raw(v, [(4 * i + e, 4 * i + 4 + e, 4 * i + 4 + (e + 1) % 4, 4 * i + (e + 1) % 4)[::-1] for i in range(q) for e in range(4)] + [(0, 1, 2, 3), (4 * q + 3, 4 * q + 2, 4 * q + 1, 4 * q)], R)
        nails(m, [(x + a, .083, z + h * .5 + b) for x in (-1.9, -.63, .63, 1.9) for a, b in ((-.020, .030), (.020, -.030))], .010, STEEL, (0, 1, 0), .005, 4)
    m.light = 0
    with on(m, 'back', 0, .066, 0):                                         # a brace across the end field, wire at the top
        beam(m, (-1.86, .16), (-.67, 1.20), .110, .026, '#5f4a3a~wood', 0, .006)
    with on(m, 'front', 0, -.066, 0):
        beam(m, (1.86, .16), (.67, 1.20), .110, .001, '#5f4a3a~wood', 0, .0004)
    m.tube([(-2, -.02, 1.44)] + [(x, -.072, 1.43) if k % 2 else (x, -.055, 1.405) for k, x in enumerate((-1.9, -1.26, -.63, 0, .63, 1.26, 1.9))] + [(2, -.02, 1.44)], .006, STEEL, 3, soft=False)

@place('stand', 5450)
def _(m):                                                                   # the grandstand, seats face -Y; the fans of the racing games sit on them
    C, D, S, W, m.near = '#7c8494~stone', '#6b7280~stone', '#cbd5e1~metal', '#e2e8f0~metal', .06
    old, m.sharp = m.sharp, True
    cols = ['#2563eb~plain', '#dc2626~plain', '#f59e0b~plain']
    for r in range(4):                                                      # steps of concrete with a painted edge
        y0, z = r * 1.4, .8 + r * .9
        lo = 0 if r == 0 else z - .9
        m.raw([(-9.5, y0, lo), (9.5, y0, lo), (9.5, y0, z), (-9.5, y0, z), (9.5, y0 + 1.4, z), (-9.5, y0 + 1.4, z)], [(0, 1, 2, 3), (3, 2, 4, 5)], C if r % 2 else D)
        m.raw([(-9.5, y0 - .002, z - .055), (9.5, y0 - .002, z - .055), (9.5, y0 - .002, z + .002), (-9.5, y0 - .002, z + .002), (9.5, y0 + .070, z + .002), (-9.5, y0 + .070, z + .002)], [(0, 1, 2, 3), (3, 2, 4, 5)], '#e8c33c~plain')
        for s in (-1, 1):                                                   # its ends
            m.raw([(s * 9.5, y0, 0), (s * 9.5, y0 + 1.4, 0), (s * 9.5, y0 + 1.4, z), (s * 9.5, y0, z)], [(0, 1, 2, 3)[::s]], C if r % 2 else D)
        if r:                                                               # half steps in the gangways
            for x in (-9.25, 0, 9.25):
                m.box(x, y0 - .19, z - .9, .42, .38, .45, '#8f97a6~stone')
        for k in range(12):                                                 # bucket seats on brackets
            x, c = -8.8 + k * 1.6, cols[(k // 4) % 3]
            y = .55 + r * 1.4
            m.light = m.rnd.uniform(-.07, .07)
            prof = [(-.250, .100), (-.235, .128), (-.020, .096), (.180, .110), (.262, .190), (.300, .420), (.318, .600)]
            v = []
            for a, b in prof:
                v += [(x - .55, y + a, z + b + .050), (x - .42, y + a, z + b), (x + .42, y + a, z + b), (x + .55, y + a, z + b + .050)] if a < .25 else [(x - .55, y + a - .060, z + b - .02), (x - .42, y + a, z + b), (x + .42, y + a, z + b), (x + .55, y + a - .060, z + b - .02)]
            F = lambda js: [(4 * j + i, 4 * j + i + 1, 4 * j + 5 + i, 4 * j + 4 + i) for j in js for i in range(3)]
            m.raw(v, F(range(6)), c)
            m.raw([(a, b + .022, d) for a, b, d in v[12:]], [f[::-1] for f in F(range(3))], c)          # the back of its shell
            m.light = 0
            with on(m, 'back', x, -(y + .0), z):
                batten(m, 0, 0, .10, .52, .10, '#39424f~metal')
    m.raw([(9.5, 5.6, 0), (-9.5, 5.6, 0), (-9.5, 5.6, 3.5), (9.5, 5.6, 3.5)], [(0, 1, 2, 3)], D)
    m.raw([(-9.5, .0, .0), (9.5, 0, 0), (9.5, .0, .001), (-9.5, .0, .001)], [(0, 1, 2, 3)], D)
    for k, (x, c) in enumerate(((-7.1, cols[0]), (-2.4, cols[1]), (2.4, cols[2]), (7.1, cols[0]))):       # banners along the front, letters as wide as a hand
        m.box(x, 0, .10, 4.3, .050, .56, c)
        with on(m, 'back', 0, .0255, 0):
            letters(m, ('TURBO', 'SANJI', 'NITRO', 'DRIFT')[k], x, .38, .34, '#ffffff~plain', 0, .34)
    for x in (-9.45, -6.3, -3.15, 0, 3.15, 6.3, 9.45):                      # a railing before the first row
        m.box(x, .055, .8, .050, .050, .62, S)
    for z in (1.14, 1.42):
        m.cyl(0, .055, z, .028, 18.95, S, 6, axis='x')
    for s in (-1, 1):                                                       # railings up both ends
        P = [(s * 9.46, .055, 1.42), (s * 9.46, 5.55, 1.42 + 5.5 * .643)]
        m.tube(P, .028, S, 6, soft=False); m.tube([(a, b, z - .30) for a, b, z in P], .022, S, 5, soft=False)
        for r in range(1, 5):
            y = min(r * 1.4 + .055, 5.55)
            zz = 1.42 + (y - .055) * .643
            m.box(s * 9.46, y, .8 + min(r, 3) * .9, .045, .045, zz - .8 - min(r, 3) * .9, S)
    for x in (-9.0, -3.0, 3.0, 9.0):                                        # columns with trusses under the roof
        m.box(x, 5.78, 0, .30, .34, .10, '#4b5563~metal')
        turned(m, x, 5.78, [(.115, .10), (.100, 6.05)], S, 9)
        A, B = [(5.78, 5.35), (3.9, 5.62), (2.0, 5.88), (.25, 6.10)], [(5.95, 6.22), (3.9, 6.22), (2.0, 6.24), (.10, 6.27)]
        m.tube([(x, y, z) for y, z in A], .042, S, 6, soft=False); m.tube([(x, y, z - .02) for y, z in B], .042, S, 6, soft=False)
        for (a, b), (c, d) in list(zip(A, B)) + list(zip(A[1:], B)):
            m.tube([(x, a, b), (x, c, d)], .024, S, 4, soft=False)
        m.tube([(x, 5.78, 3.9), (x, 4.2, 5.55)], .034, S, 5, soft=False)
    with m.at(0, 3.19, 6.245, rx=-.012):                                     # the roof: folded sheet, a gutter, a fascia with lamps
        ribbed(m, -9.66, 9.66, -3.16, 3.16, 26, .050, W, under='#b8c2d0~metal')
        m.box(0, -3.14, -.14, 19.4, .09, .32, '#1e3a8a~plain'); m.box(0, 3.14, -.12, 19.4, .10, .20, '#94a3b8~metal')
        for s in (-1, 1):
            m.box(s * 9.66, 0, -.10, .08, 6.20, .20, '#94a3b8~metal')
        with on(m, 'back', 0, 3.186, 0):
            for k in range(3):
                letters(m, 'GRAND PRIX', (k - 1) * 6.0, .02, .20, '#facc15~plain', .001, .34)
        for k in range(10):
            m.box(-8.55 + k * 1.9, -2.72, -.150, .62, .20, .045, '#39424f~metal'); m.box(-8.55 + k * 1.9, -2.72, -.158, .54, .14, .010, 'G#fff2c4')
    m.sharp = old

# ---------------------------------------------------------------- the station
def facing(m, x, y, z, lean=0.0, side='front'):
    """a sloping surface on the front: x to the right, y up the slope, z out of it; lean 0 stands upright, pi/2 lies flat"""
    q = TURN[side]
    return m.at(x, y, z, rx=pi / 2 - lean, rz=q)

def dial(m, x, y, r, z, a, face='#eef1f5~plain', rim=STEEL, seg=12):
    """a gauge with its needle at angle a"""
    turned(m, x, y, [(r * 1.22, z), (r * 1.22, z + r * .28), (r * 1.02, z + r * .34), (r, z + r * .12)], rim, seg)
    flat(m, [(x + cos(TAU * k / seg) * r, y + sin(TAU * k / seg) * r) for k in range(seg)], z + r * .13, face)
    for k in range(5):
        b = pi * 1.25 - k * pi * 1.5 / 4
        m.raw([(x + cos(b) * r * u - sin(b) * r * v, y + sin(b) * r * u + cos(b) * r * v, z + r * .15) for u, v in ((.66, -.05), (.90, -.05), (.90, .05), (.66, .05))], [(0, 1, 2, 3)], '#1d2026~plain')
    m.raw([(x + cos(a) * r * u - sin(a) * r * v, y + sin(a) * r * u + cos(a) * r * v, z + r * .19) for u, v in ((-.20, -.09), (.80, 0), (-.20, .09))], [(0, 1, 2)], '#dc2626~plain')

def louvres(m, x, y, w, h, n, mat, dark='#101216~plain', deep=.05):
    """slanted slats in a frame"""
    rect(m, w, h, [(.035, 0), (.030, .022), (0, .022), (0, .002)], mat, x, y); pane(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .002, dark)
    for k in range(n):
        a, b = y - h / 2 + h * k / n, y - h / 2 + h * (k + 1) / n
        m.raw([(x - w / 2, a + (b - a) * .25, deep * .62), (x + w / 2, a + (b - a) * .25, deep * .62), (x + w / 2, b, .004), (x - w / 2, b, .004)], [(0, 1, 2, 3)], mat)

@place('generator', 6050)
def _(m):
    T, D, G, m.near = 'T~metal', '#27272a~metal', '#52525b~metal', .05
    old, m.sharp = m.sharp, True
    for s in (-1, 1):                                                       # skid of two beams, pockets for a fork lift
        m.box(0, s * 1.24, 0, 4.0, .32, .040, D); m.box(0, s * 1.24, .040, 3.96, .16, .100, D); m.box(0, s * 1.24, .140, 4.0, .32, .040, D)
        with on(m, 'front' if s > 0 else 'back', 0, 1.3205, 0):
            for x in (-.85, .85):
                plank(m, x, .090, .46, .100, .030, '#3f3f46~metal', .004); pane(m, x - .19, .055, x + .19, .125, .0305, '#0b0c0e~plain')
            for k in range(12):                                             # stripes on the edge
                a = -1.98 + k * .333
                flat(m, [(a, .142), (a + .165, .142), (a + .200, .178), (a + .035, .178)], .0805, '#facc15~plain')
    for x in (-1.9, -.6, .7, 1.9):
        m.box(x, 0, .03, .14, 2.2, .11, D)
    m.box(0, 0, .180, 3.96, 2.72, .030, '#3a3a40~metal')
    m.sharp = False
    m.box(-.52, 0, .210, 2.66, 2.14, 1.440, T, .055)                         # the housing, its lid
    rect(m, 2.66, 2.14, [(-.02, 1.625), (.025, 1.640), (.030, 1.700), (.012, 1.735), (-.05, 1.750)], T, -.52, 0, (False, True))
    rect(m, 1.10, 1.50, [(.03, 1.748), (.02, 1.768), (-.01, 1.772), (-.03, 1.762)], T, .05, 0, (False, True))
    m.sharp = True
    for a in (-1, 1):
        for b in (-1, 1):                                                   # lugs to lift it by
            with m.at(-.52 + a * 1.16, b * .92, 1.750):
                m.tube([(-.055, 0, -.01), (-.055, 0, .055), (0, 0, .090), (.055, 0, .055), (.055, 0, -.01)], .017, STEEL, 5, soft=False); m.box(0, 0, 0, .17, .09, .014, '#6b7280~metal')
    for side, q in (('front', 1), ('back', -1)):
        with on(m, side, 0, 1.070, 0):
            for x in ((1.36, .62) if q > 0 else (-1.36, -.52, .32)):           # doors with louvres, hinges and a latch
                rect(m, .74, 1.20, [(0, 0), (0, .020), (-.010, .030), (-.030, .030), (-.042, .018)], T, x, .93, (False, True), (0, 1, 0))
                with m.at(0, 0, .018):
                    louvres(m, x, 1.10, .50, .62, 6, '#33343a~metal')
                    m.box(x + .27, .70, 0, .060, .150, .020, BLACK); m.box(x + .27, .70, .020, .030, .110, .022, STEEL)
                    for z in (.50, 1.42):
                        m.cyl(x - .372, z, .012, .018, .130, '#6b7280~metal', 6, axis='y')
                    flat(m, [(x - .16, .44), (x + .02, .44), (x - .07, .60)], .001, '#facc15~plain'); flat(m, [(a * .036 + x - .07, b * .042 + .492) for a, b in BOLT], .002, '#15171c~plain')
    with on(m, 'front', 0, 1.070, 0):                                       # the panel: screen, gauges, lamps, switches
        rect(m, .98, .64, [(.02, 0), (.02, .050), (0, .060), (-.02, .060), (-.03, .046)], D, -.22, 1.240, (False, True))
        with m.at(0, 0, .046):
            rect(m, .36, .22, [(.018, 0), (.014, .012), (0, .012), (0, .004)], BLACK, -.44, 1.385); pane(m, -.62, 1.275, -.26, 1.495, .004, 'G#0c3a44')
            for k, (a, b) in enumerate(((.30, .8), (.22, .55), (.14, .92))):
                pane(m, -.60, 1.455 - k * .034, -.60 + b * .30, 1.473 - k * .034, .005, 'G#67e8f9')
            P = [(-.60, 1.300), (-.55, 1.335), (-.50, 1.310), (-.45, 1.355), (-.40, 1.320), (-.34, 1.345), (-.28, 1.312)]
            for a, b in zip(P, P[1:]):
                m.raw([(a[0], a[1] - .006, .005), (b[0], b[1] - .006, .005), (b[0], b[1] + .006, .005), (a[0], a[1] + .006, .005)], [(0, 1, 2, 3)], 'G#a7f3d0')
            dial(m, -.115, 1.390, .082, 0, 2.2); dial(m, .105, 1.390, .082, 0, 1.0)
            for k, c in enumerate(('G#ffd34d', 'G#4ade80', 'G#ffd34d', '#7f1d1d~plain')):
                turned(m, -.60 + k * .095, 1.170, [(.034, 0), (.034, .012), (.026, .014)], STEEL, 8); turned(m, -.60 + k * .095, 1.170, [(.026, .012), (.018, .028), (.0001, .032)], c, 8)
            turned(m, .115, 1.110, [(.075, 0), (.075, .010), (.0001, .011)], '#facc15~plain', 10); turned(m, .115, 1.110, [(.030, .010), (.030, .034), (.052, .040), (.052, .058), (.0001, .066)], '#dc2626~plain', 10)      # the emergency stop
            for k in range(4):                                              # breakers
                m.box(-.60 + k * .082, 1.030, 0, .062, .110, .016, '#17191e~plain'); m.box(-.60 + k * .082, 1.030 + (.018 if k != 2 else -.018), .014, .030, .034, .030, '#e5e7eb~plain' if k != 2 else '#dc2626~plain')
            letters(m, 'GEN 2', -.175, 1.100, .085, '#e5e7eb~plain', .0005, .2)
    with on(m, 'left', 0, 1.850, 0):                                        # radiator with its fan behind a guard
        rect(m, 1.56, 1.16, [(.05, 0), (.05, .030), (.03, .045), (0, .045), (0, .004)], T, 0, .930); pane(m, -.78, .35, .78, 1.51, .004, '#0d0e11~plain')
        turned(m, 0, .93, [(.550, .004), (.550, .022), (.520, .022), (.520, .006)], '#3f3f46~metal', 18); turned(m, 0, .93, [(.120, .006), (.110, .024), (.0001, .030)], '#8b8f99~metal', 9)
        for k in range(7):
            a = TAU * k / 7
            m.raw([(cos(a + t) * r, sin(a + t) * r + .93, z) for r, t, z in ((.10, -.25, .008), (.50, -.16, .008), (.50, .22, .020), (.10, .30, .020))], [(0, 1, 2, 3)], '#6b7280~metal')
        for r in (.20, .32, .44, .56):
            m.tube([(cos(TAU * k / 14) * r, sin(TAU * k / 14) * r + .93, .046) for k in range(14)], .0075, STEEL, 3, soft=False, closed=True)
        for k in range(4):
            a = pi * k / 4 + .39
            m.tube([(cos(a) * .60, sin(a) * .60 + .93, .044), (-cos(a) * .60, -sin(a) * .60 + .93, .044)], .010, STEEL, 3, soft=False)
        for a in (-1, 1):
            louvres(m, a * .690, .93, .13, 1.06, 9, '#3f3f46~metal')
    m.sharp = False
    prof = [(.800, .600), (.840, .690), (.920, .735), (1.18, .750), (1.19, .790), (1.27, .790), (1.28, .750), (1.60, .745), (1.70, .720), (1.72, .770), (1.80, .775), (1.86, .740), (1.88, .690), (1.84, .640), (1.72, .590), (1.45, .570), (1.45, .02), (.800, .02)]
    with m.at(0, 0, 1.0):                                                   # the turbine
        m.revolve_x(prof, G, 28)
        nails(m, [(1.27, cos(TAU * k / 14) * .770, sin(TAU * k / 14) * .770) for k in range(14)], .020, STEEL, (1, 0, 0), .016, 5)
        for k in range(16):                                                 # its blades
            a = TAU * k / 16
            v = [(x, cos(a + t) * r, sin(a + t) * r) for r, x, t in ((.16, 1.66, 0), (.60, 1.70, .06), (.60, 1.54, .30), (.16, 1.56, .36))]
            m.raw(v, [(0, 1, 2, 3)], '#b8bec9~metal', True)
        m.revolve_x([(1.46, .02), (1.46, .20), (1.66, .19), (1.76, .13), (1.83, .05), (1.845, .004), (1.50, .004)], '#8b8f99~metal', 14)
        for k in range(3):                                                  # a guard in front
            m.tube([(1.868, cos(TAU * i / 16) * (.22 + k * .20), sin(TAU * i / 16) * (.22 + k * .20)) for i in range(16)], .008, STEEL, 3, soft=False, closed=True)
        for k in range(2):
            a = pi * k / 2 + .78
            m.tube([(1.866, cos(a) * .70, sin(a) * .70), (1.866, -cos(a) * .70, -sin(a) * .70)], .011, STEEL, 3, soft=False)
    m.sharp = True
    for y in (-.46, .46):                                                   # cradle of the turbine
        m.box(1.24, y, .210, .56, .12, .20, D)
    m.sharp = False
    m.tube([(.70, .62, 1.52), (.98, .60, 1.70), (1.20, .46, 1.72), (1.24, .36, 1.62)], .055, '#8b8f99~metal', 7, 3); m.tube([(.72, -.62, .60), (1.0, -.74, .56), (1.20, -.72, .62), (1.24, -.62, .72)], .050, '#8b8f99~metal', 7, 3)
    for y in (-.5, .5):                                                     # exhausts with shields and flaps
        turned(m, -1.30, y, [(.150, 1.745), (.150, 1.775), (.115, 1.785), (.100, 1.80), (.100, 2.060)], '#3f3f46~metal', 12)
        turned(m, -1.30, y, [(.132, 1.835), (.138, 1.840), (.138, 1.985), (.132, 1.990)], '#8a5a3c~metal', 12)
        turned(m, -1.30, y, [(.100, 2.060), (.108, 2.066), (.108, 2.078), (.085, 2.078), (.080, 2.02), (.0001, 2.02)], '#23242a~metal', 12)
        with m.at(-1.412, y, 2.078, ry=-.32):
            turned(m, .105, 0, [(.108, 0), (.108, .012), (.0001, .016)], '#5a5a63~metal', 10)
    turned(m, -.52, .80, [(.085, 1.748), (.085, 1.790), (.0001, 1.796)], '#dc2626~plain', 10)
    for k, (y, c) in enumerate(((.98, BLACK), (1.12, '#b91c1c~plain'))):       # cables to the ground
        m.tube([(.79, y - .24, .62 + k * .16), (.98, y, .60 + k * .14), (1.16, y + .08, .36), (1.42, y + .06, .225), (1.92, y - .10 + k * .06, .222)], .034, c, 6, 3)
    m.sharp = old

@place('console', 3560)
def _(m):
    B, D, L, m.near = '#334155~metal', '#1f2937~metal', '#475569~metal', .03
    old, m.sharp = m.sharp, True
    P = [(-.50, 0), (.36, 0), (.40, .70), (.50, .78), (.50, .85), (-.03, 1.035), (-.15, 1.60), (-.22, 1.64), (-.44, 1.64), (-.50, 1.58)]
    for s in (-1, 1):                                                       # end cheeks
        m.side(P, .055, L, s * .9725, .008)
    m.raw([(-.95, .33, .10), (.95, .33, .10), (.95, .37, .70), (-.95, .37, .70)], [(0, 3, 2, 1)], B); m.raw([(-.95, .29, 0), (.95, .29, 0), (.95, .29, .10), (-.95, .29, .10), (.95, .33, .10), (-.95, .33, .10)], [(0, 3, 2, 1), (3, 5, 4, 2)], '#15181f~plain')
    m.raw([(-.95, .37, .70), (.95, .37, .70), (.95, .485, .775), (-.95, .485, .775), (.95, .485, .835), (-.95, .485, .835)], [(0, 3, 2, 1), (3, 5, 4, 2)], D)
    m.raw([(-.95, -.485, .02), (.95, -.485, .02), (.95, -.485, 1.60), (-.95, -.485, 1.60), (.95, -.17, 1.62), (-.95, -.17, 1.62)], [(0, 1, 2, 3), (3, 2, 4, 5)], B)
    with on(m, 'front', 0, .348, 0):
        for k in (-1, 0, 1):                                                # doors below, two with air slots
            rect(m, .59, .54, [(0, 0), (0, .014), (-.006, .020), (-.022, .020), (-.030, .012)], L, k * .632, .400, (False, True), (1, 0, 0))
            bar(m, k * .632 + .22, .52, .13, STEEL, .008, .045, True, 5)
            for j in range(5 if k else 0):
                pane(m, k * .632 - .18, .225 + j * .038, k * .632 + .10, .240 + j * .038, .0125, '#0d1016~plain')
            if not k:
                flat(m, [(-.09, .27), (.09, .27), (0, .43)], .0130, '#facc15~plain'); flat(m, [(a * .033, b * .040 + .322) for a, b in BOLT], .0137, '#15171c~plain')
    with on(m, 'back', 0, .485, 0):
        for x in (-.45, .45):
            louvres(m, x, 1.12, .60, .50, 7, L); rect(m, .66, .50, [(0, 0), (0, .012), (-.02, .016), (-.03, .008)], L, x, .46, (False, True), (1, 0, 0))
        m.tube([(-.10, .20, .000), (-.06, .16, .022), (.02, .05, .026), (.16, .020, .024)], .020, '#101216~plain', 5, 2, soft=False)
    t = math.atan2(1.035 - .835, .485 + .03)                                 # ---- the desk
    with facing(m, 0, .485, .835, pi / 2 - t):
        w = math.hypot(.2, .515)
        m.raw([(-.95, 0, 0), (.95, 0, 0), (.95, w, 0), (-.95, w, 0)], [(0, 1, 2, 3)], D)
        rect(m, 1.86, w - .06, [(0, 0), (-.004, .008), (-.018, .008), (-.022, .001)], L, 0, w / 2)
        plank(m, -.52, .165, .62, .205, .018, '#15181f~plain', .006)         # a keyboard
        for r in range(4):
            for k in range(11 if r else 7):
                kw = .048 if r else (.048 if k != 3 else .16)
                x = (-.52 + (k - 5) * .0535) if r else (-.52 + (-.2675, -.214, -.1605, 0, .1605, .214, .2675)[k])
                plank(m, x, .095 + r * .047, kw, .040, .030, '#cfd6e0~plain' if (r + k) % 7 else ('#ef4444~plain' if k > 7 else '#8fa0b8~plain'), .006)
        for k, c in enumerate(('#ef4444', '#facc15', '#22c55e', '#e2e8f0', '#38bdf8', '#facc15', '#ef4444', '#e2e8f0')):          # round buttons, some lit
            x, y = .02 + (k % 4) * .078, .110 + (k // 4) * .088
            turned(m, x, y, [(.032, 0), (.032, .012), (.026, .014)], '#0f1218~plain', 9); turned(m, x, y, [(.025, .012), (.022, .026), (.0001, .029)], ('G' if k in (1, 2, 4) else '') + c + ('' if k in (1, 2, 4) else '~plain'), 9)
        for k in range(4):                                                  # sliders
            x = .40 + k * .070
            pane(m, x - .006, .085, x + .006, .265, .0015, '#0a0c10~plain'); m.box(x, .125 + (k * 37 % 5) * .027, 0, .042, .026, .026, '#e2e8f0~plain', .005)
        with m.at(.76, .150, 0):                                            # a lever in its gate
            rect(m, .125, .200, [(0, 0), (-.004, .012), (-.022, .014), (-.026, .003)], L); pane(m, -.036, -.074, .036, .074, .003, '#0a0c10~plain')
            m.tube([(0, .01, 0), (0, .055, .115)], .010, STEEL, 6, soft=False)
        with m.at(.76, .212, .130, rx=-.38):
            turned(m, 0, 0, [(.012, -.012), (.028, .004), (.032, .020), (.022, .040), (.0001, .046)], '#dc2626~plain', 9)
        for k in range(9):                                                  # a row of switches under the screens
            x = -.80 + k * .200
            plank(m, x, .400, .150, .062, .008, L, .003)
            for j in range(3):
                m.box(x - .045 + j * .045, .400, .008, .020, .030, .016, '#e2e8f0~plain' if (k * 3 + j) % 4 else '#f59e0b~plain')
        for k in range(12):
            pane(m, -.80 + k * .1455 - .010, .470, -.80 + k * .1455 + .010, .482, .0015, 'G#4ade80' if k % 5 else 'G#ff5d5d')
        turned(m, -.88 + .06, .330, [(.038, 0), (.040, .078), (.034, .078), (.032, .055), (.0001, .055)], '#f8fafc~plain', 10)      # somebody's mug
        m.tube([(-.86, .330, .060), (-.888, .330, .055), (-.888, .330, .028), (-.859, .330, .020)], .0055, '#f8fafc~plain', 4, soft=False)
    q = math.atan2(.12, 1.60 - 1.035)                                        # ---- the screens
    with facing(m, 0, -.035, 1.030, q):
        h = math.hypot(.12, .565)
        m.raw([(-.95, 0, 0), (.95, 0, 0), (.95, h, 0), (-.95, h, 0)], [(0, 1, 2, 3)], '#111722~plain')
        for k, (c, dark) in enumerate((('G#67e8f9', 'G#0b3540'), ('G#4ade80', 'G#0b3a22'), ('G#67e8f9', 'G#0b3540'))):
            x, y = (k - 1) * .628, h / 2 - .01
            rect(m, .55, .43, [(.030, 0), (.030, .030), (.020, .040), (.004, .040), (0, .018)], '#2b3648~metal', x, y); pane(m, x - .275, y - .215, x + .275, y + .215, .018, dark)
            with m.at(x, y, .0186):
                if k == 1:                                                  # radar
                    for r in (.175, .115, .055):
                        n = 20
                        m.raw([(cos(TAU * i / n) * R, sin(TAU * i / n) * R, 0) for i in range(n) for R in (r - .004, r)], [(2 * i, 2 * i + 1, (2 * i + 3) % (2 * n), (2 * i + 2) % (2 * n)) for i in range(n)], c)
                    pane(m, -.185, -.002, .185, .002, 0, c); pane(m, -.002, -.185, .002, .185, 0, c)
                    m.raw([(0, 0, .0006)] + [(cos(.5 + i * .14) * .175, sin(.5 + i * .14) * .175, .0006) for i in range(6)], [(0, i, i + 1) for i in range(1, 6)], 'G#1f8f4c')
                    for a, r in ((2.4, .13), (4.1, .09), (5.6, .15), (.75, .10)):
                        flat(m, [(cos(a) * r + u, sin(a) * r + v) for u, v in ((-.010, 0), (0, -.010), (.010, 0), (0, .010))], .0012, 'G#eaffef')
                elif k == 0:                                                # curves over a grid
                    for i in range(5):
                        pane(m, -.255, -.16 + i * .08, .255, -.1575 + i * .08, 0, 'G#17616f')
                    for i in range(7):
                        pane(m, -.24 + i * .08, -.195, -.2375 + i * .08, .195, 0, 'G#17616f')
                    for f, cc in ((lambda t: sin(t * 9) * .07 + .05, c), (lambda t: cos(t * 6.5) * .05 - .08, 'G#ffd34d')):
                        for i in range(14):
                            a, b = -.25 + i * .0357, -.25 + (i + 1) * .0357
                            m.raw([(a, f(a) - .005, .0006), (b, f(b) - .005, .0006), (b, f(b) + .005, .0006), (a, f(a) + .005, .0006)], [(0, 1, 2, 3)], cc)
                else:                                                       # bars and lines of text
                    for i in range(8):
                        pane(m, .02 + i * .029, -.18, .040 + i * .029, -.18 + (.12, .19, .08, .23, .16, .27, .11, .20)[i], 0, c if i != 5 else 'G#ff8f5d')
                    for i in range(9):
                        pane(m, -.250, .165 - i * .040, -.250 + (.20, .15, .22, .10, .18, .21, .13, .17, .08)[i], .180 - i * .040, 0, c)
    for x in (-.55, .55):                                                   # lamps on top, a loudspeaker
        m.box(x, -.33, 1.62, .20, .16, .012, D); m.box(x, -.33, 1.630, .16, .12, .010, 'G#ffd34d' if x < 0 else 'G#ff5d5d')
    m.sharp = old

@place('mast', 3060)
def _(m):                                                                   # a lattice tower, painted to be seen from the air
    S, m.near = '#94a3b8~metal', .05
    old, m.sharp = m.sharp, True
    h = lambda z: .65 - .0300 * z
    C = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    Z = [.05, 2.45, 4.75, 6.95, 9.05, 11.05, 12.85, 14.45, 15.85]
    for a, b in C:
        m.box(a * .65, b * .65, 0, .12, .12, .06, '#6b7280~metal')
        for k in range(8):
            z0, z1 = Z[k], Z[k + 1]
            m.tube([(a * h(z0), b * h(z0), z0), (a * h(z1), b * h(z1), z1)], .050 - k * .003, '#d5412f~metal' if k % 2 == 0 else '#e5e7eb~metal', 4, 1, soft=False)
    for k in range(8):
        z0, z1, c = Z[k], Z[k + 1], '#d5412f~metal' if k % 2 == 0 else '#e5e7eb~metal'
        for i in range(4):
            (a, b), (c1, d) = C[i], C[(i + 1) % 4]
            m.tube([(a * h(z1), b * h(z1), z1), (c1 * h(z1), d * h(z1), z1)], .022, c, 3, 1, soft=False)
            m.tube([(a * h(z0), b * h(z0), z0), (c1 * h(z1), d * h(z1), z1)], .017, c, 3, 1, soft=False); m.tube([(c1 * h(z0), d * h(z0), z0), (a * h(z1), b * h(z1), z1)], .017, c, 3, 1, soft=False)
    for x in (-.13, .13):                                                   # the ladder inside its back face
        m.tube([(x, -h(.1) + .06, .1), (x, -h(15.6) + .06, 15.6)], .014, S, 3, 1, soft=False)
    for k in range(34):
        z = .35 + k * .45
        m.tube([(-.13, -h(z) + .06, z), (.13, -h(z) + .06, z)], .009, S, 3, 1, soft=False)
    m.box(0, 0, 10.98, .92, .92, .035, '#4b5563~metal')                       # a platform with a rail
    for r, z in ((.0, 11.30), (.0, 11.58)):
        m.tube([(a * .46, b * .46, z) for a, b in C], .013, '#facc15~metal', 4, soft=False, closed=True)
    for a, b in C:
        m.tube([(a * .46, b * .46, 11.0), (a * .46, b * .46, 11.58)], .015, '#facc15~metal', 4, 1, soft=False)
    def dish(x, y, z, r, rx, rz, tilt=0.0):
        with m.at(x, y, z, rx=rx, rz=rz):
            turned(m, 0, 0, [(r * .20, -.16 * r), (r * .24, 0), (r * .62, .10 * r), (r * .97, .33 * r), (r, .37 * r), (r * .95, .36 * r), (r * .58, .145 * r), (.0001, .04 * r)], '#e8ecf1~plain', 18)
            for k in range(3):
                q = TAU * k / 3
                m.tube([(cos(q) * r * .86, sin(q) * r * .86, .29 * r), (0, 0, .92 * r)], .010, S, 3, 1, soft=False)
            turned(m, 0, 0, [(.05 * r, .80 * r), (.10 * r, .86 * r), (.08 * r, 1.0 * r), (.0001, 1.02 * r)], '#39424f~metal', 8)
            m.box(0, 0, -.16 * r - .20, .10, .10, .22, '#4b5563~metal')
    dish(.62, .42, 11.95, .62, -1.35, -.62); dish(-.30, .34, 13.70, .34, -1.45, .55); m.tube([(.30, .22, 11.95), (.55, .36, 11.95)], .035, '#4b5563~metal', 5, soft=False)
    for k in range(3):                                                      # panel aerials
        q = TAU * k / 3 + pi / 2 + .5
        with m.at(cos(q) * .40, sin(q) * .40, 14.55, rz=q - pi / 2):
            m.box(0, .03, 0, .17, .07, 1.15, '#f1f4f8~plain', .018); m.tube([(0, -.02, .25), (0, -.22, .25)], .016, S, 4, soft=False); m.tube([(0, -.02, .90), (0, -.25, .90)], .016, S, 4, soft=False)
    turned(m, 0, 0, [(.090, 15.80), (.090, 15.92), (.105, 15.93), (.105, 15.97)], '#39424f~metal', 9); turned(m, 0, 0, [(.085, 15.97), (.095, 16.10), (.070, 16.20), (.0001, 16.24)], 'G#ff5d5d', 9)
    m.tube([(.06, .06, 15.9), (.06, .06, 16.30)], .007, S, 4, soft=False)
    for a, b in ((1, 1), (-1, -1)):
        m.box(a * h(7) * 1.02, b * h(7) * 1.02, 6.95, .11, .11, .05, '#39424f~metal'); m.ball(a * h(7) * 1.02, b * h(7) * 1.02, 7.055, .055, 'G#ff5d5d', 0)
    m.tube([(.16, -.42, 1.3), (.18, -.38, 5), (.15, -.26, 9), (.14, -.18, 12.5), (.05, -.04, 15.8)], .020, BLACK, 4, 2, soft=False)      # cables from the cabinet
    m.sharp = False
    m.box(0, -.04, .05, .80, .56, 1.25, '#cbd5e1~metal', .018); m.box(0, -.04, 1.30, .86, .62, .050, '#94a3b8~metal', .010)
    with on(m, 'front', 0, .240, 0):
        for x in (-.195, .195):
            rect(m, .37, 1.10, [(0, 0), (0, .010), (-.012, .014), (-.024, .006)], '#cbd5e1~metal', x, .67, (False, True), (0, 1, 0)); louvres(m, x, .98, .24, .26, 5, '#94a3b8~metal', deep=.022)
        m.box(.03, .64, .008, .026, .11, .022, BLACK, .004); flat(m, [(-.27, .47), (-.13, .47), (-.20, .60)], .0075, '#facc15~plain'); flat(m, [(a * .028 - .20, b * .033 + .513) for a, b in BOLT], .0082, '#15171c~plain')
    m.sharp = old

@place('arch_ny', 6900)
def _(m):                                                                   # the New Year arch: 2027 above the road, right way round from both sides
    N, N2, G, GG, m.near = '#0f1c42~plain', '#16275c~plain', 'M#e3b85a', 'G#f2cf7a', .05
    old = m.sharp
    st = lambda x, y, r, k=.42: [(x + sin(pi * i / 5) * (r if i % 2 == 0 else r * k), y + cos(pi * i / 5) * (r if i % 2 == 0 else r * k)) for i in range(10)][::-1]
    for s in (-1, 1):
        with m.at(s * 6, 0, 0):
            rect(m, .90, .90, [(0, 0), (0, .16), (-.03, .20), (-.05, .20), (-.05, .44), (-.02, .48), (-.02, .56), (-.10, .62)], N, cap=(False, True)); rect(m, .90, .90, [(.002, .165), (.012, .180), (-.028, .205)], G); rect(m, .90, .90, [(-.018, .478), (-.008, .52), (-.018, .562)], G)
            for side in TURN:
                with on(m, side, 0, .400, .32):
                    flat(m, st(0, 0, .105), .006, GG)
            turned(m, 0, 0, [(.330, .60), (.330, .68), (.275, .74), (.262, .82)], G, 14)
            for k in range(12):                                             # a fluted shaft
                a, b = TAU * k / 12, TAU * (k + 1) / 12
                v = [(cos(t) * r, sin(t) * r, z) for z in (.80, 5.98) for t, r in ((a, .262), (mix(a, b, .5), .232), (b, .262))]
                m.raw(v, [(0, 1, 4, 3), (1, 2, 5, 4)], N2 if k % 2 else N)
            turned(m, 0, 0, [(.262, 5.92), (.290, 6.0), (.350, 6.10), (.350, 6.18)], G, 14)
            H = lambda t: (cos(t * TAU * 3.5) * .285, sin(t * TAU * 3.5) * .285, .95 + t * 4.85)
            m.tube([H(k / 56) for k in range(57)], .034, '#1c7a45~plain', 4, 1, soft=False)     # a garland winds up with lights in it
            for k in range(28):
                x, y, z = H((k + .5) / 28)
                q = 1.13
                m.raw([(x * q + u, y * q + v, z + w) for u, v, w in ((.045, 0, 0), (0, .045, 0), (-.045, 0, 0), (0, -.045, 0), (0, 0, .055), (0, 0, -.055))], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], ('G#ffe08a', 'G#ff7b7b', 'G#7fd8ff')[k % 3])
            m.box(0, 0, 6.16, .86, .60, .46, N, .03); rect(m, .86, .60, [(.004, 6.20), (.016, 6.22), (.004, 6.24)], G); rect(m, .86, .60, [(.004, 6.54), (.016, 6.56), (.004, 6.58)], G)
            turned(m, 0, 0, [(.200, 6.60), (.240, 6.66), (.160, 6.74), (.215, 6.80), (.250, 6.88)], G, 12)
            for k in range(5):                                              # claws hold a ball of ice
                a = TAU * k / 5
                m.tube([(cos(a) * .22, sin(a) * .22, 6.84), (cos(a) * .400, sin(a) * .400, 6.98), (cos(a) * .425, sin(a) * .425, 7.14)], [.030, .024, .010], G, 4, 2, soft=False)
            m.facets = True
            m.lathe([(.0001, 6.74), (.22, 6.80), (.36, 6.96), (.405, 7.14), (.36, 7.32), (.22, 7.48), (.0001, 7.55)], 'G#a5f3fc', 9)
            m.facets = False
    m.sharp = True
    m.box(0, 0, 6.22, 11.2, .40, .34, N)                                     # the beam, a name on both sides
    for z in (6.215, 6.545):
        rect(m, 11.2, .40, [(.002, z - .020), (.020, z), (.002, z + .020)], G)
    m.box(0, 0, 6.56, 7.60, .10, 2.44, N)
    for side in ('front', 'back'):
        with on(m, side, 0, .200, 0):
            letters(m, 'HAPPY NEW YEAR', 0, 6.385, .215, GG, .003, .30)
            for x in (-4.6, -3.9, 3.9, 4.6):
                flat(m, st(x, 6.385, .110), .003, GG)
        with on(m, side, 0, .050, 0):
            O = soft(7.40, 2.24, .30, 4)
            rings(m, lambda o: [(x, y + 7.78) for x, y in O(o)], [(.10, 0), (.10, .050), (.06, .070), (.02, .050), (.02, 0)], G, False, (1, 0, 0))
            L = [(x, y + 7.78) for x, y in O(.06)]                          # bulbs all round
            total = sum(math.dist(p, q) for p, q in zip(L, L[1:] + L[:1]))
            n, i, walked = 44, 0, 0.0
            for k in range(n):
                want = total * k / n
                while walked + math.dist(L[i], L[(i + 1) % len(L)]) < want:
                    walked += math.dist(L[i], L[(i + 1) % len(L)]); i += 1
                t = (want - walked) / math.dist(L[i], L[(i + 1) % len(L)])
                p = [mix(L[i][j], L[(i + 1) % len(L)][j], t) for j in (0, 1)]
                m.raw([(p[0] + a * .045, p[1] + b * .045, .066) for a, b in ((-1, 0), (0, -1), (1, 0), (0, 1))] + [(p[0], p[1], .115)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'G#fff3cf' if k % 2 else 'G#ffd34d')
            for x, y, r in ((-3.35, 8.62, .16), (-3.15, 7.05, .11), (3.30, 8.55, .12), (3.20, 7.0, .17), (0, 8.72, .10), (-1.80, 8.70, .07), (1.85, 6.86, .08), (0, 6.88, .07)):
                flat(m, st(x, y, r), .004, '#7f9be0~plain' if r < .1 else 'G#a5f3fc')
            w, a, b = .23, .50, .82                                          # ---- the digits, as thick letters with a gold edge
            two = [(q.x, q.y) for q in Model.curve([(a, b, 0) for a, b in ((-.50, .42), (-.42, .68), (-.18, .82), (.16, .82), (.42, .66), (.48, .38), (.36, .10), (.02, -.24), (-.34, -.56), (-.50, -.80))], 2)]
            for i, ch in enumerate('2027'):
                x = (i - 1.5) * 1.62
                def solid(P, z0, z1, mat, edge):
                    n = len(P)
                    m.raw([(x + u, 7.78 + v, z1) for u, v in P], [tuple(range(n))], mat)
                    m.raw([(x + u, 7.78 + v, z) for z in (z0, z1) for u, v in P], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], edge)
                def path(L, r):                                             # a thick line, both edges parallel to it
                    A, B = [], []
                    for k, p in enumerate(L):
                        d = V(L[min(k + 1, len(L) - 1)]) - V(L[max(k - 1, 0)])
                        d = V((d[0], d[1])).normalized()
                        A.append((p[0] - d.y * r, p[1] + d.x * r)); B.append((p[0] + d.y * r, p[1] - d.x * r))
                    return A, B
                for r, z0, z1, mat, edge in ((.200, 0, .070, G, G), (.140, .070, .110, GG, GG)):
                    e = r - .200
                    if ch == '2':
                        A, B = path(two, r)
                        n = len(A)
                        P = B + A[::-1]
                        m.raw([(x + u, 7.78 + v, z) for z in (z0, z1) for u, v in P], [(2 * n + k, 2 * n + k + 1, 4 * n - 2 - k, 4 * n - 1 - k) for k in range(n - 1)] + [(k, (k + 1) % (2 * n), 2 * n + (k + 1) % (2 * n), 2 * n + k) for k in range(2 * n)], mat)
                        solid([(-.70 - e, -1.02 - e), (.68 + e, -1.02 - e), (.68 + e, -.62 + e), (-.70 - e, -.62 + e)], z0, z1 + .001, mat, edge)
                    elif ch == '0':
                        n = 20
                        q = lambda R, S, k: (x + math.copysign(abs(cos(TAU * k / n)) ** .8, cos(TAU * k / n)) * R, 7.78 + math.copysign(abs(sin(TAU * k / n)) ** .8, sin(TAU * k / n)) * S)
                        R = [(.48 - r, .82 - r, z0), (.48 - r, .82 - r, z1), (.48 + r, .82 + r, z1), (.48 + r, .82 + r, z0)]
                        m.raw([(*q(c, d, k), z) for c, d, z in R for k in range(n)], [(j * n + k, j * n + (k + 1) % n, j * n + n + (k + 1) % n, j * n + n + k)[::-1] for j in range(3) for k in range(n)], mat)
                    else:
                        solid([(-.66 - e, .62 - e), (.10, .62 - e), (.68 + e, .62 - e), (.68 + e, 1.02 + e), (-.66 - e, 1.02 + e)], z0, z1, mat, edge)
                        solid([(-.36 - e, -1.02 - e), (.06 + e, -1.02 - e), (.68 + e, .62 - e), (.24 - e, .62 - e)], z0, z1 + .001, mat, edge)
    m.sharp = False
    for k in range(17):                                                     # things that hang from the beam
        x, d = -4.8 + k * .60, (.35, .62, .46, .78)[k % 4]
        m.tube([(x, 0, 6.22), (x, 0, 6.22 - d)], .008, G, 3, 1, soft=False)
        z = 6.22 - d
        if k % 3 == 0:
            turned(m, x, 0, [(.0001, -.30), (.095, -.25), (.140, -.15), (.095, -.045), (.030, -.02), (.030, .02), (.0001, .025)], ('S#c0272d', 'S#2b59c3', 'S#1f8f5a')[k // 3 % 3], 9, z)
        elif k % 3 == 1:
            P = st(0, 0, .15, .45)
            for side in ('front', 'back'):
                with on(m, side, -x if side == 'front' else x, .0, z - .15):
                    m.raw([(a, b, .0) for a, b in P] + [(0, 0, .045)], [(i, (i + 1) % 10, 10) for i in range(10)], GG)
        else:
            with on(m, 'front', -x, 0, z - .15):                             # a snowflake
                for i in range(3):
                    a = pi * i / 3
                    m.raw([(cos(a) * u - sin(a) * v, sin(a) * u + cos(a) * v, 0) for u, v in ((-.15, -.012), (.15, -.012), (.15, .012), (-.15, .012))], [(0, 1, 2, 3)], 'G#d9f7ff', True)
                for i in range(6):
                    a = pi * i / 3
                    m.raw([(cos(a) * u - sin(a) * v, sin(a) * u + cos(a) * v, 0) for u, v in ((.075, 0), (.125, .055), (.135, .042), (.092, 0), (.135, -.042), (.125, -.055))], [(0, 3, 2, 1), (0, 5, 4, 3)], 'G#d9f7ff', True)
    m.sharp = old

# ---------------------------------------------------------------- things that fly and crawl
def wall_of(a, b, c, d):
    """a sloping wall between four corners (from the lower left one round, seen from outside): (point at x metres, y metres up, h out), width, height"""
    a, b, c, d = (V(p) for p in (a, b, c, d))
    n, W, H = (b - a).cross(d - a).normalized(), ((b - a).length + (c - d).length) / 2, ((d - a).length + (c - b).length) / 2
    return (lambda x, y, h=0.0: (a * (1 - x / W) + b * (x / W)) * (1 - y / H) + (d * (1 - x / W) + c * (x / W)) * (y / H) + n * h), W, H

def evenly(P, step, closed=True):
    """the same outline with a point at least every `step`, so that it can follow a round surface"""
    out = []
    for a, b in zip(P, P[1:] + P[:1] if closed else P[1:]):
        k = max(1, math.ceil(math.dist(a, b) / step))
        out += [tuple(mix(p, q, i / k) for p, q in zip(a, b)) for i in range(k)]
    return out if closed else out + [P[-1]]

def glazed(m, F, x0, y0, x1, y1, frame=BLACK, glass='W#14232e', w=.045, r=.09, t=.022):
    """a window with round corners and its rubber on such a wall"""
    O = soft(x1 - x0, y1 - y0, r, 2)
    R = [[F(x + (x0 + x1) / 2, y + (y0 + y1) / 2, h) for x, y in O(o)] for o, h in ((w, 0), (w * .7, t), (0, t), (-.008, .004))]
    n = len(R[0])
    m.raw([p for q in R for p in q], [(j * n + k, j * n + (k + 1) % n, j * n + n + (k + 1) % n, j * n + n + k) for j in range(3) for k in range(n)], frame)
    m.raw(R[3], [tuple(range(n))], glass)

@place('helicopter', 8600)
def _(m):                                                                   # a rescue helicopter with its tail rotor in a ring
    T, B, D, GL, m.near = 'T~metal', '#e9edf2~metal', '#262a32~metal', 'W#12212c', .05
    K = [(3.40, .16, .98, 1.26), (3.31, .42, .80, 1.48), (3.0, .80, .58, 1.80), (2.5, 1.10, .42, 2.10), (1.7, 1.32, .35, 2.42), (.6, 1.36, .35, 2.52), (-.6, 1.34, .37, 2.50), (-1.5, 1.16, .56, 2.44), (-2.2, .80, .98, 2.34), (-2.9, .42, 1.46, 2.24)]
    R, n = Model.curve(K, 2), 28
    def hull(u, v):
        y, w, lo, hi = R[round(v * (len(R) - 1))]
        c, q = cos(TAU * u), sin(TAU * u)
        return (math.copysign(abs(c) ** .78, c) * w, y, (lo + hi) / 2 + math.copysign(abs(q) ** .78, q) * (hi - lo) / 2)
    m.grid(hull, n, len(R) - 1, lambda i, j: B if 16 <= i < 26 else T, True, (True, True), (0, 1, 0))
    t = m.surface()
    def front(P, s, mat):                                                    # outlines seen from the front, x to the machine's right
        m.decal(t, (0, 2, 0), (-1, 0, 0), (0, 0, 1), [(-s * x, z) for x, z in P][::-s], mat, .017, .21)
        m.strip(t, [(s * x, 5, z) for x, z in evenly(P, .16)], .046, BLACK, .024, 1, 1, soft=False, closed=True, toward=(0, -1, 0))
    def flank(P, s, mat):                                                    # and from the side: (y, z)
        m.decal(t, (0, 0, 0), (0, s, 0), (0, 0, 1), [(s * y, z) for y, z in P][::s], mat, .017, .21)
        m.strip(t, [(s * 3, y, z) for y, z in evenly(P, .16)], .046, BLACK, .024, 1, 1, soft=False, closed=True, toward=(-s, 0, 0))
    def line(s, P, w=.017, mat='#0b0c0f~plain', lift=.010, closed=True):
        m.strip(t, [(s * 3, y, z) for y, z in evenly(P, .19, closed)], w, mat, lift, 1, 1, soft=False, closed=closed, toward=(-s, 0, 0))
    for s in (-1, 1):
        front(rounded([(.05, 1.40), (.66, 1.30), (1.00, 1.42), (1.10, 1.70), (.94, 2.10), (.50, 2.27), (.05, 2.29)], 1, .16), s, GL)
        front(rounded([(.14, .82), (.46, .80), (.60, 1.00), (.52, 1.15), (.12, 1.12)], 1, .2), s, GL)
        flank(rounded([(1.02, 1.44), (2.12, 1.44), (2.27, 1.62), (2.00, 2.05), (1.70, 2.20), (1.02, 2.24)], 1, .14), s, GL)
        flank(rounded([(-.78, 1.46), (.66, 1.46), (.66, 2.24), (-.78, 2.24)], 2, .10), s, GL)
        flank(rounded([(-1.52, 1.62), (-1.12, 1.56), (-1.12, 2.16), (-1.44, 2.10)], 1, .22), s, GL)
        line(s, [(.90, .62), (2.12, .66), (2.38, 1.04), (2.42, 1.62), (2.06, 2.20), (1.70, 2.35), (.90, 2.38)])
        line(s, [(-.95, .60), (.78, .60), (.78, 2.38), (-.95, 2.38)])
        line(s, [(-.95, 1.32), (-2.15, 1.44)], .035, BLACK, .016, False)       # the rail of the sliding door
        line(s, [(1.00, 1.27), (1.18, 1.27)], .050, STEEL, .020, False); line(s, [(.50, 1.27), (.68, 1.27)], .050, STEEL, .020, False)
        m.strip(t, evenly([(s * 3, 2.86, 1.00), (s * 3, 1.5, 1.02), (s * 3, -.6, 1.05), (s * 3, -1.7, 1.30), (s * 3, -2.75, 1.76)], .19, False), [.03, .11, .12, .12, .07], '#f8fafc~metal', .013, 1, 1, soft=False, toward=(-s, 0, 0))
        with on(m, 'right' if s > 0 else 'left', 0, 1.372, 0):
            letters(m, 'RESCUE', s * -.12, 1.275, .20, '#f8fafc~plain', .004, .24)
        with on(m, 'right' if s > 0 else 'left', 0, 1.348, 0):
            letters(m, '27', s * 1.62, .82, .24, '#1d2026~plain', .004, .24)
        m.strip(t, evenly([(s * .14, 5, 1.35), (s * .20, 5, 1.55), (s * .52, 5, 2.02)], .12, False), [.034, .030, .016], '#1b1d22~plain', .040, 1, 1, soft=False, toward=(0, -1, 0))      # wipers
    # ---- engines on the roof
    m.skin([rr(1.32, 0, .26, 2.36, 2.56, .06), rr(1.10, 0, .47, 2.34, 2.76, .10, .86), rr(.30, 0, .55, 2.34, 2.88, .12, .86), rr(-.90, 0, .55, 2.34, 2.86, .12, .86), rr(-1.80, 0, .42, 2.26, 2.68, .10, .86), rr(-2.55, 0, .22, 2.16, 2.42, .06)], T, 1)
    for s in (-1, 1):
        with m.at(s * .27, 1.17, 2.60, rx=-pi / 2 + .22):                     # intakes with a mesh
            turned(m, 0, 0, [(.150, -.08), (.165, .06), (.150, .085), (.125, .080), (.115, .02)], STEEL, 14); turned(m, 0, 0, [(.118, .030), (.0001, .031)], '#0a0b0d~plain', 14)
            for k in range(5):
                h = math.sqrt(max(0, .116 ** 2 - ((k - 2) * .042) ** 2))
                m.raw([((k - 2) * .042 - .004, -h, .040), ((k - 2) * .042 + .004, -h, .040), ((k - 2) * .042 + .004, h, .040), ((k - 2) * .042 - .004, h, .040)], [(0, 1, 2, 3)], '#7b818d~metal')
        with on(m, 'right' if s > 0 else 'left', 0, .505, 0):
            louvres(m, s * -.12, 2.62, .66, .22, 4, D, deep=.035); louvres(m, s * -.94, 2.60, .40, .18, 3, D, deep=.035)
        m.tube([(s * .34, -1.45, 2.54), (s * .50, -1.72, 2.60), (s * .60, -2.02, 2.68)], .105, '#7a6350~metal', 10, 2); m.tube([(s * .598, -2.016, 2.678), (s * .606, -2.04, 2.685)], .088, '#0a0b0d~plain', 10, 1, soft=False)
    turned(m, 0, .20, [(.240, 2.84), (.240, 2.875), (.115, 2.89), (.085, 2.92), (.085, 3.02)], STEEL, 14); turned(m, 0, .20, [(.205, 2.925), (.215, 2.945), (.205, 2.965), (.09, 2.965)], D, 14)
    for k in range(4):
        a = pi / 2 * k + .5
        m.tube([(cos(a) * .19, .20 + sin(a) * .19, 2.87), (cos(a) * .17, .20 + sin(a) * .17, 3.00)], .014, STEEL, 5, 1, soft=False)
    turned(m, 0, -1.30, [(.060, 2.78), (.060, 2.83), (.045, 2.87), (.0001, 2.885)], 'G#ff5d5d', 9)
    # ---- the tail
    boom = lambda q: mix(.395, .195, q)
    m.tube([(0, mix(-2.62, -6.98, k / 6), mix(1.86, 2.06, k / 6)) for k in range(7)], [boom(k / 6) for k in range(7)], T, 16, 1, soft=False)
    for q in (.30, .52, .92):
        with m.at(0, mix(-2.62, -6.98, q), mix(1.86, 2.06, q), rx=-pi / 2 - .046):
            turned(m, 0, 0, [(boom(q) - .01, -.05), (boom(q) + .010, -.045), (boom(q) + .008, .045), (boom(q) - .01, .05)], '#f8fafc~metal' if q > .9 else T, 16)
    m.tube([(0, -2.45, 2.31), (0, -4.6, 2.28), (0, -6.85, 2.27)], .060, D, 6, 1, soft=False)
    for s in (-1, 1):
        with m.at(s * .312, -4.55, 1.952, rx=pi / 2, rz=TURN['right' if s > 0 else 'left'] - s * .046):
            letters(m, 'SJ-27', 0, 0, .23, '#f8fafc~plain', 0, .24)
        m.skin([[(s * x, -6.30 + d + c * a, 2.02 + b * c) for a, b in ((.24, 0), (.14, .05), (-.05, .045), (-.24, 0), (-.05, -.03), (.14, -.04))] for x, c, d in ((.10, 1.0, 0), (.14, 1.0, 0), (.6, .95, -.02), (1.0, .88, -.05), (1.03, .88, -.05))], T, 1)
        m.side([(-6.02, 2.12), (-6.44, 2.52), (-6.72, 2.52), (-6.62, 1.98), (-6.56, 1.70), (-6.32, 1.70)], .050, '#f8fafc~metal', s * 1.045, .012)
        m.box(s * 1.045, -6.20, 2.13, .045, .10, .04, 'G#ff5d5d' if s < 0 else 'G#4ade80', .008)
    with m.at(0, -7.40, 2.12):                                              # the ring with its fan
        m.revolve_x([(-.150, .455), (-.120, .440), (.120, .440), (.150, .455), (.125, .600), (.07, .640), (-.07, .640), (-.125, .600)], T, 24)
        for k in range(10):
            a = TAU * k / 10
            m.raw([(x, cos(a + q) * r, sin(a + q) * r) for r, x, q in ((.10, -.030, -.10), (.432, -.020, -.02), (.432, .040, .17), (.10, .050, .34))], [(0, 1, 2, 3)], '#aab2bf~metal', True)
        m.revolve_x([(-.10, .004), (-.10, .085), (-.05, .115), (.05, .115), (.10, .085), (.10, .004)], D, 12)
        for k in range(3):
            a = TAU * k / 3 + pi / 2
            m.tube([(-.105, cos(a) * .06, sin(a) * .06), (-.105, cos(a) * .47, sin(a) * .47)], .020, T, 5, 1, soft=False)
    m.side([(-7.00, 2.50), (-7.22, 2.68), (-7.56, 3.11), (-7.92, 3.11), (-8.05, 2.62), (-8.03, 2.18), (-7.86, 2.36), (-7.60, 2.70)], .105, T, 0, .030)
    m.side([(-7.02, 1.76), (-7.42, 1.56), (-7.82, 1.66), (-8.02, 2.02), (-7.98, 1.50), (-7.86, 1.26), (-7.62, 1.26), (-7.24, 1.46)], .090, T, 0, .026)
    m.side([(-7.60, 3.06), (-7.66, 2.98), (-7.94, 2.98), (-7.925, 3.06)], .112, '#f8fafc~metal', 0, 0); m.box(0, -8.00, 2.60, .05, .05, .07, 'G#fff6e0', .01)
    m.tube([(0, -7.74, 1.29), (0, -7.96, 1.20)], .022, STEEL, 5, 1, soft=False)
    # ---- skids
    for s in (-1, 1):
        m.tube([(s * 1.15, -2.05, .075), (s * 1.15, -1.0, .065), (s * 1.15, 1.4, .065), (s * 1.15, 2.15, .085), (s * 1.15, 2.52, .22), (s * 1.15, 2.66, .40)], .060, D, 8, 3)
        for k in range(2):
            plank(m, s * 1.15 if s > 0 else s * 1.15, (.62, -.62)[k], .17, .62, .150, '#3a3f49~metal', .006)
        m.tube([(s * .20, 1.40, .44), (s * .62, 1.40, .38), (s * 1.02, 1.40, .20), (s * 1.15, 1.40, .07)], .050, D, 7, 2); m.tube([(s * .20, -.95, .46), (s * .62, -.95, .38), (s * 1.02, -.95, .20), (s * 1.15, -.95, .07)], .050, D, 7, 2)
    for y in (1.40, -.95):
        m.tube([(-.20, y, .44), (.20, y, .44)], .050, D, 7, 1, soft=False)
    with m.at(0, 2.42, .47, rx=pi - .75):                                    # landing light, aerials, pitot tubes
        turned(m, 0, 0, [(.115, -.02), (.125, .09), (.100, .10)], D, 12); turned(m, 0, 0, [(.100, .092), (.0001, .098)], 'G#fff2c4', 12)
    m.side([(-1.0, .44), (-1.32, .20), (-1.42, .20), (-1.36, .50)], .020, D, 0, 0); m.side([(-3.55, 2.24), (-3.86, 2.60), (-3.98, 2.60), (-3.95, 2.24)], .020, '#f8fafc~plain', 0, 0)
    for s in (-1, 1):
        m.tube([(s * .30, 3.14, .92), (s * .32, 3.26, .86), (s * .32, 3.40, .86)], .013, STEEL, 4, 1, soft=False)

@place('rotor', 800, ground=False)
def _(m):
    D, m.whole, m.sharp = '#23272f~metal', True, True
    turned(m, 0, 0, [(.0001, -.10), (.150, -.10), (.205, -.065), (.205, .010), (.140, .040), (.115, .115), (.070, .138), (.0001, .140)], D, 14)
    S = [(.40, .15, .040, .16), (.72, .34, .046, .15), (2.6, .36, .042, .11), (4.6, .36, .038, .07), (5.62, .36, .036, .05), (6.05, .36, .034, .04), (6.46, .35, .030, .03), (6.55, .27, .016, .03)]
    for k in range(4):
        with m.at(rz=pi / 2 * k):
            m.box(.30, 0, -.045, .38, .17, .085, STEEL); m.box(.52, 0, -.040, .22, .12, .075, D)
            m.tube([(.24, .10, -.02), (.20, .19, -.05), (.17, .17, -.09)], .016, STEEL, 5, 1, soft=False)
            def blade(u, v):
                x, c, h, a = S[round(v * (len(S) - 1))]
                p, q = ((-.30, 0), (-.18, .5), (.10, .42), (.70, .0), (.10, -.35), (-.18, -.45))[round(u * 6) % 6]
                return (x, (p * cos(a) * c + q * h * sin(a)) - .02, q * h - p * c * sin(a) - .035 * (x / 6.55) ** 2 + .004)
            m.grid(blade, 6, len(S) - 1, lambda i, j: '#facc15~plain' if j >= 5 else ('#e5e7eb~plain' if j == 4 else ('#4a505c~metal' if i in (0, 5) else '#2c313a~metal')), True, (True, True), (1, 0, 0))

@place('snowcat', 8720)
def _(m):                                                                   # a snow groomer: nose to +X
    T, D, m.near = 'T~metal', '#2a2d34~metal', .05
    old, m.sharp = m.sharp, True
    # ---- tracks: a rubber belt with steel cleats, wheels inside
    arc = lambda x, a0, a1, r: [(x + cos(mix(a0, a1, k / 7)) * r, .565 + sin(mix(a0, a1, k / 7)) * r) for k in range(8)]
    def loop(r):
        return arc(2.84, -pi / 2, pi / 2, r) + arc(-2.84, pi / 2, pi * 1.5, r)
    A, I = loop(.525), loop(.480)
    N = len(A)
    length = [math.dist(A[k], A[(k + 1) % N]) for k in range(N)]
    for s in (-1, 1):
        y0, y1 = s * 1.52, s * 2.41
        lo, hi = min(y0, y1), max(y0, y1)
        m.raw([(x, y, z) for P in (A, I) for x, z in P for y in (lo, hi)],
              [f for k in range(N) for q in [(k + 1) % N] for f in ((2 * k, 2 * k + 1, 2 * q + 1, 2 * q), (2 * N + 2 * k, 2 * N + 2 * q, 2 * N + 2 * q + 1, 2 * N + 2 * k + 1), (2 * k + 1, 2 * N + 2 * k + 1, 2 * N + 2 * q + 1, 2 * q + 1), (2 * k, 2 * q, 2 * N + 2 * q, 2 * N + 2 * k))], '#17181c~plain')
        total, count = sum(length), 48
        for c in range(count):                                              # cleats
            want, k = total * (c + .5) / count, 0
            while want > length[k]:
                want -= length[k]; k += 1
            a, b = V(A[k]), V(A[(k + 1) % N])
            d = (b - a).normalized(); o = V((d.y, -d.x)); p = a + d * want
            P = [p - d * .034, p - d * .014 + o * .048, p + d * .014 + o * .048, p + d * .034]
            m.raw([(q.x, y, q.y) for y in (lo - .02, hi + .05 if s > 0 else hi + .02) for q in P] if s > 0 else [(q.x, y, q.y) for y in (lo - .05, hi + .02) for q in P],
                  [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (0, 1, 2, 3) if s < 0 else (7, 6, 5, 4)], '#8d939f~metal')
        with on(m, 'front' if s > 0 else 'back', 0, abs(y1) - .06, 0):
            for k in range(5):                                              # road wheels
                x = -1.76 + k * .88
                turned(m, x, .425, [(.350, -.20), (.365, -.03), (.340, 0), (.225, 0), (.205, -.06)], '#202227~plain', 14); turned(m, x, .425, [(.216, -.02), (.198, -.075), (.085, -.075), (.066, -.010), (.0001, -.005)], '#c3c8d1~metal', 14)
                for i in range(5):
                    a = TAU * i / 5
                    m.raw([(x + cos(a) * .145 + u * .017, .425 + sin(a) * .145 + v * .017, -.066) for u, v in ((-1, 0), (0, -1), (1, 0), (0, 1))], [(0, 1, 2, 3)], '#3b3f48~metal')
            for x, teeth in ((-2.84, 0), (2.84, 1)) if s > 0 else ((-2.84, 1), (2.84, 0)):       # idler in front, sprocket behind
                turned(m, x, .565, [(.400, -.22), (.415, -.19), (.415, -.05), (.385, -.02), (.330, -.02), (.300, -.06), (.120, -.06), (.110, .010), (.0001, .015)], T if teeth else '#8d939f~metal', 16)
                for i in range(12 if teeth else 5):
                    a = TAU * i / (12 if teeth else 5)
                    if teeth:
                        m.raw([(x + cos(a + q) * r, .565 + sin(a + q) * r, z) for z in (-.05, -.12) for r, q in ((.40, -.10), (.475, -.04), (.475, .04), (.40, .10))], [(0, 1, 2, 3), (1, 5, 6, 2), (0, 4, 5, 1), (2, 6, 7, 3)], '#8d939f~metal')
                    else:
                        flat(m, [(x + cos(a + q) * r, .565 + sin(a + q) * r) for r, q in ((.150, -.30), (.270, -.24), (.270, .24), (.150, .30))], -.058, '#1a1c20~plain')
            m.box(0, .565, -.60, 5.0, .16, .30, D)                              # the frame that holds them
        for x0, x1, z0, z1 in ((-3.20, -3.42 + .02, 1.18, 1.02), (3.10, 3.34, 1.18, 1.00)):      # guards over the track
            v = [(x0, lo - .02, z0), (x1, lo - .02, z1), (x1, hi + .03, z1), (x0, hi + .03, z0)]
            m.raw(v + [(a, b, c - .03) for a, b, c in v], [(0, 1, 2, 3) if x1 > x0 else (3, 2, 1, 0), (4, 5, 6, 7) if x1 < x0 else (7, 6, 5, 4), (1, 5, 6, 2) if x1 > x0 else (2, 6, 5, 1)], T, True)
        m.box(-.05, (lo + hi) / 2, 1.15, 6.30, hi - lo + .05, .035, T)
        for k in range(9):
            pane(m, -3.02 + k * .67, lo + .10, -2.46 + k * .67, hi - .06, 1.1865, '#24262c~plain')
    # ---- chassis
    m.sharp = False
    m.prism([(-3.25, .62), (2.80, .62), (3.22, .92), (3.26, 1.30), (3.10, 1.44), (-3.25, 1.44)], 2.90, T, bevel=.030)
    m.sharp = True
    with on(m, 'right', 0, 3.245, 0):                                       # its nose: grille, lamps, hooks
        with m.at(0, 1.12, 0, rx=.10):
            louvres(m, 0, 0, 1.10, .26, 4, D); letters(m, 'SNOWCAT', 0, .215, .085, '#f8fafc~plain', .004, .22)
            for x in (-.92, .92):
                rect(m, .40, .26, [(.03, 0), (.025, .035), (0, .035), (-.01, .010)], BLACK, x, .02); pane(m, x - .20, -.11, x + .20, .15, .012, 'G#fff2c4')
                for k in range(3):
                    pane(m, x - .135 + k * .13, -.11, x - .125 + k * .13, .15, .013, '#c9b98f~plain')
            for x in (-1.24, 1.24):
                pane(m, x - .06, -.07, x + .06, .09, .006, 'G#ff9d2e')
        for x in (-.62, .62):
            m.tube([(x - .06, .74, -.12), (x - .06, .74, .06), (x + .06, .74, .06), (x + .06, .74, -.12)], .022, '#dc2626~metal', 5, 1, soft=False)
    with on(m, 'left', 0, 3.250, 0):
        louvres(m, 0, 1.06, 1.60, .46, 6, D)
        for x in (-1.18, 1.18):
            for z, c in ((1.20, 'G#ff5d5d'), (1.03, 'G#ff9d2e')):
                rect(m, .20, .12, [(.014, 0), (.012, .020), (0, .020), (-.004, .012)], BLACK, x, z); pane(m, x - .10, z - .06, x + .10, z + .06, .013, c)
        m.box(0, .70, 0, .24, .16, .10, D); m.tube([(-.05, .70, .08), (-.05, .70, .14), (.05, .70, .14), (.05, .70, .08)], .018, STEEL, 5, 1, soft=False)
    # ---- cabin
    L = ((2.90, .30, 1.30, 1.42), (2.96, .31, 1.30, 1.72), (2.44, .40, 1.17, 2.34))       # front x, back x, half width, height
    P = lambda k, f, s: (L[k][0] if f else L[k][1], s * L[k][2], L[k][3])
    for a, b, k0, k1 in (((1, -1), (1, 1), 0, 1), ((1, -1), (1, 1), 1, 2), ((1, 1), (0, 1), 0, 1), ((1, 1), (0, 1), 1, 2), ((0, -1), (1, -1), 0, 1), ((0, -1), (1, -1), 1, 2), ((0, 1), (0, -1), 0, 2)):
        F, W, H = wall_of(P(k0, *a), P(k0, *b), P(k1, *b), P(k1, *a))
        m.raw([F(0, 0), F(W, 0), F(W, H), F(0, H)], [(0, 1, 2, 3)], T)
        if k1 == 2 and k0 == 1 and a[0] == b[0]:                              # windscreen with wipers
            glazed(m, F, .10, .08, W - .10, H - .08, r=.12)
            for x in (.62, 1.55):
                m.tube([F(x, .03, .02), F(x + .10, .20, .045), F(x + .28, .52, .040)], .011, BLACK, 4, 1, soft=False); m.tube([F(x + .12, .30, .035), F(x + .40, .70, .035)], .009, '#2b2e35~plain', 3, 1, soft=False)
        elif k0 == 1:                                                       # doors on both sides
            q = (lambda x: x) if a[0] else (lambda x: W - x)
            for x0, x1 in ((.52, 1.36), (1.50, 2.16)):
                glazed(m, F, min(q(x0), q(x1)), .07, max(q(x0), q(x1)), H - .08)
            for x0, y0, x1, y1 in ((.42, -.24, .42, H - .02), (1.44, -.24, 1.44, H - .02), (.42, -.24, 1.44, -.24)):
                e = .007
                R = [F(q(x0) - (e if x0 == x1 else 0), y0 - (e if y0 == y1 else 0), .003), F(q(x1) + (e if x0 == x1 else 0), y0 - (e if y0 == y1 else 0), .003), F(q(x1) + (e if x0 == x1 else 0), y1 + (e if y0 == y1 else 0), .003), F(q(x0) - (e if x0 == x1 else 0), y1 + (e if y0 == y1 else 0), .003)]
                m.raw(R, [(0, 1, 2, 3)], '#0b0c0f~plain', True)
            m.tube([F(q(1.36), -.06, .01), F(q(1.36), -.06, .05), F(q(1.18), -.06, .05), F(q(1.18), -.06, .01)], .013, STEEL, 5, 1, soft=False)
            m.tube([F(q(.34), .04, .02), F(q(.34), .06, .09), F(q(.36), .56, .09), F(q(.36), .58, .02)], .015, '#facc15~metal', 5, 1, soft=False)
        elif k0 == 0 and k1 == 2:
            glazed(m, F, .45, .42, W - .45, H - .10)
    rect(m, 2.12, 2.44, [(-.06, 2.30), (.02, 2.325), (.045, 2.36), (.035, 2.405), (-.02, 2.43), (-.08, 2.435)], '#eef1f5~metal', 1.42, 0, (True, True))
    m.box(2.30, 0, 2.43, .10, 1.90, .030, D)                                  # lamps on the roof, a beacon, an aerial
    for y in (-.78, -.40, .40, .78):
        m.box(2.30, y, 2.455, .10, .24, .115, BLACK, .012)
        with on(m, 'right', y, 2.350, 2.512):
            pane(m, -.100, -.042, .100, .042, .002, 'G#fff2c4')
    turned(m, .75, .72, [(.085, 2.43), (.085, 2.455), (.065, 2.46)], D, 10); turned(m, .75, .72, [(.065, 2.455), (.068, 2.53), (.045, 2.565), (.0001, 2.57)], 'G#ff9d2e', 10)
    m.tube([(.62, -.80, 2.42), (.55, -.80, 2.60)], .010, BLACK, 4, 1, soft=False); rect(m, .66, .66, [(0, 2.434), (0, 2.462), (-.03, 2.470)], '#cfd5de~metal', 1.40, 0, (False, True))
    for s in (-1, 1):                                                       # mirrors
        m.tube([(2.70, s * 1.26, 1.74), (2.92, s * 1.52, 1.80), (2.92, s * 1.52, 2.20)], .014, BLACK, 5, 1, soft=False)
        m.box(2.92, s * 1.55, 1.92, .055, .19, .30, BLACK, .012)
        with on(m, 'left', -s * 1.55, -2.891, 2.07):
            pane(m, -.080, -.130, .080, .130, .002, 'C#dfe6ee')
        with on(m, 'front' if s > 0 else 'back', 0, 1.302, 0):
            letters(m, '07', -s * .72, 1.560, .20, '#f8fafc~plain', .003, .24)
        m.box(1.95, s * 1.40, 1.185, .62, .16, .03, D)
    # ---- the load behind
    W1_, W2_ = '#8a5a30~woodx', '#74481f~woodx'
    m.box(-1.52, 0, 1.44, 3.36, 2.72, .05, D)
    for s in (-1, 1):
        m.box(-1.52, s * 1.322, 1.49, 3.30, .030, .59, '#5f3a19~woodx'); m.box(-1.52 + s * 1.645, 0, 1.49, .030, 2.60, .59, '#5f3a19~woody')      # their inner side
        with on(m, 'front' if s > 0 else 'back', 0, 1.335, 0):
            for k in range(3):
                plank(m, -s * -1.52, 1.585 + k * .205, 3.34, .185, .030, (W1_, W2_, '#7f5228~woodx')[k], .008, (.004, -.006, .003)[k])
            for k in range(5):
                m.box(-s * (-3.10 + k * .79), 1.44, .028, .075, .66, .026, D)
                nails(m, [(-s * (-3.10 + k * .79), 1.585 + j * .205, .054) for j in range(3)], .015, STEEL, (0, 0, 1), .008, 5)
    for side, x in (('left', 3.19), ('right', .13)):
        with on(m, side, 0, x, 0):
            for k in range(3):
                plank(m, 0, 1.585 + k * .205, 2.66, .185, .030, ('#7f5228~woody', '#8a5a30~woody', '#74481f~woody')[k], .008)
    m.sharp = False
    heap = lambda x, y: 1.52 + .66 * max(0, 1 - ((x + 1.95) / 1.18) ** 4) ** .5 * max(0, 1 - (y / 1.22) ** 4) ** .5 + .035 * sin(x * 7 + y * 3) * cos(y * 6)
    n1, n2 = 12, 9
    G = [(mix(-3.10, -.80, i / n1), mix(-1.20, 1.20, j / n2)) for j in range(n2 + 1) for i in range(n1 + 1)]      # a tarpaulin over boxes, roped down
    m.raw([(x, y, heap(x, y)) for x, y in G], [(j * (n1 + 1) + i, j * (n1 + 1) + i + 1, (j + 1) * (n1 + 1) + i + 1, (j + 1) * (n1 + 1) + i) for j in range(n2) for i in range(n1)], '#4b6350~cloth')
    for x in (-2.55, -1.45):
        m.tube([(x, y, heap(x, y) + .012) for y in (-1.2, -.95, -.5, 0, .5, .95, 1.2)], .016, '#d9c58f~cloth', 4, 1, soft=False)
    m.tube([(x, .1, heap(x, .1) + .012) for x in (-3.05, -2.8, -2.2, -1.6, -1.1, -.85)], .016, '#d9c58f~cloth', 4, 1, soft=False)
    m.sharp = True
    for y, c in ((-.92, '#b91c1c~plain'), (-.62, '#b91c1c~plain'), (-.32, '#facc15~plain')):             # fuel cans, a box, the exhaust
        m.box(-.42, y, 1.49, .36, .19, .48, c, .025); m.tube([(-.52, y, 1.96), (-.52, y, 2.02), (-.34, y, 2.02), (-.34, y, 1.96)], .014, c, 4, 1, soft=False)
    m.box(-.38, .28, 1.49, .56, .62, .42, '#a87842~woodx', .012); m.box(-.38, .28, 1.60, .58, .05, .32, D); m.box(-.38, .28, 1.905, .58, .05, .012, D)
    m.sharp = False
    turned(m, -.28, 1.02, [(.080, 1.44), (.080, 2.02), (.066, 2.05), (.066, 2.40), (.050, 2.40), (.045, 2.32), (.0001, 2.32)], '#5b5f69~metal', 10); turned(m, -.28, 1.02, [(.094, 1.62), (.100, 1.63), (.100, 1.95), (.094, 1.96)], '#a9afba~metal', 10)
    # ---- the blade
    front = [(3.70, .10), (3.565, .30), (3.520, .56), (3.560, .82), (3.690, 1.05)]
    ring = front + [(x - .055, z + (.012 if k == 0 else 0)) for k, (x, z) in reversed(list(enumerate(front)))]
    Y = [(-2.14, .150), (-1.92, .125), (-1.70, 0), (0, 0), (1.70, 0), (1.92, .125), (2.14, .150)]
    m.loft([(y, [(x + d, z) for x, z in ring]) for y, d in Y], '#facc15~metal', True, False)
    m.sharp = True
    m.loft([(y, [(3.735 + d, .02), (3.735 + d, .16), (3.70 + d, .16), (3.70 + d, .02)]) for y, d in Y], '#9aa1ad~metal', True, False)
    for y in (-1.35, -.45, .45, 1.35):
        m.box(3.44, y, .24, .10, .06, .66, '#d9a90f~metal')
    for s in (-1, 1):
        m.box(3.32, s * .62, .56, .34, .13, .16, D, .012); m.tube([(3.20, s * .30, 1.22), (3.36, s * .30, 1.06)], .052, D, 8, 1, soft=False); m.tube([(3.34, s * .30, 1.08), (3.50, s * .30, .92)], .026, 'C#dfe6ee', 7, 1, soft=False)
        m.box(3.68, s * 1.98, 1.07, .035, .035, .34, '#ef4444~plain')          # poles that show the driver where the blade ends
    m.sharp = old
