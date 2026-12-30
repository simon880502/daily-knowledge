"""推播今日精選到 ntfy 與網站的 Web Push。用法：python notify.py [fail|pushtest]"""
import datetime as dt
import json
import os
import sys
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

TOPIC = "hzx_tm"
SITE = "https://simon880502.github.io/daily-knowledge/"


def post(payload: dict) -> None:
    req = urllib.request.Request("https://ntfy.sh", data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=20).read()


def web_push(title: str, body: str, url: str) -> None:
    token = os.environ.get("SUGGEST_TOKEN")
    if not token:
        print("web push skipped: no token")
        return
    req = urllib.request.Request(
        "https://daily-knowledge-suggest.daytrade-lab-cron.workers.dev/push/send",
        data=json.dumps({"title": title, "body": body, "url": url}).encode(), method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}", "User-Agent": "daily-knowledge/1.0"})
    try:
        print("web push:", urllib.request.urlopen(req, timeout=60).read().decode())
    except Exception as e:  # noqa: BLE001  Web Push 失敗不影響 ntfy
        print(f"web push failed: {e}", file=sys.stderr)


if len(sys.argv) > 1 and sys.argv[1] == "pushtest":
    web_push("每日常識・測試通知", "收到這則就代表推播設定好了。", "./")
    sys.exit(0)

if len(sys.argv) > 1 and sys.argv[1] == "fail":
    post({"topic": TOPIC, "title": "每日常識更新失敗", "message": "今天的內容沒有產生，請看 GitHub Actions 紀錄。",
          "tags": ["warning"], "click": "https://github.com/simon880502/daily-knowledge/actions"})
    sys.exit(0)

today = dt.datetime.now(ZoneInfo("Asia/Taipei")).date().isoformat()
doc = json.loads((Path(__file__).resolve().parent.parent / "data" / f"{today}.json").read_text("utf-8"))
it = next((x for x in doc["items"] if x["cat"] == doc["highlight"]), doc["items"][0])
post({"topic": TOPIC, "title": f"每日常識 {today}｜{it['emoji']} {it['cat_name']}",
      "message": f"{it['title']}\n{it['takeaway']}\n\n今天共 {len(doc['items'])} 則，點開看全部",
      "tags": ["books"], "click": f"{SITE}#/day/{today}"})
print("notified")
web_push(f"{it['emoji']} {it['title']}", f"{it['takeaway']}\n今天共 {len(doc['items'])} 則，點開看全部", f"./#/card/{today}/{it['cat']}")
