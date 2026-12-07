'use strict';
// Sauvegarde portable (export/import JSON) — backlog #10, "réfléchisses à
// mettre en place des backend pour la gestion des datas". Complète (ne
// remplace pas) backend/backup.js (sauvegarde fichier .sqlite planifiée,
// testée dans test/backup.test.js) : voir backend/routes/admin.js pour la
// distinction reprise-après-sinistre vs portabilité.

const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-backupportable-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');

let appServer;
let base;
let getDb;

before(async () => {
  const { app } = require('../backend/server');
  ({ getDb } = require('../backend/db'));
  await new Promise((r) => (appServer = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${appServer.address().port}`;
});

after(() => {
  appServer?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  const db = getDb();
  for (const t of ['km_analysis', 'descents', 'climbs', 'elevation_samples', 'tracks', 'waypoints', 'stages', 'gear', 'editions']) {
    db.prepare(`DELETE FROM ${t}`).run();
  }
});

async function createEdition(name, year) {
  const res = await fetch(`${base}/api/editions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, year }),
  });
  return (await res.json()).id;
}

async function createStage(name, edition_id) {
  const res = await fetch(`${base}/api/stages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name, edition_id,
      waypoints: [{ label: 'Départ', kind: 'start' }, { label: 'Arrivée', kind: 'finish' }],
    }),
  });
  return (await res.json()).id;
}

async function exportBackup() {
  const res = await fetch(`${base}/api/backup/export`);
  assert.strictEqual(res.status, 200);
  return res.json();
}

async function importBackup(payload) {
  return fetch(`${base}/api/backup/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

test('GET /api/backup/export : base vide → toutes les tables présentes, vides', async () => {
  const dump = await exportBackup();
  assert.strictEqual(dump.version, 1);
  assert.strictEqual(dump.schema_version, require('../backend/db').SCHEMA_VERSION); // migration de la base source (PR #369)
  assert.ok(dump.exported_at);
  for (const t of ['editions', 'gear', 'stages', 'waypoints', 'tracks', 'elevation_samples', 'climbs', 'descents', 'km_analysis']) {
    assert.deepStrictEqual(dump.tables[t], [], `${t} doit être un tableau vide`);
  }
});

test('GET /api/backup/export : n\'inclut jamais users/sessions/caches (même vides, la clé ne doit pas exister)', async () => {
  const dump = await exportBackup();
  for (const t of ['users', 'sessions', 'geocode_cache', 'elevation_cache', 'api_cache']) {
    assert.strictEqual(dump.tables[t], undefined, `${t} ne doit jamais apparaître dans l'export`);
  }
});

test('GET /api/backup/export : reflète fidèlement les données créées', async () => {
  const editionId = await createEdition('Tour de test', 2024);
  await createStage('Étape 1', editionId);
  const dump = await exportBackup();
  assert.strictEqual(dump.tables.editions.length, 1);
  assert.strictEqual(dump.tables.editions[0].name, 'Tour de test');
  assert.strictEqual(dump.tables.stages.length, 1);
  assert.strictEqual(dump.tables.waypoints.length, 2);
});

test('POST /api/backup/import : sans confirm:true → 400, base inchangée', async () => {
  const editionId = await createEdition('Ne pas toucher', 2020);
  const res = await importBackup({ tables: { editions: [] } });
  assert.strictEqual(res.status, 400);
  const stillThere = getDb().prepare('SELECT id FROM editions WHERE id = ?').get(editionId);
  assert.ok(stillThere, 'la base ne doit pas être modifiée sans confirm:true');
});

test('POST /api/backup/import : tables absent ou mal typé → 400', async () => {
  let res = await importBackup({ confirm: true });
  assert.strictEqual(res.status, 400);
  res = await importBackup({ confirm: true, tables: [] });
  assert.strictEqual(res.status, 400);
  res = await importBackup({ confirm: true, tables: 'x' });
  assert.strictEqual(res.status, 400);
});

test('round-trip : export → modification de la base → réimport restaure exactement l\'état exporté (remplacement, pas fusion)', async () => {
  const editionId = await createEdition('Édition d\'origine', 2022);
  await createStage('Étape à conserver', editionId);
  const dump = await exportBackup();

  // Modification après l'export : une nouvelle édition qui ne doit PAS
  // survivre au réimport (preuve que c'est un remplacement, pas un ajout).
  await createEdition('Édition ajoutée après l\'export', 2099);
  assert.strictEqual(getDb().prepare('SELECT COUNT(*) n FROM editions').get().n, 2);

  const res = await importBackup({ confirm: true, tables: dump.tables });
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.counts.editions, 1);
  assert.strictEqual(body.counts.stages, 1);

  const editions = getDb().prepare('SELECT * FROM editions').all();
  assert.strictEqual(editions.length, 1, 'l\'édition ajoutée après l\'export ne doit pas survivre au réimport');
  assert.strictEqual(editions[0].id, editionId, 'l\'id d\'origine doit être préservé (les FK stage.edition_id en dépendent)');
  assert.strictEqual(editions[0].name, 'Édition d\'origine');
});

test('POST /api/backup/import : colonne inconnue → 400, base inchangée (rien n\'est écrit)', async () => {
  const editionId = await createEdition('Protégée', 2021);
  const res = await importBackup({
    confirm: true,
    tables: { editions: [{ id: 1, name: 'x', colonne_qui_nexiste_pas: 'y' }] },
  });
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /colonne inconnue/);
  const stillThere = getDb().prepare('SELECT id FROM editions WHERE id = ?').get(editionId);
  assert.ok(stillThere, 'un fichier invalide ne doit rien écrire, même partiellement');
});

