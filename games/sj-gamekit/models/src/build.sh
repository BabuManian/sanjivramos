#!/bin/sh
# Rebuild the props: Blender scripts -> .glb + .js + .blend. All packs, or only the ones named: sh build.sh cars items
cd "$(dirname "$0")" || exit 1
for p in ${@:-built camp cars field guns hats indoor items life nature people runway ski stick tools wear}; do
  blender -b --factory-startup -P build.py -- "$p" 2>&1 | grep -E "PACK|CUT|BACK|Error|Traceback|line " &
done
wait
python3 - <<'E'
import json, glob, os
r = json.load(open('report.json')) if os.path.exists('report.json') else {}
for f in glob.glob('.*.json'):
    new = json.load(open(f)); os.remove(f)
    packs = {v['pack'] for v in new.values()}
    r = {k: v for k, v in r.items() if v['pack'] not in packs} | new
json.dump(r, open('report.json', 'w'), indent=0)
print('MODELS', len(r), 'TRIS', sum(v['tris'] for v in r.values()))
E
# Runway Rush packs (runway, rwtop, rwdress, rwlower, rwacc) are built separately:
#   blender -b --factory-startup -P build_runway.py -- .. --split props_runway_body props_runway_wear_top props_runway_wear_dress props_runway_lower
python3 index.py
