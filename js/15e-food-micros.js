/* ---------------------------------------------------
   15e-food-micros.js
   ---------------------------------------------------
   Essenstracker: Vitamine & Mineralstoffe.

   - Nährstoffprofile pro 100 g kommen aus js/data/micro-data.js (Grundlebensmittel +
     recherchierte Markenprodukte). Online gefundene Produkte bringen ggf. eigene,
     vom Hersteller deklarierte Werte mit (food.micro, siehe ftNormalizeOFF()) — die
     haben Vorrang. Alles andere wird über den Namen einem passenden Grundlebensmittel
     zugeordnet (ftMicroEstimate) und gilt als geschätzt.
   - Ausnahme sind Einträge aus "Essensliste einfügen": Sie haben kein Lebensmittel dahinter und
     bringen ihre (von der KI geschätzten) Werte für die gegessene Menge selbst mit (entry.micro).
   - Alle anderen Tageseinträge speichern KEINE Mikronährstoffe — gerechnet wird immer aus
     sourceFoodId × Menge. Dadurch gilt alles automatisch auch rückwirkend für bereits
     protokollierte Tage, und verbesserte Daten wirken sofort überall.
   - Natrium: hat ein Eintrag einen eigenen Salzwert (Produktangabe), wird der genommen
     (1 g Salz = 393 mg Natrium), sonst der Datenbankwert.
   - Niacin als Niacin-Äquivalent: + Tryptophan-Anteil aus dem Eiweiß (≈ 1 % des Proteins,
     60 mg Tryptophan = 1 mg Niacin-Äquivalent).
   - Einträge ohne Nährstoffdaten (z. B. von Hand eingetragene Gesamtwerte) sind NICHT ERFASST, nicht 0:
     siehe FT_MICRO_KNOWN_SHARE.
   - Tage unter 1000 kcal zählen wie überall als "nicht eingetragen" (ftDayTotalsInPeriod).

   Referenzwerte: DGE/ÖGE, Referenzwerte für die Nährstoffzufuhr, 3. Auflage 2025,
   Erwachsene 25 bis unter 51 Jahre. Höchstmengen (UL): EFSA.
--------------------------------------------------- */

// ref: { m, w } = Referenzwert Männer/Frauen. kind: 'min' (Mindestens erreichen),
// 'limit' (Natrium — Orientierung nach oben). range: Schätzwert-Spanne (nur Anzeige).
// ul: tolerierbare Höchstmenge (EFSA) — nur als Warnung, wenn der Ø darüber liegt.
const FT_MICRO_DEFS = [
  { k:'a',   name:'Vitamin A', short:'Vit. A', unit:'µg', grp:'vit', ref:{ m:850, w:700 }, ul:3000,
    info:'Sehen, Haut, Immunsystem. Als Retinol in tierischen Lebensmitteln, als Beta-Carotin in orangem und grünem Gemüse.' },
  { k:'d',   name:'Vitamin D', short:'Vit. D', unit:'µg', grp:'vit', ref:{ m:20, w:20 }, ul:100, est:true,
    info:'Knochen, Muskeln, Immunsystem. Wird zu 80–90 % in der Haut durch Sonnenlicht gebildet — der Referenzwert gilt für den Fall ohne Eigenbildung. Über Lebensmittel (v. a. fetter Fisch, Eier) kommen typischerweise nur 2–4 µg.' },
  { k:'e',   name:'Vitamin E', short:'Vit. E', unit:'mg', grp:'vit', ref:{ m:8, w:8 }, ul:300, est:true,
    info:'Schützt Zellen vor oxidativem Stress. Vor allem in Pflanzenölen, Nüssen und Samen.' },
  { k:'k',   name:'Vitamin K', short:'Vit. K', unit:'µg', grp:'vit', ref:{ m:70, w:60 }, est:true,
    info:'Blutgerinnung und Knochen. Vor allem in grünem Blattgemüse und Kohl.' },
  { k:'b1',  name:'Vitamin B1', short:'B1', unit:'mg', grp:'vit', ref:{ m:1.2, w:1.0 },
    info:'Thiamin — Energiestoffwechsel und Nerven. Vollkorn, Hülsenfrüchte, Schweinefleisch.' },
  { k:'b2',  name:'Vitamin B2', short:'B2', unit:'mg', grp:'vit', ref:{ m:1.4, w:1.1 },
    info:'Riboflavin — Energiestoffwechsel. Milchprodukte, Eier, Fleisch, Vollkorn.' },
  { k:'b3',  name:'Niacin', short:'Niacin', unit:'mg', grp:'vit', ref:{ m:15, w:12 },
    info:'Niacin-Äquivalente (inkl. Bildung aus Tryptophan) — Energiestoffwechsel. Fleisch, Fisch, Milchprodukte, Nüsse.' },
  { k:'b5',  name:'Pantothensäure', short:'B5', unit:'mg', grp:'vit', ref:{ m:5, w:5 }, est:true,
    info:'Energiestoffwechsel. In fast allen Lebensmitteln enthalten.' },
  { k:'b6',  name:'Vitamin B6', short:'B6', unit:'mg', grp:'vit', ref:{ m:1.6, w:1.4 }, ul:12,
    info:'Eiweißstoffwechsel und Nerven. Fleisch, Fisch, Vollkorn, Hülsenfrüchte, Bananen, Kartoffeln.' },
  { k:'fol', name:'Folat', short:'Folat', unit:'µg', grp:'vit', ref:{ m:300, w:300 },
    info:'Zellteilung und Blutbildung. Grünes Blattgemüse, Hülsenfrüchte, Vollkorn, Eier.' },
  { k:'b12', name:'Vitamin B12', short:'B12', unit:'µg', grp:'vit', ref:{ m:4, w:4 }, est:true,
    info:'Blutbildung und Nerven. Fast nur in tierischen Lebensmitteln — bei pflanzlicher Ernährung über angereicherte Produkte oder ein Präparat.' },
  { k:'vc',  name:'Vitamin C', short:'Vit. C', unit:'mg', grp:'vit', ref:{ m:110, w:95 },
    info:'Immunsystem, Bindegewebe, verbessert die Eisenaufnahme aus Pflanzen. Paprika, Kohl, Zitrusfrüchte, Beeren.' },
  { k:'ca',  name:'Calcium', short:'Calcium', unit:'mg', grp:'min', ref:{ m:1000, w:1000 }, ul:2500,
    info:'Knochen, Zähne, Muskeln. Milchprodukte, Käse, mit Calcium gefällter Tofu, calciumreiches Mineralwasser, Grünkohl.' },
  { k:'mg',  name:'Magnesium', short:'Magnesium', unit:'mg', grp:'min', ref:{ m:350, w:300 }, est:true,
    info:'Muskeln und Nerven. Vollkorn, Hülsenfrüchte, Nüsse, Samen, Tofu.' },
  { k:'kal', name:'Kalium', short:'Kalium', unit:'mg', grp:'min', ref:{ m:4000, w:4000 }, est:true,
    info:'Muskeln, Nerven, Blutdruck. Gemüse, Kartoffeln, Hülsenfrüchte, Obst, Nüsse.' },
  { k:'na',  name:'Natrium', short:'Natrium', unit:'mg', grp:'min', ref:{ m:1500, w:1500 }, max:2360, kind:'limit', est:true,
    info:'Kommt fast vollständig aus Salz (1 g Salz = 0,4 g Natrium). Orientierungswert der DGE: höchstens 6 g Salz am Tag.' },
  { k:'ph',  name:'Phosphor', short:'Phosphor', unit:'mg', grp:'min', ref:{ m:550, w:550 }, est:true,
    info:'Knochen und Energiestoffwechsel. Milchprodukte, Fleisch, Fisch, Vollkorn — Mangel ist praktisch ausgeschlossen.' },
  { k:'fe',  name:'Eisen', short:'Eisen', unit:'mg', grp:'min', ref:{ m:11, w:16 },
    info:'Sauerstofftransport. Fleisch, Hülsenfrüchte, Vollkorn, Tofu. Pflanzliches Eisen wird schlechter aufgenommen — Vitamin C zur Mahlzeit hilft, Kaffee/Tee hemmen.' },
  { k:'zn',  name:'Zink', short:'Zink', unit:'mg', grp:'min', ref:{ m:14, w:8 }, ul:25,
    info:'Immunsystem, Wundheilung, Stoffwechsel. Fleisch, Käse, Vollkorn, Hülsenfrüchte, Nüsse. Referenz bei mittlerer Phytatzufuhr.' },
  { k:'jod', name:'Jod', short:'Jod', unit:'µg', grp:'min', ref:{ m:150, w:150 }, ul:600,
    info:'Schilddrüse. Seefisch, Milchprodukte, Eier und mit Jodsalz hergestellte Lebensmittel. Wie viel Jodsalz in Fertigprodukten steckt, lässt sich nur schätzen.' },
  { k:'se',  name:'Selen', short:'Selen', unit:'µg', grp:'min', ref:{ m:70, w:60 }, ul:255, est:true,
    info:'Schutz vor oxidativem Stress, Schilddrüse. Fisch, Fleisch, Eier, Paranüsse (eine einzige deckt den Tagesbedarf).' },
  { k:'cu',  name:'Kupfer', short:'Kupfer', unit:'mg', grp:'min', ref:{ m:1.0, w:1.0 }, range:'1,0–1,5', ul:5, est:true,
    info:'Eisenstoffwechsel und Bindegewebe. Nüsse, Samen, Vollkorn, Hülsenfrüchte, Kakao.' },
  { k:'mn',  name:'Mangan', short:'Mangan', unit:'mg', grp:'min', ref:{ m:2.0, w:2.0 }, range:'2,0–5,0', est:true,
    info:'Knochen und Stoffwechsel. Vollkorn, Haferflocken, Nüsse, Hülsenfrüchte, Tee.' },
];
const FT_MICRO_IDX = {};
FT_MICRO_KEYS.forEach((k, i) => { FT_MICRO_IDX[k] = i; });
const FT_MICRO_DEF = {};
FT_MICRO_DEFS.forEach(d => { FT_MICRO_DEF[d.k] = d; });
const FT_MICRO_N = FT_MICRO_KEYS.length;
// Supplements in der Auswertung mitzählen? (Umschalter auf der Karte bzw. Detailseite)
let ftMicroInclSupp = true;
function ftMicroSuppToggleHTML(){
  if (typeof ftSupps === 'undefined' || !ftSupps.length) return '';
  return `<button class="ft-mic-supp-tg${ftMicroInclSupp ? ' on' : ''}" data-mic-supp-tg type="button">${ftMicroInclSupp ? 'mit' : 'ohne'} Supplements</button>`;
}
function ftWireMicroSuppToggle(rerender){
  document.querySelectorAll('[data-mic-supp-tg]').forEach(b => b.onclick = (ev) => {
    ev.stopPropagation(); ftMicroInclSupp = !ftMicroInclSupp; const y = window.scrollY; rerender(); window.scrollTo(0, y);
  });
}

