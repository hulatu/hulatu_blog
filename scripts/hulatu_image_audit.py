#!/usr/bin/env python3
"""Audit image links in a Hugo site's Markdown content.

Features
--------
* Finds inline Markdown images: ![alt](url)
* Finds reference-style Markdown images: ![alt][id] and ![alt]
* Finds HTML <img src="..."> tags embedded in Markdown
* Measures local image files without opening/decoding them
* Measures remote images using HTTP HEAD, then Range GET as a fallback
* Reports images larger than a configurable threshold (300 KiB by default)
* Writes a CSV report; uses only the Python standard library

Run from a Hugo project root:
    python3 hulatu_image_audit.py --root . --content content
"""

from __future__ import annotations

import argparse
import csv
import html
import os
import re
import sys
import time
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urldefrag, urlsplit
from urllib.request import Request, urlopen

MARKDOWN_EXTENSIONS = {".md", ".markdown", ".mdown", ".mkd"}
USER_AGENT = "HULATU-Image-Audit/1.0 (+https://hulatu.com/)"


@dataclass(frozen=True)
class ImageReference:
    article: Path
    line: int
    raw_url: str
    kind: str  # markdown-inline, markdown-reference, html-img


@dataclass
class Result:
    article: str
    line: int
    kind: str
    url: str
    location: str
    size_bytes: int | None
    status: str
    note: str = ""

    @property
    def size_kib(self) -> float | None:
        return None if self.size_bytes is None else self.size_bytes / 1024


class ImageHTMLParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.sources: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "img":
            return
        attrs_dict = {k.lower(): v for k, v in attrs}
        src = attrs_dict.get("src")
        if src:
            self.sources.append(src.strip())
        # Also inspect srcset because some themes write responsive images in HTML.
        srcset = attrs_dict.get("srcset")
        if srcset:
            for item in srcset.split(","):
                candidate = item.strip().split()
                if candidate:
                    self.sources.append(candidate[0])


def remove_code_blocks(text: str) -> str:
    """Remove fenced and inline code to avoid treating examples as real images."""
    fence_re = re.compile(
        r"(?ms)^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n.*?^[ \t]{0,3}\1[ \t]*$"
    )
    text = fence_re.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    # Inline code spans (one or more backticks). Preserve line breaks.
    inline_re = re.compile(r"(?s)(`+)(.*?)\1")
    text = inline_re.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return text


def _unescape_markdown_destination(value: str) -> str:
    value = value.strip()
    value = html.unescape(value)
    # Markdown backslash escapes commonly occur in paths containing punctuation.
    value = re.sub(r"\\([\\`*_{}\[\]()#+\-.!<>])", r"\1", value)
    return value


def extract_inline_markdown_images(text: str) -> list[tuple[int, str, str]]:
    """Return (character offset, URL, kind) for ![alt](destination) images.

    This small scanner handles balanced parentheses in unquoted destinations,
    escaped characters, and angle-bracket destinations.
    """
    found: list[tuple[int, str, str]] = []
    i = 0
    n = len(text)
    while i < n - 2:
        start = text.find("![", i)
        if start < 0:
            break
        # Skip escaped exclamation marks.
        if start > 0 and text[start - 1] == "\\":
            i = start + 2
            continue
        alt_end = text.find("]", start + 2)
        if alt_end < 0:
            break
        j = alt_end + 1
        while j < n and text[j] in " \t\r\n":
            j += 1
        if j >= n or text[j] != "(":
            i = alt_end + 1
            continue
        j += 1
        while j < n and text[j].isspace():
            j += 1
        if j >= n:
            break

        if text[j] == "<":
            dest_start = j + 1
            dest_end = text.find(">", dest_start)
            if dest_end < 0:
                i = j + 1
                continue
            destination = text[dest_start:dest_end]
            found.append((start, _unescape_markdown_destination(destination), "markdown-inline"))
            i = dest_end + 1
            continue

        dest_start = j
        depth = 0
        escaped = False
        while j < n:
            ch = text[j]
            if escaped:
                escaped = False
                j += 1
                continue
            if ch == "\\":
                escaped = True
                j += 1
                continue
            if ch == "(" :
                depth += 1
            elif ch == ")":
                if depth == 0:
                    break
                depth -= 1
            elif ch.isspace() and depth == 0:
                break
            j += 1
        destination = text[dest_start:j]
        if destination:
            found.append((start, _unescape_markdown_destination(destination), "markdown-inline"))
        # Advance past this image's closing parenthesis where possible.
        close = text.find(")", j)
        i = (close + 1) if close >= 0 else max(j, alt_end + 1)
    return found


