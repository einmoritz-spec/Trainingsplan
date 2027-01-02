/* ---------------------------------------------------
   11b-active-session-render.js
   ---------------------------------------------------
   Teil 2/3 der ehemals einzelnen 11-active-session.js — reiner Dateigrößen-
   Split ohne inhaltliche Änderung, siehe Kopf von 11a-active-session.js.
   Läuft nach 11a, vor 11c. Enthält bewusst NUR eine einzige, sehr große
   Funktion (renderActive(), ~700 Zeilen) — die zentrale Render-Funktion der
   aktiven Trainingsseite ließ sich nicht sinnvoll weiter unterteilen, ohne
   sie selbst aufzubrechen, was das Risiko für Folgefehler deutlich erhöht
   hätte. Der Dateigrößen-Nutzen kommt hier rein aus der Trennung von 11a/11c.
--------------------------------------------------- */
/* ---------------------------------------------------
   Sätze-Liste (Header + Zeilen) der aktuellen Übung — als eigene Funktion ausgelagert, damit
   sie sowohl vom vollen renderActive() als auch von refreshCurrentSets() (gezieltes Update nur
   von #currentSets bei reiner Werteingabe, siehe dort) genutzt werden kann, ohne Duplikation.
   Erwartet dieselben drei Werte, die renderActive() ohnehin am Anfang berechnet.
--------------------------------------------------- */
// Plus/Minus unter dem aktuellen Satz — in den Trainingstools einschaltbar, Standard AUS.
// Ohne Trainingstools (kein Zahnrad) auch nicht sichtbar, sonst ließe es sich nicht abschalten.
function setStepperEnabled(){
  return plan.trainingToolsEnabled === true && plan.setStepperEnabled === true;
}
// Haken unter den Sätzen, der alle auf einmal abhakt. Standard an.
function checkAllShown(){
  return plan.trainingToolsEnabled !== true || plan.checkAllEnabled !== false;
}
// Der aktuelle Satz ist der erste noch nicht abgehakte; zeigt er gerade einen Steigerungs-
// Vorschlag, gibt es keine Tasten, bis dieser beantwortet ist.
function stepperSetIndex(entry, ei){
  if (!setStepperEnabled() || entry.type === 'time') return -1;
  const si = entry.sets.findIndex(s => !s.done);
  return perfSuggestion && perfSuggestion.entryIndex === ei && perfSuggestion.setIndex === si ? -1 : si;
}
function setStepperHTML(si, rpeShown, planEx){
  const pair = (field, name) => `
      <div class="set-step-pair" data-pair="${field}">
        <button type="button" data-step="${field}" data-dir="-1" aria-label="${name} verringern, Satz ${si+1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"></path></svg></button>
        <button type="button" data-step="${field}" data-dir="1" aria-label="${name} erhöhen, Satz ${si+1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"></path></svg></button>
      </div>`;
  return `
    <div class="set-stepper ${rpeShown ? 'has-rpe' : ''}" data-step-set="${si}">${planEx && planEx.noWeight ? '' : pair('weight', 'Gewicht')}${pair('reps', 'Wiederholungen')}
    </div>`;
}

