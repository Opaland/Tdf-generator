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

// Le pied de page garde l'attribution complète, routeurs compris : la
// politique d'usage d'OSRM demande d'afficher la source des routes
// (NOTICE.md) — question juridique, pas de vocabulaire (relecture adverse).
test('pied de page public : attribution complète et renvoi à NOTICE.md', () => {
  assert.match(lire('scripts/build-site.js'), /attributions: ATTRIBUTIONS,/);
  const EF = require('../frontend/common.js');
  assert.match(EF.footerHtml({ attributions: 'x' }, true), /NOTICE\.md/);
});

test('bandeau du site public : aucune commande d’installation', () => {
  const src = lire('frontend/common.js');
  const i = src.indexOf('if (window.EF_STATIC) {\n        const note');
  assert.ok(i > 0);
  assert.doesNotMatch(src.slice(i, i + 900), /npm (install|run)|git clone/);
});

test('textes déjà stockés : anecdotes et chemins internes retirés à la publication', () => {
  const { textePublic, jsonPublic } = require('../pipeline/textePublic');
  const ancien = "34,5 km à vol d'oiseau — au-delà de ~12 km, le routeur peut improviser un chemin plausible mais faux " +
    'entre les deux (trouvaille Tour 1992 étape 10 : détour par Nidervisse/Porcelette, jamais empruntés par la course). Envisager…';
  const t = textePublic(ancien);
  assert.doesNotMatch(t, /trouvaille|Nidervisse|1992/);
  assert.match(t, /entre les deux\. Envisager/);
  assert.strictEqual(textePublic('parcours curés (pipeline/data/historic_routes.json), d’après Wikipédia'), 'parcours curés (historic_routes.json), d’après Wikipédia');
  assert.strictEqual(textePublic('Distance générée'), 'Distance reconstituée');
  assert.strictEqual(textePublic('Col du Galibier (2642 m)'), 'Col du Galibier (2642 m)', 'parenthèses ordinaires gardées');
  assert.deepStrictEqual(JSON.parse(jsonPublic({ a: [{ label: 'Distance générée', n: 3 }] })), { a: [{ label: 'Distance reconstituée', n: 3 }] });
  assert.match(lire('scripts/build-site.js'), /const writeJson = \(rel, obj\) => write\(rel, jsonPublic\(obj\)\)/);
});
