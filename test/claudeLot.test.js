'use strict';
// Issue #674 : rédaction par l'API Message Batches (moitié prix) dans la
// passerelle — même vérificateur que l'appel direct, rejets renvoyés dans un
// lot suivant, plafond vérifié avant chaque lot, coût à 50 %. Double
// injecté, aucun réseau, aucune attente réelle.
const { test } = require('node:test');
const assert = require('node:assert');
const claude = require('../pipeline/claude');
const { fauxClientLot, reponse } = require('./helpers/fauxClaude');

const params = { model: 'm', max_tokens: 1000, betas: ['x'], fallbacks: 'default', output_config: { effort: 'medium' } };
const verifier = (texte) => (texte.includes('faux') ? { ok: false, ecarts: ['faux'] } : { ok: true, ecarts: [] });
const base = (demandes, extra = {}) => ({
  params, demandes, relance: (e) => `sans ${e.join(', ')}`, cout: (u) => (u.input_tokens + u.output_tokens) / 1e6, attendre: async () => {}, ...extra,
});
const item = (id) => ({ id, messages: [{ role: 'user', content: `faits ${id}` }], verifier });

test('redigerLot : un lot, vérification, rejet renvoyé dans un second lot, coût à moitié prix', async () => {
  const client = fauxClientLot([
    { r0: reponse('bon A'), r1: reponse('texte faux'), r2: { type: 'errored' } },
    { r0: reponse('bon B') },
  ]);
  const res = await claude.redigerLot(client, base([item('1978/1'), item('1978/2'), item('1978/3')]));
  assert.strictEqual(client.lots.length, 2);
  // custom_id sûrs (l'API refuse « / ») ; ni fallbacks ni betas dans une demande de lot.
  assert.deepStrictEqual(client.lots[0].map((r) => r.custom_id), ['r0', 'r1', 'r2']);
  assert.ok(!('fallbacks' in client.lots[0][0].params) && !('betas' in client.lots[0][0].params));
  assert.strictEqual(client.lots[1].length, 1, 'seul le rejeté repart');
  assert.match(JSON.stringify(client.lots[1][0].params.messages), /sans faux/);
  assert.deepStrictEqual(res['1978/1'], { ok: true, text: 'bon A', model: 'modele-de-test', usage: { input_tokens: 1000, output_tokens: 200 }, cost_usd: 0.0006, attempts: 1, rejets: [] });
  assert.strictEqual(res['1978/2'].ok, true);
  assert.strictEqual(res['1978/2'].attempts, 2);
  assert.deepStrictEqual(res['1978/2'].rejets, [['faux']]);
  assert.strictEqual(res['1978/2'].cost_usd, 0.0012);
  assert.deepStrictEqual([res['1978/3'].ok, res['1978/3'].code], [false, 'errored']);
});

test('redigerLot : deux rejets → UNVERIFIED, refus → REFUSAL, absent des résultats → signalé', async () => {
  const client = fauxClientLot([
    { r0: reponse('faux 1'), r1: reponse('', { stop_reason: 'refusal' }) },
    { r0: reponse('faux 2') },
  ]);
  const res = await claude.redigerLot(client, base([item('a'), item('b'), item('c')]));
  assert.deepStrictEqual([res.a.ok, res.a.code, res.a.attempts], [false, 'UNVERIFIED', 2]);
  assert.deepStrictEqual(res.a.rejets, [['faux'], ['faux']]);
  assert.deepStrictEqual([res.b.ok, res.b.code], [false, 'REFUSAL']);
  assert.deepStrictEqual([res.c.ok, res.c.code], [false, 'absent']);
});

test('redigerLot : le plafond est vérifié avant chaque lot, sur le coût maximal à moitié prix', async () => {
  // 2 demandes × (entrée estimée + 1000 de sortie) / 1e6 × 0,5 ≈ 0,001 $ : un plafond de 0,0005 $ refuse le lot.
  const client = fauxClientLot([{ r0: reponse('bon') }]);
  const res = await claude.redigerLot(client, base([item('a'), item('b')], { budget: new claude.Budget(0.0005) }));
  assert.strictEqual(client.lots.length, 0, 'aucun lot soumis');
  assert.deepStrictEqual([res.a.code, res.b.code], ['BUDGET', 'BUDGET']);
  // Assez pour le premier lot : la dépense réelle est débitée à moitié prix.
  const b = new claude.Budget(1);
  const c2 = fauxClientLot([{ r0: reponse('bon') }]);
  await claude.redigerLot(c2, base([item('a')], { budget: b }));
  assert.strictEqual(b.depense, 0.0006);
});

