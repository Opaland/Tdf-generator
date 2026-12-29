'use strict';
// Réglages d'environnement : documentés, et sans danger quand ils sont faux.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { reglageEntier } = require('../pipeline/reglageNombre');

const RACINE = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
const js = (dir) => fs.readdirSync(path.join(RACINE, dir), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.js')).map((e) => fs.readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('\n');
const code = ['backend', 'pipeline', 'scripts'].map(js).join('\n');
const noms = (t) => [...new Set(t.match(/ETAPEFORGE_[A-Z]+(?:_[A-Z]+)*/g))].sort();

test('docs/VARIABLES.md liste exactement les variables ETAPEFORGE_* du code', () => {
  const lignes = lire('docs/VARIABLES.md').split('\n').filter((l) => l.startsWith('| `')).map((l) => l.split('|')[1]).join('\n');
  assert.deepStrictEqual(noms(lignes), noms(code));
});

test('le guide Synology autorise au pare-feu chaque service sondé par le diagnostic', () => {
  const guide = lire('docs/SYNOLOGY.md');
  const liste = guide.slice(guide.indexOf('pare-feu sortant'), guide.indexOf('CONTINUITE-APIS.md'));
  const hotes = [...`${lire('pipeline/diagnostic.js')}${lire('pipeline/routing.js')}${lire('pipeline/communes.js')}`.matchAll(/'https:\/\/([a-z0-9.-]+)/g)].map((m) => m[1]);
  assert.ok(hotes.includes('brouter.de') && hotes.includes('geo.api.gouv.fr'));
  assert.deepStrictEqual([...new Set(hotes)].filter((h) => !liste.includes(`\`${h}\``)), []);
});

test('reglageEntier : défaut pour une valeur vide, illisible ou sous la borne', (t) => {
  t.mock.method(console, 'warn', () => {});
  const lireN = (v, o) => reglageEntier('N', 7, { env: { N: v }, ...o });
  assert.deepStrictEqual([undefined, '', '  ', 'sept', '7 jours', '1.5', '-1', '0', 'Infinity', '2147483648'].map((v) => lireN(v)), Array(10).fill(7));
  assert.strictEqual(console.warn.mock.callCount(), 7);
  assert.strictEqual(lireN(' 12 '), 12);
  assert.strictEqual(lireN('0', { min: 0 }), 0);
});

test('PORT illisible ou hors borne : 4567, au lieu d\'un plantage au démarrage', () => {
  assert.match(lire('backend/server.js'), /reglageEntier\('PORT', 4567, \{ min: 0, max: 65535 \}\)/);
});

test('ETAPEFORGE_BACKUP_KEEP=-1 n\'efface aucune sauvegarde (toutes l\'étaient)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-keep-'));
  try {
    const dest = path.join(dir, 'b');
    fs.mkdirSync(dest);
    for (let j = 1; j <= 3; j++) fs.writeFileSync(path.join(dest, `etapeforge-2026-12-0${j}T00-00-00-000Z.sqlite`), '');
    execFileSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(RACINE, 'backend/backup.js'))}).pruneOldBackups(${JSON.stringify(dest)})`],
      { env: { ...process.env, ETAPEFORGE_DATA_DIR: dir, ETAPEFORGE_BACKUP_KEEP: '-1' }, stdio: ['ignore', 'ignore', 'ignore'] });
    assert.strictEqual(fs.readdirSync(dest).length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('un délai de connecteur illisible garde 15 s au lieu d\'abandonner aussitôt', () => {
  for (const [f, n] of [['strava', 'STRAVA'], ['suunto', 'SUUNTO']]) {
    assert.match(lire(`backend/${f}.js`), new RegExp(`reglageEntier\\('${n}_TIMEOUT_MS', 15000\\)`));
  }
});
