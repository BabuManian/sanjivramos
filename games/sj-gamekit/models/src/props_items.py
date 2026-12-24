"""Pick-ups, tools, weapons, characters and creatures. Pick-ups are centred on their own middle (they spin and bob)."""
from lib import model, TAU
import math


def star_pts(r1, r2, n=5, z=0):
    return [(math.cos(math.pi / 2 + k * TAU / (2 * n)) * (r1 if k % 2 == 0 else r2), z + math.sin(math.pi / 2 + k * TAU / (2 * n)) * (r1 if k % 2 == 0 else r2)) for k in range(2 * n)]


@model('items', 'coin', ground=False)                  # 0.5 across, faces Y
def _(m):
    m.cyl(0, 0, 0, 0.26, 0.09, 'T', 16, axis='y', bevel=0.025)
    m.torus(0, 0, 0, 0.215, 0.022, 'T', 16, 4, axis='y')
    m.prism(star_pts(0.14, 0.06), 0.125, 'GT')


@model('items', 'gem', angle=10, ground=False)
def _(m):
    m.lathe([(0.001, -0.3), (0.26, 0.06), (0.17, 0.2), (0.001, 0.2)], 'T', 8)
    m.lathe([(0.11, 0.2), (0.001, 0.215)], 'GT', 8)


@model('items', 'star', angle=20, ground=False)
def _(m):
    m.prism(star_pts(0.34, 0.15), 0.14, 'T', bevel=0.03)
    m.prism(star_pts(0.2, 0.09), 0.17, 'GT')


@model('items', 'heart', angle=25, ground=False)
def _(m):
    p = [(0, -0.3), (0.28, 0.0), (0.3, 0.15), (0.2, 0.26), (0.08, 0.24), (0, 0.14), (-0.08, 0.24), (-0.2, 0.26), (-0.3, 0.15), (-0.28, 0.0)]
    m.prism(p, 0.18, 'T', bevel=0.04)


@model('items', 'power', ground=False)                 # an orb in a ring
def _(m):
    m.ball(0, 0, 0, 0.2, 'GT', 2)
    m.torus(0, 0, 0, 0.34, 0.035, 'T', 14, 5)
    m.torus(0, 0, 0, 0.34, 0.035, 'T', 14, 5, axis='x')


@model('items', 'gift', ground=False)                  # 0.5 box, ribbon = second tint
def _(m):
    m.box(0, 0, -0.25, 0.48, 0.48, 0.38, 'T', 0.02)
    m.box(0, 0, 0.11, 0.54, 0.54, 0.12, 'T', 0.02)
    m.box(0, 0, -0.255, 0.1, 0.5, 0.39, 'U'); m.box(0, 0, -0.255, 0.5, 0.1, 0.39, 'U')
    m.box(0, 0, 0.105, 0.1, 0.56, 0.13, 'U'); m.box(0, 0, 0.105, 0.56, 0.1, 0.13, 'U')
    for s in (-1, 1):
        with m.at(s * 0.09, 0, 0.29, ry=s * 0.6):
            m.torus(0, 0, 0, 0.075, 0.026, 'U', 8, 4, axis='y')
    m.ball(0, 0, 0.25, 0.045, 'U', 0)


@model('items', 'flag')                                # 2.6 m checkpoint flag, cloth to -X
def _(m):
    m.lathe([(0.2, 0), (0.2, 0.06), (0.07, 0.12)], '#64748b', 9)
    m.cyl(0, 0, 0.1, 0.045, 2.5, '#e5e7eb', 7)
    m.ball(0, 0, 2.66, 0.09, 'G#ffe08a', 1)
    sec = []
    for k in range(6):
        x = -0.04 - k * 0.19
        y = math.sin(k * 1.25) * 0.06
        sec.append((x, y, 0.36 - k * 0.012))
    for (x0, y0, h0), (x1, y1, h1) in zip(sec, sec[1:]):
        m.loft([(-0.014, [(x0, 2.12 - h0), (x1, 2.12 - h1), (x1, 2.12 + h1), (x0, 2.12 + h0)]), (0.014, [(x0, 2.12 - h0), (x1, 2.12 - h1), (x1, 2.12 + h1), (x0, 2.12 + h0)])], 'T')


