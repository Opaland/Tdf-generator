'use strict';
// Ordre des étapes d'un tour (#1122). Tour personnel : numéro d'étape, puis
// date, puis identifiant (les valeurs manquantes en dernier) — l'éditeur
// n'envoie pas de numéro. Édition historique : numéro puis identifiant.

/** Clause ORDER BY, pour une requête où `stages` est `s` et `editions` `e`. */
const ORDRE_ETAPES = [
  'CASE WHEN e.is_custom = 1 THEN s.stage_order IS NULL END',
  's.stage_order',
  'CASE WHEN e.is_custom = 1 THEN s.date IS NULL END',
  'CASE WHEN e.is_custom = 1 THEN s.date END',
  's.id',
].join(', ');

/** Étapes d'une édition, dans l'ordre : paramètre = identifiant d'édition. */
const etapesDuTour = (colonnes) =>
  `SELECT ${colonnes} FROM stages s JOIN editions e ON e.id = s.edition_id WHERE s.edition_id = ? ORDER BY ${ORDRE_ETAPES}`;

module.exports = { ORDRE_ETAPES, etapesDuTour };
