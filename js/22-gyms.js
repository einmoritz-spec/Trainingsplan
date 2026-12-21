/* ---------------------------------------------------
   Studios ("Anderes Gym" mit Namen)
   ---------------------------------------------------
   plan.gyms = [{ id, name }] — alle bisher benannten anderen Studios. Das Standard-Studio hat
   KEINEN Eintrag (gymId null) und nutzt wie bisher lastPerformance.

   Eine Einheit in einem anderen Studio trägt session.gymId und ist zugleich als "Anderes Gym"
   aus den Statistiken ausgeschlossen (excludeFromStats + exclusionReason 'gym', siehe
   sessionsForStats(), 04-utils.js). Für jedes Studio wird aus genau diesen Einheiten eine
   eigene "letztes Mal"-Historie gebildet (gymPerformanceFor()) — Vorbelegung, "Letztes Training"
   und Performancemodus-Vorschläge laufen im Training dann über diese statt über die des
   Standard-Studios. Umgekehrt fließen die Gewichte eines anderen Studios nie in lastPerformance.

   Gewählt wird das Studio pro Training im Trainingstools-Popup (active.gymId) oder nachträglich
   per Long-Press im Kalender (openSessionExclusionPrompt(), 05-calendar.js). Jedes neue Training
   startet wieder im Standard-Studio.
--------------------------------------------------- */
function gymsList(){
  return (plan && Array.isArray(plan.gyms)) ? plan.gyms : [];
}
function gymById(id){
  return id ? gymsList().find(g => g.id === id) || null : null;
}
function gymName(id){
  const g = gymById(id);
  return g ? g.name : null;
}
// Legt ein Studio an (oder liefert ein gleichnamiges vorhandenes zurück — nie doppelt).
async function addGym(name){
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) return null;
  const found = gymsList().find(g => g.name.toLowerCase() === clean.toLowerCase());
  if (found) return found;
  if (!Array.isArray(plan.gyms)) plan.gyms = [];
  const gym = { id: uid(), name: clean };
  plan.gyms.push(gym);
  await saveJSON('plan', plan);
  return gym;
}

// Historie je Studio: { [gymId]: { [exerciseId]: [sets[], ...] } }, neueste Einheit zuerst,
// gleiche Struktur wie lastPerformance. Rein abgeleitet (nicht gespeichert); wird bei jeder
// Änderung an sessions über invalidateGymPerformance() verworfen und bei Bedarf neu gebildet.
let gymPerformanceCache = null;
function invalidateGymPerformance(){ gymPerformanceCache = null; }
function gymPerformanceFor(gymId){
  if (!gymId) return null;
  if (!gymPerformanceCache || gymPerformanceCache._count !== sessions.length){
    const map = { _count: sessions.length };
    for (let i = sessions.length - 1; i >= 0; i--){
      const s = sessions[i];
      if (!s || !s.gymId || s.deloadUsed || !s.entries) continue;
      const g = map[s.gymId] || (map[s.gymId] = {});
      s.entries.forEach(e => {
        if (!e.exerciseId || !e.sets || !e.sets.length) return;
        const list = g[e.exerciseId] || (g[e.exerciseId] = []);
        if (list.length < PERF_HISTORY_DEPTH) list.push(e.sets.map(st => ({ ...st })));
      });
    }
    gymPerformanceCache = map;
  }
  return gymPerformanceCache[gymId] || {};
}
// Zentrale Leseschnittstelle für "letztes Mal" einer Übung: im laufenden Training eines anderen
// Studios dessen Historie, sonst (Standard-Studio, Nachtragen usw.) lastPerformance.
function perfHistoryRaw(exerciseId, gymId){
  const id = gymId === undefined ? (active && active.gymId) : gymId;
  if (id) return gymPerformanceFor(id)[exerciseId];
  return lastPerformance[exerciseId];
}

