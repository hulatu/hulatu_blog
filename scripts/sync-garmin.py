from __future__ import annotations

import json
import os
import sys
import time
import base64
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "runs.json"
TZ = timezone(timedelta(hours=8))

def _token_text_indicates_cn(token_text: str) -> bool:

    lowered = token_text.lower()
    if "garmin.cn" in lowered or "prod-cn" in lowered:
        return True
    if "garmin.com" in lowered:
        return False

    raw = token_text
    if not raw.lstrip().startswith("{"):
        try:
            raw = base64.b64decode(raw).decode("utf-8")
            if "garmin.cn" in raw.lower() or "prod-cn" in raw.lower():
                return True
            if "garmin.com" in raw.lower():
                return False
        except Exception:
            return False

    try:
        data = json.loads(raw)
        di_token = data.get("di_token") or ""
        parts = di_token.split(".")
        if len(parts) >= 2:
            payload_b64 = parts[1]
            payload_b64 += "=" * (-len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64))
            return str(payload.get("iss", "")).endswith("garmin.cn")
    except Exception:
        pass
    return False

def token_expiry_note(token_text: str) -> str:

    try:
        data = json.loads(token_text)
        part = (data.get("di_token") or "").split(".")[1]
        part += "=" * (-len(part) % 4)
        exp = json.loads(base64.urlsafe_b64decode(part)).get("exp")
        when = datetime.fromtimestamp(float(exp), TZ)
        state = "已过期，需要用 refresh token 续期" if when < datetime.now(TZ) else "仍有效"
        return f"Secret 里的访问令牌有效期至 {when:%Y-%m-%d %H:%M}（台北时间），{state}"
    except Exception:
        return "无法从令牌里读出有效期"

def load_existing() -> dict:
    if not DATA_FILE.exists():
        return {"updated": "", "activities": []}
    try:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        sys.exit(f"读取 {DATA_FILE} 失败：{exc}")

def to_item(activity: dict, allowed_types: set[str]) -> dict | None:
    atype = activity.get("activityType") or {}
    type_key = atype.get("typeKey", "")
    if type_key not in allowed_types:
        return None

    start_time = activity.get("startTimeLocal") or ""
    activity_id = str(activity.get("activityId") or "")
    if not start_time or not activity_id:
        return None

    distance_m = activity.get("distance") or 0
    duration_s = activity.get("duration") or 0

    item: dict = {
        "id": activity_id,
        "date": start_time[:10],
        "distance_km": round(distance_m / 1000.0, 2),
        "duration_s": round(duration_s),
    }
    avg_hr = activity.get("averageHR")
    if avg_hr:
        item["avg_hr"] = round(avg_hr)
    calories = activity.get("calories")
    if calories:
        item["calories"] = round(calories)
    return item

def fingerprint(item: dict) -> tuple:

    # pace_s / pace 是 add_pace() 事后算出来的派生字段：旧记录里有，新抓到的
    # 原始活动没有。若把它们算进指纹，同一活动换了 Garmin ID 后就会漏判、
    # 重复入库（2025-07-27 的半马就是这样多出来一条）。判重只看原始字段。
    ignore = {"id", "pace_s", "pace"}
    return tuple(sorted((k, str(v)) for k, v in item.items() if k not in ignore))

def _pace_seconds(item: dict) -> int | None:
    distance_km = float(item.get("distance_km") or 0)
    duration_s = float(item.get("duration_s") or 0)
    if distance_km <= 0 or duration_s <= 0:
        return None
    return int(round(duration_s / distance_km))

def _format_pace(seconds: int | None) -> str | None:
    if seconds is None:
        return None
    seconds = int(round(seconds))
    return f"{seconds // 60}:{seconds % 60:02d}"

def add_pace(item: dict) -> dict:

    enriched = dict(item)
    pace = _pace_seconds(item)
    if pace is not None:
        enriched["pace_s"] = pace
        enriched["pace"] = _format_pace(pace)
    return enriched

