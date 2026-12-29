'use strict';
// Éditions au parcours annoncé mais pas encore courues (issue #1120) :
// pipeline/data/parcours_annonces.json. Elles s'importent comme les autres,
// sans vainqueur, et n'entrent dans aucun total historique.

const DOC = require('./data/parcours_annonces.json');

const STATUT = 'parcours annoncé, course à venir';

const cle = (year, category) => (category === 'femmes' ? `${year}-femmes` : String(year));

/** L'annonce d'une édition, ou null si l'édition n'en a pas. */
function annonce(year, category = 'hommes') {
  return DOC.editions[cle(year, category)] || null;
}

/** Étapes d'une annonce, dans la forme que rend parseStagesFromHtml(). */
function etapesAnnoncees(a) {
  return a.etapes.map((s) => ({
    number: s.number, isPrologue: false, dateIso: s.date, dateText: s.date,
    start: s.start, finish: s.finish,
    startCountry: s.start_country || null, finishCountry: s.finish_country || null,
    startDepartment: null, finishDepartment: null,
    distanceKm: s.distance_km, type: s.type, winner: null,
    sourceUrl: s.source,
    finishPosition: s.finish_position || null,
    sourceRow: `${s.number} | ${s.date} | ${s.start} > ${s.finish} | ${s.distance_km} km`,
  }));
}

/** Ligne « source » de l'édition importée. */
function sourceEdition(a) {
  const [an, mois, jour] = a.annonce.split('-');
  return {
    annonce: a.annonce,
    liste_etapes: `${a.page} (ASO), lu le ${a.lu_le.split('-').reverse().join('/')}`,
    points_de_passage: 'villes de départ et d\'arrivée seulement',
    notes: `Parcours annoncé le ${jour}/${mois}/${an}, course à venir : aucun résultat, distances avant homologation. ` +
      'Seules les villes de départ et d\'arrivée sont reprises : un tracé généré entre elles n\'est pas le parcours du Tour.',
  };
}

/** Condition SQL : l'édition `alias` n'est pas un parcours seulement annoncé.
 * json_valid d'abord : une source illisible (sauvegarde importée) ferait
 * échouer json_extract, et la requête entière avec. */
const sqlCourue = (alias) =>
  `(CASE WHEN json_valid(${alias}.source) THEN json_extract(${alias}.source, '$.annonce') END) IS NULL`;

module.exports = { STATUT, annonce, etapesAnnoncees, sourceEdition, sqlCourue };
