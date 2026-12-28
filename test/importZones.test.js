'use strict';
// Aucune coordonnée d'une trace importée ne part depuis une zone de
// confidentialité : commune de départ, nommage des côtes, altitudes,
// communes traversées.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-importzones-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

const envois = { geocode: [], altitude: [], communes: [] };
const geocode = require('../pipeline/geocode');
geocode.reverseGeocode = async (lat, lon) => {
  envois.geocode.push({ lat, lon });
  return { label: 'Lieu-dit', provider: 'geopf' };
};
require('../pipeline/elevation').sampleElevations = async (points) => {
  envois.altitude.push(...points);
  return points.map(() => 100);
};
require('../pipeline/communes').communesAlong = async (samples) => {
  envois.communes.push(...samples);
  return { stepM: 1000, communes: [] };
};

const { haversine } = require('../pipeline/geo');
const { PRIVACY_ZONES_KEY } = require('../pipeline/privacy');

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

// Montée de 450 m sur 30 points (sommet vers 43,35), puis plat.
const DEPART = { lat: 43.29, lon: -0.37, radiusM: 600 };
const SOMMET = { lat: 43.356, lon: -0.37, radiusM: 600 };
const gpx = (avecAltitude = true) => `<gpx><trk><trkseg>${Array.from({ length: 60 }, (_, i) =>
  `<trkpt lat="${(43.29 + i * 0.002).toFixed(3)}" lon="-0.37">${avecAltitude ? `<ele>${200 + Math.min(i, 30) * 15}</ele>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;

const json = (method, route, body) => fetch(`${base}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const regler = (zones) => require('../backend/settings').setSetting(PRIVACY_ZONES_KEY, typeof zones === 'string' ? zones : JSON.stringify(zones));
async function importer(avecAltitude) {
  for (const k of Object.keys(envois)) envois[k].length = 0;
  const r = await fetch(`${base}/api/import/gpx?name=Sortie`, { method: 'POST', headers: { 'Content-Type': 'application/gpx+xml' }, body: gpx(avecAltitude) });
  return { status: r.status, body: await r.json() };
}
const dans = (zone) => (p) => haversine(p, zone) <= zone.radiusM;
const fiche = async (id) => (await json('GET', `/api/stages/${id}`)).json();

test('sans zone : départ et sommet géocodés (les gardes ci-dessous ne sont pas vides)', async () => {
  regler([]);
  const { body } = await importer();
  assert.ok(envois.geocode.some(dans(DEPART)));
  assert.ok(envois.geocode.some(dans(SOMMET)), JSON.stringify(envois.geocode));
  assert.strictEqual((await fiche(body.id)).stage.city_hint, 'Lieu-dit');
});

test('départ en zone : ni géocodé ni gardé comme commune', async () => {
  regler([DEPART]);
  const { body } = await importer();
  assert.ok(!envois.geocode.some(dans(DEPART)));
  const { stage } = await fiche(body.id);
  assert.deepStrictEqual([stage.city_hint, stage.region_hint, stage.country_hint], [null, null, null]);
});

test('sommet en zone : la côte n’est pas géocodée', async () => {
  regler([SOMMET]);
  const { body } = await importer();
  assert.ok(!envois.geocode.some(dans(SOMMET)));
  assert.match((await fiche(body.id)).climbs[0].name, /^Côte du km /);
});

test('fichier sans altitude : les points en zone ne partent pas vers l’altimétrie', async () => {
  regler([DEPART]);
  const { status, body } = await importer(false);
  assert.strictEqual(status, 200);
  assert.ok(envois.altitude.length > 0 && !envois.altitude.some(dans(DEPART)));
  const { samples } = await fiche(body.id);
  assert.strictEqual(samples[0].ele_raw_m, null);
  assert.strictEqual(samples.at(-1).ele_raw_m, 100);
});

test('réglage illisible : rien ne part ; sans altitude, l’import le dit', async () => {
  regler('{cassé');
  assert.strictEqual((await importer()).status, 200);
  assert.deepStrictEqual([envois.geocode.length, envois.altitude.length], [0, 0]);
  const sans = await importer(false);
  assert.strictEqual(sans.status, 422);
  assert.match(sans.body.error, /zones de confidentialité/);
  assert.deepStrictEqual([envois.geocode.length, envois.altitude.length], [0, 0]);
});

test('communes traversées d’une trace : les points en zone ne partent pas', async () => {
  regler([]);
  const { body } = await importer();
  regler([DEPART]);
  const { setOffline } = require('../pipeline/http');
  setOffline(false);
  try {
    assert.strictEqual((await json('POST', `/api/stages/${body.id}/communes`)).status, 200);
  } finally {
    setOffline(true);
  }
  assert.ok(envois.communes.length > 0 && !envois.communes.some(dans(DEPART)));
});
