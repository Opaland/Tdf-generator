'use strict';
// Page par édition (story 41.6, issue #631) : préparation des itinéraires
// curés pour l'affichage, en lecture seule.

const fs = require('fs');
const crypto = require('crypto');
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');

const FIXTURE = {
  1965: {
    stages: {
      '2': {
        source_url: 'https://example.org/65_2.jpg',
        towns: [
          { label: 'A', km: 0, kind: 'ville', note: '85 m imprimés ; départ', lat: 50, lon: 5, confidence: 'ok' },
          { label: 'Côte de B', km: 9.5, kind: 'côte', note: '220 m imprimés ; 3e cat.', lat: 50.1, lon: 5.1, confidence: 'ok' },
          { label: 'C', km: 20, kind: 'ville', note: 'aucun km imprimé (graduation 20) ; non placé : km approché (règle 4)', confidence: 'non-place' },
          { label: 'Col de D', km: 30, kind: 'col', note: '1449 m imprimés ; 2e cat. ; altitude peu lisible', lat: 50.2, lon: 5.2, geocodeAs: 'D' },
          { label: 'E', km: 41.5, kind: 'ville', note: 'km imprimé illisible (mesuré ≈ 41,4)', lat: 50.3, lon: 5.3, confidence: 'ok' },
        ],
        route_check: { routed_km: 44.1, profile_km: 41.5, delta_pct: 6.3, tolerance_pct: 5, coverage_pct: 92, car_legs: 0 },
        note: 'Hors tolérance : cause non établie.',
      },
      '1a': {
        source_url: 'https://example.org/65_1a.jpg',
        towns: [
          { label: 'F', km: 0, kind: 'ville', lat: 50, lon: 6 },
          { label: 'G', km: 140, kind: 'ville', note: '1er passage', lat: 50.5, lon: 5.6 },
          { label: 'G', km: 149, kind: 'ville', lat: 50.5, lon: 5.6 },
        ],
        circuit_km: 140,
        route_check: { routed_km: 139, profile_km: 140, tolerance_pct: 5, coverage_pct: 95 },
      },
      '10': { towns: [{ label: 'H', km: 0, kind: 'ville' }, { label: 'I', km: 200, kind: 'ville' }] },
    },
  },
  '2022-femmes': { stages: { '1': { towns: [] } } },
};

test('ordre des étapes : 1a, 2, 10 (pas l’ordre des clés JS)', () => {
  assert.deepStrictEqual(ep.stageOrder(['2', '10', '1a', '12b', '12a']), ['1a', '2', '10', '12a', '12b']);
  assert.deepStrictEqual(ep.editionPage(1965, FIXTURE).stages.map((s) => s.key), ['1a', '2', '10']);
});

test('écart profil / reconstitution toujours rendu, hors tolérance compris', () => {
  const s = ep.editionPage(1965, FIXTURE).stages.find((x) => x.key === '2');
  assert.deepStrictEqual(s.check, {
    routed_km: 44.1, profile_km: 41.5, delta_pct: 6.3, tolerance_pct: 5, coverage_pct: 92, within: false, car_legs: 0,
  });
  assert.strictEqual(s.note, 'Hors tolérance : cause non établie.');
  assert.strictEqual(s.distance_km, 41.5);
  assert.strictEqual(s.depart, 'A');
  assert.strictEqual(s.arrivee, 'E');
});

test('écart recalculé quand delta_pct manque ; étape sans contrôle → null', () => {
  const p = ep.editionPage('1965', FIXTURE);
  const a = p.stages.find((x) => x.key === '1a');
  assert.strictEqual(a.check.delta_pct, -0.7);
  assert.strictEqual(a.check.within, true);
  assert.strictEqual(a.circuit_km, 140);
  assert.strictEqual(p.stages.find((x) => x.key === '10').check, null);
});

