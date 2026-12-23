'use strict';
// Issue #895 : le serveur public BRouter abandonne une requête sous charge
// avec un HTTP 400 « killed by thread-priority-watchdog ». Ce refus passager
// est retenté ; tout autre 400 échoue toujours au premier essai.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-watchdog-test-${process.pid}`);
delete process.env.ETAPEFORGE_OFFLINE;

const { test, after } = require('node:test');
const assert = require('node:assert');

const { routeLeg } = require('../pipeline/routing');
const { runDiagnostic } = require('../pipeline/diagnostic');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const CHIEN_DE_GARDE = 'operation killed by thread-priority-watchdog after 0 seconds';
const reponse = (status, corps) => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status });
const itineraire = (a, b) => ({
  features: [{ geometry: { type: 'LineString', coordinates: [[a.lon, a.lat], [b.lon, b.lat]] }, properties: { 'track-length': '1234' } }],
});

async function avecFetch(faux, fn) {
  const vrai = global.fetch;
  global.fetch = faux;
  try { return await fn(); } finally { global.fetch = vrai; }
}

test('routage : un 400 du chien de garde est retenté, le tronçon reste à vélo', async () => {
  const a = { lat: 45.1, lon: 4.1 }, b = { lat: 45.2, lon: 4.2 };
  const appels = [];
  const leg = await avecFetch(async (url) => {
    appels.push(new URL(url).host);
    return appels.length === 1 ? reponse(400, CHIEN_DE_GARDE) : reponse(200, itineraire(a, b));
  }, () => routeLeg(a, b));
  assert.strictEqual(leg.router, 'brouter');
  assert.deepStrictEqual(appels, ['brouter.de', 'brouter.de']);
});

test('routage : un autre 400 n\'est pas retenté et passe au repli', async () => {
  const a = { lat: 45.3, lon: 4.3 }, b = { lat: 45.4, lon: 4.4 };
  const appels = [];
  const leg = await avecFetch(async (url) => {
    const { host } = new URL(url);
    appels.push(host);
    if (host === 'brouter.de') return reponse(400, 'target island detected');
    return reponse(200, { code: 'Ok', routes: [{ distance: 2000, geometry: { coordinates: [[a.lon, a.lat], [b.lon, b.lat]] } }] });
  }, () => routeLeg(a, b));
  assert.strictEqual(leg.router, 'osrm');
  assert.deepStrictEqual(appels, ['brouter.de', 'router.project-osrm.org']);
});

test('diagnostic : la sonde BRouter retente le chien de garde, et lui seul', async () => {
  for (const [corps, attendu, essais] of [[CHIEN_DE_GARDE, true, 2], ['target island detected', false, 1]]) {
    let n = 0;
    const { results } = await avecFetch(async (url) => {
      if (new URL(url).host !== 'brouter.de') return reponse(500, 'hors sujet');
      n++;
      return n === 1 ? reponse(400, corps) : reponse(200, itineraire({ lat: 48.85, lon: 2.35 }, { lat: 48.86, lon: 2.37 }));
    }, runDiagnostic);
    const sonde = results.find((r) => r.name.startsWith('BRouter'));
    assert.strictEqual(sonde.ok, attendu, corps);
    assert.strictEqual(n, essais, corps);
  }
});
