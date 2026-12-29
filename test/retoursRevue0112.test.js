'use strict';
// Epic 51 : retours de la revue des personas du 27/12 (issues #1015 à #1017).
const test = require('node:test');
const assert = require('node:assert');
const EFTrace = require('../frontend/trace');
/** Les deux parties de la légende à la suite, comme la page les affiche. */
const legende = (t, s) => Object.values(EFTrace.legendeParties(t, s)).join(' ');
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
  assert.ok(legende(t, s).includes('+20,5 %'));
  // La page, l'index et les données publient ce même écart.
  assert.deepStrictEqual(s.check, e);
  const { editionIndex } = require('../pipeline/editionPages');
  const i = editionIndex().find((x) => x.year === 1979);
  assert.strictEqual(i.within, editionPage(1979).stages.filter((x) => x.check && x.check.within).length);
  // Sans tracé : le contrôle, inchangé.
  assert.strictEqual(EFTrace.ecartAffiche(null, s), s.check);
  assert.strictEqual(EFTrace.ecartAffiche({ ligne: 1 }, s), s.check);
});

test('51.1 : départ fictif non compté, tracé trop court sans écart', () => {
  const { s, t } = etape(2019, '6');
  const e = EFTrace.ecartAffiche(t, s);
  assert.strictEqual(e.depart_exclu, true);
  assert.strictEqual(e.within, true);
  assert.match(legende(t, s), /hors premier tronçon/);
  const court = etape(2010, '20');
  assert.strictEqual(EFTrace.ecartAffiche(court.t, court.s), null);
});

test('51.2 : un premier tronçon qui contredit le km imprimé est dit incertain (1989/14)', () => {
  const { s, t } = etape(1989, '14');
  assert.strictEqual(EFTrace.incertain(t, 1, s.points), true);
  assert.match(legende(t, s), /le départ contredit le km imprimé/);
  // Un départ fictif de quelques kilomètres reste normal.
  const court = { lieux: [0, 1], lieux_km: [0, 9], etats: '0', rangs: [0, 1], km: 9 };
  assert.strictEqual(EFTrace.incertain(court, 1, [{ km: 0 }, { km: 4 }]), false);
});

test('51.3 : le tracé dit où il s\'arrête avant un circuit (2014/3)', () => {
  const { s, t, pas } = etape(2014, '3');
  assert.match(legende(t, s), /s'arrête à Moreton \(km 94,5 du profil\)/);
  const l = EFCarnet.tronconsTrace(t, EFTrace.altitudes(t, pas), s.points, EFTrace);
  assert.ok(l[l.length - 1].mentions.some((m) => m.includes('km 94,5')), JSON.stringify(l[l.length - 1].mentions));
});
