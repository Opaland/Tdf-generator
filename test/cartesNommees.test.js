'use strict';
// Chaque conteneur passé à L.map() dit ce que la carte montre (story 50.13,
// issue #990) : sans nom, un lecteur d'écran entre dans ses boutons et ses
// marqueurs sans l'annoncer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const FRONT = path.join(__dirname, '..', 'frontend');
const CREATION = /\bL\s*\.\s*map\s*\(|\bnew\s+L\s*\.\s*Map\b/g;
const ids = (src) => [...src.matchAll(/\bL\.map\((['"])([^'"]+)\1/g)].map((m) => m[2]);
const balises = (src, id) => [...src.matchAll(/<[a-z][^>]*>/gi)].map((m) => m[0])
  .filter((b) => new RegExp(`\\sid=(["'])${id}\\1`).test(b));
const nommee = (b) => /\srole="region"/.test(b) && /\saria-label="[^"]{5,}"/.test(b);
const scriptsDe = (html) => [...html.matchAll(/<script\b[^>]*\ssrc=(["'])(?:\.?\/)?([\w-]+\.js)[^"']*\1/g)].map((m) => m[2]);

/** Défauts de `pages` { nom: html } et `scripts` { nom: source }. */
function defauts(pages, scripts) {
  const out = [];
  for (const [nom, src] of [...Object.entries(pages), ...Object.entries(scripts)]) {
    if ((src.match(CREATION) || []).length !== ids(src).length) out.push(`${nom} : carte créée sans identifiant littéral`);
  }
  for (const [nom, html] of Object.entries(pages)) if (ids(html).length) out.push(`${nom} : carte créée dans la page, non contrôlée`);
  for (const [nom, src] of Object.entries(scripts)) {
    for (const id of ids(src)) {
      const vues = Object.entries(pages).filter(([, h]) => scriptsDe(h).includes(nom)).flatMap(([p, h]) => balises(h, id).map((b) => [p, b]));
      if (!vues.length) out.push(`${nom} : conteneur « ${id} » introuvable dans ses pages`);
      for (const [p, b] of vues) if (!nommee(b)) out.push(`${p} : ${b}`);
    }
  }
  return out;
}

const lire = (ext) => Object.fromEntries(fs.readdirSync(FRONT).filter((f) => f.endsWith(ext)).map((f) => [f, fs.readFileSync(path.join(FRONT, f), 'utf8')]));

test('cartes des pages : rôle et nom sur chaque conteneur', () => {
  assert.deepStrictEqual(defauts(lire('.html'), lire('.js')), []);
});

test('le contrôle voit une carte non nommée, quelle que soit son écriture', () => {
  const js = { 'z.js': "L.map('m');" };
  const bon = '<div id="m" role="region" aria-label="Carte du col"></div>';
  assert.deepStrictEqual(defauts({ p: `<script src="/z.js"></script>${bon}` }, js), []);
  const mauvais = [
    [{ p: '<script src="/z.js"></script><div id="m"></div>' }, js],
    [{ p: '<script defer src="./z.js"></script><section id=\'m\'></section>' }, js],
    [{ p: '<script src="z.js"></script>' }, js],
    [{ p: `<script>L.map("m")</script>${bon}` }, {}],
    [{ p: bon }, { 'z.js': 'new L.Map(el)' }],
    [{ p: bon }, { 'z.js': 'L.map(el)' }],
  ];
  mauvais.forEach(([p, s], i) => assert.strictEqual(defauts(p, s).length, 1, `cas ${i}`));
});

test('cartes des mini-sites exportés : rôle et nom', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'exports.js'), 'utf8');
  const b = balises(src, 'map');
  assert.strictEqual(b.length, src.match(CREATION).length);
  for (const x of b) assert.ok(nommee(x), x);
});
