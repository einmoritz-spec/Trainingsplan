/* ---------------------------------------------------
   15f-food-supplements.js
   ---------------------------------------------------
   Essenstracker: Supplements (Nahrungsergänzungsmittel).

   - Jedes Supplement hat Nährstoffe pro Einnahme (interne Einheiten wie in
     15e-food-micros.js) und einen Einnahmeplan. Geplante Einnahmen zählen automatisch als
     genommen — man muss nur abhaken, wenn man eine ausgelassen hat (oder bei "bei Bedarf"
     eine Einnahme eintragen).
   - Plan-Versionen statt überschreiben: Ändert man den Plan oder pausiert, gilt das erst ab
     heute — vergangene Tage behalten den Plan, der damals galt.
     plan: [{ from:'YYYY-MM-DD', type:'daily'|'every'|'weekdays'|'demand'|'off', n, days:[0..6] }]
     (days: 0 = Montag)
   - Abweichungen pro Tag: ftSuppLog[iso][id] = Anzahl Einnahmen (0 = ausgelassen).
   - In die Vitamin-/Mineralstoff-Auswertung fließen sie über ftSuppDayIntake() ein.
--------------------------------------------------- */

let ftSupps = [];      // [{ id, name, dose, nut:{k:menge}, plan:[...] }]
let ftSuppLog = {};    // iso -> { id: anzahl }
let ftSuppLoaded = false;
async function ftSuppLoad(){
  if (ftSuppLoaded) return;
  ftSuppLoaded = true;
  try {
    const d = await loadJSON('food:supplements', null);
    if (d){ ftSupps = d.items || []; ftSuppLog = d.log || {}; }
  } catch(e){}
}
function ftSuppSave(){
  if (typeof ftMicroCacheClear === 'function') ftMicroCacheClear();
  return ftSave('supplements', { items: ftSupps, log: ftSuppLog });
}

// Häufige Präparate als Vorlage (Dosen wie auf typischen deutschen Packungen; 1 µg Vitamin D
// = 40 I.E.). Alles lässt sich danach frei anpassen.
const FT_SUPP_PRESETS = [
  { name:'Vitamin D3', dose:'1000 I.E.', nut:{ d:25 } },
  { name:'Vitamin D3', dose:'2000 I.E.', nut:{ d:50 } },
  { name:'Vitamin D3', dose:'20.000 I.E.', nut:{ d:500 }, plan:{ type:'every', n:7 } },
  { name:'Vitamin D3 + K2', dose:'1000 I.E. + 100 µg', nut:{ d:25, k:100 } },
  { name:'Vitamin B12', dose:'500 µg', nut:{ b12:500 } },
  { name:'Magnesium', dose:'300 mg', nut:{ mg:300 } },
  { name:'Zink', dose:'10 mg', nut:{ zn:10 } },
  { name:'Eisen', dose:'14 mg', nut:{ fe:14 } },
  { name:'Jod', dose:'100 µg', nut:{ jod:100 } },
  { name:'Selen', dose:'55 µg', nut:{ se:55 } },
  { name:'Vitamin C', dose:'500 mg', nut:{ vc:500 } },
  { name:'Calcium', dose:'500 mg', nut:{ ca:500 } },
  { name:'Kreatin', dose:'5 g', nut:{} },
];

