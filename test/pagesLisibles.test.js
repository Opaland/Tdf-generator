'use strict';
// Story 50.1 (issue #961) : de vraies pages, lisibles sans JavaScript, pour
// chaque édition transcrite et chaque col.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const EF = require('../frontend/common.js');
const { pageEdition, pageCol, pageIndex, jsonLd, ancreEtape, cheminEdition, cheminCol, CHEMIN_INDEX } = require('../pipeline/pagesLisibles');
const { editionIndex, editionPage, colsIndex } = require('../pipeline/editionPages');
const { colsAvecPremiers } = require('../pipeline/toitDuTour');

const SITE = 'https://exemple.test/site';
const MECHANT = '</script><script>alert(1)</script>"\'<img src=x onerror=alert(2)>&';

const PAGE = {
  year: 1978, precedente: 1977, suivante: 1979, stages_total: 2,
  palmares: null, source_etapes: null,
  stages: [
    { key: '12a', depart: 'Tarbes', arrivee: 'Valence-d\'Agen', distance_km: 158, date: '1978-07-12', partial: false, check: null, source_url: null, vainqueur: null,
      points: [
        { label: 'Tarbes', km: 0, kind: 'ville', lat: 43.2, lon: 0.07 },
        { label: 'Col du Soulor', km: 41.5, kind: 'col', col_id: 'col-du-soulor', altitude_m: 1474, lat: 42.96, lon: -0.26 },
        { label: MECHANT, km: 60, kind: 'ville' },
      ] },
  ],
};
const COL = { id: 'col-du-soulor', name: 'Col du Soulor', kind: 'col', lat: 42.96, lon: -0.26,
  passages: [{ year: 1978, stage: '12a', km: 41.5, altitude_m: 1474, category: '1', label: 'Col du Soulor' }], arrivees: [] };
const IDX = { years: [1978], cols: [COL] };

const meta = (html, prop) => {
  const m = new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)">`).exec(html);
  return m && m[1];
};
/** Balises <script> d'une page, avec leur type. */
const scripts = (html) => [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1].trim());