// Studio der laufenden Einheit wechseln: Übungen, in denen noch kein Satz abgehakt ist, werden
// mit den Werten des neuen Studios neu vorbelegt (inkl. Warm-up/Deload, falls aktiv).
function setActiveGym(gymId){
  if (!active) return;
  active.gymId = gymId || null;
  active.entries.forEach((e, i) => {
    if (e.sets.some(s => s.done)) return;
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    if (!planEx) return;
    const fresh = buildEntry(planEx);
    e.sets = fresh.sets;
    e.referenceHistory = fresh.referenceHistory;
    if (active.warmupEnabled && e.type !== 'time') applyWarmupToEntry(e, planEx);
    if (active.deloadActive && e.type !== 'time') applyDeloadToEntry(e);
  });
  perfSuggestion = null;
  persistActiveSession();
}

// Kleines Eingabe-Popup für einen neuen Studionamen (gleiches Muster wie
// openDefaultRestCustomPrompt()). Ruft onSaved(gym) mit dem angelegten Studio auf.
function openNewGymPrompt(onSaved){
  const existing = document.getElementById('newGymOverlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.className = 'add-exercise-overlay centered-overlay';
  overlay.id = 'newGymOverlay';
  overlay.innerHTML = `
    <div class="add-exercise-modal" style="max-height:none;">
      <div class="add-exercise-modal-header">
        <div class="add-exercise-modal-title">Neues Studio</div>
        <button class="add-exercise-modal-close" id="newGymClose" aria-label="Abbrechen">✕</button>
      </div>
      <div class="new-exercise-modal-body">
        <input type="text" id="newGymName" class="gym-name-input" placeholder="Name" maxlength="40" enterkeyhint="done" autocomplete="off">
      </div>
      <div class="add-exercise-modal-header" style="border-top:1px solid var(--border); border-bottom:none; justify-content:center;">
        <button class="perf-suggest-btn perf-suggest-btn-confirm" id="newGymSubmit" type="button" aria-label="Speichern" style="width:56px; height:44px; font-size:20px;">✓</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // Liegt ggf. über einem anderen Popup (Trainingstools / Kalender-Markierung): wie bei
  // openSessionExclusionPrompt() nur den obersten Zurück-Handler vorübergehend ersetzen.
  const parentCloseFn = overlayCloseStack.length ? overlayCloseStack[overlayCloseStack.length - 1] : null;
  function restoreParent(){
    if (parentCloseFn){
      if (overlayCloseStack.length) overlayCloseStack[overlayCloseStack.length - 1] = parentCloseFn;
      else overlayCloseStack.push(parentCloseFn);
    }
  }
  function remove(){ const el = document.getElementById('newGymOverlay'); if (el) el.remove(); }
  function close(){ remove(); restoreParent(); }
  if (overlayCloseStack.length) overlayCloseStack[overlayCloseStack.length - 1] = close;
  else overlayCloseStack.push(close);

  const input = document.getElementById('newGymName');
  input.focus();
  let submitted = false;
  const submit = async () => {
    if (submitted || !input.value.trim()) return;
    submitted = true;
    const gym = await addGym(input.value);
    close();
    if (gym) onSaved(gym);
  };
  input.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); submit(); } };
  document.getElementById('newGymSubmit').onclick = submit;
  document.getElementById('newGymClose').onclick = close;
  overlay.onclick = (ev) => { if (ev.target === overlay) close(); };
}

// Auswahlreihe "Standard | Studio A | Studio B | +" — gemeinsam genutzt vom Trainingstools-Popup
// und der Kalender-Markierung. selectedId: null = Standard. includeStandard=false blendet das
// Standardfeld aus (Kalender: dort heißt "kein anderes Studio" schlicht "Wieder normal werten").
function gymChoiceRowHTML(selectedId, includeStandard){
  const btn = (id, label) => `<button class="tools-rest-btn tools-gym-btn ${selectedId === id ? 'is-active' : ''}" type="button" data-gym-choice="${id || ''}">${esc(label)}</button>`;
  return `
    <div class="tools-rest-row tools-gym-row">
      ${includeStandard ? btn(null, 'Standard') : ''}
      ${gymsList().map(g => btn(g.id, g.name)).join('')}
      <button class="tools-rest-btn tools-gym-btn tools-gym-add" type="button" data-gym-add aria-label="Neues Studio"><span class="tools-rest-btn-plus">+</span></button>
    </div>
  `;
}
