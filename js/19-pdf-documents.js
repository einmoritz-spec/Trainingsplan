/* =========================================================================================
   EINHEITLICHES PDF-DESIGN für alle übrigen Exporte (im Stil des Statistik-Berichts,
   18-stats-report-pdf.js): dunkles Deckband mit Akzentlinie, Kennzahl-Karten, ruhige
   Tabellen, Kopf-/Fußzeilen mit Seitenzahl.
     • rpBuildSessionPdf()        – einzelnes Training (Zusammenfassung / Verlauf)
     • rpBuildTrainingPeriodPdf() – Trainingsprotokoll Woche/Monat (Monatsübersicht)
     • rpBuildFoodPeriodPdf()     – Ernährungsprotokoll Woche/Monat (Essenstracker)
     • rpBuildFoodDayPdf()        – Tagesbericht Essen + Training (Essenstracker)
   Nutzt die Zeichen-Helfer aus 18-stats-report-pdf.js (rpText, rpPanel, rpBarChart …).
   ========================================================================================= */

const RP_FOOD = [214, 140, 76];
const RP_MACRO = [['Protein', 'p', 4, '#6f9bd1'], ['Kohlenhydrate', 'c', 4, '#d9a441'], ['Fett', 'f', 9, '#d9776a']];

function rpNewDoc(){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const ctx = { doc, PW: 210, PH: 297, mx: 16, cw: 178, y: 0, bottom: 297 - 18 };
  ctx.newPage = () => { doc.addPage(); ctx.y = 24; };
  ctx.need = (h) => { if (ctx.y + h > ctx.bottom) ctx.newPage(); };
  return ctx;
}

// Deckband: kicker (klein, Akzent), Titel, Untertitel; rechts optional eine große Kennzahl.
function rpCover(ctx, o){
  const { doc, PW, mx } = ctx;
  const bandH = o.height || 62;
  doc.setFillColor(...RP_INK); doc.rect(0, 0, PW, bandH, 'F');
  doc.setFillColor(...RP_GOLD); doc.rect(mx, 17, 10, 0.9, 'F');
  rpText(doc, o.kicker.toUpperCase(), mx, 25.5, { size: 8, bold: true, color: RP_GOLD, space: 0.6 });
  const titleW = o.big ? 120 : 178;
  rpText(doc, rpFitText(doc, o.title, titleW, 25, true), mx, 39, { size: 25, bold: true, color: [255, 255, 255] });
  if (o.sub) rpText(doc, rpFitText(doc, o.sub, titleW, 10.5, false), mx, 47, { size: 10.5, color: [176, 181, 192] });
  rpText(doc, `Erstellt am ${rpFmtDate(new Date())}`, mx, bandH - 8, { size: 7.5, color: [130, 136, 148] });
  rpText(doc, 'TRAININGSPLAN', PW - mx, bandH - 8, { size: 7.5, bold: true, color: [130, 136, 148], align: 'right', space: 0.4 });
  if (o.big){
    rpText(doc, o.big, PW - mx, 39, { size: o.bigSize || 30, bold: true, color: RP_GOLD, align: 'right' });
    if (o.bigLabel) rpText(doc, o.bigLabel.toUpperCase(), PW - mx, 46, { size: 7, bold: true, color: [176, 181, 192], align: 'right', space: 0.4 });
  }
  ctx.y = bandH + 12;
}

// Kennzahl-Karten in einer Reihe (oder mehreren): {label, value, sub?, progress?(0..1), color?}
function rpKpiRow(ctx, kpis, opt){
  const o = opt || {};
  const { doc, mx, cw } = ctx;
  const cols = o.cols || kpis.length;
  const gap = 4, w = (cw - gap * (cols - 1)) / cols, h = o.h || 23;
  const rows = Math.ceil(kpis.length / cols);
  ctx.need(rows * (h + gap));
  kpis.forEach((k, i) => {
    const x = mx + (i % cols) * (w + gap), y = ctx.y + Math.floor(i / cols) * (h + gap);
    rpPanel(doc, x, y, w, h);
    rpText(doc, rpFitText(doc, k.label.toUpperCase(), w - 8, 6.3, true), x + 4.5, y + 6.5, { size: 6.3, bold: true, color: RP_SUB, space: 0.3 });
    const vs = cols >= 5 ? 12 : (cols >= 4 ? 13.5 : 16);
    rpText(doc, rpFitText(doc, k.value, w - 8, vs, true), x + 4.5, y + 14.5, { size: vs, bold: true, color: k.color || RP_INK });
    if (k.progress != null){
      const bw = w - 9;
      doc.setFillColor(...RP_HAIR); doc.roundedRect(x + 4.5, y + h - 5.5, bw, 1.6, 0.8, 0.8, 'F');
      const p = Math.max(0, Math.min(1, k.progress));
      if (p > 0){ doc.setFillColor(...(k.barColor || RP_GOLD)); doc.roundedRect(x + 4.5, y + h - 5.5, Math.max(1.6, bw * p), 1.6, 0.8, 0.8, 'F'); }
      if (k.sub) rpText(doc, k.sub, x + w - 4.5, y + 6.5, { size: 6.3, color: RP_SUB, align: 'right' });
    } else if (k.sub){
      rpText(doc, rpFitText(doc, k.sub, w - 8, 6.8, false), x + 4.5, y + 19.5, { size: 6.8, color: RP_SUB });
    }
  });
  ctx.y += rows * (h + gap) - gap + 10;
}

