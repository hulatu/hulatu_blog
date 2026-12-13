#!/usr/bin/env bash

set -euo pipefail
cd "$(dirname "$0")/.."

build_dir="${1:-}"
owned_build=""

cleanup() {
  if [ -n "$owned_build" ]; then
    rm -rf -- "$owned_build"
  fi
}
trap cleanup EXIT

if [ -z "$build_dir" ]; then
  if ! command -v hugo >/dev/null 2>&1; then
    echo "没有指定目录，本机也没有 hugo —— 先构建，再 bash scripts/check-html.sh public" >&2
    exit 2
  fi
  owned_build=$(mktemp -d "${TMPDIR:-/tmp}/hb-html-build.XXXXXX")
  hugo --gc --minify --destination "$owned_build" >/dev/null
  build_dir="$owned_build"
fi

if [ ! -d "$build_dir" ]; then
  echo "构建目录不存在：$build_dir" >&2
  exit 2
fi

# 检查逻辑单独成文件：scripts/check_html.py，便于用已知坏样本自测。
python_bin=""
for cand in "${PYTHON_BIN:-}" "$(command -v python3 2>/dev/null)" /usr/bin/python3; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then
    python_bin="$cand"
    break
  fi
done
if [ -z "$python_bin" ]; then
  echo "HTML 检查未验证：找不到 python3（装一个，或设置 PYTHON_BIN）。" >&2
  exit 2
fi
"$python_bin" scripts/check_html.py "$build_dir"
