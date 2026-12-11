// Kundali web app (moved out of index.html; classic script, runs after the markup it uses).
const API = new URLSearchParams(location.search).get('api') || '';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let chart = null, KB = {planets:null, houses:null, nakshatras:null, signs:null};
window.authToken = null;                       // set by the login module when signed in
const apiFetch = (path, opts = {}) => {        // every API call goes through here so a login token is attached
  const headers = Object.assign({}, opts.headers || {});
  if (window.authToken && !headers.Authorization) headers.Authorization = 'Bearer ' + window.authToken;
  return fetch(API + path, Object.assign({}, opts, {headers}));
};
document.addEventListener('DOMContentLoaded', () => {
  $('formedit').onclick = () => $('formcard').classList.remove('compact');
  $('askbtn').onclick = () => { if (window.showTab) window.showTab('t-ask'); $('askq').focus(); };
  $('sharebtn').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('reperr').textContent = 'लिंक कॉपी हो गया।'; } catch (e) { $('reperr').textContent = location.href; } setTimeout(() => { $('reperr').textContent = ''; }, 3000); };
  $('savebtn').onclick = () => { if (window.showTab) window.showTab('t-mine'); const b = $('lsave'); if (b && b.offsetParent) b.click(); };
});
// ---- Tabs (top sections) and sub-tabs (chart results)
(function tabsUI() {
  const wire = (nav, attr, cls, key) => {
    const btns = [...nav.querySelectorAll('button')];
    const show = id => {
      btns.forEach(b => b.classList.toggle('on', b.dataset[attr] === id));
      [...document.querySelectorAll('.' + cls)].forEach(sec => sec.classList.toggle('on', sec.id === id));
      try { localStorage.setItem(key, id); } catch (e) {}
    };
    btns.forEach(b => b.addEventListener('click', () => show(b.dataset[attr])));
    let saved = null; try { saved = localStorage.getItem(key); } catch (e) {}
    if (saved && btns.some(b => b.dataset[attr] === saved && b.style.display !== 'none')) show(saved);
    return show;
  };
  const GROUPS = {today: ['t-home', 't-dash'], panchang: ['t-today', 't-muhurta', 't-cal'], kundali: ['t-kundali', 't-match', 't-upay', 't-prashna', 't-mine'], vidya: ['t-tarot', 't-vastu', 't-palm'], learn: ['t-shop', 't-ask', 't-consult', 't-learn']};
  const groupOf = id => Object.keys(GROUPS).find(g => GROUPS[g].includes(id)) || 'kundali';
  const showGroup = g => {
    [...$('groups').querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.group === g));
    [...$('tabs').querySelectorAll('button')].forEach(b => { b.hidden = !GROUPS[g].includes(b.dataset.tab); });
    $('tabs').style.display = GROUPS[g].length > 1 ? '' : 'none';
  };
  const showTabRaw = wire($('tabs'), 'tab', 'tab', 'kundali_tab');
  window.showTab = id => { showGroup(groupOf(id)); showTabRaw(id); if (id === 't-today' && window.loadTodayTab) window.loadTodayTab(); };
  [...$('tabs').querySelectorAll('button')].forEach(b => b.addEventListener('click', () => window.showTab(b.dataset.tab)));
  [...$('groups').querySelectorAll('button')].forEach(b => b.addEventListener('click', () => {
    const g = b.dataset.group; const first = GROUPS[g].find(id => { const btn = document.querySelector(`#tabs button[data-tab="${id}"]`); return btn && btn.style.display !== 'none'; }) || GROUPS[g][0];
    window.showTab(first);
  }));
  let saved = null; try { saved = localStorage.getItem('kundali_tab'); } catch (e) {}
  setTimeout(() => window.showTab(saved && document.getElementById(saved) ? saved : 't-home'), 0);   // after loadTodayTab is defined below
  window.showSub = wire($('subtabs'), 'sub', 'sub', 'kundali_sub');
})();
// ---- "आज" home: today's panchang, kaal, events for today & tomorrow, rashifal for all signs
window.loadTodayTab = (function () {
  let loaded = '';
  let own = null; try { own = JSON.parse(localStorage.getItem('kundali_today_place') || 'null'); } catch (e) {}
  const pick = async () => {                      // "शहर बदलिए": resolve the typed city once, remember it for this browser
    const q = $('tdcity').value.trim(); if (!q) { own = null; try { localStorage.removeItem('kundali_today_place'); } catch (e) {} return; }
    const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json();
    if (d.results && d.results[0]) { own = {lat: d.results[0].lat, lon: d.results[0].lon, tz: d.results[0].tz || 'Asia/Kolkata', name: d.results[0].hi || d.results[0].name}; try { localStorage.setItem('kundali_today_place', JSON.stringify(own)); } catch (e) {} }
  };
  $('tdgo').onclick = async () => { await pick(); loaded = ''; window.loadTodayTab(); };
  $('tdshare').onclick = async () => {
    const lat = own ? own.lat : +($('lat').value || 28.61), lon = own ? own.lon : +($('lon').value || 77.2), tz = own ? own.tz : (($('tz').value || '').trim() || 'Asia/Kolkata');
    const place = own ? (own.name || '') : ($('city') && $('city').selectedOptions[0] ? $('city').selectedOptions[0].textContent : '');
    const today = new Date(); const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const url = `${API}/v1/panchang/card.png?date=${iso}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}&lang=${(window.getLang ? window.getLang() : 'hi') === 'en' ? 'en' : 'hi'}&place=${encodeURIComponent(place)}`;
    try {
      const blob = await (await fetch(url)).blob(); const file = new File([blob], `panchang-${iso}.png`, {type: 'image/png'});
      if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: 'आज का पंचांग'}); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
    } catch (e) { window.open(url, '_blank'); }
  };
  $('tdlang').onchange = () => { try { localStorage.setItem('kundali_today_lang', $('tdlang').value); } catch (e) {} loaded = ''; window.loadTodayTab(); };
  try { $('tdlang').value = localStorage.getItem('kundali_today_lang') || ''; } catch (e) {}
  $('tdcity').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('tdgo').click(); } });
  if (own) $('tdcity').value = own.name || '';
  return async function () {
    const lat = own ? own.lat : +($('lat').value || 28.61), lon = own ? own.lon : +($('lon').value || 77.2), tz = own ? own.tz : (($('tz').value || '').trim() || 'Asia/Kolkata');
    const rl = $('tdlang').value;
    const key = `${lat},${lon},${tz},${new Date().toDateString()},${window.getLang ? window.getLang() : 'hi'},${rl}`; if (loaded === key) return; loaded = key;
    window.loadTimeTables && window.loadTimeTables(lat, lon, tz);
    const today = new Date(); const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const tomorrow = new Date(today.getTime() + 86400000);
    const q = d => `date=${iso(d)}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}` + (rl ? `&lang=${rl}` : '');
    try {
      const [d0, d1, rf] = await Promise.all([apiFetch('/v1/panchang/day?' + q(today)).then(r => r.json()), apiFetch('/v1/panchang/day?' + q(tomorrow)).then(r => r.json()),
                                            apiFetch(`/v1/rashifal?date=${iso(today)}&period=daily&tz=${encodeURIComponent(tz)}`).then(r => r.json())]);
      const place = own ? (own.name || '') : ($('city') && $('city').selectedOptions[0] ? $('city').selectedOptions[0].textContent : '');
      $('tdhead').innerHTML = `<b style="font-size:1.1rem;color:var(--ink)"><span>${esc(d0.vara_hi)}</span>, ${today.toLocaleDateString((window.getLang ? window.getLang() : 'hi') === 'en' ? 'en-IN' : 'hi-IN', {day: 'numeric', month: 'long', year: 'numeric'})}</b> · <span>${esc(place)}</span>`;
      const end = (t, n) => esc(t || '—') + (n ? '+' : '');
      if (rl && d0.labels) {
        const L = d0.labels;
        $('tdhead').innerHTML = `<b style="font-size:1.1rem;color:var(--ink)">${esc(d0.vara_loc)}, ${today.toLocaleDateString(({mr: 'mr-IN', gu: 'gu-IN', bn: 'bn-IN', te: 'te-IN', kn: 'kn-IN'})[rl], {day: 'numeric', month: 'long', year: 'numeric'})}</b> · ${esc(place)} · <span class="muted">${esc(d0.lang_name)}</span>`;
        $('tdpanchang').innerHTML = `<div class="tiles" style="margin:6px 0">
          <div class="tile"><div class="g muted">${esc(L.tithi)}</div><div class="v">${esc(d0.paksha_loc)} ${esc(d0.tithi_loc)}</div><div class="muted" style="font-size:.8rem">${end(d0.tithi_ends, d0.tithi_ends_next_day)} ${esc(L.until)}</div></div>
          <div class="tile"><div class="g muted">${esc(L.nakshatra)}</div><div class="v">${esc(d0.nakshatra_loc || d0.nakshatra)}</div><div class="muted" style="font-size:.8rem">${end(d0.nakshatra_ends, d0.nakshatra_ends_next_day)} ${esc(L.until)}</div></div>
          <div class="tile"><div class="g muted">${esc(L.yoga)} / ${esc(L.karana)}</div><div class="v">${esc(d0.yoga_loc || d0.yoga)}</div><div class="muted" style="font-size:.8rem">${esc(d0.karana_loc)}</div></div>
          <div class="tile"><div class="g muted">${esc(L.masa)}</div><div class="v">${esc(d0.masa_amanta_loc || d0.masa_amanta)}</div><div class="muted" style="font-size:.8rem">${esc(L.samvat)} ${rl === 'bn' ? (d0.bengali_year || '') : rl === 'gu' ? d0.vikram_samvat : d0.shaka_samvat}</div></div>
          <div class="tile"><div class="g muted">${esc(L.sunrise)} – ${esc(L.sunset)}</div><div class="v">${esc(d0.sunrise)} – ${esc(d0.sunset)}</div><div class="muted" style="font-size:.8rem">${esc(L.moonrise)} ${esc(d0.moonrise || '—')} · ${esc(L.moon_sign)} ${esc(d0.moon_sign_loc || d0.moon_sign)}</div></div>
        </div><div class="muted" style="font-size:.85rem">${esc(L.rahu_kaal)} ${d0.rahu_kaal ? esc(d0.rahu_kaal.start + '–' + d0.rahu_kaal.end) : '—'} · ${esc(L.abhijit)} ${d0.abhijit ? esc(d0.abhijit.start + '–' + d0.abhijit.end) : '—'} · ${esc(L.varjyam)} ${(d0.varjyam || []).map(w => esc(w.start + '–' + w.end)).join(', ') || '—'} · ${esc(L.amrit_kalam)} ${d0.amrit_kalam ? esc(d0.amrit_kalam.start + '–' + d0.amrit_kalam.end) : '—'} · ${esc(L.dur_muhurtam)} ${(d0.dur_muhurtam || []).map(w => esc(w.start + '–' + w.end)).join(', ')}</div>`;
      } else
      $('tdpanchang').innerHTML = `<div class="tiles" style="margin:6px 0">
        <div class="tile"><div class="g muted">तिथि</div><div class="v"><span>${esc(d0.paksha_hi)}</span> <span>${esc(d0.tithi_hi)}</span></div><div class="muted" style="font-size:.8rem">${end(d0.tithi_ends, d0.tithi_ends_next_day)} <span>तक</span></div></div>
        <div class="tile"><div class="g muted">नक्षत्र</div><div class="v"><span>${esc(d0.nakshatra_hi)}</span></div><div class="muted" style="font-size:.8rem">${end(d0.nakshatra_ends, d0.nakshatra_ends_next_day)} <span>तक</span></div></div>
        <div class="tile"><div class="g muted">योग / करण</div><div class="v"><span>${esc(d0.yoga_hi)}</span></div><div class="muted" style="font-size:.8rem"><span>${esc(d0.karana_hi)}</span></div></div>
        <div class="tile"><div class="g muted">मास</div><div class="v"><span>${esc(d0.masa_purnimanta_hi)}</span></div><div class="muted" style="font-size:.8rem"><span>विक्रम संवत</span> ${d0.vikram_samvat} · <span>शक</span> ${d0.shaka_samvat}</div></div>
        <div class="tile"><div class="g muted">सूर्य</div><div class="v">${esc(d0.sunrise)} – ${esc(d0.sunset)}</div><div class="muted" style="font-size:.8rem"><span>चंद्रोदय</span> ${esc(d0.moonrise || '—')} · <span>चंद्र राशि</span> <span>${esc(d0.moon_sign_hi)}</span></div></div>
      </div>${(d0.special || []).length ? `<div>✨ ${d0.special.map(x => `<span>${esc(x.hi)}</span>`).join(' · ')}</div>` : ''}`;
      const evs = (d, lbl) => { const e = (d.events || []).filter(x => !['sankranti'].includes(x.kind)); return e.length ? `<div><b><span>${lbl}</span>:</b> ${e.map(x => `<span>${esc(x.name_hi)}</span>`).join(', ')}</div>` : `<div class="muted"><b><span>${lbl}</span>:</b> <span>कोई व्रत-पर्व नहीं</span></div>`; };
      const gr = [...(d0.events || []), ...(d1.events || [])].filter(x => x.kind === 'grahan');
      if (gr.length) apiFetch(`/v1/panchang/eclipse?year=${iso(today).slice(0, 4)}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`).then(r => r.json()).then(e => {
        const en = (window.getLang ? window.getLang() : 'hi') === 'en';
        const rows = (e.eclipses || []).filter(x => gr.some(g => g.date === x.date));
        if (rows.length) $('tdevents').insertAdjacentHTML('beforeend', `<div style="margin-top:6px;font-size:.9rem">${rows.map(x => `🌑 <span>${esc(en ? x.text_en : x.text_hi)}</span>${x.sutak ? `<br><span>${esc(en ? x.sutak.text_en : x.sutak.text_hi)}</span>` : ''}`).join('<br>')}</div>`);
      }).catch(() => {});
      $('tdevents').innerHTML = evs(d0, 'आज') + evs(d1, 'कल') + `<div class="muted" style="font-size:.8rem;margin-top:4px"><span>कल की तिथि</span>: <span>${esc(d1.paksha_hi)}</span> <span>${esc(d1.tithi_hi)}</span> ${end(d1.tithi_ends, d1.tithi_ends_next_day)} <span>तक</span></div>`;
      const rng = r => r ? `${esc(r.start)}–${esc(r.end)}` : '—';
      const nowHM = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
      const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
      const running = (list, nextDayOk) => (list || []).find(w => w && toMin(w.start) <= nowHM() && nowHM() < toMin(w.end) && !w.next_day);
      const nowChog = running(d0.good_choghadiya);
      const status = (w) => w ? ` <span class="chip yes"><span>अभी चल रहा</span> · ${Math.max(0, toMin(w.end) - nowHM())} <span>मिनट शेष</span></span>` : '';
      $('tdkaal').innerHTML = `<div><span>अभिजित</span>: ${rng(d0.abhijit)} ✅${status(running([d0.abhijit]))}</div><div><span>राहु काल</span>: ${rng(d0.rahu_kaal)} ⛔${running([d0.rahu_kaal]) ? ' <span class="chip" style="color:#c62828"><span>अभी चल रहा</span></span>' : ''}</div><div><span>यमगंड</span>: ${rng(d0.yamaganda)}</div><div><span>गुलिक</span>: ${rng(d0.gulika)}</div>
        <div><span>दुर्मुहूर्त</span>: ${(d0.dur_muhurtam || []).map(w => `${esc(w.start)}–${esc(w.end)}`).join(', ') || '—'}</div>
        <div><span>वर्ज्य</span>: ${(d0.varjyam || []).map(w => `${esc(w.start)}–${esc(w.end)}${w.next_day ? '+' : ''}`).join(', ') || '—'} · <span>अमृत काल</span>: ${d0.amrit_kalam ? `${esc(d0.amrit_kalam.start)}–${esc(d0.amrit_kalam.end)}${d0.amrit_kalam.next_day ? '+' : ''}` : '—'}</div>
        <div><span>दिशाशूल</span>: <span>${esc(d0.disha_shool_hi)}</span>${d0.anandadi_yoga ? ` · <span>आनंदादि योग</span>: <span>${esc((window.getLang ? window.getLang() : 'hi') === 'en' ? d0.anandadi_yoga.name : d0.anandadi_yoga.hi)}</span> ${d0.anandadi_yoga.auspicious ? '✅' : '⚠️'}` : ''}</div>
        ${(d0.good_choghadiya || []).length ? `<div><span>शुभ चौघड़िया</span>: ${d0.good_choghadiya.map(c => `<span>${esc(c.name_hi || c.name)}</span> ${esc(c.start)}–${esc(c.end)}${nowChog === c ? ' ◀' : ''}`).join(' · ')}${status(nowChog)}</div>` : ''}`;
      apiFetch(`/v1/festivals?year=${iso(today).slice(0, 4)}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`).then(r => r.json()).then(async f => {
        let evs = (f.events || []);
        if (today.getMonth() === 11) { try { const f2 = await (await apiFetch(`/v1/festivals?year=${today.getFullYear() + 1}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`)).json(); evs = evs.concat(f2.events || []); } catch (e) {} }
        const en = (window.getLang ? window.getLang() : 'hi') === 'en';
        const until = new Date(today.getTime() + 30 * 86400000);
        const up = evs.filter(e => ['grahan', 'festival', 'ekadashi', 'purnima', 'amavasya', 'pradosh', 'national'].includes(e.kind) && e.date >= iso(today) && e.date <= iso(until)).sort((a, b) => a.date.localeCompare(b.date));
        $('tdupcoming').innerHTML = up.length ? `<table style="font-size:.9rem">${up.map(e => `<tr><td style="white-space:nowrap">${esc(e.date.slice(8, 10))}-${esc(e.date.slice(5, 7))}</td><td>${esc(en ? e.name_en : e.name_hi)}${e.kind === 'grahan' ? ' 🌑' : ''}</td></tr>`).join('')}</table>` : '<span>कोई नहीं</span>';
      }).catch(() => {});
      $('tdsigns').innerHTML = (rf.signs || []).map(s => `<div><b><span>${esc(s.sign_name_hi)}</span> <span class="chip">${s.score}</span></b><span class="g"><span>${esc(s.grade_hi)}</span> — ${esc(s.summary_hi)}</span></div>`).join('');
    } catch (e) { $('tdhead').textContent = 'पंचांग लोड नहीं हो सका: ' + e.message; }
  };
})();

$('city').addEventListener('change', e => {
  if (!e.target.value) return;
  const [la, lo] = e.target.value.split(',');
  $('lat').value = la; $('lon').value = lo;
});

// North-Indian chart geometry (house 1 = top diamond, anticlockwise)
const HOUSES = {
  1:[[200,200],[100,100],[200,0],[300,100],[200,92]],
  2:[[0,0],[200,0],[100,100],[null],[100,38]],
  3:[[0,0],[100,100],[0,200],[null],[38,100]],
  4:[[100,100],[0,200],[100,300],[200,200],[98,200]],
  5:[[0,200],[100,300],[0,400],[null],[38,300]],
  6:[[0,400],[100,300],[200,400],[null],[100,362]],
  7:[[200,200],[100,300],[200,400],[300,300],[200,308]],
  8:[[200,400],[300,300],[400,400],[null],[300,362]],
  9:[[400,400],[300,300],[400,200],[null],[362,300]],
  10:[[200,200],[300,300],[400,200],[300,100],[302,200]],
  11:[[400,200],[300,100],[400,0],[null],[362,100]],
  12:[[400,0],[300,100],[200,0],[null],[300,38]],
};
// South Indian chart: signs fixed in a 4x4 frame (Pisces top-left, clockwise), lagna marked with a diagonal
const SOUTH_POS = {11:[0,0], 0:[1,0], 1:[2,0], 2:[3,0], 3:[3,1], 4:[3,2], 5:[3,3], 6:[2,3], 7:[1,3], 8:[0,3], 9:[0,2], 10:[0,1]};
window.chartStyle = (() => { try { return localStorage.getItem('kundali_chart_style') || 'north'; } catch (e) { return 'north'; } })();
function drawSouth(svg, cells) {
  const S = 100; let out = '';
  for (let r = 1; r <= 2; r++) for (let c = 1; c <= 2; c++) out += `<rect x="${c*S}" y="${r*S}" width="${S}" height="${S}" fill="none" stroke="none"/>`;
  cells.forEach((cell, i) => {
    const [c, r] = SOUTH_POS[cell.sign], x = c * S, y = r * S, h = i + 1;
    out += `<rect class="house" x="${x}" y="${y}" width="${S}" height="${S}" data-house="${h}"/>`;
    if (h === 1) out += `<line x1="${x}" y1="${y}" x2="${x + 28}" y2="${y + 28}" stroke="currentColor" stroke-width="1.5"/>`;
    out += `<text class="signno" x="${x + S - 8}" y="${y + 14}" text-anchor="end">${cell.sign + 1}</text>`;
    cell.planets.forEach((p, k) => {
      const col = k % 3, row = Math.floor(k / 3), n = Math.min(3, cell.planets.length - row * 3);
      const px = x + S / 2 + (col - (n - 1) / 2) * 28, py = y + 44 + row * 20;
      out += `<text class="pl" x="${px}" y="${py}" data-planet="${esc(p.name)}"><title>${esc(p.title || p.name)}</title>${esc(p.short)}${p.retro ? '<tspan font-size="9" dy="-6">v</tspan>' : ''}</text>`;
      if (p.deg != null) out += `<text class="deg" x="${px}" y="${py + 10}">${p.deg}°</text>`;
    });
  });
  return out;
}
function drawChart(svg, cells, kind) {
  let out = '';
  if (window.chartStyle === 'south') { out = drawSouth(svg, cells); svg.innerHTML = out; svg.onclick = e => { if (kind === 'match') return; const t = e.target; if (t.dataset.planet) showPlanet(t.dataset.planet); else if (t.dataset.house) showHouse(+t.dataset.house, kind); }; return; }
  for (let h = 1; h <= 12; h++) {
    const g = HOUSES[h], pts = g.slice(0,4).filter(p => p[0] !== null).map(p => p.join(',')).join(' ');
    const [cx, cy] = g[4], c = cells[h-1];
    out += `<polygon class="house" points="${pts}" data-house="${h}"/>`;
    out += `<text class="signno" x="${cx}" y="${cy-14}">${c.sign+1}</text>`;
    c.planets.forEach((p, i) => {
      const col = i % 3, row = Math.floor(i / 3), n = Math.min(3, c.planets.length - row*3);
      const x = cx + (col - (n-1)/2) * 24, y = cy + 6 + row * 18;
      out += `<text class="pl" x="${x}" y="${y}" data-planet="${esc(p.name)}"><title>${esc(p.title || p.name)}</title>${esc(p.short)}${p.retro?'<tspan font-size="9" dy="-6">v</tspan>':''}</text>`;
      if (p.deg != null) out += `<text class="deg" x="${x}" y="${y + 10}">${p.deg}°</text>`;
    });
  }
  svg.innerHTML = out;
  svg.onclick = e => {
    if (kind === 'match') return;                      // match charts are display-only (learn panel belongs to the main chart)
    const t = e.target;
    if (t.dataset.planet) showPlanet(t.dataset.planet);
    else if (t.dataset.house) showHouse(+t.dataset.house, kind);
  };
}

const SIGNS_HI = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
const SIGNS_EN = ['Mesha','Vrishabha','Mithuna','Karka','Simha','Kanya','Tula','Vrishchika','Dhanu','Makara','Kumbha','Meena'];
function renderVarga(key) {
  if (!chart) return;
  const v = chart.vargas[key], pm = planetMap();
  $('vmean').textContent = v.name_hi + ': ' + v.meaning_hi;
  const cells = v.houses.map(h => ({sign:h.sign, planets:h.planets.map(n => ({name:n, short:pm[n].short_hi, retro:false}))}));
  drawChart($('d9'), cells, key);
}
$('vsel').addEventListener('change', e => renderVarga(e.target.value));
window.chartView = 'lagna';
[...document.querySelectorAll('button[data-view]')].forEach(b => b.onclick = () => { window.chartView = b.dataset.view; [...document.querySelectorAll('button[data-view]')].forEach(x => x.classList.toggle('on', x === b)); if (chart) render(chart); });
(function chartStyleUI() {
  const mark = () => { $('style_n').classList.toggle('on', window.chartStyle !== 'south'); $('style_s').classList.toggle('on', window.chartStyle === 'south'); };
  const set = st => { window.chartStyle = st; try { localStorage.setItem('kundali_chart_style', st); } catch (e) {} mark(); if (chart) { render(chart); } };
  $('style_n').onclick = () => set('north'); $('style_s').onclick = () => set('south'); mark();
})();

function renderMuhurta(d) {
  const el = $('muhurta');
  if (!d || !d.available) { el.innerHTML = '<span class="muted">' + esc(d?.reason || 'उपलब्ध नहीं') + '</span>'; return; }
  const slot = s => `${esc(s.start)} – ${esc(s.end)}`;
  const nat = {good:'शुभ', neutral:'सम', inauspicious:'अशुभ'};
  el.innerHTML = `<table>
    <tr><th>सूर्योदय / सूर्यास्त</th><td>${esc(d.sunrise)} / ${esc(d.sunset)}</td></tr>
    <tr><th>चंद्रोदय / चंद्रास्त</th><td>${esc(d.moonrise || '—')} / ${esc(d.moonset || '—')}</td></tr>
    <tr><th>वैदिक वार</th><td>${esc(d.vedic_vara.name_hi)}${d.vedic_vara.before_sunrise ? ' (सूर्योदय से पहले, इसलिए पिछला वार)' : ''}</td></tr>
    <tr><th>राहुकाल</th><td>${slot(d.rahu_kaal)}</td></tr>
    <tr><th>यमगंड</th><td>${slot(d.yamaganda)}</td></tr>
    <tr><th>गुलिक</th><td>${slot(d.gulika)}</td></tr>
    <tr><th>अभिजित</th><td>${slot(d.abhijit)}</td></tr></table>
    <details><summary>चौघड़िया (दिन)</summary><table>${d.choghadiya_day.map(c => `<tr><td>${esc(c.name)}</td><td>${slot(c)}</td><td>${nat[c.nature]}</td></tr>`).join('')}</table></details>
    <details><summary>चौघड़िया (रात)</summary><table>${d.choghadiya_night.map(c => `<tr><td>${esc(c.name)}</td><td>${slot(c)}</td><td>${nat[c.nature]}</td></tr>`).join('')}</table></details>
    ${d.hora ? `<details><summary>होरा (ग्रह-घंटे, 24)</summary><table>${d.hora.map(h => `<tr${h.night ? ' class="muted"' : ''}><td>${esc(h.lord_hi)}</td><td>${slot(h)}</td><td>${nat[h.nature] || ''}</td></tr>`).join('')}</table></details>` : ''}
    <div class="muted" style="font-size:.8rem">${esc(d.note)}</div>`;
}

let NUMKB = null;
async function renderNumerology(body) {
  const el = $('numer');
  try {
    if (!NUMKB) { const r = await fetch(API + '/data/knowledge/numbers.json'); if (r.ok) NUMKB = await r.json(); }
    const r = await apiFetch('/v1/numerology', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({date:body.date, name:body.name})});
    const n = await r.json(); if (!r.ok) throw new Error(n.detail);
    const kb = x => NUMKB?.numbers?.[x];
    const line = (lbl, x, planet) => `<tr><th>${lbl}</th><td><b>${x}</b> (${esc(HI[planet] || planet || '')})</td><td class="muted">${esc(kb(x)?.traits_hi || '')}</td></tr>`;
    let rows = line('मूलांक', n.moolank.number, n.moolank.planet) + line('भाग्यांक', n.bhagyank.number, n.bhagyank.planet) +
               line('व्यक्तिगत वर्ष ' + n.personal_year.year, n.personal_year.number, n.personal_year.planet);
    if (n.namank) rows += `<tr><th>नामांक (चाल्डियन)</th><td><b>${n.namank.chaldean.number}</b> (योग ${n.namank.chaldean.compound})</td><td class="muted"></td></tr>
                           <tr><th>नामांक (पाइथागोरियन)</th><td><b>${n.namank.pythagorean.number}</b> (योग ${n.namank.pythagorean.compound})</td><td class="muted"></td></tr>`;
    const grid = n.lo_shu.grid.map(r => `<tr>${r.map(c => `<td style="text-align:center;border:1px solid var(--line);height:38px;width:38px">${esc(c)}</td>`).join('')}</tr>`).join('');
    el.innerHTML = `<table>${rows}</table>
      <p><b>लो-शू ग्रिड</b></p><table style="width:auto;border-collapse:collapse">${grid}</table>
      <div class="muted" style="font-size:.85rem">अनुपस्थित अंक: ${n.lo_shu.missing.join(', ') || 'कोई नहीं'}${n.lo_shu.repeated.length ? ' · दोहराए अंक: ' + n.lo_shu.repeated.join(', ') : ''}</div>
      <div class="muted" style="font-size:.8rem">व्याख्या ड्राफ़्ट है; अंग्रेज़ी (लैटिन) नाम के अक्षरों से गणना।</div><div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/numerology/report', {date: window.lastBody.date, name: window.lastBody.name}).catch(e => { document.getElementById('err').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>`;
  } catch (err) { el.innerHTML = '<span class="muted">अंक ज्योतिष उपलब्ध नहीं: ' + esc(err.message) + '</span>'; }
}

function planetMap() { return Object.fromEntries(chart.planets.map(p => [p.name, p])); }

const EN = () => (window.getLang ? window.getLang() : 'hi') === 'en';
const T = (hi, en) => EN() ? en : hi;                       // learn panel is rendered directly in the chosen language
const pName = n => { const p = planetMap()[n]; return p ? (EN() ? p.name : p.name_hi) : n; };
const sName = p => EN() ? p.sign_name : p.sign_name_hi;
const DIGNITY_EN = {exalted:'exalted', debilitated:'debilitated', own:'own sign'};
function rashiNakInfo(p) {
  const sg = KB.signs?.signs?.[p.sign], nk = KB.nakshatras?.nakshatras?.[p.nakshatra_index ?? -1] ||
    KB.nakshatras?.nakshatras?.find(x => x.hi === p.nakshatra_hi || x.name === p.nakshatra);
  let out = '';
  if (sg) out += EN()
    ? `<p><b>Sign ${esc(sg.name)}:</b> ${esc(sg.element_en)} element, ${esc(sg.modality_en)} sign, lord ${esc(pName(sg.lord))}. ${esc(sg.traits_en)}</p>`
    : `<p><b>राशि ${esc(sg.hi)}:</b> ${esc(sg.element_hi)} तत्व, ${esc(sg.modality_hi)} स्वभाव, स्वामी ${esc(pName(sg.lord))}। ${esc(sg.traits_hi)}</p>`;
  if (nk) out += EN()
    ? `<p><b>Nakshatra ${esc(nk.name)}:</b> lord ${esc(pName(nk.lord))}, deity ${esc(nk.deity_en)}, symbol ${esc(nk.symbol_en)}, gana ${esc(nk.gana)}. ${esc(nk.traits_en)}</p>`
    : `<p><b>नक्षत्र ${esc(nk.hi)}:</b> स्वामी ${esc(pName(nk.lord))}, देवता ${esc(nk.deity_hi)}, प्रतीक ${esc(nk.symbol_hi)}, गण ${esc(nk.gana_hi)}। ${esc(nk.traits_hi)}</p>`;
  return out;
}
let lastLearn = null;                                        // re-rendered when the language changes
function showPlanet(name) {
  const k = KB.planets?.planets?.[name], p = planetMap()[name];
  if (!k || !p) return;
  lastLearn = ['planet', name];
  const dig = p.dignity ? ', ' + (EN() ? DIGNITY_EN[p.dignity] || p.dignity : DIGNITY_HI[p.dignity] || p.dignity) : '';
  $('learn').innerHTML = EN()
    ? `<h3>${esc(k.name_en)}</h3>
    <p><b>In your chart:</b> ${esc(p.sign_name)}, ${esc(p.dms)}, house ${p.house}, ${esc(p.nakshatra)} nakshatra (pada ${p.pada})${p.retrograde?', retrograde':''}${dig}</p>
    <p><b>Signifies:</b> ${k.signifies_en.map(esc).join(' · ')}</p>
    <p><b>Why:</b> ${esc(k.why_en)}</p>${rashiNakInfo(p)}
    <p class="muted">Nature: ${esc(k.nature)}. Aspects houses: ${p.aspects_houses.join(', ')}.</p>`
    : `<h3>${esc(k.name_hi)} — ${esc(k.name_en)}</h3>
    <p><b>आपकी कुंडली में:</b> ${esc(p.sign_name_hi)} राशि, ${esc(p.dms)}, भाव ${p.house}, ${esc(p.nakshatra_hi)} नक्षत्र (पाद ${p.pada})${p.retrograde?', वक्री':''}${dig}</p>
    <p><b>कारकत्व:</b> ${k.signifies_hi.map(esc).join(' · ')}</p>
    <p><b>क्यों:</b> ${esc(k.why_hi || k.why_en)}</p>${rashiNakInfo(p)}
    <p class="muted">स्वभाव: ${esc(k.nature_hi || k.nature)}. दृष्टि भाव: ${p.aspects_houses.join(', ')}.</p>`;
  if (window.showSub) window.showSub('s-summary');            // the learn panel lives in the summary sub-tab
  $('learn').scrollIntoView({behavior:'smooth', block:'nearest'});
}
function showHouse(h, kind) {
  const k = KB.houses?.houses?.[h]; if (!k) return;
  lastLearn = ['house', h, kind];
  const none = T('कोई नहीं', 'none');
  if (kind !== 'd1') {
    const v = chart.vargas[kind], vh = v.houses[h-1];
    const pl = vh.planets.length ? vh.planets.map(pName).join(', ') : none;
    $('learn').innerHTML = EN()
      ? `<h3>${esc(v.name)} (${kind}) — house ${h}: ${esc(k.name_en)}</h3>
      <p>Sign in this varga: <b>${esc(SIGNS_EN[vh.sign])}</b>. Planets: ${pl}.</p>
      <p><b>Theme of this varga:</b> ${esc(v.meaning_en || v.meaning_hi)}. <b>House themes:</b> ${k.signifies_en.map(esc).join(' · ')}</p>`
      : `<h3>${esc(v.name_hi)} (${kind}) — भाव ${h}: ${esc(k.name_hi)}</h3>
      <p>इस वर्ग में राशि: <b>${esc(SIGNS_HI[vh.sign])}</b>. ग्रह: ${pl}.</p>
      <p><b>इस वर्ग का विषय:</b> ${esc(v.meaning_hi)}. <b>भाव के विषय:</b> ${k.signifies_hi.map(esc).join(' · ')}</p>`;
    return;
  }
  const hs = chart.houses[h-1];
  const pl = hs.planets.length ? hs.planets.map(pName).join(', ') : none;
  $('learn').innerHTML = EN()
    ? `<h3>House ${h} — ${esc(k.name_en)}</h3>
    <p>Sign in this house: <b>${esc(hs.sign_name)}</b>, lord: <b>${esc(pName(hs.lord))}</b> (in house ${hs.lord_house})</p>
    <p><b>Themes:</b> ${k.signifies_en.map(esc).join(' · ')}</p>
    <p class="muted">Type: ${esc(k.type)}. Planets here: ${pl}.</p>`
    : `<h3>भाव ${h} — ${esc(k.name_hi)}</h3>
    <p>इस भाव में राशि: <b>${esc(hs.sign_name_hi)}</b>, स्वामी: <b>${esc(pName(hs.lord))}</b> (भाव ${hs.lord_house} में)</p>
    <p><b>विषय:</b> ${k.signifies_hi.map(esc).join(' · ')}</p>
    <p class="muted">प्रकार: ${esc(k.type)}. इस भाव में ग्रह: ${pl}.</p>`;
  $('learn').scrollIntoView({behavior:'smooth', block:'nearest'});
}
window.rerenderLearn = () => { if (!lastLearn || !chart) return; lastLearn[0] === 'planet' ? showPlanet(lastLearn[1]) : showHouse(lastLearn[1], lastLearn[2]); };

const pH = (c, n) => c.planets.find(p => p.name === n)?.name_hi || n;
function renderTiles(c) {
  const m = c.planets.find(p => p.name === 'Moon'), run = c.dasha_running || [];
  const md = run.find(d => d.level === 1), ad = run.find(d => d.level === 2);
  const ss = c.gochara?.sade_sati, go = c.gochara?.planets || [];
  const sup = go.filter(r => r.verdict === 'supportive').length, ch = go.filter(r => r.verdict === 'challenging').length;
  const S = c.sensitivity?.items?.lagna_sign, margin = S?.margin_minutes;
  const PH = {rising: 'पहला चरण', peak: 'मध्य चरण', setting: 'अंतिम चरण'};
  const tile = (k, v, s, cls = '') => `<div class="tile ${cls}"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  $('tiles').innerHTML =
    tile('लग्न', esc(c.lagna.sign_name_hi), `${esc(c.lagna.dms)} · ${esc(c.lagna.nakshatra_hi)} ${c.lagna.pada}`, 'accent') +
    tile('चंद्र राशि', esc(m.sign_name_hi), `${esc(m.nakshatra_hi)} पाद ${m.pada}`) +
    tile('चल रही दशा', md ? `${esc(pH(c, md.lord))}${ad ? ' / ' + esc(pH(c, ad.lord)) : ''}` : '—', md ? `${esc(md.end.slice(0, 10))} तक` : '') +
    tile('साढ़ेसाती', ss?.active ? 'चल रही' : (ss?.ashtama ? 'अष्टम शनि' : 'नहीं'), ss?.active ? esc(PH[ss.phase] || '') : '') +
    tile('आज का गोचर', `${sup} <span class="muted" style="font-weight:400">शुभ</span> · ${ch} <span class="muted" style="font-weight:400">सावधानी</span>`, esc((c.gochara?.as_of || '').slice(0, 10))) +
    tile('जन्म-समय', margin == null ? 'स्थिर' : (margin > 15 ? 'स्थिर' : margin > 5 ? 'सावधान' : 'संवेदनशील'), margin == null ? 'लग्न 3 घंटे तक नहीं बदलता' : `लग्न ${margin} मिनट में बदलता`);
}
async function loadTodayPanchang(lat, lon, tz) {
  const host = $('todaypanchang'); if (!host) return;
  try {
    const q = `lat=${lat || 28.61}&lon=${lon || 77.2}&tz=${encodeURIComponent(tz || 'Asia/Kolkata')}`;
    const r = await apiFetch('/v1/panchang/day?' + q); const d = await r.json(); if (!r.ok) throw new Error(d.detail || '');
    const fest = d.events.filter(e => ['grahan', 'festival', 'ekadashi', 'national', 'regional'].includes(e.kind)).map(e => esc(e.name_hi)).join(', ');
    const sp = (d.special || []).map(x => esc(x.hi)).join(', ');
    host.innerHTML = `<b>${esc(d.vara_hi)}</b>, ${esc(d.masa_purnimanta_hi)} <span>${esc(d.paksha_hi)}</span> <span>${esc(d.tithi_hi)}</span> (<span>तक</span> ${esc(d.tithi_ends || '')}${d.tithi_ends_next_day ? '+' : ''}) · <span>${esc(d.nakshatra_hi)}</span> (${esc(d.nakshatra_ends || '')}${d.nakshatra_ends_next_day ? '+' : ''}) · <span>विक्रम संवत</span> ${d.vikram_samvat}<br>
      <span>सूर्योदय</span> ${esc(d.sunrise)} · <span>सूर्यास्त</span> ${esc(d.sunset)} · <span>चंद्रोदय</span> ${esc(d.moonrise || '—')} · <span>राहु काल</span> ${d.rahu_kaal ? `${esc(d.rahu_kaal.start)}–${esc(d.rahu_kaal.end)}` : '—'} · <span>अभिजित</span> ${d.abhijit ? `${esc(d.abhijit.start)}–${esc(d.abhijit.end)}` : '—'}${sp ? ` · ${sp}` : ''}${fest ? `<br><b>आज:</b> ${fest}` : ''}`;
  } catch (e) { host.textContent = ''; }
}
function renderToday(c) {
  const items = [];
  const moonSign = (c.planets || []).find(p => p.name === 'Moon')?.sign;
  if (moonSign !== undefined) {
    apiFetch(`/v1/rashifal?date=${new Date().toISOString().slice(0, 10)}&period=daily&tz=${encodeURIComponent(c.input?.tz || 'Asia/Kolkata')}`).then(r => r.json()).then(d => {
      const s = (d.signs || []).find(x => x.sign === moonSign); if (!s) return;
      const li = document.createElement('li'); li.innerHTML = `<b>आज का राशिफल (${esc(s.sign_name_hi)}):</b> <span>${esc(s.grade_hi)}</span> ${s.score}/100 — ${esc(s.summary_hi)} <a href="#" onclick="document.querySelector('button[data-tab=t-muhurta]').click(); document.getElementById('rgo').click(); return false;">पूरा राशिफल</a>`;
      const ul = $('todaylist').querySelector('ul'); if (ul) ul.appendChild(li);
    }).catch(() => {});
  }
  const run = (c.timeline?.periods || []).find(p => p.phase === 'running');
  const ad = (c.dasha_running || []).find(d => d.level === 2), md = (c.dasha_running || []).find(d => d.level === 1);
  if (run) items.push(`<b>दशा:</b> ${esc(pH(c, run.lord))} महादशा${ad ? `, ${esc(pH(c, ad.lord))} अंतर्दशा (${esc(ad.end.slice(0, 10))} तक)` : ''} — ${esc(run.profile.tag_hi)}; सक्रिय क्षेत्र: ${run.profile.themes.slice(0, 2).map(t => esc(t.themes_hi[0])).join(', ')}।`);
  const go = c.gochara?.planets || [];
  const sat = go.find(r => r.name === 'Saturn'), jup = go.find(r => r.name === 'Jupiter');
  if (sat?.text_hi) items.push(esc(sat.text_hi));
  if (jup?.text_hi) items.push(esc(jup.text_hi));
  const ss = c.gochara?.sade_sati;
  if (ss?.active) items.push(`<b>साढ़ेसाती</b> चल रही है (${esc({rising: 'पहला', peak: 'मध्य', setting: 'अंतिम'}[ss.phase])} चरण); धैर्य और अनुशासन का समय माना जाता है।`);
  const ing = (c.transit_calendar?.ingress || [])[0];
  if (ing) items.push(`<b>आगे:</b> ${esc(ing.date)} को ${esc(ing.planet_hi)} ${esc(ing.to_sign_hi)} में (चंद्र से ${ing.house_from_moon}वाँ)।`);
  const en = (window.getLang ? window.getLang() : 'hi') === 'en';
  if (c.alerts?.personal_day) items.push(`📊 <span>${esc(en ? c.alerts.personal_day.text_en : c.alerts.personal_day.text_hi)}</span>`);
  (c.alerts?.today || []).forEach(ev => items.push(`🔔 <b><span>आज</span>:</b> <span>${esc(en ? ev.en : ev.hi)}</span>`));
  (c.alerts?.upcoming || []).slice(0, 3).forEach(ev => items.push(`📌 ${esc(ev.date.slice(8, 10))}-${esc(ev.date.slice(5, 7))} <span>से</span>: <span>${esc(en ? ev.en : ev.hi)}</span>`));
  $('todaylist').innerHTML = items.length ? '<ul style="margin:4px 0 0;padding-left:18px">' + items.map(x => `<li>${x}</li>`).join('') + '</ul><div class="muted" style="font-size:.8rem">दशा और गोचर को साथ पढ़ने का संक्षेप; पूरा विवरण संबंधित टैब में।</div>' : '<span class="muted">—</span>';
}
function renderPatri(c) {
  const P = c.patri; if (!P) return;
  const b = P.birth, a = P.avakahada;
  const kv = rows => '<table>' + rows.map(([k, v]) => `<tr><th style="width:45%">${k}</th><td>${v}</td></tr>`).join('') + '</table>';
  $('patri1').innerHTML = kv([
    ['वार', esc(b.vara.name_hi)], ['तिथि', `${esc(b.tithi.paksha_hi)} ${esc(b.tithi.name_hi)}`],
    ['नक्षत्र-चरण', `${esc(b.nakshatra.name_hi)}-${b.nakshatra.pada} (स्वामी ${esc(b.nakshatra.lord_hi)})`],
    ['योग', esc(b.yoga.name_hi)], ['करण', esc(b.karana.name_hi)],
    ['सूर्योदय / सूर्यास्त', b.sunrise ? `${esc(b.sunrise)} (${esc(b.sunrise_centre || '')}) / ${esc(b.sunset)} (${esc(b.sunset_centre || '')})` : '—'],
    ['चंद्रोदय / चंद्रास्त', b.moonrise || b.moonset ? `${esc(b.moonrise || '—')} / ${esc(b.moonset || '—')}` : '—'],
    ['इष्टकाल (घटी:पल)', b.ishta_kaal ? esc(b.ishta_kaal.text) : '—'],
    ['मास (अमांत / पूर्णिमांत)', `${esc(b.masa.name_hi)} / ${esc(b.masa.purnimanta_hi)}`], ['ऋतु', esc(b.ritu.name_hi)], ['अयन', esc(b.ayana.name_hi)],
    ['विक्रम संवत्', b.vikram_samvat], ['शक संवत्', b.shaka_samvat],
    ['सूर्य राशि (पाश्चात्य)', esc(b.sun_sign_tropical.name_hi)], ['अयनांश (लाहिरी)', esc(b.ayanamsa)],
  ]) + `<div class="muted" style="font-size:.8rem;margin-top:6px">${esc(P.note_hi)}</div>`;
  $('patri2').innerHTML = kv([
    ['लग्न-लग्नेश', `${esc(a.lagna.name_hi)}-${esc(a.lagna.lord_hi)}`], ['राशि-राशि स्वामी', `${esc(a.rashi.name_hi)}-${esc(a.rashi.lord_hi)}`],
    ['नक्षत्र स्वामी', esc(a.nakshatra_lord.name_hi)], ['वर्ण', esc(a.varna.name_hi)], ['वश्य', esc(a.vashya.name_hi)],
    ['योनि', esc(a.yoni.name_hi)], ['गण', esc(a.gana.name_hi)], ['नाड़ी', esc(a.nadi.name_hi)], ['तत्व', esc(a.tattva.name_hi)],
    ['नाम अक्षर', `<b>${esc(a.name_syllable.pada)}</b> <span class="muted">(${esc(a.name_syllable.all)})</span>`],
  ]) + (a.name_syllable.suggestions && (a.name_syllable.suggestions.boys.length || a.name_syllable.suggestions.girls.length) ? `<div style="margin-top:6px;font-size:.9rem"><span>नाम-सुझाव</span> — <span>लड़का</span>: ${esc(((EN() && a.name_syllable.suggestions.boys_en) || a.name_syllable.suggestions.boys).join(', ') || '—')} · <span>लड़की</span>: ${esc(((EN() && a.name_syllable.suggestions.girls_en) || a.name_syllable.suggestions.girls).join(', ') || '—')}</div>` : '');
  const g = P.ghata;
  if (g) $('patri2').innerHTML += `<details style="margin-top:8px"><summary>घात चक्र (ड्राफ़्ट)</summary>` + kv([
    ['मास', esc(g.masa_hi)], ['तिथि', esc(g.tithi)], ['वार', esc(g.vara_hi)], ['नक्षत्र', esc(g.nakshatra_hi)], ['योग', esc(g.yoga_hi)],
    ['करण', esc(g.karana_hi)], ['प्रहर', g.prahar], ['चंद्र', esc(g.chandra_hi)], ['स्त्री चंद्र', esc(g.stri_chandra_hi)],
  ]) + `<div class="muted" style="font-size:.8rem">घात चक्र में ये मास, तिथि, वार आदि जातक के लिए परंपरा में सावधानी के समय माने गए हैं। सारणी विद्वान-समीक्षा के अधीन है।</div></details>`;
}
function render(c) {
  chart = c;
  $('out').hidden = false; if (window.showTab) window.showTab('t-kundali');
  $('note').textContent = `गणना इंजन: ${c.backend}. ${c.backend_note}`;
  $('warns').hidden = !c.input_warnings.length; $('warns').innerHTML = c.input_warnings.map(w => '⚠ ' + esc(w.text_hi)).join('<br>');
  const m = c.planets.find(p => p.name === 'Moon');
  $('summary').innerHTML = `<span>लग्न: <b>${esc(c.lagna.sign_name_hi)}</b> ${esc(c.lagna.dms)} (${esc(c.lagna.nakshatra_hi)} पाद ${c.lagna.pada}) ·
    चंद्र राशि: <b>${esc(m.sign_name_hi)}</b> · जन्म नक्षत्र: <b>${esc(m.nakshatra_hi)}</b> पाद ${m.pada} · अयनांश (लाहिरी): ${esc(c.ayanamsa_dms)} · भाव पद्धति: राशि-भाव (whole sign)</span>`;
  renderTiles(c); renderToday(c);
  if (window.renderAskSuggestions) window.renderAskSuggestions(c);
  try { const q = new URLSearchParams({n: c.input.name || '', d: c.input.date, t: c.input.time, tz: c.input.tz, lat: c.input.lat, lon: c.input.lon}); history.replaceState(null, '', location.pathname + '?' + q); } catch (e) {}
  const fc = $('formcard'); fc.classList.add('compact');
  window.updateFormSum = () => {
    const near = (window.placesList || []).map(pl => ({pl, d: Math.hypot(pl.lat - c.input.lat, pl.lon - c.input.lon)})).sort((a, b) => a.d - b.d)[0];
    const placeName = $('citysearch').value || (near && near.d < 0.25 ? near.pl.hi : '');
    $('formsum').innerHTML = `<b>${esc(c.input.name || 'कुंडली')}</b> · ${esc(c.input.date)} ${esc(c.input.time)} · ${esc(placeName)} <span class="muted">(${c.input.lat}, ${c.input.lon})</span>`;
  };
  window.updateFormSum();
  renderPatri(c);
  if (c.sensitivity) {
    const S = c.sensitivity; $('senswhy').textContent = S.note_hi;
    const f = v => v == null ? '—' : v + ' मिनट';
    $('sens').innerHTML = `<table><tr><th></th><th>पहले</th><th>बाद</th><th>स्थिति</th></tr>` + Object.values(S.items).map(v =>
      `<tr><td>${esc(v.label_hi)}</td><td>${f(v.minutes_earlier)}</td><td>${f(v.minutes_later)}</td><td class="${v.stable_within_15_min ? 'yes' : ''}">${v.stable_within_15_min ? 'स्थिर (15 मिनट तक)' : v.stable_within_5_min ? 'सावधान (5-15 मिनट)' : 'संवेदनशील (5 मिनट से कम)'}</td></tr>`).join('') + '</table>';
  }
  setupRectify();
  loadTodayPanchang(+$('lat').value, +$('lon').value, ($('tz').value || '').trim());
  if (c.lalkitab) {
    const L = c.lalkitab; $('lkwhy').textContent = L.views_note_hi;
    $('lktable').innerHTML = `<table><tr><th>ग्रह</th><th>पक्का घर</th><th>घर (लग्न से)</th><th>घर (मेष से)</th><th>स्थिति</th><th>उपाय (ड्राफ़्ट)</th></tr>` +
      L.planets.map(r => `<tr><td>${esc(r.name_hi)}</td><td>${r.pakka_ghar}</td><td>${r.views.lagna.house}</td><td>${r.views.aries.house}</td><td>${esc(r.views.aries.text_hi)}</td><td class="muted">${esc(r.upay_hi)}</td></tr>`).join('') + `</table><div class="muted" style="font-size:.8rem">${esc(L.disclaimer_hi)}</div>`;
    $('lkyear').value = $('lkyear').value || new Date().getFullYear();
    $('lkgo').onclick = async () => {
      $('lkverr').textContent = ''; $('lkvout').innerHTML = '';
      try {
        const r = await apiFetch('/v1/lalkitab/varshphal', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({...window.lastBody, year: +$('lkyear').value})});
        const v = await r.json(); if (!r.ok) throw new Error(v.detail || 'त्रुटि');
        $('lkvnote').textContent = `${v.from} से ${v.to}: जीवन का ${v.year_of_life}वाँ वर्ष। ${v.method_note_hi}` + (v.source_typo ? ` (स्रोत की छपी सारणी में इस वर्ष की पंक्ति में एक अंक दोहराया है: ${v.source_typo})` : '');
        $('lkvout').innerHTML = `<table><tr><th>ग्रह</th><th>जन्म घर</th><th>इस वर्ष का घर</th><th>स्थिति</th></tr>` + v.planets.map(p => `<tr><td>${esc(p.name_hi)}</td><td>${p.natal_house}</td><td><b>${p.annual_house}</b></td><td>${esc(p.text_hi)}</td></tr>`).join('') + '</table>';
      } catch (e) { $('lkverr').textContent = 'त्रुटि: ' + e.message; }
    };
  }
  if (c.kp) {
    const K = c.kp, H = n => c.planets.find(x => x.name === n)?.name_hi || n;
    $('kpwhy').textContent = K.note_hi + ` (KP अयनांश ${K.ayanamsa.toFixed(4)}°)`;
    const dm = d => `${Math.floor(d)}°${String(Math.round((d % 1) * 60)).padStart(2, '0')}′`;
    $('kpcusps').innerHTML = `<table><tr><th>भाव-स्पष्ट</th><th>राशि</th><th>अंश</th><th>राशि-स्वामी</th><th>नक्षत्र-स्वामी</th><th>उप-स्वामी</th><th>उप-उप</th></tr>` +
      K.cusps.map(x => `<tr><td>${x.house}</td><td>${esc(x.sign_name_hi)}</td><td>${dm(x.degree_in_sign)}</td><td>${esc(H(x.sign_lord))}</td><td>${esc(H(x.star_lord))}</td><td><b>${esc(H(x.sub_lord))}</b></td><td>${esc(H(x.sub_sub_lord))}</td></tr>`).join('') + '</table>';
    $('kpplanets').innerHTML = `<table><tr><th>ग्रह</th><th>राशि</th><th>अंश</th><th>भाव (KP)</th><th>नक्षत्र-स्वामी</th><th>उप-स्वामी</th><th>उप-उप</th></tr>` +
      Object.entries(K.planets).map(([n, v]) => `<tr><td>${esc(v.name_hi)}${v.retrograde ? ' <sup>व</sup>' : ''}</td><td>${esc(v.sign_name_hi)}</td><td>${dm(v.degree_in_sign)}</td><td>${v.house}</td><td>${esc(H(v.star_lord))}</td><td><b>${esc(H(v.sub_lord))}</b></td><td>${esc(H(v.sub_sub_lord))}</td></tr>`).join('') + '</table>';
    const L = a => a.length ? a.map(H).map(esc).join(', ') : '—';
    $('kpsig').innerHTML = `<table><tr><th>भाव</th><th>क: भावस्थ ग्रहों के नक्षत्र में</th><th>ख: भावस्थ</th><th>ग: भावेश के नक्षत्र में</th><th>घ: भावेश</th></tr>` +
      Object.entries(K.significators).map(([h, s]) => `<tr><td>${h}</td><td>${L(s.a_in_star_of_occupants)}</td><td>${L(s.b_occupants)}</td><td>${L(s.c_in_star_of_owners)}</td><td>${L(s.d_owners)}</td></tr>`).join('') + '</table>';
  }
  if (c.kp && c.kp.ruling_planets) {
    const R = c.kp.ruling_planets, H = n => c.planets.find(x => x.name === n)?.name_hi || n;
    $('kprp').innerHTML = `<table><tr><th>वार-स्वामी</th><th>लग्न राशि/नक्षत्र/उप</th><th>चंद्र राशि/नक्षत्र/उप</th><th>क्रम</th></tr><tr><td>${esc(H(R.day_lord))}</td>
      <td>${esc(H(R.lagna_sign_lord))} / ${esc(H(R.lagna_star_lord))} / <b>${esc(H(R.lagna_sub_lord))}</b></td><td>${esc(H(R.moon_sign_lord))} / ${esc(H(R.moon_star_lord))} / <b>${esc(H(R.moon_sub_lord))}</b></td>
      <td>${R.ranked.map(H).map(esc).join(', ')}${R.agents.length ? ' (+ ' + R.agents.map(H).map(esc).join(', ') + ')' : ''}</td></tr></table><div class="muted" style="font-size:.8rem">${esc(R.note_hi)}</div>`;
  }
  if (c.jaimini && c.jaimini.chara_dasha) {
    const D = c.jaimini.chara_dasha; $('cdwhy').textContent = D.note_hi;
    $('cdrun').innerHTML = D.running ? `<p>अभी: <b>${esc(D.running.sign_name_hi)}</b> महादशा (${esc(D.running.start)} → ${esc(D.running.end)})${D.running.antardasha ? `, अंतर्दशा <b>${esc(D.running.antardasha.sign_name_hi)}</b> (${esc(D.running.antardasha.start)} → ${esc(D.running.antardasha.end)})` : ''}</p>` : '<p class="muted">जन्म से 120 वर्ष के बाहर।</p>';
    $('cdtable').innerHTML = `<table><tr><th>राशि</th><th>वर्ष</th><th>आरंभ</th><th>समाप्ति</th></tr>` + D.periods.map(p => `<tr><td>${esc(p.sign_name_hi)}</td><td>${p.years}</td><td>${esc(p.start)}</td><td>${esc(p.end)}</td></tr>`).join('') + '</table>';
  }
  if (c.jaimini) {
    const J = c.jaimini; $('jmwhy').textContent = J.note_hi + ` कारकांश: ${J.karakamsa.sign_name_hi}।`;
    $('jmkarakas').innerHTML = `<table><tr><th>कारक</th><th>ग्रह</th><th>अंश</th><th>विषय</th></tr>` +
      J.chara_karakas.scheme7.map(k => `<tr><td>${esc(k.karaka_hi)}</td><td><b>${esc(k.planet_hi)}</b></td><td>${k.degree_in_sign}°</td><td class="muted">${esc(k.signifies_hi)}</td></tr>`).join('') + '</table>' +
      `<details><summary>8-कारक (राहु सहित)</summary><div class="muted">${J.chara_karakas.scheme8.map(k => `${esc(k.karaka_hi)}: ${esc(k.planet_hi)}`).join(' · ')}</div></details>`;
    $('jmpadas').innerHTML = `<table><tr><th>पद</th><th>भाव</th><th>पद की राशि</th><th>लग्न से भाव</th></tr>` +
      J.arudha_padas.map(p => `<tr><td>${esc(p.name_hi)}</td><td>${p.house}</td><td><b>${esc(p.pada_sign_name_hi)}</b>${p.exception_applied ? ' <span class="chip">अपवाद</span>' : ''}</td><td>${p.pada_house}</td></tr>`).join('') + '</table>';
  }
  if (c.life_transits) {
    const L = c.life_transits; $('ltwhy').textContent = L.note_hi;
    const ST = {past: 'बीत चुकी', running: 'चल रही', future: 'आगामी'};
    const sade = L.sade_sati_windows.map(w => `<li><b>${esc(w.start)} → ${esc(w.end)}</b> <span class="chip ${w.status === 'running' ? 'yes' : ''}">${ST[w.status]}</span><br><span class="muted">${w.phases.map(p => `${esc(p.phase_hi)}: ${esc(p.start)}–${esc(p.end)}`).join(' · ')}</span></li>`).join('');
    const ash = L.ashtama_shani.map(a => `${esc(a.start)}–${esc(a.end)}`).join(', ');
    const kan = L.kantaka_shani.map(a => `${esc(a.start)}–${esc(a.end)}`).join(', ');
    $('ltsade').innerHTML = `<p><b>साढ़ेसाती</b></p><ul>${sade || '<li class="muted">इस अवधि में नहीं</li>'}</ul><p><b>अष्टम शनि:</b> ${ash || '—'}<br><b>कंटक शनि (चौथा):</b> ${kan || '—'}</p>`;
    $('ltjup').innerHTML = `<table><tr><th>राशि</th><th>चंद्र से भाव</th><th>आरंभ</th><th>समाप्ति</th><th></th></tr>` + L.jupiter_periods.map(j => `<tr><td>${esc(j.sign_name_hi)}</td><td>${j.house_from_moon}</td><td>${esc(j.start)}</td><td>${esc(j.end)}</td><td class="${j.favourable ? 'yes' : 'muted'}">${j.favourable ? 'शुभ' : '–'}</td></tr>`).join('') + '</table>';
  }
  if (c.transit_calendar) {
    const T = c.transit_calendar; $('tcwhy').textContent = T.note_hi;
    $('tcingress').innerHTML = T.ingress.length ? '<ul>' + T.ingress.map(g => `<li><b>${esc(g.date)}</b>: ${esc(g.planet_hi)} ${esc(g.from_sign_hi)} → <b>${esc(g.to_sign_hi)}</b> (चंद्र से ${g.house_from_moon}, लग्न से ${g.house_from_lagna})</li>`).join('') + '</ul>' : '<p class="muted">अगले 12 महीनों में धीमे ग्रहों का कोई राशि-प्रवेश नहीं।</p>';
    const P = ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];
    $('tctable').innerHTML = `<table><tr><th>माह</th>${P.map(p => `<th>${esc(c.planets.find(x => x.name === p).name_hi)}</th>`).join('')}</tr>` +
      T.months.map(m => `<tr><td>${esc(m.month)}</td>${P.map(p => `<td>${esc(m.planets[p].sign_name_hi)}${m.planets[p].retrograde && !['Rahu','Ketu'].includes(p) ? '<sup>व</sup>' : ''}<span class="muted"> ${m.planets[p].house_from_moon}</span></td>`).join('')}</tr>`).join('') + '</table><div class="muted" style="font-size:.8rem">राशि के साथ छोटा अंक = चंद्र से भाव। व = वक्री।</div>';
  }
  if (c.chalit) {
    const ch = c.chalit;
    $('chwhy').textContent = ch.note_hi;
    const moved = ch.moved.length ? ch.moved.map(m => `<li>${esc(m.planet_hi)}: राशि-भाव ${m.rasi_house} → चलित भाव ${m.chalit_house}</li>`).join('') : '<li>सभी ग्रह राशि-भाव वाले भाव में ही हैं।</li>';
    $('chalit').innerHTML = `<p>दशम भाव-मध्य (MC): <b>${esc(ch.mc_sign_name_hi)} ${esc(ch.mc_dms)}</b></p><ul>${moved}</ul>` +
      `<details><summary>भाव-मध्य (12)</summary><table><tr><th>भाव</th><th>राशि</th><th>अंश</th></tr>${ch.cusps.map(x => `<tr><td>${x.house}</td><td>${esc(x.sign_name_hi)}</td><td>${esc(x.dms)}</td></tr>`).join('')}</table></details>`;
  }
  const pm = Object.fromEntries(c.planets.map(p => [p.name, p]));
  const d1 = c.houses.map(h => ({sign:h.sign, planets:h.planets.map(n => ({name:n, short:pm[n].short_hi, retro:pm[n].retrograde, deg: Math.floor(pm[n].degree_in_sign), title: `${pm[n].name_hi} ${pm[n].dms} ${pm[n].nakshatra_hi} ${pm[n].pada}`}))}));
  // Chandra / Surya kundali: the same planets counted from the Moon's or the Sun's sign as the first house
  const refSign = window.chartView === 'moon' ? pm.Moon.sign : window.chartView === 'sun' ? pm.Sun.sign : null;
  const d1v = refSign === null ? d1 : Array.from({length: 12}, (_, i) => { const sg = (refSign + i) % 12; const h = c.houses.find(x => x.sign === sg); return {sign: sg, planets: h ? d1[c.houses.indexOf(h)].planets : []}; });
  drawChart($('d1'), d1v, 'd1'); renderVarga($('vsel').value);
  renderMuhurta(c.day);

  $('ptable').innerHTML = `<table><tr><th>ग्रह</th><th>राशि</th><th>अंश</th><th>भाव</th><th>नक्षत्र (पाद)</th><th>स्थिति</th></tr>` +
    c.planets.map(p => `<tr><td><a href="#" data-p="${esc(p.name)}">${esc(p.name_hi)}</a></td><td>${esc(p.sign_name_hi)}</td><td>${esc(p.dms)}</td><td>${p.house}</td><td>${esc(p.nakshatra_hi)} (${p.pada})</td><td>${p.retrograde?'वक्री ':''}${esc(DIGNITY_HI[p.dignity]||'')}</td></tr>`).join('') +
    (c.outer_planets || []).map(p => `<tr class="muted"><td>${esc(p.name_hi)}</td><td>${esc(p.sign_name_hi)}</td><td>${esc(p.dms)}</td><td>${p.house}</td><td>${esc(p.nakshatra_hi)} (${p.pada})</td><td>${p.retrograde ? 'वक्री' : ''} <span>बाह्य ग्रह</span></td></tr>`).join('') + `</table>` +
    `<div class="muted" style="font-size:.8rem"><span>राहु-केतु</span>: <span>${c.input?.node_type === 'true' ? 'सत्य (true) नोड' : 'मध्यम (mean) नोड'}</span> · <span>बाह्य ग्रह (यूरेनस, नेपच्यून, प्लूटो) केवल संदर्भ के लिए; दशा, योग, बल में प्रयुक्त नहीं।</span></div>`;
  $('ptable').onclick = e => { const a = e.target.closest('a[data-p]'); if (a) { e.preventDefault(); showPlanet(a.dataset.p); } };

  const pc = c.panchang;
  $('panchang').innerHTML = `<table>
    <tr><th>वार</th><td>${esc(pc.vara.name_hi)}</td></tr>
    <tr><th>तिथि</th><td>${esc(pc.tithi.paksha_hi)} ${esc(pc.tithi.name_hi)} (${pc.tithi.number})</td></tr>
    <tr><th>नक्षत्र</th><td>${esc(pc.nakshatra.name_hi)} पाद ${pc.nakshatra.pada}</td></tr>
    <tr><th>योग</th><td>${esc(pc.yoga.name_hi)}</td></tr>
    <tr><th>करण</th><td>${esc(pc.karana.name_hi)}</td></tr></table>
    <div class="muted" style="font-size:.8rem">${esc(pc.note)}</div>`;

  // Ashtakavarga: houses counted from the lagna
  const av = c.ashtakavarga, AVBAND = {strong:'मज़बूत', medium:'मध्यम', weak:'कमज़ोर'};
  const hsign = h => SIGNS_HI[(c.lagna.sign + h) % 12];
  $('avwhy').textContent = av.why_hi;
  $('avsav').innerHTML = `<table><tr><th>भाव</th>${av.sav.by_house.map((_, h) => `<th>${h + 1}<br><span class="muted">${hsign(h)}</span></th>`).join('')}<th>कुल</th></tr>
    <tr><th>SAV</th>${av.sav.by_house.map((v, h) => `<td><b>${v}</b><br><span class="chip ${av.sav.bands[h]==='strong'?'yes':'muted'}">${AVBAND[av.sav.bands[h]]}</span></td>`).join('')}<td><b>${av.sav.total}</b></td></tr></table>`;
  $('avbav').innerHTML = `<table><tr><th>ग्रह</th>${av.sav.by_house.map((_, h) => `<th>${h + 1}</th>`).join('')}<th>कुल</th></tr>` +
    Object.entries(av.bav).map(([pl, r]) => `<tr><th>${esc(planetMap()[pl].name_hi)}</th>${r.by_house.map(v => `<td>${v}</td>`).join('')}<td><b>${r.total}</b></td></tr>`).join('') + '</table>';

  // Gochara (current transits)
  const go = c.gochara, GOV = {supportive:'सहायक', mixed:'मिश्रित', challenging:'कठिन'}, SSP = {rising:'पहला चरण', peak:'मध्य चरण', setting:'अंतिम चरण'};
  $('gowhy').textContent = go.why_hi + ' (गणना: ' + go.as_of.slice(0, 10) + ')';
  $('gosati').innerHTML = go.sade_sati.active
    ? `<p><span class="chip">साढ़ेसाती</span> शनि जन्म-चंद्र राशि से ${go.sade_sati.saturn_from_moon === 12 ? 'बारहवें' : go.sade_sati.saturn_from_moon === 1 ? 'पहले' : 'दूसरे'} भाव में है: ${SSP[go.sade_sati.phase]}। यह परंपरागत गणना है; असर चंद्र की स्थिति, दशा और शनि के बल पर निर्भर माना जाता है।</p>`
    : (go.sade_sati.ashtama ? '<p><span class="chip">अष्टम शनि</span> शनि जन्म-चंद्र से आठवें भाव में है (परंपरा में सावधानी का समय माना जाता है)।</p>' : '<p class="muted">अभी साढ़ेसाती नहीं है।</p>');
  $('gotable').innerHTML = `<table><tr><th>ग्रह</th><th>राशि</th><th>चंद्र से भाव</th><th>लग्न से भाव</th><th>बिंदु</th><th>संकेत</th></tr>` +
    go.planets.map(r => `<tr><td>${esc(r.name_hi)}${r.retrograde ? ' (व)' : ''}</td><td>${esc(r.sign_name_hi)} ${Math.floor(r.degree_in_sign)}°</td><td>${r.house_from_moon}</td><td>${r.house_from_lagna}</td>
      <td>${r.bindus ?? '–'}</td><td>${r.verdict ? `<span class="chip ${r.verdict==='supportive'?'yes':'muted'}">${GOV[r.verdict]}</span>` : '<span class="muted">–</span>'}${(r.vedha_by_hi || []).length ? ` <span class="chip" title="वेध">वेध: ${r.vedha_by_hi.map(esc).join(', ')}</span>` : ''}</td></tr>`).join('') + '</table>' +
    `<div style="margin-top:8px"><b>गोचर-फल (ड्राफ़्ट)</b><ul style="font-size:.92rem">${go.planets.filter(r => r.text_hi).map(r => `<li>${esc(r.text_hi)}</li>`).join('')}</ul></div>`;

  // Partial strength
  const stg = c.strength;
  $('stwhy').textContent = stg.why_hi + ' ' + stg.missing_hi;
  $('sttable').innerHTML = `<table><tr><th>ग्रह</th><th>स्थान</th><th>दिक्</th><th>काल</th><th>चेष्टा</th><th>दृग्</th><th>नैसर्गिक</th><th>कुल</th><th>रूप</th><th>क्रम</th><th>इष्ट</th><th>कष्ट</th></tr>` +
    stg.planets.map(r => `<tr><td>${esc(r.name_hi)}</td><td>${r.sthana}</td><td>${r.dig}</td><td>${r.kala}</td><td>${r.cheshta}</td><td>${r.drik}</td><td>${r.naisargika}</td><td><b>${r.total}</b></td><td>${r.rupas}</td><td>${r.rank}</td><td class="yes">${r.ishta}</td><td>${r.kashta}</td></tr>`).join('') + '</table>';

  $('vyear').value = $('vyear').value || (new Date().getFullYear());

  // Life timeline
  const tl = c.timeline, PH = {past:'बीता', running:'चल रही', future:'आगे'};
  $('tlnote').textContent = tl.note_hi;
  $('tl').innerHTML = tl.periods.map(m => `<details ${m.phase==='running'?'open':''} style="margin:6px 0;${m.phase==='past'?'opacity:.75':''}">
    <summary><b>${esc(m.lord_hi)} महादशा</b> · आयु ${m.age_start}–${m.age_end} वर्ष (${m.start.slice(0,4)}–${m.end.slice(0,4)})
      <span class="chip ${m.phase==='running'?'yes':'muted'}">${PH[m.phase]}</span>
      <span class="chip muted">${esc(m.profile.tag_hi)}</span></summary>
    <div>${esc(m.text_hi)}</div>
    <div class="muted" style="font-size:.85rem;margin-top:4px">अंतर्दशा: ${m.antardashas.map(a => `<span style="${a.phase==='running'?'font-weight:700;color:var(--accent)':''}">${esc(a.lord_hi)} (${a.start.slice(0,7)}) · ${esc(a.themes_hi.join('/'))}</span>`).join(' → ')}</div>
  </details>`).join('');

  // year overlay: dasha x Saturn/Jupiter double transit
  const ov = tl.overlay;
  if (ov && $('tl')) {
    const thisYear = new Date().getFullYear();
    const ovRows = ov.rows.map(r => `<tr${r.year === thisYear ? ' style="font-weight:700"' : ''}${r.year < thisYear ? ' class="muted"' : ''}><td>${r.year}</td><td>${r.age}</td><td>${esc(r.mahadasha_hi || '—')} / ${esc(r.antardasha_hi || '—')}</td><td>${r.saturn_house}</td><td>${r.jupiter_house}</td><td>${r.sade_sati ? '<span class="chip muted">साढ़ेसाती</span>' : r.ashtama_shani ? '<span class="chip muted">अष्टम शनि</span>' : ''}</td><td>${r.key_houses.map((h, i) => `<span class="chip ${r.dasha_supports.includes(h) ? 'yes' : ''}">${h} <span>${esc(r.key_hi[i])}</span></span>`).join(' ') || '—'}</td></tr>`).join('');
    const box = document.createElement('div'); box.innerHTML = `<details style="margin-top:10px"><summary><b>वर्ष-वार दोहरा गोचर (शनि + गुरु) और दशा</b></summary>
      <div class="muted" style="font-size:.85rem">${esc(ov.note_hi)} <span class="chip yes">हरा</span> = वही भाव चल रही महादशा के स्वामी से भी जुड़ा।</div>
      <div style="overflow:auto"><table><tr><th>वर्ष</th><th>आयु</th><th>महादशा / अंतर्दशा</th><th>शनि भाव</th><th>गुरु भाव</th><th>शनि-चरण</th><th>दोहरा गोचर (मुख्य भाव)</th></tr>${ovRows}</table></div></details>`;
    $('tl').parentNode.appendChild(box);
  }

  const yrow = y => `<details><summary>${esc(y.name_hi)} <span class="chip ${y.present?'yes':'muted'}">${y.present?'बना है':'नहीं'}</span></summary><div class="muted">${esc(y.why_hi)}${y.context_hi ? ` <span>${esc(y.context_hi)}</span>` : ''} <i>(ड्राफ़्ट: विद्वान-समीक्षा बाकी)</i></div></details>`;
  const yp = c.yogas.filter(y => y.present), ya = c.yogas.filter(y => !y.present);
  $('yogas').innerHTML = `<p class="muted" style="font-size:.85rem">${c.yogas.length} योग जाँचे गए (शास्त्रीय, पंच-महापुरुष, 32 नाभस आकृति-योग, युति-योग); ${yp.length} बने हैं।</p>` + (yp.map(yrow).join('') || '<div class="muted">कोई विशेष योग नहीं बना।</div>') +
    `<details style="margin-top:8px"><summary class="muted">नहीं बने योग (${ya.length})</summary>${ya.map(yrow).join('')}</details>`;

  $('readings').innerHTML = c.readings.length ? c.readings.map(r => `<details open><summary><b>${esc(planetMap()[r.planet].name_hi)}</b> — भाव ${r.house}</summary>
      <div>${esc(r.text_hi)}</div>
      <div class="muted" style="font-size:.8rem">क्यों: ${esc(r.because.planet)} → भाव ${r.because.house}, राशि ${esc(r.because.sign)}. स्रोत: ${esc(r.source?.text)} · स्थिति: ${esc(r.review_status)}</div></details>`).join('')
    : '<span class="muted">कोई नियम लागू नहीं हुआ।</span>';

  // nadi (BNN)
  const N = c.nadi;
  if (N) {
    const EN2 = (window.getLang ? window.getLang() : 'hi') === 'en';
    const tx = o => esc(EN2 ? o.en : o.hi);
    $('nadi').innerHTML = `<div class="muted" style="font-size:.85rem">${tx({hi: N.note_hi, en: N.note_en})}</div>` +
      N.lines.map(l => `<p style="margin:6px 0"><b><span>${esc(l.topic_hi)}</span></b>: <span>${tx(l)}</span></p>`).join('') +
      (N.jupiter_clock.length ? `<details open><summary><span>गुरु-गोचर घड़ी</span></summary>${N.jupiter_clock.map(j => `<div><span>${tx(j)}</span></div>`).join('')}</details>` : '') +
      `<div class="muted" style="font-size:.8rem;margin-top:6px"><span>नाड़ी (कूट)</span>: <span>${esc(N.nadi_kuta.name_hi)}</span> · <span>नाड़ी-अंश</span>: <span>चंद्र</span> ${N.nadi_amsha.moon}/150, <span>लग्न</span> ${N.nadi_amsha.lagna}/150</div>`;
  }
  // doshas and remedies
  const D = c.doshas || {};
  (() => {   // quick strip under the tiles: doshas at a glance + remedies / gemstones / shop
    const en = (window.getLang ? window.getLang() : 'hi') === 'en', ss = c.gochara && c.gochara.sade_sati;
    const flag = (on, hi, enl) => on ? `<span class="kf bad">${en ? enl : hi}</span>` : '';
    const fl = flag(D.mangal && D.mangal.present, 'मंगल दोष', 'Mangal dosha') + flag(D.kaal_sarp && D.kaal_sarp.present, 'कालसर्प', 'Kaal Sarp') + flag(D.pitru && D.pitru.present, 'पितृ दोष', 'Pitru dosha') + flag(ss && ss.active, 'साढ़ेसाती', 'Sade Sati');
    $('kact').innerHTML = `<div class="kfs">${fl || `<span class="kf good">${en ? 'No major dosha' : 'कोई बड़ा दोष नहीं'}</span>`}</div><div class="kbtns"><button type="button" onclick="window.showSub('s-bhav')">🔮 ${en ? 'Predictions' : 'भविष्यफल'}</button><button type="button" class="ghost" data-go="t-upay">🪔 ${en ? 'Remedies' : 'उपाय'}</button><button type="button" class="ghost" data-go="t-upay" data-scroll="ratnacard">💎 ${en ? 'Which gemstone' : 'कौन-सा रत्न'}</button><button type="button" class="ghost" data-go="t-shop">🛍️ ${en ? 'Gem shop' : 'रत्न शॉप'}</button></div>`;
  })();
  const ENM = (window.getLang ? window.getLang() : 'hi') === 'en';
  const T = (o, k) => esc(ENM && o[k + '_en'] != null ? o[k + '_en'] : o[k + '_hi']);
  const dRow = (title, d) => `<details ${d.present ? 'open' : ''}><summary>${title} <span class="chip ${d.present ? '' : 'yes'}">${d.present ? (d.partial ? '<span>आंशिक</span>' : d.level ? '<span>' + ({low: 'परिहार सहित', medium: 'मध्यम', high: 'प्रबल'}[d.level] || 'है') + '</span>' : '<span>है</span>') : '<span>नहीं</span>'}</span></summary><div><span>${T(d, 'text')}</span></div><div class="muted" style="font-size:.8rem"><span>${T(d, 'note')}</span></div></details>`;
  if (D.kaal_sarp) $('doshas').innerHTML = dRow('<span>कालसर्प योग</span>', D.kaal_sarp) + dRow('<span>पितृ दोष</span>', D.pitru) + dRow('<span>मंगल दोष</span>', D.mangal) +
    `<div class="muted" style="font-size:.8rem;margin-top:6px"><span>साढ़ेसाती</span>: <span>${c.gochara?.sade_sati?.active ? ({rising: 'पहला', peak: 'मध्य', setting: 'अंतिम'}[c.gochara.sade_sati.phase] + ' चरण चल रहा') : 'अभी नहीं'}</span></div>`;
  const R = D.remedies;
  if (R) $('remedies').innerHTML = `<table>${R.gemstones.map(g => `<tr><td><b>${T(g, 'gem')}</b>${g.primary ? ' ★' : ''}</td><td><span>${T(g, 'role')}</span> (${ENM ? esc(g.planet) : esc(g.planet_hi)})</td><td class="muted"><span>${esc(g.day_hi)}</span>, <span>${esc(g.finger_hi)}</span></td></tr>`).join('')}</table>
    <div style="margin-top:6px"><span>रुद्राक्ष</span>: <span>${T(R.rudraksha, 'text')}</span></div>
    ${R.ishta_devata ? `<div><span>इष्ट देवता</span>: <span>${T(R.ishta_devata, 'text')}</span></div>` : ''}
    <div><span>लग्नेश मंत्र</span>: <b>${esc(R.mantra_hi)}</b></div>
    <div class="muted" style="font-size:.8rem;margin-top:6px"><span>टालें</span>: ${(ENM ? R.avoid_planets : R.avoid_planets_hi).map(x => `<span>${esc(x)}</span>`).join(', ')} <span>के रत्न</span> · <span>${T(R, 'note')}</span></div>`;
  // yogini dasha
  const Y = c.yogini_dasha;
  const YN = o => esc(ENM ? o.name : o.name_hi), YL = o => esc(ENM ? o.lord : o.lord_hi);
  if (Y && Y.running) $('yogini').innerHTML = `<p><b><span>अभी चल रही</span>:</b> ${YN(Y.running.mahadasha)} (${YL(Y.running.mahadasha)}) ${Y.running.mahadasha.start} → ${Y.running.mahadasha.end}${Y.running.antardasha ? ` · <span>अंतर</span> ${YN(Y.running.antardasha)} (${Y.running.antardasha.start} → ${Y.running.antardasha.end})` : ''}</p>
    <div class="muted" style="font-size:.85rem">${T(Y.running.mahadasha, 'text')}</div>` +
    Y.periods.filter(p => p.end >= '1950').slice(0, 12).map(p => `<details><summary>${YN(p)} (${YL(p)}, ${p.years} <span>वर्ष</span>) — ${p.start} → ${p.end}</summary><table>${p.antardashas.map(a => `<tr><td>${YN(a)}</td><td>${a.start}</td><td>${a.end}</td></tr>`).join('')}</table></details>`).join('') +
    `<div class="muted" style="font-size:.8rem">${T(Y, 'note')}</div>`;
  else if (Y) $('yogini').innerHTML = `<div class="muted">${T(Y, 'note')}</div>`;

  const run = c.dasha_running, lbl = ['महादशा','अंतर्दशा','प्रत्यंतर'];
  const fmt = s => s.slice(0,10);
  const pr = c.pratyantars_now || [];
  const prHtml = pr.length ? `<details open><summary>चल रही अंतर्दशा के प्रत्यंतर</summary><table><tr><th>प्रत्यंतर</th><th>आरंभ</th><th>समाप्ति</th></tr>${pr.map(p => `<tr${p.running ? ' style="font-weight:700"' : ''}><td>${esc(p.lord_hi)}${p.running ? ' ◀' : ''}</td><td>${fmt(p.start)}</td><td>${fmt(p.end)}</td></tr>`).join('')}</table></details>` : '';
  $('dasha').innerHTML = `<p><b>अभी चल रही:</b> ${run.map(r => `${lbl[r.level-1]} ${esc(KBname(r.lord))} (${fmt(r.start)} → ${fmt(r.end)})`).join(' · ')}</p>${prHtml}` +
    c.dasha.mahadashas.map(md => `<details><summary>${esc(KBname(md.lord))} महादशा — ${fmt(md.start)} → ${fmt(md.end)}</summary>
      <table>${(md.children||[]).map(ad => `<tr><td>${esc(KBname(ad.lord))}</td><td>${fmt(ad.start)}</td><td>${fmt(ad.end)}</td></tr>`).join('')}</table></details>`).join('');
}
const RC_EVENTS = {marriage:'विवाह', child:'संतान', job:'नौकरी/कार्य', property:'संपत्ति', travel:'विदेश/यात्रा', education:'शिक्षा'};
function rcEventRow() {
  const row = document.createElement('div'); row.className = 'rcrow'; row.style.cssText = 'display:flex;gap:8px;align-items:center';
  row.innerHTML = `<select class="rctype" style="width:auto">${Object.entries(RC_EVENTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <input class="rcyear" type="number" min="1900" max="2100" placeholder="वर्ष" style="max-width:110px">
    <button type="button" class="ghost" style="width:auto" onclick="this.parentNode.remove()">हटाइए</button>`;
  return row;
}
function setupRectify() {
  if (window._rcReady) return; window._rcReady = true;
  $('rcadd').onclick = () => $('rcevents').appendChild(rcEventRow());
  $('rcgo').onclick = async () => {
    $('rcerr').textContent = ''; $('rcout').innerHTML = '<div class="muted">गणना हो रही है…</div>';
    const events = [...document.querySelectorAll('#rcevents .rcrow')].map(r => ({type: r.querySelector('.rctype').value, year: +r.querySelector('.rcyear').value})).filter(e => e.year);
    try {
      const r = await apiFetch('/v1/rectify', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({...window.lastBody, range_min: +$('rcrange').value, step_min: +$('rcstep').value, events})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const scored = events.length;
      const rows = d.windows.map(w => `<tr${w.contains_given_time ? ' style="font-weight:700"' : ''}><td>${w.from} – ${w.to}${w.contains_given_time ? ' ◀' : ''}</td><td>${esc(w.lagna_hi)}</td><td>${esc(w.navamsa_lagna_hi)}</td><td>${esc(w.moon_nakshatra_hi)}</td>${scored ? `<td class="${w.event_hits === scored ? 'yes' : ''}">${w.event_hits}/${scored}</td>` : ''}</tr>`).join('');
      const best = scored ? `<p><b>घटनाओं से सबसे मेल खाती अवधियाँ:</b> ${d.ranked.map(w => `${w.from}–${w.to} (${esc(w.lagna_hi)}, ${w.event_hits}/${scored})`).join(' · ')}</p>` : '';
      const detail = scored && d.ranked[0] ? `<details><summary>शीर्ष अवधि की दशा-जाँच</summary><table><tr><th>घटना</th><th>वर्ष</th><th>दशा / अंतर्दशा</th><th>मेल</th></tr>${d.ranked[0].event_detail.map(e => `<tr><td>${esc(e.type_hi)}</td><td>${e.year}</td><td>${e.lords_hi.join(' / ')}</td><td class="${e.supports ? 'yes' : ''}">${e.supports ? 'हाँ' : 'नहीं'}</td></tr>`).join('')}</table></details>` : '';
      $('rcout').innerHTML = `${best}<table><tr><th>समय</th><th>लग्न</th><th>नवांश-लग्न</th><th>चंद्र-नक्षत्र</th>${scored ? '<th>घटना-मेल</th>' : ''}</tr>${rows}</table>${detail}<div class="muted" style="font-size:.8rem">${esc(d.note_hi)}</div>`;
    } catch (err) { $('rcout').innerHTML = ''; $('rcerr').textContent = 'त्रुटि: ' + err.message; }
  };
}
const HI = {Sun:'सूर्य',Moon:'चंद्र',Mars:'मंगल',Mercury:'बुध',Jupiter:'गुरु',Venus:'शुक्र',Saturn:'शनि',Rahu:'राहु',Ketu:'केतु'};
const KBname = n => HI[n] || n;
const DIGNITY_HI = {exalted:'उच्च', debilitated:'नीच', own:'स्वराशि'};

$('f').addEventListener('submit', async e => {
  e.preventDefault(); $('err').textContent = '';
  const body = {name:$('name').value || null, date:$('date').value, time:$('time').value, tz:$('tz').value.trim(), lat:+$('lat').value, lon:+$('lon').value, ayanamsa: $('ayan').value, node_type: $('nodetype').value};
  try {
    if (!KB.planets) {
      const [p, h, n, sg] = await Promise.all(['planets', 'houses', 'nakshatras', 'signs'].map(f => fetch(API + '/data/knowledge/' + f + '.json')));
      if (p.ok) KB.planets = await p.json(); if (h.ok) KB.houses = await h.json();
      if (n.ok) KB.nakshatras = await n.json(); if (sg.ok) KB.signs = await sg.json();
    }
    const r = await apiFetch('/v1/chart', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
    const data = await r.json();
    if (!r.ok) throw new Error(data.detail || 'त्रुटि');
    window.lastBody = body;
    render(data);
    renderNumerology(body);
  } catch (err) { $('err').textContent = 'त्रुटि: ' + err.message; }
});

// ---- WhatsApp daily updates (Vivid Relay)
(function waCard() {
  const waBody = () => {
    const b = window.lastBody || {};
    const kinds = [...document.querySelectorAll('#wa_kinds input:checked')].map(x => x.value).join(',');
    return {phone: $('wa_phone').value.trim(), name: b.name || null, lang: $('wa_lang').value, tz: b.tz || 'Asia/Kolkata', lat: b.lat ?? 28.61, lon: b.lon ?? 77.2,
            place: ($('city') && $('city').selectedOptions[0]?.textContent) || '', daily_time: $('wa_time').value || '06:30', want_panchang: $('wa_panchang').checked,
            want_rashifal: $('wa_rashifal').checked, vrat_alert: $('wa_alert').checked, vrat_kinds: kinds, weekly: $('wa_weekly').checked, weekly_day: 0, want_image: $('wa_image').checked,
            birth: b.date ? {date: b.date, time: b.time, tz: b.tz, lat: b.lat, lon: b.lon} : null};
  };
  const call = async (path, body) => {
    $('wa_err').textContent = '';
    const r = await apiFetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि'); return d;
  };
  $('wa_preview').onclick = async () => { try { const d = await call('/v1/notify/preview', waBody()); $('wa_out').textContent = d.daily + '\n\n' + d.weekly + (d.relay_ready ? '' : '\n\n(सर्वर पर Relay अभी सेट नहीं है — संदेश भेजे नहीं जाएँगे)'); } catch (e) { $('wa_err').textContent = e.message; } };
  $('wa_sub').onclick = async () => { try { const d = await call('/v1/notify/subscribe', waBody()); $('wa_verify_wrap').hidden = false;
      $('wa_out').textContent = d.sent ? `WhatsApp पर कोड भेजा गया (${d.phone})। नीचे कोड डालकर सत्यापित करें।` : `कोड भेजा नहीं जा सका: ${d.detail || ''}`; } catch (e) { $('wa_err').textContent = e.message; } };
  $('wa_verify').onclick = async () => { try { const d = await call('/v1/notify/verify', {phone: $('wa_phone').value.trim(), code: $('wa_code').value.trim()});
      $('wa_out').textContent = d.welcome_sent ? 'सत्यापित! पहला संदेश भेज दिया गया; अब रोज़ चुने हुए समय पर आएगा।' : `सत्यापित, पर पहला संदेश नहीं गया: ${d.detail || ''}`; $('wa_verify_wrap').hidden = true; } catch (e) { $('wa_err').textContent = e.message; } };
  $('wa_stop').onclick = async () => { try { await call('/v1/notify/unsubscribe', {phone: $('wa_phone').value.trim()}); $('wa_out').textContent = 'अपडेट बंद कर दिए गए।'; } catch (e) { $('wa_err').textContent = e.message; } };
})();
// ---- Kundali matching
const MPEOPLE = [['b','वर (Groom)','1990-05-17','06:45','0'], ['g','वधू (Bride)','1992-11-03','14:20','5']];
(function buildMatchForm() {
  const opts = $('city').innerHTML;
  $('mf').style.display = 'grid';
  $('mf').innerHTML = MPEOPLE.map(([k, lbl, d, t, ci]) => `
    <div style="grid-column:1/-1;font-weight:600;color:var(--accent);display:flex;gap:10px;align-items:center;flex-wrap:wrap">${lbl} <select id="${k}_saved" style="width:auto;font-weight:400;display:none"><option value="">सेव की गई कुंडली से भरें…</option></select></div>
    <div><label>नाम</label><input id="${k}_name"></div>
    <div><label>जन्म तारीख</label><input id="${k}_date" type="date" required value="${d}"></div>
    <div><label>जन्म समय</label><input id="${k}_time" type="time" required value="${t}"></div>
    <div><label>शहर खोजिए</label><input id="${k}_search" list="placelist" placeholder="शहर का नाम" autocomplete="off"></div>
    <div><label>या सूची से</label><select id="${k}_city">${opts}</select></div>
    <div><label>अक्षांश</label><input id="${k}_lat" type="number" step="0.0001"></div>
    <div><label>देशांतर</label><input id="${k}_lon" type="number" step="0.0001"></div>
    <div><label>समय-क्षेत्र</label><input id="${k}_tz" value="Asia/Kolkata"></div>`).join('') +
    `<div style="grid-column:1/-1"><button type="submit">मिलान देखिए</button></div>`;
  MPEOPLE.forEach(([k,,,, ci]) => {
    const sel = $(k + '_city'); sel.selectedIndex = +ci;
    const apply = () => { if (!sel.value) return; const [la, lo] = sel.value.split(','); $(k+'_lat').value = la; $(k+'_lon').value = lo; };
    sel.addEventListener('change', apply); apply();
  });
})();
// fill a matching side from a saved person (list comes from the login module)
window.fillMatchSavedLists = () => {
  const people = Object.values(window._people || {});
  for (const k of ['b', 'g']) {
    const sel = $(k + '_saved'); if (!sel) continue;
    sel.style.display = people.length ? '' : 'none';
    sel.innerHTML = '<option value="">सेव की गई कुंडली से भरें…</option>' + people.map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.birth.date)}</option>`).join('');
    sel.onchange = () => { const p = window._people[sel.value]; if (!p) return;
      $(k+'_name').value = p.name; $(k+'_date').value = p.birth.date; $(k+'_time').value = p.birth.time; $(k+'_tz').value = p.birth.tz; $(k+'_lat').value = p.birth.lat; $(k+'_lon').value = p.birth.lon; $(k+'_search').value = p.place || ''; };
  }
};
window.matchSaved = (idA, idB) => {               // "match with..." from the saved list
  window.showTab && window.showTab('t-match');
  for (const [k, id] of [['b', idA], ['g', idB]]) { const sel = $(k + '_saved'); if (sel) { sel.value = id; sel.onchange(); } }
  $('mf').requestSubmit();
};
const personBody = k => ({name:$(k+'_name').value || null, date:$(k+'_date').value, time:$(k+'_time').value,
                          tz:$(k+'_tz').value.trim(), lat:+$(k+'_lat').value, lon:+$(k+'_lon').value});
const CONF = {firm:'पक्का नियम', draft:'ड्राफ़्ट (समीक्षा बाकी)'};
$('mf').addEventListener('submit', async e => {
  e.preventDefault(); $('merr').textContent = ''; $('mout').innerHTML = '';
  try {
    const r = await apiFetch('/v1/match', {method:'POST', headers:{'Content-Type':'application/json'},
                          body:JSON.stringify({boy:personBody('b'), girl:personBody('g')})});
    const m = await r.json(); if (!r.ok) throw new Error(m.detail || 'त्रुटि');
    window._lastMatch = m; window._rerenderMatch = () => { if (window._lastMatch) renderMatch(window._lastMatch); };
    renderMatch(m);
  } catch (err) { $('merr').textContent = err.message; }
});
function renderMatch(m) {
  {
    const rows = m.kootas.map(k => `<tr><td>${esc(k.name_hi)} <span class="muted">(${esc(k.name)})</span></td>
      <td><b>${k.score}</b> / ${k.max}</td><td class="muted">${esc(k.detail)}</td>
      <td><span class="chip ${k.confidence==='firm'?'yes':'muted'}">${CONF[k.confidence]}</span></td></tr>`).join('');
    const ENM = (window.getLang ? window.getLang() : 'hi') === 'en'; const mg = m.manglik;
    const mtxt = x => `लग्न से भाव ${x.mars_house_from_lagna} · चंद्र से भाव ${x.mars_house_from_moon} → ${(x.from_lagna||x.from_moon)?'मांगलिक':'मांगलिक नहीं'}`;
    const dosh = (m.doshas || []).length
      ? `<p><b>दोष:</b> ${m.doshas.map(d => `${esc(d.name_hi)} दोष${d.cancelled ? ' (परिहार मिला)' : ''}`).join(', ')}` +
        (m.parihara.length ? `<br><span class="muted">परिहार: ${m.parihara.map(x => esc(x.dosha === 'Nadi' ? 'नाड़ी' : 'भकूट') + ' — ' + esc(x.why_hi)).join('; ')}</span>` : '') +
        (m.total_with_parihara > m.total ? `<br><b>परिहार सहित योग: ${m.total_with_parihara} / 36</b>` : '') + `</p>`
      : '<p class="muted">भकूट या नाड़ी दोष नहीं।</p>';
    const chartBox = (role, label) => { const ch = m[role + '_chart']; if (!ch) return ''; const pm = Object.fromEntries(ch.planets.map(p => [p.name, p])); const moon = pm.Moon;
      return `<div class="card" style="margin:0;flex:1 1 300px"><b>${label}: ${esc(m[role + '_name'] || label)}</b><div class="muted" style="font-size:.85rem">लग्न ${esc(ch.lagna.sign_name_hi)} ${esc(ch.lagna.dms)} · चंद्र ${esc(moon.sign_name_hi)}, ${esc(moon.nakshatra_hi)} पाद ${moon.pada}</div><svg id="m_${role}" viewBox="-4 -4 408 408" width="100%"></svg></div>`; };
    const chartsHtml = `<div style="display:flex;gap:12px;flex-wrap:wrap;margin:10px 0">${chartBox('boy', 'वर')}${chartBox('girl', 'वधू')}</div>`;
    $('mout').innerHTML = `<p style="font-size:1.1rem;margin:12px 0 4px"><b>कुल: ${m.total} / 36</b> — ${esc(m.band_hi)}</p>${chartsHtml}
      <div class="actions">${document.getElementById('replang').outerHTML.replace('id="replang"', 'id="mreplang"')}<button type="button" id="mrep">मिलान रिपोर्ट खोलिए (PDF के लिए प्रिंट कीजिए)</button><button type="button" class="ghost" id="maisum">AI सार</button></div><div id="maisumout"></div>
      <div class="muted" style="font-size:.85rem">वर: ${esc(m.groom.moon_sign)} राशि, ${esc(m.groom.nakshatra_hi)} पाद ${m.groom.pada} · वधू: ${esc(m.bride.moon_sign)} राशि, ${esc(m.bride.nakshatra_hi)} पाद ${m.bride.pada}</div>
      <table style="margin-top:8px"><tr><th>कूट</th><th>अंक</th><th>कारण</th><th>भरोसा</th></tr>${rows}</table>
      ${dosh}
      <p><b>मंगल दोष तुलना:</b> ${mg.level==='balanced' ? 'दोनों की स्थिति समान है (दोनों मांगलिक या दोनों नहीं)।' : 'केवल एक साथी मांगलिक है; परंपरा में परिहार (काट) देखना ज़रूरी माना जाता है।'}<br><span class="muted">वर: ${mtxt(mg.boy)}<br>वधू: ${mtxt(mg.girl)}</span></p>
      ${m.dashakoota ? `<details style="margin-top:8px"><summary><b><span>दशकूट (दक्षिण भारतीय)</span>:</b> ${m.dashakoota.total}/${m.dashakoota.max} — ${esc(ENM ? m.dashakoota.verdict_en : m.dashakoota.verdict_hi)}</summary>
        <table style="margin-top:6px"><tr><th><span>कूट</span></th><th><span>प्राप्तांक</span></th><th><span>विवरण</span></th></tr>${m.dashakoota.kootas.map(k => `<tr><td>${esc(ENM ? k.key.replace('_', ' ') : k.name_hi)}</td><td>${k.score}/${k.max}</td><td class="muted">${esc(ENM ? k.detail_en : k.detail_hi)}</td></tr>`).join('')}</table>
        <div class="muted" style="font-size:.8rem">${esc(ENM ? m.dashakoota.note_en : m.dashakoota.note_hi)}</div></details>` : ''}
      <div class="banner">यह अंक एक पारंपरिक पैमाना है। इसमें दोनों कुंडलियों की दशा, सप्तम भाव और ग्रह-बल नहीं देखे जाते, भकूट-नाड़ी परिहार की प्रचलित शर्तें जाँची जाती हैं (ड्राफ़्ट)। ‘ड्राफ़्ट’ वाले कूट की विद्वान-समीक्षा बाकी है।</div>`;
    for (const role of ['boy', 'girl']) { const ch = m[role + '_chart']; if (!ch) continue; const pm = Object.fromEntries(ch.planets.map(p => [p.name, p]));
      drawChart($('m_' + role), ch.houses.map(h => ({sign: h.sign, planets: h.planets.map(n => ({name: n, short: pm[n].short_hi, retro: pm[n].retrograde, deg: Math.floor(pm[n].degree_in_sign), title: `${pm[n].name_hi} ${pm[n].dms}`}))})), 'match'); }
    $('maisum').onclick = () => window.aiSummary('match', {boy: personBody('b'), girl: personBody('g')}, 'maisumout');
    $('mrep').onclick = async () => {
      try { const r = await apiFetch('/v1/match/report', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({boy: personBody('b'), girl: personBody('g'), lang: ($('mreplang') && $('mreplang').value) || (window.getLang ? window.getLang() : 'hi'), chart_style: window.chartStyle})});
        const html = await r.text(); if (!r.ok) throw new Error('रिपोर्ट नहीं बनी'); const w = window.open('', '_blank'); w.document.open(); w.document.write(html); w.document.close(); }
      catch (e) { $('merr').textContent = 'त्रुटि: ' + e.message; }
    };
  }
}


$('tf').addEventListener('submit', async e => {
  e.preventDefault(); $('terr').textContent = ''; $('tout').innerHTML = '';
  try {
    const r = await apiFetch('/v1/tarot', {method:'POST', headers:{'Content-Type':'application/json'},
                          body:JSON.stringify({spread:$('ts').value, question:$('tq').value.trim() || null})});
    const t = await r.json(); if (!r.ok) throw new Error(t.detail || 'त्रुटि');
    const cards = t.cards.map(c => `<div class="card" style="margin:0;flex:1 1 200px">
      <div class="muted" style="font-size:.8rem">${esc(c.position_hi)}</div>
      <b>${esc(c.card.name_hi)}</b> <span class="muted">(${esc(c.card.name)})</span>
      ${c.reversed ? '<span class="chip">उलटा</span>' : ''}
      <div style="margin-top:6px;font-size:.92rem">${esc(c.meaning_hi)}</div></div>`).join('');
    window._lastTarot = {spread: t.spread, question: t.question || null, seed: t.seed};
    $('tout').innerHTML = `${t.question ? `<p><b>प्रश्न:</b> ${esc(t.question)}</p>` : ''}<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/tarot/report', window._lastTarot).catch(e => { document.getElementById('terr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${cards}</div>
      ${t.notes_hi.map(n => `<p class="muted">${esc(n)}</p>`).join('')}
      <div class="banner">${esc(t.disclaimer_hi)} अर्थ ड्राफ़्ट हैं और समीक्षा बाकी है।</div>`;
  } catch (err) { $('terr').textContent = 'त्रुटि: ' + err.message; }
});

// City search over data/places.json (offline list; manual lat/lon still works)
(async function placeSearch() {
  let places = [];
  try { places = (await (await fetch('data/places.json')).json()).places; window.placesList = places; if (window.updateFormSum) window.updateFormSum(); } catch (e) { return; }
  const label = p => `${p.name} · ${p.hi}, ${p.state}`;
  $('placelist').innerHTML = places.map(p => `<option value="${esc(label(p))}">`).join('');
  const bind = (inp, la, lo, tz) => $(inp).addEventListener('change', () => {
    const v = $(inp).value.trim().toLowerCase();
    const p = places.find(x => label(x).toLowerCase() === v)
           || places.find(x => [x.name, x.hi, ...x.aka].some(n => n.toLowerCase() === v));
    if (!p) return;
    $(la).value = p.lat; $(lo).value = p.lon; $(tz).value = p.tz;
  });
  bind('citysearch', 'lat', 'lon', 'tz');
  ['b', 'g'].forEach(k => bind(k + '_search', k + '_lat', k + '_lon', k + '_tz'));
})();

$('repbtn').addEventListener('click', async () => {
  $('reperr').textContent = '';
  const w = window.open('', '_blank');
  try {
    const r = await apiFetch('/v1/report', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...window.lastBody, place: ($('citysearch') && $('citysearch').value) || '', lang: $('replang').value || (window.getLang ? window.getLang() : 'hi'), chart_style: window.chartStyle})});
    if (!r.ok) throw new Error((await r.json()).detail || 'त्रुटि');
    const html = await r.text();
    w.document.open(); w.document.write(html); w.document.close();
  } catch (err) { if (w) w.close(); $('reperr').textContent = 'त्रुटि: ' + err.message; }
});

// Vastu check
(async function vastuUI() {
  let cat; try { cat = await (await apiFetch('/v1/vastu/catalog')).json(); } catch (e) { $('vastucard').style.display = 'none'; return; }
  const roomOpts = Object.entries(cat.rooms).map(([k, r]) => `<option value="${k}">${esc(r.hi)}</option>`).join('');
  const dirOpts = Object.entries(cat.directions).map(([k, d]) => `<option value="${k}">${esc(d.hi)}</option>`).join('');
  const add = (room, dir) => {
    const row = document.createElement('div'); row.className = 'vrow'; row.style.cssText = 'display:flex;gap:8px;margin-bottom:6px';
    row.innerHTML = `<select class="vroom">${roomOpts}</select><select class="vdir">${dirOpts}</select><button type="button" class="vdel">×</button>`;
    if (room) row.querySelector('.vroom').value = room; if (dir) row.querySelector('.vdir').value = dir;
    row.querySelector('.vdel').onclick = () => row.remove(); $('vrows').appendChild(row);
  };
  [['kitchen','SE'], ['pooja','NE'], ['master_bedroom','SW']].forEach(([r, d]) => add(r, d));
  $('vadd').onclick = () => add();
  const RC = {ideal:'yes', ok:'yes', neutral:'muted', avoid:'muted'};
  $('vgo').onclick = async () => {
    $('verr').textContent = ''; $('vout').innerHTML = '';
    const items = [...document.querySelectorAll('.vrow')].map(r => ({room:r.querySelector('.vroom').value, direction:r.querySelector('.vdir').value}));
    try {
      const r = await apiFetch('/v1/vastu', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({items})});
      const v = await r.json(); if (!r.ok) throw new Error(v.detail || 'त्रुटि');
      window._lastVastu = {items};
      $('vout').innerHTML = `<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/vastu/report', window._lastVastu).catch(e => { document.getElementById('verr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>` + `<table style="margin-top:8px"><tr><th>कमरा</th><th>दिशा</th><th>स्थिति</th><th>कारण / सुझाव</th></tr>` +
        v.items.map(i => `<tr><td>${esc(i.room_hi)}</td><td>${esc(i.direction_hi)}</td><td><span class="chip ${RC[i.rating]}">${esc(i.rating_hi)}</span></td>
          <td class="muted">${esc(i.why_hi)}${i.rating==='avoid' ? `<br><b>सुझाव:</b> ${esc(i.fix_hi)}` : ''}${i.rating!=='ideal' ? `<br>उत्तम दिशा: ${esc(i.ideal_hi.join(', '))}` : ''}</td></tr>`).join('') +
        `</table><ul class="muted">${v.general_hi.map(g => `<li>${esc(g)}</li>`).join('')}</ul><div class="banner">${esc(v.disclaimer_hi)} अर्थ ड्राफ़्ट हैं।</div>`;
    } catch (err) { $('verr').textContent = 'त्रुटि: ' + err.message; }
  };
})();

// Vastu from a floor plan: upload → PNG, mark plot + rooms on a canvas, 16-zone wheel + 81-pada grid, map with location
(async function vastuPlanUI() {
  let cat; try { cat = await (await apiFetch('/v1/vastu/plan/catalog')).json(); } catch (e) { $('vplancard').style.display = 'none'; return; }
  $('vproom').innerHTML = Object.entries(cat.rooms).map(([k, r]) => `<option value="${k}">${esc(r.hi)}</option>`).join('');
  const cv = $('vpcanvas'), ctx = cv.getContext('2d');
  const st = {img: null, W: 0, H: 0, poly: [], rooms: [], mode: null, northPts: [], result: null, scale: 1};
  const MODE_HI = {poly: 'प्लॉट की सीमा: कोनों पर क्लिक कीजिए, फिर "सीमा पूरी"।', room: 'चुने हुए कमरे के बीच में क्लिक कीजिए।', north: 'पहले प्लॉट के बीच में, फिर उत्तर की ओर एक बिंदु पर क्लिक कीजिए।'};
  const setMode = m => { st.mode = m; $('vpmode').textContent = m ? MODE_HI[m] : ''; };
  const RATING_COLOR = {ideal: '#2e7d32', neutral: '#8d6e63', avoid: '#c62828', ok: '#2e7d32'};
  const fit = () => { const maxW = Math.min(900, cv.parentNode.clientWidth - 2); st.scale = Math.min(1, maxW / st.W); cv.width = Math.round(st.W * st.scale); cv.height = Math.round(st.H * st.scale); };
  const toImg = e => { const r = cv.getBoundingClientRect(); const sx = cv.width / r.width; return [(e.clientX - r.left) * sx / st.scale, (e.clientY - r.top) * sx / st.scale]; };
  function centroid(P) { let a = 0, cx = 0, cy = 0; for (let i = 0; i < P.length; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length]; const c = x0 * y1 - x1 * y0; a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; } if (Math.abs(a) < 1e-9) return [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length]; a *= .5; return [cx / (6 * a), cy / (6 * a)]; }
  function draw() {
    if (!st.img) return;
    const k = st.scale; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(st.img, 0, 0, cv.width, cv.height);
    const north = (+$('vpnorth').value || 0) * Math.PI / 180;
    // north arrow (top-left)
    ctx.save(); ctx.translate(34, 34); ctx.rotate(north); ctx.strokeStyle = '#c62828'; ctx.fillStyle = '#c62828'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(0, -16); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', 0, -28); ctx.restore();
    if (st.poly.length) {
      ctx.strokeStyle = '#1565c0'; ctx.lineWidth = 2; ctx.beginPath(); st.poly.forEach(([x, y], i) => i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)); if (st.poly.length > 2 && st.mode !== 'poly') ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#1565c0'; st.poly.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x * k, y * k, 4, 0, 7); ctx.fill(); });
    }
    if (st.poly.length > 2) {
      const [cx, cy] = centroid(st.poly); const R = Math.max(...st.poly.map(([x, y]) => Math.hypot(x - cx, y - cy))) * k; const CX = cx * k, CY = cy * k;
      if ($('vpshowgrid').checked) {       // 81-pada grid on the north-aligned bounding box
        const rot = ([x, y]) => { const dx = x - cx, dy = y - cy, a = -north; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
        const rp = st.poly.map(rot); const xs = rp.map(p => p[0]), ys = rp.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        ctx.save(); ctx.translate(CX, CY); ctx.rotate(north); ctx.strokeStyle = 'rgba(123,63,0,.55)'; ctx.lineWidth = 1;
        for (let i = 0; i <= 9; i++) { const x = (x0 + (x1 - x0) * i / 9) * k, y = (y0 + (y1 - y0) * i / 9) * k; ctx.beginPath(); ctx.moveTo(x, y0 * k); ctx.lineTo(x, y1 * k); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x0 * k, y); ctx.lineTo(x1 * k, y); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(123,63,0,.9)'; ctx.lineWidth = 2; ctx.strokeRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k); ctx.strokeRect((x0 + (x1 - x0) / 3) * k, (y0 + (y1 - y0) / 3) * k, (x1 - x0) / 3 * k, (y1 - y0) / 3 * k);
        ctx.fillStyle = 'rgba(123,63,0,.9)'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(window.getLang && window.getLang() === 'en' ? 'Brahma' : 'ब्रह्मा', (x0 + x1) / 2 * k, (y0 + y1) / 2 * k + 4); ctx.restore();
      }
      if ($('vpshowwheel').checked) {      // 16 zones: boundary lines every 22.5°, labels on the centre lines
        ctx.save(); ctx.translate(CX, CY); ctx.rotate(north);
        for (let i = 0; i < 16; i++) { const a = (i * 22.5 - 11.25) * Math.PI / 180; ctx.strokeStyle = i % 2 ? 'rgba(21,101,192,.35)' : 'rgba(21,101,192,.7)'; ctx.lineWidth = i % 2 ? 1 : 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * Math.sin(a), -R * Math.cos(a)); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(21,101,192,.6)'; ctx.beginPath(); ctx.arc(0, 0, R * .92, 0, 7); ctx.stroke();
        ctx.fillStyle = '#0d47a1'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const Z = cat.zones; for (let i = 0; i < 16; i++) { const a = i * 22.5 * Math.PI / 180, r = R * .98; ctx.save(); ctx.translate(r * Math.sin(a), -r * Math.cos(a)); ctx.rotate(-north); ctx.fillText(Z[i].key, 0, 0); ctx.restore(); }
        if ($('vpshowdeg').checked) { ctx.strokeStyle = 'rgba(13,71,161,.8)'; ctx.font = '9px sans-serif'; for (let d = 0; d < 360; d += 10) { const a = d * Math.PI / 180, r0 = R * .92, r1 = d % 30 ? R * .89 : R * .86; ctx.beginPath(); ctx.moveTo(r0 * Math.sin(a), -r0 * Math.cos(a)); ctx.lineTo(r1 * Math.sin(a), -r1 * Math.cos(a)); ctx.stroke(); if (d % 30 === 0) { ctx.save(); ctx.translate(R * .82 * Math.sin(a), -R * .82 * Math.cos(a)); ctx.rotate(-north); ctx.fillText(d + '°', 0, 0); ctx.restore(); } } }
        ctx.restore();
      }
      ctx.fillStyle = '#1565c0'; ctx.beginPath(); ctx.arc(CX, CY, 5, 0, 7); ctx.fill();
    }
    st.rooms.forEach((r, i) => { const res = st.result && st.result.rooms[i]; const col = res ? RATING_COLOR[res.rating] : '#6a1b9a'; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(r.x * k, r.y * k, 7, 0, 7); ctx.fill();
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; const label = cat.rooms[r.room][window.getLang && window.getLang() === 'en' ? 'en' : 'hi'] + (res ? ` ${res.zone} ${res.bearing}°` : ''); const w = ctx.measureText(label).width; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(r.x * k + 9, r.y * k - 12, w + 6, 16); ctx.fillStyle = col; ctx.fillText(label, r.x * k + 12, r.y * k); });
    if (st.northPts.length === 1) { ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.arc(st.northPts[0][0] * k, st.northPts[0][1] * k, 5, 0, 7); ctx.fill(); }
  }
  $('vpfile').onchange = async () => {
    const f = $('vpfile').files[0]; if (!f) return; $('vperr').textContent = ''; $('vpout').innerHTML = '<div class="muted">फ़ाइल पढ़ी जा रही है…</div>';
    try {
      const b64 = await new Promise((ok, no) => { const rd = new FileReader(); rd.onload = () => ok(rd.result.split(',')[1]); rd.onerror = no; rd.readAsDataURL(f); });
      const r = await apiFetch('/v1/vastu/plan', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({filename: f.name, content_b64: b64})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/png;base64,' + d.image_png_b64; });
      st.img = img; st.W = d.width; st.H = d.height; st.poly = []; st.rooms = []; st.result = null; st.northPts = []; fit(); cv.style.display = 'block'; draw();
      $('vpout').innerHTML = d.note_hi ? `<div class="muted" style="font-size:.8rem">${esc(d.note_hi)}</div>` : ''; setMode('poly');
    } catch (err) { $('vpout').innerHTML = ''; $('vperr').textContent = 'त्रुटि: ' + err.message; }
  };
  cv.addEventListener('click', e => {
    if (!st.img || !st.mode) return; const [x, y] = toImg(e);
    if (st.mode === 'poly') st.poly.push([x, y]);
    else if (st.mode === 'room') st.rooms.push({room: $('vproom').value, x, y});
    else if (st.mode === 'north') { st.northPts.push([x, y]); if (st.northPts.length === 2) { const [[x0, y0], [x1, y1]] = st.northPts; $('vpnorth').value = Math.round((Math.atan2(x1 - x0, -(y1 - y0)) * 180 / Math.PI + 360) % 360); st.northPts = []; setMode('room'); } }
    st.result = null; draw();
  });
  $('vppoly').onclick = () => { st.poly = []; st.result = null; setMode('poly'); draw(); };
  $('vppolydone').onclick = () => { if (st.poly.length < 3) { $('vperr').textContent = 'कम से कम 3 कोने चाहिए।'; return; } $('vperr').textContent = ''; setMode('room'); draw(); };
  $('vproomplace').onclick = () => setMode('room');
  $('vpnorthdraw').onclick = () => { st.northPts = []; setMode('north'); };
  $('vpundo').onclick = () => { if (st.mode === 'poly') st.poly.pop(); else st.rooms.pop(); st.result = null; draw(); };
  $('vpclear').onclick = () => { st.poly = []; st.rooms = []; st.result = null; st.northPts = []; $('vpout').innerHTML = ''; setMode(st.img ? 'poly' : null); draw(); };
  ['vpnorth', 'vpshowwheel', 'vpshowgrid', 'vpshowdeg'].forEach(id => $(id).addEventListener('input', () => { if (id === 'vpnorth') st.result = null; draw(); }));
  window.addEventListener('resize', () => { if (st.img) { fit(); draw(); } });
  $('langbtn').addEventListener('click', () => setTimeout(draw, 100));
  $('vpcompass').onclick = async () => {
    $('vperr').textContent = '';
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') throw new Error('कम्पास की अनुमति नहीं मिली'); }
      $('vpmode').textContent = 'फ़ोन को नक्शे के ऊपर की ओर सीधा पकड़िए… (3 सेकंड)';
      const h = await new Promise((ok, no) => { let got = null; const fn = e => { const v = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null); if (v != null) got = v; }; window.addEventListener('deviceorientationabsolute', fn, true); window.addEventListener('deviceorientation', fn, true); setTimeout(() => { window.removeEventListener('deviceorientationabsolute', fn, true); window.removeEventListener('deviceorientation', fn, true); got == null ? no(new Error('इस डिवाइस पर कम्पास नहीं मिला')) : ok(got); }, 3000); });
      $('vpnorth').value = Math.round((360 - h) % 360); st.result = null; draw(); $('vpmode').textContent = `फ़ोन का शीर्ष ${Math.round(h)}° की ओर था → उत्तर-कोण ${$('vpnorth').value}°।`;
    } catch (err) { $('vperr').textContent = 'त्रुटि: ' + err.message; }
  };
  $('vpgeo').onclick = () => { if (!navigator.geolocation) { $('vperr').textContent = 'इस ब्राउज़र में स्थान सेवा नहीं है।'; return; } navigator.geolocation.getCurrentPosition(p => { $('vplat').value = p.coords.latitude.toFixed(5); $('vplon').value = p.coords.longitude.toFixed(5); showMap(); }, () => { $('vperr').textContent = 'स्थान नहीं मिला (अनुमति दीजिए)।'; }, {enableHighAccuracy: true, timeout: 8000}); };
  $('vpplace').addEventListener('change', async () => { const q = $('vpplace').value.trim(); if (!q) return; try { const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json(); if (d.results && d.results[0]) { $('vplat').value = d.results[0].lat; $('vplon').value = d.results[0].lon; showMap(); } } catch (e) {} });
  let map = null, layer = null;
  async function showMap() {
    const lat = +$('vplat').value, lon = +$('vplon').value; if (!lat && !lon) return;
    try {
      if (!window.L) {
        await new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l);
          const sc = document.createElement('script'); sc.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
      }
    } catch (e) { $('vperr').textContent = 'नक्शा लाइब्रेरी नहीं मिली (ऑफ़लाइन?)। स्थान सहेजा गया है।'; return; }
    $('vpmap').style.display = 'block';
    if (!map) { map = L.map('vpmap'); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map); }
    if (layer) layer.remove(); layer = L.layerGroup().addTo(map); map.setView([lat, lon], 17);
    L.marker([lat, lon]).addTo(layer);
    const R = 0.0004, kx = 1 / Math.cos(lat * Math.PI / 180), Z = cat.zones;     // 16 sectors (~45 m) in true compass directions
    Z.forEach((z, i) => { const pts = [[lat, lon]]; for (let d = i * 22.5 - 11.25; d <= i * 22.5 + 11.25; d += 2.5) { const a = d * Math.PI / 180; pts.push([lat + R * Math.cos(a), lon + R * kx * Math.sin(a)]); }
      L.polygon(pts, {color: i % 2 ? '#1565c0' : '#0d47a1', weight: 1, fillOpacity: .08}).addTo(layer).bindTooltip(`${z.hi} (${z.centre_deg}°): ${z.theme_hi}`); });
    const up = (-(+$('vpnorth').value || 0) + 360) % 360 * Math.PI / 180;    // the plan's "up" direction on the ground
    L.polyline([[lat, lon], [lat + R * 1.2 * Math.cos(up), lon + R * 1.2 * kx * Math.sin(up)]], {color: '#c62828', weight: 3}).addTo(layer).bindTooltip('नक्शे का ऊपरी सिरा इस ओर');
    setTimeout(() => map.invalidateSize(), 50);
  }
  $('vpgo').onclick = async () => {
    $('vperr').textContent = '';
    if (st.poly.length < 3) { $('vperr').textContent = 'पहले प्लॉट की सीमा बनाइए (कम से कम 3 कोने)।'; return; }
    const body = {polygon: st.poly, north_angle: +$('vpnorth').value || 0, rooms: st.rooms, lat: $('vplat').value ? +$('vplat').value : null, lon: $('vplon').value ? +$('vplon').value : null, place: $('vpplace').value || null};
    try {
      const r = await apiFetch('/v1/vastu/zones', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      st.result = d; window._lastVastuPlan = body; draw(); if (body.lat != null) showMap();
      const RC = {ideal: 'yes', neutral: 'muted', avoid: 'muted'};
      $('vpout').innerHTML = `<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/vastu/plan/report', window._lastVastuPlan).catch(e => { document.getElementById('vperr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>
        <p>स्कोर <b>${d.score} / ${d.max}</b> · उत्तर-कोण ${d.north_angle}°${d.cut_corners.length ? ` · कटे कोने: ${d.cut_corners.map(c => esc(c.corner_hi)).join(', ')}` : ''}</p>
        ${d.rooms.length ? `<table><tr><th>कमरा</th><th>अंश</th><th>ज़ोन (16)</th><th>दिशा (8)</th><th>पद देवता</th><th>स्थिति</th><th>कारण / सुझाव</th></tr>${d.rooms.map(x => `<tr><td>${esc(x.room_hi)}${x.inside_plot ? '' : ' <span class="muted">(सीमा से बाहर)</span>'}</td><td>${x.bearing}°</td><td>${esc(x.zone_hi)}<br><span class="muted" style="font-size:.8rem">${esc(x.zone_theme_hi)}</span></td><td>${esc(x.direction_hi)}</td><td>${esc(x.pada.devata_hi)}</td><td><span class="chip ${RC[x.rating]}">${esc(x.rating_hi)}</span></td><td class="muted">${esc(x.why_hi || '')}${x.fix_hi ? `<br><b>सुझाव:</b> ${esc(x.fix_hi)}` : ''}${x.good_zones_hi && x.rating !== 'ideal' ? `<br>उत्तम ज़ोन: ${esc(x.good_zones_hi.join(', '))}` : ''}</td></tr>`).join('')}</table>` : '<div class="muted">कमरे चिह्नित नहीं किए गए; केवल चक्र और मंडल दिखाए गए हैं।</div>'}
        ${d.cut_corners.map(c => `<div class="banner">${esc(c.text_hi)}</div>`).join('')}${d.skew_note ? `<div class="muted">${esc(d.skew_note.hi)}</div>` : ''}
        <details><summary>16-ज़ोन चक्र (अंश-सारणी)</summary><table><tr><th>ज़ोन (16)</th><th>केंद्र अंश</th><th>तत्व</th><th>ज़ोन-विषय</th></tr>${d.wheel.map(z => `<tr><td>${esc(z.hi)}</td><td>${z.centre_deg}°</td><td>${esc(z.element_hi)}</td><td>${esc(z.theme_hi)}</td></tr>`).join('')}</table></details>
        <div class="banner">${esc(d.note_hi)}</div>`;
    } catch (err) { $('vperr').textContent = 'त्रुटि: ' + err.message; }
  };
})();

// Palm (guided checklist)
(async function palmUI() {
  let cat; try { cat = await (await apiFetch('/v1/palm/catalog')).json(); } catch (e) { $('palmcard').style.display = 'none'; return; }
  $('prows').innerHTML = cat.features.map(f => `<div style="margin-bottom:8px"><label>${esc(f.group)} — ${esc(f.hi)}</label>
    <div class="muted" style="font-size:.8rem">${esc(f.where_hi)}</div>
    <select data-pf="${esc(f.key)}"><option value="">—</option>${f.options.map(o => `<option value="${esc(o.key)}">${esc(o.hi)}</option>`).join('')}</select></div>`).join('');
  $('pgo').onclick = async () => {
    $('perr').textContent = ''; $('pout').innerHTML = '';
    const choices = {}; document.querySelectorAll('[data-pf]').forEach(sel => { if (sel.value) choices[sel.dataset.pf] = sel.value; });
    if (!Object.keys(choices).length) { $('perr').textContent = 'कम से कम एक विकल्प चुनिए।'; return; }
    try {
      const r = await apiFetch('/v1/palm', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({choices})});
      const d = await r.json(); if (!r.ok) throw new Error(Array.isArray(d.detail) ? 'कम से कम एक विकल्प चुनिए' : (d.detail || 'त्रुटि'));
      window._lastPalm = {choices};
      $('pout').innerHTML = `<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/palm/report', window._lastPalm).catch(e => { document.getElementById('perr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>` + Object.entries(d.groups).map(([g, ts]) => `<h4 style="margin:12px 0 4px">${esc(g)}</h4>` +
        ts.map(t => `<p style="margin:4px 0"><b>${esc(t.feature_hi)}: ${esc(t.choice_hi)}</b><br><span class="muted">${esc(t.meaning_hi)}</span></p>`).join('')).join('') +
        `<ul class="muted">${d.general_hi.map(g => `<li>${esc(g)}</li>`).join('')}</ul><div class="banner">${esc(d.disclaimer_hi)}</div>`;
    } catch (err) { $('perr').textContent = 'त्रुटि: ' + err.message; }
  };
})();

// ---- Consultation with astrologers (requests, thread, wallet)
(function consultUI() {
  let modes = {}, paid = false, current = null;
  const post = async (path, body) => { const r = await apiFetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि'); return d; };
  const phoneDefault = () => { try { return localStorage.getItem('kundali_phone') || ''; } catch (e) { return ''; } };
  const remember = p => { try { localStorage.setItem('kundali_phone', p); } catch (e) {} };
  const load = async () => {
    try {
      const d = await (await apiFetch('/v1/consult/astrologers')).json(); modes = d.modes; paid = d.paid;
      $('cs_paid').innerHTML = paid ? '<span>सशुल्क (वॉलेट)</span>' : '<span>निःशुल्क · दक्षिणा वैकल्पिक</span>'; $('cs_wallet').hidden = !paid;
      $('cs_list').innerHTML = d.astrologers.length ? d.astrologers.map(a => `<div style="border:1px solid color-mix(in srgb,var(--line) 35%,transparent);border-radius:12px;padding:10px">
        <div style="display:flex;gap:10px;align-items:center">${a.photo ? `<img src="${esc(a.photo)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover">` : '<div style="width:48px;height:48px;border-radius:50%;background:color-mix(in srgb,var(--accent) 15%,transparent)"></div>'}<div><b>${esc(a.name_hi || a.name)}</b><div class="muted" style="font-size:.8rem">${a.experience_years ? a.experience_years + ' <span>वर्ष</span> · ' : ''}${esc(a.languages.join(', '))}${a.rating ? ' · ★ ' + a.rating : ''}</div></div></div>
        <div class="muted" style="font-size:.85rem;margin:6px 0">${esc(a.bio_hi || a.bio_en || '')}</div><div style="font-size:.8rem">${a.specialities.map(x => `<span class="chip">${esc(x)}</span>`).join(' ')}</div>
        <div style="font-size:.85rem;margin-top:6px">${Object.keys(modes).map(m => `${esc(modes[m].hi)}: ${paid ? '₹' + a.prices[m] : '<span>निःशुल्क</span>'}`).join(' · ')}</div>
        <div class="actions"><button type="button" data-ask="${esc(a.id)}" data-name="${esc(a.name_hi || a.name)}" style="width:auto">प्रश्न भेजिए</button></div></div>`).join('')
        : '<div class="muted"><span>अभी कोई ज्योतिषी सूचीबद्ध नहीं है।</span></div>';
      $('cs_list').onclick = e => { const b = e.target.closest('button[data-ask]'); if (!b) return; current = b.dataset.ask; $('cs_aname').textContent = b.dataset.name; $('cs_form').hidden = false; $('cs_phone').value = $('cs_phone').value || phoneDefault(); $('cs_mode').innerHTML = Object.keys(modes).map(m => `<option value="${m}">${esc(modes[m].hi)}</option>`).join(''); $('cs_form').scrollIntoView({behavior: 'smooth'}); };
    } catch (e) { $('cs_list').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
  $('cs_cancel').onclick = () => { $('cs_form').hidden = true; };
  $('cs_send').onclick = async () => {
    $('cs_err').textContent = ''; $('cs_out').textContent = '';
    try {
      const b = window.lastBody || null;
      const d = await post('/v1/consult/request', {astrologer_id: current, phone: $('cs_phone').value.trim(), name: $('cs_name').value.trim(), mode: $('cs_mode').value, question: $('cs_q').value.trim(), lang: window.getLang ? window.getLang() : 'hi',
        birth: b && b.date ? {date: b.date, time: b.time, tz: b.tz, lat: b.lat, lon: b.lon} : null});
      remember($('cs_phone').value.trim());
      $('cs_out').innerHTML = `<span>अनुरोध भेजा गया</span> #${esc(d.id)}${d.notified_astrologer ? '' : ' <span>(ज्योतिषी को WhatsApp सूचना नहीं जा सकी — Relay सेट नहीं)</span>'}${paid && d.balance != null ? ` · <span>शेष</span> ₹${d.balance}` : ''}`;
      $('cs_myphone').value = $('cs_phone').value.trim(); $('cs_mine').click();
    } catch (e) { $('cs_err').textContent = e.message; }
  };
  const thread = async id => {
    try {
      const d = await post('/v1/consult/get', {id, phone: $('cs_myphone').value.trim()});
      $('cs_thread').innerHTML = `<div class="card" style="margin:0"><b>#${esc(d.id)}</b> — ${esc(d.astrologer ? (d.astrologer.name_hi || d.astrologer.name) : '')} · <span>${esc(modes[d.mode]?.hi || d.mode)}</span> · <span class="chip">${esc(d.status)}</span>
        <div style="display:flex;flex-direction:column;gap:6px;margin:8px 0">${d.messages.map(m => `<div style="max-width:85%;padding:6px 10px;border-radius:10px;white-space:pre-wrap;${m.sender === 'seeker' ? 'align-self:flex-end;background:color-mix(in srgb,var(--accent) 14%,transparent)' : 'align-self:flex-start;background:color-mix(in srgb,var(--line) 30%,transparent)'}">${esc(m.text)}<div class="muted" style="font-size:.7rem">${esc(m.at.slice(0, 16).replace('T', ' '))}</div></div>`).join('')}</div>
        ${d.role === 'astrologer' ? `<div class="muted" style="font-size:.85rem"><span>आप ज्योतिषी के रूप में देख रहे हैं</span> · ${esc(d.phone)}${d.birth ? ` · <span>जन्म</span> ${esc(d.birth.date)} ${esc(d.birth.time || '')}` : ''}</div>` : ''}
        ${d.status !== 'closed' ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><textarea id="cs_reply" placeholder="संदेश…" rows="2" style="flex:1 1 240px"></textarea><button type="button" id="cs_replygo" style="width:auto">भेजिए</button>${d.role === 'astrologer' ? `<button type="button" class="ghost" id="cs_draft" style="width:auto">AI मसौदा</button>` : `<button type="button" class="ghost" id="cs_close" style="width:auto">बंद करें (रेटिंग ★5)</button>`}</div>` : ''}</div>`;
      const go = $('cs_replygo'); if (go) go.onclick = async () => { try { await post('/v1/consult/message', {id, phone: $('cs_myphone').value.trim(), sender: d.role === 'astrologer' ? 'astrologer' : 'seeker', text: $('cs_reply').value}); thread(id); } catch (e) { $('cs_thread').insertAdjacentHTML('beforeend', `<div class="err">${esc(e.message)}</div>`); } };
      const dr = $('cs_draft'); if (dr) dr.onclick = async () => { dr.disabled = true; dr.textContent = 'बन रहा है…'; try { const x = await post('/v1/consult/draft', {id, phone: $('cs_myphone').value.trim()}); $('cs_reply').value = x.draft; } catch (e) { $('cs_thread').insertAdjacentHTML('beforeend', `<div class="err">${esc(e.message)}</div>`); } finally { dr.disabled = false; dr.textContent = 'AI मसौदा'; } };
      const cl = $('cs_close'); if (cl) cl.onclick = async () => { try { await post('/v1/consult/close', {id, phone: $('cs_myphone').value.trim(), rating: 5}); thread(id); $('cs_mine').click(); } catch (e) {} };
    } catch (e) { $('cs_thread').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
  $('cs_mine').onclick = async () => {
    try {
      const d = await post('/v1/consult/mine', {phone: $('cs_myphone').value.trim()}); remember($('cs_myphone').value.trim());
      $('cs_myout').innerHTML = d.requests.length ? `<table><tr><th>#</th><th><span>ज्योतिषी</span></th><th><span>माध्यम</span></th><th><span>स्थिति</span></th><th></th></tr>${d.requests.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.astrologer_name)}</td><td>${esc(modes[r.mode]?.hi || r.mode)}</td><td>${esc(r.status)}</td><td><button type="button" class="ghost" data-open="${esc(r.id)}" style="width:auto;padding:2px 10px">खोलिए</button></td></tr>`).join('')}</table>` : '<div class="muted"><span>कोई अनुरोध नहीं।</span></div>';
      $('cs_myout').onclick = e => { const b = e.target.closest('button[data-open]'); if (b) thread(b.dataset.open); };
    } catch (e) { $('cs_myout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
  $('cs_wallet').onclick = async () => { try { const w = await post('/v1/wallet', {phone: $('cs_myphone').value.trim()}); $('cs_thread').innerHTML = `<div class="card" style="margin:0"><b><span>वॉलेट</span>: ₹${w.balance}</b><div class="muted" style="font-size:.85rem">${esc(w.topup_note_hi)}${w.upi_id ? ' UPI: <b>' + esc(w.upi_id) + '</b>' : ''}</div><table>${w.ledger.map(l => `<tr><td>${esc(l.at.slice(0, 10))}</td><td>${esc(l.kind)}</td><td>${l.amount > 0 ? '+' : ''}${l.amount}</td><td class="muted">${esc(l.note || l.ref || '')}</td></tr>`).join('')}</table></div>`; } catch (e) { $('cs_thread').innerHTML = `<div class="err">${esc(e.message)}</div>`; } };
  $('cs_myphone').value = phoneDefault();
  const q = new URLSearchParams(location.search).get('consult');
  load().then(() => { if (q) { showTab('t-consult'); if ($('cs_myphone').value) thread(q); } });
})();

// ---- year-ahead transit table (Jupiter/Saturn/Rahu/Mars/Sun by month, house from Moon, BAV bindus, MD/AD, change dates)
$('yago').onclick = async () => {
  if (!window.lastBody) return; $('yaout').innerHTML = '<div class="muted"><span>बन रही है…</span></div>';
  try {
    const r = await apiFetch('/v1/chart/year_ahead', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(window.lastBody)});
    const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
    const en = (window.getLang ? window.getLang() : 'hi') === 'en';
    const MON = en ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] : ['जन','फ़र','मार्च','अप्रै','मई','जून','जुला','अग','सित','अक्टू','नव','दिस'];
    const cell = p => `${esc(p.sign_hi)}${p.retrograde ? '<sup>व</sup>' : ''}<br><span class="muted" style="font-size:.75rem">${p.house_from_moon}${en ? 'H' : 'भ'} · ${p.bindus ?? '—'}</span>`;
    $('yaout').innerHTML = `<table style="font-size:.85rem"><tr><th></th><th><span>गुरु</span></th><th><span>शनि</span></th><th><span>राहु</span></th><th><span>मंगल</span></th><th><span>सूर्य</span></th><th><span>दशा</span></th></tr>` +
      d.months.map(m => `<tr><td><b>${MON[m.month - 1]} ${m.year}</b></td>${['Jupiter', 'Saturn', 'Rahu', 'Mars', 'Sun'].map(p => `<td>${cell(m.planets[p])}</td>`).join('')}<td>${m.dasha.map(x => esc(en ? x.lord : x.lord_hi)).join(' / ')}</td></tr>`).join('') + `</table>` +
      (d.events.length ? `<details style="margin-top:6px"><summary><span>बदलाव की तारीख़ें</span> (${d.events.length})</summary>${d.events.map(e => `<div>• ${esc(e.date)}: <span>${esc(en ? e.en : e.hi)}</span></div>`).join('')}</details>` : '') +
      `<div class="muted" style="font-size:.8rem;margin-top:4px"><span>${esc(en ? d.note_en : d.note_hi)}</span> <span>(भाव आपके चंद्र से; संख्या = उस राशि में ग्रह की अष्टकवर्ग रेखाएँ, 5+ शुभ)</span></div>`;
  } catch (e) { $('yaout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};

// ================= Home page, dashboard, theme, navigation links =================
(function homeAndDashboard() {
  const LS = {get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
              set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
  const EN = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const findPlace = q => { const v = String(q || '').trim().toLowerCase(); const P = window.placesList || []; if (!v) return null;
    return P.find(x => `${x.name} · ${x.hi}, ${x.state}`.toLowerCase() === v) || P.find(x => [x.name, x.hi, ...(x.aka || [])].some(n => n.toLowerCase() === v)) || P.find(x => [x.name, x.hi].some(n => n.toLowerCase().startsWith(v))); };

  // theme: light / dark / follow system
  const applyTheme = t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
  applyTheme(LS.get('kundali_theme', null));
  $('themebtn').onclick = () => { const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); const nx = cur === 'dark' ? 'light' : 'dark'; applyTheme(nx); LS.set('kundali_theme', nx); };
  $('yr').textContent = new Date().getFullYear();

  // any element with data-go="t-…" (optional data-sub, data-scroll) navigates
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (!g) return; e.preventDefault();
    window.showTab(g.dataset.go);
    if (g.dataset.sub && window.showSub) { if (!window.lastBody && g.dataset.go === 't-kundali') { $('formcard')?.scrollIntoView({behavior: 'smooth'}); } else window.showSub(g.dataset.sub); }
    if (g.dataset.go === 't-muhurta' && g.closest('.feat') && g.querySelector('b')?.textContent.includes('राशिफल')) setTimeout(() => $('rgo')?.scrollIntoView({behavior: 'smooth'}), 60);
    setTimeout(() => { const t = g.dataset.scroll && $(g.dataset.scroll); (t || document.querySelector('.tab.on'))?.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 30);
  });

  // ---- "नया क्या है" (what's new): red dot until the newest item has been seen ----
  const NEWS = [
    {id: '2026-12-11b', em: '📜', t: 'अब ज्योतिषी की तरह पूरी व्याख्या', d: 'हर विषय पर "आपकी कुंडली क्या कहती है", आज कौन-सा काम कैसा (यात्रा, व्यापार, इंटरव्यू, पैसा, ख़रीदारी…) समय सहित, व्यापार व प्रमोशन की राह, 20 साल की परेशानियाँ और उनसे बचाव, महीने-दर-महीने क्या करें-क्या न करें।', go: 't-kundali'},
    {id: '2026-12-11a', em: '👪', t: 'परिवार का भविष्यफल, वर्षफल, मुहूर्त', d: 'नवांश-दशमांश से विवाह/करियर की जाँच, योगिनी दशा से पुष्टि, इस वर्ष का वर्षफल, अनुकूल महीने पर टैप करते ही शुभ मुहूर्त, पूरे परिवार की तुलना, और "क्या यह सही निकला?"।', go: 't-dash'},
    {id: '2026-12-10b', em: '🩺', t: 'भविष्यफल अब व्यवस्थित + स्वास्थ्य', d: 'सारांश, विषय अनुसार (करियर, धन, विवाह, घर, संतान…), कुंडली में क्या लिखा है, अनुकूल महीने, स्वास्थ्य संकेत और प्रिंट/PDF। WhatsApp पर रोज़ और हर माह आपका निजी फल।', go: 't-dash'},
    {id: '2026-12-10a', em: '🔮', t: 'भविष्यफल — आगे क्या होगा', d: 'आज, सप्ताह, माह, 12 महीने और अगले 20 वर्ष: नौकरी, धन, विवाह, घर, यात्रा, सेहत के संभावित घटनाक्रम, कारण सहित।', go: 't-dash'},
    {id: '2026-11-21h', em: '📦', t: 'मेरे ऑर्डर और परिवार मिलान', d: 'शॉप में अपने सारे ऑर्डर की स्थिति; डैशबोर्ड में परिवार के दो लोगों का एक-क्लिक मिलान; WhatsApp पर उपाय और रत्न।', go: 't-shop'},
    {id: '2026-11-21g', em: '💎', t: 'उपाय, राशि रत्न और रत्न शॉप', d: 'समस्या चुनिए — आपकी कुंडली से मंत्र, दान, व्रत; कौन-सा रत्न पहनें; प्रमाणित रत्न ऑर्डर कीजिए।', go: 't-upay'},
    {id: '2026-11-21f', em: '🧭', t: 'नया, व्यवस्थित मेन्यू', d: 'होम · पंचांग · कुंडली · विद्याएँ · सहायता; पंचांग में पूरा चौघड़िया और होरा, होम पर आपका अपना दिन।', go: 't-today'},
    {id: '2026-11-21e', em: '💍', t: 'मिलान रिपोर्ट भी 9 भाषाओं में', d: 'अष्टकूट तालिका, दोनों की राशि-नक्षत्र और मंगल दोष — क्षेत्रीय भाषा में पहला पन्ना।', go: 't-match'},
    {id: '2026-11-21d', em: '📜', t: 'कुंडली रिपोर्ट 9 भाषाओं में', d: 'मराठी, ગુજરાતી, বাংলা, తెలుగు, ಕನ್ನಡ, தமிழ், മലയാളം में जन्म पत्रिका का पहला पन्ना।', go: 't-kundali'},
    {id: '2026-11-21c', em: '📅', t: 'मुहूर्त सीधे फ़ोन के कैलेंडर में', d: 'मुहूर्त और शुभ लग्न के समय Google/iPhone कैलेंडर में जोड़िए, 30 मिनट पहले याद दिलाएगा।', go: 't-muhurta'},
    {id: '2026-11-21b', em: '⏱️', t: 'अभी कौन-सा चौघड़िया और होरा', d: 'होम के दिन-चक्र में अभी का चौघड़िया, होरा और अगला शुभ समय।', go: 't-home'},
    {id: '2026-11-21a', em: '🔔', t: 'फ़ोन पर रोज़ पंचांग की सूचना', d: 'WhatsApp के बिना हर सुबह ब्राउज़र/ऐप की सूचना।', go: 't-home'},
    {id: '2026-11-20c', em: '🗣️', t: 'तमिल और मलयालम में पंचांग', d: 'WhatsApp और "आज" टैब में अब तमिल व मलयालम भी।', go: 't-today'},
    {id: '2026-11-20b', em: '☁️', t: 'परिवार की प्रोफ़ाइल हर फ़ोन पर', d: 'लॉगिन करने पर "मेरे लोग" खाते से sync होते हैं।', go: 't-dash'},
    {id: '2026-11-20a', em: '📅', t: 'व्रत-त्योहार और राशिफल के पेज', d: 'हर त्योहार की तिथि और हर राशि का अलग पेज।', href: '/tyohar'},
    {id: '2026-11-14b', em: '🪐', t: 'लाइव ग्रह-चक्र और दिन-चक्र', d: 'होम पर अभी आकाश में ग्रह और सूर्य की स्थिति।', go: 't-home'},
    {id: '2026-11-14a', em: '👨‍👩‍👧', t: 'मेरा डैशबोर्ड', d: 'परिवार के हर सदस्य की दशा, आज का दिन और जन्मदिन।', go: 't-dash'},
  ];
  const seenNews = () => LS.get('kundali_news_seen', '');
  $('newsdot').hidden = seenNews() === NEWS[0].id;
  $('newslist').innerHTML = NEWS.map(n => `<div class="ni"><span class="em">${n.em}</span><div><b>${n.t}</b><span>${n.d}</span> ${n.go ? `<a data-go="${n.go}" data-close>देखिए →</a>` : `<a href="${n.href}">देखिए →</a>`}</div></div>`).join('');
  $('newsbtn').onclick = () => { try { $('newsdlg').showModal(); } catch (e) { $('newsdlg').setAttribute('open', ''); } LS.set('kundali_news_seen', NEWS[0].id); $('newsdot').hidden = true; };
  $('newsclose').onclick = () => $('newsdlg').close();
  $('newsdlg').addEventListener('click', e => { if (e.target === $('newsdlg') || e.target.closest('[data-close]')) $('newsdlg').close(); });

  // ---- browser push: daily panchang notification without WhatsApp ----
  (() => {
    const msg = t => { $('push_msg').innerHTML = t; };
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
      msg('<span>इस ब्राउज़र में सूचनाएँ उपलब्ध नहीं। iPhone पर पहले Safari के "Share → Add to Home Screen" से ऐप जोड़ें, फिर वहीं से चालू करें।</span>'); $('push_on').disabled = true; return;
    }
    const u8 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const post = (u, b) => apiFetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)});
    const reg = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('service worker not ready')), 8000))]);
    async function state() {
      const s = await (await reg()).pushManager.getSubscription();
      $('push_on').innerHTML = s ? '<span>समय / शहर अपडेट करें</span>' : '<span>सूचना चालू करें</span>';
      $('push_test').hidden = $('push_off').hidden = !s; return s;
    }
    $('push_time').value = LS.get('kundali_push_time', '06:30');
    $('push_on').onclick = async () => {
      try {
        if (await Notification.requestPermission() !== 'granted') return msg('⚠️ <span>सूचना की अनुमति नहीं मिली — ब्राउज़र की site settings में Notifications को Allow करें।</span>');
        const r = await reg(); let s = await r.pushManager.getSubscription();
        if (!s) { const {publicKey} = await (await apiFetch('/v1/push/key')).json(); s = await r.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: u8(publicKey)}); }
        const own = LS.get('kundali_today_place', null) || {lat: 28.61, lon: 77.2, tz: 'Asia/Kolkata', name: 'दिल्ली'};
        const res = await post('/v1/push/subscribe', {subscription: s.toJSON(), lat: own.lat, lon: own.lon, tz: own.tz, place: own.name || '', lang: EN() ? 'en' : 'hi', daily_time: $('push_time').value || '06:30', moon_sign: LS.get('kundali_profile_moon', {})[LS.get('kundali_profile_active', null)] ?? null});
        const j = await res.json(); if (!res.ok) throw new Error(j.detail || res.status);
        LS.set('kundali_push_time', j.daily_time);
        msg(`✅ <span>रोज़</span> ${esc(j.daily_time)} <span>बजे सूचना आएगी</span> (${esc(own.name || '')}).`); state();
      } catch (e) { msg(e.name === 'NotAllowedError' || /permission/i.test(e.message) ? '⚠️ <span>सूचना की अनुमति नहीं मिली — ब्राउज़र की site settings में Notifications को Allow करें।</span>' : '⚠️ ' + esc(e.message)); }
    };
    $('push_test').onclick = async () => {
      try { const s = await state(); if (!s) return; const j = await (await post('/v1/push/test', {endpoint: s.endpoint})).json();
        msg(j.ok ? '✅ <span>भेज दिया — कुछ सेकंड में सूचना आएगी।</span>' : '⚠️ ' + esc(j.detail || j.status)); } catch (e) { msg('⚠️ ' + esc(e.message)); }
    };
    $('push_off').onclick = async () => {
      try { const s = await state(); if (s) { await post('/v1/push/unsubscribe', {endpoint: s.endpoint}); await s.unsubscribe(); } msg('<span>सूचना बंद कर दी।</span>'); state(); } catch (e) { msg('⚠️ ' + esc(e.message)); }
    };
    state().catch(() => {});
  })();

  // deep links from the search pages: /#wa, /#t-today, /#t-dash …
  const deepLink = () => { const h = location.hash.slice(1); if (h === 'wa') { window.showTab('t-kundali'); setTimeout(() => $('wacard')?.scrollIntoView({behavior: 'smooth'}), 120); } else if (/^t-[a-z]+$/.test(h) && $(h)) window.showTab(h); };
  if (document.readyState === 'complete') setTimeout(deepLink, 400); else window.addEventListener('load', () => setTimeout(deepLink, 400));
  window.addEventListener('hashchange', deepLink);

  // greeting by time of day
  const greet = () => { const h = new Date().getHours(); $('hm_hello').textContent = h < 12 ? '🌅 शुभ प्रभात' : h < 17 ? '☀️ शुभ दोपहर' : h < 21 ? '🌇 शुभ संध्या' : '🌙 शुभ रात्रि'; };
  greet();

  // hero quick form → fills the main kundali form and builds the chart
  const today = new Date(); $('hm_date').value = ''; $('hm_time').value = '';
  $('hm_form').addEventListener('submit', e => {
    e.preventDefault();
    const pl = findPlace($('hm_city').value);
    if (!pl) { $('hm_err').innerHTML = '<span style="color:#c62828">शहर सूची में नहीं मिला — पास का बड़ा शहर लिखिए या "कुंडली" टैब में अक्षांश-देशांतर डालिए।</span>'; return; }
    $('name').value = $('hm_name').value.trim(); $('date').value = $('hm_date').value; $('time').value = $('hm_time').value;
    $('citysearch').value = `${pl.name} · ${pl.hi}, ${pl.state}`; $('lat').value = pl.lat; $('lon').value = pl.lon; $('tz').value = pl.tz;
    window.showTab('t-kundali'); $('f').requestSubmit();
    const prof = {id: 'p' + Date.now().toString(36), name: $('hm_name').value.trim() || 'मेरी कुंडली', rel: 'स्वयं', date: $('hm_date').value, time: $('hm_time').value, lat: pl.lat, lon: pl.lon, tz: pl.tz, place: pl.hi || pl.name};
    const list = LS.get('kundali_profiles', []);
    if (!list.some(x => x.date === prof.date && x.time === prof.time && Math.abs(x.lat - prof.lat) < 1e-3)) { list.push(prof); LS.set('kundali_profiles', list); if (!LS.get('kundali_profile_active', null)) LS.set('kundali_profile_active', prof.id); renderPeople(); if (window._pushProfile) window._pushProfile(); }
  });

  // today at a glance (home)
  let glanceKey = '';
  window.loadHome = async function () { try { window.renderMine && window.renderMine(); } catch (e) {} if ($('hm_rashi') && $('hm_rashi').dataset.lang !== (EN() ? 'en' : 'hi')) document.querySelector('#hm_signs button.on')?.click();
    greet();
    const own = LS.get('kundali_today_place', null);
    const lat = own ? own.lat : +($('lat').value || 28.61), lon = own ? own.lon : +($('lon').value || 77.2), tz = own ? own.tz : (($('tz').value || '').trim() || 'Asia/Kolkata');
    const d = new Date(), key = `${lat},${lon},${tz},${d.toDateString()},${EN()}`; if (glanceKey === key) return; glanceKey = key;
    try {
      const q = `date=${isoLocal(d)}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`;
      const [p, f] = await Promise.all([apiFetch('/v1/panchang/day?' + q).then(r => r.json()), apiFetch(`/v1/festivals?year=${d.getFullYear()}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`).then(r => r.json()).catch(() => ({events: []}))]);
      const en = EN();
      const next = (f.events || []).filter(e => ['festival', 'ekadashi', 'purnima', 'amavasya', 'grahan'].includes(e.kind) && e.date >= isoLocal(d)).sort((a, b) => a.date.localeCompare(b.date))[0];
      const days = next ? Math.round((new Date(next.date) - new Date(isoLocal(d))) / 86400000) : null;
      const end = (t, n) => `${esc(t || '—')}${n ? '+' : ''}`;
      const tile = (k, v, sub, go) => `<div class="tile${go ? ' link' : ''}"${go ? ` data-go="${go}"` : ''}><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
      $('hm_glance').innerHTML =
        tile('<span>आज</span>', `<span>${esc(en ? p.vara : p.vara_hi)}</span>`, d.toLocaleDateString(en ? 'en-IN' : 'hi-IN', {day: 'numeric', month: 'long'}) + ` · <span>वि.सं.</span> ${p.vikram_samvat}`, 't-today') +
        tile('<span>तिथि</span>', `<span>${esc(en ? p.paksha : p.paksha_hi)}</span> <span>${esc(en ? p.tithi : p.tithi_hi)}</span>`, `${end(p.tithi_ends, p.tithi_ends_next_day)} <span>तक</span>`, 't-today') +
        tile('<span>नक्षत्र</span>', `<span>${esc(en ? p.nakshatra : p.nakshatra_hi)}</span>`, `${end(p.nakshatra_ends, p.nakshatra_ends_next_day)} <span>तक</span>`, 't-today') +
        tile('<span>सूर्योदय · सूर्यास्त</span>', `${esc(p.sunrise)} · ${esc(p.sunset)}`, `<span>चंद्रोदय</span> ${esc(p.moonrise || '—')}`, 't-today') +
        tile('<span>राहु काल</span>', p.rahu_kaal ? `${esc(p.rahu_kaal.start)}–${esc(p.rahu_kaal.end)}` : '—', p.abhijit ? `<span>अभिजित</span> ${esc(p.abhijit.start)}–${esc(p.abhijit.end)}` : '', 't-today') +
        (next ? tile('<span>अगला पर्व</span>', `<span>${esc(en ? next.name_en : next.name_hi)}</span>`, days === 0 ? '<span>आज</span>' : days === 1 ? '<span>कल</span>' : `${days} <span>दिन बाद</span> · ${esc(next.date.slice(8, 10))}-${esc(next.date.slice(5, 7))}`, 't-today') : '');
      window._lastDay = {p, tz}; if (window.drawDayArc) window.drawDayArc(p, tz);
    } catch (e) { $('hm_glance').innerHTML = `<div class="tile"><div class="k">पंचांग</div><div class="v muted">लोड नहीं हुआ</div></div>`; }
    renderPeople();
  };


  // ---- live sky wheel, day arc, page heads, reveal-on-scroll, counters, tab transitions ----
  const SIGN_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(c => c + '\uFE0E');
  const SIGN_SHORT_HI = ['मेष', 'वृष', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
  const SIGN_SHORT_EN = ['Mesha', 'Vrisha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrischika', 'Dhanu', 'Makara', 'Kumbha', 'Meena'];
  const PL_HI = {Sun: 'सू', Moon: 'चं', Mars: 'मं', Mercury: 'बु', Jupiter: 'गु', Venus: 'शु', Saturn: 'श', Rahu: 'रा', Ketu: 'के'};
  const PL_EN = {Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke'};
  const PL_COL = {Sun: '#ffb347', Moon: '#e9f0ff', Mars: '#ff6b5a', Mercury: '#7ee0a1', Jupiter: '#ffd95a', Venus: '#f7c6ff', Saturn: '#8fb3ff', Rahu: '#b08cff', Ketu: '#c9a27e'};
  const pt = (deg, r) => { const a = (180 - deg) * Math.PI / 180; return [+(r * Math.cos(a)).toFixed(2), +(-r * Math.sin(a)).toFixed(2)]; };   // 0° Aries on the left, counter-clockwise
  let skyData = null, skyLang = null;
  function drawSky() {
    const svg = $('hm_sky'); if (!svg) return;
    const en = EN(); skyLang = en;
    let g = '<defs><radialGradient id="skc" r="1"><stop offset="0" stop-color="#ffcf73" stop-opacity=".9"/><stop offset=".55" stop-color="#ff8f3c" stop-opacity=".25"/><stop offset="1" stop-color="#ff8f3c" stop-opacity="0"/></radialGradient></defs>';
    g += '<g class="rot"><circle r="192" fill="none" stroke="rgba(255,210,122,.25)" stroke-dasharray="2 7"/>' + Array.from({length: 72}, (_, i) => { const [x1, y1] = pt(i * 5, 186), [x2, y2] = pt(i * 5, i % 6 ? 190 : 194); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,210,122,.35)"/>`; }).join('') + '</g>';
    g += '<circle r="176" fill="rgba(255,255,255,.03)" stroke="rgba(255,210,122,.55)"/><circle r="128" fill="rgba(10,6,30,.35)" stroke="rgba(255,210,122,.4)"/>';
    for (let i = 0; i < 12; i++) {
      const [x1, y1] = pt(i * 30, 128), [x2, y2] = pt(i * 30, 176), [tx, ty] = pt(i * 30 + 15, 160), [nx, ny] = pt(i * 30 + 15, 139);
      g += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,210,122,.4)"/>`;
      g += `<g class="sg" style="--i:${i}"><text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" font-size="17" fill="#ffd27a">${SIGN_GLYPH[i]}</text><text x="${nx}" y="${ny}" text-anchor="middle" dominant-baseline="central" font-size="9.5" fill="#d8cde9">${en ? SIGN_SHORT_EN[i] : SIGN_SHORT_HI[i]}</text></g>`;
    }
    g += '<g class="rot2">' + Array.from({length: 27}, (_, i) => { const [x1, y1] = pt(i * 360 / 27, 122), [x2, y2] = pt(i * 360 / 27, 128); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(207,194,255,.45)"/>`; }).join('') + '</g>';
    g += '<circle r="46" fill="url(#skc)"/><circle r="30" fill="none" stroke="rgba(255,210,122,.5)" stroke-dasharray="3 4" class="rot2"/>';
    if (skyData) {
      const ps = [...skyData.planets].sort((a, b) => a.longitude - b.longitude); const placed = [];
      ps.forEach((p, i) => {
        let r = 104; while (placed.some(q => Math.abs(((q.lon - p.longitude + 540) % 360) - 180) < 9 && q.r === r)) r -= 22;
        placed.push({lon: p.longitude, r});
        const [x, y] = pt(p.longitude, r), [lx, ly] = pt(p.longitude, 128), [ix, iy] = pt(p.longitude, r + 12), col = PL_COL[p.name] || '#fff';
        const tip = `${en ? p.name : p.name_hi}: ${en ? p.sign_name : p.sign_name_hi} ${p.degree.toFixed(1)}° · ${en ? p.nakshatra : p.nakshatra_hi}${p.retrograde && !['Rahu', 'Ketu'].includes(p.name) ? (en ? ' (R)' : ' (वक्री)') : ''}`;
        g += `<line x1="${ix}" y1="${iy}" x2="${lx}" y2="${ly}" stroke="${col}" stroke-opacity=".35" stroke-dasharray="2 3"/>`;
        g += `<g transform="translate(${x} ${y})"><circle class="halo" r="11" fill="none" stroke="${col}" style="--i:${i}"/><g class="pl" style="--i:${i}"><title>${esc(tip)}</title><circle r="12.5" fill="#1a1238" stroke="${col}" stroke-width="1.6"/><text text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="700" fill="${col}">${(en ? PL_EN : PL_HI)[p.name]}${p.retrograde && !['Rahu', 'Ketu'].includes(p.name) ? '*' : ''}</text></g></g>`;
      });
    }
    g += `<text y="-4" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${en ? 'Now' : 'अभी'}</text><text y="12" text-anchor="middle" font-size="9" fill="#d8cde9">${en ? 'sidereal' : 'निरयण'}</text>`;
    svg.innerHTML = g;
  }
  async function loadSky() {
    try {
      if (!skyData || Date.now() - skyData._t > 5 * 60000) { skyData = await (await apiFetch('/v1/sky')).json(); skyData._t = Date.now(); drawSky(); }
      else if (skyLang !== EN()) drawSky();
      const t = new Date(skyData.at); $('hm_sky_at').textContent = t.toLocaleTimeString(EN() ? 'en-IN' : 'hi-IN', {hour: '2-digit', minute: '2-digit'});
    } catch (e) { if (!$('hm_sky').innerHTML) drawSky(); }
  }
  drawSky(); window.loadSky = loadSky;

  const hm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function nowMinIn(tz) { try { const [h, m] = new Intl.DateTimeFormat('en-GB', {timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date()).split(':'); return +h * 60 + +m; } catch (e) { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); } }
  window.drawDayArc = function (p, tz) {
    const sr = hm(p.sunrise), ss = hm(p.sunset); if (sr == null || ss == null || ss <= sr) return;
    const card = $('hm_daycard'); card.hidden = false;
    const en = EN(), now = nowMinIn(tz), len = ss - sr, f = (now - sr) / len, C = [300, 182], R = 160;
    const P = fr => { const a = Math.PI * (1 - Math.max(0, Math.min(1, fr))); return [+(C[0] + R * Math.cos(a)).toFixed(1), +(C[1] - R * Math.sin(a)).toFixed(1)]; };
    const arc = (f1, f2, col, w) => { const [x1, y1] = P(f1), [x2, y2] = P(f2); return `<path d="M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`; };
    let g = `<defs><linearGradient id="skyday" x1="0" x2="1"><stop offset="0" stop-color="#f3a23a" stop-opacity=".25"/><stop offset=".5" stop-color="#ffd27a" stop-opacity=".45"/><stop offset="1" stop-color="#c2541b" stop-opacity=".25"/></linearGradient></defs>`;
    g += `<line x1="${C[0] - R - 20}" y1="${C[1]}" x2="${C[0] + R + 20}" y2="${C[1]}" stroke="currentColor" stroke-opacity=".25"/>`;
    g += arc(0, 1, 'url(#skyday)', 14);
    if (f > 0) g += arc(0, Math.min(f, 1), '#f3a23a', 3);
    const seg = (o, col) => { if (!o) return ''; const a1 = (hm(o.start) - sr) / len, a2 = (hm(o.end) - sr) / len; return a2 > a1 ? arc(Math.max(0, a1), Math.min(1, a2), col, 14) : ''; };
    g += seg(p.rahu_kaal, '#e0533d') + seg(p.abhijit, '#2e9d5b');
    for (let h = 0; h <= 4; h++) { const [x, y] = P(h / 4), [x2, y2] = [C[0] + (x - C[0]) * 1.1, C[1] + (y - C[1]) * 1.1]; g += `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-opacity=".3"/>`; }
    g += `<text x="${C[0] - R}" y="${C[1] + 18}" text-anchor="middle" font-size="13" fill="currentColor">🌅 ${esc(p.sunrise)}</text><text x="${C[0] + R}" y="${C[1] + 18}" text-anchor="middle" font-size="13" fill="currentColor">🌇 ${esc(p.sunset)}</text>`;
    let info;
    const dur = m => { const h = Math.floor(m / 60), mm = Math.round(m % 60); return en ? `${h ? h + 'h ' : ''}${mm}m` : `${h ? h + ' घं ' : ''}${mm} मि`; };
    if (f >= 0 && f <= 1) {
      const [x, y] = P(f);
      g += `<g class="sun"><circle cx="${x}" cy="${y}" r="13" fill="#ffcf57" stroke="#f3a23a" stroke-width="3"/></g>`;
      info = en ? `${Math.round(f * 100)}% of the day gone · sunset in ${dur(ss - now)}` : `दिन का ${Math.round(f * 100)}% बीता · सूर्यास्त में ${dur(ss - now)}`;
      if (p.rahu_kaal && now >= hm(p.rahu_kaal.start) && now < hm(p.rahu_kaal.end)) info += en ? ' · Rahu kaal now' : ' · अभी राहु काल';
      if (p.abhijit && now >= hm(p.abhijit.start) && now < hm(p.abhijit.end)) info += en ? ' · Abhijit muhurta now' : ' · अभी अभिजित मुहूर्त';
    } else {
      g += `<text x="${C[0]}" y="${C[1] - 60}" text-anchor="middle" font-size="34">🌙</text>`;
      const toSr = now < sr ? sr - now : 1440 - now + sr;
      info = en ? `Night · sunrise in ${dur(toSr)}` : `रात्रि · सूर्योदय में ${dur(toSr)}`;
    }
    g += `<text x="${C[0]}" y="${C[1] - 14}" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor">${en ? 'Day length' : 'दिनमान'} ${dur(len)}</text>`;
    $('hm_arc').innerHTML = g; $('hm_dayinfo').textContent = info;
    loadNow(tz);
    const row = (k, v) => v ? `<span>${k}</span><b>${esc(v)}</b>` : '';
    $('hm_daylist').innerHTML = row('<span>सूर्योदय · सूर्यास्त</span>', `${p.sunrise} – ${p.sunset}`) + row('<span>राहु काल</span>', p.rahu_kaal && `${p.rahu_kaal.start}–${p.rahu_kaal.end}`) +
      row('<span>अभिजित मुहूर्त</span>', p.abhijit && `${p.abhijit.start}–${p.abhijit.end}`) + row('<span>चंद्रोदय</span>', p.moonrise) + row('<span>दिनमान</span>', dur(len));
  };

  async function loadNow(tz) {
    try {
      const own = LS.get('kundali_today_place', null);
      const lat = own ? own.lat : +($('lat').value || 28.61), lon = own ? own.lon : +($('lon').value || 77.2);
      const r = await (await apiFetch(`/v1/now?lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz || (own && own.tz) || 'Asia/Kolkata')}`)).json();
      if (!r.available) { $('hm_now').innerHTML = ''; return; }
      const en = EN(), m = n => { const h = Math.floor(n / 60), mm = n % 60; return en ? (h ? `${h}h ${mm}m` : `${mm} min`) : (h ? `${h} घं ${mm} मि` : `${mm} मि`); };
      const at = (x, k) => x ? `<span class="nc ${x.nature === 'inauspicious' ? 'bad' : x.nature}"><i>${k}</i> <b>${esc(en ? (x.name || x.lord) : (x.name_hi || x.lord_hi))}</b> <i>· ${m(x.mins_left)} ${en ? 'left' : 'बाकी'}</i></span>` : '';
      const nx = (x, k) => x ? `<span class="nc"><i>${k}</i> <b>${esc(en ? (x.name || x.lord) : (x.name_hi || x.lord_hi))}</b> <i>${esc(x.start)} (${en ? 'in ' + m(x.mins_to) : m(x.mins_to) + ' में'})</i></span>` : '';
      $('hm_now').innerHTML = (r.rahu_kaal_now ? `<span class="nc alert">⚠️ ${en ? 'Rahu kaal now' : 'अभी राहु काल'} · ${esc(r.rahu_kaal.end)} ${en ? 'till' : 'तक'}</span>` : '') +
        (r.abhijit_now ? `<span class="nc good">✨ ${en ? 'Abhijit muhurta now' : 'अभी अभिजित मुहूर्त'}</span>` : '') +
        at(r.choghadiya, en ? 'Choghadiya' : 'चौघड़िया') + at(r.hora, en ? 'Hora' : 'होरा') +
        nx(r.next_good_choghadiya, en ? 'Next good' : 'अगला शुभ');
    } catch (e) { /* strip is optional */ }
  }

  // ---- "आपके लिए आज" on Home: the active family profile's day at a glance (from the dashboard, cached per day) ----
  $('sh_mine').addEventListener('click', async e => {
    const inv = e.target.closest('[data-inv]');
    if (inv) { try { const r = await apiFetch('/v1/shop/invoice', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({order_id: inv.dataset.inv, phone: inv.dataset.ph})}); const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      const w = window.open(URL.createObjectURL(new Blob([d.html], {type: 'text/html'})), '_blank'); if (!w) alert('pop-up blocked'); } catch (err) { alert(err.message); } return; }
    const go = e.target.closest('[data-rvgo]'); if (!go) return;
    const box = go.closest('[data-rv]'), [order_id, phone, product_id] = box.dataset.rv.split('|');
    try { const r = await apiFetch('/v1/shop/review', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({order_id, phone, product_id, rating: +box.querySelector('select').value, text: box.querySelector('input').value})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail); box.innerHTML = `✅ ${(window.getLang && window.getLang() === 'en') ? 'Thank you for the review!' : 'समीक्षा के लिए धन्यवाद!'}`; } catch (err) { box.insertAdjacentHTML('beforeend', ` <span class="bad">${esc(err.message)}</span>`); }
  });
  async function renderMine() {
    const box = $('hm_mine'); if (!box) return;
    const list = LS.get('kundali_profiles', []), act = LS.get('kundali_profile_active', null), p = list.find(x => x.id === act) || list[0];
    const en = EN();
    if (!p) { box.innerHTML = `<div class="mine-empty"><span class="em">✨</span><div><b>${en ? 'Your own day, every day' : 'आपका अपना दिन, रोज़'}</b><span>${en ? 'Add your birth details once — your personal day score, running dasha and alerts appear here.' : 'एक बार जन्म विवरण जोड़िए — यहाँ रोज़ आपका निजी दिन-स्कोर, चल रही दशा और सूचनाएँ दिखेंगी।'}</span></div><button type="button" data-go="t-dash">${en ? 'Add profile' : 'प्रोफ़ाइल जोड़िए'}</button></div>`; return; }
    const today = new Date().toDateString(), key = p.id + today + (en ? 'en' : 'hi');
    let c = LS.get('kundali_mine_cache', null);
    if (!c || c.key !== key) {
      box.innerHTML = `<div class="muted">${en ? 'Loading your day…' : 'आपका दिन लोड हो रहा है…'}</div>`;
      try { const r = await apiFetch('/v1/dashboard', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name: p.name, date: p.date, time: p.time, tz: p.tz, lat: p.lat, lon: p.lon})});
        const d = await r.json(); if (!r.ok) throw new Error(d.detail);
        const T = d.today || {}, R = T.rashifal || {}, P = T.personal || {};
        const sc = P.score ?? R.score ?? null, G = sc == null ? null : sc >= 70 ? ['उत्तम', 'excellent'] : sc >= 55 ? ['शुभ', 'good'] : sc >= 40 ? ['मिश्रित', 'mixed'] : ['संयम रखें', 'go easy'];
        c = {key, name: p.name || '', score: sc, grade: G ? G[en ? 1 : 0] : '', line: (() => { const a = (T.alerts || [])[0], u = (d.upcoming || [])[0], cut = t => t.length > 120 ? t.slice(0, 118) + '…' : t;
          if (a) return cut(en ? (a.en || a.text_en || a.title_en || '') : (a.hi || a.text_hi || a.title_hi || ''));
          if (u) return cut(`${en ? 'Next' : 'आगे'} ${u.date.slice(8, 10)}-${u.date.slice(5, 7)}: ${en ? u.en : u.hi}`);
          return ''; })(),
             moon: en ? d.identity.moon_sign : d.identity.moon_sign_hi, nak: en ? d.identity.nakshatra : d.identity.nakshatra_hi,
             dasha: (d.dasha || []).slice(0, 2).map(x => en ? x.lord : x.lord_hi).join(' › '), sade: d.sade_sati && d.sade_sati.active, bday: d.birthday && d.birthday.days};
        LS.set('kundali_mine_cache', c);
      } catch (e) { box.innerHTML = ''; return; }
    }
    const ring = typeof ringSvg === 'function' && c.score != null ? ringSvg(c.score, 70) : '';
    box.innerHTML = `<div class="mine-row">${ring}<div class="mine-txt"><span class="k">${en ? 'Today for' : 'आज'} <b>${esc(c.name || (en ? 'you' : 'आपके लिए'))}</b>${c.grade ? ` · <span class="pill">${esc(c.grade)}</span>` : ''}</span>
      <span class="l">${esc(c.line)}</span>
      <span class="chips"><span>🌙 ${esc(c.moon)} · ${esc(c.nak)}</span>${c.dasha ? `<span>⏳ ${esc(c.dasha)}</span>` : ''}${c.sade ? `<span class="warn">${en ? 'Sade Sati' : 'साढ़ेसाती'}</span>` : ''}${c.bday != null && c.bday <= 30 ? `<span>🎂 ${c.bday} ${en ? 'days' : 'दिन'}</span>` : ''}</span></div>
      <button type="button" class="ghost" data-go="t-dash">${en ? 'Dashboard →' : 'डैशबोर्ड →'}</button></div>`;
  }
  window.renderMine = renderMine;

  // page heads for every tool page (icon from the matching home feature card)
  const PAGEHEAD = {
    't-dash': ['मेरा डैशबोर्ड', 'परिवार की प्रोफ़ाइल — दशा, आज का दिन, आगामी बदलाव और जन्मदिन एक जगह'],
    't-today': ['आज का पंचांग', 'तिथि कब से कब तक, नक्षत्र, राहु काल, चौघड़िया, ग्रहण'],
    't-kundali': ['जन्म कुंडली', 'लग्न, नवांश, 16 वर्ग, षड्बल, दशा, योग — विस्तृत PDF रिपोर्ट'],
    't-match': ['कुंडली मिलान', 'अष्टकूट + दशकूट, मंगल दोष, भकूट-नाड़ी परिहार'],
    't-mine': ['मेरी कुंडलियाँ', 'लॉगिन करके सहेजी गई कुंडलियाँ और प्रोफ़ाइल'],
    't-muhurta': ['मुहूर्त', 'विवाह, गृह प्रवेश, वाहन, व्यापार — लग्न-शुद्धि सहित'],
    't-cal': ['कैलेंडर स्टूडियो', 'पंचांग वाला अपना ब्रांडेड कैलेंडर, विज्ञापन-स्थान सहित'],
    't-tarot': ['टैरो', 'एक कार्ड, तीन कार्ड, केल्टिक क्रॉस'],
    't-vastu': ['वास्तु', 'नक्शा अपलोड कर 16 ज़ोन और वास्तु-पुरुष मंडल'],
    't-palm': ['हस्तरेखा', 'फ़ोटो से AI पहचान या खुद रेखाएँ बनाइए'],
    't-prashna': ['प्रश्न कुंडली', 'KP अंक (1–249) से सवाल का उत्तर'],
    't-learn': ['ज्योतिष सीखिए', '54 शब्द, 10 पाठ, प्रश्नोत्तरी'],
    't-ask': ['AI से पूछिए', 'अपनी कुंडली के आधार पर बातचीत'],
    't-upay': ['उपाय व रत्न', 'समस्या चुनिए — आपकी कुंडली के कमज़ोर ग्रहों के अनुसार मंत्र, दान, व्रत; और राशि रत्न'],
    't-shop': ['रत्न शॉप', 'प्रमाणित रत्न, उपरत्न, रुद्राक्ष, यंत्र — UPI या कैश ऑन डिलीवरी'],
    't-consult': ['ज्योतिषी परामर्श', 'अनुभवी ज्योतिषी से सवाल, WhatsApp पर उत्तर'],
  };
  const ICON_FALLBACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg>';
  for (const [id, [t, sub]] of Object.entries(PAGEHEAD)) {
    const sec = $(id); if (!sec || sec.querySelector(':scope > .pagehead')) continue;
    const ic = document.querySelector(`.feat[data-go="${id}"] .ic svg`)?.outerHTML || (id === 't-dash' ? document.querySelector('#tabs button[data-tab="t-dash"] svg')?.outerHTML : '') || ICON_FALLBACK;
    const h = document.createElement('div'); h.className = 'pagehead';
    h.innerHTML = `<span class="ic">${ic}</span><div><h2>${t}</h2><p>${sub}</p></div>`;
    sec.insertBefore(h, sec.firstChild);
  }

  // reveal on scroll
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), {rootMargin: '0px 0px -6% 0px'}) : null;
  function armReveal(root) {
    const els = root.querySelectorAll('.glance .tile, .dayarc, h3.sec, .sec-sub, .features .feat, #hm_rashi_card, .wa-band, .trust > *, .faq, .tab > .card, .dgrid > .card, .pagehead');
    let k = 0;
    els.forEach(el => { if (el.classList.contains('in') || el.closest('.hero')) return; el.classList.add('reveal'); el.style.setProperty('--d', k++ % 8); if (io) io.observe(el); else el.classList.add('in'); });
  }
  // count-up numbers in the hero
  function countUp() { document.querySelectorAll('[data-count]').forEach(el => { if (el.dataset.done) return; el.dataset.done = 1; const to = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
    const step = t => { const k = Math.min(1, (t - t0) / 1200), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = v + suf; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }

  const _show2 = window.showTab;
  window.showTab = id => { _show2(id); const sec = $(id); if (sec) { sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter'); armReveal(sec); } if (id === 't-home') { loadSky(); countUp(); } };
  document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { const sec = $(b.dataset.tab); if (sec) { sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter'); armReveal(sec); } if (b.dataset.tab === 't-home') loadSky(); }));
  armReveal(document);
  if (document.querySelector('.tab.on')?.id === 't-home') { loadSky(); countUp(); }
  setInterval(() => { if (document.querySelector('.tab.on')?.id === 't-home' && !document.hidden) { loadSky(); if (window._lastDay) window.drawDayArc(window._lastDay.p, window._lastDay.tz); } }, 60000);

  // rashifal picker on home
  $('hm_signs').addEventListener('click', async e => {
    const b = e.target.closest('button[data-sign]'); if (!b) return;
    [...$('hm_signs').children].forEach(x => x.classList.toggle('on', x === b)); LS.set('kundali_home_sign', +b.dataset.sign);
    $('hm_rashi').innerHTML = '<span class="muted">…</span>';
    try {
      const r = await (await apiFetch(`/v1/rashifal?date=${isoLocal(new Date())}&period=daily&tz=Asia%2FKolkata`)).json();
      const sg = r.signs[+b.dataset.sign], en = EN();
      $('hm_rashi').dataset.lang = en ? 'en' : 'hi'; $('hm_rashi').innerHTML = `<div class="ring">${ringSvg(sg.score)}<div><b style="font-size:1.1rem">${esc(en ? sg.sign_name : sg.sign_name_hi)}</b> — <span>${esc(en ? sg.grade_en : sg.grade_hi)}</span><div class="muted">${esc(en ? sg.summary_en : sg.summary_hi)}</div>
        <div style="margin-top:6px;font-size:.9rem">${sg.planets.filter(x => ['Moon', 'Jupiter', 'Saturn'].includes(x.planet)).map(x => `• <b>${esc(en ? x.planet : x.planet_hi)}</b>: ${esc((en ? x.text_en : x.text_hi).split(': ').pop())}`).join('<br>')}</div>
        <div class="muted" style="font-size:.82rem;margin-top:4px"><span>शुभ रंग</span> ${esc(en ? r.lucky_colour : r.lucky_colour_hi)} · <span>शुभ अंक</span> ${r.lucky_number}</div></div></div>`;
    } catch (err) { $('hm_rashi').textContent = err.message; }
  });
  const ringSvg = (v, size = 74, label = '') => { const r = 30, c = 2 * Math.PI * r, col = v >= 70 ? '#2e7d32' : v >= 55 ? '#558b2f' : v >= 40 ? '#b26a00' : '#c62828';
    return `<svg viewBox="0 0 74 74" width="${size}" height="${size}" role="img" aria-label="${v}/100"><circle cx="37" cy="37" r="${r}" fill="none" stroke="color-mix(in srgb, currentColor 12%, transparent)" stroke-width="8"/><circle cx="37" cy="37" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 37 37)"/><text x="37" y="${label ? 38 : 42}" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${v}</text>${label ? `<text x="37" y="52" text-anchor="middle" font-size="8" fill="currentColor" opacity=".7">${label}</text>` : ''}</svg>`; };
  window.ringSvg = ringSvg;
  const hs = LS.get('kundali_home_sign', null); if (hs !== null) setTimeout(() => $('hm_signs').children[hs]?.click(), 400);

  // ---------- profiles ("मेरे लोग") and dashboard ----------
  const profiles = () => LS.get('kundali_profiles', []);
  const activeId = () => LS.get('kundali_profile_active', null);
  function renderPeople() {
    const list = profiles(), act = activeId(), meta = LS.get('kundali_profile_meta', {});
    const card = (p, home) => `<button type="button" class="person${!home && p.id === act ? ' on' : ''}" data-pid="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.rel || '')}${meta[p.id] ? ' · ' + esc(meta[p.id]) : ''}</span><span style="display:block">${esc(p.date.split('-').reverse().join('-'))} ${esc(p.time)}</span></button>`;
    $('dash_people').innerHTML = list.map(p => card(p, false)).join('') + `<button type="button" class="person add" id="dash_addbtn">+ <span>जोड़िए</span></button>`;
    $('hm_people').innerHTML = list.map(p => card(p, true)).join('');
    $('hm_people_wrap').hidden = !list.length;
    $('dash_addbtn').onclick = () => { $('dash_addbox').open = true; $('dp_name').focus(); };
  }
  window.renderPeople = renderPeople;
  const openProfile = id => { LS.set('kundali_profile_active', id); window.showTab('t-dash'); renderPeople(); loadDash(); };
  $('hm_people').addEventListener('click', e => { const b = e.target.closest('[data-pid]'); if (b) openProfile(b.dataset.pid); });
  $('dash_people').addEventListener('click', e => { const b = e.target.closest('[data-pid]'); if (b) openProfile(b.dataset.pid); });
  $('dash_add').addEventListener('submit', e => {
    e.preventDefault(); const pl = findPlace($('dp_city').value);
    if (!pl) { alert('शहर सूची में नहीं मिला'); return; }
    const p = {id: 'p' + Date.now().toString(36), name: $('dp_name').value.trim(), rel: $('dp_rel').value, date: $('dp_date').value, time: $('dp_time').value, lat: pl.lat, lon: pl.lon, tz: pl.tz, place: pl.hi || pl.name};
    LS.set('kundali_profiles', [...profiles(), p]); $('dash_add').reset(); $('dash_addbox').open = false; openProfile(p.id); window._pushProfile();
  });
  $('dash_fromchart').onclick = () => {
    const b = window.lastBody; if (!b) { alert('पहले "कुंडली" टैब में कुंडली बनाइए।'); return; }
    const p = {id: 'p' + Date.now().toString(36), name: b.name || 'बिना नाम', rel: 'अन्य', date: b.date, time: b.time, lat: b.lat, lon: b.lon, tz: b.tz, place: $('citysearch').value.split(' · ').pop() || ''};
    LS.set('kundali_profiles', [...profiles(), p]); openProfile(p.id); window._pushProfile();
  };
  // ---- two-way sync of "मेरे लोग" with the signed-in account (server table people, per org) ----
  const sameBirth = (a, b) => a.date === b.date && a.time === b.time && Math.abs(a.lat - b.lat) < 1e-3 && Math.abs(a.lon - b.lon) < 1e-3;
  let syncing = false, lastSyncTok = null;
  async function syncProfiles(force) {
    if (!window.authToken || syncing || (!force && lastSyncTok === window.authToken)) return;
    syncing = true; const st = $('dash_sync');
    try {
      st.hidden = false; st.innerHTML = '☁️ <span>खाते से sync हो रहा है…</span>';
      const call = async (m, u, body) => { const r = await apiFetch(u, {method: m, headers: body ? {'Content-Type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined}); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.status); return r.json(); };
      const server = (await call('GET', '/v1/people')).people || [];
      let list = profiles(); const seen = new Set();
      // 1) a profile synced earlier but gone from the account was deleted elsewhere
      list = list.filter(p => !p.sid || server.some(x => x.id === p.sid));
      // 2) push local-only profiles (or link them to an identical saved person)
      for (const p of list) {
        if (p.sid) { seen.add(p.sid); continue; }
        const m = server.find(x => !seen.has(x.id) && sameBirth(x.birth, p));
        if (m) { p.sid = m.id; seen.add(m.id); continue; }
        const r = await call('POST', '/v1/people', {name: p.name || 'बिना नाम', rel: p.rel || '', date: p.date, time: p.time, tz: p.tz, lat: +p.lat, lon: +p.lon, place: p.place || ''});
        p.sid = r.id; seen.add(r.id);
      }
      // 3) pull people saved from another device
      for (const x of server) if (!seen.has(x.id)) list.push({id: 's_' + x.id, sid: x.id, name: x.name, rel: x.rel || '', date: x.birth.date, time: x.birth.time, tz: x.birth.tz, lat: x.birth.lat, lon: x.birth.lon, place: x.place || ''});
      LS.set('kundali_profiles', list);
      if (!list.some(p => p.id === activeId())) LS.set('kundali_profile_active', list[0]?.id || null);
      lastSyncTok = window.authToken; renderPeople();
      st.innerHTML = `☁️ <span>खाते से जुड़ा</span> · ${list.length} <span>प्रोफ़ाइल</span>`;
    } catch (e) { st.innerHTML = '⚠️ <span>sync नहीं हुआ</span>: ' + esc(e.message); }
    finally { syncing = false; }
  }
  window.syncProfiles = syncProfiles;
  window._unsyncProfile = p => { if (p && p.sid && window.authToken) apiFetch('/v1/people/' + p.sid, {method: 'DELETE'}).catch(() => {}); };
  window._pushProfile = () => { if (window.authToken) syncProfiles(true); };
  $('dash_import').onclick = () => syncProfiles(true);
  setInterval(() => { $('dash_import').hidden = !window.authToken; if (!window.authToken) { $('dash_sync').hidden = true; lastSyncTok = null; } else syncProfiles(); }, 2000);

  let dashKey = '';
  async function loadDash(force) {
    const p = profiles().find(x => x.id === activeId()); if (!p) { renderPeople(); return; }
    const key = p.id + (EN() ? 'en' : 'hi') + new Date().toDateString(); if (!force && dashKey === key) return; dashKey = key;
    $('dash_view').innerHTML = '<div class="card muted"><span>डैशबोर्ड बन रहा है…</span></div>';
    try {
      const body = {name: p.name, date: p.date, time: p.time, tz: p.tz, lat: p.lat, lon: p.lon};
      const r = await apiFetch('/v1/dashboard', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const en = EN(), I = d.identity, T = d.today;
      const meta = LS.get('kundali_profile_meta', {}); meta[p.id] = en ? I.moon_sign : I.moon_sign_hi; LS.set('kundali_profile_meta', meta); const mi = LS.get('kundali_profile_moon', {}); mi[p.id] = I.moon_sign_index; LS.set('kundali_profile_moon', mi); LS.set('kundali_mine_cache', null); renderPeople();
      const dasha = d.dasha.map(x => `<div style="display:flex;justify-content:space-between;font-size:.9rem"><span><b>${esc(en ? x.lord : x.lord_hi)}</b> <span class="muted">${esc(en ? x.level_en : x.level_hi)}</span></span><span class="muted">${esc(x.end.split('-').reverse().join('-'))} <span>तक</span></span></div><div class="bar"><i style="width:${x.percent}%"></i></div>`).join('');
      const evs = d.upcoming.map(e => `<li><b>${esc(e.date.split('-').reverse().join('-'))}</b>${esc(en ? e.en : e.hi)}</li>`).join('');
      const ss = d.sade_sati;
      const dosh = Object.entries(d.doshas).map(([k, v]) => `<span class="chip ${v.present ? '' : 'yes'}" style="${v.present ? 'color:var(--warn);border-color:var(--warn)' : ''}" title="${esc(en ? v.text_en : v.text_hi)}">${esc({mangal: en ? 'Mangal' : 'मंगल', kaal_sarp: en ? 'Kaal Sarp' : 'कालसर्प', pitru: en ? 'Pitru' : 'पितृ'}[k])}: ${v.present ? (en ? 'yes' : 'है') : (en ? 'no' : 'नहीं')}</span>`).join(' ');
      $('dash_view').innerHTML = `
        <div class="hero" style="grid-template-columns:1fr auto;padding:20px">
          <div style="position:relative;z-index:1"><span class="hello">${esc(p.rel || '')}</span><h2 style="font-size:1.6rem;margin:6px 0">${esc(p.name)}</h2>
            <div class="muted">${esc(p.date.split('-').reverse().join('-'))} · ${esc(p.time)} · ${esc(p.place || '')}</div>
            <div class="idchips"><span><i>लग्न</i>${esc(en ? I.lagna : I.lagna_hi)}</span><span><i>चंद्र राशि</i>${esc(en ? I.moon_sign : I.moon_sign_hi)}</span><span><i>नक्षत्र</i>${esc(en ? I.nakshatra : I.nakshatra_hi)} (${I.pada})</span><span><i>सूर्य राशि</i>${esc(en ? I.sun_sign : I.sun_sign_hi)}</span>${I.name_syllable ? `<span><i>नामाक्षर</i>${esc(en && I.name_syllable_en ? I.name_syllable_en : I.name_syllable)}</span>` : ''}</div></div>
          <div style="position:relative;z-index:1;text-align:center">${ringSvg(T.personal ? T.personal.score : T.rashifal.score, 96)}<div class="muted" style="font-size:.8rem"><span>आज का दिन</span></div></div>
        </div>
        <div class="dgrid">
          <div class="card"><b>आज आपके लिए</b><div style="font-size:.92rem">${T.personal ? esc(en ? T.personal.text_en : T.personal.text_hi) : ''}</div>
            <div style="margin-top:8px"><span>राशिफल</span>: <b>${esc(en ? T.rashifal.grade_en : T.rashifal.grade_hi)}</b> (${T.rashifal.score}/100) — <span class="muted">${esc(en ? T.rashifal.summary_en : T.rashifal.summary_hi)}</span></div>
            ${T.alerts.length ? `<div style="margin-top:8px">${T.alerts.map(a => `🔔 ${esc(en ? a.en : a.hi)}`).join('<br>')}</div>` : ''}</div>
          <div class="card"><b>चल रही दशा</b>${dasha}${d.yogini ? `<div class="muted" style="font-size:.85rem"><span>योगिनी दशा</span>: ${esc(en ? d.yogini.name : d.yogini.name_hi)} (${esc((d.yogini.end || '').split('-').reverse().join('-'))} <span>तक</span>)</div>` : ''}</div>
          <div class="card"><b>शनि व दोष</b><div><span>साढ़ेसाती</span>: <b>${ss.active ? (en ? 'running (' + ss.phase + ')' : 'चल रही (' + ({rising: 'पहला', peak: 'मध्य', setting: 'अंतिम'}[ss.phase] || '') + ' चरण)') : (en ? 'not running' : 'नहीं चल रही')}</b>${ss.ashtama ? ` · <span>अष्टम शनि</span>` : ''}</div>
            <div style="margin-top:8px">${dosh}</div>${d.yogas.length ? `<div class="muted" style="font-size:.85rem;margin-top:8px"><span>योग</span>: ${d.yogas.map(y => esc(en ? y.name : y.name_hi)).join(', ')}</div>` : ''}</div>
          <div class="card"><b>जन्मदिन</b><div style="font-size:1.6rem;font-weight:700;color:var(--accent)">${d.birthday.days === 0 ? (en ? 'Today! 🎂' : 'आज! 🎂') : d.birthday.days + ' <span style="font-size:1rem">' + (en ? 'days' : 'दिन') + '</span>'}</div><div class="muted">${esc(d.birthday.date.split('-').reverse().join('-'))} · ${d.birthday.age} <span>वर्ष</span></div><div class="actions"><button type="button" class="ghost" id="dash_varsha">वर्षफल देखिए</button></div></div>
        </div>
        <div class="card"><b>आगामी छह महीने में बदलाव</b>${evs ? `<ul class="tl">${evs}</ul>` : '<span class="muted">कोई बड़ा बदलाव नहीं।</span>'}</div>
        <div class="card"><b>🔮 <span>आगे क्या होगा</span></b><div class="bhav" id="dbhav"></div></div>
        <div class="actions"><button type="button" id="dash_open">पूरी कुंडली खोलिए</button><button type="button" class="ghost" id="dash_card">कुंडली कार्ड साझा करें</button><button type="button" class="ghost" id="dash_wa">इनके लिए WhatsApp अपडेट</button><button type="button" class="ghost" id="dash_del">प्रोफ़ाइल हटाएँ</button></div>
        ${profiles().length > 1 ? `<div class="card fmatch"><b>💍 <span>परिवार में गुण मिलान</span></b><div class="pc-row" style="margin-top:6px"><span>${esc(p.name || '')} <span>के साथ</span></span><select id="fm_other" style="width:auto">${profiles().filter(x => x.id !== p.id).map(x => `<option value="${esc(x.id)}">${esc(x.name || x.date)}${x.rel ? ' (' + esc(x.rel) + ')' : ''}</option>`).join('')}</select>
          <label class="ck"><input type="radio" name="fm_role" value="boy" checked> <span>ये वर हैं</span></label><label class="ck"><input type="radio" name="fm_role" value="girl"> <span>ये वधू हैं</span></label><button type="button" id="fm_go">मिलान देखिए</button></div><div id="fm_out"></div></div>` : ''}`;
      const loadInto = () => { $('name').value = p.name; $('date').value = p.date; $('time').value = p.time; $('lat').value = p.lat; $('lon').value = p.lon; $('tz').value = p.tz; $('citysearch').value = p.place || ''; };
      $('dash_open').onclick = () => { loadInto(); window.showTab('t-kundali'); $('f').requestSubmit(); };
      $('dash_varsha').onclick = () => { loadInto(); window.showTab('t-kundali'); $('f').requestSubmit(); setTimeout(() => window.showSub && window.showSub('s-varsha'), 1500); };
      $('dash_wa').onclick = () => { loadInto(); window.showTab('t-kundali'); $('f').requestSubmit(); setTimeout(() => $('wacard')?.scrollIntoView({behavior: 'smooth'}), 1200); };
      $('dash_card').onclick = async () => { try { const rr = await apiFetch('/v1/chart/card.png', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...body, lang: en ? 'en' : 'hi', chart_style: window.chartStyle})}); const blob = await rr.blob(); const file = new File([blob], 'kundali.png', {type: 'image/png'}); if (navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({files: [file]}); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kundali.png'; a.click(); } } catch (e) {} };
      if ($('dbhav')) window.loadBhavishya && window.loadBhavishya($('dbhav'), {name: p.name, date: p.date, time: p.time, tz: p.tz, lat: p.lat, lon: p.lon});
      if (profiles().length > 1 && window.familyBhav) { $('dash_view').insertAdjacentHTML('beforeend', `<div class="card"><b>👪 <span>परिवार — अगले 12 महीने</span></b> <button type="button" class="ghost sm" id="fam_go">${en ? 'Compare everyone' : 'सबका एक साथ देखें'}</button><div id="fam_out"></div></div>`); $('fam_go').onclick = () => window.familyBhav(profiles(), $('fam_out')); }
      if ($('fm_go')) $('fm_go').onclick = async () => {
        const q = profiles().find(x => x.id === $('fm_other').value); if (!q) return;
        const P = x => ({name: x.name || null, date: x.date, time: x.time, tz: x.tz, lat: +x.lat, lon: +x.lon});
        const me = document.querySelector('[name=fm_role]:checked').value === 'boy';
        const pair = me ? {boy: P(p), girl: P(q)} : {boy: P(q), girl: P(p)};
        $('fm_out').innerHTML = '<div class="muted">…</div>';
        try {
          const r = await apiFetch('/v1/match', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(pair)}); const m = await r.json(); if (!r.ok) throw new Error(m.detail);
          const mg = m.manglik || {}, has = x => x && (x.from_lagna || x.from_moon);
          $('fm_out').innerHTML = `<div class="fmrow">${ringSvg(Math.round(m.total / m.max * 100), 76)}<div><b style="font-size:1.3rem">${m.total} / ${m.max}</b> ${m.total_with_parihara != null && m.total_with_parihara !== m.total ? `<span class="muted">(<span>परिहार के बाद</span> ${m.total_with_parihara})</span>` : ''}<br><span>${esc(en ? (m.band_en || '') : (m.band_hi || ''))}</span>
            <div class="muted small"><span>मंगल दोष</span>: <span>वर</span> ${has(mg.boy) ? '⚠️' : '✓'} · <span>वधू</span> ${has(mg.girl) ? '⚠️' : '✓'}</div></div></div>
            <div class="kbars">${m.kootas.map(k => `<div><span>${esc(en ? k.name : (k.name_hi || k.name))}</span><i><b style="width:${k.score / k.max * 100}%;background:${k.score >= k.max / 2 ? '#2e9d5b' : '#e0533d'}"></b></i><span>${k.score}/${k.max}</span></div>`).join('')}</div>
            <button type="button" class="ghost" id="fm_full">पूरा मिलान खोलिए</button>`;
          $('fm_full').onclick = () => { const fill = (k, x) => { $(k + '_name').value = x.name || ''; $(k + '_date').value = x.date; $(k + '_time').value = x.time; $(k + '_lat').value = x.lat; $(k + '_lon').value = x.lon; $(k + '_tz').value = x.tz; };
            fill('b', pair.boy); fill('g', pair.girl); window.showTab('t-match'); $('mf').requestSubmit(); };
        } catch (e) { $('fm_out').innerHTML = '⚠️ ' + esc(e.message); }
      };
      $('dash_del').onclick = () => { if (!confirm('यह प्रोफ़ाइल हटाएँ?')) return; window._unsyncProfile(p); LS.set('kundali_profiles', profiles().filter(x => x.id !== p.id)); LS.set('kundali_profile_active', profiles()[0]?.id || null); dashKey = ''; renderPeople(); loadDash(); if (!profiles().length) $('dash_view').innerHTML = '<div class="card muted"><span>कोई प्रोफ़ाइल नहीं।</span></div>'; };
    } catch (e) { $('dash_view').innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
  }
  window.loadDash = loadDash;
  renderPeople();
  // load the home / dashboard when their tab opens
  const _show = window.showTab;
  window.showTab = id => { _show(id); if (id === 't-home') window.loadHome(); if (id === 't-dash') loadDash(); };
  [...document.querySelectorAll('#tabs button')].forEach(b => b.addEventListener('click', () => { if (b.dataset.tab === 't-home') window.loadHome(); if (b.dataset.tab === 't-dash') loadDash(); }));
  if (document.querySelector('.tab.on')?.id === 't-home') window.loadHome();
  setTimeout(() => { if (document.querySelector('.tab.on')?.id === 't-home') window.loadHome(); if (document.querySelector('.tab.on')?.id === 't-dash') loadDash(); }, 50);
})();

// ---- AI summaries (chart / match / varshaphal) — plain-language digest of the app's own computed facts
window.aiSummary = async function (kind, body, target) {
  const el = typeof target === 'string' ? $(target) : target; el.innerHTML = '<div class="muted" style="margin-top:8px"><span>AI सार बन रहा है…</span></div>';
  try {
    const r = await apiFetch('/v1/ai/summary', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({kind, body, lang: window.getLang ? window.getLang() : 'hi', client_id: (() => { try { return localStorage.getItem('kundali_client') || 'anon'; } catch (e) { return 'anon'; } })()})});
    const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
    if (!d.summary) { el.innerHTML = `<div class="banner" style="margin-top:8px"><span>${d.mode === 'quota' ? 'आज की AI सीमा पूरी हो गई।' : 'AI सेट नहीं है — सर्वर पर provider key जोड़ने के बाद यह बटन काम करेगा।'}</span></div>`; return; }
    el.innerHTML = `<div class="banner" style="margin-top:8px;white-space:pre-wrap"><b>${esc(d.title)}</b>\n${esc(d.summary)}<div class="muted" style="font-size:.75rem;margin-top:4px">🤖 ${esc(d.provider)} · ${esc(d.disclaimer || '')}</div></div>`;
  } catch (e) { el.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};
$('vaisum').onclick = () => { if (window._lastVarshaBody) window.aiSummary('varshaphal', window._lastVarshaBody, 'vaisumout'); };
$('cardbtn').onclick = async () => {
  if (!window.lastBody) return;
  try {
    const r = await apiFetch('/v1/chart/card.png', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...window.lastBody, lang: window.getLang ? window.getLang() : 'hi', chart_style: window.chartStyle})});
    if (!r.ok) throw new Error('कार्ड नहीं बना'); const blob = await r.blob(); const file = new File([blob], 'kundali.png', {type: 'image/png'});
    if (navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({files: [file], title: 'कुंडली'}); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kundali.png'; a.click(); }
  } catch (e) { alert(e.message); }
};
$('aisumbtn').onclick = () => { if (!window.lastBody) return; let box = $('aisumout'); if (!box) { box = document.createElement('div'); box.id = 'aisumout'; $('summary').insertAdjacentElement('afterend', box); } window.aiSummary('chart', window.lastBody, box); };

// ---- AI chat (multi-provider on the server; retrieval fallback when no provider)
(function aiChatUI() {
  let history = [];
  const clientId = (() => { try { let c = localStorage.getItem('kundali_client'); if (!c) { c = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('kundali_client', c); } return c; } catch (e) { return 'anon'; } })();
  const bubble = (role, html) => { const d = document.createElement('div'); d.style.cssText = `max-width:85%;padding:8px 12px;border-radius:12px;white-space:pre-wrap;${role === 'user' ? 'align-self:flex-end;background:color-mix(in srgb,var(--accent) 14%,transparent)' : 'align-self:flex-start;background:color-mix(in srgb,var(--line) 30%,transparent)'}`; d.innerHTML = html; $('aichat').appendChild(d); $('aichat').scrollTop = 1e9; return d; };
  apiFetch('/v1/ai/status').then(r => r.json()).then(d => {
    $('aistatus').innerHTML = d.available ? `<span>AI चालू</span>: ${esc(d.providers.map(p => p.name).join(' → '))}` : '<span>AI सेट नहीं — उत्तर ऐप की सामग्री से</span>';
    $('palmaistatus').innerHTML = d.available && d.providers.some(p => p.vision) ? '<span>AI चालू</span>' : '<span>vision AI सेट नहीं</span>';
  }).catch(() => {});
  const go = async () => {
    const q = $('aiq').value.trim(); if (!q) return; $('aierr').textContent = ''; $('aiq').value = '';
    history.push({role: 'user', content: q}); bubble('user', esc(q));
    const wait = bubble('assistant', '<span class="muted">सोच रहा हूँ…</span>'); $('aigo').disabled = true;
    try {
      const lang = window.getLang ? window.getLang() : 'hi';
      const payload = {messages: history.slice(-10), lang, client_id: clientId};
      if (window.lastBody) { payload.birth = window.lastBody; payload.lat = window.lastBody.lat; payload.lon = window.lastBody.lon; payload.tz = window.lastBody.tz; }
      const r = await apiFetch('/v1/ai/chat', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      history.push({role: 'assistant', content: d.answer});
      const src = (d.sources || []).length ? `<details style="margin-top:4px"><summary class="muted" style="font-size:.8rem"><span>स्रोत</span> (${d.sources.length})</summary><ul style="font-size:.8rem">${d.sources.map(s => `<li><code>${esc(s.id)}</code> ${esc(s.text)}</li>`).join('')}</ul></details>` : '';
      const tag = d.mode === 'ai' ? `🤖 ${esc(d.provider)}${d.seconds ? ' · ' + d.seconds + 's' : ''}` : d.mode === 'quota' ? '📚 <span>आज की AI सीमा पूरी — सामग्री से उत्तर</span>' : d.mode === 'refused' ? '🚫' : '📚 <span>सामग्री से</span>';
      wait.innerHTML = esc(d.answer) + src + `<div class="muted" style="font-size:.75rem;margin-top:4px">${tag}${d.notice ? ' · ' + esc(d.notice) : ''}</div>`;
    } catch (err) { wait.remove(); history.pop(); $('aierr').textContent = 'त्रुटि: ' + err.message; }
    finally { $('aigo').disabled = false; }
  };
  $('aigo').onclick = go; $('aiq').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $('aiclear').onclick = () => { history = []; $('aichat').innerHTML = ''; };
})();
// ---- Palm photo → AI recognises features → app interprets
(function palmAI() {
  $('paigo').onclick = async () => {
    const f = $('paifile').files[0]; $('paierr').textContent = ''; $('paiout').innerHTML = '';
    if (!f) { $('paierr').textContent = 'पहले फ़ोटो चुनिए।'; return; }
    $('paigo').disabled = true; $('paiout').innerHTML = '<div class="muted">फ़ोटो भेजी जा रही है… (10–40 सेकंड)</div>';
    try {
      // downscale in the browser so the upload stays small and private details stay minimal
      const img = await createImageBitmap(f); const sc = Math.min(1, 1280 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const b64 = cv.toDataURL('image/jpeg', 0.85);
      const r = await apiFetch('/v1/ai/palm', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({content_b64: b64, hand: $('paihand').value, lang: window.getLang ? window.getLang() : 'hi', client_id: (() => { try { return localStorage.getItem('kundali_client') || 'anon'; } catch (e) { return 'anon'; } })()})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      document.querySelectorAll('[data-pf]').forEach(sel => { sel.value = d.choices[sel.dataset.pf] || ''; });
      const g = d.reading;
      $('paiout').innerHTML = `<div class="muted" style="font-size:.85rem"><span>पहचाने गए लक्षण</span>: ${d.recognised}/${d.of} · 🤖 ${esc(d.provider)}${d.notes.length ? ' · ' + d.notes.map(esc).join('; ') : ''}</div>` +
        Object.entries(g.groups).map(([grp, ts]) => `<h4 style="margin:10px 0 4px">${esc(grp)}</h4>` + ts.map(t => `<p style="margin:4px 0"><b>${esc(t.feature_hi)}: ${esc(t.choice_hi)}</b><br><span class="muted">${esc(t.meaning_hi)}</span></p>`).join('')).join('') +
        `<div class="banner" style="margin-top:8px">${esc(d.note_hi)} ${esc(g.disclaimer_hi)}</div><div class="muted" style="font-size:.85rem;margin-top:4px"><span>नीचे की सूची में विकल्प भर दिए गए हैं — बदलकर "पढ़िए" दबाइए।</span></div>`;
      window._lastPalm = {choices: d.choices};
    } catch (err) { $('paiout').innerHTML = ''; $('paierr').textContent = 'त्रुटि: ' + err.message; }
    finally { $('paigo').disabled = false; }
  };
})();

loadTodayPanchang();
// Calendar design studio
(function calendarStudio() {
  const MON = ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
  const now = new Date(); $('cyear').value = now.getFullYear();
  MON.forEach((m, i) => { for (const id of ['cmonth', 'cheromon']) { const o = document.createElement('option'); o.value = i + 1; o.textContent = m; $(id).appendChild(o); } }); $('cmonth').value = now.getMonth() + 1;
  const TPLS = [['classic', 'क्लासिक ग्रिड', 'ग्रिड + दाईं ओर पर्व-सूची'], ['modern', 'मॉडर्न', 'तस्वीर-पट्टी, बड़ा माह, पिल्स'], ['poster', 'पोस्टर सूची', 'दिन-वार खड़ी सूची'], ['panchang', 'पूर्ण पंचांग', 'तिथि-नक्षत्र-योग-करण समय, राहु काल, मुहूर्त, गोचर'], ['compact', 'दो माह / पृष्ठ', 'सघन; पूरे वर्ष के 6 पृष्ठ'], ['quarter', 'तीन माह / पृष्ठ', 'तिमाही; पूरे वर्ष के 4 पृष्ठ']];
  const PAL = {saffron: ['#b4541a', '#7b1fa2', '#c62828', '#fffaf3', '#2b1d12', 'केसरिया'], indigo: ['#283593', '#00695c', '#c62828', '#ffffff', '#1a1f36', 'नील'], forest: ['#2e7d32', '#8d4e00', '#c62828', '#fbfff7', '#1b2a1b', 'हरा'], maroon: ['#7b1f3a', '#283593', '#b71c1c', '#fffafb', '#2b1a20', 'मैरून'], teal: ['#00796b', '#4527a0', '#d84315', '#f7fffd', '#102a27', 'टील'], royal: ['#1a237e', '#b8860b', '#c62828', '#fbfbff', '#121a3a', 'रॉयल'], sunset: ['#e65100', '#283593', '#ad1457', '#fffdf9', '#3e2723', 'सनसेट'], mono: ['#222222', '#000000', '#555555', '#ffffff', '#111111', 'श्वेत-श्याम']};
  const KEY = 'kundali.calendar.designs.v2';
  const blankAd = (t, h) => ({enabled: !!t, title: t || '', text: '', contact: '', height_mm: h, bg: '', fg: '', image: null, fit: 'contain', style: 'rounded', position: 'right'});
  const def = () => ({template: 'modern', theme: 'saffron', accent: '', fest_color: '', sunday_color: '', paper: '', ink: '', head_color: '#ffffff', background: 'plain', font: 'modern', hero_images: {}, hero_position: 'center', logo: null, logo_in_footer: false,
                      ad_top: blankAd('', 32), ad_bottom: blankAd('विज्ञापन के लिए स्थान', 22), ad_side: {...blankAd('', 24), enabled: false}, notes: [], holidays: [], cover: false, bilingual: false, week_start: 'sunday', web_fonts: true});
  let D = def();
  // ---- templates & palettes
  $('ctpls').innerHTML = TPLS.map(([k, n, d]) => `<div class="tpl" data-tpl="${k}" style="border:2px solid var(--line);border-radius:8px;padding:8px;cursor:pointer"><div style="height:46px;border-radius:4px;background:${k === 'modern' ? 'linear-gradient(120deg,var(--accent),#333)' : k === 'panchang' ? 'repeating-linear-gradient(0deg,var(--line) 0 2px,transparent 2px 7px)' : k === 'poster' ? 'repeating-linear-gradient(0deg,var(--line) 0 3px,transparent 3px 9px)' : k === 'compact' ? 'linear-gradient(0deg,var(--line) 48%,transparent 48% 52%,var(--line) 52%)' : k === 'quarter' ? 'linear-gradient(90deg,var(--line) 31%,transparent 31% 34%,var(--line) 34% 65%,transparent 65% 68%,var(--line) 68%)' : 'repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 14px),repeating-linear-gradient(0deg,var(--line) 0 1px,transparent 1px 11px)'}"></div><b style="font-size:.85rem">${n}</b><div class="muted" style="font-size:.72rem">${d}</div></div>`).join('');
  const markTpl = () => document.querySelectorAll('#ctpls .tpl').forEach(t => t.style.borderColor = t.dataset.tpl === D.template ? 'var(--accent)' : 'var(--line)');
  document.querySelectorAll('#ctpls .tpl').forEach(t => t.onclick = () => { D.template = t.dataset.tpl; markTpl(); preview(); });
  $('cpalettes').innerHTML = Object.entries(PAL).map(([k, p]) => `<div class="pal" data-pal="${k}" title="${p[5]}" style="cursor:pointer;border:2px solid var(--line);border-radius:8px;padding:4px;display:flex;gap:3px;align-items:center"><span style="width:18px;height:18px;border-radius:50%;background:${p[0]}"></span><span style="width:14px;height:14px;border-radius:50%;background:${p[1]}"></span><span style="width:14px;height:14px;border-radius:50%;background:${p[2]}"></span><span style="font-size:.75rem;margin-left:4px">${p[5]}</span></div>`).join('');
  const markPal = () => document.querySelectorAll('#cpalettes .pal').forEach(t => t.style.borderColor = t.dataset.pal === D.theme ? 'var(--accent)' : 'var(--line)');
  const syncColors = () => { const p = PAL[D.theme] || PAL.saffron; const map = {accent: D.accent || p[0], fest_color: D.fest_color || p[1], sunday_color: D.sunday_color || p[2], paper: D.paper || p[3], ink: D.ink || p[4], head_color: D.head_color || '#ffffff'}; document.querySelectorAll('[data-color]').forEach(i => i.value = map[i.dataset.color]); };
  document.querySelectorAll('#cpalettes .pal').forEach(t => t.onclick = () => { D.theme = t.dataset.pal; D.accent = D.fest_color = D.sunday_color = D.paper = D.ink = ''; markPal(); syncColors(); preview(); });
  document.querySelectorAll('[data-color]').forEach(i => i.addEventListener('change', () => { D[i.dataset.color] = i.value; preview(); }));
  $('ccolreset').onclick = () => { D.accent = D.fest_color = D.sunday_color = D.paper = D.ink = ''; D.head_color = '#ffffff'; syncColors(); preview(); };
  // ---- ads
  function adEditor(host, key, vertical) {
    const a = D[key];
    host.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">
      <div style="display:flex;gap:14px;flex-wrap:wrap"><label class="ck"><input type="checkbox" data-ad="${key}" data-f="enabled" ${a.enabled ? 'checked' : ''}> पट्टी दिखाइए</label>
      ${vertical ? `<label class="ck">स्थान <select data-ad="${key}" data-f="position" style="width:auto"><option value="right" ${a.position !== 'left' ? 'selected' : ''}>दाएँ</option><option value="left" ${a.position === 'left' ? 'selected' : ''}>बाएँ</option></select></label>` : ''}
      <label class="ck">किनारे <select data-ad="${key}" data-f="style" style="width:auto"><option value="rounded" ${a.style !== 'square' ? 'selected' : ''}>गोल</option><option value="square" ${a.style === 'square' ? 'selected' : ''}>सीधे</option></select></label></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><div><label>चित्र (बैनर)</label><input type="file" accept="image/*" data-adimg="${key}"></div><button type="button" class="ghost" data-adclear="${key}" style="width:auto">चित्र हटाइए</button>
        <div><label>चित्र भराव</label><select data-ad="${key}" data-f="fit" style="width:auto"><option value="contain" ${a.fit !== 'cover' ? 'selected' : ''}>पूरा दिखे</option><option value="cover" ${a.fit === 'cover' ? 'selected' : ''}>पट्टी भर दे</option></select></div></div>
      <div class="muted" style="font-size:.8rem">चित्र न हो तो पाठ दिखेगा:</div>
      <div><label>शीर्षक</label><input data-ad="${key}" data-f="title" value="${esc(a.title || '')}" placeholder="व्यवसाय / विज्ञापनदाता का नाम"></div>
      <div><label>पंक्ति</label><input data-ad="${key}" data-f="text" value="${esc(a.text || '')}" placeholder="क्या बेचते/करते हैं"></div>
      <div><label>संपर्क</label><input data-ad="${key}" data-f="contact" value="${esc(a.contact || '')}" placeholder="पता · फ़ोन"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><div><label>${vertical ? 'चौड़ाई' : 'ऊँचाई'} (मिमी)</label><input type="number" min="12" max="120" data-ad="${key}" data-f="height_mm" value="${a.height_mm || 30}" style="max-width:100px"></div>
        <div><label>पृष्ठभूमि</label><input type="color" data-ad="${key}" data-f="bg" value="${/^#[0-9a-fA-F]{6}$/.test(a.bg || '') ? a.bg : '#f2e4d4'}" style="width:56px;padding:2px"></div>
        <div><label>अक्षर रंग</label><input type="color" data-ad="${key}" data-f="fg" value="${/^#[0-9a-fA-F]{6}$/.test(a.fg || '') ? a.fg : '#2b1d12'}" style="width:56px;padding:2px"></div></div>
      <div class="muted" style="font-size:.8rem" data-adinfo="${key}">${a.image ? 'चित्र लगा है।' : 'कोई चित्र नहीं।'}</div></div>`;
    host.querySelectorAll('[data-ad]').forEach(el => el.addEventListener('change', () => { const f = el.dataset.f; D[key][f] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? +el.value : el.value); preview(); }));
    host.querySelector(`[data-adimg="${key}"]`).onchange = ev => readImage(ev.target.files[0], 1800, url => { D[key].image = url; host.querySelector(`[data-adinfo="${key}"]`).textContent = 'चित्र लगा है।'; preview(); });
    host.querySelector(`[data-adclear="${key}"]`).onclick = () => { D[key].image = null; host.querySelector(`[data-adinfo="${key}"]`).textContent = 'कोई चित्र नहीं।'; preview(); };
  }
  function readImage(file, maxW, cb) {
    if (!file) return; const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, maxW / img.naturalWidth); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86)); URL.revokeObjectURL(url); };
    img.src = url;
  }
  const buildAds = () => { adEditor($('cadtop'), 'ad_top', false); adEditor($('cadbot'), 'ad_bottom', false); adEditor($('cadside'), 'ad_side', true); };
  $('clogo').onchange = ev => readImage(ev.target.files[0], 600, url => { D.logo = url; preview(); });
  $('clogoclear').onclick = () => { D.logo = null; preview(); };
  const heroInfo = () => { const k = Object.keys(D.hero_images || {}); $('cheroinfo').textContent = k.length ? 'तस्वीरें: ' + k.map(x => x === 'all' ? 'सभी' : MON[+x - 1]).join(', ') : 'कोई तस्वीर नहीं।'; };
  $('chero').onchange = ev => readImage(ev.target.files[0], 1800, url => { D.hero_images[$('cheromon').value] = url; heroInfo(); preview(); });
  $('cheroclear').onclick = () => { delete D.hero_images[$('cheromon').value]; heroInfo(); preview(); };
  // ---- notes
  function renderNotes() { $('cnlist').innerHTML = [...D.notes.map(n => ({d: n.date, t: n.text})), ...D.holidays.map(h => ({d: h.date, t: null}))].sort((a, b) => a.d.localeCompare(b.d)).map(x => `<span class="chip" style="margin:2px">${x.d}${x.t ? ': ' + esc(x.t) : ' (छुट्टी)'} <a href="#" data-del="${x.d}|${x.t === null ? 'h' : 'n'}" style="text-decoration:none">✕</a></span>`).join('') || '<span class="muted">कोई नहीं</span>';
    $('cnlist').querySelectorAll('[data-del]').forEach(a => a.onclick = ev => { ev.preventDefault(); const [d, k] = a.dataset.del.split('|'); if (k === 'h') D.holidays = D.holidays.filter(h => h.date !== d); else D.notes = D.notes.filter(n => n.date !== d); renderNotes(); preview(); }); }
  $('caitext').onclick = async () => {
    $('cerr').textContent = ''; $('caitext').disabled = true; $('caitext').textContent = 'बन रहा है…';
    try {
      const b = await body();
      const fr = await apiFetch(`/v1/festivals?year=${b.year}&lat=${b.lat}&lon=${b.lon}&tz=${encodeURIComponent(b.tz)}`); const fd = await fr.json();
      const fests = {}; (fd.events || []).filter(e => e.kind === 'festival').forEach(e => { const m = +e.date.slice(5, 7); (fests[m] = fests[m] || []).push(e.name_hi); });
      const r = await apiFetch('/v1/ai/calendar_text', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({lang: b.lang === 'en' ? 'en' : 'hi', business: D.business?.name || '', festivals: Object.fromEntries(Object.entries(fests).map(([m, v]) => [m, v.slice(0, 4)])), client_id: (() => { try { return localStorage.getItem('kundali_client') || 'anon'; } catch (e) { return 'anon'; } })()})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      if (d.tagline && !$('cbiztag').value) $('cbiztag').value = d.tagline;
      D.month_lines = Object.fromEntries(Object.entries(d.months || {}).map(([m, v]) => [m, v.line]));
      Object.entries(d.months || {}).forEach(([m, v]) => { if (v.note) { const dt = `${$('cyear').value}-${String(m).padStart(2, '0')}-01`; if (!D.notes.some(n => n.date === dt)) D.notes.push({date: dt, text: v.note}); } });
      renderNotes(); preview();
    } catch (e) { $('cerr').textContent = 'त्रुटि: ' + e.message; }
    finally { $('caitext').disabled = false; $('caitext').textContent = 'AI से माह-संदेश व टैगलाइन'; }
  };
  $('cnadd').onclick = () => { const d = $('cndate').value, t = $('cntext').value.trim(); if (!d) return; if (t) { D.notes = D.notes.filter(n => n.date !== d); D.notes.push({date: d, text: t}); } else if (!D.holidays.some(h => h.date === d)) D.holidays.push({date: d}); $('cntext').value = ''; renderNotes(); preview(); };
  // ---- fields ↔ D
  const F = {cbg: 'background', cfontp: 'font', csize: 'size', cfont: 'font_scale', cheropos: 'hero_position', cplace: 'place', ccovertitle: 'cover_title', ccoversub: 'cover_subtitle'};
  const B = {ccover: 'cover', cmuhurta: 'muhurta_page', crashi: 'rashifal_page', cbiling: 'bilingual', clogofoot: 'logo_in_footer', cwebfonts: 'web_fonts'};
  function fromUI() { Object.entries(F).forEach(([id, k]) => D[k] = id === 'cfont' ? +$(id).value : $(id).value); Object.entries(B).forEach(([id, k]) => D[k] = $(id).checked); D.week_start = $('cmonday').checked ? 'monday' : 'sunday';
    D.business = {name: $('cbizname').value, line: $('cbizline').value, website: $('cbizweb').value, tagline: $('cbiztag').value}; const show = {}; document.querySelectorAll('[data-show]').forEach(c => show[c.dataset.show] = c.checked); D.show = show; }
  function toUI() { Object.entries(F).forEach(([id, k]) => { if (D[k] !== undefined && D[k] !== '') $(id).value = D[k]; }); Object.entries(B).forEach(([id, k]) => $(id).checked = !!D[k]); $('cmonday').checked = D.week_start === 'monday';
    const b = D.business || {}; $('cbizname').value = b.name || ''; $('cbizline').value = b.line || ''; $('cbizweb').value = b.website || ''; $('cbiztag').value = b.tagline || '';
    if (D.show) document.querySelectorAll('[data-show]').forEach(c => { if (D.show[c.dataset.show] !== undefined) c.checked = D.show[c.dataset.show]; });
    markTpl(); markPal(); syncColors(); buildAds(); renderNotes(); heroInfo(); }
  async function body() {
    fromUI();
    let lat = +$('lat').value || 28.61, lon = +$('lon').value || 77.2, tz = ($('tz').value || '').trim() || 'Asia/Kolkata';
    const q = $('ccity').value.trim();
    if (q) { try { const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json(); if (d.results && d.results[0]) { lat = d.results[0].lat; lon = d.results[0].lon; tz = d.results[0].tz || tz; } } catch (e) {} }
    return {year: +$('cyear').value, month: $('cmonth').value, lat, lon, tz, lang: $('clang').value, design: D};
  }
  let busy = false, again = false, timer = null;
  async function fetchHtml(previewOnly) {
    const b = await body(); if (previewOnly && b.month === 'all') { b.month = String(now.getMonth() + 1); b.design = {...b.design, cover: false}; }
    const r = await apiFetch('/v1/panchang/calendar/report', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(b)});
    if (!r.ok) { let m = 'त्रुटि'; try { m = (await r.json()).detail || m; } catch (e) {} throw new Error(m); }
    return await r.text();
  }
  async function preview() { clearTimeout(timer); timer = setTimeout(async () => { if (busy) { again = true; return; } busy = true; $('cerr').textContent = ''; try { $('cframe').srcdoc = await fetchHtml(true); } catch (err) { $('cerr').textContent = 'त्रुटि: ' + err.message; } finally { busy = false; if (again) { again = false; preview(); } } }, 250); }
  $('cpreview').onclick = preview;
  ['cyear', 'cmonth', 'ccity', 'clang', ...Object.keys(F), ...Object.keys(B), 'cmonday', 'cbizname', 'cbizline', 'cbizweb', 'cbiztag'].forEach(id => $(id).addEventListener('change', preview));
  document.querySelectorAll('[data-show]').forEach(c => c.addEventListener('change', preview));
  $('cprint').onclick = async () => { $('cerr').textContent = 'पृष्ठ बन रहे हैं…'; try { const html = await fetchHtml(false); const w = window.open('', '_blank'); if (!w) throw new Error('पॉप-अप रोका गया; ब्राउज़र में अनुमति दीजिए।'); w.document.open(); w.document.write(html); w.document.close(); $('cerr').textContent = ''; setTimeout(() => w.print(), 900); } catch (err) { $('cerr').textContent = 'त्रुटि: ' + err.message; } };
  $('cdownload').onclick = async () => { $('cerr').textContent = 'पृष्ठ बन रहे हैं…'; try { const html = await fetchHtml(false); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], {type: 'text/html'})); a.download = `calendar-${$('cyear').value}-${$('cmonth').value}.html`; a.click(); $('cerr').textContent = ''; } catch (err) { $('cerr').textContent = 'त्रुटि: ' + err.message; } };
  // ---- saved designs (several, by name)
  const loadAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  function renderSaved() { const all = loadAll(); const names = Object.keys(all); $('cdlist').innerHTML = names.length ? names.map(n => `<span class="chip" style="margin:2px"><a href="#" data-load="${esc(n)}" style="text-decoration:none">${esc(n)}</a> <a href="#" data-rm="${esc(n)}" style="text-decoration:none">✕</a></span>`).join('') : '<span class="muted">कोई सहेजा डिज़ाइन नहीं।</span>';
    $('cdlist').querySelectorAll('[data-load]').forEach(a => a.onclick = ev => { ev.preventDefault(); const o = loadAll()[a.dataset.load]; if (!o) return; D = {...def(), ...o.design}; ['cyear', 'cmonth', 'ccity', 'clang'].forEach(id => { if (o.fields && o.fields[id] !== undefined) $(id).value = o.fields[id]; }); $('cdname').value = a.dataset.load; toUI(); preview(); });
    $('cdlist').querySelectorAll('[data-rm]').forEach(a => a.onclick = ev => { ev.preventDefault(); const all = loadAll(); delete all[a.dataset.rm]; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} renderSaved(); }); }
  $('csave').onclick = () => { fromUI(); const name = $('cdname').value.trim() || ('डिज़ाइन ' + new Date().toLocaleDateString('hi-IN')); const all = loadAll(); all[name] = {design: D, fields: {cyear: $('cyear').value, cmonth: $('cmonth').value, ccity: $('ccity').value, clang: $('clang').value}, saved: Date.now()};
    try { localStorage.setItem(KEY, JSON.stringify(all)); $('cdname').value = name; renderSaved(); $('cerr').style.color = 'var(--ok)'; $('cerr').textContent = `"${name}" सहेजा गया (इसी डिवाइस पर)।`; setTimeout(() => { $('cerr').textContent = ''; $('cerr').style.color = '#c62828'; }, 2500); } catch (e) { $('cerr').textContent = 'सहेज नहीं सका — चित्र बहुत बड़े हैं या ब्राउज़र स्टोरेज बंद है।'; } };
  $('creset').onclick = () => { D = def(); toUI(); preview(); };
  toUI(); renderSaved();
  document.querySelector('button[data-tab="t-cal"]').addEventListener('click', () => { if (!$('cframe').srcdoc) preview(); });
})();

// Learn tab: lessons from the knowledge files, glossary, generated quizzes (rendered directly in the chosen language)
(async function learnTabUI() {
  const ENL = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const TT = (hi, en) => ENL() ? (en || hi) : hi;
  let G, K = {};
  try {
    const [g, p, sg, h, n] = await Promise.all(['glossary', 'planets', 'signs', 'houses', 'nakshatras'].map(f => fetch(API + '/data/knowledge/' + f + '.json').then(r => r.json())));
    G = g; K = {planets: p.planets, signs: sg.signs, houses: h.houses, nakshatras: n.nakshatras};
  } catch (e) { $('learncard').style.display = 'none'; return; }
  const PL_HI = {Sun:'सूर्य',Moon:'चंद्र',Mars:'मंगल',Mercury:'बुध',Jupiter:'गुरु',Venus:'शुक्र',Saturn:'शनि',Rahu:'राहु',Ketu:'केतु'};
  const SIGN_HI = Object.fromEntries(K.signs.map(s => [s.name, s.hi]));
  const PN = n => TT(PL_HI[n] || n, n), SN = n => TT(SIGN_HI[n] || n, n);
  let view = 'lessons', openLesson = null, quiz = null;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (arr, n, not) => shuffle(arr.filter(x => x !== not)).slice(0, n);
  // ---- question generators (each returns {q, options:[...], answer})
  const planetNames = Object.keys(K.planets), signNames = K.signs.map(s => s.name);
  const GEN = {
    planets: [
      () => { const p = pick(planetNames, 1)[0], d = K.planets[p]; if (!d.exalted) return null; return {q: TT(`${PL_HI[p]} किस राशि में उच्च का होता है?`, `In which sign is ${p} exalted?`), options: [d.exalted, ...pick(signNames, 3, d.exalted)].map(SN), answer: SN(d.exalted)}; },
      () => { const p = pick(planetNames, 1)[0], d = K.planets[p]; if (!d.rules || !d.rules.length) return null; const a = d.rules[0]; return {q: TT(`${a && SIGN_HI[a]} राशि का स्वामी कौन है?`, `Who rules ${a}?`), options: [p, ...pick(planetNames.filter(x => !K.planets[x].rules?.includes(a)), 3, p)].map(PN), answer: PN(p)}; },
      () => { const p = pick(planetNames, 1)[0], d = K.planets[p]; const sig = TT(d.signifies_hi?.[0], d.signifies_en?.[0]); if (!sig) return null; const others = pick(planetNames, 3, p); return {q: TT(`"${sig}" का कारक ग्रह कौन है?`, `Which planet signifies "${sig}"?`), options: [p, ...others].map(PN), answer: PN(p)}; },
    ],
    signs: [
      () => { const s = pick(K.signs, 1)[0]; return {q: TT(`${s.hi} राशि का तत्व क्या है?`, `What is the element of ${s.name}?`), options: shuffle([...new Set(K.signs.map(x => TT(x.element_hi, x.element_en)))]), answer: TT(s.element_hi, s.element_en)}; },
      () => { const s = pick(K.signs, 1)[0]; return {q: TT(`${s.hi} राशि का स्वभाव?`, `What is the quality of ${s.name}?`), options: shuffle([...new Set(K.signs.map(x => TT(x.modality_hi, x.modality_en)))]), answer: TT(s.modality_hi, s.modality_en)}; },
      () => { const s = pick(K.signs, 1)[0]; return {q: TT(`${s.hi} राशि का स्वामी?`, `Who rules ${s.name}?`), options: [s.lord, ...pick(planetNames.filter(x => x !== s.lord && !['Rahu','Ketu'].includes(x)), 3)].map(PN), answer: PN(s.lord)}; },
    ],
    houses: [
      () => { const keys = Object.keys(K.houses); const h = pick(keys, 1)[0], d = K.houses[h]; const sig = TT(d.signifies_hi?.[0], d.signifies_en?.[0]); return {q: TT(`"${sig}" किस भाव से देखा जाता है?`, `Which house shows "${sig}"?`), options: [h, ...pick(keys, 3, h)].map(x => TT(`${x}वाँ भाव`, `House ${x}`)), answer: TT(`${h}वाँ भाव`, `House ${h}`)}; },
      () => { const keys = Object.keys(K.houses); const h = pick(keys, 1)[0], d = K.houses[h]; return {q: TT(`${h}वें भाव का नाम?`, `The name of house ${h}?`), options: [h, ...pick(keys, 3, h)].map(x => TT(K.houses[x].name_hi, K.houses[x].name_en)), answer: TT(d.name_hi, d.name_en)}; },
    ],
    nakshatras: [
      () => { const n = pick(K.nakshatras, 1)[0]; return {q: TT(`${n.hi} नक्षत्र का स्वामी?`, `Who rules ${n.name}?`), options: [n.lord, ...pick(planetNames, 3, n.lord)].map(PN), answer: PN(n.lord)}; },
      () => { const n = pick(K.nakshatras, 1)[0]; return {q: TT(`${n.hi} नक्षत्र का प्रतीक?`, `The symbol of ${n.name}?`), options: [n, ...pick(K.nakshatras, 3, n)].map(x => TT(x.symbol_hi, x.symbol_en)), answer: TT(n.symbol_hi, n.symbol_en)}; },
      () => { const n = pick(K.nakshatras, 1)[0]; return {q: TT(`${n.hi} नक्षत्र का देवता?`, `The deity of ${n.name}?`), options: [n, ...pick(K.nakshatras, 3, n)].map(x => TT(x.deity_hi, x.deity_en)), answer: TT(n.deity_hi, n.deity_en)}; },
    ],
    glossary: [
      () => { const t = pick(G.terms, 1)[0]; const d = TT(t.definition_hi, t.definition_en); return {q: TT(`किस शब्द की यह परिभाषा है: "${d}"`, `Which term is defined as: "${d}"`), options: [t, ...pick(G.terms.filter(x => x.group === t.group), 3, t)].map(x => TT(x.hi, x.en)), answer: TT(t.hi, t.en)}; },
    ],
  };
  function makeQuiz(topics, n) {
    const gens = topics.flatMap(t => GEN[t] || []); const out = []; let guard = 0;
    while (out.length < n && guard++ < 200) { const q = gens[Math.floor(Math.random() * gens.length)](); if (q && !out.some(x => x.q === q.q)) { q.options = shuffle([...new Set(q.options)]); if (q.options.length >= 2) out.push(q); } }
    return out;
  }
  function lessonContent(l) {
    const c = l.content;
    if (c === 'planets') return `<table><tr><th>${TT('ग्रह','Planet')}</th><th>${TT('कारकत्व','Signifies')}</th><th>${TT('स्वराशि','Rules')}</th><th>${TT('उच्च','Exalted')}</th><th>${TT('नीच','Debilitated')}</th></tr>${Object.entries(K.planets).map(([k, d]) => `<tr><td>${esc(PN(k))}</td><td class="muted">${esc((ENL() ? d.signifies_en : d.signifies_hi || []).slice(0, 3).join(', '))}</td><td>${esc((d.rules || []).map(SN).join(', '))}</td><td>${esc(d.exalted ? SN(d.exalted) : '—')}</td><td>${esc(d.debilitated ? SN(d.debilitated) : '—')}</td></tr>`).join('')}</table>`;
    if (c === 'signs') return `<table><tr><th>${TT('राशि','Sign')}</th><th>${TT('स्वामी','Lord')}</th><th>${TT('तत्व','Element')}</th><th>${TT('स्वभाव','Quality')}</th><th>${TT('प्रवृत्ति','Traits')}</th></tr>${K.signs.map(s => `<tr><td>${esc(TT(s.hi, s.name))}</td><td>${esc(PN(s.lord))}</td><td>${esc(TT(s.element_hi, s.element_en))}</td><td>${esc(TT(s.modality_hi, s.modality_en))}</td><td class="muted">${esc(TT(s.traits_hi, s.traits_en))}</td></tr>`).join('')}</table>`;
    if (c === 'houses') return `<table><tr><th>${TT('भाव','House')}</th><th>${TT('नाम','Name')}</th><th>${TT('विषय','Signifies')}</th></tr>${Object.entries(K.houses).map(([h, d]) => `<tr><td>${h}</td><td>${esc(TT(d.name_hi, d.name_en))}</td><td class="muted">${esc((ENL() ? d.signifies_en : d.signifies_hi || []).join(', '))}</td></tr>`).join('')}</table>`;
    if (c === 'nakshatras') return `<table><tr><th>#</th><th>${TT('नक्षत्र','Nakshatra')}</th><th>${TT('स्वामी','Lord')}</th><th>${TT('देवता','Deity')}</th><th>${TT('प्रतीक','Symbol')}</th><th>${TT('प्रवृत्ति','Traits')}</th></tr>${K.nakshatras.map(n => `<tr><td>${n.index + 1}</td><td>${esc(TT(n.hi, n.name))}</td><td>${esc(PN(n.lord))}</td><td>${esc(TT(n.deity_hi, n.deity_en))}</td><td>${esc(TT(n.symbol_hi, n.symbol_en))}</td><td class="muted">${esc(TT(n.traits_hi, n.traits_en))}</td></tr>`).join('')}</table>`;
    if (c.startsWith('glossary:')) { const keys = c.slice(9).split(','); return G.terms.filter(t => keys.includes(t.key)).map(t => `<p style="margin:6px 0"><b>${esc(TT(t.hi, t.en))}</b><br><span class="muted">${esc(TT(t.definition_hi, t.definition_en))}</span></p>`).join(''); }
    return '';
  }
  const quizTopics = l => l.content.startsWith('glossary:') ? ['glossary'] : [l.content];
  function renderQuiz(qz, host) {
    host.innerHTML = qz.items.map((it, i) => `<div class="qz" data-i="${i}" style="margin:10px 0;padding:8px;border:1px solid var(--line);border-radius:8px"><b>${i + 1}. ${esc(it.q)}</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${it.options.map(o => `<button type="button" class="ghost qzo" data-o="${esc(o)}" style="width:auto">${esc(o)}</button>`).join('')}</div><div class="qzr muted" style="margin-top:4px"></div></div>`).join('') + `<div id="qzscore" class="muted" style="margin-top:8px"></div>`;
    let done = 0, right = 0;
    host.querySelectorAll('.qz').forEach(box => box.querySelectorAll('.qzo').forEach(btn => btn.onclick = () => {
      if (box.dataset.done) return; box.dataset.done = '1'; const it = qz.items[+box.dataset.i]; const ok = btn.dataset.o === it.answer; done++; if (ok) right++;
      box.querySelectorAll('.qzo').forEach(b => { b.disabled = true; if (b.dataset.o === it.answer) b.style.borderColor = 'var(--ok)'; if (b === btn && !ok) b.style.borderColor = '#c62828'; });
      box.querySelector('.qzr').textContent = ok ? TT('सही!', 'Correct!') : TT(`सही उत्तर: ${it.answer}`, `Correct answer: ${it.answer}`);
      if (done === qz.items.length) host.querySelector('#qzscore').innerHTML = `<b>${TT(`${right} / ${done} सही`, `${right} / ${done} correct`)}</b>`;
    }));
  }
  function render() {
    const body = $('lnbody');
    ['ln-lessons', 'ln-glossary', 'ln-quiz'].forEach(id => $(id).className = (id === 'ln-' + view) ? '' : 'ghost');
    if (view === 'lessons') {
      body.innerHTML = G.lessons.map(l => `<details ${openLesson === l.key ? 'open' : ''} data-l="${l.key}"><summary><b>${esc(TT(l.title_hi, l.title_en))}</b></summary><p>${esc(TT(l.intro_hi, l.intro_en))}</p>${lessonContent(l)}<div style="margin-top:8px"><button type="button" class="ghost lqz" data-l="${l.key}" style="width:auto">${TT('इस पाठ का अभ्यास (8 प्रश्न)', 'Practise this lesson (8 questions)')}</button></div><div class="lqzhost"></div></details>`).join('');
      body.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) openLesson = d.dataset.l; }));
      body.querySelectorAll('.lqz').forEach(b => b.onclick = () => { const l = G.lessons.find(x => x.key === b.dataset.l); renderQuiz({items: makeQuiz(quizTopics(l), 8)}, b.parentNode.nextElementSibling); });
    } else if (view === 'glossary') {
      const groups = {jyotish: TT('ज्योतिष', 'Jyotish'), numerology: TT('अंक', 'Numerology'), tarot: TT('टैरो', 'Tarot'), vastu: TT('वास्तु', 'Vastu'), palmistry: TT('हस्तरेखा', 'Palmistry')};
      body.innerHTML = `<input id="lnsearch" placeholder="${TT('शब्द खोजिए…', 'Search a term…')}" style="max-width:320px"><div id="lnterms" style="margin-top:8px"></div>`;
      const list = q => { q = (q || '').toLowerCase(); $('lnterms').innerHTML = Object.entries(groups).map(([g, gl]) => { const ts = G.terms.filter(t => t.group === g && (!q || (t.hi + ' ' + t.en + ' ' + t.definition_hi + ' ' + t.definition_en).toLowerCase().includes(q))); return ts.length ? `<h4 style="margin:12px 0 4px">${esc(gl)}</h4>` + ts.map(t => `<p style="margin:6px 0"><b>${esc(TT(t.hi, t.en))}</b> <span class="muted" style="font-size:.8rem">${esc(TT(t.en, t.hi))}</span><br><span class="muted">${esc(TT(t.definition_hi, t.definition_en))}</span></p>`).join('') : ''; }).join('') || `<div class="muted">${TT('कुछ नहीं मिला।', 'Nothing found.')}</div>`; };
      list(''); $('lnsearch').addEventListener('input', e => list(e.target.value));
    } else {
      body.innerHTML = `<p class="muted">${TT('ग्रह, राशि, भाव, नक्षत्र और शब्दकोश से 12 मिले-जुले प्रश्न। हर बार नए।', '12 mixed questions from planets, signs, houses, nakshatras and the glossary. New every time.')}</p><div style="margin-bottom:8px"><button type="button" id="lnnewquiz" style="width:auto">${TT('नई प्रश्नोत्तरी', 'New quiz')}</button></div><div id="lnquizhost"></div>`;
      const start = () => { quiz = {items: makeQuiz(['planets', 'signs', 'houses', 'nakshatras', 'glossary'], 12)}; renderQuiz(quiz, $('lnquizhost')); };
      $('lnnewquiz').onclick = start; start();
    }
  }
  $('ln-lessons').onclick = () => { view = 'lessons'; render(); };
  $('ln-glossary').onclick = () => { view = 'glossary'; render(); };
  $('ln-quiz').onclick = () => { view = 'quiz'; render(); };
  $('ln-aiquiz').onclick = async () => {
    const topic = $('ln-aitopic').value.trim(); if (!topic) return; $('ln-aiout').innerHTML = '<div class="muted"><span>प्रश्न बन रहे हैं…</span></div>';
    try {
      const r = await apiFetch('/v1/ai/quiz', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({topic, lang: window.getLang ? window.getLang() : 'hi', client_id: (() => { try { return localStorage.getItem('kundali_client') || 'anon'; } catch (e) { return 'anon'; } })()})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      $('ln-aiout').innerHTML = `<div class="card" style="margin-top:8px"><b>${esc(d.topic)}</b> <span class="muted" style="font-size:.8rem">🤖 ${esc(d.provider)}</span>` + d.questions.map((q, i) => `<div style="margin:10px 0"><b>${i + 1}. ${esc(q.q)}</b>${q.options.map((o, j) => `<div><label><input type="radio" name="aq${i}" value="${j}"> ${esc(o)}</label></div>`).join('')}<div class="muted" data-ans="${i}" hidden>${esc(q.why)} <code>${esc(q.source)}</code></div></div>`).join('') + `<button type="button" class="ghost" id="ln-aicheck" style="width:auto">जाँचिए</button><div id="ln-aiscore"></div></div>`;
      $('ln-aicheck').onclick = () => { let ok = 0; d.questions.forEach((q, i) => { const v = document.querySelector(`input[name=aq${i}]:checked`); const el = document.querySelector(`[data-ans="${i}"]`); el.hidden = false; const right = v && +v.value === q.answer; if (right) ok++; el.innerHTML = (right ? '✅ ' : `❌ <span>सही</span>: ${esc(q.options[q.answer])} — `) + el.innerHTML; }); $('ln-aiscore').innerHTML = `<b>${ok}/${d.questions.length}</b>`; };
    } catch (e) { $('ln-aiout').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  };
  const prev = window.rerenderLearn; window.rerenderLearn = () => { if (prev) prev(); render(); };
  render();
})();

// Palm photo tracing (photo stays in the browser; only points are sent)
(async function palmTraceUI() {
  let cat, pcat; try { cat = await (await apiFetch('/v1/palm/trace/catalog')).json(); pcat = await (await apiFetch('/v1/palm/catalog')).json(); } catch (e) { $('palmtracecard').style.display = 'none'; return; }
  $('ptmark').innerHTML = Object.entries(cat.marks).map(([k, m]) => `<option value="${k}">${esc(m.hi)}</option>`).join('');
  $('ptextras').innerHTML = Object.entries(cat.extras).map(([k, x]) => `<div><label>${esc(x.hi)}</label><input type="number" min="0" max="9" data-ptx="${k}" placeholder="गिनती" style="max-width:150px"></div>`).join('');
  $('ptmanual').innerHTML = pcat.features.filter(f => cat.manual_features.includes(f.key)).map(f => `<div><label>${esc(f.hi)}</label><select data-ptc="${esc(f.key)}" style="width:auto"><option value="">—</option>${f.options.map(o => `<option value="${esc(o.key)}">${esc(o.hi)}</option>`).join('')}</select></div>`).join('');
  const cv = $('ptcanvas'), ctx = cv.getContext('2d');
  const st = {img: null, W: 0, H: 0, scale: 1, mode: null, lmIndex: 0, landmarks: {}, lines: {}, marks: [], result: null};
  const LINE_COLOR = {life: '#c62828', head: '#1565c0', heart: '#ad1457', fate: '#2e7d32', sun: '#ef6c00'};
  const LINE_HI = {life: 'जीवन रेखा', head: 'मस्तिष्क रेखा', heart: 'हृदय रेखा', fate: 'भाग्य रेखा', sun: 'सूर्य रेखा'};
  const fit = () => { const maxW = Math.min(700, cv.parentNode.clientWidth - 2); st.scale = Math.min(1, maxW / st.W); cv.width = Math.round(st.W * st.scale); cv.height = Math.round(st.H * st.scale); };
  const toImg = e => { const r = cv.getBoundingClientRect(); const sx = cv.width / r.width; return [(e.clientX - r.left) * sx / st.scale, (e.clientY - r.top) * sx / st.scale]; };
  const mode = (m, text) => { st.mode = m; $('ptmode').textContent = text || ''; };
  function draw() {
    if (!st.img) return; const k = st.scale; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(st.img, 0, 0, cv.width, cv.height);
    ctx.font = 'bold 12px sans-serif'; ctx.textBaseline = 'middle';
    for (const [key, p] of Object.entries(st.landmarks)) { ctx.fillStyle = '#ffd600'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, 6, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#000'; ctx.textAlign = 'left'; ctx.fillText(cat.landmarks.find(l => l.key === key).hi, p[0] * k + 9, p[1] * k); }
    for (const [key, pts] of Object.entries(st.lines)) { if (!pts.length) continue; ctx.strokeStyle = LINE_COLOR[key]; ctx.lineWidth = 3; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)); ctx.stroke(); ctx.fillStyle = LINE_COLOR[key]; pts.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x * k, y * k, 3.5, 0, 7); ctx.fill(); }); const e0 = pts[0]; ctx.fillText(LINE_HI[key], e0[0] * k + 8, e0[1] * k - 10); }
    st.marks.forEach(m => { ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x * k, m.y * k, 9, 0, 7); ctx.stroke(); ctx.fillStyle = '#000'; ctx.fillText(cat.marks[m.type].hi, m.x * k + 12, m.y * k); });
  }
  const nextLandmark = () => { if (st.lmIndex >= cat.landmarks.length) { mode('trace', `निशान पूरे। अब रेखा चुनकर "रेखा ट्रेस कीजिए" दबाइए।`); return; } mode('lm', `निशान ${st.lmIndex + 1}/6: ${cat.landmarks[st.lmIndex].hi} पर क्लिक कीजिए।`); };
  $('ptfile').onchange = () => { const f = $('ptfile').files[0]; if (!f) return; const url = URL.createObjectURL(f); const img = new Image(); img.onload = () => { st.img = img; st.W = img.naturalWidth; st.H = img.naturalHeight; st.landmarks = {}; st.lines = {}; st.marks = []; st.lmIndex = 0; st.result = null; fit(); cv.style.display = 'block'; draw(); nextLandmark(); URL.revokeObjectURL(url); }; img.src = url; };
  $('ptlm').onclick = () => { st.lmIndex = 0; st.landmarks = {}; draw(); nextLandmark(); };
  $('pttrace').onclick = () => { const L = $('ptline').value; st.lines[L] = []; mode('trace', `${LINE_HI[L]}: शुरू से अंत तक 3–8 बिंदु क्लिक कीजिए (शुरू: ${L === 'heart' ? 'कनिष्ठा के नीचे' : L === 'life' ? 'तर्जनी-अंगूठे के बीच' : L === 'head' ? 'तर्जनी-अंगूठे के बीच' : 'कलाई की ओर'})।`); draw(); };
  $('ptmarkplace').onclick = () => mode('mark', `चिह्न "${cat.marks[$('ptmark').value].hi}": रेखा पर उस जगह क्लिक कीजिए।`);
  $('ptundo').onclick = () => { if (st.mode === 'lm' && st.lmIndex > 0) { st.lmIndex--; delete st.landmarks[cat.landmarks[st.lmIndex].key]; nextLandmark(); } else if (st.mode === 'trace') { const L = $('ptline').value; if (st.lines[L]) st.lines[L].pop(); } else if (st.mode === 'mark') st.marks.pop(); st.result = null; draw(); };
  $('ptclear').onclick = () => { st.landmarks = {}; st.lines = {}; st.marks = []; st.lmIndex = 0; st.result = null; $('ptout').innerHTML = ''; draw(); if (st.img) nextLandmark(); };
  cv.addEventListener('click', e => {
    if (!st.img || !st.mode) return; const [x, y] = toImg(e);
    if (st.mode === 'lm') { st.landmarks[cat.landmarks[st.lmIndex].key] = [x, y]; st.lmIndex++; nextLandmark(); }
    else if (st.mode === 'trace') { const L = $('ptline').value; (st.lines[L] = st.lines[L] || []).push([x, y]); }
    else if (st.mode === 'mark') {
      // attach the mark to the nearest traced line
      let best = null, bd = 1e18; for (const [key, pts] of Object.entries(st.lines)) for (const p of pts) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = key; } }
      if (!best) { $('pterr').textContent = 'पहले कोई रेखा ट्रेस कीजिए, फिर उस पर चिह्न रखिए।'; return; }
      st.marks.push({line: best, type: $('ptmark').value, x, y});
    }
    st.result = null; draw();
  });
  window.addEventListener('resize', () => { if (st.img) { fit(); draw(); } });
  $('ptgo').onclick = async () => {
    $('pterr').textContent = '';
    if (Object.keys(st.landmarks).length < 6) { $('pterr').textContent = 'पहले छहों निशान लगाइए।'; return; }
    const extras = {}; document.querySelectorAll('[data-ptx]').forEach(i => { if (i.value !== '') extras[i.dataset.ptx] = +i.value; });
    const choices = {}; document.querySelectorAll('[data-ptc]').forEach(sel => { if (sel.value) choices[sel.dataset.ptc] = sel.value; });
    const lines = {}; for (const [k, v] of Object.entries(st.lines)) lines[k] = v.map(p => [Math.round(p[0]), Math.round(p[1])]);
    const body = {landmarks: Object.fromEntries(Object.entries(st.landmarks).map(([k, p]) => [k, [Math.round(p[0]), Math.round(p[1])]])), lines, marks: st.marks.map(m => ({line: m.line, type: m.type, x: Math.round(m.x), y: Math.round(m.y)})), extras, choices};
    try {
      const r = await apiFetch('/v1/palm/trace', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      const d = await r.json(); if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'त्रुटि'); st.result = d; window._lastPalmTrace = body;
      const groups = Object.entries(d.reading.groups || {}).map(([g, ts]) => `<h4 style="margin:12px 0 4px">${esc(g)}</h4>` + ts.map(t => `<p style="margin:4px 0"><b>${esc(t.feature_hi)}: ${esc(t.choice_hi)}</b>${d.implied_choices[t.feature] ? ' <span class="chip">ट्रेसिंग से</span>' : ''}<br><span class="muted">${esc(t.meaning_hi)}</span></p>`).join('')).join('');
      const marks = d.marks.length ? `<h4 style="margin:12px 0 4px">रेखाओं पर चिह्न</h4>` + d.marks.map(m => `<p style="margin:4px 0"><b>${esc(m.line_hi)} — ${esc(m.type_hi)}</b><br><span class="muted">${esc(m.text_hi)}</span></p>`).join('') : '';
      const extrasHtml = d.extras.length ? `<h4 style="margin:12px 0 4px">अन्य रेखाएँ</h4>` + d.extras.map(x => `<p style="margin:4px 0"><b>${esc(x.hi)}: ${x.count}</b><br><span class="muted">${esc(x.text_hi)}</span></p>`).join('') : '';
      const meas = `<details><summary>माप (हथेली के अनुपात में)</summary><table>${Object.entries(d.measurements).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</table></details>`;
      $('ptout').innerHTML = `<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/palm/trace/report', window._lastPalmTrace).catch(e => { document.getElementById('pterr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>
        <p class="muted">ट्रेस की गई रेखाएँ: ${d.lines_traced.map(l => esc(LINE_HI[l])).join(', ') || 'कोई नहीं'}</p>${groups}${marks}${extrasHtml}${d.notes.map(n => `<p class="muted" style="font-size:.85rem">${esc(n.hi)}</p>`).join('')}${meas}
        <div class="banner">${esc(d.trace_note_hi)} ${esc(d.disclaimer_hi)}</div>`;
    } catch (err) { $('pterr').textContent = 'त्रुटि: ' + err.message; }
  };
})();

function renderTajika(t) {
  if (!t) return '';
  const pv = Object.entries(t.panchavargiya).map(([p, b]) => `<tr><td>${esc(KBname(p))}</td><td>${b.kshetra}</td><td>${b.uchcha}</td><td>${b.hadda}</td><td>${b.drekkana}</td><td>${b.navamsa}</td><td><b>${b.total}</b></td><td>${esc(b.grade_hi)}</td></tr>`).join('');
  const pa = t.panchadhikaris.map(r => `<tr${r.planet === t.varshesha ? ' style="font-weight:700"' : ''}><td>${esc(r.role_hi)}</td><td>${esc(r.planet_hi)}</td><td>${r.bala}</td><td>${r.aspects_lagna ? 'हाँ' : 'नहीं'}</td></tr>`).join('');
  const sh = t.sahams.map(x => `<tr><td>${esc(x.name_hi)}</td><td>${esc(x.sign_name_hi)} ${x.degree_in_sign}°</td><td class="muted">${esc(x.formula_hi)}${x.plus_30 ? ' +30°' : ''}</td></tr>`).join('');
  const md = t.mudda_dasha.map(m => `<details><summary>${esc(m.lord_hi)} — ${m.start} → ${m.end} (${m.days} दिन)</summary><table>${m.children.map(c => `<tr><td>${esc(c.lord_hi)}</td><td>${c.start}</td><td>${c.end}</td></tr>`).join('')}</table></details>`).join('');
  const asp = t.aspects.length ? t.aspects.map(a => `<tr><td>${esc(a.planets_hi.join(' – '))}</td><td>${esc(a.aspect_hi)}</td><td>${a.orb}°</td><td>${esc(a.phase_hi)}</td></tr>`).join('') : '<tr><td colspan="4" class="muted">कोई दृष्टि दीप्तांश के भीतर नहीं</td></tr>';
  return `<h4 style="margin:12px 0 4px">ताजिक परत (ड्राफ़्ट)</h4>
    <p><b>वर्षेश: ${esc(t.varshesha_hi)}</b> <span class="muted">(${t.day_return ? 'दिन की वर्ष-प्रवेश कुंडली' : 'रात्रि की वर्ष-प्रवेश कुंडली'})</span><br><span class="muted">${esc(t.varshesha_rule_hi)}</span></p>
    <details><summary>पंचवर्गीय बल</summary><table><tr><th>ग्रह</th><th>क्षेत्र</th><th>उच्च</th><th>हद्दा</th><th>द्रेष्काण</th><th>नवांश</th><th>कुल</th><th>स्थिति</th></tr>${pv}</table></details>
    <details><summary>पंचाधिकारी</summary><table><tr><th>पद</th><th>ग्रह</th><th>बल</th><th>लग्न को देखता है</th></tr>${pa}</table></details>
    <details><summary>सहम (12)</summary><table><tr><th>सहम</th><th>स्थिति</th><th>सूत्र</th></tr>${sh}</table></details>
    <details><summary>मुद्दा दशा</summary>${md}</details>
    ${t.yogas ? `<details><summary>ताजिक योग (लग्नेश ${esc(t.yogas.lagna_lord_hi)} बनाम भावेश)</summary>${t.yogas.general.map(g => `<p><b>${esc(g.name_hi)}</b>: ${esc(g.text_hi)}</p>`).join('')}<table><tr><th>भाव</th><th>भावेश</th><th>योग</th><th>अर्थ</th></tr>${t.yogas.by_house.map(r => `<tr><td>${r.house}</td><td>${esc(r.house_lord_hi)}</td><td>${r.yogas_hi.length ? esc(r.yogas_hi.join(', ')) + (r.via_hi ? ` <span class="muted">(${esc(r.via_hi)} द्वारा)</span>` : '') : '—'}</td><td class="muted">${esc(r.text_hi)}</td></tr>`).join('')}</table><div class="muted" style="font-size:.8rem">${esc(t.yogas.note_hi)}</div></details>` : ''}
    <details><summary>ताजिक दृष्टियाँ (इत्थशाल / ईसराफ)</summary><table><tr><th>ग्रह</th><th>दृष्टि</th><th>अंतर</th><th>अवस्था</th></tr>${asp}</table></details>
    <div class="muted" style="font-size:.8rem">${esc(t.note_hi)}</div>`;
}

$('vgo2').addEventListener('click', async () => {
  $('verr2').textContent = ''; $('vout2').innerHTML = '';
  try {
    const r = await apiFetch('/v1/varshaphal', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...window.lastBody, year:+$('vyear').value})});
    const v = await r.json(); if (!r.ok) throw new Error(Array.isArray(v.detail) ? 'वर्ष जाँचिए' : (v.detail || 'त्रुटि'));
    window._lastVarshaBody = {...window.lastBody, year: +$('vyear').value};
    const hi = {}; chart.planets.forEach(p => hi[p.name] = p.name_hi);
    $('vout2').innerHTML = `<p><b>${v.year}</b> (आयु ${v.age}): सूर्य-वापसी <b>${esc(v.return_local)}</b> (${esc(v.tz)}) · वर्ष-लग्न <b>${esc(v.lagna.sign_name_hi)}</b> ${esc(v.lagna.dms)}</p>
      <p>मुन्था: <b>${esc(v.muntha.sign_hi)}</b> राशि, वर्ष-कुंडली के भाव <b>${v.muntha.house}</b> में। <span class="muted">${esc(v.muntha.rule_hi)}</span></p>
      <table><tr><th>ग्रह</th><th>राशि</th><th>अंश</th><th>भाव</th></tr>${v.planets.map(p => `<tr><td>${esc(p.name_hi)}${p.retrograde?' (व)':''}</td><td>${esc(p.sign_name_hi)}</td><td>${esc(p.dms)}</td><td>${p.house}</td></tr>`).join('')}</table>
      ${renderTajika(v.tajika)}
      <div class="banner">${esc(v.note_hi)}</div>`;
  } catch (err) { $('verr2').textContent = 'त्रुटि: ' + err.message; }
});

// ---- Login (Supabase) and saved people. Hidden unless config.js is filled.
(async function loginUI() {
  const cfg = window.KUNDALI_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) return;
  try {
    await new Promise((ok, no) => { const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  } catch (e) { return; }
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY);
  $('tab-mine').style.display = '';
  let token = null;
  const call = async (method, path, body) => {
    const r = await apiFetch(path, {method, headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token}, body: body ? JSON.stringify(body) : undefined});
    const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि'); return d;
  };
  async function refresh() {
    $('lperr').textContent = '';
    const {data} = await sb.auth.getSession();
    token = data.session ? data.session.access_token : null; window.authToken = token;
    $('savebtn').style.display = token ? '' : 'none';
    $('signedout').style.display = token ? 'none' : ''; $('signedin').style.display = token ? '' : 'none';
    if (!token) return;
    $('who').textContent = data.session.user.email;
    try {
      const {people} = await call('GET', '/v1/people');
      $('plist').innerHTML = people.length ? people.map(p => `<div style="margin:6px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 25%,transparent);padding-bottom:6px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(p.name)}</b><span class="muted">${esc(p.birth.date)} ${esc(p.birth.time)} ${esc(p.place || '')}</span>
          <button type="button" style="width:auto" data-open="${esc(p.id)}">खोलें</button><button type="button" style="width:auto" data-note="${esc(p.id)}">नोट</button><button type="button" style="width:auto" data-del="${esc(p.id)}">हटाएँ</button></div>
        ${p.note ? `<div class="muted" style="font-size:.85rem;white-space:pre-wrap">${esc(p.note)}</div>` : ''}
        <div id="note_${esc(p.id)}" style="display:none;margin-top:4px"><textarea data-notefor="${esc(p.id)}" maxlength="2000" rows="3" style="width:100%;font:inherit;padding:6px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink)">${esc(p.note || '')}</textarea>
          <button type="button" style="width:auto;margin-top:4px" data-savenote="${esc(p.id)}">नोट सेव करें</button></div></div>`).join('') : '<span class="muted">अभी कोई कुंडली सेव नहीं है।</span>';
      window._people = Object.fromEntries(people.map(p => [p.id, p]));
      if (window.fillMatchSavedLists) window.fillMatchSavedLists();
      if (people.length > 1) $('plist').insertAdjacentHTML('beforeend', `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><span class="muted">मिलान:</span>
        <select id="pm_a" style="width:auto">${people.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><span class="muted">(वर)</span>
        <select id="pm_b" style="width:auto">${people.map((p, i) => `<option value="${esc(p.id)}" ${i === 1 ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><span class="muted">(वधू)</span>
        <button type="button" style="width:auto" onclick="matchSaved(document.getElementById('pm_a').value, document.getElementById('pm_b').value)">मिलान देखिए</button></div>`);
      try { const me = await call('GET', '/v1/me'); for (const k of ['brand_name', 'phone', 'website', 'address', 'line']) $('pf_' + k).value = me.profile[k] || ''; } catch (e) {}
    } catch (e) { $('lperr').textContent = 'त्रुटि: ' + e.message; }
  }
  sb.auth.onAuthStateChange(refresh);
  $('lgo').onclick = async () => {
    const email = $('lemail').value.trim(); if (!email) return;
    const {error} = await sb.auth.signInWithOtp({email, options:{emailRedirectTo: location.origin + location.pathname}});
    $('lmsg').textContent = error ? 'त्रुटि: ' + error.message : 'लिंक भेज दिया गया है। ईमेल खोलकर उस पर क्लिक कीजिए।';
  };
  $('lout').onclick = () => sb.auth.signOut();
  $('lsave').onclick = async () => {
    try {
      await call('POST', '/v1/people', {name: $('name').value.trim() || 'बिना नाम', date: $('date').value, time: $('time').value, tz: $('tz').value, lat: +$('lat').value, lon: +$('lon').value, place: $('citysearch').value});
      refresh();
    } catch (e) { $('lperr').textContent = 'त्रुटि: ' + e.message; }
  };
  $('pfsave').onclick = async () => {
    try {
      const body = {}; for (const k of ['brand_name', 'phone', 'website', 'address', 'line']) body[k] = $('pf_' + k).value.trim();
      await call('PUT', '/v1/me', body); $('pfmsg').textContent = 'सेव हो गया।';
    } catch (e) { $('pfmsg').textContent = 'त्रुटि: ' + e.message; }
  };
  $('plist').onclick = async e => {
    const open = e.target.dataset.open, del = e.target.dataset.del, note = e.target.dataset.note, savenote = e.target.dataset.savenote;
    try {
      if (note) { const box = $('note_' + note); box.style.display = box.style.display === 'none' ? '' : 'none'; return; }
      if (savenote) { const ta = document.querySelector(`textarea[data-notefor="${savenote}"]`); await call('PUT', '/v1/people/' + savenote, {note: ta.value}); refresh(); return; }
      if (open) { const p = window._people[open]; $('name').value = p.name; $('date').value = p.birth.date; $('time').value = p.birth.time; $('tz').value = p.birth.tz; $('lat').value = p.birth.lat; $('lon').value = p.birth.lon; $('f').requestSubmit(); }
      if (del) { await call('DELETE', '/v1/people/' + del); refresh(); }
    } catch (err) { $('lperr').textContent = 'त्रुटि: ' + err.message; }
  };
  refresh();
})();

async function openReport(path, body) {
  const r = await apiFetch(path, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({...body, lang: window.getLang ? window.getLang() : 'hi', chart_style: window.chartStyle})});
  const html = await r.text(); if (!r.ok) throw new Error('रिपोर्ट नहीं बनी');
  const w = window.open('', '_blank'); w.document.open(); w.document.write(html); w.document.close();
}
// ---- Muhurta finder
(function muhurtaUI() {
  $('mu_start').value = new Date().toISOString().slice(0, 10);
  // rashifal
  $('rdate').value = new Date().toISOString().slice(0, 10);
  $('rgo').onclick = async () => {
    $('rerr').textContent = ''; $('rout').innerHTML = '<div class="muted">गणना हो रही है…</div>';
    try {
      const r = await apiFetch(`/v1/rashifal?date=${$('rdate').value}&period=${$('rperiod').value}&tz=${encodeURIComponent(($('tz').value || '').trim() || 'Asia/Kolkata')}`);
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      window._lastRashifal = {date: $('rdate').value, period: $('rperiod').value, tz: ($('tz').value || '').trim() || 'Asia/Kolkata'};
      const G = {'उत्तम': 'yes', 'अच्छा': 'yes', 'मध्यम': '', 'संयम': 'muted'};
      $('rout').innerHTML = `<div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/rashifal/report', window._lastRashifal).catch(e => { document.getElementById('rerr').textContent = 'त्रुटि: ' + e.message; })">PDF (प्रिंट)</button></div>
        <p class="muted" style="font-size:.85rem">${esc(d.span.from)}${d.span.to !== d.span.from ? ' → ' + esc(d.span.to) : ''} · <span>वार-स्वामी</span> <span>${esc(d.day_lord_hi)}</span> · <span>शुभ रंग</span> <span>${esc(d.lucky_colour_hi)}</span> · <span>शुभ अंक</span> ${d.lucky_number}</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">${d.signs.map(s => `<details style="border:1px solid var(--line);border-radius:8px;padding:8px"><summary><b>${esc(s.sign_name_hi)}</b> <span class="chip ${G[s.grade_hi] || ''}"><span>${esc(s.grade_hi)}</span> ${s.score}</span><div class="muted" style="font-size:.8rem">${esc(s.summary_hi)}</div></summary>${s.planets.map(p => `<p style="margin:6px 0;font-size:.85rem"><b>${esc(p.planet_hi)}</b> (${p.house}) ${p.favourable ? (p.vedha_by.length ? `<span class="chip muted">वेध: ${esc(p.vedha_by_hi.join(', '))}</span>` : '<span class="chip yes">अनुकूल</span>') : ''}<br><span class="muted">${esc(p.text_hi)}</span></p>`).join('')}</details>`).join('')}</div>
        <div class="muted" style="font-size:.8rem;margin-top:8px">${esc(d.note_hi)}</div>`;
    } catch (err) { $('rout').innerHTML = ''; $('rerr').textContent = 'त्रुटि: ' + err.message; }
  };
  // festival calendar
  $('fyear').value = new Date().getFullYear();
  const MON_HI = ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
  $('fgo').onclick = async () => {
    $('ferr').textContent = ''; $('fout').innerHTML = '<div class="muted">गणना हो रही है…</div>';
    try {
      let lat = +$('lat').value || 28.61, lon = +$('lon').value || 77.2, tz = $('tz').value.trim() || 'Asia/Kolkata';
      const q = $('mu_city').value.trim();
      if (q) { const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json(); if (d.results && d.results[0]) { lat = d.results[0].lat; lon = d.results[0].lon; tz = d.results[0].tz || tz; } }
      const r = await apiFetch(`/v1/festivals?year=${+$('fyear').value}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`);
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const kind = $('fkind').value;
      const ev = d.events.filter(e => kind === 'all' ? true : kind === 'purnima' ? (e.kind === 'purnima' || e.kind === 'amavasya') : kind === 'other' ? (e.kind === 'christian' || e.kind === 'islamic') : kind === 'vrat' ? ['pradosh', 'chaturthi', 'shivaratri'].includes(e.kind) : e.kind === kind);
      const today = new Date().toISOString().slice(0, 10);
      const byMonth = {}; ev.forEach(e => (byMonth[+e.date.slice(5, 7) - 1] = byMonth[+e.date.slice(5, 7) - 1] || []).push(e));
      $('fout').innerHTML = (d.adhika_masa.length ? `<div class="banner">अधिक मास: ${d.adhika_masa.map(a => `${esc(a.masa_hi)} (${a.start} → ${a.end || '…'})`).join(', ')} — इस मास में त्योहार नहीं गिने गए।</div>` : '') +
        Object.keys(byMonth).sort((a, b) => a - b).map(m => `<h4 style="margin:12px 0 4px">${MON_HI[m]}</h4><table>${byMonth[m].map(e => `<tr${e.date === today ? ' style="font-weight:700"' : ''}${e.date < today ? ' class="muted"' : ''}><td style="white-space:nowrap">${e.date.slice(8)} <span>${MON_HI[m].slice(0, 3)}</span></td><td><b>${esc(e.name_hi)}</b>${e.note_hi ? `<br><span class="muted" style="font-size:.8rem">${esc(e.note_hi)}</span>` : ''}</td><td class="muted">${e.tithi_hi ? `<span>${esc(e.masa_hi)}</span> <span>${esc(e.tithi_hi)}</span>` : ''}</td></tr>`).join('')}</table>`).join('') +
        `<div class="muted" style="font-size:.8rem;margin-top:8px">${esc(d.note_hi)}</div>`;
      if (kind === 'grahan' || kind === 'all') apiFetch(`/v1/panchang/eclipse?year=${+$('fyear').value}&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`).then(r => r.json()).then(e => {
        const en = (window.getLang ? window.getLang() : 'hi') === 'en';
        $('fout').insertAdjacentHTML('afterbegin', `<div class="card" style="margin:0 0 10px"><b><span>इस स्थान पर ग्रहण</span> (${+$('fyear').value})</b>${(e.eclipses || []).map(x => `<p style="margin:6px 0"><b>${esc(x.date)}</b> ${esc(x.kind_hi)}${x.type_hi ? ' · ' + esc(x.type_hi) : ''}: <span>${esc(en ? x.text_en : x.text_hi)}</span>${x.sutak ? `<br><span class="muted">${esc(en ? x.sutak.text_en : x.sutak.text_hi)}</span>` : ''}</p>`).join('')}<div class="muted" style="font-size:.8rem"><span>${esc(en ? e.note_en : e.note_hi)}</span></div></div>`);
      }).catch(() => {});
    } catch (err) { $('fout').innerHTML = ''; $('ferr').textContent = 'त्रुटि: ' + err.message; }
  };
  $('muf').addEventListener('submit', async e => {
    e.preventDefault(); $('muerr').textContent = ''; $('muout').innerHTML = '<div class="muted">खोज रहा हूँ…</div>';
    try {
      let lat = +$('lat').value, lon = +$('lon').value, tz = $('tz').value.trim();
      const q = $('mu_city').value.trim();
      if (q) { const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json(); if (d.results && d.results[0]) { lat = d.results[0].lat; lon = d.results[0].lon; tz = d.results[0].tz || tz; } }
      const body = {activity: $('mu_act').value, lat, lon, tz, start: $('mu_start').value, days: +$('mu_days').value};
      if (window.lastBody) body.chart = window.lastBody;
      const r = await apiFetch('/v1/muhurta', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const row = x => `<tr><td><b>${esc(x.date)}</b><br><span class="muted">${esc(x.vara_hi)}</span><br><button type="button" class="ghost mulagna" data-date="${x.date}" style="width:auto;padding:2px 8px;font-size:.8rem">लग्न-शुद्धि</button></td><td><b class="${x.score >= 60 ? 'yes' : ''}">${x.score}</b></td><td>${esc(x.tithi_hi)}<br>${esc(x.nakshatra_hi)} · ${esc(x.yoga_hi)}</td><td class="muted">${x.reasons_hi.map(esc).join('; ')}</td><td>${x.good_windows.map(w => `${esc(w.name)} ${esc(w.start)}–${esc(w.end)}`).join('<br>')}${x.abhijit ? `<br>अभिजित ${esc(x.abhijit.start)}–${esc(x.abhijit.end)}` : ''}<br><span class="muted">राहु काल ${esc(x.rahu_kaal.start)}–${esc(x.rahu_kaal.end)}</span>${(() => { const w = x.good_windows[0] || x.abhijit; return w ? '<br>' + window.calLinks({title: `${d.activity_hi} मुहूर्त${w.name ? ' — ' + w.name : ''}`, date: x.date, start: w.start, end: w.end, tz: body.tz, details: `${x.tithi_hi}, ${x.nakshatra_hi} · स्कोर ${x.score}`}) : ''; })()}</td></tr>`;
      window._lastMuhurta = body;
      $('muout').innerHTML = `<p><b>${esc(d.activity_hi)}</b>: ${esc(d.from)} से ${d.days} दिन${body.chart ? ' (ताराबल-चंद्रबल सहित)' : ''}</p>
        <div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/muhurta/report', window._lastMuhurta).catch(e => { document.getElementById('muerr').textContent = 'त्रुटि: ' + e.message; })">मुहूर्त PDF (प्रिंट)</button></div>
        <p><b>सबसे अच्छे दिन</b></p><table><tr><th>तारीख़</th><th>स्कोर</th><th>पंचांग</th><th>कारण</th><th>शुभ समय</th></tr>${d.best.map(row).join('')}</table>
        <details><summary>सभी दिन</summary><table><tr><th>तारीख़</th><th>स्कोर</th><th>पंचांग</th><th>कारण</th><th>शुभ समय</th></tr>${d.all.map(row).join('')}</table></details>
        <div class="muted" style="font-size:.8rem">${esc(d.note_hi)}</div><div id="mulagnaout"></div>`;
      $('muout').querySelectorAll('.mulagna').forEach(b => b.onclick = () => showLagna(b.dataset.date, body));
    } catch (err) { $('muout').innerHTML = ''; $('muerr').textContent = 'त्रुटि: ' + err.message; }
  });
  const RASHI_HI = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
  RASHI_HI.forEach((r, i) => { for (const id of ['mu_groom', 'mu_bride']) { const o = document.createElement('option'); o.value = i; o.textContent = r; $(id).appendChild(o); } });
  const NAK_HI = ['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाति','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वाभाद्रपद','उत्तराभाद्रपद','रेवती'];
  NAK_HI.forEach((r, i) => { for (const id of ['mu_groom_nak', 'mu_bride_nak']) { const o = document.createElement('option'); o.value = i; o.textContent = r; $(id).appendChild(o); } });
  async function showLagna(date, base) {
    const host = $('mulagnaout'); host.innerHTML = '<div class="muted">लग्न-सारणी बन रही है…</div>';
    try {
      const b = {date, lat: base.lat, lon: base.lon, tz: base.tz, activity: base.activity === 'marriage' ? 'marriage' : 'general', groom_moon_sign: $('mu_groom').value || null, bride_moon_sign: $('mu_bride').value || null, groom_nakshatra: $('mu_groom_nak').value || null, bride_nakshatra: $('mu_bride_nak').value || null};
      const r = await apiFetch('/v1/muhurta/lagna', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(b)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const V = {shubh: 'yes', madhyam: '', varjit: 'muted'};
      host.innerHTML = `<h4 style="margin:12px 0 4px">${esc(date)} — लग्न-सारणी और लग्न-शुद्धि</h4>
        ${Object.keys(d.chandrabala || {}).length || Object.keys(d.tarabala || {}).length ? `<p>${Object.entries(d.chandrabala || {}).map(([w, c]) => `<span class="chip ${c.ok ? 'yes' : 'muted'}">${w === 'groom' ? 'वर' : 'वधू'}: चंद्रबल ${c.count}वाँ (${esc(c.day_moon_sign_hi)}) ${c.ok ? '✓' : '✗'}</span>`).join(' ')} ${Object.entries(d.tarabala || {}).map(([w, c]) => `<span class="chip ${c.ok ? 'yes' : 'muted'}">${w === 'groom' ? 'वर' : 'वधू'}: ताराबल <span>${esc(c.tara_hi)}</span> (${c.count}वाँ, ${esc(c.day_nakshatra_hi)}) ${c.ok ? '✓' : '✗'}</span>`).join(' ')}</p>` : ''}
        <p class="muted" style="font-size:.85rem">अभिजित ${d.abhijit ? `${esc(d.abhijit.start)}–${esc(d.abhijit.end)}` : '—'} · राहु काल ${d.rahu_kaal ? `${esc(d.rahu_kaal.start)}–${esc(d.rahu_kaal.end)}` : '—'} · शुभ चौघड़िया: ${d.good_choghadiya.map(c => `${esc(c.name)} ${esc(c.start)}–${esc(c.end)}`).join(', ')}</p>
        <table><tr><th>समय</th><th>लग्न</th><th>स्कोर</th><th>निर्णय</th><th>दोष</th><th>बल</th></tr>${d.lagnas.map(l => `<tr${l.night ? ' class="muted"' : ''}><td>${esc(l.start)}–${esc(l.end)}${l.night ? ' <span class="muted">(रात्रि)</span>' : ''}${l.verdict === 'shubh' ? '<br>' + window.calLinks({title: `मुहूर्त — ${l.sign_name_hi} लग्न`, date, start: l.start, end: l.end, tz: base.tz, details: `${l.sign_name_hi} लग्न, स्कोर ${l.score}`}) : ''}</td><td><b>${esc(l.sign_name_hi)}</b></td><td><b>${l.score}</b></td><td><span class="chip ${V[l.verdict]}">${esc(l.verdict_hi)}</span></td><td class="muted" style="font-size:.85rem">${l.doshas.map(x => esc(x.hi)).join('; ') || '—'}</td><td class="muted" style="font-size:.85rem">${l.strengths.map(x => esc(x.hi)).join('; ') || '—'}</td></tr>`).join('')}</table>
        <div class="muted" style="font-size:.8rem">${esc(d.note_hi)}</div>`;
      host.scrollIntoView({behavior: 'smooth', block: 'start'});
    } catch (err) { host.innerHTML = `<div style="color:#c62828">त्रुटि: ${esc(err.message)}</div>`; }
  }
})();

// ---- Today tab: choghadiya (day/night) and hora tables with the running slot highlighted + countdown ----
(function timeTables() {
  let last = null, mode = 'day';
  const en = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const left = n => { const h = Math.floor(n / 60), m = n % 60; return en() ? (h ? `${h}h ${m}m` : `${m} min`) : (h ? `${h} घं ${m} मि` : `${m} मि`); };
  const nat = x => x.nature === 'inauspicious' ? 'bad' : x.nature;
  const cls = x => `${nat(x)}${x.now ? ' now' : ''}${x.past ? ' past' : ''}`;
  function render() {
    if (!last || !last.tables) return;
    const T = last.tables, E = en();
    const rows = (mode === 'day' ? T.choghadiya_day : T.choghadiya_night).map(x => `<div class="crow ${cls(x)}"><span class="t">${esc(x.start)}–${esc(x.end)}</span><b>${esc(E ? x.name : x.name_hi)}</b><span class="n">${nat(x) === 'good' ? (E ? 'auspicious' : 'शुभ') : nat(x) === 'bad' ? (E ? 'avoid' : 'अशुभ') : (E ? 'neutral' : 'सामान्य')}</span>${x.now && last.choghadiya ? `<span class="cd">⏳ ${left(last.choghadiya.mins_left)}</span>` : ''}</div>`).join('');
    $('tdchogt').innerHTML = rows; $('tdchogt').classList.remove('muted');
    const hrs = T.hora.filter(x => !x.past || x.now).slice(0, 12);
    $('tdhorat').innerHTML = hrs.map(x => `<div class="crow ${cls(x)}"><span class="t">${esc(x.start)}–${esc(x.end)}</span><b>${esc(E ? x.lord : x.lord_hi)}</b><span class="n">${x.night ? (E ? 'night' : 'रात्रि') : ''}</span>${x.now && last.hora ? `<span class="cd">⏳ ${left(last.hora.mins_left)}</span>` : ''}</div>`).join('');
    $('tdhorat').classList.remove('muted');
  }
  window.loadTimeTables = async (lat, lon, tz) => {
    try { last = await (await apiFetch(`/v1/now?tables=1&lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}`)).json(); last._q = [lat, lon, tz];
      mode = last.tables && last.tables.choghadiya_night.some(x => x.now) ? 'night' : 'day';
      document.querySelectorAll('#tdchog [data-cn]').forEach(b => b.classList.toggle('on', b.dataset.cn === mode)); render(); } catch (e) {}
  };
  document.querySelectorAll('#tdchog [data-cn]').forEach(b => b.onclick = () => { mode = b.dataset.cn; document.querySelectorAll('#tdchog [data-cn]').forEach(x => x.classList.toggle('on', x === b)); render(); });
  document.querySelectorAll('#tdjump [data-j]').forEach(a => a.onclick = e => { e.preventDefault(); const t = $(a.dataset.j); if (t) window.scrollTo({top: t.getBoundingClientRect().top + window.scrollY - 110, behavior: 'smooth'}); });
  setInterval(() => { if (last && document.querySelector('.tab.on')?.id === 't-today' && !document.hidden) window.loadTimeTables(...last._q); }, 60000);
})();

// ---- उपाय व रत्न: remedies for a chosen problem (from the current chart / active profile / Moon sign) and rashi ratna ----
(function upayRatna() {
  if (!$('up_probs')) return;
  const E = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const SIGNS_HI = ['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'];
  const post = (u, b) => apiFetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)});
  SIGNS_HI.forEach((n, i) => { $('up_moon').insertAdjacentHTML('beforeend', `<option value="${i}">${n}</option>`); $('rt_signs').insertAdjacentHTML('beforeend', `<button type="button" class="chip" data-ms="${i}">${n}</button>`); });
  function birth() {          // the chart on screen first, then the active family profile
    const b = window.lastBody;
    if (b && b.date && b.lat != null) return {src: 'chart', name: b.name || '', date: b.date, time: b.time, tz: b.tz, lat: b.lat, lon: b.lon};
    const list = LS.get('kundali_profiles', []), act = LS.get('kundali_profile_active', null), p = list.find(x => x.id === act) || list[0];
    return p ? {src: 'profile', name: p.name || '', date: p.date, time: p.time, tz: p.tz, lat: +p.lat, lon: +p.lon} : null;
  }
  function basis() {
    const b = birth();
    $('up_moonrow').hidden = !!b;
    $('up_basis').innerHTML = b ? `✅ <span>उपाय इस कुंडली से:</span> <b>${esc(b.name || b.date)}</b> (${esc(b.date)} ${esc(b.time)})` : '<span>कुंडली या प्रोफ़ाइल न होने पर सामान्य उपाय दिखेंगे — सटीक उपाय के लिए पहले कुंडली बनाइए।</span>';
    return b;
  }
  let probs = [];
  apiFetch('/v1/upay/problems').then(r => r.json()).then(d => { probs = d.problems; $('up_probs').innerHTML = probs.map(p => `<button type="button" class="chip" data-p="${p.key}">${esc(p.hi)}</button>`).join(''); });
  const shopBtn = pl => `<button type="button" class="ghost sm" data-shop-planet="${pl}">🛍️ <span>शॉप में देखें</span></button>`;
  async function showPlan(key) {
    document.querySelectorAll('#up_probs .chip').forEach(c => c.classList.toggle('on', c.dataset.p === key));
    const b = basis(); $('up_out').innerHTML = '<div class="card muted">…</div>';
    try {
      const r = await post('/v1/upay', b ? {problem: key, ...b} : {problem: key, moon_sign: $('up_moon').value});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      const en = E();
      const cards = d.planets.map(p => `<div class="card upc"><div class="uph"><b>${esc(en ? p.planet : p.planet_hi)}</b><span class="muted">${esc(en ? p.why_en : p.why_hi)}</span></div>
        <div class="kvg"><span>${en ? 'Mantra' : 'मंत्र'}</span><b class="mantra">${esc(p.mantra)} <button type="button" class="ghost sm" data-copy="${esc(p.mantra)}">📋</button></b>
        <span>${en ? 'Japa' : 'जप'}</span><b>${p.count.toLocaleString('en-IN')} ${en ? '(over 40 days, or 108 daily)' : '(40 दिनों में, या रोज़ 108)'}</b>
        <span>${en ? 'Day' : 'दिन'}</span><b>${esc(en ? p.day_en : p.day_hi)}</b>
        <span>${en ? 'Charity' : 'दान'}</span><b>${esc(en ? p.daan_en : p.daan_hi)}</b>
        <span>${en ? 'Worship' : 'पूजा'}</span><b>${esc(en ? p.deity_en : p.deity_hi)}</b>
        <span>${en ? 'Colour' : 'रंग'}</span><b>${esc(en ? p.colour_en : p.colour_hi)}</b>
        <span>${en ? 'Do' : 'आचरण'}</span><b>${esc(en ? p.act_en : p.act_hi)}</b>
        <span>${en ? 'Rudraksha' : 'रुद्राक्ष'}</span><b>${esc(p.rudraksha_hi)}</b>
        <span>${en ? 'Gemstone' : 'रत्न'}</span><b>${p.gem ? `${esc(en ? p.gem.en : p.gem.hi)} <span class="muted">(${en ? 'or' : 'या'} ${esc(en ? p.gem.upa_en : p.gem.upa_hi)}; ${esc(p.gem.metal_hi)}, ${esc(p.gem.finger_hi)})</span>` : `<span class="muted">${en ? 'Not advised for this planet in your chart — use mantra / rudraksha.' : 'आपकी कुंडली में इस ग्रह का रत्न उचित नहीं — मंत्र/रुद्राक्ष करें।'}</span>`}</b></div>
        <div style="margin-top:8px">${shopBtn(p.planet)}</div></div>`).join('');
      $('up_out').innerHTML = `<div class="card"><b>${esc(en ? d.problem_en : d.problem_hi)}: ${en ? 'remedy plan' : 'उपाय योजना'}</b> <span class="pill">${d.basis === 'chart' ? (en ? 'from your chart' : 'आपकी कुंडली से') : (en ? 'general' : 'सामान्य')}</span>
        <ul class="plist">${(en ? d.practices_en : d.practices_hi).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>${cards}<p class="muted" style="font-size:.8rem">${esc(en ? d.note_en : d.note_hi)}</p>`;
    } catch (e) { $('up_out').innerHTML = `<div class="card">⚠️ ${esc(e.message)}</div>`; }
  }
  $('up_probs').addEventListener('click', e => { const c = e.target.closest('[data-p]'); if (c) showPlan(c.dataset.p); });
  window.openMuhurta = (act, y, m) => {
    window.showTab('t-muhurta');
    const now = new Date(), first = new Date(y, m - 1, 1), start = first < now ? now : first, last = new Date(y, m, 0);
    const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if ($('mu_act')) $('mu_act').value = act; if ($('mu_start')) $('mu_start').value = iso(start); if ($('mu_days')) $('mu_days').value = Math.max(1, Math.round((last - start) / 864e5) + 1);
    setTimeout(() => { $('muf') && $('muf').requestSubmit(); window.scrollTo({top: 0}); }, 60);
  };
  window.openUpay = key => { window.showTab('t-upay'); setTimeout(() => { showPlan(key); window.scrollTo({top: 0}); }, 60); };
  $('up_moon').onchange = () => { const on = document.querySelector('#up_probs .chip.on'); if (on) showPlan(on.dataset.p); };
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]'); if (c) { navigator.clipboard?.writeText(c.dataset.copy); c.textContent = '✓'; setTimeout(() => { c.textContent = '📋'; }, 1200); }
    const s = e.target.closest('[data-shop-planet]'); if (s) { window.shopFilter && window.shopFilter({planet: s.dataset.shopPlanet}); window.showTab('t-shop'); }
  });
  async function showRatna(body) {
    $('rt_out').innerHTML = '<div class="muted">…</div>';
    try {
      const r = await post('/v1/ratna', body); const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      const en = E(); let h = '';
      const st = s => `<div class="gem"><b>${esc(en ? s.gem_en : s.gem_hi)}</b><span>${esc(en ? s.role_en : s.role_hi)} · ${esc(en ? s.planet : s.planet_hi)}</span><span class="muted">${en ? 'Substitute' : 'उपरत्न'}: ${esc(en ? s.upa_en : s.upa_hi)} · ${esc(s.metal_hi)} · ${esc(s.finger_hi)} · ${esc(en ? s.day_en : s.day_hi)}</span>${shopBtn(s.planet)}</div>`;
      if (d.by_lagna) h += `<h4>${en ? 'By your lagna' : 'आपके लग्न से'} (${esc(en ? d.by_lagna.sign_en : d.by_lagna.sign_hi)})</h4><div class="gems">${d.by_lagna.stones.map(st).join('')}</div>` +
        (d.by_lagna.avoid.length ? `<p class="warnline">⚠️ ${en ? 'Avoid' : 'न पहनें'}: ${d.by_lagna.avoid.map(a => esc(en ? `${a.gem_en} (${a.planet})` : `${a.gem_hi} (${a.planet_hi})`)).join(', ')}</p>` : '');
      if (d.by_moon) h += `<h4>${en ? 'By Moon sign' : 'चंद्र राशि से'} (${esc(en ? d.by_moon.sign_en : d.by_moon.sign_hi)})</h4><div class="gems">${st(d.by_moon.stone)}</div>`;
      h += `<h4>${en ? 'How to wear' : 'कैसे पहनें'}</h4><ul class="plist">${(en ? d.how_en : d.how_hi).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
      h += `<details><summary>${en ? 'All 12 signs' : 'सभी 12 राशियों के रत्न'}</summary><table>${d.table.map(t => `<tr><td>${esc(en ? t.sign_en : t.sign_hi)}</td><td>${esc(t.lord_hi)}</td><td><b>${esc(en ? t.gem_en : t.gem_hi)}</b></td><td class="muted">${esc(t.lagna_stones.join(', '))}</td></tr>`).join('')}</table></details>`;
      h += `<p class="muted" style="font-size:.8rem">${esc(en ? d.note_en : d.note_hi)}</p>`;
      $('rt_out').innerHTML = h;
    } catch (e) { $('rt_out').innerHTML = `⚠️ ${esc(e.message)}`; }
  }
  $('rt_signs').addEventListener('click', e => { const c = e.target.closest('[data-ms]'); if (!c) return; document.querySelectorAll('#rt_signs .chip').forEach(x => x.classList.toggle('on', x === c)); showRatna({moon_sign: +c.dataset.ms}); });
  $('rt_mine').onclick = () => { const b = birth(); if (!b) { $('rt_out').innerHTML = `<p>${E() ? 'Make your chart or add a profile first.' : 'पहले कुंडली बनाइए या डैशबोर्ड में प्रोफ़ाइल जोड़िए।'}</p>`; return; } showRatna(b); };
  const _st = window.showTab; window.showTab = id => { _st(id); if (id === 't-upay') basis(); };
})();

// ---- रत्न शॉप: catalogue, cart (localStorage), checkout with UPI / COD, order tracking ----
(function gemShop() {
  if (!$('sh_grid')) return;
  const E = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const LSg = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const LSs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const PL_HI = {Sun: 'सूर्य', Moon: 'चंद्र', Mars: 'मंगल', Mercury: 'बुध', Jupiter: 'गुरु', Venus: 'शुक्र', Saturn: 'शनि', Rahu: 'राहु', Ketu: 'केतु'};
  const rs = n => '₹' + Math.round(n).toLocaleString('en-IN');
  let data = null, filt = {}, cart = LSg('kundali_cart', []);
  const count = () => { const n = cart.length; $('cartcount').hidden = !n; $('cartcount').textContent = n; };
  async function load() {
    try { data = await (await apiFetch('/v1/shop/products')).json(); } catch (e) { $('sh_grid').innerHTML = '<div class="muted">⚠️</div>'; return; }
    $('sh_cats').innerHTML = `<button type="button" class="chip ${!filt.category ? 'on' : ''}" data-cat="">${E() ? 'All' : 'सभी'}</button>` + data.categories.filter(c => data.products.some(p => p.category === c.key)).map(c => `<button type="button" class="chip ${filt.category === c.key ? 'on' : ''}" data-cat="${c.key}">${esc(E() ? c.en : c.hi)}</button>`).join('');
    const S = data.settings;
    $('sh_note').textContent = [S.upi ? 'UPI' : '', S.cod ? (E() ? 'Cash on delivery' : 'कैश ऑन डिलीवरी') : '', S.free_above ? (E() ? `free shipping above ${rs(S.free_above)}` : `${rs(S.free_above)} से ऊपर डिलीवरी मुफ़्त`) : ''].filter(Boolean).join(' · ');
    render(); renderCart();
  }
  function render() {
    if (!data) return;
    const en = E();
    $('sh_planet').innerHTML = filt.planet ? `${en ? 'Showing items for' : 'इस ग्रह के लिए'}: <b>${en ? filt.planet : PL_HI[filt.planet]}</b> · <a href="#" id="sh_clear">${en ? 'show all' : 'सब दिखाइए'}</a>` : '';
    const list = data.products.filter(p => (!filt.category || p.category === filt.category) && (!filt.planet || p.planet === filt.planet));
    if (!data.products.length) { $('sh_grid').innerHTML = `<div class="card">${en ? 'The shop is opening soon.' : 'शॉप जल्द खुल रही है।'} ${data.settings.whatsapp ? `<a href="https://wa.me/${data.settings.whatsapp}" target="_blank" rel="noopener">${en ? 'Ask on WhatsApp' : 'WhatsApp पर पूछें'}</a>` : ''}</div>`; return; }
    if (!list.length) { $('sh_grid').innerHTML = `<div class="card muted">${en ? 'Nothing in this filter yet.' : 'इस श्रेणी में अभी कुछ नहीं।'}</div>`; return; }
    $('sh_grid').innerHTML = list.map(p => `<div class="card prod">
      <div class="pimg">${p.images[0] ? `<img src="${API}${esc(p.images[0])}" alt="${esc(p.name_hi)}" loading="lazy">` : '<span>💎</span>'}${p.planet ? `<i>${esc(en ? p.planet : PL_HI[p.planet])}</i>` : ''}</div>
      <b>${esc(en && p.name_en ? p.name_en : p.name_hi)}</b>${p.reviews ? `<span class="stars">★ ${p.rating} <span class="muted">(${p.reviews})</span></span>` : ''}
      <div class="price">${rs(p.price)} <span class="muted">/ ${esc(en ? p.unit_en : p.unit_hi)}</span>${p.mrp && p.mrp > p.price ? ` <s class="muted">${rs(p.mrp)}</s>` : ''}</div>
      <div class="muted small">${[p.origin, p.certificate ? (en ? 'Certified: ' : 'प्रमाणपत्र: ') + p.certificate : ''].filter(Boolean).map(esc).join(' · ')}</div>
      <a class="small" href="/shop/${esc(p.id)}" target="_blank" rel="noopener">🔗 ${en ? 'Product page' : 'उत्पाद पेज'}</a>
      ${p.desc_hi ? `<details><summary>${en ? 'Details' : 'विवरण'}</summary><p class="small">${esc(en && p.desc_en ? p.desc_en : p.desc_hi)}</p></details>` : ''}
      ${p.in_stock ? `<div class="addrow"><input type="number" min="${p.min_qty}" max="${p.max_qty}" step="${p.step}" value="${p.min_qty}" data-q="${p.id}" aria-label="qty"><span class="muted small">${esc(en ? p.unit_en : p.unit_hi)}</span><button type="button" data-add="${p.id}">${en ? 'Add to cart' : 'कार्ट में डालें'}</button></div>` : `<div class="muted">${en ? 'Out of stock' : 'स्टॉक में नहीं'}</div>`}
    </div>`).join('');
  }
  function totals() {
    const sub = cart.reduce((a, c) => a + c.price * c.qty, 0), S = data ? data.settings : {shipping: 0, free_above: 0};
    const ship = cart.length ? ((S.free_above && sub >= S.free_above) ? 0 : S.shipping) : 0; return {sub, ship, total: sub + ship};
  }
  function renderCart() {
    count();
    const en = E();
    if (!cart.length) { $('sh_cart').innerHTML = en ? 'Your cart is empty.' : 'कार्ट ख़ाली है।'; $('sh_checkout').hidden = true; return; }
    const t = totals();
    $('sh_cart').innerHTML = `<table>${cart.map((c, i) => `<tr><td>${esc(en && c.name_en ? c.name_en : c.name_hi)}</td><td>${c.qty} ${esc(en ? c.unit_en : c.unit_hi)}</td><td>${rs(c.price * c.qty)}</td><td><button type="button" class="ghost sm" data-rm="${i}">✕</button></td></tr>`).join('')}
      <tr><td colspan="2">${en ? 'Shipping' : 'डिलीवरी'}</td><td>${t.ship ? rs(t.ship) : (en ? 'free' : 'मुफ़्त')}</td><td></td></tr><tr><td colspan="2"><b>${en ? 'Total' : 'कुल'}</b></td><td><b>${rs(t.total)}</b></td><td></td></tr></table>`;
    $('sh_cart').classList.remove('muted'); $('sh_checkout').hidden = false;
    const S = data ? data.settings : {};
    $('sh_pay').innerHTML = (S.upi ? `<label class="ck"><input type="radio" name="sh_payment" value="upi" checked> UPI (PhonePe / GPay / Paytm)</label>` : '') + (S.cod ? `<label class="ck"><input type="radio" name="sh_payment" value="cod" ${S.upi ? '' : 'checked'}> ${en ? 'Cash on delivery' : 'कैश ऑन डिलीवरी'}</label>` : '') + (!S.upi && !S.cod ? `<span class="muted">${en ? 'We will confirm payment on WhatsApp.' : 'भुगतान की पुष्टि WhatsApp पर होगी।'}</span>` : '');
  }
  window.shopFilter = f => { filt = {...f}; render(); };
  $('sh_cats').addEventListener('click', e => { const c = e.target.closest('[data-cat]'); if (!c) return; filt.category = c.dataset.cat || undefined; document.querySelectorAll('#sh_cats .chip').forEach(x => x.classList.toggle('on', x === c)); render(); });
  $('sh_planet').addEventListener('click', e => { if (e.target.id === 'sh_clear') { e.preventDefault(); filt.planet = undefined; render(); } });
  $('sh_grid').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const p = data.products.find(x => x.id === b.dataset.add), q = +document.querySelector(`[data-q="${p.id}"]`).value || p.min_qty;
    if (q < p.min_qty || q > p.max_qty) { alert(`${p.min_qty}–${p.max_qty} ${p.unit_hi}`); return; }
    cart.push({id: p.id, name_hi: p.name_hi, name_en: p.name_en, qty: q, price: p.price, unit_hi: p.unit_hi, unit_en: p.unit_en}); LSs('kundali_cart', cart); renderCart();
    b.textContent = '✓'; setTimeout(() => { b.textContent = E() ? 'Add to cart' : 'कार्ट में डालें'; }, 1200);
  });
  $('sh_cart').addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (!r) return; cart.splice(+r.dataset.rm, 1); LSs('kundali_cart', cart); renderCart(); });
  const me = LSg('kundali_shop_me', {}); ['name', 'phone', 'addr', 'city', 'pin'].forEach(k => { if (me[k]) $('sh_' + k).value = me[k]; });
  $('sh_checkout').onsubmit = async e => {
    e.preventDefault(); const en = E();
    const body = {items: cart.map(c => ({id: c.id, qty: c.qty})), name: $('sh_name').value, phone: $('sh_phone').value, address: $('sh_addr').value, city: $('sh_city').value, pincode: $('sh_pin').value,
      note: $('sh_note2').value, payment: (document.querySelector('[name=sh_payment]:checked') || {}).value || 'upi'};
    LSs('kundali_shop_me', {name: body.name, phone: body.phone, addr: body.address, city: body.city, pin: body.pincode});
    try {
      const r = await apiFetch('/v1/shop/order', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      cart = []; LSs('kundali_cart', cart); renderCart(); $('sh_oid').value = d.order_id; $('sh_ophone').value = body.phone;
      const mine = LSg('kundali_my_orders', []); mine.unshift({id: d.order_id, phone: body.phone, total: d.total, at: new Date().toISOString().slice(0, 10)}); LSs('kundali_my_orders', mine.slice(0, 30)); renderMine();
      const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
      $('sh_done').innerHTML = `<div class="okbox">✅ <b>${en ? 'Order placed' : 'ऑर्डर दर्ज हुआ'}: ${esc(d.order_id)}</b> · ${en ? 'Total' : 'कुल'} <b>${rs(d.total)}</b>
        ${d.payment === 'upi' ? `<p>${en ? 'Pay by UPI now:' : 'अभी UPI से भुगतान कीजिए:'} ${mobile ? `<a class="btnlink" href="${esc(d.upi_link)}">${en ? 'Pay' : 'भुगतान करें'} ${rs(d.total)}</a>` : ''} <span class="muted">UPI ID: <b>${esc(d.upi_id)}</b> · ${en ? 'note' : 'नोट में'}: ${esc(d.order_id)}</span></p><p class="muted small">${en ? 'After paying, send the UPI reference on WhatsApp — we confirm and ship.' : 'भुगतान के बाद UPI संदर्भ संख्या WhatsApp पर भेजें — पुष्टि के बाद डिलीवरी होगी।'}</p>` : `<p>${d.payment === 'cod' ? (en ? 'Pay cash on delivery.' : 'डिलीवरी पर नकद भुगतान।') : (en ? 'We will contact you on WhatsApp.' : 'हम WhatsApp पर संपर्क करेंगे।')}</p>`}
        ${d.whatsapp_link ? `<a class="btnlink" style="background:#25d366" href="${esc(d.whatsapp_link)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>`;
    } catch (err) { $('sh_done').innerHTML = `⚠️ ${esc(err.message)}`; }
  };
  $('sh_track').onclick = async () => {
    try { const r = await apiFetch('/v1/shop/status', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({order_id: $('sh_oid').value, phone: $('sh_ophone').value})}); const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      const ST = {new: 'नया', paid: 'भुगतान मिला', packed: 'पैक हुआ', shipped: 'भेजा गया', delivered: 'पहुँच गया', cancelled: 'रद्द'};
      $('sh_trackout').innerHTML = `<b>${esc(d.id)}</b>: ${E() ? esc(d.status) : esc(ST[d.status] || d.status)}${d.track ? ` · ${E() ? 'tracking' : 'ट्रैकिंग'}: ${esc(d.track)}` : ''} · ${rs(d.total)}`;
    } catch (e) { $('sh_trackout').innerHTML = '⚠️ ' + esc(e.message); }
  };
  const ST = {new: 'नया', paid: 'भुगतान मिला', packed: 'पैक हुआ', shipped: 'भेजा गया', delivered: 'पहुँच गया', cancelled: 'रद्द'};
  const STEPS = ['new', 'paid', 'packed', 'shipped', 'delivered'];
  async function renderMine() {
    const mine = LSg('kundali_my_orders', []); $('myorders').hidden = !mine.length; if (!mine.length) return;
    const en = E();
    $('sh_mine').innerHTML = mine.map(o => `<div class="myo" data-o="${esc(o.id)}"><b>${esc(o.id)}</b> <span class="muted small">${esc(o.at)} · ${rs(o.total)}</span><div class="steps" data-st="${esc(o.id)}">…</div></div>`).join('');
    for (const o of mine.slice(0, 10)) {
      try { const r = await apiFetch('/v1/shop/status', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({order_id: o.id, phone: o.phone})}); const d = await r.json(); if (!r.ok) throw new Error(d.detail);
        const box = document.querySelector(`[data-st="${o.id}"]`); if (!box) continue;
        box.innerHTML = d.status === 'cancelled' ? `<span class="kf bad">${en ? 'cancelled' : 'रद्द'}</span>` :
          STEPS.map((s2, i) => `<span class="${i <= STEPS.indexOf(d.status) ? 'done' : ''}">${en ? s2 : ST[s2]}</span>`).join('') + (d.track ? `<em>${en ? 'tracking' : 'ट्रैकिंग'}: ${esc(d.track)}</em>` : '') +
          `<details><summary>${en ? 'Items' : 'सामान'}</summary>${d.items.map(i => `${esc(i.name_hi)} × ${i.qty} ${esc(i.unit_hi)}`).join('<br>')}</details>` +
          (!['new', 'cancelled'].includes(d.status) ? `<button type="button" class="ghost sm" data-inv="${esc(o.id)}" data-ph="${esc(o.phone)}">🧾 ${en ? 'Invoice' : 'रसीद'}</button>` : '') +
          (d.status === 'delivered' ? d.items.map(i => `<div class="rvbox" data-rv="${esc(o.id)}|${esc(o.phone)}|${esc(i.id)}"><span>${en ? 'Review' : 'समीक्षा'}: ${esc(i.name_hi)}</span> <select aria-label="rating"><option value="5">★★★★★</option><option value="4">★★★★</option><option value="3">★★★</option><option value="2">★★</option><option value="1">★</option></select><input placeholder="${en ? 'A few words (optional)' : 'दो शब्द (वैकल्पिक)'}"><button type="button" class="sm" data-rvgo>${en ? 'Submit' : 'भेजिए'}</button></div>`).join('') : '');
      } catch (e) { const box = document.querySelector(`[data-st="${o.id}"]`); if (box) box.textContent = '—'; }
    }
  }
  count();
  const _st = window.showTab; window.showTab = id => { _st(id); if (id === 't-shop') { if (!data) load(); else { render(); renderCart(); } renderMine(); } };
})();

// ---- भविष्यफल: likely events today / this week / this month / next 12 months / next 20 years ----
(function bhavishyaView() {
  const EN = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  const MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAY_HI = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'], DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mon = (y, m) => (EN() ? MON_EN : MON_HI)[m - 1] + ' ' + y;
  const span = g => (g.from[0] === g.to[0] && g.from[1] === g.to[1]) ? mon(...g.from) : `${mon(...g.from)} – ${mon(...g.to)}`;
  const ym = s => mon(+s.slice(0, 4), +s.slice(5, 7)), rng = p => `${ym(p.start)} – ${ym(p.end)}`;
  const fbKey = (e, ym) => `kundali_fb_${e.key}_${e.good ? 1 : 0}_${ym}`;
  const fbBox = (e, ym) => { const en = EN(); let v = null; try { v = localStorage.getItem(fbKey(e, ym)); } catch (x) {}
    return `<div class="bfb" data-fb="${esc(JSON.stringify({key: e.key, good: e.good, level: e.level, yogini: !!e.yogini, ym}))}">${v ? `<span class="muted small">${en ? 'Thanks for the feedback' : 'आपकी राय दर्ज हुई, धन्यवाद'} ${v === '1' ? '👍' : '👎'}</span>` : `<span class="muted small">${en ? 'Did this come true?' : 'क्या यह सही निकला?'}</span> <button type="button" class="ghost sm" data-fbv="1">👍 ${en ? 'Yes' : 'हाँ'}</button><button type="button" class="ghost sm" data-fbv="0">👎 ${en ? 'No' : 'नहीं'}</button>`}</div>`; };
  const ev = (e, ym) => { const en = EN(); return `<div class="bev ${e.good ? 'g' : 'c'}"><span class="i">${e.icon}</span><div><b>${esc(en ? e.title_en : e.title_hi)}</b> <span class="lv ${e.level}">${esc(en ? e.level_en : e.level_hi)}</span>${e.yogini ? ` <span class="lv yg" title="${en ? 'Vimshottari and Yogini dasha agree' : 'विंशोत्तरी और योगिनी दशा दोनों से'}">✔✔ ${en ? 'both dashas' : 'दोनों दशाएँ'}</span>` : ''}<br>${esc(en ? e.text_en : e.text_hi)}
    <details><summary>${en ? 'why' : 'क्यों'}</summary><ul>${(en ? e.why_en : e.why_hi).map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>${typeof ym === 'string' ? fbBox(e, ym) : ''}</div></div>`; };
  // only what CHANGES gets a full card; events that simply continue from the previous span become small chips
  function timeline(spans) {
    const en = EN(); let prev = new Set();
    return spans.map(sp => {
      const sig = e => e.key + (e.good ? '+' : '-');
      const fresh = sp.events.filter(e => !prev.has(sig(e))), cont = sp.events.filter(e => prev.has(sig(e)));
      prev = new Set(sp.events.map(sig));
      return `<div class="bgrp"><div class="bh"><b>${esc(sp.head)}</b><span class="muted small">${esc(sp.sub)}</span></div>
        ${fresh.map(ev).join('')}${cont.length ? `<div class="bcont"><span>${en ? 'continues' : 'जारी'}:</span> ${cont.map(e => `<span class="${e.good ? 'g' : 'c'}">${e.icon} ${esc(en ? e.title_en : e.title_hi)}</span>`).join('')}</div>` : ''}
        ${!sp.events.length ? `<p class="muted">${en ? 'Steady period' : 'सामान्य / स्थिर समय'}</p>` : ''}</div>`;
    }).join('');
  }
  const BAND = {strong: 'g', medium: 'm', effort: 'c'};
  const monChips = (arr, cls) => arr.length ? `<div class="bmon">${arr.map(m => `<span class="${cls}${m.level === 'strong' ? ' s' : ''}">${mon(m.year, m.month)}</span>`).join('')}</div>` : '';
  function areaPane(box, d, a) {
    const en = EN(), A = d.areas[a], P = A.promise;
    const goodTxt = A.good_months[0], careTxt = A.care_months[0];
    const per = A.periods.filter((p, i, arr) => !i || arr[i - 1].start !== p.start || arr[i - 1].good !== p.good);
    return `<div class="barea">
      <div class="bpro ${BAND[P.band]}"><span class="i">${A.icon}</span><div><b>${esc(en ? A.title_en : A.title_hi)}</b> — ${en ? 'birth-chart promise' : 'जन्म-कुंडली में'}: <b>${esc(en ? P.band_en : P.band_hi)}</b>
        ${(en ? P.why_en : P.why_hi).length ? `<ul>${(en ? P.why_en : P.why_hi).map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div></div>
      ${readingBlock(d, a)}
      ${a === 'career' && d.profession ? `<div class="bsub"><b>${en ? 'Suitable fields' : 'अनुकूल कार्य-क्षेत्र'}</b> <span class="muted small">(${en ? '10th lord' : 'दशमेश'} ${esc(en ? d.profession.lord : d.profession.lord_hi)})</span>
        <ul>${d.profession.fields.map(f => `<li><b>${esc(en ? f.planet : f.planet_hi)}:</b> ${esc(en ? f.en : f.hi)}</li>`).join('')}</ul><p class="muted small">${esc(en ? d.profession.note_en : d.profession.note_hi)}</p></div>` : ''}
      <div class="bsub"><b>${en ? 'Right now' : 'अभी'}</b>: ${A.now ? `<span class="${A.now.good ? 'gt' : 'ct'}">${esc(en ? A.now.text_en : A.now.text_hi)}</span>` : `<span class="muted">${en ? 'no special signal this month' : 'इस माह कोई विशेष संकेत नहीं'}</span>`}</div>
      <div class="bsub"><b>${en ? 'Next 12 months — favourable' : 'अगले 12 महीने — अनुकूल समय'}</b>${A.good_months.length && A.muhurta ? `<div class="bmon">${[...new Set(A.good_months.map(m => m.year + '-' + m.month))].map(k => { const [y, m] = k.split('-').map(Number); const lv = A.good_months.find(x => x.year === y && x.month === m).level; return `<button type="button" class="g${lv === 'strong' ? ' s' : ''}" data-bmu="${A.muhurta}|${y}|${m}" title="${en ? 'find a muhurta in this month' : 'इस माह का शुभ मुहूर्त देखें'}">${mon(y, m)} 📅</button>`; }).join('')}</div><p class="muted small">${en ? 'Tap a month to find auspicious dates in it.' : 'किसी महीने पर टैप करें — उसमें शुभ मुहूर्त की तारीखें मिलेंगी।'}</p>` : ''}${A.muhurta && A.good_months.length ? '' : (monChips(A.good_months, 'g') || `<p class="muted small">${en ? 'No strong window this year' : 'इस वर्ष कोई प्रबल समय नहीं'}</p>`)}${goodTxt ? `<p class="small">${esc(en ? goodTxt.text_en : goodTxt.text_hi)}</p>` : ''}
        ${A.care_months.length ? `<b>${en ? 'Take care' : 'सावधानी'}</b>${monChips(A.care_months, 'c')}<p class="small">${esc(en ? careTxt.text_en : careTxt.text_hi)}</p>` : ''}</div>
      <div class="bsub"><b>${en ? 'Next 20 years' : 'आगे 20 वर्ष'}</b>${per.length ? `<ul class="bper">${per.map(p => `<li class="${p.good ? 'g' : 'c'}"><b>${rng(p)}</b> <span class="muted small">(${en ? 'age' : 'आयु'} ${Math.floor(p.age_from)}–${Math.ceil(p.age_to)}, ${esc(en ? p.md + ' › ' + p.ad : p.md_hi + ' › ' + p.ad_hi)})</span> ${p.level === 'strong' ? `<span class="lv strong">${en ? 'strong' : 'प्रबल'}</span>` : ''}<br>${esc(en ? p.text_en : p.text_hi)}</li>`).join('')}</ul>` : `<p class="muted small">${en ? 'No marked period' : 'कोई विशेष अवधि नहीं'}</p>`}</div>
      ${A.upay ? `<button type="button" class="ghost sm" data-bupay="${A.upay}">🪔 ${en ? 'Remedies for this' : 'इसके उपाय देखें'}</button>` : ''}</div>`;
  }
  function healthPane(d) {
    const en = EN(), H = d.health; if (!H) return '';
    return `<div class="bpro ${H.vitality === 'strong' ? 'g' : H.vitality === 'medium' ? 'm' : 'c'}"><span class="i">🩺</span><div><b>${esc(en ? H.vitality_en : H.vitality_hi)}</b><br><span class="small">${esc(en ? H.lagna_lord_en : H.lagna_lord_hi)}</span></div></div>
      <div class="bsub"><b>${en ? 'Body areas to look after' : 'शरीर के इन हिस्सों का ध्यान रखें'}</b><ul>${H.watch.map(w => `<li>${esc(en ? w.area_en : w.area_hi)} <span class="muted small">(${esc(en ? w.from_en : w.from_hi)})</span></li>`).join('')}
        ${H.planets.map(p => `<li><b>${esc(en ? p.planet : p.planet_hi)}</b> (${esc(en ? p.why_en : p.why_hi)}): ${esc(en ? p.area_en : p.area_hi)}<br><span class="muted small">✔ ${esc(en ? p.habit_en : p.habit_hi)}</span></li>`).join('')}</ul></div>
      <div class="bsub"><b>${en ? 'Care periods' : 'सावधानी का समय'}</b>${H.care_months.length ? `<div class="bmon">${H.care_months.map(g => `<span class="c">${esc(span(g))}</span>`).join('')}</div>` : `<p class="muted small">${en ? 'No marked care month in the next 12 months' : 'अगले 12 महीनों में कोई विशेष सावधानी-माह नहीं'}</p>`}
        ${H.care_periods.length ? `<p class="small">${en ? 'Longer periods' : 'लंबी अवधि'}: ${H.care_periods.map(p => `${rng(p)} (${en ? 'age' : 'आयु'} ${Math.floor(p.age_from)}–${Math.ceil(p.age_to)})`).join(' · ')}</p>` : ''}
        ${H.good_periods.length ? `<p class="small gt">${en ? 'Recovery / good-health periods' : 'सुधार / अच्छी सेहत का समय'}: ${H.good_periods.map(rng).join(' · ')}</p>` : ''}</div>
      <div class="bsub"><b>${en ? 'Everyday habits' : 'रोज़ की आदतें'}</b><ul>${(en ? H.habits_en : H.habits_hi).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <button type="button" class="ghost sm" data-bupay="health">🪔 ${en ? 'Remedies for health' : 'स्वास्थ्य के उपाय'}</button>
      <p class="bnote">⚕️ ${esc(en ? H.note_en : H.note_hi)}</p>`;
  }
  const L2 = (en, a, b) => `<ul>${(en ? b : a).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const doAvoid = (en, dh, de, ah, ae) => `<div class="bda"><div class="bdo"><b>✅ ${en ? 'Do' : 'क्या करें'}</b>${L2(en, [].concat(dh), [].concat(de))}</div>${[].concat(ah).length ? `<div class="bav"><b>⛔ ${en ? 'Avoid' : 'किनसे बचें'}</b>${L2(en, [].concat(ah), [].concat(ae))}</div>` : ''}</div>`;
  function readingBlock(d, a) {
    const en = EN(), R = d.guide && d.guide.reading && d.guide.reading[a]; if (!R) return '';
    return `<div class="bread"><h4>📜 ${en ? 'What your chart says' : 'आपकी कुंडली क्या कहती है'}</h4>${(en ? R.paras_en : R.paras_hi).map(x => `<p>${esc(x)}</p>`).join('')}
      <div class="bverd"><b>${en ? 'In short' : 'सीधी बात'}:</b> ${esc(en ? R.verdict_en : R.verdict_hi)}</div>${doAvoid(en, R.do_hi, R.do_en, R.avoid_hi, R.avoid_en)}</div>`;
  }
  const VCL = {good: 'g', ok: 'm', avoid: 'c'};
  function dayGuidePane(d) {
    const en = EN(), G = d.guide && d.guide.today; if (!G) return '';
    const dd2 = iso => { const dt = new Date(iso + 'T12:00:00'); return `${(en ? DAY_EN : DAY_HI)[dt.getDay()]} ${dt.getDate()}`; };
    return `<div class="bday ${G.grade}"><b>${esc(en ? G.text_en : G.text_hi)}</b>
        <span>${G.best_hi.length ? `✅ ${en ? 'Good today' : 'आज अच्छा'}: ${esc((en ? G.best_en : G.best_hi).join(', '))}` : ''}${G.avoid_hi.length ? ` · ⛔ ${en ? 'Avoid' : 'टालें'}: ${esc((en ? G.avoid_en : G.avoid_hi).join(', '))}` : ''}</span>
        <span class="small">${G.rahu_kaal ? `${en ? 'Rahu kaal' : 'राहु काल'} ${G.rahu_kaal.start}–${G.rahu_kaal.end}` : ''}${G.abhijit ? ` · ${en ? 'Abhijit' : 'अभिजित'} ${G.abhijit.start}–${G.abhijit.end}` : ''}</span></div>
      <div class="bsub btrav"><b>✈️ ${en ? 'Going somewhere today?' : 'आज कहीं जाना है?'}</b> <span class="lv ${G.travel.verdict === 'good' ? 'strong' : ''}">${esc(G.activities.find(a => a.key === 'travel')[en ? 'verdict_en' : 'verdict_hi'])}</span>
        <p class="small">${esc(en ? G.travel.text_en : G.travel.text_hi)}</p>${G.travel.starts.length ? `<p class="small"><b>${en ? 'Good times to set out' : 'निकलने का अच्छा समय'}:</b> ${esc(G.travel.starts.join(' · '))}</p>` : ''}</div>
      <h4>${en ? 'Today, task by task' : 'आज कौन-सा काम कैसा'}</h4>
      <div class="bacts">${G.activities.map(a => `<details class="bact ${VCL[a.verdict]}"><summary><span class="i">${a.icon}</span><b>${esc(en ? a.title_en : a.title_hi)}</b><span class="vd">${esc(en ? a.verdict_en : a.verdict_hi)}</span>${a.times.length ? `<span class="tm">🕒 ${esc(a.times.join(', '))}</span>` : ''}</summary><ul>${(en ? a.why_en : a.why_hi).map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>`).join('')}</div>
      <p class="muted small">${en ? 'Times are the hora of the task\'s planet (or a good choghadiya) outside Rahu kaal, for your current place.' : 'समय = उस काम के ग्रह की होरा (या शुभ चौघड़िया), राहु काल छोड़कर, आपके अभी के स्थान के अनुसार।'}</p>
      <div class="bsub"><b>🩺 ${en ? 'Health today' : 'आज सेहत'}</b>${L2(en, G.health_hi, G.health_en)}</div>
      <h4>${en ? 'Best day this week for…' : 'इस सप्ताह किस काम के लिए कौन-सा दिन'}</h4>
      <div class="ftable"><table><tbody>${d.guide.week.map(w => `<tr><th>${w.icon} ${esc(en ? w.title_en : w.title_hi)}</th><td class="gt">${w.best_ok ? '✔ ' + dd2(w.best) : '<span class="muted">—</span>'}</td><td class="ct">${w.worst ? '✖ ' + dd2(w.worst) : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function troublesPane(d) {
    const en = EN(), T = d.guide && d.guide.troubles; if (!T) return '';
    return `<p class="small">${en ? 'Difficult periods in the next 20 years from your dasha and from Saturn/Rahu/Ketu transits — what may happen, why, and how to handle it. Knowing in advance lets you prepare; none of this is fixed fate.' : 'आपकी दशा और शनि-राहु-केतु के गोचर से अगले 20 वर्षों के कठिन समय — क्या हो सकता है, क्यों, और कैसे संभालें। पहले से जानकर तैयारी की जा सकती है; यह अटल भाग्य नहीं है।'}</p>
      <div class="btrb">${T.map(x => `<div class="btr1 ${x.now ? 'now' : ''} ${x.level}"><div class="hd"><b>${rng(x)}</b>${x.now ? ` <span class="kf bad">${en ? 'running now' : 'अभी चल रहा'}</span>` : ''} ${x.level === 'strong' ? `<span class="lv strong">${en ? 'strong' : 'प्रबल'}</span>` : ''}</div>
        <div class="tt">${esc(en ? x.title_en : x.title_hi)}</div>${L2(en, x.what_hi, x.what_en)}
        <details><summary>${en ? 'why' : 'क्यों'}</summary><p class="small">${esc(en ? x.why_en : x.why_hi)}</p></details>
        ${doAvoid(en, x.do_hi, x.do_en, x.avoid_hi, x.avoid_en)}<button type="button" class="ghost sm" data-bupay="${x.upay}">🪔 ${en ? 'Remedies' : 'उपाय'}</button></div>`).join('')}</div>`;
  }
  function goalsPane(d) {
    const en = EN(), G = d.guide && d.guide.goals; if (!G) return '';
    return Object.values(G).map(g => `<div class="bgoal"><h4>${g.icon} ${esc(en ? g.title_en : g.title_hi)}</h4><div class="bverd">${esc(en ? g.verdict_en : g.verdict_hi)}</div>
      <div class="bsub"><b>${en ? 'What your chart points to' : 'आपकी कुंडली किस ओर इशारा करती है'}</b>${L2(en, g.ways_hi, g.ways_en)}</div>
      <div class="bsub"><b>${en ? 'Best months ahead' : 'आगे के अच्छे महीने'}</b>${g.months.length ? `<div class="bmon">${g.months.map(m => `<span class="g${m.strong ? ' s' : ''}">${mon(m.year, m.month)}</span>`).join('')}</div>` : `<p class="muted small">${en ? 'No strong window in the next 12 months — prepare and wait.' : 'अगले 12 महीनों में कोई प्रबल समय नहीं — तैयारी करें, सही समय आने दें।'}</p>`}
        ${g.periods.length ? `<p class="small">${en ? 'Longer good periods' : 'लंबी अनुकूल अवधि'}: ${g.periods.map(p => `${rng(p)} (${esc(en ? p.md + ' › ' + p.ad : p.md_hi + ' › ' + p.ad_hi)})`).join(' · ')}</p>` : ''}</div>
      <div class="bsub"><b>${en ? 'Steps to take' : 'क्या कदम उठाएँ'}</b>${L2(en, g.steps_hi, g.steps_en)}</div>
      <div class="bav"><b>⛔ ${en ? 'What holds you back' : 'किनसे बचें'}</b>${L2(en, g.avoid_hi, g.avoid_en)}</div>
      <button type="button" class="ghost sm" data-bupay="${g.upay}">🪔 ${en ? 'Remedies' : 'उपाय'}</button></div>`).join('');
  }
  function yearAdvice(d) {
    const en = EN(), Y = d.guide && d.guide.year_advice, TT = d.guide && d.guide.titles; if (!Y) return '';
    const t = k => esc(en ? TT[k].en : TT[k].hi);
    return `<h4>${en ? 'Month by month: what to do and avoid' : 'महीने-दर-महीने: क्या करें, किनसे बचें'}</h4><div class="ftable"><table><thead><tr><th>${en ? 'Month' : 'माह'}</th><th>${en ? 'Good for' : 'अनुकूल'}</th><th>${en ? 'Care' : 'सावधानी'}</th><th>✅ ${en ? 'Do' : 'करें'}</th><th>⛔ ${en ? 'Avoid' : 'बचें'}</th></tr></thead><tbody>
      ${Y.map(m => `<tr><th>${mon(m.year, m.month)}</th><td class="gt">${m.focus.map(t).join(', ') || '—'}</td><td class="ct">${m.care.map(t).join(', ') || '—'}</td><td class="wrapcell">${esc((en ? m.do_en : m.do_hi).slice(0, 2).join('; '))}</td><td class="wrapcell">${esc((en ? m.avoid_en : m.avoid_hi).slice(0, 2).join('; '))}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function render(box, d) {
    const en = EN(), T = d.today;
    const dd = x => { const dt = new Date(x.date + 'T12:00:00'); return `${(en ? DAY_EN : DAY_HI)[dt.getDay()]} ${dt.getDate()}`; };
    const tabs = [['b-sum', en ? 'Summary' : 'सारांश'], ['b-day', en ? 'Today & week' : 'आज व सप्ताह'], ['b-month', en ? 'This month' : 'इस माह'], ['b-area', en ? 'By topic' : 'विषय अनुसार'],
      ['b-goal', en ? 'Business & promotion' : 'व्यापार व प्रमोशन'], ['b-trb', en ? 'Difficult times' : 'परेशानियाँ व सावधानी'], ['b-health', en ? 'Health' : 'स्वास्थ्य'], ['b-year', en ? '12 months' : '12 महीने'], ['b-life', en ? '20 years' : '20 वर्ष']];
    const M = d.month, keys = Object.keys(d.areas || {});
    const sum = (d.summary || []);
    box.innerHTML = `<div class="btabs">${tabs.map((t, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-bt="${t[0]}">${t[1]}</button>`).join('')}<button type="button" class="chip" data-bprint>🖨️ ${en ? 'Print' : 'प्रिंट/PDF'}</button></div>
      <div class="bpane on" id="${box.id}-b-sum"><div class="bday ${T.grade}"><b>${en ? 'Today' : 'आज'}: ${esc(en ? T.text_en : T.text_hi)}</b><span>${en ? 'Good for' : 'इसके लिए अच्छा'}: ${esc(en ? T.for_en : T.for_hi)}</span></div>
        ${d.varsha ? `<div class="bpro ${d.varsha.muntha_good ? 'g' : 'm'}"><span class="i">🎂</span><div><b>${en ? 'Your year (varshaphal)' : 'आपका वर्ष (वर्षफल)'}</b> <span class="muted small">${esc(d.varsha.from)} ${en ? 'onwards' : 'से'} · ${en ? 'year lagna' : 'वर्ष-लग्न'} ${esc(en ? d.varsha.lagna_en : d.varsha.lagna_hi)}</span><br><span class="small">${esc(en ? d.varsha.text_en : d.varsha.text_hi)}</span></div></div>` : ''}
        <h4>${en ? 'Highlights of the next 12 months' : 'अगले 12 महीनों की मुख्य बातें'}</h4>
        ${sum.length ? `<ul class="bhl">${sum.map(x => `<li class="${x.good ? 'g' : 'c'}"><span class="i">${x.icon}</span><div><b>${esc(en ? x.title_en : x.title_hi)}</b> · <b>${mon(x.year, x.month)}</b>${x.good ? '' : ` <span class="kf bad">${en ? 'care' : 'सावधानी'}</span>`}<br><span class="small">${esc(en ? x.text_en : x.text_hi)}</span></div></li>`).join('')}</ul>` : `<p class="muted">${en ? 'A steady year without sharp turns.' : 'स्थिर वर्ष — कोई बड़ा मोड़ नहीं।'}</p>`}
        <h4>${en ? 'Life areas in your birth chart' : 'जन्म-कुंडली में जीवन के क्षेत्र'}</h4>
        <div class="bgrid">${keys.map(k => { const A = d.areas[k]; return `<button type="button" class="bcell ${BAND[A.promise.band]}" data-barea="${k}"><span>${A.icon}</span><b>${esc(en ? A.title_en : A.title_hi)}</b><i>${esc(en ? A.promise.band_en : A.promise.band_hi)}</i></button>`; }).join('')}</div>
        <p class="muted small">${en ? 'Tap an area for its full timing.' : 'किसी क्षेत्र पर टैप करें — उसका पूरा समय-विवरण खुलेगा।'}</p></div>
      <div class="bpane" id="${box.id}-b-day">${d.guide ? dayGuidePane(d) : `<div class="bday ${T.grade}"><b>${esc(en ? T.text_en : T.text_hi)}</b><span>${en ? 'Good for' : 'इसके लिए अच्छा'}: ${esc(en ? T.for_en : T.for_hi)}</span></div>`}
        <h4>${en ? 'This week, day by day' : 'यह सप्ताह, दिन-ब-दिन'}</h4><div class="bweek">${d.week.map(x => `<div class="bd ${x.grade}${x.date === d.week_best ? ' best' : ''}"><b>${dd(x)}</b><span>${esc(en ? x.text_en : x.text_hi)}</span><i>${esc(en ? x.for_en : x.for_hi)}</i></div>`).join('')}</div>
        <p class="muted small">${en ? 'Best day' : 'सबसे अच्छा दिन'}: <b>${dd(d.week.find(x => x.date === d.week_best))}</b> · ${en ? 'Take care' : 'सावधानी'}: <b>${dd(d.week.find(x => x.date === d.week_care))}</b></p></div>
      <div class="bpane" id="${box.id}-b-month"><p><b>${mon(M.year, M.month)}</b> · ${en ? 'dasha' : 'दशा'}: ${M.dasha.map(x => esc(en ? x.lord : x.lord_hi)).join(' › ')} ${M.sade_sati && M.sade_sati.active ? `<span class="kf bad">${en ? 'Sade Sati' : 'साढ़ेसाती'}</span>` : ''}</p>
        <div class="btr">${M.transits.map(t => `<span class="${t.good ? 'g' : 'c'}">${esc(en ? t.planet : t.planet_hi)} (${t.house}): ${esc(en ? t.text_en : t.text_hi)}</span>`).join('')}</div>
        ${d.guide && d.guide.month_advice.do_hi.length ? doAvoid(en, d.guide.month_advice.do_hi, d.guide.month_advice.do_en, d.guide.month_advice.avoid_hi, d.guide.month_advice.avoid_en) : ''}
        ${M.events.length ? M.events.map(e => ev(e, `${M.year}-${String(M.month).padStart(2, '0')}`)).join('') : `<p class="muted">${en ? 'No major event signal this month.' : 'इस माह कोई बड़ा घटना-संकेत नहीं।'}</p>`}</div>
      <div class="bpane" id="${box.id}-b-area"><div class="btabs bareas">${keys.map((k, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-ba="${k}">${d.areas[k].icon} ${esc(en ? d.areas[k].title_en : d.areas[k].title_hi)}</button>`).join('')}</div><div class="bareabody">${keys.length ? areaPane(box, d, keys[0]) : ''}</div></div>
      <div class="bpane" id="${box.id}-b-goal">${goalsPane(d)}</div>
      <div class="bpane" id="${box.id}-b-trb">${troublesPane(d)}</div>
      <div class="bpane" id="${box.id}-b-health">${healthPane(d)}${d.guide ? `<p class="muted small">${esc(en ? d.guide.lifespan_note_en : d.guide.lifespan_note_hi)}</p>` : ''}</div>
      <div class="bpane" id="${box.id}-b-year">${yearAdvice(d)}<h4>${en ? 'Events month by month' : 'महीने-दर-महीने घटनाएँ'}</h4>${timeline(d.year.map(g => ({head: span(g), sub: g.dasha, events: g.events})))}</div>
      <div class="bpane" id="${box.id}-b-life">${timeline(d.life.map(p => ({head: rng(p), sub: `${en ? 'age' : 'आयु'} ${Math.floor(p.age_from)}–${Math.ceil(p.age_to)} · ${en ? p.md + ' › ' + p.ad : p.md_hi + ' › ' + p.ad_hi}`, events: p.events})))}</div>
      <p class="muted small">${esc(en ? d.method_en : d.method_hi)}<br>${esc(en ? d.note_en : d.note_hi)}</p>`;
    const go = id => { box.querySelectorAll('[data-bt]').forEach(x => x.classList.toggle('on', x.dataset.bt === id)); box.querySelectorAll('.bpane').forEach(p => p.classList.toggle('on', p.id === `${box.id}-${id}`)); };
    const area = k => { box.querySelectorAll('[data-ba]').forEach(x => x.classList.toggle('on', x.dataset.ba === k)); box.querySelector('.bareabody').innerHTML = areaPane(box, d, k); };
    box.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => go(b.dataset.bt));
    box.onclick = e => {
      const c = e.target.closest('[data-barea]'); if (c) { if (c.dataset.barea === 'health') go('b-health'); else { go('b-area'); area(c.dataset.barea); } return; }
      const a = e.target.closest('[data-ba]'); if (a) { area(a.dataset.ba); return; }
      const u = e.target.closest('[data-bupay]'); if (u && window.openUpay) { window.openUpay(u.dataset.bupay); return; }
      const mu = e.target.closest('[data-bmu]'); if (mu && window.openMuhurta) { const [act, y, m] = mu.dataset.bmu.split('|'); window.openMuhurta(act, +y, +m); return; }
      const fv = e.target.closest('[data-fbv]'); if (fv) { const bx = fv.closest('[data-fb]'), f = JSON.parse(bx.dataset.fb), ok = fv.dataset.fbv === '1';
        apiFetch('/v1/bhavishya/feedback', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...f, correct: ok})}).catch(() => {});
        try { localStorage.setItem(fbKey(f, f.ym), ok ? '1' : '0'); } catch (x) {}
        bx.innerHTML = `<span class="muted small">${EN() ? 'Thanks for the feedback' : 'आपकी राय दर्ज हुई, धन्यवाद'} ${ok ? '👍' : '👎'}</span>`; return; }
      if (e.target.closest('[data-bprint]')) printAll(box, d);
    };
  }
  function printAll(box, d) {
    const en = EN(), keys = Object.keys(d.areas || {});
    const w = window.open('', '_blank'); if (!w) return;
    const css = `body{font-family:system-ui,'Noto Sans Devanagari',sans-serif;max-width:760px;margin:20px auto;padding:0 16px;color:#222;line-height:1.5}h1{font-size:1.4rem}h2{font-size:1.1rem;border-bottom:1px solid #ccc;padding-bottom:4px;margin-top:22px}
      .bmon span{display:inline-block;border:1px solid #bbb;border-radius:99px;padding:0 8px;margin:2px;font-size:.85rem}.muted{color:#666}.small{font-size:.85rem}ul{padding-left:20px}button{display:none}.bpro{display:flex;gap:8px}.i{font-size:1.3rem}.lv{font-size:.75rem;border:1px solid #999;border-radius:99px;padding:0 6px}.bnote{border:1px solid #c33;padding:8px;border-radius:8px}.bmon button{display:inline-block;border:1px solid #bbb;background:none;border-radius:99px;padding:0 8px;margin:2px;font:inherit;font-size:.85rem}.bfb{display:none}details>*{display:block}details summary{display:none}table{border-collapse:collapse;font-size:.85rem}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}.btr1{border:1px solid #ddd;border-radius:8px;padding:8px;margin:8px 0;page-break-inside:avoid}.bverd{font-weight:600}`;
    w.document.write(`<!doctype html><html lang="${en ? 'en' : 'hi'}"><meta charset="utf-8"><title>${en ? 'Predictions' : 'भविष्यफल'}</title><style>${css}</style><body>
      <h1>🔮 ${en ? 'Predictions' : 'भविष्यफल'}${d.name ? ' — ' + esc(d.name) : ''}</h1><p class="muted small">${new Date().toLocaleDateString(en ? 'en-IN' : 'hi-IN')}</p>
      <h2>${en ? 'Highlights of the next 12 months' : 'अगले 12 महीनों की मुख्य बातें'}</h2><ul>${(d.summary || []).map(x => `<li>${x.icon} <b>${esc(en ? x.title_en : x.title_hi)} · ${mon(x.year, x.month)}</b>${x.good ? '' : ` (${en ? 'care' : 'सावधानी'})`} — ${esc(en ? x.text_en : x.text_hi)}</li>`).join('')}</ul>
      ${keys.map(k => `<h2>${d.areas[k].icon} ${esc(en ? d.areas[k].title_en : d.areas[k].title_hi)}</h2>${areaPane(box, d, k)}`).join('')}
      <h2>🩺 ${en ? 'Health' : 'स्वास्थ्य'}</h2>${healthPane(d)}
      ${d.guide ? `<h2>📈 ${en ? 'Business & promotion' : 'व्यापार व प्रमोशन'}</h2>${goalsPane(d)}<h2>⚠️ ${en ? 'Difficult times' : 'परेशानियाँ व सावधानी'}</h2>${troublesPane(d)}${yearAdvice(d)}` : ''}
      <p class="muted small">${esc(en ? d.method_en : d.method_hi)}<br>${esc(en ? d.note_en : d.note_hi)}</p></body></html>`);
    w.document.close(); setTimeout(() => { try { w.print(); } catch (e) {} }, 400);
  }
  window.familyBhav = async (people, out) => {
    const en = EN(); out.innerHTML = `<div class="muted">…</div>`;
    try {
      const r = await apiFetch('/v1/bhavishya/family', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({people: people.slice(0, 8).map(x => ({name: x.name, date: x.date, time: x.time, tz: x.tz, lat: +x.lat, lon: +x.lon}))})});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail);
      const P = d.people.filter(x => !x.error), T = d.titles, keys = Object.keys(T).filter(k => P.some(x => x.areas[k].good.length || x.areas[k].care.length));
      const cell = a => `${a.good.length ? `<span class="gt">✔ ${a.good.slice(0, 2).map(g => mon(...g)).join(', ')}</span>` : ''}${a.care.length ? `<br><span class="ct">⚠ ${a.care.slice(0, 2).map(g => mon(...g)).join(', ')}</span>` : ''}` || '<span class="muted">—</span>';
      out.innerHTML = `<div class="ftoday">${P.map(x => `<div class="bd ${x.today.grade}"><b>${esc(x.name)}</b><span>${esc(en ? x.today.text_en : x.today.text_hi)}</span><i>${x.month.map(e => `${e.icon} ${esc(en ? e.title_en : e.title_hi)}`).join(' · ') || (en ? 'steady month' : 'स्थिर माह')}</i></div>`).join('')}</div>
        <div class="ftable"><table><thead><tr><th></th>${P.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${keys.map(k => `<tr><th>${T[k].icon} ${esc(en ? T[k].en : T[k].hi)}</th>${P.map(x => `<td>${cell(x.areas[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="muted small">${en ? '✔ favourable months · ⚠ care months (first two of each). Open a profile for the full prediction.' : '✔ अनुकूल महीने · ⚠ सावधानी के महीने (पहले दो)। पूरा फल देखने के लिए प्रोफ़ाइल खोलें।'}</p>`;
    } catch (e) { out.innerHTML = '⚠️ ' + esc(e.message); }
  };
  const cache = {};
  window.loadBhavishya = async (box, body) => {
    if (!box || !body || !body.date) return;
    const key = JSON.stringify([body.date, body.time, body.lat, body.lon, EN(), new Date().toDateString()]);
    if (box.dataset.k === key) return;
    box.dataset.k = key; box.innerHTML = `<div class="muted">${EN() ? 'Working out what lies ahead…' : 'आगे का हाल निकाला जा रहा है…'}</div>`;
    try {
      if (!cache[key]) { const r = await apiFetch('/v1/bhavishya', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...(() => { let h = null; try { h = JSON.parse(localStorage.getItem('kundali_today_place') || 'null'); } catch (x) {} return h && h.lat ? {here_lat: +h.lat, here_lon: +h.lon, here_tz: h.tz || body.tz} : {}; })(), name: body.name, date: body.date, time: body.time, tz: body.tz, lat: +body.lat, lon: +body.lon})}); const d = await r.json(); if (!r.ok) throw new Error(d.detail); cache[key] = d; }
      render(box, cache[key]);
    } catch (e) { box.dataset.k = ''; box.innerHTML = '⚠️ ' + esc(e.message); }
  };
  // kundali sub-tab
  const sw = window.showSub; window.showSub = id => { sw(id); if (id === 's-bhav') window.loadBhavishya($('kbhav'), window.lastBody); };
  $('subtabs').addEventListener('click', e => { const b = e.target.closest('[data-sub="s-bhav"]'); if (b) setTimeout(() => window.loadBhavishya($('kbhav'), window.lastBody), 30); });
})();

// ---- "add to calendar" links for a time window (Google Calendar + .ics for iPhone/Outlook) ----
(function calendarLinks() {
  function tzOff(tz, y, m, d, hh, mm) {
    try { const v = new Intl.DateTimeFormat('en-US', {timeZone: tz, timeZoneName: 'longOffset'}).formatToParts(new Date(Date.UTC(y, m - 1, d, hh, mm))).find(p => p.type === 'timeZoneName').value;
      const g = /GMT([+-])(\d{1,2}):?(\d{2})?/.exec(v); return g ? (g[1] === '-' ? -1 : 1) * (+g[2] * 60 + +(g[3] || 0)) : 0; } catch (e) { return 330; }
  }
  function stamp(date, hm, tz, plusDay) {
    const [y, m, d] = date.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
    const t = Date.UTC(y, m - 1, d, h, mi) - tzOff(tz, y, m, d, h, mi) * 60000 + (plusDay ? 86400000 : 0);
    return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }
  const icsEsc = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  // ev: {title, date: 'YYYY-MM-DD', start: 'HH:MM', end: 'HH:MM', tz, details}
  window.calLinks = ev => {
    const s = stamp(ev.date, ev.start, ev.tz), e = stamp(ev.date, ev.end, ev.tz, ev.end <= ev.start);
    const g = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title) + '&dates=' + s + '/' + e + '&details=' + encodeURIComponent((ev.details || '') + '\n' + location.origin);
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kundali//muhurta//HI', 'BEGIN:VEVENT', `UID:${s}-${Math.random().toString(36).slice(2)}@kundali`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
      `DTSTART:${s}`, `DTEND:${e}`, `SUMMARY:${icsEsc(ev.title)}`, `DESCRIPTION:${icsEsc(ev.details || '')}`, 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    return `<span class="callinks">📅 <a href="${g}" target="_blank" rel="noopener">Google</a> · <a href="${href}" download="muhurta-${ev.date}.ics">iPhone/Outlook</a></span>`;
  };
})();

// ---- Prashna (KP horary)
(function prashnaUI() {
  $('prf').addEventListener('submit', async e => {
    e.preventDefault(); $('prerr').textContent = ''; $('prout').innerHTML = '<div class="muted">गणना…</div>';
    try {
      let lat = +$('lat').value, lon = +$('lon').value, tz = $('tz').value.trim();
      const q = $('pr_city').value.trim();
      if (q) { const r = await apiFetch('/v1/places?q=' + encodeURIComponent(q) + '&limit=1'); const d = await r.json(); if (d.results && d.results[0]) { lat = d.results[0].lat; lon = d.results[0].lon; tz = d.results[0].tz || tz; } }
      const body = {topic: $('pr_topic').value, lat, lon, tz};
      if ($('pr_num').value) body.kp_number = +$('pr_num').value;
      if ($('pr_when').value) body.when = $('pr_when').value.replace('T', ' ');
      const r = await apiFetch('/v1/prashna', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const H = n => ({Sun:'सूर्य',Moon:'चंद्र',Mars:'मंगल',Mercury:'बुध',Jupiter:'गुरु',Venus:'शुक्र',Saturn:'शनि',Rahu:'राहु',Ketu:'केतु'})[n] || n;
      const rp = d.ruling_planets;
      window._lastPrashna = {...body, when: body.when || d.at.replace('T', ' ').slice(0, 16), tz: 'UTC'};
      $('prout').innerHTML = `<p style="font-size:1.1rem"><b>${esc(d.topic_hi)}:</b> <b class="${d.verdict === 'favourable' ? 'yes' : ''}">${esc(d.verdict_hi)}</b></p>
        <div class="actions"><button type="button" class="ghost" onclick="openReport('/v1/prashna/report', window._lastPrashna).catch(e => { document.getElementById('prerr').textContent = 'त्रुटि: ' + e.message; })">प्रश्न PDF (प्रिंट)</button></div>
        <ul>${d.reasons_hi.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="muted">प्रश्न लग्न: ${esc(d.lagna.sign_name_hi)} ${d.lagna.degree_in_sign}°${d.kp_number ? ` (KP अंक ${d.kp_number})` : ''} · समय: ${esc(d.at)}</p>
        <p><b>रूलिंग प्लैनेट्स:</b> ${rp.ranked.map(H).map(esc).join(', ')}${rp.agents.length ? ' (+ ' + rp.agents.map(H).map(esc).join(', ') + ')' : ''}</p>
        <details><summary>भाव-स्पष्ट और ग्रह</summary><table><tr><th>भाव</th><th>राशि</th><th>उप-स्वामी</th></tr>${d.cusps.map(c => `<tr><td>${c.house}</td><td>${esc(c.sign_name_hi)}</td><td>${esc(H(c.sub_lord))}</td></tr>`).join('')}</table>
        <table><tr><th>ग्रह</th><th>राशि</th><th>भाव</th><th>नक्षत्र-स्वामी</th><th>उप-स्वामी</th></tr>${Object.entries(d.planets).map(([n, v]) => `<tr><td>${esc(H(n))}</td><td>${esc(v.sign_name_hi)}</td><td>${v.house}</td><td>${esc(H(v.star_lord))}</td><td>${esc(H(v.sub_lord))}</td></tr>`).join('')}</table></details>
        <div class="muted" style="font-size:.8rem">${esc(d.disclaimer_hi)}</div>`;
    } catch (err) { $('prout').innerHTML = ''; $('prerr').textContent = 'त्रुटि: ' + err.message; }
  });
})();

// ---- Ask (RAG chat over the app's own content)
(function askUI() {
  const go = async () => {
    const q = $('askq').value.trim();
    $('askerr').textContent = '';
    if (!q) return;
    $('askgo').disabled = true;
    $('askout').innerHTML = '<div class="muted" style="margin-top:8px">खोज रहा हूँ…</div>';
    try {
      const lang = window.getLang ? window.getLang() : 'hi';
      const payload = {question: q, lang};
      if (window.lastBody) payload.chart = window.lastBody;
      const r = await apiFetch('/v1/ask', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'त्रुटि');
      const srcs = (d.sources || []).map(s => `<li><code>${esc(s.id)}</code> ${esc(s.text)}</li>`).join('');
      const answer = esc(d.answer).replace(/\n/g, '<br>');
      if (window.saveAskHistory && d.mode !== 'refused') window.saveAskHistory(q, d.answer);
      $('askout').innerHTML = `<div class="banner" style="margin-top:8px;white-space:normal">${answer}</div>` +
        (srcs ? `<details style="margin-top:6px"><summary class="muted">स्रोत (${d.sources.length})</summary><ul style="font-size:.85rem">${srcs}</ul></details>` : '') +
        `<div class="muted" style="font-size:.8rem;margin-top:6px">${esc(d.disclaimer || '')}</div>`;
    } catch (err) { $('askout').innerHTML = ''; $('askerr').textContent = 'त्रुटि: ' + err.message; }
    finally { $('askgo').disabled = false; }
  };
  $('askgo').addEventListener('click', go);
  $('askq').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  // suggested questions: generic until a chart is made, then drawn from that chart
  const EN = () => (window.getLang ? window.getLang() : 'hi') === 'en';
  window.renderAskSuggestions = c => {
    let qs;
    if (!c) qs = EN() ? ['What does Saturn in the 10th house mean?', 'What is Sade Sati?', 'Number 5 traits', 'What does the 7th house signify?', 'Jupiter retrograde', 'Vastu: kitchen direction']
                  : ['शनि 10वें भाव में क्या फल देता है?', 'साढ़ेसाती क्या है?', 'मूलांक 5 का स्वभाव', '7वाँ भाव क्या बताता है?', 'गुरु वक्री हो तो?', 'वास्तु: रसोई की दिशा'];
    else {
      const m = c.planets.find(p => p.name === 'Moon'), md = (c.dasha_running || []).find(d => d.level === 1);
      const strong = [...c.strength.planets].sort((a, b) => a.rank - b.rank)[0], sat = c.planets.find(p => p.name === 'Saturn');
      qs = EN() ? [`What does my Lagna ${c.lagna.sign_name} mean?`, `My Moon is in ${m.nakshatra}: what does that show?`, `What does ${md ? md.lord : 'the running'} mahadasha bring for me?`,
                  `Where is my Saturn and what does house ${sat.house} mean?`, `Is my ${strong.name} strong?`, 'What is my Moolank?']
                : [`मेरा लग्न ${c.lagna.sign_name_hi} है, इसका क्या अर्थ है?`, `मेरा चंद्र ${m.nakshatra_hi} नक्षत्र में है, क्या बताता है?`, `${md ? pH(c, md.lord) : 'चल रही'} महादशा मेरे लिए क्या लाएगी?`,
                   `मेरा शनि कहाँ है और ${sat.house}वाँ भाव क्या बताता है?`, `क्या मेरा ${strong.name_hi} बलवान है?`, 'मेरा मूलांक क्या है?'];
    }
    $('asksugg').innerHTML = qs.map(q => `<button type="button" class="ghost" style="width:auto;padding:4px 10px;font-size:.85rem;font-weight:500" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  };
  $('asksugg').addEventListener('click', e => { const q = e.target.dataset.q; if (q) { $('askq').value = q; go(); } });
  renderAskSuggestions(null);
  // history (per browser, last 20)
  const KEY = 'kundali_ask_history';
  const loadHist = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  window.renderAskHistory = () => {
    const h = loadHist(); $('askhist').style.display = h.length ? '' : 'none';
    $('askhistlist').innerHTML = h.map((x, i) => `<div style="margin:6px 0;padding:6px 0;border-top:1px solid color-mix(in srgb,var(--line) 25%,transparent)"><a href="#" data-hq="${esc(x.q)}"><b>${esc(x.q)}</b></a><div class="muted" style="font-size:.85rem;white-space:pre-wrap">${esc(x.a.slice(0, 300))}${x.a.length > 300 ? '…' : ''}</div></div>`).join('') +
      (h.length ? `<button type="button" class="ghost" style="width:auto;font-size:.8rem" id="askhistclear">इतिहास मिटाएँ</button>` : '');
    const cl = $('askhistclear'); if (cl) cl.onclick = () => { try { localStorage.removeItem(KEY); } catch (e) {} renderAskHistory(); };
  };
  $('askhistlist').addEventListener('click', e => { const q = e.target.closest('[data-hq]')?.dataset.hq; if (q) { e.preventDefault(); $('askq').value = q; go(); } });
  window.saveAskHistory = (q, a) => { try { const h = loadHist().filter(x => x.q !== q); h.unshift({q, a, t: Date.now()}); localStorage.setItem(KEY, JSON.stringify(h.slice(0, 20))); } catch (e) {} renderAskHistory(); };
  renderAskHistory();
})();

// ---- Language toggle (Hindi <-> English). Partial by design: a text is translated only if it can be translated
// completely (never half Hindi, half English). Dictionary: data/i18n_en.json (built by engine/tools/build_i18n.py).
(function langUI() {
  let lang = 'hi', D = null, rxPhrases = null, pats = [];
  try { lang = localStorage.getItem('kundali_lang') || 'hi'; } catch (e) {}
  window.getLang = () => lang;
  const DEV = 'ऀ-ॿ', hasDev = t => new RegExp('[' + DEV + ']').test(t);
  const originals = new WeakMap(), attrOrig = new WeakMap();
  const esc2 = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ord = n => n + (n % 100 >= 10 && n % 100 <= 20 ? 'th' : ({1:'st', 2:'nd', 3:'rd'}[n % 10] || 'th'));
  function build() {
    rxPhrases = new RegExp('(?<![' + DEV + '])(' + Object.keys(D.phrases).sort((a, b) => b.length - a.length).map(esc2).join('|') + ')(?![' + DEV + '])', 'g');
    pats = (D.patterns || []).map(([hi, en]) => {
      const parts = hi.split(/\{(\d+)\}/);
      const rx = new RegExp('^' + parts.map((x, i) => i % 2 === 0 ? esc2(x) : '(.+?)').join('') + '$');
      return {rx, en, order: parts.filter((_, i) => i % 2 === 1).map(Number)};
    });
  }
  function tr(core) {
    if (!hasDev(core)) return core;
    if (Object.prototype.hasOwnProperty.call(D.exact, core)) return D.exact[core];
    for (const p of pats) {
      const m = core.match(p.rx); if (!m) continue;
      const g = m.slice(1).map(tr); if (g.includes(null)) continue;
      return p.en.replace(/\{(\d+)\}/g, (_, k) => g[p.order.indexOf(+k)]);
    }
    const out = core.replace(rxPhrases, m => D.phrases[m]).replace(new RegExp('(\\d+)(?:वाँ|वें|वीं)(?![' + DEV + '])', 'g'), (_, n) => ord(+n));
    if (!hasDev(out)) return out;
    for (const key of Object.keys(D.exact).filter(k => k.length >= 30 && core.startsWith(k + ' ')).sort((a, b) => b.length - a.length)) {
      const rest = tr(core.slice(key.length + 1)); if (rest !== null) return D.exact[key] + ' ' + rest;
    }
    for (const sep of ['; ', ', ', ' / ']) if (core.includes(sep)) {
      const parts = core.split(sep).map(tr); if (!parts.includes(null)) return parts.join(sep);
    }
    return null;
  }
  function trText(text) {
    const core = text.trim().replace(/\s+/g, ' ');
    const out = hasDev(core) ? tr(core) : null;
    return out === null ? text : text.replace(text.trim(), out);
  }
  let busy = false, again = false;
  function apply(root) {
    if (!D) return;
    busy = true;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; const nodes = []; while ((n = w.nextNode())) nodes.push(n);
    for (const node of nodes) {
      if (!node.parentElement || ['SCRIPT', 'STYLE'].includes(node.parentElement.tagName)) continue;
      if (!originals.has(node) && hasDev(node.nodeValue)) originals.set(node, node.nodeValue);
      if (originals.has(node)) { const t = trText(originals.get(node)); if (t !== node.nodeValue) node.nodeValue = t; }
    }
    (root.querySelectorAll ? root.querySelectorAll('[placeholder],[title]') : []).forEach(el => {
      for (const a of ['placeholder', 'title']) {
        const v = el.getAttribute(a); if (v === null) continue;
        const key = a; const m = attrOrig.get(el) || {}; if (!(key in m) && hasDev(v)) { m[key] = v; attrOrig.set(el, m); }
        if (m[key] !== undefined) el.setAttribute(a, trText(m[key]));
      }
    });
    mo.takeRecords(); busy = false;
  }
  function restore() {
    busy = true;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) if (originals.has(n)) n.nodeValue = originals.get(n);
    document.querySelectorAll('[placeholder],[title]').forEach(el => { const m = attrOrig.get(el); if (m) for (const a in m) el.setAttribute(a, m[a]); });
    mo.takeRecords(); busy = false;
  }
  const packs = {};                                   // one dictionary per language: data/i18n_<lang>.json (en built, others from tools/ai_translate.py)
  async function set(l) {
    lang = l; try { localStorage.setItem('kundali_lang', l); } catch (e) {}
    document.documentElement.lang = l; $('langbtn').textContent = l === 'hi' ? 'English' : 'हिन्दी';
    const sel = $('langsel'); if (sel && sel.value !== l) sel.value = l;
    if (l !== 'hi') {
      if (!packs[l]) { try { const d = await (await fetch(API + `/data/i18n_${l}.json`)).json(); d.phrases = d.phrases || {}; d.exact = d.exact || {}; packs[l] = d; } catch (e) { lang = 'hi'; $('langbtn').textContent = 'English'; return; } }
      if (D !== packs[l]) { restore(); D = packs[l]; build(); }
      apply(document.body);
    } else restore();
    if (window.rerenderLearn) window.rerenderLearn();      // the learn panel is written directly in the chosen language
    if (window.renderAskSuggestions) window.renderAskSuggestions((typeof chart !== "undefined" && chart) || null);
  }
  const mo = new MutationObserver(muts => { if (lang === 'hi' || busy) return; for (const m of muts) m.addedNodes.forEach(nd => { if (nd.nodeType === 1) apply(nd); else if (nd.nodeType === 3 && nd.parentElement) apply(nd.parentElement); });
    muts.forEach(m => { if (m.type === 'characterData' && m.target.parentElement) { originals.delete(m.target); apply(m.target.parentElement); } }); })
  mo.observe(document.body, {childList: true, subtree: true, characterData: true});
  const after = () => { if (window.loadTodayTab && document.querySelector('.tab.on')?.id === 't-today') setTimeout(window.loadTodayTab, 50); if (chart) setTimeout(() => render(chart), 60); if (window._rerenderMatch) setTimeout(window._rerenderMatch, 70); const on = document.querySelector('.tab.on')?.id; if (on === 't-home' && window.loadHome) setTimeout(() => { window.loadHome(); if (window.loadSky) window.loadSky(); }, 80); if (on === 't-dash' && window.loadDash) setTimeout(() => window.loadDash(true), 80); };
  $('langbtn').onclick = () => { set(lang === 'hi' ? 'en' : 'hi'); after(); };
  // more languages when translation packs exist (data/i18n_<code>.json)
  apiFetch('/v1/i18n/languages').then(r => r.json()).then(d => {
    const list = (d.languages || []).filter(x => x.code !== 'en');
    if (!list.length) return;
    const sel = document.createElement('select'); sel.id = 'langsel'; sel.style.cssText = 'width:auto;margin-left:6px;padding:4px 6px;font-size:.85rem';
    sel.innerHTML = `<option value="hi">हिन्दी</option><option value="en">English</option>` + list.map(x => `<option value="${x.code}">${x.name}</option>`).join('');
    sel.value = lang; sel.onchange = () => { set(sel.value); after(); };
    $('langbtn').insertAdjacentElement('afterend', sel);
  }).catch(() => {});
  if (lang !== 'hi') set(lang);
})();

// ?auto=1 runs the form once on load (handy for demos and screenshots)
(function openFromLink() {                         // a shared link carries the birth details and opens that chart
  const q = new URLSearchParams(location.search);
  if (!q.get('d') || !q.get('t')) return;
  $('name').value = q.get('n') || ''; $('date').value = q.get('d'); $('time').value = q.get('t');
  if (q.get('tz')) $('tz').value = q.get('tz'); if (q.get('lat')) $('lat').value = q.get('lat'); if (q.get('lon')) $('lon').value = q.get('lon');
  $('f').requestSubmit();
})();
if (new URLSearchParams(location.search).get('auto')) { $('f').requestSubmit(); $('mf').requestSubmit(); $('tf').requestSubmit(); setTimeout(() => $('vgo').click(), 400); }
