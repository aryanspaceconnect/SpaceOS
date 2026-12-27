#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
KS_DIR="$ANDROID_DIR/keystore"
KS_FILE="$KS_DIR/spaceos-release.jks"
PROPS_FILE="$ANDROID_DIR/keystore.properties"

mkdir -p "$KS_DIR"
chmod 700 "$KS_DIR"

if [[ -f "$KS_FILE" && -f "$PROPS_FILE" ]]; then
  echo "Reusing existing persistent keystore: $KS_FILE"
  exit 0
fi

STORE_PASS="$(openssl rand -base64 24 | tr -d '/+=\n' | cut -c1-28)"
ALIAS="spaceos"

keytool -genkeypair -v \
  -keystore "$KS_FILE" \
  -storetype PKCS12 \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -storepass "$STORE_PASS" \
  -keypass "$STORE_PASS" \
  -dname "CN=SpaceOS Personal Build, O=SpaceOS, C=IN"

cat > "$PROPS_FILE" <<EOF
storeFile=keystore/spaceos-release.jks
storePassword=$STORE_PASS
keyAlias=$ALIAS
keyPassword=$STORE_PASS
EOF

chmod 600 "$KS_FILE" "$PROPS_FILE"
echo "Generated persistent release keystore at $KS_FILE (gitignored — keep a safe backup for future APK updates!)."
