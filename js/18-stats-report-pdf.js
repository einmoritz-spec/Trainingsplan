/* =========================================================================================
   STATISTIK-BERICHT ALS PDF
   Button „Als PDF exportieren“ auf der Statistikseite → Zeitraum wählen (Woche, Monat,
   Insgesamt, Eigener) → mehrseitiger Bericht im Stil eines professionellen Reports:
   Deckblatt mit Kennzahlen und Vergleich zur Vorperiode, Aktivität, bewegtes Gewicht,
   Muskelbalance, Rhythmus, Rekorde, Top-Übungen, Körpergewicht, Ernährung und ein
   Protokoll aller Einheiten. Gezeichnet mit jsPDF-Bordmitteln (Helvetica, WinAnsi).
   ========================================================================================= */

let reportPickerState = { kind: 'month', offset: 0, from: null, to: null };

const RP_MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];

function rpDayStart(d){ const x = new Date(d); x.setHours(0,0,0,0); return x; }
function rpDayEnd(d){ const x = new Date(d); x.setHours(23,59,59,999); return x; }
function rpAddDays(d, n){ const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function rpDaysBetween(a, b){ return Math.round((rpDayStart(b) - rpDayStart(a)) / 86400000) + 1; }
function rpFmtDate(d, withYear){ return d.toLocaleDateString('de-DE', withYear === false ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); }
function rpFmtDateNum(d){ return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
function rpISO(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function rpIsoWeek(d){
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}
function rpMonday(d){ const x = rpDayStart(d); const wd = (x.getDay() + 6) % 7; return rpAddDays(x, -wd); }

function rpAllSessions(){ return (typeof sessions !== 'undefined' ? sessions : []).slice().sort((a, b) => new Date(a.date) - new Date(b.date)); }

// Zeitraum aus der Auswahl: { from, to, title, sub, file, prevFrom, prevTo }
function reportRange(sel){
  const today = rpDayStart(new Date());
  if (sel.kind === 'week'){
    const from = rpAddDays(rpMonday(today), -7 * sel.offset);
    const to = rpAddDays(from, 6);
    return { from, to, title: `KW ${rpIsoWeek(from)} · ${from.getFullYear()}`, sub: `${rpFmtDate(from, false)} – ${rpFmtDate(to)}`,
      kindLabel: 'Wochenbericht', file: `KW${String(rpIsoWeek(from)).padStart(2,'0')}-${from.getFullYear()}`,
      prevFrom: rpAddDays(from, -7), prevTo: rpAddDays(from, -1), prevPhrase: 'im Vergleich zur Vorwoche' };
  }
  if (sel.kind === 'month'){
    const from = new Date(today.getFullYear(), today.getMonth() - sel.offset, 1);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 0);
    return { from, to, title: `${RP_MONTHS[from.getMonth()]} ${from.getFullYear()}`, sub: `${rpFmtDate(from, false)} – ${rpFmtDate(to)}`,
      kindLabel: 'Monatsbericht', file: `${from.getFullYear()}-${String(from.getMonth()+1).padStart(2,'0')}`,
      prevFrom: new Date(from.getFullYear(), from.getMonth() - 1, 1), prevTo: rpAddDays(from, -1), prevPhrase: 'im Vergleich zum Vormonat' };
  }
  if (sel.kind === 'custom'){
    let from = sel.from ? rpDayStart(sel.from) : rpAddDays(today, -29);
    let to = sel.to ? rpDayStart(sel.to) : today;
    if (to < from){ const t = from; from = to; to = t; }
    const len = rpDaysBetween(from, to);
    return { from, to, title: `${rpFmtDate(from, from.getFullYear() !== to.getFullYear())} – ${rpFmtDate(to)}`, sub: `${len} ${len === 1 ? 'Tag' : 'Tage'}`,
      kindLabel: 'Trainingsbericht', file: `${rpISO(from)}_${rpISO(to)}`,
      prevFrom: rpAddDays(from, -len), prevTo: rpAddDays(from, -1), prevPhrase: 'im Vergleich zum Zeitraum davor' };
  }
  const all = rpAllSessions();
  const from = all.length ? rpDayStart(new Date(all[0].date)) : today;
  return { from, to: today, title: 'Gesamter Zeitraum', sub: `seit ${rpFmtDate(from)}`,
    kindLabel: 'Gesamtbericht', file: 'gesamt', prevFrom: null, prevTo: null, prevPhrase: null };
}

// Läuft der Zeitraum noch (z. B. aktueller Monat), wird nur die bereits vergangene Spanne
// betrachtet und mit derselben Anzahl Tage der Vorperiode verglichen.
function rpFinalizeRange(R){
  const today = rpDayStart(new Date());
  R.toEff = R.to > today ? today : R.to;
  if (R.prevFrom){
    const len = rpDaysBetween(R.from, R.toEff);
    const full = rpDaysBetween(R.from, R.to);
    if (len < full){
      R.prevTo = rpAddDays(R.prevFrom, len - 1);
      R.prevPhrase = `ggü. ${rpFmtDate(R.prevFrom, false)} – ${rpFmtDate(R.prevTo, false)}`;
    }
  }
  return R;
}

function rpSessionsIn(from, to){
  if (!from || !to) return [];
  const a = rpDayStart(from), b = rpDayEnd(to);
  return sessionsForStats(rpAllSessions()).filter(s => { const d = new Date(s.date); return d >= a && d <= b; });
}

function rpSetsOf(s){ return s.entries.reduce((a, e) => a + (e.sets || []).filter(st => (st.reps > 0) || (st.seconds > 0) || (st.distance > 0)).length, 0); }

// ---------------------------------------------------------------------------------------
// Auswahl-Popup
// ---------------------------------------------------------------------------------------
function openStatsReportPicker(){
  const existing = document.getElementById('reportPickerOverlay');
  if (existing) existing.remove();
  const st = reportPickerState;
  if (!st.from){ st.from = rpAddDays(rpDayStart(new Date()), -29); st.to = rpDayStart(new Date()); }

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'reportPickerOverlay';
  document.body.appendChild(overlay);
  pushOverlayState(remove);
  function remove(){ const el = document.getElementById('reportPickerOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };

  const kinds = { week: 'Woche', month: 'Monat', total: 'Gesamt', custom: 'Eigener' };
  const chevron = dir => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${dir < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}"/></svg>`;

  function render(){
    const r = reportRange(st);
    const list = rpSessionsIn(r.from, r.to);
    const sec = list.reduce((a, s) => a + (s.durationSec || 0), 0);
    const canStep = st.kind === 'week' || st.kind === 'month';
    const rangeHTML = st.kind === 'custom' ? `
      <div class="rp-dates">
        <label class="rp-date"><span>Von</span><input type="date" id="rpFrom" value="${rpISO(r.from)}" max="${rpISO(new Date())}"></label>
        <label class="rp-date"><span>Bis</span><input type="date" id="rpTo" value="${rpISO(r.to)}" max="${rpISO(new Date())}"></label>
      </div>` : `
      <div class="rp-range">
        ${canStep ? `<button type="button" class="rp-step" id="rpPrev" aria-label="Früher">${chevron(-1)}</button>` : ''}
        <div class="rp-range-mid"><b>${esc(r.title)}</b><span>${esc(r.sub)}</span></div>
        ${canStep ? `<button type="button" class="rp-step" id="rpNext" aria-label="Später" ${st.offset <= 0 ? 'disabled' : ''}>${chevron(1)}</button>` : ''}
      </div>`;
    overlay.innerHTML = `
      <div class="add-exercise-modal rp-modal">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">Bericht exportieren</div>
          <button class="add-exercise-modal-close" id="rpClose" aria-label="Schließen">✕</button>
        </div>
        <div class="add-exercise-modal-body">
          <div class="sd-seg rp-seg">${Object.keys(kinds).map(k => `<button type="button" class="period-btn sd-seg-btn ${st.kind === k ? 'active' : ''}" data-rpkind="${k}">${kinds[k]}</button>`).join('')}</div>
          ${rangeHTML}
          <div class="rp-preview">
            <div><b>${list.length}</b><span>${list.length === 1 ? 'Einheit' : 'Einheiten'}</span></div>
            <div><b>${sec ? fmtDuration(sec) : '–'}</b><span>Trainingszeit</span></div>
            <div><b>${rpFmtKg(list.reduce((a, s) => a + sessionVolumeKg(s), 0))}</b><span>bewegt</span></div>
          </div>
        </div>
        <div class="pop-actions">
          <button class="btn btn-ghost" id="rpCancel" type="button">Abbrechen</button>
          <button class="btn btn-primary" id="rpGo" type="button" ${list.length ? '' : 'disabled'}>PDF erstellen</button>
        </div>
      </div>`;
    document.getElementById('rpClose').onclick = close;
    document.getElementById('rpCancel').onclick = close;
    overlay.querySelectorAll('[data-rpkind]').forEach(b => b.onclick = () => { st.kind = b.dataset.rpkind; st.offset = 0; render(); });
    const prev = document.getElementById('rpPrev'), next = document.getElementById('rpNext');
    if (prev) prev.onclick = () => { st.offset++; render(); };
    if (next) next.onclick = () => { if (st.offset > 0){ st.offset--; render(); } };
    const f = document.getElementById('rpFrom'), t = document.getElementById('rpTo');
    if (f) f.onchange = () => { if (f.value){ st.from = new Date(f.value + 'T00:00'); render(); } };
    if (t) t.onchange = () => { if (t.value){ st.to = new Date(t.value + 'T00:00'); render(); } };
    document.getElementById('rpGo').onclick = async () => {
      const btn = document.getElementById('rpGo');
      btn.disabled = true; btn.textContent = 'Wird erstellt…';
      const ok = await exportStatsReportPdf(reportRange(st));
      if (ok) close(); else { btn.disabled = false; btn.textContent = 'PDF erstellen'; }
    };
  }
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  render();
}

function rpFmtKg(kg){
  if (!(kg > 0)) return '–';
  if (kg >= 10000) return (kg / 1000).toLocaleString('de-DE', { maximumFractionDigits: kg >= 100000 ? 0 : 1 }) + ' t';
  return Math.round(kg).toLocaleString('de-DE') + ' kg';
}

// ---------------------------------------------------------------------------------------
// Datenaufbereitung
// ---------------------------------------------------------------------------------------
function rpMetrics(list, from, to){
  const days = from && to ? rpDaysBetween(from, to) : 0;
  const sec = list.reduce((a, s) => a + (s.durationSec || 0), 0);
  const vol = list.reduce((a, s) => a + sessionVolumeKg(s), 0);
  const sets = list.reduce((a, s) => a + rpSetsOf(s), 0);
  const trainDays = new Set(list.map(s => rpISO(new Date(s.date)))).size;
  const km = list.reduce((a, s) => a + sessionDistanceKm(s), 0);
  const kcalList = list.map(s => estimateSessionKcal(s)).filter(v => v != null);
  const rpes = [];
  list.forEach(s => s.entries.forEach(e => (e.sets || []).forEach(st => { if (typeof st.rpe === 'number' && st.rpe > 0) rpes.push(st.rpe); })));
  return {
    count: list.length, sec, vol, sets, trainDays, km, days,
    avgSec: list.length ? sec / list.length : 0,
    perWeek: days ? list.length / (days / 7) : 0,
    kcal: kcalList.length ? kcalList.reduce((a, b) => a + b, 0) : null,
    rpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
  };
}

function rpBuckets(from, to){
  const days = rpDaysBetween(from, to);
  const out = [];
  if (days <= 31){
    for (let d = rpDayStart(from); d <= to; d = rpAddDays(d, 1)){
      out.push({ from: d, to: rpDayEnd(d), label: days <= 7 ? d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') : String(d.getDate()) });
    }
    return { unit: 'Tag', list: out };
  }
  if (days <= 190){
    for (let d = rpMonday(from); d <= to; d = rpAddDays(d, 7)){
      out.push({ from: d, to: rpDayEnd(rpAddDays(d, 6)), label: 'KW ' + rpIsoWeek(d) });
    }
    return { unit: 'Woche', list: out };
  }
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)){
    out.push({ from: d, to: rpDayEnd(new Date(d.getFullYear(), d.getMonth() + 1, 0)), label: MONTH_SHORT_NAMES[d.getMonth()] + (d.getMonth() === 0 ? ' ' + String(d.getFullYear()).slice(2) : '') });
  }
  return { unit: 'Monat', list: out };
}

function rpExerciseStats(list, before){
  const map = {};
  list.forEach(s => s.entries.forEach(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    const key = e.name;
    const m = map[key] || (map[key] = { name: key, group: (planEx && planEx.muscleGroup) || 'Sonstige', isTime: e.type === 'time', sessions: 0, sets: 0, vol: 0, best: 0, bestDate: null, series: [] });
    m.sessions++;
    let maxW = 0, maxS = 0;
    (e.sets || []).forEach(st => {
      if ((st.reps > 0) || (st.seconds > 0) || (st.distance > 0)) m.sets++;
      m.vol += setVolumeKg(planEx, st.reps, st.weight) || 0;
      if (typeof st.weight === 'number' && st.weight > maxW && st.reps > 0) maxW = st.weight;
      if (typeof st.seconds === 'number' && st.seconds > maxS) maxS = st.seconds;
    });
    const v = m.isTime ? maxS : maxW;
    m.series.push(v);
    if (!s.deloadUsed && v > m.best){ m.best = v; m.bestDate = new Date(s.date); }
  }));
  // Bestwert vor dem Zeitraum (ohne Deload) → Rekorde im Zeitraum
  const prevBest = {};
  sessionsForRecords(before).forEach(s => s.entries.forEach(e => {
    let v = 0;
    (e.sets || []).forEach(st => {
      if (e.type === 'time'){ if (st.seconds > v) v = st.seconds; }
      else if (typeof st.weight === 'number' && st.reps > 0 && st.weight > v) v = st.weight;
    });
    if (v > (prevBest[e.name] || 0)) prevBest[e.name] = v;
  }));
  return Object.values(map).map(m => ({ ...m, prev: prevBest[m.name] || 0 }));
}

// ---------------------------------------------------------------------------------------
// Zeichen-Helfer
// ---------------------------------------------------------------------------------------
const RP_INK = [24, 26, 33], RP_SUB = [112, 117, 128], RP_FAINT = [160, 165, 175], RP_HAIR = [226, 229, 234], RP_PANEL = [246, 247, 249];
const RP_GOLD = [196, 160, 52], RP_UP = [46, 150, 98], RP_DOWN = [208, 84, 72];
function rpRgb(hex){ return hexToRgbArr(hex); }
function rpTint(rgb, t){ return rgb.map(c => Math.round(c + (255 - c) * t)); }
const rpT = (s) => pdfSafeText(s);

function rpText(doc, str, x, y, opt){
  const o = opt || {};
  doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
  doc.setFontSize(o.size || 9);
  doc.setTextColor(...(o.color || RP_INK));
  if (o.space) doc.setCharSpace(o.space);
  doc.text(Array.isArray(str) ? str.map(rpT) : rpT(str), x, y, o.align ? { align: o.align, maxWidth: o.maxWidth } : (o.maxWidth ? { maxWidth: o.maxWidth } : undefined));
  if (o.space) doc.setCharSpace(0);
}
function rpFitText(doc, str, maxW, size, bold){
  doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
  let s = rpT(str);
  if (doc.getTextWidth(s) <= maxW) return s;
  while (s.length > 1 && doc.getTextWidth(s + '…') > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}
function rpDelta(doc, cur, prev, x, y, opt){
  const o = opt || {};
  if (prev == null || !(prev > 0) || cur == null) return;
  const pct = (cur - prev) / prev * 100;
  if (!isFinite(pct)) return;
  const r = Math.round(pct);
  const up = r > 0, flat = r === 0;
  const col = flat ? RP_FAINT : ((up !== !!o.invert) ? RP_UP : RP_DOWN);
  doc.setFillColor(...col);
  if (!flat){
    if (up) doc.triangle(x, y - 0.4, x + 2.4, y - 0.4, x + 1.2, y - 2.4, 'F');
    else doc.triangle(x, y - 2.4, x + 2.4, y - 2.4, x + 1.2, y - 0.4, 'F');
  }
  rpText(doc, `${flat ? '±0' : (up ? '+' : '') + r} %${o.label ? '  ' + o.label : ''}`, x + (flat ? 0 : 3.4), y, { size: 7, color: col, bold: true });
}

function rpSectionTitle(ctx, title, sub){
  const { doc, mx } = ctx;
  doc.setFillColor(...RP_GOLD); doc.rect(mx, ctx.y - 3.6, 1.1, 4.6, 'F');
  rpText(doc, title, mx + 3.6, ctx.y, { bold: true, size: 12.5 });
  if (sub){
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5);
    rpText(doc, sub, mx + 3.6 + doc.getTextWidth(rpT(title)) + 3, ctx.y, { size: 8.5, color: RP_SUB });
  }
  ctx.y += 6;
}

function rpPanel(doc, x, y, w, h, fill){
  doc.setFillColor(...(fill || RP_PANEL));
  doc.roundedRect(x, y, w, h, 2.2, 2.2, 'F');
}

function rpBarChart(doc, x, y, w, h, items, color, fmt, opt){
  const o = opt || {};
  const n = items.length;
  if (!n) return;
  const maxV = Math.max(...items.map(i => i.value), o.goal || 0, 0) || 1;
  const nice = rpNiceMax(maxV);
  const labelW = 10, padB = 6, chartX = x + labelW, chartW = w - labelW, chartH = h - padB;
  doc.setLineWidth(0.15);
  [0, 0.5, 1].forEach(f => {
    const gy = y + chartH - chartH * f;
    doc.setDrawColor(...(f === 0 ? [205, 209, 216] : RP_HAIR));
    doc.line(chartX, gy, chartX + chartW, gy);
    rpText(doc, fmt(nice * f), chartX - 1.6, gy + 1, { size: 6, color: RP_FAINT, align: 'right' });
  });
  const slot = chartW / n, bw = Math.min(slot * 0.62, 9);
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(chartW / 9))));
  items.forEach((it, i) => {
    const cx = chartX + slot * i + slot / 2;
    const bh = it.value > 0 ? Math.max(0.8, it.value / nice * chartH) : 0;
    if (bh){
      doc.setFillColor(...(o.highlightLast && i === n - 1 ? color : (o.muted ? rpTint(color, 0.35) : color)));
      doc.roundedRect(cx - bw / 2, y + chartH - bh, bw, bh, Math.min(0.9, bw / 3), Math.min(0.9, bw / 3), 'F');
      if (bh > 0.8) doc.rect(cx - bw / 2, y + chartH - Math.min(bh, 1), bw, Math.min(bh, 1), 'F');
    }
    if ((i % step === 0 && (n - 1 - i >= step || i === n - 1)) || i === n - 1) rpText(doc, it.label, cx, y + h - 1, { size: 6, color: RP_SUB, align: 'center' });
  });
  if (o.goal){
    const gy = y + chartH - o.goal / nice * chartH;
    doc.setDrawColor(...RP_GOLD); doc.setLineWidth(0.3); doc.setLineDashPattern([1, 1], 0);
    doc.line(chartX, gy, chartX + chartW, gy); doc.setLineDashPattern([], 0);
    rpText(doc, 'Ziel ' + fmt(o.goal), chartX + 1, gy - 1.2, { size: 6, color: RP_GOLD, bold: true });
  }
}

