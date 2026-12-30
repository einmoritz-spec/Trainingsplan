const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract');
const { findLibraryExerciseByName, exerciseAliases } = loadFunctions('02-state-theme.js', ['exerciseNameKey', 'findLibraryExerciseByName', 'exerciseAliases']);
const library = [
  { id: 'e99', name: 'Ausfallschritte' },
  { id: 'e31', name: 'Ausfallschritte (Kurzhanteln)' },
  { id: 'e74', name: 'Shrugs (Kettlebells)' },
  { id: 'e39', name: 'Shrugs (Langhantel)' },
  { id: 'e104', name: 'Ausfallschritte (Kettlebells)' },
];
const id = name => (findLibraryExerciseByName(name, library) || {}).id;

test('Selbst angelegte Kettlebell-Ausfallschritte werden in üblichen Schreibweisen erkannt', () => {
  for (const n of ['Ausfallschritte (Kettlebells)', 'ausfallschritte kettlebell', 'Ausfallschritte mit Kettle Bells',
    'Kettlebell-Ausfallschritte', 'Kettlebell Lunges', 'Ausfallschritt KB ']) assert.equal(id(n), 'e104', n);
});
test('Andere Varianten bekommen nicht das falsche Bild', () => {
  assert.equal(id('Ausfallschritte'), 'e99');
  assert.equal(id('Ausfallschritte mit Kurzhanteln'), 'e31');
  for (const n of ['Seitliche Ausfallschritte Kettlebell', 'Kettlebell Swing', 'Ausfallschritte (Langhantel)', '', undefined]) assert.equal(id(n), undefined, String(n));
});
test('Nackenheben gilt als Shrugs, mit dem passenden Gerät', () => {
  for (const n of ['Nackenheben Kettlebells', 'Nackenheben mit den Kettle Bells', 'Nacken heben (Kettlebell)', 'Kettlebell Shrugs']) assert.equal(id(n), 'e74', n);
  assert.equal(id('Nackenheben Langhantel'), 'e39');
  assert.equal(id('Nackenheben'), undefined);
});
test('Suche findet Übungen auch unter dem anderen Namen', () => {
  assert.match(exerciseAliases('Shrugs (Kettlebells)'), /nackenheben/);
  assert.match(exerciseAliases('Nackenheben'), /shrugs/);
  assert.equal(exerciseAliases('Bankdrücken'), '');
  assert.equal(exerciseAliases(undefined), '');
});
