'use strict';
// Server für Mahlzeiten per Foto und Text (worker/index.mjs) gegen eine echte SQLite-Datenbank und ein nachgestelltes Modell.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

let W;
before(async () => { W = await import('../worker/index.mjs'); });
const NOW = Date.UTC(2026, 11, 29, 12);
const JPEG = '/9j/4AAQSkZJRgABAQ==';
const ENTRY = { name: 'Nudeln', amountG: 300, kcal: 450, p: 15, c: 80, f: 7 };
const answer = (over = {}) => ({ stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 2000 },
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ entries: [ENTRY] }) }], ...over });

function makeEnv(run = async () => answer()){
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '../worker/schema.sql'), 'utf8'));
  const env = { calls: [], db, AI: { run: (...a) => { env.calls.push(a); return run(...a); } }, DB: { prepare: sql => ({ bind: (...v) => ({
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...v).changes) } }),
    first: async () => db.prepare(sql).get(...v) || null,
  }) }) } };
  return env;
}
const post = (p, body, headers = {}) => new Request('https://x.test' + p, { method: 'POST', body, headers });
async function call(env, req, now = NOW){ const r = await W.handle(req, env, now); return { status: r.status, body: await r.json() }; }
async function newKey(){ return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']); }
async function addCode(env, code = 'ABCDE23456', expires = NOW + 1000){
  env.db.prepare('INSERT INTO pair_codes (hash, expires) VALUES (?, ?)').run(await W.sha256(code), expires);
}
async function pairReq(key, code){
  return post('/pair', JSON.stringify({ code, publicKey: await crypto.subtle.exportKey('jwk', key.publicKey) }));
}
async function paired(run){
  const env = makeEnv(run), key = await newKey();
  await addCode(env);
  const { body } = await call(env, await pairReq(key, 'abcde-23456'));
  return { env, key, id: body.deviceId };
}
let n = 0;
async function signed(d, p, data = {}, { time = NOW, nonce = 'nonce-' + String(++n).padStart(20, '0'), key = d.key, sent } = {}){
  const body = JSON.stringify(data);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey,
    new TextEncoder().encode([p, time, nonce, await W.sha256(body)].join('\n')));
  return post(p, sent || body, { 'x-device': d.id, 'x-time': String(time), 'x-nonce': nonce, 'x-signature': Buffer.from(sig).toString('base64') });
}

