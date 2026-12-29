// Gemeinsame Bausteine für die Statistik-Detailseiten (Bewegtes Gewicht, Trainingszeit,
// Strecke, Intensität, Kalorien, Körpergewicht, Muskelbalance) — gleiche Optik wie das
// Dashboard (08d): Kopfzeile mit Titel, Kennzahl-Karte oben, Zeitraum-Umschalter, Diagramme
// in Karten (immer offen statt eingeklappt), Säulen/Balken statt nackter Zahlenlisten.
// Die Zeitraum-Knöpfe behalten die Klasse .period-btn (data-period), damit die bestehende
// Verkabelung der Seiten unverändert greift.

// Einheitlicher Seitenkopf der ganzen App: Pfeil links, Titel daneben. backId nur, wo mehrere
// Module eigene Knopf-Ids verwenden (Essenstracker).
function sdHeaderHTML(title, backId){
  return `<div class="sd-head">
    <button class="back-btn-icon" id="${backId || 'btnBack'}" aria-label="Zurück"><img src="${ICON_BACK_ARROW}" alt=""></button>
    <h2 class="sd-title">${title}</h2>
  </div>`;
}

// value/unit groß, label darüber, delta als Chip, smalls = [{ v, l }] rechts daneben.
function sdHeroHTML({ label, value, unit, delta, smalls, chip }){
  return `<div class="dash-hero sd-hero">
    <div class="dash-hero-top"><span class="dash-title">${label}</span>${delta || ''}</div>
    <div class="dash-hero-nums">
      <div class="dash-value dash-hero-value">${value}<span class="dash-unit">${unit || ''}</span></div>
      ${(smalls || []).map(s => `<div class="dash-hero-small"><b>${s.v}</b><span>${s.l}</span></div>`).join('')}
    </div>
    ${chip ? `<div class="sd-hero-chip">${chip}</div>` : ''}
  </div>`;
}

// Hält alle Kennzahlen der Kopfkarte in EINER Reihe: Die große Zahl wird nur so weit kleiner,
// dass die Nebenwerte daneben passen. Reicht auch das nicht, bricht die Reihe wie bisher um.
const SD_HERO_MIN_PX = 20;
function sdFitHero(hero){
  const nums = hero && hero.querySelector('.dash-hero-nums');
  const value = nums && nums.querySelector('.dash-hero-value');
  if (!value) return;
  nums.classList.add('is-row');
  let px = parseFloat(getComputedStyle(value).fontSize);
  while (nums.scrollWidth > nums.clientWidth && px > SD_HERO_MIN_PX) value.style.fontSize = `${--px}px`;
  if (nums.scrollWidth > nums.clientWidth){ nums.classList.remove('is-row'); value.style.fontSize = ''; }
}

function sdPeriodHTML(labels, current){
  return `<div class="sd-seg">${Object.keys(labels).map(p =>
    `<button class="period-btn sd-seg-btn ${current === p ? 'active' : ''}" data-period="${p}" type="button">${labels[p]}</button>`).join('')}</div>`;
}

function sdCardHTML(title, sub, body, extraHead){
  return `<div class="sd-card">
    <div class="sd-card-head"><div class="dash-title">${title}${sub ? `<span class="dash-sub">${sub}</span>` : ''}</div>${extraHead || ''}</div>
    ${body}
  </div>`;
}

// Säulendiagramm: Wert klein über jeder Säule, letzte Säule kräftig, die übrigen gedämpft.
function sdBarsHTML(points, color, fmt){
  const f = fmt || (v => Math.round(v).toLocaleString('de-DE'));
  const pts = points.filter(p => p && typeof p.value === 'number');
  if (!pts.length) return '<div class="dash-chart-empty">Noch keine Daten</div>';
  const max = Math.max(...pts.map(p => p.value), 1);
  const thin = pts.length > 8;
  return `<div class="sd-bars">${pts.map((p, i) => {
    const last = i === pts.length - 1;
    const h = p.value > 0 ? Math.max(3, p.value / max * 100) : 0;
    const showLbl = !thin || i % 2 === (pts.length - 1) % 2;
    return `<div class="sd-bar-col">
      <span class="sd-bar-val${last ? ' last' : ''}">${p.value > 0 ? f(p.value) : ''}</span>
      <div class="sd-bar-area"><div class="sd-bar" style="height:${h.toFixed(1)}%;background:${color};opacity:${last ? 1 : .42}"></div></div>
      <span class="sd-bar-lbl">${showLbl ? (p.label || '') : ''}</span>
    </div>`;
  }).join('')}</div>`;
}

