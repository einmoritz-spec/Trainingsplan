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

// Begrüßung nach Tageszeit statt eines Namens (die App kennt keinen Nutzernamen).
function softGreeting(){
  const h = new Date().getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

// Beschriftung des Startknopfs: mit aktivem Trainings-Split steht dort direkt das nächste
// Training (z. B. „Oberkörper A starten"), sonst einfach „Training starten".
function softStartLabel(){
  try{
    const step = typeof computeNextSplitStep === 'function' ? computeNextSplitStep() : null;
    if (step && step.mode){
      const name = modeDisplayLabelHTML(step.mode);
      return `${name}${step.variant ? ' ' + step.variant : ''} starten`;
    }
  }catch(e){ /* ohne Split einfach die Standardbeschriftung */ }
  return 'Training starten';
}

// Startseite im Stil „Weich": Begrüßung, Wochenleiste, großer Startknopf (+ = freies
// Training), drei Einstiege und die letzten Einheiten. Verlauf/Mahlzeiten-Akkordeons der
// klassischen Startseite entfallen hier bewusst (Einstiege stattdessen über die Kacheln).
function softHomeHTML({ backupReminderHTML, foodOn }){
  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const recent = sessions.slice().reverse().slice(0, 3);
  const tiles = [
    ['btnProgress', 'stats', 'Statistik'],
    ['btnPlan', 'dumb', 'Übungen'],
    ...(foodOn ? [['btnFoodTracker', 'food', 'Essen']] : []),
  ];
  return `
    <div class="soft-home">
      <div class="soft-home-head">
        <div>
          <div class="soft-home-date">${today}</div>
          <h1 class="soft-home-title">${softGreeting()}</h1>
        </div>
        <button class="soft-round-btn" id="btnSettings" aria-label="Einstellungen">${softIcon('gear', 18)}</button>
      </div>
      ${backupReminderHTML}
      ${isWeekStripEnabled() ? weekStripHTML() : ''}
      <div class="soft-cta">
        <button class="soft-cta-main" id="btnStart">${softIcon('play', 15)}<span>${softStartLabel()}</span></button>
        <button class="soft-round-btn soft-cta-side" id="btnSoftFree" aria-label="Freies Training">${softIcon('plus', 20)}</button>
      </div>
      <div class="soft-tiles">
        ${tiles.map(([id, ic, label]) => `<button class="soft-tile" id="${id}">${softIcon(ic, 21)}<span>${label}</span></button>`).join('')}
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
