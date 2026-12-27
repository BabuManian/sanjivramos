"""Runway Rush (pack 'runway'): the base body, make-up, hair styles and the small accessories (hats, glasses, necklaces, earrings, gloves).
See sj-runway/SPEC-3D.md. Frames: head items around the centre of the head (like p_head), chest items on the floor (like p_shirt*),
limbs at their joints (RIGHT side only, the left is the mirror 'name~'). Nose to +Y.
Body: T = skin, U = nail polish (glossy; when the game passes no second colour U = T). Hair: T = hair, U = the tips (ombré)."""
from lib import TAU, outward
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
    m.fuse(lambda q: [q.grid(shell(body_rows(SHIN, 24)), 16, 24, SK, cap=(True, True)), q.ball(0, .008, -.345, .029, SK, 2, 1.0, 1.1, 1.3), foot(q), outward(q.bm)], SK, .0052, 4, 800)
    t = m.surface()
    for x, y, z, r, l in toes():                         # toe nails, U = polish, thrown from above onto the toes
        m.decal(t, (0, 0, 0), (1, 0, 0), (0, 1, 0), oval(x - .002, y + l * .5 - r * 1.05, r * .60, r * .66, 8), 'US', .0007, .005)

@part('r_body_arm', 900, 60)                             # shoulder at the origin, elbow at -.29
def _(m):
    joint_grid(m, ARM, 16, 25)

FINGERS = [(.0358, .0094, .054), (.0175, .0101, .061), (-.0005, .0096, .057), (-.0180, .0084, .046)]      # (y, radius, length) index … little finger
SPREAD = (.004, .001, -.002, -.005)
THUMB = [V((-.004, .030, -.276)), V((-.011, .052, -.296)), V((-.017, .060, -.318)), V((-.022, .058, -.338))]
def finger_path(y, l, z0=-.318, spread=0.0):
    return [V((.003, y, z0)), V((.004, y + spread * .3, z0 - l * .45)), V((-.003, y + spread * .7, z0 - l * .80)), V((-.011, y + spread, z0 - l))]

def nails(m, tips):
    """polish on the back of the finger tips (+x), thrown sideways onto them; tips: [(point, radius)]"""
    t = m.surface()
    for p, r in tips:
        m.decal(t, (0, 0, 0), (0, 1, 0), (0, 0, 1), oval(p.y, p.z, r * .62, r * .85, 8), 'US', .0007, .0035)

def hand(m, g=0.0, mat=SK, top=None, reach=1.0, tris=560, fingers=True):
    """forearm and open hand; g = how much bigger (gloves), top = cut the forearm there (None: up to the elbow),
    reach = how much of each finger (fingerless gloves); returns the finger tips [(point, radius)]"""
    R = [(z, w + g, df + g, db + g, y, e) for z, w, df, db, y, e in FORE]
    if top is not None:
        R = [r for r in body_rows(R, 40) if r[0] <= top]
        R = R + [(top + .002, R[-1][1] * .5, R[-1][2] * .5, R[-1][3] * .5, R[-1][4], 1)]
    def arm(q):
        q.grid(shell(R if top is not None else body_rows(R, 22)), 14, len(R) - 1 if top is not None else 22, mat, cap=(True, True))
        q.tube([(0, .010, -.255), (0, .010, -.282)], [.026 + g, .028 + g], mat, 10, 1)
        q.ball(.001, .010, -.300, .040 + g, mat, 2, (.020 + g) / (.040 + g), .92, 1.0)
        q.ball(-.006, .036, -.290, .020 + g, mat, 2, .8, 1.0, 1.2)       # the pad of the thumb
        outward(q.bm)
    m.fuse(arm, mat, .0062, 4, tris)
    tips = []
    if fingers:
        for k, (y, r, l) in enumerate(FINGERS):
            P = finger_path(y, l, spread=SPREAD[k])
            rr = [r * 1.02 + g, r * .98 + g, r * .88 + g, r * .52 + g * .8]
            if reach < 1:
                P = Model_curve(P, reach)
                rr = rr[:len(P)]
            m.tube(P, rr, mat, 7, 2)
            tips.append((P[-1] - (P[-1] - P[-2]).normalized() * .0075, r))
        P = THUMB if reach >= 1 else Model_curve(THUMB, max(reach, .6))
        m.tube(P, [.0128 + g, .0118 + g, .0104 + g, .0060 + g * .8][:len(P)], mat, 7, 2)
        tips.append((P[-1] - (P[-1] - P[-2]).normalized() * .0068, .0110))
    return tips

