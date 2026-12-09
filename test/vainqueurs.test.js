'use strict';
// Issue #688 : vainqueur d'étape affiché sur la fiche, avec sa source
// (page Wikipédia de l'édition, CC BY-SA) ; rien sans vainqueur connu.
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
// frontend/stage.js lit EF.qs('id') au chargement : vrai EF, qs neutralisé.
global.EF = { ...require('../frontend/common.js'), qs: () => null };
const { vainqueurHtml } = require('../frontend/stage.js');
const { parseStagesFromHtml } = require('../pipeline/wikipedia');

const ED = { year: 1903, is_custom: 0, category: 'hommes' };

test('1903, étape 1 : vainqueur lu dans la page Wikipédia, affiché avec sa source', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'fixtures', 'wikipedia_1903_en.html'), 'utf8');
  const etapes = parseStagesFromHtml(html, 1903);
  assert.strictEqual(etapes[0].winner, 'Maurice Garin (FRA)');
  assert.ok(etapes.every((s) => typeof s.winner === 'string' && s.winner.length), 'vainqueur manquant');
  const h = vainqueurHtml({ vainqueur: etapes[0].winner }, ED);
  assert.match(h, /Vainqueur de l'étape : <b>Maurice Garin \(FRA\)<\/b>/);
  assert.match(h, /href="https:\/\/en\.wikipedia\.org\/wiki\/1903_Tour_de_France"/);
  assert.match(h, /CC BY-SA/);
});

test('sans vainqueur connu, édition perso ou d’une autre catégorie : rien', () => {
  assert.strictEqual(vainqueurHtml({ vainqueur: null }, ED), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: '  ' }, ED), '');
  assert.strictEqual(vainqueurHtml(null, ED), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: 'X' }, null), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: 'X' }, { year: 2026, is_custom: 1 }), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: 'X' }, { year: 2022, is_custom: 0, category: 'femmes' }), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: 'X' }, { year: '19x3', is_custom: 0 }), '');
});

test('étape à deux secteurs (1a, 1b) : chaque secteur garde son vainqueur', () => {
  const ligne = (n, w) => `<tr><td>${n}</td><td>1 July</td><td>A to B</td><td>100 km</td><td>Plain stage</td><td>${w}</td></tr>`;
  const html = `<html><body><h2 id="Route_and_stages">Route and stages</h2><table class="wikitable"><tr><th>Stage</th><th>Date</th><th>Course</th><th>Distance</th><th>Type</th><th>Winner</th></tr>${ligne('1a', 'Jan Raas (NED)')}${ligne('1b', 'Walter Planckaert (BEL)')}</table></body></html>`;
  const etapes = parseStagesFromHtml(html, 1978);
  assert.deepStrictEqual(etapes.map((s) => s.winner), ['Jan Raas (NED)', 'Walter Planckaert (BEL)']);
});

test('texte échappé (source importée d’une sauvegarde)', () => {
  const h = vainqueurHtml({ vainqueur: '<img src=x onerror=1> (FRA)' }, ED);
  assert.match(h, /&lt;img src=x onerror=1&gt; \(FRA\)/);
  assert.doesNotMatch(h, /<img/);
});

// Relecture adverse : la colonne Winner n'est pas toujours un coureur.
test('2026 (étapes à venir, « — ») et étape annulée (« no winner ») : rien', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'fixtures', 'wikipedia_2026_en.html'), 'utf8');
  const etapes = parseStagesFromHtml(html, 2026);
  assert.ok(etapes.length > 0);
  for (const e of etapes) assert.strictEqual(vainqueurHtml({ vainqueur: e.winner }, { ...ED, year: 2026 }, e.type), '', e.winner);
  assert.strictEqual(vainqueurHtml({ vainqueur: 'no winner' }, { ...ED, year: 2019 }), '');
});

test('2025 : chaque vainqueur est un coureur, affiché', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'pipeline', 'fixtures', 'wikipedia_2025_en.html'), 'utf8');
  const etapes = parseStagesFromHtml(html, 2025);
  assert.strictEqual(etapes.length, 21);
  for (const e of etapes) assert.match(vainqueurHtml({ vainqueur: e.winner }, { ...ED, year: 2025 }), /Vainqueur de l'étape : <b>[^<]+ \([A-Z]{3}\)<\/b>/, e.winner);
});

test('contre-la-montre par équipes : « Équipe victorieuse » ; une équipe ailleurs : rien', () => {
  assert.match(vainqueurHtml({ vainqueur: 'Molteni' }, { ...ED, year: 1971 }, 'clm par équipes'), /Équipe victorieuse : <b>Molteni<\/b>/);
  assert.strictEqual(vainqueurHtml({ vainqueur: 'Molteni' }, { ...ED, year: 1971 }, 'plaine'), '');
  assert.strictEqual(vainqueurHtml({ vainqueur: '—' }, { ...ED, year: 1971 }, 'clm par équipes'), '');
});

// Relecture adverse du 09/12 (#688) : cinq cellules de Wikipédia portent deux
// coureurs (1907/2, 1924/3, 1934/5, 1937/17, 1938/21) ; ce n'est pas un
// vainqueur unique.
test('vainqueurHtml : une cellule à deux coureurs n\'affiche rien', () => {
  assert.strictEqual(vainqueurHtml({ vainqueur: 'Emile Georget (FRA) Louis Trousselier (FRA)' }, ED), '');
  assert.notStrictEqual(vainqueurHtml({ vainqueur: 'Emile Georget (FRA)' }, ED), '');
});
