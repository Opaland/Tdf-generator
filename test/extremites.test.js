'use strict';
// Départ et arrivée d'un tracé reconstitué, comparés aux positions
// vérifiées (issue #977, story 44.21).
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-extremites-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const X = require('../pipeline/extremites');
const { getDb } = require('../backend/db');
const { loadStageFull } = require('../pipeline/generate');

global.location = { search: '' };
global.EF = require('../frontend/common.js');
global.EFProfile = require('../frontend/profile.js');
const { extremitesHtml } = require('../frontend/stage.js');

const p = (label, lat, lon, confidence = 'ok') => ({ label, lat, lon, confidence });
const PAU = p('Pau', 43.3, -0.37);
const TOUTES = {
  1990: { stages: [{ date: '1990-07-04', start: p('Nantes', 47.22, -1.55), finish: p('Mont Saint-Michel', 48.636, -1.511, 'verifie') }] },
  2000: { stages: [
    { date: '2000-07-01', start: PAU, finish: PAU },
    { date: '2000-07-01', start: PAU, finish: p('Luchon', 42.79, 0.59) },
    { date: '2000-07-02', start: p('Ici', 45, 1, 'douteux'), finish: p('Là', 45, 2) },
  ] },
  '2023-femmes': { stages: [{ date: '2023-07-29', start: p('Lannemezan', 43.12, 0.38), finish: p('Col du Tourmalet', 42.908, 0.145) }] },
};
const e = (annee, date, nom, categorie) => ({ annee, date, nom, categorie });

test('arrivée à des centaines de km : signalée ; bonne à 10 km près : rien', () => {
  const q = e(1990, '1990-07-04', 'Étape 4 : Nantes → Mont Saint-Michel');
  assert.deepStrictEqual(X.extremitesMalPlacees(q, { lat: 47.22, lon: -1.55 }, { lat: 43.2, lon: 1.3 }, TOUTES), [{ role: 'arrivée', lieu: 'Mont Saint-Michel', km: 642 }]);
  assert.deepStrictEqual(X.extremitesMalPlacees(q, { lat: 47.22, lon: -1.55 }, { lat: 48.6, lon: -1.45 }, TOUTES), []);
});

test('même jour : la bonne étape ; deux possibles, autre nom ou autre date : aucune', () => {
  const r = (nom, date = '2000-07-01') => X.etapeRelevee(e(2000, date, nom), TOUTES);
  assert.strictEqual(r('Étape 1b : Pau → Luchon').finish.label, 'Luchon');
  assert.strictEqual(r('Étape 1a : Pau → Pau').finish.label, 'Pau');
  assert.strictEqual(r('Ma sortie du 1er juillet'), null);
  assert.strictEqual(r('Étape 1b : Pau → Luchon', '2000-07-03'), null);
  assert.strictEqual(r('Étape 1b : Pau → Luchon', null), null);
});

test('position douteuse jamais opposée ; édition féminine lue à part', () => {
  const v = X.positionsVerifiees(e(2000, '2000-07-02', 'Ici → Là'), TOUTES);
  assert.deepStrictEqual([v.depart, v.arrivee.lieu], [null, 'Là']);
  assert.strictEqual(X.etapeRelevee(e(2023, '2023-07-29', 'Lannemezan → Col du Tourmalet'), TOUTES), null);
  assert.ok(X.etapeRelevee(e(2023, '2023-07-29', 'Lannemezan → Col du Tourmalet', 'femmes'), TOUTES));
});

test('relevé réel : Hautacam 1994 finit à Hautacam, pas à Tarbes', () => {
  const l = X.extremitesMalPlacees(e(1994, '1994-07-13', 'Étape 11 : Cahors → Hautacam'), { lat: 44.446837, lon: 1.434703 }, { lat: 43.256143, lon: 0.098707 });
  assert.deepStrictEqual(l.map((x) => [x.role, x.lieu]), [['arrivée', 'Hautacam']]);
  assert.ok(l[0].km > 25 && l[0].km < 40);
});

test('loadStageFull : signalée pour l’édition importée, jamais pour une édition à la main', () => {
  const db = getDb();
  const cree = (custom) => {
    const ed = db.prepare('INSERT INTO editions (year, name, is_custom) VALUES (1994, ?, ?)').run(`E${custom}`, custom).lastInsertRowid;
    const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, 11, 'Étape 11 : Cahors → Hautacam', '1994-07-13', 'done')").run(ed).lastInsertRowid;
    const ins = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, ?, ?, 100, 100)');
    ins.run(id, 0, 0, 44.446837, 1.434703);
    ins.run(id, 1, 264800, 43.256143, 0.098707);
    return loadStageFull(id).extremites;
  };
  assert.deepStrictEqual(cree(0).map((x) => x.lieu), ['Hautacam']);
  assert.deepStrictEqual(cree(1), []);
});

test('fiche : avis en clair et échappé ; rien sans écart ni sur une donnée malformée', () => {
  const h = extremitesHtml([{ role: 'départ', lieu: '<b>A', km: 12 }, { role: 'arrivée', lieu: 'B', km: 664 }]);
  assert.match(h, /Tracé à refaire\.<\/b> Il part à 12 km de <b>&lt;b&gt;A<\/b> et finit à 664 km de <b>B<\/b>/);
  for (const x of [undefined, null, [], 'x', [{ role: '<i>', lieu: 'A', km: 3 }], [{ role: 'arrivée', lieu: 'A', km: '9' }]]) assert.strictEqual(extremitesHtml(x), '');
});

