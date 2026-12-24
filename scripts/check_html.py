"""检查构建产物里的 HTML 结构问题。

由 scripts/check-html.sh 调用：python3 scripts/check_html.py <构建目录>

检查项：重复 id、同名 landmark、img 缺 alt、标题跳级、
重复锚点 aria-label、产物污染（livereload/localhost）、打印字号、对比度。
任何一项有问题就以 1 退出。逻辑独立成文件，是为了能配已知坏样本做自测
（scripts/test-checkers.sh），避免检查器失效时仍然打印「0 条问题」。
"""

from __future__ import annotations

import collections
import pathlib
import re
import sys

VAL = r'("[^"]*"|\'[^\']*\'|[^\s>]+)'
ID = re.compile(r'\sid=' + VAL)
LANDMARK = re.compile(r'<(nav|aside|form|section)\b[^>]*\baria-label=' + VAL)
IMG = re.compile(r'<img\b[^>]*>')
ALT = re.compile(r"\salt(?=[\s=>/])")
HEADING = re.compile(r'<h([1-6])\b')
ANCHOR_TAG = re.compile(r'<a\b[^>]*>')
# rel 可能带引号（未压缩的 HTML）也可能不带（Hugo --minify 的输出），两种都要认。
CSS_LINK = re.compile(
    r'<link\b[^>]*\brel=(?:"stylesheet"|\'stylesheet\'|stylesheet)[^>]*\bhref=' + VAL
)
# 样式现在内联在 <style> 里，模板也可能改回外链；两种都要读。
INLINE_STYLE = re.compile(r'<style\b[^>]*>(.*?)</style>', re.S | re.I)

# 本站的颜色令牌是 --c-*；旧名保留兼容。任何一个都解析不到时，
# 「对比度」必须自己说出来，而不是安静地报 0。
CONTRAST_TOKENS = (
    ("--c-text", "正文"),
    ("--c-muted", "次要文字"),
    ("--c-accent", "链接"),
    ("--text-color-primary", "正文（旧令牌名）"),
    ("--text-color-secondary", "次要文字（旧令牌名）"),
    ("--text-color-tertiary", "次要文字（旧令牌名）"),
    ("--link-color", "链接（旧令牌名）"),
)


def unquote(v: str) -> str:
    return v[1:-1] if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'" else v


def media_blocks(css: str, needle: str) -> list[str]:
    out = []
    for m in re.finditer(r'@media\s*([^{]+)\{', css):
        if needle not in m.group(1):
            continue
        i = m.end()
        depth = 1
        j = i
        while j < len(css) and depth:
            if css[j] == "{":
                depth += 1
            elif css[j] == "}":
                depth -= 1
            j += 1
        out.append(css[i:j - 1])
    return out


