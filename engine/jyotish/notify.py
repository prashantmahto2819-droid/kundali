"""WhatsApp daily updates through Vivid Relay (the user's own WhatsApp gateway).

Subscriptions live in the access SQLite store (table wa_subs). A subscriber gives a phone number, place, a delivery
time and what they want: the day's panchang (tithi with its end time and the next tithi, nakshatra, sunrise/sunset,
moonrise, Rahu kaal, special yogas, festivals), their own rashifal (Moon sign from their birth details), a vrat /
festival alert the day before (with the tithi window: when it begins and ends, so two-tithi days are clear), and a
weekly summary. Numbers are verified with a one-time code sent over WhatsApp. A worker thread (KUNDALI_NOTIFY=1)
checks every minute which subscribers are due in their own time zone and sends through
POST {RELAY_URL}/api/sessions/{RELAY_SESSION}/send with the Relay API key. Nothing predictive is sent: the texts are
the app's own tendency-level panchang and rashifal.
"""
from __future__ import annotations

import json
import os
import random
import re
import sqlite3
import threading
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from . import access, panchang_month, rashifal as rashifal_mod

SCHEMA = """
CREATE TABLE IF NOT EXISTS wa_subs(
  phone TEXT PRIMARY KEY, name TEXT, lang TEXT NOT NULL DEFAULT 'hi', tz TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  lat REAL NOT NULL, lon REAL NOT NULL, place TEXT,
  birth TEXT, moon_sign INTEGER, moon_sign_name TEXT,
  daily_time TEXT NOT NULL DEFAULT '06:30', want_panchang INTEGER NOT NULL DEFAULT 1, want_rashifal INTEGER NOT NULL DEFAULT 1,
  vrat_alert INTEGER NOT NULL DEFAULT 1, vrat_kinds TEXT NOT NULL DEFAULT 'festival,ekadashi,purnima,amavasya,pradosh',
  weekly INTEGER NOT NULL DEFAULT 1, weekly_day INTEGER NOT NULL DEFAULT 0, want_image INTEGER NOT NULL DEFAULT 1, last_monthly TEXT,
  verified INTEGER NOT NULL DEFAULT 0, code TEXT, code_expires TEXT, status TEXT NOT NULL DEFAULT 'active',
  user_id TEXT, created TEXT NOT NULL, last_daily TEXT, last_weekly TEXT, last_error TEXT
);
CREATE TABLE IF NOT EXISTS wa_log(id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT, kind TEXT, at TEXT, ok INTEGER, detail TEXT);
CREATE TABLE IF NOT EXISTS wa_broadcast(target TEXT PRIMARY KEY, label TEXT, lang TEXT NOT NULL DEFAULT 'hi', tz TEXT NOT NULL DEFAULT 'Asia/Kolkata', lat REAL NOT NULL DEFAULT 28.61, lon REAL NOT NULL DEFAULT 77.2,
  place TEXT, daily_time TEXT NOT NULL DEFAULT '06:00', want_image INTEGER NOT NULL DEFAULT 1, weekly INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, last_daily TEXT, last_weekly TEXT, last_error TEXT, created TEXT NOT NULL);
"""
KINDS_HI = {"festival": "त्योहार", "ekadashi": "एकादशी", "purnima": "पूर्णिमा", "amavasya": "अमावस्या", "pradosh": "प्रदोष", "chaturthi": "चतुर्थी",
            "shivaratri": "मासिक शिवरात्रि", "grahan": "ग्रहण", "regional": "क्षेत्रीय पर्व", "national": "राष्ट्रीय दिवस", "christian": "ईसाई पर्व", "islamic": "इस्लामी पर्व"}
_PHONE = re.compile(r"^\d{10,15}$")


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if len(digits) == 10:
        digits = "91" + digits                      # Indian number without country code
    if not _PHONE.match(digits):
        raise ValueError("phone must be 10 digits (India) or an international number with country code")
    return digits


