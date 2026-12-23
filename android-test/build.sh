#!/usr/bin/env bash
# Builds the test APK with Ubuntu's own packages: aapt apksigner zipalign dalvik-exchange libandroid-23-java
# usage: android-test/build.sh out.apk
set -euo pipefail
cd "$(dirname "$0")/.."
JAR=/usr/share/java/com.android.android-23.jar
T=$(mktemp -d); VER=$(node -p "require('./package.json').version"); CODE=$(date +%s | cut -c1-9)
mkdir -p "$T/assets" "$T/classes"
VITE_SERVER=https://localhost npx vite build --outDir "$T/assets/www" --logLevel error
javac -nowarn --release 8 -cp "$JAR" -d "$T/classes" android-test/src/com/tawhidahmed/tashadda/*.java 2>&1 | grep -v -i -E "warning|Picked|note:" || true
dalvik-exchange --dex --min-sdk-version=24 --output="$T/classes.dex" "$T/classes" 2>&1 | grep -v Picked || true
aapt package -f -M android-test/AndroidManifest.xml -S android-test/res -A "$T/assets" -I "$JAR" --min-sdk-version 24 --target-sdk-version 34 --version-name "$VER" --version-code "$CODE" -0 arsc -F "$T/a.apk"
(cd "$T" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$T/a.apk" "$T/b.apk"
[ -f android-test/test-key.p12 ] || keytool -genkeypair -keystore android-test/test-key.p12 -storetype PKCS12 -alias test -keyalg RSA -keysize 2048 -validity 12000 -storepass testtest -dname "CN=Tash Adda Test" 2>/dev/null
apksigner sign --ks android-test/test-key.p12 --ks-pass pass:testtest --min-sdk-version 24 --out "$1" "$T/b.apk" 2>&1 | grep -v Picked || true
