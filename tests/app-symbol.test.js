'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadFunctions } = require('./extract.js');

const root = path.join(__dirname, '..');
const { nearestSymbolId } = loadFunctions('23-app-symbol.js', ['nearestSymbolId']);
const { manifestWithSymbol } = loadFunctions('../sw.js', ['manifestWithSymbol']);
const block = fs.readFileSync(path.join(root, 'js/02-state-theme.js'), 'utf8').match(/const ACCENT_COLORS = \[([\s\S]*?)\n\];/)[1];
const palette = [...block.matchAll(/id: '([^']+)'.*?hex: '([^']+)'/g)].map(m => ({ id: m[1], hex: m[2] }));

test('eigene Farben bekommen das ähnlichste Symbol, Grau behält das Original', () => {
  palette.forEach(c => assert.strictEqual(nearestSymbolId(c.hex, palette), c.id));
  assert.strictEqual(nearestSymbolId('#7a4fe0', palette), 'purple');
  assert.strictEqual(nearestSymbolId('#ff2020', palette), 'red');
  assert.strictEqual(nearestSymbolId('#808080', palette), 'yellow');
});

test('jede Akzentfarbe hat in beiden Stilen alle Bilder', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const ids = [...palette.map(c => c.id).filter(id => id !== 'yellow'), ...['weich-hell', 'weich-dunkel'].flatMap(w => [w, ...palette.map(c => `${w}-${c.id}`)])];
  assert.strictEqual(ids.length, 15 + 2 * 17);
  ids.forEach(id => {
    const m = manifestWithSymbol(manifest, id);
    assert.strictEqual(m.id, manifest.id);
    [...m.icons, ...m.shortcuts.flatMap(s => s.icons)].forEach(i => {
      assert.ok(i.src.includes(`/${id}-`));
      assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
    });
    assert.ok(fs.existsSync(path.join(root, `assets/icons/symbole/${id}-touch-180.png`)));
  });
});
