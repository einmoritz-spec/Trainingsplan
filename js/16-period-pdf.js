/* =========================================================================================
   ZEITRAUM-EXPORTE ALS PDF (Woche / Monat, Training und Ernährung)

   Zweck: Eine Datei, die man z. B. an einen Gesundheits-Assistenten weiterreichen kann, damit
   dieser die Einheiten bzw. Mahlzeiten in eine Health-App überträgt. Die PDFs sind deshalb
   bewusst als LESBARE PROTOKOLLE aufgebaut (Datum, Uhrzeit, Dauer, kcal, Sätze bzw. Mahlzeiten
   mit Mengen und Makros) statt als reine Zusammenfassung — ein Assistent kann daraus jeden
   einzelnen Eintrag übernehmen.

   HINWEIS (gilt wie schon bei ftExportDaySnapshotPdf(), 15b-food-day.js): Google Health Connect
   nimmt keine PDFs als strukturierte Messwerte entgegen. Die Datei ist zum Weitergeben und
   manuellen/assistierten Übertragen gedacht, nicht als automatischer Datenimport.

   Aufgerufen wird alles über openPeriodExportPopup() — angebunden an den PDF-Button unter
   jedem Monat der Trainings-Monatsübersicht (monthOverviewBlockHTML(), 05-calendar.js) und der
   Essenstracker-Monatsübersicht (ftMonthBlockHTML(), 15b-food-day.js). Von dort aus wählt man
   "Ganzer Monat" oder eine einzelne Kalenderwoche.

   Nutzt dieselben jsPDF-Bauhelfer wie die bestehenden Exporte (ensureJsPdfLoaded, pdfSafeText,
   pdfCardBox, downloadBlob aus 12-session-summary.js / 04-utils.js), damit Optik, Zeichensatz-
   Behandlung (WinAnsi) und Lazy-Load identisch bleiben.
   ========================================================================================= */

