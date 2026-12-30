"""校验文章与周刊的 front matter 约定。

只读取 content/posts/*.md 与 content/weekly/*.md（跳过 _index.md），
检查分类白名单、文章一篇一个分类（周刊可选一个）、标签格式、禁止 series、必填字段和 ASCII slug。
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
ALLOWED_CATEGORIES = {"思考", "记录", "工具", "运动", "饮食", "健康", "学习", "科研"}
SLUG_RE = re.compile(r"^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$")
WEEKLY_SLUG_RE = re.compile(r"^newsletter-\d+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}")
REQUIRED = ("title", "date", "slug", "summary", "description")
MAX_TAGS = 8
TAG_MAX_LEN = 24


def split_front_matter(text: str) -> str | None:
    if not text.startswith("---"):
        return None
    parts = text.split("---", 2)
    if len(parts) < 3:
        return None
    return parts[1]


def field(fm: str, key: str) -> str | None:
    match = re.search(rf"^{re.escape(key)}:\s*(.*?)\s*$", fm, re.M)
    if not match:
        return None
    value = match.group(1).strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1]
    return value


def string_list(fm: str, key: str) -> list[str]:
    match = re.search(rf"^{re.escape(key)}:\s*\[(.*?)\]\s*$", fm, re.M)
    if match:
        return [x for x in re.findall(r'"([^"]*)"|\'([^\']*)\'', match.group(1)) for x in x if x]
    # 兼容 YAML 块写法：categories: 换行后 - 分类
    block = re.search(rf"^{re.escape(key)}:\s*\n((?:[ \t]*-[ \t]*.*\n?)+)", fm, re.M)
    if block:
        return [v.strip().strip("\"'") for v in re.findall(r"^[ \t]*-[ \t]*(.+?)\s*$", block.group(1), re.M) if v.strip()]
    return []


def categories(fm: str) -> list[str]:
    return string_list(fm, "categories")


def tags(fm: str) -> list[str]:
    return string_list(fm, "tags")


def main() -> int:
    errors: list[str] = []
    seen_slugs: dict[str, Path] = {}
    files = sorted((CONTENT / "posts").glob("*.md")) + sorted((CONTENT / "weekly").glob("*.md"))
    files = [f for f in files if f.name != "_index.md"]

    for path in files:
        rel = path.relative_to(ROOT)
        text = path.read_text(encoding="utf-8")
        fm = split_front_matter(text)
        if fm is None:
            errors.append(f"{rel}: 缺少 front matter")
            continue

        is_weekly = path.parent.name == "weekly"
        for key in REQUIRED:
            if not field(fm, key):
                errors.append(f"{rel}: 缺少或为空 {key}")

        if re.search(r"^series:", fm, re.M):
            errors.append(f"{rel}: 不允许 series 字段")

        tag_list = tags(fm)
        if len(tag_list) > MAX_TAGS:
            errors.append(f"{rel}: tags 最多 {MAX_TAGS} 个，实际 {len(tag_list)} 个")
        seen_tags: set[str] = set()
        for tag in tag_list:
            if len(tag) > TAG_MAX_LEN:
                errors.append(f"{rel}: 标签「{tag}」超过 {TAG_MAX_LEN} 个字")
            if re.search(r'[,，\[\]"\t\n]', tag):
                errors.append(f"{rel}: 标签「{tag}」包含非法字符（逗号 / 方括号 / 双引号）")
            if tag in seen_tags:
                errors.append(f"{rel}: 标签「{tag}」重复")
            seen_tags.add(tag)

        cats = categories(fm)
        if is_weekly:
            # 周刊分类可选：最多填一个，取值同 8 个固定分类；不填就不归入任何分类（没有「周刊」默认分类）。
            if len(cats) > 1:
                errors.append(f"{rel}: 周刊 categories 最多填 1 个，实际 {len(cats)} 个")
            for cat in cats:
                if cat not in ALLOWED_CATEGORIES:
                    errors.append(f"{rel}: 未知分类「{cat}」")
            slug_value = field(fm, "slug")
            if slug_value and not WEEKLY_SLUG_RE.fullmatch(slug_value):
                errors.append(f"{rel}: 周刊 slug 必须是 newsletter-N，实际「{slug_value}」")
            if '<div class="weekly-outro">' in text:
                errors.append(f"{rel}: 周刊正文不要再手写 weekly-outro 区块")
        else:
            if len(cats) != 1:
                errors.append(f"{rel}: 必须且只能有一个 categories，实际 {len(cats)} 个")
            for cat in cats:
                if cat not in ALLOWED_CATEGORIES:
                    errors.append(f"{rel}: 未知分类「{cat}」")

        slug = field(fm, "slug")
        if slug:
            if not SLUG_RE.fullmatch(slug):
                errors.append(f"{rel}: slug 必须是 ASCII 短横线格式，实际「{slug}」")
            if slug in seen_slugs:
                errors.append(f"{rel}: slug「{slug}」与 {seen_slugs[slug].relative_to(ROOT)} 重复")
            else:
                seen_slugs[slug] = path

        date = field(fm, "date")
        if date and not DATE_RE.match(date):
            errors.append(f"{rel}: date 格式不是 YYYY-MM-DD")

        # style.md 是专门展示 Markdown 元素的样本页，允许出现 H4 示例。
        body = text.split("---", 2)[2] if text.startswith("---") else text
        if path.name != "style.md" and re.search(r"^#{4,}\s", body, re.M):
            errors.append(f"{rel}: 正文标题最多三级，请把 #### 及更深的标题改成加粗段落")

    if errors:
        print(f"front matter 检查失败：{len(errors)} 条", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"front matter 检查通过：{len(files)} 篇，分类与 slug 均符合约定")
    return 0


if __name__ == "__main__":
    sys.exit(main())
