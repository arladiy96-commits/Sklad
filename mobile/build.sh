#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 bundle.py
tools="$ANDROID_HOME/build-tools/36.0.0"
jar="$ANDROID_HOME/platforms/android-36/android.jar"
mkdir -p build/classes build/dex
"$tools/aapt2" compile --dir res -o build/res.zip
"$tools/aapt2" link -I "$jar" --manifest AndroidManifest.xml -A build/assets -o build/base.apk build/res.zip
javac -encoding UTF-8 --release 8 -classpath "$jar" -d build/classes MainActivity.java
"$tools/d8" --min-api 26 --lib "$jar" --output build/dex build/classes/kz/sklad/picking/*.class
(cd build/dex && zip -q ../base.apk classes.dex)
"$tools/zipalign" -f 4 build/base.apk build/aligned.apk
if [[ -z "${SIGN_KEY:-}" ]]; then
  export SIGN_PASS="$(openssl rand -hex 24)"
  keytool -genkeypair -keystore build/key.p12 -alias sklad -keyalg RSA -keysize 3072 -validity 10000 -storepass:env SIGN_PASS -dname 'CN=Sklad Test'
else
  printf '%s' "$SIGN_KEY" | base64 -d >build/key.p12
fi
"$tools/apksigner" sign --ks build/key.p12 --ks-pass env:SIGN_PASS --out build/Sklad.apk build/aligned.apk
"$tools/apksigner" verify --verbose build/Sklad.apk
"$tools/aapt" dump badging build/Sklad.apk
