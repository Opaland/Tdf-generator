'use strict';
// Montée à Express 5 (#1137) : ce qui change sans que la syntaxe des routes
// change. Sans lecteur de corps applicable, `req.body` vaut désormais
// `undefined` (et non `{}`) ; `?a[b]=1` n'est plus lu comme un objet.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-express5-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
delete process.env.ETAPEFORGE_PUBLIC;

const { test, before, after } = require('node:test');
const assert = require('node:assert');

let appServer;
let base;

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

test('POST /api/offline sans corps ou en texte : 200, pas 500', async () => {
  for (const init of [{}, { headers: { 'Content-Type': 'text/plain' }, body: 'x' }]) {
    const r = await fetch(`${base}/api/offline`, { method: 'POST', ...init });
    assert.strictEqual(r.status, 200);
  }
});

test('paramètre à crochets : ignoré, jamais un 500', async () => {
  for (const u of ['/api/geocode?q[a]=1', '/api/search/near?q[x]=1', '/api/strava/callback?code[a]=1']) {
    const r = await fetch(`${base}${u}`, { redirect: 'manual' });
    assert.ok(r.status < 500, `${u} : ${r.status}`);
  }
});
