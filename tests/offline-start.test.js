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
    return { match: async (r) => copy(m.get(abs(r))), put: async (r, res) => { m.set(abs(r), res); } };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (k) => stores.delete(k),
    match: async (r) => { for (const m of stores.values()) if (m.has(abs(r))) return copy(m.get(abs(r))); }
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
    Response, crypto, Uint8Array, fetch: (r) => net(abs(r))
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), ctx);
  const run = async (type, extra = {}) => {
    const waits = []; let answer;
    handlers[type]({ ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; } });
    if (type === 'fetch') return answer;
    await Promise.all(waits);
  };
  return { stores, open, state, run, registration: self.registration, current: vm.runInContext('CACHE_NAME', ctx), hashes: vm.runInContext('FILE_HASHES', ctx) };
}
// Der Browser-Cache liefert bei jedem match() eine neue, lesbare Antwort
const copy = (res) => res && ok(res.clone().body);
const ok = (body) => { const r = new Response(body); Object.defineProperty(r, 'type', { value: 'basic' }); return r; };
const file = (u) => fs.readFileSync(path.join(__dirname, '..', u === BASE ? 'index.html' : u.slice(BASE.length)));
const START = file(BASE).toString();
const page = { request: { method: 'GET', mode: 'navigate', url: BASE + '?shortcut=training' } };
const hang = () => new Promise(() => {});

test('Installation mit fehlender Kern-Datei schlägt fehl, alter Cache bleibt', async () => {
  const sw = loadSw(async (u) => u.endsWith('js/02-state-theme.js') ? new Response('', { status: 503 }) : ok(file(u)));
  sw.stores.set('trainingsplan-cache-alt', new Map([[BASE + 'index.html', ok('alt')]]));
  await assert.rejects(sw.run('install'));
  assert.equal(sw.state.skipped, false);
  assert.ok(sw.stores.has('trainingsplan-cache-alt'));
});

test('Ein 404 blockiert die Installation nicht', async () => {
  const sw = loadSw(async (u) => u.endsWith('js/22-gyms.js') ? new Response('', { status: 404 }) : ok(file(u)));
  await sw.run('install');
  assert.equal(sw.state.skipped, true);
});

test('Alter Cache wird erst gelöscht, wenn alle Bilder da sind', async () => {
  let imagesOk = false;
  const sw = loadSw(async (u) => { if (u.endsWith('.webp') && !imagesOk) throw new Error('Netz weg'); return ok(file(u)); });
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
    let net = async (u) => ok(file(u));
    const sw = loadSw((u) => net(u));
    await sw.run('install');
    net = broken;
    const res = await sw.run('fetch', page);
    assert.equal(await res.text(), START);
  }
});

test('Start kommt sofort aus dem Speicher, ohne das Netz zu fragen', async () => {
  let calls = 0;
  const sw = loadSw(async (u) => { calls++; return ok(file(u)); });
  await sw.run('install');
  calls = 0;
  assert.equal(await (await sw.run('fetch', page)).text(), START);
  assert.equal(await (await sw.run('fetch', { request: { method: 'GET', url: BASE + 'js/07-home.js' } })).text(), file(BASE + 'js/07-home.js').toString());
  assert.equal(calls, 0);
});

test('Update lädt nur geänderte Dateien, auch aus dem Cache der Vorversion', async () => {
  const loaded = [];
  const sw = loadSw(async (u) => { loaded.push(u); return ok(file(u)); });
  const old = new Map();
  for (const f of Object.keys(sw.hashes)) old.set(abs(f), ok(file(abs(f))));
  old.set(BASE + 'css/soft.css', ok('alte Fassung'));
  sw.stores.set('trainingsplan-cache-v220', old);
  await sw.run('install');
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.deepEqual(loaded, [BASE + 'css/soft.css']);
  assert.deepEqual([...sw.stores.keys()], [sw.current]);
  assert.equal(sw.stores.get(sw.current).size, Object.keys(sw.hashes).length);
});

test('Noch alte Dateien direkt nach dem Veröffentlichen: nichts davon speichern, später erneut', async () => {
  let stale = true;
  const sw = loadSw(async (u) => ok(stale && u.endsWith('js/05-calendar.js') ? 'alter Stand' : file(u)));
  sw.stores.set('trainingsplan-cache-alt', new Map([[BASE + 'index.html', ok('alt')]]));
  await assert.rejects(sw.run('install'));
  assert.equal(sw.state.skipped, false);
  assert.ok(!sw.stores.get(sw.current).has(BASE + 'js/05-calendar.js'));
  stale = false;
  await sw.run('install');
  assert.equal(sw.state.skipped, true);
  assert.ok(sw.stores.get(sw.current).has(BASE + 'js/05-calendar.js'));
});

test('Aufräumen lässt die Speicher anderer Apps unter derselben Adresse in Ruhe', async () => {
  const net = async (u) => ok(file(u));
  const sw = loadSw(net);
  for (const name of ['bonteiler-1', 'bonteiler-ocr-1', 'share-inbox', 'trainingsplan-cache-alt']) await (await sw.open(name)).put('x', ok('x'));
  await sw.run('install');
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.deepStrictEqual([...sw.stores.keys()].sort(), ['bonteiler-1', 'bonteiler-ocr-1', 'share-inbox', sw.current].sort());
});

test('Aufräumen löscht den Speicher einer wartenden neueren Fassung nicht', async () => {
  const sw = loadSw(async (u) => ok(file(u)));
  await sw.run('install');
  await sw.open('trainingsplan-cache-neuer');
  sw.registration.waiting = {};
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.ok(sw.stores.has('trainingsplan-cache-neuer'));
});

test('Lücken bei Kern-Dateien werden nachgeladen', async () => {
  const sw = loadSw(async (u) => ok(file(u)));
  await sw.run('install');
  sw.stores.get(sw.current).delete(BASE + 'js/07-home.js');
  await sw.run('message', { data: { type: 'cache-images' } });
  assert.ok(sw.stores.get(sw.current).has(BASE + 'js/07-home.js'));
});

test('Pausentimer hält eine neue Fassung nach Abbruch oder „Aktualisieren“ nicht auf', { timeout: 5000 }, async () => {
  for (const type of ['rest-cancel', 'release']){
    const sw = loadSw(hang);
    const rest = sw.run('message', { data: { type: 'rest-start', endTime: Date.now() + 60000 } });
    await sw.run('message', { data: { type } });
    await rest;
  }
});

test('Service Worker meldet dieselbe Version wie die Seite', async () => {
  const sw = loadSw(hang);
  let version;
  await sw.run('message', { data: { type: 'version' }, ports: [{ postMessage: (v) => { version = v; } }] });
  assert.equal(version, file(BASE + 'js/04-utils.js').toString().match(/const BUILD_STAMP = '([^']*)'/)[1]);
});
