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
let muet; let lenteurOsrm; let refusCarte;
const vus = new Map();

// Objet simple et non Response : son corps se lit sans passer par un flux,
// donc avant que la minuterie d'abandon virtuelle ne parte.
const reponseHttp = (status, corps = {}) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => corps, text: async () => '', body: null });

beforeEach(() => {
  appels = []; vus.clear(); refusParTroncon = 3;
  muet = { brouter: false, osrm: false }; lenteurOsrm = null; refusCarte = false;
  routing.oublierRefus();
  Date.now = () => horloge;
  global.setTimeout = (fn, ms = 0) => setImmediate(() => { horloge += ms; fn(); });
  global.clearTimeout = (t) => clearImmediate(t);
  global.fetch = async (url, opts) => {
    const u = new URL(url);
    // Muet : la demande ne finit que par l'abandon du délai (pipeline/http.js).
    const silence = () => new Promise((_, reject) => opts.signal.addEventListener('abort',
      () => reject(Object.assign(new Error('abandon'), { name: 'AbortError' }))));
    if (u.host === 'brouter.de') {
      appels.push('brouter');
      if (muet.brouter) return silence();
      horloge += 2000;
      if (refusCarte) return { ...reponseHttp(400), text: async () => 'target island detected for section 0' };
      const n = (vus.get(u.search) || 0) + 1; vus.set(u.search, n);
      if (n <= refusParTroncon) return reponseHttp(429);
      const coords = u.searchParams.get('lonlats').split('|').map((c) => c.split(',').map(Number));
      return reponseHttp(200, { features: [{ geometry: { type: 'LineString', coordinates: coords }, properties: { 'track-length': '15000' } }] });
    }
    if (u.host === 'router.project-osrm.org') {
      appels.push('osrm');
      if (muet.osrm) return silence();
      if (lenteurOsrm === null) throw new Error('non attendu');
      horloge += lenteurOsrm;
      const coords = u.pathname.split('/').pop().split(';').map((c) => c.split(',').map(Number));
      return reponseHttp(200, { code: 'Ok', routes: [{ distance: 15000, geometry: { coordinates: coords } }] });
    }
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

const ECHEANCE_MS = 220000; // DELAI_ROUTAGE_MS de la route

/** Durée (s) d'un routage de 12 vias qui doit s'arrêter faute de temps. */
async function dureeJusquArret(base, echeanceDans = ECHEANCE_MS) {
  const debut = Date.now();
  await assert.rejects(() => routing.routeStage(points(base), { echeance: debut + echeanceDans }),
    (e) => e.horsDelai === true && e.refus !== true);
  return (Date.now() - debut) / 1000;
}

test('BRouter muet, voiture servie : arrêt avant le délai du navigateur', async () => {
  muet.brouter = true; lenteurOsrm = 1000;
  const s = await dureeJusquArret(50);
  assert.ok(s <= 260, `${s} s`);
});

test('BRouter muet, voiture lente (14 s) : arrêt avant le délai du navigateur', async () => {
  muet.brouter = true; lenteurOsrm = 14000;
  const s = await dureeJusquArret(51);
  assert.ok(s <= 260, `${s} s`);
});

test('BRouter et voiture muets : le premier tronçon échoue, bien avant le délai', async () => {
  muet.brouter = true; muet.osrm = true;
  const debut = Date.now();
  await assert.rejects(() => routing.routeStage(points(52), { echeance: debut + ECHEANCE_MS }), /router\.project-osrm\.org/);
  assert.ok(Date.now() - debut <= 140000, `${(Date.now() - debut) / 1000} s`);
});

test('voiture muette et échéance proche : arrêt sans reprise de la voiture', async () => {
  muet.brouter = true; muet.osrm = true;
  const s = await dureeJusquArret(56, 70000);
  assert.ok(s <= 100, `${s} s`);
});

test('BRouter muet après un Claude lent : un seul essai, ni reprise ni voiture', async () => {
  muet.brouter = true;
  const s = await dureeJusquArret(53, -1);
  assert.deepStrictEqual(appels, ['brouter']);
  assert.ok(s <= 16, `${s} s`);
});

test('échéance passée, refus de la carte servi vite : le repli voiture reste', async () => {
  refusCarte = true; lenteurOsrm = 1000;
  const r = await routing.routeStage(points(54), { echeance: Date.now() - 1 });
  assert.strictEqual(r.router, 'osrm');
});

test('sans échéance (génération), BRouter muet : quatre essais par tronçon puis la voiture', async () => {
  muet.brouter = true; lenteurOsrm = 1000;
  const r = await routing.routeStage(points(55).slice(0, 3));
  assert.strictEqual(r.router, 'osrm');
  assert.strictEqual(appels.filter((a) => a === 'brouter').length, 8);
});

const stageJs = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
const delaiNavigateur = Number(/vias-proposees`, \{ method: 'POST', timeoutMs: (\d+) \}/.exec(stageJs)[1]);

/** Appelle la vraie route, avec un Claude qui répond après `dureeClaudeMs`. */
async function demanderVias(base, dureeClaudeMs = 0) {
  const express = require('express');
  const claude = require('../pipeline/claude');
  const { fauxClient, reponse } = require('./helpers/fauxClaude');
  const vias = JSON.stringify(points(base).slice(1, -1).map((p) => ({ label: p.label, kind: 'via', confidence: 'plausible', rationale: 'x' })));
  const wps = points(base);
  const full = { stage: { id: 1, name: 'x', state: 'done', official_distance_km: 200, generated_distance_km: 150 }, waypoints: [wps[0], wps[13]] };
  const client = fauxClient([reponse(vias)]);
  const creer = client.beta.messages.create;
  client.beta.messages.create = async (p) => { horloge += dureeClaudeMs; return creer(p); };
  const app = express();
  app.use(express.json());
  require('../backend/routes/viasProposees')(app, {
    env: {}, client: () => client, garde: new claude.Garde({ env: {} }), charger: () => full,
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
        r.on('end', () => resolve({ status: r.statusCode, ...JSON.parse(corps) }));
      });
      req.on('error', reject);
      req.end();
    });
    return { ...res, ms: Date.now() - debut };
  } finally { srv.closeAllConnections(); srv.close(); }
}

test('route des points proposés : 13 tronçons refusés, réponse avant le délai du navigateur', async () => {
  const res = await demanderVias(48);
  assert.ok(res.ms < delaiNavigateur, `${res.ms / 1000} s`);
  assert.strictEqual(res.status, 502);
  assert.match(res.error, /BRouter refuse trop/);
});

test('route des points proposés : BRouter muet, réponse avant le délai du navigateur, sans parler de refus', async () => {
  muet.brouter = true; lenteurOsrm = 1000;
  for (const [base, claudeMs] of [[60, 0], [61, 150000], [62, 250000]]) {
    const res = await demanderVias(base, claudeMs);
    assert.ok(res.ms < delaiNavigateur, `Claude ${claudeMs / 1000} s : ${res.ms / 1000} s`);
    assert.strictEqual(res.status, 502);
    assert.match(res.error, /calcul d’itinéraire n’a pas abouti à temps/);
    assert.doesNotMatch(res.error, /refuse/);
  }
});
