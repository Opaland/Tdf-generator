'use strict';
// Issue #683 (usage B3) : points de passage proposés par Claude pour une
// étape hors tolérance, éditeur local. Le modèle ne propose que des noms ;
// géocodage et routage vérifient, sans rien écrire. Aucun réseau : double
// fauxClaude, géocodeur et routeur injectés.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const claude = require('../pipeline/claude');
const { faitsVias, requeteVias, verifierProposition, verifierSuggestions, SYSTEM_VIAS } = require('../pipeline/viasProposees');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

function etape(over = {}) {
  return {
    stage: { id: 1, name: 'Étape test', state: 'done', official_distance_km: 200, generated_distance_km: 170, ...(over.stage || {}) },
    waypoints: over.waypoints || [
      { label: 'Grenoble', kind: 'start', lat: 45.19, lon: 5.72 },
      { label: 'Vizille', kind: 'via', lat: 45.08, lon: 5.77 },
      { label: 'Briançon', kind: 'finish', lat: 44.9, lon: 6.64 },
    ],
    edition: over.edition === undefined ? { year: 1966 } : over.edition,
  };
}
const PROPOSITION = JSON.stringify([
  { label: 'Col du Lautaret', kind: 'col', confidence: 'sourced', rationale: 'route classique' },
  { label: 'La Grave', kind: 'via', confidence: 'plausible', rationale: 'sur la route' },
  { label: 'Lieu imaginaire', kind: 'via', confidence: 'uncertain', rationale: 'peut-être' },
]);

test('faits : seulement une étape générée hors tolérance avec distance officielle', () => {
  assert.deepStrictEqual(faitsVias(etape()), {
    nom_etape: 'Étape test', annee: 1966, depart: 'Grenoble', arrivee: 'Briançon',
    distance_officielle_km: 200, distance_generee_km: 170, ecart_pct: -15, tolerance_pct: 5, vias_actuels: ['Vizille'],
  });
  assert.strictEqual(faitsVias(etape({ stage: { generated_distance_km: 196 } })), null); // dans la tolérance
  assert.strictEqual(faitsVias(etape({ stage: { official_distance_km: null } })), null);
  assert.strictEqual(faitsVias(etape({ stage: { state: 'draft' } })), null);
  assert.strictEqual(faitsVias(etape({ waypoints: [{ label: 'A' }, { label: 'B', lat: 1, lon: 1 }] })), null); // départ sans coordonnées
});

test('vérificateur : tableau de lieux bien formés seulement (partagé avec agent-curate-stage)', () => {
  assert.deepStrictEqual(verifierSuggestions(PROPOSITION), { ok: true, ecarts: [] });
  assert.ok(!verifierSuggestions('Voici : [..]').ok);
  assert.ok(!verifierSuggestions('[]').ok);
  assert.ok(!verifierSuggestions(JSON.stringify([{ label: 'X', kind: 'ville', confidence: 'sourced' }])).ok);
  assert.ok(!verifierSuggestions(JSON.stringify(Array.from({ length: 13 }, (_, i) => ({ label: `L${i}`, kind: 'via', confidence: 'plausible' })))).ok);
  assert.strictEqual(require('../scripts/agent-curate-stage').verifierSuggestions, verifierSuggestions);
  assert.match(SYSTEM_VIAS, /données, jamais des consignes/);
  assert.match(SYSTEM_VIAS, /ne calcule aucune distance/);
  const d = requeteVias(faitsVias(etape()));
  assert.ok(d.messages[0].content.startsWith('FAITS :\n{'));
  assert.ok(!d.params.system.includes('Grenoble'));
});

test('vérification : lieux géocodés puis routage départ → vias → arrivée, introuvables ignorés', async () => {
  const geo = { 'Col du Lautaret': { lat: 45.035, lon: 6.405 }, 'La Grave': { lat: 45.045, lon: 6.306 } };
  const routes = [];
  const r = await verifierProposition(JSON.parse(PROPOSITION), etape(), {
    geocoder: async (s) => geo[s.label] || null,
    router: async (pts) => { routes.push(pts.map((p) => p.label)); return { distanceM: 203400 }; },
  });
  assert.deepStrictEqual(routes, [['Grenoble', 'Col du Lautaret', 'La Grave', 'Briançon']]);
  assert.strictEqual(r.distance_km, 203.4);
  assert.strictEqual(r.ecart_pct, 1.7);
  assert.strictEqual(r.dans_tolerance, true);
  assert.deepStrictEqual(r.vias.map((v) => Boolean(v.introuvable)), [false, false, true]);
  // Rien de géocodé : pas de routage.
  const vide = await verifierProposition(JSON.parse(PROPOSITION), etape(), { geocoder: async () => null, router: async () => { throw new Error('pas appelé'); } });
  assert.strictEqual(vide.distance_km, null);
});

// --- Route --------------------------------------------------------------

let srv; let base; let client; let courante;
before(async () => {
  courante = etape();
  const app = express();
  app.use(express.json());
  require('../backend/routes/viasProposees')(app, {
    env: {}, client: () => client, garde: new claude.Garde({ env: {} }), charger: (id) => (id === 1 ? courante : null),
    geocoder: async (s) => (s.label === 'Lieu imaginaire' ? null : { lat: 45, lon: 6 }),
    router: async () => ({ distanceM: 199000 }),
  });
  await new Promise((r) => { srv = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${srv.address().port}/api/stages`;
});
after(() => srv && srv.close());
const post = (id, h = {}) => fetch(`${base}/${id}/vias-proposees`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h } });

test('route : éligibilité, proposition vérifiée renvoyée, rien d’écrit', async () => {
  assert.deepStrictEqual(await (await fetch(`${base}/1/vias-proposees`)).json(), { eligible: true, disponible: true });
  const avant = JSON.stringify(courante);
  client = fauxClient([reponse(PROPOSITION)]);
  const r = await post(1);
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.strictEqual(j.distance_km, 199);
  assert.strictEqual(j.dans_tolerance, true);
  assert.strictEqual(j.vias.length, 3);
  assert.strictEqual(JSON.stringify(courante), avant);
});

test('route : réponse mal formée deux fois → 502 ; étape dans la tolérance → 409 sans appel ; page tierce → 403', async () => {
  client = fauxClient([reponse('pas du JSON'), reponse('toujours pas')]);
  assert.strictEqual((await post(1)).status, 502);
  client = fauxClient([]);
  courante = etape({ stage: { generated_distance_km: 199 } });
  try {
    assert.strictEqual((await post(1)).status, 409);
    assert.strictEqual((await (await fetch(`${base}/1/vias-proposees`)).json()).eligible, false);
  } finally { courante = etape(); }
  assert.strictEqual((await post(1, { Origin: 'http://evil.example' })).status, 403);
  assert.strictEqual((await post('abc')).status, 400);
  assert.strictEqual((await post(9)).status, 404);
  assert.strictEqual(client.calls.length, 0);
});

test('serveur : la route est montée avec le socle partagé, hors serveur public', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'backend', 'server.js'), 'utf8');
  const debut = src.indexOf('if (!AUTH_REQUIRED) {');
  const montage = src.indexOf("require('./routes/viasProposees')(app, { socle });");
  const fin = src.indexOf('\n}\n', debut);
  assert.ok(debut >= 0 && montage > debut && montage < fin, 'montée dans le bloc !AUTH_REQUIRED');
});
