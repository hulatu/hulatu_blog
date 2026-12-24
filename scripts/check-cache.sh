#!/usr/bin/env bash

set -uo pipefail

HOST="https://hulatu.com"
TIMEOUT=15

fetch() {
  curl -s -m "$TIMEOUT" -D - -o /dev/null "$1" 2>/dev/null \
    | tr -d '\r' \
    | grep -vi 'connection established' \
    | grep -v '^HTTP/[0-9.]* 1[0-9][0-9]' \
    | grep -v '^link: <https://img\.hulatu\.com>; rel=preconnect'
}

val() {
  printf '%s\n' "$1" | grep -i "^$2" | head -1 | sed 's/^[^:]*:[[:space:]]*//'
}

header() { printf '\n\033[1m%s\033[0m\n' "$1"; }

header "① 首页 /（走边缘缓存）"
H_ROOT=$(fetch "$HOST/")
if [ -z "$H_ROOT" ]; then
  echo "    ⚠️  拿不到响应 —— 网络问题，稍后重试，**别当成「没上线」**"
  exit 2
fi
printf '%s\n' "$H_ROOT" | grep -iE '^(HTTP/[0-9.]+ |cf-cache-status:|age:|cache-control:|last-modified:)' | sed 's/^/    /'

header "② 首页 /?cb=随机（绕过缓存，看源站真实版本）"
H_CB=$(fetch "$HOST/?cb=$RANDOM$RANDOM")
printf '%s\n' "$H_CB" | grep -iE '^(HTTP/[0-9.]+ |cf-cache-status:|age:|cache-control:|last-modified:)' | sed 's/^/    /'

header "③ 归档页（HTML 按 _headers 走 300 秒短缓存，可能为 HIT / MISS / EXPIRED / DYNAMIC）"
for p in /posts/ /archive/; do
  st=$(val "$(fetch "$HOST$p")" 'cf-cache-status:')
  printf '    %-12s %s\n' "$p" "${st:-无响应}"
done

header "④ /index.json（搜索索引，按构建版本取）"
INDEX_HTML=$(curl -s -m "$TIMEOUT" "$HOST/" 2>/dev/null)
INDEX_VER=$(printf '%s' "$INDEX_HTML" | grep -o 'name=index-version[^>]*' | head -1 | sed -n 's/.*content="\{0,1\}\([^" >]*\).*/\1/p')
INDEX_URL="$HOST/index.json"
[ -n "$INDEX_VER" ] && INDEX_URL="$INDEX_URL?v=$INDEX_VER"
echo "    version: ${INDEX_VER:-未找到} -> $INDEX_URL"
H_INDEX=$(fetch "$INDEX_URL")
printf '%s\n' "$H_INDEX" | grep -iE '^(HTTP/[0-9.]+ |cf-cache-status:|age:|cache-control:)' | sed 's/^/    /'
ST_INDEX=$(val "$H_INDEX" 'cf-cache-status:')
AGE_INDEX=$(val "$H_INDEX" 'age:')
if [ "$ST_INDEX" = "HIT" ] && [ -n "${AGE_INDEX:-}" ] && [ "$AGE_INDEX" -le 300 ] 2>/dev/null; then
  echo "    ✅ 命中边缘缓存且在 300 秒内"
elif [ "$ST_INDEX" = "HIT" ]; then
  echo "    ⚠️ 已 HIT，但 age=${AGE_INDEX:-?}s > 300：边缘 TTL 被设长。"
  echo "       URL 带构建版本，下一次发布会换 key；想严格 300 秒就去 Cache Rules 改 /index.json 的 Edge TTL。"
elif [ "$ST_INDEX" = "MISS" ] || [ "$ST_INDEX" = "DYNAMIC" ]; then
  echo "    ⚠️ 首次请求 / 未缓存（cf-cache-status: ${ST_INDEX:-无响应}）；带版本号的第一次 MISS 正常，第二次应 HIT。"
else
  echo "    ⚠️ 未命中（cf-cache-status: ${ST_INDEX:-无响应}）：检查 /index.json 的 Cache Rule 是否已建。"
fi

ST_ROOT=$(val "$H_ROOT" 'cf-cache-status:')
AGE_ROOT=$(val "$H_ROOT" 'age:')

hash_stdin() {
  if command -v md5 >/dev/null 2>&1; then md5 -q
  else md5sum | awk '{print $1}'; fi
}
strip_cf() {
  perl -0pe 's{<script>\(function\(\)\{function c\(\).*?</script>}{}gs'
}
BODY_ROOT=$(curl -s -m "$TIMEOUT" "$HOST/" 2>/dev/null)
BODY_CB=$(curl -s -m "$TIMEOUT" "$HOST/?cb=$RANDOM$RANDOM" 2>/dev/null)
HASH_ROOT=$(printf '%s' "$BODY_ROOT" | strip_cf | hash_stdin)
HASH_CB=$(printf '%s' "$BODY_CB" | strip_cf | hash_stdin)

