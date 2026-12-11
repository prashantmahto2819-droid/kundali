# Feature list (as built) — कुंडली super-app

All interpretations are tendency-level and marked `review_status: draft` until a scholar reviews them (`docs/REVIEW.md`). Calculations use NASA JPL DE440s (Skyfield) in production and an analytic backend in tests; Lahiri ayanamsa, whole-sign houses, mean node.

## कुंडली (chart)
- Birth chart with 9 planets, lagna, 16 vargas (D1–D60), Sripati bhava chalit, dignities, combustion, retrogression, planetary war, aspects, friendships.
- Vimshottari dasha to 3 levels with the running chain; year overlay (dasha × Saturn/Jupiter double transit per year of life); life timeline with themes.
- 70 yogas: classical (Gajakesari, Budhaditya, Chandra yogas, Viparita, Parivartana, Dhana, Raja…), Pancha Mahapurusha, 32 Nabhasa pattern yogas, conjunction yogas.
- Shadbala (six-fold strength) complete, Ashtakavarga with reductions, gochara from the Moon with vedha, Sade Sati lifetime windows (1900–2100), transit calendar (ingresses, retrogrades).
- Varshaphal (solar return) with muntha; Tajika layer: panchavargiya bala, panchadhikaris & varshesha, 12 sahams, mudda dasha, ithasala/ishrafa aspects, 12 Tajika yogas.
- KP (Placidus cusps, sub/sub-sub lords, significators, ruling planets, horary 1–249), Jaimini (chara karakas, arudha padas, karakamsa, chara dasha), Lal Kitab (fixed chart, pakka ghar, 120-year varshphal table, upay).
- Birth-time sensitivity and rectification aid (constant-signature stretches, event scoring by dasha lords).
- Panchang of the birth day (tithi, nakshatra, yoga, karana, sunrise conventions, moonrise/moonset, Rahu kaal, Yamaganda, Gulika, Abhijit, choghadiya, hora), printed patri page (ghata chakra, name syllables).
- Printable reports (Hindi/English), saved people (Supabase login), share links, PWA.

## मिलान (matching)
Ashtakoota 36 points with nadi/bhakoot/gana parihara, Mangal dosha with cancellations, both charts' notes.

## मुहूर्त (muhurta)
- Day table: sunrise/sunset (two conventions), moonrise/moonset, Rahu kaal, Yamaganda, Gulika, Abhijit, choghadiya (day/night), **hora** (24 planetary hours), Vedic weekday.
- Muhurta finder for 13 activities (general, marriage, griha pravesh, bhoomi pujan, property, vehicle, business, travel, education, mundan, namakaran, annaprashan, upanayana): tithi, nakshatra, yoga, Bhadra, weekday, preferred months; period blocks (Kharmas, Chaturmas, Holashtak, adhika masa, Pitru paksha, Jupiter/Venus combust); tarabala/chandrabala from a chart.
- **Lagna table and lagna shuddhi** per day (Jamitra, Ashtama, 12th malefic, lagna lord, Moon, Mars-8/Venus-6, fixed/dual, bride/groom rashi relation) + bride/groom chandrabala and tarabala.
- **Festival and vrat calendar** per year and place: 32 festivals, Ekadashis (named), Purnima/Amavasya, Pradosh, Vinayaka/Sankashti Chaturthi, Masik Shivaratri, adhika masa; regional festivals (Pongal, Lohri, Baisakhi, Tamil/Bengali/Malayalam new year, Onam, Karthigai Deepam, Durga Puja, Kali Puja, Nuakhai, Raja, Varalakshmi, Ugadi, Pola, Jitiya…), national days, Easter/Good Friday/Christmas, Islamic observances by crescent-visibility estimate.
- **Rashifal** daily/weekly/monthly for the 12 Moon signs from the gochara rules (score, summary, per-planet text, lucky colour/number).

