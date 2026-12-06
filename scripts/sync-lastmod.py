from __future__ import annotations

import argparse
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

FRONT_MATTER = re.compile(r"^---\r?\n(.*?)\r?\n---[ \t]*\r?\n", re.S)

def split(text: str) -> tuple[str, str] | None:

    match = FRONT_MATTER.match(text)
    if not match:
        return None
    return match.group(1), text[match.end():]

def _line_pattern(key: str) -> re.Pattern[str]:
    return re.compile(rf"^{re.escape(key)}:[ \t]*.*$", re.M)

def remove(text: str, key: str) -> str:

    parts = split(text)
    if not parts:
        return text
    match = FRONT_MATTER.match(text)
    stripped = _line_pattern(key).sub("", parts[0])
    return text[: match.start(1)] + stripped + text[match.end(1):]

def write(text: str, key: str, value: str, after: str = "date") -> tuple[str, bool]:

    match = FRONT_MATTER.match(text)
    if not match:
        return text, False
    front_matter = match.group(1)
    line = _line_pattern(key)
    if line.search(front_matter):
        updated = line.sub(f"{key}: {value}", front_matter, count=1)
    else:
        anchor = re.search(rf"^{re.escape(after)}:[ \t]*.*$", front_matter, re.M)
        if not anchor:
            return text, False
        updated = (
            front_matter[: anchor.end()]
            + f"\n{key}: {value}"
            + front_matter[anchor.end():]
        )
    if updated == front_matter:
        return text, False
    return text[: match.start(1)] + updated + text[match.end(1):], True

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"

TZ = timezone(timedelta(hours=8))

def git_lines(*args: str) -> list[str]:

    subcommand, *rest = args
    result = subprocess.run(
        ["git", subcommand, "-z", *rest],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    return [line for line in result.stdout.split("\0") if line.strip()]

def changed_content_files() -> list[Path]:

    names = set(git_lines("diff", "--name-only", "HEAD", "--", "content"))
    names.update(
        git_lines("ls-files", "--others", "--exclude-standard", "--", "content")
    )
    articles = [
        name
        for name in names
        if name.startswith("content/posts/") or name.startswith("content/weekly/")
    ]
    return sorted(CONTENT.parent / name for name in articles)

def head_text(rel_path: str) -> str | None:

    result = subprocess.run(
        ["git", "show", f"HEAD:{rel_path}"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout if result.returncode == 0 else None

LINE_BREAK = re.compile(r"\r\n|\r|\n")

IGNORED_FIELDS = ("lastmod", "featured", "comments", "categories")

BULK_LIMIT = 10

def without_lastmod(text: str) -> str:

    return remove(text, "lastmod")

def fingerprint_body(text: str) -> str:

    parts = split(text)
    if not parts:
        return text
    front_matter, body = parts
    for key in IGNORED_FIELDS:
        front_matter = re.sub(rf"^{re.escape(key)}:[^\n]*\n?", "", front_matter, flags=re.M)
    front_matter = re.sub(r"^#[^\n]*\n?", "", front_matter, flags=re.M)
    front_matter = re.sub(r"\n[ \t]*(?=\n)", "", front_matter)
    return front_matter + "\n" + body

def content_fingerprint(text: str) -> str:

    body = fingerprint_body(LINE_BREAK.sub("\n", text))
    lines = [line.rstrip() for line in body.split("\n")]
    while lines and not lines[-1]:
        lines.pop()
    return "\n".join(lines)

def with_lastmod(text: str, stamp: str) -> tuple[str, bool]:

    return write(text, "lastmod", stamp, after="date")

def main() -> int:
    parser = argparse.ArgumentParser(
        description="发布前刷新改动过文章的 front matter lastmod"
    )
    parser.add_argument("files", nargs="*", help="指定文件；不给就取 git 里改动过的 content/ 文件")
    parser.add_argument("--dry-run", action="store_true", help="只打印会刷哪些，不改文件")
    parser.add_argument("--force", action="store_true", help="指定文件时忽略「内容没实质改动」直接刷")
    parser.add_argument("--bulk-ok", action="store_true", help=f"允许一次刷新超过 {BULK_LIMIT} 篇（批量保险）")
    args = parser.parse_args()

    stamp = datetime.now(TZ).strftime("%Y-%m-%dT%H:%M:%S+08:00")

    if args.files:
        targets = []
        for name in args.files:
            path = Path(name)
            targets.append(path if path.is_absolute() else (Path.cwd() / path))
    else:
        targets = changed_content_files()

    touched: list[Path] = []
    pending: list[tuple[Path, str, str]] = []
    skipped: list[str] = []
    ignorable: list[str] = []

    for path in targets:
        if path.suffix != ".md" or path.name == "_index.md":
            continue
        if not path.is_file():
            skipped.append(f"{path}（文件不存在）")
            continue

        try:
            rel_path = path.resolve().relative_to(ROOT).as_posix()
        except ValueError:
            skipped.append(f"{path}（不在仓库里）")
            continue

        text = path.read_text(encoding="utf-8")
        if not args.force:
            previous = head_text(rel_path)
            if previous is None:
                skipped.append(f"{rel_path}（新文件）")
                continue
            if without_lastmod(previous) == without_lastmod(text):
                skipped.append(f"{rel_path}（内容没实质改动）")
                continue
            if content_fingerprint(previous) == content_fingerprint(text):
                ignorable.append(rel_path)
                continue

        updated, changed = with_lastmod(text, stamp)
        if not changed:
            reason = (
                "没有 front matter"
                if split(text) is None
                else "lastmod 已经是这个时间"
            )
            skipped.append(f"{rel_path}（{reason}）")
            continue

        if args.dry_run:
            print(f"    会刷新 lastmod：{rel_path}")
        else:
            pending.append((path, updated, rel_path))
        touched.append(path)

    if len(touched) > BULK_LIMIT and not args.bulk_ok and not args.dry_run:
        print(
            f"    !! 这次要刷新 {len(touched)} 篇的 lastmod，超过上限 {BULK_LIMIT}，一篇都没改。\n"
            "       多半是全站维护（改字段 / 换图床 / 调标题），不是内容修订。\n"
            "       确认要批量刷新：python3 scripts/sync-lastmod.py --bulk-ok",
            file=sys.stderr,
        )
        for path in touched[:15]:
            print(f"      {path.relative_to(ROOT).as_posix()}", file=sys.stderr)
        return 1
    for path, updated, rel_path in pending:
        path.write_text(updated, encoding="utf-8")
        print(f"    已刷新 lastmod：{rel_path} → {stamp}")

    if not touched:
        print("    没有需要刷新 lastmod 的文章")
    if ignorable:
        print(
            f"    跳过 {len(ignorable)} 篇非实质改动"
            "（行尾空白 / 分类 等元数据，内容没变，lastmod 不动）"
        )
        if args.files or args.force or args.dry_run:
            for rel_path in ignorable:
                print(f"      非实质改动：{rel_path}")
    if skipped and (args.files or args.force or args.dry_run):
        for item in skipped:
            print(f"    跳过：{item}")
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"sync-lastmod 出错：{exc}", file=sys.stderr)
        sys.exit(1)
