'use strict';
// Issue #697 : explorer l'histoire de lien en lien — chaque col curé d'une
// étape mène à sa fiche, chaque case de frise à l'étape, la fiche de
// reconstitution aux fiches de cols et à l'itinéraire curé.
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');
const C = require('../frontend/col.js');

test('chaque col ou côte d’une étape curée porte l’identifiant de sa fiche (même index que col.html)', () => {
  const idx = ep.colsIndex();
  const fiches = new Map(idx.cols.map((c) => [c.id, c]));
  let vus = 0;
  for (const y of [1965, 1978, 2024]) {
    const page = ep.editionPage(y);
    if (!page) continue;
    for (const s of page.stages) {
      for (const p of s.points) {
        if (p.kind !== 'col' && p.kind !== 'côte') { assert.ok(!('col_id' in p), `${y}/${s.key} ${p.label}`); continue; }
        const fiche = fiches.get(p.col_id);
        assert.ok(fiche, `${y}/${s.key} ${p.label} → ${p.col_id}`);
        assert.ok(fiche.passages.some((q) => q.year === y && q.stage === s.key), `${p.label} : la fiche cite ${y}/${s.key}`);
        vus++;
      }
    }
  }
  assert.ok(vus > 20, `${vus} cols vérifiés`);
});

test('tableau « village par village » : un col est un lien vers sa fiche, un village non', () => {
  assert.strictEqual(E.labelHtml({ label: 'Col du Luitel', kind: 'col', col_id: 'col-luitel' }), '<a href="col.html?id=col-luitel">Col du Luitel</a>');
  assert.strictEqual(E.labelHtml({ label: 'Vizille', kind: 'ville' }), 'Vizille');
  assert.strictEqual(E.labelHtml({ label: '<b>', kind: 'col', col_id: '"x' }), '<a href="col.html?id=%22x">&lt;b&gt;</a>');
});

test('frise d’un col : une case franchie renvoie à l’étape ; les autres non', () => {
  const html = C.cellHtml({ year: 1978, state: 'crossed', passages: [{ year: 1978, stage: '16', km: 12, km_printed: true }] });
  assert.match(html, /<a href="edition\.html\?annee=1978&amp;etape=16"/);
  assert.doesNotMatch(C.cellHtml({ year: 1979, state: 'curated', passages: [] }), /<a /);
});

test('fiche de reconstitution : lien vers l’itinéraire curé et vers l’histoire des cols curés', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  assert.match(src, /FULL\.itineraire/);
  assert.match(src, /\/edition\.html\?annee=\$\{encodeURIComponent\(it\.year\)\}&etape=\$\{encodeURIComponent\(it\.key\)\}/);
  assert.match(src, /wp && wp\.source === 'parcours curé' \? ` · <a href="\$\{EF\.esc\(`\/col\.html\?q=\$\{encodeURIComponent\(c\.name\)\}`\)\}">histoire de ce col<\/a>`/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8'), /fiche\.itineraire = \{ year: k\.year, key: k\.key \}/);
});

test('serveur local : GET /api/stages/:id porte aussi l’itinéraire curé (relecture adverse)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'backend', 'routes', 'stages.js'), 'utf8');
  const i = src.indexOf("app.get('/api/stages/:id'");
  assert.match(src.slice(i, i + 500), /full\.itineraire = \{ year: k\.year, key: k\.key \}/);
});

