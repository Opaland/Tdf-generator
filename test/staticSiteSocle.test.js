'use strict';
// Story 41.5 (issue #623) : socle du site statique public. L'éditeur reste
// un outil local (décision 41.2) : ses pages et celles du compte, des traces
// et du diagnostic ne sont pas publiées, et rien n'y renvoie. La construction
// se fait sans réseau : un module chargé avant build-site.js fait échouer
// tout appel (http, https, net, tls, dns, fetch). Construction dans son
// propre processus (CLAUDE.md règle 4).
const os = require('os');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { liensInternes } = require('./helpers/liensInternes');

const ROOT = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-site-socle-'));
const DIST = path.join(dir, 'dist');
const GUARD = path.join(dir, 'garde-reseau.js');
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const PRIVATE_PAGES = ['editeur.html', 'traces.html', 'login.html', 'diag.html'];
const PRIVATE_SCRIPTS = ['editor.js', 'traces.js', 'login.js', 'diag.js', 'onboarding.js', 'decris.js'];

before(() => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1', ETAPEFORGE_DIST_DIR: DIST };
  const setup = `
    const { importTrackAsStage } = require(${JSON.stringify(path.join(ROOT, 'pipeline/importTrack'))});
    const { getDb } = require(${JSON.stringify(path.join(ROOT, 'backend/db'))});
    (async () => {
      const pts = [];
      for (let i = 0; i <= 60; i++) pts.push({ lat: 45.3 + i * 0.001, lon: 5.7, ele: 300 + i });
      const id = await importTrackAsStage(pts, { name: 'Trace socle' });
      const db = getDb();
      const ed = db.prepare("INSERT INTO editions (name, is_custom) VALUES ('Perso', 1)").run().lastInsertRowid;
      db.prepare('UPDATE stages SET edition_id = ?, stage_order = 1 WHERE id = ?').run(ed, id);
      // Côte du catalogue (issue #705) : profil lu à part, pas dans l'index.
      db.prepare("INSERT INTO climbs (stage_id, name, category, score, start_km, end_km, length_km, start_ele_m, summit_ele_m, avg_gradient, max_gradient, km_blocks) VALUES (?, 'Côte socle', '4', 9, 1, 3, 2, 310, 350, 2, 3, ?)")
        .run(id, JSON.stringify([{ fromKm: 1, toKm: 2, gradient: 2, ele0: 310, ele1: 330 }, { fromKm: 2, toKm: 3, gradient: 2, ele0: 330, ele1: 350 }]));
      // Étape historique curée qui a un récit vérifié (1978/2, #671).
      const { stageDate } = require(${JSON.stringify(path.join(ROOT, 'pipeline/recits'))});
      const id2 = await importTrackAsStage(pts, { name: 'Bruxelles → Saint-Amand-les-Eaux' });
      const ed78 = db.prepare("INSERT INTO editions (name, year, category, source, is_custom) VALUES ('Tour 1978', 1978, 'hommes', ?, 0)").run(JSON.stringify({ wikipedia: 'test' })).lastInsertRowid;
      db.prepare("UPDATE stages SET edition_id = ?, stage_order = 2, date = ?, source = '{}' WHERE id = ?").run(ed78, stageDate(1978, '2'), id2);
      // Un point de passage curé : l'étape compte comme « sourcée » (issue #915).
      db.prepare("INSERT INTO waypoints (stage_id, idx, label, kind, lat, lon, source) VALUES (?, 0, 'Bruxelles', 'start', 45.3, 5.7, 'parcours curé')").run(id2);
    })().catch((e) => { console.error(e); process.exit(1); });`;
  execFileSync(process.execPath, ['-e', setup], { env, stdio: 'pipe' });
  fs.writeFileSync(GUARD, `
    const deny = (name) => () => { throw new Error('appel réseau interdit pendant la construction : ' + name); };
    for (const m of ['http', 'https']) { const mod = require(m); mod.request = deny(m + '.request'); mod.get = deny(m + '.get'); }
    const net = require('net');
    net.connect = deny('net.connect'); net.createConnection = deny('net.createConnection');
    net.Socket.prototype.connect = deny('net.Socket#connect');
    require('tls').connect = deny('tls.connect');
    const dns = require('dns');
    for (const k of ['lookup', 'resolve', 'resolve4', 'resolve6']) { dns[k] = deny('dns.' + k); dns.promises[k] = deny('dns.promises.' + k); }
    globalThis.fetch = deny('fetch');
  `);
  execFileSync(process.execPath, ['--require', GUARD, path.join(ROOT, 'scripts/build-site.js')], { env, stdio: 'pipe', timeout: 120000 });
});

