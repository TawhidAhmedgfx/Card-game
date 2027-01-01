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
| `src/dz/people.ts`, `motion.ts`, `figure.ts` | bodies and clothes, motions, aiming, guns on the back |
| `src/dz/hands.ts` | where each hand holds each gun, how fingers and wrists bend |
| `src/dz/wear.ts` | our own pieces made to measure: vests, helmets, chest rig, belt, lungi, saree, gamcha |
| `src/dz/heat.ts`, `quality.ts` | the heat guard, cool mode, what each quality level costs |
| `src/dz/town.ts`, `green.ts`, `look.ts`, `fx.ts` | town, ground, water, plants, sky and light, smoke, sparks, blood |
| `src/dz/Lobby.tsx`, `square.ts`, `Hud.tsx`, `Tune.tsx`, `Editor.tsx` + `panel.ts` (arranging the buttons), `Result.tsx`, `map.ts`, `overlay.ts` | screens |
| `src/dz/quality.ts`, `heat.ts`, `ao.ts` | the four qualities, the guard that steps down, soft shade in corners (Ultra) |
| `src/dz/cars.ts`, `shared/dz/car.ts` | vehicles: shape, dents and soot, health, driving |
| `dzpack/` | the pack for the phone, served under `/dz/`, kept in Cache Storage, checked by SHA-256. Not in the APK and not in `files.json`. `fine/` (15 MB) is fetched only by who chooses High or Ultra |
| `tools/dz/` | the scripts that make `dzpack/` |

## Decisions
- **No Rapier.** Own small physics, the same on phone and server. One square kilometre of town with 28,000 solid parts would have been too heavy otherwise.
- **Enemies think on the phones.** 65 of them on the server would use up the free plan. The nearest phone leads each one; the server checks distance, line of sight, speed of fire and damage, and hands them over when that phone is gone.
- **Light is baked** for every point of the town: sky, sun by day, sun in the evening, lamps. Real shadows only near the player.
- **People:** Microsoft Rocketbox. One skeleton for men, one for women; clothes, heads and gear combine freely. Shoes belong to the trousers.
- **Vehicles:** the driver's phone says where a vehicle is. Bots of the squad ride along. Nobody shoots from them before 3.4. Since 3.1.1 they have health (`RIDES` in `config.ts`; the server keeps it): walls, bullets and bombs hurt them, below 0 they burn for 5 seconds and explode. Who is thrown off by a crash takes a little damage, never the last of it.
- **Graphics drivers are not trusted.** Two faults were seen on the Android emulator, both only in the pictures: a stack of packed pictures (`town-color.ktx2`) came out black, and tables written as constants into a shader mixed with its other values. So `pack.ts` looks at the stack before every match and unpacks it into a plain one when it is black (`localStorage 'dz-plain' = '1'` forces that), and tables go into shaders as uniforms. Never write `const float X[8] = ...` in a shader here.
- **Zombies drop their numbers on weak phones** (fewer people drawn), never in the rules.
- Public matches fill up with bots after 7 seconds (14 when several parties wait). The result says who was one.

## Pictures (3.1.1)
- **Four levels that differ on purpose.** Low: small picture, no relief on walls. Medium (standard): relief within 26 m, sharpness .62 of the screen's points. High: the close-up pack (`fine/`), relief to 55 m, soft shadows. Ultra: full sharpness, relief to 110 m that also shows in the shade, soft dark corners (`ao.ts`), skin and cloth up close. "এখন" in the settings shows what is really drawn now; at High and Ultra the guard asks before it steps down.
- `fine/sharp.ktx2` holds 11 surfaces in a better format (UASTC). `mend()` in `pack.ts` puts them over the same layers of the big stack. The order is fixed by `SHARP` in `town.ts` and `tools/dz/fine.py`.
- Shadows touch the feet: small bias, no extra distance for people. Light fades out where the sun only grazes a wall, there the shadow picture would draw stripes.
- Phones on an older version load the newest pack too. So the pack must stay readable for them: never move doors, panes, spots or solids, never change the size of `icons.webp`.

## Stairs, roofs, camera (3.1.1)
`test/stairs.test.ts` walks all 113 staircases up and down at three speeds. Grass never grows through a floor, soles stand on the drawn step, the camera keeps 15 cm from walls. A wall below 95 cm is stepped over while running (`LOW_WALL`).

