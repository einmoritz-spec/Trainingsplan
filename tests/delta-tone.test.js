'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

const { dashGoalTone, dashDeltaHTML } = loadFunctions('08d-stats-dashboard.js', ['dashGoalTone', 'dashDeltaHTML']);

test('dashGoalTone: ohne Ziel oder ohne Vergleichswert neutral', () => {
  assert.equal(dashGoalTone(2000, 2400, null), 'flat');
  assert.equal(dashGoalTone(2000, null, 2200), 'flat');
});

test('dashGoalTone: weniger ist gut, wenn es näher ans Ziel führt', () => {
  assert.equal(dashGoalTone(2300, 2800, 2000), 'good');
  assert.equal(dashGoalTone(2800, 2300, 2000), 'bad');
});

test('dashGoalTone: mehr ist gut, wenn das Ziel darüber liegt', () => {
  assert.equal(dashGoalTone(2700, 2300, 3000), 'good');
  assert.equal(dashGoalTone(2300, 2700, 3000), 'bad');
});

test('dashGoalTone: höchstens 5 % neben dem Ziel gilt als erreicht', () => {
  assert.equal(dashGoalTone(2080, 2000, 2000), 'good');
  assert.equal(dashGoalTone(1900, 2010, 2000), 'good');
});

test('dashGoalTone: über das Ziel hinausgeschossen ist kein Fortschritt', () => {
  assert.equal(dashGoalTone(1400, 2300, 2000), 'bad');
  assert.equal(dashGoalTone(1700, 2300, 2000), 'flat'); // gleich weit weg wie vorher
});

test('dashDeltaHTML: Pfeil zeigt die Richtung, tone nur die Farbe', () => {
  assert.match(dashDeltaHTML(-5, '5 %'), /dash-delta-down/);
  assert.match(dashDeltaHTML(-5, '5 %', 'good'), /dash-delta-up.*M4 7L1 2h6z/);
  assert.match(dashDeltaHTML(5, '5 %', 'bad'), /dash-delta-down.*M4 1l3 5H1z/);
  assert.match(dashDeltaHTML(-5, '5 %', 'flat'), /dash-delta-flat.*M4 7L1 2h6z/);
});
