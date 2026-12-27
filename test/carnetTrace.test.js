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
  assert.strictEqual(t[0].partiel, false);
  assert.strictEqual(t[1].dmoins_m, 500);
});

test('troncons : altitude douteuse omise, trou jamais compté 0, tronçon incertain dit', () => {
  const t = EFCarnet.tronconsTrace(trace, serie, points, EFTrace);
  assert.strictEqual(t[0].cote.altitude_m, 900);
  assert.strictEqual(t[1].cote.altitude_m, null);
  // Les deux paires qui touchent le trou sont ignorées : aucune donnée, null.
  assert.strictEqual(t[2].dplus_m, null);
  assert.strictEqual(t[2].dmoins_m, null);
  assert.strictEqual(t[2].partiel, true);
  assert.deepStrictEqual(t.map((x) => x.mentions), [[], ['tracé incertain'], []]);
});

test('troncons : le bruit sous 10 m ne s\'additionne pas', () => {
  const bruit = [0, 4, 0, 4, 0, 4, 0, 4, 0].map((alt, km) => ({ km, alt }));
  assert.deepStrictEqual(EFCarnet.tronconsTrace(trace, bruit, points, EFTrace).map((x) => x.dplus_m), [0, 0, 0]);
});

test('troncons : départ, arrivée, col et circuit absents sont dits', () => {
  const bouts = { lieux: [1, 3], lieux_km: [0, 8], rangs: [0, 1], etats: '1', km: 8 };
  const [seul] = EFCarnet.tronconsTrace(bouts, serie, points, EFTrace);
  assert.deepStrictEqual(seul.mentions, ['le départ, non placé, manque', 'l\'arrivée, non placée, manque',
    'non placé : Col du Test', 'tracé incertain']);
  const circuit = EFCarnet.tronconsTrace({ ...trace, circuit: true }, serie, points, EFTrace);
  assert.ok(circuit[2].mentions.includes('s\'arrête avant le circuit final, non tracé'));
  const avecKm = points.map((p, i) => ({ ...p, km: i * 2 }));
  assert.ok(EFCarnet.tronconsTrace({ ...trace, circuit: true }, serie, avecKm, EFTrace)[2].mentions
    .includes('s\'arrête au km 8 du profil, avant le circuit final, non tracé'));
});

test('troncons : sur les tracés publiés, la somme des D+ redonne celui de l\'étape', () => {
  const { tracesEdition } = require('../pipeline/traces');
  const { editionPage } = require('../pipeline/editionPages');
  let n = 0;
  for (const annee of [1954, 1966, 1978]) {
    const tr = tracesEdition(annee);
    for (const s of editionPage(annee).stages) {
      const t = tr.etapes[s.key];
      if (!t) continue;
      const l = EFCarnet.tronconsTrace(t, EFTrace.altitudes(t, tr.pas_alt_m), s.points, EFTrace);
      const somme = l.reduce((a, x) => a + (x.dplus_m || 0), 0);
      assert.ok(Math.abs(somme - t.d_plus) <= l.length, `${annee}/${s.key} : ${somme} pour ${t.d_plus}`);
      n++;
    }
  }
  assert.ok(n > 40);
});

test('troncons : rien sans tracé ni sans deux lieux', () => {
  assert.deepStrictEqual(EFCarnet.tronconsTrace(null, serie, points, EFTrace), []);
  assert.deepStrictEqual(EFCarnet.tronconsTrace({ ...trace, lieux: [0], lieux_km: [0] }, serie, points, EFTrace), []);
});