test('km non imprimé marqué, altitude douteuse marquée, côte au village hors carte', () => {
  const pts = ep.editionPage(1965, FIXTURE).stages.find((x) => x.key === '2').points;
  assert.deepStrictEqual(pts.map((p) => p.km_printed), [true, true, false, true, false]);
  assert.strictEqual(pts[1].altitude_m, 220);
  assert.strictEqual(pts[1].category, '3');
  assert.strictEqual(pts[1].altitude_doubtful, false);
  assert.strictEqual(pts[3].altitude_m, 1449);
  assert.strictEqual(pts[3].altitude_doubtful, true);
  // geocodeAs : la position est celle du village, pas de la route
  assert.strictEqual(pts[3].placed, false);
  assert.strictEqual(pts[3].lat, undefined);
  assert.strictEqual(pts[3].at_village, true);
  assert.strictEqual(pts[2].placed, false);
  assert.strictEqual(pts[2].lat, undefined);
  assert.strictEqual(pts[4].placed, true);
});

test('index : seulement les années, avec étapes, points, placés et contrôles', () => {
  assert.deepStrictEqual(ep.editionIndex(FIXTURE), [
    { year: 1965, stages: 3, points: 10, placed: 6, checked: 2, within: 1 },
  ]);
});

test('année invalide ou absente → null', () => {
  for (const y of ['1966', 'abcd', '2022-femmes', '../x', '19650']) assert.strictEqual(ep.editionPage(y, FIXTURE), null);
});

test('kmIsPrinted reconnaît les formules de la curation', () => {
  for (const n of ['aucun km imprimé (mesuré ≈ 3,4)', 'km imprimé illisible (mesuré ≈ 6,4)', 'km peu lisible (129½ ou 129)',
    'km de la graduation : nom posé sur la graduation', 'non placé : km approché (règle 4)', 'aucun km propre : colonne sur la graduation 10']) {
    assert.strictEqual(ep.kmIsPrinted(n), false, n);
  }
  for (const n of ['85 m imprimés ; départ', 'km lu 41,5', '', undefined]) assert.strictEqual(ep.kmIsPrinted(n), true, String(n));
});

test('données réelles : lues sans être réécrites, 1965 publiée', () => {
  const before = crypto.createHash('sha256').update(fs.readFileSync(ep.DATA_FILE)).digest('hex');
  const idx = ep.editionIndex();
  const page = ep.editionPage(1965);
  const after = crypto.createHash('sha256').update(fs.readFileSync(ep.DATA_FILE)).digest('hex');
  assert.strictEqual(after, before);
  assert.ok(idx.some((e) => e.year === 1965));
  assert.ok(page.stages.length >= 20);
  // chaque étape contrôlée porte un écart chiffré
  for (const s of page.stages) if (s.check) assert.ok(Number.isFinite(s.check.delta_pct), s.key);
});

// Trous relevés par la vérification des tests (mutations restées vertes).
test('toutes les formules de km non imprimé, et HC', () => {
  for (const n of ['km interpolé entre les voisins', 'km illisible', 'km imprimé illisible (mesuré ≈ 6,4)', 'km peu lisible']) {
    assert.strictEqual(ep.kmIsPrinted(n), false, n);
  }
  assert.strictEqual(ep.printedCategory('2115 m imprimés ; HC'), 'HC');
  assert.strictEqual(ep.printedCategory('hors catégorie'), 'HC');
});

test('tolérance par défaut 5 %, distance du profil, étape partielle', () => {
  const ED = {
    1970: {
      stages: {
        '1': {
          towns: [{ label: 'A', km: 0, kind: 'ville' }, { label: 'B', km: 100, kind: 'ville' }],
          length_km: 104.5,
          partial: true,
          route_check: { routed_km: 107, profile_km: 100, delta_pct: 7 },
        },
      },
    },
  };
  const s = ep.editionPage(1970, ED).stages[0];
  assert.strictEqual(s.check.tolerance_pct, 5);
  assert.strictEqual(s.check.within, false);
  assert.strictEqual(s.distance_km, 104.5);
  assert.strictEqual(s.partial, true);
});