function buildCurrentSetsMarkup(entry, ei, currentPlanEx){
  if (!entry) return '';
  // RPE-Spalte nur wenn in den Einstellungen aktiviert (siehe rpeEnabled(), 04-utils.js) —
  // Standard ist AUS, dann sieht die Sätze-Tabelle exakt wie vorher aus. Gilt für ALLE
  // Übungstypen gleichermaßen (Kraft, Zeit/Plank, Kardiogeräte) — Anstrengung lässt sich
  // genauso bei einer gehaltenen Position oder einer Kardio-Einheit einschätzen wie bei einem
  // Kraftsatz.
  const rpeShown = rpeEnabled();

  const setsHeaderHTML = entry.type === 'time' ? `
    <div class="sets-header sets-header-time ${rpeShown ? 'has-rpe' : ''}">
      <span class="sets-header-cell"></span>
      <span class="sets-header-cell">${currentPlanEx && currentPlanEx.cardioMachine ? '' : 'Sek.'}</span>
      ${rpeShown ? '<span class="sets-header-cell">RPE</span>' : ''}
      <span class="sets-header-cell"></span>
      <span class="sets-header-cell"></span>
    </div>
  ` : `
    <div class="sets-header ${rpeShown ? 'has-rpe' : ''}">
      <span class="sets-header-cell"></span>
      <span class="sets-header-cell">KG</span>
      <span class="sets-header-cell">WDH</span>
      <button class="sets-header-cell sets-header-cell-toggle" id="btnToggleSetMetric" type="button">${activeSetMetricMode === 'vol' ? 'VOL' : activeSetMetricMode === '10rm' ? '10RM' : '1RM'}</button>
      ${rpeShown ? '<span class="sets-header-cell">RPE</span>' : ''}
      <span class="sets-header-cell"></span>
      <span class="sets-header-cell"></span>
    </div>
  `;

  const stepperSi = stepperSetIndex(entry, ei);
  const setsHTML = entry.sets.map((set, si) => {
    const isSuggestSet = !!(perfSuggestion && perfSuggestion.entryIndex === ei && perfSuggestion.setIndex === si);
    return entry.type === 'time' ? `
    <div class="set-row set-row-time ${rpeShown ? 'has-rpe' : ''} ${set.done ? 'set-done' : ''} ${isSuggestSet ? 'perf-suggest-active' : ''}" data-set="${si}">
      <span class="set-idx">${isSuggestSet ? `<svg class="perf-suggest-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4"></path><path d="M5 11l7-7 7 7"></path></svg>` : si+1}</span>
      ${isSuggestSet ? `
      <input type="number" inputmode="numeric" enterkeyhint="done" id="perfSuggestSeconds" value="${perfSuggestion.seconds}" aria-label="Sekunden">
      ` : currentPlanEx && currentPlanEx.cardioMachine && set.sw ? `
      <button type="button" class="cardio-sw-chip ${set.sw.start ? 'running' : 'paused'}" data-cardio-sw="${ei}:${si}" data-open-sw="${si}" aria-label="Stoppuhr öffnen">
        <span class="cardio-sw-dot"></span><span class="cardio-sw-chip-time">${fmtDuration(Math.floor(cardioSwElapsedMs(set.sw) / 1000))}</span>
        <span class="cardio-sw-chip-state">${set.sw.start ? 'läuft' : 'Pause'}</span>
      </button>
      ` : currentPlanEx && currentPlanEx.cardioMachine ? `
      <div class="mmss-field-row">
        ${durationFieldsHTML(set.seconds, true)}
        <button type="button" class="seconds-timer-btn" data-start-timer="${si}" aria-label="Stoppuhr für Satz ${si+1} starten">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l3 2"></path><path d="M9 2h6"></path></svg>
        </button>
      </div>
      ` : `
      <div class="seconds-field-row">
        <input type="number" inputmode="numeric" enterkeyhint="done" placeholder="Sekunden" value="${set.seconds ?? ''}" data-field="seconds" data-si="${si}">
        <button type="button" class="seconds-timer-btn" data-start-timer="${si}" aria-label="Stoppuhr für Satz ${si+1} starten">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l3 2"></path><path d="M9 2h6"></path></svg>
        </button>
      </div>
      `}
      ${rpeShown ? (isSuggestSet ? '<span></span>' : `<input type="number" inputmode="decimal" enterkeyhint="done" placeholder="RPE" step="${RPE_STEP}" min="${RPE_MIN}" max="${RPE_MAX}" value="${set.rpe ?? ''}" data-field="rpe" data-si="${si}" class="rpe-input" aria-label="RPE (Anstrengung) Satz ${si+1}">`) : ''}
      ${isSuggestSet ? `
      <button class="perf-suggest-row-confirm" id="perfSuggestConfirm" type="button" aria-label="Vorschlag übernehmen">✓</button>
      <button class="perf-suggest-row-reject" id="perfSuggestReject" type="button" aria-label="Vorschlag ablehnen">✕</button>
      ` : `
      <button class="set-check ${set.done ? 'checked' : ''}" data-checkset="${si}" aria-label="Satz ${si+1} erledigt">✓</button>
      ${currentPlanEx && currentPlanEx.cardioMachine ? '' : `<button class="icon-x" data-removeset="${si}" aria-label="Satz ${si+1} entfernen">✕</button>`}
      `}
    </div>
    ${cardioFieldsFor(currentPlanEx).length ? `
    <div class="set-cardio-extra" data-set="${si}">
      ${cardioFieldsFor(currentPlanEx).map(f => `
        <div class="set-cardio-field">
          <label>${f.label}</label>
          <input type="number" inputmode="decimal" enterkeyhint="done" step="${f.step}" min="${f.min ?? 0}" ${f.max !== undefined ? `max="${f.max}"` : ''} value="${set[f.key] ?? ''}" data-field="${f.key}">
        </div>
      `).join('')}
    </div>` : ''}
    ${currentPlanEx && currentPlanEx.cardioMachine && !isSuggestSet ? `
    <div class="cardio-live" id="cardioLive${si}">${cardioLiveHTML(cardioSetMetrics(currentPlanEx, set, { seconds: set.sw ? Math.floor(cardioSwElapsedMs(set.sw) / 1000) : set.seconds, rpe: cardioEntryRpe(entry) }))}</div>` : ''}
  ` : `
    <div class="set-row ${rpeShown ? 'has-rpe' : ''} ${set.done ? 'set-done' : ''} ${isSuggestSet ? 'perf-suggest-active' : ''}" data-set="${si}">
      <span class="set-idx">${isSuggestSet ? `<svg class="perf-suggest-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4"></path><path d="M5 11l7-7 7 7"></path></svg>` : (set.warmup ? 'WU' : si+1)}</span>
      <input type="number" inputmode="decimal" enterkeyhint="done" placeholder="${currentPlanEx && currentPlanEx.bodyweightExercise ? '+kg' : 'kg'}" step="0.5" value="${isSuggestSet ? perfSuggestion.weight : (currentPlanEx && currentPlanEx.noWeight ? '' : (set.weight ?? ''))}" ${isSuggestSet ? 'id="perfSuggestWeight"' : `data-field="weight" data-si="${si}"`} class="${currentPlanEx && currentPlanEx.bodyweightExercise && !isSuggestSet ? 'weight-input-optional' : ''}" ${currentPlanEx && currentPlanEx.noWeight && !isSuggestSet ? 'disabled' : ''}>
      <input type="number" inputmode="numeric" enterkeyhint="done" placeholder="Wdh" value="${isSuggestSet ? perfSuggestion.reps : (set.reps ?? '')}" ${isSuggestSet ? 'id="perfSuggestReps"' : `data-field="reps" data-si="${si}"`}>
      <span class="set-vol">${isSuggestSet ? '' : ((currentPlanEx && currentPlanEx.noWeight) ? '–' : (setMetricValue(set.reps, set.weight, currentPlanEx, activeSetMetricMode) ?? '–'))}</span>
      ${rpeShown ? (isSuggestSet ? '<span></span>' : `<input type="number" inputmode="decimal" enterkeyhint="done" placeholder="RPE" step="${RPE_STEP}" min="${RPE_MIN}" max="${RPE_MAX}" value="${set.rpe ?? ''}" data-field="rpe" data-si="${si}" class="rpe-input" aria-label="RPE (Anstrengung) Satz ${si+1}">`) : ''}
      ${isSuggestSet ? `
      <button class="perf-suggest-row-confirm" id="perfSuggestConfirm" type="button" aria-label="Vorschlag übernehmen">✓</button>
      <button class="perf-suggest-row-reject" id="perfSuggestReject" type="button" aria-label="Vorschlag ablehnen">✕</button>
      ` : `
      <button class="set-check ${set.done ? 'checked' : ''}" data-checkset="${si}" aria-label="Satz ${si+1} erledigt">✓</button>
      <button class="icon-x" data-removeset="${si}" aria-label="Satz ${si+1} entfernen">✕</button>
      `}
    </div>${si === stepperSi ? setStepperHTML(si, rpeShown, currentPlanEx) : ''}
    ${(currentPlanEx && currentPlanEx.distanceOption && !isSuggestSet) ? `
    <div class="set-cardio-extra set-distance-row" data-set="${si}">
      <div class="set-cardio-field">
        <label>Strecke (m)</label>
        <input type="number" inputmode="decimal" enterkeyhint="done" step="1" min="0" value="${set.distance ?? ''}" data-field="distance" data-si="${si}">
      </div>
    </div>` : ''}
  `;
  }).join('');

  return setsHeaderHTML + setsHTML;
}

