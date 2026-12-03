'use strict';
// Issue #709 : lien « Aller au contenu » au premier Tab de chaque page, vers
// le <main> ; bandeaux insérés dans <main> (règle axe « region »).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'common.js'), 'utf8');
const corps = (nom) => src.slice(src.indexOf(`${nom}(`), src.indexOf(`${nom}(`) + 4000);

test('initChrome pose un lien d’évitement avant l’en-tête, vers le <main>', () => {
  const c = corps('async initChrome');
  assert.match(c, /a\.className = 'skip-link'/);
  assert.match(c, /a\.textContent = 'Aller au contenu'/);
  assert.match(c, /a\.href = `#\$\{main\.id\}`/);
  assert.match(c, /!document\.querySelector\('\.skip-link'\)/, 'jamais en double');
  assert.match(c, /main\.id = main\.id \|\| 'contenu'/);
  // Inséré par prepend après l'en-tête : il se retrouve donc avant lui.
  assert.ok(c.indexOf('document.body.prepend(a)') > c.indexOf('document.body.prepend(header)'), 'lien avant l’en-tête dans le DOM');
});

test('bandeaux insérés dans <main>, après l’en-tête seulement sans <main>', () => {
  const EF = require('../frontend/common.js');
  const appels = [];
  const main = { prepend: (el) => appels.push(['main', el]) };
  const header = { after: (el) => appels.push(['header', el]) };
  const avant = global.document;
  try {
    global.document = { querySelector: (s) => (s === 'main' ? main : null) };
    EF.insererBandeau(header, 'b1');
    global.document = { querySelector: () => null };
    EF.insererBandeau(header, 'b2');
  } finally {
    global.document = avant;
  }
  assert.deepStrictEqual(appels, [['main', 'b1'], ['header', 'b2']]);
  // Un seul chemin d'insertion : aucun header.after hors de cet assistant.
  assert.strictEqual((src.match(/header\.after\(/g) || []).length, 1);
});

test('chaque page a un <main>', () => {
  const dir = path.join(__dirname, '..', 'frontend');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html'))) {
    assert.match(fs.readFileSync(path.join(dir, f), 'utf8'), /<main[\s>]/, f);
  }
});
