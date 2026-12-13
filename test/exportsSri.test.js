'use strict';
// Mini-sites exportés (issue #844) : chaque chargement de Leaflet depuis
// unpkg porte son empreinte SRI, recalculée ici sur le paquet installé de la
// même version — un fichier modifié sur le CDN ne serait pas exécuté.

const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-exports-sri-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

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

const dist = path.dirname(require.resolve('leaflet/dist/leaflet.js'));
const sri = (f) => `sha384-${crypto.createHash('sha384').update(fs.readFileSync(path.join(dist, f))).digest('base64')}`;

test('empreintes SRI = fichiers leaflet@1.9.4 installés', () => {
  const { LEAFLET_SRI } = require('../backend/exports');
  assert.strictEqual(require('leaflet/package.json').version, '1.9.4', 'la version chargée depuis unpkg est figée à 1.9.4');
  assert.strictEqual(LEAFLET_SRI.js, sri('leaflet.js'));
  assert.strictEqual(LEAFLET_SRI.css, sri('leaflet.css'));
});

function verifierLeaflet(html) {
  const tags = html.match(/<(?:script|link)\b[^>]*unpkg\.com[^>]*>/g) || [];
  assert.strictEqual(tags.length, 2, `deux chargements de Leaflet : ${tags.join(' | ')}`);
  for (const tag of tags) {
    const f = /leaflet\.css/.test(tag) ? 'leaflet.css' : 'leaflet.js';
    assert.ok(tag.includes(`integrity="${sri(f)}"`), `empreinte absente ou fausse : ${tag}`);
    assert.match(tag, /crossorigin=""/);
  }
}

test('mini-site d\'étape et mini-site d\'édition : Leaflet chargé avec integrity et crossorigin', async () => {
  const ed = await (await fetch(`${base}/api/editions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Édition SRI', is_custom: 1 }),
  })).json();
  const st = await (await fetch(`${base}/api/stages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Étape SRI', edition_id: ed.id, waypoints: [{ label: 'Pau' }, { label: 'Tarbes' }] }),
  })).json();
  const r1 = await fetch(`${base}/api/stages/${st.id}/export.html`);
  assert.strictEqual(r1.status, 200);
  verifierLeaflet(await r1.text());
  const r2 = await fetch(`${base}/api/editions/${ed.id}/export.html`);
  assert.strictEqual(r2.status, 200);
  verifierLeaflet(await r2.text());
});
