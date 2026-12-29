'use strict';
// tour.html : « Lien vers un tour introuvable » disparaît au choix d'un tour.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');

test('choisir un tour dans la liste efface le message de lien introuvable', async () => {
  const els = {};
  const el = (id) => (els[id] ||= {
    hidden: id === 'lien-inconnu', value: '', innerHTML: '', textContent: '', style: {}, ecoute: {},
    addEventListener(e, f) { this.ecoute[e] = f; }, removeAttribute() {},
  });
  let pret;
  const carte = { setView() { return carte; } };
  global.document = { getElementById: el, querySelectorAll: () => [], addEventListener: (e, f) => { pret = f; } };
  global.location = { href: 'http://x/tour.html?edition=99', search: '?edition=99' };
  global.history = { replaceState() {} };
  global.window = {};
  global.L = { map: () => carte };
  global.EF = Object.assign(Object.create(EF), {
    initChrome: async () => {}, osmLayer: () => ({ addTo() {} }), sortableHeaders() {}, qs: () => '99',
    // La liste des éditions seule répond : le chargement d'un tour reste en attente.
    api: (a) => (a === '/api/editions' ? Promise.resolve([{ id: 1, name: 'Tour', stage_count: 1 }]) : new Promise(() => {})),
  });
  global.renderLegend = () => {};
  require('../frontend/tourmap.js');
  await pret();
  assert.strictEqual(el('lien-inconnu').hidden, false);
  el('sel-edition').value = '1';
  el('sel-edition').ecoute.change();
  assert.strictEqual(el('lien-inconnu').hidden, true);
});
