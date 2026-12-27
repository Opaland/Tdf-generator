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
