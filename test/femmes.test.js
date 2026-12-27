'use strict';
// Le Tour de France Femmes (issue #976, story 44.20).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const F = require('../pipeline/femmes');
const { requete, versPalmares } = require('../scripts/wikidata-palmares');

global.EF = require('../frontend/common.js');
const P = require('../frontend/femmes.js');
const R = require('../frontend/recherche.js');
const { rechercheIndex } = require('../pipeline/recherche');

const d = F.femmes();

test('cinq éditions, 42 étapes, toutes datées et gagnées ; dernière édition d’abord', () => {
  assert.deepStrictEqual(d.editions.map((e) => [e.annee, e.etapes.length]), [[2026, 9], [2025, 9], [2024, 8], [2023, 8], [2022, 8]]);
  for (const e of d.editions) {
    assert.strictEqual(e.palmares.length, 6, `${e.annee}`);
    for (const s of e.etapes) assert.ok(s.date.startsWith(`${e.annee}-`) && s.vainqueure && s.depart && s.arrivee, `${e.annee}/${s.numero}`);
  }
  assert.strictEqual(d.coureuses.reduce((s, c) => s + c.victoires, 0), 42);
});

test('noms : celui de la course, pas le nom actuel de Wikidata ; deux graphies, une fiche', () => {
  const e = d.editions.find((x) => x.annee === 2025);
  assert.strictEqual(e.palmares[0].nom, 'Pauline Ferrand-Prévot');
  assert.ok(!JSON.stringify(d).includes('van Baarle'));
  const pfp = d.coureuses.find((c) => c.id === 'pauline-ferrand-prevot');
  assert.deepStrictEqual([pfp.tours, pfp.victoires], [1, 2]);
  const kn = d.coureuses.find((c) => c.id === 'katarzyna-niewiadoma');
  assert.deepStrictEqual([kn.tours, kn.victoires, kn.autres], [1, 1, ['Katarzyna Niewiadoma-Phinney']]);
  assert.strictEqual(d.editions[0].etapes[6].vainqueure.nom, 'Katarzyna Niewiadoma-Phinney', 'nom du relevé gardé à l’étape');
  assert.strictEqual(d.editions[0].palmares[1].nom, 'Katarzyna Niewiadoma-Phinney', 'un seul nom par édition');
  assert.strictEqual(d.editions[2].palmares[0].nom, 'Katarzyna Niewiadoma');
  // Une graphie nouvelle de plus (« Prénom Nom-Autre ») se verrait ici.
  const ids = d.coureuses.map((c) => c.id);
  assert.deepStrictEqual(ids.filter((a) => ids.some((b) => b !== a && a.startsWith(`${b}-`))), []);
});

test('lieux en français ; toute vainqueure et toute place mènent à une fiche', () => {
  const lieux = d.editions.flatMap((e) => e.etapes.flatMap((s) => [s.depart, s.arrivee]));
  for (const x of ['Geneva', 'The Hague', 'Brest, France', 'Paris: Eiffel Tower']) assert.ok(!lieux.includes(x), x);
  const ids = new Set(d.coureuses.map((c) => c.id));
  for (const e of d.editions) for (const x of [...e.palmares, ...e.etapes.map((s) => s.vainqueure)]) assert.ok(ids.has(x.id), x.nom);
});

test('construire : sans palmarès les étapes restent ; sans édition féminine, null', () => {
  const towns = { editions: { '2030-femmes': { category: 'femmes', stages: [{ number: 1, start: { label: 'A' }, finish: null, winner: null }] }, 2030: { stages: [] } } };
  const c = F.construire(towns, null);
  assert.deepStrictEqual(c.editions.map((e) => [e.annee, e.palmares, e.distance_km, e.etapes[0].vainqueure]), [[2030, [], null, null]]);
  assert.match(P.editionHtml(c.editions[0]), /A → —/);
  assert.strictEqual(F.construire({ editions: { 2030: { stages: [] } } }, null), null);
});