// Relecture adverse : lien de source https seulement, notes de point non publiées.
test('source_url https seulement ; notes des points non publiées', () => {
  const mk = (u) => ep.editionPage(1971, { 1971: { stages: { '1': { source_url: u, towns: [{ label: 'A', km: 0, kind: 'ville', note: 'détail interne' }] } } } }).stages[0];
  assert.strictEqual(mk('javascript:alert(1)').source_url, null);
  assert.strictEqual(mk('/relatif.jpg').source_url, null);
  assert.strictEqual(mk('http://example.org/a.jpg').source_url, null);
  assert.strictEqual(mk('https://example.org/a.jpg').source_url, 'https://example.org/a.jpg');
  assert.strictEqual(mk('https://example.org/a.jpg').points[0].note, undefined);
});

// Story 41.7 (issue #633) : index des lieux de passage.
test('index des passages : lieux placés regroupés, côte au village et non placés exclus', () => {
  const ED = {
    1965: { stages: {
      '2': { towns: [
        { label: 'A', km: 0, kind: 'ville', lat: 50.00001, lon: 5 },
        { label: 'Côte de B', km: 9, kind: 'côte', lat: 50.1, lon: 5.1, geocodeAs: 'B' },
        { label: 'C', km: 20, kind: 'ville', note: 'aucun km imprimé' },
        { label: 'D', km: 30, kind: 'ville', note: 'km de la graduation', lat: 50.2, lon: 5.2 },
      ] },
      '1a': { towns: [{ label: 'A', km: 140, kind: 'ville', lat: 50.00002, lon: 5 }] },
    } },
    1970: { stages: { '3': { towns: [{ label: 'A', km: 12.5, kind: 'ville', lat: 50, lon: 5 }] } } },
    '2022-femmes': { stages: { '1': { towns: [{ label: 'Z', km: 0, kind: 'ville', lat: 1, lon: 1 }] } } },
  };
  const idx = ep.passagesIndex(ED);
  assert.deepStrictEqual(idx.years, [1965, 1970]);
  assert.strictEqual(idx.stages, 3);
  assert.deepStrictEqual(idx.stage_names, { '1965/1a': 'A → A', '1965/2': 'A → D', '1970/3': 'A → A' });
  assert.deepStrictEqual(idx.places, [
    ['A', 50, 5, 'ville', [[1965, '1a', 140, 1], [1965, '2', 0, 1], [1970, '3', 12.5, 1]]],
    ['D', 50.2, 5.2, 'ville', [[1965, '2', 30, 0]]],
  ]);
});

test('index des passages : même nom à moins de 1 km regroupé, homonymes éloignés séparés', () => {
  const T = (label, lat, lon, km) => ({ label, km, kind: 'ville', lat, lon });
  const idx = ep.passagesIndex({ 1980: { stages: { '1': { towns: [T('Tournai', 50.6057, 3.3878, 0), T('Saint-Gervais', 45.892, 6.7121, 50)] },
    '2': { towns: [T('Tournai', 50.6044, 3.3967, 10), T('Saint-Gervais', 45.2014, 5.4794, 90)] } } } });
  assert.deepStrictEqual(idx.places.map((p) => [p[0], p[4].length]), [['Tournai', 2], ['Saint-Gervais', 1], ['Saint-Gervais', 1]]);
  assert.ok(ep.distKm(50.6057, 3.3878, 50.6044, 3.3967) < ep.MERGE_KM);
});

test('un seul point transcrit : distance inconnue, pas 0 km (#1111)', () => {
  const page = ep.editionPage;
  const point = (label, km) => ({ label, km, lat: null, lon: null, kind: 'ville', note: '' });
  const d = (s) => page(1986, { 1986: { stages: { 1: s } } }).stages[0].distance_km;
  assert.strictEqual(d({ towns: [point('A', 0)] }), null);
  assert.strictEqual(d({ towns: [point('A', 0)], length_km: 4.6 }), 4.6);
  assert.strictEqual(d({ towns: [point('A', 0), point('B', 104.5)] }), 104.5);
  // Données du dépôt : aucune étape publiée à 0 km.
  assert.strictEqual(page(2026).stages.find((s) => s.key === '21').distance_km, null);
  for (const y of [1986, 2026]) assert.ok(page(y).stages.every((s) => s.distance_km !== 0), String(y));
});

