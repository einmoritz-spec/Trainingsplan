/* ---------------------------------------------------
   15c-food-add.js
   ---------------------------------------------------
   Essenstracker: "Lebensmittel hinzufügen"-Seite (Suche, Favoriten,
   Zuletzt genutzt, gespeicherte Mahlzeiten), Mengen-Modal, Eintrag-CRUD,
   eigenes Lebensmittel anlegen, Mahlzeit speichern/anwenden, Barcode-
   Scanner.

   Teil des Splits von 15-food-tracker.js — siehe Kopfkommentar in
   15a-food-core.js für die Gesamtübersicht und Beweggründe.

   Setzt voraus, dass 15a-food-core.js (State, Suche, OFF-Netzwerk,
   Overlay-/Toast-Helfer, Icons) und 15b-food-day.js (renderFoodTracker,
   für die Rückkehr zur Tagesansicht) bereits geladen sind.
--------------------------------------------------- */

/* ============ Seite: Lebensmittel hinzufügen ============
   War früher ein Bottom-Sheet-Overlay über der Tagesansicht — jetzt eine eigene, vollwertige
   Seite (wie renderFoodStats() etc.), aus zwei Gründen:
   1. Ein Bottom-Sheet mit eigener visualViewport-Höhenberechnung (siehe ftApplyOverlayViewport)
      bleibt auf Android/iOS störanfällig, sobald die Tastatur ein-/ausblendet (leichtes
      Nachfedern/Springen) — eine normale Seite dagegen nutzt den ganz gewöhnlichen
      Dokumentfluss, den der Browser für Tastatur-Ein-/Ausblenden nativ und zuverlässig
      handhabt, exakt wie bei jeder anderen Texteingabe-Seite der App.
   2. Als eigene Seite lässt sich unmöglich "im Hintergrund weiterscrollen" (kein Hintergrund
      mehr vorhanden, der Inhalt IST die Seite) — das Scroll-Lock/Viewport-Gefrickel für diesen
      Anwendungsfall entfällt komplett.
   Das Suchfeld wird bewusst NICHT mehr automatisch fokussiert (kein autofocus/`.focus()` beim
   Öffnen) — die Seite startet im normalen Such-losen "Durchstöbern"-Zustand (Favoriten/Zuletzt/
   Eigene/Gespeicherte Mahlzeiten, siehe ftRenderDefaultResults()), die Tastatur öffnet sich erst
   nach einem echten Tap auf das Suchfeld selbst, wie bei jedem gewöhnlichen Eingabefeld. */
let ftAddSheetMeal = null;
let ftAddSheetSearchToken = 0;
// Aktiv, während "Auto-Mahlzeit für X" aus den Einstellungen heraus zusammengestellt wird
// (siehe ftOpenAutoMealBuilder(), 15b-food-day.js) — die ganz normale "Lebensmittel
// hinzufügen"-Seite (renderFtAddFood()) bekommt dadurch oben eine zusätzliche Sammel-Leiste;
// ein Antippen eines Lebensmittels landet dann NICHT im heutigen Tag, sondern in
// ftAutoMealBuilder.items (siehe ftWireResultRows() unten). null = normaler Modus.
let ftAutoMealBuilder = null;
// "Eigene Lebensmittel" und "Gespeicherte Mahlzeiten" starten standardmäßig eingeklappt (siehe
// ftRenderDefaultResults() unten) — im Gegensatz zu "Favoriten"/"Zuletzt in ..." wachsen diese
// beiden Listen mit der Zeit potenziell stark an und sind seltener der direkte Einstieg (man
// tippt meist ein bereits kürzlich genutztes Lebensmittel an). Nur MANUELLES Auf-/Zuklappen
// wird hier gemerkt (kein Zeit-Default wie bei den Mahlzeiten-Akkordeons in 15b-food-day.js) —
// bleibt für die Dauer der Sitzung erhalten, damit ein einmal geöffneter Abschnitt beim Tippen/
// Favorisieren nicht bei jedem Re-Render wieder zuklappt.
let ftAddSheetOpenSections = {};

function goFtAddFood(meal, push){
  if (push !== false) pushView('foodAddMeal', { meal });
  renderFtAddFood(meal);
}
// Öffnet dieselbe "Lebensmittel hinzufügen"-Seite im Sammel-Modus (siehe ftAutoMealBuilder
// oben) — aufgerufen aus den Einstellungen (15b-food-day.js), damit man eine Auto-Mahlzeit
// direkt aus einzelnen Lebensmitteln bauen kann, statt vorher zwingend eine "gespeicherte
// Mahlzeit" über den Umweg "Als Mahlzeit speichern" bei einer echten Tages-Mahlzeit anlegen zu
// müssen. Landet am Ende trotzdem als ganz normale ftSavedMeals-Vorlage (siehe
// ftFinishAutoMealBuilder() weiter unten) — alles andere (Auswahl-Dropdown, automatisches
// Eintragen, Löschen-Aufräumen) funktioniert dadurch ohne jede Sonderbehandlung weiter.
function goFtAutoMealBuilder(meal){
  ftAutoMealBuilder = { meal, items: [] };
  pushView('foodAutoMealBuilder', { meal });
  renderFtAddFood(meal);
}

/* ============ Eintragen-Menü ============
   Öffnet sich über den festen Knopf der Tagesansicht (softFoodCtaHTML(), 21-soft-ui.js) und
   bündelt alle Wege, etwas einzutragen. Die Mahlzeit ist vorgewählt und gilt für Suche, Barcode
   und gespeicherte Mahlzeiten; die Essensliste bringt ihre Mahlzeiten selbst mit. */
