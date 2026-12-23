# তাস আড্ডা (Tash Adda)

Card games, chat, calls and live matches for one circle of friends. Made by Tawhid Ahmed.

**Android app:** [download the newest version](https://github.com/TawhidAhmedgfx/Card-game/releases/latest/download/Tash-Adda.apk). iPhone and PC: open the server address in the browser.

| Folder | What it is |
|---|---|
| `shared/` | Game rules, bots, both tutors. Used by the app and the server |
| `src/` | The app (React, Vite, Tailwind) |
| `server/` | Cloudflare Worker with one Durable Object: accounts, chat, tables, watching, calls, notifications |
| `android/` | The Android app: shows the packed web files, keeps the notification connection |
| `app.json` | Server address and newest version. Installed apps read it, so the server can move without a new install |

## Run it on a PC (PowerShell, in this folder)
```powershell
npm install
npm run build
npm run server      # then open http://localhost:8787
```
Tests: `npm test`. With an empty server running: `npm run test:server` and `python test/ui.e2e.py`.

## Release an update
1. Raise `version` in `package.json`, push to `main`. GitHub builds the app and tries it on an emulator (branch `ci-out`).
2. Cloudflare puts the new server and web version online by itself after each push.
3. Sign the APK, publish it as a GitHub Release, then write the new version in `app.json`. Everybody sees an update notice.

An update never deletes accounts, chats or scores, as long as the APK is signed with the same key.

## Add a game
Add its rules in `shared/`, list it in `shared/table.ts`, then its view in `src/Play.tsx` and its text in `src/rules.tsx`.

## Credits
Card faces: English pattern deck (SVG supplied by Tawhid). Card and button sounds: [Kenney](https://kenney.nl) (CC0). Music: written for this app, played with the FluidR3 sound font. Font: Anek Bangla (OFL). Icons: Lucide (ISC).
