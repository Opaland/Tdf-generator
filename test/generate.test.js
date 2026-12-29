'use strict';
// Chemins d'erreur de pipeline/generate.js et pipeline/importTrack.js — item de
// backlog issue #10, section F (étape à un seul waypoint, trace vide/illisible).

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-generate-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, after } = require('node:test');
const assert = require('node:assert');
const { getDb } = require('../backend/db');
const { generateStage, loadStageFull, geocodeOptsFor, resetInterruptedGenerations } = require('../pipeline/generate');
const { importTrackAsStage, parseGpx } = require('../pipeline/importTrack');
const { stageConfidence } = require('../pipeline/wikipedia');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

test('generateStage : étape introuvable → erreur explicite', async () => {
  await assert.rejects(() => generateStage(999999), /introuvable/);
});

// Trouvaille en corrigeant un signalement utilisateur (28/08/2026, étapes mal
// placées sur la carte) : geocode() (pipeline/geocode.js) déstructure
// `{ countryHint = 'fr' }` — cette valeur par défaut ne s'applique QU'à
// `undefined`, jamais à `null`. Un waypoint SQLite sans country_hint renvoie
// `country_hint: null` (jamais `undefined`) — passer ça tel quel comme
// `countryHint` aurait fait sauter la Géoplateforme pour Nominatim sur
// TOUTE étape existante, une régression massive plutôt qu'un correctif.
test('geocodeOptsFor() : countryHint absent de opts si country_hint est null (jamais posé à null explicitement)', () => {
  assert.deepStrictEqual(geocodeOptsFor({ country_hint: null }, null), { near: null });
  assert.deepStrictEqual(
    geocodeOptsFor({ country_hint: null }, { lat: 45, lon: 5 }),
    { near: { lat: 45, lon: 5 } }
  );
});

test('geocodeOptsFor() : countryHint posé quand country_hint est renseigné', () => {
  assert.deepStrictEqual(
    geocodeOptsFor({ country_hint: 'United Kingdom' }, null),
    { near: null, countryHint: 'United Kingdom' }
  );
});

test('loadStageFull : expose les réserves de confiance de l\'édition/étape (backlog #10, section D)', () => {
  // Rattachées à un couple (année, numéro d'étape) dans historic_routes.json,
  // pas à une colonne dédiée sur `stages` — vérifie le chemin de résolution
  // via l'édition (edition.year + stage.stage_order), pas juste la fonction
  // stageConfidence() elle-même (déjà couverte par test/historicRoutes.test.js).
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (2023, 'Tour de France 2023')").run();
  const st = db.prepare(
    `INSERT INTO stages (edition_id, stage_order, name, state, source) VALUES (?, 9, 'Étape 9', 'draft', '{"villes":"wikipedia"}')`
  ).run(ed.lastInsertRowid);
  const full = loadStageFull(st.lastInsertRowid);
  const expected = stageConfidence(2023, 9);
  assert.ok(expected.length > 0, 'hypothèse du test : 2023 étape 9 (Puy de Dôme) porte une réserve connue');
  // Affichée sans les renvois internes du journal (#1116).
  const { noteVerificationPublique: N } = require('../pipeline/notesPubliques');
  assert.deepStrictEqual(full.confidence, expected.map((c) => ({ ...c, claim: N(c.claim), ...(c.detail ? { detail: N(c.detail) } : {}) })));
});

test('loadStageFull : confidence vide pour une étape sans édition (créée dans l\'éditeur)', () => {
  const db = getDb();
  const st = db.prepare(`INSERT INTO stages (name, state) VALUES ('Étape libre', 'draft')`).run();
  const full = loadStageFull(st.lastInsertRowid);
  assert.deepStrictEqual(full.confidence, []);
});

function insertDoneStage(db, editionId, stageOrder, { stageType = 'montagne', ascentM = 1000, climbCategories = ['HC'] } = {}) {
  const r = db.prepare(
    `INSERT INTO stages (edition_id, stage_order, name, stage_type, state, total_ascent_m)
     VALUES (?, ?, ?, ?, 'done', ?)`
  ).run(editionId, stageOrder, `Étape ${stageOrder}`, stageType, ascentM);
  const stageId = r.lastInsertRowid;
  const insClimb = db.prepare(
    `INSERT INTO climbs (stage_id, name, category, start_km, end_km) VALUES (?, ?, ?, 0, 10)`
  );
  climbCategories.forEach((cat, i) => insClimb.run(stageId, `Côte ${i}`, cat));
  return stageId;
}

