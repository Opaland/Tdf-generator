'use strict';
// Audit mécanique de curation (issue #761) : scripts/audit-curation.js, sur
// des données synthétiques — aucun appel réseau (le MNT est injecté).

const { test } = require('node:test');
const assert = require('node:assert');
const { altitudeValide, ecartSansAllerRetour, auditer, auditerAltitudes, pointsAvecAltitude, altitudeImprimee } = require('../scripts/audit-curation');

const M = 111195; // mètres par degré de latitude
const nord = (km) => ({ lat: 45 + (km * 1000) / M, lon: 5 });

function doc(stages) {
  return { editions: { 2000: { stages } } };
}
const controle = (delta, extra = {}) => ({ delta_pct: delta, tolerance_pct: 5, car_legs: 0, backtracks: 0, ...extra });

test('auditer : voiture, ok avec aller-retour, hors tolérance sans cause, étape sans contrôle', () => {
  const towns = [{ label: 'A', km: 0, ...nord(0) }, { label: 'B', km: 10, ...nord(10) }];
  const { compte, constats } = auditer(doc({
    1: { towns, route_check: controle(1, { car_legs: 2 }) },
    2: { towns, route_check: controle(-2, { backtracks: 1 }) },
    // « ok » avec aller-retour, mais la note chiffre l'écart sans lui (règle 24) : traité.
    6: { towns, route_check: controle(-1, { backtracks: 1 }), note: 'Règle 24 : sans lui, vers −1,8 %.' },
    7: { towns, route_check: controle(1, { backtracks: 1 }), note: 'sans l\'aller-retour l\'étape reste dans la tolérance (vers +0,3 %).' },
    // Citer la règle ou écrire « non probant » sans chiffrer : encore signalé.
    8: { towns, route_check: controle(-2, { backtracks: 1 }), note: 'Aller-retour non résolu : l\'« ok » ne vaut pas validation (règle 24), non probant.' },
    // Chiffré, mais hors tolérance sans lui : reste visible (revue du 29/12).
    9: { towns, route_check: controle(1, { backtracks: 1 }), note: 'Sans lui, l’étape passe vers −12,6 %.' },
    3: { towns, route_check: controle(8, { backtracks: 1 }), note: 'Hors tolérance (+8 %) : cause écrite' },
    4: { towns, route_check: controle(-9) },
    5: { towns },
  }), null, 2000, 2000);
  assert.deepStrictEqual(compte, { voiture: 1, okAllerRetour: 2, okSansLui: 1, allerRetour: 1, horsSansNote: 1, sansControle: 1 });
  assert.deepStrictEqual(constats.filter((c) => c.regle === 'okAllerRetour').map((c) => c.etape), ['2000/2', '2000/8']);
  assert.strictEqual(constats.find((c) => c.regle === 'okAllerRetour').etape, '2000/2');
  assert.strictEqual(constats.find((c) => c.regle === 'horsSansNote').etape, '2000/4');
  assert.strictEqual(constats.find((c) => c.regle === 'okSansLui').etape, '2000/9');
});

test('auditer : une note qui ne décrit que la mesure (« graduation ») n’est pas un motif de non-placement (revue du 07/12)', () => {
  const towns = [
    { label: 'Départ', km: 0, ...nord(0) },
    { label: 'Mesuré', km: 52, note: 'km 52 imprimé dans la rangée des graduations', confidence: 'non-place' },
    { label: 'Motivé', km: 60, note: 'non placé : aucun lieu de ce nom', confidence: 'non-place' },
    // Une mesure seule n'est pas un motif, même « illisible » (revue du 08/12) ;
    // la même note avec la règle 4 en est un.
    { label: 'Illisible', km: 65, note: '413 m imprimés ; km imprimé illisible (mesuré ≈ 64,6)', confidence: 'non-place' },
    { label: 'Règle 4', km: 66, note: '413 m imprimés ; km imprimé illisible (mesuré ≈ 65,6) ; non placé : km imprimé illisible (règle 4)', confidence: 'non-place' },
    { label: 'Arrivée', km: 70, ...nord(70) },
  ];
  const { constats } = auditer(doc({ 1: { towns, route_check: controle(0) } }), null, 2000, 2000);
  assert.deepStrictEqual(constats.filter((c) => c.regle === 'sansMotif').map((c) => c.message), ['km 52 Mesuré', 'km 65 Illisible']);
});

