'use strict';
// Relecture adverse de la 2.3 : zones de confidentialité et trace importée
// après l'import (communes, récit, remplacement), import refusé, textes.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-relecturezones-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');

const geocode = require('../pipeline/geocode');
geocode.reverseGeocode = async (lat) => ({ label: lat < 43.35 ? 'Commune A' : 'Commune B', provider: 'geopf' });
require('../pipeline/communes').communesAlong = async () => ({ stepM: 1000, communes: [{ nom: 'Neuve', km: 0 }] });

const { PRIVACY_ZONES_KEY } = require('../pipeline/privacy');
const { setOffline } = require('../pipeline/http');

let server;
let base;
let recitServer;
let recitBase;
const faits = []; // ce qui partirait à Claude
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
  const recit = express();
  recit.use(express.json());
  require('../backend/routes/recitPerso')(recit, {
    socle: {
      disponible: () => true,
      verifierAppelant: () => {},
      executer: async (req, requete) => { faits.push(requete.messages[0].content); return { text: 'récit', model: 'double', cost_usd: 0 }; },
    },
  });
  // Erreurs en JSON, comme le serveur.
  recit.use((err, req, res, next) => (res.headersSent ? next(err) : res.status(err.status || 500).json({ error: err.message })));
  await new Promise((r) => (recitServer = recit.listen(0, '127.0.0.1', r)));
  recitBase = `http://127.0.0.1:${recitServer.address().port}`;
});
after(() => {
  server?.close();
  recitServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const DEPART = { lat: 43.29, lon: -0.37, radiusM: 600 };
const regler = (zones) => require('../backend/settings').setSetting(PRIVACY_ZONES_KEY, typeof zones === 'string' ? zones : JSON.stringify(zones));
const json = (method, route, body, racine = base) => fetch(`${racine}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const db = () => require('../backend/db').getDb();
const fiche = async (id) => (await json('GET', `/api/stages/${id}`)).json();
async function importer({ altitude = true, communes = false } = {}) {
  const pts = Array.from({ length: 60 }, (_, i) => `<trkpt lat="${(43.29 + i * 0.002).toFixed(3)}" lon="-0.37">${altitude ? `<ele>${200 + i}</ele>` : ''}</trkpt>`).join('');
  const r = await fetch(`${base}/api/import/gpx?name=Sortie`, { method: 'POST', headers: { 'Content-Type': 'application/gpx+xml' }, body: `<gpx><trk><trkseg>${pts}</trkseg></trk></gpx>` });
  const body = await r.json();
  if (communes) {
    for (const [extremite, label] of [['depart', 'Commune A'], ['arrivee', 'Commune B']]) await json('PUT', `/api/stages/${body.id}/extremites`, { extremite, label });
  }
  return { status: r.status, ...body };
}

test('communes traversées : réglage illisible ou tout en zone → 422, liste gardée', async () => {
  regler([]);
  const { id } = await importer();
  db().prepare('UPDATE tracks SET communes = ? WHERE stage_id = ?').run('{"communes":[{"nom":"Ancienne"}]}', id);
  setOffline(false);
  try {
    for (const zones of ['{cassé', [43.29, 43.35, 43.41].map((lat) => ({ lat, lon: -0.37, radiusM: 5000 }))]) {
      regler(zones);
      const r = await json('POST', `/api/stages/${id}/communes`);
      assert.strictEqual(r.status, 422);
      assert.match((await r.json()).error, /zones? de confidentialité/i);
      assert.match(db().prepare('SELECT communes FROM tracks WHERE stage_id = ?').get(id).communes, /Ancienne/);
    }
  } finally {
    setOffline(true);
    regler([]);
  }
});

test('récit personnel : une extrémité mise en zone après coup ne part pas', async () => {
  regler([]);
  const { id } = await importer({ communes: true });
  const route = `/api/stages/${id}/recit-perso`;
  assert.strictEqual((await json('POST', route, {}, recitBase)).status, 200);
  assert.match(faits.at(-1), /Commune A/);
  regler([DEPART]);
  faits.length = 0;
  assert.strictEqual((await (await json('GET', route, undefined, recitBase)).json()).eligible, false);
  const r = await json('POST', route, {}, recitBase);
  assert.strictEqual(r.status, 409);
  assert.match((await r.json()).error, /zone de confidentialité/);
  assert.strictEqual(faits.length, 0);
  regler([]);
});

test('récit personnel : une côte mise en zone n’est pas nommée', () => {
  const { pourClaude } = require('../backend/routes/recitPerso');
  const samples = [0, 1000, 2000].map((dist_m, i) => ({ dist_m, lat: 43 + i * 0.01, lon: 0 }));
  const full = {
    stage: {}, samples, track: { router: 'trace', geojson: null },
    waypoints: [{ label: 'D', lat: 43, lon: 0 }, { label: 'F', lat: 43.02, lon: 0 }],
    climbs: [{ name: 'Côte Secrète', start_km: 0.8, end_km: 1.2 }],
  };
  assert.deepStrictEqual(pourClaude(full, [{ lat: 43.01, lon: 0, radiusM: 300 }]).climbs, []);
});

test('une trace n’est jamais remplacée sans geste explicite, même avec deux communes', async () => {
  regler([]);
  const { id } = await importer({ communes: true });
  const avant = await fiche(id);
  const r = await json('POST', `/api/stages/${id}/generate`);
  assert.strictEqual(r.status, 409);
  assert.match((await r.json()).error, /trace importée/);
  // Chemin du CLI (--stage, --edition --force).
  await assert.rejects(require('../pipeline/generate').generateStage(id), /trace importée/);
  const apres = await fiche(id);
  assert.strictEqual(apres.stage.state, 'done');
  assert.deepStrictEqual(apres.samples, avant.samples);
});

test('remplacer : refusé si un point de passage est en zone ou le réglage illisible', async () => {
  regler([]);
  const { id } = await importer({ communes: true });
  // Enregistrer les points d'une trace ne la passe pas en brouillon.
  const { waypoints } = await fiche(id);
  assert.strictEqual((await json('PUT', `/api/stages/${id}`, { waypoints })).status, 200);
  assert.strictEqual((await fiche(id)).stage.state, 'done');
  for (const zones of [[DEPART], '{cassé']) {
    regler(zones);
    const r = await json('POST', `/api/stages/${id}/generate`, { remplacerTrace: true });
    assert.strictEqual(r.status, 409);
    assert.match((await r.json()).error, /zone de confidentialité/);
    assert.strictEqual((await fiche(id)).track.router, 'trace');
  }
  regler([]);
  assert.strictEqual((await json('POST', `/api/stages/${id}/generate`, { remplacerTrace: true })).status, 202);
  for (let i = 0; i < 100 && (await fiche(id)).stage.state !== 'done'; i++) await new Promise((r) => setTimeout(r, 50));
  assert.notStrictEqual((await fiche(id)).track.router, 'trace');
});

test('remplacement interrompu par un redémarrage : la trace reste consultable', async () => {
  regler([]);
  const { id } = await importer({ communes: true });
  db().prepare("UPDATE stages SET state = 'generating' WHERE id = ?").run(id);
  require('../pipeline/generate').resetInterruptedGenerations();
  const { stage } = await fiche(id);
  assert.deepStrictEqual([stage.state, stage.error], ['done', null]);
});

test('import refusé (422) : aucune étape en erreur laissée en base', async () => {
  regler('{cassé');
  const n = () => db().prepare('SELECT COUNT(*) AS n FROM stages').get().n;
  const avant = n();
  assert.strictEqual((await importer({ altitude: false })).status, 422);
  assert.strictEqual(n(), avant);
  regler([]);
});

test('fiche : des altitudes non demandées à cause d’une zone le disent', async () => {
  regler([DEPART]);
  const { id } = await importer({ altitude: false });
  const profil = (await fiche(id)).stage.checks.items.find((c) => c.id === 'profil');
  assert.match(profil.detail, /zone de confidentialité/);
  regler([]);
  const html = fs.readFileSync(path.join(__dirname, '../frontend/traces.html'), 'utf8');
  assert.doesNotMatch(html, /La trace reste complète dans l'application/);
  assert.match(fs.readFileSync(path.join(__dirname, '../frontend/editor.js'), 'utf8'), /remplacerTrace: true/);
});