/* ============ Einstellungen ============ */
let ftMicroSex = 'm';
// Eigene Ziele je Nährstoff (interne Einheit), ersetzen den DGE-Wert. Bei Natrium ist es die
// Obergrenze. { k: Zahl }
let ftMicroCustom = {};
let ftMicroSettingsLoaded = false;
async function ftMicroLoadSettings(){
  if (ftMicroSettingsLoaded) return;
  ftMicroSettingsLoaded = true;
  try { const s = await loadJSON('food:microSex', 'm'); if (s === 'w' || s === 'm') ftMicroSex = s; } catch(e){}
  try { const c = await loadJSON('food:microCustom', {}); if (c && typeof c === 'object') ftMicroCustom = c; } catch(e){}
}
function ftMicroSetCustom(k, val){
  if (val === null || !isFinite(val) || val <= 0) delete ftMicroCustom[k]; else ftMicroCustom[k] = val;
  ftSave('microCustom', ftMicroCustom);
}
function ftMicroHasCustom(){ return Object.keys(ftMicroCustom).length > 0; }
function ftMicroSetSex(sex){
  ftMicroSex = sex === 'w' ? 'w' : 'm';
  ftMicroCacheClear();
  ftSave('microSex', ftMicroSex);
}
function ftMicroDgeRef(def){ return def.ref[ftMicroSex] ?? def.ref.m; }
function ftMicroRef(def){ return def.kind !== 'limit' && ftMicroCustom[def.k] ? ftMicroCustom[def.k] : ftMicroDgeRef(def); }
function ftMicroMax(def){ return ftMicroCustom[def.k] && def.kind === 'limit' ? ftMicroCustom[def.k] : def.max; }

/* ============ Zahlen-Formatierung ============ */
function ftMicroFmt(v, unit){
  if (!isFinite(v)) v = 0;
  // mg-Werte ab 1000 als g, sonst mit sinnvoller Nachkommastelle
  if (unit === 'mg' && v >= 1000) return (Math.round(v / 10) / 100).toLocaleString('de-DE') + ' g';
  const a = Math.abs(v);
  const dec = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 1 : 2;
  return (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('de-DE') + ' ' + unit;
}

/* ============ Profile ============ */
// Open-Food-Facts-Nährstoffschlüssel (Werte dort immer in g pro 100 g) → interne Einheit
const FT_MICRO_OFF_KEYS = {
  a:['vitamin-a',1e6], d:['vitamin-d',1e6], e:['vitamin-e',1e3], k:['vitamin-k',1e6],
  b1:['vitamin-b1',1e3], b2:['vitamin-b2',1e3], b3:['vitamin-pp',1e3], b5:['pantothenic-acid',1e3],
  b6:['vitamin-b6',1e3], fol:['vitamin-b9',1e6], b12:['vitamin-b12',1e6], vc:['vitamin-c',1e3],
  ca:['calcium',1e3], mg:['magnesium',1e3], kal:['potassium',1e3], ph:['phosphorus',1e3],
  fe:['iron',1e3], zn:['zinc',1e3], jod:['iodine',1e6], se:['selenium',1e6], cu:['copper',1e3], mn:['manganese',1e3],
};
// Liest deklarierte Vitamine/Mineralstoffe aus einem Open-Food-Facts-Produkt (von
// ftNormalizeOFF() aufgerufen). Liefert null, wenn keine angegeben sind.
function ftMicroFromOFF(nutriments){
  const n = nutriments || {};
  const out = {};
  let any = false;
  Object.keys(FT_MICRO_OFF_KEYS).forEach(k => {
    const [key, mul] = FT_MICRO_OFF_KEYS[k];
    const v = n[key + '_100g'];
    if (v !== undefined && v !== null && v !== '' && isFinite(+v) && +v >= 0){
      out[k] = Math.round(+v * mul * 1000) / 1000; any = true;
    }
  });
  return any ? out : null;
}

const ftMicroEstimateCache = new Map(); // food.id -> { arr, viaId } | null
function ftMicroCacheClear(){ ftMicroEstimateCache.clear(); ftMicroDayCache.clear(); }

// Ordnet ein unbekanntes Produkt anhand seines Namens einem Grundlebensmittel zu. Jedes Wort
// zählt einzeln (Markennamen und Sortenbezeichnungen sollen nicht den ganzen Treffer
// verwerfen), dazu muss die Energiedichte grob passen — sonst lieber keine Schätzung als eine
// falsche.
function ftMicroEstimate(food){
  if (!food || !food.name) return null;
  if (ftMicroEstimateCache.has(food.id)) return ftMicroEstimateCache.get(food.id);
  const raw = food.name.replace(/\([^)]*\)/g, ' ');
  const tokens = ftNormalizeSearchText(raw).split(/\s+/).filter(t => t.length >= 3);
  let best = null, bestScore = 0;
  if (tokens.length){
    for (const b of BASE_FOODS){
      if (!FT_MICRO_BASE[b.id]) continue;
      let s = 0, hits = 0;
      for (const t of tokens){
        const sc = ftFoodMatchScore(b, t);
        if (sc > 0){ s += sc; hits++; }
      }
      if (!hits) continue;
      // Anteil der Grundlebensmittel-Wörter, die im Produktnamen vorkommen — "Skyr" soll bei
      // "Skyr Bourbon Vanille" klar vor "Skyr-Bowl (mit Beeren & Granola)" landen.
      const bWords = ftNormalizeSearchText(b.name.replace(/\([^)]*\)/g, ' ')).split(/\s+/).filter(w => w.length >= 3);
      const cover = bWords.length ? bWords.filter(w => tokens.some(t => t.includes(w) || w.includes(t))).length / bWords.length : 0;
      s = s * (0.5 + cover);
      if (food.kcal > 0 && b.kcal > 0){
        const r = food.kcal / b.kcal;
        if (r > 2.6 || r < 0.38) continue;
        s -= Math.abs(Math.log(r)) * 1.5;
      }
      if (s > bestScore){ bestScore = s; best = b; }
    }
  }
  const res = best && bestScore >= 2 ? { arr: FT_MICRO_BASE[best.id], viaId: best.id } : null;
  ftMicroEstimateCache.set(food.id, res);
  return res;
}

