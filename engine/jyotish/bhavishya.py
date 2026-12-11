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
    yogini_confirm(chart, when, evs)
    evs.sort(key=lambda e: -e["score"])
    return evs, run


def yogini_lords(chart: dict, when: datetime) -> list[dict]:
    """Running Yogini mahadasha and antardasha (name + lord) at a moment."""
    y = chart.get("yogini_dasha") or {}
    d = when.date().isoformat() if isinstance(when, datetime) else str(when)
    for md in y.get("periods") or []:
        if md["start"] <= d < md["end"]:
            out = [md]
            ad = next((a for a in md.get("antardashas") or [] if a["start"] <= d < a["end"]), None)
            if ad and ad["lord"] != md["lord"]:
                out.append(ad)
            return out
    return []


def yogini_confirm(chart: dict, when: datetime, evs: list[dict]) -> None:
    """Second opinion from Yogini dasha: when its running lords are also connected to the event's houses, the event is
    'confirmed by both dashas' (+1 to the score)."""
    ys = yogini_lords(chart, when)
    if not ys:
        return
    for e in evs:
        hit = [y for y in ys if y["lord"] in PLANETS_HI and {"owns", "in"} & set(connection(y["lord"], EVENTS[e["key"]]["h"], chart))]
        if hit:
            y = hit[0]
            e["yogini"] = True; e["score"] = round(e["score"] + 1, 1)
            e["why_hi"] = e["why_hi"] + [f"योगिनी दशा ({y['name_hi']} — {PLANETS_HI[y['lord']]}) भी इसी भाव से जुड़ी: दोनों दशाओं से पुष्टि"]
            e["why_en"] = e["why_en"] + [f"Yogini dasha ({y['name']} — {y['lord']}) is linked to the same house: confirmed by both dashas"]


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
            yogini_confirm(chart, mid, evs)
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


# ================================================================== organised view: promise, areas, health, profession, summary
MUHURTA_FOR = {"marriage": "marriage", "home": "property", "career": "business", "money": "business", "education": "education", "travel": "travel", "children": "namakaran"}
AREAS = {  # area → (houses for the birth promise, event keys for timing, remedy problem key)
    "career": ([10, 6], ["career"], "career"), "money": ([2, 11], ["money", "expense"], "business"), "marriage": ([7], ["marriage"], "marriage_delay"),
    "health": ([1, 6, 8], ["health"], "health"), "home": ([4], ["property"], "property"), "children": ([5], ["children"], "children"),
    "education": ([4, 5, 9], ["education"], "education"), "travel": ([9, 12], ["travel"], "foreign"), "legal": ([6], ["dispute"], "legal"),
    "luck": ([9], ["father_luck", "sudden"], None), "family": ([2, 3, 4], ["siblings"], "married_life"),
}
AREA_T = {"career": ("नौकरी / करियर", "Career", "💼"), "money": ("धन / आय", "Money", "💰"), "marriage": ("विवाह / रिश्ते", "Marriage", "💍"),
          "health": ("स्वास्थ्य", "Health", "🩺"), "home": ("घर / वाहन / संपत्ति", "Home & property", "🏠"), "children": ("संतान", "Children", "👶"),
          "education": ("पढ़ाई", "Education", "🎓"), "travel": ("यात्रा / विदेश", "Travel / abroad", "✈️"), "legal": ("विवाद / क़र्ज़", "Disputes / debt", "⚖️"),
          "luck": ("भाग्य", "Fortune", "🍀"), "family": ("परिवार / भाई-बहन", "Family", "👪")}
BENEFICS = {"Jupiter", "Venus", "Mercury", "Moon"}
MALEFICS = {"Saturn", "Mars", "Rahu", "Ketu", "Sun"}
KALAPURUSHA = ["सिर, मस्तिष्क", "चेहरा, गला, आँखें", "कंधे, बाँहें, फेफड़े", "छाती, पेट", "हृदय, पीठ का ऊपरी भाग", "पाचन, आँतें",
               "गुर्दे, कमर", "प्रजनन व उत्सर्जन तंत्र", "कूल्हे, जाँघें, यकृत", "घुटने, जोड़, हड्डियाँ", "पिंडलियाँ, रक्त-संचार", "पैर, नींद"]
