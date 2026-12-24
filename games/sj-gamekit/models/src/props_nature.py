"""Trees, rocks, plants and seasonal props."""
from lib import model, TAU
import math

BARK, BARK2 = '#5b3a22', '#6b4a2b'


def canopy(m, layers, cols, seg=8):
    for i, (z, r, h) in enumerate(layers):
        m.cone(0, 0, z, r, h, cols[i % len(cols)], seg, turn=i * 0.45)


# --- trees are 5 m tall, trunk centred on the origin
@model('nature', 'pine')
def _(m):
    m.cyl(0, 0, -0.4, 0.26, 1.7, BARK, 6, 0.18)
    canopy(m, [(0.9, 1.55, 1.7), (1.9, 1.25, 1.6), (2.85, 0.92, 1.4), (3.75, 0.58, 1.25)], ['#1f5135', '#256b43', '#2f7d50', '#3b8f5e'], 9)


@model('nature', 'pine_snow')
def _(m):
    m.cyl(0, 0, -0.4, 0.26, 1.7, BARK, 6, 0.18)
    for i, (z, r, h) in enumerate([(0.9, 1.55, 1.7), (1.9, 1.25, 1.6), (2.85, 0.92, 1.4), (3.75, 0.58, 1.25)]):
        m.cone(0, 0, z, r, h, ['#1f5135', '#256b43', '#2f7d50', '#3b8f5e'][i], 9, turn=i * 0.45)
        m.cone(0, 0, z + h * 0.42, r * 0.63, h * 0.62, '#f4f8ff', 9, turn=i * 0.45)


@model('nature', 'oak')
def _(m):
    m.cyl(0, 0, -0.4, 0.32, 2.4, BARK2, 7, 0.2)
    with m.at(0.1, 0, 1.6, ry=0.75):
        m.cyl(0, 0, 0, 0.12, 1.1, BARK2, 5, 0.07)
    with m.at(-0.1, 0.05, 1.5, ry=-0.8, rz=0.6):
        m.cyl(0, 0, 0, 0.12, 1.1, BARK2, 5, 0.07)
    for x, y, z, r, c in [(0, 0, 3.6, 1.35, '#3f8f3a'), (1.0, 0.2, 2.9, 0.92, '#357a32'), (-0.95, 0.35, 3.0, 0.95, '#2f7030'), (0.1, -0.95, 3.0, 0.85, '#3a8436'), (0.05, 0.1, 4.5, 0.72, '#4ea347')]:
        m.ball(x, y, z, r, c, 1, sz=0.86, rough=0.1)


@model('nature', 'oak_tint')          # leaves take the game's colour
def _(m):
    m.cyl(0, 0, -0.4, 0.32, 2.4, BARK2, 7, 0.2)
    for x, y, z, r, c in [(0, 0, 3.6, 1.35, 'T'), (1.0, 0.2, 2.9, 0.92, 'T'), (-0.95, 0.35, 3.0, 0.95, 'T'), (0.1, -0.95, 3.0, 0.85, 'T'), (0.05, 0.1, 4.5, 0.72, 'T')]:
        m.ball(x, y, z, r, c, 1, sz=0.86, rough=0.1)


@model('nature', 'jungle')
def _(m):
    m.cyl(0, 0, -0.4, 0.3, 3.9, '#5a3f22', 7, 0.18)
    for k in range(3):
        with m.at(rz=k * TAU / 3):
            m.prism([(0.1, 0), (0.7, 0), (0.12, 1.1)], 0.14, '#4d351c')
    for z, r, c in [(3.2, 1.75, '#14532d'), (3.75, 1.45, '#1a6b35'), (4.3, 0.95, '#26843f')]:
        m.ball(0, 0, z, r, c, 1, sz=0.42, rough=0.09)
    for k in range(4):
        a = k * TAU / 4 + 0.4
        m.cyl(math.cos(a) * 1.2, math.sin(a) * 1.2, 1.9, 0.035, 1.3, '#3f7d2c', 4)


