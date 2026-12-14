'use strict';
// Carnet de route, partie 1 sans LLM (story 41.11t, issue #685).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EFCarnet = require('../frontend/carnet.js');

// Tracé nord-sud : un échantillon tous les 1 km (0,009° de latitude ≈ 1 km).
function fiche({ eles, waypoints = [], climbs = [] }) {
  return {
    samples: eles.map((e, i) => ({ dist_m: i * 1000, lat: 45 + i * 0.009, lon: 6, ele_smooth_m: e, ele_raw_m: e })),
    waypoints,
    climbs,
  };
}
const pt = (i, extra) => ({ lat: 45 + i * 0.009, lon: 6, ...extra });

test('découpe au sommet de chaque côte, du départ à l\'arrivée', () => {
  const f = fiche({
    eles: [100, 200, 300, 250, 150, 400, 500, 300, 100],
    waypoints: [pt(0, { label: 'Aville', kind: 'start' }), pt(4, { label: 'Bourg', kind: 'via' }), pt(8, { label: 'Cité', kind: 'finish' })],
    climbs: [
      { name: 'Côte de A', category: '4', start_km: 0, end_km: 2, length_km: 2, avg_gradient: 10, max_gradient: 12 },
      { name: 'Col de B', category: '3', start_km: 4, end_km: 6, length_km: 2, avg_gradient: 8.8, max_gradient: 11 },
    ],
  });
  const t = EFCarnet.troncons(f);
  assert.deepStrictEqual(t.map((x) => [x.de, x.a, x.km_debut, x.km_fin]), [
    ['Aville', 'Côte de A', 0, 2], ['Côte de A', 'Col de B', 2, 6], ['Col de B', 'Cité', 6, 8],
  ]);
  assert.deepStrictEqual([t[0].dplus_m, t[0].dmoins_m], [200, 0]);
  assert.deepStrictEqual([t[1].dplus_m, t[1].dmoins_m], [350, 150]);
  assert.deepStrictEqual([t[2].dplus_m, t[2].dmoins_m], [0, 400]);
  assert.strictEqual(t[1].cote.nom, 'Col de B');
  assert.strictEqual(t[1].cote.pente_moy, 8.8);
  assert.strictEqual(t[2].cote, null);
  assert.deepStrictEqual(t[1].villes, ['Bourg']);
  assert.deepStrictEqual(t[0].villes, []);
});

test('une altitude absente n\'est jamais comptée 0 (CLAUDE.md règle 10)', () => {
  const t = EFCarnet.troncons(fiche({ eles: [500, 510, null, 520] }));
  // 500 → 510 seulement : compter null comme 0 donnerait +530 / −510.
  assert.deepStrictEqual([t[0].dplus_m, t[0].dmoins_m], [10, 0]);
  const vide = EFCarnet.troncons(fiche({ eles: [null, null, null] }));
  assert.deepStrictEqual([vide[0].dplus_m, vide[0].dmoins_m], [null, null]);
});

test('un point de passage à plus de 2 km du tracé n\'est pas une ville traversée', () => {
  const f = fiche({
    eles: [100, 100, 100, 100],
    waypoints: [pt(1, { label: 'Près', kind: 'via' }), { lat: 45.018, lon: 6.05, label: 'Loin', kind: 'via' }],
  });
  assert.deepStrictEqual(EFCarnet.troncons(f)[0].villes, ['Près']);
});

test('les points de passage se projettent dans l\'ordre, jamais en arrière', () => {
  // Aller et retour sur la même route : « Pont », traversé au retour, doit
  // être projeté après « Haut », pas sur l'aller.
  const lats = [45, 45.009, 45.018, 45.009, 45];
  const samples = lats.map((lat, i) => ({ dist_m: i * 1000, lat, lon: 6, ele_smooth_m: 100 }));
  const p = EFCarnet.projeter([{ lat: 45.018, lon: 6, label: 'Haut', kind: 'via' }, { lat: 45.009, lon: 6, label: 'Pont', kind: 'via' }], samples);
  assert.deepStrictEqual(p.map((x) => [x.label, x.km]), [['Haut', 2], ['Pont', 3]]);
});

