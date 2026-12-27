"""Runway Rush (pack 'runway'): the base body, make-up, hair styles and the small accessories (hats, glasses, necklaces, earrings, gloves).
See sj-runway/SPEC-3D.md. Frames: head items around the centre of the head (like p_head), chest items on the floor (like p_shirt*),
limbs at their joints (RIGHT side only, the left is the mirror 'name~'). Nose to +Y.
Body: T = skin, U = nail polish (glossy; when the game passes no second colour U = T). Hair: T = hair, U = the tips (ombré)."""
from lib import TAU
from mathutils import Vector as V, noise
from props_people import (wrap_part, along, sgn, SK, face, on, mark, oval, star, heart, clump, cap, sweep, curtain, fringe, tail, braid,
                          curls, tight, sk, hairline, MID, RR, trunk, BODY, hoop)
from props_wear import dome, flat, wall, brim, fur, puff, feather, gem, facing, ribbon, bow, GOLD, STEEL, chest, lay
import math

cos, sin, pi, sqrt = math.cos, math.sin, math.pi, math.sqrt
mix = lambda a, b, k: a + (b - a) * k
sat = lambda v: max(0.0, min(1.0, v))
part = wrap_part('runway')


# ====================================================================== body, T = skin, U = nails
def body_rows(R, n):
    """key rows (z, half width, depth in front, depth behind, y, exponent) smoothed into n + 1 rows, from the bottom up (faces outwards)"""
    R = R if R[0][0] < R[-1][0] else R[::-1]
    return [along(R, j / n) for j in range(n + 1)]

def shell(rows, x0=0.0):
    """surface through rows (z, w, df, db, y, e): a rounded box section that is fuller in front or behind"""
    n = len(rows) - 1
    def f(u, v):
        z, w, df, db, y, e = rows[round(v * n)]
        a = TAU * u
        c, s = cos(a), sin(a)
        return V((x0 + sgn(c, e) * w, y + sgn(s, e) * (df if s > 0 else db), z))
    return f

def ball_rows(zc, yc, r, a0, a1, k, top, e=1.0, sq=1.0):
    """rows of a round joint end (a sphere round (0, yc, zc)), from the angle a0 to a1 (0 = the widest ring)"""
    out = []
    for i in range(k + 1):
        a = mix(a0, a1, i / k)
        w = max(r * cos(a), .0015)
        out.append((zc + (1 if top else -1) * r * sin(a) * sq, w, w, w, yc, e))
    return out if top else out

THIGH = [(.064, .010, .010, .010, .004, 1), (.056, .036, .036, .038, .004, 1), (.040, .058, .058, .062, .004, 1), (.016, .074, .074, .079, .004, 1),
         (-.030, .084, .084, .088, .004, 1), (-.100, .083, .083, .087, .005, 1), (-.180, .077, .077, .080, .007, 1), (-.260, .070, .069, .070, .009, 1),
         (-.330, .063, .064, .062, .012, 1)] + ball_rows(-.385, .012, .0600, 0, 1.45, 4, False)
SHIN = ball_rows(0, .012, .0600, 1.45, 0, 4, True) + [(-.040, .058, .056, .061, .008, 1), (-.095, .057, .051, .068, -.004, 1), (-.150, .052, .048, .061, -.002, 1),
         (-.210, .044, .043, .047, .001, 1), (-.265, .035, .036, .037, .005, 1), (-.315, .031, .033, .033, .007, 1), (-.345, .027, .029, .029, .008, 1)]
ARM = [(.034, .008, .008, .008, 0, 1), (.029, .027, .027, .027, 0, 1), (.017, .043, .044, .044, 0, 1), (.000, .053, .054, .054, 0, 1), (-.030, .056, .056, .056, -.001, 1),
       (-.080, .053, .052, .054, -.003, 1), (-.140, .049, .048, .051, -.006, 1), (-.200, .046, .045, .048, -.009, 1), (-.255, .043, .043, .043, -.012, 1)] + ball_rows(-.290, -.012, .0420, 0, 1.45, 4, False)
