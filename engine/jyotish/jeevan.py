"""जीवन मार्गदर्शक — the prediction explained the way an astrologer talks to a client, in plain language and fully from
the person's own chart:

* reading(chart)            — for every life area: which house is looked at, where its lord sits and what that means,
                              who sits in / aspects the house, the bindus, a straight verdict, what to do, what to avoid.
* troubles(chart, life, …)  — when difficulties may come in the next 20 years, of what kind, why, and how to handle them
                              (dasha care periods, Sade Sati / Ashtama / Kantaka Shani, Rahu-Ketu over the Moon).
* day_guide(…)              — today, activity by activity (travel, business, boss/interview, money, purchase, property,
                              health, study, relationship, court): good / ok / avoid, why, and the best clock time;
                              travel gets direction (disha shool), chandrashtama and start times.
* week_guide(…)             — the best day this week for each activity.
* advice_for(events)        — what to do / avoid for any set of events (used for month and year).
* goals(chart, areas)       — business growth, promotion, new job: what the chart supports, which way, when, what blocks.

No lifespan or death predictions, and health is framed as care, not diagnosis."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from . import bhavishya as B
from .constants import PLANETS_HI, SIGNS, SIGNS_HI

_NOM = ["पहला", "दूसरा", "तीसरा", "चौथा", "पाँचवाँ", "छठा", "सातवाँ", "आठवाँ", "नौवाँ", "दसवाँ", "ग्यारहवाँ", "बारहवाँ"]
_OBL = ["पहले", "दूसरे", "तीसरे", "चौथे", "पाँचवें", "छठे", "सातवें", "आठवें", "नौवें", "दसवें", "ग्यारहवें", "बारहवें"]
NOM = lambda n: _NOM[n - 1]
ORD_HI = lambda n: _OBL[n - 1]
HOUSE = {  # what each house rules (hi, en)
    1: ("आप स्वयं — शरीर, स्वभाव और आत्मविश्वास", "yourself — body, nature and confidence"),
    2: ("धन, बचत, वाणी और परिवार", "money, savings, speech and family"),
    3: ("मेहनत, साहस, भाई-बहन और छोटी यात्राएँ", "effort, courage, siblings and short trips"),
    4: ("घर, माता, वाहन और मन का सुख", "home, mother, vehicles and peace of mind"),
    5: ("बुद्धि, पढ़ाई, संतान और प्रेम", "intellect, studies, children and romance"),
    6: ("नौकरी-सेवा, प्रतिस्पर्धा, रोग और क़र्ज़", "service jobs, competition, illness and debt"),
    7: ("जीवनसाथी, साझेदारी और व्यापार", "spouse, partnerships and business"),
    8: ("अचानक बदलाव, गुप्त बातें, ससुराल और रुकावटें", "sudden changes, hidden matters, in-laws and obstacles"),
    9: ("भाग्य, पिता, गुरु और धर्म", "fortune, father, teachers and dharma"),
    10: ("काम-धंधा, पद और प्रतिष्ठा", "work, position and reputation"),
    11: ("आय, लाभ, मित्र और इच्छा-पूर्ति", "income, gains, friends and wishes"),
    12: ("ख़र्च, विदेश, नींद और एकांत", "expenses, foreign lands, sleep and solitude"),
}
LORD_IN = {  # the matters of a house, when its lord sits in house N, play out … (hi, en, tone)
    1: ("आपके अपने प्रयास और व्यक्तित्व से जुड़कर फल देते हैं — आप ख़ुद इनके केंद्र में रहते हैं", "through your own effort and personality — you are at the centre of them", "good"),
    2: ("धन और परिवार के रास्ते से फल देते हैं — कमाई और कुटुंब इनसे जुड़ते हैं", "through money and family — earnings and kin get linked to them", "good"),
    3: ("मेहनत, हिम्मत और अपने बलबूते से मिलते हैं — फल थोड़ी देर से, पर अपने दम पर", "through hard work and courage — a little late, but on your own strength", "mixed"),
    4: ("घर, माता और सुख-सुविधा से जुड़कर स्थिर फल देते हैं", "steadily, linked to home, mother and comforts", "good"),
    5: ("बुद्धि, संतान और पुण्य से जुड़कर शुभ फल देते हैं", "auspiciously, through intellect, children and merit", "good"),
    6: ("संघर्ष, प्रतिस्पर्धा और सेवा के रास्ते से मिलते हैं — मेहनत और धैर्य ज़्यादा लगता है", "through struggle, competition and service — they need more effort and patience", "effort"),
    7: ("साझेदारी, जीवनसाथी और लोगों से मेल-जोल से फल देते हैं", "through partners, spouse and dealing with people", "good"),
    8: ("उतार-चढ़ाव, अचानक बदलाव और रुकावटों के बीच से गुज़रते हैं — धैर्य और सावधानी ज़रूरी", "through ups and downs, sudden changes and obstacles — patience and care needed", "effort"),
    9: ("भाग्य, पिता और गुरु के आशीर्वाद से बहुत शुभ फल देते हैं", "very auspiciously, through luck, father and mentors", "good"),
    10: ("काम-धंधे, पद और प्रतिष्ठा से जुड़कर शुभ फल देते हैं", "auspiciously, linked to work, status and reputation", "good"),
    11: ("आय, लाभ और मित्रों से जुड़कर इच्छा पूरी करते हैं", "through income, gains and friends — wishes get fulfilled", "good"),
    12: ("ख़र्च, दूर स्थान या विदेश से जुड़ते हैं — फल मिलता है पर ख़र्च और दूरी के साथ", "through expense, distance or abroad — results come with cost or distance", "effort"),
}
DIG_TXT = {
    "exalted": ("{p} उच्च राशि में है, इसलिए यह फल पूरी ताक़त से मिलता है।", "{p} is exalted, so this result comes with full strength."),
    "own": ("{p} अपनी ही राशि में है — स्थिर और भरोसेमंद फल।", "{p} is in its own sign — steady, dependable results."),
    "debilitated": ("{p} नीच राशि में है, इसलिए रुकावटें आती हैं और मेहनत ज़्यादा लगती है — सही उपाय और धैर्य से सुधार होता है।",
                    "{p} is debilitated, so there are obstacles and more effort is needed — remedies and patience improve it."),
}
ASPECT_TXT = {
    "Jupiter": ("गुरु की शुभ दृष्टि इस भाव पर है — यह सुरक्षा-कवच जैसा है; मुश्किल आए तो भी रास्ता निकल आता है।", "Jupiter aspects this house — like a shield; even in trouble a way opens up."),
    "Saturn": ("शनि की दृष्टि इस भाव पर है — देरी और ज़िम्मेदारी, पर मेहनत से टिकाऊ फल।", "Saturn aspects this house — delay and responsibility, but lasting results through effort."),
    "Mars": ("मंगल की दृष्टि इस भाव पर है — ऊर्जा तो मिलती है, पर जल्दबाज़ी, बहस या चोट से बचें।", "Mars aspects this house — energy, but avoid haste, arguments and injuries."),
}
PLANET_AVOID = {  # what a troubling planet asks you to avoid (hi, en)
    "Sun": ("अहंकार, अधिकारियों या पिता से टकराव, सरकारी काग़ज़ों में ढिलाई", "ego, clashes with bosses or father, carelessness with government papers"),
    "Moon": ("भावुक होकर बड़े फ़ैसले, नींद की कमी, मन की बात दबाकर रखना", "big decisions in an emotional state, poor sleep, bottling up feelings"),
    "Mars": ("ग़ुस्से में फ़ैसला, झगड़ा, तेज़ गाड़ी, जोखिम भरे काम", "decisions in anger, fights, fast driving, risky work"),
    "Mercury": ("बिना पढ़े दस्तख़त, हिसाब में ढिलाई, बढ़ा-चढ़ाकर वादे", "signing without reading, loose accounts, over-promising"),
    "Jupiter": ("ज़रूरत से ज़्यादा भरोसा, दिखावे का ख़र्च, गुरुजनों की सलाह अनसुनी करना", "blind trust, showy spending, ignoring elders' advice"),
    "Venus": ("विलासिता पर ख़र्च, रिश्तों में लापरवाही, मीठा-तला ज़्यादा", "spending on luxury, carelessness in relationships, too much sweet and fried food"),
    "Saturn": ("काम टालना, आलस, कर्मचारियों या बुज़ुर्गों से कठोर व्यवहार", "procrastination, laziness, harshness with workers or elders"),
    "Rahu": ("शॉर्टकट, सट्टा, झूठे वादे करने वाले लोग, नशा", "shortcuts, speculation, people with false promises, intoxicants"),
    "Ketu": ("काम अधूरा छोड़ना, लापरवाही, छोटी तकलीफ़ को अनदेखा करना", "leaving work half done, carelessness, ignoring small health issues"),
}

AREA_HOUSE = {"career": 10, "money": 2, "marriage": 7, "health": 1, "home": 4, "children": 5, "education": 5, "travel": 9, "legal": 6, "luck": 9, "family": 3}
AREA_EXTRA = {"money": 11, "education": 4, "travel": 12, "career": 6, "health": 6, "family": 4}
VERDICT = {  # area → band → straight talk (hi, en)
    "career": {"strong": ("काम-धंधे में आगे बढ़ने का अच्छा योग है। सही समय पर कोशिश करें तो पद और पहचान दोनों मिलते हैं।", "A good yoga for rising in work. Effort at the right time brings both position and recognition."),
               "medium": ("करियर सामान्य गति से बढ़ता है — लगातार मेहनत और सही मौक़े पकड़ने से ही बड़ी छलांग मिलेगी।", "Career grows at a normal pace — steady work and catching the right openings bring the big jumps."),
               "effort": ("करियर में संघर्ष और बदलाव ज़्यादा रहते हैं; जल्दी हार न मानें — हुनर बढ़ाना और धैर्य ही सफलता की कुंजी है।", "More struggle and change in career; don't give up early — building skills and patience are the key.")},
    "money": {"strong": ("धन कमाने और जोड़ने का अच्छा योग है; आय के एक से ज़्यादा स्रोत बन सकते हैं।", "Good yoga for earning and saving; more than one income source is possible."),
              "medium": ("आय ठीक रहती है, पर बचत अनुशासन से ही बनेगी — बजट बनाकर चलें।", "Income stays fair, but savings come only with discipline — keep a budget."),
              "effort": ("पैसा आता है पर टिकता कम है; ख़र्च पर नियंत्रण और सुरक्षित निवेश ज़रूरी है।", "Money comes but doesn't stay; control spending and invest safely.")},
    "marriage": {"strong": ("वैवाहिक जीवन का अच्छा योग है; जीवनसाथी से सहयोग और सुख मिलता है।", "Good yoga for married life; support and happiness from the spouse."),
                 "medium": ("वैवाहिक जीवन सामान्य रहता है — आपसी बातचीत और समझ से रिश्ता और मज़बूत होता है।", "Married life is ordinary — talking openly and understanding make it stronger."),
                 "effort": ("विवाह में देरी या आपसी मतभेद के संकेत हैं; धैर्य, बातचीत और कुंडली-मिलान से निर्णय लें।", "Signs of delay or differences in marriage; decide with patience, dialogue and proper matching.")},
    "health": {"strong": ("शरीर में अच्छी जीवनी-शक्ति है; बीमारी से जल्दी उबरने की क्षमता है।", "Good vitality; quick recovery from illness."),
               "medium": ("सेहत सामान्य है — नियमित दिनचर्या और व्यायाम रखें तो बड़ी परेशानी से बचे रहेंगे।", "Average health — a regular routine and exercise keep big problems away."),
               "effort": ("सेहत पर नियमित ध्यान देना ज़रूरी है; छोटी तकलीफ़ को भी टालें नहीं और समय-समय पर जाँच कराते रहें।", "Health needs regular care; don't ignore small issues and get periodic check-ups.")},
    "home": {"strong": ("घर, वाहन और संपत्ति का अच्छा सुख है; अपना मकान बनने का योग।", "Good comforts of home, vehicles and property; a yoga for owning a house."),
             "medium": ("संपत्ति धीरे-धीरे बनती है; जल्दबाज़ी में सौदा न करें।", "Property builds slowly; don't rush deals."),
             "effort": ("घर-संपत्ति के मामलों में अड़चन या विवाद हो सकते हैं; काग़ज़ पूरी जाँच के बाद ही पक्के करें।", "Possible hurdles or disputes in property; finalise papers only after full checks.")},
    "children": {"strong": ("संतान-सुख का अच्छा योग; संतान आगे चलकर सहारा बनती है।", "Good yoga for children; they become a support later."),
                 "medium": ("संतान-सुख सामान्य है; बच्चों की पढ़ाई और संस्कार पर ध्यान देना फलदायी है।", "Children's happiness is average; attention to their studies and values pays off."),
                 "effort": ("संतान से जुड़े मामलों में देरी या चिंता हो सकती है; धैर्य रखें और ज़रूरत हो तो डॉक्टर व ज्योतिषी दोनों की सलाह लें।", "Possible delay or worry about children; be patient and take both medical and astrological advice if needed.")},
    "education": {"strong": ("पढ़ाई में तेज़ बुद्धि और अच्छी सफलता का योग।", "Sharp intellect and good success in studies."),
                  "medium": ("पढ़ाई में सफलता मेहनत के अनुपात में मिलती है — नियमित अभ्यास ज़रूरी।", "Success in studies matches effort — regular practice is needed."),
                  "effort": ("पढ़ाई में ध्यान भटकता है या रुकावट आती है; छोटे लक्ष्य और अनुशासन से अच्छा परिणाम मिलेगा।", "Focus wanders or studies get interrupted; small targets and discipline bring good results.")},
    "travel": {"strong": ("लंबी यात्रा, तीर्थ या विदेश से लाभ का योग।", "Gains from long travel, pilgrimage or abroad."),
               "medium": ("यात्राएँ होती रहती हैं; काम से जुड़ी यात्रा लाभ देती है।", "Travel keeps happening; work-related trips bring gains."),
               "effort": ("यात्रा में थकान, ख़र्च या रुकावट आ सकती है; योजना पक्की करके ही निकलें।", "Travel may bring fatigue, cost or hurdles; plan well before leaving.")},
    "legal": {"strong": ("विरोधियों पर जीत और क़र्ज़ चुकाने की क्षमता अच्छी है।", "Good ability to beat rivals and repay debts."),
              "medium": ("विवाद आएँ तो बातचीत से सुलझ जाते हैं; क़र्ज़ सोच-समझकर लें।", "Disputes resolve through talks; borrow thoughtfully."),
              "effort": ("विवाद, क़र्ज़ या कोर्ट-कचहरी से परेशानी के संकेत; लिखा-पढ़ी पक्की रखें और उधार से बचें।", "Signs of trouble from disputes, debt or courts; keep paperwork tight and avoid loans.")},
    "luck": {"strong": ("भाग्य साथ देता है; बड़ों और गुरुजनों का आशीर्वाद काम बनाता है।", "Luck supports you; elders' and mentors' blessings open doors."),
             "medium": ("भाग्य मेहनत के साथ चलता है — कर्म करते रहें, अवसर आते रहेंगे।", "Luck walks with effort — keep working and chances will come."),
             "effort": ("भाग्य देर से साथ देता है; धर्म-कर्म, सेवा और धैर्य से भाग्य जागता है।", "Luck supports late; dharma, service and patience awaken it.")},
    "family": {"strong": ("परिवार और भाई-बहनों से सहयोग मिलता है; हिम्मत अच्छी है।", "Support from family and siblings; good courage."),
               "medium": ("परिवार से रिश्ते सामान्य हैं; आपसी संवाद रखें।", "Family relations are ordinary; keep communicating."),
               "effort": ("परिवार या भाई-बहनों से मतभेद हो सकते हैं; ज़मीन-जायदाद के बँटवारे में ख़ास सावधानी रखें।", "Possible differences with family or siblings; take special care in property divisions.")},
}
AREA_DO = {
    "career": ("अपना हुनर लगातार बढ़ाएँ, वरिष्ठों से अच्छे संबंध रखें, और अनुकूल महीनों में ही नौकरी बदलें या नया काम शुरू करें", "keep upgrading skills, keep good ties with seniors, change jobs or start ventures in favourable months"),
    "money": ("हर महीने तय रक़म बचाएँ, आय का दूसरा स्रोत बनाएँ, निवेश अनुकूल महीनों में करें", "save a fixed sum monthly, build a second income, invest in favourable months"),
    "marriage": ("जीवनसाथी से खुलकर बात करें, साथ समय बिताएँ, बड़े फ़ैसले मिलकर लें", "talk openly with your spouse, spend time together, decide big things jointly"),
    "health": ("रोज़ टहलना या योग, समय पर भोजन और नींद, साल में एक बार पूरी जाँच", "daily walk or yoga, regular meals and sleep, a full check-up yearly"),
    "home": ("संपत्ति के काग़ज़ वकील से जँचवाएँ, अनुकूल महीने में सौदा करें, गृह-प्रवेश मुहूर्त से करें", "have property papers checked by a lawyer, deal in favourable months, enter a new home on a muhurta"),
    "children": ("बच्चों के साथ समय बिताएँ, उनकी रुचि पहचानें, संस्कार और पढ़ाई पर ध्यान दें", "spend time with children, find their interests, focus on values and studies"),
    "education": ("रोज़ तय समय पर पढ़ें, कठिन विषय सुबह पढ़ें, परीक्षा-फ़ॉर्म अनुकूल समय में भरें", "study at a fixed time daily, tough subjects in the morning, file exam forms at good times"),
    "travel": ("यात्रा की योजना पहले से बनाएँ, शुभ चौघड़िया में निकलें, ज़रूरी काग़ज़ साथ रखें", "plan trips in advance, start in a good choghadiya, carry documents"),
    "legal": ("हर लेन-देन लिखित में रखें, विवाद बातचीत से सुलझाएँ, क़र्ज़ जल्दी चुकाएँ", "keep every deal in writing, settle disputes by talks, repay debt early"),
    "luck": ("माता-पिता और गुरुजनों का सम्मान, दान-पुण्य, नियमित पूजा या ध्यान", "respect parents and mentors, give charity, regular prayer or meditation"),
    "family": ("भाई-बहनों से संपर्क बनाए रखें, पारिवारिक फ़ैसलों में सबकी सुनें", "stay in touch with siblings, listen to everyone in family decisions"),
}
UPAY_KEY = {"career": "career", "money": "business", "marriage": "marriage_delay", "health": "health", "home": "property", "children": "children",
            "education": "education", "travel": "foreign", "legal": "legal", "luck": None, "family": "married_life"}

_RULES = None


def _pih(planet: str, house: int):
    global _RULES
    if _RULES is None:
        from .rules import load_rules
        _RULES = {(r["when"]["planet"], r["when"]["house"]): r for r in load_rules() if r.get("category") == "planet_in_house" and "when" in r}
    return _RULES.get((planet, house))


def _p(chart, n):
    return next(x for x in chart["planets"] if x["name"] == n)


def _sav(chart):
    return (chart.get("ashtakavarga") or {}).get("sav", {}).get("by_sign") or [28] * 12


# ------------------------------------------------------------------ 1. the reading, area by area
def reading(chart: dict, promise: dict) -> dict:
    lagna = chart["lagna"]["sign"]; sav = _sav(chart)
    out = {}
    for area, h in AREA_HOUSE.items():
        hi, en, trouble = [], [], []
        title = B.AREA_T[area]
        for k, hh in enumerate([h] + ([AREA_EXTRA[area]] if area in AREA_EXTRA else [])):
            sign = (lagna + hh - 1) % 12; L = B.SIGN_LORDS[sign]; lp = _p(chart, L)
            if k == 0:
                hi.append(f"{title[0]} के लिए कुंडली का {NOM(hh)} भाव देखा जाता है — यह {HOUSE[hh][0]} का घर है। आपकी कुंडली में यहाँ {SIGNS_HI[sign]} राशि है, जिसका स्वामी {PLANETS_HI[L]} है।")
                en.append(f"For {title[1].lower()} we look at house {hh} — the house of {HOUSE[hh][1]}. In your chart it holds {SIGNS[sign]}, ruled by {L}.")
            else:
                hi.append(f"साथ में {NOM(hh)} भाव ({HOUSE[hh][0]}) भी देखा जाता है; इसका स्वामी {PLANETS_HI[L]} है।")
                en.append(f"House {hh} ({HOUSE[hh][1]}) is also seen; its lord is {L}.")
            li = LORD_IN[lp["house"]]
            if lp["house"] == hh:
                hi.append(f"{PLANETS_HI[L]} अपने ही भाव में बैठा है — यह इस भाव को मज़बूत करता है; इससे जुड़े मामलों में आप आत्मनिर्भर रहते हैं और फल पक्का मिलता है।")
                en.append(f"{L} sits in its own house — this strengthens it; you stay self-reliant in these matters and results are firm.")
            else:
                hi.append(f"{PLANETS_HI[L]} आपकी कुंडली में {ORD_HI(lp['house'])} भाव में बैठा है — इसका मतलब {HOUSE[hh][0].split(' — ')[0]} से जुड़े मामले {li[0]}।")
                en.append(f"{L} sits in house {lp['house']} — so matters of {HOUSE[hh][1].split(' — ')[0]} play out {li[1]}.")
            if li[2] == "effort" and lp["house"] != hh:
                trouble.append(L)
            if lp.get("dignity") in DIG_TXT:
                hi.append(DIG_TXT[lp["dignity"]][0].format(p=PLANETS_HI[L])); en.append(DIG_TXT[lp["dignity"]][1].format(p=L))
                if lp["dignity"] == "debilitated":
                    trouble.append(L)
            for x in chart["planets"]:
                if x["house"] == hh:
                    r = _pih(x["name"], hh)
                    if r:
                        hi.append(f"इस भाव में {PLANETS_HI[x['name']]} बैठा है: {r['text_hi']}"); en.append(f"{x['name']} sits here: {r['text_en']}")
                    if x["name"] in ("Saturn", "Mars", "Rahu", "Ketu") and hh not in (3, 6, 11):
                        trouble.append(x["name"])
            for asp, txt in ASPECT_TXT.items():
                ap = _p(chart, asp)
                if hh in (ap.get("aspects_houses") or []) and ap["house"] != hh:
                    hi.append(txt[0]); en.append(txt[1])
                    if asp != "Jupiter" and hh not in (3, 6, 11):
                        trouble.append(asp)
            if k == 0:
                b = sav[sign]
                hi.append(f"अष्टकवर्ग में इस भाव को {b} बिंदु मिले हैं (औसत 28) — " + ("यानी इस क्षेत्र में स्वाभाविक बल अच्छा है।" if b >= 30 else "यानी सामान्य बल।" if b >= 25 else "यानी यहाँ अतिरिक्त मेहनत चाहिए।"))
                en.append(f"In Ashtakavarga this house has {b} bindus (average 28) — " + ("natural strength is good here." if b >= 30 else "average strength." if b >= 25 else "extra effort is needed here."))
        band = promise[area]["band"]
        tset = []
        for t in trouble:
            if t not in tset:
                tset.append(t)
        avoid_hi = [PLANET_AVOID[t][0] for t in tset[:3]]; avoid_en = [PLANET_AVOID[t][1] for t in tset[:3]]
        out[area] = {"paras_hi": hi, "paras_en": en, "verdict_hi": VERDICT[area][band][0], "verdict_en": VERDICT[area][band][1],
                     "do_hi": AREA_DO[area][0], "do_en": AREA_DO[area][1], "avoid_hi": avoid_hi, "avoid_en": avoid_en,
                     "troubling": tset[:3], "troubling_hi": [PLANETS_HI[t] for t in tset[:3]]}
    return out


# ------------------------------------------------------------------ 2. what to do / avoid for events
ADVICE = {  # event → (good: do, avoid), (care: do, avoid)  each (hi, en)
    "career": ((("इंटरव्यू, नई ज़िम्मेदारी, प्रमोशन की बात आगे बढ़ाएँ", "push interviews, new responsibility, promotion talks"), ("मौक़ा आने पर हिचकिचाना", "hesitating when the chance comes")),
               (("काम में अनुशासन और रिकॉर्ड पक्का रखें", "keep discipline and records at work"), ("ग़ुस्से में इस्तीफ़ा, बॉस से बहस", "resigning in anger, arguing with the boss"))),
    "money": ((("बचत-निवेश, अटका पैसा माँगना, नई आय की शुरुआत", "saving, investing, asking for stuck money, a new income"), ("कमाई को दिखावे में उड़ाना", "blowing gains on show")),
              (("बजट बनाकर चलें, आपात-निधि रखें", "keep a budget and an emergency fund"), ("उधार देना, सट्टा, बड़ा जोखिम", "lending, speculation, big risks"))),
    "expense": ((("ज़रूरी ख़रीद, शिक्षा या घर पर ख़र्च", "necessary purchases, spending on education or home"), ("बिना ज़रूरत की ख़रीदारी", "needless shopping")),
                (("हर ख़र्च लिखें, बड़े ख़र्च टालें", "note every expense, postpone big ones"), ("क़र्ज़ लेकर ख़र्च, ज़मानत देना", "spending on loans, standing guarantee"))),
    "property": ((("घर-ज़मीन-वाहन का सौदा, बुकिंग, गृह-प्रवेश", "property or vehicle deals, booking, house-warming"), ("काग़ज़ों की जाँच में जल्दबाज़ी", "rushing paper checks")),
                 (("मौजूदा संपत्ति की मरम्मत, काग़ज़ सुधारना", "repairs, fixing existing papers"), ("नया सौदा, विवादित ज़मीन", "new deals, disputed land"))),
    "marriage": ((("रिश्ते की बात, सगाई-विवाह, साथी के साथ यात्रा", "marriage talks, engagement, a trip with your partner"), ("घरवालों से बात छिपाना", "hiding things from family")),
                 (("धैर्य, खुली बातचीत", "patience, open conversation"), ("जल्दबाज़ी में रिश्ता तय करना, कड़वी बातें", "rushing into a match, harsh words"))),
    "children": ((("संतान-योजना, बच्चों के एडमिशन-फ़ैसले", "family planning, children's admission decisions"), ("बच्चों पर ज़रूरत से ज़्यादा दबाव", "over-pressuring children")),
                 (("बच्चों की सेहत और पढ़ाई पर ध्यान", "attention to children's health and studies"), ("लापरवाही", "carelessness"))),
    "education": ((("परीक्षा, नया कोर्स, फ़ॉर्म भरना", "exams, a new course, applications"), ("आख़िरी समय तक टालना", "leaving things to the last minute")),
                  (("दोहराना, नियमित अभ्यास", "revision, regular practice"), ("ध्यान भटकाने वाली चीज़ें, विषय बदलना", "distractions, switching subjects"))),
    "travel": ((("तीर्थ, काम की यात्रा, विदेश के लिए आवेदन", "pilgrimage, work trips, applying abroad"), ("ज़रूरी काग़ज़ भूलना", "forgetting documents")),
               (("यात्रा टालें या पूरी योजना से जाएँ", "postpone or plan travel fully"), ("रात की लंबी ड्राइव, जल्दबाज़ी", "long night drives, haste"))),
    "health": ((("नया व्यायाम, इलाज शुरू करना, जाँच", "start exercise, treatment or check-ups"), ("सेहत को हल्के में लेना", "taking health lightly")),
               (("नियमित जाँच, आराम, संतुलित भोजन", "regular check-ups, rest, balanced food"), ("ख़ुद से दवा, देर रात तक जागना, जोखिम भरी गतिविधि", "self-medication, late nights, risky activities"))),
    "dispute": ((("विवाद सुलझाना, क़र्ज़ चुकाना, प्रतियोगी परीक्षा", "settling disputes, repaying debt, competitive exams"), ("बेवजह झगड़ा मोल लेना", "picking needless fights")),
                (("लिखा-पढ़ी पक्की, वकील की सलाह", "tight paperwork, a lawyer's advice"), ("ज़मानत, उधार, सार्वजनिक बहस", "guarantees, loans, public arguments"))),
    "father_luck": ((("बड़े फ़ैसले, गुरु-पिता का आशीर्वाद, धार्मिक कार्य", "big decisions, blessings of father and mentors, religious acts"), ("अवसर को टालना", "postponing chances")),
                    (("पिता की सेहत का ध्यान, धैर्य", "care for father's health, patience"), ("बड़ों से बहस", "arguing with elders"))),
    "sudden": ((("शोध, बीमा, छिपे अवसर पहचानना", "research, insurance, spotting hidden chances"), ("लापरवाही", "carelessness")),
               (("बीमा व बचत पक्की, सावधानी से गाड़ी चलाएँ", "secure insurance and savings, drive carefully"), ("जोखिम, अनजान निवेश, रात में अकेले सफ़र", "risks, unknown investments, solo night travel"))),
    "siblings": ((("नई शुरुआत, भाई-बहनों से सहयोग, छोटी यात्राएँ", "new starts, siblings' support, short trips"), ("अकेले सब करने की ज़िद", "insisting on doing it all alone")),
                 (("संवाद बनाए रखें", "keep talking"), ("पारिवारिक बँटवारे में कटुता", "bitterness in family divisions"))),
}


def advice_for(events: list[dict]) -> dict:
    do_hi, do_en, av_hi, av_en = [], [], [], []
    for e in events:
        a = ADVICE.get(e["key"])
        if not a:
            continue
        (d, v) = a[0] if e["good"] else a[1]
        if d[0] not in do_hi:
            do_hi.append(d[0]); do_en.append(d[1])
        if v[0] not in av_hi:
            av_hi.append(v[0]); av_en.append(v[1])
    return {"do_hi": do_hi[:4], "do_en": do_en[:4], "avoid_hi": av_hi[:4], "avoid_en": av_en[:4]}


# ------------------------------------------------------------------ 3. troubles timeline
TROUBLE_KIND = {
    "health": ("स्वास्थ्य", "Health"), "expense": ("धन-हानि / ख़र्च", "Money loss / expenses"), "dispute": ("विवाद / क़र्ज़", "Disputes / debt"),
    "sudden": ("अचानक बदलाव", "Sudden change"), "career": ("काम-धंधा", "Work"), "money": ("धन", "Money"), "marriage": ("रिश्ते", "Relationships"),
    "property": ("घर-संपत्ति", "Property"), "children": ("संतान", "Children"), "education": ("पढ़ाई", "Studies"), "travel": ("यात्रा", "Travel"),
    "father_luck": ("पिता / भाग्य", "Father / fortune"), "siblings": ("परिवार", "Family"),
}
EVENT_UPAY = {"health": "health", "expense": "debt", "dispute": "legal", "sudden": "peace", "career": "career", "money": "business", "marriage": "married_life",
              "property": "property", "children": "children", "education": "education", "travel": "foreign", "father_luck": "pitru", "siblings": "peace"}
SATURN_TXT = {
    "sade": ("साढ़ेसाती ({phase})", "Sade Sati ({phase})",
             "शनि आपकी चंद्र राशि के आस-पास (12वें, 1ले, 2रे घर) से गुज़रता है। मन पर दबाव, काम में देरी, ज़िम्मेदारियाँ और ख़र्च बढ़ते हैं; पर ईमानदारी से मेहनत करने वालों को यही समय पक्की नींव भी देता है।",
             "Saturn passes around your Moon sign (12th, 1st, 2nd). Pressure on the mind, delays, responsibilities and expenses rise; but for honest workers this period also lays a solid foundation.",
             "धैर्य, अनुशासन, शनिवार को सेवा-दान, बुज़ुर्गों और कर्मचारियों से अच्छा व्यवहार", "patience, discipline, Saturday service and charity, kindness to elders and workers",
             "बड़ा क़र्ज़, जल्दबाज़ी में नौकरी छोड़ना, क़ानून से जुड़े जोखिम", "big loans, quitting jobs in haste, legal risks"),
    "ashtama": ("अष्टम शनि (ढैया)", "Ashtama Shani (dhaiya)",
                "शनि आपकी चंद्र राशि से 8वें घर में है। अचानक रुकावटें, सेहत में उतार-चढ़ाव, छिपे विरोधी या काम में बाधा आ सकती है — लगभग ढाई साल।",
                "Saturn is 8th from your Moon. Sudden hurdles, health swings, hidden opponents or work obstacles — about two and a half years.",
                "सेहत की नियमित जाँच, बचत, हनुमान चालीसा या शनि-मंत्र, सावधानी से गाड़ी चलाना", "regular check-ups, savings, Hanuman Chalisa or Saturn mantra, careful driving",
                "जोखिम भरा निवेश, सर्जरी जैसे फ़ैसले बिना दूसरी राय के, रात में लंबा सफ़र", "risky investments, surgery-type decisions without a second opinion, long night travel"),
    "kantaka": ("कंटक शनि (ढैया)", "Kantaka Shani (dhaiya)",
                "शनि आपकी चंद्र राशि से 4थे घर में है। घर-परिवार में तनाव, मन अशांत, माता की सेहत, संपत्ति या वाहन से परेशानी हो सकती है — लगभग ढाई साल।",
                "Saturn is 4th from your Moon. Tension at home, a restless mind, mother's health, property or vehicle trouble — about two and a half years.",
                "घर में शांति, माता की देखभाल, वाहन की सर्विस समय पर", "peace at home, care for mother, timely vehicle service",
                "संपत्ति के विवाद, घर बदलने के जल्दबाज़ फ़ैसले", "property disputes, hasty house moves"),
    "rahu": ("राहु चंद्र राशि पर", "Rahu over the Moon sign",
             "राहु आपकी चंद्र राशि पर है — मन में भ्रम, बेचैनी, ग़लत लोगों पर भरोसा या अचानक बड़े सपने; लगभग डेढ़ साल।",
             "Rahu over your Moon sign — confusion, restlessness, trusting the wrong people or sudden big dreams; about a year and a half.",
             "ध्यान-प्राणायाम, भरोसेमंद लोगों से सलाह, दुर्गा या भैरव उपासना", "meditation, advice from trusted people, Durga or Bhairav worship",
             "शॉर्टकट, सट्टा, नशा, अनजान लोगों से सौदे", "shortcuts, speculation, intoxicants, deals with strangers"),
    "ketu": ("केतु चंद्र राशि पर", "Ketu over the Moon sign",
             "केतु आपकी चंद्र राशि पर है — मन उदासीन, अलगाव का भाव, काम में अरुचि या छोटी-मोटी शारीरिक तकलीफ़; लगभग डेढ़ साल।",
             "Ketu over your Moon sign — detachment, low interest in work or minor ailments; about a year and a half.",
             "ध्यान, गणेश उपासना, अधूरे काम पूरे करना", "meditation, Ganesha worship, finishing pending work",
             "सब कुछ छोड़ देने जैसे फ़ैसले, सेहत की अनदेखी", "drastic give-it-all-up decisions, ignoring health"),
}


def _node_periods(y0: int, y1: int) -> list[tuple]:
    """Rahu's sign runs (mean node, sidereal): sampled every 10 days, boundaries to within 10 days."""
    runs, cur, cs = [], None, None
    d = datetime(y0, 1, 1, tzinfo=timezone.utc); end = datetime(y1, 12, 31, tzinfo=timezone.utc)
    while d <= end:
        sg = B.positions_at(d, B._B)["Rahu"]["sign"]
        if sg != cur:
            if cur is not None:
                runs.append((cur, cs, d.strftime("%Y-%m-%d")))
            cur, cs = sg, d.strftime("%Y-%m-%d")
        d += timedelta(days=10)
    runs.append((cur, cs, end.strftime("%Y-%m-%d")))
    return runs


