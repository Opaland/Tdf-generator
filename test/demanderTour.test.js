'use strict';
// « Interroger le Tour » (story 52.1) : la réponse ne tient que sur ce que les
// outils ont rendu.
const test = require('node:test');
const assert = require('node:assert');
const d = require('../pipeline/demanderTour');
const { OUTILS } = require('../pipeline/outilsTour');

const lus = [{ passages: [{ edition: 1978, etape: '14', km: 87.4, altitude_imprimee_m: 1910 }] }];

test('nombres lus : acceptés, écrits à la française compris', () => {
  const v = d.verificateur('Le Tour à Pau ?');
  assert.deepStrictEqual(v('En 1978, étape 14, au km 87,4, à 1 910 m.', lus), { ok: true, ecarts: [] });
  assert.strictEqual(v('En 1978, vers le km 87.', lus).ok, true, 'arrondi d’une valeur lue');
});

test('nombre absent des résultats : refusé et nommé', () => {
  const v = d.verificateur('q')('En 1979, au km 87,4, à 2115 m.', lus);
  assert.strictEqual(v.ok, false);
  assert.deepStrictEqual(v.ecarts, ['nombre absent des données lues : 1979', 'nombre absent des données lues : 2115']);
});

test('un nombre de la question peut être repris, et les petits comptes passent', () => {
  const v = d.verificateur('Un col à plus de 2000 m ?');
  assert.strictEqual(v('Au-dessus de 2000 m : aucun des 2 passages lus.', lus).ok, true);
});

test('une année ne vient que des passages lus : ni de la question, ni de la liste des éditions', () => {
  const resultats = [{ passages: [{ edition: 1978 }], editions_transcrites: [1951, 1978] }];
  assert.strictEqual(d.verificateur('Bressuire ?')('Passé en 1951.', resultats).ok, false);
  assert.strictEqual(d.verificateur('Bressuire en 1911 ?')('Oui, en 1911.', resultats).ok, false);
  const coupe = '{"passages":[{"edition":1966}],"editions_transcrites":[1951,1952';
  assert.strictEqual(d.verificateur('q')('En 1952.', [coupe]).ok, false, 'liste coupée par la troncature');
  assert.strictEqual(d.verificateur('q')('En 1966.', [coupe]).ok, true);
});

test('aucune donnée lue : aucune réponse', () => {
  assert.deepStrictEqual(d.verificateur('q')('Le Tour passe à Pau.', []), { ok: false, ecarts: ['aucun outil consulté'] });
});

test('la demande porte les outils du serveur MCP et la question bornée', () => {
  assert.strictEqual(OUTILS.length, 4);
  const r = d.requeteDemander('Le Galibier dans les années 60 ?');
  assert.strictEqual(r.outils, OUTILS);
  assert.strictEqual(r.messages[0].content, 'Le Galibier dans les années 60 ?');
  assert.ok(d.questionValide('Pau ?'));
  for (const q of ['', 'a', 'x'.repeat(501), 4, null]) assert.ok(!d.questionValide(q), String(q));
});

test('outil réel : une entrée hostile lève, sans toucher au disque', () => {
  const fiche = OUTILS.find((o) => o.name === 'fiche_etape');
  assert.throws(() => fiche.run({ annee: 1978, etape: '../../x' }), /numéro d’étape|numéro d'étape/);
  assert.throws(() => fiche.run({ annee: 1978, etape: '1', chemin: '/etc' }), /argument inconnu/);
});

test('commande : essai à blanc sans appel, puis agent sur le double', async () => {
  const { main } = require('../scripts/demander');
  const { fauxClient, reponse } = require('./helpers/fauxClaude');
  const sorties = [];
  assert.strictEqual(await main(['Pau', '?', '--dry-run'], { ecrire: (t) => sorties.push(t), env: {} }), null);
  assert.match(sorties[0], /aucun appel/);
  const client = fauxClient([
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: 'etapes_edition', input: { annee: 1978 } }], usage: { input_tokens: 10, output_tokens: 5 } },
    reponse('L’édition 1978 est transcrite.'),
  ]);
  const r = await main(['Et 1978 ?'], { client, ecrire: () => {}, env: {} });
  assert.strictEqual(r.text, 'L’édition 1978 est transcrite.');
  assert.match(client.calls[1].messages[2].content[0].content, /"transcrite":true/);
  await assert.rejects(main([]), (e) => e.code === 'USAGE');
  await assert.rejects(main(['Pau ?', '--plafond', '9']), (e) => e.code === 'USAGE');
});

test('route : réservée à la page de l’éditeur, question validée, réponse vérifiée', async (t) => {
  const express = require('express');
  const claude = require('../pipeline/claude');
  const { fauxClient, reponse } = require('./helpers/fauxClaude');
  const tour = () => [
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: 'etapes_edition', input: { annee: 1978 } }], usage: { input_tokens: 10, output_tokens: 5 } },
    reponse('L’édition 1978 est transcrite.'),
  ];
  let client = fauxClient(tour());
  const app = express();
  app.use(express.json());
  require('../backend/routes/demander')(app, { env: {}, client: () => client, garde: new claude.Garde({ env: {} }), adresse: () => '127.0.0.1' });
  // eslint-disable-next-line no-unused-vars -- Express reconnaît le gestionnaire à ses 4 arguments
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message }));
  const serveur = app.listen(0, '127.0.0.1');
  t.after(() => serveur.close());
  await new Promise((r) => serveur.once('listening', r));
  const url = `http://127.0.0.1:${serveur.address().port}/api/claude/demander`;
  const poster = (corps, entetes = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...entetes }, body: JSON.stringify(corps) });
  assert.strictEqual((await poster({ question: 'Et 1978 ?' }, { Origin: 'http://ailleurs.example' })).status, 403);
  assert.strictEqual((await poster({ question: 7 })).status, 400);
  assert.strictEqual(client.calls.length, 0);
  const res = await poster({ question: 'Et 1978 ?' });
  assert.strictEqual(res.status, 200);
  const corps = await res.json();
  assert.strictEqual(corps.reponse, 'L’édition 1978 est transcrite.');
  assert.deepStrictEqual(corps.outils, ['etapes_edition']);
});
