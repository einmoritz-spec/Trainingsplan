/* ---------------------------------------------------
   SESSION DETAIL / PDF
--------------------------------------------------- */
// Exportiert eine einzelne Trainingseinheit als eigenständige JSON-Datei — inklusive der
// zugehörigen Übungsdefinitionen aus dem Plan (Name, Bild, Zielwerte etc.), damit die Datei
// auch auf einem anderen Gerät/Plan importiert werden kann, wo diese Übungen evtl. noch
// nicht existieren (siehe importSingleSessionFile()).
function exportSingleSession(session){
  const exerciseIds = new Set(session.entries.map(e => e.exerciseId));
  const exercises = plan.exercises.filter(x => exerciseIds.has(x.id));
  const payload = { type: 'trainingsplan-session', version: 1, exportedAt: new Date().toISOString(), session, exercises };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const dateStub = (session.date || '').slice(0,10);
  downloadBlob(blob, `trainingsplan-training-${dateStub}.json`);
}

// Exportiert eine Liste von Sessions (hier: alle Einheiten eines Monats) als kompakte
// .xlsx-Tabelle — eine Zeile pro Übung-je-Einheit (nicht pro Einzelsatz, sonst würde die
// Tabelle bei mehreren Sätzen pro Übung schnell unübersichtlich groß). Sätze werden als
// kompakter Text zusammengefasst (z. B. "8×60kg, 8×60kg, 6×65kg"), Kardio-Details (inkl.
// automatisch berechneter Distanz beim Laufband) landen in einer eigenen Spalte.
// Menü der Einheit (nur Stil „Weich“): ein Knopf statt vier Symbolen in der Kopfzeile, Löschen
// steht am Ende. Klappt direkt unter dem Knopf auf, Zurück-Taste und Tippen daneben schließen es.
function openSessionActionsMenu(anchor, actions){
  const rect = anchor.getBoundingClientRect();
  const items = [...actions].sort((a, b) => !!a.danger - !!b.danger);
  const overlay = document.createElement('div');
  overlay.className = 'action-menu-overlay no-print';
  overlay.id = 'sessionActionsOverlay';
  overlay.innerHTML = `<div class="action-menu" role="menu" style="top:${Math.round(rect.bottom + 10)}px; right:${Math.round(document.documentElement.clientWidth - rect.right)}px;">
    ${items.map(a => `<button class="action-menu-item${a.danger ? ' danger' : ''}" id="${a.id}" type="button" role="menuitem">${a.icon}<span>${a.label}</span></button>`).join('')}
  </div>`;
  document.body.appendChild(overlay);
  pushOverlayState(remove);
  function remove(){ overlay.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  items.forEach(a => { document.getElementById(a.id).onclick = () => { close(); a.run(); }; });
}

function renderSessionDetail(id){
  const s = sessions.find(x => x.id === id);
  if (!s) return goHome(false);
  viewingSessionId = id;

  const totalSets = s.entries.reduce((a,e)=>a+e.sets.length,0);
  const estimatedKcal = estimateSessionKcal(s);
  const sessionHasCardio = s.entries.some(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    return planEx && planEx.cardioMachine;
  });
  // Eigene Spalte nur einblenden, wenn in dieser Einheit überhaupt RPE erfasst wurde (gleiches
  // Muster wie sessionHasCardio oben) — sonst stünde in jeder Zeile nur "—" und die Tabelle
  // würde unnötig breiter, obwohl der Nutzer RPE für dieses Training gar nicht genutzt hat.
  const sessionHasRpe = s.entries.some(e => e.sets.some(set => typeof set.rpe === 'number'));
  // Strecke (m) nur als Spalte, wenn in dieser Einheit bei irgendeinem Satz eine eingetragen wurde.
  const sessionHasDistance = s.entries.some(e => e.type !== 'time' && e.sets.some(set => typeof set.distance === 'number'));
  const rows = s.entries.map(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    return e.sets.map((set, i) => `
    <tr${i === 0 ? ' class="exercise-start"' : ''}>
      <td>${i===0 ? `<button class="detail-table-exname" data-editexid="${e.exerciseId}" type="button">${exerciseNameHTML(e.name)}</button>` : ''}</td>
      <td>${i+1}</td>
      <td>${e.type === 'time' ? fmtSec(set.seconds) : (set.reps ?? '—')}</td>
      <td>${e.type === 'time' ? '—' : (set.weight ?? '—')}</td>
      ${sessionHasDistance ? `<td>${typeof set.distance === 'number' ? set.distance + ' m' : '—'}</td>` : ''}
      ${sessionHasCardio ? `<td>${cardioSetSummary(planEx, set) || '—'}</td>` : ''}
      ${sessionHasRpe ? `<td>${typeof set.rpe === 'number' ? fmtRpe(set.rpe) : '—'}</td>` : ''}
    </tr>
  `).join('');
  }).join('');

  // Highlights wie in der Zusammenfassung nach dem Training berechnen
  const { highlights: exerciseHighlights, starCount: sessionStarCount, improvedCount: sessionImprovedCount } = computeExerciseHighlights(s);
  const highlightsHTML = exerciseHighlights.map(h => {
    const planEx = plan.exercises.find(x => x.id === h.exerciseId);
    const img = planEx && planEx.imageData;
    const setsLine = h.isTime ? h.sets.map(s2 => fmtSec(s2.seconds)).join(' · ') : h.sets.map(s2 => `${s2.reps}×${formatGermanNumber(s2.weight ?? 0)}kg${typeof s2.distance === 'number' ? ' · ' + s2.distance + ' m' : ''}`).join(' · ');
    return `
      <div class="summary-row" data-exerciseid="${h.exerciseId}" role="button" tabindex="0">
        <div class="summary-row-media">
          ${img ? `<img class="summary-thumb" src="${img}" alt="">` : `<span class="summary-thumb-fallback">${initials(h.name)}</span>`}
        </div>
        <div class="summary-row-mid">
          <div class="summary-row-name">${exerciseNameHTML(h.name)}</div>
          <div class="summary-row-meta">${h.sets.length} Sätze
            ${h.records > 0 ? `<span class="summary-row-stat"><img class="summary-row-stat-icon" src="${ICON_RECORD}" alt="">Rekord</span>` : ''}
            ${h.improved > 0 ? `<span class="summary-row-stat"><img class="summary-row-stat-icon" src="${ICON_IMPROVEMENT}" alt="">Verbessert</span>` : ''}
          </div>
          <div class="summary-row-sets">${setsLine || '—'}</div>
        </div>
      </div>
    `;
  }).join('');

  // ---- Neuer Aufbau: Kopf mit Symbolknöpfen, Kennzahl-Karte, Erfolge + Übungen als Akkordeons
  const sdTitle = (() => {
    const m = s.mode && s.mode !== 'frei' ? modeDisplayLabel(s.mode) : '';
    const v = s.modeVariant ? ` ${s.modeVariant}` : '';
    return m && m !== s.mode ? esc(m + v) : 'Trainingseinheit';
  })();
  const sdVol = sessionVolumeKg(s);
  // Nur mit der letzten Einheit DERSELBEN Art vergleichen (Oberkörper A mit Oberkörper A) —
  // freie Trainings haben keine vergleichbare Vorgängerin, dort entfällt die Angabe.
  const sdPrev = (!s.mode || s.mode === 'frei') ? null : sessionsForRecords().filter(x => x.id !== s.id
      && x.mode === s.mode && (x.modeVariant || null) === (s.modeVariant || null) && new Date(x.date) < new Date(s.date))
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const sdPd = (sdPrev && !s.deloadUsed) ? dashPctDelta(sdVol, sessionVolumeKg(sdPrev)) : { diff: null, label: null };
  const sdRecords = exerciseHighlights.reduce((a, h) => a + (h.records || 0), 0);
  const sdImproved = exerciseHighlights.reduce((a, h) => a + (h.improved || 0), 0);
  const sdDateText = new Date(s.date).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
    + ' · ' + new Date(s.date).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const ICO = {
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    exp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15l3 3 3-3M12 11v7"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
  };
  const sessionActions = [
    { id: 'btnShare', label: 'Teilen', icon: ICO.share, run: () => shareSession(s, {}) },
    { id: 'btnPdf', label: 'Als PDF speichern', icon: ICO.pdf, run: saveSessionPdf },
    { id: 'btnDelete', label: 'Löschen', icon: ICO.del, run: deleteSession, danger: true },
    { id: 'btnExportSession', label: 'Training exportieren', icon: ICO.exp, run: () => exportSingleSession(s) }
  ];
  const sdBestSetText = (e) => {
    if (e.type === 'time'){ const m = Math.max(0, ...e.sets.map(x => x.seconds || 0)); return m ? `bis ${fmtSec(m)}` : ''; }
    const w = Math.max(0, ...e.sets.map(x => x.weight || 0));
    return w ? `bis ${formatGermanNumber(w)} kg` : (e.sets.some(x => x.reps) ? `bis ${Math.max(...e.sets.map(x => x.reps || 0))} Wdh` : '');
  };
  const sdSetChip = (e, st) => e.type === 'time' ? fmtSec(st.seconds)
    : `${st.reps ?? '–'}${st.weight ? ` × ${formatGermanNumber(st.weight)} kg` : ' Wdh'}${typeof st.distance === 'number' ? ` · ${st.distance} m` : ''}${typeof st.rpe === 'number' ? ` · RPE ${fmtRpe(st.rpe)}` : ''}`;
  // Übungen (Variante B): Karte mit Bild, Name und den Sätzen schon eingeklappt als Pillen;
  // bei einer Übung mit Rekord ist der schwerste Satz hervorgehoben. Aufgeklappt: Ø RPE,
  // Kardio-Details, Bearbeiten, Verlauf.
  const sdPill = (e, st) => e.type === 'time' ? fmtSec(st.seconds)
    : (st.weight ? `${formatGermanNumber(st.weight)}×${st.reps ?? '–'}` : `${st.reps ?? '–'} Wdh`) + (typeof st.distance === 'number' ? ` · ${st.distance} m` : '');
  const exerciseRowsHTML = s.entries.map((e, ei) => {
    const h = exerciseHighlights.find(x => x.exerciseId === e.exerciseId);
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    const img = planEx && planEx.imageData;
    const maxW = e.type === 'time' ? Math.max(0, ...e.sets.map(x => x.seconds || 0)) : Math.max(0, ...e.sets.map(x => x.weight || 0));
    // Rekord hat Vorrang vor Steigerung: gelb bei Rekord, sonst grün bei Steigerung.
    const exKind = h && h.records ? 'pr' : (h && h.improved ? 'up' : '');
    const isTop = st => exKind && maxW > 0 && (e.type === 'time' ? st.seconds === maxW : st.weight === maxW);
    const rpes = e.sets.map(x => x.rpe).filter(v => typeof v === 'number');
    const cardio = planEx && planEx.cardioMachine ? e.sets.map(st => cardioSetSummary(planEx, st)).filter(Boolean).join(' · ') : '';
    const extra = [rpes.length ? `RPE Ø ${fmtRpe(rpes.reduce((a, v) => a + v, 0) / rpes.length)}` : '', cardio ? esc(cardio) : ''].filter(Boolean);
    return `<div class="sdx-ex" data-sdx="${ei}">
      <button class="sdx-ex-h" type="button">
        ${img ? `<img class="sdx-thumb" src="${img}" alt="" loading="lazy">` : `<span class="sdx-thumb sdx-thumb-fb">${initials(e.name)}</span>`}
        <span class="sdx-ex-main">
          <span class="sdx-ex-name">${exerciseNameHTML(e.name)}</span>
          <span class="sdx-pills">${e.sets.map(st => `<i class="${isTop(st) ? exKind : ''}">${sdPill(e, st)}</i>`).join('')}</span>
        </span>
        <span class="sdx-chev">▸</span>
      </button>
      <div class="sdx-ex-b" hidden>
        ${extra.map(x => `<span>${x}</span>`).join('')}
        <button class="sdx-link" data-editexid="${e.exerciseId}" type="button">Bearbeiten</button>
        <button class="sdx-link" data-sdxprogress="${e.exerciseId}" type="button">Mehr ›</button>
      </div>
    </div>`;
  }).join('');

  app.innerHTML = `
    <div class="sd-head no-print" style="justify-content:space-between;">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
        <button class="back-btn-icon" id="btnBack" aria-label="Zurück"><img src="${ICON_BACK_ARROW}" alt=""></button>
        <h2 class="sd-title sd-title-wrap">${sdTitle}</h2>
      </div>
      <div class="sdx-icons">
        ${isSoftStyle()
          ? '<button class="back-btn-icon sdx-more" id="btnSessionMore" type="button" aria-label="Teilen, sichern, löschen" aria-haspopup="menu"><i></i><i></i><i></i></button>'
          : sessionActions.map(a => `<button class="sdx-ico" id="${a.id}" type="button" aria-label="${a.label}" title="${a.label}">${a.icon}</button>`).join('')}
      </div>
    </div>
    <div class="dash-hero">
      <div class="dash-hero-top"><span class="dash-title">${sdDateText}</span>${s.deloadUsed ? '<span class="dash-delta dash-delta-flat">Deload</span>' : (sdPd.label ? dashDeltaHTML(sdPd.diff, `${sdPd.label} Volumen`) : '')}</div>
      <div class="dash-hero-nums detail-nums">
        <div class="dash-value dash-hero-value">${Math.round(sdVol).toLocaleString('de-DE')}<span class="dash-unit">kg</span></div>
        <div class="detail-nums-row">
          <div class="dash-hero-small detail-duration-edit" id="btnEditDuration" role="button" tabindex="0" aria-label="Dauer anpassen"><b>${fmtDuration(s.durationSec)} ✎</b><span>Dauer</span></div>
          <div class="dash-hero-small"><b>${totalSets}</b><span>Sätze</span></div>
          ${estimatedKcal != null ? `<div class="dash-hero-small"><b>${estimatedKcal.toLocaleString('de-DE')}</b><span>kcal</span></div>` : ''}
        </div>
      </div>
      ${(sdRecords || sdImproved) ? `<div class="sdx-badges" id="btnToggleErfolge">
        ${sdRecords ? `<span class="sdx-badge y">${sdRecords} ${sdRecords === 1 ? 'Rekord' : 'Rekorde'}</span>` : ''}
        ${sdImproved ? `<span class="sdx-badge g">${sdImproved} ${sdImproved === 1 ? 'Steigerung' : 'Steigerungen'}</span>` : ''}
      </div>` : ''}
    </div>
    <div class="dash-label">Übungen</div>
    <div id="btnToggleFull">${exerciseRowsHTML}</div>
    <button class="sdx-add-plain no-print" id="btnAddPastExercise" type="button">+ Übung nachtragen</button>
    <button class="btn btn-primary btn-repeat no-print" id="btnRepeat" style="margin-top:14px;">
      <svg class="btn-repeat-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
      Nochmal trainieren
    </button>
  `;
  app.querySelectorAll('.sdx-ex').forEach(acc => {
    acc.querySelector('.sdx-ex-h').onclick = () => {
      const body = acc.querySelector('.sdx-ex-b');
      const open = body.hidden;
      body.hidden = !open;
      acc.classList.toggle('open', open);
      acc.querySelector('.sdx-chev').textContent = open ? '▾' : '▸';
    };
  });
  app.querySelectorAll('[data-sdxprogress]').forEach(btn => {
    btn.onclick = () => goExerciseSessionDetail(s.id, btn.dataset.sdxprogress);
  });

  const btnEditDuration = document.getElementById('btnEditDuration');
  if (btnEditDuration) btnEditDuration.onclick = () => openSessionDurationPrompt(s);
  const btnAddPastExercise = document.getElementById('btnAddPastExercise');
  if (btnAddPastExercise) btnAddPastExercise.onclick = () => openAddExerciseToSessionPrompt(s);

  app.querySelectorAll('.summary-row[data-exerciseid]').forEach(row => {
    row.onclick = () => goExerciseSessionDetail(s.id, row.dataset.exerciseid);
  });
  wireSessionRowLongPress(s);
  // Übungsname in der "Gesamtes Training"-Tabelle: normaler Tap öffnet direkt den
  // Bearbeiten-/Austauschen-Editor (openSessionEntryEditor) — im Gegensatz zur "Erfolge"-
  // Liste oben (nur Long-Press, nur Übungen mit Rekord/Verbesserung) deckt das ALLE Übungen
  // der Einheit ab. Ohne diesen zweiten Zugang ließen sich falsch kategorisierte Übungen
  // (z. B. versehentlich unter "Sonstiges" statt der richtigen Muskelgruppe geloggt) oft gar
  // nicht korrigieren, wenn sie zufällig keinen Rekord/keine Verbesserung hatten — die
  // Statistiken aktualisieren sich danach automatisch, da sie stets live aus session.entries
  // berechnet werden (siehe Kommentar bei openSessionEntryEditor()).
  app.querySelectorAll('[data-editexid]').forEach(btn => {
    btn.onclick = () => openSessionEntryEditor(s, btn.dataset.editexid);
  });

  document.getElementById('btnBack').onclick = () => history.back();
  document.getElementById('btnRepeat').onclick = () => repeatSession(s);
  async function saveSessionPdf(){
    const dateStub = (s.date || '').slice(0,10);
    const sessionNumber = sessions.findIndex(x => x.id === s.id) + 1;
    const streak = computeWeekStreak();
    await ensureJsPdfLoaded();
    await preloadPdfImageDataUrls(s.entries.map(e => e.exerciseId));
    let blob = null;
    try{ blob = buildFullSummaryPdfBlob(s, { sessionNumber, streak, highlights: exerciseHighlights, includeNotes: true }); }catch(err){ blob = null; }
    if (blob){
      downloadBlob(blob, `trainingsplan-zusammenfassung-${dateStub}.pdf`);
    } else {
      window.print();
    }
  }
  async function deleteSession(){
    if (!await appConfirm('Diese Einheit löschen?', { ok: 'Löschen' })) return;
    const removedIndex = sessions.findIndex(x => x.id === id);
    const removedSession = sessions[removedIndex];
    sessions = sessions.filter(x => x.id !== id);
    rebuildLastPerformance();
    await Promise.all([deleteSessionStorage(removedSession), saveJSON('lastPerformance', lastPerformance)]);
    history.back();
    showUndoToast('Einheit gelöscht.', async () => {
      sessions.splice(removedIndex, 0, removedSession);
      rebuildLastPerformance();
      await Promise.all([saveSessionAt(removedSession, removedIndex), saveJSON('lastPerformance', lastPerformance)]);
      goSessionDetail(removedSession.id);
    });
  }
  const btnSessionMore = document.getElementById('btnSessionMore');
  if (btnSessionMore) btnSessionMore.onclick = () => openSessionActionsMenu(btnSessionMore, sessionActions);
  else sessionActions.forEach(a => { document.getElementById(a.id).onclick = a.run; });
}

