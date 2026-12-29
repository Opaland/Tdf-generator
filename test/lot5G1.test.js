'use strict';
// Lot 5, recherche de lieux (issues #1045, #1047, #1048).
const test = require('node:test');
const assert = require('node:assert');
const P = require('../frontend/passages');
const { passagesIndex } = require('../pipeline/editionPages');

const fusion = (q) => P.regrouper(P.byName(passagesIndex().places, q));

test('« Passé chez moi ? » : un seul bloc par lieu, sous ses titres variants (#1045)', () => {
  const paris = fusion('Paris').filter((m) => m.place[0] === 'Paris');
  assert.strictEqual(paris.length, 1, 'un seul bloc « Paris »');
  const huez = fusion('alpe d’huez');
  assert.deepStrictEqual(huez.map((m) => m.place[0]), ['L\'Alpe d\'Huez']);
  assert.strictEqual(huez[0].rank, 0);
  // Aucun passage perdu, et les lieux d'origine restent connus.
  const avant = P.byName(passagesIndex().places, 'alpe d’huez');
  assert.strictEqual(huez[0].places.length, avant.length);
  assert.strictEqual(huez[0].place[4].length, avant.reduce((n, m) => n + m.place[4].length, 0));
});

test('Homonymes éloignés, lieux distincts et doublons exacts (#1045)', () => {
  const m = (nom, lat, lon, passages, page) => ({ place: [nom, lat, lon, 'ville', passages, page], rank: 0, distance: null });
  const r = P.regrouper([
    m('Saint-Martin', 45, 6, [[2000, '1', 10, 1]]),
    m('Saint-Martin', 48, 2, [[2001, '2', 20, 1]]),
    m('L’Étang (2e passage)', 45, 1, [[2002, '3', 30, 1]], 'etang-2'),
    m('Étang', 45.01, 1, [[2002, '3', 30, 1], [2003, '4', 5, 0]], 'etang'),
    m('Étang-Neuf', 45.01, 1, [[2004, '5', 1, 0]]),
  ]);
  assert.deepStrictEqual(r.map((x) => [x.place[0], x.place[4].length]), [['Saint-Martin', 1], ['Saint-Martin', 1], ['Étang', 2], ['Étang-Neuf', 1]]);
  assert.strictEqual(r[2].place[5], 'etang');
});

test('La recherche compte les arrivées à l’Alpe d’Huez (#1047)', () => {
  const R = require('../frontend/recherche');
  const col = require('../pipeline/editionPages').colsIndex().cols.find((c) => c.id === 'alpe-huez');
  const total = col.passages.length + col.arrivees.length;
  assert.ok(col.arrivees.length > col.passages.length);
  const g = R.chercher(R.entrees(require('../pipeline/recherche').rechercheIndex()), 'alpe d’huez').find((x) => x.groupe === 'cols');
  // Les 4 passages relevés comme col y finissent aussi l'étape (#1094).
  assert.strictEqual(g.items[0].detail, `col, ${total} arrivées d'étape`);
  assert.strictEqual(R.entrees({ cols: [['x', 'X', 'col', 5, [], '', 2]] })[0].detail, "col, 5 passages dont 2 arrivées d'étape");
  assert.strictEqual(g.items[0].poids, total);
  // Sans arrivée, rien de plus.
  assert.strictEqual(R.entrees({ cols: [['x', 'X', 'col', 2, [], '', 0]] })[0].detail, 'col, 2 passages');
});

test('Sans apostrophe, l’Alpe d’Huez se trouve partout (#1048)', () => {
  const R = require('../frontend/recherche');
  const e = R.entrees(require('../pipeline/recherche').rechercheIndex());
  for (const q of ['alpe dhuez', 'lalpe d huez', 'lalpe dhuez', 'ALPE DHUEZ', 'alpe d’huez']) {
    const g = R.chercher(e, q);
    assert.ok(g.some((x) => x.groupe === 'cols' && x.items.some((i) => i.label === 'L\'Alpe d\'Huez')), `en-tête : ${q}`);
    if (!q.startsWith('l')) assert.ok(g.some((x) => x.groupe === 'villes'), `ville : ${q}`);
    assert.ok(fusion(q).some((m) => m.place[0] === 'L\'Alpe d\'Huez'), `Chez moi : ${q}`);
    const EFCol = require('../frontend/col');
    assert.ok(EFCol.search(require('../pipeline/editionPages').colsIndex().cols, q).some((c) => c.id === 'alpe-huez'), `cols : ${q}`);
    const EFVilles = require('../frontend/villes');
    if (!q.startsWith('l')) assert.ok(EFVilles.filtrer(require('../pipeline/villesEtapes').villesEtapes().villes, q).some((v) => v.id === 'alpe-d-huez'), `villes : ${q}`);
  }
  // Avec une année, et les communes traversées.
  assert.ok(R.chercher(e, 'alpe dhuez 1952').some((x) => x.items.some((i) => i.detail === '1952, étape 10')));
  assert.strictEqual(P.communesParNom([['38000', 'L’Alpe-d’Huez', 45, 6, [0]]], 'alpe dhuez').length, 1);
});
