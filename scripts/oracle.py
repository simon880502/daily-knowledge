"""易經六十四卦與偉特塔羅七十八張牌的每日輪替（固定順序，程式決定，不交給模型挑）。"""
import datetime as dt
import random
import urllib.parse

START = dt.date(2026, 12, 25)

# 三爻由下而上，1 = 陽爻
TRIGRAMS = {"乾": ("111", "天"), "兌": ("110", "澤"), "離": ("101", "火"), "震": ("100", "雷"),
            "巽": ("011", "風"), "坎": ("010", "水"), "艮": ("001", "山"), "坤": ("000", "地")}

# 文王卦序：(卦名, 上卦, 下卦)
_HEX = """乾 乾 乾|坤 坤 坤|屯 坎 震|蒙 艮 坎|需 坎 乾|訟 乾 坎|師 坤 坎|比 坎 坤|小畜 巽 乾|履 乾 兌|泰 坤 乾|否 乾 坤
同人 乾 離|大有 離 乾|謙 坤 艮|豫 震 坤|隨 兌 震|蠱 艮 巽|臨 坤 兌|觀 巽 坤|噬嗑 離 震|賁 艮 離|剝 艮 坤|復 坤 震
无妄 乾 震|大畜 艮 乾|頤 艮 震|大過 兌 巽|坎 坎 坎|離 離 離|咸 兌 艮|恆 震 巽|遯 乾 艮|大壯 震 乾|晉 離 坤|明夷 坤 離
家人 巽 離|睽 離 兌|蹇 坎 艮|解 震 坎|損 艮 兌|益 巽 震|夬 兌 乾|姤 乾 巽|萃 兌 坤|升 坤 巽|困 兌 坎|井 坎 巽
革 兌 離|鼎 離 巽|震 震 震|艮 艮 艮|漸 巽 艮|歸妹 震 兌|豐 震 離|旅 離 艮|巽 巽 巽|兌 兌 兌|渙 巽 坎|節 坎 兌
中孚 巽 兌|小過 震 艮|既濟 坎 離|未濟 離 坎"""
HEXAGRAMS = [tuple(x.split()) for x in _HEX.replace("\n", "|").split("|")]
assert len(HEXAGRAMS) == 64


def hexagram(day: dt.date) -> dict:
    i = (day - START).days % 64
    name, up, low = HEXAGRAMS[i]
    full = f"{TRIGRAMS[up][1]}{TRIGRAMS[low][1]}{name}" if up != low else f"{name}為{TRIGRAMS[up][1]}"
    return {"no": i + 1, "name": name, "upper": up, "lower": low, "full": full,
            "lines": TRIGRAMS[low][0] + TRIGRAMS[up][0], "symbol": chr(0x4DC0 + i)}


MAJOR = [("愚者", "The Fool", "00 Fool"), ("魔術師", "The Magician", "01 Magician"),
         ("女祭司", "The High Priestess", "02 High Priestess"), ("皇后", "The Empress", "03 Empress"),
         ("皇帝", "The Emperor", "04 Emperor"), ("教皇", "The Hierophant", "05 Hierophant"),
         ("戀人", "The Lovers", "06 Lovers"), ("戰車", "The Chariot", "07 Chariot"),
         ("力量", "Strength", "08 Strength"), ("隱者", "The Hermit", "09 Hermit"),
         ("命運之輪", "Wheel of Fortune", "10 Wheel of Fortune"), ("正義", "Justice", "11 Justice"),
         ("吊人", "The Hanged Man", "12 Hanged Man"), ("死神", "Death", "13 Death"),
         ("節制", "Temperance", "14 Temperance"), ("惡魔", "The Devil", "15 Devil"),
         ("高塔", "The Tower", "16 Tower"), ("星星", "The Star", "17 Star"), ("月亮", "The Moon", "18 Moon"),
         ("太陽", "The Sun", "19 Sun"), ("審判", "Judgement", "20 Judgement"), ("世界", "The World", "21 World")]
SUITS = [("權杖", "Wands", "Wands"), ("聖杯", "Cups", "Cups"), ("寶劍", "Swords", "Swords"), ("錢幣", "Pentacles", "Pents")]
RANKS = [("王牌", "Ace"), ("二", "Two"), ("三", "Three"), ("四", "Four"), ("五", "Five"), ("六", "Six"), ("七", "Seven"),
         ("八", "Eight"), ("九", "Nine"), ("十", "Ten"), ("侍者", "Page"), ("騎士", "Knight"), ("皇后", "Queen"), ("國王", "King")]

TAROT = [{"zh": zh, "en": en, "arcana": "大阿爾克那", "file": f"RWS Tarot {f}.jpg"} for zh, en, f in MAJOR]
for szh, sen, sf in SUITS:
    for r, (rzh, ren) in enumerate(RANKS, 1):
        TAROT.append({"zh": f"{szh}{rzh}", "en": f"{ren} of {sen}", "arcana": f"小阿爾克那・{szh}",
                      "file": f"{sf}{r:02d}.jpg"})
assert len(TAROT) == 78
_ORDER = list(range(78))
random.Random(78).shuffle(_ORDER)


def tarot(day: dt.date) -> dict:
    c = dict(TAROT[_ORDER[(day - START).days % 78]])
    f = urllib.parse.quote(c["file"].replace(" ", "_"))
    c["image"] = f"https://commons.wikimedia.org/wiki/Special:FilePath/{f}?width=500"
    c["credit"] = f"https://commons.wikimedia.org/wiki/File:{f}"
    return c