/* ---------------------------------------------------
   Verkabelung der Eingabefelder innerhalb #currentSets (Gewicht/Wdh/Sekunden/Kardio-Zusatz-
   felder je Satz) — als eigene Funktion ausgelagert, damit sie sowohl nach dem vollen
   renderActive() als auch nach refreshCurrentSets() (siehe dort) erneut aufgerufen werden kann,
   ohne die komplette Verkabelungslogik zu duplizieren.
--------------------------------------------------- */
function wireCurrentSetsInputs(entry, ei, currentPlanEx){
  // Aktualisiert die Live-Zeile (≈ km · Schritte · kcal) eines Kardio-Satzes anhand der GERADE
  // getippten Werte (nicht erst nach dem Speichern) — liest Minuten/Sekunden und die Gerätefelder
  // direkt aus dem DOM, da diese über zwei getrennte Zeilen (.set-row/.set-cardio-extra) verteilt sind.
  function refreshCardioDistanceDisplay(si){
    if (!currentPlanEx || !currentPlanEx.cardioMachine) return;
    const liveEl = document.getElementById(`cardioLive${si}`);
    if (!liveEl) return;
    const setRow = document.querySelector(`#currentSets .set-row[data-set="${si}"]`);
    const extraRow = document.querySelector(`#currentSets .set-cardio-extra[data-set="${si}"]`);
    const probe = { ...entry.sets[si] };
    const durEl = setRow && setRow.querySelector('.set-mmss');
    if (durEl){
      probe.seconds = readDurationFields(durEl);
    } else if (probe.sw){
      probe.seconds = Math.floor(cardioSwElapsedMs(probe.sw) / 1000);
    }
    if (extraRow) extraRow.querySelectorAll('input[data-field]').forEach(el => {
      probe[el.dataset.field] = el.value === '' ? null : Number(el.value);
    });
    liveEl.innerHTML = cardioLiveHTML(cardioSetMetrics(currentPlanEx, probe, { rpe: cardioEntryRpe(entry) }));
  }

  const currentSetsEl = document.getElementById('currentSets');
  if (!currentSetsEl) return;
  currentSetsEl.querySelectorAll('.set-row, .set-cardio-extra').forEach(row => {
    const si = Number(row.dataset.set);
    row.querySelectorAll('input[data-field]').forEach(input => {
      input.onkeydown = (ev) => {
        if (ev.key === 'Enter'){
          ev.preventDefault();
          // Statt immer nur die Tastatur zu schließen: springt zum NÄCHSTEN Eingabefeld
          // derselben Zeile (z. B. kg → Wdh), aber NUR wenn dieses noch leer ist — steht
          // dort schon ein Wert (z. B. aus der Übernahme vom vorherigen Satz), bleibt
          // "Bestätigen" wie gewohnt beim Schließen der Tastatur (kein ungewolltes
          // Überspringen eines bereits ausgefüllten Feldes). input.blur() löst über den
          // bestehenden onchange-Handler refreshCurrentSets() aus, das NUR #currentSets neu
          // aufbaut (siehe dort) — das Zielfeld muss deshalb ERST NACH diesem Neuaufbau frisch
          // aus dem DOM geholt werden, ein vorher gemerkter Knoten wäre danach bereits verwaist.
          const fieldsInRow = Array.from(row.querySelectorAll('input[data-field]'));
          const idx = fieldsInRow.indexOf(input);
          const nextInput = fieldsInRow[idx + 1];
          const nextField = (nextInput && nextInput.value === '' && !nextInput.disabled) ? nextInput.dataset.field : null;
          input.blur(); // löst onchange aus (Wert übernehmen, speichern, neu rendern)
          if (nextField){
            const freshNext = document.querySelector(`#currentSets input[data-field="${nextField}"][data-si="${si}"]`);
            if (freshNext) freshNext.focus();
          }
        }
      };
      input.onchange = () => {
        const val = input.value === '' ? null : Number(input.value);
        const field = input.dataset.field;
        // Läuft gerade die Kardio-Stoppuhr, zählt der alte Wert bis jetzt (Ø-Tempo etc.).
        if (entry.sets[si] && entry.sets[si].sw) cardioSwFieldChanged(entry.sets[si], field, val);
        // Trägt den Wert direkt beim Eintragen (kein Abhaken nötig) in diesen Satz ein
        // und schreibt ihn wie beim Abhaken automatisch in alle direkt folgenden, noch
        // leeren bzw. nur automatisch befüllten Sätze fort (applySetValueAndPropagate).
        applySetValueAndPropagate(entry, si, { [field]: val });
        if (field === 'weight') rememberWeightStep(currentPlanEx, weightStepOfValue(val, currentPlanEx));
        persistActiveSession();
        // Reine Werteingabe ändert weder den erledigt-Status noch die Übungsauswahl/
        // Bilderleiste — ein gezieltes Neuaufbauen NUR von #currentSets reicht, siehe
        // refreshCurrentSets(). Das ist der Kern der Bugfix-Lektion "Long-Press-Drag/
        // scrollLeft/Fokus nach komplettem Rebuild": je kleiner der neu aufgebaute
        // Bereich, desto weniger Nebenwirkungen dieser Art entstehen können.
        refreshCurrentSets();
      };
      if (entry.type !== 'time'){
        input.oninput = () => {
          const s = entry.sets[si];
          const reps = input.dataset.field === 'reps' ? (input.value === '' ? null : Number(input.value)) : s.reps;
          const weight = input.dataset.field === 'weight' ? (input.value === '' ? null : Number(input.value)) : s.weight;
          const volEl = row.querySelector('.set-vol');
          if (volEl) volEl.textContent = setMetricValue(reps, weight, currentPlanEx, activeSetMetricMode) ?? '–';
        };
      } else if (currentPlanEx && currentPlanEx.cardioMachine){
        input.oninput = () => refreshCardioDistanceDisplay(si);
      }
    });
    // Kardio: Minuten + Sekunden werden getrennt eingegeben, aber weiterhin als eine
    // gemeinsame Sekundenzahl in set.seconds gespeichert — dieselbe Datengrundlage wie bei
    // allen anderen Zeit-Übungen (Verlauf, Rekorde, PDF etc. bleiben dadurch unverändert).
    const minEl = row.querySelector('[data-mmss="min"]');
    const secEl = row.querySelector('[data-mmss="sec"]');
    const durEl = row.querySelector('.set-mmss');
    if (minEl && secEl){
      const commit = () => {
        const seconds = readDurationFields(durEl);
        // Wie bei Gewicht/Wdh: Dauer direkt beim Eintragen in Folge-Sätze übernehmen.
        applySetValueAndPropagate(entry, si, { seconds });
        persistActiveSession();
        refreshCurrentSets(); // reine Werteingabe, siehe Kommentar oben
      };
      durEl.querySelectorAll('[data-mmss]').forEach(el => {
        el.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); el.blur(); } };
        el.onchange = commit;
        el.oninput = () => refreshCardioDistanceDisplay(si);
      });
    }
    // Kardio-Stoppuhr (openCardioStopwatch(), 04b-cardio.js): startet über den Uhr-Knopf, der
    // laufende/pausierte Chip öffnet sie wieder. "Fertig" schreibt die Zeit in den Satz und hakt
    // ihn ab — autoCheckSetAfterTimer ändert den erledigt-Status (Bilderleiste, ggf. Pausetimer),
    // betrifft also mehr als nur #currentSets, daher der volle renderActive().
    const openSw = () => openCardioStopwatch(ei, si, (sec) => {
      if (sec > 0) autoCheckSetAfterTimer(entry, ei, si);
      persistActiveSession();
      renderActive();
    });
    const cardioTimerBtn = row.querySelector('.mmss-field-row .seconds-timer-btn');
    if (cardioTimerBtn) cardioTimerBtn.onclick = openSw;
    const swChip = row.querySelector('[data-open-sw]');
    if (swChip){ swChip.onclick = openSw; cardioSwEnsureTicker(); }
    if (entry.type === 'time' && !(minEl && secEl)){
      const secondsInput = row.querySelector('[data-field="seconds"]');
      const timerBtn = row.querySelector('.seconds-timer-btn');
      if (timerBtn && secondsInput){
        timerBtn.onclick = () => {
          openPlankTimerOverlay((sec) => {
            applySetValueAndPropagate(entry, si, { seconds: sec });
            autoCheckSetAfterTimer(entry, ei, si); // siehe Kommentar oben — voller renderActive()
            persistActiveSession();
            renderActive();
          });
        };
      }
    }
  });
}

// Schreibt einen Wert in Satz, Feld und VOL-Anzeige, ohne #currentSets neu aufzubauen.
function setValueInPlace(row, set, field, value, planEx, weightStep){
  set[field] = value;
  if (field === 'weight' && weightStep !== inputWeightStepFor(planEx)) rememberWeightStep(planEx, weightStep);
  row.querySelector(`input[data-field="${field}"]`).value = value ?? '';
  const volEl = row.querySelector('.set-vol');
  if (volEl) volEl.textContent = (planEx && planEx.noWeight) ? '–' : (setMetricValue(set.reps, set.weight, planEx, activeSetMetricMode) ?? '–');
  if (navigator.vibrate) navigator.vibrate(10);
  persistActiveSession();
}

