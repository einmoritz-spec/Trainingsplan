/* ============ Essen aus dem gemeinsamen Vorrat nehmen ============
   Schmale Anbindung an die Vorrat-App (Repo Bonteiler). Beide Apps liegen unter derselben
   Adresse, deshalb gilt der Trainingsplan auf demselben Handy automatisch als verbunden.
   Regeln und Verbindung zum Server kommen aus ../Bonteiler/tracker.js und werden erst geladen,
   wenn der Schalter an ist. Ist er aus und nichts gebucht, tut diese Datei nichts.

   Gemeldet wird an EINER Stelle: ftSaveDays() (15a-food-core.js) ruft ftStockReport() auf. Der
   vergleicht das Essen der letzten 60 Tage mit dem, was schon gebucht ist (ftStock.days). So sind
   Eintragen, Ändern, Löschen, Rückgängig und Kopieren abgedeckt, und nichts zählt doppelt. */
const FT_STOCK_DAYS = 60;
const FT_STOCK_KEY = 'vorrat-gemeinsam'; // hier legt die Vorrat-App die Verbindung ab
// on = Schalter, since = eingeschaltet um, house = Haushalt, days = Gebuchtes je Eintrag
let ftStock = { on: false, since: 0, house: '', days: {} };
const ftStockPicks = new Map(); // Antworten auf „Welcher war es?“, je Lebensmittel, bis sie gebucht sind
let ftStockModule = null, ftStockRun = null, ftStockAgain = false;

async function ftStockLoad(){ ftStock = { on: false, since: 0, house: '', days: {}, ...await loadJSON('food:stock', {}) }; }
function ftStockSave(){ return ftSave('stock', ftStock); }
function ftStockPaired(){
  try{ return !!JSON.parse(localStorage.getItem(FT_STOCK_KEY)).token; }catch(e){ return false; }
}
// Nach Import und Zurücksetzen: Was im Vorrat fehlt, bleibt verbraucht, gezählt wird ab jetzt.
function ftStockForget(){ ftStock.days = {}; ftStock.since = Date.now(); return ftStockSave(); }

/* ---------- Was wird gemeldet? ---------- */
// Zerlegt Essen in einzelne Lebensmittel mit Gramm, Rezepte in ihre Zutaten.
function ftStockItems(id, grams, name, depth){
  const food = ftGetFoodById(id) || { id, name: name || '' };
  if (!food.recipe) return [{ food: { id: food.id, name: food.name, brand: food.brand || undefined, barcode: food.barcode || undefined, pieceG: food.piece ? food.piece.g : undefined, pack: food.pack }, grams }];
  const whole = ftRecipeTotalG(food.recipe);
  if (!whole || depth > 4) return [];
  return food.recipe.items.flatMap(i => ftStockItems(i.sourceFoodId, i.amountG * grams / whole, '', (depth || 0) + 1));
}
// sig hängt nur am Eintrag selbst: Ein später geändertes Rezept bucht alte Tage nicht um.
function ftStockMeal(entry, iso){
  const parts = entry.kind === 'mealGroup'
    ? (entry.items || []).map(i => [i.sourceFoodId, i.amountG * entry.portion, i.name])
    : [[entry.sourceFoodId, entry.amountG, entry.name]];
  return {
    id: entry.id, day: iso, sig: parts.map(p => p[0] + ':' + p[1]).join('|'),
    items: parts.flatMap(p => ftStockItems(p[0], p[1], p[2], 0)),
  };
}
// Es zählt der Schalter in dem Moment, in dem das Essen eingetragen wird. Für vorausgefüllte Tage
// (automatische Mahlzeiten) ist das der Beginn des Tages. Schon Gebuchtes wird immer weiterverfolgt.
function ftStockDue(days, state, today){
  const from = ftAddDays(today, -FT_STOCK_DAYS), out = [];
  Object.keys(days).filter(iso => iso >= from && iso <= today).sort().forEach(iso => {
    const start = ftParseISO(iso).getTime();
    FT_MEAL_KEYS.forEach(meal => (days[iso][meal] || []).forEach(e => {
      if (!e.sourceFoodId && e.kind !== 'mealGroup') return; // von Hand, per Foto oder Text
      if (state.days[e.id] || (state.on && Math.max(e.ts || 0, start) >= state.since)) out.push(ftStockMeal(e, iso));
    }));
  });
  return out;
}

