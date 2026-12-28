'use strict';
// Communes de départ et d'arrivée d'une trace importée (#587) : proposées sur
// demande, écrites seulement après acceptation, jamais dans une zone de
// confidentialité.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-extremites-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

const geocode = require('../pipeline/geocode');
const appels = [];
let reponse = null; // réponse imposée au géocodeur, sinon le vrai (hors ligne)
const vrai = geocode.reverseGeocode;
geocode.reverseGeocode = async (lat, lon) => {
  appels.push([lat, lon]);
  if (reponse) return reponse(lat, lon);
  return { label: lat < 43.35 ? 'Commune A' : 'Commune B', provider: 'geopf' };
};

let server;
let base;
let id;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
  const pts = Array.from({ length: 60 }, (_, i) => `<trkpt lat="${43.29 + i * 0.002}" lon="-0.37"><ele>${200 + i}</ele></trkpt>`).join('');
  const r = await fetch(`${base}/api/import/gpx?name=Ma%20sortie`, {
    method: 'POST', headers: { 'Content-Type': 'application/gpx+xml' }, body: `<gpx><trk><trkseg>${pts}</trkseg></trk></gpx>`,
  });
  ({ id } = await r.json());
});
after(() => {
  geocode.reverseGeocode = vrai;
  server?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const json = (method, route, body) => fetch(`${base}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const fiche = async (i = id) => (await json('GET', `/api/stages/${i}`)).json();
const zones = (privacyZones) => json('PUT', '/api/profile', { privacyZones });
const DEPART = { lat: 43.29, lon: -0.37, radiusM: 500 };

test('proposer : les deux communes, sans rien écrire', async () => {
  const r = await json('POST', `/api/stages/${id}/extremites`);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { depart: { label: 'Commune A' }, arrivee: { label: 'Commune B' } });
  const full = await fiche();
  assert.deepStrictEqual(full.waypoints, []);
  assert.strictEqual(full.stage.name, 'Ma sortie');
});

test('accepter : point de passage posé sur la trace, tracé, état et nom gardés', async () => {
  assert.strictEqual((await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'arrivee', label: 'Commune B' })).status, 200);
  assert.strictEqual((await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'depart', label: 'Ancienne' })).status, 200);
  const r = await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'depart', label: 'Commune A' });
  const { waypoints } = await r.json();
  assert.deepStrictEqual(waypoints.map((w) => [w.kind, w.label]), [['start', 'Commune A'], ['finish', 'Commune B']]);
  const full = await fiche();
  assert.deepStrictEqual(full.waypoints.map((w) => [w.kind, w.label]), [['start', 'Commune A'], ['finish', 'Commune B']]);
  assert.strictEqual(full.waypoints[0].lat, full.samples[0].lat);
  assert.strictEqual(full.waypoints[1].lat, full.samples.at(-1).lat);
  assert.strictEqual(full.stage.state, 'done');
  assert.strictEqual(full.stage.name, 'Ma sortie');
  assert.strictEqual(full.track.router, 'trace');
});

test('une commune acceptée puis masquée par une zone sort des exports', async () => {
  const gpx = async () => (await fetch(`${base}/api/stages/${id}/export.gpx`)).text();
  assert.match(await gpx(), /Commune A/);
  await zones([DEPART]);
  const masque = await gpx();
  assert.doesNotMatch(masque, /Commune A/);
  assert.match(masque, /Commune B/);
  await zones([]);
});

test('zone de confidentialité : l’extrémité n’est ni envoyée au géocodeur ni proposée', async () => {
  await zones([DEPART]);
  appels.length = 0;
  const r = await (await json('POST', `/api/stages/${id}/extremites`)).json();
  assert.deepStrictEqual(r, { depart: { masque: true }, arrivee: { label: 'Commune B' } });
  assert.strictEqual(appels.length, 1);
  assert.ok(appels[0][0] > 43.35);
  // Réglage illisible : rien ne part.
  require('../backend/settings').setSetting(require('../pipeline/privacy').PRIVACY_ZONES_KEY, '{cassé');
  appels.length = 0;
  assert.deepStrictEqual(await (await json('POST', `/api/stages/${id}/extremites`)).json(), { depart: { masque: true }, arrivee: { masque: true } });
  assert.strictEqual(appels.length, 0);
  require('../backend/settings').setSetting(require('../pipeline/privacy').PRIVACY_ZONES_KEY, '[]');
});

test('géocodeur sans commune ou en panne : aucune proposition, jamais des coordonnées', async () => {
  reponse = (lat) => {
    if (lat < 43.35) throw new Error('panne');
    return { label: `(${lat.toFixed(3)}, -0.370)`, provider: 'aucun' };
  };
  const r = await (await json('POST', `/api/stages/${id}/extremites`)).json();
  reponse = null;
  assert.deepStrictEqual(r, { depart: {}, arrivee: {} });
});

test('refus : étape sans trace importée, inconnue, extrémité ou libellé invalides', async () => {
  const c = await (await json('POST', '/api/stages', { name: 'Calculée', waypoints: [{ label: 'A', kind: 'start', lat: 43, lon: 0 }, { label: 'B', kind: 'finish', lat: 43.1, lon: 0.1 }] })).json();
  assert.strictEqual((await json('POST', `/api/stages/${c.id}/extremites`)).status, 409);
  assert.strictEqual((await json('PUT', `/api/stages/${c.id}/extremites`, { extremite: 'depart', label: 'X' })).status, 409);
  assert.strictEqual((await json('POST', '/api/stages/999999/extremites')).status, 404);
  assert.strictEqual((await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'milieu', label: 'X' })).status, 400);
  assert.strictEqual((await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'depart', label: '' })).status, 400);
  assert.strictEqual((await json('PUT', `/api/stages/${id}/extremites`, { extremite: 'depart', label: { a: 1 } })).status, 400);
});
