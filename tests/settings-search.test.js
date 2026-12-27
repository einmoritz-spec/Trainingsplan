'use strict';
// Suche in den Einstellungen (settingsMatches(), 10-plan-settings.js)
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract');

const { settingsMatches } = loadFunctions('10-plan-settings.js', ['settingsFold', 'settingsMatches']);

test('findet Wortteile unabhängig von Groß- und Kleinschreibung', () => {
  assert.ok(settingsMatches('timer', 'Standard-Pausentimer'));
  assert.ok(settingsMatches('PLATTEN', 'Zahnrad im Training mit Plattenrechner'));
});

test('Umlaute: ö, oe und o sind gleichwertig', () => {
  for (const q of ['größe', 'groesse', 'grosse']) assert.ok(settingsMatches(q, 'Körpergröße'), q);
});

test('jedes Wort muss vorkommen, die Reihenfolge ist egal', () => {
  assert.ok(settingsMatches('timer standard', 'Standard-Pausentimer'));
  assert.ok(!settingsMatches('timer farbe', 'Standard-Pausentimer'));
});

test('Satzzeichen stören nicht', () => {
  assert.ok(settingsMatches('scroll rad', 'Scroll-Rad'));
});
