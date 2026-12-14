'use strict';
// Story 44.5 (issue #771) : toit du Tour par édition, recoupé avec la liste
// de la Wikipédia anglaise.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { toit, memeCol, toitsCures, ECART_M } = require('../pipeline/toitDuTour');
const { lireTable } = require('../scripts/wikipedia-toit');

const col = (id, name, passages) => ({ id, name, kind: 'col', passages });
const pas = (year, stage, altitude_m = null) => ({ year, stage, altitude_m });
const WIKI = {
  source: { url: 'https://en.wikipedia.org/wiki/X', revision: 1, licence: 'CC BY-SA 4.0', lu: '2026-12-14' },
  toits: [
    { year: 1903, stage: '2', col: 'Col de la République', altitude_m: 1161 },
    { year: 1911, stage: '5', col: 'Col du Galibier', altitude_m: 2556 },
    { year: 1960, stage: '16', col: "Col de l'Izoard", altitude_m: 2360 },
    { year: 1961, stage: '17', col: "Col de l'Izoard", altitude_m: 2360 },
    { year: 1962, stage: '18', col: 'Cime de la Bonette', altitude_m: 2802 },
    { year: 2013, stage: '8', col: 'Port de Pailhères', altitude_m: 2001 },
  ],
};
const IDX = {
  years: [1960, 1961, 1962, 1963, 2013],
  cols: [
    col('col-izoard', "Col de l'Izoard", [pas(1960, '16', 2360), pas(1961, '17', 2380)]),
    col('col-restefond', 'Col de Restefond', [pas(1962, '18', 2802)]),
    col('col-vars', 'Col de Vars', [pas(1962, '17', 2109)]),
    col('col-pailheres', 'Col de Pailhères', [pas(2013, '8')]),
    col('col-sans', 'Côte sans altitude', [pas(1963, '3')]),
  ],
};
const CONNUES = new Map([[require('../pipeline/editionPages').colKey('Col de Pailhères'), 2001]]);

test('frise : non transcrite, accord, altitude ou col différents, sans altitude, années sans Tour sautées', () => {
  const t = toit({ idx: IDX, wiki: WIKI, connues: CONNUES });
  const par = Object.fromEntries(t.annees.map((a) => [a.annee, a]));
  assert.strictEqual(t.annees[0].annee, 1903);
  assert.strictEqual(par[1903].statut, 'non transcrite');
  assert.deepStrictEqual(par[1903].wikipedia, { col: 'Col de la République', altitude_m: 1161, etape: '2' });
  assert.strictEqual(par[1911].statut, 'non transcrite');
  assert.ok(!par[1915] && !par[1940], 'années sans Tour');
  assert.strictEqual(par[1960].statut, 'accord');
  assert.strictEqual(par[1961].statut, 'altitude différente'); // 2380 contre 2360 : plus de 10 m
  assert.strictEqual(par[1962].statut, 'col différent');
  assert.strictEqual(par[1962].notre.col, 'Col de Restefond'); // le plus haut des deux cols de 1962
  assert.strictEqual(par[1963].statut, 'sans altitude');
  assert.strictEqual(par[2013].statut, 'accord'); // Port / Col de Pailhères, altitude du référentiel
  assert.strictEqual(par[2013].notre.source, 'référentiel');
  assert.strictEqual(par[1960].notre.source, 'profil');
  assert.strictEqual(t.compte.accord, 2);
  assert.strictEqual(toit({ idx: IDX, wiki: null }), null);
});

test('écart de 10 m exactement : accord ; 11 m : différent', () => {
  const w = { ...WIKI, toits: [{ year: 1960, stage: '16', col: "Col de l'Izoard", altitude_m: 2350 }] };
  assert.strictEqual(ECART_M, 10);
  assert.strictEqual(toit({ idx: IDX, wiki: w, connues: CONNUES }).annees.find((a) => a.annee === 1960).statut, 'accord');
  w.toits[0].altitude_m = 2349;
  assert.strictEqual(toit({ idx: IDX, wiki: w, connues: CONNUES }).annees.find((a) => a.annee === 1960).statut, 'altitude différente');
});

