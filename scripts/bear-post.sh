#!/usr/bin/env bash
# Bear → Hugo：从剪贴板读 Markdown 正文，弹窗收标题 / slug / 分类，生成符合
# scripts/check-content.py 约定的文章，可选直接跑 ./publish.sh 上线。
#
# 用法（全部参数可省，省略的走弹窗）：
#   bash scripts/bear-post.sh [标题] [slug] [分类] [摘要] [draft|publish]
# 测试时可用管道喂正文（不传则读剪贴板）：
#   printf '正文' | bash scripts/bear-post.sh "标题" "slug" "工具" "" draft
set -euo pipefail

export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

CATS=(思考 记录 工具 运动 饮食 健康 学习 科研)
TITLE_APP="Bear → Hugo"

# 非交互测试时设 BEAR_NO_GUI=1：不弹窗，缺参数直接报错
GUI=1
[ -n "${BEAR_NO_GUI:-}" ] && GUI=0

die() { # die 文案：弹窗报错后退出（非交互时只打 stderr）
  printf '!! %b\n' "$1" >&2
  if [ "$GUI" = 1 ]; then
    osascript -e 'on run argv' \
      -e 'display dialog (item 1 of argv) with title "Bear → Hugo" buttons {"好"} default button "好" with icon stop' \
      -e 'end run' "$1" >/dev/null 2>&1 || true
  fi
  exit 1
}

# 弹窗问一行文本；取消返回 1
ask() {
  [ "$GUI" = 1 ] || die "非交互模式缺少参数：$1"
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) default answer (item 2 of argv) with title "Bear → Hugo" buttons {"取消", "确定"} default button "确定"' \
    -e 'return text returned of result' \
    -e 'end run' "$1" "${2:-}" 2>/dev/null
}

# 弹窗选分类；取消返回 1
pick_cat() {
  [ "$GUI" = 1 ] || die "非交互模式缺少参数：分类"
  osascript -e 'on run argv' \
    -e 'choose from list argv with title "Bear → Hugo" with prompt "选择分类" default items {item 1 of argv}' \
    -e 'if result is false then error number -128' \
    -e 'return item 1 of result' \
    -e 'end run' "${CATS[@]}" 2>/dev/null
}

# 两个按钮的选择框；输出按钮文字
choose() { # choose 提示 按钮A 按钮B
  [ "$GUI" = 1 ] || return 1
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title "Bear → Hugo" buttons {(item 2 of argv), (item 3 of argv)} default button (item 2 of argv)' \
    -e 'return button returned of result' \
    -e 'end run' "$1" "$2" "$3" 2>/dev/null
}

notify() { osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "Bear → Hugo"' -e 'end run' "$1" >/dev/null 2>&1 || true; }

# ---------- 1. 取正文 ----------
# 三种来源依次兜底：标准输入（快捷指令「获取剪贴板」传入）→ pbpaste → osascript 读剪贴板。
# 快捷指令的 shell 沙箱里 pbpaste 可能读不到剪贴板，所以首选标准输入。
body=""
if [ $# -ge 1 ] && [[ "$1" == *$'\n'* ]]; then
  body="$1"; shift   # 输入被当成参数传进来时的兜底（正文必然多行）
fi
if [ -z "${body//[[:space:]]/}" ] && [ ! -t 0 ]; then
  body="$(cat 2>/dev/null || true)"
fi
if [ -z "${body//[[:space:]]/}" ]; then
  body="$(pbpaste 2>/dev/null || true)"
fi
if [ -z "${body//[[:space:]]/}" ]; then
  body="$(osascript -e 'the clipboard as text' 2>/dev/null || true)"
fi
if [ -z "${body//[[:space:]]/}" ]; then
  die "剪贴板是空的。先在 Bear 里：编辑 → 拷贝为 → Markdown，再点一次。"
fi
# 去掉首尾空行
body="$(printf '%s\n' "$body" | sed -e '/./,$!d' -e 's/[[:space:]]*$//')"

# ---------- 2. 收参数 ----------
title="${1:-}"
slug="${2:-}"
cat="${3:-}"
summary="${4:-}"
mode="${5:-}"

# 自动摘要：第一段正文（跳过标题、图片、引用、代码块）
py="$(command -v python3 2>/dev/null || true)"
[ -n "$py" ] || py="/opt/homebrew/Caskroom/miniforge/base/bin/python3"
# Bear 的 Markdown 段与段之间没有空行，先规整成标准段落（空行分隔），
# 这样渲染出来是 Typora 那种段落间距，而不是挤在同一个 <p> 里。
if [ -x "$py" ] && [ -f "$ROOT/scripts/bear-paragraphs.py" ]; then
  body="$(printf '%s' "$body" | "$py" "$ROOT/scripts/bear-paragraphs.py" --stdin)"
fi

auto_summary=""; auto_desc=""
if [ -x "$py" ]; then
  auto_summary="$(printf '%s' "$body" | "$py" -c '
import re,sys
body=sys.stdin.read()
paras=[p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
def clean(s):
    s=re.sub(r"!\[[^\]]*\]\([^)]*\)","",s)
    s=re.sub(r"\[([^\]]*)\]\([^)]*\)",r"\1",s)
    s=re.sub(r"^[ \t]*([-*+]|\d+\.)[ \t]+","",s,flags=re.M)
    s=re.sub(r"[`*_>#~]","",s)
    return re.sub(r"\s+"," ",s).strip()
t=""
for p in paras:
    if p.startswith(("#","!","|","<","```","---")): continue
    c=clean(p)
    if len(c)>=8: t=c; break
def cut(t,n):
    return t if len(t)<=n else t[:n].rstrip("，。、；：,.;: ")+"…"
print(cut(t,60)); print(cut(t,120))
')"
  auto_summary="$(printf '%s\n' "$auto_summary" | sed -n 1p)"
  auto_desc="$(printf '%s\n' "$auto_summary" | sed -n 2p)"
fi

while [ -z "$title" ]; do
  title="$(ask "文章标题（会写入 title 和文件名）" "")" || exit $?
  title="$(printf '%s' "$title" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
done

# slug：小写字母 / 数字 / 短横线
norm_slug() { printf '%s' "$1" | tr 'A-Z' 'a-z' | sed -E -e 's/[^a-z0-9]+/-/g' -e 's/^-*//' -e 's/-*$//'; }
slug="$(norm_slug "$slug")"
while [ -z "$slug" ]; do
  raw="$(ask "英文 slug（网址后缀，小写字母/数字/短横线）" "")" || exit $?
  slug="$(norm_slug "$raw")"
done

if [ -z "$cat" ]; then
  cat="$(pick_cat)" || exit $?
fi
case " ${CATS[*]} " in
  *" $cat "*) ;;
  *) die "分类「${cat}」不在白名单里：${CATS[*]}" ;;
esac

if [ -z "$summary" ] && [ "$GUI" = 1 ]; then
  summary="$(ask "摘要 summary（一句话，可直接回车用自动提取的）" "$auto_summary")" || exit $?
fi
[ -n "$summary" ] || summary="$auto_summary"
[ -n "$summary" ] || summary="$title"
[ -n "$auto_desc" ] || auto_desc="$summary"

# ---------- 3. 查重 ----------
target="$ROOT/content/posts/$(printf '%s' "$title" | sed -e 's/[\/:*?"<>|]/ /g' -e 's/[[:space:]]\+/ /g' -e 's/^ //' -e 's/ $//').md"
if [ -e "$target" ]; then
  die "已存在同名文件，没有覆盖：${target#$ROOT/}"