function rpFinish(ctx, kicker, right){
  const { doc, PW, PH, mx } = ctx;
  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++){
    doc.setPage(i);
    if (i > 1){
      rpText(doc, kicker.toUpperCase(), mx, 13, { size: 6.5, bold: true, color: RP_GOLD, space: 0.4 });
      rpText(doc, right, PW - mx, 13, { size: 7, color: RP_SUB, align: 'right' });
      doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.25); doc.line(mx, 15.5, PW - mx, 15.5);
    }
    doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.25); doc.line(mx, PH - 12, PW - mx, PH - 12);
    rpText(doc, 'Trainingsplan', mx, PH - 7.5, { size: 6.5, color: RP_FAINT });
    rpText(doc, `${i} / ${total}`, PW - mx, PH - 7.5, { size: 6.5, color: RP_FAINT, align: 'right' });
  }
  return doc.output('blob');
}

// Datums-Kachel (Tag groß, Wochentag klein) links neben Tages-/Einheiten-Köpfen.
function rpDateTile(doc, x, y, d, dark){
  rpPanel(doc, x, y, 13, 13, dark ? RP_INK : [236, 238, 242]);
  rpText(doc, String(d.getDate()), x + 6.5, y + 7, { size: 11, bold: true, align: 'center', color: dark ? [255, 255, 255] : RP_INK });
  rpText(doc, d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '').toUpperCase(), x + 6.5, y + 10.8, { size: 5.5, bold: true, align: 'center', color: dark ? RP_GOLD : RP_SUB });
}

function rpBadge(doc, text, x, y, kind){
  const col = kind === 'gold' ? RP_GOLD : (kind === 'green' ? RP_UP : RP_SUB);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.3);
  const w = doc.getTextWidth(rpT(text.toUpperCase())) + 0.3 * text.length + 4.4;
  doc.setFillColor(...rpTint(col, 0.84)); doc.roundedRect(x, y - 3.4, w, 4.6, 2.3, 2.3, 'F');
  rpText(doc, text.toUpperCase(), x + 2.2, y, { size: 6.3, bold: true, color: col, space: 0.3 });
  return w;
}

