#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

usage() {
  cat >&2 <<'EOF'
用法：new <posts|weekly>/<文件名>

  new posts/我的新文章
  new weekly/周刊-27
  new posts/my-new-post      # 文件名用英文更好：它是 slug 的兜底来源

  · 文件名里可以带 / 分子目录，比如 new posts/2026/10/我的文章
  · 已存在的文件不会被覆盖，只会被打开
EOF
}

raw="${1:-}"
if [ -z "$raw" ]; then
  usage
  exit 1
fi

raw="${raw%.md}"
raw="${raw#content/}"
raw="${raw#./}"

section="${raw%%/*}"
case "$section" in
  posts|weekly) ;;
  *)
    echo "!! 第一个路径段必须是 posts 或 weekly，你给的是「${section}」" >&2
    usage
    exit 1
    ;;
esac

if [ "$raw" = "$section" ]; then
  echo "!! 缺少文件名。例如：new ${section}/我的新文章" >&2
  exit 1
fi

target="content/${raw}.md"

if [ -e "$target" ]; then
  echo "==> 已存在，不覆盖，直接打开：${target}"
  open "$target"
  exit 0
fi

mkdir -p "$(dirname "$target")" || exit 1

HUGO_BIN="$(command -v hugo 2>/dev/null || true)"
[ -n "$HUGO_BIN" ] || HUGO_BIN="/opt/homebrew/bin/hugo"

if [ ! -x "$HUGO_BIN" ]; then
  echo "!! 找不到 hugo，无法套模板。装好后重试：brew install hugo" >&2
  exit 1
fi

if ! "$HUGO_BIN" new content "${raw}.md"; then
  echo "!! hugo new 失败，文件没有建出来" >&2
  exit 1
fi

if [ ! -e "$target" ]; then
  echo "!! hugo 报告成功，但 ${target} 不存在 —— 检查 archetypes/ 与 content/ 的路径" >&2
  exit 1
fi

echo "==> 已创建：${target}"
echo "    用系统默认应用打开中……"
open "$target" || {
  echo "!! open 失败（默认应用可能没配置 .md）。文件已经建好了，手动打开：${target}" >&2
  exit 0
}

cat <<EOF

接下来：
  1. 写正文
  2. 填 front matter 里的 slug / summary / description / categories / tags
  3. 把 draft 从 true 改成 false
  4. 终端跑 up —— 会自动补标题锚点、刷新 lastmod、生成分享卡、抓图片尺寸，再推送

EOF