def troubles(chart: dict, life: list[dict], today: date) -> list[dict]:
    from .transit import life_transits
    t0 = today.isoformat(); t1 = f"{today.year + 20}-{today.month:02d}-01"
    out = []
    for p in life:
        for e in p["events"]:
            if e["good"]:
                continue
            k = TROUBLE_KIND.get(e["key"], (e["key"], e["key"]))
            adv = advice_for([e])
            out.append({"kind": "dasha", "event": e["key"], "start": p["start"], "end": p["end"], "level": e["level"],
                        "title_hi": f"{k[0]} — {p['md_hi']} › {p['ad_hi']} दशा", "title_en": f"{k[1]} — {p['md']} › {p['ad']} dasha",
                        "what_hi": e["text_hi"], "what_en": e["text_en"],
                        "why_hi": "; ".join(e["why_hi"][:3]), "why_en": "; ".join(e["why_en"][:3]),
                        "do_hi": adv["do_hi"], "do_en": adv["do_en"], "avoid_hi": adv["avoid_hi"], "avoid_en": adv["avoid_en"], "upay": EVENT_UPAY.get(e["key"], "peace")})
    lt = life_transits(chart)
    def add(kind, start, end, extra_hi="", extra_en=""):
        if end < t0 or start > t1:
            return
        s = SATURN_TXT[kind]
        out.append({"kind": "transit", "event": kind, "start": start, "end": end, "level": "strong" if kind in ("sade", "ashtama") else "likely",
                    "title_hi": s[0].format(phase=extra_hi), "title_en": s[1].format(phase=extra_en), "what_hi": s[2], "what_en": s[3],
                    "why_hi": "गोचर (ग्रहों की वर्तमान चाल) से", "why_en": "from transits",
                    "do_hi": [s[4]], "do_en": [s[5]], "avoid_hi": [s[6]], "avoid_en": [s[7]], "upay": "sade_sati" if kind in ("sade", "ashtama", "kantaka") else "peace"})
    for w in lt["sade_sati_windows"]:
        add("sade", w["start"], w["end"], "साढ़े सात साल", "7½ years")
    for r in lt["ashtama_shani"]:
        add("ashtama", r["start"], r["end"])
    for r in lt["kantaka_shani"]:
        add("kantaka", r["start"], r["end"])
    moon = _p(chart, "Moon")["sign"]
    for s, a, b in _node_periods(today.year - 2, today.year + 20):
        if s == moon:
            add("rahu", a, b)
        if (s + 6) % 12 == moon:
            add("ketu", a, b)
    merged, idx = [], {}
    for x in out:
        if x["kind"] != "dasha":
            merged.append(x); continue
        k = (x["start"], x["end"])
        if k not in idx:
            idx[k] = {**x, "kinds": [x["event"]], "what_hi": [x["what_hi"]], "what_en": [x["what_en"]], "why_hi": [x["why_hi"]], "why_en": [x["why_en"]]}
            merged.append(idx[k]); continue
        m = idx[k]; m["kinds"].append(x["event"])
        for f in ("what_hi", "what_en", "why_hi", "why_en"):
            m[f].append(x[f])
        for f in ("do_hi", "do_en", "avoid_hi", "avoid_en"):
            m[f] = (m[f] + [v for v in x[f] if v not in m[f]])[:4]
        if x["level"] == "strong":
            m["level"] = "strong"
    for m in idx.values():
        kh = [TROUBLE_KIND.get(k, (k, k)) for k in m["kinds"]]
        m["title_hi"] = ", ".join(a for a, _ in kh) + " — " + m["title_hi"].split(" — ", 1)[1]
        m["title_en"] = ", ".join(b for _, b in kh) + " — " + m["title_en"].split(" — ", 1)[1]
        m["why_hi"] = m["why_hi"][0]; m["why_en"] = m["why_en"][0]
    for x in merged:
        if isinstance(x["what_hi"], str):
            x["what_hi"] = [x["what_hi"]]; x["what_en"] = [x["what_en"]]
    out = [x for x in merged if x["end"] >= t0]
    for x in out:
        x["now"] = x["start"] <= t0 <= x["end"]
    out.sort(key=lambda x: (x["start"], 0 if x["kind"] == "transit" else 1))
    return out


