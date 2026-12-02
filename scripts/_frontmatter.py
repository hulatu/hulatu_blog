
from __future__ import annotations

import re
from collections.abc import Iterable

FRONT_MATTER = re.compile(r"^---\r?\n(.*?)\r?\n---[ \t]*\r?\n", re.S)

def split(text: str) -> tuple[str, str] | None:

    match = FRONT_MATTER.match(text)
    if not match:
        return None
    return match.group(1), text[match.end():]

def _line_pattern(key: str) -> re.Pattern[str]:
    return re.compile(rf"^{re.escape(key)}:[ \t]*.*$", re.M)

def fields(text: str, keys: Iterable[str]) -> dict[str, str]:

    parts = split(text)
    if not parts:
        return {}
    out: dict[str, str] = {}
    for key in keys:
        match = re.search(rf"^{re.escape(key)}:[ \t]*(.*?)[ \t]*$", parts[0], re.M)
        if not match:
            continue
        value = match.group(1).strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if value:
            out[key] = value
    return out

def read(text: str, key: str) -> str | None:

    return fields(text, (key,)).get(key)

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
