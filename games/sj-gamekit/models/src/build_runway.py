"""Runway Rush pack, built from only the modules named (for parallel work):
   blender -b --factory-startup -P build_runway.py -- <outdir> props_runway_body [props_runway_wear …]
   -> <outdir>/runway.glb + runway.js and a report of every model (tris, size) printed as MODEL lines."""
import bpy, sys, os, importlib
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here); sys.dont_write_bytecode = True
bpy.ops.wm.read_factory_settings(use_empty=True)
import lib, export
args = sys.argv[sys.argv.index('--') + 1:]
out, mods = args[0], args[1:]
for m in mods:
    importlib.import_module(m)
lib.build(['runway'])
obs = [ob for p, ob in lib.MODELS.values() if p == 'runway']
for ob in sorted(obs, key=lambda o: o.name):
    print('MODEL', ob.name, len(ob.data.polygons), [round(d, 3) for d in ob.dimensions], 'z0', round(min(v.co.z for v in ob.data.vertices), 3))
os.makedirs(out, exist_ok=True)
print('PACK runway', len(obs), export.write(out, 'runway', obs) // 1024, 'KB')
