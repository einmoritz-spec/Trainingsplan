// Statistik-Dashboard (Startansicht der Statistik, renderProgressList()):
//  • Kopf-Karte "Letzte 30 Tage": Einheiten, Ø pro Woche, Wochen-Serie, Vergleich zum
//    Vormonat und ein Streifen mit den Trainingstagen.
//  • Kacheln je Kategorie (Wert · Veränderung · Mini-Diagramm mit Trendlinie), antippbar →
//    bisherige Detailseite. Es erscheinen nur aktive Kategorien bzw. solche mit Daten
//    (Intensität nur mit RPE, Kalorien nur mit kcal-Schätzung, Körpergewicht nur mit Einträgen).
//    Bleibt eine Kachel allein in einer Reihe, wird sie breit (Wert links, Diagramm rechts).
//  • Muskelbalance immer über die volle Breite: Donut + Legende aller Gruppen.
// Alle Werte beziehen sich auf sessionsForStats() (ohne "Anderes Gym"/"Verletzt"), genau wie
// die Detailseiten.

const DASH_DAY = 86400000;

function dashSessionsBetween(fromMs, toMs){
  return sessionsForStats().filter(s => {
    const t = new Date(s.date).getTime();
    return t >= fromMs && t < toMs;
  });
}
function dashSortedSessions(){
  return sessionsForStats().slice().sort((a, b) => new Date(a.date) - new Date(b.date));
}
function dashAvg(list, fn){
  const vals = list.map(fn).filter(v => typeof v === 'number' && isFinite(v) && v > 0);
  return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null;
}
function dashFmt(v, digits = 0){
  if (v == null || !isFinite(v)) return '–';
  return v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// Veränderungs-Chip. Der Pfeil zeigt immer die Richtung, die Farbe die Wertung: ohne tone gilt
// "mehr ist besser" (▲ grün / ▼ rot, z. B. Volumen). Wo das nicht stimmt, gibt der Aufrufer
// 'good' | 'bad' | 'flat' vor — Körpergewicht: 'flat' (die App kennt kein Wunschgewicht),
// gegessene Kalorien: dashGoalTone().
function dashDeltaHTML(diff, label, tone){
  if (diff == null || !isFinite(diff) || label == null) return '';
  if (Math.abs(diff) < 1e-9) return `<span class="dash-delta dash-delta-flat">± 0</span>`;
  const up = diff > 0;
  const tri = up
    ? '<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M4 1l3 5H1z" fill="currentColor"/></svg>'
    : '<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M4 7L1 2h6z" fill="currentColor"/></svg>';
  const cls = { good: 'dash-delta-up', bad: 'dash-delta-down', flat: 'dash-delta-flat' }[tone || (up ? 'good' : 'bad')];
  return `<span class="dash-delta ${cls}">${tri}${label}</span>`;
}
// Wertung einer Veränderung gegenüber einem Tagesziel: näher dran = gut, weiter weg = schlecht.
// Bis 5 % neben dem Ziel gilt als erreicht. Ohne Ziel keine Wertung.
function dashGoalTone(cur, prev, goal){
  if (!goal || cur == null || prev == null) return 'flat';
  const off = Math.abs(cur - goal), offPrev = Math.abs(prev - goal);
  if (off <= goal * 0.05) return 'good';
  if (off === offPrev) return 'flat';
  return off < offPrev ? 'good' : 'bad';
}
function dashPctDelta(cur, prev){
  if (cur == null || prev == null || !prev) return { diff: null, label: null };
  const pct = Math.round((cur - prev) / prev * 100);
  return { diff: pct, label: `${Math.abs(pct)} %` };
}

// Mini-Linie mit Verlaufsfläche und gestrichelter Trendlinie (lineare Regression).
let dashSparkId = 0;
function dashSparkline(values, color, h = 44){
  const vals = values.filter(v => typeof v === 'number' && isFinite(v));
  if (vals.length < 2) return '<div class="dash-chart-empty">Noch zu wenig Daten</div>';
  const w = 150;
  const mn = Math.min(...vals), mx = Math.max(...vals), r = (mx - mn) || 1;
  const pts = vals.map((v, i) => [i * w / (vals.length - 1), h - 4 - (v - mn) / r * (h - 8)]);
  const d = 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L');
  const n = pts.length;
  const sx = pts.reduce((a, p) => a + p[0], 0), sy = pts.reduce((a, p) => a + p[1], 0);
  const sxy = pts.reduce((a, p) => a + p[0] * p[1], 0), sxx = pts.reduce((a, p) => a + p[0] * p[0], 0);
  const den = n * sxx - sx * sx;
  const m = den ? (n * sxy - sx * sy) / den : 0, b = (sy - m * sx) / n;
  const id = 'dashg' + (++dashSparkId);
  return `<svg class="dash-spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} L${w},${h} L0,${h} Z" fill="url(#${id})"/>
    ${n >= 3 ? `<line x1="0" y1="${b.toFixed(1)}" x2="${w}" y2="${(m * w + b).toFixed(1)}" class="dash-trend"/>` : ''}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>`;
}
// Mini-Linien für mehrere Reihen auf gemeinsamer Skala. rows = [{ [key]: Zahl|null }]; fehlt eine
// Reihe in einer Einheit, läuft ihre Linie zum nächsten vorhandenen Punkt weiter.
function dashSplitSparkline(rows, series, h = 44){
  const lines = series.map(s => ({ ...s, pts: rows.map((r, i) => [i, r[s.key]]).filter(p => p[1] != null) })).filter(s => s.pts.length >= 2);
  if (!lines.length) return '<div class="dash-chart-empty">Noch zu wenig Daten</div>';
  const w = 150, all = lines.flatMap(s => s.pts.map(p => p[1]));
  const mn = Math.min(...all), r = (Math.max(...all) - mn) || 1;
  return `<svg class="dash-spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${
    lines.map(s => `<path d="M${s.pts.map(([i, v]) => `${(i * w / (rows.length - 1)).toFixed(1)},${(h - 4 - (v - mn) / r * (h - 8)).toFixed(1)}`).join(' L')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')
  }</svg>`;
}
// Säulen: letzte Säule (= letztes Training) voll, die übrigen gedämpft.
function dashBars(values, color, h = 44){
  const vals = values.filter(v => typeof v === 'number' && isFinite(v));
  if (vals.length < 2) return '<div class="dash-chart-empty">Noch zu wenig Daten</div>';
  if (isSoftStyle()) return softBarsHTML(vals, h);
  const w = 150, mx = Math.max(...vals) || 1, bw = w / vals.length;
  return `<svg class="dash-spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${
    vals.map((v, i) => {
      const bh = Math.max(2, v / mx * h);
      return `<rect x="${(i * bw + bw * 0.16).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${color}" opacity="${i === vals.length - 1 ? 1 : .38}"/>`;
    }).join('')
  }</svg>`;
}
function dashDonut(segs, size = 112, stroke = 15, centerValue = '', centerLabel = ''){
  const tot = segs.reduce((a, s) => a + s.value, 0);
  if (!tot) return '';
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let off = 0;
  const gap = segs.length > 1 ? 3 : 0;
  const arcs = segs.map(s => {
    const L = s.value / tot * c;
    const out = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${Math.max(L - gap, 0.5).toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
    off += L;
    return out;
  }).join('');
  return `<svg class="dash-donut" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${arcs}
    <text x="50%" y="47%" text-anchor="middle" class="dash-donut-value">${centerValue}</text>
    <text x="50%" y="62%" text-anchor="middle" class="dash-donut-label">${centerLabel}</text></svg>`;
}

const DASH_CHEVRON = '<svg class="dash-chev" width="8" height="12" viewBox="0 0 8 12" aria-hidden="true"><path d="M2 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function dashTileHTML(t){
  return `<div class="dash-tile" id="${t.id}" role="button" tabindex="0">
    ${DASH_CHEVRON}
    <div class="dash-tile-text">
      <div class="dash-title">${t.title}<span class="dash-sub">${t.sub}</span></div>
      <div class="dash-value">${t.value}<span class="dash-unit">${t.unit}</span></div>
      ${t.delta || '<span class="dash-delta dash-delta-none"></span>'}
    </div>
    <div class="dash-chart">${t.chart}</div>
  </div>`;
}

function dashboardHeroHTML(){
  const now = Date.now();
  const last30 = dashSessionsBetween(now - 30 * DASH_DAY, now + DASH_DAY);
  const prev30 = dashSessionsBetween(now - 60 * DASH_DAY, now - 30 * DASH_DAY);
  const count = last30.length;
  const { diff, label } = dashPctDelta(count, prev30.length);
  const perWeek = count / (30 / 7);
  const streak = computeWeekStreak();
  const days = new Set(last30.map(s => { const d = new Date(s.date); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }));
  const strip = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * DASH_DAY);
    return `<span class="dash-day${days.has(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`) ? ' on' : ''}"></span>`;
  }).join('');
  return `<div class="dash-hero">
    <div class="dash-hero-top"><span class="dash-title">Letzte 30 Tage</span>${label ? dashDeltaHTML(diff, label + ' zum Vormonat') : ''}</div>
    <div class="dash-hero-nums">
      <div class="dash-value dash-hero-value">${count}<span class="dash-unit">${count === 1 ? 'Einheit' : 'Einheiten'}</span></div>
      <div class="dash-hero-small"><b>${dashFmt(perWeek, 1)}</b><span>pro Woche</span></div>
      <div class="dash-hero-small"><b>${streak} Wo.</b><span>Serie</span></div>
    </div>
    <div class="dash-strip">${strip}</div>
  </div>`;
}

function dashboardTiles(){
  const now = Date.now();
  const last30 = dashSessionsBetween(now - 30 * DASH_DAY, now + DASH_DAY);
  const prev30 = dashSessionsBetween(now - 60 * DASH_DAY, now - 30 * DASH_DAY);
  const sorted = dashSortedSessions();
  const tiles = [];

  // Bewegtes Gewicht: Ø pro Einheit (letzte 30 Tage), Verlauf der letzten 12 Einheiten mit
  // Ober- und Unterkörper als getrennten Linien (siehe volumeSplitPoint() in 08a)
  const volCur = dashAvg(last30, s => sessionVolumeKg(s));
  const volPrev = dashAvg(prev30, s => sessionVolumeKg(s));
  const vd = dashPctDelta(volCur, volPrev);
  tiles.push({
    id: 'cardWeightStats', title: 'Bewegtes Gewicht', sub: 'Ø / Einheit',
    value: dashFmt(volCur == null ? null : Math.round(volCur)), unit: 'kg',
    delta: dashDeltaHTML(vd.diff, vd.label),
    chart: dashSplitSparkline(sorted.map(volumeSplitPoint).filter(p => p.upper != null || p.lower != null).slice(-12), volumeHalfSeries()),
    go: () => goStatsChart('weight')
  });

  // Trainingszeit: Ø Minuten pro Einheit, Säulen der letzten 10 Einheiten
  const minOf = s => s.durationSec ? s.durationSec / 60 : null;
  const tCur = dashAvg(last30, minOf), tPrev = dashAvg(prev30, minOf);
  const tDiff = (tCur != null && tPrev != null) ? Math.round(tCur) - Math.round(tPrev) : null;
  tiles.push({
    id: 'cardTimeStats', title: 'Trainingszeit', sub: 'Ø / Einheit',
    value: dashFmt(tCur == null ? null : Math.round(tCur)), unit: 'min',
    delta: dashDeltaHTML(tDiff, tDiff == null ? null : `${Math.abs(tDiff)} min`),
    chart: dashBars(sorted.map(minOf).filter(v => v).slice(-10), cssVar('--accent')),
    go: () => goStatsChart('time')
  });

  // Kardio: Zeit der letzten 30 Tage + Minuten je Woche — eigene Seite mit Strecke/Schritte/kcal
  // (08g-stats-cardio.js). Nur, wenn es überhaupt Kardio-Einheiten gibt.
  const cardioTile = cardioDashboardTile(sorted, last30, prev30);
  if (cardioTile) tiles.push(cardioTile);

  // Strecke: nur, wenn außerhalb von Kardio eine Strecke erfasst wurde (Übungen mit "Strecke
  // erfassbar", z. B. Ausfallschritte) — reine Kardio-Strecken stehen in der Kardio-Kachel.
  // Gesamtsumme (inkl. Kardio) + Veränderung der letzten 30 Tage.
  const distTotal = sorted.reduce((a, s) => a + sessionDistanceKm(s), 0);
  if (distTotal > 0 && sorted.some(s => sessionNonCardioDistanceKm(s) > 0)){
    const dCur = last30.reduce((a, s) => a + sessionDistanceKm(s), 0);
    const dPrev = prev30.reduce((a, s) => a + sessionDistanceKm(s), 0);
    const dDiff = dCur - dPrev;
    const big = distTotal >= 1;
    tiles.push({
      id: 'cardDistanceStats', title: 'Strecke', sub: 'gesamt',
      value: big ? dashFmt(distTotal, distTotal >= 10 ? 1 : 2) : dashFmt(Math.round(distTotal * 1000)), unit: big ? 'km' : 'm',
      delta: (dCur || dPrev) ? dashDeltaHTML(dDiff, fmtDistanceKm(Math.abs(dDiff)) + ' / 30 T.') : '',
      chart: dashBars(sorted.map(s => sessionDistanceKm(s)).filter(v => v > 0).slice(-10), muscleGroupColor('Schultern')),
      go: () => goStatsChart('distance')
    });
  }

  // Körpergewicht: nur mit Einträgen
  const bwLog = Array.isArray(plan.bodyWeightLog) ? plan.bodyWeightLog.filter(e => e && typeof e.weight === 'number') : [];
  if (bwLog.length){
    const latest = bwLog[bwLog.length - 1];
    const ref = bwLog.slice().reverse().find(e => new Date(e.date).getTime() <= now - 30 * DASH_DAY) || bwLog[0];
    const bwDiff = Math.round((latest.weight - ref.weight) * 10) / 10;
    tiles.push({
      id: 'cardBodyWeight', title: 'Körpergewicht', sub: 'aktuell',
      value: dashFmt(latest.weight, 1), unit: 'kg',
      delta: ref === latest ? '' : dashDeltaHTML(bwDiff, `${formatGermanNumber(Math.abs(bwDiff))} kg`, 'flat'),
      chart: dashSparkline(bwLog.slice(-10).map(e => e.weight), isSoftStyle() ? cssVar('--accent') : muscleGroupColor('Schultern')),
      go: () => goBodyWeightChart()
    });
  }

  // Intensität: nur mit RPE-Erfassung
  if (rpeEnabled()){
    const rCur = avgRpeForSessions(last30), rPrev = avgRpeForSessions(prev30);
    const rDiff = (rCur != null && rPrev != null) ? Math.round((rCur - rPrev) * 10) / 10 : null;
    tiles.push({
      id: 'cardIntensityStats', title: 'Intensität', sub: 'Ø / Einheit',
      value: dashFmt(rCur, 1), unit: 'RPE',
      delta: dashDeltaHTML(rDiff, rDiff == null ? null : formatGermanNumber(Math.abs(rDiff))),
      chart: dashSparkline(sorted.map(s => avgRpeForSessions([s])).filter(v => v != null).slice(-10), cssVar('--accent-2')),
      go: () => goIntensityStats()
    });
  }

  // Kalorien: nur mit kcal-Schätzung
  if (kcalEstimateEnabled()){
    const kCur = dashAvg(last30, s => estimateSessionKcal(s)), kPrev = dashAvg(prev30, s => estimateSessionKcal(s));
    const kd = dashPctDelta(kCur, kPrev);
    tiles.push({
      id: 'cardKcalStats', title: 'Kalorien', sub: 'Ø / Einheit',
      value: dashFmt(kCur == null ? null : Math.round(kCur)), unit: 'kcal',
      delta: dashDeltaHTML(kd.diff, kd.label),
      chart: plan.bodyWeight
        ? dashBars(sorted.map(s => estimateSessionKcal(s)).filter(v => v > 0).slice(-10), cssVar('--carbs'))
        : '<div class="dash-chart-empty">Körpergewicht eintragen</div>',
      go: () => goKcalStats()
    });
  }
  return tiles;
}

function dashboardMuscleHTML(){
  const counts = computeMuscleGroupSetCounts(30);
  const total = Object.values(counts).reduce((a, v) => a + v, 0);
  const groups = MUSCLE_GROUP_ORDER.filter(g => g !== 'Kardio' && counts[g])
    .sort((a, b) => counts[b] - counts[a]);
  const body = !total
    ? '<div class="dash-chart-empty" style="padding:18px 0;">Keine Sätze in den letzten 30 Tagen</div>'
    : `<div class="dash-muscle-body">
        ${dashDonut(groups.map(g => ({ value: counts[g], color: muscleGroupColor(g) })), 112, 15,
          `${Math.round(counts[groups[0]] / total * 100)}%`, groups[0])}
        <div class="dash-legend">${groups.map(g => `
          <div class="dash-legend-row"><span class="dash-dot" style="background:${muscleGroupColor(g)}"></span><span class="dash-legend-name">${g}</span><span class="dash-legend-pct">${Math.round(counts[g] / total * 100)} %</span></div>`).join('')}
        </div>
      </div>`;
  return `<div class="dash-tile dash-wide dash-muscle" id="cardMuscleBalance" role="button" tabindex="0">
    ${DASH_CHEVRON}
    <div class="dash-title">Muskelbalance<span class="dash-sub">letzte 30 Tage</span></div>
    ${body}
  </div>`;
}

// Kachel-Raster: Gewicht + Zeit, dann Muskelbalance (breit), dann die übrigen Kacheln.
// Eine allein stehende letzte Kachel wird breit dargestellt.
function dashboardGridHTML(tiles){
  const first = tiles.slice(0, 2), rest = tiles.slice(2);
  const block = (list) => list.map((t, i) => {
    const alone = list.length % 2 === 1 && i === list.length - 1;
    return alone ? dashTileHTML(t).replace('class="dash-tile"', 'class="dash-tile dash-wide dash-tile-row"') : dashTileHTML(t);
  }).join('');
  return `<div class="dash-grid">${block(first)}${dashboardMuscleHTML()}${block(rest)}</div>`;
}

// Übungen: die drei zuletzt trainierten mit Mini-Verlauf; "Rekord", wenn die letzte Einheit
// das bisherige Bestgewicht übertroffen hat. Darunter klappt "Alle Übungen" die bisherige
// Liste nach Muskelgruppen auf.
function dashExerciseRowHTML(name){
  const hist = exerciseHistory(name);
  if (!hist.length) return '';
  const last = hist[hist.length - 1];
  const planEx = plan.exercises.find(e => e.name === name);
  const color = muscleGroupColor((planEx && planEx.muscleGroup) || 'Sonstige');
  let meta, series, isPR = false;
  if (last.isTime){
    meta = `${fmtSec(last.maxSeconds)} · ${hist.length} ${hist.length === 1 ? 'Einheit' : 'Einheiten'}`;
    series = hist.map(h => h.maxSeconds);
    const before = hist.slice(0, -1).filter(h => !h.deload).map(h => h.maxSeconds);
    isPR = !last.deload && before.length > 0 && last.maxSeconds > Math.max(...before);
  } else {
    meta = `${formatGermanNumber(last.maxWeight)} kg · ${hist.length} ${hist.length === 1 ? 'Einheit' : 'Einheiten'}`;
    series = hist.map(h => h.maxWeight);
    const before = hist.slice(0, -1).filter(h => !h.deload).map(h => h.maxWeight);
    isPR = !last.deload && before.length > 0 && last.maxWeight > Math.max(...before);
  }
  return `<div class="dash-ex-row progress-row" data-name="${escapeHtmlAttr(name)}" role="button" tabindex="0">
    <div class="dash-ex-text">
      <div class="dash-ex-name">${exerciseNameHTML(name)}${isPR ? '<span class="dash-pr">Rekord</span>' : ''}</div>
      <div class="dash-ex-meta">${meta}${last.deload ? ' · Deload' : ''}</div>
    </div>
    <div class="dash-ex-spark">${series.length >= 2 ? dashSparkline(series.slice(-8), color, 26).replace(/<path d="[^"]*" fill="url[^>]*>/, '').replace(/<line[^>]*class="dash-trend"\/>/, '') : ''}</div>
  </div>`;
}
function escapeHtmlAttr(s){
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
function dashRecentExerciseNames(limit){
  const seen = [];
  const sorted = dashSortedSessions().reverse();
  for (const s of sorted){
    for (const e of s.entries){
      if (!seen.includes(e.name) && exerciseHistory(e.name).length) seen.push(e.name);
      if (seen.length >= limit) return seen;
    }
  }
  return seen;
}
