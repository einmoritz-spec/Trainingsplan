/* ---------------------------------------------------
   15a-food-core.js
   ---------------------------------------------------
   Essenstracker: State, Persistenz, Food-Katalog/Suche, Open-Food-Facts-
   Netzwerkschicht, Tages-/Monatssummen, Overlay-Grundgerüst, Export/Import.

   Dies war früher der Kopf von 15-food-tracker.js (2083 Zeilen, eine
   einzige Datei für das komplette Feature). Aufgeteilt in vier Dateien,
   damit sie sich in die sonst konsequent gesplittete Architektur der App
   einreihen (siehe 08a/b/c, 09a/b/c, 11a/b/c):
     15a-food-core.js   – dieser Teil (State/Daten/Netzwerk, keine UI)
     15b-food-day.js    – Tagesansicht, Monats-Kalender, Einstellungs-Sheet
     15c-food-add.js    – "Lebensmittel hinzufügen"-Seite, Mengen-Modal,
                           eigenes Lebensmittel, gespeicherte Mahlzeiten,
                           Barcode-Scanner
     15d-food-stats.js  – Statistik-Seite (Balkendiagramm, Makro-Donut, ...)
   Ladereihenfolge in index.html unverändert direkt nach js/data/food-data.js
   und vor js/14-app-init.js. Alle Funktionsnamen sind identisch zur
   Vorgängerdatei geblieben (gemeinsamer globaler Scope) — externe Aufrufer
   (06-navigation.js, 07-home.js, 04-utils.js, 10-plan-settings.js,
   05-calendar.js) mussten dafür nicht angefasst werden.

   ftDayTotalsForISO()/ftAllDayTotals()/ftComputeMonthStats() wurden bewusst
   aus dem Statistik-Block hierher verschoben (nicht nach 15d) — 05-calendar.js
   (Trainings-Kalender, Tages-Popup + Monatsbericht) ruft beide für die
   Essenstracker-Werte AM SELBEN Tag auf; das ist Kernberechnung, keine
   Statistik-UI.

   State-Deklarationen (ftDays, ftGoals, ...) liegen bewusst weiterhin HIER
   und nicht in 02-state-theme.js — anders als der Rest der App (siehe
   Projektregel: globaler State nur in 02). Der Essenstracker war ursprünglich
   eine eigenständige App mit eigenem State/Storage-Unterbau (siehe Herkunfts-
   Hinweis unten) und dockt bewusst NICHT an den Trainingsplan-State an; eine
   Verschiebung nach 02 hätte keinen technischen Vorteil, nur einen großen
   Diff in einer App-weiten Kerndatei. Bewusste Ausnahme, nicht Nachlässigkeit.

   Beim ursprünglichen Andocken an den Trainingsplan bewusst entfernt/
   angepasst gegenüber der eigenständigen Standalone-Version (Details siehe
   Git-Historie): eigenes Theme-System gestrichen (nutzt die App-Theme-
   Variablen mit), Persistenz von synchronem localStorage auf die
   asynchrone loadJSON()/saveJSON()-Kaskade (01-storage.js) umgestellt,
   eigenes Overlay-Grundgerüst an das bestehende Zurück-Tasten-System
   angedockt, .section-label/.btn-primary/.btn-ghost in .ft-section-label/
   .ft-btn-primary/.ft-btn-ghost umbenannt (Kollision mit gleichnamigen
   Trainingsplan-Klassen), render() → renderFoodTracker() + eigene
   pushView()-Routen statt direktem Seitenaufruf.
--------------------------------------------------- */

/* ============ Persistenz ============
   Eigene loadJSON()/saveJSON()-Keys (siehe 01-storage.js), im Speicher
   ganz normal synchron gehalten wie im Rest der App (z. B. plan/sessions) —
   nur der initiale Ladevorgang (initFoodTracker()) und jedes Speichern
   selbst sind async. */
let ftDays = {};
let ftFavorites = []; // Array von Food-IDs
let ftCustomFoods = [];
let ftSavedMeals = [];
let ftRecent = { breakfast: [], lunch: [], dinner: [], snacks: [] };
let ftOffCache = {}; // Barcode/Online-Treffer-Code -> normalisiertes Food-Objekt (PERSISTENT)
// Rein flüchtiger (nicht persistierter) Zwischenspeicher für Online-Suchtreffer, die noch nicht
// tatsächlich benutzt wurden (siehe ftOffSearch()/ftPersistOffFoodIfNeeded() weiter unten) — ein
// Treffer wandert erst von hier nach ftOffCache, sobald er wirklich einer Mahlzeit hinzugefügt,
// favorisiert oder über eine gespeicherte Mahlzeit angewendet wird. Ohne diese Zwischenstufe
// würde JEDE Texteingabe in der Suche (bis zu 15 Treffer, alle paar hundert Millisekunden) den
// kompletten Cache neu auf die Platte schreiben, obwohl die allermeisten Treffer nie angetippt
// werden. Wird bei jedem initFoodTracker()/ftApplyImportedData() geleert (session-lokal).
let ftOffMemCache = {};
// Zuletzt verwendete Menge je Lebensmittel (food.id -> {unitMode, amountG, pieceCount}) —
// beim erneuten Hinzufügen desselben Lebensmittels wird das als Vorbelegung im Mengen-Modal
// genutzt statt immer starr 100 g bzw. 1 Stück zu zeigen (siehe ftOpenQuantityModal()).
let ftLastAmounts = {};
// Wie oft ein Lebensmittel bereits hinzugefügt wurde (food.id -> Anzahl) — steuert die
// Such-Reihenfolge (siehe ftRankFoods()): häufig getrackte Lebensmittel erscheinen dort ganz
// oben, auch wenn ein anderer Treffer textlich besser zum Suchbegriff passen würde.
let ftFoodUsageCount = {};
// Tagesziele (kcal/Protein/Kohlenhydrate/Fett) — jedes Feld einzeln optional, null = "kein
// Ziel gesetzt". Ist NICHTS gesetzt, verhält sich die App exakt wie vorher (reine Zahlen ohne
// Ziel-Bezug, siehe renderFoodTracker()) — die Fortschrittsanzeige blendet sich erst ein,
// sobald mindestens ein Ziel hinterlegt ist.
let ftGoals = { kcal: null, p: null, c: null, f: null };
// Pro Mahlzeit (breakfast/lunch/dinner/snacks) optional eine feste, gespeicherte Mahlzeit
// (ftSavedMeals-ID) hinterlegt, die automatisch für den jeweiligen Tag eingetragen wird, sobald
// dieser zum ersten Mal "entsteht" (siehe ftApplyAutoMealsUpcoming() weiter unten) — für Dinge
// wie ein tägliches Standard-Frühstück (z. B. immer 250 g Skyr + 30 g Whey), die man nicht jeden
// Tag erneut von Hand eintragen möchte. null = kein Auto-Eintrag für diese Mahlzeit.
let ftAutoMeals = { breakfast: null, lunch: null, dinner: null, snacks: null };
// Eigenes, vom allgemeinen Trainingsplan-Design UNABHÄNGIGES Farbschema für den Essenstracker
// (Wunsch: "gesondert von den allgemeinen App-Einstellungen") — siehe ftOpenSettingsSheet()
// (15b-food-day.js, Akkordeon "Design") für die Bedienoberfläche und ftApplyTheme() weiter
// unten für die Anwendung. JEDES Feld ist standardmäßig undefined/fehlt = "nichts Eigenes
// eingestellt, allgemeine App-Einstellung übernehmen" (Wunsch: "sollten aber vorher immer
// erst die allgemeinen Einstellungen angewendet werden falls man nichts custom hat") — erst
// ein explizit im Essenstracker gewählter Wert überschreibt das. bgColorId==='default' ist
// dabei bewusst ein ANDERER Zustand als "gar nicht gesetzt": es bedeutet "im Essenstracker
// AUSDRÜCKLICH kein eigener Hintergrund", auch wenn die allgemeine App gerade einen eigenen
// Hintergrund hat — nur so lässt sich ein einmal geerbter Hintergrund im Essenstracker gezielt
// wieder abschalten, ohne dafür zwangsläufig eine eigene Farbe wählen zu müssen.
let ftThemeOverride = {};
let foodTrackerLoaded = false;

async function ftSave(key, val){ await saveJSON('food:' + key, val); }
// Speichert NUR den Monat, in dem `iso` liegt (siehe saveFoodDayChunk(), 01-storage.js) —
// ftDays selbst bleibt im Speicher weiterhin EIN vollständiges {iso: Tagesobjekt}-Objekt mit
// der gesamten Historie (ftGetDay() etc. unverändert), nur die Persistenz darunter ist jetzt
// nach Monaten gebündelt: ein einzelner geloggter Bissen serialisiert nicht mehr die komplette
// Ernährungshistorie neu, sondern nur noch den betroffenen Monat (typisch <100 Tage). Exakt
// dasselbe Chunk-Prinzip wie bei saveSessionAt() (01-storage.js) für den Trainingsverlauf.
async function ftSaveDays(iso){
  await saveFoodDayChunk(iso, ftDays);
  if (typeof ftStockReport === 'function') ftStockReport(); // Vorrat (15i), ohne darauf zu warten
}

async function initFoodTracker(){
  if (foodTrackerLoaded) return;
  const [days, favorites, custom, meals, recent, offCache, lastAmounts, usageCount, goals, themeOverride, autoMeals, mealCollapse] = await Promise.all([
    loadAllFoodDays(),
    loadJSON('food:favorites', []),
    loadJSON('food:customFoods', []),
    loadJSON('food:savedMeals', []),
    loadJSON('food:recent', { breakfast: [], lunch: [], dinner: [], snacks: [] }),
    loadJSON('food:offCache', {}),
    loadJSON('food:lastAmounts', {}),
    loadJSON('food:usageCount', {}),
    loadJSON('food:goals', { kcal: null, p: null, c: null, f: null }),
    loadJSON('food:themeOverride', {}),
    loadJSON('food:autoMeals', { breakfast: null, lunch: null, dinner: null, snacks: null }),
    loadJSON('food:mealCollapse', {}),
  ]);
  ftDays = days; ftFavorites = favorites; ftCustomFoods = custom;
  ftSavedMeals = meals; ftRecent = recent; ftOffCache = offCache; ftLastAmounts = lastAmounts;
  ftFoodUsageCount = usageCount; ftGoals = goals; ftThemeOverride = themeOverride || {};
  ftAutoMeals = autoMeals || { breakfast: null, lunch: null, dinner: null, snacks: null };
  ftMealCollapseOverride = mealCollapse || {};
  ftOffMemCache = {};
  if (typeof ftMicroLoadSettings === 'function') await ftMicroLoadSettings();
  if (typeof ftSuppLoad === 'function') await ftSuppLoad();
  if (typeof ftStockLoad === 'function') await ftStockLoad();
  await deleteJSON('food:widget').catch(() => {}); // Rest des entfernten Android-Widgets
  foodTrackerLoaded = true;
  if (typeof ftSeedRecipesOnce === 'function') await ftSeedRecipesOnce().catch(() => {});
  // Erst NACHDEM alles geladen ist (braucht ftSavedMeals, um eine Auto-Mahlzeits-ID aufzulösen)
  // den Rest des aktuellen Monats mit den konfigurierten Auto-Mahlzeiten vorausfüllen (siehe
  // ftApplyAutoMealsUpcoming(), 15c-food-add.js) — nicht nur "heute", damit man auch beim
  // Vorausblättern in der Tagesansicht schon sieht, was ansteht, statt dass es sich erst beim
  // tatsächlichen Erreichen des jeweiligen Tages einträgt.
  ftApplyAutoMealsUpcoming();
}

// Zählt einen Treffer für die Such-Reihenfolge (ftRankFoods()) hoch — aufgerufen, sobald ein
// Lebensmittel TATSÄCHLICH einer Mahlzeit hinzugefügt wird (ftAddEntryToMeal()/
// ftApplySavedMeal()), nicht schon beim bloßen Antippen in der Ergebnisliste (Mengen-Modal
// öffnen ohne zu speichern zählt bewusst nicht als "oft genutzt").
function ftBumpUsageCount(foodId){
  ftFoodUsageCount[foodId] = (ftFoodUsageCount[foodId] || 0) + 1;
  ftSave('usageCount', ftFoodUsageCount);
}

