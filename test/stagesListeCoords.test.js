'use strict';
// Issue #710 : la liste des étapes porte le départ et l'arrivée (premier et
// dernier point placés) pour proposer l'étape la plus proche — jamais pour
// une trace importée, dont le départ peut être un domicile (relecture
// adverse : des points de passage posés sur une trace sortaient bruts).
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-stagescoords-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

let appServer;
let base;
let getDb;

before(async () => {
  const { app } = require('../backend/server');
  ({ getDb } = require('../backend/db'));
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});

after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

function etape(db, name, router) {
  const id = db.prepare("INSERT INTO stages (name, state) VALUES (?, 'done')").run(name).lastInsertRowid;
  const w = db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon) VALUES (?, ?, ?, ?, ?, ?)');
  w.run(id, 0, 'A', 'start', 45, 6);
  w.run(id, 1, 'sans position', 'via', null, null);
  w.run(id, 2, 'B', 'finish', 45.1, 6.2);
  if (router) db.prepare("INSERT INTO tracks (stage_id, geojson, distance_m, router) VALUES (?, '{}', 1000, ?)").run(id, router);
  return id;
}

test('GET /api/stages : départ et arrivée d’une étape, rien pour une trace', async () => {
  const db = getDb();
  const officielle = etape(db, 'Officielle', 'osrm');
  const trace = etape(db, 'Ma sortie', 'trace');
  const rows = await (await fetch(`${base}/api/stages`)).json();
  const o = rows.find((r) => r.id === officielle);
  assert.deepStrictEqual([o.start_lat, o.start_lon, o.end_lat, o.end_lon], [45, 6, 45.1, 6.2]);
  const t = rows.find((r) => r.id === trace);
  assert.deepStrictEqual([t.start_lat, t.start_lon, t.end_lat, t.end_lon], [null, null, null, null]);
});
