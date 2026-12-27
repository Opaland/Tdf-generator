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
  for (const id of ['climbs', 'exp-gpx', 'exp-tcx', 'exp-kml', 'exp-png', 'exp-roadbook', 'exp-html', 'btn-compare']) {
    assert.match(html, new RegExp(`<[^>]*(data-trace[^>]*id="${id}"|id="${id}"[^>]*data-trace)`), id);
  }
  for (const h of ["Profil de l'étape", 'Km par km']) assert.match(html, new RegExp(`<h2 data-trace>${h}</h2>\\s*<div class="card" data-trace>`));
  assert.match(lire('style.css'), /\.sans-parcours \[data-trace\][^}]*display: none !important/);
});

test('mini-sites : même règle que la fiche, dans le code embarqué', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'exports.js'), 'utf8');
  const fn = src.match(/function sansParcours\(st\) \{[\s\S]*?\n\}/)[0];
  const embarque = new Function(`${fn}; return sansParcours;`)();
  for (const [o, g] of [[32, 0.1], [32, 0], [100, 5], [32, 31], [32, null], [null, 0.1]]) {
    const st = { official_distance_km: o, generated_distance_km: g };
    assert.strictEqual(embarque(st), EF.sansParcours(st), `${o}/${g}`);
  }
  // Popup, ligne de l'étape et profil, pour l'édition ; ligne et profil, pour l'étape.
  assert.strictEqual((src.match(/sansParcours\(st\.stage\)/g) || []).length, 4);
  assert.strictEqual((src.match(/sansParcours\(STAGE\.stage\)/g) || []).length, 3);
});
