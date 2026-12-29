'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extract.js');

const { effectiveSetWeight, setVolumeKg } = loadFunctions('04-utils.js', ['roundKg', 'effectiveSetWeight', 'setVolumeKg']);
Object.assign(global, { effectiveSetWeight, setVolumeKg });
// Schwelle aus dem Quelltext lesen, damit der Test nicht mit einer Kopie arbeitet.
const src = fs.readFileSync(path.join(__dirname, '../js/08a-stats-progress-charts.js'), 'utf8');
global.VOLUME_HALF_MIN_SHARE = Number(src.match(/VOLUME_HALF_MIN_SHARE = ([\d.]+)/)[1]);
const { sessionVolumeSplit, volumeSplitPoint } = loadFunctions('08a-stats-progress-charts.js', ['sessionVolumeSplit', 'volumeSplitPoint']);

global.plan = { bodyWeight: 80, exercises: [
  { id: 'bein', muscleGroup: 'Beine' },
  { id: 'brust', muscleGroup: 'Brust', secondaryGroups: ['Arme', 'Beine'] },
  { id: 'sonst', muscleGroup: 'Sonstige' }
] };
const session = (...e) => ({ date: '2026-12-01', entries: e.map(([exerciseId, weight]) => ({ exerciseId, sets: [{ reps: 10, weight }] })) });

test('sessionVolumeSplit: teilt nach Hauptgruppe, Nebengruppen zählen nicht doppelt', () => {
  assert.deepEqual(sessionVolumeSplit(session(['bein', 100], ['brust', 60], ['sonst', 5], ['geloescht', 7])),
    { upper: 600, lower: 1000, other: 120 });
});

test('volumeSplitPoint: reiner Beintag hat keinen Oberkörper-Punkt', () => {
  const p = volumeSplitPoint(session(['bein', 100]));
  assert.equal(p.lower, 1000);
  assert.equal(p.upper, null);
});

test('volumeSplitPoint: kleiner Nebenanteil wird kein Punkt, bleibt aber in raw', () => {
  const p = volumeSplitPoint(session(['brust', 90], ['bein', 10]));
  assert.equal(p.upper, 900);
  assert.equal(p.lower, null);
  assert.equal(p.raw.lower, 100);
});

test('volumeSplitPoint: Einheit ohne Gewicht hat gar keinen Punkt', () => {
  const p = volumeSplitPoint(session(['brust', 0]));
  assert.equal(p.upper, null);
  assert.equal(p.lower, null);
});
