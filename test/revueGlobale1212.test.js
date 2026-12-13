'use strict';
// Revue globale du 12/12/2026 (issue #837) : sauvegarde mal formée refusée,
// identifiants d'étape stricts, génération d'une étape inexistante refusée,
// longueurs et nombre de points bornés, pas d'en-tête X-Powered-By.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-revue1212-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

let server;
let base;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const json = (method, route, body) => fetch(`${base}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const nbEtapes = async () => (await (await fetch(`${base}/api/stages`)).json()).length;
async function creer(name = 'Étape test') {
  const r = await json('POST', '/api/stages', { name, waypoints: [{ label: 'Pau' }, { label: 'Tarbes' }] });
  assert.strictEqual(r.status, 200);
  return (await r.json()).id;
}

test('sauvegarde : table inconnue, table non liste ou aucune table connue → 400, base intacte', async () => {
  await creer();
  const avant = await nbEtapes();
  assert.ok(avant >= 1);
  for (const tables of [{ stages: 'oops' }, {}, { stage: [] }, { stages: [], inconnue: [] }]) {
    const r = await json('POST', '/api/backup/import', { confirm: true, tables });
    assert.strictEqual(r.status, 400, JSON.stringify(tables));
  }
  assert.strictEqual(await nbEtapes(), avant, 'aucune table vidée');
});

test('sauvegarde complète réimportée telle quelle : toujours acceptée', async () => {
  const dump = await (await fetch(`${base}/api/backup/export`)).json();
  const r = await json('POST', '/api/backup/import', { confirm: true, tables: dump.tables });
  assert.strictEqual(r.status, 200);
});

test('identifiant d\'étape non strict (1e3, abc, 0) → 404, jamais l\'étape 1', async () => {
  const id = await creer('Cible');
  for (const raw of [`${id}e3`, 'abc', '0', `${id}.5`]) {
    assert.strictEqual((await json('PUT', `/api/stages/${raw}`, { name: 'piégé' })).status, 404, `PUT ${raw}`);
    assert.strictEqual((await json('POST', `/api/stages/${raw}/generate`)).status, 404, `generate ${raw}`);
  }
  const st = await (await fetch(`${base}/api/stages/${id}`)).json();
  assert.strictEqual(st.stage ? st.stage.name : st.name, 'Cible');
});

test('génération d\'une étape inexistante → 404 (pas de 202 ni de notification d\'échec)', async () => {
  assert.strictEqual((await json('POST', '/api/stages/987654/generate')).status, 404);
});

test('plus de 2 000 points → 400', async () => {
  const waypoints = Array.from({ length: 2001 }, (_, i) => ({ label: `P${i}` }));
  assert.strictEqual((await json('POST', '/api/stages', { name: 'Trop long', waypoints })).status, 400);
});

test('configuration Strava et Suunto : champ de plus de 500 caractères → 400', async () => {
  for (const route of ['/api/strava/config', '/api/suunto/config']) {
    assert.strictEqual((await json('POST', route, { client_id: 'x'.repeat(501) })).status, 400, route);
  }
});

test('pas d\'en-tête X-Powered-By', async () => {
  const r = await fetch(`${base}/api/status`);
  assert.strictEqual(r.headers.get('x-powered-by'), null);
});

test('PUT : waypoints présents mais invalides → 400, points inchangés ; absents ou null → acceptés (#844, F4)', async () => {
  const id = await creer('Points gardés');
  const points = async () => (await (await fetch(`${base}/api/stages/${id}`)).json()).waypoints.map((w) => w.label);
  const avant = await points();
  assert.deepStrictEqual(avant, ['Pau', 'Tarbes']);
  for (const waypoints of ['a', [{ lat: 'a' }], [], [{ label: 'Seul' }], { 0: { label: 'A' } }, 3]) {
    const r = await json('PUT', `/api/stages/${id}`, { name: 'renommée ?', waypoints });
    assert.strictEqual(r.status, 400, JSON.stringify(waypoints));
  }
  assert.deepStrictEqual(await points(), avant);
  const full = await (await fetch(`${base}/api/stages/${id}`)).json();
  assert.notStrictEqual(full.stage?.name ?? full.name, 'renommée ?', 'rien écrit avant le refus');
  assert.strictEqual((await json('PUT', `/api/stages/${id}`, { name: 'Renommée' })).status, 200);
  assert.strictEqual((await json('PUT', `/api/stages/${id}`, { name: 'Renommée 2', waypoints: null })).status, 200);
  assert.deepStrictEqual(await points(), avant);
  assert.strictEqual((await json('PUT', `/api/stages/${id}`, { waypoints: [{ label: 'Lourdes' }, { label: 'Pau' }, { label: 'Tarbes' }] })).status, 200);
  assert.deepStrictEqual(await points(), ['Lourdes', 'Pau', 'Tarbes']);
});
