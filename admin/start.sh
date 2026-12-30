#!/usr/bin/env bash
# 启动本地后台管理：bash admin/start.sh [端口]
set -euo pipefail

cd "$(dirname "$0")/.." || exit 1

if [ -n "${1:-}" ]; then
  export ADMIN_PORT="$1"
fi

NODE_BIN="$(command -v node 2>/dev/null || true)"
if [ -z "$NODE_BIN" ]; then
  for cand in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -x "$cand" ]; then
      NODE_BIN="$cand"
      break
    fi
  done
fi
if [ -z "$NODE_BIN" ]; then
  echo "!! 找不到 node（需要 Node 18+）" >&2
  exit 1
fi

exec "$NODE_BIN" admin/server.mjs
