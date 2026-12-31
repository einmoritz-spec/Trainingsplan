/* ---------------------------------------------------
   15b-food-day.js
   ---------------------------------------------------
   Essenstracker: Tagesansicht (renderFoodTracker), Monats-Kalender
   (Essenstracker-eigene Seite, teilt sich die Trainingskalender-Bausteine
   aus 05-calendar.js) und das Einstellungs-Sheet (Tagesziele, Export/
   Import-Buttons — die eigentliche Export-/Import-LOGIK liegt in
   15a-food-core.js, hier nur die UI).

   Teil des Splits von 15-food-tracker.js — siehe Kopfkommentar in
   15a-food-core.js für die Gesamtübersicht und Beweggründe.

   Setzt voraus, dass 15a-food-core.js bereits geladen ist (State, ftSaveDays,
   ftGetDay, Overlay-/Toast-Helfer, Icons, ftEscapeHTML, ftGoalBarHTML, ...).
--------------------------------------------------- */

/* ============ Rendering: Hauptseite ============ */
let ftSoftShownDate = null;
// Inhalt eines Tages (alles unter der Datumszeile) als HTML. Beim Wischen liegt der Nachbartag
// schon neben dem aktuellen (siehe Tageswechsel unten), deshalb für jedes Datum aufrufbar: Die
// Bausteine lesen ftCurrentDate, das hier nur für die Dauer des Aufbaus umgestellt wird.
function ftDayPanelHTML(iso){
  const shown = ftCurrentDate, known = !!ftDays[iso];
  ftCurrentDate = iso;
  try { return ftDayContentHTML(); }
  finally {
    ftCurrentDate = shown;
    if (!known && iso !== shown) delete ftDays[iso]; // bloßes Anschauen legt keinen leeren Tag an
  }
}
function ftDayContentHTML(){
  const day = ftGetDay(ftCurrentDate);
  const totals = ftComputeTotals(ftCurrentDate);
  const isEmptyDay = FT_MEAL_KEYS.every(k => day[k].length === 0);
  // "Wie gestern"-Vorschlag nur, wenn der aktuell angezeigte Tag noch KOMPLETT leer ist UND
  // der Tag davor tatsächlich etwas enthält — verhindert versehentliche Doppel-Einträge, die
  // ein Klick auf einen Tag mit bereits vorhandenen Einträgen sonst erzeugen würde. Bezieht
  // sich bewusst auf den Tag VOR dem gerade angezeigten (nicht zwingend "gestern" im
  // Kalendersinn), damit es auch beim Nachtragen älterer Tage über den Kalender funktioniert.
  const prevIso = ftAddDays(ftCurrentDate, -1);
  const prevDayHasEntries = !!ftDays[prevIso] && FT_MEAL_KEYS.some(k => (ftDays[prevIso][k]||[]).length);
  const copyPrevBtnHTML = (isEmptyDay && prevDayHasEntries) ? `
    <button class="ft-copy-prev-btn" id="ftCopyPrevBtn" type="button">${ftIconRepeat()} Wie ${prevIso === ftAddDays(ftTodayISO(),-1) ? 'gestern' : 'am Vortag'} übernehmen</button>
  ` : '';
  // Ballaststoffe/Zucker/Salz bewusst NICHT in der oberen .summary-card (die bleibt schlank,
  // nur kcal + die drei Hauptmakros) — stattdessen als kleine, unauffällige Zeile ganz unten
  // nach den Mahlzeiten, und auch nur, wenn an diesem Tag überhaupt ein Lebensmittel mit
  // hinterlegten Werten dabei war (sonst stünde dort bedeutungslos "0g").
  const hasExtra = totals.fiber > 0 || totals.sugar > 0 || totals.salt > 0;
  const extraNutrientsHTML = hasExtra ? `
    <div class="ft-extra-nutrients">
      <div class="ft-extra-nutrients-label">Weitere Nährwerte heute</div>
      <div class="ft-extra-nutrients-row">
        ${totals.fiber > 0 ? `<span>Ballaststoffe <b>${formatGermanNumber(totals.fiber)} g</b></span>` : ''}
        ${totals.sugar > 0 ? `<span>Zucker <b>${formatGermanNumber(totals.sugar)} g</b></span>` : ''}
        ${totals.salt > 0 ? `<span>Salz <b>${formatGermanNumber(totals.salt)} g</b></span>` : ''}
      </div>
    </div>
  ` : '';
  if (typeof isSoftStyle === 'function' && isSoftStyle()) return `
      ${softFoodSummaryHTML(totals)}
      ${copyPrevBtnHTML}
      <div class="soft-card soft-meals">${FT_MEAL_KEYS.map(ftMealHTML).join('')}</div>
      ${softFoodMicroHTML()}
      ${typeof ftSuppDayHTML === 'function' ? ftSuppDayHTML(ftCurrentDate) : ''}
      ${extraNutrientsHTML}
  `;
  return `
      <div class="summary-card">
        <button class="kcal-summary-btn" id="ftStatsBtn" type="button" aria-label="Statistiken">
          <div class="kcal-value">${totals.kcal}${ftGoals.kcal ? `<span class="ft-goal-of"> / ${ftGoals.kcal}</span>` : ''}</div>
          <div class="kcal-label">kcal heute</div>
          ${ftGoalBarHTML(totals.kcal, ftGoals.kcal, 'var(--accent)')}
        </button>
        <div class="macro-row">
          <div class="macro"><div><span class="macro-dot" style="background:var(--protein)"></span><span class="macro-val">${totals.p} g${ftGoals.p ? `<span class="ft-goal-of"> / ${ftGoals.p}</span>` : ''}</span></div><div class="macro-label">Protein</div>${ftGoalBarHTML(totals.p, ftGoals.p, 'var(--protein)', true)}</div>
          <div class="macro"><div><span class="macro-dot" style="background:var(--carbs)"></span><span class="macro-val">${totals.c} g${ftGoals.c ? `<span class="ft-goal-of"> / ${ftGoals.c}</span>` : ''}</span></div><div class="macro-label">Kohlenhydrate</div>${ftGoalBarHTML(totals.c, ftGoals.c, 'var(--carbs)', true)}</div>
          <div class="macro"><div><span class="macro-dot" style="background:var(--fat)"></span><span class="macro-val">${totals.f} g${ftGoals.f ? `<span class="ft-goal-of"> / ${ftGoals.f}</span>` : ''}</span></div><div class="macro-label">Fett</div>${ftGoalBarHTML(totals.f, ftGoals.f, 'var(--fat)', true)}</div>
        </div>
      </div>
      ${copyPrevBtnHTML}
      ${FT_MEAL_KEYS.map(ftMealHTML).join('')}
      ${ftFoodListButtonHTML()}
      ${typeof ftSuppDayHTML === 'function' ? ftSuppDayHTML(ftCurrentDate) : ''}
      ${extraNutrientsHTML}
  `;
}
function renderFoodTracker(){
  ftApplyTheme();
  ftPagerReset();
  if (!ftCurrentDate) ftCurrentDate = ftTodayISO();
  const soft = typeof isSoftStyle === 'function' && isSoftStyle();
  // Säulen/Kreis nur animieren, wenn der Tag neu auf dem Schirm erscheint (Öffnen, Tageswechsel),
  // nicht bei jedem Neuaufbau desselben Tags (Mahlzeit auf-/zuklappen, Eintrag ändern …)
  const softAnim = soft && !(app.querySelector('.soft-food-head') && ftSoftShownDate === ftCurrentDate);
  ftSoftShownDate = ftCurrentDate;
  app.innerHTML = `
    ${soft ? softFoodHeaderHTML() : `
    <div class="back-row" style="margin-top:0;">
      <button class="back-btn-icon" id="ftBackBtn" aria-label="Zurück"><img src="${ICON_BACK_ARROW}" alt=""></button>
      <button class="gear settings-btn" id="settingsBtn" aria-label="Einstellungen">⚙</button>
    </div>
    <div class="date-row">
      <button class="date-arrow" id="dArrowBack">${ftIconChevron('left')}</button>
      <button class="date-label" id="dLabel">${ftDateLabel(ftCurrentDate)}</button>
      <button class="date-arrow" id="dArrowFwd">${ftIconChevron('right')}</button>
    </div>`}
    <div class="ft-day-stage"><div class="ft-day-content${softAnim ? ' soft-anim' : ''}">${ftDayContentHTML()}</div></div>
    ${soft ? softFoodCtaHTML() : ''}
  `;
  document.getElementById('ftBackBtn').onclick = () => history.back();
  document.getElementById('dArrowBack').onclick = () => ftPagerGo(-1);
  document.getElementById('dArrowFwd').onclick = () => ftPagerGo(1);
  document.getElementById('dLabel').onclick = () => goFoodCalendar();
  document.getElementById('settingsBtn').onclick = ftOpenSettingsSheet;
  ftWireDayContent();
  ftWireDateSwipe();
}
// Knöpfe und Zeilen des angezeigten Tages verdrahten, nach jedem Aufbau und nach jedem Tageswechsel.
function ftWireDayContent(){
  document.getElementById('ftStatsBtn').onclick = () => goFoodStats();
  const copyPrevBtn = document.getElementById('ftCopyPrevBtn');
  if (copyPrevBtn) copyPrevBtn.onclick = ftOpenCopyPrevDayPrompt;
  const foodListBtn = document.getElementById('ftFoodListBtn'); // nur „Klassisch“, sonst im Eintragen-Menü
  if (foodListBtn) foodListBtn.onclick = () => ftOpenFoodListSheet();
  const foodPhotoBtn = document.getElementById('ftFoodPhotoBtn');
  if (foodPhotoBtn) foodPhotoBtn.onclick = () => ftOpenPhotoSheet(ftSuggestedMeal(ftCurrentDate));
  FT_MEAL_KEYS.forEach(meal=>{
    document.getElementById('addBtn_'+meal).onclick = (ev)=>{ ev.stopPropagation(); goFtAddFood(meal); };
    const splitBtn = document.getElementById('splitBtn_'+meal);
    if (splitBtn) splitBtn.onclick = (ev)=>{ ev.stopPropagation(); ftOpenSplitMealPrompt(meal); };
    const headEl = document.getElementById('mealHead_'+meal);
    if (headEl) ftWireMealHeadPressHandlers(headEl, meal);
    ftGetDay(ftCurrentDate)[meal].forEach(e=>{
      const delBtn = document.getElementById('del_'+e.id);
      if(delBtn) delBtn.onclick = (ev)=>{ ev.stopPropagation(); ftRemoveEntry(meal, e.id); };
    });
    document.querySelectorAll(`.food-row[data-meal="${meal}"]`).forEach(row=>{
      ftWireFoodRowPressHandlers(row, meal);
    });
    const saveBtn = document.getElementById('saveMeal_'+meal);
    if(saveBtn) saveBtn.onclick = ()=>ftOpenSaveMealPrompt(meal);
  });
  if (typeof ftWireSuppDay === 'function') ftWireSuppDay(ftCurrentDate, () => renderFoodTracker());
  document.querySelectorAll('[data-split-undo]').forEach(btn=>{
    btn.onclick = (ev)=>{ ev.stopPropagation(); ftUndoSplitMeal(btn.dataset.splitUndo); };
  });
  if (typeof isSoftStyle === 'function' && isSoftStyle()) softWireFoodExtras();
}

/* ============ Tageswechsel: Wischen und Pfeile ============
   Die Tage liegen wie Blätter nebeneinander. Beim Wischen folgt der aktuelle Tag dem Finger und
   der Nachbartag kommt direkt daneben mit herein, das Datum wandert im selben Takt. Beim
   Loslassen entscheiden Weg ODER Tempo; eine Feder übernimmt die Geschwindigkeit des Fingers.
   Die Pfeile lösen dieselbe Bewegung aus.

   x ist die Verschiebung des AKTUELLEN Tages in px, die Ruhelage ist immer 0. Ein Wechsel tauscht
   nur die Rollen (Nachbar wird aktuell, x springt um eine Breite, auf dem Schirm bewegt sich
   dabei nichts), danach läuft x zurück auf 0. Dadurch kann man jederzeit neu zugreifen, auch
   mitten in der Bewegung, und schnell durch mehrere Tage wischen. */
const FT_PAGE_GAP = 24;       // Abstand zwischen zwei Tagen
const FT_PAGE_SPRING = 0.015; // Federhärte (1/ms), kritisch gedämpft: läuft aus, ohne zu wippen
let ftPager = null;
function ftSwipeReduced(){ return !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }

