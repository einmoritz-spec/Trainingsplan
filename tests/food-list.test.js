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

// Eingefügte Gerichte erneut eintragen: "Zuletzt" und Suche
const { ftManualDishes, ftMergeByTime } = loadFunctions('15g-food-json.js', ['ftManualDishes', 'ftMergeByTime']);
const manual = (id, name, ts, kcal = 500) => ({ id, name, ts, kcal, kind: 'manual' });
const names = list => list.map(d => d.name);

test('Gerichte: neueste zuerst, gleicher Name nur einmal mit den neuesten Werten', () => {
  const dishes = ftManualDishes({
    '2026-12-23': { lunch: [manual('a', 'Pizza', 10, 700)], dinner: [manual('b', 'Döner', 20)] },
    '2026-12-24': { lunch: [manual('c', 'pizza ', 30, 850)] },
  });
  assert.deepEqual(dishes.map(d => d.entry.id), ['c', 'b']);
  assert.equal(dishes[0].entry.kcal, 850);
});
test('Gerichte: Lebensmittel und Mahlzeit-Gruppen zählen nicht dazu', () => {
  const day = { lunch: [{ id: 'x', name: 'Reis', sourceFoodId: 'b_1', ts: 5 }, { id: 'y', name: 'Porridge', kind: 'mealGroup', items: [], ts: 6 }] };
  assert.deepEqual(ftManualDishes({ '2026-12-24': day }), []);
});
test('Gerichte: auf eine Mahlzeit beschränkbar, auch wenn sie am Tag fehlt', () => {
  const days = { '2026-12-23': { lunch: [manual('a', 'Pizza', 10)] }, '2026-12-24': { dinner: [manual('b', 'Döner', 20)] } };
  assert.deepEqual(names(ftManualDishes(days, 'lunch')), ['Pizza']);
});
test('Gerichte aus derselben Liste: jüngerer Tag zuerst', () => {
  const days = { '2026-12-22': { lunch: [manual('a', 'Alt', 10)] }, '2026-12-23': { lunch: [manual('b', 'Neu', 10)] } };
  assert.deepEqual(names(ftManualDishes(days)), ['Neu', 'Alt']);
});
test('Zuletzt: Gerichte nach Zeit einsortiert, Reihenfolge der Lebensmittel bleibt', () => {
  const foods = [{ id: 'f1', name: 'Skyr' }, { id: 'f2', name: 'Reis' }, { id: 'f3', name: 'Uralt' }];
  const dishes = [{ name: 'Pizza', t: 40 }, { name: 'Döner', t: 15 }];
  assert.deepEqual(names(ftMergeByTime(foods, dishes, { f1: 30, f2: 10 })), ['Pizza', 'Skyr', 'Döner', 'Reis', 'Uralt']);
  assert.deepEqual(names(ftMergeByTime([], dishes, {})), ['Pizza', 'Döner']);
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
