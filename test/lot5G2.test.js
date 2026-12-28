'use strict';
// Lot 5, groupe 2 : retours de l'audit applicatif du 28/12 (#344) —
// #1044 (année absente), #1049 (Échap), #1050 (ville inconnue), #1053 (404).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ETAPEFORGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-lot5g2-'));
process.env.ETAPEFORGE_OFFLINE = '1';

const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('#1044 : la note d’une année absente nomme l’édition montrée, avant le titre', () => {
  const idx = [1951, 1952, 2026].map((year) => ({ year }));
  assert.match(E.anneeAbsenteHtml('1925', idx, '2026'), /La page montre l'édition 2026\./);
  assert.match(E.anneeAbsenteHtml('1915', idx, '2026'), /La page montre l'édition 2026\./);
  const html = lire('frontend/edition.html');
  assert.ok(html.indexOf('id="annee-absente"') < html.indexOf('id="edition-titre"'));
});