function ftPagerOpen(){
  if (ftPager && ftPager.cur.isConnected) return ftPager;
  ftPagerReset();
  const stage = app.querySelector('.ft-day-stage');
  const cur = stage && stage.querySelector('.ft-day-content');
  if (!cur) return null;
  ftPager = { stage, cur, w: cur.offsetWidth + FT_PAGE_GAP, x: 0, sides: {}, raf: 0, headY: 0, lbl: null, lblSide: 0, lblW: {} };
  stage.classList.add('ft-paging');
  return ftPager;
}
// Aufräumen: nur der aktuelle Tag bleibt, ohne jede Verschiebung.
function ftPagerReset(){
  const p = ftPager; ftPager = null;
  if (!p) return;
  cancelAnimationFrame(p.raf);
  Object.values(p.sides).forEach(s => s.el.remove());
  p.stage.classList.remove('ft-paging');
  p.cur.style.cssText = '';
  ftPagerHead(p, 0);
  const lbl = document.getElementById('dLabel');
  if (lbl && p.lbl){ lbl.classList.remove('ft-lbl-paging'); lbl.style.width = ''; lbl.textContent = ftDateLabel(ftCurrentDate); }
}
// Nur der aktuelle Tag trägt echte ids, sonst fände getElementById() womöglich den Nachbartag.
function ftPagerIds(el, active){
  const from = active ? 'data-page-id' : 'id', to = active ? 'id' : 'data-page-id';
  el.querySelectorAll(`[${from}]`).forEach(n => {
    if (n.closest('defs')) return; // Farbverläufe sind in allen Tagen gleich
    n.setAttribute(to, n.getAttribute(from)); n.removeAttribute(from);
  });
  el.inert = !active;
  el.classList.toggle('ft-day-side', !active);
}
// Nachbartag in Richtung dir (-1 Vortag, 1 Folgetag), beim ersten Bedarf aufgebaut.
function ftPagerSide(p, dir){
  if (p.sides[dir]) return p.sides[dir];
  const el = document.createElement('div');
  el.className = 'ft-day-content' + (typeof isSoftStyle === 'function' && isSoftStyle() ? ' soft-anim' : '');
  el.innerHTML = ftDayPanelHTML(ftAddDays(ftCurrentDate, dir));
  ftPagerIds(el, false);
  p.stage.appendChild(el);
  // Ist der Nachbartag kürzer und man steht weit unten, kann die Seite dort nicht so weit
  // gescrollt bleiben. Um dieses Stück (drop) sitzt er tiefer, dann springt beim Wechsel nichts.
  const maxY = document.documentElement.scrollHeight - window.innerHeight + Math.min(0, el.offsetHeight - p.cur.offsetHeight);
  const drop = Math.max(0, Math.round(window.scrollY - Math.max(0, maxY)));
  el.style.top = drop + 'px';
  return p.sides[dir] = { el, drop };
}
function ftPagerHead(p, y){
  for (let n = p.stage.previousElementSibling; n; n = n.previousElementSibling) n.style.transform = y ? `translate3d(0,${y}px,0)` : '';
}
// Alles auf die Verschiebung x stellen.
function ftPagerDraw(p, x){
  p.x = x;
  const dir = x < 0 ? 1 : x > 0 ? -1 : 0, t = Math.min(1, Math.abs(x) / p.w);
  const calm = ftSwipeReduced();
  const place = (el, px, away) => {
    // Was zur Seite geht, tritt leicht zurück; Drehpunkt ist die Mitte des sichtbaren Ausschnitts.
    const midY = window.innerHeight / 2 - p.stage.getBoundingClientRect().top - (parseFloat(el.style.top) || 0);
    el.style.transformOrigin = `50% ${Math.round(midY)}px`;
    el.style.transform = `translate3d(${px.toFixed(2)}px,0,0)` + (calm ? '' : ` scale(${(1 - 0.05 * away).toFixed(4)})`);
    el.style.opacity = (1 - 0.45 * away).toFixed(3);
  };
  if (dir) ftPagerSide(p, dir);
  place(p.cur, x, t);
  for (const k of [-1, 1]){
    const s = p.sides[k]; if (!s) continue;
    s.el.style.visibility = k === dir ? '' : 'hidden';
    if (k === dir) place(s.el, x + k * p.w, 1 - t);
  }
  if (p.headY) ftPagerHead(p, p.headY * t);
  ftPagerLabel(p, dir, t);
}
function ftPagerLabel(p, dir, t){
  const lbl = document.getElementById('dLabel');
  if (!lbl || !dir) return;
  if (!p.lbl || p.lblSide !== dir){
    const now = ftDateLabel(ftCurrentDate), side = ftDateLabel(ftAddDays(ftCurrentDate, dir));
    lbl.classList.remove('ft-lbl-paging'); lbl.style.width = '';
    // Breite beider Beschriftungen, damit das Datumsfeld fließend mitwächst
    lbl.textContent = side; const wSide = lbl.offsetWidth;
    lbl.textContent = now; const wNow = lbl.offsetWidth;
    lbl.textContent = '';
    p.lbl = [now, side].map(txt => { const el = document.createElement('span'); el.textContent = txt; lbl.appendChild(el); return el; });
    p.lblSide = dir; p.lblW = { now: wNow, side: wSide };
    lbl.classList.add('ft-lbl-paging');
  }
  const [a, b] = p.lbl, run = 46;
  lbl.style.width = (p.lblW.now + (p.lblW.side - p.lblW.now) * t).toFixed(1) + 'px';
  a.style.transform = `translate3d(${(-dir * run * t).toFixed(2)}px,0,0)`;
  b.style.transform = `translate3d(${(dir * run * (1 - t)).toFixed(2)}px,0,0)`;
  a.style.opacity = Math.max(0, 1 - t * 1.6).toFixed(3);
  b.style.opacity = Math.max(0, 1 - (1 - t) * 1.6).toFixed(3);
}
// Nachbartag wird zum aktuellen Tag. Er ist sofort bedienbar, die Bewegung läuft nur noch aus.
function ftPagerCommit(p, dir){
  const next = ftPagerSide(p, dir), old = p.cur;
  const y = window.scrollY - next.drop; // vor dem Umbau lesen, danach hat der Browser evtl. schon gekürzt
  const other = p.sides[-dir]; if (other) other.el.remove();
  ftCurrentDate = ftSoftShownDate = ftAddDays(ftCurrentDate, dir);
  ftPagerIds(old, false);
  ftPagerIds(next.el, true);
  next.el.style.top = next.el.style.visibility = '';
  old.style.top = -next.drop + 'px';
  // Ein längerer alter Tag darf die Seite nicht verlängern; abgeschnitten wird nur unterhalb des Sichtbaren
  old.style.height = Math.min(old.offsetHeight, next.el.offsetHeight + next.drop + 60) + 'px';
  old.style.overflowY = 'clip';
  p.cur = next.el;
  p.sides = { [-dir]: { el: old, drop: 0 } };
  p.lbl = null;
  p.headY = -next.drop;
  if (next.drop) window.scrollTo(0, y);
  ftPagerDraw(p, p.x + dir * p.w);
  ftWireDayContent();
}
// Feder von der jetzigen Lage und Geschwindigkeit (px/ms) in die Ruhelage.
function ftPagerSettle(p, v){
  cancelAnimationFrame(p.raf);
  const x0 = p.x, b = v + FT_PAGE_SPRING * x0, t0 = performance.now();
  if (ftSwipeReduced() || Math.abs(x0) < 0.5){ ftPagerReset(); return; }
  const step = () => {
    if (ftPager !== p) return;
    if (!p.cur.isConnected){ ftPagerReset(); return; } // Seite wurde inzwischen verlassen
    const t = performance.now() - t0;
    const x = (x0 + b * t) * Math.exp(-FT_PAGE_SPRING * t);
    if (Math.abs(x) < 0.4 || x * x0 < 0){ ftPagerReset(); return; }
    ftPagerDraw(p, x);
    p.raf = requestAnimationFrame(step);
  };
  p.raf = requestAnimationFrame(step);
}
// Einen Tag weiter (1) oder zurück (-1), ausgelöst durch die Pfeile.
function ftPagerGo(dir){
  const p = ftPagerOpen(); if (!p) return;
  cancelAnimationFrame(p.raf);
  ftPagerCommit(p, dir);
  ftPagerSettle(p, 0);
}