// Relecture adverse : une connexion par net.Socket ou une résolution par
// dns.promises passaient la première version de la garde. Code de sortie 42
// seulement si la garde elle-même refuse l'appel : un échec réseau ordinaire
// (port fermé, DNS absent) ne compte pas.
test('la garde réseau fait bien échouer chaque type d’appel', () => {
  for (const call of [
    "require('https').get('https://example.org').on('error', () => {})",
    "require('http').request('http://example.org').on('error', () => {})",
    "new (require('net').Socket)().on('error', () => {}).connect(1, '127.0.0.1')",
    "require('tls').connect(443, 'example.org').on('error', () => {})",
    "require('dns').promises.lookup('example.org').catch(() => {})",
    "require('dns').lookup('example.org', () => {})",
    "fetch('https://example.org').catch(() => {})",
  ]) {
    const code = `try { ${call}; } catch (e) { if (/appel réseau interdit/.test(e.message)) process.exit(42); throw e; } setTimeout(() => process.exit(0), 300);`;
    let status = 0;
    try { execFileSync(process.execPath, ['--require', GUARD, '-e', code], { stdio: 'pipe', timeout: 20000 }); } catch (e) { status = e.status; }
    assert.strictEqual(status, 42, call);
  }
});

test('npm run build:site lance la construction du site', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.scripts['build:site'], 'node scripts/build-site.js');
  assert.match(fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8'), /run: npm run build:site/);
});

test('l’éditeur, les traces, la connexion et le diagnostic ne sont pas publiés', () => {
  for (const f of [...PRIVATE_PAGES, ...PRIVATE_SCRIPTS]) assert.ok(!fs.existsSync(path.join(DIST, f)), `${f} publié`);
  for (const f of ['index.html', 'stage.html', 'tour.html', 'cols.html', 'compare.html', 'archives.html', 'common.js']) {
    assert.ok(fs.existsSync(path.join(DIST, f)), `${f} manquant`);
  }
});

test('aucune page publiée ne renvoie à une page non publiée', () => {
  const re = new RegExp(`(href|src)="(\\.?/)?(${[...PRIVATE_PAGES, ...PRIVATE_SCRIPTS].join('|').replace(/\./g, '\\.')})`);
  for (const f of fs.readdirSync(DIST).filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(DIST, f), 'utf8');
    assert.doesNotMatch(html, re, `${f} renvoie à une page non publiée`);
  }
});

test('navigation publique : cinq entrées par tâche, ni éditeur ni traces (issue #693)', () => {
  const EF = require('../frontend/common.js');
  const local = EF.navLinks(false);
  assert.deepStrictEqual(local.filter((l) => l.outil).map((l) => l.nav), ['editeur', 'traces'], 'outils locaux groupés en tête');
  const pub = EF.navLinks(true);
  assert.deepStrictEqual(pub.map((l) => l.label), ['Éditions', 'Cols', 'Chez moi', 'Explorer', 'Méthode']);
  assert.ok(pub.every((l) => !l.outil));
  assert.deepStrictEqual(local.filter((l) => !l.outil), pub, 'mêmes entrées publiques en local');
  // Chaque entrée publique mène à une page publiée.
  for (const l of pub) assert.ok(fs.existsSync(path.join(DIST, l.href.slice(1))), `${l.href} publié`);
});

