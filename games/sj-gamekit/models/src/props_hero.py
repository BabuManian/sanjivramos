"""Hand-made versions of the things players look at most: trees, wheels, pick-ups, the farm. Same names, sizes, origins and
tint slots as the simple versions in the other files, which they replace."""
from lib import model, TAU
import math

BARK, BARK2, BARK3 = '#5b3a22', '#6b4a2b', '#4a2f1b'


# ---------- trees (5 m, trunk on the origin)
def trunk(m, r0, r1, h, col, roots=5, lean=0.0):
    """a trunk that widens into roots; z starts below the ground"""
    n, rows, vs, fs = 9, 5, [], []
    for i in range(rows):
        t = i / (rows - 1)
        for k in range(n):
            a = TAU * k / n
            flare = (1 + 0.55 * max(0, 1 - t * 3.2) * (0.5 + 0.5 * math.cos(a * roots))) * (1 + 0.06 * math.sin(k * 2.4 + i * 1.9))
            r = (r0 + (r1 - r0) * t) * flare
            vs.append((math.cos(a) * r + lean * t * t, math.sin(a) * r, -0.4 + h * t))
    for i in range(rows - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            fs += [(a, b, b + n), (a, b + n, a + n)]
    m.raw(vs, fs, col)


def bough(m, z, r, h, cols, n, turn, droop=0.32, snow=None):
    """one skirt of a conifer: a ring of drooping branch tips"""
    vs, fs = [(0, 0, z + h)], []
    for k in range(n * 2):
        a = turn + TAU * k / (n * 2)
        tip = k % 2 == 0
        q = r * (1 + 0.07 * math.sin(k * 5.1 + turn * 7)) if tip else r * 0.70
        vs.append((math.cos(a) * q, math.sin(a) * q, z - (droop * r * 0.42 if tip else -0.05)))
    vs.append((0, 0, z + h * 0.16))
    N = n * 2
    for k in range(N):
        a, b = 1 + k, 1 + (k + 1) % N
        fs.append((0, a, b))
        fs.append((N + 1, b, a))
    m.raw(vs, fs, cols)
    if snow:
        m.raw([(0, 0, z + h + 0.02)] + [(x * 0.74, y * 0.74, v + (z + h - v) * 0.26 + 0.035) for x, y, v in vs[1:N + 1]], [(0, 1 + k, 1 + (k + 1) % N) for k in range(N)], snow)


def pine(m, snow=None):
    trunk(m, 0.2, 0.09, 2.6, BARK)
    tiers = [(1.0, 1.52, 1.25), (1.65, 1.34, 1.2), (2.3, 1.12, 1.15), (2.95, 0.88, 1.05), (3.55, 0.62, 0.95), (4.1, 0.38, 0.9)]
    cols = ['#1c4c31', '#205638', '#256440', '#2b7048', '#328052', '#3c9160']
    for i, (z, r, h) in enumerate(tiers):
        bough(m, z, r, h, 'R' + cols[i], 10 - i // 2, i * 0.37, snow=snow)


model('nature', 'pine', angle=55, max_tris=420, exact=True)(lambda m: pine(m))
model('nature', 'pine_snow', angle=55, max_tris=520, exact=True)(lambda m: pine(m, '#f4f8ff'))


def oak(m, mats):
    trunk(m, 0.3, 0.16, 3.1, BARK2)
    for x, z, ry, rz in ((0.08, 1.55, 0.8, 0.2), (-0.08, 1.45, -0.85, 0.5), (0.0, 1.8, 0.7, 2.0)):
        with m.at(x, 0, z, ry=ry, rz=rz):
            m.cyl(0, 0, 0, 0.1, 1.2, BARK2, 6, 0.05)
    m.tufts(0, 0, 3.75, 1.28, mats, 2)
    for x, y, z, r in ((1.0, 0.25, 3.0, 0.82), (-0.98, 0.3, 3.1, 0.84), (0.1, -0.85, 3.05, 0.8)):
        m.tufts(x, y, z, r, mats, 1, out=0.4)


model('nature', 'oak', angle=180, max_tris=900, exact=True)(lambda m: oak(m, ['R#3f8f3a', 'R#357a32', 'R#4a9e42', 'R#2f7030']))
model('nature', 'oak_tint', angle=180, max_tris=900, exact=True)(lambda m: oak(m, ['T']))


@model('nature', 'jungle', angle=180, max_tris=900, exact=True)
def _(m):
    trunk(m, 0.3, 0.17, 4.1, '#5a3f22', 4)
    for z, r, c, s in ((3.3, 1.55, ['R#14532d', 'R#185f34'], 2), (3.95, 1.2, ['R#1a6b35', 'R#207a3d'], 1), (4.45, 0.8, ['R#26843f', 'R#2f9449'], 1)):
        m.tufts(0, 0, z, r, c, s, sz=0.42, out=0.42)
    for k in range(5):
        a = k * TAU / 5 + 0.4
        m.cyl(math.cos(a) * 1.1, math.sin(a) * 1.1, 1.9 + 0.25 * (k % 3), 0.03, 1.25, 'R#3f7d2c', 4, 0.015)


@model('nature', 'bush', angle=180, max_tris=420, exact=True)
def _(m):
    g = ['R#2f7a35', 'R#3a8d40', 'R#276a2e']
    m.tufts(0, 0, 0.42, 0.5, g, 1, out=0.42)
    m.tufts(0.42, 0.12, 0.32, 0.38, g, 1, out=0.42)
    m.tufts(-0.42, -0.05, 0.34, 0.4, g, 1, out=0.42)


@model('nature', 'palm', angle=60, max_tris=1150, exact=True)
def _(m):
    x = 0
    for k in range(8):                                 # ringed trunk that bends away
        with m.at(x, 0, k * 0.51 - 0.02, ry=0.03 + k * 0.026):
            m.cyl(0, 0, 0, 0.155 - k * 0.008, 0.56, '#8a6236' if k % 2 else '#7a5530', 9, 0.19 - k * 0.009)
        x += 0.015 + k * 0.018
    for k in range(9):                                 # feathered fronds
        a = k * TAU / 9 + 0.2
        low = 0.12 * (k % 2)
        with m.at(x, 0, 4.12, rz=a):
            rib = [(t * 2.0 / 7, 0.42 * math.sin(min(1, t / 7 * 1.15) * 2.2) - (0.75 + low) * (t / 7) ** 2.4) for t in range(8)]
            for i in range(7):
                (x0, z0), (x1, z1) = rib[i], rib[i + 1]
                w = 0.36 * math.sin((i + 0.9) / 7.6 * math.pi) + 0.05
                for s in (-1, 1):
                    m.raw([(x0, 0, z0 + 0.03), (x1, 0, z1 + 0.03), (x1 + 0.13, s * w, z1 - 0.15), (x0 + 0.06, s * w * 0.35, z0 - 0.04)], [(0, 1, 2), (0, 2, 3)] if s < 0 else [(0, 2, 1), (0, 3, 2)], 'R#2f8f3f' if (i + k) % 3 else 'R#3da34c', both=True)
    for k in range(3):
        a = k * TAU / 3
        m.ball(x + math.cos(a) * 0.2, math.sin(a) * 0.2, 4.0, 0.13, '#6b3f1d', 1)


# ---------- wheels: radius 0.5, axle along X; rims take the game's colour
def wheel(name, r, w, spokes, twin, knobs, budget=1250):
    @model('cars', name, ground=False, angle=38, max_tris=budget, exact=True)
    def _(m):
        h, rim = w / 2, r * 0.66
        m.revolve_x([(-h * 0.72, rim), (-h * 0.98, r * 0.78), (-h, r * 0.88), (-h * 0.84, r * 0.965), (-h * 0.5, r * 0.985), (h * 0.5, r * 0.985), (h * 0.84, r * 0.965), (h, r * 0.88), (h * 0.98, r * 0.78), (h * 0.72, rim)], 'R#1b1c21', 28)
        n = 14 if knobs else 20
        for k in range(n):                             # tread blocks, staggered left and right
            for s in (-1, 1):
                with m.at(rx=TAU * (k + 0.25 * s) / n):
                    m.sharp = True
                    m.box(s * h * 0.45, 0, r * 0.97, h * 0.78, r * (0.2 if knobs else 0.17), r * 0.03, 'R#24262c')
        for s in (-1, 1):                              # both sides are finished: karts show the inside too
            m.revolve_x([(s * h * 0.74, rim * 1.02), (s * h * 0.94, rim * 1.0), (s * h * 0.94, rim * 0.9), (s * h * 0.6, rim * 0.86)], 'C#dfe4ec', 28)
            m.cyl(s * h * 0.42, 0, 0, rim * 0.62, 0.02, 'M#8b909c', 16, axis='x')     # brake disc
            for k in range(spokes):
                for off in ((-0.13, 0.13) if twin else (0,)):
                    with m.at(rx=TAU * k / spokes + off):
                        m.box(s * h * 0.78, 0, rim * 0.16, h * 0.22, rim * (0.13 if twin else 0.24), rim * 0.78, 'TS')
            m.cyl(s * h * 0.74, 0, 0, rim * 0.24, h * 0.26, 'C#e5e7eb', 10, axis='x')
        m.cyl(0, 0, 0, rim * 0.88, h * 0.5, '#101115', 20, axis='x')


wheel('wheel_kart', 0.5, 0.46, 5, False, False)
wheel('wheel_car', 0.5, 0.40, 5, True, False, 1500)
wheel('wheel_off', 0.5, 0.50, 6, False, True)


# ---------- pick-ups (about 0.5 across, centred, face Y)
def star(r1, r2, n=5):
    return [(math.sin(k * math.pi / n) * (r1 if k % 2 == 0 else r2), math.cos(k * math.pi / n) * (r1 if k % 2 == 0 else r2)) for k in range(2 * n)]


def puffed(m, pts, layers, mat, x=0, z=0):
    """a pillow shape: the outline shrinks towards both faces. layers = [(scale, half depth), ...], outside first"""
    n, vs, fs = len(pts), [], []
    rings = [(k, -d) for k, d in reversed(layers)] + ([(k, d) for k, d in layers] if layers[0][1] else [(k, d) for k, d in layers[1:]])
    for k, y in rings:
        vs += [(x + px * k, y, z + pz * k) for px, pz in pts]
    for i in range(len(rings) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            fs += [(a, a + n, b + n), (a, b + n, b)]
    a, b = len(vs), len(vs) + 1
    vs += [(x, rings[0][1] * 1.04, z), (x, rings[-1][1] * 1.04, z)]
    last = (len(rings) - 1) * n
    for k in range(n):
        fs += [(a, k, (k + 1) % n), (b, last + (k + 1) % n, last + k)]
    area = sum(pts[k][0] * pts[(k + 1) % n][1] - pts[(k + 1) % n][0] * pts[k][1] for k in range(n))
    m.raw(vs, [tuple(reversed(f)) for f in fs] if area < 0 else fs, mat)


@model('items', 'coin', ground=False, angle=30, max_tris=760, exact=True)
def _(m):
    m.cyl(0, 0, 0, 0.235, 0.07, 'TM', 28, axis='y')
    m.torus(0, 0, 0, 0.236, 0.026, 'TM', 28, 8, axis='y')
    puffed(m, star(0.15, 0.066), [(1, 0.035), (0.92, 0.056), (0.4, 0.062)], 'GT')


@model('items', 'gem', angle=5, ground=False, max_tris=200, exact=True)
def _(m):                                              # brilliant cut
    n, vs, fs = 8, [(0, 0, -0.3)], []
    for r, z, t in ((0.26, 0.05, 0), (0.26, 0.085, 0), (0.215, 0.155, 0.5), (0.15, 0.2, 0)):
        vs += [(r * math.cos(TAU * (k + t) / n), r * math.sin(TAU * (k + t) / n), z) for k in range(n)]
    g = lambda i, k: 1 + i * n + k % n
    for k in range(n):
        fs += [(0, g(0, k + 1), g(0, k)), (g(0, k), g(0, k + 1), g(1, k + 1)), (g(0, k), g(1, k + 1), g(1, k)),
               (g(1, k), g(1, k + 1), g(2, k)), (g(1, k + 1), g(2, k + 1), g(2, k)), (g(2, k), g(3, k + 1), g(3, k)), (g(2, k), g(2, k + 1), g(3, k + 1))]
    m.raw(vs, fs, 'TS')
    m.raw([(0, 0, 0.212)] + [(0.15 * math.cos(TAU * k / n), 0.15 * math.sin(TAU * k / n), 0.2) for k in range(n)], [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)], 'GT')


@model('items', 'star', angle=22, ground=False, max_tris=200, exact=True)
def _(m):
    puffed(m, star(0.31, 0.15), [(1, 0.022), (0.9, 0.045)], 'TS')
    puffed(m, star(0.25, 0.115), [(1, 0.044), (0.35, 0.083)], 'GT')


@model('items', 'heart', angle=70, ground=False, max_tris=520, exact=True)
def _(m):
    pts = []
    for k in range(28):
        t = TAU * k / 28
        pts.append((0.0184 * 16 * math.sin(t) ** 3, 0.0184 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + 0.035))
    puffed(m, pts, [(1, 0.0), (0.97, 0.034), (0.86, 0.064), (0.62, 0.083), (0.3, 0.09)], 'TS')


# ---------- the farm
@model('built', 'house', max_tris=2600, exact=True)     # 8 x 7 m farmhouse, front faces Y
def _(m):
    m.box(0, 0, 0, 7, 6, 0.35, '#8d8478', 0.04)
    m.box(0, 0, 0.3, 6.86, 5.86, 3.1, '#e7dcc6', 0.02)
    m.sharp = True
    for k in range(7):                                 # clapboards
        for s in (-1, 1):
            m.box(0, s * 2.945, 0.42 + k * 0.42, 6.9, 0.05, 0.05, '#d3c6ab'); m.box(s * 3.445, 0, 0.42 + k * 0.42, 0.05, 5.9, 0.05, '#d3c6ab')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 3.42, sy * 2.92, 0.3, 0.2, 0.2, 3.1, '#f8fafc')
    m.prism([(-3.5, 3.3), (3.5, 3.3), (0, 5.72)], 5.9, '#e7dcc6')
    sl = math.atan2(2.62, 3.96)
    for s in (-1, 1):                                  # tiled roof in overlapping rows
        for k in range(8):
            t = (k + 0.5) / 8
            with m.at(s * 3.92 * (1 - t), 0, 3.3 + 2.62 * t, ry=s * sl):
                m.box(0, 0, 0.0, 0.66, 6.8, 0.13, '#7c2d2d' if k % 2 else '#86332f')
        m.box(s * 3.9, 0, 3.12, 0.12, 6.7, 0.14, '#f1f5f9')
    m.box(0, 0, 5.88, 0.34, 6.8, 0.12, '#6b2525')
    m.box(2.0, -1.2, 4.2, 0.8, 0.8, 2.1, '#8a5a44', 0.03); m.box(2.0, -1.2, 6.2, 0.96, 0.96, 0.16, '#6f4636', 0.03)
    m.box(0, 2.98, 0.25, 1.3, 0.1, 2.25, '#f8fafc', 0.02); m.box(0, 3.03, 0.27, 1.04, 0.08, 2.08, 'S#7a3b22', 0.02)
    for z in (0.45, 1.4):
        for x in (-0.24, 0.24):
            m.box(x, 3.07, z, 0.36, 0.04, 0.72, 'S#8c4629', 0.01)
    m.ball(0.4, 3.12, 1.3, 0.05, 'C#e8c46a', 1)
    wins = [(x, 1) for x in (-2.2, 2.2)] + [(x, -1) for x in (-2.0, 0.0, 2.0)]
    for x, s in wins:                                  # framed windows with shutters
        m.box(x, s * 2.98, 1.2, 1.3, 0.1, 1.3, '#f8fafc', 0.02); m.box(x, s * 3.0, 1.31, 1.08, 0.09, 1.08, 'G#ffd98a')
        m.box(x, s * 3.03, 1.31, 0.06, 0.08, 1.08, '#f8fafc'); m.box(x, s * 3.03, 1.82, 1.08, 0.08, 0.06, '#f8fafc'); m.box(x, s * 3.05, 1.1, 1.45, 0.22, 0.1, '#f8fafc', 0.02)
        for d in (-1, 1):
            m.box(x + d * 0.84, s * 2.99, 1.2, 0.34, 0.07, 1.3, '#3f6b57', 0.015)
    m.box(0, 3.78, 0, 3.2, 1.6, 0.24, '#8b6b4a', 0.03); m.box(0, 4.5, 0, 1.3, 0.0 + 0.2, 0.12, '#7a5c3e', 0.02)     # porch
    for s in (-1, 1):
        m.box(s * 1.45, 4.42, 0.2, 0.14, 0.14, 2.45, '#f8fafc', 0.02); m.box(s * 1.45, 3.75, 0.85, 0.08, 1.3, 0.08, '#f8fafc')
        for k in range(4):
            m.box(s * 1.45, 3.3 + k * 0.32, 0.24, 0.05, 0.05, 0.62, '#f8fafc')
    m.box(0, 3.75, 2.62, 3.4, 1.65, 0.12, '#86332f', 0.03, rx=-0.09)


@model('built', 'barn', max_tris=2200, exact=True)      # 11 x 9 m
def _(m):
    m.sharp = True
    m.box(0, 0, 0, 9.9, 7.9, 0.4, '#7d7468', 0.03)
    m.box(0, 0, 0.35, 9.7, 7.7, 4.25, '#8f211a', 0.02)
    for k in range(21):                                # boards with battens
        for s in (-1, 1):
            m.box(-4.8 + k * 0.48, s * 3.87, 0.4, 0.1, 0.06, 4.2, '#a92c22')
    for k in range(17):
        for s in (-1, 1):
            m.box(s * 4.87, -3.8 + k * 0.475, 0.4, 0.06, 0.1, 4.2, '#a92c22')
    prof = [(-5.0, 4.5), (-4.1, 6.25), (0, 7.75), (4.1, 6.25), (5.0, 4.5)]
    m.prism(prof, 7.7, '#9b261d')
    segs = [((-5.45, 4.35), (-4.35, 6.42)), ((-4.35, 6.42), (0, 7.93)), ((0, 7.93), (4.35, 6.42)), ((4.35, 6.42), (5.45, 4.35))]
    for (x0, z0), (x1, z1) in segs:                    # standing-seam metal roof
        l, a = math.hypot(x1 - x0, z1 - z0), -math.atan2(z1 - z0, x1 - x0)
        with m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, ry=a):
            m.box(0, 0, -0.1, l + 0.04, 8.8, 0.1, 'M#4b5563')
            for k in range(12):
                m.box(0, -4.3 + k * 0.782, -0.02, l, 0.06, 0.06, 'M#5b6675')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 4.84, sy * 3.84, 0.35, 0.26, 0.26, 4.3, '#f5f0e6', 0.02)
    for s in (-1, 1):                                  # double doors with crosses, hay loft hatch
        m.box(0, s * 3.94, 0.1, 3.7, 0.1, 3.6, '#f5f0e6', 0.03)
        for d in (-1, 1):
            m.box(d * 0.86, s * 3.99, 0.18, 1.62, 0.1, 3.36, '#7f1d1d', 0.02)
            for z in (0.18, 1.76, 3.36):
                m.box(d * 0.86, s * 4.03, z, 1.62, 0.1, 0.18, '#f5f0e6')
            for q, z in ((1, 0.98), (-1, 2.58)):
                with m.at(d * 0.86, s * 4.02, z, ry=d * q * 0.8):
                    m.box(0, 0, -1.06, 0.15, 0.08, 2.12, '#f5f0e6')
            m.box(d * 0.2, s * 4.08, 1.5, 0.06, 0.08, 0.5, 'M#8b909c')
        m.box(0, s * 3.9, 4.9, 1.5, 0.12, 1.5, '#f5f0e6', 0.03); m.box(0, s * 3.94, 5.02, 1.24, 0.12, 1.24, '#3b1512', 0.02)
        m.box(0, s * 4.05, 6.75, 0.16, 0.7, 0.16, '#5b3a22')
