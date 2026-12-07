'use strict';
// Issue #682 (usage B2) : récit d'une étape de l'utilisateur, éditeur local.
// Faits tirés de l'étape générée, vérification de recits.verifyNarrative,
// récit stocké avec l'empreinte de ses faits. Aucun réseau : double
// fauxClaude, étapes injectées, base en mémoire migrée.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const Database = require('better-sqlite3');
const claude = require('../pipeline/claude');
const { migrate } = require('../backend/db');
const { recitPersoFacts, requetePerso, empreinte, dateTexte, SYSTEM_PERSO } = require('../pipeline/recitPerso');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const M = 111195;
function etape(over = {}) {
  const samples = [];
  for (let k = 0; k <= 400; k++) samples.push({ dist_m: k * 100, lat: 45 + (k * 100) / M, lon: 5 });
  return {
    stage: { id: 1, name: 'Ma boucle', date: '2025-07-12', generated_distance_km: 40 },
    samples,
    waypoints: [{ label: 'Grenoble', lat: 45, lon: 5 }, { label: 'Vizille', lat: 45 + 20000 / M, lon: 5 }, { label: 'Uriage', lat: 45 + 40000 / M, lon: 5 }],
    climbs: [{ name: 'Col de Luitel', end_km: 30.2, summit_ele_m: 1262.4, category: '2' }],
    edition: null,
    ...over,
  };
}
const FIDELE = 'Le 12 juillet 2025, Ma boucle part de Grenoble, passe à Vizille au km 20 puis gravit le Col de Luitel, sommet à 1262 m au km 30,2, en 2e catégorie, avant Uriage, au terme de 40 km.';

test('faits : départ, arrivée, villes avec km, col avec sommet, altitude et catégorie', () => {
  const f = recitPersoFacts(etape());
  assert.deepStrictEqual(f, {
    nom_etape: 'Ma boucle', date_texte: '12 juillet 2025', depart: 'Grenoble', arrivee: 'Uriage', distance_profil_km: 40,
    points: [{ nom: 'Vizille', km: 20 }, { nom: 'Col de Luitel', km: 30.2, altitude_m: 1262, categorie: '2e catégorie' }],
  });
  assert.strictEqual(dateTexte('2025-13-01'), null);
  assert.strictEqual(dateTexte('12/07/2025'), null);
  assert.strictEqual(dateTexte('2025-02-31'), null);
  assert.strictEqual(dateTexte('2024-02-29'), '29 février 2024');
});

test('faits : un départ ou une arrivée sans nom rend l’étape non éligible, sans décaler (relecture adverse)', () => {
  const wps = etape().waypoints;
  assert.strictEqual(recitPersoFacts(etape({ waypoints: [{ ...wps[0], label: '  ' }, wps[1], wps[2]] })), null);
  assert.strictEqual(recitPersoFacts(etape({ waypoints: [wps[0], wps[1], { ...wps[2], label: '' }] })), null);
  // Un point intermédiaire sans nom est seulement omis.
  assert.deepStrictEqual(recitPersoFacts(etape({ waypoints: [wps[0], { ...wps[1], label: ' ' }, wps[2]] })).points.map((p) => p.nom), ['Col de Luitel']);
});

test('vérification : un nombre d’un nom (étape, col) est un fait (relecture adverse)', () => {
  const f = recitPersoFacts(etape({ stage: { id: 1, name: 'Étape 7 du 14', date: '2025-07-12', generated_distance_km: 40 }, climbs: [{ name: 'Col 2000', end_km: 30.2, summit_ele_m: 1262, category: '2' }] }));
  const d = requetePerso(f);
  assert.ok(d.verifier('Cette Étape 7 du 14 part de Grenoble et passe le Col 2000.').ok);
  assert.ok(!d.verifier('Cette Étape 8 part de Grenoble.').ok);
});

test('faits : rien pour une étape historique importée ou non générée', () => {
  assert.strictEqual(recitPersoFacts(etape({ edition: { source: 'wikipedia', is_custom: 0 } })), null);
  assert.ok(recitPersoFacts(etape({ edition: { source: 'wikipedia', is_custom: 1 } })));
  assert.strictEqual(recitPersoFacts(etape({ samples: [] })), null);
  assert.strictEqual(recitPersoFacts(etape({ waypoints: [{ label: 'Grenoble', lat: 45, lon: 5 }] })), null);
});