fi
if grep -qE "^slug:[[:space:]]*\"?${slug}\"?[[:space:]]*$" content/posts/*.md 2>/dev/null; then
  die "slug「${slug}」已被占用，换一个。"
fi

# ---------- 4. 写文件 ----------
esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }
now="$(date +"%Y-%m-%dT%H:%M:%S%z" | sed -E 's/([+-][0-9]{2})([0-9]{2})$/\1:\2/')"

{
  printf -- '---\n'
  printf 'title: "%s"\n' "$(esc "$title")"
  printf 'date: %s\n' "$now"
  printf 'lastmod: %s\n' "$now"
  printf 'slug: "%s"\n' "$slug"
  printf 'summary: "%s"\n' "$(esc "$summary")"
  printf 'description: "%s"\n' "$(esc "$auto_desc")"
  printf 'categories: ["%s"]\n' "$cat"
  printf 'featured: false\n'
  printf 'draft: true\n'
  printf -- '---\n\n'
  printf '%s\n' "$body"
} > "$target"

if [ -x "$py" ]; then
  if ! "$py" scripts/check-content.py >/tmp/bear-post-check.log 2>&1; then
    rm -f "$target"
    die "front matter 校验没过，已删掉刚生成的文件：\n$(cat /tmp/bear-post-check.log)"
  fi
fi

# ---------- 5. 草稿 or 发布 ----------
if [ -z "$mode" ]; then
  pick="$(choose "已生成 ${target#$ROOT/}
draft: true（草稿不上线）

现在发布上线吗？" "先存草稿" "发布上线")" || pick="先存草稿"
  case "$pick" in
    "发布上线") mode="publish" ;;
    *) mode="draft" ;;
  esac
fi

if [ "$mode" != "publish" ]; then
  echo "已生成草稿：${target#$ROOT/}"
  exit 0
fi

sed -i '' -e 's/^draft: true$/draft: false/' "$target"
notify "正在校验并推送，约 1 分钟…"
log="/tmp/bear-post-publish.log"
if bash ./publish.sh "博客：新增文章《${title}》" >"$log" 2>&1; then
  ymd="$(printf '%s' "$now" | cut -c1-10 | tr -d '-')"
  url="https://hulatu.com/posts/${ymd:0:4}/${ymd:4:2}/${ymd:6:2}/${slug}/"
  msg="已发布：${url}"
  echo "$msg"
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title "Bear → Hugo" buttons {"好"} default button "好"' \
    -e 'end run' "$msg" >/dev/null 2>&1 || true
else
  tail_out="$(tail -n 12 "$log")"
  echo "发布失败，日志：$log" >&2
  printf '%s\n' "$tail_out" >&2
  osascript -e 'on run argv' \
    -e 'display dialog (item 1 of argv) with title "Bear → Hugo" buttons {"好"} default button "好" with icon stop' \
    -e 'end run' "发布失败（文件已保存，draft 已改 false）。日志：$log

$tail_out" >/dev/null 2>&1 || true
  exit 1
fi