// Die Listener hängen an .app, weil renderFoodTracker() den Inhalt jedesmal neu aufbaut, .app
// selbst aber bestehen bleibt; removeEventListener verhindert, dass sie sich stapeln. Alles passiv:
// Scrollen und Antippen bleiben unberührt, nur ein eindeutig waagerechter Wisch bewegt die Tage.
// Der history.state-Check verhindert, dass ein Wisch auf einer anderen Seite den Tag ändert.
let ftSwipe = null;
let ftSwipeHandlers = null;
function ftWireDateSwipe(){
  if (ftSwipeHandlers) for (const [ev, fn] of ftSwipeHandlers) app.removeEventListener(ev, fn);
  const onStart = (ev) => {
    if (ftSwipe && ftSwipe.p) { onEnd(ev); return; } // zweiter Finger beendet den Wisch
    ftSwipe = null;
    if (ev.touches.length !== 1) return;
    if (!history.state || history.state.view !== 'foodTracker') return;
    if (ev.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const chips = ev.target.closest('.ft-supp-chips'); // lange Supplement-Reihe schiebt sich selbst
    if (chips && chips.scrollWidth > chips.clientWidth + 1) return;
    const t = ev.touches[0];
    ftSwipe = { x0: t.clientX, y0: t.clientY, base: 0, p: null, pts: [] };
  };
  const onMove = (ev) => {
    const s = ftSwipe; if (!s) return;
    const t = ev.touches[0];
    if (!s.p){
      const dx = t.clientX - s.x0, dy = t.clientY - s.y0;
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      if (Math.abs(dx) <= Math.abs(dy) * 1.2 || !(s.p = ftPagerOpen())){ ftSwipe = null; return; }
      cancelAnimationFrame(s.p.raf);
      s.x0 = t.clientX; s.base = s.p.x; // ab hier zählt der Weg, ohne Sprung um die Schwelle
    }
    if (ftPager !== s.p){ ftSwipe = null; return; } // Tag wurde währenddessen neu aufgebaut
    s.pts.push([performance.now(), t.clientX]);
    if (s.pts.length > 6) s.pts.shift();
    const lim = s.p.w;
    ftPagerDraw(s.p, Math.max(-lim, Math.min(lim, s.base + t.clientX - s.x0)));
  };
  const onEnd = (ev) => {
    const s = ftSwipe; ftSwipe = null;
    if (!s || !s.p || ftPager !== s.p) return;
    const p = s.p, now = performance.now();
    // Tempo aus den letzten 100 ms; wer vor dem Loslassen stehen bleibt, hat keins mehr
    const pts = s.pts.filter(a => now - a[0] < 100);
    const first = pts[0], last = pts[pts.length - 1];
    let v = pts.length > 1 && last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0;
    v = Math.max(-4, Math.min(4, v));
    const dir = p.x < 0 ? 1 : -1, toward = -v * dir; // > 0: Finger bewegt sich zum neuen Tag hin
    const go = ev.type !== 'touchcancel' && (toward > 0.35 ? Math.abs(p.x) > 12 : toward > -0.2 && Math.abs(p.x) > p.w * 0.3);
    if (go){
      if (navigator.vibrate && typeof isSoftStyle === 'function' && isSoftStyle()) navigator.vibrate(6);
      ftPagerCommit(p, dir);
    }
    ftPagerSettle(p, v);
  };
  ftSwipeHandlers = [['touchstart', onStart], ['touchmove', onMove], ['touchend', onEnd], ['touchcancel', onEnd]];
  for (const [ev, fn] of ftSwipeHandlers) app.addEventListener(ev, fn, { passive: true });
}

/* ============ Vergangene Mahlzeiten automatisch einklappen + aktuelle hervorheben ============
   Rein zeitbasiert (Wanduhrzeit), nur für den HEUTIGEN Tag relevant — beim Blättern zu einem
   anderen Tag über die Pfeile/den Kalender ergibt "welche Mahlzeit ist gerade dran" keinen
   Sinn, dort bleibt daher alles standardmäßig eingeklappt, ohne Hervorhebung.
   ftMealCollapseOverride hält ausschließlich MANUELLE Auf-/Zuklapp-Aktionen fest (Tap auf den
   Mahlzeiten-Kopf) und übersteuert damit den Zeit-Default dauerhaft — tippt man z. B. das
   automatisch eingeklappte Frühstück auf, bleibt es offen, bis man es selbst wieder zuklappt,
   auch wenn man das Zeitfenster längst verlassen hat, den Tag wechselt oder die App komplett
   neu startet (siehe food:mealCollapse-Storage-Key, geladen in initFoodTracker()/15a-food-
   core.js, gespeichert bei jedem Tap auf den Mahlzeiten-Kopf unten). Key ist "datum_mahlzeit",
   damit beim Zurückblättern zu einem Tag, an dem man vorher manuell etwas umgeschaltet hat,
   dieser Zustand erhalten bleibt, ohne sich mit anderen Tagen zu überschneiden. */
let ftMealCollapseOverride = {};
// [von, bis] in Stunden (inklusive) — NUR innerhalb dieses Fensters ist eine Mahlzeit am
// heutigen Tag automatisch aufgeklappt UND als "aktuell" hervorgehoben. Außerhalb (auch in den
// Lücken dazwischen, z. B. 10–11 Uhr) UND an jedem anderen Tag gilt der Standard: eingeklappt.
const FT_MEAL_WINDOW = { breakfast: [7, 10], lunch: [11, 14], dinner: [15, 19.5] };
function ftMealDefaultCollapsed(meal, dateIso){
  if (meal === 'snacks') return true; // Snacks: immer eingeklappter Sammeltopf, öffnet nie automatisch
  return ftCurrentMeal(dateIso) !== meal;
}
function ftMealIsCollapsed(meal, dateIso){
  const key = dateIso + '_' + meal;
  return key in ftMealCollapseOverride ? ftMealCollapseOverride[key] : ftMealDefaultCollapsed(meal, dateIso);
}
// Welche Mahlzeit gerade "dran" ist (automatisches Aufklappen + farbige Hervorhebung) — nur für
// heute, nur innerhalb des jeweiligen Zeitfensters oben. In den Lücken dazwischen (z. B.
// 10–11 Uhr) und außerhalb aller Fenster ist keine Mahlzeit "aktuell".
function ftCurrentMeal(dateIso){
  if (dateIso !== ftTodayISO()) return null;
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  for (const meal of ['breakfast', 'lunch', 'dinner']){
    const [from, to] = FT_MEAL_WINDOW[meal];
    if (hour >= from && hour <= to) return meal;
  }
  return null;
}

// Sortiert die Einträge einer Mahlzeit nach kcal absteigend (größter Kalorienbeitrag zuerst) —
// gemeinsam genutzt von der aufgeklappten Zutatenliste UND der eingeklappten Vorschauzeile in
// ftMealHTML(), damit beide dieselbe Reihenfolge zeigen. Ties (gleiche kcal) behalten ihre
// bisherige Reihenfolge (Array.sort in modernen JS-Engines ist stabil), .slice() zuerst, damit
// das Original-Array (die eigentlichen Tagesdaten) nicht verändert wird.
function ftSortedByKcal(entries){
  return entries.slice().sort((a, b) => (b.kcal || 0) - (a.kcal || 0));
}

function ftMealHTML(meal){
  const entries = ftGetDay(ftCurrentDate)[meal];
  const splits = ftDaySplitMeals(ftCurrentDate);
  const splitTarget = splits[meal]; // diese Mahlzeit ist QUELLE einer Aufteilung, abgegeben an splitTarget
  const splitSourceMeal = Object.keys(splits).find(k => splits[k] === meal); // diese Mahlzeit ist ZIEL, empfängt die Hälfte von splitSourceMeal
  // "Als Mahlzeit speichern" nur, solange die Mahlzeit ausschließlich aus einzelnen
  // Lebensmitteln besteht. Steckt bereits ein gruppierter Eintrag (kind:'mealGroup', also eine
  // zuvor gespeicherte Mahlzeit) darin, wäre das Ergebnis eine Mahlzeit aus einer Mahlzeit —
  // der Speichern-Dialog (ftOpenSaveMealSheet(), 15c-food-add.js) arbeitet auf einzelnen
  // Zutaten, und eine erneute Sicherung eines schon gespeicherten Blocks bringt nichts.
  const hasMealGroup = entries.some(e => e.kind === 'mealGroup');
  // Snacks sind bewusst die Sammelstelle für einzelne, lose Kleinigkeiten zwischendurch —
  // "Als Mahlzeit speichern" passt konzeptionell nicht dazu (keine feste Kombination, die man
  // wiederholt genau so essen würde) und entfällt hier daher unabhängig vom Inhalt.
  const canSaveAsMeal = meal !== 'snacks';
  const collapsed = ftMealIsCollapsed(meal, ftCurrentDate);
  const isCurrent = ftCurrentMeal(ftCurrentDate) === meal;
  // "Inhalt vorhanden" schließt eine rein EINGEHENDE Aufteilung mit ein (Ziel-Mahlzeit ohne
  // eigene Einträge, aber mit der eingeblendeten "Hälfte von X"-Zeile).
  const hasAnyContent = entries.length > 0 || !!splitSourceMeal;
  const kcalBadgeHTML = hasAnyContent ? `<span class="meal-kcal">· ${ftMealTotal(ftCurrentDate, meal)} kcal</span>` : '';
  // Aufteilen-Button nur ab 1000 kcal (siehe ftOpenSplitMealPrompt oben), nicht bei Snacks, und
  // nicht wenn diese Mahlzeit bereits selbst QUELLE einer Aufteilung ist (dann gibt es schon
  // eine aktive Verknüpfung — erst über das ✕ auf der Hinweiszeile wieder aufheben).
  const splitBtnHTML = (meal !== 'snacks' && !splitTarget && ftMealTotal(ftCurrentDate, meal) > 1000) ? `
    <button class="meal-split-btn" id="splitBtn_${meal}" type="button" aria-label="${FT_MEAL_LABELS[meal]} aufteilen">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3L18 21"></path><path d="M18 3L14 8"></path><path d="M6 21l4-5"></path></svg>
    </button>
  ` : '';
  const soft = typeof isSoftStyle === 'function' && isSoftStyle();
  const headHTML = soft ? softMealHeadHTML({ meal, entries, collapsed, isCurrent, hasAnyContent, splitTarget, splitSourceMeal, splitBtnHTML }) : `
    <div class="meal-head" id="mealHead_${meal}">
      <div class="meal-title"><span>${FT_MEAL_LABELS[meal]}</span> ${kcalBadgeHTML}</div>
      <div class="meal-head-actions">
        ${splitBtnHTML}
        <button class="meal-add" id="addBtn_${meal}" aria-label="${FT_MEAL_LABELS[meal]} hinzufügen"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
        <span class="mg-arrow mg-arrow-chev${collapsed ? '' : ' open'}" aria-hidden="true">${collapsed ? '▸' : '▾'}</span>
      </div>
    </div>
  `;
  // Hinweiszeile bei der QUELLE einer Aufteilung ("die andere Hälfte steht bei Y").
  const splitNoteHTML = splitTarget ? `
    <div class="meal-split-note">
      <span>Andere Hälfte bei ${FT_MEAL_LABELS[splitTarget]}</span>
      <button class="icon-x" data-split-undo="${meal}" aria-label="Aufteilung aufheben">✕</button>
    </div>
  ` : '';
  // Eingeblendete Zeile beim ZIEL einer Aufteilung, optisch wie ein normaler Lebensmittel-
  // Eintrag (siehe ftFoodRowHTML) — erscheint genau dort, wo sonst Lebensmittel stehen, ohne
  // dass dafür ein echter Eintrag angelegt/verschoben wurde. Das ✕ hebt die Aufteilung wieder
  // auf (nicht "löschen" im Sinne von Daten wegwerfen, da nichts Echtes dahintersteckt).
  const splitIncomingRowHTML = splitSourceMeal ? `
    <div class="food-row meal-split-row">
      <div class="food-row-main">
        <div class="food-row-name">Hälfte von ${FT_MEAL_LABELS[splitSourceMeal]}</div>
      </div>
      <div class="food-row-right">
        <div class="food-row-kcal">${Math.round(ftMealRealTotal(ftCurrentDate, splitSourceMeal) / 2)}</div>
        <button class="food-row-del" data-split-undo="${splitSourceMeal}" aria-label="Aufteilung aufheben">${ftIconX()}</button>
      </div>
    </div>
  ` : '';
  // EIN durchgehender Kasten für die ganze Mahlzeit, ob ein- oder ausgeklappt (.meal-section
  // selbst trägt jetzt Rahmen/Ecken/Hintergrund, siehe CSS) — vorher hatte der aufgeklappte
  // Zustand den Titel als freistehende Zeile darüber und die Zutaten in einer eigenen,
  // zusätzlich umrandeten .food-list-Box darunter, was wie zwei separate Felder mit Lücke
  // dazwischen wirkte. Kopf und Inhalt (Vorschauzeile bzw. Zutatenliste) sitzen jetzt als
  // direkte Kinder in DERSELBEN Karte; nur wenn tatsächlich Inhalt unter dem Kopf folgt, kommt
  // eine einzelne Trennlinie dazwischen (.meal-section.has-body), Zutaten selbst trennen sich
  // nur noch durch die normale .food-row-Unterstreichung — keine doppelten/verschachtelten
  // Rahmen mehr.
  // „Weich": Der Kopf enthält die Vorschau schon, und eine leere Mahlzeit hat nichts aufzuklappen.
  if (soft && (collapsed || !hasAnyContent)) return `<div class="meal-section" data-meal="${meal}">${headHTML}</div>`;
  if (collapsed){
    // Kompakte Vorschau statt der vollen Zutatenliste — dasselbe Muster wie das "Mahlzeiten"-
    // Akkordeon auf der Startseite (homeMealsAccordionBodyHTML(), 07-home.js): nur die ersten
    // paar Lebensmittelnamen als eine einzeilige, per Ellipsis abgeschnittene Zeile, kein
    // Lösch-/Bearbeiten-Zugriff mehr auf einzelne Einträge (dafür erst aufklappen) und kein
    // "Als Mahlzeit speichern"-Button — beides wäre in dieser platzsparenden Zeile ohnehin kaum
    // bedienbar.
    // Vorher: die ersten 3 Namen einfach zusammengehängt und den Rest per CSS text-overflow:
    // ellipsis abgeschnitten — bei längeren Namen (z. B. "ESN Designer Whey") landete der Schnitt
    // dadurch mitten im Wort ("ESN Designer Wh..."), was unsauber wirkt. Stattdessen hier in JS
    // nur so viele VOLLSTÄNDIGE Namen aneinanderreihen, wie in ein grobes Zeichen-Budget passen
    // (MAX_CHARS, an der verfügbaren Kartenbreite bei dieser Schriftgröße orientiert), und den
    // Rest als expliziten "+N weitere"-Hinweis anhängen statt eines rohen "…" — bleibt in jedem
    // Fall an einer Wortgrenze. Der erste Name wird immer gezeigt, auch wenn er allein schon das
    // Budget sprengt (sonst bliebe die Vorschau leer) — CSS text-overflow bleibt als Sicherheitsnetz
    // für genau diesen Ausnahmefall bestehen.
    // Sortiert nach kcal absteigend (größter Beitrag zuerst) statt wie vorher neueste zuerst —
    // sowohl hier in der Vorschau als auch unten in der vollen Liste (ftSortedByKcal()).
    const previewAllNames = ftSortedByKcal(entries).map(e => e.name);
    if (splitSourceMeal) previewAllNames.unshift(`Hälfte von ${FT_MEAL_LABELS[splitSourceMeal]}`);
    const PREVIEW_MAX_CHARS = 34;
    const shownNames = [];
    let usedChars = 0;
    for (const name of previewAllNames){
      const sepChars = shownNames.length ? 3 : 0; // " · "
      if (shownNames.length && usedChars + sepChars + name.length > PREVIEW_MAX_CHARS) break;
      shownNames.push(name);
      usedChars += sepChars + name.length;
    }
    const remainingCount = previewAllNames.length - shownNames.length;
    const previewText = shownNames.join(' · ') + (remainingCount > 0 ? ` +${remainingCount} weitere` : '');
    const previewSuffix = splitTarget ? ` · Rest bei ${FT_MEAL_LABELS[splitTarget]}` : '';
    return `
      <div class="meal-section${isCurrent ? ' current' : ''}${hasAnyContent ? ' has-body' : ''}" data-meal="${meal}">
        ${headHTML}
        ${hasAnyContent ? `<div class="meal-collapsed-items">${ftEscapeHTML(previewText)}${ftEscapeHTML(previewSuffix)}</div>` : ''}
      </div>
    `;
  }
  return `
    <div class="meal-section${isCurrent ? ' current' : ''} has-body" data-meal="${meal}">
      ${headHTML}
      <div class="food-list">
        ${splitIncomingRowHTML}
        ${entries.length ? ftSortedByKcal(entries).map(e=> e.kind==='mealGroup' ? ftMealGroupRowHTML(meal,e) : ftFoodRowHTML(meal, e)).join('') : (splitSourceMeal ? '' : `<div class="empty-meal">Noch nichts eingetragen</div>`)}
      </div>
      ${splitNoteHTML}
      ${entries.length && !hasMealGroup && canSaveAsMeal ? `<button class="save-meal-btn" id="saveMeal_${meal}">Als Mahlzeit speichern</button>` : ''}
    </div>
  `;
}
// Kopf einer Mahlzeit im Stil „Weich": Name und Inhalt links, Kalorien als Spalte rechts, flaches
// Plus (orange bei der aktuellen Mahlzeit). Bewusst ohne Pfeil, die ganze Zeile klappt auf und zu.
function softMealHeadHTML({ meal, entries, collapsed, isCurrent, hasAnyContent, splitTarget, splitSourceMeal, splitBtnHTML }){
  let sub, more = '';
  if (!hasAnyContent){
    sub = ftCurrentDate === ftTodayISO() ? 'Noch nichts' : 'Nichts eingetragen';
  } else if (!collapsed && entries.length){
    const group = entries.some(e => e.kind === 'mealGroup');
    sub = `${entries.length} ${group ? (entries.length === 1 ? 'Eintrag' : 'Einträge') : 'Lebensmittel'}`;
  } else {
    // Höchstens zwei Namen, ohne Zusatz in Klammern (Marke). „+N" bleibt auch bei langen Namen sichtbar.
    const names = ftSortedByKcal(entries).map(e => e.name.replace(/\s*\([^()]*\)\s*$/, '') || e.name);
    if (splitSourceMeal) names.unshift(`Hälfte von ${FT_MEAL_LABELS[splitSourceMeal]}`);
    const shown = names.length > 1 && (names[0] + names[1]).length <= 26 ? 2 : 1;
    sub = names.slice(0, shown).join(', ');
    if (names.length > shown) more = `+${names.length - shown}`;
  }
  return `
    <div class="meal-head soft-meal-head" id="mealHead_${meal}">
      <div class="soft-meal-text">
        <div class="soft-meal-name">${FT_MEAL_LABELS[meal]}</div>
        <div class="soft-meal-sub"><span>${ftEscapeHTML(sub)}</span>${more ? `<b>${more}</b>` : ''}</div>
        ${splitTarget && collapsed ? `<div class="soft-meal-sub">Rest bei ${FT_MEAL_LABELS[splitTarget]}</div>` : ''}
      </div>
      ${splitBtnHTML}
      ${hasAnyContent ? `<div class="soft-meal-kcal">${ftMealTotal(ftCurrentDate, meal)}<span>kcal</span></div>` : ''}
      <button class="soft-meal-add${isCurrent ? ' now' : ''}" id="addBtn_${meal}" type="button" aria-label="${FT_MEAL_LABELS[meal]} hinzufügen">${softIcon('plus', 20)}</button>
    </div>
  `;
}
function ftFoodRowHTML(meal, e){
  // Manueller Schnelleintrag (siehe ftOpenQuickMacroEntryPrompt()) hat kein Gramm/Stück — dafür
  // gibt es kein "Lebensmittel pro 100g", auf das amountG sich beziehen könnte.
  // Einträge aus einer Essensliste (15g-food-json.js) bringen eine geschätzte Menge mit.
  const qty = e.kind === 'manual' ? (e.amountG ? `ca. ${formatGermanNumber(e.amountG)} g` : 'Manuell eingetragen') : (e.unitMode === 'piece' ? `${ftFormatNum(e.pieceCount)} × ${e.pieceLabel}` : `${formatGermanNumber(e.amountG)} g`);
  return `
    <div class="food-row" data-entry-id="${e.id}" data-meal="${meal}"${e.kind === 'manual' ? ' data-manual="1"' : ''}>
      <div class="food-row-main">
        <div class="food-row-name">${ftEscapeHTML(e.name)}</div>
        <div class="food-row-sub">${qty}</div>
      </div>
      <div class="food-row-right">
        <div class="food-row-kcal">${Math.round(e.kcal)}</div>
        <button class="food-row-del" id="del_${e.id}">${ftIconX()}</button>
      </div>
    </div>
  `;
}
// Gruppierte Mahlzeiten-Einträge (kind:'mealGroup', entstehen beim Anwenden einer
// gespeicherten Mahlzeit über ftOpenApplySavedMealPortionPrompt()/ftAddMealGroupEntry() in
// 15c-food-add.js) erscheinen als EIN Eintrag statt als eine Zeile pro Zutat — Antippen öffnet
// ftOpenMealGroupDetail() (statt der normalen Mengen-Bearbeitung) mit der vollen Zutatenliste
// und der Möglichkeit, die getrackte Portion nachträglich zu ändern. data-group="1" markiert
// die Zeile für die Klick-Weiche in renderFoodTracker() weiter unten; das "X" zum schnellen
// Löschen funktioniert unverändert über die generische ftRemoveEntry() (wirft den kompletten
// Gruppen-Eintrag inkl. aller Zutaten weg, kein Sonderfall nötig).
function ftMealGroupRowHTML(meal, e){
  const itemCount = (e.items||[]).length;
  return `
    <div class="food-row" data-entry-id="${e.id}" data-meal="${meal}" data-group="1">
      <div class="food-row-main">
        <div class="food-row-name">${ftEscapeHTML(e.name)}</div>
        <div class="food-row-sub">${ftPortionLabel(e.portion)} Portion${ftMealItemsTotalG(e.items) > 0 ? ' · ' + Math.round(ftMealItemsTotalG(e.items)*e.portion) + ' g' : ''} · ${itemCount} Zutat${itemCount===1?'':'en'}</div>
      </div>
      <div class="food-row-right">
        <div class="food-row-kcal">${Math.round(e.kcal)}</div>
        <button class="food-row-del" id="del_${e.id}">${ftIconX()}</button>
      </div>
    </div>
  `;
}
// ftEscapeHTML() lebt jetzt in 15a-food-core.js (dort auch von ftToastWithUndo() gebraucht).
function ftFormatNum(n){ return (Math.round(n*2)/2).toString().replace('.', ','); }

// Normaler Tap öffnet wie gehabt Bearbeiten/Gruppendetails; Long-Press (450ms, Muster wie bei
// ftWireSwatchInteractions()) öffnet stattdessen ftOpenCopyEntryPrompt() — kein Drag&Drop,
// reine Long-Press-Erkennung per Timer + Bewegungstoleranz. Ein Long-Press auf den X-Button
// selbst löst nichts aus (der behält sein eigenes normales Löschen-Verhalten).
function ftWireFoodRowPressHandlers(row, meal){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  let pressTimer = null, startX = 0, startY = 0, longPressFired = false;
  const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };

  row.onclick = () => {
    if (longPressFired){ longPressFired = false; return; }
    if (row.dataset.group === '1') ftOpenMealGroupDetail(meal, row.dataset.entryId);
    else if (row.dataset.manual === '1') ftOpenEditManualEntryPrompt(meal, row.dataset.entryId);
    else ftOpenEditEntryModal(meal, row.dataset.entryId);
  };

  row.addEventListener('contextmenu', (ev) => ev.preventDefault());
  row.addEventListener('touchstart', (ev) => {
    if (ev.target.closest('.food-row-del')) return; // eigener Löschen-Button, nicht überlagern
    longPressFired = false;
    const t = ev.touches[0];
    startX = t.clientX; startY = t.clientY;
    pressTimer = setTimeout(() => {
      longPressFired = true;
      if (navigator.vibrate) navigator.vibrate(15);
      ftOpenCopyEntryPrompt(meal, row.dataset.entryId);
    }, LONG_PRESS_MS);
  }, { passive: true });
  row.addEventListener('touchmove', (ev) => {
    const t = ev.touches[0];
    if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancelPress();
  }, { passive: true });
  row.addEventListener('touchend', cancelPress);
  row.addEventListener('touchcancel', cancelPress);
}

