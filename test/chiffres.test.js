'use strict';
// Le Tour en chiffres (story 44.7, issue #770) : pipeline/chiffres.js,
// scripts/wikidata-chiffres.js (sans réseau) et frontend/chiffres.js.

const { test } = require('node:test');
const assert = require('node:assert');
const { chiffres, construire } = require('../pipeline/chiffres');
const { versChiffres } = require('../scripts/wikidata-chiffres');

const etape = (km) => ({ number: 1, distanceKm: km, start: { label: 'A' }, finish: { label: 'B' } });
const towns = {
  1913: { category: 'hommes', stages: [etape(100), etape(200)] },
  1919: { category: 'hommes', stages: [etape(100), etape(null)] },
  1920: { category: 'hommes', stages: [etape(500)] },
  '1920-femmes': { category: 'femmes', stages: [etape(50)] },
};
const wikidata = {
  1913: { qid: 'Q1', distance_km: 300, partants: 140, arrivants: 25, grand_depart: { nom: 'Paris', pays_nom: 'France', france: true } },
  1919: { qid: 'Q2', distance_km: 5000 },
  1920: { qid: 'Q3', distance_km: 490, grand_depart: { nom: 'Bruxelles', pays_nom: 'Belgique', france: false } },
};
const itineraires = { 1920: { stages: { 1: { towns: [{ kind: 'col' }, { kind: 'côte' }, { kind: 'col' }, { kind: 'ville' }] } } } };

test('une ligne par année, années sans Tour marquées, Tour Femmes à part', () => {
  const r = construire({ wikidata, towns, itineraires });
  assert.deepStrictEqual(r.annees.map((x) => x.annee), [1903, 1904, 1905, 1906, 1907, 1908, 1909, 1910, 1911, 1912, 1913, 1914, 1915, 1916, 1917, 1918, 1919, 1920]);
  assert.deepStrictEqual(r.compte.sans_tour, [1903, 1904, 1905, 1906, 1907, 1908, 1909, 1910, 1911, 1912, 1914, 1915, 1916, 1917, 1918]);
  assert.deepStrictEqual(r.annees.find((x) => x.annee === 1915), { annee: 1915, tour: false });
  assert.strictEqual(r.annees.find((x) => x.annee === 1920).etapes, 1, 'le Tour Femmes ne compte pas');
});

test('relief : dénivelé par km des étapes tracées, seulement si 80 % de la distance est tracée', () => {
  const { relief } = require('../pipeline/chiffres');
  const t = (km, d_plus) => ({ km, d_plus });
  assert.deepStrictEqual(relief({ 1: t(100, 500), 2: t(300, 3500) }, 500), { denivele_km: 10, km_traces: 400, etapes_tracees: 2 });
  assert.strictEqual(relief({ 1: t(100, 500), 2: t(299, 3500) }, 500), null);
  // Une étape sans relief ne compte ni dans les mètres ni dans les km.
  assert.strictEqual(relief({ 1: t(400, 4000), 2: t(100, null) }, 500).km_traces, 400);
  // Relief troué (5 mesures manquantes, 1 km) : ces km ne comptent pas non plus.
  assert.strictEqual(relief({ 1: { km: 401, d_plus: 4000, alt_trous: [[10, 14]] } }, 500).denivele_km, 10);
  // Demi-étapes comptées une fois.
  assert.strictEqual(relief({ '1a': t(200, 1000), '1b': t(100, 1000), 2: t(150, 500) }, 500).etapes_tracees, 2);
  global.EF = require('../frontend/common.js');
  const EFC = require('../frontend/chiffres.js');
  assert.deepStrictEqual([EFC.nombre(11.3), EFC.nombre(4503), EFC.nombre('24 / 24')], ['11,3', '4503', '24 / 24']);
  assert.strictEqual(relief({}, 500), null);
  assert.strictEqual(relief({ 1: t(400, 4000) }, null), null);
  const r = construire({ wikidata, towns, itineraires, traces: (y) => (y === '1920' ? { 1: t(500, 6000) } : {}) });
  assert.strictEqual(r.annees.find((x) => x.annee === 1920).denivele_km, 12);
  assert.ok(!('denivele_km' in r.annees.find((x) => x.annee === 1913)));
});

