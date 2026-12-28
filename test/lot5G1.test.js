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
  assert.strictEqual(g.items[0].detail, `col, ${total} passages dont ${col.arrivees.length} arrivées d'étape`);
  assert.strictEqual(g.items[0].poids, total);
  // Sans arrivée, rien de plus.
  assert.strictEqual(R.entrees({ cols: [['x', 'X', 'col', 2, [], '', 0]] })[0].detail, 'col, 2 passages');
});
