'use strict';
// Page « Parcours par édition » (story 41.6, issue #631) : formatage sans
// navigateur — km non imprimé, altitude douteuse, écart toujours rendu,
// lignes coupées aux points non placés, profil échappé.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');

test('km « ≈ » quand il n’est pas imprimé, altitude « ? » quand douteuse', () => {
  assert.strictEqual(E.kmText({ km: 41.5, km_printed: true }), '41,5');
  assert.strictEqual(E.kmText({ km: 41.5, km_printed: false }), '≈ 41,5');
  assert.strictEqual(E.altText({ altitude_m: 1449, altitude_doubtful: true }), '1449 m ?');
  assert.strictEqual(E.altText({ altitude_m: 220, altitude_doubtful: false }), '220 m');
  assert.strictEqual(E.altText({ altitude_m: null }), '—');
  assert.strictEqual(E.kindText({ kind: 'col', category: '1' }), 'col (1re cat.)');
  assert.strictEqual(E.kindText({ kind: 'côte', category: 'HC' }), 'côte (HC)');
  assert.strictEqual(E.placedText({ placed: false, at_village: true }), 'au village éponyme');
});

test('écart affiché dans et hors tolérance, « non contrôlée » sans contrôle', () => {
  const hors = { routed_km: 44.1, profile_km: 41.5, delta_pct: 6.3, tolerance_pct: 5, coverage_pct: 92, within: false };
  assert.strictEqual(E.checkText(hors), '44,1 km routés pour 41,5 km au profil sur 92 % de l\'étape : +6,3 % (hors la tolérance de ±5 %)');
  assert.strictEqual(E.deltaText(hors), '+6,3 % (hors tolérance)');
  assert.strictEqual(E.deltaText({ ...hors, delta_pct: -0.7, within: true }), '-0,7 %');
  assert.strictEqual(E.checkText(null), 'non contrôlée');
  assert.strictEqual(E.deltaText(null), 'non contrôlée');
});

test('lignes droites seulement entre voisins placés', () => {
  const P = (placed, lat) => (placed ? { placed, lat, lon: 0 } : { placed });
  assert.deepStrictEqual(E.runs([P(true, 1), P(true, 2), P(false), P(true, 3), P(true, 4), P(true, 5), P(false), P(true, 6)]),
    [[[1, 0], [2, 0]], [[3, 0], [4, 0], [5, 0]]]);
});

test('profil : noms échappés, moins de deux altitudes → message', () => {
  const svg = E.profileSvg([
    { label: '<b>A</b>', km: 0, km_printed: true, altitude_m: 100 },
    { label: 'B', km: 10, km_printed: false, altitude_m: 400, altitude_doubtful: true },
  ]);
  assert.match(svg, /^<svg /);
  assert.ok(svg.includes('&lt;b&gt;A&lt;/b&gt;'));
  assert.ok(!svg.includes('<b>A'));
  assert.match(svg, /≈ 10, 400 m \?/);
  assert.match(E.profileSvg([{ label: 'A', km: 0, altitude_m: 100 }]), /pas de profil/);
});


// Trous relevés par la vérification des tests (mutations restées vertes).
test('profil : points sans altitude ou sans km écartés, altitude douteuse colorée, profil plat sans NaN', () => {
  const svg = E.profileSvg([
    { label: 'A', km: 0, km_printed: true, altitude_m: 100 },
    { label: 'B', km: 5, km_printed: true, altitude_m: null },
    { label: 'C', km: null, km_printed: true, altitude_m: 300 },
    { label: 'D', km: 10, km_printed: true, altitude_m: 250, altitude_doubtful: true },
  ]);
  assert.strictEqual((svg.match(/<circle /g) || []).length, 2);
  assert.ok(svg.includes('#a15818'));
  assert.ok(!svg.includes('NaN'));
  const flat = E.profileSvg([{ label: 'A', km: 0, altitude_m: 50 }, { label: 'B', km: 8, altitude_m: 50 }]);
  assert.ok(!/NaN|Infinity/.test(flat));
});

test('tableau : part contrôlée avec sa couverture', () => {
  assert.strictEqual(E.coverageText({ routed_km: 197.2, profile_km: 190.5, coverage_pct: 95 }), '197,2 pour 190,5 km (95 %)');
  assert.strictEqual(E.coverageText(null), '—');
});

// Issue #695 : jamais plus de 2 décimales à l'écran (« 9,300000000000004 »
// sur 1967), ni dans les données publiées.
test('EF.dec arrondit au-delà de 2 décimales, garde la forme sinon', () => {
  assert.strictEqual(EF.dec(9.300000000000004), '9,3');
  assert.strictEqual(EF.dec('124.89999999999999'), '124,9');
  assert.strictEqual(EF.dec(12.345), '12,35');
  assert.strictEqual(EF.dec('12.0'), '12,0', 'un toFixed reste tel quel');
  assert.strictEqual(EF.dec(-0.125), '-0,13');
  assert.strictEqual(EF.dec(null), null);
  assert.strictEqual(EF.dec('—'), '—');
});

test('textes d’écart et de couverture sans décimales parasites', () => {
  const c = { routed_km: 124.89999999999999, profile_km: 9.300000000000004, delta_pct: 1.2345, coverage_pct: 80, within: true, tolerance_pct: 5 };
  for (const t of [E.checkText(c), E.coverageText(c), E.deltaText(c), E.kmText({ km: 41.500000001, km_printed: true })]) {
    assert.doesNotMatch(t, /\d[,.]\d{3,}/, t);
  }
});

test('données publiées : km du contrôle arrondis au dixième', () => {
  const ep = require('../pipeline/editionPages');
  for (const year of ep.editionIndex().map((e) => e.year)) {
    for (const s of ep.editionPage(year).stages) {
      if (!s.check) continue;
      for (const k of ['routed_km', 'profile_km']) {
        assert.strictEqual(s.check[k], Math.round(s.check[k] * 10) / 10, `${year}/${s.key} ${k} = ${s.check[k]}`);
      }
    }
  }
});

test('EF.labelCells : intitulé de colonne sur chaque cellule, colspan compris (#695)', () => {
  const td = (colSpan = 1) => ({ colSpan, dataset: {} });
  const row1 = [td(), td(), td()];
  const row2 = [td(2), td()];
  const table = {
    querySelectorAll: (sel) => (sel === 'thead th'
      ? ['#', 'Étape', 'Km'].map((t) => ({ textContent: ` ${t} ` }))
      : [{ children: row1 }, { children: row2 }]),
  };
  EF.labelCells(table);
  assert.deepStrictEqual(row1.map((c) => c.dataset.label), ['#', 'Étape', 'Km']);
  assert.deepStrictEqual(row2.map((c) => c.dataset.label), [undefined, 'Km']);
});

test('EF.dec : arrondi exact (1,005 → 1,01) ; coordonnées gardées à 6 décimales (relecture adverse #695)', () => {
  assert.strictEqual(EF.dec(1.005), '1,01');
  assert.strictEqual(EF.dec(-0.004), '0');
  assert.strictEqual(EF.dec(48.856614, 6), '48,856614');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'traces.js'), 'utf8');
  assert.match(src, /EF\.dec\(z\.lat, 6\)/);
  assert.match(src, /EF\.dec\(z\.lon, 6\)/);
});
