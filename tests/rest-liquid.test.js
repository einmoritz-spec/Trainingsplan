'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

Object.assign(globalThis, { REST_LIQUID_END_SEC: 1.7 });
const { restLiquidLevel, restLiquidEndLevel } = loadFunctions('11d-rest-liquid.js', ['restLiquidLevel', 'restLiquidEndLevel']);

test('Flüssigkeit läuft beim Start ein und folgt danach der Restzeit', () => {
  assert.equal(restLiquidLevel(1, 0), 0);
  assert.equal(restLiquidLevel(1, 2), 1);
  assert.equal(restLiquidLevel(0.5, 45), 0.5);
  assert.equal(restLiquidLevel(0, 90), 0);
});

test('Füllhöhe bleibt zwischen leer und voll, auch wenn die Zeit überzogen ist', () => {
  assert.equal(restLiquidLevel(-0.2, 100), 0);
  assert.equal(restLiquidLevel(1.3, 100), 1);
});

test('Schlusswelle beginnt leer, füllt den Kasten ganz und endet leer', () => {
  assert.equal(restLiquidEndLevel(0), 0);
  assert.ok(restLiquidEndLevel(0.65) > 1);
  assert.ok(Math.abs(restLiquidEndLevel(1.7)) < 1e-9);
  assert.ok(Math.abs(restLiquidEndLevel(9)) < 1e-9);
});