// Profil pro 100 g für eine Lebensmittel-ID. Rückgabe { arr, src } oder null.
// src: 'db' (Datenbank/recherchiert), 'label' (Herstellerangabe), 'est' (über Namen geschätzt)
function ftMicroProfile(foodId, nameFallback){
  if (!foodId) return null;
  const food = (typeof ftGetFoodById === 'function') ? ftGetFoodById(foodId) : null;
  let arr = FT_MICRO_PRODUCTS[foodId] || FT_MICRO_BASE[foodId] || null;
  let src = arr ? 'db' : null;
  if (!arr){
    const est = ftMicroEstimate(food || (nameFallback ? { id: foodId, name: nameFallback, kcal: 0 } : null));
    if (est){ arr = est.arr; src = 'est'; }
  }
  if (food && food.micro){
    const merged = arr ? arr.slice() : new Array(FT_MICRO_N).fill(0);
    Object.keys(food.micro).forEach(k => { if (FT_MICRO_IDX[k] !== undefined) merged[FT_MICRO_IDX[k]] = food.micro[k]; });
    return { arr: merged, src: 'label' };
  }
  return arr ? { arr, src } : null;
}

/* ============ Aggregation ============ */
// Bringt ein Eintrag alle Werte selbst mit? Fehlt einer, wäre seine Summe zu niedrig und sähe wie
// ein Mangel aus: Dann zählen die vorhandenen Werte, der Eintrag gilt aber nicht als erfasst.
function ftMicroEntryComplete(i){
  const known = v => v !== undefined && v !== null;
  return !!i.micro && FT_MICRO_KEYS.every(k => known(k === 'na' ? i.salt : i.micro[k]));
}
// Nährstoffe eines Postens für die gegessene Menge g: { arr, est, full } oder null.
function ftMicroItemValues(i, g, por){
  if (i.micro) return { arr: FT_MICRO_KEYS.map(k => (i.micro[k] || 0) * por), est: true, full: ftMicroEntryComplete(i) };
  const prof = ftMicroProfile(i.sourceFoodId, i.name);
  return prof && g ? { arr: prof.arr.map(v => v * g / 100), est: prof.src === 'est', full: true } : null;
}
// Ruft cb(item, gramm, faktor) für jeden "echten" Lebensmittel-Posten eines Tages auf —
// gruppierte Mahlzeiten werden in ihre Zutaten aufgelöst (× gewählte Portion).
function ftMicroForEachItem(day, cb){
  FT_MEAL_KEYS.forEach(k => (day[k] || []).forEach(e => {
    if (e.kind === 'mealGroup'){
      const por = e.portion ?? 1;
      (e.items || []).forEach(i => cb(i, (parseFloat(i.amountG) || 0) * por, por));
    } else cb(e, parseFloat(e.amountG) || 0, 1);
  }));
}

const ftMicroDayCache = new Map(); // iso -> { sig, res }
function ftMicroDaySig(day){
  let s = '';
  ftMicroForEachItem(day, (i, g) => { s += (i.sourceFoodId || i.name || '') + ':' + Math.round(g) + ':' + (i.kcal || 0) + ':' + (i.salt ?? '') + (i.micro ? ':' + JSON.stringify(i.micro) : '') + ';'; });
  return s;
}
// Tagessummen: vals[] in interner Einheit, kcal gesamt, kcal mit Nährstoffdaten.
function ftMicroDayTotals(iso){
  const day = ftDays[iso];
  if (!day) return null;
  const sig = ftMicroDaySig(day) + '|' + (typeof ftSuppSig === 'function' ? ftSuppSig(iso) : '');
  const c = ftMicroDayCache.get(iso);
  if (c && c.sig === sig) return c.res;
  const vals = new Array(FT_MICRO_N).fill(0);
  let kcal = 0, kcalCovered = 0;
  const iNa = FT_MICRO_IDX.na, iB3 = FT_MICRO_IDX.b3;
  ftMicroForEachItem(day, (i, g, por) => {
    const k = (i.kcal || 0) * por;
    kcal += k;
    vals[iB3] += (i.p || 0) * por / 6; // Tryptophan → Niacin-Äquivalente (1 % des Proteins / 60)
    const own = ftMicroItemValues(i, g, por);
    if (!own){
      if (i.salt !== undefined && i.salt !== null) vals[iNa] += i.salt * por * 393.4; // Salz ist auch ohne Profil bekannt
      return;
    }
    if (own.full) kcalCovered += k;
    for (let n = 0; n < FT_MICRO_N; n++) vals[n] += own.arr[n];
    if (i.salt !== undefined && i.salt !== null) vals[iNa] += i.salt * por * 393.4 - own.arr[iNa];
  });
  // Supplements getrennt sammeln — die Auswertung kann sie ein- oder ausblenden
  const supp = new Array(FT_MICRO_N).fill(0);
  if (typeof ftSuppDayIntake === 'function') ftSuppDayIntake(iso).forEach(({ s, count }) => {
    Object.keys(s.nut || {}).forEach(k => { if (FT_MICRO_IDX[k] !== undefined) supp[FT_MICRO_IDX[k]] += s.nut[k] * count; });
  });
  const res = { food: vals, supp, vals: vals.map((v, i) => v + supp[i]), kcal, kcalCovered };
  ftMicroDayCache.set(iso, { sig, res });
  return res;
}

// Ab diesem Kalorienanteil mit Nährstoffdaten gilt ein Tag als erfasst. Darunter sind die Summen
// nur Mindestwerte und erlauben keine Aussage über einen Mangel.
const FT_MICRO_KNOWN_SHARE = 0.8;
function ftMicroDayKnown(t){ return !t.kcal || t.kcalCovered / t.kcal >= FT_MICRO_KNOWN_SHARE; }
// Welche Tage in den Schnitt eingehen: nur die erfassten. Gibt es keinen einzigen, zählen alle,
// und known: false kennzeichnet das Ergebnis als Mindestwert.
function ftMicroCountedDays(days){
  const all = days.filter(d => ftMicroDayTotals(d.date));
  const ok = all.filter(d => ftMicroDayKnown(ftMicroDayTotals(d.date)));
  return ok.length ? { days: ok, known: true, skipped: all.length - ok.length } : { days: all, known: !all.length, skipped: 0 };
}

// Ø pro protokolliertem Tag im Zeitraum (gleiche Tagesauswahl wie die übrige Statistik)
function ftMicroPeriod(periodDays, offsetDays){
  const today = ftTodayISO();
  const to = ftAddDays(today, -(offsetDays || 0));
  const from = ftAddDays(to, -(periodDays - 1));
  // "Tag" (ohne Versatz) zeigt heute auch unter 1000 kcal, siehe ftDayTotalsInPeriod()
  const { days, known, skipped } = ftMicroCountedDays(!offsetDays ? ftDayTotalsInPeriod(periodDays) : ftAllDayTotals().filter(d => d.date >= from && d.date <= to));
  const sum = new Array(FT_MICRO_N).fill(0), suppSum = new Array(FT_MICRO_N).fill(0);
  let kcal = 0, kcalCovered = 0;
  const perDay = [];
  days.forEach(d => {
    const t = ftMicroDayTotals(d.date);
    const v = ftMicroInclSupp ? t.vals : t.food;
    for (let n = 0; n < FT_MICRO_N; n++){ sum[n] += v[n]; suppSum[n] += t.supp[n]; }
    kcal += t.kcal; kcalCovered += t.kcalCovered;
    perDay.push({ date: d.date, vals: v });
  });
  const cnt = perDay.length;
  return {
    count: cnt,
    avg: sum.map(v => cnt ? v / cnt : 0),
    suppAvg: suppSum.map(v => cnt ? v / cnt : 0),
    perDay,
    coverage: kcal ? kcalCovered / kcal : 1,
    known, skipped,
  };
}