test('étapes les plus montagneuses : détours écartés, minimum dit, éditions couvertes nommées', () => {
  const { montagneuses } = require('../pipeline/chiffres');
  const lieu = (label, km) => ({ label, km, lat: 45 + km / 100, lon: 6, kind: 'ville' });
  const st = (extra = {}) => ({ towns: [lieu('A', 0), lieu('B', 50), lieu('C', 100)], ...extra });
  const its = { 1920: { stages: { 1: st(), 2: st(), 3: st({ circuit_km: 90 }), 4: st(), 5: { towns: [lieu('A', 0), { ...lieu('B', 50), kind: 'col', lat: null }, lieu('C', 100)] } } }, '1920-femmes': { stages: { 1: st() } } };
  const t = (km, d_plus, lieux = [0, 1, 2]) => ({ km, d_plus, lieux, etats: '08' });
  const tr = { 1: t(105, 3000), 2: t(111, 9000), 3: { ...t(50, 4000, [0, 1]), circuit: true, etats: '4' }, 4: t(100, null), 5: t(100, 2000, [0, 2]) };
  const l = montagneuses(its, () => tr);
  assert.deepStrictEqual(l.map((x) => [x.etape, x.nom, x.d_plus, x.partiel, x.incertain]), [['3', 'A → C', 4000, true, true], ['1', 'A → C', 3000, false, false], ['5', 'A → C', 2000, false, true]]);
  global.EF = require('../frontend/common.js');
  global.EFTrace = require('../frontend/trace.js');
  const EFC = require('../frontend/chiffres.js');
  const html = EFC.montagneusesHtml({ montagneuses: l, sources: {}, annees: [1920, 1921, 1923].map((annee) => ({ annee, denivele_km: 9 })) }).replace(/[\u00a0\u202f]/g, ' ');
  assert.match(html, /éditions tracées : 1920-1921, 1923\./);
  assert.match(html, /plus de 4 000/);
  assert.strictEqual((html.match(/<\/a> \*<\/td>/g) || []).length, 2);
  assert.match(html, /≈ 3 000/);
  assert.match(html, /href="\/edition\.html\?annee=1920&amp;etape=3"/);
  assert.strictEqual(EFC.montagneusesHtml({ montagneuses: [] }), '');
});

test('somme des étapes, nulle si une distance manque ; écart seulement au-delà de 1 %', () => {
  const r = construire({ wikidata, towns, itineraires });
  const a = (y) => r.annees.find((x) => x.annee === y);
  assert.deepStrictEqual([a(1913).distance_etapes, a(1913).distance_wikidata, a(1913).ecart_pct], [300, 300, null]);
  assert.deepStrictEqual([a(1919).distance_etapes, a(1919).ecart_pct], [null, null]);
  assert.deepStrictEqual([a(1920).distance_etapes, a(1920).ecart_pct], [500, 2]);
  assert.strictEqual(r.compte.ecarts, 1);
  // Exactement 1 % : pas affiché.
  const r2 = construire({ wikidata: { 1913: { distance_km: 300 } }, towns: { 1913: { stages: [etape(303)] } } });
  assert.strictEqual(r2.annees.at(-1).ecart_pct, null);
});

test('Grand Départ, partants et cols des seules éditions transcrites', () => {
  const r = construire({ wikidata, towns, itineraires });
  const a = (y) => r.annees.find((x) => x.annee === y);
  assert.deepStrictEqual(a(1920).grand_depart, { nom: 'Bruxelles', pays: 'Belgique', france: false });
  assert.strictEqual(r.compte.grands_departs_etranger, 1);
  assert.deepStrictEqual([a(1913).partants, a(1913).arrivants], [140, 25]);
  assert.deepStrictEqual([a(1920).transcrite, a(1920).cols, a(1920).cotes], [true, 2, 1]);
  assert.ok(!('cols' in a(1913)));
});