@model('items', 'trophy')
def _(m):
    m.box(0, 0, 0, 0.6, 0.6, 0.2, '#1f2937', 0.03)
    m.lathe([(0.2, 0.2), (0.07, 0.32), (0.07, 0.5), (0.3, 0.72), (0.36, 1.1), (0.3, 1.1), (0.24, 0.8), (0.001, 0.72)], 'T', 12)
    for s in (-1, 1):
        m.torus(s * 0.38, 0, 0.9, 0.14, 0.03, 'T', 10, 4, axis='y')
    m.prism(star_pts(0.13, 0.055, z=0.92), 0.05, 'G#fff3c4', y=0.34)


@model('items', 'balloon', ground=False)               # 0.6 x 0.75
def _(m):
    m.lathe([(0.001, -0.38), (0.1, -0.33), (0.25, -0.12), (0.31, 0.1), (0.24, 0.3), (0.001, 0.38)], 'T', 10)
    m.cone(0, 0, -0.45, 0.06, 0.09, 'T', 6)


@model('items', 'itembox', angle=10, ground=False)     # 1 m mystery box
def _(m):
    m.box(0, 0, -0.5, 1, 1, 1, 'T', 0.1)
    for r in range(4):
        with m.at(rz=r * TAU / 4):
            m.torus(0, 0.5, 0.14, 0.17, 0.05, 'G#fff7d6', 8, 4, axis='y', arc=4.0)
            m.box(0, 0.5, -0.16, 0.1, 0.1, 0.16, 'G#fff7d6')
            m.box(0, 0.5, -0.34, 0.11, 0.1, 0.11, 'G#fff7d6')


@model('items', 'ball_orb', ground=False)
def _(m):
    m.ball(0, 0, 0, 0.5, 'T', 2)
    m.torus(0, 0, 0, 0.5, 0.05, 'GT', 14, 4)


@model('items', 'slime')
def _(m):
    m.lathe([(0.62, 0), (0.55, 0.1), (0.3, 0.17), (0.001, 0.2)], 'T', 11)
    for a, r in [(0.4, 0.5), (2.2, 0.55), (4.1, 0.48)]:
        m.ball(math.cos(a) * r, math.sin(a) * r, 0.05, 0.2, 'T', 1, sz=0.6, flat=True)
    m.ball(0.15, 0.1, 0.2, 0.07, 'GT', 1)


@model('items', 'bomb', ground=False)
def _(m):
    m.ball(0, 0, 0, 0.42, '#1b1d26', 2)
    m.cyl(0, 0, 0.36, 0.13, 0.12, '#4b5563', 8)
    with m.at(0, 0, 0.46, ry=0.4):
        m.cyl(0, 0, 0, 0.025, 0.2, '#e7d3a1', 5)
        m.ball(0, 0, 0.23, 0.07, 'G#ffb03a', 0)


@model('items', 'rocket', ground=False)                # points to +Y, 1 m long
def _(m):
    m.cyl(0, 0, 0, 0.17, 0.62, 'T', 10, axis='y')
    with m.at(0, 0.31, 0, rx=-math.pi / 2):
        m.lathe([(0.17, 0), (0.12, 0.17), (0.001, 0.32)], '#f8fafc', 10)
        m.lathe([(0.12, -0.72), (0.15, -0.62), (0.1, -0.6)], '#374151', 10)
    for k in range(3):
        with m.at(ry=k * TAU / 3):
            m.box(0.24, -0.25, -0.02, 0.24, 0.24, 0.04, '#f8fafc', 0.01)