// Long-Press auf den MAHLZEITEN-KOPF (nicht auf eine einzelne Zutat) öffnet
// ftOpenCopyMealPrompt() — kopiert die GESAMTE Mahlzeit (alle Zutaten auf einmal) auf einen
// anderen Tag/eine andere Mahlzeit. Normaler Tap klappt wie gehabt nur auf/zu. Eigene Buttons
// im Kopf (Aufteilen-✂, Plus, Pfeil) lösen bewusst KEINEN Long-Press aus, sonst würde z. B.
// ein etwas zu langes Antippen des "+"-Buttons zusätzlich das Kopier-Fenster öffnen.
function ftWireMealHeadPressHandlers(headEl, meal){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  let pressTimer = null, startX = 0, startY = 0, longPressFired = false;
  const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };

  headEl.onclick = () => {
    if (longPressFired){ longPressFired = false; return; }
    // „Weich": Eine leere Mahlzeit hat nichts aufzuklappen, ein Tipp trägt dort direkt etwas ein
    const addBtn = document.getElementById('addBtn_' + meal);
    if (isSoftStyle() && addBtn && !headEl.querySelector('.soft-meal-kcal')){ addBtn.click(); return; }
    const key = ftCurrentDate + '_' + meal;
    ftMealCollapseOverride[key] = !ftMealIsCollapsed(meal, ftCurrentDate);
    saveJSON('food:mealCollapse', ftMealCollapseOverride).catch(() => {});
    renderFoodTracker();
  };

  headEl.addEventListener('contextmenu', (ev) => ev.preventDefault());
  headEl.addEventListener('touchstart', (ev) => {
    if (ev.target.closest('.meal-add, .soft-meal-add, .meal-split-btn')) return; // eigene Buttons, nicht überlagern
    longPressFired = false;
    const t = ev.touches[0];
    startX = t.clientX; startY = t.clientY;
    pressTimer = setTimeout(() => {
      longPressFired = true;
      if (navigator.vibrate) navigator.vibrate(15);
      // Leere Mahlzeit: Kopieren ergibt nichts (nichts zum Kopieren da) — stattdessen die
      // Schnelleingabe für direkt eingeschätzte Gesamtwerte (z. B. Restaurant-Essen, wo sich
      // einzelne Zutaten schlecht trennen lassen), siehe ftOpenQuickMacroEntryPrompt() unten.
      const entries = ftGetDay(ftCurrentDate)[meal];
      if (entries.length) ftOpenCopyMealPrompt(meal);
      else ftOpenQuickMacroEntryPrompt(meal);
    }, LONG_PRESS_MS);
  }, { passive: true });
  headEl.addEventListener('touchmove', (ev) => {
    const t = ev.touches[0];
    if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancelPress();
  }, { passive: true });
  headEl.addEventListener('touchend', cancelPress);
  headEl.addEventListener('touchcancel', cancelPress);
}

// Kopiert ALLE Zutaten der gewählten Mahlzeit auf einmal in eine andere Mahlzeit/einen anderen
// Tag — gleiches Auswahl-Fenster (Datum + Mahlzeit) wie ftOpenCopyEntryPrompt() oben, nur für
// die ganze Mahlzeit statt für ein einzelnes Lebensmittel. Das Original bleibt unverändert
// stehen, jede kopierte Zutat bekommt eine frische id.
function ftOpenCopyMealPrompt(meal){
  const entries = ftGetDay(ftCurrentDate)[meal];
  if (!entries.length) return;
  let targetDate = ftCurrentDate;

  function bodyHTML(){
    return `
      <div class="field-label" style="margin-top:0;">Zu welchem Tag?</div>
      <input type="date" id="ftCopyMealDateInput" value="${targetDate}" style="width:100%; padding:12px; border-radius:8px; border:1px solid var(--border); background:var(--surface-2); color:var(--text); font-size:15px;">
      <div class="field-label" style="margin-top:16px;">Zu welcher Mahlzeit?</div>
      ${FT_MEAL_KEYS.map(k => `<button class="ft-btn-ghost ft-copy-meal-target" data-target-meal="${k}" type="button">${FT_MEAL_LABELS[k]}${k === meal && targetDate === ftCurrentDate ? ' (diese)' : ''}</button>`).join('')}
    `;
  }

  ftOpenOverlay(`
    <div class="modal" id="ftCopyMealModal">
      <div class="modal-head"><div class="modal-title">${FT_MEAL_LABELS[meal]} kopieren</div><button class="sheet-close" id="ftCopyMealClose">${ftIconX()}</button></div>
      <div class="modal-body" id="ftCopyMealBody">${bodyHTML()}</div>
    </div>
  `, {type:'modal'});

  function wire(){
    const dateInput = document.getElementById('ftCopyMealDateInput');
    if (dateInput) dateInput.onchange = () => { targetDate = dateInput.value; refresh(); };
    document.querySelectorAll('.ft-copy-meal-target').forEach(btn => {
      btn.onclick = async () => {
        const targetMeal = btn.dataset.targetMeal;
        const copies = entries.map(e => { const c = JSON.parse(JSON.stringify(e)); c.id = uid(); c.ts = Date.now(); return c; });
        const day = ftGetDay(targetDate);
        day[targetMeal] = [...day[targetMeal], ...copies];
        await ftSaveDays(targetDate);
        ftCloseOverlay();
        if (targetDate === ftCurrentDate) renderFoodTracker();
        ftToast(`${copies.length} Lebensmittel kopiert nach ${FT_MEAL_LABELS[targetMeal]}${targetDate !== ftCurrentDate ? ', ' + ftFmtDateGerman(targetDate) : ''}`);
      };
    });
  }
  function refresh(){
    document.getElementById('ftCopyMealBody').innerHTML = bodyHTML();
    wire();
  }
  document.getElementById('ftCopyMealClose').onclick = ftCloseOverlay;
  wire();
}

