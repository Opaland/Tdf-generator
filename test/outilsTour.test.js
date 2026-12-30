'use strict';
// Issue #1124 : quatre réponses des outils qui faisaient conclure faux.
const { test } = require('node:test');
const assert = require('node:assert');
const { OUTILS } = require('../pipeline/outilsTour');

const appeler = (nom, args) => OUTILS.find((o) => o.name === nom).run(args);

test('fiche_etape : un numéro à demi-étapes liste ses clés', () => {
  const r = appeler('fiche_etape', { annee: 1978, etape: '12' });
  assert.strictEqual(r.transcrite, true);
  assert.deepStrictEqual(r.demi_etapes, ['12a', '12b']);
  assert.strictEqual(appeler('fiche_etape', { annee: 1978, etape: '12a' }).transcrite, true);
  assert.strictEqual(appeler('fiche_etape', { annee: 1978, etape: '99' }).transcrite, false);
});

test('chercher_commune : un seul bloc par lieu, article facultatif (comme « Chez moi »)', () => {
  const r = appeler('chercher_commune', { nom: 'Bressuire' });
  const exacts = r.lieux.filter((l) => l.nom === 'Bressuire');
  assert.strictEqual(exacts.length, 1);
  assert.strictEqual(exacts[0].passages_total, 3);
  assert.strictEqual(appeler('chercher_commune', { nom: 'le Galibier' }).lieux_trouves,
    appeler('chercher_commune', { nom: 'Galibier' }).lieux_trouves);
  assert.ok(appeler('chercher_commune', { nom: 'le Galibier' }).lieux_trouves > 0);
  assert.ok(!appeler('chercher_commune', { nom: 'Pau' }).lieux.some((l) => /^Paulh/.test(l.nom)));
});

test('une année sans Tour le dit', () => {
  for (const annee of [1915, 1918, 1940, 1946]) {
    assert.strictEqual(appeler('etapes_edition', { annee }).pas_de_tour, true, String(annee));
    assert.strictEqual(appeler('fiche_etape', { annee, etape: '1' }).pas_de_tour, true, String(annee));
  }
  assert.strictEqual(appeler('etapes_edition', { annee: 1903 }).pas_de_tour, undefined);
});

test('réponses bornées : total donné, coupure dite', () => {
  for (const [nom, args, total] of [['passages_col', { nom: 'col' }, 'cols_trouves'], ['chercher_commune', { nom: 'col' }, 'lieux_trouves']]) {
    const r = appeler(nom, args);
    assert.ok(JSON.stringify(r).length < 60000, `${nom} : ${JSON.stringify(r).length} caractères`);
    assert.ok(r[total] > 20);
    assert.strictEqual(r.tronque, true);
    assert.match(r.coupe, /Liste coupée/);
  }
  const petit = appeler('passages_col', { nom: 'Puy Mary' });
  assert.strictEqual(petit.tronque, false);
  assert.strictEqual(petit.cols[0].passages.length, Math.min(60, petit.cols[0].passages_total));
});

test('passages_col : mêmes comptes que la fiche du col, arrivées à part (#1160)', () => {
  const EFCol = require('../frontend/col.js');
  const col = require('../pipeline/editionPages').colsIndex().cols.find((c) => c.name === 'Mont Ventoux' && c.passages.some((p) => p.arrivee));
  const r = appeler('passages_col', { nom: 'Mont Ventoux' }).cols.find((c) => c.id === col.id);
  assert.strictEqual(r.arrivees_total, EFCol.nbArrivees(col));
  assert.strictEqual(r.passages_total, EFCol.venues(col) - EFCol.nbArrivees(col));
});

test('« Chez moi » : le compte dit ce que sont ses passages (#1160)', () => {
  const EFPassages = require('../frontend/passages.js');
  global.EF = require('../frontend/common.js');
  const html = EFPassages.groupHtml({ label: 'Pau', kind: 'ville', page: null, distance: null, passages: [{ year: 1978, stage: '10', km: 0, printed: true, route: null }] });
  assert.match(html, /1 passage \(départs et arrivées d'étape compris\)/);
});
