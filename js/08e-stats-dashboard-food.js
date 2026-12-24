// Ernährung im Statistik-Dashboard (nur sichtbar, wenn der Essenstracker aktiviert ist und
// Tage mit Einträgen existieren; Tage unter FT_MIN_TRACKED_KCAL zählen wie überall nicht):
//  • Wochen-Karte "Letzte 7 Tage": Ø kcal pro getracktem Tag, Veränderung zur Vorwoche,
//    7 Tagessäulen (mit gestrichelter Ziel-Linie, falls ein kcal-Ziel gesetzt ist).
//  • Kacheln: Protein (Ø/Tag, Ziel-Chip), Tracking-Serie, Trainings- vs. Ruhetag.
//  • Makroverteilung (breit): Donut + Legende (Protein/Kohlenhydrate/Fett, Ø g und Anteil).
// Alles antippbar → bestehende Essenstracker-Statistik (goFoodStats()).
// Nutzt die Darstellungs-Helfer aus 08d-stats-dashboard.js (dashTileHTML, dashDonut, ...).

function dashFoodAvailable(){
  return typeof isFoodTrackerEnabled === 'function' && isFoodTrackerEnabled()
    && typeof ftAllDayTotals === 'function' && ftAllDayTotals().length > 0;
}

// Ø über getrackte Tage in [fromIso, toIso] (inklusive); null, wenn keiner vorhanden.
function dashFoodAvg(key, fromIso, toIso){
  const list = ftAllDayTotals().filter(d => d.date >= fromIso && d.date <= toIso);
  if (!list.length) return null;
  return list.reduce((a, d) => a + d[key], 0) / list.length;
}

function dashFoodHeroHTML(){
  const today = ftTodayISO();
  const all = ftAllDayTotals();
  const from7 = ftAddDays(today, -6), fromPrev = ftAddDays(today, -13), toPrev = ftAddDays(today, -7);
  const week = all.filter(d => d.date >= from7 && d.date <= today);
  if (!week.length) return '';
  const avgDays = ftDaysForAverage(week);
  const avgKcal = avgDays.reduce((a, d) => a + d.kcal, 0) / avgDays.length;
  const avgP = avgDays.reduce((a, d) => a + d.p, 0) / avgDays.length;
  const prevKcal = dashFoodAvg('kcal', fromPrev, toPrev);
  const { diff, label } = dashPctDelta(avgKcal, prevKcal);
  const goal = ftGoals && ftGoals.kcal ? ftGoals.kcal : null;
  const max = Math.max(goal ? goal * 1.12 : 0, ...week.map(d => d.kcal), 1);
  const isos = Array.from({ length: 7 }, (_, i) => ftAddDays(today, -(6 - i)));
  const bars = isos.map(iso => {
    const d = all.find(x => x.date === iso);
    const h = d ? Math.max(6, d.kcal / max * 100) : 0;
    return `<div class="dash-food-slot"><div class="dash-food-bar${d ? ' on' : ''}" style="height:${h.toFixed(1)}%"></div></div>`;
  }).join('');
  const labels = isos.map(iso => `<span${iso === today ? ' class="today"' : ''}>${ftParseISO(iso).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</span>`).join('');
  const goalLine = goal ? `<div class="dash-food-goal" style="bottom:${(goal / max * 100).toFixed(1)}%"><em>${dashFmt(goal)}</em></div>` : '';
  return `<div class="dash-hero dash-food-hero" id="cardFoodHero" role="button" tabindex="0">
    <div class="dash-hero-top"><span class="dash-title">Ernährung<span class="dash-sub">letzte 7 Tage</span></span><span class="dash-food-top-right">${label ? dashDeltaHTML(diff, label + ' zur Vorwoche', dashGoalTone(avgKcal, prevKcal, goal)) : ''}${DASH_CHEVRON}</span></div>
    <div class="dash-hero-nums">
      <div class="dash-value dash-hero-value">${dashFmt(avgKcal)}<span class="dash-unit">kcal / Tag</span></div>
      <div class="dash-hero-small"><b>${dashFmt(avgP)} g</b><span>Protein</span></div>
      <div class="dash-hero-small"><b>${week.length}/7</b><span>Tage</span></div>
    </div>
    <div class="dash-food-plot">${goalLine}${bars}</div>
    <div class="dash-food-labels">${labels}</div>
  </div>`;
}

