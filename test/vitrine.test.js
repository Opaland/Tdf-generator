'use strict';
// Ce que l'accueil et le catalogue des côtes affirment (issues #699, #915) :
// pas de fiche d'étape reconstituée en vitrine (« Cahors → Hautacam » 1994
// y figurait sans sa montée finale), une accroche aux années lues dans les
// données, et un catalogue sans côtes aux chiffres impossibles (« Côte de
// Chamonix-Mont-Blanc » à 3756 m).
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const { accrocheAccueil } = require('../scripts/build-site.js');

const lire = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('côte aberrante : sommet au-dessus du toit du Tour, ou plus de 20 % sur plus de 3 km', () => {
  assert.ok(EF.coteAberrante({ summit_ele_m: 3756, avg_gradient: 30.6, length_km: 9.8 }));
  // Relevées sur le catalogue publié le 26/12/2026 : pente plausible, altitude impossible.
  assert.ok(EF.coteAberrante({ summit_ele_m: 2934, avg_gradient: 6.1, length_km: 12 }), 'Côte de Modane');
  assert.ok(EF.coteAberrante({ summit_ele_m: 900, avg_gradient: 21, length_km: 3.1 }));
  // Le toit du Tour (cime de la Bonette, 2802 m) et un mur court restent.
  assert.ok(!EF.coteAberrante({ summit_ele_m: 2802, avg_gradient: 6.6, length_km: 24 }));
  assert.ok(!EF.coteAberrante({ summit_ele_m: 300, avg_gradient: 22, length_km: 1.2 }));
  const toits = require('../pipeline/data/toit_wikipedia.json').toits.map((t) => t.altitude_m).filter(Number.isFinite);
  assert.ok(Math.max(...toits) < EF.SOMMET_MAX_M, 'aucun toit du Tour au-dessus du seuil');
});

test('records des cols : montées aberrantes exclues et comptées', () => {
  const rows = [
    { name: 'Côte de Chamonix-Mont-Blanc', summit_ele_m: 3756, avg_gradient: 30.6, length_km: 9.8 },
    { name: 'Côte de Modane', summit_ele_m: 2934, avg_gradient: 6.1, length_km: 12 },
    { name: 'Col du Galibier', summit_ele_m: 2642, avg_gradient: 6.9, length_km: 18 },
    { name: 'Mur court', summit_ele_m: 300, avg_gradient: 22, length_km: 1.2 },
    { name: 'Tourmalet', summit_ele_m: 2115, avg_gradient: 7.4, length_km: 19 },
  ];
  const r = EF.recordsCols(rows);
  assert.strictEqual(r.highest.name, 'Col du Galibier');
  assert.strictEqual(r.longest.name, 'Tourmalet');
  assert.strictEqual(r.steepest.name, 'Mur court', 'pente forte sur moins de 3 km : gardée');
  assert.deepStrictEqual(r.exclues.map((c) => c.name), ['Côte de Chamonix-Mont-Blanc', 'Côte de Modane']);
  assert.deepStrictEqual(EF.recordsCols([]), { highest: null, steepest: null, longest: null, exclues: [] });
});

test('catalogue : les côtes aberrantes sortent de la liste, leur nombre et la raison sont écrits', () => {
  const rows = [
    { name: 'Côte de Modane', summit_ele_m: 2934, avg_gradient: 6.1, length_km: 12 },
    { name: 'Côte de Modane', summit_ele_m: 2930, avg_gradient: 6, length_km: 12 },
    { name: 'Col du Galibier', summit_ele_m: 2642, avg_gradient: 6.9, length_km: 18 },
  ];
  const { gardees, ecartees } = EF.trierCotes(rows);
  assert.deepStrictEqual(gardees.map((c) => c.name), ['Col du Galibier']);
  const texte = EF.cotesEcarteesTexte(ecartees);
  assert.match(texte, /^2 côtes détectées sont écartées de ce catalogue/);
  assert.match(texte, /2850 m/);
  assert.match(texte, /\(Côte de Modane\)/, 'un nom répété n’est cité qu’une fois');
  assert.strictEqual(EF.cotesEcarteesTexte([]), '');
  const cols = lire('frontend', 'cols.js');
  assert.match(cols, /EF\.trierCotes\(EF\.climbsIndex\(climbs\)\)/, 'la liste part des côtes gardées');
  assert.match(cols, /EF\.cotesEcarteesTexte\(ECARTEES\)/);
});

test('accueil : accroche aux années lues dans les données, jamais « depuis 1903 » pour le village par village', () => {
  const a = accrocheAccueil([1978, 1951, 2026]);
  assert.match(a, /village par village.*3 éditions, de 1951 à 2026/);
  assert.doesNotMatch(a, /village par village[^.]*depuis 1903/);
  assert.doesNotMatch(accrocheAccueil([]), /village par village/);
  // Relecture adverse : le palmarès n'est publié que pour les éditions
  // transcrites ; l'accroche ne le promet pas « depuis 1903 ».
  assert.doesNotMatch(a, /palmarès/);
  const build = lire('scripts', 'build-site.js');
  assert.match(build, /accrocheAccueil\(itineraries\.map\(\(e\) => e\.year\)\)/, 'l’accueil prend les années des éditions transcrites');
  assert.match(build, /<p class="accroche">\$\{esc\(accroche\)\}<\/p>/);
});

test('côtes aberrantes : écartées aussi du toit de la carte globale, signalées sur la fiche d’étape', () => {
  assert.match(lire('frontend', 'tourmap.js'), /EF\.trierCotes\(data\.stages\.flatMap/);
  assert.match(lire('frontend', 'stage.js'), /EF\.coteAberrante\(c\)/);
  assert.match(EF.cotesEcarteesTexte([{ name: 'x', summit_ele_m: 3000 }]), /Aucune route du Tour ne monte si haut/);
});

test('archives : un filtre qui ne garde rien le dit', () => {
  assert.match(lire('frontend', 'archives.js'), /if \(!dets\.length\) \{[\s\S]{0,400}Aucune édition n’a toutes ses étapes sourcées/);
});

test('accueil : plus de fiche d’étape reconstituée en vitrine', () => {
  const build = lire('scripts', 'build-site.js');
  assert.doesNotMatch(build, /choisirVitrine|demoStage/);
  assert.doesNotMatch(build, /depuis 1903, reconstitués village par village/);
});