// Long-Press auf eine LEERE Mahlzeit (siehe ftWireMealHeadPressHandlers oben) — direkte
// Gesamtwerte eintragen, ohne einzelne Zutaten suchen/eingeben zu müssen. Gedacht für Fälle wie
// Restaurant-Essen oder Kuchenstücke, wo sich die Bestandteile schlecht einzeln tracken lassen
// und nur eine Schätzung der Gesamtsumme sinnvoll ist. Erzeugt einen ganz normalen Eintrag
// (kind:'manual' statt eines sourceFoodId-Bezugs) — Bearbeiten später über
// ftOpenEditManualEntryPrompt() (siehe dort und die entsprechende Weiche in
// ftWireFoodRowPressHandlers), da es kein "Lebensmittel pro 100g" gibt, auf das man zurückgreifen
// könnte.
function ftOpenQuickMacroEntryPrompt(meal){
  ftOpenOverlay(`
    <div class="modal" id="ftQuickMacroModal">
      <div class="modal-head"><div class="modal-title">${FT_MEAL_LABELS[meal]} · Gesamtwerte eintragen</div><button class="sheet-close" id="ftQuickMacroClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Bezeichnung</div>
        <input class="text-input" id="ftQuickMacroName" placeholder="z. B. Restaurant-Essen">
        <div class="field-label">kcal</div>
        <input class="text-input" id="ftQuickMacroKcal" type="number" inputmode="decimal" enterkeyhint="next">
        <div class="field-label">Protein (g)</div>
        <input class="text-input" id="ftQuickMacroP" type="number" inputmode="decimal" enterkeyhint="next">
        <div class="field-label">Kohlenhydrate (g)</div>
        <input class="text-input" id="ftQuickMacroC" type="number" inputmode="decimal" enterkeyhint="next">
        <div class="field-label">Fett (g)</div>
        <input class="text-input" id="ftQuickMacroF" type="number" inputmode="decimal" enterkeyhint="done">
        <button class="ft-btn-primary" id="ftQuickMacroSave" style="margin-top:18px">Hinzufügen</button>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftQuickMacroClose').onclick = ftCloseOverlay;
  document.getElementById('ftQuickMacroName').focus();
  document.getElementById('ftQuickMacroSave').onclick = async () => {
    const kcal = parseFloat(document.getElementById('ftQuickMacroKcal').value);
    if (!kcal || kcal <= 0){ ftToast('Bitte kcal eintragen.'); return; }
    const name = document.getElementById('ftQuickMacroName').value.trim() || FT_MEAL_LABELS[meal];
    const p = parseFloat(document.getElementById('ftQuickMacroP').value) || 0;
    const c = parseFloat(document.getElementById('ftQuickMacroC').value) || 0;
    const f = parseFloat(document.getElementById('ftQuickMacroF').value) || 0;
    const entry = { id: 'e_'+Date.now()+'_'+Math.random().toString(36).slice(2,7), name, kind: 'manual', kcal, p, c, f, ts: Date.now() };
    const day = ftGetDay(ftCurrentDate);
    day[meal].push(entry);
    await ftSaveDays(ftCurrentDate);
    ftCloseOverlay();
    renderFoodTracker();
  };
}
// Nachträgliches Bearbeiten eines per ftOpenQuickMacroEntryPrompt() angelegten Eintrags (siehe
// Weiche in ftWireFoodRowPressHandlers, 15b-food-day.js) — gleiche Felder wie beim Anlegen,
// nur vorausgefüllt, plus Löschen-Möglichkeit direkt hier statt nur über das ✕ in der Zeile.
function ftOpenEditManualEntryPrompt(meal, entryId){
  const entry = ftGetDay(ftCurrentDate)[meal].find(e => e.id === entryId);
  if (!entry) return;
  ftOpenOverlay(`
    <div class="modal" id="ftQuickMacroEditModal">
      <div class="modal-head"><div class="modal-title">Eintrag bearbeiten</div><button class="sheet-close" id="ftQuickMacroEditClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Bezeichnung</div>
        <input class="text-input" id="ftQuickMacroName" value="${ftEscapeHTML(entry.name)}">
        <div class="field-label">kcal</div>
        <input class="text-input" id="ftQuickMacroKcal" type="number" inputmode="decimal" value="${ftRound1(entry.kcal)}">
        <div class="field-label">Protein (g)</div>
        <input class="text-input" id="ftQuickMacroP" type="number" inputmode="decimal" value="${ftRound1(entry.p)}">
        <div class="field-label">Kohlenhydrate (g)</div>
        <input class="text-input" id="ftQuickMacroC" type="number" inputmode="decimal" value="${ftRound1(entry.c)}">
        <div class="field-label">Fett (g)</div>
        <input class="text-input" id="ftQuickMacroF" type="number" inputmode="decimal" value="${ftRound1(entry.f)}">
        <button class="ft-btn-primary" id="ftQuickMacroSave" style="margin-top:18px">Speichern</button>
        <button class="ft-btn-ghost" id="ftQuickMacroDelete" style="color:var(--accent-2); border-color:var(--accent-2);">Löschen</button>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftQuickMacroEditClose').onclick = ftCloseOverlay;
  document.getElementById('ftQuickMacroSave').onclick = async () => {
    const kcal = parseFloat(document.getElementById('ftQuickMacroKcal').value);
    if (!kcal || kcal <= 0){ ftToast('Bitte kcal eintragen.'); return; }
    entry.name = document.getElementById('ftQuickMacroName').value.trim() || entry.name;
    entry.kcal = kcal;
    entry.p = parseFloat(document.getElementById('ftQuickMacroP').value) || 0;
    entry.c = parseFloat(document.getElementById('ftQuickMacroC').value) || 0;
    entry.f = parseFloat(document.getElementById('ftQuickMacroF').value) || 0;
    await ftSaveDays(ftCurrentDate);
    ftCloseOverlay();
    renderFoodTracker();
  };
  document.getElementById('ftQuickMacroDelete').onclick = async () => {
    ftRemoveEntry(meal, entryId);
    ftCloseOverlay();
  };
}

// Kopiert einen Eintrag (einzelnes Lebensmittel ODER eine gruppierte Mahlzeit, kind:'mealGroup')
// per Long-Press auf eine beliebige Zutat-Zeile in eine andere Mahlzeit/einen anderen Tag —
// bewusst KEIN Drag&Drop, nur Long-Press öffnet ein kleines Auswahlfenster (Datum + Mahlzeit),
// Antippen der Zielmahlzeit kopiert sofort. Das Original bleibt an Ort und Stelle unverändert
// stehen (eine Kopie, kein Verschieben) — bekommt dabei eine frische id (uid()), damit es beim
// Löschen/Bearbeiten nicht mit dem Original kollidiert.
function ftOpenCopyEntryPrompt(meal, entryId){
  const entry = ftGetDay(ftCurrentDate)[meal].find(e => e.id === entryId);
  if (!entry) return;
  let targetDate = ftCurrentDate;

  function bodyHTML(){
    return `
      <div class="field-label" style="margin-top:0;">Zu welchem Tag?</div>
      <input type="date" id="ftCopyDateInput" value="${targetDate}" style="width:100%; padding:12px; border-radius:8px; border:1px solid var(--border); background:var(--surface-2); color:var(--text); font-size:15px;">
      <div class="field-label" style="margin-top:16px;">Zu welcher Mahlzeit?</div>
      ${FT_MEAL_KEYS.map(k => `<button class="ft-btn-ghost ft-copy-target-meal" data-target-meal="${k}" type="button">${FT_MEAL_LABELS[k]}${k === meal && targetDate === ftCurrentDate ? ' (diese)' : ''}</button>`).join('')}
    `;
  }

  ftOpenOverlay(`
    <div class="modal" id="ftCopyEntryModal">
      <div class="modal-head"><div class="modal-title">${ftEscapeHTML(entry.name)} kopieren</div><button class="sheet-close" id="ftCopyEntryClose">${ftIconX()}</button></div>
      <div class="modal-body" id="ftCopyEntryBody">${bodyHTML()}</div>
    </div>
  `, {type:'modal'});

  function wire(){
    const dateInput = document.getElementById('ftCopyDateInput');
    if (dateInput) dateInput.onchange = () => { targetDate = dateInput.value; refresh(); };
    document.querySelectorAll('.ft-copy-target-meal').forEach(btn => {
      btn.onclick = async () => {
        const targetMeal = btn.dataset.targetMeal;
        const copy = JSON.parse(JSON.stringify(entry));
        copy.id = uid(); copy.ts = Date.now();
        ftGetDay(targetDate)[targetMeal].push(copy);
        await ftSaveDays(targetDate);
        ftCloseOverlay();
        if (targetDate === ftCurrentDate) renderFoodTracker();
        ftToast(`Kopiert nach ${FT_MEAL_LABELS[targetMeal]}${targetDate !== ftCurrentDate ? ', ' + ftFmtDateGerman(targetDate) : ''}`);
      };
    });
  }
  function refresh(){
    document.getElementById('ftCopyEntryBody').innerHTML = bodyHTML();
    wire();
  }
  document.getElementById('ftCopyEntryClose').onclick = ftCloseOverlay;
  wire();
}

function ftRemoveEntry(meal, entryId){
  const dateIso = ftCurrentDate;
  const day = ftGetDay(dateIso);
  const idx = day[meal].findIndex(e=>e.id===entryId);
  if(idx === -1) return;
  const [removed] = day[meal].splice(idx, 1);
  ftSaveDays(dateIso);
  renderFoodTracker();
  ftToastWithUndo('Eintrag gelöscht', ()=>{
    const d = ftGetDay(dateIso);
    const insertAt = Math.min(idx, d[meal].length);
    d[meal].splice(insertAt, 0, removed);
    ftSaveDays(dateIso);
    if(ftCurrentDate === dateIso) renderFoodTracker();
  });
}

// Öffnet die Detailansicht/Portions-Bearbeitung für einen bereits getrackten gruppierten
// Mahlzeiten-Eintrag (kind:'mealGroup', angetippt in der Tagesansicht — siehe Klick-Weiche in
// renderFoodTracker()) — nutzt denselben ftOpenPortionModal()-Dialog wie das erstmalige
// Hinzufügen (ftApplySavedMeal(), 15c-food-add.js), nur mit dem bereits eingefrorenen items[]
// des Eintrags als Basis statt frisch aus den aktuellen Lebensmitteldaten aufgelöst — eine
// spätere Nährwert-Änderung am zugrundeliegenden Lebensmittel wirkt sich also NICHT rückwirkend
// auf bereits getrackte Tage aus (gleiches Prinzip wie bei normalen Einträgen).
function ftOpenMealGroupDetail(meal, entryId){
  const entry = ftGetDay(ftCurrentDate)[meal].find(e=>e.id===entryId);
  if(!entry || entry.kind !== 'mealGroup') return;
  ftOpenPortionModal({
    title: entry.name,
    baseItems: entry.items,
    initialPortion: entry.portion,
    confirmLabel: 'Aktualisieren',
    onConfirm: (portion) => {
      ftUpdateMealGroupPortion(meal, entryId, portion);
      ftCloseOverlay();
    },
    onDelete: () => ftRemoveEntry(meal, entryId),
  });
}
function ftUpdateMealGroupPortion(meal, entryId, portion){
  const entry = ftGetDay(ftCurrentDate)[meal].find(e=>e.id===entryId);
  if(!entry) return;
  const sums = ftSumItemMacros(entry.items);
  entry.portion = portion;
  entry.kcal = sums.kcal*portion; entry.p = sums.p*portion; entry.c = sums.c*portion; entry.f = sums.f*portion;
  if (sums.fiber !== undefined) entry.fiber = sums.fiber*portion; else delete entry.fiber;
  if (sums.sugar !== undefined) entry.sugar = sums.sugar*portion; else delete entry.sugar;
  if (sums.salt !== undefined) entry.salt = sums.salt*portion; else delete entry.salt;
  ftSaveDays(ftCurrentDate);
  renderFoodTracker();
  ftToast('Aktualisiert');
}

// Übernimmt Einträge des Tages VOR dem gerade angezeigten in den aktuellen Tag (Button nur
// sichtbar, wenn der aktuelle Tag noch komplett leer ist, siehe renderFoodTracker()) — erspart
// das erneute manuelle Zusammensuchen bei ähnlichem Tagesablauf. mealKeys grenzt ein, WELCHE
// Mahlzeiten übernommen werden (Default: alle FT_MEAL_KEYS = "Alles"); der Klick auf den Button
// fragt vorher per ftOpenCopyPrevDayPrompt() nach, welche es sein sollen, falls der Vortag
// mehr als eine befüllte Mahlzeit hat. Jeder Eintrag bekommt eine FRISCHE id/ts (statt die des
// Originaleintrags zu übernehmen), damit z. B. Löschen eines kopierten Eintrags nicht
// versehentlich mit dem Original am Vortag kollidiert.
function ftCopyPreviousDay(mealKeys){
  const keys = mealKeys || FT_MEAL_KEYS;
  const dateIso = ftCurrentDate;
  const prevIso = ftAddDays(dateIso, -1);
  const prevDay = ftDays[prevIso];
  if(!prevDay) return;
  const day = ftGetDay(dateIso);
  let count = 0;
  keys.forEach(meal => {
    (prevDay[meal]||[]).forEach(e => {
      day[meal].push({ ...e, id: 'e_'+Date.now()+'_'+Math.random().toString(36).slice(2,7), ts: Date.now() });
      count++;
    });
  });
  if(!count) return;
  ftSaveDays(dateIso);
  renderFoodTracker();
  ftToastWithUndo(`${count} Einträge übernommen`, ()=>{
    const d = ftGetDay(dateIso);
    keys.forEach(meal => { d[meal] = []; });
    ftSaveDays(dateIso);
    if(ftCurrentDate === dateIso) renderFoodTracker();
  });
}

// Teilt eine Mahlzeit rechnerisch 50/50 auf eine ZWEITE Mahlzeit desselben Tages auf — OHNE
// echte Lebensmittel-Einträge zu verschieben. Button dafür erscheint nur ab 1000 kcal (siehe
// splitBtnHTML in ftMealHTML()) und nur bei Frühstück/Mittag/Abend als Ziel (Snacks ergibt als
// Ziel keinen Sinn). Auswahl der Zielmahlzeit per Button — sofort ausgeführt, kein zusätzlicher
// Bestätigungsschritt nötig, da es nur eine einzige Entscheidung ist.
// Datenmodell (siehe ftDaySplitMeals()): day.splitMeals = { [quellMahlzeit]: zielMahlzeit } —
// rein eine Verknüpfung, die QUELL-Mahlzeit behält ihre echten Einträge unverändert (weiterhin
// normal bearbeitbar), zeigt aber nur noch die Hälfte ihrer echten Summe (siehe ftMealTotal()).
// Die ZIEL-Mahlzeit bekommt zusätzlich zu ihren eigenen echten Einträgen eine einzelne
// eingeblendete Zeile "Hälfte von X" in der Optik eines normalen Lebensmittel-Eintrags (siehe
// ftMealHTML()) — beide Seiten bleiben dynamisch: ändert sich die Quelle später, verschiebt
// sich die Hälfte automatisch mit, ohne dass hier neu aufgeteilt werden müsste.
function ftDaySplitMeals(iso){
  const day = ftGetDay(iso);
  if (!day.splitMeals) day.splitMeals = {};
  return day.splitMeals;
}
function ftOpenSplitMealPrompt(meal){
  const targetMeals = FT_MEAL_KEYS.filter(k => k !== meal && k !== 'snacks');
  ftOpenOverlay(`
    <div class="modal" id="ftSplitMealModal">
      <div class="modal-head"><div class="modal-title">${FT_MEAL_LABELS[meal]} aufteilen</div><button class="sheet-close" id="ftSplitMealClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Zur Hälfte verschieben zu …</div>
        ${targetMeals.map(k => `<button class="ft-btn-ghost ft-split-target" data-target-meal="${k}" type="button">${FT_MEAL_LABELS[k]}</button>`).join('')}
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftSplitMealClose').onclick = ftCloseOverlay;
  document.querySelectorAll('.ft-split-target').forEach(btn => {
    btn.onclick = async () => {
      const splits = ftDaySplitMeals(ftCurrentDate);
      splits[meal] = btn.dataset.targetMeal;
      await ftSaveDays(ftCurrentDate);
      ftCloseOverlay();
      renderFoodTracker();
    };
  });
}
// Hebt eine aktive Aufteilung wieder auf (✕-Button auf der Hinweiszeile bzw. der eingeblendeten
// "Hälfte von …"-Zeile, siehe ftMealHTML()) — betrifft nie die echten Lebensmittel-Einträge,
// nur die Verknüpfung selbst.
async function ftUndoSplitMeal(sourceMeal){
  const splits = ftDaySplitMeals(ftCurrentDate);
  delete splits[sourceMeal];
  await ftSaveDays(ftCurrentDate);
  renderFoodTracker();
}


// (Button-Auswahl statt z.B. Checkboxen, da es nur um EINE schnelle Entscheidung geht) — nur
// die Mahlzeiten des Vortags, die tatsächlich Einträge haben, stehen dabei zur Wahl, plus
// "Alles" ganz oben, wenn mehr als eine davon befüllt ist. Ist nur GENAU eine Mahlzeit befüllt,
// entspricht "Alles" ohnehin exakt dieser einen — die Nachfrage wird dann übersprungen und
// direkt kopiert, damit ein trivialer Ein-Optionen-Dialog nicht unnötig im Weg steht.
function ftOpenCopyPrevDayPrompt(){
  const prevIso = ftAddDays(ftCurrentDate, -1);
  const prevDay = ftDays[prevIso];
  if(!prevDay) return;
  const filledMeals = FT_MEAL_KEYS.filter(k => (prevDay[k]||[]).length);
  if(filledMeals.length <= 1){ ftCopyPreviousDay(filledMeals.length ? filledMeals : undefined); return; }
  const mealBtnsHTML = filledMeals.map(k =>
    `<button class="ft-btn-ghost ft-copy-prev-choice" data-meal="${k}" type="button">${FT_MEAL_LABELS[k]}</button>`
  ).join('');
  ftOpenOverlay(`
    <div class="modal" id="ftCopyPrevModal">
      <div class="modal-head"><div class="modal-title">Was übernehmen?</div><button class="sheet-close" id="ftCopyPrevClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <button class="ft-btn-primary ft-copy-prev-choice" data-meal="all" type="button" style="margin-bottom:10px;">Alles</button>
        ${mealBtnsHTML}
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftCopyPrevClose').onclick = ftCloseOverlay;
  document.querySelectorAll('.ft-copy-prev-choice').forEach(btn => {
    btn.onclick = () => {
      const meal = btn.dataset.meal;
      ftCloseOverlay();
      ftCopyPreviousDay(meal === 'all' ? filledMeals : [meal]);
    };
  });
}

/* ============ Kalender ============
   Kein eigenes Kalender-Popup mehr — stattdessen exakt dieselbe Monatsübersicht-Seite wie
   beim Training (monthGridHTML()/monthOverviewBlockHTML() in 05-calendar.js), nur mit
   Essenstracker-eigenen Tagesmarkierungen (Tage mit Einträgen statt Trainingstage) und einem
   dritten Zustand ("selected" = der gerade im Essenstracker angezeigte Tag, Akzentfarb-Ring,
   siehe monthGridHTML()). Anders als beim Training ist hier JEDER Tag antippbar (auch ohne
   Einträge), da er direkt zum Sprung auf diesen Tag dient statt ein Detail-Popup zu öffnen —
   siehe allDaysClickable-Flag in monthGridHTML(). Navigation läuft über die normale
   pushView/history-Route (goFoodCalendar()/case 'foodCalendar', 06-navigation.js) statt über
   das Sheet/Modal-Overlay-System, damit sie sich exakt wie renderMonthOverview() verhält
   (eigene Seite mit Zurück-Pfeil, Hardware-Zurück-Taste funktioniert automatisch richtig). */
function ftMonthOverviewDayMarker(year, month, day){
  const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  const hasEntries = ftIsDayTracked(iso);
  return {
    color: hasEntries ? cssVar('--accent') : null,
    isToday: iso === ftTodayISO(),
    selected: iso === ftCurrentDate,
  };
}
function ftMonthBlockHTML(year, month){
  const monthDays = ftAllDayTotals().filter(d => {
    const dt = ftParseISO(d.date);
    return dt.getFullYear() === year && dt.getMonth() === month;
  });
  const count = monthDays.length;
  // „Weich“: Monate ohne Eintrag ohne PDF-Knopf, wie in der Trainingsübersicht.
  const isEmpty = isSoftStyle() && !count;
  const subtitle = isEmpty ? 'Nichts eingetragen' : `${count} Tag${count === 1 ? '' : 'e'} protokolliert`;
  const now = new Date();
  const titleYear = year !== now.getFullYear() ? ` ${year}` : '';
  const gridInner = monthGridHTML(
    year, month, ftMonthOverviewDayMarker,
    day => `data-ft-day-select="${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}" aria-label="${day}.${month+1}. auswählen"`,
    true
  );
  return `
    <div class="month-overview-block">
      <h2 class="month-overview-title">${MONTH_NAMES_DE[month]}${titleYear}</h2>
      <p class="month-overview-subtitle">${subtitle}</p>
      <div class="month-overview-grid">
        ${gridInner}
      </div>
      ${isEmpty ? '' : `<div class="month-overview-btn-row">
        <button class="month-overview-report-btn" type="button" data-ft-pdf-month="${year}-${month}">${MONTH_NAMES_DE[month]} als PDF</button>
      </div>`}
    </div>
  `;
}
// Analog zu monthOverviewBase/-NextOffset/-Observer (05-calendar.js), eigener Satz Variablen,
// da unabhängig vom Trainings-Infinite-Scroll blätterbar (man kann im Essenstracker-Kalender
// vor- und zurückblättern, während in der Trainings-Monatsübersicht nur vorwärts gescrollt
// wird — abgeschlossene Trainingsjahre stecken dort stattdessen in Akkordeons).
let ftMonthOverviewBase = null;
let ftMonthOverviewNextOffset = 0;
let ftMonthOverviewObserver = null;
function ftGoMonthOffset(offset){
  const d = new Date(ftMonthOverviewBase.year, ftMonthOverviewBase.month + offset, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}
function appendFtMonthOverviewMonth(offset){
  const list = document.getElementById('ftMonthOverviewList');
  if (!list) return;
  const { year, month } = ftGoMonthOffset(offset);
  list.insertAdjacentHTML('beforeend', ftMonthBlockHTML(year, month));
  const block = list.lastElementChild;
  if (block){
    block.querySelectorAll('[data-ft-day-select]').forEach(btn => {
      btn.onclick = () => {
        ftCurrentDate = btn.dataset.ftDaySelect;
        history.back();
      };
    });
    // Wochen-/Monats-Export als PDF (siehe openPeriodExportPopup(), 16-period-pdf.js) — zum
    // Weitergeben an eine Health-App bzw. deren Assistenten.
    const pdfBtn = block.querySelector('[data-ft-pdf-month]');
    if (pdfBtn){
      pdfBtn.onclick = () => {
        const [y, m] = pdfBtn.dataset.ftPdfMonth.split('-').map(Number);
        ensurePeriodPdfLoaded().then(() => openPeriodExportPopup('food', y, m));
      };
    }
  }
}
function renderFtMonthOverview(){
  ftApplyTheme();
  const d = ftParseISO(ftCurrentDate);
  ftMonthOverviewBase = { year: d.getFullYear(), month: d.getMonth() };
  ftMonthOverviewNextOffset = 1;
  if (ftMonthOverviewObserver){ ftMonthOverviewObserver.disconnect(); ftMonthOverviewObserver = null; }

  app.innerHTML = `
    <div class="month-overview-back-sticky">${sdHeaderHTML('Kalender', 'ftCalBackBtn')}</div>
    <div id="ftMonthOverviewList"></div>
    <div class="month-overview-sentinel" id="ftMonthOverviewSentinel"></div>
  `;
  document.getElementById('ftCalBackBtn').onclick = () => history.back();

  // Start: der Monat des gerade im Essenstracker angezeigten Tages (nicht zwingend der
  // laufende Kalendermonat) — vorherige Monate kommen wie beim Training per Infinite-Scroll
  // hinzu, sobald man ans Ende der Liste scrollt.
  appendFtMonthOverviewMonth(0);

  const sentinel = document.getElementById('ftMonthOverviewSentinel');
  ftMonthOverviewObserver = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)){
      appendFtMonthOverviewMonth(-ftMonthOverviewNextOffset);
      ftMonthOverviewNextOffset++;
      // IntersectionObserver meldet nur Zustandswechsel — bleibt der Sentinel nach dem Anhängen
      // noch im Vorlade-Bereich, käme sonst kein weiterer Monat. Neu beobachten erzwingt eine
      // frische Prüfung (lädt weiter, bis der Sentinel wirklich außerhalb liegt).
      ftMonthOverviewObserver.unobserve(sentinel);
      ftMonthOverviewObserver.observe(sentinel);
    }
  }, { rootMargin: '600px 0px' });
  ftMonthOverviewObserver.observe(sentinel);

  window.scrollTo(0, 0);
}
function goFoodCalendar(push){
  if (push !== false) pushView('foodCalendar');
  renderFtMonthOverview();
}

