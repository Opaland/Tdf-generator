'use strict';
// Carte des départements (story 44.9, issue #769).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-departements-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const { construire, contient, avecBoite, departementsTour, lieuxCumules, lieuxDepartements } = require('../pipeline/departementsTour');
const { simplifie } = require('../pipeline/geometrie');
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
  assert.match(E.couverture(v, 'traverse', 1903, 1905), /2 éditions détaillées sur 3 disputées de 1903 à 1905\. Seuls/);
  assert.match(E.couverture({ ...v, partielles: [1903] }, 'traverse', 1903, 1905), /dont 1 en partie seulement/);
  const lignes = [{ code: '01', nom: '<x>', chemin: 'M0 0Z', n: 2 }];
  assert.doesNotMatch(E.svg(v, lignes, 'villes') + E.table(lignes, 'villes'), /<x>/);
  assert.match(E.legende([{ n: 3 }]), /cran-0.*aucune/);
});

test('simplification : un point aligné part, un angle reste', () => {
  assert.deepStrictEqual(simplifie([[0, 0], [1, 0.0001], [2, 0], [2, 2]], 0.003), [[0, 0], [2, 0], [2, 2]]);
});

test('données du dépôt : 101 départements, budgets, Paris et la métropole', () => {
  assert.ok(fs.statSync(path.join(__dirname, '../pipeline/data/departements_contours.json')).size <= 5 * 1024 * 1024);
  const v = departementsTour();
  assert.strictEqual(v.departements.length, 101);
  assert.ok(Buffer.byteLength(JSON.stringify(v)) <= 250 * 1024, 'data/departements.json au budget');
  const paris = v.departements.find((d) => d.code === '75');
  assert.ok(paris.villes.includes(1903) && paris.villes.length > 100);
  assert.strictEqual(v.departements.filter((d) => d.chemin).length, 96);
  assert.match(v.source.licence, /Licence Ouverte/);
});

test('un point juste hors d\'un contour est rattaché au voisin, pas un point lointain', () => {
  const v = construire({ contours, editions: [1903], villes: [], passages: { places: [
    ['Jetée', 45.5, 1.999, 'ville', [[1903, '1', 0, 1]]],
    ['Ponton', 45.5, 2.002, 'ville', [[1904, '1', 0, 1]]],
    ['Large', 45.5, 2.2, 'ville', [[1905, '1', 0, 1]]],
  ] } });
  assert.deepStrictEqual(v.departements.find((d) => d.code === '02').traverse, [1903, 1904]);
});

test('Monaco, à 230 m des Alpes-Maritimes, n’y est pas compté', () => {
  const v = construire({ contours: require('../pipeline/data/departements_contours.json').departements,
    editions: [1903], passages: { places: [['Monaco', 43.73742, 7.42081, 'ville', [[1903, '1', 0, 1]]]] },
    villes: [{ nom: 'Monaco', lat: 43.73742, lon: 7.42081, etapes: [{ annee: 1903 }] }] });
  const alpes = v.departements.find((d) => d.code === '06');
  assert.deepStrictEqual([alpes.villes, alpes.traverse], [[], []]);
});

test('lieux réels près d\'une limite ou d\'une côte : dans leur département', () => {
  const contoursReels = require('../pipeline/data/departements_contours.json').departements;
  const lieux = require('../pipeline/editionPages').passagesIndex().places;
  const attendus = [[/Parc des Princes/, '75'], [/Piste municipale de Vincennes/, '75'], [/^Martigues/, '13'], [/^Calvi$/, '2B'], [/^Pont d.Oléron/, '17']];
  const faux = { places: attendus.map(([re], i) => {
    const l = lieux.find((p) => re.test(p[0]) && Number.isFinite(p[1]));
    assert.ok(l, `lieu présent : ${re}`);
    return [l[0], l[1], l[2], 'ville', [[1903 + i, '1', 0, 1]]];
  }) };
  const v = construire({ contours: contoursReels, editions: [1903], villes: [], passages: faux });
  attendus.forEach(([re, code], i) => {
    assert.ok(v.departements.find((d) => d.code === code).traverse.includes(1903 + i), `${re} dans le ${code}`);
  });
});

test('données du dépôt : éditions partielles annoncées (1975, étapes manquantes)', () => {
  const v = departementsTour();
  assert.ok(v.partielles.includes(1975));
  assert.ok(v.partielles.length < v.detaillees.length);
});

