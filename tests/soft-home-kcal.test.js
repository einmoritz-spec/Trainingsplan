'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');
const { softKcalStatus } = loadFunctions('21-soft-ui.js', ['softKcalStatus']);

test('Kalorienkarte: Rest bis zum Ziel und Füllstand', () => {
  assert.deepEqual(softKcalStatus(1150, 2300), { of: 'von 2.300 kcal', rest: 'noch 1.150', pct: 50 });
});
test('Kalorienkarte: genau am Ziel und darüber, Balken bleibt voll', () => {
  assert.equal(softKcalStatus(2300, 2300).rest, 'Ziel erreicht');
  const over = softKcalStatus(2420, 2300);
  assert.equal(over.rest, '120 darüber');
  assert.equal(over.pct, 100);
});
test('Kalorienkarte: ohne Ziel weder Rest noch Balken', () => {
  assert.deepEqual(softKcalStatus(800, null), { of: 'kcal', rest: '', pct: null });
});