@model('items', 'key', ground=False)                   # 0.6 m, upright, tinted
def _(m):
    m.torus(0, 0, 0.18, 0.12, 0.035, 'T', 12, 5, axis='y')
    m.box(0, 0, -0.32, 0.06, 0.06, 0.4, 'T', 0.015)
    m.box(0.09, 0, -0.32, 0.13, 0.05, 0.06, 'T'); m.box(0.075, 0, -0.2, 0.1, 0.05, 0.05, 'T')


@model('items', 'battery', ground=False)
def _(m):
    m.cyl(0, 0, -0.15, 0.085, 0.27, '#1f2937', 9)
    m.cyl(0, 0, 0.03, 0.09, 0.1, 'T', 9)
    m.cyl(0, 0, 0.12, 0.035, 0.04, '#e5e7eb', 7)
    m.box(0, 0.085, -0.1, 0.05, 0.02, 0.09, 'G#ffe08a')


@model('items', 'medkit', ground=False)
def _(m):
    m.box(0, 0, -0.14, 0.44, 0.2, 0.28, '#f8fafc', 0.03)
    for s in (-1, 1):
        m.box(0, s * 0.1, -0.03, 0.2, 0.02, 0.06, 'G#ff4d4d'); m.box(0, s * 0.1, -0.1, 0.06, 0.02, 0.2, 'G#ff4d4d')
    m.torus(0, 0, 0.14, 0.07, 0.016, '#9ca3af', 8, 4, axis='y')


@model('items', 'fuel_can', ground=False)
def _(m):
    m.box(0, 0, -0.24, 0.4, 0.2, 0.42, 'T', 0.04)
    m.box(-0.02, 0, 0.2, 0.22, 0.05, 0.04, 'T'); m.box(-0.11, 0, 0.16, 0.04, 0.05, 0.06, 'T'); m.box(0.07, 0, 0.16, 0.04, 0.05, 0.06, 'T')
    with m.at(0.15, 0, 0.16, ry=0.5):
        m.cyl(0, 0, 0, 0.035, 0.13, '#facc15', 7)
    for s in (-1, 1):
        with m.at(0, s * 0.1, -0.03, ry=0.8):
            m.box(0, 0, -0.17, 0.03, 0.015, 0.34, '#7f1d1d')


@model('items', 'flashlight', ground=False)            # points to +Y
def _(m):
    m.cyl(0, -0.05, 0, 0.05, 0.3, '#374151', 9, axis='y')
    m.cyl(0, 0.14, 0, 0.055, 0.1, '#1f2937', 9, 0.085, axis='y')
    m.cyl(0, 0.193, 0, 0.074, 0.01, 'G#fff6d8', 9, axis='y')
    m.box(0, -0.02, 0.045, 0.03, 0.06, 0.02, '#ef4444')


@model('items', 'planks', ground=False)
def _(m):
    for k, (y, z, r) in enumerate([(-0.1, -0.08, 0.05), (0.1, -0.08, -0.04), (0, 0.0, 0.12)]):
        m.box(0, y, z, 1.2, 0.17, 0.06, '#a8793f' if k % 2 else '#946833', 0.01, rz=r)


@model('items', 'fuse', ground=False)
def _(m):
    m.cyl(0, 0, -0.09, 0.055, 0.18, '#e8e2d0', 9)
    for z in (-0.15, 0.08):
        m.cyl(0, 0, z, 0.065, 0.07, '#c98a35', 9)
    m.cyl(0, 0, -0.05, 0.058, 0.1, 'GT', 9)


@model('items', 'bat', ground=False)                   # baseball bat along +Y, grip at the origin
def _(m):
    with m.at(rx=-math.pi / 2):
        m.lathe([(0.045, -0.06), (0.045, -0.02), (0.028, 0), (0.03, 0.35), (0.075, 0.95), (0.08, 1.25), (0.001, 1.34)], 'T', 9)
        m.lathe([(0.032, 0.02), (0.034, 0.3)], '#1f2937', 9)


