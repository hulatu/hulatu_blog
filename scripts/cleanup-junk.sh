#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

DRY=1
PURGE_REVIEWS=0
PURGE_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --yes|-y)        DRY=0 ;;
    --purge-reviews) PURGE_REVIEWS=1 ;;
    --purge-build)   PURGE_BUILD=1 ;;
    -h|--help)
      cat <<'HELP'
用法：bash scripts/cleanup-junk.sh [--yes] [--purge-reviews] [--purge-build]

  （无参数）        只预览，不删任何东西
  --yes, -y         真正执行
  --purge-reviews   根目录的评审页直接扔废纸篓（默认是归档到 docs/reviews/ 留档）
  --purge-build     连 public/ 主站构建产物也清掉（下次 deploy.sh 会重建）
HELP
      exit 0 ;;
    *) echo "未知参数：${arg}（用 --help 看用法）" >&2; exit 2 ;;
  esac
done

TRASH_BIN=""
for cand in "$(command -v trash 2>/dev/null)" /usr/bin/trash /opt/homebrew/bin/trash; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then TRASH_BIN="$cand"; break; fi
done

if [ "$DRY" = 0 ] && [ -z "$TRASH_BIN" ]; then
  cat >&2 <<'EOF'
找不到 trash 命令，为安全起见不做删除。
  · 安装：brew install trash
  · 或者：手动把下面的路径拖进访达废纸篓
EOF
  exit 1
fi

if [ "$DRY" = 1 ]; then
  echo "==> 预览模式（不会删除任何东西）。确认后加 --yes 执行。"
else
  echo "==> 执行模式：删除走废纸篓（${TRASH_BIN}）"
fi
echo

REMOVED=0
SKIPPED=0

size_of() { du -sh "$1" 2>/dev/null | awk '{print $1}'; }

BATCH=()
flush_batch() {
  [ "${#BATCH[@]}" -eq 0 ] && return
  for p in "${BATCH[@]}"; do
    if [ ! -e "$p" ]; then
      printf '  跳过(不存在) %s\n' "$p"; SKIPPED=$((SKIPPED+1)); continue
    fi
    sz=$(size_of "$p")
    if [ "$DRY" = 1 ]; then
      printf '  将删除 %-46s %s\n' "$p" "$sz"
      REMOVED=$((REMOVED+1))
    else
      if lsof -- "$p" >/dev/null 2>&1; then
        printf '  占用中，跳过  %s\n' "$p"; SKIPPED=$((SKIPPED+1)); continue
      fi
      if "$TRASH_BIN" "$p" >/dev/null 2>&1 && [ ! -e "$p" ]; then
        printf '  已移入废纸篓 %-42s %s\n' "$p" "$sz"
        REMOVED=$((REMOVED+1))
      else
        printf '  失败 %s\n' "$p"; SKIPPED=$((SKIPPED+1))
      fi
    fi
  done
  BATCH=()
}

section() { echo "── $1"; }
done_section() { flush_batch; echo; }

section "1. .DS_Store（macOS 文件夹元数据，全站忽略、永不部署）"
while IFS= read -r f; do
  BATCH+=("$f")
  [ "${#BATCH[@]}" -ge 10 ] && flush_batch
done < <(find . -name '.DS_Store' -not -path './.git/*' -print 2>/dev/null)
[ "${#BATCH[@]}" -eq 0 ] && echo "  （没有）"
done_section

section "2. Python 字节码缓存 __pycache__/"
while IFS= read -r d; do BATCH+=("$d"); done \
  < <(find . -type d -name '__pycache__' -not -path './.git/*' -print 2>/dev/null)
[ "${#BATCH[@]}" -eq 0 ] && echo "  （没有）"
done_section

section "3. Hugo 构建缓存 .hugo_cache/"
BATCH+=(".hugo_cache")
done_section

section "3b. 本地工具缓存 .wrangler / .workbuddy-ai"
for p in .wrangler .workbuddy-ai; do
  if [ -e "$p" ]; then BATCH+=("$p"); else echo "  （没有 ${p}）"; fi