# ------------------------------------------------------------------ 4. today, activity by activity
ACTS = {  # key: (hi, en, icon, karaka, good Moon-houses from natal Moon, weekdays that suit (0=Mon … 6=Sun))
    "travel": ("यात्रा", "Travel", "✈️", "Moon", {1, 3, 6, 7, 9, 10, 11}, {0, 2, 3, 4}),
    "business": ("व्यापार / नया सौदा", "Business / new deal", "💼", "Mercury", {1, 2, 3, 6, 10, 11}, {2, 3, 4}),
    "boss": ("बॉस / इंटरव्यू / सरकारी काम", "Boss / interview / govt work", "🏛️", "Sun", {3, 6, 10, 11}, {6, 3, 0}),
    "money": ("पैसा / निवेश / लेन-देन", "Money / investing / transactions", "💰", "Jupiter", {2, 5, 7, 9, 11}, {3, 2, 4}),
    "purchase": ("ख़रीदारी / गहने / कपड़े", "Shopping / jewellery / clothes", "🛍️", "Venus", {1, 2, 3, 5, 9, 11}, {4, 0, 2}),
    "property": ("ज़मीन / घर / वाहन", "Land / house / vehicle", "🏠", "Mars", {3, 4, 6, 11}, {3, 4, 0}),
    "health": ("इलाज / डॉक्टर / व्यायाम शुरू", "Treatment / doctor / start exercise", "🩺", "Sun", {1, 3, 6, 10, 11}, {6, 3, 0}),
    "study": ("पढ़ाई / परीक्षा / फ़ॉर्म", "Study / exam / applications", "📚", "Mercury", {1, 3, 5, 9, 10, 11}, {2, 3}),
    "relation": ("रिश्ते की बात / मुलाक़ात", "Relationship talks / meeting", "💞", "Venus", {1, 3, 5, 7, 11}, {4, 0, 3}),
    "court": ("कोर्ट-कचहरी / विवाद सुलझाना", "Court / settling disputes", "⚖️", "Mars", {3, 6, 11}, {1, 5}),
}
VARA_HI = ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"]
VARA_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
DISHA_SHOOL = {0: ("पूर्व", "East", "दर्पण देखकर या दूध पीकर", "after looking in a mirror or drinking milk"),
               1: ("उत्तर", "North", "गुड़ खाकर", "after eating jaggery"), 2: ("उत्तर", "North", "धनिया या तिल खाकर", "after eating coriander or sesame"),
               3: ("दक्षिण", "South", "दही खाकर", "after eating curd"), 4: ("पश्चिम", "West", "जौ या दही खाकर", "after eating barley or curd"),
               5: ("पूर्व", "East", "अदरक या उड़द खाकर", "after eating ginger or urad"), 6: ("पश्चिम", "West", "घी या दलिया खाकर", "after eating ghee or porridge")}