test('auditer : ligne droite au-delà du km + 1, marge de 10 km depuis le départ seulement', () => {
  const towns = [
    { label: 'Départ', km: 0, ...nord(0) },
    { label: 'B', km: 5, ...nord(14) }, // 14 km pour 5 depuis le départ : dans la marge de 10
    { label: 'C', km: 10, ...nord(21) }, // 7 km pour 5 : au-delà de km + 1
    { label: 'D', km: 15, ...nord(26.5) }, // 5,5 km pour 5 : tolérée
  ];
  const { constats } = auditer(doc({ 1: { towns, route_check: controle(0) } }), null, 2000, 2000);
  const lignes = constats.filter((c) => c.regle === 'ligneDroite');
  assert.strictEqual(lignes.length, 1);
  assert.match(lignes[0].message, /^B \(5\) → C \(10\)/);
});

test('auditer : point non placé sans motif écrit, placé ou motivé ignoré', () => {
  const towns = [
    { label: 'A', km: 0, ...nord(0) },
    { label: 'Sans motif', km: 3 },
    { label: 'Motivé', km: 4, note: 'non placé : introuvable' },
    { label: 'Note libre', km: 5, note: 'introuvable sur Nominatim, même en recherche bornée' },
    { label: 'Note muette', km: 6, note: '120 m imprimés' },
    { label: 'B', km: 10, ...nord(10) },
  ];
  const { constats } = auditer(doc({ 1: { towns, route_check: controle(0) } }), null, 2000, 2000);
  assert.deepStrictEqual(constats.map((c) => c.message), ['km 3 Sans motif', 'km 6 Note muette']);
});

