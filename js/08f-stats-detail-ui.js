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