// Status eines Ø-Werts: { pct, level: 'low'|'mid'|'ok'|'high'|'part' , color }
// known === false: val ist nur ein Mindestwert. Erreicht oder überschritten gilt dann trotzdem,
// ein Mangel lässt sich aber nicht behaupten ('part').
function ftMicroStatus(def, val, known){
  const ref = ftMicroRef(def);
  const pct = ref ? val / ref * 100 : 0;
  if (def.kind === 'limit'){
    const max = ftMicroMax(def), over = val > max;
    if (known === false && !over) return { pct, barPct: Math.min(100, val / max * 100), level: 'part', color: 'var(--muted)' };
    return { pct, barPct: Math.min(100, val / max * 100), level: over ? 'high' : 'ok', color: over ? 'var(--danger)' : 'var(--improve)' };
  }
  if (def.ul && val > def.ul) return { pct, barPct: 100, level: 'high', color: 'var(--danger)' };
  if (known === false && pct < 80) return { pct, barPct: pct, level: 'part', color: 'var(--muted)' };
  if (pct < 50) return { pct, barPct: pct, level: 'low', color: 'var(--danger)' };
  if (pct < 80) return { pct, barPct: pct, level: 'mid', color: 'var(--carbs)' };
  return { pct, barPct: Math.min(100, pct), level: 'ok', color: 'var(--improve)' };
}

// Anzeige eines Werts, der bei unvollständigen Daten nur ein Mindestwert ist
function ftMicroValText(st, txt, val){ return st.level !== 'part' ? txt : val > 0 ? `mind. ${txt}` : '–'; }

/* ============ Quellen & Vorschläge ============ */
// Welche Lebensmittel im Zeitraum wie viel beigetragen haben (Ø pro protokolliertem Tag),
// ähnliche Produkte zusammengefasst (gleiche Logik wie bei der Makro-Aufschlüsselung).
function ftMicroSources(key, periodDays){
  const idx = FT_MICRO_IDX[key];
  const { days } = ftMicroCountedDays(ftDayTotalsInPeriod(periodDays)); // dieselben Tage wie in ftMicroPeriod()
  const n = days.length;
  const map = {};
  days.forEach(d => {
    ftMicroForEachItem(ftDays[d.date], (i, g, por) => {
      let v;
      if (key === 'b3') v = (i.p || 0) * por / 6; else v = 0;
      const own = ftMicroItemValues(i, g, por);
      if (key === 'na' && i.salt !== undefined && i.salt !== null) v = i.salt * por * 393.4;
      else if (own) v += own.arr[idx];
      if (v > 0){
        const nm = i.name || '?';
        if (!map[nm]) map[nm] = { val: 0, g: 0, id: i.sourceFoodId, est: !!own && own.est };
        map[nm].val += v; map[nm].g += g;
      }
    });
  });
  if (!n) return [];
  const suppRows = [];
  if (ftMicroInclSupp && typeof ftSuppDayIntake === 'function'){
    const sm = {};
    days.forEach(d => {
      ftSuppDayIntake(d.date).forEach(({ s, count }) => {
        const v = (s.nut && s.nut[key] || 0) * count;
        if (v > 0){ sm[s.id] = sm[s.id] || { name: s.name + (s.dose ? ` (${s.dose})` : ''), val: 0 }; sm[s.id].val += v; }
      });
    });
    Object.values(sm).forEach(x => suppRows.push({ name: x.name, members: [x.name], val: x.val / n, g: 0, est: false, supp: true }));
  }
  const names = Object.keys(map).sort((a, b) => map[b].val - map[a].val);
  const { keyByName, tokensByName } = ftGroupNamesByKey(names);
  const groups = {};
  names.forEach(nm => {
    const k = keyByName[nm];
    if (!groups[k]) groups[k] = { key: k, members: [], val: 0, g: 0, est: false };
    groups[k].members.push(nm); groups[k].val += map[nm].val; groups[k].g += map[nm].g;
    groups[k].est = groups[k].est || map[nm].est;
  });
  return Object.values(groups).map(gr => {
    let name = ftGroupLabel(gr.members, tokensByName, gr.key);
    // Fällt die Gruppenbezeichnung auf den klein geschriebenen Schlüssel zurück, lieber den
    // Namen des größten Mitglieds (ohne Marke) zeigen
    if (name === gr.key || name.toLowerCase() === gr.key) name = gr.members[0].replace(/\s*\([^)]*\)\s*$/, '');
    return { name, members: gr.members,
    val: gr.val / n, g: gr.g / n, est: gr.est };
  }).concat(suppRows).sort((a, b) => b.val - a.val);
}

// Übliche Portion für Vorschläge (g) — Stückangabe, falls vorhanden, sonst nach Kategorie.
const FT_MICRO_PORTION = { obst:150, gemuese:150, huelsen:150, getreide:200, brot:60, cerealien:50, milch:200,
  ei:60, veggie:150, fleisch:150, fisch:150, nuesse:30, fett:10 };
function ftMicroPortionFor(food){
  // Kleines Gemüse (1 Karotte = 70 g) als übliche Gemüseportion rechnen, sonst fällt es
  // beim Vergleich hinter Salat & Co. zurück, obwohl es pro 100 g mehr enthält.
  if (food.piece && food.piece.g && food.piece.g <= 400 && !(food.cat === 'gemuese' && food.piece.g < 100 && !/getrocknet/i.test(food.name))) return { g: food.piece.g, label: food.piece.label };
  let g = FT_MICRO_PORTION[food.cat] || 100;
  if (food.cat === 'getreide' && !/gekocht/i.test(food.name)) g = 50;
  if (/\(roh\)|\(trocken\)|getrocknet/i.test(food.name) && (food.cat === 'getreide' || food.cat === 'huelsen' || food.cat === 'veggie')) g = /\(trocken\)/i.test(food.name) ? 50 : 70;
  if (/kaviar/i.test(food.name)) g = 20;
  if (/jerky|salami|wurst|aufschnitt|schinken|speck/i.test(food.name)) g = 40;
  if (/getrocknet|rosinen|sultaninen/i.test(food.name) && food.cat === 'obst') g = 40;
  if (/getrocknet/i.test(food.name) && food.cat === 'gemuese') g = 15;
  return { g, label: `${g} g` };
}
const FT_MICRO_SUGGEST_CATS = new Set(Object.keys(FT_MICRO_PORTION));
// Lebensmittel, mit denen sich eine Lücke gut schließen lässt.
// own: aus den eigenen Lebensmitteln der letzten 90 Tage (übliche eigene Menge)
// more: weitere gute Quellen aus der Grundliste, die bisher nicht gegessen wurden
function ftMicroSuggestions(key){
  const idx = FT_MICRO_IDX[key];
  const def = FT_MICRO_DEF[key];
  const ref = ftMicroRef(def);
  const today = ftTodayISO(), from = ftAddDays(today, -89);
  const seen = new Map(); // id -> { name, gSum, count }
  Object.keys(ftDays).forEach(iso => {
    if (iso < from || iso > today) return;
    ftMicroForEachItem(ftDays[iso], (i, g) => {
      if (!i.sourceFoodId || !g) return;
      const s = seen.get(i.sourceFoodId) || { name: i.name, gSum: 0, count: 0 };
      s.gSum += g; s.count++;
      seen.set(i.sourceFoodId, s);
    });
  });
  const own = [];
  seen.forEach((s, id) => {
    const prof = ftMicroProfile(id, s.name);
    if (!prof || prof.src === 'est') return;
    const g = Math.round(s.gSum / s.count);
    const v = prof.arr[idx] * g / 100;
    if (v / ref >= 0.06) own.push({ id, name: s.name, g, label: `${g} g`, v, pct: v / ref * 100, count: s.count });
  });
  own.sort((a, b) => b.v - a.v);
  return { own: own.slice(0, 6) };
}

