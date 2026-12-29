'use strict';
// Catalogue des côtes (frontend/cols.js), exécuté tel que servi : pli des
// accents (issue #1110) et accord au singulier (issue #1109).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const EF = require('../frontend/common.js');
const EFProfile = require('../frontend/profile.js');

/** Page simulée : chaque élément garde ce qu'on y écrit. */
function page() {
  const els = new Map();
  const el = (k) => { if (!els.has(k)) els.set(k, { value: '', querySelectorAll: () => [], querySelector: () => null }); return els.get(k); };
  const ctx = vm.createContext({ EF: { ...EF, labelCells: () => {} }, EFProfile, document: { getElementById: el, querySelector: el, addEventListener: () => {} } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/cols.js'), 'utf8'), ctx);
  const montrer = (cotes, q = '') => {
    el('f-search').value = q;
    ctx.cotes = cotes;
    vm.runInContext('ALL = cotes; render();', ctx);
    return { noms: vm.runInContext('ROWS', ctx).map((c) => c.name).sort(), stats: el('cols-stats').innerHTML, compte: el('cols-count').textContent };
  };
  return { montrer };
}
const cote = (name) => ({ name, category: '4', summit_ele_m: 100, length_km: 1, avg_gradient: 5, max_gradient: 6, score: 5, stage_id: 1, stage_name: 'E' });
const COTES = ['Côte de la République', 'L\'Alpe d\'Huez', 'Col du Galibier', null].map(cote);

test('recherche : accents, casse, élision et article initial (issue #1110)', () => {
  const { montrer } = page();
  for (const q of ['republique', 'République', 'COTE DE LA REPUBLIQUE']) assert.deepStrictEqual([...montrer(COTES, q).noms], ['Côte de la République'], q);
  for (const q of ['alpe dhuez', 'l’alpe d’huez']) assert.deepStrictEqual([...montrer(COTES, q).noms], ['L\'Alpe d\'Huez'], q);
  assert.deepStrictEqual([...montrer(COTES, 'le galibier').noms], ['Col du Galibier']);
  assert.strictEqual(montrer(COTES).noms.length, 4, 'sans recherche : tout');
  assert.strictEqual(montrer(COTES, 'zzz').noms.length, 0);
});

test('une seule côte : singulier (issue #1109)', () => {
  const { montrer } = page();
  const une = montrer([COTES[0]]);
  assert.match(une.stats, />1<\/div><div class="l">côte détectée</);
  assert.strictEqual(une.compte, '1 côte affichée sur 1.');
  const deux = montrer(COTES.slice(0, 2));
  assert.match(deux.stats, />2<\/div><div class="l">côtes détectées</);
  assert.strictEqual(deux.compte, '2 côtes affichées sur 2.');
});
