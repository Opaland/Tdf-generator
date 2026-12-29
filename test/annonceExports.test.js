'use strict';
// Parcours annoncé (Tour 2027) : le GPX, le roadbook, le KML et le TCX disent
// que la course est à venir et que seuls départ et arrivée sont connus.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-annonce-exports-${process.pid}`);
const { test, after } = require('node:test');
const assert = require('node:assert');
const { stageToGpx, stageToKml, stageToTcx, stageToRoadbookHtml, loadExportable } = require('../backend/exports');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

function etape(edSource, stageSource) {
  const db = require('../backend/db').getDb();
  const ed = db.prepare('INSERT INTO editions (year, name, is_custom, source) VALUES (2027, ?, 0, ?)').run('Tour de France 2027', edSource).lastInsertRowid;
  const id = db.prepare(`INSERT INTO stages (edition_id, stage_order, name, state, source, official_distance_km, generated_distance_km)
    VALUES (?, 1, 'Étape 1 : A → B', 'done', ?, 180, 150)`).run(ed, stageSource).lastInsertRowid;
  const pt = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m) VALUES (?, ?, ?, ?, 2, 100)');
  pt.run(id, 0, 0, 45);
  pt.run(id, 1, 1000, 45.01);
  return id;
}

const exportsDe = (id) => {
  const full = loadExportable(id);
  return { gpx: stageToGpx(full), kml: stageToKml(full), tcx: stageToTcx(full), roadbook: stageToRoadbookHtml(id) };
};
const MENTION = /Parcours annoncé, course à venir/;
const CONNUS = /seules les villes de départ et d(’|'|&#39;|&apos;)arrivée sont connues/;

test('édition annoncée : les quatre exports le disent, sans parler de « parcours d’époque »', () => {
  for (const [nom, texte] of Object.entries(exportsDe(etape('{"annonce":"2026-10-22"}', '{"villes":"letour.fr"}')))) {
    assert.match(texte, MENTION, nom);
    assert.match(texte, CONNUS, nom);
    assert.match(texte, /n(’|'|&#39;|&apos;)est pas le parcours du Tour/, nom);
    assert.doesNotMatch(texte, /d(’|'|&#39;|&apos;)époque/, nom);
  }
});

test('édition courue, ou étape personnelle d’une édition annoncée : pas de mention', () => {
  for (const id of [etape('{}', '{"villes":"wikipedia"}'), etape('{"annonce":"2026-10-22"}', null)]) {
    for (const [nom, texte] of Object.entries(exportsDe(id))) assert.doesNotMatch(texte, MENTION, nom);
  }
});
