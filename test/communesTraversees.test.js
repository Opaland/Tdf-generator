'use strict';
// Communes traversées par la route calculée (story 49.8) : contours,
// longueur minimale, tronçons incertains, fichier du dépôt, page. Hors ligne.

const { test } = require('node:test');
const assert = require('node:assert');
const C = require('../pipeline/communesTraversees');
const T = require('../pipeline/traces');
global.EF = require('../frontend/common.js');
const P = require('../frontend/passages.js');

const KM = 1 / 111.195; // degrés de latitude par km
const carre = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
/** Bande de communes empilées du sud au nord, limites en km. */
const bande = (code, nom, deKm, aKm, x0 = 1.9, x1 = 2.1) => ({ code, nom, lat: 45 + ((deKm + aKm) / 2) * KM, lon: 2, contour: { type: 'Polygon', coordinates: [carre(x0, 45 + deKm * KM, x1, 45 + aKm * KM)] } });

test('dansContour : trou et MultiPolygon', () => {
  const troue = { type: 'Polygon', coordinates: [carre(0, 0, 10, 10), carre(4, 4, 6, 6)] };
  assert.strictEqual(C.dansContour(1, 1, troue), true);
  assert.strictEqual(C.dansContour(5, 5, troue), false);
  const deux = { type: 'MultiPolygon', coordinates: [[carre(0, 0, 1, 1)], [carre(5, 5, 6, 6)]] };
  assert.strictEqual(C.dansContour(5.5, 5.5, deux), true);
  assert.strictEqual(C.dansContour(3, 3, deux), false);
});

/** Étape droite plein nord de 20 km, lieux aux km 0, 10 et 20. */
function etape(etats) {
  const pt = (km) => ({ lat: 45 + km * KM, lon: 2 });
  const towns = [0, 10, 20].map((km) => ({ label: `Lieu ${km}`, km, kind: 'ville', ...pt(km) }));
  const p = T.pointsATracer({ towns });
  const t = T.construireTrace(p.map((q, k) => ({ ...q, etat: k ? etats[k - 1] : 0 })), [0, 10, 20].map((km) => ({ ...pt(km), ele: 100 })), [0, 1, 2]);
  return { towns, t };
}

test('metresParCommune : longueurs par commune ; tronçons douteux ou en voiture passés', () => {
  const l = [bande('00001', 'A', 0, 4), bande('00002', 'B', 4, 10), bande('00003', 'C', 10, 20)];
  const m = C.metresParCommune(etape([0, T.AUTO]).t, C.indexer(l));
  for (const [n, attendu] of [[0, 4000], [1, 6000], [2, 10000]]) assert.ok(Math.abs(m.get(n) - attendu) <= 100, `${n} : ${m.get(n)}`);
  for (const etat of [T.DOUTEUX, T.VOITURE, T.DOUTEUX | T.SAUTE]) {
    assert.deepStrictEqual([...C.metresParCommune(etape([0, etat]).t, C.indexer(l)).keys()], [0, 1]);
    assert.deepStrictEqual([...C.metresParCommune(etape([0, etat]).t, C.indexer(l), { incertains: true }).keys()], [2]);
  }
});

test('communesTraversees : 200 m au moins ; une commune jamais traversée reste dans le fichier', () => {
  const fs = require('fs');
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'ef-communes-'));
  const { towns, t } = etape([0, T.DOUTEUX]);
  require('../scripts/tracer-itineraires').ecrireEdition(dir, '1951', { 1: t }, ['1']);
  const editions = { 1951: { stages: { 1: { towns } } } };
  const l = [bande('00001', 'A', 0, 5), bande('00002', 'Frôlée', 5, 5.1), bande('00003', 'Petite', 5.1, 5.4), bande('00004', 'Loin', 0, 20, 3, 3.1), bande('00005', 'Limite', 9, 11), bande('00006', 'Doute', 12, 14)];
  const r = C.communesTraversees(l, { editions, dir });
  assert.deepStrictEqual(r.etapes, ['1951/1']);
  assert.deepStrictEqual(r.communes.map((c) => [c[1], ...c.slice(4)]), [['A', [0]], ['Frôlée', []], ['Petite', [0]], ['Loin', []], ['Limite', [0]], ['Doute', [], [0]]]);
  // L'empreinte suit aussi les km des lieux, dont le calcul dépend.
  const avant = r.traces;
  const f = require('path').join(dir, '1951.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  Object.values(d.etapes)[0].lieux_km[1] += 1;
  fs.writeFileSync(f, JSON.stringify(d));
  assert.notStrictEqual(C.empreinteTraces({ editions, dir }), avant);
  assert.notStrictEqual(r.traces, C.empreinteTraces({ editions, dir: `${dir}-vide` }));
});

