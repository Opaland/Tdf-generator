'use strict';
// Workflow de tag et de version (demande de Cédric du 28/12/2026).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { notesDeVersion } = require('../scripts/notes-version');

const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'version.yml'), 'utf8');

test('notes de version : les 3 points de la version, rien si elle est inconnue', () => {
  const l = [{ version: '9.0.0', title: 'T', resume: ['a', 'b', 'c'] }];
  assert.strictEqual(notesDeVersion(l, '9.0.0'), '- a\n- b\n- c\n');
  assert.strictEqual(notesDeVersion(l, '9.0.1'), null);
});

test('le workflow ne publie qu\'après une CI verte d\'un push sur main de ce dépôt, sans écraser un tag', () => {
  assert.match(yml, /workflows: \[CI\]/);
  assert.match(yml, /conclusion == 'success'/);
  assert.match(yml, /workflow_run\.event == 'push'/);
  assert.match(yml, /head_repository\.full_name == github\.repository/);
  assert.match(yml, /branches: \[main\]/);
  assert.match(yml, /contents: write/);
  assert.doesNotMatch(yml, /--force|git push -f/);
  // Le commit tagué doit avoir sa propre CI verte, pas seulement le dernier.
  assert.match(yml, /commits\/\$commit\/check-runs/);
  assert.match(yml, /\[ "\$verte" = true \]/);
});
