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


def test_varga_yogini_varsha():
    r = handlers.bhavishya_from_payload({**B, "on": "2026-12-10"})
    assert any("नवांश (D9)" in w for w in r["promise"]["marriage"]["why_hi"])
    assert any("दशमांश (D10)" in w for w in r["promise"]["career"]["why_hi"])
    v = r["varsha"]
    assert v["year"] == 2026 and v["from"] <= "2026-12-10" and 1 <= v["muntha_house"] <= 12 and v["text_hi"]
    evs = [e for g in r["year"] for e in g["events"]] + [e for p in r["life"] for e in p["events"]]
    yg = [e for e in evs if e.get("yogini")]
    assert yg and all(any("योगिनी दशा" in w for w in e["why_hi"]) for e in yg)
    assert r["areas"]["marriage"]["muhurta"] == "marriage" and r["areas"]["health"]["muhurta"] is None


def test_family_and_feedback(tmp_path, monkeypatch):
    f = handlers.bhavishya_family_from_payload({"people": [{**B, "name": "A"}, {"name": "B", "date": "1993-11-02", "time": "06:10", "tz": "Asia/Kolkata", "lat": 28.6, "lon": 77.2}], "on": "2026-12-10"})
    assert [p["name"] for p in f["people"]] == ["A", "B"] and set(f["people"][0]["areas"]) == set(bhavishya.AREAS)
    import pytest
    with pytest.raises(handlers.BadRequest):
        handlers.bhavishya_family_from_payload({"people": []})
    from jyotish import access
    st = access.Store(str(tmp_path / "fb.db"))
    bhavishya.feedback_add(st, "career", True, "strong", "2026-12", True)
    bhavishya.feedback_add(st, "career", True, "strong", "2026-12", False)
    s = bhavishya.feedback_stats(st)
    assert s["votes"] == 2 and s["pct"] == 50 and s["rows"][0]["event"] == "career"
    with pytest.raises(handlers.BadRequest):
        handlers.bhavishya_feedback_from_payload({"key": "nope", "ym": "2026-12", "correct": True})
    with pytest.raises(handlers.BadRequest):
        handlers.bhavishya_feedback_stats_from_payload({}, {})


def test_regional_prediction_labels():
    import json
    from jyotish import notify, bhavishya_regional as br
    for lg in br.LANGS:
        assert len(br.TITLES[lg]) == 13 and len(br.GRADE[lg]) == 3 and len(br.LAB[lg]) == 9
    sub = {"lang": "gu", "tz": "Asia/Kolkata", "lat": 23.18, "lon": 79.99, "birth": json.dumps(B)}
    assert "આજે તમારા માટે" in notify.compose_daily(sub, date(2026, 12, 11))
    assert notify.compose_month_prediction(sub, date(2026, 12, 1)).startswith("🔮 *આ મહિને તમારા માટે*")


def test_life_guide_reading_today_troubles_goals():
    r = handlers.bhavishya_from_payload({**B, "on": "2026-12-11", "here_lat": 28.61, "here_lon": 77.2})
    g = r["guide"]
    m = g["reading"]["marriage"]
    assert m["paras_hi"][0].startswith("विवाह / रिश्ते के लिए कुंडली का सातवाँ भाव") and m["verdict_hi"] and m["do_hi"]
    assert set(g["reading"]) == set(bhavishya.AREAS)
    t = g["today"]
    assert len(t["activities"]) == 10 and all(a["verdict"] in ("good", "ok", "avoid") and a["why_hi"] for a in t["activities"])
    assert "दिशाशूल" in t["travel"]["text_hi"] and t["health_hi"]
    assert len(g["week"]) == 10 and len(g["year_advice"]) == 12
    tr = g["troubles"]
    assert tr and all(x["end"] >= "2026-12-11" and x["what_hi"] and x["do_hi"] for x in tr)
    assert any(x["event"] == "kantaka" and x["now"] for x in tr)          # Saturn in Pisces, 4th from a Dhanu Moon
    assert set(g["goals"]) == {"business", "promotion", "job"} and g["goals"]["business"]["ways_hi"]
    assert "मृत्यु" in g["lifespan_note_hi"]


def test_whatsapp_daily_has_activities():
    import json
    from jyotish import notify
    sub = {"lang": "hi", "tz": "Asia/Kolkata", "lat": 23.18, "lon": 79.99, "birth": json.dumps(B)}
    msg = notify.compose_personal_alerts(sub, date(2026, 12, 11))
    assert "आज अच्छा" in msg or "आज टालें" in msg