// Wischen auf kg/Wdh/RPE — wie Plus/Minus in den Trainingstools einschaltbar, Standard AUS.
function setSwipeEnabled(){
  return plan.trainingToolsEnabled === true && plan.setSwipeEnabled === true;
}
// Der erste Schritt (und jeder Richtungswechsel) kommt früh, jeder weitere in dieselbe Richtung
// erst nach deutlich mehr Weg: Ein kurzer Wisch soll genau EINEN Schritt ergeben. Mit 24px für
// alle Schritte sprangen die Wdh auf dem Handy gleich um zwei.
const SET_SWIPE_FIRST_PX = 24;
const SET_SWIPE_NEXT_PX = 60;
// Hoch = mehr, runter = weniger. Zurückziehen im selben Zug geht die schon gezeigten Werte
// rückwärts durch (trail), damit man auch wieder beim krummen oder leeren Startwert landet.
function wireSetSwipe(scope, entry, planEx){
  const on = setSwipeEnabled();
  scope.classList.toggle('swipe-on', on);
  if (!on) return;
  const weightStep = entryWeightStep(entry, planEx);
  const units = { weight: 'kg', reps: 'Wdh', rpe: 'RPE' };
  scope.querySelectorAll('.set-row input[data-field]').forEach(input => {
    const field = input.dataset.field;
    if (!units[field] || input.disabled) return;
    const row = input.closest('.set-row');
    const si = Number(row.dataset.set);
    const set = entry.sets[si];
    let anchor = null, trail = null, pos = 0, lastDir = 0, bubble = null;

    const showBubble = () => {
      if (!bubble){
        bubble = document.createElement('div');
        bubble.className = 'swipe-bubble';
        bubble.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bubble);
      }
      const value = trail[pos];
      bubble.innerHTML = `${value === null ? '–' : formatGermanNumber(value)}<small>${units[field]}</small>`;
      const r = input.getBoundingClientRect(), b = bubble.getBoundingClientRect();
      bubble.style.left = `${Math.max(8, Math.min(window.innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2))}px`;
      bubble.style.top = `${Math.max(8, r.top - b.height - 22)}px`;
    };
    const move = (dir) => {
      const known = trail[pos + dir];
      if (known === undefined){
        const next = steppedSetValue(field, trail[pos], dir, planEx, { weightStep, rpeStart: field === 'rpe' ? lastLoggedRpeFor(entry.exerciseId, si) : null });
        if (next === null) return false;
        if (dir > 0) trail.push(next); else { trail.unshift(next); pos++; }
      }
      pos += dir;
      setValueInPlace(row, set, field, trail[pos], planEx, weightStep);
      return true;
    };
    const end = (ev) => {
      if (anchor === null) return;
      anchor = null;
      if (!trail) return; // nur angetippt: Ziffernblock/Rad öffnen wie gewohnt
      if (ev.cancelable) ev.preventDefault(); // kein Klick, also auch kein Ziffernblock
      trail = null;
      bubble.remove();
      bubble = null;
      if (active && active.entries[active.currentIndex] === entry) refreshCurrentSets();
    };

    input.addEventListener('touchstart', (ev) => {
      if (ev.touches.length === 1){ anchor = ev.touches[0].clientY; lastDir = 0; }
    }, { passive: true });
    input.addEventListener('touchmove', (ev) => {
      if (anchor === null) return;
      if (ev.cancelable) ev.preventDefault();
      const y = ev.touches[0].clientY;
      for (;;){
        const dir = anchor > y ? 1 : -1;
        const need = dir === lastDir ? SET_SWIPE_NEXT_PX : SET_SWIPE_FIRST_PX;
        if (Math.abs(anchor - y) < need) break;
        if (!trail){ trail = [set[field] ?? null]; pos = 0; }
        // Am Anschlag folgt der Bezugspunkt dem Finger, damit Umkehren sofort wirkt.
        anchor = move(dir) ? anchor - dir * need : y;
        lastDir = dir;
        showBubble();
      }
    }, { passive: false });
    input.addEventListener('touchend', end);
    input.addEventListener('touchcancel', end);
    input.addEventListener('contextmenu', (ev) => ev.preventDefault());
  });
}

// Plus/Minus: Antippen = ein Schritt, Halten = läuft weiter. Ändert nur Feld und VOL-Anzeige an
// Ort und Stelle; ein Neuaufbau würde die gehaltene Taste unter dem Finger austauschen. Folge-
// Sätze bleiben unberührt (leere füllt wie gewohnt das Abhaken), sonst bekämen sie beim
// Hochzählen schon den ersten Zwischenwert.
function wireSetStepper(scope, entry, planEx){
  const box = scope.querySelector('.set-stepper');
  if (!box) return;
  const si = Number(box.dataset.stepSet);
  const set = entry.sets[si];
  const row = scope.querySelector(`.set-row[data-set="${si}"]`);
  const weightStep = entryWeightStep(entry, planEx);
  const btns = [...box.querySelectorAll('[data-step]')];
  const nextFor = (btn) => steppedSetValue(btn.dataset.step, set[btn.dataset.step], Number(btn.dataset.dir), planEx, { weightStep });
  const syncLimits = () => btns.forEach(b => b.setAttribute('aria-disabled', String(nextFor(b) === null)));
  const step = (btn) => {
    const next = nextFor(btn);
    if (next === null) return false;
    setValueInPlace(row, set, btn.dataset.step, next, planEx, weightStep);
    syncLimits();
    return true;
  };
  btns.forEach(btn => {
    let timer = null, held = false;
    const stop = () => { clearTimeout(timer); timer = null; };
    const repeat = () => {
      held = true;
      if (btn.isConnected && step(btn)) timer = setTimeout(repeat, 140);
    };
    btn.onpointerdown = () => { stop(); held = false; timer = setTimeout(repeat, 450); };
    btn.onpointerup = btn.onpointerleave = btn.onpointercancel = stop;
    btn.oncontextmenu = (ev) => ev.preventDefault();
    btn.onclick = () => { stop(); if (!held) step(btn); held = false; };
  });
  syncLimits();
}

// Verkabelt die BUTTONS innerhalb von #currentSets (Abhaken, Satz entfernen, VOL/10RM/1RM-
// Umschalter). Musste zusammen mit wireCurrentSetsInputs() aus dem großen renderActive()-Block
// ausgelagert werden, weil refreshCurrentSets() den Inhalt von #currentSets komplett neu
// aufbaut: die frisch erzeugten Buttons hatten danach KEINE Handler mehr, weil sie zuvor nur
// im vollen Render-Durchlauf (app.querySelectorAll) gebunden wurden.
// BUGFIX dazu: dadurch ließ sich nach jeder Werteingabe, die refreshCurrentSets() auslöst
// (z. B. RPE eintragen, aber genauso Gewicht/Wdh/Sekunden), kein Satz mehr abhaken — bis man
// einmal die Übung wechselte und zurückkam, da erst das wieder einen vollen renderActive()
// auslöste. Jetzt binden beide Wege dieselben Handler.
function wireCurrentSetsButtons(entry, ei, currentPlanEx){
  const scope = document.getElementById('currentSets');
  if (!scope) return;
  wireSetStepper(scope, entry, currentPlanEx);
  wireSetSwipe(scope, entry, currentPlanEx);

  scope.querySelectorAll('[data-checkset]').forEach(btn => {
    btn.onclick = () => {
      const si = Number(btn.dataset.checkset);
      // Abhaken bei laufender/pausierter Kardio-Stoppuhr übernimmt die gestoppte Zeit.
      if (entry.sets[si].sw) cardioSwFinish(entry.sets[si], cardioFieldsFor(currentPlanEx));
      const wasDone = entry.sets[si].done;
      entry.sets[si].done = !wasDone;
      if (!wasDone){
        // Satz wurde gerade abgehakt: komplett leere Folge-Sätze automatisch
        // mit denselben Werten (kg + Wdh bzw. Sekunden) vorausfüllen, damit man
        // bei gleichbleibendem Gewicht/Wdh nicht jeden Satz neu eintippen muss.
        applySetValueAndPropagate(entry, si, entry.type === 'time'
          ? { seconds: entry.sets[si].seconds, ...Object.fromEntries(cardioFieldsFor(currentPlanEx).map(f => [f.key, entry.sets[si][f.key]])) }
          : { reps: entry.sets[si].reps, weight: entry.sets[si].weight,
              ...(currentPlanEx && currentPlanEx.distanceOption ? { distance: entry.sets[si].distance ?? null } : {}) });
      }
      if (!wasDone){
        afterSetChecked(entry, ei);
        // Standard-Pausetimer (Einstellungen → Pause und Bildschirm, oder im
        // Training über openTrainingToolsPrompt()): startet automatisch eine Pause
        // in der hinterlegten Länge, sobald ein Satz abgehakt wird — genau wie ein
        // manueller Tap auf einen der 30/60/90s-Buttons, nur ohne dass man selbst
        // draufdrücken muss. Nur wenn eine Dauer hinterlegt ist (Standard: keine).
        if (plan.defaultRestSeconds) startRest(plan.defaultRestSeconds);
      }
      renderActive();
    };
  });

  scope.querySelectorAll('[data-removeset]').forEach(btn => {
    btn.onclick = () => {
      const si = Number(btn.dataset.removeset);
      const removedSet = entry.sets[si];
      // Nur nachfragen/Undo anbieten, wenn im Satz schon etwas eingetragen war — ein
      // leerer, noch unbenutzter Satz lässt sich weiterhin ohne Rückfrage entfernen.
      const hasData = entry.type === 'time'
        ? (removedSet.seconds !== null && removedSet.seconds !== undefined)
        : ((removedSet.reps !== null && removedSet.reps !== undefined) || (removedSet.weight !== null && removedSet.weight !== undefined));
      entry.sets.splice(si, 1);
      if (perfSuggestion && perfSuggestion.entryIndex === ei && perfSuggestion.setIndex >= si) perfSuggestion = null;
      renderActive();
      if (hasData){
        showUndoToast(`Satz ${si + 1} entfernt.`, () => {
          entry.sets.splice(si, 0, removedSet);
          renderActive();
        });
      }
    };
  });

  const toggleSetMetricBtn = document.getElementById('btnToggleSetMetric');
  if (toggleSetMetricBtn){
    toggleSetMetricBtn.onclick = () => {
      // Rotiert bei jedem Tap durch VOL → 10RM → 1RM → VOL … und merkt sich die Wahl auch
      // für die restliche Trainingseinheit (nicht nur für diese eine Übung).
      activeSetMetricMode = activeSetMetricMode === 'vol' ? '10rm' : activeSetMetricMode === '10rm' ? '1rm' : 'vol';
      renderActive();
    };
  }
}

