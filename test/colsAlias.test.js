'use strict';
// Une fiche de col par lieu (issue #921, story 46.6) : la table
// pipeline/data/cols_alias.json réunit les fiches qu'un même lieu a reçues
// sous plusieurs libellés.
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');
global.EF = require('../frontend/common.js');
const C = require('../frontend/col.js');
const { pagesPartage, cheminsSitemap } = require('../pipeline/partage');
const toitDuTour = require('../pipeline/toitDuTour');

const P = (label, lat, lon, extra = {}) => ({ label, km: 10, kind: 'col', lat, lon, placed: true, ...extra });
const one = (year, towns, stage = '1') => ({ [year]: { stages: { [stage]: { towns: [{ label: 'Départ', km: 0, lat: 44, lon: 5 }, ...towns] } } } });
const VIDE = { memes: [], distincts: [] };

const ED = {
  ...one(1958, [P('Observatoire', 44.1741, 5.2789, { note: '1895 m imprimés' })]),
  ...one(1965, [P('Mont Ventoux', 44.1741, 5.2788, { note: '1912 m imprimés' })]),
  ...one(1970, [P('Le Mont Ventoux', 44.1741, 5.2788), P('Col Ailleurs', 45, 6)]),
};
const TABLE = { memes: [{ ids: ['mont-ventoux', 'observatoire'], motif: 'test' }], distincts: [] };

test('sans table : deux fiches ; avec : une fiche, qui garde l’identifiant, le nom et la nature de la première', () => {
  assert.deepStrictEqual(ep.colsIndex(ED, VIDE).cols.map((c) => c.id), ['observatoire', 'mont-ventoux', 'col-ailleurs']);
  const cols = ep.colsIndex(ED, TABLE).cols;
  assert.deepStrictEqual(cols.map((c) => c.id), ['mont-ventoux', 'col-ailleurs']);
  const v = cols[0];
  // Le nom est le premier libellé propre à la fiche, pas celui de 1958.
  assert.strictEqual(v.name, 'Mont Ventoux');
  assert.deepStrictEqual(v.alias, ['observatoire']);
  assert.deepStrictEqual(v.autres_noms, ['Observatoire']);
  assert.deepStrictEqual(v.passages.map((p) => [p.year, p.label, p.altitude_m]), [[1958, 'Observatoire', 1895], [1965, undefined, 1912], [1970, undefined, null]]);
  // Une fiche non réunie ne porte ni alias ni autres noms.
  assert.ok(!('alias' in cols[1]) && !('autres_noms' in cols[1]));
});

test('le tableau d’une étape renvoie à la fiche réunie', () => {
  const ids = ep.colIds(ED, TABLE);
  assert.strictEqual(ids.get('1958/1/1'), 'mont-ventoux');
  assert.strictEqual(ids.get('1965/1/1'), 'mont-ventoux');
  assert.strictEqual(ep.colIds(ED, VIDE).get('1958/1/1'), 'observatoire');
});

test('nom imposé par la table ; tête absente des données : rien n’est réuni', () => {
  const nomme = ep.colsIndex(ED, { memes: [{ ids: ['mont-ventoux', 'observatoire'], nom: 'Mont Ventoux (sommet)' }] }).cols[0];
  assert.strictEqual(nomme.name, 'Mont Ventoux (sommet)');
  const sansTete = ep.colsIndex(ED, { memes: [{ ids: ['col-inconnu', 'observatoire', 'mont-ventoux'] }] }).cols;
  assert.deepStrictEqual(sansTete.map((c) => c.id), ['observatoire', 'mont-ventoux', 'col-ailleurs']);
});

test('une arrivée d’étape au nom d’une fiche réunie rejoint la fiche qui l’a reçue', () => {
  const ed = { ...ED, 1980: { stages: { 5: { towns: [{ label: 'Départ', km: 0, lat: 44, lon: 5 }, { label: 'Observatoire', km: 100, lat: 44.1741, lon: 5.2789 }] } } } };
  const v = ep.colsIndex(ed, TABLE).cols.find((c) => c.id === 'mont-ventoux');
  assert.deepStrictEqual(v.arrivees.map((a) => [a.year, a.stage]), [[1980, '5']]);
  assert.strictEqual(v.passages.length, 3);
});