@model('nature', 'palm')
def _(m):
    x = 0
    for k in range(6):
        with m.at(x, 0, k * 0.68, ry=0.03 + k * 0.035):
            m.cyl(0, 0, 0, 0.2 - k * 0.013, 0.74, '#8a6236' if k % 2 else '#7a5530', 7, 0.165 - k * 0.013)
        x += 0.02 + k * 0.025
    for k in range(8):
        a = k * TAU / 8
        with m.at(x, 0, 4.15, rz=a):
            m.loft([(-0.07, [(0, 0), (0.75, 0.3), (1.5, 0.08), (2.0, -0.45), (1.5, 0.02), (0.75, 0.22)]), (0.0, [(0, 0.06), (0.75, 0.4), (1.5, 0.17), (2.05, -0.42), (1.5, 0.1), (0.75, 0.33)]), (0.26, [(0, 0), (0.7, 0.2), (1.4, 0.0), (1.8, -0.5), (1.4, -0.05), (0.7, 0.14)])], '#2f9e44' if k % 2 else '#268039')
    for k in range(3):
        a = k * TAU / 3
        m.ball(x + math.cos(a) * 0.2, math.sin(a) * 0.2, 4.0, 0.13, '#6b3f1d', 1)


@model('nature', 'dead_tree')
def _(m):
    m.cyl(0, 0, -0.4, 0.26, 3.0, '#33271f', 6, 0.14)
    for z, a, t, l in [(1.5, 0.3, 0.9, 1.5), (2.0, 2.4, 0.8, 1.3), (2.4, 4.3, 0.6, 1.4), (2.5, 1.2, 0.35, 1.5)]:
        with m.at(0, 0, z, rz=a, ry=t):
            m.cyl(0, 0, 0, 0.1, l, '#3b2e24', 5, 0.03)
            with m.at(0, 0, l * 0.55, ry=-0.8):
                m.cyl(0, 0, 0, 0.05, 0.7, '#3b2e24', 4, 0.015)


@model('nature', 'pumpkin')
def _(m):
    for k in range(6):
        a = k * TAU / 6
        m.ball(math.cos(a) * 0.3, math.sin(a) * 0.3, 0.42, 0.42, '#ea7317' if k % 2 else '#d9620e', 1, sz=1.0)
    m.cyl(0, 0, 0.78, 0.07, 0.24, '#4d7c0f', 5, 0.04)
    for x in (-0.24, 0.24):
        m.prism([(x - 0.12, 0.45), (x + 0.12, 0.45), (x, 0.65)], 0.12, 'G#ffd34d', y=0.68)
    m.prism([(-0.3, 0.3), (-0.1, 0.22), (0.1, 0.22), (0.3, 0.3), (0.1, 0.34), (-0.1, 0.34)], 0.12, 'G#ffd34d', y=0.68)


@model('nature', 'cactus')
def _(m):
    g = '#2f8f4a'
    m.cyl(0, 0, -0.2, 0.3, 2.7, g, 8, 0.27, bevel=0.1)
    for s, z, h in [(1, 1.1, 0.9), (-1, 0.8, 1.15)]:
        m.cyl(s * 0.45, 0, z, 0.15, 0.6, g, 7, axis='x')
        m.cyl(s * 0.72, 0, z - 0.13, 0.16, h, '#38a457', 7, 0.13, bevel=0.06)
    m.ball(0, 0, 2.55, 0.13, '#f472b6', 1)


def rock(name, a, b, pack='nature', sz=0.8, extra=None):
    @model(pack, name, angle=20)
    def _(m):
        m.ball(0, 0, 0.45, 0.95, a, 1, sx=1.05, sy=0.92, sz=sz, rough=0.2, flat=True)
        m.ball(0.55, 0.42, 0.2, 0.5, b, 1, sz=0.8, rough=0.2, flat=True)
        m.ball(-0.6, 0.35, 0.15, 0.36, b, 1, sz=0.8, rough=0.2, flat=True)
        if extra:
            extra(m)


rock('rock', '#7c818c', '#8f949e')
rock('rock_moss', '#6f7480', '#5c7a48')
rock('rock_red', '#b06a40', '#9a5732')
rock('rock_snow', '#8b93a3', '#eef4ff', extra=lambda m: m.ball(0, 0, 0.92, 0.6, '#f4f8ff', 1, sz=0.42, rough=0.1))


@model('nature', 'mesa', angle=20)
def _(m):
    z = 0
    for r, h, c in [(1.05, 0.7, '#a8552f'), (0.95, 0.4, '#c76f3f'), (0.88, 0.75, '#b3603a'), (0.8, 0.35, '#d28350')]:
        m.cyl(0, 0, z, r, h, c, 9, r * 0.93, turn=z); z += h