def _record(item: dict) -> dict:
    return {
        "id": item.get("id"),
        "date": item.get("date"),
        "distance_km": item.get("distance_km"),
        "duration_s": item.get("duration_s"),
        "pace_s": item.get("pace_s"),
        "pace": item.get("pace"),
        "avg_hr": item.get("avg_hr"),
        "calories": item.get("calories"),
    }

def _summarise(items: list[dict], year: str | None = None, month: str | None = None) -> dict:
    count = len(items)
    distance = round(sum(float(i.get("distance_km") or 0) for i in items), 2)
    duration = int(round(sum(float(i.get("duration_s") or 0) for i in items)))
    calories = int(round(sum(float(i.get("calories") or 0) for i in items)))
    hr_values = [int(i["avg_hr"]) for i in items if i.get("avg_hr")]
    avg_hr = round(sum(hr_values) / len(hr_values)) if hr_values else None
    pace_s = _pace_seconds({"distance_km": distance, "duration_s": duration})
    summary: dict = {
        "count": count,
        "distance_km": distance,
        "duration_s": duration,
        "calories": calories,
        "avg_hr": avg_hr,
        "pace_s": pace_s,
        "pace": _format_pace(pace_s),
    }
    if year is not None:
        summary["year"] = year
    if month is not None:
        summary["month"] = month
    return summary

def compute_stats(activities: list[dict]) -> dict:

    enriched = [add_pace(item) for item in activities]
    enriched.sort(key=lambda x: (x.get("date", ""), str(x.get("id", ""))))

    totals = _summarise(enriched)
    totals["latest_date"] = enriched[-1]["date"] if enriched else None
    if not enriched:
        return {
            "totals": totals,
            "best": {},
            "recent7": _summarise([]),
            "recent30": _summarise([]),
            "streak_current": 0,
            "streak_longest": 0,
            "yearly": [],
            "monthly": [],
            "by_year": [],
        }

    longest = max(enriched, key=lambda x: float(x.get("distance_km") or 0))
    fastest_candidates = [x for x in enriched if x.get("pace_s")]
    fastest = min(fastest_candidates, key=lambda x: x["pace_s"]) if fastest_candidates else {}
    most_calories_candidates = [x for x in enriched if x.get("calories")]
    most_calories = (
        max(most_calories_candidates, key=lambda x: x["calories"])
        if most_calories_candidates
        else {}
    )
    highest_hr_candidates = [x for x in enriched if x.get("avg_hr")]
    highest_hr = (
        max(highest_hr_candidates, key=lambda x: x["avg_hr"])
        if highest_hr_candidates
        else {}
    )

    latest = date.fromisoformat(enriched[-1]["date"])
    start7 = latest - timedelta(days=6)
    start30 = latest - timedelta(days=29)
    recent7 = [
        x for x in enriched if start7 <= date.fromisoformat(x["date"]) <= latest
    ]
    recent30 = [
        x for x in enriched if start30 <= date.fromisoformat(x["date"]) <= latest
    ]

    dates = sorted({date.fromisoformat(x["date"]) for x in enriched})
    streak_current = 0
    cursor = latest
    date_set = set(dates)
    while cursor in date_set:
        streak_current += 1
        cursor -= timedelta(days=1)

    streak_longest = 0
    current_streak = 0
    previous: date | None = None
    for run_date in dates:
        if previous is not None and (run_date - previous).days == 1:
            current_streak += 1
        else:
            current_streak = 1
        streak_longest = max(streak_longest, current_streak)
        previous = run_date

    year_groups: dict[str, list[dict]] = {}
    month_groups: dict[str, list[dict]] = {}
    for item in enriched:
        run_date = item["date"]
        year_groups.setdefault(run_date[:4], []).append(item)
        month_groups.setdefault(run_date[:7], []).append(item)

    yearly = [
        _summarise(year_groups[year], year=year)
        for year in sorted(year_groups, reverse=True)
    ]
    monthly = [
        _summarise(month_groups[month], month=month)
        for month in sorted(month_groups)
    ]

    descending = sorted(
        enriched, key=lambda x: (x.get("date", ""), str(x.get("id", ""))), reverse=True
    )
    by_year = []
    for summary in yearly:
        year = summary["year"]
        by_year.append(
            {
                "year": year,
                "summary": summary,
                "activities": [_record(x) for x in descending if x["date"][:4] == year],
            }
        )

    return {
        "totals": totals,
        "best": {
            "longest": _record(longest),
            "fastest": _record(fastest) if fastest else {},
            "most_calories": _record(most_calories) if most_calories else {},
            "highest_hr": _record(highest_hr) if highest_hr else {},
        },
        "recent7": _summarise(recent7),
        "recent30": _summarise(recent30),
        "streak_current": streak_current,
        "streak_longest": streak_longest,
        "yearly": yearly,
        "monthly": monthly,
        "by_year": by_year,
    }

