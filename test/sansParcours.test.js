'use strict';
// Étape sans parcours reconstitué (issue #982, story 44.25).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EF = require('../frontend/common.js');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'frontend', f), 'utf8');

test('EF.sansParcours : moins de 5 % de la distance officielle, et seulement alors', () => {
  const s = (o, g) => EF.sansParcours({ official_distance_km: o, generated_distance_km: g });
  assert.deepStrictEqual([s(32, 0.1), s(32, 0), s(100, 4.9)], [true, true, true]);
  assert.deepStrictEqual([s(100, 5), s(32, 31)], [false, false]);
  // Pas encore générée, étape à soi sans distance officielle, rien.
  assert.deepStrictEqual([s(32, null), s(null, 0.1), s(0, 0), EF.sansParcours(null)], [false, false, false, false]);
});

test('stage.html : tout ce qui décrit le tracé porte data-trace, et style.css le masque', () => {
  const html = lire('stage.html');
  for (const id of ['climbs', 'exp-gpx', 'exp-tcx', 'exp-kml', 'exp-png', 'exp-roadbook', 'btn-compare']) {
    assert.match(html, new RegExp(`<[^>]*(data-trace[^>]*id="${id}"|id="${id}"[^>]*data-trace)`), id);
  }
  for (const h of ["Profil de l'étape", 'Km par km']) assert.match(html, new RegExp(`<h2 data-trace>${h}</h2>\\s*<div class="card" data-trace>`));
  assert.match(lire('style.css'), /\.sans-parcours \[data-trace\][^}]*display: none !important/);
});