@model('nature', 'lava_rock', angle=20)
def _(m):
    m.cone(0, 0, 0, 1.0, 1.9, '#2a2422', 7)
    m.cone(0.5, 0.35, 0, 0.6, 1.1, '#352c28', 6)
    m.cone(-0.5, 0.3, 0, 0.5, 0.8, '#231e1c', 6)
    for a, h in [(0.4, 0.9), (2.3, 0.7), (4.4, 1.0)]:
        with m.at(math.cos(a) * 0.5, math.sin(a) * 0.5, 0.25, rz=a, ry=-0.5):
            m.box(0, 0, 0, 0.12, 0.1, h, 'G#ff7a1a', taper=0.2)


@model('nature', 'ice', angle=15)
def _(m):
    for x, y, r, h, t, c in [(0, 0, 0.5, 2.2, 0.05, '#bfe6ff'), (0.55, 0.1, 0.32, 1.4, 0.3, '#a5dcfb'), (-0.5, 0.2, 0.34, 1.6, -0.25, '#d6f0ff'), (0.05, -0.45, 0.26, 1.0, 0.1, '#93d0f5')]:
        with m.at(x, y, -0.1, ry=t):
            m.cyl(0, 0, 0, r, h * 0.7, c, 6, r * 0.85)
            m.cone(0, 0, h * 0.7, r * 0.85, h * 0.35, '#eaf8ff', 6)


@model('nature', 'crystal', angle=15)          # tinted, glows
def _(m):
    for x, y, r, h, t in [(0, 0, 0.3, 1.5, 0.05), (0.38, 0.1, 0.2, 0.95, 0.4), (-0.34, 0.12, 0.2, 1.05, -0.35), (0.05, -0.32, 0.17, 0.7, 0.1)]:
        with m.at(x, y, -0.05, ry=t):
            m.cyl(0, 0, 0, r, h * 0.7, 'T', 6, r * 0.8)
            m.cone(0, 0, h * 0.7, r * 0.8, h * 0.35, 'GT', 6)


@model('nature', 'bush')
def _(m):
    for x, y, z, r, c in [(0, 0, 0.45, 0.62, '#2f6b33'), (0.45, 0.15, 0.32, 0.42, '#3b7a3a'), (-0.42, 0.2, 0.34, 0.44, '#357236'), (0.05, -0.4, 0.3, 0.4, '#448a42')]:
        m.ball(x, y, z, r, c, 1, sz=0.86, rough=0.12, flat=True)


@model('nature', 'fern', angle=60)
def _(m):
    for k in range(7):
        with m.at(0, 0, 0, rz=k * TAU / 7):
            m.loft([(-0.09, [(0.02, 0), (0.25, 0.33), (0.55, 0.28), (0.25, 0.29)]), (0.09, [(0.02, 0), (0.25, 0.35), (0.6, 0.24), (0.25, 0.31)])], '#3b8a3a' if k % 2 else '#2f7030')


@model('nature', 'grass', angle=60)
def _(m):
    for k in range(6):
        a = k * 2.4
        with m.at(math.cos(a) * 0.11, math.sin(a) * 0.11, 0, rz=a, ry=0.12 + (k % 3) * 0.1):
            m.box(0, 0, 0, 0.05, 0.015, 0.3 + (k % 3) * 0.08, '#5b9133' if k % 2 else '#4d7c2f', taper=0.1)


@model('nature', 'flower', angle=50)
def _(m):
    for k in range(3):
        a = k * 2.1
        x, y = math.cos(a) * 0.2, math.sin(a) * 0.2
        m.box(x, y, 0, 0.025, 0.025, 0.28, '#3f7d2c')
        for p in range(5):
            b = p * TAU / 5
            m.ball(x + math.cos(b) * 0.055, y + math.sin(b) * 0.055, 0.31, 0.04, 'T', 0, sz=0.5)
        m.ball(x, y, 0.33, 0.03, '#facc15', 0)


@model('nature', 'mushroom')
def _(m):
    for x, y, s in [(0, 0, 1), (0.16, 0.08, 0.65), (-0.13, 0.1, 0.5)]:
        with m.at(x, y, 0, s=s):
            m.lathe([(0.04, 0), (0.035, 0.1), (0.045, 0.17)], '#efe9df', 6)
            m.lathe([(0.15, 0.15), (0.14, 0.2), (0.08, 0.27), (0.001, 0.29)], 'T', 8)