function goFoodTracker(push){
  if (push !== false) pushView('foodTracker');
  initFoodTracker().then(() => {
    renderFoodTracker();
    if (typeof ftStockReport === 'function') ftStockReport(); // automatische Mahlzeiten, deren Tag jetzt da ist
  });
}
function goFoodStats(push){
  if (push !== false) pushView('foodStats');
  initFoodTracker().then(renderFoodStats);
}

/* ============ Helpers: Datum ============ */
function ftTodayISO(){ return ftFmtDate(new Date()); }
function ftFmtDate(d){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function ftParseISO(iso){ const [y,m,d] = iso.split('-').map(Number); return new Date(y, m-1, d); }
function ftAddDays(iso, n){ const d = ftParseISO(iso); d.setDate(d.getDate()+n); return ftFmtDate(d); }
function ftDateLabel(iso){
  const today = ftTodayISO();
  if(iso === today) return 'Heute';
  if(iso === ftAddDays(today, -1)) return 'Gestern';
  if(iso === ftAddDays(today, 1)) return 'Morgen';
  const d = ftParseISO(iso);
  return d.toLocaleDateString('de-DE', {weekday:'short', day:'2-digit', month:'long'});
}

let ftCurrentDate = null;
// "snacks" bewusst ans ENDE gehängt (nicht zwischen Mittag-/Abendessen einsortiert) — Snacks
// passieren über den ganzen Tag verteilt, eine chronologische Einsortierung wäre irreführend;
// als eigener Abschnitt am Ende sammelt er einfach alles, was nicht in eine der drei
// Hauptmahlzeiten gehört.
const FT_MEAL_KEYS = ['breakfast','lunch','dinner','snacks'];
const FT_MEAL_LABELS = {breakfast:'Frühstück', lunch:'Mittagessen', dinner:'Abendessen', snacks:'Snacks'};

// Liefert IMMER ein Tagesobjekt mit allen FT_MEAL_KEYS als Arrays — auch für Tage, die schon
// VOR Einführung einer neuen Mahlzeiten-Kategorie (z. B. "snacks") gespeichert wurden und diese
// Eigenschaft deshalb noch nicht besitzen. Ohne diese Selbstheilung würde jeder Zugriff auf
// day['snacks'] bei altem Datenbestand mit "Cannot read properties of undefined" abstürzen.
// Mutiert ftDays[iso] direkt (statt eine Kopie zurückzugeben), damit die Ergänzung fehlender
// Schlüssel auch tatsächlich hängen bleibt, nicht nur einmalig für diesen Aufruf gilt.
function ftGetDay(iso){
  if(!ftDays[iso]) ftDays[iso] = {};
  const day = ftDays[iso];
  FT_MEAL_KEYS.forEach(k => { if(!Array.isArray(day[k])) day[k] = []; });
  return day;
}

/* ============ Food-Katalog ============ */
function ftGetFoodById(id){
  if(id.startsWith('b_')) return BASE_FOODS.find(f=>f.id===id) || null;
  if(id.startsWith('c_')) return ftCustomFoods.find(f=>f.id===id) || null;
  // Erst der persistente Cache, dann der flüchtige Suchtreffer-Zwischenspeicher (siehe
  // ftOffMemCache oben) — ein gerade erst getippter Online-Suchtreffer muss sich genauso
  // öffnen/favorisieren lassen wie ein bereits benutztes Produkt.
  if(id.startsWith('off_')) return ftOffCache[id] || ftOffMemCache[id] || null;
  return null;
}
// Normalisiert für die Suche: Kleinschreibung, deutsche Umlaute/ß auf ihre Zwei-Buchstaben-
// Schreibweise (ä→ae etc.) — so findet "haehnchen" auch "Hähnchen" — und Bindestriche als
// Leerzeichen (unverändert aus der ursprünglichen Logik übernommen).
function ftNormalizeSearchText(s){
  return s.toLowerCase()
    .replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss')
    .replace(/-/g,' ');
}
function ftEscapeRegex(s){ return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
// Generischer HTML-Escape-Helfer — hier (statt in 15b) definiert, weil er auch innerhalb
// dieser Datei gebraucht wird (ftToastWithUndo() unten), zusätzlich zu allen UI-Dateien
// (15b/15c/15d).
// Delegiert an das zentrale esc() (04-utils.js) — die vorherige Implementierung (div.textContent
// lesen/zurücklesen) escapte kein " oder ', wodurch value="${ftEscapeHTML(...)}" an mehreren
// Stellen (z. B. Eintragsname im Mengen-Modal) aus dem Attribut ausbrechen ließ, wenn der
// jeweilige Name ein Anführungszeichen enthielt.
function ftEscapeHTML(s){ return esc(s); }
// Score EINES Suchworts gegen einen (bereits normalisierten) Lebensmittelnamen. Staffel:
//  5   exakter Name
//  4   eigenständiges erstes Wort ("Reis (roh)")
//  3.5 eigenständiges Wort an anderer Stelle ("Griechischer Joghurt") oder Grundwort eines zusammengesetzten Worts ("Naturjoghurt", "Bergkäse" — im Deutschen ist
//      das letzte Glied das eigentliche Ding, deshalb höher als das Bestimmungswort)
//  2.5 Bestimmungswort ("Joghurtdressing", "Joghurt-Kräuter-Dip", "Käsekuchen")
//  2   Wortanfang irgendwo   1  irgendwo im Namen / ohne Leerzeichen
// nameRaw (Bindestriche erhalten) unterscheidet "Joghurt-Dip" (Bestimmungswort) von "Joghurt
// (natur)" (eigenständig).
function ftTokenScore(name, nameCompact, token, nameRaw){
  if(name === token) return 5;
  const re = ftEscapeRegex(token);
  const raw = nameRaw || name;
  if(new RegExp('^'+re+'(?![\\w-])').test(raw)) return 4;
  if(new RegExp('(^|[\\s(,/-])'+re+'(?![\\w-])').test(raw)) return 3.5;
  if(token.length >= 4 && new RegExp('\\w'+re+'(?![\\w])').test(name)) return 3.5; // Grundwort erst ab 4 Buchstaben (sonst trifft "ei" auch "zuckerfrei")
  if(new RegExp('^'+re).test(name)) return 2.5;
  if(new RegExp('\\b'+re).test(name)) return 2;
  if(name.includes(token)) return 1;
  if(nameCompact.includes(token)) return 1;
  return 0;
}
// Einzahl/Mehrzahl und Umlaut-Plural: "bananen" → "banane", "eier" → "ei", "kartoffeln" →
// "kartoffel", "aepfel" (äpfel) → "apfel". Varianten zählen nur, wenn sie mindestens am
// Wortanfang treffen (sonst fände "reis" → "rei" plötzlich "Rührei").
function ftTokenVariants(token){
  const out = [];
  const add = v => { if(v.length >= 2 && v !== token && !out.includes(v)) out.push(v); };
  if(token.length < 4) return out; // "tee" → "te" würde sonst Tempeh/Teff finden
  ['en','er','n','e','s'].forEach(suf => {
    if(token.length >= suf.length + 2 && token.endsWith(suf)) add(token.slice(0, -suf.length));
  });
  [token, ...out].forEach(v => {
    const u = v.replace(/ae/g,'a').replace(/oe/g,'o').replace(/ue/g,'u');
    if(u !== v) add(u);
  });
  return out;
}
// Verwandte Begriffe, die weder im Namen noch als Synonym stehen.
const FT_SEARCH_ALIASES = {
  huhn: ['haehnchen','huehner'], chicken: ['haehnchen'], pute: ['puten','truthahn'],
  rind: ['rinder','beef'], schwein: ['schweine'], kaese: ['gouda','emmentaler','mozzarella','feta','parmesan','camembert','cheddar'],
  joghurt: ['yoghurt'], kartoffel: ['erdapfel'],
};
// Tippfehler: Levenshtein-Distanz ≤ 1 (ab 5 Buchstaben) bzw. ≤ 2 (ab 8) gegen ein Namenswort.
function ftEditDistanceWithin(a, b, max){
  if(Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({length: b.length + 1}, (_, i) => i);
  for(let i = 1; i <= a.length; i++){
    const cur = [i]; let rowMin = i;
    for(let j = 1; j <= b.length; j++){
      cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
      if(cur[j] < rowMin) rowMin = cur[j];
    }
    if(rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}
const FT_LOW_PRIORITY_CATS = new Set(['fertig','sauce','suess']);
// Mehrwort-Suche: JEDES Wort muss irgendwo im Namen (oder Synonym/Marke) vorkommen
// (UND-Verknüpfung); Score = Summe, plus Phrasen-Bonus. Bei einem nicht gefundenen Wort werden
// Einzahl/Mehrzahl, verwandte Begriffe und kleine Tippfehler versucht. Gerichte, Soßen und
// Süßes rutschen bei gleicher Passung hinter die Grundlebensmittel.
function ftFoodMatchScore(food, q){
  const qNorm = ftNormalizeSearchText(q).trim();
  if(!qNorm) return 0;
  const tokens = qNorm.split(/\s+/).filter(Boolean);
  const nameNorm = ftNormalizeSearchText(food.name);
  const nameRaw = food.name.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss');
  const nameCompact = nameNorm.replace(/\s+/g,'');
  const synNorm = (food.syn||[]).map(ftNormalizeSearchText);
  let total = 0;
  for(const token of tokens){
    let best = ftTokenScore(nameNorm, nameCompact, token, nameRaw);
    if(best < 4){
      for(const sn of synNorm){
        if(sn === token || new RegExp('(^|\\s)'+ftEscapeRegex(token)+'(\\s|$)').test(sn)){ best = Math.max(best, 3); break; }
        if(sn.includes(token)) best = Math.max(best, 1);
      }
    }
    if(best < 2){
      for(const v of [...ftTokenVariants(token), ...(FT_SEARCH_ALIASES[token] || [])]){
        const sc = ftTokenScore(nameNorm, nameCompact, v, nameRaw);
        if(sc >= 2) best = Math.max(best, sc - 0.25);
        else if(synNorm.some(sn => sn === v)) best = Math.max(best, 3);
      }
    }
    if(!best && food.brand && ftNormalizeSearchText(food.brand).includes(token)) best = 1;
    if(!best && token.length >= 5){
      const max = token.length >= 8 ? 2 : 1;
      if(nameNorm.split(/[\s(),/%]+/).some(w => w.length >= 4 && ftEditDistanceWithin(token, w, max))) best = 0.8;
    }
    if(!best) return 0; // ein nicht gefundenes Wort verwirft den ganzen Treffer
    total += best;
  }
  if(tokens.length > 1 && nameNorm.includes(qNorm)) total += 2; // Phrasen-Bonus
  if(food.cat && FT_LOW_PRIORITY_CATS.has(food.cat) && total < 5 * tokens.length) total = Math.max(0.5, total - 1);
  return total;
}

// Sortiert Suchtreffer nach Relevanz — Lebensmittel, die schon mindestens einmal getrackt
// wurden (ftFoodUsageCount), kommen dabei IMMER vor noch nie genutzten, sortiert nach
// Häufigkeit; erst danach entscheidet der reine Textmatch-Score. Ein oft getrackter
// "Veganer Crispy Chicken Burger" landet bei der Suche nach "Burger" so ganz oben, auch wenn
// ein anderer Treffer textlich näher am Suchbegriff läge.
function ftRankFoods(list, q){
  return list
    .map(f=>({f, s:ftFoodMatchScore(f,q), used:ftFoodUsageCount[f.id]||0}))
    .filter(x=>x.s>0)
    .sort((a,b)=> (b.used>0)-(a.used>0) || b.used-a.used || b.s-a.s || a.f.name.length-b.f.name.length)
    .map(x=>x.f);
}

// Wann wurde ein Lebensmittel zuletzt gegessen? food.id -> Zeitstempel (ms), abgeleitet direkt
// aus dem Tagebuch (ftDays) der letzten FT_RECENT_DAYS Tage — dadurch braucht es keinen neuen
// gespeicherten Zustand, es funktioniert sofort auch für bereits getrackte Tage, und gelöschte
// Einträge zählen automatisch nicht mehr. Wird bei jeder Suche frisch berechnet (wenige Dutzend
// Einträge, praktisch kostenlos).
const FT_RECENT_DAYS = 14;
// matched (optional, ftMatchedManualUsage()): eingefügte Einträge, die eindeutig zu einem
// Lebensmittel gehören, zählen mit.
function ftRecentUsageMap(matched){
  const map = {};
  Object.keys(matched || {}).forEach(id => { map[id] = matched[id].t; });
  const cutoff = ftAddDays(ftTodayISO(), -FT_RECENT_DAYS);
  const bump = (id, t) => { if(id && (!map[id] || t > map[id])) map[id] = t; };
  Object.keys(ftDays).forEach(iso => {
    if(iso < cutoff) return;
    const dayStart = ftParseISO(iso).getTime();
    FT_MEAL_KEYS.forEach(k => (ftDays[iso][k]||[]).forEach(e => {
      const t = e.ts || dayStart;
      if(e.kind === 'mealGroup') (e.items||[]).forEach(i => bump(i.sourceFoodId, t));
      else bump(e.sourceFoodId, t);
    }));
  });
  return map;
}

// Lokale Suche über ALLE offline verfügbaren Quellen. Dritte Gruppe `saved`: Produkte, die
// schon einmal online gefunden oder per Barcode gescannt UND benutzt wurden — sie liegen
// dauerhaft in ftOffCache (siehe ftPersistOffFoodIfNeeded()), tauchten bisher aber NUR über
// Favoriten/"Zuletzt genutzt" auf und waren beim Eintippen nicht auffindbar. Man musste sie
// also jedes Mal erneut online suchen, obwohl alle Nährwerte längst auf dem Gerät lagen.
// Jetzt werden sie ganz normal mitdurchsucht und funktionieren damit auch offline und ohne
// Verbrauch des Open-Food-Facts-Minutenbudgets.
// Vierte Gruppe `recent`: Treffer, die in den letzten FT_RECENT_DAYS Tagen gegessen wurden —
// ganz oben, das zuletzt gegessene zuerst, und aus den anderen Gruppen herausgenommen (so
// steht z. B. "Reis, gekocht" von heute Mittag vor einem Eigenen Lebensmittel, das nur
// zufällig auch "Reis" im Namen hat).
function ftSearchLocal(query){
  const q = query.trim().toLowerCase();
  if(!q) return {recent:[], custom:[], base:[], saved:[]};
  const lastUsed = ftRecentUsageMap(ftMatchedManualUsage());
  const custom = ftRankFoods(ftCustomFoods, q);
  const saved = ftRankFoods(Object.values(ftOffCache), q).slice(0, 40);
  // Basisliste NICHT vorher kappen, sonst fiele ein zuletzt gegessener Treffer weg, der nur
  // textlich weiter hinten liegt.
  const base = ftRankFoods(BASE_FOODS, q);
  const recent = [...custom, ...saved, ...base]
    .filter(f => lastUsed[f.id])
    .sort((a,b) => lastUsed[b.id] - lastUsed[a.id]);
  const recentIds = new Set(recent.map(f => f.id));
  const rest = list => list.filter(f => !recentIds.has(f.id));
  return {
    recent,
    custom: rest(custom),
    saved: rest(saved),
    base: rest(base).slice(0, 40),
  };
}

const FT_OFF_HEADERS = {};

/* ---------------------------------------------------
   Schonender Umgang mit dem Open-Food-Facts-Suchlimit
   ---------------------------------------------------
   OFF erlaubt laut offizieller Doku nur 10 SUCHANFRAGEN pro Minute pro IP und weist
   ausdrücklich darauf hin, die Suche NICHT für "Suche während des Tippens" zu verwenden, weil
   man sonst sehr schnell gesperrt wird (Barcode-/Produktabrufe haben ein eigenes, höheres
   Limit von 15/min). Genau das war hier der Grund für die scheinbar zufälligen
   "nicht erreichbar"-Meldungen: eine MEHRWORT-Suche feuerte bisher die Phrase PLUS bis zu 4
   Einzelwort-Anfragen gleichzeitig los (= 5 Anfragen für eine einzige Eingabe) und bei einem
   Fehlschlag wurde der ganze Block sofort noch einmal wiederholt (= bis zu 10). Damit war das
   Minutenlimit nach zwei, drei Suchen erschöpft und ab dann kam gar nichts mehr durch — bei
   Einwort-Suchen (1 Anfrage) fiel das kaum auf, bei mehreren Wörtern ständig. Das erklärt,
   warum es "irgendwie" von der Eingabe abhing.
   Gegenmaßnahmen hier:
   1. Eigener Zähler (ftOffSearchTimestamps) hält uns mit Sicherheitsabstand unter dem Limit.
      Ist das Budget aufgebraucht, wird gar nicht erst gefeuert, sondern ehrlich 'ratelimited'
      gemeldet — besser ein klarer Hinweis als eine Anfrage, die die Sperre weiter verlängert.
   2. Mehrwort-Suchen laufen NACHEINANDER und nur so weit wie nötig (siehe
      ftOffMultiWordSearchAttempt) statt alles parallel.
   3. HTTP 429/503 werden explizit als Limit-Treffer erkannt statt als "nicht erreichbar", und
      in diesem Fall wird NICHT sofort erneut versucht (das würde die Sperre nur verschärfen).
   4. Ergebnisse werden pro Suchbegriff im Speicher gemerkt (ftOffQueryCache), damit Tippen,
      Löschen und erneutes Tippen desselben Begriffs keine neue Anfrage kostet.
--------------------------------------------------- */
const FT_OFF_SEARCH_LIMIT = 8;          // Sicherheitsabstand zum offiziellen Limit von 10/min
const FT_OFF_SEARCH_WINDOW_MS = 60000;
const FT_OFF_SEARCH_TS_KEY = 'ftOffSearchTs';
const FT_OFF_SEARCH_COOLDOWN_KEY = 'ftOffSearchCooldownUntil';
// Zeitüberschreitung für JEDE Anfrage an Open Food Facts. Ohne das konnte eine hängende
// Verbindung (Server nimmt an, antwortet aber nie — bei OFF unter Last leider nicht selten)
// beliebig lange offen bleiben: die Suche stand ewig auf "Suche läuft …" und der Nutzer tippte
// derweil weiter, was NOCH mehr Anfragen erzeugte und das Minutenlimit endgültig sprengte.
const FT_OFF_TIMEOUT_MS = 8000;
// WICHTIG: Das Limit gilt serverseitig pro IP, NICHT pro Seitenaufruf. Der Zähler lag bisher nur
// im Arbeitsspeicher und war nach jedem Reload/App-Neustart wieder bei 0 — die App dachte, sie
// habe volles Budget, während die IP bei OFF weiterhin gesperrt war. Deshalb wird das Budget
// jetzt in der sessionStorage mitgeführt und übersteht einen Reload.
function ftOffStoreRead(key, fallback){
  try{ const raw = sessionStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); }
  catch(e){ return fallback; }
}
function ftOffStoreWrite(key, value){
  try{ sessionStorage.setItem(key, JSON.stringify(value)); }catch(e){ /* privater Modus o.ä. */ }
}
let ftOffSearchTimestamps = ftOffStoreRead(FT_OFF_SEARCH_TS_KEY, []) || [];
let ftOffSearchCooldownUntil = ftOffStoreRead(FT_OFF_SEARCH_COOLDOWN_KEY, 0) || 0;
function ftOffSearchBudgetLeft(){
  const now = Date.now();
  const before = ftOffSearchTimestamps.length;
  ftOffSearchTimestamps = ftOffSearchTimestamps.filter(t => now - t < FT_OFF_SEARCH_WINDOW_MS);
  if (ftOffSearchTimestamps.length !== before) ftOffStoreWrite(FT_OFF_SEARCH_TS_KEY, ftOffSearchTimestamps);
  return FT_OFF_SEARCH_LIMIT - ftOffSearchTimestamps.length;
}
function ftOffNoteSearchRequest(){
  ftOffSearchTimestamps.push(Date.now());
  ftOffStoreWrite(FT_OFF_SEARCH_TS_KEY, ftOffSearchTimestamps);
}
// Hat OFF selbst mit 429 geantwortet (NICHT bei 503 = Überlastung, siehe ftOffSearchEndpoint()), ist die IP bereits gesperrt — dann darf für eine
// Weile GAR NICHTS mehr rausgehen (jede weitere Anfrage verlängert die Sperre nur). Retry-After
// aus dem Antwort-Header wird respektiert, sonst 60 Sekunden.
function ftOffSearchCooldownLeftMs(){ return Math.max(0, ftOffSearchCooldownUntil - Date.now()); }
function ftOffSearchStartCooldown(retryAfterHeader){
  const secs = Number(retryAfterHeader);
  const ms = Number.isFinite(secs) && secs > 0 ? Math.min(secs, 300) * 1000 : FT_OFF_SEARCH_WINDOW_MS;
  ftOffSearchCooldownUntil = Date.now() + ms;
  ftOffStoreWrite(FT_OFF_SEARCH_COOLDOWN_KEY, ftOffSearchCooldownUntil);
}
// Sekunden, bis wieder gesucht werden darf — für einen ehrlichen Hinweis in der Oberfläche
// ("noch ca. X Sekunden") statt des pauschalen "versuch es in 1 Minute nochmal".
function ftOffSearchWaitSeconds(){
  const cooldown = ftOffSearchCooldownLeftMs();
  if (cooldown > 0) return Math.ceil(cooldown / 1000);
  if (ftOffSearchBudgetLeft() > 0) return 0;
  const oldest = Math.min(...ftOffSearchTimestamps);
  return Math.max(1, Math.ceil((oldest + FT_OFF_SEARCH_WINDOW_MS - Date.now()) / 1000));
}
async function ftOffFetch(url, timeoutMs){
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = setTimeout(() => { try{ ctrl && ctrl.abort(); }catch(e){} }, timeoutMs || FT_OFF_TIMEOUT_MS);
  try{
    const res = await fetch(url, ctrl ? {headers:FT_OFF_HEADERS, signal:ctrl.signal} : {headers:FT_OFF_HEADERS});
    // Auch der Antworttext gehört unter die Zeitüberschreitung: fetch() ist schon fertig, sobald
    // die Kopfzeilen da sind — blieb der Server danach hängen, lud die Suche endlos.
    const body = await res.text();
    return {ok: res.ok, status: res.status, headers: res.headers, json: () => JSON.parse(body)};
  } finally {
    clearTimeout(timer);
  }
}
// Zwischenspeicher für bereits gesuchte Begriffe (nur für die Laufzeit der Seite, absichtlich
// NICHT persistiert — Suchtreffer sollen bei einem späteren Besuch wieder aktuell geholt werden).
const ftOffQueryCache = new Map();
const FT_OFF_QUERY_CACHE_MAX = 40;
function ftOffQueryCacheGet(key){ return ftOffQueryCache.get(key.toLowerCase()); }
function ftOffQueryCacheSet(key, results){
  if (ftOffQueryCache.size >= FT_OFF_QUERY_CACHE_MAX){
    ftOffQueryCache.delete(ftOffQueryCache.keys().next().value); // ältesten Eintrag verwerfen
  }
  ftOffQueryCache.set(key.toLowerCase(), results);
}

// Deckelt ftOffCache auf FT_OFF_CACHE_LIMIT Einträge — ohne das würde die Datei über Jahre mit
// jedem einzelnen online abgefragten/gescannten Produkt weiterwachsen, obwohl die meisten davon
// nur einmal gebraucht werden. Alles, was noch irgendwo referenziert wird (ein Tageseintrag,
// ein Favorit, eine gespeicherte Mahlzeit, eine gemerkte Menge), gilt als GESCHÜTZT und wird nie
// geräumt — sonst würde ein alter Tageseintrag beim nächsten Öffnen plötzlich "Lebensmittel
// nicht mehr verfügbar" zeigen. Kein echtes LRU (keine Zugriffszeitstempel vorhanden); da neue
// Cache-Einträge stets ans Ende von Object.keys() angehängt werden, kommt eine simple
// "älteste ungeschützte zuerst"-Räumung in der Praxis nah genug an eine LRU heran.
// Von 300 auf 800 angehoben: Der Cache ist seit ftSearchLocal() nicht mehr nur ein
// Beschleuniger, sondern die eigentliche persönliche Offline-Datenbank — je mehr davon
// erhalten bleibt, desto seltener muss überhaupt online gesucht werden. Referenzierte
// Einträge sind ohnehin geschützt (siehe unten), es fliegen also nur nie wieder benutzte
// Produkte raus.
const FT_OFF_CACHE_LIMIT = 800;
function ftPruneOffCache(){
  const ids = Object.keys(ftOffCache);
  if(ids.length <= FT_OFF_CACHE_LIMIT) return;
  const protectedIds = new Set();
  Object.values(ftDays).forEach(day => {
    FT_MEAL_KEYS.forEach(k => (day[k]||[]).forEach(e => {
      if(e.sourceFoodId) protectedIds.add(e.sourceFoodId);
      // Gruppierte Mahlzeiten-Einträge (kind:'mealGroup', siehe ftAddMealGroupEntry() in
      // 15c-food-add.js) haben KEIN eigenes sourceFoodId, referenzieren aber über ihre
      // items[] weiterhin einzelne Lebensmittel — ohne diesen Zweig würde ein online
      // gefundenes Lebensmittel, das nur innerhalb einer getrackten Mahlzeit vorkommt,
      // fälschlich als "nicht mehr benutzt" aus dem Cache geräumt werden.
      if(e.kind === 'mealGroup') (e.items||[]).forEach(i => { if(i.sourceFoodId) protectedIds.add(i.sourceFoodId); });
    }));
  });
  ftFavorites.forEach(id => protectedIds.add(id));
  ftSavedMeals.forEach(m => m.items.forEach(i => protectedIds.add(i.sourceFoodId)));
  Object.keys(ftLastAmounts).forEach(id => protectedIds.add(id));
  const removable = ids.filter(id => !protectedIds.has(id));
  const overflow = ids.length - FT_OFF_CACHE_LIMIT;
  removable.slice(0, overflow).forEach(id => delete ftOffCache[id]);
}
// Verschiebt ein online gefundenes Lebensmittel vom rein-flüchtigen Treffer-Cache
// (ftOffMemCache) in den PERSISTENTEN Cache (ftOffCache) — erst in dem Moment, in dem es
// TATSÄCHLICH benutzt wird (Mahlzeit hinzugefügt, Favorit gesetzt, gespeicherte Mahlzeit
// angewendet, Barcode gescannt). Aufrufer: ftOffByBarcode() unten sowie ftAddEntryToMeal()/
// ftUpdateEntryInMeal()/ftApplySavedMeal()/ftToggleFavorite() (15c-food-add.js).
function ftPersistOffFoodIfNeeded(food){
  if(!food || typeof food.id !== 'string' || !food.id.startsWith('off_')) return;
  if(ftOffCache[food.id]) return; // schon dauerhaft gespeichert
  ftOffCache[food.id] = food;
  delete ftOffMemCache[food.id];
  ftPruneOffCache();
  ftSave('offCache', ftOffCache);
}

// Liefert IMMER ein Ergebnisobjekt statt food|null — {ok:true, food} bei Erfolg,
// {ok:false, reason:'notFound'|'offline'|'unreachable'} sonst. Bugfix: die Vorgängerversion
// hatte kein try/catch um fetch()/json() — offline oder bei API-Ausfall warf der Aufruf
// unbehandelt, ftHandleScannedCode() (15c-food-add.js) fing das nicht ab und blieb stumm beim
// Toast "Suche Produkt …" hängen, ohne dass der Nutzer je eine Rückmeldung bekam.
// 'offline' vs. 'unreachable': ein fehlgeschlagener fetch() kann viele Ursachen haben, die
// NICHTS mit der eigenen Internetverbindung zu tun haben (CORS-Preflight-Fehler beim relativ
// neuen search.openfoodfacts.org-Endpunkt, DNS-Filterung einzelner Subdomains, kurzzeitiger
// API-Ausfall) — navigator.onLine ist zwar auch nur eine Heuristik (meldet nur "OS denkt, es
// gibt eine Netzwerkschnittstelle"), aber deutlich zuverlässiger als "jeder fetch()-Fehler
// bedeutet automatisch kein Internet". Nur wenn der Browser SELBST von keiner Verbindung
// ausgeht, wird 'offline' gemeldet; sonst 'unreachable' mit entsprechend vorsichtigerem Text.
// EIN automatischer Retry nach kurzer Pause (ftDelay()), bevor endgültig aufgegeben wird —
// viele Fehlschläge gegen Open-Food-Facts sind transient (kurzzeitige Überlastung, einzelne
// verworfene Anfrage) und beim zweiten Versuch bereits wieder da.
function ftDelay(ms){ return new Promise(resolve => setTimeout(resolve, ms)); }
async function ftOffByBarcodeAttempt(code){
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,quantity,product_quantity,product_quantity_unit`;
  const res = await ftOffFetch(url);
  if(res.status === 404) return {ok:false, reason:'notFound'}; // unbekannter Barcode, kein Serverfehler
  if(!res.ok) return {ok:false, reason: navigator.onLine ? 'unreachable' : 'offline'};
  const data = res.json();
  if(data.status !== 1) return {ok:false, reason:'notFound'};
  const f = ftNormalizeOFF(data.product, code);
  if(!f) return {ok:false, reason:'notFound'};
  ftPersistOffFoodIfNeeded(f);
  return {ok:true, food:f};
}
async function ftOffByBarcode(code){
  if(ftOffCache['off_'+code]) return {ok:true, food: ftOffCache['off_'+code]};
  if(ftOffMemCache['off_'+code]) return {ok:true, food: ftOffMemCache['off_'+code]};
  let result;
  try{ result = await ftOffByBarcodeAttempt(code); }
  catch(e){ result = {ok:false, reason: navigator.onLine ? 'unreachable' : 'offline'}; }
  // 'notFound' nicht erneut versuchen — das Produkt existiert schlicht nicht in der Datenbank,
  // ein zweiter Versuch ändert daran nichts und würde nur unnötig warten lassen.
  if(result.ok || result.reason === 'notFound') return result;
  await ftDelay(700);
  try{ return await ftOffByBarcodeAttempt(code); }
  catch(e){ return {ok:false, reason: navigator.onLine ? 'unreachable' : 'offline'}; }
}

// Erste Marke als Text. Der Produktserver liefert "Arla, Lurpak", der Suchserver dagegen eine
// Liste von Kennungen (["xx:Arla"] oder ["general-mills"]). Früher wurde immer Text erwartet:
// der erste Treffer mit Marke ließ die ganze Suche abstürzen, "Suche läuft …" blieb stehen.
function ftOffBrand(brands){
  const raw = Array.isArray(brands) ? brands[0] : brands;
  if(typeof raw !== 'string') return '';
  const name = raw.split(',')[0].trim().replace(/^[a-z]{2}:/, '');
  if(!Array.isArray(brands) || /[A-Z\s]/.test(name)) return name;
  return name.split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}
function ftNormalizeOFF(product, code){
  const n = product.nutriments || {};
  const kcal = n['energy-kcal_100g'];
  if(kcal === undefined || kcal === null) return null;
  const f = {
    id: 'off_'+code,
    name: product.product_name || 'Unbenanntes Produkt',
    brand: ftOffBrand(product.brands),
    kcal: ftRound1(kcal),
    p: ftRound1(n['proteins_100g'] || 0),
    c: ftRound1(n['carbohydrates_100g'] || 0),
    f: ftRound1(n['fat_100g'] || 0),
    piece: null,
  };
  // Ballaststoffe/Zucker/Salz optional übernehmen — OpenFoodFacts liefert sie nicht für jedes
  // Produkt, daher nur setzen, wenn tatsächlich ein Wert vorhanden ist (siehe Kommentar in
  // ftAddEntryToMeal()/ftUpdateEntryInMeal() zum Unterschied "Feld fehlt" vs. "Feld ist 0").
  if(n['fiber_100g'] !== undefined && n['fiber_100g'] !== null) f.fiber = ftRound1(n['fiber_100g']);
  if(n['sugars_100g'] !== undefined && n['sugars_100g'] !== null) f.sugar = ftRound1(n['sugars_100g']);
  if(n['salt_100g'] !== undefined && n['salt_100g'] !== null) f.salt = Math.round(n['salt_100g']*100)/100;
  // Vom Hersteller deklarierte Vitamine/Mineralstoffe (v. a. bei angereicherten Produkten wie
  // Pflanzendrinks oder Shots) — haben in der Mikronährstoff-Auswertung Vorrang vor der
  // Schätzung, siehe ftMicroProfile() in 15e-food-micros.js.
  const micro = (typeof ftMicroFromOFF === 'function') ? ftMicroFromOFF(n) : null;
  if(micro) f.micro = micro;
  // Packungsgröße für den Vorrat (15i): „400 g“, „6 x 1,5 l“
  const pack = product.quantity || (product.product_quantity ? `${product.product_quantity} ${product.product_quantity_unit || 'g'}` : '');
  if(pack) f.pack = String(pack).slice(0, 40);
  return f;
}
function ftRound1(n){ return Math.round(n*10)/10; }

// Liefert {results, reason}. Ergebnisse werden NUR noch in den flüchtigen ftOffMemCache
// gelegt (nicht mehr in ftOffCache/ftSave) — sonst hätte jede Texteingabe in der Suche (bis
// zu 15 Treffer, alle paar hundert Millisekunden) den kompletten persistenten Cache neu auf
// die Platte geschrieben, obwohl die allermeisten Treffer nie angetippt werden. Ein Treffer
// wird erst dauerhaft gespeichert, wenn er wirklich benutzt wird (ftPersistOffFoodIfNeeded()
// oben). ftGetFoodById() findet ihn bis dahin trotzdem zuverlässig über ftOffMemCache — der
// ursprüngliche Bugfix ("Klick auf Online-Treffer tat nichts") bleibt damit erhalten.
// `reason` ist null bei einer erfolgreich durchgeführten Suche (auch mit 0 Treffern), sonst
// 'offline' oder 'unreachable' — siehe ausführlichen Kommentar bei ftOffByBarcode() oben zum
// Unterschied: ein fetch()-Fehler bedeutet NICHT automatisch fehlendes Internet (CORS-Hänger,
// DNS-Filterung einzelner Subdomains, kurzzeitiger API-Ausfall sehen identisch aus). Erst wenn
// navigator.onLine selbst false meldet, wird ehrlich "offline" statt des vorsichtigeren
// "unreachable" gemeldet. ftHandleSearchInput() (15c-food-add.js) zeigt dafür unterschiedliche
// Hinweise, statt jeden Fetch-Fehler pauschal als "kein Internet" darzustellen.
// Open Food Facts liefert bei Überlastung sehr häufig 502/503/504 (laut Messungen scheitert
// etwa jede zweite Suche so). Das ist KEIN Limit-Treffer: früher startete hier auch bei 503 eine
// einminütige Sperre, in der gar nichts mehr gesucht wurde — auch nicht über den zweiten
// Server, der oft noch funktionierte. Deshalb: nur 429 sperrt; Überlastung/Zeitüberschreitung
// wechselt sofort zum anderen Endpunkt. Welcher Endpunkt zuletzt funktioniert hat, wird für
// die Sitzung gemerkt und zuerst gefragt (spart bei einem ausgefallenen Server jedes Mal die
// Wartezeit bis zum Timeout).
const FT_OFF_HEDGE_MS = 2500;
const FT_OFF_ENDPOINT_KEY = 'ftOffPreferredEndpoint';
// Der Suchserver liest Klammern, Anführungszeichen, Doppelpunkte usw. als Suchbefehle und
// lehnt z. B. eine offene Klammer als Fehler ab — deshalb dort durch Leerzeichen ersetzen.
function ftOffPlainQuery(query){
  return query.replace(/[+\-=&|><!(){}\[\]^"~*?:\\/]/g, ' ').replace(/\b(AND|OR|NOT|TO)\b/g, w => w.toLowerCase())
    .replace(/\s+/g, ' ').trim();
}
function ftOffSearchUrl(endpoint, query, size){
  return endpoint === 'sal'
    ? `https://search.openfoodfacts.org/search?q=${encodeURIComponent(ftOffPlainQuery(query))}&langs=de&page_size=${size}&fields=code,product_name,product_name_de,brands,nutriments`
    : `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${size}&lc=de&fields=code,product_name,product_name_de,brands,nutriments`;
}
// Eine Anfrage an EINEN Endpunkt → {results, status:'ok'|'ratelimited'|'overloaded'|'failed'}
async function ftOffSearchEndpoint(endpoint, query, size){
  if (ftOffSearchCooldownLeftMs() > 0 || ftOffSearchBudgetLeft() <= 0) return {results: [], status: 'ratelimited'};
  ftOffNoteSearchRequest();
  let res;
  try{ res = await ftOffFetch(ftOffSearchUrl(endpoint, query, size), endpoint === 'sal' ? 6000 : FT_OFF_TIMEOUT_MS); }
  catch(e){ return {results: [], status: 'failed'}; } // Netzfehler oder Zeitüberschreitung
  if(res.status === 429){
    ftOffSearchStartCooldown(res.headers && res.headers.get('Retry-After'));
    return {results: [], status: 'ratelimited'};
  }
  if(res.status === 502 || res.status === 503 || res.status === 504) return {results: [], status: 'overloaded'};
  if(!res.ok) return {results: [], status: 'failed'};
  let data;
  try{ data = res.json(); }catch(e){ return {results: [], status: 'failed'}; } // HTML-Fehlerseite statt JSON
  const list = endpoint === 'sal' ? (data.hits || data.results || []) : (data.products || []);
  const out = [];
  for(const p of list){
    try{
      const code = p.code || p.id;
      if(!code) continue;
      if(p.product_name_de) p.product_name = p.product_name_de; // deutschen Namen bevorzugen
      const f = ftNormalizeOFF(p, code);
      if(f) out.push(f);
    }catch(e){ console.warn('Online-Treffer übersprungen', e); } // ein kaputter Datensatz darf nicht die ganze Suche kippen
  }
  out.forEach(f => { ftOffMemCache[f.id] = f; });
  return {results: out, status: 'ok'};
}
async function ftOffSearchAttempt(query, pageSize){
  const size = pageSize || 15;
  if (ftOffSearchCooldownLeftMs() > 0 || ftOffSearchBudgetLeft() <= 0) return {results: [], reason: 'ratelimited'};
  const preferred = ftOffStoreRead(FT_OFF_ENDPOINT_KEY, 'sal') === 'legacy' ? 'legacy' : 'sal';
  const order = preferred === 'sal' ? ['sal', 'legacy'] : ['legacy', 'sal'];
  const statuses = [];
  const ask = async ep => {
    const r = await ftOffSearchEndpoint(ep, query, size);
    statuses.push(r.status);
    if(r.status !== 'ok' || !r.results.length) return null;
    ftOffStoreWrite(FT_OFF_ENDPOINT_KEY, ep);
    return {results: r.results, reason: null};
  };
  // Der zweite Server wird gefragt, wenn der erste scheitert, nichts findet (unterschiedliche
  // Indizes) ODER nach FT_OFF_HEDGE_MS noch nicht geantwortet hat. Früher wurde erst die volle
  // Zeitüberschreitung des ersten abgewartet. Wer zuerst Treffer hat, gewinnt.
  const first = ask(order[0]);
  const early = await Promise.race([first, ftDelay(FT_OFF_HEDGE_MS)]);
  if(early) return early;
  if(statuses.includes('ratelimited')) return {results: [], reason: 'ratelimited'};
  const mayAskSecond = ftOffSearchBudgetLeft() > (statuses.includes('ok') ? 1 : 0);
  const second = mayAskSecond ? ask(order[1]) : Promise.resolve(null);
  const hit = await Promise.race([first, second]) || await first || await second;
  if(hit) return hit;
  if(statuses.includes('ratelimited') && !statuses.includes('ok')) return {results: [], reason: 'ratelimited'};
  if(statuses.includes('ok')) return {results: [], reason: null};
  if(!navigator.onLine) return {results: [], reason: 'offline'};
  return {results: [], reason: statuses.includes('overloaded') ? 'overloaded' : 'unreachable'};
}
// Ein Fehlschlag (reason !== null, egal ob 'offline' oder 'unreachable') wird EINMAL nach
// kurzer Pause wiederholt, bevor die Suche endgültig aufgibt — viele Fehlschläge gegen
// Open-Food-Facts sind transient und beim zweiten Versuch (wenige hundert Millisekunden
// später) bereits wieder da. Kostet nur auf dem Fehlschlag-Pfad zusätzliche Zeit, der
// erfolgreiche Regelfall bleibt genauso schnell wie zuvor.
//
// Bei MEHRWORT-Suchen (z.B. "ESN Protein") geht das direkt an Open-Food-Facts durchgereichte
// q= NICHT zuverlässig als UND-Verknüpfung über Marken-/Namensfeld hinweg auf — ein Wort allein
// (z.B. nur "ESN") liefert viele Treffer, weil es z.B. nur gegen das Markenfeld matcht, aber
// zusammen mit einem zweiten Wort ("ESN Protein") oft schlicht NICHTS mehr, weil OFF die
// gesamte Zeichenkette als EINEN Suchbegriff gegen ein einzelnes Feld prüft und "protein" dort
// nicht zwangsläufig im Produktnamen vorkommt (z.B. "ESN Designer Whey" enthält das Wort
// "Protein" gar nicht, obwohl es eindeutig ein ESN-Proteinprodukt ist). Fix: bei mehr als einem
// Wort zusätzlich zur vollen Phrase auch mit JEDEM einzelnen (ausreichend langen) Wort einzeln
// bei OFF anfragen — nicht nur dem ersten, da die Marke genauso gut am Ende stehen kann
// ("Whey Protein ESN") —, mit größerem page_size (breiterer Suchradius, da diese Ein-Wort-
// Anfragen oft sehr viele Treffer haben und der gesuchte Artikel sonst außerhalb der Top 15
// landen könnte). Die vereinigten Treffer werden anschließend LOKAL gefiltert (Name + Marke
// müssen ALLE eingegebenen Wörter enthalten) und nach Relevanz sortiert (ftOffMatchScore) statt
// einfach in OFF-Reihenfolge zu bleiben — auf maximal 4 Wortabfragen gedeckelt, damit auch bei
// langen Eingaben nicht unbegrenzt viele parallele Anfragen losgeschickt werden.
// Von 4 auf 2 gesenkt: eine einzige Mehrwort-Eingabe konnte vorher bis zu 5 Anfragen kosten
// (Phrase + 4 Wörter) und mit dem Wiederholungsversuch bis zu 10 — also das komplette
// Minutenbudget für EINE Suche. Zwei zusätzliche Wortabfragen reichen in der Praxis, um
// Marke + Produktwort abzudecken, kosten aber höchstens 3 Anfragen pro Suche.
const FT_OFF_TOKEN_QUERY_CAP = 2;
const FT_OFF_TOKEN_PAGE_SIZE = 40;
// Analog zu ftFoodMatchScore() für lokale Treffer, aber gegen Name+Marke eines Online-Treffers
// statt gegen einen einzelnen Namensstring — bestimmt die Sortierung der Online-Ergebnisliste,
// damit bei mehreren Suchworten die textlich passendsten Produkte oben stehen statt einfach in
// der von OFF gelieferten Reihenfolge (die keine Rücksicht auf Mehrwort-Queries nimmt).
function ftOffMatchScore(food, tokensNorm){
  const hay = ftNormalizeSearchText(`${food.name} ${food.brand||''}`);
  const hayCompact = hay.replace(/\s+/g,'');
  let total = 0;
  for(const token of tokensNorm){
    const best = ftTokenScore(hay, hayCompact, token);
    if(!best) return 0;
    total += best;
  }
  return total;
}
async function ftOffSearch(query){
  const cached = ftOffQueryCacheGet(query.trim());
  if (cached){
    cached.forEach(f => { ftOffMemCache[f.id] = f; }); // Klick auf einen Treffer muss weiterhin funktionieren
    return {results: cached, reason: null};
  }
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  const run = tokens.length <= 1
    ? (() => ftOffSearchAttempt(query))
    : (() => ftOffMultiWordSearchAttempt(query, tokens));
  const startedAt = Date.now();
  const first = await run();
  if(!first.reason){
    // Auch ein Ergebnis von 0 Treffern ist eine ERFOLGREICHE Suche und wird gemerkt — sonst
    // würde derselbe, tatsächlich ergebnislose Begriff bei jedem erneuten Tippen wieder
    // Anfragen kosten und das Minutenbudget unnötig aufbrauchen.
    ftOffQueryCacheSet(query.trim(), first.results);
    return first;
  }
  // Bei einem Limit-Treffer NICHT erneut versuchen — das würde die Sperre nur verlängern.
  // Ebenso wenig, wenn das Minutenbudget bereits aufgebraucht ist: der zweite Versuch würde
  // ohnehin sofort als 'ratelimited' zurückkommen und nur zusätzlich Zeit kosten.
  if(first.reason === 'ratelimited') return first;
  if(ftOffSearchBudgetLeft() < 2 || ftOffSearchCooldownLeftMs() > 0) return first; // Wiederholung nur mit genug Budget für beide Server
  if(Date.now() - startedAt > 5000) return first; // schon lange gewartet: lieber gleich den Knopf „Erneut versuchen“ zeigen
  await ftDelay(first.reason === 'overloaded' ? 2000 : 1200);
  const second = await run();
  if(!second.reason) ftOffQueryCacheSet(query.trim(), second.results);
  return second;
}
// Hinweistext, wenn eine Online-Suche keine Treffer gebracht hat (reason aus ftOffSearch()).
function ftOffReasonText(reason){
  if(reason === 'offline') return 'Offline — nur lokale Treffer verfügbar.';
  if(reason === 'ratelimited'){
    const wait = ftOffSearchWaitSeconds();
    return 'Zu viele Suchanfragen an die Online-Datenbank.' + (wait > 0 ? ` Noch ca. ${wait} Sekunde${wait === 1 ? '' : 'n'}.` : '');
  }
  if(reason === 'unreachable') return 'Online-Datenbank gerade nicht erreichbar.';
  if(reason === 'overloaded') return 'Online-Datenbank ist gerade überlastet. Kurz warten und nochmal versuchen.';
  return 'Keine Online-Treffer.';
}
// Online-Teil der beiden „Zutat hinzufügen“-Fenster: gesucht wird erst auf Knopfdruck/Enter,
// wie auf der normalen Hinzufügen-Seite. Vorher ging bei jeder Tipppause eine Anfrage raus, das
// Minutenlimit war dadurch nach wenigen Wörtern verbraucht.
function ftWireOnlinePicker(input, box, localHTML, rowHTML, wireRows){
  const show = online => {
    box.innerHTML = localHTML(input.value) + `<div class="ft-section-label">Online-Datenbank</div>${online}`;
    wireRows();
    const btn = box.querySelector('[data-off-search]');
    if(btn) btn.onclick = search;
  };
  const button = label => `<button class="ft-btn-ghost" data-off-search>${label}</button>`;
  async function search(){
    const q = input.value;
    if(!q.trim()) return;
    input.blur(); // Tastatur schließen, damit die Treffer sichtbar sind
    show(`<div class="loading-row">Suche läuft …</div>`);
    const { results, reason } = await ftOffSearch(q);
    if(input.value !== q || !box.isConnected) return; // veraltete Antwort
    show(results.length ? results.map(rowHTML).join('')
      : `<div class="no-results">${ftOffReasonText(reason)}</div>` + (reason && reason !== 'offline' ? button('Erneut versuchen') : ''));
  }
  input.addEventListener('input', () => {
    if(!input.value.trim()){ box.innerHTML = ''; return; }
    show(button(`Online nach „${ftEscapeHTML(input.value.trim())}“ suchen`));
  });
  input.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); search(); } });
}
async function ftOffMultiWordSearchAttempt(query, tokens){
  // NACHEINANDER statt parallel und nur so weit wie nötig (siehe Kommentar zum OFF-Suchlimit
  // oben): erst die volle Phrase — liefert die schon Treffer, ist gar keine weitere Anfrage
  // nötig (das ist der häufige Fall). Erst wenn nichts zurückkommt, werden einzelne Wörter
  // nachgefragt, und auch dann höchstens FT_OFF_TOKEN_QUERY_CAP viele und nur solange noch
  // Budget übrig ist. Vorher liefen ALLE Anfragen gleichzeitig los, auch wenn die erste bereits
  // gereicht hätte — das war der Hauptgrund für die schnell erschöpfte Minutenquote.
  const phrase = await ftOffSearchAttempt(query, 15);
  if (phrase.results.length){
    const tokensNorm = tokens.map(ftNormalizeSearchText);
    const filtered = phrase.results
      .map(f => ({f, s: ftOffMatchScore(f, tokensNorm)}))
      .filter(x => x.s > 0)
      .sort((a,b) => b.s - a.s)
      .map(x => x.f);
    if (filtered.length) return {results: filtered, reason: null};
  }
  if (phrase.reason === 'ratelimited') return {results: [], reason: 'ratelimited'};
  // Server überlastet/nicht erreichbar: Einzelwort-Anfragen würden nur weiteres Budget verbrennen.
  if (phrase.reason === 'overloaded' || phrase.reason === 'unreachable' || phrase.reason === 'offline') return {results: [], reason: phrase.reason};

  const tokenQueries = tokens
    .filter(t => t.length >= 3) // sehr kurze Wörter ("mit", "g") bringen einzeln nichts, kosten aber Budget
    .filter(t => t.toLowerCase() !== query.trim().toLowerCase())
    .slice(0, FT_OFF_TOKEN_QUERY_CAP);
  const merged = new Map();
  phrase.results.forEach(f => merged.set(f.id, f));
  const reasons = [phrase.reason];
  for (const q of tokenQueries){
    if (ftOffSearchBudgetLeft() <= 0){ reasons.push('ratelimited'); break; }
    const a = await ftOffSearchAttempt(q, FT_OFF_TOKEN_PAGE_SIZE);
    reasons.push(a.reason);
    a.results.forEach(f => merged.set(f.id, f));
    if (a.reason === 'ratelimited') break;
    // Sobald genug lokal passende Treffer zusammengekommen sind, aufhören — weitere Wörter
    // würden das Ergebnis kaum verbessern, aber weiter Budget verbrauchen.
    const tokensNormEarly = tokens.map(ftNormalizeSearchText);
    const goodSoFar = [...merged.values()].filter(f => ftOffMatchScore(f, tokensNormEarly) > 0);
    if (goodSoFar.length >= 5) break;
  }

  const tokensNorm = tokens.map(ftNormalizeSearchText);
  const filtered = [...merged.values()]
    .map(f => ({f, s: ftOffMatchScore(f, tokensNorm)}))
    .filter(x => x.s > 0)
    .sort((a,b) => b.s - a.s)
    .map(x => x.f);
  // reason nur melden, wenn wirklich NICHTS zustande kam — sind gefilterte Treffer da, ist die
  // Suche als Ganzes erfolgreich, auch wenn z.B. der Phrasen-Versuch für sich allein
  // fehlgeschlagen war und nur ein Ein-Wort-Versuch etwas geliefert hat.
  if(filtered.length) return {results: filtered, reason: null};
  const reason = reasons.includes('ratelimited') ? 'ratelimited'
    : (reasons.includes('offline') ? 'offline'
    : (reasons.includes('overloaded') ? 'overloaded'
    : (reasons.includes('unreachable') ? 'unreachable' : null)));
  return {results: [], reason};
}