test('lecture de Wikidata : unités, début/fin, valeurs contradictoires écartées', () => {
  const L = (y, extra) => ({ l: { value: `${y} Tour de France` }, ed: { value: 'http://www.wikidata.org/entity/Q9' }, ...extra });
  const E = (q) => ({ value: `http://www.wikidata.org/entity/${q}` });
  const v = (x) => ({ value: String(x) });
  const { editions, rejets } = versChiffres([
    L(1950, { dist: v(4773), unit: E('Q828224') }),
    L(1950, { part: v(116), lieu: E('Q529711') }),
    L(1950, { part: v(60), lieu: E('Q12769393') }),
    L(1951, { dist: v(4690), unit: E('Q11573') }), // mètres : écarté
    L(1951, { part: v(123) }), // ni début ni fin : écarté
    L(1952, { part: v(122), lieu: E('Q529711') }),
    L(1952, { part: v(123), lieu: E('Q529711') }), // contradictoire
    L(2022, { gd: E('Q1748'), gdfr: v('Copenhague'), pays: E('Q35'), paysfr: v('Danemark') }),
    L(2022, { gd: E('Q1748'), gdfr: v('Copenhague'), pays: E('Q756617'), paysfr: v('royaume de Danemark') }),
    L(1953, { gd: E('Q2'), gdfr: v('<script>'), pays: E('Q142') }),
  ]);
  assert.deepStrictEqual(editions['1950'], { qid: 'Q9', distance_km: 4773, partants: 116, arrivants: 60 });
  assert.deepStrictEqual(editions['1951'], { qid: 'Q9' });
  assert.ok(!('partants' in editions['1952']));
  assert.deepStrictEqual(editions['2022'].grand_depart, { qid: 'Q1748', nom: 'Copenhague', pays: null, pays_nom: null, france: false });
  assert.ok(!('grand_depart' in editions['1953']), 'nom refusé');
  assert.strictEqual(rejets.length, 5, rejets.join(' ; '));
});

test('vraies données : 1903 → dernière édition, guerres sans Tour, cache', () => {
  const r = chiffres();
  assert.strictEqual(r, chiffres(), 'résultat gardé en cache');
  assert.strictEqual(r.annees[0].annee, 1903);
  assert.deepStrictEqual(r.compte.sans_tour, [1915, 1916, 1917, 1918, 1940, 1941, 1942, 1943, 1944, 1945, 1946]);
  const a1903 = r.annees[0];
  assert.strictEqual(a1903.etapes, 6);
  assert.ok(a1903.distance_wikidata > 2000 && a1903.partants > 50);
  assert.ok(r.compte.grands_departs_etranger >= 20);
  for (const x of r.annees.filter((y) => y.ecart_pct !== null && y.tour)) assert.ok(Math.abs(x.ecart_pct) > r.seuil_ecart_pct);
});

test('frontend : SVG, tableau sous chaque graphique, textes échappés', () => {
  global.EF = require('../frontend/common.js');
  const C = require('../frontend/chiffres.js');
  const r = construire({ wikidata: { ...wikidata, 1920: { ...wikidata[1920], grand_depart: { nom: '<img src=x>', pays_nom: '<b>', france: false } } }, towns, itineraires });
  r.sources.wikidata = { nom: '<i>', url: 'javascript:alert(1)' };
  const h = C.html(r);
  assert.ok(!/<img|<b>|<i>|javascript:/.test(h), h.slice(0, 300));
  assert.strictEqual((h.match(/<svg /g) || []).length, C.SERIES.length);
  assert.strictEqual((h.match(/<table /g) || []).length, C.SERIES.length);
  assert.ok(h.includes('class="sans-tour"'));
  assert.ok(/1920 — Wikidata : 490/.test(h));
  assert.ok(/Pas de Tour en 15 années/.test(C.intro(r)));
});