FORE = ball_rows(0, -.012, .0420, 1.45, 0, 4, True) + [(-.040, .045, .043, .047, -.010, 1), (-.095, .043, .040, .044, -.006, 1), (-.150, .038, .036, .039, -.001, 1),
        (-.205, .032, .032, .033, .004, 1), (-.245, .028, .029, .029, .008, 1), (-.270, .027, .028, .028, .010, 1)]

def joint_grid(m, R, nu, nv, mat=SK):
    m.grid(shell(body_rows(R, nv)), nu, nv, mat, cap=(True, True))

@part('r_body_thigh', 900, 60)                           # hip joint at the origin, knee at -.385
def _(m):
    joint_grid(m, THIGH, 18, 24)

def toes():
    """(x, y, z, radius, length) of the toes of the right foot, big toe on the inner side (-x)"""
    return [(-.020, .150, -.401, .0118, .040), (-.002, .146, -.404, .0092, .034), (.012, .140, -.405, .0086, .030), (.024, .131, -.406, .0080, .026), (.034, .119, -.407, .0074, .022)]

def foot(q):
    """the bare right foot under the shin: sole at -.415, toes to +y"""
    F = [(-.060, .022, -.415, -.360), (-.035, .030, -.415, -.335), (.000, .032, -.415, -.335), (.040, .034, -.415, -.356), (.080, .038, -.415, -.374), (.110, .040, -.414, -.386), (.130, .038, -.413, -.393)]
    def f(u, v):
        y, w, z0, z1 = along(F, v)
        a = TAU * u
        c, s = cos(a), sin(a)
        x = sgn(c, .7) * w + .003 * (1 - v)
        x -= .008 * v * v                                 # the foot turns in a little towards the big toe
        z = (z0 + z1) / 2 + sgn(s, .55) * (z1 - z0) / 2
        return V((x, y, max(z, -.4135)))
    q.grid(f, 16, 12, SK, cap=(True, True))
    q.ball(0, -.035, -.386, .030, SK, 2, 1.0, 1.05, 1.0)            # heel
    q.ball(-.012, .110, -.398, .024, SK, 2, 1.45, 1.0, .72)         # ball of the foot
    for x, y, z, r, l in toes():
        q.tube([(x, y - l * .5, z + .001), (x, y, z + .002), (x - .002, y + l * .5, z - .001)], [r * 1.05, r, r * .9], SK, 8, 2)

@part('r_body_shin', 900, 60)                            # knee at the origin, sole at -.415
def _(m):
    m.fuse(lambda q: [q.grid(shell(body_rows(SHIN, 24)), 16, 24, SK, cap=(True, True)), q.ball(0, .008, -.345, .029, SK, 2, 1.0, 1.1, 1.3), foot(q)], SK, .0052, 4, 800)
    t = m.surface()
    for x, y, z, r, l in toes():                         # toe nails, U = polish, thrown from above onto the toes
        m.decal(t, (0, 0, 0), (1, 0, 0), (0, 1, 0), oval(x - .002, y + l * .5 - r * 1.05, r * .60, r * .66, 8), 'US', .0007, .005)

@part('r_body_arm', 900, 60)                             # shoulder at the origin, elbow at -.29
def _(m):
    joint_grid(m, ARM, 16, 25)

FINGERS = [(.0358, .0094, .054), (.0175, .0101, .061), (-.0005, .0096, .057), (-.0180, .0084, .046)]      # (y, radius, length) index … little finger
def finger(m, y, r, l, z0=-.318, spread=0.0):
    P = [V((.003, y, z0)), V((.004, y + spread * .3, z0 - l * .45)), V((-.003, y + spread * .7, z0 - l * .80)), V((-.011, y + spread, z0 - l))]
    m.tube(P, [r * 1.02, r * .98, r * .88, r * .52], SK, 7, 2)
    return P[3] - (P[3] - P[2]).normalized() * .0075