test('navigation : chaque page publiée marque une entrée du menu, les pages regroupées marquent « Explorer »', () => {
  const EF = require('../frontend/common.js');
  const entrees = new Set(EF.navLinks(true).map((l) => l.nav));
  for (const f of fs.readdirSync(DIST).filter((x) => x.endsWith('.js'))) {
    const m = fs.readFileSync(path.join(DIST, f), 'utf8').match(/EF\.initChrome\('([^']*)'\)/);
    if (!m || m[1] === 'accueil') continue;
    assert.ok(entrees.has(EF.navActive(m[1], true)), `${f} : « ${m[1]} » ne marque aucune entrée`);
  }
  assert.strictEqual(EF.navActive('archives', true), 'explorer');
  assert.strictEqual(EF.navActive('editeur', true), 'explorer', 'fiche d’étape publique : tracé reconstitué');
  assert.strictEqual(EF.navActive('editeur', false), 'editeur');
  // La page « Explorer » mène à chaque page qu'elle regroupe.
  const explorer = fs.readFileSync(path.join(DIST, 'explorer.html'), 'utf8');
  for (const p of EF.NAV_EXPLORER) {
    assert.match(explorer, new RegExp(`href="${p}\\.html"`), `explorer.html sans lien vers ${p}.html`);
  }
});

test('logo : lien vers l’accueil, sur les pages comme sur la page 404', () => {
  const common = fs.readFileSync(path.join(DIST, 'common.js'), 'utf8');
  assert.match(common, /<a class="logo" href="\$\{window\.EF_STATIC \? 'index\.html' : '\/'\}"/);
  assert.match(fs.readFileSync(path.join(DIST, '404.html'), 'utf8'), /<a class="logo" href="index\.html"/);
  // 404 sans script : en-tête dont les liens restent visibles sur téléphone.
  assert.match(fs.readFileSync(path.join(DIST, '404.html'), 'utf8'), /<header class="topbar sans-script">/);
  const css = fs.readFileSync(path.join(DIST, 'style.css'), 'utf8');
  assert.match(css, /header\.topbar\.sans-script nav \{ display: flex; flex-wrap: wrap;/);
  assert.ok(css.indexOf('header.topbar.sans-script nav {') > css.indexOf('header.topbar nav { display: none; }'), 'règle posée après le masquage sous 720 px');
});

test('data/editions.json : mêmes éditions et mêmes clés que GET /api/editions, étapes sourcées comptées (issue #915)', () => {
  const env = { ...process.env, ETAPEFORGE_DATA_DIR: path.join(dir, 'data'), ETAPEFORGE_OFFLINE: '1' };
  const api = JSON.parse(execFileSync(process.execPath, ['-e', `
    const { getDb } = require(${JSON.stringify(path.join(ROOT, 'backend/db'))});
    const { listEditions } = require(${JSON.stringify(path.join(ROOT, 'backend/routes/editions'))});
    process.stdout.write(JSON.stringify(listEditions(getDb())));`], { env, encoding: 'utf8' }));
  const pub = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'editions.json'), 'utf8'));
  assert.deepStrictEqual(pub, api.filter((e) => e.done_count > 0));
  const e78 = pub.find((e) => e.year === 1978);
  assert.strictEqual(e78.curated_stage_count, 1, 'l’étape au point curé est comptée');
  assert.strictEqual(pub.find((e) => e.name === 'Perso').curated_stage_count, 0);
});

test('pied de page public : mention ASO et sources', () => {
  const EF = require('../frontend/common.js');
  const html = EF.footerHtml({ attributions: 'Wikipédia · IGN · OpenStreetMap' }, true);
  assert.match(html, /site indépendant, non affilié à ASO/i);
  assert.match(html, /Wikipédia · IGN · OpenStreetMap/);
  assert.doesNotMatch(html, /diag\.html/);
  assert.match(EF.footerHtml({ attributions: 'x' }, false), /diag\.html/, 'pied local inchangé');
  assert.match(EF.footerHtml({ attributions: '<b>' }, true), /&lt;b&gt;/, 'attributions échappées');
});