/* ---------- Melden ---------- */
function ftStockImport(){
  if (!ftStockModule) ftStockModule = import(new URL('../Bonteiler/tracker.js', document.baseURI).href).catch(e => { ftStockModule = null; throw e; });
  return ftStockModule;
}
// Läuft nie doppelt. Kommt währenddessen etwas dazu, folgt gleich noch ein Durchgang.
function ftStockReport(){
  if ((!ftStock.on && !Object.keys(ftStock.days).length) || !ftStockPaired()) return Promise.resolve();
  if (ftStockRun){ ftStockAgain = true; return ftStockRun; }
  ftStockRun = (async () => {
    do { ftStockAgain = false; await ftStockSettle(); } while (ftStockAgain);
  })().catch(e => console.warn('Vorrat nicht erreichbar, wird beim nächsten Mal nachgeholt:', e)).finally(() => { ftStockRun = null; });
  return ftStockRun;
}
async function ftStockSettle(){
  const vorrat = await ftStockImport();
  await vorrat.ready();
  if (!vorrat.house()) return;
  if (ftStock.house !== vorrat.house()){ // neu verbunden: der andere Vorrat weiß nichts vom bisher Gebuchten
    if (ftStock.house) await ftStockForget();
    ftStock.house = vorrat.house();
  }
  const skip = new Set();
  for (;;){
    const { ask, auto } = await ftStockBook(vorrat, skip);
    for (const a of auto || []) await ftStockTell(vorrat, a);
    if (!ask.length || !await ftStockMayAsk()) return; // offene Fragen kommen beim nächsten Öffnen wieder
    const q = ask[0], reply = await ftStockAsk(vorrat, q);
    if (!reply){ skip.add(q.key); continue; }
    if (reply.good || !q.which) vorrat.link(q.food, reply.good, q.goods, reply.size);
    if (reply.good || q.which) ftStockPicks.set(q.key, reply.good ? reply.good.id : '');
    const told = await ftStockBook(vorrat, skip);
    if (reply.good && !told.ask.some(a => a.key === q.key)) ftStockLeft(vorrat, reply.good.id);
  }
}
async function ftStockBook(vorrat, skip){
  const today = ftTodayISO(), from = ftAddDays(today, -FT_STOCK_DAYS);
  const was = Object.fromEntries(Object.entries(ftStock.days).filter(([, w]) => w.day >= from));
  const before = JSON.stringify(ftStock);
  const told = vorrat.report(ftStockDue(ftDays, ftStock, today), was, skip, ftStockPicks);
  ftStock.days = told.now;
  // Eine Antwort gilt für das, was gerade offen war. Fehlt noch die Packungsgröße, bleibt sie bis dahin gemerkt.
  for (const key of [...ftStockPicks.keys()]) if (!told.ask.some(a => a.key === key)) ftStockPicks.delete(key);
  if (JSON.stringify(ftStock) !== before) await ftStockSave();
  return told;
}

/* ---------- Bescheid geben ---------- */
function ftStockLeft(vorrat, id, onChange){
  const left = vorrat.left(id);
  if (!left) return;
  const msg = left.now ? `${left.name}: noch ${left.now}` : `${left.name} ist jetzt leer`;
  if (onChange) ftToastWithUndo(msg, onChange, 'Ändern'); else ftToast(msg);
}
// Zum ersten Mal ohne Frage zugeordnet: zeigen, wovon abgezogen wurde. „Hinzugefügt“ darf erst ausreden.
async function ftStockTell(vorrat, { food, good }){
  for (let i = 0; i < 20 && document.querySelector('.toast'); i++) await ftDelay(300);
  ftStockLeft(vorrat, good.id, () => ftStockChange(vorrat, food, good));
}
async function ftStockChange(vorrat, food, wrong){
  const goods = vorrat.others(food, wrong), reply = await ftStockAsk(vorrat, { food, goods });
  if (!reply || (reply.good && reply.good.id === wrong.id)) return;
  vorrat.link(food, null, reply.good ? [wrong] : goods);
  if (reply.good){
    vorrat.link(food, reply.good, goods);
    ftStockPicks.set(food.barcode ? `off_${food.barcode}` : food.id, reply.good.id);
  }
  // Was vom falschen Artikel abgezogen wurde, wird neu gerechnet
  Object.values(ftStock.days).forEach(w => { if (w.rows.some(r => r[1] === wrong.id)) w.open = true; });
  await ftStockSave();
  await ftStockReport();
  if (reply.good) ftStockLeft(vorrat, reply.good.id);
}

