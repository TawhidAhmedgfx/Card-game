# Tash Adda setup (ekbar-i korte hobe)

GitHub secret gulo rakhbe ekhane: **Card-game repo > Settings > Secrets and variables > Actions > New repository secret**.
Password, key ba JSON file karo sathe ba chat-e share korba na.

## 1. Cloudflare (server, free)
1. https://dash.cloudflare.com e free account kholo.
2. Bam pasher menu theke **Workers & Pages** ekbar kholo. Etai tomar `workers.dev` address toiri kore.
3. Upore profile icon > **My Profile > API Tokens > Create Token > Edit Cloudflare Workers > Use template**.
4. Account Resources-e tomar account, Zone Resources-e "All zones" dao. **Continue > Create Token**.
5. Token copy kore GitHub-e secret banao: `CLOUDFLARE_API_TOKEN`

## 2. Firebase (notification, free)
1. https://console.firebase.google.com > **Create a project** > nam `Tash Adda`. Analytics off rakhte paro.
2. Android icon > package name thik eita: `com.tawhidahmed.tashadda` > Register > **google-services.json** download.
3. File ta Notepad-e khule pura lekha copy > secret: `GOOGLE_SERVICES_JSON`
4. Gear icon > **Project settings > Service accounts > Generate new private key**. Ei file-er pura lekha > secret: `FIREBASE_SERVICE_ACCOUNT`

## 3. Baki 3 ta secret
| Name | Value |
|---|---|
| `GROUP_CODE` | Nijer banano ekta code, 8+ okkhor (bondhura account khulte eta debe) |
| `KEYSTORE_PASSWORD` | `Tash-Adda-GOPON-KEY.txt` theke |
| `KEYSTORE_BASE64` | oi file-er lomba line ta |

## 4. Build
**Actions > Release > Run workflow**. Sesh hole oi page-er niche APK link ar iPhone/PC link thakbe.
Prothome **tumi nije** account kholo: prothom jon-i group admin hoy.

## Optional: call jodi mobile data-te na lage
Cloudflare > **Realtime > TURN** theke ekta key banie `TURN_KEY_ID` ar `TURN_KEY_TOKEN` secret add kore abar Release chalao.
Cloudflare card chaite pare. Free limit mashe 1,000 GB.