test('données réelles : la table ne cite que des fiches existantes, chacune une fois', () => {
  const table = JSON.parse(require('node:fs').readFileSync(ep.ALIAS_FILE, 'utf8'));
  const brut = new Set(ep.colsIndex(ep.readEditions(), VIDE).cols.map((c) => c.id));
  const vus = new Set();
  for (const m of table.memes) {
    assert.ok(m.ids.length >= 2 && m.motif, `réunion sans motif ou d'une seule fiche : ${m.ids}`);
    for (const id of m.ids) {
      assert.ok(brut.has(id), `fiche inconnue dans memes : ${id}`);
      assert.ok(!vus.has(id), `fiche citée deux fois dans memes : ${id}`);
      vus.add(id);
    }
  }
  const final = new Set(ep.colsIndex().cols.map((c) => c.id));
  for (const d of table.distincts) {
    assert.ok(d.ids.length === 2 && d.motif, `paire distincte mal formée : ${d.ids}`);
    for (const id of d.ids) assert.ok(final.has(id), `fiche inconnue (ou réunie) dans distincts : ${id}`);
  }
});

test('données réelles : aucun passage perdu ni doublé, anciens identifiants tous repris', () => {
  const brut = ep.colsIndex(ep.readEditions(), VIDE).cols;
  const cols = ep.colsIndex().cols;
  const n = (l) => l.reduce((s, c) => s + c.passages.length, 0);
  assert.strictEqual(n(cols), n(brut));
  assert.ok(cols.length < brut.length);
  const ids = new Set(cols.map((c) => c.id));
  const alias = cols.flatMap((c) => c.alias || []);
  assert.strictEqual(new Set(alias).size, alias.length);
  for (const a of alias) assert.ok(!ids.has(a), `ancien identifiant encore porté par une fiche : ${a}`);
  // Sans la table, une fiche peut déjà porter l'ancien identifiant d'une
  // fiche sans position scindée par lieu (issue #942).
  assert.deepStrictEqual([...ids, ...alias].sort(), [...brut.flatMap((c) => [c.id, ...(c.alias || [])]), ...Object.keys(require('../pipeline/data/cols_alias.json').anciens)].sort());
  // Les cas de l'issue.
  const f = (id) => cols.find((c) => c.id === id);
  assert.ok(f('pla-adet').alias.includes('saint-lary-soulan-pla-adet'));
  assert.ok(f('puy-dome').alias.includes('clermont-ferrand-puy-dome'));
  assert.strictEqual(f('cote-mur-bretagne').alias.length, 3);
  assert.strictEqual(f('cote-mur-bretagne').name, 'Côte de Mûr-de-Bretagne');
});

test('données réelles : deux fiches posées à moins de 100 m sont tranchées dans la table', () => {
  const table = JSON.parse(require('node:fs').readFileSync(ep.ALIAS_FILE, 'utf8'));
  const distincts = new Set(table.distincts.map((d) => [...d.ids].sort().join('|')));
  const cols = ep.colsIndex().cols.filter((c) => Number.isFinite(c.lat));
  const libres = [];
  for (let i = 0; i < cols.length; i++) {
    for (let j = i + 1; j < cols.length; j++) {
      if (ep.distKm(cols[i].lat, cols[i].lon, cols[j].lat, cols[j].lon) > ep.ARRIVEE_KM) continue;
      if (!distincts.has([cols[i].id, cols[j].id].sort().join('|'))) libres.push(`${cols[i].id} / ${cols[j].id}`);
    }
  }
  assert.deepStrictEqual(libres, [], 'même lieu (memes) ou lieux distincts (distincts) : à trancher dans cols_alias.json');
});

