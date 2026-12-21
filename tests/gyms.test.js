'use strict';
// Studios (22-gyms.js): Gewichte eines anderen Studios landen nur in dessen Historie,
// das Standard-Studio nutzt weiter lastPerformance.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { extractFunctionSource } = require('./extract.js');

function load(sessions, lastPerformance, active){
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', '22-gyms.js'), 'utf8');
  const body = [
    'let gymPerformanceCache = null;',
    extractFunctionSource(src, 'gymPerformanceFor'),
    extractFunctionSource(src, 'perfHistoryRaw'),
    'return { gymPerformanceFor, perfHistoryRaw };'
  ].join('\n\n');
  // eslint-disable-next-line no-new-func
  return new Function('sessions', 'lastPerformance', 'active', 'PERF_HISTORY_DEPTH', body)(sessions, lastPerformance, active, 20);
}
const entry = (kg) => ({ exerciseId: 'bank', sets: [{ weight: kg, reps: 10 }] });

const sessions = [
  { id: 'a', entries: [entry(60)] },
  { id: 'b', gymId: 'urlaub', excludeFromStats: true, exclusionReason: 'gym', entries: [entry(40)] },
  { id: 'c', gymId: 'urlaub', excludeFromStats: true, exclusionReason: 'gym', entries: [entry(42.5)] },
  { id: 'd', gymId: 'urlaub', deloadUsed: true, entries: [entry(20)] }
];
const lastPerf = { bank: [[{ weight: 60, reps: 10 }]] };

test('Standard-Studio → lastPerformance', () => {
  const { perfHistoryRaw } = load(sessions, lastPerf, { gymId: null });
  assert.equal(perfHistoryRaw('bank')[0][0].weight, 60);
});

test('anderes Studio → eigene Historie, neueste zuerst, ohne Deload', () => {
  const { perfHistoryRaw } = load(sessions, lastPerf, { gymId: 'urlaub' });
  const h = perfHistoryRaw('bank');
  assert.deepEqual(h.map(s => s[0].weight), [42.5, 40]);
});

test('neues Studio ohne Einheiten → keine Historie (keine Werte vom Standard-Studio)', () => {
  const { perfHistoryRaw } = load(sessions, lastPerf, { gymId: 'neu' });
  assert.equal(perfHistoryRaw('bank'), undefined);
});