test('même col : mots du nom, jamais une sous-chaîne ; « port » vaut « col »', () => {
  assert.ok(memeCol('Col de la Loze', 'Courchevel Col de la Loze'));
  assert.ok(memeCol('Port de Pailhères', 'Col de Pailhères'));
  assert.ok(!memeCol("Col d'Ax", 'Col de Max'));
  assert.ok(!memeCol('Col de Vars', 'Col de Varsovie'));
  assert.ok(!memeCol('Col du Tourmalet', 'Col du Galibier'));
  assert.ok(!memeCol('', 'Col du Galibier'));
});

test('une altitude imprimée prime sur le référentiel', () => {
  const idx = { years: [1970], cols: [col('c', 'Col de Pailhères', [pas(1970, '1', 1990)])] };
  assert.deepStrictEqual(toitsCures(idx, CONNUES).get(1970).source, 'profil');
});

test('données réelles : 1903 et 1911 non transcrites, une édition récente en accord', () => {
  const t = toit();
  const par = Object.fromEntries(t.annees.map((a) => [a.annee, a]));
  assert.strictEqual(par[1903].statut, 'non transcrite');
  assert.strictEqual(par[1903].wikipedia.col, 'Col de la République');
  assert.strictEqual(par[1911].statut, 'non transcrite');
  assert.strictEqual(par[1911].wikipedia.col, 'Col du Galibier');
  assert.strictEqual(par[2024].statut, 'accord');
  assert.strictEqual(par[2024].notre.altitude_m, 2802);
  assert.match(t.source.url, /^https:\/\/en\.wikipedia\.org\/wiki\//);
  assert.strictEqual(t.source.licence, 'CC BY-SA 4.0');
});

test('relevé de Wikipédia : année, col et altitude lus ; ligne illisible écartée, jamais devinée', () => {
  const html = `<table class="wikitable"><tr><th>Year</th><th>Stage</th><th>Climb</th><th>Elevation</th></tr>
    <tr><td>1911</td><td>5</td><td>Col du Galibier ~</td><td>2,556 m (8,386 ft) ^</td></tr>
    <tr><td>1912</td><td>6</td><td>Col du Galibier[3]</td><td>inconnue</td></tr></table>`;
  const r = lireTable(html);
  assert.deepStrictEqual(r.rows, [{ year: 1911, stage: '5', col: 'Col du Galibier', altitude_m: 2556 }]);
  assert.strictEqual(r.rejets.length, 1);
  assert.throws(() => lireTable('<p>rien</p>'), /introuvable/);
});

test('page : textes échappés, lien relatif vers la fiche du col ; site statique et route branchés', () => {
  global.EF = require('../frontend/common.js');
  const EFToit = require('../frontend/toit.js');
  const h = EFToit.ligneHtml({ annee: 1962, statut: 'col différent', notre: { col: '<img src=x>', col_id: 'a b', altitude_m: 2802, source: 'profil', etape: '18' }, wikipedia: { col: 'Cime & co', altitude_m: 2802, etape: '18' } });
  assert.ok(!h.includes('<img'));
  assert.ok(h.includes('href="col.html?id=a%20b"'));
  assert.ok(h.includes('Cime &amp; co'));
  assert.ok(h.includes('href="edition.html?annee=1962"'));
  assert.ok(!EFToit.ligneHtml({ annee: 1903, statut: 'non transcrite', notre: null, wikipedia: null }).includes('edition.html'));
  const build = fs.readFileSync(path.join(__dirname, '../scripts/build-site.js'), 'utf8');
  assert.ok(build.includes("['/toit.html', 'toit.html']") && build.includes("writeJson('data/toit.json'"));
  assert.ok(fs.readFileSync(path.join(__dirname, '../frontend/common.js'), 'utf8').includes("p === 'api/toit') file = 'data/toit.json'"));
  assert.ok(fs.readFileSync(path.join(__dirname, '../backend/routes/itineraries.js'), 'utf8').includes("app.get('/api/toit'"));
});
