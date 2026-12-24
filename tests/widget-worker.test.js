// Tests für widget-bridge/worker.js: Zahlen gibt es nur mit dem Schlüssel des Geräts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '../widget-bridge/worker.js'), 'utf8');
const worker = new Function(src.replace('export default', 'return'))();
const KEY_A = 'a'.repeat(32), KEY_B = 'b'.repeat(32);
const BASE = 'https://w.example';

function env(){
  const m = new Map();
  return { m, KV: { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); } } };
}
const sync = (e, body, origin = 'https://einmoritz-spec.github.io') =>
  worker.fetch(new Request(BASE + '/sync', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), e);
const read = (e, q = '') => worker.fetch(new Request(BASE + '/today' + q), e);
const day = { date: '2026-12-24', kcal: 1500.4, p: 100, c: 150, f: 50, goal: 2200 };

test('Worker: ohne gültigen Schlüssel weder lesen noch schreiben', async () => {
  const e = env();
  assert.equal((await sync(e, day)).status, 403);
  assert.equal((await sync(e, { ...day, key: 'kurz' })).status, 403);
  assert.equal((await read(e)).status, 403);
  assert.equal(e.m.size, 0);
});

test('Worker: jedes Gerät sieht nur die eigenen Zahlen', async () => {
  const e = env();
  assert.equal((await sync(e, { ...day, key: KEY_A })).status, 200);
  const a = await (await read(e, '?k=' + KEY_A)).json();
  assert.equal(a.kcal, 1500);
  assert.deepEqual(a.days, { '2026-12-24': 1500 });
  assert.deepEqual(await (await read(e, '?k=' + KEY_B)).json(), { days: {} });
  assert.ok(![...e.m.keys()].some(k => k.includes(KEY_A)));
});

test('Worker: Ausschalten löscht, fremde Herkunft und kaputte Werte werden abgelehnt', async () => {
  const e = env();
  await sync(e, { ...day, key: KEY_A });
  assert.equal((await sync(e, { ...day, key: KEY_A }, 'https://example.com')).status, 403);
  assert.equal((await sync(e, { ...day, key: KEY_A, kcal: -1 })).status, 400);
  await sync(e, { key: KEY_A, off: true });
  assert.equal(e.m.size, 0);
});