test('mini-site d\'un tour : description, adresse de référence et OpenGraph, une seule fois (story 50.9)', () => {
  const pages = fs.readdirSync(DIST).filter((f) => /^tour-.*\.html$/.test(f));
  assert.ok(pages.length, 'au moins un mini-site');
  for (const f of pages) {
    const tete = fs.readFileSync(path.join(DIST, f), 'utf8').split('</head>')[0];
    const donnees = JSON.parse(fs.readFileSync(path.join(DIST, `data/mapdata-${/-(\d+)\.html$/.exec(f)[1]}.json`), 'utf8'));
    assert.strictEqual(Number(/content="[^"]+ : (\d+) étapes? sur une carte/.exec(tete)[1]), donnees.stages.length, `${f} : nombre d'étapes`);
    for (const re of [/<meta name="description" content="[^"]+ : \d+ étapes? sur une carte, avec tracé, profil d'altitude et côtes détectées\."/g, /<link rel="canonical" href="[^"]+\/tour-[^"]+\.html"/g, /property="og:title"/g, /property="og:url"/g]) {
      assert.strictEqual((tete.match(re) || []).length, 1, `${f} : ${re}`);
    }
  }
});

test('pages d’édition autonomes publiées : mention ASO et sources dans le pied', () => {
  const pages = fs.readdirSync(DIST).filter((f) => /^tour-.*\.html$/.test(f));
  assert.ok(pages.length > 0);
  for (const f of pages) {
    const footer = fs.readFileSync(path.join(DIST, f), 'utf8').match(/<footer>([\s\S]*?)<\/footer>/);
    assert.ok(footer, `${f} : pied absent`);
    assert.match(footer[1], /non affilié à ASO/, f);
    assert.match(footer[1], /Wikipédia/, f);
  }
});

// Story 41.6 (issue #631) : itinéraires curés publiés par édition, lus sans
// réseau dans stage_itineraries.json ; la page et ses données sont servies.
test('itinéraires curés publiés : index et une page par édition', () => {
  const ep = require('../pipeline/editionPages');
  const idx = JSON.parse(fs.readFileSync(path.join(DIST, 'data/itineraries.json'), 'utf8'));
  assert.deepStrictEqual(idx, ep.editionIndex());
  for (const e of idx) assert.ok(fs.existsSync(path.join(DIST, `data/itinerary-${e.year}.json`)), `${e.year} manquant`);
  const p = JSON.parse(fs.readFileSync(path.join(DIST, 'data/itinerary-1965.json'), 'utf8'));
  assert.deepStrictEqual(p, ep.editionPage(1965));
  for (const f of ['edition.html', 'edition.js']) assert.ok(fs.existsSync(path.join(DIST, f)), `${f} manquant`);
  // Story 41.7 : index des lieux de passage et page de recherche.
  const publie = JSON.parse(fs.readFileSync(path.join(DIST, 'data/passages.json'), 'utf8'));
  // Branchements du site construit : premières (50.12), réunion par ville-étape (50.8).
  assert.match(fs.readFileSync(path.join(DIST, 'partage/edition-1951.html'), 'utf8'), /class="premiere"/);
  // Le site est servi sous un sous-chemin : une adresse qui part de la racine
  // du domaine mène hors du site (421 liens de coureurs, 27/12/2026).
  const absolus = fs.readdirSync(path.join(DIST, 'partage'))
    .filter((f) => /\s(?:href|src)="\/(?!\/)/.test(fs.readFileSync(path.join(DIST, 'partage', f), 'utf8')));
  assert.deepStrictEqual(absolus.slice(0, 5), [], `${absolus.length} pages`);
  assert.match(fs.readFileSync(path.join(DIST, 'partage/edition-1964.html'), 'utf8'), /href="\.\.\/coureurs\.html\?id=Q\d+"/);
  const luchon = publie.places.filter((x) => /^(Bagnères-de-)?Luchon$/.test(x[0]) && x[5]);
  assert.ok(luchon.length >= 2);
  assert.strictEqual(new Set(luchon.map((x) => x[5])).size, 1, 'Luchon : une seule page');
  assert.match(fs.readFileSync(path.join(DIST, 'partage/lieu-adast.html'), 'utf8'), /Aussi traversé, d'après la route calculée/, 'story 50.15');
  assert.match(fs.readFileSync(path.join(DIST, 'partage/lieu-monteux.html'), 'utf8'), /1955, étape 11<\/a>.*position non établie/, 'éditions données à communesParLieu');
  // Story 50.10 : 6e colonne, la page à lire du lieu, sur le site seulement.
  const avecPage = publie.places.filter((x) => x.length === 6);
  assert.ok(avecPage.length > 4000, `lieux liés à leur page : ${avecPage.length}`);
  for (const x of avecPage) assert.ok(fs.existsSync(path.join(DIST, `partage/lieu-${x[5]}.html`)), x[5]);
  assert.deepStrictEqual({ ...publie, places: publie.places.map((x) => x.slice(0, 5)) }, ep.passagesIndex());
  for (const f of ['passages.html', 'passages.js']) assert.ok(fs.existsSync(path.join(DIST, f)), `${f} manquant`);
  assert.doesNotMatch(fs.readFileSync(path.join(DIST, 'edition.html'), 'utf8'), /(href|src)="\/(?!\/)/, 'chemin absolu resté dans edition.html');
  // Story 41.8 : fiches de cols et frise.
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(DIST, 'data/cols-history.json'), 'utf8')), require('../pipeline/montees').avecMontees(require('../pipeline/toitDuTour').colsAvecPremiers()));
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(DIST, 'data/communes-traversees.json'), 'utf8')), require('../pipeline/communesTraversees').lire());
  for (const [id, versants] of Object.entries(require('../pipeline/montees').monteesDuDepot())) {
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(DIST, `data/montees-${id}.json`), 'utf8')), { id, versants }, id);
  }
  for (const f of ['col.html', 'col.js']) assert.ok(fs.existsSync(path.join(DIST, f)), `${f} manquant`);
  assert.doesNotMatch(fs.readFileSync(path.join(DIST, 'col.html'), 'utf8'), /(href|src)="\/(?!\/)/, 'chemin absolu resté dans col.html');
  assert.doesNotMatch(fs.readFileSync(path.join(DIST, 'col.js'), 'utf8'), /href="\/col\.html/, 'lien absolu resté dans col.js');
});

