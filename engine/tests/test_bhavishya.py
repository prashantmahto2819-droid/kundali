from datetime import date

from jyotish import bhavishya, handlers

B = {"date": "1990-05-15", "time": "10:30", "tz": "Asia/Kolkata", "lat": 23.18, "lon": 79.99}


def test_prediction_views_shape():
    r = handlers.bhavishya_from_payload({**B, "on": "2026-12-10"})
    assert r["today"]["date"] == "2026-12-10" and len(r["week"]) == 7 and r["week_best"] and r["week_care"]
    assert len(r["month"]["transits"]) == 4 and r["month"]["dasha"]
    months = sum((g["to"][0] - g["from"][0]) * 12 + g["to"][1] - g["from"][1] + 1 for g in r["year"])
    assert months == 12
    assert r["life"] and all(p["start"] < p["end"] for p in r["life"]) and r["life"][-1]["age_to"] <= 57
    for e in [e for g in r["year"] for e in g["events"]] + [e for p in r["life"] for e in p["events"]]:
        assert e["key"] in bhavishya.EVENTS and e["level"] in ("strong", "likely") and e["why_hi"] and e["text_hi"]
    assert "पक्की भविष्यवाणी नहीं" in r["note_hi"]


def test_event_rules():
    c = handlers.chart_from_payload({**B, "dasha_level": 3})
    # Karka lagna: Saturn owns the 7th; with Jupiter and Saturn both touching the 7th the marriage event fires in a Saturn period
    from jyotish.transit import positions_at
    from datetime import datetime, timezone
    pos = {"Jupiter": {"sign": 9}, "Saturn": {"sign": 9}}          # both in Makara = 7th from Karka lagna
    e = bhavishya.score_event("marriage", c, ["Saturn", "Venus"], pos, 30)
    assert e and e["level"] == "strong" and any("दोहरा गोचर" in w for w in e["why_hi"])
    assert bhavishya.score_event("marriage", c, ["Saturn", "Venus"], pos, 70) is None          # outside the age window
    assert bhavishya.score_event("education", c, ["Mercury", "Jupiter"], pos, 45) is None
    assert bhavishya.score_event("marriage", c, ["Sun", "Moon"], {"Jupiter": {"sign": 0}, "Saturn": {"sign": 0}}, 30) is None   # no dasha link → nothing
    d = bhavishya.day_view(c, date(2026, 12, 10), "Asia/Kolkata")
    assert 1 <= d["moon_house"] <= 12 and d["grade"] in ("good", "mixed", "care") and d["text_hi"]


def test_organised_view_areas_health_profession():
    r = handlers.bhavishya_from_payload({**B, "on": "2026-12-10"})
    assert set(r["areas"]) == set(bhavishya.AREAS) and set(r["promise"]) == set(bhavishya.AREAS)
    for a, v in r["areas"].items():
        assert v["promise"]["band"] in ("strong", "medium", "effort") and v["title_hi"] and v["icon"]
        assert all(e["level"] in ("strong", "likely") for e in v["good_months"] + v["care_months"])
    assert r["summary"] and len(r["summary"]) <= 8 and r["summary"][0]["good"]
    h = r["health"]
    assert h["vitality"] in ("strong", "medium", "care") and len(h["watch"]) == 2 and "डॉक्टर" in h["note_hi"]
    assert all(p["habit_hi"] and p["area_hi"] for p in h["planets"])
    # Karka lagna → 10th is Mesha, lord Mars
    assert r["profession"]["lord"] == "Mars" and r["profession"]["fields"][0]["planet"] == "Mars"


def test_whatsapp_personal_prediction_lines():
    import json
    from jyotish import notify
    sub = {"lang": "hi", "tz": "Asia/Kolkata", "lat": 23.18, "lon": 79.99, "birth": json.dumps(B)}
    assert "आज आपके लिए" in notify.compose_personal_alerts(sub, date(2026, 12, 10))
    m = notify.compose_month_prediction(sub, date(2026, 12, 1))
    assert m.startswith("🔮 *इस माह आपके लिए*") and "दशा" in m