## Shooting, reloading, delay (3.1.1)
- A shot is tested against the body as the shooter saw it: the server keeps the last places of everybody and looks back by his delay. `touch()` in `match.ts` had a wrong sign and counted only one end of every limb; now 960 of 960 clear hits count at 50, 150 and 300 ms.
- A reload counts by the clock of the server, a late or early message never loses it: 1,000 reloads each at 50 to 600 ms, none lost.
- The referee speaks 12 times a second (8 before), others are shown about 115 ms late (230 before). Matches open near the players (`nearest`, for Bangladesh Singapore).

## Falling, food, who shoots at me (3.2)
- `fallHarm` in `config.ts`: nothing up to 3.5 m, at most 40 up to 7.5 m, at most 60 above. A fall never kills (`drop_` in `match.ts`).
- Fridges hold 5 to 9 things in rows (`row` in `loot.ts`). Up to 3.1.1 the food lay behind the back wall of the fridge and could not be seen; the fridge now has a real inside.
- The referee tells only the one who is meant (`['at', who, x, z]`, `meant`/`warned` in `match.ts`): who shoots at him or near him. A silencer tells nothing until it hits. The phone keeps the mark for 3 seconds.

## Aim help (3.2)
`src/dz/help.ts`, numbers in `HELP`. It turns the view, never the bullet, and only for a finger. Test with simulated fingers: on a page with one real match (hip up to 25 m, 2× at 50 m, 4× at 80 m; the finger starts beside the body, follows 70% of the movement and holds 80% of the kick). Hits with help / without: standing 10 m 92 / 23%, 25 m 42 / 3%, 50 m 34 / 6%, 80 m 23 / 3%; running sideways 10 m 75 / 20%, 25 m 51 / 4%. Share of heads without a drag 0 to 3% at 10 m, 12 to 16% at 25 m; with a drag 64 to 70% at 10 m, about 30% at 25 m. Nothing is chosen through walls or smoke.

## The hours of the day (3.2)
- `shared/dz/clock.ts`: every phone works out the same hour and the same rain from the number of the match and the clock of the server. 20 minutes for a day, 9 of them night. Every match sees the sun set or rise within 70 to 330 seconds after the start.
- `src/dz/look.ts` mixes between `HOURS`. The baked light of the town has four parts (sky, midday sun, evening sun, lamps); only their strength changes. The light of the sky is gathered a few directions per picture into nine numbers (`SKY.dzSH`), so nothing has to be drawn again at once. Real shadows step on every 0.4 to 1.6 seconds.
- Up to four moving lights (torches, headlights, wood fires), two at Low, three at Medium. `src/dz/night.ts` draws the glow of lamps, beams and fireflies.
- At night people get a little light at their outline (`dzTone[1]`), so that one can tell an enemy at about 40 m. Brightness slider 80 to 135% for everybody. Bots and guards see half as far at night, 85% when a torch shines.
- Phones up to 3.1.1 in the same match: the server sends `rules.gen`, the oldest version among the players. With 1 the light stands still and the old food rules count.
- Rain was never visible before 3.2: the drops were drawn with their back to the camera.

## Two teams (3.2)
- `shared/dz/duel.ts`: rounds, fight, last team; `PLACES` are small circles of the existing town with two equal bases. No ship, loot, vehicles. Nobody can be hurt in his base, and who shoots out of it hits nobody.
- Rooms: `server/src/dz.ts` (`two`, `places`, `free`, `mix`, `swap`). A room of two teams needs 3.2 on every phone; older ones are told to update.
- Tests: `test/duel.test.ts`, `npm run test:teams` (22 simulated phones: 10 against 10, 3 against 5, 1 against 1, the host leaves, somebody comes back), `test/teams.e2e.py` (four real windows).

