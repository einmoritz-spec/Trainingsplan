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

// Startseite im Stil „Weich": Begrüßung, Wochenleiste, großer Startknopf (+ = freies
// Training), drei Einstiege und die letzten Einheiten. Verlauf/Mahlzeiten-Akkordeons der
// klassischen Startseite entfallen hier bewusst (Einstiege stattdessen über die Kacheln).
function softHomeHTML({ backupReminderHTML, foodOn }){
  const recent = sessions.slice().reverse().slice(0, 3);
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
        <button class="soft-cta-main" id="btnStart">${softIcon('play', 15)}<span>Training starten</span></button>
        <button class="soft-round-btn soft-cta-side" id="btnSoftFree" aria-label="Freies Training">${softIcon('plus', 20)}</button>
      </div>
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
  const vol = s.entries.reduce((a, e) => a + e.sets.reduce((b, st) => b + (parseFloat(st.weight) || 0) * (parseFloat(st.reps) || 0), 0), 0);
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
// Zifferblatt wie in den Mockups: vertiefte Scheibe, feiner Ring, orangener Bogen bis zum Ziel.
function softDialHTML(size, frac, center, sub){
  const c = size / 2, R = size * 0.36, f = Math.max(0, Math.min(1, frac || 0));
  const pt = a => [c + R * Math.cos(a * Math.PI / 180), c + R * Math.sin(a * Math.PI / 180)];
  const [x0, y0] = pt(-90), [x1, y1] = pt(-90 + 359.9 * f);
  let ticks = '';
  [0, 90, 180, 270].forEach(a => {
    const q = r => [c + r * Math.cos(a * Math.PI / 180), c + r * Math.sin(a * Math.PI / 180)];
    const [ax, ay] = q(R - 8), [bx, by] = q(R + 8);
    ticks += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="var(--muted)" stroke-width="1.3"/>`;
  });
  const arc = f > 0 ? `<path d="M${x0} ${y0} A${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${x1} ${y1}" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" class="soft-dial-arc" style="--len:${(2 * Math.PI * R * f).toFixed(1)}"/><circle cx="${x1}" cy="${y1}" r="4.5" fill="var(--accent)"/>` : '';
  return `<div class="soft-dial" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="var(--border)" stroke-width="1.2"/>${ticks}${arc}</svg>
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
    const vals = typeof ftMicroInclSupp !== 'undefined' && ftMicroInclSupp ? t.vals : t.food;
    const rows = FT_MICRO_DEFS.filter(d => d.kind !== 'limit')
      .map(d => ({ d, st: ftMicroStatus(d, vals[FT_MICRO_IDX[d.k]]) }))
      .sort((a, b) => a.st.pct - b.st.pct).slice(0, 4);
    return `
      <div class="soft-card soft-mic-day">
        <button class="soft-mic-head" type="button" data-soft-micro-all><div><div class="soft-row-title">Vitamine &amp; Mineralstoffe</div><div class="soft-row-sub">heute · größte Lücken</div></div>${softIcon('right', 16)}</button>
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
