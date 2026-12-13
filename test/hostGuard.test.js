'use strict';
// Garde d'hôte et d'origine du mode local (issue #836, revue globale du
// 12/12/2026) : CSRF et DNS rebinding.
const os = require('os');
const path = require('path');
const fs = require('fs');
const http = require('http');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-hostguard-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
process.env.ETAPEFORGE_HOSTS = 'etapeforge.maison.fr';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const G = require('../backend/hostGuard');

test('hôtes admis : boucle locale, IP, nom court, réseau privé, Tailscale, hôtes déclarés', () => {
  for (const h of ['localhost:4567', '127.0.0.1:4567', '[::1]:4567', '192.168.1.20:4567', '100.101.102.103', 'diskstation:4567',
    'nas.local', 'nas.lan:4567', 'nas.home.arpa', 'nas.internal', 'nas.tailnet-abc.ts.net:4567', 'app.localhost', 'ETAPEFORGE.maison.fr:4567']) {
    assert.ok(G.hoteAdmis(h, G.hotesDeclares()), h);
  }
});

test('hôtes refusés : nom de domaine public (rebinding), valeurs illisibles', () => {
  for (const h of ['rebind.evil.example:4567', 'evil.example', '127.0.0.1.nip.io', 'localhost.evil.example', '', undefined, '999.1.1.1', 'a b', 'x'.repeat(300)]) {
    assert.ok(!G.hoteAdmis(h, G.hotesDeclares()), String(h));
  }
});

test('écriture : même origine exigée d\'un navigateur, scripts sans Origin acceptés', () => {
  const req = (h) => ({ get: (k) => h[k] });
  assert.ok(G.memeOrigine(req({ Host: '127.0.0.1:4567' })));
  assert.ok(G.memeOrigine(req({ Host: '127.0.0.1:4567', Origin: 'http://127.0.0.1:4567', 'Sec-Fetch-Site': 'same-origin' })));
  assert.ok(!G.memeOrigine(req({ Host: '127.0.0.1:4567', Origin: 'http://evil.example' })));
  assert.ok(!G.memeOrigine(req({ Host: '127.0.0.1:4567', Origin: 'null' })));
  assert.ok(!G.memeOrigine(req({ Host: '127.0.0.1:4567', Origin: 'http://127.0.0.1:4568' })));
  assert.ok(!G.memeOrigine(req({ Host: '127.0.0.1:4567', 'Sec-Fetch-Site': 'cross-site' })));
});

test('schéma de l\'Origin non comparé : éditeur derrière un proxy HTTPS local accepté (#844, F3 écarté)', () => {
  // Tailscale serve ou le proxy inversé de DSM : le navigateur envoie
  // Origin https://…, le serveur reçoit du http avec le même Host, sans
  // X-Forwarded-Proto vérifié (hypothèse ; trust proxy n'est posé qu'en mode
  // public).
  // Comparer le schéma refuserait toutes les écritures de cette
  // configuration, que docs/SYNOLOGY.md recommande ; une origine de même nom
  // d'hôte vient d'une machine que ce nom (propre au réseau local) désigne.
  const req = (h) => ({ get: (k) => h[k] });
  assert.ok(G.memeOrigine(req({ Host: 'nas.tail1234.ts.net', Origin: 'https://nas.tail1234.ts.net', 'Sec-Fetch-Site': 'same-origin' })));
  assert.ok(!G.memeOrigine(req({ Host: 'nas.tail1234.ts.net', Origin: 'https://autre.tail1234.ts.net' })));
});

let server;
let port;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  port = server.address().port;
});
after(() => {
  server?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

/** Requête brute : fetch() ne laisse pas poser l'en-tête Host. */
function brut(method, route, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: route, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}
const GPX = '<?xml version="1.0"?><gpx version="1.1"><trk><trkseg><trkpt lat="45.1" lon="5.1"></trkpt><trkpt lat="45.2" lon="5.2"></trkpt></trkseg></trk></gpx>';

test('CSRF : import GPX en text/plain depuis une autre origine → 403, aucune étape créée', async () => {
  const avant = JSON.parse((await brut('GET', '/api/stages')).body).length;
  const r = await brut('POST', '/api/import/gpx?name=csrf', { 'Content-Type': 'text/plain', Origin: 'http://evil.example' }, GPX);
  assert.strictEqual(r.status, 403);
  assert.strictEqual(JSON.parse((await brut('GET', '/api/stages')).body).length, avant);
});

test('inscription et connexion protégées aussi, et un corps n\'est pas lu pour un hôte refusé (relecture adverse)', async () => {
  const corps = JSON.stringify({ email: 'a@b.fr', password: 'motdepasse12345' });
  for (const route of ['/api/auth/register', '/api/auth/login']) {
    const r = await brut('POST', route, { 'Content-Type': 'application/json', Origin: 'http://evil.example' }, corps);
    assert.strictEqual(r.status, 403, route);
    assert.strictEqual((await brut('POST', route, { Host: 'evil.example', 'Content-Type': 'application/json' }, corps)).status, 403, route);
  }
  // JSON malformé depuis un hôte refusé : 403 (garde), pas 400 (lecteur de corps).
  assert.strictEqual((await brut('POST', '/api/stages', { Host: 'evil.example', 'Content-Type': 'application/json' }, '{bad')).status, 403);
});

test('DNS rebinding : hôte étranger → 403, en lecture comme en écriture', async () => {
  const h = { Host: `rebind.evil.example:${port}` };
  assert.strictEqual((await brut('GET', '/api/backup/export', h)).status, 403);
  assert.strictEqual((await brut('DELETE', '/api/stages/1', h)).status, 403);
  assert.strictEqual((await brut('GET', '/api/status', h)).status, 403);
});

test('même origine, script sans Origin, NAS par son nom ou hôte déclaré : acceptés', async () => {
  const ok = await brut('POST', '/api/import/gpx?name=page', { 'Content-Type': 'text/plain', Origin: `http://127.0.0.1:${port}`, 'Sec-Fetch-Site': 'same-origin' }, GPX);
  assert.strictEqual(ok.status, 200, ok.body);
  assert.strictEqual((await brut('POST', '/api/import/gpx?name=curl', { 'Content-Type': 'text/plain' }, GPX)).status, 200);
  assert.strictEqual((await brut('GET', '/api/status', { Host: `diskstation:${port}` })).status, 200);
  assert.strictEqual((await brut('GET', '/api/status', { Host: `etapeforge.maison.fr:${port}` })).status, 200);
});

test('mode public : garde inactive (proxy HTTPS sous un vrai nom de domaine)', () => {
  const mw = G.gardeHote({ actif: false });
  let suivi = false;
  mw({ get: () => 'evil.example', method: 'POST' }, {}, () => { suivi = true; });
  assert.ok(suivi);
});