const FT_MEAL_SHORT = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snacks: 'Snacks' };
// Heute zählt die Uhrzeit. Beim Nachtragen an anderen Tagen die erste noch leere Hauptmahlzeit.
function ftSuggestedMeal(iso){
  const current = ftCurrentMeal(iso);
  if (current) return current;
  if (iso === ftTodayISO()) return 'snacks';
  const day = ftGetDay(iso);
  return ['breakfast', 'lunch', 'dinner'].find(m => !day[m].length) || 'snacks';
}
function ftOpenAddSheet(){
  ftAddSheetMeal = ftSuggestedMeal(ftCurrentDate);
  ftOpenOverlay(`
    <div class="sheet" id="ftAddSheet" role="dialog" aria-label="Eintragen">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">Eintragen</div>
        <button class="sheet-close" id="ftAddClose" aria-label="Schließen">${ftIconX()}</button>
      </div>
      <div class="sheet-body">
        <div class="unit-toggle ft-add-meals" role="group" aria-label="Mahlzeit">
          ${FT_MEAL_KEYS.map(m => `<button type="button" data-add-meal="${m}" aria-label="${FT_MEAL_LABELS[m]}">${FT_MEAL_SHORT[m]}</button>`).join('')}
        </div>
        <button class="soft-cta-main ft-add-search" id="ftAddSearch" type="button">${softIcon('search', 18)}<span>Lebensmittel suchen</span></button>
        <div class="soft-tiles ft-add-tiles">
          <button class="soft-tile" id="ftAddPhoto" type="button">${softIcon('camera', 24)}<span>Foto</span></button>
          <button class="soft-tile" id="ftAddScan" type="button">${softIcon('barcode', 24)}<span>Barcode</span></button>
          <button class="soft-tile" id="ftAddSaved" type="button">${softIcon('bowl', 24)}<span>Mahlzeiten</span></button>
          <button class="soft-tile" id="ftAddList" type="button">${softIcon('list', 24)}<span>Essensliste</span></button>
        </div>
      </div>
    </div>
  `);
  const mealBtns = ftOverlays.querySelectorAll('[data-add-meal]');
  const markMeal = () => mealBtns.forEach(b => {
    const on = b.dataset.addMeal === ftAddSheetMeal;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
  mealBtns.forEach(b => { b.onclick = () => { ftAddSheetMeal = b.dataset.addMeal; markMeal(); }; });
  markMeal();
  document.getElementById('ftAddClose').onclick = ftCloseOverlay;
  document.getElementById('ftAddSearch').onclick = () => {
    const meal = ftAddSheetMeal;
    // Erst weiter, wenn der Verlaufseintrag des Menüs weg ist: history.back() läuft verzögert
    // und nähme sonst die gerade geöffnete Suchseite wieder zurück.
    window.addEventListener('popstate', () => setTimeout(() => goFtAddFood(meal), 0), { once: true });
    ftCloseOverlay();
  };
  document.getElementById('ftAddPhoto').onclick = () => ftOpenPhotoSheet(ftAddSheetMeal);
  document.getElementById('ftAddScan').onclick = ftOpenScanner;
  document.getElementById('ftAddSaved').onclick = ftOpenSavedMealsSheet;
  document.getElementById('ftAddList').onclick = () => ftOpenFoodListSheet();
}
function ftOpenSavedMealsSheet(){
  const rows = ftSavedMeals.map(sm => {
    const kcal = Math.round(ftSumItemMacros(ftResolveSavedMealItems(sm).baseItems).kcal);
    const n = sm.items.length;
    return `
      <button class="result-row ft-saved-pick" type="button" data-pick-meal="${sm.id}">
        <span class="result-main"><span class="result-name">${ftEscapeHTML(sm.name)}</span><span class="result-sub">${n} ${n === 1 ? 'Zutat' : 'Zutaten'} · ${kcal.toLocaleString('de-DE')} kcal</span></span>
        ${softIcon('right', 16)}
      </button>`;
  }).join('');
  ftOpenOverlay(`
    <div class="sheet" id="ftSavedSheet" role="dialog" aria-label="Gespeicherte Mahlzeiten">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div class="sheet-title">Gespeicherte Mahlzeiten</div>
        <button class="sheet-close" id="ftSavedClose" aria-label="Schließen">${ftIconX()}</button>
      </div>
      <div class="sheet-body">
        ${rows
          ? `<div class="ft-list-note">Wird bei ${FT_MEAL_LABELS[ftAddSheetMeal]} eingetragen.</div>${rows}`
          : `<div class="ft-list-note">Noch keine gespeichert. Klappe im Tag eine Mahlzeit auf und tippe auf „Als Mahlzeit speichern“.</div>`}
      </div>
    </div>
  `);
  document.getElementById('ftSavedClose').onclick = ftCloseOverlay;
  ftOverlays.querySelectorAll('[data-pick-meal]').forEach(b => { b.onclick = () => ftApplySavedMeal(b.dataset.pickMeal); });
}

function renderFtAddFood(meal){
  ftApplyTheme();
  ftAddSheetMeal = meal;
  const building = ftAutoMealBuilder && ftAutoMealBuilder.meal === meal;
  app.innerHTML = `
    ${sdHeaderHTML(!building ? FT_MEAL_LABELS[meal]
      : isSoftStyle() ? `${FT_MEAL_LABELS[meal]}<span class="sd-title-sub">Automatisch, solange noch leer</span>`
      : `Auto-Mahlzeit · ${FT_MEAL_LABELS[meal]}`, 'ftAddBackBtn')}
    ${building ? `<div id="ftAmbWrap">${ftAutoMealBuilderBarHTML()}</div>` : ''}
    <div class="search-wrap">
      <input class="search-input" id="ftFoodSearchInput" placeholder="Lebensmittel suchen …" autocomplete="off" enterkeyhint="search" inputmode="search">
      <button class="icon-btn" id="ftOffSearchBtn" title="Online suchen" aria-label="Online suchen">${ftIconSearch()}</button>
      <button class="icon-btn" id="ftScanBtn" title="Barcode scannen">${ftIconBarcode()}</button>
    </div>
    <div id="ftSearchResults"></div>
    ${building && isSoftStyle() ? `<div class="ft-add-bar" id="ftAmbFoot">${ftAutoMealFinishHTML()}</div>` : ''}
  `;
  document.getElementById('ftAddBackBtn').onclick = () => {
    ftAutoMealBuilder = null; // Zurück-Navigation bricht das Sammeln ab, ohne zu speichern
    history.back();
  };
  document.getElementById('ftScanBtn').onclick = ftOpenScanner;
  if (building) ftWireAutoMealBuilderBar();
  const input = document.getElementById('ftFoodSearchInput');
  // Die Online-Suche wird NICHT mehr automatisch beim Tippen ausgelöst (kein Debounce-Timer
  // mehr). Open Food Facts erlaubt nur 10 Suchanfragen pro Minute pro IP und rät in der Doku
  // ausdrücklich von "Suche während des Tippens" ab — genau daher kamen die ständigen
  // "gerade nicht verfügbar"-Meldungen: ein einziges getipptes Wort konnte je nach Tipptempo
  // mehrere Anfragen kosten, das Budget war nach ein, zwei Suchen aufgebraucht.
  // Jetzt: lokale Treffer (Basisliste/Eigene) erscheinen weiterhin sofort beim Tippen, die
  // Online-Abfrage startet erst auf Bestätigung — Enter/Suchtaste der Tastatur oder Lupe.
  input.addEventListener('input', ()=>{
    const value = input.value;
    if(!value.trim()){ ftHandleSearchInput(value); return; } // sofort zurück zur Startansicht
    ftShowLocalResultsOnly(value);
  });
  const runOnlineSearch = () => {
    const value = input.value;
    if(!value.trim()){ ftHandleSearchInput(value); return; }
    input.blur(); // Tastatur schließen, damit die Trefferliste sichtbar wird
    ftHandleSearchInput(value);
  };
  input.addEventListener('keydown', (e)=>{
    if(e.key === 'Enter'){ e.preventDefault(); runOnlineSearch(); }
  });
  document.getElementById('ftOffSearchBtn').onclick = runOnlineSearch;
  ftRenderDefaultResults();
}

function ftRenderDefaultResults(){
  const box = document.getElementById('ftSearchResults');
  const meal = ftAddSheetMeal;
  const favFoods = ftFavorites.map(ftGetFoodById).filter(Boolean);
  const recentIds = ftRecent[meal] || [];
  // samt Lebensmitteln, die über eine Essensliste eingetragen wurden (15g-food-json.js)
  const recentFoods = ftMergeMatchedRecent(recentIds.map(ftGetFoodById).filter(Boolean), ftMatchedManualUsage(meal), ftRecentUsageMap());
  const customList = ftCustomFoods.filter(f => !f.recipe);
  const recipeList = ftCustomFoods.filter(f => f.recipe);
  let html = '';
  if(favFoods.length) html += ftSection('Favoriten', favFoods);
  const soft = isSoftStyle();
  if(recentFoods.length) html += ftRecentSection(soft ? (meal === 'snacks' ? 'Zuletzt bei Snacks' : `Zuletzt zum ${FT_MEAL_LABELS[meal]}`) : 'Zuletzt in ' + FT_MEAL_LABELS[meal].toLowerCase(), recentFoods);
  if(soft) html += '<div class="mg-list">';
  if(recipeList.length) html += ftAccordionSection('recipes', 'Eigene Gerichte', recipeList.map(f => ftResultRowHTML(f)).join(''), recipeList.length);
  if(customList.length) html += ftAccordionSection('custom', 'Eigene Lebensmittel', customList.map(f => ftResultRowHTML(f)).join(''), customList.length);
  if(!ftAutoMealBuilder) html += ftAccordionSection('saved', 'Gespeicherte Mahlzeiten', ftSavedMealsListHTML(), ftSavedMeals.length);
  if(soft) html += '</div>';
  html += `<div class="ft-new-row"><button class="ft-btn-ghost" id="ftNewCustomFoodBtn">+ Lebensmittel</button><button class="ft-btn-ghost" id="ftNewRecipeBtn">+ Gericht</button></div>`;
  box.innerHTML = html;
  ftWireResultRows(box);
  ftWireAccordionToggles(box);
  const newBtn = document.getElementById('ftNewCustomFoodBtn');
  // Bugfix: newBtn.onclick = ftOpenCustomFoodForm (direkte Referenz) hätte dem Handler den
  // Klick-Event als ersten Parameter übergeben — ftOpenCustomFoodForm(prefillBarcode) hätte
  // das MouseEvent-Objekt fälschlich als "prefillBarcode" interpretiert (truthy!), wodurch der
  // Titel fälschlich "Produkt nicht gefunden" gezeigt und ein kaputter Barcode-Wert am neuen
  // Lebensmittel hinterlegt worden wäre. Wrapper-Funktion ruft stattdessen ohne Argument auf.
  if(newBtn) newBtn.onclick = () => ftOpenCustomFoodForm();
  const recipeBtn = document.getElementById('ftNewRecipeBtn');
  if(recipeBtn) recipeBtn.onclick = () => ftOpenNewRecipe();
}
// Eingeklapptes Akkordeon für Listen, die nicht ständig offen herumstehen müssen (siehe
// ftAddSheetOpenSections oben) — bewusst dasselbe .muscle-group-Muster wie auf der Startseite
// (homeMealsAccordionBodyHTML() etc., 07-home.js), damit es sich stimmig ins übrige Design
// einfügt statt eine dritte eigene Akkordeon-Optik einzuführen.
function ftAccordionSection(key, label, bodyHTML, count){
  const open = !!ftAddSheetOpenSections[key];
  return `
    <div class="muscle-group" style="margin-top:16px;" data-accordion-key="${key}">
      <button class="muscle-group-header" type="button" data-accordion-toggle="${key}">
        <span class="mg-name">${label}</span>
        <span class="mg-meta">${count ? `<span>${count}</span>` : ''}<span class="mg-arrow">${open ? '▾' : '▸'}</span></span>
      </button>
      <div class="muscle-group-body" style="display:${open ? 'block' : 'none'};">${bodyHTML}</div>
    </div>
  `;
}
function ftWireAccordionToggles(box){
  box.querySelectorAll('[data-accordion-toggle]').forEach(btn=>{
    btn.onclick = ()=>{
      const key = btn.dataset.accordionToggle;
      ftAddSheetOpenSections[key] = !ftAddSheetOpenSections[key];
      ftRenderCurrentResults();
    };
  });
}
function ftSavedMealsListHTML(){
  if(!ftSavedMeals.length) return `<div class="no-results">Keine gespeicherten Mahlzeiten.</div>`;
  return ftSavedMeals.map(m=>`
    <div class="result-row" data-saved-meal="${m.id}">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(m.name)}</div><div class="result-sub">${m.items.length} Positionen</div></div>
      <button class="result-star" data-del-meal="${m.id}" title="Löschen">${ftIconTrash()}</button>
    </div>
  `).join('');
}
function ftSection(label, foods){
  return `<div class="ft-section-label">${label}</div>` + ftResultCardHTML(foods.map(f => ftResultRowHTML(f)).join(''));
}
// Stil „Weich“: Treffer liegen gesammelt auf einer Karte statt lose auf dem Grund.
function ftResultCardHTML(rowsHTML){
  return isSoftStyle() ? `<div class="result-card">${rowsHTML}</div>` : rowsHTML;
}
// Wie ftSection(), zusätzlich mit der zuletzt gegessenen Menge (damit ist der Dialog vorbelegt).
function ftRecentSection(label, foods){
  const matched = ftMatchedManualUsage(), lastUsed = ftRecentUsageMap();
  return `<div class="ft-section-label">${label}</div>` + ftResultCardHTML(foods.map(f => {
    const a = ftLastAmountFor(f.id, matched, lastUsed);
    if(!a || !a.amountG) return ftResultRowHTML(f);
    const amount = `${formatGermanNumber(a.amountG)} g`;
    // „Weich“: nur das, was beim erneuten Eintragen zählt, die letzte Menge und ihre Kalorien.
    if(isSoftStyle()) return ftResultRowHTML(f, '', `${amount} · ${Math.round(f.kcal * a.amountG / 100).toLocaleString('de-DE')} kcal`);
    return ftResultRowHTML(f, `zuletzt ${amount}`);
  }).join(''));
}
function ftResultRowHTML(food, amountText, subText){
  const isFav = ftFavorites.includes(food.id);
  const isCustom = food.id.startsWith('c_');
  let context = '';
  if(food.brand) context = ftEscapeHTML(food.brand);
  else if(food.cat && FOOD_CATEGORIES[food.cat]) context = FOOD_CATEGORIES[food.cat];
  if(food.recipe) context = 'Gericht';
  const sub = subText || [context, `${food.kcal} kcal/100g`, amountText].filter(Boolean).join(' · ');
  return `
    <div class="result-row" data-food-id="${food.id}">
      <div class="result-main"><div class="result-name">${ftEscapeHTML(food.name)}</div><div class="result-sub">${sub}</div></div>
      ${food.recipe
        ? `<button class="result-star" data-edit-recipe="${food.id}" title="Gericht bearbeiten">${ftIconPencil()}</button>`
        : isCustom
        ? `<button class="result-star" data-del-food="${food.id}" title="Löschen">${ftIconTrash()}</button>`
        // Reserviert exakt denselben Platz wie der Löschen-Button oben, nur unsichtbar
        // (visibility statt display:none, damit das Layout identisch bleibt) — sonst rutscht
        // der Stern bei Basislisten-Treffern (kein eigenes Lebensmittel, also kein
        // Löschen-Button) weiter nach rechts als bei eigenen/löschbaren Lebensmitteln in
        // derselben Liste, was optisch wie eine krumme, nicht ausgerichtete Spalte wirkt.
        : `<button class="result-star" style="visibility:hidden;" aria-hidden="true" tabindex="-1">${ftIconTrash()}</button>`
      }
      <button class="result-star" data-fav-id="${food.id}">${ftIconStar(isFav)}</button>
    </div>
  `;
}
function ftWireResultRows(box){
  box.querySelectorAll('.result-row[data-food-id]').forEach(row=>{
    row.addEventListener('click', (ev)=>{
      if(ev.target.closest('[data-fav-id], [data-del-food], [data-edit-recipe]')) return;
      const food = ftGetFoodById(row.dataset.foodId);
      if(ftAutoMealBuilder){
        // Sammel-Modus (siehe goFtAutoMealBuilder()/ftAutoMealBuilder oben): die Menge wird
        // ganz normal über das gewohnte Mengen-Modal abgefragt, landet danach aber NICHT im
        // heutigen Tag, sondern in der Sammel-Liste — daher hier `null` als editCtx (kein
        // Bearbeiten eines bestehenden Eintrags) und ein eigenes onSave statt der
        // Standard-Übernahme in ftOpenQuantityModal().
        ftOpenQuantityModal(food, null, { onSave: (amountG, mode, pieceCount) => {
          ftAutoMealBuilderAddItem(food, amountG, mode, pieceCount);
        }});
      } else {
        ftOpenQuantityModal(food);
      }
    });
  });
  box.querySelectorAll('[data-fav-id]').forEach(btn=>{
    btn.onclick = (ev)=>{
      ev.stopPropagation();
      ftToggleFavorite(btn.dataset.favId);
      ftRenderCurrentResults();
    };
  });
  box.querySelectorAll('[data-del-food]').forEach(btn=>{
    btn.onclick = (ev)=>{
      ev.stopPropagation();
      ftDeleteCustomFood(btn.dataset.delFood);
    };
  });
  box.querySelectorAll('[data-edit-recipe]').forEach(btn=>{
    btn.onclick = (ev)=>{
      ev.stopPropagation();
      ftOpenRecipeSheet(btn.dataset.editRecipe);
    };
  });
  box.querySelectorAll('[data-del-meal]').forEach(btn=>{
    btn.onclick = (ev)=>{
      ev.stopPropagation();
      ftDeleteSavedMeal(btn.dataset.delMeal);
    };
  });
  box.querySelectorAll('[data-saved-meal]').forEach(row=>{
    row.addEventListener('click', (ev)=>{
      if(ev.target.closest('[data-del-meal]')) return;
      // Im Sammel-Modus ergibt "eine andere gespeicherte Mahlzeit übernehmen" keinen Sinn
      // (man baut hier gerade erst eine neue zusammen) — außerdem würde ftApplySavedMeal()
      // sonst versehentlich direkt in den heutigen Tag eintragen.
      if(ftAutoMealBuilder) return;
      ftApplySavedMeal(row.dataset.savedMeal);
    });
  });
}
// Sammel-Leiste oben auf der "Lebensmittel hinzufügen"-Seite im Auto-Mahlzeit-Baumodus (siehe
// ftAutoMealBuilder oben) — kurzer Hinweistext, die bisher gesammelten Lebensmittel als
// kompakte Zeilenliste (gleiche Optik wie .food-list in der Tagesansicht) mit
// Entfernen-Buttons, und der abschließende "Fertig"-Button.
function ftAutoMealBuilderBarHTML(){
  const b = ftAutoMealBuilder;
  const rowsHTML = b.items.map((it, idx) => {
    const food = ftGetFoodById(it.sourceFoodId);
    const name = food ? (food.brand ? `${food.name} (${food.brand})` : food.name) : 'Lebensmittel';
    const amountLabel = it.unitMode === 'piece'
      ? `${formatGermanNumber(it.pieceCount)}× ${food && food.piece ? food.piece.label.replace(/^1\s*/,'') : 'Stück'}`
      : `${formatGermanNumber(it.amountG)} g`;
    return `
      <div class="food-row">
        <div class="food-row-main">
          <div class="food-row-name">${ftEscapeHTML(name)}</div>
          <div class="food-row-sub">${amountLabel}</div>
        </div>
        <div class="food-row-right">
          <button class="food-row-del" data-amb-remove="${idx}" title="Entfernen">${ftIconX()}</button>
        </div>
      </div>
    `;
  }).join('');
  // „Weich“: hier nur die gesammelten Lebensmittel, „Fertig“ liegt fest am unteren Rand.
  if(isSoftStyle()) return b.items.length ? `<div class="result-card">${rowsHTML}</div>` : '';
  return `
    <div class="no-results" style="text-align:left; padding:0 0 10px;">
      Diese Lebensmittel werden künftig automatisch für „${FT_MEAL_LABELS[b.meal]}" eingetragen,
      sobald diese Mahlzeit an einem Tag noch leer ist.
    </div>
    ${b.items.length ? `<div class="food-list" style="margin-bottom:10px;">${rowsHTML}</div>` : ''}
    ${ftAutoMealFinishHTML()}
  `;
}
function ftAutoMealFinishHTML(){
  const n = ftAutoMealBuilder.items.length;
  return `
    <button class="ft-btn-primary" id="ftAmbFinishBtn" ${n ? '' : 'disabled'}>
      Fertig${n ? ` · ${n} Position${n>1?'en':''}` : ''}
    </button>
  `;
}
function ftWireAutoMealBuilderBar(){
  const wrap = document.getElementById('ftAmbWrap');
  if(!wrap) return;
  wrap.querySelectorAll('[data-amb-remove]').forEach(btn=>{
    btn.onclick = () => {
      ftAutoMealBuilder.items.splice(Number(btn.dataset.ambRemove), 1);
      ftRefreshAutoMealBuilderBar();
    };
  });
  const finishBtn = document.getElementById('ftAmbFinishBtn');
  if(finishBtn) finishBtn.onclick = ftFinishAutoMealBuilder;
}
function ftRefreshAutoMealBuilderBar(){
  const wrap = document.getElementById('ftAmbWrap');
  if(!wrap) return;
  wrap.innerHTML = ftAutoMealBuilderBarHTML();
  const foot = document.getElementById('ftAmbFoot');
  if(foot) foot.innerHTML = ftAutoMealFinishHTML();
  ftWireAutoMealBuilderBar();
}
function ftAutoMealBuilderAddItem(food, amountG, mode, pieceCount){
  if(!ftAutoMealBuilder) return;
  ftPersistOffFoodIfNeeded(food);
  ftAutoMealBuilder.items.push({ sourceFoodId: food.id, amountG: Math.round(amountG), unitMode: mode, pieceCount });
  ftRefreshAutoMealBuilderBar();
}
// Schließt das Sammeln ab: speichert die Liste als ganz normale gespeicherte Mahlzeit
// (ftSavedMeals, dieselbe Datenform wie "Als Mahlzeit speichern" bei einer echten Tages-
// Mahlzeit erzeugt) und weist sie direkt als Auto-Mahlzeit für den entsprechenden Slot zu.
async function ftFinishAutoMealBuilder(){
  const b = ftAutoMealBuilder;
  if(!b || !b.items.length) return;
  const defaultName = `Auto · ${FT_MEAL_LABELS[b.meal]}`;
  const name = (await appPrompt('Name für diese Auto-Mahlzeit', { value: defaultName }) || '').trim();
  if(!name) return; // Abbruch, Sammlung bleibt erhalten, falls man sich nur vertippt hat
  const sm = { id: 'sm_'+Date.now()+'_'+Math.random().toString(36).slice(2,7), name, items: b.items };
  ftSavedMeals.push(sm);
  ftSave('savedMeals', ftSavedMeals);
  ftAutoMeals[b.meal] = sm.id;
  ftSave('autoMeals', ftAutoMeals);
  ftAutoMealBuilder = null;
  ftApplyAutoMealsUpcoming();
  ftToast('Auto-Mahlzeit gespeichert');
  history.back();
}
async function ftDeleteCustomFood(id){
  const food = ftCustomFoods.find(f=>f.id===id);
  if(!food) return;
  if(!await appConfirm(`„${food.name}“ löschen?`, { ok: 'Löschen' })) return;
  ftCustomFoods = ftCustomFoods.filter(f=>f.id!==id);
  ftSave('customFoods', ftCustomFoods);
  ftFavorites = ftFavorites.filter(f=>f!==id);
  ftSave('favorites', ftFavorites);
  ftRenderCurrentResults();
  ftToast('Gelöscht');
}
async function ftDeleteSavedMeal(id){
  const meal = ftSavedMeals.find(m=>m.id===id);
  if(!meal) return;
  if(!await appConfirm(`Mahlzeit „${meal.name}“ löschen?`, { ok: 'Löschen' })) return;
  ftSavedMeals = ftSavedMeals.filter(m=>m.id!==id);
  ftSave('savedMeals', ftSavedMeals);
  // Zeigte diese gespeicherte Mahlzeit gerade auf einen Auto-Eintrag (Einstellungen ›
  // "Automatisch täglich eintragen"), muss die Referenz mit weg — sonst bliebe eine verwaiste
  // ID in ftAutoMeals hängen, die ftApplyAutoMealsForDay() zwar sauber ignoriert (kein
  // Crash), aber ftSettingsBodyHTML() würde das zugehörige Dropdown dann fälschlich als "Kein
  // Auto-Eintrag" anzeigen, obwohl im Speicher noch die alte ID steht.
  let autoMealsChanged = false;
  FT_MEAL_KEYS.forEach(m => { if (ftAutoMeals[m] === id) { ftAutoMeals[m] = null; autoMealsChanged = true; } });
  if (autoMealsChanged) ftSave('autoMeals', ftAutoMeals);
  ftRenderCurrentResults();
  ftToast('Gelöscht');
}
function ftToggleFavorite(id){
  if(ftFavorites.includes(id)) ftFavorites = ftFavorites.filter(f=>f!==id);
  else {
    ftFavorites.push(id);
    // Ein favorisiertes Online-Ergebnis muss dauerhaft gespeichert werden (siehe
    // ftPersistOffFoodIfNeeded(), 15a-food-core.js) — sonst würde der Favorit nach dem
    // nächsten App-Start ins Leere zeigen, da ftOffMemCache (nur der flüchtige Treffer-Cache)
    // nicht über einen Neustart hinweg erhalten bleibt.
    ftPersistOffFoodIfNeeded(ftGetFoodById(id));
  }
  ftSave('favorites', ftFavorites);
}
let ftLastQuery = '';
// Wird nach Aktionen aufgerufen, die die Listen verändern (Favorit gesetzt, eigenes
// Lebensmittel/gespeicherte Mahlzeit gelöscht …). Wichtig: hier darf KEINE neue Online-Anfrage
// rausgehen — sonst hätte jeder Stern-Klick wieder Budget gekostet, obwohl der Nutzer gar nicht
// neu gesucht hat. Liegt das Ergebnis noch im Abfrage-Cache, wird es unverändert wieder
// angezeigt; sonst nur die lokalen Treffer plus der "Online suchen"-Button.
function ftRenderCurrentResults(){
  const input = document.getElementById('ftFoodSearchInput');
  if(input && input.value.trim()) ftHandleSearchInput(input.value, {cachedOnly: true});
  else ftRenderDefaultResults();
}

function ftLocalResultsHTML(q){
  const {recent, custom, saved, base} = ftSearchLocal(q);
  let html = '';
  if(recent.length) html += ftRecentSection('Zuletzt gegessen', recent);
  if(custom.length) html += ftSection('Eigene Lebensmittel', custom);
  // Bereits online gefundene/gescannte Produkte liegen dauerhaft auf dem Gerät und werden
  // hier ganz normal mitangezeigt — kein erneuter Online-Abruf nötig (siehe ftSearchLocal()).
  if(saved.length) html += ftSection('Bereits genutzt (offline)', saved);
  if(base.length) html += ftSection('Basisliste', base);
  if(!recent.length && !custom.length && !saved.length && !base.length) html += `<div class="no-results">Keine Treffer in deiner Liste.</div>`;
  return html;
}
function ftShowLocalResultsOnly(q){
  const box = document.getElementById('ftSearchResults');
  if(!box) return;
  // Kein automatischer Online-Abruf mehr (siehe renderFtAddFood()) — stattdessen ein
  // antippbarer Hinweis, der dieselbe Suche auslöst wie Enter/Lupe.
  box.innerHTML = ftLocalResultsHTML(q)
    + `<div class="ft-section-label">Online-Datenbank</div>`
    + `<button class="ft-btn-ghost" id="ftOffSearchTriggerBtn">Online nach „${ftEscapeHTML(q.trim())}“ suchen</button>`;
  ftWireResultRows(box);
  const trigger = document.getElementById('ftOffSearchTriggerBtn');
  if(trigger) trigger.onclick = () => {
    const input = document.getElementById('ftFoodSearchInput');
    if(input) input.blur();
    ftHandleSearchInput(q);
  };
}

async function ftHandleSearchInput(q, opts){
  ftLastQuery = q;
  const box = document.getElementById('ftSearchResults');
  if(!q.trim()){ ftRenderDefaultResults(); return; }
  // Nur-Cache-Modus (siehe ftRenderCurrentResults()): ohne bereits vorliegendes Ergebnis
  // nicht online gehen, sondern die lokale Ansicht mit Such-Button zeigen.
  if(opts && opts.cachedOnly && !ftOffQueryCacheGet(q.trim())){ ftShowLocalResultsOnly(q); return; }
  box.innerHTML = ftLocalResultsHTML(q) + `<div class="ft-section-label">Online-Datenbank</div><div class="loading-row" id="ftOffLoadingRow">Suche läuft …</div>`;
  ftWireResultRows(box);

  const token = ++ftAddSheetSearchToken;
  const { results: offResults, reason } = await ftOffSearch(q);
  if(token !== ftAddSheetSearchToken || ftLastQuery !== q) return; // veraltete Antwort
  const loadingRow = document.getElementById('ftOffLoadingRow');
  if(!loadingRow) return;
  if(offResults.length){
    // Treffer, die bereits im Offline-Abschnitt "Bereits genutzt" stehen (ftOffCache, siehe
    // ftSearchLocal()), hier auslassen — sonst stünde dasselbe Produkt zweimal in der Liste.
    const local = ftSearchLocal(q);
    const shownIds = new Set([...local.recent, ...local.saved].map(f => f.id));
    const fresh = offResults.filter(f => !shownIds.has(f.id));
    if(!fresh.length){
      loadingRow.outerHTML = `<div class="no-results">Keine weiteren Online-Treffer.</div>`;
      ftWireResultRows(box);
      return;
    }
    // Gleiches Prinzip wie ftRankFoods() für die lokalen Treffer: schon getrackte Online-
    // Ergebnisse zuerst, nach Häufigkeit sortiert.
    const lastUsed = ftRecentUsageMap();
    const sorted = fresh.slice().sort((a,b) => (lastUsed[b.id]||0) - (lastUsed[a.id]||0) || (ftFoodUsageCount[b.id]||0) - (ftFoodUsageCount[a.id]||0));
    loadingRow.outerHTML = ftResultCardHTML(sorted.map(f => ftResultRowHTML(f)).join(''));
  } else if(reason === 'offline'){
    // Echtes "kein Internet" (navigator.onLine meldet false, siehe ftOffSearch()).
    loadingRow.outerHTML = `<div class="no-results">Offline — nur lokale Treffer verfügbar.</div>`;
  } else if(reason === 'ratelimited'){
    // Open Food Facts erlaubt nur 10 Suchanfragen pro Minute (siehe Kommentar in
    // 15a-food-core.js) — ehrlicher Hinweis samt Wartezeit statt "nicht erreichbar", das den
    // Nutzer sonst fälschlich einen Verbindungsfehler suchen lässt.
    // Konkrete Restzeit statt pauschalem "ca. 1 Minute" — die App weiß dank des eigenen
    // Budget-Zählers bzw. des Retry-After-Headers, wann wieder gesucht werden darf.
    const wait = (typeof ftOffSearchWaitSeconds === 'function') ? ftOffSearchWaitSeconds() : 0;
    const waitTxt = wait > 0 ? ` Noch ca. ${wait} Sekunde${wait === 1 ? '' : 'n'}.` : '';
    loadingRow.outerHTML = `<div class="no-results">Zu viele Suchanfragen an die Online-Datenbank.${waitTxt}</div>`;
  } else if(reason === 'unreachable'){
    // Anfrage kam nicht durch, OBWOHL der Browser eine Verbindung meldet (z. B. CORS-Hänger,
    // kurzzeitiger API-Ausfall, DNS-Filterung einzelner Subdomains) — das fälschlich als
    // "Offline" zu bezeichnen, hätte den Nutzer nur auf die falsche Fährte geschickt, wenn
    // seine Internetverbindung nachweislich in Ordnung war.
    loadingRow.outerHTML = `<div class="no-results">Online-Datenbank gerade nicht erreichbar.</div><button class="ft-btn-ghost" id="ftOffRetryBtn">Erneut versuchen</button>`;
  } else if(reason === 'overloaded'){
    // Open Food Facts ist häufig überlastet (503) — das liegt am Server, nicht an der Eingabe.
    loadingRow.outerHTML = `<div class="no-results">Online-Datenbank ist gerade überlastet. Kurz warten und nochmal versuchen.</div><button class="ft-btn-ghost" id="ftOffRetryBtn">Erneut versuchen</button>`;
  } else {
    loadingRow.outerHTML = `<div class="no-results">Keine Online-Treffer.</div>`;
  }
  ftWireResultRows(box);
  const retry = document.getElementById('ftOffRetryBtn');
  if(retry) retry.onclick = () => ftHandleSearchInput(q);
}

/* ============ Mengen-Modal ============ */
// Siehe Verwendung in ftOpenQuantityModal(): merkt sich beim Fokussieren eines Mengenfelds
// dessen aktuellen Wert und leert das Feld sofort, damit direkt losgetippt werden kann statt
// erst die Vorbelegung markieren/löschen zu müssen. Bleibt das Feld beim Verlassen leer (kein
// neuer Wert eingegeben), wird der gemerkte Wert wiederhergestellt.
function ftWireClearOnFocus(input, onRestore){
  let rememberedValue = input.value;
  input.addEventListener('focus', () => {
    rememberedValue = input.value;
    input.value = '';
  });
  input.addEventListener('blur', () => {
    if (input.value.trim() === ''){
      input.value = rememberedValue;
      if (onRestore) onRestore();
    }
  });
}

let ftQtyContext = null; // {food}
// opts (optional) erlaubt die Wiederverwendung dieses Dialogs außerhalb des normalen
// Tages-Eintrags-Flows — z.B. beim Bearbeiten der ZUTATEN einer gespeicherten Mahlzeit-
// Vorlage (siehe ftOpenEditSavedMealSheet(), 15b-food-day.js): opts.onSave(amountG, mode,
// pieceCount) ersetzt dann das Standard-ftAddEntryToMeal()/ftUpdateEntryInMeal(), opts.onDelete
// ersetzt das Standard-ftRemoveEntry(). Ohne opts verhält sich alles exakt wie zuvor.
function ftOpenQuantityModal(food, editCtx, opts){
  if(!food) return;
  const { onSave, onDelete } = opts || {};
  ftQtyContext = {food};
  const hasPiece = !!food.piece;
  const isEdit = !!editCtx;
  // Vorbelegung: beim Bearbeiten eines bestehenden Eintrags dessen Menge, sonst — falls
  // dieses Lebensmittel schon einmal hinzugefügt wurde — die zuletzt dafür verwendete Menge
  // (ftLastAmountFor(), 15g-food-json.js) statt starr 100 g/1 Stück. "piece" nur
  // übernehmen, wenn dieses Lebensmittel überhaupt eine Stück-Option hat.
  const remembered = !isEdit ? ftLastAmountFor(food.id, ftMatchedManualUsage(), ftRecentUsageMap()) : null;
  const rememberedMode = remembered && remembered.unitMode === 'piece' && hasPiece ? 'piece' : (remembered ? 'g' : null);
  const startMode = isEdit ? (editCtx.unitMode === 'piece' ? 'piece' : 'g') : (rememberedMode || 'g');
  const startG = isEdit ? (editCtx.unitMode === 'g' ? editCtx.amountG : 100)
    : (rememberedMode === 'g' ? remembered.amountG : 100);
  const startPiece = isEdit ? (editCtx.unitMode === 'piece' ? editCtx.pieceCount : 1)
    : (rememberedMode === 'piece' ? remembered.pieceCount : 1);
  ftOpenOverlay(`
    <div class="modal" id="ftQtyModal">
      <div class="modal-head"><div class="modal-title">${ftEscapeHTML(food.name)}</div><button class="sheet-close" id="ftQtyClose">${ftIconX()}</button></div>
      <div class="modal-body">
        ${hasPiece ? `
        <div class="unit-toggle">
          <button id="ftUnitG">Gramm</button>
          <button id="ftUnitPiece">${ftEscapeHTML(food.piece.label.replace(/^1\s*/,''))}</button>
        </div>` : ''}
        <div id="ftQtyGramBlock" class="${startMode==='g' ? '' : 'hidden'}">
          <div class="qty-row">
            <button class="qty-btn" id="ftGMinus">–</button>
            <input class="qty-input" id="ftGInput" type="number" inputmode="decimal" value="${startG}">
            <button class="qty-btn" id="ftGPlus">+</button>
          </div>
        </div>
        <div id="ftQtyPieceBlock" class="${startMode==='piece' ? '' : 'hidden'}">
          <div class="qty-row">
            <button class="qty-btn" id="ftPMinus">–</button>
            <input class="qty-input" id="ftPInput" type="number" inputmode="decimal" step="0.5" value="${startPiece}">
            <button class="qty-btn" id="ftPPlus">+</button>
          </div>
        </div>
        <div class="qty-preview" id="ftQtyPreview"></div>
        <button class="ft-btn-primary" id="ftQtyAddBtn">${isEdit ? 'Aktualisieren' : 'Hinzufügen'}</button>
        ${isEdit ? `<button class="ft-btn-ghost" id="ftQtyDeleteBtn" style="color:var(--danger); border-color:var(--danger)">Eintrag löschen</button>` : ''}
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftQtyClose').onclick = ftCloseOverlay;
  if(hasPiece){
    document.getElementById(startMode==='g' ? 'ftUnitG' : 'ftUnitPiece').classList.add('active');
  }
  const gInput = document.getElementById('ftGInput');
  const pInput = document.getElementById('ftPInput');
  let mode = startMode;
  function updatePreview(){
    const amountG = mode==='g' ? (parseFloat(gInput.value)||0) : (parseFloat(pInput.value)||0) * food.piece.g;
    const factor = amountG/100;
    const kcal = Math.round(food.kcal*factor);
    const p = Math.round(food.p*factor*10)/10;
    const c = Math.round(food.c*factor*10)/10;
    const f = Math.round(food.f*factor*10)/10;
    // Ballaststoffe/Zucker/Salz nur einblenden, wenn für DIESES Lebensmittel überhaupt Werte
    // hinterlegt sind (siehe ftNormalizeOFF()/ftOpenCustomFoodForm()) — bewusst als
    // zusätzliche, kleine/unauffällige Zeile UNTER kcal/Makros statt gleichrangig daneben,
    // da diese Werte für die meisten Lebensmittel (v. a. die Basisliste) gar nicht vorliegen.
    const extraParts = [];
    if (food.fiber !== undefined) extraParts.push(`Ballaststoffe ${formatGermanNumber(Math.round(food.fiber*factor*10)/10)} g`);
    if (food.sugar !== undefined) extraParts.push(`Zucker ${formatGermanNumber(Math.round(food.sugar*factor*10)/10)} g`);
    if (food.salt !== undefined) extraParts.push(`Salz ${formatGermanNumber(Math.round(food.salt*factor*100)/100)} g`);
    document.getElementById('ftQtyPreview').innerHTML = `
      <div class="qty-preview-kcal">${kcal} kcal</div>
      <div class="qty-preview-macros"><span>P ${formatGermanNumber(p)} g</span><span>K ${formatGermanNumber(c)} g</span><span>F ${formatGermanNumber(f)} g</span></div>
      ${extraParts.length ? `<div class="qty-preview-extra">${extraParts.join(' · ')}</div>` : ''}
      ${typeof ftMicroQtyPreviewHTML === 'function' ? ftMicroQtyPreviewHTML(food, amountG) : ''}
    `;
  }
  gInput.addEventListener('input', updatePreview);
  pInput.addEventListener('input', updatePreview);
  // Feld beim Antippen leeren statt den vorbelegten Wert (100 g bzw. 1 Stück) stehen zu
  // lassen — sonst müsste man ihn erst mühsam markieren/löschen, bevor man selbst tippen
  // kann. Wird das Feld leer verlassen (kein neuer Wert eingegeben), springt es beim
  // Verlassen auf den zuletzt gültigen Wert zurück, damit die Vorschau/das Hinzufügen
  // nicht plötzlich auf 0 stehen.
  ftWireClearOnFocus(gInput, updatePreview);
  ftWireClearOnFocus(pInput, updatePreview);
  document.getElementById('ftGMinus').onclick = ()=>{ gInput.value = Math.max(0,(parseFloat(gInput.value)||0)-10); updatePreview(); };
  document.getElementById('ftGPlus').onclick = ()=>{ gInput.value = (parseFloat(gInput.value)||0)+10; updatePreview(); };
  if(hasPiece){
    document.getElementById('ftPMinus').onclick = ()=>{ pInput.value = Math.max(0,(parseFloat(pInput.value)||0)-0.5); updatePreview(); };
    document.getElementById('ftPPlus').onclick = ()=>{ pInput.value = (parseFloat(pInput.value)||0)+0.5; updatePreview(); };
    document.getElementById('ftUnitG').onclick = ()=>{
      mode='g'; document.getElementById('ftUnitG').classList.add('active'); document.getElementById('ftUnitPiece').classList.remove('active');
      document.getElementById('ftQtyGramBlock').classList.remove('hidden'); document.getElementById('ftQtyPieceBlock').classList.add('hidden');
      updatePreview();
    };
    document.getElementById('ftUnitPiece').onclick = ()=>{
      mode='piece'; document.getElementById('ftUnitPiece').classList.add('active'); document.getElementById('ftUnitG').classList.remove('active');
      document.getElementById('ftQtyPieceBlock').classList.remove('hidden'); document.getElementById('ftQtyGramBlock').classList.add('hidden');
      updatePreview();
    };
  }
  updatePreview();
  document.getElementById('ftQtyAddBtn').onclick = ()=>{
    const amountG = mode==='g' ? (parseFloat(gInput.value)||0) : (parseFloat(pInput.value)||0) * food.piece.g;
    if(amountG<=0){ ftToast('Bitte eine Menge angeben'); return; }
    const pieceCount = mode==='piece' ? (parseFloat(pInput.value)||0) : null;
    if(onSave){
      onSave(amountG, mode, pieceCount);
    } else if(isEdit){
      ftUpdateEntryInMeal(editCtx.meal, editCtx.entryId, food, amountG, mode, pieceCount);
    } else {
      ftAddEntryToMeal(food, amountG, mode, pieceCount);
    }
    ftCloseOverlay();
  };
  if(isEdit){
    document.getElementById('ftQtyDeleteBtn').onclick = ()=>{
      ftCloseOverlay();
      if(onDelete) onDelete(); else ftRemoveEntry(editCtx.meal, editCtx.entryId);
    };
  }
}

function ftOpenEditEntryModal(meal, entryId){
  const entry = ftGetDay(ftCurrentDate)[meal].find(e=>e.id===entryId);
  if(!entry) return;
  const food = ftGetFoodById(entry.sourceFoodId);
  if(!food){ ftToast('Lebensmittel nicht mehr verfügbar — nur Löschen möglich'); return; }
  ftOpenQuantityModal(food, {
    meal, entryId,
    amountG: entry.amountG,
    unitMode: entry.unitMode,
    pieceCount: entry.pieceCount,
  });
}

function ftUpdateEntryInMeal(meal, entryId, food, amountG, mode, pieceCount){
  const day = ftGetDay(ftCurrentDate);
  const entry = day[meal].find(e=>e.id===entryId);
  if(!entry) return;
  // Ein online gefundenes Lebensmittel muss beim Bearbeiten genauso dauerhaft gespeichert
  // werden wie beim erstmaligen Hinzufügen (siehe ftAddEntryToMeal() unten) — theoretisch
  // könnte "food" hier aus einem noch nicht persistierten ftOffMemCache-Treffer stammen, falls
  // der Eintrag in derselben Sitzung über einen frischen Suchtreffer bearbeitet wurde.
  ftPersistOffFoodIfNeeded(food);
  const factor = amountG/100;
  entry.kcal = food.kcal*factor; entry.p = food.p*factor; entry.c = food.c*factor; entry.f = food.f*factor;
  // fiber/sugar/salt (Ballaststoffe/Zucker/Salz) sind OPTIONALE Zusatzwerte — nicht jedes
  // Lebensmittel (v. a. die kuratierte Basisliste) hat sie hinterlegt, siehe food-data.js.
  // Fehlen sie am Lebensmittel, wird der Eintrag hier bewusst NICHT auf 0 gesetzt, sondern
  // bleibt undefined — sonst würde ein Update eines Eintrags mit z. B. 3g Ballaststoffen
  // (ursprünglich von OpenFoodFacts übernommen) diese beim Bearbeiten fälschlich auf 0
  // zurücksetzen, nur weil "food" hier evtl. aus einem anderen Kontext ohne diese Felder kommt.
  if (food.fiber !== undefined) entry.fiber = food.fiber*factor; else delete entry.fiber;
  if (food.sugar !== undefined) entry.sugar = food.sugar*factor; else delete entry.sugar;
  if (food.salt !== undefined) entry.salt = food.salt*factor; else delete entry.salt;
  entry.amountG = Math.round(amountG);
  entry.unitMode = mode;
  entry.pieceCount = pieceCount;
  ftSaveDays(ftCurrentDate);
  ftRememberAmount(food.id, mode, amountG, pieceCount);
  renderFoodTracker();
}

// Merkt sich die zuletzt für dieses Lebensmittel verwendete Menge (siehe Vorbelegung in
// ftOpenQuantityModal()) — wird bei jedem Hinzufügen/Bearbeiten eines Eintrags aktualisiert,
// die zuletzt eingegebene Menge zählt also, nicht die allererste.
function ftRememberAmount(foodId, unitMode, amountG, pieceCount){
  ftLastAmounts[foodId] = { unitMode, amountG: Math.round(amountG), pieceCount };
  ftSave('lastAmounts', ftLastAmounts);
}

function ftAddEntryToMeal(food, amountG, mode, pieceCount){
  // Ein online gefundenes Lebensmittel wird erst JETZT, beim tatsächlichen Hinzufügen, aus dem
  // rein flüchtigen Suchtreffer-Cache in den persistenten Cache übernommen (siehe
  // ftPersistOffFoodIfNeeded(), 15a-food-core.js) — vorher lag es nur in ftOffMemCache.
  ftPersistOffFoodIfNeeded(food);
  const factor = amountG/100;
  const entry = {
    id: 'e_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),
    name: food.brand ? `${food.name} (${food.brand})` : food.name,
    sourceFoodId: food.id,
    kcal: food.kcal*factor, p: food.p*factor, c: food.c*factor, f: food.f*factor,
    amountG: Math.round(amountG),
    unitMode: mode,
    pieceLabel: food.piece ? food.piece.label.replace(/^1\s*/,'') : null,
    pieceCount: pieceCount,
    ts: Date.now(),
  };
  // Ballaststoffe/Zucker/Salz nur übernehmen, wenn das Lebensmittel sie überhaupt hinterlegt
  // hat (siehe Kommentar in ftUpdateEntryInMeal()) — sonst fehlt das Feld am Eintrag komplett,
  // statt fälschlich 0 zu suggerieren.
  if (food.fiber !== undefined) entry.fiber = food.fiber*factor;
  if (food.sugar !== undefined) entry.sugar = food.sugar*factor;
  if (food.salt !== undefined) entry.salt = food.salt*factor;
  const day = ftGetDay(ftCurrentDate);
  day[ftAddSheetMeal].push(entry);
  ftSaveDays(ftCurrentDate);
  ftUpdateRecent(ftAddSheetMeal, food.id);
  ftRememberAmount(food.id, mode, amountG, pieceCount);
  ftBumpUsageCount(food.id);
  // Bleibt auf der "Lebensmittel hinzufügen"-Seite (statt wie früher beim Sheet-Overlay
  // automatisch zur Tagesansicht zurückzukehren) — so lässt sich direkt das nächste
  // Lebensmittel für dieselbe Mahlzeit hinzufügen, ohne die Seite jedes Mal neu öffnen zu
  // müssen. Suchfeld wird geleert und die Standardliste (jetzt mit dem frischen "Zuletzt"-
  // Eintrag) neu aufgebaut; die Tagesansicht selbst aktualisiert sich automatisch, sobald man
  // über den Zurück-Pfeil dorthin zurückkehrt (renderFoodTracker() liest ftDays neu ein).
  const input = document.getElementById('ftFoodSearchInput');
  if (input) input.value = '';
  ftRefreshAfterAdd();
  ftToast(input ? 'Hinzugefügt' : `Eingetragen bei ${FT_MEAL_LABELS[ftAddSheetMeal]}`);
}
// Nach dem Eintragen die Ansicht erneuern, von der aus eingetragen wurde: die „Lebensmittel
// hinzufügen“-Seite oder (Barcode/gespeicherte Mahlzeit aus dem Eintragen-Menü) der Tag selbst.
function ftRefreshAfterAdd(){
  if (document.getElementById('ftSearchResults')) ftRenderDefaultResults();
  else if (app.querySelector('.ft-day-stage')) renderFoodTracker();
}
function ftUpdateRecent(meal, foodId){
  let list = ftRecent[meal] || [];
  list = list.filter(id=>id!==foodId);
  list.unshift(foodId);
  ftRecent[meal] = list.slice(0,8);
  ftSave('recent', ftRecent);
}

/* ============ Eigenes Lebensmittel ============
   Optionaler Parameter prefillBarcode: wird gesetzt, wenn dieses Formular aus einem nicht in
   der Online-Datenbank gefundenen ODER wegen einer fehlgeschlagenen Anfrage nicht abfragbaren
   Scan heraus geöffnet wurde (siehe ftHandleScannedCode()) — der Barcode wird dann am
   gespeicherten Lebensmittel hinterlegt (food.barcode), damit derselbe Code beim nächsten Scan
   sofort wiedererkannt wird, ohne die Werte erneut eingeben zu müssen. Dritter optionaler
   Parameter failReason ('offline'|'unreachable', nur relevant wenn prefillBarcode gesetzt ist)
   steuert NUR den angezeigten Hinweistext: bei 'offline' steht wirklich kein Internet zur
   Verfügung (navigator.onLine meldet false); bei 'unreachable' kam die Anfrage aus einem
   anderen Grund nicht durch (z. B. kurzzeitiger API-Ausfall), OBWOHL eine Verbindung besteht —
   das fälschlich als "kein Internet" zu bezeichnen, würde den Nutzer nur auf die falsche
   Fährte schicken. */
function ftOpenCustomFoodForm(prefillBarcode, failReason){
  const titleByReason = { offline: 'Kein Internet', unreachable: 'Nicht erreichbar' };
  const hintByReason = {
    offline: `Keine Verbindung — Barcode ${ftEscapeHTML(prefillBarcode)} konnte nicht abgefragt werden. Trag die Werte einmalig ein, oder scanne erneut, sobald du wieder online bist.`,
    unreachable: `Barcode ${ftEscapeHTML(prefillBarcode)} konnte gerade nicht abgefragt werden (Online-Datenbank momentan nicht erreichbar). Trag die Werte einmalig ein, oder scanne später erneut.`,
  };
  ftOpenOverlay(`
    <div class="sheet" id="ftCustomSheet">
      <div class="sheet-handle"></div>
      <div class="sheet-head"><div class="sheet-title">${prefillBarcode ? (titleByReason[failReason] || 'Produkt nicht gefunden') : 'Eigenes Lebensmittel'}</div><button class="sheet-close" id="ftCustomClose">${ftIconX()}</button></div>
      <div class="sheet-body">
        ${prefillBarcode ? `<div class="no-results" style="text-align:left; padding:0 4px 14px;">${
          hintByReason[failReason] || `Barcode ${ftEscapeHTML(prefillBarcode)} ist nicht in der Online-Datenbank hinterlegt. Trag die Werte einmalig ein — beim nächsten Scan dieses Codes erkennt die App das Produkt dann automatisch.`
        }</div>` : ''}
        <div class="field-label">Name</div>
        <input class="text-input" id="ftCfName" placeholder="z. B. Mamas Linsensuppe">
        <div class="field-label">kcal pro 100 g</div>
        <input class="text-input" id="ftCfKcal" type="number" inputmode="decimal">
        <div class="field-label">Protein (g/100g)</div>
        <input class="text-input" id="ftCfP" type="number" inputmode="decimal">
        <div class="field-label">Kohlenhydrate (g/100g)</div>
        <input class="text-input" id="ftCfC" type="number" inputmode="decimal">
        <div class="field-label">Fett (g/100g)</div>
        <input class="text-input" id="ftCfF" type="number" inputmode="decimal">
        <div class="field-label">Stückgewicht (optional, in g)</div>
        <input class="text-input" id="ftCfPieceG" type="number" inputmode="decimal" placeholder="z. B. 55">
        <button type="button" class="ft-optional-toggle" id="ftCfMoreToggle">+ Weitere Nährwerte (optional)</button>
        <div id="ftCfMoreFields" class="hidden">
          <div class="field-label">Ballaststoffe (g/100g)</div>
          <input class="text-input" id="ftCfFiber" type="number" inputmode="decimal">
          <div class="field-label">Zucker (g/100g)</div>
          <input class="text-input" id="ftCfSugar" type="number" inputmode="decimal">
          <div class="field-label">Salz (g/100g)</div>
          <input class="text-input" id="ftCfSalt" type="number" inputmode="decimal">
        </div>
        <button class="ft-btn-primary" id="ftCfSave" style="margin-top:18px">Speichern</button>
      </div>
    </div>
  `);
  document.getElementById('ftCustomClose').onclick = ftCloseOverlay;
  document.getElementById('ftCfMoreToggle').onclick = (ev) => {
    const el = document.getElementById('ftCfMoreFields');
    const nowHidden = el.classList.toggle('hidden');
    ev.currentTarget.textContent = nowHidden ? '+ Weitere Nährwerte (optional)' : '– Weitere Nährwerte ausblenden';
  };
  document.getElementById('ftCfSave').onclick = ()=>{
    const name = document.getElementById('ftCfName').value.trim();
    const kcal = parseFloat(document.getElementById('ftCfKcal').value);
    if(!name || isNaN(kcal)){ ftToast('Name und kcal sind Pflicht'); return; }
    const pieceG = parseFloat(document.getElementById('ftCfPieceG').value);
    const food = {
      id: 'c_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
      name,
      kcal,
      p: parseFloat(document.getElementById('ftCfP').value)||0,
      c: parseFloat(document.getElementById('ftCfC').value)||0,
      f: parseFloat(document.getElementById('ftCfF').value)||0,
      piece: (!isNaN(pieceG) && pieceG>0) ? {label:'1 '+name, g:pieceG} : null,
      barcode: prefillBarcode || null,
    };
    // Ballaststoffe/Zucker/Salz bleiben unausgefüllt = "nicht bekannt" (Feld fehlt komplett),
    // nicht "0" — sonst würde ein einfach leer gelassenes Feld später fälschlich als "enthält
    // 0g Zucker" gewertet, statt als "dazu liegt keine Angabe vor" (siehe ftComputeTotals()
    // etc., die fehlende Felder korrekt einfach überspringen).
    const fiber = parseFloat(document.getElementById('ftCfFiber').value);
    const sugar = parseFloat(document.getElementById('ftCfSugar').value);
    const salt = parseFloat(document.getElementById('ftCfSalt').value);
    if(!isNaN(fiber)) food.fiber = fiber;
    if(!isNaN(sugar)) food.sugar = sugar;
    if(!isNaN(salt)) food.salt = salt;
    ftCustomFoods.push(food);
    ftSave('customFoods', ftCustomFoods);
    ftOpenQuantityModal(food);
  };
}

/* ============ Eigene Gerichte (selbst gekocht/gebacken) ============
   Ein Gericht ist technisch ein ganz normales eigenes Lebensmittel (ftCustomFoods, ID "c_…")
   mit zusätzlichem Feld `recipe` = { items:[{sourceFoodId, amountG, unitMode, pieceCount}],
   cookedG }. Die Nährwerte pro 100 g werden bei jeder Änderung aus den Zutaten neu berechnet
   (ftRecomputeRecipe()) — dadurch funktionieren Suche, Favoriten, Zuletzt, Export/Import,
   Tagessummen und Mikronährstoffe ohne jede Sonderbehandlung. Man wiegt sein Stück einfach
   ab und trägt die Gramm ein; alternativ über "Ganzes" einen Bruchteil (z. B. 0,5).
   Bezugsgewicht: das Gewicht des fertigen Gerichts, falls eingetragen (beim Backen/Kochen
   verdunstet Wasser, das Gericht wird leichter), sonst die Summe der Zutaten. */
const FT_NA_TO_SALT = 2.542 / 1000; // mg Natrium → g Salz

function ftRecipeRawG(recipe){
  return (recipe.items || []).reduce((s, i) => s + (parseFloat(i.amountG) || 0), 0);
}
function ftRecipeTotalG(recipe){
  const cooked = parseFloat(recipe.cookedG);
  return cooked > 0 ? cooked : ftRecipeRawG(recipe);
}
// Rechnet die Nährwerte pro 100 g des Gerichts aus seinen Zutaten neu (mutiert `food`).
// Ballaststoffe/Zucker nur, wenn ALLE Zutaten einen Wert haben (sonst wäre die Summe zu
// niedrig und täuschte Genauigkeit vor). Salz: Produktangabe der Zutat, sonst über das
// Natrium der Nährstoffdatenbank (Speisesalz selbst steht dort mit seinem Natrium drin).
function ftRecomputeRecipe(food){
  const r = food.recipe;
  const totalG = ftRecipeTotalG(r);
  const sums = { kcal:0, p:0, c:0, f:0, fiber:0, sugar:0, salt:0 };
  let fiberOk = true, sugarOk = true, saltKnown = false;
  const micro = typeof FT_MICRO_N !== 'undefined' ? new Array(FT_MICRO_N).fill(0) : null;
  let microAny = false;
  r.items.forEach(it => {
    const src = ftGetFoodById(it.sourceFoodId);
    if (!src) return;
    const fac = (parseFloat(it.amountG) || 0) / 100;
    sums.kcal += src.kcal * fac; sums.p += src.p * fac; sums.c += src.c * fac; sums.f += src.f * fac;
    if (src.fiber !== undefined) sums.fiber += src.fiber * fac; else fiberOk = false;
    if (src.sugar !== undefined) sums.sugar += src.sugar * fac; else sugarOk = false;
    const prof = (micro && typeof ftMicroProfile === 'function') ? ftMicroProfile(src.id, src.name) : null;
    if (src.salt !== undefined){ sums.salt += src.salt * fac; saltKnown = true; }
    else if (prof){ sums.salt += prof.arr[FT_MICRO_IDX.na] * FT_NA_TO_SALT * fac; saltKnown = true; }
    if (prof){ microAny = true; for (let n = 0; n < FT_MICRO_N; n++) micro[n] += prof.arr[n] * fac; }
  });
  const per = totalG > 0 ? 100 / totalG : 0;
  const r1 = v => Math.round(v * per * 10) / 10;
  food.kcal = Math.round(sums.kcal * per);
  food.p = r1(sums.p); food.c = r1(sums.c); food.f = r1(sums.f);
  if (fiberOk && r.items.length) food.fiber = r1(sums.fiber); else delete food.fiber;
  if (sugarOk && r.items.length) food.sugar = r1(sums.sugar); else delete food.sugar;
  if (saltKnown) food.salt = Math.round(sums.salt * per * 100) / 100; else delete food.salt;
  if (micro && microAny){
    food.micro = {};
    FT_MICRO_KEYS.forEach((k, n) => { food.micro[k] = Math.round(micro[n] * per * 1000) / 1000; });
  } else delete food.micro;
  food.piece = totalG > 0 ? { label: '1 Ganzes', g: Math.round(totalG) } : null;
  if (typeof ftMicroCacheClear === 'function') ftMicroCacheClear();
  return food;
}

// Entwurf eines neuen Gerichts (landet erst mit "Fertig" in ftCustomFoods)
let ftRecipeDraft = null;
function ftRecipeById(id){
  if (ftRecipeDraft && ftRecipeDraft.id === id) return ftRecipeDraft;
  return ftCustomFoods.find(f => f.id === id && f.recipe) || null;
}
function ftSaveRecipe(food){
  ftRecomputeRecipe(food);
  if (ftRecipeDraft && ftRecipeDraft.id === food.id) return; // Entwurf: erst bei "Fertig"
  ftSave('customFoods', ftCustomFoods);
}
function ftOpenNewRecipe(){
  ftRecipeDraft = {
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name: '', kcal: 0, p: 0, c: 0, f: 0, piece: null, barcode: null,
    recipe: { items: [], cookedG: null },
  };
  ftOpenRecipeSheet(ftRecipeDraft.id);
}

function ftRecipeSummaryHTML(food){
  const r = food.recipe;
  const rawG = Math.round(ftRecipeRawG(r));
  const totalG = Math.round(ftRecipeTotalG(r));
  if (!r.items.length) return '';
  const wholeKcal = Math.round(food.kcal * totalG / 100);
  return `
    <div class="ft-recipe-sum">
      <div class="ft-recipe-sum-main"><b>${food.kcal}</b> kcal / 100 g</div>
      <div class="ft-recipe-sum-sub">P ${ftFormatNum1(food.p)} · K ${ftFormatNum1(food.c)} · F ${ftFormatNum1(food.f)} g / 100 g</div>
      <div class="ft-recipe-sum-sub">Ganzes: ${totalG} g · ${wholeKcal} kcal${r.cookedG ? ` · Zutaten ${rawG} g` : ''}</div>
    </div>`;
}
function ftFormatNum1(n){ return (Math.round(n * 10) / 10).toString().replace('.', ','); }

function ftOpenRecipeSheet(id){
  const food = ftRecipeById(id);
  if (!food) return;
  const r = food.recipe;
  const rawG = Math.round(ftRecipeRawG(r));
  const isNew = ftRecipeDraft && ftRecipeDraft.id === id;
  const rows = r.items.map((item, idx) => {
    const src = ftGetFoodById(item.sourceFoodId);
    const name = src ? (src.brand ? `${src.name} (${src.brand})` : src.name) : 'Lebensmittel nicht mehr verfügbar';
    const qty = !src ? '—' : item.unitMode === 'piece' ? ftEsmItemQtyText(item, src) : `${ftFormatNum1(item.amountG)} g`;
    const kcal = src ? Math.round(src.kcal * item.amountG / 100) : 0;
    return `
      <div class="food-row" data-rcp-idx="${idx}">
        <div class="food-row-main">
          <div class="food-row-name">${ftEscapeHTML(name)}</div>
          <div class="food-row-sub">${qty}</div>
        </div>
        <div class="food-row-right">
          <span class="food-row-kcal">${kcal}</span>
          <button class="food-row-del" data-rcp-del="${idx}">${ftIconX()}</button>
        </div>
      </div>`;
  }).join('');
  ftOpenOverlay(`
    <div class="modal" id="ftRecipeModal">
      <div class="modal-head"><div class="modal-title">${isNew ? 'Neues Gericht' : 'Gericht bearbeiten'}</div><button class="sheet-close" id="ftRcpClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Name</div>
        <input class="text-input" id="ftRcpName" value="${ftEscapeHTML(food.name)}" placeholder="z. B. Flammkuchen">
        <div class="field-label">Zutaten · ganzes Gericht</div>
        ${r.items.length ? `<div class="food-list">${rows}</div>` : `<div class="no-results" style="padding:10px 4px;">Noch keine Zutaten.</div>`}
        <button class="ft-btn-ghost" id="ftRcpAddBtn" style="margin-top:10px;">+ Zutat hinzufügen</button>
        <div class="field-label">Gewicht fertig (optional, g)</div>
        <input class="text-input" id="ftRcpCooked" type="number" inputmode="decimal" placeholder="${rawG ? `Zutaten: ${rawG} g` : 'nach dem Backen/Kochen'}" value="${r.cookedG || ''}">
        ${ftRecipeSummaryHTML(food)}
        <button class="ft-btn-primary" id="ftRcpDone" style="margin-top:16px;" ${r.items.length ? '' : 'disabled'}>Fertig</button>
        ${!isNew ? `<button class="ft-btn-ghost" id="ftRcpDelete" style="color:var(--danger); border-color:var(--danger)">Gericht löschen</button>` : ''}
      </div>
    </div>
  `, {type:'modal'});
  const close = async () => {
    if (isNew){
      if (r.items.length && !await appConfirm('Gericht verwerfen?', { cancel: 'Weiter bearbeiten', ok: 'Verwerfen' })) return;
      ftRecipeDraft = null;
    }
    ftCloseOverlay();
    if (document.getElementById('ftSearchResults')) ftRenderCurrentResults();
  };
  document.getElementById('ftRcpClose').onclick = close;
  const nameInput = document.getElementById('ftRcpName');
  const applyName = () => {
    const name = nameInput.value.trim();
    if (name || isNew){ food.name = name; ftSaveRecipe(food); }
  };
  nameInput.addEventListener('change', applyName);
  const cookedInput = document.getElementById('ftRcpCooked');
  cookedInput.addEventListener('change', () => {
    const v = parseFloat(cookedInput.value);
    r.cookedG = v > 0 ? Math.round(v) : null;
    ftSaveRecipe(food);
    ftOpenRecipeSheet(id);
  });
  // Nach einem Unter-Dialog (Mengen-Modal, Zutaten-Suche) wieder diesen Dialog öffnen —
  // ftOpenOverlay() ist einlagig, siehe ftRenderEsmItemsList() (15b-food-day.js).
  const reopenAfter = (modalId) => {
    const check = setInterval(() => {
      if (!document.getElementById(modalId)){ clearInterval(check); if (ftRecipeById(id)) ftOpenRecipeSheet(id); }
    }, 150);
  };
  document.querySelectorAll('[data-rcp-del]').forEach(btn => {
    btn.onclick = (ev) => {
      ev.stopPropagation(); applyName();
      r.items.splice(parseInt(btn.dataset.rcpDel, 10), 1);
      ftSaveRecipe(food);
      ftOpenRecipeSheet(id);
    };
  });
  document.querySelectorAll('[data-rcp-idx]').forEach(row => {
    row.onclick = (ev) => {
      if (ev.target.closest('[data-rcp-del]')) return;
      applyName();
      const idx = parseInt(row.dataset.rcpIdx, 10);
      const item = r.items[idx];
      const src = ftGetFoodById(item.sourceFoodId);
      if (!src){ ftToast('Lebensmittel nicht mehr verfügbar — nur Entfernen möglich'); return; }
      ftOpenQuantityModal(src, { amountG: item.amountG, unitMode: item.unitMode, pieceCount: item.pieceCount }, {
        onSave: (amountG, mode, pieceCount) => {
          item.amountG = Math.round(amountG * 10) / 10; item.unitMode = mode; item.pieceCount = pieceCount;
          ftSaveRecipe(food);
        },
        onDelete: () => { r.items.splice(idx, 1); ftSaveRecipe(food); },
      });
      reopenAfter('ftQtyModal');
    };
  });
  document.getElementById('ftRcpAddBtn').onclick = () => { applyName(); ftOpenRecipeIngredientPicker(id); };
  document.getElementById('ftRcpDone').onclick = () => {
    applyName();
    if (!nameInput.value.trim()){ ftToast('Bitte einen Namen eingeben'); nameInput.focus(); return; }
    if (isNew){ ftCustomFoods.push(food); ftRecipeDraft = null; ftAddSheetOpenSections.recipes = true; }
    ftSaveRecipe(food);
    ftCloseOverlay();
    if (document.getElementById('ftSearchResults')) ftRenderCurrentResults();
    ftToast('Gericht gespeichert');
  };
  const delBtn = document.getElementById('ftRcpDelete');
  if (delBtn) delBtn.onclick = async () => {
    if (!await appConfirm(`„${food.name}“ löschen?`, { ok: 'Löschen' })) return;
    ftCustomFoods = ftCustomFoods.filter(f => f.id !== id);
    ftSave('customFoods', ftCustomFoods);
    ftFavorites = ftFavorites.filter(f => f !== id);
    ftSave('favorites', ftFavorites);
    ftCloseOverlay();
    if (document.getElementById('ftSearchResults')) ftRenderCurrentResults();
    ftToast('Gelöscht');
  };
}

// Zutaten-Suche: gleiche Suche wie beim Bearbeiten gespeicherter Mahlzeiten (lokal sofort,
// online auf Knopfdruck). Das Gericht selbst taucht nicht als eigene Zutat auf.
function ftOpenRecipeIngredientPicker(id){
  ftOpenOverlay(`
    <div class="modal" id="ftRcpPickerModal">
      <div class="modal-head"><div class="modal-title">Zutat hinzufügen</div><button class="sheet-close" id="ftRcpPickerClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="search-wrap">
          <input class="search-input" id="ftRcpPickerInput" placeholder="Lebensmittel suchen …" autocomplete="off" enterkeyhint="search">
        </div>
        <div id="ftRcpPickerResults"></div>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftRcpPickerClose').onclick = () => ftOpenRecipeSheet(id);
  const input = document.getElementById('ftRcpPickerInput');
  const box = document.getElementById('ftRcpPickerResults');
  const notSelf = f => f.id !== id;
  function wire(){
    box.querySelectorAll('[data-esm-pick-id]').forEach(row => {
      row.onclick = () => {
        const src = ftGetFoodById(row.dataset.esmPickId);
        const food = ftRecipeById(id);
        if (!src || !food) return;
        ftOpenQuantityModal(src, null, {
          onSave: (amountG, mode, pieceCount) => {
            ftPersistOffFoodIfNeeded(src);
            food.recipe.items.push({ sourceFoodId: src.id, amountG: Math.round(amountG * 10) / 10, unitMode: mode, pieceCount });
            ftSaveRecipe(food);
          },
        });
        const check = setInterval(() => {
          if (!document.getElementById('ftQtyModal')){ clearInterval(check); if (ftRecipeById(id)) ftOpenRecipeSheet(id); }
        }, 150);
      };
    });
  }
  ftWireOnlinePicker(input, box, q => {
    const { recent, custom, saved, base } = ftSearchLocal(q);
    const sec = (label, list) => { list = list.filter(notSelf); return list.length ? `<div class="ft-section-label">${label}</div>` + list.map(ftEsmPickerRowHTML).join('') : ''; };
    return sec('Zuletzt gegessen', recent) + sec('Eigene Lebensmittel', custom) + sec('Bereits genutzt (offline)', saved) + sec('Basisliste', base);
  }, ftEsmPickerRowHTML, wire);
}

// Einmalig angelegtes Gericht: Flammkuchen (Dez. 2026). Fertiger Teig (Werte wie Tante Fanny
// Frischer Flammkuchenteig, 260 g), 1 Becher Schmand 150 g, 1 rote Zwiebel, 1 kleiner
// Hokkaido (≈ 600 g ohne Kerne), etwas Salz und Pfeffer. Lässt sich danach ganz normal
// bearbeiten oder löschen und wird nie ein zweites Mal angelegt.
async function ftSeedRecipesOnce(){
  if (await loadJSON('food:seedFlammkuchen', false)) return;
  if (!ftCustomFoods.some(f => f.recipe && f.name === 'Flammkuchen')){
    const items = [
      ['b_flammkuchenteig_fertig_roh', 260, 'piece', 1],
      ['b_schmand_24', 150, 'g', null],
      ['b_rote_zwiebel', 100, 'piece', 1],
      ['b_kuerbis_hokkaido', 600, 'g', null],
      ['b_salz', 1, 'g', null],
      ['b_pfeffer_schwarz_gemahlen', 0.5, 'g', null],
    ].filter(([id]) => ftGetFoodById(id))
     .map(([sourceFoodId, amountG, unitMode, pieceCount]) => ({ sourceFoodId, amountG, unitMode, pieceCount }));
    const food = {
      id: 'c_rcp_flammkuchen', name: 'Flammkuchen', kcal: 0, p: 0, c: 0, f: 0, piece: null, barcode: null,
      recipe: { items, cookedG: null },
    };
    ftRecomputeRecipe(food);
    ftCustomFoods.push(food);
    await ftSave('customFoods', ftCustomFoods);
  }
  await ftSave('seedFlammkuchen', true);
}

/* ============ Mahlzeit speichern & anwenden ============ */
function ftOpenSaveMealPrompt(meal){
  ftOpenOverlay(`
    <div class="modal" id="ftSaveMealModal">
      <div class="modal-head"><div class="modal-title">Als Mahlzeit speichern</div><button class="sheet-close" id="ftSmClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label">Name</div>
        <input class="text-input" id="ftSmName" placeholder="z. B. Porridge Standard">
        <button class="ft-btn-primary" id="ftSmSave" style="margin-top:16px">Speichern</button>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftSmClose').onclick = ftCloseOverlay;
  document.getElementById('ftSmSave').onclick = ()=>{
    const name = document.getElementById('ftSmName').value.trim();
    if(!name){ ftToast('Bitte einen Namen eingeben'); return; }
    const entries = ftGetDay(ftCurrentDate)[meal];
    // Gruppierte Mahlzeiten-Einträge (kind:'mealGroup') haben kein eigenes sourceFoodId/
    // amountG — beim Speichern als (neue) Mahlzeit werden sie stattdessen in ihre einzelnen,
    // mit der getrackten Portion skalierten Zutaten aufgelöst, statt einen kaputten Eintrag
    // ohne sourceFoodId zu erzeugen. Enthält der Tag z.B. "Porridge Standard" (0,5 Portion)
    // plus eine Banane und man speichert das als neue Mahlzeit, landen beide Haferflocken-
    // Zutaten UND die Banane als eigenständige Positionen in der neuen Mahlzeit.
    const items = [];
    entries.forEach(e => {
      if(e.kind === 'mealGroup'){
        (e.items||[]).forEach(i => items.push({
          sourceFoodId: i.sourceFoodId, amountG: Math.round(i.amountG*e.portion), unitMode: i.unitMode,
          pieceCount: i.pieceCount !== null && i.pieceCount !== undefined ? i.pieceCount*e.portion : i.pieceCount,
        }));
        return;
      }
      if(!e.sourceFoodId) return; // Gesamtwerte ohne Lebensmittel dahinter lassen sich nicht als Vorlage auflösen
      items.push({ sourceFoodId: e.sourceFoodId, amountG: e.amountG, unitMode: e.unitMode, pieceCount: e.pieceCount });
    });
    if(!items.length){ ftToast('Von Hand oder per Liste eingetragenes Essen lässt sich nicht als Vorlage speichern'); return; }
    ftSavedMeals.push({id:'m_'+Date.now(), name, items});
    ftSave('savedMeals', ftSavedMeals);
    ftCloseOverlay();
    ftToast(entries.some(e => e.kind === 'manual') ? 'Gespeichert, ohne die Einträge mit Gesamtwerten' : 'Mahlzeit gespeichert');
  };
}
// Löst eine gespeicherte Mahlzeit gegen die AKTUELLEN Lebensmitteldaten auf (Basis-Items mit
// eingefrorenen kcal/p/c/f für die hinterlegte Menge) — gemeinsam genutzt vom interaktiven Pfad
// (ftApplySavedMeal(), fragt danach noch nach der Portion) und vom automatischen Tages-Eintrag
// (ftApplyAutoMealsForDay() weiter unten, immer Portion 1×, keine Nachfrage möglich).
function ftResolveSavedMealItems(sm){
  let missing = 0;
  const baseItems = [];
  sm.items.forEach(item => {
    const food = ftGetFoodById(item.sourceFoodId);
    if(!food){ missing++; return; }
    const factor = item.amountG/100;
    const bi = {
      sourceFoodId: food.id,
      name: food.brand ? `${food.name} (${food.brand})` : food.name,
      unitMode: item.unitMode,
      amountG: Math.round(item.amountG),
      pieceCount: item.pieceCount,
      pieceLabel: food.piece ? food.piece.label.replace(/^1\s*/,'') : null,
      kcal: food.kcal*factor, p: food.p*factor, c: food.c*factor, f: food.f*factor,
    };
    if (food.fiber !== undefined) bi.fiber = food.fiber*factor;
    if (food.sugar !== undefined) bi.sugar = food.sugar*factor;
    if (food.salt !== undefined) bi.salt = food.salt*factor;
    baseItems.push(bi);
  });
  return { baseItems, missing };
}
function ftApplySavedMeal(mealId){
  const sm = ftSavedMeals.find(m=>m.id===mealId);
  if(!sm) return;
  // Löst die Vorlage einmalig gegen die AKTUELLEN Lebensmitteldaten auf (analog zum
  // bisherigen Verhalten) — das Ergebnis wird gleich als frisches Zutaten-Snapshot in den
  // neuen gruppierten Eintrag (kind:'mealGroup') eingefroren, ändert sich also NICHT mehr
  // rückwirkend, falls sich die Nährwerte des zugrundeliegenden Lebensmittels später ändern
  // (gleiches Prinzip wie bei normalen Einträgen, siehe ftAddEntryToMeal()).
  const { baseItems, missing } = ftResolveSavedMealItems(sm);
  if(!baseItems.length){ ftToast('Zutaten dieser Mahlzeit sind nicht mehr auffindbar'); return; }
  // Vor dem eigentlichen Hinzufügen erst kurz nach der Portion fragen (0,25/0,5/0,75/1×
  // Voreinstellungen oder frei), statt immer starr die volle Vorlage zu übernehmen — siehe
  // ftOpenPortionModal() weiter unten.
  ftOpenPortionModal({
    title: sm.name,
    baseItems,
    initialPortion: 1,
    confirmLabel: 'Hinzufügen',
    onConfirm: (portion) => {
      ftAddMealGroupEntry(sm.name, sm.id, baseItems, portion);
      ftCloseOverlay();
      ftToast(missing ? `Hinzugefügt · ${missing} Zutat${missing>1?'en':''} nicht mehr auffindbar` : 'Mahlzeit hinzugefügt');
    },
  });
}
// Baut den gruppierten Mahlzeiten-Eintrag (kind:'mealGroup') OHNE ihn irgendwo einzuhängen —
// das übernimmt der jeweilige Aufrufer (ftAddMealGroupEntry() für den interaktiven Pfad,
// ftApplyAutoMealsForDay() für den automatischen). Items bleiben als BASIS (Portion=1)
// gespeichert; kcal/p/c/f am Eintrag selbst sind das eingefrorene, mit der Portion
// multiplizierte Endergebnis — dieselben Felder, die ftComputeTotals()/ftMealTotal()
// (15a-food-core.js) ohnehin von jedem Eintrag lesen, daher funktionieren Tagessummen etc.
// ohne jede Anpassung dort.
function ftBuildMealGroupEntry(name, savedMealId, baseItems, portion){
  const sums = ftSumItemMacros(baseItems);
  const entry = {
    id: 'g_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),
    kind: 'mealGroup',
    name,
    savedMealId: savedMealId || null,
    portion,
    items: baseItems,
    kcal: sums.kcal*portion, p: sums.p*portion, c: sums.c*portion, f: sums.f*portion,
    ts: Date.now(),
  };
  if (sums.fiber !== undefined) entry.fiber = sums.fiber*portion;
  if (sums.sugar !== undefined) entry.sugar = sums.sugar*portion;
  if (sums.salt !== undefined) entry.salt = sums.salt*portion;
  baseItems.forEach(bi => {
    const food = ftGetFoodById(bi.sourceFoodId);
    if(food){ ftPersistOffFoodIfNeeded(food); ftBumpUsageCount(food.id); }
  });
  return entry;
}
function ftAddMealGroupEntry(name, savedMealId, baseItems, portion){
  const entry = ftBuildMealGroupEntry(name, savedMealId, baseItems, portion);
  ftGetDay(ftCurrentDate)[ftAddSheetMeal].push(entry);
  ftSaveDays(ftCurrentDate);
  // Wie ftAddEntryToMeal(): bleibt auf der "Lebensmittel hinzufügen"-Seite (kein Overlay mehr
  // zu schließen, seit diese Seite kein Sheet mehr ist, siehe renderFtAddFood()) und baut die
  // Ergebnisliste einfach neu auf.
  ftRefreshAfterAdd();
}
// Trägt an EINEM Tag die konfigurierten Auto-Mahlzeiten (ftAutoMeals, 15a-food-core.js) ein —
// pro Mahlzeit NUR, wenn diese Mahlzeit an diesem Tag noch komplett leer ist (day[meal].length
// === 0). Das ist absichtlich auch der einzige Schutz gegen doppeltes Eintragen: läuft diese
// Funktion mehrfach über denselben Tag (z. B. weil ftApplyAutoMealsUpcoming() jeden Monat neu
// den ganzen Rest-Monat durchläuft), passiert ab dem zweiten Mal nichts mehr, weil die Mahlzeit
// dann schon den Auto-Eintrag (oder etwas anderes) enthält. Löscht man den Auto-Eintrag später
// bewusst wieder, wird die Mahlzeit dadurch erneut leer — ein späterer Durchlauf würde ihn dann
// wieder eintragen; das ist hier bewusst so belassen, exakt das in Nachricht \"nur eintragen,
// wenn man noch nichts anderes in der Mahlzeit hat\" beschriebene Verhalten. Reiner Baustein
// ohne eigenes ftSaveDays() — der Aufrufer (ftApplyAutoMealsUpcoming()) speichert einmal
// gesammelt am Ende, statt bei jedem einzelnen Tag erneut denselben Monats-Chunk zu schreiben.
function ftApplyAutoMealsForDay(iso){
  let changed = false;
  const day = ftGetDay(iso);
  FT_MEAL_KEYS.forEach(meal => {
    if (day[meal].length) return; // schon etwas drin (egal ob eigener Eintrag oder früherer Auto-Eintrag) — nicht anfassen
    const savedMealId = ftAutoMeals[meal];
    if(!savedMealId) return;
    const sm = ftSavedMeals.find(m=>m.id===savedMealId);
    if(!sm) return;
    const { baseItems } = ftResolveSavedMealItems(sm);
    if(!baseItems.length) return;
    day[meal].push(ftBuildMealGroupEntry(sm.name, sm.id, baseItems, 1));
    changed = true;
  });
  return changed;
}
// Füllt nicht mehr nur den einen "heutigen" Tag bei jedem App-Start, sondern trägt die
// Auto-Mahlzeiten für den gesamten Rest des aktuellen Kalendermonats (heute bis Monatsende) auf
// einen Schlag vor — man muss also nicht jeden Tag einmal die App öffnen, damit er befüllt
// wird, sondern kann z. B. eine ganze Woche im Voraus vorausblättern und sieht dort schon die
// Auto-Mahlzeiten stehen. Läuft der Monat um, deckt der nächste Aufruf automatisch den neuen
// Rest-Monat ab (der alte ist ohnehin bereits vollständig befüllt gewesen). Aufgerufen aus
// initFoodTracker() beim App-Start sowie direkt nach jeder Änderung an den Auto-Mahlzeiten in
// den Einstellungen (15b-food-day.js) bzw. nach ftFinishAutoMealBuilder() oben.
function ftApplyAutoMealsUpcoming(){
  const today = ftTodayISO();
  const monthEnd = ftMonthEndISO(today);
  let anyChanged = false;
  let iso = today;
  while (iso <= monthEnd){
    if (ftApplyAutoMealsForDay(iso)) anyChanged = true;
    iso = ftAddDays(iso, 1);
  }
  // Alle betroffenen Tage liegen im selben Kalendermonat wie "heute" — ein einziger
  // ftSaveDays(today) speichert daher automatisch den ganzen befüllten Monats-Chunk mit,
  // unabhängig davon, an wie vielen einzelnen Tagen darin tatsächlich etwas geändert wurde.
  if (anyChanged) ftSaveDays(today);
}
// Letzter Tag des Kalendermonats, in dem `iso` liegt, z. B. "2026-08-15" → "2026-08-31".
function ftMonthEndISO(iso){
  const d = new Date(iso + 'T00:00:00');
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return ftFmtDate(lastDay);
}
// ftUpdateMealGroupPortion() (15b-food-day.js, Portion nachträglich ändern).
function ftSumItemMacros(items){
  const sums = {kcal:0, p:0, c:0, f:0};
  items.forEach(i => {
    sums.kcal += i.kcal; sums.p += i.p; sums.c += i.c; sums.f += i.f;
    if(i.fiber !== undefined) sums.fiber = (sums.fiber||0) + i.fiber;
    if(i.sugar !== undefined) sums.sugar = (sums.sugar||0) + i.sugar;
    if(i.salt !== undefined) sums.salt = (sums.salt||0) + i.salt;
  });
  return sums;
}
// Portions-Auswahl/-Bearbeitung für gruppierte Mahlzeiten-Einträge — EIN gemeinsamer Dialog
// für zwei Aufrufer: ftApplySavedMeal() oben (erstmaliges Hinzufügen, baseItems frisch aus den
// aktuellen Lebensmitteldaten aufgelöst) und ftOpenMealGroupDetail() (15b-food-day.js,
// nachträgliches Ändern eines bereits getrackten Eintrags, baseItems = dessen eingefrorenes
// items[]). Voreingestellte Bruchteile (1/4, 1/2, 3/4, 1×, 1,5×, 2×) plus ein frei editierbares
// Feld darunter für jeden anderen Wert — Vorschau (kcal/Makros) und Zutatenliste aktualisieren
// sich live mit der gewählten Portion.
const FT_PORTION_PRESETS = [0.25, 0.5, 0.75, 1];
function ftOpenPortionModal(opts){
  const { title, baseItems, initialPortion, confirmLabel, onConfirm, onDelete } = opts;
  const sums = ftSumItemMacros(baseItems);
  // Gesamtgewicht der Mahlzeit (Portion 1×) — ermöglicht statt eines Bruchteils eine direkte
  // Gramm-Angabe ("300 g davon gegessen"), die intern in eine Portion umgerechnet wird.
  const totalG = ftMealItemsTotalG(baseItems);
  ftOpenOverlay(`
    <div class="modal" id="ftPortionModal">
      <div class="modal-head"><div class="modal-title">${ftEscapeHTML(title)}</div><button class="sheet-close" id="ftPortionClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="field-label" style="margin-top:0;">Portion</div>
        <div class="portion-picker" id="ftPortionPicker">
          ${FT_PORTION_PRESETS.map(p=>`<button type="button" class="portion-pill" data-portion="${p}">${ftPortionLabel(p)}</button>`).join('')}
        </div>
        <div class="qty-row">
          <button class="qty-btn" id="ftPortionMinus">–</button>
          <input class="qty-input" id="ftPortionInput" type="number" inputmode="decimal" step="0.25" value="${initialPortion}">
          <button class="qty-btn" id="ftPortionPlus">+</button>
        </div>
        ${totalG > 0 ? `
        <div class="field-label">oder Menge in Gramm <span style="color:var(--muted); font-weight:400; text-transform:none; letter-spacing:0;">(Gesamt ${Math.round(totalG)} g)</span></div>
        <div class="qty-row">
          <input class="qty-input" id="ftPortionGrams" type="number" inputmode="decimal" step="10" value="${Math.round(initialPortion*totalG)}">
          <span class="qty-unit" style="color:var(--muted);">g</span>
        </div>` : ''}
        <div class="qty-preview" id="ftPortionPreview"></div>
        <div class="field-label">Zutaten</div>
        <div id="ftPortionItemsList"></div>
        <button class="ft-btn-primary" id="ftPortionConfirmBtn" style="margin-top:16px;">${confirmLabel}</button>
        ${onDelete ? `<button class="ft-btn-ghost" id="ftPortionDeleteBtn" style="color:var(--danger); border-color:var(--danger)">Mahlzeit löschen</button>` : ''}
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftPortionClose').onclick = ftCloseOverlay;
  const input = document.getElementById('ftPortionInput');
  const gramsInput = document.getElementById('ftPortionGrams'); // nur vorhanden, wenn totalG > 0
  // Wird nur gesetzt, solange der Wert per Gramm-Feld eingegeben wurde: dann ist die exakte
  // Portion (g / totalG) maßgeblich, nicht der auf 2 Stellen gerundete Anzeigewert im
  // Portions-Feld. Jede Eingabe über Portion/Presets/±-Tasten setzt es wieder auf null.
  let portionFromGrams = null;
  function currentPortion(){
    if (portionFromGrams !== null) return portionFromGrams;
    return Math.max(0.05, parseFloat(input.value)||0);
  }
  function syncGramsFromPortion(){
    if (gramsInput) gramsInput.value = Math.round(currentPortion()*totalG);
  }
  function highlightPreset(portion){
    document.querySelectorAll('.portion-pill').forEach(btn=>{
      btn.classList.toggle('active', Math.abs(parseFloat(btn.dataset.portion)-portion) < 0.001);
    });
  }
  function update(){
    const portion = currentPortion();
    highlightPreset(portion);
    const kcal = Math.round(sums.kcal*portion);
    const p = Math.round(sums.p*portion*10)/10;
    const c = Math.round(sums.c*portion*10)/10;
    const f = Math.round(sums.f*portion*10)/10;
    document.getElementById('ftPortionPreview').innerHTML = `
      <div class="qty-preview-kcal">${kcal} kcal</div>
      <div class="qty-preview-macros"><span>P ${formatGermanNumber(p)} g</span><span>K ${formatGermanNumber(c)} g</span><span>F ${formatGermanNumber(f)} g</span></div>
    `;
    document.getElementById('ftPortionItemsList').innerHTML = baseItems.map(i=>{
      const qty = i.unitMode==='piece' ? `${ftFormatNum(i.pieceCount*portion)} × ${i.pieceLabel}` : `${Math.round(i.amountG*portion)} g`;
      return `<div class="food-row-sub" style="padding:5px 2px; border-bottom:1px solid var(--border);">${ftEscapeHTML(i.name)} — ${qty} · ${Math.round(i.kcal*portion)} kcal</div>`;
    }).join('');
  }
  function onPortionChanged(){ portionFromGrams = null; syncGramsFromPortion(); update(); }
  input.addEventListener('input', onPortionChanged);
  ftWireClearOnFocus(input, onPortionChanged);
  document.getElementById('ftPortionMinus').onclick = ()=>{ portionFromGrams = null; input.value = Math.max(0.05, Math.round(((parseFloat(input.value)||0)-0.25)*100)/100); onPortionChanged(); };
  document.getElementById('ftPortionPlus').onclick = ()=>{ portionFromGrams = null; input.value = Math.round(((parseFloat(input.value)||0)+0.25)*100)/100; onPortionChanged(); };
  document.querySelectorAll('.portion-pill').forEach(btn=>{
    btn.onclick = ()=>{ input.value = btn.dataset.portion; onPortionChanged(); };
  });
  if (gramsInput){
    // Gramm eingeben -> Portion = g / Gesamtgewicht (Portions-Feld zeigt gerundet mit);
    // Gramm-Feld selbst wird dabei NICHT überschrieben, damit das Tippen nicht springt.
    const onGramsInput = ()=>{
      const g = parseFloat(String(gramsInput.value).replace(',', '.'));
      portionFromGrams = (g > 0) ? Math.max(0.05, g/totalG) : null;
      if (portionFromGrams !== null) input.value = Math.round(portionFromGrams*100)/100;
      update();
    };
    gramsInput.addEventListener('input', onGramsInput);
    ftWireClearOnFocus(gramsInput, onGramsInput);
  }
  update();
  document.getElementById('ftPortionConfirmBtn').onclick = ()=>{
    onConfirm(currentPortion());
  };
  if(onDelete){
    document.getElementById('ftPortionDeleteBtn').onclick = ()=>{ ftCloseOverlay(); onDelete(); };
  }
}

/* ============ Barcode-Scanner ============ */
async function ftOpenScanner(){
  if(!('BarcodeDetector' in window)){
    ftOpenManualBarcodeEntry();
    return;
  }
  ftOpenOverlay(`
    <div class="modal" id="ftScanModal">
      <div class="modal-head"><div class="modal-title">Barcode scannen</div><button class="sheet-close" id="ftScanClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <video id="ftScanVideo" playsinline autoplay muted style="width:100%; border-radius:12px; background:#000"></video>
        <div class="no-results" id="ftScanStatus">Kamera wird gestartet …</div>
        <button class="ft-btn-ghost" id="ftManualEntryBtn">Barcode manuell eingeben</button>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftManualEntryBtn').onclick = ftOpenManualBarcodeEntry;
  const video = document.getElementById('ftScanVideo');
  let stream;
  try{
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    video.srcObject = stream;
  }catch(e){
    document.getElementById('ftScanStatus').textContent = 'Kamera nicht verfügbar. Bitte manuell eingeben.';
    document.getElementById('ftScanClose').onclick = ()=>{ ftStopStream(stream); ftCloseOverlay(); };
    return;
  }
  document.getElementById('ftScanClose').onclick = ()=>{ ftStopStream(stream); ftCloseOverlay(); };
  let detector;
  try{ detector = new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']}); }
  catch(e){ document.getElementById('ftScanStatus').textContent = 'Barcode-Scan wird nicht unterstützt.'; return; }
  let stopped = false;
  document.getElementById('ftScanStatus').textContent = 'Barcode ins Bild halten …';
  async function tick(){
    if(stopped) return;
    try{
      const codes = await detector.detect(video);
      if(codes.length){
        stopped = true;
        ftStopStream(stream);
        const code = codes[0].rawValue;
        ftCloseOverlay();
        await ftHandleScannedCode(code);
        return;
      }
    }catch(e){ /* ignorieren, weiter versuchen */ }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  const observer = new MutationObserver(()=>{
    if(!document.getElementById('ftScanModal')){ stopped = true; ftStopStream(stream); observer.disconnect(); }
  });
  observer.observe(ftOverlays, {childList:true});
}
function ftStopStream(stream){ if(stream) stream.getTracks().forEach(t=>t.stop()); }

function ftOpenManualBarcodeEntry(){
  ftOpenOverlay(`
    <div class="modal" id="ftManualBarcodeModal">
      <div class="modal-head"><div class="modal-title">Barcode eingeben</div><button class="sheet-close" id="ftMbClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <input class="text-input" id="ftMbInput" inputmode="numeric" placeholder="z. B. 4001686107731">
        <button class="ft-btn-primary" id="ftMbSubmit" style="margin-top:14px">Suchen</button>
      </div>
    </div>
  `, {type:'modal'});
  document.getElementById('ftMbClose').onclick = ftCloseOverlay;
  document.getElementById('ftMbSubmit').onclick = async ()=>{
    const code = document.getElementById('ftMbInput').value.trim();
    if(!code) return;
    ftCloseOverlay();
    await ftHandleScannedCode(code);
  };
}
async function ftHandleScannedCode(code){
  // Zuerst gegen selbst angelegte Lebensmittel mit genau diesem Barcode prüfen (siehe
  // ftOpenCustomFoodForm() — dort wird der Code hinterlegt, wenn er beim vorigen Scan nicht
  // in der Online-Datenbank gefunden wurde) — spart bei bereits bekannten Codes den
  // Online-Umweg und erkennt sie sofort wieder.
  const known = ftCustomFoods.find(f => f.barcode === code);
  if (known){ ftOpenQuantityModal(known); return; }
  ftToast('Suche Produkt …');
  // ftOffByBarcode() (15a-food-core.js) liefert seit dem Bugfix immer {ok, ...} statt bei
  // Netzfehlern unbehandelt zu werfen — vorher blieb der Toast "Suche Produkt …" bei Offline/
  // API-Ausfall stumm stehen, ohne dass je eine Rückmeldung kam.
  const result = await ftOffByBarcode(code);
  if(!result.ok){
    // "notFound" (Barcode existiert nicht in der Datenbank), "offline" (wirklich kein Internet)
    // und "unreachable" (Anfrage kam trotz bestehender Verbindung nicht durch) bekommen
    // unterschiedliche Hinweistexte im Formular (siehe ftOpenCustomFoodForm()) — alle drei
    // öffnen aber direkt das Formular für ein eigenes Lebensmittel mit vorbelegtem Barcode,
    // statt den Nutzer nur mit einer Fehlermeldung stehen zu lassen.
    ftOpenCustomFoodForm(code, result.reason);
    return;
  }
  ftOpenQuantityModal(result.food);
}