// Waagerechte Balkenliste: rows = [{ label, value, text, color }], Breite relativ zu max
// (oder zu [min, max], z. B. RPE-Skala).
function sdHBarsHTML(rows, opts){
  const o = opts || {};
  const max = o.max != null ? o.max : Math.max(...rows.map(r => r.value), 1);
  const min = o.min || 0;
  return `<div class="sd-hbars">${rows.map(r => {
    const pct = Math.max(2, Math.min(100, (r.value - min) / ((max - min) || 1) * 100));
    return `<div class="sd-hbar-row">
      <span class="sd-hbar-label">${r.label}</span>
      <div class="sd-hbar-track"><div class="sd-hbar" style="width:${pct.toFixed(1)}%;background:${r.color}"></div></div>
      <span class="sd-hbar-val">${r.text}</span>
    </div>`;
  }).join('')}</div>`;
}

// Zwei bis vier kleine Kennzahlen nebeneinander (z. B. kcal pro Minute je Trainingsart).
function sdStatGridHTML(cells){
  return `<div class="sd-stat-grid">${cells.map(c =>
    `<div class="sd-stat"><b>${c.v}</b><span>${c.l}</span></div>`).join('')}</div>`;
}

// Einheiten im gleich langen Zeitraum DAVOR (für den Vergleichs-Chip); null bei "Insgesamt".
function sdPrevPeriodSessions(days){
  if (!days) return null;
  const now = Date.now();
  return sessionsForStats().filter(s => {
    const t = new Date(s.date).getTime();
    return t >= now - 2 * days * 86400000 && t < now - days * 86400000;
  });
}
function sdPeriodSessions(days){
  const cutoff = days ? Date.now() - days * 86400000 : null;
  return sessionsForStats().filter(s => !cutoff || new Date(s.date).getTime() >= cutoff);
}
const SD_PREV_LABEL = { 7: 'zur Vorwoche', 30: 'zum Vormonat', 90: 'zum Vorquartal', 365: 'zum Vorjahr' };

// Liniendiagramm in voller Kartenbreite (siehe opts.fit in buildLineChart()).
function sdLineChart(points, color, fmt, yMin){
  return buildLineChart(points, color, fmt, yMin, { fit: true });
}

