'use strict';
// Issue #676 : l'agent de curation (scripts/agent-curate-stage.js) passe par
// la passerelle (pipeline/claude.js, AGENTS.md règle 17) : vérificateur de
// la réponse JSON, seconde demande, plafond, aucun vrai client sous les
// tests. Double injecté (test/helpers/fauxClaude.js), aucun réseau.
const { test } = require('node:test');
const assert = require('node:assert');
const claude = require('../pipeline/claude');
const agent = require('../scripts/agent-curate-stage');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const BON = JSON.stringify([
  { label: 'Col du Galibier', kind: 'col', confidence: 'sourced', rationale: 'profil officiel' },
  { label: 'Valloire', kind: 'via', confidence: 'plausible', rationale: 'pied du col' },
]);

test('verifierSuggestions : tableau JSON de lieux bien formés seulement', () => {
  assert.deepStrictEqual(agent.verifierSuggestions(BON), { ok: true, ecarts: [] });
  assert.ok(agent.verifierSuggestions('```json\n' + BON + '\n```').ok, 'bloc de code accepté');
  for (const [raw, motif] of [
    ['Voici : [..]', /tableau JSON/],
    ['[]', /vide/],
    ['{"label":"x"}', /tableau JSON/],
    [JSON.stringify([{ label: '', kind: 'via', confidence: 'sourced' }]), /label/],
    [JSON.stringify([{ label: 'x', kind: 'ville', confidence: 'sourced' }]), /kind/],
    [JSON.stringify([{ label: 'x', kind: 'via', confidence: 'sûr' }]), /confidence/],
    [JSON.stringify(['x']), /objet/],
    // Relecture adverse : une ligne « ::commande:: » dans le journal du job.
    [JSON.stringify([{ label: 'x\n::add-mask::1992', kind: 'via', confidence: 'sourced' }]), /une seule ligne/],
    [JSON.stringify([{ label: 'x', kind: 'via', confidence: 'sourced', rationale: 'a\r::error::b' }]), /une seule ligne/],
    [JSON.stringify([{ label: 'x', kind: 'via', confidence: 'sourced', rationale: 'y'.repeat(301) }]), /300/],
  ]) {
    const v = agent.verifierSuggestions(raw);
    assert.strictEqual(v.ok, false, raw);
    assert.match(v.ecarts.join(' ; '), motif, raw);
  }
});

test('proposer : réponse mal formée → seconde demande avec les écarts, puis lieux rendus', async () => {
  const client = fauxClient([reponse('Je pense à Valloire.'), reponse(BON)]);
  const r = await agent.proposer(client, 'consigne', { model: 'claude-opus-5-5', budget: new claude.Budget(1) });
  assert.strictEqual(r.attempts, 2);
  assert.deepStrictEqual(r.suggestions.map((s) => s.label), ['Col du Galibier', 'Valloire']);
  assert.strictEqual(client.calls.length, 2);
  assert.match(JSON.stringify(client.calls[1].messages), /Réponse refusée/);
  assert.ok(r.cost_usd > 0);
});

test('proposer : deux réponses mal formées → rejet, jamais une liste non vérifiée', async () => {
  const client = fauxClient([reponse('non'), reponse('toujours non')]);
  await assert.rejects(agent.proposer(client, 'c', { model: 'claude-opus-5-5' }), (e) => e.code === 'UNVERIFIED');
});

test('proposer : le plafond arrête avant la demande qui le dépasserait', async () => {
  const client = fauxClient([reponse(BON)]);
  await assert.rejects(agent.proposer(client, 'c', { model: 'claude-opus-5-5', budget: new claude.Budget(0.0001) }), (e) => e.code === 'BUDGET');
  assert.strictEqual(client.calls.length, 0);
});

test('main : sous les tests, aucun vrai client, refusé avant tout import ou appel réseau', async () => {
  await assert.rejects(agent.main(['--year', '1992', '--stage', '13']), (e) => e.code === 'HARNAIS');
});

test('main : entrées validées (année, étape, plafond)', async () => {
  for (const argv of [['--year', '92', '--stage', '13'], ['--year', '1992'], ['--year', '1992', '--stage', '13;id'], ['--year', '1992', '--stage', '13', '--plafond', '50']]) {
    await assert.rejects(agent.main(argv), (e) => e.code === 'USAGE', argv.join(' '));
  }
  assert.strictEqual(agent.parsePlafond(undefined), 1);
});
