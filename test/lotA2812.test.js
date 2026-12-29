'use strict';
// Lot A du 28/12 : retours des relectures (#1067, #1070, #1018).

const test = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = Object.assign(Object.create(EF), { qs: () => null });
const EFTrace = require('../frontend/trace.js');
const EFCarnet = require('../frontend/carnet.js');

test('A1 : etapes.csv nomme les villes en français, comme villes-etapes.csv', () => {
  const { etapes } = require('../pipeline/donneesOuvertes');
  const p = (label) => ({ label, lat: 1, lon: 2, confidence: 'sur' });
  const t = etapes({ editions: { 2015: { category: 'hommes', stages: [{ number: 1, start: p('Geneva'), finish: p('Ghent, France'), winner: null }] } } });
  const ligne = t.lignes[0];
  assert.deepStrictEqual([ligne[t.colonnes.indexOf('depart')], ligne[t.colonnes.indexOf('arrivee')]], ['Genève', 'Gand']);
});

const points = [
  { label: 'A', kind: 'ville' }, { label: 'B', kind: 'ville' },
  { label: 'Col Haut', kind: 'col', altitude_m: 2000 }, { label: 'C', kind: 'ville' },
];
const serie = [100, 200, 300, 400, 500, 400, 300].map((alt, km) => ({ km, alt }));

test('A3 : un sommet non atteint n\'est pas une montée du tracé, son altitude est dite imprimée', () => {
  const trace = { lieux: [0, 1, 2, 3], lieux_km: [0, 2, 4, 6], rangs: [0, 1, 2, 3], etats: '000', km: 6 };
  const t = EFCarnet.tronconsTrace(trace, serie, points, EFTrace);
  assert.strictEqual(t[0].cote, null);
  assert.deepStrictEqual(t[0].mentions, ['sommet imprimé à 2000 m, non atteint : le tracé, lui, y monte à 500 m']);
});

test('A4 : « tracé incertain » dit sur combien de km quand ce n\'est pas tout le tronçon', () => {
  const pts = points.map((p) => ({ ...p, altitude_m: undefined }));
  const t = (etats) => EFCarnet.tronconsTrace({ lieux: [0, 1, 2, 3], lieux_km: [0, 2.5, 4, 6], rangs: [0, 1, 2, 3], etats, km: 6 }, serie, pts, EFTrace);
  assert.deepStrictEqual(t('400')[0].mentions, ['tracé incertain sur 2,5 km']);
  assert.deepStrictEqual(t('440')[0].mentions, ['tracé incertain']);
});

test('A6 : le journal de curation d\'une réserve est replié et nommé', () => {
  const { confianceHtml } = require('../frontend/stage.js');
  const h = confianceHtml({ claim: 'distance <x>', level: 'moyenne', detail: 'vérifié avec le profil BRouter' });
  assert.match(h, /^<div><b>distance &lt;x&gt;<\/b> — confiance moyenne<details><summary>Notes de vérification \(journal de travail\)<\/summary><p>vérifié/);
  assert.doesNotMatch(confianceHtml({ claim: 'c', level: 'haute' }), /details/);
});

test('A7 : aucun contrôle ne renvoie à une note de curation, même stocké', () => {
  const { assainirChecks } = require('../pipeline/checks');
  const r = assainirChecks({ items: [{ detail: 'profil BRouter « trekking », appliqué à 2 leg(s) sur 2 — voir la note de curation pour la raison mesurée' }] });
  assert.strictEqual(r.items[0].detail, 'profil BRouter « trekking », appliqué à 2 leg(s) sur 2');
  assert.doesNotMatch(require('fs').readFileSync(require.resolve('../pipeline/checks'), 'utf8'), /mesurée`/);
});

test('A8 : les pages partage disent la version et ses 3 points, sans script', () => {
  const { pageIndex, versionHtml } = require('../pipeline/pagesLisibles');
  const { version } = require('../package.json');
  const { html: page } = pageIndex({ editions: [], cols: [], site: 'https://exemple.test/' });
  const pied = page.slice(page.indexOf('<footer'));
  assert.match(pied, new RegExp(`<details class="version-notes"><summary>version ${version.replace(/\./g, '\\.')}</summary>`));
  assert.strictEqual((pied.match(/<li>/g) || []).length, 3);
  assert.doesNotMatch(pied, /<script/);
  assert.strictEqual(versionHtml([], '9.9.9'), 'version 9.9.9');
});

test('A9 : un prologue ne devient jamais une « étape 0 »', () => {
  const t = (d) => [String(d[0]), { d_plus: d[1], alt_trous: [] }, {}];
  const texte = EFTrace.dPlusEdition([t([0, 900]), t([1, 100])], 2);
  assert.match(texte, /la plus montagneuse est le prologue \(/);
  assert.strictEqual(EFTrace.nomFichier(1975, '0'), 'tour-de-france-1975-prologue.gpx');
});

test('A10 : un tracé transcrit très écarté du profil imprimé est dit peu fiable', () => {
  const { noteTraceHtml } = require('../frontend/stage.js');
  assert.match(noteTraceHtml(100, 160, { delta_pct: -37.5 }), /Tracé peu fiable<\/b> : il s'écarte de −37,5 %/);
  assert.doesNotMatch(noteTraceHtml(164.2, 165, { delta_pct: -0.5 }), /peu fiable/);
  // 1996/1 : 118,5 km tracés sur 209 officiels, le circuit final manque ; sur
  // la partie tracée, -17,1 % : pas de verdict. Couverture trop faible : non plus.
  assert.doesNotMatch(noteTraceHtml(118.5, 209, { delta_pct: -17.1 }), /peu fiable/);
  assert.doesNotMatch(noteTraceHtml(50, 209, null), /peu fiable/);
});

test('A11 : le bouton de version désigne le bloc qu\'il ouvre', async () => {
  const attrs = {};
  let clic;
  const bouton = { setAttribute: (k, v) => { attrs[k] = v; }, addEventListener: (e, f) => { clic = f; }, focus() {} };
  let box;
  const avant = { document: global.document, fetch: global.fetch };
  global.document = { addEventListener() {}, createElement: () => (box = { setAttribute() {}, remove() {} }) };
  global.fetch = async () => ({ json: async () => [] });
  try {
    EF.brancherVersion({ querySelector: () => bouton, appendChild() {} }, '1.0.0');
    await clic();
    assert.strictEqual(box.id, 'version-notes');
    assert.strictEqual(attrs['aria-controls'], 'version-notes');
  } finally {
    Object.assign(global, avant);
  }
});
