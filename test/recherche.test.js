'use strict';
// Recherche unique du site (story 44.13, issue #778) : index compact tiré
// des index publiés, recherche dans le navigateur.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const R = require('../frontend/recherche.js');
const { rechercheIndex, TYPES_COL } = require('../pipeline/recherche');
const { editionIndex, passagesIndex, colsIndex } = require('../pipeline/editionPages');
const { villesEtapes } = require('../pipeline/villesEtapes');

test('index : mêmes comptes que les index du site', () => {
  const i = rechercheIndex();
  const p = passagesIndex();
  assert.strictEqual(i.editions.length, editionIndex().length);
  assert.strictEqual(i.etapes.length, Object.keys(p.stage_names).length);
  assert.strictEqual(i.villes.length, villesEtapes().villes.length);
  assert.strictEqual(i.cols.length, colsIndex().cols.length);
  const noms = new Set(p.places.filter((x) => !TYPES_COL.has(x[3])).map((x) => x[0]));
  assert.strictEqual(i.lieux.length, noms.size);
  assert.deepStrictEqual(i.compte, { editions: i.editions.length, etapes: i.etapes.length, villes: i.villes.length, cols: i.cols.length, lieux: i.lieux.length });
  assert.ok(i.editions.length > 50 && i.cols.length > 1000 && i.lieux.length > 5000, 'index non vide');
  // Passages des homonymes additionnés : le total des lieux est celui de passages.json.
  const total = p.places.filter((x) => !TYPES_COL.has(x[3])).reduce((s, x) => s + x[4].length, 0);
  assert.strictEqual(i.lieux.reduce((s, l) => s + l[1], 0), total);
  // Chaque identifiant mène à une fiche existante.
  const ids = new Set(colsIndex().cols.map((c) => c.id));
  assert.ok(i.cols.every((c) => ids.has(c[0])));
  assert.strictEqual(rechercheIndex(), i, 'calculé une fois');
});

test('norme : accents, casse, tirets, apostrophes, St et Ste', () => {
  assert.strictEqual(R.norme('Saint-Étienne'), 'saint etienne');
  assert.strictEqual(R.norme('ST  flour'), 'saint flour');
  assert.strictEqual(R.norme('Ste-Marie-de-Campan'), 'sainte marie de campan');
  assert.strictEqual(R.norme("L'Alpe d’Huez"), 'l alpe d huez');
  assert.strictEqual(R.norme('Œuf, Bœuf'), 'oeuf boeuf');
  assert.strictEqual(R.norme('Stains'), 'stains', '« st » seulement en mot entier');
  assert.strictEqual(R.norme(null), '');
});

const INDEX = {
  editions: [1975, 1976],
  etapes: [['1975/12', 'Albi → Saint-Flour'], ['1976/3', 'Pau → <b>Luchon</b>']],
  villes: [['saint-flour-15', 'Saint-Flour', '15', 9], ['pau-64', 'Pau', '64', 75], ['paris-75', 'Paris', '75', 150]],
  cols: [['galibier', 'Col du Galibier', 'col', 60], ['petit-galibier', 'Petit-Galibier', 'col', 1], ['a', 'Côte de Pau', 'côte', 2]],
  lieux: [['Saint-Flour', 7], ['Pau', 80], ['Pauillac', 3], ['Paulhac', 1], ['Paulx', 1], ['Pavie', 2], ['Payolle', 9], ['Passy', 2], ['Paray', 1]],
};

test('chercher : chaque mot tapé commence un mot du nom, groupes ordonnés', () => {
  const e = R.entrees(INDEX);
  assert.strictEqual(e.length, 2 + 2 + 3 + 3 + 9);
  const g = R.chercher(e, 'st flour');
  assert.deepStrictEqual(g.map((x) => [x.groupe, x.total]), [['villes', 1], ['lieux', 1], ['etapes', 1]]);
  assert.strictEqual(g[0].items[0].href, '/villes.html?id=saint-flour-15');
  assert.strictEqual(g[2].items[0].href, '/edition.html?annee=1975&etape=12');
  assert.strictEqual(g[1].items[0].href, '/passages.html?q=Saint-Flour');
  // Début de mot, pas milieu : « lour » ne trouve pas Saint-Flour.
  assert.deepStrictEqual(R.chercher(e, 'lour'), []);
  assert.strictEqual(R.chercher(e, 'FLOUR').length, 3, 'un mot du nom suffit, sans casse');
  assert.deepStrictEqual(R.chercher(e, 'flour albi').map((x) => x.groupe), ['etapes'], 'tous les mots sont exigés');
  // Année : l'édition, puis ses étapes.
  assert.deepStrictEqual(R.chercher(e, '1975').map((x) => [x.groupe, x.items[0].label]), [['editions', 'Tour de France 1975'], ['etapes', 'Albi → Saint-Flour']]);
  assert.strictEqual(R.chercher(e, '1975')[0].items[0].href, '/edition.html?annee=1975');
  // Moins de deux caractères : rien.
  assert.deepStrictEqual(R.chercher(e, 'p'), []);
  assert.deepStrictEqual(R.chercher(e, '  '), []);
});

