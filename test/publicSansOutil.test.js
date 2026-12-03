'use strict';
// Issue #694 : le site public ne parle qu'au lecteur — ni commandes ni
// vocabulaire d'outil (« Importer », « générée », « pipeline », « checks »,
// « osrm », « brouter », « trouvaille ») ; l'éditeur local garde ses outils.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sansCommentaires = (src) => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

test('messages des contrôles : aucune anecdote de curation (Tour 1992, Buckwald…)', () => {
  const src = sansCommentaires(lire('pipeline/checks.js'));
  for (const re of [/trouvaille/i, /Buckwald/, /Nidervisse/, /Porcelette/]) assert.doesNotMatch(src, re);
});

test('mode statique : classe ef-static posée, blocs d’outil masqués', () => {
  assert.match(lire('scripts/build-site.js'), /document\.documentElement\.classList\.add\('ef-static'\)/);
  assert.match(lire('frontend/style.css'), /html\.ef-static \.outil-local\s*\{\s*display:\s*none/);
  const html = lire('frontend/archives.html');
  for (const id of ['btn-import', 'btn-import-all', 'mythic-grid']) {
    const i = html.indexOf(`id="${id}"`);
    assert.ok(i > 0, id);
    const avant = html.slice(0, i);
    const ouvre = avant.lastIndexOf('outil-local');
    assert.ok(ouvre > 0 && ouvre > avant.lastIndexOf('</section>') && ouvre > avant.lastIndexOf('<h2'), `${id} dans un bloc .outil-local`);
  }
  assert.doesNotMatch(html.replace(/<[^>]*class="[^"]*outil-local[^"]*"[\s\S]*?<\/(div|p|section)>/g, ''), /demo:2027/);
});

test('badge d’état : « reconstituée » sur le site public, « générée » dans l’éditeur', () => {
  const EF = require('../frontend/common.js');
  global.window = {};
  try {
    assert.match(EF.stateBadge('done'), /générée/);
    global.window.EF_STATIC = true;
    assert.match(EF.stateBadge('done'), /reconstituée/);
    assert.doesNotMatch(EF.stateBadge('done', { ok: false }), /générée/);
  } finally {
    delete global.window;
  }
});

test('pied de page public : sources sans noms de routeurs, renvoi à NOTICE.md', () => {
  const { ATTRIBUTIONS_PUBLIQUES } = require('../backend/exports');
  assert.doesNotMatch(ATTRIBUTIONS_PUBLIQUES, /brouter|osrm/i);
  assert.match(ATTRIBUTIONS_PUBLIQUES, /OpenStreetMap/);
  assert.match(ATTRIBUTIONS_PUBLIQUES, /Dico du Tour \(ledicodutour\.com\)/);
  assert.match(lire('scripts/build-site.js'), /attributions: ATTRIBUTIONS_PUBLIQUES/);
  const EF = require('../frontend/common.js');
  assert.match(EF.footerHtml({ attributions: 'x' }, true), /NOTICE\.md/);
});

test('bandeau du site public : aucune commande d’installation', () => {
  const src = lire('frontend/common.js');
  const i = src.indexOf('if (window.EF_STATIC) {\n        const note');
  assert.ok(i > 0);
  assert.doesNotMatch(src.slice(i, i + 900), /npm (install|run)|git clone/);
});