_GOOD_CHOG = {"Amrit", "Shubh", "Labh"}


def _mins(s):
    return int(s[:2]) * 60 + int(s[3:5])


def _overlaps(a, b, w):
    return w and not (b <= _mins(w["start"]) or a >= _mins(w["end"]))


def _act_scores(chart, d: date, tz: str, events: list[dict]):
    """Score every activity for one day (no clock times): Moon house and tara from the day view, the karaka's own
    transit, the weekday, and the running dasha events."""
    dv = B.day_view(chart, d, tz)
    moon = _p(chart, "Moon")["sign"]
    pos = B.positions_at(datetime(d.year, d.month, d.day, 12, tzinfo=ZoneInfo(tz)).astimezone(timezone.utc), B._B)
    wd = d.weekday()
    ev_keys = {e["key"]: e["good"] for e in events}
    link = {"travel": "travel", "business": "career", "boss": "career", "money": "money", "purchase": "money", "property": "property",
            "health": "health", "study": "education", "relation": "marriage", "court": "dispute"}
    out = {}
    for k, (nh, ne, ic, kar, goodh, days) in ACTS.items():
        sc, why_hi, why_en = 0, [], []
        if dv["moon_house"] in goodh:
            sc += 2; why_hi.append(f"आज चंद्रमा आपकी राशि से {ORD_HI(dv['moon_house'])} घर में है — इस काम के लिए अनुकूल"); why_en.append(f"Moon {dv['moon_house']} from your Moon — favourable for this")
        elif dv["moon_house"] in (8, 12):
            sc -= 2; why_hi.append(f"चंद्रमा आपकी राशि से {ORD_HI(dv['moon_house'])} घर में ({'चंद्राष्टम' if dv['moon_house'] == 8 else 'व्यय-स्थान'}) — बड़े काम टालें"); why_en.append(f"Moon {dv['moon_house']} from your Moon — avoid big moves")
        if dv["tara_good"]:
            sc += 1; why_hi.append("आज का नक्षत्र (तारा) आपके जन्म-नक्षत्र से शुभ"); why_en.append("today's tara is favourable")
        else:
            sc -= 1; why_hi.append("आज का नक्षत्र (तारा) आपके जन्म-नक्षत्र से प्रतिकूल"); why_en.append("today's tara is unfavourable")
        kh = B._house(pos[kar]["sign"], moon)
        if kh in B.GOOD_FROM_MOON.get(kar, set()):
            sc += 1; why_hi.append(f"इस काम का कारक {PLANETS_HI[kar]} गोचर में अनुकूल"); why_en.append(f"karaka {kar} well placed in transit")
        if pos[kar].get("retrograde") and kar in ("Mercury", "Venus", "Mars", "Jupiter"):
            sc -= 1; why_hi.append(f"{PLANETS_HI[kar]} वक्री है — काग़ज़ और वादे दोबारा जाँचें"); why_en.append(f"{kar} is retrograde — re-check papers and promises")
        if wd in days:
            sc += 1; why_hi.append(f"{VARA_HI[wd]} इस काम के लिए उपयुक्त वार"); why_en.append(f"{VARA_EN[wd]} suits this")
        if link[k] in ev_keys:
            g = ev_keys[link[k]]
            sc += 1 if g else -1
            why_hi.append("आपकी चल रही दशा भी इस विषय में " + ("साथ दे रही है" if g else "सावधानी कह रही है")); why_en.append("your running dasha " + ("supports this" if g else "asks for care here"))
        out[k] = {"score": sc, "why_hi": why_hi, "why_en": why_en, "verdict": "good" if sc >= 3 else "ok" if sc >= 1 else "avoid"}
    return out, dv, pos


