'use strict';
// Online-Suche (Open Food Facts), nachgestellt mit einem falschen fetch().
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'js', '15a-food-core.js'), 'utf8');
// Der ganze Abschnitt zur Online-Suche, wie er in der App läuft (nicht nur einzelne Funktionen).
const from = src.indexOf('const FT_OFF_HEADERS');
const to = src.indexOf('/* ============ Tagessummen');
assert.ok(from > 0 && to > from);

function load(fetchImpl){
  const store = {};
  const env = {
    fetch: fetchImpl,
    sessionStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    navigator: { onLine: true },
    ftNormalizeSearchText: s => String(s).toLowerCase(),
    ftTokenScore: (hay, compact, t) => (hay.includes(t) ? 1 : 0),
  };
  return new Function(...Object.keys(env), `
    let ftOffCache = {}, ftOffMemCache = {}, ftDays = {}, ftFavorites = [], ftSavedMeals = [], ftLastAmounts = {};
    const FT_MEAL_KEYS = []; function ftSave(){}
    ${src.slice(from, to).replace(/function ftDelay\(ms\)\{.*\}/, 'function ftDelay(){ return Promise.resolve(); }')}
    return { ftOffSearch, ftOffByBarcode, ftOffSearchUrl };`)(...Object.values(env));
}
const reply = (body, status = 200) => ({
  ok: status < 400, status, headers: { get: () => null },
  text: async () => JSON.stringify(body), json: async () => body,
});
const hit = (code, brands, extra) => ({ code, product_name: 'Skyr Natur', brands, nutriments: { 'energy-kcal_100g': 63, proteins_100g: 11 }, ...extra });
const isSal = url => url.startsWith('https://search.');

test('Marken als Liste (Format des Suchservers) brechen die Suche nicht ab', async () => {
  const { ftOffSearch } = load(async () => reply({ hits: [hit('1', ['xx:Arla']), hit('2', ['milbona-lidl']), hit('3', 'Ehrmann, X'), hit('4', []), hit('5')] }));
  const { results, reason } = await ftOffSearch('skyr');
  assert.equal(reason, null);
  assert.deepEqual(results.map(f => f.brand), ['Arla', 'Milbona Lidl', 'Ehrmann', '', '']);
});
test('ein kaputter Datensatz verwirft nicht die übrigen Treffer', async () => {
  const { ftOffSearch } = load(async () => reply({ hits: [null, hit('1', { a: 1 }), hit('2', 'Arla')] }));
  const { results } = await ftOffSearch('skyr');
  assert.ok(results.some(f => f.id === 'off_2'));
});
test('Sonderzeichen werden für den Suchserver entschärft, der andere bekommt sie unverändert', () => {
  const { ftOffSearchUrl } = load(async () => reply({}));
  const q = ep => new URL(ftOffSearchUrl(ep, 'Milch 3,5% (Bio): "A/B"', 15)).searchParams;
  assert.equal(q('sal').get('q'), 'Milch 3,5% Bio A B');
  assert.equal(q('legacy').get('search_terms'), 'Milch 3,5% (Bio): "A/B"');
});
test('überlasteter erster Server: der zweite liefert', async () => {
  const { ftOffSearch } = load(async url => (isSal(url) ? reply({}, 503) : reply({ products: [hit('9', 'Arla')] })));
  assert.deepEqual((await ftOffSearch('skyr')).results.map(f => f.id), ['off_9']);
});
test('Antwort bleibt mitten im Text hängen: Zeitüberschreitung statt endlosem Laden', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { ftOffSearch } = load(async (url, { signal }) => {
    const hang = () => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('abort'))));
    return { ok: true, status: 200, headers: { get: () => null }, text: hang, json: hang };
  });
  let done = null;
  ftOffSearch('skyr').then(r => { done = r; });
  for (let i = 0; i < 20 && !done; i++){ await new Promise(r => setImmediate(r)); t.mock.timers.tick(8000); }
  await new Promise(r => setImmediate(r));
  assert.equal(done && done.reason, 'unreachable');
});
test('unbekannter Barcode (404) gilt als nicht gefunden, ohne zweiten Versuch', async () => {
  let calls = 0;
  const { ftOffByBarcode } = load(async () => { calls++; return reply({ status: 0 }, 404); });
  assert.deepEqual(await ftOffByBarcode('123'), { ok: false, reason: 'notFound' });
  assert.equal(calls, 1);
});
test('erster Server antwortet nicht: der zweite liefert, ohne die Zeitüberschreitung abzuwarten', async () => {
  const { ftOffSearch } = load(url => (isSal(url) ? new Promise(() => {}) : Promise.resolve(reply({ products: [hit('9', 'Arla')] }))));
  assert.deepEqual((await ftOffSearch('skyr')).results.map(f => f.id), ['off_9']);
});
