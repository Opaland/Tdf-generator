'use strict';
// Epic 51 : retours de la revue des personas du 27/12 (issues #1015 à #1017).
const test = require('node:test');
const assert = require('node:assert');
const EFTrace = require('../frontend/trace');
const EFCarnet = require('../frontend/carnet');
const { tracesEdition } = require('../pipeline/traces');
const { editionPage } = require('../pipeline/editionPages');

global.EF = require('../frontend/common.js');

function etape(annee, key) {
  const s = editionPage(annee).stages.find((x) => x.key === key);
  const tr = tracesEdition(annee);
  return { s, t: tr.etapes[key], pas: tr.pas_alt_m };
}

test('51.1 : l\'écart montré est celui du tracé affiché (1979/17)', () => {
  const { s, t } = etape(1979, '17');
  const e = EFTrace.ecartAffiche(t, s);
  assert.strictEqual(e.delta_pct, 20.5);
  assert.strictEqual(e.within, false);
  assert.ok(EFTrace.legendeTexte(t, s).includes('+20,5 %'));
  // Sans tracé : le contrôle, inchangé.
  assert.strictEqual(EFTrace.ecartAffiche(null, s), s.check);
  assert.strictEqual(EFTrace.ecartAffiche({ ligne: 1 }, s), s.check);
});

test('51.1 : la page à lire donne le même écart que la page interactive', () => {
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const page = editionPage(1979);
  const { html } = pageEdition({ page, traces: tracesEdition(1979), site: 'https://exemple.test/' });
  assert.ok(html.includes('+20,5 % (hors tolérance)'));
});

test('51.2 : un premier tronçon qui contredit le km imprimé est dit incertain (1977/17)', () => {
  const { s, t } = etape(1977, '17');
  assert.strictEqual(EFTrace.incertain(t, 1, s.points), true);
  assert.match(EFTrace.legendeTexte(t, s), /le départ contredit le km imprimé/);
  // Un départ fictif de quelques kilomètres reste normal.
  const court = { lieux: [0, 1], lieux_km: [0, 9], etats: '0', rangs: [0, 1], km: 9 };
  assert.strictEqual(EFTrace.incertain(court, 1, [{ km: 0 }, { km: 4 }]), false);
});

test('51.3 : le tracé dit où il s\'arrête avant un circuit (2014/3)', () => {
  const { s, t, pas } = etape(2014, '3');
  assert.match(EFTrace.legendeTexte(t, s), /s'arrête à Moreton \(km 94,5 du profil\)/);
  const l = EFCarnet.tronconsTrace(t, EFTrace.altitudes(t, pas), s.points, EFTrace);
  assert.ok(l[l.length - 1].mentions.some((m) => m.includes('km 94,5')), JSON.stringify(l[l.length - 1].mentions));
});