@model('items', 'page', ground=False)                  # lies flat
def _(m):
    m.box(0, 0, 0, 0.3, 0.42, 0.012, '#ece4cc')
    for k in range(5):
        m.box(-0.01 * (k % 2), 0.13 - k * 0.065, 0.012, 0.22 - (k % 3) * 0.03, 0.018, 0.004, '#4b3a2a')


@model('items', 'lantern', max_tris=400)               # 0.45 m camp lantern
def _(m):
    m.cyl(0, 0, 0, 0.14, 0.07, '#3f3f46', 9, 0.12)
    m.cyl(0, 0, 0.07, 0.085, 0.19, 'GT', 8)
    for k in range(4):
        a = k * TAU / 4
        m.box(math.cos(a) * 0.11, math.sin(a) * 0.11, 0.06, 0.018, 0.018, 0.22, '#3f3f46')
    m.lathe([(0.14, 0.27), (0.1, 0.33), (0.04, 0.37), (0.001, 0.38)], '#3f3f46', 9)
    m.torus(0, 0, 0.4, 0.07, 0.012, '#71717a', 8, 4, axis='y')


@model('items', 'mine')
def _(m):
    m.lathe([(0.28, 0), (0.28, 0.06), (0.2, 0.11), (0.001, 0.12)], '#30343f', 12)
    m.cyl(0, 0, 0.1, 0.07, 0.05, 'GT', 8)
    for k in range(4):
        a = k * TAU / 4
        m.box(math.cos(a) * 0.19, math.sin(a) * 0.19, 0.09, 0.05, 0.05, 0.04, 'T')


@model('items', 'glider', max_tris=500, ground=False)  # 3.6 m wide kart glider, second tint trims
def _(m):
    n = 6
    sec = []
    for k in range(n + 1):
        t = -1 + 2 * k / n
        sec.append((t * 1.8, 0.42 * (1 - t * t), 0.72 - abs(t) * 0.35, -abs(t) * 0.45))
    for k in range(n):
        x0, z0, d0, o0 = sec[k]; x1, z1, d1, o1 = sec[k + 1]
        c = 'T' if k % 2 == 0 else 'U'
        m.loft([(-0.72, [(x0, z0 - 0.02), (x1, z1 - 0.02), (x1, z1 + 0.02), (x0, z0 + 0.02)]), (0.72 - abs(x0 + x1) * 0.12, [(x0, z0 - 0.02), (x1, z1 - 0.02), (x1, z1 + 0.02), (x0, z0 + 0.02)])], c)
    for s in (-1, 1):
        with m.at(s * 0.5, 0, -1.15, ry=s * 0.42):
            m.cyl(0, 0, 0, 0.025, 1.5, '#cbd5e1', 5)
    m.cyl(0, 0.35, 0.36, 0.025, 2.6, '#cbd5e1', 5, axis='x')


# --- weapons point to +Y, grip at the origin, tinted
def weapon(name, length):
    def deco(fn):
        @model('items', name, ground=False, max_tris=620)
        def _(m):
            fn(m, length)
        return fn
    return deco


def grip(m, y=0, h=0.15):
    with m.at(0, y, -0.02, rx=0.3):
        m.box(0, 0, -h, 0.045, 0.065, h, '#2a2320', 0.012)


@weapon('w_pistol', 0.3)
def _(m, L):
    m.box(0, 0.09, 0.0, 0.05, 0.3, 0.065, 'T', 0.012)
    m.box(0, 0.09, -0.045, 0.044, 0.26, 0.05, '#2d3038', 0.008)
    m.cyl(0, 0.255, 0.034, 0.014, 0.05, '#14151a', 7, axis='y')
    grip(m, -0.02, 0.14)
    m.torus(0, 0.08, -0.065, 0.032, 0.007, '#2d3038', 8, 4, axis='x')
    m.box(0, 0.22, 0.065, 0.01, 0.02, 0.014, 'G#a7f3d0')