test('page d\'édition : le contenu est dans le HTML, sans script ni redirection', () => {
  const { chemin, html } = pageEdition({ page: PAGE, site: SITE });
  assert.strictEqual(chemin, 'partage/edition-1978.html');
  assert.match(html, /<h1>Tour de France 1978<\/h1>/);
  assert.match(html, /<section class="etape-lisible" id="etape-12a">/);
  assert.match(html, /<span class="km">km ≈ 41,5<\/span> <a href="col-col-du-soulor\.html">Col du Soulor<\/a>/);
  assert.match(html, /1[\s\u202f]?474 m/);
  assert.match(html, /<a href="edition-1977\.html" rel="prev">/);
  assert.match(html, /<a href="edition-1979\.html" rel="next">/);
  assert.match(html, /href="\.\.\/edition\.html\?annee=1978&amp;etape=12a"/);
  // Écart du contrôle toujours dit, même absent (règle 12).
  assert.match(html, /Contrôle par la route :<\/strong> non contrôlée/);
  assert.deepStrictEqual(scripts(html), ['type="application/ld+json"']);
  assert.doesNotMatch(html, /http-equiv="refresh"/);
  assert.strictEqual(meta(html, 'og:url'), 'https://exemple.test/site/partage/edition-1978.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/exemple\.test\/site\/partage\/edition-1978\.html">/);
  assert.ok(meta(html, 'description').startsWith('Tour de France 1978 : '));
});

test('donnée hostile : échappée dans le texte, les attributs et le JSON-LD (règle 1)', () => {
  const hostile = { ...PAGE, stages: [{ ...PAGE.stages[0], depart: MECHANT, arrivee: MECHANT }] };
  const ed = pageEdition({ page: hostile, textes: { edition: { text: MECHANT, model: MECHANT }, recits: { '12a': { text: MECHANT, model: 'm' } } }, site: SITE }).html;
  const col = pageCol({ col: { ...COL, name: MECHANT, autres_noms: [MECHANT], passages: [{ ...COL.passages[0], label: MECHANT, category: MECHANT }] }, idx: IDX, recit: { text: MECHANT, model: MECHANT }, site: SITE }).html;
  const sommaire = pageIndex({ editions: [{ year: 1978 }], cols: [{ ...COL, name: MECHANT }], site: SITE }).html;
  for (const html of [ed, col, sommaire]) {
    assert.deepStrictEqual(scripts(html).filter((t) => t !== 'type="application/ld+json"'), [], 'aucune balise script injectée');
    assert.doesNotMatch(html, /<img\b/);
    // Hors du bloc de données (où « < » est neutralisé), « > » est échappé.
    assert.doesNotMatch(html.replace(/<script type="application\/ld\+json">.*?<\/script>/s, ''), /onerror=alert\(2\)>/);
    // Un seul </script> par bloc JSON-LD : rien ne le ferme avant.
    assert.strictEqual((html.match(/<\/script>/g) || []).length, scripts(html).length);
  }
  assert.match(ed, /&lt;\/script&gt;&lt;script&gt;alert\(1\)/);
  // Le JSON-LD reste du JSON valide et rend la valeur d'origine.
  const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(col)[1];
  assert.strictEqual(JSON.parse(ld).about.name, MECHANT);
  assert.doesNotMatch(jsonLd({ a: '</script><!--' }), /<\/script><!--|<!--/);
});

test('identifiant de col hostile : jamais de lien ni d\'attribut ouvert', () => {
  const p = { ...PAGE, stages: [{ ...PAGE.stages[0], points: [{ label: 'X', km: 1, kind: 'col', col_id: 'a"><b' }] }] };
  const html = pageEdition({ page: p, site: SITE }).html;
  assert.doesNotMatch(html, /col-a"|<b>/);
  assert.strictEqual(cheminCol('a"b<c'), 'partage/col-a%22b%3Cc.html');
  assert.strictEqual(cheminEdition(1978), 'partage/edition-1978.html');
  assert.strictEqual(ancreEtape('12a'), 'etape-12a');
  assert.strictEqual(ancreEtape('P"><'), 'etape-p');
});

test('page de col : chaque passage mène à l\'ancre de son étape', () => {
  const { chemin, html } = pageCol({ col: COL, idx: IDX, site: SITE });
  assert.strictEqual(chemin, 'partage/col-col-du-soulor.html');
  assert.match(html, /<h1>Col du Soulor<\/h1>/);
  assert.match(html, /<td>1978<\/td><td><a href="edition-1978\.html#etape-12a">Étape 12a<\/a>/);
  assert.match(html, /href="\.\.\/col\.html\?id=col-du-soulor"/);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  assert.strictEqual(ld.about['@type'], 'Mountain');
  assert.deepStrictEqual(ld.about.geo, { '@type': 'GeoCoordinates', latitude: 42.96, longitude: -0.26, elevation: 1474 });
  // Une côte, ou un col sans position : pas de coordonnées inventées.
  const cote = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(pageCol({ col: { ...COL, kind: 'côte', lat: null, lon: null }, idx: IDX, site: SITE }).html)[1]);
  assert.strictEqual(cote.about['@type'], 'Place');
  assert.ok(!('geo' in cote.about));
});

test('un récit absent ou vide n\'écrit aucune section ; un récit à jour porte sa mention', () => {
  assert.doesNotMatch(pageEdition({ page: PAGE, textes: { edition: { text: '  ' }, recits: {} }, site: SITE }).html, /class="recit"/);
  const html = pageEdition({ page: PAGE, textes: { edition: { text: 'Un.\n\nDeux.', model: 'modele-x' } }, site: SITE }).html;
  assert.match(html, /<p>Un\.<\/p>\n<p>Deux\.<\/p>/);
  assert.match(html, /Rédigé par Claude \(modele-x\)/);
});

test('sommaire : toutes les éditions et tous les cols, en liens', () => {
  const { chemin, html } = pageIndex({ editions: [{ year: 1978 }, { year: 1951 }], cols: [COL], site: SITE });
  assert.strictEqual(chemin, CHEMIN_INDEX);
  assert.match(html, /<a href="edition-1978\.html">1978<\/a>/);
  assert.match(html, /<a href="edition-1951\.html">1951<\/a>/);
  assert.match(html, /<a href="col-col-du-soulor\.html">Col du Soulor<\/a> <span class="meta-line">1 venue<\/span>/);
});

test('données réelles : aucune ancre morte entre cols et éditions, aucun lien de col mort', () => {
  const annees = editionIndex().map((e) => e.year);
  const ancres = new Map();
  const liensCols = new Set();
  for (const y of annees) {
    const html = pageEdition({ page: editionPage(y), site: SITE }).html;
    ancres.set(y, new Set([...html.matchAll(/ id="(etape-[a-z0-9]+)"/g)].map((m) => m[1])));
    assert.strictEqual(ancres.get(y).size, editionPage(y).stages.length, `${y} : une ancre par étape, sans doublon`);
    for (const m of html.matchAll(/href="col-([^"]+)\.html"/g)) liensCols.add(decodeURIComponent(m[1]));
  }
  const idx = colsAvecPremiers(colsIndex());
  const ids = new Set(idx.cols.map((c) => c.id));
  const morts = [...liensCols].filter((id) => !ids.has(id));
  assert.deepStrictEqual(morts, [], 'chaque col lié depuis une étape a sa page');
  let liens = 0;
  for (const c of idx.cols) {
    const html = pageCol({ col: c, idx, site: SITE }).html;
    for (const m of html.matchAll(/href="edition-(\d{4})\.html#(etape-[a-z0-9]+)"/g)) {
      liens++;
      assert.ok(ancres.get(Number(m[1])) && ancres.get(Number(m[1])).has(m[2]), `${c.id} → ${m[1]}#${m[2]}`);
    }
  }
  assert.ok(liens > 4000, `liens col → étape vérifiés : ${liens}`);
});

test('garde réseau : écrire les pages ne fait aucune requête', () => {
  const vrai = global.fetch;
  let appels = 0;
  global.fetch = () => { appels++; throw new Error('requête réseau interdite à la construction'); };
  try {
    pageEdition({ page: editionPage(1978), site: SITE });
    pageIndex({ editions: editionIndex(), cols: colsIndex().cols, site: SITE });
  } finally {
    global.fetch = vrai;
  }
  assert.strictEqual(appels, 0);
});

test('EF.pageLisible : canonical et lien visible, site statique seulement, chemin borné', () => {
  const noeud = (nom) => ({ nom, attrs: {}, enfants: [], setAttribute(k, v) { this.attrs[k] = v; }, appendChild(e) { this.enfants.push(e); }, querySelector() { return this.enfants[0]; }, after(e) { this.suivant = e; } });
  const doc = () => {
    const d = { baseURI: 'https://exemple.test/site/edition.html?annee=1978', crees: [], head: noeud('head'), parId: {},
      querySelector(sel) { return sel === 'link[rel="canonical"]' ? d.head.enfants[0] || null : null; },
      createElement(n) { const e = noeud(n); d.crees.push(e); return e; },
      getElementById(id) { return d.crees.find((e) => e.id === id) || null; } };
    return d;
  };
  const d = doc();
  const apres = noeud('p');
  assert.strictEqual(EF.pageLisible(d, 'partage/edition-1978.html', apres, false), null, 'rien en local');
  assert.strictEqual(d.crees.length, 0);
  const p = EF.pageLisible(d, 'partage/edition-1978.html', apres, true);
  assert.strictEqual(d.head.enfants[0].attrs.href, 'https://exemple.test/site/partage/edition-1978.html');
  assert.strictEqual(p.enfants[0].attrs.href, 'partage/edition-1978.html');
  assert.strictEqual(apres.suivant, p);
  // Changement d'année : mêmes éléments, mis à jour.
  EF.pageLisible(d, 'partage/edition-1979.html', apres, true);
  assert.strictEqual(d.crees.length, 3);
  assert.strictEqual(d.head.enfants[0].attrs.href, 'https://exemple.test/site/partage/edition-1979.html');
  assert.strictEqual(p.enfants[0].attrs.href, 'partage/edition-1979.html');
  for (const mauvais of ['partage/../x.html', 'https://ailleurs.test/', 'partage/col-A"b.html', 'javascript:alert(1)']) {
    assert.strictEqual(EF.pageLisible(doc(), mauvais, apres, true), null, mauvais);
  }
});

test('câblage : le build écrit ces pages et les pages interactives y renvoient', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const build = lire('scripts/build-site.js');
  assert.match(build, /itineraries\.map\(\(e\) => pageEdition\(/);
  assert.match(build, /cols\.map\(\(c\) => pageCol\(/);
  assert.match(build, /<noscript>/);
  assert.match(lire('frontend/edition.js'), /EF\.pageLisible\(document, `partage\/edition-/);
  assert.match(lire('frontend/col.js'), /EF\.pageLisible\(document, `partage\/col-/);
});
