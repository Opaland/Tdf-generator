'use strict';
// Carnet de route d'une étape transcrite (41.11t-bis, issue #685) : tronçons
// calculés sur le tracé et les lieux placés du profil.
const test = require('node:test');
const assert = require('node:assert');
const EFTrace = require('../frontend/trace');
const EFCarnet = require('../frontend/carnet');

const points = [
  { label: 'Départ-Ville', kind: 'ville', altitude_m: 100 },
  { label: 'Village', kind: 'lieu-dit' },
  { label: 'Col du Test', kind: 'col', altitude_m: 900, altitude_doubtful: false },
  { label: 'Côte Floue', kind: 'côte', altitude_m: 400, altitude_doubtful: true },
  { label: 'Arrivée-Ville', kind: 'ville' },
];
const trace = { lieux: [0, 1, 2, 3, 4], lieux_km: [0, 2, 4, 6, 8], rangs: [0, 1, 2, 3, 4], etats: '0040', km: 8 };
// Une altitude par km ; trou au km 7.
const serie = [100, 200, 300, 600, 900, 500, 400, null, 100].map((alt, km) => ({ km, alt }));

test('troncons : coupés aux cols et côtes, villes entre les bornes', () => {
  const t = EFCarnet.tronconsTrace(trace, serie, points, EFTrace);
  assert.deepStrictEqual(t.map((x) => [x.de, x.a, x.km_debut, x.km_fin]), [
    ['Départ-Ville', 'Col du Test', 0, 4],
    ['Col du Test', 'Côte Floue', 4, 6],
    ['Côte Floue', 'Arrivée-Ville', 6, 8],
  ]);
  assert.deepStrictEqual(t[0].villes, ['Village']);
  assert.strictEqual(t[0].dplus_m, 800);
  assert.strictEqual(t[1].dmoins_m, 500);
});

test('troncons : altitude douteuse omise, trou jamais compté 0, tronçon incertain dit', () => {
  const t = EFCarnet.tronconsTrace(trace, serie, points, EFTrace);
  assert.strictEqual(t[0].cote.altitude_m, 900);
  assert.strictEqual(t[1].cote.altitude_m, null);
  // Les deux paires qui touchent le trou sont ignorées : aucune donnée, null.
  assert.strictEqual(t[2].dplus_m, null);
  assert.strictEqual(t[2].dmoins_m, null);
  assert.deepStrictEqual(t.map((x) => x.incertain), [false, true, false]);
});

test('troncons : rien sans tracé ni sans deux lieux', () => {
  assert.deepStrictEqual(EFCarnet.tronconsTrace(null, serie, points, EFTrace), []);
  assert.deepStrictEqual(EFCarnet.tronconsTrace({ ...trace, lieux: [0], lieux_km: [0] }, serie, points, EFTrace), []);
});
