#!/bin/bash
# The three small grounds: shapes → light → files, each in dzpack/<map>/. Like make.sh, which makes the town. One map: maps.sh filter
set -e; W=${W:-/home/claude/dz}; cd "$(dirname "$0")/../../.."
npx esbuild tools/dz/town/dump.ts --bundle --platform=node --format=esm --outfile=$W/dump4.mjs --log-level=warning; npx esbuild tools/dz/town/pack.ts --bundle --platform=node --format=esm --external:meshoptimizer --outfile=$W/node/pack4.mjs --log-level=warning
gcc -O3 -march=native -ffast-math -pthread tools/dz/town/bake.c -o $W/bake4 -lm
for M in ${@:-bhutto filter palan}; do mkdir -p $W/$M dzpack/$M; DZ_MAP=$M node --max-old-space-size=5000 $W/dump4.mjs $W/$M; $W/bake4 $W/$M; DZ_MAP=$M node --max-old-space-size=5000 $W/node/pack4.mjs $W/$M $PWD/dzpack/$M all; done