## Money, return machines, people, shops (3.3)
All of it only with `rules.gen` 3 (`rich3` in `shared/dz/places.ts`): a phone with 3.2 in the match, a match of two teams, or the range, and everything is as in 3.2, with the token.
- **Where things are:** `shared/dz/places.ts`. `nooks.json` lists all furniture that can hide something (beds, cupboards, lockers, drawers, pots, tills; made by `tools/dz/town/places.py`). `hidden(seed)` says for a match which 45% of it are hiding places and what is in them. The phones never know it before: the referee answers a finished search.
- **Searching:** job `search` with the time of the kind (1 to 1.5 s). `src/dz/rich.ts` moves the doors, the quilt, the drawer; `figure.ts` `work()` the hands.
- **Money** lies in `Fighter.taka` at the referee. Found, paid, given within 12 m, dropped at death. Nothing is kept after the match.
- **Return machines** (`MACHINES`, 10): `job bring` at a machine takes 6 s, everybody of the team within 9 m of it pays, the one who presses first. 400, the second time 800. Rests 60 s. Closed in solo and in the last two zones. `src/dz/rich.ts` draws beam and ring, `map.ts` the sign and the way.
- **Shops:** 6 houses and 10 stalls, `SHOPS` has goods, prices and stock. `['buy', shop, ware]`: the referee looks at distance, money, stock and place in the bag. The garage repairs the vehicle that stands in front of it.
- **People:** `shared/dz/folk.ts` picks 25 of 112 places (made by `tools/dz/town/folk.ts`), the same on every phone. How they run is worked out by each phone (`src/dz/folk.ts`), so they cost the server nothing, and two phones may see somebody a few steps apart. They are no targets: bullets go through, nobody counts them. Only their doors are shared (`['shut', door, open]`), and never in front of a living fighter. The weakest picture (`PLAIN`, cool mode) has 10 of them, Low 16, Medium and better 25; at most a third as many as fighters are drawn at a time (8 at Medium), the nearest first.
- **Files:** `dzpack/more.bin.gz` (moving furniture, machine, shelves, stalls), made by `tools/dz/town/more.ts`; sounds by `tools/dz/sounds33.py`. What 3.2 knows of the pack is unchanged, so its phones can fetch the newer pack.
- **Tests:** `test/money.test.ts`.

## Vehicles and flying (3.4)
Only with `rules.gen` 4 (`rich4` in `shared/dz/car.ts`). With an older phone in the match there are only the motorbikes and CNGs of before.
- **Kinds:** motorbike 2 seats, CNG 3, car 4, jeep 5, microbus 8, helicopter 5, plane 4. `CARS` has names, seats, camera distance and which seats may shoot, `RIDES` in `config.ts` health, tank and repair. Cars stand at the kerb, jeeps at the police station, the warehouse and the bazaar, microbuses at the bus stand, one or two helicopters on four painted places, one plane on the strip west of the town.
- **Driving** is worked out in the phone of the driver (`shared/dz/drive.ts`, one function for all, no libraries): grip, weight, slopes, soil (`soilAt`: asphalt, path, grass, mud), springs, tipping over. A body that would end in a wall goes back to where it was. The referee believes places but looks at speed, tank and health, and decides about crashes, hits and seats, as before.
- **Three ways to steer** (`src/dz/input.ts`, settings page "গাড়ি চালানো"): buttons, one stick, tilting the phone (the angle he holds is the middle). `test/drive.test.ts` drives a slalom, a narrow lane, a U-turn and a full stop with each way and each vehicle.
- **Aircraft:** the easy mode holds the height by itself. The plane turns back at the edge of the map. The tank is enough for about two minutes. Both are on everybody's map while they fly (`['sky', …]` once a second), and in the last two zones the tank runs dry. Whoever jumps out gets a parachute. Nobody at the stick: it falls.
- **Bodies** (`src/dz/autos.ts`): skins over measured curves (`Net`), every square says what it is: paint, glass, door, trim. Inside there are seats, dashboard and lining. `cars.ts` puts wheels, doors, wheel and rotors on, `FITS` says where everybody sits, holds on and gets in. The number 4 added to a colour means cloth instead of paint.
- **Airfield:** `airfield(w)` levels strip and helicopter places in the copy of the heights that this match has, on the server and on every phone; `src/dz/field.ts` and `Ground.airfield` draw them.
- **Fuel and repair:** the garage repairs and fills, toolkits (`toolkit`) and cans (`jerry`) lie in the town and work anywhere the vehicle stands still.
- **Shooting:** passengers with a pistol or a submachine gun (`window` in `game.ts`). The driver never shoots.
- **Files:** pictures of the new things in `dzpack/icons2.webp`, because the first sheet has to keep its size for older versions. Sounds by `tools/dz/sounds34.py`.
- **Tests:** `test/drive.test.ts`, `test/ride.test.ts`.

