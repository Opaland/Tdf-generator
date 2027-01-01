#!/usr/bin/env node
'use strict';
// Liste de référence des adresses publiées (story 33.44, issue #1197) : pages
// de lieu (communes comprises), fiches de col et villes-étapes. Une adresse
// qui y est inscrite doit rester servie, par sa page ou par une redirection
// (pipeline/data/lieux_alias.json, cols_alias.json, ANCIENNES_ADRESSES de pipeline/villesEtapes.js) :
// test/adressesPubliees.test.js.
//
// Usage : node scripts/adresses-publiees.js   (sans réseau)
// Ajoute à la liste les adresses nouvelles, n'en retire jamais aucune ; sort
// en échec si une adresse inscrite n'est plus servie.
// Une seule exception, à la main : une ligne absente de la liste sur
// origin/main (ajoutée par la branche en cours, jamais publiée) peut être
// retirée si la branche ne la sert plus
// (`git show origin/main:test/fixtures/adresses-publiees.txt`).

const fs = require('fs');
const path = require('path');
const ep = require('../pipeline/editionPages');
const { communes } = require('../pipeline/textes');
const { villesEtapes } = require('../pipeline/villesEtapes');
const { lieuxAvecPage } = require('../pipeline/pagesLisibles');
const { pagesLieuxAnciennes } = require('../pipeline/partage');

const FICHIER = path.join(__dirname, '..', 'test', 'fixtures', 'adresses-publiees.txt');

/** Adresses servies aujourd'hui, redirections comprises : « lieu/<id> »,
 * « col/<id> », « ville/<id> ». */
function adressesServies(editions = ep.readEditions()) {
  const idx = ep.passagesIndex(editions);
  const villes = villesEtapes();
  const lieux = lieuxAvecPage(idx, communes(idx).ids, villes && villes.villes);
  const anciennes = pagesLieuxAnciennes({ lieux, villes: (villes && villes.villes) || [] }).map((pg) => decodeURIComponent(/lieu-(.*)\.html$/.exec(pg.chemin)[1]));
  return new Set([
    ...[...lieux.map((l) => l.id), ...anciennes].map((id) => `lieu/${id}`),
    ...ep.colsIndex(editions).cols.flatMap((c) => [c.id, ...(c.alias || [])]).map((id) => `col/${id}`),
    ...((villes && villes.villes) || []).flatMap((v) => [v.id, ...(v.alias || [])]).map((id) => `ville/${id}`),
  ]);
}

const lireListe = (fichier = FICHIER) => (fs.existsSync(fichier) ? fs.readFileSync(fichier, 'utf8').split('\n').filter(Boolean) : []);

/** { liste (l'ancienne plus les nouvelles), nouvelles, perdues }. */
function comparer(liste, servies) {
  const connues = new Set(liste);
  const nouvelles = [...servies].filter((a) => !connues.has(a));
  return { liste: [...connues, ...nouvelles].sort(), nouvelles, perdues: liste.filter((a) => !servies.has(a)) };
}

function main(fichier = FICHIER) {
  const { liste, nouvelles, perdues } = comparer(lireListe(fichier), adressesServies());
  fs.writeFileSync(fichier, liste.join('\n') + '\n');
  console.log(`${liste.length} adresses publiées, ${nouvelles.length} ajoutée(s).`);
  if (perdues.length) {
    console.error(`${perdues.length} adresse(s) plus servie(s), à rediriger :\n  ${perdues.join('\n  ')}`);
    return 1;
  }
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { adressesServies, lireListe, comparer, main, FICHIER };
