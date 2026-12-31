'use strict';
// Story 33.43 (#1197) : un 403 ou un 429 de BRouter s'attend, il ne se
// contourne pas en voiture. fetch est simulé pour BRouter et OSRM seuls ;
// tout autre appel passe au vrai (AGENTS.md règle 6).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-refus-test-${process.pid}`);
delete process.env.ETAPEFORGE_OFFLINE;
process.env.ETAPEFORGE_AUTO_OFFLINE = '1';

const { test, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

const routing = require('../pipeline/routing');
const { isOffline } = require('../pipeline/http');
const { main } = require('../scripts/check-itineraries');
const tracer = require('../scripts/tracer-itineraires');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-refus-'));
const vrai = global.fetch;
let appels = [];
let brouter = () => new Response('Forbidden', { status: 403 });

const hote = (url) => new URL(url).host;
const voiture = (url) => {
  const coords = new URL(url).pathname.split('/').pop().split(';').map((c) => c.split(',').map(Number));
  return new Response(JSON.stringify({ code: 'Ok', routes: [{ distance: 2000, geometry: { coordinates: coords } }] }));
};
const velo = (url) => {
  const coords = new URL(url).searchParams.get('lonlats').split('|').map((c) => c.split(',').map(Number));
  return new Response(JSON.stringify({ features: [{ geometry: { type: 'LineString', coordinates: coords }, properties: { 'track-length': '1000' } }] }));
};
const vers = (h) => appels.filter((u) => hote(u) === h).length;

const attentes = [...routing.ATTENTES_REFUS_MS];
beforeEach(() => {
  appels = [];
  brouter = () => new Response('Forbidden', { status: 403 });
  routing.ATTENTES_REFUS_MS.splice(0, Infinity, 1, 2, 3);
  global.fetch = async (url, opts) => {
    if (hote(url) === 'brouter.de') { appels.push(String(url)); return brouter(url); }
    if (hote(url) === 'router.project-osrm.org') { appels.push(String(url)); return voiture(url); }
    return vrai(url, opts);
  };
});
afterEach(() => {
  global.fetch = vrai;
  routing.ATTENTES_REFUS_MS.splice(0, Infinity, ...attentes);
});
after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
  fs.rmSync(DIR, { recursive: true, force: true });
});

// Coordonnées propres à chaque test : la route reçue est mise en cache.
const paire = (n) => [{ lat: 45 + n / 10, lon: 4 }, { lat: 45 + n / 10 + 0.01, lon: 4 }];

test('les attentes livrées croissent et restent bornées', () => {
  assert.ok(attentes.length >= 2);
  assert.ok(attentes.every((d, i) => i === 0 || d > attentes[i - 1]));
  assert.ok(attentes.reduce((a, b) => a + b, 0) <= 5 * 60000);
});

for (const statut of [403, 429]) {
  test(`routage : un ${statut} passager s'attend, le tronçon reste à vélo`, async () => {
    brouter = (url) => (vers('brouter.de') < 3 ? new Response('non', { status: statut }) : velo(url));
    const leg = await routing.routeLeg(...paire(statut % 10));
    assert.strictEqual(leg.router, 'brouter');
    assert.strictEqual(vers('brouter.de'), 3);
    assert.strictEqual(vers('router.project-osrm.org'), 0);
  });

  test(`routage : un ${statut} persistant arrête, sans voiture ni bascule hors ligne`, async () => {
    brouter = () => new Response('non', { status: statut });
    await assert.rejects(routing.routeLeg(...paire(statut % 10 + 2)), (err) => err.refusPersistant === true && err.message.includes(`HTTP ${statut}`));
    assert.strictEqual(vers('brouter.de'), 4, 'un essai puis un par attente');
    assert.strictEqual(vers('router.project-osrm.org'), 0);
    assert.strictEqual(isOffline(), false);
  });
}

test('routage : un lieu hors de la carte passe toujours en voiture, même en repli « carte »', async () => {
  brouter = () => new Response('target island detected', { status: 400 });
  const leg = await routing.routeLeg(...paire(20), { repli: 'carte' });
  assert.strictEqual(leg.router, 'osrm');
});

test('routage : une panne passe en voiture dans l\'application, pas en repli « carte »', async () => {
  brouter = () => new Response('boum', { status: 400 });
  assert.strictEqual((await routing.routeLeg(...paire(21))).router, 'osrm');
  appels = [];
  await assert.rejects(routing.routeLeg(...paire(22), { repli: 'carte' }), /HTTP 400/);
  assert.strictEqual(vers('router.project-osrm.org'), 0);
});

