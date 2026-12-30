'use strict';
// Contours des communes (story 49.16) : une réponse incomplète n'entre pas au
// cache, la relance redemande au réseau.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('communesDe : réponse vide refusée sans rester au cache, bonne réponse gardée', async () => {
  const { communesDe } = require('../scripts/communes-traversees');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'communes-'));
  const vrai = globalThis.fetch;
  let rep = [];
  let appels = 0;
  globalThis.fetch = async (url) => {
    if (!String(url).includes('geo.api.gouv.fr')) return vrai(url);
    appels++;
    return new Response(JSON.stringify(rep), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await assert.rejects(communesDe('01', dir), /aucune commune/);
    assert.deepStrictEqual(fs.readdirSync(dir), []);
    rep = [{ code: '01001', nom: 'X', centre: { coordinates: [5, 46] }, contour: { type: 'Polygon', coordinates: [[[5, 46], [5.1, 46], [5, 46.1], [5, 46]]] } }];
    assert.strictEqual((await communesDe('01', dir))[0].lat, 46);
    assert.strictEqual((await communesDe('01', dir))[0].nom, 'X');
    assert.strictEqual(appels, 2, 'troisième lecture servie par le cache');
  } finally {
    globalThis.fetch = vrai;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('communes-traversees : --help et un argument inconnu ne téléchargent ni n’écrivent rien', async () => {
  const { main } = require('../scripts/communes-traversees');
  const fetchVrai = global.fetch;
  const log = console.log;
  const sorties = [];
  let appels = 0;
  global.fetch = async () => { appels++; throw new Error('aucun appel attendu'); };
  console.log = (l) => sorties.push(l);
  // Cache et sortie à part : une régression n'écraserait pas le fichier du dépôt.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'etapeforge-communes-help-'));
  const ou = ['--cache', dir, '--sortie', path.join(dir, 'sortie.json')];
  try {
    await main(['--help', ...ou]);
    await assert.rejects(main(['--aide', ...ou]), /argument inconnu : --aide/);
    assert.deepStrictEqual(fs.readdirSync(dir), []);
  } finally {
    global.fetch = fetchVrai;
    console.log = log;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.strictEqual(appels, 0);
  assert.match(sorties[0], /^Usage :/);
});
