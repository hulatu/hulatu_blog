#!/usr/bin/env bash
# 检查脚本的自测：已知坏样本必须被抓出来，已知好样本必须通过；
# 缺 lychee 时链接检查必须明确报「未验证」而不是静默通过。
# 手动跑：bash scripts/test-checkers.sh
set -euo pipefail
cd "$(dirname "$0")/.."

tmp=$(mktemp -d "${TMPDIR:-/tmp}/hb-checkers.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
fail=0

cp -R tests/fixtures/check-html/bad "$tmp/bad"
if bash scripts/check-html.sh "$tmp/bad" >"$tmp/bad.log" 2>&1; then
  echo "!! 坏样本没有被抓出来（check-html 退出码 0）" >&2
  cat "$tmp/bad.log" >&2
  fail=1
fi
for key in "重复 id" "同名 landmark" "img 缺 alt" "标题跳级" \
  "重复锚点 aria-label" "产物污染" "对比度"; do
  if ! grep -q "$key" "$tmp/bad.log"; then
    echo "!! 坏样本没有覆盖到检查项：$key" >&2
    cat "$tmp/bad.log" >&2
    fail=1
  fi
done

cp -R tests/fixtures/check-html/good "$tmp/good"
if ! bash scripts/check-html.sh "$tmp/good" >"$tmp/good.log" 2>&1; then
  echo "!! 好样本被误报" >&2
  cat "$tmp/good.log" >&2
  fail=1
fi
if ! grep -q "问题合计 0 条" "$tmp/good.log"; then
  echo "!! 好样本没有输出「问题合计 0 条」" >&2
  cat "$tmp/good.log" >&2
  fail=1
fi

set +e
PATH=/usr/bin:/bin bash scripts/check-links.sh public >"$tmp/link.log" 2>&1
status=$?
set -e
if [ "$status" -ne 2 ]; then
  echo "!! check-links.sh 在缺少 lychee 时退出码应是 2，实际是 $status" >&2
  cat "$tmp/link.log" >&2
  fail=1
fi
if ! grep -q "未验证" "$tmp/link.log"; then
  echo "!! check-links.sh 缺少 lychee 时没有写明「未验证」" >&2
  cat "$tmp/link.log" >&2
  fail=1
fi

if [ "$fail" -ne 0 ]; then
  echo "检查器自测失败。" >&2
  exit 1
fi
echo "检查器自测通过：坏样本被抓住，好样本通过，缺 lychee 时明确报「未验证」。"
