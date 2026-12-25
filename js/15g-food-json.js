/* ---------------------------------------------------
   15g-food-json.js
   ---------------------------------------------------
   Essenstracker: Essensliste einfügen. Moritz zählt Claude oder Gemini auf, was es zu welcher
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
    if (document.getElementById('ftFoodListBtn')) renderFoodTracker(); // nur, wenn die Tagesansicht noch offen ist
  });
}

function ftFoodListButtonHTML(){
  return `<button class="ft-copy-prev-btn" id="ftFoodListBtn" type="button">Essensliste einfügen</button>`;
}
function ftOpenFoodListSheet(initialText){
  ftOpenOverlay(`
    <div class="sheet" id="ftFoodListSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">Essensliste einfügen</div>
        <button class="sheet-close" id="ftListClose" aria-label="Schließen">${ftIconX()}</button>
      </div>
      <div class="sheet-body">
        <div id="ftListInput">
          <div class="ft-list-note">Sag Claude oder Gemini, was es zu welcher Mahlzeit gab, und kopiere die Liste aus der Antwort.</div>
          <button class="ft-btn-primary" id="ftListPaste">Aus Zwischenablage einfügen</button>
          <button class="ft-btn-ghost" id="ftListFileBtn">Datei auswählen</button>
          <input type="file" id="ftListFile" accept=".json,application/json,text/plain" class="hidden">
          <div class="field-label">Oder hier einfügen</div>
          <textarea class="text-input" id="ftListText" rows="4" aria-label="Essensliste als Text" autocomplete="off" spellcheck="false"></textarea>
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
    };
  };
  byId('ftListClose').onclick = ftCloseOverlay;
  textEl.oninput = () => show(textEl.value);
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

/* ============ Eingefügte Gerichte erneut eintragen ============
   Einträge mit Gesamtwerten (kind:'manual', aus einer Essensliste oder von Hand) haben kein
   Lebensmittel pro 100 g dahinter und fehlten deshalb unter „Zuletzt“ und in der Suche. Sie
   werden direkt aus dem Tagebuch abgeleitet (kein eigener Speicher): Das gilt damit auch
   rückwirkend, und gelöschte Einträge verschwinden von selbst.
   Ein Tipp trägt dieselben Werte noch einmal ein; ändern lassen sie sich danach am Eintrag. */
const FT_DISH_RECENT_MAX = 5;

// Neueste zuerst, je Name nur einmal (mit den zuletzt eingetragenen Werten).
// meal optional: nur Einträge dieser Mahlzeit.
function ftManualDishes(days, meal){
  const all = [];
  Object.keys(days).forEach(iso => (meal ? [meal] : ['breakfast', 'lunch', 'dinner', 'snacks']).forEach(m => {
    (days[iso][m] || []).forEach(e => {
      if (e.kind === 'manual' && e.name) all.push({ name: e.name, entry: e, iso, t: e.ts || new Date(iso + 'T00:00').getTime() });
    });
  }));
  all.sort((a, b) => b.t - a.t || b.iso.localeCompare(a.iso));
  const seen = new Set();
  return all.filter(d => {
    const key = d.name.trim().toLowerCase();
    return !seen.has(key) && seen.add(key);
  });
}
// Gerichte nach Zeitpunkt zwischen die Lebensmittel einsortieren, deren eigene Reihenfolge
// unverändert bleibt. lastUsed: food.id -> Zeitstempel (ftRecentUsageMap()).
function ftMergeByTime(foods, dishes, lastUsed){
  const rest = dishes.slice();
  const out = [];
  foods.forEach(f => {
    while (rest.length && rest[0].t > (lastUsed[f.id] || 0)) out.push(rest.shift());
    out.push(f);
  });
  return out.concat(rest);
}
// Beim Zusammenstellen einer Auto-Mahlzeit gibt es keine Gerichte: Vorlagen brauchen Lebensmittel.
function ftRecentWithDishes(meal, foods){
  if (ftAutoMealBuilder) return foods;
  return ftMergeByTime(foods, ftManualDishes(ftDays, meal).slice(0, FT_DISH_RECENT_MAX), ftRecentUsageMap());
}
// Suche: Treffer der letzten FT_RECENT_DAYS Tage kommen zu „Zuletzt gegessen“, ältere darunter.
function ftSearchDishes(q, recentFoods){
  if (ftAutoMealBuilder) return { recent: recentFoods, older: [] };
  const hits = ftManualDishes(ftDays).filter(d => ftFoodMatchScore(d, q) > 0);
  const cutoff = ftParseISO(ftAddDays(ftTodayISO(), -FT_RECENT_DAYS)).getTime();
  return {
    recent: ftMergeByTime(recentFoods, hits.filter(d => d.t >= cutoff), ftRecentUsageMap()),
    older: hits.filter(d => d.t < cutoff).slice(0, 20),
  };
}
function ftDishRowHTML(dish){
  const e = dish.entry;
  return `
    <div class="result-row" data-dish-id="${ftEscapeHTML(e.id)}">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(e.name)}</div><div class="result-sub">${e.amountG ? `ca. ${e.amountG} g · ` : ''}${Math.round(e.kcal)} kcal</div></div>
      <button class="result-star" type="button" aria-label="${ftEscapeHTML(e.name)} eintragen">${ftIconPlus()}</button>
    </div>`;
}
async function ftAddDishAgain(entryId){
  const dish = ftManualDishes(ftDays).find(d => d.entry.id === entryId)
    || ftManualDishes(ftDays, ftAddSheetMeal).find(d => d.entry.id === entryId);
  if (!dish) return;
  const iso = ftCurrentDate, meal = ftAddSheetMeal;
  const entry = { ...dish.entry, id: 'e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), ts: Date.now() };
  ftGetDay(iso)[meal].push(entry);
  const input = document.getElementById('ftFoodSearchInput');
  if (input) input.value = '';
  ftRenderDefaultResults();
  await ftSaveDays(iso);
  ftToastWithUndo('Hinzugefügt', async () => {
    const day = ftGetDay(iso);
    day[meal] = day[meal].filter(e => e.id !== entry.id);
    await ftSaveDays(iso);
    if (document.getElementById('ftSearchResults')) ftRenderCurrentResults();
    else if (document.getElementById('ftFoodListBtn')) renderFoodTracker();
  });
}