def extract_reference_images(text: str, already_found: set[int]) -> list[tuple[int, str, str]]:
    definitions: dict[str, str] = {}
    definition_re = re.compile(
        r"(?mi)^ {0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))"
    )
    for match in definition_re.finditer(text):
        label = " ".join(match.group(1).strip().lower().split())
        url = match.group(2) or match.group(3) or ""
        if label and url:
            definitions[label] = _unescape_markdown_destination(url)

    results: list[tuple[int, str, str]] = []
    # Full/collapsed references: ![alt][id], ![alt][]
    ref_re = re.compile(r"!\[([^\]]*)\]\[([^\]]*)\]")
    for match in ref_re.finditer(text):
        if any(abs(match.start() - pos) < 2 for pos in already_found):
            continue
        label = match.group(2).strip() or match.group(1).strip()
        label = " ".join(label.lower().split())
        if label in definitions:
            results.append((match.start(), definitions[label], "markdown-reference"))

    # Shortcut references: ![alt] where a matching [alt]: definition exists.
    shortcut_re = re.compile(r"!\[([^\]]+)\](?!\s*\()")
    for match in shortcut_re.finditer(text):
        if any(abs(match.start() - pos) < 2 for pos in already_found):
            continue
        label = " ".join(match.group(1).strip().lower().split())
        if label in definitions:
            results.append((match.start(), definitions[label], "markdown-reference"))
    return results


def extract_image_references(md_path: Path, text: str) -> list[ImageReference]:
    cleaned = remove_code_blocks(text)
    inline = extract_inline_markdown_images(cleaned)
    refs = extract_reference_images(cleaned, {item[0] for item in inline})

    parser = ImageHTMLParser()
    try:
        parser.feed(cleaned)
        parser.close()
    except Exception:
        # Malformed embedded HTML should not abort the Markdown scan.
        pass

    matches: list[tuple[int, str, str]] = inline + refs
    # HTMLParser does not expose source offsets; locate tags in source in order.
    html_re = re.compile(r"<img\b[^>]*>", re.IGNORECASE | re.DOTALL)
    html_sources = iter(parser.sources)
    for tag_match in html_re.finditer(cleaned):
        tag = tag_match.group(0)
        src_match = re.search(r"\bsrc\s*=\s*(['\"])(.*?)\1", tag, re.IGNORECASE | re.DOTALL)
        if src_match:
            src = html.unescape(src_match.group(2).strip())
            if src:
                matches.append((tag_match.start(), src, "html-img"))
        srcset_match = re.search(r"\bsrcset\s*=\s*(['\"])(.*?)\1", tag, re.IGNORECASE | re.DOTALL)
        if srcset_match:
            for item in srcset_match.group(2).split(","):
                candidate = item.strip().split()
                if candidate:
                    matches.append((tag_match.start(), html.unescape(candidate[0]), "html-img-srcset"))

    # Stable de-duplication: an HTML image is not also extracted as Markdown.
    unique: dict[tuple[int, str, str], None] = {}
    for item in matches:
        unique[item] = None

    offsets = [m.start() for m in re.finditer("\n", cleaned)]
    output: list[ImageReference] = []
    for offset, url, kind in sorted(unique):
        line = bisect_right(offsets, offset) + 1
        output.append(ImageReference(md_path, line, url, kind))
    return output


def find_markdown_files(content_dir: Path) -> Iterable[Path]:
    for path in content_dir.rglob("*"):
        if path.is_file() and path.suffix.lower() in MARKDOWN_EXTENSIONS:
            yield path


def resolve_local_file(raw_url: str, article: Path, root: Path) -> Path | None:
    parsed = urlsplit(raw_url)
    path_text = unquote(parsed.path)
    if not path_text:
        return None

    # Remove query/fragment already handled by urlsplit; keep filesystem path.
    path_text = path_text.replace("\\", "/")
    candidates: list[Path] = []
    raw_path = Path(path_text.lstrip("/"))

    if path_text.startswith("/"):
        candidates.extend([
            root / "static" / raw_path,
            root / "assets" / raw_path,
            root / raw_path,
            root / "public" / raw_path,
        ])
    else:
        candidates.extend([
            article.parent / raw_path,
            root / raw_path,
            root / "static" / raw_path,
            root / "assets" / raw_path,
            root / "public" / raw_path,
        ])

    for candidate in candidates:
        try:
            resolved = candidate.resolve()
            if resolved.is_file():
                return resolved
        except (OSError, RuntimeError):
            continue
    return None


def is_remote_url(raw_url: str) -> bool:
    value = raw_url.strip()
    return value.startswith(("http://", "https://", "//"))