// Möglichst unverarbeitete Lebensmittel aus der Grundliste, nach Gruppen — bewusst ohne
// Fertigprodukte, Wurst, Süßes, Säfte o. Ä., damit die Vorschläge zu echten Grundzutaten führen.
const FT_MICRO_WHOLE_GROUPS = [
  { key:'gemuese', label:'Gemüse', test: f => (f.cat === 'gemuese' && !/chips|dose|glas|fertig|paniert|frittiert|tempura|würfel|püree|ganoush|ratatouille|ajvar|tomatenmark|passiert|ringe|in öl|gebraten|gegrillt|gedünstet|nudeln|tk|zubereitet|iglo|kühne|leibniz|reis|trüffel|wasabi|meerrettich|knoblauch|ingwer|chili|kräuter/i.test(f.name)) || /^(Kartoffel|Süßkartoffel)$/.test(f.name) },
  { key:'obst', label:'Obst', test: f => f.cat === 'obst' && !/chips|fruchtsalat|melonenmischung|fruchtleder|fruchtmark|cranberries|dörrobst/i.test(f.name) },
  { key:'huelsen', label:'Hülsenfrüchte & Tofu', test: f => (f.cat === 'huelsen' && /linsen|kichererbsen|bohnen|erbsen|soja|edamame/i.test(f.name) && !/baked/i.test(f.name)) || /^(Tofu \(natur\)|Tempeh|Seidentofu)$/.test(f.name) },
  { key:'nuesse', label:'Nüsse & Samen', test: f => f.cat === 'nuesse' && !/mus|butter|tahin|flocken|chips|mix|flohsamen/i.test(f.name) },
  { key:'getreide', label:'Vollkorn', test: f => ['getreide','cerealien'].includes(f.cat) && /vollkorn|haferflocken|haferkleie|weizenkleie|weizenkeime|buchweizen|hirse|quinoa|amarant|perlgraupen|grünkern|teff|sorghum|kamut|emmer|einkorn|wildreis|dinkelflocken|bulgur/i.test(f.name) && !/porridge|overnight|proteinreich|nudeln|penne|couscous|toast/i.test(f.name) },
  { key:'tierisch', label:'Tierisch', test: f => (f.cat === 'ei' && /^Ei \(Huhn/.test(f.name)) || (['fisch','fleisch'].includes(f.cat) && /\(roh\)/.test(f.name) && !/hack|aufschnitt|dose|geräuchert|paniert/i.test(f.name)) || /^(Milch 1,5%|Milch 3,5%|Magermilch|Buttermilch|Kefir|Naturjoghurt 1,5%|Naturjoghurt 3,5%|Magerquark|Skyr|Hüttenkäse)$/.test(f.name) },
];
function ftMicroWholeFoodSources(key){
  const idx = FT_MICRO_IDX[key];
  const ref = ftMicroRef(FT_MICRO_DEF[key]);
  return FT_MICRO_WHOLE_GROUPS.map(g => {
    const used = new Set();
    const items = BASE_FOODS.filter(f => FT_MICRO_BASE[f.id] && g.test(f))
      .map(f => {
        const por = ftMicroPortionFor(f);
        const v = FT_MICRO_BASE[f.id][idx] * por.g / 100;
        return { id: f.id, name: f.name, g: por.g, label: por.label, v, pct: v / ref * 100 };
      })
      .filter(x => x.pct >= 4)
      .sort((a, b) => b.v - a.v)
      .filter(x => {
        // Varianten derselben Sache nur einmal ("Linsen (roh)"/"Rote Linsen (roh)", "Lachs (roh)"/"Wildlachs (roh)")
        const stem = (ftNormalizeSearchText(x.name.replace(/\([^)]*\)/g, '')).split(/\s+/).filter(Boolean).pop() || x.name).slice(0, 5) + (/getrocknet/i.test(x.name) ? '~tr' : ''); // frisch und getrocknet getrennt
        const vk = 'v' + x.v.toPrecision(2);
        if (used.has(stem) || used.has(vk)) return false;
        used.add(stem); used.add(vk); return true;
      })
      .slice(0, 5);
    return { key: g.key, label: g.label, items, best: items.length ? items[0].pct : 0 };
  }).filter(g => g.items.length);
}


/* ============ Darstellung: Karte auf der Statistikseite ============ */
function ftMicroTileHTML(def, val, known){
  const st = ftMicroStatus(def, val, known);
  const txt = ftMicroValText(st, `${Math.round(st.pct)} %`, Math.round(st.pct));
  return `<button class="ft-mic-tile" data-micro="${def.k}" type="button">
    <span class="ft-mic-tile-top"><span class="ft-mic-name">${def.short}</span><b class="ft-mic-pct ft-mic-${st.level}">${txt}</b></span>
    <span class="ft-mic-track"><i style="width:${(st.level === 'part' && !Math.round(st.pct) ? 0 : Math.max(2, st.barPct)).toFixed(1)}%;background:${st.color}"></i></span>
  </button>`;
}

// Hinweis, wenn Essen ohne Nährstoffdaten dabei ist. coverage/known/skipped wie in ftMicroPeriod().
function ftMicroNoteText({ coverage, known, skipped }){
  const cov = Math.round(coverage * 100);
  if (!known) return cov
    ? `Nur ${cov} % der Kalorien haben Nährstoffdaten. Die Werte sind deshalb Mindestwerte.`
    : 'Nicht erfasst. Für dieses Essen sind keine Vitamine und Mineralstoffe bekannt.';
  if (skipped) return `${skipped === 1 ? '1 Tag zählt' : `${skipped} Tage zählen`} nicht mit, weil Nährstoffdaten fehlen.`;
  return '';
}