test('loadStageFull : pain.mountainStreak compte les jours de montagne consécutifs de l\'édition (backlog #10, section C)', () => {
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (2030, 'Édition test pénibilité')").run();
  const editionId = ed.lastInsertRowid;
  insertDoneStage(db, editionId, 1); // jour de montagne 1
  insertDoneStage(db, editionId, 2); // jour de montagne 2
  const stage3Id = insertDoneStage(db, editionId, 3); // jour de montagne 3

  const full = loadStageFull(stage3Id);
  assert.strictEqual(full.pain.mountainStreak, 3);
  assert.strictEqual(full.pain.climbScore, 5); // une côte HC
  assert.ok(full.pain.fatigueFactor > 1, 'la fatigue doit augmenter après plusieurs jours de montagne consécutifs');
  assert.strictEqual(full.pain.fatigueFactor, 1.3); // +15 % × 2 jours au-delà du premier
});

test('loadStageFull : pain.mountainStreak s\'arrête à un jour de plaine ou un trou dans la numérotation', () => {
  const db = getDb();
  const ed = db.prepare("INSERT INTO editions (year, name) VALUES (2031, 'Édition test pénibilité 2')").run();
  const editionId = ed.lastInsertRowid;
  insertDoneStage(db, editionId, 1);
  insertDoneStage(db, editionId, 2, { stageType: 'plaine', climbCategories: [] }); // rompt la série
  const stage3Id = insertDoneStage(db, editionId, 3);

  const full = loadStageFull(stage3Id);
  assert.strictEqual(full.pain.mountainStreak, 1, 'la série ne doit pas remonter au-delà du jour de plaine');
});

test('loadStageFull : pain reste défini (mais sans fatigue) pour une étape hors édition', () => {
  const db = getDb();
  const st = db.prepare(
    `INSERT INTO stages (name, stage_type, state, total_ascent_m) VALUES ('Étape libre', 'montagne', 'done', 800)`
  ).run();
  const insClimb = db.prepare(`INSERT INTO climbs (stage_id, name, category, start_km, end_km) VALUES (?, ?, ?, 0, 5)`);
  insClimb.run(st.lastInsertRowid, 'Côte', '2');
  const full = loadStageFull(st.lastInsertRowid);
  assert.strictEqual(full.pain.mountainStreak, 0);
  assert.strictEqual(full.pain.fatigueFactor, 1);
  assert.ok(full.pain.score > 0);
});

test('loadStageFull : expose les descentes persistées, blocs km décodés (backlog #10)', () => {
  const db = getDb();
  const st = db.prepare(`INSERT INTO stages (name, state) VALUES ('Étape avec descente', 'done')`).run();
  const stageId = st.lastInsertRowid;
  db.prepare(
    `INSERT INTO descents (stage_id, name, start_km, end_km, length_km, top_ele_m, bottom_ele_m,
       avg_gradient, max_gradient, irregularity_index, km_blocks, name_source)
     VALUES (?, 'Descente du Tourmalet', 10, 18, 8, 2000, 1520, -6, -9.5, 1.2, ?, 'climb-summit')`
  ).run(stageId, JSON.stringify([{ fromM: 10000, toM: 11000, ele0: 2000, ele1: 1940, gradient: -6 }]));
  const full = loadStageFull(stageId);
  assert.strictEqual(full.descents.length, 1);
  const d = full.descents[0];
  assert.strictEqual(d.name, 'Descente du Tourmalet');
  assert.strictEqual(d.avg_gradient, -6);
  assert.ok(Array.isArray(d.km_blocks), 'km_blocks doit être décodé du JSON stocké, pas laissé en chaîne');
  assert.strictEqual(d.km_blocks.length, 1);
});

test('loadStageFull : descents est un tableau vide (pas undefined) pour une étape sans descente détectée', () => {
  const db = getDb();
  const st = db.prepare(`INSERT INTO stages (name, state) VALUES ('Étape plate', 'done')`).run();
  const full = loadStageFull(st.lastInsertRowid);
  assert.deepStrictEqual(full.descents, []);
});

