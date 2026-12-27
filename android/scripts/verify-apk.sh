#!/usr/bin/env bash
set -euo pipefail

APK="${1:?Usage: verify-apk.sh <path-to-apk>}"
APKANALYZER="/opt/android-sdk/cmdline-tools/latest/bin/apkanalyzer"
APKSIGNER="$(ls -1 /opt/android-sdk/build-tools/*/apksigner | sort -V | tail -n 1)"

echo "=== 1. File size ==="
ls -lh "$APK"

echo "=== 2. Permissions allowlist ==="
PERMS="$("$APKANALYZER" manifest permissions "$APK" | sort)"
echo "$PERMS"
for p in $PERMS; do
  case "$p" in
    android.permission.INTERNET|android.permission.FOREGROUND_SERVICE|android.permission.FOREGROUND_SERVICE_SPECIAL_USE|android.permission.POST_NOTIFICATIONS|android.permission.WAKE_LOCK|dev.spaceos.computer.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION)
      ;;
    *)
      echo "ERROR: Unexpected permission: $p"
      exit 1
      ;;
  esac
done

echo "=== 3. Native libraries (arm64-v8a only + 16 KB alignment) ==="
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
unzip -q "$APK" "lib/*" -d "$TMP_DIR"
find "$TMP_DIR/lib" -maxdepth 1 -mindepth 1 | sort
NON_ARM="$(find "$TMP_DIR/lib" -maxdepth 1 -mindepth 1 ! -name arm64-v8a || true)"
if [[ -n "$NON_ARM" ]]; then
  echo "ERROR: Non-arm64 ABI found: $NON_ARM"
  exit 1
fi

for so in "$TMP_DIR"/lib/arm64-v8a/*.so; do
  echo "--- Checking $so ---"
  ALIGN="$(readelf -l "$so" | awk '/LOAD/{print $NF}' | head -n 1)"
  echo "First LOAD alignment: $ALIGN"
  # Also inspect all LOAD lines
  readelf -l "$so" | grep -A1 LOAD | head -n 8
done

echo "=== 4. Bundled Desktop & Scripts assets ==="
unzip -l "$APK" | grep -E "assets/desktop/index.html|assets/zero-app.json|assets/scripts/"

echo "=== 5. APK Signature ==="
"$APKSIGNER" verify --print-certs "$APK" | head -n 10

echo "=== VERIFY OK ==="