// Satz-Chips einer Übung; gibt die benötigte Höhe zurück. Bester Satz gold hinterlegt.
function rpSetChips(doc, x, y, maxW, e, planEx, draw){
  const sets = (e.sets || []).filter(st => (st.reps > 0) || (st.seconds > 0) || (st.distance > 0) || st.weight > 0);
  if (!sets.length){ if (draw !== false) rpText(doc, '–', x, y + 4.2, { size: 8, color: RP_FAINT }); return 6; }
  if (planEx && planEx.cardioMachine){
    const lines = doc.splitTextToSize(rpT(formatSetsLine(e, planEx) || '–'), maxW);
    if (draw !== false) rpText(doc, lines, x, y + 4, { size: 8, color: ink2Color() });
    return lines.length * 3.8 + 2;
  }
  const isTime = e.type === 'time';
  const bw = !!(planEx && (planEx.noWeight || planEx.bodyweightExercise));
  const score = st => isTime ? (st.seconds || 0) : ((st.weight || 0) * 1000 + (st.reps || 0));
  let bestIdx = -1, bestV = -1;
  sets.forEach((st, i) => { if (!st.warmup && score(st) > bestV){ bestV = score(st); bestIdx = i; } });
  if (sets.filter(st => !st.warmup && score(st) === bestV).length > 1) bestIdx = -1;
  const label = st => {
    if (isTime) return fmtSec(st.seconds);
    let t = (bw && !st.weight) ? `${st.reps ?? '–'} Wdh` : `${formatGermanNumber(st.weight ?? 0)} kg × ${st.reps ?? '–'}`;
    if (st.distance > 0) t += ` · ${Math.round(st.distance)} m`;
    return t;
  };
  let cx = x, cy = y;
  const h = 6.2, gap = 1.8;
  sets.forEach((st, i) => {
    const num = st.warmup ? 'W' : String(sets.slice(0, i + 1).filter(s => !s.warmup).length);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.8);
    const tw = doc.getTextWidth(rpT(label(st)));
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6);
    const nw = doc.getTextWidth(num);
    const rpe = (typeof st.rpe === 'number' && st.rpe > 0) ? ` @${formatGermanNumber(st.rpe)}` : '';
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4);
    const rw = rpe ? doc.getTextWidth(rpT(rpe)) : 0;
    const w = 2.6 + nw + 1.8 + tw + rw + 2.6;
    if (cx + w > x + maxW && cx > x){ cx = x; cy += h + gap; }
    if (draw !== false){
      const best = i === bestIdx && sets.length > 1;
      rpPanel(doc, cx, cy, w, h, best ? rpTint(RP_GOLD, 0.78) : [241, 243, 246]);
      rpText(doc, num, cx + 2.6, cy + 4.2, { size: 6, bold: true, color: best ? [150, 118, 20] : RP_FAINT });
      rpText(doc, label(st), cx + 2.6 + nw + 1.8, cy + 4.3, { size: 7.8, bold: true, color: st.warmup ? RP_SUB : RP_INK });
      if (rpe) rpText(doc, rpe, cx + 2.6 + nw + 1.8 + tw, cy + 4.3, { size: 6.4, color: RP_SUB });
    }
    cx += w + gap;
  });
  return cy - y + h;
}
function ink2Color(){ return [70, 75, 88]; }

function rpExerciseVolume(e, planEx){ return (e.sets || []).reduce((a, st) => a + (setVolumeKg(planEx, st.reps, st.weight) || 0), 0); }

// Eine Übungszeile (Bild optional, Farbpunkt, Name, Badge, Satz-Chips, rechts Volumen).
function rpExerciseRow(ctx, e, opt){
  const o = opt || {};
  const { doc, mx, cw } = ctx;
  const planEx = plan.exercises.find(x => x.id === e.exerciseId);
  const img = o.images && planEx && planEx.imageData ? resolvePdfImageSrc(planEx.imageData) : null;
  const imgS = o.images ? 15 : 0;
  const tx = mx + (o.images ? imgS + 5 : 5);
  const rightW = 24;
  const chipW = cw - (tx - mx) - rightW - 2;
  const chipsH = rpSetChips(doc, tx, 0, chipW, e, planEx, false);
  const note = o.note || '';
  const noteLines = note ? doc.splitTextToSize(rpT(note), chipW) : [];
  const h = Math.max(imgS + 4, 6.5 + chipsH + (noteLines.length ? noteLines.length * 3.6 + 2 : 0) + 4);
  ctx.need(h + 1);
  const y = ctx.y;
  if (o.zebra){ doc.setFillColor(...RP_PANEL); doc.rect(mx, y, cw, h, 'F'); }
  if (o.images){
    if (img){ try{ doc.addImage(img, pdfImageFormatFor(img), mx + 2, y + 2, imgS, imgS); }catch(err){} }
    else { rpPanel(doc, mx + 2, y + 2, imgS, imgS, [236, 238, 242]); rpText(doc, initials(e.name), mx + 2 + imgS / 2, y + 2 + imgS / 2 + 1.5, { size: 8, bold: true, color: RP_FAINT, align: 'center' }); }
  }
  const col = rpRgb(muscleGroupColor((planEx && planEx.muscleGroup) || 'Sonstige'));
  if (!o.images){ doc.setFillColor(...col); doc.circle(mx + 2.4, y + 4.3, 0.95, 'F'); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.2);
  const name = rpFitText(doc, e.name, chipW - (o.badge ? 26 : 0), 9.2, true);
  rpText(doc, name, tx, y + 5.2, { size: 9.2, bold: true });
  if (o.badge){ const nw = doc.getTextWidth(name); rpBadge(doc, o.badge.text, tx + nw + 2.5, y + 5, o.badge.kind); }
  rpSetChips(doc, tx, y + 7.4, chipW, e, planEx, true);
  if (noteLines.length) rpText(doc, noteLines, tx, y + 7.4 + chipsH + 3.6, { size: 7.2, color: RP_SUB });
  const vol = rpExerciseVolume(e, planEx);
  if (vol > 0){
    rpText(doc, rpFmtKg(vol), mx + cw - 3, y + 5.2, { size: 8.5, bold: true, align: 'right' });
    rpText(doc, 'Volumen', mx + cw - 3, y + 8.8, { size: 6, color: RP_FAINT, align: 'right' });
  }
  ctx.y += h;
  if (!o.zebra){ doc.setDrawColor(...RP_HAIR); doc.setLineWidth(0.2); doc.line(tx, ctx.y, mx + cw, ctx.y); }
}

