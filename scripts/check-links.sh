#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v lychee >/dev/null 2>&1; then
  echo "链接检查未验证：没有安装 lychee（macOS: brew install lychee）。" >&2
  echo "「未验证」不等于「通过」——装好后再跑，别把它当成验收第 2 条已过。" >&2
  exit 2
fi

build_dir="${1:-}"
owned_build=""
check_dir=""

cleanup() {
  if [ -n "$check_dir" ]; then
    rm -rf -- "$check_dir"
  fi
  if [ -n "$owned_build" ]; then
    rm -rf -- "$owned_build"
  fi
}
trap cleanup EXIT

if [ -z "$build_dir" ]; then
  owned_build=$(mktemp -d "${TMPDIR:-/tmp}/hb-link-build.XXXXXX")
  hugo --gc --minify --destination "$owned_build" >/dev/null
  build_dir="$owned_build"
fi

if [ ! -d "$build_dir" ]; then
  echo "构建目录不存在：$build_dir" >&2
  exit 1
fi
build_dir=$(cd "$build_dir" && pwd)

check_dir=$(mktemp -d "${TMPDIR:-/tmp}/hb-link-check.XXXXXX")
cp -R "$build_dir/." "$check_dir/"
find "$check_dir" -type f -name '*.html' -exec \
  perl -pi -e 's#https://hulatu\.com/#/#g; s#https://hulatu\.com#/#g' {} +

echo "检查内部链接与锚点：$build_dir"
find "$check_dir" -type f -name '*.html' -print0 |
  xargs -0 lychee \
    --offline \
    --root-dir "$check_dir" \
    --index-files index.html \
    --include-fragments=anchor-only \
    --no-progress \
    --format compact \
    --max-concurrency 12