test('chercher : nom exact d’abord, puis début, puis poids ; borne par groupe', () => {
  const e = R.entrees(INDEX);
  const cols = R.chercher(e, 'galibier').find((x) => x.groupe === 'cols');
  assert.deepStrictEqual(cols.items.map((x) => x.label), ['Col du Galibier', 'Petit-Galibier'], 'à rang égal, le plus de passages');
  const lieux = R.chercher(e, 'pa').find((x) => x.groupe === 'lieux');
  assert.strictEqual(lieux.total, 8);
  assert.strictEqual(lieux.items.length, R.MAX);
  assert.strictEqual(lieux.items[0].label, 'Pau', 'le plus de passages parmi les débuts');
  const exact = R.chercher(e, 'pau').find((x) => x.groupe === 'lieux');
  assert.deepStrictEqual(exact.items.map((x) => x.label), ['Pau', 'Pauillac', 'Paulhac', 'Paulx'], 'le nom exact passe devant');
  assert.strictEqual(R.chercher(e, 'pa', 2).find((x) => x.groupe === 'lieux').items.length, 2);
  // Le groupe du nom exact passe devant ; à égalité, l'ordre fixe (cols avant villes).
  assert.deepStrictEqual(R.chercher(e, 'pau').map((x) => x.groupe), ['villes', 'lieux', 'cols', 'etapes']);
  assert.deepStrictEqual(R.chercher(e, 'galibier').map((x) => x.groupe), ['cols']);
  const egal = R.entrees({ villes: [['v', 'Col du Galibier', '', 2]], cols: [['c', 'Col du Galibier', 'col', 60]] });
  assert.deepStrictEqual(R.chercher(egal, 'galibier').map((x) => x.groupe), ['cols', 'villes']);
});

test('rendu : texte des données échappé, reste compté, états vides', () => {
  const EF = require('../frontend/common.js');
  const e = R.entrees(INDEX);
  const html = R.resultatsHtml(R.chercher(e, 'luchon'), 'luchon', EF.esc);
  assert.ok(!html.includes('<b>Luchon</b>') && html.includes('&lt;b&gt;Luchon&lt;/b&gt;'));
  assert.match(html, /<a href="\/edition\.html\?annee=1976&amp;etape=3">/);
  const pa = R.chercher(e, 'pa');
  assert.match(R.resultatsHtml(pa, 'pa', EF.esc), /et 2 autres : précisez la recherche/);
  assert.match(R.resultatsHtml([], '<i>zz', EF.esc), /Rien pour « &lt;i&gt;zz »/);
  assert.match(R.resultatsHtml([], 'z', EF.esc), /deux lettres au moins/);
  assert.strictEqual(R.annonce(pa, 'pa'), `${pa.reduce((s, g) => s + g.total, 0)} résultats`);
  assert.strictEqual(R.annonce([], 'zz'), 'Aucun résultat');
  assert.strictEqual(R.annonce([], 'z'), '');
});

test('en-tête : un bouton hors de la navigation ; script et index chargés à la demande seulement', () => {
  const dir = path.join(__dirname, '../frontend');
  const common = fs.readFileSync(path.join(dir, 'common.js'), 'utf8');
  const nav = common.match(/<nav id="site-nav"[\s\S]*?<\/nav>/)[0];
  assert.ok(!nav.includes('nav-recherche'), 'le bouton n’est pas une sixième entrée');
  assert.match(common, /<\/nav>\s+<button class="nav-recherche" id="nav-recherche" type="button"/);
  assert.strictEqual(require('../frontend/common.js').navLinks(true).length, 5);
  // Aucune page ne charge recherche.js ; common.js ne lit l'index nulle part.
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    assert.ok(!fs.readFileSync(path.join(dir, f), 'utf8').includes('recherche.js'), f);
  }
  assert.strictEqual(common.split("'recherche.js'").length - 1, 1, 'un seul point de chargement, dans ouvrirRecherche');
  assert.ok(!/EF\.api\([^)]*recherche/.test(common), 'l’index n’est lu que par recherche.js');
  assert.match(common, /p === 'api\/recherche'\) file = 'data\/recherche\.json'/);
});