test('POST /api/backup/import : valeur non liable (objet imbriqué) → 400 propre, pas un crash 500 avec stack trace', async () => {
  const res = await importBackup({
    confirm: true,
    tables: { editions: [{ id: 1, year: null, name: 'x', is_custom: 0, source: { nested: true }, created_at: 'x' }] },
  });
  assert.strictEqual(res.status, 400);
  const json = await res.json();
  assert.match(json.error, /type non pris en charge/);
});

test('POST /api/backup/import : accepte un payload de plus de 2 Mo avec le Content-Type JSON standard', async () => {
  // ~55 Ko/étape mesuré en pratique (surtout elevation_samples) : quelques
  // dizaines d'étapes suffisent à dépasser l'ancienne limite de 2 Mo — voir
  // backend/server.js pour pourquoi la limite globale est passée à 20mb
  // plutôt qu'un second body-parser scopé à cette route (qui ne fonctionne
  // pas : le premier parseur qui matche le Content-Type rejette la requête
  // avant qu'un second, plus loin dans la chaîne, ne puisse la voir).
  // 3 Mo, dépasse l'ancienne limite de 2 Mo. Du JSON valide : la colonne est
  // relue par JSON.parse (GET /api/editions), et l'import la vérifie (35.17).
  const bigSource = JSON.stringify({ notes: 'x'.repeat(3 * 1024 * 1024) });
  const res = await importBackup({
    confirm: true,
    tables: { editions: [{ id: 1, year: 2024, name: 'Grosse édition', is_custom: 0, source: bigSource, created_at: '2024-01-01 00:00:00' }] },
  });
  const json = await res.json();
  assert.strictEqual(res.status, 200, `réponse inattendue : ${res.status} ${JSON.stringify(json)}`);
  assert.strictEqual(json.counts.editions, 1);
  assert.strictEqual(getDb().prepare('SELECT length(source) n FROM editions WHERE id = 1').get().n, bigSource.length);
});