@weapon('w_smg', 0.45)
def _(m, L):
    m.box(0, 0.13, -0.03, 0.065, 0.36, 0.1, 'T', 0.015)
    m.cyl(0, 0.38, 0.025, 0.02, 0.16, '#1b1d24', 8, axis='y')
    m.box(0, 0.2, -0.24, 0.036, 0.06, 0.22, '#24262d', 0.008)
    grip(m, 0, 0.15)
    m.box(0, -0.16, 0.0, 0.03, 0.24, 0.03, '#30333c'); m.box(0, -0.27, -0.08, 0.03, 0.03, 0.12, '#30333c', 0.008)
    m.box(0, 0.12, 0.07, 0.03, 0.14, 0.03, '#1b1d24', 0.008)


@weapon('w_rifle', 0.75)
def _(m, L):
    m.box(0, 0.12, -0.035, 0.06, 0.36, 0.1, 'T', 0.015)
    m.box(0, 0.42, -0.025, 0.055, 0.28, 0.07, '#2f333d', 0.015)
    for k in range(4):
        m.box(0, 0.33 + k * 0.055, 0.045, 0.03, 0.025, 0.012, 'T')
    m.cyl(0, 0.68, 0.015, 0.016, 0.28, '#16181e', 7, axis='y')
    m.cyl(0, 0.8, 0.015, 0.026, 0.07, '#16181e', 7, axis='y')
    with m.at(0, 0.2, -0.03, rx=0.25):
        m.box(0, 0, -0.19, 0.036, 0.07, 0.19, '#24262d', 0.008)
    grip(m, 0, 0.15)
    m.loft([(-0.36, [(-0.025, -0.11), (0.025, -0.11), (0.025, 0.05), (-0.025, 0.05)]), (-0.1, [(-0.025, -0.02), (0.025, -0.02), (0.025, 0.045), (-0.025, 0.045)])], '#2f333d')
    m.box(0, 0.14, 0.065, 0.03, 0.16, 0.035, '#16181e', 0.008); m.cyl(0, 0.22, 0.09, 0.012, 0.004, 'G#ff6b6b', 6, axis='y')


@weapon('w_shotgun', 0.8)
def _(m, L):
    m.box(0, 0.1, -0.03, 0.06, 0.28, 0.09, 'T', 0.018)
    for z in (0.03, -0.012):
        m.cyl(0, 0.5, z, 0.021, 0.58, '#1b1d24', 8, axis='y')
    m.box(0, 0.42, -0.045, 0.062, 0.2, 0.06, '#7a4f2b', 0.018)
    grip(m, 0, 0.13)
    m.loft([(-0.38, [(-0.026, -0.13), (0.026, -0.13), (0.026, 0.02), (-0.026, 0.02)]), (-0.04, [(-0.026, -0.03), (0.026, -0.03), (0.026, 0.045), (-0.026, 0.045)])], '#7a4f2b')


@weapon('w_sniper', 1.1)
def _(m, L):
    m.box(0, 0.12, -0.03, 0.055, 0.42, 0.085, 'T', 0.015)
    m.cyl(0, 0.68, 0.02, 0.016, 0.74, '#16181e', 8, axis='y'); m.cyl(0, 1.07, 0.02, 0.028, 0.1, '#16181e', 8, axis='y')
    m.cyl(0, 0.14, 0.115, 0.03, 0.26, '#16181e', 9, axis='y'); m.cyl(0, 0.29, 0.115, 0.03, 0.08, '#16181e', 9, 0.042, axis='y')
    m.cyl(0, 0.335, 0.115, 0.034, 0.006, 'G#8be3ff', 9, axis='y')
    for y in (0.08, 0.2):
        m.box(0, y, 0.05, 0.03, 0.03, 0.05, '#2f333d')
    m.box(0, 0.2, -0.14, 0.034, 0.08, 0.12, '#24262d', 0.008)
    grip(m, 0, 0.14)
    m.loft([(-0.4, [(-0.025, -0.13), (0.025, -0.13), (0.025, 0.05), (-0.025, 0.05)]), (-0.08, [(-0.025, -0.03), (0.025, -0.03), (0.025, 0.045), (-0.025, 0.045)])], 'T')
    for s in (-1, 1):
        with m.at(s * 0.02, 0.62, 0, ry=s * 2.6):
            m.cyl(0, 0, 0, 0.008, 0.22, '#30333c', 5)


