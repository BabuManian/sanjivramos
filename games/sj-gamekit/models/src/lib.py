"""Small modelling kit for the SanjivramOS game props (Blender 5.x, headless).

Conventions: 1 unit = 1 metre, Z up, origin on the ground at Z = 0, front of the model faces +Y.
The exporter turns that into the games' space: Y up, front facing -Z.

Material names tell the game what may be recoloured:
  T_...  main tint (the game passes the colour)       U_...  second tint
  G_...  glows (drawn at full brightness)             GT_... glows in the main tint

Surfaces: '#hex' painted, 'S#hex' polished paint, 'R#hex' rubber / cloth / leaves, 'M#hex' metal, 'C#hex' chrome, 'W#hex' glass.
Shapes are rounded here, not in the prop scripts: a circle asked for with 7 or more sides is made smooth, boxes get a small bevel,
round lumps get coherent bumps. finish() then bakes the shading (dark creases, bright worn edges) into the attribute _SHADE.
"""
import bpy, bmesh, math, random
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau
METAL = {'#c7ccd6', '#d7dbe3', '#8b909c', '#94a3b8', '#9ca3af', '#cbd5e1', '#e5e7eb', '#6b7280', '#5b606c', '#a1a1aa', '#d1d5db'}
MODELS = {}          # name -> (pack, object)


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name, colour, rough=0.7, metal=0.0):
    key = f'{name}|{colour}'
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
    return m


def smooth_seg(seg, r):
    """7 or more sides means 'round': give it enough sides for its size. 3 to 6 sides are meant to be seen."""
    if seg < 7 or r < 0.02:
        return seg
    return max(seg, 10 if r < 0.06 else 14 if r < 0.2 else 20 if r < 0.7 else 24)


class Model:
    """Collects parts in one bmesh; every part gets a material slot."""

    def __init__(self, seed=1, pack=''):
        self.pack = pack
        self.bm = bmesh.new()
        self.mats = []
        self.rnd = random.Random(seed)
        self.stack = [Matrix.Identity(4)]
        self.facets = False      # True: circles keep the number of sides asked for (cut gems)
        self.sharp = False       # True: no automatic bevels (many small copies, budget)

    # -- materials ('#hex' = plain, 'T', 'U', 'G#hex', 'GT', 'M#hex' = metal)
    def slot(self, spec):
        if spec == 'TS':                               # tinted, polished like car paint
            m = material('T_gloss', '#ffffff', 0.08)
        elif spec == 'TM':                             # tinted metal: coins, trophies
            m = material('T_metal', '#ffffff', 0.22, 1.0)
        elif spec == 'US':
            m = material('U_gloss', '#ffffff', 0.1)
        elif spec == 'T':
            m = material('T_main', '#ffffff', 0.4)
        elif spec == 'U':
            m = material('U_second', '#ffffff', 0.5)
        elif spec == 'GT':
            m = material('GT_main', '#ffffff')
        elif spec.startswith('G#'):
            m = material('G_glow', spec[1:])
        elif spec.startswith('M#'):
            m = material('metal', spec[1:], 0.45, 1.0)
        elif spec.startswith('C#'):
            m = material('chrome', spec[1:], 0.12, 1.0)
        elif spec.startswith('S#'):
            m = material('gloss', spec[1:], 0.12)
        elif spec.startswith('W#'):
            m = material('glass', spec[1:], 0.02)
        elif spec.startswith('R#'):
            m = material('matt', spec[1:], 1.0)
        elif self.pack in ('cars', 'items') and spec in METAL:
            m = material('metal', spec, 0.35, 1.0)
        elif spec == '#182231':
            m = material('glass', spec, 0.02)
        else:
            m = material('paint', spec, 0.78)
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _add(self, tmp, mat, bevel=0, seg=1):
        if bevel:
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        s = self.slot(mat)
        tmp.transform(self.stack[-1])
        bmesh.ops.recalc_face_normals(tmp, faces=list(tmp.faces))
        off = {}
        for v in tmp.verts:
            off[v] = self.bm.verts.new(v.co)
        for f in tmp.faces:
            try:
                n = self.bm.faces.new([off[v] for v in f.verts])
                n.material_index = s
                n.smooth = True
            except ValueError:
                pass
        tmp.free()
        return self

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
        return self._add(t, mat)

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
        return self._add(t, mat)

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
        vs = [self.stack[-1] @ Vector(v) for v in verts]
        for turned in ((False, True) if both else (False,)):
            nv = [self.bm.verts.new(v) for v in vs]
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
        for v in t.verts:
            v.co *= r * (1 + noise.noise(v.co * 1.7 + off) * rough * 1.8)
        for f in list(t.faces):
            c, n = f.calc_center_median(), f.calc_center_median().normalized()
            tip = c + (n + Vector((self.rnd.uniform(-.5, .5), self.rnd.uniform(-.5, .5), self.rnd.uniform(-.55, .15)))) * edge * out * self.rnd.uniform(0.7, 1.5)
            pts = [v.co.copy() for v in f.verts] + [tip]
            pts = [(x + p.x, y + p.y, z + p.z * sz) for p in pts]
            self.raw(pts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], mats[self.rnd.randrange(len(mats))])
        t.free()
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


def finish(me, size):
    """bake the look a studio model gets from its textures: soft contact shadows in the creases, brighter worn edges, darker undersides"""
    bm = bmesh.new()
    bm.from_mesh(me)
    tree = BVHTree.FromBMesh(bm)
    bm.verts.ensure_lookup_table()
    rnd = random.Random(7)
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
    layer = me.attributes.new('_SHADE', 'FLOAT', 'CORNER')
    done = {}
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            n = normals[li]
            key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key not in done:
                p = me.vertices[vi].co.lerp(poly.center, 0.04) + n * size * 0.004
                hit = tot = 0.0
                for d in dirs:
                    w = d.dot(n)
                    if w <= 0.05:
                        continue
                    tot += w
                    loc, _, _, dist = tree.ray_cast(p, d, reach)
                    if loc is not None:
                        hit += w * (1 - (dist / reach) ** 2 * 0.8)
                ao = 1 - 0.72 * (hit / tot if tot else 0)
                done[key] = max(0.25, min(1.25, ao * (1 + edge[vi]) * (0.93 + 0.07 * n.z)))
            layer.data[li].value = done[key]
    bm.free()


BUDGET = {'nature': 2.2, 'built': 2.0, 'indoor': 2.6, 'items': 2.6, 'cars': 3.0}      # phones draw forests, but only a few cars


def model(pack, name, angle=40, ground=True, max_tris=900, exact=False):
    """decorator: builds the object, applies everything, unwraps, checks the origin and the triangle budget"""
    def deco(fn):
        m = Model(sum(map(ord, name)), pack)
        fn(m)
        bm = m.bm
        lo, hi = [min(v.co[i] for v in bm.verts) for i in range(3)], [max(v.co[i] for v in bm.verts) for i in range(3)]
        size = max(h - l for l, h in zip(lo, hi))
        long = [e for e in bm.edges if e.calc_length() > size * 0.42 and len(e.link_faces) == 2]
        if long and len(bm.faces) < 900:              # big flat sides need points in the middle to hold the baked shading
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
        lo = min(v.co.z for v in me.vertices)
        if ground and abs(lo) > 1e-4:                  # stand exactly on Z = 0
            me.transform(Matrix.Translation((0, 0, -lo)))
        finish(me, size)
        if name in MODELS:                             # a hand-made version replaces the simple one
            bpy.data.objects.remove(MODELS[name][1])
            ob.name = name
        MODELS[name] = (pack, ob)
        return fn
    return deco
