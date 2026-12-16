'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadFunctions } = require('./extract.js');

const { cardioEstimate } = loadFunctions('04b-cardio.js', ['cardioEstimate', 'cardioMetProfile']);
const body = { weightKg: 80, heightCm: 180, sex: 'male' };
const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual} (erwartet ${expected} ± ${tol})`);

test('Laufband Gehen 5 km/h: Strecke aus Tempo, MET nahe Compendium (~3,5–4), ~110 Schritte/min', () => {
  const m = cardioEstimate('laufband', { speed: 5 }, 1800, body);
  near(m.distanceKm, 2.5, 1e-9, 'Strecke');
  near(m.met, 3.8, 0.4, 'MET');
  const cadence = m.steps / 30;
  assert.ok(cadence > 100 && cadence < 125, `Schrittfrequenz ${cadence}`);
});

test('Laufband zügig 7 km/h: LCDA statt ACSM (Compendium ~6–7 MET)', () => {
  const m = cardioEstimate('laufband', { speed: 7 }, 600, body);
  near(m.met, 6.3, 0.7, 'MET');
});

test('Laufband Neigung erhöht den Verbrauch', () => {
  const flat = cardioEstimate('laufband', { speed: 5, incline: 0 }, 1800, body);
  const hill = cardioEstimate('laufband', { speed: 5, incline: 10 }, 1800, body);
  assert.ok(hill.kcal > flat.kcal * 1.5, `${hill.kcal} vs ${flat.kcal}`);
});

test('Laufband Laufen 10 km/h: ACSM (~10,5 MET), Schrittfrequenz ~155–165', () => {
  const m = cardioEstimate('laufband', { speed: 10 }, 3600, body);
  near(m.met, 10.5, 0.4, 'MET');
  near(m.kcal, m.met * 3.5 * 80 / 200 * 60, 1e-6, 'kcal');
  const cadence = m.steps / 60;
  assert.ok(cadence > 150 && cadence < 170, `Schrittfrequenz ${cadence}`);
});

test('Schritte: kleinere Person macht mehr Schritte auf derselben Strecke', () => {
  const tall = cardioEstimate('laufband', { speed: 5 }, 1800, { ...body, heightCm: 195 });
  const short = cardioEstimate('laufband', { speed: 5 }, 1800, { ...body, heightCm: 160 });
  assert.ok(short.steps > tall.steps);
});

test('Rudern 2:00/500 m ≈ 203 W (Concept2)', () => {
  const m = cardioEstimate('rudern', { distance: 2000 }, 480, body);
  near(m.watts, 203, 2, 'Watt');
  near(m.pace500, 120, 1e-9, 'Pace');
});

test('Fahrrad ohne Strecke: Compendium allgemein 6,8 MET; RPE verschiebt', () => {
  assert.strictEqual(cardioEstimate('fahrrad', {}, 1800, body).met, 6.8);
  const easy = cardioEstimate('fahrrad', {}, 1800, { ...body, rpe: 6 });
  const hard = cardioEstimate('fahrrad', {}, 1800, { ...body, rpe: 10 });
  assert.strictEqual(easy.met, 5.8);
  assert.strictEqual(hard.met, 10.3);
});

test('Fahrrad 25 km/h → plausible Leistung (~100 W) und ~6 MET', () => {
  const m = cardioEstimate('fahrrad', { distance: 12500 }, 1800, body);
  near(m.watts, 105, 20, 'Watt');
  near(m.met, 6.2, 0.8, 'MET');
});

test('Stairmaster: ~60 Stufen/min liegt beim Compendium-Wert 9,3 MET; Höhenmeter = Stufen × 0,2 m', () => {
  const m = cardioEstimate('stairmaster', { steps: 1200 }, 1200, body);
  near(m.met, 9.3, 0.3, 'MET');
  assert.strictEqual(m.climbM, 240);
});

test('Stairmaster Level → Stufen/min (Level 1 ≈ 24, Level 20 ≈ 162)', () => {
  near(cardioEstimate('stairmaster', { speed: 1 }, 60, body).steps, 24, 0.01, 'Level 1');
  near(cardioEstimate('stairmaster', { speed: 20 }, 60, body).steps, 162, 0.01, 'Level 20');
});

test('Crosstrainer: Schritte + geschätzte Strecke, kcal ohne Körpergewicht = null', () => {
  const m = cardioEstimate('stepper', {}, 1800, { heightCm: 180 });
  assert.ok(m.steps > 3000 && m.steps < 4800);
  assert.strictEqual(m.distanceSource, 'estimated');
  assert.ok(m.distanceKm > 1.5 && m.distanceKm < 4);
  assert.strictEqual(m.kcal, null);
});

test('Keine Dauer → keine Werte', () => {
  const m = cardioEstimate('laufband', { speed: 10 }, 0, body);
  assert.strictEqual(m.distanceKm, null);
  assert.strictEqual(m.kcal, null);
});
