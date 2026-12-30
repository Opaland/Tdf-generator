'use strict';
// Lot 5, groupe 4 : noms et types d'étape en français à la lecture (#1046) et
// type d'étape sur la page d'une édition (#1023). Les noms saisis à la main
// ne sont jamais réécrits.

const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { test, after } = require('node:test');
const assert = require('node:assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-lot5g4-'));
process.env.ETAPEFORGE_DATA_DIR = path.join(dir, 'data');
process.env.ETAPEFORGE_OFFLINE = '1';
// Base fermée avant : Windows ne supprime pas un fichier ouvert (EPERM).
after(() => {
  require('../backend/db').closeDb();
  require('../pipeline/fsPortable').removeSync(dir);
});

const ROOT = path.join(__dirname, '..');
const EF = require('../frontend/common.js');
const A = require('../pipeline/affichage');
const WIKI = JSON.stringify({ villes: 'wikipedia', type: 'wikipedia' });

test('#1046 : types anglais traduits, types inconnus laissés tels quels', () => {
  assert.strictEqual(EF.typeEtape('Half Stage'), 'demi-étape');
  assert.strictEqual(EF.typeEtape('Intermediate stage'), 'accidentée');
  assert.strictEqual(EF.typeEtape('Individual time trial'), 'clm');
  assert.strictEqual(EF.typeEtape('Team time trial'), 'clm par équipes');
  assert.strictEqual(EF.typeEtape('Étape mystère'), 'Étape mystère');
  assert.strictEqual(EF.typeEtape(null), null);
  assert.strictEqual(EF.libelleType('clm'), 'contre-la-montre');
  assert.strictEqual(EF.libelleType('clm par équipes'), 'contre-la-montre par équipes');
  assert.strictEqual(EF.libelleType('plaine'), 'plaine');
});

test('#1046 : villes anglaises d’un nom d’étape importé', () => {
  assert.strictEqual(A.nomEtape('Étape 1 : Dunkirk → Ghent'), 'Étape 1 : Dunkerque → Gand');
  assert.strictEqual(A.nomEtape('Prologue : The Hague'), 'Prologue : La Haye');
  assert.strictEqual(A.nomEtape('Étape 4 : Brussels (circuit)'), 'Étape 4 : Bruxelles (circuit)');
  assert.strictEqual(A.nomEtape('Étape 2 : Nice, France → Geneva, Switzerland'), 'Étape 2 : Nice → Genève');
  assert.strictEqual(A.nomEtape('Ma sortie à Ghent'), 'Ma sortie à Ghent');
});

test('#1046 : traduit à la lecture une étape de Wikipédia, jamais une étape saisie', () => {
  const lu = A.etapeAffichee({ name: 'Étape 1 : Dunkirk → Ghent', stage_type: 'Half Stage', source: WIKI });
  assert.deepStrictEqual([lu.name, lu.stage_type], ['Étape 1 : Dunkerque → Gand', 'demi-étape']);
  const saisi = { name: 'Étape 1 : Dunkirk → Ghent', stage_type: 'Intermediate stage', source: null };
  assert.deepStrictEqual(A.etapeAffichee(saisi), saisi);
  assert.deepStrictEqual(A.etapeAffichee({ ...saisi, source: '{cassé' }).name, saisi.name);
});

test('#1023 : type d’étape sur la page de l’édition, seulement quand la donnée le porte', () => {
  global.EF = EF;
  const E = require('../frontend/edition.js');
  assert.match(E.typeHtml('clm'), />contre-la-montre</);
  assert.strictEqual(E.typeHtml(undefined), '');
  assert.doesNotMatch(E.typeHtml('<img>'), /<img>/);
  const url = 'https://en.wikipedia.org/wiki/1978_Tour_de_France';
  assert.match(E.sourceEtapesHtml(url, true), /types d'étape/);
  assert.doesNotMatch(E.sourceEtapesHtml(url), /types d'étape/);
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const page = require('../pipeline/editionPages').editionPage(1989);
  page.stages[0].type = 'clm';
  const { html } = pageEdition({ page, site: 'https://exemple.test/' });
  assert.match(html, />contre-la-montre</);
});

test('#1046 et #1023 : API et site construit', async () => {
  const { getDb } = require('../backend/db');
  const db = getDb();
  // Étape 1 de 1989 telle que l'import l'écrit : la date la relie à la transcription.
  const towns = JSON.parse(fs.readFileSync(path.join(ROOT, 'pipeline/data/stage_towns.json'), 'utf8')).editions['1989'].stages;
  const s1 = towns.find((s) => s.number === 1 && !s.prologue);
  const ed = db.prepare("INSERT INTO editions (year, name, is_custom, category, source) VALUES (1989, 'Tour 1989', 0, 'hommes', '{}')").run().lastInsertRowid;
  const ins = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, stage_type, state, source, status) VALUES (?, ?, ?, ?, ?, 'done', ?, 'historique')");
  ins.run(ed, 0, 'Prologue : Luxembourg City', towns.find((s) => s.prologue).date, 'Individual time trial', WIKI);
  const id = ins.run(ed, 1, 'Étape 1 : Dunkirk → Ghent', s1.date, 'Half Stage', WIKI).lastInsertRowid;
  const wp = db.prepare("INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, source) VALUES (?, ?, ?, ?, ?, ?, 'wikipedia')");
  wp.run(id, 0, 'Dunkirk', 'start', 51.03, 2.37);
  wp.run(id, 1, 'Ghent', 'finish', 51.05, 3.72);

  const { app } = require('../backend/server');
  const serveur = app.listen(0);
  try {
    const base = `http://127.0.0.1:${serveur.address().port}`;
    const get = async (u) => (await fetch(base + u)).json();
    const liste = (await get('/api/stages')).find((s) => s.id === id);
    assert.deepStrictEqual([liste.name, liste.stage_type, 'source' in liste], ['Étape 1 : Dunkerque → Gand', 'demi-étape', false]);
    const fiche = await get(`/api/stages/${id}`);
    assert.strictEqual(fiche.stage.name, 'Étape 1 : Dunkerque → Gand');
    const edition = await get(`/api/editions/${ed}`);
    assert.strictEqual(edition.stages.find((s) => s.id === id).stage_type, 'demi-étape');
    const itineraire = await get('/api/itineraries/1989');
    assert.strictEqual(itineraire.stages.find((s) => s.key === '1').type, 'demi-étape');
  } finally {
    serveur.close();
  }

  const dist = path.join(dir, 'dist');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-site.js')], {
    env: { ...process.env, ETAPEFORGE_DIST_DIR: dist }, stdio: 'pipe', timeout: 120000,
  });
  const lire = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  for (const f of ['data/stages.json', `data/edition-${ed}.json`, `data/stage-${id}.json`, `tour-1989-${ed}.html`]) {
    const corps = lire(f);
    assert.match(corps, /Étape 1 : Dunkerque → Gand/, f);
    assert.doesNotMatch(corps, /Dunkirk|Ghent|Half Stage/, f);
  }
  const it = JSON.parse(lire('data/itinerary-1989.json'));
  assert.strictEqual(it.stages.find((s) => s.key === '1').type, 'demi-étape');
  assert.match(lire('partage/edition-1989.html'), />demi-étape</);
});
