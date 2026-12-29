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
  // Bewusst schlank, ohne Kasten: Label, Chips, Stift zum Verwalten. In „Weich“ stehen Label und
  // Stift als Überschrift über den Chips, die immer in einer Reihe bleiben (css/soft.css).
  if (!ftSupps.length){
    return `<div class="ft-supp"><button class="ft-supp-empty" id="ftSuppManage" type="button">+ Supplements</button></div>`;
  }
  const list = ftSupps.filter(s => ftSuppVisibleOn(s, iso));
  const chips = list.map(s => {
    const n = ftSuppCount(s, iso), planned = ftSuppScheduled(s, iso);
    const cls = n > 0 ? 'on' : planned ? 'skipped' : '';
    return `<button class="ft-supp-chip ${cls}" data-supp="${s.id}" type="button" title="${ftEscapeHTML(s.dose || '')}">${n > 0 ? '✓ ' : ''}${ftEscapeHTML(s.name)}${n > 1 ? `<em>×${n}</em>` : ''}</button>`;
  }).join('');
  return `<div class="ft-supp">
    <span class="ft-supp-l">Supplements</span>
    <div class="ft-supp-chips">${chips}</div>
    <button class="ft-supp-edit" id="ftSuppManage" type="button" aria-label="Supplements verwalten">${ftIconPencil()}</button>
  </div>`;
}
let ftSuppRowScroll = { iso: null, left: 0 };
function ftWireSuppDay(iso, rerender){
  const m = document.getElementById('ftSuppManage');
  if (m) m.onclick = () => ftOpenSuppManager(rerender);
  // Abhaken baut den Tag neu auf: eine seitlich verschobene Reihe soll dabei stehen bleiben
  const row = document.querySelector('.ft-supp-chips');
  if (row){
    if (ftSuppRowScroll.iso === iso) row.scrollLeft = ftSuppRowScroll.left;
    row.onscroll = () => { ftSuppRowScroll = { iso, left: row.scrollLeft }; };
  }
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
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.onclick = () => {
      if (long) return;
      ftSuppSetCount(s, iso, ftSuppCount(s, iso) > 0 ? 0 : 1);
      rerender();
    };
  });
}