// Gezieltes Update NUR der Sätze-Liste (#currentSets) nach reiner Werteingabe (Gewicht/Wdh/
// Sekunden/Kardio-Zusatzfelder), OHNE die komplette Seite (app.innerHTML) neu aufzubauen. Das
// vermeidet strukturell die ganze Klasse von Bugs, die aus dem kompletten Rebuild entstand
// (Bilderleiste sprang an den Anfang zurück, Fokus musste nach dem Rebuild erst wieder
// mühsam aus dem DOM geholt werden, s. Kommentare in wireCurrentSetsInputs()/renderActive()
// weiter oben) — Übungsauswahl, Bilderleiste, Timer-Anzeige, Pause-Ring etc. bleiben von
// dieser Art Update komplett unberührt, weil sie außerhalb von #currentSets liegen.
// Sicherheitsnetz: bricht auf den vollen renderActive() zurück, falls #currentSets aus
// irgendeinem Grund (noch) nicht existiert, z. B. bei unerwarteter Zwischenzustands-Änderung.
function refreshCurrentSets(){
  if (!active) return;
  const ei = active.currentIndex;
  const entry = active.entries[ei];
  const currentSetsEl = document.getElementById('currentSets');
  if (!entry || !currentSetsEl){ renderActive(); return; }
  const currentPlanEx = plan.exercises.find(x => x.id === entry.exerciseId);
  currentSetsEl.innerHTML = buildCurrentSetsMarkup(entry, ei, currentPlanEx);
  wireCurrentSetsInputs(entry, ei, currentPlanEx);
  wireCurrentSetsButtons(entry, ei, currentPlanEx);
}

