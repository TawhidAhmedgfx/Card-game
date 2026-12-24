# Dead Zone: how it is built

Replaced ঝড় (Jhor) in version 3.0.0. All wishes: project doc `claude/dead-zone-master-prompt.md`. Old ঝড় numbers live on under the same key `jhor` in the tables `stats`, `matches` and in `User.playing`.

## Who does what
| Where | What |
|---|---|
| `shared/dz/config.ts` | every number: guns, damage, food, zone, missions, heroes, clothes, levels, ranks, daily goals |
| `shared/dz/match.ts` | the referee. The same code runs on the server (online) and on the phone (practice): hits, loot, zone, bombs, knocks, missions, vehicles, results |
| `shared/dz/world.ts`, `nav.ts`, `throw.ts`, `car.ts` | walls, floors, doors, water; ways for guards; paths of bombs; vehicles and where they stand |
| `shared/dz/wire.ts`, `lobby.ts` | 18 bytes for each person that moved, words behind them; messages of parties and profiles |
| `server/src/dz.ts` | parties, search for opponents, custom rooms, profiles, table `dz`, switch `zone` |
| `server/src/arena.ts` | one Durable Object per match, 8 beats a second, each phone hears only what is near |
| `src/dz/game.ts` | one match on the phone: hands, camera, shooting, what others do |
| `src/dz/ai.ts` | what guards, zombies and bots think. Runs on the nearest phone, the referee checks every claim |
| `src/dz/people.ts`, `motion.ts`, `figure.ts`, `wear.ts` | bodies, motions, aiming and hands, lungi and saree |
| `src/dz/town.ts`, `green.ts`, `look.ts`, `fx.ts` | town, ground, water, plants, sky and light, smoke, sparks, blood |
| `src/dz/Lobby.tsx`, `square.ts`, `Hud.tsx`, `Tune.tsx`, `Result.tsx`, `map.ts`, `overlay.ts` | screens |
| `dzpack/` | 38 MB for the phone, served under `/dz/`, kept in Cache Storage, checked by SHA-256. Not in the APK and not in `files.json` |
| `tools/dz/` | the scripts that make `dzpack/` |

## Decisions
- **No Rapier.** Own small physics, the same on phone and server. One square kilometre of town with 28,000 solid parts would have been too heavy otherwise.
- **Enemies think on the phones.** 65 of them on the server would use up the free plan. The nearest phone leads each one; the server checks distance, line of sight, speed of fire and damage, and hands them over when that phone is gone.
- **Light is baked** for every point of the town: sky, sun by day, sun in the evening, lamps. Real shadows only near the player.
- **People:** Microsoft Rocketbox. One skeleton for men, one for women; clothes, heads and gear combine freely. Shoes belong to the trousers.
- **Vehicles:** the driver's phone says where a vehicle is. Bots of the squad ride along. Nobody shoots from a vehicle.
- **Graphics drivers are not trusted.** Two faults were seen on the Android emulator, both only in the pictures: a stack of packed pictures (`town-color.ktx2`) came out black, and tables written as constants into a shader mixed with its other values. So `pack.ts` looks at the stack before every match and unpacks it into a plain one when it is black (`localStorage 'dz-plain' = '1'` forces that), and tables go into shaders as uniforms. Never write `const float X[8] = ...` in a shader here.
- **Zombies drop their numbers on weak phones** (fewer people drawn), never in the rules.
- Public matches fill up with bots after 7 seconds (14 when several parties wait). The result says who was one.

## Numbers measured (`test/load.mjs`, local server)
| Phones | Processor of the server | Down for each | Up for each | Messages a minute each |
|---|---|---|---|---|
| 10 | 4% of a core | 4.3 KB/s | 0.8 KB/s | 312 |
| 20 | 6% | 4.7 KB/s | 0.5 KB/s | 312 |
| 50 | 13% | 5.8 KB/s | 0.3 KB/s | 297 |

About 900 requests for one person and one hour, so 100,000 a day are about 110 person-hours. Game code of one picture with 50 fighters: 1.4 ms on the test machine. Drawing was never measured on a real phone.

## Rebuild the big files
Raw material is not in the repo (see `CREDITS.md`). Order: `people_extract.py`, `people.py`, `anims.py`, `quilt.py`, `layers.py`, `guns.py`, `leaves.py`, `signs.py`, `town/make.sh` (2 minutes), `sounds.py`. The map picture is a photo of the town from above, taken in the browser.

## Not done
- First match on real phones: heat, memory, frames a second, sound by ear.
- Shooting from vehicles, more maps, shoes and gloves as separate choices.

## Testing it on the emulator
`test/android.mjs` plays on low and medium and counts how much of the 3D picture is grey or black. Look at the pictures `dz-*.png` in branch `ci-out` too. A commit message with `[dead zone only]` on `next` runs only this part (6 minutes) and never counts as passed. The emulator draws with ANGLE, as many phones do. `[old driver]` in the message takes SwiftShader 4.0 instead: it has both faults above, and it sometimes brings the whole emulator down.