function rpAreaChart(doc, x, y, w, h, items, color, fmt){
  const n = items.length;
  if (n < 2){ rpText(doc, 'Zu wenig Daten für einen Verlauf.', x + w / 2, y + h / 2, { size: 8, color: RP_FAINT, align: 'center' }); return; }
  const vals = items.map(i => i.value);
  const maxV = Math.max(...vals) || 1, nice = rpNiceMax(maxV);
  const labelW = 10, padB = 6, chartX = x + labelW, chartW = w - labelW, chartH = h - padB;
  doc.setLineWidth(0.15);
  [0, 0.5, 1].forEach(f => {
    const gy = y + chartH - chartH * f;
    doc.setDrawColor(...(f === 0 ? [205, 209, 216] : RP_HAIR));
    doc.line(chartX, gy, chartX + chartW, gy);
    rpText(doc, fmt(nice * f), chartX - 1.6, gy + 1, { size: 6, color: RP_FAINT, align: 'right' });
  });
  const pts = items.map((it, i) => [chartX + chartW * i / (n - 1), y + chartH - (it.value / nice) * chartH]);
  const poly = [[pts[0][0], y + chartH], ...pts, [pts[n - 1][0], y + chartH]];
  const deltas = []; for (let i = 1; i < poly.length; i++) deltas.push([poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]]);
  doc.setFillColor(...rpTint(color, 0.82));
  doc.lines(deltas, poly[0][0], poly[0][1], [1, 1], 'F', true);
  doc.setDrawColor(...color); doc.setLineWidth(0.6);
  for (let i = 1; i < n; i++) doc.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(chartW / 13))));
  items.forEach((it, i) => { if ((i % step === 0 && n - 1 - i >= step) || i === n - 1) rpText(doc, it.label, pts[i][0], y + h - 1, { size: 6, color: RP_SUB, align: i === 0 ? 'left' : (i === n - 1 ? 'right' : 'center') }); });
  const peak = vals.indexOf(Math.max(...vals));
  doc.setFillColor(255, 255, 255); doc.setDrawColor(...color); doc.setLineWidth(0.5);
  doc.circle(pts[peak][0], pts[peak][1], 1, 'FD');
  rpText(doc, fmt(vals[peak]), pts[peak][0], pts[peak][1] - 2.2, { size: 6.5, bold: true, color, align: peak === n - 1 ? 'right' : (peak === 0 ? 'left' : 'center') });
}

