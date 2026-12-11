'use strict';
// Frise des « premières fois » (issue #776, story 44.2).
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-premieres-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const P = require('../pipeline/premieres');
const ep = require('../pipeline/editionPages');

global.EF = require('../frontend/common.js');
const EFPremieres = require('../frontend/premieres.js');

const brut = JSON.parse(fs.readFileSync(P.FILE, 'utf8'));

test('aucune entrée sans source : chaque entrée du fichier est publiée, avec une source https admise et sa date de lecture', () => {
  const f = P.premieres();
  assert.strictEqual(f.entrees.length, brut.entrees.length, 'une entrée invalide serait omise en silence');
  for (const e of brut.entrees) {
    assert.ok(P.sourceAdmise(e.source_url), `${e.id} : source ${e.source_url}`);
    assert.match(e.lu, /^\d{4}-\d\d-\d\d$/);
    assert.ok(!/ledicodutour/i.test(JSON.stringify(e)), `${e.id} : rien du Dico du Tour`);
  }
});

test('chaque lien publié mène à une page existante (édition curée, étape transcrite, fiche de col)', () => {
  const annees = new Set(ep.editionIndex().map((x) => x.year));
  const cols = new Set(ep.colsIndex().cols.map((c) => c.id));
  let n = 0;
  for (const e of P.premieres().entrees) {
    for (const l of e.liens) {
      n++;
      // Relatif : le site public est servi sous un sous-chemin, data/ n'est pas réécrit.
      assert.ok(!/^\/|^[a-z]+:/i.test(l.href), `lien relatif attendu : ${l.href}`);
      const u = new URL(l.href, 'http://x/');
      if (u.pathname === '/edition.html') {
        const y = Number(u.searchParams.get('annee'));
        assert.ok(annees.has(y), l.href);
        const k = u.searchParams.get('etape');
        if (k) assert.ok(ep.editionPage(y).stages.some((s) => s.key === k), l.href);
      } else {
        assert.strictEqual(u.pathname, '/col.html', l.href);
        assert.ok(cols.has(u.searchParams.get('id')), l.href);
      }
    }
  }
  assert.ok(n >= 10);
});

test('chronologie : par année, puis dans l’ordre du fichier', () => {
  const ids = P.premieres().entrees.map((e) => e.id);
  assert.ok(ids.indexOf('premier-tour') < ids.indexOf('premier-col'));
  const annees = P.premieres().entrees.map((e) => e.annee);
  assert.deepStrictEqual(annees, [...annees].sort((a, b) => a - b));
});

test('entrée sans source admise, doublon ou champ malformé : omise ; lien vers une page absente : retiré', () => {
  const base = { id: 'a', annee: 1960, titre: 'Titre', texte: 'Une phrase.', source_url: 'https://fr.wikipedia.org/wiki/X', lu: '2026-12-11' };
  const idx = { annees: new Set([1960]), cols: new Set(['col-x']) };
  const f = P.premieres({ entrees: [
    base,
    { ...base, id: 'a' },
    { ...base, id: 'b', source_url: 'http://fr.wikipedia.org/wiki/X' },
    { ...base, id: 'c', source_url: 'javascript:alert(1)' },
    { ...base, id: 'd', source_url: 'https://www.ledicodutour.com/x' },
    { ...base, id: 'd2', source_url: 'https://user:p@fr.wikipedia.org/wiki/X' },
    { ...base, id: 'd3', source_url: 'https://fr.wikipedia.org:444/wiki/X' },
    { ...base, id: 'd4', source_url: 'https://fr.wikipedia.org.evil.example/wiki/X' },
    { ...base, id: 'e', lu: undefined },
    { ...base, id: 'f', texte: '<b>x</b>' },
    { ...base, id: 'g', annee: 1961, cols: [{ id: 'col-x', nom: 'Col X' }, { id: 'col-absent', nom: 'Absent' }] },
  ] }, idx);
  assert.deepStrictEqual(f.entrees.map((e) => e.id), ['a', 'g']);
  assert.deepStrictEqual(f.entrees[1].liens, [{ libelle: 'Col X', href: 'col.html?id=col-x' }], 'édition 1961 non curée, col absent : pas de lien');
});

test('étape absente de l’édition curée : lien vers l’édition seule', () => {
  const l = P.liensExistants({ annee: 1975, etape: '99' });
  assert.deepStrictEqual(l, [{ libelle: 'Édition 1975', href: 'edition.html?annee=1975' }]);
});

test('page : chaque champ échappé, source et date de lecture affichées', () => {
  const html = EFPremieres.html({ entrees: [{ id: 'x"><i>', annee: 1903, titre: '<script>t</script>', texte: '<img src=x>', source: 'https://fr.wikipedia.org/wiki/A?"><b>', lu: '2026-12-11',
    liens: [{ libelle: '<svg>', href: '/col.html?id="><u>' }] }] });
  assert.ok(!/<(script|img|svg|i|b|u)\b/.test(html), html);
  assert.match(html, /lue le 11\/12\/2026/);
});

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

test('GET /api/premieres : même vue que data/premieres.json', async () => {
  const res = await fetch(`${base}/api/premieres`);
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), P.premieres());
});