// Issue #705 : index des côtes léger, profils par étape lus au dépliage.
test('catalogue des côtes : index sans profils, profils dans un fichier par étape', () => {
  const brut = JSON.parse(fs.readFileSync(path.join(DIST, 'data/climbs.json'), 'utf8'));
  assert.ok(!Array.isArray(brut) && Array.isArray(brut.lignes), 'index en colonnes attendu');
  const EF = require('../frontend/common.js');
  const idx = EF.climbsIndex(brut);
  assert.ok(idx.length >= 1, 'côte du socle absente de l’index');
  assert.ok(!JSON.stringify(brut).includes('km_blocks') && !JSON.stringify(brut).includes('"ele1"'), 'profil resté dans l’index');
  for (const c of idx) {
    assert.deepStrictEqual(Object.keys(c).sort(), ['avg_gradient', 'category', 'edition_id', 'edition_name', 'id', 'length_km', 'max_gradient', 'name', 'score', 'stage_id', 'stage_name', 'summit_ele_m']);
    assert.ok(typeof c.stage_name === 'string' && c.stage_name, 'nom d’étape perdu');
    const prof = JSON.parse(fs.readFileSync(path.join(DIST, `data/climbs-stage-${c.stage_id}.json`), 'utf8'));
    assert.ok(Array.isArray(prof[c.id]), `profil de la côte ${c.id} absent`);
  }
  const socle = idx.find((c) => c.name === 'Côte socle');
  const prof = JSON.parse(fs.readFileSync(path.join(DIST, `data/climbs-stage-${socle.stage_id}.json`), 'utf8'));
  assert.deepStrictEqual(prof[socle.id].map((b) => b.ele1), [330, 350]);
  assert.strictEqual(socle.edition_name, 'Perso');
  // Liste du serveur local : rendue telle quelle ; donnée illisible : vide.
  assert.deepStrictEqual(EF.climbsIndex([{ id: 1 }]), [{ id: 1 }]);
  assert.deepStrictEqual(EF.climbsIndex(null), []);
});

