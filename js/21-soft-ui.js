/* ---------------------------------------------------
   Stil „Weich" — Bausteine, die nur in diesem Stil gerendert werden
   ---------------------------------------------------
   Die Optik selbst steckt in css/soft.css. Hier liegen nur die Teile, deren AUFBAU sich im
   Stil „Weich" vom klassischen Design unterscheidet (aktuell die Startseite). Alle Knöpfe
   behalten ihre bisherigen IDs, damit die Verdrahtung in renderHome() unverändert greift.
--------------------------------------------------- */

const SOFT_ICON_PATHS = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  stats: '<path d="M5 19V11M12 19V5M19 19v-5"/>',
  dumb: '<path d="M3 12h18M6.5 8v8M17.5 8v8M4 10v4M20 10v4"/>',
  food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7h3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
};
function softIcon(name, size){
  return `<svg class="soft-ic" width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" aria-hidden="true">${SOFT_ICON_PATHS[name] || ''}</svg>`;
}

// Laut Split-Rotation anstehendes Training für den Startknopf, oder null (kein Split aktiv, noch
// keine passende Einheit, keine Übungen hinterlegt) — dann führt der Knopf wie bisher zur Auswahl.
// Auch während des Tutorials null: dessen Schritt „Training starten" braucht die Auswahl.
function softNextTraining(){
  if (plan.tutorialMode) return null;
  const step = computeNextSplitStep();
  if (!step) return null;
  const list = getModeExercises(step.mode, step.variant);
  return list.length ? { ...step, list } : null;
}

// Texte und Füllstand der Kalorienkarte. goal darf fehlen (kein Ziel eingetragen).
function softKcalStatus(kcal, goal){
  const f = n => n.toLocaleString('de-DE');
  if (!goal) return { of: 'kcal', rest: '', pct: null };
  const left = Math.round(goal - kcal);
  return {
    of: `von ${f(goal)} kcal`,
    rest: left > 0 ? `noch ${f(left)}` : left < 0 ? `${f(-left)} darüber` : 'Ziel erreicht',
    pct: Math.max(0, Math.min(100, kcal / goal * 100)),
  };
}

// Inhalt der Kalorienkarte. Das Essensmodul wird erst nachgeladen (softLoadTodayFood()); bis dahin
// steht ein Platzhalter in gleicher Höhe, damit darunter nichts springt.
function softTodayFoodInnerHTML(){
  const loaded = isFoodTrackerDataLoaded();
  const kcal = loaded ? ftComputeTotals(ftTodayISO()).kcal : 0;
  const st = loaded ? softKcalStatus(kcal, ftGoals.kcal) : { of: 'kcal', rest: '', pct: 0 };
  return `
    <span class="soft-today-top"><span>Heute gegessen</span>${softIcon('right', 16)}</span>
    <span class="soft-today-nums">
      <span><b>${loaded ? kcal.toLocaleString('de-DE') : '–'}</b> ${st.of}</span>
      <span class="soft-today-rest">${st.rest}</span>
    </span>
    ${st.pct === null ? '' : `<span class="soft-bar"><i style="width:${st.pct ? Math.max(4, st.pct).toFixed(1) : 0}%"></i></span>`}`;
}
function softRefreshTodayFood(){
  const card = document.getElementById('softTodayFood');
  if (card) card.innerHTML = softTodayFoodInnerHTML();
}
// Erst nach dem ersten Zeichnen laden, damit der App-Start nicht auf das Essensmodul wartet.
function softLoadTodayFood(){
  if (!document.getElementById('softTodayFood') || isFoodTrackerDataLoaded()) return;
  setTimeout(() => ftEnsureLoaded().then(softRefreshTodayFood).catch(() => {}), 150);
}
// App bleibt oft über Nacht offen: beim Zurückkehren den Stand des neuen Tages zeigen.
document.addEventListener('visibilitychange', () => { if (!document.hidden) softRefreshTodayFood(); });

