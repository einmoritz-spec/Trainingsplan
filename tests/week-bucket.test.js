'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

const { weekBucket } = loadFunctions('08a-stats-progress-charts.js', ['weekBucket']);

// weekBucket() wird für die Wochen-Buckets in Monatsbericht/-übersicht genutzt — im sw.js-
// Changelog als "Wochen-Bucket-Fix Monatsbericht/-übersicht" erwähnter Bug-Bereich (v8). Diese
// Tests fixieren die ISO-Kalenderwoche (Mo–So) als Referenz.
test('weekBucket: 1. Januar liegt in KW 1', () => {
  const b = weekBucket(new Date(2026, 0, 1));
  assert.equal(b.key, '2026-W1');
  assert.equal(b.label, 'KW 1');
});

test('weekBucket: Datum in der Jahresmitte', () => {
  const b = weekBucket(new Date(2026, 0, 15));
  assert.equal(b.key, '2026-W3');
});

test('weekBucket: 31. Dezember liegt in der letzten Kalenderwoche des Jahres', () => {
  const b = weekBucket(new Date(2026, 11, 31));
  assert.equal(b.key, '2026-W53');
});

test('weekBucket: sortKey ist über Jahresgrenzen hinweg monoton aufsteigend', () => {
  const earlier = weekBucket(new Date(2026, 11, 31));
  const later = weekBucket(new Date(2027, 0, 5));
  assert.ok(later.sortKey > earlier.sortKey, 'Anfang 2027 muss nach Ende 2026 einsortiert werden');
});

test('weekBucket: Woche läuft Montag bis Sonntag, unabhängig von der Uhrzeit', () => {
  const monday = weekBucket(new Date(2026, 8, 14, 0, 5));
  const saturdayEvening = weekBucket(new Date(2026, 8, 19, 22));
  const sundayEvening = weekBucket(new Date(2026, 8, 20, 23, 55));
  const nextMonday = weekBucket(new Date(2026, 8, 21));
  assert.equal(monday.key, '2026-W38');
  assert.equal(monday.key, saturdayEvening.key);
  assert.equal(monday.key, sundayEvening.key);
  assert.notEqual(monday.key, nextMonday.key);
});

test('weekBucket: Woche über Neujahr bleibt eine Woche (ISO)', () => {
  assert.equal(weekBucket(new Date(2026, 11, 28)).key, '2026-W53');
  assert.equal(weekBucket(new Date(2027, 0, 1)).key, '2026-W53');
  assert.equal(weekBucket(new Date(2027, 0, 4)).label, 'KW 1');
});

function streakAt(now, dates){
  const RealDate = Date;
  global.weekBucket = weekBucket;
  global.sessions = dates.map(d => ({ date: new RealDate(d).toISOString() }));
  global.Date = class extends RealDate { constructor(...a){ if (a.length) super(...a); else super(now); } };
  try { return loadFunctions('12-session-summary.js', ['computeWeekStreak']).computeWeekStreak(); }
  finally { global.Date = RealDate; delete global.sessions; delete global.weekBucket; }
}

test('computeWeekStreak: läuft über Neujahr weiter', () => {
  assert.equal(streakAt('2027-01-08T19:00', ['2026-12-16T18:00', '2026-12-23T18:00', '2026-12-28T18:00', '2027-01-04T18:00']), 4);
});

test('computeWeekStreak: läuft über die Zeitumstellung weiter', () => {
  assert.equal(streakAt('2026-11-04T19:00', ['2026-10-12T18:00', '2026-10-19T18:00', '2026-10-26T18:00', '2026-11-02T18:00']), 4);
});

test('computeWeekStreak: leere aktuelle Woche unterbricht nicht, eine Lücke schon', () => {
  assert.equal(streakAt('2026-11-09T08:00', ['2026-10-19T18:00', '2026-11-02T18:00']), 1);
  assert.equal(streakAt('2026-11-09T08:00', []), 0);
});
