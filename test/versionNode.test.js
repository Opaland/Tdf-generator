'use strict';
// Story 42.7 : Node 22 au minimum, annoncé à l'identique partout.
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('package.json et package-lock.json exigent Node 22 au minimum', () => {
  assert.strictEqual(JSON.parse(lire('package.json')).engines.node, '>=22');
  assert.strictEqual(JSON.parse(lire('package-lock.json')).packages[''].engines.node, '>=22');
});

test('la CI teste le minimum (22) et la LTS 26', () => {
  assert.match(lire('.github/workflows/ci.yml'), /^ {8}node-version: \[22, 26\]$/m);
});

test('le README annonce le même minimum', () => {
  const readme = lire('README.md');
  assert.match(readme, /22 ou plus récente/);
  assert.match(readme, /doit afficher v22 ou plus/);
});