## Levels, presents, profile, emotes (3.5)
- **One table:** `shared/dz/road.ts` holds everything that opens and its level (`ROAD`); heroes and clothes keep their level in `config.ts` (`lv`, and `was` for the level until 3.4). Something lies at least every three levels, more at 10, 25, 50, 75 and 100. Server and phone ask the same `mayUse`.
- **Pace:** `needXp` is counted in average matches (`MATCH_XP` = 200). Measured by letting bots on "normal" play 12 whole matches in the test page: 196 points on average for 480 fighters, half of them under 153, the best quarter over 229. Table: level 2 after 0.4 matches, 3 after 1.7, 5 after 5, 10 after 19, 20 after 68, 30 after 146, 50 after 388, 75 after 854, 100 after 1,500. Daily goals make it a little faster. `test/road.test.ts` holds it there.
- **Nobody loses a level:** accounts from before 3.5 are taken over once when the server starts (`takeOver`): the same level, the same share of the next one, `keep` = the level of that day, `xp0` = the old count in case 3.4 has to come back. What was open at `keep` stays open for ever (`opened`), and is not congratulated again.
- **Congratulations:** `fresh(card)` compares the level with `shown`, which the server keeps. The page shows one present after the other (`Gifts` in `Road.tsx`, stage in `square.ts`, `solo()`), and tells the server after each level, so that closing the app in between loses nothing and nothing comes twice.
- **Profile:** `Face` (background, frame, title, pose, gun, four badges, three numbers, one line). `checkFace` lets only through what is open or earned, the line goes through the same cleaning as every text of the app. Badges are counted from numbers the account had already.
- **Emotes:** 29, the first six keep their numbers because older phones know them; an older phone shows "Hi" for a number it does not know. `src/dz/emotes.ts` writes most of them by hand: hips, chest, head, palms and soles at every moment, worked out once per kind of body at the first use (5 to 10 ms on the test machine), then played like a recorded motion. Clapping, push-ups and sleeping are free recordings (`dzpack/emotes.bin.gz`, 12 KB). A gun is put on the back first. Moving, aiming, shooting, being hit, falling or a vehicle end it at once. `test/emotes.test.ts` measures sliding feet, arms in the body, the seam of the round and jumps.
- **Faces cannot move:** the free models have no bones or shapes in the face. Feelings are shown with head, hands and body.
- **Lobby:** `square.ts` turns my own person with one finger, zooms with two, and turns him back after a while. Tap on him: the wheel. Tap on somebody else: his card.
- **Parachutes** of the others are drawn too since 3.5 (at most eight), each with the one he chose (`chute.ts`).
- **Files:** pictures of all presents in `prizes.webp`, backgrounds `back-*.webp`, sounds `emotes.sfx` (`tools/dz/sounds35.py`), motions from `tools/dz/anims.py emotes.txt emotes.bin.gz`.

## Sound, bags, inviting, ice walls (3.6)
- Sound: `src/sound.ts` looks twice a second whether the engine still runs and builds a new one after 1.4 s; `ears.ts` counts sounds by their planned end (42 at most) and starts loops and music again.
- Emotes start in every situation (`emote`, `posing` in `game.ts`); only a new push of the stick, a key or a shot ends one.
- Bags: numbers in `BAG`, `AMMO`, `AMMO_MOST` (`config.ts`); a smaller bag is refused while the things do not fit.
- Inviting: the phone says `dz open`, the server answers `dz now`; `dzAsk` is the card (`src/Asks.tsx`), `dzAns` tells the one who called. Asked are kept with the room, so they survive a sleeping server.
- Ice walls: `WALL` in `config.ts`, place and form in `shared/dz/ice.ts` (`fit` for the referee, `point` for the preview). A wall is one to three straight pieces; in a door or lane it is as wide as there is room. `World.ice(id, pieces)` puts them into free places at the end of the lists; `near()` and `ray()` ask a small list for each square, so nothing else needs to know about them. `Nav.ice` keeps bots away.
- Fair shots: while hits are checked, walls younger than 700 ms do not count (`World.young`): the phone of the shooter had not heard of them yet.
- `GENS` '3.6.0': with an older phone in the match no walls and the old number of bags lying about.
- Our own sounds: `tools/dz/sounds36.py` → `dzpack/ice.sfx` (36 KB). Tests: `ice.test.ts`, `bag.test.ts`, `walls.e2e.mjs`, `walls.e2e.py`, `invite.e2e.mjs`, `invite.e2e.py`.

