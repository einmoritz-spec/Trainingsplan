/* ---------------------------------------------------
   08c-stats-progress-list.js
   ---------------------------------------------------
   Teil 3/3 der ehemals einzelnen 08-stats-progress.js — reiner Dateigrößen-
   Split ohne inhaltliche Änderung, siehe Kopf von 08a-stats-progress-charts.js.
   Läuft nach 08a/08b.
   Inhalt: renderProgressList(), die Sichtbarkeits-/Reihenfolge-Einstellungen
   der Progress-Kacheln, sowie renderExerciseProgress() (Detailseite je Übung).
--------------------------------------------------- */
// "Alle Übungen" (Liste nach Muskelgruppen) unter dem Dashboard auf-/zugeklappt

/* ---------- Neues Design: Übungsübersicht + Übungsdetail ---------- */
// Kleiner Verlauf (Linie + Endpunkt) für Zeilen und Kennzahlen.
function exSparkSVG(series, color, w, h){
  w = w || 62; h = h || 26;
  const d = (series || []).filter(v => typeof v === 'number' && isFinite(v));
  if (d.length < 2) return '';
  const mn = Math.min(...d), mx = Math.max(...d), r = (mx - mn) || 1;
  const pts = d.map((v, i) => [i * (w - 4) / (d.length - 1) + 2, h - 3 - (v - mn) / r * (h - 8)]);
  const ln = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
  const e = pts[pts.length - 1];
  return `<svg class="ex-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${ln}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="2.6" fill="${color}"/></svg>`;
}
function exDaysAgoText(dateIso){
  const d = new Date(dateIso); if (isNaN(d)) return '–';
  const a = new Date(); a.setHours(0,0,0,0); d.setHours(0,0,0,0);
  const n = Math.round((a - d) / 86400000);
  if (n <= 0) return 'heute';
  if (n === 1) return 'gestern';
  return `vor ${n} Tagen`;
}
let progressAllQuery = '';
// Eine Zeile der Gesamtübersicht: Gruppenfarbe links, Name + Ausrüstung, Einheiten (+ Rekord),
// rechts Verlauf, Bestwert und Veränderung zur vorigen Einheit.
function exOverviewRowHTML(name, color){
  const hist = exerciseHistory(name);
  if (!hist.length) return '';
  const last = hist[hist.length - 1];
  const isTime = !!last.isTime;
  const val = h => isTime ? h.maxSeconds : h.maxWeight;
  const series = hist.map(val);
  const prev = hist.length > 1 ? val(hist[hist.length - 2]) : null;
  const cur = val(last);
  const before = hist.slice(0, -1).filter(h => !h.deload).map(val);
  const isPR = !last.deload && before.length > 0 && cur > Math.max(...before);
  let deltaHTML = '';
  if (prev !== null){
    const dlt = Math.round((cur - prev) * 100) / 100;
    if (dlt === 0) deltaHTML = '<em class="ex-d flat">±0</em>';
    else if (dlt > 0) deltaHTML = `<em class="ex-d">▲ ${isTime ? fmtSec(dlt) : formatGermanNumber(dlt)}</em>`;
    else deltaHTML = `<em class="ex-d neg">▼ ${isTime ? fmtSec(Math.abs(dlt)) : formatGermanNumber(Math.abs(dlt))}</em>`;
  }
  let main, unit = '';
  if (isTime) main = fmtSec(cur);
  else { main = formatGermanNumber(cur); unit = ' kg'; }
  const m = name.match(NAME_TRAILING_PAREN);
  const title = m ? esc(m[1]) : esc(name);
  const hint = EXERCISE_NAME_HINTS[name] || (m ? m[2] : '');
  return `<div class="ex-row progress-row" data-name="${escapeHtmlAttr(name)}" data-search="${escapeHtmlAttr(name.toLowerCase())}" role="button" tabindex="0" style="--c:${color}">
    <div class="ex-row-text">
      <div class="ex-row-name">${title}</div>
      ${hint ? `<div class="ex-row-hint">${esc(hint)}</div>` : ''}
      <div class="ex-row-meta"><span>${hist.length} ${hist.length === 1 ? 'Einheit' : 'Einheiten'}${last.deload ? ' · Deload' : ''}</span>${isPR ? '<span class="dash-pr">Rekord</span>' : ''}</div>
    </div>
    <div class="ex-row-val">${exSparkSVG(series.slice(-8), color, 62, 28)}<div class="ex-row-num"><b>${main}<u>${unit}</u></b>${deltaHTML}</div></div>
  </div>`;
}
// Gruppiert alle Übungen mit protokollierten Daten nach Muskelgruppe.
function progressExerciseGroups(){
  const names = [...new Set([
    ...plan.exercises.map(e => e.name),
    ...sessions.flatMap(s => s.entries.map(e => e.name))
  ])].filter(name => exerciseHistory(name).length > 0);
  const groups = {};
  names.forEach(name => {
    const ex = plan.exercises.find(e => e.name === name);
    const g = (ex && ex.muscleGroup) || 'Sonstige';
    (groups[g] = groups[g] || []).push(name);
  });
  const ordered = MUSCLE_GROUP_ORDER.filter(g => groups[g]);
  Object.keys(groups).forEach(g => { if (!ordered.includes(g)) ordered.push(g); });
  return { groups, ordered, total: names.length };
}
// Eigene Seite „Alle Übungen“: Suche + aufklappbare Muskelgruppen mit Übungskarten.
function renderProgressAll(){
  const { groups, ordered, total } = progressExerciseGroups();
  app.innerHTML = `
    ${sdHeaderHTML('Alle Übungen')}
    <div class="ex-all">
      <div class="ex-all-head"><div class="ex-all-sub">${total} ${total === 1 ? 'Übung' : 'Übungen'} mit Verlauf · ${ordered.length} ${ordered.length === 1 ? 'Muskelgruppe' : 'Muskelgruppen'}</div></div>
      <input type="search" id="exAllSearch" class="ex-search" placeholder="Übung suchen" value="${escapeHtmlAttr(progressAllQuery)}" autocomplete="off">
      <div id="exAllBody"></div>
    </div>`;
  document.getElementById('btnBack').onclick = () => history.back();
  function draw(){
    const q = progressAllQuery.trim().toLowerCase();
    const html = ordered.map(g => {
      const color = muscleGroupColor(g);
      const names = groups[g].filter(n => !q || (n + exerciseAliases(n)).toLowerCase().includes(q));
      if (!names.length) return '';
      const isOpen = q ? true : progressGroupOpen.has(g);
      return `<div class="ex-group ex-acc ${isOpen ? 'open' : ''}" style="--c:${color}">
        <button class="muscle-group-header ex-acc-head" data-group="${escapeHtmlAttr(g)}" type="button">
          <i></i><b>${esc(g)}</b><span>${names.length} ${names.length === 1 ? 'Übung' : 'Übungen'}</span><em class="ex-acc-arrow">${isOpen ? '▾' : '▸'}</em>
        </button>
        <div class="muscle-group-body" style="display:${isOpen ? 'block' : 'none'}">
          ${names.map(n => exOverviewRowHTML(n, color)).join('')}
        </div>
      </div>`;
    }).join('');
    document.getElementById('exAllBody').innerHTML = html || '<div class="history-empty">Keine Übung gefunden.</div>';
    app.querySelectorAll('#exAllBody .muscle-group-header').forEach(btn => {
      btn.onclick = () => {
        const g = btn.dataset.group;
        if (progressGroupOpen.has(g)) progressGroupOpen.delete(g); else progressGroupOpen.add(g);
        draw();
      };
    });
    app.querySelectorAll('#exAllBody .progress-row').forEach(row => {
      row.onclick = () => goProgressDetail(row.dataset.name);
    });
  }
  const search = document.getElementById('exAllSearch');
  search.oninput = () => { progressAllQuery = search.value; draw(); };
  draw();
}
function renderProgressList(){
  const dashTiles = dashboardTiles();
  const recentNames = dashRecentExerciseNames(3);
  app.innerHTML = `
    ${sdHeaderHTML('Statistik')}
    <div class="dash">
      ${dashboardHeroHTML()}
      <div class="dash-label">Kategorien</div>
      ${dashboardGridHTML(dashTiles)}
      ${dashboardFoodHTML()}
      <div class="dash-label">Übungen</div>
      ${recentNames.length ? `
      <div class="dash-ex-list">
        ${recentNames.map(dashExerciseRowHTML).join('')}
        <button type="button" class="dash-ex-more" id="btnAllExercises">Alle Übungen</button>
      </div>` : '<div class="history-empty">Noch keine Übung mit protokollierten Daten.</div>'}
    </div>
    <button class="btn btn-ghost btn-icon-label" id="btnProgressExportPdf" style="margin-top:18px;">
      <svg class="btn-icon-label-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"></path><path d="M5 13v-8a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2h-6.5"></path><path d="M3 19h9"></path><path d="M9 16l3 3l-3 3"></path></svg>
      Als PDF exportieren
    </button>
  `;

  document.getElementById('btnBack').onclick = () => history.back();
  dashTiles.forEach(t => {
    const el = document.getElementById(t.id);
    if (el) el.onclick = t.go;
  });
  document.getElementById('cardMuscleBalance').onclick = () => goMuscleBalance();
  dashboardFoodWire();
  const btnAllEx = document.getElementById('btnAllExercises');
  if (btnAllEx) btnAllEx.onclick = () => goProgressAll();
  document.getElementById('btnProgressExportPdf').onclick = () => openStatsReportPicker();

  app.querySelectorAll('.progress-row').forEach(row => {
    row.onclick = () => goProgressDetail(row.dataset.name);
  });
}

