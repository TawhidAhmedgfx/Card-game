#!/bin/bash
# paint.py's pictures → one packed stack. KTX = the ktx tool of Khronos (KTX-Software). paint.sh <pictures> <out.ktx2> [quality]
set -e; KTX=${KTX:-/home/claude/dz/ktx/bin/ktx}; F=(); for i in $(seq 0 49); do F+=("$1/a$i.png"); done
"$KTX" create --format R8G8B8_SRGB --assign-oetf srgb --layers 50 --generate-mipmap --encode basis-lz --threads 2 --clevel 2 --qlevel "${3:-160}" "${F[@]}" "$2"; ls -la "$2"
