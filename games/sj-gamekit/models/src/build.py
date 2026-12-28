"""blender -b --factory-startup -P build.py -- nature  ->  ../nature.glb, ../nature.js, nature.blend, .nature.json (build.sh joins those into report.json)"""
import bpy, sys, os, json
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here); sys.dont_write_bytecode = True
bpy.ops.wm.read_factory_settings(use_empty=True)
import lib, export
import props_cars, props_karts, props_weapons, props_wild, props_life, props_people, props_wear, props_gear, props_tools, props_camp, props_loot, props_ski, props_field, props_stick, props_rooms, props_places, props_runway_body, props_runway_wear_top, props_runway_wear_dress, props_runway_lower   # noqa: F401  (each registers its models)

report = {}
packs = sys.argv[sys.argv.index('--') + 1:]
lib.build(packs)
for pack in packs:
    obs = [ob for p, ob in lib.MODELS.values() if p == pack]
    for ob in obs:
        report[ob.name] = {'pack': pack, 'tris': len(ob.data.polygons), 'size': [round(d, 2) for d in ob.dimensions], 'z0': round(min(v.co.z for v in ob.data.vertices), 3), 'mats': len(ob.data.materials)}
    print('PACK', pack, len(obs), export.write(os.path.join(here, '..'), pack, obs) // 1024, 'KB')
bpy.ops.outliner.orphans_purge(do_recursive=True)
# lay the models out in a grid so the .blend is pleasant to open
x = y = row = 0
for n, (p, ob) in sorted(lib.MODELS.items(), key=lambda kv: (kv[1][0], kv[0])):
    w = max(ob.dimensions.x, 1) + 1
    if x + w > 60:
        x, y, row = 0, y - row - 1.5, 0
    ob.location = (x + w / 2, y, 0)
    x += w
    row = max(row, ob.dimensions.y)
json.dump(report, open(os.path.join(here, '.' + '-'.join(packs) + '.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here, '-'.join(packs) + '.blend'), compress=True)
