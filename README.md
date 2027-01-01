# Plaxo

Play and hang out in one place: card games, a 3D battle game, a feed, friends, groups, chat and calls. Made by Tawhid Ahmed.

| | The whole of Plaxo | Only Dead Zone |
|---|---|---|
| Android | [Plaxo.apk](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Plaxo.apk) | [Dead-Zone.apk](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Dead-Zone.apk) |
| Windows 10 / 11 | [Plaxo-Setup.exe](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Plaxo-Setup.exe) | [Dead-Zone-Setup.exe](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Dead-Zone-Setup.exe) |

iPhone: open <https://card-game.tawhid9462006.workers.dev>. All of them use the same accounts, and two can be on one device.

**Games in the card room:** Call Bridge, 29, Marriage, Rummy, Teen Patti, Bridge and Solitaire. All of them can be practised with bots and a tutor.

**সুন্দর বন জঙ্গল (Sundor Bon Jungle, since 4.3):** hunting in a large jungle, alone, in twos or fours (room with a code). Hunt match: ten rounds, every one with more dangerous animals, money for guns and ammo. Jungle expedition: the whole jungle is open, five lists of animals, sudden attacks. 16 MB, fetched when it is opened for the first time; alone it needs no internet afterwards. How it works: `docs/jungle.md`.

**কল অফ বেড়া (Call Off Bera, since 4.1):** a first person shooter, five against five on four grounds (বেড়া বাজার, ভুট্টর স্কুল মাঠ, ফিলটার, বড় পালান), another one in every round: search for opponents, rooms with a code, friends in the team, bots, hotspot, seven weapons, rounds or fight. A game of its own on the first page of Plaxo; its 23 MB come on top of the files of Dead Zone when it is opened for the first time.

**ডেড জোন (Dead Zone):** five against five on three small grounds (ভুট্টর স্কুল মাঠ, ফিলটার, বড় পালান) seen through your own eyes, and a 3D battle royale in Nadipur, an invented Bangladeshi town of one square kilometre. Up to 50 fighters (bots fill up), alone, in twos, fours or tens, six missions, eight people to play, custom rooms, a hundred levels with something new every few of them, a profile everybody arranges himself, 29 emotes, ranks and seasons, and practice without the internet. Its 42 MB of files are fetched when it is opened for the first time.

| Folder | What it is |
|---|---|
| `shared/` | Game rules, bots, tutors and the message list. Used by the app and the server |
| `src/` | The app (React, Vite, Tailwind) |
| `shared/dz/`, `src/dz/`, `dzpack/`, `tools/dz/` | Dead Zone. `match.ts` is the referee (server and practice use the same one), `world.ts` walls and floors, `config.ts` every number of the game, `game.ts` one match on the phone, `ai.ts` guards, zombies and bots. `dzpack/` holds the big files, made by the scripts in `tools/dz/`. More: `docs/dead-zone.md` |
| `src/bon/`, `dzpack/bon/`, `tools/bon/`, `server/src/bon.ts` | The jungle. An engine of its own, see `docs/jungle.md` |
| `server/` | Cloudflare Worker with two kinds of Durable Objects: the Hub for everything, and one Arena per match of Dead Zone (`arena.ts`, its rooms and profiles are in `dz.ts`). `index.ts`: accounts, chat, tables, calls. `social.ts`: friends, feed, groups, files, owner tools |
| `shared/lan.ts`, `src/lanline.ts`, `src/Lan.tsx` | Playing by hotspot without internet: the phone of the host is the server. How it works: `docs/dead-zone.md`, "Playing by hotspot" |
| `android/` | The Android app: shows the web files (packed ones or newer ones from the server), keeps the notification connection, installs updates, and holds the small server for the hotspot (`Lan*.java`). Two apps from one code: `plaxo` and `deadzone` (what differs is in `src/deadzone`) |
| `win/` | The same two apps for Windows (Electron). `package.json` builds Dead Zone, `plaxo.json` builds Plaxo. `folder/` is what lies in the folder `D:\Plaxo` of the owner |
| `app.json` | Server address, newest version, and the oldest Android part it works with (`shell`). Installed apps read it, so the server can move without a new install |

## Run it on a PC (PowerShell, in this folder)
```powershell
npm install
npm run build
npm run server      # then open http://localhost:8787
```
Tests: `npm test`. With an empty server running: `npm run test:server` and `python test/ui.e2e.py`. `node test/upgrade.mjs <folder with version 1>`, `upgrade2.mjs <folder with version 2.0>` and `upgrade3.mjs <folder with version 2.1 or 2.2>` check that old data survives. Two apps with one account: `node test/twoapps.e2e.mjs` and `python test/twoapps.e2e.py`, each with an empty server. Tagging with @: `node test/tags.e2e.mjs` and `python test/tags.e2e.py`, the same way. How many people a match can carry: `test/load.mjs`.

## Release an update
Raise `version` in `package.json` and `app.json` (the same number), then `npm run build` and `bash tools/sign-files.sh <key file> <alias> <password file>` (it writes `public/files.sig`, the mark phones ask for when an update comes from the phone of a friend). Commit and push to the branch `next`. GitHub tests everything on an emulator (result: branch `ci-out`). Nothing goes online yet. Then:

- **Only the web files changed** (everything except `android/`): push the same commit to `main`. That is all. Every phone gets a notice, one tap on "Update" fetches the few changed files, and the app opens again in the new version. Android has nothing to install.
- **`android/` changed too:** also set `shell` in `app.json` to the new version. Sign the APK, publish it as a GitHub Release (branch `apk`) first, then push to `main`. The same "Update" button then installs the whole app, and Android asks once.

How the first way works: the build lists every file with its SHA-256 in `files.json`. `Web.java` fetches only files the phone does not have, checks each one, and shows them. A version that does not open within 15 seconds is thrown away and the app goes back by itself.

An update never deletes accounts, chats or scores, as long as the APK is signed with the same key.

## What Dead Zone costs on the free Cloudflare plan
Measured with simulated phones: one person sends about 300 messages a minute, and 20 messages count as one request, so one person playing for one hour uses about 900 of the 100,000 requests a day. That is enough for about 100 person-hours a day, for example 20 people for 5 hours or a full match of 50 people for 2 hours, with room left for the rest of the app. A match with 50 people uses about 13% of one processor core and 6 KB a second for each phone. When the day's limit is used up, the server answers again after 6 in the morning (Bangladesh time). Practice uses nothing. The owner can turn Dead Zone off for everybody in the admin panel.

## Add a card game
Add its rules in `shared/`, list it in `shared/table.ts`, then its picture in `src/Games.tsx`, its view in `src/Play.tsx` and its text in `src/rules.tsx`.

## Credits
Every source and licence: [CREDITS.md](CREDITS.md).
