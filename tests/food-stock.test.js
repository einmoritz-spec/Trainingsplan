'use strict';
// Essenstracker → Vorrat: welches Essen gemeldet wird, und in welche Zutaten es zerfällt.
// Die Regeln zum Abziehen selbst liegen in der Vorrat-App (Bonteiler, eat.js) und sind dort getestet.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadFunctions } = require('./extract.js');

const FOODS = {
  b_skyr: { id: 'b_skyr', name: 'Skyr' },
  b_ei: { id: 'b_ei', name: 'Ei (Huhn)', piece: { label: '1 Ei', g: 58 } },
  off_4001: { id: 'off_4001', name: 'Skyr', brand: 'Arla', pack: '400 g' },
  c_1: { id: 'c_1', name: 'Mein Quark', barcode: '4002' },
  c_pizza: { id: 'c_pizza', name: 'Pizza', recipe: { items: [{ sourceFoodId: 'b_skyr', amountG: 100 }, { sourceFoodId: 'c_teig', amountG: 300 }], cookedG: 200 } },
  c_teig: { id: 'c_teig', name: 'Teig', recipe: { items: [{ sourceFoodId: 'b_ei', amountG: 58 }, { sourceFoodId: 'b_mehl', amountG: 242 }] } },
  c_kreis: { id: 'c_kreis', name: 'Kreis', recipe: { items: [{ sourceFoodId: 'c_kreis', amountG: 100 }] } },
};
Object.assign(globalThis, {
  FT_MEAL_KEYS: ['breakfast', 'lunch', 'dinner', 'snacks'], FT_STOCK_DAYS: 60,
  ftGetFoodById: id => FOODS[id] || null,
});
Object.assign(globalThis, loadFunctions('15a-food-core.js', ['ftFmtDate', 'ftParseISO', 'ftAddDays', 'ftNormalizeOFF', 'ftOffBrand', 'ftRound1']));
Object.assign(globalThis, loadFunctions('15c-food-add.js', ['ftRecipeRawG', 'ftRecipeTotalG']));
const { ftStockItems, ftStockMeal, ftStockDue } = loadFunctions('15i-food-stock.js', ['ftStockItems', 'ftStockMeal', 'ftStockDue']);
Object.assign(globalThis, { ftStockItems, ftStockMeal });

const at = (iso, time = '12:00') => new Date(`${iso}T${time}:00`).getTime();
const entry = (id, ts, x = {}) => ({ id, name: 'Skyr', sourceFoodId: 'b_skyr', amountG: 200, ts, ...x });
const items = e => ftStockMeal(e, '2026-12-31').items.map(i => [i.food.id, Math.round(i.grams)]);
let state;
beforeEach(() => { state = { on: true, since: at('2026-12-31', '10:00'), days: {} }; });
const due = (days, today = '2026-12-31') => ftStockDue(days, state, today).map(e => e.id);

test('Es zählt der Schalter in dem Moment, in dem das Essen eingetragen wird', () => {
  const days = { '2026-12-31': { lunch: [entry('vorher', at('2026-12-31', '09:00')), entry('nachher', at('2026-12-31', '11:00'))] } };
  assert.deepEqual(due(days), ['nachher']);
  state.on = false;
  assert.deepEqual(due(days), []);
});
test('Schon Gebuchtes wird auch bei ausgeschaltetem Schalter weiter verfolgt', () => {
  state = { on: false, since: 0, days: { alt: { sig: 'x', rows: [] } } };
  assert.deepEqual(due({ '2026-12-30': { dinner: [entry('alt', 1), entry('neu', at('2026-12-31'))] } }), ['alt']);
});
test('Für morgen Vorausgefülltes zählt erst, wenn der Tag da ist', () => {
  // vor dem Einschalten angelegt: am Tag selbst ist der Schalter an
  const days = { '2027-01-01': { breakfast: [entry('auto', at('2026-12-31', '08:00'))] } };
  assert.deepEqual(due(days), []);
  assert.deepEqual(due(days, '2027-01-01'), ['auto']);
});
test('Nach 60 Tagen bleibt alles, wie es ist', () => {
  state.days.alt = { sig: 'x', rows: [] };
  assert.deepEqual(due({ '2026-10-31': { lunch: [entry('alt', 1)] } }), []);
  assert.deepEqual(due({ '2026-11-01': { lunch: [entry('alt', 1)] } }), ['alt']);
});
test('Von Hand, per Foto oder Text Eingetragenes wird nicht gemeldet', () => {
  assert.deepEqual(due({ '2026-12-31': { lunch: [{ id: 'm', kind: 'manual', name: 'Pizza', kcal: 900, ts: at('2026-12-31') }] } }), []);
});
test('Lebensmittel mit Barcode, Stückgewicht und Packungsgröße', () => {
  const food = id => ftStockMeal(entry('e', 1, { sourceFoodId: id }), '2026-12-31').items[0].food;
  assert.deepEqual(food('off_4001'), { id: 'off_4001', name: 'Skyr', brand: 'Arla', barcode: undefined, pieceG: undefined, pack: '400 g' });
  assert.deepEqual(food('c_1').barcode, '4002');
  assert.deepEqual(food('b_ei').pieceG, 58);
  assert.deepEqual(food('b_weg').name, 'Skyr', 'gelöschtes Lebensmittel: der Name vom Eintrag');
});
test('Gespeicherte Mahlzeit: jede Zutat passend zur Portion', () => {
  const group = { id: 'g', kind: 'mealGroup', portion: 0.5, items: [{ sourceFoodId: 'b_skyr', amountG: 200 }, { sourceFoodId: 'b_ei', amountG: 58 }] };
  assert.deepEqual(items(group), [['b_skyr', 100], ['b_ei', 29]]);
  assert.notEqual(ftStockMeal(group, 'x').sig, ftStockMeal({ ...group, portion: 1 }, 'x').sig);
});
test('Rezept: Zutaten nach Gewicht des fertigen Gerichts, auch verschachtelt, ohne Endlosschleife', () => {
  assert.deepEqual(items(entry('e', 1, { sourceFoodId: 'c_pizza', amountG: 100 })), [['b_skyr', 50], ['b_ei', 29], ['b_mehl', 121]]);
  assert.deepEqual(items(entry('e', 1, { sourceFoodId: 'c_kreis', amountG: 100 })), []);
});
test('Ein später geändertes Rezept ändert alte Einträge nicht', () => {
  const e = entry('e', 1, { sourceFoodId: 'c_pizza', amountG: 100 }), sig = ftStockMeal(e, 'x').sig;
  const was = FOODS.c_pizza.recipe;
  FOODS.c_pizza.recipe = { items: [{ sourceFoodId: 'b_ei', amountG: 58 }] };
  assert.equal(ftStockMeal(e, 'x').sig, sig);
  FOODS.c_pizza.recipe = was;
});
test('Barcode-Scan übernimmt die Packungsgröße', () => {
  const off = x => ftNormalizeOFF({ product_name: 'Skyr', nutriments: { 'energy-kcal_100g': 62 }, ...x }, '4001').pack;
  assert.equal(off({ quantity: '400 g' }), '400 g');
  assert.equal(off({ product_quantity: 400, product_quantity_unit: 'g' }), '400 g');
  assert.equal(off({}), undefined);
});
