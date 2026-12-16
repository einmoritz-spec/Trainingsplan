/* ---------------------------------------------------
   04b-cardio.js — Kardio: Schätzungen (Strecke, Schritte, Höhenmeter, kcal) und Stoppuhr
   ---------------------------------------------------
   Läuft nach 04-utils.js. Zentrale Stelle für ALLES, was aus einem Kardio-Satz (Dauer +
   Gerätewerte wie Tempo/Neigung/Strecke/Stufen) abgeleitet wird — Satzzeile im Training,
   Stoppuhr, Zusammenfassung, PDF, Kalender, Statistik und kcal-Schätzung lesen alle hier.

   Rechenmodelle (pro Kilogramm, daher mit dem Körpergewicht am Tag der Einheit multipliziert):
   • Laufband, Gehen (< 7,5 km/h): LCDA-Gehgleichung (Looney et al., Med Sci Sports Exerc 2019):
     W/kg = 1,44 + 1,94·S^0,43 + 0,24·S^4 (S in m/s, brutto inkl. Ruheumsatz) — genauer als die
     ACSM-Gehgleichung, die bei zügigem Gehen deutlich zu wenig ausgibt. Neigung kommt als
     ACSM-Vertikalanteil dazu (1,8 ml O₂/kg je Meter Höhe).
   • Laufband, Laufen (ab 7,5 km/h): ACSM-Laufgleichung VO₂ = 0,2·v + 0,9·v·Steigung + 3,5
     (v in m/min).
   • Fahrrad mit Strecke: Leistung aus der Geschwindigkeit (Luft- + Rollwiderstand), dann
     ACSM-Beinergometer VO₂ = 1,8·(Watt·6,12)/kg + 7.
   • Rudern mit Strecke: Concept2-Formeln — Watt = 2,8 / (s/m)³, kcal/h = 4·0,8604·Watt + Ruhe-
     anteil, der Ruheanteil auf das eigene Körpergewicht umgerechnet (Concept2: +1,714 kcal/h je lb).
   • Stairmaster: Steigrate aus eingetragenen Stufen oder aus der Stufe (Level 1 ≈ 24, Level 20
     ≈ 162 Stufen/min), 20 cm Stufenhöhe, Hubarbeit bei ~20 % Wirkungsgrad — liegt bei ~60
     Stufen/min genau auf dem Compendium-Wert für Stepmill (9,3 MET).
   • Alles ohne messbare Intensität (Crosstrainer, Fahrrad/Rudern ohne Strecke, eigene Geräte):
     MET-Spanne aus dem 2024 Adult Compendium (moderat → intensiv), per RPE verschoben; ohne
     RPE der moderate bzw. allgemeine Compendium-Wert.
   Schritte: Gehen über die Schrittlänge (0,415 × Größe bei Männern, 0,413 × Größe bei Frauen,
   leicht tempoabhängig), Laufen über die Schrittfrequenz (steigt mit dem Tempo, sinkt mit der
   Größe), Crosstrainer 120–150 Schritte/min je nach Intensität, Stairmaster = Stufen.
   Crosstrainer-Strecke = Schritte × eigene Gehschrittlänge (so rechnen auch Schrittzähler).
--------------------------------------------------- */

// MET-Spannen je Gerät (2024 Adult Compendium): low = moderat (RPE 6), high = intensiv
// (RPE 10), def = ohne RPE-Angabe. Als Funktion statt Konstante, damit cardioEstimate() samt
// Tabelle isoliert testbar bleibt (siehe tests/extract.js).
function cardioMetProfile(machine){
  switch (machine){
    case 'laufband':    return { low: 4.5, def: 7.0, high: 11.0 };
    case 'stepper':     return { low: 5.0, def: 5.0, high: 9.0 };   // Crosstrainer: 02048 moderat 5,0 · 02049 intensiv 9,0
    case 'fahrrad':     return { low: 5.8, def: 6.8, high: 10.3 };  // Ergometer: 01218 70–80 W 5,8 · 01200 allgemein 6,8 · 151–199 W 10,3
    case 'rudern':      return { low: 5.0, def: 7.0, high: 11.0 };  // 02071 < 100 W 5,0 · 02073 150–199 W 11,0
    case 'stairmaster': return { low: 6.8, def: 9.3, high: 12.0 };  // 17131 Treppensteigen 6,8 · 02065 Stepmill 9,3
    default:            return { low: 5.0, def: 6.0, high: 9.0 };
  }
}

