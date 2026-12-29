const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract');
const { muscleTags } = loadFunctions('10-plan-settings.js', ['muscleTags']);
const show = t => muscleTags(t).map(m => (m.support ? '+' : '') + m.name);

test('Klammern fallen weg, unterstützende Muskeln werden erkannt', () => {
  assert.deepStrictEqual(show('Latissimus (breiter Rückenmuskel), Bizeps unterstützend'), ['Latissimus', '+Bizeps']);
  assert.deepStrictEqual(show('Brustmuskulatur, Trizeps und vordere Schulter unterstützend (geführte Bewegung an der Multipresse)'), ['Brust', '+Trizeps', '+Vordere Schulter']);
  assert.deepStrictEqual(show('Quadrizeps, Rumpf stabilisierend'), ['Quadrizeps', '+Rumpf']);
});
test('Zusammengehörige Angaben mit „und" bleiben ganz', () => {
  assert.deepStrictEqual(show('Mittlerer und breiter Rückenmuskel, Bizeps unterstützend'), ['Mittlerer und breiter Rückenmuskel', '+Bizeps']);
  assert.deepStrictEqual(show('Herz-Kreislauf-System, Rücken- und Beinmuskulatur'), ['Herz-Kreislauf', 'Rücken und Beine']);
});
test('Hinweise zur Ausführung sind keine Muskeln, leer bleibt leer', () => {
  assert.deepStrictEqual(show('Brustmuskulatur (Pectoralis major), Kabelzug von oben'), ['Brust']);
  assert.deepStrictEqual(show('Unterer Rücken (Erector spinae) — Maschine statt Körpergewicht'), ['Unterer Rücken']);
  assert.deepStrictEqual(show(''), []);
  assert.deepStrictEqual(show(undefined), []);
});
