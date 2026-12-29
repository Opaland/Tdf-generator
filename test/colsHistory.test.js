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
    ['col-tourmalet', 'Col du Tourmalet', 3],
    ['col-aspin', "Col d'Aspin", 1],
    ['cote-collat-452-36', 'Côte de Collat', 1],
    ['cote-collat-440-10', 'Côte de Collat', 1],
  ]);
});

test('passages : année, étape, km, km imprimé, altitude et catégorie imprimées', () => {
  const t = ep.colsIndex(ED).cols[0];
  assert.deepStrictEqual(t.passages, [
    { year: 1962, stage: '10', km: 80, km_printed: true, altitude_m: 2115, category: '1' },
    // Dernier point de l'étape : c'en est aussi l'arrivée (#1094).
    { year: 1963, stage: '2', km: 5, km_printed: true, altitude_m: null, category: null, arrivee: true },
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

test('identifiant : minuscules ASCII', () => {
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
  for (const c of idx.cols) {
    for (const p of c.passages) assert.ok(eds[String(p.year)].stages[p.stage], `${c.id} ${p.year}/${p.stage}`);
  }
  assert.ok(idx.cols.some((c) => /galibier/i.test(c.name)));
});

// Relecture adverse : seuil, variantes de nom, homonymes sans position,
// identifiants indépendants de l'ordre des éditions.
const P = (label, lat, lon, extra = {}) => ({ label, km: 10, kind: 'col', lat, lon, ...extra });
const one = (y, towns) => ({ [y]: { stages: { '1': { towns } } } });

test('seuil de 5 km : à 3 km même fiche, à 8 km homonymes', () => {
  // 0,027° de latitude ≈ 3 km ; 0,072° ≈ 8 km
  const near = ep.colsIndex({ ...one(1970, [P('Col A', 45, 6)]), ...one(1971, [P('Col A', 45.027, 6)]) });
  assert.strictEqual(near.cols.length, 1);
  const far = ep.colsIndex({ ...one(1970, [P('Col A', 45, 6)]), ...one(1971, [P('Col A', 45.072, 6)]) });
  assert.strictEqual(far.cols.length, 2);
});

test('variantes d’article et de préposition regroupées', () => {
  const idx = ep.colsIndex({ ...one(1970, [P('Col du Soulor', 43, 0)]), ...one(1971, [P('Col de Soulor', 43, 0)]),
    ...one(1972, [P('Le Mont Ventoux', 44.17, 5.28)]), ...one(1973, [P('Mont Ventoux', 44.17, 5.28)]) });
  assert.deepStrictEqual(idx.cols.map((c) => [c.id, c.passages.length]), [['col-soulor', 2], ['mont-ventoux', 2]]);
  assert.strictEqual(ep.colKey("Col de l'Izoard"), ep.colKey("Col d'Izoard"));
});

test('sans position : rejoint la fiche unique du nom, sinon une fiche « sans position »', () => {
  const single = ep.colsIndex({ ...one(1970, [P('Côte X', 48, 0)]), ...one(1971, [{ label: 'Côte X', km: 5, kind: 'côte' }]) });
  assert.deepStrictEqual(single.cols.map((c) => [c.id, c.passages.length]), [['cote-x', 2]]);
  const homonyms = ep.colsIndex({ ...one(1970, [P('Côte X', 48, 0)]), ...one(1971, [P('Côte X', 46, 7)]),
    ...one(1972, [{ label: 'Côte X', km: 5, kind: 'côte' }]) });
  assert.deepStrictEqual(homonyms.cols.map((c) => [c.id, c.passages.map((p) => p.year)]),
    [['cote-x-480-0', [1970]], ['cote-x-460-70', [1971]], ['cote-x-sans-position', [1972]]]);
  assert.strictEqual(homonyms.cols[2].lat, undefined);
});

test('identifiants indépendants de l’ordre et des éditions ajoutées ; jamais en double', () => {
  const a = { ...one(1966, [P('Côte B', 48.89, -0.49)]), ...one(1997, [P('Côte B', 45, 5)]), ...one(2005, [P('Côte B', 47.51, 2.71)]) };
  const ids = ep.colsIndex(a).cols.map((c) => c.id);
  const without = Object.fromEntries(Object.entries(a).filter(([y]) => y !== '1966'));
  const ids2 = ep.colsIndex(without).cols.map((c) => c.id);
  assert.deepStrictEqual(ids2, ids.slice(1));
  const dup = ep.colsIndex({ ...one(1970, [P('Col de X', 45, 6), P('Col de X 2', 46, 6)]), ...one(1971, [P('Col de X', 46, 6)]) });
  const all = dup.cols.map((c) => c.id);
  assert.strictEqual(new Set(all).size, all.length);
});

// Vérification des tests (mutations survivantes).
test('positions arrondies identiques : identifiants dédoublés ; coordonnées négatives sans « - »', () => {
  const dup = ep.colsIndex({ ...one(1970, [P('Col Y', 45, 6)]), ...one(1971, [P('Col Y', 45.049, 6)]) });
  assert.deepStrictEqual(dup.cols.map((c) => c.id), ['col-y-450-60', 'col-y-450-60-2']);
  const neg = ep.colsIndex({ ...one(1970, [P('Col Z', -33.9, -70.6)]), ...one(1971, [P('Col Z', 10, 10)]) });
  assert.deepStrictEqual(neg.cols.map((c) => c.id), ['col-z-s339-o706', 'col-z-100-100']);
});