test('page : ancien identifiant, recherche par un autre libellé, libellé du profil échappé', () => {
  const cols = ep.colsIndex(ED, TABLE).cols;
  assert.deepStrictEqual([C.trouver(cols, 'observatoire').col.id, C.trouver(cols, 'observatoire').ancien], ['mont-ventoux', true]);
  assert.strictEqual(C.trouver(cols, 'mont-ventoux').ancien, false);
  assert.strictEqual(C.trouver(cols, 'zzz'), null);
  assert.deepStrictEqual(C.search(cols, 'observ').map((c) => c.id), ['mont-ventoux']);
  assert.strictEqual(C.autresNomsText(cols[0]), 'Aussi imprimé sur les profils sous le nom « Observatoire » : même lieu, une seule fiche.');
  assert.strictEqual(C.autresNomsText(cols[1]), '');
  assert.match(C.passageHtml(cols[0].passages[0]), /« Observatoire »/);
  assert.doesNotMatch(C.passageHtml(cols[0].passages[1]), /«/);
  assert.match(C.rowHtml(cols[0]), /aussi « Observatoire »/);
  assert.doesNotMatch(C.rowHtml(cols[1]), /aussi/);
  assert.ok(!C.rowHtml({ ...cols[0], autres_noms: ['<b>x</b>'] }).includes('<b>'));
  const html = C.passageHtml({ year: 1958, stage: '1', km: 1, km_printed: true, label: '<img src=x>' });
  assert.ok(!html.includes('<img'));
});

test('partage : l’ancienne adresse mène à la fiche réunie et reste hors du sitemap', () => {
  const pages = pagesPartage({ editions: [], cols: ep.colsIndex(ED, TABLE).cols, site: 'https://exemple.test/' });
  const ancienne = pages.find((p) => p.chemin.endsWith('col-observatoire.html'));
  assert.strictEqual(ancienne.ancienne, true);
  // Story 50.1 : vers la page complète de la fiche réunie, lisible sans script.
  assert.match(ancienne.html, /url=\.\.\/partage\/col-mont-ventoux\.html"/);
  assert.match(ancienne.html, /rel="canonical" href="https:\/\/exemple\.test\/[^"]*col-mont-ventoux\.html"/);
  assert.deepStrictEqual(cheminsSitemap(pages), pages.filter((p) => !p.chemin.endsWith('col-observatoire.html')).map((p) => p.chemin));
  assert.strictEqual(cheminsSitemap(pages).length, 2);
});

test('toit du Tour : le premier au sommet se retrouve par le libellé du passage, et le toit garde ce libellé', () => {
  const idx = ep.colsIndex(ED, TABLE);
  const wiki = { source: { url: 'https://exemple.test/toits', revision: 1 }, toits: [{ year: 1958, stage: '1', col: 'Observatoire', premier: { nom: 'Charly Gaul', pays: 'LUX' } }] };
  const v = toitDuTour.colsAvecPremiers(idx, wiki).cols.find((c) => c.id === 'mont-ventoux');
  assert.strictEqual(v.passages[0].premier_au_sommet.nom, 'Charly Gaul');
  assert.ok(!v.passages[1].premier_au_sommet);
  assert.strictEqual(toitDuTour.toitsCures(idx, new Map()).get(1958).col, 'Observatoire');
  assert.strictEqual(toitDuTour.toitsCures(idx, new Map()).get(1958).col_id, 'mont-ventoux');
});

test('une côte placée au village éponyme le reste quand sa fiche est réunie à une fiche sans position', () => {
  const C2 = (label, extra) => ({ label, km: 10, kind: 'côte', ...extra });
  const ed = { ...one(1970, [C2('Côte de Tête')]), ...one(1971, [C2('Tête (côte)', { geocodeAs: 'Tête' })]) };
  const avant = ep.colsIndex(ed, VIDE).cols;
  assert.deepStrictEqual(avant.map((c) => [c.id, c.at_village]), [['cote-tete', undefined], ['tete-cote', true]]);
  const [c] = ep.colsIndex(ed, { memes: [{ ids: ['cote-tete', 'tete-cote'] }] }).cols;
  assert.strictEqual(c.at_village, true);
});

test('données réelles : les cols cités par la frise des premières existent encore', () => {
  const ids = new Set(ep.colsIndex().cols.map((c) => c.id));
  const premieres = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'pipeline', 'data', 'premieres.json'), 'utf8'));
  const cols = (function cherche(o, out = []) {
    if (Array.isArray(o)) o.forEach((x) => cherche(x, out));
    else if (o && typeof o === 'object') { if (Array.isArray(o.cols)) o.cols.forEach((c) => out.push(c.id)); Object.values(o).forEach((x) => cherche(x, out)); }
    return out;
  }(premieres));
  assert.ok(cols.includes('col-republique'));
  for (const id of cols) assert.ok(ids.has(id), `premieres.json cite une fiche de col disparue : ${id}`);
});