// Reine Rechenfunktion: machine = Geräteschlüssel ('laufband' | 'stepper' | 'fahrrad' |
// 'rudern' | 'stairmaster' | sonst eigenes Gerät), set = Satzwerte (speed, incline,
// distance in m, steps, resistance), seconds = Dauer, body = { weightKg, heightCm, sex, rpe,
// factor }. Gibt immer ein Objekt zurück; nicht bestimmbare Werte bleiben null.
function cardioEstimate(machine, set, seconds, body){
  const s = set || {};
  const b = body || {};
  const sec = Number(seconds) > 0 ? Number(seconds) : 0;
  const num = v => (typeof v === 'number' && isFinite(v) && v > 0) ? v : null;
  const female = b.sex === 'female';
  const heightM = ((b.heightCm > 120 && b.heightCm < 230) ? b.heightCm : (female ? 165 : 178)) / 100;
  const weight = num(b.weightKg);
  const out = {
    seconds: sec, distanceKm: null, distanceSource: null, steps: null, climbM: null,
    speedKmh: null, pace500: null, watts: null, met: null, metSource: null, kcal: null
  };
  if (!sec) return out;
  const min = sec / 60;
  const P = cardioMetProfile(machine);
  const rpe = num(b.rpe);
  const metFromRpe = () => {
    if (rpe == null) return { met: P.def, src: 'default' };
    const t = Math.max(0, Math.min(1, (rpe - 6) / 4));
    return { met: P.low + t * (P.high - P.low), src: 'rpe' };
  };
  // Gehschrittlänge in m — 0,415/0,413 × Größe gilt für normales Gehtempo (~5 km/h), langsamer
  // werden die Schritte etwas kürzer, schneller etwas länger.
  const walkStepM = (kmh) => {
    const v = Math.max(2, Math.min(7.5, kmh || 5));
    return (female ? 0.413 : 0.415) * heightM * (0.8 + 0.04 * v);
  };
  let met = null, src = null;

  if (machine === 'laufband'){
    const v = num(s.speed);
    const grade = Math.max(0, Math.min(40, Number(s.incline) || 0)) / 100;
    if (v){
      out.speedKmh = v;
      out.distanceKm = v * sec / 3600;
      out.distanceSource = 'speed';
      const mPerMin = v * 1000 / 60;
      if (v < 7.5){
        const S = v / 3.6;
        const wPerKg = 1.44 + 1.94 * Math.pow(S, 0.43) + 0.24 * Math.pow(S, 4);
        const vo2 = wPerKg * 60 / 20.1 + 1.8 * mPerMin * grade;
        met = vo2 / 3.5;
        out.steps = out.distanceKm * 1000 / walkStepM(v);
      } else {
        met = (0.2 * mPerMin + 0.9 * mPerMin * grade + 3.5) / 3.5;
        const cadence = Math.max(140, Math.min(200, (155 + 2.5 * (v - 9)) * Math.sqrt(1.78 / heightM)));
        out.steps = cadence * min;
      }
      src = 'measured';
    }
  } else if (machine === 'fahrrad'){
    const d = num(s.distance);
    if (d){
      out.distanceKm = d / 1000;
      out.distanceSource = 'measured';
      const vms = d / sec;
      out.speedKmh = vms * 3.6;
      const mass = (weight || 75) + 10;
      const watts = Math.min(450, 0.5 * 1.225 * 0.4 * Math.pow(vms, 3) + 0.005 * mass * 9.81 * vms);
      out.watts = watts;
      met = (1.8 * watts * 6.12 / (weight || 75) + 7) / 3.5;
      src = 'measured';
    }
  } else if (machine === 'rudern'){
    const d = num(s.distance);
    if (d){
      out.distanceKm = d / 1000;
      out.distanceSource = 'measured';
      const pace = sec / d; // s/m
      out.pace500 = pace * 500;
      out.speedKmh = d / sec * 3.6;
      const watts = Math.min(600, 2.8 / Math.pow(pace, 3));
      out.watts = watts;
      const kcalPerHour = 4 * 0.8604 * watts + 1.714 * 2.20462 * (weight || 79.5);
      met = kcalPerHour / (weight || 79.5);
      src = 'measured';
    }
  } else if (machine === 'stairmaster'){
    const steps = num(s.steps);
    const level = num(s.speed);
    let rate = null;
    if (steps){ out.steps = steps; rate = steps / min; }
    else if (level){ rate = Math.min(200, 24 + (Math.min(level, 25) - 1) * (138 / 19)); out.steps = rate * min; }
    if (rate){
      out.climbM = out.steps * 0.2;
      met = Math.min(18, 1 + (9.81 * 0.2 * rate / 60 / 0.2) / 1.1725);
      src = 'measured';
    }
  }

  if (met == null){
    const r = metFromRpe();
    met = r.met; src = r.src;
  }
  if (machine === 'stepper'){
    const t = Math.max(0, Math.min(1, (met - P.low) / ((P.high - P.low) || 1)));
    out.steps = (120 + 30 * t) * min;
    out.distanceKm = out.steps * walkStepM(5) / 1000;
    out.distanceSource = 'estimated';
  }
  out.met = met;
  out.metSource = src;
  if (weight){
    const factor = src === 'measured' ? 1 : (num(b.factor) || 1);
    out.kcal = met * 3.5 * weight / 200 * min * factor;
  }
  return out;
}