// Story 44.22 : la génération part des positions vérifiées.
const { generateStage } = require('../pipeline/generate');

function etapeEnBase(custom, points) {
  const db = getDb();
  const ed = db.prepare('INSERT INTO editions (year, name, is_custom) VALUES (1994, ?, ?)').run(`G${custom}${Math.random()}`, custom).lastInsertRowid;
  const id = db.prepare("INSERT INTO stages (edition_id, stage_order, name, date, state) VALUES (?, 11, 'Étape 11 : Cahors → Hautacam', '1994-07-13', 'draft')").run(ed).lastInsertRowid;
  points.forEach((w, i) => db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, geocode, altitude_hint_m) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, i, w.label, w.kind || 'via', w.lat ?? null, w.lon ?? null, w.geocode ? JSON.stringify(w.geocode) : null, w.alt ?? null));
  return id;
}
const pointsDe = (id) => getDb().prepare('SELECT label, lat, lon, geocode, altitude_hint_m FROM waypoints WHERE stage_id = ? ORDER BY idx').all(id);
const VRAI = X.positionsVerifiees(e(1994, '1994-07-13', 'Étape 11 : Cahors → Hautacam'));

test('generateStage : positions vérifiées au départ et à l’arrivée, la fiche ne signale plus rien', async () => {
  const id = etapeEnBase(0, [{ label: 'Cahors', kind: 'start' }, { label: 'Lourdes' }, { label: 'Hautacam', kind: 'finish' }]);
  await generateStage(id);
  const p = pointsDe(id);
  assert.deepStrictEqual([p[0].lat, p[0].lon, p[2].lat, p[2].lon], [VRAI.depart.lat, VRAI.depart.lon, VRAI.arrivee.lat, VRAI.arrivee.lon]);
  assert.deepStrictEqual(p.map((w) => JSON.parse(w.geocode).source === X.SOURCE), [true, false, true]);
  assert.deepStrictEqual(loadStageFull(id).extremites, []);
});

test('generateStage : une position déjà posée reste ; une édition à la main est géocodée', async () => {
  const pose = etapeEnBase(0, [{ label: 'Cahors', kind: 'start', lat: 44.5, lon: 1.5 }, { label: 'Hautacam', kind: 'finish' }]);
  await generateStage(pose);
  assert.deepStrictEqual([pointsDe(pose)[0].lat, pointsDe(pose)[0].geocode], [44.5, null]);
  const main = etapeEnBase(1, [{ label: 'Cahors', kind: 'start' }, { label: 'Hautacam', kind: 'finish' }]);
  await generateStage(main);
  for (const w of pointsDe(main)) assert.notStrictEqual(JSON.parse(w.geocode).source, X.SOURCE);
});

test('reprise : seules les étapes mal placées par géocodage, une seule fois, positions curées gardées', () => {
  const db = getDb();
  const faite = (points, fin) => {
    const id = etapeEnBase(0, points);
    const ins = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, ?, ?, 1, 1)');
    ins.run(id, 0, 0, VRAI.depart.lat, VRAI.depart.lon);
    ins.run(id, 1, 9, fin.lat, fin.lon);
    db.prepare("UPDATE stages SET state = 'done' WHERE id = ?").run(id);
    return id;
  };
  const tarbes = { lat: 43.256, lon: 0.0987 };
  const g = (source, ele) => ({ lat: 1, lon: 1, source, ele });
  const depart = { label: 'Cahors', lat: 44.45, lon: 1.44, geocode: g('geopf') };
  const mal = faite([depart, { label: 'Curé', lat: 43.5, lon: 0.5 }, { label: 'Col', lat: 43.4, lon: 0.4, geocode: g('nominatim', 900), alt: 900 }, { label: 'Hautacam', ...tarbes, geocode: g('geopf'), alt: 1520 }], tarbes);
  const bonne = faite([depart, { label: 'Hautacam', lat: 43, lon: 0, geocode: g('geopf') }], VRAI.arrivee);
  const curee = faite([depart, { label: 'Hautacam', ...tarbes }], tarbes);
  const dejaReprise = faite([depart, { label: 'Hautacam', ...tarbes, geocode: g(X.SOURCE) }], tarbes);
  const r = X.reprendreMalPlacees(db);
  assert.ok(r.includes(mal), 'reprise');
  for (const [nom, id] of Object.entries({ bonne, curee, dejaReprise })) assert.ok(!r.includes(id), nom);
  const p = pointsDe(mal);
  assert.deepStrictEqual(p.map((w) => [w.lat, w.geocode]), [[null, null], [43.5, null], [null, null], [null, null]]);
  assert.deepStrictEqual(p.map((w) => w.altitude_hint_m), [null, null, null, 1520], 'altitude du mauvais géocodage oubliée, celle de l’import gardée');
  assert.strictEqual(db.prepare('SELECT state FROM stages WHERE id = ?').get(mal).state, 'draft');
  assert.deepStrictEqual(X.reprendreMalPlacees(db), [], 'une seconde relance ne reprend rien');
});
