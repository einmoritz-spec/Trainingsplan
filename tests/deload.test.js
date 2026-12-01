const test = require('node:test');
const assert = require('node:assert');
const { extractFunctionSource } = require('./extract');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/04-utils.js', 'utf8');
const code = extractFunctionSource(src, 'sessionsForStats') + extractFunctionSource(src, 'sessionsForRecords');
const { sessionsForStats, sessionsForRecords } = new Function(code + '; return { sessionsForStats, sessionsForRecords };')();
test('Deload zählt für Statistik, aber nicht für Rekorde', () => {
  const list = [{ id: 1 }, { id: 2, deloadUsed: true }, { id: 3, excludeFromStats: true }];
  assert.deepStrictEqual(sessionsForStats(list).map(s => s.id), [1, 2]);
  assert.deepStrictEqual(sessionsForRecords(list).map(s => s.id), [1]);
});
