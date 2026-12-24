"""Buildings, track side, yard and station props."""
from lib import model, TAU
import math

WIN = ['G#ffd98a', 'G#8be3ff', 'G#ff8fd8']


def tower(name, w, d, h, body, wins, seed_step, top):
    @model('built', name, max_tris=1500)
    def _(m):
        m.sharp = True                                 # crisp little windows, no bevels on them
        m.box(0, 0, 0, w * 0.98, d * 0.98, h, 'S' + body, 0.02)
        m.box(0, 0, 0, w * 1.04, d * 1.04, h * 0.05, '#1c1f2e', 0.01)
        m.box(0, 0, h - 0.05, w * 1.03, d * 1.03, 0.07, body, 0.01)
        for sx in (-1, 1):                             # corner columns and thin ribs between the windows
            for sy in (-1, 1):
                m.box(sx * w * 0.475, sy * d * 0.475, 0, w * 0.07, d * 0.07, h, body)
            for i in (-0.5, 0.5):
                m.box(i * w * 0.29, sx * d * 0.492, h * 0.05, w * 0.025, 0.03, h * 0.93, body); m.box(sx * w * 0.492, i * d * 0.29, h * 0.05, 0.03, d * 0.025, h * 0.93, body)
        n = 7
        for k in range(n):
            z = h * (0.1 + 0.82 * k / n)
            for i in range(3):
                if (k * 5 + i * 3 + seed_step) % 4 == 0:
                    continue
                x = (i - 1) * w * 0.29
                c = wins[(k + i) % len(wins)]
                for s in (-1, 1):
                    m.box(x, s * d / 2, z, w * 0.18, 0.012, h * 0.055, c)
                    m.box(s * w / 2, (i - 1) * d * 0.29, z, 0.012, d * 0.18, h * 0.055, c)
        top(m, w, d, h)


# unit towers: 1 x 1 footprint, 3 m tall; the games stretch them
def _top_a(m, w, d, h):
    m.box(0, 0, h, w * 0.6, d * 0.6, 0.18, '#2a2f45', 0.02)
    m.cyl(0.12, 0.1, h + 0.18, 0.02, 0.5, '#94a3b8', 5)
    m.ball(0.12, 0.1, h + 0.7, 0.035, 'G#ff5d5d', 0)


def _top_b(m, w, d, h):
    m.box(-0.2, 0.15, h, 0.3, 0.3, 0.14, '#30364f', 0.02)
    m.cyl(0.2, -0.15, h, 0.15, 0.24, '#5b4a3a', 8)
    m.cone(0.2, -0.15, h + 0.24, 0.17, 0.12, '#3f3a36', 8)


def _top_c(m, w, d, h):
    m.box(0, 0, h, w * 0.75, d * 0.75, 0.3, '#262b42', 0.03)
    m.box(0, 0, h + 0.3, w * 0.45, d * 0.45, 0.3, '#262b42', 0.03)
    m.cone(0, 0, h + 0.6, 0.08, 0.6, 'G#ffe08a', 5)


tower('tower_a', 1, 1, 3, '#232a46', WIN[:1], 0, _top_a)
tower('tower_b', 1, 1, 3, '#33254a', WIN[1:], 1, _top_b)
tower('tower_c', 1, 1, 3, '#1c3044', WIN, 2, _top_c)


@model('built', 'house')              # 8 x 7 m farmhouse
def _(m):
    m.box(0, 0, 0, 7, 6, 3.4, '#e7dcc6', 0.04)
    m.prism([(-4.0, 3.3), (4.0, 3.3), (0, 6.0)], 6.8, '#7c2d2d', bevel=0.05)
    m.box(2.0, -1.2, 4.2, 0.8, 0.8, 2.2, '#8a5a44', 0.04)
    m.box(0, 3.02, 0, 1.1, 0.1, 2.2, '#5b3a22', 0.03)
    for x in (-2.2, 2.2):
        m.box(x, 3.0, 1.2, 1.3, 0.08, 1.2, '#f8fafc', 0.02)
        m.box(x, 3.05, 1.3, 1.1, 0.06, 1.0, 'G#ffd98a')
    m.box(0, 3.8, 0, 3, 1.6, 0.25, '#8b6b4a', 0.03)


