"""Small modelling kit for the SanjivramOS game props (Blender 5.x, headless).

Conventions: 1 unit = 1 metre, Z up, origin on the ground at Z = 0, front of the model faces +Y.
The exporter turns that into the games' space: Y up, front facing -Z.

Material names tell the game what may be recoloured:
  T_...  main tint (the game passes the colour)       U_...  second tint
  G_...  glows (drawn at full brightness)             GT_... glows in the main tint

Surfaces: '#hex' painted, 'S#hex' polished paint, 'R#hex' rubber / cloth / leaves, 'M#hex' metal, 'C#hex' chrome, 'W#hex' glass.
A surface pattern can be added with '~': '#8a5a33~wood', '#888888~stone'. Without it surface() picks one from the colour and the pack.
Shapes are rounded here, not in the prop scripts: a circle asked for with 7 or more sides is made smooth, boxes get a small bevel,
round lumps get coherent bumps. finish() then bakes the shading (dark creases, bright worn edges) into the attribute _SHADE and where paint wears off or dirt collects into _EDGE.
"""
import bpy, bmesh, math, random, colorsys
from mathutils import Matrix, Vector, noise
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

TAU = math.tau
METAL = {'#c7ccd6', '#d7dbe3', '#8b909c', '#94a3b8', '#9ca3af', '#cbd5e1', '#e5e7eb', '#6b7280', '#5b606c', '#a1a1aa', '#d1d5db'}
MODELS = {}          # name -> (pack, object)
TODO = {}            # name -> (pack, builder)
FN = {}              # name -> the function that sculpts it, to use it again under another name


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


SURFACES = {'plain': 0, 'woodx': 1, 'woody': 2, 'woodz': 3, 'stone': 4, 'bark': 5, 'leaf': 6, 'metal': 7, 'cloth': 8, 'brick': 9, 'shingle': 10, 'snow': 11,
            'planks': 12, 'tiles': 13, 'panel': 14, 'paper': 15, 'grass': 16, 'soil': 17, 'road': 18, 'ice': 19, 'sand': 20, 'slab': 21, 'paint': 0}
OVERRIDE = {}        # model name -> {'#hex' or '*': surface}: corrections to what surface() would pick

