'use strict';
// Lot 5 : relief d'un tracé reconstitué (#182) et retours mineurs des
// personas (#1018). Hors ligne.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const EF = require('../frontend/common.js');
global.EF = EF;
const E = require('../frontend/edition.js');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'frontend', f), 'utf8');
const etape = (genere) => ({ official_distance_km: 217, generated_distance_km: genere, checks: { items: [] } });

test('#182 : hors tolérance sans être « peu fiable », côtes et dénivelé sont dits ceux du tracé', () => {
  const h = EF.reliefTraceHtml(etape(254.6)); // 1992/10 : +17,3 %
  assert.match(h, /Côtes et dénivelé/);
  assert.match(h, /pas forcément ceux de l'étape courue/);
  assert.strictEqual(EF.reliefTraceHtml(etape(220)), '', 'dans la tolérance de 5 %');
  assert.strictEqual(EF.reliefTraceHtml(etape(300)), '', 'déjà dit par « Tracé peu fiable »');
  assert.strictEqual(EF.reliefTraceHtml({ generated_distance_km: 254.6 }), '', 'sans distance officielle');
  assert.strictEqual(EF.reliefTraceHtml(null), '');
  assert.match(lire('stage.js'), /EF\.reliefTraceHtml\(st[,)]/);
});

test('#1018 : le prologue n\'est jamais « étape 0 » sur la page d\'une édition', () => {
  assert.strictEqual(E.etapeAbsenteTexte('0', '1994', ['1', '2'], '1'),
    "Le prologue n'est pas parmi les étapes transcrites de 1994 : la page montre l'étape 1.");
  assert.strictEqual(E.absentesCarteTexte(['0']), 'Prologue absent de la carte (pas deux lieux placés voisins). ');
  assert.strictEqual(E.absentesCarteTexte(['5']), 'Étape 5 absente de la carte (pas deux lieux placés voisins). ');
  assert.strictEqual(E.absentesCarteTexte(['0', '5']), 'Étapes prologue, 5 absentes de la carte (pas deux lieux placés voisins). ');
  assert.strictEqual(E.absentesCarteTexte([]), '');
  assert.doesNotMatch(lire('edition.js'), /<td>\$\{EF\.esc\(s\.key\)\}<\/td>/);
});

test('#1018 : la pastille des archives dit ce qui est sourcé, les points de passage', () => {
  for (const f of ['archives.js', 'archives.html']) assert.doesNotMatch(lire(f), /entièrement sourcée?|tous sourcés/i);
  assert.match(lire('archives.js'), /au moins un point sourcé par étape/);
  assert.match(lire('archives.html'), /au moins un point sourcé par étape/);
});
