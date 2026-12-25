'use strict';
// Vitamine & Mineralstoffe (15e-food-micros.js): Essen ohne Nährstoffdaten (z. B. über
// "Essensliste einfügen") ist "nicht erfasst" und darf nie als Mangel gelten.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

const DEFS = [{ k: 'vc', ref: { m: 100 } }, { k: 'b3', ref: { m: 15 } }, { k: 'na', kind: 'limit', ref: { m: 1500 }, max: 2400 }];
Object.assign(globalThis, {
  FT_MEAL_KEYS: ['lunch'], FT_MICRO_N: 3, FT_MICRO_KEYS: ['vc', 'b3', 'na'], FT_MICRO_IDX: { vc: 0, b3: 1, na: 2 }, FT_MICRO_KNOWN_SHARE: 0.8,
  ftMicroDayCache: new Map(), ftMicroCustom: {}, ftMicroSex: 'm', ftMicroInclSupp: true, ftDays: {},
  ftMicroProfile: id => id ? { arr: [50, 0, 0], src: 'db' } : null,
  ftTodayISO: () => '2026-12-24', ftAddDays: (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10),
  ftAllDayTotals: () => Object.keys(globalThis.ftDays).sort().map(date => ({ date })),
  // wie in der App: "Tag" = heute, längere Zeiträume nur abgeschlossene Tage
  ftDayTotalsInPeriod: n => Object.keys(globalThis.ftDays).sort().filter(d => n === 1 ? d === '2026-12-24' : d < '2026-12-24').map(date => ({ date })),
});
const F = loadFunctions('15e-food-micros.js', ['ftMicroForEachItem', 'ftMicroEntryComplete', 'ftMicroItemValues', 'ftMicroDaySig', 'ftMicroDayTotals', 'ftMicroDayKnown',
  'ftMicroCountedDays', 'ftMicroPeriod', 'ftMicroDgeRef', 'ftMicroRef', 'ftMicroMax', 'ftMicroStatus']);
const known = { sourceFoodId: 'x', name: 'Orange', amountG: 200, kcal: 500, p: 0 };
const pasted = { kind: 'manual', name: 'Pizza', amountG: 350, kcal: 850, p: 30, salt: 4 };
const days = d => { globalThis.ftDays = d; globalThis.ftMicroDayCache.clear(); };

test('nur eingefügtes Essen: kein Mangel, Salzangabe zählt trotzdem', () => {
  days({ '2026-12-24': { lunch: [pasted] } });
  const per = F.ftMicroPeriod(1);
  assert.equal(per.known, false);
  assert.equal(per.coverage, 0);
  assert.equal(F.ftMicroStatus(DEFS[0], per.avg[0], per.known).level, 'part');
  assert.ok(Math.abs(per.avg[2] - 4 * 393.4) < 0.01);
});
test('geänderte Salzangabe wird neu gerechnet', () => {
  days({ '2026-12-24': { lunch: [{ ...pasted }] } });
  F.ftMicroPeriod(1);
  globalThis.ftDays['2026-12-24'].lunch[0].salt = 2;
  assert.ok(Math.abs(F.ftMicroPeriod(1).avg[2] - 2 * 393.4) < 0.01);
});
test('Tage ohne ausreichende Daten drücken den Schnitt nicht', () => {
  days({ '2026-12-21': { lunch: [known] }, '2026-12-22': { lunch: [pasted] }, '2026-12-23': { lunch: [known, pasted] } });
  const per = F.ftMicroPeriod(7);
  assert.deepEqual([per.known, per.count, per.skipped, per.avg[0]], [true, 1, 2, 100]);
});
test('erfasstes Essen meldet Mangel wie bisher, Überschreitung gilt auch bei Lücken', () => {
  assert.equal(F.ftMicroStatus(DEFS[0], 20).level, 'low');
  assert.equal(F.ftMicroStatus(DEFS[0], 60, true).level, 'mid');
  assert.equal(F.ftMicroStatus(DEFS[0], 120, false).level, 'ok');
  assert.equal(F.ftMicroStatus(DEFS[2], 3000, false).level, 'high');
});
test('eingefügtes Essen mit allen Vitaminen gilt als erfasst, Werte gelten für die ganze Menge', () => {
  days({ '2026-12-24': { lunch: [{ ...pasted, micro: { vc: 40, b3: 5 } }] } });
  const per = F.ftMicroPeriod(1);
  assert.deepEqual([per.known, per.coverage, per.avg[0]], [true, 1, 40]);
  assert.equal(per.avg[1], 5 + 30 / 6); // Niacin: angegebener Wert plus Anteil aus dem Eiweiß
  assert.ok(Math.abs(per.avg[2] - 4 * 393.4) < 0.01);
  assert.equal(F.ftMicroStatus(DEFS[0], per.avg[0], per.known).level, 'low');
});
test('fehlt ein einzelner Wert, ist es nur ein Mindestwert', () => {
  days({ '2026-12-24': { lunch: [{ ...pasted, micro: { vc: 40 } }] } });
  const per = F.ftMicroPeriod(1);
  assert.deepEqual([per.known, per.avg[0]], [false, 40]);
});