def get_remote_size(url: str, timeout: float) -> tuple[int | None, str, str]:
    """Return (size_bytes, status, note) without downloading the full image."""
    normalized = "https:" + url if url.startswith("//") else url
    headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}

    # First try HEAD, which is cheap and supported by R2 custom domains.
    try:
        req = Request(normalized, headers=headers, method="HEAD")
        with urlopen(req, timeout=timeout) as response:
            length = response.headers.get("Content-Length")
            if length and length.isdigit():
                return int(length), "OK", f"HTTP {response.status} HEAD"
            head_status = f"HTTP {response.status} HEAD; Content-Length missing"
    except HTTPError as exc:
        head_status = f"HEAD HTTP {exc.code}"
    except (URLError, TimeoutError, OSError) as exc:
        head_status = f"HEAD error: {exc.__class__.__name__}"

    # HEAD may be blocked or omit Content-Length; ask for only the first byte.
    try:
        range_headers = dict(headers)
        range_headers["Range"] = "bytes=0-0"
        req = Request(normalized, headers=range_headers, method="GET")
        with urlopen(req, timeout=timeout) as response:
            content_range = response.headers.get("Content-Range", "")
            match = re.search(r"/([0-9]+)$", content_range)
            if match:
                return int(match.group(1)), "OK", f"HTTP {response.status} Range GET"
            length = response.headers.get("Content-Length")
            if response.status == 200 and length and length.isdigit():
                return int(length), "OK", "Range ignored; HTTP 200 Content-Length"
            return None, "SIZE_UNKNOWN", f"{head_status}; Range response had no total size"
    except HTTPError as exc:
        # Some servers answer 416 but disclose the total size.
        content_range = exc.headers.get("Content-Range", "") if exc.headers else ""
        match = re.search(r"\*/([0-9]+)$", content_range)
        if match:
            return int(match.group(1)), "OK", f"HTTP 416 Content-Range; {head_status}"
        return None, f"HTTP_{exc.code}", f"{head_status}; Range GET failed"
    except (URLError, TimeoutError, OSError) as exc:
        return None, "REMOTE_ERROR", f"{head_status}; Range GET {exc.__class__.__name__}"


def format_size(size: int | None) -> str:
    if size is None:
        return "—"
    if size >= 1024 * 1024:
        return f"{size / (1024 * 1024):.2f} MiB"
    return f"{size / 1024:.1f} KiB"


def scan_site(args: argparse.Namespace) -> list[Result]:
    root = Path(args.root).expanduser().resolve()
    content_dir = Path(args.content)
    if not content_dir.is_absolute():
        content_dir = root / content_dir
    content_dir = content_dir.resolve()

    if not root.is_dir():
        raise SystemExit(f"项目目录不存在：{root}")
    if not content_dir.is_dir():
        raise SystemExit(f"内容目录不存在：{content_dir}\n请使用 --content 指定 Hugo 内容目录。")

    refs: list[ImageReference] = []
    markdown_files = sorted(find_markdown_files(content_dir))
    for md_file in markdown_files:
        try:
            text = md_file.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError:
            text = md_file.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            print(f"警告：无法读取 {md_file}: {exc}", file=sys.stderr)
            continue
        refs.extend(extract_image_references(md_file, text))

    print(f"扫描 Markdown 文件：{len(markdown_files)} 篇")
    print(f"发现图片引用：{len(refs)} 条")

    results: list[Result] = []
    remote_refs: dict[str, list[ImageReference]] = {}

    for ref in refs:
        article_name = str(ref.article.relative_to(root))
        raw_url = ref.raw_url.strip()
        if not raw_url or raw_url.startswith(("data:", "blob:", "javascript:")):
            results.append(Result(article_name, ref.line, ref.kind, raw_url, "non-file", None, "SKIPPED", "非普通文件 URL"))
            continue
        if raw_url.startswith("#"):
            continue
        if is_remote_url(raw_url):
            remote_refs.setdefault(raw_url, []).append(ref)
        else:
            local_path = resolve_local_file(raw_url, ref.article, root)
            if local_path:
                size = local_path.stat().st_size
                status = "OVER_LIMIT" if size > args.threshold_bytes else "OK"
                results.append(Result(article_name, ref.line, ref.kind, raw_url, str(local_path), size, status, "本地文件"))
            else:
                results.append(Result(article_name, ref.line, ref.kind, raw_url, "local file not found", None, "NOT_FOUND", "请检查 Page Bundle、static/ 或 assets/ 路径"))

    print(f"需要查询远程图片大小：{len(remote_refs)} 个唯一 URL")
    remote_sizes: dict[str, tuple[int | None, str, str]] = {}
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as executor:
        future_to_url = {
            executor.submit(get_remote_size, url, args.timeout): url
            for url in remote_refs
        }
        completed = 0
        for future in as_completed(future_to_url):
            url = future_to_url[future]
            try:
                remote_sizes[url] = future.result()
            except Exception as exc:  # Defensive: one failed URL must not abort the report.
                remote_sizes[url] = (None, "REMOTE_ERROR", exc.__class__.__name__)
            completed += 1
            if completed % 20 == 0 or completed == len(future_to_url):
                print(f"远程检测进度：{completed}/{len(future_to_url)}")

    for url, linked_refs in remote_refs.items():
        size, remote_status, note = remote_sizes[url]
        status = remote_status
        if size is not None:
            status = "OVER_LIMIT" if size > args.threshold_bytes else "OK"
        for ref in linked_refs:
            article_name = str(ref.article.relative_to(root))
            results.append(Result(article_name, ref.line, ref.kind, url, urlsplit(url).netloc, size, status, note))

    return sorted(results, key=lambda r: (r.size_bytes is None, -(r.size_bytes or 0), r.article, r.line))