function rpLineChart(doc, x, y, w, h, pts, color, fmt){
  if (pts.length < 2) return;
  const vals = pts.map(p => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(0.5, (hi - lo) * 0.25); lo -= pad; hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  const labelW = 11, padB = 6, chartX = x + labelW, chartW = w - labelW, chartH = h - padB;
  doc.setLineWidth(0.15);
  [0, 0.5, 1].forEach(f => {
    const gy = y + chartH - chartH * f;
    doc.setDrawColor(...(f === 0 ? [205, 209, 216] : RP_HAIR));
    doc.line(chartX, gy, chartX + chartW, gy);
    rpText(doc, fmt(lo + (hi - lo) * f), chartX - 1.6, gy + 1, { size: 6, color: RP_FAINT, align: 'right' });
  });
  const c = pts.map(p => [chartX + chartW * (t1 === t0 ? 0 : (p.t - t0) / (t1 - t0)), y + chartH - (p.value - lo) / (hi - lo) * chartH]);
  doc.setDrawColor(...color); doc.setLineWidth(0.6);
  for (let i = 1; i < c.length; i++) doc.line(c[i - 1][0], c[i - 1][1], c[i][0], c[i][1]);
  doc.setFillColor(...color);
  c.forEach(p => doc.circle(p[0], p[1], 0.65, 'F'));
  rpText(doc, rpFmtDate(new Date(pts[0].t), false), chartX, y + h - 1, { size: 6, color: RP_SUB });
  rpText(doc, rpFmtDate(new Date(pts[pts.length - 1].t), false), chartX + chartW, y + h - 1, { size: 6, color: RP_SUB, align: 'right' });
}

function rpSpark(doc, x, y, w, h, vals, color){
  const v = vals.filter(n => n > 0);
  if (v.length < 2){ doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.3); doc.line(x, y + h / 2, x + w, y + h / 2); return; }
  const lo = Math.min(...v), hi = Math.max(...v), rg = (hi - lo) || 1;
  const c = v.map((n, i) => [x + w * i / (v.length - 1), y + h - (n - lo) / rg * h]);
  doc.setDrawColor(...color); doc.setLineWidth(0.45);
  for (let i = 1; i < c.length; i++) doc.line(c[i - 1][0], c[i - 1][1], c[i][0], c[i][1]);
  doc.setFillColor(...color); doc.circle(c[c.length - 1][0], c[c.length - 1][1], 0.6, 'F');
}

