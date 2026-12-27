#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  bash ca-certificates curl wget git build-essential python3 python3-pip python3-venv \
  vim nano tmux ripgrep jq unzip zip tar procps sqlite3 openssh-client openssl
echo "[SpaceOS] Dev Essentials installed."