KALAPURUSHA_EN = ["head, brain", "face, throat, eyes", "shoulders, arms, lungs", "chest, stomach", "heart, upper back", "digestion, intestines",
                  "kidneys, lower back", "reproductive & excretory system", "hips, thighs, liver", "knees, joints, bones", "calves, circulation", "feet, sleep"]
PLANET_BODY = {"Sun": ("हृदय, आँखें, हड्डियाँ, ऊर्जा", "heart, eyes, bones, vitality", "सुबह की धूप, आँखों और हृदय की नियमित जाँच", "morning sunlight, eye and heart check-ups"),
               "Moon": ("मन, नींद, शरीर में पानी", "mind, sleep, body fluids", "पूरी नींद, पर्याप्त पानी, ध्यान", "enough sleep, water, meditation"),
               "Mars": ("रक्त, रक्तचाप, चोट, सूजन", "blood, blood pressure, injuries, inflammation", "BP जाँच, गाड़ी/औज़ार में सावधानी, ग़ुस्सा कम", "BP checks, care with driving and tools, less anger"),
               "Mercury": ("नसें, त्वचा, साँस, बोलचाल", "nerves, skin, breathing, speech", "स्क्रीन से विराम, प्राणायाम, त्वचा की देखभाल", "screen breaks, pranayama, skin care"),
               "Jupiter": ("यकृत, चर्बी, शुगर", "liver, fat, blood sugar", "वज़न और शुगर की जाँच, तला-मीठा कम", "check weight and sugar, less fried and sweet food"),
               "Venus": ("गुर्दे, हार्मोन, प्रजनन", "kidneys, hormones, reproductive health", "पानी, गुर्दे/हार्मोन की जाँच, संतुलित जीवन", "water, kidney/hormone check-ups, balance"),
               "Saturn": ("जोड़, हड्डियाँ, दाँत, पुरानी तकलीफ़", "joints, bones, teeth, chronic issues", "नियमित व्यायाम, जोड़ों और दाँतों की देखभाल", "regular exercise, care of joints and teeth"),
               "Rahu": ("एलर्जी, अनजानी/उलझी तकलीफ़, नशा", "allergies, puzzling complaints, addictions", "नशे से दूरी, एलर्जी पर ध्यान, दूसरी राय", "avoid intoxicants, watch allergies, second opinions"),
               "Ketu": ("संक्रमण, अचानक तकलीफ़", "infections, sudden complaints", "साफ़-सफ़ाई, घाव/संक्रमण को हल्के में न लें", "hygiene, don't ignore wounds or infections")}
PROFESSIONS = {"Sun": ("सरकारी सेवा, प्रशासन, राजनीति, चिकित्सा", "government, administration, politics, medicine"),
               "Moon": ("जनसेवा, होटल/खान-पान, नर्सिंग, डेयरी, यात्रा", "public service, hospitality, nursing, dairy, travel"),
               "Mars": ("पुलिस/सेना, इंजीनियरिंग, ज़मीन-जायदाद, खेल, सर्जरी", "police/army, engineering, real estate, sports, surgery"),
               "Mercury": ("व्यापार, लेखा, IT, लेखन, शिक्षण, मीडिया", "trade, accounts, IT, writing, teaching, media"),
               "Jupiter": ("शिक्षा, क़ानून, बैंकिंग/वित्त, परामर्श, धर्म", "education, law, banking/finance, counselling, religion"),
               "Venus": ("कला, फ़ैशन, डिज़ाइन, सौंदर्य, मनोरंजन, वाहन", "arts, fashion, design, beauty, entertainment, vehicles"),
               "Saturn": ("उद्योग, खनन, निर्माण, मज़दूर-प्रबंधन, तेल/लोहा", "industry, mining, construction, labour management, oil/iron"),
               "Rahu": ("तकनीक, विदेश से जुड़ा काम, रिसर्च, आयात-निर्यात", "technology, foreign-linked work, research, import-export"),
               "Ketu": ("अनुसंधान, आध्यात्म, चिकित्सा की बारीक शाखाएँ, कोडिंग", "research, spirituality, specialised medicine, coding")}


def _p(chart, name):
    return next(x for x in chart["planets"] if x["name"] == name)