/* ============ Tagessummen ============ */
// Kleiner Fortschrittsbalken zu einem optionalen Tagesziel (siehe ftGoals, Einstellungen im
// Essenstracker) — liefert bewusst einen LEEREN String, wenn kein Ziel gesetzt ist, statt
// einen leeren/0%-Balken zu zeigen: ist gar kein Ziel hinterlegt, soll die Anzeige exakt wie
// vorher aussehen (nur die reine Zahl), nicht wie ein Fortschritt zu einem nicht vorhandenen
// Ziel. Bei Überschreiten des Ziels bleibt der Balken bei 100% stehen (kein Überlaufen über
// den Rand hinaus) — die Zahl daneben zeigt den tatsächlichen Wert ja ohnehin weiterhin an.
// Kurzes Label für eine Portionsangabe bei gruppierten Mahlzeiten-Einträgen (kind:'mealGroup',
// siehe ftAddMealGroupEntry() in 15c-food-add.js) — gängige Bruchteile als Bruch statt Dezimal
// ("1/2" statt "0,5"), alles andere als Faktor ("1,5×"). Von der Portionsauswahl (ftOpenPortion-
// Modal(), 15c) UND vom Tages-Snapshot-PDF (ftExportDaySnapshotPdf(), hier in 15b) genutzt —
// deshalb hier in 15a statt in einer der beiden Dateien, damit beide es ohne Ladereihenfolge-
// Probleme aufrufen können.
/* ============ Eigenes Design (Akkordeon "Design" in ftOpenSettingsSheet(), 15b-food-day.js)
   ============
   Effektive Getter, die IMMER zuerst ftThemeOverride prüfen und nur bei fehlendem Feld auf die
   allgemeine App-Einstellung zurückfallen (siehe Kommentar an ftThemeOverride oben) — genutzt
   sowohl vom Design-Akkordeon selbst (aktuellen Wert anzeigen) als auch von ftApplyTheme()
   (tatsächliches Setzen der CSS-Variablen). */
