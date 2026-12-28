'use strict';
// Fiche d'étape : un seul écart à la française (#1051), récit demandé
// seulement s'il existe (#1052).

const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { test, after } = require('node:test');
const assert = require('node:assert');

const ROOT = path.join(__dirname, '..');
const EF = require('../frontend/common.js');
global.EF = Object.assign(Object.create(EF), { qs: () => null });
const { detailControle, recitADemander } = require('../frontend/stage.js');
const { runChecks } = require('../pipeline/checks');

test('#1051 : le contrôle affiché donne le même écart que le bandeau, à la virgule', () => {
  const st = { official_distance_km: 221.5, generated_distance_km: 224.5 };
  const item = { id: 'distance', detail: 'officielle 221.5 km / reconstitution 224.5 km (écart +1.3 %, tolérance ±5 %)' };
  assert.strictEqual(detailControle(item, st),
    `officielle 221,5 km / reconstitution 224,5 km (écart ${EF.formatDelta(EF.distanceDelta(221.5, 224.5))}, tolérance ±5 %)`);
  // Les autres contrôles ne sont pas réécrits.
  assert.strictEqual(detailControle({ id: 'autre', detail: 'v1.5' }, st), 'v1.5');
});

test('#1051 : un nouveau contrôle calcule l\'écart sur la distance enregistrée (au dixième)', () => {
  // 202,749 km, enregistré 202,7 : le bandeau dit +1,3 %, le calcul avant arrondi disait +1,4 %.
  const d = runChecks({ waypointsOnTrack: [], climbs: [], samples: [], stage: { official_distance_km: 200 }, distanceM: 202749 })
    .items.find((i) => i.id === 'distance').detail;
  assert.ok(d.includes(`reconstitution 202,7 km (écart ${EF.formatDelta(EF.distanceDelta(200, 202.7))}`), d);
});

test('#1052 : sur le site publié, le récit n\'est demandé que si la fiche l\'annonce', () => {
  assert.strictEqual(recitADemander({}, true), false);
  assert.strictEqual(recitADemander({ recit: true }, true), true);
  assert.strictEqual(recitADemander({}, false), true); // serveur local : la route répond toujours
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-lot5g3-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('#1052 : build-site marque les fiches qui ont un data/recit-<id>.json, et elles seules', () => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: path.join(dir, 'dist') };
  // Récit « à jour » simulé pour la première étape seulement (processus à part).
  const script = `
    const recits = require(${JSON.stringify(path.join(ROOT, 'pipeline/recits'))});
    const routes = require(${JSON.stringify(path.join(ROOT, 'backend/routes/recits'))});
    routes.itineraireDe = (db, id) => (id === 1 ? { year: 1978, key: '1' } : null);
    recits.currentNarrative = () => ({ text: 'Récit.', model: 'faux' });
    const { getDb } = require(${JSON.stringify(path.join(ROOT, 'backend/db'))});
    const db = getDb();
    for (const n of ['A', 'B']) db.prepare("INSERT INTO stages (name, state) VALUES (?, 'done')").run(n);
    process.argv[1] = ${JSON.stringify(path.join(ROOT, 'scripts/build-site.js'))};
    require('module').runMain();`;
  execFileSync(process.execPath, ['-e', script], { env, stdio: 'pipe', timeout: 120000 });
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(dir, 'dist', 'data', f), 'utf8'));
  assert.strictEqual(lire('stage-1.json').recit, true);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'data', 'recit-1.json')));
  assert.strictEqual(lire('stage-2.json').recit, undefined);
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'data', 'recit-2.json')));
});