test('demi-étapes comptées une fois, transcription partielle affichée, Grand Départ inconnu', () => {
  const t = { 1970: { stages: [{ number: 0, prologue: true, distanceKm: 7 }, { number: 3, distanceKm: 100 }, { number: 3, distanceKm: 50 }, { number: 4, distanceKm: 200 }] } };
  const it = { 1970: { stages: { '3a': { towns: [{ kind: 'col' }], partial: true }, '3b': { towns: [] }, 4: { towns: [] } } } };
  const r = construire({ wikidata: { 1970: { qid: 'Q4' } }, towns: t, itineraires: it });
  const a = r.annees.at(-1);
  assert.strictEqual(a.etapes, 3, 'prologue + 3 (3a et 3b) + 4');
  // 3a et 3b font une étape transcrite, comme dans `etapes`.
  assert.deepStrictEqual([a.etapes_transcrites, a.etapes_partielles], [2, 1]);
  assert.deepStrictEqual(r.compte.grand_depart_inconnu, [1970]);
  global.EF = require('../frontend/common.js');
  const C = require('../frontend/chiffres.js');
  assert.ok(/Au moins 0 Grands Départs hors de France \(lieu inconnu de Wikidata en 1970\)/.test(C.intro(r)), C.intro(r));
  assert.ok(C.html(r).includes('2 / 3 (1 incomplètes)'));
});

test('Wikidata : pays disparu gardé à défaut de pays courant (Berlin-Ouest)', () => {
  const b = (pays, fin) => ({ l: { value: '1987 Tour de France' }, ed: { value: 'http://www.wikidata.org/entity/Q5' },
    gd: { value: 'http://www.wikidata.org/entity/Q56036' }, gdfr: { value: 'Berlin-Ouest' },
    pays: { value: `http://www.wikidata.org/entity/${pays}` }, paysfr: { value: pays }, fin: { value: fin } });
  const { editions } = versChiffres([b('Q713750', '1990-10-03T00:00:00Z'), b('Q2415901', '1949-05-23T00:00:00Z')]);
  assert.deepStrictEqual(editions['1987'].grand_depart, { qid: 'Q56036', nom: 'Berlin-Ouest', pays: 'Q713750', pays_nom: 'Q713750', france: false });
});

test('Wikidata : une valeur de rang préféré l\'emporte sur une valeur de rang normal', () => {
  const R = (x, rang) => ({ l: { value: '2023 Tour de France' }, ed: { value: 'http://www.wikidata.org/entity/Q7' },
    dist: { value: String(x) }, unit: { value: 'http://www.wikidata.org/entity/Q828224' },
    rang: { value: `http://wikiba.se/ontology#${rang}` } });
  const { editions, rejets } = versChiffres([R(3405, 'PreferredRank'), R(3300, 'NormalRank')]);
  assert.strictEqual(editions['2023'].distance_km, 3405);
  assert.deepStrictEqual(rejets, []);
  assert.ok(!('distance_km' in versChiffres([R(3405, 'NormalRank'), R(3300, 'NormalRank')]).editions['2023']), 'deux normales : contradiction');
});

// Revue a posteriori de #865 (règle 12) : une distance Wikidata que la somme
// des étapes contredit ne s'affiche pas comme les autres dans le graphique.
test('frontend : distance contredite par la somme des étapes signalée sur le graphique', () => {
  global.EF = require('../frontend/common.js');
  const C = require('../frontend/chiffres.js');
  const r = construire({ wikidata, towns, itineraires });
  const serie = C.SERIES.find((s) => s.id === 'distance');
  const svg = C.svg(r.annees.map(C.aplatir), serie);
  // 1913 : 300 = 300, pas d'écart ; 1920 : 500 contre 490, +2 %.
  assert.match(svg, /class="gbarre b0 doute"[^>]*><title>1920 — Wikidata : 490 \(somme des étapes : 500 km, écart \+2 %\)<\/title>/);
  assert.doesNotMatch(svg, /<title>1913[^<]*somme/);
  assert.strictEqual((svg.match(/ doute"/g) || []).length, 1);
  assert.match(serie.note(r), /1920 \(\+2 %\)/);
});

test('frontend : sans écart, la note ne parle pas de barres signalées', () => {
  global.EF = require('../frontend/common.js');
  const C = require('../frontend/chiffres.js');
  const serie = C.SERIES.find((s) => s.id === 'distance');
  assert.doesNotMatch(serie.note({ seuil_ecart_pct: 1, annees: [{ annee: 1913, tour: true, ecart_pct: null }] }), /Barres/);
});
