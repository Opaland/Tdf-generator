'use strict';
// Vue d'ensemble des tracés (story 55.1, issue #1169).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const T = require('../pipeline/traces');
const { haversine } = require('../pipeline/geo');
const V = require('../pipeline/vueEnsemble');
const E = require('../frontend/ensemble.js');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// Route coudée : 40 km, un coude à 20 km, des points tous les 200 m.
const ROUTE = [
  ...Array.from({ length: 100 }, (_, i) => ({ lat: 45 + i * 0.0018, lon: 2 })),
  ...Array.from({ length: 101 }, (_, i) => ({ lat: 45.18, lon: 2 + i * 0.0025 })),
];
const trace = { ligne: T.encoderLigne(ROUTE) };

test('construire : une étape sans tracé n’est pas dessinée, elle est dite manquante', () => {
  const v = V.construire({
    programme: { 1914: 2, 1915: 0, 1916: 3, 1917: 2 },
    transcrites: { 1916: ['1a', '1b', '2'] },
    traces: (y) => (y === 1916 ? { etapes: { '1a': trace, 2: trace } } : null),
    sansTour: [1915],
  });
  assert.deepStrictEqual(v.annees.map((a) => [a.annee, a.total, a.tracees]), [[1914, 2, 0], [1915, 0, 0], [1916, 3, 2], [1917, 2, 0]]);
  const a = v.annees[2];
  assert.deepStrictEqual(a.etapes.map((e) => e[0]), ['1a', '2']);
  assert.deepStrictEqual(a.manquantes, ['1b']);
  assert.strictEqual(v.annees[0].etapes.length, 0);
  assert.strictEqual(v.annees[1].sans_tour, true);
});

test('construire : ligne simplifiée, jamais à plus de la tolérance de la route', () => {
  const [, lat, lon] = V.construire({
    programme: { 1975: 1 }, transcrites: { 1975: ['1'] }, traces: () => ({ etapes: { 1: trace } }), sansTour: [],
  }).annees[0].etapes[0];
  const ligne = E.decoder(lat, lon).map(([y, x]) => ({ lat: y, lon: x }));
  assert.ok(ligne.length >= 3 && ligne.length < 10, `${ligne.length} points`);
  for (const p of ROUTE) {
    const d = Math.min(...ligne.slice(1).map((b, i) => T.distSegmentM(p, ligne[i], b)));
    assert.ok(d <= V.TOLERANCE_M + 80, `à ${Math.round(d)} m de la ligne`);
  }
  assert.ok(haversine(ligne[0], ROUTE[0]) < 80);
});

test('données du dépôt : tous les tracés à jour, et seulement eux, sous 400 Ko', () => {
  const v = V.vueEnsemble();
  assert.ok(Buffer.byteLength(JSON.stringify(v)) <= 400 * 1024, `${Buffer.byteLength(JSON.stringify(v))} octets`);
  assert.strictEqual(v.annees[0].annee, 1903);
  v.annees.forEach((a, i) => {
    assert.strictEqual(a.annee, 1903 + i);
    const t = T.tracesEdition(a.annee);
    assert.deepStrictEqual(a.etapes.map((e) => e[0]).sort(), Object.keys(t ? t.etapes : {}).sort(), `${a.annee}`);
    assert.ok(a.tracees <= a.total, `${a.annee} : ${a.tracees} tracées sur ${a.total}`);
  });
  assert.ok(v.annees.filter((a) => a.tracees).length >= 76);
  assert.strictEqual(v.annees.find((a) => a.annee === 1944).sans_tour, true);
});

const AN = [
  { annee: 1903, total: 6, tracees: 0, manquantes: [], etapes: [] },
  { annee: 1915, total: 0, tracees: 0, manquantes: [], etapes: [], sans_tour: true },
  { annee: 1975, total: 22, tracees: 19, manquantes: ['1b'], etapes: [] },
  { annee: 2003, total: 2, tracees: 2, manquantes: [], etapes: [] },
];