test('Analyse: Ergebnis, feste Vorgaben und echte Kosten', async () => {
  const d = await paired();
  const r = await call(d.env, await signed(d, '/analyze', { image: JPEG, hint: 'viel Öl', model: 'anderes', max_tokens: 99999 }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.entries, [ENTRY]);
  assert.deepEqual(r.body.usage, { photosToday: 1, photosPerDay: 10, textsToday: 0, textsPerDay: 20, monthUsd: 0.026, monthLimitUsd: 5 });
  const [model, input, opts] = d.env.calls[0];
  assert.equal(model, 'anthropic/claude-sonnet-5.6');
  assert.equal(input.max_tokens, 6000);
  assert.match(input.messages[0].content[1].text, /viel Öl/);
  assert.equal(opts.gateway.collectLog, false);
});
test('Fremde, gefälschte und veraltete Anfragen kosten nichts', async () => {
  const d = await paired();
  const data = { image: JPEG };
  const reqs = [
    post('/analyze', JSON.stringify(data)),
    await signed({ ...d, id: 'gibt-es-nicht' }, '/analyze', data),
    await signed(d, '/analyze', data, { key: await newKey() }),
    await signed(d, '/analyze', data, { sent: JSON.stringify({ image: JPEG + 'AAAA' }) }),
    await signed(d, '/analyze', data, { time: NOW - 6 * 60_000 }),
    await signed(d, '/analyze', data, { time: 'NaN' }),
  ];
  for (const req of reqs) assert.equal((await call(d.env, req)).status, 401);
  const status = await signed(d, '/status', data); // Unterschrift gilt nur für ihren Pfad
  assert.equal((await call(d.env, new Request('https://x.test/analyze', status))).status, 401);
  assert.equal(d.env.calls.length, 0);
});
test('Wiederholte Anfrage wird abgewiesen', async () => {
  const d = await paired();
  const opt = { nonce: 'immer-dieselbe-nonce' };
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }, opt))).status, 200);
  assert.deepEqual(await call(d.env, await signed(d, '/analyze', { image: JPEG }, opt)), { status: 409, body: { error: 'replay' } });
  assert.equal(d.env.calls.length, 1);
});
test('Einmalcode: nur einmal, nicht abgelaufen, nicht geraten', async () => {
  const env = makeEnv(), key = await newKey();
  await addCode(env); await addCode(env, 'ALT', NOW - 1);
  assert.equal((await call(env, await pairReq(key, 'FALSCH'))).status, 403);
  assert.equal((await call(env, await pairReq(key, 'ALT'))).status, 403);
  assert.equal((await call(env, post('/pair', JSON.stringify({ code: 'ABCDE23456', publicKey: { x: 'a' } })))).status, 400);
  assert.equal((await call(env, await pairReq(key, 'ABCDE23456'))).status, 200);
  assert.equal((await call(env, await pairReq(key, 'ABCDE23456'))).status, 403);
});
test('Tageslimit, auch bei gleichzeitigen Anfragen, und Rücksetzung am nächsten Tag', async () => {
  const d = await paired();
  const all = await Promise.all(Array.from({ length: 13 }, async () => call(d.env, await signed(d, '/analyze', { image: JPEG }))));
  assert.equal(all.filter(r => r.status === 200).length, 10);
  assert.equal(all.filter(r => r.body.error === 'daily_limit').length, 3);
  assert.equal(d.env.calls.length, 10);
  const next = NOW + 86_400_000;
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }, { time: next }), next)).status, 200);
});
test('Monatslimit sperrt vor dem Aufruf', async () => {
  const d = await paired();
  const add = cost => d.env.db.prepare("INSERT INTO requests VALUES (?, '2026-12-01', '2026-12', ?, 'done', 'photo')").run('r' + cost, cost);
  add(W.MONTHLY_MICRO_USD - W.reserveMicroUsd('photo'));
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }))).status, 200);
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }))).body.error, 'monthly_limit');
  assert.equal(d.env.calls.length, 1);
});
test('Fehler: abgelehnt kostet nichts, unklar bleibt reserviert', async () => {
  const boom = (message, status) => async () => { throw Object.assign(new Error(message), { status }); };
  for (const [run, error, cost] of [
    [boom('2052: Insufficient unified billing balance', 402), 'no_credit', 0],
    [boom('2045: Spend limit exceeded', 429), 'busy', 0],
    [boom('timeout'), 'model_error', 0.08],
    [async () => answer({ stop_reason: 'max_tokens' }), 'model_error', 0.026],
    [async () => answer({ stop_reason: 'schema_enforcement_failed' }), 'model_error', 0.026],
    [async () => answer({ content: [{ type: 'text', text: '{"entr' }] }), 'model_error', 0.026],
    [async () => answer({ content: [{ type: 'text', text: '{"entries":[]}' }] }), 'no_food', 0.026],
    [async () => answer({ usage: undefined }), undefined, 0.08],
  ]){
    const d = await paired(run);
    assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }))).body.error, error);
    assert.equal((await call(d.env, await signed(d, '/status'))).body.usage.monthUsd, cost, error);
  }
});
test('Nur JPEG, begrenzte Größe, unbekannte Wege', async () => {
  const d = await paired();
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: 'iVBORw0KGgo=' }))).body.error, 'bad_image');
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG + 'A'.repeat(900_000) }))).status, 413);
  assert.equal((await call(d.env, post('/geheim', '{}'))).status, 404);
  assert.equal(d.env.calls.length, 0);
});
test('Getrenntes Gerät ist gesperrt', async () => {
  const d = await paired();
  assert.equal((await call(d.env, await signed(d, '/unpair'))).status, 200);
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }))).status, 401);
});
const TEXT = { text: 'gestern Abend Nudeln', date: '2026-12-29', meal: 'lunch' };
test('Text: Tag und Mahlzeit gehen ans Modell, eigenes Tageslimit, gemeinsames Monatslimit', async () => {
  const d = await paired();
  const all = await Promise.all(Array.from({ length: 22 }, async () => call(d.env, await signed(d, '/text', TEXT))));
  assert.equal(all.filter(r => r.status === 200).length, 20);
  assert.equal(all.filter(r => r.body.error === 'daily_limit').length, 2);
  const [model, input] = d.env.calls[0];
  assert.equal(model, 'anthropic/claude-sonnet-5.6');
  assert.match(input.messages[0].content[0].text, /Heute ist Dienstag, 2026-12-29\. Angezeigter Tag: 2026-12-29\. Vorgewählte Mahlzeit: lunch\.[^]*gestern Abend Nudeln/);
  assert.ok(input.output_config.format.schema.properties.entries.items.required.includes('meal'));
  assert.equal((await call(d.env, await signed(d, '/analyze', { image: JPEG }))).status, 200); // Fotos zählen getrennt
  d.env.db.prepare("INSERT INTO requests VALUES ('viel', '2026-12-01', '2026-12', 4400000, 'done', 'photo')").run();
  assert.equal((await call(d.env, await signed(d, '/text', TEXT))).status, 429);
});
test('Text: leer, zu lang oder ohne Mahlzeit kostet nichts, abgeschnittene Antwort wird erklärt', async () => {
  const d = await paired(async () => answer({ stop_reason: 'max_tokens' }));
  for (const [data, status] of [[{ ...TEXT, text: ' ' }, 400], [{ ...TEXT, meal: 'x' }, 400], [{ ...TEXT, date: 'morgen' }, 400], [{ ...TEXT, text: 'a'.repeat(3001) }, 413]]){
    assert.equal((await call(d.env, await signed(d, '/text', data))).status, status);
  }
  assert.equal(d.env.calls.length, 0);
  assert.equal((await call(d.env, await signed(d, '/text', TEXT))).body.error, 'text_too_long');
});
test('Haiku nur auf ausdrücklichen Wunsch und mit eigenem Preis', async () => {
  const d = await paired();
  const r = await call(d.env, await signed(d, '/analyze', { image: JPEG, model: 'haiku' }));
  assert.equal(d.env.calls[0][0], 'anthropic/claude-haiku-5.5');
  assert.equal(r.body.usage.monthUsd, 0.0013);
});
test('Tageswechsel nach deutscher Zeit', () => {
  assert.equal(W.berlinDay(Date.UTC(2026, 11, 31, 22, 59)), '2026-12-31');
  assert.equal(W.berlinDay(Date.UTC(2026, 11, 31, 23, 1)), '2027-01-01');
});
