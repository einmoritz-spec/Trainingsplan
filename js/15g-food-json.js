/* ---------------------------------------------------
   15g-food-json.js
   ---------------------------------------------------
   Essenstracker: Essensliste. Entweder in eigenen Worten schreiben, was es gab (Auswertung über
   den eigenen Server, 15h-food-photo.js), oder eine fertige Liste einfügen: Moritz zählt Claude oder Gemini auf, was es zu welcher
   Mahlzeit gab, die KI schätzt die Werte und liefert ein kleines JSON, das hier per
   Zwischenablage, Textfeld oder Datei ZUSÄTZLICH zu den vorhandenen Einträgen eingetragen wird.

   Format (Werte jeweils für die gegessene Menge, NICHT pro 100 g):
     { "type": "essensliste", "version": 1, "entries": [
       { "date": "2026-12-24", "meal": "lunch", "name": "Pizza Margherita", "amountG": 350,
         "kcal": 850, "p": 34, "c": 105, "f": 31, "fiber": 6, "sugar": 9, "salt": 4.2,
         "micros": { "vitA_ug": 250, "vitC_mg": 12, ... } } ] }
   Pflicht: meal (breakfast/lunch/dinner/snacks), name, kcal. Fehlt date, gilt der angezeigte Tag.
   micros ist optional, alle Schlüssel stehen in FT_LIST_MICRO_KEYS. Die Einheit steckt im Namen,
   damit die KI mg und µg nicht verwechselt. Natrium kommt aus "salt". Fehlt micros oder ein
   einzelner Wert, gilt das Essen bei den Vitaminen als nicht erfasst (15e-food-micros.js).

   Die Liste heißt absichtlich "entries" und nicht "days": "days" ist das Kennzeichen eines
   Essenstracker-Backups, das beim Import ALLE vorhandenen Daten ersetzt (ftImportData()).
--------------------------------------------------- */
const FT_LIST_TYPE = 'essensliste';
// Schlüssel im JSON -> interner Nährstoffschlüssel (FT_MICRO_KEYS, gleiche Einheit)
const FT_LIST_MICRO_KEYS = {
  vitA_ug:'a', vitD_ug:'d', vitE_mg:'e', vitK_ug:'k', vitB1_mg:'b1', vitB2_mg:'b2', niacin_mg:'b3', vitB5_mg:'b5',
  vitB6_mg:'b6', folat_ug:'fol', vitB12_ug:'b12', vitC_mg:'vc', calcium_mg:'ca', magnesium_mg:'mg', kalium_mg:'kal',
  phosphor_mg:'ph', eisen_mg:'fe', zink_mg:'zn', jod_ug:'jod', selen_ug:'se', kupfer_mg:'cu', mangan_mg:'mn',
};
// Mehr als das Hundertfache des Tagesbedarfs in einem Eintrag ist ein Einheitenfehler (mg statt µg).
// Selbst Leber oder Paranüsse bleiben darunter.
const FT_LIST_MICRO_MAX_FACTOR = 100;

