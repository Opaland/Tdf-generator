'use strict';
// Balises de l'image de partage, communes aux trois gabarits qui écrivent un
// en-tête (enTetes.js, partage.js, pagesLisibles.js). L'image est écrite par
// scripts/vignette-partage.js.

const { esc } = require('../backend/exports');

const CHEMIN = 'icons/partage.png';
const LARGEUR = 1200;
const HAUTEUR = 630;
const TEXTE = 'Le Tour est-il passé chez vous ? Carte de France des villes de départ et d’arrivée du Tour de France.';

/** Balises OpenGraph et Twitter de l'image ; `site` : adresse de base,
 * terminée par « / ». */
function balisesImage(site) {
  return [
    `<meta property="og:image" content="${esc(`${site}${CHEMIN}`)}">`,
    `<meta property="og:image:width" content="${LARGEUR}">`,
    `<meta property="og:image:height" content="${HAUTEUR}">`,
    `<meta property="og:image:alt" content="${esc(TEXTE)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ];
}

module.exports = { CHEMIN, LARGEUR, HAUTEUR, TEXTE, balisesImage };