test('mode statique : les routes d’itinéraires lisent les fichiers de data/', async () => {
  const EF = require('../frontend/common.js');
  const asked = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return { ok: true, json: async () => ({}) }; };
  try {
    await EF.staticApi('/api/itineraries');
    await EF.staticApi('/api/itineraries/1965');
    await EF.staticApi('/api/passages');
    await EF.staticApi('/api/cols-history');
    await EF.staticApi('/api/climbs/stage/12');
  } finally { globalThis.fetch = realFetch; }
  assert.deepStrictEqual(asked, ['data/itineraries.json', 'data/itinerary-1965.json', 'data/passages.json', 'data/cols-history.json', 'data/climbs-stage-12.json']);
});

test('récits : le récit vérifié d’une étape curée est publié à part, et seulement pour elle (#671)', () => {
  const { currentNarrative } = require('../pipeline/recits');
  const attendu = currentNarrative(1978, '2');
  assert.ok(attendu && attendu.text, 'récit 1978/2 à jour attendu dans stage_narratives.json');
  const data = fs.readdirSync(path.join(DIST, 'data'));
  const fiches = data.filter((f) => /^stage-\d+\.json$/.test(f));
  assert.ok(fiches.length >= 2);
  for (const f of fiches) {
    assert.ok(!('narrative' in JSON.parse(fs.readFileSync(path.join(DIST, 'data', f), 'utf8'))), `${f} : l’export JSON ne porte pas le récit`);
  }
  const recits = data.filter((f) => /^recit-\d+\.json$/.test(f));
  assert.strictEqual(recits.length, 1, 'un seul fichier de récit');
  assert.ok(fiches.includes(recits[0].replace('recit-', 'stage-')), 'récit rattaché à une fiche publiée');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(DIST, 'data', recits[0]), 'utf8')), { narrative: attendu });
});

test('mode statique : la route du récit lit le fichier de récit de l’étape, et la fiche ne saute plus le récit (#671)', async () => {
  const EF = require('../frontend/common.js');
  const asked = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return { ok: true, json: async () => ({}) }; };
  try { await EF.staticApi('/api/stages/12/recit'); } finally { globalThis.fetch = realFetch; }
  assert.deepStrictEqual(asked, ['data/recit-12.json']);
  const src = fs.readFileSync(path.join(ROOT, 'frontend/stage.js'), 'utf8');
  const corps = src.slice(src.indexOf('async function loadRecit'), src.indexOf('async function loadRecit') + 400);
  // Le site statique ne saute le récit que si la fiche ne l'annonce pas (#1052).
  assert.match(corps, /if \(!recitADemander\(FULL, window\.EF_STATIC\)\) return;/);
});

// Issue #712 : page 404 propre au site, sans script, navigation publique.
test('404.html : base du site, navigation publique relative, aucun script', () => {
  const html = fs.readFileSync(path.join(DIST, '404.html'), 'utf8');
  assert.match(html, /<base href="\/Tdf-generator\/">/);
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /href="index\.html"/);
  assert.match(html, /href="passages\.html"/);
  assert.doesNotMatch(html.replace(/<base [^>]*>/, ''), /(href|src)="\/(?!\/)/, 'chemin absolu');
  assert.doesNotMatch(html, /editeur|traces\.html/);
  assert.match(html, /Content-Security-Policy/);
  // Récits publiés par édition curée.
  assert.ok(fs.existsSync(path.join(DIST, 'data/recits-1978.json')));
});