def Model_curve(P, k):
    """the first part k (0..1) of a finger path, as 3 points"""
    from lib import Model
    C = Model.curve(P, 8)
    n = max(2, int(round((len(C) - 1) * k)))
    return [C[0], C[n // 2], C[n]]

@part('r_body_fore', 1200, 60)                           # elbow at the origin, an open relaxed hand (palm to the body, thumb in front)
def _(m):
    nails(m, hand(m))

HIPS = [(.700, .030, .030, .034, -.002, .9), (.712, .072, .056, .060, -.002, .85), (.732, .132, .094, .096, -.004, .82), (.756, .184, .108, .111, -.006, .82),
        (.784, .196, .112, .113, -.006, .82), (.820, .186, .107, .107, -.004, .84), (.856, .166, .100, .100, -.002, .86), (.896, .148, .092, .093, 0, .88)]
@part('r_body_hips', 900, 60)                            # on the floor, under the waist
def _(m):
    def pelvis(q):
        q.grid(shell(body_rows(HIPS, 14)), 28, 14, SK, cap=(True, True))
        for s in (-1, 1):
            q.ball(s * .066, -.056, .772, .068, SK, 2, 1.0, .70, 1.0)   # seat
        outward(q.bm)
    m.fuse(pelvis, SK, .0085, 5, 880)

CHEST = [(.800, .150, .092, .092, 0, .86), (.870, .161, .099, .099, 0, .86), (.960, .152, .100, .099, .002, .86), (1.030, .162, .106, .103, .004, .86),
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
        outward(q.bm)
    m.fuse(torso, SK, .0090, 5, 2350)


# ====================================================================== make-up: decals 1-2 mm over p_head, T = its colour
EYE = (.084, .018)                                       # middle of the right eye on the face (see eyeball() in props_people)
def both(pts):
    return [pts, [(-x, z) for x, z in pts]]

def arc(cx, cz, rx, rz, a0, a1, n):
    return [(cx + cos(mix(a0, a1, i / n)) * rx, cz + sin(mix(a0, a1, i / n)) * rz) for i in range(n + 1)]

def lay_tube(m, t, pts, r, mat, lift, seg=5):
    m.tube([on(t, x, z, lift)[0] for x, z in pts], r, mat, seg, 2)

@part('r_mk_shadow', 700)                                # eyelids: a crescent over each eye up to the brow
def _(m):
    t = face(m)
    cx, cz = EYE
    out = arc(cx + .002, cz + .004, .068, .076, pi * 1.04, -pi * .06, 12)            # from the inner corner over the lid to the outer corner
    inn = arc(cx, cz, .047, .057, -pi * .04, pi * 1.02, 10)
    for P in both(out + inn):
        mark(m, t, P, 'T~plain', .0016, .012)
    m.light = .16                                        # a lighter glow under the brow
    for P in both(arc(cx + .006, cz + .010, .060, .064, pi * .80, pi * .30, 6) + arc(cx + .006, cz + .010, .052, .056, pi * .30, pi * .80, 6)):
        mark(m, t, P, 'T~plain', .0024, .012)
    m.light = 0

@part('r_mk_blush', 400)                                 # cheeks
def _(m):
    t = face(m)
    for s in (-1, 1):
        mark(m, t, oval(s * .118, -.050, .040, .025, 16, s * .22), 'T~plain', .0014, .02)
        m.light = .10
        mark(m, t, oval(s * .114, -.047, .024, .014, 12, s * .22), 'T~plain', .0022, .02)
        m.light = 0

@part('r_mk_lips', 600)                                  # full lips over the mouth (fits p_mouth0, 2 and 4; the mouth line lies on top)
def _(m):
    t = face(m)
    W, top, mid, low = .057, -.081, -.099, -.124
    upper = [(-W, mid + .004), (-.040, mid + .010), (-.026, top + .002), (-.013, top), (0, top + .005), (.013, top), (.026, top + .002), (.040, mid + .010), (W, mid + .004)]
    lower = [(.044, mid - .008), (.028, low + .004), (.010, low), (-.010, low), (-.028, low + .004), (-.044, mid - .008)]
    mark(m, t, upper + lower, 'T~plain', .0016, .010)
    m.light = -.14                                       # the parting line between the lips
    lay_tube(m, t, [(-W + .004, mid + .003), (-.025, mid - .001), (0, mid + .001), (.025, mid - .001), (W - .004, mid + .003)], .0019, 'T~plain', .0018)
    m.light = .30                                        # shine on the lower lip
    mark(m, t, oval(.004, -.114, .016, .0045, 10, .05), 'T~plain', .0026, 0)
    m.light = 0

@part('r_mk_liner', 400)                                 # winged liner along the upper lid
def _(m):
    t = face(m)
    cx, cz = EYE
    for s in (-1, 1):
        P = [(s * x, z) for x, z in arc(cx, cz, .053, .064, pi * .94, pi * .10, 9)] + [(s * (cx + .066), cz + .012), (s * (cx + .078), cz + .028)]
        m.tube([on(t, x, z, .0022)[0] for x, z in P], [.0018, .0026, .0032, .0036, .0040, .0044, .0048, .0050, .0050, .0046, .0034, .0012], 'S#141012', 5, 1)

@part('r_mk_freckles', 300)
def _(m):
    t = face(m)
    for s in (-1, 1):
        for x, z, r in ((.062, -.040, .0050), (.080, -.034, .0042), (.098, -.030, .0052), (.114, -.044, .0046), (.074, -.056, .0048), (.092, -.052, .0040),
                        (.108, -.064, .0044), (.126, -.030, .0038), (.130, -.054, .0036), (.034, -.026, .0034), (.044, -.040, .0032)):
            mark(m, t, oval(s * x, z, r, r * .9, 6, x * 9), '#8f5434~plain', .0014, 0)

@part('r_mk_stars', 500)                                 # little star gems under the eyes, T = their colour
def _(m):
    t = face(m)
    for s in (-1, 1):
        for x, z, r, a in ((.130, -.028, .017, .2), (.108, -.050, .010, -.3), (.148, -.006, .008, .5)):
            mark(m, t, star(s * x, z, r, .46, 5, s * a), 'TS', .0022, 0)
            m.light = .28; mark(m, t, star(s * x, z, r * .62, .46, 5, s * a), 'TS', .0040, 0); m.light = 0
        mark(m, t, oval(s * .134, -.023, .0034, .0030, 6), 'G#ffffff', .0050, 0)

@part('r_mk_heart', 300)                                 # a small heart on the right cheek
def _(m):
    t = face(m)
    mark(m, t, heart(.122, -.052, .030, 22), 'TS', .0020, .012)
    m.light = .25; mark(m, t, heart(.122, -.050, .019, 18), 'TS', .0034, 0); m.light = 0
    mark(m, t, oval(.112, -.040, .0040, .0030, 6, .5), 'G#ffffff', .0044, 0)


# ====================================================================== hair, T = hair colour, U = the tips (ombré; U = T when the game passes none)
H, HU = 'T~plain', 'U~plain'
def ombre(n, k):
    """grid material for a strand of n rows: the last part from k on is the tip colour"""
    return lambda i, j: HU if j >= k * n else H

def strand(m, pts, w, h, steps=2, tips=None, **k):
    n = (len(pts) - 1) * steps
    clump(m, pts, w, h, ombre(n, tips) if tips else H, steps, **k)

def wrap(f):
    return abs((f + pi) % TAU - pi)                      # 0 in front, pi behind

def drape(m, n, end, wave=0.0, front=.95, w=.090, h=.026, tips=.60, over=1.72, freq=19.0, seed=0.0, lock=.012):
    """long hair from the crown: in front of the ears it falls over the shoulders down the chest, behind them down the back to end(f)"""
    for i in range(n):
        f = front + (TAU - 2 * front) * (i + .5) / n
        s, fr = (1 if sin(f) > 0 else -1), wrap(f)
        z1 = end(f) + m.rnd.uniform(-.025, .025)
        P = [sk(f, .30, .022), sk(f, .85, .036), sk(f, 1.42, .032)]
        a = P[-1]
        if fr < over:                                    # over the shoulder, down the front
            k = (over - fr) / (over - front)
            Q = [V((s * (.185 + .02 * k), .020 + .045 * k, -.20)), V((s * (.168 + .012 * k), .100 + .030 * k, -.33)), V((s * (.150 + .010 * k), .150 + .010 * k, -.46))]
        else:                                            # down the back, closer to it as it goes down
            k = (fr - over) / (pi - over)
            Q = [V((a.x * .96, -.150 - .045 * k, -.12)), V((a.x * .86, -.150 - .025 * k, -.30)), V((a.x * .80, -.142 - .015 * k, -.46))]
        Q = [q for q in Q if q.z > z1 + .05]
        last = Q[-1] if Q else a
        j = max(1, int((last.z - z1) / .12))
        for t in range(1, j + 1):
            Q.append(V((last.x * (1 - .05 * t / j), last.y, last.z + (z1 - last.z) * t / j)))
        for q in Q:                                      # waves grow towards the ends
            e = sat((-.05 - q.z) / .3) * wave
            q.x += e * sin(q.z * freq + i * 1.3 + seed) * .8
            q.y += e * cos(q.z * freq + i * 1.3 + seed) * .5 * (1 if fr >= over else .4)
        strand(m, P + Q, w * (1 + m.rnd.uniform(-.08, .08)), h, 2, tips, root=.6, peak=.35, tip=.22, full=True, mid=(0, 0, a.z * .3))

def bangs(m, zcut=.106, arc=1.06, lift=.030, nu=26, mat=H):
    """blunt bangs: a thick sheet from the crown down to a straight edge at the height zcut"""
    def th_at(f, l):
        return math.acos(max(-1, min(1, (zcut - .022 * (abs(f) / arc) ** 2 - MID.z) / (RR[2] + l))))
    J = [(.0, .012), (.25, lift), (.5, lift), (.75, lift), (1.0, lift), (1.0, lift * .55), (1.0, .010), (.75, .010), (.4, .010), (.0, .010)]
    def g(u, v):
        f = -arc + 2 * arc * u
        k, l = J[round(v * (len(J) - 1))]
        top, bot = .28, th_at(f, l)
        gr = .0045 * (round(u * nu) % 2) * k if l == lift else 0
        return sk(f, top + (bot - top) * k, l + gr)
    m.grid(g, nu, len(J) - 1, mat, closed=False)

@part('r_hair_mermaid', 3200)                            # very long waves to the waist; U = tips
def _(m):
    cap(m, nu=24, nv=3); m.tone = .12
    drape(m, 15, lambda f: -.72 if wrap(f) > 1.9 else -.58, .042, .92, .094, .026, .58, freq=15.0)
    fringe(m, 6, .55, .084, 1.10, 1.45)

@part('r_hair_bangs', 3200)                              # long and straight with blunt bangs; U = tips
def _(m):
    cap(m, nu=24, nv=3); m.tone = .10
    drape(m, 15, lambda f: -.50 if wrap(f) > 1.9 else -.44, 0.0, .95, .094, .024, .66)
    bangs(m)
    for s in (-1, 1):                                    # the side pieces that frame the face
        for k in range(2):
            f = s * (1.05 + .12 * k)
            strand(m, [sk(f, .55, .028), sk(f, 1.05, .034), sk(f * 1.02, 1.42, .030), V((s * (.205 + .01 * k), .110 - .02 * k, -.10)), V((s * (.195 + .01 * k), .120 - .02 * k, -.22))], .060, .020, 2, root=.7, peak=.3, tip=.3, full=True, mid=MID)

@part('r_hair_highpony', 3200)                           # high ponytail at the crown; U = tips
def _(m):
    cap(m, .016, 40, 5, .006); m.tone = .12
    c = V((0, -.120, .222))
    for i in range(14):                                  # combed up from the hairline to the tie
        f = pi * .02 + TAU * (i + .5) / 14
        e = hairline(f) - .06
        strand(m, [sk(f, e, .016), sk(f, e * .62, .030), c + (sk(f, .25, .03) - c) * .35, c], .090, .018, 2, root=1, peak=.2, tip=.6, mid=MID)
    with m.at(c.x, c.y - .004, c.z + .004, rx=-.95):
        m.torus(0, 0, 0, .032, .012, 'S#1b1b22', 14, 6)
    tail(m, [c, c + V((0, -.050, .070)), c + V((0, -.130, .060)), c + V((0, -.185, -.060)), c + V((0, -.200, -.240)), c + V((0, -.185, -.420)), c + V((0, -.165, -.560))], .072, .032, 6, .032, ombre(18, .55), 3, .10)
    tail(m, [c, c + V((0, -.040, .062)), c + V((0, -.110, .060)), c + V((0, -.160, -.040)), c + V((0, -.172, -.200))], .060, .026, 3, .020, H, 3, .2)
    fringe(m, 4, .8, .070, .98, .9, .022)

@part('r_hair_twintails', 3200)                          # two long tails high on the sides; U = tips
def _(m):
    cap(m, .018, 32, 4, .007); m.tone = .12
    for s in (-1, 1):
        c = V((s * .175, -.070, .185))
        with m.at(c.x + s * .006, c.y, c.z, ry=s * .85):
            m.torus(0, 0, 0, .028, .012, 'S#1b1b22', 12, 6)
        tail(m, [c, c + V((s * .070, -.030, .035)), c + V((s * .110, -.060, -.040)), c + V((s * .100, -.110, -.200)), c + V((s * .060, -.120, -.380)), c + V((s * .040, -.105, -.560))], .072, .030, 5, .026, ombre(15, .55), 3, .12)
        for k in range(4):                               # strands from the hairline to the tie
            f = s * (.60 + .68 * k)
            strand(m, [sk(f, hairline(f) - .05, .016), sk(f, (hairline(f) - .05) * .6 + .2, .030), c + (sk(f, .3, .03) - c) * .3, c], .095, .018, 2, root=1, peak=.25, tip=.6, mid=MID)
    fringe(m, 8, 0, .074, 1.16, 1.65, .026)

@part('r_hair_spacebuns', 3200)                          # two buns on top, a parting in the middle
def _(m):
    cap(m, .018, 44, 5, .007); m.tone = .12
    for s in (-1, 1):
        c = MID + V((s * .118, -.040, .192))
        m.ball(c.x, c.y, c.z, .060, H, 2, 1, 1, .92)
        for i in range(8):
            a = TAU * i / 8
            clump(m, [c + V((cos(a + k * .6), sin(a + k * .6), 0)) * (.064 * sin(.30 + k * .66)) + V((0, 0, .060 * cos(.30 + k * .66))) for k in range(4)], .050, .014, steps=2, mid=c)
        with m.at(c.x, c.y, c.z - .050, ry=s * .35):
            m.torus(0, 0, 0, .046, .009, 'S#f472b6', 16, 5)
        for k in range(3):                               # loose wisps in front of the ears
            f = s * (1.05 + .10 * k)
            strand(m, [sk(f, 1.10, .020), sk(f, 1.40, .026), V((s * (.212 - .006 * k), .072 - .012 * k, -.06)), V((s * (.200 - .006 * k), .080 - .012 * k, -.15))], .026, .010, 3, root=.8, tip=.15, full=True, mid=MID)
    fringe(m, 7, 0, .078, 1.10, 1.6, .026)

@part('r_hair_updo', 3200)                               # elegant low chignon with pearl pins and two loose tendrils
def _(m):
    cap(m, .014, 44, 5, .006); m.tone = .10
    sweep(m, 18, .10, .25, lambda f: hairline(f) + .02, .095, .022, .026)
    c = MID + V((0, -.218, -.040))
    m.ball(c.x, c.y, c.z, .066, H, 2, 1.30, .85, .90)
    for i in range(10):                                  # the twist of the chignon
        a = TAU * i / 10
        clump(m, [c + V((cos(a + k * .7) * 1.3, sin(a + k * .7) * .85, 0)) * (.070 * sin(.30 + k * .62)) + V((0, 0, .062 * cos(.30 + k * .62) * .9)) for k in range(4)], .060, .016, steps=2, mid=c)
    for x, z in ((-.060, .020), (0, .045), (.064, .016)):
        m.ball(c.x + x, c.y - .060 + abs(x) * .3, c.z + z, .0105, 'S#f7f1e6', 1)
    for s in (-1, 1):                                    # tendrils that frame the face
        strand(m, [sk(s * 1.0, 1.05, .020), sk(s * 1.05, 1.38, .026), V((s * .218, .070, -.040)), V((s * .228, .058, -.115)), V((s * .214, .076, -.185))], .022, .010, 4, root=.9, tip=.15, full=True, mid=MID)
    fringe(m, 5, .7, .080, 1.04, 1.2, .024)

@part('r_hair_pixie', 3200)                              # pixie cut: short sides, longer textured top swept to one side
def _(m):
    cap(m, .010, 40, 5, .004); m.tone = .15
    sweep(m, 16, .30, .55, lambda f: hairline(f) + .03, .080, .018, .020, wild=.04)
    for i, o in enumerate(curls(26, .5, .25)):          # textured pieces on top, all leaning to the right
        f, th = math.atan2(o.x, o.y), math.acos(max(-1, min(1, o.z)))
        if th > 1.0:
            continue
        p = sk(f, th, .006)
        e = sk(f + .55, min(th + .42, hairline(f + .55) - .02), .030 + .012 * m.rnd.random())
        clump(m, [p, p.lerp(e, .5) + (p - MID).normalized() * .028, e], .088, .030, steps=3, root=.8, tip=.10, peak=.30, mid=MID, full=True)
    fringe(m, 5, 1.1, .085, 1.10, 1.3, .036)

@part('r_hair_slick', 3200)                              # slicked back, wet look (glossy T)
def _(m):
    G = 'TS'
    cap(m, .010, 48, 5, .004, mat=G); m.tone = .10
    for row in range(2):
        n = 21 if row == 0 else 14
        for i in range(n):                               # from the hairline over the top to the nape, combs leave ridges
            a = (-1.30 + 2.60 * (i + .5 * row + .25) / n) * (1 if row == 0 else .80)
            q0 = (.95 + .05 * cos(a * 2) - .20 * abs(a)) * (1 if row == 0 else .70)
            q1 = -1.72 + .25 * abs(a)
            pts = []
            for k in range(6):
                q = mix(q0, q1, k / 5)
                l = (.012 + .020 * sin(pi * min(1, k / 3.0)) * (1 - .45 * abs(a))) * (1 if row == 0 else 1.25)
                d = V((cos(q) * sin(a + .06 * sin(k * 1.3 + i)), sin(q), cos(q) * cos(a)))
                pts.append(MID + V((d.x * (RR[0] + l), d.y * (RR[1] + l), d.z * (RR[2] + l))))
            clump(m, pts, .088 if row == 0 else .080, .020, G, 2, root=.85, peak=.25, tip=.40, mid=MID)

def ringlet(m, c, r, l, turns, mat, phase=0.0, axis=V((0, 0, -1)), w=.013):
    """a corkscrew curl hanging from c along axis"""
    a = axis.normalized()
    s = a.cross(V((0, 1, 0)) if abs(a.y) < .9 else V((1, 0, 0))).normalized()
    q = a.cross(s)
    n = 7
    P = [c + (s * cos(phase + TAU * turns * k / n) + q * sin(phase + TAU * turns * k / n)) * r * (1 - .25 * k / n) + a * l * k / n for k in range(n + 1)]
    m.tube(P, [w * .55, w * .95, w, w, w, w * .92, w * .75, w * .40], mat, 5, 1)

@part('r_hair_curlbob', 3200)                            # curly bob to the chin; U = the lowest curls
def _(m):
    m.light = -.10; cap(m, .020, 24, 3, 0); m.light = 0; m.tone = .16
    for i, o in enumerate(curls(24, .3, -.05)):         # curls over the head, like p_hair6
        f, th = math.atan2(o.x, o.y), math.acos(max(-1, min(1, o.z)))
        if th > hairline(f) + .05:
            continue
        s = o.cross(V((0, 0, 1))).normalized() if abs(o.z) < .95 else V((1, 0, 0))
        q = o.cross(s)
        r, p, t0 = .033 + .005 * sin(i * 2.3), sk(f, th, .026), i * 1.3
        P = [p + (s * cos(a) + q * sin(a)) * r * (1 - .10 * k) + o * (.0085 * k - .014) for k, a in ((k, TAU * k / 6 + t0) for k in range(7))]
        m.tube(P, [.012, .021, .024, .024, .022, .017, .009], H, 5, 1)
    for row, (th, n, l) in enumerate(((1.42, 10, .080), (1.80, 9, .092))):          # ringlets hanging round the sides and the back
        for k in range(n):
            f = .98 + (TAU - 1.96) * (k + .5 * row + .25) / (n + .5 * row)
            p = sk(f, th, .032 + .010 * row)
            o = V((p.x - MID.x, p.y - MID.y, 0)).normalized()
            ringlet(m, p + o * .012 + V((0, 0, -.010 * row)), .021, l, 1.35, HU if row == 1 else H, k * 1.7, V((o.x * .35, o.y * .35, -1)), .0135)
    fringe(m, 4, .2, .074, .95, 1.3, .040)

def lobes(m, ring, n, r, mat=H, lean=.55):
    """a plait round a closed path: lobes leaning left and right in turn"""
    for i in range(n):
        u = i / n
        p, p2 = ring(u), ring(u + .5 / n)
        t = (ring(u + .002) - ring(u - .002)).normalized()
        o = (p - MID).normalized()
        d = o.cross(t).normalized()                      # across the plait, on the head
        s = 1 if i % 2 else -1
        a = (t * cos(lean) + d * s * sin(lean)).normalized()
        c = p + d * s * r * .30
        m.tube([c - a * r * 1.30, c - a * r * .4 + o * r * .25, c + a * r * .4 + o * r * .25, c + a * r * 1.30], [r * .38, r * .90, r * .90, r * .38], mat, 6, 2)

@part('r_hair_crownbraid', 3200)                         # a plait all round the head like a crown
def _(m):
    cap(m, .016, 32, 4, .006); m.tone = .10
    sweep(m, 13, .0, .35, lambda f: hairline(f) - .10, .105, .018, .022, wild=.02)
    th = lambda f: .60 + .40 * (1 - cos(f)) / 2
    ring = lambda u: sk(TAU * u, th(TAU * u), .040)
    lobes(m, ring, 28, .031)
    for s in (-1, 1):                                    # loose wisps by the ears
        strand(m, [sk(s * 1.05, 1.10, .020), sk(s * 1.10, 1.40, .026), V((s * .214, .060, -.07)), V((s * .204, .070, -.16))], .026, .010, 3, root=.8, tip=.15, full=True, mid=MID)


# ====================================================================== hats (head frame). They clear the hair the renderer presses flat above RIM (see people3d.js)
@part('r_beret_head', 1800)                              # T = beret, U = leather band
def _(m):
    from mathutils import Matrix
    M = Matrix.Translation((.014, -.022, .128)) @ Matrix.Rotation(.27, 4, 'Y') @ Matrix.Rotation(-.09, 4, 'X')
    P = [(.236, .018), (.262, .040), (.279, .066), (.276, .090), (.250, .112), (.200, .128), (.130, .139), (.060, .145), (.001, .147)]
    def f(u, v):
        a = TAU * u
        j = round(v * len(P))
        if j == 0:
            return V((cos(a) * .224, -.012 + sin(a) * .218, .128))
        r, h = P[j - 1]
        k = h / .147
        w = 1 + .030 * sin(3 * a + 1.1) * sin(pi * k) + .012 * sin(7 * a) * k
        return M @ V((cos(a) * r * w, sin(a) * r * w, h + .006 * sin(2 * a) * sin(pi * k)))
    m.grid(f, 44, len(P), 'T~cloth', cap=(False, True))
    m.tube([M @ V((0, 0, .146)), M @ V((.002, 0, .160)), M @ V((.006, 0, .170))], [.0065, .0055, .0040], 'T~cloth', 6, 2)
    g = dome(.096, .016)
    wall(m, lambda u, k: g(u, 0) + V((0, 0, .036 * k)) + (g(u, 0) - V((0, -.012, g(u, 0).z))).normalized() * .002 * sin(pi * k), .008, 44, 'U~cloth', 2)
    m.light = -.25
    m.tube([g(i / 44, 0) + V((0, 0, .036)) + (g(i / 44, 0) - V((0, -.012, g(i / 44, 0).z))).normalized() * .003 for i in range(44)], .0022, 'U~cloth', 4, 1, closed=True, soft=False)
    m.light = 0

def flower(m, c, n, R, petals, centre, k=5, cup=.35, nu=None):
    """a flat flower at c looking along n: k petals of radius R; one-sided top with a darker back"""
    c, n = V(c), V(n).normalized()
    s = n.orthogonal().normalized()
    q = n.cross(s)
    nu = nu or k * 4
    def top(u, v, back=False):
        a = TAU * u
        r = R * (.40 + .60 * abs(cos(k * a / 2)) ** .7) * v
        h = cup * r * r / R * (-.4 if back else 1) + (-.0025 if back else 0)
        return c + (s * cos(a) + q * sin(a)) * r + n * (h + (0 if back else .0006 * (1 - v)))
    m.grid(lambda u, v: top(1 - u, max(v, .02)), nu, 2, petals)
    m.light = -.25; m.grid(lambda u, v: top(u, max(v, .02), True), nu, 1, petals); m.light = 0
    p = c + n * (cup * R * .05 + .002)
    with m.at(p.x, p.y, p.z, rx=math.atan2(n.z, math.hypot(n.x, n.y)), rz=math.atan2(-n.x, n.y)):
        m.lathe_y(0, 0, 0, [(R * .30, -.002), (R * .28, R * .10), (R * .14, R * .18), (.0001, R * .20)], centre, 8)

def facing_n(p):
    return (p - MID).normalized()

@part('r_flowercrown_head', 1800)                        # T = petals, U = flower hearts, green leaves
def _(m):
    ring = lambda u: sk(TAU * u, .78 + .30 * (1 - cos(TAU * u)) / 2, .046)
    m.tube([ring(i / 26) for i in range(26)], .0055, '#3f7d32~plain', 4, 1, closed=True)
    for i in range(16):                                  # leaves along the vine
        u = (i + .5) / 16
        p, d = ring(u), (ring(u + .01) - ring(u - .01)).normalized()
        o = facing_n(p)
        m.leaf(p, (d * (1 if i % 2 else -1) + o * .3).normalized(), o, .046, .022, '#4d9a3c~plain', .25, True)
    for i in range(9):
        u = .25 + (i - 4) * .075 if i < 7 else (.25 + .5 + (i - 7.5) * .10)
        p = ring(u)
        o = facing_n(p)
        big = i in (3, 4, 5) or i >= 7
        flower(m, p + o * .010, (o + V((0, .25, .35))).normalized(), .040 if i == 4 else .033 if big else .026, 'T~plain', 'U~plain', 5 if i % 2 == 0 else 6)

def stitches(m, t, pts, w=.0024, lift=.0009, light=-.32, mat='T~cloth'):
    """a sewn line lying on the surface t: a thin darker band"""
    old, m.light = m.light, light
    m.strip(t, pts, w, mat, lift, 1, 1, soft=False, closed=True)
    m.light = old

@part('r_bucket_head', 1800)                             # T = hat (patterns), U = band and the underside of the brim
def _(m):
    P = [(.238, .086), (.233, .140), (.226, .200), (.216, .250), (.205, .286), (.186, .304), (.120, .314), (.0001, .318)]
    crown = lambda u, v: V((cos(TAU * u) * along(P, v)[0], -.012 + sin(TAU * u) * along(P, v)[0] * .97, along(P, v)[1]))
    m.grid(crown, 32, 8, 'T~cloth', cap=(False, True))
    def f(u, k):
        a = TAU * u
        r = mix(.236, .345, k)
        return V((cos(a) * r, -.012 + sin(a) * r * .97, .090 - .058 * k ** 1.15 + .006 * sin(3 * a) * k))
    brim(m, f, 36, 3, .009, ('U~cloth', 'T~cloth'))
    t = m.surface()
    for v in (.36, .55, .74):                            # rows of stitching round the crown and the brim
        stitches(m, t, [crown(i / 36, v) for i in range(36)])
    for k in (.35, .62, .88):
        stitches(m, t, [f(i / 36, k) + V((0, 0, .0045)) for i in range(36)])
    m.tube([f(i / 36, 1) for i in range(36)], .0050, 'T~cloth', 4, 1, closed=True, soft=False)
    wall(m, lambda u, k: V((cos(TAU * u) * (.241 - .002 * k), -.012 + sin(TAU * u) * (.241 - .002 * k) * .97, .092 + .030 * k)), .006, 32, 'U~cloth', 1)
    for s in (-1, 1):                                    # air holes
        with m.at(s * .222, -.012, .232, rz=s * pi / 2):
            m.torus(0, 0, 0, .0075, .0024, 'M#c3cad4', 10, 4, axis='y')

@part('r_sunhat_head', 1800)                             # T = straw, U = ribbon
def _(m):
    P = [(.226, .100), (.224, .160), (.214, .215), (.196, .258), (.160, .288), (.100, .304), (.0001, .309)]
    def crown(u, v):
        r, z = along(P, v)
        a = TAU * u
        return V((cos(a) * r, -.012 + sin(a) * r, z))
    m.grid(crown, 40, 9, 'T~cloth', cap=(False, True))
    def f(u, k):
        a = TAU * u
        r = mix(.224, .460, k)
        return V((cos(a) * r, -.012 + sin(a) * r * .98, .104 - .020 * k + (.040 * k ** 2) * sin(2 * a + .6) - .030 * k ** 2 * (sin(a) < 0) * abs(sin(a)) + .014 * sin(5 * a) * k ** 2))
    brim(m, f, 64, 6, .008, 'T~cloth')
    m.light = -.22
    for k in (.25, .50, .75):                            # woven rings in the straw
        m.tube([f(i / 64, k) + V((0, 0, .0044)) for i in range(64)], .0011, 'T~cloth', 3, 1, closed=True, soft=False)
    m.light = 0
    m.tube([f(i / 64, 1) for i in range(64)], .0060, 'T~cloth', 5, 1, closed=True, soft=False)
    wall(m, lambda u, k: V((cos(TAU * u) * .2275, -.012 + sin(TAU * u) * .2275, .104 + .040 * k)), .006, 40, 'U~cloth', 2)
    bow(m, -.150, -.170, .135, .060, .080, 'U~cloth', tails=.12, rz=pi * .80)

@part('r_fascinator_head', 1800)                         # T = disc and feathers, U = the rose
def _(m):
    p = sk(.85, .62, .050)
    o = facing_n(p)
    with m.at(p.x, p.y, p.z, rz=-.85 + 0, ry=.62, rx=-.10):
        m.lathe([(.0001, -.002), (.078, .000), (.083, .006), (.076, .013), (.050, .020), (.0001, .022)], 'T~plain', 28)
        m.light = -.2; m.torus(0, 0, .006, .081, .0030, 'T~plain', 28, 4); m.light = 0
        for k, (a, l) in enumerate(((2.6, .200), (2.9, .175), (2.3, .150))):           # feathers sweeping up and back
            feather(m, (0, -.010, .016), (cos(a) * .55, -.8, .65 + .1 * k), (cos(a + 1.5), .2, .6), l, .040 - .006 * k, 'T~plain', .28, True)
        for r, z, k in ((.030, .024, 7), (.022, .032, 6), (.013, .040, 5)):
            for i in range(k):
                a = TAU * i / k + z * 40
                flat(m, [(cos(a) * r * .3, .015 + sin(a) * r * .3, z), (cos(a) * r * .8, .015 + sin(a) * r * .8, z + .006), (cos(a) * r, .015 + sin(a) * r, z + .014)], [.004, r * .55, r * .35], [.002, .002, .0015], 'U~plain', 6, (-sin(a), cos(a), 0), 2)
        puff(m, 0, .015, .046, .007, 'U~plain', .1, 8, 5, 3)

@part('r_veil_head', 1800)                               # T = sheer veil, U = the jewelled comb
def _(m):
    def sheet(u, v, off=0.0):
        a = -1.25 + 2.5 * u                              # across the back
        z = .20 - 1.05 * v
        k = sat(v / .25)
        r0 = V((sin(a) * .225, -.012 - cos(a) * .228, .20 + .02 * cos(a)))
        r1 = V((sin(a) * (.26 + .10 * v), -.10 - cos(a) * (.12 + .08 * v) - .06 * sat((v - .25) / .3) * (1 - abs(a) / 2), z))
        fold = .016 * sin(a * 7 + v * 2) * k
        p = r0.lerp(r1, k ** .8) if v < .25 else r1
        if v < .25:
            p.z = mix(r0.z, .20 - .26, (v / .25) ** 1.2)
            q = sk(pi + a * 1.0, .55 + 1.10 * (v / .25), .050 + .012 * v)
            p = q.lerp(r1, (v / .25) ** 2.5)
        n = V((sin(a), -cos(a), 0))
        return p + n * (fold + off)
    m.grid(lambda u, v: sheet(u, v), 24, 16, 'T~plain', closed=False)
    m.grid(lambda u, v: sheet(1 - u, v, -.0025), 24, 16, 'T~plain', closed=False)
    m.light = -.08; m.tube([sheet(i / 24, 1) for i in range(25)], .0030, 'T~plain', 4, 1, soft=False); m.light = 0
    comb = lambda u: sk(pi + (-1.0 + 2.0 * u), .55, .052)
    m.tube([comb(i / 20) for i in range(21)], .0050, 'U~metal', 5, 1)
    for i in range(9):
        p = comb(.06 + .88 * i / 8)
        o = facing_n(p)
        with m.at(p.x + o.x * .004, p.y + o.y * .004, p.z + o.z * .004 + .004, rz=math.atan2(o.y, o.x) - pi / 2):
            gem(m, 0, 0, 0, .009 if i % 2 else .0065, 'S#f8fbff' if i % 2 else 'S#fdf6e3', 6, None)


@part('r_headscarf_head', 1800)                          # T = silk scarf (patterns) over the hair, knotted at the nape
def _(m):
    A, B, Cz, Z0 = .238, .232, .243, .040
    def edge(a):                                         # the front edge: high on the forehead, low behind the ears and at the nape
        c = cos(a - pi / 2)                              # 1 in front
        return .150 * max(0, c) ** 1.4 - .010 - .060 * max(0, -c) ** 1.2
    def f(u, v, d=0.0):
        a = TAU * u
        z0 = edge(a)
        e0 = math.asin(max(-.99, min(.99, (z0 - Z0) / Cz)))
        e = e0 + (pi / 2 - e0) * v * .985
        w = 1 + .010 * sin(a * 9 + v * 4) * (1 - v)
        return V((cos(a) * cos(e) * (A + d) * w, -.012 + sin(a) * cos(e) * (B + d) * w, Z0 + sin(e) * (Cz + d)))
    m.grid(f, 48, 8, 'T~cloth', cap=(False, True))
    m.light = -.08; m.tube([f(i / 48, 0, .008) for i in range(48)], .0120, 'T~cloth', 7, 1, closed=True, soft=False); m.light = 0
    k = f(.75, 0, .020)
    puff(m, k.x, k.y - .010, k.z - .004, .026, 'T~cloth', .18, 12, 7, 4, 1.3, .9, 1.0)
    for s in (-1, 1):
        ribbon(m, [k + V((s * .012, -.024, -.006)), k + V((s * .040, -.040, -.060)), k + V((s * .046, -.036, -.120)), k + V((s * .040, -.030, -.150))], [.034, .044, .036, .012], (1, 0, 0), 'T~cloth', 3)
        flat(m, [k + V((s * .010, -.012, .0)), k + V((s * .035, -.020, .012)), k + V((s * .055, -.010, .010))], [.010, .018, .004], [.006, .010, .003], 'T~cloth', 8, (0, 0, 1), 2)

@part('r_visorcap_head', 1800)                           # T = band and peak (gloss), U = underside, piping and logo
def _(m):
    g = dome(.096, .016)
    band = lambda u, k: g(u, 0) + V((0, 0, .062 * k)) + (g(u, 0) - V((0, -.012, g(u, 0).z))).normalized() * .003 * sin(pi * k)
    wall(m, band, .007, 44, 'T~plain', 2)
    m.tube([band(i / 44, 1) for i in range(44)], .0040, 'U~plain', 4, 1, closed=True, soft=False)
    m.tube([band(i / 44, 0) for i in range(44)], .0032, 'U~plain', 4, 1, closed=True, soft=False)
    def peak(u, k):
        a = pi / 2 + (u - .5) * 2.30
        c = sin((u * .92 + .04) * pi)
        p = V((cos(a) * .230, -.012 + sin(a) * .224, .104))
        return V((p.x * (1 + .06 * k), p.y + .185 * k * c ** .55, .104 - .020 * k - .030 * ((u - .5) * 2) ** 2 * k + .010 * sin(k * pi)))
    brim(m, peak, 22, 5, .0085, ('U~plain', 'T~plain'), closed=False)
    m.light = -.20
    for k in (.50, .80):
        m.tube([peak(.05 + .90 * i / 16, k) + V((0, 0, .0048)) for i in range(17)], .0012, 'T~plain', 3, 1, soft=False)
    m.light = 0
    m.tube([peak(i / 22, 1) for i in range(23)], .0040, 'U~plain', 4, 1, soft=False)
    t = m.surface()
    mark(m, t, star(0, .136, .018, .45), 'U~plain', .009, .01)


# ====================================================================== glasses and masks (head frame)
LENS = .085, .212, .016                                  # middle of the right lens (x, y, z), as w_acc1
def temples(m, mat, r=.0062, hinge=.150):
    for s in (-1, 1):
        m.tube([(s * hinge, .196, .034), (s * .190, .140, .040), (s * .214, .020, .034), (s * .219, -.034, .014), (s * .214, -.052, -.020)], [r, r * .82, r * .75, r * .80, r * .6], mat, 6, 4)

def frame_lens(m, outline, frame, lens, r=.0072, depth=.0030, tilt=.20, radii=None):
    """a pair of rims round outline(s) [(x, z)] (the right lens, centred on 0), turned a little round the face, with a thin lens inside"""
    for s in (-1, 1):
        x0, y0, z0 = LENS
        with m.at(s * x0, y0, z0, rz=-s * tilt):
            P = [(s * x, 0, z) for x, z in outline]
            m.tube(P, radii or r, frame, 7, 1, closed=True, soft=False)
            if lens:
                m.prism([(s * x * .97, z * .97) for x, z in outline], depth, lens, 0, -.002, 0)

@part('r_heartglasses_head', 1800)                       # T = frame (gloss), U = lenses
def _(m):
    H2 = [(x, z + .006) for x, z in heart(0, 0, .064, 30)]
    frame_lens(m, H2, 'TS', 'US', .0068)
    m.tube([(-.030, .219, .030), (0, .226, .036), (.030, .219, .030)], .0060, 'TS', 6, 3)
    temples(m, 'TS')
    for s in (-1, 1):
        m.ball(s * .028, .203, -.006, .0060, 'S#f3f4f6', 1, sx=.6)

@part('r_starglasses_head', 1800)                        # T = frame, U = lenses
def _(m):
    S5 = star(0, .002, .072, .52, 5)
    frame_lens(m, S5, 'TS', 'US', .0070)
    m.tube([(-.024, .219, .022), (0, .225, .028), (.024, .219, .022)], .0058, 'TS', 6, 3)
    temples(m, 'TS', hinge=.152)
    for s in (-1, 1):                                    # little stars on the hinges
        with m.at(s * .152, .202, .050, rz=-s * .5):
            m.prism(star(0, 0, .016, .45), .006, 'S#ffffff')

@part('r_visor_head', 1800)                              # cyber visor: T = the lens band (shiny), U = light strip, dark frame
def _(m):
    def band(u, k, out=0.0):
        a = -1.32 + 2.64 * u
        e = abs(a) / 1.32
        lo = -.034 + .036 * math.exp(-(a / .16) ** 2) + .028 * e ** 2
        hi = .084 - .010 * e ** 2
        z = mix(lo, hi, k)
        rx, ry = .232 + out, .248 + out - .020 * e ** 3
        return V((sin(a) * rx, -.012 + cos(a) * ry + .006 * sin(pi * k), z))
    J = [(0, 0), (.25, 0), (.5, 0), (.75, 0), (1, 0), (1, -.008), (0, -.008)]
    m.grid(lambda u, v: band(u, J[round(v * (len(J) - 1))][0], J[round(v * (len(J) - 1))][1]), 40, len(J) - 1, 'TS', closed=False)
    m.tube([band(i / 40, 1, .003) for i in range(41)], .0065, 'S#1b1d24', 6, 1, soft=False)
    m.tube([band(i / 40, 0, .002) for i in range(41)], .0045, 'S#1b1d24', 5, 1, soft=False)
    m.tube([band(.08 + .84 * i / 30, .52, .0035) for i in range(31)], .0022, 'U~plain', 4, 1, soft=False)
    for s in (-1, 1):
        p = band(0 if s < 0 else 1, .5, .004)
        m.tube([p, V((s * .236, -.040, .050)), V((s * .228, -.090, .040))], [.010, .008, .006], 'S#1b1d24', 6, 2)
        with m.at(p.x, p.y - .006, p.z, rz=s * pi / 2):
            m.lathe_y(0, 0, 0, [(.016, -.004), (.017, .006), (.012, .010), (.0001, .011)], 'S#2a2d36', 12)
            m.lathe_y(0, .009, 0, [(.008, 0), (.0001, .003)], 'U~plain', 10)

@part('r_masquerade_head', 1800)                         # T = mask (sequins), U = feathers and trim
def _(m):
    t = face(m)
    def inside(x, z):
        ax = abs(x)
        top = .115 - .020 * (ax / .19) ** 2 + .040 * max(0, (ax - .11) / .08) ** 1.5
        bot = -.040 + .030 * (ax / .19) ** 2 + .018 * math.exp(-(x / .03) ** 2)
        return ax < .19 and bot < z < top and (((ax - .086) / .052) ** 2 + ((z - .022 - .010 * (ax - .086) / .05) / .062) ** 2 > 1)
    NX, NZ = 38, 16
    X = lambda u: -.19 + .38 * u
    Z = lambda v: -.045 + .20 * v
    def f(u, v):
        x, z = X(u), Z(v)
        return on(t, x, z, .009 + .004 * (1 - (abs(x) / .19) ** 2))[0]
    m.grid(lambda u, v: f(1 - u, v), NX, NZ, lambda i, j: 'T~plain' if inside(X(1 - (i + .5) / NX), Z((j + .5) / NZ)) else None, closed=False)
    for s in (-1, 1):                                    # trim round the eyes
        m.tube([on(t, s * (.086 + cos(a) * .055), .022 + sin(a) * .066 + .010 * cos(a) * s * s, .013)[0] for a in (TAU * i / 24 for i in range(24))], .0030, 'U~plain', 4, 1, closed=True)
    p = on(t, .175, .085, .02)[0]
    for k, (a, l) in enumerate(((.25, .20), (.55, .17), (-.05, .15))):
        feather(m, p, (sin(a) * .9, -.25, cos(a)), (1, .4, .1), l, .042, 'U~plain', .25, True)
    m.ball(p.x, p.y, p.z, .012, 'S#f8fbff', 1)
    m.tube([on(t, .19, .02, .01)[0], V((.205, .02, .03)), V((.215, -.06, .035))], .0020, 'S#1b1d24', 4, 2)
    m.tube([on(t, -.19, .02, .01)[0], V((-.205, .02, .03)), V((-.215, -.06, .035))], .0020, 'S#1b1d24', 4, 2)

@part('r_catglasses_head', 1800)                         # T = frame, U = lenses, rhinestones in the wings
def _(m):
    O = []
    for i in range(28):
        a = TAU * i / 28
        x, z = sgn(cos(a), .75) * .064, sgn(sin(a), .85) * .044
        up = max(0, cos(a)) ** 3 * max(0, sin(a) + .3) * .036          # the outer upper corner sweeps up
        O.append((x + up * .45, z + up))
    R = [.0060 + .0055 * max(0, cos(TAU * i / 28)) ** 2 * max(0, sin(TAU * i / 28) + .4) for i in range(28)]
    frame_lens(m, O, 'TS', 'US', radii=R, tilt=.22)
    m.tube([(-.026, .218, .028), (0, .224, .034), (.026, .218, .028)], .0058, 'TS', 6, 3)
    temples(m, 'TS', .0058, .152)
    for s in (-1, 1):
        x0, y0, z0 = LENS
        with m.at(s * x0, y0, z0, rz=-s * .22):
            for k, (x, z) in enumerate(((.060, .052), (.070, .040), (.049, .057))):
                m.lathe_y(s * x, .006, z, [(.0042, 0), (.0040, .002), (.0001, .0040)], 'S#f8fbff', 6)

@part('r_goggles_head', 1800)                            # T = brass (metal), U = lenses, leather strap
def _(m):
    LE = 'S#5b3a22'
    for s in (-1, 1):
        x0, y0, z0 = LENS
        with m.at(s * x0, y0 - .016, z0, rz=-s * .18):
            m.lathe_y(0, 0, 0, [(.056, -.002), (.058, .010), (.054, .030), (.052, .044)], 'TM', 22)
            m.torus(0, .046, 0, .052, .0065, 'TM', 24, 6, axis='y')
            m.torus(0, .004, 0, .058, .0050, 'TM', 24, 5, axis='y')
            m.lathe_y(0, .044, 0, [(.047, 0), (.040, .005), (.0001, .008)], 'US', 20)
            for i in range(8):
                a = TAU * i / 8 + .2
                m.lathe_y(cos(a) * .0525, .047, sin(a) * .0525, [(.0034, 0), (.0001, .003)], 'TM', 6)
    m.tube([(-.035, .232, .022), (0, .238, .030), (.035, .232, .022)], .0070, 'TM', 6, 3)
    def sband(u, v):
        a = 1.38 + (TAU - 2.76) * u                      # round the back, from hinge to hinge
        J = [(0, 0), (1, 0), (1, .005), (0, .005)]
        k, d = J[round(v * 3)]
        z = .018 + (k - .5) * .032
        return V((sin(a) * (.240 + d), -.012 + cos(a) * (.236 + d), z))
    m.grid(sband, 40, 3, LE, closed=False)
    for s in (-1, 1):
        m.tube([(s * .135, .190, .016), (s * .200, .110, .018), (s * .238, .045, .018)], .009, LE, 6, 3)
        m.torus(s * .236, .040, .018, .012, .0030, 'TM', 12, 4, axis='x')


# ====================================================================== necklaces (chest frame, on the floor). They lie over the clothes, like w_acc10:
# on the shell 12 mm outside p_shirt0 (chest() in props_wear), round the neck of p_head (radius about .080 round (0, -.025) at 1.50)
NECK_C = V((0, -.024, 0))
def bead(m, p, r, mat, seg=6):
    m.lathe([(.0001, -r), (r * .72, -r * .70), (r, 0), (r * .72, r * .70), (.0001, r)], mat, seg, p.x, p.y, p.z)

@part('r_pearls_chest', 1800)                            # T = pearls (gloss), gold clasp
def _(m):
    t = chest(m)
    C = lay(t, [V((sin(a) * (.112 + .050 * max(0, cos(a)) ** 1.5), -.020 + cos(a) * (.100 + .068 * max(0, cos(a)) ** 1.4), 1.470 - .190 * max(0, cos(a)) ** 1.8)) for a in (TAU * i / 32 for i in range(32))], .012, 6)
    C = C[:-1]
    L = [0]
    for a, b in zip(C, C[1:] + C[:1]):
        L.append(L[-1] + (b - a).length)
    n = 46
    for i in range(n):
        d = L[-1] * i / n
        k = next(j for j in range(len(L) - 1) if L[j + 1] >= d)
        p = C[k].lerp(C[(k + 1) % len(C)], (d - L[k]) / max(1e-6, L[k + 1] - L[k]))
        front = max(0, (p.y + .02) / .2)
        bead(m, p, .0082 + .0030 * front, 'TS', 6)
    p = min(C, key=lambda q: q.y)
    m.lathe_y(p.x, p.y - .004, p.z, [(.0070, -.004), (.0080, .002), (.0050, .006), (.0001, .007)], GOLD, 8)

@part('r_choker_chest', 1400)                            # T = velvet band, U = the gem in front
def _(m):
    def band(u, k, d=0.0):
        a = TAU * u
        return V((cos(a) * (.0870 + d), -.024 + sin(a) * (.0860 + d), 1.500 + .022 * k + .004 * max(0, sin(a))))
    wall(m, lambda u, k: band(u, k) + V((cos(TAU * u), sin(TAU * u), 0)) * .0018 * sin(pi * k), .005, 40, 'T~cloth', 2)
    m.light = -.20
    for k in (0.04, .96):
        m.tube([band(i / 40, k, .0012) for i in range(40)], .0016, 'T~cloth', 3, 1, closed=True, soft=False)
    m.light = 0
    p = band(.25, .5, .003)
    with m.at(p.x, p.y, p.z):
        gem(m, 0, .002, 0, .0105, 'US', 8, GOLD)
        m.tube([(0, .004, -.012), (0, .006, -.022)], .0018, GOLD, 4, 1)
        with m.at(0, .007, -.034):
            m.facets = True; m.lathe_y(0, 0, 0, [(.0001, -.004), (.0062, .0), (.0042, .006), (.0001, .008)], 'US', 6); m.facets = False

@part('r_lei_chest', 1800)                               # T = petals, U = flower hearts, green leaves
def _(m):
    t = chest(m)
    C = lay(t, [V((sin(a) * (.120 + .060 * max(0, cos(a)) ** 1.3), -.020 + cos(a) * (.104 + .070 * max(0, cos(a)) ** 1.3), 1.468 - .200 * max(0, cos(a)) ** 1.7)) for a in (TAU * i / 32 for i in range(32))], .020, 6)[:-1]
    n = 20
    for i in range(n):
        p = C[int(i * len(C) / n)]
        q, nrm = t.find_nearest(p)[:2]
        o = nrm if nrm.dot(p - V((0, 0, p.z))) > 0 else -nrm
        o = (o + V((0, 0, .45))).normalized()
        flower(m, p, o, .026 + .004 * (i % 2), 'T~plain', 'U~plain', 5, .30, nu=10)
        d = (C[(int(i * len(C) / n) + 1) % len(C)] - p).normalized()
        m.leaf(p - o * .004, (d * (1 if i % 2 else -1) - o * .1).normalized(), o, .036, .018, '#3f8f3a~plain', .25, True)

@part('r_medal_chest', 1400)                             # T = gold medal (metal), U = ribbon
def _(m):
    t = chest(m)
    for s in (-1, 1):                                    # ribbon round the neck, down to the medal
        P = [V((s * .016, .168, 1.170)), V((s * .060, .140, 1.290)), V((s * .100, .080, 1.420)), V((s * .110, .0, 1.468)), V((s * .080, -.075, 1.470)), V((0, -.110, 1.468))]
        m.strip(t, P, .030, 'U~cloth', .006, 5, 2)
    p = on(t, 0, 1.135, .016)[0]
    with m.at(p.x, p.y, p.z, rx=-.10):
        m.lathe_y(0, 0, 0, [(.040, -.004), (.042, .000), (.041, .006), (.035, .008), (.032, .0070), (.0001, .0080)], 'TM', 28)
        m.prism(star(0, 0, .024, .45), .006, 'TM', 0, .009, 0)
        m.torus(0, .004, .044, .008, .0028, 'TM', 10, 4, axis='y')
        m.light = -.25; m.torus(0, .007, 0, .036, .0020, 'TM', 28, 4, axis='y'); m.light = 0
    m.strip(t, [V((-.020, .168, 1.182)), V((0, .168, 1.182)), V((.020, .168, 1.182))], .020, 'U~cloth', .009, 2, 1)

@part('r_bandana_chest', 1800)                           # T = bandana (patterns), knotted at the back
def _(m):
    C = lambda a, r=1.0, z=1.468: V((sin(a) * .105 * r, -.022 + cos(a) * .100 * r, z + .010 * cos(a)))
    m.tube([C(TAU * i / 32) for i in range(32)], .017, 'T~cloth', 8, 1, closed=True)
    t = chest(m)
    def drape(u, v):                                     # the triangle hanging down the front
        x = (u - .5) * 2
        w = (1 - v) * .135 + .010
        top = C(x * 1.05)
        p = V((x * w, 0, mix(top.z - .010, 1.270, v)))
        q, n = t.find_nearest(V((p.x, .2, p.z)))[:2]
        q = t.ray_cast(V((p.x, .5, p.z)), V((0, -1, 0)))[0] or q
        fold = .006 * sin(x * 7 + v * 3) * (1 - v * .5)
        return V((q.x, q.y + .006 + fold + .016 * (1 - v) ** 2, q.z))
    m.grid(lambda u, v: drape(1 - u, v), 16, 10, 'T~cloth', closed=False)
    m.light = -.25; m.grid(lambda u, v: drape(u, v) - V((0, .003, 0)), 16, 10, 'T~cloth', closed=False); m.light = 0
    k = C(pi, 1.05)
    puff(m, k.x, k.y - .012, k.z, .022, 'T~cloth', .15, 10, 6, 4, 1.2, .9, 1)
    for s in (-1, 1):
        ribbon(m, [k + V((s * .010, -.020, -.004)), k + V((s * .030, -.034, -.050)), k + V((s * .028, -.032, -.095))], [.028, .034, .010], (1, 0, 0), 'T~cloth', 3)

@part('r_ruff_chest', 1800)                              # T = sheer pleated ruff, U = lace edges
def _(m):
    n = 26                                               # pleats
    def f(u, v, d=0.0):
        a = TAU * u
        b = TAU * v
        pl = sin(a * n)
        out = .5 + .5 * cos(b)                           # 1 at the outer edge
        R = .138 + .055 * cos(b) + .020 * pl * out
        z = 1.478 + .032 * sin(b) * (1 + .25 * pl * out)
        return V((cos(a) * R, -.022 + sin(a) * R * .96, z))
    m.grid(f, n * 4, 10, 'T~plain')
    m.light = -.06
    m.tube([f(i / (n * 4), 0) for i in range(n * 4)], .0030, 'U~plain', 4, 1, closed=True, soft=False)
    m.light = 0

@part('r_pendant_chest', 1400)                           # T = chain and setting (chrome), U = the gem
def _(m):
    t = chest(m)
    C = lay(t, [V((sin(a) * (.108 + .040 * max(0, cos(a)) ** 1.6), -.020 + cos(a) * (.098 + .062 * max(0, cos(a)) ** 1.4), 1.470 - .215 * max(0, cos(a)) ** 2.2)) for a in (TAU * i / 32 for i in range(32))], .008, 6)[:-1]
    m.tube(C, .0022, 'TM', 4, 1, closed=True, soft=False)
    p = on(t, 0, 1.225, .016)[0]
    with m.at(p.x, p.y, p.z, rx=-.08):
        m.torus(0, 0, .036, .007, .0022, 'TM', 10, 4, axis='x')
        m.facets = True
        m.lathe_y(0, .002, 0, [(.0001, -.010), (.024, -.004), (.026, .0), (.018, .008), (.0001, .010)], 'US', 8)
        m.facets = False
        with m.at(0, 0, 0, sz=1.32):
            m.torus(0, .001, 0, .0265, .0030, 'TM', 24, 5, axis='y')
        for a in (0, pi / 2, pi, 3 * pi / 2):
            m.ball(sin(a) * .027, .006, cos(a) * .027 * 1.32, .0040, 'TM', 0)
        m.lathe_y(0, .004, -.044, [(.0001, -.006), (.0075, -.001), (.0050, .005), (.0001, .007)], 'US', 6)

def fluff(m, pts, r, mats, nu=10, steps=6, amp=.35, q=40.0):
    """a fluffy rope along pts: feathers sticking out (noisy radius); mats(i, j) picks the colour"""
    C = m.curve(pts, steps)
    n = len(C) - 1
    F, side = [], None
    for i, p in enumerate(C):
        d = (C[min(n, i + 1)] - C[max(0, i - 1)]).normalized()
        side = (side - d * side.dot(d)).normalized() if side and (side - d * side.dot(d)).length > 1e-3 else d.orthogonal().normalized()
        F.append((p, side, d.cross(side)))
    def f(u, v):
        p, s, o = F[round(v * n)]
        a = TAU * u
        k = r * (1 + amp * noise.noise(p * q + V((cos(a) * 2, sin(a) * 2, 0))) + amp * .5 * noise.noise(p * q * 2.7 + V((0, cos(a) * 3, sin(a) * 3))))
        return p + (s * cos(a) + o * sin(a)) * k
    m.grid(f, nu, n, mats, cap=(True, True))

@part('r_boa_chest', 1800)                               # T = feathers, U = a few lighter feathers
def _(m):
    P = [(-.120, .215, .940), (-.135, .214, 1.120), (-.150, .200, 1.300), (-.160, .120, 1.440), (-.150, .010, 1.505), (-.090, -.110, 1.500), (0, -.140, 1.495),
         (.090, -.110, 1.500), (.150, .010, 1.505), (.160, .120, 1.440), (.150, .200, 1.300), (.135, .214, 1.120), (.120, .215, .940)]
    fluff(m, P, .034, lambda i, j: 'U~plain' if (i * 7 + j * 13) % 17 in (0, 5) else 'T~plain', 10, 7, .38, 38)


# ====================================================================== earrings (head frame, both ears): the lobe is at about (±.222, -.014, -.046), as w_acc15
LOBE = V((.221, -.014, -.046))
def ears():
    for s in (-1, 1):
        yield s, V((s * LOBE.x, LOBE.y, LOBE.z))

def side_gem(m, p, s, r, mat, setting, seg=8):
    """a cut stone on the outside of the lobe, looking sideways"""
    with m.at(p.x, p.y, p.z, rz=-s * pi / 2):
        gem(m, 0, 0, 0, r, mat, seg, setting)

@part('r_studs_head', 900)                               # T = diamond (white), U = the setting
def _(m):
    for s, p in ears():
        side_gem(m, p + V((s * .003, 0, 0)), s, .0090, 'TS', 'U~metal', 8)
        with m.at(p.x + s * .004, p.y, p.z, rz=-s * pi / 2):
            for a in (.4, 2.0, 3.6, 5.2):
                m.tube([(cos(a) * .0085, -.002, sin(a) * .0085), (cos(a) * .0078, .006, sin(a) * .0078)], .0012, 'U~metal', 3, 1)

@part('r_drops_head', 1600)                              # T = gold, U = the hanging stone
def _(m):
    for s, p in ears():
        q = p + V((s * .004, 0, 0))
        side_gem(m, q, s, .0055, 'US', 'TM', 6)
        m.tube([q + V((0, 0, -.006)), q + V((s * .001, 0, -.018))], .0016, 'TM', 4, 1)
        c = q + V((s * .002, 0, -.024))
        m.torus(c.x, c.y, c.z, .0040, .0013, 'TM', 8, 4, axis='y')
        d = c + V((0, 0, -.006))
        old, m.facets = m.facets, True
        m.lathe([(.0001, -.044), (.0095, -.034), (.0125, -.024), (.0110, -.014), (.0070, -.006), (.0001, .0)], 'US', 8, d.x, d.y, d.z)
        m.facets = old
        m.lathe([(.0098, -.017), (.0112, -.013), (.0080, -.005), (.0030, .001), (.0001, .002)], 'TM', 10, d.x, d.y, d.z)
        m.ball(d.x, d.y, d.z - .046, .0030, 'TM', 0)

@part('r_stars_head', 1400)                              # T = gold stars, U = little stones
def _(m):
    for s, p in ears():
        q = p + V((s * .004, 0, 0))
        with m.at(q.x, q.y, q.z, rz=-s * pi / 2):
            m.prism(star(0, 0, .009, .45), .004, 'TM')
            m.lathe_y(0, .0025, 0, [(.0028, 0), (.0001, .002)], 'US', 6)
        m.tube([q + V((0, 0, -.008)), q + V((s * .001, .001, -.024))], .0013, 'TM', 4, 1)
        with m.at(q.x + s * .002, q.y + .002, q.z - .040, rz=-s * pi / 2):
            m.prism(star(0, 0, .018, .45, 5, .1), .005, 'TM')
            m.lathe_y(0, .003, 0, [(.0055, 0), (.0050, .001), (.0001, .003)], 'US', 8)
            m.light = .25; m.prism(star(0, 0, .010, .45, 5, .1), .002, 'TM', 0, .0035, 0); m.light = 0

@part('r_pearlears_head', 1200)                          # T = pearls (gloss), U = gold cap
def _(m):
    for s, p in ears():
        q = p + V((s * .004, 0, 0))
        side_gem(m, q, s, .0040, 'S#fdfaf3', 'U~metal', 6)
        m.tube([q + V((0, 0, -.004)), q + V((s * .0008, 0, -.014))], .0014, 'U~metal', 4, 1)
        m.lathe([(.0001, -.004), (.0062, -.002), (.0050, .002), (.0001, .003)], 'U~metal', 10, q.x + s * .0008, q.y, q.z - .015)
        m.ball(q.x + s * .0008, q.y, q.z - .027, .0118, 'TS', 1)

@part('r_feathers_head', 1700)                           # T = feathers, U = beads, a silver hook
def _(m):
    for s, p in ears():
        q = p + V((s * .004, 0, 0))
        m.tube([q + V((-s * .003, .004, .006)), q + V((s * .003, .002, .010)), q + V((s * .006, 0, -.004)), q + V((s * .005, 0, -.016))], .0012, STEEL, 4, 2)
        b = q + V((s * .006, 0, -.024))
        bead(m, b, .0068, 'U~plain', 8)
        bead(m, b + V((0, 0, -.013)), .0045, 'U~plain', 6)
        for k, (dx, l, w) in enumerate(((-.010, .110, .030), (0, .128, .034), (.010, .100, .028))):
            feather(m, b + V((s * .002, dx * .5, -.018)), (s * .12, dx * 2.2, -1), (s * 1, .15, 0), l, w, 'T~plain', .10, True)
        m.ball(b.x, b.y, b.z - .020, .0040, STEEL, 0)


# ====================================================================== gloves and wrists (fore frame: elbow at the origin, the right hand; the left one is the mirror)
@part('r_operagloves_fore', 1200)                        # T = satin glove up over the elbow, U = a pearl button at the wrist
def _(m):
    hand(m, .0032, 'T~plain', tris=620)
    m.light = -.10
    m.tube([V((cos(TAU * i / 18) * .0468, -.012 + sin(TAU * i / 18) * .0478, .028)) for i in range(18)], .0030, 'T~plain', 4, 1, closed=True, soft=False)
    m.light = 0
    m.ball(-.026, .030, -.248, .0042, 'US', 0)
    m.light = -.3; m.tube([V((-.030, .028, -.262)), V((-.031, .030, -.236))], .0010, 'T~plain', 3, 1); m.light = 0

@part('r_lacegloves_fore', 1200)                         # T = sheer lace glove to mid forearm, U = ruffled cuff
def _(m):
    hand(m, .0026, 'T~plain', top=-.170, tris=560)
    def ruff(u, v):
        a = TAU * u
        k = v
        w = .040 + .012 * k + .004 * sin(a * 14) * k
        return V((cos(a) * w, .004 + sin(a) * w * 1.05, -.172 + .026 * k))
    m.grid(ruff, 56, 2, 'U~plain', closed=True)
    m.grid(lambda u, v: ruff(1 - u, v) - V((0, 0, .0015)), 56, 2, 'U~plain', closed=True)
    m.tube([V((cos(TAU * i / 20) * .0365, .004 + sin(TAU * i / 20) * .0385, -.176)) for i in range(20)], .0028, 'U~plain', 4, 1, closed=True, soft=False)

@part('r_mittens_fore', 1100)                            # T = knitted mitten, U = fluffy cuff
def _(m):
    def mit(q):
        q.tube([(0, .010, -.250), (0, .010, -.285)], [.030, .033], 'T~cloth', 10, 1)
        q.ball(.002, .010, -.305, .043, 'T~cloth', 2, .58, .95, 1.0)
        q.skin([[(x + sgn(cos(TAU * i / 8), .8) * w, y + sgn(sin(TAU * i / 8), .8) * d, z) for i in range(8)] for z, w, d, x, y in
                ((-.310, .022, .043, .002, .010), (-.345, .022, .044, .000, .008), (-.372, .020, .040, -.008, .007), (-.390, .014, .028, -.018, .007), (-.396, .006, .012, -.024, .007))], 'T~cloth', 1)
        q.tube([V((-.004, .030, -.270)), V((-.012, .055, -.292)), V((-.019, .064, -.318)), V((-.022, .060, -.340))], [.016, .016, .0145, .010], 'T~cloth', 8, 2)
        outward(q.bm)
    m.fuse(mit, 'T~cloth', .0060, 4, 640)
    t = m.surface()
    for k in range(5):                                   # knitted ridges on the back
        m.light = -.18
        m.strip(t, [V((.04, .036, -.300 - .016 * k)), V((.04, .010, -.302 - .016 * k)), V((.04, -.020, -.300 - .016 * k))], .0040, 'T~cloth', .0015, 3, 1, toward=(-1, 0, 0))
        m.light = 0
    fur(m, lambda u: (cos(TAU * u) * .040, .008 + sin(TAU * u) * .042, -.238), .014, 'U~plain', 36, 7, .30, 40, 1.15)

@part('r_bracelets_fore', 900)                           # bangles round the wrist: T = gold (metal), U = enamel
def _(m):
    for k, (z, r, w, mat, tilt) in enumerate(((-.212, .0375, .0042, 'TM', .10), (-.224, .0385, .0050, 'US', -.08), (-.236, .0380, .0034, 'TM', .14), (-.247, .0372, .0046, 'TM', -.05))):
        with m.at(.002, .008, z, ry=tilt, rx=tilt * .5):
            m.torus(0, 0, 0, r, w, mat, 22, 6)
    with m.at(.040, .008, -.262):
        m.prism(heart(0, 0, .011, 14), .0035, 'TM')
    m.tube([V((.039, .008, -.232)), V((.041, .008, -.252))], .0010, 'TM', 3, 1)

@part('r_watch_fore', 900)                               # T = case (chrome), U = strap
def _(m):
    def band(u, k, d=0.0):
        a = TAU * u
        return V((cos(a) * (.0330 + d), .010 + sin(a) * (.0350 + d), -.232 + .018 * (k - .5)))
    wall(m, lambda u, k: band(u, k) + V((cos(TAU * u), sin(TAU * u), 0)) * .0012 * sin(pi * k), .004, 28, 'U~plain', 2)
    m.light = -.25
    for k in (.08, .92):
        m.tube([band(i / 28, k, .0010) for i in range(28)], .0009, 'U~plain', 3, 1, closed=True, soft=False)
    m.light = 0
    with m.at(.036, .010, -.232, rz=-pi / 2):
        m.lathe_y(0, 0, 0, [(.0165, -.002), (.0172, .003), (.0160, .007), (.0140, .0085)], 'TM', 24)
        m.lathe_y(0, .0080, 0, [(.0138, 0), (.0001, .0006)], 'S#f8fafc', 20)
        m.lathe_y(0, .0090, 0, [(.0138, 0), (.0001, .0018)], 'W#cfe8ff', 16)
        for a in range(12):
            q = TAU * a / 12
            m.box(cos(q) * .0115, .0086, sin(q) * .0115, .0016 if a % 3 else .0024, .0006, .0012 if a % 3 else .0024, 'S#1b1d24', rz=0, ry=-q)
        m.box(.0032, .0089, .0, .0070, .0006, .0012, 'S#1b1d24')
        m.box(0, .0091, .0045, .0010, .0006, .0090, 'S#1b1d24')
        m.cyl(.0180, .004, 0, .0024, .004, 'TM', 8, axis='x')
        for z in (-1, 1):
            m.box(0, .002, z * .0175, .016, .006, .006, 'TM', .0015)

@part('r_sportgloves_fore', 1200)                        # fingerless sport gloves: T = leather, U = knuckle pad and strap
def _(m):
    hand(m, .0034, 'T~plain', top=-.215, reach=.55, tris=520)
    m.box(.026, .016, -.336, .010, .060, .022, 'U~plain', .004)
    def strap(u, k):
        a = TAU * u
        return V((cos(a) * (.0335 + .002 * sin(pi * k)), .010 + sin(a) * (.0355 + .002 * sin(pi * k)), -.258 + .018 * k))
    wall(m, strap, .004, 26, 'U~plain', 2)
    with m.at(.037, .010, -.249, rz=-pi / 2):
        m.box(0, .001, 0, .022, .004, .014, 'U~plain', .002)
    m.light = -.2
    m.tube([V((cos(TAU * i / 20) * .0335, .010 + sin(TAU * i / 20) * .0355, -.213)) for i in range(20)], .0028, 'T~plain', 4, 1, closed=True, soft=False)
    m.light = 0
