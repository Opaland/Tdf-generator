'use strict';
// Issue #699 : la vitrine du site public ne met en avant qu'une étape dont le
// tracé arrive bien au lieu nommé (« Cahors → Hautacam » 1994 finissait à
// 296 m près de Tarbes, sans la montée) ; les records du catalogue des cols
// excluent les montées aberrantes (« Côte de Chamonix-Mont-Blanc » à 3756 m,
// 30,6 % de moyenne).
const { test } = require('node:test');
const assert = require('node:assert');
const { arriveeAuLieu, choisirVitrine, ARRIVEE_MAX_M } = require('../pipeline/vitrine');
const EF = require('../frontend/common.js');

const etape = (id, name, fin, dernier) => ({
  stage: { id, name, state: 'done' },
  waypoints: [{ kind: 'start', lat: 43, lon: 0 }, { kind: 'finish', label: 'Arrivée', lat: fin[0], lon: fin[1] }],
  track: { geojson: { geometry: { coordinates: [[0, 43], [dernier[1], dernier[0]]] } } },
});

test('arriveeAuLieu : fin du tracé à moins de 500 m du lieu d’arrivée', () => {
  assert.strictEqual(ARRIVEE_MAX_M, 500);
  assert.strictEqual(arriveeAuLieu(etape(1, 'a', [42.9, 0.0], [42.902, 0.0])), true, '≈ 220 m');
  assert.strictEqual(arriveeAuLieu(etape(2, 'b', [42.9, 0.0], [42.91, 0.0])), false, '≈ 1,1 km');
  assert.strictEqual(arriveeAuLieu({ ...etape(3, 'c', [42.9, 0], [42.9, 0]), track: null }), false, 'sans tracé');
  assert.strictEqual(arriveeAuLieu({ ...etape(4, 'd', [42.9, 0], [42.9, 0]), waypoints: [] }), false, 'sans arrivée placée');
  // Arrivée non placée : jamais remplacée par le départ (relecture adverse).
  assert.strictEqual(arriveeAuLieu({ ...etape(6, 'f', [0, 0], [43.0001, 0]), waypoints: [{ kind: 'start', lat: 43, lon: 0 }, { kind: 'finish', lat: null, lon: null }] }), false);
  // Arrivée au sommet : dernier waypoint de type col.
  const sommet = { ...etape(5, 'e', [0, 0], [42.9, 0.001]), waypoints: [{ kind: 'start', lat: 43, lon: 0 }, { kind: 'col', lat: 42.9, lon: 0 }] };
  assert.strictEqual(arriveeAuLieu(sommet), true);
  assert.strictEqual(arriveeAuLieu({ ...sommet, waypoints: [{ kind: 'start', lat: 43, lon: 0 }, { kind: 'col', lat: 42.95, lon: 0 }] }), false);
});

test('choisirVitrine : la préférée seulement si elle arrive au lieu, sinon la première qui y arrive', () => {
  const hautacamFausse = etape(1740, 'Cahors → Hautacam', [42.96, -0.0], [43.23, 0.07]);
  const bonne = etape(12, 'Pau → Laruns', [42.99, -0.42], [42.9905, -0.4205]);
  const autre = etape(13, 'X → Y', [44, 1], [44.001, 1]);
  assert.strictEqual(choisirVitrine([hautacamFausse, bonne, autre], /hautacam/i).stage.id, 12);
  const hautacamBonne = etape(50, 'Pau → Hautacam', [42.96, -0.0], [42.9605, -0.0]);
  assert.strictEqual(choisirVitrine([bonne, hautacamBonne], /hautacam/i).stage.id, 50);
  assert.strictEqual(choisirVitrine([hautacamFausse], /hautacam/i), null, 'aucune fiable : pas de vitrine');
});

test('records des cols : montées aberrantes (> 20 % de moyenne sur > 3 km) exclues et comptées', () => {
  const rows = [
    { name: 'Côte de Chamonix-Mont-Blanc', summit_ele_m: 3756, avg_gradient: 30.6, length_km: 9.8 },
    { name: 'Col du Galibier', summit_ele_m: 2642, avg_gradient: 6.9, length_km: 18 },
    { name: 'Mur court', summit_ele_m: 300, avg_gradient: 22, length_km: 1.2 },
    { name: 'Tourmalet', summit_ele_m: 2115, avg_gradient: 7.4, length_km: 19 },
  ];
  const r = EF.recordsCols(rows);
  assert.strictEqual(r.highest.name, 'Col du Galibier');
  assert.strictEqual(r.longest.name, 'Tourmalet');
  assert.strictEqual(r.steepest.name, 'Mur court', 'pente forte sur moins de 3 km : gardée');
  assert.deepStrictEqual(r.exclues.map((c) => c.name), ['Côte de Chamonix-Mont-Blanc']);
  assert.deepStrictEqual(EF.recordsCols([]), { highest: null, steepest: null, longest: null, exclues: [] });
});

test('accueil du site public : la vitrine passe par choisirVitrine, et cols.js par EF.recordsCols', () => {
  const fs = require('fs');
  const path = require('path');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8'), /choisirVitrine\(/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8'), /stages\.find\(\(s\) => \/hautacam\/i\.test\(s\.name\)\) \|\| stages\[0\]/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'cols.js'), 'utf8'), /EF\.recordsCols\(/);
});
