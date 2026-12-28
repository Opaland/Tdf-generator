'use strict';
// Modifier une étape sans perdre son tracé (story 44.28, issues #985 et #587).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-enregistrer-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
delete process.env.ETAPEFORGE_PUBLIC;

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { corpsSansRegenerer } = require('../frontend/editor.js');

let appServer;
let base;
const send = async (method, p, body) => {
  const r = await fetch(`${base}${p}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
};
const lire = async (id) => (await fetch(`${base}/api/stages/${id}`)).json();
async function importer() {
  const pts = Array.from({ length: 60 }, (_, i) => `<trkpt lat="${42.7 + i * 0.001}" lon="9.45"><ele>${10 + i}</ele></trkpt>`).join('');
  const r = await fetch(`${base}/api/import/gpx?name=gt20`, { method: 'POST', headers: { 'Content-Type': 'application/gpx+xml' }, body: `<gpx><trk><trkseg>${pts}</trkseg></trk></gpx>` });
  return (await r.json()).id;
}

before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});
after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('une trace importée reçoit nom, date, type, statut et tour : le tracé ne bouge pas', async () => {
  const id = await importer();
  const avant = await lire(id);
  const tour = (await send('POST', '/api/editions', { name: 'GT20', is_custom: 1 })).json.id;
  const r = await send('PUT', `/api/stages/${id}`, { name: 'Bastia → Centuri', date: '2026-08-01', stage_type: 'montagne', status: 'projet', edition_id: tour });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  const apres = await lire(id);
  assert.deepStrictEqual([apres.stage.name, apres.stage.date, apres.stage.stage_type, apres.stage.status, apres.stage.edition_id, apres.stage.state], ['Bastia → Centuri', '2026-08-01', 'montagne', 'projet', tour, 'done']);
  assert.deepStrictEqual(apres.track, avant.track);
  assert.deepStrictEqual(apres.samples, avant.samples);
  assert.deepStrictEqual(apres.waypoints, avant.waypoints);
  await send('PUT', `/api/stages/${id}`, { effacer: ['date', 'edition_id'], status: '' });
  const vide = (await lire(id)).stage;
  assert.deepStrictEqual([vide.date, vide.edition_id, vide.status, vide.name], [null, null, '', 'Bastia → Centuri']);
});

test('une trace rangée dans une édition du Tour survit à son réimport', async () => {
  const id = await importer();
  const db = require('../backend/db').getDb();
  const ed = db.prepare("INSERT INTO editions (year, name, is_custom, category) VALUES (1903, 'Tour de France 1903', 0, 'hommes')").run().lastInsertRowid;
  assert.strictEqual((await send('PUT', `/api/stages/${id}`, { edition_id: ed })).status, 200);
  assert.strictEqual((await send('POST', '/api/editions/import', { year: 1903 })).status, 200, 'la trace ne bloque pas le réimport');
  const apres = await lire(id);
  assert.deepStrictEqual([apres.stage.state, apres.stage.edition_id, apres.track.router], ['done', null, 'trace']);
});

test('trace remplacée : l’étape n’est plus une sortie', async () => {
  const id = await importer();
  const db = require('../backend/db').getDb();
  db.prepare("UPDATE stages SET city_hint = 'MonVillage', elapsed_time_s = 3600, avg_hr_bpm = 140 WHERE id = ?").run(id);
  await send('PUT', `/api/stages/${id}`, { waypoints: [{ label: 'Pau', kind: 'start', lat: 43.3, lon: -0.37 }, { label: 'Tarbes', kind: 'finish', lat: 43.23, lon: 0.07 }] });
  await require('../pipeline/generate').generateStage(id, { remplacerTrace: true });
  const { stage, track } = await lire(id);
  assert.notStrictEqual(track.router, 'trace');
  assert.deepStrictEqual([stage.source, stage.city_hint, stage.elapsed_time_s, stage.avg_hr_bpm], [null, null, null, null]);
});

test('effacer un champ inconnu : refus, sans rien écrire', async () => {
  const id = await importer();
  const nom = (await lire(id)).stage.name;
  for (const body of [{ effacer: ['name'] }, { effacer: 'date' }]) {
    assert.strictEqual((await send('PUT', `/api/stages/${id}`, { name: 'Autre', ...body })).status, 400, JSON.stringify(body));
  }
  assert.strictEqual((await lire(id)).stage.name, nom);
});

test('corps envoyé par l’éditeur : vider un champ, sans jamais envoyer les points', () => {
  const vide = { name: ' ', date: '', stage_type: '', status: '', edition_id: '' };
  assert.deepStrictEqual(corpsSansRegenerer(vide, true), { name: null, date: null, stage_type: null, status: '', edition_id: null, effacer: ['date', 'edition_id'] });
  assert.deepStrictEqual(corpsSansRegenerer(vide, false).effacer, ['edition_id'], 'date stockée illisible : gardée');
  assert.deepStrictEqual(corpsSansRegenerer({ ...vide, date: '2026-08-01', edition_id: '7' }, true), { name: null, date: '2026-08-01', stage_type: null, status: '', edition_id: 7, effacer: [] });
});

test('page du tour : pas de bouton « Régénérer » sur une trace importée', () => {
  global.EF = require('../frontend/common.js');
  global.window = global.window || {};
  const { stageRow } = require('../frontend/archives.js');
  const s = { id: 3, name: 'Bastia → Centuri', state: 'done', generated_distance_km: 50, checks: null };
  assert.match(stageRow({ ...s, source: null }), /data-gen="3"/);
  assert.doesNotMatch(stageRow({ ...s, source: { trace: 'gpx' } }), /data-gen/);
});

test('#1070 : enregistrer une étape importée ne réécrit ni son nom ni son type traduits', async () => {
  const db = require('../backend/db').getDb();
  const id = db.prepare("INSERT INTO stages (name, stage_type, state, source) VALUES ('Étape 3 : Dunkirk → Ghent', 'Flat stage', 'done', ?)")
    .run(JSON.stringify({ villes: 'wikipedia' })).lastInsertRowid;
  const base_ = () => db.prepare('SELECT name, stage_type, status FROM stages WHERE id = ?').get(id);
  const lu = (await lire(id)).stage;
  assert.strictEqual(lu.name, 'Étape 3 : Dunkerque → Gand');
  const r = await send('PUT', `/api/stages/${id}`, { name: lu.name, stage_type: lu.stage_type, status: 'projet' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  assert.deepStrictEqual(base_(), { name: 'Étape 3 : Dunkirk → Ghent', stage_type: 'Flat stage', status: 'projet' });
  // Un nom et un type changés à la main sont écrits.
  await send('PUT', `/api/stages/${id}`, { name: 'Ma Gand', stage_type: 'montagne' });
  assert.deepStrictEqual(base_(), { name: 'Ma Gand', stage_type: 'montagne', status: 'projet' });
});

test('A5 : la fiche d\'une étape importée montre les points en français, la base garde le libellé source', async () => {
  const db = require('../backend/db').getDb();
  const id = db.prepare("INSERT INTO stages (name, state, source) VALUES ('Étape 4', 'draft', ?)")
    .run(JSON.stringify({ villes: 'wikipedia' })).lastInsertRowid;
  const w = db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind) VALUES (?, ?, ?, ?)');
  w.run(id, 0, 'Geneva', 'start');
  w.run(id, 1, 'Lyon', 'finish');
  const lu = (await lire(id)).waypoints;
  assert.deepStrictEqual(lu.map((p) => [p.label, p.label_affiche]), [['Geneva', 'Genève'], ['Lyon', undefined]]);
  const EF = require('../frontend/common.js');
  global.EF = Object.assign(Object.create(EF), { qs: () => null });
  global.EFTrace = require('../frontend/trace.js');
  const { pointsAffiches } = require('../frontend/stage.js');
  assert.deepStrictEqual(pointsAffiches(lu).map((p) => p.label), ['Genève', 'Lyon']);
});
