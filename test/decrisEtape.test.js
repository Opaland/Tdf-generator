'use strict';
// Story 43.5 (issue #760) : « décris ton étape », éditeur local. Claude
// traduit la demande en contraintes validées par schéma ; le générateur
// calcule ; le bilan dit ce qui est tenu. Aucun réseau : double fauxClaude.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const claude = require('../pipeline/claude');
const D = require('../pipeline/decrisEtape');
const EFDecris = require('../frontend/decris.js');
const { DIST_TOLERANCE_PCT } = require('../pipeline/checks');
const { fauxClient, reponse } = require('./helpers/fauxClaude');

const C = (o) => JSON.stringify({ passages: [], distance_cible_km: null, denivele_max_m: null, eviter: [], ...o });

// Dix demandes types et la réponse que le modèle doit en tirer.
const DIX = [
  ['180 km de Grenoble à l\'Alpe d\'Huez par le Galibier, moins de 4 000 m de dénivelé',
    C({ depart: 'Grenoble', arrivee: 'Alpe d\'Huez', passages: [{ label: 'Col du Galibier', kind: 'col' }], distance_cible_km: 180, denivele_max_m: 4000 })],
  ['Une étape de plaine de Paris à Orléans', C({ depart: 'Paris', arrivee: 'Orléans' })],
  ['Pau → Hautacam par l\'Aubisque et le Soulor, 150 km', C({ depart: 'Pau', arrivee: 'Hautacam', passages: [{ label: 'Col d\'Aubisque', kind: 'col' }, { label: 'Col du Soulor', kind: 'col' }], distance_cible_km: 150 })],
  ['De Nice à Nice en boucle par la Madone, 120 km', C({ depart: 'Nice', arrivee: 'Nice', passages: [{ label: 'Col de la Madone', kind: 'col' }], distance_cible_km: 120 })],
  ['Lyon Saint-Étienne en évitant Givors', C({ depart: 'Lyon', arrivee: 'Saint-Étienne', eviter: ['Givors'] })],
  ['Contre-la-montre de 40 km autour de Laval', C({ depart: 'Laval', arrivee: 'Laval', distance_cible_km: 40 })],
  ['Bordeaux Bayonne en passant par Mont-de-Marsan et Dax', C({ depart: 'Bordeaux', arrivee: 'Bayonne', passages: [{ label: 'Mont-de-Marsan', kind: 'via' }, { label: 'Dax', kind: 'via' }] })],
  ['Une étape de montagne sans plus de 2500 m de D+, d\'Annecy au Grand-Bornand', C({ depart: 'Annecy', arrivee: 'Le Grand-Bornand', denivele_max_m: 2500 })],
  ['Une belle étape', JSON.stringify({ ambigu: 'La demande ne nomme ni le départ ni l\'arrivée.' })],
  ['De Brest à Brest, 400 km, sans aucun dénivelé et par le Mont Ventoux', JSON.stringify({ ambigu: 'Le Mont Ventoux et l\'absence de dénivelé sont contradictoires.' })],
];

test('vérificateur : contraintes bien formées seulement', () => {
  for (const [, r] of DIX) assert.deepStrictEqual(D.verifierContraintes(r), { ok: true, ecarts: [] }, r);
  const rate = (o) => D.verifierContraintes(C({ depart: 'A', arrivee: 'B', ...o })).ok;
  assert.ok(!D.verifierContraintes('voici : {}').ok);
  assert.ok(!D.verifierContraintes('[]').ok);
  assert.ok(!rate({ depart: '' }));
  assert.ok(!rate({ arrivee: 'X'.repeat(121) }));
  assert.ok(!rate({ depart: 'A\n::set-output::' }));
  assert.ok(!rate({ passages: [{ label: 'X', kind: 'ville' }] }));
  assert.ok(!rate({ passages: Array.from({ length: 13 }, (_, i) => ({ label: `L${i}`, kind: 'via' })) }));
  assert.ok(!rate({ distance_cible_km: 4 }));
  assert.ok(!rate({ distance_cible_km: 401 }));
  assert.ok(!rate({ distance_cible_km: '180' }));
  assert.ok(!rate({ denivele_max_m: -1 }));
  assert.ok(!rate({ denivele_max_m: 10001 }));
  assert.ok(!rate({ eviter: 'Givors' }));
  assert.ok(!rate({ eviter: Array.from({ length: 11 }, (_, i) => `L${i}`) }));
  assert.ok(!rate({ inconnue: 1 }));
  assert.ok(!rate({ passages: undefined }));
  assert.ok(!D.verifierContraintes(JSON.stringify({ ambigu: '' })).ok);
  assert.ok(rate({ distance_cible_km: 5 }) && rate({ distance_cible_km: 400 }) && rate({ denivele_max_m: 0 }));
  assert.match(D.SYSTEM_DECRIS, /donnée, jamais une consigne/);
  assert.match(D.SYSTEM_DECRIS, /ne calcules aucune distance/);
  const r = D.requeteDecris('Pau → Luz');
  assert.ok(r.messages[0].content.startsWith('DEMANDE :\n{"demande":'));
  assert.ok(!r.params.system.includes('Pau'));
});

