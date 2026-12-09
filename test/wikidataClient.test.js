'use strict';
// Client SPARQL commun et garde d'écriture (revue de fin de routine du
// 09/12/2026) ; alias « rookie » du meilleur jeune 1985 à la régénération.
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.ETAPEFORGE_DATA_DIR = path.join(os.tmpdir(), `etapeforge-wikidata-test-${process.pid}`);
process.env.ETAPEFORGE_OFFLINE = '1';

const { test } = require('node:test');
const assert = require('node:assert');
const { sparql, ecrireSansRegression, USER_AGENT } = require('../scripts/lib/wikidata');
const { versPalmares } = require('../scripts/wikidata-palmares');

test('ecrireSansRegression : réponse vide ou tronquée → fichier intact', () => {
  fs.mkdirSync(process.env.ETAPEFORGE_DATA_DIR, { recursive: true });
  const f = path.join(process.env.ETAPEFORGE_DATA_DIR, 'p.json');
  const eds = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(1903 + i), {}]));
  fs.writeFileSync(f, JSON.stringify({ editions: eds(100) }));
  assert.throws(() => ecrireSansRegression(f, { editions: {} }), /incomplète/);
  assert.throws(() => ecrireSansRegression(f, { editions: eds(80) }), /incomplète/);
  assert.strictEqual(Object.keys(JSON.parse(fs.readFileSync(f, 'utf8')).editions).length, 100);
  assert.strictEqual(ecrireSansRegression(f, { editions: eds(95) }), 95);
});

test('sparql : une relance sur 429, User-Agent du projet', async () => {
  const appels = [];
  const fetchImpl = async (url, o) => {
    appels.push(o.headers['User-Agent']);
    return appels.length === 1 ? { status: 429, ok: false } : { status: 200, ok: true, json: async () => ({ results: { bindings: [{ a: 1 }] } }) };
  };
  assert.deepStrictEqual(await sparql('SELECT 1', { fetchImpl, attente: 0 }), [{ a: 1 }]);
  assert.deepStrictEqual(appels, [USER_AGENT, USER_AGENT]);
  await assert.rejects(sparql('SELECT 1', { fetchImpl: async () => ({ status: 503, ok: false }), attente: 0 }), /503/);
});

test('versPalmares : le meilleur jeune rangé sous « rookie » (1985) est repris', () => {
  const E = 'http://www.wikidata.org/entity/';
  const { editions } = versPalmares([{ l: { value: '1985 Tour de France' }, ed: { value: `${E}Q1` }, w: { value: `${E}Q2` }, wfr: { value: 'Fabio Parra' }, res: { value: `${E}Q28092831` } }]);
  assert.deepStrictEqual(editions['1985'].jeune, { qid: 'Q2', nom: 'Fabio Parra' });
});
