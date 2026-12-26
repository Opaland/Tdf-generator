'use strict';
// Fiches de cols et frise (story 41.8, issue #643) : recherche, frise et
// rendu, faits dans le navigateur.
const { test } = require('node:test');
const assert = require('node:assert');
global.EF = require('../frontend/common.js');
const C = require('../frontend/col.js');

const IDX = {
  years: [1962, 1963, 1970], first: 1903, last: 1970, no_tour: [1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946],
  cols: [
    { id: 'cote-de-x', name: 'Côte de X', kind: 'côte', passages: [{ year: 1970, stage: '4', km: 12, km_printed: true, altitude_m: 300, category: null }] },
    { id: 'col-galibier', name: 'Col du Galibier', kind: 'col', lat: 45.06, lon: 6.41, passages: [
      { year: 1962, stage: '19', km: 98.5, km_printed: false, altitude_m: 2556, category: '1' },
      { year: 1963, stage: '17', km: 120, km_printed: true, altitude_m: 2645, category: 'HC' },
      { year: 1963, stage: '18', km: 3, km_printed: true, altitude_m: 2556, category: '1' },
    ] },
  ],
};

test('recherche : accents, casse, mot entier en tête ; tri par nombre de passages', () => {
  assert.deepStrictEqual(C.search(IDX.cols, '').map((c) => c.id), ['col-galibier', 'cote-de-x']);
  assert.deepStrictEqual(C.search(IDX.cols, 'GALIB').map((c) => c.id), ['col-galibier']);
  assert.deepStrictEqual(C.search(IDX.cols, 'cote').map((c) => c.id), ['cote-de-x']);
  assert.deepStrictEqual(C.search(IDX.cols, 'alibier'), []);
});

test('frise : une case par année, franchi / curée sans / non curée / sans Tour', () => {
  const f = C.frise(IDX.cols[1], IDX);
  assert.strictEqual(f.length, 1970 - 1903 + 1);
  const st = (y) => f.find((c) => c.year === y).state;
  assert.strictEqual(st(1962), 'crossed');
  assert.strictEqual(st(1963), 'crossed');
  assert.strictEqual(f.find((c) => c.year === 1963).passages.length, 2);
  assert.strictEqual(st(1970), 'curated');
  assert.strictEqual(st(1964), 'uncurated');
  assert.strictEqual(st(1944), 'no-tour');
});

test('résumé : une édition non curée n’est pas une absence', () => {
  const s = C.summary(IDX.cols[1], IDX);
  assert.match(s, /Franchi lors de 2 éditions sur les 3 éditions transcrites \(1962 à 1970\)/);
  assert.match(s, /54 éditions depuis 1903 pas encore transcrites : le col a pu y passer/);
});

test('case de frise : symbole et texte lisible, échappés', () => {
  const html = C.cellHtml({ year: 1962, state: 'crossed', passages: [{ stage: '19', km: 98.5, km_printed: false }] });
  assert.ok(html.includes('class="frise-cell crossed"'));
  assert.ok(html.includes('▲'));
  assert.ok(html.includes('1962 : col franchi (étape 19, km ≈ 98,5)'));
  assert.ok(C.cellHtml({ year: 1944, state: 'no-tour', passages: [] }).includes('1944 : pas de Tour'));
});

test('altitudes imprimées : la plus fréquente d’abord ; lignes et passages échappés', () => {
  assert.deepStrictEqual(C.altitudes(IDX.cols[1]), [2556, 2645]);
  const row = C.rowHtml({ ...IDX.cols[1], name: '<b>X</b>' });
  assert.ok(row.includes('&lt;b&gt;X&lt;/b&gt;'));
  assert.ok(row.includes('href="/col.html?id=col-galibier"'));
  assert.ok(row.includes('<td>1962</td><td>1963</td>'));
  const p = C.passageHtml(IDX.cols[1].passages[1]);
  assert.ok(p.includes('href="/edition.html?annee=1963&amp;etape=17"'));
  assert.ok(p.includes('<td>HC</td>'));
  assert.ok(C.passageHtml(IDX.cols[1].passages[0]).includes('<td>1re</td>'));
});

test('frise par décennie : année de début affichée, cases dans l’ordre', () => {
  const html = C.friseHtml(C.frise(IDX.cols[1], IDX));
  assert.strictEqual((html.match(/class="frise-decade"/g) || []).length, 8); // 1900 → 1970
  assert.ok(html.indexOf('>1900</span>') < html.indexOf('>1910</span>'));
  assert.strictEqual((html.match(/class="frise-cell /g) || []).length, 68);
});

// Vérification des tests (mutations survivantes).
test('cases : libellé et symbole de chaque état ; titre échappé', () => {
  const cur = C.cellHtml({ year: 1970, state: 'curated', passages: [] });
  assert.ok(cur.includes('1970 : édition curée, col non franchi'));
  assert.ok(C.cellHtml({ year: 1944, state: 'no-tour', passages: [] }).includes('>×<'));
  assert.ok(C.cellHtml({ year: 1950, state: 'uncurated', passages: [] }).includes('>?<'));
  const x = C.cellHtml({ year: 1962, state: 'crossed', passages: [{ stage: '<b>', km: 1, km_printed: true }] });
  assert.ok(!x.includes('<b>'));
  // une année sans Tour reste « pas de Tour » même avec un passage
  const f = C.frise({ passages: [{ year: 1944, stage: '1', km: 1, km_printed: true }] }, { ...IDX, last: 1950 });
  assert.strictEqual(f.find((c) => c.year === 1944).state, 'no-tour');
});

test('tri : le plus franchi d’abord même s’il vient après dans l’alphabet ; altitude la plus fréquente d’abord', () => {
  const cols = [{ id: 'a', name: 'A', passages: [{}] }, { id: 'z', name: 'Z', passages: [{}, {}] }];
  assert.deepStrictEqual(C.search(cols, '').map((c) => c.id), ['z', 'a']);
  assert.deepStrictEqual(C.altitudes({ passages: [{ altitude_m: 2645 }, { altitude_m: 2556 }, { altitude_m: 2645 }] }), [2645, 2556]);
});
