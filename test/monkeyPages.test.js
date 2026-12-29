'use strict';
// Le monkey testing couvre toutes les pages (#1112) : la liste était restée à
// 8 pages quand le frontend en comptait 22.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PAGES } = require('../scripts/monkey');

test('chaque page de frontend/ est dans la liste du monkey, et réciproquement', () => {
  const attendues = fs.readdirSync(path.join(__dirname, '..', 'frontend')).filter((f) => f.endsWith('.html')).sort();
  const vues = new Set(PAGES.map((p) => p.path.split('?')[0].slice(1) || 'index.html'));
  assert.deepStrictEqual([...vues].sort(), attendues);
});

test('la page « tour (édition) » ouvre bien une édition', () => {
  assert.strictEqual(PAGES.find((p) => p.name === 'tour (édition)').path, '/tour.html?edition={edition}');
});

test('noms de page distincts : une observation désigne une seule page', () => {
  assert.strictEqual(new Set(PAGES.map((p) => p.name)).size, PAGES.length);
});
