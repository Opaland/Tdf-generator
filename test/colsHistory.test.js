'use strict';
// Fiches de cols et frise 1903 → aujourd'hui (story 41.8, issue #643) :
// index des cols et côtes des itinéraires curés, en lecture seule.

const fs = require('fs');
const crypto = require('crypto');
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');

const T = (label, km, kind, extra = {}) => ({ label, km, kind, ...extra });

const ED = {
  1962: { stages: {
    '10': { towns: [
      T('Pau', 0, 'ville', { lat: 43.29, lon: -0.37 }),
      T('Col du Tourmalet', 80, 'col', { note: '2115 m imprimés ; 1re cat.', lat: 42.9086, lon: 0.1453 }),
      T("Col d'Aspin", 110, 'col', { note: '1489 m imprimés ; aucun km imprimé (graduation 110) ; non placé', confidence: 'non-place' }),
    ] },
  } },
  1963: { stages: {
    '10': { towns: [
      T('Col du Tourmalet', 120, 'col', { note: '2114 m imprimés ; 1re cat. ; km de la graduation', lat: 42.9087, lon: 0.1452 }),
      T('Côte de Collat', 145.5, 'côte', { note: '1008 m imprimés', lat: 45.24, lon: 3.61, geocodeAs: 'Collat' }),
    ] },
    '2': { towns: [T('COL DU TOURMALET', 5, 'col', { lat: 42.9, lon: 0.14 })] },
  } },
  1970: { stages: {
    '4': { towns: [
      // homonyme éloigné : fiche séparée
      T('Côte de Collat', 12, 'côte', { lat: 44.0, lon: 1.0 }),
      T('Lyon', 40, 'ville', { lat: 45.76, lon: 4.83 }),
    ] },
  } },
  '2022-femmes': { stages: { '1': { towns: [T('Col X', 1, 'col', { lat: 1, lon: 1 })] } } },
};

test('cols et côtes regroupés par nom (accents, casse) et position ; villes exclues', () => {
  const idx = ep.colsIndex(ED);
  assert.deepStrictEqual(idx.cols.map((c) => [c.id, c.name, c.passages.length]), [
    ['col-du-tourmalet', 'Col du Tourmalet', 3],
    ['col-d-aspin', "Col d'Aspin", 1],
    ['cote-de-collat', 'Côte de Collat', 1],
    ['cote-de-collat-2', 'Côte de Collat', 1],
  ]);
});

test('passages : année, étape, km, km imprimé, altitude et catégorie imprimées', () => {
  const t = ep.colsIndex(ED).cols[0];
  assert.deepStrictEqual(t.passages, [
    { year: 1962, stage: '10', km: 80, km_printed: true, altitude_m: 2115, category: '1' },
    { year: 1963, stage: '2', km: 5, km_printed: true, altitude_m: null, category: null },
    { year: 1963, stage: '10', km: 120, km_printed: false, altitude_m: 2114, category: '1' },
  ]);
  assert.deepStrictEqual([t.lat, t.lon], [42.9086, 0.1453]);
  assert.strictEqual(t.kind, 'col');
});

test('non placé : passage gardé, sans position ; côte au village : pas de position propre', () => {
  const [, aspin, collat] = ep.colsIndex(ED).cols;
  assert.strictEqual(aspin.lat, undefined);
  assert.strictEqual(aspin.passages[0].km_printed, false);
  assert.strictEqual(collat.lat, undefined);
  assert.strictEqual(collat.at_village, true);
});

test('frise : années curées, intervalle 1903 → dernière édition curée, années sans Tour', () => {
  const idx = ep.colsIndex(ED);
  assert.deepStrictEqual(idx.years, [1962, 1963, 1970]);
  assert.strictEqual(idx.first, 1903);
  assert.strictEqual(idx.last, 1970);
  assert.deepStrictEqual(idx.no_tour, [1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946]);
});

test('identifiant stable : minuscules ASCII, homonymes numérotés dans l’ordre d’apparition', () => {
  assert.strictEqual(ep.colSlug("Côte d'Œuilly — Saint-Étienne"), 'cote-d-oeuilly-saint-etienne');
  assert.strictEqual(ep.colSlug('???'), 'col');
});

test('données réelles : lues sans être réécrites, chaque passage pointe une étape curée', () => {
  const before = crypto.createHash('sha256').update(fs.readFileSync(ep.DATA_FILE)).digest('hex');
  const idx = ep.colsIndex();
  const after = crypto.createHash('sha256').update(fs.readFileSync(ep.DATA_FILE)).digest('hex');
  assert.strictEqual(after, before);
  assert.ok(idx.cols.length > 100);
  const ids = new Set(idx.cols.map((c) => c.id));
  assert.strictEqual(ids.size, idx.cols.length, 'identifiants uniques');
  const eds = ep.readEditions();
  for (const c of idx.cols.slice(0, 50)) {
    for (const p of c.passages) assert.ok(eds[String(p.year)].stages[p.stage], `${c.id} ${p.year}/${p.stage}`);
  }
  assert.ok(idx.cols.some((c) => /galibier/i.test(c.name)));
});