def luminance(hex_color: str):
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        return None
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

    def f(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def contrast(fg: str, bg: str):
    a, b = luminance(fg), luminance(bg)
    if a is None or b is None:
        return None
    hi, lo = sorted((a, b), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def check(root: pathlib.Path) -> tuple[dict[str, list[str]], int]:
    files = sorted(root.rglob("*.html"))

    problems = collections.OrderedDict(
        [
            ("重复 id", []),
            ("同名 landmark", []),
            ("img 缺 alt", []),
            ("标题跳级", []),
            ("重复锚点 aria-label", []),
            ("产物污染(livereload/localhost)", []),
        ]
    )

    for path in files:
        rel = path.relative_to(root)
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            problems["重复 id"].append(f"{rel}: 读不出来（{exc}）")
            continue

        ids = [unquote(m.group(1)) for m in ID.finditer(text)]
        for value, count in collections.Counter(ids).items():
            if count > 1:
                problems["重复 id"].append(f"{rel}: id={value} 出现 {count} 次")

        labels = [unquote(m.group(2)) for m in LANDMARK.finditer(text)]
        for value, count in collections.Counter(labels).items():
            if count > 1:
                problems["同名 landmark"].append(f"{rel}: aria-label={value} 出现 {count} 次")

        for m in IMG.finditer(text):
            if not ALT.search(m.group(0)):
                problems["img 缺 alt"].append(f"{rel}: {m.group(0)[:110]}")

        previous = 0
        for m in HEADING.finditer(text):
            level = int(m.group(1))
            if previous and level > previous + 1:
                problems["标题跳级"].append(f"{rel}: h{previous} → h{level}")
            previous = level

        labels = []
        for m in ANCHOR_TAG.finditer(text):
            tag = m.group(0)
            if "heading-anchor" not in tag:
                continue
            lm = re.search(r'\baria-label=' + VAL, tag)
            if lm:
                labels.append(unquote(lm.group(1)))
        if len(labels) > 1 and len(set(labels)) == 1:
            problems["重复锚点 aria-label"].append(
                f"{rel}: {len(labels)} 个锚点的 aria-label 全是「{labels[0]}」"
            )

        if "livereload" in text or "http://localhost:1313" in text:
            problems["产物污染(livereload/localhost)"].append(f"{rel}: 含开发服务器注入内容")

    for name in ("robots.txt", "sitemap.xml"):
        p = root / name
        if p.exists():
            t = p.read_text(encoding="utf-8", errors="replace")
            if "localhost:1313" in t:
                problems["产物污染(livereload/localhost)"].append(f"{name}: 指向 localhost:1313")

    css_hrefs = set()
    inline_css = set()
    for path in files:
        text = path.read_text(encoding="utf-8", errors="replace")
        for m in CSS_LINK.finditer(text):
            href = unquote(m.group(1))
            css_hrefs.add(href.split("?")[0].split("#")[0])
        for m in INLINE_STYLE.finditer(text):
            inline_css.add(m.group(1))
    css_text = ""
    for href in css_hrefs:
        p = root / href.lstrip("/")
        if p.exists() and p.suffix == ".css":
            css_text += p.read_text(encoding="utf-8", errors="replace") + "\n"
    if inline_css:
        css_text += "\n".join(sorted(inline_css)) + "\n"

    print_blocks = media_blocks(css_text, "print")
    print_css = "\n".join(print_blocks)
    css_no_print = css_text
    for block in print_blocks:
        css_no_print = css_no_print.replace(block, "")

    extra = collections.OrderedDict([
        ("打印字号", []),
        ("对比度", []),
    ])
    for m in re.finditer(r'content\.post-body\s*\{([^}]*)\}', css_no_print):
        fm = re.search(r'font-size\s*:\s*([^;}]+)', m.group(1))
        if not fm:
            continue
        screen_size = fm.group(1).strip()
        pm = re.search(r'content\.post-body\s*\{([^}]*)\}', print_css)
        print_size = None
        if pm:
            pf = re.search(r'font-size\s*:\s*([^;}]+)', pm.group(1))
            print_size = pf.group(1).strip() if pf else None
        if not screen_size.endswith("pt") and (not print_size or not print_size.endswith("pt")):
            extra["打印字号"].append(
                f"content.post-body 屏幕字号 {screen_size}，但打印块没有 pt 覆盖"
            )

    ROOT = re.compile(
        r'(?:@media\s*([^{]+?)\s*\{\s*)?'
        r'((?::root(?:\[data-theme=["\']?(light|dark)["\']?\])?)'
        r'|(?<![\w.#\])-])\[data-theme=["\']?(light|dark)["\']?\])\s*\{([^}]*)\}'
    )
    # 默认浅 / 深两套之外，再分别跟踪「增强对比度」下的覆盖值（prefers-contrast: more）。
    palettes = {
        "light": {}, "dark": {},
        "light-contrast": {}, "dark-contrast": {},
    }
    for m in ROOT.finditer(css_text):
        query = (m.group(1) or "").strip().lower()
        selector_mode = (m.group(3) or m.group(4) or "").lower()
        decls = dict(re.findall(r'(--[\w-]+)\s*:\s*([^;]+)', m.group(5)))
        # 只认主题 / 对比度相关的媒体条件；布局类条件块里的 :root 不参与调色板。
        if query and "prefers-color-scheme" not in query and "prefers-contrast" not in query:
            continue
        scheme = selector_mode or None
        if not scheme and "prefers-color-scheme" in query:
            scheme = "dark" if "dark" in query else ("light" if "light" in query else None)
        high_contrast = "prefers-contrast" in query and "more" in query
        for key in ("light", "dark"):
            if scheme and key != scheme:
                continue
            targets = [f"{key}-contrast" if high_contrast else key]
            if not high_contrast:
                # 默认配色同时是增强对比度配色的底，之后再由 more 块覆盖。
                targets.append(f"{key}-contrast")
            for target in targets:
                palettes[target].update({k: v.strip() for k, v in decls.items()})

    def resolve(pal: dict[str, str], value, depth: int = 0):
        while value and depth < 10:
            vm = re.fullmatch(r'var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)', value.strip())
            if not vm:
                return value.strip()
            value = pal.get(vm.group(1)) or vm.group(2)
            depth += 1
        return value

    mode_labels = {
        "light": "light",
        "dark": "dark",
        "light-contrast": "light（增强对比度）",
        "dark-contrast": "dark（增强对比度）",
    }
    for mode, pal in palettes.items():
        bg = resolve(pal, pal.get("--c-bg") or pal.get("--bg-color-primary"))
        checked = 0
        for var, label in CONTRAST_TOKENS:
            raw = pal.get(var)
            if not raw:
                continue
            fg = resolve(pal, raw)
            if not bg or not fg or not fg.startswith("#") or not bg.startswith("#"):
                continue
            checked += 1
            ratio = contrast(fg, bg)
            if ratio is not None and ratio < 4.5:
                extra["对比度"].append(
                    f"{mode_labels.get(mode, mode)}: {label} {var} {fg} on {bg} = {ratio:.2f}:1 (< 4.5)"
                )
        if not checked:
            extra["对比度"].append(
                f"{mode_labels.get(mode, mode)}: 没解析到可用的颜色令牌"
                "（--c-bg / --c-text / --c-muted / --c-accent），对比度检查未生效"
            )

    if not css_text:
        extra["对比度"].append("没有读到站内 CSS，对比度检查未生效")

    for name, items in extra.items():
        problems[name] = items

    total = 0
    for name, items in problems.items():
        total += len(items)
        if not items:
            print(f"  ✓ {name}：0")
            continue
        print(f"  ✗ {name}：{len(items)}")
        for item in items[:20]:
            print(f"      {item}")
        if len(items) > 20:
            print(f"      ……另有 {len(items) - 20} 条")

    print()
    print(f"检查了 {len(files)} 个 HTML 文件；问题合计 {total} 条。")
    return problems, total


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("用法：python3 scripts/check_html.py <构建目录>", file=sys.stderr)
        return 2
    root = pathlib.Path(argv[1])
    if not root.is_dir():
        print(f"构建目录不存在：{root}", file=sys.stderr)
        return 2
    _, total = check(root)
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