/* ============ Seite: Lebensmittel hinzufügen ============
   War früher ein Bottom-Sheet-Overlay über der Tagesansicht — jetzt eine eigene, vollwertige
   Seite (wie renderFoodStats() etc.), aus zwei Gründen:
   1. Ein Bottom-Sheet mit eigener visualViewport-Höhenberechnung (siehe ftApplyOverlayViewport)
      bleibt auf Android/iOS störanfällig, sobald die Tastatur ein-/ausblendet (leichtes
      Nachfedern/Springen) — eine normale Seite dagegen nutzt den ganz gewöhnlichen
      Dokumentfluss, den der Browser für Tastatur-Ein-/Ausblenden nativ und zuverlässig
      handhabt, exakt wie bei jeder anderen Texteingabe-Seite der App.
   2. Als eigene Seite lässt sich unmöglich "im Hintergrund weiterscrollen" (kein Hintergrund
      mehr vorhanden, der Inhalt IST die Seite) — das Scroll-Lock/Viewport-Gefrickel für diesen
      Anwendungsfall entfällt komplett.
   Das Suchfeld wird bewusst NICHT mehr automatisch fokussiert (kein autofocus/`.focus()` beim
   Öffnen) — die Seite startet im normalen Such-losen "Durchstöbern"-Zustand (Favoriten/Zuletzt/
   Eigene/Gespeicherte Mahlzeiten, siehe ftRenderDefaultResults()), die Tastatur öffnet sich erst
   nach einem echten Tap auf das Suchfeld selbst, wie bei jedem gewöhnlichen Eingabefeld. */

/* ============ Einstellungen: Export / Import ============
   Reine Essenstracker-Datensicherung (eigenes JSON, unabhängig vom
   allgemeinen Trainingsplan-Backup in 10-plan-settings.js — siehe
   Hinweis am Dateikopf). Die frühere Design-Sektion (Farbmodus/Akzent-/
   Hintergrundfarbe) ist entfallen, das läuft jetzt über die normalen
   Trainingsplan-Einstellungen. */
// Offene Akkordeon-Abschnitte im Essenstracker-Einstellungs-Sheet (eigenständig von der
// gleichnamigen settingsSectionOpen der allgemeinen Trainingsplan-Einstellungen, siehe
// 07-home.js/10-plan-settings.js — beide Screens sind komplett unabhängig voneinander).
// "ziele" startet aufgeklappt, damit sich am bisherigen Verhalten (Tagesziele sofort
// sichtbar) nichts ändert.
// Alle Akkordeon-Abschnitte starten standardmäßig EINGEKLAPPT (auch "Tagesziele", das früher
// eine Ausnahme war) — konsistentes Verhalten für alle vier bestehenden Abschnitte und jeden
// künftig hinzugefügten.
let ftSettingsSectionOpen = new Set();
// Auf-/zugeklappt-Zustand der beiden Farbwähler-Grids im Design-Akkordeon (Akzentfarbe/
// Hintergrund) — eigenständig von den gleichnamigen accentPickerOpen/bgPickerOpen der
// allgemeinen Einstellungen (10-plan-settings.js).
let ftAccentPickerOpen = false;
let ftBgPickerOpen = false;
// Baut Kopf+Körper eines aufklappbaren Einstellungs-Abschnitts — exakt dasselbe visuelle
// Muster wie settingsAccordionSection() in den allgemeinen Trainingsplan-Einstellungen
// (10-plan-settings.js): .muscle-group/.muscle-group-header/.muscle-group-body, ▾/▸-Pfeil,
// optionales Badge rechts neben dem Titel. Eigene Kopie statt Aufruf der dortigen Funktion,
// da beide Screens unabhängige Zustände (ftSettingsSectionOpen vs. settingsSectionOpen) und
// unterschiedliche data-Attribute zum Verkabeln brauchen.
function ftSettingsAccordionSection(key, title, bodyHTML, badge){
  const isOpen = ftSettingsSectionOpen.has(key);
  return `
    <div class="muscle-group" style="margin-top:10px;">
      <button class="muscle-group-header" data-ft-settingsgroup="${key}" type="button">
        <span class="mg-name">${title}</span>
        <span class="mg-meta">${badge ? `<span>${badge}</span>` : ''}<span class="mg-arrow">${isOpen ? '▾' : '▸'}</span></span>
      </button>
      <div class="muscle-group-body" style="display:${isOpen ? 'block' : 'none'}">
        ${bodyHTML}
      </div>
    </div>
  `;
}
function ftSavedMealsManageListHTML(){
  if(!ftSavedMeals.length) return `<div class="no-results" style="padding:14px 4px;">Keine gespeicherten Mahlzeiten.</div>`;
  return ftSavedMeals.map(m=>`
    <div class="result-row">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(m.name)}</div><div class="result-sub">${m.items.length} Zutat${m.items.length===1?'':'en'}</div></div>
      <button class="result-star" data-edit-meal="${m.id}" title="Bearbeiten">${ftIconPencil()}</button>
      <button class="result-star" data-del-meal="${m.id}" title="Löschen">${ftIconTrash()}</button>
    </div>
  `).join('');
}
// Baut nur den INHALT des Settings-Sheets (die vier Akkordeon-Abschnitte) — beim Auf-/
// Zuklappen eines Abschnitts wird NUR dieser Container neu gerendert (siehe ftWireSettingsBody()
// unten), nicht das gesamte Overlay über ftOpenOverlay() neu aufgebaut. Ein kompletter
// Overlay-Neuaufbau würde die Sheet-Öffnen-Animation (siehe ftOpenOverlay()) bei jedem Klick
// auf einen Akkordeon-Kopf erneut abspielen — sichtbares Aufblitzen/Nachfedern des ganzen
// Sheets nur wegen eines aufgeklappten Abschnitts.
function ftSettingsBodyHTML(){
  const dayCount = Object.keys(ftDays).length;
  const goalsSetCount = ['kcal','p','c','f'].filter(k => ftGoals[k]).length;
  return `
    ${ftSettingsAccordionSection('ziele', 'Tagesziele', `
      <div style="padding:14px 16px;">
        <div class="field-label" style="margin-top:0;">kcal pro Tag</div>
        <input class="text-input" id="ftGoalKcal" type="number" inputmode="decimal" placeholder="z. B. 2200" value="${ftGoals.kcal ?? ''}">
        <div class="field-label">Protein (g)</div>
        <input class="text-input" id="ftGoalP" type="number" inputmode="decimal" placeholder="z. B. 150" value="${ftGoals.p ?? ''}">
        <div class="field-label">Kohlenhydrate (g)</div>
        <input class="text-input" id="ftGoalC" type="number" inputmode="decimal" placeholder="optional" value="${ftGoals.c ?? ''}">
        <div class="field-label">Fett (g)</div>
        <input class="text-input" id="ftGoalF" type="number" inputmode="decimal" placeholder="optional" value="${ftGoals.f ?? ''}">
        <button class="ft-btn-primary" id="ftGoalSaveBtn" style="margin-top:6px;">Ziele speichern</button>
      </div>
    `, goalsSetCount ? `${goalsSetCount} gesetzt` : '')}

    ${typeof ftMicroSex !== 'undefined' ? ftSettingsAccordionSection('mikro', 'Vitamine & Mineralstoffe', `
      <div style="padding:14px 16px;">
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">Referenzwerte für</label>
        <div class="wizard-choice-list">
          <button class="wizard-choice ${ftMicroSex === 'm' ? 'selected' : ''}" data-ft-micro-sex="m">Männer</button>
          <button class="wizard-choice ${ftMicroSex === 'w' ? 'selected' : ''}" data-ft-micro-sex="w">Frauen</button>
        </div>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 8px;">Supplements</label>
        <button class="ft-btn-ghost" id="ftSuppFromSettings" style="margin:0;">${ftSupps.length ? `${ftSupps.length} Supplement${ftSupps.length === 1 ? '' : 's'} verwalten` : 'Supplements hinzufügen'}</button>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 8px;">Eigene Ziele</label>
        ${ftMicroCustomListHTML()}
        ${ftMicroHasCustom() ? `<button class="ft-btn-ghost" id="ftMicroResetAll" style="margin-top:10px;">Alle auf DGE-Werte zurücksetzen</button>` : ''}
      </div>
    `, ftMicroHasCustom() ? `${Object.keys(ftMicroCustom).length} eigene` : (ftMicroSex === 'w' ? 'Frauen' : 'Männer')) : ''}

    ${ftSettingsAccordionSection('design', 'Design', `
      <div style="padding:14px 16px;">
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">Farbmodus</label>
        <div class="wizard-choice-list" style="margin-bottom:18px;">
          <button class="wizard-choice ${!ftThemeOverride.themeMode ? 'selected' : ''}" data-ft-theme-mode="">Automatisch</button>
          <button class="wizard-choice ${ftThemeOverride.themeMode === 'dark' ? 'selected' : ''}" data-ft-theme-mode="dark">Dunkel</button>
          <button class="wizard-choice ${ftThemeOverride.themeMode === 'light' ? 'selected' : ''}" data-ft-theme-mode="light">Hell</button>
        </div>
        <label style="display:block; font-size:12px; color:var(--muted); margin-bottom:10px;">Akzentfarbe</label>
        <button class="muscle-group-header" id="ftAccentPickerToggle" type="button" style="margin-bottom:${ftAccentPickerOpen ? '12px' : '0'};">
          <span class="mg-name" style="display:flex; align-items:center; gap:10px; font-family:inherit; font-size:14px; letter-spacing:normal;">
            <span style="width:20px; height:20px; border-radius:7px; background:${ftCurrentAccentColor().hex}; display:inline-block; flex-shrink:0;"></span>
            ${ftThemeOverride.accentColorId ? ftCurrentAccentColor().name : 'Automatisch (App)'}
          </span>
          <span class="mg-meta"><span class="mg-arrow">${ftAccentPickerOpen ? '▾' : '▸'}</span></span>
        </button>
        <div class="accent-swatch-grid" style="display:${ftAccentPickerOpen ? 'grid' : 'none'};">
          <button class="accent-swatch ${!ftThemeOverride.accentColorId ? 'selected' : ''}" data-ft-accent-id="" style="background:var(--surface-2); border:1px dashed var(--border); display:flex; align-items:center; justify-content:center; font-size:10.5px; color:var(--muted); font-weight:700;" aria-label="Automatisch">App</button>
          ${allAccentSwatches().map(c => `
            <button class="accent-swatch ${ftThemeOverride.accentColorId === c.id ? 'selected' : ''}" data-ft-accent-id="${c.id}" data-ft-accent-hex="${c.hex}" data-favorite="${c.isFavorite ? '1' : ''}" style="background:${c.hex};" aria-label="${c.name}"></button>
          `).join('')}
        </div>
        <button class="accent-custom-btn" id="ftAccentCustomBtn" type="button" style="display:${ftAccentPickerOpen ? 'flex' : 'none'};">
          <img class="accent-custom-btn-icon" src="${ICON_COLORWHEEL}" alt="">
          Eigene Farbe wählen
        </button>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 10px;">Themes</label>
        <button class="muscle-group-header" id="ftBgPickerToggle" type="button" style="margin-bottom:${ftBgPickerOpen ? '12px' : '0'};">
          <span class="mg-name" style="display:flex; align-items:center; gap:10px; font-family:inherit; font-size:14px; letter-spacing:normal;">
            <span style="width:20px; height:20px; border-radius:7px; background:${ftCurrentBgColor() ? ftCurrentBgColor().hex : 'var(--bg)'}; border:1px solid var(--border); display:inline-block; flex-shrink:0;"></span>
            ${ftThemeOverride.bgColorId === 'default' ? 'Kein eigener Hintergrund' : ftThemeOverride.bgColorId ? ftCurrentBgColor().name : 'Automatisch (App)'}
          </span>
          <span class="mg-meta"><span class="mg-arrow">${ftBgPickerOpen ? '▾' : '▸'}</span></span>
        </button>
        <div class="accent-swatch-grid" style="display:${ftBgPickerOpen ? 'grid' : 'none'};">
          <button class="accent-swatch ${!ftThemeOverride.bgColorId ? 'selected' : ''}" data-ft-bg-id="" style="background:var(--surface-2); border:1px dashed var(--border); display:flex; align-items:center; justify-content:center; font-size:10.5px; color:var(--muted); font-weight:700;" aria-label="Automatisch">App</button>
          <button class="accent-swatch ${ftThemeOverride.bgColorId === 'default' ? 'selected' : ''}" data-ft-bg-id="default" style="background:var(--surface-2); border:1px dashed var(--border); display:flex; align-items:center; justify-content:center; font-size:15px; color:var(--muted);" aria-label="Standard">✕</button>
          ${ftBgSwatchesForCurrentMode().map(c => `
            <button class="accent-swatch ${ftThemeOverride.bgColorId === c.id ? 'selected' : ''}" data-ft-bg-id="${c.id}" data-ft-bg-hex="${c.hex}" data-favorite="${c.isFavorite ? '1' : ''}" style="background:${c.hex}; ${c.isFavorite ? '' : 'border:1px solid var(--border);'}" aria-label="${c.name}"></button>
          `).join('')}
        </div>
        <button class="accent-custom-btn" id="ftBgCustomBtn" type="button" style="display:${ftBgPickerOpen ? 'flex' : 'none'};">
          <img class="accent-custom-btn-icon" src="${ICON_COLORWHEEL}" alt="">
          Eigene Farbe wählen
        </button>
        <label style="display:block; font-size:12px; color:var(--muted); margin:18px 0 8px;">Textfarbe auf Akzentfarbe</label>
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:11px; color:var(--muted); white-space:nowrap;">Dunkler Text</span>
          <input type="range" id="ftAccentContrastSlider" min="0" max="1" step="0.01" value="${ftCurrentAccentContrastThreshold()}" style="flex:1; accent-color: var(--accent);">
          <span style="font-size:11px; color:var(--muted); white-space:nowrap;">Weißer Text</span>
        </div>
        ${Object.keys(ftThemeOverride).length ? `<button class="ft-btn-ghost" id="ftDesignResetBtn" style="margin-top:14px;">Eigenes Design zurücksetzen</button>` : ''}
      </div>
    `, Object.keys(ftThemeOverride).length ? 'Eigenes' : '')}

    ${ftSettingsAccordionSection('gespeicherteMahlzeiten', 'Gespeicherte Mahlzeiten', `
      <div style="padding:14px 16px;">
        <div id="ftManageSavedMealsList">${ftSavedMealsManageListHTML()}</div>
      </div>
    `, ftSavedMeals.length ? `${ftSavedMeals.length}` : '')}

    ${ftSettingsAccordionSection('autoMahlzeiten', 'Automatisch täglich eintragen', `
      <div style="padding:14px 16px;">
        ${FT_MEAL_KEYS.map((meal, i) => `
          <div class="field-label" style="margin-top:${i===0 ? '0' : '16px'};">${FT_MEAL_LABELS[meal]}</div>
          <select class="text-input" data-ft-automeal="${meal}">
            <option value="">Kein Auto-Eintrag</option>
            ${ftSavedMeals.map(m => `<option value="${m.id}" ${ftAutoMeals[meal] === m.id ? 'selected' : ''}>${ftEscapeHTML(m.name)}</option>`).join('')}
          </select>
          <button class="ft-btn-ghost" style="margin-top:6px; font-size:0.82rem; padding:8px 0;" data-ft-automeal-build="${meal}">+ Direkt aus Lebensmitteln zusammenstellen</button>
        `).join('')}
      </div>
    `, Object.values(ftAutoMeals).filter(Boolean).length ? `${Object.values(ftAutoMeals).filter(Boolean).length}` : '')}

    ${typeof ftStockSettingsHTML === 'function' ? ftStockSettingsHTML() : ''}

    ${ftSettingsAccordionSection('datenSichern', 'Daten sichern', `
      <div style="padding:14px 16px;">
        <div class="no-results" style="text-align:left; padding:0 0 14px">
          ${dayCount} Tage · ${ftCustomFoods.length} eigene Lebensmittel · ${ftSavedMeals.length} gespeicherte Mahlzeiten · ${ftFavorites.length} Favoriten
        </div>
        <button class="ft-btn-primary" id="ftExportBtn">Daten exportieren (JSON)</button>
        <button class="ft-btn-ghost" id="ftImportBtn">Daten importieren …</button>
        <input type="file" id="ftImportFileInput" accept="application/json" class="hidden">
      </div>
    `)}

    ${ftSettingsAccordionSection('snapshot', 'Tages-Snapshot', `
      <div style="padding:14px 16px;">
        <button class="ft-btn-ghost" id="ftSnapshotBtn">Tages-Snapshot als PDF · ${ftFmtDateGerman(ftCurrentDate)}</button>
      </div>
    `)}
  `;
}
function ftOpenSettingsSheet(){
  ftOpenOverlay(`
    <div class="sheet" id="ftSettingsSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">Einstellungen</div>
        <button class="sheet-close" id="ftSettingsClose">${ftIconX()}</button>
      </div>
      <div class="sheet-body" id="ftSettingsBodyWrap">${ftSettingsBodyHTML()}</div>
    </div>
  `);
  document.getElementById('ftSettingsClose').onclick = ftCloseOverlay;
  ftWireSettingsBody();
}
function ftWireSettingsBody(){
  const wrap = document.getElementById('ftSettingsBodyWrap');
  if(!wrap) return;
  const refresh = () => { wrap.innerHTML = ftSettingsBodyHTML(); ftWireSettingsBody(); };
  wrap.querySelectorAll('[data-ft-settingsgroup]').forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.ftSettingsgroup;
      if (ftSettingsSectionOpen.has(key)) ftSettingsSectionOpen.delete(key); else ftSettingsSectionOpen.add(key);
      refresh();
    };
  });
  if (typeof ftStockWireSettings === 'function') ftStockWireSettings(refresh);
  const snapshotBtn = document.getElementById('ftSnapshotBtn');
  if(snapshotBtn) snapshotBtn.onclick = ftExportDaySnapshotPdf;
  const goalSaveBtn = document.getElementById('ftGoalSaveBtn');
  if(goalSaveBtn) goalSaveBtn.onclick = async () => {
    const readGoal = id => {
      const raw = document.getElementById(id).value.trim();
      if (!raw) return null;
      const n = parseFloat(raw);
      return (!isNaN(n) && n > 0) ? n : null;
    };
    ftGoals = { kcal: readGoal('ftGoalKcal'), p: readGoal('ftGoalP'), c: readGoal('ftGoalC'), f: readGoal('ftGoalF') };
    await ftSave('goals', ftGoals);
    ftCloseOverlay();
    renderFoodTracker();
    ftToast('Ziele gespeichert');
  };
  const exportBtn = document.getElementById('ftExportBtn');
  if(exportBtn) exportBtn.onclick = ftExportData;
  const fileInput = document.getElementById('ftImportFileInput');
  const importBtn = document.getElementById('ftImportBtn');
  if(importBtn) importBtn.onclick = ()=>fileInput.click();
  if(fileInput) fileInput.onchange = ()=>{
    const file = fileInput.files[0];
    if(file) ftImportData(file);
  };
  wrap.querySelectorAll('[data-edit-meal]').forEach(btn => {
    btn.onclick = (ev) => { ev.stopPropagation(); ftOpenEditSavedMealSheet(btn.dataset.editMeal); };
  });
  wrap.querySelectorAll('[data-del-meal]').forEach(btn => {
    btn.onclick = async (ev) => {
      ev.stopPropagation();
      const meal = ftSavedMeals.find(m=>m.id===btn.dataset.delMeal);
      if(!meal) return;
      if(!await appConfirm(`Mahlzeit „${meal.name}“ löschen?`, { ok: 'Löschen' })) return;
      ftSavedMeals = ftSavedMeals.filter(m=>m.id!==btn.dataset.delMeal);
      ftSave('savedMeals', ftSavedMeals);
      // Siehe ftDeleteSavedMeal() (15c-food-add.js) — dieselbe Bereinigung nötig, falls die
      // gelöschte Mahlzeit gerade als Auto-Eintrag (Abschnitt "Automatisch täglich eintragen"
      // weiter unten) hinterlegt war.
      let autoMealsChanged = false;
      FT_MEAL_KEYS.forEach(m => { if (ftAutoMeals[m] === btn.dataset.delMeal) { ftAutoMeals[m] = null; autoMealsChanged = true; } });
      if (autoMealsChanged) ftSave('autoMeals', ftAutoMeals);
      // Ganzen Body neu aufbauen statt nur die Liste (refresh() statt manuellem innerHTML-Patch)
      // — sonst würde das Auto-Mahlzeiten-Dropdown die entfernte Option weiterhin anzeigen, bis
      // der Abschnitt das nächste Mal unabhängig neu gerendert wird.
      refresh();
      ftToast('Gelöscht');
    };
  });
  wrap.querySelectorAll('[data-ft-automeal]').forEach(sel => {
    sel.onchange = () => {
      const meal = sel.dataset.ftAutomeal;
      ftAutoMeals[meal] = sel.value || null;
      ftSave('autoMeals', ftAutoMeals);
      // Nicht erst auf den nächsten App-Start warten: sofort den Rest des Monats mit der neuen
      // Auswahl auffüllen (nur dort, wo die Mahlzeit noch leer ist, siehe
      // ftApplyAutoMealsForDay()) und die Tagesansicht dahinter neu zeichnen, damit z. B. der
      // heutige Tag den Auto-Eintrag sofort zeigt, sobald man das Einstellungen-Sheet schließt.
      ftApplyAutoMealsUpcoming();
      renderFoodTracker();
    };
  });
  wrap.querySelectorAll('[data-ft-automeal-build]').forEach(btn => {
    btn.onclick = () => {
      ftCloseOverlay();
      goFtAutoMealBuilder(btn.dataset.ftAutomealBuild);
    };
  });
  ftWireDesignControls(wrap, refresh);
}

