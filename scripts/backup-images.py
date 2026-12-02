
from __future__ import annotations

import argparse
import hashlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCAN_DIRS = ("content", "data")
SCAN_SUFFIXES = {".md", ".json", ".yaml", ".yml", ".toml", ".html"}

URL_RE = re.compile(
    r"https://img\.hulatu\.com/post/[^\s)\"'<>\]`（）。，、；：]+?\.(?:jpe?g|png|webp|gif|avif|svg)",
    re.IGNORECASE,
)
PLACEHOLDERS = {"XX"}

UA = "hulatu-blog-backup/1.0 (+https://hulatu.com/)"
TIMEOUT = 30
RETRIES = 3

def collect_urls() -> list[str]:
    urls: set[str] = set()
    for d in SCAN_DIRS:
        for path in (ROOT / d).rglob("*"):
            if path.is_file() and path.suffix.lower() in SCAN_SUFFIXES:
                text = path.read_text(encoding="utf-8", errors="replace")
                urls.update(URL_RE.findall(text))
    return sorted(
        u for u in urls
        if Path(urllib.parse.unquote(urllib.parse.urlsplit(u).path)).stem not in PLACEHOLDERS
    )

def local_path(dest: Path, url: str) -> Path:
    rel = urllib.parse.unquote(urllib.parse.urlsplit(url).path).lstrip("/")
    return dest / "images" / rel

def request_url(url: str) -> str:

    parts = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit(parts._replace(path=urllib.parse.quote(parts.path, safe="/%")))

def fetch(url: str, method: str = "GET") -> tuple[int, bytes, int | None]:
    req = urllib.request.Request(request_url(url), method=method, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        length = resp.headers.get("Content-Length")
        body = resp.read() if method == "GET" else b""
        return resp.status, body, int(length) if length and length.isdigit() else None

def mirror(url: str, target: Path) -> str:

    if target.is_file():
        try:
            _, _, remote_size = fetch(url, "HEAD")
            if remote_size is None or remote_size == target.stat().st_size:
                return "skip"
        except Exception:
            return "skip"
    last: Exception | None = None
    for attempt in range(RETRIES):
        try:
            status, body, _ = fetch(url)
            if status != 200 or not body:
                raise RuntimeError(f"HTTP {status}，{len(body)} 字节")
            existed = target.is_file()
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp = target.with_suffix(target.suffix + ".part")
            tmp.write_bytes(body)
            tmp.replace(target)
            return "updated" if existed else "new"
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                raise RuntimeError("404，图床上已经没有这张图") from exc
            last = exc
        except Exception as exc:
            last = exc
        time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(str(last))

def main() -> int:
    parser = argparse.ArgumentParser(description="镜像正文引用的图床图片到备份目录")
    parser.add_argument("dest", help="备份目录（与 backup-blog.sh 的 DEST 相同）")
    parser.add_argument("--dry-run", action="store_true", help="只列出会备份哪些图，不下载")
    args = parser.parse_args()

    dest = Path(args.dest).expanduser().resolve()
    urls = collect_urls()
    print(f"图床图片：正文共引用 {len(urls)} 张")

    if args.dry_run:
        have = sum(1 for u in urls if local_path(dest, u).is_file())
        print(f"备份目录里已有 {have} 张，需下载 {len(urls) - have} 张（只检查，不写入）")
        return 0

    counts = {"skip": 0, "new": 0, "updated": 0}
    failed: list[tuple[str, str]] = []
    rows: list[str] = []
    for i, url in enumerate(urls, 1):
        target = local_path(dest, url)
        try:
            counts[mirror(url, target)] += 1
        except Exception as exc:
            failed.append((url, str(exc)))
        if target.is_file():
            data = target.read_bytes()
            rows.append("\t".join([url, target.relative_to(dest).as_posix(),
                                   str(len(data)), hashlib.sha256(data).hexdigest()]))
        if i % 50 == 0:
            print(f"  …{i}/{len(urls)}")

    manifest = dest / "images" / "manifest.tsv"
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text("url\tpath\tbytes\tsha256\n" + "\n".join(rows) + "\n", encoding="utf-8")

    total = sum(int(r.split("\t")[2]) for r in rows)
    print(
        f"图片备份：新增 {counts['new']}、更新 {counts['updated']}、未变 {counts['skip']}，"
        f"共 {len(rows)} 张 / {total / 1024 / 1024:.1f} MB → {dest / 'images'}"
    )
    print(f"清单：{manifest}")
    if failed:
        print(f"!! {len(failed)} 张没备份上：", file=sys.stderr)
        for url, why in failed:
            print(f"   {url}  —— {why}", file=sys.stderr)
        return 2
    return 0

if __name__ == "__main__":
    sys.exit(main())
