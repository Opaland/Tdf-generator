'use strict';
// Transcription partielle sans longueur, arrêtée à un col ou une côte : rien
// ne dit que l'étape y arrive, ce passage ne compte pas comme arrivée.
const { test } = require('node:test');
const assert = require('node:assert');
const { colsIndex } = require('../pipeline/editionPages');

const lieu = (label, kind, km) => ({ label, kind, km, lat: 45, lon: 6 + km / 1000 });
const arrivees = (etape) => colsIndex({ 2000: { stages: { 1: { towns: [lieu('Ville', 'ville', 0), lieu('Col Test', 'col', 80)], ...etape } } } }, {})
  .cols.flatMap((c) => c.passages).map((p) => p.arrivee === true);

test('arrivée au sommet : comptée seulement si la transcription va au bout', () => {
  assert.deepStrictEqual(arrivees({}), [true], 'transcription complète');
  assert.deepStrictEqual(arrivees({ partial: true }), [false], 'partielle, longueur inconnue');
  assert.deepStrictEqual(arrivees({ partial: true, length_km: 80.4 }), [true], 'partielle qui atteint la longueur');
  assert.deepStrictEqual(arrivees({ partial: true, length_km: 146 }), [false]);
});
