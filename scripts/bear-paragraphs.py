"""把 Bear 风格的 Markdown（段与段之间只有单个换行）规整成标准 Markdown（段间空一行）。

Bear 的「拷贝为 → Markdown」里，每按一次回车就是一行，段与段之间**没有空行**。
Hugo / CommonMark 会把连续的多行并成同一个 <p>（或开启 hardWraps 后变成 <br>），
跟 Typora 里「回车 = 新段落」的观感不一致。本脚本在相邻两个块级行之间补空行，
让每行都渲染成独立的 <p>（Typora 式段落间距），同时不破坏：

- front matter、围栏代码块（``` / ~~~）、数学块（$$ ... $$）
- 列表（含缩进续行、嵌套列表）：保持紧凑列表，不拆成松散列表
- 引用块（连续的 > 行）、表格（连续的 | 行）
- 标题、分隔线、短代码、独立 HTML 块：前后保证有空行

幂等：已经规整过的文件再跑一遍不会改动。只在相邻块级行之间插空行，不删除、不改写任何原有行。

用法：
  python3 scripts/bear-paragraphs.py            # 原地规整 content/posts 与 content/weekly
  python3 scripts/bear-paragraphs.py --check    # 只检查，有待规整文件时退出码 1
  python3 scripts/bear-paragraphs.py --stdin    # 读标准输入，输出规整后的正文（bear-post.sh 用）
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"

HEADING_RE = re.compile(r"^#{1,6}\s")
HR_RE = re.compile(r"^([-*_])(\s*\1){2,}$")
LIST_RE = re.compile(r"^([-*+]|\d{1,9}[.)])\s+")
HTML_RE = re.compile(r"^</?[A-Za-z][A-Za-z0-9-]*(\s[^>]*)?>.*$")


def classify(line: str) -> str:
    s = line.strip()
    if s.startswith("```") or s.startswith("~~~"):
        return "fence_open"
    if s.startswith("$$"):
        return "math_open"
    if HEADING_RE.match(s):
        return "heading"
    if HR_RE.match(s):
        return "hr"
    if LIST_RE.match(s):
        return "list"
    if s.startswith(">"):
        return "quote"
    if s.startswith("|"):
        return "table"
    if s.startswith("{{<") or s.startswith("{{%"):
        return "shortcode"
    if HTML_RE.match(s):
        return "html"
    return "text"


def _is_fence_close(s: str, marker: str) -> bool:
    return s.startswith(marker) and set(s) <= {marker[0]}


def normalize_body(body: str) -> str:
    """把正文里的单换行段落补成空行分隔，返回规整后的正文。"""
    lines = body.split("\n")
    out: list[str] = []
    state: str | None = None  # fence | math | list | quote | table
    fence = "```"

    def new_block() -> None:
        if out and out[-1].strip() != "":
            out.append("")

    for line in lines:
        s = line.strip()

        if state == "fence":
            out.append(line)
            if _is_fence_close(s, fence):
                state = None
            continue
        if state == "math":
            out.append(line)
            if s.endswith("$$"):
                state = None
            continue

        if s == "":
            out.append(line)
            state = None
            continue

        kind = classify(line)

        if kind == "fence_open":
            new_block()
            out.append(line)
            fence = s[:3]
            state = "fence"
        elif kind == "math_open":
            new_block()
            out.append(line)
            if not (s.endswith("$$") and len(s) > 2):
                state = "math"
        elif kind == "list":
            if state != "list":
                new_block()
            out.append(line)
            state = "list"
        elif kind == "quote":
            if state != "quote":
                new_block()
            out.append(line)
            state = "quote"
        elif kind == "table":
            if state != "table":
                new_block()
            out.append(line)
            state = "table"
        elif state == "list" and (line.startswith("  ") or line.startswith("\t")):
            # 列表项的缩进续行 / 嵌套块：留在列表里
            out.append(line)
        else:
            # 普通段落行、标题、分隔线、短代码、独立 HTML：都是独立块
            new_block()
            out.append(line)
            state = None

    return "\n".join(out)


def split_front_matter(text: str) -> tuple[str, str] | None:
    """返回 (front matter 含结尾 --- 与换行, 正文)；没有 front matter 返回 None。"""
    if not text.startswith("---\n") and not text.startswith("---\r\n"):
        return None
    lines = text.splitlines(keepends=True)
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            return "".join(lines[: i + 1]), "".join(lines[i + 1 :])
    return None


def normalize_file_text(text: str) -> str:
    parts = split_front_matter(text)
    if parts is None:
        return normalize_body(text)
    fm, body = parts
    return fm + normalize_body(body)


def iter_content_files() -> list[Path]:
    files: list[Path] = []
    for sub in ("posts", "weekly"):
        d = CONTENT / sub
        if d.is_dir():
            files += sorted(p for p in d.glob("*.md") if p.name != "_index.md")
    return files


def main(argv: list[str]) -> int:
    if "--stdin" in argv:
        sys.stdout.write(normalize_body(sys.stdin.read()))
        return 0

    check_only = "--check" in argv
    changed: list[Path] = []
    for path in iter_content_files():
        text = path.read_text(encoding="utf-8")
        new = normalize_file_text(text)
        if new == text:
            continue
        changed.append(path)
        if not check_only:
            path.write_text(new, encoding="utf-8")

    if check_only:
        if changed:
            print("以下文件还是 Bear 风格（段间缺空行），跑 python3 scripts/bear-paragraphs.py 规整：", file=sys.stderr)
            for p in changed:
                print(f"  - {p.relative_to(ROOT)}", file=sys.stderr)
            return 1
        print("段落空行检查通过：所有文章都是标准 Markdown 段落")
        return 0

    if changed:
        print(f"已规整 {len(changed)} 篇 Bear 风格文章（段间补空行）：")
        for p in changed:
            print(f"  - {p.relative_to(ROOT)}")
    else:
        print("无需规整：所有文章都已是标准 Markdown 段落")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