function ftMicroSectionHTML(periodDays){
  const per = ftMicroPeriod(periodDays);
  if (!per.count) return '';
  const vals = {};
  FT_MICRO_KEYS.forEach((k, i) => { vals[k] = per.avg[i]; });
  // Fokus: die drei größten Lücken (< 80 %) plus Überschreitungen
  const lows = FT_MICRO_DEFS.filter(d => d.kind !== 'limit')
    .map(d => ({ d, st: ftMicroStatus(d, vals[d.k], per.known) }))
    .filter(x => x.st.level === 'low' || x.st.level === 'mid')
    .sort((a, b) => a.st.pct - b.st.pct).slice(0, 3);
  const highs = FT_MICRO_DEFS.map(d => ({ d, st: ftMicroStatus(d, vals[d.k], per.known) })).filter(x => x.st.level === 'high');
  const chip = (x, kind) => `<button class="ft-mic-chip" data-micro="${x.d.k}" type="button"><span class="dash-dot" style="background:${x.st.color}"></span>${x.d.name}<em>${kind === 'high' && x.d.kind === 'limit' ? ftMicroFmt(vals[x.d.k], x.d.unit) : Math.round(x.st.pct) + ' %'}</em></button>`;
  const focusHTML = (lows.length || highs.length) ? `<div class="ft-mic-focus">
      ${lows.length ? `<div class="ft-mic-focus-row"><span class="ft-mic-focus-l">Zu wenig</span><div class="ft-mic-chips">${lows.map(x => chip(x, 'low')).join('')}</div></div>` : ''}
      ${highs.length ? `<div class="ft-mic-focus-row"><span class="ft-mic-focus-l">Zu viel</span><div class="ft-mic-chips">${highs.map(x => chip(x, 'high')).join('')}</div></div>` : ''}
    </div>` : '';
  // Natrium ist kein "möglichst erreichen"-Wert, sondern eine Obergrenze — eigene, breite
  // Zeile unter den Mineralstoffen statt Kachel mit Prozentangabe.
  const grid = grp => `<div class="ft-mic-grid ft-mic-grid-${grp}">${FT_MICRO_DEFS.filter(d => d.grp === grp && d.kind !== 'limit').map(d => ftMicroTileHTML(d, vals[d.k], per.known)).join('')}</div>`;
  const na = FT_MICRO_DEF.na, naSt = ftMicroStatus(na, vals.na, per.known);
  const saltG = Math.round(vals.na / 393.4 * 10) / 10;
  const naHTML = `<button class="ft-mic-tile ft-mic-salt" data-micro="na" type="button">
    <span class="ft-mic-tile-top"><span class="ft-mic-name">Natrium <small>≈ ${saltG.toLocaleString('de-DE')} g Salz · max. ${(Math.round(ftMicroMax(na) / 393.4 * 10) / 10).toLocaleString('de-DE')} g</small></span><b class="ft-mic-pct ft-mic-${naSt.level}">${ftMicroValText(naSt, ftMicroFmt(vals.na, 'mg'), vals.na)}</b></span>
    <span class="ft-mic-track"><i style="width:${Math.max(2, naSt.barPct).toFixed(1)}%;background:${naSt.color}"></i></span>
  </button>`;
  const cov = Math.round(per.coverage * 100);
  // Gar keine Daten (und keine Supplements): Kacheln voller Striche weglassen
  const empty = !per.known && !cov && !(ftMicroInclSupp && per.suppAvg.some(v => v > 0));
  const note = ftMicroNoteText(per);
  return `<div class="sd-card ft-mic-card">
    <div class="sd-card-head"><div class="dash-title">Vitamine & Mineralstoffe<span class="dash-sub">${periodDays <= 1 ? 'heute' : 'Ø pro Tag'} · % ${ftMicroHasCustom() ? 'deiner Ziele' : 'der DGE-Referenz'}</span></div><span class="ft-mic-head-r">${ftMicroSuppToggleHTML()}${cov < 100 && !note ? `<span class="ft-mic-cov" title="Anteil der Kalorien mit Nährstoffdaten">${cov} % erfasst</span>` : ''}</span></div>
    ${note ? `<div class="ft-mic-note">${note}</div>` : ''}
    ${focusHTML}
    ${empty ? '' : `<div class="ft-mic-grp">Vitamine</div>
    ${grid('vit')}
    <div class="ft-mic-grp">Mineralstoffe</div>
    ${grid('min')}`}
    ${empty && !vals.na ? '' : naHTML}
  </div>`;
}
function ftWireMicroSection(root){
  ftWireMicroSuppToggle(() => renderFoodStats());
  (root || document).querySelectorAll('.ft-mic-card [data-micro]').forEach(b => {
    b.onclick = () => goFoodMicro(b.dataset.micro);
  });
}

/* ============ Detailseite je Nährstoff ============ */
function goFoodMicro(key, push){
  if (push !== false) pushView('foodMicro', { key });
  ftEnsureLoaded().then(() => renderFoodMicro(key));
}

// Säulen mit gestrichelter Referenzlinie (Tageswerte bzw. Wochen-/Monats-Ø)
function ftMicroBarsHTML(points, def){
  const ref = def.kind === 'limit' ? ftMicroMax(def) : ftMicroRef(def);
  const vals = points.map(p => p.value);
  const max = Math.max(...vals, ref * 1.15, 0.0001);
  const thin = points.length > 8;
  // .sd-bar-area ist 96 px hoch, darunter 16 px Beschriftung (siehe styles.css)
  const refPos = (16 + ref / max * 96).toFixed(1);
  return `<div class="ft-mic-bars-wrap">
    <div class="ft-mic-ref" style="bottom:${refPos}px"><span>${def.kind === 'limit' ? 'max.' : ftMicroCustom[def.k] ? 'Ziel' : 'Ref.'} ${ftMicroFmt(ref, def.unit)}</span></div>
    <div class="sd-bars ft-mic-bars">${points.map((p, i) => {
      const st = ftMicroStatus(def, p.value, p.known);
      const h = p.value > 0 ? Math.max(2, p.value / max * 100) : 0;
      const showLbl = !thin || i % 2 === (points.length - 1) % 2;
      return `<div class="sd-bar-col">
        <div class="sd-bar-area"><div class="sd-bar" style="height:${h.toFixed(1)}%;background:${p.value > 0 ? st.color : 'transparent'};opacity:${i === points.length - 1 ? 1 : .55}"></div></div>
        <span class="sd-bar-lbl">${showLbl ? (p.label || '') : ''}</span>
      </div>`;
    }).join('')}</div>
  </div>`;
}
function ftMicroChartPoints(key, period){
  const idx = FT_MICRO_IDX[key];
  if (period === 'week' || period === 'month'){
    const n = ftPeriodToDays(period), today = ftTodayISO();
    const tracked = new Set(ftAllDayTotals().map(d => d.date));
    const pts = [];
    for (let i = n - 1; i >= 0; i--){
      const iso = ftAddDays(today, -i);
      const t = tracked.has(iso) ? ftMicroDayTotals(iso) : null;
      pts.push({ label: period === 'week' ? ftParseISO(iso).toLocaleDateString('de-DE', { weekday: 'short' }) : shortDate(iso), value: t ? (ftMicroInclSupp ? t.vals : t.food)[idx] : 0, known: !t || ftMicroDayKnown(t) });
    }
    return period === 'month' ? pts.slice(-14) : pts;
  }
  const per = ftMicroPeriod(ftPeriodToDays(period));
  const buckets = new Map();
  per.perDay.forEach(d => {
    const dt = ftParseISO(d.date);
    let key2, label, sort;
    if (period === 'quarter'){ const wb = weekBucket(dt); key2 = wb.key; label = wb.label; sort = wb.sortKey; }
    else { key2 = dt.getFullYear() + '-' + dt.getMonth(); label = monthShortLabel(dt); sort = dt.getFullYear() * 100 + dt.getMonth(); }
    if (!buckets.has(key2)) buckets.set(key2, { label, sort, sum: 0, cnt: 0 });
    const b = buckets.get(key2); b.sum += d.vals[idx]; b.cnt++;
  });
  return [...buckets.values()].sort((a, b) => a.sort - b.sort).map(b => ({ label: b.label, value: b.sum / b.cnt, known: per.known }));
}

