# Dead Zone: working notes

Replaces ঝড় (Jhor). The order of work and all wishes: project doc `claude/dead-zone-master-prompt.md`. This file says how it is built and how far it is.

## Decisions
- No Rapier in Dead Zone: own small physics (`shared/dz/world.ts`), the same code on phone and server. 1 km² of town would be too heavy otherwise.
- People: Microsoft Rocketbox (MIT). One skeleton per sex, 52 bones, bones rest without rotation, so a pose = turns only (`src/dz/motion.ts`). Clothes, heads, gear combine freely (`src/dz/people.ts`). Wounds, bandages, zombie skin, colours: in the shader.
- Motions: Mesh2Motion / Quaternius (CC0), moved to our skeleton by `tools/dz/anims.py`.
- Surfaces: CC0 materials (ambientCG, Poly Haven and others) read from the MatSynth collection. One texture array (`tools/dz/layers.py`).
- Guns: modelled by us in Blender code (`tools/dz/guns.py`), no pictures needed.
- Town: built and baked offline (`tools/dz/town/`), one file per phone download, light baked per point (sky, sun by day, sun in the evening).
- Big files live in `dzpack/`, are served under `/dz/`, fetched when the game is opened for the first time, kept in Cache Storage. They are not in `files.json` of the app.
- AI (guards, zombies, bots) thinks on the players' phones; the server checks and passes on.

## Raw material (not in the repo, in the workspace under /home/claude/dz)
`matindex.py`, `matget.py` (materials), `src/rocketbox`, `src/m2m`, `people_extract.py` output. Rebuild order: people_extract, people, anims, quilt, layers, guns, town.