test('fichier du dépôt : à jour des tracés, complet, rangs valides', () => {
  const d = C.lire();
  assert.strictEqual(d.traces, C.empreinteTraces(), 'tracés changés : relancer node scripts/communes-traversees.js');
  assert.ok(d.communes.length > 34000 && d.communes.length < 36000, `${d.communes.length} communes`);
  assert.strictEqual(new Set(d.communes.map((c) => c[0])).size, d.communes.length);
  // Un département manquant passerait sous le total.
  assert.deepStrictEqual([...new Set(d.communes.map((c) => c[0].slice(0, 2)))].sort(), require('../scripts/communes-traversees').DEPARTEMENTS);
  assert.ok(d.communes.every((c) => c[4].every((r, i) => d.etapes[r] && (!i || r > c[4][i - 1]))));
  assert.ok(d.communes.every((c) => c[2] > 41 && c[2] < 51.2 && c[3] > -5.3 && c[3] < 9.7));
  // 1951, étape 14 (Tarbes → Luchon) monte au Tourmalet : Bagnères-de-Bigorre.
  const bagneres = d.communes.find((c) => c[1] === 'Bagnères-de-Bigorre');
  assert.ok(bagneres[4].some((r) => d.etapes[r] === '1951/14'), JSON.stringify(bagneres));
});

const idx = { etapes: ['1951/1', '1951/2', '1952/10'], communes: [
  ['65001', 'Pau', 43.3, -0.37, [0, 1, 2]], ['65002', 'Paulhac', 43.4, -0.3, []], ['2A001', 'Pau<b>', 43.31, -0.37, [1]],
] };

test('page : nom exact seul s\'il existe, sinon début du nom ; autour de soi, seulement les traversées', () => {
  assert.deepStrictEqual(P.communesParNom(idx.communes, 'pau').map((m) => m.commune[0]), ['65001']);
  assert.deepStrictEqual(P.communesParNom(idx.communes, 'paul').map((m) => m.commune[0]), ['65002']);
  assert.deepStrictEqual(P.communesPres(idx.communes, 43.4, -0.3, 15).map((m) => m.commune[0]), ['2A001', '65001']);
});

test('page : étapes déjà listées non répétées, commune jamais traversée renvoyée à la plus proche, échappement', () => {
  const places = [['Pau', 43.3, -0.36, 'ville', [[1951, '1', 0, 1]]], ['Pau', 45, 2, 'ville', [[1951, '2', 0, 1]]]];
  const vus = P.dejaVues(places, idx.communes[0]);
  assert.deepStrictEqual([...vus], ['1951/1']); // l'homonyme éloigné ne compte pas
  const h = P.communeHtml(idx, { commune: idx.communes[0], distance: null }, vus, { '1952/10': 'A → B' });
  assert.match(h, /Pau \(65\)/);
  assert.match(h, /3 étapes tracées, dont 1 déjà listée plus haut/);
  assert.ok(h.indexOf('1952') < h.indexOf('1951</b>') && !/etape=1"/.test(h));
  // Citée par le profil, sans tronçon sûr : pas « aucune étape n'y passe ».
  const doute = ['65003', 'Pau', 43.3, -0.37, [], [2]];
  assert.match(P.communeHtml(idx, { commune: doute, distance: null }, vus), /n'ajoute aucune étape sûre[\s\S]*Peut-être aussi, par un tronçon incertain : [\s\S]*1952, étape 10/);
  assert.doesNotMatch(P.communeHtml(idx, { commune: doute, distance: null }, new Set()), /Aucune des/);
  assert.strictEqual(P.fold('Bœrsch'), P.fold('Boersch'));
  const jamais = P.communeHtml(idx, { commune: idx.communes[1], distance: null }, new Set());
  assert.match(jamais, /Aucune des \d+ étapes tracées n'y passe[\s\S]*Pau&lt;b&gt;<\/a> \(2A\), à [\d,]+ km/);
  assert.match(P.communeHtml(idx, { commune: idx.communes[2], distance: 1.25 }, new Set()), /Pau&lt;b&gt; \(2A\)[\s\S]*1 étape tracée · centre à 1,3 km/);
});