let ftMicroSourcesExpanded = false;
let ftMicroWholeGroup = null;
let ftMicroCurrentKey = null;
function renderFoodMicro(key){
  ftApplyTheme();
  const def = FT_MICRO_DEF[key];
  if (!def){ history.back(); return; }
  if (ftMicroCurrentKey !== key){ ftMicroSourcesExpanded = false; ftMicroWholeGroup = null; ftMicroCurrentKey = key; }
  const periodDays = ftPeriodToDays(ftStatsPeriod);
  const isDay = ftStatsPeriod === 'day';
  const idx = FT_MICRO_IDX[key];
  const per = ftMicroPeriod(periodDays);
  const val = per.avg[idx];
  const ref = ftMicroRef(def);
  const st = ftMicroStatus(def, val, per.known);
  const prev = isDay ? null : ftMicroPeriod(periodDays, periodDays);
  const kd = prev && prev.count && per.known && prev.known ? dashPctDelta(val || null, prev.avg[idx] || null) : { diff: null };
  const prevLbl = { week: 'zur Vorwoche', month: 'zum Vormonat', quarter: 'zum Vorquartal', year: 'zum Vorjahr' }[ftStatsPeriod] || '';

  const custom = !!ftMicroCustom[key];
  const note = ftMicroNoteText(per);
  let headline, sub;
  if (st.level === 'part'){
    headline = val > 0 || per.coverage > 0 ? 'Nur teilweise erfasst' : 'Nicht erfasst';
    sub = Math.round(per.coverage * 100) ? note : 'Für dieses Essen fehlen Nährstoffdaten.';
  } else if (def.kind === 'limit'){
    const salt = val / 393.4;
    headline = val > ftMicroMax(def) ? 'Mehr als empfohlen' : 'Im Rahmen';
    sub = `≈ ${(Math.round(salt * 10) / 10).toLocaleString('de-DE')} g Salz · max. ${(Math.round(ftMicroMax(def) / 393.4 * 10) / 10).toLocaleString('de-DE')} g`;
  } else if (st.level === 'high'){
    headline = 'Über der Höchstmenge';
    sub = `EFSA-Höchstmenge ${ftMicroFmt(def.ul, def.unit)} pro Tag`;
  } else {
    headline = st.pct >= 100 ? 'Gut versorgt' : st.pct >= 80 ? 'Fast erreicht' : st.pct >= 50 ? 'Etwas zu wenig' : 'Deutlich zu wenig';
    sub = st.pct >= 100 ? (st.pct < 101 ? 'Referenz genau erreicht' : `${Math.round(st.pct - 100)} % über ${custom ? 'deinem Ziel' : 'der Referenz'}`) : `Es fehlen ≈ ${ftMicroFmt(ref - val, def.unit)} pro Tag`;
  }
  const ringR = 50.5, ringC = 2 * Math.PI * ringR;
  const ringFrac = Math.min(1, (def.kind === 'limit' ? val / ftMicroMax(def) : st.pct / 100)) || 0;
  const heroHTML = per.count ? `<div class="dash-hero ft-hero">
    <div class="dash-hero-top"><span class="dash-title">${isDay ? 'Heute' : `Ø pro Tag · ${FT_PERIOD_LABELS[ftStatsPeriod]}`}</span>${kd.label ? dashDeltaHTML(kd.diff, `${kd.label} ${prevLbl}`) : ''}</div>
    <div class="ft-hero-body">
      <div class="ft-ring"><svg width="112" height="112" viewBox="0 0 112 112"><circle cx="56" cy="56" r="${ringR}" fill="none" stroke="var(--surface-2)" stroke-width="11"/><circle cx="56" cy="56" r="${ringR}" fill="none" stroke="${st.level === 'part' && !ringFrac ? 'none' : st.color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(ringC * ringFrac).toFixed(1)} ${ringC.toFixed(1)}" transform="rotate(-90 56 56)"/></svg>
        <div class="ft-ring-c"><b>${st.level === 'part' && !(val > 0) ? '–' : def.kind === 'limit' ? ftMicroFmt(val, def.unit).replace(' ', '&nbsp;') : Math.round(st.pct) + ' %'}</b><span>${def.kind === 'limit' ? 'Natrium' : custom ? 'deines Ziels' : 'der Referenz'}</span></div></div>
      <div class="ft-mic-hero-txt">
        <div class="ft-mic-headline" style="color:${st.color}">${headline}</div>
        <div class="ft-mic-sub">${sub}</div>
        <div class="ft-mic-kv"><span>Ø ${isDay ? 'heute' : 'pro Tag'}</span><b>${ftMicroValText(st, ftMicroFmt(val, def.unit), val)}</b></div>
        ${ftMicroInclSupp && per.suppAvg[idx] > 0 ? `<div class="ft-mic-kv"><span>davon Supplements</span><b>${ftMicroFmt(per.suppAvg[idx], def.unit)}</b></div>` : ''}
        <button class="ft-mic-kv ft-mic-goal" id="ftMicGoalBtn" type="button"><span>${custom ? 'Dein Ziel' : def.kind === 'limit' ? 'Obergrenze' : 'Referenz'}<i class="ft-mic-pen">${ftIconPencil()}</i></span><b>${def.kind === 'limit' ? ftMicroFmt(ftMicroMax(def), def.unit) : (def.range && !custom) ? def.range + ' ' + def.unit : ftMicroFmt(ref, def.unit)}</b></button>
      </div>
    </div>
    ${per.known && note ? `<div class="ft-mic-note">${note}</div>` : ''}
  </div>` : '<div class="history-empty">Noch keine Einträge in diesem Zeitraum.</div>';

  // Verlauf
  const chartHTML = (!isDay && per.count) ? sdCardHTML('Verlauf', ftStatsPeriod === 'quarter' ? 'Ø je Woche' : ftStatsPeriod === 'year' ? 'Ø je Monat' : 'je Tag', ftMicroBarsHTML(ftMicroChartPoints(key, ftStatsPeriod), def)) : '';

  // Quellen
  const sources = per.count ? ftMicroSources(key, periodDays) : [];
  const total = sources.reduce((a, s) => a + s.val, 0);
  const significant = sources.filter(s => total && s.val / total >= 0.005);
  const shown = ftMicroSourcesExpanded ? significant : significant.slice(0, 7);
  const restCount = significant.length - shown.length;
  const accent = def.kind === 'limit' ? cssVar('--danger') : cssVar('--accent');
  const srcRows = shown.map((s, i) => {
    const pct = total ? Math.round(s.val / total * 100) : 0;
    const bm = String(s.name).match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const nm = bm ? bm[1] : s.name, brand = bm ? bm[2] : '';
    const members = s.members.length > 1 ? s.members : null;
    const barW = shown.length ? Math.max(3, s.val / shown[0].val * 100) : 0;
    return `<div class="ft-bd-row${members ? ' ft-breakdown-row-grouped' : ''}">
      <span class="ft-bd-name">${ftEscapeHTML(nm)}${brand ? `<small> · ${ftEscapeHTML(brand)}</small>` : ''}${s.est ? '<small class="ft-mic-est" title="geschätzt"> ≈</small>' : ''}${s.supp ? '<span class="ft-mic-supp-tag">Supplement</span>' : ''}</span>
      <span class="ft-bd-val">${ftMicroFmt(s.val, def.unit)}<small>${pct} %</small></span>
      <div class="ft-bd-bar"><i style="width:${barW.toFixed(1)}%;background:${shadeMuscleColor(accent, i)}"></i></div>
      ${members ? `<span class="ft-breakdown-members">${ftEscapeHTML(members.join(' · '))}</span>` : ''}
    </div>`;
  }).join('');
  const moreBtn = restCount > 0 ? `<button class="ft-bd-more" id="ftMicSrcMore" type="button">+ ${restCount} weitere</button>` : (ftMicroSourcesExpanded && significant.length > 7 ? `<button class="ft-bd-more" id="ftMicSrcLess" type="button">Weniger anzeigen</button>` : '');
  const sourcesHTML = significant.length ? sdCardHTML(def.kind === 'limit' ? 'Größte Quellen' : 'Woher es kommt', isDay ? 'heute' : 'Ø pro Tag', `<div class="ft-mic-src">${srcRows}${moreBtn}</div>`) : '';

  // Vorschläge
  let suggestHTML = '';
  if (def.kind !== 'limit' && st.level !== 'high'){
    const sug = ftMicroSuggestions(key);
    const gap = Math.max(0, ref - val);
    const row = x => {
      const closes = gap > 0 && st.level !== 'part' ? Math.min(100, Math.round(x.v / gap * 100)) : null;
      return `<div class="ft-mic-sug-row">
        <span class="ft-mic-sug-name">${ftEscapeHTML(x.name)}<small>${ftEscapeHTML(x.label)}</small></span>
        <span class="ft-mic-sug-val">+${ftMicroFmt(x.v, def.unit)}<small>${closes !== null && st.pct < 100 ? (closes >= 100 ? 'deckt die Lücke' : `${closes} % der Lücke`) : `${Math.round(x.pct)} % Ref.`}</small></span>
      </div>`;
    };
    const ownHTML = sug.own.length ? sdCardHTML(st.pct >= 100 ? 'Deine besten Quellen' : 'Aus deinen Lebensmitteln', 'übliche Menge', sug.own.map(row).join('')) : '';
    const groups = ftMicroWholeFoodSources(key);
    let wholeHTML = '';
    if (groups.length){
      if (!groups.some(g => g.key === ftMicroWholeGroup)) ftMicroWholeGroup = groups.slice().sort((a, b) => b.best - a.best)[0].key;
      const g = groups.find(x => x.key === ftMicroWholeGroup);
      wholeHTML = sdCardHTML('Unverarbeitet', 'pro Portion', `<div class="ft-mic-chips ft-mic-wg">${groups.map(x =>
        `<button class="ft-mic-chip${x.key === ftMicroWholeGroup ? ' on' : ''}" data-mic-wg="${x.key}" type="button">${x.label}</button>`).join('')}</div>${g.items.map(row).join('')}`);
    }
    suggestHTML = ownHTML + wholeHTML;
  }

  const infoHTML = `<div class="ft-mic-info">${def.info}<span class="ft-mic-ref-src">${custom ? `Dein Ziel · DGE/ÖGE 2025: ${def.kind === 'limit' ? ftMicroFmt(def.max, def.unit) : ftMicroFmt(ftMicroDgeRef(def), def.unit)}` : `Referenz: DGE/ÖGE 2025, ${ftMicroSex === 'w' ? 'Frauen' : 'Männer'} 25–50 J.`}${def.ul ? ` · Höchstmenge (EFSA): ${ftMicroFmt(def.ul, def.unit)}` : ''}${def.k === 'a' ? ' (gilt nur für Retinol)' : ''}</span></div>`;

  // Nachbar-Nährstoffe zum schnellen Durchblättern
  const order = FT_MICRO_DEFS.map(d => d.k);
  const pos = order.indexOf(key);
  const prevK = order[(pos - 1 + order.length) % order.length], nextK = order[(pos + 1) % order.length];

  app.innerHTML = `
    <div class="sd-head">
      <button class="back-btn-icon" id="ftMicBack" aria-label="Zurück"><img src="${ICON_BACK_ARROW}" alt=""></button>
      <h2 class="sd-title">${def.name}</h2>
      <span class="ft-mic-nav">
        <button class="ft-mic-nav-btn" data-mic-go="${prevK}" type="button" aria-label="${FT_MICRO_DEF[prevK].name}">‹</button>
        <button class="ft-mic-nav-btn" data-mic-go="${nextK}" type="button" aria-label="${FT_MICRO_DEF[nextK].name}">›</button>
      </span>
    </div>
    <div class="sd-seg">${Object.keys(FT_PERIOD_LABELS).map(p =>
      `<button class="period-btn sd-seg-btn ${ftStatsPeriod === p ? 'active' : ''}" data-ft-period="${p}" type="button">${FT_PERIOD_LABELS[p]}</button>`).join('')}</div>
    ${ftMicroSuppToggleHTML() ? `<div class="ft-mic-supp-row">${ftMicroSuppToggleHTML()}</div>` : ''}
    ${heroHTML}
    ${chartHTML}
    ${sourcesHTML}
    ${suggestHTML}
    ${infoHTML}
  `;
  document.getElementById('ftMicBack').onclick = () => history.back();
  ftWireMicroSuppToggle(() => renderFoodMicro(key));
  const goalBtn = document.getElementById('ftMicGoalBtn');
  if (goalBtn) goalBtn.onclick = () => ftOpenMicroGoalModal(key, () => renderFoodMicro(key));
  app.querySelectorAll('[data-ft-period]').forEach(b => {
    b.onclick = () => { ftStatsPeriod = b.dataset.ftPeriod; renderFoodMicro(key); };
  });
  app.querySelectorAll('[data-mic-go]').forEach(b => {
    b.onclick = () => { replaceView('foodMicro', { key: b.dataset.micGo }); renderFoodMicro(b.dataset.micGo); window.scrollTo(0, 0); };
  });
  app.querySelectorAll('[data-mic-wg]').forEach(b => {
    b.onclick = () => { ftMicroWholeGroup = b.dataset.micWg; const y = window.scrollY; renderFoodMicro(key); window.scrollTo(0, y); };
  });
  const m = document.getElementById('ftMicSrcMore');
  if (m) m.onclick = () => { ftMicroSourcesExpanded = true; renderFoodMicro(key); };
  const l = document.getElementById('ftMicSrcLess');
  if (l) l.onclick = () => { ftMicroSourcesExpanded = false; renderFoodMicro(key); };
}

