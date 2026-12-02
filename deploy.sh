#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if lsof -iTCP:1313 -sTCP:LISTEN -P >/dev/null 2>&1; then
  echo "警告：检测到 hugo server 正在 1313 端口运行，它会覆盖 public/ 的构建产物。" >&2
  echo "建议先停掉它再部署，否则构建完成后 public/ 可能又被写回调试内容。" >&2
fi

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

find static -name .DS_Store -delete 2>/dev/null || true

hugo --gc --minify --destination "$STAGE"

if rg -q "livereload" "$STAGE/index.html" 2>/dev/null; then
  echo "构建异常：产物包含 livereload，已中止，请先停掉 hugo server。" >&2
  exit 1
fi

./scripts/check-links.sh "$STAGE"

rsync -a --delete "$STAGE/" public/
echo "完成：已生成生产构建到 public/（无调试脚本）。"