## Movement, songs, ship (3.7)
- Where the body looks (`Figure.tick`): running: where he runs; standing: where he looked before; only who fights turns to the view. Byte 16 of a pose carries it to the others (0: an older phone). Sprint works in every direction; the run button `auto` is steered with the stick.
- Fists: left, right, the third harder; the blow arrives at 39% of 0.441 s. `moves.bin.gz` (from `tools/dz/moves.txt`) holds the jab.
- Songs: `dzpack/songs/` (`tools/dz/songs.sh`), a part of its own in the list of files, streamed by `ears.ts`. The hit of the start song (`HIT` 21.52 s) falls on `JUMP` in `cut.ts`: change one and the other follows. 30% while somebody talks.
- Logo and opening: `Mark.tsx`, `Opening.tsx`, 2.5 s, not while a match runs.
- Ice walls: `GENS` '3.7.0': about 130 lie about, never more than two in one room, guards drop one in 25%; 60 s, `wt` 3 s before the end, 5 s outside of the zone. Smart wall: `wallTap`, explained once (`wallTold`).
- Ship: `ship.ts` builds hull and room (4,700 triangles) from one sheet of paint (`tools/dz/ship.py`), light sits in the corners. `cut.ts`: `WAY` is the way of the camera, one smooth line; from the leap on measured from my own man. The Earth is one flat picture that meets a ball with the look; twelve clouds in one call; white covers the change to the town.