/* ============ Mengen-Dialog: was steckt in dieser Portion? ============ */
function ftMicroQtyPreviewHTML(food, amountG){
  if (!food || !amountG) return '';
  const prof = ftMicroProfile(food.id, food.name);
  if (!prof) return '';
  const f = amountG / 100;
  const top = FT_MICRO_DEFS.filter(d => d.kind !== 'limit')
    .map(d => ({ d, pct: prof.arr[FT_MICRO_IDX[d.k]] * f / ftMicroRef(d) * 100 }))
    .filter(x => x.pct >= 10)
    .sort((a, b) => b.pct - a.pct).slice(0, 4);
  if (!top.length) return '';
  return `<div class="qty-preview-micro">${prof.src === 'est' ? '≈ ' : ''}${top.map(x => `<span>${x.d.short} <b>${Math.round(x.pct)} %</b></span>`).join('')}</div>`;
}

/* ============ Eigenes Ziel je Nährstoff ============ */
function ftOpenMicroGoalModal(key, onDone){
  const def = FT_MICRO_DEF[key];
  const isLimit = def.kind === 'limit';
  const dge = isLimit ? def.max : ftMicroDgeRef(def);
  // Natrium lieber als Salz eingeben — so steht es auf jeder Verpackung
  const toUi = v => isLimit ? Math.round(v / 393.4 * 10) / 10 : v;
  const fromUi = v => isLimit ? v * 393.4 : v;
  const unit = isLimit ? 'g Salz' : def.unit;
  const cur = ftMicroCustom[key] ? toUi(ftMicroCustom[key]) : '';
  ftOpenOverlay(`
    <div class="modal" id="ftMicGoalModal">
      <div class="modal-head"><div class="modal-title">${def.name} · ${isLimit ? 'Obergrenze' : 'Tagesziel'}</div><button class="sheet-close" id="ftMicGoalClose">${ftIconX()}</button></div>
      <div class="modal-body">
        <div class="ft-mic-goal-input"><input class="qty-input" id="ftMicGoalInput" type="number" inputmode="decimal" step="any" placeholder="${toUi(dge).toLocaleString('de-DE')}" value="${cur}"><span>${unit}</span></div>
        <div class="qty-preview-extra" style="margin:8px 0 14px;">DGE/ÖGE 2025: ${toUi(dge).toLocaleString('de-DE')} ${unit}${def.ul ? ` · Höchstmenge ${ftMicroFmt(def.ul, def.unit)}` : ''}</div>
        <button class="ft-btn-primary" id="ftMicGoalSave">Speichern</button>
        ${cur !== '' ? `<button class="ft-btn-ghost" id="ftMicGoalReset">DGE-Wert verwenden</button>` : ''}
      </div>
    </div>`, { type: 'modal' });
  const inp = document.getElementById('ftMicGoalInput');
  document.getElementById('ftMicGoalClose').onclick = ftCloseOverlay;
  const done = () => { ftCloseOverlay(); if (onDone) onDone(); };
  document.getElementById('ftMicGoalSave').onclick = () => {
    const v = parseFloat(String(inp.value).replace(',', '.'));
    ftMicroSetCustom(key, isFinite(v) && v > 0 ? fromUi(v) : null);
    done();
  };
  const r = document.getElementById('ftMicGoalReset');
  if (r) r.onclick = () => { ftMicroSetCustom(key, null); done(); };
}
// Liste der eigenen Ziele für die Einstellungen
function ftMicroCustomListHTML(){
  const keys = FT_MICRO_DEFS.filter(d => ftMicroCustom[d.k]);
  if (!keys.length) return `<div class="no-results" style="text-align:left; padding:0;">Eigene Ziele setzt du auf der Seite des jeweiligen Nährstoffs (Statistik → antippen → Ziel).</div>`;
  return keys.map(d => `<div class="result-row">
      <div class="result-main"><div class="result-name">${d.name}</div><div class="result-sub">${d.kind === 'limit' ? `max. ${(Math.round(ftMicroCustom[d.k] / 393.4 * 10) / 10).toLocaleString('de-DE')} g Salz` : ftMicroFmt(ftMicroCustom[d.k], d.unit)} · DGE ${d.kind === 'limit' ? '6 g Salz' : ftMicroFmt(ftMicroDgeRef(d), d.unit)}</div></div>
      <button class="result-star" data-ft-micro-edit="${d.k}" title="Bearbeiten">${ftIconPencil()}</button>
      <button class="result-star" data-ft-micro-del="${d.k}" title="Auf DGE-Wert zurücksetzen">${ftIconTrash()}</button>
    </div>`).join('');
}
