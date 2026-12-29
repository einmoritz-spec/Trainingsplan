// Ohne passende Prüfsummen in sw.js kommt eine Änderung auf dem Handy nicht an.
const test = require('node:test');
const assert = require('node:assert');
const { BLOCK, read, buildBlock } = require('../tools/offline-liste.js');

test('Prüfsummen in sw.js passen zu den Dateien', () => {
  const sw = read('sw.js');
  assert.ok(sw.match(BLOCK)[0] === buildBlock(sw), 'Veraltet: node tools/offline-liste.js ausführen');
});
test('Jedes Skript und Stylesheet aus index.html ist in der Liste', () => {
  const sw = read('sw.js');
  for (const [, f] of read('index.html').matchAll(/<(?:script src|link rel="stylesheet" href)="([^":]+)"/g)) assert.ok(sw.includes(`'./${f}'`), f);
});
