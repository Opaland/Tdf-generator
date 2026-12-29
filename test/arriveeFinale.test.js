'use strict';
// Issue #1142 : dix étapes s'arrêtaient au premier passage sur la ligne et se
// présentaient comme entières. Le dernier point d'une étape est son arrivée.
const { test } = require('node:test');
const assert = require('node:assert');

const { editions } = require('../pipeline/data/stage_itineraries.json');

const PREMIER = /(1er|premier) passage/i;
/** Le dernier point est-il un premier passage sur la ligne, et non l'arrivée ?
 * Une note d'arrivée peut citer le 1er passage dont elle reprend le point. */
const arretAuPassage = (t) => PREMIER.test(t.label) || (PREMIER.test(t.note || '') && !/(^|; )arrivée\b/i.test(t.note));

test('aucun dernier point n\'est un « 1er passage »', () => {
  const fautives = [];
  for (const [annee, ed] of Object.entries(editions)) {
    for (const [k, st] of Object.entries(ed.stages)) {
      if (arretAuPassage(st.towns[st.towns.length - 1])) fautives.push(`${annee}/${k}`);
    }
  }
  assert.deepStrictEqual(fautives, []);
});

test('les dix étapes de #1142 finissent au km d\'arrivée, sur la ligne', () => {
  const arrivees = { '1983/4': 300, '1983/11': 176, '1983/21': 50, '1983/22': 195, '1985/2': 242,
    '1985/5': 224, '1985/22': 196, '2024/2': 199.2, '2025/21': 132.3, '2026/2': 168.5 };
  for (const [cle, km] of Object.entries(arrivees)) {
    const [annee, k] = cle.split('/');
    const towns = editions[annee].stages[k].towns;
    const fin = towns[towns.length - 1];
    const passage = towns[towns.length - 2];
    assert.strictEqual(fin.km, km, cle);
    assert.ok(Number.isFinite(passage.lat) && fin.lat === passage.lat && fin.lon === passage.lon,
      `${cle} : arrivée et 1er passage sur la même ligne`);
  }
});
