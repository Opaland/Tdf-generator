'use strict';
// Une étape personnelle (créée à la main ou trace importée) rangée dans une
// édition du Tour n'en est pas une étape : ni clé, ni « Tour de France … ».
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-perso-test-${process.pid}`);
const { test, after } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');

const edition = { year: 1978, name: 'Tour de France 1978', is_custom: 0, category: 'hommes' };

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('sans clé d’étape, ni onglet ni nom de fichier ne disent « Tour de France »', () => {
  assert.strictEqual(EF.nomEtapeEdition('Ma sortie', edition, undefined), 'Ma sortie');
  assert.strictEqual(EF.nomEtapeEdition('Ma sortie', edition, null), 'Ma sortie');
  assert.strictEqual(EF.nomGpxFiche({ stage: { id: 7 }, edition }), 'etape-7.gpx');
});

test('étape créée dans l’éditeur ou trace importée : pas de clé, et les vraies étapes gardent leur numéro', async () => {
  const { app } = require('../backend/server');
  const db = require('../backend/db').getDb();
  const ed = db.prepare("INSERT INTO editions (year, name, is_custom, source) VALUES (1978, 'Tour de France 1978', 0, '{}')").run().lastInsertRowid;
  const ins = db.prepare("INSERT INTO stages (edition_id, stage_order, name, state, source) VALUES (?, ?, ?, 'done', ?)");
  const vraie = ins.run(ed, 12, 'Étape 12 : A → B', '{"villes":"wikipedia"}').lastInsertRowid;
  const persos = [
    ins.run(ed, null, 'Créée sans numéro', null).lastInsertRowid,
    ins.run(ed, 12, 'Créée au numéro 12', null).lastInsertRowid,
    ins.run(ed, 3, 'Ma trace', '{"trace":"import"}').lastInsertRowid,
  ];
  const sansNumero = ins.run(ed, null, 'Importée sans numéro', '{"villes":"wikipedia"}').lastInsertRowid;
  const pt = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m) VALUES (?, ?, ?, ?, 2, 100)');
  for (const id of [vraie, ...persos, sansNumero]) { pt.run(id, 0, 0, 45); pt.run(id, 1, 1000, 45.01); }
  const server = await new Promise((r) => { const s = app.listen(4361, '127.0.0.1', () => r(s)); });
  try {
    const base = 'http://127.0.0.1:4361/api/stages/';
    assert.strictEqual((await (await fetch(base + vraie)).json()).cle_etape, '12');
    for (const id of [...persos, sansNumero]) {
      const full = await (await fetch(base + id)).json();
      assert.strictEqual(full.cle_etape, undefined, full.stage.name);
      const r = await fetch(`${base}${id}/export.gpx`);
      assert.match(r.headers.get('content-disposition'), new RegExp(`filename="etape-${id}\\.gpx"`), full.stage.name);
      assert.match(await r.text(), new RegExp(`<name>${full.stage.name}</name>`));
    }
  } finally {
    server.close();
  }
});