// Startseite im Stil „Weich": Wochenleiste, großer Startknopf (bei aktivem Split startet er direkt
// das anstehende Training; + = freies Training), Kalorienstand, Einstiege und die letzten Einheiten. Verlauf/Mahlzeiten-Akkordeons der
// klassischen Startseite entfallen hier bewusst (Einstiege stattdessen über die Kacheln).
function softHomeHTML({ backupReminderHTML, foodOn }){
  const recent = sessions.slice().reverse().slice(0, 3);
  const next = softNextTraining();
  // Langer eigener Name wird gekürzt, „A starten" bleibt immer lesbar.
  const startLabel = next ? `<i>${modeDisplayLabelHTML(next.mode)}</i><i> ${next.variant} starten</i>` : 'Training starten';
  const tiles = [
    ['btnProgress', 'stats', 'Statistik'],
    ['btnPlan', 'dumb', 'Übungen'],
    ...(foodOn ? [['btnFoodTracker', 'food', 'Essen']] : []),
  ];
  return `
    <div class="soft-home">
      ${backupReminderHTML}
      ${isWeekStripEnabled() ? weekStripHTML() : ''}
      <div class="soft-cta">
        <button class="soft-cta-main" id="btnStart">${softIcon('play', 15)}<span>${startLabel}</span></button>
        <button class="soft-round-btn soft-cta-side" id="btnSoftFree" aria-label="Freies Training">${softIcon('plus', 20)}</button>
      </div>
      ${next ? '<button class="soft-cta-other" id="btnSoftOther" type="button">Anderes Training wählen</button>' : ''}
      ${foodOn ? `<button class="soft-card soft-today-food" id="softTodayFood" type="button">${softTodayFoodInnerHTML()}</button>` : ''}
      <div class="soft-tiles">
        ${tiles.map(([id, ic, label]) => `<button class="soft-tile" id="${id}">${softIcon(ic, 21)}<span>${label}</span></button>`).join('')}
        <button class="soft-tile soft-tile-icon" id="btnSettings" aria-label="Einstellungen">${softIcon('gear', 21)}</button>
      </div>
      ${recent.length ? `
        <div class="soft-label">Zuletzt</div>
        <div class="soft-card soft-list">
          ${recent.map(softRecentRowHTML).join('')}
          <button class="soft-list-more" id="btnHistoryToggle" type="button">Alle Einheiten</button>
        </div>` : ''}
    </div>
  `;
}

// Wochenleiste: sieben Plätze in einer gefrästen Rinne. An Trainingstagen liegt darin eine Scheibe,
// dieselbe wie im Kalender (Monatsübersicht), auf Wunsch in der eigenen Kachelfarbe.
function softWeekDaysHTML(monday){
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const onDay = sessions.filter(s => new Date(s.date).toDateString() === d.toDateString());
    const cls = ['week-strip-day'];
    if (d.getTime() === today.getTime()) cls.push('week-strip-day-today');
    if (d > today) cls.push('week-strip-day-future');
    let style = '';
    if (onDay.length){
      cls.push('week-strip-day-on');
      const tile = currentTileColor(onDay[onDay.length - 1].mode);
      if (tile) style = `--day:${tile.hex};--day-fg:${contrastTextColor(tile.hex)};`;
    }
    return `
      <div class="${cls.join(' ')}" style="${style}">
        <div class="week-strip-label">${label}</div>
        <div class="week-cell"><span class="week-num">${d.getDate()}</span></div>
      </div>`;
  }).join('');
}

// Säulen der Statistik-Kacheln als schmale Kanäle (klassisch: dashBars() in 08d).
function softBarsHTML(vals, h){
  const max = Math.max(...vals) || 1;
  return `<div class="soft-bars" style="height:${h}px" aria-hidden="true">${
    vals.map(v => `<span><i style="height:${Math.max(6, v / max * 100).toFixed(1)}%"></i></span>`).join('')}</div>`;
}