// ---------------------------------------------------------------------------------------
// Einzelnes Training
// ---------------------------------------------------------------------------------------
function rpBuildSessionPdf(session, opts){
  opts = opts || {};
  const ctx = rpNewDoc();
  const { doc, mx, cw } = ctx;
  const d = new Date(session.date);
  const kcal = estimateSessionKcal(session);
  const vol = sessionVolumeKg(session);
  const sets = rpSetsOf(session);
  const rpes = []; session.entries.forEach(e => (e.sets || []).forEach(st => { if (st.rpe > 0) rpes.push(st.rpe); }));
  rpCover(ctx, {
    kicker: 'Trainingsprotokoll',
    title: rpSessionName(session),
    sub: `${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`,
    big: opts.sessionNumber ? `#${opts.sessionNumber}` : null, bigLabel: opts.sessionNumber ? 'Einheit' : null,
  });
  const kpis = [
    { label: 'Dauer', value: session.durationSec ? fmtDuration(session.durationSec) : '–' },
    { label: 'Bewegtes Gewicht', value: rpFmtKg(vol) },
    { label: 'Übungen · Sätze', value: `${session.entries.length} · ${sets}` },
  ];
  if (kcal != null) kpis.push({ label: 'Verbrauch', value: `${kcal} kcal`, sub: 'geschätzt' });
  else if (rpes.length) kpis.push({ label: 'Ø Intensität', value: 'RPE ' + formatGermanNumber(Math.round(rpes.reduce((a, b) => a + b, 0) / rpes.length * 10) / 10) });
  rpKpiRow(ctx, kpis);

  const hmap = {}; (opts.highlights || []).forEach(h => { hmap[h.exerciseId] = h; });
  const recs = (opts.highlights || []).filter(h => h.records > 0 || h.isNew).length;
  const imp = (opts.highlights || []).filter(h => !(h.records > 0) && !h.isNew && h.improved > 0).length;
  const tags = [];
  if (opts.streak) tags.push([`${opts.streak} ${opts.streak === 1 ? 'Woche' : 'Wochen'} in Folge`, 'grey']);
  if (recs) tags.push([`${recs} ${recs === 1 ? 'Rekord' : 'Rekorde'}`, 'gold']);
  if (imp) tags.push([`${imp}× verbessert`, 'green']);
  if (session.deloadUsed) tags.push(['Deload', 'grey']);
  if (tags.length){
    let x = mx; tags.forEach(t => { x += rpBadge(doc, t[0], x, ctx.y - 2, t[1]) + 2; });
    ctx.y += 10;
  }

  rpSectionTitle(ctx, 'Übungen', `${session.entries.length}`);
  ctx.y += 1;
  session.entries.forEach((e, i) => {
    const h = hmap[e.exerciseId];
    let badge = null;
    if (h && h.isNew) badge = { text: 'Neu', kind: 'gold' };
    else if (h && h.records > 0) badge = { text: h.records > 1 ? `${h.records}× Rekord` : 'Rekord', kind: 'gold' };
    else if (h && h.improved > 0) badge = { text: 'verbessert', kind: 'green' };
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    const note = (opts.includeNotes && planEx && planEx.note) ? planEx.note : '';
    rpExerciseRow(ctx, e, { images: true, badge, note });
  });
  return rpFinish(ctx, 'Trainingsprotokoll', `${rpSessionName(session)} · ${rpFmtDate(d)}`);
}

