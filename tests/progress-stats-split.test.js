'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract');
const { splitProgressStats } = loadFunctions('08c-stats-progress-list.js', ['splitProgressStats']);

test('ab fünf Statistiken stehen drei oben, der Rest hinter "Mehr"', () => {
  assert.deepEqual(splitProgressStats(['a', 'b', 'c', 'd', 'e'], 3), { top: ['a', 'b', 'c'], rest: ['d', 'e'] });
});
test('bei höchstens vier Statistiken gibt es kein "Mehr"', () => {
  for (const list of [[], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd']]){
    assert.deepEqual(splitProgressStats(list, 3), { top: list, rest: [] });
  }
});