// Kurze Dauer für Listen: „54 min" bzw. „1:05 h" statt Sekundengenauigkeit.
function softDuration(sec){
  const m = Math.round((sec || 0) / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`;
}

function softRecentRowHTML(s){
  const d = new Date(s.date);
  const day = d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const title = s.mode && s.mode !== 'frei'
    ? `${modeDisplayLabelHTML(s.mode)}${s.modeVariant ? ' ' + esc(s.modeVariant) : ''}`
    : 'Freies Training';
  const vol = sessionVolumeKg(s);
  const volTxt = vol >= 1000 ? (vol / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' t' : Math.round(vol) + ' kg';
  return `
    <div class="history-row soft-row" data-id="${s.id}" role="button" tabindex="0" style="-webkit-user-select:none; user-select:none; -webkit-touch-callout:none; touch-action:manipulation;">
      <div>
        <div class="soft-row-title">${title}</div>
        <div class="soft-row-sub">${day} · ${softDuration(s.durationSec)}${vol ? ' · ' + volTxt : ''}</div>
      </div>
      ${softIcon('right', 16)}
    </div>`;
}

/* ---------- Essenstracker (Tagesansicht) im Stil „Weich" ---------- */
// Kalorien als Ringkanal: eingelassener Ring, darin die Flüssigkeit bis zum Ziel, in der Mitte
// eine erhabene Kappe mit der Zahl. Dasselbe Prinzip wie bei allen Füllständen (css/soft.css).
function softDialHTML(size, frac, center, sub){
  const c = size / 2, W = size * 0.085, R = size * 0.4225, f = Math.max(0, Math.min(1, frac || 0));
  const len = 2 * Math.PI * R * f;
  const ring = f > 0 ? `
      <defs><linearGradient id="softDialGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--liq-3)"/><stop offset="1" stop-color="var(--liq-1)"/></linearGradient></defs>
      <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="url(#softDialGrad)" stroke-width="${W}" stroke-linecap="round" transform="rotate(-90 ${c} ${c})" class="soft-dial-arc" style="--len:${len.toFixed(1)}"/>` : '';
  return `<div class="soft-dial" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${ring}</svg>
    <div class="soft-dial-center"><div class="soft-dial-value">${center}</div><div class="soft-dial-sub">${sub}</div></div>
  </div>`;
}
function softTubeHTML(value, goal, label){
  const pct = goal ? Math.min(100, value / goal * 100) : (value ? 100 : 0);
  return `<div class="soft-tube-col">
    <div class="soft-tube"><div class="soft-tube-fill" style="height:${pct ? Math.max(12, pct) : 0}%"></div></div>
    <div class="soft-tube-val">${value} g</div><div class="soft-tube-lbl">${label}</div>
  </div>`;
}
function softFoodHeaderHTML(){
  return `
    <div class="soft-food-head">
      <button class="back-btn-icon" id="ftBackBtn" aria-label="Zurück"><img src="${ICON_BACK_ARROW}" alt=""></button>
      <div class="soft-date-pill">
        <button class="soft-round-btn soft-round-sm" id="dArrowBack" aria-label="Vortag">${ftIconChevron('left')}</button>
        <button class="soft-date-label" id="dLabel">${ftDateLabel(ftCurrentDate)}</button>
        <button class="soft-round-btn soft-round-sm" id="dArrowFwd" aria-label="Folgetag">${ftIconChevron('right')}</button>
      </div>
      <button class="soft-round-btn settings-btn" id="settingsBtn" aria-label="Einstellungen">${softIcon('gear', 18)}</button>
    </div>`;
}
function softFoodSummaryHTML(totals){
  const goal = ftGoals.kcal;
  return `
    <button class="soft-card soft-food-summary" id="ftStatsBtn" type="button" aria-label="Statistiken">
      ${softDialHTML(164, goal ? totals.kcal / goal : 0, totals.kcal.toLocaleString('de-DE'), goal ? `von ${goal.toLocaleString('de-DE')} kcal` : 'kcal heute')}
      <div class="soft-tubes">
        ${softTubeHTML(totals.p, ftGoals.p, 'Eiweiß')}
        ${softTubeHTML(totals.c, ftGoals.c, 'Kohlenh.')}
        ${softTubeHTML(totals.f, ftGoals.f, 'Fett')}
      </div>
    </button>`;
}
// Kleine Vitamin-/Mineralstoff-Karte für den Tag: die vier Nährstoffe mit der größten Lücke.
function softFoodMicroHTML(){
  try{
    if (typeof ftMicroDayTotals !== 'function') return '';
    const t = ftMicroDayTotals(ftCurrentDate);
    if (!t || !t.kcal) return '';
    const head = sub => `<button class="soft-mic-head" type="button" data-soft-micro-all><div><div class="soft-row-title">Vitamine &amp; Mineralstoffe</div><div class="soft-row-sub">${sub}</div></div>${softIcon('right', 16)}</button>`;
    // Zu wenig Nährstoffdaten: keine Lücken behaupten
    if (!ftMicroDayKnown(t)){
      const cov = Math.round(t.kcalCovered / t.kcal * 100);
      return `<div class="soft-card soft-mic-day">${head(cov ? `nur ${cov} % der Kalorien erfasst` : 'nicht erfasst')}</div>`;
    }
    const vals = typeof ftMicroInclSupp !== 'undefined' && ftMicroInclSupp ? t.vals : t.food;
    const rows = FT_MICRO_DEFS.filter(d => d.kind !== 'limit')
      .map(d => ({ d, st: ftMicroStatus(d, vals[FT_MICRO_IDX[d.k]]) }))
      .sort((a, b) => a.st.pct - b.st.pct).slice(0, 4);
    return `
      <div class="soft-card soft-mic-day">
        ${head('heute · größte Lücken')}
        <div class="soft-mic-grid">
          ${rows.map(({ d, st }) => `<button class="soft-mic-item" type="button" data-micro="${d.k}">
            <span class="soft-mic-top"><span>${d.name}</span><b class="${st.pct < 60 ? 'soft-low' : ''}">${Math.round(st.pct)} %</b></span>
            <span class="soft-bar"><i style="width:${Math.max(3, Math.min(100, st.pct)).toFixed(1)}%"></i></span>
          </button>`).join('')}
        </div>
      </div>`;
  }catch(e){ return ''; }
}
function softFoodCtaHTML(){
  return `<div class="soft-cta soft-food-cta"><button class="soft-cta-main" id="softAddFood">${softIcon('plus', 16)}<span>Lebensmittel hinzufügen</span></button></div>`;
}
function softWireFoodExtras(){
  const add = document.getElementById('softAddFood');
  if (add) add.onclick = () => goFtAddFood(ftCurrentMeal(ftCurrentDate) || 'snacks');
  document.querySelectorAll('.soft-mic-day [data-micro]').forEach(b => { b.onclick = () => goFoodMicro(b.dataset.micro); });
  const all = document.querySelector('[data-soft-micro-all]');
  if (all) all.onclick = () => goFoodStats();
}


/* ---------------------------------------------------
   Pfeile vereinheitlichen: Überall, wo die App ein ▸/▾-Zeichen als Auf-/Zuklapp-Pfeil setzt,
   bekommt das Element im Stil „Weich“ die Klasse .soft-chev und data-chev (open/closed).
   Das Zeichen selbst bleibt im DOM (klassisches Design unverändert), CSS zeichnet den Winkel.
--------------------------------------------------- */
const SOFT_CHEV_SEL = '.mg-arrow:not(.mg-arrow-chev), .sdx-chev, .ex-acc-arrow, .ft-acc-chev, .mg-meta';
function softChevrons(root){
  if (!document.documentElement.dataset || document.documentElement.dataset.style !== 'soft') return;
  (root || document).querySelectorAll(SOFT_CHEV_SEL).forEach(el => {
    if (el.childElementCount) return;
    const t = el.textContent.trim();
    if (t !== '▸' && t !== '▾') return;
    el.classList.add('soft-chev');
    el.dataset.chev = t === '▾' ? 'open' : 'closed';
  });
}
(function installSoftChevronObserver(){
  if (typeof MutationObserver === 'undefined') return;
  let queued = false;
  const run = () => { queued = false; softChevrons(document); };
  const obs = new MutationObserver(() => { if (!queued){ queued = true; requestAnimationFrame(run); } });
  const start = () => obs.observe(document.body, { childList:true, subtree:true, characterData:true });
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