function ftListNumber(v){
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || !/^\s*\d+([.,]\d+)?\s*$/.test(v)) return null;
  return parseFloat(v.replace(',', '.'));
}
function ftListValidDate(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3];
}
// Vitamine und Mineralstoffe eines Eintrags. Rückgabe { micro } (undefined ohne Angaben) oder { error }.
function ftListMicros(raw){
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Die Vitamine sind nicht lesbar.' };
  const micro = {};
  for (const key of Object.keys(FT_LIST_MICRO_KEYS)){
    if (raw[key] === undefined || raw[key] === null) continue;
    const n = ftListNumber(raw[key]), def = FT_MICRO_DEF[FT_LIST_MICRO_KEYS[key]];
    if (n === null || n < 0) return { error: `Der Wert „${key}“ ist keine gültige Zahl.` };
    if (n > def.ref.m * FT_LIST_MICRO_MAX_FACTOR) return { error: `${def.name} ist mit ${n.toLocaleString('de-DE')} ${def.unit} unrealistisch hoch. Lass den Wert prüfen.` };
    micro[def.k] = n;
  }
  return Object.keys(micro).length ? { micro } : {};
}
// Prüft den eingefügten Text. Rückgabe { items } oder { error } — ein einzelner fehlerhafter
// Eintrag verwirft die ganze Liste, damit nie unbemerkt etwas fehlt.
// Text um das JSON herum (z. B. ein mitkopierter Codeblock-Rahmen) wird ignoriert.
function ftParseFoodList(text, defaultDate){
  const from = text.indexOf('{'), to = text.lastIndexOf('}');
  let data = null;
  try{ data = JSON.parse(text.slice(from, to + 1)); }catch(e){}
  if (from === -1 || !data) return { error: 'Das ist keine vollständige Essensliste. Bitte den ganzen Text kopieren.' };
  if (data.type !== 'essensliste') return { error: 'Das ist keine Essensliste. Backups spielst du in den Einstellungen ein.' };
  if (!Array.isArray(data.entries) || !data.entries.length) return { error: 'Die Liste enthält keine Einträge.' };
  const items = [];
  for (let i = 0; i < data.entries.length; i++){
    const e = data.entries[i] || {};
    const name = typeof e.name === 'string' ? e.name.trim() : '';
    const where = `Eintrag ${i + 1}${name ? ` (${name})` : ''}: `;
    if (!name) return { error: where + 'Der Name fehlt.' };
    if (!['breakfast', 'lunch', 'dinner', 'snacks'].includes(e.meal)) return { error: where + 'Die Mahlzeit ist unbekannt.' };
    const date = e.date === undefined ? defaultDate : String(e.date);
    if (!ftListValidDate(date)) return { error: where + 'Das Datum ist ungültig.' };
    const item = { date, meal: e.meal, name };
    for (const key of ['kcal', 'p', 'c', 'f', 'fiber', 'sugar', 'salt', 'amountG']){
      if (e[key] === undefined || e[key] === null){
        if (key === 'kcal') return { error: where + 'Die Kalorien fehlen.' };
        if (key === 'p' || key === 'c' || key === 'f') item[key] = 0; // Tagessummen brauchen immer eine Zahl
        continue;
      }
      const n = ftListNumber(e[key]);
      if (n === null || n < 0) return { error: where + `Der Wert „${key}“ ist keine gültige Zahl.` };
      item[key] = key === 'amountG' ? Math.round(n) : n;
    }
    const { micro, error } = ftListMicros(e.micros);
    if (error) return { error: where + error };
    if (micro) item.micro = micro;
    items.push(item);
  }
  return { items };
}
// Schon im Tagebuch? Schützt davor, dieselbe Liste versehentlich zweimal einzutragen.
function ftListIsDuplicate(item, days){
  const existing = (days[item.date] || {})[item.meal] || [];
  return existing.some(e => e.name.toLowerCase() === item.name.toLowerCase() && Math.round(e.kcal) === Math.round(item.kcal));
}

// Sagt vor dem Eintragen, ob die Liste bei den Vitaminen mitzählt.
function ftListMicroNote(items){
  const missing = items.filter(i => !ftMicroEntryComplete(i));
  if (!items.length) return '';
  if (!missing.length) return 'Vitamine und Mineralstoffe sind dabei. Die Werte sind geschätzt.';
  if (missing.length === items.length && !items.some(i => i.micro)) return 'Ohne Vitamine und Mineralstoffe. Sie gelten für dieses Essen als nicht erfasst.';
  return `Vitamine und Mineralstoffe fehlen ganz oder teilweise bei: ${missing.map(i => i.name).join(', ')}.`;
}

function ftListPreviewHTML(items){
  const dates = [...new Set(items.map(i => i.date))].sort();
  return dates.map(date => FT_MEAL_KEYS.map(meal => {
    const rows = items.filter(i => i.date === date && i.meal === meal);
    if (!rows.length) return '';
    const already = ((ftDays[date] || {})[meal] || []).length;
    return `
      <div class="ft-section-label">${ftDateLabel(date)} · ${FT_MEAL_LABELS[meal]}</div>
      ${already ? `<div class="ft-list-note">Hier ${already === 1 ? 'steht schon 1 Eintrag' : `stehen schon ${already} Einträge`}.</div>` : ''}
      ${rows.map(i => `
        <div class="ft-list-row${i.duplicate ? ' is-duplicate' : ''}">
          <div>
            <div class="ft-list-name">${ftEscapeHTML(i.name)}</div>
            <div class="result-sub">${i.duplicate ? 'Schon eingetragen, wird übersprungen' : `${i.amountG ? `ca. ${formatGermanNumber(i.amountG)} g · ` : ''}${Math.round(i.p)} g P · ${Math.round(i.c)} g K · ${Math.round(i.f)} g F`}</div>
          </div>
          <div class="ft-list-kcal">${Math.round(i.kcal)} kcal</div>
        </div>`).join('')}`;
  }).join('')).join('');
}

