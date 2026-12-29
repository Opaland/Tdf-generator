'use strict';
// Fiche publiée d'une trace masquée : relief 3D sans mur à travers la zone.
const { test } = require('node:test');
const assert = require('node:assert');
const EFProfile = require('../frontend/profile.js');

const profil = Array.from({ length: 11 }, (_, i) => ({ d: i * 100, e: 300 + i * 10, lat: 45 + i * 0.001, lon: 6 }));

test('relief 3D : ni mur ni ligne de sol ou de crête à travers un trou', () => {
  // Comme une fiche masquée : l'échantillon de la zone est retiré.
  const masque = profil.filter((p) => p.d !== 500);
  const svg = (trous) => EFProfile.renderRibbon3D({ profile: masque, trous }, {});
  const murs = (s) => (s.match(/ Z" fill=/g) || []).length;
  const traits = (s) => [...s.matchAll(/<path d="([^"]*)" fill="none"/g)].map((m) => (m[1].match(/M /g) || []).length);
  assert.strictEqual(murs(svg()), 9);
  assert.deepStrictEqual(traits(svg()), [1, 1]);
  const coupe = svg([[400, 600]]);
  assert.strictEqual(murs(coupe), 8, 'la tranche qui enjambe le trou est retirée');
  assert.deepStrictEqual(traits(coupe), [2, 2], 'sol et crête interrompus');
});