test('frise : la couverture de chaque année est écrite, pas seulement colorée', () => {
  const html = E.friseHtml(AN);
  assert.match(html, /1903 : sans tracé/);
  assert.match(html, /1915 : pas de Tour/);
  assert.match(html, /1975 : 19 étapes tracées sur 22/);
  assert.match(html, /2003 : 2 étapes tracées sur 2/);
  assert.match(html, /href="\/edition\.html\?annee=1975"/);
  assert.doesNotMatch(html, /annee=1903|annee=1915/);
  assert.strictEqual(E.resume(AN), '2 éditions sur 3 ont au moins une étape tracée ; 21 de leurs 24 étapes le sont. 1 édition est sans tracé.');
  assert.match(E.manquantesHtml(AN), /1975.*1b.*2 sans transcription/);
});

test('époques : chaque année depuis 1903 a la sienne', () => {
  for (let y = 1903; y <= 2030; y++) assert.ok(E.epoque(y), `${y}`);
  assert.notStrictEqual(E.epoque(1969).id, E.epoque(1970).id);
});

test('clic : les éditions sous le doigt, une fois chacune, et rien ailleurs', () => {
  const projeter = (lat, lon) => ({ x: lon * 100, y: lat * 100 });
  const trait = (annee, cle, pts) => E.trait(annee, cle, pts);
  const traits = [
    trait(1975, '2', [[1, 0], [1, 2]]),
    trait(1975, '3', [[1, 1], [2, 1]]),
    trait(1986, '4', [[1.05, 0], [1.05, 2]]),
    trait(2003, '1', [[5, 0], [5, 2]]),
  ];
  const sous = E.sous(traits, { x: 100, y: 102 }, 8, projeter, { lat: 1.02, lng: 1 });
  assert.deepStrictEqual(sous.map((s) => [s.annee, s.cle]), [[1986, '4'], [1975, '3']]);
  assert.deepStrictEqual(E.sous(traits, { x: 100, y: 300 }, 8, projeter, { lat: 3, lng: 1 }), []);
});

test('page : branchée sur le site public et le serveur local', () => {
  const EF = require('../frontend/common.js');
  assert.strictEqual(EF.navActive('ensemble', true), 'explorer');
  assert.match(lire('frontend/common.js'), /'api\/vue-ensemble'\) file = 'data\/vue-ensemble\.json'/);
  assert.match(lire('backend/routes/itineraries.js'), /app\.get\('\/api\/vue-ensemble'/);
  assert.match(lire('frontend/explorer.html'), /href="\/ensemble\.html"/);
  assert.match(lire('scripts/build-site.js'), /'data\/vue-ensemble\.json'/);
});

test('intro : les éditions sans profil et les tronçons non distingués sont dits', () => {
  const EF = require('../frontend/common.js');
  const intro = lire('frontend/ensemble.html').match(/<p class="meta-line">([\s\S]*?)<\/p>/)[1].replace(/\s+/g, ' ');
  for (const y of EF.ANNEES_ITINERAIRE) assert.match(intro, new RegExp(`${y} : .*itinéraire publié par un site tiers`));
  assert.match(intro, /douteux ou routés en voiture ne sont pas distingués sur cette carte/);
});

test('étapes non transcrites : nommées, demi-étapes comprises', () => {
  const v = V.construire({
    programme: { 1970: 8 },
    numeros: { 1970: [0, 1, 1, 2, 3, 3, 4, 5] },
    transcrites: { 1970: ['1a', '2'] },
    traces: () => ({ etapes: { '1a': trace } }),
    sansTour: [],
  });
  assert.deepStrictEqual(v.annees[0].non_transcrites, ['prologue', '1 (une de ses 2 parties)', '3 (ses 2 parties)', '4', '5']);
  const html = E.manquantesHtml(v.annees);
  assert.match(html, /non transcrites : prologue, 1 \(une de ses 2 parties\), 3 \(ses 2 parties\), 4, 5/);
  assert.doesNotMatch(html, /sans transcription/);
});

test('données du dépôt : chaque étape absente d’une édition tracée est nommée', () => {
  const parties = (l) => Number((/\(ses (\d+) parties/.exec(l) || /\((\d+) de ses/.exec(l) || [])[1] || 1);
  for (const a of V.vueEnsemble().annees.filter((x) => x.tracees)) {
    const nommees = (a.non_transcrites || []).reduce((n, l) => n + parties(l), 0);
    assert.strictEqual(a.tracees + a.manquantes.length + nommees, a.total, `${a.annee}`);
  }
});
