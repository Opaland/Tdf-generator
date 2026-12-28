'use strict';
// Lot 5, groupe 5 : #1021 (écart de distance signalé), #700 (altitudes de
// tunnel corrigées au build) et #728 (1994, arrivée à Hautacam).
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-lot5g5-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const EF = require('../frontend/common.js');
const { getDb } = require('../backend/db');

const db = getDb();
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('#1021 : au-delà de 20 % d’écart, le tracé est dit peu fiable', () => {
  const st = (o, g) => ({ official_distance_km: o, generated_distance_km: g });
  assert.strictEqual(EF.ecartFort(st(100, 121.8)), true);
  assert.strictEqual(EF.ecartFort(st(100, 75)), true);
  assert.strictEqual(EF.ecartFort(st(100, 119)), false);
  // Parcours non reconstitué : déjà dit à part ; sans distance : rien à comparer.
  assert.strictEqual(EF.ecartFort(st(100, 1)), false);
  assert.strictEqual(EF.ecartFort(st(null, 100)), false);
  const html = EF.ecartFortHtml(st(100, 121.8));
  assert.match(html, /Tracé peu fiable/);
  assert.match(html, /\+21,8 %/);
  assert.strictEqual(EF.ecartFortHtml(st(100, 101)), '');
});

test('#1021 : la liste des éditions compte les étapes très écartées', () => {
  const { listEditions } = require('../backend/routes/editions');
  const ed = db.prepare("INSERT INTO editions (year, name, source) VALUES (1903, 'Tour 1903', '{}')").run().lastInsertRowid;
  const s = db.prepare("INSERT INTO stages (edition_id, stage_order, name, state, official_distance_km, generated_distance_km) VALUES (?, ?, 'É', ?, ?, ?)");
  s.run(ed, 1, 'done', 100, 121.8);
  s.run(ed, 2, 'done', 100, 0.1); // non reconstituée : compte aussi
  s.run(ed, 3, 'done', 100, 103);
  s.run(ed, 4, 'draft', 100, 200);
  assert.strictEqual(listEditions(db).find((e) => e.id === ed).far_stage_count, 2);
});

test('#1021 : fiche, archives, carte d’édition et mini-sites le signalent', () => {
  assert.match(lire('frontend/stage.js'), /EF\.ecartFortHtml\(st\)/);
  assert.match(lire('frontend/archives.js'), /EF\.ecartFort\(s\)/);
  assert.match(lire('frontend/archives.js'), /far_stage_count/);
  assert.match(lire('frontend/tourmap.js'), /EF\.ecartFort\(s\)/);
  assert.strictEqual(lire('backend/exports.js').split('tracé peu fiable').length - 1, 2);
});