let exerciseProgressPeriod = 'month';

let exerciseProgressChartOpen = new Set();
let exerciseProgressAutoFor = null;
// Oben stehen nur die ersten drei sichtbaren Statistiken der (eigenen) Reihenfolge, der Rest
// liegt hinter "Mehr". Für eine einzelne übrige Statistik lohnt sich der Knopf nicht — dann
// stehen einfach alle vier da.
const PROGRESS_STATS_TOP = 3;
let exerciseProgressMoreOpen = false;
function splitProgressStats(visible, topCount){
  if (visible.length <= topCount + 1) return { top: visible.slice(), rest: [] };
  return { top: visible.slice(0, topCount), rest: visible.slice(topCount) };
}
// ---------- Statistik-Liste der Übungsdetailseite: entfernbar + per Drag umsortierbar ----------
// Standardreihenfolge der Statistik-Akkordeons — getrennt nach Kraft-/Gewichtsübungen ("weight")
// und Zeit-Übungen wie Plank ("time", siehe isTime-Zweig in renderExerciseProgress()).
const DEFAULT_PROGRESS_STAT_ORDER = {
  weight: ['maxWeight', 'rm1Max', 'volume', 'repsMax', 'cumulativeVolume', 'volumeMax', 'volumeAvg', 'rm10Max', 'rm10Avg', 'rm1Avg', 'repsAvg'],
  time: ['maxTime', 'totalTime', 'cardioDistance', 'cardioSpeed', 'cardioPower', 'cardioSteps', 'cardioClimb', 'cardioKcal']
};
// Generische Anzeigenamen der Statistiken — zentrale Quelle, damit dieselben Bezeichnungen sowohl
// in den Einstellungen (globale Grundauswahl) als auch im Bearbeiten-Popup einzelner Übungen
// (Override) verwendet werden.
const PROGRESS_STAT_LABELS = {
  weight: {
    maxWeight: 'Maximalgewicht je Einheit', cumulativeVolume: 'Bewegtes Gewicht (kumulativ)',
    volume: 'Trainingsvolumen je Einheit', volumeMax: 'Volumen Max (bester Satz)',
    volumeAvg: 'Volumen Ø', rm10Max: '10RM Max (geschätzt)', rm10Avg: '10RM Ø (geschätzt)',
    rm1Max: '1RM Max (geschätzt)', rm1Avg: '1RM Ø (geschätzt)', repsMax: 'Wdh Max je Einheit', repsAvg: 'Wdh Ø je Einheit'
  },
  time: {
    maxTime: 'Längste Haltezeit/Zeit je Einheit', totalTime: 'Gesamte Haltezeit/Zeit je Einheit',
    cardioDistance: 'Kardio: Strecke je Einheit', cardioSpeed: 'Kardio: Tempo Ø je Einheit', cardioPower: 'Kardio: Leistung Ø je Einheit',
    cardioSteps: 'Kardio: Schritte je Einheit', cardioClimb: 'Kardio: Höhenmeter je Einheit', cardioKcal: 'Kardio: kcal je Einheit'
  }
};
// Aktuell gültige Reihenfolge (gespeichert + per Drag angepasst, siehe wireProgressStatsReorder()),
// ergänzt um evtl. neue Statistik-Schlüssel, die darin noch fehlen (am Ende angehängt) — analog
// zu fullGroupOrder() für die Muskelgruppen-Reihenfolge im Übungs-Editor.
function progressStatsOrder(type){
  const stored = plan.progressStatsOrder && Array.isArray(plan.progressStatsOrder[type]) ? plan.progressStatsOrder[type] : null;
  const base = (stored && stored.length) ? stored.slice() : DEFAULT_PROGRESS_STAT_ORDER[type].slice();
  DEFAULT_PROGRESS_STAT_ORDER[type].forEach(k => { if (!base.includes(k)) base.push(k); });
  return base;
}
// Globale Grundauswahl (in den Einstellungen festgelegt) — gilt für ALLE Übungen dieser Art.
function progressStatsHidden(type){
  return (plan.progressStatsHidden && Array.isArray(plan.progressStatsHidden[type])) ? plan.progressStatsHidden[type] : [];
}
async function setProgressStatsOrder(type, order){
  plan.progressStatsOrder = plan.progressStatsOrder || {};
  plan.progressStatsOrder[type] = order;
  await saveJSON('plan', plan);
}
async function setProgressStatsHidden(type, hidden){
  plan.progressStatsHidden = plan.progressStatsHidden || {};
  plan.progressStatsHidden[type] = hidden;
  await saveJSON('plan', plan);
}
// Pro-Übung-Override (Bearbeiten-Popup auf der Übungsdetailseite): weicht NUR für diese eine
// Übung von der globalen Grundauswahl (Einstellungen) ab — anders als zuvor nicht mehr rein
// additiv (nur zusätzlich ausblenden), sondern in beide Richtungen: kann global sichtbare
// Statistiken für diese Übung abschalten UND global ausgeblendete für diese Übung wieder
// einschalten. Gespeichert als { [statKey]: true|false } — nur explizit umgeschaltete Keys
// stehen drin, alles andere folgt weiterhin der globalen Grundauswahl.
function progressStatsExerciseOverride(name){
  return (plan.progressStatsOverride && plan.progressStatsOverride[name]) ? plan.progressStatsOverride[name] : {};
}
async function setProgressStatsExerciseOverride(name, overrideObj){
  plan.progressStatsOverride = plan.progressStatsOverride || {};
  plan.progressStatsOverride[name] = overrideObj;
  await saveJSON('plan', plan);
}
// Effektive Sichtbarkeit einer Statistik für eine bestimmte Übung: Override (falls für diesen
// Key explizit gesetzt) schlägt die globale Grundauswahl.
function progressStatVisibleForExercise(type, name, key){
  const override = progressStatsExerciseOverride(name);
  if (Object.prototype.hasOwnProperty.call(override, key)) return !!override[key];
  return !progressStatsHidden(type).includes(key);
}