def main() -> None:
    tokens = "".join(os.environ.get("GARMINTOKENS", "").split())
    email = os.environ.get("GARMIN_EMAIL", "").strip()
    password = os.environ.get("GARMIN_PASSWORD", "")
    region_env = os.environ.get("GARMIN_REGION", "").strip().lower()
    is_cn = region_env == "cn"

    local_tokenstore = Path.home() / ".garminconnect"
    local_token_file = local_tokenstore / "garmin_tokens.json"
    use_local_store = local_token_file.is_file()
    if not region_env and use_local_store:
        try:
            if _token_text_indicates_cn(local_token_file.read_text(encoding="utf-8")):
                is_cn = True
        except OSError:
            pass
    if not region_env and not use_local_store and tokens:
        if _token_text_indicates_cn(tokens):
            is_cn = True

    token_only = os.environ.get("GARMIN_TOKEN_ONLY", "").strip() == "1"
    if token_only:
        email, password = "", ""
        if not use_local_store and len(tokens) < 100:
            sys.exit(
                "GARMINTOKENS 缺失或不完整（正常令牌是很长的一串 JSON）。\n"
                "在本机运行 python3 scripts/garmin-token.py，把打印出来的整段 JSON\n"
                "更新到 GitHub 仓库 Settings → Secrets and variables → Actions → GARMINTOKENS。"
            )

    if not use_local_store and not tokens and (not email or not password):
        sys.exit("缺少登录信息：请先运行 python3 scripts/garmin-token.py 生成本机令牌，"
                 "或设置 GARMIN_EMAIL + GARMIN_PASSWORD / GARMINTOKENS。")
    if tokens and len(tokens) < 100 and not token_only:
        print("警告：GARMINTOKENS 看起来不完整（正常令牌是很长的一串），将回退到账号密码登录。")

    allowed_types = {
        t.strip()
        for t in os.environ.get("GARMIN_TYPES", "running").split(",")
        if t.strip()
    }
    try:
        limit = int(os.environ.get("GARMIN_LIMIT", "100"))
    except ValueError:
        limit = 100

    try:
        from garminconnect import Garmin, GarminConnectAuthenticationError
    except ImportError:
        sys.exit("未安装 garminconnect，请先执行：pip install --upgrade garminconnect")

    def mfa_code() -> str:
        code = os.environ.get("GARMIN_MFA_CODE", "").strip()
        if not code:
            raise RuntimeError("账号开启了双重验证，请把当前验证码填入 GARMIN_MFA_CODE 后重试")
        return code

    def cause_chain(exc: BaseException) -> str:

        parts, seen = [], set()
        while exc is not None and id(exc) not in seen:
            seen.add(id(exc))
            parts.append(f"{type(exc).__name__}: {exc}")
            exc = exc.__cause__ or exc.__context__
        return "\n    ← ".join(parts)

    def do_login():
        client = Garmin(
            email=email or None,
            password=password or None,
            prompt_mfa=mfa_code,
            is_cn=is_cn,
        )
        if use_local_store:
            print("使用本机令牌登录（~/.garminconnect）……")
            client.login(str(local_tokenstore))
        elif tokens:
            print("使用 GARMINTOKENS 令牌登录……")
            client.login(tokens)
        else:
            print("使用账号密码登录……")
            client.login()
        return client

    if tokens and not use_local_store:
        print(token_expiry_note(tokens))
    attempts = 2 if (use_local_store or tokens) else 1
    client = None
    for attempt in range(1, attempts + 1):
        try:
            client = do_login()
            break
        except Exception as exc:
            detail = cause_chain(exc)
            if attempt < attempts:
                print(f"登录失败（第 {attempt} 次），90 秒后重试：\n    {detail}", flush=True)
                time.sleep(90)
                continue
            msg = str(exc)
            if not isinstance(exc, GarminConnectAuthenticationError):
                sys.exit(f"Garmin 登录失败：\n    {detail}")
            if token_only:
                sys.exit(
                    f"令牌登录连续 {attempts} 次失败：\n    {detail}\n"
                    "· 原因里有 429 / Too Many Requests / timeout：Garmin 临时限流，过一会儿再手动 Run workflow 即可，令牌不用动；\n"
                    "· 原因里有 401 / Unauthorized / expired：令牌失效，在本机运行 python3 scripts/garmin-token.py 重新生成，\n"
                    "  把整段 JSON 更新到 GitHub Secret GARMINTOKENS。"
                )
            if "Username and password are required" in msg:
                sys.exit(
                    "登录信息无效：GARMINTOKENS 不是有效的令牌，且 GARMIN_EMAIL/GARMIN_PASSWORD "
                    "为空或不被接受。请检查 GitHub Secrets：令牌必须是 garmin-token.py 打印的完整字符串；"
                    "账号密码必须能用浏览器登录 garmin.cn。"
                )
            sys.exit(f"Garmin 登录失败（请检查账号密码/验证码）：\n    {detail}")

    try:
        activities = client.get_activities(0, limit)
    except Exception as exc:
        sys.exit(f"拉取活动列表失败：{exc}")

    token_out = os.environ.get("GARMIN_TOKEN_OUT", "").strip()
    if tokens and not use_local_store and token_out:
        try:
            fresh = client.client.dumps()
            if json.loads(fresh) != json.loads(tokens):
                out = Path(token_out)
                out.parent.mkdir(parents=True, exist_ok=True)
                fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    fh.write(fresh)
                print("令牌已续期，交给下一步回写 GitHub Secret GARMINTOKENS")
            else:
                print("令牌没有变化，不需要回写")
        except Exception as exc:
            print(f"警告：读取续期后的令牌失败（不影响这次同步）：{type(exc).__name__}")

    data = load_existing()
    seen_ids = set()
    seen_fingerprints = set()
    merged_rows = []
    for item in data.get("activities", []):
        item_id = str(item.get("id"))
        item_fingerprint = fingerprint(item)
        if item_id in seen_ids or item_fingerprint in seen_fingerprints:
            continue
        if item_id:
            seen_ids.add(item_id)
        seen_fingerprints.add(item_fingerprint)
        merged_rows.append(item)

    added = 0
    for activity in activities or []:
        item = to_item(activity, allowed_types)
        if item is None:
            continue
        item_fingerprint = fingerprint(item)
        if item["id"] in seen_ids or item_fingerprint in seen_fingerprints:
            continue
        seen_ids.add(item["id"])
        seen_fingerprints.add(item_fingerprint)
        merged_rows.append(item)
        added += 1

    merged = sorted(merged_rows, key=lambda x: (x["date"], x["id"]))
    data["updated"] = datetime.now(TZ).isoformat(timespec="seconds")
    data["activities"] = [add_pace(item) for item in merged]
    data["stats"] = compute_stats(data["activities"])

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(f"同步完成：新增 {added} 条，共 {len(merged)} 条跑步记录")

if __name__ == "__main__":
    main()
