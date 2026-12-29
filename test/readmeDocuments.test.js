'use strict';
// La table des documents du README en omettait plusieurs (issue #1138).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..');

test('README : la table des documents cite chaque fichier de docs/', () => {
  const readme = fs.readFileSync(path.join(RACINE, 'README.md'), 'utf8');
  const debut = readme.indexOf('## Les documents du projet');
  assert.ok(debut >= 0, 'section « Les documents du projet » introuvable');
  const fin = readme.indexOf('\n## ', debut + 1);
  const section = readme.slice(debut, fin < 0 ? undefined : fin);
  const absents = fs.readdirSync(path.join(RACINE, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .filter((f) => !section.includes(`(./docs/${f})`));
  assert.deepStrictEqual(absents, []);
});