# ---------------------------------------------------------------- store
class Subs:
    def __init__(self, store: access.Store):
        self._store = store
        self._db = store._db
        self._lock = store._lock
        with self._lock:
            self._db.executescript(SCHEMA)
            cols = {r[1] for r in self._db.execute("PRAGMA table_info(wa_subs)").fetchall()}
            if "want_image" not in cols:
                self._db.execute("ALTER TABLE wa_subs ADD COLUMN want_image INTEGER NOT NULL DEFAULT 1")
            if "last_monthly" not in cols:
                self._db.execute("ALTER TABLE wa_subs ADD COLUMN last_monthly TEXT")
            self._db.commit()

    def upsert(self, sub: dict) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock:
            old = self._db.execute("SELECT * FROM wa_subs WHERE phone=?", (sub["phone"],)).fetchone()
            row = dict(old) if old else {"created": now, "verified": 0, "status": "active"}
            row.update({k: v for k, v in sub.items() if v is not None})
            if old and old["verified"] and not sub.get("force_reverify"):
                row["verified"] = 1
            row.pop("force_reverify", None)
            cols = ["phone", "name", "lang", "tz", "lat", "lon", "place", "birth", "moon_sign", "moon_sign_name", "daily_time", "want_panchang", "want_rashifal",
                    "vrat_alert", "vrat_kinds", "weekly", "weekly_day", "want_image", "last_monthly", "verified", "code", "code_expires", "status", "user_id", "created", "last_daily", "last_weekly", "last_error"]
            vals = {c: row.get(c) for c in cols}
            self._db.execute(f"INSERT OR REPLACE INTO wa_subs({','.join(cols)}) VALUES ({','.join(':' + c for c in cols)})", vals)
            self._db.commit()
        return self.get(sub["phone"])

    def get(self, phone: str) -> dict | None:
        with self._lock:
            r = self._db.execute("SELECT * FROM wa_subs WHERE phone=?", (phone,)).fetchone()
        return dict(r) if r else None

    def set(self, phone: str, **fields):
        with self._lock:
            self._db.execute(f"UPDATE wa_subs SET {', '.join(f'{k}=:{k}' for k in fields)} WHERE phone=:phone", {**fields, "phone": phone})
            self._db.commit()

    def active(self) -> list[dict]:
        with self._lock:
            rows = self._db.execute("SELECT * FROM wa_subs WHERE verified=1 AND status='active'").fetchall()
        return [dict(r) for r in rows]

    # broadcast targets: a WhatsApp group JID (…@g.us), a channel JID (…@newsletter) or a plain number
    def broadcasts(self, only_active: bool = True) -> list[dict]:
        with self._lock:
            rows = self._db.execute("SELECT * FROM wa_broadcast" + (" WHERE active=1" if only_active else "") + " ORDER BY created").fetchall()
        return [dict(r) for r in rows]

    def upsert_broadcast(self, b: dict) -> dict:
        target = str(b.get("target") or "").strip()
        if not target or (not target.endswith(("@g.us", "@newsletter")) and not re.fullmatch(r"\d{10,15}", re.sub(r"\D", "", target))):
            raise ValueError("target must be a group JID (…@g.us), a channel JID (…@newsletter) or a phone number")
        if not target.endswith(("@g.us", "@newsletter")):
            target = normalize_phone(target)
        with self._lock:
            old = self._db.execute("SELECT * FROM wa_broadcast WHERE target=?", (target,)).fetchone()
            row = dict(old) if old else {"created": datetime.now(timezone.utc).isoformat(), "active": 1, "want_image": 1, "weekly": 1, "daily_time": "06:00", "lang": "hi", "tz": "Asia/Kolkata", "lat": 28.61, "lon": 77.2}
            for k in ("label", "lang", "tz", "lat", "lon", "place", "daily_time", "want_image", "weekly", "active"):
                if k in b and b[k] is not None:
                    row[k] = b[k]
            row["target"] = target
            cols = ["target", "label", "lang", "tz", "lat", "lon", "place", "daily_time", "want_image", "weekly", "active", "last_daily", "last_weekly", "last_error", "created"]
            self._db.execute(f"INSERT OR REPLACE INTO wa_broadcast({','.join(cols)}) VALUES ({','.join(':' + c for c in cols)})", {c: row.get(c) for c in cols})
            self._db.commit()
            return dict(self._db.execute("SELECT * FROM wa_broadcast WHERE target=?", (target,)).fetchone())

    def set_broadcast(self, target: str, **fields):
        with self._lock:
            self._db.execute(f"UPDATE wa_broadcast SET {', '.join(f'{k}=:{k}' for k in fields)} WHERE target=:target", {**fields, "target": target})
            self._db.commit()

    def delete_broadcast(self, target: str):
        with self._lock:
            self._db.execute("DELETE FROM wa_broadcast WHERE target=?", (target,))
            self._db.commit()

    def log(self, phone: str, kind: str, ok: bool, detail: str = ""):
        with self._lock:
            self._db.execute("INSERT INTO wa_log(phone, kind, at, ok, detail) VALUES (?,?,?,?,?)", (phone, kind, datetime.now(timezone.utc).isoformat(), int(ok), detail[:500]))
            self._db.commit()

    def recent_log(self, phone: str, n: int = 10) -> list[dict]:
        with self._lock:
            rows = self._db.execute("SELECT kind, at, ok, detail FROM wa_log WHERE phone=? ORDER BY id DESC LIMIT ?", (phone, n)).fetchall()
        return [dict(r) for r in rows]


_subs: Subs | None = None


def subs() -> Subs:
    global _subs
    if _subs is None:
        _subs = Subs(access.default_store())
    return _subs


# ---------------------------------------------------------------- relay
def relay_config() -> dict:
    return {"url": os.environ.get("RELAY_URL", "").rstrip("/"), "key": os.environ.get("RELAY_API_KEY", ""), "session": os.environ.get("RELAY_SESSION", "")}


def relay_ready() -> bool:
    c = relay_config()
    return bool(c["url"] and c["key"] and c["session"])


