'use strict';
// Performancemodus (doppelte Progression im Wdh.-Bereich der Einstellungen):
// erst mehr Wdh. bis zum oberen Rand, dann nächste Gewichtsstufe mit Wdh. am unteren Rand.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { extractFunctionSource } = require('./extract.js');

function load(planOverrides = {}, history = {}, rpe = false){
  const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
  const src11 = js('11a-active-session.js');
  const src02 = js('02-state-theme.js');
  const body = [
    extractFunctionSource(src02, 'weightStepFor'),
    extractFunctionSource(src02, 'weightBaseFor'),
    extractFunctionSource(src11, 'nextGridWeight'),
    extractFunctionSource(src11, 'perfRepsRange'),
    extractFunctionSource(src11, 'perfRepeatCount'),
    extractFunctionSource(src11, 'checkPerformanceSuggestion'),
    // Standard-Studio: perfHistoryRaw() (22-gyms.js) liefert schlicht lastPerformance.
    'function perfHistoryRaw(id){ return lastPerformance[id]; }',
    'return checkPerformanceSuggestion;'
  ].join('\n\n');
  // eslint-disable-next-line no-new-func
  return new Function('plan', 'lastPerformance', 'rpeEnabled', 'RPE_HIGH_THRESHOLD', body)(
    { ...planOverrides }, history, () => rpe, 9
  );
}
const sets = (n, weight, reps, extra = {}) => Array.from({ length: n }, () => ({ weight, reps, ...extra }));
const EX = { id: 'x', weightStep: 2.5 };

test('noch nicht oft genug gleich → kein Vorschlag', () => {
  const check = load({ perfRepeatCount: 2 }, { x: [sets(3, 50, 8)] });
  assert.equal(check('x', 0, 50, 8, EX), null);
});

test('2× gleich (8–12) → gleiche kg, 1 Wdh. mehr', () => {
  const check = load({ perfRepeatCount: 2 }, { x: [sets(3, 50, 8), sets(3, 50, 8)] });
  assert.deepEqual(check('x', 0, 50, 8, EX), { weight: 50, reps: 9 });
});

test('Einstellung 1× → schon nach einer Einheit', () => {
  const check = load({ perfRepeatCount: 1 }, { x: [sets(3, 50, 10)] });
  assert.deepEqual(check('x', 0, 50, 10, EX), { weight: 50, reps: 11 });
});

test('oberer Rand erreicht → nächste Gewichtsstufe, Wdh. zurück auf unteren Rand', () => {
  const check = load({ perfRepeatCount: 2 }, { x: [sets(3, 50, 12), sets(3, 50, 12)] });
  assert.deepEqual(check('x', 0, 50, 12, EX), { weight: 52.5, reps: 8 });
});

test('eigener Bereich 6–10', () => {
  const check = load({ perfRepeatCount: 1, perfRepsMin: 6, perfRepsMax: 10 }, { x: [sets(3, 40, 10)] });
  assert.deepEqual(check('x', 0, 40, 10, EX), { weight: 42.5, reps: 6 });
});

test('ein Satz nicht geschafft → kein Vorschlag', () => {
  const s = sets(3, 50, 9); s[2].reps = 7;
  const check = load({ perfRepeatCount: 1 }, { x: [s] });
  assert.equal(check('x', 0, 50, 9, EX), null);
});

test('anderes Gewicht in einer der Einheiten → kein Vorschlag', () => {
  const check = load({ perfRepeatCount: 2 }, { x: [sets(3, 50, 9), sets(3, 47.5, 9)] });
  assert.equal(check('x', 0, 50, 9, EX), null);
});

test('assistiert: oberer Rand → weniger Unterstützung', () => {
  const check = load({ perfRepeatCount: 1 }, { x: [sets(3, 30, 12)] });
  assert.deepEqual(check('x', 0, 30, 12, { ...EX, assisted: true, weightStep: 5 }), { weight: 25, reps: 8 });
});

test('RPE sehr hoch → kein Vorschlag, RPE niedrig → eine Einheit früher', () => {
  const hard = load({ perfRepeatCount: 1 }, { x: [sets(3, 50, 9, { rpe: 10 })] }, true);
  assert.equal(hard('x', 0, 50, 9, EX), null);
  const easy = load({ perfRepeatCount: 2 }, { x: [sets(3, 50, 9, { rpe: 6 })] }, true);
  assert.deepEqual(easy('x', 0, 50, 9, EX), { weight: 50, reps: 10 });
});

test('eigene Anzahl (4×): erst nach 4 gleichen Einheiten', () => {
  const h3 = { x: [sets(3, 50, 8), sets(3, 50, 8), sets(3, 50, 8)] };
  assert.equal(load({ perfRepeatCount: 4 }, h3)('x', 0, 50, 8, EX), null);
  const h4 = { x: [...h3.x, sets(3, 50, 8)] };
  assert.deepEqual(load({ perfRepeatCount: 4 }, h4)('x', 0, 50, 8, EX), { weight: 50, reps: 9 });
});
