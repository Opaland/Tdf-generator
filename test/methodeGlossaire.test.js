'use strict';
// Issue #702 : page « Méthode et glossaire » et boutons « ? » accessibles.
// Une seule définition par terme (EF.GLOSSAIRE), en particulier de l'écart.
const fs = require('fs');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
global.EF = EF;
const EFMethode = require('../frontend/methode.js');

const FRONT = path.join(__dirname, '..', 'frontend');
const lire = (f) => fs.readFileSync(path.join(FRONT, f), 'utf8');
const TERMES = ['sources', 'reconstitution', 'itineraire', 'trace', 'ecart', 'couverture', 'approx', 'place', 'categorie-imprimee', 'categories', 'score', 'fiets', 'recits'];

test('le glossaire couvre les termes demandés, sans doublon', () => {
  const ids = EF.GLOSSAIRE.map((g) => g.id);
  assert.deepStrictEqual([...ids].sort(), [...TERMES].sort());
  for (const g of EF.GLOSSAIRE) assert.ok(g.terme && g.def.length > 40, g.id);
  const html = EFMethode.html(EF.GLOSSAIRE);
  for (const id of TERMES) assert.match(html, new RegExp(`id="${id}"`), id);
});

test('catégories : seuils du glossaire = ceux du pipeline', () => {
  const { categorize } = require('../pipeline/climbs.js');
  const def = EF.glossaire('categories').def;
  const seuils = [...def.matchAll(/(HC|1re|2e|3e) au-delà de (\d+)/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepStrictEqual(seuils.map((s) => s[1]), [80, 32, 16, 6]);
  for (const [cat, n] of seuils) {
    assert.strictEqual(categorize(n + 0.1), { HC: 'HC', '1re': '1', '2e': '2', '3e': '3' }[cat]);
    assert.notStrictEqual(categorize(n), { HC: 'HC', '1re': '1', '2e': '2', '3e': '3' }[cat]);
  }
});

test('écart : tolérance du glossaire = celle des contrôles', () => {
  const { DIST_TOLERANCE_PCT } = require('../pipeline/checks.js');
  assert.match(EF.glossaire('ecart').def, new RegExp(`±${DIST_TOLERANCE_PCT} %`));
});

test('bouton « ? » : bouton accessible, bulle liée, lien vers la page, texte échappé', () => {
  const html = EF.aide('fiets');
  const id = html.match(/aria-controls="([^"]+)"/)[1];
  assert.match(html, /^<button type="button" class="aide" aria-expanded="false"/);
  assert.match(html, /aria-label="Définition : Indice FIETS"/);
  assert.match(html, new RegExp(`<span class="aide-bulle" id="${id}" role="note" hidden>`));
  assert.match(html, /href="methode\.html#fiets"/);
  assert.notStrictEqual(EF.aide('fiets').match(/aria-controls="([^"]+)"/)[1], id, 'identifiants uniques');
  assert.strictEqual(EF.aide('inconnu'), '');
  EF.GLOSSAIRE.push({ id: 'x', terme: '<b>', def: '"><script>' });
  try { assert.doesNotMatch(EF.aide('x'), /<b>|<script>/); } finally { EF.GLOSSAIRE.pop(); }
});

test('chaque terme est lié depuis une page qui l’emploie', () => {
  const sources = fs.readdirSync(FRONT).filter((f) => /\.(html|js)$/.test(f) && f !== 'common.js' && !f.startsWith('methode'))
    .map((f) => lire(f)).join('\n');
  for (const id of TERMES) {
    assert.ok(sources.includes(`data-aide="${id}"`) || sources.includes(`EF.aide('${id}')`), `aucun bouton « ? » pour ${id}`);
  }
  assert.doesNotMatch(lire('stage.js'), /title="H² \//, 'FIETS encore en title seul');
  // Pas dans un en-tête de tableau : masqué en vue empilée, et son texte
  // finirait dans les data-label des cellules (EF.labelCells).
  for (const f of ['edition.html', 'col.html', 'cols.html']) assert.doesNotMatch(lire(f), /<th[^>]*>[^<]*<span data-aide/, f);
});

// Relecture adverse : un data-aide mal orthographié rendait un bouton vide
// sans rien signaler.
test('chaque bouton « ? » du frontend vise un terme du glossaire', () => {
  const ids = new Set(EF.GLOSSAIRE.map((g) => g.id));
  // common.js définit EF.aide et n'en pose aucun (son commentaire cite un exemple).
  const src = fs.readdirSync(FRONT).filter((f) => /\.(html|js)$/.test(f) && f !== 'common.js').map((f) => lire(f)).join('\n');
  const vus = [...src.matchAll(/data-aide="([^"]+)"|EF\.aide\('([^']+)'\)/g)].map((m) => m[1] || m[2]);
  assert.ok(vus.length >= 15, `${vus.length} boutons trouvés`);
  for (const id of vus) assert.ok(ids.has(id), `terme inconnu : ${id}`);
});

// La colonne « Catégorie » de col.html est celle du profil imprimé, pas la
// catégorie calculée (seuils de score) : relecture adverse.
test('col.html : la catégorie imprimée a sa propre définition', () => {
  assert.match(lire('col.html'), /data-aide="categorie-imprimee"/);
  // La définition de la catégorie calculée ne sert qu'aux montées (story
  // 49.7), dont la catégorie est calculée — jamais au tableau des passages.
  const montees = /<section id="col-montees"[\s\S]*?<\/section>/.exec(lire('col.html'))[0];
  assert.match(montees, /Catégorie calculée<span data-aide="categories">/);
  assert.doesNotMatch(lire('col.html').replace(montees, ''), /data-aide="categories"/);
});

test('pied de page : lien vers la méthode, en public comme en local', () => {
  assert.match(EF.footerHtml({ attributions: 'x' }, true), /href="methode\.html"/);
  assert.match(EF.footerHtml({ attributions: 'x' }, false), /href="\/methode\.html"/);
});
