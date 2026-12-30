"""用 iTunes Search API（免金鑰）找 Apple Music 連結、封面與試聽。"""
from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request

UA = {"User-Agent": "daily-knowledge/1.0 (static site generator)"}


def _norm(s: str) -> str:
    s = s.lower()
    s = re.sub(r"\(.*?\)|\[.*?\]|（.*?）", "", s)
    return re.sub(r"[\s\W_]+", "", s)


def search(term: str, country: str) -> list:
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": term, "entity": "song", "country": country, "limit": 25})
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
        return json.load(r).get("results", [])


def find_song(title: str, artist: str) -> dict | None:
    t, a = _norm(title), _norm(artist)
    if not t:
        return None
    for country in ("tw", "us"):
        try:
            results = search(f"{artist} {title}", country)
        except Exception:  # noqa: BLE001
            continue
        def score(r):
            rt, ra = _norm(r.get("trackName", "")), _norm(r.get("artistName", ""))
            s = 0
            if rt == t:
                s += 4
            elif t in rt or rt in t:
                s += 2
            if a and (a in ra or ra in a):
                s += 3
            if "live" in r.get("trackName", "").lower() or "remix" in r.get("trackName", "").lower():
                s -= 1
            return s
        best = max(results, key=score, default=None)
        if best and score(best) >= 5:
            art = best.get("artworkUrl100", "")
            return {
                "title": best["trackName"], "artist": best["artistName"], "album": best.get("collectionName", ""),
                "year": (best.get("releaseDate") or "")[:4],
                "apple": re.sub(r"[&?]uo=\d+", "", best["trackViewUrl"]),
                "artwork": art.replace("100x100bb", "600x600bb"),
                "preview": best.get("previewUrl", ""),
            }
    return None


def search_link(title: str, artist: str) -> str:
    return "https://music.apple.com/tw/search?" + urllib.parse.urlencode({"term": f"{artist} {title}"})


if __name__ == "__main__":
    for t, a in [("山丘", "李宗盛"), ("Fast Car", "Tracy Chapman"), ("被遺忘的時光", "蔡琴"), ("Harvest Moon", "Neil Young")]:
        print(t, a, find_song(t, a))
