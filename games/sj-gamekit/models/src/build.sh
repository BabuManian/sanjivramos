#!/bin/sh
# Rebuild every prop: Blender scripts -> .glb + .js + props.blend
cd "$(dirname "$0")" && blender -b --factory-startup -P build.py | grep -E "MODELS|PACK|Error|Traceback|line "