/* ============ Design-Akkordeon: Verkabelung ============
   Farbmodus-Buttons, Akkordeon-Umschalter für die beiden Farbwähler-Grids, Swatch-Auswahl
   (inkl. Long-Press zum Entfernen eines Favoriten — gleiches Muster wie
   wireAccentSwatchInteractions()/wireBgSwatchInteractions() in 10-plan-settings.js, hier aber
   auf ftThemeOverride statt plan geschrieben und auf den Essenstracker-eigenen Sheet-Body
   ("wrap") statt auf #app verkabelt, da beide DOM-Bäume komplett getrennt sind), Custom-
   Farbwähler-Buttons (öffnen den bestehenden HSV-Farbwähler aus 10-plan-settings.js im
   ftMode='accent'/'bg', siehe openAccentColorPickerPrompt()), Kontrast-Regler,
   Zurücksetzen-Button. */
function ftWireDesignControls(wrap, refresh){
  // Bezugsgröße der Mikronährstoff-Referenzwerte (DGE-Werte unterscheiden sich teils nach
  // Geschlecht) — hier mitverkabelt, da diese Funktion bei jedem Neuaufbau des Sheets läuft.
  wrap.querySelectorAll('[data-ft-micro-sex]').forEach(btn => {
    btn.onclick = () => {
      ftMicroSetSex(btn.dataset.ftMicroSex);
      refresh();
      if (history.state && (history.state.view === 'foodStats')) renderFoodStats();
    };
  });
  const reStats = () => { if (history.state && history.state.view === 'foodStats') renderFoodStats(); };
  wrap.querySelectorAll('[data-ft-micro-edit]').forEach(btn => {
    btn.onclick = () => ftOpenMicroGoalModal(btn.dataset.ftMicroEdit, () => { reStats(); ftOpenSettingsSheet(); });
  });
  wrap.querySelectorAll('[data-ft-micro-del]').forEach(btn => {
    btn.onclick = () => { ftMicroSetCustom(btn.dataset.ftMicroDel, null); refresh(); reStats(); };
  });
  const suppBtn = document.getElementById('ftSuppFromSettings');
  if (suppBtn) suppBtn.onclick = () => ftOpenSuppManager(() => { if (history.state && history.state.view === 'foodTracker') renderFoodTracker(); });
  const microReset = document.getElementById('ftMicroResetAll');
  if (microReset) microReset.onclick = () => { Object.keys(ftMicroCustom).forEach(k => ftMicroSetCustom(k, null)); refresh(); reStats(); };
  wrap.querySelectorAll('[data-ft-theme-mode]').forEach(btn => {
    btn.onclick = async () => {
      const mode = btn.dataset.ftThemeMode;
      if (mode) ftThemeOverride.themeMode = mode; else delete ftThemeOverride.themeMode;
      await ftSave('themeOverride', ftThemeOverride);
      ftApplyTheme();
      refresh();
    };
  });
  const accentToggle = document.getElementById('ftAccentPickerToggle');
  if(accentToggle) accentToggle.onclick = (ev) => { ev.stopPropagation(); ftAccentPickerOpen = !ftAccentPickerOpen; refresh(); };
  const bgToggle = document.getElementById('ftBgPickerToggle');
  if(bgToggle) bgToggle.onclick = (ev) => { ev.stopPropagation(); ftBgPickerOpen = !ftBgPickerOpen; refresh(); };
  ftWireSwatchInteractions(wrap, '[data-ft-accent-id]', async (btn) => {
    const id = btn.dataset.ftAccentId;
    if (id){ ftThemeOverride.accentColorId = id; delete ftThemeOverride.accentCustomHex; }
    else { delete ftThemeOverride.accentColorId; delete ftThemeOverride.accentCustomHex; }
    await ftSave('themeOverride', ftThemeOverride);
    ftApplyTheme();
    ftAccentPickerOpen = true;
    refresh();
  }, async (hex) => {
    const favs = favoriteAccentColors();
    plan.favoriteAccentColors = favs.filter(h => h !== hex);
    if (ftThemeOverride.accentColorId === `fav-${hex.replace('#','')}`) delete ftThemeOverride.accentColorId;
    await saveJSON('plan', plan);
    await ftSave('themeOverride', ftThemeOverride);
    ftApplyTheme();
    ftAccentPickerOpen = true;
    refresh();
  });
  ftWireSwatchInteractions(wrap, '[data-ft-bg-id]', async (btn) => {
    const id = btn.dataset.ftBgId;
    if (id === 'default'){ ftThemeOverride.bgColorId = 'default'; delete ftThemeOverride.bgCustomHex; }
    else if (id){ ftThemeOverride.bgColorId = id; delete ftThemeOverride.bgCustomHex; }
    else { delete ftThemeOverride.bgColorId; delete ftThemeOverride.bgCustomHex; }
    await ftSave('themeOverride', ftThemeOverride);
    ftApplyTheme();
    ftBgPickerOpen = true;
    refresh();
  }, async (hex) => {
    const favs = favoriteAccentColors();
    plan.favoriteAccentColors = favs.filter(h => h !== hex);
    if (ftThemeOverride.bgColorId === `fav-${hex.replace('#','')}`) delete ftThemeOverride.bgColorId;
    await saveJSON('plan', plan);
    await ftSave('themeOverride', ftThemeOverride);
    ftApplyTheme();
    ftBgPickerOpen = true;
    refresh();
  });
  const accentCustomBtn = document.getElementById('ftAccentCustomBtn');
  if(accentCustomBtn) accentCustomBtn.onclick = (ev) => { ev.stopPropagation(); openAccentColorPickerPrompt(null, null, null, null, 'accent'); };
  const bgCustomBtn = document.getElementById('ftBgCustomBtn');
  if(bgCustomBtn) bgCustomBtn.onclick = (ev) => { ev.stopPropagation(); openAccentColorPickerPrompt(null, null, null, null, 'bg'); };
  const contrastSlider = document.getElementById('ftAccentContrastSlider');
  if(contrastSlider){
    contrastSlider.oninput = () => {
      ftThemeOverride.accentContrastThreshold = parseFloat(contrastSlider.value);
      ftApplyTheme(); // sofortige Vorschau, während gezogen wird
    };
    contrastSlider.onchange = async () => {
      ftThemeOverride.accentContrastThreshold = parseFloat(contrastSlider.value);
      await ftSave('themeOverride', ftThemeOverride);
    };
  }
  const resetBtn = document.getElementById('ftDesignResetBtn');
  if(resetBtn) resetBtn.onclick = async () => {
    ftThemeOverride = {};
    await ftSave('themeOverride', ftThemeOverride);
    ftApplyTheme();
    refresh();
  };
}
// Generischer Long-Press-zum-Favoriten-Entfernen-Helfer für ein Swatch-Grid, siehe
// ftWireDesignControls() oben — onPick(btn) für einen normalen Tap, onRemoveFavorite(hex) für
// den bestätigten Long-Press auf einen Favoriten-Swatch (data-favorite="1").
function ftWireSwatchInteractions(wrap, selector, onPick, onRemoveFavorite){
  const LONG_PRESS_MS = 450;
  const MOVE_CANCEL_PX = 10;
  wrap.querySelectorAll(`.accent-swatch${selector}`).forEach(btn => {
    let pressTimer = null;
    let startX = 0, startY = 0, longPressFired = false;
    const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
    const isFavorite = btn.dataset.favorite === '1';

    btn.onclick = () => {
      if (longPressFired){ longPressFired = false; return; }
      onPick(btn);
    };

    if (!isFavorite) return;

    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    btn.addEventListener('touchstart', (ev) => {
      longPressFired = false;
      const t = ev.touches[0];
      startX = t.clientX; startY = t.clientY;
      pressTimer = setTimeout(async () => {
        longPressFired = true;
        if (navigator.vibrate) navigator.vibrate(15);
        if (!await appConfirm('Diesen Favoriten entfernen?', { ok: 'Entfernen' })) { longPressFired = false; return; }
        onRemoveFavorite(btn.dataset.ftAccentHex || btn.dataset.ftBgHex);
      }, LONG_PRESS_MS);
    }, { passive: true });
    btn.addEventListener('touchmove', (ev) => {
      const t = ev.touches[0];
      if (Math.abs(t.clientX - startX) > MOVE_CANCEL_PX || Math.abs(t.clientY - startY) > MOVE_CANCEL_PX) cancelPress();
    }, { passive: true });
    btn.addEventListener('touchend', cancelPress);
    btn.addEventListener('touchcancel', cancelPress);
  });
}