/* ============ Plan-Logik ============ */
function ftSuppDaysBetween(a, b){ return Math.round((ftParseISO(b) - ftParseISO(a)) / 86400000); }
function ftSuppPlanAt(s, iso){
  let cur = null;
  (s.plan || []).forEach(p => { if (p.from <= iso && (!cur || p.from >= cur.from)) cur = p; });
  return cur;
}
function ftSuppScheduled(s, iso){
  const p = ftSuppPlanAt(s, iso);
  if (!p) return false;
  if (p.type === 'daily') return true;
  if (p.type === 'every') return ftSuppDaysBetween(p.from, iso) % Math.max(1, p.n || 1) === 0;
  if (p.type === 'weekdays') return (p.days || []).includes((ftParseISO(iso).getDay() + 6) % 7);
  return false;
}
// Ist das Supplement an diesem Tag überhaupt "aktiv" (geplant, bei Bedarf oder bereits geloggt)?
function ftSuppVisibleOn(s, iso){
  const p = ftSuppPlanAt(s, iso);
  const logged = ftSuppLog[iso] && ftSuppLog[iso][s.id] !== undefined;
  return logged || (p && p.type !== 'off');
}
function ftSuppCount(s, iso){
  const l = ftSuppLog[iso];
  if (l && l[s.id] !== undefined) return l[s.id];
  return ftSuppScheduled(s, iso) ? 1 : 0;
}
function ftSuppSetCount(s, iso, n){
  if (!ftSuppLog[iso]) ftSuppLog[iso] = {};
  const def = ftSuppScheduled(s, iso) ? 1 : 0;
  if (n === def) delete ftSuppLog[iso][s.id]; else ftSuppLog[iso][s.id] = n;
  if (!Object.keys(ftSuppLog[iso]).length) delete ftSuppLog[iso];
  ftSuppSave();
}
// Für die Auswertung: [{ s, count }] mit count > 0
function ftSuppDayIntake(iso){
  return ftSupps.map(s => ({ s, count: ftSuppCount(s, iso) })).filter(x => x.count > 0);
}
function ftSuppSig(iso){
  return ftSuppDayIntake(iso).map(x => x.s.id + 'x' + x.count + ':' + JSON.stringify(x.s.nut)).join(';');
}
function ftSuppPlanText(p){
  if (!p) return '';
  if (p.type === 'daily') return 'täglich';
  if (p.type === 'every') return p.n === 7 ? 'einmal pro Woche' : `alle ${p.n} Tage`;
  if (p.type === 'weekdays') return ['Mo','Di','Mi','Do','Fr','Sa','So'].filter((_, i) => (p.days || []).includes(i)).join(', ') || 'keine Tage';
  if (p.type === 'demand') return 'bei Bedarf';
  return 'pausiert';
}
function ftSuppNutText(s){
  const parts = Object.keys(s.nut || {}).filter(k => FT_MICRO_DEF[k]).map(k => {
    const d = FT_MICRO_DEF[k];
    return `${d.short} ${ftMicroFmt(s.nut[k], d.unit)}`;
  });
  return parts.join(' · ');
}

/* ============ Tagesansicht ============ */
function ftSuppDayHTML(iso){
  const list = ftSupps.filter(s => ftSuppVisibleOn(s, iso));
  if (!ftSupps.length){
    return `<div class="ft-supp"><button class="ft-supp-add-first" id="ftSuppManage" type="button">+ Supplements</button></div>`;
  }
  const chips = list.map(s => {
    const n = ftSuppCount(s, iso), planned = ftSuppScheduled(s, iso);
    const cls = n > 0 ? 'on' : planned ? 'skipped' : '';
    return `<button class="ft-supp-chip ${cls}" data-supp="${s.id}" type="button" title="${ftEscapeHTML(s.dose || '')}">
      <span class="ft-supp-check">${n > 0 ? ftIconCheck() : planned ? '' : '+'}</span>${ftEscapeHTML(s.name)}${n > 1 ? `<em>×${n}</em>` : ''}</button>`;
  }).join('');
  return `<div class="ft-supp">
    <div class="ft-supp-head"><span>Supplements</span><button class="ft-supp-gear" id="ftSuppManage" type="button" aria-label="Supplements verwalten">${ftIconGear()}</button></div>
    <div class="ft-supp-chips">${chips || '<span class="ft-supp-none">Heute nichts geplant</span>'}</div>
  </div>`;
}
function ftWireSuppDay(iso, rerender){
  const m = document.getElementById('ftSuppManage');
  if (m) m.onclick = () => ftOpenSuppManager(rerender);
  document.querySelectorAll('[data-supp]').forEach(btn => {
    const s = ftSupps.find(x => x.id === btn.dataset.supp);
    if (!s) return;
    // Tippen: genommen ↔ nicht genommen. Gedrückt halten: weitere Einnahme (×2, ×3 …).
    let timer = null, long = false;
    const start = () => { long = false; timer = setTimeout(() => { long = true; ftSuppSetCount(s, iso, ftSuppCount(s, iso) + 1); if (navigator.vibrate) navigator.vibrate(15); rerender(); }, 450); };
    const cancel = () => { clearTimeout(timer); };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.onclick = () => {
      if (long) return;
      ftSuppSetCount(s, iso, ftSuppCount(s, iso) > 0 ? 0 : 1);
      rerender();
    };
  });
}