test('redigerLot : délai dépassé → lot annulé, demandes en échec DELAI', async () => {
  let t = 0;
  const client = fauxClientLot([{ r0: reponse('bon') }]);
  client.messages.batches.retrieve = async (id) => ({ id, processing_status: 'in_progress' });
  const res = await claude.redigerLot(client, base([item('a')], { maintenant: () => (t += 1000), delaiMaxMs: 2500 }));
  assert.deepStrictEqual(client.annules, ['lot_1']);
  assert.deepStrictEqual([res.a.ok, res.a.code], [false, 'DELAI']);
});

test('redigerLot : vérificateur, relance et client de lots obligatoires', async () => {
  const client = fauxClientLot([]);
  await assert.rejects(claude.redigerLot(client, { ...base([{ id: 'a', messages: [] }]) }), (e) => e.code === 'HARNAIS');
  await assert.rejects(claude.redigerLot(client, { ...base([item('a')]), relance: null }), (e) => e.code === 'HARNAIS');
  await assert.rejects(claude.redigerLot({ beta: {} }, base([item('a')])), (e) => e.code === 'HARNAIS');
});

// Relecture adverse de #674.
test('redigerLot : une panne au second lot rend les textes déjà vérifiés, annule le lot en cours', async () => {
  const client = fauxClientLot([{ r0: reponse('bon A'), r1: reponse('texte faux') }]);
  const res = await claude.redigerLot(client, base([item('a'), item('b')]));
  assert.strictEqual(res.a.ok, true, 'texte payé et vérifié : rendu malgré la panne');
  assert.deepStrictEqual([res.b.ok, res.b.code], [false, 'ERREUR']);
  assert.match(res.b.motif, /lot inattendu/);
  // Panne pendant le suivi d'un lot créé : annulé, identifiant dans le motif.
  const c2 = fauxClientLot([{ r0: reponse('bon') }]);
  c2.messages.batches.retrieve = async () => { throw new Error('réseau'); };
  const r2 = await claude.redigerLot(c2, base([item('a')]));
  assert.deepStrictEqual(c2.annules, ['lot_1']);
  assert.match(r2.a.motif, /réseau \(lot lot_1\)/);
});

test('redigerLot : délai dépassé → annulé, puis ce qui est déjà rédigé est lu et gardé', async () => {
  let t = 0;
  const client = fauxClientLot([{ r0: reponse('bon'), r1: { type: 'canceled' } }]);
  let suivis = 0;
  client.messages.batches.retrieve = async (id) => ({ id, processing_status: client.annules.length && ++suivis > 1 ? 'ended' : 'in_progress' });
  const b = new claude.Budget(1);
  const res = await claude.redigerLot(client, base([item('a'), item('b')], { maintenant: () => (t += 1000), delaiMaxMs: 2500, budget: b }));
  assert.deepStrictEqual(client.annules, ['lot_1']);
  assert.strictEqual(res.a.ok, true);
  assert.deepStrictEqual([res.b.ok, res.b.code], [false, 'DELAI']);
  assert.strictEqual(b.depense, 0.0006, 'dépense du texte lu comptée');
  assert.strictEqual(client.lots.length, 1, 'aucun second lot après le délai');
});

test('redigerLot : coût inconnu jamais compté pour 0 — lot refusé (règle 10)', async () => {
  const client = fauxClientLot([{ r0: reponse('bon') }]);
  const res = await claude.redigerLot(client, base([item('a')], { cout: () => null, budget: new claude.Budget(1) }));
  assert.strictEqual(client.lots.length, 0);
  assert.deepStrictEqual([res.a.ok, res.a.code], [false, 'BUDGET']);
});

test('redigerLot : identifiants en double refusés', async () => {
  await assert.rejects(claude.redigerLot(fauxClientLot([]), base([item('a'), item('a')])), (e) => e.code === 'HARNAIS');
});

test('redigerLot : texte tronqué ou vide jamais retenu ; le second lot reprend le texte rejeté', async () => {
  const client = fauxClientLot([
    { r0: reponse('bon mais coupé', { stop_reason: 'max_tokens' }), r1: reponse('') },
    { r0: reponse('bon A'), r1: reponse('bon B') },
  ]);
  const res = await claude.redigerLot(client, base([item('a'), item('b')]));
  assert.deepStrictEqual(res.a.rejets, [['texte tronqué']]);
  assert.deepStrictEqual(res.b.rejets, [['texte vide']]);
  const fil = client.lots[1][0].params.messages;
  assert.deepStrictEqual(fil.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.match(JSON.stringify(fil[1].content), /bon mais coupé/);
});
