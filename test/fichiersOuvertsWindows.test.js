'use strict';
// Windows refuse de supprimer un fichier ouvert (EBUSY, EPERM) : le build du
// site et les tests à base jetable ferment leur base avant de l'effacer.
// Simulé sous Linux par test/helpers/fichiersOuvertsWindows.js ; sous Windows,
// les fichiers visés portent eux-mêmes la preuve.

const os = require('os');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { test, after } = require('node:test');
const assert = require('node:assert');
const { removeSync } = require('../pipeline/fsPortable');

const ROOT = path.join(__dirname, '..');
const SIMULATEUR = path.join(__dirname, 'helpers', 'fichiersOuvertsWindows.js');
const SANS_PROC = !fs.existsSync('/proc/self/fd') && 'Linux seulement (/proc/self/fd)';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-ouverts-'));
after(() => removeSync(dir));

/** Lance node avec le simulateur, transmis à ses propres processus enfants. */
function simule(args, env = {}) {
  const propre = { ...process.env, ...env, NODE_OPTIONS: `--require ${JSON.stringify(SIMULATEUR)}` };
  delete propre.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, args, { cwd: ROOT, env: propre, encoding: 'utf8', timeout: 180000 });
}

test('le simulateur refuse bien de supprimer un fichier ouvert', { skip: SANS_PROC }, () => {
  const f = path.join(dir, 'ouvert');
  const r = simule(['-e', `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(f)}, ''); fs.openSync(${JSON.stringify(f)});
    fs.unlinkSync(${JSON.stringify(f)});`]);
  assert.match(r.stderr, /EBUSY/);
});

test('build-site efface sa copie de la base sans la laisser ouverte', { skip: SANS_PROC }, () => {
  const data = path.join(dir, 'data');
  const env = { ETAPEFORGE_DATA_DIR: data, ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: path.join(dir, 'dist') };
  const base = simule(['-e', 'require("./backend/db").getDb()'], env);
  assert.strictEqual(base.status, 0, base.stderr);
  const r = simule(['scripts/build-site.js'], env);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /EBUSY/);
});

for (const fichier of ['lot5G4.test.js', 'parcoursTranscrit.test.js']) {
  test(`${fichier} ferme sa base avant d'effacer son dossier`, { skip: SANS_PROC }, () => {
    const r = simule(['--test', '--test-reporter=tap', path.join('test', fichier)]);
    assert.strictEqual(r.status, 0, r.stdout.split('\n').filter((l) => /EPERM|EBUSY|^not ok|^# fail/.test(l.trim())).join('\n'));
  });
}
