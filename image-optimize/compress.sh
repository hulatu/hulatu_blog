#!/bin/bash
# 压缩 originals/ 下的图到 <= 300KB，输出到 optimized/（同名）
set -u
SRC="/Users/hulatu/Blog/image-optimize/originals"
DST="/Users/hulatu/Blog/image-optimize/optimized"
TARGET=300000
LOG="/Users/hulatu/Blog/image-optimize/results.tsv"
mkdir -p "$DST"
: > "$LOG"

sz() { stat -f%z "$1"; }

compress() {
  local in="$1" out="$DST/$1"
  local orig; orig=$(sz "$SRC/$1")
  local kind kindlbl resized="no" method=""
  kind=$(file -b "$SRC/$1")
  local ext="${1##*.}"

  case "$kind" in
    JPEG*) kind=jpg ;;
    PNG*)  kind=png ;;
    GIF*)  kind=gif ;;
    *) kind=other ;;
  esac

  # ---- JPEG 字节 ----
  if [ "$kind" = jpg ]; then
    local q
    for q in 85 80 75 70 65 60 55; do
      magick "$SRC/$1" -auto-orient -strip -sampling-factor 4:2:0 -quality "$q" -interlace JPEG "$out" 2>/dev/null
      [ "$(sz "$out")" -le "$TARGET" ] && { method="JPEG q$q"; break; }
    done
    # 还是太大 → 缩尺寸重试
    if [ ! -f "$out" ] || [ "$(sz "$out")" -gt "$TARGET" ]; then
      local w h nw
      w=$(magick identify -format "%w" "$SRC/$1"); h=$(magick identify -format "%h" "$SRC/$1")
      for pct in 85 75 66 50; do
        nw=$(( w * pct / 100 ))
        for q in 80 70 60; do
          magick "$SRC/$1" -auto-orient -strip -resize "${nw}x" -sampling-factor 4:2:0 -quality "$q" -interlace JPEG "$out" 2>/dev/null
          [ "$(sz "$out")" -le "$TARGET" ] && { method="JPEG ${nw}px q$q"; resized="yes"; break; }
        done
        [ "$(sz "$out")" -le "$TARGET" ] && break
      done
    fi
  fi

  # ---- PNG ----
  if [ "$kind" = png ]; then
    local n
    magick "$SRC/$1" -strip "$out" 2>/dev/null
    if [ "$(sz "$out")" -gt "$TARGET" ]; then
      for n in 255 200 150 100 64 32; do
        magick "$SRC/$1" -strip -dither FloydSteinberg -colors "$n" PNG8:"$out" 2>/dev/null
        [ "$(sz "$out")" -le "$TARGET" ] && { method="PNG ${n}色"; break; }
      done
    else
      method="PNG 重压缩"
    fi
    if [ ! -f "$out" ] || [ "$(sz "$out")" -gt "$TARGET" ]; then
      local w h nw
      w=$(magick identify -format "%w" "$SRC/$1"); h=$(magick identify -format "%h" "$SRC/$1")
      for pct in 90 80 70 60 50; do
        nw=$(( w * pct / 100 ))
        magick "$SRC/$1" -strip -resize "${nw}x" -dither FloydSteinberg -colors 255 PNG8:"$out" 2>/dev/null
        [ "$(sz "$out")" -le "$TARGET" ] && { method="PNG ${nw}px 255色"; resized="yes"; break; }
      done
    fi
  fi

  # ---- GIF ----
  if [ "$kind" = gif ]; then
    local w fps tw
    w=$(magick identify -format "%w" "$SRC/$1[0]")
    local spec
    for spec in "640:14" "512:12" "440:10" "400:10" "360:8" "320:8" "280:6" "240:6"; do
      tw="${spec%%:*}"; fps="${spec##*:}"
      if [ "$w" -gt "$tw" ]; then sc="scale=${tw}:-2:flags=lanczos"; else sc="scale=iw:-2"; fi
      ffmpeg -y -v error -i "$SRC/$1" -vf "fps=${fps},${sc},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" "$out" 2>/dev/null
      [ "$(sz "$out")" -le "$TARGET" ] && { method="GIF ${tw}px ${fps}fps"; break; }
    done
    if [ "$(sz "$out")" ] 2>/dev/null && [ "$(sz "$out")" -lt "$w" ] && [ "$(sz "$out")" -gt "$TARGET" ]; then resized="yes"; fi
    # 判断是否缩过：与最后一档对比
    if [ "${spec:-}" != "640:14" ] && [ -f "$out" ]; then resized="yes"; fi
  fi

  if [ -f "$out" ]; then
    printf "%s\t%s\t%s\t%s\t%s\t%s\n" "$1" "$orig" "$(sz "$out")" "$kind" "$method" "$resized" >> "$LOG"
  else
    printf "%s\t%s\tFAIL\t%s\t\t\n" "$1" "$orig" "$kind" >> "$LOG"
  fi
}

cd "$SRC" || exit 1
for f in *; do
  [ -f "$f" ] || continue
  compress "$f"
  tail -1 "$LOG"
done
echo "=== done ==="