@weapon('w_lmg', 0.95)
def _(m, L):
    m.box(0, 0.14, -0.05, 0.085, 0.46, 0.13, 'T', 0.02)
    m.cyl(0, 0.62, 0.02, 0.034, 0.5, '#24262d', 9, axis='y'); m.cyl(0, 0.92, 0.02, 0.022, 0.14, '#16181e', 8, axis='y')
    m.cyl(-0.09, 0.2, -0.1, 0.09, 0.09, '#3b4a2f', 11, axis='x')
    m.box(0, 0.2, 0.08, 0.02, 0.2, 0.05, '#30333c', 0.008)
    grip(m, 0, 0.15)
    m.box(0, -0.2, -0.07, 0.05, 0.26, 0.11, '#30333c', 0.02)


@weapon('w_launcher', 1.0)
def _(m, L):
    m.cyl(0, 0.25, 0.03, 0.075, 0.95, 'T', 11, axis='y'); m.cyl(0, 0.76, 0.03, 0.075, 0.12, '#24262d', 11, 0.1, axis='y')
    m.cyl(0, -0.26, 0.03, 0.1, 0.12, '#24262d', 11, 0.075, axis='y'); m.cyl(0, 0.825, 0.03, 0.07, 0.01, 'G#ff9a3c', 11, axis='y')
    grip(m, 0.05, 0.17); grip(m, 0.4, 0.15)
    m.box(-0.08, 0.2, 0.08, 0.04, 0.12, 0.07, '#24262d', 0.01)


@weapon('w_blade', 0.9)                                # 0.9 m sword
def _(m, L):
    m.cyl(0, -0.02, 0, 0.02, 0.2, '#3a2a1e', 8, axis='y'); m.ball(0, -0.13, 0, 0.032, '#c79a3a', 1)
    m.box(0, 0.09, -0.08, 0.035, 0.035, 0.16, '#c79a3a', 0.012)
    m.loft([(0.1, [(-0.009, 0), (0, -0.034), (0.009, 0), (0, 0.034)]), (0.75, [(-0.007, 0), (0, -0.026), (0.007, 0), (0, 0.026)]), (0.92, [(-0.001, 0), (0, -0.002), (0.001, 0), (0, 0.002)])], 'T')


@weapon('w_grenade', 0.2)
def _(m, L):
    m.lathe([(0.02, -0.075), (0.056, -0.045), (0.06, 0.02), (0.04, 0.06), (0.001, 0.065)], 'T', 9)
    m.cyl(0, 0, 0.055, 0.022, 0.045, '#4b5563', 7); m.box(0.03, 0, 0.0, 0.012, 0.03, 0.1, '#9ca3af', ry=0.25)
    m.torus(-0.045, 0, 0.09, 0.022, 0.005, '#d4d4d8', 8, 4, axis='y')


# --- character parts: unit size, scaled by the game (front +Y stays flat so faces sit on it)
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


