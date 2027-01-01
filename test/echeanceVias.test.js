'use strict';
// Story 33.50 (#1204) : « Points proposés » répond avant que le navigateur
// n'abandonne (300 s, frontend/stage.js), même quand BRouter refuse plusieurs
// tronçons. Temps virtuel : les attentes avancent une horloge au lieu de
// dormir. fetch est simulé pour BRouter et OSRM seuls (AGENTS.md règle 6).

const os = require('os');
const path = require('path');
const fs = require('fs');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-echeance-'));
process.env.ETAPEFORGE_DATA_DIR = DIR;
delete process.env.ETAPEFORGE_OFFLINE;

const { test, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const routing = require('../pipeline/routing');

const vrai = { fetch: global.fetch, setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, now: Date.now };
// Jamais reculée : la file par hôte (pipeline/rateLimiter.js) garde l'heure de
// son dernier appel d'un test à l'autre.
let horloge = Date.now(); let appels; let refusParTroncon;
const vus = new Map();

// Objet simple et non Response : son corps se lit sans passer par un flux,
// donc avant que la minuterie d'abandon virtuelle ne parte.
const reponseHttp = (status, corps = {}) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => corps, text: async () => '', body: null });

beforeEach(() => {
  appels = []; vus.clear(); refusParTroncon = 3;
  routing.oublierRefus();
  Date.now = () => horloge;
  global.setTimeout = (fn, ms = 0) => setImmediate(() => { horloge += ms; fn(); });
  global.clearTimeout = (t) => clearImmediate(t);
  global.fetch = async (url, opts) => {
    const u = new URL(url);
    if (u.host === 'brouter.de') {
      appels.push('brouter'); horloge += 2000;
      const n = (vus.get(u.search) || 0) + 1; vus.set(u.search, n);
      if (n <= refusParTroncon) return reponseHttp(429);
      const coords = u.searchParams.get('lonlats').split('|').map((c) => c.split(',').map(Number));
      return reponseHttp(200, { features: [{ geometry: { type: 'LineString', coordinates: coords }, properties: { 'track-length': '15000' } }] });
    }
    if (u.host === 'router.project-osrm.org') { appels.push('osrm'); throw new Error('non attendu'); }
    return vrai.fetch(url, opts);
  };
});
afterEach(() => {
  Object.assign(global, { fetch: vrai.fetch, setTimeout: vrai.setTimeout, clearTimeout: vrai.clearTimeout });
  Date.now = vrai.now;
});
after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(DIR, { recursive: true, force: true });
});

/** 12 vias proposés, donc 13 tronçons ; `base` évite le cache d'un test à l'autre. */
const points = (base) => Array.from({ length: 14 }, (_, i) => ({ label: `p${i}`, kind: 'via', lat: base + i / 100, lon: 6 }));

test('routeStage : à l’échéance, arrêt sans attente de trop ni repli voiture', async () => {
  const debut = Date.now();
  await assert.rejects(() => routing.routeStage(points(45), { echeance: debut + 220000 }), (e) => e.horsDelai === true);
  assert.ok(Date.now() - debut <= 222000, `${(Date.now() - debut) / 1000} s`);
  assert.ok(!appels.includes('osrm'));
});

test('routeStage : échéance passée (Claude ou géocodage lents), BRouter sain répond quand même', async () => {
  refusParTroncon = 0;
  const r = await routing.routeStage(points(46), { echeance: Date.now() - 1 });
  assert.strictEqual(r.router, 'brouter');
});

test('routeStage : échéance passée et refus, arrêt au premier refus sans attendre', async () => {
  await assert.rejects(() => routing.routeStage(points(49), { echeance: Date.now() - 1 }), (e) => e.horsDelai === true);
  assert.deepStrictEqual(appels, ['brouter']);
});

test('routeStage sans échéance (génération) : attend chaque tronçon, comme avant', async () => {
  const debut = Date.now();
  const r = await routing.routeStage(points(47));
  assert.strictEqual(r.router, 'brouter');
  assert.ok(Date.now() - debut > 300000, 'ce pire cas dépasse le délai du navigateur : il justifie l’échéance');
});

test('route des points proposés : 13 tronçons refusés, réponse avant le délai du navigateur', async () => {
  const express = require('express');
  const claude = require('../pipeline/claude');
  const { fauxClient, reponse } = require('./helpers/fauxClaude');
  const stageJs = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  const delaiNavigateur = Number(/vias-proposees`, \{ method: 'POST', timeoutMs: (\d+) \}/.exec(stageJs)[1]);
  const vias = JSON.stringify(points(48).slice(1, -1).map((p) => ({ label: p.label, kind: 'via', confidence: 'plausible', rationale: 'x' })));
  const wps = points(48);
  const full = { stage: { id: 1, name: 'x', state: 'done', official_distance_km: 200, generated_distance_km: 150 }, waypoints: [wps[0], wps[13]] };
  const app = express();
  app.use(express.json());
  require('../backend/routes/viasProposees')(app, {
    env: {}, client: () => fauxClient([reponse(vias)]), garde: new claude.Garde({ env: {} }), charger: () => full,
    geocoder: async (s) => wps[Number(s.label.slice(1))], horsLigne: () => false,
  });
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  try {
    const debut = Date.now();
    // node:http et non fetch : les minuteries internes d'undici ne
    // supportent pas l'horloge virtuelle.
    const res = await new Promise((resolve, reject) => {
      const req = require('node:http').request({ host: '127.0.0.1', port: srv.address().port, path: '/api/stages/1/vias-proposees', method: 'POST', headers: { 'Content-Type': 'application/json' }, agent: false }, (r) => {
        let corps = '';
        r.on('data', (d) => { corps += d; });
        r.on('end', () => resolve({ status: r.statusCode, error: JSON.parse(corps).error }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.ok(Date.now() - debut < delaiNavigateur, `${(Date.now() - debut) / 1000} s`);
    assert.strictEqual(res.status, 502);
    assert.match(res.error, /BRouter refuse trop/);
  } finally { srv.closeAllConnections(); srv.close(); }
});