@model('built', 'barn')               # 11 x 9 m
def _(m):
    m.box(0, 0, 0, 10, 8, 4.6, '#a3271f', 0.05)
    m.prism([(-5.5, 4.4), (-4.4, 6.4), (0, 8.0), (4.4, 6.4), (5.5, 4.4)], 8.8, '#4b5563', bevel=0.06)
    for s in (-1, 1):
        m.box(0, s * 4.02, 0, 3.4, 0.1, 3.4, '#f5f0e6', 0.03)
        m.box(0, s * 4.06, 0.15, 3.0, 0.1, 3.1, '#7f1d1d', 0.03)
        with m.at(0, s * 4.12, 1.7, ry=0.8):
            m.box(0, 0, -2.0, 0.2, 0.08, 4.0, '#f5f0e6')
        with m.at(0, s * 4.12, 1.7, ry=-0.8):
            m.box(0, 0, -2.0, 0.2, 0.08, 4.0, '#f5f0e6')
        m.box(0, s * 4.02, 5.0, 1.2, 0.1, 1.2, '#f5f0e6', 0.03)


@model('built', 'hay')
def _(m):
    m.cyl(0, 0, 0.8, 0.8, 2.4, '#dcb653', 12, axis='x', bevel=0.06)
    for x in (-0.6, 0.6):
        m.torus(x, 0, 0.8, 0.8, 0.03, '#a8842f', 12, 4, axis='x')
    for s in (-1, 1):
        m.torus(s * 1.2, 0, 0.8, 0.45, 0.04, '#c79f3e', 10, 4, axis='x')


@model('built', 'castle_tower')       # 2 x 2 footprint, 4 m
def _(m):
    m.cyl(0, 0, 0, 1.0, 3.3, '#5a5858', 10, 0.88)
    m.cyl(0, 0, 3.2, 1.08, 0.35, '#6b6868', 10)
    for k in range(6):
        a = k * TAU / 6
        m.box(math.cos(a) * 0.92, math.sin(a) * 0.92, 3.5, 0.3, 0.34, 0.4, '#6b6868', 0.03, rz=a)
    for k in range(3):
        a = k * TAU / 3 + 0.4
        m.box(math.cos(a) * 0.93, math.sin(a) * 0.93, 1.6, 0.08, 0.2, 0.55, 'G#ff9a3c', rz=a)
    m.cyl(0, 0, 3.4, 0.03, 1.5, '#3f3f46', 5)
    m.prism([(0.03, 4.9), (0.8, 4.65), (0.03, 4.4)], 0.03, 'T')


@model('built', 'moon_base')          # 8 x 8 m
def _(m):
    m.lathe([(3.6, 0), (3.6, 0.5), (3.2, 1.6), (2.2, 2.6), (0.9, 3.1), (0.001, 3.2)], '#dfe5ee', 14)
    m.torus(0, 0, 0.5, 3.6, 0.14, '#f59e0b', 14, 4)
    m.box(0, 3.5, 0, 1.6, 1.6, 1.9, '#c3ccd9', 0.15)
    m.box(0, 4.32, 0.2, 1.0, 0.06, 1.4, 'G#8be3ff', 0.02)
    for k in range(5):
        a = k * TAU / 5 + 0.5
        m.ball(math.cos(a) * 2.75, math.sin(a) * 2.75, 2.0, 0.3, 'G#8be3ff', 1)
    m.cyl(0, 0, 3.1, 0.07, 3.0, '#94a3b8', 6)
    with m.at(0, 0, 5.6, rx=-0.9):
        m.lathe([(0.1, 0), (0.7, 0.28), (0.9, 0.5), (0.8, 0.5), (0.1, 0.12)], '#eef2f7', 10)
    m.ball(0, 0, 6.15, 0.12, 'G#ff5d5d', 0)


@model('built', 'lamp')               # 6 m street lamp, arm to +X
def _(m):
    m.cyl(0, 0, 0, 0.2, 0.35, '#2b303c', 8, 0.13)
    m.cyl(0, 0, 0.3, 0.08, 5.4, '#3a4150', 7, 0.06)
    with m.at(0, 0, 5.6, ry=1.15):
        m.cyl(0, 0, 0, 0.055, 1.0, '#3a4150', 6)
    m.box(1.0, 0, 5.92, 0.9, 0.34, 0.14, '#2b303c', 0.04)
    m.box(1.0, 0, 5.88, 0.7, 0.24, 0.05, 'G#ffeebf')


