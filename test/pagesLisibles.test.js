'use strict';
// Story 50.1 (issue #961) : de vraies pages, lisibles sans JavaScript, pour
// chaque édition transcrite et chaque col.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const EF = require('../frontend/common.js');
const EFEditionPalmares = (p) => require('../frontend/edition.js').palmaresHtml(p);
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
  assert.match(html, /<p class="meta-line">Rédigé avec de l'IA<\/p>/);
});

test('sommaire : toutes les éditions et tous les cols, en liens', () => {
  const { chemin, html } = pageIndex({ editions: [{ year: 1978 }, { year: 1951 }], cols: [COL], site: SITE });
  assert.strictEqual(chemin, CHEMIN_INDEX);
  assert.match(html, /<a href="edition-1978\.html">1978<\/a>/);
  assert.match(html, /<a href="edition-1951\.html">1951<\/a>/);
  assert.match(html, /<a href="col-col-du-soulor\.html">Col du Soulor<\/a> <span class="meta-line">1 venue, 1978<\/span>/);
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
  const noeud = (nom) => ({ nom, attrs: {}, enfants: [], retire: false, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(e) { this.enfants.push(e); }, querySelector() { return this.enfants[0]; }, after(e) { this.suivant = e; }, remove() { this.retire = true; } });
  const doc = () => {
    const d = { baseURI: 'https://exemple.test/site/edition.html?annee=1978', crees: [], head: noeud('head'), parId: {},
      querySelector(sel) { return sel === 'link[rel="canonical"]' ? d.head.enfants[0] || null : null; },
      createElement(n) { const e = noeud(n); d.crees.push(e); return e; },
      getElementById(id) { return d.crees.find((e) => e.id === id && !e.retire) || null; } };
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
  // Sans `canonique` (edition.html sans ?annee=) : le lien, pas l'adresse
  // de référence ; celle que la page portait reste.
  const d2 = doc();
  const origine = noeud('link'); origine.attrs = { rel: 'canonical', href: 'https://exemple.test/site/edition.html' };
  d2.head.enfants.push(origine);
  const p2 = EF.pageLisible(d2, 'partage/edition-2026.html', apres, true, false);
  assert.strictEqual(origine.attrs.href, 'https://exemple.test/site/edition.html');
  assert.strictEqual(p2.enfants[0].attrs.href, 'partage/edition-2026.html');
  // Avec : l'adresse d'origine est gardée, et revient quand l'édition est
  // en erreur (chemin absent) ; le lien périmé est retiré.
  EF.pageLisible(d2, 'partage/edition-1978.html', apres, true, true);
  assert.strictEqual(origine.attrs.href, 'https://exemple.test/site/partage/edition-1978.html');
  assert.strictEqual(EF.pageLisible(d2, null, null, true), null);
  assert.strictEqual(origine.attrs.href, 'https://exemple.test/site/edition.html');
  assert.strictEqual(p2.retire, true);
  for (const mauvais of ['partage/../x.html', 'https://ailleurs.test/', 'partage/col-A"b.html', 'javascript:alert(1)']) {
    assert.strictEqual(EF.pageLisible(doc(), mauvais, apres, true), null, mauvais);
  }
});

test('rien de ce que la page interactive dit n\'est perdu : note, écart, palmarès, arrivées, premier au sommet', () => {
  const riche = { ...PAGE, palmares: { vainqueur: { nom: 'Bernard Hinault' } },
    stages: [{ ...PAGE.stages[0], note: 'le ok compte un aller-retour du routeur <b>',
      check: { routed_km: 160, profile_km: 158, delta_pct: 1.3, coverage_pct: 100, tolerance_pct: 5, within: true } }] };
  const ed = pageEdition({ page: riche, site: SITE }).html;
  assert.match(ed, /<summary>Note de transcription<\/summary><p class="meta-line">le ok compte un aller-retour du routeur &lt;b&gt;/);
  assert.match(ed, /<td class="num">\+1,3 %<\/td>/, 'écart dans le tableau (règle 12)');
  assert.doesNotMatch(pageEdition({ page: PAGE, site: SITE }).html, /Note de transcription/);
  if (EFEditionPalmares(riche.palmares)) assert.match(ed, /<h2>Palmarès<\/h2>/);
  // Données structurées : jamais de dates (celles des étapes transcrites
  // ne sont pas celles de l'épreuve).
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(ed)[1]);
  assert.deepStrictEqual(Object.keys(ld.about).sort(), ['@type', 'name', 'sport']);
  // Col : arrivée dite à part ; colonne du premier au sommet seulement si sourcée, avec sa réserve.
  const sans = pageCol({ col: { ...COL, arrivees: [{ year: 1980, stage: '13', altitude_m: 1474 }] }, idx: IDX, site: SITE }).html;
  assert.match(sans, /<td>1980<\/td><td><a href="edition-1980\.html#etape-13">Étape 13<\/a><\/td><td>arrivée de l'étape<\/td>/);
  assert.doesNotMatch(sans, /Premier au sommet/);
  const avec = pageCol({ col: { ...COL, passages: [{ ...COL.passages[0], premier_au_sommet: { nom: 'Michel Pollentier', url: 'https://en.wikipedia.org/wiki/Michel_Pollentier' } }] }, idx: IDX, site: SITE }).html;
  assert.match(avec, /<th>Étape<\/th><th>Premier au sommet<\/th><th>Kilomètre<\/th>/, 'visible sur un téléphone (issue #1010)');
  const nombre = (h, b) => (h.match(new RegExp(`<${b}[ >]`, 'g')) || []).length;
  const { passages: [p0] } = COL;
  const mixte = pageCol({ col: { ...COL, passages: [{ ...p0, premier_au_sommet: { nom: 'Coppi', pays: 'ITA', source: 'https://en.wikipedia.org/x' } }], arrivees: [{ year: 1980, stage: '13', altitude_m: 1474 }] }, idx: IDX, site: SITE }).html;
  assert.match(mixte, /<\/td><td><a href="https:\/\/en\.wikipedia\.org\/x">Coppi \(ITA\)<\/a><\/td><td>km /);
  assert.match(mixte, /Étape 13<\/a><\/td><td>—<\/td><td>arrivée de l'étape<\/td>/);
  assert.strictEqual(nombre(mixte, 'td'), 2 * nombre(mixte, 'th'), 'autant de cellules que de colonnes');
  assert.match(avec, /Wikipédia anglaise<\/a> \(CC BY-SA 4\.0\)\. « — » ne veut pas dire/);
});

test('anciennes adresses des fiches réunies : redirection vers la page complète', () => {
  const { pagesPartage } = require('../pipeline/partage');
  const pages = pagesPartage({ editions: [], cols: [{ ...COL, alias: ['vieux-soulor'] }], site: SITE }).filter((pg) => pg.ancienne);
  assert.deepStrictEqual(pages.map((pg) => pg.chemin), ['partage/col-vieux-soulor.html']);
  assert.match(pages[0].html, /<meta http-equiv="refresh" content="0; url=\.\.\/partage\/col-col-du-soulor\.html">/);
  assert.match(pages[0].html, /<link rel="canonical" href="https:\/\/exemple\.test\/site\/partage\/col-col-du-soulor\.html">/);
});

test('site construit : sommaire, récits, redirections, renvois et llms.txt sont bien écrits', () => {
  const os = require('node:os');
  const { execFileSync } = require('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-lisibles-'));
  const dist = path.join(tmp, 'dist');
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-site.js')],
      { env: { ...process.env, ETAPEFORGE_DATA_DIR: path.join(tmp, 'data'), ETAPEFORGE_DIST_DIR: dist }, stdio: 'pipe', timeout: 120000 });
    const lire = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
    const sommaire = lire('partage/index.html');
    const annees = editionIndex().map((e) => e.year);
    for (const y of annees) assert.ok(sommaire.includes(`href="edition-${y}.html"`), `sommaire → ${y}`);
    for (const y of annees) assert.ok(fs.existsSync(path.join(dist, 'partage', `edition-${y}.html`)), `page ${y}`);
    // Récits à jour publiés dans la page : au moins une édition en porte.
    const { recitsEtEdition, recitCol } = require('../backend/routes/recits');
    const avecRecit = annees.find((y) => { const t = recitsEtEdition(y); return t.edition || Object.keys(t.recits || {}).length; });
    assert.ok(avecRecit, 'aucun récit à jour dans les données : test à revoir');
    assert.match(lire(`partage/edition-${avecRecit}.html`), /<section class="recit">/);
    const idx = colsAvecPremiers(colsIndex());
    const colRecit = idx.cols.find((c) => recitCol(c.id).recit);
    if (colRecit) assert.match(lire(`partage/col-${colRecit.id}.html`), /<h2>Histoire du col<\/h2>/);
    // Arrivées au sommet et premier au sommet des données réelles.
    const colArrivee = idx.cols.find((c) => (c.arrivees || []).length);
    assert.match(lire(`partage/col-${colArrivee.id}.html`), /arrivée de l'étape/);
    const colPremier = idx.cols.find((c) => c.passages.some((p) => p.premier_au_sommet));
    assert.match(lire(`partage/col-${colPremier.id}.html`), /<th>Premier au sommet<\/th>/);
    // Ancien identifiant d'une fiche réunie : page de redirection, hors sitemap.
    const reunie = idx.cols.find((c) => (c.alias || []).length);
    const ancienne = lire(`partage/col-${reunie.alias[0]}.html`);
    assert.ok(ancienne.includes(`url=../partage/col-${reunie.id}.html"`));
    const sitemap = lire('sitemap.xml');
    assert.ok(sitemap.includes('partage/index.html') && !sitemap.includes(`partage/col-${reunie.alias[0]}.html`));
    // Pages de lieu (story 50.8) : écrites, au sommaire, au sitemap, liées
    // depuis la page d'édition ; récit de commune à jour repris.
    const lieux = lire('partage/lieux.html');
    const premier = /href="(lieu-[^"]+\.html)"/.exec(lieux)[1];
    assert.match(lire(`partage/${premier}`), /<h1>Le Tour de France à /);
    assert.ok(sitemap.includes('partage/lieux.html') && sitemap.includes(`partage/${premier}`));
    assert.match(sommaire, /<a class="btn secondary" href="lieux\.html">/);
    assert.doesNotMatch(lieux, /relevés sur le profil/, 'des éditions sans profil sont comptées');
    assert.match(lire('partage/edition-1978.html'), /<a href="lieu-[a-z0-9-]+\.html">/);
    assert.match(lire('partage/lieu-pau.html'), /accueils<\/b> du Tour masculin, de 1930 à /);
    const { communesAvecTexte } = require('../pipeline/textes');
    const avecTexte = Object.keys(communesAvecTexte())[0];
    if (avecTexte && fs.existsSync(path.join(dist, `partage/lieu-${avecTexte}.html`))) assert.match(lire(`partage/lieu-${avecTexte}.html`), /<h2>Le Tour (à|au|aux|:) /);
    // Renvois depuis les pages interactives et l'accueil ; llms.txt.
    assert.match(lire('index.html'), /<a href="partage\/index\.html">/);
    for (const f of ['edition.html', 'col.html', 'passages.html']) assert.match(lire(f), /<noscript><p class="note">[^<]*<a href="partage\/index\.html">/, f);
    assert.match(lire('llms.txt'), /## Pages à lire \(HTML, sans JavaScript\)\n\n- \[partage\/index\.html\]/);
    assert.match(lire('llms.txt'), /- \[partage\/lieux\.html\]/);
    assert.match(lire('llms.txt'), /- partage\/lieu-<id>\.html:/);
    // Les scripts des pages interactives appellent bien la fonction.
    assert.match(lire('edition.js'), /EF\.pageLisible\(document, `partage\/edition-\$\{p\.year\}\.html`/);
    assert.match(lire('col.js'), /EF\.pageLisible\(document, `partage\/col-/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('cols homonymes : le titre et le sommaire disent les années (story 50.6)', () => {
  const a = { ...COL, id: 'col-de-l-ange', name: 'Col de l\'Ange', passages: [{ year: 1955, stage: '9', km: 10 }, { year: 1970, stage: '3', km: 20 }] };
  const b = { ...COL, id: 'col-de-l-ange-2', name: 'Col de l\'Ange', passages: [{ year: 1998, stage: '12', km: 5 }] };
  const idx = { years: [1955, 1970, 1998, 1978], cols: [a, b, COL] };
  const titre = (c) => /<title>([^<]*)<\/title>/.exec(pageCol({ col: c, idx, site: SITE }).html)[1];
  assert.strictEqual(titre(a), 'Col de l\'Ange (1955–1970) dans l\'histoire du Tour de France — ÉtapeForge');
  assert.strictEqual(titre(b), 'Col de l\'Ange (1998) dans l\'histoire du Tour de France — ÉtapeForge');
  assert.strictEqual(titre(COL), 'Col du Soulor dans l\'histoire du Tour de France — ÉtapeForge', 'nom unique : titre inchangé');
  assert.match(pageIndex({ editions: [], cols: idx.cols, site: SITE }).html, /Col de l'Ange<\/a> <span class="meta-line">2 venues, 1955–1970<\/span>/);
  // Données réelles : moins de titres identiques qu'avant (49 relevés par la relecture).
  const reel = colsAvecPremiers(colsIndex());
  const titres = new Map();
  for (const c of reel.cols) { const t = /<title>([^<]*)<\/title>/.exec(pageCol({ col: c, idx: reel, site: SITE }).html)[1]; titres.set(t, (titres.get(t) || 0) + 1); }
  const doubles = [...titres].filter(([, n]) => n > 1);
  assert.ok(doubles.length === 0, `titres encore identiques : ${doubles.map(([t, n]) => `${n}× ${t}`).join(' | ')}`);
});

// --- Story 50.8 : « Le Tour de France à <commune> » -------------------------
const { pageLieu, pagesLieux, villeEtapeDe, communesParLieu, lieuxAvecPage, liensLieux, titreLieu, RAYON_VILLE_KM, PASSAGES_MIN_LIEU } = require('../pipeline/pagesLisibles');
const { passagesIndex } = require('../pipeline/editionPages');
const { communes } = require('../pipeline/textes');

const METZ = ['Metz', 49.1197, 6.1764, 'ville', [[1951, '1', 0, 1], [1964, '4', 291, 0], [2012, '6', 207.5, 1]]];

test('page d\'un lieu : passages du plus récent au plus ancien, liés à l\'étape, réserve dite', () => {
  const { chemin, html } = pageLieu({ id: 'metz', place: METZ, noms: { '2012/6': 'Épernay → Metz' }, annees: [1951, 1964, 2012, 2026], site: SITE });
  assert.strictEqual(chemin, 'partage/lieu-metz.html');
  assert.match(html, /<h1>Le Tour de France à Metz<\/h1>/);
  assert.match(html, /Relevé sur le profil officiel de 3 étapes, de 1951 à 2012, dans 3 éditions transcrites\./);
  assert.match(html, /Ce n'est pas la liste de tous les passages du Tour/);
  assert.match(html, /de 1951 à 2026 \(4 éditions\)/);
  const lignes = [...html.matchAll(/<tr><td>(\d{4})<\/td><td><a href="(edition-\d{4}\.html#etape-[a-z0-9]+)">/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(lignes, [['2012', 'edition-2012.html#etape-6'], ['1964', 'edition-1964.html#etape-4'], ['1951', 'edition-1951.html#etape-1']]);
  assert.match(html, /Épernay → Metz<\/span><\/td><td class="num">207,5<\/td>/);
  assert.match(html, /<td class="num">≈ 291<\/td>/, 'km non imprimé : dit');
  assert.match(html, /href="\.\.\/passages\.html\?q=Metz">Chercher « Metz » parmi tous les lieux relevés</);
  assert.deepStrictEqual(scripts(html), ['type="application/ld+json"']);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  assert.deepStrictEqual(ld.about, { '@type': 'Place', name: 'Metz', geo: { '@type': 'GeoCoordinates', latitude: 49.1197, longitude: 6.1764 } });
  // Un seul passage, une seule édition : accords.
  assert.match(pageLieu({ id: 'x', place: ['X', 1, 2, 'lieu-dit', [[1970, '3', 5, 1]]], site: SITE }).html, /<h1>Le Tour de France : X<\/h1>[^]*Relevé sur le profil officiel de 1 étape, en 1970, dans 1 édition transcrite\. <span class="meta-line">\(lieu-dit\)/);
});

test('lieu hostile : nom, route et identifiant échappés', () => {
  const html = pageLieu({ id: 'x', place: [MECHANT, 1, 2, 'ville', [[1970, '3"><b>', 5, 1], [1971, '1', 2, 1]]], noms: { '1970/3"><b>': MECHANT }, site: SITE }).html;
  assert.deepStrictEqual(scripts(html).filter((t) => t !== 'type="application/ld+json"'), []);
  assert.doesNotMatch(html, /<img\b|<b>/);
  assert.strictEqual((html.match(/<\/script>/g) || []).length, 1);
});

test('lieux avec page : villes et lieux-dits d\'au moins deux passages, jamais un col', () => {
  const idx = { places: [METZ, ['Seul', 1, 2, 'ville', [[1970, '3', 5, 1]]], ['Col X', 1, 2, 'col', [[1970, '3', 5, 1], [1971, '3', 5, 1]]], ['La Croix', 3, 4, 'lieu-dit', [[1970, '3', 5, 1], [1971, '3', 5, 1]]]] };
  const ids = new Map([[idx.places[0], 'metz'], [idx.places[1], 'seul'], [idx.places[2], 'col-x'], [idx.places[3], 'la-croix']]);
  const ls = lieuxAvecPage(idx, ids);
  assert.strictEqual(PASSAGES_MIN_LIEU, 2);
  assert.deepStrictEqual(ls.map((l) => l.id), ['metz', 'la-croix']);
  // Identifiant refusé : pas de page plutôt qu'un chemin douteux.
  assert.deepStrictEqual(lieuxAvecPage(idx, new Map([[idx.places[0], '../x']])), []);
  // La page d'une édition mène à la page du lieu, par l'étape, le libellé et le km.
  const liens = liensLieux(ls);
  assert.strictEqual(liens.get('2012/6/Metz/207.5'), 'metz');
  const page = { ...PAGE, year: 2012, stages: [{ ...PAGE.stages[0], key: '6', points: [{ label: 'Metz', km: 207.5, kind: 'ville' }, { label: 'Metz', km: 3, kind: 'ville' }] }] };
  const html = pageEdition({ page, lieux: liens, site: SITE }).html;
  assert.match(html, /km ≈ 207,5<\/span> <a href="lieu-metz\.html">Metz<\/a>/);
  assert.match(html, /km ≈ 3<\/span> Metz</, 'autre passage du même nom, sans page : pas de lien');
});

test('sommaire des lieux : une entrée, une page par initiale sans accent, homonymes distingués', () => {
  const lieu = (id, nom, lat, lon, a, b, homonymes = []) => ({ id, homonymes, place: [nom, lat, lon, 'ville', [[a, '3', 5, 1], [b, '3', 5, 1]]] });
  const pages = pagesLieux({ site: SITE, lieux: [
    lieu('saint-pierre-48p00-2p00', 'Saint-Pierre', 48, 2, 1990, 1991, [{ id: 'x', lat: 1, lon: 1 }]),
    lieu('saint-pierre-45p12-m0p51', 'Saint-Pierre', 45.1234, -0.5123, 1970, 1971, [{ id: 'x', lat: 1, lon: 1 }]),
    lieu('epinal', 'Épinal', 48.17, 6.45, 1970, 1985), lieu('s-hertogenbosch', '\'s-Hertogenbosch', 51.7, 5.3, 1996, 1997)] });
  assert.deepStrictEqual(pages.map((p) => p.chemin), ['partage/lieux.html', 'partage/lieux-autres.html', 'partage/lieux-e.html', 'partage/lieux-s.html']);
  const [entree, , e, s] = pages.map((p) => p.html);
  for (const f of ['lieux-autres.html', 'lieux-e.html', 'lieux-s.html']) assert.ok(entree.includes(`<a href="${f}">`), f);
  assert.match(e, /<a href="lieu-epinal\.html">Épinal<\/a> <span class="meta-line">2 étapes, 1970–1985<\/span>/);
  assert.match(e, /<b aria-current="page">E<\/b>/);
  assert.match(e, /name="description" content="Un lieu : Épinal, avec/);
  assert.match(s, /content="2 lieux par ordre alphabétique \(premier : Saint-Pierre ; dernier : Saint-Pierre\)/);
  const tete = pagesLieux({ site: SITE, lieux: [lieu('a', 'Aa', 1, 1, 1970, 1971), { ...lieu('b', 'Bb', 1, 1, 1970, 1971), place: ['Bb', 1, 1, 'ville', [[1970, '1', 0, 1], [1971, '1', 0, 1], [1972, '1', 0, 1]]] }] })[0].html;
  assert.ok(tete.indexOf('lieu-b.html') < tete.indexOf('lieu-a.html'), 'le plus relevé d\'abord');
  assert.match(s, /Saint-Pierre<\/a> <span class="meta-line">2 étapes, 1970–1971, 45,12° N 0,51° O<\/span>/);
  assert.match(s, /Saint-Pierre<\/a> <span class="meta-line">2 étapes, 1990–1991, 48,00° N 2,00° E<\/span>/);
});

test('données réelles : chaque lieu a un identifiant unique et chaque passage mène à une ancre d\'étape', () => {
  const idx = passagesIndex();
  const ls = lieuxAvecPage(idx, communes(idx).ids);
  assert.ok(ls.length > 3000, `lieux avec page : ${ls.length}`);
  assert.strictEqual(new Set(ls.map((l) => l.id)).size, ls.length);
  const ancres = new Map(editionIndex().map((e) => [e.year, new Set(editionPage(e.year).stages.map((s) => ancreEtape(s.key)))]));
  let liens = 0;
  for (const l of ls) {
    for (const [annee, etape] of l.place[4]) {
      liens++;
      assert.ok(ancres.get(annee) && ancres.get(annee).has(ancreEtape(etape)), `${l.id} → ${annee}/${etape}`);
    }
  }
  assert.ok(liens > 15000, `passages liés : ${liens}`);
  // Dans l'autre sens : les liens de lieu d'une page d'édition existent tous.
  const ids = new Set(ls.map((l) => l.id));
  const html = pageEdition({ page: editionPage(1978), lieux: liensLieux(ls), site: SITE }).html;
  const vers = [...html.matchAll(/href="lieu-([^"]+)\.html"/g)].map((m) => decodeURIComponent(m[1]));
  assert.ok(vers.length > 100, `liens de lieu en 1978 : ${vers.length}`);
  assert.deepStrictEqual(vers.filter((id) => !ids.has(id)), []);
});

// --- Relecture adverse de 50.8 ----------------------------------------------

test('une ville relevée en plusieurs points proches n\'a qu\'une page ; un homonyme éloigné garde la sienne', () => {
  // 0,05° de latitude ≈ 5,6 km : trois points en chaîne, puis un quatrième à ~110 km.
  const a = ['Bordeaux', 44.84, -0.58, 'ville', [[1951, '1', 0, 1], [1952, '2', 10, 1], [1953, '3', 0, 1]]];
  const b = ['Bordeaux', 44.89, -0.58, 'ville', [[1960, '4', 200, 1]]];
  const c = ['Bordeaux', 44.94, -0.58, 'ville', [[1961, '5', 0, 1]]];
  const loin = ['Bordeaux', 45.84, -0.58, 'ville', [[1970, '1', 5, 1], [1971, '1', 5, 1]]];
  const ids = new Map([[a, 'bordeaux-a'], [b, 'bordeaux-b'], [c, 'bordeaux-c'], [loin, 'bordeaux-loin']]);
  assert.ok(RAYON_VILLE_KM >= 6 && RAYON_VILLE_KM < 11, 'la chaîne a–b–c tient, a–c seuls non');
  // Ordre c, a, loin, b : b relie deux groupes déjà formés.
  const ls = lieuxAvecPage({ places: [c, a, loin, b] }, ids);
  assert.deepStrictEqual(ls.map((l) => [l.id, l.points, l.place[4].length]).sort(), [['bordeaux-a', 3, 5], ['bordeaux-loin', 1, 2]]);
  assert.deepStrictEqual(ls.find((l) => l.id === 'bordeaux-a').homonymes, [{ id: 'bordeaux-loin', lat: 45.84, lon: -0.58 }]);
  const html = pageLieu({ ...ls.find((l) => l.id === 'bordeaux-a'), site: SITE }).html;
  assert.match(html, /<h1>Le Tour de France à Bordeaux \(44,84° N 0,58° O\)<\/h1>/, 'titre distinct de l\'homonyme');
  assert.match(html, /3 points relevés pour ce lieu, chacun à moins de \d+ km d'un autre/);
  assert.match(html, /Autres lieux du même nom : <a href="lieu-bordeaux-loin\.html">45,84° N 0,58° O<\/a>/);
  // Un lieu-dit n'est jamais réuni : deux carrefours de même nom restent deux lieux.
  const x = ['Le Carrefour', 44.84, -0.58, 'lieu-dit', [[1951, '1', 0, 1], [1952, '2', 10, 1]]];
  const y = ['Le Carrefour', 44.86, -0.58, 'lieu-dit', [[1951, '3', 0, 1], [1952, '4', 10, 1]]];
  assert.strictEqual(lieuxAvecPage({ places: [x, y] }, new Map([[x, 'x'], [y, 'y']])).length, 2);
  // Un lieu-dit rejoint la ville de même nom, même loin d'un kilomètre ou deux (La Plagne).
  const v = ['La Plagne', 45.5, 6.67, 'ville', [[1984, '1', 0, 1], [1987, '2', 10, 1]]];
  const d = ['La Plagne', 45.52, 6.67, 'lieu-dit', [[1995, '3', 0, 1], [2002, '4', 10, 1], [2021, '4', 10, 1]]];
  assert.deepStrictEqual(lieuxAvecPage({ places: [d, v] }, new Map([[v, 'v'], [d, 'd']])).map((l) => [l.id, l.place[3], l.place[4].length]), [['d', 'ville', 5]]);
});

test('seuil et compte par étape : un circuit ou un départ-arrivée ne fait pas deux étapes', () => {
  const circuit = ['Metz', 49.1, 6.1, 'ville', [[1999, '8', 0, 1], [1999, '8', 56.5, 1]]];
  assert.deepStrictEqual(lieuxAvecPage({ places: [circuit] }, new Map([[circuit, 'metz']])), []);
  const deux = ['Metz', 49.1, 6.1, 'ville', [[1999, '8', 0, 1], [1999, '8', 56.5, 1], [2002, '3', 0, 1]]];
  const html = pageLieu({ id: 'metz', place: deux, site: SITE }).html;
  assert.match(html, /Relevé sur le profil officiel de 2 étapes, de 1999 à 2002, dans 2 éditions transcrites\./);
  assert.strictEqual((html.match(/<tr><td>1999<\/td>/g) || []).length, 2, 'les deux points restent listés');
  assert.match(html, /Une ligne par point relevé/);
  assert.match(pagesLieux({ lieux: [{ id: 'metz', place: deux }], site: SITE })[1].html, />2 étapes, 1999–2002</);
});

test('titre d\'un lieu : « au », « aux », et pas de phrase pour un lieu-dit ou un libellé annoté', () => {
  assert.strictEqual(titreLieu('Le Mans', 'ville'), 'Le Tour de France au Mans');
  assert.strictEqual(titreLieu('Les Sables-d\'Olonne', 'ville'), 'Le Tour de France aux Sables-d\'Olonne');
  assert.strictEqual(titreLieu('La Rochelle', 'ville'), 'Le Tour de France à La Rochelle');
  assert.strictEqual(titreLieu('L\'Isle-Jourdain', 'ville'), 'Le Tour de France à L\'Isle-Jourdain');
  assert.strictEqual(titreLieu('Lessay', 'ville'), 'Le Tour de France à Lessay');
  assert.strictEqual(titreLieu('Autodrome (Albi)', 'ville'), 'Le Tour de France : Autodrome (Albi)');
  assert.strictEqual(titreLieu('Carrefour N 41-N 16', 'ville'), 'Le Tour de France : Carrefour N 41-N 16');
  assert.strictEqual(titreLieu('Le Pont', 'lieu-dit'), 'Le Tour de France : Le Pont');
  assert.strictEqual(titreLieu('Station des Rousses', 'ville'), 'Le Tour de France : Station des Rousses');
  assert.strictEqual(titreLieu('Pas de la Case', 'ville'), 'Le Tour de France : Pas de la Case');
  assert.strictEqual(titreLieu('Champs-Élysées', 'ville'), 'Le Tour de France : Champs-Élysées');
  assert.strictEqual(titreLieu('Futuroscope', 'ville'), 'Le Tour de France : Futuroscope');
  assert.strictEqual(titreLieu('Château-Thierry', 'ville'), 'Le Tour de France à Château-Thierry');
  assert.strictEqual(titreLieu('Pontarlier', 'ville'), 'Le Tour de France à Pontarlier');
});

test('texte de commune repris avec sa mention ; texte et sommaire hostiles échappés', () => {
  const html = pageLieu({ id: 'metz', place: METZ, recit: { text: 'Metz reçoit le Tour.\n\n' + MECHANT, model: 'modele-x' }, site: SITE }).html;
  assert.match(html, /<h2>Le Tour à Metz<\/h2>\s*<p>Metz reçoit le Tour\.<\/p>/);
  assert.match(html, /<p class="meta-line">Rédigé avec de l'IA<\/p>/);
  assert.deepStrictEqual(scripts(html), ['type="application/ld+json"']);
  assert.doesNotMatch(html, /<img\b/);
  assert.doesNotMatch(pageLieu({ id: 'metz', place: METZ, recit: { text: '  ' }, site: SITE }).html, /class="recit"/);
  const mans = { id: 'le-mans', place: ['Le Mans', ...METZ.slice(1)], recit: { text: 'Texte.', model: 'm' }, site: SITE };
  assert.match(pageLieu(mans).html, /<h2>Le Tour au Mans<\/h2>/);
  // Page qui réunit plusieurs points : les faits du texte n'en couvrent qu'un.
  assert.doesNotMatch(pageLieu({ ...mans, points: 2 }).html, /class="recit"/);
  for (const { html: som } of pagesLieux({ lieux: [{ id: 'x', place: [MECHANT, 1, 2, 'ville', [[1970, '3', 5, 1], [1971, '1', 2, 1]]] }], site: SITE })) {
    assert.deepStrictEqual(scripts(som), []);
    assert.doesNotMatch(som, /<img\b/);
  }
  const autre = pageLieu({ id: 'metz', place: METZ, graphies: [MECHANT], ville: { id: '"><b>', accueils: MECHANT, etapes: [{ annee: MECHANT }], departs: 1, arrivees: 1 }, site: SITE }).html;
  assert.deepStrictEqual(scripts(autre), ['type="application/ld+json"']);
  assert.doesNotMatch(autre, /<img\b|"><b>"/);
});

test('données réelles : aucun titre de lieu en double, aucune ville éclatée', () => {
  const idx = passagesIndex();
  const ls = lieuxAvecPage(idx, communes(idx).ids);
  const titres = new Map();
  for (const l of ls) {
    const t = /<title>(.*?)<\/title>/.exec(pageLieu({ ...l, site: SITE }).html)[1];
    titres.set(t, (titres.get(t) || 0) + 1);
    assert.doesNotMatch(t, / à Les? (?!—)/, t); // « Les », commune du Val d'Aran : « à Les » est juste
  }
  assert.deepStrictEqual([...titres].filter(([, n]) => n > 1), []);
  assert.ok(ls.filter((l) => l.points > 1).length > 100, 'des villes réunies');
  const bordeaux = ls.filter((l) => l.place[0] === 'Bordeaux');
  assert.strictEqual(bordeaux.length, 1, 'Bordeaux : une seule page');
  assert.ok(bordeaux[0].place[4].length > 50);
});

// --- Revue des personas (27/12) : une page par lieu, quelle que soit la graphie

test('graphies d\'un même lieu : une page, les autres noms cités, les liens d\'édition suivent', () => {
  const a = ['Le Bourg-d\'Oisans', 45.055, 6.03, 'ville', [[1952, '10', 5, 1], [1966, '1', 5, 1]]];
  const b = ['Bourg d\'Oisans', 45.056, 6.031, 'ville', [[1970, '2', 7, 1]]];
  const c = ['Le Bourg-d\'Oisans (1er passage)', 45.055, 6.03, 'lieu-dit', [[1988, '12', 9, 1]]];
  const ls = lieuxAvecPage({ places: [b, c, a] }, new Map([[a, 'le-bourg'], [b, 'bourg'], [c, 'premier']]));
  assert.strictEqual(ls.length, 1);
  assert.deepStrictEqual([ls[0].id, ls[0].place[0], ls[0].points, ls[0].graphies], ['le-bourg', 'Le Bourg-d\'Oisans', 3, ['Bourg d\'Oisans']]);
  assert.match(pageLieu({ ...ls[0], site: SITE }).html, /<h1>Le Tour de France au Bourg-d'Oisans<\/h1>[^]*Aussi imprimé : Bourg d'Oisans\./);
  const liens = liensLieux(ls);
  assert.strictEqual(liens.get('1970/2/Bourg d\'Oisans/7'), 'le-bourg');
  assert.strictEqual(liens.get('1988/12/Le Bourg-d\'Oisans (1er passage)/9'), 'le-bourg');
  // Un nom qui en contient un autre reste un autre lieu.
  const x = ['Valence', 44.93, 4.89, 'ville', a[4]];
  const y = ['Bourg-lès-Valence', 44.95, 4.89, 'ville', a[4]];
  assert.strictEqual(lieuxAvecPage({ places: [x, y] }, new Map([[x, 'x'], [y, 'y']])).length, 2);
});

test('ville-étape rapprochée par un de ses noms et par la position ; jamais un homonyme ni une fiche ambiguë', () => {
  const pau = { id: 'pau-64', nom: 'Pau', noms: ['Pau', 'Pau-Ville'], lat: 43.29, lon: -0.37, ambigu: false, accueils: 77, departs: 69, arrivees: 1, premiere: 1930, derniere: 2028,
    etapes: [{ annee: 1930 }, { annee: 2026 }, { annee: 1925, femmes: true }, { annee: 2028, femmes: true }] };
  const place = ['Pau', 43.3, -0.36, 'ville', [[1952, '1', 0, 1], [1953, '1', 0, 1]]];
  assert.strictEqual(villeEtapeDe(place, [pau]), pau);
  assert.strictEqual(villeEtapeDe(['Pau-Ville', ...place.slice(1)], [pau]), pau, 'par un autre de ses noms');
  assert.strictEqual(villeEtapeDe(['Hautacam', 43.3, -0.36, 'lieu-dit', []], [{ ...pau, nom: 'Hautacam', noms: [] }]).id, 'pau-64', 'une station relevée comme lieu-dit');
  assert.strictEqual(villeEtapeDe(place, [{ ...pau, lat: 48 }]), null);
  assert.strictEqual(villeEtapeDe(place, [{ ...pau, ambigu: true }]), null);
  assert.strictEqual(villeEtapeDe(place, [pau, { ...pau, id: 'pau-2' }]), null, 'deux candidates : aucune');
  assert.strictEqual(villeEtapeDe(place, null), null);
  // Années du seul Tour masculin, comme les comptes.
  const page = (v) => pageLieu({ id: 'pau', place, ville: v, site: SITE }).html;
  assert.match(page(pau), /<b>77 accueils<\/b> du Tour masculin, de 1930 à 2026 \(69 départs, 1 arrivée\)/);
  assert.match(page(pau), /href="\.\.\/villes\.html\?id=pau-64"/);
  assert.match(page({ ...pau, accueils: 1, etapes: [{ annee: 1930 }] }), /<b>1 accueil<\/b> du Tour masculin, en 1930 /);
  assert.doesNotMatch(page({ ...pau, accueils: 0 }), /Ville-étape/, 'Tour Femmes seulement');
});

test('noms d\'une même ville-étape réunis ; alias ; un lieu-dit rejoint sans relier', () => {
  const ps = (a) => [[a, '1', 0, 1], [a + 1, '1', 0, 1]];
  const ids = (...l) => new Map(l.map((p, i) => [p, `l${i}`]));
  const luchon = ['Luchon', 42.79, 0.59, 'ville', ps(1960)];
  const bagneres = ['Bagnères-de-Luchon', 42.79, 0.59, 'ville', [...ps(1951), [1955, '1', 0, 1]]];
  const fiche = { id: 'luchon-31', nom: 'Luchon', noms: ['Luchon', 'Bagnères-de-Luchon'], lat: 42.79, lon: 0.59, ambigu: false, accueils: 58, etapes: [] };
  assert.strictEqual(lieuxAvecPage({ places: [luchon, bagneres] }, ids(luchon, bagneres)).length, 2, 'sans fiche : rien ne les rapproche');
  const [un, ...reste] = lieuxAvecPage({ places: [luchon, bagneres] }, ids(luchon, bagneres), [fiche]);
  assert.deepStrictEqual([un.place[0], un.graphies, reste.length], ['Bagnères-de-Luchon', ['Luchon'], 0]);
  const c1 = ['Champs-Élysées', 48.87, 2.3, 'lieu-dit', ps(1980)];
  const c2 = ['Paris Champs-Élysées', 48.87, 2.3, 'ville', ps(1990)];
  assert.strictEqual(lieuxAvecPage({ places: [c1, c2] }, ids(c1, c2)).length, 1);
  // Deux villes de même nom à ~11 km, un lieu-dit entre les deux : il n'en fait pas une.
  const v1 = ['Arcizac', 43.0, 0, 'ville', ps(1960)];
  const v2 = ['Arcizac', 43.1, 0, 'ville', ps(1970)];
  const milieu = ['Arcizac', 43.05, 0, 'lieu-dit', ps(1980)];
  for (const places of [[v1, v2, milieu], [milieu, v1, v2]]) assert.strictEqual(lieuxAvecPage({ places }, ids(v1, v2, milieu)).length, 2);
  // Deux lieux-dits à ~0,5 km, graphies différentes : le même.
  const d1 = ['Moulin-Neuf', 43.0, 0, 'lieu-dit', ps(1960)];
  const d2 = ['Moulin Neuf', 43.005, 0, 'lieu-dit', ps(1970)];
  assert.strictEqual(lieuxAvecPage({ places: [d1, d2] }, ids(d1, d2)).length, 1);
});

test('données réelles : Bourg-d\'Oisans, Alpe d\'Huez, Nice et La Plagne ont une seule page ; aucun passage perdu', () => {
  const idx = passagesIndex();
  const ids = communes(idx).ids;
  const villes = require('../pipeline/villesEtapes').villesEtapes().villes;
  const ls = lieuxAvecPage(idx, ids, villes);
  // Une fiche de ville-étape ne sert qu'une page.
  const fiches = ls.map((l) => villeEtapeDe(l.place, villes)).filter(Boolean).map((v) => v.id);
  assert.ok(fiches.length > 500);
  assert.strictEqual(new Set(fiches).size, fiches.length);
  for (const re of [/^(Paris[ ,(]*)?Champs-Élysées/, /Luchon$/, /^Brive(-la|$)/, /^Antibes/, /Bourg.d.Oisans/, /Alpe d.Huez/, /^Nice( |$)/, /^La Plagne/]) {
    assert.strictEqual(ls.filter((l) => re.test(l.place[0])).length, 1, String(re));
  }
  for (const l of ls) assert.strictEqual(l.sources.reduce((n, [, ps]) => n + ps.length, 0), l.place[4].length, l.id);
  // Un point de l'index n'entre que dans une page.
  const vus = ls.flatMap((l) => l.sources.map(([, ps]) => ps));
  assert.strictEqual(new Set(vus).size, vus.length);
  const geneve = ls.find((l) => l.place[0] === 'Genève');
  assert.match(pageLieu({ ...geneve, ville: villeEtapeDe(geneve.place, villes), site: SITE }).html, /du Tour masculin, de 1913 à 1990 /, '2026 : Tour Femmes');
});

test('« premières » lues sur leur étape, ou sur l\'édition sans étape connue ; pas ailleurs (story 50.12)', () => {
  const e = (plus) => ({ annee: 1978, etape: '1', titre: 'Titre un', texte: 'Phrase un.', source: 'https://fr.wikipedia.org/wiki/X', ...plus });
  const page = editionPage(1978);
  const cle = page.stages[2].key;
  const html = pageEdition({ page, site: SITE, premieres: [e({ etape: cle }), e({ etape: null, titre: 'Titre deux' }), e({ etape: '99', titre: 'Titre trois' }), e({ annee: 1979, titre: 'Titre quatre' }), e({ etape: cle, titre: MECHANT, texte: MECHANT })] }).html;
  const etape = html.slice(html.indexOf(`id="${ancreEtape(cle)}"`));
  assert.match(etape.slice(0, etape.indexOf('</section>')), /<strong>Première :<\/strong> Titre un\. Phrase un\. <a href="https:\/\/fr\.wikipedia\.org\/wiki\/X">Source<\/a>/);
  const tete = html.slice(0, html.indexOf('<h2>Les étapes'));
  assert.match(tete, /Titre deux/);
  assert.match(tete, /Titre trois/, 'étape absente de la page : dite pour l\'édition');
  assert.doesNotMatch(tete, /Titre un\b/);
  assert.doesNotMatch(html, /Titre quatre/);
  assert.doesNotMatch(html, /<img\b/);
  // Données réelles : chaque première d'une édition transcrite est lue une fois.
  const { premieres } = require('../pipeline/premieres');
  const annees = new Set(editionIndex().map((x) => x.year));
  const { entrees } = premieres();
  const ici = entrees.filter((x) => annees.has(x.annee));
  assert.ok(ici.length >= 6);
  for (const x of ici) {
    const h = pageEdition({ page: editionPage(x.annee), premieres: entrees, site: SITE }).html;
    assert.strictEqual(h.split(x.source).length - 1 >= 1, true, x.id);
    assert.strictEqual((h.match(/class="premiere"/g) || []).length, entrees.filter((y) => y.annee === x.annee).length, x.id);
  }
});

test('route calculée : les étapes que le profil n\'imprime pas, dites reconstituées ; rien pour un homonyme (story 50.15)', () => {
  const traversees = { etapes: ['1962/11', '1970/2', '1971/3', '1972/4b'], communes: [
    ['64445', 'Pau', 43.3, -0.36, [0, 1, 2], [3]], ['01001', 'Pau', 46, 5, [1]], ['02002', 'Deux', 45, 1, [1]], ['02003', 'Deux', 45.01, 1, [1]], ['03003', 'Rien', 44, 1, []]] };
  const place = ['Pau', 43.3, -0.36, 'ville', [[1970, '2', 0, 1], [1975, '1', 0, 1]]];
  const idx = { places: [place, ['Pau (circuit)', 43.31, -0.36, 'ville', [[1962, '11', 9, 1]]], ['Pauillac', 43.3, -0.36, 'ville', [[1971, '3', 1, 1]]]] };
  const de = communesParLieu(traversees, idx);
  const page = (commune, pl = place) => pageLieu({ id: 'pau', place: pl, noms: { '1971/3': MECHANT }, commune, traversees, site: SITE }).html;
  const h = page(de({ place }));
  const bloc = h.slice(h.indexOf('Aussi traversé'));
  assert.match(bloc, /<p>1 étape dont la route passe dans la commune \(Pau\) :<\/p>/);
  assert.doesNotMatch(bloc, /position non établie/);
  assert.match(bloc, /href="edition-1971\.html#etape-3">1971, étape 3</);
  assert.doesNotMatch(bloc, /1962, étape 11|1970, étape 2/, 'déjà au tableau, ou imprimée sous un autre libellé');
  assert.match(bloc, /Peut-être aussi, par un tronçon incertain : <a href="edition-1972\.html#etape-4b">/);
  assert.match(bloc, /une reconstitution, pas une preuve\..* Étapes tracées à ce jour : 4 \(1962, 1970 à 1972\)\./);
  // Imprimé mais jamais placé : l'index l'écarte, la page le dit.
  const towns = [{ label: 'Pau', kind: 'ville', lat: null, lon: null }];
  const h2 = page(communesParLieu(traversees, idx, { 1971: { stages: { 3: { towns } } }, 1972: { stages: { '4b': { towns: [{ ...towns[0], kind: 'col' }] } } } })({ place }));
  assert.match(h2, /1971, étape 3<\/a>.*\(imprimé sur le profil, position non établie\)/);
  assert.strictEqual(h2.split('position non établie').length, 2, 'le col du même nom ne compte pas');
  const avec = (y, k, town) => page(communesParLieu(traversees, idx, { [y]: { stages: { [k]: { towns: [{ ...towns[0], ...town }] } } } })({ place }));
  assert.doesNotMatch(avec(1971, '3', { lat: 46, lon: 5 }), /position non établie/, 'un homonyme placé ailleurs ne compte pas');
  assert.match(avec(1971, '3', { label: 'Pau (centre)' }), /1971, étape 3<\/a>.*position non établie/);
  assert.match(avec(1972, '4b', {}), /1972, étape 4b<\/a>[^<]*<span class="meta-line">\(imprimé sur le profil/, 'tronçon incertain');
  // Édition sans profil (itinéraire d'un site tiers) : pas « imprimé sur le profil ».
  const sans = { etapes: ['1948/3'], communes: [['64445', 'Pau', 43.3, -0.36, [0], []]] };
  const hs = pageLieu({ id: 'pau', place, noms: {}, site: SITE, traversees: sans,
    commune: communesParLieu(sans, idx, { 1948: { stages: { 3: { towns } } } })({ place }) }).html;
  assert.match(hs, /1948, étape 3<\/a>.*\(cité par l'itinéraire publié, position non établie\)/);
  assert.doesNotMatch(hs.slice(hs.indexOf('<h2>')), /imprimé sur le profil/);
  // Années : un trou d'un an se voit, une année en double ne compte qu'une fois.
  const trous = pageLieu({ id: 'pau', place, noms: {}, commune: { ligne: ['64445', 'Pau', 43.3, -0.36, [1]] }, site: SITE,
    traversees: { etapes: ['1960/1', '1960/2', '1961/1', '1963/1'], communes: [] } }).html;
  assert.match(trous, /Étapes tracées à ce jour : 4 \(1960 à 1961, 1963\)\./);
  // Seulement un tronçon incertain : titre au conditionnel.
  const h3 = page(de({ place }), [...place.slice(0, 4), [[1970, '2', 0, 1], [1971, '3', 0, 1]]]);
  assert.match(h3, /<h2>Peut-être aussi traversé, d'après la route calculée<\/h2>/);
  assert.doesNotMatch(h3, /passe dans la commune/);
  assert.doesNotMatch(h, /<img\b/);
  assert.strictEqual(de({ place: ['Pau', 43.3, -0.36, 'lieu-dit', []] }), null);
  assert.strictEqual(de({ place: ['Pau', 48, 2, 'ville', []] }), null, 'homonyme éloigné');
  assert.strictEqual(de({ place: ['Deux', 45, 1, 'ville', []] }), null, 'deux candidates');
  assert.doesNotMatch(page(de({ place: ['Rien', 44, 1, 'ville', []] })), /route calculée/);
  assert.doesNotMatch(page(null), /route calculée/);
  assert.strictEqual(communesParLieu({ etapes: [], communes: [] })({ place }), null, 'sans données');
});

test('cols homonymes de la même année : l\'étape dans le titre, la description et le sommaire (#1109)', () => {
  const cols = colsIndex().cols;
  const idx = { ...colsIndex(), cols };
  for (const [nom, annee, etapes] of [['Côte de Mane', 2008, ['14', '9']], ['Côte du Moulin', 1982, ['10', '12']]]) {
    const deux = cols.filter((c) => c.name === nom && c.passages.length === 1 && c.passages[0].year === annee);
    assert.deepStrictEqual(deux.map((c) => c.passages[0].stage).sort(), etapes);
    const sommaire = pageIndex({ editions: [], cols, site: SITE }).html;
    for (const c of deux) {
      const e = c.passages[0].stage;
      const { html } = pageCol({ col: c, idx, site: SITE });
      assert.ok(html.includes(`<title>${nom} (${annee}, étape ${e}) dans`), html.slice(0, 400));
      assert.ok(html.includes(`1 passage relevé comme côte en ${annee} (étape ${e}),`));
      assert.ok(sommaire.includes(`1 venue, ${annee}, étape ${e}</span>`));
    }
  }
});

test('altitude d\'un col : référentiel s\'il est proche d\'une valeur imprimée, sinon la plus récente (#1109)', () => {
  const idx = colsAvecPremiers(colsIndex());
  const page = (id) => pageCol({ col: idx.cols.find((c) => c.id === id), idx, site: SITE }).html;
  const elevation = (h) => Number(/"elevation":(\d+)/.exec(h)[1]);
  const galibier = page('col-galibier');
  assert.strictEqual(elevation(galibier), 2642);
  assert.match(galibier, /Altitude imprimée sur les profils : 2642 m, 2556 m, 2645 m/, 'les autres restent affichées');
  // Le référentiel l'emporte (Iseran, 2764 m) et la page le dit.
  assert.strictEqual(elevation(page('col-iseran')), 2764);
  assert.match(page('col-iseran'), /Altitude : 2764 m \(référentiel des cols\)\. Altitude imprimée sur les profils : 2770 m/);
  // Homonyme (Madeleine, 1993 m) et sommet (Bonette, 2860 m) écartés.
  assert.strictEqual(elevation(page('col-madeleine-452-52')), 493);
  assert.strictEqual(elevation(page('cime-bonette')), 2802);
  // Sans référentiel : la dernière imprimée.
  assert.strictEqual(elevation(page('col-saxel')), 944);
});

test('le sommaire des lieux et le README disent quelles éditions n\'ont pas de profil (33.47)', () => {
  const EFc = require('../frontend/common');
  const annees = EFc.listeAnnees(EFc.ANNEES_ITINERAIRE);
  const place = ['Pau', 43.3, -0.36, 'ville', [[1970, '2', 0, 1], [1975, '1', 0, 1]]];
  const [sommaire] = pagesLieux({ lieux: [{ id: 'pau', place, homonymes: [] }], site: SITE });
  assert.ok(sommaire.html.includes(`en ${annees} : sur un itinéraire publié par un site tiers`), 'sommaire des lieux');
  const readme = require('fs').readFileSync(require('path').join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes(`${annees} : depuis un itinéraire publié par un site tiers`), 'README');
});