def promise(chart: dict) -> dict:
    """What the birth chart promises for each life area (before timing): SAV bindus of the house, its lord's dignity and placement,
    benefics/malefics in or aspecting the house. 'strong' / 'medium' / 'needs effort', with reasons."""
    lagna = chart["lagna"]["sign"]; sav = (chart.get("ashtakavarga") or {}).get("sav", {}).get("by_sign") or [28] * 12
    out = {}
    for area, (houses, _, _) in AREAS.items():
        sc, why_hi, why_en = 0.0, [], []
        for h in houses[:2]:
            sign = (lagna + h - 1) % 12; b = sav[sign]
            if b >= 30:
                sc += 1; why_hi.append(f"{h}वें भाव में {b} बिंदु (अच्छे)"); why_en.append(f"house {h} has {b} bindus (good)")
            elif b <= 24:
                sc -= 1; why_hi.append(f"{h}वें भाव में {b} बिंदु (कम)"); why_en.append(f"house {h} has only {b} bindus")
            lord = SIGN_LORDS[sign]; lp = _p(chart, lord)
            if lp.get("dignity") in ("exalted", "own"):
                sc += 1; why_hi.append(f"{h}वें भाव का स्वामी {PLANETS_HI[lord]} बलवान ({'उच्च' if lp['dignity'] == 'exalted' else 'स्वराशि'})"); why_en.append(f"lord {lord} strong ({lp['dignity']})")
            elif lp.get("dignity") == "debilitated":
                sc -= 1; why_hi.append(f"{h}वें भाव का स्वामी {PLANETS_HI[lord]} नीच"); why_en.append(f"lord {lord} debilitated")
            if lp["house"] in (6, 8, 12) and area not in ("legal", "travel"):
                sc -= 0.5; why_hi.append(f"{PLANETS_HI[lord]} {lp['house']}वें भाव में"); why_en.append(f"{lord} in house {lp['house']}")
            elif lp["house"] in (1, 4, 5, 7, 9, 10):
                sc += 0.5
            for x in chart["planets"]:
                touches = x["house"] == h or h in (x.get("aspects_houses") or [])
                if not touches:
                    continue
                if x["name"] in BENEFICS and h not in (6, 8, 12):
                    sc += 0.5; why_hi.append(f"{PLANETS_HI[x['name']]} का शुभ प्रभाव {h}वें भाव पर"); why_en.append(f"benefic {x['name']} on house {h}")
                elif x["name"] in MALEFICS and h not in (3, 6, 11) and x["house"] == h:
                    sc -= 0.5; why_hi.append(f"{PLANETS_HI[x['name']]} {h}वें भाव में"); why_en.append(f"{x['name']} in house {h}")
        if area in ("marriage", "career"):
            vsc, vhi, ven = varga_check(chart, "D9" if area == "marriage" else "D10", 7 if area == "marriage" else 10, "Venus" if area == "marriage" else "Sun")
            sc += vsc; why_hi = why_hi[:3] + vhi[:3]; why_en = why_en[:3] + ven[:3]
        band = "strong" if sc >= 2 else "medium" if sc >= 0 else "effort"
        out[area] = {"score": round(sc, 1), "band": band, "band_hi": {"strong": "मज़बूत", "medium": "सामान्य", "effort": "मेहनत से"}[band],
                     "band_en": {"strong": "strong", "medium": "moderate", "effort": "needs effort"}[band], "why_hi": why_hi[:6], "why_en": why_en[:6]}
    return out


EXALT = {"Sun": 0, "Moon": 1, "Mars": 9, "Mercury": 5, "Jupiter": 3, "Venus": 11, "Saturn": 6}
OWN = {"Sun": [4], "Moon": [3], "Mars": [0, 7], "Mercury": [2, 5], "Jupiter": [8, 11], "Venus": [1, 6], "Saturn": [9, 10]}


def _dig(planet: str, sign: int) -> str | None:
    if planet not in EXALT:
        return None
    if sign == EXALT[planet]:
        return "exalted"
    if sign == (EXALT[planet] + 6) % 12:
        return "debilitated"
    return "own" if sign in OWN[planet] else None


