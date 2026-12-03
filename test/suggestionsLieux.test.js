'use strict';
// Issue #711 : suggestions de lieux distinguables dans l'éditeur. Réponses
// réelles de la Géoplateforme (geocodage/search, index address,poi,
// relevées le 03/12/2026) : « Laruns » et « Pau » ×3 sans département ni
// type ; la POI « commune » de Laruns est le centre du territoire communal
// (42,8957 / −0,4161, vers Gabas : une arrivée placée à 1200 m).
const { test } = require('node:test');
const assert = require('node:assert');
const { suggestionsGeopf } = require('../pipeline/geocode');
const { departementTexte, codeDepartement, DEPARTEMENTS } = require('../pipeline/departements');

const fixture = (n) => require(`./fixtures/geopf-suggest-${n}.json`).features;

test('Laruns : le village (bourg) en premier, pas le centre de la commune', () => {
  const s = suggestionsGeopf(fixture('laruns'));
  assert.strictEqual(s[0].nom, 'Laruns');
  assert.strictEqual(s[0].type, 'commune (bourg)');
  assert.ok(Math.abs(s[0].lat - 42.986) < 0.01 && Math.abs(s[0].lon - -0.422) < 0.01, `${s[0].lat}, ${s[0].lon}`);
  // Une seule suggestion pour la commune de Laruns (64320), plus le lieu-dit
  // homonyme de Berrogain-Laruns, autre commune : pas fusionné.
  assert.deepStrictEqual(s.filter((x) => x.nom === 'Laruns').map((x) => x.type), ['commune (bourg)', 'lieu-dit']);
  assert.ok(!s.some((x) => Math.abs(x.lat - 42.8957) < 0.001), 'centre du territoire communal encore proposé');
});

test('Pau : le bourg en premier, chaque homonyme avec sa commune et son département', () => {
  const s = suggestionsGeopf(fixture('pau'));
  assert.strictEqual(s[0].texte, 'Pau — Pyrénées-Atlantiques (64) · commune (bourg)');
  assert.ok(s.some((x) => x.texte === "Pau — Saint-Pierre-d'Albigny, Savoie (73) · lieu-dit"));
  // Libellé enregistré sur le point : inchangé (adresse complète).
  assert.ok(s.some((x) => x.label === 'Pau 33360 Cénac' && x.type === 'rue'));
});

test('chaque suggestion : département et type, aucun libellé en double', () => {
  for (const n of ['laruns', 'pau', 'tourmalet']) {
    const s = suggestionsGeopf(fixture(n));
    assert.ok(s.length >= 3 && s.length <= 6, n);
    for (const x of s) {
      assert.match(x.detail, /\((\d\d\d?|2[AB])\)$/, `${n} : département absent dans « ${x.texte} »`);
      assert.ok(x.type && x.texte.endsWith(`· ${x.type}`), x.texte);
    }
    assert.strictEqual(new Set(s.map((x) => x.texte)).size, s.length, `${n} : libellés en double`);
  }
});

test('cols et sommets : type et nature du point', () => {
  const s = suggestionsGeopf(fixture('tourmalet'));
  assert.strictEqual(s[0].texte, 'Col du Tourmalet — Bagnères-de-Bigorre, Hautes-Pyrénées (65) · col');
  assert.strictEqual(s[0].kind, 'col');
});

test('homonymes parfaits : coordonnées ajoutées pour les distinguer', () => {
  const f = (lon, lat) => ({ geometry: { coordinates: [lon, lat] }, properties: { _type: 'poi', name: ['Le Moulin'], city: ['Ici'], citycode: ['01001'], category: ['moulin'] } });
  const s = suggestionsGeopf([f(5, 46), f(5.1, 46.1)]);
  assert.strictEqual(s.length, 2);
  assert.notStrictEqual(s[0].texte, s[1].texte);
  assert.match(s[1].texte, /\(46\.100, 5\.100\)$/);
});

test('entrées illisibles ignorées, nom en tableau (POI) lu', () => {
  assert.deepStrictEqual(suggestionsGeopf([{ properties: { name: ['X'] } }, { geometry: { coordinates: [null, 1] }, properties: { name: 'Y' } }]), []);
  const s = suggestionsGeopf([{ geometry: { coordinates: [6, 45] }, properties: { _type: 'poi', name: ['Col de la Croix de Fer'], city: ['Saint-Sorlin-d\'Arves'], citycode: ['73232'], category: ['col'] } }]);
  assert.strictEqual(s[0].label, 'Col de la Croix de Fer');
  assert.strictEqual(s[0].detail, "Saint-Sorlin-d'Arves, Savoie (73)");
});

test('départements : 101 et 6 collectivités, code tiré du code commune', () => {
  assert.strictEqual(Object.keys(DEPARTEMENTS).length, 107);
  assert.strictEqual(departementTexte('64320'), 'Pyrénées-Atlantiques (64)');
  assert.strictEqual(departementTexte('2B033'), 'Haute-Corse (2B)');
  assert.strictEqual(codeDepartement('97411'), '974');
  assert.strictEqual(departementTexte('abc'), null);
  assert.strictEqual(departementTexte(''), null);
});

// Relecture adverse #711.
const poi = (name, citycode, cats, lon = 5, lat = 45, city) => ({ geometry: { coordinates: [lon, lat] }, properties: { _type: 'poi', name: [name], city: city ? [city] : undefined, citycode: [citycode], category: cats } });

test('catégorie IGN avant le nom : un office de tourisme n’est pas un col', () => {
  const s = suggestionsGeopf([poi("Alpe d'Huez Tourisme", '38191', ['office de tourisme', "zone d'activité ou d'intérêt"], 6.07, 45.09, 'Huez')]);
  assert.strictEqual(s[0].type, 'office de tourisme');
  assert.strictEqual(s[0].kind, 'via');
  const col = suggestionsGeopf([poi('Col du Galibier', '05164', ['col', 'élément topographique ou forestier'], 6.4, 45.06, 'Le Monêtier-les-Bains')]);
  assert.deepStrictEqual([col[0].type, col[0].kind], ['col', 'col']);
  const sommet = suggestionsGeopf([poi('Pic du Tourmalet', '65427', ['sommet'], 0.14, 42.92, 'Sers')]);
  assert.deepStrictEqual([sommet[0].type, sommet[0].kind], ['sommet', 'col']);
});

test('« administratif » n’est pas un type : catégorie suivante', () => {
  const s = suggestionsGeopf([poi('Paris 15e Arrondissement', '75115', ['administratif', 'arrondissement municipal'], 2.29, 48.84, 'Paris')]);
  assert.strictEqual(s[0].type, 'arrondissement municipal');
});

test('outre-mer : collectivités aussi', () => {
  assert.strictEqual(departementTexte('98818'), 'Nouvelle-Calédonie (988)');
  assert.strictEqual(departementTexte('97502'), 'Saint-Pierre-et-Miquelon (975)');
  const s = suggestionsGeopf([poi('Nouméa', '98818', ['administratif', 'commune'], 166.45, -22.27)]);
  assert.strictEqual(s[0].texte, 'Nouméa — Nouvelle-Calédonie (988) · commune');
});

test('homonymes de deux communes : jamais fusionnés', () => {
  const s = suggestionsGeopf([poi('Saint-Denis', '93066', ['administratif', 'commune'], 2.36, 48.94), poi('Saint-Denis', '97411', ['administratif', 'commune'], 55.45, -20.88)]);
  assert.deepStrictEqual(s.map((x) => x.detail), ['Seine-Saint-Denis (93)', 'La Réunion (974)']);
});
