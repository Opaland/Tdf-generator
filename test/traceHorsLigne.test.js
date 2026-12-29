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
  const t = texteHorsLigne({ track: { router: 'trace' }, stage: { checks: { altitudes_simulees: true } } });
  assert.match(t, /altitudes simulées/);
  assert.doesNotMatch(t, /reconstitu/);
  assert.match(texteHorsLigne({ track: { router: 'brouter' } }), /étape reconstituée avec le simulateur/);
  assert.match(texteHorsLigne({ track: null }), /étape reconstituée/);
});

test('fiche d\'une ancienne trace hors ligne : ni « synthétiques » ni « reconstituée »', async () => {
  global.EF = Object.assign(Object.create(require('../frontend/common.js')), { qs: () => null });
  const { texteHorsLigne } = require('../frontend/stage.js');
  const neuve = loadStageFull(await importTrackAsStage(trace(null), { source: 'gpx' }));
  assert.match(texteHorsLigne(neuve), /^altitudes simulées/);
  // Ancienne ligne : le drapeau ne dit pas si les altitudes viennent du fichier.
  const id = await importTrackAsStage(trace(500), { source: 'gpx' });
  commeAvant(id);
  const db = getDb();
  const checks = JSON.parse(db.prepare('SELECT checks FROM stages WHERE id = ?').get(id).checks);
  delete checks.altitudes_simulees;
  checks.items.find((i) => i.id === 'distance').label = 'Distance reconstituée';
  db.prepare('UPDATE stages SET checks = ? WHERE id = ?').run(JSON.stringify(checks), id);
  const ancienne = loadStageFull(id);
  assert.match(texteHorsLigne(ancienne), /ont pu être simulées/);
  for (const t of [texteHorsLigne(neuve), texteHorsLigne(ancienne), JSON.stringify(ancienne.stage.checks)]) {
    assert.doesNotMatch(t, /reconstitu|synthéti|étape créée/);
  }
});

test('badge et feuille de route d\'une trace : rien de « reconstituée »', async () => {
  const EF = require('../frontend/common.js');
  global.window = { EF_STATIC: true };
  try {
    assert.match(EF.stateBadge('done', { imported: true }), />importée</);
    assert.match(EF.stateBadge('done', { imported: true, ok: false }), />importée ⚠</);
    assert.match(EF.stateBadge('done', {}), />reconstituée</);
  } finally { delete global.window; }
  const id = await importTrackAsStage(trace(500), { source: 'gpx' });
  getDb().prepare('UPDATE tracks SET communes = ? WHERE stage_id = ?')
    .run(JSON.stringify({ stepM: 1000, communes: [{ km: 0, nom: 'Ville', departement: 'Ain' }] }), id);
  const { stageToRoadbookHtml } = require('../backend/exports');
  assert.doesNotMatch(stageToRoadbookHtml(id), /reconstitu/);
});

test('catalogue des côtes : une trace hors ligne n\'est pas dite « synthétique »', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'cols.js'), 'utf8');
  const debut = src.indexOf('function rowHtml');
  const rowHtml = new Function('EF', 'EFProfile', `${src.slice(debut, src.indexOf('\n}\n', debut) + 2)}; return rowHtml;`)(
    require('../frontend/common.js'), require('../frontend/profile.js'));
  const cote = { name: 'X', category: '2', length_km: 5, avg_gradient: 6, max_gradient: 8, score: 30, simulated: true };
  assert.match(rowHtml(cote, 0), /synthétique/);
  assert.doesNotMatch(rowHtml({ ...cote, trace: true }, 0), /synthétique/);
});