// ---------------------------------------------------------------------------------------
// Trainingsprotokoll Woche / Monat
// ---------------------------------------------------------------------------------------
function rpBuildTrainingPeriodPdf(from, to, rangeLabel, list){
  const ctx = rpNewDoc();
  const { doc, mx, cw } = ctx;
  const sec = list.reduce((a, s) => a + (s.durationSec || 0), 0);
  const vol = list.reduce((a, s) => a + sessionVolumeKg(s), 0);
  const kcal = list.reduce((a, s) => a + (estimateSessionKcal(s) || 0), 0);
  rpCover(ctx, { kicker: 'Trainingsprotokoll', title: rangeLabel, sub: `${rpFmtDate(from, false)} – ${rpFmtDate(to)}`, big: String(list.length), bigLabel: list.length === 1 ? 'Einheit' : 'Einheiten', bigSize: 36 });
  const kpis = [
    { label: 'Einheiten', value: String(list.length) },
    { label: 'Gesamtdauer', value: sec ? fmtDuration(sec) : '–' },
    { label: 'Bewegtes Gewicht', value: rpFmtKg(vol) },
  ];
  if (kcal) kpis.push({ label: 'Verbrauch', value: `${Math.round(kcal).toLocaleString('de-DE')} kcal`, sub: 'geschätzt' });
  else kpis.push({ label: 'Sätze', value: String(list.reduce((a, s) => a + rpSetsOf(s), 0)) });
  rpKpiRow(ctx, kpis);

  if (rpDaysBetween(from, to) > 1 && list.length){
    const B = rpBuckets(from, to);
    const items = B.list.map(b => ({ label: b.label, value: list.filter(s => { const t = new Date(s.date); return t >= b.from && t <= b.to; }).reduce((a, s) => a + (s.durationSec || 0), 0) / 60 }));
    ctx.need(46);
    rpSectionTitle(ctx, 'Aktivität', `Trainingszeit je ${B.unit}`);
    rpBarChart(doc, mx, ctx.y + 2, cw, 30, items, [52, 58, 72], rpMinutes);
    ctx.y += 30 + 12;
  }

  if (!list.length){
    rpPanel(doc, mx, ctx.y, cw, 14);
    rpText(doc, 'In diesem Zeitraum wurde kein Training protokolliert.', mx + 5, ctx.y + 8.4, { size: 9, color: RP_SUB });
    return rpFinish(ctx, 'Trainingsprotokoll', rangeLabel);
  }
  ctx.need(30);
  rpSectionTitle(ctx, 'Einheiten', `${list.length}`);
  ctx.y += 1;
  list.forEach(s => rpSessionBlock(ctx, s));
  return rpFinish(ctx, 'Trainingsprotokoll', `${rangeLabel} · ${rpFmtDate(from, false)} – ${rpFmtDate(to)}`);
}

// Kopf einer Einheit (Datumskachel, Name, Uhrzeit/Dauer/kcal) + Übungszeilen.
function rpSessionBlock(ctx, s){
  const { doc, mx, cw } = ctx;
  const d = new Date(s.date);
  const kcal = estimateSessionKcal(s);
  ctx.need(34);
  const y = ctx.y;
  rpPanel(doc, mx, y, cw, 17, RP_PANEL);
  rpDateTile(doc, mx + 2, y + 2, d, true);
  rpText(doc, rpSessionName(s), mx + 19, y + 7.4, { size: 10.5, bold: true });
  const meta = [`${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}`, `${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`];
  rpText(doc, meta.join(' · '), mx + 19, y + 12.4, { size: 7.5, color: RP_SUB });
  let x = mx + cw - 4;
  const stat = (v, l) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
    const w = Math.max(doc.getTextWidth(rpT(v)), 12);
    rpText(doc, v, x, y + 8, { size: 9.5, bold: true, align: 'right' });
    rpText(doc, l, x, y + 12.4, { size: 6, color: RP_SUB, align: 'right' });
    x -= w + 8;
  };
  if (kcal != null) stat(`${kcal}`, 'kcal');
  const v = sessionVolumeKg(s); if (v > 0) stat(rpFmtKg(v), 'Volumen');
  stat(s.durationSec ? fmtDuration(s.durationSec) : '–', 'Dauer');
  if (s.deloadUsed) rpBadge(doc, 'Deload', x - 14, y + 8, 'grey');
  else if (s.excludeFromStats){
    const reason = (typeof sessionExclusionLabel === 'function' && sessionExclusionLabel(s)) || 'Ohne Statistik';
    rpText(doc, reason, x, y + 8, { size: 7, color: RP_SUB, align: 'right' });
  }
  ctx.y += 17 + 1.5;
  (s.entries || []).forEach(e => rpExerciseRow(ctx, e, {}));
  ctx.y += 8;
}

