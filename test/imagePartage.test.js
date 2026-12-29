'use strict';
// Image de partage (issue #1086) : l'image existe, a la taille annoncée, et
// les trois gabarits portent les mêmes balises.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { CHEMIN, LARGEUR, HAUTEUR, balisesImage } = require('../pipeline/imagePartage');
const { villesEtapes, svgVignette } = require('../scripts/vignette-partage');

test('le fichier annoncé est un PNG de la taille annoncée', () => {
  const png = fs.readFileSync(path.join(__dirname, '..', 'frontend', CHEMIN));
  assert.strictEqual(png.toString('latin1', 1, 4), 'PNG');
  assert.strictEqual(png.readUInt32BE(16), LARGEUR);
  assert.strictEqual(png.readUInt32BE(20), HAUTEUR);
  assert.ok(png.length < 300 * 1024, `image trop lourde : ${png.length} octets`);
});

test('les trois gabarits portent les balises de l’image, une seule fois', () => {
  const site = 'https://exemple.test/site/';
  const attendu = balisesImage(site).join('\n');
  assert.match(attendu, /content="https:\/\/exemple\.test\/site\/icons\/partage\.png"/);
  assert.match(attendu, /summary_large_image/);
  const { completerEnTete } = require('../pipeline/enTetes');
  const { pagePartage } = require('../pipeline/partage');
  const { pageIndex } = require('../pipeline/pagesLisibles');
  const pages = {
    enTetes: completerEnTete('<html><head><title>T</title></head></html>', 'archives.html', site),
    partage: pagePartage({ site, chemin: 'partage/x.html', titre: 'T', description: 'D', cible: 'x.html', lien: 'L' }),
    lisible: pageIndex({ editions: [], cols: [], site }).html,
  };
  for (const [nom, html] of Object.entries(pages)) {
    assert.ok(html.includes(attendu), nom);
    assert.strictEqual(html.match(/property="og:image"/g).length, 1, nom);
  }
});

test('villes de l’image : douteuses, tirées d’un profil et Tour Femmes écartés, accueils comptés, étranger hors cadre omis', () => {
  const v = (lat, lon, confidence = 'ok') => ({ lat, lon, confidence });
  const villes = villesEtapes({ editions: {
    2000: { category: 'hommes', stages: [{ start: v(48, 2), finish: v(48, 2) }, { start: v(45, 1, 'douteux'), finish: v(41, 15) }, { start: { ...v(46, 2), note: 'position lue sur le profil du Dico du Tour' }, finish: v(48, 2) }] },
    '2022f': { category: 'femmes', stages: [{ start: v(47, 3), finish: v(47, 3) }] },
  } });
  assert.deepStrictEqual(villes, [{ lat: 48, lon: 2, n: 3 }, { lat: 41, lon: 15, n: 1 }]);
  const svg = svgVignette(villes, [{ code: '75', anneaux: [[[-5, 42], [8, 42], [8, 51], [-5, 51]]] }]);
  assert.strictEqual((svg.match(/<circle/g) || []).length, 1);
});
