'use strict';
// Validation commune des réglages des connecteurs (story 27.5).

const { test } = require('node:test');
const assert = require('node:assert');
const { champReglage } = require('../backend/apiHelpers');

test('champReglage : vide ou absent vaut null, texte rendu tel quel', () => {
  for (const v of ['', null, undefined]) assert.strictEqual(champReglage(v, 'client_id'), null);
  assert.strictEqual(champReglage('a'.repeat(500), 'client_id'), 'a'.repeat(500));
});

test('champReglage : autre type ou plus de 500 caractères refusés en 400', () => {
  for (const v of [{}, [], 1, true]) {
    assert.throws(() => champReglage(v, 'client_id'), { status: 400, message: 'client_id doit être une chaîne (ou absent)' });
  }
  assert.throws(() => champReglage('a'.repeat(501), 'client_id'), { status: 400, message: 'client_id : 500 caractères au plus' });
});
