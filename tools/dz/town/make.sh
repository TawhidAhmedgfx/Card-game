#!/bin/bash
# The whole town: shapes → light → files. Needs node, gcc and meshoptimizer (npm i in $W/node). W = where the raw data goes.
set -e; W=${W:-/home/claude/dz}; cd "$(dirname "$0")/../../.."
npx esbuild tools/dz/town/dump.ts --bundle --platform=node --format=esm --outfile=$W/dump.mjs --log-level=warning; npx esbuild tools/dz/town/pack.ts --bundle --platform=node --format=esm --external:meshoptimizer --outfile=$W/node/pack.mjs --log-level=warning
gcc -O3 -march=native -ffast-math -pthread tools/dz/town/bake.c -o $W/bake -lm
node --max-old-space-size=5000 $W/dump.mjs $W/town; $W/bake $W/town; node --max-old-space-size=5000 $W/node/pack.mjs $W/town ${PK:-$PWD/dzpack} ${1:-all}