def nails(m, tips):
    """polish on the back of the finger tips (+x), thrown sideways onto them; tips: [(point, radius)]"""
    t = m.surface()
    for p, r in tips:
        m.decal(t, (0, 0, 0), (0, 1, 0), (0, 0, 1), oval(p.y, p.z, r * .62, r * .85, 8), 'US', .0007, .0035)

@part('r_body_fore', 1200, 60)                           # elbow at the origin, an open relaxed hand (palm to the body, thumb in front)
def _(m):
    def arm(q):
        q.grid(shell(body_rows(FORE, 22)), 14, 22, SK, cap=(True, True))
        q.tube([(0, .010, -.255), (0, .010, -.282)], [.026, .028], SK, 10, 1)
        q.ball(.001, .010, -.300, .040, SK, 2, .50, .92, 1.0)
        q.ball(-.006, .036, -.290, .020, SK, 2, .8, 1.0, 1.2)           # the pad of the thumb
    m.fuse(arm, SK, .0062, 4, 560)
    tips = [(finger(m, y, r, l, spread=(.004, .001, -.002, -.005)[k]), r) for k, (y, r, l) in enumerate(FINGERS)]
    P = [V((-.004, .030, -.276)), V((-.011, .052, -.296)), V((-.017, .060, -.318)), V((-.022, .058, -.338))]
    m.tube(P, [.0128, .0118, .0104, .0060], SK, 7, 2)
    nails(m, tips + [(P[3] - (P[3] - P[2]).normalized() * .0068, .0110)])

HIPS = [(.700, .030, .030, .034, -.002, .9), (.712, .072, .056, .060, -.002, .85), (.732, .132, .094, .096, -.004, .82), (.756, .184, .108, .111, -.006, .82),
        (.784, .196, .112, .113, -.006, .82), (.820, .188, .108, .107, -.004, .84), (.856, .174, .102, .102, -.002, .86), (.892, .162, .099, .100, 0, .88)]
@part('r_body_hips', 900, 60)                            # on the floor, under the waist
def _(m):
    def pelvis(q):
        q.grid(shell(body_rows(HIPS, 14)), 28, 14, SK, cap=(True, True))
        for s in (-1, 1):
            q.ball(s * .068, -.058, .770, .070, SK, 2, 1.0, .70, .95)   # seat
    m.fuse(pelvis, SK, .0085, 5, 880)

CHEST = [(.820, .162, .100, .100, 0, .86), (.880, .160, .099, .099, 0, .86), (.960, .152, .100, .099, .002, .86), (1.030, .162, .106, .103, .004, .86),
         (1.100, .182, .117, .110, .004, .85), (1.180, .198, .122, .112, .002, .84), (1.260, .208, .118, .110, -.002, .84), (1.320, .212, .109, .104, -.007, .83),
         (1.360, .212, .097, .096, -.011, .82), (1.390, .200, .084, .086, -.014, .80), (1.412, .172, .074, .076, -.016, .82), (1.432, .122, .064, .066, -.018, .88),
         (1.452, .072, .056, .058, -.019, .96), (1.480, .055, .051, .053, -.019, 1), (1.540, .052, .049, .051, -.016, 1), (1.600, .050, .048, .049, -.014, 1)]
@part('r_body_chest', 2400, 60)                          # on the floor: from the waist up to the neck, the head (p_head) sits on top
def _(m):
    def torso(q):
        q.grid(shell(body_rows(CHEST, 34)), 32, 34, SK, cap=(True, True))
        for s in (-1, 1):
            q.ball(s * .064, .080, 1.200, .056, SK, 2, 1.0, .80, .86)   # bust
            q.tube([(s * .030, .048, 1.418), (s * .090, .040, 1.414), (s * .150, .022, 1.398)], [.012, .011, .010], SK, 8, 2)      # collar bones
            q.ball(s * .080, -.062, 1.300, .060, SK, 2, 1.0, .55, 1.1)  # shoulder blades
            q.ball(s * .200, -.006, 1.352, .046, SK, 2, 1.0, 1.05, 1.0)  # shoulders
    m.fuse(torso, SK, .0090, 5, 2350)