@model('nature', 'stump')
def _(m):
    m.cyl(0, 0, -0.15, 0.38, 0.5, BARK, 9, 0.3, bevel=0.02)
    m.cyl(0, 0, 0.35, 0.26, 0.015, '#c8a06a', 9)
    m.torus(0, 0, 0.366, 0.14, 0.012, '#a07845', 9, 4)
    for k in range(4):
        a = k * TAU / 4 + 0.3
        with m.at(math.cos(a) * 0.3, math.sin(a) * 0.3, -0.05, rz=a, ry=1.1):
            m.cyl(0, 0, 0, 0.1, 0.35, BARK, 5, 0.03)


@model('nature', 'log')               # lies along X, 3.2 m long
def _(m):
    m.cyl(0, 0, 0.2, 0.24, 3.2, '#5a3d27', 9, axis='x', bevel=0.02)
    for s in (-1, 1):
        m.cyl(s * 1.605, 0, 0.2, 0.2, 0.01, '#c8a06a', 9, axis='x')
    with m.at(0.5, 0, 0.35, ry=0.4):
        m.cyl(0, 0, 0, 0.07, 0.35, BARK, 5, 0.05)
    m.ball(-0.6, 0.05, 0.38, 0.22, '#4d7c3a', 1, sx=1.8, sz=0.35)


@model('nature', 'cloud', angle=80)
def _(m):
    for x, y, z, r in [(0, 0, 0.75, 0.85), (0.95, 0.1, 0.6, 0.62), (-0.95, 0.05, 0.62, 0.66), (0.4, -0.45, 0.5, 0.55), (-0.35, 0.45, 0.5, 0.55), (1.6, 0, 0.4, 0.36), (-1.55, 0, 0.4, 0.38)]:
        m.ball(x, y, z, r, '#fbfdff', 1, sz=0.75)


@model('nature', 'lollipop')          # 5 m, flat disc facing Y
def _(m):
    m.cyl(0, 0, 0, 0.12, 3.4, '#fff7fb', 7)
    m.cyl(0, 0, 4.1, 1.05, 0.34, 'T', 14, axis='y', bevel=0.1)
    m.torus(0, 0, 4.1, 0.72, 0.09, '#ffffff', 14, 4, axis='y')
    m.torus(0, 0, 4.1, 0.34, 0.08, '#ffffff', 10, 4, axis='y')
    m.box(0, 0, 3.0, 0.62, 0.14, 0.18, 'T', 0.05)


@model('nature', 'candy_cane')
def _(m):
    for k in range(7):
        m.cyl(0, 0, k * 0.4, 0.16, 0.4, '#e11d48' if k % 2 else '#fff5f7', 8)
    n = 6
    for k in range(n):
        a0 = math.pi - math.pi * k / n
        with m.at(0.5 + math.cos(a0) * 0.5, 0, 2.8 + math.sin(a0) * 0.5, ry=math.pi / 2 - a0 + math.pi / 2 / n + math.pi / 2):
            m.cyl(0, 0, -0.02, 0.16, 0.31, '#fff5f7' if k % 2 else '#e11d48', 8)


@model('nature', 'cupcake')
def _(m):
    m.lathe([(0.55, 0), (0.78, 0.75), (0.7, 0.76)], '#d97757', 12)
    m.lathe([(0.86, 0.72), (0.88, 0.9), (0.7, 1.05), (0.72, 1.15), (0.5, 1.32), (0.5, 1.4), (0.2, 1.65), (0.001, 1.75)], 'T', 12)
    m.ball(0, 0, 1.8, 0.16, '#dc2626', 1)
    for k in range(9):
        a = k * 2.4
        m.box(math.cos(a) * 0.62, math.sin(a) * 0.62, 1.08 + (k % 2) * 0.05, 0.05, 0.14, 0.05, ['#38bdf8', '#facc15', '#a3e635'][k % 3], rz=a)


