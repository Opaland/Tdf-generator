'use strict';
// Story 33.39 (#1175), règle 27 : une étape tirée de l'itinéraire d'un site
// tiers ne se présente jamais comme un profil officiel.
const { test } = require('node:test');
const assert = require('node:assert');
const EF = require('../frontend/common.js');
const EFEdition = require('../frontend/edition.js');
const EFTrace = require('../frontend/trace.js');
const { nearResultsHtml } = require('../frontend/archives.js');
const ep = require('../pipeline/editionPages');
const { pageEdition, resumeLieu } = require('../pipeline/pagesLisibles');

const URL1 = 'https://memoireducyclisme.fr/eta_tdf_1950_1959/tdf1950_1.html';
const OFFICIEL = /profils? officiels?/i;

test('les années tirées d\'un itinéraire sont celles que la donnée marque', () => {
  const editions = ep.readEditions();
  const annees = Object.keys(editions).filter((y) => Object.values(editions[y].stages).some((s) => s.source_kind === 'itineraire'));
  assert.deepStrictEqual(annees.map(Number), EF.ANNEES_ITINERAIRE);
});

test('la page d\'édition garde l\'origine de chaque étape', () => {
  const page = ep.editionPage(1950, { 1950: { stages: { 1: { source_url: URL1, source_kind: 'itineraire', towns: [{ label: 'A', km: 0, kind: 'ville' }] } } } });
  assert.strictEqual(page.stages[0].source_kind, 'itineraire');
  assert.strictEqual(ep.editionPage(1950).stages.every((s) => s.source_kind === 'itineraire'), true);
  assert.strictEqual('source_kind' in ep.editionPage(1951).stages[0], false);
});

test('page lisible de 1950 : itinéraire d\'un site tiers, jamais « profil officiel »', () => {
  const page = ep.editionPage(1950);
  const { html } = pageEdition({ page, site: 'https://exemple.test', traces: require('../pipeline/traces').tracesEdition(1950) });
  assert.doesNotMatch(html, OFFICIEL);
  assert.match(html, /itinéraire publié par un site tiers/i);
  assert.match(html, /href="https:\/\/memoireducyclisme\.fr\/eta_tdf_1950_1959\/tdf1950_1\.html"/);
  assert.doesNotMatch(html, /Distance du profil|km au profil|Source du profil|Dico du Tour/);
  // Une édition lue sur ses profils garde sa mention.
  assert.match(pageEdition({ page: ep.editionPage(1951), site: 'https://exemple.test' }).html, /profil officiel/);
});

test('détail d\'étape : source, contrôle et référence', () => {
  const s = { source_kind: 'itineraire' };
  assert.match(EFEdition.sourceHtml(URL1, s), /itinéraire publié par un site tiers/);
  assert.doesNotMatch(EFEdition.sourceHtml(URL1, s), /profil\b.*:/);
  assert.match(EFEdition.checkText({ routed_km: 10, profile_km: 10, delta_pct: 0, tolerance_pct: 5, within: true }, s), /à l'itinéraire/);
  assert.match(EFEdition.referenceHtml(1950, '1', 3, s), /site tiers/);
  assert.doesNotMatch(EFEdition.referenceHtml(1950, '1', 3, s), /profil publié/);
  assert.match(EFEdition.referenceHtml(1951, '1', 3, {}), /profil publié/);
});

test('GPX et chiffres du tracé : jamais « profil officiel »', () => {
  const s = { key: '1', source_kind: 'itineraire', depart: 'A', arrivee: 'B', distance_km: 10,
    points: [{ label: 'A', km: 0, kind: 'ville', lat: 48, lon: 2, km_printed: true }, { label: 'B', km: 10, kind: 'ville', lat: 48.05, lon: 2.05, km_printed: true }] };
  const page = ep.editionPage(1950);
  const t = require('../pipeline/traces').tracesEdition(1950);
  const e = page.stages[0];
  for (const texte of [EFTrace.gpx(1950, e, t.etapes['1'], t.pas_alt_m), EFTrace.chiffresTexte(t.etapes['1'], t.pas_alt_m, e), EFTrace.legendeParties(t.etapes['1'], e).resume, EFTrace.legendeParties(t.etapes['1'], e).limites]) {
    assert.doesNotMatch(texte, OFFICIEL);
    assert.doesNotMatch(texte, /(du|au) profil/);
  }
  assert.match(EFTrace.gpx(1950, e, t.etapes['1'], t.pas_alt_m), /itinéraire publié par un site tiers/);
  assert.ok(s);
});

test('recherche par lieu : le lien dit d\'où vient l\'étape', () => {
  const html = nearResultsHtml({ place: { label: 'x', lat: 0, lon: 0 }, radiusKm: 5,
    coverage: { trackedStages: 0, waypointStages: 0, itineraryStages: 1, curatedStages: 0 },
    results: [{ year: 1950, stage: '1', category: 'hommes', distanceM: 10, basis: 'itinerary-point', nearestLabel: 'A', sourceUrl: URL1, sourceKind: 'itineraire' }] });
  assert.match(html, />itinéraire publié par un site tiers<\/a>/);
  assert.doesNotMatch(html, OFFICIEL);
});

test('page d\'un lieu : le compte dit l\'origine selon les années', () => {
  assert.doesNotMatch(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1]]]), OFFICIEL);
  assert.match(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1]]]), /itinéraire publié par un site tiers/);
  assert.match(resumeLieu(['A', 0, 0, 'ville', [[1950, '1', 3, 1], [1951, '1', 3, 1]]]), /profil officiel.*site tiers/);
  assert.doesNotMatch(resumeLieu(['A', 0, 0, 'ville', [[1951, '1', 3, 1]]]), /site tiers/);
});

test('textes d\'ensemble : ils nomment l\'exception', () => {
  const textes = [
    ...EF.GLOSSAIRE.filter((g) => ['sources', 'itineraire', 'approx', 'categorie-imprimee', 'ecart'].includes(g.id)).map((g) => g.def),
    require('../pipeline/outilsTour').SOURCE,
  ];
  for (const x of textes.filter((v) => OFFICIEL.test(v))) assert.match(x, /site tiers/);
  assert.match(EF.GLOSSAIRE.find((g) => g.id === 'sources').def, /site tiers/);
});