test('requête : la série féminine, jamais les éditions masculines ; mêmes règles de lecture', () => {
  assert.match(requete(true), /wd:Q1542952[\s\S]*Tour de France Femmes\$/);
  assert.match(requete(false), /wdt:P31 wd:Q33881[\s\S]*Tour de France\$/);
  const E = 'http://www.wikidata.org/entity/';
  const b = Object.fromEntries(Object.entries({ l: '2022 Tour de France Femmes', ed: `${E}Q1`, w: `${E}Q2`, wfr: 'Une', res: `${E}Q20882667` }).map(([k, v]) => [k, { value: v }]));
  assert.deepStrictEqual(versPalmares([b]).editions, { 2022: { qid: 'Q1', vainqueur: { qid: 'Q2', nom: 'Une' } } });
});

test('page : échappement, fiche, dates sans fuseau, limite dite avec sa source', () => {
  const e = { ...d.editions[0], etapes: [{ numero: 1, date: '2026-08-01', depart: '<b>', arrivee: '<s>', distance_km: 1.5, vainqueure: { nom: '<i>', pays: '<u>', id: 'x"y' } }] };
  const h = P.editionHtml(e);
  assert.ok(h.includes('&lt;b&gt;') && h.includes('&lt;i&gt;') && !/<[bius]>/.test(h) && h.includes('&lt;u&gt;') && h.includes('&lt;s&gt;') && h.includes('coureuse=x%22y') && h.includes('1er août'));
  const f = P.ficheHtml({ palmares: [], etapes: [[2026, 1]] }, { ...d, editions: [e] });
  assert.ok(f.includes('&lt;b&gt; → &lt;s&gt;') && !/<[bs]>/.test(f));
  const v = d.coureuses.find((c) => c.id === 'demi-vollering');
  assert.strictEqual(P.resume(v), "2 Tours Femmes gagnés, 6 victoires d'étape.");
  assert.match(P.ficheHtml(v, d), /Vainqueure<\/th><td><a href="\/femmes\.html\?annee=2023">2023<\/a>, <a[^>]*>2026/);
  assert.match(P.AVANT, /1955[\s\S]*1984 à 1989[\s\S]*wikipedia\.org/);
});

test('recherche : « femmes 2022 », « Vollering », l’autre graphie ; « 2022 » donne d’abord le Tour masculin', () => {
  const x = R.entrees(rechercheIndex());
  const premier = (q) => R.chercher(x, q)[0].items[0].href;
  assert.strictEqual(premier('femmes 2022'), '/femmes.html?annee=2022');
  assert.strictEqual(premier('vollering'), '/femmes.html?coureuse=demi-vollering');
  assert.strictEqual(premier('phinney niewiadoma'), '/femmes.html?coureuse=katarzyna-niewiadoma');
  const editions = R.chercher(x, '2022').find((g) => g.groupe === 'editions').items.map((i) => i.label);
  assert.deepStrictEqual(editions, ['Tour de France 2022', 'Tour de France Femmes 2022']);
  // Les six places du groupe restent aux éditions transcrites.
  const g = R.chercher(x, 'tour de france').find((y) => y.groupe === 'editions').items.map((i) => i.label);
  assert.ok(g.length === 6 && g.every((l) => !l.includes('Femmes')), g.join());
  assert.match(R.chercher(x, 'vollering')[0].items[0].detail, /^Tour Femmes, 6 victoires d'étape, 2 Tours gagnés$/);
});

test('site statique : page, données et plan du site', () => {
  const lire = (x) => fs.readFileSync(path.join(__dirname, '..', x), 'utf8');
  const build = lire('scripts/build-site.js');
  assert.match(lire('frontend/common.js'), /p === 'api\/femmes'\) file = 'data\/femmes\.json'/);
  assert.ok(global.EF.NAV_EXPLORER.includes('femmes'));
  assert.ok(lire('frontend/explorer.html').includes('href="/femmes.html"') && lire('backend/routes/itineraries.js').includes("app.get('/api/femmes'"));
  assert.match(lire('scripts/wikidata-palmares.js'), /femmes \? FILE_FEMMES : FILE;[\s\S]*ecrireSansRegression\(fichier, doc\)/);
  assert.ok(build.includes("['/femmes.html', 'femmes.html']") && build.includes("writeJson('data/femmes.json'") && /PAGES_SITEMAP = .*'femmes\.html'/.test(build));
});
