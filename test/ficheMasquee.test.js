'use strict';
// Fiche publiée d'une trace masquée : relief 3D sans mur à travers la zone, et
// fiche lisible quand le réglage des zones est illisible (aucune coordonnée).
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const EFProfile = require('../frontend/profile.js');

const profil = Array.from({ length: 11 }, (_, i) => ({ d: i * 100, e: 300 + i * 10, lat: 45 + i * 0.001, lon: 6 }));

test('relief 3D : ni mur ni ligne de sol ou de crête à travers un trou', () => {
  // Comme une fiche masquée : l'échantillon de la zone est retiré.
  const masque = profil.filter((p) => p.d !== 500);
  const svg = (trous) => EFProfile.renderRibbon3D({ profile: masque, trous }, {});
  const murs = (s) => (s.match(/ Z" fill=/g) || []).length;
  const traits = (s) => [...s.matchAll(/<path d="([^"]*)" fill="none"/g)].map((m) => (m[1].match(/M /g) || []).length);
  assert.strictEqual(murs(svg()), 9);
  assert.deepStrictEqual(traits(svg()), [1, 1]);
  const coupe = svg([[400, 600]]);
  assert.strictEqual(murs(coupe), 8, 'la tranche qui enjambe le trou est retirée');
  assert.deepStrictEqual(traits(coupe), [2, 2], 'sol et crête interrompus');
});

/** Élément minimal : tout sous-élément est créé à la demande. */
function element() {
  const sous = {};
  const e = {
    style: {}, dataset: {}, value: '1', innerHTML: '', textContent: '', clientWidth: 800,
    classList: { toggle(c, on) { if (on) e.masque.add(c); else e.masque.delete(c); }, add() {}, remove() {} },
    masque: new Set(),
    addEventListener() {}, appendChild() {}, setAttribute() {}, after() {}, remove() {}, hasAttribute: () => false, getAttribute: () => null, removeAttribute() {},
    querySelector: (s) => (sous[s] ||= element()), querySelectorAll: () => [],
  };
  return e;
}

/** Rend une fiche publiée dans un faux DOM ; renvoie l'accès aux éléments. */
async function rendre(extra) {
  const els = {};
  const el = (id) => (els[id] ||= element());
  const full = {
    stage: { id: 1, name: 'Trace', state: 'done', generated_distance_km: 11, total_ascent_m: 0, checks: { items: [] } },
    edition: null, waypoints: [], samples: [], climbs: [], descents: [], kmAnalysis: [], fauxPlats: [], confidence: [], extremites: [],
    track: { router: 'trace', distance_m: 11000, approx_segments: [], geojson: { geometry: { coordinates: [] } } },
    privacyMasked: true, ...extra,
  };
  global.window = { EF_STATIC: true, addEventListener() {} };
  global.location = { search: '?id=1' };
  global.document = { getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: element, addEventListener() {} };
  global.L = { map: () => assert.fail('aucune carte sans coordonnées') };
  global.EFProfile = EFProfile;
  global.EF = Object.assign(Object.create(EF), {
    api: async (a) => { if (a === '/api/stages/1') return full; throw new Error('non servi'); },
    aide: () => '', brancherAides() {}, labelCells() {}, sortableHeaders() {},
  });
  delete require.cache[require.resolve('../frontend/stage.js')];
  await require('../frontend/stage.js').poll();
  return el;
}

test('fiche d\'une trace sans aucune coordonnée : pas de carte, le reste s\'affiche', async () => {
  const el = await rendre({ privacyUnreadable: true });
  assert.strictEqual(el('map').style.display, 'none');
  assert.strictEqual(el('exp-json').href, 'data/stage-1.json');
  assert.strictEqual(el('btn-compare').href, '/compare.html?a=1');
  // Ce qui dépend du tracé est masqué, et la fiche dit pourquoi.
  assert.match(el('st-reconstruction').innerHTML, /zones de confidentialité/);
});

test('fiche d\'une trace entièrement masquée : bornes, côtes, profil et km par km retirés', async () => {
  const el = await rendre({ privacyUnreadable: true });
  assert.ok(el('fiche').masque.has('sans-parcours'));
});

test('fiche d\'une trace dont les côtes sont masquées : pas « aucune côte détectée » sans réserve', async () => {
  const el = await rendre({ samples: [], track: { router: 'trace', distance_m: 11000, approx_segments: [], geojson: { geometry: { coordinates: [] } } } });
  assert.match(el('climbs').innerHTML, /zone de confidentialité/);
});

test('sortie masquée sans côte : le message ne laisse pas croire qu’il y en avait', async () => {
  const el = await rendre({ samples: [], track: { router: 'trace', distance_m: 11000, approx_segments: [], geojson: { geometry: { coordinates: [] } } } });
  assert.doesNotMatch(el('climbs').innerHTML, /celles qui touchent|sont retirées/);
});

test('vue 3D : les trous de la trace publiée arrivent au relief (toPayload)', () => {
  global.EF = Object.assign(Object.create(EF), { qs: () => null });
  global.EFProfile = EFProfile;
  delete require.cache[require.resolve('../frontend/stage.js')];
  const { toPayload } = require('../frontend/stage.js');
  const full = { stage: {}, waypoints: [], climbs: [], kmAnalysis: [], samples: [], track: { trous: [[400, 600]] } };
  assert.deepStrictEqual(toPayload(full).trous, [[400, 600]]);
});

test('profil 2D : aucune droite à travers un trou, et le tableau km par km le dit (#1166)', async () => {
  const masque = profil.filter((p) => p.d !== 500);
  const traits = (trous) => {
    const svg = EFProfile.renderProfileSVG({ profile: masque, trous }, {});
    return [...svg.matchAll(/<path d="([^"]*)" fill="none" stroke="#7a5c2e"/g)].map((m) => m[1]);
  };
  assert.strictEqual(traits().length, 1);
  const coupe = traits([[400, 600]]);
  assert.strictEqual(coupe.length, 2, 'silhouette coupée au trou');
  assert.ok(coupe.every((d) => d.startsWith('M ')));
  const el = await rendre();
  assert.strictEqual(el('km-masques').style.display, '');
  const sans = await rendre({ privacyMasked: false });
  assert.strictEqual(sans('km-masques').style.display, 'none');
});

test('export HTML d’une trace masquée : la charge du profil porte les trous (#1166)', () => {
  const { stagePayload } = require('../backend/exports');
  const samples = profil.filter((p) => p.d !== 500).map((p) => ({ dist_m: p.d, ele_smooth_m: p.e, ele_raw_m: p.e, lat: p.lat, lon: p.lon }));
  const full = { stage: { id: 1 }, waypoints: [], track: null, samples, climbs: [], kmAnalysis: [] };
  assert.deepStrictEqual(stagePayload({ ...full, privacyMasked: true }).trous, [[400, 600]]);
  assert.strictEqual(stagePayload(full).trous, undefined);
});
