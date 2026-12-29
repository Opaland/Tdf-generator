'use strict';
// Villes-étapes (story 44.6, issue #768) : pipeline/villesEtapes.js et
// frontend/villes.js. Données synthétiques pour chaque garde, plus un
// recoupement sur les vraies données de stage_towns.json.

const { test } = require('node:test');
const assert = require('node:assert');
const { villesEtapes, cleNom, recoupement } = require('../pipeline/villesEtapes');

const P = (label, lat, lon, extra = {}) => ({ label, lat, lon, dep: extra.dep || null, confidence: extra.confidence || 'ok' });
const ed = (stages, category = 'hommes') => ({ category, stages: stages.map(([s, f], i) => ({ number: i + 1, prologue: false, start: s, finish: f })) });
const PAU = P('Pau', 43.2951, -0.3708, { dep: '64' });
const LUCHON = P('Luchon', 42.79106, 0.59123, { dep: '31' });
const BLUCHON = P('Bagnères-de-Luchon', 42.79106, 0.59123, { dep: '31' });

const opts = (editions) => ({ editions, wiki: null, transcrites: new Set([1950]) });
const ville = (r, nom) => r.villes.find((v) => v.nom === nom);

test('deux libellés au même point font une seule ville (Luchon)', () => {
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON]]), 1951: ed([[BLUCHON, PAU]]) }));
  const l = r.villes.filter((v) => v.noms.includes('Luchon'));
  assert.strictEqual(l.length, 1);
  assert.deepStrictEqual(l[0].noms, ['Bagnères-de-Luchon', 'Luchon']);
  assert.strictEqual(l[0].accueils, 2);
});

test('deux homonymes à plus de 25 km restent deux villes', () => {
  const r = villesEtapes(opts({ 1950: ed([[P('Saint-Gervais', 45.89, 6.71, { dep: '74' }), P('Saint-Gervais', 44.47, 0.85, { dep: '47' })]]) }));
  const sg = r.villes.filter((v) => v.nom === 'Saint-Gervais');
  assert.strictEqual(sg.length, 2);
  assert.notStrictEqual(sg[0].id, sg[1].id);
});

test('même nom à moins de 25 km : une seule ville', () => {
  const r = villesEtapes(opts({ 1950: ed([[P('Pau', 43.2951, -0.3708), P('Pau', 43.30, -0.36)]]) }));
  assert.strictEqual(r.villes.length, 1);
});

test('les points douteux sont exclus et comptés, les ambigus signalés', () => {
  const r = villesEtapes(opts({ 1950: ed([[P('Nulle-Part', 10, 10, { confidence: 'douteux' }), P('Moûtiers', 45.48, 6.53, { confidence: 'ambigu' })]]) }));
  assert.strictEqual(r.compte.exclus_douteux, 1);
  assert.strictEqual(r.compte.exclus_lieux, 1);
  assert.deepStrictEqual(r.exclus, [{ nom: 'Nulle-Part', points: [{ annee: 1950, etape: 1, role: 'départ' }] }]);
  assert.ok(!r.villes.some((v) => v.nom === 'Nulle-Part'));
  assert.strictEqual(ville(r, 'Moûtiers').ambigu, true);
  assert.strictEqual(r.compte.ambigues, 1);
});

test('accueil : arrivée puis départ du lendemain au même lieu comptent une fois', () => {
  // Pau → Luchon, Luchon → Pau, Pau → Luchon : Luchon accueille l'arrivée 1 et
  // le départ 2 (1 accueil) puis l'arrivée 3 (2e accueil).
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON], [LUCHON, PAU], [PAU, LUCHON]]) }));
  const l = ville(r, 'Luchon');
  assert.strictEqual(l.departs, 1);
  assert.strictEqual(l.arrivees, 2);
  assert.strictEqual(l.accueils, 2);
  const p = ville(r, 'Pau');
  assert.strictEqual(p.accueils, 2); // départ 1, puis arrivée 2 + départ 3
});

