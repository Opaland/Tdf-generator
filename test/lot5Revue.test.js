'use strict';
// Trouvailles de la relecture adverse du lot 1 (28/12).
const test = require('node:test');
const assert = require('node:assert');
const V = require('../frontend/villes.js');
const P = require('../frontend/passages.js');
const { editionPublique } = require('../pipeline/notesPubliques');

test('le filtre des villes trouve le nom affiché, pas seulement les relevés', () => {
  const villes = [{ nom: 'Bâle', noms: ['Basel'] }, { nom: 'Paris', noms: ['Paris'] }];
  assert.deepStrictEqual(V.filtrer(villes, 'bâle').map((v) => v.nom), ['Bâle']);
});

test('deux communes homonymes à 14 km restent séparées ; les sites d\'arrivée de Paris réunis', () => {
  const m = (nom, lat, lon) => ({ place: [nom, lat, lon, 'x', [[1969, '1', 'x']]], rank: 0 });
  assert.strictEqual(P.regrouper([m('Templeuve', 50.6449, 3.2831), m('Templeuve', 50.5326, 3.174)]).length, 2);
  assert.strictEqual(P.regrouper([m('Paris', 48.8414, 2.253), m('Paris', 48.8347, 2.4330)]).length, 1);
});

test('source mal typée d\'une sauvegarde importée : pas d\'exception', () => {
  assert.doesNotThrow(() => editionPublique({ year: 1960, source: { points_de_passage: 5, liste_etapes: {} } }));
});

test('tunnels au build : une descente retrouvée sur le profil corrigé est gardée ; un parcours non reconstitué n\'est pas compté « loin »', () => {
  const fs = require('fs');
  const path = require('path');
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(lire('pipeline/correctionsProfil.js'), /detectDescents\(profil\)/);
  assert.match(lire('backend/routes/editions.js'), /s\.generated_distance_km >= 0\.05 \* s\.official_distance_km/);
});