def day_guide(chart: dict, d: date, tz: str, lat: float, lon: float, events: list[dict]) -> dict:
    from . import muhurta
    sc, dv, pos = _act_scores(chart, d, tz, events)
    t = muhurta.day_table(datetime(d.year, d.month, d.day, 9, tzinfo=ZoneInfo(tz)), lat, lon, tz)
    rk = t.get("rahu_kaal") if t.get("available") else None
    hora = [h for h in (t.get("hora") or []) if not h.get("night")]
    chog = [c for c in (t.get("choghadiya_day") or []) if c["name"] in _GOOD_CHOG]
    def windows(planet):
        w = [h for h in hora if h["lord"] == planet and not _overlaps(_mins(h["start"]), _mins(h["end"]), rk)]
        if not w:
            w = [c for c in chog if not _overlaps(_mins(c["start"]), _mins(c["end"]), rk)]
        return [f"{x['start']}–{x['end']}" for x in w[:2]]
    acts = []
    VH = {"good": ("अच्छा दिन", "Good day"), "ok": ("ठीक — सावधानी से", "OK — with care"), "avoid": ("आज टालें", "Avoid today")}
    for k, v in sc.items():
        a = ACTS[k]
        acts.append({"key": k, "title_hi": a[0], "title_en": a[1], "icon": a[2], "verdict": v["verdict"], "verdict_hi": VH[v["verdict"]][0], "verdict_en": VH[v["verdict"]][1],
                     "why_hi": v["why_hi"], "why_en": v["why_en"], "times": windows(a[3]) if v["verdict"] != "avoid" else []})
    acts.sort(key=lambda x: -sc[x["key"]]["score"])
    wd = d.weekday(); ds = DISHA_SHOOL[wd]
    good_starts = [f"{c['start']}–{c['end']} ({c['name_hi']})" for c in chog if not _overlaps(_mins(c["start"]), _mins(c["end"]), rk)][:3]
    tv = sc["travel"]
    travel = {"verdict": tv["verdict"], "shool_hi": ds[0], "shool_en": ds[1],
              "text_hi": f"आज {VARA_HI[wd]} को {ds[0]} दिशा में दिशाशूल है — उस ओर की यात्रा टालें; ज़रूरी हो तो परंपरा के अनुसार {ds[2]} निकलें।"
                         + (" आज चंद्राष्टम है — लंबी या जोखिम भरी यात्रा न करें।" if dv["moon_house"] == 8 else "")
                         + (f" राहु काल ({rk['start']}–{rk['end']}) में यात्रा शुरू न करें।" if rk else ""),
              "text_en": f"Today ({VARA_EN[wd]}) disha shool is in the {ds[1]} — avoid travel that way; if you must, tradition says leave {ds[3]}."
                         + (" Today is chandrashtama — avoid long or risky journeys." if dv["moon_house"] == 8 else "")
                         + (f" Don't start in Rahu kaal ({rk['start']}–{rk['end']})." if rk else ""),
              "starts": good_starts}
    hl_hi, hl_en = [], []
    if dv["moon_house"] in (6, 8, 12):
        hl_hi.append("चंद्रमा आज कमज़ोर स्थान में है — थकान या मन भारी लग सकता है; आराम और पानी पर्याप्त लें।"); hl_en.append("The Moon is in a weak house today — tiredness or low mood possible; rest and hydrate.")
    if B._house(pos["Mars"]["sign"], _p(chart, "Moon")["sign"]) in (1, 8):
        hl_hi.append("मंगल का गोचर चोट-खरोंच, बुख़ार या ग़ुस्से की ओर इशारा करता है — सावधानी से काम करें।"); hl_en.append("Mars transit hints at cuts, fever or anger — work carefully.")
    if any(e["key"] == "health" and not e["good"] for e in events):
        hl_hi.append("आपकी दशा में अभी सेहत पर ध्यान देने का समय है — कोई तकलीफ़ हो तो डॉक्टर को दिखाएँ।"); hl_en.append("Your dasha asks for health care now — see a doctor for any complaint.")
    if not hl_hi:
        hl_hi.append("सेहत के लिए आज सामान्य दिन — दिनचर्या बनाए रखें।"); hl_en.append("A normal day for health — keep your routine.")
    good = [a for a in acts if a["verdict"] == "good"][:3]; bad = [a for a in acts if a["verdict"] == "avoid"][:3]
    return {"date": d.isoformat(), "grade": dv["grade"], "text_hi": dv["text_hi"], "text_en": dv["text_en"], "activities": acts, "travel": travel,
            "health_hi": hl_hi, "health_en": hl_en, "rahu_kaal": rk, "abhijit": t.get("abhijit") if t.get("available") else None,
            "best_hi": [a["title_hi"] for a in good], "best_en": [a["title_en"] for a in good],
            "avoid_hi": [a["title_hi"] for a in bad], "avoid_en": [a["title_en"] for a in bad]}