test('generateStage : un seul waypoint → refusé sans toucher l\'état de l\'étape', async () => {
  const db = getDb();
  const r = db.prepare(`INSERT INTO stages (name, state) VALUES ('Étape incomplète', 'draft')`).run();
  const stageId = r.lastInsertRowid;
  db.prepare('INSERT INTO waypoints (stage_id, idx, label, kind) VALUES (?, 0, ?, ?)').run(stageId, 'Pau', 'start');

  await assert.rejects(() => generateStage(stageId), /au moins deux waypoints/);

  const stage = db.prepare('SELECT state FROM stages WHERE id = ?').get(stageId);
  assert.strictEqual(stage.state, 'draft', 'le rejet précoce ne doit pas faire passer l\'étape en generating/error');
});

test('parseGpx : XML vide ou illisible → aucun point, pas d\'exception', () => {
  assert.deepStrictEqual(parseGpx(''), { points: [], name: null });
  assert.deepStrictEqual(parseGpx('<ceci>n\'est pas</du gpx>'), { points: [], name: null });
});

test('importTrackAsStage : trace vide → rejet explicite', async () => {
  await assert.rejects(() => importTrackAsStage([]), /vide ou illisible/);
});

test('importTrackAsStage : un seul point → rejet explicite', async () => {
  await assert.rejects(() => importTrackAsStage([{ lat: 43, lon: 1, ele: 200 }]), /vide ou illisible/);
});

// Epic 11.4 : en mode simulateur, aucun tag OSM — pas de résumé de revêtement
// « 100 % inconnu » qui encombrerait la fiche.
test('generateStage (simulateur) : tracks.surfaces reste NULL', async () => {
  const db = getDb();
  const id = db.prepare(`INSERT INTO stages (name, state) VALUES ('Surface simu', 'draft')`).run().lastInsertRowid;
  db.prepare(`INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon) VALUES (?, 0, 'A', 'start', 45.0, 5.0), (?, 1, 'B', 'finish', 45.1, 5.1)`).run(id, id);
  await generateStage(id);
  const full = loadStageFull(id);
  assert.strictEqual(full.track.router, 'simulateur');
  assert.strictEqual(full.track.surfaces, null);
});

// Revue d'architecture du 17/10/2026 (docs/ARCHITECTURE-REVIEW.md §3.1) : une
// étape restée `generating` après un crash bouclait à vie sur la fiche
// (frontend/stage.js) et perdait son bouton de relance dans Archives.
test('resetInterruptedGenerations : seules les étapes `generating` passent en erreur, avec un message adapté (étape vs trace), une seule fois', () => {
  const db = getDb();
  const stuck = db.prepare(
    `INSERT INTO stages (name, state, progress) VALUES ('Bloquée', 'generating', '{"step":"routage","percent":40}')`
  ).run().lastInsertRowid;
  db.prepare(`INSERT INTO waypoints (stage_id, idx, label) VALUES (?, 0, 'Pau'), (?, 1, 'Lourdes')`).run(stuck, stuck);
  // Trace importée (aucun waypoint) : generateStage() la rejetterait, seul un réimport aboutit.
  const trace = db.prepare(`INSERT INTO stages (name, stage_type, state) VALUES ('Trace', 'trace', 'generating')`).run().lastInsertRowid;
  const done = db.prepare(`INSERT INTO stages (name, state) VALUES ('Finie', 'done')`).run().lastInsertRowid;
  const draft = db.prepare(`INSERT INTO stages (name, state) VALUES ('Brouillon', 'draft')`).run().lastInsertRowid;

  assert.strictEqual(resetInterruptedGenerations(), 2);
  const s = db.prepare('SELECT state, error, progress FROM stages WHERE id = ?').get(stuck);
  assert.strictEqual(s.state, 'error');
  assert.match(s.error, /relancer la génération/);
  const t = db.prepare('SELECT state, error FROM stages WHERE id = ?').get(trace);
  assert.strictEqual(t.state, 'error');
  assert.match(t.error, /réimporter la trace/);
  assert.strictEqual(s.progress, null);
  assert.strictEqual(db.prepare('SELECT state FROM stages WHERE id = ?').get(done).state, 'done');
  assert.strictEqual(db.prepare('SELECT state FROM stages WHERE id = ?').get(draft).state, 'draft');
  assert.strictEqual(resetInterruptedGenerations(), 0);
});
