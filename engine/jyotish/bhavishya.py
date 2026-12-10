"""भविष्यफल — what is likely to happen, and when: today, the next 7 days, this month, the next 12 months, and the next
two decades by antardasha. DRAFT; traditional Parashari timing rules, stated as likelihoods with their reasons.

Timing method (the standard one taught by Parashara-school astrologers):
  * an event of a house happens in the dasha/antardasha (and, finer, the pratyantar) of planets CONNECTED to that house —
    the lord of the house, planets placed in it, planets aspecting it, and the house's natural karaka;
  * it fires when slow transits SUPPORT it — Jupiter and Saturn both touching the house (by occupation or aspect) from the
    lagna or the Moon ("double transit"); Jupiter alone gives the promise, Saturn alone the delay/effort;
  * strength decides the flavour: a connected lord that is exalted/own-sign and not a 6/8/12 lord gives the good version
    (promotion, purchase, marriage); a 6/8/12 lord or a debilitated/dusthana lord gives the effortful version (transfer,
    loan, delay, friction).
Day / week use the Moon's transit from the natal Moon (chandra gochara) with tara-bala; the month uses the Sun, Mars,
Mercury and Venus transits from the Moon plus the running pratyantar. Health items are worded as "take care" only;
nothing here predicts death or serious illness.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .constants import NAKSHATRAS, PLANETS_HI, SIGNS_HI
from .dasha import current_periods
from .ephemeris import AnalyticBackend
from .transit import positions_at, sade_sati

_B = AnalyticBackend()
SIGN_LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
ASPECTS = {"Jupiter": (5, 7, 9), "Saturn": (3, 7, 10), "Mars": (4, 7, 8), "Rahu": (5, 7, 9), "Ketu": (5, 7, 9)}
NAK_INDEX = {n: i for i, n in enumerate(NAKSHATRAS)}

# event catalogue: primary houses, supporting houses, karakas, good / effortful wording, age window
EVENTS = {
    "marriage": {"h": [7], "s": [2, 11], "k": ["Venus", "Jupiter"], "age": (18, 50),
                 "hi": ("विवाह / रिश्ता पक्का होने का योग (अविवाहितों के लिए); विवाहितों के लिए दांपत्य में नई शुरुआत", "रिश्ते की बात में अड़चन या देरी; दांपत्य में धैर्य रखें"),
                 "en": ("Marriage / engagement likely (if single); a fresh phase in married life", "Delays or friction in relationship matters; be patient with your spouse")},
    "career": {"h": [10], "s": [6, 11], "k": ["Sun", "Saturn"], "age": (18, 70),
               "hi": ("नौकरी में तरक़्क़ी, नई ज़िम्मेदारी या नया काम मिलने के योग", "काम में बदलाव, तबादला या दबाव; सोच-समझकर नौकरी बदलें"),
               "en": ("Promotion, new responsibility or a new job likely", "Job change, transfer or pressure at work; change jobs carefully")},
    "money": {"h": [11, 2], "s": [5, 9], "k": ["Jupiter", "Venus"], "age": (16, 99),
              "hi": ("आय बढ़ने, अटका पैसा मिलने या अच्छी बचत के योग", "आय में उतार-चढ़ाव; उधार देने-लेने में सावधानी"),
              "en": ("Rising income, recovery of dues or good savings likely", "Income fluctuates; be careful lending or borrowing")},
    "expense": {"h": [12], "s": [8], "k": ["Saturn", "Rahu"], "age": (16, 99), "neg": True,
                "hi": ("ख़र्च बढ़ने के योग — शुभ कामों (घर, यात्रा, धर्म) पर ख़र्च", "अनचाहे ख़र्च / नुकसान का डर — बजट और दस्तावेज़ संभालें"),
                "en": ("Higher spending — on good causes (home, travel, charity)", "Unplanned expenses or losses — keep a budget, check documents")},
    "property": {"h": [4], "s": [11, 2], "k": ["Mars", "Venus"], "age": (21, 80),
                 "hi": ("घर, ज़मीन या वाहन ख़रीदने / घर में सुधार के योग", "घर-ज़मीन के मामलों में देरी या विवाद; काग़ज़ पक्के रखें"),
                 "en": ("Buying a house, land or vehicle / home improvement likely", "Delays or disputes in property matters; keep papers in order")},
    "children": {"h": [5], "s": [9, 11], "k": ["Jupiter"], "age": (21, 45),
                 "hi": ("संतान-सुख / परिवार बढ़ने के योग; संतान की प्रगति", "संतान से जुड़ी चिंता या देरी; डॉक्टर की सलाह साथ रखें"),
                 "en": ("Childbirth / family growing, or children's progress likely", "Worry or delay about children; keep medical advice at hand")},
    "education": {"h": [4, 5], "s": [9, 2], "k": ["Mercury", "Jupiter"], "age": (5, 30),
                  "hi": ("पढ़ाई / परीक्षा में सफलता, अच्छे दाख़िले के योग", "पढ़ाई में ध्यान भटकना या परिणाम में देरी; मेहनत बढ़ाएँ"),
                  "en": ("Success in studies / exams, a good admission likely", "Distraction or delayed results in studies; study harder")},
    "travel": {"h": [12, 9], "s": [3], "k": ["Rahu", "Moon"], "age": (16, 85),
               "hi": ("लंबी यात्रा, तीर्थ या विदेश जाने के योग", "यात्रा में थकान / अड़चन; टिकट-दस्तावेज़ पहले से तैयार रखें"),
               "en": ("Long travel, pilgrimage or going abroad likely", "Tiring or obstructed travel; prepare tickets and documents early")},
    "health": {"h": [6, 8], "s": [1], "k": ["Saturn", "Mars"], "age": (0, 120), "neg": True,
               "hi": ("सेहत ठीक रहेगी — पुरानी परेशानी से राहत के योग", "सेहत पर ध्यान देने का समय — नियमित जाँच, नींद और खान-पान"),
               "en": ("Health holds up — relief from an old complaint", "A time to look after health — check-ups, sleep and diet")},
    "dispute": {"h": [6], "s": [8, 12], "k": ["Mars", "Saturn"], "age": (16, 99), "neg": True,
                "hi": ("प्रतियोगिता / विवाद में जीत, क़र्ज़ से राहत के योग", "विवाद, मुक़दमे या क़र्ज़ का दबाव — बातचीत से सुलझाएँ"),
                "en": ("Win over competitors / disputes, relief from debt", "Disputes, litigation or debt pressure — settle by talking")},
    "father_luck": {"h": [9], "s": [5], "k": ["Jupiter", "Sun"], "age": (0, 99),
                    "hi": ("भाग्य का साथ, गुरु / पिता से सहयोग, धार्मिक कार्य के योग", "पिता / गुरु की सेहत या उनसे मतभेद का ध्यान रखें"),
                    "en": ("Luck supports you; help from father / mentors; religious events", "Mind your father's / mentor's health or differences with them")},
    "sudden": {"h": [8], "s": [12], "k": ["Rahu", "Ketu", "Saturn"], "age": (0, 120), "neg": True,
               "hi": ("अचानक लाभ / विरासत / गुप्त जानकारी मिलने के योग", "अचानक बदलाव या रुकावट का समय — जोखिम भरे फ़ैसले टालें"),
               "en": ("Sudden gain, inheritance or hidden information", "Sudden change or obstacles — postpone risky decisions")},
    "siblings": {"h": [3], "s": [11], "k": ["Mars", "Mercury"], "age": (10, 90),
                 "hi": ("भाई-बहनों से सहयोग, साहस और छोटी यात्राओं / नए संपर्कों का समय", "भाई-बहनों से मतभेद; जल्दबाज़ी से बचें"),
                 "en": ("Support from siblings, courage, short trips and new contacts", "Differences with siblings; avoid haste")},
}
TITLE = {"marriage": ("विवाह / रिश्ते", "Marriage / relationship"), "career": ("नौकरी / करियर", "Job / career"), "money": ("धन / आय", "Money / income"),
         "expense": ("ख़र्च", "Expenses"), "property": ("घर / वाहन / संपत्ति", "Home / vehicle / property"), "children": ("संतान", "Children"),
         "education": ("पढ़ाई", "Studies"), "travel": ("यात्रा / विदेश", "Travel / abroad"), "health": ("सेहत", "Health"), "dispute": ("विवाद / क़र्ज़", "Disputes / debt"),
         "father_luck": ("भाग्य / पिता", "Luck / father"), "sudden": ("अचानक बदलाव", "Sudden change"), "siblings": ("भाई-बहन / साहस", "Siblings / courage")}
ICON = {"marriage": "💍", "career": "💼", "money": "💰", "expense": "💸", "property": "🏠", "children": "👶", "education": "🎓", "travel": "✈️", "health": "🩺",
        "dispute": "⚖️", "father_luck": "🍀", "sudden": "⚡", "siblings": "🤝"}

# classical gochara from the natal Moon: favourable houses and one-line results
GOOD_FROM_MOON = {"Sun": {3, 6, 10, 11}, "Moon": {1, 3, 6, 7, 10, 11}, "Mars": {3, 6, 11}, "Mercury": {2, 4, 6, 8, 10, 11}, "Jupiter": {2, 5, 7, 9, 11},
                  "Venus": {1, 2, 3, 4, 5, 8, 9, 11, 12}, "Saturn": {3, 6, 11}, "Rahu": {3, 6, 11}, "Ketu": {3, 6, 11}}
MOON_DAY = {  # Moon's house from natal Moon → day text (hi, en, good-for hi, good-for en)
    1: ("मन प्रसन्न, आराम और अच्छे भोजन का दिन", "A pleasant, comfortable day", "परिवार, आराम", "family, rest"),
    2: ("ख़र्च और बातचीत में सावधानी का दिन", "Watch spending and words today", "हिसाब-किताब", "accounts"),
    3: ("सफलता और साहस का दिन — काम बनेंगे", "A day of success and courage", "नया काम, मुलाक़ात", "new work, meetings"),
    4: ("मन थोड़ा बेचैन; घर पर ध्यान दें", "Mind a little restless; focus on home", "घर के काम", "home tasks"),
    5: ("योजनाओं में अड़चन; जल्दबाज़ी न करें", "Plans may stall; don't rush", "पढ़ाई, सोच-विचार", "study, planning"),
    6: ("प्रतियोगिता में जीत, सेहत अच्छी", "Win over rivals, good health", "प्रतियोगिता, इलाज, क़र्ज़ चुकाना", "competition, treatment, repaying debt"),
    7: ("मेल-मिलाप, साझेदारी और यात्रा का अच्छा दिन", "Good for partners, meetings, travel", "साझेदारी, यात्रा", "partnerships, travel"),
    8: ("सावधानी का दिन — बड़े फ़ैसले टालें", "A careful day — postpone big decisions", "आराम, ध्यान", "rest, meditation"),
    9: ("काम में रुकावट; धर्म-कर्म में मन लगाएँ", "Minor obstacles; good for worship", "पूजा, दान", "worship, charity"),
    10: ("कामकाज में सफलता और सम्मान", "Success and respect at work", "काम की शुरुआत, मीटिंग", "starting work, meetings"),
    11: ("लाभ और ख़ुशी का दिन", "A day of gains and joy", "पैसा, सौदे, मित्र", "money, deals, friends"),
    12: ("ख़र्च और थकान; आराम ज़रूरी", "Expenses and fatigue; rest", "दान, आराम", "charity, rest"),
}
TRANSIT_TXT = {  # planet → house from Moon → (hi, en)
    "Sun": {1: ("थकान / चिड़चिड़ापन", "fatigue, irritability"), 2: ("ख़र्च, आँखों का ध्यान", "expenses, care of eyes"), 3: ("सफलता, नए अवसर", "success, new chances"),
            4: ("घर में अशांति", "unease at home"), 5: ("मानसिक चिंता", "worry"), 6: ("शत्रुओं पर जीत", "win over opponents"), 7: ("यात्रा, थकान", "travel, fatigue"),
            8: ("सेहत पर ध्यान", "mind your health"), 9: ("काम में रुकावट", "obstacles"), 10: ("काम में सफलता, सम्मान", "success and honour at work"),
            11: ("लाभ और प्रतिष्ठा", "gains and status"), 12: ("ख़र्च बढ़ेंगे", "rising expenses")},
    "Mars": {1: ("ग़ुस्सा / जल्दबाज़ी", "anger, haste"), 2: ("ख़र्च, कहासुनी", "expenses, arguments"), 3: ("साहस, लाभ", "courage, gains"), 4: ("घर में खटपट", "friction at home"),
             5: ("संतान की चिंता", "worry about children"), 6: ("विरोधियों पर जीत", "win over rivals"), 7: ("जीवनसाथी से खटपट", "friction with spouse"),
             8: ("चोट / वाहन में सावधानी", "care with injuries and driving"), 9: ("काम में अड़चन", "hurdles"), 10: ("काम का दबाव", "work pressure"), 11: ("लाभ", "gains"), 12: ("ख़र्च", "expenses")},
    "Mercury": {1: ("बातचीत से नुकसान", "loss through careless talk"), 2: ("धन लाभ", "money gains"), 3: ("विरोधियों से परेशानी", "trouble from rivals"), 4: ("आय बढ़ेगी", "income rises"),
                5: ("परिवार में मतभेद", "family differences"), 6: ("सफलता", "success"), 7: ("विवाद", "disputes"), 8: ("लाभ, सफलता", "gains, success"),
                9: ("रुकावट", "obstacles"), 10: ("काम में सुख-सफलता", "success at work"), 11: ("लाभ", "gains"), 12: ("नुकसान", "losses")},
    "Venus": {1: ("सुख-सुविधा", "comforts"), 2: ("धन लाभ", "money"), 3: ("समृद्धि", "prosperity"), 4: ("मित्र और सुख", "friends, comforts"), 5: ("संतान सुख, ख़ुशी", "joy, children"),
              6: ("परेशानी", "troubles"), 7: ("रिश्तों में खटास", "strain in relationships"), 8: ("लाभ", "gains"), 9: ("धर्म, सुख", "dharma, comforts"),
              10: ("विवाद", "disputes"), 11: ("लाभ", "gains"), 12: ("धन और सुख", "money, comforts")},
}


def _house(sign: int, ref: int) -> int:
    return (sign - ref) % 12 + 1


def _lord_houses(planet: str, lagna: int) -> list[int]:
    return [h for h in range(1, 13) if SIGN_LORDS[(lagna + h - 1) % 12] == planet]


def connection(planet: str, houses: list[int], chart: dict) -> list[str]:
    """How a planet connects to these houses: 'owns', 'in', 'aspects' (by house from lagna)."""
    lagna = chart["lagna"]["sign"]; p = next(x for x in chart["planets"] if x["name"] == planet)
    out = []
    if set(_lord_houses(planet, lagna)) & set(houses):
        out.append("owns")
    if p["house"] in houses:
        out.append("in")
    if set(p.get("aspects_houses") or []) & set(houses):
        out.append("aspects")
    return out


def nature(planet: str, chart: dict) -> int:
    """+1 functional benefic & strong, -1 dusthana lord / debilitated / in 6-8-12, 0 otherwise."""
    lagna = chart["lagna"]["sign"]; p = next(x for x in chart["planets"] if x["name"] == planet)
    owns = set(_lord_houses(planet, lagna))
    good = bool(owns & {1, 5, 9}) or (bool(owns & {4, 7, 10}) and planet in ("Saturn", "Mars", "Sun"))
    bad = bool(owns & {6, 8, 12}) and not (owns & {1, 5, 9})
    s = (1 if good else 0) - (1 if bad else 0)
    if p.get("dignity") in ("exalted", "own"):
        s += 1
    if p.get("dignity") == "debilitated" or p["house"] in (6, 8, 12):
        s -= 1
    return max(-1, min(1, s))


def _transit_touch(planet: str, sign: int, house_targets: list[int], ref: int) -> bool:
    h = _house(sign, ref)
    if h in house_targets:
        return True
    return any(((h + a - 2) % 12) + 1 in house_targets for a in ASPECTS.get(planet, ()))


def score_event(key: str, chart: dict, lords: list[str], pos: dict, age: float) -> dict | None:
    E = EVENTS[key]
    lo, hi_age = E["age"]
    if not lo <= age <= hi_age:
        return None
    lagna = chart["lagna"]["sign"]; moon = next(x for x in chart["planets"] if x["name"] == "Moon")["sign"]
    houses = E["h"]; why_hi, why_en, sc, flavour = [], [], 0.0, 0
    weights = [3, 2, 1]
    primary = False
    for i, L in enumerate(lords[:3]):
        c1 = connection(L, houses, chart); c2 = connection(L, E["s"], chart)
        k = L in E["k"]
        if not (c1 or c2 or k):
            continue
        w = weights[i] * (1.0 if c1 else 0.4 if c2 else 0.3)
        sc += w
        if c1 and i < 2:
            primary = True
        flavour += nature(L, chart) * (2 if c1 else 1)
        lvl = ["महादशा", "अंतर्दशा", "प्रत्यंतर"][i]; lvl_en = ["Mahadasha", "Antardasha", "Pratyantar"][i]
        how_hi = {"owns": "स्वामी", "in": "उसमें स्थित", "aspects": "उस पर दृष्टि"}
        parts = [f"{houses[0]}वें भाव का {how_hi[x]}" for x in c1] or (["इस विषय का कारक ग्रह"] if k else [f"सहायक भाव ({', '.join(map(str, E['s']))}) से जुड़ा"])
        why_hi.append(f"{PLANETS_HI[L]} की {lvl} — {', '.join(parts)}")
        why_en.append(f"{lvl_en} of {L} — " + (", ".join(f"{x} house {houses[0]}" for x in c1) or ("karaka" if k else "linked to supporting houses")))
    if not primary:
        return None
    jt = _transit_touch("Jupiter", pos["Jupiter"]["sign"], houses, lagna) or _transit_touch("Jupiter", pos["Jupiter"]["sign"], houses, moon)
    st = _transit_touch("Saturn", pos["Saturn"]["sign"], houses, lagna) or _transit_touch("Saturn", pos["Saturn"]["sign"], houses, moon)
    if jt:
        sc += 1.5; why_hi.append("गुरु का गोचर इस भाव को छू रहा है"); why_en.append("Jupiter's transit touches this house")
    if st:
        sc += 1.0; why_hi.append("शनि का गोचर इस भाव को छू रहा है"); why_en.append("Saturn's transit touches this house")
    if jt and st:
        sc += 1.0; why_hi.append("गुरु-शनि का दोहरा गोचर (घटना का प्रबल समय)"); why_en.append("Jupiter-Saturn double transit (strong timing)")
    if sc < 4.5:
        return None
    neg = E.get("neg", False)
    good = flavour > 0 if not neg else (flavour > 0 and jt)
    if not neg and flavour == 0:
        good = jt
    level = "strong" if (sc >= 7 and jt) else "likely"
    return {"key": key, "icon": ICON[key], "title_hi": TITLE[key][0], "title_en": TITLE[key][1], "good": bool(good),
            "text_hi": E["hi"][0 if good else 1], "text_en": E["en"][0 if good else 1], "level": level,
            "level_hi": "प्रबल संभावना" if level == "strong" else "संभावना", "level_en": "strong" if level == "strong" else "likely",
            "score": round(sc, 1), "why_hi": why_hi, "why_en": why_en}


def _age(chart: dict, when: datetime) -> float:
    b = datetime.fromisoformat(chart["birth_utc"].replace("Z", "+00:00"))
    return (when - b).days / 365.25


def _events_at(chart: dict, when: datetime, levels: int = 3) -> tuple[list[dict], list[dict]]:
    run = [r for r in current_periods(chart["dasha"], when) if r["level"] <= levels]
    lords = [r["lord"] for r in run]
    pos = positions_at(when, _B)
    age = _age(chart, when)
    evs = [e for e in (score_event(k, chart, lords, pos, age) for k in EVENTS) if e]
    evs.sort(key=lambda e: -e["score"])
    return evs, run


# ------------------------------------------------------------------ views
def day_view(chart: dict, d: date, tz: str) -> dict:
    moon = next(x for x in chart["planets"] if x["name"] == "Moon")
    pos = positions_at(datetime(d.year, d.month, d.day, 12, tzinfo=ZoneInfo(tz)).astimezone(timezone.utc), _B)
    h = _house(pos["Moon"]["sign"], moon["sign"])
    tnak = int(pos["Moon"]["longitude"] // (360 / 27))
    t = ((tnak - NAK_INDEX[moon["nakshatra"]]) % 27) % 9 + 1
    tara_good = t in (2, 4, 6, 8, 9)
    good = h in GOOD_FROM_MOON["Moon"]
    score = (2 if good else 0) + (1 if tara_good else 0)
    txt = MOON_DAY[h]
    return {"date": d.isoformat(), "moon_house": h, "tara": t, "tara_good": tara_good, "score": score,
            "grade": "good" if score >= 2 else "mixed" if score == 1 else "care",
            "text_hi": txt[0] + ("" if tara_good else " (तारा प्रतिकूल — सावधानी)"), "text_en": txt[1] + ("" if tara_good else " (tara unfavourable — take care)"),
            "for_hi": txt[2], "for_en": txt[3]}


def month_view(chart: dict, d: date, tz: str) -> dict:
    moon = next(x for x in chart["planets"] if x["name"] == "Moon")["sign"]
    mid = datetime(d.year, d.month, 15, 12, tzinfo=ZoneInfo(tz)).astimezone(timezone.utc)
    pos = positions_at(mid, _B)
    items = []
    for pl in ("Sun", "Mars", "Mercury", "Venus"):
        h = _house(pos[pl]["sign"], moon); g = h in GOOD_FROM_MOON[pl]
        items.append({"planet": pl, "planet_hi": PLANETS_HI[pl], "house": h, "good": g, "text_hi": TRANSIT_TXT[pl][h][0], "text_en": TRANSIT_TXT[pl][h][1]})
    evs, run = _events_at(chart, mid, 3)
    ss = sade_sati(moon, pos["Saturn"]["sign"])
    good_n = sum(i["good"] for i in items)
    return {"year": d.year, "month": d.month, "transits": items, "events": evs[:5],
            "dasha": [{"level": r["level"], "lord": r["lord"], "lord_hi": PLANETS_HI[r["lord"]], "end": r["end"][:10]} for r in run],
            "tone": "good" if good_n >= 3 else "mixed" if good_n == 2 else "care", "sade_sati": ss}


def year_view(chart: dict, start: date, tz: str, months: int = 12) -> list[dict]:
    out = []
    for i in range(months):
        y, m = start.year + (start.month - 1 + i) // 12, (start.month - 1 + i) % 12 + 1
        mid = datetime(y, m, 15, 12, tzinfo=ZoneInfo(tz)).astimezone(timezone.utc)
        evs, run = _events_at(chart, mid, 3)
        out.append({"year": y, "month": m, "events": evs[:4], "dasha": " › ".join(PLANETS_HI[r["lord"]] for r in run)})
    return out


def year_groups(months: list[dict]) -> list[dict]:
    """Merge consecutive months that carry the same events (same keys and flavour) into one span."""
    groups = []
    for m in months:
        sig = tuple((e["key"], e["good"]) for e in m["events"])
        if groups and groups[-1]["_sig"] == sig:
            g = groups[-1]; g["to"] = (m["year"], m["month"])
            for e in m["events"]:                      # keep the strongest reading of each event
                old = next(x for x in g["events"] if x["key"] == e["key"])
                if e["score"] > old["score"]:
                    g["events"][g["events"].index(old)] = e
        else:
            groups.append({"_sig": sig, "from": (m["year"], m["month"]), "to": (m["year"], m["month"]), "events": list(m["events"]), "dasha": m["dasha"]})
    for g in groups:
        g.pop("_sig")
    return groups


def life_view(chart: dict, start: datetime, years: int = 20) -> list[dict]:
    """Antardasha-by-antardasha from now: the strongest events of each period (Jupiter/Saturn at the period's midpoint)."""
    end = start + timedelta(days=365.25 * years)
    out = []
    for md in chart["dasha"]["mahadashas"]:
        for ad in md.get("children") or []:
            a = datetime.fromisoformat(ad["start"].replace("Z", "+00:00")); b = datetime.fromisoformat(ad["end"].replace("Z", "+00:00"))
            if b < start or a > end:
                continue
            mid = max(a, start) + (min(b, end) - max(a, start)) / 2
            pos = positions_at(mid, _B)
            age = _age(chart, mid)
            evs = [e for e in (score_event(k, chart, [md["lord"], ad["lord"]], pos, age) for k in EVENTS) if e]
            evs.sort(key=lambda e: -e["score"])
            out.append({"start": ad["start"][:10], "end": ad["end"][:10], "md": md["lord"], "ad": ad["lord"], "md_hi": PLANETS_HI[md["lord"]], "ad_hi": PLANETS_HI[ad["lord"]],
                        "age_from": round(_age(chart, max(a, start)), 1), "age_to": round(_age(chart, min(b, end)), 1), "events": evs[:4]})
    return out


def predict(chart: dict, today: date, tz: str) -> dict:
    now = datetime(today.year, today.month, today.day, 12, tzinfo=ZoneInfo(tz)).astimezone(timezone.utc)
    week = [day_view(chart, today + timedelta(days=i), tz) for i in range(7)]
    best = max(week, key=lambda x: x["score"]); worst = min(week, key=lambda x: x["score"])
    return {"today": week[0], "week": week, "week_best": best["date"], "week_care": worst["date"],
            "month": month_view(chart, today, tz), "year": year_groups(year_view(chart, today, tz)), "life": life_view(chart, now),
            "method_hi": "घटनाएँ दशा (महादशा-अंतर्दशा-प्रत्यंतर के स्वामी जिस भाव से जुड़े हों) और गुरु-शनि के गोचर से तय की गई हैं; दिन/सप्ताह चंद्र-गोचर और ताराबल से।",
            "method_en": "Events are timed by the dasha (lords connected to a house) with Jupiter/Saturn transits; days and weeks by the Moon's transit and tara-bala.",
            "note_hi": "ये परंपरागत नियमों से निकली संभावनाएँ हैं, पक्की भविष्यवाणी नहीं (DRAFT)। सेहत, धन या क़ानूनी फ़ैसलों के लिए संबंधित विशेषज्ञ से सलाह लें।",
            "note_en": "These are likelihoods from traditional rules, not certainties (DRAFT). Consult the right professional for health, money or legal decisions."}
