'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

// nextGridWeight() braucht die beiden Raster-Funktionen aus einer anderen Datei.
Object.assign(globalThis, loadFunctions('02-state-theme.js', ['weightStepFor', 'weightBaseFor']));
const { steppedSetValue } = loadFunctions('11a-active-session.js', ['nextGridWeight', 'repsRangeFor', 'steppedSetValue']);

test('Gewicht springt auf das nächste Raster der Übung', () => {
  assert.equal(steppedSetValue('weight', 55, 1, {}), 60);
  assert.equal(steppedSetValue('weight', 37.5, 1, {}), 40);
  assert.equal(steppedSetValue('weight', 37.5, -1, {}), 35);
  assert.equal(steppedSetValue('weight', 53, 1, { weightStep: 8, weightBase: 5 }), 61);
  assert.equal(steppedSetValue('weight', 20, 1, { weightStep: 1.25 }), 21.25);
});

test('Gewicht geht nicht unter 0, leeres Feld startet am ersten Rasterwert', () => {
  assert.equal(steppedSetValue('weight', 0, -1, {}), null);
  assert.equal(steppedSetValue('weight', null, -1, {}), null);
  assert.equal(steppedSetValue('weight', null, 1, { weightStep: 8, weightBase: 5 }), 5);
});

test('Wdh gehen um 1, mindestens 1, leeres Feld startet am unteren Zielwert', () => {
  assert.equal(steppedSetValue('reps', 11, 1, {}), 12);
  assert.equal(steppedSetValue('reps', 1, -1, {}), null);
  assert.equal(steppedSetValue('reps', null, 1, { repsMin: 6, repsMax: 10 }), 6);
  assert.equal(steppedSetValue('reps', null, -1, {}), null);
});