done
done_section

section "4. 空的 resources/"
if [ -d resources ] && [ -z "$(ls -A resources 2>/dev/null)" ]; then
  BATCH+=("resources")
else
  echo "  （不存在，或非空——非空时请自己看一眼再决定）"
fi
done_section

section "5. .hugo_build.lock（空文件，构建时自动重建）"
[ -e .hugo_build.lock ] && BATCH+=(".hugo_build.lock") || echo "  （没有）"
done_section

section "6. 根目录评审 / 报告页（全站无引用，但 publish.sh 的 git add -A 会把它们推上公开仓库）"
REVIEW_EXIST=""
while IFS= read -r f; do
  [ -n "$f" ] || continue
  REVIEW_EXIST="$REVIEW_EXIST $f"
  printf '  %-34s %s\n' "$f" "$(size_of "$f")"
done < <(find . -maxdepth 1 -name '*-review.html' -print 2>/dev/null | sed 's|^\./||' | sort)

if [ -z "$REVIEW_EXIST" ]; then
  echo "  （没有）"
else
  TRACKED=$(git ls-files -- $REVIEW_EXIST 2>/dev/null | wc -l | tr -d ' ')
  if [ "$TRACKED" != "0" ]; then
    echo "  ⚠️  其中 $TRACKED 个**已被 git 跟踪**（已经在公开仓库里了）："
    echo "     移走文件后还要跑 git rm --cached <文件> 才会从仓库里消失。"
  fi
fi

if [ -z "$REVIEW_EXIST" ]; then
  :
elif [ "$PURGE_REVIEWS" = 1 ]; then
  echo "  → --purge-reviews：直接扔废纸篓"
  for f in $REVIEW_EXIST; do BATCH+=("$f"); done
  flush_batch
else
  echo "  → 归档到 docs/reviews/（保留备查），并让 .gitignore 盖住它"
  if [ "$DRY" = 1 ]; then
    echo "     将创建 docs/reviews/ 并把上面这些移进去"
  else
    mkdir -p docs/reviews
    for f in $REVIEW_EXIST; do
      if mv "$f" "docs/reviews/$f" 2>/dev/null; then
        printf '  已归档 docs/reviews/%s\n' "$f"
      else
        printf '  归档失败 %s\n' "$f"
      fi
    done
  fi
  if grep -qE '^docs/reviews/?$' .gitignore 2>/dev/null; then
    echo "     .gitignore 已有 docs/reviews/ 规则"
  elif [ "$DRY" = 1 ]; then
    echo "     将往 .gitignore 追加一行：docs/reviews/"
  else
    printf '\n# 历次改造的评审页（本地留档，不进公开仓库）\ndocs/reviews/\n' >> .gitignore
    echo "     已追加 docs/reviews/ 到 .gitignore"
  fi
fi
BATCH=()
echo

section "7. 构建产物 public/（默认不动，属于可重建但正在用的东西）"
if [ "$PURGE_BUILD" = 1 ]; then
  BATCH+=("public")
  flush_batch
  echo "  ⚠️  清掉后请立刻跑 ./deploy.sh 重建，否则 up 会部署一个空的 public/"
else
  for d in public; do
    [ -d "$d" ] && printf '  保留 %-28s %s\n' "$d" "$(size_of "$d")"
  done
  echo "  （想连它一起清，加 --purge-build）"
fi
echo

echo "────────────────────────────────────────"
if [ "$DRY" = 1 ]; then
  echo "预览结束：共 $REMOVED 项待处理，$SKIPPED 项跳过。"
  echo "确认无误后执行：bash scripts/cleanup-junk.sh --yes"
else
  echo "完成：$REMOVED 项已移入废纸篓，$SKIPPED 项跳过。"
  echo "注意：「移到废纸篓」不会立刻释放磁盘空间，要清空废纸篓才行。"
  echo "接下来：cd ~/Blog && git status  看改动，再跑 up 发布。"
fi