# --- creatures
@model('items', 'tung', max_tris=700)                  # the log: 3 m, face at +Y; arms, bat and mouth are moved by the game
def _(m):
    m.lathe([(0.44, 0.52), (0.5, 0.62), (0.49, 1.6), (0.52, 2.2), (0.48, 2.86), (0.44, 2.92)], '#9e6633', 12)
    m.cyl(0, 0, 2.9, 0.43, 0.03, '#c89a58', 12); m.torus(0, 0, 2.93, 0.27, 0.018, '#9b6d38', 12, 4); m.torus(0, 0, 2.93, 0.12, 0.018, '#9b6d38', 10, 4)
    for k, (a, z, h) in enumerate([(0.2, 0.8, 0.9), (1.0, 1.5, 0.8), (2.6, 0.9, 1.2), (3.6, 1.6, 0.9), (4.4, 0.8, 0.8), (5.3, 1.7, 0.9)]):
        m.box(math.cos(a) * 0.495, math.sin(a) * 0.495, z, 0.03, 0.05, h, '#7a4b22', rz=a)
    with m.at(0.46, 0.12, 2.5, ry=1.0):
        m.cyl(0, 0, 0, 0.07, 0.3, '#7a4b22', 6, 0.05)
    m.ball(0.75, 0.13, 2.66, 0.1, '#4d8f3a', 1, sz=0.5)
    for s in (-1, 1):
        m.ball(s * 0.2, 0.42, 2.27, 0.16, 'G#fdfcf4', 2, sy=0.55); m.ball(s * 0.19, 0.5, 2.25, 0.065, '#0b0b0b', 1, sy=0.6)
        m.box(s * 0.21, 0.5, 2.44, 0.34, 0.08, 0.08, '#2b180a', 0.02, ry=-s * 0.35)
        m.cyl(s * 0.22, 0, 0.05, 0.08, 0.55, '#66401d', 7, 0.095); m.box(s * 0.22, 0.09, 0, 0.2, 0.36, 0.11, '#5a3718', 0.04)
    m.ball(0, 0.52, 2.02, 0.08, '#b57a40', 1)


@model('items', 'crawler', max_tris=700)               # outpost monster body (legs are moved by the game)
def _(m):
    m.ball(0, -0.1, 0.68, 0.34, 'T', 2, sx=0.95, sy=1.9, sz=0.62, rough=0.05)
    for k in range(5):
        m.cone(0, 0.35 - k * 0.24, 0.82 - abs(k - 1.5) * 0.02, 0.06, 0.2, '#5b5666', 5)
    m.ball(0, 0.72, 0.76, 0.24, 'T', 2, sy=1.25, sz=0.85)
    m.prism([(-0.17, 0.62), (0.17, 0.62), (0.11, 0.7), (-0.11, 0.7)], 0.14, '#3a0b0f', y=0.96)
    for k in range(5):
        m.cone(-0.12 + k * 0.06, 1.0, 0.6, 0.018, 0.09, '#efe9d8', 4)
    for x, z in [(-0.12, 0.85), (0.12, 0.85), (-0.05, 0.92), (0.05, 0.92)]:
        m.ball(x, 0.95, z, 0.03, 'G#ff5a4d', 0)


@model('items', 'ghost_dress', angle=60, max_tris=500) # manor lady: gown, hair and hood; head, arms by the game
def _(m):
    m.lathe([(0.5, 0.02), (0.44, 0.25), (0.33, 0.8), (0.22, 1.45), (0.2, 1.7), (0.26, 2.1), (0.13, 2.26), (0.001, 2.28)], 'T', 12)
    for k in range(9):
        a = k * TAU / 9
        with m.at(math.cos(a) * 0.43, math.sin(a) * 0.43, 0.32, rz=a, ry=math.pi):
            m.cone(0, 0, 0, 0.12, 0.34, 'T', 4)
    m.torus(0, 0, 1.55, 0.2, 0.03, '#6d5f86', 10, 4)