function rpNiceMax(v){
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
function rpShortNum(v){
  if (v >= 1000000) return (v / 1000000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio';
  if (v >= 1000) return (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + 'k';
  return Math.round(v).toLocaleString('de-DE');
}
function rpMinutes(v){ return v >= 60 ? (v / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' h' : Math.round(v) + ' min'; }
function rpSessionName(s){ return s.mode && s.mode !== 'frei' ? modeDisplayLabel(s.mode) + (s.modeVariant ? ' ' + s.modeVariant : '') : 'Freies Training'; }

// ---------------------------------------------------------------------------------------
// Bericht
// ---------------------------------------------------------------------------------------
async function exportStatsReportPdf(range){
  await ensureJsPdfLoaded();
  if (!window.jspdf || !window.jspdf.jsPDF){ appNotice('PDF-Export ist gerade nicht verfügbar', 'Bitte Internetverbindung prüfen und erneut versuchen.'); return false; }
  if (typeof ensureSessionsFullyLoaded === 'function') await ensureSessionsFullyLoaded();
  if (typeof loadFoodForDashboard === 'function'){ try{ await loadFoodForDashboard(); }catch(e){} }
  let blob;
  try{ blob = buildStatsReportPdf(range); }
  catch(err){ console.error(err); appNotice('Der Bericht konnte nicht erstellt werden'); return false; }
  downloadBlob(blob, `Trainingsbericht-${range.file}.pdf`);
  return true;
}

function buildStatsReportPdf(R){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const PW = 210, PH = 297, mx = 16, cw = PW - 2 * mx;
  const ctx = { doc, mx, y: 0 };
  const bottom = PH - 18;
  const newPage = () => { doc.addPage(); ctx.y = 24; };
  const need = (h) => { if (ctx.y + h > bottom) newPage(); };

  rpFinalizeRange(R);
  const list = rpSessionsIn(R.from, R.to);
  const prevList = R.prevFrom ? rpSessionsIn(R.prevFrom, R.prevTo) : null;
  const M = rpMetrics(list, R.from, R.toEff);
  const P = prevList ? rpMetrics(prevList, R.prevFrom, R.prevTo) : null;
  const before = rpAllSessions().filter(s => new Date(s.date) < rpDayStart(R.from));
  const exStats = rpExerciseStats(list, before);
  const accent = RP_GOLD;
  const blue = rpRgb(muscleGroupColor('Beine'));
  const ink2 = [52, 58, 72];

  // ================= DECKBLATT =================
  const bandH = 66;
  doc.setFillColor(...RP_INK); doc.rect(0, 0, PW, bandH, 'F');
  doc.setFillColor(...accent); doc.rect(mx, 17, 10, 0.9, 'F');
  rpText(doc, R.kindLabel.toUpperCase(), mx, 25.5, { size: 8, bold: true, color: accent, space: 0.6 });
  rpText(doc, R.title, mx, 40, { size: 27, bold: true, color: [255, 255, 255] });
  rpText(doc, R.sub, mx, 48, { size: 10.5, color: [176, 181, 192] });
  rpText(doc, `Erstellt am ${rpFmtDate(new Date())}`, mx, bandH - 9, { size: 7.5, color: [130, 136, 148] });
  rpText(doc, 'TRAININGSPLAN', PW - mx, bandH - 9, { size: 7.5, bold: true, color: [130, 136, 148], align: 'right', space: 0.4 });
  // großes Kennzahl-Emblem rechts
  rpText(doc, String(M.count), PW - mx, 41, { size: 40, bold: true, color: accent, align: 'right' });
  rpText(doc, M.count === 1 ? 'EINHEIT' : 'EINHEITEN', PW - mx, 51, { size: 7, bold: true, color: [176, 181, 192], align: 'right', space: 0.4 });

  ctx.y = bandH + 12;
  rpSectionTitle(ctx, 'Auf einen Blick', P ? R.prevPhrase : null);
  const kpis = [
    { label: 'Einheiten', value: String(M.count), cur: M.count, prev: P && P.count },
    { label: 'Trainingszeit', value: M.sec ? fmtDuration(M.sec) : '–', cur: M.sec, prev: P && P.sec },
    { label: 'Bewegtes Gewicht', value: rpFmtKg(M.vol), cur: M.vol, prev: P && P.vol },
    { label: 'Ø Dauer je Einheit', value: M.avgSec ? fmtDuration(Math.round(M.avgSec)) : '–', cur: M.avgSec, prev: P && P.avgSec },
    { label: 'Arbeitssätze', value: M.sets.toLocaleString('de-DE'), cur: M.sets, prev: P && P.sets },
    { label: 'Einheiten pro Woche', value: M.perWeek.toLocaleString('de-DE', { maximumFractionDigits: 1 }), cur: M.perWeek, prev: P && P.perWeek },
  ];
  const kw = (cw - 2 * 4) / 3, kh = 25;
  kpis.forEach((k, i) => {
    const x = mx + (i % 3) * (kw + 4), y = ctx.y + Math.floor(i / 3) * (kh + 4);
    rpPanel(doc, x, y, kw, kh);
    rpText(doc, k.label.toUpperCase(), x + 5, y + 7, { size: 6.5, bold: true, color: RP_SUB, space: 0.4 });
    rpText(doc, k.value, x + 5, y + 16.5, { size: 17, bold: true });
    if (P) rpDelta(doc, k.cur, k.prev, x + 5, y + 21.5);
  });
  ctx.y += 2 * kh + 4 + 8;

  // Zusatz-Kennzahlen (nur, wenn vorhanden)
  const extras = [];
  extras.push({ label: 'Trainingstage', value: `${M.trainDays} von ${M.days}` });
  if (M.km > 0) extras.push({ label: 'Strecke', value: fmtDistanceKm(M.km) });
  if (M.kcal) extras.push({ label: 'Verbrauch (geschätzt)', value: Math.round(M.kcal).toLocaleString('de-DE') + ' kcal' });
  if (M.rpe) extras.push({ label: 'Ø Intensität (RPE)', value: M.rpe.toLocaleString('de-DE', { maximumFractionDigits: 1 }) });
  const records = exStats.filter(e => e.prev > 0 && e.best > e.prev).sort((a, b) => (b.best - b.prev) / b.prev - (a.best - a.prev) / a.prev);
  if (R.prevFrom) extras.push({ label: 'Neue Rekorde', value: String(records.length) });
  {
    const n = extras.length, ew = cw / n;
    doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.25);
    doc.line(mx, ctx.y, mx + cw, ctx.y); doc.line(mx, ctx.y + 17, mx + cw, ctx.y + 17);
    extras.forEach((e, i) => {
      const x = mx + ew * i;
      if (i) doc.line(x, ctx.y + 4, x, ctx.y + 13);
      rpText(doc, e.value, x + ew / 2, ctx.y + 8.5, { size: 11, bold: true, align: 'center' });
      rpText(doc, e.label, x + ew / 2, ctx.y + 13.3, { size: 6.5, color: RP_SUB, align: 'center' });
    });
    ctx.y += 17 + 10;
  }

  // Highlights
  const groupSets = {};
  list.forEach(s => s.entries.forEach(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    const n = (e.sets || []).filter(st => (st.reps > 0) || (st.seconds > 0) || (st.distance > 0)).length;
    exerciseMuscleGroups(planEx || { muscleGroup: 'Sonstige' }).forEach(g => { groupSets[g] = (groupSets[g] || 0) + n; });
  }));
  const groups = MUSCLE_GROUP_ORDER.filter(g => groupSets[g]).concat(Object.keys(groupSets).filter(g => !MUSCLE_GROUP_ORDER.includes(g)));
  const totalGroupSets = groups.reduce((a, g) => a + groupSets[g], 0);
  const topGroup = groups.slice().sort((a, b) => groupSets[b] - groupSets[a])[0];
  const longest = list.reduce((a, s) => (!a || (s.durationSec || 0) > (a.durationSec || 0)) ? s : a, null);
  const heaviest = list.reduce((a, s) => (!a || sessionVolumeKg(s) > sessionVolumeKg(a)) ? s : a, null);
  const favEx = exStats.slice().sort((a, b) => b.sessions - a.sessions || b.sets - a.sets)[0];
  const hl = [];
  if (records[0]) hl.push(['Stärkster Fortschritt', `${records[0].name}: ${rpFmtBest(records[0], records[0].best)} (vorher ${rpFmtBest(records[0], records[0].prev)})`]);
  if (topGroup) hl.push(['Meisttrainierte Muskelgruppe', `${topGroup} mit ${groupSets[topGroup]} Sätzen (${Math.round(groupSets[topGroup] / totalGroupSets * 100)} %)`]);
  if (favEx) hl.push(['Häufigste Übung', `${favEx.name} – ${favEx.sessions}× trainiert`]);
  if (heaviest && sessionVolumeKg(heaviest) > 0) hl.push(['Volumenstärkste Einheit', `${rpFmtDate(new Date(heaviest.date))} · ${rpSessionName(heaviest)} · ${rpFmtKg(sessionVolumeKg(heaviest))}`]);
  if (longest && longest.durationSec) hl.push(['Längste Einheit', `${rpFmtDate(new Date(longest.date))} · ${fmtDuration(longest.durationSec)}`]);
  if (hl.length){
    rpSectionTitle(ctx, 'Highlights');
    const rowH = 8.2;
    rpPanel(doc, mx, ctx.y, cw, hl.length * rowH + 4);
    hl.forEach((h, i) => {
      const yy = ctx.y + 2 + i * rowH;
      doc.setFillColor(...accent); doc.circle(mx + 6, yy + rowH / 2, 0.9, 'F');
      rpText(doc, h[0], mx + 10, yy + rowH / 2 + 1.1, { size: 7.5, bold: true, color: RP_SUB });
      rpText(doc, rpFitText(doc, h[1], cw - 64, 8.5, false), mx + 58, yy + rowH / 2 + 1.1, { size: 8.5 });
      if (i < hl.length - 1){ doc.setDrawColor(232, 234, 238); doc.setLineWidth(0.2); doc.line(mx + 10, yy + rowH, mx + cw - 6, yy + rowH); }
    });
    ctx.y += hl.length * rowH + 4 + 9;
  }

  // Aktivität (Trainingszeit je Zeiteinheit)
  const B = rpBuckets(R.from, R.to);
  const actItems = B.list.map(b => ({ label: b.label, value: list.filter(s => { const d = new Date(s.date); return d >= b.from && d <= b.to; }).reduce((a, s) => a + (s.durationSec || 0), 0) / 60 }));
  need(40);
  rpSectionTitle(ctx, 'Aktivität', `Trainingszeit je ${B.unit}`);
  rpBarChart(doc, mx, ctx.y + 2, cw, 32, actItems, ink2, rpMinutes);
  ctx.y += 32 + 12;

  // ================= LEISTUNG =================
  need(70);
  const volItems = B.list.map(b => ({ label: b.label, value: list.filter(s => { const d = new Date(s.date); return d >= b.from && d <= b.to; }).reduce((a, s) => a + sessionVolumeKg(s), 0) }));
  rpSectionTitle(ctx, 'Bewegtes Gewicht', `je ${B.unit} · gesamt ${rpFmtKg(M.vol)}`);
  if (volItems.length >= 2 && B.unit !== 'Tag') rpAreaChart(doc, mx, ctx.y + 4, cw, 50, volItems, accent, v => rpShortNum(v));
  else rpBarChart(doc, mx, ctx.y + 2, cw, 50, volItems, accent, v => rpShortNum(v));
  ctx.y += 50 + 14;

  // Muskelbalance
  if (groups.length){
    const rowH = 7.2, blockH = Math.max(56, groups.length * rowH + 8);
    need(blockH + 10);
    rpSectionTitle(ctx, 'Muskelbalance', 'Arbeitssätze je Muskelgruppe');
    rpPanel(doc, mx, ctx.y, cw, blockH);
    const cx = mx + 30, cy = ctx.y + blockH / 2;
    pdfDrawDonutChart(doc, cx, cy, 21, 13.5, groups.map(g => ({ value: groupSets[g], color: muscleGroupColor(g) })), totalGroupSets, 'Sätze');
    const bx = mx + 64, bwMax = cw - 64 - 34;
    const maxG = Math.max(...groups.map(g => groupSets[g]));
    groups.slice().sort((a, b) => groupSets[b] - groupSets[a]).forEach((g, i) => {
      const yy = ctx.y + (blockH - groups.length * rowH) / 2 + i * rowH + rowH / 2;
      const col = rpRgb(muscleGroupColor(g));
      rpText(doc, g, bx, yy + 1.1, { size: 8.5, bold: true });
      const barX = bx + 24, barW = bwMax - 24;
      doc.setFillColor(...rpTint(col, 0.75)); doc.roundedRect(barX, yy - 1.4, barW, 2.8, 1.4, 1.4, 'F');
      doc.setFillColor(...col); doc.roundedRect(barX, yy - 1.4, Math.max(2.8, barW * groupSets[g] / maxG), 2.8, 1.4, 1.4, 'F');
      rpText(doc, `${groupSets[g]}`, mx + cw - 18, yy + 1.1, { size: 8.5, bold: true, align: 'right' });
      rpText(doc, `${Math.round(groupSets[g] / totalGroupSets * 100)} %`, mx + cw - 5, yy + 1.1, { size: 7.5, color: RP_SUB, align: 'right' });
    });
    ctx.y += blockH + 12;
  }

  // Rhythmus: Wochentage + Trainingsarten
  {
    need(62);
    const half = (cw - 6) / 2;
    const y0 = ctx.y;
    rpSectionTitle(ctx, 'Rhythmus');
    const wd = [0, 0, 0, 0, 0, 0, 0];
    list.forEach(s => { wd[(new Date(s.date).getDay() + 6) % 7]++; });
    const wdItems = ['Mo','Di','Mi','Do','Fr','Sa','So'].map((l, i) => ({ label: l, value: wd[i] }));
    rpPanel(doc, mx, ctx.y, half, 46);
    rpText(doc, 'Einheiten je Wochentag', mx + 5, ctx.y + 6.5, { size: 7.5, color: RP_SUB, bold: true });
    rpBarChart(doc, mx + 3, ctx.y + 10, half - 8, 33, wdItems, ink2, v => String(Math.round(v)));
    // Trainingsarten
    const modes = {};
    list.forEach(s => { const n = rpSessionName(s).replace(/\s+[A-Z]$/, ''); modes[n] = (modes[n] || 0) + 1; });
    const modeList = Object.entries(modes).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const x2 = mx + half + 6;
    rpPanel(doc, x2, ctx.y, half, 46);
    rpText(doc, 'Trainingsarten', x2 + 5, ctx.y + 6.5, { size: 7.5, color: RP_SUB, bold: true });
    const maxM = Math.max(1, ...modeList.map(m => m[1]));
    modeList.forEach(([name, n], i) => {
      const yy = ctx.y + 13 + i * 5.4;
      rpText(doc, rpFitText(doc, name, 32, 8, false), x2 + 5, yy + 1, { size: 8 });
      const bx = x2 + 40, bw = half - 40 - 14;
      doc.setFillColor(...rpTint(accent, 0.7)); doc.roundedRect(bx, yy - 1.2, bw, 2.4, 1.2, 1.2, 'F');
      doc.setFillColor(...accent); doc.roundedRect(bx, yy - 1.2, Math.max(2.4, bw * n / maxM), 2.4, 1.2, 1.2, 'F');
      rpText(doc, String(n), x2 + half - 5, yy + 1, { size: 8, bold: true, align: 'right' });
    });
    ctx.y += 46 + 12;
  }

  // ================= ÜBUNGEN =================
  if (R.prevFrom){
    need(40);
    rpSectionTitle(ctx, 'Neue Rekorde', records.length ? `${records.length} im Zeitraum` : null);
    if (records.length){
      const cols = [{ t: 'Übung', x: mx + 4 }, { t: 'Vorher', x: mx + 104, a: 'right' }, { t: 'Neu', x: mx + 132, a: 'right' }, { t: 'Steigerung', x: mx + 158, a: 'right' }, { t: 'Datum', x: mx + cw - 4, a: 'right' }];
      rpTableHead(doc, mx, ctx.y, cw, cols);
      ctx.y += 7;
      records.slice(0, 12).forEach((r, i) => {
        need(7);
        if (i % 2 === 0){ doc.setFillColor(...RP_PANEL); doc.rect(mx, ctx.y - 4.6, cw, 7, 'F'); }
        doc.setFillColor(...rpRgb(muscleGroupColor(r.group))); doc.circle(mx + 4.6, ctx.y - 1.1, 1, 'F');
        rpText(doc, rpFitText(doc, r.name, 86, 8.5, true), mx + 8, ctx.y, { size: 8.5, bold: true });
        rpText(doc, rpFmtBest(r, r.prev), mx + 104, ctx.y, { size: 8.5, color: RP_SUB, align: 'right' });
        rpText(doc, rpFmtBest(r, r.best), mx + 132, ctx.y, { size: 8.5, bold: true, align: 'right' });
        rpText(doc, '+' + Math.round((r.best - r.prev) / r.prev * 100) + ' %', mx + 158, ctx.y, { size: 8.5, bold: true, color: RP_UP, align: 'right' });
        rpText(doc, r.bestDate ? rpFmtDateNum(r.bestDate) : '', mx + cw - 4, ctx.y, { size: 8, color: RP_SUB, align: 'right' });
        ctx.y += 7;
      });
      ctx.y += 8;
    } else {
      rpPanel(doc, mx, ctx.y, cw, 12);
      rpText(doc, 'In diesem Zeitraum wurde kein bisheriges Bestgewicht übertroffen.', mx + 5, ctx.y + 7.4, { size: 8.5, color: RP_SUB });
      ctx.y += 12 + 10;
    }
  }

  // Top-Übungen
  const top = exStats.slice().sort((a, b) => b.sets - a.sets || b.vol - a.vol);
  if (top.length){
    need(30);
    rpSectionTitle(ctx, R.prevFrom ? 'Übungen' : 'Übungen & Bestleistungen', `${top.length} trainiert`);
    const cols = [{ t: 'Übung', x: mx + 4 }, { t: 'Einh.', x: mx + 94, a: 'right' }, { t: 'Sätze', x: mx + 108, a: 'right' }, { t: 'Volumen', x: mx + 130, a: 'right' }, { t: 'Bestwert', x: mx + 152, a: 'right' }, { t: 'Verlauf', x: mx + 158 }];
    const head = () => { rpTableHead(doc, mx, ctx.y, cw, cols); ctx.y += 7; };
    head();
    top.forEach((e, i) => {
      if (ctx.y + 7 > bottom){ newPage(); head(); }
      if (i % 2 === 0){ doc.setFillColor(...RP_PANEL); doc.rect(mx, ctx.y - 4.6, cw, 7, 'F'); }
      const col = rpRgb(muscleGroupColor(e.group));
      doc.setFillColor(...col); doc.circle(mx + 4.6, ctx.y - 1.1, 1, 'F');
      rpText(doc, rpFitText(doc, e.name, 74, 8.5, true), mx + 8, ctx.y, { size: 8.5, bold: true });
      rpText(doc, String(e.sessions), mx + 94, ctx.y, { size: 8.5, align: 'right' });
      rpText(doc, String(e.sets), mx + 108, ctx.y, { size: 8.5, align: 'right' });
      rpText(doc, e.vol > 0 ? rpFmtKg(e.vol) : '–', mx + 130, ctx.y, { size: 8.5, color: RP_SUB, align: 'right' });
      rpText(doc, e.best > 0 ? rpFmtBest(e, e.best) : '–', mx + 152, ctx.y, { size: 8.5, bold: true, align: 'right' });
      rpSpark(doc, mx + 158, ctx.y - 3.8, cw - 158 + mx - mx - 4, 3.6, e.series, col);
      ctx.y += 7;
    });
    ctx.y += 10;
  }

  // Körpergewicht
  const bw = (Array.isArray(plan.bodyWeightLog) ? plan.bodyWeightLog : [])
    .filter(e => e && typeof e.weight === 'number')
    .map(e => ({ t: new Date(e.date).getTime(), value: e.weight }))
    .filter(p => p.t >= rpDayStart(R.from).getTime() && p.t <= rpDayEnd(R.to).getTime())
    .sort((a, b) => a.t - b.t);
  if (bw.length >= 2){
    need(64);
    const d = bw[bw.length - 1].value - bw[0].value;
    rpSectionTitle(ctx, 'Körpergewicht', `von ${formatGermanNumber(bw[0].value)} auf ${formatGermanNumber(bw[bw.length - 1].value)} kg (${d > 0 ? '+' : ''}${formatGermanNumber(Math.round(d * 10) / 10)} kg)`);
    rpPanel(doc, mx, ctx.y, cw, 48);
    rpLineChart(doc, mx + 4, ctx.y + 6, cw - 10, 38, bw, blue, v => formatGermanNumber(Math.round(v * 10) / 10));
    ctx.y += 48 + 12;
  }

  // Ernährung
  if (typeof dashFoodAvailable === 'function' && dashFoodAvailable()){
    const fIso = rpISO(R.from), tIso = rpISO(R.to);
    const fd = ftAllDayTotals().filter(x => x.date >= fIso && x.date <= tIso);
    if (fd.length){
      need(92);
      const avgDays = ftDaysForAverage(fd);
      const avg = k => avgDays.reduce((a, x) => a + x[k], 0) / avgDays.length;
      const goals = (typeof ftGoals !== 'undefined' && ftGoals) || {};
      rpSectionTitle(ctx, 'Ernährung', `${fd.length} ${fd.length === 1 ? 'Tag' : 'Tage'} erfasst`);
      const fk = [
        { label: 'Ø Kalorien', value: Math.round(avg('kcal')).toLocaleString('de-DE') + ' kcal', goal: goals.kcal, cur: avg('kcal') },
        { label: 'Ø Protein', value: Math.round(avg('p')) + ' g', goal: goals.p, cur: avg('p') },
        { label: 'Ø Kohlenhydrate', value: Math.round(avg('c')) + ' g', goal: goals.c, cur: avg('c') },
        { label: 'Ø Fett', value: Math.round(avg('f')) + ' g', goal: goals.f, cur: avg('f') },
      ];
      const fw = (cw - 3 * 4) / 4;
      fk.forEach((k, i) => {
        const x = mx + i * (fw + 4);
        rpPanel(doc, x, ctx.y, fw, 21);
        rpText(doc, k.label.toUpperCase(), x + 4, ctx.y + 6, { size: 6, bold: true, color: RP_SUB, space: 0.3 });
        rpText(doc, k.value, x + 4, ctx.y + 13.5, { size: 12.5, bold: true });
        if (k.goal) rpText(doc, `${Math.round(k.cur / k.goal * 100)} % vom Ziel`, x + 4, ctx.y + 18, { size: 6.5, color: RP_SUB });
      });
      ctx.y += 21 + 6;
      const half = (cw - 6) / 2;
      rpPanel(doc, mx, ctx.y, half + 18, 52);
      const fb = rpBuckets(ftParseISO(fd[0].date) > R.from ? ftParseISO(fd[0].date) : R.from, R.toEff);
      const fItems = fb.list.map(b => {
        const a = rpISO(b.from), z = rpISO(b.to);
        const ds = ftDaysForAverage(fd.filter(x => x.date >= a && x.date <= z));
        return { label: b.label, value: ds.length ? ds.reduce((s, x) => s + x.kcal, 0) / ds.length : 0 };
      });
      rpText(doc, `Ø kcal je ${fb.unit}`, mx + 4, ctx.y + 6, { size: 7.5, bold: true, color: RP_SUB });
      rpBarChart(doc, mx + 3, ctx.y + 9, half + 18 - 7, 40, fItems, [214, 140, 76], v => rpShortNum(v), { goal: goals.kcal || null });
      const x2 = mx + half + 24, w2 = cw - half - 24;
      rpPanel(doc, x2, ctx.y, w2, 52);
      const pK = avg('p') * 4, cK = avg('c') * 4, fK = avg('f') * 9, tot = pK + cK + fK || 1;
      const macroCols = [['Protein', pK, '#6f9bd1'], ['Kohlenhydrate', cK, '#d9a441'], ['Fett', fK, '#d9776a']];
      rpText(doc, 'Makros', x2 + 4, ctx.y + 6, { size: 7.5, bold: true, color: RP_SUB });
      pdfDrawDonutChart(doc, x2 + 15, ctx.y + 29, 11, 7, macroCols.map(m => ({ value: m[1], color: m[2] })), null, null);
      macroCols.forEach((m, i) => {
        const yy = ctx.y + 22 + i * 7.5;
        doc.setFillColor(...rpRgb(m[2])); doc.circle(x2 + 31, yy - 1.1, 1.1, 'F');
        rpText(doc, m[0], x2 + 34, yy, { size: 7.5 });
        rpText(doc, Math.round(m[1] / tot * 100) + ' %', x2 + w2 - 4, yy, { size: 7.5, bold: true, align: 'right' });
      });
      ctx.y += 52 + 12;
    }
  }

  // ================= PROTOKOLL =================
  need(40);
  rpSectionTitle(ctx, 'Alle Einheiten', `${list.length} im Zeitraum`);
  const hasKcal = list.some(s => estimateSessionKcal(s) != null);
  const lc = [{ t: 'Datum', x: mx + 4 }, { t: 'Training', x: mx + 34 }, { t: 'Dauer', x: mx + 98, a: 'right' }, { t: 'Übungen', x: mx + 116, a: 'right' }, { t: 'Sätze', x: mx + 130, a: 'right' }, { t: 'Volumen', x: mx + (hasKcal ? 155 : cw - 4), a: 'right' }];
  if (hasKcal) lc.push({ t: 'kcal', x: mx + cw - 4, a: 'right' });
  const lhead = () => { rpTableHead(doc, mx, ctx.y, cw, lc); ctx.y += 7; };
  lhead();
  list.slice().reverse().forEach((s, i) => {
    if (ctx.y + 7 > bottom){ newPage(); lhead(); }
    if (i % 2 === 0){ doc.setFillColor(...RP_PANEL); doc.rect(mx, ctx.y - 4.6, cw, 7, 'F'); }
    const d = new Date(s.date);
    rpText(doc, `${d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')} ${rpFmtDateNum(d)}`, mx + 4, ctx.y, { size: 8 });
    rpText(doc, rpFitText(doc, rpSessionName(s) + (s.deloadUsed ? ' · Deload' : ''), 58, 8.5, true), mx + 34, ctx.y, { size: 8.5, bold: true });
    rpText(doc, s.durationSec ? fmtDuration(s.durationSec) : '–', mx + 98, ctx.y, { size: 8, align: 'right' });
    rpText(doc, String(s.entries.length), mx + 116, ctx.y, { size: 8, align: 'right' });
    rpText(doc, String(rpSetsOf(s)), mx + 130, ctx.y, { size: 8, align: 'right' });
    const v = sessionVolumeKg(s);
    rpText(doc, v > 0 ? rpFmtKg(v) : '–', hasKcal ? mx + 155 : mx + cw - 4, ctx.y, { size: 8, color: RP_SUB, align: 'right' });
    if (hasKcal){ const k = estimateSessionKcal(s); rpText(doc, k != null ? String(k) : '–', mx + cw - 4, ctx.y, { size: 8, color: RP_SUB, align: 'right' }); }
    ctx.y += 7;
  });
  // Summenzeile
  doc.setDrawColor(...RP_INK); doc.setLineWidth(0.35); doc.line(mx, ctx.y - 3.6, mx + cw, ctx.y - 3.6);
  ctx.y += 1.4;
  rpText(doc, 'Summe', mx + 4, ctx.y, { size: 8.5, bold: true });
  rpText(doc, M.sec ? fmtDuration(M.sec) : '–', mx + 98, ctx.y, { size: 8.5, bold: true, align: 'right' });
  rpText(doc, String(list.reduce((a, s) => a + s.entries.length, 0)), mx + 116, ctx.y, { size: 8.5, bold: true, align: 'right' });
  rpText(doc, String(M.sets), mx + 130, ctx.y, { size: 8.5, bold: true, align: 'right' });
  rpText(doc, rpFmtKg(M.vol), hasKcal ? mx + 155 : mx + cw - 4, ctx.y, { size: 8.5, bold: true, align: 'right' });
  if (hasKcal) rpText(doc, M.kcal ? Math.round(M.kcal).toLocaleString('de-DE') : '–', mx + cw - 4, ctx.y, { size: 8.5, bold: true, align: 'right' });

  // Kopf- und Fußzeilen
  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++){
    doc.setPage(i);
    if (i > 1){
      rpText(doc, R.kindLabel.toUpperCase(), mx, 13, { size: 6.5, bold: true, color: accent, space: 0.4 });
      rpText(doc, R.title + ' · ' + R.sub, PW - mx, 13, { size: 7, color: RP_SUB, align: 'right' });
      doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.25); doc.line(mx, 15.5, PW - mx, 15.5);
    }
    doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.25); doc.line(mx, PH - 12, PW - mx, PH - 12);
    rpText(doc, 'Trainingsplan · Trainingsbericht', mx, PH - 7.5, { size: 6.5, color: RP_FAINT });
    rpText(doc, `${i} / ${total}`, PW - mx, PH - 7.5, { size: 6.5, color: RP_FAINT, align: 'right' });
  }
  return doc.output('blob');
}

function rpTableHead(doc, x, y, w, cols){
  doc.setDrawColor(...RP_INK); doc.setLineWidth(0.35);
  doc.line(x, y + 1.6, x + w, y + 1.6);
  cols.forEach(c => rpText(doc, c.t.toUpperCase(), c.x, y, { size: 6.3, bold: true, color: RP_SUB, align: c.a, space: 0.3 }));
}
function rpFmtBest(e, v){ return e.isTime ? fmtSec(Math.round(v)) : formatGermanNumber(v) + ' kg'; }
