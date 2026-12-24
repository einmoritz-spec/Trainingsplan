'use strict';
// Kalorienschnitt: Der laufende (noch nicht abgeschlossene) Tag darf Durchschnitte nicht drücken.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

// Globale App-Variablen, auf die die extrahierten Funktionen zugreifen.
Object.assign(globalThis, {
  FT_MEAL_KEYS: ['breakfast', 'lunch', 'dinner', 'snacks'], FT_MIN_TRACKED_KCAL: 1000,
  ftTodayISO: () => '2026-12-24', ftDays: {}, cssVar: () => '', sessions: [],
});
Object.assign(globalThis, loadFunctions('15a-food-core.js',
  ['ftFmtDate', 'ftParseISO', 'ftAddDays', 'ftDayTotalsForISO', 'ftIsDayTracked', 'ftAllDayTotals', 'ftDaysForAverage', 'ftComputeMonthStats']));
const { ftDayTotalsInPeriod, ftMacroKcalSegments, computeTrainingVsRestDayIntake } = loadFunctions('15d-food-stats.js',
  ['ftDayTotalsInPeriod', 'ftMacroKcalSegments', 'computeTrainingVsRestDayIntake']);

const day = kcal => ({ lunch: [{ name: 'x', kcal, p: kcal / 10, c: 0, f: 0 }] });
const kcals = list => list.map(d => d.kcal);
beforeEach(() => { globalThis.ftDays = { '2026-12-22': day(1800), '2026-12-23': day(2000), '2026-12-24': day(1100) }; });

test('Woche und länger: heute zählt nicht im Schnitt', () => {
  for (const n of [7, 30, 90, 365]) assert.deepEqual(kcals(ftDayTotalsInPeriod(n)), [1800, 2000]);
  assert.equal(ftMacroKcalSegments(7)[0].grams, 190);
  assert.equal(computeTrainingVsRestDayIntake(30).restAvg, 1900);
});
test('Ansicht "Tag" zeigt weiterhin heute, auch unter 1000 kcal', () => {
  globalThis.ftDays['2026-12-24'] = day(400);
  assert.deepEqual(kcals(ftDayTotalsInPeriod(1)), [400]);
});
test('gibt es nur heute, wird heute gezeigt statt einer leeren Statistik', () => {
  globalThis.ftDays = { '2026-12-24': day(1100) };
  assert.deepEqual(kcals(ftDayTotalsInPeriod(7)), [1100]);
});
test('Monat: Schnitt und niedrigster Tag ohne heute, heute zählt als protokolliert', () => {
  const m = ftComputeMonthStats(2026, 11);
  assert.equal(m.count, 3);
  assert.equal(m.avgKcal, 1900);
  assert.equal(m.lowest.kcal, 1800);
  globalThis.ftDays['2026-12-24'] = day(2500);
  assert.equal(ftComputeMonthStats(2026, 11).highest.kcal, 2500);
});
