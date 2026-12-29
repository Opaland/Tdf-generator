'use strict';
// Un écart nul s'écrivait « 0 % », « +0 % » ou « +0,0 % » selon l'écran.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');

test('écart nul : « 0 % » partout', () => {
  for (const d of [0, -0, 0.04, -0.04]) {
    assert.strictEqual(EF.formatDelta(d), '0 %');
    // Liste des archives : les décimales nulles retirées.
    assert.strictEqual(EF.formatDelta(d).replace(',0 %', ' %'), '0 %');
  }
  assert.strictEqual(`${EF.signe(0)} %`, '0 %');
  assert.strictEqual(EF.formatDelta(1.26), '+1,3 %');
});