## AI (optional, multi-provider)
Chat grounded in the asker's chart, the rule/glossary corpus and today's panchang; providers Gemini / Groq / OpenRouter (DeepSeek etc.) / Ollama / DeepSeek / OpenAI / Anthropic / any OpenAI-compatible, tried in order with fallback; per-user daily quota; retrieval answer when no provider. Palm photo → the model fills the 16-feature checklist, the app interprets. The WhatsApp bot answers free-text questions through the same chain.

## Kundali image card
Shareable PNG of the birth chart (North or South style) with lagna, Moon sign/nakshatra, Sun sign, running dasha, yogas and branding — "कुंडली कार्ड साझा करें" on the summary, `POST /v1/chart/card.png`, and sent as an image by the WhatsApp bot's कुंडली command.

## Panchang image card
Shareable 1080×1350 PNG of the day's panchang (Pillow, Devanagari shaping) — "कार्ड साझा करें" on the Today tab (Web Share / download), `GET /v1/panchang/card.png`, and sent with the WhatsApp daily message as an image with the text as caption (per-subscriber toggle; falls back to text if media fails). Footer branding from `KUNDALI_BRAND_NAME/TAGLINE`.

## Dashakoota matching (South Indian)
Ten kootas (Dina, Gana, Mahendra, Stree Deergha, Yoni, Rasi, Rasyadhipati, Vasya, Rajju, Vedha) out of 36 alongside Ashtakoota; same-rajju and nakshatra-vedha flagged as blockers.

