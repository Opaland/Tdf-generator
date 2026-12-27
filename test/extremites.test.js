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
// Points au nom des deux villes, sauf mention contraire.
const e = (annee, date, nom, categorie) => {
  const [depart, arrivee] = nom.replace(/^.* : /, '').split(' → ');
  return { annee, date, nom, categorie, depart, arrivee };
};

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
    db.prepare("INSERT INTO waypoints (stage_id, idx, label, kind) VALUES (?, 0, 'Cahors', 'start'), (?, 1, 'Hautacam', 'finish')").run(id, id);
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

test('un point qui ne porte pas le nom de la ville n’est ni déplacé ni signalé', async () => {
  // Curation : départ réel ailleurs (Montgeron, 1903) ; éditeur : point changé.
  const q = { ...e(1994, '1994-07-13', 'Étape 11 : Cahors → Hautacam'), depart: 'Toulouse' };
  assert.deepStrictEqual(X.extremitesMalPlacees(q, { lat: 43.6, lon: 1.44 }, VRAI.arrivee), []);
  const id = etapeEnBase(0, [{ label: 'Toulouse', kind: 'start' }, { label: 'Hautacam', kind: 'finish' }]);
  await generateStage(id);
  assert.notStrictEqual(JSON.parse(pointsDe(id)[0].geocode).source, X.SOURCE);
  assert.strictEqual(JSON.parse(pointsDe(id)[1].geocode).source, X.SOURCE);
  assert.ok(X.memeLieu('Nancy, France', 'Nancy') && X.memeLieu('Paris: Eiffel Tower', 'Paris') && !X.memeLieu('Paris', 'Montgeron') && !X.memeLieu('', ''));
});

test('arrivée au col : position vérifiée, altitude gardée', async () => {
  const id = etapeEnBase(0, [{ label: 'Cahors', kind: 'start' }, { label: 'Hautacam', kind: 'col' }]);
  await generateStage(id);
  const w = pointsDe(id)[1];
  assert.strictEqual(JSON.parse(w.geocode).source, X.SOURCE);
  assert.deepStrictEqual(loadStageFull(id).extremites, []);
});

const faite = (points, fin, custom = 0) => {
  const db = getDb();
  const id = etapeEnBase(custom, points);
  const ins = db.prepare('INSERT INTO elevation_samples (stage_id, idx, dist_m, lat, lon, ele_raw_m, ele_smooth_m) VALUES (?, ?, ?, ?, ?, 1, 1)');
  ins.run(id, 0, 0, VRAI.depart.lat, VRAI.depart.lon);
  ins.run(id, 1, 9, fin.lat, fin.lon);
  db.prepare("UPDATE stages SET state = 'done' WHERE id = ?").run(id);
  return id;
};
const TARBES = { lat: 43.256, lon: 0.0987 };
const g = (source, ele) => ({ lat: 1, lon: 1, source, ele });
const DEPART = { label: 'Cahors', lat: 44.45, lon: 1.44, geocode: g('geopf') };

test('à reprendre : les seules étapes mal placées par le géocodeur', () => {
  const mal = faite([DEPART, { label: 'Hautacam', ...TARBES, geocode: g('geopf') }], TARBES);
  const non = {
    bonne: faite([DEPART, { label: 'Hautacam', lat: 43, lon: 0, geocode: g('geopf') }], VRAI.arrivee),
    'à 3 km': faite([DEPART, { label: 'Hautacam', lat: 43, lon: 0, geocode: g('geopf') }], { lat: VRAI.arrivee.lat + 0.03, lon: VRAI.arrivee.lon }),
    curee: faite([DEPART, { label: 'Hautacam', ...TARBES }], TARBES),
    'déjà reprise': faite([DEPART, { label: 'Hautacam', ...TARBES, geocode: g(X.SOURCE) }], TARBES),
    'édition à la main': faite([DEPART, { label: 'Hautacam', ...TARBES, geocode: g('geopf') }], TARBES, 1),
  };
  const presque = faite([DEPART, { label: 'Hautacam', lat: 43, lon: 0, geocode: g('geopf') }], { lat: VRAI.arrivee.lat + 0.05, lon: VRAI.arrivee.lon });
  assert.deepStrictEqual(loadStageFull(presque).extremites, [], 'à 5,5 km : reprise, mais pas d’avis');
  const ids = X.etapesAReprendre(getDb()).map((s) => s.id);
  assert.ok(ids.includes(mal) && ids.includes(presque), 'à 33 km et à 5,5 km');
  for (const [nom, id] of Object.entries(non)) assert.ok(!ids.includes(id), nom);
  getDb().prepare("UPDATE stages SET state = 'draft'").run();
});

test('script de reprise : regénérée au bon endroit, points curés gardés ; un échec rend l’ancien tracé', async () => {
  const { reprendreTout } = require('../scripts/reprendre-mal-placees');
  const db = getDb();
  const points = [DEPART, { label: 'Curé', lat: 43.5, lon: 0.5 }, { label: 'Lourdes', lat: 43.4, lon: 0.4, geocode: g('nominatim', 900), alt: 900 }, { label: 'Hautacam', ...TARBES, geocode: g('geopf'), alt: 1520 }];
  const id = faite(points, TARBES);
  const avant = pointsDe(id);
  let vus = null;
  const echec = await reprendreTout(db, { log: () => {}, generer: async (n) => { vus = pointsDe(n); db.prepare("UPDATE stages SET state = 'error', error = 'x' WHERE id = ?").run(n); throw new Error('panne'); } });
  assert.deepStrictEqual([echec.reprises, echec.echecs, echec.restent], [0, [id], 1]);
  assert.deepStrictEqual(vus.map((w) => [w.lat, w.altitude_hint_m]), [[null, null], [43.5, null], [null, null], [null, 1520]], 'altitude du mauvais géocodage oubliée, celle de l’import gardée');
  assert.deepStrictEqual(pointsDe(id), avant);
  assert.deepStrictEqual(db.prepare('SELECT state, error FROM stages WHERE id = ?').get(id), { state: 'done', error: null });
  const ok = await reprendreTout(db, { log: () => {} });
  assert.deepStrictEqual(ok, { reprises: 1, restent: 0, echecs: [] });
  assert.strictEqual(pointsDe(id)[3].lat, VRAI.arrivee.lat);
  assert.strictEqual(pointsDe(id)[1].lat, 43.5);
  assert.deepStrictEqual(loadStageFull(id).extremites, []);
});

test('workflow : reprise manuelle, refusée sans catalogue complet, cache sauvé seulement en cas de succès', () => {
  const y = require('fs').readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(y, /if \[ "\$COMPLET" != "true" \]; then[\s\S]*?exit 1[\s\S]*?node scripts\/reprendre-mal-placees\.js/);
  assert.match(y, /steps\.reprise\.outcome == 'success' \|\| !inputs\.reprise && !\(/);
  assert.strictEqual(y.split("(inputs.full || inputs.reprise) && 'full-v6'").length - 1, 4, 'groupe et clés de cache');
});
