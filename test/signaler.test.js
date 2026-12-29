'use strict';
// Issue #1133 : « signaler une erreur » depuis une commune, un col, une
// édition ou une étape, avec l'adresse de la page dans l'issue proposée.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EF = require('../frontend/common.js');
const { pageEdition } = require('../pipeline/pagesLisibles');
const { editionPage } = require('../pipeline/editionPages');

test('l’issue proposée porte l’adresse de la page, et rien d’autre', () => {
  const u = new URL(EF.lienSignaler('https://exemple.fr/col.html?id=col-galibier&x=a b'));
  assert.strictEqual(u.origin + u.pathname, 'https://github.com/Opaland/Tdf-generator/issues/new');
  assert.deepStrictEqual([...u.searchParams.keys()], ['title', 'body']);
  assert.strictEqual(u.searchParams.get('body'), 'Page : https://exemple.fr/col.html?id=col-galibier&x=a b\n\nCe qui est faux :\n');
});

test('les pages à signalement ont le lien et disent qu’il faut un compte GitHub', () => {
  for (const p of ['passages', 'col', 'edition', 'stage', 'coureurs']) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', `${p}.html`), 'utf8');
    assert.match(html, /<a data-signaler href="https:\/\/github\.com\/Opaland\/Tdf-generator\/issues\/new"[^>]*>La signaler sur GitHub<\/a> \(il faut un compte GitHub\)/, p);
  }
});

test('page lisible sans script : le lien nomme son adresse publique', () => {
  const { html } = pageEdition({ page: editionPage(1978), site: 'https://exemple.fr/' });
  const href = html.match(/<a href="(https:\/\/github\.com\/Opaland\/Tdf-generator\/issues\/new\?[^"]*)"/)[1];
  assert.match(new URL(href.replace(/&amp;/g, '&')).searchParams.get('body'), /^Page : https:\/\/exemple\.fr\/[^\n]*edition-1978\.html\n/);
});
