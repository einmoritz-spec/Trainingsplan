'use strict';
// Essensliste einfügen (15g-food-json.js): Prüfung des eingefügten Texts und Dubletten-Schutz.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

const { ftParseFoodList, ftListIsDuplicate } = loadFunctions('15g-food-json.js',
  ['ftListNumber', 'ftListValidDate', 'ftParseFoodList', 'ftListIsDuplicate']);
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
