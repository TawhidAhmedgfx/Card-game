# Plaxo

Play and hang out in one place: card games, a feed, friends, groups, chat and calls. Made by Tawhid Ahmed.

**Android app:** [download the newest version](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Plaxo.apk). iPhone and PC: open <https://card-game.tawhid9462006.workers.dev>.

**Games in the card room:** Call Bridge, 29, Marriage, Rummy, Teen Patti, Bridge and Solitaire. All of them can be practised with bots and a tutor.

| Folder | What it is |
|---|---|
| `shared/` | Game rules, bots, tutors and the message list. Used by the app and the server |
| `src/` | The app (React, Vite, Tailwind) |
| `server/` | Cloudflare Worker with one Durable Object. `index.ts`: accounts, chat, tables, calls. `social.ts`: friends, feed, groups, files, owner tools |
| `android/` | The Android app: shows the web files (packed ones or newer ones from the server), keeps the notification connection, installs updates |
| `app.json` | Server address, newest version, and the oldest Android part it works with (`shell`). Installed apps read it, so the server can move without a new install |

## Run it on a PC (PowerShell, in this folder)
```powershell
npm install
npm run build
npm run server      # then open http://localhost:8787
```
Tests: `npm test`. With an empty server running: `npm run test:server` and `python test/ui.e2e.py`. `node test/upgrade.mjs <folder with version 1>` and `node test/upgrade2.mjs <folder with version 2.0>` check that old data survives.

## Release an update
Raise `version` in `package.json` and `app.json` (the same number) and push to the branch `next`. GitHub tests everything on an emulator (result: branch `ci-out`). Nothing goes online yet. Then:

- **Only the web files changed** (everything except `android/`): push the same commit to `main`. That is all. Every phone gets a notice, one tap on "Update" fetches the few changed files, and the app opens again in the new version. Android has nothing to install.
- **`android/` changed too:** also set `shell` in `app.json` to the new version. Sign the APK, publish it as a GitHub Release (branch `apk`) first, then push to `main`. The same "Update" button then installs the whole app, and Android asks once.

How the first way works: the build lists every file with its SHA-256 in `files.json`. `Web.java` fetches only files the phone does not have, checks each one, and shows them. A version that does not open within 15 seconds is thrown away and the app goes back by itself.

An update never deletes accounts, chats or scores, as long as the APK is signed with the same key.

## Add a card game
Add its rules in `shared/`, list it in `shared/table.ts`, then its picture in `src/Games.tsx`, its view in `src/Play.tsx` and its text in `src/rules.tsx`.

## Credits
Card faces: English pattern deck (SVG supplied by Tawhid). Card and button sounds: [Kenney](https://kenney.nl) (CC0). Music: written for this app, played with the FluidR3 sound font. Fonts: Anek Bangla and Fredoka (OFL). Icons: Lucide (ISC). Plaxo character and logo: drawn for this app.