test('auditer : ancre stage_towns lointaine signalée, sauf lieu imprimé plus précis ou départ réel noté', () => {
  const towns = (dep, arr) => [dep, { label: 'X', km: 10, ...nord(10) }, arr];
  const st = {
    editions: {
      2000: {
        stages: [
          { number: 1, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Paris', ...nord(10) } },
          { number: 2, start: { label: 'Bourg', ...nord(0) }, finish: { label: 'Cité', ...nord(10) } },
          { number: 3, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Paris', ...nord(10) } },
          { number: 4, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Bourg', ...nord(10) } },
          { number: 5, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Bourg', ...nord(10) } },
          { number: 9, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Bourg', ...nord(10) } },
        ],
      },
    },
  };
  const { constats } = auditer(doc({
    // Départ à 6 km de l'ancre : signalé ; arrivée « Paris Champs-Élysées » : attendue.
    1: { towns: towns({ label: 'Ville', km: 0, ...nord(-6) }, { label: 'Paris Champs-Élysées', km: 20, ...nord(14) }), route_check: controle(0) },
    // Départ réel noté (règle 25) : ignoré ; arrivée « Cité (arrivée) » à 4 km : signalée.
    2: { towns: towns({ label: 'Bourg', km: 0, ...nord(-6), note: 'départ réel hors de la ville (règle 25)' }, { label: 'Cité (arrivée)', km: 20, ...nord(14) }), route_check: controle(0) },
    // Lieu plus précis, mais à 12 km : signalé quand même.
    3: { towns: towns({ label: 'Ville', km: 0, ...nord(0) }, { label: 'Paris Orly', km: 20, ...nord(22) }), route_check: controle(0) },
    // Lieux imprimés posés à dessein, à moins de 10 km : ignorés.
    4: { towns: towns({ label: 'Ville', km: 0, ...nord(-6), note: 'départ au stade (Nominatim)' }, { label: 'Station', km: 20, ...nord(17), note: 'arrivée placée au sommet de la station' }), route_check: controle(0) },
    // « départ placé » à 4 km : ignoré ; arrivée « point de 1999/3 » à 6 km : signalée (ne dit pas pourquoi).
    5: { towns: towns({ label: 'Ville', km: 0, ...nord(-4), note: 'départ placé à la main au vélodrome' }, { label: 'Bourg', km: 20, ...nord(16), note: 'point de 1999/3' }), route_check: controle(0) },
    // Arrivée « placée au sommet » mais à 15 km : au-delà de 10 km, signalée.
    9: { towns: towns({ label: 'Ville', km: 0, ...nord(0) }, { label: 'Bourg', km: 20, ...nord(25), note: 'arrivée placée au sommet' }), route_check: controle(0) },
  }), st, 2000, 2000);
  const ancres = constats.filter((c) => c.regle === 'ancre').map((c) => `${c.etape} ${c.message.split(' à ')[0]}`);
  assert.deepStrictEqual(ancres, ['2000/1 départ Ville', '2000/2 arrivée Cité (arrivée)', '2000/3 arrivée Paris Orly', '2000/5 arrivée Bourg', '2000/9 arrivée Bourg']);
});

test('auditer : seules les années de la plage sont lues', () => {
  const d = { editions: { 1999: { stages: { 1: { towns: [] } } }, 2000: { stages: { 1: { towns: [] } } }, 2001: { stages: { 1: { towns: [] } } } } };
  assert.deepStrictEqual([...new Set(auditer(d, null, 2000, 2000).constats.map((c) => c.etape))], ['2000/1']);
});

test('altitudeImprimee : lit « N m imprimés » en tête ou après « ; », sinon null', () => {
  assert.strictEqual(altitudeImprimee('1569 m imprimés ; 1re catégorie'), 1569);
  assert.strictEqual(altitudeImprimee('imprimé « X » ; 1 055 m imprimés'), 1055);
  assert.strictEqual(altitudeImprimee('hameau à 33.12 m'), null);
  assert.strictEqual(altitudeImprimee('9.5 m imprimés'), 9.5);
  assert.strictEqual(altitudeImprimee('627,5 m imprimés'), 627.5);
  assert.strictEqual(altitudeImprimee('trait 19.5 m imprimés'), null);
  assert.strictEqual(altitudeImprimee(undefined), null);
});

test('auditerAltitudes : écart de plus de 100 m signalé, hors couverture et note tranchée ignorés', async () => {
  const d = doc({
    1: {
      towns: [
        { label: 'Bas', km: 0, ...nord(0), note: '200 m imprimés' },
        { label: 'Haut', km: 5, ...nord(5), note: '200 m imprimés' },
        { label: 'Tranché', km: 8, ...nord(8), note: '200 m imprimés ; 450 m au MNT, la source dévie' },
        { label: 'Étranger', km: 9, ...nord(9), note: '200 m imprimés' },
        { label: 'Juste', km: 10, ...nord(10), note: '200 m imprimés' },
      ],
    },
  });
  const mnt = { Bas: 99, Haut: 450, Tranché: 450, Étranger: null, Juste: { erreur: 'HTTP 429' } };
  const pts = pointsAvecAltitude(d, 2000, 2000);
  const { constats: res, nonVerifies } = await auditerAltitudes(pts, async (p) => mnt[p.label]);
  // Une panne réseau est comptée, jamais confondue avec « hors couverture ».
  assert.deepStrictEqual(nonVerifies, { horsCouverture: 1, reseau: 1 });
  assert.deepStrictEqual(res.map((r) => r.message), [
    'km 0 Bas : 200 m imprimés, 99 m au MNT (-101)',
    'km 5 Haut : 200 m imprimés, 450 m au MNT (+250)',
  ]);
});

test('auditerAltitudes : départ réel non situé dont l’altitude est expliquée, et point rattaché, ignorés (issue #789, PR #794)', async () => {
  const etape = (note, town) => ({ note, towns: [town] });
  const d = doc({
    // Phrase d'étape qui chiffre l'altitude du départ : ignoré.
    1: etape('Départ : km 0 imprimé à 141 m, centre à 15 m au MNT : départ réel hors du centre, non situé (règle 25).', { label: 'Chiffré', km: 0, ...nord(0), note: '200 m imprimés' }),
    // Phrase d'étape standard (distance seule) : toujours contrôlé.
    2: etape('Départ : A → B 14,2 km à vol d’oiseau pour 6 au profil, départ réel hors du centre, non situé (règle 25).', { label: 'Distance', km: 0, ...nord(10), note: '200 m imprimés' }),
    // « à revoir » : jamais tranché.
    3: etape('Départ : 450 m au MNT, km du profil ou premier point à revoir, non situé (règle 25).', { label: 'Revoir', km: 0, ...nord(20), note: '200 m imprimés' }),
    // Note du point seule, deux formes.
    4: etape('', { label: 'Rampe', km: 0, ...nord(30), note: '579 m imprimés ; centre à 700 m au MNT, la rampe de départ est en contrebas, non située (règle 25)' }),
    // Note de point sans altitude chiffrée : toujours contrôlé (revue du 07/12).
    7: etape('', { label: 'Générique', km: 0, ...nord(70), note: '88 m imprimés ; départ réel hors du site, non situé (règle 25)' }),
    5: etape('', { label: 'Mairie', km: 0, ...nord(40), note: '648 m imprimés ; départ à la mairie, le départ réel imprimé à 648 m n’est pas situé' }),
    6: {
      note: '',
      towns: [
        { label: 'Départ', km: 0, ...nord(50), note: '100 m imprimés' },
        // Même note qu'un départ, mais point intermédiaire : contrôlé.
        { label: 'Haut', km: 5, ...nord(55), note: '200 m imprimés ; départ réel non situé' },
        { label: 'Rattaché', km: 8, ...nord(58), kind: 'col', note: '875 m imprimés ; rattachée au village', geocodeAs: 'Village' },
        { label: 'Ville', km: 9, ...nord(59), kind: 'ville', note: '170 m imprimés', geocodeAs: 'Ville, Seine-Maritime' },
        { label: 'Cherché', km: 10, ...nord(60), kind: 'col', note: '1161 m imprimés ; cherché sous Col de la République', geocodeAs: 'Col de la République' },
      ],
    },
  });
  const pts = pointsAvecAltitude(d, 2000, 2000);
  assert.ok(!pts.some((p) => p.label === 'Rattaché'));
  const { constats: res } = await auditerAltitudes(pts, async (p) => (p.label === 'Départ' ? p.imp : p.imp + 450));
  assert.deepStrictEqual(res.map((r) => r.message.split(' :')[0]), ['km 0 Distance', 'km 0 Revoir', 'km 5 Haut', 'km 9 Ville', 'km 10 Cherché', 'km 0 Générique']);
});

test('altitudeValide : 0 exact et sentinelle hors couverture écartés, vraie valeur gardée', () => {
  assert.strictEqual(altitudeValide(0), null);
  assert.strictEqual(altitudeValide(-99999), null);
  assert.strictEqual(altitudeValide(undefined), null);
  assert.strictEqual(altitudeValide(-2.5), -2.5);
  assert.strictEqual(altitudeValide(1648.13), 1648.13);
});

test('auditer : distance du profil contre Wikipédia, sauf note qui en parle (43.7)', () => {
  const pt = (label, km) => ({ label, km, lat: 45, lon: 2 + km / 1000, note: '' });
  const itin = { editions: { 2000: { stages: {
    1: { towns: [pt('A', 0), pt('B', 23)] },
    2: { towns: [pt('A', 0), pt('B', 23)], note: 'Wikipédia compte la boucle complète (207 km).' },
    3: { towns: [pt('A', 0), pt('B', 190)] },
  } } } };
  const towns = { editions: { 2000: { stages: ['1', '2', '3'].map((n) => ({ number: n, distanceKm: 207 })) } } };
  const r = auditer(itin, towns, '2000', '2000').constats.filter((c) => c.regle === 'distance');
  assert.deepStrictEqual(r.map((c) => c.etape), ['2000/1']);
  assert.match(r[0].message, /23 km au profil, 207 km sur Wikipédia/);
});

test('auditer : profil incomplet (un seul point, longueur nulle) (43.7)', () => {
  const itin = { editions: { 2000: { stages: {
    1: { towns: [{ label: 'A', km: 0, note: 'non placé' }] },
    2: { towns: [{ label: 'A', km: 0, note: 'non placé' }, { label: 'A', km: 0, note: 'non placé' }] },
    3: { towns: [{ label: 'A', km: 0, note: 'non placé' }, { label: 'B', km: 5, note: 'non placé' }] },
  } } } };
  const r = auditer(itin, {}, '2000', '2000').constats.filter((c) => c.regle === 'incomplet');
  assert.deepStrictEqual(r.map((c) => c.etape), ['2000/1', '2000/2']);
});

test('auditerAltitudes : seuil réglable, 100 m par défaut (43.7)', async () => {
  const p = [{ etape: '2000/1', label: 'A', km: 1, imp: 200, note: '', depart: false }];
  assert.strictEqual((await auditerAltitudes(p, async () => 250)).constats.length, 0);
  assert.strictEqual((await auditerAltitudes(p, async () => 250, { seuil: 40 })).constats.length, 1);
});

test('auditer : distance, seuil de 25 %, dans les deux sens, demi-étape sans ligne propre ignorée (43.7)', () => {
  const pt = (km) => ({ label: `p${km}`, km, note: 'non placé' });
  const stage = (km) => ({ towns: [pt(0), pt(km)] });
  const itin = { editions: { 2000: { stages: { 1: stage(124), 2: stage(126), 3: stage(74), 4: stage(76), '5a': stage(40) } } } };
  const towns = { editions: { 2000: { stages: [1, 2, 3, 4, 5].map((n) => ({ number: String(n), distanceKm: 100 })) } } };
  const r = auditer(itin, towns, '2000', '2000').constats.filter((c) => c.regle === 'distance');
  assert.deepStrictEqual(r.map((c) => c.etape).sort(), ['2000/2', '2000/3']);
});

test('auditer : un seul point reste incomplet même avec un km positif (43.7)', () => {
  const itin = { editions: { 2000: { stages: { 1: { towns: [{ label: 'A', km: 12, note: 'non placé' }] } } } } };
  assert.ok(auditer(itin, {}, '2000', '2000').constats.some((c) => c.regle === 'incomplet'));
});

test('ligne de commande : « --seuil=40 » refusé, jamais ignoré (43.7)', () => {
  const { spawnSync } = require('node:child_process');
  const script = require('node:path').join(__dirname, '..', 'scripts', 'audit-curation.js');
  const r = spawnSync(process.execPath, [script, '1952', '--seuil=40'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 2);
  assert.match(r.stderr, /Argument inconnu : --seuil=40/);
});

test('auditer : citer une règle ne dit pas pourquoi le point n’est pas placé (#860)', () => {
  const towns = [
    { label: 'Départ', km: 0, ...nord(0) },
    { label: 'Graduation', km: 50, note: '110 m imprimés ; km de la graduation (règle 4 précisée)', confidence: 'non-place' },
    { label: 'Ajouté', km: 55, note: 'ajouté en tri (33.12, règle 18)', confidence: 'non-place' },
    { label: 'Inconnu', km: 60, note: 'règle 18 ; lieu non identifié', confidence: 'non-place' },
    { label: 'Cherché', km: 61, note: 'aucun lieu de ce nom compatible', confidence: 'non-place' },
    { label: 'Sommet', km: 62, note: 'sommet non localisé', confidence: 'non-place' },
  ];
  const { constats } = auditer(doc({ 1: { towns, route_check: controle(0) } }), null, 2000, 2000);
  assert.deepStrictEqual(constats.filter((c) => c.regle === 'sansMotif').map((c) => c.message), ['km 50 Graduation', 'km 55 Ajouté']);
});

test('auditer : citer Wikipédia sans donner sa distance ne fait pas taire « distance » (#1030)', () => {
  const towns = (n) => [{ label: 'A', km: 0, lat: 45, lon: 1 }, { label: 'B', km: n, lat: 45.1, lon: 1 }];
  const towns1951 = { editions: { 2000: { stages: [{ number: '1', distanceKm: 200 }, { number: '2', distanceKm: 200 }, { number: '3', distanceKm: 26 }] } } };
  const it = { editions: { 2000: { stages: {
    1: { towns: towns(100), note: 'Date lue sur Wikipédia.' },
    2: { towns: towns(100), note: 'Wikipédia donne 200 km ; le profil imprime 100.' },
    3: { towns: towns(100), note: 'Wikipédia, relu le 26/12/2026.' },
  } } } };
  const d = auditer(it, towns1951, 2000, 2000).constats.filter((c) => c.regle === 'distance');
  assert.deepStrictEqual(d.map((c) => c.etape), ['2000/1', '2000/3']);
});

test('auditer : « circuit » seul ne dit pas pourquoi un point n’est pas placé (#1031)', () => {
  const it = (note) => ({ editions: { 2000: { stages: { 1: { towns: [{ label: 'A', km: 0, lat: 45, lon: 1 }, { label: 'B', km: 5, note }] } } } } });
  const sans = (note) => auditer(it(note), { editions: {} }, 2000, 2000).constats.some((c) => c.regle === 'sansMotif');
  assert.strictEqual(sans('2e passage sur le circuit final'), true);
  assert.strictEqual(sans('dans le circuit final, hors mesure'), false);
  assert.strictEqual(sans('entrée du circuit (circuit_km, règle 19)'), false);
});

test('écart « sans lui » : toutes les écritures, et le plus grand quand la note en chiffre plusieurs (#1084)', () => {
  const pct = (note) => ecartSansAllerRetour(note)?.pct ?? null;
  assert.strictEqual(pct('Règle 24 : sans lui, vers −1,8 %.'), 1.8);
  assert.strictEqual(pct('Sans lui, l’étape passe vers –6,2 %.'), 6.2);
  assert.strictEqual(pct('Sans lui, l’étape passe vers environ +3 %.'), 3);
  assert.strictEqual(pct('Sans lui (2 × 1,4 km retirés, calcul du contrôle.) l’étape serait vers −5,6 %.'), 5.6);
  assert.strictEqual(pct('À A, sans lui, vers −1,0 %. À B, sans lui, vers −7,5 %.'), 7.5);
  // « vers <lieu> » n'est pas un chiffre ; le chiffre d'un autre passage non plus.
  assert.strictEqual(pct('Sans lui le routeur coupe vers Nice.'), null);
  assert.strictEqual(pct('Sans lui, l’écart n’est pas établi. La côte suivante monte vers 6 %.'), null);
  assert.strictEqual(pct(null), null);
});

test('auditer : un point « introuvable » déjà placé ailleurs, à la bonne distance, est signalé (#1143)', () => {
  const etape = (note, extra = {}) => ({ towns: [
    { label: 'A', km: 0, ...nord(0) },
    { label: 'Soulor', km: 10, note, ...extra },
    { label: 'B', km: 20, ...nord(20) },
  ] });
  const ailleurs = { towns: [{ label: 'Col du Soulor', km: 0, ...nord(11) }] };
  const flags = (e, autre = ailleurs) => auditer(doc({ 1: e, 2: autre }), null, 2000, 2000).constats.filter((c) => c.regle === 'dejaPlace');

  const [f] = flags(etape('non placé : lieu introuvable'));
  assert.match(f.message, /Soulor : placé en 2000\/2/);
  // Trop loin du voisin : homonyme, rien à signaler.
  assert.strictEqual(flags(etape('non placé : aucun lieu de ce nom'), { towns: [{ label: 'Soulor', km: 0, ...nord(40) }] }).length, 0);
  // Candidat refusé par écrit, km non imprimé, retrait : rien à signaler.
  assert.strictEqual(flags(etape('non placé : introuvable ; candidat de 2000/2 refusé : altitude')).length, 0);
  assert.strictEqual(flags(etape('non placé : km approché (règle 4), aucun lieu')).length, 0);
  assert.strictEqual(flags(etape('retiré : aucun lieu sur la route')).length, 0);
  // Un refus qui cite une autre étape ne couvre pas celle-ci.
  assert.strictEqual(flags(etape('non placé : introuvable ; candidat de 2000/20 refusé : altitude')).length, 1);
  // Un candidat rattaché au centre d'une commune n'est pas une position.
  assert.strictEqual(flags(etape('non placé : introuvable'), { towns: [{ label: 'Soulor', km: 0, geocodeAs: 'X', kind: 'lieu-dit', ...nord(11) }] }).length, 0);
});

test('auditer : la parenthèse du point cherché compte, celle du point placé non (#1143)', () => {
  const flags = (cherche, place) => auditer(doc({
    1: { towns: [{ label: 'A', km: 0, ...nord(0) }, { label: cherche, km: 10, note: 'non placé : introuvable' }] },
    2: { towns: [{ label: place, km: 0, ...nord(9) }] },
  }), null, 2000, 2000).constats.filter((c) => c.regle === 'dejaPlace').length;
  assert.strictEqual(flags('Le Logis du Pin', 'Le Logis-du-Pin (La Martre)'), 1);
  assert.strictEqual(flags('Rennes (carrefour de Vezin)', 'Rennes'), 0);
  assert.strictEqual(flags('La Londe-des-Maures', 'La Londe-les-Maures'), 1);
});

test('auditer : contrôle périmé, les tronçons comptés ne sont plus ceux des points (#1147)', () => {
  const towns = [{ label: 'A', km: 0, ...nord(0) }, { label: 'B', km: 10, ...nord(10) }, { label: 'C', km: 20, ...nord(20) }, { label: 'D', km: 30, ...nord(30) }];
  const flags = (c) => auditer(doc({ 1: { towns, route_check: controle(1, c) } }), null, 2000, 2000)
    .constats.filter((x) => x.regle === 'perime').length;
  // Le km 0 n'est pas compté : B → C → D, deux tronçons sur 20 km.
  assert.strictEqual(flags({ legs: 2, profile_km: 20 }), 0);
  assert.strictEqual(flags({ legs: 1, profile_km: 20 }), 1);
  assert.strictEqual(flags({ legs: 2, profile_km: 25 }), 1);
});

test('auditer : la note cite l’écart affiché quand la page contredit le contrôle (#1147)', () => {
  const towns = [{ label: 'A', km: 0, ...nord(0) }, { label: 'B', km: 10, ...nord(10) }];
  const flags = (note, delta, page) => auditer(doc({ 1: { towns, note, route_check: controle(delta) } }), null, 2000, 2000,
    { affiche: () => ({ delta_pct: page, within: Math.abs(page) <= 5 }) })
    .constats.filter((x) => x.regle === 'ecartAffiche').length;
  assert.strictEqual(flags('Hors tolérance (+16,2 %).', 16.2, 0.5), 1);
  assert.strictEqual(flags(undefined, -3.3, -5.1), 1);
  assert.strictEqual(flags('Hors tolérance (+16,2 %). Écart affiché sur la page : +0,5 %.', 16.2, 0.5), 0);
  assert.strictEqual(flags('Le tracé affiché donne −5,3 %, hors tolérance.', -2.2, -5.3), 0);
  // Un écart affiché cité mais dépassé, même sans verdict contraire.
  assert.strictEqual(flags('L’écart affiché (−3,0 %) compte deux fois.', -3, -3.1), 1);
  // Même verdict, rien de cité : rien à dire.
  assert.strictEqual(flags('Hors tolérance (+8 %).', 8, 7.6), 0);
});

test('auditer : un « Hors tolérance (x %) » périmé est signalé, même sans désaccord page/contrôle', () => {
  const towns = [{ label: 'A', km: 0, ...nord(0) }, { label: 'B', km: 10, ...nord(10) }];
  const flags = (note, delta, page) => auditer(doc({ 1: { towns, note, route_check: controle(delta) } }), null, 2000, 2000,
    { affiche: () => ({ delta_pct: page, within: Math.abs(page) <= 5 }) })
    .constats.filter((x) => x.regle === 'ecartAffiche').length;
  // Cas 1994/10 : l'étape est rentrée dans la tolérance, la note ne l'a pas su.
  assert.strictEqual(flags('Hors tolérance (−5,4 %) : le manque est ailleurs.', -2.3, -2.3), 1);
  // Les deux hors tolérance, mais le chiffre n'est ni celui du contrôle ni celui de la page.
  assert.strictEqual(flags('Hors tolérance à vélo (−10,7 % avant, −6,3 % depuis).', -6.3, -6.5), 1);
  assert.strictEqual(flags('Hors tolérance : +6,1 %.', 5.9, 5.3), 1);
  // Le chiffre du contrôle ou celui de la page, hors tolérance : rien à dire.
  assert.strictEqual(flags('Hors tolérance : −13,2 %.', -13.2, -13.4), 0);
  assert.strictEqual(flags('Hors tolérance à vélo (−13,4 %).', -13.2, -13.4), 0);
  assert.strictEqual(flags('Hors tolérance après 33.20 : −5,6 %.', -5.6, -6.9), 0);
});

test('auditer : la tournure « la page affiche X % » est un écart cité', () => {
  const towns = [{ label: 'A', km: 0, ...nord(0) }, { label: 'B', km: 10, ...nord(10) }];
  const flags = (note) => auditer(doc({ 1: { towns, note, route_check: controle(-7) } }), null, 2000, 2000,
    { affiche: () => ({ delta_pct: -6.8, within: false }) })
    .constats.filter((x) => x.regle === 'ecartAffiche').length;
  assert.strictEqual(flags('La page affiche −5,1 %.'), 1);
  assert.strictEqual(flags('La page publiée donne −5,1 %.'), 1);
  assert.strictEqual(flags('La page affiche −6,8 %.'), 0);
});
