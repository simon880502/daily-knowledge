"""每日常識生成：每天產生一份 data/YYYY-MM-DD.json，並更新 data/index.json。

環境變數：
  ANTHROPIC_API_KEY  必填
  KNOW_DATE          選填，指定日期 YYYY-MM-DD（預設為台北時間今天）
  KNOW_DRY_RUN=1     選填，不呼叫 API，只印出 prompt
  KNOW_FILL=1        選填，保留當天已有的內容，只補還沒有的分類（新增分類時用）
"""
import datetime as dt
import json
import math
import os
import random
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).parent))
from categories import CATEGORIES  # noqa: E402
from countries import COUNTRIES  # noqa: E402
import oracle  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
INDEX = DATA / "index.json"
MODEL = "claude-sonnet-5-5"
TPE = ZoneInfo("Asia/Taipei")
EPOCH = dt.date(2026, 1, 1)
HISTORY_PER_CAT = 150

TERMS = ["春分", "清明", "穀雨", "立夏", "小滿", "芒種", "夏至", "小暑", "大暑", "立秋", "處暑", "白露",
         "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒", "立春", "雨水", "驚蟄"]


# ---------- 節氣（太陽視黃經，Meeus 低精度公式，誤差遠小於一天） ----------
def sun_longitude(t_utc: dt.datetime) -> float:
    jd = t_utc.timestamp() / 86400 + 2440587.5
    T = (jd - 2451545.0) / 36525
    L0 = 280.46646 + 36000.76983 * T
    M = math.radians(357.52911 + 35999.05029 * T)
    C = ((1.914602 - 0.004817 * T) * math.sin(M) + (0.019993 - 0.000101 * T) * math.sin(2 * M)
         + 0.000289 * math.sin(3 * M))
    omega = math.radians(125.04 - 1934.136 * T)
    return (L0 + C - 0.00569 - 0.00478 * math.sin(omega)) % 360