function dashFoodTiles(){
  const today = ftTodayISO();
  const from30 = ftAddDays(today, -29), fromPrev = ftAddDays(today, -59), toPrev = ftAddDays(today, -30);
  const all = ftAllDayTotals();
  const last30 = all.filter(d => d.date >= from30 && d.date <= today);
  const tiles = [];

  // Protein
  if (last30.length){
    const pDays = ftDaysForAverage(last30);
    const pCur = pDays.reduce((a, d) => a + d.p, 0) / pDays.length;
    const pPrev = dashFoodAvg('p', fromPrev, toPrev);
    const goalP = ftGoals && ftGoals.p ? ftGoals.p : null;
    const pd = dashPctDelta(pCur, pPrev);
    tiles.push({
      id: 'cardFoodProtein', title: 'Protein', sub: 'Ø / Tag',
      value: dashFmt(pCur), unit: 'g',
      delta: goalP ? `<span class="dash-delta dash-delta-flat">Ziel ${dashFmt(goalP)} g</span>` : dashDeltaHTML(pd.diff, pd.label),
      chart: dashBars(last30.slice(-14).map(d => d.p), cssVar('--protein')),
      go: () => goFoodStats()
    });
  }

  // Tracking-Serie: aktuelle Serie, Punktestreifen der letzten 14 Tage
  const streaks = ftTrackingStreaks();
  if (streaks.longest){
    const days = new Set(all.map(d => d.date));
    const strip = Array.from({ length: 14 }, (_, i) =>
      `<span class="dash-day${days.has(ftAddDays(today, -(13 - i))) ? ' on' : ''}"></span>`).join('');
    tiles.push({
      id: 'cardFoodStreak', title: 'Tracking-Serie', sub: 'in Folge',
      value: String(streaks.current), unit: streaks.current === 1 ? 'Tag' : 'Tage',
      delta: `<span class="dash-delta dash-delta-flat">Rekord ${streaks.longest}</span>`,
      chart: `<div class="dash-strip" style="margin-top:0;">${strip}</div>`,
      go: () => goFoodStats()
    });
  }

  // Trainings- vs. Ruhetag (Ø kcal der letzten 30 Tage) — nur, wenn es beide Sorten Tage gibt
  const tr = computeTrainingVsRestDayIntake(30);
  if (tr && tr.trainingAvg != null && tr.restAvg != null){
    const diff = tr.trainingAvg - tr.restAvg;
    tiles.push({
      id: 'cardFoodTrainRest', title: 'Training vs. Ruhe', sub: 'Ø kcal / Tag', stack: true,
      value: dashFmt(Math.abs(diff)), unit: 'kcal',
      delta: `<span class="dash-delta dash-delta-flat">${diff >= 0 ? 'mehr' : 'weniger'} an Trainingstagen</span>`,
      chart: dashFoodCompareHTML([
        { label: 'Training', value: tr.trainingAvg, strong: true },
        { label: 'Ruhe', value: tr.restAvg }
      ]),
      go: () => goFoodStats()
    });
  }
  return tiles;
}

// Zwei waagerechte Vergleichsbalken (z. B. Trainingstag vs. Ruhetag) mit Beschriftung und Wert.
function dashFoodCompareHTML(rows){
  const max = Math.max(...rows.map(r => r.value), 1);
  return `<div class="dash-food-compare">${rows.map(r => `
    <div class="dash-food-cmp-row">
      <span class="dash-food-cmp-label">${r.label}</span>
      <div class="dash-food-cmp-track"><div class="dash-food-cmp-bar${r.strong ? ' strong' : ''}" style="width:${(r.value / max * 100).toFixed(1)}%"></div></div>
      <span class="dash-food-cmp-val">${dashFmt(r.value)}</span>
    </div>`).join('')}</div>`;
}

function dashFoodMacroHTML(){
  const segs = ftMacroKcalSegments(30);
  const total = segs.reduce((a, s) => a + s.value, 0);
  if (!total) return '';
  const rows = segs.map(s => `
    <div class="dash-legend-row"><span class="dash-dot" style="background:${s.color}"></span><span class="dash-legend-name">${s.key === 'c' ? 'Kohlenhydr.' : s.label}</span><span class="dash-food-g">${dashFmt(s.grams)} g</span><span class="dash-legend-pct">${Math.round(s.value / total * 100)} %</span></div>`).join('');
  return `<div class="dash-tile dash-wide dash-muscle" id="cardFoodMacros" role="button" tabindex="0">
    ${DASH_CHEVRON}
    <div class="dash-title">Makroverteilung<span class="dash-sub">Ø pro Tag · letzte 30 Tage</span></div>
    <div class="dash-muscle-body">
      ${(() => { const top = segs.slice().sort((a, b) => b.value - a.value)[0];
        return dashDonut(segs.map(s => ({ value: s.value, color: s.color })), 112, 15, `${Math.round(top.value / total * 100)}%`, top.label === 'Kohlenhydrate' ? 'Kohlenhydr.' : top.label); })()}
      <div class="dash-legend">${rows}</div>
    </div>
  </div>`;
}

// Gesamter Ernährungs-Abschnitt (leer, wenn der Essenstracker aus ist oder keine Daten hat).
function dashboardFoodHTML(){
  if (!dashFoodAvailable()) return '';
  const hero = dashFoodHeroHTML();
  const tiles = dashFoodTiles();
  const macro = dashFoodMacroHTML();
  if (!hero && !tiles.length && !macro) return '';
  const grid = tiles.map((t, i) => {
    const alone = tiles.length % 2 === 1 && i === tiles.length - 1;
    // stack: breite Kachel mit Diagramm UNTER dem Text (Vergleichsbalken brauchen die volle Breite).
    if (alone) return dashTileHTML(t).replace('class="dash-tile"', `class="dash-tile dash-wide ${t.stack ? 'dash-tile-stack' : 'dash-tile-row'}"`);
    return dashTileHTML(t);
  }).join('');
  return `<div class="dash-label">Ernährung</div>
    <div class="dash-food">
      ${hero}
      ${(grid || macro) ? `<div class="dash-grid" style="margin-top:10px;">${grid}${macro}</div>` : ''}
    </div>`;
}
function dashboardFoodWire(){
  // Ohne aktiven/geladenen Essenstracker gibt es keine Kacheln — vorher lief dashFoodTiles()
  // trotzdem und warf "ftTodayISO is not defined" ("Kleiner Fehler" beim Öffnen der Statistik).
  if (!dashFoodAvailable()) return;
  const go = () => goFoodStats();
  ['cardFoodHero', 'cardFoodMacros'].forEach(id => { const el = document.getElementById(id); if (el) el.onclick = go; });
  dashFoodTiles().forEach(t => { const el = document.getElementById(t.id); if (el) el.onclick = t.go; });
}