def send_whatsapp(phone: str, text: str, image_png: bytes | None = None, extra: dict | None = None) -> dict:
    """POST to Vivid Relay (text; image with caption; or interactive `extra` such as {"list": …} / {"buttons": …}). Never raises."""
    import base64
    c = relay_config()
    if not relay_ready():
        return {"ok": False, "detail": "relay not configured (RELAY_URL, RELAY_API_KEY, RELAY_SESSION)"}
    payload = {"to": phone, "text": text, "preview": False}
    if image_png:
        payload["media"] = {"type": "image", "base64": base64.b64encode(image_png).decode(), "mimetype": "image/png", "filename": "panchang.png"}
    if extra:
        payload.update(extra)
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(f"{c['url']}/api/sessions/{c['session']}/send", data=body, method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {c['key']}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
            return {"ok": bool(data.get("ok", True)), "detail": json.dumps(data)[:300]}
    except urllib.error.HTTPError as exc:
        try:
            detail = exc.read().decode("utf-8")[:300]
        except Exception:
            detail = str(exc)
        return {"ok": False, "detail": f"HTTP {exc.code}: {detail}"}
    except Exception as exc:
        return {"ok": False, "detail": f"{type(exc).__name__}: {exc}"}


# ---------------------------------------------------------------- composing
def _day(sub: dict, d: date) -> dict | None:
    m = panchang_month.month(d.year, d.month, sub["lat"], sub["lon"], sub["tz"], only_day=d.day)
    return m["days"][0] if m["days"] else None


def _next_tithi_name(t_number: int, hi: bool) -> str:
    from .constants import TITHI_HI, TITHI_NAMES
    n = t_number % 30 + 1                         # 1..30, the tithi after t_number
    name = "Purnima" if n == 15 else "Amavasya" if n == 30 else TITHI_NAMES[(n - 1) % 15]
    paksha = ("शुक्ल" if hi else "Shukla") if n <= 15 else ("कृष्ण" if hi else "Krishna")
    return f"{paksha} {TITHI_HI[name] if hi else name}"


def _tithi_window(sub: dict, d: date, hi: bool) -> str:
    """'कृष्ण चतुर्दशी सूर्योदय से 12:32 तक, फिर अमावस्या (कल 10:15 तक)' — the tithi running at sunrise with its start and end."""
    today = _day(sub, d); yday = _day(sub, d - timedelta(days=1))
    if not today:
        return ""
    prev_lbl = (d - timedelta(days=1)).strftime("%d-%m"); next_lbl = (d + timedelta(days=1)).strftime("%d-%m")
    start = (yday["tithi_ends"] + ("" if yday["tithi_ends_next_day"] else f" ({prev_lbl})")) if yday and yday["tithi_ends"] else ("सूर्योदय से पहले" if hi else "before sunrise")
    end = (today["tithi_ends"] or "—") + (f" ({next_lbl})" if today["tithi_ends_next_day"] else "")
    cur = f'{today["paksha_hi"]} {today["tithi_hi"]}' if hi else f'{today["paksha"]} {today["tithi"]}'
    nxt = _next_tithi_name(today["tithi_number"], hi)
    return (f"{cur}: {start} से {end} तक, फिर {nxt}" if hi else f"{cur}: from {start} to {end}, then {nxt}")


def compose_daily_regional(sub: dict, d: date, day: dict) -> str:
    """Compact panchang in Telugu / Kannada / Marathi / Gujarati / Bengali / Tamil / Malayalam, with festival names kept in Hindi."""
    from . import regional
    r = regional.localize_day(day, sub["lang"])
    lb = r["labels"]
    L = [f'🌅 *{lb["panchang"]}* — {d.strftime("%d-%m-%Y")}, {r["vara_loc"]}' + (f' ({sub["place"]})' if sub.get("place") else "")]
    L.append(f'{lb["masa"]}: {r.get("masa_amanta_loc") or r["masa_amanta"]} · {lb["paksha"]}: {r["paksha_loc"]}')
    L.append(f'{lb["tithi"]}: {r["tithi_loc"]} ({day["tithi_ends"] or "—"}{"+" if day["tithi_ends_next_day"] else ""} {lb["until"]})')
    L.append(f'{lb["nakshatra"]}: {r.get("nakshatra_loc", day["nakshatra"])} ({day["nakshatra_ends"] or "—"}{"+" if day["nakshatra_ends_next_day"] else ""} {lb["until"]}) · {lb["yoga"]}: {r.get("yoga_loc", day["yoga"])} · {lb["karana"]}: {r["karana_loc"]}')
    L.append(f'☀️ {lb["sunrise"]} {day["sunrise"]} · {lb["sunset"]} {day["sunset"]} · 🌙 {lb["moonrise"]} {day["moonrise"] or "—"} · {lb["moon_sign"]} {r.get("moon_sign_loc", day["moon_sign"])}')
    rk = day.get("rahu_kaal"); ab = day.get("abhijit")
    L.append(f'⏳ {lb["rahu_kaal"]} {rk["start"] + "–" + rk["end"] if rk else "—"} · {lb["abhijit"]} {ab["start"] + "–" + ab["end"] if ab else "—"}')
    if day.get("varjyam") or day.get("amrit_kalam"):
        L.append(f'{lb["varjyam"]}: ' + (", ".join(f'{w["start"]}–{w["end"]}' for w in day.get("varjyam") or []) or "—") + (f' · {lb["amrit_kalam"]}: {day["amrit_kalam"]["start"]}–{day["amrit_kalam"]["end"]}' if day.get("amrit_kalam") else ""))
    ev = [x for x in day["events"] if x["kind"] in ("grahan", "festival", "ekadashi", "purnima", "amavasya", "pradosh", "national", "regional")]
    if ev:
        L.append("🪔 " + ", ".join(x["name_hi"] for x in ev))
    if sub.get("birth"):
        try:
            from .handlers import chart_from_payload
            from . import bhavishya, bhavishya_regional as br
            birth = json.loads(sub["birth"]) if isinstance(sub["birth"], str) else sub["birth"]
            L.append(br.day_line(bhavishya.day_view(chart_from_payload({**birth, "dasha_level": 3}), d, sub["tz"]), sub["lang"]))
        except Exception:
            pass
    L.append("")
    L.append("_STOP_")
    return "\n".join(L)


def daily_card(sub: dict, d: date) -> bytes | None:
    """PNG panchang card for the subscriber's day (None when images are off or no font)."""
    if not sub.get("want_image", 1):
        return None
    try:
        from . import card
        if not card.font_available():
            return None
        day = _day(sub, d)
        if not day:
            return None
        biz = {"name": os.environ.get("KUNDALI_BRAND_NAME", ""), "tagline": os.environ.get("KUNDALI_BRAND_TAGLINE", ""), "website": os.environ.get("KUNDALI_SITE_URL", "https://kundali.vividbrandify.com").replace("https://", "")}
        return card.render_panchang_card(day, d, sub.get("place") or "", "en" if sub.get("lang") == "en" else "hi", biz)
    except Exception:
        return None


def compose_daily(sub: dict, d: date) -> str:
    hi = sub.get("lang", "hi") != "en"
    day = _day(sub, d)
    if not day:
        return ""
    if sub.get("lang") in ("te", "kn", "mr", "gu", "bn", "ta", "ml"):
        return compose_daily_regional(sub, d, day)
    L = []
    L.append(("🌅 *आज का पंचांग* — " if hi else "🌅 *Today's panchang* — ") + f'{d.strftime("%d-%m-%Y")}, {day["vara_hi"] if hi else day["vara"]}' + (f' ({sub["place"]})' if sub.get("place") else ""))
    if sub.get("want_panchang", 1):
        L.append(f'{"मास" if hi else "Month"}: {day["masa_purnimanta_hi"] if hi else day["masa_purnimanta"]} ({"पूर्णिमांत" if hi else "purnimanta"}) · {"वि.सं." if hi else "V.S."} {day["vikram_samvat"]}')
        L.append(("तिथि: " if hi else "Tithi: ") + _tithi_window(sub, d, hi))
        L.append(f'{"नक्षत्र" if hi else "Nakshatra"}: {day["nakshatra_hi"] if hi else day["nakshatra"]} ({("" if hi else "until ") + (day["nakshatra_ends"] or "—") + ("+" if day["nakshatra_ends_next_day"] else "") + (" तक" if hi else "")}) · {"योग" if hi else "Yoga"}: {day["yoga_hi"] if hi else day["yoga"]} · {"करण" if hi else "Karana"}: {day["karana_hi"] if hi else day["karana"]}')
        L.append(f'☀️ {day["sunrise"]} – {day["sunset"]} · 🌙 {"चंद्रोदय" if hi else "moonrise"} {day["moonrise"] or "—"} · {"चंद्र राशि" if hi else "Moon sign"} {day["moon_sign_hi"] if hi else day["moon_sign"]}')
        rk = day.get("rahu_kaal"); ab = day.get("abhijit")
        L.append(f'⏳ {"राहु काल" if hi else "Rahu kaal"} {rk["start"] + "–" + rk["end"] if rk else "—"} · {"अभिजित" if hi else "Abhijit"} {ab["start"] + "–" + ab["end"] if ab else "—"} · {"दिशाशूल" if hi else "Disha shool"} {day["disha_shool_hi"] if hi else day["disha_shool"]}')
        if day.get("special"):
            L.append("✨ " + " · ".join(x["hi"] if hi else x["en"] for x in day["special"]))
        ev = [x for x in day["events"] if x["kind"] in ("grahan", "festival", "ekadashi", "purnima", "amavasya", "pradosh", "chaturthi", "shivaratri", "national", "regional")]
        if ev:
            L.append(("🪔 आज: " if hi else "🪔 Today: ") + ", ".join(x["name_hi"] if hi else x["name_en"] for x in ev))
    if sub.get("want_rashifal", 1) and sub.get("moon_sign") is not None:
        try:
            r = rashifal_mod.rashifal(d.isoformat(), sub["tz"], "daily")
            s = r["signs"][int(sub["moon_sign"])]
            top = [p for p in s["planets"] if p["planet"] in ("Moon", "Jupiter", "Saturn")]
            L.append("")
            L.append((f'🔮 *आपका राशिफल ({s["sign_name_hi"]})*: {s["grade_hi"]} {s["score"]}/100 — {s["summary_hi"]}' if hi else
                      f'🔮 *Your rashifal ({s["sign_name"]})*: {s["grade_en"]} {s["score"]}/100 — {s["summary_en"]}'))
            for p in top:
                txt = (p["text_hi"] if hi else p["text_en"]).split(": ", 1)[-1]
                L.append(f'• {p["planet_hi"] if hi else p["planet"]}: {txt}')
            L.append(("शुभ रंग " if hi else "Lucky colour ") + (r["lucky_colour_hi"] if hi else r["lucky_colour"]) + (" · शुभ अंक " if hi else " · lucky number ") + str(r["lucky_number"]))
        except Exception:
            pass
    if sub.get("birth"):
        try:
            personal = compose_personal_alerts(sub, d)
            if personal:
                L.append("")
                L.append(personal)
        except Exception:
            pass
        if os.environ.get("AI_WA_SUMMARY", "0") in ("1", "true", "yes"):
            try:
                line = compose_ai_line(sub, d)
                if line:
                    L.append("")
                    L.append(("💡 *आज के लिए एक बात*: " if hi else "💡 *One thought for today*: ") + line)
            except Exception:
                pass
    if sub.get("birth"):
        try:
            bday = compose_birthday(sub, d, day)
            if bday:
                L.append("")
                L.append(bday)
        except Exception:
            pass
    if sub.get("vrat_alert", 1):
        alert = compose_alert(sub, d + timedelta(days=1), prefix=True)
        if alert:
            L.append("")
            L.append(alert)
    if sub.get("want_panchang", 1):
        try:
            L.append("")
            L.append(term_of_day(d, hi))
        except Exception:
            L.pop()
    L.append("")
    L.append("_" + ("पंचांग: लाहिड़ी अयनांश, सूर्योदय-कालीन तिथि; राशिफल प्रवृत्ति-संकेत है। बंद करने के लिए STOP लिखें।" if hi else
                    "Panchang: Lahiri ayanamsa, tithi at sunrise; the rashifal is a tendency pointer. Reply STOP to unsubscribe.") + "_")
    return "\n".join(L)


_TERMS: list | None = None


def term_of_day(d: date, hi: bool) -> str:
    """One glossary term per day (same for everyone that day) — a small learning line at the end of the daily message."""
    global _TERMS
    if _TERMS is None:
        from pathlib import Path
        _TERMS = json.loads((Path(__file__).resolve().parents[2] / "data" / "knowledge" / "glossary.json").read_text("utf-8"))["terms"]
    t = _TERMS[d.toordinal() % len(_TERMS)]
    return (f"📖 *आज का शब्द — {t['hi']}*: {t['definition_hi']}" if hi else f"📖 *Term of the day — {t['en']}*: {t['definition_en']}")


def compose_birthday(sub: dict, d: date, day: dict) -> str:
    """On the Gregorian birthday: greeting + the new varshaphal's headline; on the janma-tithi (same lunar month & tithi): a tithi-birthday note."""
    hi = sub.get("lang", "hi") != "en"
    birth = json.loads(sub["birth"]) if isinstance(sub["birth"], str) else sub["birth"]
    bd = date.fromisoformat(birth["date"])
    out = []
    if (d.month, d.day) == (bd.month, bd.day):
        age = d.year - bd.year
        try:
            from .handlers import varshaphal_from_payload
            v = varshaphal_from_payload({**birth, "year": d.year})
            t = v.get("tajika") or {}
            head = (f"वर्ष-लग्न {v['lagna']['sign_name_hi']}, मुंथा भाव {v['muntha']['house']}, वर्षेश {t.get('varshesha_hi', '—')}" if hi else
                    f"year lagna {v['lagna']['sign_name']}, Muntha in house {v['muntha']['house']}, Varshesha {t.get('varshesha', '—')}")
        except Exception:
            head = ""
        out.append((f"🎂 *जन्मदिन की शुभकामनाएँ!* आज आप {age} वर्ष के हुए। नया वर्षफल: {head}। पूरा वर्षफल ऐप के 'वर्षफल' उप-टैब में।" if hi else
                    f"🎂 *Happy birthday!* You turn {age} today. New varshaphal: {head}. Full varshaphal in the app's 'Varshaphal' sub-tab.") if head else
                   (f"🎂 *जन्मदिन की शुभकामनाएँ!* आज आप {age} वर्ष के हुए।" if hi else f"🎂 *Happy birthday!* You turn {age} today."))
    # tithi birthday: natal lunar month (purnimanta) and tithi match today
    try:
        bday_row = panchang_month.month(bd.year, bd.month, float(birth.get("lat", sub["lat"])), float(birth.get("lon", sub["lon"])), birth.get("tz", sub["tz"]), only_day=bd.day)["days"]
        if bday_row and bday_row[0]["masa_purnimanta"] == day["masa_purnimanta"] and bday_row[0]["tithi_number"] == day["tithi_number"] and (d.month, d.day) != (bd.month, bd.day):
            out.append((f"🪔 आज आपका *तिथि-जन्मदिन* है ({day['masa_purnimanta_hi']} {day['paksha_hi']} {day['tithi_hi']}) — परंपरा में इस दिन इष्ट-पूजन और दान शुभ माने जाते हैं।" if hi else
                        f"🪔 Today is your *tithi birthday* ({day['masa_purnimanta']} {day['paksha']} {day['tithi']}) — tradition favours worship and charity on this day."))
    except Exception:
        pass
    return "\n".join(out)


def compose_ai_line(sub: dict, d: date) -> str:
    """One warm, non-predictive sentence for the day from the subscriber's rashifal + alerts (AI_WA_SUMMARY=1; costs one model call)."""
    from . import llm, rashifal as rf
    if not llm.available() or sub.get("moon_sign") is None:
        return ""
    hi = sub.get("lang", "hi") != "en"
    r = rf.rashifal(d.isoformat(), sub["tz"], "daily")["signs"][int(sub["moon_sign"])]
    facts = (r["summary_hi"] if hi else r["summary_en"]) + " " + " ".join((p["text_hi"] if hi else p["text_en"]) for p in r["planets"][:4])
    try:
        alerts_txt = compose_personal_alerts(sub, d)
    except Exception:
        alerts_txt = ""
    system = ("एक ज्योतिष ऐप के WhatsApp संदेश के लिए सिर्फ़ एक वाक्य (≤ 25 शब्द) हिंदी में लिखिए: आज की प्रवृत्ति से एक व्यावहारिक, सकारात्मक सुझाव। कोई भविष्यवाणी, कोई डर, कोई ग्रह-नाम दोहराव नहीं। केवल वाक्य।" if hi else
              "Write ONE sentence (≤ 25 words) in English for an astrology app's WhatsApp message: a practical, positive suggestion drawn from today's tendencies. No prediction, no fear, no planet names. Only the sentence.")
    res = llm.complete(system, [{"role": "user", "content": facts + "\n" + alerts_txt}], max_tokens=80)
    return res["text"].strip().strip('"')


def compose_personal_alerts(sub: dict, d: date) -> str:
    """Dasha / transit changes for the subscriber's own chart: today's, and the coming week's."""
    from .handlers import chart_from_payload
    from . import alerts as alerts_mod
    hi = sub.get("lang", "hi") != "en"
    birth = json.loads(sub["birth"]) if isinstance(sub["birth"], str) else sub["birth"]
    ch = chart_from_payload(birth)
    a = alerts_mod.alerts(ch, d, sub["tz"])
    L = []
    try:
        pd = alerts_mod.personal_day(ch, d, sub["tz"])
        L.append("📊 " + (pd["text_hi"] if hi else pd["text_en"]))
    except Exception:
        pass
    try:
        from . import bhavishya
        ch3 = chart_from_payload({**birth, "dasha_level": 3})
        dv = bhavishya.day_view(ch3, d, sub["tz"])
        L.append(("🔮 आज आपके लिए: " if hi else "🔮 For you today: ") + (dv["text_hi"] if hi else dv["text_en"]) + (" — अच्छा: " if hi else " — good for: ") + (dv["for_hi"] if hi else dv["for_en"]))
        from . import jeevan
        mev = bhavishya.month_view(ch3, d, sub["tz"])["events"]
        acts, _, _ = jeevan._act_scores(ch3, d, sub["tz"], mev)
        good = [jeevan.ACTS[k][0 if hi else 1] for k, v in sorted(acts.items(), key=lambda kv: -kv[1]["score"]) if v["verdict"] == "good"][:3]
        bad = [jeevan.ACTS[k][0 if hi else 1] for k, v in acts.items() if v["verdict"] == "avoid"][:3]
        if good:
            L.append(("✅ आज अच्छा: " if hi else "✅ Good today: ") + ", ".join(good))
        if bad:
            L.append(("⛔ आज टालें: " if hi else "⛔ Avoid today: ") + ", ".join(bad))
    except Exception:
        pass
    for ev in a["today"]:
        L.append("🔔 " + (ev["hi"] if hi else ev["en"]))
    up = [ev for ev in a["upcoming"] if ev["kind"] in ("dasha", "sadesati", "ashtama") or ev.get("planet") in ("Jupiter", "Saturn", "Rahu")]
    for ev in up[:3]:
        L.append(("📌 " + f'{ev["date"][8:10]}-{ev["date"][5:7]} से: ' if hi else "📌 " + f'From {ev["date"][8:10]}-{ev["date"][5:7]}: ') + (ev["hi"] if hi else ev["en"]))
    if not L:
        return ""
    return ("*आपकी कुंडली में*\n" if hi else "*In your chart*\n") + "\n".join(L)


def compose_alert(sub: dict, d: date, prefix: bool = False) -> str:
    """Vrat / festival alert for date d (normally tomorrow) with the tithi window."""
    hi = sub.get("lang", "hi") != "en"
    kinds = set((sub.get("vrat_kinds") or "festival,ekadashi,purnima,amavasya,pradosh").split(","))
    day = _day(sub, d)
    if not day:
        return ""
    ev = [x for x in day["events"] if x["kind"] in kinds]
    if not ev:
        return ""
    names = ", ".join(x["name_hi"] if hi else x["name_en"] for x in ev)
    head = (("📿 *कल* " if hi else "📿 *Tomorrow* ") if prefix else "📿 ") + f'({d.strftime("%d-%m-%Y")}, {day["vara_hi"] if hi else day["vara"]}): ' + names
    window = _tithi_window(sub, d, hi)
    lines = [head, ("तिथि " if hi else "Tithi ") + window, f'☀️ {"सूर्योदय" if hi else "sunrise"} {day["sunrise"]} · {"सूर्यास्त" if hi else "sunset"} {day["sunset"]} · 🌙 {"चंद्रोदय" if hi else "moonrise"} {day["moonrise"] or "—"}']
    if any(x["kind"] == "ekadashi" for x in ev):
        nxt = _day(sub, d + timedelta(days=1))
        if nxt:
            lines.append((f'पारण: अगले दिन सूर्योदय {nxt["sunrise"]} के बाद, द्वादशी {nxt["tithi_ends"] or "—"} तक' if hi else f'Parana: after sunrise {nxt["sunrise"]} the next day, Dwadashi until {nxt["tithi_ends"] or "—"}')
                         if nxt["tithi_number"] in (12, 27) else (f'पारण: अगले दिन सूर्योदय {nxt["sunrise"]} के बाद' if hi else f'Parana: after sunrise {nxt["sunrise"]} the next day'))
    if any(x["kind"] == "pradosh" for x in ev):
        lines.append(("प्रदोष काल: सूर्यास्त " + day["sunset"] + " से लगभग 2 घंटे 24 मिनट") if hi else ("Pradosha: about 2 h 24 min from sunset " + day["sunset"]))
    return "\n".join(lines)


def compose_monthly(sub: dict, d: date) -> str:
    """Month digest sent on the 1st: all vrats/festivals/eclipses of the month, the month's ekadashis, and sankranti."""
    hi = sub.get("lang", "hi") != "en"
    kinds = set((sub.get("vrat_kinds") or "festival,ekadashi,purnima,amavasya,pradosh").split(",")) | {"festival", "national", "grahan"}
    m = panchang_month.month(d.year, d.month, sub["lat"], sub["lon"], sub["tz"])
    MON = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"] if hi else ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    L = [("📆 *इस महीने के व्रत-पर्व* — " if hi else "📆 *This month's vrats and festivals* — ") + f"{MON[d.month - 1]} {d.year}" + (f' ({sub["place"]})' if sub.get("place") else "")]
    for row in m["days"]:
        ev = [e for e in row["events"] if e["kind"] in kinds]
        if ev:
            L.append(f'• {row["date"][8:10]} {row["vara_hi"][:2] if hi else row["vara"][:3]}: ' + ", ".join(e["name_hi"] if hi else e["name_en"] for e in ev))
        if row.get("sankranti"):
            L.append(f'• {row["date"][8:10]}: ' + (f'{row.get("sankranti_sign_hi", row["sun_sign_hi"])} संक्रांति' if hi else f'{row.get("sankranti_sign", row["sun_sign"])} sankranti'))
    if m.get("muhurta"):
        good = [x for x in m["muhurta"] if x.get("activity") in ("marriage", "griha_pravesh", "vehicle")]
        if good:
            L.append("")
            L.append("✅ " + ("इस माह के मुहूर्त (संक्षेप): " if hi else "Muhurtas this month (brief): "))
            for x in good[:3]:
                L.append(f'  {x["activity_hi"] if hi else x["activity_en"]}: ' + ", ".join(str(dd["day"]) for dd in x["dates"][:8]))
    if sub.get("birth"):
        try:
            p = compose_month_prediction(sub, d)
            if p:
                L.append("")
                L.append(p)
        except Exception:
            pass
    L.append("")
    L.append("_" + ("पूरा मासिक पंचांग और मुहूर्त ऐप के कैलेंडर में। बंद करने के लिए STOP लिखें।" if hi else "Full monthly panchang and muhurtas in the app's calendar. Reply STOP to unsubscribe.") + "_")
    return "\n".join(L)


def compose_month_prediction(sub: dict, d: date) -> str:
    """The subscriber's own month: dasha, likely events (from the prediction engine) and best/care days of the coming week."""
    from .handlers import chart_from_payload
    from . import bhavishya
    hi = sub.get("lang", "hi") != "en"
    birth = json.loads(sub["birth"]) if isinstance(sub["birth"], str) else sub["birth"]
    ch = chart_from_payload({**birth, "dasha_level": 3})
    m = bhavishya.month_view(ch, d, sub["tz"])
    if sub.get("lang") in ("te", "kn", "mr", "gu", "bn", "ta", "ml"):
        from . import bhavishya_regional as br
        return br.month_block(m, sub["lang"])
    L = [("🔮 *इस माह आपके लिए*" if hi else "🔮 *Your month ahead*") + " (" + ("दशा " if hi else "dasha ") + " › ".join(x["lord_hi"] if hi else x["lord"] for x in m["dasha"]) + ")"]
    for e in m["events"][:3]:
        L.append(("✅ " if e["good"] else "⚠️ ") + (e["title_hi"] if hi else e["title_en"]) + ": " + (e["text_hi"] if hi else e["text_en"]))
    if not m["events"]:
        L.append("सामान्य, स्थिर महीना — कोई बड़ा घटना-संकेत नहीं।" if hi else "A steady month — no major event signal.")
    if m.get("sade_sati") and m["sade_sati"].get("active"):
        L.append("🪐 साढ़ेसाती चल रही है — धैर्य और अनुशासन रखें।" if hi else "🪐 Sade Sati is running — patience and discipline.")
    return "\n".join(L)


def compose_weekly(sub: dict, d: date) -> str:
    hi = sub.get("lang", "hi") != "en"
    kinds = set((sub.get("vrat_kinds") or "festival,ekadashi,purnima,amavasya,pradosh").split(",")) | {"festival", "national", "grahan"}
    L = [("📅 *इस सप्ताह के व्रत-पर्व* " if hi else "📅 *This week's vrats and festivals* ") + f'({d.strftime("%d-%m")} – {(d + timedelta(days=6)).strftime("%d-%m-%Y")})']
    any_ev = False
    for i in range(7):
        x = d + timedelta(days=i)
        day = _day(sub, x)
        if not day:
            continue
        ev = [e for e in day["events"] if e["kind"] in kinds]
        if ev:
            any_ev = True
            L.append(f'• {x.strftime("%d-%m")} {day["vara_hi"] if hi else day["vara"]}: ' + ", ".join(e["name_hi"] if hi else e["name_en"] for e in ev)
                     + f' ({day["paksha_hi"] if hi else day["paksha"]} {day["tithi_hi"] if hi else day["tithi"]} {("" if hi else "until ") + (day["tithi_ends"] or "") + ("+" if day["tithi_ends_next_day"] else "") + (" तक" if hi else "")})')
    if not any_ev:
        L.append("इस सप्ताह कोई चुना हुआ व्रत-पर्व नहीं।" if hi else "No selected vrat or festival this week.")
    L.append("")
    L.append("_" + ("हर दिन का विवरण सुबह के संदेश में। बंद करने के लिए STOP लिखें।" if hi else "Daily details come in the morning message. Reply STOP to unsubscribe.") + "_")
    return "\n".join(L)


# ---------------------------------------------------------------- subscription flow
def moon_sign_from_birth(birth: dict) -> tuple[int | None, str | None]:
    try:
        from .handlers import chart_from_payload
        ch = chart_from_payload(birth)
        moon = next(p for p in ch["planets"] if p["name"] == "Moon")
        return int(moon["sign"]), moon.get("sign_name_hi") or moon.get("sign_name")
    except Exception:
        return None, None


def start_subscription(payload: dict) -> dict:
    phone = normalize_phone(payload.get("phone"))
    recent = [l for l in subs().recent_log(phone, 10) if l["kind"] == "code" and l["at"] > (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()]
    if len(recent) >= 3:
        raise ValueError("too many codes sent to this number in the last hour; try later")
    tz = str(payload.get("tz") or "Asia/Kolkata"); ZoneInfo(tz)
    lat, lon = float(payload.get("lat", 28.61)), float(payload.get("lon", 77.2))
    daily_time = str(payload.get("daily_time") or "06:30")
    if not re.fullmatch(r"\d{2}:\d{2}", daily_time):
        raise ValueError("daily_time must be HH:MM")
    kinds = [k for k in str(payload.get("vrat_kinds") or "festival,ekadashi,purnima,amavasya,pradosh").split(",") if k in KINDS_HI]
    birth = payload.get("birth") if isinstance(payload.get("birth"), dict) else None
    moon_sign, moon_name = moon_sign_from_birth(birth) if birth else (None, None)
    code = f"{random.randint(0, 999999):06d}"
    sub = {"phone": phone, "name": str(payload.get("name") or "")[:60], "lang": payload.get("lang") if payload.get("lang") in ("en", "te", "kn", "mr", "gu", "bn", "ta", "ml") else "hi", "tz": tz, "lat": lat, "lon": lon,
           "place": str(payload.get("place") or "")[:80], "birth": json.dumps(birth, ensure_ascii=False) if birth else None, "moon_sign": moon_sign, "moon_sign_name": moon_name,
           "daily_time": daily_time, "want_panchang": int(bool(payload.get("want_panchang", True))), "want_rashifal": int(bool(payload.get("want_rashifal", True)) and moon_sign is not None),
           "vrat_alert": int(bool(payload.get("vrat_alert", True))), "vrat_kinds": ",".join(kinds), "weekly": int(bool(payload.get("weekly", True))), "weekly_day": int(payload.get("weekly_day", 0)) % 7,
           "want_image": int(bool(payload.get("want_image", True))),
           "code": code, "code_expires": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat(), "status": "active", "user_id": payload.get("user_id"), "force_reverify": True, "verified": 0}
    saved = subs().upsert(sub)
    hi = saved["lang"] != "en"
    text = (f"कुंडली ऐप: आपका सत्यापन कोड *{code}* है (15 मिनट तक मान्य)। रोज़ {daily_time} बजे पंचांग/राशिफल पाने के लिए ऐप में यह कोड डालिए।" if hi else
            f"Kundali app: your verification code is *{code}* (valid 15 minutes). Enter it in the app to receive the panchang/rashifal daily at {daily_time}.")
    sent = send_whatsapp(phone, text)
    subs().log(phone, "code", sent["ok"], sent["detail"])
    return {"phone": phone, "sent": sent["ok"], "detail": None if sent["ok"] else sent["detail"], "relay_ready": relay_ready(), "moon_sign_name": moon_name}


def verify(payload: dict) -> dict:
    phone = normalize_phone(payload.get("phone"))
    sub = subs().get(phone)
    if not sub or not sub.get("code"):
        raise ValueError("no pending verification for this number")
    if datetime.fromisoformat(sub["code_expires"]) < datetime.now(timezone.utc):
        raise ValueError("code expired; request a new one")
    if str(payload.get("code") or "").strip() != sub["code"]:
        raise ValueError("wrong code")
    subs().set(phone, verified=1, code=None, code_expires=None, status="active")
    sub = subs().get(phone)
    today = datetime.now(ZoneInfo(sub["tz"])).date()
    text = compose_daily(sub, today)
    img = daily_card(sub, today)
    try:
        sent = send_whatsapp(phone, text, img) if img else send_whatsapp(phone, text)
    except TypeError:
        sent = send_whatsapp(phone, text)
    if img and not sent["ok"]:
        sent = send_whatsapp(phone, text)
    subs().log(phone, "welcome", sent["ok"], sent["detail"])
    if sent["ok"]:
        subs().set(phone, last_daily=today.isoformat())
    return {"phone": phone, "verified": True, "welcome_sent": sent["ok"], "detail": None if sent["ok"] else sent["detail"]}


def unsubscribe(payload: dict) -> dict:
    phone = normalize_phone(payload.get("phone"))
    sub = subs().get(phone)
    if not sub:
        raise ValueError("number not found")
    subs().set(phone, status="stopped")
    return {"phone": phone, "status": "stopped"}


def status(payload: dict) -> dict:
    phone = normalize_phone(payload.get("phone"))
    sub = subs().get(phone)
    if not sub:
        return {"phone": phone, "exists": False}
    pub = {k: sub[k] for k in ("phone", "name", "lang", "tz", "place", "daily_time", "want_panchang", "want_rashifal", "vrat_alert", "vrat_kinds", "weekly", "weekly_day", "verified", "status", "moon_sign_name", "last_daily", "last_weekly")}
    return {**pub, "exists": True, "log": subs().recent_log(phone, 5)}


def preview(payload: dict) -> dict:
    """What the subscriber would receive today (no sending)."""
    tz = str(payload.get("tz") or "Asia/Kolkata"); ZoneInfo(tz)
    birth = payload.get("birth") if isinstance(payload.get("birth"), dict) else None
    moon_sign, moon_name = moon_sign_from_birth(birth) if birth else (None, None)
    kinds = [k for k in str(payload.get("vrat_kinds") or "festival,ekadashi,purnima,amavasya,pradosh").split(",") if k in KINDS_HI]
    sub = {"lang": payload.get("lang") if payload.get("lang") in ("en", "te", "kn", "mr", "gu", "bn", "ta", "ml") else "hi", "tz": tz, "lat": float(payload.get("lat", 28.61)), "lon": float(payload.get("lon", 77.2)), "place": payload.get("place") or "",
           "moon_sign": moon_sign, "want_panchang": payload.get("want_panchang", True), "want_rashifal": payload.get("want_rashifal", True), "vrat_alert": payload.get("vrat_alert", True), "vrat_kinds": ",".join(kinds)}
    d = date.fromisoformat(payload["date"]) if payload.get("date") else datetime.now(ZoneInfo(tz)).date()
    return {"daily": compose_daily(sub, d), "weekly": compose_weekly(sub, d), "moon_sign_name": moon_name, "relay_ready": relay_ready()}


# ---------------------------------------------------------------- worker
def due_now(sub: dict, now_utc: datetime) -> list[str]:
    """Which messages are due for this subscriber at this instant: 'daily' and/or 'weekly'."""
    local = now_utc.astimezone(ZoneInfo(sub["tz"]))
    hh, mm = (int(x) for x in sub["daily_time"].split(":"))
    due = []
    if (local.hour, local.minute) >= (hh, mm) and sub.get("last_daily") != local.date().isoformat():
        due.append("daily")
    if sub.get("weekly") and local.weekday() == (int(sub.get("weekly_day", 0)) - 1) % 7 and (local.hour, local.minute) >= (hh, mm) and sub.get("last_weekly") != local.date().isoformat():
        due.append("weekly")
    if sub.get("weekly") and local.day == 1 and (local.hour, local.minute) >= (hh, mm) and (sub.get("last_monthly") or "") != local.date().isoformat():
        due.append("monthly")
    return due


def run_once(now_utc: datetime | None = None, sender=send_whatsapp) -> list[dict]:
    now_utc = now_utc or datetime.now(timezone.utc)
    results = []
    for sub in subs().active():
        for kind in due_now(sub, now_utc):
            local_day = now_utc.astimezone(ZoneInfo(sub["tz"])).date()
            text = compose_daily(sub, local_day) if kind == "daily" else compose_weekly(sub, local_day) if kind == "weekly" else compose_monthly(sub, local_day)
            img = daily_card(sub, local_day) if kind == "daily" else None
            try:
                res = sender(sub["phone"], text, img) if (text and img) else (sender(sub["phone"], text) if text else {"ok": False, "detail": "empty message"})
            except TypeError:                          # senders that take (phone, text) only
                res = sender(sub["phone"], text)
            if img and not res["ok"]:                  # media failed (size/relay) → fall back to text only
                res = sender(sub["phone"], text)
            subs().log(sub["phone"], kind, res["ok"], res["detail"])
            if res["ok"]:
                subs().set(sub["phone"], **{{"daily": "last_daily", "weekly": "last_weekly", "monthly": "last_monthly"}[kind]: local_day.isoformat()}, last_error=None)
            else:
                subs().set(sub["phone"], last_error=res["detail"])
            results.append({"phone": sub["phone"], "kind": kind, **res})
    # group / channel broadcasts: the plain panchang (no personal parts), at the target's own time
    for b in subs().broadcasts():
        pseudo = {**b, "phone": b["target"], "want_panchang": 1, "want_rashifal": 0, "vrat_alert": 1, "vrat_kinds": "grahan,festival,ekadashi,purnima,amavasya,pradosh", "moon_sign": None, "birth": None, "weekly_day": 0, "verified": 1, "status": "active"}
        for kind in due_now(pseudo, now_utc):
            local_day = now_utc.astimezone(ZoneInfo(b["tz"])).date()
            text = (compose_daily(pseudo, local_day) if kind == "daily" else compose_weekly(pseudo, local_day) if kind == "weekly" else compose_monthly(pseudo, local_day)).replace("बंद करने के लिए STOP लिखें।", "").replace("Reply STOP to unsubscribe.", "").replace("_STOP_", "").rstrip()
            img = daily_card(pseudo, local_day) if kind == "daily" else None
            try:
                res = sender(b["target"], text, img) if (text and img) else (sender(b["target"], text) if text else {"ok": False, "detail": "empty message"})
            except TypeError:
                res = sender(b["target"], text)
            if img and not res["ok"]:
                res = sender(b["target"], text)
            subs().log(b["target"], "broadcast_" + kind, res["ok"], res["detail"])
            if kind != "monthly":
                subs().set_broadcast(b["target"], **({("last_daily" if kind == "daily" else "last_weekly"): local_day.isoformat(), "last_error": None} if res["ok"] else {"last_error": res["detail"]}))
            else:
                subs().set_broadcast(b["target"], last_weekly=local_day.isoformat())
            results.append({"phone": b["target"], "kind": "broadcast_" + kind, **res})
    return results


def start_worker(interval: int = 60, wa: bool = True, push: bool = False) -> threading.Thread:
    def loop():
        while True:
            if wa:
                try:
                    run_once()
                except Exception as exc:          # keep the worker alive
                    print("notify worker error:", exc, flush=True)
            if push:
                try:
                    from . import webpush
                    webpush.run_once()
                except Exception as exc:
                    print("push worker error:", exc, flush=True)
            time.sleep(interval)
    t = threading.Thread(target=loop, name="kundali-notify", daemon=True)
    t.start()
    return t