test('le départ de la première étape d\'une édition est un accueil, même si la précédente finissait là', () => {
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON]]), 1951: ed([[LUCHON, PAU]]) }));
  assert.strictEqual(ville(r, 'Luchon').accueils, 2);
});

test('le Tour Femmes est compté à part et ses années ne sont pas liées', () => {
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON]]), '1950-femmes': ed([[PAU, LUCHON]], 'femmes') }));
  const p = ville(r, 'Pau');
  assert.strictEqual(p.accueils, 1);
  assert.strictEqual(p.accueils_femmes, 1);
  assert.deepStrictEqual(p.etapes.map((e) => [!!e.transcrite, !!e.femmes]), [[true, false], [false, true]]);
});

test('année transcrite liée, les autres non', () => {
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON]]), 1960: ed([[PAU, LUCHON]]) }));
  assert.deepStrictEqual(ville(r, 'Pau').etapes.map((e) => [e.annee, !!e.transcrite]), [[1950, true], [1960, false]]);
  assert.strictEqual(ville(r, 'Pau').premiere, 1950);
  assert.strictEqual(ville(r, 'Pau').derniere, 1960);
});

test('recoupement : article élidé et alias retrouvés, ville absente signalée', () => {
  assert.strictEqual(cleNom("L'Alpe d'Huez"), cleNom("Alpe d'Huez"));
  const r = villesEtapes(opts({ 1950: ed([[PAU, BLUCHON], [LUCHON, P("Alpe d'Huez", 45.09, 6.07)]]) }));
  const rec = recoupement(r.villes, { villes: [{ nom: 'Bagnères-de-Luchon', accueils: 3 }, { nom: "L'Alpe d'Huez", accueils: 1 }, { nom: 'Atlantis', accueils: 5 }] });
  assert.deepStrictEqual(rec.map((x) => x.ecart), [-2, 0, null]);
});