/* ============ Verwaltung ============ */
const FT_SUPP_WD = ['Mo','Di','Mi','Do','Fr','Sa','So'];
function ftSuppMiniNut(nut){
  return Object.keys(nut || {}).filter(k => FT_MICRO_DEF[k]).map(k => `<span>${FT_MICRO_DEF[k].short}</span>`).join('');
}
function ftOpenSuppManager(onChange){
  const today = ftTodayISO();
  const rows = ftSupps.map(s => {
    const p = ftSuppPlanAt(s, today);
    const paused = !p || p.type === 'off';
    return `<button class="ft-sm-item${paused ? ' paused' : ''}" data-supp-edit="${s.id}" type="button">
      <span class="ft-sm-main"><b>${ftEscapeHTML(s.name)}</b>${s.dose ? `<small>${ftEscapeHTML(s.dose)}</small>` : ''}</span>
      <span class="ft-sm-plan">${paused ? 'pausiert' : ftSuppPlanText(p)}</span>
    </button>`;
  }).join('');
  ftOpenOverlay(`
    <div class="sheet" id="ftSuppSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head"><div class="sheet-title">Supplements</div><button class="sheet-close" id="ftSuppClose">${ftIconX()}</button></div>
      <div class="sheet-body">
        ${rows ? `<div class="ft-sm-list">${rows}</div>` : ''}
        <div class="ft-sm-t">${ftSupps.length ? 'Weitere hinzufügen' : 'Hinzufügen'}</div>
        <div class="ft-sm-presets">
          ${FT_SUPP_PRESETS.map((p, i) => `<button class="ft-sm-preset" data-supp-preset="${i}" type="button"><b>${ftEscapeHTML(p.name)}</b><small>${ftEscapeHTML(p.dose)}${p.plan && p.plan.n === 7 ? ' · wöchentl.' : ''}</small></button>`).join('')}
          <button class="ft-sm-preset ft-sm-own" data-supp-preset="new" type="button"><b>+ Eigenes</b><small>frei anlegen</small></button>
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
    picker: isNew && !Object.keys(src.nut).length,
    q: '',
  };
  const paused = supp && (!ftSuppPlanAt(supp, today) || ftSuppPlanAt(supp, today).type === 'off');
  const nutRow = k => {
    const d = FT_MICRO_DEF[k];
    const isD = k === 'd';
    const val = state.nut[k];
    const shown = val == null ? '' : (isD && state.dUnit === 'ie' ? Math.round(val * 40) : val);
    return `<div class="ft-se-nut">
      <span class="ft-se-nut-n">${d.name}</span>
      <span class="ft-se-field"><input data-supp-nut="${k}" type="number" inputmode="decimal" step="any" placeholder="0" value="${shown}">${isD
        ? `<button class="ft-se-unit tg" id="ftSuppDUnit" type="button">${state.dUnit === 'ie' ? 'I.E.' : 'µg'}</button>`
        : `<span class="ft-se-unit">${d.unit}</span>`}</span>
      <button class="ft-se-x" data-supp-nut-del="${k}" type="button" aria-label="Entfernen">${ftIconX()}</button>
    </div>`;
  };
  const pickerHTML = () => {
    const q = ftNormalizeSearchText(state.q || '');
    const avail = FT_MICRO_DEFS.filter(d => !(d.k in state.nut) && (!q || ftNormalizeSearchText(d.name + ' ' + d.short).includes(q)));
    const grp = (g, l) => { const it = avail.filter(d => d.grp === g); return it.length ? `<div class="ft-se-pk-g">${l}</div><div class="ft-se-pk-chips">${it.map(d => `<button data-supp-nut-add="${d.k}" type="button">${d.name}</button>`).join('')}</div>` : ''; };
    return `<div class="ft-se-pk">
      <input class="ft-se-pk-q" id="ftSuppPkQ" type="search" placeholder="Nährstoff suchen" value="${ftEscapeHTML(state.q)}">
      ${grp('vit', 'Vitamine')}${grp('min', 'Mineralstoffe')}
      ${!avail.length ? '<div class="ft-se-pk-g">Nichts gefunden</div>' : ''}
    </div>`;
  };
  function html(){
    const nutKeys = FT_MICRO_DEFS.map(d => d.k).filter(k => k in state.nut);
    return `
    <div class="modal ft-se" id="ftSuppEdit">
      <div class="ft-se-head">
        <div class="ft-se-names">
          <input class="ft-se-name" id="ftSuppName" value="${ftEscapeHTML(src.name)}" placeholder="Name, z. B. Vitamin D3">
          <input class="ft-se-dose" id="ftSuppDose" value="${ftEscapeHTML(src.dose || '')}" placeholder="Dosis, z. B. 1 Kapsel">
        </div>
        <button class="sheet-close" id="ftSuppEdClose">${ftIconX()}</button>
      </div>
      <div class="modal-body ft-se-body">
        <div class="ft-se-sec">
          <div class="ft-se-t">Pro Einnahme</div>
          ${nutKeys.map(nutRow).join('')}
          ${state.picker ? pickerHTML() : `<button class="ft-se-add" id="ftSuppPkOpen" type="button">+ Nährstoff</button>`}
        </div>
        <div class="ft-se-sec">
          <div class="ft-se-t">Einnahme</div>
          <div class="sd-seg ft-se-seg">${[['daily','Täglich'],['every','Intervall'],['weekdays','Wochentage'],['demand','Bedarf']].map(([t, l]) =>
            `<button class="sd-seg-btn ${state.type === t ? 'active' : ''}" data-supp-type="${t}" type="button">${l}</button>`).join('')}</div>
          ${state.type === 'every' ? `<div class="ft-se-line"><span>Alle</span><span class="ft-se-step"><button data-supp-n="-1" type="button">−</button><b>${state.n}</b><button data-supp-n="1" type="button">+</button></span><span>Tage</span></div>` : ''}
          ${state.type === 'weekdays' ? `<div class="ft-se-days">${FT_SUPP_WD.map((l, i) => `<button class="${state.days.includes(i) ? 'on' : ''}" data-supp-day="${i}" type="button">${l}</button>`).join('')}</div>` : ''}
          ${state.type !== 'demand' ? `<label class="ft-se-line ft-se-since"><span>${state.type === 'every' ? 'Erste Einnahme' : 'Seit'}</span><input id="ftSuppSince" type="date" value="${state.since}"></label>` : ''}
        </div>
        <button class="ft-btn-primary ft-se-save" id="ftSuppSave">Speichern</button>
        ${!isNew ? `<div class="ft-se-links"><button id="ftSuppPause" type="button">${paused ? 'Fortsetzen' : 'Pausieren'}</button><span>·</span><button id="ftSuppDel" class="del" type="button">Löschen</button></div>` : ''}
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
    const si = document.getElementById('ftSuppSince'); if (si && si.value) state.since = si.value;
  }
  function render(first, focusSel){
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
    if (focusSel){ const f = document.querySelector(focusSel); if (f){ f.focus(); if (f.setSelectionRange && f.type !== 'number') f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function wire(){
    document.getElementById('ftSuppEdClose').onclick = () => { ftCloseOverlay(); if (onDone) onDone(); };
    const pkOpen = document.getElementById('ftSuppPkOpen');
    if (pkOpen) pkOpen.onclick = () => { collect(); state.picker = true; state.q = ''; render(false); };
    const pkQ = document.getElementById('ftSuppPkQ');
    if (pkQ) pkQ.oninput = () => { collect(); state.q = pkQ.value; render(false, '#ftSuppPkQ'); };
    document.querySelectorAll('[data-supp-nut-add]').forEach(b => b.onclick = () => {
      collect(); const k = b.dataset.suppNutAdd; state.nut[k] = null; state.picker = false; render(false, `[data-supp-nut="${k}"]`);
    });
    document.querySelectorAll('[data-supp-nut-del]').forEach(b => b.onclick = () => { collect(); delete state.nut[b.dataset.suppNutDel]; render(false); });
    document.querySelectorAll('[data-supp-type]').forEach(b => b.onclick = () => { collect(); state.type = b.dataset.suppType; render(false); });
    document.querySelectorAll('[data-supp-n]').forEach(b => b.onclick = () => { collect(); state.n = Math.max(2, Math.min(60, state.n + (+b.dataset.suppN))); render(false); });
    document.querySelectorAll('[data-supp-day]').forEach(b => b.onclick = () => {
      collect(); const i = +b.dataset.suppDay;
      state.days = state.days.includes(i) ? state.days.filter(x => x !== i) : [...state.days, i].sort(); render(false);
    });
    const du = document.getElementById('ftSuppDUnit');
    if (du) du.onclick = () => { collect(); state.dUnit = state.dUnit === 'ie' ? 'ug' : 'ie'; render(false); };
    document.getElementById('ftSuppSave').onclick = () => {
      collect();
      const name = (src.name || '').trim();
      if (!name){ ftToast('Bitte einen Namen eingeben'); return; }
      if (state.type === 'weekdays' && !state.days.length){ ftToast('Bitte mindestens einen Wochentag wählen'); return; }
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
    if (del) del.onclick = async () => {
      if (!await appConfirm(`„${supp.name}“ löschen?`, { text: 'Auch die bisherigen Einnahmen fallen dann aus der Auswertung. Zum Absetzen lieber „Pausieren“.', ok: 'Löschen' })) return;
      ftSupps = ftSupps.filter(s => s !== supp);
      Object.keys(ftSuppLog).forEach(iso => { delete ftSuppLog[iso][supp.id]; if (!Object.keys(ftSuppLog[iso]).length) delete ftSuppLog[iso]; });
      ftSuppSave(); ftCloseOverlay(); if (onDone) onDone();
    };
  }
  render(true, isNew && !src.name ? '#ftSuppName' : null);
}
