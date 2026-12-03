'use strict';
// Issue #712 : aucune impasse silencieuse — année non couverte annoncée avec
// les éditions proches, fiche introuvable sans renvoi à l'éditeur sur le site
// public, 404 propre au site, récit de l'étape dans edition.html.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');
const recits = require('../pipeline/recits');

const ROOT = path.join(__dirname, '..');
const lire = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('année non couverte : message et éditions les plus proches', () => {
  const idx = [1959, 1960, 1961, 1978, 2026].map((year) => ({ year }));
  assert.deepStrictEqual(E.prochesDe(1950, idx), [1959, 1960, 1961]);
  assert.deepStrictEqual(E.prochesDe(1977, idx, 2), [1978, 1961]);
  const html = E.anneeAbsenteHtml('1950', idx);
  assert.match(html, /1950 n'est pas encore transcrite/);
  assert.match(html, /href="edition\.html\?annee=1959"/);
  assert.match(E.anneeAbsenteHtml('<b>', idx), /&lt;b&gt;/);
});

test('fiche introuvable : pas de renvoi à l’éditeur sur le site public', () => {
  const src = lire('frontend/stage.js');
  const i = src.indexOf("'Étape introuvable'");
  const bloc = src.slice(i, i + 600);
  assert.match(bloc, /window\.EF_STATIC/);
  assert.match(bloc, /archives/);
});

test('page 404 propre au site : navigation, retour à l’accueil, base du site', () => {
  const src = lire('scripts/build-site.js');
  assert.match(src, /write\(\s*'404\.html'/);
  assert.match(src, /<base href="\$\{SITE_BASE\}">/);
  assert.match(src, /process\.env\.ETAPEFORGE_SITE_BASE \|\| '\/Tdf-generator\/'/);
});

test('récits d’une édition : route serveur et fichier publié, seulement les récits à jour', () => {
  const r = require('../backend/routes/recits');
  const parAnnee = r.recitsDeLAnnee(1978);
  for (const [key, n] of Object.entries(parAnnee)) assert.deepStrictEqual(n, recits.currentNarrative(1978, key));
  assert.ok(Object.keys(parAnnee).length >= 1, 'au moins un récit 1978');
  assert.deepStrictEqual(r.recitsDeLAnnee(1903), {});
  assert.match(lire('frontend/common.js'), /api\\\/recits\\\/\(\\d\{4\}\)\$\/\)\)\) file = `data\/recits-\$\{m\[1\]\}\.json`/);
  assert.match(lire('scripts/build-site.js'), /writeJson\(`data\/recits-\$\{e\.year\}\.json`/);
});

test('edition.html : « Récit de l’étape » rempli en texte seul, avec avertissement ; masqué sans récit', () => {
  assert.match(lire('frontend/edition.html'), /id="edition-recit"/);
  // Faux document : toute affectation d'innerHTML échoue (relecture adverse).
  const el = () => {
    const o = { style: {}, children: [], textContent: '' };
    Object.defineProperty(o, 'innerHTML', { set() { throw new Error('innerHTML interdit'); }, get() { return ''; } });
    o.replaceChildren = (...c) => { o.children = c; };
    return o;
  };
  const els = { 'edition-recit': el(), 'edition-recit-texte': el(), 'edition-recit-meta': el() };
  const doc = { getElementById: (id) => els[id], createElement: () => el() };
  E.remplirRecit(doc, { text: 'Premier <img src=x onerror=1>.\n\nSecond.', model: 'm' });
  assert.strictEqual(els['edition-recit'].style.display, '');
  assert.deepStrictEqual(els['edition-recit-texte'].children.map((c) => c.textContent), ['Premier <img src=x onerror=1>.', 'Second.']);
  assert.match(els['edition-recit-meta'].textContent, /Rédigé par Claude \(m\)/);
  E.remplirRecit(doc, null);
  assert.strictEqual(els['edition-recit'].style.display, 'none');
});

test('edition.html : le récit ne bloque pas l’affichage de l’édition', () => {
  const src = lire('frontend/edition.js');
  assert.doesNotMatch(src, /await chargerRecits/);
  assert.match(src, /chargerRecits\(annee\)\.then\(/);
});
