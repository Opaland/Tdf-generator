'use strict';
// Story 44.11 (issue #775) : données ouvertes CSV et GeoJSON, générées depuis
// les mêmes index que le site, avec licence, source et date par fichier.
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');
const { cellule, ligneCsv, lireCsv, donneesOuvertes } = require('../pipeline/donneesOuvertes');

const LE = '2026-12-21';

test('cellule CSV : guillemets doublés, séparateurs et retours protégés', () => {
  assert.strictEqual(cellule('Col de l\'Izoard'), 'Col de l\'Izoard');
  assert.strictEqual(cellule('Saint-Étienne, Loire'), '"Saint-Étienne, Loire"');
  assert.strictEqual(cellule('Le "Ventoux"'), '"Le ""Ventoux"""');
  assert.strictEqual(cellule('a\nb'), '"a\nb"');
  assert.strictEqual(cellule(null), '');
  assert.strictEqual(cellule(undefined), '');
  assert.strictEqual(cellule(true), 'true');
  assert.strictEqual(cellule(-1.5), '-1.5');
});

test('cellule CSV : une formule de tableur est neutralisée, pas un nombre négatif', () => {
  for (const f of ['=HYPERLINK("http://x")', '+1', '-2+3', '@SUM(A1)', '\tx', '\rx']) {
    const c = cellule(f);
    assert.ok(/^"?'/.test(c), `${JSON.stringify(f)} non neutralisée : ${c}`);
  }
  assert.strictEqual(cellule(-0.21416), '-0.21416');
  assert.strictEqual(ligneCsv(['a', 1, null]), 'a,1,');
});

test('lireCsv relit ce que ligneCsv écrit (aller-retour)', () => {
  const lignes = [['a,b', 'c"d', 'e\r\nf'], ['', 'x', 'y']];
  const csv = lignes.map(ligneCsv).join('\r\n') + '\r\n';
  assert.deepStrictEqual(lireCsv(csv), lignes);
});

const sortie = donneesOuvertes({ genereLe: LE });
const fichier = (nom) => sortie.fichiers.find((f) => f.nom === nom);

test('comptes : une ligne par étape, par point, par col — les mêmes index que le site', () => {
  const idx = ep.editionIndex();
  const etapes = lireCsv(fichier('etapes.csv').contenu);
  const passages = lireCsv(fichier('passages.csv').contenu);
  const cols = lireCsv(fichier('cols.csv').contenu);
  assert.strictEqual(etapes.length - 1, idx.reduce((n, e) => n + e.stages, 0));
  assert.strictEqual(passages.length - 1, idx.reduce((n, e) => n + e.points, 0));
  assert.strictEqual(cols.length - 1, ep.colsIndex().cols.length);
  // Chaque ligne a autant de cellules que l'en-tête.
  for (const t of [etapes, passages, cols]) for (const l of t) assert.strictEqual(l.length, t[0].length);
  // Le manifeste annonce les mêmes comptes.
  for (const f of sortie.manifeste.fichiers.filter((x) => x.nom.endsWith('.csv'))) {
    assert.strictEqual(f.lignes, lireCsv(fichier(f.nom).contenu).length - 1, f.nom);
  }
});

test('passages.csv : valeurs d’un point connu identiques à editionPage', () => {
  const page = ep.editionPage(1965);
  const passages = lireCsv(fichier('passages.csv').contenu);
  const tete = passages[0];
  const col = (n) => tete.indexOf(n);
  const s = page.stages[0];
  const i = s.points.findIndex((p) => p.placed);
  const p = s.points[i];
  const l = passages.find((r) => r[col('annee')] === '1965' && r[col('etape')] === s.key && r[col('rang')] === String(i + 1));
  assert.ok(l, 'ligne 1965 attendue');
  assert.strictEqual(l[col('lieu')].replace(/^'/, ''), p.label);
  assert.strictEqual(Number(l[col('lat')]), p.lat);
  assert.strictEqual(Number(l[col('lon')]), p.lon);
  assert.strictEqual(l[col('km_imprime')], String(p.km_printed));
});

test('GeoJSON : un point par point placé, licence, source et date dans le fichier', () => {
  for (const e of ep.editionIndex()) {
    const g = JSON.parse(fichier(`edition-${e.year}.geojson`).contenu);
    assert.strictEqual(g.type, 'FeatureCollection');
    assert.strictEqual(g.features.length, e.placed, `${e.year}`);
    assert.ok(g.features.every((f) => f.geometry.type === 'Point'), 'aucune ligne tracée entre les points');
    assert.match(g.licence, /ODbL/);
    assert.match(g.licence, /Dico du Tour/);
    assert.strictEqual(g.genere_le, LE);
    assert.ok(Array.isArray(g.sources) && g.sources.length);
    const f = g.features[0];
    // GeoJSON : [longitude, latitude].
    assert.ok(Math.abs(f.geometry.coordinates[1]) <= 90 && f.geometry.coordinates[1] > 30, 'latitude en second');
  }
});

test('manifeste : chaque fichier publié a licence, sources, date, et aucun ne vient de stage_towns', () => {
  const noms = sortie.fichiers.map((f) => f.nom).sort();
  assert.deepStrictEqual(sortie.manifeste.fichiers.map((f) => f.nom).sort(), noms);
  for (const f of sortie.manifeste.fichiers) {
    assert.ok(f.licence && f.risques && f.sources.length, f.nom);
    assert.strictEqual(f.genere_le, LE);
    assert.ok(!/stage_towns/.test(JSON.stringify(f.sources)), `${f.nom} : stage_towns n'est pas repris`);
  }
});

test('date de génération invalide refusée', () => {
  assert.throws(() => donneesOuvertes({ genereLe: '21/12/2026' }), /date/);
});

test('méthode : section « Télécharger » échappée, un lien par fichier', () => {
  global.EF = { esc: (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) };
  try {
    const EFMethode = require('../frontend/methode.js');
    const man = sortie.manifeste;
    const h = EFMethode.telechargerHtml(man);
    for (const f of man.fichiers) assert.ok(h.includes(`href="data/${f.nom}"`), f.nom);
    const hostile = EFMethode.telechargerHtml({ genere_le: '<b>', notice: 'javascript:x"', fichiers: [{ nom: 'a<b>.csv', format: '<i>', lignes: 1, licence: '<script>', risques: '<img>' }] });
    assert.ok(!/<(b|i|script|img)>/.test(hostile), hostile);
    assert.ok(!hostile.includes('a<b>'));
    assert.ok(!/href="javascript/i.test(hostile), 'lien NOTICE non https rendu');
    assert.ok(h.includes('href="https://github.com/Opaland/Tdf-generator/blob/main/NOTICE.md"'));
    assert.match(EFMethode.telechargerHtml(null), /Aucun fichier/);
  } finally { delete global.EF; }
});
