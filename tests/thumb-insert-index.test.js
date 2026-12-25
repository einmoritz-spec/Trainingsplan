'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract.js');
const { thumbInsertIndex } = loadFunctions('11a-active-session.js', ['thumbInsertIndex']);

const SLOTS = [30, 100, 170, 240]; // Plätze im Abstand von 70 px

test('Platz wechselt nach rechts und links nach demselben Weg', () => {
  assert.equal(thumbInsertIndex(SLOTS, 100 + 50, 1, 0.75), 1);
  assert.equal(thumbInsertIndex(SLOTS, 100 + 55, 1, 0.75), 2);
  assert.equal(thumbInsertIndex(SLOTS, 100 - 50, 1, 0.75), 1);
  assert.equal(thumbInsertIndex(SLOTS, 100 - 55, 1, 0.75), 0);
});

test('Zittern an der Wechselgrenze springt nicht hin und her', () => {
  const k = thumbInsertIndex(SLOTS, 155, 1, 0.75);
  assert.equal(k, 2);
  assert.equal(thumbInsertIndex(SLOTS, 150, k, 0.75), 2);
});

test('schnelles Ziehen überspringt mehrere Plätze und bleibt in der Leiste', () => {
  assert.equal(thumbInsertIndex(SLOTS, 999, 0, 0.75), 3);
  assert.equal(thumbInsertIndex(SLOTS, -999, 3, 0.75), 0);
});
