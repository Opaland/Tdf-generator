'use strict';
// Issue #710 : choisir une étape à comparer sans liste de 2423 options ;
// après l'import d'une trace, l'étape B est la plus proche.
const { test } = require('node:test');
const assert = require('node:assert');
global.EF = require('../frontend/common.js');
const { stageOptionsHtml, etapeProche, extremites, kmEntre } = require('../frontend/compare.js');

const E = (id, name, edId, year, s, e) => ({ id, name, edition_id: edId, edition_name: edId ? `Tour de France ${year}` : null, edition_year: year, stage_order: id,
  start_lat: s && s[0], start_lon: s && s[1], end_lat: e && e[0], end_lon: e && e[1] });
const LISTE = [
  E(1, 'Étape 1 : Paris → Lyon', 10, 1903, [48.85, 2.35], [45.76, 4.83]),
  E(2, 'Étape 2 : Lyon → Marseille', 10, 1903, [45.76, 4.83], [43.3, 5.37]),
  E(3, 'Étape 14 : Pau → Luchon', 20, 2024, [43.3, -0.37], [42.79, 0.59]),
  E(4, 'Étape 12 : Auch → Hautacam', 20, 2024, [43.65, 0.58], [42.97, -0.0]),
  E(5, 'Ma sortie du dimanche', null, null),
];

test('options groupées par édition, récentes d’abord, traces en tête', () => {
  const html = stageOptionsHtml(LISTE, '');
  const groupes = [...html.matchAll(/<optgroup label="([^"]+)">/g)].map((m) => m[1]);
  assert.deepStrictEqual(groupes, ['Traces et étapes personnelles', 'Tour de France 2024', 'Tour de France 1903']);
  assert.strictEqual((html.match(/<option /g) || []).length, 5);
});

test('recherche par nom, ville ou année, sans accents ni casse', () => {
  assert.deepStrictEqual([...stageOptionsHtml(LISTE, 'lyon').matchAll(/value="(\d+)"/g)].map((m) => m[1]), ['1', '2']);
  assert.deepStrictEqual([...stageOptionsHtml(LISTE, '2024').matchAll(/value="(\d+)"/g)].map((m) => m[1]), ['3', '4']);
  assert.deepStrictEqual([...stageOptionsHtml(LISTE, 'ETAPE 14').matchAll(/value="(\d+)"/g)].map((m) => m[1]), ['3']);
  assert.match(stageOptionsHtml(LISTE, 'zzz'), /Aucune étape ne correspond/);
});

test('texte échappé (nom d’étape importée)', () => {
  const html = stageOptionsHtml([E(9, '<img src=x onerror=1>', 7, 2000)], '');
  assert.doesNotMatch(html, /<img/);
});

test('étape la plus proche : départ et arrivée, dans un sens ou dans l’autre', () => {
  // Trace autour de Pau : pas Lyon → Marseille (le défaut d'avant).
  const trace = { start: { lat: 43.29, lon: -0.36 }, end: { lat: 42.8, lon: 0.55 } };
  assert.strictEqual(etapeProche(LISTE, trace, 5).id, 3);
  // Sens inverse : Luchon → Pau reste l'étape 14.
  assert.strictEqual(etapeProche(LISTE, { start: trace.end, end: trace.start }, 5).id, 3);
  // L'étape A elle-même est exclue.
  assert.notStrictEqual(etapeProche(LISTE, trace, 3).id, 3);
  assert.strictEqual(etapeProche(LISTE, null, 5), null);
  assert.strictEqual(etapeProche([E(5, 'x', null, null)], trace, 1), null);
});

test('extrémités : échantillons, sinon GeoJSON, sinon points placés', () => {
  assert.deepStrictEqual(extremites({ samples: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] }), { start: { lat: 1, lon: 2 }, end: { lat: 3, lon: 4 } });
  const geo = JSON.stringify({ type: 'Feature', geometry: { type: 'LineString', coordinates: [[2, 1], [4, 3]] } });
  assert.deepStrictEqual(extremites({ samples: [], track: { geojson: geo } }), { start: { lat: 1, lon: 2 }, end: { lat: 3, lon: 4 } });
  assert.deepStrictEqual(extremites({ waypoints: [{ lat: 1, lon: 2 }, { lat: null, lon: 0 }, { lat: 3, lon: 4 }] }).end, { lat: 3, lon: 4 });
  assert.strictEqual(extremites({}), null);
  assert.strictEqual(extremites({ track: { geojson: '{pas du json' } }), null);
  assert.ok(Math.abs(kmEntre({ lat: 48.85, lon: 2.35 }, { lat: 45.76, lon: 4.83 }) - 392) < 5);
});