// "Bewegtes Gewicht": Ober- und Unterkörper als zwei Linien auf einer gemeinsamen Skala, je mit
// gestrichelter Trendlinie in der eigenen Farbe. Legende mit dem jeweils letzten Wert darüber.
// Antippen einer Einheit zeigt Datum und beide Werte — die Tap-Fläche ist die ganze Spalte und
// nutzt dieselben Klassen wie buildLineChart(), damit wireLineCharts() unverändert greift.
function sdVolumeSplitChart(sessionList){
  const all = sessionList.slice().sort((a, b) => new Date(a.date) - new Date(b.date)).map(volumeSplitPoint);
  const rows = all.filter(r => r.upper != null || r.lower != null);
  if (rows.length < 2) return buildLineChart(rows.map(r => ({ label: '', value: 0 })), '');

  const kg = v => Math.round(v).toLocaleString('de-DE') + ' kg';
  const h = 176, padL = 10, padR = 10, padT = 14, padB = 24;
  const baseW = Math.max(280, Math.min(CHART_BASE_W, (app.clientWidth || 360) - 58));
  const wideW = padL + padR + WIDE_POINT_GAP * baseW / CHART_BASE_W * (rows.length - 1);
  const isWide = wideW > baseW, w = isWide ? wideW : baseW;
  const innerW = w - padL - padR, innerH = h - padT - padB, step = innerW / (rows.length - 1);

  const series = volumeHalfSeries()
    .map(s => ({ ...s, pts: rows.map((r, i) => ({ i, v: r[s.key], deload: r.deload })).filter(p => p.v != null) }))
    .filter(s => s.pts.length);
  const vals = series.flatMap(s => s.pts.map(p => p.v));
  const minV = Math.min(...vals) * 0.85, range = (Math.max(...vals) - minV) || 1;
  const X = i => padL + step * i, Y = v => padT + innerH - (v - minV) / range * innerH;

  const trend = s => {
    const n = s.pts.length;
    if (n < 3) return '';
    const mx = s.pts.reduce((a, p) => a + p.i, 0) / n, my = s.pts.reduce((a, p) => a + p.v, 0) / n;
    const m = s.pts.reduce((a, p) => a + (p.i - mx) * (p.v - my), 0) / s.pts.reduce((a, p) => a + (p.i - mx) ** 2, 0);
    const a = s.pts[0].i, b = s.pts[n - 1].i;
    return `<line class="chart-trend" style="stroke:${s.color};" x1="${X(a).toFixed(1)}" y1="${Y(my + m * (a - mx)).toFixed(1)}" x2="${X(b).toFixed(1)}" y2="${Y(my + m * (b - mx)).toFixed(1)}"/>`;
  };
  const lines = series.map(s => trend(s)
    + `<path d="M${s.pts.map(p => `${X(p.i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' L')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`
    + s.pts.map(p => `<circle cx="${X(p.i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3.5" ${p.deload ? `fill="var(--surface)" stroke="${s.color}" stroke-width="1.8"` : `fill="${s.color}"`}/>`).join('')).join('');

  const hits = rows.map((r, i) =>
    `<rect class="chart-dot" data-dot="${i}" x="${Math.max(0, X(i) - step / 2).toFixed(1)}" y="0" width="${step.toFixed(1)}" height="${h}" fill="transparent"/>`).join('');
  const tips = rows.map((r, i) => {
    const lns = volumeHalfSeries().filter(s => r.raw[s.key] > 0);
    const boxW = 168, boxH = 21 + lns.length * 14;
    // Neben die Spalte statt darüber, damit die Punkte selbst sichtbar bleiben.
    const bx = X(i) + 10 + boxW <= w - 2 ? X(i) + 10 : Math.max(2, X(i) - 10 - boxW);
    const date = new Date(r.date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + (r.deload ? ' · Deload' : '');
    return `<g class="chart-tt" data-tt="${i}" style="display:none; pointer-events:none;">
      <line class="chart-axis" x1="${X(i).toFixed(1)}" y1="${padT}" x2="${X(i).toFixed(1)}" y2="${padT + innerH}"/>
      <rect x="${bx.toFixed(1)}" y="2" width="${boxW}" height="${boxH}" rx="6" class="chart-tt-bg"/>
      <text x="${(bx + 9).toFixed(1)}" y="15" class="chart-tt-date">${date}</text>
      ${lns.map((s, k) => `<line x1="${(bx + 9).toFixed(1)}" x2="${(bx + 17).toFixed(1)}" y1="${26 + k * 14}" y2="${26 + k * 14}" stroke="${s.color}" stroke-width="2.5"/>
      <text x="${(bx + 22).toFixed(1)}" y="${29 + k * 14}" class="chart-tt-date">${s.name}</text>
      <text x="${(bx + boxW - 9).toFixed(1)}" y="${29.5 + k * 14}" text-anchor="end" class="chart-tt-value" style="fill:var(--text);">${kg(r.raw[s.key])}</text>`).join('')}
    </g>`;
  }).join('');

  const last = rows.length - 1, everyN = Math.max(1, Math.ceil(rows.length / (isWide ? 10 : 6)));
  const labels = rows.map((r, i) => (i === last || (i % everyN === 0 && X(last) - X(i) >= 64))
    ? `<text class="chart-label" x="${X(i).toFixed(1)}" y="${h - 6}" text-anchor="${i === 0 ? 'start' : i === last ? 'end' : 'middle'}">${shortDate(r.date)}</text>` : '').join('');
  const grid = [0.33, 0.66].map(f => `<line class="chart-grid" x1="${padL}" y1="${(padT + innerH * f).toFixed(1)}" x2="${w - padR}" y2="${(padT + innerH * f).toFixed(1)}"/>`).join('');

  const svg = `<svg viewBox="0 0 ${w} ${h}" width="${isWide ? w : '100%'}" height="${h}" role="img" aria-label="Verlauf von ${series.map(s => s.name).join(' und ')}, Einheit antippen für Details" data-wide="${isWide ? '1' : '0'}">
    ${grid}<line class="chart-axis" x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}"/>
    ${lines}${labels}${hits}${tips}
  </svg>`;
  const legend = `<div class="sd-split-legend">${series.map(s =>
    `<div><span class="sd-split-name"><i style="background:${s.color}"></i>${s.name}</span><b>${kg(s.pts[s.pts.length - 1].v)}</b></div>`).join('')}</div>`;
  const notes = [];
  if (all.some(r => ['upper', 'lower'].some(k => r.raw[k] > 0 && r[k] == null))) notes.push('Körperhälften mit weniger als 20 % Anteil an einer Einheit haben keinen eigenen Punkt.');
  if (all.some(r => r.raw.other > 0)) notes.push('Übungen ohne Muskelgruppe fehlen in den Linien.');
  return legend + (isWide ? `<div class="line-chart-scroll">${svg}</div>` : svg)
    + (notes.length ? `<div class="sd-split-note">${notes.join(' ')}</div>` : '');
}