@model('built', 'pole_light')         # 5.7 m work light on a mast (both sides)
def _(m):
    m.cyl(0, 0, 0, 0.12, 5.5, '#475569', 7, 0.09)
    m.box(0, 0, 0, 0.5, 0.5, 0.12, '#334155', 0.03)
    m.box(0, 0, 5.4, 1.1, 0.1, 0.1, '#334155')
    for x in (-0.4, 0.4):
        m.box(x, 0, 5.36, 0.44, 0.3, 0.28, '#1f2937', 0.04)
        m.box(x, 0.16, 5.4, 0.34, 0.02, 0.2, '#e7efff')


def crate(name, a, b, extra=None):
    @model('built', name, max_tris=520)
    def _(m):                          # 1 x 1 x 1
        m.box(0, 0, 0.03, 0.92, 0.92, 0.94, a)
        for s in (-1, 1):
            for t in (-1, 1):
                m.box(s * 0.45, t * 0.45, 0, 0.1, 0.1, 1.0, b, 0.015)
                m.box(0, s * 0.45, 0.45 + t * 0.45, 0.82, 0.1, 0.1, b, 0.015)
                m.box(s * 0.45, 0, 0.45 + t * 0.45, 0.1, 0.82, 0.1, b, 0.015)
        for r in range(4):
            with m.at(rz=r * TAU / 4):
                if extra is None:
                    m.box(0, 0.465, -0.04, 0.09, 0.03, 1.08, b, ry=0.72)
        if extra:
            extra(m)


crate('crate', '#a8743c', '#7a4f26')
crate('crate_tint', 'T', '#3f3a36')


def _ammo(m):
    for r in range(4):
        with m.at(rz=r * TAU / 4):
            m.box(0, 0.465, 0.35, 0.5, 0.02, 0.3, '#e5e7eb')
            m.box(0, 0.475, 0.42, 0.4, 0.02, 0.06, '#dc2626')


crate('crate_supply', '#4d5b3a', '#2f3a26', _ammo)


@model('built', 'container', max_tris=600)       # 6 x 2.4 x 2.5 m, long side along X, tinted
def _(m):
    m.box(0, 0, 0.08, 5.8, 2.2, 2.34, 'T')
    for k in range(13):
        x = -2.7 + k * 0.45
        for s in (-1, 1):
            m.box(x, s * 1.12, 0.2, 0.2, 0.08, 2.1, 'T')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 2.92, sy * 1.12, 0, 0.16, 0.16, 2.5, '#3f3f46')
        for z in (0, 2.36):
            m.box(sx * 2.92, 0, z, 0.16, 2.1, 0.14, '#3f3f46')
            m.box(0, sx * 1.12, z, 5.7, 0.16, 0.14, '#3f3f46')
        for y in (-0.55, 0.55):
            m.cyl(sx * 2.94, y, 0.15, 0.035, 2.2, '#d4d4d8', 5)


@model('built', 'tank')               # 2.2 x 2.2 x 2 m fuel tank
def _(m):
    m.cyl(0, 0, 0, 1.05, 1.65, '#e5e7eb', 14, bevel=0.08)
    m.lathe([(1.0, 1.62), (0.7, 1.8), (0.001, 1.88)], '#cfd6df', 14)
    m.cyl(0, 0, 0.62, 1.07, 0.24, '#dc2626', 14)
    m.cyl(0.4, 0.3, 1.7, 0.12, 0.25, '#475569', 8)
    for y in (-0.16, 0.16):
        m.box(-1.08, y, 0, 0.04, 0.04, 1.8, '#64748b')
    for k in range(5):
        m.box(-1.08, 0, 0.25 + k * 0.33, 0.04, 0.32, 0.04, '#64748b')