def week_guide(chart: dict, start: date, tz: str, events: list[dict]) -> list[dict]:
    days = [start + timedelta(days=i) for i in range(7)]
    scores = [(d, _act_scores(chart, d, tz, events)[0]) for d in days]
    out = []
    for k, a in ACTS.items():
        best = max(scores, key=lambda x: x[1][k]["score"]); worst = min(scores, key=lambda x: x[1][k]["score"])
        out.append({"key": k, "title_hi": a[0], "title_en": a[1], "icon": a[2], "best": best[0].isoformat(), "best_ok": best[1][k]["verdict"] != "avoid",
                    "worst": worst[0].isoformat() if worst[1][k]["verdict"] == "avoid" else None})
    return out


# ------------------------------------------------------------------ 5. goals: business growth, promotion, new job
BIZ_WAYS = {
    "Sun": ("सरकारी ठेके, ब्रांड और नेतृत्व वाली भूमिका, प्रशासनिक सेवाएँ", "government contracts, brand-led and leadership roles, administrative services"),
    "Moon": ("जनता से जुड़ा काम — खान-पान, होटल, डेयरी, ग्राहक-सेवा", "public-facing work — food, hospitality, dairy, customer service"),
    "Mars": ("ज़मीन-निर्माण, मशीनरी, तकनीकी काम, तेज़ फ़ैसलों वाला व्यापार", "real estate, construction, machinery, technical work, fast-moving trade"),
    "Mercury": ("ऑनलाइन बिक्री, मार्केटिंग, लेखा-परामर्श, ट्रेडिंग, कमीशन का काम", "online selling, marketing, accounts and consulting, trading, commission work"),
    "Jupiter": ("परामर्श, शिक्षा, वित्त, ट्रस्ट से जुड़ा काम — भरोसे पर चलने वाला व्यापार", "consulting, education, finance, trust-based business"),
    "Venus": ("कपड़ा, सौंदर्य, डिज़ाइन, वाहन, मनोरंजन, लग्ज़री सामान", "clothing, beauty, design, vehicles, entertainment, luxury goods"),
    "Saturn": ("उद्योग, निर्माण, लोहा-तेल, बड़ी टीम वाला काम — धीरे पर टिकाऊ", "industry, construction, iron and oil, large-team work — slow but lasting"),
    "Rahu": ("तकनीक, आयात-निर्यात, विदेश से जुड़ा या नया-अनोखा काम", "technology, import-export, foreign-linked or unconventional work"),
    "Ketu": ("शोध, विशेषज्ञ सेवाएँ, सॉफ़्टवेयर, आध्यात्मिक वस्तुएँ", "research, specialist services, software, spiritual goods"),
}


