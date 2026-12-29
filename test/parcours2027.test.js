'use strict';
// Tour 2027 : parcours présenté le 22/10/2026, course à venir (#1119, #1120).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(racine, f), 'utf8');

// Les textes qui parlent du Tour 2027 au lecteur ou au mainteneur.
const TEXTES = ['frontend/archives.html', 'README.md', 'docs/PRESENTATION.md', 'scripts/sonde-etranger.js'];
const PERIME = /2027[^.]{0,120}(pas (encore )?(été )?annoncé|aucun[^.]{0,40}annoncé)|(aucun|pas)[^.]{0,60}(Tour )?2027[^.]{0,60}annoncé|2027\*{0,2}[^.]{0,200}attend l'annonce/i;

test('aucun texte ne dit que le Tour 2027 n\'est pas annoncé (#1119)', () => {
  for (const f of TEXTES) {
    const texte = lire(f).replace(/^\/\/ ?/gm, '').replace(/\s+/g, ' ');
    assert.doesNotMatch(texte, PERIME, f);
  }
});

test('la page Archives date l\'annonce et cite la source officielle (#1119)', () => {
  const page = lire('frontend/archives.html');
  assert.match(page, /22\/10\/2026/);
  assert.match(page, /href="https:\/\/www\.letour\.fr\/fr\/parcours-general"/);
});

// ------------------------------------------------------------------ #1120
const os = require('node:os');
process.env.ETAPEFORGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-2027-'));
const { setOffline } = require('../pipeline/http');
setOffline(true);
const annonces = require('../pipeline/data/parcours_annonces.json');
const { annonce, sqlCourue, STATUT } = require('../pipeline/parcoursAnnonces');
const { importEdition, allTdfYears, LAST_KNOWN_YEAR } = require('../pipeline/importer');
const { getDb } = require('../backend/db');

const lireDonnee = (f) => JSON.parse(lire(`pipeline/data/${f}`));

test('parcours annoncés : étapes, sommes, dates et sources officielles (#1120)', () => {
  for (const [cle, n, total] of [['2027', 21, 3479], ['2027-femmes', 9, 1156]]) {
    const a = annonces.editions[cle];
    assert.strictEqual(a.etapes.length, n, cle);
    assert.deepStrictEqual(a.etapes.map((s) => s.number), [...Array(n).keys()].map((i) => i + 1));
    assert.strictEqual(a.etapes.reduce((t, s) => t + s.distance_km, 0), total, cle);
    assert.strictEqual(a.distance_km, total);
    const hote = cle.endsWith('femmes') ? 'www.letourfemmes.fr' : 'www.letour.fr';
    let avant = '';
    for (const s of a.etapes) {
      assert.strictEqual(s.source, `https://${hote}/fr/etape-${s.number}`, `${cle}/${s.number}`);
      assert.ok(s.date.startsWith('2027-') && s.date > avant, `${cle}/${s.number} : date ${s.date}`);
      avant = s.date;
      assert.ok(s.start && s.finish && !('winner' in s), `${cle}/${s.number}`);
    }
  }
});

test('une édition annoncée va au-delà des années courues, et n\'est dans aucune donnée historique (#1120)', () => {
  for (const cle of Object.keys(annonces.editions)) {
    const an = parseInt(cle, 10);
    // Après la course : retirer l'entrée avant de relever LAST_KNOWN_YEAR.
    assert.ok(an > LAST_KNOWN_YEAR, cle);
    assert.ok(!allTdfYears().includes(an), cle);
    assert.strictEqual(lireDonnee('stage_towns.json').editions[cle], undefined, `stage_towns ${cle}`);
    for (const f of ['palmares.json', 'palmares_femmes.json', 'vainqueurs_etapes.json', 'stage_itineraries.json', 'historic_routes.json']) {
      const doc = lireDonnee(f);
      assert.strictEqual((doc.editions || doc)[cle], undefined, `${f} ${cle}`);
    }
  }
  assert.ok(!require('../pipeline/femmes').femmes().editions.some((e) => e.annee > LAST_KNOWN_YEAR));
});

test('l\'édition 2027 s\'importe hors ligne, hommes et femmes, sans vainqueur (#1120)', async () => {
  for (const [category, n] of [['hommes', 21], ['femmes', 9]]) {
    const { edition, stages } = await importEdition(2027, { category });
    assert.strictEqual(stages.length, n);
    const source = JSON.parse(edition.source);
    assert.strictEqual(source.annonce, '2026-10-22');
    assert.match(source.notes, /course à venir/);
    for (const s of getDb().prepare('SELECT * FROM stages WHERE edition_id = ? ORDER BY stage_order').all(edition.id)) {
      assert.strictEqual(s.status, STATUT);
      const src = JSON.parse(s.source);
      assert.strictEqual(src.vainqueur, null);
      assert.match(src.villes, /^https:\/\/www\.letour(femmes)?\.fr\/fr\/etape-\d+$/);
    }
  }
});