test('page à lire : distance inconnue écrite « — » (#1111)', () => {
  const { pageEdition } = require('../pipeline/pagesLisibles');
  const html = pageEdition({ page: ep.editionPage(2026), site: 'https://exemple.test/' });
  assert.match(typeof html === 'string' ? html : html.html, /<strong>Distance du profil :<\/strong> — km/);
  assert.doesNotMatch(typeof html === 'string' ? html : html.html, /Distance du profil :<\/strong> 0 km/);
});

// #1166, 2007/20 : arrivée portée alors que la fin du parcours n'est pas transcrite.
test('finManquante : une arrivée portée ne suffit pas si le parcours s’arrête bien avant', () => {
  const st = (avant, plus = {}, fin = {}) => ({ partial: true, length_km: 146, ...plus, towns: [
    { label: 'A', km: 0, kind: 'ville', lat: 48, lon: 2 },
    { label: 'B', km: avant, kind: 'ville', lat: 48.1, lon: 2 },
    { label: 'Paris', km: 146, kind: 'ville', ...fin },
  ] });
  assert.strictEqual(ep.finManquante(st(74)), true);
  assert.strictEqual(ep.finManquante(st(130)), false);
  // Le circuit final, jamais tracé, ne compte pas comme un manque.
  assert.strictEqual(ep.finManquante(st(74, { circuit_km: 80 })), false);
  assert.strictEqual(ep.finManquante({ ...st(74), partial: false }), false);
  // Arrivée placée : on y est arrivé, quel que soit le trou qui précède.
  assert.strictEqual(ep.finManquante(st(74, {}, { lat: 48.87, lon: 2.3 })), false);
});

test('2007/20 : arrivée dite sur la page, étape toujours tenue pour incomplète', () => {
  const it = ep.readEditions()['2007'].stages['20'];
  assert.strictEqual(ep.editionPage(2007).stages.find((s) => s.key === '20').arrivee, 'Paris Champs-Élysées');
  assert.strictEqual(ep.finManquante(it), true);
  assert.strictEqual(require('../pipeline/recits').stageFacts(2007, '20'), null);
});

// #1166 : la page donne un écart là où la note disait seulement « non contrôlable ».
test('2007/20 et 2022/21 : la note cite l’écart affiché par la page', () => {
  const T = require('../pipeline/traces');
  const trace = require('../frontend/trace.js');
  const F = trace.EFTrace || trace;
  for (const [an, k] of [[2007, '20'], [2022, '21']]) {
    const s = ep.editionPage(an).stages.find((x) => x.key === k);
    const vu = F.ecartAffiche(T.tracesEdition(an).etapes[k], s);
    const pct = `${String(vu.delta_pct).replace('-', '−').replace('.', ',')} %`;
    assert.ok(s.note.includes(`Écart affiché sur la page : ${pct}`), `${an}/${k} : ${pct} attendu`);
  }
});

// #1166 : le Pavé des Gardes se place au sommet de sa route (règle 6), pas à l'arrêt de bus.
test('Pavé des Gardes : un même sommet dans toutes les éditions où la côte est placée', () => {
  const positions = new Set();
  for (const ed of Object.values(ep.readEditions())) {
    for (const st of Object.values(ed.stages)) {
      for (const t of st.towns) if (t.kind === 'côte' && /pav[ée].des.gardes/i.test(t.label) && Number.isFinite(t.lat)) positions.add(`${t.lat},${t.lon}`);
    }
  }
  assert.deepStrictEqual([...positions], ['48.80869,2.2037']);
});