@model('built', 'barrel')             # 0.8 across, 1 m tall, tinted
def _(m):
    m.lathe([(0.35, 0), (0.38, 0.05), (0.38, 0.95), (0.35, 1.0), (0.33, 0.96), (0.001, 0.96)], 'T', 12)
    for z in (0.32, 0.66):
        m.torus(0, 0, z, 0.38, 0.022, '#3f3f46', 12, 4)
    m.cyl(0.16, 0, 0.95, 0.06, 0.04, '#d4d4d8', 6)


@model('built', 'wood_barrel')
def _(m):
    m.lathe([(0.33, 0), (0.42, 0.3), (0.44, 0.5), (0.42, 0.7), (0.33, 1.0), (0.3, 0.96), (0.001, 0.96)], '#7a4f2b', 12)
    for z, r in [(0.16, 0.39), (0.84, 0.39), (0.5, 0.445)]:
        m.torus(0, 0, z, r, 0.018, '#4b5563', 12, 4)


@model('built', 'stand', max_tris=1200)          # grandstand 15 x 6 m, seats face -Y ... crowd added by the game
def _(m):
    for r in range(4):
        m.box(0, 0.7 + r * 1.4, 0, 19, 1.4, 0.8 + r * 0.9, '#7c8494' if r % 2 else '#6b7280', 0.03)
        for k in range(12):
            m.box(-8.8 + k * 1.6, 0.55 + r * 1.4, 0.8 + r * 0.9, 1.1, 0.5, 0.12, ['#2563eb', '#dc2626', '#f59e0b'][(k // 4) % 3], 0.02)
            m.box(-8.8 + k * 1.6, 0.85 + r * 1.4, 0.8 + r * 0.9, 1.1, 0.1, 0.5, ['#2563eb', '#dc2626', '#f59e0b'][(k // 4) % 3], 0.02)
    for x in (-9, -3, 3, 9):
        m.cyl(x, 5.7, 0, 0.1, 6.2, '#cbd5e1', 6)
    with m.at(0, 3.2, 6.1, rx=0.1):
        m.box(0, 0, 0, 19.4, 6.4, 0.16, '#e2e8f0', 0.04)


@model('built', 'tyres')              # 1.2 m across, 1.1 m high, tinted band
def _(m):
    for z, c in [(0.18, '#17181c'), (0.54, 'T'), (0.9, '#17181c')]:
        m.torus(0, 0, z, 0.4, 0.19, c, 10, 6)


@model('built', 'cone_marker')
def _(m):
    m.box(0, 0, 0, 0.55, 0.55, 0.06, '#1f2937', 0.02)
    m.lathe([(0.2, 0.05), (0.13, 0.32)], '#f97316', 9)
    m.lathe([(0.13, 0.32), (0.095, 0.46)], '#f8fafc', 9)
    m.lathe([(0.095, 0.46), (0.05, 0.64), (0.001, 0.66)], '#f97316', 9)


@model('built', 'arrow_sign')         # chevron board 3 x 1.2 m on two legs, faces +Y, points to +X
def _(m):
    for x in (-1.0, 1.0):
        m.cyl(x, -0.05, 0, 0.07, 2.3, '#4b5563', 6)
    m.box(0, 0, 1.9, 2.9, 0.12, 1.15, '#111827', 0.05)
    for k in range(3):
        x = -0.85 + k * 0.8
        m.prism([(x - 0.2, 2.05), (x + 0.1, 2.05), (x + 0.42, 2.47), (x + 0.1, 2.9), (x - 0.2, 2.9), (x + 0.1, 2.47)], 0.05, 'G#ffcf33', y=0.07)


@model('built', 'fence')              # 4 m wide, 1.6 m high
def _(m):
    for x in (-1.9, -0.63, 0.63, 1.9):
        m.box(x, 0, 0, 0.13, 0.13, 1.5, '#5b4636', 0.02)
        m.cone(x, 0, 1.5, 0.11, 0.14, '#5b4636', 4, turn=0.785)
    for z in (0.5, 1.05):
        m.box(0, 0.04, z, 4, 0.07, 0.17, '#6b5444', 0.02)


@model('built', 'generator')          # 4 x 2.8 x 2.1 m
def _(m):
    m.box(0, 0, 0, 4, 2.8, 0.22, '#27272a', 0.04)
    m.box(-0.5, 0, 0.2, 2.7, 2.2, 1.5, 'T', 0.12)
    for k in range(6):
        m.box(-1.5 + k * 0.36, 1.12, 0.55, 0.2, 0.06, 0.8, '#1f2023')
        m.box(-1.5 + k * 0.36, -1.12, 0.55, 0.2, 0.06, 0.8, '#1f2023')
    m.cyl(1.35, 0, 1.0, 0.75, 0.9, '#52525b', 12, axis='x', bevel=0.08)
    m.torus(1.82, 0, 1.0, 0.45, 0.07, '#a1a1aa', 12, 4, axis='x')
    m.cyl(-1.3, 0.5, 1.7, 0.14, 0.4, '#3f3f46', 8)
    m.cyl(-1.3, -0.5, 1.7, 0.14, 0.4, '#3f3f46', 8)
    m.box(-0.2, 1.13, 1.2, 0.9, 0.08, 0.4, '#0f172a', 0.02)
    m.box(-0.35, 1.18, 1.3, 0.3, 0.02, 0.18, 'G#67e8f9')
    m.ball(0.1, 1.18, 1.39, 0.05, 'G#ffd34d', 0)


@model('built', 'console')            # control desk 2 x 1 x 1.6 m, faces +Y
def _(m):
    m.loft([(-0.5, [(-1, 0), (1, 0), (1, 1.6), (-1, 1.6)]), (-0.15, [(-1, 0), (1, 0), (1, 1.6), (-1, 1.6)]), (0.0, [(-1, 0), (1, 0), (1, 1.0), (-1, 1.0)]), (0.5, [(-1, 0), (1, 0), (1, 0.8), (-1, 0.8)])], '#334155')
    for x, c in [(-0.62, 'G#67e8f9'), (0.0, 'G#4ade80'), (0.62, 'G#67e8f9')]:
        m.box(x, -0.12, 1.1, 0.52, 0.06, 0.38, c)
    for k in range(8):
        m.box(-0.75 + k * 0.21, 0.28, 0.87, 0.11, 0.11, 0.05, ['#ef4444', '#facc15', '#e2e8f0'][k % 3], rx=-0.38)


@model('built', 'mast', max_tris=800)            # 1.4 x 1.4 x 16 m radio mast
def _(m):
    for dx, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        with m.at(dx * 0.65, dy * 0.65, 0, ry=-dx * 0.03, rx=dy * 0.03):
            m.cyl(0, 0, 0, 0.06, 16, '#94a3b8', 4)
    for k in range(7):
        z = 1.2 + k * 2.15
        r = 0.65 - z * 0.03
        m.box(0, r, z, r * 2, 0.05, 0.05, '#cbd5e1'); m.box(0, -r, z, r * 2, 0.05, 0.05, '#cbd5e1')
        m.box(r, 0, z, 0.05, r * 2, 0.05, '#cbd5e1'); m.box(-r, 0, z, 0.05, r * 2, 0.05, '#cbd5e1')
    m.ball(0, 0, 16.1, 0.2, 'G#ff5d5d', 1)
    with m.at(0.5, 0.3, 11, rx=-1.2):
        m.lathe([(0.1, 0), (0.7, 0.25), (0.8, 0.38), (0.1, 0.1)], '#e2e8f0', 10)


@model('built', 'arch_ny', max_tris=1300)        # New Year arch, 12 m between the legs, 8 m high
def _(m):
    for s in (-1, 1):
        m.box(s * 6, 0, 0, 0.9, 0.9, 0.5, '#0b1430', 0.08)
        m.cyl(s * 6, 0, 0.4, 0.28, 6.4, '#0f1c42', 10)
        for k in range(5):
            m.torus(s * 6, 0, 1.1 + k * 1.2, 0.3, 0.06, 'G#f2cf7a', 10, 4)
        m.ball(s * 6, 0, 7.05, 0.42, 'G#a5f3fc', 1)
    m.box(0, 0, 6.2, 12, 0.4, 0.35, '#0f1c42', 0.05)
    # 2027 in block numbers
    seg = {'2': 'abged', '0': 'abcdef', '7': 'abc'}
    for i, ch in enumerate('2027'):
        x = 2.7 - i * 1.8          # reads left to right from the front (+Y)
        for s_ in seg[ch]:
            w, h, dx, dz = {'a': (1.1, 0.26, 0, 2.0), 'g': (1.1, 0.26, 0, 1.0), 'd': (1.1, 0.26, 0, 0.0), 'b': (0.26, 1.0, 0.42, 1.13), 'c': (0.26, 1.0, 0.42, 0.13), 'f': (0.26, 1.0, -0.42, 1.13), 'e': (0.26, 1.0, -0.42, 0.13)}[s_]
            m.box(x - dx, 0, 6.75 + dz, w, 0.34, h, 'G#f2cf7a', 0.05)


@model('built', 'helicopter', max_tris=900)      # 3 m wide, nose to +Y, rotor is a separate model
def _(m):
    ring = lambda w, a, b: [(-w * 0.55, a), (w * 0.55, a), (w, a + (b - a) * 0.35), (w * 0.9, a + (b - a) * 0.75), (w * 0.45, b), (-w * 0.45, b), (-w * 0.9, a + (b - a) * 0.75), (-w, a + (b - a) * 0.35)]
    m.loft([(3.4, ring(0.5, 0.7, 1.5)), (2.6, ring(1.1, 0.4, 2.0)), (1.6, ring(1.35, 0.35, 2.5)), (-1.2, ring(1.3, 0.4, 2.5)), (-2.4, ring(0.6, 1.2, 2.2))], 'T')
    m.loft([(3.3, ring(0.46, 1.1, 1.6)), (2.55, ring(1.06, 1.15, 2.12)), (1.65, ring(1.2, 1.4, 2.6))], '#8ecbe8')
    m.cyl(0, -5.0, 1.75, 0.28, 5.6, 'T', 8, 0.5, axis='y')
    m.prism([(-0.07, 1.6), (0.07, 1.6), (0.07, 3.1), (-0.07, 3.1)], 0.9, 'T', y=-7.6)
    m.box(0, -7.2, 1.8, 2.0, 0.5, 0.1, '#f8fafc', 0.03)
    m.cyl(0, 0.2, 2.45, 0.16, 0.45, '#334155', 8)
    for s in (-1, 1):
        m.cyl(s * 1.15, 0.3, 0.06, 0.07, 4.4, '#1f2937', 6, axis='y')
        for y in (-0.9, 1.4):
            m.box(s * 1.0, y, 0.06, 0.09, 0.09, 0.5, '#1f2937')
        m.box(s * 1.33, 0.2, 0.7, 0.05, 1.4, 1.3, '#8ecbe8', 0.02)


@model('built', 'rotor', ground=False)
def _(m):
    m.cyl(0, 0, -0.1, 0.24, 0.24, '#1f2937', 8)
    for k in range(4):
        with m.at(rz=k * TAU / 4, rx=0.08):
            m.box(3.35, 0, 0, 6.3, 0.36, 0.05, '#1f2937')
            m.box(6.3, 0, 0, 0.5, 0.37, 0.055, '#facc15')


@model('built', 'snowcat', max_tris=900)         # 8 x 5 x 2.5 m tracked vehicle, nose to +X
def _(m):
    m.box(0, 0, 0.7, 6.6, 3.0, 0.9, 'T', 0.12)
    m.box(1.5, 0, 1.55, 2.6, 2.6, 1.0, 'T', 0.18)
    m.box(1.5, 0, 1.75, 2.66, 2.66, 0.55, '#8ecbe8', 0.1)
    m.box(-1.8, 0, 1.5, 2.8, 2.7, 0.7, '#5b2a12', 0.08)
    for s in (-1, 1):
        m.box(0, s * 1.95, 0, 6.8, 0.9, 1.0, '#1b1c20', 0.32)
        for k in range(4):
            m.cyl(-2.4 + k * 1.6, s * 2.42, 0.5, 0.33, 0.08, '#71717a', 9, axis='y')
    for y in (-0.9, 0.9):
        m.box(3.33, y, 1.0, 0.08, 0.5, 0.3, 'G#fff2c4')
    m.box(3.75, 0, 0.2, 0.2, 3.6, 0.9, '#facc15', 0.05)