/* ============ Gespeicherte Mahlzeit bearbeiten ============
   Eigenständige Detailansicht (Modal) zum Bearbeiten einer Mahlzeit-VORLAGE (nicht eines
   bereits getrackten Tageseintrags — dafür siehe ftOpenMealGroupDetail() oben, das nur die
   Portion eines bereits eingetragenen Gruppen-Eintrags ändert). Name, Zutatenliste (Menge pro
   Zutat änderbar, Zutat entfernbar) und "+ Zutat hinzufügen" — jede Änderung wird sofort in
   ftSavedMeals gespeichert (kein Entwurf-/Abbrechen-Zustand, gleiche Sofort-Speichern-Philosophie
   wie beim Rest der App, z.B. Favoriten-Stern oder Zieleingabe). */
function ftOpenEditSavedMealSheet(mealId){
  const sm = ftSavedMeals.find(m=>m.id===mealId);
  if(!sm) return;
  ftOpenOverlay(`
    <div class="modal" id="ftEditSavedMealModal">
      <div class="modal-head"><div class="modal-title">Mahlzeit bearbeiten</div><button class="sheet-close" id="ftEsmClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Name</div>
        <input class="text-input" id="ftEsmName" value="${ftEscapeHTML(sm.name)}">
        <div class="field-label">Zutaten</div>
        <div id="ftEsmItemsList"></div>
        <button class="ft-btn-ghost" id="ftEsmAddIngredientBtn" style="margin-top:10px;">+ Zutat hinzufügen</button>
      </div>
    </div>
  `, {type:'modal'});
  // "X" führt zurück zum Einstellungen-Sheet (dort geöffnet, "gespeicherte Mahlzeiten"
  // bleibt aufgeklappt, siehe ftSettingsSectionOpen) statt den kompletten Overlay-Stack zu
  // schließen — dasselbe einlagige-Overlay-Prinzip wie beim Picker-Close oben.
  document.getElementById('ftEsmClose').onclick = ftOpenSettingsSheet;
  const nameInput = document.getElementById('ftEsmName');
  nameInput.addEventListener('change', () => {
    const name = nameInput.value.trim();
    if(!name) { nameInput.value = sm.name; return; }
    sm.name = name;
    ftSave('savedMeals', ftSavedMeals);
  });
  ftRenderEsmItemsList(mealId);
  document.getElementById('ftEsmAddIngredientBtn').onclick = () => ftOpenAddIngredientToSavedMeal(mealId);
}
function ftEsmItemQtyText(item, food){
  if(item.unitMode === 'piece'){
    const label = food && food.piece ? food.piece.label.replace(/^1\s*/,'') : 'Stück';
    return `${ftFormatNum(item.pieceCount)} × ${label}`;
  }
  return `${formatGermanNumber(item.amountG)} g`;
}
function ftRenderEsmItemsList(mealId){
  const sm = ftSavedMeals.find(m=>m.id===mealId);
  const list = document.getElementById('ftEsmItemsList');
  if(!sm || !list) return;
  if(!sm.items.length){
    list.innerHTML = `<div class="no-results" style="padding:10px 4px;">Noch keine Zutaten.</div>`;
  } else {
    list.innerHTML = sm.items.map((item, idx) => {
      const food = ftGetFoodById(item.sourceFoodId);
      const name = food ? (food.brand ? `${food.name} (${food.brand})` : food.name) : 'Lebensmittel nicht mehr verfügbar';
      const qty = food ? ftEsmItemQtyText(item, food) : '—';
      return `
        <div class="food-row" data-esm-idx="${idx}">
          <div class="food-row-main">
            <div class="food-row-name">${ftEscapeHTML(name)}</div>
            <div class="food-row-sub">${qty}</div>
          </div>
          <div class="food-row-right">
            <button class="food-row-del" data-esm-del="${idx}">${ftIconX()}</button>
          </div>
        </div>
      `;
    }).join('');
  }
  list.querySelectorAll('[data-esm-del]').forEach(btn => {
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const idx = parseInt(btn.dataset.esmDel, 10);
      sm.items.splice(idx, 1);
      ftSave('savedMeals', ftSavedMeals);
      ftRenderEsmItemsList(mealId);
    };
  });
  list.querySelectorAll('[data-esm-idx]').forEach(row => {
    row.onclick = (ev) => {
      if(ev.target.closest('[data-esm-del]')) return;
      const idx = parseInt(row.dataset.esmIdx, 10);
      const item = sm.items[idx];
      const food = ftGetFoodById(item.sourceFoodId);
      if(!food){ ftToast('Lebensmittel nicht mehr verfügbar — nur Entfernen möglich'); return; }
      ftOpenQuantityModal(food, { amountG: item.amountG, unitMode: item.unitMode, pieceCount: item.pieceCount }, {
        onSave: (amountG, mode, pieceCount) => {
          item.amountG = Math.round(amountG);
          item.unitMode = mode;
          item.pieceCount = pieceCount;
          ftSave('savedMeals', ftSavedMeals);
        },
        onDelete: () => {
          sm.items.splice(idx, 1);
          ftSave('savedMeals', ftSavedMeals);
        },
      });
      // ftOpenOverlay() ist einlagig (ersetzt den kompletten Overlay-Inhalt statt zu stapeln,
      // siehe ftOpenOverlay()/15a-food-core.js) — das Mengen-Modal hat die Zutaten-Ansicht beim
      // Öffnen also komplett aus dem DOM entfernt, nicht nur überlagert. Nach dem Schließen
      // (egal ob gespeichert/gelöscht/abgebrochen) daher die GANZE Zutaten-Ansicht neu öffnen
      // statt nur ihre Liste zu aktualisieren — ein einfacher Poll statt eines eigenen
      // Callback-Hooks im Overlay-System, da ftCloseOverlay() keinen "danach"-Zeitpunkt nach
      // außen meldet.
      const check = setInterval(() => {
        if(!document.getElementById('ftQtyModal')){ clearInterval(check); ftOpenEditSavedMealSheet(mealId); }
      }, 150);
    };
  });
}
// Sucht ein Lebensmittel (lokal + online, wie beim normalen Hinzufügen) und fügt es beim
// Antippen NICHT einem Tageseintrag hinzu, sondern als neue Zutat zur Mahlzeit-VORLAGE —
// deutlich schlankere Ergebniszeilen als ftResultRowHTML() (kein Favoriten-Stern/Löschen-
// Button nötig, das ist hier fehl am Platz), sonst dieselbe Such-Infrastruktur
// (ftSearchLocal()/ftOffSearch()) wie auf der normalen "Lebensmittel hinzufügen"-Seite.
function ftEsmPickerRowHTML(food){
  let context = '';
  if(food.brand) context = ftEscapeHTML(food.brand);
  else if(food.cat && FOOD_CATEGORIES[food.cat]) context = FOOD_CATEGORIES[food.cat];
  const sub = context ? `${context} · ${food.kcal} kcal/100g` : `${food.kcal} kcal/100g`;
  return `
    <div class="result-row" data-esm-pick-id="${food.id}">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(food.name)}</div><div class="result-sub">${sub}</div></div>
    </div>
  `;
}
function ftOpenAddIngredientToSavedMeal(mealId){
  ftOpenOverlay(`
    <div class="modal" id="ftEsmPickerModal">
      <div class="modal-head"><div class="modal-title">Zutat hinzufügen</div><button class="sheet-close" id="ftEsmPickerClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="search-wrap">
          <input class="search-input" id="ftEsmPickerInput" placeholder="Lebensmittel suchen …" autocomplete="off">
        </div>
        <div id="ftEsmPickerResults"></div>
      </div>
    </div>
  `, {type:'modal'});
  // "X" führt zurück zur Zutatenliste statt das komplette Sheet zu schließen — das
  // einlagige Overlay-System (siehe Kommentar in ftRenderEsmItemsList()) hat die
  // Zutaten-Ansicht beim Öffnen des Pickers bereits ersetzt, ftCloseOverlay() allein würde
  // also den gesamten Bearbeiten-Dialog verlassen statt nur den Picker.
  document.getElementById('ftEsmPickerClose').onclick = () => ftOpenEditSavedMealSheet(mealId);
  const input = document.getElementById('ftEsmPickerInput');
  const resultsBox = document.getElementById('ftEsmPickerResults');
  function wirePicker(){
    resultsBox.querySelectorAll('[data-esm-pick-id]').forEach(row => {
      row.onclick = () => {
        const food = ftGetFoodById(row.dataset.esmPickId);
        if(!food) return;
        ftOpenQuantityModal(food, null, {
          onSave: (amountG, mode, pieceCount) => {
            const sm = ftSavedMeals.find(m=>m.id===mealId);
            if(!sm) return;
            ftPersistOffFoodIfNeeded(food);
            sm.items.push({ sourceFoodId: food.id, amountG: Math.round(amountG), unitMode: mode, pieceCount });
            ftSave('savedMeals', ftSavedMeals);
          },
        });
        const check = setInterval(() => {
          if(!document.getElementById('ftQtyModal')){
            clearInterval(check);
            ftOpenEditSavedMealSheet(mealId); // ersetzt den Picker direkt durch die aktualisierte Zutatenliste
          }
        }, 150);
      };
    });
  }
  ftWireOnlinePicker(input, resultsBox, q => {
    const { recent, custom, saved, base } = ftSearchLocal(q);
    let html = '';
    if(recent.length) html += `<div class="ft-section-label">Zuletzt gegessen</div>` + recent.map(ftEsmPickerRowHTML).join('');
    if(custom.length) html += `<div class="ft-section-label">Eigene Lebensmittel</div>` + custom.map(ftEsmPickerRowHTML).join('');
    if(saved.length) html += `<div class="ft-section-label">Bereits genutzt (offline)</div>` + saved.map(ftEsmPickerRowHTML).join('');
    if(base.length) html += `<div class="ft-section-label">Basisliste</div>` + base.map(ftEsmPickerRowHTML).join('');
    return html;
  }, ftEsmPickerRowHTML, wirePicker);
}

function ftFmtDateGerman(iso){
  return ftParseISO(iso).toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit', year:'numeric'});
}

/* ============ Tages-Snapshot als PDF ============
   Fasst Mahlzeiten (aktuell angezeigter Tag, ftCurrentDate) UND an diesem Kalendertag
   protokollierte Trainingseinheiten (globales sessions-Array, siehe 05-calendar.js/
   openDayTrainingPopup() für dasselbe Filter-Muster: Vergleich über
   getFullYear()/getMonth()/getDate(), da session.date ein voller Zeitstempel ist) in einem
   einzigen PDF zusammen — gedacht zum manuellen Ablegen/Hochladen in andere Gesundheits-Apps
   (z. B. Google Health), die selbst keinen direkten Zugriff auf diese App haben. Nutzt bewusst
   dieselben jsPDF-Bauhelfer (pdfCardBox, pdfSafeText, ensureJsPdfLoaded, downloadBlob) wie die
   bestehenden Trainings-PDFs (12-session-summary.js), damit Optik und Robustheit (WinAnsi-
   Zeichensatz, Lazy-Load) konsistent bleiben.
   HINWEIS: Google Health Connect selbst nimmt keine PDFs als strukturierte Messwerte an — die
   Datei eignet sich zum Anhängen an einen Tagebucheintrag / manuellen Abgleich, nicht als
   automatischer Datenimport. */
function ftSessionsOnDay(iso){
  const target = ftParseISO(iso);
  return (typeof sessions !== 'undefined' ? sessions : []).filter(s => {
    const sd = new Date(s.date);
    return sd.getFullYear() === target.getFullYear() && sd.getMonth() === target.getMonth() && sd.getDate() === target.getDate();
  });
}
function ftEntryQtyText(e){
  if (e.kind === 'manual') return e.amountG ? `ca. ${formatGermanNumber(e.amountG)} g` : 'manuell';
  return e.unitMode === 'piece' ? `${ftFormatNum(e.pieceCount)} × ${e.pieceLabel}` : `${formatGermanNumber(e.amountG)} g`;
}
async function ftExportDaySnapshotPdf(){
  const iso = ftCurrentDate;
  await ensureJsPdfLoaded();
  if (!window.jspdf || !window.jspdf.jsPDF){ ftToast('PDF-Erstellung nicht verfügbar'); return; }
  if (typeof ensureSessionsFullyLoaded === 'function') await ensureSessionsFullyLoaded();
  downloadBlob(rpBuildFoodDayPdf(iso), `Tagesbericht-${iso}.pdf`);
  ftToast('PDF erstellt');
}

// Essenstracker-Nutzdaten als reines Objekt (ohne Hüllen-Metadaten wie version/exportedAt) —
// von ZWEI Stellen genutzt, damit beide exakt dasselbe Format schreiben/lesen:
// 1. ftExportData() unten (eigenständiger Essenstracker-Export in den Essenstracker-
//    Einstellungen, weiterhin separat möglich).
// 2. Der allgemeine "Exportieren"-Button in den Trainings-Einstellungen (renderSettings(),
//    10-plan-settings.js) sowie exportAllDataToFile() (04-utils.js) — betten das Ergebnis
//    hier als "food"-Feld in ihr gemeinsames Backup ein, damit EIN Export/Import beides
//    abdeckt, ohne dass an zwei Stellen leicht unterschiedliche Kopien der Feldliste gepflegt
//    werden müssen.