test('sans échantillons, aucun carnet', () => {
  assert.deepStrictEqual(EFCarnet.troncons({ samples: [], waypoints: [], climbs: [] }), []);
  assert.deepStrictEqual(EFCarnet.troncons(null), []);
});

test('une côte au-delà de l\'arrivée ou sans sommet ne coupe pas l\'étape', () => {
  const f = fiche({ eles: [100, 200, 300], climbs: [{ name: 'X', start_km: 8, end_km: 9 }, { name: 'Y', start_km: 0, end_km: null }] });
  assert.strictEqual(EFCarnet.troncons(f).length, 1);
});

test('étape en boucle : le départ se projette au début, pas sur l\'arrivée', () => {
  // Départ et arrivée au même point ; le tracé fait 4 km vers le nord et revient.
  // Le dernier échantillon est un peu plus près du départ imprimé que le premier.
  const lats = [45.0003, 45.009, 45.018, 45.027, 45.036, 45.027, 45.018, 45.009, 45];
  const samples = lats.map((lat, i) => ({ dist_m: i * 1000, lat, lon: 6, ele_smooth_m: 100 }));
  const t = EFCarnet.troncons({ samples, climbs: [], waypoints: [
    { lat: 45, lon: 6, label: 'Aix', kind: 'start' }, { lat: 45.036, lon: 6, label: 'Nord', kind: 'via' }, { lat: 45, lon: 6, label: 'Aix', kind: 'finish' },
  ] });
  assert.deepStrictEqual(t[0].villes, ['Nord']);
});

test('une montée finale reste attachée à l\'arrivée, sans tronçon de 0 km', () => {
  for (const endKm of [3.04, 2.96]) {
    const t = EFCarnet.troncons(fiche({ eles: [100, 200, 300, 400], climbs: [{ name: 'Station', category: '1', start_km: 1, end_km: endKm, avg_gradient: 10 }] }));
    assert.strictEqual(t.length, 1, `end_km ${endKm}`);
    assert.strictEqual(t[0].cote.nom, 'Station');
  }
});

test('le dénivelé d\'une paire n\'est compté que dans un seul tronçon', () => {
  // Échantillons tous les 1 km, sommet de côte à 1,5 km (entre deux échantillons).
  const t = EFCarnet.troncons(fiche({ eles: [100, 200, 260, 300, 300], climbs: [{ name: 'C', start_km: 0, end_km: 1.5 }] }));
  const total = t.reduce((n, x) => n + x.dplus_m, 0);
  assert.strictEqual(total, 200);
});

test('un saut du tracé (zone retirée) ne compte ni distance de dénivelé ni départ à 0', () => {
  const samples = [{ dist_m: 1400, lat: 45, lon: 6, ele_smooth_m: 100 }, { dist_m: 2400, lat: 45.009, lon: 6, ele_smooth_m: 110 },
    { dist_m: 6400, lat: 45.045, lon: 6, ele_smooth_m: 900 }, { dist_m: 7400, lat: 45.054, lon: 6, ele_smooth_m: 905 }];
  const t = EFCarnet.troncons({ samples, waypoints: [], climbs: [] });
  assert.strictEqual(t[0].km_debut, 1.4);
  assert.deepStrictEqual([t[0].dplus_m, t[0].dmoins_m], [15, 0]);
});

test('un col n\'est pas une ville traversée ; deux sommets au même km ne font qu\'une borne ; un sommet au départ n\'en est pas une', () => {
  const t = EFCarnet.troncons(fiche({
    eles: [100, 200, 300, 200, 100],
    waypoints: [pt(1, { label: 'Col X', kind: 'col' }), pt(3, { label: 'Ville', kind: 'via' })],
    climbs: [{ name: 'A', start_km: 0, end_km: 2 }, { name: 'B', start_km: 1, end_km: 2 }, { name: 'Z', start_km: 0, end_km: 0 }],
  }));
  assert.deepStrictEqual(t.map((x) => x.a), ['A', 'Arrivée']);
  assert.deepStrictEqual(t.flatMap((x) => x.villes), ['Ville']);
});