def varga_check(chart: dict, varga: str, house: int, karaka: str | None) -> tuple[float, list[str], list[str]]:
    """Confirm a promise in a divisional chart (D9 for marriage, D10 for career): the house's lord there, the
    lagna lord there, and the karaka's dignity."""
    v = (chart.get("vargas") or {}).get(varga)
    if not v:
        return 0.0, [], []
    vl, ps = v["lagna_sign"], v["planet_signs"]
    nm_hi = {"D9": "नवांश (D9)", "D10": "दशमांश (D10)"}[varga]
    sc, hi, en = 0.0, [], []
    for role_hi, role_en, h in ((f"{house}वें भाव का स्वामी", f"lord of house {house}", house), ("लग्नेश", "lagna lord", 1)):
        L = SIGN_LORDS[(vl + h - 1) % 12]; hs = (ps[L] - vl) % 12 + 1
        dg = _dig(L, ps[L])
        if hs in (1, 4, 5, 7, 9, 10):
            sc += 0.5; hi.append(f"{nm_hi} में {role_hi} {PLANETS_HI[L]} केंद्र/त्रिकोण ({hs}) में"); en.append(f"{varga}: {role_en} {L} in a kendra/trikona ({hs})")
        elif hs in (6, 8, 12):
            sc -= 0.5; hi.append(f"{nm_hi} में {role_hi} {PLANETS_HI[L]} {hs}वें भाव में"); en.append(f"{varga}: {role_en} {L} in house {hs}")
        if dg in ("exalted", "own"):
            sc += 0.5; hi.append(f"{nm_hi} में {PLANETS_HI[L]} {'उच्च' if dg == 'exalted' else 'स्वराशि'}"); en.append(f"{varga}: {L} {dg}")
        elif dg == "debilitated":
            sc -= 0.5; hi.append(f"{nm_hi} में {PLANETS_HI[L]} नीच"); en.append(f"{varga}: {L} debilitated")
    if karaka:
        dg = _dig(karaka, ps[karaka]); natal = next(x for x in chart["planets"] if x["name"] == karaka)["sign"]
        if dg in ("exalted", "own"):
            sc += 0.5; hi.append(f"{nm_hi} में कारक {PLANETS_HI[karaka]} बलवान"); en.append(f"{varga}: karaka {karaka} strong ({dg})")
        elif dg == "debilitated":
            sc -= 0.5; hi.append(f"{nm_hi} में कारक {PLANETS_HI[karaka]} नीच"); en.append(f"{varga}: karaka {karaka} debilitated")
        if ps[karaka] == natal:
            sc += 0.5; hi.append(f"{PLANETS_HI[karaka]} वर्गोत्तम (जन्म-कुंडली और {nm_hi} में एक ही राशि)"); en.append(f"{karaka} vargottama")
    return sc, hi, en


MUNTHA_GOOD = {9, 10, 11, 1, 2, 3, 5}


def varsha(vp: dict) -> dict:
    """The solar year (Tajika varshaphal) as a headline: muntha house, varshesha, and the strongest office-bearer."""
    m = vp["muntha"]; t = vp.get("tajika") or {}
    good = m["house"] in MUNTHA_GOOD
    vs = t.get("varshesha"); bala = ((t.get("panchavargiya") or {}).get(vs) or {}).get("grade") if vs else None
    MH = {1: ("स्वास्थ्य, आत्मविश्वास और नई शुरुआत", "health, confidence and new starts"), 2: ("धन और परिवार", "money and family"),
          3: ("साहस, भाई-बहन और छोटी यात्राएँ", "courage, siblings and short trips"), 4: ("घर, माता और सुख-सुविधा", "home, mother and comforts"),
          5: ("संतान, पढ़ाई और बुद्धि", "children, studies and judgement"), 6: ("रोग, ऋण और विवाद", "illness, debt and disputes"),
          7: ("जीवनसाथी और साझेदारी", "spouse and partnerships"), 8: ("अचानक बदलाव और रुकावटें", "sudden changes and obstacles"),
          9: ("भाग्य, धर्म और लंबी यात्रा", "luck, dharma and long travel"), 10: ("काम, पद और प्रतिष्ठा", "work, status and reputation"),
          11: ("आय और इच्छा-पूर्ति", "income and wishes fulfilled"), 12: ("ख़र्च, विदेश और एकांत", "expenses, abroad and retreat")}
    txt = MH[m["house"]]
    return {"year": vp["year"], "age": vp.get("age"), "from": str(vp["return_local"])[:10], "lagna_hi": vp["lagna"]["sign_name_hi"], "lagna_en": vp["lagna"]["sign_name"],
            "muntha_house": m["house"], "muntha_good": good, "varshesha": vs, "varshesha_hi": t.get("varshesha_hi"), "varshesha_bala": bala,
            "text_hi": f"मुंथा {m['house']}वें भाव में — इस वर्ष {txt[0]} के विषय आगे रहेंगे" + ("; वर्ष सामान्यतः अनुकूल।" if good else "; इन विषयों में धैर्य रखें।")
                       + (f" वर्षेश {t.get('varshesha_hi')}" + (" बलवान — वर्ष को सहारा।" if bala in ("strong", "very strong") else " सामान्य बल का।" if bala == "medium" else " कमज़ोर — मेहनत ज़्यादा।") if vs else ""),
            "text_en": f"Muntha in house {m['house']} — {txt[1]} come forward this year" + ("; broadly a supportive year." if good else "; be patient in these matters.")
                       + (f" Year lord {vs}" + (" is strong — the year is supported." if bala in ("strong", "very strong") else " has average strength." if bala == "medium" else " is weak — more effort needed.") if vs else "")}