## The light engine (3.8)
What stands above about four levels, relief and shadow pictures ("Pictures (3.1.1)", "Heat (3.1)") is history: there are three settings, Smooth, Standard, Ultra (`low`, `medium`, `ultra` in `quality.ts`), and all three use the light way.
- **Light** (`lite.ts`): takes the place of three's Lambert material. Light is worked out in the corners of a shape, baked light is in the shapes. No relief, no gloss, no shadow pictures; round shadows under people, vehicles and trees. The old heavy way (`Q.pbr`) is still in the code and used by nobody.
- **What can be seen** (`tools/dz/see.ts` → `see.bin.gz`): for each square of 8 m and three heights which of the 212 pieces of the town a ray can reach. Make it again when walls move. People behind walls: `hidden_()`, rays to head, chest and feet five times a second, gone only after two misses.
- **The town** (`town.ts`): squares of 64 m, drawn in quarters, three steps of detail. Windows, frames, railings and cloths are part of the houses (`join()` in `kit.ts`). Everything far is one shape and one call (`Ranges`, borrows the engine's multi-draw). A square is unpacked by a worker (`unpack.ts`) shortly before it is needed and given back 60 m later; until it is there its far shape is shown.
- **Loot** lies in one shape (`Pile` in `things.ts`), weapons far away are one piece.
- **Rhythm**: `beat()` draws every, every second or every third picture of the screen, never an uneven number, unless somebody chose a number. When pictures come late the guard takes fewer pictures first (`heat.slow`), then the rest.
- **First start**: memory and chip, then two seconds of painting in the lobby (`bench.ts`). 2 or 3 GB: always Smooth. Older choices: Low → Smooth, Medium → Standard, High and Ultra → Ultra.
- **No stops**: `warm()` makes every surface ready under the loading page; `hyp()` instead of `Math.hypot`; particles send only what is new.
- A phone tells the referee what it can carry (`ready`), a weak one leads fewer guards.
- Not done: near shadows of people on Ultra; it has round ones too.

## Moving in every picture, posters (3.9.1)
- **How finely and how often are two things.** `detail()` in `figure.ts` chooses the mesh, `rhythm()` how often somebody takes a new pose: up to 20 m in every picture, to 45 m in every second one, to 90 m 15 a second, farther 8. Always in every picture: I, whom I watch, whom I aim at, everybody through a scope, teammates up to 45 m, lobby and ship. Place and turning (`place()`) are new in every picture for everybody. `poses` counts for the tests. Before, a body with the simpler mesh moved only 15 to 20 times a second, also my own.
- **Running on:** the next touch of the stick (or W A S D) ends it, `roll()` in `input.ts` keeps the speed for 0.2 s so that pulling forwards has no pause. Test: `test/run.test.ts`.
- **Posters:** `Poster.tsx`, pictures by Tawhid. Another one: `dz-name.webp` (1716 x 736) into `dzpack/` and one line in `PICS`. All numbers there are % of the picture. `dz-cover` is in the app, the others come with the game files; what has not arrived becomes the cover.

## The painted look (3.9)
- **Surfaces:** `tools/dz/paint.py` draws all 50 surfaces of the town, `paint.sh` packs them. No photos any more. 512 points a side for everybody (`town9.ktx2`), 1024 for Ultra (`fine/town9.ktx2`, fetched only then). Brightness per surface in `shared/dz/layers.json` comes from `avg.json` of the same script.
- **People and leaves:** `people9.py` smooths and strengthens the pictures of bodies and clothes (nobody lost anything), `leaves9.py` draws the leaves. Facade colours: `tools/dz/town/houses.ts`. Sky and clouds: `look.ts`.
- **Fewer corners:** `coarse()` in `metal.ts` joins points that lie closer than a few centimetres; `cellOf` in `cars.ts` says how close. Vehicles farther than 16 m are one shape.
- **Two lists:** `dzpack/` is what 3.9 needs, its list is `list9.json`. `dzold/` holds the files that only 3.8 and older need, and `dzold/files.json`, their frozen list. Both are put online under `/dz/`, so an older app goes on working until it has updated. New pictures get new names (`…9`), never the name of an old file. After the update the phone deletes what is not in its own list.

## Four apps from one code (3.9.2)
- The frame says which app it is: `Shell.app()` is `plaxo` or `dz` (`onlyDz` in `native.ts`), `Shell.pc()` says Windows (`isPc`). The web files are the same for all four, one push updates all. Frames before 3.9.2 have no `app()`: on Windows they were Dead Zone only, on Android Plaxo only.
- Ids: `com.tawhidahmed.tashadda` (Plaxo, Android, never changes), `com.tawhidahmed.plaxo` (Plaxo, Windows), `com.tawhidahmed.deadzone` (Dead Zone, both). Android: flavors `plaxo` and `deadzone`; Windows: `win/package.json` and `win/plaxo.json`.
- Each app fetches its own file: `/app` Plaxo.apk, `/app?k=dz` Dead-Zone.apk, `/app?k=pc` and `/app?k=dzpc` the two exe files (`appUrl` in the server).
- One account in two apps: before a match a window asks the server (`fight enter`, answer `fightGo`). The first one plays, the other one says so in a sentence and has a button "ম্যাচে ফেরো" that moves the match over. Opening a table or a room elsewhere is refused while a match runs (`in_match`, `in_cards`).
- Notifications: the background line says `app: 'dz'`. A call into Dead Zone goes to that app when it is there, everything else to Plaxo; without an answer within 5 seconds Plaxo says it. `users.called` counts what Dead Zone has shown.
- Invitations: Plaxo opens `deadzone://open/join:12345`, a shared link (`get.html`) does the same and falls back to the download. Test: `test/twoapps.e2e.*`, `test/winplaxo.mjs`, steps "Dead Zone ..." in `test/android.mjs`.

## Dead Zone for Windows (3.7, folder `win/`)
- The same page as on the phones in a window of its own (Electron, installer NSIS): `Shell.pc()` in `preload.cjs` makes `isPc` in `native.ts` true, then only sign-in and Dead Zone are shown. Same server, account and matches.
- Updates: `win/web.cjs` does what `Web.java` does on the phones: list `files.json`, mark `files.sig` (public key `win/key.pem`), only changed files, kept by SHA-256; a version that does not say `ready` within 40 seconds goes away and the one before comes back. A new installer is needed only when something in `win/` changes.
- Build and test: a message with `[windows]` on `next` (pre-release `windows-test`) or `main` (release of the version). `test/windows.mjs` installs and plays it on a real Windows, `test/winweb.test.ts` tests the updater.
- **A release is finished only when `D:\Plaxo` on Tawhid's PC is new too:** `win/folder/VERSION.txt` is written for every release, then exe, source and that file are renewed there (or he starts `Get-Latest.bat`, which fetches both from the newest GitHub release and keeps one old version).

## Playing by hotspot (3.2.1)
The phone of the host is the server, for Dead Zone and for the six card games. No internet, no account needed.
- **Android part:** `LanServer.java` (HTTP and WebSocket in plain Java, door 45454, UDP 45453 answers "who is there?"), `LanTunnel.java` (the page may only speak to `localhost`, so every phone has a small tunnel to the host, with a secret in its path), `Lan.java` (keeps to the WiFi with `requestNetwork`, finds rooms, opens the settings of the hotspot). Strangers get in only with the code; five wrong codes from one phone mean a minute of waiting; everything closes with the room.
- **The page of the host** runs `shared/lan.ts` (`LanHub`: who is there, the card table, the room of Dead Zone) and `shared/dz/referee.ts` (the same `Match` as on the server, 10 beats a second). `src/lanline.ts` joins the lines of the Android part to it. The screens are the same as online: `near.say` and `near.arena` in `store.ts` send the words to the host instead of the server.
- **Cards of others:** every phone is told only its own view (`viewFor`), as online; a test looks through all messages. The host's phone knows all hands by nature and never shows them, but that cannot be prevented completely. The room page says so.
- **The host goes away** (home button, call, screen off): everything stands still, all see his name and a clock. Back within 60 seconds: it goes on with the same time left. Otherwise the match ends with the score so far. The screen of the host stays on while a room is open.
- **Somebody loses the line:** his phone tries again for a minute, the place stays his. In cards the bot plays for him after the usual time. The host notices a silent phone after 7 seconds.
- **Files:** a phone without the pack gets it from the host (`/pack/`), but only the very list this version was built with (`__DZLIST__`), every file checked by SHA-256.
- **An older app** gets the newer one from the host (`/files.json`, `/files.sig`). Installed is only what carries the signature of our release key, so a stranger's phone cannot hand over something else. `tools/sign-files.sh` makes `public/files.sig` before a release.
- **Results** wait in the phone (`lan-done`) and go to the server later (`hotspot` in `server/src/index.ts`, table `hotspot`): only the history of the sender, marked "হটস্পট", no rank, not in the list of the best, 8 points of experience for at most five matches a day.
- **Limits:** ten people; stand-ins fill up to 20 fighters as in practice. The referee with 10 people and 20 fighters needs about 0.2 % of one core of the test computer and 5 KB a second for each phone.
- **Tests:** `test/lan.test.ts` (whole games, pause, ends), `test/lan.e2e.py` with `test/lan/phones.mjs` (real windows, the real Java server, no internet), `test/lan/steps.mjs` on the emulator with the internet cut off by a firewall rule. A real hotspot between real phones can only be tried by people.

## Heat (3.1)
Everybody gets 30 pictures a second, also at High; 45 and 60 are a choice. The picture has at most 1.5 × the points of the screen's CSS size at High, 1.2 at Medium, more only at Ultra; words and buttons are HTML and stay sharp. No multisampling except at Ultra. The guard (`heat.ts`) steps down points, shadows, grass, view and far people when pictures come late, and stays down for the match. Far people move less often, enemies think 6 to 11 times a second, the small map and the crosshair are drawn only when they change, nothing is drawn behind settings, the big map or the button editor. In the background and after the match everything rests: drawing, clocks, sound, microphone.

Work at High on a screen of 914 × 411 (Galaxy S20 FE), per second, 3.0.0 → 3.1.0, estimated with a software renderer: street −91%, bazaar −88%, field −87% drawing time; points −77%; drawing calls and triangles −46 to −50%. **The real heat of a phone was never measured.**

Again for 3.1.1, whole picture on the same screen, milliseconds of the software renderer without smoothing (less is cooler; the test machine is shared, so ±15%):

| | Points | Street | Bazaar | Field |
|---|---|---|---|---|
| 3.1.0 High | 0.97 M | 3930 | 4130 | 3120 |
| 3.1.1 Low | 0.65 M | 2030 | 1590 | 1340 |
| **3.1.1 Medium (standard)** | 0.99 M | 2890 | 2890 | 2300 |
| 3.1.1 High | 1.66 M | 6570 | 7920 | 6190 |
| 3.1.1 Ultra | 2.59 M | 11340 | 14550 | 11200 |

## Bodies, clothes, hands (3.1)
- `tools/dz/people.py` parts clothes by the pieces of their picture (UV islands, table `FIX`), sews hidden bands to waists, necks and necklines, evens out painted-in shade and prints, and stores how far every top stands off the body (`r`). In the app `people.ts` tucks trousers into any top and leaves out what nobody can see. A person is shown only when all his pictures are there (`Person.ready`).
- Vests, helmets, rig and belt are made to measure over the top that is worn (`wear.ts`), in one colour each.
- The soles are put on the ground after every pose; a small dark place lies under each shoe.
- `test/figure.test.ts` checks every gun, man and woman, in 16 poses: palm to grip less than 2 cm, arms beside body and vest and not through them, soles on the ground, trousers inside the top, helmets in the middle. `test/signs.test.ts` checks every signboard and poster of the town.

## Numbers measured (`test/load.mjs`, local server)
| Phones | Processor of the server | Down for each | Up for each | Messages a minute each |
|---|---|---|---|---|
| 10 | 4% of a core | 4.3 KB/s | 0.8 KB/s | 312 |
| 20 | 6% | 4.7 KB/s | 0.5 KB/s | 312 |
| 50 | 13% | 5.8 KB/s | 0.3 KB/s | 297 |

About 900 requests for one person and one hour, so 100,000 a day are about 110 person-hours (3.5: 923 requests, 108 hours). Game code of one picture with 50 fighters: 1.4 ms on the test machine. Drawing was never measured on a real phone.

## Rebuild the big files
Raw material is not in the repo (see `CREDITS.md`). Order: `people_extract.py`, `people.py`, `people9.py`, `anims.py`, `paint.py` and `paint.sh`, `guns.py`, `leaves9.py`, `signs.py`, `town/make.sh` (2 minutes), `sounds.py`. The map picture is a photo of the town from above, taken in the browser.

## Five against five on small grounds (4.0)
- Three worlds of their own (`bhutto`, `filter`, `palan`), drawn in `tools/dz/town/arenas.ts`, built with `maps.sh` into `dzpack/<name>/`; `map.webp` is a photo from above, 160 m wide. `groundOfRules()` says which world a match has, `pack.ts` `setGround()` which files are read.
- Photo look: `dzpack/photo/` (`tools/dz/photo.py`), only on these grounds. Seen through his own eyes unless the setting "behind" is on; a reload stays in front of the eye (`Figure.close`).
- A party (`kind: 'squad'`) with a ground gets fixed fair rules (`squadRules`). All who search are one queue: who waited longest decides ground and mode; parties stay together (`Fights.sides`).
- Places travel with the time the phone gave them (`Pose.age`, byte 17), 20 beats a second. Measured in a model of the line: on mobile data 325 instead of 380 ms late and a third less shaking.
- A phone that moves all the time sends about 13 messages a second: about 40 person-hours of this mode a day are free, the big match still 110.

## Call Off Bera (4.1, four grounds 4.2)
- A game of its own on the engine of Dead Zone: `place: 'bera'` (`isBera()`), cover, menu, score bar in `src/dz/Cob.tsx`, page `{ k: 'dz', cob: true }`. Dead Zone never offers this place; who searches for one never meets the other (`Fights.group`). Older apps are told to update (GEN 9 since 4.2).
- Grounds (`COBS` in `shared/dz/config.ts`): `tools/bera/map.py out.npz out.json lay_<ground>.py` -> `look.py`, `green.py`, `sky.py` (pictures) -> `bake.py <ground> bake` (Blender, 15 minutes each) -> `pack.py`, `plan.py` (small map); copy the json to `tools/bera/map/`, then `tools/dz/town/maps.sh bera`. All four stand in one world, 190 to 220 m apart (`o`); `cobOf(round)` says which one is played, so server, hotspot and practice need no other world. `bera.ts` keeps this round's and the next one's. After every change: `audit.py <ground>` (what one sees against what is solid) and `test/bera.test.ts`. Drawn by `src/dz/bera.ts` with shaders of its own and one shadow picture made when the match loads.
- Weapons in the hand: `src/dz/rig.ts`, a picture of its own over the world. `at`, `aim`, `muzzle` in `RIGS` say where each stands and what it is aimed with, `show` how it is held up while loading. Resting is one still pose plus breathing: the recorded idle loops do not close. `Figure.combat`: how all run there. No aim help (`help.ts`).
- Files: group `bera` in `list9.json`, fetched only by who opens the game.
- Rules: `COB`, `squadRules`; first to 7 rounds, sides change when all grounds were played; or 50 kills. Time to draw (software, 800x375): Low 1.3 times a ground of Dead Zone.
- Test: `test/cob.e2e.py`, `npm run test:five`.

## Not done
- Real numbers from phones: heat, memory, frames a second.
- More maps, shoes and gloves as separate choices.

## Testing it on the emulator
`test/android.mjs` plays on low and medium and counts how much of the 3D picture is grey or black. Look at the pictures `dz-*.png` in branch `ci-out` too. A commit message with `[dead zone only]` on `next` runs only this part (6 minutes) and never counts as passed. The emulator draws with ANGLE, as many phones do. `[old driver]` in the message takes SwiftShader 4.0 instead: it has both faults above, and it sometimes brings the whole emulator down.
