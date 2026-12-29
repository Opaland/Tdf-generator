'use strict';
// Le pli d'accents était recopié dans quatre fichiers, et « Œ »/« æ » n'y
// donnaient pas le même résultat.
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const col = require('../frontend/col.js');
const villes = require('../frontend/villes.js');
const recherche = require('../frontend/recherche.js');

test('même pli pour « Œ » et « æ » dans les cols, les villes et la recherche', () => {
  for (const [nom, plie] of [['Œuf', 'oeuf'], ['œuf', 'oeuf'], ['Ægerter', 'aegerter'], ['Lærdal', 'laerdal'], ['Côte d’Œuf', 'cote d oeuf'], ['Đorđe Łąka Bø Straße', 'dorde laka bo strasse']]) {
    assert.strictEqual(EF.plier(nom), plie);
    assert.strictEqual(col.fold(nom), plie, `col ${nom}`);
    assert.strictEqual(villes.fold(nom), plie, `villes ${nom}`);
    assert.strictEqual(recherche.norme(nom), plie, `recherche ${nom}`);
  }
  assert.strictEqual(recherche.norme('St Œuf'), 'saint oeuf');
});

test('un seul pli : plus de copie dans les quatre pages', () => {
  for (const f of ['col.js', 'cols.js', 'villes.js', 'recherche.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'frontend', f), 'utf8'), /normalize\('NFD'\)/, f);
  }
});