// Long-Press auf eine Übungszeile in der "Erfolge"-Liste der Trainingsdetailseite öffnet
// das Bearbeiten-Popup (openSessionEntryEditor) — ein normaler kurzer Tap navigiert
// weiterhin zur Übungs-Fortschrittsseite (siehe row.onclick oberhalb). Gleiches
// Long-Press-Muster wie wireHistoryLongPress().
function wireSessionRowLongPress(session){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  document.querySelectorAll('.summary-row[data-exerciseid]').forEach(row => {
    let pressTimer = null;
    let startX = 0, startY = 0, longPressFired = false;
    const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };

    row.addEventListener('contextmenu', (ev) => ev.preventDefault());
    row.addEventListener('selectstart', (ev) => ev.preventDefault());

    row.addEventListener('touchstart', (ev) => {
      longPressFired = false;
      const t = ev.touches[0];
      startX = t.clientX; startY = t.clientY;
      const suppressSelectionTimer = setTimeout(() => { try{ ev.preventDefault(); }catch(err){} }, 200);
      pressTimer = setTimeout(() => {
        longPressFired = true;
        ev.preventDefault();
        if (navigator.vibrate) navigator.vibrate(15);
        openSessionEntryEditor(session, row.dataset.exerciseid);
      }, LONG_PRESS_MS);
      const clearSuppress = () => clearTimeout(suppressSelectionTimer);
      row.addEventListener('touchend', clearSuppress, { once: true });
      row.addEventListener('touchcancel', clearSuppress, { once: true });
    }, { passive: false });
    row.addEventListener('touchmove', (ev) => {
      const t = ev.touches[0];
      if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancel();
    }, { passive: true });
    row.addEventListener('touchend', cancel);
    row.addEventListener('touchcancel', cancel);

    row.addEventListener('mousedown', () => {
      longPressFired = false;
      pressTimer = setTimeout(() => {
        longPressFired = true;
        openSessionEntryEditor(session, row.dataset.exerciseid);
      }, LONG_PRESS_MS);
    });
    row.addEventListener('mouseup', cancel);
    row.addEventListener('mouseleave', cancel);

    row.addEventListener('click', (ev) => {
      if (longPressFired){ ev.preventDefault(); ev.stopPropagation(); longPressFired = false; }
    }, true);
  });
}

