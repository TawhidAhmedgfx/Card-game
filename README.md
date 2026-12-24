# Plaxo

Play and hang out in one place: card games, a feed, friends, groups, chat and calls. Made by Tawhid Ahmed.

**Android app:** [download the newest version](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Plaxo.apk). iPhone and PC: open <https://card-game.tawhid9462006.workers.dev>.

**Games in the card room:** Call Bridge, 29, Marriage, Rummy, Teen Patti, Bridge and Solitaire. All of them can be practised with bots and a tutor.

| Folder | What it is |
|---|---|
| `shared/` | Game rules, bots, tutors and the message list. Used by the app and the server |
| `src/` | The app (React, Vite, Tailwind) |
| `server/` | Cloudflare Worker with one Durable Object. `index.ts`: accounts, chat, tables, calls. `social.ts`: friends, feed, groups, files, owner tools |
| `android/` | The Android app: shows the packed web files, keeps the notification connection, installs updates |
| `app.json` | Server address and newest version. Installed apps read it, so the server can move without a new install |

## Run it on a PC (PowerShell, in this folder)
```powershell
npm install
npm run build
npm run server      # then open http://localhost:8787
```
Tests: `npm test`. With an empty server running: `npm run test:server` and `python test/ui.e2e.py`. `node test/upgrade.mjs <folder with version 1>` checks that old data survives.

## Release an update
1. Raise `version` in `package.json` and push to the branch `next`. GitHub builds the app and tries it on an emulator (result: branch `ci-out`). Nothing goes online yet.
2. Sign the APK and publish it as a GitHub Release (branch `apk`).
3. Write the same version in `app.json` and push to `main`. Cloudflare puts the server and web version online, and every phone gets an update notice.

An update never deletes accounts, chats or scores, as long as the APK is signed with the same key.

## Add a card game
Add its rules in `shared/`, list it in `shared/table.ts`, then its picture in `src/Games.tsx`, its view in `src/Play.tsx` and its text in `src/rules.tsx`.

## Credits
Card faces: English pattern deck (SVG supplied by Tawhid). Card and button sounds: [Kenney](https://kenney.nl) (CC0). Music: written for this app, played with the FluidR3 sound font. Fonts: Anek Bangla and Fredoka (OFL). Icons: Lucide (ISC). Plaxo character and logo: drawn for this app.
