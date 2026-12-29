'use strict';
// Tour personnel (#1122) : l'éditeur n'envoie jamais de numéro d'étape, les
// étapes suivaient l'ordre d'import. Elles suivent le numéro, puis la date.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-ordre-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';
delete process.env.ETAPEFORGE_PUBLIC;

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { execFile } = require('child_process');
const { getDb } = require('../backend/db');

let serveur;
let base;
let perso;
let historique;
const json = async (p) => (await fetch(`${base}${p}`)).json();

before(async () => {
  const db = getDb();
  const edition = (name, year, custom) => db.prepare('INSERT INTO editions (name, year, is_custom) VALUES (?, ?, ?)').run(name, year, custom).lastInsertRowid;
  const etape = (ed, name, date, ordre) => db.prepare(`INSERT INTO stages (edition_id, name, date, stage_order, state) VALUES (?, ?, ?, ?, 'done')`).run(ed, name, date, ordre);
  perso = edition('Mon tour', null, 1);
  // Ordre d'import : 03/06, 01/06, sans date, 02/06 ; puis une étape numérotée.
  etape(perso, 'C', '2026-06-03', null);
  etape(perso, 'A', '2026-06-01', null);
  etape(perso, 'sans date', null, null);
  etape(perso, 'B', '2026-06-02', null);
  etape(perso, 'numéro 1', '2026-06-30', 1);
  historique = edition('Tour 1903', 1903, 0);
  // Édition historique : l'ordre reste numéro puis identifiant, dates ignorées.
  etape(historique, 'première', '1903-07-05', 1);
  etape(historique, 'demi a', '1903-07-09', 2);
  etape(historique, 'demi b', '1903-07-08', 2);
  const { app } = require('../backend/server');
  await new Promise((r) => (serveur = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
after(() => {
  serveur?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const PERSO = ['numéro 1', 'A', 'B', 'C', 'sans date'];
const HISTORIQUE = ['première', 'demi a', 'demi b'];
const noms = (liste) => liste.map((s) => (s.stage || s).name);

test('tour personnel : numéro, puis date, puis identifiant — carte, fiche du tour, liste et mini-site', async () => {
  for (const [id, attendu] of [[perso, PERSO], [historique, HISTORIQUE]]) {
    assert.deepStrictEqual(noms((await json(`/api/editions/${id}/mapdata`)).stages), attendu);
    assert.deepStrictEqual(noms((await json(`/api/editions/${id}`)).stages), attendu);
    assert.deepStrictEqual(noms((await json('/api/stages')).filter((s) => s.edition_id === id)), attendu);
    const { tourToStandaloneHtml } = require('../backend/exports');
    const html = tourToStandaloneHtml(id);
    const rangs = attendu.map((n) => html.indexOf(`"name":"${n}"`));
    assert.ok(rangs.every((r, i) => r >= 0 && (!i || r > rangs[i - 1])), `mini-site : ${rangs}`);
  }
});

test('site construit : même ordre', async () => {
  const dist = path.join(process.env.ETAPEFORGE_DATA_DIR, 'dist');
  await require('util').promisify(execFile)(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-site.js')], {
    env: { ...process.env, ETAPEFORGE_DIST_DIR: dist }, maxBuffer: 16 * 1024 * 1024,
  });
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(dist, 'data', f), 'utf8'));
  for (const [id, attendu] of [[perso, PERSO], [historique, HISTORIQUE]]) {
    assert.deepStrictEqual(noms(lire(`mapdata-${id}.json`).stages), attendu);
    assert.deepStrictEqual(noms(lire(`edition-${id}.json`).stages), attendu);
    assert.deepStrictEqual(noms(lire('stages.json').filter((s) => s.edition_id === id)), attendu);
  }
});
