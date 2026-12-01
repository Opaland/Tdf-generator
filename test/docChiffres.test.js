'use strict';
// Chiffres de la documentation (story 41.3b, issue #658 ; reprise du test
// `doc-chiffres` de Netatmo). Un chiffre qui dérive à chaque ajout ne se
// fige pas dans la doc ; un chiffre qui reste se compare à sa source.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
const plat = (t) => t.replace(/\s+/g, ' ');
const pkg = JSON.parse(lire('package.json'));

// Jobs de ci.yml, chaque valeur de matrice comptant pour un check.
function checksCi(yml) {
  const lignes = yml.split('\n');
  const debut = lignes.indexOf('jobs:');
  assert.ok(debut >= 0, 'ci.yml sans « jobs: »');
  let total = 0;
  let job = null;
  let matrice = false;
  const jobs = {};
  for (const l of lignes.slice(debut + 1)) {
    const m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (m) { job = m[1]; jobs[job] = 1; matrice = false; continue; }
    if (/^\S/.test(l)) break;
    if (/^\s+matrix:\s*$/.test(l)) { matrice = true; continue; }
    const mat = /^\s+[A-Za-z0-9_-]+:\s*\[(.+)\]\s*$/.exec(l);
    if (job && matrice && mat) { jobs[job] = mat[1].split(',').length; matrice = false; }
  }
  for (const n of Object.values(jobs)) total += n;
  return total;
}

test('les dépendances citées par la revue globale sont celles de package.json', () => {
  const t = plat(lire('.claude/skills/revue-globale/SKILL.md'));
  const m = /(\d+) dépendances directes [^(]*\(([^)]*)\) \+ (\d+) en dev \(([^)]*)\)/.exec(t);
  assert.ok(m, 'phrase des dépendances introuvable');
  const noms = (s) => [...s.matchAll(/`([^`]+)`/g)].map((x) => x[1]).sort();
  const deps = Object.keys(pkg.dependencies).sort();
  const dev = Object.keys(pkg.devDependencies).sort();
  assert.strictEqual(Number(m[1]), deps.length, 'nombre de dépendances directes');
  assert.deepStrictEqual(noms(m[2]), deps);
  assert.strictEqual(Number(m[3]), dev.length, 'nombre de dépendances de développement');
  assert.deepStrictEqual(noms(m[4]), dev);
});

test('le nombre de checks de CI requis cité dans CLAUDE.md est celui de ci.yml', () => {
  const m = /les (\d+) checks de CI requis/.exec(plat(lire('CLAUDE.md')));
  assert.ok(m, 'phrase des checks introuvable');
  assert.strictEqual(Number(m[1]), checksCi(lire('.github/workflows/ci.yml')));
});

test('les chiffres qui dérivent à chaque ajout ne sont pas figés', () => {
  assert.doesNotMatch(plat(lire('docs/TESTING.md')), /\d+ fichiers dans `test\/`/);
  assert.doesNotMatch(plat(lire('docs/PRD.md')), /\d+ vérifications de bout en bout/);
  assert.doesNotMatch(plat(lire('.claude/skills/porte/SKILL.md')), /\d+ vérifications/);
  assert.doesNotMatch(lire('.github/workflows/ci.yml'), /\d+ checks/);
});

test('checksCi compte la matrice', () => {
  const yml = 'on: push\njobs:\n  test:\n    strategy:\n      matrix:\n        node-version: [20, 22]\n  lint:\n    runs-on: x\n';
  assert.strictEqual(checksCi(yml), 3);
});

test('toute mention « N dépendances directes » de la doc dit le bon nombre', () => {
  const n = Object.keys(pkg.dependencies).length;
  const fichiers = ['README.md', ...fs.readdirSync(path.join(RACINE, 'docs')).filter((f) => f.endsWith('.md'))
    .filter((f) => f !== 'SPRINT-STATUS.md' && f !== 'APPRENTISSAGES.md').map((f) => `docs/${f}`)];
  let vus = 0;
  for (const f of fichiers) {
    for (const m of plat(lire(f)).matchAll(/(\d+) dépendances directes/g)) {
      vus++;
      assert.strictEqual(Number(m[1]), n, `${f} : « ${m[0]} »`);
    }
  }
  assert.ok(vus >= 2, 'mentions attendues dans BRIEF.md et PRESENTATION.md');
});
