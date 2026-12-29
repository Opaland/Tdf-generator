'use strict';
// Issue #1127 : titres d'onglet et noms de GPX disent l'année et l'étape.
// Les titres des pages sont vérifiés au navigateur par scripts/e2e-smoke.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-titres-test-${process.pid}`);
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const { stageToGpx } = require('../backend/exports');

const edition = { year: 1978, name: 'Tour de France 1978', is_custom: 0, category: 'hommes' };
const fiche = (extra = {}) => ({
  stage: { id: 53, name: 'Étape 12 : A → B' }, edition, cle_etape: '12a',
  samples: [], waypoints: [], climbs: [], track: { geojson: { geometry: { coordinates: [[2, 45], [2.1, 45.1]] } } },
  ...extra,
});

test('nom d’une étape d’édition : année et clé ; tour personnel inchangé', () => {
  assert.strictEqual(EF.nomEtapeEdition('Étape 12 : A → B', edition, '12a'), 'Tour de France 1978, étape 12a : A → B');
  assert.strictEqual(EF.nomEtapeEdition('Prologue : A', edition, '0'), 'Tour de France 1978, prologue : A');
  assert.strictEqual(EF.nomEtapeEdition('Étape 1 : A → B', { ...edition, year: 2023, category: 'femmes' }, '1'), 'Tour de France Femmes 2023, étape 1 : A → B');
  assert.strictEqual(EF.nomEtapeEdition('Sortie', { ...edition, is_custom: 1, year: null }, null), 'Sortie');
});

test('GPX reconstitué : fichier, métadonnées et trace disent l’année et l’étape', () => {
  assert.strictEqual(EF.nomGpxFiche(fiche()), 'tour-de-france-1978-etape-12a.gpx');
  assert.strictEqual(EF.nomGpxFiche(fiche({ edition: null })), 'etape-53.gpx');
  assert.strictEqual(EF.nomGpxFiche(fiche({ cle_etape: undefined })), 'etape-53.gpx');
  const gpx = stageToGpx(fiche());
  assert.strictEqual((gpx.match(/<name>Tour de France 1978, étape 12a : A → B<\/name>/g) || []).length, 2);
});

test('API locale : la fiche porte la clé de l’étape et le GPX téléchargé la nomme (demi-étapes)', async () => {
  const { app } = require('../backend/server');
  const db = require('../backend/db').getDb();
  const ed = db.prepare("INSERT INTO editions (year, name, is_custom, source) VALUES (1978, 'Tour de France 1978', 0, '{}')").run().lastInsertRowid;
  const ins = db.prepare(`INSERT INTO stages (edition_id, stage_order, name, state, source) VALUES (?, ?, ?, 'done', '{"villes":"wikipedia"}')`);
  ins.run(ed, 12, 'Étape 12 : A → B');
  const id = ins.run(ed, 12, 'Étape 12 : B → C').lastInsertRowid;
  const pt = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m) VALUES (?, ?, ?, ?, 2, 100)');
  pt.run(id, 0, 0, 45);
  pt.run(id, 1, 1000, 45.01);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/stages/${id}`;
    assert.strictEqual((await (await fetch(base)).json()).cle_etape, '12b');
    const r = await fetch(`${base}/export.gpx`);
    assert.match(r.headers.get('content-disposition'), /filename="tour-de-france-1978-etape-12b\.gpx"/);
    assert.match(await r.text(), /<name>Tour de France 1978, étape 12b : B → C<\/name>/);
  } finally {
    server.close();
    require('../backend/db').closeDb();
    fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
  }
});
