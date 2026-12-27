'use strict';
// Montée réelle d'un col, lue sur les tracés (story 49.7) : choix du pied,
// regroupement par versant, garde-fous, page et API. Aucun appel réseau.

const { test } = require('node:test');
const assert = require('node:assert');
const { monteeVers, montees, avecMontees, monteesDuDepot } = require('../pipeline/montees');
const T = require('../pipeline/traces');
global.EF = require('../frontend/common.js');
const EFCol = require('../frontend/col.js');
const EFProfile = require('../frontend/profile.js');
const { pageCol } = require('../pipeline/pagesLisibles');

/** Relief au pas de 200 m : suite de [km, pente %] depuis `depart` m. */
function relief(depart, ...bouts) {
  const alt = [depart];
  for (const [km, pente] of bouts) for (let i = 0; i < km * 5; i++) alt.push(alt[alt.length - 1] + pente * 2);
  return alt.map(Math.round);
}

test('monteeVers : le pied est au bas de la rampe, pas au bout de la vallée ni à mi-pente', () => {
  const alt = relief(400, [15, 0.5], [10, 8], [5, -6]);
  const m = monteeVers(alt, 25);
  assert.strictEqual(m.longueur_m, 10000);
  assert.strictEqual(m.denivele_m, 800);
  assert.strictEqual(m.alts.length, 11);
  assert.deepStrictEqual([m.alts[0], m.alts[10]], [475, 1275]);
  // Le lieu posé à 800 m du point haut : le sommet reste le point haut.
  assert.strictEqual(monteeVers(alt, 24.2).sommet, m.sommet);
  assert.strictEqual(monteeVers(alt, 25.8).sommet, m.sommet);
});

test('monteeVers : une redescente de plus de 40 m sépare deux montées, un replat non', () => {
  // Télégraphe puis Galibier : 5 km à 6 %, redescente de 100 m, 8 km à 7 %.
  const deux = monteeVers(relief(700, [5, 6], [2, -5], [8, 7]), 15);
  assert.strictEqual(deux.longueur_m, 8000);
  const replat = monteeVers(relief(700, [5, 7], [1, -1], [8, 7]), 14);
  assert.strictEqual(replat.longueur_m, 14000);
});

test('monteeVers : la route monte encore après le col : le lieu transcrit fait foi', () => {
  // Glandon : 10 km à 7 % jusqu'au col, puis 3 km à 5 % vers la Croix-de-Fer.
  const m = monteeVers(relief(1200, [2, 0], [10, 7], [3, 5], [2, -6]), 12);
  assert.strictEqual(m.longueur_m, 10000);
  assert.strictEqual(m.alts[m.alts.length - 1], 1900);
  // Lieu posé plus d'un km après le point haut, en descente : pas de montée.
  assert.strictEqual(monteeVers(relief(1200, [2, 0], [10, 7], [6, -6]), 14), null);
});

test('monteeVers : relief inconnu, trop court ou trop plat : pas de montée (règle 10)', () => {
  const alt = relief(400, [5, 0], [10, 8]);
  assert.strictEqual(monteeVers(alt, 15, { trous: [[60, 61]] }), null);
  assert.strictEqual(monteeVers(alt, 15, { trous: [[75, 75]] }), null);
  // Un trou avant la redescente qui ferme la montée ne gêne pas.
  assert.ok(monteeVers(relief(900, [2, 0], [2, -10], [8, 8]), 12, { trous: [[0, 3]] }));
  assert.strictEqual(monteeVers(relief(400, [5, 0], [0.8, 8]), 5.8), null);
  assert.strictEqual(monteeVers(relief(400, [20, 2]), 20), null);
});

test('monteeVers : un dernier bout de moins de 500 m se fond dans le km d\'avant', () => {
  assert.strictEqual(monteeVers(relief(400, [5, 0], [6.4, 8]), 11.4).alts.length, 7); // 5 km pleins + 1,4 km
  assert.strictEqual(monteeVers(relief(400, [5, 0], [6.6, 8]), 11.6).alts.length, 8); // 6 km pleins + 0,6 km
});

/** Éditions et tracés synthétiques : une route droite plein nord, un village
 * au km `village` (pied de la montée : 15) et un col au sommet, au km 25. */
