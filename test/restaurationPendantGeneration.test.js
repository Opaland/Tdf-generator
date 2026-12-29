'use strict';
// Issue #1102 : restaurer une sauvegarde pendant une génération remettait des
// étapes de mêmes identifiants, et la génération en cours finissait par écrire
// son tracé sur l'étape restaurée. Refus en 409 tant qu'un calcul est en cours.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-restauration-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
delete process.env.ETAPEFORGE_PUBLIC;

const { test, before, after } = require('node:test');
const assert = require('node:assert');

// Ralentis à la demande, avant que le serveur ne les charge (références
// prises au `require`) : le vrai calcul attend l'ouverture du verrou.
const verrou = { attente: null };
function ralentir(module, nom) {
  const vrai = module[nom];
  module[nom] = async (...args) => { await verrou.attente; return vrai(...args); };
}
ralentir(require('../pipeline/routing'), 'routeStage');
ralentir(require('../pipeline/elevation'), 'sampleElevations');
ralentir(require('../pipeline/wikipedia'), 'fetchEditionHtml');
/** Ferme le verrou ; rend la fonction qui l'ouvre. */
function fermer() {
  let ouvrir;
  verrou.attente = new Promise((r) => { ouvrir = r; });
  return ouvrir;
}

let appServer;
let base;
let db;
const json = async (method, p, body, type = 'application/json') => {
  const r = await fetch(`${base}${p}`, {
    method, headers: { 'Content-Type': type }, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};
async function attendre(condition) {
  for (let i = 0; i < 200; i++) {
    if (condition()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail('condition jamais atteinte');
}
const etat = (id) => db.prepare('SELECT state FROM stages WHERE id = ?').get(id)?.state;
const sauvegarde = async () => (await json('GET', '/api/backup/export')).body.tables;
const restaurer = (tables) => json('POST', '/api/backup/import', { confirm: true, tables });
const creer = async (name) => (await json('POST', '/api/stages', {
  name, waypoints: [{ label: 'A', kind: 'start', lat: 43.3, lon: -0.37 }, { label: 'B', kind: 'finish', lat: 43.23, lon: 0.07 }],
})).body.id;

before(async () => {
  const { app } = require('../backend/server');
  db = require('../backend/db').getDb();
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});
after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('restauration pendant une génération : 409, base intacte ; acceptée une fois l\'étape générée', async () => {
  const id = await creer('Étape sauvegardée');
  const tables = await sauvegarde(); // brouillon, sans tracé
  const ouvrir = fermer();
  try {
    assert.strictEqual((await json('POST', `/api/stages/${id}/generate`)).status, 202);
    const refus = await restaurer(tables);
    assert.strictEqual(refus.status, 409);
    assert.match(refus.body.error, /en cours.*Étape sauvegardée/);
    assert.strictEqual(etat(id), 'generating', 'rien n\'a été restauré');
  } finally { ouvrir(); }
  await attendre(() => etat(id) === 'done');
  assert.strictEqual((await restaurer(tables)).status, 200);
  assert.strictEqual(etat(id), 'draft');
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM tracks').get().n, 0, 'aucun tracé de l\'ancienne génération');
});

test('restauration pendant l\'import d\'une trace : 409', async () => {
  const tables = await sauvegarde();
  const ouvrir = fermer();
  // Sans altitudes : l'import attend le service d'altimétrie (ralenti).
  const gpx = '<gpx><trk><trkseg><trkpt lat="43.30" lon="-0.37"/><trkpt lat="43.31" lon="-0.36"/><trkpt lat="43.32" lon="-0.35"/></trkseg></trk></gpx>';
  const envoi = json('POST', '/api/import/gpx?name=Sortie', gpx, 'application/gpx+xml');
  try {
    await attendre(() => db.prepare("SELECT 1 FROM stages WHERE state = 'generating'").get());
    assert.strictEqual((await restaurer(tables)).status, 409);
  } finally { ouvrir(); }
  assert.strictEqual((await envoi).status, 200);
});

test('restauration pendant l\'import d\'une édition (unique ou en masse) : 409', async () => {
  const tables = await sauvegarde();
  let ouvrir = fermer();
  const envoi = json('POST', '/api/editions/import', { year: 1903 });
  try {
    await new Promise((r) => setTimeout(r, 100));
    const refus = await restaurer(tables);
    assert.strictEqual(refus.status, 409);
    assert.match(refus.body.error, /édition/);
  } finally { ouvrir(); }
  assert.strictEqual((await envoi).status, 200);

  ouvrir = fermer();
  try {
    assert.strictEqual((await json('POST', '/api/editions/import-all')).status, 202);
    assert.strictEqual((await restaurer(tables)).status, 409);
  } finally { ouvrir(); }
  await attendre(() => !require('../backend/routes/editions').importEnCours());
  assert.strictEqual((await restaurer(tables)).status, 200, 'l\'import terminé ne bloque plus');
});

// Sans remise en ordre, une étape sauvegardée pendant son calcul restait
// « en cours » pour toujours, et bloquait la restauration suivante.
test('étape sauvegardée pendant sa génération : restaurée en erreur, jamais « en cours »', async () => {
  const id = await creer('Prise en plein calcul');
  const tables = await sauvegarde();
  tables.stages.find((s) => s.id === id).state = 'generating';
  assert.strictEqual((await restaurer(tables)).status, 200);
  assert.strictEqual(etat(id), 'error');
  assert.strictEqual((await restaurer(tables)).status, 200, 'la restauration suivante passe');
});

// Pas de garde au réimport confirmé d'une édition (replace: true) : les
// identifiants d'étape ne sont jamais réutilisés (AUTOINCREMENT), l'ancienne
// génération n'a plus rien où écrire.
test('réimport confirmé d\'une édition pendant une génération : rien n\'est écrit sur la nouvelle', async () => {
  const imp = (await json('POST', '/api/editions/import', { year: 1903, replace: true })).body;
  const ancien = imp.stages[imp.stages.length - 1].id;
  const { generateStage } = require('../pipeline/generate');
  const ouvrir = fermer();
  // Un appel de routage en attente, puis un verrou neuf : le réimport passe.
  const calcul = generateStage(ancien).then(() => null, (e) => e);
  await attendre(() => /routage/.test(db.prepare('SELECT progress FROM stages WHERE id = ?').get(ancien).progress || ''));
  verrou.attente = null;
  const neuf = await json('POST', '/api/editions/import', { year: 1903, replace: true });
  assert.strictEqual(neuf.status, 200);
  ouvrir();
  assert.match(String(await calcul), /FOREIGN KEY/);
  const ids = neuf.body.stages.map((s) => s.id);
  assert.ok(ids.every((i) => i > ancien), 'identifiants neufs');
  for (const i of ids) {
    assert.strictEqual(etat(i), 'draft');
    assert.strictEqual(db.prepare('SELECT 1 FROM tracks WHERE stage_id = ?').get(i), undefined);
  }
});
