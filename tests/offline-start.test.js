// Offline-Start: führt das echte sw.js mit nachgebautem Cache/Netz aus.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = 'https://example.test/app/';
const abs = (r) => new URL(typeof r === 'string' ? r : r.url, BASE).href;

function loadSw(net, { onLine = true } = {}){
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return { match: async (r) => m.get(abs(r)), put: async (r, res) => { m.set(abs(r), res); } };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (k) => stores.delete(k),
    match: async (r) => { for (const m of stores.values()) if (m.has(abs(r))) return m.get(abs(r)); }
  };
  const handlers = {};
  const state = { skipped: false };
  const self = {
    location: new URL('sw.js', BASE), navigator: { onLine }, registration: { scope: BASE },
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting: async () => { state.skipped = true; }, clients: { claim: async () => {} }
  };
  const ctx = vm.createContext({
    self, caches, URL, AbortSignal, Date, Promise, console: { warn(){} }, setTimeout, clearTimeout,
    Request: class { constructor(u){ this.url = abs(u); } },
    Response, fetch: (r) => net(abs(r))
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), ctx);
  const run = async (type, extra = {}) => {
    const waits = []; let answer;
    handlers[type]({ ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; } });
    if (type === 'fetch') return answer;
    await Promise.all(waits);
  };
  return { stores, state, run, current: vm.runInContext('CACHE_NAME', ctx) };
}
const ok = (body) => { const r = new Response(body); Object.defineProperty(r, 'type', { value: 'basic' }); return r; };
const page = { request: { method: 'GET', mode: 'navigate', url: BASE + '?shortcut=training' } };
const hang = () => new Promise(() => {});

test('Installation mit fehlender Kern-Datei schlägt fehl, alter Cache bleibt', async () => {
  const sw = loadSw(async (u) => u.endsWith('js/02-state-theme.js') ? new Response('', { status: 503 }) : ok(u));
  sw.stores.set('trainingsplan-cache-alt', new Map([[BASE + 'index.html', ok('alt')]]));
  await assert.rejects(sw.run('install'));
  assert.equal(sw.state.skipped, false);
  assert.ok(sw.stores.has('trainingsplan-cache-alt'));
});

test('Ein 404 blockiert die Installation nicht', async () => {
  const sw = loadSw(async (u) => u.endsWith('js/22-gyms.js') ? new Response('', { status: 404 }) : ok(u));
  await sw.run('install');
  assert.equal(sw.state.skipped, true);
});

test('Alter Cache wird erst gelöscht, wenn alle Bilder da sind', async () => {
  let imagesOk = false;
  const sw = loadSw(async (u) => { if (u.endsWith('.webp') && !imagesOk) throw new Error('Netz weg'); return ok(u); });
  sw.stores.set('trainingsplan-cache-alt', new Map());
  await sw.run('install');
  await sw.run('activate');
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.ok(sw.stores.has('trainingsplan-cache-alt'));
  imagesOk = true;
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.ok(!sw.stores.has('trainingsplan-cache-alt'));
  assert.ok(sw.stores.has(sw.current));
});

test('Hängendes, fehlendes und kaputtes Netz: gespeicherte Startseite', async () => {
  for (const broken of [hang, async () => { throw new Error('offline'); }, async () => new Response('', { status: 503 })]){
    let net = async (u) => ok(u);
    const sw = loadSw((u) => net(u));
    await sw.run('install');
    net = broken;
    const res = await sw.run('fetch', page);
    assert.equal(await res.text(), BASE + 'index.html');
  }
});

test('Mit Netz kommt der frische Stand', async () => {
  let v = 'alt';
  const sw = loadSw(async () => ok(v));
  await sw.run('install');
  v = 'neu';
  assert.equal(await (await sw.run('fetch', page)).text(), 'neu');
});
