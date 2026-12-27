#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends curl ca-certificates openssl
if ! command -v code-server >/dev/null 2>&1; then
  VERSION="4.96.4"
  ARCHIVE="/tmp/code-server-${VERSION}-linux-arm64.tar.gz"
  curl -fsSL "https://github.com/coder/code-server/releases/download/v${VERSION}/code-server-${VERSION}-linux-arm64.tar.gz" -o "$ARCHIVE"
  mkdir -p /opt/code-server
  tar -xzf "$ARCHIVE" -C /opt/code-server --strip-components=1
  ln -sf /opt/code-server/bin/code-server /usr/local/bin/code-server
  rm -f "$ARCHIVE"
fi
mkdir -p /home/space/.config/code-server
if [[ ! -s /home/space/.config/code-server/config.env ]]; then
  echo "PASSWORD=$(openssl rand -hex 16)" > /home/space/.config/code-server/config.env
  chmod 600 /home/space/.config/code-server/config.env
fi
echo "[SpaceOS] code-server ARM64 installed."