def health(chart: dict, life: list[dict], year: list[dict]) -> dict:
    """Traditional health indications (not a diagnosis): vitality from the lagna, body areas from the 6th/8th signs and weak planets,
    care periods from the timing engine, and simple lifestyle habits."""
    lagna = chart["lagna"]["sign"]; sav = (chart.get("ashtakavarga") or {}).get("sav", {}).get("by_sign") or [28] * 12
    ll = _p(chart, SIGN_LORDS[lagna])
    v = (1 if sav[lagna] >= 30 else -1 if sav[lagna] <= 24 else 0) + (1 if ll.get("dignity") in ("exalted", "own") else -1 if ll.get("dignity") == "debilitated" else 0) \
        + (-1 if ll["house"] in (6, 8, 12) else 1 if ll["house"] in (1, 4, 5, 7, 9, 10) else 0)
    vit = "strong" if v >= 2 else "medium" if v >= 0 else "care"
    watch = []
    for h in (6, 8):
        s = (lagna + h - 1) % 12
        watch.append({"from_hi": f"{h}वाँ भाव ({SIGNS_HI[s]})", "from_en": f"house {h}", "area_hi": KALAPURUSHA[s], "area_en": KALAPURUSHA_EN[s]})
    weak = []
    for x in chart["planets"]:
        bad = []
        if x.get("dignity") == "debilitated":
            bad.append(("नीच", "debilitated"))
        if x["house"] in (6, 8, 12) and x["name"] not in ("Rahu", "Ketu"):
            bad.append((f"{x['house']}वें भाव में", f"in house {x['house']}"))
        with_m = [o["name"] for o in chart["planets"] if o["name"] != x["name"] and o["sign"] == x["sign"] and o["name"] in ("Saturn", "Rahu", "Ketu", "Mars")]
        if with_m and x["name"] not in ("Rahu", "Ketu"):
            bad.append(("साथ में " + ", ".join(PLANETS_HI[o] for o in with_m), "with " + ", ".join(with_m)))
        if bad:
            b = PLANET_BODY[x["name"]]
            weak.append({"planet": x["name"], "planet_hi": PLANETS_HI[x["name"]], "why_hi": "; ".join(a for a, _ in bad), "why_en": "; ".join(c for _, c in bad),
                         "area_hi": b[0], "area_en": b[1], "habit_hi": b[2], "habit_en": b[3]})
    weak.sort(key=lambda w: -len(w["why_hi"]))
    care_year = []                                     # consecutive health-care months merged into spans
    for g in year:
        if any(e["key"] == "health" and not e["good"] for e in g["events"]):
            if care_year and (care_year[-1]["to"][0] * 12 + care_year[-1]["to"][1] + 1) == g["from"][0] * 12 + g["from"][1]:
                care_year[-1]["to"] = g["to"]
            else:
                care_year.append({"from": g["from"], "to": g["to"]})
    def _pick(good):
        rows = [(e, p) for p in life for e in p["events"] if e["key"] == "health" and e["good"] == good]
        strong = [r for r in rows if r[0]["level"] == "strong"]
        rows = strong or sorted(rows, key=lambda r: -r[0]["score"])[:2]   # only the clearest periods, not every mild signal
        rows.sort(key=lambda r: r[1]["start"])
        out = []
        for _, p in rows:                                # back-to-back antardashas become one span
            if out and out[-1]["end"] == p["start"]:
                out[-1].update(end=p["end"], age_to=p["age_to"], ad_hi=out[-1]["ad_hi"] + ", " + p["ad_hi"], ad=out[-1]["ad"] + ", " + p["ad"])
            else:
                out.append({"start": p["start"], "end": p["end"], "md_hi": p["md_hi"], "ad_hi": p["ad_hi"], "md": p["md"], "ad": p["ad"], "age_from": p["age_from"], "age_to": p["age_to"]})
        return out
    care_life, good_life = _pick(False), _pick(True)
    return {"vitality": vit, "vitality_hi": {"strong": "अच्छी जीवनी-शक्ति", "medium": "सामान्य जीवनी-शक्ति", "care": "सेहत पर नियमित ध्यान ज़रूरी"}[vit],
            "vitality_en": {"strong": "good vitality", "medium": "average vitality", "care": "needs regular care"}[vit],
            "lagna_lord_hi": f"लग्नेश {PLANETS_HI[ll['name']]} {ll['house']}वें भाव में" + (f" ({'उच्च' if ll.get('dignity') == 'exalted' else 'स्वराशि' if ll.get('dignity') == 'own' else 'नीच'})" if ll.get("dignity") else ""),
            "lagna_lord_en": f"lagna lord {ll['name']} in house {ll['house']}" + (f" ({ll['dignity']})" if ll.get("dignity") else ""),
            "watch": watch, "planets": weak[:5], "care_months": care_year, "care_periods": care_life, "good_periods": good_life,
            "habits_hi": ["रोज़ 30 मिनट टहलना/योग", "साल में एक बार पूरी स्वास्थ्य जाँच", "समय पर भोजन और 7-8 घंटे की नींद"],
            "habits_en": ["30 minutes of walking or yoga daily", "a full health check-up once a year", "regular meals and 7-8 hours of sleep"],
            "note_hi": "यह परंपरागत ज्योतिषीय संकेत है, चिकित्सा-निदान नहीं। कोई भी तकलीफ़ हो तो डॉक्टर से मिलें; दवा और इलाज डॉक्टर की सलाह से ही।",
            "note_en": "Traditional astrological indications, not a medical diagnosis. See a doctor for any complaint; medicines and treatment only on medical advice."}