test('une ville projetée sur une borne reste listée, dans le tronçon qui en part', () => {
  const t = EFCarnet.troncons(fiche({ eles: [100, 200, 300, 200, 100], waypoints: [pt(2, { label: 'Sommet-Village', kind: 'via' })], climbs: [{ name: 'C', start_km: 0, end_km: 2 }] }));
  assert.deepStrictEqual(t.map((x) => x.villes), [[], ['Sommet-Village']]);
});

test('une côte sur un segment approximé n\'affiche pas sa pente maximale', () => {
  const f = fiche({ eles: [100, 200, 300, 200], climbs: [{ name: 'C', start_km: 0, end_km: 2, max_gradient: 14 }] });
  f.track = { approx_segments: [{ fromM: 500, toM: 1500, reason: 'col contourné' }] };
  const c = EFCarnet.troncons(f)[0].cote;
  assert.strictEqual(c.pente_max, null);
  assert.strictEqual(c.segment_approxime, true);
});

test('l\'avertissement « reconstitué » ne vise que les étapes historiques', () => {
  assert.strictEqual(EFCarnet.estReconstitution({ stage: { official_distance_km: 200 }, track: { router: 'brouter' } }), true);
  assert.strictEqual(EFCarnet.estReconstitution({ stage: { official_distance_km: 200 }, track: { router: 'trace' } }), false);
  assert.strictEqual(EFCarnet.estReconstitution({ stage: { official_distance_km: null }, track: {} }), false);
});

test('un point de passage nul ou un échantillon nul ne fait pas planter le carnet', () => {
  const f = fiche({ eles: [100, 200, 300] });
  f.waypoints = [null, { lat: 'x' }];
  f.samples.push(null);
  assert.strictEqual(EFCarnet.troncons(f).length, 1);
});

// DOM minimal : interdit innerHTML pour prouver le rendu en textContent.
function fakeDoc() {
  const doc = {
    createElement(tag) {
      const el = {
        tag, children: [], attrs: {}, ownerDocument: doc, textContent: '',
        appendChild(c) { this.children.push(c); return c; },
        setAttribute(k, v) { this.attrs[k] = v; },
      };
      Object.defineProperty(el, 'innerHTML', { set() { throw new Error('innerHTML interdit'); } });
      return el;
    },
  };
  return doc;
}
const textes = (el) => [el.textContent, ...el.children.flatMap(textes)];

test('rendu en textContent, avec l\'avertissement', () => {
  const doc = fakeDoc();
  const box = doc.createElement('div');
  const f = fiche({
    eles: [100, 200, 300],
    waypoints: [pt(0, { label: '<img src=x onerror=alert(1)>', kind: 'start' }), pt(1, { label: 'Ville & Cie', kind: 'via' })],
  });
  EFCarnet.render(box, EFCarnet.troncons(f), (v) => String(v).replace('.', ','));
  const tout = textes(box).join('\n');
  assert.ok(tout.includes(EFCarnet.AVERTISSEMENT));
  const box2 = doc.createElement('div');
  EFCarnet.render(box2, EFCarnet.troncons(f), String, { reconstitution: false });
  assert.ok(textes(box2).join('\n').includes(EFCarnet.AVERTISSEMENT_TRACE));
  assert.ok(!textes(box2).join('\n').includes('reconstitué'));
  assert.ok(tout.includes('<img src=x onerror=alert(1)> → Arrivée'));
  assert.ok(tout.includes('Ville & Cie'));
  assert.ok(tout.includes('+200 m / −0 m'));
});

test('la fiche d\'étape charge carnet.js et le site public le publie', () => {
  const html = fs.readFileSync(path.join(__dirname, '../frontend/stage.html'), 'utf8');
  assert.match(html, /<section id="carnet-section" hidden/);
  assert.ok(html.indexOf('/carnet.js') > -1 && html.indexOf('/carnet.js') < html.indexOf('/stage.js'));
  const build = fs.readFileSync(path.join(__dirname, '../scripts/build-site.js'), 'utf8');
  const np = build.match(/NOT_PUBLISHED = new Set\(\[([\s\S]*?)\]\)/)[1];
  assert.ok(!np.includes('carnet.js'));
});
