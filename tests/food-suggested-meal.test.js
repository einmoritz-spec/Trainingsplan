'use strict';
// Eintragen-Menü (15c-food-add.js): welche Mahlzeit vorgewählt ist.
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract.js');

const TODAY = '2026-12-27';
function suggest(iso, { current = null, filled = [] } = {}){
  const day = { breakfast: [], lunch: [], dinner: [], snacks: [] };
  filled.forEach(m => day[m].push({}));
  Object.assign(globalThis, { ftCurrentMeal: () => current, ftTodayISO: () => TODAY, ftGetDay: () => day });
  return loadFunctions('15c-food-add.js', ['ftSuggestedMeal']).ftSuggestedMeal(iso);
}

test('heute zählt die Uhrzeit, zwischen den Mahlzeiten Snacks', () => {
  assert.strictEqual(suggest(TODAY, { current: 'lunch' }), 'lunch');
  assert.strictEqual(suggest(TODAY), 'snacks');
});
test('an anderen Tagen die erste leere Hauptmahlzeit', () => {
  assert.strictEqual(suggest('2026-12-20'), 'breakfast');
  assert.strictEqual(suggest('2026-12-20', { filled: ['breakfast'] }), 'lunch');
  assert.strictEqual(suggest('2026-12-20', { filled: ['breakfast', 'lunch', 'dinner'] }), 'snacks');
});