test('une seule vérité par étape (#698) : l’itinéraire renvoie à la reconstitution, qui dit laquelle fait référence', () => {
  const h = E.referenceHtml(1978, '16', 8123);
  assert.match(h, /^Pour le parcours, cet itinéraire transcrit du profil publié fait référence/);
  assert.match(h, /à partir d'autres points de passage/);
  assert.match(h, /<a href="stage\.html\?id=8123">Tracé routé de l'étape 16 de 1978/);
  assert.strictEqual(E.referenceHtml(1978, '16', undefined), '', 'pas de fiche : rien');
  assert.strictEqual(E.referenceHtml(1978, '16', '8123"><img>'), '', 'identifiant non entier : rien');
  assert.ok(!E.referenceHtml(1978, '<b>', 1).includes('<b>'), 'clé échappée');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  assert.match(src, /transcrit \$\{motsSource\(it\.year\)\.transcrit\}, il fait référence pour le parcours/);
  assert.match(src, /transcrit: 'du profil publié'/);
});

test('index des reconstitutions : seulement les étapes que stageKey reconnaît', () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const { execFileSync } = require('child_process');
  // Processus neuf : la base est liée au dossier de données au premier require (règle 4).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-recon-'));
  const out = JSON.parse(execFileSync(process.execPath, ['-e', `
    (async () => {
    const { getDb } = require('./backend/db');
    const { reconstitutions, stageKey } = require('./backend/routes/recits');
    const ep = require('./pipeline/editionPages');
    const db = getDb();
    const towns = require('./pipeline/data/stage_towns.json').editions['1978'].stages;
    const ed = (source, custom, cat) => db.prepare('INSERT INTO editions (name, year, is_custom, category, source) VALUES (?, ?, ?, ?, ?)').run('E', 1978, custom, cat, source).lastInsertRowid;
    const st = (e, ordre, date, state = 'done') => db.prepare("INSERT INTO stages (edition_id, name, date, stage_order, status, state, source) VALUES (?, 'S', ?, ?, 'ok', ?, '{}')").run(e, date, ordre, state).lastInsertRowid;
    const bonne = ed('wikipedia', 0, 'hommes');
    // Toutes les étapes de 1978, la 5e à une date qui n'est pas la sienne.
    // La 7e en brouillon, la 8e en échec : pas de fiche à lier.
    const ids = towns.map((t, i) => st(bonne, t.number, i === 4 ? '1999-01-01' : t.date, i === 6 ? 'draft' : i === 7 ? 'error' : 'done'));
    const decalee = ids[4];
    const nonGenerees = [ids[6], ids[7]];
    const main = ed(null, 1, 'hommes');
    const aLaMain = st(main, 1, towns[0].date);
    const femmes = ed('wikipedia', 0, 'femmes');
    const autreCourse = st(femmes, 1, towns[0].date);
    const libre = db.prepare("INSERT INTO stages (name, date, stage_order, status, state) VALUES ('L', ?, 1, 'ok', 'done')").run(towns[0].date).lastInsertRowid;
    const r = reconstitutions(db);
    // La route rend le même index ; la fiche d'un prologue non transcrit ne porte pas de lien.
    const { app } = require('./backend/server');
    const srv = app.listen(0, '127.0.0.1');
    await new Promise((ok) => srv.once('listening', ok));
    const base = 'http://127.0.0.1:' + srv.address().port;
    const parRoute = await (await fetch(base + '/api/reconstitutions')).json();
    const fiche16 = await (await fetch(base + '/api/stages/' + r['1978']['16'])).json();
    const fichePrologue = await (await fetch(base + '/api/stages/' + ids[0])).json();
    srv.close();
    console.log(JSON.stringify({ r, parRoute, it16: fiche16.itineraire, itPrologue: fichePrologue.itineraire || null, nonGenerees, ids, cles: ids.map((i) => stageKey(db, i)), decalee, aLaMain, autreCourse, libre, pages: ep.editionPage(1978).stages.map((s) => s.key) }));
    require('./backend/db').closeDb();
    })();`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, ETAPEFORGE_DATA_DIR: dir } }).trim().split('\n').pop());
  assert.deepStrictEqual(Object.keys(out.r), ['1978']);
  const vus = Object.values(out.r['1978']);
  // Toutes les étapes de 1978 sauf celle à la date décalée et le prologue,
  // que l'itinéraire de 1978 ne transcrit pas.
  assert.ok(out.cles.some((k) => k && k.key === '0'), 'stageKey reconnaît le prologue');
  assert.strictEqual(vus.length, out.ids.length - 4, 'ni décalée, ni prologue, ni brouillon, ni échec');
  assert.deepStrictEqual(out.parRoute, out.r, 'GET /api/reconstitutions rend l’index');
  assert.deepStrictEqual(out.it16, { year: 1978, key: '16' });
  assert.strictEqual(out.itPrologue, null, 'prologue non transcrit : pas de lien vers une « étape 0 »');
  // Les clés sont celles de la page d'édition : le lien retombe sur la bonne étape.
  for (const k of Object.keys(out.r['1978'])) assert.ok(out.pages.includes(k), `clé ${k} inconnue de la page 1978`);
  assert.ok(Object.keys(out.r['1978']).includes('1a') && Object.keys(out.r['1978']).includes('1b'), 'demi-étapes distinguées');
  for (const id of [out.decalee, out.aLaMain, out.autreCourse, out.libre, ...out.nonGenerees]) assert.ok(!vus.includes(id), `étape ${id} hors index`);
});