function ftCurrentThemeMode(){
  return ftThemeOverride.themeMode || currentThemeMode();
}
function ftCurrentAccentColor(){
  if (ftThemeOverride.accentColorId === 'custom' && ftThemeOverride.accentCustomHex){
    return { id: 'custom', name: 'Eigene Farbe', hex: ftThemeOverride.accentCustomHex };
  }
  if (ftThemeOverride.accentColorId){
    const found = allAccentSwatches().find(c => c.id === ftThemeOverride.accentColorId);
    if (found) return found;
  }
  return currentAccentColor();
}
function ftCurrentBgColor(){
  if (ftThemeOverride.bgColorId === 'custom' && ftThemeOverride.bgCustomHex){
    return { id: 'custom', name: 'Eigene Farbe', hex: ftThemeOverride.bgCustomHex };
  }
  if (ftThemeOverride.bgColorId === 'default') return null; // ausdrücklich KEIN eigener Hintergrund
  if (ftThemeOverride.bgColorId){
    const found = allBgSwatches().find(c => c.id === ftThemeOverride.bgColorId);
    if (found) return found;
  }
  return currentBgColor();
}
function ftCurrentAccentContrastThreshold(){
  const v = ftThemeOverride.accentContrastThreshold;
  return (typeof v === 'number' && v >= 0 && v <= 1) ? v : currentAccentContrastThreshold();
}
// Identisch zu bgSwatchesForCurrentMode() (02-state-theme.js), aber nach ftCurrentThemeMode()
// statt dem allgemeinen currentThemeMode() gefiltert — die Hintergrund-Palette im
// Essenstracker-Design-Akkordeon soll zum EIGENEN Hell-/Dunkelmodus passen, nicht zum
// gerade zufällig im allgemeinen Trainingsplan aktiven.
function ftBgSwatchesForCurrentMode(){
  const neutrals = ftCurrentThemeMode() === 'light' ? BG_NEUTRAL_COLORS.light : BG_NEUTRAL_COLORS.dark;
  const favs = favoriteAccentColors().map(hex => ({ id: `fav-${hex.replace('#','')}`, name: hex.toUpperCase(), hex, isFavorite: true }));
  return [...neutrals, ...favs];
}
// Identisch zu contrastTextColor() (02-state-theme.js), nur mit dem essenstracker-eigenen
// Kontrast-Schwellwert statt dem allgemeinen — kleine, bewusste Duplikation statt die
// allgemeine Funktion mit einem Parameter zu verbiegen, der überall sonst in der App nie
// gebraucht wird.
function ftContrastTextColor(hex){
  const r = parseInt(hex.slice(1,3), 16) / 255;
  const g = parseInt(hex.slice(3,5), 16) / 255;
  const b = parseInt(hex.slice(5,7), 16) / 255;
  const lin = c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > ftCurrentAccentContrastThreshold() ? '#121316' : '#ffffff';
}
// Identisch zu syncStatusBarColor() (02-state-theme.js), nur mit ftCurrentThemeMode() statt
// dem allgemeinen currentThemeMode() als Fallback für die Statusleisten-Farbe ohne eigenen
// Hintergrund.
function ftSyncStatusBarColor(resolvedBgColor){
  const hex = (resolvedBgColor && resolvedBgColor.hex) || (ftCurrentThemeMode() === 'light' ? '#f5f4f1' : '#121316');
  let meta = document.getElementById('metaThemeColor');
  if (!meta){
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('id', 'metaThemeColor');
    document.head.appendChild(meta);
  }
  // Nur das Attribut ändern, den Knoten NICHT austauschen — Begründung siehe
  // syncStatusBarColor() in 02-state-theme.js.
  if (meta.getAttribute('content') !== hex) meta.setAttribute('content', hex);
  const scheme = ftCurrentThemeMode() === 'light' ? 'light' : 'dark';
  document.documentElement.style.colorScheme = scheme;
  try{
    localStorage.setItem('themeColorHex', hex);
    localStorage.setItem('themeColorScheme', scheme);
  }catch(e){}
  // Gleiche Regel wie im übrigen Trainingsplan: Weicht das Erscheinungsbild vom Standard-Dunkel
  // ab, wird die Statusleiste ausgeblendet, weil ihre Farbe im installierten WebAPK fest ist
  // und dann nicht mehr passt (ausführliche Begründung bei syncFullscreenForTheme(),
  // 02-state-theme.js). Der Essenstracker kann ein eigenes Schema haben, deshalb reicht er
  // seinen eigenen Wunsch durch.
  if (typeof syncFullscreenForTheme === 'function'){
    syncFullscreenForTheme();
  }
}
// Essenstracker-Pendant zu applyTheme() (02-state-theme.js) — wird von JEDEM Essenstracker-
// Bildschirm-Renderer als allererstes aufgerufen (renderFoodTracker()/renderFoodStats()/
// renderFtAddFood()/renderFtMonthOverview()), damit das eigene Farbschema beim Betreten IMMER
// frisch angewendet wird, auch wenn zwischenzeitlich im allgemeinen Trainingsplan ein anderes
// Theme aktiv war. Schriftart bleibt bewusst UNANGETASTET (Nutzerwunsch: "außer Schriftart") —
// applyFontFamily() wird hier absichtlich nicht aufgerufen, die allgemeine Schriftart bleibt
// also auch im Essenstracker unverändert sichtbar. Das Zurücksetzen auf das allgemeine Theme
// beim Verlassen des Essenstrackers passiert NICHT hier, sondern zentral in
// renderViewByState() (06-navigation.js), da jeder Rücksprung (Zurück-Pfeil) über
// history.back() läuft und dort ankommt.
function ftApplyTheme(){
  document.documentElement.setAttribute('data-theme', ftCurrentThemeMode());
  const accentHex = ftCurrentAccentColor().hex;
  document.documentElement.style.setProperty('--accent', accentHex);
  document.documentElement.style.setProperty('--accent-contrast', ftContrastTextColor(accentHex));
  const bgColor = ftCurrentBgColor();
  const root = document.documentElement.style;
  if (bgColor){
    root.setProperty('--bg', bgColor.hex);
    const derived = deriveSurfaceColors(bgColor.hex);
    root.setProperty('--surface', derived.surface);
    root.setProperty('--surface-2', derived.surface2);
    root.setProperty('--border', derived.border);
  } else {
    root.removeProperty('--bg');
    root.removeProperty('--surface');
    root.removeProperty('--surface-2');
    root.removeProperty('--border');
  }
  syncAccentInk(accentHex, bgColor && deriveSurfaceColors(bgColor.hex).surface2);
  // Stil „Weich": gleiche festen Farben wie in der übrigen App (siehe applySoftStyle()).
  const soft = (typeof applySoftStyle === 'function') ? applySoftStyle(ftCurrentThemeMode()) : null;
  ftSyncStatusBarColor(soft || bgColor);
}