// Öffnet ein Popup mit ALLEN Statistiken dieser Übungsart (auch den in den Einstellungen global
// ausgeblendeten) als kompakte Checkbox-Liste — hier lässt sich NUR für diese eine Übung von der
// globalen Grundauswahl abweichen, in beide Richtungen: global sichtbare abschalten UND global
// ausgeblendete für diese Übung wieder einschalten (plan.progressStatsOverride, siehe
// progressStatVisibleForExercise()). Kein max-height:none mehr auf dem Modal (wie zuvor) — bei
// bis zu 11 Zeilen (Gewichtsübungen) muss der Standard-Scrollbereich
// (.new-exercise-modal-body{overflow-y:auto}, siehe CSS) greifen können, sonst ragt die Liste
// unscrollbar über den Bildschirmrand hinaus.
function openProgressStatsEditPrompt(type, order, labels, exerciseName, onToggle){
  const existing = document.getElementById('progressStatsEditOverlay');
  if (existing) existing.remove();

  const rowsHTML = order.map(key => {
    const isVisible = progressStatVisibleForExercise(type, exerciseName, key);
    return `
      <button class="stat-toggle-row ${isVisible ? 'checked' : ''}" data-stat-toggle="${key}" type="button" role="switch" aria-checked="${isVisible}">
        <span class="stat-toggle-check">✓</span>
        <span>${labels[key] || key}</span>
      </button>
    `;
  }).join('');

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'progressStatsEditOverlay';
  const soft = isSoftStyle();
  overlay.innerHTML = `
    <div class="add-exercise-modal">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">Statistiken auswählen${soft ? `<span class="modal-title-sub">Nur für ${esc(exerciseName)}</span>` : ''}</div>
        <button class="add-exercise-modal-close" id="progressStatsEditClose" aria-label="Schließen">✕</button>
      </div>
      <div class="new-exercise-modal-body">
        ${soft ? '' : `<div class="history-empty" style="margin-bottom:2px; padding:0 2px; text-align:left; background:none; border:none;">
          <span style="font-size:11px; color:var(--muted);">Gilt nur für diese Übung. Die Grundauswahl für alle Übungen legst du in den Einstellungen fest.</span>
        </div>`}
        ${rowsHTML}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  pushOverlayState(remove);

  function remove(){ const el = document.getElementById('progressStatsEditOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  document.getElementById('progressStatsEditClose').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  overlay.querySelectorAll('[data-stat-toggle]').forEach(btn => {
    btn.onclick = async () => {
      const key = btn.dataset.statToggle;
      const willBeOn = !btn.classList.contains('checked');
      const override = { ...progressStatsExerciseOverride(exerciseName), [key]: willBeOn };
      await setProgressStatsExerciseOverride(exerciseName, override);
      btn.classList.toggle('checked', willBeOn);
      btn.setAttribute('aria-checked', String(willBeOn));
      onToggle();
    };
  });
}

// Long-Press-Drag zum Umsortieren der Statistik-Akkordeons (analog wireMuscleGroupReorder(),
// siehe dort für die Basis-Choreografie: 350ms halten armiert den Drag, danach per
// window-weiten Pointer-Listenern weiterziehen; kurzes Antippen klappt stattdessen auf/zu).
// Scrollen während des Wartens auf den Long-Press läuft über manuelles window.scrollBy() (NICHT
// über natives touch-action:pan-y — das wurde hier zwischenzeitlich versucht für butterweiches
// Momentum-Scrollen, aber touch-action:pan-y erlaubt dem Browser, direkt im Compositor-Thread zu
// scrollen OHNE auf JavaScript zu warten; dadurch konnte er mitten im bereits laufenden Drag
// plötzlich doch die Kontrolle übernehmen — die Seite sprang weg, teils bis zum Pull-to-refresh
// am oberen Rand, komplett unabhängig davon, ob onMove() noch preventDefault() aufruft. touch-
// action:none zwingt den Browser, jede Bewegung zuerst durch JS laufen zu lassen — Drag-
// Zuverlässigkeit geht hier klar vor nativer Scroll-Anmutung).
// WICHTIG: opts.rerender darf NUR den Inhalt von containerSelector selbst neu aufbauen (z. B.
// container.innerHTML = ...), NICHT die komplette Seite (app.innerHTML) — sonst wird das hier
// oben per document.querySelector() eingefangene container-Element beim Armieren des Drags
// (rerender() läuft synchron beim Öffnen aller Akkordeons) durch ein neues, unverbundenes
// Element ersetzt und alle folgenden Pointer-Updates greifen ins Leere (Ursache für "Drag &
// Drop funktioniert nicht").
function wireProgressStatsReorder(containerSelector, opts){
  const LONG_PRESS_MS = 350;
  const MOVE_CANCEL_PX = 18;
  const container = document.querySelector(containerSelector);
  if (!container) return;

  container.querySelectorAll(':scope > .muscle-group > .muscle-group-header').forEach(header => {
    const key = header.dataset.group;
    let pressTimer = null, pointerId = null;
    let startX = 0, startY = 0, lastX = 0, lastY = 0;
    let mode = 'pending';
    let fromIndex = -1, targetIndex = -1, rowHeight = 0, dragEl = null, visibleOrder = null;

    const cleanupListeners = () => {
      clearTimeout(pressTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onMove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const dyStep = ev.clientY - lastY;
      lastX = ev.clientX; lastY = ev.clientY;

      if (mode === 'pending'){
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (Math.abs(dx) > MOVE_CANCEL_PX || Math.abs(dy) > MOVE_CANCEL_PX){
          mode = 'scrolling';
          clearTimeout(pressTimer);
          window.scrollBy(0, -dyStep);
        }
        return;
      }
      if (mode === 'scrolling'){ window.scrollBy(0, -dyStep); return; }
      if (mode !== 'dragging' || !dragEl) return;
      ev.preventDefault();
      const dy = ev.clientY - startY;
      dragEl.style.transform = `translateY(${dy}px) scale(1.01)`;
      dragEl.style.boxShadow = '0 8px 16px rgba(0,0,0,0.4)';
      const shift = Math.round(dy / rowHeight);
      const newTarget = Math.max(0, Math.min(visibleOrder.length - 1, fromIndex + shift));
      if (newTarget !== targetIndex){
        targetIndex = newTarget;
        const groupEls = Array.from(container.querySelectorAll(':scope > .muscle-group'));
        groupEls.forEach((t, i) => {
          if (t === dragEl) return;
          let offset = 0;
          if (fromIndex < targetIndex && i > fromIndex && i <= targetIndex) offset = -rowHeight;
          else if (fromIndex > targetIndex && i < fromIndex && i >= targetIndex) offset = rowHeight;
          t.style.transform = offset ? `translateY(${offset}px)` : '';
        });
      }
    };

    const onUp = (ev) => {
      if (ev.pointerId !== pointerId) return;
      cleanupListeners();
      if (mode === 'dragging' && dragEl){
        const groupEls = Array.from(container.querySelectorAll(':scope > .muscle-group'));
        groupEls.forEach(t => { t.style.transform=''; t.style.transition=''; t.style.boxShadow=''; t.style.zIndex=''; });
        if (targetIndex !== fromIndex && visibleOrder){
          const arr = visibleOrder.slice();
          const [moved] = arr.splice(fromIndex, 1);
          arr.splice(targetIndex, 0, moved);
          opts.commitOrder(arr);
        } else {
          opts.rerender();
        }
      } else if (mode !== 'scrolling'){
        if (opts.openSet.has(key)) opts.openSet.delete(key); else opts.openSet.add(key);
        opts.rerender();
      }
    };
    const onCancel = (ev) => { if (ev.pointerId !== pointerId) return; cleanupListeners(); };

    header.addEventListener('pointerdown', (e) => {
      pointerId = e.pointerId;
      startX = e.clientX; startY = e.clientY; lastX = startX; lastY = startY;
      mode = 'pending'; fromIndex = -1; targetIndex = -1; dragEl = null; visibleOrder = null;

      pressTimer = setTimeout(() => {
        if (mode !== 'pending') return;
        opts.openSet.clear();
        opts.rerender();
        const freshHeader = container.querySelector(`.muscle-group-header[data-group="${CSS.escape(key)}"]`);
        dragEl = freshHeader ? freshHeader.closest('.muscle-group') : null;
        if (!dragEl) return;
        visibleOrder = Array.from(container.querySelectorAll(':scope > .muscle-group'))
          .map(g => g.querySelector('.muscle-group-header').dataset.group);
        fromIndex = visibleOrder.indexOf(key);
        targetIndex = fromIndex;
        mode = 'dragging';
        dragEl.style.transition = 'none';
        dragEl.style.zIndex = 5;
        rowHeight = dragEl.getBoundingClientRect().height + 10;
        Array.from(container.querySelectorAll(':scope > .muscle-group')).forEach(t => { if (t !== dragEl) t.style.transition = 'transform .18s ease'; });
        if (navigator.vibrate) navigator.vibrate(10);
      }, LONG_PRESS_MS);

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
  });
}

function renderExerciseProgress(name){
  const hist = exerciseHistory(name);
  const planExForName = plan.exercises.find(e => e.name === name);
  const isTime = hist.length ? hist[0].isTime : (planExForName?.type === 'time');
  const period = exerciseProgressPeriod;
  // Statistik-Zeile (Akkordeon) mit Mini-Verlauf im Kopf: grün = zuletzt besser, rot = schlechter.
  // Zeilenfarbe = Muskelgruppe der Übung; Richtung zeigt der Veränderungs-Chip. Titel wird in
  // Hauptbegriff + kleinen Zusatz geteilt ("Maximalgewicht" / "je Einheit"), damit die Zeile
  // nicht zweizeilig umbricht. Diagramme in voller Kartenbreite (opts.fit).
  const exColorGroup = (planExForName && planExForName.muscleGroup) || '';
  const exLineColor = (exColorGroup && !(typeof isSoftStyle === 'function' && isSoftStyle())) ? muscleGroupColor(exColorGroup) : cssVar('--accent');
  const exAcc = (key, title, pts, color, fmt, chart) => {
    const vals = pts.map(p => p.value);
    const m = String(title).match(/^(.*?)\s*(?:\((.*)\)|\b(je .*))$/);
    const main = m ? m[1] : title, sub = m ? (m[2] || m[3]) : '';
    const titleHTML = `${esc(main)}${sub ? `<small class="ex-acc-sub">${esc(sub)}</small>` : ''}`;
    return chartAccordionHTML(exerciseProgressChartOpen, key, titleHTML, pts, exLineColor, fmt,
      buildLineChart(pts, exLineColor, fmt, pts.length ? Math.floor(Math.min(...vals) * 0.85) : undefined, { fit: true }),
      exSparkSVG(vals.slice(-8), exLineColor, 50, 22));
  };
  const agg = (key) => aggregateHistoryPoints(hist.map(h => ({ date: h.date, value: h[key], deload: h.deload })), period)
    .map(p => ({ label: p.label || shortDate(p.date), value: p.value, date: p.date, deload: p.deload }));

  // chartsMap enthält bewusst Bau-Funktionen statt fertigem HTML: chartAccordionHTML() liest
  // isOpen live aus exerciseProgressChartOpen aus, daher müssen die Akkordeons bei jedem
  // Auf-/Zuklappen bzw. Umsortieren frisch aufgebaut werden (siehe statsListHTML() unten) statt
  // eine beim ersten Render eingefrorene HTML-Zeichenkette wiederzuverwenden.
  let summaryLine, chartsMap, statType, labels;
  if (isTime){
    statType = 'time';
    const points = agg('maxSeconds');
    const totalPoints = agg('totalSeconds');
    const realHist = hist.filter(h => !h.deload), bestSrc = realHist.length ? realHist : hist;
    const best = bestSrc.length ? Math.max(...bestSrc.map(h => h.maxSeconds)) : 0;
    summaryLine = `Bestwert: ${fmtSec(best)}`;
    labels = PROGRESS_STAT_LABELS.time;
    chartsMap = {
      maxTime: () => exAcc('maxTime', labels.maxTime, points, cssVar('--accent'), fmtSec, buildLineChart(points, cssVar('--accent'), fmtSec)),
      totalTime: () => exAcc('totalTime', labels.totalTime, totalPoints, cssVar('--accent'), fmtSec, buildLineChart(totalPoints, cssVar('--accent'), fmtSec))
    };
    // Kardiogeräte: nur ein Satz je Einheit → "Dauer" statt Längste/Gesamte Haltezeit, dazu die
    // geschätzten Werte (nur Diagramme, für die es Daten gibt).
    if (planExForName && planExForName.cardioMachine){
      labels = { ...PROGRESS_STAT_LABELS.time, maxTime: 'Dauer je Einheit', cardioDistance: 'Strecke je Einheit', cardioSpeed: 'Tempo Ø je Einheit',
        cardioPower: 'Leistung Ø je Einheit', cardioSteps: 'Schritte je Einheit', cardioClimb: 'Höhenmeter je Einheit', cardioKcal: 'kcal je Einheit' };
      delete chartsMap.totalTime;
      const cardioFmt = {
        cardioDistance: v => fmtCardioKm(v) || '0 m',
        cardioSpeed: v => `${v.toLocaleString('de-DE')} km/h`,
        cardioPower: v => `${v.toLocaleString('de-DE')} W`,
        cardioSteps: v => Math.round(v).toLocaleString('de-DE'),
        cardioClimb: v => `${Math.round(v).toLocaleString('de-DE')} m`,
        cardioKcal: v => `${Math.round(v).toLocaleString('de-DE')} kcal`
      };
      Object.keys(cardioFmt).forEach(key => {
        if (!hist.some(h => h[key] > 0)) return;
        const pts = agg(key).filter(p => p.value > 0);
        chartsMap[key] = () => exAcc(key, labels[key], pts, cssVar('--accent'), cardioFmt[key], buildLineChart(pts, cssVar('--accent'), cardioFmt[key]));
      });
    }
  } else {
    statType = 'weight';
    // Bei reinen Körpergewichtsübungen (noWeight ODER bodyweightExercise) OHNE jemals
    // eingetragenes Zusatzgewicht ergeben Gewicht-/Volumen-/RM-Werte keinen Sinn (wären nur
    // das konstante Körpergewicht) — dann werden nur die Wdh-Statistiken angezeigt. Sobald
    // irgendwann Zusatzgewicht eingetragen wurde, gelten wieder alle Statistiken normal.
    const bodyweightType = !!(planExForName && (planExForName.noWeight || planExForName.bodyweightExercise));
    const usesExtraWeight = !bodyweightType || hist.some(h => h.extraWeightMax > 0);
    const repsMaxPoints = agg('repsMax');
    const repsAvgPoints = agg('repsAvg').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
    labels = PROGRESS_STAT_LABELS.weight;
    chartsMap = {
      repsMax: () => exAcc('repsMax', labels.repsMax, repsMaxPoints, cssVar('--accent'), v => v.toLocaleString('de-DE'), buildLineChart(repsMaxPoints, cssVar('--accent'))),
      repsAvg: () => exAcc('repsAvg', labels.repsAvg, repsAvgPoints, cssVar('--accent'), v => v.toLocaleString('de-DE'), buildLineChart(repsAvgPoints, cssVar('--accent')))
    };
    if (usesExtraWeight){
      const weightPoints = agg('maxWeight');
      const volumePoints = agg('volume');
      const volumeMaxPoints = agg('volumeMax');
      const volumeAvgPoints = agg('volumeAvg').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
      const rm10MaxPoints = agg('rm10Max').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
      const rm10AvgPoints = agg('rm10Avg').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
      const rm1MaxPoints = agg('rm1Max').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
      const rm1AvgPoints = agg('rm1Avg').map(p => ({ ...p, value: Math.round(p.value * 10) / 10 }));
      // Läuft die aggregierten Volumen-Punkte einfach kumulativ auf — zeigt das INSGESAMT mit
      // dieser Übung bewegte Gewicht als stetig wachsende Linie, statt (wie volumePoints) nur
      // das Volumen der jeweils einzelnen Einheit/Periode.
      let runningTotal = 0;
      const cumulativeVolumePoints = volumePoints.map(p => { runningTotal += p.value; return { ...p, value: Math.round(runningTotal) }; });
      Object.assign(chartsMap, {
        maxWeight: () => exAcc('maxWeight', labels.maxWeight, weightPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(weightPoints, cssVar('--accent'))),
        cumulativeVolume: () => exAcc('cumulativeVolume', labels.cumulativeVolume, cumulativeVolumePoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(cumulativeVolumePoints, cssVar('--accent'))),
        volume: () => exAcc('volume', labels.volume, volumePoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(volumePoints, cssVar('--accent'))),
        volumeMax: () => exAcc('volumeMax', labels.volumeMax, volumeMaxPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(volumeMaxPoints, cssVar('--accent'))),
        volumeAvg: () => exAcc('volumeAvg', labels.volumeAvg, volumeAvgPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(volumeAvgPoints, cssVar('--accent'))),
        rm10Max: () => exAcc('rm10Max', labels.rm10Max, rm10MaxPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(rm10MaxPoints, cssVar('--accent'))),
        rm10Avg: () => exAcc('rm10Avg', labels.rm10Avg, rm10AvgPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(rm10AvgPoints, cssVar('--accent'))),
        rm1Max: () => exAcc('rm1Max', labels.rm1Max, rm1MaxPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(rm1MaxPoints, cssVar('--accent'))),
        rm1Avg: () => exAcc('rm1Avg', labels.rm1Avg, rm1AvgPoints, cssVar('--accent'), v => v.toLocaleString('de-DE') + ' kg', buildLineChart(rm1AvgPoints, cssVar('--accent')))
      });
      const realHistW = hist.filter(h => !h.deload), bestSrcW = realHistW.length ? realHistW : hist;
      const best = bestSrcW.length ? Math.max(...bestSrcW.map(h => h.maxWeight)) : 0;
      summaryLine = `Bestwert: ${formatGermanNumber(best)} kg`;
    } else {
      const realHistR = hist.filter(h => !h.deload), bestSrcR = realHistR.length ? realHistR : hist;
      const bestReps = bestSrcR.length ? Math.max(...bestSrcR.map(h => h.repsMax)) : 0;
      summaryLine = `Bestwert: ${bestReps} Wdh`;
    }
  }

  let order = progressStatsOrder(statType);
  const splitStats = () => splitProgressStats(
    order.filter(k => chartsMap[k] && progressStatVisibleForExercise(statType, name, k)), PROGRESS_STATS_TOP);
  // Beim Betreten der Seite: "Mehr" zu und, falls oben noch nichts offen ist, die erste
  // Statistik aufgeklappt (großer Verlauf direkt sichtbar)
  if (exerciseProgressAutoFor !== name){
    exerciseProgressAutoFor = name;
    exerciseProgressMoreOpen = false;
    const { top } = splitStats();
    if (top.length && !top.some(k => exerciseProgressChartOpen.has(k))) exerciseProgressChartOpen.add(top[0]);
  }
  // Baut nur den Inhalt von #exerciseStatsList frisch auf (nicht die ganze Seite) — wichtig für
  // wireProgressStatsReorder(), siehe Kommentar dort. Berücksichtigt sowohl die globale
  // Grundauswahl (Einstellungen) als auch den Pro-Übung-Override (openProgressStatsEditPrompt).
  function statsListHTML(){
    const { top, rest } = splitStats();
    const shown = exerciseProgressMoreOpen ? [...top, ...rest] : top;
    // Der Knopf steht immer NACH allen Zeilen (nicht zwischen den ersten drei und dem Rest),
    // damit wireProgressStatsReorder() beim Ziehen weiter mit gleich hohen Nachbarn rechnen kann.
    return shown.map(k => chartsMap[k]()).join('') + (!rest.length ? '' : `
      ${exerciseProgressMoreOpen ? `<div class="ex-stats-hint">Die ersten ${PROGRESS_STATS_TOP} stehen immer oben. Zum Umsortieren eine Zeile halten und ziehen.</div>` : ''}
      <button class="dash-ex-more ex-stats-more" id="exerciseStatsMore" type="button" aria-expanded="${exerciseProgressMoreOpen}">
        <span>${exerciseProgressMoreOpen ? 'Weniger' : 'Mehr'}</span>${exerciseProgressMoreOpen ? '' : `<small>${rest.length} weitere</small>`}
      </button>`);
  }

  const exGroup = (planExForName && planExForName.muscleGroup) || '';
  const exGroupColor = exGroup ? muscleGroupColor(exGroup) : 'var(--muted)';
  const exLast = hist.length ? hist[hist.length - 1] : null;
  const exBestText = summaryLine.replace(/^Bestwert:\s*/, '');
  const exM = name.match(NAME_TRAILING_PAREN);
  const exTitle = exM ? esc(exM[1]) : esc(name);
  const exHint = EXERCISE_NAME_HINTS[name] || (exM ? exM[2] : '');
  // Kopf (Variante A): Muskelgruppen-Chip + "Neuer Rekord", darunter drei gleich große Felder.
  const exSetText = (st) => !st ? '' : (isTime ? fmtSec(st.seconds)
    : (st.weight ? `${st.reps} × ${formatGermanNumber(st.weight)} kg` : `${st.reps} Wdh`));
  const exBestSetOf = (sets) => {
    const valid = (sets || []).filter(st => isTime ? st.seconds : st.reps);
    if (!valid.length) return null;
    return valid.slice().sort((a, b) => isTime ? b.seconds - a.seconds : ((b.weight || 0) - (a.weight || 0) || b.reps - a.reps))[0];
  };
  const exSessions = sessionsForStats().filter(s => s.entries.some(e => e.name === name)).sort((a, b) => new Date(a.date) - new Date(b.date));
  const exLastSession = exSessions[exSessions.length - 1];
  const exLastSet = exLastSession ? exBestSetOf(exLastSession.entries.filter(e => e.name === name).flatMap(e => e.sets)) : null;
  const exBestSet = exBestSetOf(exSessions.filter(s => !s.deloadUsed).flatMap(s => s.entries.filter(e => e.name === name).flatMap(e => e.sets)));
  const exFirst = exSessions[0];
  const exSince = exFirst ? new Date(exFirst.date).toLocaleDateString('de-DE', { month: '2-digit', year: '2-digit' }) : '';
  const exIsPR = (() => {
    if (!exLast || exLast.deload || hist.length < 2) return false;
    const key = isTime ? 'maxSeconds' : 'maxWeight';
    const before = hist.slice(0, -1).filter(h => !h.deload).map(h => h[key]);
    return before.length > 0 && exLast[key] > Math.max(...before);
  })();
  const exBestParts = exBestText.match(/^([\d.,:]+)\s*(.*)$/) || [null, exBestText, ''];
  const exSubLabel = [exGroup, planExForName && planExForName.mainMuscle && planExForName.mainMuscle !== exGroup ? planExForName.mainMuscle : ''].filter(Boolean).join(' · ');
  app.innerHTML = `
    ${sdHeaderHTML(`${exTitle}${exHint ? ` <span class="ex-hero-hint">${esc(exHint)}</span>` : ''}`)}
    <div class="dash-hero ex-hero2" style="--c:${exGroupColor}">
      <div class="ex-hero2-top">
        ${exSubLabel ? `<span class="ex-hero2-chip"><i></i>${esc(exSubLabel)}</span>` : '<span></span>'}
        ${exIsPR ? '<span class="dash-pr">Neuer Rekord</span>' : ''}
      </div>
      <div class="ex-cells">
        <div class="ex-cell"><small>Bestwert</small><b>${esc(exBestParts[1])}${exBestParts[2] ? `<em>${esc(exBestParts[2])}</em>` : ''}</b><span>${exBestSet && !isTime && exBestSet.weight ? `× ${exBestSet.reps} Wdh` : '&nbsp;'}</span></div>
        <div class="ex-cell"><small>Zuletzt</small><b>${exLast ? exDaysAgoText(exLast.date) : '–'}</b><span>${exLastSet ? exSetText(exLastSet) : '&nbsp;'}</span></div>
        <div class="ex-cell"><small>Trainiert</small><b>${hist.length}<em>×</em></b><span>${exSince ? `seit ${exSince}` : '&nbsp;'}</span></div>
      </div>
    </div>
    ${sdPeriodHTML(PERIOD_LABELS, period)}
    <div id="exerciseStatsList" class="ex-stats-card">${statsListHTML()}</div>
    <button class="progress-stat-editbtn" id="progressStatsEditBtn" type="button" aria-label="Statistiken auswählen"><img src="${ICON_EDIT}" alt=""></button>
  `;

  document.getElementById('btnBack').onclick = () => history.back();
  app.querySelectorAll('.period-btn').forEach(btn => {
    btn.onclick = () => {
      exerciseProgressPeriod = btn.dataset.period;
      renderExerciseProgress(name);
    };
  });

  function refreshStatsList(){
    const el = document.getElementById('exerciseStatsList');
    if (!el) return;
    el.innerHTML = statsListHTML();
    wireStatsReorder();
    wireLineCharts(el);
  }
  function wireStatsReorder(){
    const more = document.getElementById('exerciseStatsMore');
    if (more) more.onclick = () => {
      exerciseProgressMoreOpen = !exerciseProgressMoreOpen;
      refreshStatsList();
      // Beim Zuklappen springt die Seite sonst unter das Ende der gekürzten Liste.
      if (!exerciseProgressMoreOpen) document.getElementById('exerciseStatsMore').scrollIntoView({ block: 'nearest' });
    };
    wireProgressStatsReorder('#exerciseStatsList', {
      openSet: exerciseProgressChartOpen,
      rerender: refreshStatsList,
      commitOrder: async (newVisibleOrder) => {
        order = [...newVisibleOrder, ...order.filter(k => !newVisibleOrder.includes(k))];
        await setProgressStatsOrder(statType, order);
        refreshStatsList();
      }
    });
  }
  wireStatsReorder();
  wireLineCharts(app);

  document.getElementById('progressStatsEditBtn').onclick = () => {
    openProgressStatsEditPrompt(statType, order, labels, name, refreshStatsList);
  };
}

/* ---------------------------------------------------
   TRAININGSINTENSITÄT (RPE) — eigener Statistik-Screen
   ---------------------------------------------------
   Erreichbar von der Statistik-Übersicht (renderProgressList()) aus, gleich neben
   "Muskelgruppen-Verteilung" — nur sichtbar, wenn die RPE-Erfassung in den Einstellungen
   aktiv ist (rpeEnabled()), sonst gäbe es hier ohnehin nichts auszuwerten. Eigener
   Zeitraum-Zustand mit "Woche" als zusätzlicher Stufe (die anderen Zeitraum-Screens der App
   haben nur Monat/Quartal/Jahr/Insgesamt) — statsPeriodToDays() unterstützt 'week' bereits mit.
   Baut bewusst auf denselben, bereits etablierten Bausteinen auf statt eigene Optik zu
   erfinden: chartAccordionHTML/buildLineChart für den Verlauf (exakt wie Trainingszeit/
   Bewegtes Gewicht/Körpergewicht), und für die Verteilung auf die vier Intensitätsstufen
   dieselben .month-report-muscle-*-Klassen wie der gestapelte Balken in der Monatsbericht-
   Muskelgruppen-Karte (rein optisch generische Balken-/Legenden-Bausteine, keine inhaltliche
   Kopplung an Monatsberichte).
--------------------------------------------------- */
let intensityStatsPeriod = 'month';
const INTENSITY_PERIOD_LABELS = { week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr', total: 'Insgesamt' };
let intensityChartOpen = new Set();

function renderIntensityStats(){
  if (!rpeEnabled()) return goProgressList(false); // Sicherheitsnetz, falls über Zurück/Vorwärts erreicht, während RPE inzwischen deaktiviert wurde
  const days = statsPeriodToDays(intensityStatsPeriod);
  const cutoff = days ? Date.now() - days * 86400000 : null;
  // sessionsForStats(): als "Anderes Gym"/"Verletzt" markierte Einheiten fließen in keine der
  // RPE-Auswertungen auf dieser Seite ein (siehe 04-utils.js).
  const periodSessions = sessionsForStats().filter(s => !cutoff || new Date(s.date).getTime() >= cutoff);
  const overview = computeRpeOverview(periodSessions);
  const color = cssVar('--accent-2');

  // Ein Datenpunkt pro Einheit (Durchschnitts-RPE über alle in dieser Einheit erfassten Sätze),
  // nicht pro Einzelsatz — sonst würde der Verlauf bei mehreren Sätzen je Übung unlesbar dicht
  // und würde Schwankungen INNERHALB einer Einheit (z. B. härterer letzter Satz) zeigen statt
  // der eigentlich interessanten Frage: wie hart war die Einheit insgesamt im Vergleich zu
  // anderen Einheiten.
  const chartPoints = periodSessions
    .slice()
    .sort((a,b) => new Date(a.date) - new Date(b.date))
    .map(s => {
      const v = avgRpeForSessions([s]);
      return v == null ? null : { label: shortDate(s.date), value: v, date: s.date };
    })
    .filter(Boolean);

  const bandRowsHTML = overview ? overview.bands.filter(b => b.count > 0).map(b => `
    <div class="month-report-muscle-legend-item">
      <span class="month-report-muscle-dot" style="background:${b.color};"></span>
      <span class="month-report-muscle-legend-name">${b.label}</span>
      <span class="month-report-muscle-legend-pct">${b.pct}%</span>
    </div>
  `).join('') : '';
  const bandBarHTML = overview ? overview.bands.filter(b => b.count > 0).map(b =>
    `<div class="month-report-muscle-bar-seg" style="width:${b.pct}%; background:${b.color};"></div>`
  ).join('') : '';

  // sRPE-Trainingslast: letzte 8 Wochen als Balkendiagramm, plus Warnhinweis, wenn die
  // aktuelle Woche deutlich (>30%) über dem Schnitt der 4 Wochen davor liegt — ein simpler,
  // gängiger Frühindikator für zu schnell gesteigerte Belastung. Nutzt bewusst ALLE Sessions
  // (nicht nur periodSessions), da 8 Wochen Verlauf unabhängig vom oben gewählten
  // Zeitraum-Filter immer sinnvoll ist — sonst würde "Woche" hier nur 1 Balken zeigen.
  const weeklyLoad = computeWeeklyTrainingLoad(sessionsForStats(), 8);
  const last = weeklyLoad[weeklyLoad.length - 1];
  const prev4 = weeklyLoad.slice(-5, -1);
  const prev4Avg = prev4.length ? prev4.reduce((a,w) => a+w.value, 0) / prev4.length : 0;
  const loadWarning = (last && prev4Avg > 0 && last.value > prev4Avg * 1.3);
  const weeklyLoadHTML = weeklyLoad.some(w => w.value > 0) ? sdCardHTML('Trainingslast', 'sRPE · letzte 8 Wochen',
    sdBarsHTML(weeklyLoad, color) + (loadWarning ? `<div class="sd-note">Diese Woche deutlich höher als der Schnitt der letzten 4 Wochen.</div>` : '')) : '';

  // Ermüdungskurve: Ø RPE nach Satz-Position innerhalb einer Übung, über den gewählten Zeitraum.
  const fatiguePoints = computeRpeFatigueBySetIndex(periodSessions);
  const fatigueHTML = fatiguePoints.length >= 2 ? sdCardHTML('Ermüdung im Satzverlauf', 'Ø RPE je Satz',
    sdHBarsHTML(fatiguePoints.map(f => ({ label: f.label, value: f.value, text: fmtRpe(f.value), color: intensityBandForRpe(f.value).color })), { min: RPE_MIN - 1, max: RPE_MAX })) : '';

  // RPE je Muskelgruppe — dieselbe Legenden-Optik wie die Intensitäts-Verteilung oben, nur
  // ohne Prozent-Balken (hier ist der Ø-Wert selbst die Aussage, keine Anteile).
  const muscleRpe = computeRpeByMuscleGroup(periodSessions);
  const muscleRpeHTML = muscleRpe.length ? sdCardHTML('Je Muskelgruppe', 'Ø RPE',
    sdHBarsHTML(muscleRpe.map(m => ({ label: m.group, value: m.avg, text: fmtRpe(m.avg), color: muscleGroupColor(m.group) })), { min: RPE_MIN - 1, max: RPE_MAX })) : '';

  // Härteste Übungen — Top 5, nur ab 3 erfassten RPE-Werten (siehe computeHardestExercises()).
  const hardest = computeHardestExercises(periodSessions, 3).slice(0, 5);
  const hardestHTML = hardest.length ? sdCardHTML('Härteste Übungen', 'Ø RPE',
    sdHBarsHTML(hardest.map(h => ({ label: h.name, value: h.avg, text: fmtRpe(h.avg), color: intensityBandForRpe(h.avg).color })), { min: RPE_MIN - 1, max: RPE_MAX })) : '';

  // Effizienz-Trend: bewegtes Gewicht pro RPE-Punkt je Einheit — der ehrlichste
  // Fortschrittsindikator aus diesen beiden Werten (mehr Gewicht bei gleicher empfundener
  // Anstrengung statt nur mehr Gewicht UND mehr Anstrengung).
  const efficiencyPoints = computeEfficiencyPoints(periodSessions);
  const efficiencyHTML = efficiencyPoints.length >= 2 ? sdCardHTML('Effizienz', 'kg je RPE-Punkt',
    sdLineChart(efficiencyPoints, color, v => v.toLocaleString('de-DE'), Math.floor(Math.min(...efficiencyPoints.map(p => p.value)) * 0.85))) : '';

  const prevRpe = (() => { const prev = sdPrevPeriodSessions(days); return prev ? avgRpeForSessions(prev) : null; })();
  const rpeDiff = (overview && prevRpe != null) ? Math.round((overview.avg - prevRpe) * 10) / 10 : null;
  const band = overview ? intensityBandForRpe(overview.avg) : null;
  const heroHTML = sdHeroHTML({
    label: days ? `Ø Intensität · letzte ${days} Tage` : 'Ø Intensität · insgesamt',
    value: overview ? fmtRpe(overview.avg) : '–', unit: 'RPE',
    delta: rpeDiff != null ? dashDeltaHTML(rpeDiff, `${formatGermanNumber(Math.abs(rpeDiff))} ${SD_PREV_LABEL[days] || ''}`) : '',
    smalls: overview ? [
      { v: `<span style="color:${band.color}">${band.label}</span>`, l: 'Stufe' },
      { v: String(overview.count), l: 'Sätze' }
    ] : []
  });

  app.innerHTML = `
    ${sdHeaderHTML('Intensität')}
    ${heroHTML}
    ${sdPeriodHTML(INTENSITY_PERIOD_LABELS, intensityStatsPeriod)}
    ${sdCardHTML('Verlauf', 'Ø RPE je Einheit', sdLineChart(chartPoints, color, fmtRpe, RPE_MIN - 0.5))}
    ${overview ? sdCardHTML('Verteilung', 'Anteil der Sätze', `
      <div class="month-report-muscle-bar">${bandBarHTML}</div>
      <div class="month-report-muscle-legend">${bandRowsHTML}</div>`)
    : `<div class="history-empty" style="margin-top:14px;">Für diesen Zeitraum liegen noch keine RPE-Werte vor.</div>`}
    ${weeklyLoadHTML}
    ${fatigueHTML}
    ${muscleRpeHTML}
    ${hardestHTML}
    ${efficiencyHTML}
  `;

  document.getElementById('btnBack').onclick = () => history.back();
  app.querySelectorAll('.period-btn').forEach(btn => {
    btn.onclick = () => {
      intensityStatsPeriod = btn.dataset.period;
      renderIntensityStats();
    };
  });
  app.querySelectorAll('[data-chartacc]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.chartacc;
      if (intensityChartOpen.has(key)) intensityChartOpen.delete(key); else intensityChartOpen.add(key);
      renderIntensityStats();
    };
  });
  wireLineCharts(app);
}

/* ---------------------------------------------------
   KALORIENVERBRAUCH — eigener Statistik-Screen
   ---------------------------------------------------
   Erreichbar von der Statistik-Übersicht aus, direkt neben "Trainingsintensität (RPE)" — nur
   sichtbar, wenn "Geschätzter Kalorienverbrauch" in den Einstellungen aktiv ist
   (kcalEstimateEnabled()), unabhängig davon ob schon konkrete Daten vorliegen (gleiches Prinzip
   wie beim RPE-Screen: hängt rein am Einstellungs-Schalter, nicht an "gibt es schon Werte").
   Anders als bei der Intensität wird hier NICHT gemittelt, sondern aufsummiert (kcal sind eine
   verbrauchte Menge, kein Zustand) — Gesamt- und Durchschnittswert im Kopf, Verlauf je Einheit
   im Diagramm darunter. estimateSessionKcal() liefert pro Einheit bereits null zurück, wenn kein
   Körpergewicht hinterlegt ist — solche Einheiten fallen hier einfach aus dem Diagramm/der
   Summe raus, statt mit einem Fehlerwert reinzurechnen.
--------------------------------------------------- */
let kcalStatsPeriod = 'month';
const KCAL_PERIOD_LABELS = { week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr', total: 'Insgesamt' };
let kcalChartOpen = new Set();

function renderKcalStats(){
  if (!kcalEstimateEnabled()) return goProgressList(false); // Sicherheitsnetz, falls über Zurück/Vorwärts erreicht, während die Funktion inzwischen deaktiviert wurde
  const days = statsPeriodToDays(kcalStatsPeriod);
  const cutoff = days ? Date.now() - days * 86400000 : null;
  // sessionsForStats(): als "Anderes Gym"/"Verletzt" markierte Einheiten fließen nicht in die
  // Kalorienschätzung ein (siehe 04-utils.js).
  const periodSessions = sessionsForStats().filter(s => !cutoff || new Date(s.date).getTime() >= cutoff);
  const color = cssVar('--carbs'); // wie die Kalorien-Kachel im Dashboard; vorher #e08b3a — warmer Farbton (Energie/Feuer-Assoziation), bewusst weder --accent-3 (Gewicht) noch --accent-2 (RPE) noch die frei wählbare --accent (Zeit), damit sich die drei "neuen" Statistik-Screens optisch unterscheiden

  const chartPoints = periodSessions
    .slice()
    .sort((a,b) => new Date(a.date) - new Date(b.date))
    .map(s => {
      const v = estimateSessionKcal(s);
      return v == null ? null : { label: shortDate(s.date), value: Math.round(v), date: s.date };
    })
    .filter(Boolean);

  const totalKcal = chartPoints.reduce((a,p) => a + p.value, 0);
  const avgKcal = chartPoints.length ? Math.round(totalKcal / chartPoints.length) : null;
  const kcalFormatter = v => Math.round(v).toLocaleString('de-DE');

  // kcal pro Minute je Trainingsart — sagt, wie "dicht" eine Trainingsart im Schnitt ist,
  // unabhängig von der Gesamtdauer (z. B. Laufband vs. klassisches Krafttraining).
  const perMinute = computeKcalPerMinuteByCategory(periodSessions);
  const perMinuteHTML = perMinute.length ? sdCardHTML('kcal pro Minute', 'je Trainingsart',
    sdStatGridHTML(perMinute.map(c => ({ v: c.perMinute.toLocaleString('de-DE'), l: c.label })))) : '';

  // Verbrauch je Muskelgruppe — dieselbe Balken-/Legenden-Optik wie die RPE-Verteilung im
  // Intensitäts-Screen, hier aber als Anteil am geschätzten Gesamtverbrauch des Zeitraums.
  const muscleKcal = computeKcalByMuscleGroup(periodSessions);
  const muscleKcalSorted = muscleKcal.slice().sort((a, b) => b.pct - a.pct);
  const muscleKcalHTML = muscleKcal.length ? sdCardHTML('Verbrauch je Muskelgruppe', null, `
    <div class="dash-muscle-body">
      ${dashDonut(muscleKcalSorted.map(m => ({ value: m.pct, color: muscleGroupColor(m.group) })), 112, 15, `${muscleKcalSorted[0].pct}%`, muscleKcalSorted[0].group)}
      <div class="dash-legend">${muscleKcalSorted.map(m => `
        <div class="dash-legend-row"><span class="dash-dot" style="background:${muscleGroupColor(m.group)}"></span><span class="dash-legend-name">${m.group}</span><span class="dash-legend-pct">${m.pct} %</span></div>`).join('')}
      </div>
    </div>`) : '';

  // Trainingstage vs. Ruhetage: Ø kcal-Zufuhr gegenübergestellt — nur wenn der Essenstracker
  // aktiv ist, sonst gibt es keine Zufuhr-Seite zum Vergleichen. Braucht keinen geschätzten
  // Trainings-Verbrauch, nur die reine Ja/Nein-Info "war das ein Trainingstag" aus sessions.
  const trainingVsRest = isFoodTrackerEnabled() ? computeTrainingVsRestDayIntake(days || 36500) : null;
  const tvrRows = trainingVsRest ? [
    trainingVsRest.trainingAvg != null ? { label: `Training (${trainingVsRest.trainingCount})`, value: trainingVsRest.trainingAvg, text: dashFmt(trainingVsRest.trainingAvg), color: 'var(--carbs)' } : null,
    trainingVsRest.restAvg != null ? { label: `Ruhe (${trainingVsRest.restCount})`, value: trainingVsRest.restAvg, text: dashFmt(trainingVsRest.restAvg), color: 'color-mix(in srgb, var(--carbs) 45%, transparent)' } : null
  ].filter(Boolean) : [];
  const trainingVsRestHTML = tvrRows.length ? sdCardHTML('Zufuhr', 'Ø kcal · Trainings- vs. Ruhetage', sdHBarsHTML(tvrRows)) : '';

  const prevK = (() => { const prev = sdPrevPeriodSessions(days); if (!prev) return null;
    const vals = prev.map(x => estimateSessionKcal(x)).filter(v => v != null); return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null; })();
  const kd = dashPctDelta(avgKcal, prevK);
  const heroHTML = sdHeroHTML({
    label: days ? `Ø Verbrauch · letzte ${days} Tage` : 'Ø Verbrauch · insgesamt',
    value: avgKcal != null ? dashFmt(avgKcal) : '–', unit: 'kcal / Einheit',
    delta: kd.label ? dashDeltaHTML(kd.diff, `${kd.label} ${SD_PREV_LABEL[days] || ''}`) : '',
    smalls: chartPoints.length ? [
      { v: dashFmt(totalKcal), l: 'kcal gesamt' },
      { v: String(chartPoints.length), l: chartPoints.length === 1 ? 'Einheit' : 'Einheiten' }
    ] : []
  });

  app.innerHTML = `
    ${sdHeaderHTML('Kalorien')}
    ${heroHTML}
    ${sdPeriodHTML(KCAL_PERIOD_LABELS, kcalStatsPeriod)}
    ${sdCardHTML('Verlauf', 'geschätzt je Einheit', sdLineChart(chartPoints, color, kcalFormatter, chartPoints.length ? Math.floor(Math.min(...chartPoints.map(p => p.value)) * 0.85) : undefined))}
    ${!chartPoints.length ? `<div class="history-empty" style="margin-top:14px;">Für diesen Zeitraum liegt noch keine Schätzung vor — dafür muss unter Einstellungen → Körperdaten ein Körpergewicht hinterlegt sein.</div>` : ''}
    ${perMinuteHTML}
    ${muscleKcalHTML}
    ${trainingVsRestHTML}
  `;

  document.getElementById('btnBack').onclick = () => history.back();
  app.querySelectorAll('.period-btn').forEach(btn => {
    btn.onclick = () => {
      kcalStatsPeriod = btn.dataset.period;
      renderKcalStats();
    };
  });
  app.querySelectorAll('[data-chartacc]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.chartacc;
      if (kcalChartOpen.has(key)) kcalChartOpen.delete(key); else kcalChartOpen.add(key);
      renderKcalStats();
    };
  });
  wireLineCharts(app);
}