/* ============ Verwaltung ============ */
function ftOpenSuppManager(onChange){
  const today = ftTodayISO();
  const rows = ftSupps.map(s => {
    const p = ftSuppPlanAt(s, today);
    const paused = !p || p.type === 'off';
    return `<div class="result-row${paused ? ' ft-supp-paused' : ''}">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(s.name)}${s.dose ? ` <small>${ftEscapeHTML(s.dose)}</small>` : ''}</div>
        <div class="result-sub">${ftSuppPlanText(p)}${ftSuppNutText(s) ? ' · ' + ftSuppNutText(s) : ''}</div></div>
      <button class="result-star" data-supp-edit="${s.id}" title="Bearbeiten">${ftIconPencil()}</button>
    </div>`;
  }).join('');
  ftOpenOverlay(`
    <div class="sheet" id="ftSuppSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head"><div class="sheet-title">Supplements</div><button class="sheet-close" id="ftSuppClose">${ftIconX()}</button></div>
      <div class="sheet-body">
        ${rows || ''}
        <div class="ft-supp-sub-t">${ftSupps.length ? 'Hinzufügen' : 'Vorlage wählen oder eigenes anlegen'}</div>
        <div class="ft-supp-presets">
          ${FT_SUPP_PRESETS.map((p, i) => `<button class="ft-mic-chip" data-supp-preset="${i}" type="button">${ftEscapeHTML(p.name)} <em>${ftEscapeHTML(p.dose)}</em></button>`).join('')}
          <button class="ft-mic-chip on" data-supp-preset="new" type="button">+ Eigenes</button>
        </div>
      </div>
    </div>`);
  const done = () => { if (onChange) onChange(); };
  document.getElementById('ftSuppClose').onclick = () => { ftCloseOverlay(); done(); };
  document.querySelectorAll('[data-supp-edit]').forEach(b => {
    b.onclick = () => ftOpenSuppEditor(ftSupps.find(s => s.id === b.dataset.suppEdit), null, () => { ftOpenSuppManager(onChange); done(); });
  });
  document.querySelectorAll('[data-supp-preset]').forEach(b => {
    b.onclick = () => {
      const pr = b.dataset.suppPreset === 'new' ? null : FT_SUPP_PRESETS[+b.dataset.suppPreset];
      ftOpenSuppEditor(null, pr, () => { ftOpenSuppManager(onChange); done(); });
    };
  });
}