// Gesamtgewicht (g) einer Mahlzeit-Basis (Portion 1×) = Summe der hinterlegten Gramm-Mengen aller
// Zutaten. Stückangaben tragen ihr Gramm-Äquivalent ohnehin in amountG (siehe
// ftResolveSavedMealItems(), 15c). Basis für die Gramm-Eingabe im Portions-Dialog
// (ftOpenPortionModal(), 15c) und die Gramm-Anzeige in der Tagesansicht.
function ftMealItemsTotalG(items){
  return (items||[]).reduce((s,i) => s + (parseFloat(i.amountG)||0), 0);
}
function ftPortionLabel(p){
  if(Math.abs(p-0.25)<0.001) return '1/4';
  if(Math.abs(p-0.5)<0.001) return '1/2';
  if(Math.abs(p-0.75)<0.001) return '3/4';
  if(Math.abs(p-1)<0.001) return '1×';
  // NICHT ftFormatNum() (rundet auf die nächsten 0,5 — gedacht für Gramm-/Stückangaben, siehe
  // dort) — das würde z.B. 0,3 fälschlich als "0,5×" anzeigen, obwohl intern korrekt mit 0,3
  // weitergerechnet wird (Bug: Anzeige und tatsächlich berechnete kcal liefen auseinander).
  // Stattdessen auf 2 Nachkommastellen runden und überflüssige Nullen abschneiden.
  const rounded = Math.round(p*100)/100;
  return rounded.toString().replace('.', ',')+'×';
}
function ftGoalBarHTML(value, goal, color, small){
  if (!goal) return '';
  const pct = Math.min(100, Math.round(value / goal * 100));
  return `<div class="ft-goal-bar${small ? ' ft-goal-bar-small' : ''}"><div class="ft-goal-bar-fill" style="width:${pct}%; background:${color};"></div></div>`;
}
function ftComputeTotals(iso){
  const day = ftGetDay(iso);
  let kcal=0,p=0,c=0,f=0,fiber=0,sugar=0,salt=0;
  for(const key of FT_MEAL_KEYS){
    for(const e of day[key]){
      kcal += e.kcal; p += e.p; c += e.c; f += e.f;
      fiber += e.fiber||0; sugar += e.sugar||0; salt += e.salt||0;
    }
  }
  return {
    kcal:Math.round(kcal), p:Math.round(p), c:Math.round(c), f:Math.round(f),
    fiber:Math.round(fiber*10)/10, sugar:Math.round(sugar*10)/10, salt:Math.round(salt*100)/100,
  };
}
// Echte (unhalbierte) Summe der tatsächlich geloggten Einträge einer Mahlzeit — Basis für die
// Hälfte-Berechnung sowohl auf der Quell- als auch der Ziel-Seite einer Aufteilung (siehe
// ftMealTotal() unten und ftOpenSplitMealPrompt(), 15b-food-day.js).
function ftMealRealTotal(iso, meal){
  return Math.round(ftGetDay(iso)[meal].reduce((s,e)=>s+e.kcal,0));
}
// Angezeigte Summe inkl. einer eventuell aktiven Aufteilen-Verknüpfung: ist diese Mahlzeit
// QUELLE einer Aufteilung, wird nur die Hälfte ihrer eigenen echten Summe gezeigt (die andere
// Hälfte "gehört" der Zielmahlzeit); ist sie ZIEL einer Aufteilung, kommt zusätzlich die
// Hälfte der Quellmahlzeit oben drauf. Die zugrunde liegenden Einträge selbst bleiben davon
// immer unangetastet — rein rechnerisch/darstellerisch, siehe ftDaySplitMeals().
function ftMealTotal(iso, meal){
  const splits = ftDaySplitMeals(iso);
  let total = ftMealRealTotal(iso, meal);
  if (splits[meal]) total = Math.round(total / 2);
  const incomingSource = Object.keys(splits).find(k => splits[k] === meal);
  if (incomingSource) total += Math.round(ftMealRealTotal(iso, incomingSource) / 2);
  return total;
}


