'use strict';
// Points juridiques du site public (story 41.10, issue #653) : marque ASO,
// profils du Dico du Tour cités sans image republiée, conditions des
// serveurs de routage écrites dans NOTICE.md.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
global.EF = require('../frontend/common.js');
const E = require('../frontend/edition.js');
const { ATTRIBUTIONS } = require('../backend/exports');

const RACINE = path.join(__dirname, '..');

test('NOTICE.md : section « Site public » avec marque, profils et routeurs', () => {
  const notice = fs.readFileSync(path.join(RACINE, 'NOTICE.md'), 'utf8');
  const m = notice.match(/## Site public[\s\S]*?(?=\n## )/);
  assert.ok(m, 'section « Site public » absente');
  const section = m[0].replace(/\s+/g, ' ');
  assert.match(section, /Amaury Sport Organisation/);
  assert.match(section, /non affilié à ASO/);
  assert.match(section, /conditions d'ASO n'ont pas été lues/, 'hypothèse dite comme telle');
  assert.match(section, /ledicodutour\.com/);
  assert.match(section, /ne republie aucune image/);
  assert.match(section, /Api-usage-policy/, 'source des conditions OSRM');
  assert.match(section, /brouter\.de\/brouter/, 'source consultée pour BRouter');
});

test('les attributions du pied de page citent le Dico du Tour, sans image reprise', () => {
  assert.match(ATTRIBUTIONS, /Dico du Tour \(ledicodutour\.com\)/);
  assert.match(ATTRIBUTIONS, /images non reprises/);
});

test('le lien vers le profil dit que l\'image n\'est pas reprise', () => {
  const html = E.sourceHtml('https://www.ledicodutour.com/x/65_2.jpg');
  assert.match(html, /href="https:\/\/www\.ledicodutour\.com\/x\/65_2\.jpg"/);
  assert.match(html, />www\.ledicodutour\.com<\/a>/);
  assert.match(html, /image non reprise/);
  assert.strictEqual(E.sourceHtml(null), '');
  assert.strictEqual(E.sourceHtml('pas une url'), '');
  assert.match(E.sourceHtml('https://a.b/"><img src=x>'), /&quot;&gt;&lt;img/, 'url échappée');
});

test('aucune image du frontend n\'est alimentée par source_url', () => {
  const dir = path.join(RACINE, 'frontend');
  for (const f of fs.readdirSync(dir).filter((x) => /\.(js|html)$/.test(x))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(src, /<img[^>]*source_url/, f);
    assert.doesNotMatch(src, /\.src\s*=[^;\n]*source_url/, f);
    assert.doesNotMatch(src, /new Image\([^)]*\)[\s\S]{0,80}source_url/, f);
  }
});