function monde({ village = 14, arrivee = false, avantCol = false, nom = 'Piedville', circuit = false, pente = 8, geocodeAs, etats = '00', imprimee = 1275, ecarts, lon = 2, annees = ['1951', '1952'] } = {}) {
  const pt = (km, l = lon) => ({ lat: 45 + km / 111.195, lon: l });
  const alt = relief(400, [15, 0.5], [10, pente]);
  const editions = {};
  const fichiers = {};
  annees.forEach((y, i) => {
    const l = Array.isArray(lon) ? lon[i] : lon;
    const towns = [
      { label: 'Départ', km: 0, kind: 'ville', ...pt(0, l) },
      { label: avantCol ? 'Col Avant' : nom, km: village, kind: avantCol ? 'col' : 'ville', ...pt(village, l) },
      { label: 'Col du Test', km: 25, kind: arrivee && i === 1 ? 'ville' : 'col', ...(geocodeAs ? { geocodeAs } : {}), note: `${imprimee} m imprimés`, ...pt(25, 2) },
    ];
    editions[y] = { stages: { 1: { towns } } };
    const p = T.pointsATracer(editions[y].stages[1]);
    const ligne = Array.from({ length: 126 }, (_, k) => ({ ...pt(k / 5, l + (2 - l) * (k / 125)), ele: alt[k] }));
    const t = T.construireTrace(p.map((q, k) => ({ ...q, etat: k ? parseInt(etats[k - 1], 16) : 0 })), ligne, [0, village * 5, 125]);
    if (circuit) t.circuit = true;
    if (ecarts) t.ecarts = ecarts;
    fichiers[y] = { 1: t };
  });
  const fs = require('fs');
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'ef-montees-'));
  const { ecrireEdition } = require('../scripts/tracer-itineraires');
  for (const y of annees) ecrireEdition(dir, y, fichiers[y], ['1']);
  return { editions, dir };
}

test('montees : un versant par route, avec ses étapes et le village du pied', () => {
  const m = montees(monde());
  assert.deepStrictEqual(Object.keys(m), ['col-test']);
  assert.strictEqual(m['col-test'].length, 1);
  const v = m['col-test'][0];
  assert.strictEqual(v.depuis, 'Piedville');
  assert.ok(Math.abs(v.longueur_km - 10) <= 0.2 && Math.abs(v.pente_moyenne - 8) <= 0.2, JSON.stringify(v));
  assert.deepStrictEqual(v.passages, [{ year: 1951, stage: '1' }, { year: 1952, stage: '1' }]);
  // Une autre route vers le même col : un autre versant.
  assert.strictEqual(montees(monde({ lon: [2, 2.2] }))['col-test'].length, 2);
});

test('montees : « depuis » au pied seulement, « par » un village de la montée, sinon rien', () => {
  const v = (village) => { const x = montees(monde({ village }))['col-test'][0]; return [x.depuis, x.par, x.apres]; };
  assert.deepStrictEqual(v(16), ['Piedville', null, null]);
  assert.deepStrictEqual(v(20), [null, 'Piedville', null]);
  assert.deepStrictEqual(v(10), [null, null, null]);
  // Un col franchi juste avant le pied, sans village : la montée l'enchaîne.
  const x = montees(monde({ village: 12, avantCol: true }))['col-test'][0];
  assert.deepStrictEqual([x.depuis, x.par, x.apres], [null, null, 'Col Avant']);
  assert.deepStrictEqual(montees(monde({ village: 16, nom: 'Carrefour D 1' }))['col-test'][0].depuis, null);
  assert.deepStrictEqual(v(24), [null, null, null]); // au sommet : ne dit rien du versant
});

test('montees : une arrivée au sommet compte, pas si un circuit la suit', () => {
  assert.strictEqual(montees(monde({ arrivee: true }))['col-test'][0].passages.length, 2);
  assert.strictEqual(montees(monde({ arrivee: true, circuit: true }))['col-test'][0].passages.length, 1);
});

test('montees : un km à plus de 15 % est une erreur du relief, la montée est écartée', () => {
  assert.strictEqual(montees(monde({ pente: 15, imprimee: 1975 }))['col-test'][0].pente_max_km, 15);
  assert.deepStrictEqual(montees(monde({ pente: 15.5, imprimee: 2025 })), {});
});

test('montees : tronçon douteux ou en voiture, lieu non atteint, altitude imprimée contredite : rien', () => {
  assert.deepStrictEqual(montees(monde({ etats: `0${T.DOUTEUX}` })), {});
  assert.deepStrictEqual(montees(monde({ etats: `0${T.VOITURE}` })), {});
  // Le premier tronçon, avant le pied, peut être douteux ; un village sauté aussi.
  assert.ok(montees(monde({ etats: `${T.SAUTE}${T.AUTO}` }))['col-test']);
  assert.deepStrictEqual(montees(monde({ ecarts: { 2: 400 } })), {});
  // Sommet lu à 1 275 m : 60 m d'écart toléré avec le profil, pas 61.
  assert.ok(montees(monde({ imprimee: 1335 }))['col-test']);
  assert.deepStrictEqual(montees(monde({ imprimee: 1336 })), {});
});