@model('nature', 'snowman')           # 2 m, looks along +Y
def _(m):
    m.ball(0, 0, 0.38, 0.46, '#f8fbff', 2, sz=0.9, flat=True)
    m.ball(0, 0, 0.98, 0.34, '#f8fbff', 2, sz=0.95)
    m.ball(0, 0, 1.43, 0.24, '#f8fbff', 2)
    m.torus(0, 0, 1.24, 0.22, 0.06, '#dc2626', 10, 5)
    m.box(0.14, 0.26, 0.9, 0.11, 0.05, 0.34, '#dc2626', 0.02, rx=0.1)
    with m.at(0, 0.2, 1.43, rx=-math.pi / 2):
        m.cone(0, 0, 0, 0.05, 0.28, '#f97316', 6)
    for x in (-0.09, 0.09):
        m.ball(x, 0.21, 1.5, 0.03, '#111827', 0)
    for z in (0.86, 1.02):
        m.ball(0, 0.34, z, 0.032, '#111827', 0)
    m.cyl(0, 0, 1.61, 0.27, 0.04, '#111827', 12)
    m.cyl(0, 0, 1.64, 0.17, 0.28, '#111827', 12, 0.18)
    m.cyl(0, 0, 1.65, 0.178, 0.06, 'T', 12)
    for s in (-1, 1):
        with m.at(s * 0.28, 0, 1.05, ry=s * 1.0):
            m.cyl(0, 0, 0, 0.022, 0.55, BARK, 4, 0.012)


@model('nature', 'festive_tree', max_tris=1100)         # 2.6 m: lights glow, star in the main tint
def _(m):
    m.cyl(0, 0, 0, 0.1, 0.4, '#78350f', 6)
    for i, (z, r, h) in enumerate([(0.3, 0.8, 0.95), (0.85, 0.62, 0.85), (1.35, 0.43, 0.75)]):
        m.cone(0, 0, z, r, h, ['#14692f', '#1a7a38', '#219145'][i], 10, turn=i * 0.3)
        for k in range(6):
            a = k * TAU / 6 + i * 0.5
            m.ball(math.cos(a) * r * 0.86, math.sin(a) * r * 0.86, z + h * 0.13, 0.06, ['G#ffd34d', 'G#ff5d5d', 'G#6fd6ff'][(k + i) % 3], 0)
    pts = []
    for k in range(10):
        a = math.pi / 2 + k * TAU / 10
        r = 0.2 if k % 2 == 0 else 0.085
        pts.append((math.cos(a) * r, 2.2 + math.sin(a) * r))
    m.prism(pts, 0.08, 'G#ffe08a')


@model('nature', 'asteroid', angle=15, ground=False)
def _(m):
    m.ball(0, 0, 0, 1.0, 'T', 2, sx=1.1, sz=0.85, rough=0.13)
    for a, b in [(0.4, 0.3), (2.6, 0.5), (4.4, -0.3)]:
        with m.at(math.cos(a) * math.cos(b) * 0.98, math.sin(a) * math.cos(b) * 0.92, math.sin(b) * 0.8, rz=a, ry=math.pi / 2 - b):
            m.torus(0, 0, 0, 0.24, 0.07, '#8f8a9c', 8, 4)


@model('nature', 'planet', angle=60, ground=False)
def _(m):
    m.ball(0, 0, 0, 1.0, 'T', 2)
    with m.at(rx=0.4, ry=0.25):
        m.lathe([(1.35, -0.02), (1.95, -0.01), (1.95, 0.01), (1.35, 0.02)], '#e8d9b0', 20)


@model('nature', 'crater', angle=30)
def _(m):
    m.lathe([(1.35, 0), (1.05, 0.28), (0.85, 0.26), (0.6, 0.05), (0.001, 0.02)], '#9a9ca4', 12)


@model('nature', 'spike', angle=20)          # a trap: 1 x 1 m, 1 m tall
def _(m):
    m.box(0, 0, 0, 1, 1, 0.12, '#3f3f46', 0.03)
    for x in (-0.25, 0.25):
        for y in (-0.25, 0.25):
            m.cone(x, y, 0.1, 0.2, 0.9, 'T', 6)


@model('nature', 'island', angle=25, ground=False)     # floating island, 2 m across, top at Z = 0, grass in the main tint
def _(m):
    m.lathe([(0.001, -1.5), (0.3, -1.05), (0.62, -0.6), (0.92, -0.2), (1.0, -0.08)], '#7a6450', 9)
    m.lathe([(1.0, -0.12), (1.06, -0.05), (0.98, 0.0), (0.001, 0.03)], 'T', 9)
    m.cone(0.3, 0.2, -1.2, 0.2, 0.5, '#66533f', 5)
