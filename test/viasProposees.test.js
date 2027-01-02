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

let srv; let base; let client; let courante; let routeur; let geo; let horsLigne = false;
before(async () => {
  courante = etape();
  const app = express();
  app.use(express.json());
  require('../backend/routes/viasProposees')(app, {
    env: {}, client: () => client, garde: new claude.Garde({ env: {} }), charger: (id) => (id === 1 ? courante : null),
    geocoder: (s) => geo(s),
    router: (pts, profile) => routeur(pts, profile),
    horsLigne: () => horsLigne,
  });
  geo = async (s) => (s.label === 'Lieu imaginaire' ? null : { lat: 45, lon: 6 });
  routeur = async () => ({ distanceM: 199000 });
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

test('vérification : écart négatif, hors tolérance des deux côtés (mutations de la relecture adverse)', async () => {
  const v = (m) => verifierProposition(JSON.parse(PROPOSITION), etape(), { geocoder: async () => ({ lat: 45, lon: 6 }), router: async () => ({ distanceM: m }) });
  assert.deepStrictEqual(await v(194000).then((r) => [r.ecart_pct, r.dans_tolerance]), [-3, true]);
  assert.deepStrictEqual(await v(184000).then((r) => [r.ecart_pct, r.dans_tolerance]), [-8, false]);
  assert.deepStrictEqual(await v(216000).then((r) => [r.ecart_pct, r.dans_tolerance]), [8, false]);
  await assert.rejects(() => v(NaN), /routage sans distance/);
  // Panne du géocodeur : comptée à part, pas « introuvable » seulement.
  const p = await verifierProposition(JSON.parse(PROPOSITION), etape(), { geocoder: async () => { throw new Error('réseau'); }, router: async () => ({ distanceM: 1 }) });
  assert.strictEqual(p.pannes, 3);
  assert.strictEqual(p.distance_km, null);
});

test('route : routeur en échec → 502 ; géocodage en panne → 502 ; hors ligne → 503 ; profil de l’étape transmis', async () => {
  client = fauxClient([reponse(PROPOSITION)]);
  routeur = async () => { throw new Error('BRouter 403'); };
  assert.strictEqual((await post(1)).status, 502);
  routeur = async () => ({ distanceM: 199000 });
  client = fauxClient([reponse(PROPOSITION)]);
  geo = async () => { throw new Error('réseau'); };
  assert.strictEqual((await post(1)).status, 502);
  geo = async () => ({ lat: 45, lon: 6 });
  horsLigne = true;
  client = fauxClient([]);
  try { assert.strictEqual((await post(1)).status, 503); } finally { horsLigne = false; }
  assert.strictEqual(client.calls.length, 0);
  let vu;
  routeur = async (pts, profile) => { vu = profile; return { distanceM: 199000 }; };
  courante = etape({ stage: { routing_profile: 'shortest' } });
  client = fauxClient([reponse(PROPOSITION)]);
  try { assert.strictEqual((await post(1)).status, 200); } finally { courante = etape(); routeur = async () => ({ distanceM: 199000 }); }
  assert.strictEqual(vu, 'shortest');
});

test('serveur : la route est montée avec le socle partagé, hors serveur public', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'backend', 'server.js'), 'utf8');
  const debut = src.indexOf('if (!AUTH_REQUIRED) {');
  const montage = src.indexOf("require('./routes/viasProposees')(app, { socle });");
  const fin = src.indexOf('\n}\n', debut);
  assert.ok(debut >= 0 && montage > debut && montage < fin, 'montée dans le bloc !AUTH_REQUIRED');
});

test('distance de vérification du routage voiture : comptée par la route, dite à l’écran (#1211)', async () => {
  const EF = require('../frontend/common.js');
  const legs = (...r) => async () => ({ distanceM: 199000, legs: r.map((router) => ({ router })) });
  // Sa propre application : la Garde limite à 5 appels par minute.
  const demander = async (router) => {
    const app = express();
    app.use(express.json());
    require('../backend/routes/viasProposees')(app, {
      env: {}, client: () => fauxClient([reponse(PROPOSITION)]), garde: new claude.Garde({ env: {} }), charger: () => etape(),
      geocoder: async () => ({ lat: 45, lon: 6 }), router, horsLigne: () => false,
    });
    const s = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
    try {
      return await (await fetch(`http://127.0.0.1:${s.address().port}/api/stages/1/vias-proposees`, { method: 'POST', headers: { 'Content-Type': 'application/json' } })).json();
    } finally { s.close(); }
  };
  const mixte = await demander(legs('brouter', 'osrm', 'brouter'));
  assert.deepStrictEqual([mixte.troncons_voiture, mixte.troncons], [1, 3]);
  const velo = await demander(legs('brouter', 'brouter'));
  assert.deepStrictEqual([velo.troncons_voiture, velo.troncons], [0, 2]);
  assert.strictEqual(EF.avisRoutageVoiture(velo), '');
  assert.strictEqual(EF.avisRoutageVoiture(mixte),
    'Attention : un des 3 tronçons de cette distance suit un itinéraire pour les voitures, le calcul pour les vélos n’ayant pas abouti. À vélo, la distance peut être différente.');
  assert.strictEqual(EF.avisRoutageVoiture({ troncons_voiture: 2, troncons: 3 }),
    'Attention : 2 des 3 tronçons de cette distance suivent un itinéraire pour les voitures, le calcul pour les vélos n’ayant pas abouti. À vélo, la distance peut être différente.');
  for (const n of [1, 3]) {
    assert.strictEqual(EF.avisRoutageVoiture({ troncons_voiture: n, troncons: n }),
      'Attention : cette distance suit un itinéraire pour les voitures, le calcul pour les vélos n’ayant pas abouti. À vélo, elle peut être différente.');
  }
  const stageJs = require('fs').readFileSync(require('path').join(__dirname, '..', 'frontend', 'stage.js'), 'utf8');
  assert.match(stageJs, /EF\.avisRoutageVoiture\(proposition\)/);
});

test('un tronçon simulé (bascule hors ligne) ne donne pas de distance vérifiée (#1211)', async () => {
  const full = { stage: { official_distance_km: 100 }, waypoints: [{ label: 'A', lat: 45, lon: 5 }, { label: 'B', lat: 45.5, lon: 5.5 }] };
  await assert.rejects(() => verifierProposition([{ label: 'X', kind: 'via', confidence: 'haute' }], full, {
    geocoder: async () => ({ lat: 45.2, lon: 5.2 }),
    router: async () => ({ distanceM: 100000, legs: [{ router: 'osrm' }, { router: 'simulateur' }] }),
  }), /routage simulé/);
});
