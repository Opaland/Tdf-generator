'use strict';
// Modèles d'issue et de PR (story 41.3a, issue #656) : la forme de la
// règle 11 d'AGENTS.md, gardée par un test.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const GH = path.join(__dirname, '..', '.github');
const lire = (f) => fs.readFileSync(path.join(GH, f), 'utf8');
const titres = (md) => md.split('\n').filter((l) => /^## /.test(l)).map((l) => l.slice(3).trim());
const enTete = (md) => {
  const m = md.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, 'en-tête YAML absent');
  return m[1];
};

test('modèle « Problème » : les trois sections de la règle 11', () => {
  const md = lire('ISSUE_TEMPLATE/probleme.md');
  assert.match(enTete(md), /^name: Problème$/m);
  assert.match(enTete(md), /^about: .+/m);
  assert.deepStrictEqual(titres(md), ['Constat', 'Scénario reproductible', 'Impact attendu']);
});

test('modèle « Story » : epic et critères d\'acceptation', () => {
  const md = lire('ISSUE_TEMPLATE/story.md');
  assert.match(enTete(md), /^name: Story$/m);
  const t = titres(md);
  assert.ok(t.includes('Epic'), t);
  assert.ok(t.includes('Critères d\'acceptation'), t);
});

test('modèle de PR : Closes, contenu, relecture et vérifications', () => {
  const md = lire('pull_request_template.md');
  assert.match(md, /^Closes #/m);
  assert.deepStrictEqual(titres(md), ['Contenu', 'Relecture adverse', 'Vérifications']);
  for (const cmd of ['npm test', 'npm run lint', 'npm run demo']) assert.ok(md.includes(cmd), cmd);
});
