"""Runway Rush packs, built from only the modules named (for parallel work):
   blender -b --factory-startup -P build_runway.py -- <outdir> props_runway_body [props_runway_wear_top …]
   -> <outdir>/runway.glb + runway.js and a report of every model (tris, size) printed as MODEL lines.
   With --split as the first module argument the models are written into the packs the game loads on demand:
   runway (body, makeup, hair, stage — loaded at start), rwtop (tops, jackets), rwdress (dresses, back), rwlower (bottoms, shoes, props), rwacc (hats, glasses, jewellery, gloves)."""
import bpy, sys, os, re, importlib
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here); sys.dont_write_bytecode = True
bpy.ops.wm.read_factory_settings(use_empty=True)
import lib, export
args = sys.argv[sys.argv.index('--') + 1:]
out, mods = args[0], args[1:]
split = bool(mods) and mods[0] == '--split'
if split:
    mods = mods[1:]
SPLIT = {'props_runway_body': 'rwacc', 'props_runway_wear_top': 'rwtop', 'props_runway_wear_dress': 'rwdress', 'props_runway_lower': 'rwlower'}
owner = {}
for m in mods:
    before = set(lib.TODO)
    importlib.import_module(m)
    for n in set(lib.TODO) - before:
        owner[n] = m
lib.build(['runway'])
obs = [ob for p, ob in lib.MODELS.values() if p == 'runway']
for ob in sorted(obs, key=lambda o: o.name):
    print('MODEL', ob.name, len(ob.data.polygons), [round(d, 3) for d in ob.dimensions], 'z0', round(min(v.co.z for v in ob.data.vertices), 3))
os.makedirs(out, exist_ok=True)
if not split:
    print('PACK runway', len(obs), export.write(out, 'runway', obs) // 1024, 'KB')
else:
    groups = {}
    for ob in obs:
        pk = 'runway' if re.match(r'r_(body|mk|hair|stage)_', ob.name) else SPLIT.get(owner.get(ob.name), 'runway')
        groups.setdefault(pk, []).append(ob)
    for pk, g in sorted(groups.items()):
        print('PACK', pk, len(g), export.write(out, pk, g) // 1024, 'KB')