## Personal day score and year table
Transits scored against the natal Ashtakavarga (each planet's BAV bindus in its transit sign, SAV, chandra-bala, tara-bala) → a daily personal score line (Today card, WhatsApp); `/v1/chart/year_ahead` month-by-month table of Jupiter/Saturn/Rahu/Mars/Sun with house-from-Moon, bindus, MD/AD and change dates.

## Owner admin panel
`/admin.html` (admin key): KPIs, WhatsApp subscribers and logs, bot inbox, astrologers and consultation threads, wallet top-ups, AI providers/usage, rule extraction, festival overrides — edits persist on the data volume.

## AI tools (on the same provider chain)
AI summary of a chart / match / varshaphal (from computed facts only); calendar-studio month lines, festival notes and tagline; AI quiz on any topic grounded in the glossary/rules; astrologer's first-draft reply in a consultation thread; admin rule extraction from classical text to draft JSON; one daily AI line in the WhatsApp message (opt-in); semantic (embedding) search blended into keyword ranking when `data/embeddings.json` exists; UI translation packs via `tools/ai_translate.py` with a language dropdown.

## Consultation with astrologers
Astrologer profiles (admin), request → WhatsApp ping → in-app thread (+ WhatsApp copy of replies) → close & rate; wallet ledger with manual UPI top-ups; free by default (`KUNDALI_PAID`).

## Eclipses at a place
Local first/maximum/last contact, totality, magnitude, visibility (body above horizon) and the traditional **sutak** window (12 h solar / 9 h lunar; none for penumbral) for the chosen place — on the Today tab and the festival list.

## Outer planets and true node
Uranus, Neptune, Pluto shown separately (not used in dasha/yoga/strength); mean or true Rahu-Ketu selectable.

## Nadi (Bhrigu Nandi Nadi)
Planet-karaka reading (jeeva, karma, spouse, shadow planets), Saturn-based profession field, Jupiter transit year-clock, nadi kuta and nadi-amsha.

## Regional languages
Panchang vocabulary and labels in Telugu, Kannada, Marathi, Gujarati, Bengali (Today tab selector, `lang=` on `/v1/panchang/day`, WhatsApp daily message in the subscriber's language).

## Doshas and remedy pointers
Kaal Sarp (full/partial, 12 types by Rahu's house, direction), Pitru dosha indications (Sun/Moon with the nodes, 9th house and lord), Mangal dosha from Lagna/Moon/Venus with the classical cancellations and the 2nd-house (South) note, Sade Sati status; remedy pointers: gemstone of the lagna lord plus friendly 5th/9th lords (day, finger, planets to avoid), rudraksha mukhi, Ishta Devata from the karakamsa's 12th (Jaimini), lagna-lord mantra. All labelled draft/convention.

## Dasha systems
Vimshottari (up to 3 levels, pratyantars), **Yogini** (36-year cycle, 8 yoginis with antardashas and running period), Jaimini Chara dasha, Tajika mudda dasha (varshaphal).

## Ayanamsa options
Lahiri (Chitrapaksha, default), Raman, Krishnamurti (KP), Yukteshwar — selectable in the kundali form and API (`ayanamsa`).

## Chart views
Lagna, **Chandra kundali** and **Surya kundali** views of D1 (houses counted from the Moon or the Sun), in North or South Indian style.

## Almanac extras (Today tab, panchang month, calendar)
Varjyam, Amrit Kalam, Dur Muhurtam, Anandadi yoga (27), Ravi Pushya / Guru Pushya, Ravi yoga, Tripushkara / Dwipushkara (alongside Sarvartha/Amrita Siddhi, Gand Mool, Panchak, Bhadra); running-muhurta indicator with minutes left; **eclipses** (solar/lunar, from the syzygies and node distance; visibility not computed) as `grahan` events in the festival calendar, WhatsApp lists and the Today tab.

## Baby-name syllables
Nakshatra-pada syllable (avakahada) with seed name suggestions (boys/girls) from `data/knowledge/baby_names.json`.

## Personal alerts (dasha & transit changes)
Every chart carries `alerts`: today's changes for that chart — mahadasha/antardasha start, Sun/Mercury/Venus/Mars/Jupiter/Saturn/Rahu sign ingress with the house from the natal Moon and the gochara tendency text, Sade Sati / Ashtama Shani start, phase change or end, retrograde/direct stations — plus the week ahead. Shown in "आज क्या ख़ास है" and in the subscriber's daily WhatsApp message ("आपकी कुंडली में").

## Chart styles
North Indian (diamond) and South Indian (fixed 4×4, lagna marked with a diagonal) for D1, vargas, matching and the printed reports; the choice is remembered per browser.

## Festival overrides
`data/overrides/festivals_<year>.json` (add / move / remove) patches the computed calendar for government holidays or a local panchang's differing date; applied everywhere (calendar, panchang month, WhatsApp, Today tab).

## Navigation
Five sections — **आज** (home: today's panchang tiles, today's and tomorrow's vrats with tithi windows, good/bad hours incl. good choghadiya, rashifal for all 12 signs, quick links), **मेरी कुंडली** (kundali, matching, saved charts), **पंचांग-मुहूर्त** (muhurta, calendar studio), **अन्य विद्याएँ** (tarot, vastu, palm, prashna), **सीखिए-पूछिए** (lessons, ask). Each section's pages appear as a second row; on phones the sections form a bottom bar. The Today tab has its own city picker (remembered), and its panchang/rashifal calls are cached by the service worker so it opens offline with the last data. The app shell is served no-cache and the service worker reloads once when a new build takes over.

## WhatsApp daily updates (Vivid Relay)
Free subscription from the Kundali tab: a 6-digit code over WhatsApp verifies the number; then every day at the chosen time (subscriber's own time zone and place) a message with the panchang — weekday, month, **the tithi window** (from when to when, and which tithi follows, so two-tithi days are explicit), nakshatra end, sunrise/sunset/moonrise, Rahu kaal, Abhijit, disha shool, special yogas, today's vrats/festivals — the subscriber's own daily rashifal (Moon sign from the chart), and a **day-before alert** for tomorrow's vrat/festival with its tithi start/end, sunrise/sunset, Ekadashi parana and Pradosha window; a **weekly list** on the chosen weekday. Kinds are selectable (festival, Ekadashi, Purnima, Amavasya, Pradosh, Chaturthi, Masik Shivaratri, regional, national). Hindi or English. Sending goes through the owner's Vivid Relay gateway (`RELAY_URL`, `RELAY_API_KEY`, `RELAY_SESSION`, `KUNDALI_NOTIFY=1`); Relay's STOP keyword and the card's "बंद करें" both opt out.

## Tarot, prashna, term of the day, announcements
Bot: *टैरो* (one card for the day, stable per number/day) or *टैरो <प्रश्न>* (three cards); *प्रश्न 108 नौकरी* (KP horary verdict with reasons). The daily WhatsApp message ends with a glossary term of the day. Admin: paced announcement to all active subscribers (optional language filter, test-send first).

## More bot commands
*पंचांग 25-12-2026 इंदौर* / *पंचांग कल*, *दीपावली कब है* (next dates with tithi), *वर्षफल [जन्म-विवरण] [वर्ष]*, *अंक 15-05-1990 Name* (moolank, bhagyank, personal year, name number, Lo Shu gaps), *मिलान वर | वधू* (Ashtakoota + Dashakoota + manglik). Admin: subscribers CSV export. Today tab: next 30 days' vrats/festivals.

## Monthly digest and richer bot commands
On the 1st of each month subscribers (and broadcast targets) get the month's vrats/festivals/eclipses, sankranti and brief muhurta dates. Bot: *साप्ताहिक/मासिक राशिफल [राशि]*; *मुहूर्त विवाह* marks each date with the sender's own chandrabala/tarabala and best lagna window when birth details are saved.

## Birthday messages and group/channel broadcasts
Subscribers with birth details get a birthday greeting with the new varshaphal's headline, and a tithi-birthday note on the natal lunar month + tithi. Admin-configured broadcast targets (WhatsApp group `…@g.us`, channel `…@newsletter`, or a number) receive the plain daily panchang (+ image card) and the weekly list at their own time/place/language.

## WhatsApp bot (two-way)
Message the business number: **पंचांग** [city], **राशिफल** [sign] (all 12 or one in detail), **कुंडली** DD-MM-YYYY HH:MM city (lagna, Moon sign/nakshatra, running dasha, link to the full chart), **व्रत** (this week), **मुहूर्त** विवाह/गृह प्रवेश/वाहन/यात्रा/व्यापार… (best dates with good hours), **शुरू**/**बंद**, **मदद**; Hindi or English, 242 Indian cities by Hindi/English name. Webhook `/v1/notify/webhook` verified with Relay's HMAC signature, retries de-duplicated. Settings entirely over WhatsApp: *शहर इंदौर*, *समय 07:00*, *जन्म 15-05-1990 10:30 जबलपुर* (adds the personal rashifal and alerts), *भाषा telugu*, *सेटिंग* (summary). Interactive: the menu is a tap-to-open WhatsApp list (पंचांग, राशिफल, व्रत, मुहूर्त, सब्सक्राइब), rashifal offers a 12-sign picker; button/list replies are handled as commands, with plain-text fallback.

## कैलेंडर (calendar design studio)
Monthly panchang data (tithi/nakshatra/yoga/karana end times, both month systems, Vikram/Shaka/Gujarati samvat, Tamil/Bengali/Malayalam months, special yogas, planetary ingresses, muhurta dates). Print-ready pages: 6 templates (classic, modern, poster, full panchang almanac, two and three months per page), cover page, yearly auspicious-dates page, monthly rashifal page; 8 palettes or custom colours, 3 font pairings, 5 backgrounds, top/bottom/side advertisement bands, logo, hero images, notes/holidays, saved designs, print/PDF and HTML download.

## प्रश्न (prashna), पूछिए (ask), सीखिए (learn)
KP horary with 1–249 numbers; retrieval-based Q&A over the app's own knowledge (rules, glossary, yogas, palm marks) with guardrails; ten lessons, 54-term glossary, generated quizzes.

## टैरो, वास्तु, हस्तरेखा, अंक
Tarot (78 cards, 3 spreads), numerology (moolank, bhagyank, name numbers, Lo Shu), vastu (room × 8 directions, and from a floor plan: PDF/DXF/image upload, 16-zone degree wheel, 81-pada mandala, map), palmistry (guided checklist, and photo tracing with measured lines, marks, counted lines).

## होम पेज और मेरा डैशबोर्ड (Home page & personal dashboard)
- New app header (logo, light/dark theme toggle saved per browser, language switch, install) and a full site footer with links to every tool.
- **Home** (default tab): time-of-day greeting, hero with quick 4-field kundali form (fills the main form, builds the chart, saves the person to "My people"), today-at-a-glance tiles (day/V.S., tithi with end time, nakshatra, sunrise·sunset·moonrise, Rahu kaal + Abhijit, next festival), 15 feature cards that jump to the right tab/sub-tab, rashifal picker for all 12 signs (score ring, Moon/Jupiter/Saturn notes, lucky colour/number), WhatsApp join band, trust cards, FAQ.
- **My dashboard**: family profiles stored only in this browser (add form with relation, add current chart, import from account when signed in); per person: identity chips (lagna, Moon sign, nakshatra-pada, Sun sign, name syllable), today's personal score (Ashtakavarga) and rashifal, running Vimshottari MD/AD/PD with progress bars and Yogini dasha, Sade Sati/Ashtama Shani, Mangal/Kaal Sarp/Pitru dosha chips, yogas, birthday countdown + varshaphal link, six-month timeline of dasha and transit changes, and actions (open full chart, share card, WhatsApp updates for this person, delete).
- API: `POST /v1/dashboard` (birth payload → all of the above in one call).
- Fully translated to English; works on phone (2-column cards, bottom nav) and desktop.

## Animated home and page design (2026-11-14)
- Cosmic hero: twinkling star field, shooting star, shimmering headline, count-up stats, and a **live sky wheel** — the nine grahas where they are right now (sidereal, Lahiri; `GET /v1/sky`, cached 5 min), 12 signs and 27 nakshatra ticks, slowly turning rings, planets popping in with pulsing halos and a tooltip (sign, degree, nakshatra, retrograde).
- Quick kundali strip overlapping the hero; **day-cycle card**: sunrise→sunset arc with the Sun's current position, Rahu kaal and Abhijit segments, % of day gone, time to sunset/sunrise.
- Every tool page has an animated page header (icon, title, one-line purpose); cards reveal on scroll; tab changes fade in; feature cards lift on hover. All motion is off under `prefers-reduced-motion`.
- Baby-name suggestions and the name syllable are romanized in English mode (`jyotish/translit.py`).
- Phone fixes: wide tables scroll inside their card; chart-style buttons wrap.
- Frontend restructured: `web/index.html` is markup only; styles in `web/assets/app.css`, script in `web/assets/app.js` (cache-busted with the git SHA at Docker build).

## Sync, search pages, Play Store readiness (2026-11-20)
- **Family profiles sync**: when signed in, "मेरे लोग" sync two-way with the account (server `people` table, new `rel` column): local-only profiles are uploaded, profiles saved on another phone are pulled, deletions propagate. Fixed the old "import from account" button, which read the wrong fields.
- **Search pages** (server-rendered, no JS): `/panchang` + 24 city pages, `/rashifal` + 12 sign pages (daily/weekly/monthly), `/tyohar` and `/tyohar/<year>` (all vrats/festivals by month) + one page per major festival with that day's tithi window, sunrise, Rahu kaal, Abhijit and previous/next year dates; JSON-LD (Breadcrumb, Article, Event), canonical/OG tags, `sitemap.xml`, `robots.txt`. Linked from the app footer.
- **Play Store**: manifest with id, shortcuts (panchang, dashboard, matching, rashifal), categories and store screenshots; deep links `/#t-today`, `/#t-dash`, `/#wa`; `/.well-known/assetlinks.json` from `TWA_PACKAGE`/`TWA_SHA256`. Steps in docs/PLAY-STORE.md.

## Tamil & Malayalam, legal pages, what's new (2026-11-20)
- Panchang term packs for **Tamil (ta)** and **Malayalam (ml)**: signs, weekdays, tithis, pakshas, 27 nakshatras (local names), yogas, karanas, months, labels — in the Today tab, `/v1/panchang/day?lang=`, WhatsApp daily message and bot ("भाषा tamil / malayalam").
- `/privacy` (privacy policy, Hindi + English) and `/terms` — needed for the Play Store listing; contact from `KUNDALI_CONTACT_EMAIL`.
- "नया क्या है" bell in the header with a red dot until the latest update has been seen.

## Browser push and calendar feed (2026-11-21)
- **Daily panchang notification without WhatsApp** (Web Push): card on Home — pick a time, allow notifications; every morning the phone/desktop shows tithi with end time, nakshatra, Rahu kaal, today's and tomorrow's vrats for the Today-tab city. "Send one now" test and turn-off buttons. Works in Android Chrome, desktop browsers and iPhone home-screen apps (iOS 16.4+).
  Server: `jyotish/webpush.py` — VAPID (RFC 8292) + aes128gcm encryption (RFC 8291, verified against the RFC's Appendix A test vector); keys from `VAPID_PRIVATE_KEY` or generated once into `vapid.json` beside the DB; table `push_subs`; sent by the notify worker (runs unless `KUNDALI_PUSH=0`), expired endpoints removed. API: `GET /v1/push/key`, `POST /v1/push/subscribe|unsubscribe|test`.
- **Festival calendar feed**: `/tyohar/<year>.ics` (all vrats/festivals as all-day events, refreshes weekly) with "Google Calendar में जोड़ें", iPhone/Outlook (webcal) and download buttons on the year page.
- **Right-now strip** on Home's day card (`GET /v1/now`): running choghadiya and hora with minutes left, next good choghadiya, and a red "Rahu kaal now" / green "Abhijit now" flag; refreshed every minute.
- Push notifications include the Moon-sign rashifal score of the active dashboard profile.
- **Muhurta → calendar**: every muhurta day and every auspicious lagna slot has "📅 Google · iPhone/Outlook" links (timed event in UTC from the place's time zone, 30-minute reminder in the .ics).
- **Regional janma patrika**: report language picker (9 languages); for mr/gu/bn/te/kn/ta/ml the report opens with a one-page patrika in that language (birth details, birth panchang, north-style chart, nine grahas with sign/degree/nakshatra-pada/house, running dasha), followed by the detailed Hindi report.
- **Regional matching page**: the matching report (same 9-language picker) opens with a regional page — both people (lagna, Moon sign, nakshatra-pada, Mangal dosha), the Ashtakoota table with bars, total and total after parihara.

## Reorganised navigation and sections (2026-11-21, after comparing AstroSage, Drik Panchang and Co-Star)
- Five clear sections (bottom bar on phones): **होम** (Home, My dashboard) · **पंचांग** (Today's panchang, Muhurta, Calendar studio) · **कुंडली** (Kundali, Matching, Prashna, My charts) · **विद्याएँ** (Tarot, Vastu, Palmistry) · **सहायता** (Astrologer, AI, Learn).
- Home shows **"आज आपके लिए"** for the active family profile (personal day score ring, next transit/dasha change, Moon sign · nakshatra, running dasha, Sade Sati / birthday chips) — or an invitation to add a profile. Cached per day.
- Today's panchang gains sticky jump chips and Drik-style **choghadiya (day/night) and hora tables** with the running slot highlighted and a countdown, refreshed every minute (`/v1/now?tables=1`).

## उपाय, राशि रत्न, रत्न शॉप (2026-11-21)
- **Remedies by problem** (`/v1/upay`, tab "उपाय व रत्न"): 17 problems (career, business, marriage delay, married life, health, studies, children, court case, debt, stress, foreign, property, enemies, Sade Sati, Mangal dosha, Kaal Sarp, Pitru). With the chart on screen (or the active family profile) the plan picks the relevant house lords and karakas that are debilitated, in the 6th/8th/12th, with Rahu/Ketu/Saturn or running their dasha; for each: beej mantra + japa count, day, daan, deity/stotra, colour, conduct, rudraksha, and a gemstone only when that planet is a lagna/5th/9th lord (never the 6th/8th/12th lord). Problem-specific traditional practices and a "see a professional" note for health/legal/money. Without a chart: general plan by karakas and Moon sign. DRAFT, scholar review pending.
- **Rashi ratna** (`/v1/ratna`, `/ratna` public page): stones by lagna (lagna, 5th, 9th lords) with stones to avoid, stone by Moon sign, substitutes, metal, finger, day, how to wear, table for all 12 signs.
- **Gem shop** (tab "रत्न शॉप", header cart): catalogue managed in admin.html → दुकान (products with category, planet, price per ratti/carat/piece, min/max/step, stock, origin, certificate, photos), browser cart, checkout with UPI deep link (KUNDALI_UPI_ID) or cash on delivery, owner WhatsApp alert, order tracking by order id + phone, admin order status (paid → packed → shipped → delivered) with UPI reference / tracking number. Remedy and ratna cards link to the shop filtered by planet. No payment gateway (orders are verified by the owner).
- Kundali results show a strip with dosha flags and buttons to remedies, gemstones and the shop.
- **WhatsApp bot**: `उपाय नौकरी` / `upay marriage` (from saved or given birth details, else Moon sign), `रत्न [राशि]` / `ratna mesh` (by lagna or sign, with stones to avoid), `शॉप` (top items + link); menu list has Remedies and Lucky gemstone.
- **Shop**: changing an order's status in admin sends the customer a WhatsApp message (paid, packed, shipped with tracking, delivered, cancelled).
- **Family matching on the dashboard**: pick another family profile, mark groom/bride, see the 36-guna total, band, Mangal dosha for both and koota bars; open the full matching in one tap.
- **Shop pages for Google**: `/shop` (all products) and `/shop/<id>` (photos, price per unit, planet, origin, certificate, stock, Product JSON-LD with offer), in the sitemap; product cards link to them.
- **My orders**: orders placed from the browser are listed in the shop with a live progress bar (new → paid → packed → shipped → delivered), tracking number and items.
- **Verified reviews**: only customers whose order is delivered can rate (1–5) and review each item, once per order (first name only shown); admin can hide reviews; ratings show on product cards and product pages (with AggregateRating/Review JSON-LD only from these real reviews).
- **Invoice / receipt**: printable HTML (print → PDF) for paid orders from "मेरे ऑर्डर" and from admin; with `KUNDALI_SHOP_GSTIN` it is a tax invoice — per-item HSN and GST rate (set in admin, prices are tax-inclusive), taxable value, CGST+SGST within the seller's state or IGST otherwise (buyer state from PIN code); without it a plain receipt.

## भविष्यफल — likely events (2026-12-10)
- `POST /v1/bhavishya` and a "🔮 भविष्यफल" view (kundali sub-tab, button on the result strip, and "आगे क्या होगा" on each dashboard profile) with five tabs: **today** (Moon from natal Moon + tara-bala: what the day is good for), **this week** (7 day cards, best day and care day), **this month** (Sun/Mars/Mercury/Venus transits from the Moon, running MD›AD›PD, the month's event signals), **12 months** (spans merged where nothing changes; only new events get full cards, continuing ones are chips), **next 20 years** by antardasha with age ranges.
- 13 event types (marriage/relationship, job/career, money, expenses, home/vehicle/property, children, studies, travel/abroad, health care, disputes/debt, luck/father, sudden change, siblings/courage). An event needs the Mahadasha or Antardasha lord to own, occupy or aspect its house; Jupiter/Saturn transits over the house (from lagna or Moon) raise it, the double transit marks "strong". Good vs effortful wording comes from the functional nature and dignity of the connected lords. Every event shows "why". Age windows (e.g. studies to 30, children 21–45). Health is only "take care"; nothing predicts death or serious illness. DRAFT.

- **Organised view (2026-12-10b)**: tabs सारांश · आज व सप्ताह · इस माह · विषय अनुसार · स्वास्थ्य · 12 महीने · 20 वर्ष, plus 🖨️ print/PDF of everything.
  - **Promise** per life area (11 areas): SAV bindus of the area's houses, lord dignity and placement (6/8/12), benefics/malefics on the house → मज़बूत / सामान्य / मेहनत से, with reasons.
  - **By topic**: promise, right now, favourable and care months of the next 12 months, 20-year periods, and a "इसके उपाय देखें" button that opens the matching remedy plan.
  - **Summary**: today, up to 8 headline windows (first strong good month per area, then strong care months) and a grid of all areas.
  - **Profession**: fields from the 10th lord and planets in the 10th.
  - **Health**: vitality from lagna/lagna lord/SAV, body areas from the 6th/8th signs (Kalapurusha) and afflicted planets with an everyday habit each, care months and the clearest long care/recovery periods, a firm "not a diagnosis — see a doctor" note. No illness or death predictions.
  - **WhatsApp**: subscribers with birth details get "🔮 आज आपके लिए" in the daily message and "🔮 इस माह आपके लिए" (dasha + top 3 events) in the monthly digest.
  - Fixed: sankranti in the monthly digest is now named by the sign the Sun enters (was the previous sign when ingress was after sunrise).

- **Deeper checks (2026-12-11)**:
  - Marriage promise is cross-checked in the **navamsa (D9)** and career in the **dashamsa (D10)**: the house lord and lagna lord in a kendra/trikona or 6/8/12, their dignity, the karaka's dignity (Venus / Sun) and vargottama.
  - **Yogini dasha** second opinion: when the running Yogini MD/AD lord owns or sits in the event's house, the event gets "✔✔ दोनों दशाएँ" and +1 score.
  - **Varshaphal** headline for the running solar year (muntha house, varshesha and its Tajika strength) at the top of the summary.
  - **Muhurta from a good month**: favourable month chips in marriage, home, career, money, education, travel and children open the muhurta finder for that month and activity.
  - **Family comparison** on the dashboard (`POST /v1/bhavishya/family`, up to 8 people): today, this month and favourable/care months per area, side by side.
  - **"क्या यह सही निकला?"** 👍/👎 on this month's events (`POST /v1/bhavishya/feedback`, anonymous: event, flavour, level, month), with per-rule accuracy in the admin panel's "🔮 भविष्यफल राय" tab (`/v1/bhavishya/feedback/stats`, admin key).
  - **Regional languages** (te, kn, mr, gu, bn, ta, ml): the daily WhatsApp gets "for you today: good/mixed/care day", the monthly digest the month's events with favourable/care, and the regional patrika page a "life areas in your chart" table (`bhavishya_regional.py`, draft wording). The web app itself is Hindi/English only.

- **Life guide, explained like an astrologer (2026-12-11b)** — `jeevan.py`, returned as `guide` in `/v1/bhavishya` (optional `here_lat/here_lon/here_tz` for today's clock times):
  - **What your chart says** for each of the 11 areas: which house, its sign and lord, where the lord sits and what that means, planets in the house (planet-in-house rules), Jupiter/Saturn/Mars aspects, bindus, a plain verdict, do and avoid (from the planets that trouble that area).
  - **Today, task by task**: travel, business, boss/interview, money, shopping, property, treatment, study, relationship talks, court — good / ok / avoid with reasons (Moon from natal Moon, tara, the task's planet in transit and retrograde, weekday, running dasha) and clock times (the planet's hora or a good choghadiya, outside Rahu kaal). Travel adds disha shool with the traditional remedy, chandrashtama and good start times; a health line for the day; the best day this week per task.
  - **Month and year**: do / avoid for this month, and a month-by-month table for 12 months.
  - **Difficult times** for 20 years: dasha care periods (merged per period), Sade Sati, Ashtama and Kantaka Shani, Rahu/Ketu over the Moon sign — what may happen, why, do, avoid, remedies, with "running now".
  - **Business & promotion**: business growth (which ways suit, verdict, steps, what blocks, best months and longer periods), promotion (10th lord, Sun, Saturn) and new job.
  - WhatsApp daily: "✅ आज अच्छा / ⛔ आज टालें" lines with the tasks.
  - Lifespan / death is deliberately not predicted (stated in the Health tab).