test('les étapes britanniques portent leur pays : géocodées hors de France (#1120)', () => {
  const rows = getDb().prepare(`SELECT w.label, w.country_hint, w.source FROM waypoints w
    JOIN stages s ON s.id = w.stage_id JOIN editions e ON e.id = s.edition_id WHERE e.year = 2027`).all();
  const britanniques = ['Édimbourg', 'Carlisle', 'Keswick', 'Liverpool', 'Welshpool', 'Cardiff', 'Leeds', 'Manchester', 'Sheffield', 'Londres'];
  for (const w of rows) {
    assert.strictEqual(w.source, 'parcours annoncé');
    assert.strictEqual(['England', 'Scotland', 'Wales'].includes(w.country_hint), britanniques.includes(w.label), w.label);
  }
});

test('les arrivées en altitude ou au lieu-dit ne se placent pas sur un homonyme (#1120)', () => {
  const q = getDb().prepare(`SELECT w.lat, w.lon FROM waypoints w JOIN stages s ON s.id = w.stage_id JOIN editions e ON e.id = s.edition_id
    WHERE e.year = 2027 AND e.category = ? AND s.stage_order = ? ORDER BY w.idx DESC LIMIT 1`);
  assert.deepStrictEqual({ ...q.get('hommes', 9) }, { lat: 45.903459, lon: 5.761663 });
  assert.deepStrictEqual({ ...q.get('hommes', 18) }, { lat: 42.83311, lon: 0.236499 });
  assert.deepStrictEqual({ ...q.get('femmes', 7) }, { lat: 46.006114, lon: 3.799246 });
});

test('une étape annoncée et générée n\'entre ni dans « Chez moi » ni dans le catalogue des côtes (#1120)', async () => {
  const db = getDb();
  const st = db.prepare('SELECT s.id FROM stages s JOIN editions e ON e.id = s.edition_id WHERE e.year = 2027 LIMIT 1').get();
  db.prepare("UPDATE stages SET state = 'done' WHERE id = ?").run(st.id);
  db.prepare('UPDATE waypoints SET lat = 49.6, lon = -1.6 WHERE stage_id = ?').run(st.id);
  db.prepare("INSERT INTO tracks (stage_id, geojson, distance_m, router) VALUES (?, ?, 7200, 'brouter')")
    .run(st.id, JSON.stringify({ geometry: { coordinates: [[-1.6, 49.6], [-1.5, 49.6]] } }));
  db.prepare("INSERT INTO climbs (stage_id, name, category, summit_ele_m, km_blocks) VALUES (?, 'Côte annoncée', '4', 100, '[]')").run(st.id);
  const { tracked, waypointed } = require('../backend/routes/search').readDbStages(db);
  assert.deepStrictEqual([...tracked, ...waypointed].filter((s) => s.year === 2027), []);
  const { app } = require('../backend/server');
  const serveur = app.listen(0, '127.0.0.1');
  await new Promise((ok) => serveur.once('listening', ok));
  try {
    const base = `http://127.0.0.1:${serveur.address().port}`;
    const cotes = await (await fetch(`${base}/api/climbs`)).json();
    assert.deepStrictEqual(cotes.filter((c) => c.edition_year === 2027), []);
  } finally {
    serveur.close();
  }
});

test('la condition « édition courue » laisse passer une source absente ou illisible (#1120)', () => {
  const db = getDb();
  const q = db.prepare(`SELECT COUNT(*) n FROM (SELECT ? AS source) e WHERE ${sqlCourue('e')}`);
  assert.strictEqual(q.get(null).n, 1);
  assert.strictEqual(q.get('pas du JSON').n, 1);
  assert.strictEqual(q.get('{"notes":"x"}').n, 1);
  assert.strictEqual(q.get('{"annonce":"2026-10-22"}').n, 0);
  assert.strictEqual(annonce(2026), null);
});

test('Archives accepte l\'année 2027 et dit que la course est à venir (#1120)', () => {
  assert.match(lire('frontend/archives.html'), /id="f-year" type="number" min="1903" max="2027"/);
  assert.match(lire('frontend/archives.js'), /parcours annoncé, course à venir/);
});