def goals(chart: dict, areas: dict, reading_: dict, today: date) -> dict:
    lagna = chart["lagna"]["sign"]
    def lord(h):
        return B.SIGN_LORDS[(lagna + h - 1) % 12]
    def strength(pl):
        x = _p(chart, pl); s = 0
        s += {"exalted": 2, "own": 1, "debilitated": -2}.get(x.get("dignity") or "", 0)
        s += 1 if x["house"] in (1, 4, 5, 7, 9, 10, 11) else -1 if x["house"] in (6, 8, 12) else 0
        return s
    def windows(keys):
        g = []
        for k in keys:
            g += [m for m in areas[k]["good_months"]]
        seen, out = set(), []
        for m in sorted(g, key=lambda m: (m["year"], m["month"])):
            if (m["year"], m["month"]) not in seen:
                seen.add((m["year"], m["month"])); out.append({"year": m["year"], "month": m["month"], "strong": m["level"] == "strong"})
        return out[:6]
    def periods(keys):
        out = []
        for k in keys:
            out += [p for p in areas[k]["periods"] if p["good"]]
        out.sort(key=lambda p: p["start"]); res = []
        for p in out:
            if not res or res[-1]["start"] != p["start"]:
                res.append({"start": p["start"], "end": p["end"], "md_hi": p["md_hi"], "ad_hi": p["ad_hi"], "md": p["md"], "ad": p["ad"]})
        return res[:4]
    # business
    bl = [lord(7), lord(10), lord(11), "Mercury"]
    bs = sum(strength(p) for p in bl)
    top = sorted({lord(10), lord(7)} | {x["name"] for x in chart["planets"] if x["house"] in (7, 10)}, key=lambda p: -strength(p))[:3]
    weak = [p for p in dict.fromkeys(bl) if strength(p) < 0]
    biz = {"title_hi": "व्यापार बढ़ाना", "title_en": "Growing business", "icon": "📈",
           "verdict_hi": ("आपकी कुंडली व्यापार को अच्छा सहारा देती है — विस्तार का साहस करें, पर सही समय पर।" if bs >= 3 else
                          "व्यापार में सफलता संभव है, पर धीरे और सोच-समझकर बढ़ें; साझेदार सावधानी से चुनें।" if bs >= 0 else
                          "व्यापार में उतार-चढ़ाव ज़्यादा रहेंगे; नौकरी के साथ छोटा काम, या भरोसेमंद साझेदार के साथ शुरुआत बेहतर।"),
           "verdict_en": ("Your chart supports business well — dare to expand, at the right time." if bs >= 3 else
                          "Business success is possible, but grow slowly and thoughtfully; choose partners with care." if bs >= 0 else
                          "Business will see more ups and downs; a side business with a job, or a trusted partner, is better."),
           "ways_hi": [f"{PLANETS_HI[p]}: {BIZ_WAYS[p][0]}" for p in top], "ways_en": [f"{p}: {BIZ_WAYS[p][1]}" for p in top],
           "steps_hi": ["अनुकूल महीनों में ही नया निवेश, नई शाखा या नया उत्पाद शुरू करें", "हर सौदा लिखित में, हिसाब हर हफ़्ते देखें",
                        "बुधवार को नए ग्राहक-संपर्क और मार्केटिंग शुरू करना शुभ", "मुनाफ़े का एक हिस्सा अलग बचत में रखें"],
           "steps_en": ["start new investment, branch or product only in favourable months", "every deal in writing, review accounts weekly",
                        "Wednesday is good for new client outreach and marketing", "keep a part of profits as separate savings"],
           "avoid_hi": [PLANET_AVOID[p][0] for p in weak[:3]] or ["उधार पर माल देना, बिना जाँच के साझेदारी"],
           "avoid_en": [PLANET_AVOID[p][1] for p in weak[:3]] or ["selling on credit, partnerships without checks"],
           "months": windows(["career", "money"]), "periods": periods(["career", "money"]), "upay": "business"}
    # promotion
    pl = [lord(10), lord(11), "Sun", "Saturn"]
    ps = sum(strength(p) for p in pl)
    sun_ok = strength("Sun") >= 0
    promo = {"title_hi": "प्रमोशन / पद बढ़ना", "title_en": "Promotion / rising in rank", "icon": "🏆",
             "verdict_hi": ("पद और ज़िम्मेदारी बढ़ने का अच्छा योग है; अनुकूल दशा में प्रमोशन जल्दी मिल सकता है।" if ps >= 3 else
                            "प्रमोशन मेहनत और धैर्य से मिलेगा; अपना काम दिखाना भी सीखें।" if ps >= 0 else
                            "प्रमोशन में देरी या राजनीति के संकेत; कौशल बढ़ाएँ और ज़रूरत पड़े तो बेहतर संस्था की ओर देखें।"),
             "verdict_en": ("A good yoga for rising in rank; in a supportive dasha promotion can come early." if ps >= 3 else
                            "Promotion comes through effort and patience; learn to show your work too." if ps >= 0 else
                            "Signs of delay or office politics; build skills and look at a better organisation if needed."),
             "ways_hi": [f"दशमेश {PLANETS_HI[lord(10)]} आपकी कुंडली में {ORD_HI(_p(chart, lord(10))['house'])} भाव में — काम के मामले " + LORD_IN[_p(chart, lord(10))["house"]][0],
                         "सूर्य (अधिकार का कारक) " + ("मज़बूत है — वरिष्ठ आपका सम्मान करते हैं; पहल करें।" if sun_ok else "कमज़ोर है — बॉस से संबंधों पर ख़ास ध्यान दें, अहंकार से बचें।"),
                         "शनि (सेवा और मेहनत का कारक) " + ("सहायक है — लगातार काम का फल मिलेगा।" if strength("Saturn") >= 0 else "दबाव देता है — समय की पाबंदी और अनुशासन से ही फल मिलेगा।")],
             "ways_en": [f"10th lord {lord(10)} in house {_p(chart, lord(10))['house']} — " + LORD_IN[_p(chart, lord(10))["house"]][1],
                         "Sun (authority) " + ("is strong — seniors respect you; take initiative." if sun_ok else "is weak — mind your ties with the boss, avoid ego."),
                         "Saturn (service) " + ("supports — steady work pays." if strength("Saturn") >= 0 else "presses — only punctuality and discipline pay.")],
             "steps_hi": ["अनुकूल महीने में अपनी उपलब्धियाँ लिखकर बॉस के सामने रखें", "रविवार सुबह सूर्य को जल — परंपरा में अधिकार-बल बढ़ाने वाला",
                          "नया कौशल या प्रमाणपत्र जोड़ें", "दफ़्तर की राजनीति से दूर, नतीजों पर ध्यान"],
             "steps_en": ["in a favourable month, present your achievements in writing", "water to the Sun on Sunday mornings — traditional for authority",
                          "add a new skill or certificate", "stay out of office politics, focus on results"],
             "avoid_hi": [PLANET_AVOID[p][0] for p in dict.fromkeys(pl) if strength(p) < 0][:3] or ["बॉस से बहस, आख़िरी समय में काम"],
             "avoid_en": [PLANET_AVOID[p][1] for p in dict.fromkeys(pl) if strength(p) < 0][:3] or ["arguing with the boss, last-minute work"],
             "months": windows(["career"]), "periods": periods(["career"]), "upay": "career"}
    job = {"title_hi": "नई नौकरी / नौकरी बदलना", "title_en": "New job / changing jobs", "icon": "🔁",
           "verdict_hi": reading_["career"]["verdict_hi"], "verdict_en": reading_["career"]["verdict_en"],
           "ways_hi": [f"{f['planet_hi']}: {f['hi']}" for f in B.profession(chart)["fields"]], "ways_en": [f"{f['planet']}: {f['en']}" for f in B.profession(chart)["fields"]],
           "steps_hi": ["अनुकूल महीनों में आवेदन और इंटरव्यू रखें", "नई नौकरी पक्की होने से पहले पुरानी न छोड़ें", "इंटरव्यू के दिन 'आज का मार्गदर्शन' में बॉस/इंटरव्यू वाला समय देखें"],
           "steps_en": ["apply and interview in favourable months", "don't leave the old job before the new one is confirmed", "on interview day check the boss/interview time in today's guide"],
           "avoid_hi": reading_["career"]["avoid_hi"] or ["ग़ुस्से में इस्तीफ़ा"], "avoid_en": reading_["career"]["avoid_en"] or ["resigning in anger"],
           "months": windows(["career"]), "periods": periods(["career"]), "upay": "career"}
    return {"business": biz, "promotion": promo, "job": job}