// ---------------------------------------------------------------------------------------
// Essen
// ---------------------------------------------------------------------------------------
function rpMacroDonut(ctx, x, y, w, h, totals){
  const { doc } = ctx;
  rpPanel(doc, x, y, w, h);
  rpText(doc, 'Makros', x + 4, y + 6, { size: 7.5, bold: true, color: RP_SUB });
  const k = RP_MACRO.map(m => (totals[m[1]] || 0) * m[2]);
  const tot = k.reduce((a, b) => a + b, 0) || 1;
  pdfDrawDonutChart(doc, x + 15, y + h / 2 + 3, 10.5, 6.6, RP_MACRO.map((m, i) => ({ value: k[i], color: m[3] })), null, null);
  RP_MACRO.forEach((m, i) => {
    const yy = y + h / 2 - 3.5 + i * 7;
    doc.setFillColor(...rpRgb(m[3])); doc.circle(x + 31, yy - 1.1, 1.1, 'F');
    rpText(doc, m[0], x + 34, yy, { size: 7.5 });
    rpText(doc, Math.round(k[i] / tot * 100) + ' %', x + w - 4, yy, { size: 7.5, bold: true, align: 'right' });
  });
}

function rpFoodKpis(ctx, t, days){
  const g = (typeof ftGoals !== 'undefined' && ftGoals) || {};
  const per = days ? ' / Tag' : '';
  const k = (label, key, unit) => {
    const v = t[key];
    const goal = g[key];
    return { label: (days ? 'Ø ' : '') + label, value: `${Math.round(v).toLocaleString('de-DE')} ${unit}`, progress: goal ? v / goal : null, sub: goal ? `${Math.round(v / goal * 100)} %` : null,
      barColor: key === 'kcal' ? RP_FOOD : rpRgb((RP_MACRO.find(m => m[1] === key) || [0, 0, 0, '#888888'])[3]) };
  };
  rpKpiRow(ctx, [k('Kalorien', 'kcal', 'kcal'), k('Protein', 'p', 'g'), k('Kohlenhydrate', 'c', 'g'), k('Fett', 'f', 'g')], { h: 24 });
}

function rpMealTable(ctx, iso, day){
  const { doc, mx, cw } = ctx;
  FT_MEAL_KEYS.forEach(mealKey => {
    const entries = day[mealKey] || [];
    if (!entries.length) return;
    ctx.need(16);
    rpText(doc, FT_MEAL_LABELS[mealKey].toUpperCase(), mx + 2, ctx.y + 3, { size: 6.8, bold: true, color: RP_SUB, space: 0.4 });
    rpText(doc, `${ftMealTotal(iso, mealKey)} kcal`, mx + cw - 2, ctx.y + 3, { size: 7, bold: true, color: RP_SUB, align: 'right' });
    doc.setDrawColor(...RP_INK); doc.setLineWidth(0.3); doc.line(mx, ctx.y + 4.8, mx + cw, ctx.y + 4.8);
    ctx.y += 5.2;
    entries.forEach((e, i) => {
      let qty = e.kind === 'mealGroup' ? `${ftPortionLabel(e.portion)} Portion`
        : (e.kind === 'manual' ? (e.amountG ? `ca. ${formatGermanNumber(e.amountG)} g` : 'manuell') : (e.unitMode === 'piece' ? `${ftFormatNum(e.pieceCount)} × ${e.pieceLabel}` : (e.amountG != null ? `${ftFormatNum(e.amountG)} g` : '')));
      if (/undefined|NaN/.test(qty)) qty = '';
      const items = e.kind === 'mealGroup' ? (e.items || []) : [];
      const h = (qty ? 8.6 : 6.6) + items.length * 3.6;
      ctx.need(h);
      if (i % 2 === 1){ doc.setFillColor(...RP_PANEL); doc.rect(mx, ctx.y, cw, h, 'F'); }
      rpText(doc, rpFitText(doc, e.name, 100, 8.5, true), mx + 2, ctx.y + (qty ? 4 : 4.4), { size: 8.5, bold: true });
      if (qty) rpText(doc, qty, mx + 2, ctx.y + 7.3, { size: 6.8, color: RP_SUB });
      const my = ctx.y + (qty ? 5.6 : 4.4);
      rpText(doc, `P ${Math.round(e.p)}  ·  KH ${Math.round(e.c)}  ·  F ${Math.round(e.f)}`, mx + cw - 26, my, { size: 7, color: RP_SUB, align: 'right' });
      rpText(doc, `${Math.round(e.kcal)}`, mx + cw - 9, my, { size: 9, bold: true, align: 'right' });
      rpText(doc, 'kcal', mx + cw - 2, my, { size: 6.3, color: RP_SUB, align: 'right' });
      items.forEach((it, j) => {
        const iq = it.unitMode === 'piece' ? `${ftFormatNum(it.pieceCount * e.portion)} × ${it.pieceLabel}` : `${Math.round(it.amountG * e.portion)} g`;
        rpText(doc, rpFitText(doc, `${it.name} · ${iq} · ${Math.round(it.kcal * e.portion)} kcal`, 130, 6.8, false), mx + 5, ctx.y + 10.6 + j * 3.6, { size: 6.8, color: RP_SUB });
      });
      ctx.y += h;
    });
    ctx.y += 5;
  });
}