/* ---------- Anbindung an den App-Zustand (plan) ---------- */

function cardioMachineKey(planEx){
  if (!planEx || !planEx.cardioMachine) return null;
  return CARDIO_MACHINES[planEx.cardioMachine] ? planEx.cardioMachine : 'custom';
}
// Körpergewicht am Tag einer Einheit: letzter Eintrag im Gewichtsverlauf bis zu diesem Tag
// (liegt die Einheit vor dem ersten Eintrag, der früheste), sonst das aktuelle Körpergewicht.
function bodyWeightOnDate(dateIso){
  const log = (plan && Array.isArray(plan.bodyWeightLog)) ? plan.bodyWeightLog.filter(e => e && typeof e.weight === 'number' && e.weight > 0) : [];
  if (dateIso && log.length){
    const t = new Date(dateIso).getTime() + 86400000;
    let before = null, first = null;
    log.forEach(e => {
      const et = new Date(e.date).getTime();
      if (!isFinite(et)) return;
      if (et <= t && (!before || et > before.t)) before = { t: et, w: e.weight };
      if (!first || et < first.t) first = { t: et, w: e.weight };
    });
    if (before) return before.w;
    if (first) return first.w;
  }
  return (plan && plan.bodyWeight) || null;
}
function cardioBody(dateIso, rpe){
  const w = bodyWeightOnDate(dateIso);
  return {
    weightKg: w, heightCm: plan.bodyHeightCm || null, sex: plan.bodySex || null, rpe: rpe ?? null,
    factor: w ? bodyCompositionKcalFactor(w, plan.bodyHeightCm, plan.bodySex) : 1
  };
}
function cardioEntryRpe(entry){
  if (!rpeEnabled() || !entry) return null;
  return avgRpeForSessions([{ entries: [entry] }]);
}
// Schätzung für EINEN Satz; seconds optional (z. B. laufende Stoppuhr), sonst set.seconds.
function cardioSetMetrics(planEx, set, opts){
  const key = cardioMachineKey(planEx);
  if (!key || !set) return null;
  const o = opts || {};
  const seconds = o.seconds != null ? o.seconds : set.seconds;
  const rpe = (rpeEnabled() && typeof set.rpe === 'number') ? set.rpe : (o.rpe ?? null);
  return cardioEstimate(key, set, seconds, cardioBody(o.date, rpe));
}
// Summe über alle Sätze einer Übung (Kardio hat normalerweise genau einen). fallbackSeconds:
// Dauer, falls kein Satz eine eigene Zeit hat (alte Einheiten) — Gerätewerte kommen dann aus
// dem ersten Satz.
function cardioEntryMetrics(entry, planEx, dateIso, opts){
  const o = opts || {};
  if (!cardioMachineKey(planEx) || !entry) return null;
  const rpe = cardioEntryRpe(entry);
  let sets = (entry.sets || []).filter(st => st && st.seconds > 0);
  if (!sets.length && o.fallbackSeconds > 0) sets = [{ ...((entry.sets || [])[0] || {}), seconds: o.fallbackSeconds }];
  const sum = { seconds: 0, distanceKm: null, steps: null, climbM: null, kcal: null, distanceMeasured: false, sets: [] };
  sets.forEach(st => {
    const m = cardioSetMetrics(planEx, st, { date: dateIso, rpe });
    if (!m) return;
    sum.sets.push(m);
    sum.seconds += m.seconds;
    if (m.distanceKm != null){ sum.distanceKm = (sum.distanceKm || 0) + m.distanceKm; if (m.distanceSource === 'measured') sum.distanceMeasured = true; }
    if (m.steps != null) sum.steps = (sum.steps || 0) + m.steps;
    if (m.climbM != null) sum.climbM = (sum.climbM || 0) + m.climbM;
    if (m.kcal != null) sum.kcal = (sum.kcal || 0) + m.kcal;
  });
  return sum;
}
function cardioEntrySeconds(entry){
  return (entry && entry.sets || []).reduce((a, st) => a + (st && st.seconds > 0 ? st.seconds : 0), 0);
}
// kcal nur zeigen, wenn die Schätzung eingeschaltet und ein Körpergewicht hinterlegt ist.
function cardioKcalShown(){
  return kcalEstimateEnabled() && !!(plan && plan.bodyWeight);
}

