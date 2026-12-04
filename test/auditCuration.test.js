'use strict';
// Audit mécanique de curation (issue #761) : scripts/audit-curation.js, sur
// des données synthétiques — aucun appel réseau (le MNT est injecté).

const { test } = require('node:test');
const assert = require('node:assert');
const { altitudeValide, auditer, auditerAltitudes, pointsAvecAltitude, altitudeImprimee } = require('../scripts/audit-curation');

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
    3: { towns, route_check: controle(8, { backtracks: 1 }), note: 'Hors tolérance (+8 %) : cause écrite' },
    4: { towns, route_check: controle(-9) },
    5: { towns },
  }), null, 2000, 2000);
  assert.deepStrictEqual(compte, { voiture: 1, okAllerRetour: 1, allerRetour: 1, horsSansNote: 1, sansControle: 1 });
  assert.strictEqual(constats.find((c) => c.regle === 'okAllerRetour').etape, '2000/2');
  assert.strictEqual(constats.find((c) => c.regle === 'horsSansNote').etape, '2000/4');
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
    { label: 'B', km: 10, ...nord(10) },
  ];
  const { constats } = auditer(doc({ 1: { towns, route_check: controle(0) } }), null, 2000, 2000);
  assert.deepStrictEqual(constats.map((c) => c.message), ['km 3 Sans motif']);
});

test('auditer : ancre stage_towns lointaine signalée, sauf lieu imprimé plus précis ou départ réel noté', () => {
  const towns = (dep, arr) => [dep, { label: 'X', km: 10, ...nord(10) }, arr];
  const st = {
    editions: {
      2000: {
        stages: [
          { number: 1, start: { label: 'Ville', ...nord(0) }, finish: { label: 'Paris', ...nord(10) } },
          { number: 2, start: { label: 'Bourg', ...nord(0) }, finish: { label: 'Cité', ...nord(10) } },
        ],
      },
    },
  };
  const { constats } = auditer(doc({
    // Départ à 6 km de l'ancre : signalé ; arrivée « Paris Champs-Élysées » : attendue.
    1: { towns: towns({ label: 'Ville', km: 0, ...nord(-6) }, { label: 'Paris Champs-Élysées', km: 20, ...nord(14) }), route_check: controle(0) },
    // Départ réel noté (règle 25) : ignoré ; arrivée à 4 km : signalée.
    2: { towns: towns({ label: 'Bourg', km: 0, ...nord(-6), note: 'départ réel hors de la ville (règle 25)' }, { label: 'Cité', km: 20, ...nord(14) }), route_check: controle(0) },
  }), st, 2000, 2000);
  const ancres = constats.filter((c) => c.regle === 'ancre').map((c) => `${c.etape} ${c.message.split(' à ')[0]}`);
  assert.deepStrictEqual(ancres, ['2000/1 départ Ville', '2000/2 arrivée Cité']);
});

test('auditer : seules les années de la plage sont lues', () => {
  const d = { editions: { 1999: { stages: { 1: { towns: [] } } }, 2000: { stages: { 1: { towns: [] } } }, 2001: { stages: { 1: { towns: [] } } } } };
  assert.deepStrictEqual(auditer(d, null, 2000, 2000).constats.map((c) => c.etape), ['2000/1']);
});

test('altitudeImprimee : lit « N m imprimés » en tête ou après « ; », sinon null', () => {
  assert.strictEqual(altitudeImprimee('1569 m imprimés ; 1re catégorie'), 1569);
  assert.strictEqual(altitudeImprimee('imprimé « X » ; 1 055 m imprimés'), 1055);
  assert.strictEqual(altitudeImprimee('hameau à 33.12 m'), null);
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
  const mnt = { Bas: 99, Haut: 450, Tranché: 450, Étranger: null, Juste: 300 };
  const pts = pointsAvecAltitude(d, 2000, 2000);
  const res = await auditerAltitudes(pts, async (p) => mnt[p.label]);
  assert.deepStrictEqual(res.map((r) => r.message), [
    'km 0 Bas : 200 m imprimés, 99 m au MNT (-101)',
    'km 5 Haut : 200 m imprimés, 450 m au MNT (+250)',
  ]);
});

test('altitudeValide : 0 exact et sentinelle hors couverture écartés, vraie valeur gardée', () => {
  assert.strictEqual(altitudeValide(0), null);
  assert.strictEqual(altitudeValide(-99999), null);
  assert.strictEqual(altitudeValide(undefined), null);
  assert.strictEqual(altitudeValide(-2.5), -2.5);
  assert.strictEqual(altitudeValide(1648.13), 1648.13);
});