// Issue #686 : llms.txt et data/SCHEMA.md décrivent exactement les fichiers
// publiés — chacun décrit, chaque description suivie d'un fichier.
test('llms.txt et data/SCHEMA.md : chaque fichier de données décrit, et réciproquement', () => {
  const { FICHIERS } = require('../pipeline/siteDocs');
  const llms = fs.readFileSync(path.join(DIST, 'llms.txt'), 'utf8');
  const schema = fs.readFileSync(path.join(DIST, 'data/SCHEMA.md'), 'utf8');
  assert.match(llms, /^# ÉtapeForge/);
  assert.match(llms, /NOTICE\.md/);
  assert.match(llms, /non affilié à ASO/);
  const publies = fs.readdirSync(path.join(DIST, 'data')).filter((f) => f.endsWith('.json'));
  for (const f of publies) assert.ok(FICHIERS.some((d) => d.motif.test(f)), `${f} publié sans description`);
  for (const d of FICHIERS) {
    if (!d.facultatif) assert.ok(publies.some((f) => d.motif.test(f)), `${d.nom} décrit mais absent du site`);
    assert.ok(llms.includes(`data/${d.nom}`), `${d.nom} absent de llms.txt`);
    assert.ok(schema.includes(`## ${d.nom}`), `${d.nom} absent du schéma`);
  }
});

// Relecture adverse #686 : le test précédent passait avec des descriptions
// remplacées par « FAUX ». Les clés annoncées existent dans les fichiers
// publiés ; deux affirmations précises sont vérifiées sur les données.
test('SCHEMA.md : les clés annoncées existent dans les fichiers publiés', () => {
  const { FICHIERS, llmsTxt } = require('../pipeline/siteDocs');
  const publies = fs.readdirSync(path.join(DIST, 'data')).filter((f) => f.endsWith('.json'));
  const nonDocumentees = new Set();
  for (const d of FICHIERS.filter((x) => x.cles)) {
    for (const f of publies.filter((x) => d.motif.test(x))) {
      const v = JSON.parse(fs.readFileSync(path.join(DIST, 'data', f), 'utf8'));
      for (const k of d.cles.racine || []) assert.ok(k in v, `${f} : clé ${k} annoncée, absente`);
      // Revue a posteriori de #864 : une clé publiée mais non documentée
      // (villes-etapes.json, `exclus`) passait ; la racine doit coïncider.
      if (d.cles.racine && v && !Array.isArray(v)) for (const k of Object.keys(v)) if (!d.cles.racine.includes(k) && !(d.cles.facultatives || []).includes(k)) nonDocumentees.add(`${d.nom} : ${k}`);
      const el = Array.isArray(v) ? v[0] : v && Array.isArray(v.stages) ? v.stages[0] : null;
      if (el) for (const k of d.cles.element || []) assert.ok(k in el, `${f} : clé ${k} d’élément annoncée, absente`);
    }
  }
  assert.deepStrictEqual([...nonDocumentees], [], 'clés publiées à la racine mais absentes de SCHEMA.md');
  // fromM des profils de côte : depuis le départ de l'étape, comme start_km.
  const stage = JSON.parse(fs.readFileSync(path.join(DIST, 'data', publies.find((f) => /^stage-\d+\.json$/.test(f) && JSON.parse(fs.readFileSync(path.join(DIST, 'data', f), 'utf8')).climbs.length) || publies.find((f) => /^stage-/.test(f))), 'utf8'));
  for (const c of stage.climbs || []) if (c.km_blocks && c.km_blocks.length && Number.isFinite(c.km_blocks[0].fromM)) assert.ok(Math.abs(c.km_blocks[0].fromM - c.start_km * 1000) < 1000, 'fromM compté depuis le pied ?');
  // Années de transcription lues dans les données, URL absolues.
  const txt = llmsTxt('a', { premiere: 1959, derniere: 2026 });
  assert.match(txt, /village par village de 1959 à 2026/);
  assert.match(txt, /\(https:\/\/[^)]+data\/stages\.json\): /);
});