async function ftAddFoodList(items){
  const added = items.map(({ date, meal, duplicate, ...values }) => ({
    date, meal,
    entry: { id: 'e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), kind: 'manual', ...values, ts: Date.now() },
  }));
  const dates = [...new Set(added.map(a => a.date))].sort();
  added.forEach(a => ftGetDay(a.date)[a.meal].push(a.entry));
  for (const iso of dates) await ftSaveDays(iso);
  // Zum eingetragenen Tag springen, falls der gerade angezeigte gar nicht dabei war
  if (!dates.includes(ftCurrentDate)) ftCurrentDate = dates[dates.length - 1];
  ftCloseOverlay();
  renderFoodTracker();
  ftToastWithUndo(added.length === 1 ? '1 Eintrag hinzugefügt' : `${added.length} Einträge hinzugefügt`, async () => {
    const ids = new Set(added.map(a => a.entry.id));
    added.forEach(a => { const day = ftGetDay(a.date); day[a.meal] = day[a.meal].filter(e => !ids.has(e.id)); });
    for (const iso of dates) await ftSaveDays(iso);
    if (app.querySelector('.ft-day-stage')) renderFoodTracker(); // nur, wenn die Tagesansicht noch offen ist
  });
}

function ftFoodListButtonHTML(){
  return `<button class="ft-copy-prev-btn" id="ftFoodListBtn" type="button">Essensliste schreiben oder einfügen</button>
    <button class="ft-copy-prev-btn" id="ftFoodPhotoBtn" type="button">Mahlzeit fotografieren</button>`;
}
// initialText: fertige Liste, draft: selbst geschriebener Text (z. B. nach dem Koppeln)
function ftOpenFoodListSheet(initialText, draft){
  if (ftPhotoWaiting && !initialText){ const waiting = ftPhotoWaiting; ftPhotoWaiting = null; ftOpenPhotoResult(waiting); return; }
  ftOpenOverlay(`
    <div class="sheet" id="ftFoodListSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">Essensliste</div>
        <button class="sheet-close" id="ftListClose" aria-label="Schließen">${ftIconX()}</button>
      </div>
      <div class="sheet-body">
        <div id="ftListInput">
          <label class="field-label" for="ftListText">Was gab es?</label>
          <textarea class="text-input" id="ftListText" rows="5" maxlength="20000" placeholder="z. B. Mittags Spaghetti Bolognese, nachmittags ein Stück Apfelkuchen, gestern Abend zwei Brote mit Käse" autocomplete="off"></textarea>
          <button class="ft-btn-primary" id="ftListGo" type="button" disabled>Auswerten</button>
          <div class="ft-list-note ft-photo-status" id="ftListStatus" role="status"></div>
          <div class="field-label">Fertige Liste aus Claude oder Gemini</div>
          <button class="ft-btn-ghost" id="ftListPaste" type="button">Aus Zwischenablage einfügen</button>
          <button class="ft-btn-ghost" id="ftListFileBtn" type="button">Datei auswählen</button>
          <input type="file" id="ftListFile" accept=".json,application/json,text/plain" class="hidden">
        </div>
        <div class="ft-list-error" id="ftListError" role="alert"></div>
        <div id="ftListPreview"></div>
      </div>
    </div>
  `);
  const byId = id => document.getElementById(id);
  const textEl = byId('ftListText');
  const show = (text) => {
    byId('ftListError').textContent = '';
    if (!text.trim()) return;
    const { items, error } = ftParseFoodList(text, ftCurrentDate || ftTodayISO());
    if (error){ byId('ftListError').textContent = error; return; }
    items.forEach(i => { i.duplicate = ftListIsDuplicate(i, ftDays); });
    const fresh = items.filter(i => !i.duplicate);
    const kcal = Math.round(fresh.reduce((sum, i) => sum + i.kcal, 0));
    textEl.blur();
    byId('ftListInput').style.display = 'none';
    byId('ftListPreview').innerHTML = `
      ${ftListPreviewHTML(items)}
      ${fresh.length ? `<div class="ft-list-note" id="ftListMicroNote" style="margin:14px 2px 0">${ftEscapeHTML(ftListMicroNote(fresh))}</div>` : ''}
      <button class="ft-btn-primary" id="ftListSave" style="margin-top:18px"${fresh.length ? '' : ' disabled'}>${fresh.length ? `Eintragen · ${kcal.toLocaleString('de-DE')} kcal` : 'Alles schon eingetragen'}</button>
      <button class="ft-btn-ghost" id="ftListBack">Andere Liste</button>`;
    byId('ftListSave').onclick = () => { byId('ftListSave').disabled = true; ftAddFoodList(fresh); };
    byId('ftListBack').onclick = () => {
      byId('ftListPreview').innerHTML = '';
      byId('ftListInput').style.display = '';
      textEl.value = '';
      byId('ftListGo').disabled = true;
    };
  };
  const analyze = async () => {
    const text = textEl.value.trim(), sheet = byId('ftFoodListSheet');
    if (!text) return;
    byId('ftListGo').disabled = true; // sofort, sonst startet ein Doppeltipp zwei Auswertungen
    byId('ftListError').textContent = '';
    if (!await ftPhotoLoadDevice()){ ftOpenPhotoAccessSheet(() => ftOpenFoodListSheet('', text)); return; }
    const controls = [...byId('ftListInput').querySelectorAll('button, textarea')];
    controls.forEach(el => { el.disabled = true; });
    ftSetAiBeam(sheet, true);
    byId('ftListStatus').textContent = 'Dein Text wird ausgewertet. Das dauert meist ein paar Sekunden.';
    let error = '';
    try{
      const date = ftCurrentDate || ftTodayISO();
      const { entries } = await ftPhotoCall('/text', { text, date, meal: ftSuggestedMeal(date) });
      if (ftPhotoShowEntries(entries, sheet, 'Essensliste')) return;
    }catch(e){ error = e.message; }
    if (!sheet.isConnected) return;
    controls.forEach(el => { el.disabled = false; });
    ftSetAiBeam(sheet, false);
    byId('ftListStatus').textContent = '';
    byId('ftListError').textContent = ftPhotoErrorText(error, true);
  };
  byId('ftListGo').onclick = analyze;
  byId('ftListClose').onclick = ftCloseOverlay;
  // Eine fertige Liste wird sofort erkannt, alles andere wartet auf „Auswerten“
  textEl.oninput = () => {
    byId('ftListError').textContent = '';
    byId('ftListGo').disabled = !textEl.value.trim();
    if (/^\s*(```\w*\s*)?\{/.test(textEl.value)) show(textEl.value);
  };
  if (draft){ textEl.value = draft; byId('ftListGo').disabled = false; }
  byId('ftListPaste').onclick = async () => {
    let text = '';
    try{ text = await navigator.clipboard.readText(); }
    catch(e){
      // Kein Zugriff (abgelehnt oder vom Browser nicht unterstützt): von Hand ins Textfeld
      byId('ftListError').textContent = 'Kein Zugriff auf die Zwischenablage. Halte das Textfeld gedrückt und wähle „Einfügen“.';
      return;
    }
    if (!text.trim()){ byId('ftListError').textContent = 'Die Zwischenablage ist leer.'; return; }
    show(text);
  };
  byId('ftListFileBtn').onclick = () => byId('ftListFile').click();
  byId('ftListFile').onchange = async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    const text = await file.text();
    ev.target.value = ''; // dieselbe Datei muss sich erneut wählen lassen
    show(text);
  };
  if (initialText) show(initialText);
}

/* ============ Eingefügte Einträge dem echten Lebensmittel zuordnen ============
   Einträge mit Gesamtwerten (kind:'manual', aus einer Essensliste oder von Hand) stehen selbst
   nie in „Zuletzt“ oder in der Suche. Ist eindeutig ein vorhandenes Lebensmittel gemeint
   („Buko India (30 g)“ -> „Buko - Typ India“), zählt der Eintrag dort als zuletzt gegessen,
   samt Grammzahl. Alles wird aus dem Tagebuch abgeleitet, der Eintrag selbst bleibt unverändert. */
const FT_MATCH_KCAL_TOLERANCE = 0.25; // geschätzte Werte dürfen so weit vom Lebensmittel abweichen
const ftNameWordsCache = new WeakMap(); // Lebensmittel -> { key, name, all }

// Wörter eines Namens ohne Mengenangabe, z. B. „Buko India (30 g)“ -> ['buko', 'india']
function ftMatchWords(name){
  const words = ftNormalizeSearchText(name)
    .replace(/(^|[\s(])(ca\.?\s*)?\d+([.,]\d+)?\s*(g|gramm)(?![\wäöü])/g, '$1 ')
    .split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
  return [...new Set(words)];
}
// Gegessene Menge: eigenes Feld, sonst die Grammangabe im Namen
function ftManualAmountG(entry){
  if (entry.amountG > 0) return entry.amountG;
  const m = /(?:^|[\s(])(\d+(?:[.,]\d+)?)\s*(?:g|gramm)(?![\wäöü])/i.exec(entry.name || '');
  return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : 0;
}
// sources: Listen in der Reihenfolge ihres Vorrangs (eigene, schon benutzte, Basisliste).
// Es zählt nur ein eindeutiger Treffer, sonst null: erst alle Wörter gleich, dann (ab zwei
// Wörtern) alle Wörter im Namen oder in der Marke enthalten. Die Kalorien müssen zur Menge passen.
function ftMatchManualFood(entry, sources){
  const grams = ftManualAmountG(entry), words = ftMatchWords(entry.name || '');
  if (!grams || !words.length) return null;
  const per100 = entry.kcal / grams * 100;
  const wordsOf = food => {
    const key = food.name + '|' + (food.brand || '');
    let w = ftNameWordsCache.get(food);
    if (!w || w.key !== key){
      const name = ftMatchWords(food.name);
      w = { key, name, all: new Set([...name, ...ftMatchWords(food.brand || '')]) };
      ftNameWordsCache.set(food, w);
    }
    return w;
  };
  const within = food => { const all = wordsOf(food).all; return words.every(w => all.has(w)); };
  const exact = food => { const w = wordsOf(food); return words.length === w.name.length || words.length === w.all.size; };
  const plausible = food => Math.abs(food.kcal - per100) <= Math.max(10, food.kcal * FT_MATCH_KCAL_TOLERANCE);
  const hits = sources.map(list => list.filter(f => within(f) && plausible(f)));
  for (const pick of words.length > 1 ? [exact, () => true] : [exact]){
    for (const list of hits){
      const found = list.filter(pick);
      if (found.length) return found.length === 1 ? found[0] : null;
    }
  }
  return null;
}
// food.id -> { food, t, amountG } des jeweils neuesten zugeordneten Eintrags der letzten
// FT_RECENT_DAYS Tage. meal optional: nur Einträge dieser Mahlzeit.
function ftMatchedManualUsage(meal){
  const cutoff = ftAddDays(ftTodayISO(), -FT_RECENT_DAYS);
  const sources = [ftCustomFoods, Object.values(ftOffCache), BASE_FOODS];
  const map = {};
  Object.keys(ftDays).forEach(iso => {
    if (iso < cutoff) return;
    (meal ? [meal] : FT_MEAL_KEYS).forEach(k => (ftDays[iso][k] || []).forEach(e => {
      if (e.kind !== 'manual') return;
      const food = ftMatchManualFood(e, sources);
      const t = e.ts || ftParseISO(iso).getTime();
      if (food && (!map[food.id] || t > map[food.id].t)) map[food.id] = { food, t, amountG: ftManualAmountG(e) };
    }));
  });
  return map;
}
// „Zuletzt in …“ samt zugeordneter Lebensmittel, nach Zeitpunkt einsortiert. Die eigene
// Reihenfolge der übrigen Lebensmittel bleibt. lastUsed: food.id -> Zeitstempel.
function ftMergeMatchedRecent(foods, matched, lastUsed){
  const add = Object.values(matched)
    .filter(m => !foods.some(f => f.id === m.food.id) || m.t > (lastUsed[m.food.id] || 0))
    .sort((a, b) => b.t - a.t);
  const moved = new Set(add.map(m => m.food.id));
  const out = [];
  foods.filter(f => !moved.has(f.id)).forEach(f => {
    while (add.length && add[0].t > (lastUsed[f.id] || 0)) out.push(add.shift().food);
    out.push(f);
  });
  return out.concat(add.map(m => m.food));
}
// Zuletzt verwendete Menge: die gemerkte, außer ein zugeordneter Eintrag ist neuer.
function ftLastAmountFor(foodId, matched, lastUsed){
  const m = matched[foodId];
  if (m && m.t > (lastUsed[foodId] || 0)) return { unitMode: 'g', amountG: m.amountG };
  return ftLastAmounts[foodId] || null;
}