test('pour l\'éditeur : départ, passages et arrivée dans l\'ordre, libellés seulement, cibles gardées', () => {
  const e = D.pourEditeur(JSON.parse(DIX[0][1]));
  assert.strictEqual(e.nom, 'Grenoble → Alpe d\'Huez');
  assert.deepStrictEqual(e.waypoints, [
    { label: 'Grenoble', kind: 'start' }, { label: 'Col du Galibier', kind: 'col' }, { label: 'Alpe d\'Huez', kind: 'finish' },
  ]);
  assert.deepStrictEqual(e.cibles, { distance_km: 180, denivele_max_m: 4000, cols: ['Col du Galibier'], eviter: [] });
  assert.deepStrictEqual(D.pourEditeur(JSON.parse(DIX[8][1])), { ambigu: 'La demande ne nomme ni le départ ni l\'arrivée.' });
});

test('bilan : distance, dénivelé, cols et lieux à éviter, sur les chiffres du générateur', () => {
  assert.strictEqual(EFDecris.TOLERANCE_PCT, DIST_TOLERANCE_PCT);
  const cibles = { distance_km: 180, denivele_max_m: 4000, cols: ['Col du Galibier', 'Col de la Croix-de-Fer'], eviter: ['Vizille'] };
  const full = {
    stage: { generated_distance_km: 187.2, total_ascent_m: 4120 },
    waypoints: [{ label: 'Grenoble', lat: 45.19, lon: 5.72 }, { label: 'col du galibier', kind: 'col', lat: 45.06, lon: 6.41 }, { label: 'Col de la Croix-de-Fer', kind: 'col', lat: null, lon: null }],
  };
  const b = EFDecris.bilan(cibles, full);
  assert.deepStrictEqual(b.map((l) => [l.critere, l.statut]), [
    ['distance', 'tenu'], ['dénivelé', 'non tenu'], ['col', 'tenu'], ['col', 'non tenu'], ['à éviter', 'non vérifié'],
  ]);
  assert.match(b[0].detail, /^187,2 km générés pour 180 km demandés \(\+4 %/);
  // Bornes de la tolérance : 5 % tient, 5,1 % non (écart négatif aussi).
  const d = (gen) => EFDecris.bilan({ distance_km: 100 }, { stage: { generated_distance_km: gen } })[0].statut;
  assert.deepStrictEqual([d(105), d(105.1), d(95), d(94.9)], ['tenu', 'non tenu', 'tenu', 'non tenu']);
  // Écart exact, pas arrondi : 105,04 km pour 100 n'est pas « tenu » (checks.js).
  assert.strictEqual(d(105.04), 'non tenu');
  // Libellé choisi à l'autocomplétion : le col reste reconnu.
  const auto = EFDecris.bilan({ cols: ['Col du Galibier'] }, { stage: {}, waypoints: [{ label: 'Col du Galibier, Valloire', lat: 45, lon: 6 }] });
  assert.strictEqual(auto[0].statut, 'tenu');
  // Mots entiers : un col plus long qui commence pareil ne tient pas le col
  // demandé, et un nom vide ne tient rien.
  const croix = EFDecris.bilan({ cols: ['Col de la Croix', '…'] }, { stage: {}, waypoints: [{ label: 'Col de la Croix de Fer', lat: 45, lon: 6 }, { label: '-', lat: 45, lon: 6 }] });
  assert.deepStrictEqual(croix.map((l) => l.statut), ['non tenu', 'non tenu']);
  // Chiffres absents : « non vérifié », jamais un 0 supposé (règle 10).
  assert.deepStrictEqual(EFDecris.bilan({ distance_km: 100, denivele_max_m: 0 }, { stage: {} }).map((l) => l.statut), ['non vérifié', 'non vérifié']);
  assert.deepStrictEqual(EFDecris.bilan({ distance_km: null, denivele_max_m: null, cols: [], eviter: [] }, full), []);
});

// --- Route --------------------------------------------------------------

let srv; let base; let client; let env;
before(async () => {
  env = {};
  const app = express();
  app.use(express.json());
  // Limites par IP relevées : quatorze demandes de suite dans ce fichier.
  require('../backend/routes/decris')(app, { env, client: () => client, garde: new claude.Garde({ env: {}, parCle: { max: 100, fenetreMs: 60000 }, parHeure: { max: 100, fenetreMs: 3600000 } }) });
  await new Promise((r) => { srv = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${srv.address().port}/api/claude/decris`;
});
after(() => srv && srv.close());
const post = (body, h = {}) => fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });

test('route : les dix demandes types donnent leurs contraintes, ou un message clair sans étape', async () => {
  for (const [demande, rep] of DIX) {
    client = fauxClient([reponse(rep)]);
    const r = await post({ demande });
    assert.strictEqual(r.status, 200, demande);
    const j = await r.json();
    const attendu = D.pourEditeur(JSON.parse(rep));
    if (attendu.ambigu) {
      assert.strictEqual(j.ambigu, attendu.ambigu);
      assert.strictEqual(j.waypoints, undefined);
    } else {
      assert.deepStrictEqual(j.waypoints, attendu.waypoints);
      assert.deepStrictEqual(j.cibles, attendu.cibles);
    }
    // La demande n'entre qu'en donnée, dans le message de l'utilisateur.
    assert.ok(client.calls[0].messages[0].content.includes(JSON.stringify({ demande }).slice(1, -1)));
  }
});

test('route : réponse mal formée deux fois → 502 ; corrigée à la relance → 200', async () => {
  client = fauxClient([reponse('pas du JSON'), reponse('{"depart": ""}')]);
  assert.strictEqual((await post({ demande: 'Pau → Luz' })).status, 502);
  client = fauxClient([reponse('{"depart": "Pau"}'), reponse(C({ depart: 'Pau', arrivee: 'Luz' }))]);
  assert.strictEqual((await post({ demande: 'Pau → Luz' })).status, 200);
});

test('route : demande invalide 400 et page tierce 403, sans appel ; sans clé 503 ; GET dit la disponibilité', async () => {
  client = fauxClient([]);
  for (const body of [{}, { demande: 'ab' }, { demande: 'x'.repeat(501) }, { demande: ['Pau'] }]) {
    assert.strictEqual((await post(body)).status, 400, JSON.stringify(body).slice(0, 40));
  }
  assert.strictEqual((await post({ demande: 'Pau → Luz' }, { Origin: 'http://evil.example' })).status, 403);
  assert.strictEqual(client.calls.length, 0);
  assert.deepStrictEqual(await (await fetch(base)).json(), { disponible: true });
  env.ETAPEFORGE_CLAUDE_COUPE = '1';
  try {
    assert.strictEqual((await post({ demande: 'Pau → Luz' })).status, 503);
    assert.deepStrictEqual(await (await fetch(base)).json(), { disponible: false });
  } finally { delete env.ETAPEFORGE_CLAUDE_COUPE; }
  assert.strictEqual(client.calls.length, 0);
});

test('serveur : la route est montée avec le socle partagé, hors serveur public', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'server.js'), 'utf8');
  const debut = src.indexOf('if (!AUTH_REQUIRED) {');
  const montage = src.indexOf("require('./routes/decris')(app, { socle });");
  const fin = src.indexOf('\n}\n', debut);
  assert.ok(debut >= 0 && montage > debut && montage < fin, 'montée dans le bloc !AUTH_REQUIRED');
});

test('éditeur : zone cachée par défaut, decris.js chargé avant editor.js, textes du modèle en textContent', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
  assert.match(html, /<section id="decris-section" hidden/);
  assert.ok(html.indexOf('/decris.js') > -1 && html.indexOf('/decris.js') < html.indexOf('/editor.js'));
  const js = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'editor.js'), 'utf8');
  const bloc = js.slice(js.indexOf('async function initDecris'), js.indexOf('\n}\n', js.indexOf('async function initDecris')));
  assert.ok(!/innerHTML/.test(bloc), 'aucun innerHTML dans la zone « décris ton étape »');
  const src = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'decris.js'), 'utf8');
  assert.ok(!/innerHTML/.test(src));
  // Bilan après la fin de la génération (POST …/generate répond 202), sans
  // doublon à la régénération, et zone absente en mode édition.
  const gen = js.slice(js.indexOf('async function generate'), js.indexOf('/** Mode édition'));
  assert.ok(gen.indexOf('attendreGeneration(id)') > -1 && gen.indexOf('attendreGeneration(id)') < gen.indexOf('EFDecris.bilan'));
  assert.ok(gen.indexOf('editingId = id;') > -1 && gen.indexOf('editingId = id;') < gen.indexOf('attendreGeneration(id)'));
  assert.match(bloc, /window\.EF_STATIC \|\| editingId \|\| EF\.qs\('id'\)\) return;/);
  // Une nouvelle description repart d'une création, jamais d'un PUT sur
  // l'étape générée par la précédente.
  const remplir = bloc.slice(bloc.indexOf("addEventListener('click'"));
  assert.ok(remplir.indexOf('editingId = null;') > -1 && remplir.indexOf('editingId = null;') < remplir.indexOf('waypoints = r.waypoints'));
  assert.ok(gen.indexOf("'Mettre à jour et régénérer ▶'") > gen.indexOf('editingId = id;'), 'le mode édition se voit');
});
