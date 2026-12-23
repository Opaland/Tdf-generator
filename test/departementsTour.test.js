'use strict';
// Carte des départements (story 44.9, issue #769).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-departements-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const { construire, contient, avecBoite, departementsTour } = require('../pipeline/departementsTour');
const { simplifie } = require('../scripts/contours-departements');
const E = require('../frontend/departements.js');

const carre = (x, y, c = 1) => [[x, y], [x + c, y], [x + c, y + c], [x, y + c], [x, y]];
const contours = [
  { code: '01', nom: 'Ouest', anneaux: [carre(0, 45), carre(0.4, 45.4, 0.2)] },
  { code: '02', nom: 'Est', anneaux: [carre(1, 45)] },
  { code: '971', nom: 'Loin', anneaux: [carre(-61, 16)] },
];
const etape = (annee, femmes) => ({ annee, femmes });
const vue = () => construire({
  contours,
  editions: [1904, 1903, 1905],
  villes: [
    { lat: 45.1, lon: 0.1, etapes: [etape(1903), etape(1903), etape(1905), etape(2022, true)] },
    { lat: 50, lon: 10, etapes: [etape(1904)] },
  ],
  passages: { places: [
    ['A', 45.5, 1.5, 'ville', [[1903, '1', 0, 1], [1903, '2', 0, 1]]],
    ['B', 45.2, 0.2, 'ville', [['2022-femmes', '1', 0, 1]]],
    ['Étranger', 50, 10, 'ville', [[1904, '1', 0, 1]]],
  ] },
});

test('contient : règle pair-impair, un trou ne compte pas', () => {
  const d = avecBoite(contours[0]);
  assert.strictEqual(contient(d, 0.1, 45.1), true);
  assert.strictEqual(contient(d, 0.5, 45.5), false);
  assert.strictEqual(contient(d, 2, 45.1), false);
});

test('deux couches : une année comptée une fois, Femmes et étranger hors compte', () => {
  const v = vue();
  const d = Object.fromEntries(v.departements.map((x) => [x.code, x]));
  assert.deepStrictEqual(d['01'].villes, [1903, 1905]);
  assert.deepStrictEqual(d['01'].traverse, []);
  assert.deepStrictEqual(d['02'].traverse, [1903]);
  assert.deepStrictEqual(v.editions, [1903, 1904, 1905]);
  assert.deepStrictEqual(v.detaillees, [1903, 1904]);
  assert.strictEqual(v.villes_hors_departement, 1);
  assert.ok(d['01'].chemin.startsWith('M'));
  assert.strictEqual(d['971'].chemin, null);
});

test('page : période, dénominateur écrit, texte échappé', () => {
  const v = vue();
  assert.strictEqual(E.lignes(v, 'villes', 1904, 1905).find((l) => l.code === '01').n, 1);
  assert.match(E.couverture(v, 'traverse', 1903, 1905), /2 éditions détaillées sur 3 disputées de 1903 à 1905/);
  const lignes = [{ code: '01', nom: '<x>', chemin: 'M0 0Z', n: 2 }];
  assert.doesNotMatch(E.svg(v, lignes, 'villes') + E.table(lignes, 'villes'), /<x>/);
  assert.match(E.legende([{ n: 3 }]), /cran-0.*aucune/);
});

test('simplification : un point aligné part, un angle reste', () => {
  assert.deepStrictEqual(simplifie([[0, 0], [1, 0.0001], [2, 0], [2, 2]], 0.003), [[0, 0], [2, 0], [2, 2]]);
});

test('données du dépôt : 101 départements, budgets, Paris et la métropole', () => {
  assert.ok(fs.statSync(path.join(__dirname, '../pipeline/data/departements_contours.json')).size <= 500 * 1024);
  const v = departementsTour();
  assert.strictEqual(v.departements.length, 101);
  assert.ok(Buffer.byteLength(JSON.stringify(v)) <= 250 * 1024, 'data/departements.json au budget');
  const paris = v.departements.find((d) => d.code === '75');
  assert.ok(paris.villes.includes(1903) && paris.villes.length > 100);
  assert.strictEqual(v.departements.filter((d) => d.chemin).length, 96);
  assert.match(v.source.licence, /Licence Ouverte/);
});
