/* ---------------------------------------------------
   08g-stats-cardio.js — Kardio-Statistik (Dashboard-Kachel + eigene Detailseite)
   ---------------------------------------------------
   Wertet alle Kardiogeräte-Übungen aus: Zeit, (geschätzte) Strecke, Schritte, Höhenmeter und
   kcal — alles aus demselben Rechenmodell wie Training/Zusammenfassung (cardioEntryMetrics(),
   04b-cardio.js). Gleiche Bausteine wie die übrigen Statistik-Detailseiten (08f).
--------------------------------------------------- */
let cardioStatsPeriod = 'month';
const CARDIO_PERIOD_LABELS = { week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr', total: 'Insgesamt' };

// Alle Kardio-Einträge einer Einheitenliste samt Kennzahlen: [{ session, entry, planEx, m }].
function cardioItems(list){
  const out = [];
  (list || []).forEach(s => (s.entries || []).forEach(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    if (!planEx || !planEx.cardioMachine) return;
    const m = cardioEntryMetrics(e, planEx, s.date);
    if (!m || !m.seconds) return;
    out.push({ session: s, entry: e, planEx, m });
  }));
  return out;
}
function cardioTotals(items){
  const t = { seconds: 0, km: 0, steps: 0, climb: 0, kcal: 0, count: 0 };
  const ids = new Set();
  items.forEach(({ session, m }) => {
    ids.add(session.id);
    t.seconds += m.seconds;
    t.km += m.distanceKm || 0;
    t.steps += m.steps || 0;
    t.climb += m.climbM || 0;
    t.kcal += m.kcal || 0;
  });
  t.count = ids.size;
  return t;
}
// Kardio-Minuten je Kalenderwoche (Mo–So) der letzten `weeks` Wochen, älteste zuerst.
function cardioWeeklyMinutes(items, weeks){
  const now = new Date();
  const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i--){
    const start = new Date(monday); start.setDate(monday.getDate() - i * 7);
    const end = new Date(start); end.setDate(start.getDate() + 7);
    buckets.push({ start, end, sec: 0 });
  }
  items.forEach(({ session, m }) => {
    const d = new Date(session.date);
    const b = buckets.find(x => d >= x.start && d < x.end);
    if (b) b.sec += m.seconds;
  });
  return buckets.map(b => ({ label: `${b.start.getDate()}.${b.start.getMonth() + 1}.`, value: Math.round(b.sec / 60) }));
}
// Kardio-Minuten je Kalendermonat der letzten 12 Monate.
function cardioMonthlyMinutes(items){
  const now = new Date();
  const buckets = [];
  for (let i = 11; i >= 0; i--){
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ y: d.getFullYear(), mo: d.getMonth(), label: MONTH_SHORT_NAMES[d.getMonth()], sec: 0 });
  }
  items.forEach(({ session, m }) => {
    const d = new Date(session.date);
    const b = buckets.find(x => x.y === d.getFullYear() && x.mo === d.getMonth());
    if (b) b.sec += m.seconds;
  });
  return buckets.map(b => ({ label: b.label, value: Math.round(b.sec / 60) }));
}
// Dauer kompakt: "45 min" bzw. "1:20 h".
function fmtCardioDuration(sec){
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`;
}

// Dashboard-Kachel (in dashboardTiles(), 08d) — nur, wenn es überhaupt Kardio gibt.
function cardioDashboardTile(sortedSessions, last30, prev30){
  const all = cardioItems(sortedSessions);
  if (!all.length) return null;
  const cur = cardioTotals(cardioItems(last30));
  const prev = cardioTotals(cardioItems(prev30));
  const min = cur.seconds / 60;
  const d = dashPctDelta(cur.seconds || null, prev.seconds || null);
  return {
    id: 'cardCardioStats', title: 'Kardio', sub: '30 Tage',
    value: min >= 100 ? dashFmt(min / 60, 1) : dashFmt(Math.round(min)), unit: min >= 100 ? 'h' : 'min',
    delta: dashDeltaHTML(d.diff, d.label),
    chart: dashBars(cardioWeeklyMinutes(all, 8).map(p => p.value), muscleGroupColor('Kardio')),
    go: () => goCardioStats()
  };
}

// Bestwerte je Übung (insgesamt, ohne Deload-Einheiten): Dauer, Strecke, Tempo/Leistung, Höhenmeter.
function cardioBestsByExercise(items){
  const map = {};
  items.forEach(({ entry, planEx, m }) => {
    const key = entry.name;
    const b = map[key] || (map[key] = { name: key, machine: cardioMachineKey(planEx), longest: 0, km: 0, speed: 0, watts: 0, climb: 0 });
    b.longest = Math.max(b.longest, m.seconds);
    if (m.distanceMeasured || b.machine === 'laufband') b.km = Math.max(b.km, m.distanceKm || 0);
    m.sets.forEach(x => {
      if (x.speedKmh && (b.machine === 'laufband' || b.machine === 'fahrrad')) b.speed = Math.max(b.speed, x.speedKmh);
      if (x.watts && b.machine === 'rudern') b.watts = Math.max(b.watts, x.watts);
    });
    b.climb = Math.max(b.climb, m.climbM || 0);
  });
  return Object.values(map);
}

function renderCardioStats(){
  const days = statsPeriodToDays(cardioStatsPeriod);
  const color = muscleGroupColor('Kardio');
  const items = cardioItems(sdPeriodSessions(days)).sort((a, b) => new Date(b.session.date) - new Date(a.session.date));
  const tot = cardioTotals(items);
  const prevList = sdPrevPeriodSessions(days);
  const prevTot = prevList ? cardioTotals(cardioItems(prevList)) : null;
  const allItems = cardioItems(sessionsForStats());
  const showKcal = cardioKcalShown();

  const min = tot.seconds / 60;
  const pd = prevTot ? dashPctDelta(tot.seconds || null, prevTot.seconds || null) : { diff: null, label: null };
  const heroHTML = sdHeroHTML({
    label: isSoftStyle() ? (days ? `Letzte ${days} Tage` : 'Insgesamt') : days ? `Kardio · letzte ${days} Tage` : 'Kardio · insgesamt',
    value: min >= 60 ? dashFmt(min / 60, 1) : dashFmt(Math.round(min)), unit: min >= 60 ? 'h' : 'min',
    delta: pd.label ? dashDeltaHTML(pd.diff, `${pd.label} ${SD_PREV_LABEL[days] || ''}`) : '',
    smalls: [
      { v: tot.count ? fmtCardioDuration(tot.seconds / tot.count) : '–', l: 'Ø / Einheit' },
      { v: String(tot.count), l: tot.count === 1 ? 'Einheit' : 'Einheiten' }
    ]
  });

  const cells = [];
  if (tot.km > 0) cells.push({ v: fmtCardioKm(tot.km), l: '≈ Strecke' });
  if (tot.steps > 0) cells.push({ v: fmtCardioSteps(tot.steps), l: '≈ Schritte' });
  if (tot.climb > 0) cells.push({ v: `${Math.round(tot.climb).toLocaleString('de-DE')} m`, l: '≈ Höhenmeter' });
  if (showKcal && tot.kcal > 0) cells.push({ v: Math.round(tot.kcal).toLocaleString('de-DE'), l: '≈ kcal' });
  const gridHTML = cells.length ? `<div class="sd-card cardio-grid${cells.length === 4 ? ' cardio-grid-4' : ''}">${sdStatGridHTML(cells)}</div>` : '';

  const byMonth = cardioStatsPeriod === 'year' || cardioStatsPeriod === 'total';
  const barPoints = byMonth ? cardioMonthlyMinutes(allItems) : cardioWeeklyMinutes(allItems, cardioStatsPeriod === 'quarter' ? 13 : 8);
  const barsHTML = sdCardHTML('Minuten', byMonth ? 'je Monat' : 'je Woche', sdBarsHTML(barPoints, color));

  // Nach Übung (Zeitraum): Zeit als Balken, dazu Strecke; antippen → Übungsverlauf.
  const byEx = {};
  items.forEach(({ entry, m }) => {
    const b = byEx[entry.name] || (byEx[entry.name] = { name: entry.name, sec: 0, km: 0 });
    b.sec += m.seconds; b.km += m.distanceKm || 0;
  });
  const exRows = Object.values(byEx).sort((a, b) => b.sec - a.sec);
  const maxSec = Math.max(1, ...exRows.map(r => r.sec));
  const byExHTML = exRows.length > 1 || (exRows.length === 1 && exRows[0].km > 0) ? sdCardHTML('Nach Gerät', null, `<div class="sd-hbars">${exRows.map(r => `
    <div class="sd-hbar-row" data-exname="${escapeHtmlAttr(r.name)}" role="button" tabindex="0">
      <span class="sd-hbar-label">${exerciseNameHTML(r.name)}</span>
      <div class="sd-hbar-track"><div class="sd-hbar" style="width:${Math.max(2, r.sec / maxSec * 100).toFixed(1)}%;background:${color}"></div></div>
      <span class="sd-hbar-val">${fmtCardioDuration(r.sec)}${r.km > 0 ? `<br><span style="color:var(--muted);font-size:10.5px;">${fmtCardioKm(r.km)}</span>` : ''}</span>
    </div>`).join('')}</div>`) : '';

  // Bestwerte (insgesamt)
  const bests = cardioBestsByExercise(cardioItems(sessionsForRecords()));
  const bestsHTML = bests.length ? sdCardHTML('Bestwerte', 'insgesamt', `<div class="cardio-best">${bests.map(b => {
    const vals = [{ v: fmtSec(b.longest), l: 'Längste' }];
    if (b.km > 0) vals.push({ v: fmtCardioKm(b.km), l: 'Weiteste' });
    if (b.speed > 0) vals.push({ v: `${b.speed.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km/h`, l: 'Tempo' });
    if (b.watts > 0) vals.push({ v: `${Math.round(b.watts)} W`, l: 'Leistung' });
    if (b.climb > 0) vals.push({ v: `${Math.round(b.climb).toLocaleString('de-DE')} m`, l: 'Höhe' });
    return `<div class="cardio-best-row" data-exname="${escapeHtmlAttr(b.name)}" role="button" tabindex="0">
      <span class="cardio-best-name">${exerciseNameHTML(b.name)}</span>
      <div class="cardio-best-vals">${vals.slice(0, 3).map(x => `<div class="cardio-best-val"><b>${x.v}</b><span>${x.l}</span></div>`).join('')}</div>
    </div>`;
  }).join('')}</div>`) : '';

  // Letzte Einheiten im Zeitraum
  const recentHTML = items.length ? sdCardHTML('Letzte Einheiten', null, items.slice(0, 6).map(({ session, entry, m }) => {
    const d = new Date(session.date);
    const meta = [
      m.distanceKm != null ? `${m.distanceMeasured ? '' : '≈ '}${fmtCardioKm(m.distanceKm)}` : '',
      m.steps && m.distanceKm == null ? `${fmtCardioSteps(m.steps)} Schritte` : '',
      m.climbM ? `${Math.round(m.climbM)} Hm` : '',
      showKcal && m.kcal ? `${Math.round(m.kcal)} kcal` : ''
    ].filter(Boolean).join(' · ');
    return `<div class="cardio-recent-row" data-session="${session.id}" data-exid="${entry.exerciseId}" role="button" tabindex="0">
      <span class="cardio-recent-date">${d.getDate()}.${d.getMonth() + 1}.</span>
      <div class="cardio-recent-main">
        <div class="cardio-recent-name">${exerciseNameHTML(entry.name)}</div>
        ${meta ? `<div class="cardio-recent-meta">${meta}</div>` : ''}
      </div>
      <span class="cardio-recent-time">${fmtSec(m.seconds)}</span>
    </div>`;
  }).join('')) : `<div class="history-empty" style="margin-top:14px;">Keine Kardio-Einheiten in diesem Zeitraum.</div>`;

  app.innerHTML = `
    ${sdHeaderHTML('Kardio')}
    ${heroHTML}
    ${sdPeriodHTML(CARDIO_PERIOD_LABELS, cardioStatsPeriod)}
    ${gridHTML}
    ${barsHTML}
    ${byExHTML}
    ${recentHTML}
    ${bestsHTML}
  `;

  document.getElementById('btnBack').onclick = () => history.back();
  app.querySelectorAll('.period-btn').forEach(btn => {
    btn.onclick = () => { cardioStatsPeriod = btn.dataset.period; renderCardioStats(); };
  });
  app.querySelectorAll('[data-exname]').forEach(row => {
    row.onclick = () => goProgressDetail(row.dataset.exname);
  });
  app.querySelectorAll('.cardio-recent-row').forEach(row => {
    row.onclick = () => goExerciseSessionDetail(row.dataset.session, row.dataset.exid);
  });
}
