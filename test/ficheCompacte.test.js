'use strict';
// Poids du site publié (issue #998, story 49.15).

const { test } = require('node:test');
const assert = require('node:assert');
const { arrondi, compacterFiche, alertePoids } = require('../pipeline/ficheCompacte');
const EF = require('../frontend/common.js');

const ech = (idx, extra = {}) => ({ idx, dist_m: 499.58159666812213 * idx, lat: 43.83817984616301, lon: -4.349809619262589, ele_raw_m: 52.7, ele_smooth_m: 51.4, ...extra });

test('fiche compactée puis dépliée : mêmes échantillons au mètre, trous d’altitude gardés null', () => {
  const fiche = { stage: { id: 3, name: 'A → B', total_ascent_m: 12.3456789 }, samples: [ech(0), ech(1, { ele_raw_m: null, ele_smooth_m: null }), ech(2)],
    track: { geojson: { geometry: { coordinates: [[4.3530001, 43.8397414], [4.35, 43.8]] } } } };
  const avant = JSON.stringify(fiche);
  const c = compacterFiche(fiche);
  assert.strictEqual(JSON.stringify(fiche), avant, 'fiche d’origine intacte');
  assert.deepStrictEqual(c.samples.colonnes, ['dist_m', 'lat', 'lon', 'ele_raw_m', 'ele_smooth_m']);
  assert.deepStrictEqual(c.samples.lignes[1], [499.6, 43.83818, -4.34981, null, null]);
  assert.deepStrictEqual(c.track.geojson.geometry.coordinates, [[4.353, 43.83974], [4.35, 43.8]]);
  const d = EF.deplierFiche(JSON.parse(JSON.stringify(c)));
  assert.deepStrictEqual(d.samples[1], { idx: 1, dist_m: 499.6, lat: 43.83818, lon: -4.34981, ele_raw_m: null, ele_smooth_m: null });
  assert.strictEqual(d.samples.length, 3);
  assert.strictEqual(d.stage.name, 'A → B');
  // Fiche du serveur local, ou sans échantillon : rien à déplier.
  assert.strictEqual(EF.deplierFiche(fiche), fiche);
  assert.deepStrictEqual(EF.deplierFiche(compacterFiche({ samples: [] })).samples, []);
  assert.strictEqual(compacterFiche(null), null);
  assert.deepStrictEqual([arrondi(null), arrondi(NaN), arrondi(12), arrondi('1.23456789')], [null, NaN, 12, '1.23456789']);
});

test('une colonne absente du premier échantillon est écrite quand même', () => {
  const c = compacterFiche({ samples: [{ idx: 0, dist_m: 0 }, { idx: 1, dist_m: 5, ele_raw_m: 9 }] });
  assert.deepStrictEqual(c.samples, { colonnes: ['dist_m', 'ele_raw_m'], lignes: [[0, null], [5, 9]] });
});

test('mode statique : la fiche publiée arrive dépliée aux pages, par les deux routes', async () => {
  const vrai = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => compacterFiche({ samples: [ech(0), ech(1)] }) });
  try {
    for (const r of ['/api/stages/12', '/api/stages/12/export.json']) assert.strictEqual((await EF.staticApi(r)).samples[1].dist_m, 499.6, r);
  } finally { globalThis.fetch = vrai; }
});

test('poids du site : avertissement au-delà de 750 Mo seulement', () => {
  assert.strictEqual(alertePoids(750e6), null);
  assert.match(alertePoids(868e6), /site de 868 Mo, au-delà de 75 %/);
});
