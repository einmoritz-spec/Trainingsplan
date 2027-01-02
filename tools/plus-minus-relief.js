/* Erzeugt assets/soft/taste-*.png: das Relief der Plus/Minus-Tasten im Training (Stil „Weich").

   Aufruf nur nach Änderung der Werte unten: node tools/plus-minus-relief.js, danach wie immer
   node tools/offline-liste.js. Minus und Plus sind ein Stück, das sich aus der Karte wölbt, mit
   einer weichen Vertiefung dazwischen. Weil kein CSS-Schatten so eine Form ergibt, wird sie als
   Höhenkarte mit Licht von oben links berechnet. Die Bilder enthalten nur Licht und Schatten
   (sonst durchsichtig); css/soft.css dehnt den gleichmäßigen Teil zwischen den Rändern. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const LEVEL = 0.45;              // Wölbung, 1 = stark, 0 = flach
const KEY_H = 31, RADIUS = 13;   // Höhe und Ecken der Taste in px
const HALF_W = 42, PAD = 12;     // halbe Breite im Bild, Rand für den Schatten
const SCALE = 3;
const THEMES = {
  dunkel: { dark: .48, light: .27, cast: .30, valley: .16, darkRGB: [5,6,8], lightRGB: [196,201,212] },
  hell:   { dark: .34, light: 1.3, cast: .17, valley: .10, darkRGB: [84,104,93], lightRGB: [255,255,255] }
};
const SUN = [-.5, -.62, .61];
const DOME_H = 4.4 * LEVEL, VALLEY_D = 3.7 * LEVEL ** .7;

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };
// Abstand zum Umriss der Taste (innen negativ); x = 0 ist die Mitte zwischen Minus und Plus.
const outline = (x, y) => {
  const a = Math.abs(x) - HALF_W + RADIUS, b = Math.abs(y) - KEY_H / 2 + RADIUS;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - RADIUS;
};
const dome = (x, y) => 1 - Math.exp(-.75 * Math.log1p(Math.exp((-outline(x, y) - .2) / .75)) / 5);
const valley = (x, y) => {
  const s = 5 * (1 + .55 * Math.min(Math.abs(y) / (KEY_H / 2), 1.1) ** 4);
  return Math.exp(-(x * x) / (s * s));
};
// Der Druck endet kurz vor der Mitte, damit die andere Hälfte unverändert anschließt.
const pressed = (x, side) => side ? 1 / (1 + Math.exp((3 - x * side) / 1.1)) : 0;
const height = (x, y, side) => {
  const k = pressed(x, side);
  return dome(x, y) * (DOME_H * (1 - k * 1.3) - VALLEY_D * valley(x, y) * (1 - k));
};
const shadow = (x, y) => 1 - smooth((outline(x, y) + 6) / 14);

function shade(x, y, side, t){
  const e = .5 / SCALE;
  const gx = (height(x + e, y, side) - height(x - e, y, side)) / (2 * e);
  const gy = (height(x, y + e, side) - height(x, y - e, side)) / (2 * e);
  const lit = (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / Math.hypot(gx, gy, 1) - SUN[2];
  const d = dome(x, y);
  const a = Math.min(.9, Math.max(0, -lit) * t.dark + valley(x, y) * d * t.valley * LEVEL ** .7 + shadow(x - 1.5, y - 3) * (1 - d) * t.cast * LEVEL);
  const b = Math.min(.95, Math.max(0, lit) * t.light);
  const alpha = 1 - (1 - a) * (1 - b);
  if (alpha * 255 < .5) return [0, 0, 0, 0];
  return [...t.darkRGB.map((c, i) => Math.round((c * a * (1 - b) + t.lightRGB[i] * b) / alpha)), Math.round(alpha * 255)];
}

function png(w, h, rgba){
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++){
    const row = y * (w * 4 + 1);
    rows[row] = 1; // Filter „Sub"
    for (let i = 0; i < w * 4; i++) rows[row + 1 + i] = rgba[y * w * 4 + i] - (i < 4 ? 0 : rgba[y * w * 4 + i - 4]);
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const w = (HALF_W + PAD) * SCALE, h = (KEY_H + 2 * PAD) * SCALE;
for (const [theme, t] of Object.entries(THEMES)){
  for (const [name, side] of [['minus', -1], ['plus', 1]]){
    for (const down of [false, true]){
      const px = Buffer.alloc(w * h * 4);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){
        const x = (i + .5) / SCALE - (side < 0 ? HALF_W + PAD : 0), y = (j + .5) / SCALE - PAD - KEY_H / 2;
        px.set(shade(x, y, down ? side : 0, t), (j * w + i) * 4);
      }
      const file = `taste-${name}-${theme}${down ? '-gedrueckt' : ''}.png`;
      fs.writeFileSync(path.join(__dirname, '..', 'assets', 'soft', file), png(w, h, px));
    }
  }
}