def surface(kind, colour, pack, name):
    """which pattern a material gets when the prop script does not say (see SURF_FS in gl3d.js)"""
    o = OVERRIDE.get(name, {})
    if colour in o or '*' in o:
        return o.get(colour, o.get('*'))
    h, s, v = colorsys.rgb_to_hsv(*[int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    h *= 360
    if kind in ('gloss', 'glass', 'chrome', 'glow'):
        return 'plain'
    if kind == 'metal':
        return 'metal'
    if kind == 'matt':
        return 'leaf' if pack == 'nature' and 60 < h < 175 and s > 0.2 else 'cloth'
    if 14 <= h <= 44 and s > 0.28 and v < 0.86 and pack != 'cars':
        return 'wood'
    if pack == 'nature':
        return 'leaf' if 60 < h < 175 and s > 0.2 else 'snow' if v > 0.88 and s < 0.12 else 'stone' if s < 0.3 else 'plain'
    if pack == 'built' and s < 0.16 and v < 0.9:
        return 'stone'
    return 'plain'

def material(name, colour, rough=0.7, metal=0.0, surf='plain'):
    key = f'{name}|{colour}|{surf}'
    m = bpy.data.materials.get(key)
    if m:
        return m
    m = bpy.data.materials.new(key)
    if hasattr(m, 'use_nodes') and not m.use_nodes:
        m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = (*srgb(colour), 1)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if name.startswith('G'):
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = 1.0
    m.diffuse_color = c
    m['surf'] = SURFACES[surf]
    return m


def smooth_seg(seg, r):
    """7 or more sides means 'round': give it enough sides for its size. 3 to 6 sides are meant to be seen."""
    if seg < 7 or r < 0.02:
        return seg
    return max(seg, 10 if r < 0.04 else 14 if r < 0.09 else 20 if r < 0.25 else 28 if r < 0.8 else 36)


class Model:
    """Collects parts in one bmesh; every part gets a material slot."""

    def __init__(self, seed=1, pack='', name=''):
        self.pack, self.name = pack, name
        self.bm = bmesh.new()
        self.tones, self.crowns = self.bm.verts.layers.float.new('tone'), self.bm.verts.layers.float_vector.new('crown')
        self.tone = 0.0          # > 0: every part gets its own brightness, up to this much lighter or darker (planks, leaves, stones)
        self.light = 0.0         # makes the next parts lighter (> 0) or darker, for petals in the shade, soot, ...
        self.mats = []
        self.rnd = random.Random(seed)
        self.stack = [Matrix.Identity(4)]
        self.facets = False      # True: circles keep the number of sides asked for (cut gems)
        self.whole = False       # True: long flat sides stay in one piece
        self.sharp = False       # True: no automatic bevels (many small copies, budget)

    # -- materials ('#hex' = plain, 'T', 'U', 'G#hex', 'GT', 'M#hex' = metal)
    def slot(self, spec, along=None):
        """along: the direction a wooden part runs in (Blender axes)"""
        spec, _, surf = spec.partition('~')
        def pick(kind, colour='#ffffff'):
            k = surf or surface(kind, colour, self.pack, self.name)
            if k == 'wood':
                a = [abs(v) for v in (along or (0, 0, 1))]
                k = ('woodx', 'woodz', 'woody')[a.index(max(a))]      # Blender y is the games' z
            return k
        if spec == 'TS':                               # tinted, polished like car paint
            m = material('T_gloss', '#ffffff', 0.08, 0, surf or 'plain')
        elif spec == 'TM':                             # tinted metal: coins, trophies
            m = material('T_metal', '#ffffff', 0.22, 1.0, surf or 'plain')
        elif spec == 'US':
            m = material('U_gloss', '#ffffff', 0.1, 0, surf or 'plain')
        elif spec in ('T', 'U') and surf == 'cloth':   # tinted cloth has no shine
            m = material(spec + '_cloth', '#ffffff', 0.95, 0, 'cloth')
        elif spec in ('TR', 'UR'):                     # tinted, matt: skin, bristles
            m = material(spec[0] + '_matt', '#ffffff', 0.72, 0, surf or 'plain')
        elif spec == 'T':
            m = material('T_main', '#ffffff', 0.4, 0, pick('tint') if surf else 'plain')
        elif spec == 'U':
            m = material('U_second', '#ffffff', 0.5, 0, pick('tint') if surf else 'plain')
        elif spec == 'GT':
            m = material('GT_main', '#ffffff')
        elif spec.startswith('G#'):
            m = material('G_glow', spec[1:])
        elif spec.startswith('M#'):
            m = material('metal', spec[1:], 0.4, 1.0, pick('metal', spec[1:]))
        elif spec.startswith('C#'):
            m = material('chrome', spec[1:], 0.1, 1.0, surf or 'plain')
        elif spec.startswith('S#'):
            m = material('gloss', spec[1:], 0.12, 0, surf or 'plain')
        elif spec.startswith('W#'):
            m = material('glass', spec[1:], 0.02)
        elif spec.startswith('R#'):
            m = material('matt', spec[1:], 1.0, 0, pick('matt', spec[1:]))
        elif self.pack in ('cars', 'items', 'life', 'guns', 'tools') and spec in METAL:
            m = material('metal', spec, 0.35, 1.0, pick('metal', spec))
        elif spec == '#182231':
            m = material('glass', spec, 0.02)
        else:
            m = material('paint', spec, 0.72, 0, pick('paint', spec))
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _add(self, tmp, mat, bevel=0, seg=1, along=None):
        if bevel:
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        s = self.slot(mat, (self.stack[-1].to_3x3() @ Vector(along))[:] if along else None)
        tmp.transform(self.stack[-1])
        bmesh.ops.recalc_face_normals(tmp, faces=list(tmp.faces))
        off, tone = {}, self.shift()
        for v in tmp.verts:
            off[v] = self.bm.verts.new(v.co)
            off[v][self.tones] = tone
        for f in tmp.faces:
            try:
                n = self.bm.faces.new([off[v] for v in f.verts])
                n.material_index = s
                n.smooth = True
            except ValueError:
                pass
        tmp.free()
        return self

    def shift(self):
        return self.light + (self.rnd.uniform(-self.tone, self.tone) if self.tone else 0.0)

    # -- transforms: with m.at(x, y, z, rz=...): ...
    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1, sx=1, sy=1, sz=1):
        self._next = self.stack[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((s * sx, s * sy, s * sz, 1))
        return self

    def __enter__(self):
        self.stack.append(self._next)
        return self

    def __exit__(self, *a):
        self.stack.pop()

    # -- parts. box: centre x, y and BOTTOM z
    def box(self, x, y, z, w, d, h, mat, bevel=0.0, seg=1, taper=1.0, rz=0.0, rx=0.0, ry=0.0):
        if not bevel and min(w, d, h) > 0.05 and not self.sharp:
            bevel = min(0.02 + 0.02 * min(w, d, h), 0.12 * min(w, d, h))
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            k = taper if v.co.z > 0 else 1
            v.co = Vector((v.co.x * w * k, v.co.y * d * k, v.co.z * h))
        b = min(bevel, w * 0.45, d * 0.45, h * 0.45)
        if b:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=b, segments=max(seg, 2) if b > 0.03 and not self.sharp else seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        t.transform(Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X'))
        long = [1.0 if v == max(w, d, h) else 0.0 for v in (w, d, h)]
        return self._add(t, mat, along=(Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X') @ Vector(long))[:])

    def cyl(self, x, y, z, r, h, mat, seg=8, r2=None, axis='z', bevel=0.0, turn=0.0):
        """axis z: stands on z. axis x / y: lies centred on (x, y, z)."""
        seg = smooth_seg(seg, max(r, r2 or 0))
        if not bevel and seg >= 10 and min(r, h) > 0.05 and not self.sharp and (r2 is None or r2 > 0.03):
            bevel = 0.1 * min(r, h, 0.6)
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else max(r2, 1e-4), depth=h)
        if bevel:
            es = [e for e in t.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
            bmesh.ops.bevel(t, geom=es, offset=min(bevel, h * 0.45, r * 0.45), segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.remove_doubles(t, verts=list(t.verts), dist=1e-3)
        m = Matrix.Rotation(turn, 4, 'Z')
        if axis == 'z':
            m = Matrix.Translation((x, y, z + h / 2)) @ m
        elif axis == 'x':
            m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ m
        else:
            m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-math.pi / 2, 4, 'X') @ m
        t.transform(m)
        return self._add(t, mat, along={'x': (1, 0, 0), 'y': (0, 1, 0)}.get(axis, (0, 0, 1)))

    def cone(self, x, y, z, r, h, mat, seg=8, turn=0.0):
        return self.cyl(x, y, z, r, h, mat, seg, 0, turn=turn)

    def ball(self, x, y, z, r, mat, sub=1, sx=1, sy=1, sz=1, rough=0.0, flat=False):
        """icosphere centred on (x, y, z); rough = coherent bumps (rocks, leaves)"""
        sub = min(sub + 1, 3 if r > 0.12 else 2)
        off = Vector((self.rnd.random() * 50, self.rnd.random() * 50, self.rnd.random() * 50))
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=sub, radius=r)
        for v in t.verts:
            q = v.co / r
            k = 1 + (noise.noise(q * 1.5 + off) * 1.5 + noise.noise(q * 4 + off) * 0.55) * rough if rough else 1
            v.co = Vector((v.co.x * sx * k, v.co.y * sy * k, v.co.z * sz * k))
        if flat:                                       # cut off below the ground
            for v in t.verts:
                v.co.z = max(v.co.z, -z)
        t.transform(Matrix.Translation((x, y, z)))
        return self._add(t, mat)

    def torus(self, x, y, z, r, w, mat, seg=12, ring=6, axis='z', arc=TAU):
        seg = max(smooth_seg(seg, r), 8) if arc >= TAU - 1e-4 else seg
        ring = max(ring, 8) if w > 0.05 else ring
        t = bmesh.new()
        rows = []
        full = arc >= TAU - 1e-4
        n = seg if full else seg + 1
        for i in range(n):
            a = arc * i / seg
            rows.append([t.verts.new(((r + math.cos(b) * w) * math.cos(a), (r + math.cos(b) * w) * math.sin(a), math.sin(b) * w)) for b in (TAU * k / ring for k in range(ring))])
        for i in range(seg):
            p, q = rows[i], rows[(i + 1) % n]
            for k in range(ring):
                t.faces.new((p[k], q[k], q[(k + 1) % ring], p[(k + 1) % ring]))
        if not full:
            t.faces.new(rows[0]); t.faces.new(rows[-1])
        rot = {'z': Matrix.Identity(4), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
        t.transform(Matrix.Translation((x, y, z)) @ rot)
        return self._add(t, mat)

    def prism(self, pts, depth, mat, x=0, y=0, z=0, bevel=0.0):
        """outline in the XZ plane (list of (x, z)), extruded along Y and centred on y"""
        t = bmesh.new()
        a = [t.verts.new((px, -depth / 2, pz)) for px, pz in pts]
        b = [t.verts.new((px, depth / 2, pz)) for px, pz in pts]
        t.faces.new(a); t.faces.new(b)
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            t.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(t, faces=list(t.faces))
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=bevel, segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
        t.transform(Matrix.Translation((x, y, z)))
        return self._add(t, mat)

    def loft(self, sections, mat, cap=True, soft=True):
        """rings along Y: [(y, [(x, z), ...]), ...] with the same number of points in each ring.
        soft: corners are rounded, the shape curves from ring to ring and the ends are rolled in, like pressed sheet metal"""
        if soft and len(sections) > 2 and len(sections[0][1]) <= 8:
            def cut(ring):
                out, n = [], len(ring)
                for k in range(n):
                    (ax, az), (px, pz), (bx, bz) = ring[k - 1], ring[k], ring[(k + 1) % n]
                    for (qx, qz) in ((ax, az), (bx, bz)):
                        f = min(0.3, 0.09 / max(1e-6, math.hypot(qx - px, qz - pz)))
                        out.append((px + (qx - px) * f, pz + (qz - pz) * f))
                return out
            R = [(y, cut(r)) for y, r in sections]
            fine = []
            for i in range(len(R) - 1):
                p0, p1, p2, p3 = R[max(0, i - 1)], R[i], R[i + 1], R[min(len(R) - 1, i + 2)]
                fine.append(p1)
                mid = [tuple((-a[c] + 9 * b1[c] + 9 * b2[c] - d[c]) / 16 for c in (0, 1)) for a, b1, b2, d in zip(p0[1], p1[1], p2[1], p3[1])]
                if abs(p2[0] - p1[0]) > 0.25:
                    fine.append(((p1[0] + p2[0]) / 2, mid))
            fine.append(R[-1])
            def roll(end, nxt):
                y, r = end
                cx, cz = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
                d = min(0.06, abs(nxt[0] - y) * 0.3) * (1 if nxt[0] > y else -1)
                return (y, [(cx + (px - cx) * 0.86, cz + (pz - cz) * 0.86) for px, pz in r]), (y + d, r)
            a, b = roll(fine[0], fine[1])
            c, d = roll(fine[-1], fine[-2])
            sections = [a, b] + fine[1:-1] + [d, c]
        t = bmesh.new()
        rows = [[t.verts.new((px, y, pz)) for px, pz in ring] for y, ring in sections]
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for k in range(n):
                t.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        if cap:
            t.faces.new(rows[0]); t.faces.new(rows[-1])
        return self._add(t, mat)

    def raw(self, verts, faces, mat, both=False):
        """triangles exactly as given; both = seen from both sides (leaves)"""
        s = self.slot(mat)
        vs, tone = [self.stack[-1] @ Vector(v) for v in verts], self.shift()
        for turned in ((False, True) if both else (False,)):
            nv = [self.bm.verts.new(v) for v in vs]
            for v in nv:
                v[self.tones] = tone
            for f in faces:
                g = self.bm.faces.new([nv[i] for i in (reversed(f) if turned else f)])
                g.material_index = s
                g.smooth = True
        return self

    def tufts(self, x, y, z, r, mats, sub=2, sz=0.85, out=0.34, rough=0.12):
        """a crown of leaves: a lumpy ball whose every facet grows into a small tuft; mats are mixed at random"""
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
        off = Vector((self.rnd.random() * 50, self.rnd.random() * 50, 3))
        edge = 2.0 / (2 ** sub) * r
        first = len(self.bm.verts)
        for v in t.verts:
            v.co *= r * (1 + noise.noise(v.co * 1.7 + off) * rough * 1.8)
        for f in list(t.faces):
            c, n = f.calc_center_median(), f.calc_center_median().normalized()
            tip = c + (n + Vector((self.rnd.uniform(-.5, .5), self.rnd.uniform(-.5, .5), self.rnd.uniform(-.55, .15)))) * edge * out * self.rnd.uniform(0.7, 1.5)
            pts = [v.co.copy() for v in f.verts] + [tip]
            pts = [(x + p.x, y + p.y, z + p.z * sz) for p in pts]
            self.raw(pts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], mats[self.rnd.randrange(len(mats))])
        t.free()
        mid = self.stack[-1] @ Vector((x, y, z - r * sz * 0.25))
        return self._crown(first, mid)

    def _crown(self, first, mid):
        """leaves are lit as one soft crown, not as single facets"""
        self.bm.verts.ensure_lookup_table()
        for i in range(first, len(self.bm.verts)):
            v = self.bm.verts[i]
            v[self.crowns] = (v.co - mid).normalized()
        return self

    def leaf(self, p, t, n, size, wide, mat, fold=0.2, both=False, tip=0.45):
        """one leaf: from p along t, its face towards n, folded along the middle"""
        p, t, n = Vector(p), Vector(t).normalized(), Vector(n)
        side = t.cross(n).normalized()
        n = side.cross(t)
        q = p + t * size * tip - n * wide * fold
        return self.raw([p, q + side * wide / 2, p + t * size, q - side * wide / 2], [(0, 1, 2), (0, 2, 3)], mat, both)

    def foliage(self, x, y, z, r, mats, n=120, size=0.34, wide=0.5, sz=0.85, droop=0.45, core=None, sub=1, rough=0.12):
        """a crown of single leaves around a dark lumpy core; mats go from the shaded bottom to the sunny top"""
        first, off = len(self.bm.verts), Vector((self.rnd.random() * 50, self.rnd.random() * 50, 3))
        lump = lambda d: 1 + noise.noise(d * 1.7 + off) * rough * 1.8
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
        for v in t.verts:
            v.co *= r * 0.9 * lump(v.co)
            v.co = Vector((x + v.co.x, y + v.co.y, z + v.co.z * sz))
        t_verts = range(len(t.verts))
        self._add(t, core or mats[0])
        for i in range(n):
            h = 1 - 2 * (i + 0.5) / n
            a, k = i * 2.399963 + self.rnd.uniform(-.25, .25), math.sqrt(max(0, 1 - h * h))
            d = Vector((k * math.cos(a), k * math.sin(a), h))
            face = (d + Vector((self.rnd.uniform(-.45, .45), self.rnd.uniform(-.45, .45), self.rnd.uniform(-.1, .5)))).normalized()
            run = Vector((self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1), self.rnd.uniform(-.6, .6) - droop * 2)) + d * 0.7
            run = (run - face * run.dot(face)).normalized()
            g = size * self.rnd.uniform(0.75, 1.3)
            c = Vector((x + d.x * r, y + d.y * r, z + d.z * r * sz)) * 1.0
            c = Vector((x, y, z)) + (c - Vector((x, y, z))) * lump(d) * self.rnd.uniform(0.86, 1.02)
            pick = min(len(mats) - 1, max(0, int((d.z * 0.5 + 0.5) * len(mats) * 0.8 + self.rnd.uniform(-.7, 1.0))))
            self.leaf(c - run * g * 0.4, run, face, g, g * wide, mats[pick])
        self._crown(first, self.stack[-1] @ Vector((x, y, z - r * sz * 0.25)))
        base, high = self.stack[-1] @ Vector((x, y, z)), (self.stack[-1].to_3x3() @ Vector((0, 0, r * sz))).length
        for i in range(first, len(self.bm.verts)):
            v = self.bm.verts[i]
            v[self.tones] += 0.17 * max(-1, min(1, (v.co.z - base.z) / high)) - (0.20 if i < first + len(t_verts) else 0)
        return self

    def grid(self, f, nu, nv, mat, closed=True, cap=(False, False), along=None):
        """a surface from f(u, v) -> point: u 0..1 runs round (counter-clockwise from above), v 0..1 goes up. mat: a material or a function (i, j) -> material"""
        t = bmesh.new()
        rows = [[t.verts.new(self.stack[-1] @ Vector(f(i / nu, j / nv))) for i in range(nu if closed else nu + 1)] for j in range(nv + 1)]
        turn = self.stack[-1].to_3x3()
        ids = {}
        def slot(i, j):
            k = mat(i, j) if callable(mat) else mat
            if k not in ids:
                ids[k] = self.slot(k, (turn @ Vector(along))[:] if along else None)
            return ids[k]
        flip = turn.determinant() < 0
        def face(vs, s):
            g = t.faces.new(list(reversed(vs)) if flip else vs)
            g.material_index = s
        for j in range(nv):
            a, b = rows[j], rows[j + 1]
            for i in range(nu):
                k = (i + 1) % nu if closed else i + 1
                if callable(mat) and mat(i, j) is None:        # a hole: openings of hoods and helmets
                    continue
                face([a[i], a[k], b[k], b[i]], slot(i, j))
        if cap[0]:
            face(list(reversed(rows[0])), slot(0, 0))
        if cap[1]:
            face(rows[-1], slot(0, nv - 1))
        bmesh.ops.remove_doubles(t, verts=list(t.verts), dist=1e-5)
        off, tone = {}, self.shift()
        for v in t.verts:
            off[v] = self.bm.verts.new(v.co)
            off[v][self.tones] = tone
        for g in t.faces:
            try:
                n = self.bm.faces.new([off[v] for v in g.verts])
                n.material_index, n.smooth = g.material_index, True
            except ValueError:
                pass
        t.free()
        return self

    def boulder(self, x, y, z, rx, ry, rz, mat, tris=400, cuts=16, rough=0.10, cap=None, lift=0.05, slope=0.62, turn=0.0, foot=0.0, pits=(), pit_mat=None):
        """a chiselled rock (centre x, y, z; half sizes rx, ry, rz). cap: snow, moss or grass lying on its upper sides;
        foot: how much wider it stands on the ground; pits: craters [(direction, size), ...]"""
        t, off = bmesh.new(), Vector((self.rnd.random() * 90, self.rnd.random() * 90, self.rnd.random() * 90))
        level = 5 if pits else 4 if tris > 60 else 3
        bmesh.ops.create_icosphere(t, subdivisions=level, radius=1)
        planes = []
        for i in range(cuts):                                   # a few big breaks, many small ones
            d = Vector((self.rnd.gauss(0, 1), self.rnd.gauss(0, 1), self.rnd.gauss(0, 0.8))).normalized()
            planes.append((d, self.rnd.uniform(0.62, 0.80) if i < cuts // 3 + 1 else self.rnd.uniform(0.80, 0.93)))
        holes = [(Vector(d).normalized(), k) for d, k in pits]
        for v in t.verts:
            at = v.co.copy()
            for d, k in planes:
                v.co -= d * max(0.0, v.co.dot(d) - k)
            v.co *= 1 + noise.noise(v.co * 2.2 + off) * rough + noise.noise(v.co * 6 + off) * rough * 0.4 + noise.noise(v.co * 13 + off) * rough * 0.18
            for d, k in holes:
                e = at.angle(d) / k
                if e < 1.5:
                    v.co -= at * k * (0.42 * (1 - (e / 0.92) ** 2) if e < 0.92 else -0.13 * max(0.0, 1 - abs(e - 1.08) / 0.4))
        me = bpy.data.meshes.new('rock')
        top = max(v.co.length for v in t.verts)
        for v in t.verts:
            k = 1 + foot * max(0.0, -v.co.z)
            v.co = Vector((v.co.x * rx * k, v.co.y * ry * k, v.co.z * rz)) * (1 / top)
        t.to_mesh(me)
        n = len(t.faces)
        t.free()
        out = self._run(me, ('DECIMATE', {'ratio': min(1, tris / n)}))
        bpy.data.meshes.remove(me)
        out.materials.clear()
        out.materials.append(self._mat(mat))
        if holes and pit_mat:
            out.materials.append(self._mat(pit_mat))
            for p in out.polygons:
                c = Vector((p.center.x / rx, p.center.y / ry, p.center.z / rz)).normalized()
                p.material_index = 1 if any(c.angle(d) < k * 0.80 for d, k in holes) else 0
        out.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z'))
        if cap:
            b = bmesh.new()
            b.from_mesh(out)
            b.normal_update()
            bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.z < slope or f.calc_center_median().z < z - rz * 0.2], context='FACES')
            b.normal_update()
            for v in b.verts:
                v.co += Vector((v.normal.x * 0.3, v.normal.y * 0.3, 1)) * (lift * 0.12 if v.is_boundary else lift * self.rnd.uniform(0.8, 1.5))
            c = bpy.data.meshes.new('cap')
            b.to_mesh(c)
            b.free()
            c.materials.append(self._mat(cap))
            for p in c.polygons:
                p.material_index = 0
            self._take(out)
            return self._take(c) if len(c.polygons) else self
        return self._take(out)

    def decal(self, tree, o, u, v, pts, mat, lift=0.008, fine=0):
        """a flat outline [(u, v), ...] (counter-clockwise seen from outside) thrown along u x v backwards onto a surface:
        faces, signs, marks. fine: longest edge, so the mark follows round or ribbed surfaces"""
        o, u, v = Vector(o), Vector(u), Vector(v)
        out = u.cross(v).normalized()
        t = bmesh.new()
        f = t.faces.new([t.verts.new((a, b, 0)) for a, b in pts])
        f.normal_update()                              # without a normal the notches of stars, hearts and letters get filled in
        bmesh.ops.triangulate(t, faces=[f], ngon_method='EAR_CLIP')
        for _ in range(5 if fine else 0):
            long = [e for e in t.edges if e.calc_length() > fine]
            if not long:
                break
            bmesh.ops.subdivide_edges(t, edges=long, cuts=1)
            bmesh.ops.triangulate(t, faces=[f for f in t.faces if len(f.verts) > 3], quad_method='SHORT_EDGE')
            bmesh.ops.beautify_fill(t, faces=list(t.faces), edges=[e for e in t.edges if not e.is_boundary])
        t.normal_update()
        t.verts.index_update()
        spots = []
        for w in t.verts:
            p = o + u * w.co.x + v * w.co.y
            hit = tree.ray_cast(p + out * 3, -out)
            spots.append((hit[0] + hit[1] * lift * (1 if hit[1].dot(out) > 0 else -1)) if hit[0] else p)
        faces = [[w.index for w in (f.verts if f.normal.z > 0 else reversed(f.verts))] for f in t.faces]
        t.free()
        return self.raw(spots, faces, mat)

    def studs(self, pts, r, mat, axis='y', out=-1, h=None, seg=6):
        """bolt heads and nails: little domes on a side that looks along axis (out = +1 / -1)"""
        h, old, self.sharp = h or r * 0.6, self.sharp, True
        turn = {'x': {'ry': out * math.pi / 2}, 'y': {'rx': -out * math.pi / 2}, 'z': {'rx': 0 if out > 0 else math.pi}}[axis]
        for p in pts:
            with self.at(*p, **turn):
                self.lathe([(r, -h * 0.2), (r, h * 0.45), (r * 0.6, h), (0.0001, h)], mat, seg)
        self.sharp = old
        return self

    def revolve_x(self, prof, mat, seg=28):
        """closed outline [(x, radius), ...] turned around the X axis: tyres and rims"""
        t = bmesh.new()
        rows = [[t.verts.new((px, pr * math.cos(TAU * k / seg), pr * math.sin(TAU * k / seg))) for px, pr in prof] for k in range(seg)]
        n = len(prof)
        for i in range(seg):
            a, b = rows[i], rows[(i + 1) % seg]
            for k in range(n):
                t.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        return self._add(t, mat)

    def lathe(self, prof, mat, seg=10, x=0, y=0, z=0):
        """profile [(radius, z), ...] turned around Z"""
        seg = seg if self.facets else smooth_seg(seg, max(r for r, _ in prof))
        t = bmesh.new()
        rows = [[t.verts.new((r * math.cos(TAU * k / seg), r * math.sin(TAU * k / seg), h)) for k in range(seg)] for r, h in prof]
        for a, b in zip(rows, rows[1:]):
            for k in range(seg):
                t.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        t.faces.new(rows[0]); t.faces.new(rows[-1])
        bmesh.ops.remove_doubles(t, verts=list(t.verts), dist=1e-4)
        bmesh.ops.dissolve_degenerate(t, edges=list(t.edges), dist=1e-5)
        t.transform(Matrix.Translation((x, y, z)))
        return self._add(t, mat)


    # -- sculpting tools
    def _mesh(self, name='tmp'):
        """this model's parts so far as a real mesh with its materials"""
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        for mt in self.mats:
            me.materials.append(mt)
        return me

    def _part(self, fn):
        m = Model(1, self.pack, self.name)
        m.rnd, m.sharp = self.rnd, self.sharp
        fn(m)
        return m

    def _take(self, me):
        """add a finished mesh, keeping its materials"""
        t = bmesh.new()
        t.from_mesh(me)
        ids = []
        for mt in me.materials:
            if mt not in self.mats:
                self.mats.append(mt)
            ids.append(self.mats.index(mt))
        t.transform(self.stack[-1])
        turn = self.stack[-1].to_3x3()
        new, tones, crowns, tone = {v: self.bm.verts.new(v.co) for v in t.verts}, t.verts.layers.float.get('tone'), t.verts.layers.float_vector.get('crown'), self.shift()
        for v, w in new.items():
            w[self.tones] = (v[tones] if tones else 0.0) + tone
            if crowns:
                d = Vector(v[crowns])
                w[self.crowns] = (turn @ d).normalized() * d.length if d.length > 1e-6 else d
        for f in t.faces:
            try:
                n = self.bm.faces.new([new[v] for v in f.verts])
                n.material_index = ids[min(f.material_index, len(ids) - 1)] if ids else 0
                n.smooth = True
            except ValueError:
                pass
        t.free()
        bpy.data.meshes.remove(me)
        return self

    @staticmethod
    def _run(me, *mods):
        """mesh with modifiers applied: ('SUBSURF', {'levels': 2}), ..."""
        ob = bpy.data.objects.new('run', me)
        bpy.context.scene.collection.objects.link(ob)
        for kind, opts in mods:
            md = ob.modifiers.new(kind, kind)
            for k, v in opts.items():
                setattr(md, k, v)
        out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        return out

    def fuse(self, fn, mat, voxel=0.03, smooth=6, tris=600):
        """melt the parts fn(m) builds into one skin: bodies of animals, heads, melting things"""
        m = self._part(fn)
        a = m._mesh()
        b = self._run(a, ('REMESH', {'mode': 'VOXEL', 'voxel_size': voxel}), ('SMOOTH', {'factor': 0.5, 'iterations': smooth}))
        n = sum(len(p.vertices) - 2 for p in b.polygons)
        c = self._run(b, ('DECIMATE', {'ratio': min(1, tris / max(1, n))}))
        c.materials.clear()
        c.materials.append(self._mat(mat))
        for p in c.polygons:
            p.material_index = 0
        # the light follows the fine skin, not the few triangles that are left of it
        tree = KDTree(len(b.vertices))
        for i, v in enumerate(b.vertices):
            tree.insert(v.co, i)
        tree.balance()
        crown = (c.attributes.get('crown') or c.attributes.new('crown', 'FLOAT_VECTOR', 'POINT')).data
        for i, v in enumerate(c.vertices):
            n = Vector()
            for _, k, d in tree.find_n(v.co, 6):
                n += Vector(b.vertices[k].normal) / (d + voxel * .5)
            crown[i].vector = n.normalized() * 2
        for x in (a, b):
            bpy.data.meshes.remove(x)
        return self._take(c)

    def _mat(self, spec):
        return self.mats[self.slot(spec)]

    def cut(self, fn, tool):
        """the parts of fn(m) with the parts of tool(m) carved out; the cut faces get the tool's material"""
        a, b = self._part(fn)._mesh('a'), self._part(tool)._mesh('b')
        t = bpy.data.objects.new('tool', b)
        bpy.context.scene.collection.objects.link(t)
        t.hide_render = True
        out = self._run(a, ('BOOLEAN', {'object': t, 'operation': 'DIFFERENCE', 'solver': 'EXACT', 'material_mode': 'TRANSFER', 'use_self': True}))
        bpy.data.objects.remove(t)
        for x in (a, b):
            bpy.data.meshes.remove(x)
        return self._take(out)

    def skin(self, rings, mat, levels=2, closed=True):
        """a smooth body through rings of points [(x, y, z), ...], all with the same number of points (subdivision surface)"""
        t = bmesh.new()
        rows = [[t.verts.new(p) for p in r] for r in rings]
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for k in range(n):
                t.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        if closed:
            t.faces.new(rows[0]); t.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(t, faces=list(t.faces))
        me = bpy.data.meshes.new('skin')
        t.to_mesh(me)
        t.free()
        out = self._run(me, ('SUBSURF', {'levels': levels, 'render_levels': levels}))
        bpy.data.meshes.remove(me)
        out.materials.clear()
        out.materials.append(self._mat(mat))
        return self._take(out)

    @staticmethod
    def curve(pts, steps=6, closed=False):
        """Catmull-Rom through the points"""
        P, out, n = [Vector(p) for p in pts], [], len(pts)
        for i in range(n if closed else n - 1):
            a, b, c, d = (P[(i + k) % n] if closed else P[max(0, min(n - 1, i + k))] for k in (-1, 0, 1, 2))
            for j in range(steps):
                t = j / steps
                out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        if not closed:
            out.append(P[-1])
        return out

    def tube(self, pts, r, mat, seg=8, steps=5, closed=False, soft=True):
        """a pipe along the points; r is a number or one radius per point"""
        C = self.curve(pts, steps, closed) if soft else [Vector(p) for p in pts]
        R = [r] * len(C) if not isinstance(r, (list, tuple)) else [r[min(len(r) - 2, int(k))] * (1 - k % 1) + r[min(len(r) - 1, int(k) + 1)] * (k % 1) if int(k) < len(r) - 1 else r[-1] for k in (i * (len(r) - 1) / (len(C) - 1) for i in range(len(C)))]
        t = bmesh.new()
        rows, side = [], None
        for i, p in enumerate(C):
            a, b = (C[i - 1], C[(i + 1) % len(C)]) if closed else (C[max(0, i - 1)], C[min(len(C) - 1, i + 1)])
            d = (b - a).normalized()
            side = (side - d * side.dot(d)).normalized() if side and (side - d * side.dot(d)).length > 1e-3 else d.orthogonal().normalized()
            up = d.cross(side)
            rows.append([t.verts.new(p + (side * math.cos(TAU * k / seg) + up * math.sin(TAU * k / seg)) * max(R[i], 1e-4)) for k in range(seg)])
        for i in range(len(rows) if closed else len(rows) - 1):
            a, b = rows[i], rows[(i + 1) % len(rows)]
            for k in range(seg):
                t.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        if not closed:
            t.faces.new(rows[0]); t.faces.new(rows[-1])
        bmesh.ops.remove_doubles(t, verts=list(t.verts), dist=2e-4)
        return self._add(t, mat, along=(C[-1] - C[0])[:] if not closed else None)

    def surface(self):
        """what has been built so far, for strip()"""
        self.bm.normal_update()                        # new faces have no normal until asked, and the tree copies them
        return BVHTree.FromBMesh(self.bm)

    def strip(self, tree, pts, width, mat, lift=0.006, steps=5, cols=1, soft=True, closed=False, toward=None):
        """a band laid on a surface: panel gaps, trims, stripes, lamps, windows. width: a number or one per point.
        toward: throw the points along this direction onto the surface; without it they go to the nearest place"""
        C = self.curve(pts, steps, closed) if soft else [Vector(p) for p in pts]
        W = [width] * len(C) if not isinstance(width, (list, tuple)) else [width[min(len(width) - 1, int(k))] * (1 - k % 1) + width[min(len(width) - 1, int(k) + 1)] * (k % 1) for k in (i * (len(width) - 1) / (len(C) - 1) for i in range(len(C)))]
        def land(p, away):
            if toward:
                d = Vector(toward).normalized()
                hit = tree.ray_cast(p - d * 5, d)
                if hit[0]:
                    return hit[0], hit[1] if hit[1].dot(d) < 0 else -hit[1]
            hit = tree.find_nearest(p)
            return hit[0], hit[1] if away is None or hit[1].dot(away) > 0 else -hit[1]
        base = [land(p, None) for p in C]
        t = bmesh.new()
        rows = []
        for i, (p, n) in enumerate(base):
            a, b = (base[i - 1][0], base[(i + 1) % len(base)][0]) if closed else (base[max(0, i - 1)][0], base[min(len(base) - 1, i + 1)][0])
            side = (b - a).cross(n).normalized()
            row = []
            for k in range(cols + 1):
                q, m2 = land(p + side * W[i] * (k / cols - 0.5) + (n * 0.02 if not toward else Vector()), n)
                row.append(t.verts.new(q + m2 * lift))
            rows.append(row)
        flip = None
        for i in range(len(rows) if closed else len(rows) - 1):
            a, b = rows[i], rows[(i + 1) % len(rows)]
            for k in range(cols):
                f = t.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
                f.normal_update()
                if f.normal.dot(base[i][1]) < 0:
                    f.normal_flip()
        s = self.slot(mat, (C[-1] - C[0])[:])
        t.transform(self.stack[-1])
        turn = self.stack[-1].to_3x3()
        new, tones, crowns, tone = {v: self.bm.verts.new(v.co) for v in t.verts}, t.verts.layers.float.get('tone'), t.verts.layers.float_vector.get('crown'), self.shift()
        for v, w in new.items():
            w[self.tones] = (v[tones] if tones else 0.0) + tone
            if crowns:
                d = Vector(v[crowns])
                w[self.crowns] = (turn @ d).normalized() * d.length if d.length > 1e-6 else d
        for f in t.faces:
            g = self.bm.faces.new([new[v] for v in f.verts])
            g.material_index, g.smooth = s, True
        t.free()
        return self

    def lathe_y(self, x, y, z, prof, mat, seg=14):
        """profile [(radius, y), ...] turned around the Y axis: barrels, exhausts, lenses"""
        with self.at(x, y, z, rx=-math.pi / 2):
            self.lathe(prof, mat, seg)
        return self

    def side(self, pts, thick, mat, x=0, bevel=0.0):
        """a plate seen from the side: outline [(y, z), ...], thickness along x"""
        with self.at(x, 0, 0, rz=math.pi / 2):
            self.prism(pts, thick, mat, bevel=bevel)
        return self


def worn(bm, size):
    """0..1 per face: is it the narrow bevel along a convex edge? There the paint rubs off (attribute _EDGE: 1 worn edge, 0 open side, -1 dirty corner)"""
    wide = [2 * f.calc_area() / max(1e-9, max(e.calc_length() for e in f.edges)) for f in bm.faces]
    out = [0.0] * len(bm.faces)
    for f in bm.faces:
        for e in f.edges:
            if len(e.link_faces) != 2 or wide[f.index] > size * 0.05:
                continue
            o = e.link_faces[0] if e.link_faces[1] is f else e.link_faces[1]
            if wide[o.index] > wide[f.index] * 2.2 and e.is_convex:
                a = f.normal.angle(o.normal, 0.0)
                if 0.28 < a < 1.5:
                    out[f.index] = max(out[f.index], min(1.0, a / 0.62))
    for f in bm.faces:                                 # the little triangles where bevels meet
        if not out[f.index] and wide[f.index] < size * 0.03:
            near = [out[o.index] for e in f.edges if e.is_convex for o in e.link_faces if o is not f]
            if len(near) == len(f.edges) and min(near) > 0:
                out[f.index] = 1.0
    return out


def outward(bm):
    """turns closed parts that came out inside out (their volume is negative)"""
    todo = set(bm.faces)
    while todo:
        part, work = [], [todo.pop()]
        while work:
            f = work.pop()
            part.append(f)
            for e in f.edges:
                for o in e.link_faces:
                    if o in todo:
                        todo.remove(o)
                        work.append(o)
        if len(part) > 3 and all(len(e.link_faces) == 2 for f in part for e in f.edges):
            c, vol = part[0].verts[0].co, 0.0
            for f in part:
                vs = [v.co - c for v in f.verts]
                vol += sum(vs[0].dot(a.cross(b)) for a, b in zip(vs[1:], vs[2:]))
            if vol < 0:
                bmesh.ops.reverse_faces(bm, faces=part)


def inside_out(me, tree, size, rnd, ground):
    """looks at the model from all around and reports where the back of a face shows: turned the wrong way, it would be see-through in the games"""
    box = [(min(v.co[i] for v in me.vertices), max(v.co[i] for v in me.vertices)) for i in range(3)]
    seen, bad = 0, []
    for _ in range(500):
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        if ground:                                     # nobody sees it from below
            d.z = -abs(d.z)
        o = Vector([rnd.uniform(a, b) for a, b in box]) - d * size * 2
        loc, n, _, _ = tree.ray_cast(o, d)
        if loc is not None:
            seen += 1
            if n.dot(d) > 0.05 and not any(o.dot(d) < 0 for _, o, _, _ in tree.find_nearest_range(loc, size * 1e-4)):      # leaves have both sides in one place
                bad.append(loc)
    if len(bad) > seen * 0.02:
        c = sum(bad, Vector()) / len(bad)
        print('BACK %s %d%% around (%.2f, %.2f, %.2f)' % (me.name, 100 * len(bad) / seen, *c))


def finish(me, size, clean=False, near=0.0, ground=False):
    """bake the look a studio model gets from its textures: soft contact shadows in the creases, brighter worn edges, darker undersides"""
    bm = bmesh.new()
    bm.from_mesh(me)
    tree = BVHTree.FromBMesh(bm)
    bm.verts.ensure_lookup_table()
    rnd = random.Random(7)
    inside_out(me, tree, size, rnd, ground)
    tone = me.attributes.get('tone')
    dirs = []
    for i in range(40):                                # even directions over the sphere
        z = 1 - (i + 0.5) / 20
        a = i * 2.399963
        k = math.sqrt(max(0, 1 - z * z))
        dirs.append(Vector((k * math.cos(a), k * math.sin(a), z)))
    reach = size * 0.32
    edge = []
    for v in bm.verts:                                 # convex edges catch light, folds do not
        c = sum(((e.other_vert(v).co - v.co).normalized().dot(v.normal) for e in v.link_edges), 0.0) / max(1, len(v.link_edges))
        edge.append(max(-0.10, min(0.16, -c * 0.30)))
    normals = [Vector(n.vector) for n in me.corner_normals]
    bm.faces.ensure_lookup_table()
    strip = worn(bm, size)
    layer, wear = me.attributes.new('_SHADE', 'FLOAT', 'CORNER'), me.attributes.new('_EDGE', 'FLOAT', 'CORNER')
    done, sky, faces = {}, {}, {}
    spot = lambda li, vi: (vi, round(normals[li].x, 1), round(normals[li].y, 1), round(normals[li].z, 1))
    for poly in me.polygons:
        for li in poly.loop_indices:
            faces.setdefault(spot(li, me.loops[li].vertex_index), []).append(poly.center)

    def open_sky(co, n, center, k):
        """how much light reaches a point of the face, and whether it is buried inside another part"""
        p = co.lerp(center, k) + n * max(near, size * 0.004)      # near: trimmings this thin cast no shadow
        hit = tot = back = 0.0
        for d in dirs:
            w = d.dot(n)
            if w <= 0.05:
                continue
            tot += w
            loc, face, _, dist = tree.ray_cast(p, d, reach)
            if loc is not None:
                hit += w * (1 - (dist / reach) ** 2 * 0.8)
                if face.dot(d) > 0:
                    back += w
        return 1 - 0.72 * (hit / tot if tot else 0), back > tot * 0.45
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            n = normals[li]
            key = spot(li, vi)
            if key not in done:
                co = me.vertices[vi].co
                ao, buried = open_sky(co, n, poly.center, 0.04)
                for k in (0.04, 0.14, 0.28, 0.45) if buried else ():       # a corner under a trimming takes the light of the nearest visible place
                    seen = [a for a, b in (open_sky(co, n, c, k) for c in faces[key][:8]) if not b]
                    if seen:
                        ao = sum(seen) / len(seen)
                        break
                sky[key] = ao
                done[key] = max(0.25, min(1.25, ao * (1 + edge[vi]) * (0.93 + 0.07 * n.z) * (1 + (tone.data[vi].value if tone else 0))))
            layer.data[li].value = done[key]
            q = me.vertices[vi].co * (6 / size)
            rub = strip[poly.index] * max(0.0, min(1.0, 2.6 * sky[key] - 1.3)) * (0.72 + 0.5 * noise.noise(q))     # rubbed bare, but not inside corners
            wear.data[li].value = 0.0 if clean else max(-1.0, min(1.0, rub if rub > 0.04 else -1.5 * max(0.0, 0.94 - sky[key])))      # clean: skin, hair and clothes neither chip nor rust
    bm.free()


BUDGET = {'people': 1, 'runway': 1, 'nature': 2.8, 'built': 3.4, 'indoor': 4.0, 'items': 4.5, 'cars': 6.0}      # phones draw forests, but only a few cars


def model(pack, name, angle=40, ground=True, max_tris=900, exact=False):
    """decorator: registers the model. build() makes the object, applies everything and checks the origin and the triangle budget"""
    def make(fn):
        m = Model(sum(map(ord, name)), pack, name)
        fn(m)
        bm = m.bm
        outward(bm)
        lo, hi = [min(v.co[i] for v in bm.verts) for i in range(3)], [max(v.co[i] for v in bm.verts) for i in range(3)]
        size = max(h - l for l, h in zip(lo, hi))
        long = [e for e in bm.edges if e.calc_length() > size * 0.42 and len(e.link_faces) == 2]
        if long and len(bm.faces) < 900 and not m.whole:      # big flat sides need points in the middle to hold the baked shading
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        tris = len(bm.faces)
        budget = max_tris if exact else int(max_tris * BUDGET[pack])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for mt in m.mats:
            me.materials.append(mt)
        if tris > budget:                            # too dense for a phone: decimate to the budget
            if exact:
                print('CUT', name, tris, 'down to', budget)
            ob = bpy.data.objects.new(name + '_d', me)
            bpy.context.scene.collection.objects.link(ob)
            d = ob.modifiers.new('d', 'DECIMATE')
            d.ratio = budget / tris
            me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(me)
            me = me2
            me.name = name
        me.set_sharp_from_angle(angle=math.radians(angle))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        w = ob.modifiers.new('w', 'WEIGHTED_NORMAL')       # big faces stay flat, only the bevels bend the light
        w.keep_sharp, w.weight = True, 80
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear()
        ob.data = me2
        bpy.data.meshes.remove(me)
        me = me2
        me.name = name
        lo = min(v.co.z for v in me.vertices)
        if ground and abs(lo) > 1e-4:                  # stand exactly on Z = 0
            if lo < -.02:
                print('FOOT', name, round(-lo, 3))
            me.transform(Matrix.Translation((0, 0, -lo)))
        crown = me.attributes.get('crown')
        if crown and any(d.vector.length > 0.1 for d in crown.data):
            ns = []
            for c, l in zip(me.corner_normals, me.loops):
                d = Vector(crown.data[l.vertex_index].vector)
                ns.append(d.normalized() if d.length > 1.5 else (Vector(c.vector) * 0.38 + d * 0.62).normalized() if d.length > 0.1 else Vector(c.vector))      # long: from fuse()
            me.normals_split_custom_set(ns)
        finish(me, size, getattr(m, 'clean', False), getattr(m, 'near', 0.0), ground)
        MODELS[name] = (pack, ob)

    def deco(fn):
        FN[name] = fn
        TODO[name] = (pack, lambda: make(fn))          # a hand-made version replaces a simple one with the same name
        return fn
    return deco


def build(packs):
    for name, (pack, make) in TODO.items():
        if pack in packs:
            make()
