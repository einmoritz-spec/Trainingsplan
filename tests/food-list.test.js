'use strict';
// Essensliste einfügen (15g-food-json.js): Prüfung des eingefügten Texts und Dubletten-Schutz.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

Object.assign(globalThis, {
  FT_LIST_MICRO_KEYS: { vitC_mg: 'vc', jod_ug: 'jod' }, FT_LIST_MICRO_MAX_FACTOR: 100,
  FT_MICRO_DEF: { vc: { k: 'vc', name: 'Vitamin C', unit: 'mg', ref: { m: 110 } }, jod: { k: 'jod', name: 'Jod', unit: 'µg', ref: { m: 150 } } },
});
const { ftParseFoodList, ftListIsDuplicate } = loadFunctions('15g-food-json.js',
  ['ftListNumber', 'ftListMicros', 'ftListValidDate', 'ftParseFoodList', 'ftListIsDuplicate']);
const list = (...entries) => JSON.stringify({ type: 'essensliste', version: 1, entries });
const pizza = { date: '2026-12-24', meal: 'lunch', name: 'Pizza', amountG: 350, kcal: 850, p: 34, c: 105, f: 31, salt: 4.2 };

test('gültige Liste, auch mit Text und Codeblock drumherum', () => {
  const { items } = ftParseFoodList('Hier:\n```json\n' + list(pizza) + '\n```', '2026-01-01');
  assert.deepEqual(items, [pizza]);
});
test('fehlendes Datum = angezeigter Tag, fehlende Makros = 0, Komma-Zahlen erlaubt', () => {
  const { items } = ftParseFoodList(list({ meal: 'snacks', name: ' Keks ', kcal: '80,5' }), '2026-12-23');
  assert.deepEqual(items, [{ date: '2026-12-23', meal: 'snacks', name: 'Keks', kcal: 80.5, p: 0, c: 0, f: 0 }]);
});
test('ein fehlerhafter Eintrag verwirft die ganze Liste', () => {
  for (const bad of [{ kcal: undefined }, { kcal: 'viel' }, { kcal: -5 }, { meal: 'brunch' }, { date: '2026-02-30' }, { date: '24.12.2026' }, { name: '' }]){
    const res = ftParseFoodList(list(pizza, { ...pizza, ...bad }), '2026-12-24');
    assert.match(res.error, /^Eintrag 2/, JSON.stringify(bad));
    assert.equal(res.items, undefined);
  }
});
test('Backups, abgeschnittener und leerer Text werden abgelehnt', () => {
  assert.ok(ftParseFoodList('{"days":{}}', '2026-12-24').error);
  assert.ok(ftParseFoodList(list(pizza).slice(0, -3), '2026-12-24').error);
  assert.ok(ftParseFoodList('hallo', '2026-12-24').error);
  assert.ok(ftParseFoodList(list(), '2026-12-24').error);
});
test('Dublette nur bei gleichem Tag, gleicher Mahlzeit, Name und kcal', () => {
  const days = { '2026-12-24': { lunch: [{ name: 'pizza', kcal: 850.2 }] } };
  assert.equal(ftListIsDuplicate(pizza, days), true);
  assert.equal(ftListIsDuplicate({ ...pizza, meal: 'dinner' }, days), false);
  assert.equal(ftListIsDuplicate({ ...pizza, kcal: 700 }, days), false);
  assert.equal(ftListIsDuplicate({ ...pizza, date: '2026-12-23' }, days), false);
});

// Eingefügte Einträge dem echten Lebensmittel zuordnen
Object.assign(globalThis, {
  FT_MATCH_KCAL_TOLERANCE: 0.25, ftNameWordsCache: new WeakMap(), FT_RECENT_DAYS: 14, ftLastAmounts: {},
  FT_MEAL_KEYS: ['breakfast', 'lunch', 'dinner', 'snacks'], ftTodayISO: () => '2026-12-25',
  ftDays: {}, ftCustomFoods: [], ftOffCache: {}, BASE_FOODS: [],
}, loadFunctions('15a-food-core.js', ['ftNormalizeSearchText', 'ftFmtDate', 'ftParseISO', 'ftAddDays', 'ftRecentUsageMap']));
const { ftMatchManualFood, ftManualAmountG, ftMatchedManualUsage, ftMergeMatchedRecent, ftLastAmountFor } = loadFunctions('15g-food-json.js',
  ['ftMatchWords', 'ftManualAmountG', 'ftMatchManualFood', 'ftMatchedManualUsage', 'ftMergeMatchedRecent', 'ftLastAmountFor']);
const india = { id: 'off_1', name: 'Buko - Typ India', brand: 'Arla', kcal: 207 };
const frisch = { id: 'b_1', name: 'Buko Frischkäse', kcal: 250 };
const match = (entry, own, base = []) => { const f = ftMatchManualFood({ kind: 'manual', ...entry }, [own, base]); return f && f.id; };

