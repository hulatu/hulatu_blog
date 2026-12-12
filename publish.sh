#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")" || exit 1

if [ -e .git/index.lock ]; then
  echo "!! 发现 .git/index.lock：可能有 Git 进程未退出，或上次操作被中断。" >&2
  echo "   确认没有 git 进程后执行：rm -f .git/index.lock，再重跑 ./publish.sh" >&2
  exit 1
fi
if [ -d .git/rebase-merge ] || [ -d .git/rebase-apply ]; then
  echo "!! 仓库里有未完成的 rebase。先 git status 解决冲突（或 git rebase --abort）后再发布。" >&2
  exit 1
fi

echo "==> 1/5 查看改动状态"
git status

echo "==> 2/5 提交本地改动"
PYTHON_BIN=""
for cand in "$(command -v python3 2>/dev/null)" \
  /opt/homebrew/Caskroom/miniforge/base/bin/python3 \
  /usr/local/bin/python3; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then
    PYTHON_BIN="$cand"
    break
  fi
done

if [ -n "$PYTHON_BIN" ]; then
  if ! "$PYTHON_BIN" scripts/sync-pinyin.py; then
    echo "    !! 拼音字典补字失败，这次新加的生僻字标题会回退成 #%E4... 这种链接（不影响发布）" >&2
  fi
  if ! "$PYTHON_BIN" scripts/sync-lastmod.py; then
    echo "    !! 刷新 lastmod 失败，这次改过的文章页可能不显示「更新于」（不影响发布）" >&2
  fi
  if ! "$PYTHON_BIN" scripts/sync-image-dims.py; then
    echo "    !! 图片尺寸同步失败（可能断网），这次新加的图会缺 width/height（不影响发布）" >&2
  fi
  if ! "$PYTHON_BIN" scripts/sync-image-colors.py; then
    echo "    !! 图片主色同步失败（可能断网），这次新加的图占位是浅灰（不影响发布）" >&2
  fi
else
  echo "    !! 跳过发布前脚本（锚点补全 / lastmod 刷新 / 图片尺寸）：没找到可用的 python3" >&2
fi

NODE_BIN=""
for cand in "$(command -v node 2>/dev/null)" \
  /opt/homebrew/bin/node \
  /Users/hulatu/.workbuddy-ai/binaries/node/versions/22.22.2-6/bin/node; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then
    NODE_BIN="$cand"
    break
  fi
done

OG_NODE_PATH=""
for cand in "${NODE_PATH:-}" \
  /Users/hulatu/.workbuddy-ai/binaries/node/workspace/node_modules \
  "$(npm root -g 2>/dev/null)"; do
  if [ -n "$cand" ] && [ -d "$cand/sharp" ]; then
    OG_NODE_PATH="$cand"
    break
  fi
done

if [ -n "$NODE_BIN" ] && [ -n "$OG_NODE_PATH" ]; then
  if ! NODE_PATH="$OG_NODE_PATH" "$NODE_BIN" scripts/gen-og.js; then
    echo "    !! 分享卡生成失败，这次新加的文章会退回站点的兜底图（不影响发布）" >&2
  fi
else
  echo "    !! 跳过分享卡生成：没找到 node 或 sharp" >&2
  echo "       手动补跑：NODE_PATH=/Users/hulatu/.workbuddy-ai/binaries/node/workspace/node_modules node scripts/gen-og.js" >&2
fi

COMMIT_MSG=""
if [ -n "${1:-}" ]; then
  COMMIT_MSG="$1"
else
  _changed=$(git status --porcelain 2>/dev/null | awk '{print $2}')
  _non_content=$(echo "$_changed" | grep -v '^content/' | grep -v '^$' || true)
  if [ -z "$_non_content" ]; then
    _default="博客：新增/修改文章"
  else
    _default="博客：更新站点"
  fi
  unset _changed _non_content
  if [ -t 0 ] && [ -t 1 ]; then
    printf "提交信息（直接回车用默认值「%s」）：" "$_default"
    IFS= read -r COMMIT_MSG </dev/tty || COMMIT_MSG=""
  fi
  [ -z "$COMMIT_MSG" ] && COMMIT_MSG="$_default"
  unset _default
fi
JUNK=$(git status --porcelain --untracked-files=all | grep -E '^\?\?' | grep -E '(^|/)\.workbuddy-ai/|(^|/).*-review\.html$|(^|/)\.claude/skills/|(^|/)\.DS_Store$' || true)
if [ -n "$JUNK" ]; then
  echo "!! 检测到不该进仓库的临时文件，已停止提交：" >&2
  printf '%s\n' "$JUNK" >&2
  echo "   先跑 bash scripts/cleanup-junk.sh --yes，或把它们移到仓库外。" >&2
  exit 1
fi
if ! git add -A; then
  echo "!! git add 失败，已停止（否则未提交的改动会被当成「没有改动」）。" >&2
  exit 1
fi
if git diff --cached --quiet; then
  echo "    没有需要提交的本地改动"
else
  if ! git commit -m "$COMMIT_MSG"; then
    echo "!! 本地提交失败，请先检查 git 配置" >&2
    exit 1
  fi
fi

echo "==> 3/5 推送本地改动到 GitHub"
if ! git push origin main; then
  echo "    !! 推送失败（远端可能有新提交），先继续，稍后拉取后补推" >&2
fi

echo "==> 4/5 从 GitHub 拉取远端提交"
if ! git pull --rebase origin main; then
  echo "!! git pull 失败（可能有冲突）。本地改动已先提交，不会丢，处理完冲突后重试即可" >&2
  exit 1
fi

echo "==> 5/5 完整推送"
if ! git push origin main; then
  echo "!! git push 失败。改动已提交在本地，网络恢复后重试 ./publish.sh 即可" >&2
  exit 1
fi
echo "完成：已提交并推送到 GitHub，托管平台会自动重新构建"
echo "提醒：若 Cloudflare 的 /index.json 边缘 TTL 不是 300 秒，发布后 Purge /index.json，否则搜索索引会滞后。"
