'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

// nextGridWeight() braucht die beiden Raster-Funktionen aus einer anderen Datei.
Object.assign(globalThis, loadFunctions('02-state-theme.js', ['weightStepFor', 'weightBaseFor']));
Object.assign(globalThis, { RPE_MIN: 6, RPE_MAX: 10, RPE_STEP: 0.5, RPE_NEUTRAL: 8 });
const { steppedSetValue, inputWeightStepFor, weightStepOfValue, entryWeightStep } = loadFunctions('11a-active-session.js', ['nextGridWeight', 'inputWeightStepFor', 'repsRangeFor', 'weightStepOfValue', 'entryWeightStep', 'steppedSetValue']);

test('Gewicht springt auf das nächste Raster der Übung', () => {
  assert.equal(steppedSetValue('weight', 55, 1, {}), 60);
  assert.equal(steppedSetValue('weight', 37.5, 1, {}), 40);
  assert.equal(steppedSetValue('weight', 37.5, -1, {}), 35);
  assert.equal(steppedSetValue('weight', 53, 1, { weightStep: 8, weightBase: 5 }), 61);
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

test('Eingabeschritt: Scheiben frei 1,25, geführt und Kurzhantel 2,5, sonst 5 bzw. eigenes Raster', () => {
  assert.equal(inputWeightStepFor({ id: 'e40', weightStep: 1.25 }), 1.25, 'Bankdrücken Langhantel');
  assert.equal(inputWeightStepFor({ id: 'e71', weightStep: 1.5 }), 1.25, 'Frenchpress');
  assert.equal(inputWeightStepFor({ id: 'e63', weightStep: 1.25 }), 2.5, 'Bankdrücken Multipresse');
  assert.equal(inputWeightStepFor({ id: 'e68', weightStep: 1.25 }), 2.5, 'Schrägbeinpresse');
  assert.equal(inputWeightStepFor({ id: 'e41', weightStep: 1 }), 2.5, 'Kurzhantel');
  assert.equal(inputWeightStepFor({ id: 'e9', weightStep: 8 }), 8, 'Beinpresse');
  assert.equal(inputWeightStepFor({ id: 'e2' }), 5);
  assert.equal(inputWeightStepFor(undefined), 5);
});

test('RPE: 0,5er-Schritte zwischen 6 und 10, leeres Feld startet beim letzten Wert, sonst 8', () => {
  assert.equal(steppedSetValue('rpe', 8, 1, {}), 8.5);
  assert.equal(steppedSetValue('rpe', 10, 1, {}), null);
  assert.equal(steppedSetValue('rpe', 6, -1, {}), null);
  assert.equal(steppedSetValue('rpe', null, -1, {}, { rpeStart: 9 }), 9);
  assert.equal(steppedSetValue('rpe', null, 1, {}), 8);
});

test('Schritt wird am eingetragenen Gewicht abgelesen', () => {
  const press = { id: 'e9', weightStep: 8, weightBase: 5 };
  for (const [weight, step] of [[6.25, 1.25], [7.5, 2.5], [60, 5], [12, 1], [6.5, 0.5], [6.3, null], [0, null], [null, null]])
    assert.equal(weightStepOfValue(weight, {}), step, String(weight));
  assert.equal(weightStepOfValue(45, press), 8, 'auf dem Raster der Beinpresse');
  assert.equal(weightStepOfValue(50, press), 5, 'neben dem Raster');
});

test('Eingetragener Schritt geht vor, sonst der feinere aus Übung und übernommenen Gewichten', () => {
  const entry = (...w) => ({ sets: w.map(weight => ({ weight })) });
  assert.equal(entryWeightStep(entry(7.5), { typedWeightStep: 1.25 }), 1.25);
  assert.equal(entryWeightStep(entry(60), { weightStep: 1.25, typedWeightStep: 5 }), 5);
  assert.equal(entryWeightStep(entry(6.25, 7.5), {}), 1.25);
  assert.equal(entryWeightStep(entry(60), { weightStep: 1.25 }), 1.25);
  assert.equal(entryWeightStep(entry(45), { weightStep: 8, weightBase: 5 }), 8 );
  assert.equal(entryWeightStep(entry(null), {}), 5);
  assert.equal(entryWeightStep({ sets: [{ weight: 7, warmup: true }, { weight: 60 }] }, {}), 5, 'Warm-up zählt nicht');
  assert.equal(steppedSetValue('weight', 50, 1, { weightStep: 8, weightBase: 5 }, { weightStep: 5 }), 55);
});