def profession(chart: dict) -> dict:
    lagna = chart["lagna"]["sign"]; tenth = (lagna + 9) % 12
    lord = SIGN_LORDS[tenth]
    pl = [lord] + [x["name"] for x in chart["planets"] if x["house"] == 10 and x["name"] != lord]
    seen = []
    for x in pl:
        if x not in seen:
            seen.append(x)
    return {"tenth_sign_hi": SIGNS_HI[tenth], "lord": lord, "lord_hi": PLANETS_HI[lord],
            "fields": [{"planet": x, "planet_hi": PLANETS_HI[x], "hi": PROFESSIONS[x][0], "en": PROFESSIONS[x][1]} for x in seen[:3]],
            "note_hi": "10वें भाव के स्वामी और उसमें बैठे ग्रहों से काम के क्षेत्र का संकेत; अंतिम चुनाव रुचि और योग्यता से करें।",
            "note_en": "Fields indicated by the 10th lord and planets in the 10th; choose by interest and ability."}


def by_area(year_raw: list[dict], life: list[dict], prom: dict) -> dict:
    out = {}
    for area, (_, keys, upay_key) in AREAS.items():
        months_good, months_care = [], []
        for m in year_raw:
            for e in m["events"]:
                if e["key"] in keys:
                    (months_good if e["good"] else months_care).append({"year": m["year"], "month": m["month"], "level": e["level"], "text_hi": e["text_hi"], "text_en": e["text_en"]})
        periods = [{"start": p["start"], "end": p["end"], "age_from": p["age_from"], "age_to": p["age_to"], "md_hi": p["md_hi"], "ad_hi": p["ad_hi"], "md": p["md"], "ad": p["ad"],
                    "good": e["good"], "level": e["level"], "text_hi": e["text_hi"], "text_en": e["text_en"]}
                   for p in life for e in p["events"] if e["key"] in keys]
        now = next((e for e in (year_raw[0]["events"] if year_raw else []) if e["key"] in keys), None)
        out[area] = {"title_hi": AREA_T[area][0], "title_en": AREA_T[area][1], "icon": AREA_T[area][2], "promise": prom[area], "now": now,
                     "good_months": months_good, "care_months": months_care, "periods": periods, "upay": upay_key, "muhurta": MUHURTA_FOR.get(area)}
    return out