function rpBuildFoodPeriodPdf(from, to, rangeLabel, isoDays){
  const ctx = rpNewDoc();
  const { doc, mx, cw } = ctx;
  const tracked = isoDays.map(iso => ({ iso, date: iso, t: ftDayTotalsForISO(iso) })).filter(d => d.t);
  const avgDays = ftDaysForAverage(tracked);
  const n = avgDays.length || 1;
  const avg = { kcal: 0, p: 0, c: 0, f: 0 };
  avgDays.forEach(d => { avg.kcal += d.t.kcal / n; avg.p += d.t.p / n; avg.c += d.t.c / n; avg.f += d.t.f / n; });
  rpCover(ctx, { kicker: 'Ernährungsprotokoll', title: rangeLabel, sub: `${rpFmtDate(from, false)} – ${rpFmtDate(to)}`, big: `${tracked.length}`, bigLabel: `von ${isoDays.filter(x => x <= rpISO(new Date())).length} Tagen erfasst`, bigSize: 36 });
  if (!tracked.length){
    rpPanel(doc, mx, ctx.y, cw, 14);
    rpText(doc, 'In diesem Zeitraum wurde nichts protokolliert.', mx + 5, ctx.y + 8.4, { size: 9, color: RP_SUB });
    return rpFinish(ctx, 'Ernährungsprotokoll', rangeLabel);
  }
  rpSectionTitle(ctx, 'Durchschnitt', 'je erfasstem Tag');
  rpFoodKpis(ctx, avg, true);
  // Tagesverlauf + Makros
  const g = (typeof ftGoals !== 'undefined' && ftGoals) || {};
  const chartW = cw - 74;
  rpPanel(doc, mx, ctx.y, chartW, 52);
  rpText(doc, 'Kalorien je Tag', mx + 4, ctx.y + 6, { size: 7.5, bold: true, color: RP_SUB });
  const items = isoDays.map(iso => { const t = ftDayTotalsForISO(iso); const dd = ftParseISO(iso); return { label: isoDays.length <= 7 ? dd.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') : String(dd.getDate()), value: t ? t.kcal : 0 }; });
  rpBarChart(doc, mx + 3, ctx.y + 9, chartW - 7, 40, items, RP_FOOD, v => rpShortNum(v), { goal: g.kcal || null });
  rpMacroDonut(ctx, mx + chartW + 4, ctx.y, cw - chartW - 4, 52, avg);
  ctx.y += 52 + 12;
  // Höchster / niedrigster Tag
  if (tracked.length > 1){
    const hi = tracked.reduce((a, d) => d.t.kcal > a.t.kcal ? d : a), lo = avgDays.reduce((a, d) => d.t.kcal < a.t.kcal ? d : a);
    const onGoal = g.kcal ? tracked.filter(d => Math.abs(d.t.kcal - g.kcal) <= g.kcal * 0.1).length : null;
    const pGoal = g.p ? tracked.filter(d => d.t.p >= g.p).length : null;
    const ex = [
      { label: 'Höchster Tag', value: `${hi.t.kcal.toLocaleString('de-DE')} kcal`, sub: rpFmtDate(ftParseISO(hi.iso), false) },
      { label: 'Niedrigster Tag', value: `${lo.t.kcal.toLocaleString('de-DE')} kcal`, sub: rpFmtDate(ftParseISO(lo.iso), false) },
    ];
    if (onGoal != null) ex.push({ label: 'Im Kalorienziel ±10 %', value: `${onGoal} von ${tracked.length}`, sub: 'Tagen' });
    if (pGoal != null) ex.push({ label: 'Proteinziel erreicht', value: `${pGoal} von ${tracked.length}`, sub: 'Tagen' });
    rpKpiRow(ctx, ex, { h: 22 });
  }
  // Tage im Detail
  ctx.newPage();
  rpSectionTitle(ctx, 'Tage im Detail', `${tracked.length}`);
  ctx.y += 1;
  tracked.forEach(({ iso, t }) => {
    ctx.need(30);
    const d = ftParseISO(iso);
    const y = ctx.y;
    rpPanel(doc, mx, y, cw, 17);
    rpDateTile(doc, mx + 2, y + 2, d, true);
    rpText(doc, d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), mx + 19, y + 7.4, { size: 10.5, bold: true });
    rpText(doc, `Protein ${t.p} g · Kohlenhydrate ${t.c} g · Fett ${t.f} g`, mx + 19, y + 12.4, { size: 7.5, color: RP_SUB });
    rpText(doc, t.kcal.toLocaleString('de-DE'), mx + cw - 4, y + 8.4, { size: 13, bold: true, align: 'right' });
    rpText(doc, g.kcal ? `kcal · ${Math.round(t.kcal / g.kcal * 100)} % vom Ziel` : 'kcal', mx + cw - 4, y + 12.6, { size: 6.3, color: RP_SUB, align: 'right' });
    ctx.y += 17 + 4;
    const day = (typeof ftDays !== 'undefined' && ftDays[iso]) || {};
    rpMealTable(ctx, iso, day);
    ctx.y += 3;
  });
  return rpFinish(ctx, 'Ernährungsprotokoll', `${rangeLabel} · ${rpFmtDate(from, false)} – ${rpFmtDate(to)}`);
}

function rpBuildFoodDayPdf(iso){
  const ctx = rpNewDoc();
  const { doc, mx, cw } = ctx;
  const d = ftParseISO(iso);
  const t = ftComputeTotals(iso);
  const day = ftGetDay(iso);
  const daySessions = ftSessionsOnDay(iso);
  rpCover(ctx, { kicker: 'Tagesbericht', title: d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), sub: String(d.getFullYear()),
    big: `${Math.round(t.kcal).toLocaleString('de-DE')}`, bigLabel: 'kcal gegessen', bigSize: 30 });
  rpSectionTitle(ctx, 'Ernährung');
  rpFoodKpis(ctx, t, false);
  const kcalIn = Math.round(t.kcal);
  const kcalOut = daySessions.reduce((a, s) => a + (estimateSessionKcal(s) || 0), 0);
  rpMacroDonut(ctx, mx, ctx.y, 80, 40, t);
  // Mahlzeiten-Verteilung
  const x2 = mx + 84, w2 = cw - 84;
  rpPanel(doc, x2, ctx.y, w2, 40);
  rpText(doc, 'Mahlzeiten', x2 + 4, ctx.y + 6, { size: 7.5, bold: true, color: RP_SUB });
  const meals = FT_MEAL_KEYS.map(k => [FT_MEAL_LABELS[k], ftMealTotal(iso, k)]);
  const maxM = Math.max(1, ...meals.map(m => m[1]));
  meals.forEach((m, i) => {
    const yy = ctx.y + 13 + i * 6.6;
    rpText(doc, m[0], x2 + 4, yy + 1, { size: 7.5 });
    const bx = x2 + 30, bw = w2 - 30 - 20;
    doc.setFillColor(...rpTint(RP_FOOD, 0.8)); doc.roundedRect(bx, yy - 1.2, bw, 2.4, 1.2, 1.2, 'F');
    if (m[1] > 0){ doc.setFillColor(...RP_FOOD); doc.roundedRect(bx, yy - 1.2, Math.max(2.4, bw * m[1] / maxM), 2.4, 1.2, 1.2, 'F'); }
    rpText(doc, `${m[1]} kcal`, x2 + w2 - 4, yy + 1, { size: 7.5, bold: true, align: 'right' });
  });
  ctx.y += 40 + 12;
  if (kcalOut){
    ctx.need(24);
    rpKpiRow(ctx, [
      { label: 'Gegessen', value: `${kcalIn.toLocaleString('de-DE')} kcal` },
      { label: 'Training (geschätzt)', value: `${kcalOut.toLocaleString('de-DE')} kcal` },
      { label: 'Netto', value: `${(kcalIn - kcalOut).toLocaleString('de-DE')} kcal` },
    ], { h: 21 });
  }
  ctx.need(30);
  rpSectionTitle(ctx, 'Mahlzeiten');
  ctx.y += 1;
  if (FT_MEAL_KEYS.every(k => !(day[k] || []).length)){
    rpPanel(doc, mx, ctx.y, cw, 14);
    rpText(doc, 'Nichts eingetragen.', mx + 5, ctx.y + 8.4, { size: 9, color: RP_SUB });
    ctx.y += 22;
  } else rpMealTable(ctx, iso, day);
  ctx.y += 4;
  ctx.need(40);
  rpSectionTitle(ctx, 'Training');
  ctx.y += 1;
  if (!daySessions.length){
    rpPanel(doc, mx, ctx.y, cw, 14);
    rpText(doc, 'Kein Training an diesem Tag.', mx + 5, ctx.y + 8.4, { size: 9, color: RP_SUB });
    ctx.y += 22;
  } else daySessions.forEach(s => rpSessionBlock(ctx, s));
  return rpFinish(ctx, 'Tagesbericht', rpFmtDate(d));
}
