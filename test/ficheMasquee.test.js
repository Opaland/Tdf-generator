'use strict';
// Fiche publiée d'une trace masquée : relief 3D sans mur à travers la zone, et
// fiche lisible quand le réglage des zones est illisible (aucune coordonnée).
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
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

/** Élément minimal : tout sous-élément est créé à la demande. */
function element() {
  const sous = {};
  const e = {
    style: {}, dataset: {}, value: '1', innerHTML: '', textContent: '', clientWidth: 800,
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, appendChild() {}, setAttribute() {}, after() {}, remove() {}, hasAttribute: () => false, getAttribute: () => null, removeAttribute() {},
    querySelector: (s) => (sous[s] ||= element()), querySelectorAll: () => [],
  };
  return e;
}

test('fiche d\'une trace sans aucune coordonnée : pas de carte, le reste s\'affiche', async () => {
  const els = {};
  const el = (id) => (els[id] ||= element());
  const full = {
    stage: { id: 1, name: 'Trace', state: 'done', generated_distance_km: 11, total_ascent_m: 0, checks: { items: [] } },
    edition: null, waypoints: [], samples: [], climbs: [], descents: [], kmAnalysis: [], fauxPlats: [], confidence: [], extremites: [],
    track: { router: 'trace', distance_m: 11000, approx_segments: [], geojson: { geometry: { coordinates: [] } } },
    privacyMasked: true, privacyUnreadable: true,
  };
  global.window = { EF_STATIC: true, addEventListener() {} };
  global.location = { search: '?id=1' };
  global.document = { getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: element, addEventListener() {} };
  global.L = { map: () => assert.fail('aucune carte sans coordonnées') };
  global.EFProfile = EFProfile;
  global.EF = Object.assign(Object.create(EF), {
    api: async (a) => { if (a === '/api/stages/1') return full; throw new Error('non servi'); },
    aide: () => '', brancherAides() {}, labelCells() {}, sortableHeaders() {},
  });
  delete require.cache[require.resolve('../frontend/stage.js')];
  await require('../frontend/stage.js').poll();
  assert.strictEqual(el('map').style.display, 'none');
  assert.strictEqual(el('exp-json').href, 'data/stage-1.json');
  assert.strictEqual(el('btn-compare').href, '/compare.html?a=1');
});
