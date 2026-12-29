'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract.js');
const { moveVisibleItem } = loadFunctions('09c-start-select-tiles.js', ['moveVisibleItem']);

const move = (arr, visible, from, to) => { moveVisibleItem(arr, visible, from, to); return arr.join(''); };

test('verschiebt nach unten, nach oben und gar nicht', () => {
  assert.equal(move([...'abcd'], [...'abcd'], 0, 2), 'bcad');
  assert.equal(move([...'abcd'], [...'abcd'], 3, 0), 'dabc');
  assert.equal(move([...'abcd'], [...'abcd'], 1, 1), 'abcd');
});

test('ausgeblendete Einträge bleiben erhalten, Ziel richtet sich nach dem sichtbaren Nachbarn', () => {
  assert.equal(move([...'axbyc'], [...'abc'], 0, 1), 'xbayc');
  assert.equal(move([...'axbyc'], [...'abc'], 2, 1), 'axcby');
});
