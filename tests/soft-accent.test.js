'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { extractFunctionSource } = require('./extract.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const theme = read('js/02-state-theme.js'), soft = read('js/02b-soft-accent.js'), css = read('css/soft.css');
const names = ['hexToOklch', 'oklchToHex', 'softAccentTones'];
const { softAccentTones, hexToOklch, oklchToHex, hexLuminance } = new Function(
  `${extractFunctionSource(theme, 'hexLuminance')}\n${names.map(n => extractFunctionSource(soft, n)).join('\n')}
   return { hexLuminance, ${names.join(', ')} };`)();
const contrast = (a, b) => {
  const [x, y] = [hexLuminance(a), hexLuminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const palette = [...theme.match(/const ACCENT_COLORS = \[([\s\S]*?)\n\];/)[1].matchAll(/hex: '([^']+)'/g)].map(m => m[1]);
const colors = [...palette, '#000000', '#ffffff', '#ffff00', '#0000ff', '#00ff00', '#808080'];

test('OKLCH-Umrechnung ist umkehrbar', () => {
  palette.forEach(hex => {
    const { l, c, h } = hexToOklch(hex);
    const back = oklchToHex(l, c, h);
    [1, 3, 5].forEach(i => assert.ok(Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(back.slice(i, i + 2), 16)) <= 2, `${hex} → ${back}`));
  });
});

test('jede Farbe bleibt lesbar: Schrift, Tastenbeschriftung, Fläche', () => {
  [['light', '#D3D8D3', '#DEE2DE'], ['dark', '#292B30', '#232529']].forEach(([mode, inkBg, bg]) => colors.forEach(hex => {
    const t = softAccentTones(hex, mode);
    Object.entries(t).forEach(([n, v]) => assert.ok(!/NaN|undefined/.test(v), `${hex} ${n}`));
    assert.ok(contrast(t['--accent-ink'], inkBg) >= 4.5, `${mode} ${hex} Schrift`);
    assert.ok(contrast(t['--accent'], t['--on-hot']) >= 2.9, `${mode} ${hex} Taste`);
    assert.ok(contrast(t['--accent'], bg) >= 1.5, `${mode} ${hex} Fläche`);
  }));
});

test('jede berechnete Abstufung hat einen Standardwert in css/soft.css', () => {
  Object.keys(softAccentTones('#5b9bd5', 'light')).forEach(n => assert.ok(css.includes(`${n}:`), n));
});
