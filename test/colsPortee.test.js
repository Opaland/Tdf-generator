'use strict';
// Un passage sans position ne rejoint la fiche de son nom que si l'étape
// passe à sa portée (issue #930, story 46.9) : la « côte de la Citadelle »
// de Bayonne rejoignait la fiche de Namur, à 900 km.
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');

const VIDE = { memes: [], distincts: [] };
const ville = (label, km, lat, lon) => ({ label, km, kind: 'ville', lat, lon });
const cote = (label, km, extra = {}) => ({ label, km, kind: 'côte', ...extra });
const etape = (year, towns) => ({ [year]: { stages: { 1: { towns } } } });
// Namur : la fiche placée.
const NAMUR = etape(1989, [ville('Liège', 0, 50.633, 5.567), cote('Côte de la Citadelle', 59.5, { lat: 50.4593, lon: 4.8614 }), ville('Wavre', 90, 50.717, 4.612)]);
const fiches = (ed) => ep.colsIndex(ed, VIDE).cols.map((c) => [c.id, c.passages.map((p) => p.year)]);

test('hors de portée : le passage non placé forme sa fiche, la fiche placée garde son adresse', () => {
  const ed = { ...NAMUR, ...etape(1964, [ville('Bayonne', 0, 43.4945, -1.4737), cote('Côte de la Citadelle', 1.5), ville('Tarnos', 5.5, 43.5406, -1.4613)]) };
  assert.deepStrictEqual(fiches(ed), [['cote-citadelle-sans-position', [1964]], ['cote-citadelle', [1989]]]);
});

test('à portée d’un voisin placé : le passage non placé rejoint la fiche', () => {
  const ed = { ...NAMUR, ...etape(2012, [ville('Liège', 0, 50.633, 5.567), cote('Côte de la Citadelle', 60), ville('Namur', 62, 50.4669, 4.8675)]) };
  assert.deepStrictEqual(fiches(ed), [['cote-citadelle', [1989, 2012]]]);
});

test('la portée suit l’écart de km : un voisin à 60 km à vol d’oiseau convient s’il est à 50 km de route', () => {
  // Liège est à ~53 km de la citadelle : 50 km d'écart + 25 de marge.
  const pres = { ...NAMUR, ...etape(2012, [ville('Liège', 0, 50.633, 5.567), cote('Côte de la Citadelle', 50)]) };
  assert.deepStrictEqual(fiches(pres), [['cote-citadelle', [1989, 2012]]]);
  // Le même voisin, à 5 km de route seulement : la côte ne peut pas être à Namur.
  const loin = { ...NAMUR, ...etape(2012, [ville('Liège', 0, 50.633, 5.567), cote('Côte de la Citadelle', 5)]) };
  assert.deepStrictEqual(fiches(loin), [['cote-citadelle', [1989]], ['cote-citadelle-sans-position', [2012]]]);
});

test('sans km : portée fixe de 60 km', () => {
  const sansKm = (lat, lon) => ({ ...NAMUR, ...etape(2012, [{ label: 'Voisin', kind: 'ville', lat, lon }, cote('Côte de la Citadelle', 30)]) });
  // Liège, à ~53 km : dans la portée, alors que l'écart de km manque.
  assert.deepStrictEqual(fiches(sansKm(50.633, 5.567)), [['cote-citadelle', [1989, 2012]]]);
  // Maastricht, à ~75 km : hors de portée.
  assert.deepStrictEqual(fiches(sansKm(50.8514, 5.691)), [['cote-citadelle', [1989]], ['cote-citadelle-sans-position', [2012]]]);
});

test('le voisin placé suivant suffit quand le précédent est loin', () => {
  const ed = { ...NAMUR, ...etape(2012, [ville('Bayonne', 0, 43.4945, -1.4737), cote('Côte de la Citadelle', 60), ville('Namur', 62, 50.4669, 4.8675)]) };
  assert.deepStrictEqual(fiches(ed), [['cote-citadelle', [1989, 2012]]]);
});

test('une arrivée non placée rejoint encore la seule fiche placée du nom', () => {
  const col = (label, km, extra = {}) => ({ label, km, kind: 'col', ...extra });
  const ed = {
    1990: { stages: {
      1: { towns: [ville('A', 0, 45, 6), col('Col X', 20, { lat: 45.1, lon: 6.1 })] },
      2: { towns: [ville('Bayonne', 0, 43.4945, -1.4737), col('Col X', 5), ville('Tarnos', 9, 43.5406, -1.4613)] },
    } },
    1995: { stages: { 3: { towns: [ville('A', 0, 45, 6), { label: 'Col X', km: 30, kind: 'lieu-dit' }] } } },
  };
  const cols = ep.colsIndex(ed, VIDE).cols;
  assert.deepStrictEqual(cols.map((c) => [c.id, (c.arrivees || []).map((a) => a.year)]), [['col-x', [1995]], ['col-x-sans-position', []]]);
});

test('étape sans aucun point placé : rien ne permet de trancher, le nom décide', () => {
  const ed = { ...NAMUR, ...etape(1950, [{ label: 'Quelque part', km: 0, kind: 'ville' }, cote('Côte de la Citadelle', 12)]) };
  assert.deepStrictEqual(fiches(ed), [['cote-citadelle', [1950, 1989]]]);
});

test('données réelles : la fiche de Namur n’a plus le passage de Bayonne, et aucune adresse ne disparaît', () => {
  const cols = ep.colsIndex(ep.readEditions()).cols;
  const par = new Map(cols.map((c) => [c.id, c]));
  assert.ok(!par.get('cote-citadelle').passages.some((p) => p.year === 1964));
  assert.deepStrictEqual(par.get('cote-citadelle-sans-position').passages.map((p) => [p.year, p.stage]), [[1964, '18']]);
  // Fiches dont un passage a été détaché : elles gardent leur identifiant nu.
  for (const id of ['cote-chatillon', 'cote-madeleine', 'cote-forges', 'col-croix-homme-mort', 'cote-escargot']) assert.ok(par.has(id), id);
});
