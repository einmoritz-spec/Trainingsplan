'use strict';
// Performancemodus: erste Einheit nach ≥ 14 Tagen Pause → keine Steigerungs-Vorschläge.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { extractFunctionSource } = require('./extract.js');

const src = fs.readFileSync(path.join(__dirname, '..', 'js', '11a-active-session.js'), 'utf8');
// eslint-disable-next-line no-new-func
const daysSince = new Function(extractFunctionSource(src, 'daysSinceLastTraining') + '\nreturn daysSinceLastTraining;')();
const day = (iso) => ({ date: new Date(iso).toISOString() });

test('kein früheres Training → null', () => {
  assert.equal(daysSince([], '2026-12-19T10:00:00Z'), null);
});

test('letztes Training vor 15 Tagen', () => {
  const d = daysSince([day('2026-11-01T10:00:00Z'), day('2026-12-04T10:00:00Z')], '2026-12-19T10:00:00Z');
  assert.equal(Math.round(d), 15);
});

test('Reihenfolge egal, Einheiten nach Start zählen nicht', () => {
  const d = daysSince([day('2026-12-17T10:00:00Z'), day('2026-12-01T10:00:00Z'), day('2026-12-20T10:00:00Z')], '2026-12-19T10:00:00Z');
  assert.equal(Math.round(d), 2);
});
