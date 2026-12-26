'use strict';
// Revue globale du 26/12/2026 (issue #949) : les routes qui lisaient leur
// identifiant d'URL par `parseInt` ou `Number` le lisent par une forme stricte
// (`idUrl`, 404 ; lecture des côtes et du récit : même forme, 400 conservé). `parseInt` lisait
// « 66;drop table » comme 66 : la suppression visait une étape réelle.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-revue2612-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');

let server;
let base;
before(async () => {
  const { app } = require('../backend/server');
  await new Promise((r) => (server = app.listen(0, '127.0.0.1', r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server?.close();
  require('../backend/db').closeDb();
  fs.rmSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true, force: true });
});

const json = (method, route, body) => fetch(`${base}${route}`, {
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
// Suffixes qu'un `parseInt` ignorait : chacun visait l'identifiant entier.
const PIEGES = (id) => [`${id}%3Bdrop%20table`, `${id}abc`, `${id}e3`, `${id}.5`, `%20${id}`, `0${id}`];

test('idUrl : entier strictement positif, sinon 404', () => {
  const { idUrl } = require('../backend/apiHelpers');
  assert.strictEqual(idUrl('66'), 66);
  for (const raw of ['66;drop table', '66abc', '1e3', '6.5', ' 66', '066', '0', '-1', '', undefined, 66, ['66']]) {
    assert.throws(() => idUrl(raw, 'Étape introuvable'), (e) => e.status === 404 && e.message === 'Étape introuvable', String(raw));
  }
});

test('étape : écriture, génération, lecture et exports refusent un identifiant suivi d’autre chose', async () => {
  const r = await json('POST', '/api/stages', { name: 'Cible', waypoints: [{ label: 'A', kind: 'start', lat: 43, lon: 0 }, { label: 'B', kind: 'finish', lat: 43.1, lon: 0.1 }] });
  const { id } = await r.json();
  // Étape générée : sans cela les exports GPX, TCX et KML rendent 404
  // « non générée » avec ou sans garde, et le test ne prouve rien.
  await require('../pipeline/generate').generateStage(id);
  const lectures = ['', '/similar', '/export.json', '/export.gpx', '/export.tcx', '/export.kml', '/export.html', '/roadbook.html', '/site'];
  for (const suite of lectures) assert.strictEqual((await fetch(`${base}/api/stages/${id}${suite}`)).status, 200, `GET ${id}${suite}`);
  for (const raw of PIEGES(id)) {
    assert.strictEqual((await json('DELETE', `/api/stages/${raw}`)).status, 404, `DELETE ${raw}`);
    assert.strictEqual((await json('PUT', `/api/stages/${raw}`, { name: 'piégé' })).status, 404, `PUT ${raw}`);
    assert.strictEqual((await json('POST', `/api/stages/${raw}/generate`)).status, 404, `generate ${raw}`);
    assert.strictEqual((await json('POST', `/api/stages/${raw}/communes`)).status, 404, `communes ${raw}`);
    for (const suite of lectures) {
      const g = await fetch(`${base}/api/stages/${raw}${suite}`);
      assert.strictEqual(g.status, 404, `GET ${raw}${suite}`);
      assert.match(g.headers.get('content-type') || '', /json/, `GET ${raw}${suite}`);
    }
    // Lectures qui rendaient déjà 400 sur un identifiant non numérique.
    assert.strictEqual((await fetch(`${base}/api/climbs/stage/${raw}`)).status, 400, `climbs ${raw}`);
    assert.strictEqual((await fetch(`${base}/api/stages/${raw}/recit`)).status, 400, `recit ${raw}`);
  }
  assert.strictEqual((await fetch(`${base}/api/climbs/stage/${id}`)).status, 200);
  assert.strictEqual((await fetch(`${base}/api/stages/${id}/recit`)).status, 200);
  // L'étape n'a pas bougé, et l'adresse exacte agit.
  assert.strictEqual((await (await fetch(`${base}/api/stages/${id}`)).json()).stage.name, 'Cible');
  assert.strictEqual((await json('DELETE', `/api/stages/${id}`)).status, 200);
  assert.strictEqual((await fetch(`${base}/api/stages/${id}`)).status, 404);
});

test('édition : lecture, carte et mini-site refusent un identifiant suivi d’autre chose', async () => {
  const r = await json('POST', '/api/editions', { name: 'Tour test', year: 2031 });
  assert.strictEqual(r.status, 200);
  const { id } = await r.json();
  for (const raw of PIEGES(id)) {
    for (const suite of ['', '/mapdata', '/export.html', '/site']) {
      assert.strictEqual((await fetch(`${base}/api/editions/${raw}${suite}`)).status, 404, `GET ${raw}${suite}`);
    }
  }
  for (const suite of ['', '/mapdata', '/export.html', '/site']) {
    assert.strictEqual((await fetch(`${base}/api/editions/${id}${suite}`)).status, 200, `GET ${id}${suite}`);
  }
});

test('aucune route ne convertit req.params.id elle-même (parseInt, Number, +, parseFloat)', () => {
  const dir = path.join(__dirname, '../backend');
  const fichiers = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.js'));
  assert.ok(fichiers.some((f) => /routes.stages\.js$/.test(f)) && fichiers.length > 10);
  for (const f of fichiers) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    // `Number(req.params.id)` reste permis juste après un test de forme.
    const sansGarde = src.replace(/ID_URL_RE\.test\(req\.params\.id\)[^\n]*\n\s*const id = Number\(req\.params\.id\);/g, '');
    assert.doesNotMatch(sansGarde, /(parseInt|parseFloat|Number)\(\s*(String\()?req\.params\.id|\+\s*req\.params\.id/, f);
  }
});

// Formatage des nombres : une chaîne arrivée dans une colonne numérique ne
// doit pas ressortir en HTML — seule la garde de type de l'import de
// sauvegarde l'empêchait d'y entrer.
const HOSTILE = '<img src=x onerror=alert(1)>';

test('EF.dec : un nombre garde sa forme, tout autre texte ressort échappé', () => {
  global.window = {};
  const EF = require('../frontend/common.js');
  assert.strictEqual(EF.dec(12.3), '12,3');
  assert.strictEqual(EF.dec('12.0'), '12,0');
  assert.strictEqual(EF.dec(-0.125), '-0,13');
  assert.strictEqual(EF.dec(null), null);
  assert.strictEqual(EF.dec(HOSTILE), '&lt;img src=x onerror=alert(1)&gt;');
  assert.strictEqual(EF.dec('1.5"><b>'), '1,5&quot;&gt;&lt;b&gt;');
});

test('roadbook et mini-site : une chaîne dans une colonne numérique ne sort pas en HTML', async () => {
  const r = await json('POST', '/api/stages', { name: 'Nombres', waypoints: [{ label: 'A', kind: 'start', lat: 43, lon: 0 }, { label: 'B', kind: 'finish', lat: 43.1, lon: 0.1 }] });
  const { id } = await r.json();
  await require('../pipeline/generate').generateStage(id);
  const db = require('../backend/db').getDb();
  db.prepare('UPDATE stages SET generated_distance_km = ?, official_distance_km = ?, total_ascent_m = ? WHERE id = ?').run(HOSTILE, HOSTILE, HOSTILE, id);
  // Une côte dont chaque nombre est une chaîne : toutes les cellules du
  // tableau des côtes du roadbook.
  db.prepare(`INSERT INTO climbs (stage_id, name, category, start_km, end_km, length_km, start_ele_m, summit_ele_m, avg_gradient, max_gradient)
    VALUES (?, 'Côte test', '3', ?, ?, ?, ?, ?, ?, ?)`).run(id, HOSTILE, HOSTILE, HOSTILE, HOSTILE, HOSTILE, HOSTILE, HOSTILE);
  assert.strictEqual(db.prepare('SELECT generated_distance_km AS d FROM stages WHERE id = ?').get(id).d, HOSTILE, 'SQLite garde le texte');
  const roadbook = await (await fetch(`${base}/api/stages/${id}/roadbook.html`)).text();
  assert.ok(!roadbook.includes('<img src=x'), 'roadbook');
  // Tables filles et édition : une colonne chacune, lue par loadStageFull.
  const ed = await (await json('POST', '/api/editions', { name: 'Tour nombres', year: 2032 })).json();
  db.prepare('UPDATE stages SET edition_id = ? WHERE id = ?').run(ed.id, id);
  db.prepare('UPDATE editions SET year = ? WHERE id = ?').run(HOSTILE, ed.id);
  db.prepare('UPDATE waypoints SET altitude_hint_m = ? WHERE stage_id = ?').run(HOSTILE, id);
  db.prepare('UPDATE tracks SET distance_m = ? WHERE stage_id = ?').run(HOSTILE, id);
  db.prepare('UPDATE elevation_samples SET ele_raw_m = ? WHERE stage_id = ? AND idx = 1').run(HOSTILE, id);
  db.prepare('UPDATE km_analysis SET ele_end_m = ? WHERE stage_id = ?').run(HOSTILE, id);
  db.prepare(`INSERT INTO descents (stage_id, name, start_km, end_km, top_ele_m) VALUES (?, 'Descente test', 1, 2, ?)`).run(id, HOSTILE);
  // Lecture de l'étape et listes : la colonne numérique ressort à null.
  const lue = await (await fetch(`${base}/api/stages/${id}`)).json();
  assert.deepStrictEqual([lue.stage.generated_distance_km, lue.stage.total_ascent_m, lue.stage.name], [null, null, 'Nombres']);
  assert.deepStrictEqual(lue.climbs.map((c) => [c.name, c.summit_ele_m, c.start_km]), [['Côte test', null, null]]);
  assert.ok(lue.samples.length > 2 && lue.samples.every((p) => typeof p.dist_m === 'number'), 'les vrais nombres restent');
  assert.strictEqual(lue.edition.year, null);
  assert.ok(lue.waypoints.length === 2 && lue.waypoints.every((w) => w.altitude_hint_m === null && typeof w.lat === 'number'));
  assert.strictEqual(lue.track.distance_m, null);
  assert.strictEqual(lue.samples[1].ele_raw_m, null);
  assert.ok(lue.kmAnalysis.length >= 1 && lue.kmAnalysis.every((k) => k.ele_end_m === null && typeof k.km === 'number'));
  const descente = lue.descents.find((d) => d.name === 'Descente test');
  assert.deepStrictEqual([descente.top_ele_m, descente.start_km], [null, 1]);
  assert.ok(!JSON.stringify(lue).includes('img src=x'), 'plus aucune trace dans la réponse');
  for (const route of ['/api/stages', '/api/climbs', '/api/editions', `/api/editions/${ed.id}`, `/api/editions/${ed.id}/mapdata`]) {
    assert.ok(!(await (await fetch(`${base}${route}`)).text()).includes('img src=x'), route);
  }
  // Mini-site : la valeur voyage en JSON, puis passe par le frDec embarqué.
  const site = await (await fetch(`${base}/api/stages/${id}/site`)).text();
  assert.ok(!site.includes('<img src=x'), 'mini-site, couche HTML et JSON');
  // Les données embarquées ne portent plus la chaîne : `<` y est écrit
  // \u003c, donc le test précédent ne la verrait pas, et c'est le navigateur
  // qui la remettrait en balise (profil, cartes, popups).
  assert.ok(!site.includes('\\u003cimg src=x'), 'mini-site, données embarquées');
  const brut = /const STAGE = (\{.*\});\n/.exec(site);
  assert.ok(brut, 'données embarquées trouvées');
  const STAGE = JSON.parse(brut[1]);
  assert.strictEqual(STAGE.stage.name, 'Nombres');
  assert.strictEqual(STAGE.stage.generated_distance_km, null);
  assert.strictEqual(STAGE.stage.total_ascent_m, null);
  assert.deepStrictEqual(STAGE.climbs.map((c) => [c.name, c.summit_ele_m, c.length_km, c.avg_gradient]), [['Côte test', null, null, null]]);
  assert.ok(STAGE.profile.length > 2 && STAGE.profile.every((p) => typeof p.d === 'number' && typeof p.lat === 'number'), 'les vrais nombres restent');
  const src = /function escHtml\(s\) \{[\s\S]*?\n\}\nfunction frDec\(v\) \{[\s\S]*?\n\}/.exec(site);
  assert.ok(src, 'fonctions embarquées trouvées');
  const frDecEmbarque = new Function(`${src[0]}; return frDec;`)();
  assert.strictEqual(frDecEmbarque(12.5), '12,5');
  assert.strictEqual(frDecEmbarque(null), null);
  assert.strictEqual(frDecEmbarque(HOSTILE), '&lt;img src=x onerror=alert(1)&gt;');
});

test('stagePayload : tout champ numérique est un nombre fini ou null', () => {
  const { stagePayload } = require('../backend/exports');
  const H = HOSTILE;
  const p = stagePayload({
    stage: { id: H, name: 'N', stage_order: H, official_distance_km: H, generated_distance_km: Infinity, total_ascent_m: '12' },
    waypoints: [{ label: 'A', kind: 'start', lat: H, lon: 1.5 }],
    track: { geojson: { geometry: { coordinates: [[0, 43], [0.1, 43.1]] } }, distance_m: H, router: 'x', approx_segments: [] },
    samples: [{ dist_m: 0, ele_smooth_m: H, ele_raw_m: 100, lat: 43, lon: H }, { dist_m: H, ele_smooth_m: 5, ele_raw_m: 5, lat: 43, lon: 0 }],
    climbs: [{ name: 'C', category: '3', score: H, start_km: H, end_km: H, length_km: H, start_ele_m: H, summit_ele_m: H, avg_gradient: H, max_gradient: 7.5, km_blocks: [] }],
    kmAnalysis: [{ km: H, avg_gradient: H }],
  });
  assert.ok(!JSON.stringify(p).includes('<img'), JSON.stringify(p));
  assert.deepStrictEqual([p.stage.id, p.stage.generated_distance_km, p.stage.total_ascent_m], [null, null, null], 'chaîne numérique comprise : SQLite l’aurait convertie');
  assert.deepStrictEqual([p.waypoints[0].lat, p.waypoints[0].lon], [null, 1.5]);
  assert.deepStrictEqual(p.profile, [{ d: 0, e: null, r: 100, lat: 43, lon: null }], 'l’échantillon sans distance est écarté, pas ramené à 0');
  assert.strictEqual(p.climbs[0].max_gradient, 7.5);
  assert.strictEqual(p.climbs[0].summit_ele_m, null);
});

test('profil SVG : distance et dénivelé du titre échappés au point d’insertion', () => {
  const P = require('../frontend/profile.js');
  const profile = [{ d: 0, e: 100, r: 100 }, { d: 5000, e: 150, r: 150 }, { d: 10000, e: 120, r: 120 }];
  const svg = P.renderProfileSVG({ profile, climbs: [], waypoints: [], stage: { generated_distance_km: HOSTILE, total_ascent_m: HOSTILE } }, { width: 800, height: 240 });
  assert.ok(!svg.includes('<img'), svg.slice(0, 400));
  assert.strictEqual(svg.split('&lt;img src=x').length - 1, 2, 'les deux valeurs sont rendues, échappées');
  const sain = P.renderProfileSVG({ profile, climbs: [], waypoints: [], stage: { generated_distance_km: 122.2, total_ascent_m: 3026 } }, { width: 800, height: 240 });
  assert.ok(sain.includes('122,2 km — D+ 3026 m'), 'un nombre garde sa forme');
});

// ---------------------------------------------------------------- story 48.4 (issue #953)
test('catégorie de côte inconnue : couleur de repli, jamais une valeur héritée', () => {
  const P = require('../frontend/profile.js');
  for (const piege of ['constructor', 'toString', '__proto__', 'hasOwnProperty', null, undefined, 4, {}]) {
    assert.deepStrictEqual(P.catStyle(piege), { color: '#707070', text: '#fff' }, String(piege));
  }
  assert.deepStrictEqual(P.catStyle('HC'), { color: P.CAT_COLORS.HC, text: P.CAT_TEXT.HC });
  assert.deepStrictEqual(P.catStyle('4'), { color: P.CAT_COLORS['4'], text: P.CAT_TEXT['4'] });
  // Le catalogue passe par la même fonction, plus par la table.
  const cols = fs.readFileSync(path.join(__dirname, '../frontend/cols.js'), 'utf8');
  // La ligne du catalogue, exécutée telle qu'écrite.
  const EF = require('../frontend/common.js');
  const rowHtml = new Function('EF', 'EFProfile', `${cols.match(/function rowHtml\(c, i\) \{[\s\S]*?\n\}/)[0]}; return rowHtml;`)(EF, P);
  const ligne = rowHtml({ name: 'Col', category: 'constructor', summit_ele_m: HOSTILE, stage_id: 1, stage_name: 'E' }, 0);
  assert.ok(!ligne.includes('<img') && ligne.includes('&lt;img src=x'), 'altitude échappée');
  assert.ok(ligne.includes('style="background:#707070;color:#fff"'), ligne);
  assert.ok(!/CAT_(COLORS|TEXT)\[/.test(cols), 'cols.js ne lit plus la table par clé');
});

test('EF.href : http(s) ou relatif, tout autre schéma donne « # »', () => {
  const EF = require('../frontend/common.js');
  for (const u of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,<b>', 'vbscript:x', 'file:///etc/passwd', 'java\tscript:alert(1)']) {
    assert.strictEqual(EF.href(u), '#', u);
  }
  assert.strictEqual(EF.href('https://fr.wikipedia.org/wiki/Tour?a=1&b="2"'), 'https://fr.wikipedia.org/wiki/Tour?a=1&amp;b=&quot;2&quot;');
  assert.strictEqual(EF.href('http://exemple.fr/'), 'http://exemple.fr/');
  for (const u of ['etape.html?annee=1975&e=3', '/col.html?id=galibier', 'col.html#a:b', '?a=b:c', '']) {
    assert.strictEqual(EF.href(u), EF.esc(u), u);
  }
  assert.strictEqual(EF.href(null), '');
  // Les pages qui posent un href de curation passent par EF.href.
  for (const [f, n] of [['premieres.js', 2], ['victoires.js', 1], ['villes.js', 1]]) {
    const src = fs.readFileSync(path.join(__dirname, '../frontend', f), 'utf8');
    assert.ok(src.split('EF.href(').length - 1 >= n, f);
  }
});

test('/api/reverse : une coordonnée qui n’est pas un nombre décimal entier est refusée en 400', async () => {
  for (const q of ['lat=43abc&lon=0.1', 'lat=43&lon=0.1e2', 'lat=43&lon=', 'lat=43&lat=44&lon=1', 'lat=%2043&lon=1', 'lat=0x10&lon=1', 'lat=43.&lon=1']) {
    const r = await fetch(`${base}/api/reverse?${q}`);
    assert.strictEqual(r.status, 400, q);
  }
});

test('fiche et éditeur : un ?id= qui n’est pas fait de chiffres ne part pas dans un chemin d’API', () => {
  const stage = fs.readFileSync(path.join(__dirname, '../frontend/stage.js'), 'utf8');
  const m = stage.match(/const stageId = (.+);/);
  const lire = (q) => new Function('EF', `return ${m[1]};`)({ qs: () => q });
  assert.strictEqual(lire('12'), '12');
  for (const piege of ['12/../../editions/3', '12?x=1', '12#a', '..', '1e3', ' 12']) assert.strictEqual(lire(piege), '0', String(piege));
  for (const vide of [null, '']) assert.strictEqual(lire(vide), '', String(vide));
  const editor = fs.readFileSync(path.join(__dirname, '../frontend/editor.js'), 'utf8');
  assert.match(editor, /if \(!\/\^\\d\{1,16\}\$\/\.test\(editId\)\) throw new Error\('Étape introuvable'\);\s+await loadForEdit\(/);
  assert.match(editor, /\/api\/reverse\?lat=\$\{lat\.toFixed\(6\)\}&lon=\$\{lng\.toFixed\(6\)\}/, 'pas de notation exponentielle vers /api/reverse');
});

test('traces, recherche par lieu, étapes proches : une chaîne en colonne numérique ne ressort pas', async () => {
  const db = require('../backend/db').getDb();
  const cree = async (nom) => {
    const { id } = await (await json('POST', '/api/stages', { name: nom, waypoints: [{ label: 'A', kind: 'start', lat: 43, lon: 0 }, { label: 'B', kind: 'finish', lat: 43.1, lon: 0.1 }] })).json();
    await require('../pipeline/generate').generateStage(id);
    return id;
  };
  const a = await cree('Proche A');
  const b = await cree('Proche B');
  const ed = await (await json('POST', '/api/editions', { name: 'Tour proche', year: 2031 })).json();
  db.prepare('UPDATE stages SET edition_id = ?, total_ascent_m = ? WHERE id = ?').run(ed.id, HOSTILE, b);
  db.prepare('UPDATE editions SET year = ? WHERE id = ?').run(HOSTILE, ed.id);
  db.prepare("UPDATE tracks SET router = 'trace' WHERE stage_id = ?").run(b);
  db.prepare('UPDATE stages SET generated_distance_km = ?, elapsed_time_s = ? WHERE id = ?').run(HOSTILE, HOSTILE, b);
  // Côtes hostiles sur la trace : plus haut sommet, efforts, pente max des étapes proches.
  db.prepare(`INSERT INTO climbs (stage_id, name, category, start_km, end_km, summit_ele_m, max_gradient) VALUES (?, 'Col hostile', '2', 1, 2, ?, ?)`).run(b, HOSTILE, HOSTILE);
  db.prepare(`INSERT INTO climbs (stage_id, name, category, start_km, end_km, summit_ele_m, max_gradient) VALUES (?, 'Col réel', '2', 3, 4, 2000, 8)`).run(b);
  const bilan = await (await fetch(`${base}/api/traces/summary`)).json();
  assert.deepStrictEqual(bilan.highestSummit, { name: 'Col réel', summit_ele_m: 2000 }, 'le sommet réel n’est plus masqué');
  for (const route of [`/api/stages/${a}/similar`, '/api/traces/summary', '/api/traces/climb-efforts']) {
    const r = await fetch(`${base}${route}`);
    assert.strictEqual(r.status, 200, route);
    assert.ok(!(await r.text()).includes('img src=x'), route);
  }
  const { readDbStages } = require('../backend/routes/search');
  assert.ok(!JSON.stringify(readDbStages(db)).includes('img src=x'), 'recherche par lieu');
});