@model('items', 'pale_man', angle=50, max_tris=700)    # hollow: 3 m thin torso and head
def _(m):
    m.lathe([(0.12, 1.35), (0.18, 1.5), (0.14, 1.8), (0.21, 2.3), (0.24, 2.52), (0.08, 2.64), (0.07, 2.72)], 'T', 10)
    for k in range(4):
        m.torus(0, 0.02, 1.95 + k * 0.13, 0.17 + k * 0.014, 0.014, '#8d877c', 10, 4)
    m.lathe([(0.05, 2.66), (0.11, 2.74), (0.155, 2.92), (0.14, 3.06), (0.001, 3.12)], 'T', 10)
    for s in (-1, 1):
        m.ball(s * 0.065, 0.12, 2.93, 0.045, '#0a0808', 1); m.ball(s * 0.065, 0.158, 2.93, 0.017, 'G#ff3b2f', 0)
        m.ball(s * 0.27, 0, 2.5, 0.07, 'T', 1)
    m.box(0, 0.125, 2.75, 0.13, 0.03, 0.05, '#0a0808', 0.01)


@model('items', 'shade', angle=60, max_tris=500)       # lantern night creature: a hooded shape
def _(m):
    m.lathe([(0.42, 0.12), (0.36, 0.5), (0.3, 1.2), (0.36, 1.5), (0.24, 1.72), (0.3, 1.9), (0.24, 2.15), (0.001, 2.35)], 'T', 10)
    for k in range(8):
        a = k * TAU / 8
        with m.at(math.cos(a) * 0.33, math.sin(a) * 0.33, 0.35, rz=a, ry=math.pi):
            m.cone(0, 0, 0, 0.14, 0.42 + (k % 2) * 0.14, 'T', 4)


@model('items', 'dog', max_tris=600)                   # 0.8 m, nose to +Y; legs by the game
def _(m):
    m.box(0, 0.02, 0.32, 0.34, 0.8, 0.3, '#c08a4a', 0.09); m.box(0, 0.05, 0.3, 0.24, 0.6, 0.06, '#ead2ab', 0.03)
    m.box(0, 0.42, 0.56, 0.3, 0.32, 0.29, '#c08a4a', 0.08); m.box(0, 0.62, 0.57, 0.17, 0.2, 0.14, '#ead2ab', 0.05)
    m.box(0, 0.72, 0.67, 0.08, 0.05, 0.06, '#1c1410', 0.02); m.box(0, 0.24, 0.53, 0.32, 0.07, 0.1, '#dc2626', 0.02)
    for s in (-1, 1):
        m.box(s * 0.16, 0.36, 0.64, 0.05, 0.14, 0.2, '#8a5a2b', 0.02, ry=s * -0.15); m.ball(s * 0.08, 0.59, 0.76, 0.027, '#111111', 0)


@model('items', 'beast', max_tris=600)                 # wolf / bear / deer body, 1 m long, nose to +Y, tint = fur, second tint = belly
def _(m):
    m.box(0, 0, 0.42, 0.4, 0.95, 0.4, 'T', 0.12); m.box(0, 0.3, 0.44, 0.46, 0.38, 0.44, 'T', 0.13); m.box(0, 0.04, 0.4, 0.28, 0.66, 0.07, 'U', 0.03)
    m.box(0, 0.58, 0.62, 0.32, 0.32, 0.31, 'T', 0.08); m.box(0, 0.78, 0.63, 0.17, 0.24, 0.16, 'U', 0.05); m.box(0, 0.9, 0.73, 0.08, 0.04, 0.06, '#111111', 0.015)
    for s in (-1, 1):
        with m.at(s * 0.11, 0.52, 0.9, ry=s * 0.15):
            m.cone(0, 0, 0, 0.07, 0.17, 'T', 4)


@model('items', 'grin_mask', ground=False)             # storm: smiling mask, faces +Y, 0.42 wide
def _(m):
    m.ball(0, 0, 0, 0.23, '#f4ecd8', 2, sy=0.42)
    for s in (-1, 1):
        m.ball(s * 0.085, 0.075, 0.06, 0.04, '#111827', 1, sy=0.5)
    for k in range(5):
        a = math.pi + math.pi * (k + 0.5) / 5
        m.box(math.cos(a) * 0.12, 0.082, -0.02 + math.sin(a) * 0.09, 0.055, 0.025, 0.025, '#111827', rz=0)