/* ---------- Formatierung ---------- */

function fmtCardioKm(km){
  if (km == null || !(km > 0)) return '';
  if (km < 1) return `${Math.round(km * 1000).toLocaleString('de-DE')}\u00a0m`;
  return `${km.toLocaleString('de-DE', { minimumFractionDigits: km < 10 ? 2 : 1, maximumFractionDigits: km < 10 ? 2 : 1 })}\u00a0km`;
}
function fmtCardioSteps(n){
  if (n == null || !(n > 0)) return '';
  return Math.round(n / 10) * 10 >= 1000 ? (Math.round(n / 10) * 10).toLocaleString('de-DE') : String(Math.round(n));
}
function fmtPace500(sec){
  if (!(sec > 0)) return '';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /500 m`;
}
// Geschätzte Zusatzwerte als kurze Teile — ohne kcal (die stehen gesondert, s. cardioLiveHTML).
// distanceKm nur mit "≈", wenn sie nicht direkt eingetragen wurde (die steht dann schon als
// "Strecke" in den Gerätefeldern).
function cardioDerivedParts(m, opts){
  if (!m) return [];
  const o = opts || {};
  const parts = [];
  if (m.pace500) parts.push(fmtPace500(m.pace500).replace(' /500 m', '\u00a0/500\u00a0m'));
  if (m.distanceKm != null && (o.includeMeasured || m.distanceSource !== 'measured')) parts.push(`≈\u00a0${fmtCardioKm(m.distanceKm)}`);
  if (m.steps != null && m.steps > 0) parts.push(`≈\u00a0${fmtCardioSteps(m.steps)}\u00a0${m.climbM ? 'Stufen' : 'Schritte'}`);
  if (m.climbM != null && m.climbM > 0) parts.push(`≈\u00a0${Math.round(m.climbM).toLocaleString('de-DE')}\u00a0Hm`);
  return parts;
}
// Live-Zeile unter einem Kardio-Satz (Training): direkt abgeleitete Werte (Rudern: Pace, Fahrrad:
// Ø-Tempo) ohne "≈", danach die Schätzungen Strecke · Schritte/Stufen · Hm · kcal. Eine selbst
// eingetragene Strecke steht schon im Feld und wird nicht wiederholt.
function cardioLiveHTML(m){
  if (!m || !m.seconds) return '';
  const exact = [], approx = [];
  if (m.pace500) exact.push(`<span><b>${fmtPace500(m.pace500).replace(' /500 m', '')}</b> /500 m</span>`);
  else if (m.distanceSource === 'measured' && m.speedKmh) exact.push(`<span><b>${m.speedKmh.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</b> km/h</span>`);
  if (m.distanceKm != null && m.distanceSource !== 'measured') approx.push(`<span><b>${fmtCardioKm(m.distanceKm)}</b></span>`);
  if (m.steps) approx.push(`<span><b>${fmtCardioSteps(m.steps)}</b> ${m.climbM ? 'Stufen' : 'Schritte'}</span>`);
  if (m.climbM) approx.push(`<span><b>${Math.round(m.climbM).toLocaleString('de-DE')}</b> Hm</span>`);
  if (m.kcal != null && cardioKcalShown()) approx.push(`<span><b>${Math.round(m.kcal).toLocaleString('de-DE')}</b> kcal</span>`);
  return exact.join('') + (approx.length ? `<span class="cardio-live-approx">≈</span>${approx.join('')}` : '');
}

/* ---------- Dauer-Eingabe Std : Min : Sek ----------
   Kardio-Zeiten werden in Stunden, Minuten und Sekunden eingegeben (vorher nur Min : Sek bzw.
   reine Sekunden — "1:05" war dadurch schnell 1 Minute statt 1 Stunde). withHours = false für
   kurze Zeit-Übungen (Plank): dann nur Min : Sek. Überlaufende Werte (z. B. 90 Min) werden beim
   Lesen einfach mitgerechnet und beim nächsten Anzeigen sauber als 1:30:00 dargestellt. */
function durationFieldsHTML(seconds, withHours){
  const has = seconds != null && seconds !== '';
  const sec = has ? Math.max(0, Math.round(Number(seconds))) : 0;
  const h = Math.floor(sec / 3600), m = withHours ? Math.floor((sec % 3600) / 60) : Math.floor(sec / 60), s = sec % 60;
  const inp = (key, ph, val, max) => `<input type="number" inputmode="numeric" enterkeyhint="done" placeholder="${ph}" min="0"${max ? ` max="${max}"` : ''} value="${has ? val : ''}" data-mmss="${key}" aria-label="${ph}">`;
  const sep = '<span class="set-mmss-sep">:</span>';
  return `<div class="set-mmss${withHours ? ' set-hms' : ''}">${withHours ? inp('h', 'Std', h) + sep : ''}${inp('min', 'Min', withHours ? String(m).padStart(2, '0') : m)}${sep}${inp('sec', 'Sek', String(s).padStart(2, '0'), 59)}</div>`;
}
// Liest die Felder aus durationFieldsHTML() (beliebiger Container) → Sekunden oder null (alle leer).
function readDurationFields(container){
  if (!container) return null;
  const els = ['h', 'min', 'sec'].map(k => container.querySelector(`[data-mmss="${k}"]`));
  if (els.every(el => !el || el.value === '')) return null;
  const v = el => (el && el.value !== '' ? Math.max(0, Number(el.value) || 0) : 0);
  return Math.round(v(els[0]) * 3600 + v(els[1]) * 60 + v(els[2]));
}

/* ---------------------------------------------------
   KARDIO-STOPPUHR
   ---------------------------------------------------
   Anders als die Plank-Stoppuhr (openPlankTimerOverlay: antippen = stoppen) läuft die Kardio-
   Stoppuhr über längere Zeit: Pause/Weiter + Fertig statt "irgendwo tippen" (ein versehent-
   liches Berühren in der Tasche stoppt nichts), und der Zustand liegt AM SATZ (set.sw) im
   aktiven Training — er übersteht damit Zurück-Taste, Bildschirmsperre, App-Wechsel und sogar
   ein Neuladen. Zurück/✕ verkleinert nur; in der Satzzeile läuft die Zeit sichtbar weiter.
   set.sw = { start: ms | null (null = pausiert), acc: ms bisher, tw: { feld: { sum, ms, cur, since } } }
   tw: Wird Tempo/Neigung/… WÄHREND die Uhr läuft geändert, zählt am Ende der zeitgewichtete
   Mittelwert (10 min 8 km/h + 20 min 10 km/h → Ø 9,3 km/h) statt nur des letzten Werts.
--------------------------------------------------- */
let cardioSwTicker = null;

function cardioSwElapsedMs(sw, now){
  if (!sw) return 0;
  return (sw.acc || 0) + (sw.start ? Math.max(0, (now || Date.now()) - sw.start) : 0);
}
function cardioSwRunning(set){ return !!(set && set.sw && set.sw.start); }
// Zeitgewicht der aktuell gültigen Feldwerte bis "jetzt" einbuchen (bei Pause, Feldänderung, Ende).
function cardioSwBookFields(set, now){
  const sw = set && set.sw;
  if (!sw || !sw.tw) return;
  const t = now || Date.now();
  Object.values(sw.tw).forEach(f => {
    if (sw.start && f.cur != null && f.since){ const d = Math.max(0, t - f.since); f.sum += f.cur * d; f.ms += d; }
    f.since = sw.start ? t : null;
  });
}
function cardioSwStart(set, fields){
  const now = Date.now();
  if (!set.sw){
    set.sw = { start: now, acc: 0, tw: {} };
    (fields || []).forEach(f => { set.sw.tw[f.key] = { sum: 0, ms: 0, cur: typeof set[f.key] === 'number' ? set[f.key] : null, since: now }; });
  } else if (!set.sw.start){
    set.sw.start = now;
    Object.values(set.sw.tw || {}).forEach(f => { f.since = now; });
  }
}
function cardioSwPause(set){
  if (!cardioSwRunning(set)) return;
  const now = Date.now();
  cardioSwBookFields(set, now);
  set.sw.acc = cardioSwElapsedMs(set.sw, now);
  set.sw.start = null;
  Object.values(set.sw.tw || {}).forEach(f => { f.since = null; });
}
function cardioSwFieldChanged(set, key, value){
  if (!set || !set.sw || !set.sw.tw || !set.sw.tw[key]) return;
  cardioSwBookFields(set, Date.now());
  set.sw.tw[key].cur = (typeof value === 'number' && isFinite(value)) ? value : null;
}
// Beendet die Stoppuhr: Sekunden + zeitgewichtete Mittelwerte in den Satz schreiben, sw entfernen.
function cardioSwFinish(set, fieldsCfg){
  if (!set || !set.sw) return 0;
  const now = Date.now();
  cardioSwBookFields(set, now);
  const sec = Math.round(cardioSwElapsedMs(set.sw, now) / 1000);
  Object.entries(set.sw.tw || {}).forEach(([key, f]) => {
    if (!(f.ms > 0)) return;
    const cfg = (fieldsCfg || []).find(c => c.key === key);
    const step = cfg && cfg.step ? cfg.step : 0.1;
    const avg = f.sum / f.ms;
    set[key] = Math.round(avg / step) * step;
    set[key] = Math.round(set[key] * 100) / 100;
  });
  delete set.sw;
  if (sec > 0) set.seconds = sec;
  return sec;
}
// Beim Trainingsende: noch laufende/pausierte Stoppuhren übernehmen statt verwerfen.
function finalizeCardioStopwatches(activeSession){
  if (!activeSession || !Array.isArray(activeSession.entries)) return;
  activeSession.entries.forEach(e => {
    const planEx = plan.exercises.find(x => x.id === e.exerciseId);
    (e.sets || []).forEach(st => {
      if (!st || !st.sw) return;
      const sec = cardioSwFinish(st, cardioFieldsFor(planEx));
      if (sec > 0) st.done = true;
    });
  });
}

function cardioSwEnsureTicker(){
  if (cardioSwTicker) return;
  cardioSwTicker = setInterval(cardioSwTick, 500);
}
function cardioSwTick(){
  const chips = document.querySelectorAll('[data-cardio-sw]');
  const overlay = document.getElementById('cardioSwOverlay');
  if (!chips.length && !overlay){ clearInterval(cardioSwTicker); cardioSwTicker = null; return; }
  if (typeof active === 'undefined' || !active) return;
  chips.forEach(chip => {
    const [ei, si] = chip.dataset.cardioSw.split(':').map(Number);
    const set = active.entries[ei] && active.entries[ei].sets[si];
    if (!set || !set.sw) return;
    const sec = Math.floor(cardioSwElapsedMs(set.sw) / 1000);
    const t = chip.querySelector('.cardio-sw-chip-time');
    if (t) t.textContent = fmtDuration(sec);
    const live = document.getElementById(`cardioLive${si}`);
    if (live){
      const planEx = plan.exercises.find(x => x.id === active.entries[ei].exerciseId);
      const html = cardioLiveHTML(cardioSetMetrics(planEx, set, { seconds: sec, rpe: cardioEntryRpe(active.entries[ei]) }));
      if (live.innerHTML !== html) live.innerHTML = html;
    }
  });
  if (overlay && overlay._refresh) overlay._refresh();
}

// Öffnet die Kardio-Stoppuhr für active.entries[ei].sets[si]; startet sie, falls sie noch
// nicht läuft. onFinish(sec) wird nach "Fertig" aufgerufen (Satz abhaken, neu rendern).
function openCardioStopwatch(ei, si, onFinish){
  const entry = active && active.entries[ei];
  const set = entry && entry.sets[si];
  if (!set) return;
  const planEx = plan.exercises.find(x => x.id === entry.exerciseId);
  const fields = cardioFieldsFor(planEx);
  if (!set.sw) { cardioSwStart(set, fields); persistActiveSession(); }

  const existing = document.getElementById('cardioSwOverlay');
  if (existing) existing.remove();
  const overlay = document.createElement('div');
  overlay.className = 'cardio-sw-overlay';
  overlay.id = 'cardioSwOverlay';
  const machineLabel = (cardioMachineConfig(planEx && planEx.cardioMachine) || {}).label || entry.name;
  overlay.innerHTML = `
    <div class="cardio-sw-inner">
      <div class="cardio-sw-head">
        <span class="cardio-sw-label">${esc(entry.name || machineLabel)}</span>
        <button type="button" class="cardio-sw-min" id="cardioSwMin" aria-label="Verkleinern">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>
        </button>
      </div>
      <div class="cardio-sw-time" id="cardioSwTime">00:00</div>
      <div class="cardio-sw-stats" id="cardioSwStats"></div>
      ${fields.length ? `<div class="cardio-sw-fields">${fields.map(f => `
        <label class="cardio-sw-field">
          <span>${esc(f.label)}</span>
          <input type="number" inputmode="decimal" enterkeyhint="done" step="${f.step}" min="${f.min ?? 0}" ${f.max !== undefined ? `max="${f.max}"` : ''} value="${set[f.key] ?? ''}" data-swfield="${f.key}">
        </label>`).join('')}</div>` : ''}
      <div class="cardio-sw-actions">
        <button type="button" class="btn btn-ghost cardio-sw-pause" id="cardioSwPause"></button>
        <button type="button" class="btn btn-primary" id="cardioSwDone">Fertig</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  pushOverlayState(close);

  const timeEl = overlay.querySelector('#cardioSwTime');
  const statsEl = overlay.querySelector('#cardioSwStats');
  const pauseBtn = overlay.querySelector('#cardioSwPause');
  const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>';
  const PLAY_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z"></path></svg>';
  function refresh(){
    if (!set.sw) return;
    const sec = Math.floor(cardioSwElapsedMs(set.sw) / 1000);
    timeEl.textContent = fmtDuration(sec);
    overlay.classList.toggle('paused', !set.sw.start);
    const m = cardioSetMetrics(planEx, set, { seconds: sec, rpe: cardioEntryRpe(entry) });
    const cells = [];
    if (m && m.distanceKm != null) cells.push(['km', m.distanceKm < 1 ? Math.round(m.distanceKm * 1000).toLocaleString('de-DE') : m.distanceKm.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), m.distanceKm < 1 ? 'm' : 'km']);
    if (m && m.steps) cells.push(['steps', fmtCardioSteps(m.steps), m.climbM ? 'Stufen' : 'Schritte']);
    if (m && m.climbM) cells.push(['hm', Math.round(m.climbM).toLocaleString('de-DE'), 'Hm']);
    if (m && m.kcal != null && cardioKcalShown()) cells.push(['kcal', Math.round(m.kcal).toLocaleString('de-DE'), 'kcal']);
    const html = cells.map(c => `<div class="cardio-sw-stat"><b>${c[1]}</b><span>${c[2]}</span></div>`).join('');
    if (statsEl.innerHTML !== html) statsEl.innerHTML = html;
    pauseBtn.innerHTML = set.sw.start ? `${PAUSE_ICON}Pause` : `${PLAY_ICON}Weiter`;
  }
  overlay._refresh = refresh;
  refresh();
  cardioSwEnsureTicker();
  if (navigator.vibrate) navigator.vibrate(20);

  overlay.querySelectorAll('[data-swfield]').forEach(input => {
    input.onkeydown = (ev) => { if (ev.key === 'Enter'){ ev.preventDefault(); input.blur(); } };
    input.oninput = () => {
      const key = input.dataset.swfield;
      const val = input.value === '' ? null : Number(input.value);
      cardioSwFieldChanged(set, key, val);
      set[key] = val;
      refresh();
    };
    input.onchange = () => persistActiveSession();
  });
  pauseBtn.onclick = () => {
    if (set.sw.start) cardioSwPause(set); else cardioSwStart(set, fields);
    persistActiveSession();
    refresh();
  };
  let finished = false;
  overlay.querySelector('#cardioSwDone').onclick = () => {
    finished = true;
    const sec = cardioSwFinish(set, fields);
    if (navigator.vibrate) navigator.vibrate([15, 40, 15]);
    popOverlayStateIfOpen();
    remove();
    persistActiveSession();
    if (onFinish) onFinish(sec);
  };
  overlay.querySelector('#cardioSwMin').onclick = () => { popOverlayStateIfOpen(); close(); };

  function remove(){ const el = document.getElementById('cardioSwOverlay'); if (el) el.remove(); }
  // Zurück/Verkleinern: Uhr läuft weiter, Satzzeile zeigt sie (neu rendern, damit der Chip erscheint).
  function close(){
    remove();
    if (finished) return;
    persistActiveSession();
    if (typeof refreshCurrentSets === 'function') refreshCurrentSets();
  }
}