// ---------------------------------------------------------------------------------------
// Datums-Helfer (bewusst lokal: die App hat keine gemeinsame Wochen-Utility, und die
// Essenstracker-Varianten arbeiten mit ISO-Strings, der Trainingsteil mit Date-Objekten)
// ---------------------------------------------------------------------------------------
function periodISO(d){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function periodMondayOf(date){
  const x = new Date(date);
  x.setHours(0,0,0,0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Montag als Wochenstart, wie im Wochenstreifen
  return x;
}
// ISO-8601-Kalenderwoche (Woche 1 = die mit dem ersten Donnerstag des Jahres) — dieselbe
// Zählung, die Kalender-Apps und Health-Apps in Deutschland verwenden.
function periodIsoWeekNumber(date){
  const d = new Date(date);
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  firstThursday.setDate(firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7));
  return 1 + Math.round((d - firstThursday) / (7 * 24 * 3600 * 1000));
}
// Alle Kalenderwochen, die mindestens einen Tag des Monats enthalten. Die Wochen werden NICHT
// am Monatsrand abgeschnitten: Eine Woche als Trainings-/Ernährungseinheit ergibt nur komplett
// Sinn (Mo–So), und für die Health-App ist der volle Wochenverlauf die nützlichere Angabe.
function periodWeeksInMonth(year, month){
  const lastDay = new Date(year, month + 1, 0);
  const weeks = [];
  let cursor = periodMondayOf(new Date(year, month, 1));
  while (cursor <= lastDay){
    const to = new Date(cursor);
    to.setDate(cursor.getDate() + 6);
    weeks.push({ from: new Date(cursor), to });
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() + 7);
  }
  return weeks;
}
function periodShortDate(d){
  return d.toLocaleDateString('de-DE', { day:'2-digit', month:'2-digit' });
}
function periodLongDate(d){
  return d.toLocaleDateString('de-DE', { weekday:'short', day:'2-digit', month:'2-digit', year:'numeric' });
}
function periodRangeLabel(from, to){
  return `${periodShortDate(from)}–${to.toLocaleDateString('de-DE', { day:'2-digit', month:'2-digit', year:'numeric' })}`;
}
// Alle Tage eines Zeitraums als ISO-Strings, chronologisch.
function periodDayList(from, to){
  const out = [];
  const cur = new Date(from);
  cur.setHours(0,0,0,0);
  while (cur <= to){
    out.push(periodISO(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// Auswahl-Popup: "Ganzer Monat" oder einzelne Woche
// kind: 'training' | 'food'
// ---------------------------------------------------------------------------------------
function openPeriodExportPopup(kind, year, month){
  const existing = document.getElementById('periodExportOverlay');
  if (existing) existing.remove();
  const isFood = kind === 'food';
  const today = new Date(); today.setHours(0,0,0,0);
  // Startpunkt: der Monat, aus dem heraus geöffnet wurde; Woche = letzte (bereits begonnene) Woche darin.
  const st = { kind: 'month', month: new Date(year, month, 1), week: null };
  const monthEnd = new Date(year, month + 1, 0);
  st.week = periodMondayOf(monthEnd > today ? today : monthEnd);

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'periodExportOverlay';
  document.body.appendChild(overlay);
  pushOverlayState(remove);
  function remove(){ const el = document.getElementById('periodExportOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  const chevron = dir => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${dir < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}"/></svg>`;

  function range(){
    if (st.kind === 'month'){
      const from = st.month, to = new Date(from.getFullYear(), from.getMonth() + 1, 0);
      return { from, to, title: `${MONTH_NAMES_DE[from.getMonth()]} ${from.getFullYear()}`, sub: periodRangeLabel(from, to),
        label: `${MONTH_NAMES_DE[from.getMonth()]} ${from.getFullYear()}`, file: `${from.getFullYear()}-${String(from.getMonth()+1).padStart(2,'0')}`,
        canNext: new Date(from.getFullYear(), from.getMonth() + 1, 1) <= today };
    }
    const from = st.week, to = new Date(from); to.setDate(to.getDate() + 6);
    const kw = periodIsoWeekNumber(from);
    const nextMon = new Date(from); nextMon.setDate(nextMon.getDate() + 7);
    return { from, to, title: `KW ${kw} · ${from.getFullYear()}`, sub: periodRangeLabel(from, to),
      label: `KW ${kw} · ${periodRangeLabel(from, to)}`, file: `${from.getFullYear()}-KW${String(kw).padStart(2,'0')}`, canNext: nextMon <= today };
  }
  function preview(r){
    if (isFood){
      const days = periodDayList(r.from, r.to).map(iso => ({ date: iso, t: ftDayTotalsForISO(iso) })).filter(d => d.t);
      const avgDays = ftDaysForAverage(days);
      const avg = k => avgDays.length ? Math.round(avgDays.reduce((a, d) => a + d.t[k], 0) / avgDays.length) : null;
      return { ok: days.length > 0, cells: [[String(days.length), days.length === 1 ? 'Tag erfasst' : 'Tage erfasst'], [avg('kcal') != null ? avg('kcal').toLocaleString('de-DE') : '–', 'Ø kcal'], [avg('p') != null ? avg('p') + ' g' : '–', 'Ø Protein']] };
    }
    const list = periodSessionsInRange(r.from, r.to);
    const sec = list.reduce((a, s) => a + (s.durationSec || 0), 0);
    const vol = list.reduce((a, s) => a + sessionVolumeKg(s), 0);
    return { ok: list.length > 0, cells: [[String(list.length), list.length === 1 ? 'Einheit' : 'Einheiten'], [sec ? fmtDuration(sec) : '–', 'Trainingszeit'], [rpFmtKg(vol), 'bewegt']] };
  }
  function render(){
    const r = range(), pv = preview(r);
    overlay.innerHTML = `
      <div class="add-exercise-modal rp-modal">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">${isFood ? 'Ernährung' : 'Trainings'} als PDF</div>
          <button class="add-exercise-modal-close" id="periodExportClose" aria-label="Schließen">✕</button>
        </div>
        <div class="add-exercise-modal-body">
          <div class="sd-seg rp-seg">
            <button type="button" class="period-btn sd-seg-btn ${st.kind === 'week' ? 'active' : ''}" data-pkind="week">Woche</button>
            <button type="button" class="period-btn sd-seg-btn ${st.kind === 'month' ? 'active' : ''}" data-pkind="month">Monat</button>
          </div>
          <div class="rp-range">
            <button type="button" class="rp-step" id="pPrev" aria-label="Früher">${chevron(-1)}</button>
            <div class="rp-range-mid"><b>${esc(r.title)}</b><span>${esc(r.sub)}</span></div>
            <button type="button" class="rp-step" id="pNext" aria-label="Später" ${r.canNext ? '' : 'disabled'}>${chevron(1)}</button>
          </div>
          <div class="rp-preview">${pv.cells.map(c => `<div><b>${esc(c[0])}</b><span>${c[1]}</span></div>`).join('')}</div>
        </div>
        <div class="pop-actions">
          <button class="btn btn-ghost" id="pCancel" type="button">Abbrechen</button>
          <button class="btn btn-primary" id="pGo" type="button" ${pv.ok ? '' : 'disabled'}>PDF erstellen</button>
        </div>
      </div>`;
    document.getElementById('periodExportClose').onclick = close;
    document.getElementById('pCancel').onclick = close;
    overlay.querySelectorAll('[data-pkind]').forEach(b => b.onclick = () => { st.kind = b.dataset.pkind; render(); });
    document.getElementById('pPrev').onclick = () => {
      if (st.kind === 'month') st.month = new Date(st.month.getFullYear(), st.month.getMonth() - 1, 1);
      else { st.week = new Date(st.week); st.week.setDate(st.week.getDate() - 7); }
      render();
    };
    document.getElementById('pNext').onclick = () => {
      if (!range().canNext) return;
      if (st.kind === 'month') st.month = new Date(st.month.getFullYear(), st.month.getMonth() + 1, 1);
      else { st.week = new Date(st.week); st.week.setDate(st.week.getDate() + 7); }
      render();
    };
    document.getElementById('pGo').onclick = () => {
      close();
      const label = st.kind === 'month' ? r.label : `KW ${periodIsoWeekNumber(r.from)}`;
      if (isFood) exportFoodPeriodPdf(r.from, r.to, label, r.file);
      else exportTrainingPeriodPdf(r.from, r.to, label, r.file);
    };
  }
  render();
}

// ---------------------------------------------------------------------------------------
// Gemeinsames PDF-Grundgerüst (Kopfzeile, Seitenumbruch-Helfer)
// ---------------------------------------------------------------------------------------
function periodPdfStart(title, subtitle){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const ctx = {
    doc,
    marginX: 16,
    pageWidth: 210 - 32,
    pageBottom: 282,
    y: 20,
  };
  ctx.ensureSpace = (need) => { if (ctx.y + need > ctx.pageBottom){ doc.addPage(); ctx.y = 20; } };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(20);
  doc.text(pdfSafeText(title), ctx.marginX, ctx.y);
  ctx.y += 9;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(60);
  doc.text(pdfSafeText(subtitle), ctx.marginX, ctx.y);
  ctx.y += 10;
  doc.setDrawColor(210);
  doc.line(ctx.marginX, ctx.y, 210 - ctx.marginX, ctx.y);
  ctx.y += 8;
  return ctx;
}
// Kennzahlen-Kasten im Stil der bestehenden PDFs (gleiche Optik wie im Tages-Snapshot).
function periodPdfSummaryBox(ctx, parts){
  const { doc, marginX, pageWidth } = ctx;
  const boxH = 16;
  ctx.ensureSpace(boxH + 4);
  pdfCardBox(doc, marginX, ctx.y, pageWidth, boxH);
  const colW = pageWidth / parts.length;
  parts.forEach((p, i) => {
    const cx = marginX + colW * i + colW / 2;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor(30);
    doc.text(pdfSafeText(String(p.value)), cx, ctx.y + 8, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(130);
    doc.text(pdfSafeText(p.label), cx, ctx.y + 12.5, { align: 'center' });
  });
  ctx.y += boxH + 8;
}
function periodPdfDayHeading(ctx, text, rightText){
  const { doc, marginX } = ctx;
  ctx.ensureSpace(12);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(20);
  doc.text(pdfSafeText(text), marginX, ctx.y);
  if (rightText){
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(120);
    doc.text(pdfSafeText(rightText), 210 - marginX, ctx.y, { align: 'right' });
  }
  ctx.y += 2;
  doc.setDrawColor(225);
  doc.line(marginX, ctx.y, 210 - marginX, ctx.y);
  ctx.y += 5;
}
function periodPdfFinish(ctx, fileName){
  // Fußzeile auf jeder Seite: Herkunft der Datei, damit beim Weiterreichen klar ist, worum es
  // sich handelt und wann der Stand erzeugt wurde.
  const { doc } = ctx;
  const total = doc.internal.getNumberOfPages();
  const stamp = new Date().toLocaleDateString('de-DE', { day:'2-digit', month:'2-digit', year:'numeric' });
  for (let i = 1; i <= total; i++){
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(150);
    doc.text(pdfSafeText(`Trainingsplan-App · erstellt am ${stamp}`), 16, 289);
    doc.text(pdfSafeText(`Seite ${i} / ${total}`), 194, 289, { align: 'right' });
  }
  downloadBlob(doc.output('blob'), fileName);
  ftToast('PDF erstellt');
}
async function periodPdfReady(){
  await ensureJsPdfLoaded();
  if (!window.jspdf || !window.jspdf.jsPDF){ ftToast('PDF-Erstellung nicht verfügbar'); return false; }
  return true;
}

// ---------------------------------------------------------------------------------------
// TRAINING: alle Einheiten eines Zeitraums
// ---------------------------------------------------------------------------------------
function periodSessionsInRange(from, to){
  const start = new Date(from); start.setHours(0,0,0,0);
  const end = new Date(to); end.setHours(23,59,59,999);
  return (typeof sessions !== 'undefined' ? sessions : [])
    .filter(s => { const d = new Date(s.date); return d >= start && d <= end; })
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}
async function exportTrainingPeriodPdf(from, to, rangeLabel, fileSuffix){
  if (!(await periodPdfReady())) return;
  if (typeof ensureSessionsFullyLoaded === 'function') await ensureSessionsFullyLoaded();
  const list = periodSessionsInRange(from, to);
  downloadBlob(rpBuildTrainingPeriodPdf(from, to, rangeLabel, list), `Trainingsprotokoll-${fileSuffix}.pdf`);
  if (typeof ftToast === 'function') ftToast('PDF erstellt');
}

// ---------------------------------------------------------------------------------------
// ERNÄHRUNG: alle Tage eines Zeitraums
// ---------------------------------------------------------------------------------------
async function exportFoodPeriodPdf(from, to, rangeLabel, fileSuffix){
  if (!(await periodPdfReady())) return;
  downloadBlob(rpBuildFoodPeriodPdf(from, to, rangeLabel, periodDayList(from, to)), `Ernaehrungsprotokoll-${fileSuffix}.pdf`);
  if (typeof ftToast === 'function') ftToast('PDF erstellt');
}
