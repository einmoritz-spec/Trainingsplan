'use strict';
// Mahlzeiten per Foto (15h-food-photo.js): Umrechnen der Menge und die Regel „kein Schlüssel im Code“.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadFunctions } = require('./extract.js');
const { ftPhotoScaleItem, ftBeamAngles } = loadFunctions('15h-food-photo.js', ['ftPhotoScaleItem', 'ftBeamAngles']);

test('Menge ändern rechnet alle Werte um und lässt das Original unverändert', () => {
  const item = { name: 'Reis', meal: 'lunch', amountG: 200, kcal: 260, p: 5, c: 56, f: 0.5, salt: 0.1, micro: { vc: 0, mg: 24 } };
  const half = ftPhotoScaleItem(item, 100);
  assert.deepEqual(half, { name: 'Reis', meal: 'lunch', amountG: 100, kcal: 130, p: 2.5, c: 28, f: 0.25, salt: 0.05, micro: { vc: 0, mg: 12 } });
  assert.equal(item.kcal, 260);
  assert.equal(item.micro.mg, 24);
});
test('Im öffentlichen Code steht kein API-Key', () => {
  const root = path.join(__dirname, '..');
  const files = ['index.html', 'sw.js', ...['js', 'worker'].flatMap(d => fs.readdirSync(path.join(root, d)).map(f => `${d}/${f}`))]
    .filter(f => fs.statSync(path.join(root, f)).isFile());
  for (const f of files){
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /sk-ant-|x-api-key|Bearer\s+[A-Za-z0-9_-]{20,}/i, f);
  }
});

test('Lichtstrahl: läuft vorwärts, genau eine Runde und lückenlos', () => {
  [[346, 150], [346, 320], [200, 200]].forEach(([w, h]) => {
    const a = ftBeamAngles(w, h);
    assert.ok(a.every((v, i) => !i || v > a[i - 1]));
    assert.ok(Math.abs(a[a.length - 1] - a[0] - 360) < 1e-9);
  });
});