def guide(chart: dict, today: date, tz: str, lat: float, lon: float, base: dict, year_raw: list[dict]) -> dict:
    """Everything above, bundled for the prediction view."""
    month_ev = year_raw[0]["events"] if year_raw else []
    rd = reading(chart, base["promise"])
    months = []
    for m in year_raw:
        a = advice_for(m["events"])
        months.append({"year": m["year"], "month": m["month"], "focus": [e["key"] for e in m["events"] if e["good"]][:2],
                       "care": [e["key"] for e in m["events"] if not e["good"]][:2], **a})
    return {"reading": rd, "today": day_guide(chart, today, tz, lat, lon, month_ev), "week": week_guide(chart, today, tz, month_ev),
            "month_advice": advice_for(month_ev), "year_advice": months, "troubles": troubles(chart, base["life"], today),
            "goals": goals(chart, base["areas"], rd, today),
            "titles": {k: {"hi": v[0], "en": v[1]} for k, v in B.TITLE.items()},
            "lifespan_note_hi": "आयु या मृत्यु के बारे में भविष्यवाणी यहाँ नहीं दी जाती — परंपरा में भी इसे बताना वर्जित माना गया है और इससे अनावश्यक डर पैदा होता है। इसकी जगह सेहत के सावधानी-काल और अच्छी सेहत के समय बताए गए हैं।",
            "lifespan_note_en": "Lifespan or death is not predicted here — tradition itself forbids telling it and it only creates fear. Health care periods and good-health periods are shown instead."}
