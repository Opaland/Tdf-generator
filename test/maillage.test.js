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
