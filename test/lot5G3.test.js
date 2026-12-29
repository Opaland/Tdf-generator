'use strict';
// Fiche d'étape : tracé transcrit montré (#1042), un seul écart à la
// française (#1051), récit demandé seulement s'il existe (#1052).

const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { test, after } = require('node:test');
const assert = require('node:assert');

const ROOT = path.join(__dirname, '..');
const EF = require('../frontend/common.js');
global.EF = Object.assign(Object.create(EF), { qs: () => null });
global.EFTrace = require('../frontend/trace.js');
const { traceDeFiche, noteTraceHtml, detailControle, recitADemander } = require('../frontend/stage.js');
const { tracesEdition } = require('../pipeline/traces');
const { editionPage } = require('../pipeline/editionPages');
const { runChecks } = require('../pipeline/checks');

test('#1042 : 2026, étape 14 — le tracé transcrit est retrouvé pour la fiche', () => {
  const r = traceDeFiche({ year: 2026, key: '14' }, editionPage(2026), tracesEdition(2026));
  assert.ok(r, 'tracé retrouvé');
  assert.strictEqual(r.s.key, '14');
  assert.ok(r.t.km > 100);
});

test('#1042 : rien sans tracé, étape inconnue, tracé invalide ou lieu manquant', () => {
  const page = editionPage(2026);
  const traces = tracesEdition(2026);
  assert.strictEqual(traceDeFiche(null, page, traces), null);
  assert.strictEqual(traceDeFiche({ year: 2026, key: '99' }, page, traces), null);
  assert.strictEqual(traceDeFiche({ year: 2026, key: '14' }, page, null), null);
  assert.strictEqual(traceDeFiche({ year: 2026, key: '14' }, page, { ...traces, pas_alt_m: 0 }), null);
  assert.strictEqual(traceDeFiche({ year: 2026, key: '14' }, page, { ...traces, etapes: { 14: {} } }), null);
  const sansPoints = { stages: page.stages.map((s) => ({ ...s, points: [] })) };
  assert.strictEqual(traceDeFiche({ year: 2026, key: '14' }, sansPoints, traces), null);
});

test('#1042 : la note dit ce qu\'est le tracé, sans « non reconstitué »', () => {
  const html = noteTraceHtml(164.2, 165);
  assert.doesNotMatch(html, /non reconstitué/i);
  assert.match(html, /tracé routé/i);
  assert.match(html, /164,2 km/);
  assert.match(html, /165 km/);
  assert.match(html, /pas le tracé officiel/i);
  const page = fs.readFileSync(path.join(ROOT, 'frontend/stage.html'), 'utf8');
  assert.match(page, /<script src="\/trace\.js"><\/script>[\s\S]*<script src="\/stage\.js">/);
  assert.match(page, /id="trace-section" hidden/);
});

test('#1051 : le contrôle affiché donne le même écart que le bandeau, à la virgule', () => {
  const st = { official_distance_km: 221.5, generated_distance_km: 224.5 };
  const item = { id: 'distance', detail: 'officielle 221.5 km / reconstitution 224.5 km (écart +1.3 %, tolérance ±5 %)' };
  assert.strictEqual(detailControle(item, st),
    `officielle 221,5 km / reconstitution 224,5 km (écart ${EF.formatDelta(EF.distanceDelta(221.5, 224.5))}, tolérance ±5 %)`);
  // Les autres contrôles ne sont pas réécrits.
  assert.strictEqual(detailControle({ id: 'autre', detail: 'v1.5' }, st), 'v1.5');
});

test('#1051 : un nouveau contrôle calcule l\'écart sur la distance enregistrée (au dixième)', () => {
  // 202,749 km, enregistré 202,7 : le bandeau dit +1,3 %, le calcul avant arrondi disait +1,4 %.
  const d = runChecks({ waypointsOnTrack: [], climbs: [], samples: [], stage: { official_distance_km: 200 }, distanceM: 202749 })
    .items.find((i) => i.id === 'distance').detail;
  assert.ok(d.includes(`reconstitution 202,7 km (écart ${EF.formatDelta(EF.distanceDelta(200, 202.7))}`), d);
});

test('#1052 : sur le site publié, le récit n\'est demandé que si la fiche l\'annonce', () => {
  assert.strictEqual(recitADemander({}, true), false);
  assert.strictEqual(recitADemander({ recit: true }, true), true);
  assert.strictEqual(recitADemander({}, false), true); // serveur local : la route répond toujours
});

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-lot5g3-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('#1052 : build-site marque les fiches qui ont un data/recit-<id>.json, et elles seules', () => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: path.join(dir, 'dist') };
  // Récit « à jour » simulé pour la première étape seulement (processus à part).
  const script = `
    const recits = require(${JSON.stringify(path.join(ROOT, 'pipeline/recits'))});
    const routes = require(${JSON.stringify(path.join(ROOT, 'backend/routes/recits'))});
    routes.itineraireDe = (db, id) => (id === 1 ? { year: 1978, key: '1' } : null);
    recits.currentNarrative = () => ({ text: 'Récit.', model: 'faux' });
    const { getDb } = require(${JSON.stringify(path.join(ROOT, 'backend/db'))});
    const db = getDb();
    for (const n of ['A', 'B']) db.prepare("INSERT INTO stages (name, state) VALUES (?, 'done')").run(n);
    process.argv[1] = ${JSON.stringify(path.join(ROOT, 'scripts/build-site.js'))};
    require('module').runMain();`;
  execFileSync(process.execPath, ['-e', script], { env, stdio: 'pipe', timeout: 120000 });
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(dir, 'dist', 'data', f), 'utf8'));
  assert.strictEqual(lire('stage-1.json').recit, true);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'data', 'recit-1.json')));
  assert.strictEqual(lire('stage-2.json').recit, undefined);
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'data', 'recit-2.json')));
});

test('écarts affichés : signe toujours écrit, avec le vrai signe moins (#1096)', () => {
  assert.deepStrictEqual([EF.signe(4.2), EF.signe(-6.5), EF.signe(0), EF.signe('-2.0')], ['+4,2', '−6,5', '0', '−2,0']);
  assert.deepStrictEqual([1.26, -6.84, 0, -0.04, 0.04].map((v) => EF.formatDelta(v)), ['+1,3 %', '−6,8 %', '+0,0 %', '+0,0 %', '+0,0 %']);
  const C = require('../frontend/chiffres.js');
  const serie = C.SERIES.find((s) => s.id === 'distance');
  const annees = [{ annee: 1954, tour: true, distance_etapes: 4865, distance_wikidata: 4669, ecart_pct: 4.2 },
    { annee: 1920, tour: true, distance_etapes: 5400, distance_wikidata: 5503, ecart_pct: -1.9 }];
  assert.match(serie.note({ seuil_ecart_pct: 1, annees }), /1954 \(\+4,2 %\), 1920 \(−1,9 %\)/);
  assert.match(C.tableHtml(annees, serie), /<td class="num">\+4,2<\/td>[\s\S]*<td class="num">−1,9<\/td>/);
});
