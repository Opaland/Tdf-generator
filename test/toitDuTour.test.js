'use strict';
// Story 44.5 (issue #771) : toit du Tour par édition, recoupé avec la liste
// de la Wikipédia anglaise.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { toit, memeCol, toitsCures, altitudesConnues, ECART_M } = require('../pipeline/toitDuTour');
const { lireTable, dateLecture } = require('../scripts/wikipedia-toit');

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
    { year: 1964, stage: '9', col: 'Col du Galibier', altitude_m: 2556 },
    { year: 2013, stage: '8', col: 'Port de Pailhères', altitude_m: 2001 },
  ],
};
const IDX = {
  years: [1960, 1961, 1962, 1963, 1964, 2013],
  cols: [
    col('col-izoard', "Col de l'Izoard", [pas(1960, '16', 2360), pas(1961, '17', 2380)]),
    col('col-restefond', 'Col de Restefond', [pas(1962, '18', 2802)]),
    col('col-vars', 'Col de Vars', [pas(1962, '17', 2109), pas(1964, '8', 2109)]),
    col('col-pailheres', 'Col de Pailhères', [pas(2013, '8')]),
    col('col-sans', 'Côte sans altitude', [pas(1963, '3')]),
  ],
};
const CONNUES = new Map([[require('../pipeline/editionPages').colKey('Col de Pailhères'), { ele: 2001, lat: 42.73, lon: 1.86 }]]);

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
  assert.strictEqual(par[1962].statut, 'accord'); // Restefond = Cime de la Bonette, même sommet
  assert.strictEqual(par[1962].notre.col, 'Col de Restefond'); // le plus haut des deux cols de 1962
  assert.strictEqual(par[1964].statut, 'col différent');
  assert.strictEqual(par[1963].statut, 'sans altitude');
  assert.strictEqual(par[2013].statut, 'accord'); // Port / Col de Pailhères, altitude du référentiel
  assert.strictEqual(par[2013].notre.source, 'référentiel');
  assert.strictEqual(par[1960].notre.source, 'profil');
  assert.strictEqual(t.compte.accord, 3);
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
  assert.ok(memeCol('Col de Restefond', 'Cime de la Bonette'));
  assert.ok(memeCol('Sestrières', 'Sestriere'));
  assert.ok(!memeCol('Col de Portet', "Col du Portet-d'Aspet"));
  assert.ok(!memeCol('Col de la Croix', 'Col de la Croix de Fer'));
  assert.ok(!memeCol('Col', 'Col'));
  assert.ok(!memeCol("Col d'Ax", 'Col de Max'));
  assert.ok(!memeCol('Col de Vars', 'Col de Varsovie'));
  assert.ok(!memeCol('Col du Tourmalet', 'Col du Galibier'));
  assert.ok(!memeCol('', 'Col du Galibier'));
});

