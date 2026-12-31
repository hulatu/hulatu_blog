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

echo "==> 1/6 查看改动状态"
git status

echo "==> 2/6 同步派生数据与分享卡"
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
  # 先把 Bear 风格的单换行段落补成空行分隔（Typora 式段落），再跑其它派生数据脚本
  if ! "$PYTHON_BIN" scripts/bear-paragraphs.py; then
    echo "    !! Bear 段落规整失败，这次新文章的段间距可能不对（不影响发布）" >&2
  fi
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

echo "==> 3/6 发布前校验（构建 + 内容 + 链接 + HTML + 拼音）"
if ! bash scripts/preflight.sh; then
  echo "!! 发布前校验没通过：本次没有提交，也没有推送。修好后再运行一次。" >&2
  exit 1
fi

echo "==> 4/6 提交本地改动"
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
  echo "   先把这些临时文件删除或移到仓库外，再重跑 ./publish.sh。" >&2
  exit 1
fi
# 只提交白名单路径：仓库是公开的，git add -A 会把任何没被 ignore 的
# 私人文件（导出 CSV、截图、笔记）一起推上去，而且进了历史就很难撤回。
ADD_PATHS=()
for p in content data static layouts assets scripts archetypes tests functions admin \
  .github hugo.toml .gitignore README.md CLAUDE.md DESIGN.md MAINTENANCE.md \
  deploy.sh publish.sh; do
  [ -e "$p" ] && ADD_PATHS+=("$p")
done
if [ ${#ADD_PATHS[@]} -eq 0 ]; then
  echo "!! 发布白名单里的路径都不存在，已停止。" >&2
  exit 1
fi
if ! git add -A -- "${ADD_PATHS[@]}"; then
  echo "!! git add 失败，已停止（否则未提交的改动会被当成「没有改动」）。" >&2
  exit 1
fi

# 之前手动暂存过、但不在白名单里的文件同样会被 commit 带上，先拦下来。
# core.quotePath=false：否则中文文件名会被转义成 "content/..."，正则匹配不上。
STAGED_OUTSIDE=$(git -c core.quotePath=false diff --cached --name-only \
  | grep -vE '^(content|data|static|layouts|assets|scripts|archetypes|tests|functions|admin|\.github)/|^(hugo\.toml|\.gitignore|README\.md|CLAUDE\.md|DESIGN\.md|MAINTENANCE\.md|deploy\.sh|publish\.sh)$' \
  || true)
if [ -n "$STAGED_OUTSIDE" ]; then
  echo "!! 暂存区里有发布白名单之外的文件，已停止提交：" >&2
  printf '%s\n' "$STAGED_OUTSIDE" >&2
  echo "   先 git restore --staged <文件> 把它们移出暂存区，再重跑 ./publish.sh。" >&2
  exit 1
fi

# 白名单之外的改动只提示、不提交，避免误把无关文件带上公开仓库。
LEFTOVER=$(git status --porcelain -uall \
  | awk 'substr($0,1,2)=="??" || substr($0,2,1)=="M" || substr($0,2,1)=="D"' \
  || true)
if [ -n "$LEFTOVER" ]; then
  echo "!! 以下改动不在发布白名单，本次不会提交：" >&2
  printf '%s\n' "$LEFTOVER" >&2
  echo "   确认要发布的话，手动 git add 后再运行一次 ./publish.sh。" >&2
fi
if git diff --cached --quiet; then
  echo "    没有需要提交的本地改动"
else
  if ! git commit -m "$COMMIT_MSG"; then
    echo "!! 本地提交失败，请先检查 git 配置" >&2
    exit 1
  fi
fi

echo "==> 5/6 推送本地改动到 GitHub"
if ! git push origin main; then
  echo "    !! 推送失败（远端可能有新提交），先继续，稍后拉取后补推" >&2
fi

echo "==> 6/6 从 GitHub 拉取并完整推送"
if ! git pull --rebase origin main; then
  echo "!! git pull 失败（可能有冲突）。本地改动已先提交，不会丢，处理完冲突后重试即可" >&2
  exit 1
fi

if ! git push origin main; then
  echo "!! git push 失败。改动已提交在本地，网络恢复后重试 ./publish.sh 即可" >&2
  exit 1
fi
echo "完成：已提交并推送到 GitHub，托管平台会自动重新构建"
echo "提醒：若 Cloudflare 的 /index.json 边缘 TTL 不是 300 秒，发布后 Purge /index.json，否则搜索索引会滞后。"
