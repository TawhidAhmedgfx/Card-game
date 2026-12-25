"""Where money can hide, taken from the built town (meta.json): beds, cupboards, stoves, tables with a drawer, tills. Run after make.sh: python3 tools/dz/town/places.py /home/claude/dz/town/meta.json
Writes shared/dz/nooks.json: for each kind a flat list of x, y, z in centimetres and the turn in hundredths of a radian."""
import json, math, sys
m = json.load(open(sys.argv[1])); KIND = [('bed', 'bed'), ('almirah', 'almirah'), ('locker', 'locker'), ('stove', 'pot'), ('table1.5x0.8', 'drawer'), ('counter', 'till')]; out = {k: [] for _, k in KIND}
for p in m['placed']:
    k = next((b for a, b in KIND if p['k'].startswith(a)), None)
    if k: out[k] += [round(p['x'] * 100), round(p['y'] * 100), round(p['z'] * 100), round((p['yaw'] % (2 * math.pi)) * 100)]
open('shared/dz/nooks.json', 'w').write(json.dumps(out, separators=(',', ':'))); print({k: len(v) // 4 for k, v in out.items()})
