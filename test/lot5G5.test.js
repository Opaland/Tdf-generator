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

test('#700 : un profil publié avant le contrôle des tunnels est corrigé au build', () => {
  const { corrigerTunnels } = require('../pipeline/correctionsProfil');
  // Montagne au-dessus d'un tunnel : têtes à 1 200 et 1 250 m, terrain à 3 756 m.
  const eles = [1180, 1190, 1200, 1900, 2600, 3200, 3756, 3400, 2700, 2000, 1500, 1330, 1250, 1240, 1230];
  const creer = (router) => {
    const id = db.prepare("INSERT INTO stages (name, state, total_ascent_m, checks) VALUES ('É', 'done', 5000, ?)")
      .run(JSON.stringify({ ok: true, items: [] })).lastInsertRowid;
    db.prepare("INSERT INTO tracks (stage_id, geojson, distance_m, router) VALUES (?, '{}', 3500, ?)").run(id, router);
    const s = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45.9, 6.9, ?, ?)');
    eles.forEach((e, i) => s.run(id, i, i * 250, e, e));
    const c = db.prepare('INSERT INTO climbs (stage_id, name, start_km, end_km, summit_ele_m, max_gradient) VALUES (?, ?, ?, ?, ?, ?)');
    c.run(id, 'Côte de Chamonix-Mont-Blanc', 0.5, 1.5, 3756, 99);
    return id;
  };
  const routee = creer('brouter');
  const importee = creer('trace'); // à pied ou en VTT, la pente peut être réelle
  assert.strictEqual(corrigerTunnels(db), 1);
  const haut = (id) => db.prepare('SELECT max(ele_raw_m) m, max(ele_smooth_m) l FROM elevation_samples WHERE stage_id = ?').get(id);
  assert.ok(haut(routee).m <= 1250 && haut(routee).l <= 1250, JSON.stringify(haut(routee)));
  assert.strictEqual(haut(importee).m, 3756);
  const st = db.prepare('SELECT total_ascent_m, checks FROM stages WHERE id = ?').get(routee);
  assert.ok(st.total_ascent_m < 100, String(st.total_ascent_m));
  assert.strictEqual(db.prepare('SELECT count(*) n FROM climbs WHERE stage_id = ?').get(routee).n, 0);
  assert.strictEqual(db.prepare('SELECT count(*) n FROM climbs WHERE stage_id = ?').get(importee).n, 1);
  assert.ok(db.prepare('SELECT count(*) n FROM km_analysis WHERE stage_id = ?').get(routee).n > 0);
  assert.match(st.checks, /"id":"tunnels-corriges"/);
  assert.strictEqual(corrigerTunnels(db), 0, 'rien à refaire');
  assert.match(lire('scripts/build-site.js'), /corrigerTunnels\(db\)/);
});
