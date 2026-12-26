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
  // Lecture de l'étape et listes : la colonne numérique ressort à null.
  const lue = await (await fetch(`${base}/api/stages/${id}`)).json();
  assert.deepStrictEqual([lue.stage.generated_distance_km, lue.stage.total_ascent_m, lue.stage.name], [null, null, 'Nombres']);
  assert.deepStrictEqual(lue.climbs.map((c) => [c.name, c.summit_ele_m, c.start_km]), [['Côte test', null, null]]);
  assert.ok(lue.samples.length > 2 && lue.samples.every((p) => typeof p.dist_m === 'number'), 'les vrais nombres restent');
  for (const route of ['/api/stages', '/api/climbs']) {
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
    samples: [{ dist_m: 0, ele_smooth_m: H, ele_raw_m: 100, lat: 43, lon: H }],
    climbs: [{ name: 'C', category: '3', score: H, start_km: H, end_km: H, length_km: H, start_ele_m: H, summit_ele_m: H, avg_gradient: H, max_gradient: 7.5, km_blocks: [] }],
    kmAnalysis: [{ km: H, avg_gradient: H }],
  });
  assert.ok(!JSON.stringify(p).includes('<img'), JSON.stringify(p));
  assert.deepStrictEqual([p.stage.id, p.stage.generated_distance_km, p.stage.total_ascent_m], [null, null, null], 'chaîne numérique comprise : SQLite l’aurait convertie');
  assert.deepStrictEqual([p.waypoints[0].lat, p.waypoints[0].lon], [null, 1.5]);
  assert.deepStrictEqual(p.profile[0], { d: 0, e: null, r: 100, lat: 43, lon: null });
  assert.strictEqual(p.climbs[0].max_gradient, 7.5);
  assert.strictEqual(p.climbs[0].summit_ele_m, null);
});