// Trouvaille de sprint dédié : isBindable() (backend/routes/admin.js) ne vérifiait
// que `typeof v === 'number'`, contrairement à optionalNumber() plus haut
// dans le même fichier qui utilise Number.isFinite. `1e999` est un nombre
// syntaxiquement valide en JSON mais JSON.parse('1e999') === Infinity — et
// better-sqlite3 accepte Infinity comme paramètre lié sans se plaindre,
// empoisonnant silencieusement la colonne. Construit le corps de requête à
// la main (pas JSON.stringify) : JSON.stringify(Infinity) redonne `null`,
// ça ne reproduirait pas l'attaque réelle (un fichier de sauvegarde forgé
// contenant le littéral `1e999`, jamais une valeur JS Infinity sérialisée).
test('POST /api/backup/import : 1e999 (Infinity après JSON.parse) sur un champ numérique → 400, pas silencieusement accepté', async () => {
  const editionId = await createEdition('Protégée aussi', 2019);
  const body = `{"confirm":true,"tables":{"editions":[{"id":1,"year":1e999,"name":"x","is_custom":0,"source":null,"created_at":"x"}]}}`;
  const res = await fetch(`${base}/api/backup/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /type non pris en charge/);
  const stillThere = getDb().prepare('SELECT id FROM editions WHERE id = ?').get(editionId);
  assert.ok(stillThere, 'un champ Infinity ne doit rien écrire, même partiellement');
});

// Trouvaille de revue adverse, reproduite par exploitation réelle : isBindable()
// ne vérifie que le type *bindable* par better-sqlite3 (string accepté),
// jamais le type *sémantique* de la colonne SQLite (REAL pour climbs.summit_ele_m
// /length_km/avg_gradient/max_gradient). Une chaîne HTML passait donc cette
// garde et ressortait non échappée dans les exports GPX/TCX/KML/roadbook et
// plusieurs sinks DOM frontend (cols.js, stage.js, compare.js) — CLAUDE.md
// règle 1 : le correctif valide maintenant le type déclaré de la colonne,
// pas seulement sa « bindabilité ».
test('POST /api/backup/import : chaîne HTML sur une colonne REAL (climbs.summit_ele_m) → 400, pas écrite', async () => {
  const editionId = await createEdition('Pour côte', 2018);
  const stageId = await createStage('Étape avec côte', editionId);
  const res = await importBackup({
    confirm: true,
    tables: {
      climbs: [{
        id: 1, stage_id: stageId, name: 'Col test', category: 'HC',
        summit_ele_m: '<script>alert(1)</script>',
      }],
    },
  });
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /colonne numérique/);
  const count = getDb().prepare('SELECT COUNT(*) n FROM climbs').get().n;
  assert.strictEqual(count, 0, 'rien ne doit être écrit, même partiellement');
});

test('POST /api/backup/import : nombre légitime sur une colonne REAL → accepté normalement', async () => {
  // L'import remplace TOUTES les tables de sauvegarde (pas seulement celles
  // listées dans le payload, voir le test round-trip ci-dessus) : stages et
  // editions doivent donc figurer dans ce payload pour que climbs.stage_id
  // référence une ligne qui existe encore après le DELETE global.
  const res = await importBackup({
    confirm: true,
    tables: {
      editions: [{ id: 1, year: 2017, name: 'Pour côte légitime', is_custom: 0, category: 'hommes', source: null, created_at: '2017-01-01 00:00:00' }],
      stages: [{ id: 1, edition_id: 1, stage_order: 1, name: 'Étape avec vraie côte', date: null, stage_type: null, status: null, official_distance_km: null, generated_distance_km: null, total_ascent_m: null, elapsed_time_s: null, city_hint: null, region_hint: null, country_hint: null, state: 'draft', progress: null, checks: null, source: null, error: null, is_transfer: 0, created_at: '2017-01-01 00:00:00', updated_at: '2017-01-01 00:00:00' }],
      climbs: [{ id: 1, stage_id: 1, name: 'Col légitime', category: 'HC', summit_ele_m: 2642.5 }],
    },
  });
  const json = await res.json();
  assert.strictEqual(res.status, 200, `réponse inattendue : ${res.status} ${JSON.stringify(json)}`);
  const row = getDb().prepare('SELECT summit_ele_m FROM climbs WHERE id = 1').get();
  assert.strictEqual(row.summit_ele_m, 2642.5);
});

test('POST /api/backup/import : lignes aux colonnes incohérentes entre elles dans une même table → 400', async () => {
  const res = await importBackup({
    confirm: true,
    tables: {
      editions: [
        { id: 1, year: 2020, name: 'A', is_custom: 0, source: null, created_at: 'x' },
        { id: 2, name: 'B' }, // colonnes manquantes par rapport à la 1re ligne
      ],
    },
  });
  assert.strictEqual(res.status, 400);
  assert.match((await res.json()).error, /colonnes incohérentes/);
});

test('round-trip : les récits de l’utilisateur (#682) survivent à une restauration JSON', async () => {
  const editionId = await createEdition('Édition des récits', 2021);
  const stageId = await createStage('Étape racontée', editionId);
  getDb().prepare("INSERT INTO user_stage_narratives (stage_id, facts_hash, text, model, cost_usd) VALUES (?, 'h', 'Un récit payé.', 'm', 0.02)").run(stageId);
  const dump = await exportBackup();
  assert.strictEqual(dump.tables.user_stage_narratives.length, 1);
  const res = await importBackup({ confirm: true, tables: dump.tables });
  assert.strictEqual(res.status, 200);
  const r = getDb().prepare('SELECT * FROM user_stage_narratives WHERE stage_id = ?').get(stageId);
  assert.ok(r, 'récit perdu à la restauration');
  assert.strictEqual(r.text, 'Un récit payé.');
});
