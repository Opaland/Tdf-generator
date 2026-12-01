'use strict';
// Porte locale lue dans ci.yml (story 41.3c, issue #660).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { commandesCi } = require('../scripts/porte');

const CI = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');

test('la porte lit les commandes du vrai ci.yml, e2e compris', () => {
  const { commandes, sautes } = commandesCi(CI);
  for (const c of ['npm test', 'npm run demo', 'npm run lint', 'npm audit --audit-level=high', 'npm run e2e']) {
    assert.ok(commandes.includes(c), c);
  }
  assert.ok(!commandes.includes('npm ci'), 'installation sautée');
  assert.ok(!commandes.some((c) => /playwright install/.test(c)), 'installation sautée');
  assert.ok(!commandes.some((c) => /docker/.test(c)), 'job docker sauté');
  assert.deepStrictEqual(sautes, ['docker']);
  assert.strictEqual(new Set(commandes).size, commandes.length, 'sans doublon');
});

const yml = (etapes) => `on: push\njobs:\n  test:\n    runs-on: x\n    steps:\n${etapes}\n  docker:\n    steps:\n      - run: |\n          docker build .\n`;

test('une étape ajoutée à la CI rejoint la porte, dans l\'ordre', () => {
  const { commandes } = commandesCi(yml('      - run: npm ci\n      - run: npm test\n      - name: Nouveau\n        run: npm run nouveau\n'));
  assert.deepStrictEqual(commandes, ['npm test', 'npm run nouveau']);
});

test('un run: multiligne dans un job lu est refusé, pas mal lu', () => {
  assert.throws(() => commandesCi(yml('      - run: |\n          npm test\n')), /multiligne/);
  assert.throws(() => commandesCi(yml('      - name: x\n        run: >-\n          npm test\n')), /multiligne/);
});

test('ci.yml sans jobs ou sans commande : erreur explicite', () => {
  assert.throws(() => commandesCi('on: push\n'), /jobs/);
  assert.throws(() => commandesCi('jobs:\n  test:\n    steps:\n      - run: npm ci\n'), /aucune commande/);
});

test('le skill porte renvoie à npm run porte', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', '.claude', 'skills', 'porte', 'SKILL.md'), 'utf8');
  assert.match(skill, /npm run porte/);
  const pkg = require('../package.json');
  assert.strictEqual(pkg.scripts.porte, 'node scripts/porte.js');
});
