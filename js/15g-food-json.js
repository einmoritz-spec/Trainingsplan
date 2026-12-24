/* ---------------------------------------------------
   15g-food-json.js
   ---------------------------------------------------
   Essenstracker: Essensliste einfügen. Moritz zählt Claude oder Gemini auf, was es zu welcher
   Mahlzeit gab, die KI schätzt die Werte und liefert ein kleines JSON, das hier per
   Zwischenablage, Textfeld oder Datei ZUSÄTZLICH zu den vorhandenen Einträgen eingetragen wird.

   Format (Werte jeweils für die gegessene Menge, NICHT pro 100 g):
     { "type": "essensliste", "version": 1, "entries": [
       { "date": "2026-12-24", "meal": "lunch", "name": "Pizza Margherita", "amountG": 350,
         "kcal": 850, "p": 34, "c": 105, "f": 31, "fiber": 6, "sugar": 9, "salt": 4.2 } ] }
   Pflicht: meal (breakfast/lunch/dinner/snacks), name, kcal. Fehlt date, gilt der angezeigte Tag.

   Die Liste heißt absichtlich "entries" und nicht "days": "days" ist das Kennzeichen eines
   Essenstracker-Backups, das beim Import ALLE vorhandenen Daten ersetzt (ftImportData()).
--------------------------------------------------- */
const FT_LIST_TYPE = 'essensliste';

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
    items.push(item);
  }
  return { items };
}
// Schon im Tagebuch? Schützt davor, dieselbe Liste versehentlich zweimal einzutragen.
function ftListIsDuplicate(item, days){
  const existing = (days[item.date] || {})[item.meal] || [];
  return existing.some(e => e.name.toLowerCase() === item.name.toLowerCase() && Math.round(e.kcal) === Math.round(item.kcal));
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
            <div class="result-sub">${i.duplicate ? 'Schon eingetragen, wird übersprungen' : `${i.amountG ? `ca. ${i.amountG} g · ` : ''}${Math.round(i.p)} g P · ${Math.round(i.c)} g K · ${Math.round(i.f)} g F`}</div>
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
