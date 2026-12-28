'use strict';
// Issues #1022 (pages sans script), #1024 (communes), #1025 (pages à lire).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
global.EF = require('../frontend/common.js');
const C = require('../pipeline/communesTraversees');

const FRONT = path.join(__dirname, '..', 'frontend');

test('#1022 : aucune page ne reste sur « Chargement… » sans script', () => {
  const pages = fs.readdirSync(FRONT).filter((f) => f.endsWith('.html') && fs.readFileSync(path.join(FRONT, f), 'utf8').match(/>Chargement[^<]*…</));
  assert.ok(pages.length >= 10);
  for (const f of pages) {
    const h = fs.readFileSync(path.join(FRONT, f), 'utf8');
    assert.match(h, /<noscript><link rel="stylesheet" href="\/noscript\.css"><\/noscript>/, f);
    for (const l of h.split('\n').filter((x) => />Chargement[^<]*…</.test(x))) assert.match(l, /charge-js/, f);
  }
  assert.match(fs.readFileSync(path.join(FRONT, 'noscript.css'), 'utf8'), /\.charge-js\s*\{\s*display:\s*none/);
  // La note « sans script » elle-même est ajoutée par la construction du site.
  assert.match(fs.readFileSync(path.join(FRONT, '..', 'scripts', 'build-site.js'), 'utf8'), /<noscript><p class="note">Cette page a besoin de JavaScript/);
});

test('#1024 : un premier tronçon au départ incohérent n\'est pas une traversée sûre', () => {
  const t = { lieux: [0, 1], lieux_km: [0, 40], etats: '0', km: 40 };
  assert.deepStrictEqual(C.douteux(t, [{ km: 0 }, { km: 5 }]), [true]);
  assert.deepStrictEqual(C.douteux(t, [{ km: 0 }, { km: 38 }]), [false]);
  assert.deepStrictEqual(C.douteux({ ...t, etats: '4' }, null), [true]);
});

test('#1025 : la page à lire donne le dénivelé et nomme la colonne « Écart »', () => {
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const { editionPage } = require('../pipeline/editionPages');
  const { tracesEdition } = require('../pipeline/traces');
  const traces = tracesEdition(1979);
  const { html } = pageEdition({ page: editionPage(1979), traces, site: 'https://exemple.test/' });
  assert.match(html, /<th class="num">Dénivelé \(m\)<\/th>/);
  assert.match(html, /<th class="num">Écart<\/th>/);
  assert.match(html, /Dénivelé positif : /);
  assert.match(html, /<td class="num">(≈|plus de) /);
});
