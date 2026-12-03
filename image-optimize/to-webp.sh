#!/bin/bash
# 从 originals/ 转 WebP 到 webp/，目标 <=300KB；GIF 保帧数
set -u
SRC="/Users/hulatu/Blog/image-optimize/originals"
DST="/Users/hulatu/Blog/image-optimize/webp"
TARGET=300000
LOG="/Users/hulatu/Blog/image-optimize/webp-results.tsv"
mkdir -p "$DST"
: > "$LOG"

sz() { stat -f%z "$1"; }

frames() { ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of default=nw=1:nk=1 "$1" 2>/dev/null; }

convert() {
  local in="$1" base="${1%.*}" out="$DST/${1%.*}.webp"
  local orig; orig=$(sz "$SRC/$1")
  local kind; kind=$(file -b "$SRC/$1")
  local method=""

  if [ "${kind%% *}" = "GIF" ]; then
    # 动图：ffmpeg libwebp 动画，从宽松到收紧
    local w; w=$(magick identify -format "%w" "$SRC/$1[0]")
    local nf; nf=$(magick identify "$SRC/$1" 2>/dev/null | wc -l | tr -d ' ')
    local spec q tw fps
    for spec in "800:14:70" "720:12:70" "640:12:65" "560:12:60" "480:10:60" "420:10:55" "360:8:55" "300:8:50" "260:6:50" "208:6:50"; do
      tw="${spec%%:*}"; rest="${spec#*:}"; fps="${rest%%:*}"; q="${rest##*:}"
      if [ "$w" -gt "$tw" ]; then sc="scale=${tw}:-2:flags=lanczos"; else sc="scale=iw:-2"; fi
      ffmpeg -y -v error -i "$SRC/$1" -vf "fps=${fps},${sc}" -c:v libwebp -lossless 0 -q:v "$q" -compression_level 5 -loop 0 -an "$out" 2>/dev/null || continue
      [ "$(sz "$out")" -le "$TARGET" ] && { method="webp动图 ${tw}px ${fps}fps q$q"; break; }
    done
    local nf2; nf2=$(frames "$out")
    printf "%s\t%s\t%s\t%s\t帧%s->%s\n" "$1" "$orig" "$(sz "$out" 2>/dev/null || echo FAIL)" "$method" "$nf" "$nf2" >> "$LOG"
    return
  fi

  if [ "${kind%% *}" = "PNG" ]; then
    # 先试无损（截图类通常又小又无失真）
    magick "$SRC/$1" -strip -define webp:lossless=true -quality 90 "$out" 2>/dev/null
    if [ "$(sz "$out")" -le "$TARGET" ]; then method="webp无损"; fi
    local q
    if [ -z "$method" ]; then
      for q in 85 80 75 70 65 60; do
        magick "$SRC/$1" -strip -quality "$q" "$out" 2>/dev/null
        [ "$(sz "$out")" -le "$TARGET" ] && { method="webp q$q"; break; }
      done
    fi
    # 缩尺寸兜底
    if [ -z "$method" ] || [ ! -f "$out" ]; then
      local w; w=$(magick identify -format "%w" "$SRC/$1")
      for pct in 90 80 70; do
        for q in 80 70 60; do
          magick "$SRC/$1" -strip -resize "$(( w * pct / 100 ))x" -quality "$q" "$out" 2>/dev/null
          [ "$(sz "$out")" -le "$TARGET" ] && { method="webp ${pct}% q$q"; break; }
        done
        [ "$(sz "$out")" -le "$TARGET" ] && break
      done
    fi
  else
    # JPEG 字节：有损循环
    local q
    for q in 85 80 75 70 65 60; do
      magick "$SRC/$1" -auto-orient -strip -quality "$q" "$out" 2>/dev/null
      [ "$(sz "$out")" -le "$TARGET" ] && { method="webp q$q"; break; }
    done
    if [ ! -f "$out" ] || [ "$(sz "$out")" -gt "$TARGET" ]; then
      local w; w=$(magick identify -format "%w" "$SRC/$1")
      for pct in 90 80 70 60; do
        for q in 75 65 55; do
          magick "$SRC/$1" -auto-orient -strip -resize "$(( w * pct / 100 ))x" -quality "$q" "$out" 2>/dev/null
          [ "$(sz "$out")" -le "$TARGET" ] && { method="webp ${pct}% q$q"; break; }
        done
        [ "$(sz "$out")" -le "$TARGET" ] && break
      done
    fi
  fi

  printf "%s\t%s\t%s\t%s\n" "$1" "$orig" "$(sz "$out" 2>/dev/null || echo FAIL)" "$method" >> "$LOG"
}

cd "$SRC" || exit 1
for f in *; do [ -f "$f" ] || continue; convert "$f"; tail -1 "$LOG"; done
echo "=== done ==="