test('Zuordnung: Buko India (30 g) ist Buko - Typ India', () => {
  assert.equal(match({ name: 'Buko India (30 g)', kcal: 65 }, [india], [frisch]), 'off_1');
  assert.equal(match({ name: 'Arla Buko India', amountG: 30, kcal: 65 }, [india], [frisch]), 'off_1');
});
test('Zuordnung: ohne Menge, unpassende Kalorien oder mehrdeutig gibt es keinen Treffer', () => {
  assert.equal(match({ name: 'Buko India', kcal: 65 }, [india]), null);
  assert.equal(match({ name: 'Buko India', amountG: 30, kcal: 150 }, [india]), null);
  assert.equal(match({ name: 'Buko', amountG: 30, kcal: 65 }, [india], [frisch]), null);
  assert.equal(match({ name: 'Buko India', amountG: 30, kcal: 65 }, [india, { ...india, id: 'off_2', name: 'Buko India light' }]), null);
  assert.equal(match({ name: 'Buko India mit Brot', amountG: 30, kcal: 65 }, [india]), null);
});
test('Zuordnung: gleicher Name schlägt Teiltreffer, auch aus der Basisliste', () => {
  const base = [{ id: 'b_2', name: 'Pizza Margherita', kcal: 240 }];
  const own = [{ id: 'c_1', name: 'Pizza Margherita Tonno', kcal: 240 }];
  assert.equal(match({ ...pizza, name: 'Pizza Margherita' }, own, base), 'b_2');
});
test('Menge: Feld vor Name, Komma erlaubt, andere Zahlen zählen nicht', () => {
  assert.equal(ftManualAmountG({ name: 'Käse (30 g)', amountG: 40 }), 40);
  assert.equal(ftManualAmountG({ name: 'Käse 12,5 g' }), 13);
  assert.equal(ftManualAmountG({ name: '2 große Eier' }), 0);
});
test('Zuletzt: echtes Lebensmittel mit Menge, bis es selbst neuer eingetragen wird', () => {
  const real = ts => ({ id: 'r', name: india.name, sourceFoodId: 'off_1', ts });
  Object.assign(globalThis, { ftOffCache: { off_1: india }, ftLastAmounts: { off_1: { unitMode: 'g', amountG: 50 } } });
  globalThis.ftDays = {
    '2026-12-01': { lunch: [{ kind: 'manual', name: 'Buko India', amountG: 99, kcal: 205, ts: 999 }] }, // zu alt
    '2026-12-24': { lunch: [{ kind: 'manual', name: 'Buko India (30 g)', kcal: 65, ts: 20 }, { kind: 'manual', name: 'Omas Auflauf', amountG: 300, kcal: 500, ts: 30 }], dinner: [real(10)] },
  };
  const matched = ftMatchedManualUsage();
  assert.deepEqual(Object.keys(matched), ['off_1']);
  assert.equal(ftRecentUsageMap(matched).off_1, 20);
  assert.equal(ftLastAmountFor('off_1', matched, ftRecentUsageMap()).amountG, 30);
  assert.deepEqual(ftMatchedManualUsage('dinner'), {});
  globalThis.ftDays['2026-12-24'].dinner = [real(40)];
  assert.equal(ftRecentUsageMap(matched).off_1, 40);
  assert.equal(ftLastAmountFor('off_1', matched, ftRecentUsageMap()).amountG, 50);
});
test('Zuletzt: nach Zeit einsortiert, nie doppelt, Reihenfolge der übrigen bleibt', () => {
  const foods = ['f1', 'f2', 'f3'].map(id => ({ id }));
  const m = (id, t) => ({ [id]: { food: { id }, t, amountG: 30 } });
  const ids = (matched, used) => ftMergeMatchedRecent(foods, matched, used).map(f => f.id);
  assert.deepEqual(ids({ ...m('x', 40), ...m('f3', 15) }, { f1: 30, f2: 10 }), ['x', 'f1', 'f3', 'f2']);
  assert.deepEqual(ids(m('f1', 5), { f1: 30, f2: 10 }), ['f1', 'f2', 'f3']);
});

test('Vitamine werden übernommen, unbekannte Schlüssel und null ignoriert', () => {
  const parse = micros => ftParseFoodList(list({ ...pizza, micros }), '2026-12-24');
  assert.deepEqual(parse({ vitC_mg: 12, jod_ug: '20,5', foo: 1 }).items[0].micro, { vc: 12, jod: 20.5 });
  assert.deepEqual(parse({ vitC_mg: 0, jod_ug: null }).items[0].micro, { vc: 0 });
  assert.equal('micro' in parse({}).items[0], false);
});
test('ungültige Vitaminwerte und verwechselte Einheiten werden abgelehnt', () => {
  for (const micros of [{ vitC_mg: 'viel' }, { vitC_mg: -1 }, { jod_ug: 20000 }, [1], 'x']){
    assert.match(ftParseFoodList(list(pizza, { ...pizza, micros }), '2026-12-24').error, /^Eintrag 2/, JSON.stringify(micros));
  }
});
