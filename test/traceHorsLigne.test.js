'use strict';
// Traces importées et drapeau « données synthétiques » : avant #1106, toute
// trace importée hors ligne le recevait, altitudes réelles comprises (les
// anciennes le gardent) ; et la fiche d'une trace sans altitudes disait « étape reconstituée ».
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-trace-hl-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, after } = require('node:test');
const assert = require('node:assert');
const { importTrackAsStage } = require('../pipeline/importTrack');
const { loadStageFull } = require('../pipeline/generate');
const { getDb, migrate } = require('../backend/db');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const trace = (ele) => Array.from({ length: 200 }, (_, i) => ({ lat: 45 + i * 0.0005, lon: 6, ele }));
const horsLigne = (id) => loadStageFull(id).stage.checks.offline;
/** État laissé par l'ancien import : drapeau posé quelles que soient les altitudes. */
function commeAvant(id) {
  const db = getDb();
  const checks = JSON.parse(db.prepare('SELECT checks FROM stages WHERE id = ?').get(id).checks);
  db.prepare('UPDATE stages SET checks = ? WHERE id = ?').run(JSON.stringify({ ...checks, offline: true }), id);
}

test('base existante : aucune ancienne trace n\'est réécrite', async () => {
  const reelle = await importTrackAsStage(trace(500), { source: 'gpx' });
  const simulee = await importTrackAsStage(trace(null), { source: 'gpx' });
  commeAvant(reelle);
  assert.strictEqual(horsLigne(reelle), true);
  const db = getDb();
  db.pragma('user_version = 11');
  migrate(db);
  // Rien ne dit d'où viennent les altitudes d'une ancienne trace : le drapeau
  // reste (le simulateur a changé, le recalculer ferait passer des altitudes
  // inventées pour réelles).
  assert.strictEqual(horsLigne(reelle), true);
  assert.strictEqual(horsLigne(simulee), true);
});

test('fiche : une trace aux altitudes simulées n\'est pas dite reconstituée', () => {
  global.EF = Object.assign(Object.create(require('../frontend/common.js')), { qs: () => null });
  const { texteHorsLigne } = require('../frontend/stage.js');
  const t = texteHorsLigne({ track: { router: 'trace' } });
  assert.match(t, /altitudes simulées/);
  assert.doesNotMatch(t, /reconstitu/);
  assert.match(texteHorsLigne({ track: { router: 'brouter' } }), /étape reconstituée avec le simulateur/);
  assert.match(texteHorsLigne({ track: null }), /étape reconstituée/);
});