test('lieux cumulés (#772) : une case, des années uniques, ni Femmes ni étranger', () => {
  const l = lieuxCumules({ contours, passages: { places: [
    ['A', 45.5, 1.5, 'ville', [[1903, '1', 0, 1], [1903, '2', 0, 1]]],
    ['A bis', 45.5001, 1.5001, 'ville', [[1904, '1', 0, 1]]],
    ['F', 45.2, 0.2, 'ville', [['2022-femmes', '1', 0, 1]]],
    ['Étranger', 50, 10, 'ville', [[1905, '1', 0, 1]]],
  ] } });
  assert.strictEqual(l.cases.length, 1);
  assert.deepStrictEqual(l.cases[0].slice(2), ['A', [1903, 1904]]);
  assert.deepStrictEqual(l.detaillees, [1903, 1904, 1905]);
});

test('lieux cumulés : points sur la période, sans ligne, texte échappé', () => {
  const v = vue();
  const l = { dessin: { case: 6 }, cases: [[3, 3, '<x>', [1903, 1910]], [9, 9, 'B', [1960]]] };
  const cases = E.casesComptees(l, 1900, 1950);
  assert.deepStrictEqual(cases.map((c) => [c.nom, c.n]), [['<x>', 2]]);
  const html = E.svgLieux(v, l, cases) + E.tableLieux(cases);
  assert.doesNotMatch(html, /<x>|<line|<polyline/);
  assert.match(html, /<circle class="pt-2"/);
});

test('lieux cumulés : nom le plus fréquent, crans, tri et coupe annoncée', () => {
  const l = lieuxCumules({ contours, passages: { places: [
    ['Alpha', 45.5, 1.5, 'ville', [[1903, '1', 0, 1]]],
    ['Zulu', 45.5001, 1.5001, 'ville', [[1904, '1', 0, 1], [1905, '1', 0, 1]]],
    ['Ponton', 45.5, 2.002, 'ville', [[1904, '1', 0, 1]]],
  ] } });
  assert.ok(l.cases.some((c) => c[2] === 'Zulu'), 'nom le plus fréquent');
  assert.strictEqual(l.cases.length, 2, 'un lieu à moins de 300 m du contour est dessiné');
  assert.deepStrictEqual([1, 3, 4, 25].map((n) => E.cranPoint(n)), [1, 2, 3, 5]);
  const d = { dessin: { case: 6 }, cases: Array.from({ length: 60 }, (_, i) => [3 + 30 * i, 3, `L${i}`, i === 59 ? [1903, 1904] : [1903]]) };
  d.cases.push([3 + 30 * 59 + 6, 3, 'L59', [1905]]);
  const cases = E.casesComptees(d, 1900, 1950);
  assert.deepStrictEqual(E.regroupees(cases, d)[0], { nom: 'L59', n: 3 });
  const table = E.tableLieux(cases, d);
  assert.strictEqual(table.match(/<th scope="row">/g).length, 50);
  assert.match(table, /sur 60 \(10 ex aequo/);
  const svg = E.svgLieux(vue(), d, cases);
  assert.ok(svg.lastIndexOf('pt-2') > svg.lastIndexOf('pt-1'), 'les plus visités par-dessus');
});

test('lieux cumulés : route locale et fichier du site statique', () => {
  const common = fs.readFileSync(path.join(__dirname, '../frontend/common.js'), 'utf8');
  assert.match(common, /'api\/departements\/lieux'\) file = 'data\/departements-lieux\.json'/);
  const routes = fs.readFileSync(path.join(__dirname, '../backend/routes/itineraries.js'), 'utf8');
  assert.match(routes, /app\.get\('\/api\/departements\/lieux'/);
});

test('données du dépôt : lieux cumulés au budget, dans le dessin', () => {
  const l = lieuxDepartements();
  assert.ok(Buffer.byteLength(JSON.stringify(l)) <= 400 * 1024, 'data/departements-lieux.json au budget');
  assert.ok(l.cases.length > 1000);
  assert.ok(l.cases.every(([x, y]) => x >= 0 && x <= l.dessin.largeur + 6 && y >= 0 && y <= l.dessin.hauteur + 6));
});

test('légende : les couches tirées des profils disent ce qu\'elles comptent (issue #1109)', () => {
  assert.match(E.legende([{ n: 3 }], 'traverse'), /^Éditions dont un profil imprime un lieu ici : .*cran-0"><\/span> aucun lieu relevé/);
  assert.match(E.legende([{ n: 3 }], 'villes'), /^Éditions : .*aucune/);
  assert.match(E.legendeLieux([{ n: 3 }]), /^Éditions dont un profil imprime un lieu ici : /);
});