test('homonymes : l\'altitude du référentiel ne va qu\'au col proche de son point', () => {
  const c = (id, lat) => ({ ...col(id, 'Col de Pailhères', [pas(1970, '1')]), lat, lon: 1.86 });
  const loin = toitsCures({ years: [1970], cols: [c('a', 45.9), c('b', 46.5)] }, CONNUES);
  assert.ok(!loin.has(1970), 'deux homonymes loin du point : aucune altitude prêtée');
  const pres = toitsCures({ years: [1970], cols: [c('a', 42.73), c('b', 46.5)] }, CONNUES);
  assert.strictEqual(pres.get(1970).col_id, 'a');
  assert.strictEqual(pres.get(1970).altitude_m, 2001);
  const seul = toitsCures({ years: [1970], cols: [c('a', 46.5)] }, CONNUES);
  assert.strictEqual(seul.get(1970), undefined, 'nom unique mais point à 400 km : rien de prêté');
  const sansPoint = toitsCures({ years: [1970], cols: [{ ...c('a', null), lat: null }] }, CONNUES);
  assert.strictEqual(sansPoint.get(1970).altitude_m, 2001, 'nom unique sans point : référentiel pris');
  const deuxSansPoint = toitsCures({ years: [1970], cols: [{ ...c('a', null), lat: null }, { ...c('b', null), lat: null }] }, CONNUES);
  assert.ok(!deuxSansPoint.has(1970), 'homonymes sans point : rien de prêté');
  const k = altitudesConnues({ _notes: 'x', 'Col de Pailhères': { ele: 2001, lat: 1, lon: 2 }, 'Col X': { lat: 1 } });
  assert.deepStrictEqual([...k.values()], [{ ele: 2001, lat: 1, lon: 2 }]);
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
    <tr><td>1912</td><td>6</td><td>Col du Galibier[3]</td><td>inconnue</td></tr>
    <tr><td colspan="4">1915–1918 Not held</td></tr>
    <tr><td>1913</td><td>7 *</td><td>Col du Tourmalet</td><td>2,115 m</td></tr></table>`;
  const r = lireTable(html);
  assert.deepStrictEqual(r.rows, [{ year: 1911, stage: '5', col: 'Col du Galibier', altitude_m: 2556 }, { year: 1913, stage: '7', col: 'Col du Tourmalet', altitude_m: 2115 }]);
  assert.strictEqual(r.rejets.length, 2);
  assert.ok(r.rejets.some((x) => /Not held/.test(x)), 'ligne courte rendue à part');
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

test('rejeu du relevé : date de lecture du fichier en place, jamais le jour du rejeu', () => {
  const src = require('../pipeline/data/toit_wikipedia.json').source;
  assert.strictEqual(dateLecture(src.revision, true), src.lu);
  assert.throws(() => dateLecture(src.revision + 1, true), /date de lecture est inconnue/);
  assert.match(dateLecture(src.revision, false), /^\d{4}-\d{2}-\d{2}$/);
});

test('premier au sommet (#780) : nom et pays, toute autre forme laissée', () => {
  const { lirePremier } = require('../scripts/wikipedia-toit');
  assert.deepStrictEqual(lirePremier('Hippolyte Aucouturier (FRA)'), { nom: 'Hippolyte Aucouturier', pays: 'FRA' });
  for (const t of ['', 'N/a', '—', 'A (FRA) / B (ITA)', 'A (FRA), B (ITA)']) assert.strictEqual(lirePremier(t), null, t);
});

test('premier au sommet : même année, étape et col seulement, avec sa source', () => {
  const { colsAvecPremiers } = require('../pipeline/toitDuTour');
  const idx = { cols: [
    { name: 'Col du Galibier', passages: [{ year: 1911, stage: '5' }, { year: 1911, stage: '6' }, { year: 1912, stage: '5' }] },
    { name: 'Col Bayard', passages: [{ year: 1911, stage: '5' }] },
  ] };
  const wiki = { source: { url: 'https://exemple.org/w', revision: 7 }, toits: [{ year: 1911, stage: '5', col: 'Col du Galibier', premier: { nom: 'X', pays: 'FRA' } }] };
  const v = colsAvecPremiers(idx, wiki);
  assert.deepStrictEqual(v.cols.flatMap((c) => c.passages).filter((p) => p.premier_au_sommet).map((p) => [p.year, p.stage, p.premier_au_sommet.source]),
    [[1911, '5', 'https://exemple.org/w?oldid=7']]);
  assert.strictEqual(idx.cols[0].passages[0].premier_au_sommet, undefined, 'l’index d’origine intact');
  assert.deepStrictEqual(colsAvecPremiers(idx, { toits: wiki.toits }), idx, 'sans source, aucune valeur');
});

test('premier au sommet : données du dépôt, aucune valeur sans source', () => {
  const v = require('../pipeline/toitDuTour').colsAvecPremiers();
  const ps = v.cols.flatMap((c) => c.passages).filter((p) => p.premier_au_sommet);
  assert.ok(ps.length >= 50);
  assert.ok(ps.every((p) => p.premier_au_sommet.nom && /^https:\/\/en\.wikipedia\.org\/.+oldid=\d+$/.test(p.premier_au_sommet.source)));
});

test('premier au sommet : cellule de la page, source liée et échappée', () => {
  const C = require('../frontend/col.js');
  global.EF = { esc: (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) };
  assert.strictEqual(C.premierHtml({}), '—');
  assert.strictEqual(C.premierHtml({ premier_au_sommet: { nom: 'X', pays: 'FRA', source: 'javascript:alert(1)' } }), '—');
  const h = C.premierHtml({ premier_au_sommet: { nom: '<x>', pays: 'FRA', source: 'https://exemple.org/w' } });
  assert.doesNotMatch(h, /<x>/);
  assert.match(h, /href="https:\/\/exemple\.org\/w"/);
  delete global.EF;
});

test('relevé : année sur deux lignes, résultat annulé non repris', () => {
  const html = '<table class="wikitable"><tr><th>Year</th><th>Stage</th><th>Climb</th><th>Elevation</th><th>First cyclist to summit</th></tr>'
    + '<tr><th rowspan="2">2022</th><td>11</td><td rowspan="2">Col du Galibier</td><td rowspan="2">2,642 m</td><td>A Un (FRA)</td></tr>'
    + '<tr><td>12</td><td>B Deux (FRA)</td><td>[2]</td></tr>'
    + '<tr><td>2009</td><td>16</td><td>Col X</td><td>2,470 m</td><td>C Trois (ITA)<sup><a href="#n1">[f]</a></sup></td></tr></table>'
    + '<ol><li id="n1">All results were disqualified.</li></ol>';
  const { rows, rejets } = lireTable(html);
  assert.deepStrictEqual(rejets, []);
  assert.deepStrictEqual(rows[0].autres, [{ stage: '12', premier: { nom: 'B Deux', pays: 'FRA' } }]);
  assert.strictEqual(rows[0].premier.nom, 'A Un');
  assert.strictEqual(rows[1].premier, undefined);
});

test('premier au sommet : données du dépôt, Galibier 2022 (12), Bonette 1993, pas 2009', () => {
  const v = require('../pipeline/toitDuTour').colsAvecPremiers();
  const tous = v.cols.flatMap((c) => c.passages.map((p) => ({ col: c.name, ...p }))).filter((p) => p.premier_au_sommet);
  const de = (y, e) => tous.filter((p) => p.year === y && String(p.stage) === e).map((p) => p.premier_au_sommet.nom);
  assert.deepStrictEqual(de(2022, '12'), ['Anthony Perez']);
  assert.deepStrictEqual(de(1993, '11'), ['Robert Millar']);
  assert.deepStrictEqual(de(2009, '16'), []);
});

test('premier au sommet : la colonne n’est émise que sur demande', () => {
  const C = require('../frontend/col.js');
  global.EF = { esc: (s) => String(s), dec: (n) => String(n), aide: () => '', etapeNom: (k) => `Étape ${k}`, etapeBas: (k) => `étape ${k}` };
  const p = { year: 2022, stage: '12', km: 33, altitude_m: null, category: null, premier_au_sommet: { nom: 'X', pays: 'FRA', source: 'https://exemple.org/w' } };
  assert.ok(C.passageHtml(p, true).includes('X (FRA)'));
  assert.ok(!C.passageHtml(p).includes('X (FRA)'));
  delete global.EF;
});