test('page de col : versant en clair, dessin km par km, libellés échappés', () => {
  const v = { depuis: '<b>Pied</b>', longueur_km: 2.4, denivele_m: 190, pente_moyenne: 7.9, pente_max_km: 9, categorie: '2', pied_m: 500, sommet_m: 690, alts: [500, 590, 690], passages: [{ year: 1951, stage: '14' }], tracee: { year: 1951, stage: '14' } };
  const h = EFCol.versantHtml(v, 1);
  assert.match(h, /Depuis &lt;b&gt;Pied/);
  assert.match(h, /2,4\u00a0km à 7,9\u00a0% de moyenne, de 500 à 690\u00a0m \(190\u00a0m de dénivelé\) ; km le plus raide à 9\u00a0%/);
  assert.match(h, /annee=1951&amp;etape=14">1951, étape 14</);
  const c = EFCol.versantCote(v, 'Col X');
  assert.deepStrictEqual(c.km_blocks.map((b) => [b.fromM, b.toM, Math.round(b.gradient * 10) / 10]), [[0, 1000, 9], [1000, 2400, 7.1]]);
  assert.match(EFProfile.renderClimbSVG(c, { width: 335, height: 260 }), /aria-label="Profil de Col X"/);
  assert.strictEqual(EFCol.versantTitre({ depuis: null }, 2), 'Autre versant');
  // Page lisible sans script.
  const col = { id: 'col-x', name: 'Col X', kind: 'col', passages: [{ year: 1951, stage: '14', km: 10, km_printed: true, altitude_m: 690, category: null }], arrivees: [] };
  const idx = { years: [1951], first: 1903, last: 1951, no_tour: [], cols: [col] };
  assert.match(pageCol({ col, idx, montees: [v], site: 'https://e.test/' }).html, /<h2>La montée<\/h2>[\s\S]*Depuis &lt;b&gt;Pied/);
  assert.doesNotMatch(pageCol({ col, idx, site: 'https://e.test/' }).html, /La montée/);
});

test('avecMontees : nombre de versants et montée la plus dure, sur les seules fiches qui en ont', () => {
  const idx = { cols: [{ id: 'a' }, { id: 'b' }] };
  const v = (longueur_km, denivele_m, pente_moyenne) => ({ longueur_km, denivele_m, pente_moyenne });
  assert.deepStrictEqual(avecMontees(idx, { a: [v(10, 600, 6), v(8, 640, 8), v(20, 700, 3.5)] }).cols,
    [{ id: 'a', montees: [[8, 8, 51], [10, 6, 36], [20, 3.5, 25]] }, { id: 'b' }]);
});

test('liste des cols : chaque classement prend le bon versant, sans les cols sans montée ; clé inconnue ignorée', () => {
  const c = (name, montees) => ({ id: name, name, kind: 'col', passages: [{ year: 1951, stage: '1' }], arrivees: [], ...(montees ? { montees } : {}) });
  // A : versant dur court, versant doux de 25 km ; D entre les deux.
  const l = [c('A', [[9, 9, 73], [25, 3, 22], [2, 11, 24]]), c('B'), c('D', [[12, 10, 120]])];
  const noms = (tri) => EFCol.trier(l, tri).map((x) => x.name).join('');
  assert.deepStrictEqual(['venues', 'constructor', 'durete', 'longueur', 'pente'].map(noms), ['ABD', 'ABD', 'DA', 'AD', 'AD']);
  const cellule = (tri) => /<td>([^<]*km à[^<]*)<\/td>/.exec(EFCol.rowHtml(l[0], tri))[1];
  assert.strictEqual(cellule('venues'), '9\u00a0km à 9\u00a0%');
  assert.strictEqual(cellule('longueur'), '25\u00a0km à 3\u00a0%');
  assert.strictEqual(cellule('pente'), '2\u00a0km à 11\u00a0%');
  assert.match(EFCol.rowHtml(l[1]), /<td>—<\/td><td>1951/);
});

test('montées réelles du dépôt : valeurs plausibles, et proches des montées connues', () => {
  const m = monteesDuDepot();
  for (const [id, l] of Object.entries(m)) {
    for (const v of l) {
      const ou = `${id} depuis ${v.depuis}`;
      assert.ok(v.longueur_km >= 1 && v.longueur_km <= 40, ou);
      assert.ok(v.pente_moyenne >= 3 && v.pente_moyenne <= 16, ou);
      assert.ok(v.pente_max_km <= 15 && v.pente_max_km >= v.pente_moyenne - 0.1, ou);
      assert.strictEqual(v.alts[v.alts.length - 1] - v.alts[0], v.denivele_m, ou);
      assert.ok(v.passages.length >= 1, ou);
    }
  }
  // Références publiées, à 15 % près sur la longueur : le pied d'une montée
  // est une convention, et le relief SRTM une approximation.
  const connues = [
    ['col-aubisque', ['Laruns'], 16.6, 7.2], ['mont-ventoux', ['Malaucène'], 21.2, 7.5],
    ['col-tourmalet', ['Luz-Saint-Sauveur', 'Luz'], 18.8, 7.4], ['col-galibier', ['Valloire'], 18.1, 6.9],
  ];
  for (const [id, depuis, km, pente] of connues) {
    const v = (m[id] || []).find((x) => depuis.includes(x.depuis || x.par));
    assert.ok(v, `${id} depuis ${depuis} : ${JSON.stringify((m[id] || []).map((x) => [x.depuis, x.par]))}`);
    assert.ok(Math.abs(v.longueur_km / km - 1) <= 0.15 && Math.abs(v.pente_moyenne - pente) <= 1, `${id} : ${v.longueur_km} km à ${v.pente_moyenne} %`);
  }
});
