'use strict';
// Boucle d'agent de la passerelle (story 52.1) : outils exécutés, erreurs
// rendues au modèle, tours et budget bornés, réponse vérifiée. Double seul.
const test = require('node:test');
const assert = require('node:assert');
const claude = require('../pipeline/claude');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const appel = (name, input, id = 'tu_1') => ({
  model: 'modele-de-test', stop_reason: 'tool_use',
  content: [{ type: 'tool_use', id, name, input }],
  usage: { input_tokens: 100, output_tokens: 10 },
});
const outils = [{
  name: 'doubler', description: 'd', inputSchema: { type: 'object', properties: { n: { type: 'integer' } } },
  run: ({ n }) => {
    if (!Number.isInteger(n)) throw Object.assign(new Error('entier attendu'), { entree: true });
    return { double: n * 2 };
  },
}];
const base = {
  params: { model: 'm', max_tokens: 100 }, messages: [{ role: 'user', content: 'q' }], outils,
  verifier: () => ({ ok: true, ecarts: [] }), relance: (e) => `refusé : ${e.join(', ')}`,
};

test('exécute l’outil demandé et rend son résultat au modèle', async () => {
  const c = fauxClient([appel('doubler', { n: 4 }), reponse('8')]);
  const r = await claude.agir(c, base);
  assert.strictEqual(r.text, '8');
  assert.deepStrictEqual(r.appels, [{ name: 'doubler', input: { n: 4 }, erreur: false }]);
  assert.deepStrictEqual(c.calls[0].tools, [{ name: 'doubler', description: 'd', input_schema: outils[0].inputSchema }]);
  const retour = c.calls[1].messages[2];
  assert.strictEqual(retour.role, 'user');
  assert.deepStrictEqual(retour.content, [{ type: 'tool_result', tool_use_id: 'tu_1', content: '{"double":8}' }]);
  assert.strictEqual(r.usage.input_tokens, 1100);
});

test('entrée refusée ou outil inconnu : erreur d’outil, pas d’exception', async () => {
  const c = fauxClient([appel('doubler', { n: 'x' }), appel('effacer', {}, 'tu_2'), reponse('désolé')]);
  const r = await claude.agir(c, base);
  assert.strictEqual(c.calls[1].messages[2].content[0].is_error, true);
  assert.match(c.calls[2].messages[4].content[0].content, /outil inconnu/);
  assert.deepStrictEqual(r.appels.map((a) => a.erreur), [true, true]);
});

test('le vérificateur reçoit les résultats lus, et un rejet relance une fois', async () => {
  const vus = [];
  const c = fauxClient([appel('doubler', { n: 2 }), reponse('5'), reponse('4')]);
  const r = await claude.agir(c, {
    ...base,
    verifier: (t, resultats) => { vus.push(resultats.length); return { ok: t === '4', ecarts: ['5'] }; },
  });
  assert.strictEqual(r.text, '4');
  assert.deepStrictEqual(vus, [1, 1]);
  assert.strictEqual(c.calls[2].messages.at(-1).content, 'refusé : 5');
});

test('tours bornés : un modèle qui n’arrête pas d’appeler est coupé', async () => {
  const c = fauxClient([1, 2, 3].map((i) => appel('doubler', { n: i }, `t${i}`)));
  await assert.rejects(claude.agir(c, { ...base, tours: 3 }), (e) => e.code === 'UNVERIFIED' && e.usage.input_tokens === 300);
  assert.strictEqual(c.calls.length, 3);
});

test('budget vérifié avant chaque demande, refus du modèle levé', async () => {
  const c = fauxClient([appel('doubler', { n: 1 }), reponse('2')]);
  await assert.rejects(
    claude.agir(c, { ...base, budget: new claude.Budget(1), cout: () => 0.9 }),
    (e) => e.code === 'BUDGET' && e.usage.input_tokens === 100);
  assert.strictEqual(c.calls.length, 1, 'la seconde demande n’est pas partie');
  await assert.rejects(claude.agir(fauxClient([reponse('', { stop_reason: 'refusal' })]), base), (e) => e.code === 'REFUSAL');
});

test('sans vérificateur, rien ne part', async () => {
  await assert.rejects(claude.agir(fauxClient([]), { ...base, verifier: undefined }), (e) => e.code === 'HARNAIS');
});

test('résultat tronqué : le vérificateur ne voit que ce que le modèle a reçu', async () => {
  const claude = require('../pipeline/claude');
  const { fauxClient, reponse } = require('./helpers/fauxClaude');
  const outils = [{ name: 'gros', description: 'd', inputSchema: { type: 'object' }, run: () => ({ debut: 111, remplissage: 'x'.repeat(50000), fin: 2645 }) }];
  const client = fauxClient([
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: 'gros', input: {} }], usage: { input_tokens: 1, output_tokens: 1 } },
    reponse('ok'),
  ]);
  let vus;
  await claude.agir(client, {
    params: { max_tokens: 10 }, messages: [{ role: 'user', content: 'q' }], outils,
    verifier: (texte, resultats) => { vus = JSON.stringify(resultats); return { ok: true }; },
    relance: () => '', cout: () => 0,
  });
  assert.match(vus, /111/);
  assert.doesNotMatch(vus, /2645/);
});