def write_csv(results: list[Result], csv_path: Path) -> None:
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.writer(handle)
        writer.writerow([
            "article", "line", "kind", "image_url", "location",
            "size_bytes", "size_kib", "status", "note"
        ])
        for result in results:
            writer.writerow([
                result.article,
                result.line,
                result.kind,
                result.url,
                result.location,
                result.size_bytes if result.size_bytes is not None else "",
                f"{result.size_kib:.2f}" if result.size_kib is not None else "",
                result.status,
                result.note,
            ])


def print_summary(results: list[Result], threshold_bytes: int, csv_path: Path) -> None:
    measurable = [r for r in results if r.size_bytes is not None]
    large = [r for r in results if r.status == "OVER_LIMIT"]
    missing = [r for r in results if r.status == "NOT_FOUND"]
    errors = [r for r in results if r.size_bytes is None and r.status not in {"NOT_FOUND", "SKIPPED"}]
    unique_large = {(r.url, r.size_bytes) for r in large}

    print("\n" + "=" * 76)
    print("HULATU 图片体积扫描结果")
    print("=" * 76)
    print(f"阈值：>{threshold_bytes / 1024:.0f} KiB（{threshold_bytes:,} bytes）")
    print(f"图片引用总数：{len(results)}")
    print(f"成功获取大小：{len(measurable)}")
    print(f"超过阈值：{len(large)} 条引用 / {len(unique_large)} 个不同图片")
    print(f"本地图片不存在：{len(missing)}")
    print(f"远程大小未知或请求失败：{len(errors)}")

    if large:
        print("\n超过阈值的图片（按体积从大到小）：")
        print(f"{'大小':>12}  {'文章位置':<36}  图片链接")
        print("-" * 110)
        for result in large[:50]:
            article = f"{result.article}:{result.line}"
            if len(article) > 35:
                article = "…" + article[-34:]
            print(f"{format_size(result.size_bytes):>12}  {article:<36}  {result.url}")
        if len(large) > 50:
            print(f"……另有 {len(large) - 50} 条，完整清单见 CSV。")
    else:
        print("\n没有发现超过阈值的图片。")

    if missing:
        print("\n本地路径未找到的图片：")
        for result in missing[:20]:
            print(f"- {result.article}:{result.line}  {result.url}")
        if len(missing) > 20:
            print(f"……另有 {len(missing) - 20} 条，完整清单见 CSV。")

    print(f"\nCSV 报告：{csv_path}")
    print("说明：扫描只读取文件大小或发送 HTTP HEAD/Range 请求，不会修改文章或图片。")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="扫描 Hugo Markdown 图片链接，找出大于指定 KB 的图片并生成 CSV。"
    )
    parser.add_argument("--root", default=".", help="Hugo 项目根目录（默认当前目录）")
    parser.add_argument("--content", default="content", help="Markdown 内容目录（默认 content）")
    parser.add_argument("--threshold-kb", type=float, default=300.0, help="大图阈值，单位 KiB；默认 300")
    parser.add_argument("--csv", default="reports/hulatu-image-audit.csv", help="CSV 输出路径，相对 --root")
    parser.add_argument("--workers", type=int, default=10, help="远程检测并发数，默认 10")
    parser.add_argument("--timeout", type=float, default=12.0, help="单个远程请求超时秒数，默认 12")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if args.threshold_kb <= 0:
        print("错误：--threshold-kb 必须大于 0", file=sys.stderr)
        return 2
    args.threshold_bytes = int(args.threshold_kb * 1024)
    root = Path(args.root).expanduser().resolve()
    csv_path = Path(args.csv).expanduser()
    if not csv_path.is_absolute():
        csv_path = root / csv_path
    try:
        results = scan_site(args)
        write_csv(results, csv_path)
        print_summary(results, args.threshold_bytes, csv_path)
    except KeyboardInterrupt:
        print("\n已取消。", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