test('vraies données : Paris recoupé avec Wikipédia, écart écrit', () => {
  const r = villesEtapes();
  const paris = r.recoupement.find((x) => x.nom === 'Paris');
  assert.ok(paris && paris.id === 'paris-75');
  assert.strictEqual(paris.ecart, paris.nous - paris.wikipedia);
  // Les 20 villes de la liste sont retrouvées, à moins de 10 accueils près.
  for (const x of r.recoupement) assert.ok(x.id && Math.abs(x.ecart) <= 10, `${x.nom} : ${x.ecart}`);
  const ids = r.villes.map((v) => v.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'identifiants uniques');
  assert.ok(r.source && /^https:\/\/en\.wikipedia\.org\//.test(r.source.url) && r.source.revision);
});

test('frontend : textes échappés, recherche sans accents, tri', () => {
  global.EF = require('../frontend/common.js');
  const V = require('../frontend/villes.js');
  const v = { id: 'x"><b', nom: '<img src=x>', noms: ['<img src=x>'], dep: '<i>', accueils: 1, departs: 1, arrivees: 0,
    accueils_femmes: 0, premiere: 1950, derniere: 1950, ambigu: false,
    etapes: [{ annee: 1950, etape: '<s>', prologue: false, role: '<u>', femmes: false, transcrite: true }] };
  const h = V.html([v]) + V.ficheHtml(v) + V.recoupementHtml([{ nom: '<b>', wikipedia: 2, id: '"x', nous: 1, ecart: -1 }]);
  assert.ok(!/<img|<i>|<s>|<u>|<b>/.test(h), h);
  assert.ok(h.includes('id=x%22%3E%3Cb'));
  const villes = [{ nom: 'Saint-Étienne', noms: ['Saint-Étienne'] }, { nom: 'Pau', noms: ['Pau'] }];
  assert.deepStrictEqual(V.filtrer(villes, 'saint etienne').map((x) => x.nom), ['Saint-Étienne']);
  assert.deepStrictEqual(V.filtrer(villes, 'ÉTIENNE').map((x) => x.nom), ['Saint-Étienne']);
  const t = V.trier([{ nom: 'B', accueils: 2 }, { nom: 'A', accueils: null }, { nom: 'C', accueils: 5 }], { k: 'accueils', asc: false });
  assert.deepStrictEqual(t.map((x) => x.nom), ['C', 'B', 'A']);
  assert.deepStrictEqual(V.prochainTri({ k: 'accueils', asc: false }, 'nom'), { k: 'nom', asc: true });
});

test('circuit : départ et arrivée d\'une même étape font un seul accueil', () => {
  // Paris–Paris, puis départ de Paris le lendemain : un seul accueil.
  const PARIS = P('Paris', 48.8566, 2.3522, { dep: '75' });
  const r = villesEtapes(opts({ 1950: ed([[PARIS, PARIS], [PARIS, PAU]]) }));
  const v = ville(r, 'Paris');
  assert.deepStrictEqual([v.departs, v.arrivees, v.accueils], [2, 1, 1]);
});

test('variantes proches : St., nom allongé, exonyme ; « lès » et homonyme lointain séparés', () => {
  const r = villesEtapes(opts({ 1950: ed([
    [P('Saint-Étienne', 45.4397, 4.3872), P('St. Etienne', 45.42744, 4.38142)],
    [P('Cherbourg', 49.64317, -1.63681), P('Cherbourg-en-Cotentin', 49.64253, -1.62496)],
    [P('Dunkerque', 51.03477, 2.37725), P('Dunkirk', 51.03032, 2.38947)],
    [P('Valence', 44.9334, 4.8924), P('Bourg-lès-Valence', 44.9476, 4.8946)],
    [P('Digne', 44.08829, 6.24723), P('Digne-les-Bains', 44.5, 6.5)],
  ]) }));
  assert.deepStrictEqual(ville(r, 'Saint-Étienne').noms, ['Saint-Étienne', 'St. Etienne']);
  assert.strictEqual(ville(r, 'Cherbourg').noms.length, 2);
  assert.strictEqual(ville(r, 'Dunkerque').noms.length, 2);
  assert.ok(ville(r, 'Valence') && ville(r, 'Bourg-lès-Valence'), 'Bourg-lès-Valence n\'est pas Valence');
  assert.ok(ville(r, 'Digne') && ville(r, 'Digne-les-Bains'), 'au-delà de 5 km, deux lieux');
  assert.strictEqual(cleNom('St-Étienne'), 'saint etienne');
  assert.strictEqual(cleNom('Ste-Maxime'), 'sainte maxime');
});

test('ville du seul Tour Femmes : années et résumé sans « 0 accueil du Tour »', () => {
  const AMBERT = P('Ambert', 45.55, 3.74, { dep: '63' });
  const r = villesEtapes(opts({ 1950: ed([[PAU, LUCHON]]), '2025-femmes': ed([[AMBERT, PAU]], 'femmes') }));
  const v = ville(r, 'Ambert');
  assert.deepStrictEqual([v.accueils, v.accueils_femmes, v.premiere, v.derniere], [0, 1, 2025, 2025]);
  assert.deepStrictEqual([ville(r, 'Pau').premiere, ville(r, 'Pau').derniere], [1950, 2025]);
  global.EF = require('../frontend/common.js');
  const V = require('../frontend/villes.js');
  assert.strictEqual(V.resume(v), '1 accueil au Tour Femmes seulement, en 2025.');
  assert.strictEqual(V.resume(ville(r, 'Pau')), '1 accueil du Tour (1 départ, 0 arrivée), en 1950 ; 1 accueil au Tour Femmes, en 2025.');
});

test('variante : le point va à la ville la plus proche ; un même nom rejoint la ville d\'un libellé secondaire', () => {
  const MORZINE = P('Morzine', 46.17996, 6.70911);
  const AVORIAZ = P('Avoriaz', 46.1925, 6.77366);
  const STATION = P('Morzine-Avoriaz', 46.19254, 6.77029);
  const r = villesEtapes(opts({ 1950: ed([[MORZINE, AVORIAZ], [STATION, PAU], [P('Morzine-Avoriaz', 46.25, 6.80), PAU]]) }));
  assert.deepStrictEqual(ville(r, 'Morzine').noms, ['Morzine']);
  const av = r.villes.filter((v) => v.noms.includes('Morzine-Avoriaz'));
  assert.strictEqual(av.length, 1, 'une seule ville pour Morzine-Avoriaz');
  assert.deepStrictEqual(av[0].noms, ['Avoriaz', 'Morzine-Avoriaz']);
});

test('appel par défaut gardé en cache tant que les fichiers sources ne changent pas', () => {
  assert.strictEqual(villesEtapes(), villesEtapes());
});

test('point sans coordonnées : variante d\'une seule ville rattachée, homonymes non départagés', () => {
  const r = villesEtapes(opts({ 1950: ed([
    [P('Caen', 49.18, -0.37), P('Saint-Gervais', 45.89, 6.71)],
    [P('Saint-Gervais', 44.47, 0.85), P('Circuit de la Prairie, Caen', null, null)],
    [P('Saint-Gervais', null, null), PAU],
  ]) }));
  assert.deepStrictEqual(ville(r, 'Caen').noms, ['Caen', 'Circuit de la Prairie, Caen']);
  const sg = r.villes.filter((v) => v.nom === 'Saint-Gervais');
  assert.strictEqual(sg.length, 3, 'deux homonymes situés, plus le point sans coordonnées à part');
  assert.ok(sg.find((v) => v.lat === null).ambigu);
});

test('lieux écartés : nommés et comptés par lieu, pas seulement par point (revue du 16/12)', () => {
  const D = (n) => P(n, 46.4, 6.59, { confidence: 'douteux' });
  const r = villesEtapes(opts({ 1950: ed([[D('Evian'), PAU], [PAU, D('Evian')], [D('Evian'), LUCHON], [D('Pra-Loup'), PAU]]) }));
  assert.strictEqual(r.compte.exclus_douteux, 4);
  assert.strictEqual(r.compte.exclus_lieux, 2);
  assert.deepStrictEqual(r.exclus.map((x) => [x.nom, x.points.length]), [['Evian', 3], ['Pra-Loup', 1]]);
  const EFVilles = require('../frontend/villes');
  assert.strictEqual(EFVilles.exclusTexte(r.compte, r.exclus),
    '4 départs ou arrivées en 2 lieux mal situés, écartés du classement : Evian (3), Pra-Loup.');
  assert.strictEqual(EFVilles.exclusTexte({ exclus_douteux: 0 }, []), '');
});

test('département d\'une ville sans relevé : celui du point, sans changer l\'identifiant (#1095)', () => {
  const { villesEtapes } = require('../pipeline/villesEtapes');
  const { departementDe } = require('../pipeline/departementDe');
  const { villes } = villesEtapes();
  const dep = (id) => villes.find((v) => v.id === id)?.dep;
  assert.deepStrictEqual(['brest', 'alpe-d-huez', 'mont-ventoux', 'mont-saint-michel'].map(dep), ['29', '38', '84', '50']);
  assert.deepStrictEqual(['Monaco', 'Genève', 'El Pas de la Casa', 'Sarrebruck', 'Saint-Sébastien'].map((n) => villes.find((v) => v.nom === n).dep), Array(5).fill(null));
  // Les contours ne contredisent aucun département relevé.
  assert.deepStrictEqual(villes.filter((v) => v.dep && departementDe(v.lat, v.lon, v.nom) !== v.dep).map((v) => v.nom), []);
});

test('recherche de ville : article initial facultatif (issue #1110)', () => {
  global.EF = require('../frontend/common.js');
  const V = require('../frontend/villes.js');
  const q = (s) => V.filtrer(villesEtapes().villes, s).map((v) => v.nom);
  assert.deepStrictEqual(q('L\'Alpe d\'Huez'), ['Alpe d\'Huez']);
  assert.deepStrictEqual(q('Le Mans'), ['Le Mans']);
});
