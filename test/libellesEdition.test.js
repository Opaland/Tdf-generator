'use strict';
// Issues #1027 à #1029 (libellés d'édition) et #1032 (carnet de route).
const test = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const EFEdition = require('../frontend/edition.js');
const EFTrace = require('../frontend/trace.js');
const EFCarnet = require('../frontend/carnet.js');

test('#1028 : l\'étape 0 est le prologue', () => {
  assert.strictEqual(EF.etapeNom('0'), 'Prologue');
  assert.strictEqual(EF.etapeNom('5a'), 'Étape 5a');
});

test('#1029 : un numéro d\'étape qui manque est dit', () => {
  const p = (cles) => ({ stages: cles.map((key) => ({ key })) });
  assert.match(EFEdition.resumeText(p(['1', '2', '4a', '4b', '7'])), /non transcrites : 3, 5, 6/);
  assert.match(EFEdition.resumeText(p(['0', '2'])), /Étape non transcrite : 1\./);
  assert.doesNotMatch(EFEdition.resumeText(p(['0', '1', '2a', '2b'])), /non transcrite/);
});

test('#1027 : « partielle » est expliquée sur la page à lire et la page interactive', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(lire('frontend/edition.html').includes('une partie seulement du profil'));
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const { editionIndex, editionPage } = require('../pipeline/editionPages');
  const an = editionIndex().map((e) => e.year).find((y) => editionPage(y).stages.some((s) => s.partial));
  assert.ok(pageEdition({ page: editionPage(an), site: 'https://exemple.test/' }).html.includes('une partie seulement du profil'));
});

test('#1032 : un sommet que le tracé n\'atteint pas est dit', () => {
  const t = { lieux: [0, 1], lieux_km: [0, 10], etats: '0', rangs: [0, 1], km: 10 };
  const points = [{ label: 'A', km: 0 }, { label: 'Col B', km: 10, kind: 'col', altitude_m: 1500 }];
  const mentions = (haut) => EFCarnet.tronconsTrace(t, [{ km: 0, alt: 200 }, { km: 9, alt: haut }, { km: 10, alt: haut - 30 }], points, EFTrace)[0].mentions;
  assert.ok(mentions(900).includes('le tracé n\'y monte qu\'à 900 m'), JSON.stringify(mentions(900)));
  assert.deepStrictEqual(mentions(1420), []);
});