header "结论"
if [ -z "$BODY_CB" ] || [ -z "$BODY_ROOT" ]; then
  echo "    ⚠️  有一边没拿到响应（网络抖动），只报缓存状态、不比对内容。"
else
  echo "    边缘副本指纹：${HASH_ROOT:-?}"
  echo "    源站当前指纹：${HASH_CB:-?}"
fi

if [ "$ST_ROOT" = "HIT" ] && [ -n "${AGE_ROOT:-}" ] && [ "$AGE_ROOT" -le 300 ] 2>/dev/null; then
  echo
  echo "    ✅ 首页命中边缘缓存且在 TTL 内（cf-cache-status: HIT, age: ${AGE_ROOT}s ≤ 300）"
  echo "       这是 MAINTENANCE.md「缓存与响应头」写的目标状态：边缘 TTL 300 秒。"
  if [ -n "$BODY_ROOT" ] && [ -n "$BODY_CB" ] && [ "$HASH_ROOT" != "$HASH_CB" ]; then
    echo "       （两边内容不一致是正常的：age 还没到 300，边缘副本就是上一次回源的结果）"
  fi
  exit 0
elif [ "$ST_ROOT" = "HIT" ] && [ -n "${AGE_ROOT:-}" ] && [ "$AGE_ROOT" -gt 900 ] 2>/dev/null; then
  echo
  echo "    ❌ 首页被边缘缓存锁住了（cf-cache-status: HIT, age: ${AGE_ROOT}s > 900）"
  if [ -n "$BODY_ROOT" ] && [ -n "$BODY_CB" ] && [ "$HASH_ROOT" != "$HASH_CB" ]; then
    echo "       ⚠️ 两边内容不一致 —— 访客此刻看到的就是过期页面。"
  elif [ -n "$BODY_CB" ]; then
    echo "       （两边内容暂时一致，但 TTL 明显不是 300 秒：另有更长的 Edge TTL 规则）"
  fi
  echo
  echo "    临时：Cloudflare 后台 → Caching → Purge Cache → Custom Purge"
  echo "          填 https://hulatu.com/"
  echo "    根治：Caching → Cache Rules → 检查有没有别的规则把边缘 TTL 设长了，"
  echo "          只保留一条：路径结尾为 / → 符合条件则缓存 → 边缘 TTL 300 秒。"
  echo "    （完整说明见 MAINTENANCE.md「缓存与响应头」与 Cloudflare 区域的缓存规则）"
  exit 1
elif [ "$ST_ROOT" = "BYPASS" ]; then
  echo
  echo "    ❌ 后台还有「绕过缓存」的规则（cf-cache-status: BYPASS）"
  echo "       MAINTENANCE.md「缓存与响应头」要求 HTML 走 300 秒边缘缓存，BYPASS 与之冲突。"
  echo "       去 Caching → Cache Rules 删掉 bypass_cache_for_html，改成「符合条件则缓存 + 边缘 TTL 300」。"
  exit 1
elif [ "$ST_ROOT" = "HIT" ] && [ -n "${AGE_ROOT:-}" ] && [ "$AGE_ROOT" -gt 300 ] 2>/dev/null; then
  echo
  echo "    ⚠️  命中边缘但 age=${AGE_ROOT}s，超出 300 秒 TTL"
  echo "       可能边缘 TTL 被设成了 600/900，也可能是另一条规则在起作用；不超过 900 可接受。"
  exit 0
elif [ "$ST_ROOT" = "DYNAMIC" ] || [ "$ST_ROOT" = "MISS" ] || [ "$ST_ROOT" = "EXPIRED" ]; then
  echo "    ⚠️  首页没进边缘缓存（cf-cache-status: ${ST_ROOT}）"
  echo "       不是「被锁住」，但也没达到 MAINTENANCE.md「缓存与响应头」的目标状态。"
  echo "       若后台 Cache Rule 已配好，第二次请求应该变成 HIT；一直是 DYNAMIC 说明规则没命中。"
  exit 0
else
  echo "    ⚠️  状态不明：cf-cache-status=${ST_ROOT:-空} age=${AGE_ROOT:-空}"
  echo "       可能是刚 Purge 过或边缘正在刷新，过一分钟再跑一次。"
  exit 0
fi
