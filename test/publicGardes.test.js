'use strict';
// Issue #1101, mode public : bornes des identifiants, mur d'accès avant les
// gros lecteurs de corps, trace importée protégée, guide à jour des routes
// réservées.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-public-gardes-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
process.env.ETAPEFORGE_PUBLIC = '1';
process.env.ETAPEFORGE_ADMIN_EMAILS = 'admin@example.org';
process.env.ETAPEFORGE_ADMIN_TOKEN = 'jeton-amorcage-test';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

let appServer;
let base;
let admin;
let membre;
const MDP = 'motdepasse-solide';

async function appel(method, p, body, { cookie, type = 'application/json' } = {}) {
  if (p.startsWith('/api/auth/')) require('../backend/auth').attempts.clear(); // limiteur hors sujet ici
  const r = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': type, ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
}
const inscrire = async (email, extra) => {
  const r = await appel('POST', '/api/auth/register', { email, password: MDP, ...extra });
  assert.strictEqual(r.status, 200);
  return r.headers.get('set-cookie').match(/ef_session=[^;]+/)[0];
};

before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
  admin = await inscrire('admin@example.org', { admin_token: 'jeton-amorcage-test' });
  membre = await inscrire('membre@example.org');
});
after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('email de plus de 254 caractères, mot de passe de plus de 1024 : 400 avant la regex et le hachage', async () => {
  for (const route of ['/api/auth/register', '/api/auth/login']) {
    const email = await appel('POST', route, { email: `a@${'.'.repeat(12000)}@`, password: MDP });
    assert.strictEqual(email.status, 400, route);
    assert.match(email.body.error, /254/, route);
    const mdp = await appel('POST', route, { email: 'membre@example.org', password: 'x'.repeat(1025) });
    assert.strictEqual(mdp.status, 400, route);
    assert.match(mdp.body.error, /1024/, route);
  }
  // Aux bornes exactes, l'inscription et la connexion passent.
  const email = `${'a'.repeat(254 - '@example.org'.length)}@example.org`;
  const password = 'é'.repeat(1024);
  assert.strictEqual((await appel('POST', '/api/auth/register', { email, password })).status, 200);
  assert.strictEqual((await appel('POST', '/api/auth/login', { email, password })).status, 200);
});

test('/api/auth ne lit que quelques Ko : 413 au-delà', async () => {
  const r = await appel('POST', '/api/auth/login', { email: `a@${'.'.repeat(80000)}@`, password: MDP });
  assert.strictEqual(r.status, 413);
});

test('sans session : 401 sans lire le corps, en-têtes de sécurité compris', async () => {
  // Corps illisible ou trop gros : un lecteur passé avant le mur rendrait 400 ou 413.
  for (const [p, corps, type] of [
    ['/api/stages', '{illisible', 'application/json'],
    ['/api/backup/import', '{illisible', 'application/json'],
    ['/api/import/gpx', 'x'.repeat(31 * 1024 * 1024), 'application/gpx+xml'],
    ['/api/import/fit', 'x'.repeat(31 * 1024 * 1024), 'application/octet-stream'],
  ]) {
    const r = await appel('POST', p, corps, { type });
    assert.strictEqual(r.status, 401, p);
    assert.ok(r.headers.get('content-security-policy'), p);
    assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff', p);
  }
});

test('avec session : un corps de plusieurs Mo est toujours lu', async () => {
  const r = await appel('POST', '/api/stages', { name: 'x'.repeat(3 * 1024 * 1024), waypoints: [] }, { cookie: membre });
  assert.strictEqual(r.status, 400);
  assert.match(r.body.error, /name : 200 caractères/);
});

test('trace importée : un membre ne peut ni la remplacer ni la perdre par un PUT ; un admin la remplace', async () => {
  const db = require('../backend/db').getDb();
  const gpx = '<gpx><trk><trkseg><trkpt lat="43.30" lon="-0.37"><ele>200</ele></trkpt><trkpt lat="43.31" lon="-0.36"><ele>210</ele></trkpt><trkpt lat="43.32" lon="-0.35"><ele>220</ele></trkpt></trkseg></trk></gpx>';
  const { id } = (await appel('POST', '/api/import/gpx?name=Sortie', gpx, { cookie: membre, type: 'application/gpx+xml' })).body;
  const routeur = () => db.prepare('SELECT router FROM tracks WHERE stage_id = ?').get(id).router;
  const waypoints = [{ label: 'A', kind: 'start', lat: 43.3, lon: -0.37 }, { label: 'B', kind: 'finish', lat: 43.32, lon: -0.35 }];
  assert.strictEqual((await appel('PUT', `/api/stages/${id}`, { waypoints }, { cookie: membre })).status, 200);
  assert.strictEqual(routeur(), 'trace', 'le PUT garde la trace');

  const generer = (body, cookie) => appel('POST', `/api/stages/${id}/generate`, body, { cookie });
  assert.strictEqual((await generer({ remplacerTrace: true }, membre)).status, 403);
  assert.strictEqual((await generer({}, membre)).status, 409, 'sans la demande : refus habituel');
  assert.strictEqual(routeur(), 'trace');

  assert.strictEqual((await generer({ remplacerTrace: true }, admin)).status, 202);
  for (let i = 0; i < 200 && routeur() === 'trace'; i++) await new Promise((r) => setTimeout(r, 25));
  assert.notStrictEqual(routeur(), 'trace');
});

test('docs/DEPLOY-PUBLIC.md liste exactement les routes réservées à l\'admin', () => {
  const { ADMIN_ROUTES } = require('../backend/server');
  const guide = fs.readFileSync(path.join(__dirname, '../docs/DEPLOY-PUBLIC.md'), 'utf8');
  const debut = guide.indexOf('ces routes exigent un compte');
  const fin = guide.indexOf('Restent ouverts à tout compte');
  assert.ok(debut > 0 && fin > debut, 'section trouvée');
  const citees = [...guide.slice(debut, fin).matchAll(/`([A-Z]+) (\/api\/[^`\s]+)`/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepStrictEqual(citees.sort(), ADMIN_ROUTES.map(([m, r]) => `${m.toUpperCase()} ${r}`).sort());
});

test('hors de /api, aucun corps n\'est lu : pas d\'analyse d\'un gros corps anonyme (#1101)', async () => {
  // Un JSON illisible rendrait 400 s'il était analysé.
  for (const p of ['/nimporte', '//api/stages']) {
    const r = await fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":' });
    assert.strictEqual(r.status, 404, p);
  }
});
