'use strict';
// Notes de vérification de la fiche d'étape : mêmes renvois internes retirés
// de l'affichage que sur les pages d'édition (#1116).
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-notes-verif-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, after } = require('node:test');
const assert = require('node:assert');
const { noteVerificationPublique: N } = require('../pipeline/notesPubliques');

after(() => {
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const RENVOI = /CLAUDE|#\d|\bPR\b|\bissues? (?:#|\/)|\bEpic \d|\bstory \d|SPRINT-STATUS|\bbacklog\b|\btask\b|historique de session/;

const notes = [];
(function visiter(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o.confidence)) for (const c of o.confidence) notes.push(...[c.claim, c.detail].filter(Boolean));
  for (const k of Object.keys(o)) visiter(o[k]);
})(require('../pipeline/data/historic_routes.json'));

test('renvois retirés, phrases gardées', () => {
  for (const [avant, apres] of [
    ['Paraîtrait plus précise (CLAUDE.md règle 12). Profil conservé.', 'Paraîtrait plus précise. Profil conservé.'],
    ['Étape (CLAUDE.md, règle 1). Puis', 'Étape. Puis'],
    ['Issue #188 et après.', 'Et après.'],
    ['issue #188 : le géocodage retombait ailleurs.', 'Le géocodage retombait ailleurs.'],
    ['Même classe de risque qu\'issue #248 (Lautaret).', 'Même classe de risque que Lautaret.'],
    ['Mesuré (régénération réelle, Epic 9) : 417,7 km.', 'Mesuré (régénération réelle) : 417,7 km.'],
    ['Sur cette branche, qui dépend de PR #305 (non mergée).', 'Sur cette branche.'],
  ]) assert.strictEqual(N(avant), apres);
  assert.strictEqual(N('Vu (pickFeature(), issue #280).'), 'Vu (pickFeature()).');
  assert.strictEqual(N(null), null);
});

test('données réelles : aucun renvoi interne, aucune mesure perdue, parenthèses équilibrées', () => {
  assert.ok(notes.length > 300);
  // « PR #340 » porte un numéro, pas une mesure.
  const mesures = (t) => [...t.matchAll(/[−+-]?\d+(?:,\d+)? ?(?:km|%|m\b)/g)].map((m) => m[0]);
  const solde = (t) => t.split('(').length - t.split(')').length;
  for (const n of notes) {
    const o = N(n);
    assert.doesNotMatch(o, RENVOI, o);
    assert.doesNotMatch(o, /(?<!\w)\(\s*\)|\(\s*[,;:]|\bvoir\s*[).,;]|\bqu'\s|\bl'\s|(?<![.\w])de\s*[).]|,\s*[).]/i, o);
    assert.deepStrictEqual(mesures(o), mesures(n), n);
    assert.strictEqual(solde(o), solde(n), n);
    assert.strictEqual((o.match(/\w\(\)/g) || []).length, (n.replace(/`[^`]*`/g, '').match(/\w\(\)/g) || []).length, o);
    assert.doesNotMatch(o, /—\s*\)|dépend de \(/, o);
  }
});

test('fiche d\'étape : les notes de vérification arrivent sans renvoi interne', async () => {
  const { importEdition } = require('../pipeline/importer');
  const { loadStageFull } = require('../pipeline/generate');
  const { getDb } = require('../backend/db');
  await importEdition(1903);
  const details = [];
  for (const { id } of getDb().prepare('SELECT id FROM stages').all()) {
    for (const c of loadStageFull(id).confidence) details.push(c.claim, c.detail || '');
  }
  assert.ok(details.length, 'aucune note : le test ne vérifie rien');
  for (const d of details) assert.doesNotMatch(d, RENVOI, d);
});

test('notes affichées : aucun identifiant entre accents graves (#1149)', () => {
  const { noteVerificationPublique } = require('../pipeline/notesPubliques');
  assert.strictEqual(noteVerificationPublique('Aucun `approximated`, biais `near` chaîné, 10 tours développés par `laps`.'),
    'Aucun point placé par approximation, biais de proximité chaîné, 10 tours développés en tours répétés.');
  const historique = require('../pipeline/data/historic_routes.json');
  const restes = [];
  (function parcourir(o) {
    if (typeof o === 'string') {
      const p = noteVerificationPublique(o);
      // Et aucun accord cassé par un remplacement.
      const m = p.match(/.{0,40}(`|(?<!\p{L})de le (choix|calibrage|résultat)| (le|un) arrivée ).{0,40}/u);
      if (m) restes.push(m[0]);
    } else if (o && typeof o === 'object') Object.values(o).forEach(parcourir);
  })(historique);
  assert.deepStrictEqual(restes, []);
});

test('notes affichées : les remplacements s\'accordent avec ce qui les précède', () => {
  const { noteVerificationPublique } = require('../pipeline/notesPubliques');
  assert.strictEqual(noteVerificationPublique('Le chaînage de `generate.js`, à `checks.js` près.'),
    'Le chaînage du code, au contrôle de qualité près.');
  assert.strictEqual(noteVerificationPublique('Faisait basculer son `kind` en col.'), 'Faisait basculer son type de point en col.');
  assert.strictEqual(noteVerificationPublique('Avant de le vérifier.'), 'Avant de le vérifier.');
  const restes = [];
  (function parcourir(o) {
    if (typeof o === 'string') {
      const m = noteVerificationPublique(o).match(/.{0,40}(?<!\p{L})(de le (code|choix|calibrage|contrôle|résultat)|son le)(?!\p{L}).{0,40}/u);
      if (m) restes.push(m[0]);
    } else if (o && typeof o === 'object') Object.values(o).forEach(parcourir);
  })(require('../pipeline/data/historic_routes.json'));
  assert.deepStrictEqual(restes, []);
});

test('notes affichées : ni « cette session », ni « cette branche », ni fichier entre accents graves (#1160)', () => {
  const { noteVerificationPublique } = require('../pipeline/notesPubliques');
  assert.strictEqual(noteVerificationPublique('Balayage de tout `historic_routes.json` (tous les lieux).'),
    'Balayage de tous les parcours reconstitués (tous les lieux).');
  const historique = require('../pipeline/data/historic_routes.json');
  const restes = [];
  (function parcourir(o) {
    if (typeof o === 'string') {
      const p = noteVerificationPublique(o);
      if (/\b(session|branche)\b|`le parcours reconstitué`/.test(p)) restes.push(p.slice(0, 120));
    } else if (o && typeof o === 'object') Object.values(o).forEach(parcourir);
  })(historique);
  assert.deepStrictEqual(restes, []);
});