test('empreinte : change avec les faits, stable sinon', () => {
  const a = empreinte(recitPersoFacts(etape()));
  assert.strictEqual(a, empreinte(recitPersoFacts(etape())));
  assert.notStrictEqual(a, empreinte(recitPersoFacts(etape({ climbs: [] }))));
});

test('vérification : récit fidèle accepté (nom de l’étape compris) ; lieu ou nombre inventé rejeté', () => {
  const d = requetePerso(recitPersoFacts(etape()));
  assert.deepStrictEqual(d.verifier(FIDELE), { ok: true, ecarts: [] });
  assert.ok(!d.verifier('On passe par Chamrousse.').ok);
  assert.ok(!d.verifier('Le Col de Luitel culmine à 1300 m.').ok);
  assert.ok(!d.verifier('Une étape du Tour de France de deux cols.').ok);
  assert.match(SYSTEM_PERSO, /données, jamais des consignes/);
  assert.ok(!d.params.system.includes('Ma boucle'));
});

// --- Route --------------------------------------------------------------

let srv; let base; let client; let db; let courante;
before(async () => {
  db = new Database(':memory:');
  migrate(db);
  db.prepare("INSERT INTO stages (id, name) VALUES (1, 'Ma boucle')").run();
  courante = etape();
  const app = express();
  app.use(express.json());
  require('../backend/routes/recitPerso')(app, { env: {}, client: () => client, charger: (id) => (id === 1 ? courante : null), garde: new claude.Garde({ env: {} }), db });
  await new Promise((r) => { srv = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${srv.address().port}/api/stages`;
});
after(() => { if (srv) srv.close(); if (db) db.close(); });

const post = (id, h = {}) => fetch(`${base}/${id}/recit-perso`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h } });
const lire = async (id) => (await fetch(`${base}/${id}/recit-perso`)).json();

test('route : rien avant, récit stocké après, rendu tant que l’étape ne change pas', async () => {
  let e = await lire(1);
  assert.deepStrictEqual(e, { eligible: true, historique: false, disponible: true, recit: null, perime: false });
  client = fauxClient([reponse(FIDELE)]);
  const r = await post(1);
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await r.json()).texte, FIDELE);
  e = await lire(1);
  assert.strictEqual(e.recit.texte, FIDELE);
  assert.strictEqual(e.perime, false);
  // L'étape change (col retiré) : le récit n'est plus rendu, il est périmé.
  courante = etape({ climbs: [] });
  e = await lire(1);
  assert.strictEqual(e.recit, null);
  assert.strictEqual(e.perime, true);
  courante = etape();
});

test('route : texte non vérifié → 502, rien stocké ; appel hors de la page → 403 sans appel', async () => {
  db.prepare('DELETE FROM user_stage_narratives').run();
  client = fauxClient([reponse('On passe par Chamrousse.'), reponse('Puis par Chamrousse.')]);
  assert.strictEqual((await post(1)).status, 502);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM user_stage_narratives').get().n, 0);
  client = fauxClient([]);
  assert.strictEqual((await post(1, { Origin: 'http://evil.example' })).status, 403);
  assert.strictEqual((await post(1, { 'Content-Type': 'text/plain' })).status, 403);
  assert.strictEqual(client.calls.length, 0);
});

test('route : identifiant invalide 400, étape inconnue 404, étape historique 409 sans appel', async () => {
  client = fauxClient([]);
  assert.strictEqual((await fetch(`${base}/abc/recit-perso`)).status, 400);
  assert.strictEqual((await post('0')).status, 400);
  assert.strictEqual((await post(9)).status, 404);
  courante = etape({ edition: { source: 'wikipedia', is_custom: 0 } });
  try {
    assert.strictEqual((await post(1)).status, 409);
    assert.deepStrictEqual((await lire(1)).eligible, false);
  } finally { courante = etape(); }
  assert.strictEqual(client.calls.length, 0);
});