// Kürzt die getrackten Übungszeiten (entry.timeSpentSec), falls sie zusammen länger sind als die
// (nachträglich verkürzte) Gesamtdauer — der Überhang wird zuerst von der LETZTEN Übung
// abgezogen (dort läuft die Uhr typischerweise unbemerkt weiter, wenn man vergisst, das Training
// zu beenden), dann ggf. von der davor usw.
function trimEntryTimesToDuration(session){
  let excess = session.entries.reduce((a,e) => a + (e.timeSpentSec || 0), 0) - (session.durationSec || 0);
  for (let i = session.entries.length - 1; i >= 0 && excess > 0; i--){
    const e = session.entries[i];
    const cut = Math.min(e.timeSpentSec || 0, excess);
    e.timeSpentSec = (e.timeSpentSec || 0) - cut;
    excess -= cut;
  }
}

// Dauer einer abgeschlossenen Einheit nachträglich ändern (z. B. wenn das Training versehentlich
// weiterlief) — antippen der Dauer in der Trainingsdetailseite.
function openSessionDurationPrompt(session){
  const existing = document.getElementById('sessionDurationOverlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'sessionDurationOverlay';
  overlay.innerHTML = `
    <div class="add-exercise-modal" style="max-height:none;">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">Dauer</div>
        <button class="add-exercise-modal-close" id="sessionDurationClose" aria-label="Abbrechen">✕</button>
      </div>
      <div class="new-exercise-modal-body">
        <div class="pop-num"><input type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" id="sessionDurationInput" value="${Math.max(1, Math.round((session.durationSec || 0) / 60))}"><span>min</span></div>
      </div>
      <div class="pop-actions">
        <button class="btn btn-ghost" id="sessionDurationCancel" type="button">Abbrechen</button>
        <button class="btn btn-primary" id="sessionDurationSave" type="button">Speichern</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  pushOverlayState(remove);
  function remove(){ const el = document.getElementById('sessionDurationOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };
  document.getElementById('sessionDurationClose').onclick = close;
  document.getElementById('sessionDurationCancel').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
  const input = document.getElementById('sessionDurationInput');
  wirePopNum(input);
  const save = async () => {
    const min = Math.round(Number(input.value));
    if (!(min >= 1)) { input.focus(); return; }
    session.durationSec = min * 60;
    trimEntryTimesToDuration(session);
    await saveSessionAt(session);
    close();
    renderSessionDetail(session.id);
  };
  document.getElementById('sessionDurationSave').onclick = save;
  input.addEventListener('keydown', ev => { if (ev.key === 'Enter') save(); });
}

// Bearbeiten einer bereits gespeicherten Übung innerhalb einer abgeschlossenen Einheit —
// per Long-Press aus der Trainingsdetailseite geöffnet. Erlaubt das Ändern von kg/Wdh
// (bzw. Sekunden) je Satz, Hinzufügen/Entfernen von Sätzen, sowie den kompletten Austausch
// der Übung gegen eine andere (danach werden kg/Wdh für die neue Übung frisch eingegeben).
// Wichtig: session.entries ist die alleinige Datenquelle für sämtliche Statistiken (Verlauf,
// Fortschrittscharts, Muskelgruppen-Verteilung, PDF-Export, Rekorde/"Allzeitrekord vs. letztes
// Mal" über lastPerformance) — es gibt keinen separaten Cache. Ein Speichern hier schreibt
// direkt in session.entries, persistiert über saveSessionAt() und baut lastPerformance neu
// auf (rebuildLastPerformance()), wodurch die Änderung automatisch überall korrekt ankommt.
// Zwei Modi in einer Oberfläche: Bearbeiten einer VORHANDENEN Übung der Einheit (exerciseId
// gesetzt, wie bisher) ODER nachträgliches Hinzufügen einer NEUEN Übung (exerciseId null,
// newEntry liefert die per openSessionEntryExercisePicker() gewählte Übung mit leeren Sätzen,
// siehe openAddExerciseToSessionPrompt() weiter unten) — beide teilen sich dieselbe Sätze-
// Eingabe und den Übung-wählen/-austauschen-Picker, daher hier zusammengefasst statt dupliziert.
function openSessionEntryEditor(session, exerciseId, newEntry){
  const isNew = !exerciseId;
  const entryIndex = isNew ? -1 : session.entries.findIndex(e => e.exerciseId === exerciseId);
  if (!isNew && entryIndex < 0) return;
  // Auf einer Kopie arbeiten, damit Abbrechen (✕/Zurück/Tap daneben) nichts verändert.
  let draftEntry = JSON.parse(JSON.stringify(isNew ? newEntry : session.entries[entryIndex]));

  const existingOverlay = document.getElementById('sessionEntryEditorOverlay');
  if (existingOverlay) existingOverlay.remove();

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'sessionEntryEditorOverlay';
  document.body.appendChild(overlay);
  pushOverlayState(remove);

  function remove(){ const el = document.getElementById('sessionEntryEditorOverlay'); if (el) el.remove(); }
  const close = () => { popOverlayStateIfOpen(); remove(); };

  function render(){
    const planEx = plan.exercises.find(x => x.id === draftEntry.exerciseId);
    const isTime = draftEntry.type === 'time';
    const isCardio = isTime && !!(planEx && planEx.cardioMachine);
    const noWeight = !!(planEx && planEx.noWeight);
    // Reihenfolge Wdh vor kg, passend zur Anzeige an anderer Stelle in der App (z. B.
    // "10×20kg" in der Trainingsdetail-Liste, siehe setsLine weiter unten in dieser Datei).
    const setsHTML = draftEntry.sets.map((set, si) => isTime ? `
      <div class="set-row set-row-time" data-set="${si}">
        <span class="set-idx">${si+1}</span>
        <div class="set-dur" data-si="${si}">${durationFieldsHTML(set.seconds, isCardio)}</div>
        <button class="icon-x" data-removeset="${si}" aria-label="Satz ${si+1} entfernen">✕</button>
      </div>
      ${isCardio && cardioFieldsFor(planEx).length ? `
      <div class="set-cardio-extra" data-set="${si}">
        ${cardioFieldsFor(planEx).map(f => `
          <div class="set-cardio-field">
            <label>${f.label}</label>
            <input type="number" inputmode="decimal" enterkeyhint="done" step="${f.step}" min="${f.min ?? 0}" ${f.max !== undefined ? `max="${f.max}"` : ''} value="${set[f.key] ?? ''}" data-field="${f.key}" data-si="${si}">
          </div>`).join('')}
      </div>` : ''}
    ` : `
      <div class="set-row" data-set="${si}">
        <span class="set-idx">${si+1}</span>
        <input type="number" inputmode="numeric" enterkeyhint="done" placeholder="Wdh" value="${set.reps ?? ''}" data-field="reps" data-si="${si}">
        <input type="number" inputmode="decimal" enterkeyhint="done" placeholder="kg" step="0.5" value="${noWeight ? '' : (set.weight ?? '')}" data-field="weight" data-si="${si}" ${noWeight ? 'disabled' : ''}>
        <button class="icon-x" data-removeset="${si}" aria-label="Satz ${si+1} entfernen">✕</button>
      </div>
      ${(planEx && planEx.distanceOption) ? `
      <div class="set-cardio-extra set-distance-row" data-set="${si}">
        <div class="set-cardio-field">
          <label>Strecke (m)</label>
          <input type="number" inputmode="decimal" enterkeyhint="done" step="1" min="0" value="${set.distance ?? ''}" data-field="distance" data-si="${si}">
        </div>
      </div>` : ''}
    `).join('');
    // Kleine graue Spaltenbeschriftung über den Eingabefeldern (Wdh/kg bzw. Sek.), damit
    // klar ist, welches Feld was ist — ohne sich allein auf die Platzhalter zu verlassen.
    const setsHeaderHTML = draftEntry.sets.length ? (isTime ? `
      <div class="sets-header sets-header-time">
        <span class="sets-header-cell">#</span>
        <span class="sets-header-cell">${isCardio ? 'Dauer' : 'Zeit'}</span>
        <span class="sets-header-cell"></span>
        <span class="sets-header-cell"></span>
      </div>
    ` : `
      <div class="sets-header">
        <span class="sets-header-cell">#</span>
        <span class="sets-header-cell">Wdh</span>
        <span class="sets-header-cell">kg</span>
        <span class="sets-header-cell"></span>
        <span class="sets-header-cell"></span>
        <span class="sets-header-cell"></span>
      </div>
    `) : '';

    overlay.innerHTML = `
      <div class="add-exercise-modal" style="max-height:none;">
        <div class="add-exercise-modal-header">
          <div class="add-exercise-modal-title">${exerciseNameHTML(draftEntry.name)}</div>
          <button class="add-exercise-modal-close" id="sessionEntryEditorClose" aria-label="Abbrechen">✕</button>
        </div>
        <div class="new-exercise-modal-body">
          <button class="btn btn-ghost" id="sessionEntryEditorSwap" style="width:100%; margin-bottom:14px;">${isNew ? 'Andere Übung wählen' : 'Übung austauschen'}</button>
          ${setsHeaderHTML}
          <div class="sets" id="sessionEntryEditorSets">${setsHTML}</div>
          <div class="add-set-row">
            <button class="add-set" id="sessionEntryEditorAddSet" aria-label="Satz hinzufügen">+</button>
          </div>
        </div>
        <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none; gap:10px;">
          <button class="btn btn-primary" id="sessionEntryEditorSave" style="flex:1;">${isNew ? 'Hinzufügen' : 'Speichern'}</button>
        </div>
      </div>
    `;
    wire();
  }

  function wire(){
    document.getElementById('sessionEntryEditorClose').onclick = close;
    overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
    document.getElementById('sessionEntryEditorSwap').onclick = () => {
      openSessionEntryExercisePicker(draftEntry, (picked) => {
        draftEntry = picked;
        render();
      }, isNew ? 'Übung wählen' : 'Übung austauschen');
    };
    document.getElementById('sessionEntryEditorAddSet').onclick = () => {
      draftEntry.sets.push(draftEntry.type === 'time' ? { seconds: null, done: true } : { reps: null, weight: null, done: true });
      render();
    };
    document.querySelectorAll('#sessionEntryEditorSets [data-removeset]').forEach(btn => {
      btn.onclick = () => {
        const si = Number(btn.dataset.removeset);
        draftEntry.sets.splice(si, 1);
        render();
      };
    });
    document.querySelectorAll('#sessionEntryEditorSets .set-dur').forEach(dur => {
      const si = Number(dur.dataset.si);
      dur.querySelectorAll('[data-mmss]').forEach(input => {
        input.oninput = () => { draftEntry.sets[si].seconds = readDurationFields(dur); };
      });
    });
    document.querySelectorAll('#sessionEntryEditorSets input[data-field]').forEach(input => {
      input.oninput = () => {
        const si = Number(input.dataset.si);
        const field = input.dataset.field;
        draftEntry.sets[si][field] = input.value === '' ? null : Number(input.value);
      };
    });
    document.getElementById('sessionEntryEditorSave').onclick = async () => {
      const cleanedSets = draftEntry.sets.filter(s => Object.entries(s).some(([k,v]) => k !== 'done' && v !== null && v !== undefined && v !== ''));
      if (isNew){
        // Nichts eingetragen: einfach ohne Rückfrage abbrechen, statt eine leere Übung
        // anzulegen — anders als beim Bearbeiten gibt es hier noch nichts zu verlieren.
        if (!cleanedSets.length){ close(); return; }
        session.entries.push({
          exerciseId: draftEntry.exerciseId,
          name: draftEntry.name,
          type: draftEntry.type,
          target: draftEntry.target,
          sets: cleanedSets.map(s => ({ ...s, done: true }))
        });
      } else if (!cleanedSets.length){
        if (!await appConfirm('Übung entfernen?', { text: 'Es sind keine Sätze mehr übrig. Die Übung wird komplett aus der Einheit entfernt.', ok: 'Entfernen' })) return;
        session.entries.splice(entryIndex, 1);
      } else {
        session.entries[entryIndex] = {
          exerciseId: draftEntry.exerciseId,
          name: draftEntry.name,
          type: draftEntry.type,
          target: draftEntry.target,
          sets: cleanedSets.map(s => ({ ...s, done: true }))
        };
      }
      await saveSessionAt(session);
      rebuildLastPerformance();
      await saveJSON('lastPerformance', lastPerformance);
      close();
      renderSessionDetail(session.id);
    };
  }

  render();
}

// Öffnet den Übung-wählen-Picker und danach direkt die (auf neue Übungen erweiterte, siehe
// oben) Sätze-Eingabe — erreichbar über das kleine "+" unten in "Gesamtes Training anzeigen"
// (renderSessionDetail()). draftEntry startet mit leeren Sätzen, damit der Picker die
// Standard-Satzanzahl der gewählten Übung nimmt (ex.sets), statt eine vorhandene Satzzahl
// zu übernehmen — hier gibt es ja noch keine.
function openAddExerciseToSessionPrompt(session){
  openSessionEntryExercisePicker({ type: 'reps', sets: [] }, (newEntry) => {
    openSessionEntryEditor(session, null, newEntry);
  }, 'Übung hinzufügen');
}

// Übungsauswahl beim Austauschen einer Übung in einer bereits gespeicherten Einheit (siehe
// openSessionEntryEditor). Zeigt bewusst ALLE Planübungen (kein Ausschluss bereits in der
// Einheit vorhandener Übungen wie beim "Übung hinzufügen"-Picker im laufenden Training) —
// ein Tausch auf eine anderswo in derselben Einheit schon vorhandene Übung ist erlaubt.
// Nach Auswahl liefert onPick(newEntry) eine frische Übung mit leeren kg/Wdh-Feldern (bzw.
// Sekunden), Anzahl Sätze wird von der bisherigen Übung übernommen.
function openSessionEntryExercisePicker(draftEntry, onPick, title){
  const existingOverlay = document.getElementById('sessionEntrySwapOverlay');
  if (existingOverlay) existingOverlay.remove();

  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay';
  overlay.id = 'sessionEntrySwapOverlay';

  function listHTML(filterText){
    const q = (filterText || '').trim().toLowerCase();
    const filtered = q
      ? plan.exercises.filter(x => (x.name + exerciseAliases(x.name)).toLowerCase().includes(q) || (x.muscleGroup||'').toLowerCase().includes(q) || (x.mainMuscle||'').toLowerCase().includes(q))
      : plan.exercises;
    if (!filtered.length) return '<div class="history-empty">Keine Übungen gefunden.</div>';
    const groups = {};
    filtered.forEach(x => { const g = x.muscleGroup || 'Sonstige'; (groups[g] = groups[g] || []).push(x); });
    const ordered = MUSCLE_GROUP_ORDER.filter(g => groups[g] && groups[g].length);
    Object.keys(groups).forEach(g => { if (!ordered.includes(g)) ordered.push(g); });
    return ordered.map(g => `
      <div class="add-exercise-group-label">${g}</div>
      ${groups[g].map(x => `
        <div class="add-exercise-row" data-pickex="${x.id}" role="button" tabindex="0">
          ${x.imageData ? `<img class="add-exercise-thumb" src="${x.imageData}" alt="">` : `<span class="add-exercise-thumb-fallback">${initials(x.name)}</span>`}
          <div class="add-exercise-mid">
            <div class="add-exercise-name">${exerciseNameHTML(x.name)}</div>
            <div class="add-exercise-meta">${x.mainMuscle || x.muscleGroup || ''}</div>
          </div>
        </div>
      `).join('')}
    `).join('');
  }

  overlay.innerHTML = `
    <div class="add-exercise-modal">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">${title || 'Übung austauschen'}</div>
        <button class="add-exercise-modal-close" id="sessionEntrySwapClose" aria-label="Schließen">✕</button>
      </div>
      <div class="add-exercise-modal-body">
        <input type="text" id="sessionEntrySwapSearch" class="plan-search" placeholder="Übung oder Muskel suchen…" style="margin-bottom:14px;">
        <div id="sessionEntrySwapList">${listHTML('')}</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // WICHTIG: hier bewusst KEIN pushOverlayState() — dieses Popup liegt über dem noch
  // offenen "Übung bearbeiten"-Popup (openSessionEntryEditor), dessen History-Eintrag
  // bleibt bestehen. Ein zusätzlicher eigener Eintrag würde beim Schließen dieses
  // Sub-Popups über popOverlayStateIfOpen()/history.back() den globalen popstate-Handler
  // fälschlich einen "echten Zurück"-Schritt ausführen lassen (overlayCloseStack ist dann
  // noch nicht leer, siehe Handler), wodurch das dahinterliegende Bearbeiten-Popup
  // versehentlich mitschließt. Stattdessen wird nur der oberste Zurück-Handler
  // vorübergehend ersetzt (gleiches Muster wie bei der Rahmenfarbe-Auswahl aus dem
  // Kategorie-Popup) und beim Schließen wieder auf den ursprünglichen zurückgesetzt.
  const parentCloseFn = overlayCloseStack.length ? overlayCloseStack[overlayCloseStack.length - 1] : null;
  function pickerClose(){
    remove();
    if (parentCloseFn){
      if (overlayCloseStack.length) overlayCloseStack[overlayCloseStack.length - 1] = parentCloseFn;
      else overlayCloseStack.push(parentCloseFn);
    }
  }
  if (overlayCloseStack.length) overlayCloseStack[overlayCloseStack.length - 1] = pickerClose;
  else overlayCloseStack.push(pickerClose);

  function remove(){ const el = document.getElementById('sessionEntrySwapOverlay'); if (el) el.remove(); }
  const close = pickerClose;

  function wireRows(){
    document.querySelectorAll('#sessionEntrySwapList [data-pickex]').forEach(row => {
      row.onclick = () => {
        const ex = plan.exercises.find(x => x.id === row.dataset.pickex);
        if (!ex) return;
        const newType = ex.type === 'time' ? 'time' : 'reps';
        const setCount = Math.max(1, draftEntry.sets.length || ex.sets || 3);
        // Bisherige Werte je Satz übernehmen (gleicher Index), damit man beim Austauschen
        // nicht wieder bei leeren Feldern anfängt — nur sinnvoll, wenn beide Übungen
        // denselben Typ haben (Wdh/kg <-> Wdh/kg bzw. Sekunden <-> Sekunden).
        const sameType = draftEntry.type === newType;
        const newSets = Array.from({length: setCount}, (_, idx) => {
          const prev = sameType ? (draftEntry.sets[idx] || {}) : {};
          return newType === 'time'
            ? { seconds: prev.seconds ?? null, done: true }
            : { reps: prev.reps ?? null, weight: prev.weight ?? null, done: true };
        });
        const newEntry = {
          exerciseId: ex.id,
          name: ex.name,
          type: newType,
          target: newType === 'time'
            ? { sets: ex.sets, secondsMin: ex.secondsMin, secondsMax: ex.secondsMax }
            : { sets: ex.sets, repsMin: ex.repsMin, repsMax: ex.repsMax, weight: ex.weight },
          sets: newSets
        };
        close();
        onPick(newEntry);
      };
    });
  }
  wireRows();
  document.getElementById('sessionEntrySwapSearch').oninput = (ev) => {
    document.getElementById('sessionEntrySwapList').innerHTML = listHTML(ev.target.value);
    wireRows();
  };
  document.getElementById('sessionEntrySwapClose').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
}

