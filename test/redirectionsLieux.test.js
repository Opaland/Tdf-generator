'use strict';
// Story 33.49 (#1204) : test/adressesPubliees.test.js vérifie qu'une ancienne
// adresse de lieu est servie, pas où sa redirection mène. La table versionnée
// fixtures/redirections-lieux.json porte les passages (année/étape/km) que
// chaque ancienne adresse montrait, lus au dernier commit de version qui la
// servait (2.0.0 à 2.9.0). La page cible doit les porter tous. Toute
// redirection nouvelle s'inscrit dans la table avec les passages de
// l'ancienne page ; une donnée corrigée (étape ou km) s'y reporte à la main.
const { test } = require('node:test');
const assert = require('node:assert');
const ep = require('../pipeline/editionPages');
const { communes } = require('../pipeline/textes');
const { villesEtapes } = require('../pipeline/villesEtapes');
const { lieuxAvecPage } = require('../pipeline/pagesLisibles');
const { pagesLieuxAnciennes, cheminsSitemap } = require('../pipeline/partage');
const table = require('./fixtures/redirections-lieux.json');
const alias = require('../pipeline/data/lieux_alias.json');

const idx = ep.passagesIndex(ep.readEditions());
const villes = villesEtapes().villes;
const lieux = lieuxAvecPage(idx, communes(idx).ids, villes);
const SITE = 'https://exemple.test/';

/** Anciennes adresses dont la redirection ne montre pas leurs passages, avec
 * les passages qui manquent : la page de lieu cible par étape et kilomètre, la
 * ville-étape cible (qui ne liste que départs et arrivées) par étape. */
function egarees(anciens, versVille) {
  const parLieu = new Map(lieux.map((l) => [l.id, new Set(l.place[4].map((x) => x.slice(0, 3).join('/')))]));
  const parVille = new Map(villes.map((v) => [v.id, new Set(v.etapes.map((e) => `${e.annee}/${e.etape}`))]));
  return Object.entries(table).flatMap(([ancien, passages]) => {
    const manquants = passages.filter((p) => (anciens[ancien]
      ? !parLieu.get(anciens[ancien])?.has(p)
      : !parVille.get(versVille[ancien])?.has(p.split('/').slice(0, 2).join('/'))));
    return manquants.length ? [`${ancien} : manque ${manquants.join(', ')}`] : [];
  });
}

test('chaque redirection de lieu mène à une page qui porte les passages de l’ancienne adresse', () => {
  assert.deepStrictEqual([...Object.keys(alias.anciens), ...Object.keys(alias.vers_ville)].sort(), Object.keys(table).sort(),
    'toute redirection a sa ligne dans test/fixtures/redirections-lieux.json');
  assert.ok(Object.values(table).every((p) => p.length), 'aucune ligne vide');
  assert.deepStrictEqual(egarees(alias.anciens, alias.vers_ville), []);
});

test('une redirection vers un autre lieu est vue', () => {
  assert.deepStrictEqual(egarees({ ...alias.anciens, amiens: alias.anciens.dijon }, alias.vers_ville), [`amiens : manque ${table.amiens.join(', ')}`]);
  assert.deepStrictEqual(egarees(alias.anciens, { 'chamonix-mont-blanc': 'dijon-21' }),
    ['chamonix-mont-blanc : manque 1977/16/121, 1977/17/0']);
});

test('chaque redirection est écrite : page servie, cible exacte, hors sitemap', () => {
  const pages = pagesLieuxAnciennes({ lieux, villes, site: SITE });
  const parChemin = new Map(pages.map((p) => [p.chemin, p]));
  for (const ancien of Object.keys(table)) {
    const pg = parChemin.get(`partage/lieu-${encodeURIComponent(ancien)}.html`);
    assert.ok(pg && pg.ancienne, ancien);
    const cible = alias.anciens[ancien] ? `partage/lieu-${encodeURIComponent(alias.anciens[ancien])}.html` : `villes.html?id=${alias.vers_ville[ancien]}`;
    assert.ok(pg.html.includes(`url=../${cible}"`), ancien);
  }
  assert.deepStrictEqual(cheminsSitemap(pages), []);
});