/* ---------- Fragen ---------- */
// Gefragt wird nur im Essenstracker und nie über ein offenes Fenster hinweg.
async function ftStockMayAsk(){
  for (let i = 0; i < 40; i++){
    const here = app.querySelector('.ft-day-stage') || document.getElementById('ftSearchResults');
    if (here && !document.hidden && !ftOverlays.querySelector('.sheet, .modal')) return true;
    if (!here && i > 9) return false;
    await ftDelay(300);
  }
  return false;
}
// Ergebnis: { good, size } nach „Ja“, { good: null } nach „Nein“, null = ohne Antwort geschlossen
function ftStockAsk(vorrat, { food, goods, size, which }){
  const one = goods[0], esc = ftEscapeHTML;
  const stock = g => { const left = vorrat.left(g.id); return left && left.now ? `<br><small>noch ${esc(left.now)}</small>` : ''; };
  const title = size ? `Wie viel ist in einer Packung ${esc(one.name)}?` : which ? 'Welcher Artikel war es?' : goods.length > 1 ? 'Welcher Artikel im Vorrat ist das?' : `Ist das euer ${esc(one.name)}?`;
  const body = size ? `
      <div class="field-label" style="margin-top:0;">${one.unit === 'ml' ? 'Milliliter' : 'Gramm'} pro Packung</div>
      <input class="text-input" id="ftStockSize" type="number" inputmode="decimal" placeholder="z. B. 400">
      <button class="ft-btn-primary" id="ftStockOk" type="button" style="margin-top:14px;">Speichern</button>
      <button class="ft-btn-ghost" id="ftStockLater" type="button">Überspringen</button>
      <button class="ft-btn-ghost" id="ftStockNo" type="button">Das ist ein anderer Artikel</button>` : `
      <div class="ft-list-note">Eingetragen: ${esc(food.name)}. ${which ? 'Davon ist mehreres im Vorrat.' : 'Danach nimmt der Tracker es von selbst aus dem Vorrat.'}</div>
      ${goods.length > 1
        ? goods.map((g, i) => `<button class="ft-btn-ghost" data-ft-stock-good="${i}" type="button">${esc(g.name)}${stock(g)}</button>`).join('')
        : '<button class="ft-btn-primary" data-ft-stock-good="0" type="button">Ja</button>'}
      <button class="ft-btn-ghost" id="ftStockNo" type="button">${goods.length > 1 ? 'Keiner davon' : 'Nein'}</button>`;
  return new Promise(resolve => {
    ftOpenOverlay(`
      <div class="modal" id="ftStockModal">
        <div class="modal-head"><div class="modal-title">${title}</div><button class="sheet-close" id="ftStockClose" aria-label="Schließen">${ftIconX()}</button></div>
        <div class="modal-body">${body}</div>
      </div>`, { type: 'modal' });
    const modal = document.getElementById('ftStockModal');
    // Auch Zurück-Taste und Tipp daneben schließen das Fenster
    const gone = new MutationObserver(() => { if (!modal.isConnected) finish(null); });
    gone.observe(ftOverlays, { childList: true });
    const finish = reply => { gone.disconnect(); resolve(reply); };
    const close = reply => { ftCloseOverlay(); finish(reply); };
    document.getElementById('ftStockClose').onclick = () => close(null);
    modal.querySelectorAll('[data-ft-stock-good]').forEach(b => { b.onclick = () => close({ good: goods[+b.dataset.ftStockGood] }); });
    const no = document.getElementById('ftStockNo'), later = document.getElementById('ftStockLater'), ok = document.getElementById('ftStockOk');
    if (no) no.onclick = () => close({ good: null });
    if (later) later.onclick = () => close(null);
    if (ok) ok.onclick = () => {
      const n = parseFloat(document.getElementById('ftStockSize').value);
      if (!(n > 0 && n <= 100000)){ ftToast('Bitte eine Menge eingeben'); return; }
      close({ good: one, size: n });
    };
  });
}

/* ---------- Einstellungen ---------- */
function ftStockSettingsHTML(){
  const paired = ftStockPaired(), on = ftStock.on && paired;
  return ftSettingsAccordionSection('vorrat', 'Vorrat', `
    <div style="padding:14px 16px;">
      <div class="ft-stock-row">
        <div>
          <div class="result-name">Aus dem Vorrat nehmen</div>
          <div class="result-sub">${paired ? 'Was du hier einträgst, wird im gemeinsamen Vorrat abgezogen.' : 'Verbinde zuerst die Vorrat-App auf diesem Gerät: dort unter Einstellungen, „Gemeinsam nutzen“.'}</div>
        </div>
        <button class="toggle-switch ${on ? 'on' : ''}" id="ftStockToggle" type="button" role="switch" aria-checked="${on}" aria-label="Aus dem Vorrat nehmen" ${paired ? '' : 'disabled'}><span class="toggle-knob"></span></button>
      </div>
      ${paired ? '<div class="ft-list-note" style="margin:12px 0 0;">Es zählt, ob der Schalter beim Eintragen an ist. Gekochtes und Essen per Foto oder Text bleibt außen vor.</div>' : ''}
    </div>
  `, on ? 'An' : '');
}
function ftStockWireSettings(refresh){
  const btn = document.getElementById('ftStockToggle');
  if (!btn || btn.disabled) return;
  btn.onclick = async () => {
    btn.disabled = true;
    if (!ftStock.on){
      try{ await ftStockImport(); }
      catch(e){ btn.disabled = false; ftToast('Die Vorrat-App ist gerade nicht erreichbar'); return; }
      ftStock.on = true; ftStock.since = Date.now();
    } else ftStock.on = false;
    await ftStockSave();
    if (document.getElementById('ftStockToggle')) refresh();
    ftStockReport();
  };
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && foodTrackerLoaded) ftStockReport(); });