function ftIconChevron(dir){
  const rotate = dir==='left' ? '' : 'transform="scale(-1,1)"';
  return `<svg viewBox="0 0 24 24" fill="none" ${rotate}><path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function ftIconX(){ return `<svg viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`; }
function ftIconPlus(){ return `<svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`; }
function ftIconStar(filled){
  return `<svg viewBox="0 0 24 24" fill="${filled?'currentColor':'none'}"><path d="M12 3l2.6 5.9 6.4.6-4.8 4.3 1.4 6.3L12 17l-5.6 3.1 1.4-6.3-4.8-4.3 6.4-.6L12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
function ftIconBarcode(){
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M4 5v14M8 5v14M11 5v14M15 5v14M18 5v14M21 5v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}
// Lupe für den expliziten "Online suchen"-Button neben dem Suchfeld (siehe renderFtAddFood(),
// 15c-food-add.js) — die Online-Suche läuft bewusst NICHT mehr automatisch beim Tippen.
function ftIconSearch(){
  return `<svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}
function ftIconTrash(){
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4.5a1 1 0 011-1h4a1 1 0 011 1V7m-9 0l1 13a1 1 0 001 1h8a1 1 0 001-1l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
// Stift-Icon fürs Bearbeiten einer gespeicherten Mahlzeit-Vorlage (ftOpenEditSavedMealSheet(),
// 15b-food-day.js) — neben dem bestehenden Löschen-Symbol (ftIconTrash) auf derselben Zeile.
function ftIconPencil(){
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M12 20h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function ftIconRepeat(){
  return `<svg viewBox="0 0 24 24" fill="none" width="16" height="16"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function ftIconGear(){
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M12 15a3 3 0 100-6 3 3 0 000 6z" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 13.5a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V19.5a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H4.5a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H10a1.65 1.65 0 001-1.51V4.5a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V10a1.65 1.65 0 001.51 1h.09a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
function ftIconCheck(){
  return `<svg viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ============ Overlay-Grundgerüst ============
   Angedockt an das bestehende Zurück-Tasten-System (overlayCloseStack,
   pushOverlayState()/popOverlayStateIfOpen(), siehe 06-navigation.js) —
   siehe Erläuterung am Dateikopf. */
const ftOverlays = document.getElementById('ftOverlays');
let ftSavedScrollY = 0;
// Generationszähler gegen einen Wettlauf, der auftritt, wenn ein neues Overlay sehr kurz nach
// dem Schließen eines vorherigen geöffnet wird (z. B. ftHandleScannedCode(): schließt sofort
// die Barcode-Eingabe und öffnet — bei einem bereits bekannten Barcode SOFORT, ohne auf eine
// Online-Antwort zu warten — direkt die Mengen-Auswahl). ftRemoveOverlayDOM() räumt den DOM
// erst zeitversetzt auf (200ms, damit die Schließen-Animation noch sichtbar ist) — ohne diesen
// Zähler hätte dieser verzögerte Aufräum-Timer das inzwischen längst neu geöffnete Overlay
// wieder gelöscht, kurz nachdem es erschien.
let ftOverlayGeneration = 0;
function ftLockBodyScroll(){
  ftSavedScrollY = window.scrollY;
  document.body.style.position = 'fixed';
  document.body.style.top = -ftSavedScrollY + 'px';
  document.body.style.left = '0';
  document.body.style.right = '0';
}
function ftUnlockBodyScroll(){
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.left = '';
  document.body.style.right = '';
  window.scrollTo(0, ftSavedScrollY);
}
function ftOpenOverlay(html, {type='sheet'}={}){
  const wasEmpty = !ftOverlays.querySelector('.sheet, .modal');
  ftOverlayGeneration++;
  const centeredClass = type === 'modal' ? ' overlay-backdrop-centered' : '';
  ftOverlays.innerHTML = `<div class="overlay-backdrop${centeredClass}" id="ftOvBackdrop">${html}</div>`;
  if(wasEmpty){
    ftLockBodyScroll();
    if (!overlayCloseStack.includes(ftRemoveOverlayDOM)) pushOverlayState(ftRemoveOverlayDOM);
  }
  ftApplyOverlayViewport();
  requestAnimationFrame(()=>{
    const bd = document.getElementById('ftOvBackdrop');
    if (bd) bd.classList.add('open');
    const el = ftOverlays.querySelector('.sheet, .modal');
    if(el) el.classList.add('open');
  });
  const bd = document.getElementById('ftOvBackdrop');
  // Nur Klicks WIRKLICH auf den Hintergrund schließen, nicht auf den Sheet-/Modal-Inhalt
  // selbst — der liegt jetzt (siehe CSS-Umbau oben) als Flex-Kind INNERHALB des Backdrops,
  // ein simples "onclick aufs Backdrop-Element" würde also bei jedem Klick irgendwo im Sheet
  // fälschlich mitschließen, da Klicks im DOM bis zum Backdrop hochblubbern.
  if (bd) bd.onclick = (ev) => { if (ev.target === bd) ftCloseOverlay(); };
}
function ftRemoveOverlayDOM(){
  const el = ftOverlays.querySelector('.sheet, .modal');
  const bd = document.getElementById('ftOvBackdrop');
  if(el) el.classList.remove('open');
  if(bd) bd.classList.remove('open');
  ftUnlockBodyScroll();
  const generationAtClose = ftOverlayGeneration;
  setTimeout(()=>{
    // Falls in der Zwischenzeit (siehe Kommentar bei ftOverlayGeneration oben) bereits ein
    // neues Overlay geöffnet wurde, NICHT löschen — das würde dessen frischen Inhalt wieder
    // entfernen, obwohl er gar nichts mit diesem Schließen-Vorgang zu tun hat.
    if (ftOverlayGeneration === generationAtClose) ftOverlays.innerHTML='';
  }, 200);
}
function ftCloseOverlay(){
  popOverlayStateIfOpen();
  ftRemoveOverlayDOM();
}
function ftToast(msg){
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show'));
  setTimeout(()=>{ t.classList.remove('show'); setTimeout(()=>t.remove(), 250); }, 1800);
}
function ftToastWithUndo(msg, onUndo, label = 'Rückgängig'){
  const t = document.createElement('div');
  t.className = 'toast toast-undo';
  t.innerHTML = `<span>${ftEscapeHTML(msg)}</span><button class="toast-undo-btn">${label}</button>`;
  document.body.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show'));
  let done = false;
  const dismiss = ()=>{ if(done) return; done = true; t.classList.remove('show'); setTimeout(()=>t.remove(), 250); };
  const timer = setTimeout(dismiss, 4500);
  t.querySelector('.toast-undo-btn').onclick = ()=>{
    if(done) return;
    clearTimeout(timer);
    done = true;
    onUndo();
    t.classList.remove('show');
    setTimeout(()=>t.remove(), 250);
  };
}

/* ============ Backdrop über der Tastatur halten ============
   Gleiche Technik wie wireViewportAwareOverlays() (03-input-widgets.js) für die übrigen
   Popups der App: position:fixed bezieht sich auf die volle Fenstergröße INKLUSIVE des von
   der Tastatur verdeckten Bereichs — window.visualViewport meldet dagegen live die
   tatsächlich sichtbare Höhe. Höhe/Top des Backdrops (jetzt zugleich der Flex-Wrapper für
   Sheet/Modal, siehe CSS) werden bei jeder Änderung (Tastatur auf/zu, Zoom, Rotation) neu
   gesetzt; Sheet/Modal richten sich als Flex-Kinder automatisch daran aus.
   Bewusst NICHT mehr die vorherige Eigenlösung (Sheet selbst position:fixed, bottom+max-
   height bei jedem Resize neu berechnet): die feuerte während der Tastatur-Einblendanimation
   auf Android mehrfach hintereinander mit leicht unterschiedlichen Zwischenwerten, wodurch
   das Sheet sichtbar nachfederte/wackelte, statt nur einmal glatt hochzurutschen. Die Höhe/
   Top-Technik hier ist exakt dieselbe, die für den Rest der App bereits ohne dieses Nachfedern
   läuft. */
function ftApplyOverlayViewport(){
  const vv = window.visualViewport;
  const bd = document.getElementById('ftOvBackdrop');
  if (!vv || !bd) return;
  bd.style.height = vv.height + 'px';
  bd.style.top = vv.offsetTop + 'px';
}
if (window.visualViewport){
  window.visualViewport.addEventListener('resize', ftApplyOverlayViewport);
  window.visualViewport.addEventListener('scroll', ftApplyOverlayViewport);
}

/* ============ Tagessummen für andere Screens (Trainingskalender) ============
   ftDayTotalsForISO()/ftAllDayTotals()/ftComputeMonthStats() liegen bewusst hier statt in
   15d-food-stats.js (siehe Erläuterung am Dateikopf) — 05-calendar.js (Tages-Popup und
   Monatsbericht im TRAININGSkalender) ruft beide für die Essenstracker-Werte desselben Tages
   auf, unabhängig davon, ob die Essenstracker-Statistikseite je geöffnet wurde. */
// Tage mit weniger als dieser Kalorienzahl gelten als "nicht eingetragen" (nicht als 0 kcal):
// Sie fallen aus ALLEN Statistiken, Durchschnitten, Serien und Monatsübersichten heraus, die
// über ftDayTotalsForISO()/ftAllDayTotals() laufen. Die Einträge selbst bleiben unangetastet
// und sind im Tagesbildschirm weiterhin sichtbar/bearbeitbar.
const FT_MIN_TRACKED_KCAL = 1000;
function ftIsDayTracked(iso){ return !!ftDayTotalsForISO(iso); }
// includeSmall: die 1000-kcal-Regel überspringen — nur für die Ansicht "Tag", die den laufenden
// Tag zeigt (nach dem Frühstück sind es meist noch keine 1000 kcal). Ohne Einträge weiterhin null.
function ftDayTotalsForISO(iso, includeSmall){
  const day = ftDays[iso];
  if (!day) return null;
  let kcal=0,p=0,c=0,f=0,fiber=0,sugar=0,salt=0;
  FT_MEAL_KEYS.forEach(k => (day[k]||[]).forEach(e => {
    kcal+=e.kcal; p+=e.p; c+=e.c; f+=e.f;
    fiber+=e.fiber||0; sugar+=e.sugar||0; salt+=e.salt||0;
  }));
  const hasEntries = FT_MEAL_KEYS.some(k => (day[k]||[]).length);
  if (includeSmall ? !hasEntries : kcal < FT_MIN_TRACKED_KCAL) return null;
  return {
    kcal: Math.round(kcal), p: Math.round(p), c: Math.round(c), f: Math.round(f),
    fiber: Math.round(fiber*10)/10, sugar: Math.round(sugar*10)/10, salt: Math.round(salt*100)/100,
  };
}
function ftAllDayTotals(){
  return Object.keys(ftDays).map(iso => {
    const totals = ftDayTotalsForISO(iso);
    return totals ? { date: iso, ...totals } : null;
  }).filter(Boolean)
    .sort((a,b) => a.date.localeCompare(b.date));
}
// Tage, die in Durchschnitte einfließen: Der laufende Tag ist noch nicht fertig eingetragen und
// würde jeden Schnitt drücken, sobald er über 1000 kcal liegt — er zählt deshalb erst ab morgen
// mit. Ist er der einzige Tag der Liste, bleibt er drin (sonst wäre die Statistik am ersten Tag
// leer). Serien, Kalender, Tagesbalken und "Tage protokolliert" zählen ihn weiterhin sofort.
function ftDaysForAverage(days){
  const today = ftTodayISO();
  const done = days.filter(d => d.date < today);
  return done.length ? done : days;
}
// Food-Pendant zu computeMonthReportData()/renderMonthReport() (05-calendar.js) — deutlich
// schlanker, da hier keine Übungen/Sätze/Rekorde existieren: Tage protokolliert, Ø kcal/Makros
// pro geloggtem Tag, höchster/niedrigster Tag, Delta zum Vormonat (Ø kcal).
function ftComputeMonthStats(year, month){
  const monthDays = ftAllDayTotals().filter(d => {
    const dt = ftParseISO(d.date);
    return dt.getFullYear() === year && dt.getMonth() === month;
  });
  const count = monthDays.length;
  const avgDays = ftDaysForAverage(monthDays);
  const avg = key => count ? Math.round(avgDays.reduce((a,d) => a + d[key], 0) / avgDays.length) : 0;
  const highest = count ? monthDays.reduce((a,d) => d.kcal > a.kcal ? d : a) : null;
  const lowest = count ? avgDays.reduce((a,d) => d.kcal < a.kcal ? d : a) : null;

  let prevYear = year, prevMonth = month - 1;
  if (prevMonth < 0){ prevMonth = 11; prevYear -= 1; }
  const prevMonthDays = ftAllDayTotals().filter(d => {
    const dt = ftParseISO(d.date);
    return dt.getFullYear() === prevYear && dt.getMonth() === prevMonth;
  });
  const prevAvgKcal = prevMonthDays.length ? Math.round(prevMonthDays.reduce((a,d) => a+d.kcal, 0) / prevMonthDays.length) : null;

  return {
    count, avgKcal: avg('kcal'), avgP: avg('p'), avgC: avg('c'), avgF: avg('f'),
    highest, lowest, prevAvgKcal
  };
}

function ftBuildExportPayload(){
  return {
    days: ftDays, favorites: ftFavorites, customFoods: ftCustomFoods, savedMeals: ftSavedMeals,
    recent: ftRecent, lastAmounts: ftLastAmounts, usageCount: ftFoodUsageCount, goals: ftGoals,
    // BUGFIX: fehlte hier bisher komplett. ftOffCache enthält die vollen Nährwert-Details zu
    // jedem per Barcode-Scan oder Online-Suche gefundenen Lebensmittel — Tageseinträge
    // speichern selbst nur kcal/Makros direkt (bleiben also korrekt), referenzieren für
    // Bearbeiten/Portionsänderung aber per sourceFoodId auf diesen Cache. Ohne ihn im Export
    // zeigte ein Antippen eines solchen Eintrags nach einem Reimport "Lebensmittel nicht mehr
    // verfügbar", obwohl die Daten selbst (Name, kcal, Menge) weiterhin korrekt angezeigt wurden.
    offCache: ftOffCache,
    // Supplements, eigene Nährstoff-Ziele und Bezugsgröße (15e/15f)
    supplements: typeof ftSupps !== 'undefined' ? { items: ftSupps, log: ftSuppLog } : undefined,
    microCustom: typeof ftMicroCustom !== 'undefined' ? ftMicroCustom : undefined,
    microSex: typeof ftMicroSex !== 'undefined' ? ftMicroSex : undefined,
  };
}
// Übernimmt ein per ftBuildExportPayload() (oder kompatibel) erzeugtes Essenstracker-
// Datenobjekt UND speichert es persistent — von ftImportData() (eigenständiger Essenstracker-
// Import) UND vom allgemeinen Trainings-Import (10-plan-settings.js) genutzt, wenn die
// importierte Datei ein "food"-Feld enthält.
async function ftApplyImportedData(food){
  ftDays = food.days || {};
  ftFavorites = food.favorites || [];
  ftCustomFoods = food.customFoods || [];
  ftSavedMeals = food.savedMeals || [];
  ftRecent = food.recent || {breakfast:[], lunch:[], dinner:[], snacks:[]};
  ftLastAmounts = food.lastAmounts || {};
  ftFoodUsageCount = food.usageCount || {};
  ftGoals = food.goals || { kcal: null, p: null, c: null, f: null };
  // Fehlt offCache in der Datei (z. B. ein Export aus der Zeit vor diesem Bugfix), bestehenden
  // Cache auf diesem Gerät NICHT wegwerfen — sonst würde ein Reimport einer alten Sicherung
  // sogar noch vorhandene, funktionierende Einträge kaputt machen. Nur überschreiben, wenn die
  // Datei tatsächlich welche mitbringt.
  if (food.offCache) ftOffCache = food.offCache;
  if (food.supplements && typeof ftSupps !== 'undefined'){
    ftSupps = food.supplements.items || []; ftSuppLog = food.supplements.log || {};
    ftSave('supplements', { items: ftSupps, log: ftSuppLog });
  }
  if (food.microCustom && typeof ftMicroCustom !== 'undefined'){ ftMicroCustom = food.microCustom; ftSave('microCustom', ftMicroCustom); }
  if (food.microSex && typeof ftMicroSex !== 'undefined'){ ftMicroSex = food.microSex; ftSave('microSex', ftMicroSex); }
  if (typeof ftMicroCacheClear === 'function') ftMicroCacheClear();
  if (typeof ftStockForget === 'function') await ftStockForget();
  foodTrackerLoaded = true;
  await Promise.all([
    // BUGFIX: schreibt jetzt direkt korrekt gechunkt (siehe writeFoodDayChunks(), 01-storage.js)
    // statt wie zuvor in den veralteten Einzel-Blob-Key 'food:days' — der verließ sich beim
    // nächsten Laden auf den Migrations-Zweig in loadAllFoodDays(), der durch einen
    // unabhängigen Bug (siehe dortiger Kommentar) übersprungen werden konnte, wenn schon vorher
    // (z. B. direkt nach einem Speicher-Reset) ein leerer Chunk-Index geschrieben worden war —
    // die importierten Tage lagen dann zwar unversehrt in der Datenbank, wurden aber nie mehr
    // geladen. Direktes Schreiben in Chunks umgeht diesen Umweg komplett.
    writeFoodDayChunks(ftDays),
    ftSave('favorites', ftFavorites),
    ftSave('customFoods', ftCustomFoods),
    ftSave('savedMeals', ftSavedMeals),
    ftSave('recent', ftRecent),
    ftSave('lastAmounts', ftLastAmounts),
    ftSave('usageCount', ftFoodUsageCount),
    ftSave('goals', ftGoals),
    ftSave('offCache', ftOffCache),
  ]);
  await deleteJSON('food:days').catch(() => {}); // falls hier zufällig noch ein alter Legacy-Blob-Rest lag
}

// Löscht ALLE Essensdaten ("App zurücksetzen" mit Auswahl "Essen", 10-plan-settings.js) und lädt
// danach den leeren Ausgangszustand neu, genau wie bei einer frischen Installation.
async function ftResetAllData(){
  await saveAllFoodDaysBulk({}); // löscht die Monats-Chunks, nicht nur deren Index
  for (const key of ['days', 'favorites', 'customFoods', 'savedMeals', 'recent', 'offCache', 'lastAmounts',
    'usageCount', 'goals', 'themeOverride', 'autoMeals', 'mealCollapse', 'supplements', 'microCustom',
    'microSex', 'seedFlammkuchen', 'stock']){
    await deleteJSON('food:' + key);
  }
  ftSupps = []; ftSuppLog = {}; ftSuppLoaded = false;
  ftMicroSex = 'm'; ftMicroCustom = {}; ftMicroSettingsLoaded = false;
  ftMicroCacheClear();
  foodTrackerLoaded = false;
  await initFoodTracker();
}

function ftExportData(){
  const payload = {
    exportedAt: new Date().toISOString(),
    version: 1,
    ...ftBuildExportPayload(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `essenstracker-backup-${ftTodayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  ftToast('Export gestartet');
}

async function ftImportData(file){
  const reader = new FileReader();
  reader.onload = async ()=>{
    let parsed;
    try{ parsed = JSON.parse(reader.result); }
    catch(e){ ftToast('Datei ist kein gültiges JSON'); return; }
    // Essensliste statt Backup gewählt: ergänzt nur Einträge, darf also nicht ersetzen
    if(parsed && parsed.type === FT_LIST_TYPE){ ftOpenFoodListSheet(reader.result); return; }
    if(!parsed || typeof parsed !== 'object' || !parsed.days){
      ftToast('Datei sieht nicht wie ein Essenstracker-Backup aus');
      return;
    }
    if(!await appConfirm('Backup einspielen?', { text: 'Vorhandene Daten auf diesem Gerät werden durch die Backup-Datei ersetzt.', ok: 'Ersetzen' })) return;
    await ftApplyImportedData(parsed);
    ftCloseOverlay();
    renderFoodTracker();
    ftToast('Import erfolgreich');
  };
  reader.readAsText(file);
}