// Story 44.8 (#779) : une page de partage OpenGraph par édition et par col,
// et un sitemap qui les liste avec les pages publiques, sans réseau.
test('partage : une page OpenGraph par édition et par col, listée dans le sitemap', () => {
  const editions = JSON.parse(fs.readFileSync(path.join(DIST, 'data/itineraries.json'), 'utf8'));
  const cols = JSON.parse(fs.readFileSync(path.join(DIST, 'data/cols-history.json'), 'utf8')).cols;
  assert.ok(editions.length > 0 && cols.length > 0);
  const xml = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
  const locs = new Set([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]));
  const site = 'https://opaland.github.io/Tdf-generator/';
  assert.ok(locs.has(site) && locs.has(`${site}edition.html`) && locs.has(`${site}passages.html`));
  for (const p of ['stage.html', 'tour.html', '404.html']) assert.ok(!locs.has(`${site}${p}`), `${p} dans le sitemap`);
  for (const e of editions) {
    const f = `partage/edition-${e.year}.html`;
    const html = fs.readFileSync(path.join(DIST, f), 'utf8');
    assert.match(html, /<meta http-equiv="Content-Security-Policy"/, f);
    assert.match(html, new RegExp(`<meta property="og:url" content="${site.replace(/[./]/g, '\\$&')}partage/edition-${e.year}\\.html">`), f);
    assert.match(html, /<meta property="og:description" content="Tour de France \d{4} : /, f);
    assert.ok(locs.has(`${site}${f}`), `${f} absent du sitemap`);
  }
  for (const c of cols) assert.ok(fs.existsSync(path.join(DIST, `partage/col-${encodeURIComponent(c.id)}.html`)), c.id);
  assert.strictEqual(locs.size, [...xml.matchAll(/<loc>/g)].length, 'adresse en double');
});

// Story 50.17 (issue #1008) : fichier absent, ancre absente ou adresse qui
// sort du site ; 421 liens de coureurs étaient morts en ligne.
test('aucun lien interne mort dans le site construit', () => {
  const { liens, morts } = liensInternes(DIST, 'https://opaland.github.io/Tdf-generator/');
  assert.ok(liens > 130000, `${liens} liens vus`);
  assert.deepStrictEqual(morts.slice(0, 10), [], `${morts.length} liens morts`);
});

// Story 41.3e : la page d'accueil et les fichiers qu'elle charge avant tout
// geste. Les images chargées à la demande (captures repliées) et les données
// lues ensuite par les scripts n'en font pas partie.
// Mesuré le 28/12/2026 sur ce jeu d'essai : 144 073 octets non compressés.
// Marge d'environ 10 %. Ne la relever qu'en connaissance de cause.
const BUDGET_PREMIER_ECRAN = 158_000;

test('le premier écran du site tient dans son budget de taille', () => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const fichiers = new Set(['index.html']);
  for (const [balise] of html.matchAll(/<(?:script|link|img)\b[^>]*>/g)) {
    if (/loading="lazy"|rel="canonical"/.test(balise)) continue;
    const ref = balise.match(/\s(?:src|href)="([^"]+)"/);
    if (ref && !/^[a-z]+:/i.test(ref[1])) fichiers.add(ref[1].replace(/^\.\//, ''));
  }
  // La lecture n'est pas vide : sans ces fichiers, le budget ne mesurerait rien.
  for (const f of ['style.css', 'common.js', 'static.js', 'hub.js']) assert.ok(fichiers.has(f), `${f} non compté`);
  const poids = [...fichiers].map((f) => [f, fs.statSync(path.join(DIST, f)).size]);
  const total = poids.reduce((s, [, n]) => s + n, 0);
  assert.ok(total <= BUDGET_PREMIER_ECRAN,
    `premier écran : ${total} octets pour un budget de ${BUDGET_PREMIER_ECRAN} (${poids.map(([f, n]) => `${f} ${n}`).join(', ')})`);
});

test('schéma des données : le seuil du départ « incertain » est celui du code (#1160)', () => {
  const T = require('../frontend/trace.js');
  const texte = require('../pipeline/siteDocs').schemaMd({ years: [1903] });
  assert.match(texte, /au moins 40 % de plus ou 30 % de moins que le km imprimé, avec au moins 15 km d.écart/);
  const douteux = (route, km) => T.departDouteux({ lieux: [0, 1], lieux_km: [0, route] }, 1, [{ km: 0 }, { km }]);
  assert.deepStrictEqual([douteux(140, 100), douteux(139, 100), douteux(70, 100), douteux(71, 100), douteux(14, 10)], [true, false, true, false, false]);
});