const town = (label, km, lat) => ({ label, km, kind: 'ville', lat, lon: 6 });
function fichier(lat) {
  const file = path.join(DIR, `itin-${lat}.json`);
  const etape = (dl) => ({ towns: [town('A', 0, lat + dl), town('B', 1, lat + dl + 0.01), town('C', 2, lat + dl + 0.02)], length_km: 2, route_check: { delta_pct: 1 } });
  fs.writeFileSync(file, JSON.stringify({ editions: { 1999: { stages: { 1: etape(0), 2: etape(0.1) } } } }));
  return file;
}

for (const [nom, reponse, motif] of [['un 403', () => new Response('non', { status: 403 }), /403/], ['une panne', () => new Response('boum', { status: 400 }), /HTTP 400/]]) {
  test(`contrôle --write : ${nom} arrête tout, le fichier reste tel quel`, async () => {
    brouter = reponse;
    const file = fichier(nom === 'un 403' ? 50 : 51);
    const avant = fs.readFileSync(file, 'utf8');
    await assert.rejects(main(['--write'], { file }), (err) => /Arrêt à 1999\/1/.test(err.message) && motif.test(err.message));
    assert.strictEqual(fs.readFileSync(file, 'utf8'), avant);
    assert.strictEqual(vers('router.project-osrm.org'), 0);
    // L'étape 2 est 0,1° plus au nord.
    const lats = appels.map((u) => Number(new URL(u).searchParams.get('lonlats').split(/[,|]/)[1]));
    assert.ok(lats.every((l) => l % 1 < 0.05), 'l\'étape 2 n\'est pas demandée');
  });
}

test('contrôle --voiture : la comparaison en voiture reste possible, sans rien écrire', async () => {
  const file = fichier(52);
  const avant = fs.readFileSync(file, 'utf8');
  await main(['--voiture', '1999/1'], { file });
  assert.strictEqual(vers('brouter.de'), 0);
  assert.ok(vers('router.project-osrm.org') > 0);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), avant);
  await assert.rejects(main(['--voiture', '--write'], { file }), /--voiture.*--write/);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), avant);
});

test('tracé : un 403 persistant arrête la passe, sans étape écrite ni voiture', async () => {
  const sortie = path.join(DIR, 'traces');
  await assert.rejects(tracer.main(['1975/2', '1975/3', '--sortie', sortie, '--cache', path.join(DIR, 'cache'), '--force']), /Arrêt à 1975\/2 .*403/s);
  assert.strictEqual(vers('brouter.de'), 4, 'aucune autre étape demandée');
  assert.strictEqual(vers('router.project-osrm.org'), 0);
  assert.strictEqual(fs.existsSync(path.join(sortie, '1975.json')), false);
});

const persistant = () => Object.assign(new Error('brouter.de refuse toujours (HTTP 403)'), { refusPersistant: true });

function baseAvec(n, state) {
  const { getDb } = require('../backend/db');
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (1996, 'T')").run().lastInsertRowid;
  for (let i = 1; i <= n; i++) {
    const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, ?, 'Étape : A → B', '1996-07-02', ?)").run(ed, i, state).lastInsertRowid;
    // Profil à tunnel (test/tunnels.test.js) : la reprise retient l'étape.
    [1180, 1190, 1200, 1320, 1480, 1650, 1820, 1900, 1810, 1650, 1480, 1330, 1250, 1240, 1230].forEach((ele, k) =>
      db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, 45, 6, ?, ?)').run(id, k, k * 250, ele, ele));
  }
  return db;
}

test('reprise du site : un refus persistant n\'entame plus d\'étape', async () => {
  const db = baseAvec(20, 'done');
  const { reprendreTout, aReprendre } = require('../scripts/reprendre-mal-placees');
  const total = aReprendre(db).length;
  let n = 0;
  const lignes = [];
  await reprendreTout(db, { generer: async () => { n++; throw persistant(); }, log: (l) => lignes.push(l) });
  assert.ok(total >= 20 && n < total / 2, `${n} essais sur ${total}`);
  assert.ok(lignes.some((l) => /^::warning::.*BRouter refuse/.test(l)));
});

test('génération en masse : un refus persistant arrête la passe en échec', async () => {
  const db = baseAvec(40, 'draft');
  const { generateAllRemaining } = require('../scripts/import-all-and-generate');
  let n = 0;
  await assert.rejects(generateAllRemaining(db, { generer: async () => { n++; throw persistant(); } }), /403/);
  assert.ok(n > 0 && n < 20, `${n} essais`);
});
