# তাস আড্ডা (Tash Adda) 0.1.0

Card games, chat, calls and presence for one circle of friends. Made by Tawhid Ahmed.

| Folder | What it is |
|---|---|
| `shared/` | Game rules, bots, tutor. Used by both the app and the server |
| `src/` | The app (React + Vite + Tailwind) |
| `server/` | Cloudflare Worker + one Durable Object: accounts, chat, tables, calls, notifications |
| `android/` | Capacitor Android project |
| `.github/workflows/release.yml` | Puts the server online and builds the signed APK |

## Run on a PC (PowerShell)
```powershell
npm install
"GROUP_CODE=testcode" | Out-File -Encoding ascii server\.dev.vars
npm run build; New-Item -ItemType Directory -Force server\site | Out-Null; Copy-Item dist\* server\site -Recurse -Force
npm run server      # first window
npm run dev         # second window, then open http://localhost:5173
```
Tests: `npm test`, and with the server running `npm run test:server`.

## Release an update
1. Raise `version` in `package.json`.
2. GitHub > Actions > Release > Run workflow.
3. Everybody sees an update notice in the app. Accounts, chats and scores stay.

## Add a game
Add its rules file in `shared/`, list it in `shared/table.ts`, then its hand and table view in `src/Table.tsx` and its rules text in `src/rules.tsx`.

First-time setup: see `SETUP.md`.

## Test APK without Google's tools
`android-test/build.sh out.apk` packs the serverless build (practice and demo) into a small WebView app, using only Ubuntu packages. It installs beside the real app as "Tash Adda Test" and is signed with the throwaway `test-key.p12`.

Card faces: English pattern playing cards deck (SVG supplied by Tawhid), exported to `src/cards/`.
