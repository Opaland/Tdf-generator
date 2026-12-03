'use strict';
// Textes publiés sur le site public (issue #694) : les messages déjà stockés
// en base (contrôles d'étape, sources d'édition) gardent le vocabulaire de
// mainteneur de leur date d'écriture — anecdotes de curation, chemins de
// fichiers internes. Nettoyés à la publication, sans toucher à la base.

const REGLES = [
  // « (trouvaille Tour 1992 étape 10 : …) » et variantes : anecdote de curation.
  [/\s*\([^()]*trouvaille[^()]*\)/gi, ''],
  [/pipeline\/data\/historic_routes\.json/g, 'historic_routes.json'],
  [/^Distance générée$/, 'Distance reconstituée'],
];

function textePublic(s) {
  if (typeof s !== 'string') return s;
  let out = s;
  for (const [re, par] of REGLES) out = out.replace(re, par);
  return out;
}

/** JSON publié : chaque chaîne passe par textePublic. */
function jsonPublic(obj) {
  return JSON.stringify(obj, (k, v) => textePublic(v));
}

module.exports = { textePublic, jsonPublic };
