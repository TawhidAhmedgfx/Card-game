# সুন্দর বন জঙ্গল: how it is built

An engine of its own beside Dead Zone. It shares only the weapons in the hand (`src/dz/rig.ts`), the file shelf (`src/dz/pack.ts`) and the accounts.

| File | What |
|---|---|
| `src/bon/rules.ts` | every number: animals, guns, prices, rounds, lists. No drawing, used by the tests |
| `src/bon/land.ts` | the jungle out of one seed: height, river, creek, trails, every tree. Nothing of it is sent or stored. `push` (walking into things), `ray` (bullets) |
| `src/bon/brain.ts` | how animals think (`think`), the course of a hunt (`step`), what a bullet meets (`meets`), how the state travels |
| `src/bon/light.ts` | sun through leaves, haze, wind: one piece of shader code put into the usual three.js materials (`wild`) |
| `src/bon/scene.ts`, `wood.ts` | soil, water, sky with marched clouds, trees, grass, beams of light |
| `src/bon/zoo.ts` | models and movements. Who has no bite of his own springs forward; all fall by calculation |
| `src/bon/game.ts` | one hunt on this phone. `quality.ts`: what each level costs |
| `src/bon/net.ts`, `server/src/bon.ts` | friends |
| `src/bon/Bon.tsx`, `Hud.tsx` | menu, room, screen, shop |

## Why it stays smooth
- Only what stands before the eyes and near enough is given to the graphics chip (`Jungle.fill`): real trees to 24/38/56 m (Smooth/Standard/Ultra), flat pictures of them to 88/125/180 m, behind that the haze hides everything. Everything of one kind is one drawing call (instancing). The list is made anew only after 1.5 m or 6 degrees.
- Grass, dust and beams are placed by the graphics chip around the eye, the processor does nothing for them.
- The far pictures of trees are photographed from the real ones when the hunt loads.
- `Game.pace`: too few pictures a second make the picture a little less sharp, and if that is not enough it goes to an even 30.
- Measured without a graphics card, 915x412: 41/59/69 drawing calls, 123,000/256,000/540,000 triangles; thinking and moving 0.1 ms a picture in the middle, 2 ms in the worst twentieth; memory the same after five hunts. A real phone was not measured, neither its heat.
- No ray tracing: phones and browsers cannot do it at this speed.

## Friends
A room is the object ARENA with the name `bon` and the code. It knows who is there and passes messages on. Whoever has been there longest leads: his phone lets the animals think and tells the others eight times a second. When he leaves, the next one goes on with what he saw last (`Hunt.adopt`). So one has to trust the leader, as with the hotspot. Not there yet: playing by hotspot, talking by voice in the room, searching for strangers.

## Files
Working folder with `obj/glb` (animals), `ph` and `tex` (Poly Haven), `leaf` (ambientCG), `snd` (Freesound), `tool` (npm: @gltf-transform/core, extensions, functions, meshoptimizer, sharp): `beasts.mjs`, `plants.mjs`, `pics.py`, `sounds.py dzpack/sounds.sfx ak.mp3`; copy `out/` to `dzpack/bon/`. Group `bon` in `list9.json`.

## Tests
`test/bon.test.ts` (rules, land, animals, whole hunts) and `python3 test/bon.e2e.py http://localhost:8787 <folder>` (two windows: menu, shop, scope, shooting, going down, result, expedition, room, leader leaves).