function renderActive(){
  accrueExerciseTime();
  persistActiveSession();
  // Der Übungs-Bilderleiste (.thumb-strip) wird bei JEDEM renderActive() komplett neu aus dem
  // Template gebaut (app.innerHTML = ...) — ein frisches DOM-Element hat scrollLeft standardmäßig
  // wieder 0, wodurch die Leiste bei jedem Re-Render (Übung abhaken, Übung starten, Umsortieren,
  // Timer-Tick, etc.) sichtbar an den Anfang zurückspringt, auch wenn man selbst gar nicht
  // gewischt hat. Fix: Scroll-Position VOR dem Neuaufbau merken und danach 1:1 wiederherstellen —
  // die Leiste bewegt sich dadurch wirklich nur noch, wenn die Person selbst wischt (kein
  // automatisches Zurück- oder Vorspringen mehr).
  const prevStripEl = app.querySelector('.thumb-strip');
  const prevStripScrollLeft = prevStripEl ? prevStripEl.scrollLeft : null;
  if (active.currentIndex >= active.entries.length) active.currentIndex = Math.max(0, active.entries.length - 1);
  const ei = active.currentIndex;
  const entry = active.entries[ei];
  const currentPlanEx = entry ? plan.exercises.find(x => x.id === entry.exerciseId) : null;

  // Ein noch offener Performancemodus-Vorschlag gehört immer zur Übung, bei der er ausgelöst
  // wurde — wechselt man währenddessen die Übung (Kachel-Leiste), verwirft sich der Vorschlag
  // stillschweigend (die zugrunde liegenden Satz-Werte bleiben dabei unverändert).
  if (perfSuggestion && (perfSuggestion.entryIndex !== ei || !entry || perfSuggestion.setIndex >= entry.sets.length)){
    perfSuggestion = null;
  }
  maybeShowPerfSuggestion(entry, ei, currentPlanEx);

  const renderThumbButtonHTML = (e, i) => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    const img = planEx && planEx.imageData;
    return `
    <button class="thumb ${i === ei ? 'active' : ''} ${isEntryDone(e) ? 'done' : ''}" data-thumb="${i}" aria-label="${esc(e.name)}">
      <span class="thumb-media">
        ${img ? `<img class="thumb-img" src="${img}" alt="">` : `<span class="thumb-initials">${initials(e.name)}</span>`}
      </span>
      ${isEntryDone(e) ? '<span class="thumb-check">✓</span>' : ''}
    </button>
  `;
  };
  const thumbUnits = computeThumbUnits();
  const thumbsHTML = thumbUnits.map(u => {
    if (u.startIndex === u.endIndex){
      return renderThumbButtonHTML(active.entries[u.startIndex], u.startIndex);
    }
    const isGroupActive = (ei >= u.startIndex && ei <= u.endIndex);
    let memberThumbsHTML = '';
    for (let idx = u.startIndex; idx <= u.endIndex; idx++){
      memberThumbsHTML += renderThumbButtonHTML(active.entries[idx], idx);
    }
    return `
    <div class="thumb-superset-group ${isGroupActive ? 'thumb-superset-group-active' : ''}">
      <span class="thumb-superset-label">Supersatz</span>
      ${memberThumbsHTML}
    </div>
  `;
  }).join('') + `<button class="thumb thumb-add" id="thumbAdd" aria-label="Übung hinzufügen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;

  const addedIds = new Set(active.entries.map(x => x.exerciseId));
  const available = plan.exercises.filter(x => !addedIds.has(x.id));
  const availableGroups = {};
  available.forEach(x => {
    const g = x.muscleGroup || 'Sonstige';
    (availableGroups[g] = availableGroups[g] || []).push(x);
  });
  const orderedAvailableGroups = MUSCLE_GROUP_ORDER.filter(g => availableGroups[g] && availableGroups[g].length);
  Object.keys(availableGroups).forEach(g => { if (!orderedAvailableGroups.includes(g)) orderedAvailableGroups.push(g); });
  const defaultOpenGroups = defaultOpenAddExerciseGroups(availableGroups);
  // Oberkörper-/Push-/Pull-Training: Beinübungen tauchen in den Gruppen nicht auf, nur über die Suche.
  const axPool = active && active.mode && active.mode !== 'frei' ? modePoolFilter(active.mode) : 'all';
  const axHideLegs = axPool === 'oberkoerper' || axPool === 'push' || axPool === 'pull';
  const axIsLeg = x => x.muscleGroup === 'Beine' || x.category === 'unterkoerper' || x.bodyPart === 'legs';

  // "Übung hinzufügen"-Sheet: Suche + "Neue Übung"/"Vorlagen" oben, Muskelgruppen als
  // Akkordeons in einer gemeinsamen Karte. Auf-/Zuklappen und Suche laufen rein im DOM (kein
  // renderActive()), damit nichts springt; nur beim ersten Öffnen fährt das Sheet hoch.
  const axAnimate = addExerciseOpen && !addExerciseSheetShown;
  addExerciseSheetShown = addExerciseOpen;
  const addExerciseHTML = !addExerciseOpen ? '' : `
    <div class="add-exercise-overlay ax-overlay${axAnimate ? ' ax-in' : ''}" id="addExerciseOverlay">
      <div class="add-exercise-modal ax-sheet">
        <div class="ax-grip"></div>
        <div class="ax-head">
          <div class="ax-title">Übung hinzufügen</div>
          <button class="ax-close" id="btnCloseAddExercise" aria-label="Schließen">✕</button>
        </div>
        <div class="ax-tools">
          <input type="text" id="addExerciseSearch" class="ax-search" placeholder="Übung oder Muskel suchen…">
          <div class="ax-actions">
            <button class="ax-action" id="btnAxNew" type="button">+ Neue Übung</button>
            <button class="ax-action" id="btnAxLibrary" type="button">Aus Vorlagen</button>
          </div>
        </div>
        <div class="add-exercise-modal-body ax-body">
          ${available.length ? `<div class="ax-groups">${orderedAvailableGroups.map(g => {
            const items = availableGroups[g];
            const shownCount = items.filter(x => !(axHideLegs && axIsLeg(x))).length;
            const isOpen = defaultOpenGroups.has(g) !== addExerciseGroupOpen.has(g);
            const itemsHTML = items.map(x => `
              <div class="ax-row add-exercise-row" data-addex="${x.id}"${axHideLegs && axIsLeg(x) ? ' data-offmode="1" style="display:none"' : ''} role="button" tabindex="0">
                ${x.imageData ? `<img class="add-exercise-thumb" src="${x.imageData}" alt="" loading="lazy">` : `<span class="add-exercise-thumb-fallback">${initials(x.name)}</span>`}
                <div class="add-exercise-mid">
                  <div class="add-exercise-name">${exerciseNameHTML(x.name)}</div>
                  <div class="add-exercise-meta">${x.mainMuscle || x.muscleGroup || ''}</div>
                </div>
                <span class="ax-plus">+</span>
              </div>
            `).join('');
            return `
              <div class="ax-group${isOpen ? ' open' : ''}" style="--c:${muscleGroupColor(g)};${shownCount ? '' : 'display:none;'}">
                <button class="ax-group-h" data-addexgroup="${g}" type="button">
                  <i class="ax-dot"></i><span class="ax-group-name">${g}</span>
                  <span class="ax-count">${shownCount}</span><span class="ax-chev"></span>
                </button>
                <div class="ax-group-b"><div class="ax-group-inner">${itemsHTML}</div></div>
              </div>
            `;
          }).join('')}</div>` : '<div class="history-empty">Alle Übungen aus dem Plan sind bereits in dieser Einheit.</div>'}
          <div class="history-empty ax-empty" id="axNoHits" hidden>Keine passende Übung – lege sie oben neu an.</div>
        </div>
      </div>
    </div>
  `;

  const currentSetsMarkup = buildCurrentSetsMarkup(entry, ei, currentPlanEx);

  // "Zuletzt": eine einzige, schlichte Textzeile unter den Sätzen (z. B. "Zuletzt  45×12 · 45×12 · 50×10").
  const referenceHTML = (plan.showReferenceLine && entry && entry.referenceHistory && entry.referenceHistory.length) ? `
    <div class="reference-line"><span>Zuletzt</span>${entry.referenceHistory[0].map(r => entry.type === 'time' ? fmtSec(r.seconds)
      : (r.weight ? `${formatGermanNumber(r.weight)}×${r.reps ?? '–'}` : `${r.reps ?? '–'} Wdh`)).join(' · ')}</div>
  ` : '';

  const needsBodyWeightWarning = !!(currentPlanEx && (currentPlanEx.assisted || currentPlanEx.bodyweightExercise) && !plan.bodyWeight);
  const bodyWeightWarningHTML = needsBodyWeightWarning ? `
    <div class="reference-block" style="border-color:var(--accent-2); margin-bottom:12px; display:flex; align-items:flex-start; gap:8px;">
      <img class="bodyweight-warning-icon" src="${ICON_WARNING}" alt="">
      <span>Kein Körpergewicht hinterlegt — VOL zeigt aktuell nur das eingestellte Gerätegewicht statt des tatsächlich bewegten Gewichts. Trag dein Körpergewicht im Übungen-Tab ein, damit es korrekt berechnet wird.</span>
    </div>
  ` : '';

  const exerciseCardHTML = !entry ? '<div class="history-empty">Keine Übungen in dieser Einheit.</div>' : `
    <div class="exercise-card">
      ${bodyWeightWarningHTML}
      <div class="exercise-title-row">
        <div class="exercise-title">${exerciseNameHTML(entry.name)}</div>
        <button class="icon-x" id="btnRemoveExercise" aria-label="${esc(entry.name)} aus dieser Einheit entfernen">✕</button>
      </div>
      <div class="sets" id="currentSets">
        ${currentSetsMarkup}
      </div>
      <div class="add-set-row ${entry.type === 'time' ? 'set-row-time' : ''}" ${currentPlanEx && currentPlanEx.cardioMachine ? 'style="display:none;"' : ''}>
        <button class="add-set" id="btnAddSet" aria-label="Satz hinzufügen">+</button>
        ${currentPlanEx ? `
        <button class="note-btn" id="btnExerciseNote" aria-label="Notiz zu ${esc(entry.name)}">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
        </button>
        ` : ''}
        <button class="check-all-btn" id="btnCheckAllExercise" aria-label="Ganze Übung abhaken" ${checkAllShown() ? '' : 'hidden'}>✓</button>
      </div>
      ${currentPlanEx && currentPlanEx.note ? `<div class="exercise-note-display">${esc(currentPlanEx.note)}</div>` : ''}
      ${referenceHTML}
    </div>
  `;

  // Performancemodus-Vorschlag wird NICHT mehr als eigenes, separat positioniertes Popup
  // gerendert (das driftete beim Scrollen von der eigentlichen Zeile weg, siehe setsHTML
  // unten) — stattdessen verwandelt sich die betroffene Satz-Zeile selbst per
  // "perf-suggest-active"-Klasse in die Vorschlags-Ansicht. Dadurch ist sie automatisch immer
  // exakt an der richtigen Stelle "verankert", auch beim Scrollen, ohne eigene Positionierung.
  const isCardioSuggestion = !!(perfSuggestion && perfSuggestion.seconds !== undefined);

  // "Training beenden" nur zeigen, wenn ALLE Sätze des gesamten Trainings abgehakt sind (dann bei
  // jeder Übung) oder wenn gerade die letzte Übung ausgewählt ist — sonst ausblenden.
  const allSetsDone = active.entries.length > 0 && active.entries.every(isEntryDone);
  const onLastExercise = active.entries.length > 0 && ei === active.entries.length - 1;
  const showEndButton = allSetsDone || onLastExercise;

  app.innerHTML = `
    <div class="active-header-row">
      <button class="active-back-btn" id="btnActiveBack" type="button" aria-label="Zur Startseite (Training läuft weiter)">
        <img src="${ICON_CHEVRON_RIGHT}" alt="">
      </button>
      ${active.gymId ? `<span class="active-gym-chip">${esc(gymName(active.gymId) || 'Anderes Studio')}</span>` : ''}
      ${plan.trainingToolsEnabled === true ? `
      <button class="active-tools-btn" id="btnActiveTools" type="button" aria-label="Trainingstools">⚙</button>
      ` : `<span></span>`}
    </div>
    <div class="time-box ${restState ? 'resting' : ''}" id="plateEl" style="margin-top:18px;">
      <div class="time-box-time-row" id="plateTimeRow">
        <div class="time-box-time ${active.pausedAt ? 'time-paused' : ''}" id="plateTime">00:00</div>
        <span class="time-box-pause-icon" id="platePauseIcon" style="display:${active.pausedAt ? 'block' : 'none'};" aria-label="Trainingszeit pausiert"></span>
      </div>
      <div class="time-box-rest" id="plateRest">
        <span class="time-box-rest-label">Pause</span>
        <span class="time-box-rest-time" id="plateRestTime">00:00</span>
      </div>
      <svg class="time-box-ring" id="restRing" preserveAspectRatio="none">
        <rect id="restRingRect"></rect>
      </svg>
      ${restLiquidEnabled() ? `
      <canvas class="time-box-liquid" id="restLiquid" aria-hidden="true"></canvas>
      <div class="time-box-rest-lit" id="plateRestLit" aria-hidden="true">
        <div class="time-box-rest visible">
          <span class="time-box-rest-label">Pause</span>
          <span class="time-box-rest-time" id="plateRestTimeLit">00:00</span>
        </div>
      </div>` : ''}
    </div>
    <div class="rest-row">
      <button class="rest-btn" data-rest="30">30s</button>
      <button class="rest-btn" data-rest="60">60s</button>
      <button class="rest-btn" data-rest="90">90s</button>
    </div>
    <div class="thumb-strip">${thumbsHTML}</div>
    ${exerciseCardHTML}
    ${addExerciseHTML}
    ${showEndButton ? `
    <div style="height:82px"></div>
    <div class="bottom-bar">
      <div class="bottom-bar-inner">
        <button class="btn btn-primary" id="btnEnd">Training beenden</button>
      </div>
    </div>
    ` : ''}
  `;

  // Gemerkte Scroll-Position der Bilderleiste wiederherstellen (siehe Kommentar oben in
  // renderActive()) — direkt nach dem Neuaufbau, bevor wireThumbDrag() die Klick-/Drag-Handler
  // erneut bindet, damit kein sichtbares Zurückspringen zwischen Aufbau und Wiederherstellung
  // aufblitzt.
  const newStripEl = app.querySelector('.thumb-strip');
  if (newStripEl && prevStripScrollLeft !== null) newStripEl.scrollLeft = prevStripScrollLeft;

  updateTimerDisplay();
  document.getElementById('btnActiveBack').onclick = () => {
    // Führt zur Startseite, OHNE das Training zu beenden/verwerfen — läuft im Hintergrund
    // einfach weiter (gleiches Verhalten wie die Zurück-Taste, nur als expliziter Button).
    goHome();
  };
  const btnActiveToolsEl = document.getElementById('btnActiveTools');
  if (btnActiveToolsEl) btnActiveToolsEl.onclick = () => openTrainingToolsPrompt(entry, currentPlanEx);
  if (restState){
    // Passiert dem Ring UND dem Pause-Label/der Restzeit-Anzeige (#plateRest) — beide
    // erhalten ihre "visible"-Klasse normalerweise nur einmalig in startRest() und stehen
    // NICHT im Render-Template selbst (siehe dortiger Kommentar). Wird renderActive() erneut
    // aufgerufen, während bereits eine Pause läuft (z. B. weil ein Satz ab-/wieder angehakt
    // oder ein Popup geschlossen wurde), baut das die komplette Box frisch aus dem Template
    // auf — scheduleRestRingSetup() übernimmt hier sowohl die sofortige Wiederherstellung als
    // auch die spätere Nachkorrektur, falls die neue Box gerade noch in einer Größen-
    // Transition steckt (siehe dortiger Kommentar).
    requestAnimationFrame(scheduleRestRingSetup);
  }
  highlightRestButtons();

  wireThumbDrag();
  const thumbAddBtn = document.getElementById('thumbAdd');
  if (thumbAddBtn) thumbAddBtn.onclick = () => {
    addExerciseOpen = !addExerciseOpen;
    renderActive();
  };
  const addExerciseOverlay = document.getElementById('addExerciseOverlay');
  if (addExerciseOverlay){
    // Schließen mit kurzer Ausfahr-Animation, erst danach neu rendern.
    const closeSheet = () => {
      addExerciseOverlay.classList.add('ax-out');
      setTimeout(() => { addExerciseOpen = false; renderActive(); }, 180);
    };
    addExerciseOverlay.onclick = (ev) => { if (ev.target === addExerciseOverlay) closeSheet(); };
    const closeBtn = document.getElementById('btnCloseAddExercise');
    if (closeBtn) closeBtn.onclick = closeSheet;
    // Neue Übung / Vorlagen: dieselben Dialoge wie in der Übungs-Übersicht; was dort angelegt
    // bzw. gewählt wird, landet direkt auch in diesem Training.
    const addIdsToSession = (ids) => {
      const list = (ids || []).map(id => plan.exercises.find(x => x.id === id)).filter(Boolean);
      list.forEach(ex => {
        if (active.entries.some(e => e.exerciseId === ex.id)) return;
        const ne = buildEntry(ex);
        if (active.warmupEnabled) applyWarmupToEntry(ne, ex);
        active.entries.push(ne);
      });
      if (list.length) active.currentIndex = active.entries.length - 1;
      addExerciseOpen = false;
      persistActiveSession();
      renderActive();
    };
    const btnAxNew = document.getElementById('btnAxNew');
    if (btnAxNew) btnAxNew.onclick = () => openNewExerciseModal(ids => addIdsToSession(ids));
    const btnAxLib = document.getElementById('btnAxLibrary');
    if (btnAxLib) btnAxLib.onclick = () => openExerciseLibraryPicker((count, ids) => addIdsToSession(ids));

    addExerciseOverlay.querySelectorAll('[data-addexgroup]').forEach(btn => {
      btn.onclick = () => {
        const g = btn.dataset.addexgroup;
        if (addExerciseGroupOpen.has(g)) addExerciseGroupOpen.delete(g); else addExerciseGroupOpen.add(g);
        btn.parentElement.classList.toggle('open');
      };
    });
    // Live-Filterung rein per DOM; während der Suche werden Treffergruppen aufgeklappt, beim
    // Leeren gilt wieder der vorherige Auf-/Zugeklappt-Zustand.
    const addExerciseSearchInput = document.getElementById('addExerciseSearch');
    if (addExerciseSearchInput){
      const groups = [...addExerciseOverlay.querySelectorAll('.ax-group')];
      groups.forEach(gEl => { gEl.dataset.wasOpen = gEl.classList.contains('open') ? '1' : ''; });
      addExerciseSearchInput.oninput = () => {
        const q = addExerciseSearchInput.value.trim().toLowerCase();
        let total = 0;
        groups.forEach(gEl => {
          let n = 0;
          gEl.querySelectorAll('.ax-row').forEach(row => {
            const ex = plan.exercises.find(e => e.id === row.dataset.addex) || {};
            const hay = `${ex.name || ''}${exerciseAliases(ex.name)} ${ex.mainMuscle || ''} ${ex.muscleGroup || ''} ${ex.muscles || ''}`.toLowerCase();
            const match = q ? q.split(/\s+/).every(w => hay.includes(w)) : row.dataset.offmode !== '1';
            row.style.display = match ? '' : 'none';
            if (match) n++;
          });
          total += n;
          gEl.style.display = n ? '' : 'none';
          gEl.classList.toggle('open', q ? n > 0 : gEl.dataset.wasOpen === '1');
          const cnt = gEl.querySelector('.ax-count');
          if (cnt) cnt.textContent = n;
        });
        const none = document.getElementById('axNoHits');
        if (none) none.hidden = !(q && total === 0);
      };
    }
  }

  if (entry){
    wireCurrentSetsInputs(entry, ei, currentPlanEx);
    wireCurrentSetsButtons(entry, ei, currentPlanEx);

    document.getElementById('btnAddSet').onclick = () => {
      // autoFilled:true, da die Werte hier nur von "last" übernommen wurden, nicht vom
      // Nutzer selbst eingetippt — ein neuer Satz soll genauso überschreibbar bleiben wie
      // ein leerer, damit applySetValueAndPropagate() ihn beim Abhaken eines VORHERIGEN
      // Satzes weiterhin korrekt mit dessen (ggf. gerade bearbeiteten) Werten befüllt.
      if (entry.type === 'time'){
        const last = entry.sets[entry.sets.length - 1];
        const newSet = { seconds: (last && last.seconds) || null, done: false, autoFilled: true };
        cardioFieldsFor(currentPlanEx).forEach(f => { newSet[f.key] = (last && last[f.key]) ?? null; });
        entry.sets.push(newSet);
      } else {
        const last = entry.sets[entry.sets.length - 1];
        entry.sets.push({
          reps: (last && last.reps) || null,
          weight: (last && last.weight) || entry.target.weight || null,
          done: false,
          autoFilled: true
        });
      }
      renderActive();
    };

    document.getElementById('btnCheckAllExercise').onclick = () => {
      entry.sets.forEach(s => s.done = true);
      afterSetChecked(entry, ei);
      renderActive();
    };

    const btnExerciseNoteEl = document.getElementById('btnExerciseNote');
    if (btnExerciseNoteEl) btnExerciseNoteEl.onclick = () => {
      openExerciseNotePrompt(currentPlanEx, entry.name);
    };

    document.getElementById('btnRemoveExercise').onclick = () => {
      const removedIndex = ei;
      const removedEntry = active.entries[ei];
      active.entries.splice(ei, 1);
      if (active.currentIndex >= active.entries.length) active.currentIndex = Math.max(0, active.entries.length - 1);
      perfSuggestion = null;
      renderActive();
      showUndoToast(`"${esc(removedEntry.name)}" entfernt.`, () => {
        active.entries.splice(removedIndex, 0, removedEntry);
        active.currentIndex = removedIndex;
        renderActive();
      });
    };

    // Performancemodus-Vorschlag: die betroffene Zeile zeigt sich seit setsHTML oben bereits
    // selbst als Vorschlags-Ansicht (Klasse "perf-suggest-active") — hier nur noch Annehmen/
    // Ablehnen verkabeln, keine eigene Positionierung mehr nötig (siehe setsHTML-Kommentar).
    // Der Vorschlag erscheint automatisch (siehe maybeShowPerfSuggestion()), bevor der Satz
    // überhaupt abgehakt wurde: Annehmen/Ablehnen markiert den Satz daher nicht als erledigt
    // und springt auch nicht zur nächsten Übung.
    if (perfSuggestion && perfSuggestion.entryIndex === ei){
      const dismiss = () => {
        entry._perfSuggestionDismissed = true; // in dieser Trainingseinheit nicht nochmal automatisch zeigen
        promoteNextPerfSuggestionSlot(); // ungenutzter Kontingent-Platz rückt an die nächste Übung nach
        perfSuggestion = null;
        renderActive();
      };
      const rejectBtn = document.getElementById('perfSuggestReject');
      if (rejectBtn) rejectBtn.onclick = dismiss;
      const confirmBtn = document.getElementById('perfSuggestConfirm');
      if (confirmBtn) confirmBtn.onclick = () => {
        if (isCardioSuggestion){
          const sEl = document.getElementById('perfSuggestSeconds');
          const newSeconds = sEl && sEl.value !== '' ? Number(sEl.value) : perfSuggestion.seconds;
          applyPerfTimeSuggestionAndPropagate(entry, perfSuggestion.setIndex, newSeconds);
        } else {
          const wEl = document.getElementById('perfSuggestWeight');
          const rEl = document.getElementById('perfSuggestReps');
          const newWeight = wEl && wEl.value !== '' ? Number(wEl.value) : perfSuggestion.weight;
          const newReps = rEl && rEl.value !== '' ? Number(rEl.value) : perfSuggestion.reps;
          applyPerfSuggestionAndPropagate(entry, perfSuggestion.setIndex, { weight: newWeight, reps: newReps });
        }
        entry._perfSuggestionDismissed = true;
        perfSuggestion = null;
        renderActive();
      };
    }
  }

  app.querySelectorAll('[data-addex]').forEach(row => {
    row.onclick = () => {
      const ex = plan.exercises.find(x => x.id === row.dataset.addex);
      if (ex){
        const newEntry = buildEntry(ex);
        // Ist Warm-up für die Einheit aktiv (active.warmupEnabled, siehe
        // openTrainingToolsPrompt()), bekommt auch eine nachträglich hinzugefügte Übung
        // direkt ihren Warm-up-Satz mit, statt dass man den Schalter erneut betätigen müsste.
        if (active.warmupEnabled) applyWarmupToEntry(newEntry, ex);
        active.entries.push(newEntry);
        active.currentIndex = active.entries.length - 1;
        addExerciseOpen = false;
        renderActive();
      }
    };
  });

  const btnEndEl = document.getElementById('btnEnd');
  if (btnEndEl) btnEndEl.onclick = () => {
    openEndSessionConfirmPrompt(() => {
      const problems = findIncompleteDoneSets();
      if (problems.length){
        openIncompleteSetsPrompt(problems, () => endSession());
        return;
      }
      endSession();
    });
  };
  // Normaler Tap startet die feste Pausenzeit wie gehabt; Long-Press auf einen der drei
  // Buttons öffnet stattdessen ein Popup für eine frei eingegebene Pausendauer (siehe
  // openCustomRestPrompt()) — gleiches Long-Press-Muster wie z. B. bei den Akzentfarben-
  // Favoriten (wireAccentSwatchInteractions()): ein als Long-Press gewerteter Druck
  // unterdrückt den nachfolgenden Klick.
  (function wireRestButtonLongPress(){
    const LONG_PRESS_MS = 450;
    const MOVE_CANCEL_PX = 12;
    app.querySelectorAll('.rest-btn').forEach(btn => {
      let pressTimer = null;
      let startX = 0, startY = 0, longPressFired = false;
      const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };

      btn.onclick = () => {
        if (longPressFired){ longPressFired = false; return; }
        startRest(Number(btn.dataset.rest));
      };

      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
      btn.addEventListener('touchstart', (ev) => {
        longPressFired = false;
        const t = ev.touches[0];
        startX = t.clientX; startY = t.clientY;
        pressTimer = setTimeout(() => {
          longPressFired = true;
          if (navigator.vibrate) navigator.vibrate(15);
          openCustomRestPrompt();
        }, LONG_PRESS_MS);
      }, { passive: true });
      btn.addEventListener('touchmove', (ev) => {
        const t = ev.touches[0];
        if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancel();
      }, { passive: true });
      btn.addEventListener('touchend', cancel);
      btn.addEventListener('touchcancel', cancel);
    });
  })();
  document.getElementById('plateEl').onclick = () => {
    if (restLiquidEnding()){
      stopRestLiquid(); // Schlusswelle überspringen
    } else if (restState){
      clearInterval(restInterval);
      restInterval = null;
      endRest(false);
    } else {
      toggleSessionPause();
    }
  };
}