function ftOpenSuppEditor(supp, preset, onDone){
  const isNew = !supp;
  const today = ftTodayISO();
  const src = supp || { name: preset ? preset.name : '', dose: preset ? preset.dose : '', nut: preset ? { ...preset.nut } : {} };
  const curPlan = supp ? (ftSuppPlanAt(supp, today) || { type:'daily' }) : { type: (preset && preset.plan && preset.plan.type) || 'daily', n: (preset && preset.plan && preset.plan.n) || 2, days: [] };
  const state = {
    nut: { ...src.nut },
    dUnit: 'ie',
    type: curPlan.type === 'off' ? 'daily' : curPlan.type,
    n: curPlan.n || 2,
    days: (curPlan.days || []).slice(),
    since: supp ? (supp.plan[0] && supp.plan[0].from) || today : today,
  };
  const paused = supp && (!ftSuppPlanAt(supp, today) || ftSuppPlanAt(supp, today).type === 'off');
  const nutRow = k => {
    const d = FT_MICRO_DEF[k];
    const isD = k === 'd';
    const val = state.nut[k];
    const shown = isD && state.dUnit === 'ie' ? Math.round(val * 40) : val;
    return `<div class="ft-supp-nut">
      <span>${d.name}</span>
      <input class="text-input" data-supp-nut="${k}" type="number" inputmode="decimal" step="any" value="${shown ?? ''}">
      ${isD ? `<button class="ft-supp-unit" id="ftSuppDUnit" type="button">${state.dUnit === 'ie' ? 'I.E.' : 'µg'}</button>` : `<span class="ft-supp-u">${d.unit}</span>`}
      <button class="ft-supp-x" data-supp-nut-del="${k}" type="button" aria-label="Entfernen">${ftIconX()}</button>
    </div>`;
  };
  function html(){
    const nutKeys = FT_MICRO_DEFS.map(d => d.k).filter(k => k in state.nut);
    return `
    <div class="modal" id="ftSuppEdit">
      <div class="modal-head"><div class="modal-title">${isNew ? 'Supplement' : ftEscapeHTML(src.name)}</div><button class="sheet-close" id="ftSuppEdClose">${ftIconX()}</button></div>
      <div class="modal-body ft-supp-form">
        <div class="ft-supp-2col">
          <div><div class="field-label" style="margin-top:0;">Name</div><input class="text-input" id="ftSuppName" value="${ftEscapeHTML(src.name)}" placeholder="z. B. Vitamin D3"></div>
          <div><div class="field-label" style="margin-top:0;">Dosis</div><input class="text-input" id="ftSuppDose" value="${ftEscapeHTML(src.dose || '')}" placeholder="z. B. 1 Kapsel"></div>
        </div>
        <div class="field-label">Pro Einnahme</div>
        ${nutKeys.map(nutRow).join('')}
        <div class="ft-supp-addnut">${FT_MICRO_DEFS.filter(d => !(d.k in state.nut)).map(d => `<button class="ft-supp-nutchip" data-supp-nut-add="${d.k}" type="button">+ ${d.short}</button>`).join('')}</div>
        <div class="field-label">Einnahme</div>
        <div class="ft-supp-types">
          ${[['daily','Täglich'],['every','Alle … Tage'],['weekdays','Wochentage'],['demand','Bei Bedarf']].map(([t, l]) => `<button class="ft-mic-chip${state.type === t ? ' on' : ''}" data-supp-type="${t}" type="button">${l}</button>`).join('')}
        </div>
        ${state.type === 'every' ? `<div class="ft-supp-every">alle <input class="text-input" id="ftSuppN" type="number" inputmode="numeric" min="2" value="${state.n}"> Tage</div>` : ''}
        ${state.type === 'weekdays' ? `<div class="ft-supp-days">${['Mo','Di','Mi','Do','Fr','Sa','So'].map((l, i) => `<button class="ft-mic-chip${state.days.includes(i) ? ' on' : ''}" data-supp-day="${i}" type="button">${l}</button>`).join('')}</div>` : ''}
        ${state.type !== 'demand' ? `<div class="ft-supp-since"><span>${state.type === 'every' ? 'Erste Einnahme' : 'Seit'}</span><input class="text-input" id="ftSuppSince" type="date" value="${state.since}"></div>` : ''}
        <button class="ft-btn-primary" id="ftSuppSave" style="margin-top:14px;">Speichern</button>
        ${!isNew ? `<div class="ft-supp-2col" style="margin-top:6px;">
          <button class="ft-btn-ghost" id="ftSuppPause">${paused ? 'Fortsetzen' : 'Pausieren'}</button>
          <button class="ft-btn-ghost" id="ftSuppDel" style="color:var(--danger); border-color:var(--danger)">Löschen</button>
        </div>` : ''}
      </div>
    </div>`;
  }
  // Eingaben vor jedem Neuaufbau einsammeln, damit nichts verloren geht
  function collect(){
    const nm = document.getElementById('ftSuppName'); if (nm) src.name = nm.value;
    const ds = document.getElementById('ftSuppDose'); if (ds) src.dose = ds.value;
    document.querySelectorAll('[data-supp-nut]').forEach(inp => {
      const k = inp.dataset.suppNut;
      let v = parseFloat(String(inp.value).replace(',', '.'));
      if (!isFinite(v)) v = null;
      if (v !== null && k === 'd' && state.dUnit === 'ie') v = v / 40;
      state.nut[k] = v;
    });
    const n = document.getElementById('ftSuppN'); if (n) state.n = Math.max(2, parseInt(n.value) || 2);
    const si = document.getElementById('ftSuppSince'); if (si && si.value) state.since = si.value;
  }
  function render(first){
    if (first) ftOpenOverlay(html(), { type:'modal' });
    else {
      // Beim Neuaufbau die "open"-Klasse mitgeben — die setzt ftOpenOverlay() sonst nur beim
      // ersten Öffnen, ohne sie bliebe das Fenster unsichtbar und nur der Hintergrund übrig.
      const old = document.getElementById('ftSuppEdit');
      const scroll = old.querySelector('.modal-body') ? old.querySelector('.modal-body').scrollTop : 0;
      old.outerHTML = html();
      const el = document.getElementById('ftSuppEdit');
      el.classList.add('open');
      const body = el.querySelector('.modal-body'); if (body) body.scrollTop = scroll;
    }
    wire();
  }
  function wire(){
    document.getElementById('ftSuppEdClose').onclick = () => { ftCloseOverlay(); if (onDone) onDone(); };
    document.querySelectorAll('[data-supp-nut-add]').forEach(b => b.onclick = () => { collect(); state.nut[b.dataset.suppNutAdd] = null; render(); });
    document.querySelectorAll('[data-supp-nut-del]').forEach(b => b.onclick = () => { collect(); delete state.nut[b.dataset.suppNutDel]; render(); });
    document.querySelectorAll('[data-supp-type]').forEach(b => b.onclick = () => { collect(); state.type = b.dataset.suppType; render(); });
    document.querySelectorAll('[data-supp-day]').forEach(b => b.onclick = () => {
      collect(); const i = +b.dataset.suppDay;
      state.days = state.days.includes(i) ? state.days.filter(x => x !== i) : [...state.days, i].sort(); render();
    });
    const du = document.getElementById('ftSuppDUnit');
    if (du) du.onclick = () => { collect(); state.dUnit = state.dUnit === 'ie' ? 'ug' : 'ie'; render(); };
    document.getElementById('ftSuppSave').onclick = () => {
      collect();
      const name = (src.name || '').trim();
      if (!name){ ftToast('Bitte einen Namen eingeben'); return; }
      const nut = {};
      Object.keys(state.nut).forEach(k => { if (state.nut[k] > 0) nut[k] = Math.round(state.nut[k] * 1000) / 1000; });
      const plan = { from: state.type === 'demand' ? today : state.since, type: state.type };
      if (state.type === 'every') plan.n = state.n;
      if (state.type === 'weekdays') plan.days = state.days.slice();
      if (isNew){
        ftSupps.push({ id: 's_' + Date.now().toString(36), name, dose: (src.dose || '').trim(), nut, plan: [plan] });
      } else {
        supp.name = name; supp.dose = (src.dose || '').trim(); supp.nut = nut;
        const cur = ftSuppPlanAt(supp, today);
        const same = cur && cur.type === plan.type && (cur.n || 0) === (plan.n || 0) && JSON.stringify(cur.days || []) === JSON.stringify(plan.days || []);
        const first = supp.plan[0];
        if (same){
          // Nur das Startdatum geändert → ersten Plan verschieben (gilt rückwirkend, so ist es gemeint)
          if (supp.plan.length === 1 && first && plan.from !== first.from) first.from = plan.from;
        } else if (supp.plan.length === 1 && first && first.from >= today){
          supp.plan = [plan];
        } else {
          // Neuer Plan ab heute — vergangene Tage behalten ihren damaligen Plan
          supp.plan = supp.plan.filter(p => p.from < today);
          supp.plan.push({ ...plan, from: plan.type === 'every' && plan.from > today ? plan.from : today });
        }
      }
      ftSuppSave();
      ftCloseOverlay();
      if (onDone) onDone();
    };
    const pause = document.getElementById('ftSuppPause');
    if (pause) pause.onclick = () => {
      supp.plan = supp.plan.filter(p => p.from < today);
      if (paused){
        const last = supp.plan.slice().reverse().find(p => p.type !== 'off') || { type:'daily' };
        supp.plan.push({ ...last, from: today });
      } else supp.plan.push({ from: today, type: 'off' });
      ftSuppSave(); ftCloseOverlay(); if (onDone) onDone();
    };
    const del = document.getElementById('ftSuppDel');
    if (del) del.onclick = () => {
      if (!confirm(`„${supp.name}“ löschen? Auch die bisherigen Einnahmen fallen dann aus der Auswertung. Zum Absetzen lieber „Pausieren“.`)) return;
      ftSupps = ftSupps.filter(s => s !== supp);
      Object.keys(ftSuppLog).forEach(iso => { delete ftSuppLog[iso][supp.id]; if (!Object.keys(ftSuppLog[iso]).length) delete ftSuppLog[iso]; });
      ftSuppSave(); ftCloseOverlay(); if (onDone) onDone();
    };
  }
  render(true);
}
