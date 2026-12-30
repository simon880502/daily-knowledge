"""替每則內容找維基百科連結與配圖（不呼叫 LLM）。

圖片來源順序：中文維基條目首圖 → 英文維基條目首圖 → 維基共享資源搜尋。
用法：python enrich.py data/2026-12-24.json   （只補還沒有圖的項目）
"""
from __future__ import annotations
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

UA = {"User-Agent": "daily-knowledge/1.0 (static site generator)"}
NO_IMAGE = {"term", "iching", "song"}  # 節氣命理不配圖；易經卦象由網頁畫出


def api(host: str, **params) -> dict:
    params = {**params, "format": "json", "formatversion": "2"}
    url = f"https://{host}/w/api.php?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        time.sleep(1.5)  # 對 Wikimedia 保持低頻率
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
                j = json.load(r)
            if "error" in j:
                if "too-busy" in j["error"].get("code", "") and attempt < 4:
                    print("  search busy, retry", file=sys.stderr)
                    time.sleep(10 * (attempt + 1))
                    continue
                raise RuntimeError(j["error"].get("code"))
            return j
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            wait = int(e.headers.get("Retry-After") or 0) or 10 * (attempt + 1)
            print(f"  429, wait {wait}s", file=sys.stderr)
            time.sleep(min(wait, 60))


def wiki_page(lang: str, title: str) -> dict | None:
    if not title:
        return None
    try:
        j = api(f"{lang}.wikipedia.org", action="query", titles=title, prop="pageimages|info",
                piprop="thumbnail|name", pithumbsize=960, inprop="url", redirects=1)
    except Exception as e:  # noqa: BLE001
        print(f"  wiki {lang}:{title} error {e}", file=sys.stderr)
        return None
    page = j["query"]["pages"][0]
    if page.get("missing") or page.get("invalid"):
        return None
    name = page["title"]
    url = (f"https://zh.wikipedia.org/zh-tw/{urllib.parse.quote(name.replace(' ', '_'))}" if lang == "zh"
           else page["fullurl"])
    out = {"url": url, "lang": lang}
    file = page.get("pageimage", "")
    if page.get("thumbnail") and file.lower().endswith(IMG_EXT):
        out["image"] = page["thumbnail"]["source"].split("?")[0]
        out["credit"] = f"https://{lang}.wikipedia.org/wiki/File:{urllib.parse.quote(file)}"
    return out


IMG_EXT = (".jpg", ".jpeg", ".png", ".webp")


def commons_search(query: str) -> dict | None:
    if not query:
        return None
    try:
        j = api("commons.wikimedia.org", action="query", generator="search", gsrsearch=query,
                gsrnamespace=6, gsrlimit=3, prop="imageinfo", iiprop="url", iiurlwidth=960)
    except Exception as e:  # noqa: BLE001
        print(f"  commons {query} error {e}", file=sys.stderr)
        return None
    pages = sorted(j.get("query", {}).get("pages", []), key=lambda p: p.get("index", 99))
    for p in pages:
        info = (p.get("imageinfo") or [{}])[0]
        if info.get("thumburl") and p["title"].lower().endswith(IMG_EXT):
            return {"image": info["thumburl"].split("?")[0], "credit": info.get("descriptionurl", "")}
    return None


def wiki_search(query: str) -> dict | None:
    """英文維基全文搜尋，取前幾個有首圖的條目。"""
    if not query:
        return None
    try:
        j = api("en.wikipedia.org", action="query", generator="search", gsrsearch=query, gsrlimit=2,
                prop="pageimages", piprop="thumbnail|name", pithumbsize=960)
    except Exception as e:  # noqa: BLE001
        print(f"  search {query} error {e}", file=sys.stderr)
        return None
    pages = sorted(j.get("query", {}).get("pages", []), key=lambda p: p.get("index", 99))
    for p in pages:
        file = p.get("pageimage", "")
        if p.get("thumbnail") and file.lower().endswith(IMG_EXT):
            return {"image": p["thumbnail"]["source"].split("?")[0],
                    "credit": f"https://en.wikipedia.org/wiki/File:{urllib.parse.quote(file)}"}
    return None


def enrich_item(it: dict) -> None:
    want_image = it["cat"] not in NO_IMAGE and not it.get("image")
    if it.get("code"):  # 國家卡：國旗另外顯示，配圖改用文化／風景搜尋
        if not it.get("wiki"):
            page = wiki_page("zh", it.get("wiki_title", "")) or wiki_page("en", it.get("wiki_title_en", ""))
            if page:
                it["wiki"] = page["url"]
        if want_image:
            q = it.get("image_query", "")
            found = (wiki_page("en", q) or {}) if q else {}
            found = found if found.get("image") else (wiki_search(q) or commons_search(q))
            if found and found.get("image"):
                it["image"], it["image_credit"] = found["image"], found["credit"]
        return
    if it.get("wiki") and not want_image:
        return
    zh = wiki_page("zh", it.get("wiki_title", ""))
    en = None
    if not zh or (want_image and not zh.get("image")):
        en = wiki_page("en", it.get("wiki_title_en", ""))
    page = zh or en
    if page:
        it["wiki"] = page["url"]
    if not want_image:
        return
    for src in (zh, en):
        if src and src.get("image"):
            it["image"], it["image_credit"] = src["image"], src["credit"]
            return
    q = it.get("image_query", "")
    found = wiki_search(q) or commons_search(q)
    if found:
        it["image"], it["image_credit"] = found["image"], found["credit"]


def enrich_doc(doc: dict) -> dict:
    for it in doc["items"]:
        enrich_item(it)
        print(f"  {it['cat']:9} wiki={'y' if it.get('wiki') else '-'} image={'y' if it.get('image') else '-'}")
    return doc


if __name__ == "__main__":
    for path in sys.argv[1:]:
        p = Path(path)
        doc = enrich_doc(json.loads(p.read_text("utf-8")))
        p.write_text(json.dumps(doc, ensure_ascii=False, indent=1), "utf-8")