def term_index(day: dt.date) -> int:
    end_of_day = dt.datetime.combine(day + dt.timedelta(days=1), dt.time(), TPE).astimezone(dt.timezone.utc)
    return int(sun_longitude(end_of_day) // 15)


def solar_term(day: dt.date) -> dict:
    idx = term_index(day)
    start = day
    while term_index(start - dt.timedelta(days=1)) == idx:
        start -= dt.timedelta(days=1)
    nxt = day + dt.timedelta(days=1)
    while term_index(nxt) == idx:
        nxt += dt.timedelta(days=1)
    return {"name": TERMS[idx], "start": start.isoformat(), "next": TERMS[(idx + 1) % 24], "next_date": nxt.isoformat()}


# ---------- 歷史紀錄 ----------
def load_index() -> list:
    if INDEX.exists():
        return json.loads(INDEX.read_text("utf-8"))["days"]
    return []


def pick_country(days: list, today: str) -> tuple:
    order = list(COUNTRIES)
    random.Random(20261224).shuffle(order)
    used = [it.get("code") for d in days if d["date"] != today for it in d["items"] if it["cat"] == "flag"]
    cycle = len(used) // len(order)
    recent = set(used[cycle * len(order):])
    for code, name in order:
        if code not in recent:
            return code, name
    return order[0]


# ---------- Prompt ----------
SCHEMA = {
    "type": "object",
    "properties": {
        "highlight": {"type": "string", "description": "今天最有趣、最適合推播的一則的 cat id"},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "cat": {"type": "string"},
                    "title": {"type": "string"},
                    "subtitle": {"type": "string"},
                    "body": {"type": "string"},
                    "takeaway": {"type": "string"},
                    "keywords": {"type": "array", "items": {"type": "string"}},
                    "wiki_title": {"type": "string"},
                    "wiki_title_en": {"type": "string"},
                    "image_query": {"type": "string"},
                    "next_topic": {"type": "string"},
                    "next_hint": {"type": "string"},
                },
                "required": ["cat", "title", "subtitle", "body", "takeaway", "keywords",
                             "wiki_title", "wiki_title_en", "image_query", "next_topic", "next_hint"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["highlight", "items"],
    "additionalProperties": False,
}

SYSTEM = """你是「每日常識」的編輯，為一位好奇的台灣上班族每天寫一份補充常識。
寫作規則：
- 一律用台灣繁體中文與台灣慣用語（例如「影片」不是「視頻」、「品質」不是「質量」）。
- 每則 body 約 200–320 字（分類寫法另有指定時照分類寫法），分 2–3 段，用 \\n\\n 分段；口吻親切、像朋友分享，不要說教或堆砌形容詞。
- 內容必須正確、有根據。不確定或有爭議的說法要寫「一說」或「據傳」，絕不捏造數字、人名、年代或出處。
- title 要短而吸引人（30 字內）；takeaway 是一句話的重點，讓人看完記得住（40 字內）。
- keywords 給 2–4 個關鍵詞，方便日後搜尋。
- wiki_title：這則主角在中文維基百科的確切條目名稱（例如「馬丘比丘」「老子」「忒修斯之船」「機會成本」「冬至」）；國旗填國家條目名。沒有合適條目就填空字串。
- wiki_title_en：同一主角的英文維基百科條目名稱（例如 "Machu Picchu"），沒有就填空字串。
- image_query：主角條目沒有圖時的備用配圖，填一個「有代表圖片」的英文維基百科條目名稱，要和內容直接相關、能拍到或畫出來的東西（例如 "Water immersion wrinkling"、"Onion"、"Theseus"）。
- 不要重複「已寫過的題目」中的主題，也避免換句話說的同一主題。
- 如果某分類有「今日指定題目」，那是昨天已向讀者預告的，必須寫這個題目。
- next_topic：明天這個分類要寫的具體題目（依「明日子主題」挑選，不可和今天或已寫過的重複），給編輯自己看，寫清楚主角是誰／什麼。
- next_hint：給讀者看的明日預告，一句話（25 字內），勾起好奇但不要把答案說破，例如「為什麼北極熊的皮膚其實是黑色的？」。"""


def previous_plan(day: dt.date) -> dict:
    p = DATA / f"{(day - dt.timedelta(days=1)).isoformat()}.json"
    if not p.exists():
        return {}
    doc = json.loads(p.read_text("utf-8"))
    return {it["cat"]: it["next_topic"] for it in doc["items"] if it.get("next_topic")}


def next_titles(day: dt.date) -> dict:
    """補舊日期時，隔天可能已經有內容，預告要對得上。"""
    p = DATA / f"{(day + dt.timedelta(days=1)).isoformat()}.json"
    if not p.exists():
        return {}
    return {it["cat"]: f"{it['title']}（{it['subtitle']}）" for it in json.loads(p.read_text("utf-8"))["items"]}


def build_prompt(day: dt.date, days: list, cats: list, existing: list) -> tuple:
    n = (day - EPOCH).days
    today = day.isoformat()
    tomorrow = day + dt.timedelta(days=1)
    term = solar_term(day)
    term_next = solar_term(tomorrow)
    code, cname = pick_country(days, today)
    ncode, ncname = pick_country(days + [{"date": today, "items": [{"cat": "flag", "code": code}]}], tomorrow.isoformat())
    plan = previous_plan(day)
    after = next_titles(day) if existing else {}
    past = {c["id"]: [] for c in CATEGORIES}
    for d in days:
        if d["date"] == today:
            continue
        for it in d["items"]:
            if it["cat"] in past and len(past[it["cat"]]) < HISTORY_PER_CAT:
                past[it["cat"]].append(it["title"])
    # 動物專欄是後來才獨立出來的，以前的動物題目寫在 nature
    past["animal"] += past["nature"]

    lines = [f"今天是 {today}（{['一','二','三','四','五','六','日'][day.weekday()]}）。請依下列 {len(cats)} 個分類各寫一則，items 依此順序輸出，cat 填分類 id。", ""]
    if existing:
        lines += ["今天其他分類已經寫好，不要和這些題目重複：" + "、".join(it["title"] for it in existing), ""]
    subs = {}
    next_subs = {}
    for c in cats:
        sub = c["subs"][n % len(c["subs"])]
        nsub = c["subs"][(n + 1) % len(c["subs"])]
        subs[c["id"]], next_subs[c["id"]] = sub, nsub
        extra = ""
        if c["id"] == "flag":
            extra = f"\n  今天的國家：{cname}（ISO 代碼 {code}）\n  明天的國家：{ncname}（next_topic 填這個國家）"
        if c["id"] == "term":
            # 一個節氣約 15 天，只在交節氣當天介紹，其他日子專心寫命理
            def term_day(t, d):
                if t["start"] == d.isoformat():
                    return f"節氣日，介紹今天開始的「{t['name']}」"
                return f"命理日，不要另外介紹節氣（目前是{t['name']}，已經介紹過了），標題、副標和預告也不要放節氣；命理內容本身需要時可以順帶提到"
            extra = f"\n  今天寫：{term_day(term, day)}\n  明天寫：{term_day(term_next, tomorrow).replace('今天開始', '明天開始')}（next_topic 照這個方向）"
            if term["start"] != today:
                extra += "\n  指定題目裡如果有節氣名稱，略過它，只寫命理的部分"
        if c["id"] == "iching":
            h, hn = oracle.hexagram(day), oracle.hexagram(tomorrow)
            extra = f"\n  今天的卦：第{h['no']}卦 {h['full']}（上{h['upper']}下{h['lower']}）\n  明天的卦：第{hn['no']}卦 {hn['full']}（next_topic 填這卦）"
        if c["id"] == "tarot":
            t, tn = oracle.tarot(day), oracle.tarot(tomorrow)
            extra = f"\n  今天的牌：{t['zh']}（{t['en']}，{t['arcana']}）\n  明天的牌：{tn['zh']}（{tn['en']}，next_topic 填這張）"
        if plan.get(c["id"]) and c["id"] not in ("flag", "iching", "tarot"):
            extra += f"\n  今日指定題目：{plan[c['id']]}"
        if after.get(c["id"]):
            extra += f"\n  明天的內容已經寫好，next_topic 和 next_hint 必須對應這個題目：{after[c['id']]}"
        hist = "、".join(past[c["id"]]) or "（無）"
        lines.append(f"■ cat={c['id']}｜{c['name']}｜今日子主題：{sub}｜明日子主題：{nsub}\n  寫法：{c['guide']}{extra}\n  已寫過的題目：{hist}\n")
    meta = {"country": {"code": code, "name": cname}, "solar_term": term, "subs": subs, "next_subs": next_subs}
    return "\n".join(lines), meta


# ---------- 呼叫 Claude ----------
def call_claude(prompt: str) -> dict:
    import anthropic

    client = anthropic.Anthropic()
    with client.beta.messages.stream(
        model=MODEL,
        max_tokens=32000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM,
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        msg = stream.get_final_message()
    print(f"stop_reason={msg.stop_reason} model={msg.model} usage in={msg.usage.input_tokens} out={msg.usage.output_tokens}")
    if msg.stop_reason == "refusal":
        raise RuntimeError(f"refusal: {msg.stop_details}")
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("hit max_tokens")
    text = next(b.text for b in msg.content if b.type == "text")
    return json.loads(text)


def validate(result: dict, cats: list) -> None:
    want = [c["id"] for c in cats]
    got = [it["cat"] for it in result["items"]]
    if sorted(got) != sorted(want):
        raise ValueError(f"categories mismatch: {got}")
    for it in result["items"]:
        if len(it["title"].strip()) < 2 or len(it["body"].strip()) < 80:
            raise ValueError(f"item too short: {it['cat']}")


def main() -> None:
    day = dt.date.fromisoformat(os.environ["KNOW_DATE"]) if os.environ.get("KNOW_DATE") else dt.datetime.now(TPE).date()
    today = day.isoformat()
    days = load_index()
    old = None
    if os.environ.get("KNOW_FILL"):
        old = json.loads((DATA / f"{today}.json").read_text("utf-8"))
    existing = old["items"] if old else []
    have = {it["cat"] for it in existing}
    cats = [c for c in CATEGORIES if c["id"] not in have]
    if not cats:
        print(f"{today}: nothing to fill")
        return
    prompt, meta = build_prompt(day, days, cats, existing)
    if os.environ.get("KNOW_DRY_RUN"):
        print(prompt)
        return

    for attempt in (1, 2):
        try:
            result = call_claude(prompt)
            validate(result, cats)
            break
        except Exception as e:  # noqa: BLE001
            print(f"attempt {attempt} failed: {e}", file=sys.stderr)
            if attempt == 2:
                raise

    cat_meta = {c["id"]: c for c in CATEGORIES}
    order = {c["id"]: i for i, c in enumerate(CATEGORIES)}
    items = []
    for it in sorted(result["items"], key=lambda x: order[x["cat"]]):
        c = cat_meta[it["cat"]]
        it = {"cat": c["id"], "cat_name": c["name"], "emoji": c["emoji"], "sub": meta["subs"][c["id"]],
              "next_sub": meta["next_subs"][c["id"]], **it}
        if c["id"] == "flag":
            it["code"] = meta["country"]["code"]
        if c["id"] == "iching":
            it["hexagram"] = oracle.hexagram(day)
        if c["id"] == "tarot":
            t = oracle.tarot(day)
            it["tarot"] = {"zh": t["zh"], "en": t["en"], "arcana": t["arcana"]}
            it["image"], it["image_credit"] = t["image"], t["credit"]
        items.append(it)
    highlight = result["highlight"] if result["highlight"] in order else items[0]["cat"]

    doc = {"date": today, "solar_term": meta["solar_term"], "highlight": highlight, "items": items}
    # 補分類時只替新的項目配圖，舊內容原封不動
    try:
        from enrich import enrich_doc
        enrich_doc(doc)
    except Exception as e:  # noqa: BLE001  配圖失敗不影響當天內容
        print(f"enrich failed: {e}", file=sys.stderr)
    if old:
        highlight = old["highlight"]
        items = sorted(existing + items, key=lambda x: order.get(x["cat"], len(order)))
        doc = {**old, "items": items}
    DATA.mkdir(exist_ok=True)
    (DATA / f"{today}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1), "utf-8")

    entry = {"date": today, "highlight": highlight,
             "items": [{k: it[k] for k in ("cat", "title", "keywords") if k in it} | ({"code": it["code"]} if "code" in it else {})
                       for it in items]}
    days = [d for d in days if d["date"] != today] + [entry]
    days.sort(key=lambda d: d["date"], reverse=True)
    INDEX.write_text(json.dumps({"days": days}, ensure_ascii=False, indent=1), "utf-8")
    (ROOT / "categories.json").write_text(
        json.dumps({c["id"]: f"{c['emoji']} {c['name']}" for c in CATEGORIES}, ensure_ascii=False), "utf-8")
    print(f"wrote {today}: {len(items)} items, highlight={highlight}")


if __name__ == "__main__":
    main()
