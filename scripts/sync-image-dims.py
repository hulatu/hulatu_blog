from __future__ import annotations

import argparse
import json
import re
import struct
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = ROOT / "data" / "image-dims.json"

MD_IMG = re.compile(r"!\[[^\]]*\]\(\s*(?P<url>[^)\s]+)")
HTML_IMG = re.compile(r"""<img[^>]+src=["']?(?P<url>https?://[^"'\s>]+)""")

UA = {"User-Agent": "hulatu-blog-dim-fetcher/1.0"}

def _jpeg(b: bytes):
    i = 2
    while i < len(b) - 9:
        if b[i] != 0xFF:
            i += 1
            continue
        m = b[i + 1]
        if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
                 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h
        if m in (0xD8, 0xD9) or 0xD0 <= m <= 0xD7:
            i += 2
            continue
        if i + 4 > len(b):
            break
        ln = struct.unpack(">H", b[i + 2:i + 4])[0]
        i += 2 + ln
    return None

def _png(b: bytes):
    if b[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    w, h = struct.unpack(">II", b[16:24])
    return w, h

def _gif(b: bytes):
    if b[:3] != b"GIF":
        return None
    w, h = struct.unpack("<HH", b[6:10])
    return w, h

def _webp(b: bytes):
    if b[:4] != b"RIFF" or b[8:12] != b"WEBP":
        return None
    fourcc = b[12:16]
    if fourcc == b"VP8 ":
        i = b.find(b"\x9d\x01\x2a")
        if i < 0:
            return None
        w, h = struct.unpack("<HH", b[i + 3:i + 7])
        return w & 0x3FFF, h & 0x3FFF
    if fourcc == b"VP8L":
        bits = struct.unpack("<I", b[21:25])[0]
        w = (bits & 0x3FFF) + 1
        h = ((bits >> 14) & 0x3FFF) + 1
        return w, h
    if fourcc == b"VP8X":
        w = int.from_bytes(b[24:27], "little") + 1
        h = int.from_bytes(b[27:30], "little") + 1
        return w, h
    return None

def _ascii_url(url: str) -> str:

    return urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~")

def parse_dimensions(b: bytes):

    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return _png(b)
    if b[:2] == b"\xff\xd8":
        return _jpeg(b)
    if b[:3] == b"GIF":
        return _gif(b)
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return _webp(b)
    return None

def local_path_for(url: str) -> Path | None:

    if not url.startswith("/"):
        return None
    return ROOT / "static" / url.lstrip("/")

def probe_dimensions(url: str, want: int = 262144, timeout: int = 30):

    local = local_path_for(url)
    if local is not None:
        if not local.exists():
            return None, f"本地文件不存在：{local.relative_to(ROOT)}"
        b = local.read_bytes()[:want]
        got = parse_dimensions(b)
        if got:
            return got, None
        return None, f"无法识别的格式（magic={b[:12]!r}）"

    last = None
    for attempt in range(4):
        if attempt:
            time.sleep(1.5 * (2 ** (attempt - 1)))
        req = urllib.request.Request(_ascii_url(url),
                                     headers={**UA, "Range": f"bytes=0-{want - 1}"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read(want)
        except Exception as e:
            last = f"{type(e).__name__}: {e}"
            continue
        got = parse_dimensions(b)
        if got:
            return got, None
        return None, f"无法识别的格式（magic={b[:12]!r}）"
    return None, last

def collect_urls() -> list[str]:
    urls: list[str] = []
    seen: set[str] = set()
    for f in sorted(CONTENT.rglob("*.md")):
        text = f.read_text(encoding="utf-8", errors="replace")
        for m in list(MD_IMG.finditer(text)) + list(HTML_IMG.finditer(text)):
            u = m.group("url")
            if u.startswith("//"):
                u = "https:" + u
            if not (u.startswith("http") or u.startswith("/")):
                continue
            if u not in seen:
                seen.add(u)
                urls.append(u)
    return urls

def write_dims(data: dict[str, list[int]]) -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps({k: data[k] for k in sorted(data)}, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
    )

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true", help="全部重抓（默认只补缺的）")
    ap.add_argument("--check", action="store_true", help="只报告缺失，不联网")
    args = ap.parse_args()

    urls = collect_urls()
    old: dict[str, list[int]] = {}
    if OUT.exists():
        old = json.loads(OUT.read_text(encoding="utf-8"))

    current = set(urls)
    stale = [u for u in old if u not in current]
    missing = [u for u in urls if u not in old]
    print(
        f"content/ 里共 {len(urls)} 个唯一图片 URL；已记录 {len(old)} 个"
        f"（失效 {len(stale)} 个）；缺 {len(missing)} 个"
    )

    if args.check:
        for u in missing:
            print("  缺:", u)
        for u in stale:
            print("  仓库里已不再引用:", u)
        return 1 if (missing or stale) else 0

    for u in stale:
        del old[u]

    todo = urls if args.all else missing
    if not todo:
        if stale:
            write_dims(old)
            print(f"已从 data/image-dims.json 清理 {len(stale)} 条失效记录。")
        else:
            print("没有需要抓的。")
        return 0

    ok = fail = 0
    for n, u in enumerate(todo, 1):
        if n > 1:
            time.sleep(0.25)
        dim, err = probe_dimensions(u)
        if dim:
            old[u] = list(dim)
            ok += 1
            print(f"  [{n}/{len(todo)}] {dim[0]}x{dim[1]}  {u}")
        else:
            fail += 1
            print(f"  [{n}/{len(todo)}] ✗ {err}  {u}")

    write_dims(old)
    print(f"\n写入 {OUT.relative_to(ROOT)}：{len(old)} 条（本次成功 {ok} / 失败 {fail}）")
    return 0 if fail == 0 else 1

if __name__ == "__main__":
    sys.exit(main())
