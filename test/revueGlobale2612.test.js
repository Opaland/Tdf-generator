'use strict';
// Revue globale du 26/12/2026 (issue #949) : toutes les routes lisent leur
// identifiant d'URL par la même garde stricte. `parseInt` lisait
// « 66;drop table » comme 66 : la suppression visait une étape réelle.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-revue2612-test-${process.pid}`);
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
// Suffixes qu'un `parseInt` ignorait : chacun visait l'identifiant entier.
const PIEGES = (id) => [`${id}%3Bdrop%20table`, `${id}abc`, `${id}e3`, `${id}.5`, `%20${id}`, `0${id}`];

test('idUrl : entier strictement positif, sinon 404', () => {
  const { idUrl } = require('../backend/apiHelpers');
  assert.strictEqual(idUrl('66'), 66);
  for (const raw of ['66;drop table', '66abc', '1e3', '6.5', ' 66', '066', '0', '-1', '', undefined, 66, ['66']]) {
    assert.throws(() => idUrl(raw, 'Étape introuvable'), (e) => e.status === 404 && e.message === 'Étape introuvable', String(raw));
  }
});

test('étape : suppression, lecture, étapes proches et exports refusent un identifiant suivi d’autre chose', async () => {
  const r = await json('POST', '/api/stages', { name: 'Cible', waypoints: [{ label: 'Pau' }, { label: 'Tarbes' }] });
  const { id } = await r.json();
  const routes = ['', '/similar', '/export.json', '/export.gpx', '/export.tcx', '/export.kml', '/export.html', '/roadbook.html', '/site'];
  for (const raw of PIEGES(id)) {
    assert.strictEqual((await json('DELETE', `/api/stages/${raw}`)).status, 404, `DELETE ${raw}`);
    for (const suite of routes) {
      const g = await fetch(`${base}/api/stages/${raw}${suite}`);
      assert.strictEqual(g.status, 404, `GET ${raw}${suite}`);
      assert.match(g.headers.get('content-type') || '', /json/, `GET ${raw}${suite}`);
    }
  }
  // L'étape est toujours là, et l'adresse exacte répond.
  assert.strictEqual((await fetch(`${base}/api/stages/${id}`)).status, 200);
  assert.strictEqual((await fetch(`${base}/api/stages/${id}/export.json`)).status, 200);
  assert.strictEqual((await json('DELETE', `/api/stages/${id}`)).status, 200);
  assert.strictEqual((await fetch(`${base}/api/stages/${id}`)).status, 404);
});

test('édition : lecture, carte et mini-site refusent un identifiant suivi d’autre chose', async () => {
  const r = await json('POST', '/api/editions', { name: 'Tour test', year: 2031 });
  assert.strictEqual(r.status, 200);
  const { id } = await r.json();
  for (const raw of PIEGES(id)) {
    for (const suite of ['', '/mapdata', '/export.html', '/site']) {
      assert.strictEqual((await fetch(`${base}/api/editions/${raw}${suite}`)).status, 404, `GET ${raw}${suite}`);
    }
  }
  for (const suite of ['', '/mapdata', '/export.html', '/site']) {
    assert.strictEqual((await fetch(`${base}/api/editions/${id}${suite}`)).status, 200, `GET ${id}${suite}`);
  }
});

test('plus aucune route ne lit un paramètre d’URL avec parseInt', () => {
  const dir = path.join(__dirname, '../backend');
  const fichiers = [...fs.readdirSync(dir), ...fs.readdirSync(path.join(dir, 'routes')).map((f) => `routes/${f}`)].filter((f) => f.endsWith('.js'));
  assert.ok(fichiers.length > 10);
  for (const f of fichiers) {
    assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /parseInt\(req\.params/, f);
  }
});