def summary(areas: dict) -> list[dict]:
    """Headline items for the next 12 months: the first strong good window per area, then caution windows."""
    items = []
    for a, d in areas.items():
        g = [m for m in d["good_months"] if m["level"] == "strong"] or d["good_months"]
        if g:
            items.append({"area": a, "icon": d["icon"], "title_hi": d["title_hi"], "title_en": d["title_en"], "good": True, "year": g[0]["year"], "month": g[0]["month"],
                          "text_hi": g[0]["text_hi"], "text_en": g[0]["text_en"], "strong": g[0]["level"] == "strong"})
    for a, d in areas.items():
        c = [m for m in d["care_months"] if m["level"] == "strong"]
        if c:
            items.append({"area": a, "icon": d["icon"], "title_hi": d["title_hi"], "title_en": d["title_en"], "good": False, "year": c[0]["year"], "month": c[0]["month"],
                          "text_hi": c[0]["text_hi"], "text_en": c[0]["text_en"], "strong": True})
    items.sort(key=lambda x: (not x["good"], not x["strong"], x["year"], x["month"]))
    return items[:8]


def brief(chart: dict, today: date, tz: str) -> dict:
    """Light version for comparing family members: today, this month's top events, 12-month summary per area."""
    year_raw = year_view(chart, today, tz)
    prom = promise(chart)
    areas = by_area(year_raw, [], prom)
    return {"today": day_view(chart, today, tz), "month": year_raw[0]["events"][:3], "summary": summary(areas)[:5],
            "areas": {k: {"band": v["promise"]["band"], "good": [(m["year"], m["month"]) for m in v["good_months"]][:4], "care": [(m["year"], m["month"]) for m in v["care_months"]][:4]} for k, v in areas.items()}}


def predict_full(chart: dict, today: date, tz: str, vp: dict | None = None, here: tuple | None = None) -> dict:
    base = predict(chart, today, tz)
    if vp:
        try:
            base["varsha"] = varsha(vp)
        except (KeyError, TypeError):
            pass
    year_raw = year_view(chart, today, tz)
    prom = promise(chart)
    areas = by_area(year_raw, base["life"], prom)
    base.update({"promise": prom, "areas": areas, "summary": summary(areas), "health": health(chart, base["life"], base["year"]), "profession": profession(chart)})
    if here:
        from . import jeevan
        base["guide"] = jeevan.guide(chart, today, here[2] or tz, here[0], here[1], base, year_raw)
    return base


# ================================================================== "did it come true?" feedback (to calibrate the rules)
_FB_SQL = """CREATE TABLE IF NOT EXISTS bhavishya_feedback(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, event TEXT NOT NULL,
good INTEGER NOT NULL, level TEXT NOT NULL, ym TEXT NOT NULL, correct INTEGER NOT NULL, yogini INTEGER NOT NULL DEFAULT 0)"""


def feedback_add(store, key: str, good: bool, level: str, ym: str, correct: bool, yogini: bool = False) -> dict:
    db = store._db
    db.execute(_FB_SQL)
    db.execute("INSERT INTO bhavishya_feedback(at, event, good, level, ym, correct, yogini) VALUES(?,?,?,?,?,?,?)",
               (datetime.now(timezone.utc).isoformat(timespec="seconds"), key, int(good), level if level in ("strong", "likely") else "likely", ym, int(correct), int(yogini)))
    db.commit()
    return {"ok": True}


def feedback_stats(store) -> dict:
    db = store._db
    db.execute(_FB_SQL)
    rows = db.execute("SELECT event, level, yogini, COUNT(*), SUM(correct) FROM bhavishya_feedback GROUP BY event, level, yogini ORDER BY event").fetchall()
    out = [{"event": e, "title_hi": TITLE[e][0] if e in TITLE else e, "level": lv, "yogini": bool(y), "votes": n, "correct": c or 0, "pct": round(100 * (c or 0) / n) if n else 0}
           for e, lv, y, n, c in rows]
    tot = sum(r["votes"] for r in out); ok = sum(r["correct"] for r in out)
    return {"rows": out, "votes": tot, "pct": round(100 * ok / tot) if tot else 0}
