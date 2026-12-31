#!/usr/bin/env bash
# 发布前校验：在临时目录构建，再跑内容 / 链接 / HTML / 拼音四项检查。
# 任何一项失败都以非零退出；publish.sh 据此在提交之前停手。
# 手动跑：bash scripts/preflight.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# macOS 的 .DS_Store 在 static/ 里会被原样拷进构建产物。
find static -name .DS_Store -delete 2>/dev/null || true

hugo_bin=""
if [ -n "${HUGO_BIN:-}" ]; then
  hugo_bin="$HUGO_BIN"
elif command -v hugo >/dev/null 2>&1; then
  hugo_bin=$(command -v hugo)
elif [ -x /opt/homebrew/bin/hugo ]; then
  hugo_bin=/opt/homebrew/bin/hugo
else
  echo "!! 发布前校验需要 hugo：brew install hugo，或设置 HUGO_BIN" >&2
  exit 2
fi

python_bin=""
for cand in "${PYTHON_BIN:-}" "$(command -v python3 2>/dev/null)" \
  /opt/homebrew/Caskroom/miniforge/base/bin/python3 \
  /usr/local/bin/python3; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then
    python_bin="$cand"
    break
  fi
done
if [ -z "$python_bin" ]; then
  echo "!! 发布前校验需要 python3：装一个，或设置 PYTHON_BIN" >&2
  exit 2
fi

stage=$(mktemp -d "${TMPDIR:-/tmp}/hb-preflight.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT

echo "  · 构建到临时目录（不动 public/）"
"$hugo_bin" --minify --gc --destination "$stage" >/dev/null

echo "  · front matter 约定"
"$python_bin" scripts/check-content.py

echo "  · Bear 段落空行"
if ! "$python_bin" scripts/bear-paragraphs.py --check; then
  echo "    （提示：以上文章还是 Bear 单换行段落，跑 python3 scripts/bear-paragraphs.py 规整；./publish.sh 会自动处理）" >&2
fi

echo "  · 内部链接与锚点"
bash scripts/check-links.sh "$stage"

echo "  · HTML 结构与对比度"
bash scripts/check-html.sh "$stage"

echo "  · 中文标题锚点字典"
"$python_bin" scripts/sync-pinyin.py --check

echo "发布前校验通过：构建零报错，内容 / 链接 / HTML / 拼音均无问题。"
