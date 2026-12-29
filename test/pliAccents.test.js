'use strict';
// Le pli d'accents était recopié dans quatre fichiers, et « Œ »/« æ » n'y
// donnaient pas le même résultat.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const col = require('../frontend/col.js');
const villes = require('../frontend/villes.js');
const recherche = require('../frontend/recherche.js');
const EFProfile = require('../frontend/profile.js');

test('même pli pour « Œ » et « æ » dans les cols, les villes et la recherche', () => {
  for (const [nom, plie] of [['Œuf', 'oeuf'], ['œuf', 'oeuf'], ['Ægerter', 'aegerter'], ['Lærdal', 'laerdal'], ['Côte d’Œuf', 'cote d oeuf'], ['Đorđe Łąka Bø Straße', 'dorde laka bo strasse']]) {
    assert.strictEqual(EF.plier(nom), plie);
    assert.strictEqual(col.fold(nom), plie, `col ${nom}`);
    assert.strictEqual(villes.fold(nom), plie, `villes ${nom}`);
    assert.strictEqual(recherche.norme(nom), plie, `recherche ${nom}`);
  }
  assert.strictEqual(recherche.norme('St Œuf'), 'saint oeuf');
});

test('un seul pli : aucune copie hors de common.js (issue #1129)', () => {
  const dir = path.join(__dirname, '..', 'frontend');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'common.js')) {
    assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /normalize\(['"]NF/, f);
  }
});

const passages = require('../frontend/passages.js');
const coureurs = require('../frontend/coureurs.js');
const { stageOptionsHtml } = require('../frontend/compare.js');
const decris = require('../frontend/decris.js');

/** cols.js n'exporte rien : exécuté tel que servi. */
function chercherCotes(nom, q) {
  const ctx = vm.createContext({ EF, EFProfile, document: { getElementById: () => null, querySelector: () => null, addEventListener: () => {} } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/cols.js'), 'utf8'), ctx);
  return ctx.chercherNom([{ name: nom }], q).length > 0;
}

/** Chaque recherche du site : le nom `nom` répond-il à la saisie `q` ? */
const RECHERCHES = {
  cols: (nom, q) => col.search([{ name: nom, passages: [] }], q).length > 0,
  catalogue: chercherCotes,
  villes: (nom, q) => villes.filtrer([{ nom }], q).length > 0,
  chezMoi: (nom, q) => passages.byName([[nom, 45, 5, 'ville', []]], q).length > 0,
  coureurs: (nom, q) => coureurs.filtrer([{ nom }], q).length > 0,
  comparateur: (nom, q) => stageOptionsHtml([{ id: 1, name: nom }], q).includes('<option value="1">'),
  site: (nom, q) => recherche.chercher(recherche.entrees({ lieux: [[nom, 1]] }), q).length > 0,
  decris: (nom, q) => decris.bilan({ cols: [q] }, { stage: {}, waypoints: [{ label: nom, lat: 1, lon: 1 }] })[0].statut === 'tenu',
};

test('mêmes cas pour chaque recherche : ligatures, lettres barrées, accents, apostrophes (issue #1129)', () => {
  const cas = [
    ['Œting', 'oeting'], ['Oeting', 'œting'], ['Lærdal', 'laerdal'], ['Sønderborg', 'sonderborg'],
    ['Łódź', 'lodz'], ['Saint-Étienne', 'saint etienne'], ['Alpe d’Huez', "alpe d'huez"], ['Alpe d\'Huez', 'alpe dhuez'],
  ];
  const rates = [];
  for (const [nom, q] of cas) {
    for (const [ou, porte] of Object.entries(RECHERCHES)) if (!porte(nom, q)) rates.push(`${ou} : « ${q} » ne trouve pas « ${nom} »`);
  }
  assert.deepStrictEqual(rates, []);
});

test('« Le Mont Ventoux » et « Mont-Ventoux » mènent à la fiche du col (issue #1129)', () => {
  const { rechercheIndex } = require('../pipeline/recherche');
  const index = rechercheIndex();
  const entrees = recherche.entrees(index);
  for (const q of ['Le Mont Ventoux', 'Mont-Ventoux']) {
    assert.ok(!index.lieux.some((l) => l[0] === q), `${q} n'est plus un lieu à part`);
    const g = recherche.chercher(entrees, q).find((x) => x.groupe === 'cols');
    assert.strictEqual(g.items[0].href, '/col.html?id=mont-ventoux', q);
  }
  const groupe = passages.regrouper(passages.byName([
    ['Mont Ventoux', 44.174, 5.2784, 'col', [[1951, '17', 1, 1]]],
    ['Le Mont Ventoux', 44.174, 5.2784, 'col', [[1974, '12', 1, 1]]],
  ], 'mont ventoux'));
  assert.strictEqual(groupe.length, 1, '« Chez moi » : un seul lieu');
});
